import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { tradingConnection } from '../markets/trading-wallet.js'

const key = value => ({ toBase58: () => value })
const tx = payer => ({ message: { staticAccountKeys: [key(payer)] } })
function fixture() {
  let current = true
  const notices = []
  const trade = tradingConnection(() => current, reason => notices.push(reason))
  const wallet = Object.assign(new EventEmitter(), {
    publicKey: key('B'), calls: [],
    async connect() { this.calls.push('connect'); return { publicKey: this.publicKey } },
    async signTransaction(request) { this.calls.push('sign'); return request },
    disconnect() { assert.fail('Local detach must not disconnect the extension') },
    signAndSendTransaction() { assert.fail('The provider may not bypass post-approval checks') }
  })
  return { wallet, trade, adapter: trade.adapter, notices, expire() { current = false } }
}

test('only an explicit connection makes the trading key available to the widget', async () => {
  const { wallet, trade, adapter, notices } = fixture()
  const events = []
  adapter.on('connect', address => events.push(address))
  assert.equal(adapter.connected, false)
  assert.equal(adapter.publicKey, null)
  assert.equal(adapter.signAndSendTransaction, undefined)
  assert.deepEqual(wallet.calls, [])
  await trade.connect(wallet)
  assert.equal(adapter.publicKey, wallet.publicKey)
  assert.deepEqual(events, ['B'])
  wallet.emit('accountChanged', key('B'))
  const request = tx('B')
  assert.equal(await adapter.signTransaction(request), request)
  assert.deepEqual(wallet.calls, ['connect','sign'])
  assert.deepEqual(notices, [])
})

test('changing, disconnecting or retiring a wallet permanently invalidates the previous widget', async () => {
  for (const stop of [
    f => f.wallet.emit('accountChanged', key('C')),
    f => f.wallet.emit('accountChanged', null),
    f => f.wallet.emit('disconnect'),
    f => f.trade.disconnect(),
    f => { f.wallet.publicKey = key('C'); f.trade.check() },
    f => { f.wallet.isConnected = false; f.trade.check() },
    f => {
      Object.defineProperty(f.wallet, 'publicKey', { configurable:true, get() { throw Error('locked') } })
      f.trade.check()
      delete f.wallet.publicKey
    },
    f => { f.expire(); f.trade.check() }
  ]) {
    const f = fixture()
    await f.trade.connect(f.wallet)
    stop(f)
    f.wallet.publicKey = key('B')
    assert.equal(f.notices.length, 1)
    assert.equal(f.adapter.publicKeyString, null)
    assert.equal(f.wallet.listenerCount('accountChanged'), 0)
    assert.equal(f.wallet.listenerCount('disconnect'), 0)
    await f.trade.connect(f.wallet)
    await assert.rejects(f.adapter.signTransaction(tx('B')), /changed/)
    assert.deepEqual(f.wallet.calls, ['connect'])
  }
})

test('cancellation permits a retry and a late connection cannot revive a disposed widget', async () => {
  const { wallet, trade, adapter, notices } = fixture()
  await assert.rejects(trade.connect({ connect: async () => { throw Error('declined') } }), /declined/)
  let resolve
  wallet.connect = () => new Promise(done => { resolve = done })
  const pending = trade.connect(wallet)
  trade.retire()
  resolve({ publicKey: wallet.publicKey })
  await pending
  assert.equal(adapter.connected, false)
  assert.deepEqual(wallet.eventNames(), [])
  assert.deepEqual(notices, [])
})

test('refuse mismatched connect results or payers before a prompt', async () => {
  const f = fixture()
  f.wallet.connect = async () => ({ publicKey: key('C') })
  await f.trade.connect(f.wallet)
  assert.equal(f.adapter.connected, false)
  assert.equal(f.notices.length, 1)
  for (const scenario of ['payer','quiet switch','session']) {
    const g = fixture()
    await g.trade.connect(g.wallet)
    if (scenario === 'quiet switch') g.wallet.publicKey = key('C')
    if (scenario === 'session') g.expire()
    await assert.rejects(g.adapter.signTransaction(tx(scenario === 'payer' ? 'A' : 'B')), /changed/)
    assert.deepEqual(g.wallet.calls, ['connect'])
  }
})

test('never return a stale approval to AquaVaults, even if the user switches back', async () => {
  for (const reason of ['event','silent','unmount','session','wrong payer']) {
    const f = fixture()
    let resolve
    f.wallet.signTransaction = () => new Promise(done => { resolve = done })
    await f.trade.connect(f.wallet)
    const pending = f.adapter.signTransaction(tx('B'))
    await assert.rejects(f.adapter.signTransaction(tx('B')), /already open/)
    if (reason === 'event') {
      f.wallet.emit('accountChanged', key('C'))
      f.wallet.emit('accountChanged', key('B'))
    }
    if (reason === 'silent') f.wallet.publicKey = key('C')
    if (reason === 'unmount') f.trade.retire()
    if (reason === 'session') f.expire()
    resolve(tx(reason === 'wrong payer' ? 'C' : 'B'))
    await assert.rejects(pending, /changed/)
    assert.equal(f.adapter.connected, false)
  }
})
