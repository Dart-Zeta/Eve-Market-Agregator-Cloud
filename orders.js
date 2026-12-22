let book=null,mode='open',page=0,sortBy='date',direction=-1,manage=false
const size=50
const filters=['side','period','category','itemType','find']
const textSort=(a,b)=>a.localeCompare(b,lang,{numeric:true,sensitivity:'base'})
function fromUTC(period,now=new Date()){
 const y=now.getUTCFullYear(),m=now.getUTCMonth(),d=now.getUTCDate()
 if(period==='week')return Date.UTC(y,m,d-(now.getUTCDay()+6)%7)
 if(period==='month')return Date.UTC(y,m,1)
 if(period==='year')return Date.UTC(y,0,1)
 return 0
}
function resetFilters(){
 for(const id of ['accounts','characters',...filters])$(id).value=''
 page=0
}
function switchScreen(){
 document.body.classList.toggle('connected',!!profile)
 $('book').hidden=manage
 $('management').hidden=!manage
 $('screenTitle').textContent=t(manage?'Comptes EVE':'Ordres de marché')
 $('switch').textContent=t(manage?'Ordres de marché':'Comptes EVE')
}
async function loadBook(){
 const data=await api('orders')
 book=data
 page=0
 renderBook()
}
function renderBook(){
 if(!profile||manage||!book)return
 const people=new Map()
 for(const a of profile.accounts)for(const c of a.characters)
  if((!$('accounts').value||a.id==$('accounts').value)&&(!$('characters').value||c.id==$('characters').value))
   people.set(c.id,{...c,account:a.label})
 const types=new Map(),cats=new Map()
 for(const [id,[name,cat,category]] of Object.entries(book.types)){
  types.set(+id,{id,name,cat,category})
  if(cat!=null)cats.set(cat,{id:cat,name:category||'#'+cat})
 }
 for(const r of book.rows)if(!types.has(r.type))types.set(r.type,{id:r.type,name:'#'+r.type,category:''})
 const byName=(a,b)=>textSort(a.name,b.name)
 options('category','Toutes les catégories',[...cats.values()].sort(byName))
 options('itemType','Tous les objets',[...types.values()].filter(i=>!$('category').value||i.cat==$('category').value).sort(byName))
 const start=fromUTC($('period').value),side=$('side').value,search=$('find').value.trim().toLocaleLowerCase(lang)
 const groups={open:[],trades:[],closed:[]}
 for(const r of book.rows){
  const person=people.get(r.character),item=types.get(r.type)
  if(!person||Date.parse(r.date)<start||(side&&r.buy!==(side==='buy')))continue
  if($('category').value&&item.cat!=$('category').value)continue
  if($('itemType').value&&r.type!=$('itemType').value)continue
  const place=book.places[r.location]||'#'+r.location
  if(search&&![item.name,r.type,item.category,place,r.location,person.name,person.account,r.ref].join(' ').toLocaleLowerCase(lang).includes(search))continue
  const quantity=r.mode==='open'?r.left:r.total-r.left
  groups[r.mode].push({...r,person:person.name,account:person.account,item:item.name,category:item.category,
   place,quantity,value:quantity*r.price})
 }
 for(const b of document.querySelectorAll('[data-mode]')){
  b.setAttribute('aria-pressed',String(mode===b.dataset.mode))
  b.querySelector('b').textContent=groups[b.dataset.mode].length.toLocaleString(lang)
 }
 const rows=groups[mode],trade=mode==='trades'
 const basis=trade?'Date et prix de chaque transaction':'Date d’émission et prix de l’ordre'
 $('basis').textContent=t(basis)+' · UTC'+(mode==='closed'?' · '+t('Exécution totale ou partielle'):'')
 $('matches').textContent=rows.length.toLocaleString(lang)+' / '+book.rows.filter(r=>r.mode===mode).length.toLocaleString(lang)
 const warnings=[]
 if(!book.ready)warnings.push(t('Catalogue indisponible'))
 if([...people.values()].some(p=>p.status))warnings.push(t('Données à vérifier dans Comptes EVE'))
 if(mode==='closed'&&book.missing.length)warnings.push(t('Tout mettre à jour'))
 $('orderWarning').hidden=!warnings.length;$('orderWarning').textContent=warnings.join(' · ')
 const columns=[['date',trade?'Date':'Émission'],['buy','Sens'],['item','Type d’objet'],['person','Personnage'],['place','Lieu'],
  ['quantity',mode==='open'?'Restant / initial':trade?'Quantité':'Exécuté / initial'],['price','Prix unitaire'],['value',mode==='open'?'Valeur restante':'Montant']]
 $('columns').replaceChildren()
 for(const [i,[key,label]] of columns.entries()){
  const th=node($('columns'),'th','')
  if(i>=5)th.className='num'
  if(key===sortBy)th.setAttribute('aria-sort',direction===1?'ascending':'descending')
  const b=node(th,'button',t(label)+(i>=6?' · ISK':'')+(key===sortBy?(direction===1?' ↑':' ↓'):''),()=>{
   direction=sortBy===key?-direction:1;sortBy=key;page=0;renderBook()
  })
  b.className=''
 }
 rows.sort((a,b)=>direction*(sortBy==='date'?Date.parse(a.date)-Date.parse(b.date):
  typeof a[sortBy]==='string'?textSort(a[sortBy],b[sortBy]):a[sortBy]-b[sortBy]))
 const pages=Math.max(1,Math.ceil(rows.length/size))
 page=Math.min(page,pages-1)
 const money=new Intl.NumberFormat(lang,{minimumFractionDigits:2,maximumFractionDigits:2})
 const dates=new Intl.DateTimeFormat(lang,{timeZone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'})
 $('lines').replaceChildren()
 for(const r of rows.slice(page*size,(page+1)*size)){
  const tr=node($('lines'),'tr','')
  function cell(value,detail,cls=''){
   const td=node(tr,'td',value);td.className=cls
   if(detail)node(td,'span',detail)
   return td
  }
  cell(dates.format(new Date(r.date)),new Date(r.date).toISOString().slice(11,19)).title='#'+r.ref
  cell(t(r.buy?'Achats':'Ventes'),'',r.buy?'buy':'sell')
  cell(r.item,r.category).title='#'+r.type
  cell(r.person,r.account)
  cell(r.place).title='#'+r.location
  cell(r.quantity.toLocaleString(lang)+(trade?'':' / '+r.total.toLocaleString(lang)),'','num')
  cell(money.format(r.price),'','num')
  cell(money.format(r.value),'','num')
 }
 $('empty').hidden=rows.length>0
 $('pager').hidden=pages===1
 $('pageNo').textContent=(page+1)+' / '+pages
 $('prev').disabled=!page;$('next').disabled=page===pages-1
 document.querySelector('.gridWrap').scrollTop=0
}
$('switch').onclick=()=>{manage=!manage;draw()}
$('reset').onclick=()=>{resetFilters();draw()}
$('prev').onclick=()=>{page--;renderBook()}
$('next').onclick=()=>{page++;renderBook()}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
 mode=b.dataset.mode;page=0;renderBook()
 if(mode==='closed'&&book.missing.length)run(async()=>{
  for(const id of book.missing)await api('closed',{id})
  await loadBook()
 })
}
for(const key of filters)$(key).addEventListener(key==='find'?'input':'change',()=>{
 if(key==='category')$('itemType').value=''
 page=0;renderBook()
})

