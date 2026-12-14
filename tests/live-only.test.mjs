import test from 'node:test'
import assert from 'node:assert/strict'
import { deletable, maintainStreams } from '../backend/live-only.js'
const input='a'.repeat(32)
const done={uid:'b'.repeat(32),created:'2026-12-15T00:00:00Z',liveInput:input,status:{state:'ready'}}
test('only completed new Maxi Friends recordings can expire',()=>{
  assert.ok(deletable(input,done))
  for(const v of [{created:'2026-12-13T01:00:00Z'},{created:null},{uid:input},{uid:'a16e2d8f09c417110291466dc590fdab'},{uid:'other-upload'},{liveInput:'c'.repeat(32)},{status:{state:'live-inprogress'}},{status:{state:'pendingupload'}},{status:null}])
    assert.ok(!deletable(input,{...done,...v}))
})
test('second check protects ongoing broadcasts and foreign assets',async t=>{
  const removed=[]
  const other={...done,uid:'c'.repeat(32)},running={...done,uid:'d'.repeat(32)}
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    if(init.method==='DELETE'){removed.push(url.split('/').pop());return new Response(null,{status:204})}
    return Response.json({success:true,result:url.endsWith('/videos')?[done,other,running]:url.endsWith(other.uid)?{...other,liveInput:null}:url.endsWith(running.uid)?{...running,status:{state:'live-inprogress'}}:done})
  })
  await maintainStreams({CLOUDFLARE_ACCOUNT_ID:'test',CLOUDFLARE_STREAM_API_TOKEN:'test',DB:{prepare:()=>({run:async()=>{},bind:()=>({run:async()=>{}}),all:async()=>({results:[{live_input_uid:input}]})})}},0)
  assert.deepEqual(removed,[done.uid])
})

