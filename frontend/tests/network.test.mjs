import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const source=stripTypeScriptTypes(fs.readFileSync(new URL('../src/lib/network.ts',import.meta.url),'utf8'))
const {fetchWithTimeout}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
test('request deadline works without AbortSignal.timeout',async()=>{
 const originalFetch=globalThis.fetch,originalTimeout=AbortSignal.timeout
 AbortSignal.timeout=undefined
 globalThis.fetch=(_,init)=>new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(new Error('aborted'))))
 try {await assert.rejects(fetchWithTimeout('/test',{},5),/aborted/)} finally {globalThis.fetch=originalFetch;AbortSignal.timeout=originalTimeout}
})
test('caller cancellation is forwarded to the request',async()=>{
 const original=globalThis.fetch, controller=new AbortController()
 globalThis.fetch=(_,init)=>new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(new Error('cancelled'))))
 try {const request=fetchWithTimeout('/test',{signal:controller.signal});controller.abort();await assert.rejects(request,/cancelled/)} finally {globalThis.fetch=original}
})
