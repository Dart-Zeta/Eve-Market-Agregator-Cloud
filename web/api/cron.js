import {createHash,timingSafeEqual} from 'node:crypto'
import {ready,cronSecret} from '../lib/config.js'
import {daily} from '../lib/app.js'
const digest=x=>createHash('sha256').update(x).digest()
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 // Disabled until CRON_SECRET exists. Vercel sends it in this header.
 if(!ready||cronSecret.length<16||!timingSafeEqual(digest(req.headers.authorization||''),digest('Bearer '+cronSecret)))return res.status(404).end()
 try{const done=await daily();console.log('EMA daily',JSON.stringify(done));res.json(done)}
 catch(e){console.warn('EMA daily',e.reason||'failed');res.status(500).json({error:e.reason||'failed'})}
}
