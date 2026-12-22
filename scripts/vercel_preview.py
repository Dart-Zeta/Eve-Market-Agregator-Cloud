"""Generate the standalone Vercel player preview using only public assets."""
import json,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from localweb import catalogue,LANGS
def read(name): return (root/name).read_text(encoding="utf-8")
page=read("player.html")
orders=read("orders.js")
texts=catalogue("player")
for line in read('scripts/preview.tsv').splitlines():
    row=line.split('|')
    assert len(row)==len(LANGS)
    for i,lang in enumerate(LANGS): texts[lang][row[0]]=row[i]
head=page.split('<main>')[0].replace('__ORDER_CSS__',read('orders.css')+'''
#preview{font-size:13px;color:#fecf82;background:#342b20;padding:5px 12px;border-radius:20px}
#tips{font-size:14px;margin:12px 0;color:#afbdd3}a{color:#7de0fc}
#stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:16px 0}
#stats div{padding:14px 18px;border:1px solid #2e435e;border-radius:10px;background:linear-gradient(110deg,#0b1525,#12273a)}
#stats b{display:block;font-size:21px;font-variant-numeric:tabular-nums}#stats span{font-size:13px}
#notice{color:#ffb6a7}#scopeLeft{flex-wrap:wrap}
''').replace('</strong>','</strong><span id="preview"></span>')
head=head.replace('<meta charset="utf-8">','''<meta charset="utf-8"><meta name="robots" content="noindex">''')
helpers=page[page.index('function node('):page.index('__ORDER_JS__')]
orders=orders[:orders.index('function switchScreen')] +orders[orders.index('function renderBook'):]
orders=orders.replace("$('switch').onclick=()=>{manage=!manage;draw()}","")
orders=orders[:orders.index(" if(mode==='closed'&&book.missing.length)run")]+orders[orders.index('\n}',orders.index(" if(mode==='closed'&&book.missing.length)run")):]
orders=orders.replace(' const warnings=[]',""" const warnings=[]
 $('stats').replaceChildren()
 for(const [key,ls] of [['Achats',rows.filter(r=>r.buy)],['Ventes',rows.filter(r=>!r.buy)]]){
  const box=node($('stats'),'div','')
  node(box,'span',t(key)+' · ISK')
  node(box,'b',ls.reduce((v,r)=>v+r.value,0).toLocaleString(lang,{maximumFractionDigits:2}))
 }
 const box=node($('stats'),'div','')
 node(box,'span',t('Quantité'))
 node(box,'b',rows.reduce((v,r)=>v+r.quantity,0).toLocaleString(lang))""")
html=head+'''<main><section id="profile">
<div class="row head"><h2 data-i="Ordres de marché"></h2><div class="row">
<button id="choose" data-i="Importer un CSV"></button><input id="import" type="file" accept=".csv,text/csv" hidden>
<button class="secondary" id="demo" data-i="Exemple"></button></div></div>
<div class="row" id="tips"><span data-i="Aperçu sans connexion EVE. Les données importées restent dans cet onglet."></span><a href="/modele.csv" download data-i="Modèle CSV"></a></div>
<p id="notice" role="alert" hidden></p>
<div class="row scope" id="scopeLeft"><select id="accounts"></select><select id="characters"></select></div>
<div id="stats"></div>'''+read("orders.html")+'''</section></main>
<script>
const labels='''+json.dumps(LANGS)+',texts='+json.dumps(texts,ensure_ascii=False)+'''
const $=id=>document.getElementById(id),t=k=>texts[lang][k]
let lang=Object.keys(labels).find(l=>l.split('-')[0]===navigator.language.split('-')[0])||'en',profile=null,example=true
try{if(Object.hasOwn(labels,localStorage.emaLang))lang=localStorage.emaLang}catch{}
for(const [k,v] of Object.entries(labels))$('lang').add(new Option(v,k))
'''+helpers+orders+read('scripts/preview.js')+'\n</script></html>'
assert 'fetch(' not in html and '127.0.0.1' not in html and '__ORDER' not in html
# Separate files: the site policy refuses inline scripts and styles.
def split(text,tag,name,link):
    start,end=text.index('<'+tag+'>'),text.index('</'+tag+'>')
    out=text[start+len(tag)+2:end].strip()+'\n'
    assert '</' not in out or tag=='script'
    (root/'web'/name).write_text(out,encoding='utf8',newline='\n')
    return text[:start]+link+text[end+len(tag)+3:]
html=split(html,'style','demo.css','<link rel="stylesheet" href="/demo.css">')
html=split(html,'script','demo.js','<script src="/demo.js"></script>')
(root/'web/demo.html').write_text(html,encoding='utf8',newline='\n')
