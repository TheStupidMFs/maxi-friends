import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../backend/worker.js'
import {memory} from './memory-db.js'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const DB=memory(),env={DB,HELIUS_API_KEY:'offline',PLUS_CHECKOUT:'closed'}

DB.db.exec("CREATE TABLE employees(id INTEGER PRIMARY KEY,account_type TEXT,status TEXT,wallet_address TEXT,display_name TEXT,app_username TEXT,is_public INTEGER,primary_nft_name TEXT,primary_nft_image TEXT,employee_number TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP); CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY, employee_id INTEGER,wallet_address TEXT,token_hash TEXT,expires_at TEXT,last_seen_at TEXT);CREATE TABLE api_rate_limits(bucket,key_hash,window_start,hits,updated_at,primary key(bucket,key_hash));CREATE TABLE mf_logins(kind,subject,account); CREATE TABLE attendance(employee_id,clock_in_date,xp_earned,primary key(employee_id,clock_in_date));CREATE TABLE employee_stats(employee_id primary key,total_clock_ins,last_clock_in_date,updated_at)")
for(const [id,kind,handle] of [[25,'builder','punch'],[26,'builder','other'],[27,'nft_holder','holder'],[28,'nft_holder','manager'],[29,'builder','googleUser']]){
const wallet=kind==='builder'?'member:'+id:'wallet'+id
DB.prepare("insert into employees(id,account_type,status,wallet_address,display_name,app_username,is_public,primary_nft_name) values(?,?,'ACTIVE',?,?,?,1,?)").bind(id,kind,wallet,handle,handle,id===28?'Stupid MF #0':'').run()
DB.prepare("insert into employee_sessions(id,employee_id,wallet_address,token_hash,expires_at) values(?,?,?,?,'2099-01-01')").bind(id,id,wallet,createHash('sha256').update('fixture'+id).digest('hex')).run()}
const key=readFileSync(new URL('../backend/monthly-preview.js',import.meta.url),'utf8').match(/const tester='([^']+)'/)[1]
DB.prepare("INSERT INTO mf_logins VALUES('email',?,'member:25'),('email','other','member:26'),('google','verified-google','member:29')").bind(key).run()
async function call(id,path,b){
const r=await worker.fetch(new Request('https://example.test'+path,{method:b?'POST':'GET',headers:{'CF-Connecting-IP':'192.0.2.'+id,'Content-Type':'application/json',Origin:'https://maxifriends.com',...(id?{Authorization:'Bearer fixture'+id}:{})},body:b?JSON.stringify(b):undefined}),env,{waitUntil(){}})
const j=await r.json()
assert.ok(r.status<500,path+' '+j.error)
return {...j,code:r.status}}
const p='/floor/posts',preview='/shift/member-test',control='/admin/floor-switch',reply='/floor/comments'
const count=(sql,...args)=>DB.db.prepare('SELECT COUNT(*) n FROM '+sql).get(...args).n
const status=async(id,path,body,code)=>{
 const r=await call(id,path,body)
 assert.equal(r.code,code,path+' '+(r.error||''))
 return r
}
test('Private Floor and staged public release',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('No live requests in this test')})
 const vars=JSON.parse(readFileSync(new URL('../backend/wrangler.jsonc',import.meta.url))).vars
 assert.ok(['open','private'].includes(vars.FLOOR_EMAIL_RELEASE))
 // Exercise both policies independently of which one is being deployed.
 Object.assign(env,vars,{FLOOR_EMAIL_RELEASE:'private',FLOOR_EMAIL_PAUSED:'no'})
 await t.test('Private post never enters the feed or sends alerts, including while paused',async()=>{
  await status(0,p,undefined,200)
  await status(0,p,{body:'no'},401)
  await status(26,preview,undefined,403)
  await status(26,preview,{action:'post',revision:0,body:'no'},403)
  await status(25,p,{body:'no'},403)
  await status(29,p,{body:'private mode'},403)
  await status(26,p,{body:'no',verified:true},403)
  const act=(revision,action,extra={},code=200)=>status(25,preview,{revision,action,...extra},code)
  await act(0,'post',{body:'private @other'})
  await act(1,'pauseFloor',{paused:true})
  await act(2,'post',{body:'try again'},403)
  await act(2,'tier',{tier:'plus'})
  await act(3,'post',{body:'premium'})
  await act(4,'tier',{tier:'free'})
  await act(5,'pauseFloor',{paused:false})
  await act(6,'block',{id:'sample'})
  await act(7,'reply',{id:'sample',text:'blocked'},404)
  assert.equal((await call(25,preview)).state.posts.length,2)
  assert.equal(count('maxi_floor_posts'),0)
  assert.deepEqual((await call(26,p)).items,[])
  if(count("sqlite_master WHERE name='maxi_notifications'"))assert.equal(count('maxi_notifications'),0)
 })
 await t.test('Owner-only pause cannot release posting. Stale writes fail.',async()=>{
  await status(26,control,{paused:false,revision:0},403)
  await status(28,control,{paused:true,revision:0},200)
  await status(28,control,{paused:false,revision:0},409)
  await status(28,control,{paused:false,revision:1},200)
  await status(26,p,{body:'still private'},403)
 })
 DB.db.exec('DELETE FROM api_rate_limits')
 env.FLOOR_EMAIL_RELEASE='open'
 await t.test('Google posting uses verified identities, follows the pause and stays separate from Punch',async()=>{
  assert.equal((await status(29,'/shift/state',undefined,200)).emailFloor,'open')
  await status(29,preview,undefined,403)
  await status(29,p,{body:'https://example.org'},403)
  const {id}=await status(29,p,{body:'Hello from Google'},201)
  const [item]=(await status(26,p+'?postId='+id,undefined,200)).items
  assert.equal(item.authorEmployeeId,29)
  await status(29,p,{body:'hello from google'},409)
  await status(26,reply,{postId:id,body:'Welcome'},201)
  await status(29,p+'/delete',{postId:id},200)
  DB.db.exec("UPDATE mf_logins SET kind='unknown' WHERE account='member:29'")
  await status(29,p,{body:'Unverified',verified:true,kind:'google'},403)
  DB.db.exec("UPDATE mf_logins SET kind='google' WHERE account='member:29'")
 })
 await t.test('Verified email originals, first-day checks and protected pause',async()=>{
  DB.db.exec("UPDATE mf_logins SET kind='other' WHERE account='member:26'")
  await status(26,p,{verified:true,body:'no'},403)
  DB.db.exec("UPDATE mf_logins SET kind='email' WHERE account='member:26'")
  await status(26,p,{body:'https://example.org'},403)
  await status(26,p,{body:'image',mediaDataUrl:'invalid'},400)
  await status(26,p,{body:'private',action:'post',revision:0},400)
  await status(26,p,{body:'Hello Floor'},201)
  await status(26,p,{body:'hello  FLOOR'},409)
  await status(28,control,{paused:true,revision:2},200)
  await status(26,p,{body:'no',plus:true},403)
  assert.equal((await status(29,'/shift/state',undefined,200)).emailFloor,'paused')
  await status(29,p,{body:'Cannot post under pause'},403)
  await status(27,p,{body:'Holder post'},201)
  await status(28,control,{paused:false,revision:3},200)
  for(let i=0;i<4;i++)await status(26,p,{body:'Post '+i},201)
  await status(26,p,{body:'over daily limit'},429)
 })
 DB.db.exec('DELETE FROM api_rate_limits')
 const body='News for @other'
 await status(26,'/discovery/follow',{targetEmployeeId:27,following:true,notifications:true},200)
 const {id:postId}=await status(27,p,{body},201)
 await t.test('A public email post reaches the second account without leaking private history',async()=>{
  const items=(await status(25,p,undefined,200)).items
  const published=items.find(item=>item.body==='Hello Floor')
  assert.equal(published.authorEmployeeId,26)
  for(const viewer of [0,25,26,27]){
   const feed=(await status(viewer,p,undefined,200)).items
   assert.ok(feed.some(item=>item.id===published.id))
   assert.ok(!feed.some(item=>item.body==='private @other'||item.body==='premium'))
  }
  await status(25,reply,{postId:published.id,body:'Second account reply'},201)
  assert.equal((await call(26,reply+'?postId='+published.id)).items[0].authorEmployeeId,25)
  assert.equal(count("maxi_notifications WHERE employee_id=26 AND target_id=? AND notification_type='floor_reply'",published.id),1)
  await status(26,p+'/delete',{postId:published.id},200)
  assert.deepEqual((await call(25,p+'?postId='+published.id)).items,[])
 })
 await t.test('Following, likes, reposts and replies deliver one alert each',async()=>{
  assert.equal((await call(26,p+'?following=1')).items[0].id,postId)
  const alerts=kind=>count('maxi_notifications WHERE notification_type=? AND target_id=?',kind,postId)
  assert.equal(alerts('mention'),1)
  DB.db.exec("INSERT INTO maxi_notification_preferences(employee_id,team_level) VALUES(27,'all')")
  for(const [route,field] of [['like','liked'],['repost','reposted']]){
   const react=()=>status(26,'/floor/'+route,{postId,[field]:true},200)
   await Promise.all([react(),react()])
   assert.equal(alerts('floor_'+route),1)
  }
  await status(26,'/floor/bookmark',{postId,saved:true},200)
  const results=await Promise.all([1,2].map(()=>call(26,reply,{body:'Hi @holder',postId})))
  assert.deepEqual(results.map(r=>r.code).sort(),[201,409])
  assert.equal(alerts('floor_reply'),1)
  assert.equal(alerts('mention'),1)
 })
 await t.test('Both block directions hide posts, replies and mentions',async()=>{
  for(const [a,b] of [[26,27],[27,26]]){
   await status(a,'/floor/blocks',{peer:b,blocked:true},200)
   assert.equal((await call(a,'/floor/blocks')).items[0].peer,b)
   await status(b,'/floor/blocks',{peer:a,blocked:false},200)
   for(const filter of ['','&following=1'])assert.deepEqual((await call(26,p+'?postId='+postId+filter)).items,[])
   await status(26,reply,{postId,body:'blocked'},404)
   await status(26,'/floor/like',{postId,liked:true},404)
   await status(26,'/floor/repost',{postId,reposted:true},404)
   await status(26,reply+'?postId='+postId,undefined,404)
   assert.equal((await call(27,reply+'?postId='+postId)).items.length,0)
   assert.equal((await call(27,p+'?postId='+postId)).items[0].commentCount,0)
   const before=count('maxi_notifications')
   await status(27,p,{body:'blocked @other '+a},201)
   assert.equal(count('maxi_notifications'),before)
   await status(a,'/floor/blocks',{peer:b,blocked:false},200)
  }
 })
 await t.test('Reporting, removal, restoration and author-only deletion',async()=>{
  const action='/admin/moderation/action'
  await status(26,p+'/delete',{postId},403)
  await status(26,'/floor/report',{postId,reason:'spam'},200)
  await status(28,action,{eventId:1,action:'remove',reason:'Test removal'},200)
  assert.deepEqual((await call(0,p+'?postId='+postId)).items,[])
  const restore={targetType:'floor_post',targetId:postId,action:'restore',reason:'Test restore'}
  await status(28,action,restore,200)
  await status(27,p+'/delete',{postId},200)
  await status(28,action,restore,409)
 })

 await t.test('Configured rollout matches both the composer and publishing permission',async()=>{
  Object.assign(env,vars)
  const isOpen=vars.FLOOR_EMAIL_RELEASE==='open'&&vars.FLOOR_EMAIL_PAUSED!=='yes'
  const shift=await status(26,'/shift/state',undefined,200)
  assert.equal(shift.emailFloor,isOpen?'open':vars.FLOOR_EMAIL_RELEASE==='private'?'closed':'paused')
  DB.db.exec("UPDATE employees SET created_at=datetime('now','-2 days') WHERE id=26")
  await status(26,p,{body:'Configured mode rehearsal'},isOpen?201:403)
  await status(29,p,{body:'Configured Google rehearsal'},isOpen?201:403)
 })
})
