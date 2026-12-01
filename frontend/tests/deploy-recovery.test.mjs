import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const source=stripTypeScriptTypes(fs.readFileSync(new URL('../src/lib/deploy-recovery.ts',import.meta.url),'utf8'))
const {recoverDeployment}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
test('stale chunk reloads once and repeated failures cannot cause a reload loop',()=>{
 let saved=null,reloads=0
 const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value}}
 const first=new Event('vite:preloadError',{cancelable:true})
 assert.equal(recoverDeployment(first,storage,()=>reloads++,false,true,100000),true)
 assert.equal(first.defaultPrevented,true)
 assert.equal(recoverDeployment(new Event('vite:preloadError'),storage,()=>reloads++,false,true,100010),false)
 assert.equal(reloads,1)
})
test('offline, unsaved edits and unavailable session storage keep the manual recovery screen',()=>{
 const storage={getItem:()=>null,setItem(){}}
 const reload=()=>{throw new Error('Must not reload')}
 assert.equal(recoverDeployment(new Event('error'),storage,reload,true,true),false)
 assert.equal(recoverDeployment(new Event('error'),storage,reload,false,false),false)
 assert.equal(recoverDeployment(new Event('error'),{getItem(){throw new Error('blocked')},setItem(){}},reload,false,true),false)
})
