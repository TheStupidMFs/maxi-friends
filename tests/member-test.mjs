import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {shift} from '../backend/shift.js'
import {readFileSync} from 'node:fs'
const key=readFileSync(new URL('../backend/monthly-preview.js',import.meta.url),'utf8').match(/const tester='([^']+)'/)[1]
function client(){
 const DB=memory(),env={DB,PLUS_CHECKOUT:'closed'}
 DB.db.exec("CREATE TABLE mf_logins(kind,subject,account); CREATE TABLE attendance(owner); CREATE TABLE maxi_floor_posts(body)")
 DB.prepare("INSERT INTO mf_logins VALUES('email',?,'member:test')").bind(key).run()
 const session={employee_id:25,account_type:'builder',wallet_address:'member:test'}
 let revision=0,day='2026-12-20'
 async function call(b){
 const r=await shift({method:b?'POST':'GET'},{pathname:'/shift/member-test'},env,{},{
 json:x=>x,readJson:()=>({revision,...b}),requireSession:()=>session,securityRateLimit:()=>{},pacificDate:()=>day})
 revision=r.revision;return r
 }
 return {DB,env,session,call,next:()=>day='2026-12-21',tier:tier=>call({action:'tier',tier})}
}
test('Only verified private tester can enter or change tiers',async()=>{
 const {call,env,session,tier}=client()
 session.employee_id=24;await assert.rejects(call(),{status:403})
 session.employee_id=25;session.wallet_address='member:other';await assert.rejects(tier('plus'),{status:403})
 session.wallet_address='member:test';env.PLUS_CHECKOUT='open';await assert.rejects(call(),{status:403})
})
test('Guest cannot write, free can post and interact without Bucks',async()=>{
 const {call,tier,DB}=client()
 await tier('guest')
 for(const action of ['post','reply','punch','claim','toggle','alert'])await assert.rejects(call({action}),{status:403})
 await tier('free')
 for(const action of ['punch','desk','style'])await assert.rejects(call({action}),{status:403})
 const {state}=await call({action:'post',body:'Question?',poll:['A','B']})
 const id=state.posts[0].id
 await call({action:'vote',choice:0,id})
 await call({action:'like',id});await call({action:'reply',text:'A!',id})
 assert.equal((await call()).state.posts[0].vote,0)
 assert.equal((await call()).state.balance,0)
 assert.equal(DB.prepare('SELECT count(*) n FROM maxi_floor_posts').first().n,0)
})
test('Daily rewards never stack or change existing funds',async()=>{
 for(const [k,v] of Object.entries({plus:50,nft1:50,nft3:65,nft5:80,nft10:100})){
 const {call,tier,next,DB}=client()
 await tier(k);assert.equal((await call({action:'punch'})).state.balance,v)
 await tier('free');await assert.rejects(call({action:'punch'}),{status:403})
 assert.equal((await call()).state.balance,v)
 await tier('plus');await assert.rejects(call({action:'punch'}),{status:409})
 next();assert.equal((await call({action:'punch'})).state.balance,v+50)
 for(const table of ['attendance','shift_ledger'])assert.equal(DB.prepare('SELECT count(*) n FROM '+table).first().n,0)
 }
})
test('24 hour limits, duplicates, invalid images, tier spoofing and stale writes',async()=>{
 const {call}=client(),post=body=>call({action:'post',body})
 await assert.rejects(post('https://example.com'),{status:403})
 await assert.rejects(call({action:'post',image:'data:text/html;base64,YQ=='}),{status:400})
 await assert.rejects(call({action:'punch',tier:'plus'}),{status:403})
 await post('First. Great day!')
 await assert.rejects(post('first. great DAY!'),{status:409})
 for(let i=0;i<4;i++)await post('post '+i)
 await assert.rejects(post('sixth'),{status:429})
 await assert.rejects(call({action:'reset',revision:0}),{status:409})
 assert.equal((await call({action:'reset'})).state.count,0)
})
test('Free market limits, private claim and premium schedule',async()=>{
 const {call,tier}=client()
 for(const coin of ['SOL','BTC','ETH'])await call({action:'watch',coin})
 await assert.rejects(call({action:'watch',coin:'AVAX'}),{status:403})
 assert.equal((await call({action:'claim'})).state.claim,4999)
 const post={action:'post',body:'Later',when:Date.now()+60000}
 await assert.rejects(call(post),{status:403})
 await tier('plus');await call(post);await call({action:'watch',coin:'AVAX'})
 assert.equal((await call()).state.watch.length,4)
})
test('Guest view conceals private entries, switching back restores them',async()=>{
 const {call,tier}=client()
 await tier('plus');await call({action:'punch'})
 await call({action:'holding',coin:'SOL',value:3})
 const guest=await tier('guest')
 assert.deepEqual(guest.state.holdings,{})
 assert.equal(guest.state.balance,0)
 const free=await tier('free')
 assert.equal(free.state.balance,50)
 assert.equal(free.state.holdings.SOL,3)
})
test('First day restrictions expire, moderation stays private',async()=>{
 const {DB,call}=client()
 const now=(await call()).state
 now.started-=86400001;now.count=5
 DB.prepare('UPDATE mf_member_test_v1 SET content=?').bind(JSON.stringify(now)).run()
 await call({action:'post',body:'https://example.org'})
 const reported=await call({action:'report',id:'sample'})
 assert.equal(reported.state.posts.at(-1).reported,true)
 assert.ok((await call({action:'block',id:'sample'})).state.flags.includes('blocked'))
})

test('Free posting pause and peer rehearsal never affect the public Floor',async()=>{
 const {call,DB,tier}=client()
 const id=(await call({action:'post',body:'Testing privately'})).state.posts[0].id
 const peer=()=>call({action:'studio',id})
 const first=await peer()
 assert.deepEqual((await peer()).state.posts[0].studio,first.state.posts[0].studio)
 await call({action:'toggle',item:'blocked'})
 await assert.rejects(peer(),{status:404})
 assert.equal((await call()).state.posts[0].studio,undefined)
 await call({action:'toggle',item:'blocked'})
 assert.equal((await call()).state.posts[0].studio.liked,true)
 await call({action:'pauseFloor',paused:true})
 await assert.rejects(call({action:'post',body:'paused'}),{status:403})
 await tier('nft1')
 await call({action:'post',body:'holder post'})
 await tier('plus')
 await call({action:'post',body:'subscriber post'})
 await tier('free')
 await call({action:'pauseFloor',paused:false})
 await call({action:'post',body:'back on'})
 assert.equal(DB.db.prepare('SELECT count(*) n FROM maxi_floor_posts').get().n,0)
})
