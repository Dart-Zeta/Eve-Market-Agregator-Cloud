// Calendar of a time zone: days, months and hours as its inhabitants read them. EVE Time is UTC.
// Summer time comes from the browser, so a day can last 23 or 25 hours: never add 24 hours to find the next one.
const calendarOf=id=>{
 const day=86400000,known=new Map()
 const reader=id==='UTC'?null:new Intl.DateTimeFormat('en-US',{timeZone:id,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'})
 // Difference with UTC at a moment. The two ends of a UTC day are kept: when they agree, so does the whole day.
 function read(x){
  const p={};for(const {type,value} of reader.formatToParts(x))p[type]=+value
  return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)-Math.floor(x/1000)*1000
 }
 const edge=x=>{if(!known.has(x))known.set(x,read(x));return known.get(x)}
 function offset(x){
  if(!reader)return 0
  const from=Math.floor(x/day)*day,a=edge(from);return a===edge(from+day)?a:read(x)
 }
 // The clock of the zone, readable with the UTC functions of Date.
 const local=x=>new Date(+new Date(x)+offset(+new Date(x)))
 // First moment of a date. Where midnight is skipped, the day starts later; where it comes twice, the first one counts.
 function start(y,m,d){
  const wall=Date.UTC(y,m,d);if(!reader)return wall
  return Math.min(...[offset(wall-day),offset(wall+day)].map(o=>wall-o).filter(x=>x+offset(x)>=wall))
 }
 const parts=x=>{const d=local(x);return [d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),(d.getUTCDay()+6)%7]}
 return {
  id,label:id==='UTC'?'EVE Time':id.split('/').at(-1).replaceAll('_',' '),
  // First moment of the day, week, month or year that holds x, then of the next one.
  floor(step,x){const [y,m,d,w]=parts(x);return step==='day'?start(y,m,d):step==='week'?start(y,m,d-w):step==='month'?start(y,m,1):start(y,0,1)},
  after(step,x){const [y,m,d,w]=parts(x);return step==='day'?start(y,m,d+1):step==='week'?start(y,m,d-w+7):step==='month'?start(y,m+1,1):start(y+1,0,1)},
  date:(x,options={year:'numeric',month:'2-digit',day:'2-digit'})=>new Date(x).toLocaleString(localeOf(lang),{timeZone:id,...options}),
  // Day number of a spreadsheet, with the time of the zone.
  serial:x=>+local(x)/86400000+25569,
  time:(x,seconds)=>local(x).toISOString().slice(11,seconds?19:16)
 }
}
const eveTime=calendarOf('UTC')
// Zone chosen by the player. The Finances screens always use eveTime: their values are recorded per EVE day.
let zone=eveTime
function setZone(id){
 if(id===zone.id||!id&&zone===eveTime)return
 // A zone this browser does not know falls back to EVE Time.
 try{zone=id?calendarOf(id):eveTime}catch{zone=eveTime}
}
// EVE Time first, then the zone of the device, then the others by continent.
function fillZones(el){
 el.replaceChildren(new Option('EVE Time (UTC)',''))
 const own=Intl.DateTimeFormat().resolvedOptions().timeZone,city=id=>id.split('/').slice(1).reverse().join(', ').replaceAll('_',' ')||id
 const group=(name,ids)=>{if(!ids.length)return;const g=document.createElement('optgroup');g.label=name;for(const [id,text] of ids)g.append(new Option(text,id));el.append(g)}
 if(own&&own!=='UTC'){
  const gap=new Intl.DateTimeFormat('en-US',{timeZone:own,timeZoneName:'shortOffset'}).formatToParts(new Date()).find(p=>p.type==='timeZoneName').value.replace('GMT','UTC')
  group(t('Votre appareil'),[[own,city(own)+' ('+gap+')']])
 }
 const all=new Set(Intl.supportedValuesOf?.('timeZone')||[]),areas=new Map()
 if(zone!==eveTime&&zone.id!==own)all.add(zone.id)
 for(const id of all){const area=id.split('/')[0];if(id==='UTC'||id===own||area==='Etc')continue;if(!areas.has(area))areas.set(area,[]);areas.get(area).push([id,city(id)])}
 for(const [area,ids] of [...areas].sort())group(area,ids.sort((a,b)=>a[1]<b[1]?-1:1))
 el.value=zone===eveTime?'':zone.id
}
