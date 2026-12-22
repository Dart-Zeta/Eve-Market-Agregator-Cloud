"""Browser checks on the local demonstration site. Requires playwright and Chrome (EMA_CHROME for its path)."""
import json,os,secrets,subprocess,sys,time
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];site='http://localhost:4173';shots=os.environ.get('EMA_SHOTS')
key=secrets.token_hex(32)
server=subprocess.Popen(['node','--import','./tests/hooks.mjs','tests/server.mjs'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env={**os.environ,'EMA_ORIGIN':site,'EMA_DATA_KEY':key})
errors=[];pilot='a'
def ok(name,value):
    print('OK' if value else 'ECHEC',name,flush=True)
    if not value:errors.append(name)
try:
    time.sleep(2)
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get('EMA_CHROME') or None);c=b.new_context(viewport={'width':1366,'height':850},locale='fr-FR',accept_downloads=True);g=c.new_page()
        g.on('pageerror',lambda e:errors.append(str(e)));g.on('console',lambda m:errors.append(m.text) if 'Content Security' in m.text else None)
        def sso(route):
            q=parse_qs(urlparse(route.request.url).query);route.fulfill(status=302,headers={'location':site+'/callback?code='+pilot+'&state='+q['state'][0]})
        g.route('https://login.eveonline.com/**',sso)
        shot=lambda n:shots and g.screenshot(path=shots+'/'+n+'.png',full_page=True)
        idle="()=>!document.querySelector('section').inert"
        def settle():g.wait_for_timeout(250);g.wait_for_function(idle,timeout=15000)
        g.goto(site);settle();ok('accueil sans erreur',g.inner_text('#status')=='' and g.is_visible('#sso'));shot('accueil')
        g.click('#privacy');ok('confidentialite','cookie' in g.inner_text('#dialogText'));shot('confidentialite');g.click('#dialogOk')
        g.click('#sso');g.wait_for_selector('#lines tr',timeout=15000);settle()
        ok('connexion et ordres',g.locator('#lines tr').count()==4 and 'Tritanium' in g.inner_text('#lines') and 'Caldari Navy' in g.inner_text('#lines'))
        ok('menu joueur',g.locator('#menu>*:visible').first.inner_text()=='Ordres de marché' and g.locator('#menu>*:visible').last.inner_text()=='Comptes EVE' and g.get_attribute('#goOrders','aria-current')=='page' and g.locator('#menu').bounding_box()['x']<g.locator('.content').bounding_box()['x']);shot('ordres')
        ok('session invisible pour la page','ema' not in g.evaluate('document.cookie+JSON.stringify(sessionStorage)').lower().replace('emasso',''))
        g.click('[data-mode=closed]');ok('ordres clotures sans annulation vide',g.locator('#lines tr').count()==2 and 'Entièrement exécuté' in g.inner_text('#lines') and 'Annulé' in g.inner_text('#lines'))
        g.click('[data-mode=trades]');ok('totaux',g.locator('#totals div').count()==4 and '321,50' in g.inner_text('#totals'));shot('executions')
        g.fill('#find','pyer');g.wait_for_timeout(400);ok('recherche',g.locator('#lines tr').count()==20);g.click('#reset')
        g.click('[data-mode=stock]');ok('stocks',g.locator('#lines tr').count()==1 and '77' in g.inner_text('#lines'));shot('stocks')
        for pilot,label in (('b','Second'),('c','Third')):
            if g.is_hidden('#add'):g.click('#goAccounts')
            g.click('#add');g.fill('#dialogInput',label);g.click('#dialogOk');g.wait_for_selector('#dialog[open]',timeout=15000);g.wait_for_function("document.querySelector('#dialogText').textContent.length>20");g.click('#dialogOk');settle()
        ok('trois personnages',g.locator('.pilot').count()==3);shot('comptes')
        g.evaluate("fetch('/test?revoke=b&hours=2')")
        g.click('#sync');settle();text=g.inner_text('#status');print('  ',text)
        ok('synchronisation terminee','terminée' in text and 'Bo · Autorisation à renouveler' in text and 'Cy' not in text)
        for lang in ('en','ru','zh-CN','pt','it','de','es','fr'):
            g.select_option('#lang',lang);settle();ok('langue '+lang,g.locator('#category option').count()>1 and g.get_attribute('html','lang')==lang and 'undefined' not in g.inner_text('body'))
        g.reload();g.wait_for_selector('#profile:not([hidden])');settle();ok('session conservee',g.is_visible('#profile'))
        g.click('#goAccounts')
        with g.expect_download() as d:g.click('#export')
        settle();path=Path(d.value.path());data=json.loads(path.read_text());ok('export',len(data['characters'])==3 and 'refresh' not in path.read_text() and len(data['rows'])>180)
        g.set_input_files('#restoreFile',files=[{'name':'e.json','mimeType':'application/json','buffer':path.read_bytes()}]);settle();ok('restauration sans doublon',': 0' in g.inner_text('#status'))
        g.set_input_files('#restoreFile',files=[{'name':'e.json','mimeType':'application/json','buffer':b'{}'}]);settle();ok('fichier refuse','non reconnu' in g.inner_text('#status'))
        g.locator('.pilot').nth(1).get_by_text('Retirer').click();g.click('#dialogOk');settle();ok('retrait',g.locator('.pilot').count()==2)
        g.click('#admin');g.wait_for_selector('#players article');settle()
        text=g.inner_text('#players');ok('comptes connectes','Ana' in text and 'Cy' in text and 'Connexions : 1' in text and '1 234' not in text and g.locator('#menu>*').all_inner_texts()==['Comptes connectés','Système']);shot('admin-comptes')
        lines=lambda:g.locator('#players .facts b').nth(3).inner_text()
        before=lines();g.click('#players button');shot('admin-confirmation');g.click('#dialogCancel');ok('reset annule',lines()==before!='0')
        g.click('#players button');g.click('#dialogOk');g.wait_for_function("()=>document.querySelector('#status').textContent.length>8");settle();ok('reset confirme',lines()=='0' and 'réinitialisé' in g.inner_text('#status'))
        g.click('#goSystem');g.wait_for_selector('#tools:visible');settle();g.reload();g.wait_for_selector('#tools:visible');settle();ok('administration','Joueurs' in g.inner_text('#totals'));shot('administration')
        with g.expect_download() as d:g.click('#backup')
        ok('sauvegarde chiffree',json.loads(Path(d.value.path()).read_text())['format']=='ema-backup-1' and 'accounts' not in Path(d.value.path()).read_text())
        v=c.new_page();v.goto((root/'Verifier-Sauvegarde.html').as_uri())
        def verify(k):
            v.set_input_files('#backup',d.value.path());v.set_input_files('#key',{'name':'cles-cloud.env','mimeType':'text/plain','buffer':('EMA_DATA_KEY_V2='+k+'\r\nCRON_SECRET=x\r\n').encode()})
            v.click('#go');v.wait_for_function("()=>document.getElementById('result').className");return v.get_attribute('#result','class')
        ok('verificateur hors ligne',verify(key)=='good' and 'Ana' in v.inner_text('#people'));shots and v.screenshot(path=shots+'/verificateur.png')
        ok('verificateur mauvaise cle',verify('0'*64)=='bad' and not v.is_visible('#people'));v.close()
        g.goto(site);g.wait_for_selector('#lines tr');settle();g.set_viewport_size({'width':375,'height':812});ok('ordres en cours gardes apres reset',g.locator('#lines tr').count()==8);g.click('#sync');settle();g.click('[data-mode=trades]');shot('mobile')
        ok('mobile sans debordement',g.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('.gridWrap').scrollWidth<=document.querySelector('.gridWrap').clientWidth+1"))
        g.click('#goAccounts');g.click('#remove');g.click('#dialogOk');settle();ok('suppression',g.is_visible('#sso'))
        g.reload();settle();ok('compte ferme',g.is_visible('#sso'))
        g.goto(site+'/demo.html');g.wait_for_timeout(400);ok('demonstration',g.locator('#lines tr').count()>5);shot('demo')
        b.close()
finally:server.terminate()
if errors:print(*errors,sep='\n')
sys.exit(bool(errors))
