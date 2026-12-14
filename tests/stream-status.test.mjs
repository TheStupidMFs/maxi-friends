import test from 'node:test'
import assert from 'node:assert/strict'
import {handleCreatorStreamRoute} from '../backend/stream-backend.js'

const row = { employee_id: 1, live_input_uid: 'abc', status: 'ready', playback_hls: 'https://customer-test.cloudflarestream.com/abc/manifest/video.m3u8' }
async function check(t, playback, input, studio = false) {
  const DB = {
    batch: async () => {},
    prepare: () => ({ all: async () => ({ results: [row] }), bind: () => ({ first: async () => row }) }),
  }
  const env = { DB, CLOUDFLARE_ACCOUNT_ID: 'test', CLOUDFLARE_STREAM_API_TOKEN: 'test-only' }
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    requests.push([url, opts.headers])
    const data = url.endsWith('/lifecycle') ? playback : input && { success: true, result: input }
    if (!data) throw new Error('network down')
    return Response.json(data)
  })
  const req = new Request('https://example.test/stream/' + (studio ? 'creator/channel' : 'channels'))
  const result = await handleCreatorStreamRoute(req, new URL(req.url), env, {}, {
    json: data => data, requireSession: async () => ({employee_id: 1}), portalRole: async () => 'manager',
  })
  assert.equal(requests[0][0], 'https://customer-test.cloudflarestream.com/abc/lifecycle')
  assert.equal(requests[0][1].Authorization, undefined)
  assert.ok(!JSON.stringify(result).includes('private-key'))
  return studio ? result.channel : result.channels[0]
}

test('playback is live even if input metadata lags', async t => {
  const channel = await check(t, { isInput:true, live:true }, {status:'disconnected'}, true)
  assert.equal(channel.isLive, true)
})
test('confirmed idle playback wins over a stale input connection', async t => {
  const channel = await check(t, { isInput:true, live:false }, {status:{current:{state:'connected'}}}, true)
  assert.equal(channel.isLive, false)
  assert.equal(channel.inputState, 'starting')
})
test('fallback handles structured input status without leaking the stream key', async t => {
  const channel = await check(t, null, {status:{state:'connected'},rtmps:{streamKey:'private-key'}})
  assert.equal(channel.isLive, true)
  assert.equal(channel.statusSource, 'input')
})
test('disabled input is never advertised by the fallback', async t => {
  assert.equal((await check(t, {}, {enabled:false,status:'connected'})).isLive, false)
})
test('unreachable checks are distinct from offline', async t => {
  const channel = await check(t, null, null)
  assert.equal(channel.isLive, false)
  assert.equal(channel.inputState, 'checking')
})
test('reconnecting alone is insufficient evidence of an active broadcast', async t => {
  assert.equal((await check(t, null, {status:'reconnecting'})).isLive, false)
})
