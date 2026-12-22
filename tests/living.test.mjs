import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clock,quiet,picks,stamp} from '../moments/living.js'

test('Pacific midnight changes the prompt and the four clock scenes survive DST',()=>{
 const at=h=>clock(new Date('2026-12-21T'+h+':00:00Z'))
 assert.equal(at('07').tag,'#MAXI20261220')
 assert.equal(at('08').tag,'#MAXI20261221')
 assert.equal(at('08').label,'Monday goals')
 assert.equal(at('08').zone,'night')
 assert.equal(at('16').zone,'morning')
 assert.equal(at('22').zone,'day')
 assert.equal(clock(new Date('2026-07-21T01:00:00Z')).zone,'sunset')
 assert.equal(clock(new Date('2026-07-21T07:00:00Z')).tag,'#MAXI20260721')
 assert.equal(new Set(Array.from({length:28},(_,i)=>clock(new Date(Date.UTC(2026,11,1+i,12))).question)).size,28)
})
test('Social alerts honor overnight and daytime quiet hours on the device',()=>{
 const prefs={quietHours:true,quietStart:'22:00',quietEnd:'08:00'}
 const at=h=>quiet(prefs,new Date(2026,11,21,h))
 assert.equal(at(22),true);assert.equal(at(1),true);assert.equal(at(8),false)
 Object.assign(prefs,{quietStart:'10:00',quietEnd:'11:00'})
 assert.equal(at(10),true);assert.equal(at(11),false)
 prefs.quietHours=false
 assert.equal(at(10),false)
})
test('Spotlights do not invent engagement, duplicate people, include self or highlight stale posts',()=>{
 const now=Date.parse('2026-12-21T20:00:00Z')
 const p={author:'A',employeeId:1,id:1,createdAt:'2026-12-21 04:00:00',likeCount:2}
 assert.equal(stamp(p.createdAt),Date.parse('2026-12-21T04:00:00Z'))
 assert.deepEqual(picks([{...p,mine:true},{...p,createdAt:now-3*86400000},{...p,likeCount:0}],now),[])
 const list=picks([p,{...p,id:2,body:'Building'},{...p,id:3,employeeId:2,likeCount:0,newcomer:1}],now)
 assert.deepEqual(list.map(x=>x.label),['Yesterday’s highlight','Fresh face'])
})
import {socialCounts} from '../moments/living.js'
test('Alert groups are opt-in, omit read items and respect muted preferences',()=>{
 const items=['floor_reply','mention','stream_live','gather','unknown'].map(type=>({type}))
 items.push({type:'mention',readAt:'2026-01-01'})
 assert.deepEqual(socialCounts(items,{},[]),{})
 assert.deepEqual(socialCounts(items,{},['conversation','live']),{conversation:2,live:1})
 assert.deepEqual(socialCounts(items,{messages:false,voice:false},['conversation','live','people']),{})
})
