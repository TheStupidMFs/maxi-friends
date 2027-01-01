import assert from 'node:assert/strict'
import test from 'node:test'
import {shiftReceipt} from '../shift/receipt.js'

const day='2026-12-31'
const shift={active:true,streak:7,total:10,today:day,claimed:false,award:65}
const punch={alreadyClockedIn:false}

test('a fresh clock-in celebrates the recorded award even when no recovery was needed',()=>{
 assert.deepEqual(shiftReceipt(punch,shift,day),{title:'Streak milestone',run:'7-day streak',extra:'+65 MAXI Bucks',type:'bucks'})
})

test('a repeated punch confirms attendance without announcing credit twice',()=>{
 const repeated=shiftReceipt({alreadyClockedIn:true},shift,day)
 assert.equal(repeated.type,'saved')
 assert.equal(repeated.extra,'')
 assert.equal(shiftReceipt(null,shift,day).type,'saved')
})

test('no award, incomplete data and invalid amounts never produce an earnings message',()=>{
 for(const award of [0,-1,null,undefined,Infinity,0.5,'100']){
  const result=shiftReceipt(punch,{...shift,award,total:1,streak:1},day)
  assert.equal(result.type,'streak')
  assert.equal(result.title,'First shift')
  assert.equal(result.extra,'')
 }
 assert.equal(shiftReceipt(punch,{...shift,active:false},day),null)
 assert.equal(shiftReceipt(punch,shift,'2027-01-01'),null)
})
