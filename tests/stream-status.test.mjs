import test from 'node:test'
import assert from 'node:assert/strict'
import {handleCreatorStreamRoute} from '../backend/stream-backend.js'

const row = { employee_id: 1, live_input_uid: 'abc', status: 'ready', playback_hls: 'https://customer-test.cloudflarestream.com/abc/manifest/video.m3u8' }
async function check(t, playback, input, studio = false, usage = null) {
  const DB = {
    batch: async () => {},
    prepare: sql => ({run:async()=>{}, all: async () => ({ results: [row] }), bind: () => ({ first: async () => sql.includes('requests')||sql.includes('creator_stream_access')?{status:'approved'}:row }) }),
  }
  const env = { DB, CLOUDFLARE_ACCOUNT_ID: 'test', CLOUDFLARE_STREAM_API_TOKEN: 'test-only' }
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    requests.push([url, opts.headers])
    const result = url.endsWith('/storage-usage') ? usage : url.endsWith('/videos') ? playback : input
    const data = result && { success: true, result }
    if (!data) throw new Error('network down')
    return Response.json(data)
  })
  const req = new Request('https://example.test/stream/' + (studio ? 'creator/channel' : 'channels'))
  const result = await handleCreatorStreamRoute(req, new URL(req.url), env, {}, {
    json: data => data, requireSession: async () => ({employee_id: 1}), portalRole: async () => 'manager',
  })
  assert.ok(requests.some(([url]) => url === 'https://api.cloudflare.com/client/v4/accounts/test/stream/live_inputs/abc/videos'))
  assert.equal(requests.some(([url]) => url.endsWith('/storage-usage')), studio)
  for (const [url, headers] of requests) {
    assert.equal(new URL(url).hostname, 'api.cloudflare.com')
    assert.equal(headers.Authorization, 'Bearer test-only')
  }
  assert.ok(!JSON.stringify(result).includes('private-key'))
  return studio ? result.channel : result.channels[0]
}

test('playback is live even if input metadata lags', async t => {
  const channel = await check(t, [{status:{state:'live-inprogress'}}], {status:'disconnected'}, true)
  assert.equal(channel.isLive, true)
})
test('confirmed idle playback wins over a stale input connection', async t => {
  const channel = await check(t, [{status:{state:'ready'}}], {status:{current:{state:'connected'}}}, true)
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
test('an input with no broadcasts is idle', async t => {
  assert.equal((await check(t, [])).inputState, 'disconnected')
})

const full = {totalStorageMinutes:1085.66, totalStorageMinutesLimit:1000}
test('full account storage warns creators without exposing usage', async t => {
  const channel = await check(t, [], {status:'connected'}, true, full)
  assert.equal(channel.capacity, 'full')
  assert.equal(channel.isLive, false)
  assert.ok(!JSON.stringify(channel).includes('1085.66'))
})
test('storage exhaustion blocks false positive input fallback', async t => {
  const channel = await check(t, null, {status:'connected'}, true, full)
  assert.equal(channel.isLive, false)
})
test('existing playable broadcasts stay live at the limit', async t => {
  const channel = await check(t, [{status:{state:'live-inprogress'}}], {}, true, full)
  assert.equal(channel.isLive, true)
})
test('early warning before reaching the storage limit', async t => {
  assert.equal((await check(t, [], {}, true, {...full,totalStorageMinutes:800})).capacity, 'low')
})
test('unknown storage limit is never interpreted as full', async t => {
  assert.equal((await check(t, [], {}, true, {...full,totalStorageMinutesLimit:0})).capacity, 'unknown')
})
test('public directory never requests or discloses storage health', async t => {
  assert.equal((await check(t, [], {}, false, full)).capacity, undefined)
})
