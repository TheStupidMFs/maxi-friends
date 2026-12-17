import test from 'node:test'
import assert from 'node:assert/strict'
import {prefixFor, replyCount, shareFloorPost} from '../conversation.js'

test('reply and quote retain the intended addressee and respect Unicode boundaries',()=>{
  const reply={author:'IcyEuro',username:'@icyeuro',body:'Salami God candle incoming'}
  assert.equal(prefixFor(reply,false),'@icyeuro ')
  assert.equal(prefixFor(reply,true),'@icyeuro “Salami God candle incoming”\n')
  assert.equal(prefixFor({...reply,username:null},true),'IcyEuro “Salami God candle incoming”\n')
  assert.equal(prefixFor({...reply,body:'🔥'.repeat(91)},true),'@icyeuro “'+'🔥'.repeat(90)+'…”\n')
  assert.equal(replyCount(0),'0 replies')
  assert.equal(replyCount(1),'1 reply')
  assert.equal(replyCount(12),'12 replies')
})

test('share a direct, public conversation link without account or draft data',async t=>{
  let shared, copied, toast
  const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  t.after(()=>{if(previous) Object.defineProperty(globalThis,'navigator',previous);else delete globalThis.navigator})
  const nav={share:async info=>{shared=info},clipboard:{writeText:async text=>{copied=text}}}
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:nav})
  const post={id:20,author:'IcyEuro'}
  await shareFloorPost(post,msg=>toast=msg)
  assert.equal(shared.url,'https://maxi-friends-beta.foolyonsol.workers.dev/p/20')
  delete nav.share
  await shareFloorPost(post,msg=>toast=msg)
  assert.equal(copied,shared.url)
  assert.equal(toast,'Post link copied')
})
