// Configuration only. Never log these values.
const hex=x=>/^[0-9a-f]{64}$/i.test(x||'')?Buffer.from(x,'hex'):null
export const origin=process.env.EMA_ORIGIN||'https://eve-market-aggregator-cloud.vercel.app'
export const client=process.env.EMA_CLIENT_ID
const first=hex(process.env.EMA_DATA_KEY),second=hex((process.env.EMA_DATA_KEY_V2||'').trim())
// The first key writes. Every key can read, so keys can be replaced without losing data.
export const keys=[second,first].filter(Boolean)
export const keyState={v1:!!first,v2:second?'active':process.env.EMA_DATA_KEY_V2?'invalid':'absent'}
// Always verify the database certificate, also after the next major version of pg.
export const database=(process.env.DATABASE_URL||process.env.POSTGRES_URL||'').replace(/([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|$)/,'$1verify-full')
export const admins=new Set((process.env.EMA_ADMIN_CHARACTERS||'').split(/[\s,;]+/).filter(x=>/^\d{2,}$/.test(x)).map(Number))
export const cronSecret=process.env.CRON_SECRET||''
export const ready=!!client&&keys.length>0&&!!process.env.BLOB_READ_WRITE_TOKEN
// Number of the latest release in web/news.js: a new player has nothing to catch up on.
export const release=43
// Screens and functions whose use is counted: the same names as in web/functions.js, which holds their texts.
export const functions=['summary','open','tips','all','analysis','ranking','stock','containers','review','valuation','map','balance','treasury','centres','gains','forecast','accounts','about','news','feedback','import','who','period','filter','find','behind','sort','split','rankpick','stockfilter','shelffilter','shelfview','mapfilter','place','reviewpick','gaindetail','worth','curve','fees','copy','takeprice','zoom','finance','hubs','market','combined','advice','how','info','newsbox','menu','post','lang','zone','add','switch','move','export','restore','sheet','vote']
