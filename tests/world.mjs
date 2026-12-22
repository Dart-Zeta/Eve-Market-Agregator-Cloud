// Fake CCP services: signed sign-in tokens and market data. No network.
import {generateKeyPair,SignJWT} from 'jose'
import {useKeys} from '../web/lib/sso.js'
const pair=await generateKeyPair('RS256'),other=await generateKeyPair('RS256')
useKeys(async()=>pair.publicKey)
export const pilots={a:[90000001,'Ana'],b:[90000002,'Bo'],c:[90000003,'Cy'],d:[90000004,'Di']}
export const world={calls:[],revoked:new Set(),owner:{},routes:{},rotate:false,claims:{},wrongKey:false,down:null,n:0,revocations:[]}
export function resetWorld(){Object.assign(world,{calls:[],revoked:new Set(),owner:{},routes:{},rotate:false,claims:{},wrongKey:false,down:null,revocations:[]})}
async function tokenFor(p){
 const [cid,name]=pilots[p]
 const claims={name,owner:world.owner[p]||'owner-'+p,scp:['esi-assets.read_assets.v1','esi-markets.read_character_orders.v1','esi-wallet.read_character_wallet.v1'],iss:'https://login.eveonline.com',aud:['sample-client','EVE Online'],sub:'CHARACTER:EVE:'+cid,exp:Math.floor(Date.now()/1000)+1200,...world.claims}
 for(const k of Object.keys(claims))if(claims[k]===null)delete claims[k]
 return new SignJWT(claims).setProtectedHeader({alg:'RS256',kid:'k'}).sign(world.wrongKey?other.privateKey:pair.privateKey)
}
export const reply=(data,{status=200,expires=0,...headers}={})=>new Response(status===304?null:JSON.stringify(data),{status,headers:{...(expires?{expires:new Date(Date.now()+expires*1000).toUTCString()}:{}),...headers}})
globalThis.fetch=async(url,options={})=>{
 url=String(url)
 if(url.endsWith('/oauth/revoke')){world.revocations.push(options.body.get('token'));return reply({})}
 if(url.endsWith('/oauth/token')){
  const b=options.body,p=b.get('grant_type')==='authorization_code'?b.get('code'):b.get('refresh_token').split('.')[0]
  world.verifier=b.get('code_verifier')
  if(world.revoked.has(p))return reply({error:'invalid_grant'},{status:400})
  return reply({access_token:await tokenFor(p),refresh_token:world.rotate||b.get('code')?p+'.secret'+world.n++:b.get('refresh_token')})
 }
 const u=new URL(url),route=u.pathname.replace(/^\/characters\/\d+\//,'').replace(/^\//,''),cid=Number(u.pathname.split('/')[2])
 world.calls.push({route,cid,etag:options.headers?.['If-None-Match'],page:u.searchParams.get('page')})
 const special=world.routes[route]
 if(special){const r=await special({cid,options,url:u,n:world.calls.filter(c=>c.route===route).length});if(r)return r}
 return reply(route==='wallet'?1000:[])
}
