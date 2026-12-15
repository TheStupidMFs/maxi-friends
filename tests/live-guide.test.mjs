import {test} from 'node:test'
import assert from 'node:assert/strict'
import {channelPlan,matchesChannel,showTime} from '../live/guide.js'

const now=Date.parse('2026-12-15T00:00:00Z')
const live={uid:'a',displayName:'IcyEuro',title:'$SOL and the weekly close',category:'Markets',isLive:true}
const other={uid:'b',isLive:true}
const later={uid:'c',displayName:'Fooly',isLive:false,nextShow:'2026-12-17T20:20:00Z'}
const first={...later,uid:'d',nextShow:'2026-12-15T14:20:00Z'}

test('Live keeps a current broadcast stable across changes in order and respects explicit channel links',()=>{
  const channels=[other,live,later]
  assert.equal(channelPlan(channels,null,'a',now).selected,live)
  assert.equal(channelPlan(channels,'b','a',now).selected,other)
  assert.equal(channelPlan(channels,'c','a',now).selected,undefined)
  assert.equal(channelPlan(channels,'c','a',now).target,later)
  assert.equal(channelPlan(channels,'gone','a',now).selected,undefined)
  assert.equal(channelPlan(channels,null,'gone',now).selected,other)
})
test('Only confirmed channels play and future shows appear once in time order',()=>{
  const list=[later,first,{uid:'x',inputState:'checking'},live,{...other,enabled:false},
    {uid:'past',nextShow:new Date(now).toISOString()},{uid:'maybe',isLive:'false',nextShow:'bad'}]
  const plan=channelPlan(list,null,'',now)
  assert.deepEqual(plan.live,[live])
  assert.deepEqual(plan.upcoming,[first,later])
  assert.deepEqual(plan.ordered.slice(0,3),[live,first,later])
  assert.equal(plan.ordered.length,6)
  assert.ok(showTime(first.nextShow).length>10)
})
test('Guide search combines a category with names, titles and cashtags',()=>{
  assert.ok(matchesChannel(live,' @icyEuro $sol  ','Markets'))
  assert.ok(matchesChannel(live,'WEEKLY',''))
  assert.ok(!matchesChannel(live,'$SOL','Gaming'))
  assert.ok(!matchesChannel(later,'$SOL',''))
  assert.ok(matchesChannel({},'','Live'))
})
