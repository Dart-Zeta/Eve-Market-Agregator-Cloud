// Administration, use of the service: daily figures only, no player reference. Drawn as SVG on one fixed scale of 92 days.
const usage=(()=>{
 const day=86400000,span=92,left=46,right=16,top=14,bottom=26,blue='#338ced',pink='#e24d8b'
 const make=(parent,name,attributes,text)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',name);for(const k in attributes)e.setAttribute(k,attributes[k]);if(text!=null)e.textContent=text;parent.append(e);return e}
 const series=[['registered','Joueurs inscrits',blue],['active','Actifs sur 30 jours',pink],['signed','Joueurs uniques',blue],['signins','Connexions totales',pink],['accounts','Comptes EVE',blue],['characters','Personnages',pink]]
 const charts=[['Utilisateurs',['registered','active']],['Joueurs uniques connectés par jour',['signed'],'Chaque joueur compte une seule fois par jour, même après plusieurs connexions.'],['Nombre total de connexions par jour',['signins'],'Toutes les connexions comptent : un même joueur peut compter plusieurs fois par jour.'],['Comptes et personnages',['accounts','characters']]]
 // The two daily counts share one scale, so that their charts can be compared.
 const perDay=['signed','signins']
 let days=[],width=0,mixed=0
 const count=v=>v==null?'—':v.toLocaleString(localeOf(lang)),date=(x,options={dateStyle:'short'})=>new Date(x).toLocaleDateString(localeOf(lang),{timeZone:'UTC',...options})
 const of=key=>series.find(s=>s[0]===key)
 function scale(high){
  const power=10**Math.floor(Math.log10(Math.max(high,1)/4)),size=Math.max(1,[1,2,5,10].map(m=>m*power).find(x=>high/x<=5)),out=[0]
  while(out.at(-1)<high||out.length<2)out.push(out.length*size)
  return out
 }
 function hide(){$('usageTip').hidden=true;for(const e of document.querySelectorAll('#usageCharts .here'))e.setAttribute('opacity',0)}
 function chart([title,keys,about],n){
  const box=node($('usageCharts'),'article',''),head=node(box,'div','');head.className='row';node(head,'h3',t(title)).id='usageTitle'+n
  if(keys.length>1){const legend=node(head,'p','');legend.className='key';for(const k of keys){const s=node(legend,'span','');node(s,'i','').style.background=of(k)[2];s.append(t(of(k)[1]))}}
  if(about)node(head,'p',t(about)).className='about'
  const plot=node(box,'div','');plot.className='plot'
  const height=210,w=(width-left-right)/span,ticks=scale(Math.max(0,...days.flatMap(d=>(about?perDay:keys).map(k=>d[k]??0)))),high=ticks.at(-1)
  const x=i=>left+w*(i+.5),y=v=>top+(1-v/high)*(height-top-bottom)
  const svg=make(plot,'svg',{width,height,role:'img',tabindex:0,'aria-labelledby':'usageTitle'+n})
  for(const v of ticks){make(svg,'line',{x1:left,x2:width-right,y1:y(v),y2:y(v),stroke:v?'#1e3047':'#6d88a6'});make(svg,'text',{x:left-8,y:y(v)+4,'text-anchor':'end'},count(v))}
  const every=Math.ceil(54/w);days.forEach((d,i)=>{const back=span-1-i;if(back%every===0&&x(i)>left+16)make(svg,'text',{x:back?x(i):width-right,y:height-8,'text-anchor':back?'middle':'end'},date(d.at,{day:'2-digit',month:'2-digit'}))})
  for(const k of keys){
   const colour=of(k)[2]
   if(about){days.forEach((d,i)=>{if(d[k])make(svg,'rect',{x:x(i)-w*.38,y:y(d[k]),width:w*.76,height:y(0)-y(d[k]),rx:Math.min(2,w*.2),fill:colour,class:'mark',opacity:k==='signins'&&d.at<mixed?.45:1})});continue}
   // A day without a measure cuts the line: it is not a zero.
   let path='';days.forEach((d,i)=>{
    if(d[k]==null)return
    const joined=days[i-1]?.[k]!=null
    path+=(joined?'L':'M')+x(i).toFixed(1)+' '+y(d[k]).toFixed(1)
    if(!joined&&days[i+1]?.[k]==null||i===span-1)make(svg,'circle',{cx:x(i),cy:y(d[k]),r:4,fill:colour,stroke:'#0b1524','stroke-width':1.5,class:'mark'})
   })
   if(path)make(svg,'path',{d:path,fill:'none',stroke:colour,'stroke-width':2,'stroke-linejoin':'round'})
  }
  make(svg,'rect',{class:'here',x:0,y:top,width:w,height:height-top-bottom,fill:'#fff',opacity:0})
  let at=-1
  const show=(i,cx,cy)=>{
   hide();at=i;if(i<0)return
   for(const e of document.querySelectorAll('#usageCharts .here')){e.setAttribute('x',left+w*i);e.setAttribute('opacity',.12)}
   const tip=$('usageTip'),d=days[i];tip.replaceChildren();node(tip,'b',date(d.at))
   if(keys.every(k=>d[k]==null))node(tip,'p',t('Aucune mesure ce jour'))
   else for(const k of keys){const p=node(tip,'p','');node(p,'i','').style.background=of(k)[2];node(p,'span',t(of(k)[1]));node(p,'em',count(d[k]))}
   tip.hidden=false;tip.style.left=Math.max(6,Math.min(cx+16,innerWidth-tip.offsetWidth-10))+'px';tip.style.top=Math.max(6,Math.min(cy+16,innerHeight-tip.offsetHeight-10))+'px'
  }
  svg.onpointermove=svg.onpointerdown=e=>{const i=Math.floor((e.clientX-svg.getBoundingClientRect().left-left)/w);show(i>=0&&i<span?i:-1,e.clientX,e.clientY)}
  svg.onpointerleave=e=>{if(e.pointerType==='mouse')show(-1)}
  svg.onblur=()=>show(-1)
  svg.onkeydown=e=>{
   if(e.key==='Escape')return show(-1)
   const next={ArrowLeft:(at<0?span:at)-1,ArrowRight:at<0?span-1:at+1,Home:0,End:span-1}[e.key];if(next==null)return
   e.preventDefault();const i=Math.max(0,Math.min(span-1,next)),r=svg.getBoundingClientRect();show(i,r.left+x(i),r.top+height/3)
  }
 }
 function draw(){
  if(!days.length||!width)return
  hide();$('usageCharts').replaceChildren();charts.forEach(chart)
 }
 function table(){
  const open=!$('usageTable').hidden,head=$('usageRows').tHead.rows[0],body=$('usageRows').tBodies[0]
  $('usageShow').textContent=t(open?'Masquer les valeurs':'Voir les valeurs');$('usageShow').setAttribute('aria-expanded',String(open));head.replaceChildren();body.replaceChildren()
  if(!open){$('usagePages').hidden=true;return}
  const names=[t('Date'),...series.map(s=>t(s[1]))];names.forEach((v,i)=>{node(head,'th',v).className=i?'num':''})
  for(const d of pages.show($('usagePages'),'usage',[...days].reverse().filter(d=>series.some(s=>d[s[0]]!=null)),table)){const tr=node(body,'tr','');[date(d.at),...series.map(s=>count(d[s[0]]))].forEach((v,i)=>{const td=node(tr,'td',v);td.className=i?'num':'';td.dataset.label=names[i]})}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  $('usageShow').onclick=()=>{$('usageTable').hidden=!$('usageTable').hidden;table()}
  addEventListener('scroll',hide,{passive:true})
  new ResizeObserver(([e])=>{const now=Math.round(e.contentRect.width);if(now&&now!==width){width=now;draw()}}).observe($('usageCharts'))
 })
 return {async show(){
  const r=await api('admin-usage'),today=Math.floor(r.now/day)*day,known=new Map((r.days||[]).map(d=>[Date.parse(d.day),d]))
  $('usageNone').hidden=!!r.days;$('usageBody').hidden=!r.days;if(!r.days)return
  days=Array.from({length:span},(_,i)=>{const at=today-(span-1-i)*day;return {...known.get(at),at}})
  mixed=r.mixed?Date.parse(r.mixed):0;$('usageMixed').hidden=!mixed;$('usageMixed').textContent=t('Avant le {date}, le total des connexions compte aussi l’administrateur, car il ne peut pas en être séparé.').replace('{date}',date(mixed))
  $('usageTotals').replaceChildren()
  for(const [key,name] of series){const box=node($('usageTotals'),'div','');node(box,'span',t({signed:'Joueurs uniques aujourd’hui',signins:'Connexions totales aujourd’hui'}[key]||name));node(box,'b',count(days.at(-1)[key]))}
  $('usageSince').textContent=t('Mesuré depuis le')+' '+date(Date.parse(r.since))+(r.measured?' · '+t('Mis à jour à')+' '+new Date(r.measured).toLocaleTimeString(localeOf(lang),{timeZone:'UTC',hour:'2-digit',minute:'2-digit'}):'')+' EVE Time'
  draw();table()
 }}
})()
