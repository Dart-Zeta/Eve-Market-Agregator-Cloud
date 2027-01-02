// Which screens and functions are used: names and counts only, never what the player typed or chose.
const uses=(()=>{
 const actions=[
  ['click','#sync','import'],['change','#accounts','who'],['click','#characters,#phoneWho','who'],['click','#whenDay,#whenAll','period'],['change','#period','period'],
  ['change','#side,#tipSide','filter'],['click','#state,#category,#meta,#itemType,#place,#tipPlace,#tipKind,#tipSpots,#tipHubs button','filter'],['change','#find,#assetFind,#worthFind,#boxFind,#gainFind,#mapFind,#tipFind,#phoneFind','find'],['click','#behind,#phoneBehind','behind'],['change','#boxName','shelffilter'],['click','#boxCategory,.natures button,#boxFitted,#phoneFitted,#boxOwn,#phoneOwn,#boxPlace,#boxOpen,#boxClose,#boxRows .fold,#boxRows .link','shelffilter'],['click','#boxView button,.gallery :is(.cover,.spotWay,.boxWay,.link,.whereat)','shelfview'],['click','#columns button','sort'],
  ['change','#step,#split','split'],['click','#figuresShow','split'],['click','#whoBy button,#whatBy button,#whoLines .cover,#whatLines .cover,.phonePodium .cover','rankpick'],
  ['click','#blocks,#assetBlocks button,#assetCategory,#assetGroup,#assetMeta,#assetPlace','stockfilter'],['click','#mapCategory,#mapItem,.mapThing .cover,.mapItems .cover','mapfilter'],['click','#worthSpans button,#worthModes button,#worthBlocks button,#worthBlocksMore button,#worthHubs button,#worthCategory,#worthGroup,#worthMeta,#worthPlace,#worthShown,#worthSpots','worth'],['click','.rename','place'],['click','#reviewWho .link,#reviewWho .cover,#reviewAll,#reviewNone,#reviewItems .link,#reviewItems .cover,#reviewItem button','reviewpick'],['click','.info','info'],['click','#showFees','fees'],['click','.copy','copy'],['click','.take','takeprice'],
  ['change','#balanceMonth,#cashStep,#centreBy,#horizon,#gainPeriod','finance'],['click','#gainCategory','finance'],['click','#gainRows :is(td .link,th .link,.cover),#gainView .link','gaindetail'],['click','#hubMain,#hubAll,#hubs','hubs'],['click','#forecastWays [data-way=market]','market'],['click','#forecastWays [data-way=combined]','combined'],['click','#forecastAdvice','advice'],['click','#forecastHow','how'],['click','#newsOk,#newsAll','newsbox'],['click','#menuFold','menu'],['submit','#feedbackForm','post'],['click','#feedbackList .send','post'],
  ['change','#lang,[data-use=lang]','lang'],['change','#zone,[data-use=zone]','zone'],['click','#add','add'],['click','#people .switch','switch'],['click','#people .move','move'],['click','#export','export'],['change','#restoreFile','restore'],['click','#linesOut,#assetOut,#phoneOut','sheet'],['click','#feedbackList .votes button','vote']]
 let counts=new Map(),timer=0
 function add(name){
  if(demo||!profile||!Object.hasOwn(functions,name))return
  const k=name+(phone.on()?'|phone':'');counts.set(k,(counts.get(k)||0)+1);timer||=setTimeout(flush,60000)
 }
 // One message a minute at most, and when the page is left. A failure is silent: these figures never disturb the player.
 async function flush(){
  clearTimeout(timer);timer=0;if(!counts.size)return
  const items=[...counts].map(([k,n])=>[k.split('|')[0],k.endsWith('|phone'),Math.min(n,1000)]);counts.clear()
  try{await fetch('/api/ema?action=used',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({items})})}catch{}
 }
 for(const type of 'click change submit'.split(' '))document.addEventListener(type,e=>{for(const [on,where,name] of actions)if(on===type&&e.target.closest?.(where))return add(name)},true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
 return {add,flush,
  // A screen counts once each time it opens. A reload does not open it again.
  screen(name){if(profile&&sessionStorage.used!==name){sessionStorage.used=name;add(name)}},
  clear(){counts.clear();clearTimeout(timer);timer=0;delete sessionStorage.used}}
})()
