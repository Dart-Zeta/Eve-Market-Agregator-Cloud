// Analysis screen: executions, net gain and cumulative net gain over time. Drawn as SVG from the data already in the page.
const analysis=(()=>{
 const day=86400000,make=name=>document.createElementNS('http://www.w3.org/2000/svg',name)
 const put=(parent,name,attributes,text)=>{const e=make(name);for(const k in attributes)e.setAttribute(k,attributes[k]);if(text!=null)e.textContent=text;parent.append(e);return e}
 // Fixed colours: a filter never changes them. Fees are orange, so no series is.
 const grey='#8496ab',tones=['#338ced','#e24d8b','#0aac23','#9887ef','#00a8b8'],feeColour='#f0bd74'
 const markets=[[60003760,'Jita'],[60008494,'Amarr'],[60011866,'Dodixie'],[60005686,'Hek'],[60004588,'Rens']],metas=[[1,'Tech I'],[2,'Tech II'],[4,'Faction'],[6,'Deadspace'],[5,'Officer']]
 const categories={6:'#b79bff',7:'#ff9ec4',8:'#f2e06b',18:'#4fd0e0',25:'#e8795f',9:'#c3d45c',4:'#cdb698',17:'#e08fe8',20:'#e0607f',16:'#dfe8f2',5:'#f7c8ad',87:'#5fa3b5'}
 const most=7,left=66,right=14,top=16,bottom=26
 let given=null,steps=[],series=[],at=-1,widths=0,scrolling=false
 const boxes=()=>[1,2,3].map(n=>$('chart'+n))
 const floor=(step,x)=>{const d=new Date(x),y=d.getUTCFullYear(),m=d.getUTCMonth(),whole=Date.UTC(y,m,d.getUTCDate());return step==='day'?whole:step==='week'?whole-(d.getUTCDay()+6)%7*day:step==='month'?Date.UTC(y,m,1):Date.UTC(y,0,1)}
 const after=(step,x)=>{const d=new Date(x),y=d.getUTCFullYear();return step==='day'?x+day:step==='week'?x+7*day:step==='month'?Date.UTC(y,d.getUTCMonth()+1,1):Date.UTC(y+1,0,1)}
 // Browsers have no Icelandic month names: numbers instead.
 const written=(x,options)=>new Date(x).toLocaleDateString(localeOf(lang),{timeZone:'UTC',...options})
 const plainDate=x=>written(x,{year:'numeric',month:'2-digit',day:'2-digit'}),monthForm=short=>lang==='is'?{year:'numeric',month:'2-digit'}:short?{year:'2-digit',month:'short'}:{year:'numeric',month:'long'}
 const mark=(step,x)=>step==='year'?written(x,{year:'numeric'}):step==='month'?written(x,monthForm(true)):written(x,{day:'2-digit',month:'2-digit'})
 const full=(step,x)=>step==='year'?written(x,{year:'numeric'}):step==='month'?written(x,monthForm(false)):(step==='week'?t('Semaine du')+' ':'')+plainDate(x)
 const signed=v=>amount(Math.round(v)).replace('-','−')
 const units=[[1e12,'bn.'],[1e9,'ma.'],[1e6,'m.'],[1e3,'þ.']]
 function short(v,digits=1){
  const size=Math.abs(v),sign=v<0?'−':''
  if(lang==='is'){const [unit,name]=units.find(([u])=>size>=u)||[1,''];return sign+(size/unit).toLocaleString('de',{maximumFractionDigits:digits})+(name&&' '+name)}
  return sign+new Intl.NumberFormat(localeOf(lang),{notation:'compact',maximumFractionDigits:digits}).format(size)
 }
 // Labels of a scale, with just enough decimals to tell close values apart.
 function marks(ticks){
  const write=d=>ticks.map(v=>short(v,d)),all=write(8).join()
  let digits=1;while(digits<8&&write(digits).join()!==all)digits++
  return write(digits)
 }
 // Series of the chosen breakdown, and the one each transaction belongs to.
 function split(by){
  if(by==='side')return {list:[['sell',t('Ventes'),'#64e3bb'],['buy',t('Achats'),'#7db0ff']],of:r=>r.buy?'buy':'sell'}
  if(by==='place'){const known=new Set(markets.map(x=>x[0]));return {list:[...markets.map(([id,name],n)=>[id,name,tones[n]]),['x',t('Autres marchés'),grey]],of:r=>known.has(r.location)?r.location:'x'}}
  if(by==='meta'){const known=new Set(metas.map(x=>x[0]));return {list:[...metas.map(([id,name],n)=>[id,name,tones[n]]),['x',t('Autres et sans méta-groupe'),grey]],of:r=>known.has(r.meta)?r.meta:'x'}}
  // The categories executed most have their own colour, that of the Stock screen. The others are together.
  const times=new Map();for(const r of given.trades)times.set(r.cat,(times.get(r.cat)||0)+1)
  const kept=[...times].filter(([id])=>categories[id]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,most).map(x=>x[0]),known=new Set(kept)
  return {list:[...kept.map(id=>[id,given.categories.get(id)?.name||'#'+id,categories[id]]),['x',t('Autres catégories'),grey]],of:r=>known.has(r.cat)?r.cat:'x'}
 }
 function gather(){
  const step=$('step').value,{list,of}=split($('split').value),{trades,fees,start}=given
  let first=start||Infinity
  if(!start)for(const list of [trades,fees])for(const r of list)first=Math.min(first,Date.parse(r.date))
  given.first=first;steps=[];series=[]
  if(first===Infinity)return
  const now=Date.now(),places=new Map(),used=new Set()
  for(let x=floor(step,first);x<=now;x=after(step,x)){places.set(x,steps.length);steps.push({from:x,open:after(step,x)>now,times:{},value:{},sum:{},n:0,fee:0,net:0})}
  for(const r of trades){
   const s=steps[places.get(floor(step,Date.parse(r.date)))],k=of(r);if(!s)continue
   used.add(k);s.n++;s.times[k]=(s.times[k]||0)+1;const v=r.buy?-r.value:r.value;s.value[k]=(s.value[k]||0)+v;s.net+=v
  }
  for(const f of fees){const s=steps[places.get(floor(step,Date.parse(f.date)))];if(s){s.fee+=f.amount;s.net+=f.amount}}
  series=list.filter(([k])=>used.has(k)).map(([key,name,colour])=>({key,name,colour}))
  // Cumulative values start at zero with the chosen period.
  let before=null
  for(const s of steps){for(const {key} of series)s.sum[key]=(before?.sum[key]||0)+(s.value[key]||0);s.fees=(before?.fees||0)+s.fee;s.total=(before?.total||0)+s.net;before=s}
 }
 function scale(low,high,whole){
  const range=high-low||1,power=10**Math.floor(Math.log10(range/4)),size=Math.max([1,2,5,10].map(m=>m*power).find(x=>range/x<=5),whole?1:0),out=[]
  for(let n=Math.floor(low/size+1e-9);n*size<high+size*0.999;n++)out.push(n*size)
  if(out.length<2)out.push(out[0]+size)
  return out
 }
 function chart(n,height,value,fee,total,line){
  const box=boxes()[n-1],step=$('step').value,room=box.clientWidth
  const old=box.querySelector('.scroll')?.scrollLeft
  box.replaceChildren()
  const scroll=node(box,'div','');scroll.className='scroll'
  const width=Math.max(room,left+right+steps.length*4),w=(width-left-right)/steps.length,bar=Math.min(w*(w<8?.8:.74),220)
  let low=0,high=0
  for(const s of steps){
   const all=[...series.map(x=>value(s,x.key)),fee?fee(s):0]
   if(line){low=Math.min(low,total(s),...all);high=Math.max(high,total(s),...all)}
   else{high=Math.max(high,all.reduce((v,x)=>v+Math.max(x,0),0));low=Math.min(low,all.reduce((v,x)=>v+Math.min(x,0),0))}
  }
  const ticks=scale(low,high,n===1);low=ticks[0];high=ticks.at(-1)
  const y=v=>top+(high-v)/(high-low)*(height-top-bottom),x=i=>left+w*(i+.5)
  const svg=put(scroll,'svg',{width,height,role:'img',tabindex:0,'aria-labelledby':'title'+n})
  if(fee){const p=put(put(svg,'defs',{}),'pattern',{id:'hatch'+n,width:5,height:5,patternUnits:'userSpaceOnUse',patternTransform:'rotate(45)'});put(p,'rect',{width:5,height:5,fill:'#7a5a2c'});put(p,'rect',{width:3,height:5,fill:feeColour})}
  for(const v of ticks)put(svg,'line',{x1:left,x2:width-right,y1:y(v),y2:y(v),stroke:v?'#1e3047':'#6d88a6'})
  // Before the first known fee the net gain is too high.
  const known=given.late?steps.findIndex(s=>after(step,s.from)>given.late):0
  if(fee&&known>0){
   const edge=left+w*known;put(svg,'rect',{x:left,y:top,width:edge-left,height:height-top-bottom,fill:'#ffd696',opacity:.06})
   put(svg,'line',{x1:edge,x2:edge,y1:top,y2:height-bottom,stroke:'#ffd696','stroke-dasharray':'4 4'})
   if(edge-left>70)put(svg,'text',{x:edge-6,y:top+12,'text-anchor':'end',class:'gap'},t('sans frais'))
  }
  const every=Math.ceil((['month','year'].includes(step)?64:46)/w)
  steps.forEach((s,i)=>{if((steps.length-1-i)%every===0)put(svg,'text',{x:i===steps.length-1&&w<40?width-right:x(i),y:height-8,'text-anchor':i===steps.length-1&&w<40?'end':'middle'},mark(step,s.from))})
  if(!line)steps.forEach((s,i)=>{
   let up=0,down=0
   const piece=(v,fill)=>{
    if(!v)return
    const a=v>0?up:down,b=a+v;if(v>0)up=b;else down=b
    const size=Math.abs(y(a)-y(b));put(svg,'rect',{x:x(i)-bar/2,y:Math.min(y(a),y(b)),width:bar,height:Math.max(size>4?size-1.5:size,.8),fill,...(s.open?{opacity:.62}:{})})
   }
   for(const k of series)piece(value(s,k.key),k.colour)
   if(fee)piece(fee(s),'url(#hatch'+n+')')
  })
  // Net gain: straight lines from step to step, through zero when nothing happened. Dashed towards a step not finished.
  if(n===2){
   const at=(s,i)=>x(i).toFixed(1)+' '+y(total(s)).toFixed(1),last=steps.length-1,cut=steps[last].open?last:last+1,line=(d,more={})=>{for(const [stroke,size] of [['#0d1828',w<8?3:5],['#fff',w<8?1.4:2.2]])put(svg,'path',{d,fill:'none',stroke,'stroke-width':size,'stroke-linejoin':'round',class:'net',...(stroke==='#fff'?more:{})})}
   if(cut>1)line('M'+steps.slice(0,cut).map(at).join('L'))
   if(cut===last&&last>0)line('M'+at(steps[last-1],last-1)+'L'+at(steps[last],last),{'stroke-dasharray':'4 4'})
   steps.forEach((s,i)=>{
    if(s.n||s.fee)put(svg,'circle',{cx:x(i),cy:y(total(s)),r:Math.min(4.5,Math.max(1.8,w/4)),fill:'#fff',stroke:'#0d1828','stroke-width':w<8?.7:1.5})
   })
  }
  if(line){
   const path=f=>steps.map((s,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(f(s)).toFixed(1)).join(''),curve=(f,colour,more={})=>{
    put(svg,'path',{d:path(f),fill:'none',stroke:colour,'stroke-width':1.6,...more})
    if(steps.length===1)put(svg,'circle',{cx:x(0),cy:y(f(steps[0])),r:4,fill:colour})
   }
   for(const k of series)curve(s=>value(s,k.key),k.colour,{opacity:.85})
   if(fee&&steps.at(-1).fees)curve(fee,feeColour,{'stroke-dasharray':'5 4'})
   put(svg,'path',{d:path(total)+'L'+x(steps.length-1)+' '+y(0)+'L'+x(0)+' '+y(0)+'Z',fill:'#fff',opacity:.06})
   curve(total,'#fff',{'stroke-width':3,'stroke-linejoin':'round'})
   const end=steps.at(-1),i=steps.length-1;put(svg,'circle',{cx:x(i),cy:y(total(end)),r:5,fill:'#fff',stroke:'#0d1828','stroke-width':2})
   put(svg,'text',{x:x(i)-10,y:y(total(end))+(y(total(end))<top+22?20:-10),'text-anchor':'end',class:'last'},short(total(end)))
  }
  put(svg,'rect',{class:'here',x:0,y:top,width:w,height:height-top-bottom,fill:'#fff',opacity:0})
  // The amounts stay in view when a long period scrolls.
  const axis=put(box,'svg',{class:'axis',width:left-2,height:height-bottom+8,'aria-hidden':true})
  for(const v of ticks)put(axis,'text',{x:left-8,y:y(v)+4,'text-anchor':'end'},n===1?count(v):short(v))
  const find=e=>{const i=Math.floor((e.clientX-svg.getBoundingClientRect().left-left)/w);return i>=0&&i<steps.length?i:-1}
  const show=(i,cx,cy)=>{
   at=i;for(const b of boxes()){const h=b.querySelector('.here');if(h){h.setAttribute('opacity',i<0?0:.09);if(i>=0)h.setAttribute('x',left+w*i)}}
   if(i<0){$('chartTip').hidden=true;return}
   tell(steps[i],n,value,fee,total);const tip=$('chartTip');tip.hidden=false
   tip.style.left=Math.max(6,Math.min(cx+16,innerWidth-tip.offsetWidth-10))+'px';tip.style.top=Math.max(6,Math.min(cy+16,innerHeight-tip.offsetHeight-10))+'px'
  }
  svg.onpointermove=svg.onpointerdown=e=>show(find(e),e.clientX,e.clientY)
  svg.onpointerleave=e=>{if(e.pointerType==='mouse')show(-1)}
  svg.onblur=()=>show(-1)
  svg.onkeydown=e=>{
   if(e.key==='Escape'){show(-1);return}
   const next={ArrowLeft:(at<0?steps.length:at)-1,ArrowRight:at+1,Home:0,End:steps.length-1}[e.key];if(next==null)return
   e.preventDefault();const i=Math.max(0,Math.min(steps.length-1,next));scroll.scrollLeft=x(i)-room/2
   const r=svg.getBoundingClientRect();show(i,r.left+x(i),r.top+height/3)
  }
  scroll.onscroll=()=>{if(scrolling)return;scrolling=true;for(const b of boxes()){const s=b.querySelector('.scroll');if(s&&s!==scroll)s.scrollLeft=scroll.scrollLeft}requestAnimationFrame(()=>{scrolling=false})}
  return {scroll,old}
 }
 function tell(s,n,value,fee,total){
  const tip=$('chartTip'),step=$('step').value,write=n===1?count:signed;tip.replaceChildren()
  node(tip,'b',full(step,s.from)+(s.open?' · '+t('en cours'):''))
  const row=(colour,name,v)=>{const p=node(tip,'p',''),i=node(p,'i','');i.style.background=colour;node(p,'span',name);node(p,'em',write(v))}
  for(const k of series)if(value(s,k.key))row(k.colour,k.name,value(s,k.key))
  if(fee&&fee(s))row(feeColour,t('Frais et taxes'),fee(s))
  row('#fff',t(n===1?'Total':given.partial?'Total hors frais':'Gain net'),total(s))
 }
 function figures(){
  const head=$('figureRows').tHead.rows[0],body=$('figureRows').tBodies[0],step=$('step').value;head.replaceChildren();body.replaceChildren()
  if($('figures').hidden)return
  const columns=[$('step').selectedOptions[0].textContent,t('Exécutions'),...series.map(k=>k.name+' · ISK'),...(given.partial?[]:[t('Frais et taxes')+' · ISK']),t(given.partial?'Total hors frais':'Gain net')+' · ISK',t('Cumul')+' · ISK']
  for(const [i,name] of columns.entries())node(head,'th',name).className=i?'num':''
  for(const s of [...steps].reverse()){
   const tr=node(body,'tr','')
   for(const [i,v] of [full(step,s.from),count(s.n),...series.map(k=>signed(s.value[k.key]||0)),...(given.partial?[]:[signed(s.fee)]),signed(s.net),signed(s.total)].entries()){const td=node(tr,'td',v);td.className=i?'num':'';td.dataset.label=columns[i]}
  }
 }
 function draw(reset){
  if(!given||$('analysis').hidden)return
  $('figuresShow').textContent=t($('figures').hidden?'Voir les valeurs':'Masquer les valeurs');$('figuresShow').setAttribute('aria-expanded',String(!$('figures').hidden))
  $('chartTip').hidden=true;at=-1
  const nothing=!given.trades.length&&!given.fees.length;$('charts').hidden=nothing;$('chartEmpty').hidden=!nothing;$('chartEmpty').replaceChildren()
  if(nothing){
   node($('chartEmpty'),'p',t(given.own?'Aucun résultat avec ces filtres':'Aucune exécution enregistrée'))
   if(given.own)node($('chartEmpty'),'button',t('Réinitialiser les filtres'),resetAll)
   return
  }
  gather()
  const {partial,side,late}=given,name=t(!partial?'Gain net':side==='sell'?'Ventes, hors frais':side==='buy'?'Achats, hors frais':'Ventes − achats, hors frais')
  $('title2').textContent=name;$('title3').textContent=partial?t('Cumul')+' : '+name:t('Gain net cumulé')
  $('about2').textContent='ISK · '+t(partial?'Les frais ne sont liés ni à un objet ni à un lieu.':'Ventes − achats − frais et taxes')
  $('about3').textContent='ISK · '+t('Départ à zéro le')+' '+plainDate(given.first)
  const only=side==='sell'?' '+t('Seules les ventes sont comptées.'):side==='buy'?' '+t('Seuls les achats sont comptés.'):''
  $('chartNote').hidden=!late&&!partial;$('chartNote').className=partial?'info':'warning'
  $('chartNote').textContent=partial?t('Avec ce filtre, les frais et taxes ne peuvent pas être répartis : ils sont comptés à 0. Le gain net affiché est donc trop élevé.')+only:late?t('Frais disponibles depuis le')+' '+plainDate(late)+'. '+t('Avant cette date, le gain net affiché est trop élevé.'):''
  const key=$('chartKey');key.replaceChildren()
  const entry=(name,colour,cls)=>{const s=node(key,'span',''),i=node(s,'i','');if(cls)i.className=cls;else i.style.background=colour;s.append(name)}
  for(const k of series)entry(k.name,k.colour)
  if(!partial)entry(t('Frais et taxes')+' ('+t('Tous objets et lieux')+')','','fees')
  entry(t(partial?'Total hors frais':'Gain net'),'','dot')
  const fee=partial?null:s=>s.fee,fees=partial?null:s=>s.fees
  const drawn=[chart(1,250,(s,k)=>s.times[k]||0,null,s=>s.n),chart(2,300,(s,k)=>s.value[k]||0,fee,s=>s.net),chart(3,280,(s,k)=>s.sum[k]||0,fees,s=>s.total,true)]
  // A long period opens on its latest days.
  scrolling=true;for(const {scroll,old} of drawn)scroll.scrollLeft=reset||old==null?scroll.scrollWidth:old
  requestAnimationFrame(()=>{scrolling=false})
  figures()
 }
 // app.js, which holds $, comes after this file.
 document.addEventListener('DOMContentLoaded',()=>{
  for(const id of ['step','split'])$(id).onchange=()=>draw(true)
  $('figuresShow').onclick=()=>{$('figures').hidden=!$('figures').hidden;draw()}
  new ResizeObserver(([e])=>{const now=Math.round(e.contentRect.width);if(now&&now!==widths){widths=now;draw()}}).observe($('charts'))
 })
 return {
  // Shared with the Finances screens.
  tools:{floor,after,full,mark,short,marks,scale,put},
  show(data){given=data;draw(true)},
  clear(){given=null;steps=[];series=[];for(const id of ['chart1','chart2','chart3','chartKey','chartTip','chartNote','chartEmpty'])$(id).replaceChildren();$('chartTip').hidden=true;$('figureRows').tHead.rows[0].replaceChildren();$('figureRows').tBodies[0].replaceChildren()},
  // For the checks: what is drawn.
  state:()=>({steps:steps.map(s=>({from:s.from,n:s.n,fee:s.fee,net:s.net,total:s.total,times:s.times,value:s.value})),series:series.map(k=>k.name),late:given?.late||0,partial:!!given?.partial})
 }
})()
