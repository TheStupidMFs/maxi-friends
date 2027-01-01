import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('mint links leave the current session intact and ownership requires the server upgrade',()=>{
  const src=readFileSync('assets/index-D9xLRch6.js','utf8')
  assert.equal(src.split('https://launchmynft.io/mint/stupidmaxifriends`,target:`_blank`,rel:`noopener noreferrer`').length,3)
  const wallet=readFileSync('account-pages.js','utf8')
  assert.match(wallet,/https:\/\/launchmynft\.io\/mint\/stupidmaxifriends['"]\s*,\s*target:\s*['"]_blank['"],\s*rel:\s*['"]noopener noreferrer['"]/)
  assert.ok(!wallet.includes('maxiVerifiedHolderWallet')&&wallet.includes('MFAccount.verify('))
  assert.ok(!src.includes('maxiVerifiedHolderWallet')&&!src.includes('href:`/mint/`'))
  assert.match(readFileSync('account-guard.js','utf8'),/profile\/upgrade-to-holder/)
})

import {runInNewContext} from 'node:vm'
function simulate() {
  const key='maxi.employee.session.v1',storage=new Map([[key,'A']]),listeners={},redirects=[]
  const store={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
  const location=new URL('https://maxifriends.com/wallet')
  location.replace=path=>redirects.push(path)
  const window={solana:{publicKey:'A-address',on:(name,fn)=>listeners[name]=fn}}
  const context={URL,window,location,localStorage:store,sessionStorage:store,document:{documentElement:{}},addEventListener:(name,fn)=>listeners[name]=fn}
  runInNewContext(readFileSync('account-guard.js','utf8'),context)
  return {account:window.MFAccount,storage,redirects,listeners,key}
}
test('wallet change cancels verification only, explicit sign-out clears pending private actions',async()=>{
  const {account,storage,redirects,listeners,key}=simulate()
  account.connect('A-address')
  storage.set('mf.pendingWatch','SOL')
  let calls=0
  await assert.rejects(account.verify('A-address',{},async()=>{
    calls++
    listeners.accountChanged('B-address')
    return {verified:true,qualifyingNfts:[{mint:'test'}]}
  }),/Wallet changed/)
  assert.equal(calls,1)
  assert.equal(storage.get('mf.pendingWatch'),'SOL')
  assert.equal(storage.get(key),'A')
  assert.equal(account.current(),true)
  assert.deepEqual(redirects,[])
  account.leave()
  assert.equal(storage.has('mf.pendingWatch'),false)
  assert.equal(storage.has(key),false)
  assert.deepEqual(redirects,['/'])
})
test('a late auth error cannot log out the other account and expiry prompts only once',()=>{
  const {account,storage,redirects,key}=simulate()
  storage.set(key,'B')
  assert.throws(()=>account.checkResponse('A',{status:401}),/changed/)
  assert.equal(storage.get(key),'B')
  assert.equal(redirects.length,0)
  account.start('B')
  for(let i=0;i<2;i++)assert.throws(()=>account.checkResponse('B',{status:401}))
  assert.equal(storage.get('maxi.auth.return'),'/wallet')
  assert.equal(storage.get('maxi.guest.signin'),'1')
  assert.deepEqual(redirects,['/'])
})
test('empty wallet does not issue upgrade requests',async()=>{
  const {account}=simulate()
  account.connect('A-address')
  const calls=[]
  await assert.rejects(account.verify('A-address',{},async path=>{
    calls.push(path)
    return {verified:false,qualifyingNfts:[]}
  }),/No Stupid MF/)
  assert.deepEqual(calls,['/verify-holder'])
})
