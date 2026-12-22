// Merge rules shared by both storage engines.
// c.rows: open, closed and trades. c.fees: market fees and taxes. c.stock: [type, location, quantity].
export const visible=r=>r.mode!=='closed'||r.left<r.total
export function mergeMeta(c,snap){
 // A slower request never replaces a more recent reading of the same route.
 const newer=route=>(c.esi?.[route]?.at||0)<=snap.started
 const accepted=new Set(Object.keys(snap.routes).filter(newer))
 c.esi={...c.esi}
 for(const r of accepted)c.esi[r]=snap.routes[r]
 if(snap.pause)c.esi.pause=snap.pause
 if(accepted.has('wallet')&&snap.balance!==undefined)c.balance=snap.balance
 c.counts={assets:null,buy:null,sell:null,...c.counts}
 if(accepted.has('assets')&&snap.stock)c.counts.assets=snap.assets
 if(accepted.has('orders')&&snap.open)Object.assign(c.counts,{buy:snap.open.filter(r=>r.buy).length,sell:snap.open.filter(r=>!r.buy).length})
 c.failures=snap.failures
 c.status=snap.failures.length?'partial':''
 if(!snap.failures.length)c.synced=Math.floor(Date.now()/1000)
 return accepted
}
export function mergeRows(c,snap,accepted){
 const replaceOpen=accepted.has('orders')&&snap.open
 const rows=new Map((c.rows||[]).filter(r=>!replaceOpen||r.mode!=='open').map(r=>[r.mode+r.ref,r]))
 for(const r of [...(replaceOpen?snap.open:[]),...(snap.closed||[]),...(snap.trades||[])])rows.set(r.mode+r.ref,{...r,character:c.id})
 c.rows=[...rows.values()]
 if(snap.fees?.length){
  const fees=new Map((c.fees||[]).map(f=>[f.ref,f]))
  for(const f of snap.fees)fees.set(f.ref,f)
  c.fees=[...fees.values()]
 }
 if(accepted.has('assets')&&snap.stock)c.stock=snap.stock
}
