import {origin,ready} from '../lib/config.js'
import {requireOk} from '../lib/util.js'
import {dispatch} from '../lib/app.js'
import {store} from '../lib/store.js'
import {allow} from '../lib/limit.js'
const cookie='__Host-ema'
const setCookie=(value,age)=>`${cookie}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const action=String(req.query.action||'')
 try{
  requireOk(ready,503)
  requireOk(req.method==='POST'&&req.headers.origin===origin&&req.headers.host===new URL(origin).host,403)
  requireOk(req.headers['content-type']?.startsWith('application/json')&&req.body&&typeof req.body==='object'&&JSON.stringify(req.body).length<({restore:1000000,'feedback-write':60000}[action]||10000))
  const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'').split(',')[0]
  if(!allow(ip,action)){res.setHeader('Retry-After','60');return res.status(429).json({error:'busy'})}
  const token=(req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)||''
  if(!token&&action==='profile')return res.json({})
  const {token:fresh,end,...out}=await dispatch(action,req.body,token)
  if(fresh)res.setHeader('Set-Cookie',setCookie(fresh,28800))
  if(end)res.setHeader('Set-Cookie',setCookie('',0))
  if(out.error){console.warn('EMA',out.error);await store.event(out.error)}
  res.json(out)
 }catch(e){
  if(e.reason){console.warn('EMA',e.reason);if(!e.quiet)await store.event(e.reason);return res.json({error:e.reason})}
  const status=[400,403,409,503].includes(e.status)?e.status:502
  if(e.session)res.setHeader('Set-Cookie',setCookie('',0))
  console.warn('EMA request status',status)
  res.status(status).json({error:'network'})
 }
}
