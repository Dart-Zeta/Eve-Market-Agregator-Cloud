"""Console personnelle, uniquement sur la boucle locale."""
import json, os, secrets, sqlite3, sys, time, webbrowser, shutil
import re
from localweb import LocalHandler, listener, LANGS, language, catalogue
TEXT=catalogue('admin')
from pathlib import Path
from contextlib import closing
from datetime import datetime
from threading import RLock, Thread, Event
import subprocess, stat, tempfile
from http.client import HTTPConnection

ROOT = Path(__file__).resolve().parent
DATA = ROOT/'data'
TOKEN = secrets.token_urlsafe(32)
START = time.monotonic()
LOCK = RLock()

def now():
    return datetime.now().astimezone().isoformat(timespec='seconds')

def log(db, action, detail):
    db.execute('INSERT INTO events VALUES(?,?,?)',(now(),action,detail))
    db.execute('DELETE FROM events WHERE rowid NOT IN (SELECT rowid FROM events ORDER BY rowid DESC LIMIT 2000)')

def check_path(path):
    try:
        info=path.lstat()
    except FileNotFoundError:
        return None
    if stat.S_ISLNK(info.st_mode) or getattr(info,'st_file_attributes',0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise OSError('Lien ou jonction refuse : '+str(path))
    return info

def diagnose(error):
    code=getattr(error,'sqlite_errorname',None) or getattr(error,'winerror',None) or getattr(error,'errno',None)
    print(f'Stockage : {type(error).__name__} ({code}) {error}',file=sys.stderr,flush=True)

def prepare(folder):
    # Check native file operations as well as an SQLite write, away from real data.
    folder.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='ema-check-',dir=folder) as temp:
        probe=Path(temp)/'check.db'
        probe.touch(exist_ok=False)
        with closing(sqlite3.connect(str(probe))) as db,db:
            db.execute('CREATE TABLE probe(id INTEGER)')
            db.execute('INSERT INTO probe VALUES(1)')

def use_existing(folder):
    path=folder/'admin.db'
    print('Base existante :',path,flush=True)
    with path.open('r+b'):
        pass
    prepare(folder)
    return folder

def choose_folder(primary):
    alternate=primary.with_name('admin-storage')
    found=[]
    for folder in (primary,alternate):
        directory=check_path(folder)
        if directory is None: continue
        if not stat.S_ISDIR(directory.st_mode):
            raise OSError('Dossier attendu : '+str(folder))
        dbfile=folder/'admin.db'
        info=check_path(dbfile)
        if info and stat.S_ISREG(info.st_mode) and info.st_size:
            found.append(folder)
        elif any(check_path(folder/('admin.db'+ext)) for ext in ('-wal','-shm','-journal')):
            raise OSError('Fichiers SQLite orphelins : '+str(folder))
    if len(found)>1:
        raise OSError('Deux bases existantes. Aucune selection automatique.')
    if found:
        return use_existing(found[0])
    for folder in (primary,alternate):
        try:
            print('Verification du stockage :',folder,flush=True)
            prepare(folder)
            path=folder/'admin.db'
            info=check_path(path)
            if info is not None and not stat.S_ISREG(info.st_mode):
                raise OSError('Fichier attendu : '+str(path))
            # Exclusive creation exposes the Windows error without truncating anything.
            with path.open('xb' if info is None else 'r+b'):
                pass
            with closing(sqlite3.connect(str(path))) as probe:
                probe.execute('PRAGMA schema_version').fetchone()
            return folder
        except (OSError,sqlite3.Error) as error:
            diagnose(error)
            current=check_path(folder/'admin.db')
            if folder==alternate or (current and stat.S_ISREG(current.st_mode) and current.st_size):
                raise
            print('Premiere initialisation impossible. Essai du second dossier du projet.',flush=True)

def init():
    global DATA
    try:
        DATA=choose_folder(DATA if DATA.name!='admin-storage' else DATA.with_name('data'))
        initialize_database()
    except (OSError,sqlite3.Error) as error:
        diagnose(error)
        raise
    report('Base active : '+str(DATA/'admin.db'))

def initialize_database():
    with closing(sqlite3.connect(DATA/'admin.db')) as db, db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS ui(id INTEGER PRIMARY KEY, lang TEXT);
        INSERT OR IGNORE INTO ui VALUES(1,'fr');
        CREATE TABLE IF NOT EXISTS events(dt,action,detail);
        CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, label TEXT, refresh INTEGER, mode INTEGER, checked TEXT);
        INSERT OR IGNORE INTO settings VALUES(1,'Patrick',30,0,'');
        """)
        log(db,'Démarrage','Console locale ouverte')

def execute(action,p):
    with LOCK, closing(sqlite3.connect(DATA/'admin.db')) as db, db:
        label,refresh,mode,checked=db.execute('SELECT label,refresh,mode,checked FROM settings').fetchone()
        if action=='language':
            lang=language(p['lang'])
            db.execute('UPDATE ui SET lang=?',(lang,))
            log(db,'Langue',LANGS[lang])
        elif action=='settings':
            label=p['label'].strip()
            refresh=int(p['refresh'])
            if not 1<=len(label)<=40 or refresh not in (0,15,30,60):
                raise ValueError()
            db.execute('UPDATE settings SET label=?, refresh=?',(label,refresh))
            log(db,'Préférences','Profil et actualisation enregistrés')
        elif action=='mode':
            mode=int(bool(p['mode']))
            db.execute('UPDATE settings SET mode=?',(mode,))
            log(db,'Maintenance','Activée' if mode else 'Désactivée')
        elif action=='check':
            if db.execute('PRAGMA integrity_check').fetchall()!=[('ok',)]:
                raise RuntimeError()
            checked=now()
            db.execute('UPDATE settings SET checked=?',(checked,))
            log(db,'Diagnostic','Intégrité SQLite vérifiée')
        elif action in ('backup','restore'):
            if action=='restore':
                source=next((x for x in DATA.glob('ema-*.db') if x.name==p['name'] and not x.is_symlink()),None)
                if not source: raise ValueError()
                with closing(sqlite3.connect(source)) as src:
                    if src.execute('PRAGMA integrity_check').fetchall()!=[('ok',)]: raise ValueError()
                    label,refresh,mode,checked=src.execute('SELECT label,refresh,mode,checked FROM settings WHERE id=1').fetchone()
                    if refresh not in (0,15,30,60) or mode not in (0,1) or not 1<=len(label)<=40: raise ValueError()
            target=DATA/('ema-'+datetime.now().strftime('%Y%m%d-%H%M%S-%f')+'.db')
            with closing(sqlite3.connect(target.with_suffix('.tmp'))) as dest:
                db.backup(dest)
                if dest.execute('PRAGMA integrity_check').fetchall()!=[('ok',)]:
                    raise RuntimeError()
            target.with_suffix('.tmp').rename(target)
            log(db,'Sauvegarde',target.name)
            if action=='restore':
                db.execute('UPDATE settings SET label=?,refresh=?,mode=?,checked=?',(label,refresh,mode,checked))
                log(db,'Restauration',source.name)
        elif action!='state':
            raise ValueError()
        files=sorted(DATA.glob('ema-*.db'),reverse=True)
        return dict(lang=db.execute("SELECT lang FROM ui").fetchone()[0],label=label,refresh=refresh,mode=mode,checked=checked,
                    uptime=int(time.monotonic()-START), size=(DATA/'admin.db').stat().st_size,
                    free=shutil.disk_usage(DATA).free, path=str(DATA),python=sys.version.split()[0],
                    sqlite=sqlite3.sqlite_version,events=db.execute('SELECT * FROM events ORDER BY rowid DESC').fetchall(),
                    backups=[[f.name,f.stat().st_size,f.stat().st_mtime] for f in files])

class Handler(LocalHandler):
    def page(self):
        with closing(sqlite3.connect(DATA/'admin.db')) as db:
            lang=language(db.execute('SELECT lang FROM ui').fetchone()[0])
        tr=TEXT[lang]
        page=(ROOT/'console.html').read_text(encoding='utf8')
        page=re.sub(r'@@(.*?)@@',lambda m:tr[m[1]],page)
        return page.replace('__LANG__',lang).replace('__LABELS__',json.dumps(LANGS)).replace('__EVENTS__',json.dumps(tr,ensure_ascii=False)).encode()

    def dispatch(self,action,body):
        if not secrets.compare_digest(self.headers.get('Authorization','').encode(),('Bearer '+TOKEN).encode()):
            raise PermissionError()
        result=execute(action,json.loads(body))
        if action=='state':
            self.server.connected.set()
        return result

def server():
    init()
    http=listener(Handler)
    http.connected=Event()
    return http

def report(message):
    print(message,flush=True)
    try:
        with (DATA/'demarrage-admin.txt').open('a',encoding='utf8') as log:
            log.write(now()+' '+message+'\n')
    except OSError:
        pass

def probe(http):
    with closing(HTTPConnection('127.0.0.1',http.server_port,timeout=5)) as client:
        client.request('GET','/')
        with client.getresponse() as response:
            if response.status!=200 or b'id="view"' not in response.read():
                raise RuntimeError('Console HTML indisponible')

def browser_candidates():
    if os.name!='nt':
        return
    for name,relative in [('Chrome','Google/Chrome/Application/chrome.exe'),
                          ('Edge','Microsoft/Edge/Application/msedge.exe')]:
        for var in ('ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA'):
            folder=os.environ.get(var)
            if folder and (Path(folder)/relative).is_file():
                yield name,Path(folder)/relative
                break

def open_console(http,url,delay=5):
    def system_browser():
        try:
            if os.name=='nt':
                os.startfile(url)
            else:
                webbrowser.open(url)
        except Exception as exc:
            report('Navigateur par defaut : '+type(exc).__name__)
    report('Ouverture du navigateur par defaut.')
    Thread(target=system_browser,daemon=True).start()
    if not http.connected.wait(delay):
        for name,path in browser_candidates():
            if http.connected.is_set(): break
            report('Tentative directe avec '+name)
            try:
                subprocess.Popen([str(path),'--new-window',url],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            except OSError as exc:
                report(name+' : '+type(exc).__name__)
                continue
            if http.connected.wait(delay): break
    if http.connected.is_set():
        report('Connexion de la console confirmee.')
    else:
        report('Aucune connexion confirmee. Copiez le lien prive complet dans votre navigateur.')
        print(url,flush=True)

def main():
    report('EMA Cloud 0.2.2 - Demarrage administrateur')
    with server() as http:
        worker=Thread(target=http.serve_forever,daemon=True)
        worker.start()
        try:
            probe(http)
            report('Serveur local et page HTML disponibles. Gardez cette fenetre ouverte. Ctrl+C pour arreter.')
            url='http://'+http.host+'/#'+TOKEN
            print('Lien prive temporaire, a ne pas partager :',url,flush=True)
            open_console(http,url)
            while worker.is_alive():
                time.sleep(0.5)
            raise RuntimeError('Serveur arrete')
        finally:
            http.shutdown()
            worker.join()

if __name__=='__main__':
    try: main()
    except KeyboardInterrupt: pass
    except Exception as exc:
        report('Echec du demarrage : '+type(exc).__name__)
        raise
