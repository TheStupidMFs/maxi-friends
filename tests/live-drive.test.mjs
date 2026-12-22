import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {driveControl,processDrive,reserveDrive} from '../backend/live-drive.js'
import {maintainStreams} from '../backend/live-only.js'
const input='a'.repeat(32),video='b'.repeat(32),other='c'.repeat(32)
const upload='https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size&upload_id=single-file'
const channel={employee_id:7,live_input_uid:input,status:'ready',approval:'approved'}
function init(t){
 const DB=memory(),env={DB,CLOUDFLARE_STREAM_API_TOKEN:'unit-token',CLOUDFLARE_ACCOUNT_ID:'test'}
 t.after(()=>DB.db.close())
 DB.db.exec(`CREATE TABLE creator_stream_channels(employee_id,live_input_uid,status);
 INSERT INTO creator_stream_channels VALUES(7,'${input}','ready');
 CREATE TABLE creator_stream_access(employee_id,status);INSERT INTO creator_stream_access VALUES(7,'approved');
 CREATE TABLE employees(id,display_name);CREATE TABLE creator_stream_profiles(employee_id,title,notification_message,audience);`)
 const api=(body,id=7)=>driveControl({method:body?'POST':'GET'},env,{
  requireSession:()=>({employee_id:id}),securityRateLimit:()=>{},approvedInput:()=>input,
  httpError:(s,m)=>Error(m),readJson:()=>body,json:r=>r})
 const row=()=>DB.prepare('SELECT * FROM mf_live_drive WHERE owner=7').first()
 return {env,DB,api,row,arm:()=>api({action:'arm',upload})}
}
const done=()=>({uid:video,created:new Date(Date.now()+500).toISOString(),status:{state:'ready'},liveInput:input})
test('Drive save is one-shot, encrypted and cancellable only by its owner',async t=>{
 const {api,row,arm}=init(t)
 await assert.rejects(api({action:'arm',upload:upload.replace('googleapis.com','googleapis.com.example.org')}))
 const state=await arm()
 assert.equal(state.state,'armed')
 assert(!row().secret.includes('single-file'))
 assert(!JSON.stringify(state).includes('secret'))
 await assert.rejects(arm())
 await assert.rejects(api({action:'cancel',job:state.job},8))
 assert.equal((await api({action:'cancel',job:state.job})).state,'cancelled')
 assert.equal(row().secret,null)
})
test('only the next stream waits for Drive, cleanup resumes after confirmed upload',async t=>{
 const {env,arm,row,DB}=init(t)
 await arm()
 const v=done(),old={...v,uid:other,created:new Date(Date.now()-90000).toISOString()}
 const deleted=[],puts=[]
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(url===upload){puts.push(await new Response(o.body).text());return Response.json({id:'ok',size:'4'})}
  if(url.endsWith('.mp4'))return new Response('data',{headers:{'Content-Length':4,'Content-Type':'video/mp4'}})
  if(o.method==='DELETE'){deleted.push(url.split('/').pop());return new Response(null,{status:204})}
  return Response.json({success:true,result:url.endsWith('/videos')?[v,old].filter(x=>!deleted.includes(x.uid)):url.endsWith('/downloads')?{default:{status:'ready'}}:url.endsWith(other)?old:v})
 })
 await reserveDrive(DB,channel,[old,{...v,status:{state:'live-inprogress'}}])
 assert.equal(row().state,'recording')
 await maintainStreams(env,1)
 assert.deepEqual(deleted,[other])
 await Promise.all([processDrive(env),processDrive(env)])
 assert.deepEqual(puts,['data'])
 assert.equal(row().state,'saved')
 assert.equal(row().secret,null)
 await maintainStreams(env,2)
 assert.deepEqual(deleted,[other,video])
})
test('interruption resumes with confirmed byte offset and rejects wrong input',async t=>{
 const {env,arm,row,DB}=init(t)
 await arm()
 const v=done()
 assert.equal(await reserveDrive(DB,channel,[{...v,liveInput:other}]),undefined)
 await reserveDrive(DB,channel,[v])
 let sends=0
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(url===upload){
   if(o.headers['Content-Range']==='bytes */4')return new Response(null,{status:308,headers:{Range:'bytes=0-1'}})
   sends++
   if(sends===1)return new Response(null,{status:503})
   assert.equal(await new Response(o.body).text(),'ta')
   return Response.json({id:'done',size:'4'})
  }
  if(url.endsWith('.mp4')){
   if(o.headers.Range==='bytes=2-')return new Response('ta',{status:206,headers:{'Content-Length':2,'Content-Type':'video/mp4','content-range':'bytes 2-3/4'}})
   return new Response('data',{headers:{'Content-Length':4,'Content-Type':'video/mp4'}})
  }
  return Response.json({success:true,result:url.endsWith('/downloads')?{default:{status:'ready'}}:v})
 })
 await processDrive(env)
 assert.equal(row().state,'uploading')
 DB.db.exec('UPDATE mf_live_drive SET lease=0')
 await processDrive(env)
 assert.equal(row().state,'saved')
 assert.equal(sends,2)
})
test('failed or unused saves expire and release temporary storage',async t=>{
 const {env,DB,row,arm}=init(t)
 for(const state of ['expired','failed']){
  await arm()
  if(state==='failed')await reserveDrive(DB,channel,[done()])
  DB.db.exec('UPDATE mf_live_drive SET until_ms=0')
  await processDrive(env)
  assert.equal(row().state,state)
  assert.equal(row().secret,null)
 }
})
