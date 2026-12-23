import {scheduled} from '../lib/scheduled.js'
import {store} from '../lib/store.js'
// Every hour: the figures of the day only, never an import. Safe to run more than once.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 if(!scheduled(req))return res.status(404).end()
 try{await store.measure?.();console.log('EMA usage measured');res.json({done:!!store.measure})}
 catch(e){console.warn('EMA usage',e.reason||'failed');res.status(500).json({error:e.reason||'failed'})}
}
