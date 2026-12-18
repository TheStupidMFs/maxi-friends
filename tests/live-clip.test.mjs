import test from 'node:test'
import assert from 'node:assert/strict'
import { windowFor, rangeFor, fetchMovie, playbackWindow, locate } from '../live/clip.js'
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

test('freeze all cuts at the displayed time even when the feed advances',()=>{
  const start=Date.parse('2026-12-18T12:00:00Z')
  const segments=Array.from({length:27},(_,i)=>'#EXTINF:'+(i%2?4.25:3.75)+',\n'+i+'.ts').join('\n')
  const list='#EXT-X-PROGRAM-DATE-TIME:'+new Date(start).toISOString()+'\n'+segments
  const frame=playbackWindow(channel,headers,list,{date:start+84300,lag:5})
  assert.equal(frame.edge,4974)
  assert.equal(frame.timing,'player')
  for(const len of [15,30,60]){
    const cut=rangeFor(frame,len,0)
    for(const link of [cut.url,cut.manifest]){
      assert.equal(new URL(link).searchParams.get('time'),4974-len+'s')
      assert.equal(new URL(link).searchParams.get('duration'),len+'s')
      assert.ok(link.includes(frame.video))
    }
  }
  assert.equal(playbackWindow(channel,headers,segments,{path:'/a/21.ts',within:0.55},'https://example.org/a/list').edge,4974)
  assert.equal(playbackWindow(channel,headers,list,{lag:15}).timing,'estimate')
  assert.equal(playbackWindow(channel,headers,list,null).timing,'live')
  assert.throws(()=>playbackWindow(channel,headers,list,{date:start-500}))
  assert.throws(()=>playbackWindow(channel,headers,'',null))
})

test('match Cloudflare segments across adaptive renditions without timestamps',()=>{
  const root='/'+shot.video+'/video/'
  const list=[34,35,36,37].map(i=>'#EXTINF:2,\n'+root+'720/seg_'+i+'.mp4?p=preview').join('\n')
  const clock={path:root+'360/seg_35.mp4',within:1.8,lag:0}
  assert.equal(playbackWindow(channel,headers,list,clock).edge,4894)
  assert.throws(()=>playbackWindow(channel,headers,list,{...clock,path:root+'360/seg_14.mp4'}))
})

test('new broadcasts use a bounded preview without moving the selected frame',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   const length=new URL(url).searchParams.get('duration')
   calls.push(length)
   if(length==='60s')return new Response('clip offset was out of bounds for the video',{status:400})
   return new Response('#EXTM3U\n#EXTINF:18,\nsegment.ts',{headers:{
     'stream-media-id':shot.video,'preview-start-seconds':length==='1s'?'18':'1'
   }})
 })
 const anchor=await locate(channel,new AbortController().signal,{path:'/'+channel.uid+'/manifest/segment.ts',within:16.2})
 assert.deepEqual(calls,['60s','1s','18s'])
 assert.equal(anchor.edge,17)
 assert.equal(anchor.timing,'player')
 assert.match(rangeFor(anchor,15,0).url,/time=2s&duration=15s/)
 assert.throws(()=>rangeFor(anchor,30,0))
})

test('a rejected video rendition keeps the tap and tries the other resolution',async t=>{
 let available=true
 const master='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=500\na.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900\nb.m3u8'
 t.mock.method(globalThis,'fetch',async url=>{
   if(url.includes('duration='))return new Response(master,{headers})
   if(available&&url.endsWith('/b.m3u8'))return new Response('#EXTINF:60,\nclip.ts')
   return new Response('not ready',{status:400})
 })
 const clock={path:'/'+channel.uid+'/manifest/clip.ts',within:52,lag:6}
 const get=()=>locate(channel,new AbortController().signal,clock)
 const exact=await get()
 assert.equal(exact.timing,'player')
 assert.equal(exact.edge,4942)
 available=false
 const fallback=await get()
 assert.equal(fallback.timing,'estimate')
 assert.equal(fallback.edge,4944)
})
