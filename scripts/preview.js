function draw(){
 document.documentElement.lang=lang
 document.title='EMA Cloud · '+t('Ordres de marché')
 document.body.classList.add('connected')
 $('lang').value=lang
 $('preview').textContent=t(example?'Données fictives':'Données importées')
 document.querySelectorAll('[data-i]').forEach(n=>n.textContent=t(n.dataset.i))
 options('accounts','Tous les comptes',profile.accounts)
 options('characters','Tous les personnages',profile.accounts.filter(a=>!$('accounts').value||a.id==$('accounts').value).flatMap(a=>a.characters))
 renderBook()
}
function ingest(entries,demo){
 const accounts=new Map(),types=new Map(),places=new Map(),categories=new Map(),people=new Map()
 const next={ready:true,missing:[],places:{},types:{},rows:[]}
 function id(map,key){if(!map.has(key))map.set(key,map.size+1);return map.get(key)}
 for(const fields of entries){
  if(fields.length!==11||fields.some(x=>!String(x).trim()))throw Error()
  const [label,name,mode,date,side,item,category,location,q,l,p]=fields
  const total=Number(q),left=Number(l),price=Number(p)
  if(!['open','trades','closed'].includes(mode)||!['buy','sell'].includes(side)||!Number.isFinite(Date.parse(date))||
    !Number.isSafeInteger(total)||!Number.isSafeInteger(left)||total<=0||left<0||left>total||price<=0||!Number.isFinite(price*total)||mode==='trades'&&left!==0)throw Error()
  if(!accounts.has(label))accounts.set(label,{id:accounts.size+1,label,characters:[]})
  const key=JSON.stringify([label,name])
  if(!people.has(key))accounts.get(label).characters.push({id:id(people,key),name})
  const type=id(types,JSON.stringify([category,item])),place=id(places,location)
  next.types[type]=[item,id(categories,category),category]
  next.places[place]=location
  next.rows.push({character:people.get(key),mode,date,buy:side==='buy',type,location:place,total,left,price,ref:next.rows.length+1})
 }
 if(!next.rows.length)throw Error()
 profile={accounts:[...accounts.values()]};book=next;example=demo;mode=next.rows[0].mode
 resetFilters();$('notice').hidden=true;draw()
}
function demo(){
 const items=[['Tritanium','Minerals',4.35,1000000],['Ishtar','Cruisers',175000000,4],['Vexor','Cruisers',14500000,12],['PLEX','PLEX',6120000,250],['Pyerite','Minerals',12.15,500000],['Hobgoblin II','Drones',462000,120]]
 ingest(Array.from({length:42},(_,i)=>{
 const [item,cat,p,q]=items[i%6],j=i%5
 return [j<3?'Orion':'Lyra',['Aris','Nova','Aris','Sol','Tala'][j],['open','trades','closed'][Math.floor(i/14)],new Date(Date.now()-i*i*3600000).toISOString(),j%2?'buy':'sell',item,cat,['Jita IV','Amarr VIII','Dodixie IX','Rens VI'][i%4],q,i<14?q-Math.floor(q*j/6):0,Math.round(p*(100+i%7))/100]
 }),true)
}
$('lang').onchange=e=>{lang=e.target.value;try{localStorage.emaLang=lang}catch{}draw()}
$('accounts').onchange=()=>{page=0;$('characters').value='';draw()}
$('characters').onchange=()=>{page=0;draw()}
$('demo').onclick=demo
$('choose').onclick=()=>$('import').click()
$('import').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 try{
  if(file.size>2000000)throw Error()
  const lines=(await file.text()).trim().split(/\r?\n/)
  if(lines.shift()!=='account,character,mode,date,side,item,category,location,quantity,remaining,price')throw Error()
  ingest(lines.filter(Boolean).map(l=>l.split(',').map(s=>s.trim())),false)
 }catch{$('notice').hidden=false;$('notice').textContent=t('CSV invalide. Utilisez le modèle (2 Mo maximum).')}
 finally{e.target.value=''}
}
demo()
