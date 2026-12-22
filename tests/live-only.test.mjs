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


import {memory} from './memory-db.js'
import {monitorStorage} from '../backend/stream-backend.js'
import {extras} from '../backend/social.js'
import {expireClips} from '../backend/clip-share.js'

const environment=DB=>({DB,CLOUDFLARE_ACCOUNT_ID:'test',CLOUDFLARE_STREAM_API_TOKEN:'test'})
test('one channel cannot use every recheck while another has a completed recording',async t=>{
  const second='e'.repeat(32)
  const first=Array.from({length:18},(_,i)=>({...done,uid:i.toString(16).padStart(32,'0')}))
  const last={...done,uid:'f'.repeat(32),liveInput:second}
  const removed=[]
  let checks=0
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(init.method==='DELETE'){removed.push(url.split('/').pop());return new Response(null,{status:204})}
    if(url.endsWith('/videos'))return Response.json({success:true,result:url.includes(second)?[last]:first})
    checks++
    return Response.json({success:true,result:url.endsWith(last.uid)?last:{...first.find(x=>url.endsWith(x.uid)),liveInput:null}})
  })
  const DB=memory()
  t.after(()=>DB.db.close())
  DB.db.exec(`CREATE TABLE creator_stream_channels(live_input_uid,employee_id,status);
    INSERT INTO creator_stream_channels VALUES('${input}',1,'ready'),('${second}',2,'ready');
    CREATE TABLE creator_stream_access(employee_id,status);
    CREATE TABLE employees(id,display_name);
    CREATE TABLE creator_stream_profiles(employee_id,title,notification_message,audience)`)
  await maintainStreams(environment(DB),0)
  assert.equal(checks,12)
  assert.deepEqual(removed,[last.uid])
})

test('capacity reports only fresh levels and keeps usage private',async t=>{
  const DB=memory(),env=environment(DB)
  t.after(()=>DB.db.close())
  let used
  t.mock.method(globalThis,'fetch',async()=>Response.json({success:true,result:{totalStorageMinutes:used,totalStorageMinutesLimit:1000}}))
  const read=async()=>extras({method:'GET'},{pathname:'/stream/retention'},{DB:{prepare:sql=>({first:async()=>DB.prepare(sql).first()})}},null,{json:x=>x})
  assert.equal((await read()).capacity,'unknown')
  for(const [value,expected] of [[799,'ok'],[800,'low'],[1000,'full'],[null,'unknown'],[500,'ok']]){
    used=value
    await monitorStorage(env)
    const result=await read()
    assert.equal(result.capacity,expected)
    assert.deepEqual(Object.keys(result).sort(),['capacity','checkedAt','healthy','policy','success'])
  }
  DB.db.exec('UPDATE mf_stream_capacity SET checked=0')
  assert.equal((await read()).capacity,'unknown')
})

test('unverifiable expired clips stay protected without trapping the next batch',async t=>{
  const DB=memory(),env=environment(DB)
  t.after(()=>DB.db.close())
  await expireClips(env)
  t.mock.method(globalThis,'fetch',async()=>assert.fail('No valid archive'))
  for(let i=0;i<9;i++)DB.db.prepare('INSERT INTO mf_clip_shares(link,expires,archive,checked) VALUES(?,?,?,?)').run('bad'+i,i,i<8?'invalid'+i:null,i)
  await expireClips(env)
  await expireClips(env)
  assert.equal(DB.db.prepare('SELECT count(*) n FROM mf_clip_shares').get().n,8)
  assert.equal(globalThis.fetch.mock.callCount(),0)
})
