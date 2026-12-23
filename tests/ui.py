"""Browser checks on the local demonstration site. Requires playwright and Chrome (EMA_CHROME for its path)."""
import json,os,secrets,subprocess,sys,time
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];port=os.environ.get('PORT','4173');site='http://localhost:'+port;shots=os.environ.get('EMA_SHOTS')
key=secrets.token_hex(32)
server=subprocess.Popen(['node','--import','./tests/hooks.mjs','tests/server.mjs'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env={**os.environ,'PORT':port,'EMA_ORIGIN':site,'EMA_DATA_KEY':key})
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
        def go(name):g.click('#'+name);g.wait_for_timeout(120)
        g.set_default_timeout(8000)
        shot=lambda n:shots and g.screenshot(path=shots+'/'+n+'.png',full_page=True)
        idle="()=>!document.querySelector('section').inert"
        def settle():g.wait_for_timeout(250);g.wait_for_function(idle,timeout=15000)
        g.goto(site);settle();ok('accueil sans erreur',g.inner_text('#status')=='' and g.is_visible('#sso'));shot('accueil')
        g.click('#privacy');ok('confidentialite','cookie' in g.inner_text('#dialogText'));shot('confidentialite');g.click('#dialogOk')
        g.click('#sso');g.wait_for_selector('#lines tr',timeout=15000);settle()
        ok('connexion et ordres',g.locator('#lines tr').count()==4 and 'Tritanium' in g.inner_text('#lines') and 'Caldari Navy' in g.inner_text('#lines'))
        ok('menu joueur',g.locator('#menu>*:visible').first.inner_text()=='Ordres en cours' and g.locator('#menu>*:visible').last.inner_text()=='Comptes EVE' and g.get_attribute('#goOpen','aria-current')=='page' and g.locator('#menu').bounding_box()['x']<g.locator('.content').bounding_box()['x']);shot('ordres')
        ok('session invisible pour la page','ema' not in g.evaluate('document.cookie+JSON.stringify(sessionStorage)').lower().replace('emasso',''))
        band=lambda:[x.replace('\u202f',' ').replace('\xa0',' ') for x in g.locator('#totals b').all_inner_texts()]
        # 60 trades at 5.25: purchases 590 units, sales 1240 units, two debits.
        want=[f'{round(v):,}'.replace(',',' ') for v in (5.25*590,5.25*1240,421.5,5.25*650-421.5)]
        got=[x.replace('ISK','').strip() for x in band()];ok('bandeau',got==want);print('  ',got)
        ok('valeur restante',g.inner_text('#remaining')!='')
        go('goAll');ok('tous les ordres',g.locator('#lines tr').count()==7 and all(x in g.inner_text('#lines') for x in ('En cours','Entièrement exécuté','Annulé','Expiré')));shot('tous')
        ok('meme bandeau',[x.replace('ISK','').strip() for x in band()]==want)
        g.select_option('#state','expired');g.wait_for_timeout(100);ok('filtre etat',g.locator('#lines tr').count()==1);g.click('#reset')
        ok('prix faible avec decimales','4,50' in g.inner_text('#lines') and '.' not in band()[0] and ',' not in band()[0])
        g.select_option('#period','day');g.wait_for_timeout(100);ok('periode du jour',g.locator('#lines tr').count()==7 and g.locator('#period option').first.inner_text()=='Aujourd’hui');g.click('#reset');ok('periode par defaut',g.input_value('#period')=='')
        go('showFees');g.wait_for_selector('#fees[open]');f=g.inner_text('#fees').replace('\u202f',' ')
        ok('prelevements',g.locator('#feeTypes tbody tr').count()==4 and g.locator('#feeRows tbody tr').count()==2 and 'Sales tax' in f and 'EVE Time' in f);shot('prelevements')
        g.go_back();g.wait_for_timeout(200);ok('retour ferme les prelevements',not g.is_visible('#fees') and g.url.endswith('#all'))
        go('showFees');go('feesClose');g.wait_for_timeout(200);ok('fermer les prelevements',not g.is_visible('#fees') and g.url.endswith('#all'))
        g.go_back();g.wait_for_timeout(200);ok('precedent entre ecrans',g.get_attribute('#goOpen','aria-current')=='page')
        go('goTrades');shot('executions')
        g.fill('#find','pyer');g.wait_for_timeout(400);ok('recherche',g.locator('#lines tr').count()==20 and '—' in band()[3]);g.click('#reset')
        go('goStock');ok('stocks',g.locator('#lines tr').count()==1 and '77' in g.inner_text('#lines'));shot('stocks')
        for pilot in 'bc':
            if g.is_hidden('#add'):go('goAccounts')
            g.click('#add');g.wait_for_selector('#dialog[open]',timeout=15000);g.wait_for_function("document.querySelector('#dialogText').textContent.length>20");g.click('#dialogOk');settle()
        ok('trois personnages',g.locator('.pilot').count()==3);shot('comptes')
        g.evaluate("fetch('/test?revoke=b&hours=2')")
        g.click('#sync');settle();text=g.inner_text('#status');print('  ',text)
        ok('synchronisation terminee','terminé' in text and 'Bo · Autorisation à renouveler' in text and 'Cy' not in text)
        go('goOpen')
        for lang in ('en','ru','zh-CN','pt','it','de','es','fr'):
            g.select_option('#lang',lang);settle();ok('langue '+lang,g.locator('#category option').count()>1 and g.get_attribute('html','lang')==lang and 'undefined' not in g.inner_text('body') and 'Pyerite' in g.inner_text('#lines') and 'EVE Time' in g.inner_text('#basis'))
        g.reload();g.wait_for_selector('#profile:not([hidden])');settle();ok('session conservee',g.is_visible('#profile'))
        go('goAccounts');ok('portefeuille total','ISK' in g.inner_text('#wallet'))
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
        go('goSystem');g.wait_for_selector('#tools:visible');settle();g.reload();g.wait_for_selector('#tools:visible');settle();ok('administration','Joueurs' in g.inner_text('#totals'))
        if g.is_visible('#auto'):
            g.select_option('#autoDays','3');g.click('#autoSave');settle();ok('import automatique','enregistrés' in g.inner_text('#status') and g.input_value('#autoDays')=='3' and 'Jamais' in g.inner_text('#autoLast') and g.locator('#autoAccounts tbody tr').count()>0)
        shot('administration')
        with g.expect_download() as d:g.click('#backup')
        ok('sauvegarde chiffree',json.loads(Path(d.value.path()).read_text())['format']=='ema-backup-1' and 'accounts' not in Path(d.value.path()).read_text())
        v=c.new_page();v.goto((root/'Verifier-Sauvegarde.html').as_uri())
        def verify(k):
            v.set_input_files('#backup',d.value.path());v.set_input_files('#key',{'name':'cles-cloud.env','mimeType':'text/plain','buffer':('EMA_DATA_KEY_V2='+k+'\r\nCRON_SECRET=x\r\n').encode()})
            v.click('#go');v.wait_for_function("()=>document.getElementById('result').className");return v.get_attribute('#result','class')
        ok('verificateur hors ligne',verify(key)=='good' and 'Ana' in v.inner_text('#people'));shots and v.screenshot(path=shots+'/verificateur.png')
        ok('verificateur mauvaise cle',verify('0'*64)=='bad' and not v.is_visible('#people'));v.close()
        go('goPlayers');settle();g.evaluate("fetch('/test?slow=400')");g.wait_for_timeout(500)
        g.evaluate("window.addEventListener('pagehide',()=>{})");seen=[]
        g.add_init_script("window.sawLogin=false;new MutationObserver(()=>{const l=document.getElementById('login'),a=document.querySelector('aside');if(l&&!l.hidden||a&&document.body&&document.querySelector('script[src=\"/app.js\"]')&&getComputedStyle(a).display!=='none')window.sawLogin=true}).observe(document,{subtree:true,childList:true,attributes:true})")
        def calm(name):
            g.wait_for_selector('#profile:not([hidden])');settle();ok('sans ecran de connexion : '+name,not g.evaluate('window.sawLogin'))
        g.click('#back');calm('retour');ok('retour au dernier ecran',g.get_attribute('#goAccounts','aria-current')=='page')
        g.reload();calm('actualiser');g.click('#admin');g.wait_for_selector('#players article');g.go_back();calm('precedent')
        g.evaluate("fetch('/test?slow=0&broken=1')");g.wait_for_timeout(600);g.reload();g.wait_for_selector('#retry:visible');ok('panne reseau',not g.is_visible('#sso') and g.inner_text('#status')!='')
        g.evaluate("fetch('/test?broken=0')");g.wait_for_timeout(200);g.click('#retry');g.wait_for_selector('#profile:not([hidden])');settle();ok('reessayer',g.is_visible('#profile'))
        for width in (1024,1920,2560):
            g.set_viewport_size({'width':width,'height':900});go('goAll');g.wait_for_timeout(150)
            box=g.locator('section').bounding_box();ok('largeur '+str(width),box['width']>width-70 and g.evaluate("document.documentElement.scrollWidth<=innerWidth"));shot('largeur-'+str(width))
        g.goto(site);g.wait_for_selector('#lines tr');settle();g.set_viewport_size({'width':375,'height':812});ok('ordres en cours gardes apres reset',g.locator('#lines tr').count()==8);g.click('#sync');settle();go('goTrades');shot('mobile')
        ok('mobile sans debordement',g.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#book .gridWrap').scrollWidth<=document.querySelector('#book .gridWrap').clientWidth+1"))
        go('goAccounts');g.click('#remove');g.click('#dialogOk');settle();ok('suppression',g.is_visible('#sso'))
        g.reload();settle();ok('compte ferme',g.is_visible('#sso'))
        g.goto(site+'/demo.html');g.wait_for_timeout(400);settle();g.set_viewport_size({'width':1366,'height':850});ok('demonstration',g.locator('#lines tr').count()>5 and 'fictives' in g.inner_text('#preview') and 'Ishtar' in g.inner_text('#lines'));shot('demo')
        g.set_input_files('#import',str(root/'web/modele.csv'));settle();go('goAll');ok('demonstration CSV',g.locator('#lines tr').count()==2 and 'Jita' in g.inner_text('#lines') and 'Vexor' in g.inner_text('#lines') and 'importées' in g.inner_text('#preview'))
        g.select_option('#lang','de');settle();ok('demonstration en allemand',g.get_attribute('html','lang')=='de' and 'Alle Aufträge' in g.inner_text('#menu'))
        b.close()
finally:server.terminate()
if errors:print(*errors,sep='\n')
sys.exit(bool(errors))
