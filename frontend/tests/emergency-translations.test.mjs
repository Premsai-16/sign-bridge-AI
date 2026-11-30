import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const source=stripTypeScriptTypes(fs.readFileSync(new URL('../src/lib/emergency-translations.ts',import.meta.url),'utf8'))
const {emergencyText,emergencyTranslations}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
test('all 24 emergency cards have local native-script translations',()=>{
 const scripts=[/[\u0C80-\u0CFF]/,/[\u0B80-\u0BFF]/,/[\u0C00-\u0C7F]/]
 for(const group of ['h','t','e','d'])for(let n=1;n<=6;n++){
  const values=emergencyTranslations[group+n]
  assert.equal(values.length,3)
  values.forEach((value,index)=>assert.match(value,scripts[index]))
 }
})
test('changing language selects the card text without an online call',()=>{
 const phrase={id:'e1',text:'Emergency',hindi:'आपातकाल'}
 assert.equal(emergencyText(phrase,'en-IN'),'Emergency')
 assert.equal(emergencyText(phrase,'hi-IN'),'आपातकाल')
 for(const lang of ['kn-IN','ta-IN','te-IN'])assert.notEqual(emergencyText(phrase,lang),phrase.text)
})
