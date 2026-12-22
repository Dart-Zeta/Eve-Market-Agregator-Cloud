import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {seal} from '../web/lib/util.js'
test('backup check: right key, wrong key',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ema-')),script=new URL('../scripts/sauvegarde_cloud.mjs',import.meta.url).pathname
 try{
  writeFileSync(join(dir,'b.json'),JSON.stringify({format:'ema-backup-1',date:'x',files:[['v2/a',seal('v2/a',{x:1})]]}))
  writeFileSync(join(dir,'good.env'),'EMA_DATA_KEY_V2='+process.env.EMA_DATA_KEY+'\n');writeFileSync(join(dir,'bad.env'),'EMA_DATA_KEY_V2='+randomBytes(32).toString('hex')+'\n')
  const plain={...process.env,NODE_OPTIONS:''}
  assert.match(execFileSync('node',[script,join(dir,'b.json'),join(dir,'good.env')],{encoding:'utf8',env:plain}),/lisibles : 1/)
  assert.equal(spawnSync('node',[script,join(dir,'b.json'),join(dir,'bad.env')],{env:plain}).status,1)
 }finally{rmSync(dir,{recursive:true})}
})
