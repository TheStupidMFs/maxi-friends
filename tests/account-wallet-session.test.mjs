import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../account-guard.js', import.meta.url), 'utf8')
const key = 'maxi.employee.session.v1'
const A = '1111' + 'A'.repeat(32) + '7777'
const B = '2222' + 'B'.repeat(32) + '8888'
const mint = 'selected-mint'
const nextTick = () => new Promise(resolve => setImmediate(resolve))
function provider(publicKey) {
  return Object.assign(new EventEmitter(), { publicKey })
}
function storage(data) {
  const values = new Map(Object.entries(data))
  return {
    values,
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
    removeItem: name => values.delete(name)
  }
}
function simulate({ path='/wallet', session='signed-A', providers={}, auth, open = dialog => dialog.close('verify') }={}) {
  const local = storage(session ? {[key]:session} : {})
  const tab = storage({'mf.pendingWatch':'SOL'})
  const location = new URL(path, 'https://maxifriends.com')
  const redirects = [], events = [], changes = new EventEmitter()
  location.replace = dest => redirects.push(dest)
  location.reload = () => redirects.push('reload')
  const window = { ...providers, dispatchEvent: event => events.push(event) }
  class Option {
    constructor(label, value, _, selected) { Object.assign(this, {label,value,selected}) }
  }
  const document = {
    documentElement:{}, body:{append(){}},
    createElement(tag) {
      assert.equal(tag, 'dialog')
      const select = { add(item) { if (!this.value || item.selected) this.value = item.value } }
      return {
        setAttribute(){}, querySelector(){ return select }, remove(){},
        showModal(){ this.open = true; open(this) },
        close(value){ this.open = false; this.returnValue = value; this.onclose() }
      }
    }
  }
  const requests = []
  runInNewContext(source, {
    URL, window, location, document, Event, Option, AbortSignal,
    localStorage:local, sessionStorage:tab, addEventListener:changes.on.bind(changes),
    fetch: async (url, init) => {
      requests.push([new URL(url).pathname, init.headers.Authorization])
      return auth ? auth() : {ok:true, status:200, json: async () => ({walletAddress:A})}
    }
  })
  const posts = []
  const post = async (url, payload) => {
    posts.push([url,{...payload}])
    return url === '/verify-holder'
      ? { verified:true, qualifyingNfts:[{mint:'other',name:'First'},{mint,name:'Selected'}] }
      : { profile:{verifiedHolder:true,nftMint:mint} }
  }
  const account = window.MFAccount
  const verify = (address=A) => account.verify(address, {nftMint:mint}, post, () => {})
  return { account, verify, window, local, tab, events, changes, redirects, requests, posts }
}

test('Markets signs in from the server only, even with a different swap wallet already selected', async () => {
  const swap = provider(B)
  const {account, requests, events, local, tab, redirects} = simulate({path:'/markets/',providers:{solana:swap}})
  assert.equal(account.identityLabel(), '')
  await nextTick()
  assert.deepEqual(requests, [['/auth/me','Bearer signed-A']])
  assert.equal(account.identityLabel(), '1111…7777')
  assert.deepEqual(events.map(e=>e.type), ['maxi:account-identity'])
  assert.equal(events[0].detail, undefined)
  for (const next of [A, B, null]) {
    swap.publicKey = next
    swap.emit('accountChanged', next)
  }
  swap.emit('disconnect')
  assert.equal(account.identityLabel(), '1111…7777')
  assert.equal(account.current(), true)
  assert.deepEqual([...local.values], [[key,'signed-A']])
  assert.deepEqual([...tab.values], [['mf.pendingWatch','SOL']])
  assert.deepEqual(redirects, [])
})

test('guest, email identity and failed account lookup never display the injected wallet', async () => {
  const providers = {solana:provider(B)}
  const guest = simulate({path:'/markets', session:'', providers})
  assert.equal(guest.account.identityLabel(), '')
  assert.deepEqual(guest.requests, [])
  const member = simulate({providers})
  member.account.connect('member:1234567')
  assert.equal(member.account.identityLabel(), 'Email or Google')
  await assert.rejects(member.verify(B), /wallet used to sign in/)
  assert.equal(member.posts.length, 0)
  for (const response of [{ok:false,status:503},{ok:true,status:200,json:async()=>({success:false,walletAddress:A})}]) {
    const failure = simulate({path:'/markets', providers, auth:()=>response})
    await nextTick()
    assert.equal(failure.account.identityLabel(), '')
    assert.equal(failure.local.getItem(key), 'signed-A')
  }
})

test('a stale lookup cannot label or expire a newer MAXI session', async () => {
  let finish
  const response = new Promise(resolve=>{ finish=resolve })
  const s = simulate({path:'/markets',auth:()=>({ok:true,status:200,json:()=>response})})
  await nextTick()
  s.account.start('signed-B')
  finish({walletAddress:A})
  await nextTick()
  assert.equal(s.account.identityLabel(), '')
  assert.throws(()=>s.account.checkResponse('signed-A',{status:401}), /Session changed/)
  assert.equal(s.local.getItem(key), 'signed-B')
  assert.deepEqual(s.redirects, [])
})

test('other-tab sign in or sign out closes the current account without erasing a newer session', () => {
  for (const token of ['signed-B','']) {
    const s = simulate()
    s.account.connect(A)
    if (token) s.local.setItem(key,token)
    else s.local.removeItem(key)
    assert.equal(s.account.identityLabel(), '')
    s.changes.emit('storage',{key})
    assert.equal(s.account.current(),false)
    assert.equal(s.tab.getItem('mf.pendingWatch'), null)
    assert.equal(s.local.getItem(key), token || null)
    assert.deepEqual(s.redirects, ['/'])
  }
})

test('only the authenticated, currently connected wallet can verify, even with two providers', async () => {
  const swap = provider(B), maxi = provider({toBase58:()=>A})
  const s = simulate({
    providers:{phantom:{solana:swap}, solana:swap, solflare:maxi},
    open(dialog){ swap.emit('accountChanged',null); dialog.close('verify') }
  })
  await assert.rejects(s.verify(), /wallet used to sign in/)
  s.account.connect(A)
  await assert.rejects(s.verify(B), /wallet used to sign in/)
  assert.equal(s.posts.length, 0)
  assert.equal(await s.verify(), true)
  assert.deepEqual(s.posts, [
    ['/verify-holder',{walletAddress:A}],
    ['/profile/upgrade-to-holder',{walletAddress:A,nftMint:mint}]
  ])
  assert.equal(maxi.listenerCount('accountChanged'), 0)
  assert.equal(maxi.listenerCount('disconnect'), 0)
  assert.equal(swap.listenerCount('accountChanged'), 0)
  assert.equal(s.account.identityLabel(), '1111…7777')
})

test('missing, stale or mismatched providers block verification without affecting login', async () => {
  for (const solana of [null, provider(B), {...provider(A),isConnected:false}]) {
    const s = simulate({providers:{solana}})
    s.account.connect(A)
    await assert.rejects(s.verify(), /Switch to your MAXI wallet 1111…7777/)
    assert.equal(s.posts.length,0)
    assert.equal(s.local.getItem(key),'signed-A')
  }
})

test('switching, disconnecting or replacing the provider during selection blocks the upgrade', async () => {
  for (const change of ['accountChanged','disconnect','replacement','silent']) {
    const solana = provider(A)
    const s = simulate({providers:{solana},open(dialog){
      if (change==='replacement') s.window.solana = provider(A)
      else if (change==='silent') solana.publicKey = B
      else solana.emit(change,B)
      if (dialog.open) dialog.close('verify')
    }})
    s.account.connect(A)
    await assert.rejects(s.verify(), /Wallet changed/)
    assert.equal(s.posts.length,1)
    assert.equal(s.local.getItem(key),'signed-A')
    assert.equal(solana.listenerCount('accountChanged'),0)
    assert.equal(solana.listenerCount('disconnect'),0)
  }
})

test('idle wallet requires explicit confirmation and must reconnect as A', async () => {
  for (const next of [null, B, A]) {
    const solana = provider(null)
    let connects = 0
    solana.connect = async () => { connects++; solana.publicKey = next }
    const s = simulate({providers:{solana},open(dialog){
      if (dialog.innerHTML.includes('Reconnect')) assert.equal(connects,0)
      dialog.close(next ? 'verify':'cancel')
    }})
    s.account.connect(A)
    assert.equal(connects,0)
    if (next===B) await assert.rejects(s.verify(), /Wallet changed/)
    else assert.equal(await s.verify(),next===A)
    assert.equal(connects,next ? 1 : 0)
    assert.equal(s.posts.length,next===A ? 2 : 0)
    assert.equal(s.account.identityLabel(),'1111…7777')
  }
})

test('signing out or starting another session closes an active NFT selection', async () => {
  for (const action of ['leave','start']) {
    const s = simulate({providers:{solana:provider(A)},open(dialog){
      if (action==='leave') s.account.leave()
      else s.account.start('signed-B')
      assert.equal(dialog.open,false)
    }})
    s.account.connect(A)
    await assert.rejects(s.verify(), /Session changed/)
    assert.equal(s.posts.length,1)
    assert.equal(s.local.getItem(key),action==='leave' ? null : 'signed-B')
    assert.equal(s.account.identityLabel(),'')
  }
})
