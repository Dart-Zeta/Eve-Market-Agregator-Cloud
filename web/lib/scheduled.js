import {createHash,timingSafeEqual} from 'node:crypto'
import {ready,cronSecret} from './config.js'
const digest=x=>createHash('sha256').update(x).digest()
// Vercel sends CRON_SECRET in this header. Scheduled routes stay closed until it exists.
export const scheduled=req=>ready&&cronSecret.length>=16&&timingSafeEqual(digest(req.headers.authorization||''),digest('Bearer '+cronSecret))
