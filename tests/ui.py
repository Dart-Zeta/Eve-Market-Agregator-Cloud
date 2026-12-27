"""Browser checks on the local demonstration site. Requires playwright and Chrome (EMA_CHROME for its path)."""
import re,json,os,secrets,subprocess,sys,time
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
        idle="()=>!document.querySelector('section').inert&&!document.body.classList.contains('importing')"
        def settle():g.wait_for_timeout(250);g.wait_for_function(idle,timeout=15000)
        g.goto(site);settle();ok('accueil sans erreur',g.inner_text('#status')=='' and g.is_visible('#sso'));shot('accueil-en')
        g.click('#aboutOpen');ok('a propos avant la connexion',g.is_visible('#aboutBox #aboutText') and 'consolidated view' in g.inner_text('#aboutText') and 'Dart Ofrez' in g.inner_text('#aboutContact'));shot('a-propos-accueil');g.click('#aboutPrivacy');ok('confidentialite depuis a propos',g.is_visible('#dialogText'));g.click('#dialogOk');g.click('#aboutClose');ok('a propos ferme',g.is_hidden('#aboutBox'))
        ok('accueil en anglais, navigateur en français',g.input_value('#lang')=='en' and g.get_attribute('html','lang')=='en' and 'All your EVE Online' in g.inner_text('#welcome') and g.title()=='EVE Market Aggregator' and 'free' in g.inner_text('.free') and '© CCP hf.' in g.inner_text('footer') and 'Dart Ofrez' in g.inner_text('#contact') and g.locator('#contact .copy').count()==1)
        for lang in g.locator('#lang option').evaluate_all('a=>a.map(o=>o.value)'):
            g.select_option('#lang',lang);bad=[]
            for w in (1366,1024,390):
                g.set_viewport_size({'width':w,'height':768});g.wait_for_timeout(60)
                if not g.evaluate("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#welcome *,#login *')].every(e=>e.scrollWidth<=e.clientWidth+1||getComputedStyle(e).display==='inline')") or g.locator('#sso').bounding_box()['y']>690:bad.append(w)
                if lang in('de','ja','pl','fr'):shot('accueil-'+lang+'-'+str(w))
            ok('accueil '+lang,not bad and 'undefined' not in g.inner_text('body') and (lang=='fr' or 'Tous vos comptes' not in g.inner_text('#welcome')));bad and print('  ',bad)
        g.set_viewport_size({'width':1366,'height':850});g.select_option('#lang','fr');g.close();g=c.new_page()
        g.on('pageerror',lambda e:errors.append(str(e)));g.on('console',lambda m:errors.append(m.text) if 'Content Security' in m.text else None);g.route('https://login.eveonline.com/**',sso);g.set_default_timeout(8000)
        g.goto(site);settle();ok('langue gardee dans un nouvel onglet',g.input_value('#lang')=='fr' and 'Tous vos comptes' in g.inner_text('#welcome'));shot('accueil')
        g.click('#privacy');ok('confidentialite','cookie' in g.inner_text('#dialogText'));shot('confidentialite');g.click('#dialogOk')
        g.click('#sso');g.wait_for_selector('#trades tbody tr',timeout=15000);settle()
        g.wait_for_selector('#bars .bar');flat=lambda q:g.inner_text(q).replace('\u202f',' ').replace('\xa0',' ')
        deals=lambda:g.locator('#trades tbody tr');usual=lambda:g.evaluate("book.rows.some(r=>r.mode==='trades'&&!r.buy&&Date.parse(r.date)>=startOf('day'))?'day':''")
        ok('synthese : aujourd’hui avec une vente du jour, sinon tout l’historique',g.input_value('#period')==usual() and g.is_visible('#tradesWhole')==(usual()=='') and g.is_disabled('#tradesReset'));g.select_option('#period','');g.wait_for_timeout(100)
        ok('synthese a l’ouverture',g.get_attribute('#goSummary','aria-current')=='page' and g.input_value('#side')=='sell' and deals().count()==10 and set(g.locator('#trades td.num span').all_inner_texts())=={'Vente'} and g.is_hidden('#ordersPart') and g.is_hidden('#stateFilter'))
        ok('synthese : colonnes',g.locator('#trades th').all_inner_texts()==['Date d’exécution ↓','Nom','Client','Total · ISK'] and '×' in g.inner_text('#trades') and 'Jita · Ana' in g.inner_text('#trades') and 'Dernier import' in g.inner_text('#tradesDate'))
        total=lambda:[x.replace('ISK','').strip() for x in (y.replace('\u202f',' ').replace('\xa0',' ') for y in g.locator('#totals b').all_inner_texts())];both=total()
        ok('synthese : compteurs',g.locator('#counters b').all_inner_texts()[:3]==['40 / 60','20','40'] and g.locator('#counters span').all_inner_texts()==['Exécutions','Achats','Ventes','Clients','Personnages','Hubs'])
        ok('synthese : valeur du stock',flat('#bars strong').replace('ISK','').strip()=='5 390' and g.locator('.bar').count()==1 and 'Material' in g.inner_text('.bar') and g.locator('.bar i i').evaluate('e=>getComputedStyle(e).backgroundColor')=='rgb(205, 182, 152)' and '100' in g.inner_text('.bar em') and 'Lignes sans prix : 4' in flat('#bars'));shot('synthese')
        ok('synthese sans defiler',g.evaluate("[...document.querySelectorAll('#summary .gridWrap')].every(e=>e.scrollWidth<=e.clientWidth+1)&&document.documentElement.scrollWidth<=innerWidth") and deals().first.bounding_box()['y']-g.locator('#jobs').bounding_box()['height']<480)
        g.select_option('#side','');g.wait_for_timeout(100);ok('synthese : achats et ventes, memes montants',total()==both and '—' not in both and g.locator('#counters b').first.inner_text()=='60' and 'Achat' in g.locator('#trades td.num span').all_inner_texts())
        g.click('#tradesReset');ok('synthese : ventes du jour apres reinitialisation',g.input_value('#side')=='sell' and g.input_value('#period')==usual());g.select_option('#period','');g.click('#tradesNext');ok('synthese : pages',g.inner_text('#tradesNo')=='2 / 4');g.click('#trades th:nth-child(4) button');ok('synthese : tri',g.inner_text('#tradesNo')=='1 / 4' and (lambda v:v==sorted(v,reverse=True))([float(x.split('\n')[0].replace('\u202f','').replace(',','.')) for x in g.locator('#trades td.num').all_inner_texts()]));g.click('#trades th:nth-child(1) button')
        g.select_option('#period','day');g.wait_for_timeout(100);today=g.locator('#counters b').first.inner_text();ok('synthese : periode sur l’execution',0<=int(today.split(' /')[0])<40)
        ok('synthese : corporation du client',g.locator('#trades td.client').first.locator('span').count()==1 or g.locator('#trades td.client').count()==0)
        ok('synthese : personnages sur le total, periode en un clic','1 / 1' in g.locator('#counters b').nth(4).inner_text() and g.get_attribute('#whenDay','aria-pressed')=='true' and g.is_disabled('#tradesReset')==(usual()=='day'));g.click('#whenAll');g.wait_for_timeout(100);ok('synthese : tout l’historique',g.input_value('#period')=='' and g.get_attribute('#whenAll','aria-pressed')=='true' and g.is_enabled('#tradesReset')==(usual()=='day') and g.locator('#counters b').all_inner_texts()[1:3]==['20','40']);g.click('#whenDay');g.wait_for_timeout(100)
        ok('portefeuille total en bloc',flat('#cash strong').replace('ISK','').strip()=='1 234 569' and g.locator('#cash').bounding_box()['y']<g.locator('#bars').bounding_box()['y'])
        ok('valeur totale',flat('#worth strong').replace('ISK','').strip()=='1 239 959' and 'Stock 5 390' in flat('#worth') and 'objets en vente' in flat('#worth') and g.locator('#worth').bounding_box()['x']>g.locator('#cash').bounding_box()['x']+100 and abs(g.locator('#worth').bounding_box()['y']-g.locator('#cash').bounding_box()['y'])<2)
        for w in (2000,1366,1024,390):
            g.set_viewport_size({'width':w,'height':850});ok('valeur totale : grands montants '+str(w),g.evaluate("[...document.querySelectorAll('#cash strong,#worth strong')].every(b=>{const x=b.firstChild.data;b.firstChild.data='8\u202f888\u202f888\u202f888\u202f888';const fine=b.scrollWidth<=b.clientWidth;b.firstChild.data=x;return fine})&&document.documentElement.scrollWidth<=innerWidth"))
        g.set_viewport_size({'width':1366,'height':850})
        g.evaluate("void(window.kept=book.trades,book={...book,trades:book.trades.filter(r=>r.buy)},renderBook())");text=g.inner_text('#tradesEmpty');ok('aucune vente du jour','Aucune vente aujourd’hui' in text and 'Semaine en cours' in text and 'Tout l’historique' in text);shot('synthese-vide')
        g.locator('#tradesEmpty button').filter(has_text='Tout l').click();g.wait_for_timeout(100);ok('voir tout l’historique',g.input_value('#period')=='');g.evaluate("void(book={...book,trades:window.kept},renderBook())")
        # Automatic period: it follows the sales of the day until the player picks one.
        g.click('#tradesReset') if g.is_enabled('#tradesReset') else g.evaluate('resetAll()')
        def day(trades):
            g.evaluate("c=>{book={...book,trades:eval('('+c+')')(window.kept)};renderBook()}",trades);return g.input_value('#period'),g.is_visible('#tradesWhole'),g.is_disabled('#tradesReset')
        old="r=>({...r,date:new Date(startOf('day')-3600000).toISOString()})"
        ok('synthese : aucune vente du jour, tout l’historique',day('k=>k.map('+old+')')==('',True,True) and deals().count()==10 and total()==both);shot('synthese-historique')
        ok('synthese : un achat du jour ne suffit pas',day("k=>k.map(r=>r.buy?{...r,date:new Date().toISOString()}:("+old+")(r))")==('',True,True))
        now="k=>k.map((r,i)=>i===k.findIndex(x=>!x.buy)?{...r,date:new Date().toISOString()}:("+old+")(r))"
        ok('synthese : une vente ramene a aujourd’hui',day(now)==('day',False,True) and deals().count()==1)
        g.click('#whenAll');ok('synthese : choix du joueur garde',day(now)==('',False,False));g.click('#tradesReset');ok('synthese : retour au choix automatique',day(now)==('day',False,True))
        g.evaluate("void(book={...book,trades:window.kept},renderBook())")
        g.fill('#find','introuvable');g.wait_for_timeout(300);ok('synthese vide','Aucun résultat' in g.inner_text('#tradesEmpty') and '5 390' in flat('#bars'));g.click('#tradesEmpty button')
        g.click('.bar');g.wait_for_timeout(200);ok('categorie vers le stock',g.url.endswith('#stock') and g.inner_text('#assetCategory')=='Material' and g.locator('#assetRows tbody tr').count()==1);g.click('#assetReset')
        go('goOpen')
        ok('connexion et ordres',g.locator('#lines tr').count()==4 and 'Tritanium' in g.inner_text('#lines') and 'Caldari Navy' in g.inner_text('#lines'))
        ok('menu joueur',g.inner_text('#menu').split()==['Synthèse','Ordres','Ordres','en','cours','Historique','Analyse','Palmarès','Stock','Mes','stocks','Analyse','du','stock','Valorisation','Carte','Finances','(Beta)','Bilan','Trésorerie','Centres','de','profit','Prévision','Comptes','EVE','À','propos','Nouveautés',*(['Feedback'] if os.environ.get('DATABASE_URL') else []),'Administration'] and g.get_attribute('#goOpen','aria-current')=='page' and g.locator('#menu').bounding_box()['x']<g.locator('.content').bounding_box()['x']);shot('ordres')
        ok('session invisible pour la page','ema' not in g.evaluate('document.cookie+JSON.stringify(sessionStorage)').lower().replace('emasso',''))
        band=lambda:[x.replace('\u202f',' ').replace('\xa0',' ') for x in g.locator('#totals b').all_inner_texts()]
        # 60 trades at 5.25: purchases 590 units, sales 1240 units, two debits.
        want=[f'{round(v):,}'.replace(',',' ') for v in (5.25*590,5.25*1240,421.5,5.25*650-421.5)]
        got=[x.replace('ISK','').strip() for x in band()];ok('bandeau',got==want);print('  ',got)
        top=g.locator('#lines tr').first.bounding_box()['y']-g.locator('#jobs').bounding_box()['height'];print('  ',top);ok('premiere ligne haute',top<500);ok('en-tetes',g.locator('#columns th').all_inner_texts()[:4]==['Date de l’ordre','Dernière exécution ↓','Sens','Nom'] and g.locator('.new').count()==0 and g.is_hidden('#pager'))
        ok('valeur restante',g.inner_text('#remaining')!='')
        tiles=lambda:g.locator('#counters b').all_inner_texts()
        ok('compteurs en cours',tiles()==['4','2','2','4','1','1'])
        colour=lambda q:g.locator(q).first.evaluate('e=>getComputedStyle(e).color')
        ok('couleurs',colour('#counters .buy b')==colour('#totals .buy b')==colour('#lines td.buy')!=colour('#counters .sell b')==colour('#lines td.sell')!=colour('#totals .fee b')==colour('#showFees'))
        ok('temps restant',g.locator('#columns th').nth(9).inner_text()=='Temps restant' and '89 j' in g.inner_text('#lines').replace('\xa0',' ').replace('\u202f',' ') and g.is_hidden('#oldest') and '1/1 comptes' in g.inner_text('#lastImport') and 'Ordres lus chez CCP' in g.inner_text('#lastImport'))
        ok('quantite identifiee','Quantité identifiée' in g.inner_text('#lines'));ok('temps restant visible sans defiler',g.evaluate("(e=>e.scrollWidth<=e.clientWidth+1)(document.querySelector('#book .gridWrap'))"));shot('ordres')
        ok('derniere execution',all(x.count('/')==2 or 'Non déterminée' in x or x=='—' for x in g.locator('#lines td:nth-child(2)').all_inner_texts()))
        # Latest execution first, then the orders without one. The history keeps the date of the order.
        moments=lambda:g.evaluate("[...document.querySelectorAll('#lines tr')].map(r=>[...r.cells].slice(0,2).map(c=>{const m=c.innerText.match(/(\\d+)\\/(\\d+)\\/(\\d+)\\D+(\\d+:\\d+)/);return m?[m[3],m[2],m[1],m[4]].join(' '):''}))")
        seen=moments();done=[x for x in seen if x[1]];rest=[x[0] for x in seen if not x[1]];ok('dernieres executions en premier',seen==done+[x for x in seen if not x[1]] and [x[1] for x in done]==sorted((x[1] for x in done),reverse=True) and rest==sorted(rest,reverse=True) and done!=[])
        go('goAll');ok('historique par date',g.locator('#columns th').first.inner_text()=='Date de l’ordre ↓' and [x[0] for x in moments()]==sorted((x[0] for x in moments()),reverse=True));go('goOpen')
        go('goAll');ok('tous les ordres',g.locator('#lines tr').count()==7 and all(x in g.inner_text('#lines') for x in ('En cours','Entièrement exécuté','Annulé','Expiré')));shot('tous')
        ok('meme bandeau',[x.replace('ISK','').strip() for x in band()]==want)
        ok('colonne client visible sans defiler',g.evaluate("(e=>e.scrollWidth<=e.clientWidth+1)(document.querySelector('#book .gridWrap'))"))
        ok('compteurs tous les ordres',tiles()==['7','2','5','5','1','2'])
        cell=lambda:g.locator('#lines tr').filter(has_text='Entièrement').locator('td.client')
        ok('client et corporation',g.locator('#columns th').last.inner_text()=='Client' and '+ 1' in cell().inner_text() and 'estimé' in cell().inner_text() and 'Nom 80000' in cell().inner_text() and 'Non déterminé' in g.inner_text('#lines') and g.locator('#lines td.client .quiet').first.get_attribute('title')=='Aucune transaction enregistrée ne correspond à cet ordre.' and '—' in g.inner_text('#lines'))
        late=lambda:g.locator('#lines td:nth-child(2)').all_inner_texts()
        ok('execution : toutes les formes',any('estimé' in x for x in late()) and '—' in late() and any('Non déterminée' in x for x in late()))
        for way in ('↓','↑'):g.click('#columns th:nth-child(2) button');x=late();n=sum('/' in v for v in x);ok('execution inconnue en dernier '+way,way in g.inner_text('#columns th:nth-child(2)') and 0<n<7 and all('/' in v for v in x[:n]))
        g.click('#columns th:nth-child(1) button');g.click('#columns th:nth-child(1) button')
        ok('origine du montant',{t.split('\n')[1] for t in g.locator('#lines td:nth-child(10)').evaluate_all('a=>a.map(e=>e.title)') if '\n' in t}<={'Somme des transactions réelles','Calculé au prix de l’ordre'})
        cell().locator('button').last.click();ok('detail des clients',g.inner_text('#dialogText').count('Quantité')==2);shot('clients');g.click('#dialogOk')
        g.fill('#find','nom 700000');g.wait_for_timeout(400);ok('recherche par client',0<g.locator('#lines tr').count()<7 and tiles()[0].endswith(' / 7'));g.click('#reset')
        g.click('#itemType');ok('panneau ouvert',g.locator('#itemTypePanel input[type=checkbox]:checked').count()==3);shot('selection')
        g.locator('#itemTypePanel label').filter(has_text='Pyerite').click();ok('objet retire',g.is_visible('#itemTypePanel') and g.locator('#lines tr').count()==3 and '2' in g.inner_text('#itemType') and '—' in band()[3])
        g.click('#itemTypePanel button:nth-child(2)');ok('tout deselectionne',g.locator('#lines tr').count()==0 and 'Aucun objet sélectionné' in g.inner_text('#empty') and tiles()[0]=='0 / 7' and band()[0].startswith('0'));shot('vide')
        g.fill('#itemTypePanel input[type=search]','trit');g.click('#itemTypePanel button:nth-child(1)');ok('selection des objets affiches',g.inner_text('#itemType')=='Tritanium' and g.locator('#lines tr').count()==2)
        g.keyboard.press('Escape');g.click('#reset')
        g.click('#place');names=[x.strip() for x in g.locator('#placePanel label').all_inner_texts()];ok('hubs puis autres lieux',names[:5]==['Amarr','Jita','Dodixie','Hek','Rens'] and len(names)==6 and g.locator('#placePanel h4').all_inner_texts()==['Hubs principaux','Autres lieux'] and g.locator('#placePanel .none').count()==4);shot('hub')
        g.locator('#placePanel label').filter(has_text='Jita').click();ok('filtre lieu : hub retire',g.locator('#lines tr').count()==2 and band()[0].startswith('0') and '—' in band()[3] and band()[2].startswith('422'))
        g.click('#placePanel button:nth-child(2)');ok('aucun lieu','Aucun lieu sélectionné' in g.inner_text('#empty'));g.locator('#placePanel label').filter(has_text='Jita').click();ok('filtre lieu : Jita seul',g.inner_text('#place')=='Jita' and g.locator('#lines tr').count()==5 and band()[0].startswith(want[0]) and tiles()[0]=='5 / 7')
        g.keyboard.press('Escape');g.click('#reset');g.click('#itemType');g.click('#itemTypePanel button:nth-child(2)');g.fill('#itemTypePanel input[type=search]','trit');g.click('#itemTypePanel button:nth-child(1)')
        g.keyboard.press('Escape');ok('echap ferme le panneau',g.is_hidden('#itemTypePanel') and g.evaluate("document.activeElement.id")=='itemType')
        g.click('#category');g.click('#categoryPanel button:nth-child(2)');ok('aucune categorie','Aucune catégorie sélectionnée' in g.inner_text('#empty'));g.click('#screenTitle');ok('clic dehors',g.is_hidden('#categoryPanel'))
        g.locator('#empty button').click();ok('reinitialiser la selection',g.locator('#lines tr').count()==7 and 'Tous' in g.inner_text('#itemType'))
        ok('ordre le plus ancien et dernier import','Ordre le plus ancien' in g.inner_text('#oldest') and g.inner_text('#lastImport').endswith('1/1 comptes'))
        g.select_option('#state','expired');g.wait_for_timeout(100);ok('filtre etat',g.locator('#lines tr').count()==1 and g.locator('#state option').evaluate_all('a=>a.map(e=>e.value)')==['','open','done','cancelled','expired']);g.click('#reset')
        ok('prix faible avec decimales','4,50' in g.inner_text('#lines') and '.' not in band()[0] and ',' not in band()[0])
        g.select_option('#period','day');g.wait_for_timeout(100);ok('periode du jour',g.locator('#lines tr').count()==6 and g.locator('#period option').first.inner_text()=='Aujourd’hui');g.click('#reset');ok('periode par defaut',g.input_value('#period')=='')
        go('goAnalysis');g.wait_for_timeout(200);a=g.evaluate('analysis.state()');sums=lambda a:[round(sum(s[k] for s in a['steps'])) for k in ('n','net')]
        whole=[60,round(5.25*650-421.5)];ok('analyse : sommes',sums(a)==whole and round(a['steps'][-1]['total'])==whole[1] and a['series']==['Ventes','Achats'] and g.locator('.plot').count()==3 and g.locator('#chart1 svg').count()==2 and g.input_value('#step')=='day' and g.is_hidden('#chartEmpty'));shot('analyse')
        for step in ('day','week','month','year'):
            for by in ('side','place','category','meta'):
                g.select_option('#step',step);g.select_option('#split',by);a=g.evaluate('analysis.state()');parts=round(sum(sum(s['value'].values())+s['fee'] for s in a['steps']));fine=sums(a)==whole and parts==whole[1] and all(time.gmtime(s['from']/1000)[3:6]==(0,0,0) and (step!='week' or time.gmtime(s['from']/1000).tm_wday==0) for s in a['steps'])
                if not fine or by=='meta':ok('analyse : '+step+' '+by,fine)
        g.select_option('#split','side');g.select_option('#step','day');ok('analyse : jour vide et jour present',len(g.evaluate('analysis.state()')['steps'])==3 or len(g.evaluate('analysis.state()')['steps'])==4)
        g.click('#figuresShow');ok('analyse : valeurs',g.is_visible('#figures') and g.locator('#figureRows tbody tr').count()==len(g.evaluate('analysis.state()')['steps']) and g.locator('#figureRows th').count()==7 and 'Masquer' in g.inner_text('#figuresShow'));shot('analyse-valeurs')
        g.locator('#chart2 .scroll svg').focus();g.keyboard.press('End');ok('analyse : clavier',g.is_visible('#chartTip') and 'Gain net' in g.inner_text('#chartTip') and 'en cours' in g.inner_text('#chartTip'));shot('analyse-bulle');g.keyboard.press('Escape');ok('analyse : bulle fermee',g.is_hidden('#chartTip'))
        g.wait_for_timeout(250) # the full page picture resizes the charts: they are drawn again just after
        g.locator('#chart1').scroll_into_view_if_needed();seen=False
        # A real mouse sends many moves: a redraw between two of them hides the bubble for a moment only.
        for n in range(8):
            r=g.locator('#chart1 .scroll svg rect[fill]').last.bounding_box();g.mouse.move(r['x']+r['width']/2-n,r['y']+r['height']/2);seen=seen or g.is_visible('#chartTip');g.wait_for_timeout(0 if seen else 100)
        ok('analyse : souris',seen);g.mouse.move(5,5)
        g.select_option('#side','sell');a=g.evaluate('analysis.state()');ok('analyse : sens, sans frais',a['partial'] and sums(a)==[40,round(5.25*1240)] and g.inner_text('#title2')=='Ventes, hors frais' and g.inner_text('#title3')=='Cumul : Ventes, hors frais')
        nets=lambda:[flat('#totals .'+k+' b').replace('ISK','').replace(' ','').replace('−','-') for k in ('buy','sell','fee','net')]
        ok('analyse : gain net hors frais',nets()[2]=='0' and int(nets()[3])==round(5.25*1240)==int(nets()[1]) and 'comptés à 0' in g.inner_text('#chartNote') and 'Seules les ventes' in g.inner_text('#chartNote'));shot('analyse-hors-frais');g.select_option('#side','buy');v=nets();ok('analyse : achats seuls',int(v[3])==-int(v[0]) and 'Seuls les achats' in g.inner_text('#chartNote'))
        g.click('#analysisReset');ok('analyse : frais de nouveau comptes','comptés à 0' not in g.inner_text('#chartNote') and nets()[2]!='0');ok('analyse : ligne du gain net',g.evaluate("[...document.querySelectorAll('#chart2 path.net')].filter(p=>p.getAttribute('stroke')==='#fff').reduce((n,p)=>n+p.getAttribute('d').split(/[ML]/).length-1,0)")==len(a['steps'])+1)
        ok('analyse : reglages gardes',g.input_value('#side')=='' and g.input_value('#step')=='day')
        g.click('#meta');g.click('#metaPanel button:nth-child(2)');g.wait_for_timeout(100);ok('analyse : aucun resultat',g.is_visible('#chartEmpty') and g.is_hidden('#charts'));g.keyboard.press('Escape');g.locator('#chartEmpty button').click();g.wait_for_timeout(100);ok('analyse : retour des graphiques',g.is_visible('#charts') and sums(g.evaluate('analysis.state()'))==whole)
        g.click('#figuresShow');g.evaluate("void(window.kept=book.trades,book={...book,trades:[...book.trades,{...book.trades[0],ref:'x',date:new Date(Date.now()-1000*86400000).toISOString()}]},renderBook())");g.wait_for_timeout(150)
        box=lambda n:g.evaluate("n=>{const s=document.querySelector('#chart'+n+' .scroll');return [s.scrollLeft,s.scrollWidth-s.clientWidth]}",n)
        ok('analyse : trois ans par jour',len(g.evaluate('analysis.state()')['steps'])==1001 and box(1)[1]>2000 and abs(box(1)[0]-box(1)[1])<2 and g.evaluate('document.documentElement.scrollWidth<=innerWidth') and 'Frais disponibles depuis' in g.inner_text('#chartNote'));g.evaluate("document.querySelector('#chart1 .scroll').scrollLeft=300");g.wait_for_timeout(150);ok('analyse : defilement commun',box(2)[0]==300 and box(3)[0]==300);shot('analyse-longue');g.evaluate("void(book={...book,trades:window.kept},renderBook())");g.select_option('#step','day');go('goOpen');go('goAll')
        many="void(window.kept=book.fees,book={...book,fees:Array.from({length:240},(_,i)=>({...book.fees.find(f=>f.amount<0),ref:'f'+i}))},renderBook())"
        g.evaluate(many);go('showFees');g.wait_for_selector('#fees[open]');view=lambda:(lambda r:r['y']+r['height']<=850)(g.locator('#feesPerPage').bounding_box())
        ok('frais : dix lignes et choix visible',g.locator('#feeRows tbody tr').count()==10 and view());shot('prelevements-240');g.select_option('#feesPerPage','100');ok('frais : cent lignes, choix toujours visible',g.locator('#feeRows tbody tr').count()==100 and view() and g.input_value('#perPage')=='10');g.select_option('#feesPerPage','10');go('feesClose');g.evaluate("void(book={...book,fees:window.kept},renderBook())")
        go('showFees');g.wait_for_selector('#fees[open]');f=g.inner_text('#fees').replace('\u202f',' ')
        ok('prelevements',g.locator('#feeTypes tbody tr').count()==4 and g.locator('#feeRows tbody tr').count()==2 and 'Sales tax' in f and 'EVE Time' in f);shot('prelevements')
        g.go_back();g.wait_for_timeout(200);ok('retour ferme les prelevements',not g.is_visible('#fees') and g.url.endswith('#all'))
        go('showFees');go('feesClose');g.wait_for_timeout(200);ok('fermer les prelevements',not g.is_visible('#fees') and g.url.endswith('#all'))
        g.go_back();g.wait_for_timeout(200);ok('precedent entre ecrans',g.get_attribute('#goOpen','aria-current')=='page')
        g.evaluate("location.hash='trades'");g.wait_for_timeout(150);ok('ancienne adresse des executions',g.get_attribute('#goSummary','aria-current')=='page' and g.input_value('#side')=='sell');g.evaluate("location.hash='inconnu'");g.wait_for_timeout(150);ok('adresse inconnue',g.get_attribute('#goSummary','aria-current')=='page');go('goOpen');ok('sens propre a la synthese',g.input_value('#side')=='')
        c.grant_permissions(['clipboard-read','clipboard-write']);row=g.locator('#lines tr').first;row.locator('.copy').click();g.wait_for_selector('.copy.done');ok('copie du nom',g.evaluate('navigator.clipboard.readText()')==row.locator('td').nth(3).inner_text().split('\n')[0].strip() and 'Nom copié' in g.inner_text('#said'))
        g.evaluate("void(navigator.clipboard.writeText=()=>Promise.reject())");g.locator('.copy:visible').last.click();g.wait_for_timeout(100);ok('copie refusee','Copie impossible' in g.inner_text('#status'));g.click('#statusClose')
        g.fill('#find','pyer');g.wait_for_timeout(400);ok('recherche',g.locator('#lines tr').count()==1 and '—' in band()[3]);g.click('#reset')
        go('goStock');g.wait_for_function("()=>document.querySelector('#assetBasis').textContent.includes('moyen')")
        cells=lambda n:[x.split('\n')[0].replace('\u202f',' ') for x in g.locator('#assetRows tbody td:nth-child('+str(n)+')').all_inner_texts()]
        ok('stocks',g.locator('#assetRows tbody tr').count()==5 and cells(1)[0]=='Mexallon' and cells(8)==['5 390','—','—','—','—'] and 'Copie de plan' in g.inner_text('#assetRows') and g.is_hidden('#book'))
        ok('blocs par categorie',g.locator('#assetBlocks button').count()==6 and flat('#assetBlocks .all').replace('ISK','').split()==['Total','des','assets','5','390'] and 'Lignes sans prix : 4' in g.get_attribute('#assetBlocks .all b','title') and g.locator('#assetBlocks .none').count()==3 and 'Date de l’inventaire' in g.inner_text('#assetDate'));shot('stocks')
        inks=g.locator('#assetBlocks button').evaluate_all('a=>a.map(e=>getComputedStyle(e).borderLeftColor)');ok('une couleur par bloc',len(set(inks))==6)
        g.click('#blocks');ok('choix des blocs',g.locator('#blocksPanel label').all_inner_texts()==['Asteroid','Blueprint','Charge','Drone','Material','Module','Ship'] and g.inner_text('#blocks')=='Blocs affichés : 5')
        g.locator('#blocksPanel label').filter(has_text='Blueprint').click();ok('affichage sans filtrer',g.locator('#assetBlocks button').count()==7 and g.locator('#assetBlocks .all').count()==1 and g.locator('#assetRows tbody tr').count()==5);shot('stocks-blocs')
        g.click('#blocksPanel button:nth-child(2)');ok('aucun bloc : total seul',g.locator('#assetBlocks button').count()==1);g.keyboard.press('Escape');ok('aucun bloc : blocs habituels',g.locator('#assetBlocks button').count()==6 and g.inner_text('#blocks')=='Blocs affichés : 5')
        ok('blocs enregistres sans categorie',g.evaluate("[[],[0],[-1],[-1,0]].every(x=>!realBlocks(x))&&realBlocks([-1,0,6]).join()==='0,6'"))
        g.click('#blocks');g.locator('#blocksPanel label').filter(has_text='Blueprint').click();g.locator('#blocksPanel .row button').last.click();ok('blocs habituels : bouton',g.locator('#assetBlocks button').count()==6 and g.is_hidden('#blocksPanel'));g.click('#blocks');g.click('#blocksPanel button:nth-child(1)');g.locator('#blocksPanel label').filter(has_text='Drone').click();g.wait_for_timeout(700)
        g.reload();g.wait_for_selector('#assetBlocks button');settle();ok('blocs conserves',g.locator('#assetBlocks button').count()==7 and g.locator('#assetBlocks .c18').count()==0);g.wait_for_function("()=>document.querySelector('#assetBasis').textContent.includes('moyen')")
        bloc=lambda name:g.locator('#assetBlocks button').filter(has_text=name).first
        before=flat('#assetBlocks .all');bloc('Module').click();ok('bloc : une seule categorie',cells(1)==['Gyrostabilizer II'] and g.inner_text('#assetCategory')=='Module' and bloc('Module').get_attribute('aria-pressed')=='true' and g.evaluate("document.activeElement.dataset.cat")=='7' and g.is_enabled('#assetReset'))
        ok('bloc : montants gardes','5 390' in bloc('Material').inner_text().replace('\u202f',' ') and 'off' in bloc('Material').get_attribute('class') and flat('#assetBlocks .all')!=before);shot('stocks-bloc-filtre')
        bloc('Ship').click();ok('bloc : ajout',sorted(cells(1))==['Gyrostabilizer II','Vexor'] and g.inner_text('#assetCategory')=='Catégories : 2');bloc('Module').click();ok('bloc : retrait',cells(1)==['Vexor'])
        g.click('#assetCategory');g.locator('#assetCategoryPanel label').filter(has_text='Material').click();g.keyboard.press('Escape');ok('bloc : suit la liste',bloc('Material').get_attribute('aria-pressed')=='true')
        bloc('Total').click();ok('bloc : total',g.locator('#assetRows tbody tr').count()==5 and g.is_disabled('#assetReset') and flat('#assetBlocks .all')==before);bloc('Ship').click();bloc('Ship').click();ok('bloc : dernier retire',g.locator('#assetRows tbody tr').count()==5);ok('bloc : sans stock',bloc('Asteroid').is_disabled())
        order=[]
        for n in range(1,9):
            for _ in range(2):g.click('#assetRows th:nth-child('+str(n)+') button');order.append(cells(n))
        ok('tri des huit colonnes',order[0]==order[1][::-1] and order[12]==sorted(order[12],key=lambda x:-int(x)) and order[13]==sorted(order[13],key=int) and order[14][0]=='5 390' and order[15][-1]=='5 390')
        g.click('#assetMeta');ok('meta-groupes',[x.strip() for x in g.locator('#assetMetaPanel label').all_inner_texts()]==['Sans méta-groupe','Tech I','Tech II'])
        g.locator('#assetMetaPanel label').filter(has_text='Sans').click();ok('filtre meta',sorted(cells(1))==['Gyrostabilizer II','Vexor'] and g.locator('#assetBlocks .none').count()==4 and 'Asteroid' in flat('#assetBlocks .none.c25'));shot('stocks-filtre')
        g.click('#assetMetaPanel button:nth-child(2)');ok('aucun meta-groupe','Aucun méta-groupe sélectionné' in g.inner_text('#assetEmpty'));g.keyboard.press('Escape');g.locator('#assetEmpty button').click()
        g.click('#assetCategory');g.click('#assetCategoryPanel button:nth-child(2)');g.locator('#assetCategoryPanel label').filter(has_text='Ship').click();g.click('#screenTitle');ok('categorie seule',cells(1)==['Vexor'] and g.inner_text('#assetGroup')=='Tous les types');g.click('#assetReset')
        g.fill('#assetFind','II gyro');g.wait_for_timeout(400);ok('recherche libre dans le stock',cells(1)==['Gyrostabilizer II'] and g.evaluate("document.activeElement.id")=='assetFind' and g.locator('#assetName').count()==0);shot('stocks-recherche')
        def total_line():
            g.wait_for_timeout(350);return g.evaluate("(()=>{const n=x=>Number(x.replace(/[^0-9]/g,'')),q=document.querySelectorAll('#assetRows tbody tr'),f=document.querySelector('#assetRows tfoot tr');return {hidden:f.hidden,cells:[...f.cells].map(c=>c.textContent),lines:q.length,quantity:[...q].reduce((v,r)=>v+n(r.cells[6].textContent),0),value:[...q].reduce((v,r)=>v+n(r.cells[7].textContent),0)}})()")
        g.fill('#assetFind','e');x=total_line();digits=lambda v:int(''.join(ch for ch in v if ch.isdigit()) or 0);print('  ',x)
        ok('stock : total des lignes trouvees',not x['hidden'] and 'Total des lignes trouvées' in x['cells'][0] and x['lines']<10 and digits(x['cells'][1])==x['quantity']>0 and abs(digits(x['cells'][2])-x['value'])<=x['lines']);shot('stocks-total')
        g.fill('#assetFind','');ok('stock : pas de total sans nom',total_line()['hidden'])
        g.fill('#assetFind','zzz');g.wait_for_timeout(400);ok('recherche sans resultat','Aucun' in g.inner_text('#assetEmpty'));g.click('#assetReset');ok('recherche videe',g.input_value('#assetFind')=='')
        ok('stocks reinitialises',g.locator('#assetRows tbody tr').count()==5 and g.locator('#assetBlocks button').count()==7)
        g.click('#assetPlace');ok('hub des stocks',g.locator('#assetPlacePanel label').all_inner_texts()[:5]==['Amarr','Jita','Dodixie','Hek','Rens']);g.locator('#assetPlacePanel label').filter(has_text='Jita').click();ok('stocks sans Jita',g.locator('#assetRows tbody tr').count()<5);g.click('#screenTitle');g.click('#assetReset')
        star=lambda:g.evaluate('stockMap.state()')
        ok('reinitialiser grise',g.is_disabled('#assetReset'));g.fill('#assetFind','vex');g.wait_for_timeout(350);ok('reinitialiser actif',g.is_enabled('#assetReset'));g.click('#assetReset');ok('reinitialiser de nouveau grise',g.is_disabled('#assetReset'))
        for w in (2000,1366,1024,390):
            g.set_viewport_size({'width':w,'height':850});ok('grands montants '+str(w),g.evaluate("[...document.querySelectorAll('#assetBlocks b')].every(b=>{const x=b.firstChild.data;b.firstChild.data='8\u202f888\u202f888\u202f888\u202f888';const fine=b.scrollWidth<=b.clientWidth&&b.offsetHeight<32;b.firstChild.data=x;return fine})&&document.documentElement.scrollWidth<=innerWidth"))
        g.set_viewport_size({'width':1366,'height':850})
        # Valuation: quantities of the first import, prices read by the page after it.
        go('goValuation');g.wait_for_function("()=>worth.state()?.days?.length&&!worth.state().late",timeout=15000);g.wait_for_timeout(200);w=g.evaluate('worth.state()');print('  valorisation',w['days'],[x['type'] for x in w['lines']])
        ok('valorisation : prix du jour',g.inner_text('#screenTitle')=='Valorisation' and g.locator('#worthBeta').count()==0 and w['days'][-1]['value'][0]>0 and any(x['type']==36 and x['quantity']>=77 and x['now']==[80,80,88] for x in w['lines']) and 'Premier jour mesuré' in g.inner_text('#worthNote') and g.is_hidden('#worthChart') and g.is_visible('#worthItems'));shot('valorisation')
        g.locator('#worthModes button').nth(1).click();ok('valorisation : prix d’Amarr','+10\u202f%' in g.inner_text('#worthItems').replace('\u00a0','\u202f') and g.locator('#worthModes button').nth(1).inner_text()=='Prix d’Amarr');g.locator('#worthModes button').first.click()
        with g.expect_response(lambda r:'action=price-history' in r.url):g.locator('#worthItems tbody button.link').first.click()
        g.wait_for_function("()=>/Aucun échange/.test(document.querySelector('#curveSaid').textContent)");ok('valorisation : aucun echange',g.is_visible('#curveBox'));g.click('#curveClose');ok('valorisation : ferme',g.is_hidden('#curveBox'))
        go('goReview');g.wait_for_selector('#reviewWho tbody tr');ok('analyse du stock',g.inner_text('#screenTitle')=='Analyse du stock' and g.locator('#reviewCards>*').count()==2 and g.locator('#reviewItems tbody .copy').count()==g.locator('#reviewItems tbody tr').count()>0);shot('analyse-stock')
        g.evaluate('scrollTo(0,0)');go('goMap');g.wait_for_function('()=>stockMap.state().places.length');g.wait_for_timeout(300);s=star();print('  ',s);ok('carte',s['places'][0]=='s30000142' and g.locator('.mapPlace').count()==len(s['places'])+len(s['lost']) and '5 390 ISK' in flat('#mapSide') and g.is_hidden('#assets') and g.is_hidden('#blocks') and 'moyen' in g.inner_text('#mapBasis') and 'Date de l’inventaire' in g.inner_text('#mapDate'));shot('carte')
        ok('carte dessinee',g.evaluate("(()=>{const c=document.querySelector('#mapCanvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,s=new Set;for(let i=0;i<d.length;i+=404)s.add(d[i]>>4<<8|d[i+1]>>4<<4|d[i+2]>>4);return s.size})()")>40)
        at=g.locator('#mapCanvas').bounding_box();x,y=[v for k,*v in s['spots'] if k=='s30000142'][0];g.mouse.click(at['x']+x,at['y']+y);g.wait_for_timeout(900);s=star()
        ok('detail du lieu',s['open']=='s30000142' and s['near']>5 and 'The Forge' in flat('#mapSide') and 'Mexallon' in flat('#mapSide') and 'Quantité : 77' in flat('#mapSide') and 'Amarr 34' in flat('.jumps') and 'Jita 0' in flat('.jumps') and g.evaluate('[stockMap.jumps(30000142,30002187),stockMap.jumps(30000142,30002510),stockMap.jumps(30002187,30000144)]')==[[34,0],[24,0],[33,0]] and g.is_hidden('#mapKey'));shot('carte-detail')
        g.click('#mapBack');g.click('#mapItem');ok('carte : liste des objets',g.locator('#mapItemPanel .one').count()>=4 and g.locator('#mapItemPanel input[type=checkbox]').count()==0);g.keyboard.type('mexa');g.wait_for_timeout(60);shot('carte-choix');g.keyboard.press('Enter');g.wait_for_timeout(800);s=star()
        ok('carte : un objet',s['one']=='Mexallon' and s['places']==['s30000142'] and not s['lost'] and s['near']>5 and g.inner_text('#mapItem')=='Mexallon' and 'Quantité : 77' in flat('#mapSide') and 'Lieux : 1' in flat('#mapSide') and g.is_enabled('#mapReset'));shot('carte-objet')
        g.click('#mapCategory');g.click('#mapCategoryPanel button:nth-child(2)');g.locator('#mapCategoryPanel label').filter(has_text='Ship').click();g.keyboard.press('Escape');g.wait_for_timeout(100);ok('carte : categorie sans l’objet',star()['one'] is None and g.inner_text('#mapCategory')=='Ship' and g.inner_text('#mapItem')=='Tous les objets')
        ok('carte : filtres sur la ligne des comptes',g.evaluate("['mapCategory','mapItem','accounts'].map(i=>Math.round(document.getElementById(i).getBoundingClientRect().top)).every((y,_,a)=>Math.abs(y-a[0])<3)&&document.getElementById('mapCategory').getBoundingClientRect().left>document.getElementById('characters').getBoundingClientRect().right"));shot('carte-filtres')
        g.click('#mapItem');ok('carte : objets de la categorie',g.locator('#mapItemPanel .one').all_inner_texts()==['Vexor']);g.locator('#mapItemPanel .one').click();g.wait_for_timeout(100);s=star();ok('carte : objet sans prix',s['one']=='Vexor' and len(s['places']+s['lost'])>0)
        g.click('#mapReset');g.wait_for_timeout(800);s=star();ok('carte reinitialisee',s['one'] is None and s['near']<1.1 and s['places'][0]=='s30000142' and g.is_disabled('#mapReset'));g.locator('.mapPlace').first.click();g.wait_for_timeout(800);s=star()
        g.mouse.move(at['x']+200,at['y']+200);g.mouse.down();g.mouse.move(at['x']+260,at['y']+240);g.mouse.up();g.wait_for_timeout(100);x2=[v for k,*v in star()['spots'] if k=='s30000142'][0][0];ok('carte deplacee',abs(x2-s['spots'][0][1]-60)<2)
        g.mouse.wheel(0,-300);g.wait_for_timeout(150);ok('zoom a la molette',star()['near']>s['near']);g.click('#mapBack');g.wait_for_timeout(900);ok('retour a la carte entiere',abs(star()['near']-1)<.05 and star()['open'] is None)
        go('goTreasury');g.wait_for_selector('#cashRows tbody tr');ok('tresorerie par semaine par defaut',g.input_value('#cashStep')=='week');g.select_option('#cashStep','month');g.wait_for_timeout(200);money=g.evaluate('finance.state().cash.at(-1)');print('  ',{k:money[k] for k in ('whole','gap','sell','buy','held','gift','more','begin','end')})
        ok('tresorerie : calcul egal au portefeuille',money['whole'] and abs(money['gap'])<1 and money['held']==-40 and money['gift']==-500 and money['more']==1050 and money['end']==1234568.5 and abs(money['begin']+money['in']+money['out']+money['other']-money['end'])<1 and 'Écart' not in g.inner_text('#cashRows') and g.is_hidden('.mapField >> nth=0'));shot('tresorerie')
        g.select_option('#cashStep','day');g.wait_for_timeout(150);d=g.evaluate('finance.state().cash');ok('tresorerie par jour',2<len(d)<=12 and all(abs(x['gap'] or 0)<1 for x in d) and all(abs(x['end']-y['begin'])<.01 for x,y in zip(d,d[1:]) if x['whole'] and y['whole']));g.select_option('#cashStep','month')
        go('goBalance');g.wait_for_timeout(200);ok('bilan : premiere mesure','Première mesure' in g.inner_text('#balanceNote') and g.evaluate("(()=>{const r=id=>[...document.querySelectorAll('#'+id+' .sum td')].map(e=>e.textContent).join();return r('assetSide')===r('sourceSide')})()"))
        # Two valuations a month apart: both sides stay equal, and a missing movement is shown.
        x=g.evaluate("""()=>{const id=all()[0].id,now=Date.now(),day=86400000,k=t=>new Date(t).toISOString().slice(0,10),old=now-40*day;window.keptLedger=book.ledger
         const T=book.rows.filter(r=>r.mode==='trades'&&r.character===id).reduce((v,r)=>v+r.price*r.total*(r.buy?-1:1),0),F=book.fees.filter(f=>f.character===id).reduce((v,f)=>v+f.amount,0)
         book.ledger={moves:[[id,new Date(now-3600000).toISOString(),'player_donation',-300],[id,new Date(now-3600000).toISOString(),'bounty_prizes',700],[id,new Date(now-3600000).toISOString(),'market_escrow',-90]],
          days:[[id,k(old),{m:{at:old,w:1000,e:10,o:200,s:3000,p:0,u:0}}],[id,k(now),{m:{at:now,w:1000+T+F-300+700-90,e:100,o:500,s:2900,p:0,u:1}}]]}
         renderBook();const s=finance.state().balance,rows=()=>['assetSide','sourceSide'].map(i=>[...document.querySelectorAll('#'+i+' .sum td')].map(e=>e.textContent).join()),even=rows(),gap=document.querySelector('#sourceSide').innerText.includes('Écart')
         book.ledger.days[1][2].m.w+=5000;renderBook();return {result:s.during.result,want:T+F+700+200,given:s.during.given,g:s.during.gap,even:even[0]===even[1],gap,later:rows()[0]===rows()[1],shown:document.querySelector('#sourceSide').innerText.includes('Écart')}}""");print('  ',x)
        ok('bilan : actif egal au passif',abs(x['result']-x['want'])<.01 and x['given']==-300 and abs(x['g'])<.01 and x['even'] and not x['gap'] and x['later'] and x['shown']);g.evaluate("void(book.ledger=keptLedger,renderBook())")
        # A purchase paid from blocked ISK counts once, also when the journal starts inside the period. Before the journal, only the purchase is known.
        go('goTreasury');x=g.evaluate("""()=>{const c=all()[0],now=Date.now(),day=86400000,iso=t=>new Date(t).toISOString(),start=Date.parse(iso(now).slice(0,10)),keep=[book,c.known,c.balance]
         const T=(at,v)=>({mode:'trades',character:c.id,buy:true,location:7,total:1,left:0,price:v,date:iso(at),type:34,ref:'e'+at})
         c.known=[[start,now]];c.balance=5e12;book={...book,study:null,trades:undefined,orders:undefined,rows:[T(now-1000,100),T(now-70*day,40)],fees:[],ledger:{moves:[[c.id,iso(now-1000),'market_escrow',-100],[c.id,iso(now-70*day),'market_escrow',-40]],days:[[c.id,iso(now).slice(0,10),{a:5e12+100,b:5e12,i:0,o:0}]]}}
         const read=step=>{$('cashStep').value=step;renderBook();return finance.state().cash.map(v=>[v.whole,v.held,v.buy])},year=read('year'),month=read('month'),bars=[...document.querySelectorAll('#cashChart rect.out')].map(e=>+e.getAttribute('height')),names=[...document.querySelectorAll('#cashChart text.name')].map(e=>e.textContent)
         ;[book,c.known,c.balance]=keep;$('cashStep').value='month';renderBook();return {year,month,bars,names}}""");print('  ',x)
        ok('tresorerie : achat bloque compte une fois',all(not v[1] for v in x['year']+x['month']) and x['month'][0]==[False,None,-40] and sum(v[2] for v in x['month'])==-140)
        ok('tresorerie : mouvements visibles a cote d’un grand solde',max(x['bars'])>30 and len(x['names'])==2 and 'ne part pas de zéro' in x['names'][1])
        # Profit centres: a known sale, exact to the ISK, the same total in the three views.
        go('goCentres');g.wait_for_timeout(200)
        x=g.evaluate("""()=>{const id=all()[0].id,now=Date.now(),[at,later,alone]=[0,60000,120000].map(n=>new Date(now-n).toISOString()),before=new Date(now-86400000*40).toISOString(),day=at.slice(0,10),T=(character,buy,location,total,price,date,type=34)=>({mode:'trades',character,buy,location,total,left:0,price,date,type,ref:'x'+Math.random()})
         window.keptBook=book;const w=(id,l)=>[id,day,{m:{at:now,w:0,e:l.reduce((v,x)=>v+x[3],0),o:l.reduce((v,x)=>v+x[2],0),s:l.reduce((v,x)=>v+x[1],0),p:0,u:0,l}}]
         book={...book,study:null,rows:[T(id,true,99,100,10,before),T(id,false,60003760,60,15,later),T(id,false,99,80,20,at),T(id,false,99,5,7,at,35)],fees:[{character:id,date:later,kind:'transaction_tax',amount:-9},{character:id,date:alone,kind:'brokers_fee',amount:-4}],ledger:{moves:[],days:[w(id,[[60003760,700,200,100],[99,2600,400,0]])]}}
         const seen=['place','account','character'].map(v=>{document.querySelector('#centreBy').value=v;renderBook();return {total:profit.state().centres.total,left:profit.state().centres.left}})
         document.querySelector('#centreBy').value='place';renderBook();return {seen,list:profit.state().centres.list,loose:profit.state().centres.loose}}""");print('  ',x)
        # 60 sold at 15, bought 10: 300. Then 40 of 80 known at 20: 400. Tax 9. Broker fee 4, no order at that moment: share of the known sales, 1700/2535.
        whole=x['seen'][0]['total'];part=4*1700/2535;jita=next(r for r in x['list'] if r['key']==60003760);rest=next(r for r in x['list'] if r['key']==0)
        ok('centres : couts, frais et total',whole['sell']==2535 and whole['unknown']==835 and whole['cost']==1000 and abs(whole['fee']+9+part)<.01 and abs(whole['result']-(700-9-part))<.01 and whole['tied']==4000 and all(abs(s['total'][k]-whole[k])<.01 for s in x['seen'] for k in whole) and jita['result']==291 and rest['result']==400 and rest['tied']==3000 and abs(x['loose']['fee']+part)<.01)
        ok('centres : ordres en cours sans le stock',whole['busy']==700 and jita['busy']==300 and rest['busy']==400 and all(abs(v['total']['busy']-whole['busy'])<.01 for v in x['seen']) and all(0<=r['busy']<=r['tied']+.01 for r in x['list']) and 'Dont ordres en cours' in g.inner_text('#centreRows'))
        ok('centres : cout inconnu signale','coût d’achat inconnu' in g.inner_text('#centreNote') and 'Frais non rattachés' in g.inner_text('#centreRows'));shot('centres')
        g.click('#legendInfo .info');ok('explication de l’ISK immobilise','la valeur de votre stock' in g.inner_text('#dialogText'));g.keyboard.press('Escape');g.wait_for_timeout(100);ok('explication fermee',g.is_hidden('#dialogText'))
        g.click('#hubAll');g.wait_for_timeout(100);ok('centres : toutes les stations',g.locator('#centreRows tbody tr').count()==4 and g.is_hidden('#hubsField'));g.click('#hubMain')
        g.evaluate("void(book=keptBook,book.study=null,renderBook())");g.click('#hubs')
        # The choice is sent 300 ms after the last click: reload only once it is saved.
        with g.expect_response(lambda r:'action=prefs' in r.url):g.locator('#hubsPanel input[type=checkbox]:checked').first.click()
        settle();ok('choix des hubs','4' in g.inner_text('#hubs'));shot('centres-choix')
        g.keyboard.press('Escape');g.reload();g.wait_for_selector('#profile:not([hidden])');settle();g.wait_for_timeout(300);ok('choix des hubs garde','4' in g.inner_text('#hubs') and g.evaluate('prefs.hubs.length')==4)
        g.click('#hubs')
        with g.expect_response(lambda r:'action=prefs' in r.url):g.locator('#hubsPanel button').filter(has_text='Revenir aux 5 hubs').click()
        settle();ok('retour aux 5 hubs','5' in g.inner_text('#hubs') and g.evaluate('prefs.hubs')is None)
        # Forecast: 60 sold in the last 30 known days at 100, 100 left, so 2 a day.
        go('goForecast');g.wait_for_timeout(200)
        x=g.evaluate("""()=>{const id=all()[0].id,day=86400000,now=Date.now(),iso=t=>new Date(t).toISOString();window.keptBook=book;const T=(ago,total)=>({mode:'trades',character:id,buy:false,location:7,total,left:0,price:100,date:iso(now-ago*day),type:34,ref:'y'+ago})
         const reset={sold:undefined,began:undefined,study:undefined},O=(ref,left,price,age,type=34)=>({mode:'open',character:id,buy:false,location:7,total:left,left,price,date:iso(now-age*day),days:90,type,ref})
         for(const c of all())c.synced=now/1000
         book={...book,...reset,rows:[T(1,20),T(8,20),T(15,20),T(100,1),O('a',10,100,0),O('b',90,110,60),O('c',5,1000,0,35)],fees:[{character:id,date:iso(now-day),kind:'transaction_tax',amount:-600}],ledger:{moves:[],days:[[id,iso(now-10*day).slice(0,10),{f:{at:now-10*day,o:[[34,7,50,100,0]]}}]]}}
         renderBook();const s=profit.state();const text=document.querySelector('#forecastRows').innerText;return {f:s.forecast,past:s.past,text}}""");print('  ',x['f'],x['past'])
        # Tax 10 %. 30 days at 2 a day: 10 at 100 first, then 50 at 110, the second order ending on day 30.
        ok('prevision : rythme, ordre et taxe',abs(x['f']['mid']-(10*90+50*99))<5 and x['f']['orders']==3 and x['f']['blind']==1 and x['f']['low']<x['f']['mid']<=x['f']['high'] and 'Invendus estimés' in x['text'] and 'Non compté' in x['text'])
        # Ten days ago the only sale of the 30 days before was that of day 15. The sale of day 8 came within the 7 days. No tax was known yet.
        ok('prevu et realise',len(x['past'])==1 and x['past'][0]['days']==7 and abs(x['past'][0]['planned']-20/30*7*100)<1 and abs(x['past'][0]['real']-20*100)<1);shot('prevision')
        ok('prevision : avertissement','pas une promesse' in g.inner_text('#forecastNote'));g.evaluate("void(book=keptBook,renderBook())")
        # Two methods, never mixed. 34 sold ten times, 35 three times, 36 never; market of 4 a day for each.
        asks=[];silent=[]
        def offer(route):
            items=json.loads(route.request.post_data)['items'];asks.append(len(items));route.fulfill(json={'market':[{'type':i['type'],'place':i['place'],'pace':4,'volume':40,'rivals':4} for i in items if i['type'] not in silent]})
        g.route('**/api/ema?action=market',offer)
        look="""()=>{const s=profit.state();return {f:s.forecast,past:s.past,rows:[...document.querySelectorAll('#forecastRows tbody tr')].map(e=>e.innerText),axis:[...document.querySelectorAll('#forecastChart text[text-anchor=end]')].map(e=>e.textContent)}}"""
        g.evaluate("""()=>{const id=all()[0].id,day=86400000,now=Date.now(),iso=t=>new Date(t).toISOString();window.keptBook=book
         const T=(n,type)=>({mode:'trades',character:id,buy:false,location:7,total:3,left:0,price:100,date:iso(now-(n*2+1)*day),type,ref:'z'+type+n}),O=(type,age)=>({mode:'open',character:id,buy:false,location:7,region:10000002,total:900,left:900,price:100,date:iso(now-age*day),days:90,type,ref:'q'+type})
         const week=(n,m,o)=>[id,iso(now-n*day).slice(0,10),{f:{at:now-n*day,...m&&{m},o}}]
         book={...book,sold:undefined,began:undefined,study:undefined,rows:[...Array(10).keys()].map(n=>T(n,34)).concat([0,1,2].map(n=>T(n,35)),[T(40,37)],[O(34,1),O(35,1),O(36,20)]),fees:[],ledger:{moves:[],days:[week(9,2,[[34,7,900,100,0,5],[36,7,900,100,0]]),week(16,0,[[34,7,900,100,0,5,1]])]}}
         renderBook()}""")
        x=g.evaluate(look);print('  ',x['f'],x['past']);ok('prevision : vos ventes par defaut',not x['f']['market'] and x['f']['blind']==1 and abs(x['f']['mid']-100*30*(1+9/30))<5 and not asks and g.get_attribute('[data-way=own]','aria-pressed')=='true' and len(x['past'])==2)
        ok('prevision : echelle sans repetition',len(set(x['axis']))==len(x['axis']))
        with g.expect_response(lambda r:'action=prefs' in r.url) as r:g.click('[data-way=market]')
        g.wait_for_function("()=>profit.state().forecast.read===3");x=g.evaluate(look);print('  ',x['f'],x['past'])
        ok('prevision : le marche seulement',r.value.json()['prefs']['forecast']=='market' and x['f']['market'] and asks==[3] and x['f']['blind']==0 and abs(x['f']['mid']-3*100*30*4)<5 and all('Faible' in y for y in x['rows']) and abs(x['f']['low']-.4*x['f']['mid'])<5 and 'plus cher que le marché' in g.inner_text('#forecastNote') and g.get_attribute('[data-way=market]','aria-pressed')=='true')
        # Only the week recorded with this method, and only the order whose pace was known then.
        ok('prevu et realise : le marche',len(x['past'])==1 and abs(x['past'][0]['planned']-7*5*100)<1);shot('prevision-marche')
        g.click('#forecastHow');ok('prevision : explication',all(w in g.inner_text('#dialogText') for w in ('VOS VENTES','LE MARCHÉ','COMBINÉE','jamais mélangées','Monte-Carlo')));shot('prevision-explication');g.click('#dialogOk')
        # More items than CCP allows at once: the first sixty now, the others later, and the screen says so.
        g.evaluate("""()=>{const o=book.rows.find(r=>r.ref==='q34');book={...book,rows:book.rows.concat([...Array(70).keys()].map(n=>({...o,type:500+n,ref:'w'+n})))};const real=Date.now;window.realNow=real;Date.now=()=>real()+62000;renderBook()}""")
        g.wait_for_function("()=>profit.state().forecast.read===63");ok('prevision : lecture en plusieurs fois',asks==[3,20,20,20] and '63 sur 73' in g.inner_text('#forecastMethod') and g.evaluate("profit.state().forecast.blind")==10)
        g.evaluate("()=>{const real=window.realNow;Date.now=()=>real()+124000;renderBook()}");g.wait_for_function("()=>profit.state().forecast.read===73");ok('prevision : lecture complete',sum(asks)==73 and g.inner_text('#forecastMethod')=='')
        g.evaluate("void(Date.now=window.realNow)");g.unroute('**/api/ema?action=market')
        with g.expect_response(lambda r:'action=prefs' in r.url):g.click('[data-way=own]')
        ok('prevision : retour a vos ventes',not g.evaluate("profit.state().forecast.market"))
        # Third method: an item never sold counts, the range is in order, the choice is kept, the advice changes nothing alone.
        with g.expect_response(lambda r:'action=prefs' in r.url) as r:g.click('[data-way=combined]')
        x=g.evaluate(look);print('  ',x['f']);ok('prevision : combinee',r.value.json()['prefs']['forecast']=='combined' and x['f']['way']=='combined' and x['f']['blind']==0 and 0<=x['f']['low']<=x['f']['mid']>0 and x['f']['mid']<=x['f']['high'] and 'guerre' in g.inner_text('#forecastNote') and g.locator('#forecastWays [aria-pressed=true]').count()==1);shot('prevision-combinee')
        g.click('[data-way=own]');g.click('#forecastAdvice');text=g.inner_text('#adviceBox');shot('prevision-conseil');ok('prevision : conseil','Méthode conseillée' in text and 'Vous restez libre' in text and g.evaluate("profit.state().forecast.way")=='own')
        if g.is_visible('#adviceUse'):
            g.click('#adviceUse');ok('prevision : conseil suivi',g.evaluate("profit.state().forecast.way")!='own' and not g.is_visible('#adviceBox'));g.click('[data-way=own]')
        else:g.click('#adviceClose')
        g.wait_for_timeout(900);g.evaluate("void(book=keptBook,renderBook())")
        go('goAbout');g.wait_for_timeout(150);ok('a propos',all(w in g.inner_text('#aboutScreen') for w in ('vue consolidée','historique long','Dart Ofrez','Sur smartphone','vue simplifiée')) and 'ni vendues' not in g.inner_text('#aboutScreen'));ok('a propos : forum',g.get_attribute('#aboutScreen #aboutForum','href').startswith('https://forums.eveonline.com/t/') and g.is_visible('#aboutForum'));ok('a propos : code source',g.is_visible('#aboutScreen #aboutCode') and 'licence MIT' in g.inner_text('#aboutScreen') and g.get_attribute('#aboutCode','href')=='https://github.com/Dart-Zeta/Eve-Market-Agregator-Cloud');shot('a-propos')
        go('goStock')
        for pilot in 'bc':
            if g.is_hidden('#add'):go('goAccounts')
            before=g.locator('.pilot').count();g.click('#add');g.wait_for_function('n=>document.querySelectorAll(".pilot").length>n',arg=before,timeout=15000);settle();who={'b':'Bo','c':'Cy'}[pilot];ok('ajout sans fenetre '+who,not g.is_visible('#dialog') and who+' est ajouté au compte '+who+'.' in g.inner_text('#status'));shot('ajout-'+pilot)
        ok('stocks des comptes',g.locator('.pilot').first.locator('td').nth(4).inner_text()=='5' and 'connecté' in g.locator('.pilot').first.inner_text() and g.locator('#people .account').count()==3 and g.locator('.pilot').first.bounding_box()['height']<60 and g.evaluate("(e=>e.scrollWidth<=e.clientWidth+1)(document.querySelector('#list'))"))
        ok('trois personnages',g.locator('.pilot').count()==3);shot('comptes')
        folk=lambda:g.evaluate("profile.accounts.map(a=>a.label+':'+a.characters.map(c=>c.name))");was=folk();rows=lambda:g.evaluate("book.rows.length");kept=rows()
        g.locator('.move').nth(1).click();ok('changer de compte : choix','Bo' in g.inner_text('#dialogText') and g.is_visible('#dialogSelect') and g.is_hidden('#dialogInput') and g.locator('#dialogSelect option').count()>=1);shot('changer-compte');g.click('#dialogCancel');ok('changer de compte : annuler',folk()==was)
        g.locator('.move').nth(1).click();g.select_option('#dialogSelect',label='Ana');g.click('#dialogOk');settle();ok('changer de compte',folk()[0]=='Ana:Ana,Bo' and len(folk())==2 and rows()==kept and 'Bo est maintenant dans le compte Ana' in g.inner_text('#status'))
        g.locator('.pilot',has_text='Bo').locator('.move').click();g.select_option('#dialogSelect',label='Nouveau compte');g.click('#dialogOk');settle();ok('changer de compte : nouveau',sorted(folk())==['Ana:Ana','Bo:Bo','Cy:Cy'] and rows()==kept)
        # Back to the first order, for the checks that follow.
        for label in ('Ana','Nouveau compte'):g.locator('.pilot',has_text='Cy').locator('.move').click();g.select_option('#dialogSelect',label=label);g.click('#dialogOk');settle()
        ok('changer de compte : retour',folk()==['Ana:Ana','Bo:Bo','Cy:Cy']);g.click('#statusClose') if g.is_visible('#statusClose') else None
        g.evaluate("window.safe=JSON.stringify(profile);profile.accounts[0].characters.push(...[1,2,3].map(n=>({...profile.accounts[0].characters[0],id:900+n,name:'Nom'+n,current:false})));draw()")
        full=lambda:g.is_visible('.tooMany') and '3 personnages au plus' in g.inner_text('.tooMany') and g.evaluate('document.documentElement.scrollWidth<=innerWidth')
        ok('compte trop rempli',full());shot('compte-trop-rempli');g.set_viewport_size({'width':390,'height':844});g.wait_for_timeout(200);ok('compte trop rempli : smartphone',full());shot('compte-trop-rempli-390');g.set_viewport_size({'width':1366,'height':850})
        g.evaluate("profile=JSON.parse(safe);draw()")
        toggle=lambda n:g.locator('.pilot').nth(n).locator('.switch')
        ok('import actif par defaut',[toggle(n).get_attribute('aria-checked') for n in range(3)]==['true']*3)
        g.click('#sync');settle();ok('deja a jour en une phrase','CCP renouvelle les ordres toutes les 20 minutes' in g.inner_text('#jobs') and g.is_hidden('#jobsList') and g.is_visible('#jobsMore'));shot('deja-a-jour');g.click('#jobsMore');ok('detail deja importe','Déjà importé à' in g.inner_text('#jobsList') and 'nouveaux ordres possibles à' in g.inner_text('#jobsList'));shot('deja-a-jour-detail')
        for n in range(3):toggle(n).click();settle()
        ok('import desactive',toggle(2).get_attribute('aria-checked')=='false' and 'Désactivé' in toggle(2).inner_text());shot('comptes-desactives');g.click('#sync');g.wait_for_timeout(300);ok('tous desactives','désactivé pour tous vos personnages' in g.inner_text('#status'));g.click('#statusClose')
        go('goOpen');ok('note des donnees anciennes',all(x in g.inner_text('#lastImport') for x in ('Import désactivé','Ana','Bo','Cy')));shot('note-desactive');go('goAccounts')
        for n in range(2):toggle(n).click();settle()
        g.click('#sync');settle();g.click('#jobsMore');ok('personnage ignore','Ignorés, import désactivé' in g.inner_text('#jobs') and 'Cy' in g.inner_text('#jobs .skipped') and g.locator('#jobsList li:not(.skipped)').count()==2);go('goOpen');ok('dernier import sans le personnage desactive','2/2 comptes' in g.inner_text('#lastImport') and 'Import désactivé : Cy' in g.inner_text('#lastImport'));go('goAccounts');g.reload();g.wait_for_selector('.pilot');settle();go('goAccounts') if g.is_hidden('#add') else None;ok('choix conserve',toggle(2).get_attribute('aria-checked')=='false');toggle(2).click();settle();ok('import reactive',toggle(2).get_attribute('aria-checked')=='true')
        g.evaluate("fetch('/test?revoke=b&hours=2&extra=1')")
        g.evaluate("fetch('/test?slow=900')");g.wait_for_timeout(200);g.click('#sync');g.wait_for_timeout(300)
        state=lambda n:g.locator('#jobsList li').nth(n).inner_text()
        ok('progression','Import en cours' in state(0) and 'En attente' in state(2) and '0 / 3' in g.inner_text('#jobsTitle') and g.is_visible('#jobsHint') and g.is_disabled('#sync') and g.is_disabled('#add'));shot('import')
        go('goOpen');ok('ecrans utilisables pendant l’import',g.locator('#lines tr').count()>0 and g.is_visible('#jobs'))
        g.fill('#find','pyer');g.wait_for_timeout(300);ok('filtres pendant l’import',0<g.locator('#lines tr').count()<12);g.fill('#find','')
        settle();text=g.inner_text('#jobs');print('  ',text.replace('\n',' | '))
        ok('import termine','3 / 3' in text and 'à vérifier' in text and 'Autorisation à renouveler' in state(1) and 'Terminé' in state(2) and g.is_enabled('#sync') and g.is_visible('#jobsClose'))
        # The new order has no execution yet: with the default sort it is on the second page.
        for _ in 2*[0]:g.locator('#columns th').first.locator('button').click()
        ok('nouvel ordre de vente',g.locator('.new').count()==1 and 'Ventes' in g.locator('#lines tr').filter(has=g.locator('.new')).inner_text() and 'première fois' in g.get_attribute('.new','title'));shot('nouveau')
        ok('dix lignes par page',g.locator('#lines tr').count()==10 and g.inner_text('#pageNo')=='1 / 2');g.click('#next');ok('page suivante',g.locator('#lines tr').count()==4 and g.is_disabled('#next'));shot('pages')
        g.select_option('#perPage','50');ok('cinquante lignes',g.locator('#lines tr').count()==14 and g.is_visible('#pager') and g.inner_text('#pageNo')=='1 / 1')
        names=lambda:g.locator('#access button').all_inner_texts();seen=[]
        for name in ('goOpen','goAll','goStock','goBalance','goAbout','goAccounts'):go(name);seen.append(g.is_visible('#access') and names()==['Renouveler : Bo'])
        ok('acces refuse : message sur chaque ecran',all(seen) and 'CCP refuse' in g.inner_text('#access') and 'à vérifier' not in g.inner_text('#orderWarning'));go('goOpen');shot('acces-refuse')
        g.set_viewport_size({'width':390,'height':844});g.wait_for_timeout(300);high=g.locator('#access button').bounding_box();ok('acces refuse : smartphone',high['height']>=44 and g.evaluate('document.documentElement.scrollWidth<=innerWidth'));shot('acces-refuse-390')
        g.evaluate("window.kept=JSON.stringify(profile);profile.accounts.push({id:999,label:'X',characters:[1,2,3].map(n=>({...profile.accounts[0].characters[0],id:900+n,name:'Nom'+n,status:'revoked'}))});drawAccess()");ok('acces refuse : plusieurs',len(names())==4 and names()[3].startswith('+ 1'))
        g.evaluate("profile=JSON.parse(kept);drawAccess()");g.set_viewport_size({'width':1366,'height':850});g.wait_for_timeout(300);go('goOpen')
        go('goAll');ok('nouveau : ordres en cours seulement',g.locator('.new').count()==0);go('goOpen')
        ok('comptes a jour',g.inner_text('#lastImport').endswith('2/3 comptes') and g.inner_text('#nextRead')!='');g.click('#lastImport button');ok('detail du dernier import',all(x in g.inner_text('#dialogText') for x in ('Ana','Bo','Cy')));g.click('#dialogOk')
        g.click('#jobsClose');ok('progression fermee',g.is_hidden('#jobs'));g.evaluate("fetch('/test?slow=0')");g.wait_for_timeout(1000)
        for lang in ('en','ru','zh-CN','pt','it','de','es','is','nl','ko','ja','pl','fr'):
            g.select_option('#lang',lang);settle();ok('langue '+lang,g.inner_text('#category')!='' and (lang=='fr' or 'Toutes' not in g.inner_text('#category')) and g.get_attribute('html','lang')==lang and 'undefined' not in g.inner_text('body') and 'Pyerite' in g.inner_text('#lines') and 'EVE Time' in g.inner_text('#lastImport') and g.is_hidden('#statusBox') and not g.evaluate("/[AP]M|오전|오후|上午|下午|午[前後]/.test(document.querySelector('#lastImport').textContent)") and g.evaluate("(e=>e.scrollWidth<=e.clientWidth+1)(document.querySelector('#book .gridWrap'))"))
            go('goAnalysis');g.wait_for_timeout(120);ok('analyse '+lang,g.evaluate("document.documentElement.scrollWidth<=innerWidth") and 'undefined' not in g.inner_text('body') and (lang=='fr' or 'Nombre' not in g.inner_text('#title1')));shot('analyse-'+lang);go('goAccounts');ok('comptes '+lang,g.evaluate("document.documentElement.scrollWidth<=innerWidth&&(e=>e.scrollWidth<=e.clientWidth+1)(document.querySelector('#list'))"));shot('comptes-'+lang);go('goOpen')
            ok('titre sur une ligne '+lang,all((g.click('#'+s),g.wait_for_timeout(80),g.locator('.head').first.bounding_box()['height']<50 and g.evaluate("document.documentElement.scrollWidth<=innerWidth"))[2] for s in ('goSummary','goStock','goMap','goBalance','goTreasury','goCentres','goForecast','goAbout','goOpen')))
            if lang in('is','nl','ko','ja','pl'):
                shot('langue-'+lang);go('goSummary');g.wait_for_timeout(150);shot('synthese-'+lang);ok('synthese '+lang,g.evaluate("document.documentElement.scrollWidth<=innerWidth"));go('goOpen')
        g.reload();g.wait_for_selector('#profile:not([hidden])');settle();ok('session conservee',g.is_visible('#profile') and g.locator('#lines tr').count()==14 and g.input_value('#perPage')=='50')
        # Time zone: hours and days follow it everywhere but in the Finances screens.
        cellTime=lambda:g.evaluate("(()=>{const r=book.rows.find(r=>r.mode==='open'&&'#'+r.ref===document.querySelector('#lines td').title);return [document.querySelector('#lines td').innerText.split('\\n').pop(),r.date.slice(11,19)]})()")
        seen=cellTime();ok('fuseau : EVE Time par defaut',seen[0]==seen[1] and g.input_value('#zone')=='' and g.locator('#zone option').first.inner_text()=='EVE Time (UTC)' and 'EVE Time' in g.inner_text('#periodZone') and g.locator('#zone option').count()>300)
        go('goTreasury');figures=lambda:g.evaluate("[...document.querySelector('#finance').children].filter(e=>e.id!=='financeZone').map(e=>e.innerText).join('|')");money=figures();ok('fuseau : pas de note en EVE Time',g.is_hidden('#financeZone'));go('goOpen')
        with g.expect_response(lambda r:'action=prefs' in r.url):g.select_option('#zone','Asia/Katmandu')
        settle();seen=cellTime();gap=lambda x:int(x[:2])*60+int(x[3:5]);ok('fuseau : heures decalees',(gap(seen[0])-gap(seen[1]))%1440==345 and 'Katmandu' in g.inner_text('#periodZone'));shot('fuseau')
        ok('fuseau : debut du jour',g.evaluate("(()=>{const x=startOf('day');return new Date(+x).toISOString().slice(11,16)})()")=='18:15')
        go('goTreasury');ok('fuseau : finances en EVE Time',g.is_visible('#financeZone') and 'ISK' in money and money==figures())
        g.reload();g.wait_for_selector('#profile:not([hidden])');settle();ok('fuseau garde',g.input_value('#zone')=='Asia/Katmandu')
        with g.expect_response(lambda r:'action=prefs' in r.url):g.select_option('#zone','')
        settle();go('goOpen')
        # List of changes: nothing for a new player, then a window for the one who has not read the last releases.
        ok('nouveautes : rien pour un nouveau joueur',g.is_hidden('#newsBox'));go('goNews');ok('nouveautes : a la demande',g.locator('#newsScreen li').count()>=9 and g.locator('#newsScreen h3').all_inner_texts()==['27 décembre 2026','26 décembre 2026','25 décembre 2026','24 décembre 2026'] and g.locator('#newsScreen h4').all_inner_texts()==['Fonctions','Interface et ergonomie','Fonctions','Interface et ergonomie','Fonctions','Fonctions','Interface et ergonomie'] and 'Un compte EVE contient' in g.locator('#newsScreen li').first.inner_text() and 'Menu' in g.locator('#newsScreen ul').nth(1).inner_text() and g.get_attribute('#goNews','aria-current')=='page');shot('nouveautes');go('goOpen')
        old={'news':17,'since':None}
        def older(route):
            answer=route.fetch();route.fulfill(response=answer,json={**answer.json(),**old})
        g.route('**/api/ema?action=profile',older);g.reload();g.wait_for_selector('#newsBox[open]');ok('nouveautes : fenetre automatique',g.locator('#newsLatest li').count()==8 and g.evaluate("document.activeElement.id")!='' and g.evaluate("(e=>e.scrollWidth<=e.clientWidth)(document.querySelector('#newsBox'))"));shot('nouveautes-fenetre')
        with g.expect_response(lambda r:'action=news' in r.url) as r:g.click('#newsOk')
        ok('nouveautes : lues',r.value.ok and g.is_hidden('#newsBox'));old['news']=None;old['since']=0;g.reload();g.wait_for_selector('#newsBox[open]');ok('nouveautes : huit au plus',g.locator('#newsLatest li').count()==8)
        g.click('#newsAll');g.wait_for_timeout(200);ok('nouveautes : tout voir',g.is_hidden('#newsBox') and g.is_visible('#newsScreen') and g.evaluate('news.unread().length')==0);g.unroute('**/api/ema?action=profile');go('goOpen');g.reload();g.wait_for_selector('#lines tr');settle();ok('nouveautes : une seule fois',g.is_hidden('#newsBox'))
        # Left menu folded, on tablets: more room, kept after a reload, opened again. One figure per width: what the table hides on its right.
        hidden=lambda:g.evaluate("(()=>{let q=document.querySelector('#orders');while(q&&getComputedStyle(q).overflowX!=='auto')q=q.parentElement;return q?q.scrollWidth-q.clientWidth:0})()");go('goOpen')
        for wide,high in ((744,1133),(810,1080),(1024,768),(1080,810),(1194,834),(1366,850)):
            g.set_viewport_size({'width':wide,'height':high});g.wait_for_timeout(80);was=(hidden(),g.locator('.content').bounding_box()['width']);g.click('#menuFold');g.wait_for_timeout(80);now=(hidden(),g.locator('.content').bounding_box()['width'])
            print('  ',wide,was,now);ok('menu masque '+str(wide),g.is_hidden('#menu') and now[1]>=was[1]+215 and (now[0]==0 or wide<1000 and now[0]<was[0]) and g.get_attribute('#menuFold','aria-expanded')=='false' and g.evaluate('document.documentElement.scrollWidth<=innerWidth'));g.click('#menuFold');ok('menu affiche '+str(wide),g.is_visible('#menu'))
        g.click('#menuFold');g.reload();g.wait_for_selector('#lines tr');settle();ok('menu masque garde',g.is_hidden('#menu') and g.is_visible('#menuFold'));shot('menu-masque')
        for screen in ('#treasury','#map','#forecast','#analysis'):g.evaluate('h=>{location.hash=h}',screen);g.wait_for_timeout(250);ok('menu masque : '+screen,g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        # Another player, on a phone: the administrator never appears in the figures of the administration.
        phone2=b.new_context(viewport={'width':390,'height':780},locale='fr-FR',has_touch=True,is_mobile=True);w2=phone2.new_page();w2.on('pageerror',lambda e:errors.append('feedback '+str(e)));w2.set_default_timeout(8000)
        w2.route('https://login.eveonline.com/**',lambda r:r.fulfill(status=302,headers={'location':site+'/callback?code=d&state='+parse_qs(urlparse(r.request.url).query)['state'][0]}))
        calm2=lambda:(w2.wait_for_timeout(250),w2.wait_for_function(idle,timeout=15000));w2.goto(site);w2.wait_for_selector('#sso:visible');w2.select_option('#lang','fr');w2.click('#sso');w2.wait_for_selector('#profile:not([hidden])',timeout=15000);calm2()
        g.goto(site+'/admin.html');g.wait_for_selector('#playerRows tbody tr');ok('administration : menu masque aussi',g.is_hidden('#menu'));g.click('#menuFold');ok('administration : menu affiche',g.is_visible('#menu'));shot('admin-menu');g.goto(site+'/#open');g.wait_for_selector('#lines tr');settle();ok('menu affiche garde',g.is_visible('#menu'))
        # Feedback: only with the database. A player on a phone writes, the administrator answers and deletes.
        if not os.environ.get('DATABASE_URL'):ok('feedback : absent sans base de donnees',g.is_hidden('#goFeedback'))
        else:
            fits2=lambda:w2.evaluate('document.documentElement.scrollWidth<=innerWidth')
            w2.goto(site+'/#feedback');w2.reload();w2.wait_for_selector('#feedbackNew:visible');calm2();w2.tap('#feedbackNew summary');ok('feedback : formulaire',w2.is_visible('#feedbackName') and 'nom d’un personnage' in w2.inner_text('#feedbackForm') and fits2())
            write=lambda title:(w2.fill('#feedbackTitle',title),w2.fill('#feedbackText','<img src=x onerror=alert(1)>\nDeuxième ligne'),w2.tap('#feedbackForm button[data-i=Publier]'),calm2())
            w2.fill('#feedbackName','Administrateur');write('<b>Titre</b>');ok('feedback : pseudonyme refuse','pas accepté' in w2.inner_text('#feedbackForm + #feedbackSaid, #feedbackForm #feedbackSaid') and w2.evaluate("(e=>{const r=e.getBoundingClientRect();return !e.hidden&&r.top>=60&&r.bottom<=innerHeight-60})(document.querySelector('#feedbackSaid'))") and w2.input_value('#feedbackTitle')=='<b>Titre</b>')
            w2.fill('#feedbackName','Loup '+secrets.token_hex(3));write('<b>Titre</b>');text=w2.inner_text('#feedbackList');ok('feedback : texte simple','<b>Titre</b>' in text and '<img src=x' in text and w2.locator('#feedbackList img').count()==0 and w2.is_hidden('#feedbackForm') and 'Loup' in w2.evaluate("document.querySelector('#feedbackAs').textContent") and w2.evaluate("document.querySelector('#feedbackNameField').hidden") and w2.input_value('#feedbackText')=='')
            w2.tap('#feedbackNew summary');write('Deuxième message');w2.wait_for_timeout(150);ok('feedback : merci','Merci ! Votre message est publié.'==w2.inner_text('#feedbackSaid') and w2.evaluate("(e=>{const r=e.getBoundingClientRect();return !e.hidden&&r.top>=60&&r.bottom<=innerHeight-60})(document.querySelector('#feedbackSaid'))"));shots and w2.screenshot(path=shots+'/feedback-merci.png');ok('feedback : deuxieme message du meme joueur',w2.locator('.topic').filter(has_text='Deuxième message').count()==1)
            for wide in (360,390):w2.set_viewport_size({'width':wide,'height':780});w2.tap('#feedbackNew summary');w2.wait_for_timeout(100);ok('feedback : smartphone '+str(wide),fits2());shots and w2.screenshot(path=shots+f'/feedback-{wide}.png',full_page=True)
            w2.route('**/api/ema?action=feedback-write',lambda r:r.fulfill(status=502,json={'error':'network'}));w2.tap('#feedbackNew summary');write('Envoi raté');ok('feedback : echec visible','bad' in w2.get_attribute('#feedbackSaid','class') and 'impossible' in w2.inner_text('#feedbackSaid') and w2.evaluate("(e=>{const r=e.getBoundingClientRect();return !e.hidden&&r.top>=60&&r.bottom<=innerHeight-60})(document.querySelector('#feedbackSaid'))") and w2.input_value('#feedbackTitle')=='Envoi raté' and w2.is_visible('#feedbackForm'));shots and w2.screenshot(path=shots+'/feedback-echec.png')
            w2.unroute('**/api/ema?action=feedback-write');w2.tap('#feedbackForm button[data-i=Publier]');calm2();ok('feedback : nouvel essai','Merci' in w2.inner_text('#feedbackSaid') and w2.locator('.topic').filter(has_text='Envoi raté').count()==1)
            g.reload();g.wait_for_selector('#lines tr');settle();ok('feedback : signale a l’administrateur',int(g.get_attribute('#goFeedback','data-unread'))>=1);go('goFeedback');g.wait_for_selector('.topic');settle()
            mine=g.locator('.topic').filter(has_text='<b>Titre</b>').first;ok('feedback : administrateur',g.evaluate("document.querySelector('#feedbackNameField').hidden") and g.get_attribute('#goFeedback','data-unread')=='')
            g.click('#feedbackNew summary');g.fill('#feedbackTitle','Annonce');g.fill('#feedbackText','Message de l’administrateur');g.click('#feedbackForm button[data-i=Publier]');settle();ok('feedback : l’administrateur publie',g.locator('.topic').filter(has_text='Annonce').count()==1)
            mine.get_by_text('Répondre',exact=True).click();g.locator('.topic textarea').fill('Merci, c’est noté.');g.locator('.topic .send').click();settle();ok('feedback : reponse','Merci ! Votre réponse est publiée.' in mine.inner_text() and 'Répondu' in mine.inner_text() and 'Administrateur' in mine.inner_text());shot('feedback')
            w2.goto(site+'/#summary');w2.reload();w2.wait_for_function("()=>document.querySelector('#goMore').dataset.unread==='1'");w2.tap('#goMore');w2.wait_for_timeout(150);ok('feedback : pastille du smartphone',w2.locator('.phoneGo[data-unread=\"1\"]').count()==1);w2.locator('.phoneGo').filter(has_text='Feedback').tap();w2.wait_for_selector('.topic');calm2()
            ok('feedback : reponse lue','c’est noté' in w2.inner_text('#feedbackList') and w2.get_attribute('#goMore','data-unread')=='' and w2.locator('.post button').count()==0)
            mine.locator('.tools').get_by_text('Supprimer',exact=True).click();ok('feedback : confirmation','définitive' in g.inner_text('#dialogText'));g.click('#dialogCancel');g.wait_for_timeout(200);ok('feedback : suppression annulee',mine.is_visible())
            before=g.locator('.topic').count();mine.locator('.tools').get_by_text('Supprimer',exact=True).click();g.click('#dialogOk');settle();ok('feedback : suppression',g.locator('.topic').count()==before-1 and g.inner_text('#feedbackSaid')=='Message supprimé.');phone2.close();go('goOpen')
        # Signing in again reads nothing: importing is up to the player.
        reads=[];g.on('request',lambda r:reads.append(r.url) if 'action=sync' in r.url else None);keep=pilot;pilot='a'
        g.evaluate("void document.querySelector('#logout').click()");g.wait_for_selector('#sso:visible');settle();g.click('#sso');g.wait_for_selector('#profile:not([hidden])',timeout=15000);settle();g.wait_for_timeout(600);ok('connexion sans import',not reads and g.is_hidden('#jobs') and g.is_hidden('#newsBox'));pilot=keep
        go('goAccounts');ok('comptes sans portefeuille total',g.locator('#wallet').count()==0 and 'Portefeuille total' not in g.inner_text('#list') and 'vos propres personnages' in g.inner_text('#walletRow'))
        with g.expect_download() as d:g.click('#export')
        settle();path=Path(d.value.path());data=json.loads(path.read_text());ok('export',data['prefs']['rows']==50 and 18 not in data['prefs']['blocks'] and len(data['characters'])==3 and 'refresh' not in path.read_text() and len(data['rows'])>180 and any(r.get('who',[0,''])[1]=='Nom 700001' for r in data['rows']) and any(r.get('clients') for r in data['rows']))
        g.set_input_files('#restoreFile',files=[{'name':'e.json','mimeType':'application/json','buffer':path.read_bytes()}]);settle();ok('restauration sans doublon',': 0' in g.inner_text('#status'))
        g.set_input_files('#restoreFile',files=[{'name':'e.json','mimeType':'application/json','buffer':b'{}'}]);settle();ok('fichier refuse','non reconnu' in g.inner_text('#status'));g.click('#statusClose');ok('message ferme',g.is_hidden('#statusBox'))
        g.locator('.pilot').nth(1).get_by_text('Retirer').click();ok('retrait : limites de CCP','90 derniers jours' in g.inner_text('#dialogText'));g.click('#dialogOk');settle();ok('retrait',g.locator('.pilot').count()==2)
        g.locator('.account').first.get_by_text('Effacer les données').click();ok('effacement : alerte',g.is_disabled('#eraseOk') and 'Ana' in g.inner_text('#eraseWhat') and '90 derniers jours' in g.inner_text('#erase') and '/' in g.inner_text('#eraseOldest'));shot('effacer')
        with g.expect_download() as d:g.click('#eraseExport')
        g.wait_for_function("()=>!document.querySelector('#eraseExport').disabled");ok('export avant effacement',g.is_visible('#erase'));g.locator('#erase [data-i=Annuler]').click();settle();ok('effacement annule',g.locator('.pilot').first.locator('td').nth(4).inner_text()=='5')
        copy=Path(d.value.path()).read_bytes();g.locator('.account').first.get_by_text('Effacer les données').click();g.check('#eraseSure');g.click('#eraseOk');settle()
        first=g.locator('.pilot').first.locator('td').all_inner_texts();ok('donnees effacees','effacées' in g.inner_text('#status') and first[1:6]==['—','—','—','—','Aucun import'] and 'Activé' in first[6] and g.locator('.pilot').nth(1).locator('td').nth(4).inner_text()=='5')
        go('goAll');ok('autre compte intact',set(x.split('\n')[0] for x in g.locator('#lines td:nth-child(5)').all_inner_texts())=={'Cy'});go('goAccounts')
        g.set_input_files('#restoreFile',files=[{'name':'e.json','mimeType':'application/json','buffer':copy}]);settle();ok('export restaure apres effacement',not g.inner_text('#status').endswith(': 0'))
        g.locator('.pilot').first.get_by_text('Importer').click();g.wait_for_timeout(300);settle();ok('import apres effacement',g.locator('.pilot').first.locator('td').nth(4).inner_text()=='5');g.click('#jobsClose')
        g.click('#admin');g.wait_for_selector('#playerRows tbody tr');settle()
        text=g.inner_text('#players');ok('comptes connectes','Di' in text and 'Ana' not in text and 'Cy' not in text and 'ne sont pas comptés' in g.inner_text('#playersView') and g.locator('#playerRows tbody tr:not(.more) td:nth-child(5)').first.inner_text()=='1' and '1 234' not in text and g.locator('#menu>*').all_inner_texts()==['Comptes connectés','Fréquentation','Fonctions utilisées','Système']);shot('admin-comptes')
        cells=lambda n:g.locator(f'#playerRows tbody tr:not(.more) td:nth-child({n})').all_inner_texts();head=lambda n:g.locator(f'#playerRows th:nth-child({n}) button')
        g.wait_for_function("()=>/^Nom 80000/.test(document.querySelector('#playerRows tbody td:nth-child(2)').innerText)");firms=cells(2)[0]
        ok('comptes connectes : corporation',firms.count('Nom 80000')==min(2,len(set(g.evaluate("players.all[0].accounts.flatMap(a=>a.characters.map(c=>c.cid%3))")))) and head(4).inner_text()=='Dernière connexion ↓')
        ok('nouveaux joueurs : premiere ouverture','Aucun nouveau joueur depuis le' in g.inner_text('#playersNew') and g.locator('.fresh').count()==0)
        # Fictitious players: each column sorts both ways, unknown values stay last.
        g.evaluate("window.kept=players;const one=(label,cid,seen,lines)=>({ref:label,accounts:[{label,characters:cid.map(c=>({cid:c,name:'P'+c,synced:0}))}],seen,signins:lines,sessions:0,lines});players={all:[one('Bêta',[91,92,93,94],5e11,30),one('alpha',[95],0,200),one('Zeta',[96],9e11,4)],unreadable:0};[[91,'Corp C'],[92,'Corp B'],[93,'Corp B'],[94,'Corp A'],[95,null],[96,'Corp A']].forEach(x=>corporations.set(...x));drawPlayers()")
        ok('comptes connectes : plusieurs corporations',cells(1)==['Zeta','Bêta','alpha'] and cells(2)==['Corp A','Corp B · Corp A + 1','—'])
        head(1).click();up=cells(1);head(1).click();ok('comptes connectes : tri par nom',up==['alpha','Bêta','Zeta'] and cells(1)==up[::-1] and g.locator('#playerRows th').first.get_attribute('aria-sort')=='descending')
        head(2).click();up=cells(1);head(2).click();ok('comptes connectes : inconnu en dernier',up==['Zeta','Bêta','alpha'] and cells(1)==['Bêta','Zeta','alpha'])
        g.evaluate("newFrom=1e12;players.all.forEach(p=>p.joined={alpha:2e12,Zeta:5e11}[p.accounts[0].label]||null);order={by:0,way:-1};drawPlayers()")
        ok('nouveaux joueurs : repere',g.locator('.fresh').all_inner_texts()==['Nouveau'] and g.inner_text('#playersNew button').startswith('Nouveaux joueurs depuis le') and g.inner_text('#playersNew button').endswith(': 1') and 'alpha' in cells(1)[2]);g.click('#playersNew button')
        ok('nouveaux joueurs : en premier','alpha' in cells(1)[0] and g.get_attribute('#playersNew button','aria-pressed')=='true');shot('admin-nouveaux');g.set_viewport_size({'width':390,'height':844});g.wait_for_timeout(200)
        ok('nouveaux joueurs : smartphone',g.is_visible('.fresh') and g.locator('#playersNew button').bounding_box()['height']>=44 and g.evaluate('document.documentElement.scrollWidth<=innerWidth'));shot('admin-nouveaux-390');g.set_viewport_size({'width':1366,'height':850});g.click('#playersNew button');g.evaluate('newFrom=null;drawPlayers()')
        head(7).click();ok('comptes connectes : tri par nombre',cells(7)==['200','30','4'] and g.evaluate("document.activeElement.textContent")=='Lignes d’historique ↓');shot('admin-tri')
        g.set_viewport_size({'width':390,'height':800});g.select_option('#playersSort','0');ok('comptes connectes : tri sur telephone',cells(1)==['alpha','Bêta','Zeta'] and g.is_visible('#playersOrder') and g.evaluate('document.documentElement.scrollWidth<=innerWidth'));shot('admin-tri-390')
        g.set_viewport_size({'width':1366,'height':850});g.evaluate("players=kept;order={by:3,way:-1};drawPlayers()");ok('comptes connectes : choix du telephone cache',g.is_hidden('#playersOrder'))
        g.locator('#playerRows button[aria-expanded]').first.click();ok('comptes connectes : detail','Nom 80000' in g.locator('#playerRows .more').first.inner_text() and 'Dernier import :' in g.locator('#playerRows .more').first.inner_text() and g.locator('#playerRows .more:visible').count()==1);shot('admin-detail')
        lines=lambda:g.locator('#playerRows tbody tr:not(.more) td:nth-child(7)').first.inner_text()
        before=lines();g.locator('#playerRows .danger:visible').first.click();shot('admin-confirmation');g.click('#dialogCancel');ok('reset annule',lines()==before!='0')
        g.locator('#playerRows .danger:visible').first.click();g.click('#dialogOk');g.wait_for_function("()=>document.querySelector('#status').textContent.length>8");settle();ok('reset confirme',lines()=='0' and 'réinitialisé' in g.inner_text('#status'))
        go('goFunctions');settle();ok('fonctions : stockage',g.is_visible('#functionsBody')!=g.is_visible('#functionsNone'))
        if g.is_visible('#functionsBody'):
            table=g.locator('#functionRows tbody tr');ok('fonctions : dix lignes',table.count()==10);g.select_option('#functionsPages select','100');ok('fonctions : liste complete',table.count()==g.evaluate('Object.keys(functions).length') and 'Mesuré depuis le' in g.inner_text('#functionsSince'))
            used={r[0]:r for r in table.evaluate_all("a=>a.map(r=>[...r.cells].map(c=>c.textContent))")};ok('fonctions : administrateur ni compte ni affiche',len(used['Prévision'])==8 and {k for k,r in used.items() if r[2]!='0' or r[3]!='0'}=={'Synthèse','Feedback','Message ou réponse dans Feedback'} and 'Les administrateurs ne sont pas comptés' in g.inner_text('#functionsBody') and 'Administrateurs' not in g.inner_text('#functionRows'));shot('admin-fonctions')
            g.evaluate("""()=>{window.keptUse=used;const x=(players,computer,phone,before)=>({players,computer,phone,before});used={since:'2026-01-01',today:'2026-12-26',spans:{7:{active:4,list:{}},30:{active:20,list:{open:x(18,240,60,200),forecast:x(5,20,2,44),map:x(9,31,0,0)}},90:{active:20,list:{}}}};drawFunctions()}""")
            cell=lambda n:table.nth(n).locator('td').all_inner_texts();ok('fonctions : tri, part et tendance',[cell(n)[0] for n in range(3)]==['Ordres en cours','Carte','Prévision'] and cell(0)[2:4]==['300','18'] and cell(0)[4].replace('\u202f','').replace('\xa0','')=='90%' and cell(0)[7].startswith('+50') and cell(2)[7].startswith('−50') and cell(1)[7]=='—' and cell(5)[2]=='0');shot('admin-fonctions-fictif')
            names=lambda:[cell(n)[0] for n in range(3)];by=lambda n:g.locator(f'#functionRows th:nth-child({n}) button');ok('fonctions : plus utilisees d’abord',g.locator('#functionRows th').nth(2).get_attribute('aria-sort')=='descending')
            by(3).click();ok('fonctions : tri croissant',cell(0)[2]=='0' and cell(table.count()-1)[0]=='Ordres en cours');by(6).click();ok('fonctions : tri ordinateur',names()==['Ordres en cours','Carte','Prévision']);by(7).click();ok('fonctions : tri smartphone',names()[:2]==['Ordres en cours','Prévision'])
            by(8).click();down=names()[:2];by(8).click();ok('fonctions : tendance, inconnues en dernier',down==['Ordres en cours','Prévision'] and names()[:2]==down[::-1] and cell(2)[7]=='—');by(1).click();one=cell(0)[0];by(1).click();ok('fonctions : tri par nom',one!=cell(0)[0] and cell(table.count()-1)[0]==one and g.evaluate("document.activeElement.textContent")=='Fonction ↓')
            g.select_option('#functionsSpan','90');ok('fonctions : tri garde',cell(table.count()-1)[0]==one);g.select_option('#functionsSpan','30');by(3).click()
            g.set_viewport_size({'width':390,'height':800});g.wait_for_timeout(80);ok('fonctions : telephone',g.evaluate('document.documentElement.scrollWidth<=innerWidth') and g.is_visible('#functionsSort') and g.input_value('#functionsSort')=='2');g.select_option('#functionsSort','6');ok('fonctions : tri du telephone',cell(1)[0]=='Prévision');shot('admin-fonctions-390');g.set_viewport_size({'width':1366,'height':850})
            g.select_option('#functionsSpan','7');ok('fonctions : periode vide',table.count()==g.evaluate('Object.keys(functions).length') and '4' in g.inner_text('#functionsSince'));g.evaluate("void(used=keptUse)")
        go('goUsage');settle();real=g.is_visible('#usageBody');ok('frequentation : stockage',real!=g.is_visible('#usageNone'))
        if real:
            ok('frequentation : aujourd’hui',g.locator('#usageTotals b').all_inner_texts()==['1']*6 and 'ne sont pas comptés' in g.inner_text('#usageBody') and g.locator('#usageCharts svg').count()==4 and all(x in g.inner_text('#usageCharts') for x in ('Joueurs uniques connectés par jour','Nombre total de connexions par jour')) and 'Mesuré depuis le' in g.inner_text('#usageSince') and 'Mis à jour à' in g.inner_text('#usageSince'))
            # The test server moves its clock two hours ahead: two days exist after 22:00 UTC.
            g.click('#usageShow');ok('frequentation : valeurs',g.locator('#usageRows tbody tr').count() in (1,2));g.click('#usageShow')
            g.locator('#usageCharts svg').first.focus();g.keyboard.press('End');ok('frequentation : clavier','Joueurs inscrits' in g.inner_text('#usageTip'));g.keyboard.press('ArrowLeft');ok('frequentation : jour vide','Aucune mesure' in g.inner_text('#usageTip'));g.keyboard.press('Escape')
            # Three months of fictitious figures, with days without a measure.
            def fake(r):
                now=int(time.time()*1000);day=lambda n:time.strftime('%Y-%m-%d',time.gmtime(now/1000-n*86400))
                r.fulfill(json={'now':now,'since':day(91),'mixed':day(10),'days':[{'day':day(n),'registered':140-n,'active':90-n//2,'accounts':410-3*n,'characters':1130-8*n,'signed':20+n*7%13,**({'signins':31+n*7%13} if n<30 else {})} for n in range(91,-1,-1) if n not in(40,41,42)]})
            c.route('**/api/ema?action=admin-usage',fake)
            for width in (1366,390):
                g.set_viewport_size({'width':width,'height':900});g.reload();g.wait_for_selector('#usageCharts svg');settle();ok(f'frequentation : jours avec administrateur {width}',g.locator('#usageCharts rect.mark[opacity="0.45"]').count()==19 and 'compte aussi l’administrateur' in g.inner_text('#usageMixed'));ok(f'frequentation : 3 mois {width}',[g.locator('#usageCharts svg').nth(n).locator('rect.mark').count() for n in range(4)].count(0)==2 and g.locator('#usageCharts rect.mark').count()==89+30 and g.locator('#usageTotals b').all_inner_texts()[2:4]==['20','31'] and g.evaluate("document.documentElement.scrollWidth<=innerWidth"));shot(f'frequentation-{width}')
                go('goPlayers');g.wait_for_selector('#playerRows tbody tr');settle();ok(f'comptes connectes : largeur {width}',g.evaluate("document.documentElement.scrollWidth<=innerWidth"));shot(f'admin-comptes-{width}');go('goUsage')
            c.unroute('**/api/ema?action=admin-usage');g.set_viewport_size({'width':1366,'height':900})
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
        g.reload();calm('actualiser');g.click('#admin');g.wait_for_selector('#playerRows tbody tr');g.go_back();calm('precedent')
        g.evaluate("fetch('/test?slow=0&broken=1')");g.wait_for_timeout(600);g.reload();g.wait_for_selector('#retry:visible');ok('panne reseau',not g.is_visible('#sso') and g.inner_text('#status')!='')
        g.evaluate("fetch('/test?broken=0')");g.wait_for_timeout(200);g.click('#retry');g.wait_for_selector('#profile:not([hidden])');settle();ok('reessayer',g.is_visible('#profile'))
        for width in (1024,1920,2560):
            g.set_viewport_size({'width':width,'height':900});go('goAll');g.wait_for_timeout(150)
            box=g.locator('section').bounding_box();ok('largeur '+str(width),box['width']>width-70 and g.evaluate("document.documentElement.scrollWidth<=innerWidth"));shot('largeur-'+str(width))
        g.goto(site+'/#open');g.wait_for_selector('#lines tr');settle();g.set_viewport_size({'width':375,'height':812});ok('ordres en cours gardes apres reset',g.locator('#lines tr').count()==10);g.click('#sync');settle();go('goAll');shot('mobile')
        g.wait_for_timeout(100);mobile="document.documentElement.scrollWidth<=innerWidth"
        go('goSummary');g.wait_for_timeout(200);shot('mobile-synthese');ok('synthese mobile',g.evaluate(mobile) and g.evaluate("[...document.querySelectorAll('#trades td.num')].every(e=>e.scrollWidth<=e.clientWidth+1)"))
        go('goAccounts');g.wait_for_timeout(150);shot('mobile-comptes');ok('comptes mobile',g.evaluate(mobile+"&&(e=>e.scrollWidth<=e.clientWidth+1)(document.querySelector('#list'))"));go('goAll')
        g.click('#itemType');box=g.locator('#itemTypePanel').bounding_box();ok('panneau mobile',box['x']>=0 and box['x']+box['width']<=375);shot('mobile-selection');g.keyboard.press('Escape')
        ok('mobile sans debordement',g.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#book .gridWrap').scrollWidth<=document.querySelector('#book .gridWrap').clientWidth+1"))
        go('goStock');g.wait_for_timeout(300);shot('mobile-stocks');ok('stocks mobile',g.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#assets .gridWrap').scrollWidth<=document.querySelector('#assets .gridWrap').clientWidth+1"))
        go('goMap');g.wait_for_function('()=>stockMap.state().places.length');g.wait_for_timeout(300);shot('mobile-carte');ok('carte mobile',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        for name in ('Ranking','Balance','Treasury','Centres','Forecast','About'):
            go('go'+name);g.wait_for_timeout(300);shot('mobile-'+name.lower());ok('finances mobile '+name,g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        go('goAnalysis');g.wait_for_timeout(300);shot('mobile-analyse');ok('analyse mobile',g.evaluate('document.documentElement.scrollWidth<=innerWidth'));go('goSummary');g.wait_for_timeout(200);shot('mobile-synthese');ok('synthese mobile',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        # Simplified view: a real phone profile (touch screen), signed in with the same session.
        ok('fenetre etroite d’ordinateur : vue complete',g.evaluate('!phone.on()') and g.is_visible('#menu'))
        for width in (360,390):
            m=b.new_context(storage_state=c.storage_state(),viewport={'width':width,'height':740},screen={'width':width,'height':740},is_mobile=True,has_touch=True,locale='fr-FR');t=m.new_page();t.set_default_timeout(8000)
            t.on('pageerror',lambda e:errors.append(str(e)));t.on('console',lambda m:errors.append(m.text) if 'Content Security' in m.text else None);t.goto(site);t.wait_for_selector('.phoneCard');t.wait_for_timeout(250);t.wait_for_function(idle,timeout=15000)
            fits=lambda:t.evaluate("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#phoneNav button,#phoneSync,#phoneBody b')].every(e=>e.scrollWidth<=e.clientWidth+1||getComputedStyle(e).display==='inline')");tab=lambda to:(t.tap('#phoneNav [data-to='+to+']'),t.wait_for_timeout(150))
            snap=lambda n:shots and t.screenshot(path=shots+'/smartphone-'+n+'-'+str(width)+'.png')
            text=t.inner_text('#phone');ok('smartphone : synthese',all(x in text for x in ('Gain net du jour','Valeur totale','Dernières exécutions')) and t.is_hidden('#menu') and t.is_hidden('#tradesPart') and fits());snap('synthese')
            ok('smartphone : periode automatique',t.locator('#phone .pair button').nth(0 if t.evaluate("book.rows.some(r=>r.mode==='trades'&&!r.buy&&Date.parse(r.date)>=startOf('day'))") else 1).get_attribute('aria-pressed')=='true');t.locator('#phone .pair button').nth(1).tap();ok('smartphone : dernieres executions',0<t.locator('.phoneLine').count()<=t.evaluate('prefs.rows'));t.locator('.phoneLine').first.tap();ok('smartphone : detail',t.is_visible('#phoneSheet') and 'Prix unitaire' in t.inner_text('#phoneFacts') and t.locator('#phoneCopy .copy').count()==1);snap('detail');t.tap('#phoneClose')
            tab('open');ok('smartphone : ordres',t.locator('.phoneLine').count()>0 and t.get_attribute('#phoneNav [data-to=open]','aria-current')=='page' and fits());snap('ordres')
            ran=['Dernière exécution' in x for x in t.locator('.phoneLine').all_inner_texts()];ok('smartphone : dernieres executions en premier',any(ran) and ran==sorted(ran,reverse=True))
            t.fill('#phoneFind','zzzz');t.wait_for_timeout(350);ok('smartphone : recherche',t.locator('.phoneLine').count()==0 and 'Aucun résultat' in t.inner_text('#phone'));tab('stock');ok('smartphone : stock',t.input_value('#phoneFind')=='' and t.locator('.phoneLine').count()>0 and fits());snap('stock')
            t.fill('#phoneFind','e');t.wait_for_timeout(350);ok('smartphone : total du stock trouve','Total des lignes trouvées' in t.inner_text('.phoneTotal') and 'ISK' in t.inner_text('.phoneTotal') and fits());snap('stock-total');t.fill('#phoneFind','');t.wait_for_timeout(350);ok('smartphone : pas de total sans nom',t.locator('.phoneTotal').count()==0)
            t.tap('#phoneWho');boxes=t.locator('#phoneWhoPanel input[type=checkbox]');many=boxes.count();size=lambda:t.evaluate('chosenPeople().size');boxes.first.tap();t.wait_for_timeout(100);ok('smartphone : personnages au choix',size()==many-1 and fits());t.locator('#phoneWhoPanel .row button').first.tap();t.wait_for_timeout(100);heads=t.locator('#phoneWhoPanel h4 button');label=heads.first.inner_text() if heads.count() else None
            if label:heads.first.tap();t.wait_for_timeout(100)
            ok('smartphone : un compte',size()==t.evaluate('l=>profile.accounts.filter(a=>l==null||a.label===l).reduce((n,a)=>n+a.characters.length,0)',label))
            t.locator('#phoneWhoPanel .row button').nth(1).tap();t.wait_for_timeout(100);t.keyboard.press('Escape');ok('smartphone : aucun personnage',t.is_visible('#nobody') and t.is_hidden('#phoneBody') and t.is_visible('#phoneWho'));t.tap('#nobodyReset');t.wait_for_timeout(100);ok('smartphone : tous les personnages',size()==many and t.is_hidden('#nobody'))
            t.tap('#phoneSync');t.wait_for_function("()=>document.querySelector('#jobs').textContent||document.querySelector('#status').textContent");t.wait_for_function(idle,timeout=15000);ok('smartphone : import',t.is_visible('#jobs') or t.is_visible('#status'));ok('smartphone : import sans debordement',fits());snap('import')
            t.tap('#goMore');t.locator('.phoneGo').filter(has_text='Palmarès').tap();t.wait_for_timeout(200);first=t.locator('.phonePodium>div').first;ok('smartphone : palmares',t.inner_text('#phoneTitle')=='Palmarès' and first.locator('.no').inner_text()=='1' and t.locator('.phonePodium>div').count()==min(3,t.locator('.phonePodium>div,.phoneLine').count()) and '%' in first.inner_text() and t.get_attribute('#goMore','aria-current')=='page' and fits());snap('palmares')
            first.tap();ok('smartphone : detail d’un client',t.is_visible('#phoneSheet') and 'Part des ventes' in t.inner_text('#phoneFacts') and t.locator('#phoneFacts dt').count()>2);t.tap('#phoneClose')
            t.locator('#phone .pair').first.locator('button').nth(1).tap();t.locator('#phone .pair').nth(1).locator('button').nth(2).tap();ok('smartphone : palmares par vendeur',t.locator('.phonePodium .who').count()>0 and all(x in ('Ana','Bo','Cy') for x in t.locator('.phonePodium .who').all_inner_texts()) and fits())
            t.tap('#goMore');t.wait_for_timeout(150);ok('smartphone : plus',all(x in t.inner_text('#phone') for x in ('Comptes EVE','Langue','Se déconnecter','Trésorerie')) and fits());snap('plus')
            for name in ('Historique','Comptes EVE','Analyse','Analyse du stock','Valorisation','Carte','Bilan','Trésorerie','Centres de profit','Prévision','À propos','Nouveautés'):
                t.tap('#goMore');t.locator('.phoneGo').filter(has_text=re.compile('^'+name+'$')).tap();t.wait_for_timeout(250);ok('smartphone : '+name,t.inner_text('#phoneTitle')==name and t.is_hidden('#phone') and t.is_visible('#phoneNav') and t.evaluate('document.documentElement.scrollWidth<=innerWidth'))
                if width==390:snap(name.replace(' ','-'))
            t.tap('#goMore');t.locator('button',has_text='vue complète').tap();t.wait_for_timeout(150);ok('smartphone : vue complete',t.is_visible('#menu') and t.is_hidden('#phoneNav'));t.reload();t.wait_for_selector('#menu');t.wait_for_timeout(300);t.wait_for_function(idle,timeout=15000);ok('smartphone : choix garde',t.is_hidden('#phoneNav') and t.is_visible('#phoneBack'));t.tap('#phoneBack')
            try:t.wait_for_selector('.phoneCard')
            except Exception:print('  ',t.evaluate("({hash:location.hash,screen,classes:document.body.className,book:!!book,profile:!!profile,on:phone.on(),view:localStorage.emaView,importing,busy,status:document.querySelector('#status').textContent,phone:document.querySelector('#phone').hidden,body:document.querySelector('#phoneBody').textContent.slice(0,200)})"))
            ok('smartphone : retour a la vue simplifiee',t.is_visible('#phoneNav') and t.is_visible('.phoneCard'))
            if width==360:
                for tongue in t.locator('#lang option').evaluate_all('a=>a.map(o=>o.value)'):
                    bad=[]
                    for to in ('summary','open','stock','more'):
                        t.evaluate("([l,s])=>{lang=l;screen=s;draw()}",[tongue,to]);t.wait_for_timeout(40)
                        if not fits():bad.append(to)
                    ok('smartphone en '+tongue,not bad);bad and print('  ',bad)
            m.close()
        go('goAccounts');shot('mobile-comptes');ok('comptes mobile',g.evaluate('document.documentElement.scrollWidth<=innerWidth'));g.click('#remove');g.click('#dialogOk');settle();ok('suppression',g.is_visible('#sso'))
        g.reload();settle();ok('compte ferme',g.is_visible('#sso'))
        g.goto(site+'/demo.html');g.wait_for_timeout(400);settle();g.set_viewport_size({'width':1366,'height':850});ok('demonstration : langue a droite, avant le fuseau',g.evaluate("(()=>{const x=s=>document.querySelector(s).getBoundingClientRect();return x('#lang').right<x('#zone').left&&x('#zone').left-x('#lang').right<220&&innerWidth-x('#zone').right<60})()"));ok('demonstration de la synthese',g.input_value('#period')=='day' and deals().count()>2 and g.locator('.bar').count()>3 and g.is_hidden('#tradesDate'));shot('demo-synthese');go('goBalance');g.wait_for_timeout(300);shot('demo-bilan');ok('demonstration du bilan',abs(g.evaluate('finance.state().balance.during.gap'))<1);go('goTreasury');g.wait_for_timeout(300);shot('demo-tresorerie');ok('demonstration de la tresorerie',g.evaluate('finance.state().cash.filter(c=>c.whole).length>=3&&finance.state().cash.every(c=>Math.abs(c.gap||0)<1)'));
        go('goCentres');g.wait_for_timeout(300);sums=g.evaluate("(()=>['place','account','character'].map(v=>{document.querySelector('#centreBy').value=v;renderBook();return profit.state().centres.total}))()");shot('demo-centres');ok('demonstration des centres',sums[0]['sell']>0 and all(abs(sums[0][k]-x[k])<1 for x in sums for k in sums[0]));g.select_option('#centreBy','place')
        go('goForecast');g.wait_for_timeout(300);shot('demo-prevision');ok('demonstration de la prevision',g.locator('#pastRows tbody tr').count()>3 and g.locator('#forecastRows tbody tr').count()>5)
        top=[g.locator('#forecastTop>.part').nth(n).bounding_box() for n in (0,1)];ok('prevision : une seule ligne',abs(top[0]['y']-top[1]['y'])<1 and top[0]['width']>top[1]['width'] and g.evaluate("(e=>e.scrollWidth<=e.clientWidth+1)(document.querySelector('#outlookRows').parentElement)"))
        g.set_viewport_size({'width':1024,'height':850});g.wait_for_timeout(100);top=[g.locator('#forecastTop>.part').nth(n).bounding_box() for n in (0,1)];ok('prevision : deux lignes si etroit',top[1]['y']>top[0]['y']+100);g.set_viewport_size({'width':1366,'height':850})
        # Each column sorts both ways, and an unknown value stays last.
        sorts=[]
        for n in range(g.locator('#forecastRows thead button').count()):
            for _ in range(2):
                g.locator('#forecastRows thead button').nth(n).click();sorts.append(g.evaluate("[document.querySelectorAll('#forecastRows thead [aria-sort]').length,document.querySelector('#forecastRows thead [aria-sort]').getAttribute('aria-sort'),profit.state().order]"))
        def sorted_well(way,values):
            known=[v for v in values if v is not None];return values[:len(known)]==known and (all(isinstance(v,str) for v in known) or known==sorted(known,reverse=way=='descending'))
        ok('prevision : tri des colonnes',len(sorts)==14 and all(x[0]==1 and sorted_well(x[1],x[2]) for x in sorts) and all(a[1]!=b[1] for a,b in zip(sorts[::2],sorts[1::2])))
        g.evaluate("void(window.keptBook=book,book={...book,orders:undefined,rows:[...book.rows,...book.rows.filter(r=>r.mode==='open'&&!r.buy).map(r=>({...r,ref:'z'+r.ref}))]},renderBook())")
        first=g.inner_text('#forecastRows tbody');ok('prevision : dix ordres par page',g.locator('#forecastRows tbody tr').count()==10 and g.is_visible('#forecastPager') and g.is_disabled('#forecastPrev'));g.click('#forecastNext');ok('prevision : page suivante',0<g.locator('#forecastRows tbody tr').count()<=10 and g.inner_text('#forecastRows tbody')!=first and g.is_enabled('#forecastPrev'))
        g.select_option('#forecastPerPage','50');ok('prevision : cinquante lignes',10<g.locator('#forecastRows tbody tr').count()<=50);g.select_option('#forecastPerPage','10');g.evaluate("void(book=keptBook,renderBook())")
        # A period drawn on the chart: same totals as the same columns before, then finer, then back.
        go('goTreasury');g.select_option('#cashStep','month');g.wait_for_timeout(200);cash=lambda:g.evaluate("(()=>{const c=finance.state().cash,s=k=>c.reduce((v,x)=>v+x[k],0);return {n:c.length,step:finance.state().step,sums:[s('in'),s('out'),s('other'),c[0].begin,c.at(-1).end]}})()")
        def drag(a,z,cancel=False):
            r=g.locator('#cashChart svg').bounding_box();plot=g.evaluate('({...finance.plot(),n:finance.state().cash.length})');at=lambda f:r['x']+plot['left']+plot['w']*plot['n']*f;g.mouse.move(at(a),r['y']+90);g.mouse.down();g.mouse.move(at((a+z)/2),r['y']+90);g.mouse.move(at(z),r['y']+95)
            if cancel:g.keyboard.press('Escape')
            g.mouse.up();g.wait_for_timeout(120)
        same=lambda a,z:all(abs(x-y)<1 for x,y in zip(a,z));whole=cash();n=whole['n'];one=g.evaluate("(c=>[c.in,c.out,c.other,c.begin,c.end])(finance.state().cash.at(-2))")
        drag((n-1.7)/n,(n-1.3)/n,True);ok('tresorerie : zoom annule',cash()==whole and g.is_hidden('#cashReset'))
        drag((n-1.7)/n,(n-1.3)/n);near=cash();ok('tresorerie : zoom sur un mois',near['step']=='day' and 28<=near['n']<=31 and same(near['sums'],one) and g.is_visible('#cashReset') and '–' in g.inner_text('#cashSpan'));shot('demo-zoom')
        drag(.2,.5);ok('tresorerie : second zoom',0<cash()['n']<near['n']);g.click('#cashReset');ok('tresorerie : vue globale',cash()==whole and g.is_hidden('#cashReset'))
        drag(.2,.6);g.select_option('#cashStep','week');ok('tresorerie : autre pas, zoom efface',g.is_hidden('#cashReset'));g.select_option('#cashStep','month')
        ok('ordinateur : vue complete',g.evaluate("!phone.on()&&!document.body.classList.contains('phone')") and g.is_hidden('#phoneNav') and g.is_hidden('#phoneBack'))
        # Ranking: the expected totals are added up here from the raw lines.
        go('goRanking');g.wait_for_timeout(200)
        want=g.evaluate('''()=>{const out={name:{},corporation:{},item:{},seller:{}},add=(k,n,v)=>{out[k][n]=(out[k][n]||0)+v}
         for(const r of book.rows)if(r.mode==='trades'&&!r.buy){const v=r.total*r.price,w=r.client==null?null:book.clients[r.character][r.client]
          add('name',w?w[1]:'Client inconnu',v);add('corporation',w?w[3]:'Corporation inconnue',v);add('item',book.types[r.type][0],v);add('seller',all().find(c=>c.id===r.character).name,v)}
         return out}''')
        rows=lambda b:[(x.split('\n')[0],int(''.join(ch for ch in y if ch.isdigit()))) for x,y in zip(g.locator(f'#{b}Lines :is(.rank,.podium) .who').all_inner_texts(),g.locator(f'#{b}Lines :is(.rank,.podium) .value').all_inner_texts())]
        def ranked(b,kind,lost=None):
            full=sorted(((n,v) for n,v in want[kind].items() if n!=lost),key=lambda x:-x[1])[:10]+([(lost,want[kind][lost])] if lost else [])
            seen=rows(b);return len(seen)==len(full) and all(x[0]==y[0] and abs(x[1]-y[1])<=1 for x,y in zip(seen,full))
        ok('palmares : filtres sans bandeaux',g.is_hidden('#totals') and g.is_hidden('#counters') and g.is_visible('#filters') and g.is_visible('#category') and g.is_visible('#when'));ok('palmares : clients et objets',ranked('who','name','Client inconnu') and ranked('what','item') and g.is_hidden('#side') and g.is_disabled('#rankingReset') and g.locator('#whoLines .lost .no').inner_text()=='' and [g.locator(f'#{b}Lines .podium').count() for b in ('who','what')]==[3,3] and g.locator('#whoLines .rank .no').first.inner_text()=='4');shot('demo-palmares')
        ok('palmares : page suivante',g.inner_text('#whoNo')=='1 / 2' and g.is_hidden('#whatPager'));g.click('#whoNext');ok('palmares : rang garde',g.locator('#whoLines .rank .no').first.inner_text()=='11' and g.locator('#whoLines .podium').count()==0 and g.locator('#whoLines .lost').count()==1);g.click('#whoPrev')
        name,value=rows('who')[1];g.locator('#whoLines .cover').nth(1).click();ok('palmares : achats d’un client',name in g.inner_text('#whatOnly') and abs(sum(v for _,v in rows('what'))-value)<10 and g.locator('#whoLines .cover').nth(1).get_attribute('aria-pressed')=='true' and g.is_enabled('#rankingReset') and g.evaluate('document.activeElement.dataset.key')==g.locator('#whoLines .cover').nth(1).get_attribute('data-key'))
        g.locator('#whatLines .cover').first.click();ok('palmares : acheteurs d’un objet',g.is_hidden('#whatOnly') and g.is_visible('#whoOnly') and ranked('what','item'));g.click('#whoOnly button');ok('palmares : tout afficher',ranked('who','name','Client inconnu') and g.is_hidden('#whoOnly'))
        g.locator('#whoBy button').nth(1).click();g.locator('#whatBy button').nth(2).click();ok('palmares : corporations et vendeurs',ranked('who','corporation','Corporation inconnue') and ranked('what','seller') and 'Clients : ' in g.inner_text('#whoLines'))
        g.locator('#whatBy button').nth(1).click();ok('palmares : categories',abs(sum(v for _,v in rows('what'))-sum(want['item'].values()))<10 and 'Objets : ' in g.inner_text('#whatLines'))
        g.fill('#find','zzzz');g.wait_for_timeout(350);ok('palmares : aucun resultat','Aucun résultat' in g.inner_text('#whoLines') and 'Aucun résultat' in g.inner_text('#whatLines'));g.click('#rankingReset');g.wait_for_timeout(100);ok('palmares : reinitialiser',ranked('who','name','Client inconnu') and g.input_value('#find')=='')
        g.click('#whenDay');ok('palmares : aujourd’hui',0<sum(v for _,v in rows('what'))<sum(want['item'].values()));g.click('#whenAll')
        go('goSummary');ok('palmares : bandeaux ailleurs',g.is_visible('#totals') and g.is_visible('#counters'));go('goAbout');ok('demonstration : a propos',g.is_visible('#aboutText') and g.is_visible('#aboutPrivacy'));g.click('#aboutPrivacy');ok('demonstration : confidentialite',g.is_visible('#dialog'));g.click('#dialogOk')
        go('goOpen');ok('demonstration',g.locator('#lines tr').count()>5 and 'fictives' in g.inner_text('#preview') and 'Ishtar' in g.inner_text('#lines') and g.is_hidden('#lastImport'));shot('demo');go('goStock');g.wait_for_timeout(200);ok('demonstration des stocks',g.locator('#assetRows tbody tr').count()==10 and g.is_visible('#assetPager') and 'Ishtar' in g.inner_text('#assetRows') and 'moyen' in g.inner_text('#assetBasis'));shot('demo-stocks');go('goMap');g.wait_for_function('()=>stockMap.state().places.length>5');g.wait_for_timeout(300);shot('demo-carte');ok('demonstration de la carte',len(star()['lost'])==1);g.locator('.mapPlace').filter(has_text='Perimeter').click();g.wait_for_timeout(300);ok('structure situee',all(x in flat('#mapSide') for x in ('Structure de joueur …9314','Amarr 33','Jita 1')));shot('demo-structure');g.click('#mapBack');g.locator('.mapLost .mapPlace').click();ok('structure inconnue','Structure de joueur …7946' in flat('#mapSide') and 'Système inconnu' in flat('#mapSide') and g.locator('.jumps').count()==0);g.click('#mapBack');go('goOpen');ok('demonstration : ligne visible sans defiler',g.locator('.new').count()>0 and g.evaluate("(e=>e.scrollWidth<=e.clientWidth+1)(document.querySelector('#book .gridWrap'))"))
        # Valuation with fictitious days: exact sums at the three prices, filters, sorting, price history, widths.
        go('goValuation');g.wait_for_function("()=>worth.state()?.days?.length>20");sums=g.evaluate("(()=>{const {days:d,lines:t}=worth.state();return [0,1,2].map(m=>d.slice(1).every((x,i)=>Math.abs(x.value[m]-d[i].value[m]-x.price[m]-x.quantity[m]-x.joined[m])<1)&&Math.abs(t.reduce((v,x)=>v+x.quantity*(x.now[m]||0),0)-d.at(-1).value[m])<1)})()")
        ok('valorisation : sommes exactes',sums==[True]*3 and g.locator('#worthCards>*').count()==3 and g.locator('#worthChart svg').count()==1 and g.locator('#effectChart svg path').count()==1 and 'quantités' not in g.inner_text('#valuation'))
        value=lambda:g.inner_text('#worthCards>* >> nth=0');mode=lambda n:g.locator('#worthModes button').nth(n).click();digits=lambda x:int(''.join(c for c in x if c.isdigit()) or 0);was=value();seen={was}
        for n in (1,2):mode(n);seen.add(value())
        ok('valorisation : trois prix',len(seen)==3 and g.locator('#worthModes button').nth(2).get_attribute('aria-pressed')=='true');local=g.inner_text('#gapTotal');mode(0);ok('valorisation : spread',value()==was and 'Marché local' in local and 'Amarr' in g.inner_text('#gapTotal') and '%' in g.inner_text('#worthItems'));few=g.locator('#worthItems .few').count();g.locator('#worthItemsMore button').nth(1).click();few+=g.locator('#worthItems .few').count();ok('valorisation : peu de vendeurs',few>0);ok('valorisation : page suivante',g.locator('#worthItems tbody tr').count()==10 and '2 / ' in g.inner_text('#worthItemsMore'));g.locator('#worthItemsMore button').first.click()
        # Category blocks: same sums as the table, the days follow, and both filters work together.
        ready=lambda:g.wait_for_function("()=>worth.state()?.ready");blocks=g.locator('#worthBlocks button');order=lambda:blocks.evaluate_all('a=>a.map(e=>e.dataset.cat)');shown=digits(g.inner_text('#worthCards b >> nth=0'));tops=lambda q:[x.split('\n')[0] for x in g.locator(q).all_inner_texts()]
        # The blocks to show are chosen on this screen alone: no figure changes, the choice of Mes stocks neither.
        ok('valorisation : blocs habituels',g.is_hidden('#blocks') and order()==['6','18','7'] and g.inner_text('#worthShown')=='Blocs affichés : 5' and g.inner_text('#worthSpots')=='Lieux affichés : 5')
        g.click('#worthShown');g.locator('#worthShownPanel .row button').first.click();g.keyboard.press('Escape');cats=order();amounts=[digits(x) for x in g.locator('#worthBlocks b').all_inner_texts()]
        ok('valorisation : toutes les categories',len(cats)>3 and amounts==sorted(amounts,reverse=True) and abs(sum(amounts)-shown)<=len(amounts) and digits(g.inner_text('#worthCards b >> nth=0'))==shown and g.is_hidden('#worthBlocksMore') and g.evaluate("[...picked.blocks].join()")=='6,7,8,18,25')
        g.click('#worthShown');g.locator('#worthShownPanel .row button').nth(1).click();g.keyboard.press('Escape');ok('valorisation : aucun bloc, blocs habituels',order()==['6','18','7']);g.click('#worthShown');g.locator('#worthShownPanel .row button').first.click();g.keyboard.press('Escape')
        spots=lambda:[digits(x) for x in g.locator('#worthHubs button b').all_inner_texts()];g.click('#worthSpots');others=g.locator('#worthSpotsPanel label').count()-5;g.locator('#worthSpotsPanel label').nth(5).click();ok('valorisation : un lieu de plus',others>1 and len(spots())==7 and tops('#worthHubs button')[-1]=='Autres lieux' and abs(sum(spots())-shown)<=7 and digits(g.inner_text('#worthCards b >> nth=0'))==shown)
        g.locator('#worthSpotsPanel .row button').first.click();ok('valorisation : tous les lieux',len(spots())==5+others and 'Autres lieux' not in tops('#worthHubs button') and abs(sum(spots())-shown)<=9);g.locator('#worthSpotsPanel label').first.click();g.keyboard.press('Escape');hub=g.locator('#worthHubs button').nth(4);one=digits(hub.locator('b').inner_text());hub.click();ready();ok('valorisation : clic sur un lieu ajoute',digits(g.inner_text('#worthCards b >> nth=0'))==one>0);g.locator('#worthHubs button').last.click();ready();two=digits(g.inner_text('#worthCards b >> nth=0'));ok('valorisation : lieu et autres lieux',two>one);g.click('#worthReset');ready()
        g.click('#worthSpots');g.locator('#worthSpotsPanel .row button').nth(1).click();g.keyboard.press('Escape');ok('valorisation : aucun lieu, 5 hubs',tops('#worthHubs button')==['Amarr','Jita','Dodixie','Hek','Rens','Autres lieux'] and g.inner_text('#worthSpots')=='Lieux affichés : 5')
        first=blocks.last;amount=digits(first.locator('b').inner_text());first.click();ready()
        ok('valorisation : bloc de categorie',0<amount==digits(g.inner_text('#worthCards b >> nth=0')) and first.get_attribute('aria-pressed')=='true' and abs(g.evaluate("worth.state().shown.at(-1).value[0]")-amount)<1 and g.is_enabled('#worthReset') and order()==cats)
        g.click('#worthBlocksMore button');ready();ok('valorisation : toutes les categories a nouveau',value()==was and g.is_hidden('#worthBlocksMore'));first.click();ready()
        g.click('#worthPlace');g.locator('#worthPlacePanel').get_by_text('Jita',exact=True).click();g.keyboard.press('Escape');ready()
        ok('valorisation : hub et categorie',g.evaluate("(()=>{const s=worth.state();return s.shown.length===s.days.length&&s.shown.at(-1).value[0]<s.days.at(-1).value[0]})()"));g.click('#worthReset');ready();ok('valorisation : reinitialiser',value()==was and g.is_disabled('#worthReset'))
        # Blocks of the hubs: the same total as the categories, and the same choice as the filter "Hub".
        hubs=g.locator('#worthHubs button');alone=[digits(x) for x in g.locator('#worthHubs button b').all_inner_texts()];total=digits(g.inner_text('#worthCards b >> nth=0'))
        ok('valorisation : blocs des hubs',[x.split('\n')[0] for x in hubs.all_inner_texts()]==['Amarr','Jita','Dodixie','Hek','Rens','Autres lieux'] and abs(sum(alone)-total)<=6)
        now=lambda:digits(g.inner_text('#worthCards b >> nth=0'));hubs.nth(1).click();ready();ok('valorisation : un hub',now()==alone[1] and g.inner_text('#worthPlace')=='Jita');hubs.nth(5).click();ready();ok('valorisation : hub et autres lieux',abs(now()-alone[1]-alone[5])<=1 and hubs.nth(5).get_attribute('aria-pressed')=='true');hubs.nth(1).click();hubs.nth(5).click();ready();ok('valorisation : aucun hub retenu, donc tous',now()==total)
        g.fill('#worthFind','vexor');g.wait_for_timeout(500);ready();ok('valorisation : nom',0<now()<total and all('Vexor' in x for x in g.locator('#worthItems tbody th').all_inner_texts()));g.click('#worthReset');ready();ok('valorisation : filtres vides',now()==total and g.input_value('#worthFind')=='')
        ok('valorisation : sans transport','transport' not in g.inner_text('#valuation').lower())
        # The broker's fee of an item on sale is already paid. The same orders counted in another station take it off the gain again: the gap must be that fee.
        fee=g.evaluate('''()=>{const keep=book,from=Date.now()-90*864e5,own=r=>Date.parse(r.date)>=from,sum=(l,f)=>l.reduce((v,x)=>v+f(x),0),costs=profit.costs(),lines=worth.state().lines
          const gain=()=>{renderBook();return Number(document.querySelector('#worthCards>:last-child b').firstChild.textContent.replace('\u2212','-').replace(/[^0-9-]/g,''))}
          const rate=Math.min(.1,sum(book.fees.filter(f=>f.kind==='brokers_fee'&&own(f)),f=>-f.amount)/sum(book.rows.filter(r=>['open','closed'].includes(r.mode)&&own(r)),r=>r.total*r.price))
          const line=r=>lines.find(x=>x.type===r.type&&x.place===r.location&&x.quantity>=r.left&&x.now[0]!=null),sale=book.rows.filter(r=>r.mode==='open'&&!r.buy&&costs.get(r.type)?.n&&line(r))
          const held=type=>sum(book.rows.filter(r=>r.type===type&&(r.mode==='stock'&&!r.copy||r.mode==='open'&&!r.buy)),r=>r.mode==='stock'?r.total:r.left)
          const due=sum(sale,r=>Math.min(1,costs.get(r.type).n/held(r.type))*r.left*line(r).now[0]*rate),before=gain()
          book={...book,rows:book.rows.map(r=>sale.includes(r)?{...r,location:'elsewhere'}:r)};const after=gain();book=keep;renderBook();return [due,before-after]}''')
        print('  ',fee);ok('valorisation : frais de courtage deja payes',fee[0]>1000 and abs(fee[0]-fee[1])<=2)
        for name,n in ((0,8),(2,31),(1,31)):g.locator('#worthSpans button').nth(name).click();g.wait_for_function(f"()=>worth.state()?.days&&(worth.state().days.length=={n}||{n}==31&&worth.state().days.length>=31)")
        ok('valorisation : periodes',True);top=lambda t:g.locator(t+' tbody th').first.inner_text();g.locator('#worthItems thead button').first.click();low=top('#worthItems');g.locator('#worthItems thead button').first.click();ok('valorisation : tri',low!=top('#worthItems') and g.locator('#worthItems th').first.get_attribute('aria-sort')=='descending');g.locator('#worthItems thead button').nth(5).click()
        ok('valorisation : station et copie',g.locator('#worthItems tbody .where').count()==g.locator('#worthItems tbody th .copy').count()==g.locator('#worthItems tbody tr').count()>5 and not any(x in g.inner_text('#valuation') for x in ('Conseil','conseil','Alerte')));g.locator('#worthChart svg').hover();ok('valorisation : bulle',g.locator('#worthChart .tip').is_visible())
        # Information points: by click and by keyboard, the focus comes back.
        g.locator('#worthCards .info').first.click();ok('information : fenetre',g.is_visible('#infoBox') and g.inner_text('#infoTitle')=='Effet des prix' and g.inner_text('#infoExample').startswith('Exemple'));g.keyboard.press('Escape');ok('information : retour',g.is_hidden('#infoBox') and g.evaluate("document.activeElement.className")=='info');g.keyboard.press('Enter');ok('information : clavier',g.is_visible('#infoBox'));g.click('#infoClose')
        g.locator('#worthItems thead .info').click();ok('information : sans trier',g.inner_text('#infoTitle')=='Spread' and g.locator('#worthItems [aria-sort]').inner_text().startswith('Valeur'));g.click('#infoClose')
        for w in (768,1024,1366,1920):
            g.set_viewport_size({'width':w,'height':850});g.wait_for_timeout(120);print('  ',w,wide:=g.evaluate("[document.documentElement.scrollWidth,(e=>e.scrollWidth-e.clientWidth)(document.getElementById('worthItems'))]"));ok('valorisation '+str(w),wide[0]<=w and (w<1366 or wide[1]==0))
        g.set_viewport_size({'width':1366,'height':850});g.wait_for_timeout(120);shot('demo-valorisation');g.locator('#worthItems tbody .link').first.click();g.wait_for_selector('#curveChart svg');ok('valorisation : historique des prix',g.locator('#curveKey>span').count()>=1 and 'selon CCP' in g.inner_text('#curveSaid') and 'Amarr' in g.inner_text('#curveFacts') and g.evaluate("(e=>e.scrollWidth<=e.clientWidth)(document.querySelector('#curveBox'))"));shot('demo-prix');g.keyboard.press('Escape');ok('valorisation : echap',g.is_hidden('#curveBox'))
        # Analysis of the stock: the characters add up to the total, each choice shows its own detail.
        go('goReview');g.wait_for_selector('#reviewWho tbody tr');same=g.evaluate("(()=>{const p=chosenPeople(),l=review.study(p),all=review.total(l),each=[...p.keys()].map(id=>review.total(l.filter(x=>x.who===id)));return ['value','sale'].every(k=>Math.abs(each.reduce((v,x)=>v+x[k],0)-all[k])<1)&&all.sale<all.value})()")
        ok('analyse du stock : totaux',same and g.locator('#reviewWho tbody tr').count()==g.evaluate('chosenPeople().size')+1 and g.locator('#reviewWho .sum th').inner_text()=='Total');
        # Colours: the same as the blocks of the other screens, and a character keeps its own after a sort.
        shade=lambda s,part='':g.evaluate("([s,p])=>[...document.querySelectorAll(s)].map(e=>[(p?e.querySelector(p):e).textContent,getComputedStyle(e).getPropertyValue('--c').trim()])",[s,part])
        who=dict(shade('#reviewWho tbody tr.chosen','.pick'));cats=dict(shade('#reviewCats .slice','span'));spots=dict(shade('#reviewPlaces .slice','span'));g.locator('#reviewWho thead button').first.click();again=dict(shade('#reviewWho tbody tr.chosen','.pick'));g.locator('#reviewWho thead button').nth(1).click()
        ok('analyse du stock : couleurs stables',len(set(who.values()))==len(who)>2 and again==who and all(v for v in cats.values()) and g.locator('#reviewItems tbody th .dot').count()==g.locator('#reviewItems tbody tr').count()>0)
        go('goValuation');g.wait_for_selector('#worthHubs button');blocks=dict(shade('#worthBlocks button,#worthHubs button','span'));go('goReview');g.wait_for_selector('#reviewWho tbody tr')
        ok('analyse du stock : couleurs des blocs',{'Ship','Jita','Amarr'}<=blocks.keys() and all(blocks[k]=={**cats,**spots}[k] for k in ('Ship','Jita','Amarr')))
        # The names are buttons: this one alone, then one more or one less, the last one removed gives all of them.
        size=lambda:g.evaluate('chosenPeople().size');everyone=size();names=g.locator('#reviewWho .pick');pressed=lambda:g.locator('#reviewWho .pick[aria-pressed=true]').all_inner_texts();stock=lambda:digits(g.inner_text('#reviewCards b >> nth=0'));full=stock()
        ok('analyse du stock : tous au depart',everyone>2 and len(pressed())==everyone and g.is_disabled('#reviewAll'));name=names.nth(1).inner_text();other=names.nth(2).inner_text();names.nth(1).click();one=stock()
        ok('analyse du stock : personnage',pressed()==[name] and g.inner_text('#characters')==name and name in g.inner_text('#reviewOne') and names.count()==everyone and 'Total · 1 / ' in g.inner_text('#reviewWho .sum th') and g.evaluate('document.activeElement.innerText')==name and g.locator('#reviewCats .slice').count()>0 and g.locator('#reviewPlaces .slice').count()>0)
        names.nth(2).click();two=stock();ok('analyse du stock : deux personnages',pressed()==[name,other] and one<two<full and g.evaluate("(()=>{const l=review.study(chosenPeople()),t=new Set(l.map(x=>x.type));return t.size<l.length&&Number(document.querySelector('#reviewWho .sum').cells[4].innerText)===t.size})()"))
        names.nth(1).click();ok('analyse du stock : retirer',pressed()==[other] and abs(stock()+one-two)<=2);names.nth(2).click();ok('analyse du stock : dernier retire',len(pressed())==everyone and stock()==full)
        g.click('#reviewNone');ok('analyse du stock : aucun',not pressed() and names.count()==everyone and g.is_visible('#reviewEmpty') and g.is_hidden('#reviewDetail') and g.is_hidden('#nobody') and g.is_disabled('#reviewNone'));names.nth(1).click();ok('analyse du stock : ajouter apres aucun',pressed()==[name] and g.is_visible('#reviewDetail'))
        g.click('#reviewAll');ok('analyse du stock : tous',size()==everyone and stock()==full);names.nth(1).click()
        # The table of characters is always complete, whatever their number.
        ok('analyse du stock : liste complete',g.evaluate('''()=>{const b=document.createElement('div');b.id='crowd';b.className='ledger';const more=document.createElement('div');more.id='crowdMore';document.querySelector('#review').append(b,more);worth.table('crowd',{order:['v',-1]},[['name','Personnage'],['v','Valeur',x=>String(x.v)]],Array.from({length:23},(_,i)=>({name:'P'+i,v:i})),{again(){},whole:true,small:x=>['',String(x.v)]});const n=b.querySelectorAll('tbody tr').length,m=more.childElementCount;b.remove();more.remove();return n===23&&!m}'''))
        for n in range(6):g.locator('#reviewWho thead button').nth(n).click();assert g.locator('#reviewWho th').nth(n).get_attribute('aria-sort')
        ok('analyse du stock : tri',g.locator('#reviewWho tbody tr').last.get_attribute('class')=='sum' and pressed()==[name] and not any(x in g.inner_text('#review') for x in ('Conseil','conseil','coulement','Sans vente')) and 'Vendus en 30 j' in g.inner_text('#reviewItems'))
        # The number of places opens the map of that character alone: every place in view, none open. The way back puts the former choice again.
        names.filter(has_text=other).click();both=pressed();g.locator('#reviewWho').scroll_into_view_if_needed();low=g.evaluate('scrollY');spots=lambda:(g.wait_for_timeout(900),g.evaluate('stockMap.state()'))[1];canvas=lambda:g.locator('#mapView canvas').first.bounding_box()
        g.locator('#reviewWho .goto').first.click();g.wait_for_function("()=>stockMap.state().spots.length");s=spots();box=canvas();lone=g.inner_text('#characters')
        ok('lieux vers la carte',g.evaluate('scrollY')==0 and g.inner_text('#screenTitle')=='Carte' and size()==1 and not s['open'] and len(s['spots'])==len(s['places'])>1 and all(0<=x<=box['width'] and 0<=y<=box['height'] for _,x,y in s['spots']));shot('demo-lieux-carte')
        g.click('#mapReturn');g.wait_for_timeout(200);ok('retour a l’analyse',g.inner_text('#screenTitle')=='Analyse du stock' and pressed()==both and abs(g.evaluate('scrollY')-low)<3 and lone in g.locator('#reviewWho .pick').all_inner_texts() and g.locator('#reviewWho .sum .goto').count()==0)
        # A place of the detail opens the map on its station, for the chosen characters.
        where=g.locator('#reviewPlaces .go .link').first;station=g.locator('#reviewPlaces .go span').first.inner_text();where.click();g.wait_for_function("()=>stockMap.state().open");s=spots();box=canvas();x,y=next((x,y) for k,x,y in s['spots'] if k==s['open'])
        ok('lieu vers la carte',size()==2 and s['near']>5 and abs(x-box['width']/2)<60 and abs(y-box['height']/2)<60 and station.split()[0] in g.inner_text('#mapSide'));shot('demo-lieu-carte');g.click('#mapBack');s=spots();ok('lieu : tous les lieux',not s['open'] and all(0<=x<=box['width'] and 0<=y<=box['height'] for _,x,y in s['spots']))
        g.go_back();g.wait_for_timeout(300);ok('retour du navigateur',g.inner_text('#screenTitle')=='Analyse du stock' and pressed()==both);g.click('#reviewAll')
        # A player structure takes the name the player gives it, on every screen.
        g.evaluate("location.hash='map'");g.wait_for_function("()=>stockMap.state().places.length");g.wait_for_timeout(300);g.locator('.mapPlace[data-key=s30000144]').click();ok('structure : renommer',g.locator('#mapSide .rename').count()==1 and 'Structure de joueur' in g.inner_text('#mapSide .named'))
        g.locator('#mapSide .rename').click();g.fill('#dialogInput','Mon <b>coffre</b>');g.click('#dialogOk');g.wait_for_timeout(300);ok('structure : nom choisi','Perimeter · Mon <b>coffre</b>' in g.inner_text('#mapSide .named') and g.locator('#mapSide .rename').count()==2)
        go('goStock');g.wait_for_timeout(200);g.click('#assetPlace');g.locator('#assetPlacePanel input[type=search]').fill('coffre');ok('structure : filtre des stocks',g.locator('#assetPlacePanel label').all_inner_texts()==['Perimeter · Mon <b>coffre</b>']);g.keyboard.press('Escape');go('goReview');ok('structure : analyse du stock','Perimeter · Mon' in g.inner_text('#reviewPlaces'));go('goValuation');ready();g.click('#worthSpots');ok('structure : valorisation','coffre' in g.inner_text('#worthSpotsPanel'));g.keyboard.press('Escape')
        go('goMap');g.wait_for_timeout(400);g.locator('.mapPlace[data-key=s30000144]').click();g.locator('#mapSide .rename').nth(1).click();g.wait_for_timeout(300);ok('structure : nom d’origine','Structure de joueur' in g.inner_text('#mapSide .named') and g.locator('#mapSide .rename').count()==1)
        g.locator('#mapBack').click();g.locator('.mapLost .mapPlace').click();ok('structure : non situee',g.locator('#mapSide .rename').count()==1);go('goReview');g.wait_for_timeout(200)
        # Characters on the left, categories and places on the right when there is room; one under the other otherwise.
        side=lambda:g.evaluate("(()=>{const a=document.querySelector('#reviewWho').getBoundingClientRect(),b=document.querySelector('#reviewCats').getBoundingClientRect(),c=document.querySelector('#reviewPlaces').getBoundingClientRect(),i=document.querySelector('#reviewItems').getBoundingClientRect();return [b.left>a.right,b.top<a.bottom,c.top>b.bottom&&Math.abs(c.left-b.left)<2,i.top>Math.max(a.bottom,c.bottom)&&Math.abs(i.left-a.left)<2]})()")
        for w,wide in ((1024,False),(1366,True),(1920,True)):g.set_viewport_size({'width':w,'height':850});g.wait_for_timeout(120);print('  ',w,side());ok('analyse du stock : colonnes '+str(w),side()==[True]*4 if wide else not side()[1])
        g.set_viewport_size({'width':1366,'height':850})
        # Several characters at once, on every screen; none is never read as all of them.
        g.click('#characters');box=g.locator('#charactersPanel input[type=checkbox]');box.first.uncheck();g.wait_for_timeout(150);ok('plusieurs personnages',size()==everyone-1==len(pressed()) and g.locator('#reviewWho tbody tr').count()==everyone+1);g.locator('#charactersPanel .row button').nth(1).click();g.keyboard.press('Escape');ok('aucun personnage',size()==0 and g.is_hidden('#nobody') and g.is_visible('#reviewEmpty'))
        go('goOpen');g.wait_for_timeout(150);ok('aucun personnage : autre ecran',g.is_visible('#nobody') and g.is_hidden('#book'));go('goAbout');g.wait_for_timeout(150);ok('a propos sans personnage',g.is_hidden('#nobody'));go('goOpen');g.wait_for_timeout(150);g.click('#nobodyReset');g.wait_for_timeout(150);ok('tous les personnages',size()==everyone and g.is_hidden('#nobody'))
        # Every list: ten lines at most by default, on every screen, present and future.
        for n in g.locator('#menu [id^=go]').evaluate_all('a=>a.filter(e=>e.offsetParent).map(e=>e.id)'):
            go(n);g.wait_for_timeout(250);long=g.evaluate("[...document.querySelectorAll('#profile table')].filter(e=>e.offsetParent&&!e.closest('#balance,#treasury,.fixed,#reviewWho')).map(e=>[e.id||e.parentElement.id,[...e.tBodies].reduce((n,b)=>n+[...b.rows].filter(r=>!r.matches('.sum,.more')).length,0)]).filter(x=>x[1]>10)")
            ok('dix lignes : '+n,not long) if not long else (print('  ',long),ok('dix lignes : '+n,False))
        go('goValuation');ready();g.select_option('#worthItemsMore select','50');g.wait_for_timeout(150);ok('cinquante lignes, partout',g.locator('#worthItems tbody tr').count()>10 and g.evaluate('pages.size()')==50);go('goOpen');ok('cinquante lignes : autre ecran',g.input_value('#perPage')=='50');go('goValuation');ready();g.select_option('#worthItemsMore select','10');g.wait_for_timeout(150);ok('dix lignes a nouveau',g.locator('#worthItems tbody tr').count()==10)
        # Every list to tick, on every screen: small boxes, readable names, and a line unticked by a real click leaves the choice.
        for n in g.locator('#menu [id^=go]').evaluate_all('a=>a.filter(e=>e.offsetParent).map(e=>e.id)'):
            go(n);g.wait_for_timeout(200)
            for x in g.locator('#profile .choice').evaluate_all('a=>a.filter(e=>e.offsetParent&&document.getElementById(e.id+"Panel")).map(e=>e.id)'):
                g.click('#'+x);lines=g.locator(f'#{x}Panel label');q=lines.count()
                if q:
                    sizes=g.evaluate("x=>{const p=document.getElementById(x+'Panel');return [...p.querySelectorAll('label')].filter(e=>e.offsetParent).every(l=>{const i=l.querySelector('input').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(l.lastChild);const w=r.getBoundingClientRect(),b=l.getBoundingClientRect();return i.width<=24&&i.height<=24&&b.height<60&&w.width>4&&w.left>=i.right&&w.left<p.getBoundingClientRect().right-20})&&p.querySelector('.ticks').scrollWidth<=p.querySelector('.ticks').clientWidth}",x);first=lines.first.locator('input');was=first.is_checked();text=g.inner_text('#'+x);lines.first.click();turned=first.is_checked()!=was;other=g.inner_text('#'+x);lines.first.click();g.wait_for_timeout(50)
                    ok('liste a cocher : '+n+' '+x,sizes and turned and (q==1 or other!=text) and first.is_checked()==was)
                g.keyboard.press('Escape')
        go('goValuation');ready()
        for x,name in (('worthCategory','Accessories'),('worthGroup',None),('worthMeta',None),('worthPlace','Jita')):
            before=digits(g.inner_text('#worthCards b >> nth=0'));g.click('#'+x);g.locator(f'#{x}Panel .row button').nth(1).click();target=g.locator(f'#{x}Panel label').filter(has_text=name).first if name else g.locator(f'#{x}Panel label').first;target.click();g.keyboard.press('Escape');ready();ok('valorisation : filtre '+x,0<digits(g.inner_text('#worthCards b >> nth=0'))<before);g.click('#worthReset');ready()
        # Items CCP no longer publishes are in the catalogue; its internal category 0 never shows.
        ok('catalogue : sans categorie',g.evaluate("!('0' in catalogue.cats)&&Object.keys(catalogue.types||catalogue.items||{}).length>32000"))
        go('goReview');g.wait_for_selector('#reviewWho tbody tr')
        for w in (768,1366):g.set_viewport_size({'width':w,'height':850});g.wait_for_timeout(100);ok('analyse du stock '+str(w),g.evaluate("document.documentElement.scrollWidth<=innerWidth&&(innerWidth<1366||['reviewWho','reviewItems'].every(id=>(e=>e.scrollWidth<=e.clientWidth)(document.getElementById(id))))"))
        shot('demo-analyse-stock');go('goOpen')
        # On a phone the whole line is the button, and the number of places its own link.
        pocket=b.new_context(viewport={'width':375,'height':740},screen={'width':375,'height':740},is_mobile=True,has_touch=True,locale='fr-FR');h=pocket.new_page();h.set_default_timeout(8000);h.on('pageerror',lambda e:ok('telephone sans erreur : '+str(e)[:80],False))
        h.goto(g.url.split('#')[0]+'#review');h.wait_for_selector('#reviewWho .phoneLine');h.wait_for_timeout(300)
        if h.locator('#newsBox[open]').count():h.click('#newsOk')
        fits="document.documentElement.scrollWidth<=innerWidth";held=lambda:h.locator('#reviewWho .pick[aria-pressed=true]').count();h.locator('#reviewWho .pick').nth(0).tap();h.locator('#reviewWho .pick').nth(2).tap()
        ok('analyse du stock, telephone',held()==2 and h.evaluate(fits) and all(x>=44 for x in h.locator('#reviewAll,#reviewNone').evaluate_all('a=>a.map(e=>e.getBoundingClientRect().height)')) and h.evaluate('chosenPeople().size')==2)
        shots and h.screenshot(path=shots+'/demo-telephone-analyse.png',full_page=True)
        h.locator('#reviewWho .goto').nth(1).tap();h.wait_for_function("()=>stockMap.state().spots.length>1");h.wait_for_timeout(900);s=h.evaluate('stockMap.state()');box=h.locator('#mapView canvas').first.bounding_box();ok('lieux vers la carte, telephone',not s['open'] and h.evaluate('chosenPeople().size')==1 and len(s['spots'])==len(s['places']) and all(0<=x<=box['width'] and 0<=y<=box['height'] for _,x,y in s['spots']))
        h.click('#mapReturn');h.wait_for_timeout(300);ok('retour a l’analyse, telephone',held()==2);h.evaluate("location.hash='valuation'");h.wait_for_selector('#worthBlocks button');h.wait_for_timeout(400);ok('valorisation, telephone : une rangee',h.evaluate(fits) and len(set(h.locator('#worthBlocks button').evaluate_all('a=>a.map(e=>Math.round(e.getBoundingClientRect().top))')))==1 and h.is_hidden('#worthBlocksMore'));pocket.close()
        note=lambda change:g.evaluate("c=>{const all=book;book={...all,...eval('('+c+')')(all)};renderBook();const x=[...document.querySelectorAll('#totals .note')].map(n=>n.textContent).join('|');book=all;renderBook();return x}",change)
        ok('frais : achats seuls sans alerte',note("b=>({fees:b.fees.filter(f=>f.character!==1),trades:b.trades.filter(r=>r.character!==1||r.buy)})")=='')
        ok('frais : vendeur sans frais nomme',note("b=>({fees:b.fees.filter(f=>f.character!==1)})")=='Frais absents pour Aris')
        ok('frais : aucun',note("b=>({fees:[],trades:b.trades.filter(r=>r.buy)})")=='Aucun prélèvement enregistré')
        g.set_input_files('#import',str(root/'web/modele.csv'));settle();go('goAll');ok('demonstration CSV',g.locator('#lines tr').count()==2 and 'Jita' in g.inner_text('#lines') and 'Vexor' in g.inner_text('#lines') and 'importées' in g.inner_text('#preview'))
        g.select_option('#lang','de');settle();ok('demonstration en allemand',g.get_attribute('html','lang')=='de' and 'Verlauf' in g.inner_text('#menu'))
        b.close()
finally:server.terminate()
if errors:print(*errors,sep='\n')
sys.exit(bool(errors))
