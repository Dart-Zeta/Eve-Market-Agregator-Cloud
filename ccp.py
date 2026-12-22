"""EVE public client. The browser never receives CCP tokens."""
import base64
import ctypes as ct
import hashlib
import json
import re
from urllib.error import HTTPError
from http.client import HTTPException
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request

import jwt

LOGIN = 'https://login.eveonline.com'
SCOPES = ('esi-assets.read_assets.v1', 'esi-markets.read_character_orders.v1',
          'esi-wallet.read_character_wallet.v1')
PORT = 47821
CALLBACK = f'http://127.0.0.1:{PORT}/callback'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(url, data=None, headers=None):
    form = urlencode(data).encode() if data else None
    req = Request(url, form, {'User-Agent': 'EMA-Cloud/0.4.1', 'Accept': 'application/json',
                              **(headers or {})})
    with build_opener(NoRedirect).open(req, timeout=15) as response:
        if response.status != 200:
            raise ValueError()
        return json.load(response), response.headers


def authorize(client, state, verifier):
    digest = hashlib.sha256(verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).decode().rstrip('=')
    return LOGIN + '/v2/oauth/authorize?' + urlencode(dict(
        client_id=client, response_type='code', redirect_uri=CALLBACK,
        scope=' '.join(SCOPES), state=state, code_challenge_method='S256',
        code_challenge=challenge))


class LoginError(ValueError):
    def __init__(self,reason):
        super().__init__(reason)
        self.reason=reason


def validate(token, client, keys):
    kid = jwt.get_unverified_header(token)['kid']
    key = next((k for k in keys if k['kid'] == kid and k['kty'] == 'RSA'
                and k.get('alg') == 'RS256' and k.get('use') == 'sig'), None)
    if not key:
        raise LoginError('signature')
    claims = jwt.decode(token, jwt.PyJWK.from_dict(key).key, algorithms=['RS256'],
                        issuer=[LOGIN, LOGIN+'/', 'login.eveonline.com'], audience=client, leeway=5,
                        options={'require': ['exp','sub','name','owner','scp','aud','iss']})
    scopes = claims['scp']
    if isinstance(scopes, str):
        scopes = scopes.split()
    if not isinstance(scopes,list) or not set(SCOPES).issubset(scopes):
        raise LoginError('scope')
    match = re.fullmatch(r'CHARACTER:EVE:([1-9][0-9]{0,17})', claims['sub'])
    if (not match or not isinstance(claims['aud'], list) or 'EVE Online' not in claims['aud']
            or not all(isinstance(claims[k], str) and claims[k] for k in ('owner','name'))):
        raise ValueError()
    return int(match[1]), claims['owner'], claims['name']


def exchange(client, **grant):
    data, _ = request(LOGIN+'/v2/oauth/token', dict(client_id=client, **grant))
    # Never replay a one-time authorization code. Only the public key read can be retried.
    for attempt in range(2):
        try:
            keys, _ = request(LOGIN+'/oauth/jwks')
            break
        except (OSError,HTTPException,ValueError) as exc:
            if attempt or (isinstance(exc,HTTPError) and exc.code<500):
                raise LoginError('keys') from None
    try:
        identity = validate(data['access_token'], client, keys['keys'])
    except (jwt.ExpiredSignatureError,jwt.ImmatureSignatureError):
        raise LoginError('time') from None
    except jwt.PyJWTError:
        raise LoginError('signature') from None
    refresh = data.get('refresh_token') or grant.get('refresh_token')
    if not refresh:
        raise ValueError()
    return identity, data['access_token'], refresh


class Blob(ct.Structure):
    _fields_ = [('size', ct.c_uint32), ('data', ct.c_void_p)]


def protect(data, decrypt=False):
    """Windows DPAPI, current Windows user, no interactive prompt."""
    source = ct.create_string_buffer(data)
    blob = Blob(len(data), ct.addressof(source))
    out = Blob()
    api = ct.windll.crypt32
    fn = api.CryptUnprotectData if decrypt else api.CryptProtectData
    if not fn(ct.byref(blob), None, None, None, None, 1, ct.byref(out)):
        raise ct.WinError()
    try:
        return ct.string_at(out.data, out.size)
    finally:
        ct.windll.kernel32.LocalFree(ct.c_void_p(out.data))

