// Replace the storage service only. Encryption, sign-in checks and database code stay real.
import {registerHooks,createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {randomBytes} from 'node:crypto'
process.env.EMA_CLIENT_ID='sample-client'
process.env.EMA_DATA_KEY||=randomBytes(32).toString('hex')
process.env.BLOB_READ_WRITE_TOKEN='sample'
process.env.EMA_ADMIN_CHARACTERS='90000001'
process.env.CRON_SECRET='sample-cron-secret-0123'
const web=createRequire(new URL('../web/package.json',import.meta.url))
registerHooks({resolve(name,context,next){
 if(name==='@vercel/blob')return {url:new URL('./blob.mjs',import.meta.url).href,shortCircuit:true}
 if(/^(jose|pg)$/.test(name)&&context.parentURL?.includes('/tests/'))return next(name,{...context,parentURL:pathToFileURL(web.resolve('./package.json')).href})
 return next(name,context)
}})
