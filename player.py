"""Local player service, independent from the administrative console."""
import json
import os
import re
import secrets
import sqlite3
import time
import webbrowser
from contextlib import closing, contextmanager
from http.client import HTTPException
from http.cookies import SimpleCookie,CookieError
from threading import RLock
from urllib.error import HTTPError

import jwt
import ccp
import market
import catalogue_eve
from threading import Thread
from localweb import LocalHandler, listener, ROOT, LANGS, catalogue, language

DATA = ROOT/'players'
TEXT = catalogue('player')
LOCK = RLock()
REMOTE_ERRORS = (ValueError, KeyError, TypeError, OSError, HTTPException, jwt.PyJWTError)


@contextmanager
def database():
    with LOCK, closing(sqlite3.connect(DATA/'profiles.db')) as db, db:
        db.execute('PRAGMA foreign_keys=ON')
        yield db


def client_id():
    path = DATA/'client-id.txt'
    value = os.getenv('EMA_CLIENT_ID') or (path.read_text(encoding='utf-8-sig').strip() if path.exists() else '')
    return value if re.fullmatch('[a-zA-Z0-9_-]{16,128}', value) else ''


def label(value):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 40 or not value.isprintable():
        raise ValueError()
    return value.strip()


def session(http, token):
    row = http.sessions.get(token)
    if not row or row[2] <= time.monotonic():
        http.sessions.pop(token, None)
        raise PermissionError()
    return row[:2]


def transferred(http, db, cid, owner):
    links = {r[0] for r in db.execute('SELECT id FROM characters WHERE cid=? AND owner<>?',(cid,owner))}
    for ticket, (_,info,_) in list(http.confirm.items()):
        other = info[0]
        if other[0] == cid and other[1] != owner:
            del http.confirm[ticket]
    for link in links:
        db.execute("UPDATE characters SET refresh=NULL,status='transfer' WHERE id=?",(link,))
    for key, row in list(http.sessions.items()):
        if row[1] in links:
            del http.sessions[key]


def attach(http, db, token, info):
    (cid,owner,name), refresh, account, title, lang = info
    row = db.execute("""SELECT c.id,a.pilot FROM characters c JOIN accounts a ON c.account=a.id
                        WHERE c.cid=? AND c.owner=?""",(cid,owner)).fetchone()
    if token:
        pilot, current = session(http, token)
        if row and row[1] != pilot:
            raise FileExistsError()
    elif row:
        current, pilot = row
    else:
        pilot = db.execute('INSERT INTO pilots(lang) VALUES (?)',(lang,)).lastrowid
    if row:
        link = row[0]
        db.execute("UPDATE characters SET refresh=?,name=?,status='' WHERE id=?",(refresh,name,link))
    else:
        if account is None:
            try:
                account = db.execute('INSERT INTO accounts(pilot,label) VALUES (?,?)',
                                     (pilot,title or name)).lastrowid
            except sqlite3.IntegrityError:
                raise FileExistsError()
        elif not db.execute('SELECT 1 FROM accounts WHERE id=? AND pilot=?',(account,pilot)).fetchone():
            raise PermissionError()
        link = db.execute('INSERT INTO characters(account,cid,owner,name,refresh) VALUES (?,?,?,?,?)',
                          (account,cid,owner,name,refresh)).lastrowid
    if not token:
        token = secrets.token_urlsafe(32)
        current = link
        http.sessions[token] = (pilot,current,time.monotonic()+28800)
    return dict(market.profile(db,pilot,current), token=token, added=link if not row else None)


def sync(http, token, link, history_only=False):
    with database() as db:
        pilot, _ = session(http, token)
        row = db.execute("""SELECT cid,owner,refresh FROM characters c JOIN accounts a ON c.account=a.id
                            WHERE c.id=? AND a.pilot=?""",(link,pilot)).fetchone()
        if not row:
            raise PermissionError()
        cid, owner, saved = row
        if history_only and db.execute('SELECT 1 FROM closed_sync WHERE character=?',(link,)).fetchone():
            return
        if not saved or link in http.syncing:
            return
        http.syncing.add(link)
    status = 'error'
    try:
        try:
            identity, access, refresh = ccp.exchange(http.client,grant_type='refresh_token',
                                                     refresh_token=ccp.protect(saved,True).decode())
        except HTTPError as exc:
            if exc.code in (400,401) and json.loads(exc.read()).get('error') == 'invalid_grant':
                status = 'revoked'
            raise
        if identity[:2] != (cid,owner):
            status = 'revoked'
            raise ValueError()
        with database() as db:
            new = ccp.protect(refresh.encode())
            if not db.execute('UPDATE characters SET refresh=? WHERE id=? AND refresh=?',(new,link,saved)).rowcount:
                return
            saved = new
        if history_only:
            balance, snapshot = market.download(cid,access,history_only=True)
        else:
            balance, snapshot = market.download(cid,access)
        with database() as db:
            session(http,token)
            if db.execute('SELECT 1 FROM characters WHERE id=? AND refresh=?',(link,saved)).fetchone():
                market.store(db,link,balance,snapshot)
    except REMOTE_ERRORS:
        with database() as db:
            db.execute('UPDATE characters SET status=?, refresh=? WHERE id=? AND refresh=?',
                       (status,None if status=='revoked' else saved,link,saved))
    finally:
        with LOCK:
            http.syncing.discard(link)


def diagnostic(reason):
    # Only internal constants and numeric status codes. Never log the callback or the exception.
    try:
        with (DATA/'sso.log').open('a',encoding='ascii') as out:
            print(time.strftime('%Y-%m-%d %H:%M:%S'), reason, file=out)
    except OSError:
        pass
    return dict(error=reason)


class Player(LocalHandler):
    def end_headers(self):
        if getattr(self,'sso_cookie',None):
            self.send_header('Set-Cookie',self.sso_cookie)
        self.send_header('Referrer-Policy','no-referrer')
        super().end_headers()

    def bind_attempt(self,state,nonce,age):
        self.sso_cookie=(f'ema_{state}={nonce}; Max-Age={age}; Path=/finish; HttpOnly; SameSite=Strict')

    def page(self):
        return ((ROOT/'player.html').read_text(encoding='utf8')
                .replace('__ORDER_JS__',(ROOT/'orders.js').read_text(encoding='utf8'))
                .replace('__ORDER_HTML__',(ROOT/'orders.html').read_text(encoding='utf8'))
                .replace('__ORDER_CSS__',(ROOT/'orders.css').read_text(encoding='utf8'))
                .replace('__LANGS__',json.dumps(LANGS)).replace('__TEXT__',json.dumps(TEXT))
                .replace('__READY__',json.dumps(bool(self.server.client))).encode())

    def do_GET(self):
        if self.headers.get('Host') == self.server.host and self.path.startswith('/callback?'):
            return self.send_data(self.page(),'text/html')
        return super().do_GET()

    def dispatch(self, action, body):
        p = json.loads(body)
        if not isinstance(p,dict):
            raise ValueError()
        auth = self.headers.get('Authorization','')
        token = auth[7:] if auth.startswith('Bearer ') else ''
        http = self.server
        if action == 'finish':
            return self.finish_sso(token,p)
        if action in ('sync','closed'):
            sync(http,token,int(p['id']),action=='closed')
        with database() as db:
            now = time.monotonic()
            for cache in (http.sessions,http.pending,http.confirm):
                for key, value in list(cache.items()):
                    if value[2] <= now:
                        del cache[key]
            if action == 'setup' and not http.client:
                if not re.fullmatch('[a-zA-Z0-9_-]{16,128}',p['client']):
                    raise ValueError()
                (DATA/'client-id.txt').write_text(p['client'],encoding='ascii')
                http.client = p['client']
                return {}
            if action == 'start':
                if not http.client:
                    raise ValueError()
                account = p.get('account')
                title = None
                if token:
                    pilot, _ = session(http,token)
                    if account is None:
                        title = label(p['label'])
                    elif not db.execute('SELECT 1 FROM accounts WHERE id=? AND pilot=?',(account,pilot)).fetchone():
                        raise PermissionError()
                elif account is not None or 'label' in p:
                    raise PermissionError()
                state, verifier, nonce = (secrets.token_urlsafe(40) for _ in range(3))
                http.pending[state] = (token,nonce,now+600,verifier,account,title,language(p['lang']))
                if not token:
                    self.bind_attempt(state,nonce,600)
                return dict(url=ccp.authorize(http.client,state,verifier),nonce=nonce,state=state)
            pilot, current = session(http,token)
            if action == 'orders':
                lang, = db.execute('SELECT lang FROM pilots WHERE id=?',(pilot,)).fetchone()
                return market.orders(db,pilot,lang,DATA)
            if action == 'confirm':
                item = http.confirm.pop(p['ticket'],None)
                if not item or item[0] != token:
                    raise ValueError()
                return attach(http,db,token,item[1])
            if action == 'logout':
                del http.sessions[token]
                for cache in (http.confirm,http.pending):
                    for key,value in list(cache.items()):
                        if value[0] == token:
                            del cache[key]
                return {}
            if action == 'language':
                db.execute('UPDATE pilots SET lang=? WHERE id=?',(language(p['lang']),pilot))
            elif action == 'rename':
                try:
                    if not db.execute('UPDATE accounts SET label=? WHERE id=? AND pilot=?',
                                      (label(p['label']),p['account'],pilot)).rowcount:
                        raise PermissionError()
                except sqlite3.IntegrityError:
                    raise FileExistsError()
            elif action not in ('profile','sync','closed'):
                raise PermissionError()
            return market.profile(db,pilot,current)

    def finish_sso(self,token,p):
        http = self.server
        state=p.get('state')
        if not isinstance(state,str) or not re.fullmatch('[A-Za-z0-9_-]{54}',state):
            return diagnostic('state')
        with LOCK:
            item=http.pending.get(state)
            if not item or item[2]<=time.monotonic():
                http.pending.pop(state,None)
                return diagnostic('expired')
            nonce=p.get('nonce')
            if not nonce and not token and not item[0]:
                try:
                    cookie=SimpleCookie(self.headers.get('Cookie','')).get('ema_'+state)
                    nonce=cookie.value if cookie else None
                except CookieError:
                    nonce=None
            if (item[0]!=token or not isinstance(nonce,str) or not nonce.isascii()
                    or not secrets.compare_digest(item[1],nonce)):
                return diagnostic('browser')
            if token:
                session(http,token)
            else:
                self.bind_attempt(state,'',0)
            del http.pending[state]
        if p.get('denied'):
            return diagnostic('denied')
        if not isinstance(p.get('code'),str) or not p['code']:
            return diagnostic('callback')
        _,_,_,verifier,account,title,lang = item
        try:
            identity, _, refresh = ccp.exchange(http.client, grant_type='authorization_code',
                                                code=p['code'],code_verifier=verifier)
        except ccp.LoginError as exc:
            return diagnostic(exc.reason)
        except HTTPError as exc:
            try:
                error=json.loads(exc.read(4096)).get('error')
            except (ValueError,AttributeError,OSError,HTTPException):
                error=None
            if error in ('invalid_grant','invalid_client','invalid_scope','invalid_request'):
                return diagnostic(error)
            return diagnostic('http_'+str(exc.code))
        except (OSError,HTTPException):
            return diagnostic('network')
        except REMOTE_ERRORS:
            return diagnostic('response')
        try:
            sealed=ccp.protect(refresh.encode())
        except OSError:
            return diagnostic('windows')
        diagnostic('verified')
        info = (identity,sealed,account,title,lang)
        with database() as db:
            transferred(http,db,*identity[:2])
            db.commit()  # A verified transfer invalidates the previous identity even on conflict.
            if token:
                pilot, _ = session(http,token)
                existing = db.execute('''SELECT a.pilot,a.label FROM accounts a JOIN characters c
                                         ON a.id=c.account WHERE c.cid=? AND c.owner=?''', identity[:2]).fetchone()
                if existing and existing[0] == pilot:
                    title = existing[1]
                elif account is not None:
                    title, = db.execute('SELECT label FROM accounts WHERE id=? AND pilot=?',(account,pilot)).fetchone()
                ticket = secrets.token_urlsafe(32)
                http.confirm[ticket] = (token,info,time.monotonic()+180)
                return dict(ticket=ticket,name=identity[2],label=title)
            return attach(http,db,token,info)


def server(port=ccp.PORT):
    DATA.mkdir(parents=True,exist_ok=True)
    with database() as db:
        db.executescript(market.SCHEMA)
    http = listener(Player,port)
    if port == ccp.PORT:
        Thread(target=catalogue_eve.prepare,args=(DATA,),daemon=True).start()
    http.client = client_id()
    http.sessions, http.pending, http.confirm, http.syncing = {}, {}, {}, set()
    return http


if __name__ == '__main__':
    with server() as http:
        url = 'http://'+http.host+'/'
        print('EMA Cloud | Joueur | Ctrl+C |',url,flush=True)
        try:
            webbrowser.open(url)
            http.serve_forever()
        except KeyboardInterrupt:
            pass

