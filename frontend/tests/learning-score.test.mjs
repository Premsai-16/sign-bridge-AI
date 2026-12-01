import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const source = stripTypeScriptTypes(readFileSync(new URL('../src/lib/learning-score.ts', import.meta.url), 'utf8'))
const { learningTarget, learningScore } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
test('conversational targets resolve trained labels without partial-word matches', () => {
 assert.equal(learningTarget('I Love You', ['love']), 'love')
 assert.equal(learningTarget('Help / Emergency', ['help']), 'help')
 assert.equal(learningTarget('Thank You', ['you']), undefined)
 assert.equal(learningTarget('Water', ['food']), undefined)
})
test('scores only the selected trained phrase and rejects invalid confidence', () => {
 assert.equal(learningScore('hello', {label:'hello',confidence:.86}),86)
 assert.equal(learningScore('hello', {label:'love',confidence:.99}),0)
 assert.equal(learningScore(undefined, {label:'love',confidence:1}),0)
 assert.equal(learningScore('hello', {label:'hello',confidence:NaN}),0)
 assert.equal(learningScore('hello', null),0)
})
