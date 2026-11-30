import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const source=stripTypeScriptTypes(fs.readFileSync(new URL('../src/lib/account.ts',import.meta.url),'utf8').replace("import { cloudSavesFor } from './cloud-saves'",'const cloudSavesFor=async()=>null').replace("import { supabase } from './supabase'",'const supabase=globalThis.testSupabase').replace("import { fetchWithTimeout } from './network'",'const fetchWithTimeout=(...args)=>fetch(...args)').replace('import.meta.env.VITE_API_URL',"''"))
let serial=0
async function setup(){
 const saved=new Map([['signbridge-account',JSON.stringify({username:'supabase:one',role:'user',access_token:'expired'})]])
 globalThis.sessionStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)}
 globalThis.window=new EventTarget()
 globalThis.testSupabase={auth:{getSession:async()=>({data:{session:{access_token:'verified-supabase-token'}}})}}
 return import('data:text/javascript;base64,'+Buffer.from(source+'\n//'+serial++).toString('base64'))
}
const reply=(status,data)=>({status,ok:status===200,json:async()=>data})
test('expired app sessions renew once for concurrent requests using verified identity',async()=>{
 const {accountRequest}=await setup();let exchanges=0
 const original=globalThis.fetch
 globalThis.fetch=async(url,init)=>{
  if(url.endsWith('/supabase')){exchanges++;await new Promise(r=>setTimeout(r,5));return reply(200,{username:'supabase:one',role:'user',access_token:'fresh'})}
  return init.headers.Authorization==='Bearer fresh'?reply(200,{ok:true}):reply(401,{detail:'expired'})
 }
 try {await Promise.all([accountRequest('/me'),accountRequest('/saves')]);assert.equal(exchanges,1)}finally{globalThis.fetch=original}
})
test('session renewal cannot silently switch the account identity',async()=>{
 const {accountRequest}=await setup();const original=globalThis.fetch
 globalThis.fetch=async url=>url.endsWith('/supabase')?reply(200,{username:'supabase:other',role:'user',access_token:'other'}):reply(401,{})
 try {await assert.rejects(accountRequest('/me'),/identity changed/);assert.equal(JSON.parse(sessionStorage.getItem('signbridge-account')).access_token,'expired')}finally{globalThis.fetch=original}
})
