import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const source=stripTypeScriptTypes(fs.readFileSync(new URL('../src/lib/cloud-saves.ts',import.meta.url),'utf8').replace("import { supabase } from './supabase'",'const supabase=globalThis.testCloud'))
let serial=0
async function setup(row=null,error=null){
 const calls=[]
 globalThis.testCloud={
  auth:{getSession:async()=>({data:{session:{user:{id:'one'}}}})},
  from(table){calls.push(['table',table]);return {select(columns){calls.push(['select',columns]);return {eq(key,value){calls.push(['filter',key,value]);return {maybeSingle:async()=>({data:row,error})}}}}}},
  async rpc(name,body){calls.push(['rpc',name,body]);return {error}}
 }
 const module=await import('data:text/javascript;base64,'+Buffer.from(source+'\n//'+serial++).toString('base64'))
 return {...module,calls}
}
test('cloud preferences require the same verified account identity',async()=>{
 const {cloudSavesFor,calls}=await setup()
 await assert.rejects(cloudSavesFor('supabase:other'),/sign in again/)
 assert.deepEqual(calls,[])
})
test('saved cloud values are scoped to the signed-in user and patch supports removals',async()=>{
 const {cloudSavesFor,calls}=await setup({values:{'signbridge-name':'Sai'}})
 const store=await cloudSavesFor('supabase:one')
 assert.deepEqual(await store.load(),{'signbridge-name':'Sai'})
 await store.patch({'signbridge-favorite':null})
 assert.ok(calls.some(c=>c[0]==='filter'&&c[1]==='user_id'&&c[2]==='one'))
 assert.deepEqual(calls.at(-1),['rpc','signbridge_patch_saves',{changes:{'signbridge-favorite':null}}])
})
test('missing cloud row permits migration but read and write failures remain errors',async()=>{
 let setupResult=await setup()
 assert.equal(await (await setupResult.cloudSavesFor('supabase:one')).load(),null)
 setupResult=await setup(null,{message:'offline'})
 const store=await setupResult.cloudSavesFor('supabase:one')
 await assert.rejects(store.load(),/not been replaced/)
 await assert.rejects(store.patch({'signbridge-name':'Sai'}),/could not be saved/)
})
