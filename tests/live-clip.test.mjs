import test from 'node:test'
import assert from 'node:assert/strict'
import { windowFor, rangeFor, fetchMovie } from '../live/clip.js'
const channel = { isLive: true, uid: '1'.repeat(32), customerCode: 'channel123', audience: 'Everyone' }
const headers = new Headers({ 'stream-media-id': '2'.repeat(32), 'preview-start-seconds': '4890.5' })
const shot = windowFor(channel, headers)
const cut = rangeFor(shot, 15, 0)

test('Live preview and MP4 export use identical moments for presets and manual trims', () => {
  for (const [length, back] of [
    [15, 0],
    [30, 0],
    [60, 0],
    [5, 295],
    [32, 17],
  ]) {
    const { url, name, manifest } = rangeFor(shot, length, back)
    const play = new URL(manifest),
      save = new URL(url)
    assert.equal(play.pathname, '/' + shot.video + '/manifest/clip.m3u8')
    assert.equal(save.pathname, '/' + shot.video + '/clip.mp4')
    assert.equal(play.origin, save.origin)
    assert.equal(save.searchParams.get('filename'), name)
    save.searchParams.delete('filename')
    assert.equal(save.search, play.search)
    assert.equal(play.search, '?time=' + (4891 - length - back) + 's&duration=' + length + 's')
  }
})

test('A temporary Stream error retries the exact MP4 and accepts binary attachments', async (t) => {
  const urls = []
  const bytes = Buffer.from('000000186674797069736f35', 'hex')
  const controller = new AbortController()
  const response = () => new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } })
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url)
    return urls.length === 1 ? new Response('Preparing', { status: 503 }) : response()
  })
  let retries = 0
  const blob = await fetchMovie(cut.url, controller.signal, () => retries++)
  assert.deepEqual(urls, [cut.url, cut.url])
  assert.equal(retries, 1)
  assert.equal(blob.type, 'video/mp4')
  assert.equal(blob.size, bytes.length)
})

test('A closed editor cancels an active transfer without retrying', async (t) => {
  const controller = new AbortController()
  t.mock.method(
    globalThis,
    'fetch',
    (_, options) =>
      new Promise((_, reject) => {
        options.signal.addEventListener('abort', () => reject(options.signal.reason))
      }),
  )
  const result = fetchMovie(cut.url, controller.signal, () => assert.fail())
  controller.abort()
  await assert.rejects(result, { name: 'AbortError' })
})

test('Do not retry denied or rate limited exports', async (t) => {
  for (const status of [401, 403, 429]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => new Response('', { status }))
    await assert.rejects(
      fetchMovie(cut.url, new AbortController().signal, () => assert.fail()),
      { status },
    )
    mock.mock.restore()
  }
})

test('Reject HTML errors and incomplete attachments instead of saving them as MP4', async (t) => {
  for (const [body, length] of [
    ['<html>oops</html>', 17],
    ['1234ftyp', 220],
  ]) {
    const mock = t.mock.method(
      globalThis,
      'fetch',
      async () => new Response(body, { headers: { 'content-length': length } }),
    )
    const controller = new AbortController()
    await assert.rejects(
      fetchMovie(cut.url, controller.signal, () => controller.abort()),
      /Invalid MP4/,
    )
    mock.mock.restore()
  }
})
