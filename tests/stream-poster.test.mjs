import test from 'node:test'
import assert from 'node:assert/strict'
import { memory } from './memory-db.js'
import { installLive } from '../backend/live-hq.js'
import { streamPoster } from '../backend/stream-poster.js'

const input = 'a'.repeat(32), recording = 'b'.repeat(32), next = 'c'.repeat(32)
const origin = 'https://maxifriends.com'
const token = 'header.private.signature'
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70,
  0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])

async function setup(t) {
  const DB = memory(), db = DB.db
  t.after(() => db.close())
  await installLive(DB)
  db.exec(`
    CREATE TABLE employees(id,status);
    CREATE TABLE creator_stream_channels(employee_id,live_input_uid,status,playback_hls,playback_dash);
    CREATE TABLE creator_stream_access(employee_id,status);
    CREATE TABLE creator_stream_profiles(employee_id,audience);
    INSERT INTO employees VALUES(7,'ACTIVE');
    INSERT INTO creator_stream_access VALUES(7,'approved');
    INSERT INTO creator_stream_profiles VALUES(7,'Everyone');
  `)
  db.prepare("INSERT INTO creator_stream_channels VALUES(7,?,'ready',?, '')")
    .run(input, 'https://customer-ko2dihwrdhm1mxrf.cloudflarestream.com/'+input+'/manifest/video.m3u8')
  db.prepare("INSERT INTO shield_inputs VALUES(7,?,?,'signed',?)").run(input,Date.now(),recording)
  db.prepare('INSERT INTO live_hq_sample VALUES(7,?,?,1)').run(Date.now(),Date.now()-180000)

  const cache = new Map(), signed = [], requests = []
  const old = Object.getOwnPropertyDescriptor(globalThis, 'caches')
  const key = request => request.url || String(request)
  Object.defineProperty(globalThis, 'caches', {configurable:true, value:{default:{
    async match(request) { return cache.get(key(request))?.clone() },
    async put(request, response) { cache.set(key(request), response.clone()) }
  }}})
  t.after(() => {
    if (old) Object.defineProperty(globalThis,'caches',old)
    else delete globalThis.caches
  })
  const env = { DB, STREAM:{video(id) {
    return {generateToken() { signed.push(id); return token }}
  }}}
  const remote = {body:jpeg, type:'image/jpeg', status:200}
  t.mock.method(globalThis,'fetch',async (url, options) => {
    requests.push(new Request(url,options))
    return new Response(remote.body, {status:remote.status, headers:{
      'Content-Type':remote.type,'X-Provider-Debug':token,'Location':'https://example.org/'+token
    }})
  })
  const poster = ({uid=input, site=origin, ip='192.0.2.1', query=''}={}) => {
    const headers = {}
    if (site) headers.Origin = site
    if (ip) headers['CF-Connecting-IP'] = ip
    return streamPoster(new Request('https://example.org/stream/poster?input='+encodeURIComponent(uid)+query,
      {headers}), env, {'Access-Control-Allow-Origin':site})
  }
  return {poster,db,cache,signed,requests,remote}
}

async function unavailable(promise) {
  const res = await promise
  assert.ok(!res.ok || res.status === 204, 'no live frame should be returned')
  assert.ok(!JSON.stringify([...res.headers]).includes(token))
  assert.ok(!(await res.text()).includes(token))
}

test('poster caches only stills by active recording without spending viewer tickets or sharing playback credentials', async t => {
  const {poster,db,cache,signed,requests} = await setup(t)
  for (const options of [{query:'&time=8s&width=9999&video='+next},{ip:'192.0.2.2'}]) {
    const res = await poster(options)
    assert.equal(res.status,200)
    assert.equal(res.headers.get('Content-Type'),'image/jpeg')
    assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin)
    assert.equal(res.headers.get('Cache-Control'),'no-store')
    assert.ok(!JSON.stringify([...res.headers]).includes(token))
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()),jpeg)
  }
  assert.equal(requests.length,1)
  assert.deepEqual(signed,[recording])
  const url = new URL(requests[0].url)
  assert.match(url.origin,/^https:\/\/customer-[a-z0-9]+\.cloudflarestream\.com$/)
  assert.equal(url.pathname,'/'+token+'/thumbnails/thumbnail.jpg')
  assert.equal(url.searchParams.has('time'),false)
  assert.equal(url.searchParams.get('width'),'768')
  assert.equal(url.searchParams.get('height'),'432')
  assert.equal(requests[0].redirect,'manual')
  assert.equal(cache.size,1)
  for (const [k,v] of cache) {
    assert.ok(!k.includes(token))
    assert.ok(!JSON.stringify([...v.headers]).includes(token))
  }
  db.prepare('UPDATE shield_inputs SET video=?').run(next)
  assert.equal((await poster({site:'https://www.maxifriends.com'})).status,200)
  assert.deepEqual(signed,[recording,next])
  assert.equal(db.prepare("SELECT count(*) AS n FROM shield_tickets WHERE kind<>'poster'").get().n,0)
  assert.equal(db.prepare("SELECT sum(n) AS n FROM shield_tickets WHERE kind='poster'").get().n,2)
})

test('cached frames respect request checks, live state, visibility, revocations and Stream Shield', async t => {
  const {poster,db,signed,requests} = await setup(t)
  assert.equal((await poster()).status,200)
  for (const options of [{site:''},{site:'https://maxifriends.com.example.org'},{ip:''},{uid:'invalid'},{uid:next}])
    await unavailable(poster(options))
  for (const sql of [
    "UPDATE creator_stream_access SET status='denied'",
    "UPDATE employees SET status='disabled'",
    "UPDATE creator_stream_profiles SET audience='Members'",
    "UPDATE creator_stream_channels SET status='restricted'",
    "INSERT INTO live_hq_policy(owner,hold) VALUES(0,'stop')",
    "INSERT INTO live_hq_policy(owner,hold) VALUES(7,'stop')",
    "UPDATE shield_config SET mode='lock'",
    "UPDATE shield_config SET mode='members'",
    'UPDATE live_hq_sample SET viewers=100',
    'UPDATE shield_inputs SET at=at-71000',
    'UPDATE shield_inputs SET video=NULL',
  ]) {
    db.exec('SAVEPOINT denied')
    db.exec(sql)
    await unavailable(poster())
    db.exec('ROLLBACK TO denied; RELEASE denied')
  }
  assert.deepEqual(signed,[recording])
  assert.equal(requests.length,1)
})

test('exhausted poster capacity does not request upstream credentials or frames', async t => {
  const {poster,db,signed,requests} = await setup(t)
  db.prepare("INSERT INTO shield_tickets VALUES(?,'poster',100000)").run(Math.floor(Date.now()/60000))
  await unavailable(poster())
  assert.deepEqual(signed,[])
  assert.equal(requests.length,0)
})

test('signed preview requests reject redirects without following or exposing Location', async t => {
  const {poster,remote,requests} = await setup(t)
  remote.status = 302
  await unavailable(poster())
  assert.equal(requests.length,1)
  assert.equal(requests[0].redirect,'manual')
})

test('provider errors and non-image data never reach the timeline as thumbnails', async t => {
  const {poster,remote,cache,requests} = await setup(t)
  remote.status = 503
  await unavailable(poster())
  await unavailable(poster())
  assert.equal(requests.length,1,'briefly cache missing previews')
  cache.clear()
  remote.status = 200
  remote.body = '<html>'+token+'</html>'
  remote.type = 'text/html'
  await unavailable(poster())
  cache.clear()
  remote.type = 'image/jpeg'
  await unavailable(poster())
  cache.clear()
  remote.body = new Uint8Array(512*1024+1)
  remote.body.set(jpeg)
  remote.body.set([0xff,0xd9],remote.body.length-2)
  await unavailable(poster())
  assert.equal(requests.length,4)
})
