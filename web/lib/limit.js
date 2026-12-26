// First barrier, per function instance. It protects quotas and CCP, not against a distributed attack.
const hits=new Map(),minute=60000
export const limits={default:150,start:20,finish:20,confirm:20,delete:5,restore:60,names:60,'feedback-write':10,'feedback-delete':20,'feedback-name':10}
export function allow(ip,action,now=Date.now()){
 if(hits.size>5000)for(const [k,v] of hits)if(v.until<now)hits.delete(k)
 const key=Object.hasOwn(limits,action)?action:'default',k=ip+' '+key
 let h=hits.get(k)
 if(!h||h.until<now)hits.set(k,h={n:0,until:now+minute})
 return ++h.n<=limits[key]
}
