"""Common HTTP framing. No application routes, sessions or databases."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json,sqlite3
ROOT=Path(__file__).resolve().parent
LANGS={'fr':'Français','en':'English','ru':'Русский','zh-CN':'简体中文','pt':'Português','it':'Italiano','de':'Deutsch','es':'Español'}

def catalogue(app):
    rows=[row.split('|') for row in (ROOT/(app+'.tsv')).read_text(encoding='utf8').splitlines()]
    if any(len(row)!=len(LANGS) or not all(row) for row in rows):
        raise ValueError(app)
    return {lang:{r[0]:r[i] for r in rows} for i,lang in enumerate(LANGS)}

def language(value):
    if value not in LANGS: raise ValueError()
    return value

def listener(handler,port=0):
    http=ThreadingHTTPServer(('127.0.0.1',port),handler)
    http.host='127.0.0.1:'+str(http.server_port)
    return http

class LocalHandler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send_data(self,data,kind):
        self.send_response(200)
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.headers.get('Host')!=self.server.host or self.path!='/':
            return self.send_error(404)
        self.send_data(self.page(),'text/html')
    def do_POST(self):
        # Consume the bounded request before replying, including on a denied POST.
        self.connection.settimeout(5)
        try:
            n=int(self.headers.get('Content-Length',0))
            if not 0<=n<=4096 or 'Transfer-Encoding' in self.headers:
                return self.send_error(400)
            body=self.rfile.read(n)
            if len(body)!=n:
                return self.send_error(400)
        except ValueError:
            return self.send_error(400)
        except TimeoutError:
            return self.send_error(408)
        if self.headers.get('Host')!=self.server.host or self.headers.get('Origin')!='http://'+self.server.host:
            return self.send_error(403)
        try:
            result=self.dispatch(self.path[1:],body)
        except PermissionError:
            return self.send_error(403)
        except FileExistsError:
            return self.send_error(409)
        except (ValueError,TypeError,KeyError,AttributeError):
            return self.send_error(400)
        except (OSError,sqlite3.Error,RuntimeError):
            return self.send_error(500)
        self.send_data(json.dumps(result).encode(),'application/json')

