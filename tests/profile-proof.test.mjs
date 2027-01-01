import test from 'node:test'
import assert from 'node:assert/strict'
import {starters} from '../profile-intro.js'

test('Ask about relevant work before generic shared interests',()=>{
 const match={needs:['editing'],offers:['sound design'],shared:['podcasts']}
 const prompts=starters({name:'Jay',match})
 assert.deepEqual(prompts.slice(0,3).map(p=>p.key),['need','offer','common'])
 assert.match(prompts[0].description,/editing/)
 assert.match(prompts[1].description,/sound design/)
 assert.ok(prompts.every(p=>p.description.endsWith('?')&&p.description.length<=350&&p.title.length<=80))
})

test('Skip duplicate topics, unsafe strings and absent match data',()=>{
 const match={needs:['x'.repeat(100),'<img>',null,'art'],offers:['art'],shared:['art']}
 assert.deepEqual(starters({match}).map(p=>p.key),['need','first','story','idea'])
 for(const value of [null,{}, {needs:'untrusted',offers:[{},'www.invalid','https://example.org']}]){
  assert.equal(starters({match:value})[0].key,'first')
 }
})

test('A podcast creator gets a show-specific conversation starter',()=>{
 assert.equal(starters({headline:'Podcast producer'})[0].key,'show')
})
