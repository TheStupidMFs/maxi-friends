import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {gather,settle,runGather} from '../backend/gather.js'

function setup(){
 const db=new DatabaseSync(':memory:')
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,app_username,status,is_public,primary_nft_image);
 INSERT INTO employees VALUES(1,'A','a','ACTIVE',1,''),(2,'B','b','ACTIVE',1,''),(3,'C','c','ACTIVE',1,''),(4,'D','d','ACTIVE',0,'');
 CREATE TABLE maxi_jobs(id INTEGER PRIMARY KEY,employee_id);
 CREATE TABLE maxi_job_applications(job_id,employee_id,status);
 CREATE TABLE mf_floor_replies(post_id,employee_id,body);
 CREATE TABLE maxi_profile_avatars(employee_id);
 CREATE TABLE maxi_notifications(id INTEGER PRIMARY KEY,employee_id,notification_type,title,body,target_type,target_id,created_at DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE maxi_notification_preferences(employee_id,messages,calendar);
 CREATE TABLE maxi_people_follows(follower_employee_id,target_employee_id);
 CREATE TABLE maxi_floor_posts(id INTEGER PRIMARY KEY,employee_id,body,post_type,status DEFAULT 'active',created_at DEFAULT CURRENT_TIMESTAMP,updated_at);
 CREATE TABLE maxi_market_cache(cache_key TEXT PRIMARY KEY,payload_json TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);`)
 const DB={prepare:s=>{
   const stmt=(...v)=>({bind:stmt,run(){const r=db.prepare(s).run(...v);return {meta:{...r,last_row_id:r.lastInsertRowid}}},first:()=>db.prepare(s).get(...v),all:()=>({results:db.prepare(s).all(...v)})})
   return stmt()
 },batch(ss){db.exec('BEGIN');try{const results=ss.map(s=>s.run());db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}}
 function call(id,path,body){
  const viewer=id?{employee_id:id,account_type:id===3?'builder':'nft_holder'}:null
  return gather({method:body?'POST':'GET'},new URL('https://example.test/gather/'+path),{DB},{},{
   requireSession(){if(!viewer)throw Error('Sign in');return viewer},optionalSession:()=>viewer,readJson:()=>body,securityRateLimit(){},ensureNotificationTables(){},json:x=>x})
 }
 return {db,DB,call}
}
test('presence and availability require explicit public action, expire, and count people once',async()=>{
 const {call,db,DB}=setup()
 const asset='SOL'
 await assert.rejects(call(0,'here',{asset}),/Sign in/)
 await assert.rejects(call(4,'here',{asset}),/unavailable/)
 await assert.rejects(call(1,'here',{asset:'unknown'}))
 for(let i=0;i<2;i++)await call(1,'here',{asset})
 await call(1,'available',{mode:'Building'})
 assert.equal((await call(0,'pulse')).available.length,1)
 assert.equal((await call(0,'room?asset=SOL')).history[0].total,1)
 await call(1,'here',{asset,leave:true})
 assert.equal((await call(0,'room?asset=SOL')).here.length,0)
 db.exec('UPDATE mf_available SET until_at=0')
 await runGather({DB},{ensureNotificationTables(){}})
 assert.equal((await call(0,'pulse')).available.length,0)
})
test('handshakes are bilateral, revocable and private. Discovery credit is unique and removable',async()=>{
 const {call}=setup()
 await call(1,'handshake',{action:'send',target:2})
 await assert.rejects(call(1,'handshake',{action:'accept',target:2}))
 await call(2,'handshake',{action:'accept',target:1})
 assert.equal((await call(1,'mine')).links[0].state,'accepted')
 assert.equal((await call(0,'person?target=2')).link,null)
 await call(1,'handshake',{action:'remove',target:2})
 assert.equal((await call(2,'mine')).links.length,0)
 await assert.rejects(call(1,'credit',{asset:'BTC',target:1}))
 for(let i=0;i<2;i++)await call(1,'credit',{asset:'BTC',target:2})
 assert.equal((await call(0,'person?target=2')).credits[0].total,1)
 assert.deepEqual((await call(0,'room?asset=BTC')).lineage,[])
 await call(1,'credit',{asset:'BTC',target:2,share:true})
 assert.equal((await call(0,'room?asset=BTC')).lineage.length,1)
 await call(1,'credit',{asset:'BTC',target:0})
 assert.deepEqual((await call(0,'room?asset=BTC')).lineage,[])
 assert.equal((await call(2,'mine')).discoveries.length,0)
})
test('Floor permissions, project interest and moderation apply across every surface',async()=>{
 const {call,db}=setup()
 const payload={kind:'build',asset:'BTC',body:'Help make a film'}
 await assert.rejects(call(3,'publish',payload))
 const {post}=await call(1,'publish',payload)
 await call(3,'join',{post})
 assert.equal((await call(1,'mine')).interested[0].id,3)
 assert.equal((await call(0,'cards?ids='+post)).cards[0].total,1)
 db.exec("UPDATE maxi_floor_posts SET status='moderated'")
 assert.equal((await call(0,'pulse')).cards.length,0)
 await assert.rejects(call(2,'join',{post}))
})
test('capsule stays sealed in public and author responses, opens once and alerts only current participants',async()=>{
 const {call,db,DB}=setup()
 const due=Date.now()+130000
 const {post}=await call(1,'publish',{kind:'capsule',asset:'BTC',due,body:'surprise'})
 await call(2,'join',{post})
 await call(2,'contribute',{post,body:'secret note'})
 assert.doesNotMatch(JSON.stringify(await call(0,'pulse')),/secret note/)
 await assert.rejects(call(2,'contribute',{post,body:'second'}))
 await call(3,'join',{post})
 await call(3,'join',{post,undo:true})
 for(const p of ['room?asset=BTC','person?target=1','pulse','mine','cards?ids=1'])assert.doesNotMatch(JSON.stringify(await call(1,p)),/surprise/)
 await settle(DB,due-1)
 assert.doesNotMatch(db.prepare('SELECT body FROM maxi_floor_posts').get().body,/surprise/)
 await settle(DB,due)
 await settle(DB,due+1)
 assert.match((await call(0,'pulse')).cards[0].body,/surprise/)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM maxi_notifications').get().n,2)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM mf_floor_replies').get().n,1)
 assert.equal(db.prepare('SELECT body FROM mf_floor_replies').get().body,'secret note')
 await assert.rejects(call(3,'contribute',{post,body:'late'}))
})
test('receipts use server prices and price milestones require a subsequent fresh crossing',async()=>{
 const {call,db,DB}=setup()
 const now=Date.now()
 db.prepare('INSERT INTO maxi_market_cache(cache_key,payload_json) VALUES(?,?)').run('market-assets-v1',JSON.stringify({success:true,source:'fixture',assets:[{symbol:'BTC',priceUsd:100}],updatedAt:new Date(now).toISOString()}))
 await call(1,'publish',{kind:'receipt',asset:'BTC',body:'My take',price:800})
 const {post}=await call(1,'publish',{kind:'meet',asset:'BTC',goal:90,body:'Q&A'})
 assert.equal((await call(0,'cards?ids=1')).cards[0].price,100)
 for(const [price,quoted] of [[89,now-900000],[99,now+450000]]){
   await settle(DB,now+450000,async()=>({price,quoted}))
   assert.equal((await call(0,'cards?ids='+post)).cards[0].opened,null)
 }
 await settle(DB,now+470000,async()=>({price:89,quoted:now+470000}))
 assert.equal((await call(0,'cards?ids='+post)).cards[0].closing,89)
})
test('creator requests require opt-in and trigger once per distinct audience threshold',async()=>{
 const {call,db}=setup()
 await call(0,'creators')
 db.exec("INSERT INTO creator_stream_access(employee_id,status) VALUES(1,'approved'); INSERT INTO creator_stream_channels(employee_id,live_input_uid) VALUES(1,'channel')")
 await assert.rejects(call(2,'summon',{target:1}))
 await call(1,'summon',{action:'settings',minimum:2})
 for(const fan of [2,2,3,3])await call(fan,'summon',{target:1})
 assert.equal((await call(1,'creators')).list[0].votes,2)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM maxi_notifications').get().n,1)
 await call(1,'summon',{action:'accept'})
 assert.equal((await call(1,'creators')).list[0].votes,0)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM maxi_notifications').get().n,3)
})
test('only the host can trigger a community milestone, only once',async()=>{
 const {call,DB}=setup()
 const {post}=await call(1,'publish',{kind:'meet',trigger:'manual',body:'When the project launches',asset:'SOL'})
 await assert.rejects(call(2,'milestone',{post}))
 await call(1,'milestone',{post})
 await assert.rejects(call(1,'milestone',{post}))
 await settle(DB,Date.now()+500)
 assert.ok((await call(0,'cards?ids='+post)).cards[0].opened)
})
test('attention ignores hidden stars, moderated tags and repeated activity by the same person',async()=>{
 const {call,db}=setup()
 await call(0,'pulse')
 db.exec(`INSERT INTO maxi_market_watchlists(employee_id,symbol,is_public) VALUES(1,'SOL',1),(2,'SOL',0);
 INSERT INTO maxi_floor_posts(employee_id,body) VALUES(1,'$SOL'),(2,'$SOLANA'),(3,'$sol?')`)
 const count=async()=>(await call(0,'pulse')).hot.find(x=>x.asset==='SOL')?.total||0
 assert.equal(await count(),2)
 db.exec("UPDATE maxi_floor_posts SET status='moderated'")
 assert.equal(await count(),1)
 db.exec("UPDATE maxi_market_watchlists SET is_public=0")
 assert.equal(await count(),0)
})

test('Floor reactions are replaceable, anonymous to others and distinct from votes',async()=>{
 const {db,call}=setup()
 db.exec("INSERT INTO maxi_floor_posts(id,employee_id,body) VALUES(1,1,'Market check · $SOL'||char(10)||'Direction?'),(2,2,'hello'),(3,1,'Market check · $SOL'||char(10)||'Next?')")
 const pick=(owner,post,choice,kind='vote')=>call(owner,'reactions',{post,choice,kind})
 await assert.rejects(pick(0,1,'up'))
 await assert.rejects(pick(1,2,'up'))
 await assert.rejects(pick(1,1,'invalid'))
 await pick(1,1,'eyes','reaction')
 await pick(1,1,'deal','reaction')
 await pick(1,1,'up')
 await pick(2,1,'flat')
 assert.equal((await call(0,'outlook')).items.length,0)
 await pick(3,1,'up')
 await pick(1,3,'down')
 const m=(await call(0,'outlook')).items[0]
 assert.deepEqual([m.total,m.rising,m.flat,m.falling],[3,1,1,1])
 const a=(await call(0,'reactions?ids=1,2')).items
 assert.equal(a.length,3)
 assert.ok(a.every(r=>!r.mine&&!r.owner&&r.choice!=='eyes'))
 await pick(1,1,'','reaction')
 assert.equal((await call(1,'reactions?ids=1')).items.length,2)
 db.exec("UPDATE maxi_floor_posts SET status='deleted' WHERE id=1")
 assert.equal((await call(0,'outlook')).items.length,0)
 await assert.rejects(pick(1,1,'up'))
})

test('handshake inbox is private and repeat greetings require a connection and a 24h cooldown per direction',async()=>{
 const {call,db}=setup()
 const greet=(id,target,action='hello')=>call(id,'handshake',{target,action,context:'Network'})
 const inbox=async id=>(await call(id,'handshakes')).links
 await assert.rejects(inbox(0),/Sign in/)
 await greet(1,2,'send')
 assert.equal((await inbox(2))[0].context,'Network')
 assert.deepEqual(await inbox(3),[])
 await assert.rejects(greet(1,2),/Connect first/)
 await greet(2,1,'accept')
 await greet(1,2)
 await assert.rejects(greet(1,2),/24 hours/)
 assert.equal((await inbox(2))[0].received,(await inbox(1))[0].sent)
 await greet(2,1)
 db.exec('UPDATE mf_hellos SET created=0 WHERE sender=1')
 await greet(1,2)
 await greet(2,1,'remove')
 assert.deepEqual(await inbox(1),[])
 assert.equal(db.prepare('SELECT count(*) n FROM mf_hellos').get().n,0)
 await assert.rejects(greet(1,2),/Connect first/)
})

test('blocking either direction hides handshakes and stops new contact',async()=>{
 const {call,db}=setup()
 await call(1,'handshake',{action:'send',target:2})
 await call(2,'handshake',{action:'accept',target:1})
 db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 for(const id of [1,2]){
  assert.deepEqual((await call(id,'handshakes')).links,[])
  await assert.rejects(call(id,'person?target='+(3-id)),/unavailable/)
  await assert.rejects(call(id,'handshake',{action:'hello',target:3-id}),/unavailable/)
 }
})
test('Handshake accepts preset reasons only, visible to the recipient',async()=>{
 const {call}=setup()
 await call(1,'handshake',{target:2,action:'send',context:'Profile',reason:'Great post'})
 assert.equal((await call(2,'handshakes')).links[0].context,'Profile · Great post')
 await call(1,'handshake',{target:3,action:'send',reason:'anything else'})
 assert.equal((await call(3,'handshakes')).links[0].context,'Floor')
})
