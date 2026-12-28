import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {installLive} from '../backend/live-hq.js'
import {reviewInput,playback,settings,authorizeView,risk,reserve,shieldTick} from '../backend/stream-shield.js'
const input='a'.repeat(32),video='b'.repeat(32),ip='192.0.2.1'
const req=new Request('https://example.com',{headers:{Origin:'https://maxifriends.com','CF-Connecting-IP':ip}})
const h={securityRateLimit(){},readJson:()=>({input})}
async function setup(t){
 const DB=memory()
 t.after(()=>DB.db.close())
 await installLive(DB)
 return {DB}
}
test('1,000 local attempts, separate signed-in capacity, expiry',async t=>{
 const {DB}=await setup(t)
 const requests=await Promise.allSettled(Array.from({length:1000},()=>reserve(DB,'guest',600000,100)))
 assert.equal(requests.filter(r=>r.status==='fulfilled').length,100)
 assert.equal(requests.filter(r=>r.reason?.status===429).length,900)
 await reserve(DB,'member',600000,200)
 await reserve(DB,'guest',900000,100)
})
test('hourly and monthly controls, challenge fallback, notification deduplication',async t=>{
 const env=await setup(t),db=env.DB
 for(const [hour,level] of [[0,0],[5,1],[10,2],[15,3],[20,4]])assert.equal(risk({hour:20,month:100},{hour,month:0,viewers:0}).level,level)
 assert.equal(risk({hour:20,month:100},{hour:0,month:100,viewers:0}).level,4)
 db.db.exec("CREATE TABLE employees(id,status,wallet_address,primary_nft_name);INSERT INTO employees VALUES(1,'ACTIVE','owner',''); CREATE TABLE maxi_notifications(employee_id,notification_type,title,body,target_type);INSERT INTO live_hq_sample VALUES(1,unixepoch()*1000,1,100)")
 await assert.rejects(authorizeView(req,env,h,{}),{status:403})
 assert.deepEqual(await authorizeView(req,{...env,STREAM_TURNSTILE_SECRET:'secret',STREAM_TURNSTILE_SITE_KEY:'public'},h,{}),{challenge:'public'})
 for(let i=0;i<2;i++)await shieldTick(env,'owner',()=>{})
 assert.equal(db.prepare('SELECT count(*) n FROM maxi_notifications').first().n,1)
 const opts={confirm:true,mode:'lock',revision:0,hour:10,month:80}
 await assert.rejects(settings(db,{...opts,hour:0}),{status:400})
 await settings(db,opts)
 await assert.rejects(settings(db,opts),{status:409})
 await assert.rejects(authorizeView(req,env,h,{}),/locked/)
})
test('only reviewed offline inputs migrate, playback bound to IP and current recording',async t=>{
 const env=await setup(t),db=env.DB
 const row={employee_id:7,status:'ready',approval:'approved',live_input_uid:input}
 db.db.exec("UPDATE shield_config SET created=0;CREATE TABLE creator_stream_channels(employee_id,live_input_uid,status);CREATE TABLE creator_stream_access(employee_id,status);CREATE TABLE employees(id,status);CREATE TABLE creator_stream_profiles(employee_id,audience);INSERT INTO employees VALUES(7,'ACTIVE');INSERT INTO creator_stream_access VALUES(7,'approved')")
 db.prepare("INSERT INTO creator_stream_channels VALUES(7,?,'ready')").bind(input).run()
 let writes=0
 const cf=async(_,path,opts)=>{
  if(opts.method==='PUT'){writes++;assert.equal(JSON.parse(opts.body).recording.requireSignedURLs,true)}
  return {uid:input,defaultCreator:'7',status:'disconnected',recording:{mode:'automatic',requireSignedURLs:!!writes}}
 }
 env.STREAM={video(uid){if(uid===input)return {generateToken:()=> 'probe.test.signature'};assert.equal(uid,video);return {generateToken(o){
  assert.equal(o.accessRules[0].ip[0],ip)
  assert.equal(o.accessRules[1].action,'block')
  assert.ok(Math.abs(o.expiresAt-Date.now()/1000-300)<2)
  return 'header.test.signature'
 }}}}
 await reviewInput(env,row,[],cf)
 assert.equal(writes,0)
 db.db.exec('UPDATE shield_inputs SET at=0')
 await reviewInput(env,row,[],cf)
 assert.equal(writes,1)
 await reviewInput(env,row,[{uid:video,status:{state:'live-inprogress'},requireSignedURLs:true}],cf)
 assert.equal(writes,1)
 assert.equal((await playback(req,env,h,cf)).key,'header.test.signature')
 db.db.exec("UPDATE creator_stream_access SET status='blocked'")
 await assert.rejects(playback(req,env,h,cf),{status:404})
})
