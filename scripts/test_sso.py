"""Only temporary databases and synthetic identities. No external traffic."""
import base64
import hashlib
import io
import json
import re
import time
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
from urllib.error import HTTPError

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
import ccp
import player
from localweb import LANGS

CLIENT = 'a'*32


def test_player(running, post, get, admin, backup):
    key = rsa.generate_private_key(public_exponent=65537,key_size=2048)
    jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
    jwk.update(kid='test',alg='RS256',use='sig')
    def signed(cid=1, **change):
        payload = dict(iss=ccp.LOGIN,sub=f'CHARACTER:EVE:{cid}',owner='pilot',name=f'Pilot {cid}',
                       aud=[CLIENT,'EVE Online'],exp=int(time.time())+600,scp=list(ccp.SCOPES))
        payload.update(change)
        return jwt.encode(payload,key,algorithm='RS256',headers={'kid':'test'})
    assert ccp.validate(signed(),CLIENT,[jwk]) == (1,'pilot','Pilot 1')
    for change in (dict(iss='other'),dict(aud=['EVE Online']),dict(aud=[CLIENT]),dict(exp=1),
                   dict(scp=[]),dict(owner=''),dict(sub='bad')):
        try:
            ccp.validate(signed(**change),CLIENT,[jwk])
        except (ValueError,jwt.PyJWTError):
            pass
        else:
            raise AssertionError(change)
    sealed = ccp.protect(b'private')
    assert sealed != b'private' and ccp.protect(sealed,True)==b'private'
    owner = {}
    asset = dict(quantity=5)
    orders = [{'order_id':2,'is_buy_order':True},{'order_id':3}]
    flags = set()
    def fake(url,data=None,headers=None):
        if url.endswith('/jwks'):
            return {'keys':[jwk]},{}
        if url.endswith('/token'):
            assert data['client_id']==CLIENT
            if 'code' in data:
                assert data['code_verifier'] and data['grant_type']=='authorization_code'
                cid = int(data['code'])
            else:
                cid = int(data['refresh_token'][1:])
                if 'revoked' in flags:
                    raise HTTPError(url,400,'',{},io.BytesIO(b'{"error":"invalid_grant"}'))
            return dict(access_token=signed(cid,owner=owner.get(cid,'pilot')),refresh_token='r'+str(cid)),{}
        assert headers['Authorization'].startswith('Bearer ')
        if '/assets?' in url:
            if url.endswith('2') and 'partial' in flags:
                raise TimeoutError()
            return [dict(item_id=int(url[-1]),**asset)],{'X-Pages':'2'}
        if url.endswith('/wallet'):
            return 25.25,{}
        if '/orders/history?' in url:
            return [],{'X-Pages':'1'}
        if url.endswith('/orders'):
            return orders,{}
        return [],{'X-Pages':'1'}

    def login(srv,cid,token='',lang='fr',expected=200,**opts):
        status, start = post(srv,'start',token,lang=lang,**opts)
        assert status==200, status
        query = parse_qs(urlsplit(start['url']).query)
        state = query['state'][0]
        verifier = srv.pending[state][3]
        assert query['redirect_uri']==[ccp.CALLBACK] and query['code_challenge_method']==['S256']
        assert query['code_challenge']==[base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')]
        args = dict(code=str(cid),state=state,nonce=start['nonce'])
        status,d = post(srv,'finish',token,**args)
        assert post(srv,'finish',token,**args)[1]['error']=='expired'
        if token:
            assert d['ticket']
            status,d = post(srv,'confirm',token,ticket=d['ticket'])
            assert post(srv,'confirm',token,ticket='bad')[0]==400
        assert status==expected and 'refresh' not in d and 'access_token' not in d
        return d

    with patch.object(ccp,'request',side_effect=fake), patch.object(player,'client_id',return_value=''):
        with running() as a, running(player) as b:
            html = get(b)
            assert 'console.html' not in html and 'admin.db' not in html and '__READY__' not in html
            assert set(re.findall('data-i="([^"]+)"',html)) <= set(player.TEXT['fr'])
            assert post(b,'setup',client=CLIENT)[0]==200
            assert post(b,'register')[0]==403 and post(b,'login')[0]==403
            assert post(b,'finish',code='1',state='bad',nonce='bad')[1]['error']=='state'
            bad=post(b,'start',lang='fr')[1]
            assert post(b,'finish',state=bad['state'],nonce='bad',code='1')[1]['error']=='browser'
            assert post(b,'finish',state=bad['state'],nonce=bad['nonce'],denied=True)[1]['error']=='denied'
            with patch.object(ccp,'exchange',side_effect=TimeoutError('PRIVATE')):
                bad=post(b,'start',lang='fr')[1]
                assert post(b,'finish',state=bad['state'],nonce=bad['nonce'],code='PRIVATE')[1]['error']=='network'
            log=(player.DATA/'sso.log').read_text()
            assert 'PRIVATE' not in log and bad['state'] not in log and bad['nonce'] not in log
            first = login(b,1,lang='de')
            one = first['token']
            two = login(b,4,lang='pt')['token']
            aid = first['accounts'][0]['id']
            assert post(b,'start',two,account=aid,lang='fr')[0]==403
            assert post(b,'rename',two,account=aid,label='test')[0]==403
            assert post(b,'rename',one,account=aid,label='Main')[0]==200
            login(b,2,one,account=aid)
            result = login(b,3,one,label='Alt')
            assert [len(a['characters']) for a in result['accounts']]==[2,1]
            login(b,4,one,account=aid,expected=409)
            for route in ['backup','check','mode','restore','settings','state']:
                assert post(b,route,one)[0]==403 and post(a,route,one)[0]==403
            assert post(b,'profile',admin.TOKEN)[0]==403
            for lang in LANGS:
                assert post(a,'language',admin.TOKEN,lang=lang)[1]['lang']==lang
                assert f'lang="{lang}"' in get(a) and admin.TEXT[lang]['Vue générale'] in get(a)
                assert post(b,'language',one,lang=lang)[1]['lang']==lang
                assert post(b,'profile',two)[1]['lang']=='pt'
                assert post(b,'logout',one)[0]==200
                assert post(b,'profile',one)[0]==403
                user = login(b,3)
                assert user['lang']==lang and len(user['accounts'])==2
                one = user['token']
            assert post(b,'language',one,lang='xx')[0]==400
            assert post(a,'language',admin.TOKEN,lang='xx')[0]==400
            assert post(a,'restore',admin.TOKEN,name=backup)[1]['lang']=='es'
            link = first['added']
            assert post(b,'sync',two,id=link)[0]==403
            assert post(b,'closed',two,id=link)[0]==403
            assert link in post(b,'orders',one)[1]['missing']
            assert post(b,'closed',one,id=link)[0]==200
            assert link not in post(b,'orders',one)[1]['missing']
            assert post(b,'profile',one)[1]['accounts'][0]['characters'][0]['synced'] is None
            def update():
                status, result = post(b,'sync',one,id=link)
                assert status==200
                return result['accounts'][0]['characters'][0]
            assert update()['counts']==dict(assets=2,buy=1,sell=1,wallet=1)
            assert update()['balance']==25.25
            with player.database() as db:
                assert db.execute('SELECT count(*) FROM history').fetchone()==(5,)
            flags.add('partial')
            asset['quantity'] = 7
            orders.pop()
            assert update()['status']=='error' and update()['counts']['sell']==1
            flags.clear()
            assert 'sell' not in update()['counts']
            with player.database() as db:
                assert db.execute("SELECT COUNT(*) FROM records WHERE kind='assets'").fetchone()==(2,)
                assert db.execute("SELECT COUNT(*) FROM history WHERE kind='assets'").fetchone()==(4,)
            assert post(b,'orders')[0]==403
            assert not post(b,'orders',two)[1]['rows']
            fields=dict(type_id=34,location_id=60003760,price=42.5,volume_total=20,
                        volume_remain=7,issued='2026-02-01T10:00:00Z')
            with player.database() as db:
                import market
                market.store(db,link,25.25,{
                    'orders':{2:json.dumps(dict(fields,order_id=2,is_buy_order=True))},
                    'orders/history':{
                        7:json.dumps(dict(fields,order_id=7)),
                        8:json.dumps(dict(fields,order_id=8,volume_remain=20)),
                        9:json.dumps(dict(fields,order_id=9,is_corporation=True))},
                    'wallet/transactions':{5:json.dumps(dict(transaction_id=5,date=fields['issued'],
                        quantity=13,is_buy=False,unit_price=41,type_id=34,location_id=60003760,client_id=900))}})
            payload=post(b,'orders',one)[1]
            by_mode={r['mode']:r for r in payload['rows']}
            assert len(payload['rows'])==3 and by_mode['open']['left']==7 and by_mode['open']['buy']
            assert by_mode['trades']['price']==41 and by_mode['closed']['total']==20
            assert 'client_id' not in str(payload) and not post(b,'orders',two)[1]['rows']
            print('OK - ordres, transactions, volumes, isolation et exclusions.')
            flags.add('revoked')
            assert update()['status']=='revoked'
            flags.clear()
        with running(player) as b:
            b.client = CLIENT
            assert post(b,'profile',one)[0]==403
            for cid in (1,2,3):
                result = login(b,cid)
                assert result['lang']=='es' and len(result['accounts'])==2
            assert login(b,4)['lang']=='pt'
            owner[3]='other'
            new = login(b,3)
            assert len(new['accounts'])==1 and new['accounts'][0]['characters'][0]['balance'] is None
            assert post(b,'profile',result['token'])[0]==403
            assert login(b,1)['accounts'][1]['characters'][0]['status']=='transfer'
    print('OK - SSO PKCE, JWT, DPAPI, comptes, transferts, ESI et imports sans doublons.')
