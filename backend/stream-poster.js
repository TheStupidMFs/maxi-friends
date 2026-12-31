import {publicLiveInput, reserve, shieldState, signed} from './stream-shield.js'
import {installLive} from './live-hq.js'

const site = 'https://maxifriends.com'
const customer = 'https://customer-ko2dihwrdhm1mxrf.cloudflarestream.com'
const uid = value => /^[a-f0-9]{32}$/.test(value || '')
const maxSize = 512 * 1024

// This credential stays inside the Worker. Only a fixed-size JPEG can leave it.
// No client-selected time, path, resolution, recording ID or upstream headers.
async function currentFrame(env, video) {
  const key = await signed(env, video, null)
  // Manual mode works on this Worker's compatibility date. Reject redirects
  // below without following Location or returning the provider's headers.
  const res = await fetch(customer + '/' + key + '/thumbnails/thumbnail.jpg?width=768&height=432&fit=crop', {
    headers: {Accept:'image/jpeg', Origin:site, Referer:site + '/'},
    signal: AbortSignal.timeout(4500), redirect:'manual'
  })
  if (res.status !== 200 || !/^image\/jpeg(?:;|$)/i.test(res.headers.get('Content-Type') || '') ||
      Number(res.headers.get('Content-Length')) > maxSize) {
    await res.body?.cancel()
    return null
  }
  // Enforce the same bound when the upstream omits Content-Length.
  const reader = res.body.getReader()
  const chunks = []
  let length = 0
  for (;;) {
    const {value, done} = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > maxSize) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 ||
      bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return null
  return bytes
}

export async function streamPoster(request, env, cors) {
  const headers = {...cors, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'}
  const empty = () => new Response(null, {status:204, headers})
  const input = new URL(request.url).searchParams.get('input')
  if (request.method !== 'GET' || !uid(input) || !request.headers.get('CF-Connecting-IP') ||
      ![site,'https://www.maxifriends.com'].includes(request.headers.get('Origin'))) return empty()
  try {
    await installLive(env.DB)
    const row = await publicLiveInput(env.DB, input)
    // The minute sampler clears video when a broadcast ends. Never use a prior
    // recording or serve even a cached frame after access has been restricted.
    if (!uid(row?.video) || !(row.at > Date.now() - 70000) || (await shieldState(env)).level >= 2) return empty()
    const cache = globalThis.caches?.default
    const url = new URL('/_live-poster/' + row.video, request.url).href
    let image = await cache?.match(url).catch(() => null)
    if (!image) {
      // Cap origin misses separately so previews never use a viewer's seat.
      await reserve(env.DB, 'poster', Date.now(), 300)
      const frame = await currentFrame(env, row.video).catch(() => null)
      image = new Response(frame, {status:frame ? 200 : 204, headers:{
        'Content-Type':'image/jpeg', 'Cache-Control':'public, max-age=' + (frame ? 30 : 12)
      }})
      await cache?.put(url, image.clone()).catch(() => {})
    }
    if (image.status !== 200) return empty()
    return new Response(image.body, {headers:{...headers, 'Content-Type':'image/jpeg'}})
  } catch {
    // No poster is preferable to blocking the feed or starting a video.
    return empty()
  }
}
