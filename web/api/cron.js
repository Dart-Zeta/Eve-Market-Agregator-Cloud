import {scheduled} from '../lib/scheduled.js'
import {daily} from '../lib/app.js'
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 if(!scheduled(req))return res.status(404).end()
 try{const done=await daily();console.log('EMA daily',JSON.stringify(done));res.json(done)}
 catch(e){console.warn('EMA daily',e.reason||'failed');res.status(500).json({error:e.reason||'failed'})}
}
