import test from 'node:test'
import assert from 'node:assert/strict'
import {askWindowsKey,readWindowsKey} from './maxi-plus/windows-key.mjs'

const fixture='rk_test_simulatedKeyOnly'
test('Clipboard reads are individually confirmed and console messages never include the key',async()=>{
 let confirmations=0,reads=0
 const messages=[]
 const key=await askWindowsKey(async()=>{confirmations++},()=>{
  assert.equal(confirmations,++reads)
  if(reads===1)throw Error(fixture)
  return reads===2?'':fixture
 },msg=>messages.push(msg))
 assert.equal(key,fixture)
 assert.equal(confirmations,3)
 assert.equal(messages.join('').includes(fixture),false)
})
test('Only restricted test keys can pass the PowerShell bridge',()=>{
 for(const value of [fixture,'rk_live_simulatedKeyOnly','sk_test_simulatedKeyOnly','my text',fixture+'\nother text']){
  const result=readWindowsKey((exe,args,opts)=>{
   assert.match(exe,/WindowsPowerShell.*powershell\.exe$/)
   assert.ok(args.includes('-NoProfile'))
   assert.ok(args.includes('-STA'))
   assert.ok(!args.join('').includes(fixture))
   assert.deepEqual(opts.stdio,['ignore','pipe','ignore'])
   return value
  },'C:/Windows')
  assert.equal(result,value===fixture?fixture:'')
 }
})
