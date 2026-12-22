import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {sampleChannel,storageSample,held} from '../backend/live-hq.js'
import {ensureTables,handleCreatorStreamRoute} from '../backend/stream-backend.js'
async function setup(t){
 const DB=memory(),env={DB,CLOUDFLARE_ACCOUNT_ID:'acct',CLOUDFLARE_STREAM_API_TOKEN:'test'}
 t.after(()=>DB.db.close())
 await ensureTables(DB)
 const input='a'.repeat(32)
 DB.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,app_username,status,wallet_address,primary_nft_name);
 INSERT INTO employees VALUES(1,'Admin','admin','ACTIVE','wallet',''),(2,'Creator','creator','ACTIVE','other','');
 INSERT INTO creator_stream_channels(employee_id,live_input_uid) VALUES(2,'${input}');
 CREATE TABLE maxi_notifications(employee_id,notification_type,title,body,target_type)`)
 const h={requireManager:()=>({employee_id:1}),requireSession:()=>({employee_id:2}),readJson:r=>r.json(),securityRateLimit(){},json:d=>d}
 const call=(body,path='/admin/stream/hq')=>{
  const url=new URL('https://test'+path)
  return handleCreatorStreamRoute(new Request(url,{method:body?'POST':'GET',body:JSON.stringify(body)}),url,env,{},h)
 }
 const row={employee_id:2,live_input_uid:input,status:'ready'}
 return {DB,env,h,call,row}
}
test('owner only, explicit confirmation and revision checks, no keys',async t=>{
 const {h,call,row}=await setup(t)
 assert.ok(!JSON.stringify(await call()).includes(row.live_input_uid))
 const limit={owner:2,action:'limit',minutes:20,revision:0}
 await assert.rejects(call(limit),{status:400})
 await assert.rejects(call({...limit,confirm:true,minutes:-1}),{status:400})
 await call({...limit,confirm:true})
 await assert.rejects(call({...limit,confirm:true}),{status:409})
 h.requireManager=()=>{throw Object.assign(Error(),{status:403})}
 await assert.rejects(call(),{status:403})
 await assert.rejects(call({...limit,confirm:true,revision:1}),{status:403})
})
test('global pause disables provider, blocks saved credential requests and preserves individual holds',async t=>{
 const {call,DB}=await setup(t)
 const hits=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  hits.push([opts.method,JSON.parse(opts.body)])
  return Response.json({success:true,result:{enabled:false}})
 })
 const action=(owner,action,revision)=>call({owner,action,revision,confirm:true})
 await action(0,'pause',0)
 assert.deepEqual(hits,[['PUT',{enabled:false}]])
 assert.equal((await call()).channels[0].status,'blocked')
 await assert.rejects(call(undefined,'/stream/creator/channel/credentials'),{status:403})
 await action(2,'pause',0)
 await action(0,'release',1)
 assert.ok(await held(DB,2))
 await action(2,'release',1)
 assert.ok(!await held(DB,2))
 assert.equal(hits.length,1)
})
test('live samples count once per minute, mark gaps and pause only at the configured duration',async t=>{
 const {env,call,row}=await setup(t)
 let n=8,stops=0
 t.mock.method(globalThis,'fetch',async url=>Response.json({liveViewers:n}))
 const minute=Date.UTC(2026,11,15,12)/60000
 t.mock.method(Date,'now',()=>minute*60000)
 const live=[{status:{state:'live-inprogress'},created:new Date((minute-2)*60000).toISOString()}]
 const run=m=>sampleChannel(env,row,live,()=>stops++,m)
 await call({owner:2,action:'limit',minutes:2,revision:0,confirm:true})
 await run(minute-1);await run(minute-1)
 assert.equal(stops,0)
 n=null
 await run(minute)
 const view=await call()
 assert.equal(view.channels[0].hold,'limit')
 assert.equal(stops,1)
 assert.equal(view.total.delivered,8)
 assert.equal(view.total.missing,1)
})
test('storage alerts cross, suppress repeats, rearm, and never notify other creators',async t=>{
 const {DB,env,call}=await setup(t)
 let clock=Date.now()
 t.mock.method(Date,'now',()=>++clock)
 for(const used of [699,700,711,800,900,901,680,700]){
  await storageSample(env,{totalStorageMinutes:used,totalStorageMinutesLimit:1000},'wallet',async()=>{})
 }
 const rows=DB.db.prepare('SELECT employee_id,title FROM maxi_notifications').all()
 assert.deepEqual(rows.map(r=>r.employee_id),[1,1,1,1])
 assert.deepEqual(rows.map(r=>r.title.match(/[0-9]+/)[0]),['70','80','90','70'])
 assert.equal((await call()).storage.used,700)
})
