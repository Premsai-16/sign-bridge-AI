import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const source=stripTypeScriptTypes(fs.readFileSync(new URL('../src/lib/hand-tracker-loader.ts',import.meta.url),'utf8').replace("import('@mediapipe/tasks-vision')",'Promise.resolve(globalThis.mockVision)'))
let serial=0
async function setup(failCdn=false){
 const downloads=[],creations=[];let closed=0
 globalThis.mockVision={FilesetResolver:{forVisionTasks:async base=>({wasmBinaryPath:base+'/binary.wasm',wasmLoaderPath:base+'/loader.js'})},HandLandmarker:{createFromOptions:async(files,options)=>{creations.push({files,options});return {close(){closed++}}}}}
 globalThis.fetch=async url=>{downloads.push(url);if(failCdn&&url.startsWith('https:'))throw new Error('CDN blocked');return new Response(new Uint8Array([1,2,3]))}
 const module=await import('data:text/javascript;base64,'+Buffer.from(source+'\n//'+serial++).toString('base64'))
 return {...module,downloads,creations,closed:()=>closed}
}
test('model and WASM warm in parallel and repeated initialization reuses downloaded assets',async()=>{
 const original=globalThis.fetch
 try {
  const env=await setup();await Promise.all([env.warmHandTrackingAssets(),env.warmHandTrackingAssets()])
  assert.equal(env.downloads.length,2)
  await env.createHandTracker();await env.createHandTracker()
  assert.equal(env.downloads.length,2)
  assert.equal(env.creations[0].options.baseOptions.modelAssetBuffer.length,3)
 } finally {globalThis.fetch=original}
})
test('blocked CDN falls back to local model and engine',async()=>{
 const original=globalThis.fetch
 try {
  const env=await setup(true);await env.createHandTracker()
  assert.ok(env.downloads.includes('/models/hand_landmarker.task?v=1'))
  assert.equal(env.creations[0].files.wasmBinaryPath,'/mediapipe/wasm/binary.wasm')
 } finally {globalThis.fetch=original}
})
test('StrictMode and quick route returns share one engine; idle engine eventually closes',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const original=globalThis.fetch
 try {
  const env=await setup(),first=env.acquireHandTracker();first.release()
  const second=env.acquireHandTracker();await second.ready
  assert.equal(env.creations.length,1);second.release()
  t.mock.timers.tick(5000)
  const returned=env.acquireHandTracker();await returned.ready
  assert.equal(env.creations.length,1);assert.equal(env.closed(),0)
  returned.release();t.mock.timers.tick(90000);await Promise.resolve()
  assert.equal(env.closed(),1)
 } finally {globalThis.fetch=original;t.mock.timers.reset()}
})
