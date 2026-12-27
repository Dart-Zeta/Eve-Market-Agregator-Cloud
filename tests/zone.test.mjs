// Pure browser code read without a page: calendar of the time zones and list of changes.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {release,functions as counted} from '../web/lib/config.js'
const source=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8')
const calendarOf=new Function('localeOf','lang',source('zone.js')+';return calendarOf')(()=>'fr-FR','fr')
const H=3600000,iso=x=>new Date(x).toISOString().slice(0,16),at=s=>Date.parse(s+'Z')
test('time zones: days of 23 and 25 hours, weeks, months and years',()=>{
 const paris=calendarOf('Europe/Paris'),length=x=>{const from=paris.floor('day',at(x));return (paris.after('day',from)-from)/H}
 assert.equal(length('2026-03-29T12:00'),23);assert.equal(length('2026-10-25T12:00'),25);assert.equal(length('2026-12-25T12:00'),24)
 // 23:30 UTC is already the next day, week, month or year in Paris.
 assert.equal(iso(paris.floor('day',at('2026-12-24T23:30'))),'2026-12-24T23:00');assert.equal(iso(paris.floor('month',at('2026-07-31T22:30'))),'2026-07-31T22:00')
 assert.equal(iso(paris.floor('week',at('2026-12-20T23:30'))),'2026-12-20T23:00');assert.equal(iso(paris.floor('year',at('2026-12-31T23:30'))),'2026-12-31T23:00')
 assert.equal(iso(paris.after('week',at('2026-10-20T12:00'))),'2026-10-25T23:00');assert.equal(iso(paris.after('month',at('2026-03-10T12:00'))),'2026-03-31T22:00')
 assert.equal(paris.time(at('2026-07-01T10:05'),false),'12:05');assert.equal(paris.date(at('2026-12-24T23:30')),'25/12/2026');assert.equal(paris.label,'Paris')
})
test('time zones: every day starts at midnight and follows the one before',()=>{
 for(const id of ['UTC','Europe/Paris','America/Los_Angeles','Asia/Kathmandu','Pacific/Tongatapu','Australia/Lord_Howe','America/Sao_Paulo']){
  const z=calendarOf(id);let x=z.floor('day',at('2026-01-01T12:00'))
  for(let n=0;n<370;n++){
   const next=z.after('day',x);assert.equal(z.time(x,true),'00:00:00',id+iso(x));assert(next-x>=23*H&&next-x<=25*H)
   assert.equal(z.floor('day',next-1),x);assert.equal(z.floor('day',next),next);x=next
  }
 }
 const eve=calendarOf('UTC');assert.equal(iso(eve.floor('day',at('2026-12-24T23:30'))),'2026-12-24T00:00');assert.equal(eve.label,'EVE Time')
 // Beirut skips midnight on the first day of summer time: the day starts at one.
 const beirut=calendarOf('Asia/Beirut'),first=beirut.floor('day',at('2026-03-29T12:00'));assert.equal(beirut.time(first,false),'01:00');assert.equal(beirut.after('day',at('2026-03-28T12:00')),first)
})
test('list of changes: same number as the server, latest first, translated',()=>{
 const releases=new Function('document',source('news.js')+';return releases')({addEventListener(){}})
 assert.equal(releases[0].id,release);assert(releases.every((r,n)=>[...(r.list||[]),...(r.look||[])].length&&Object.keys(r).every(k=>['id','at','list','look'].includes(k))&&Date.parse(r.at)&&(!n||r.id<releases[n-1].id&&Date.parse(r.at)<Date.parse(releases[n-1].at))))
 const keys=new Set(source('../web.tsv').split('\n').concat(source('../web-more.tsv').split('\n')).map(l=>l.split('|')[0]))
 for(const r of releases)for(const text of [...(r.list||[]),...(r.look||[]),'Fonctions','Interface et ergonomie'])assert(keys.has(text),text)
})
test('use of the functions: same names on the page and the server, every screen included',()=>{
 const {functions,functionScreens}=new Function(source('functions.js')+';return {functions,functionScreens}')(),names=Object.keys(functions)
 assert.deepEqual(names,counted)
 const screens=[...source('app.js').match(/const screens=\{(.*)\}/)[1].matchAll(/(\w+):\[/g)].map(m=>m[1]).filter(x=>x!=='more')
 assert.deepEqual(names.slice(0,functionScreens),screens)
 const actions=new Set([...source('uses.js').matchAll(/\['(?:click|change|submit)','[^']+','(\w+)'\]/g)].map(m=>m[1]).concat('zoom','curve'))
 assert.deepEqual([...actions].sort(),names.slice(functionScreens).sort())
})
