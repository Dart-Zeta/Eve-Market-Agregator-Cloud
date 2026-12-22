import {createRemoteJWKSet,jwtVerify} from 'jose'
import {client} from './config.js'
import {requireOk,fail} from './util.js'
export const login='https://login.eveonline.com'
export const scopes=['esi-assets.read_assets.v1','esi-markets.read_character_orders.v1','esi-wallet.read_character_wallet.v1']
let jwks=createRemoteJWKSet(new URL(login+'/oauth/jwks'))
export function useKeys(k){jwks=k}
export async function exchange(params){
 let res,data
 try{
  res=await fetch(login+'/v2/oauth/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),body:new URLSearchParams({client_id:client,...params})})
  data=await res.json()
 }catch{throw fail('network')}
 if(!res.ok)throw fail(['invalid_client','invalid_grant','invalid_scope','invalid_request'].includes(data.error)?data.error:'network')
 let p
 try{p=(await jwtVerify(data.access_token,jwks,{issuer:[login,login+'/','login.eveonline.com'],audience:client,algorithms:['RS256'],clockTolerance:5,requiredClaims:['sub','owner','name','exp','scp']})).payload}
 catch(e){throw fail(/JWKS|fetch|timeout/i.test(e.code+e.message)?'keys':'signature')}
 requireOk(Array.isArray(p.aud)&&p.aud.includes('EVE Online')&&/^CHARACTER:EVE:[1-9]\d+$/.test(p.sub)&&typeof p.owner==='string'&&p.owner.length&&typeof p.name==='string')
 if(!scopes.every(x=>(Array.isArray(p.scp)?p.scp:String(p.scp).split(' ')).includes(x)))throw fail('scope')
 const refresh=data.refresh_token||params.refresh_token
 requireOk(refresh)
 return {name:p.name,cid:Number(p.sub.split(':')[2]),owner:p.owner,refresh,access:data.access_token}
}
// Best effort: the local copy is deleted whatever CCP answers.
export async function revoke(refresh){
 if(!refresh)return
 try{await fetch(login+'/v2/oauth/revoke',{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),body:new URLSearchParams({client_id:client,token_type_hint:'refresh_token',token:refresh})})}catch{}
}
