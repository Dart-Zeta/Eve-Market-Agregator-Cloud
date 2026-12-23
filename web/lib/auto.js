// Automatic import: settings, last run and next date. Vercel calls once a day, between 04:00 and 05:00 UTC.
import {store} from './store.js'
export const maxDays=28 // CCP keeps the wallet journal for 30 days
// Results worth another try the next day, without waiting for the whole interval.
export const again=['failed','partial','left']
const dayOf=t=>Math.floor(t/86400000)
// The first storage has no settings: one run a day, as before.
export async function readAuto(){
 if(!store.setting)return {on:true,days:1,run:null}
 // A value that cannot be decrypted: no automatic import until an administrator saves the setting again.
 const read=(name,lost)=>store.setting(name).catch(e=>{if(e.status===403)return lost;throw e})
 return {on:true,days:1,...await read('auto',{on:false}),run:await read('run',null)}
}
export const saveAuto=v=>store.saveSetting('auto',v)
export async function plan(){
 const {on,days,run}=await readAuto(),now=Date.now(),today=dayOf(now)
 if(!run)return {on,days,run,due:on,retry:false,cycle:today,next:on?(today+(new Date(now).getUTCHours()<5?0:1))*86400000:null}
 const full=today-run.cycle>=days,busy=!run.finished&&now-run.started<600000
 const interrupted=!run.finished,retry=!full&&!interrupted&&!!run.pending
 const wanted=run.pending||interrupted?Math.min(dayOf(run.started)+1,run.cycle+days):run.cycle+days
 return {on,days,run,due:on&&!busy&&(full||interrupted||retry),retry,cycle:full?today:run.cycle,
  next:on?Math.max(wanted,today+(new Date(now).getUTCHours()<5&&dayOf(run.started)<today?0:1))*86400000:null}
}
// For the administration page: no player reference.
export async function shown(){
 const {on,days,run,next}=await plan()
 return {on,days,next,run:run&&{started:run.started,finished:run.finished}}
}
