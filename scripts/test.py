from installer import install,root,resume
import sys,tempfile,threading,json
from http.client import HTTPConnection
from pathlib import Path
sys.path.insert(0,str(root))
import admin
from contextlib import contextmanager, closing

@contextmanager
def running(module=admin):
    with (module.server() if module is admin else module.server(port=0)) as server:
        worker=threading.Thread(target=server.serve_forever,args=(0.03,))
        worker.start()
        try:
            yield server
        finally:
            server.shutdown()
            worker.join()

def request(server,headers,body=b'{}'):
    with closing(HTTPConnection('127.0.0.1',server.server_port,timeout=6)) as client:
        client.request('POST','/state',body,headers)
        with client.getresponse() as response:
            return response.status,response.read()

with tempfile.TemporaryDirectory() as tmp:
    dest=Path(tmp)/'EMA test'
    install(dest)
    try: install(dest)
    except FileExistsError: pass
    else: raise AssertionError('Écrasement')
    (dest/'console.html').unlink()
    resume(dest)
    assert (dest/'console.html').read_bytes()==(root/'console.html').read_bytes()
    (dest/'README.md').write_text('custom')
    try: resume(dest)
    except OSError: pass
    else: raise AssertionError('Modification ignoree')
    assert (dest/'README.md').read_text()=='custom'
    admin.DATA=dest/'data'
    with running() as http:
        url='http://'+http.host
        auth={'Origin':url,'Authorization':'Bearer '+admin.TOKEN}
        assert request(http,{})[0]==403
        assert request(http,{'Origin':url})[0]==403
        assert request(http,dict(auth,Origin='http://invalid.local'))[0]==403
        assert request(http,auth,b'{')[0]==400
        status,body=request(http,auth)
        assert status==200 and json.loads(body)['label']=='Patrick'
        print('HTTP local OK : refus 403, JSON invalide 400 et acces autorise 200.')
        run=admin.execute
        assert run('check',{})['checked']
        f=run('backup',{})['backups'][0][0]
        run('settings',dict(label='Test',refresh=15))
        admin.init()
        assert run('state',{})['label']=='Test'
        state=run('restore',dict(name=f))
        assert state['label']=='Patrick' and len(state['backups'])==2
        assert any(e[1]=='Préférences' for e in state['events'])
        if '--ui' in sys.argv:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as pw:
                browser=pw.chromium.launch()
                tab=browser.new_page()
                tab.set_default_timeout(3500)
                tab.on('pageerror',lambda e: print(e))
                tab.goto(url+'/#'+admin.TOKEN)
                click=lambda s: tab.get_by_role('button',name=s,exact=True).first.click()
                click('Vérifier la base')
                tab.wait_for_selector('text=Contrôle réussi')
                tab.screenshot(path='/tmp/ema.png',full_page=True)
                click('Préférences')
                tab.fill('#label','Pilot')
                click('Enregistrer')
                tab.wait_for_selector('text=Pilot · Administrateur')
                click('Système')
                click('Activer la maintenance')
                tab.wait_for_selector('text=Quitter la maintenance')
                click('Sauvegardes')
                click('Créer une sauvegarde')
                tab.wait_for_selector('text=Copies locales · 3')
                tab.on('dialog',lambda d:d.accept())
                tab.get_by_text('Restaurer',exact=True).last.click()
                tab.wait_for_selector('text=Patrick · Administrateur')
                click('Journal')
                tab.fill('input','Restauration')
                assert tab.locator('#events .item').count()==2
                browser.close()

    import player
    from localweb import LANGS
    player.DATA=dest/'players'
    def post(srv,route,token='',**payload):
        with closing(HTTPConnection('127.0.0.1',srv.server_port,timeout=10)) as client:
            client.request('POST','/'+route,json.dumps(payload).encode(),
                           {'Origin':'http://'+srv.host,'Authorization':'Bearer '+token})
            with client.getresponse() as r:
                body=r.read()
                return r.status,json.loads(body) if r.status==200 else {}
    def get(srv):
        with closing(HTTPConnection('127.0.0.1',srv.server_port,timeout=5)) as client:
            client.request('GET','/')
            with client.getresponse() as r:
                assert r.status==200
                return r.read().decode()
    from test_sso import test_player
    test_player(running, post, get, admin, f)
    with running() as a:
        assert 'lang="es"' in get(a)
    print("OK - 8 langues, isolation, deconnexion, redemarrage et restauration.")

    from unittest.mock import patch
    with running() as a:
        admin.probe(a)
        assert not a.connected.is_set()
        def fake_open(*args,**kwargs):
            assert post(a,'state',admin.TOKEN)[0]==200
        with patch.object(admin,'browser_candidates',return_value=[('Chrome','fake')]), patch.object(admin.subprocess,'Popen',side_effect=fake_open) as child, patch.object(admin,'Thread') as start:
            admin.open_console(a,'http://127.0.0.1/#test',0.01)
            assert child.call_count==1 and a.connected.is_set()
            admin.open_console(a,'http://127.0.0.1/#test',0.01)
            assert child.call_count==1
        assert '#test' not in (admin.DATA/'demarrage-admin.txt').read_text()

    from contextlib import redirect_stderr,redirect_stdout
    import io
    with redirect_stderr(io.StringIO()),redirect_stdout(io.StringIO()):
        # Native Windows denial and SQLite CANTOPEN simulated on fresh paths.
        for cause in (PermissionError('test'),admin.sqlite3.OperationalError('unable to open database file')):
            base=dest/type(cause).__name__/'data'
            admin.DATA=base
            real_prepare=admin.prepare
            def fail_first(path):
                if path==base: raise cause
                real_prepare(path)
            with patch.object(admin,'prepare',side_effect=fail_first):
                admin.init()
            assert admin.DATA==base.with_name('admin-storage')
            admin.execute('settings',dict(label='Persist',refresh=15))
            admin.DATA=base
            admin.init()
            assert admin.execute('state',{})['label']=='Persist'
            database=admin.DATA/'admin.db'
            original=database.read_bytes()
            with patch.object(admin,'prepare',side_effect=PermissionError('test')):
                try: admin.choose_folder(base)
                except PermissionError: pass
                else: raise AssertionError('Existing DB bypassed')
            assert database.read_bytes()==original and not (base/'admin.db').exists()
        base=dest/'conflict'/'data'
        (base/'admin.db').mkdir(parents=True)
        admin.DATA=base
        admin.init()
        assert (base/'admin.db').is_dir() and admin.DATA.name=='admin-storage'
        base=dest/'collision'/'data'
        for folder in (base,base.with_name('admin-storage')):
            folder.mkdir(parents=True)
            (folder/'admin.db').write_bytes(b'preserve')
        try: admin.choose_folder(base)
        except OSError: pass
        else: raise AssertionError('Two databases')
        assert (base/'admin.db').read_bytes()==b'preserve'
        print('OK - stockage, repli, conflits et preservation.')

print('OK - Installation, isolation, accès, diagnostic, persistance, sauvegardes, restauration et journal.')
