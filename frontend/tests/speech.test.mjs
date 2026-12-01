import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { stripTypeScriptTypes } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'signbridge-speech-'))
for(const name of ['languages','auto-translate','speech']) fs.writeFileSync(path.join(directory,`${name}.mjs`),stripTypeScriptTypes(fs.readFileSync(new URL(`../src/lib/${name}.ts`,import.meta.url),'utf8').replace("import { accountStorage } from './account'", "const accountStorage = globalThis.localStorage").replace("'./languages'","'./languages.mjs'").replace("'./auto-translate'","'./auto-translate.mjs'")))
const values=new Map(); const players=[]; const utterances=[]
globalThis.localStorage={getItem:key=>values.get(key)??null}
globalThis.window=new EventTarget()
window.setTimeout=setTimeout
window.speechSynthesis={getVoices:()=>[{lang:'ta_IN',voiceURI:'Vani'}],cancel(){},resume(){},speak(value){utterances.push(value);value.onstart?.()}}
globalThis.Audio=class { constructor(src){this.src=src;players.push(this)} async play(){this.onplaying?.()} pause(){this.paused=true} }
globalThis.SpeechSynthesisUtterance=class {constructor(text){this.text=text}}
const speech=await import(`file://${directory}/speech.mjs`)
const languages=await import(`file://${directory}/languages.mjs`)
beforeEach(()=>{speech.stopSpeech();values.clear();players.length=0;utterances.length=0;languages.setSharedTranslations({})})
after(()=>fs.rmSync(directory,{recursive:true,force:true}))
test('Tamil hello uses shipped audio without requiring browser voices',()=>{
 values.set('signbridge-output-language','ta-IN');assert.equal(speech.speakText('Hello!'),true)
 assert.equal(players[0].src,'/audio/ta-IN/hello.wav');assert.equal(speech.getLastSpeech().text,'வணக்கம்')
})
test('already translated Tamil is not translated a second time',()=>{
 values.set('signbridge-output-language','ta-IN');assert.equal(speech.speakText('வணக்கம்'),true);assert.equal(players.length,1)
})
test('romanized owner override does not replace native built-in greeting',()=>{
 languages.setSharedTranslations({hello:{'ta-IN':'VANGA VANAKAM'}})
 assert.equal(languages.translatePhrase('hello','ta-IN').text,'வணக்கம்')
})
test('queued recordings play sequentially and stop clears the queue',()=>{
 values.set('signbridge-output-language','kn-IN');speech.speakText('hello');speech.speakText('water','en-IN',1,{queue:true});assert.equal(players.length,1)
 players[0].onended();assert.equal(players.length,2);assert.equal(players[1].src,'/audio/kn-IN/water.wav')
 speech.speakText('yes','en-IN',1,{queue:true});const lateEnd=players[1].onended;speech.stopSpeech();assert.equal(players[1].onended,null);lateEnd();assert.equal(players.length,2)
})
test('all shipped recordings exist',()=>{
 for(const language of languages.OUTPUT_LANGUAGES)for(const key of languages.PHRASE_KEYS){const file=new URL(`../public/audio/${language.code}/${key.replaceAll(' ','-')}.wav`,import.meta.url);assert.ok(fs.statSync(file).size>1000)}
})
test('custom Tamil selects underscore-form device locale',async()=>{
 speech.speakText('ஒரு புதிய செய்தி','ta-IN',1,{translate:false});await new Promise(resolve=>setImmediate(resolve));assert.equal(utterances[0].voice.voiceURI,'Vani');assert.equal(utterances[0].lang,'ta-IN')
})
test('automatic translation deduplicates requests and caches repeat words', async()=>{
 const {translateAutomatically}=await import(`file://${directory}/auto-translate.mjs`)
 let calls=0
 const originalFetch=globalThis.fetch
 globalThis.fetch=async()=>{calls++;return {ok:true,json:async()=>({text:'ಪ್ರೀತಿ'})}}
 try {
  const translated=await Promise.all([translateAutomatically('a fresh phrase','kn-IN'),translateAutomatically('a fresh phrase','kn-IN')])
  assert.deepEqual(translated,['ಪ್ರೀತಿ','ಪ್ರೀತಿ']);assert.equal(calls,1)
  assert.equal(await translateAutomatically('a fresh phrase','kn-IN'),'ಪ್ರೀತಿ');assert.equal(calls,1)
 } finally {globalThis.fetch=originalFetch}
})
test('stopping during translation prevents delayed speech', async()=>{
 values.set('signbridge-output-language','ta-IN')
 const originalFetch=globalThis.fetch
 let release
 globalThis.fetch=()=>new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>({text:'புதிய சொல்'})})})
 try {
  speech.speakText('a new unseen word');speech.stopSpeech();release()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(utterances.length,0);assert.equal(players.length,0)
 } finally {globalThis.fetch=originalFetch}
})
test('disabling online translation prevents network disclosure', async()=>{
 values.set('signbridge-auto-translate','false')
 const {translateAutomatically}=await import(`file://${directory}/auto-translate.mjs`)
 await assert.rejects(()=>translateAutomatically('private unseen phrase','hi-IN'),/off/)
})
test('personalized Tamil greeting stays one native-language utterance',async()=>{
 const controller = new AbortController()
 speech.speakText('வணக்கம் Sai','ta-IN',1,{translate:false,signal:controller.signal})
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(utterances.length,1);assert.equal(utterances[0].text,'வணக்கம் Sai')
 assert.equal(utterances[0].lang,'ta-IN');assert.equal(utterances[0].voice.voiceURI,'Vani')
 controller.abort()
})
test('cancelled welcome cannot play after waiting for another recording',()=>{
 speech.speakText('hello','en-IN',1,{translate:false})
 const controller=new AbortController()
 speech.speakText('Hello Sai','en-IN',1,{translate:false,queue:true,signal:controller.signal})
 controller.abort();players[0].onended()
 assert.equal(utterances.length,0)
})
test('new native-language text is not sent for English-to-target translation again',async()=>{
 values.set('signbridge-output-language','ta-IN')
 const originalFetch=globalThis.fetch
 let calls=0
 globalThis.fetch=async()=>{calls++;throw new Error('Should not translate native text')}
 try {
  speech.speakText('நான் இன்று வருகிறேன்','ta-IN')
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(calls,0)
  assert.equal(utterances[0].text,'நான் இன்று வருகிறேன்')
 } finally {globalThis.fetch=originalFetch}
})

test('camera gesture unlocks one reusable player for successive recognized phrases',async()=>{
 speech.enableSpeechPlayback()
 const player=players[0]
 assert.equal(player.src,'/audio/silence.wav')
 await new Promise(resolve=>setImmediate(resolve))
 speech.speakText('hello','en-IN',1,{translate:false})
 assert.equal(players.length,1)
 assert.equal(player.src,'/audio/en-IN/hello.wav')
 player.onended()
 speech.speakText('water','en-IN',1,{translate:false})
 assert.equal(players.length,1)
 assert.equal(player.src,'/audio/en-IN/water.wav')
 assert.equal(player.volume,1)
})

test('common greetings translate in all four languages without provider requests',async()=>{
 const {translateAutomatically}=await import(`file://${directory}/auto-translate.mjs`)
 const original=globalThis.fetch
 globalThis.fetch=async()=>{throw new Error('Provider should not be called')}
 try {
  for(const [lang,expected] of [['kn-IN','ಶುಭೋದಯ'],['ta-IN','காலை வணக்கம்'],['te-IN','శుభోదయం'],['hi-IN','सुप्रभात']]) {
   assert.equal(await translateAutomatically('Good morning',lang),expected)
   for(const word of ['good','peace','please','good evening','good night']) assert.notEqual(await translateAutomatically(word,lang),word)
  }
 } finally {globalThis.fetch=original}
})

test('stalled recording times out and releases the next speech job',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const original=Audio.prototype.play
 let attempts=0,error='',stalledPlayer,lateStart
 Audio.prototype.play=function(){if(++attempts===1){stalledPlayer=this;lateStart=this.onplaying;return new Promise(()=>{})};this.onplaying?.();return Promise.resolve()}
 try {
  speech.speakText('hello','en-IN',1,{translate:false,onError:message=>{error=message}})
  speech.speakText('yes','en-IN',1,{translate:false,queue:true})
  t.mock.timers.tick(12001)
  assert.match(error,/too long/)
  assert.equal(attempts,2)
  assert.equal(speech.getLastSpeech().text,'yes')
  assert.equal(stalledPlayer.paused,true)
  lateStart()
  assert.equal(speech.getLastSpeech().text,'yes')
 } finally {Audio.prototype.play=original;speech.stopSpeech();t.mock.timers.reset()}
})
