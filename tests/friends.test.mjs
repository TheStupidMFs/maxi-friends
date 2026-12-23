import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import test from 'node:test'
import {friendsActivity,friendsTeams,friendsInstall,friendsLive,friendsGrant} from '../backend/friends.js'
function setup(){
 const sql=new DatabaseSync(':memory:')
 sql.exec(`CREATE TABLE maxi_floor_posts(id,employee_id,body,status,created_at);
 CREATE TABLE mf_floor_replies(post_id,employee_id,body,created_at);
 CREATE TABLE mf_links(lo,hi,state,created);
 CREATE TABLE studio_hubs(hub,symbol,mission);
 CREATE TABLE studio_entries(id,hub,created,closed);
 CREATE TABLE studio_members(hub,member,visible,created);
 CREATE TABLE token_claims(id,asset,applicant,profile,state);
 CREATE TABLE employees(id,display_name,is_public,status);`)
 // D1-style binding including repeated ?1 slots
 const db={prepare(s){let args=[]
 const slots=[];s=s.replace(/\?(\d+)/g,(_,n)=>{slots.push(+n-1);return '?'})
 const st=sql.prepare(s)
 return {bind(...a){args=slots.length?slots.map(i=>a[i]):a;return this},first(){return st.get(...args)},run(){return st.run(...args)},all(){const results=st.all(...args);return {results,meta:{changes:sql.prepare('SELECT changes() n').get().n}}}}},
 batch(ops){sql.exec('BEGIN');try{const r=ops.map(o=>o.all());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}}
 return {db,sql}
}
test('Points persist without granting free members Bucks or retroactive credit',async()=>{
 const {db,sql}=setup();await friendsInstall(db)
 const award=(k,n,ok)=>friendsGrant(db,1,'today',[[k,n]],ok)
 await award('post',10,false);await award('post',10,true)
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM shift_ledger').get().n,0)
 await Promise.all([award('live',100,true),award('live',100,true)])
 await friendsGrant(db,1,'today',[['record',50],['all',70],['extra',10]],true)
 assert.equal(sql.prepare('SELECT sum(amount) n FROM shift_ledger').get().n,200)
 assert.equal(sql.prepare('SELECT sum(xp) n FROM friends_points').get().n,240)
})
test('Daily rotation, completed recording and verified engagement credit once',async()=>{
 const {db,sql}=setup()
 sql.exec(`INSERT INTO maxi_floor_posts VALUES(1,1,printf('%050d',1),'active','2024-12-22 19:00:00'),(2,2,'hi','active','2024-12-22 16:00:00');
 INSERT INTO mf_floor_replies VALUES(1,2,'yes','2024-12-22 19:01:00'),(2,1,printf('%050d',1),'2024-12-22 19:00:00');
 INSERT INTO mf_links VALUES(1,2,'accepted',1798000000000);`)
 const env={DB:db,WORLD:{idFromName:x=>x,get:()=>({fetch:()=>({json:()=>({completedAt:Date.parse('2024-12-22T20:00Z')})})})}}
 const sync=()=>friendsActivity(env,1,'2024-12-22',()=>true,true)
 assert.equal((await sync()).tasks.filter(t=>t.done).length,3)
 assert.equal((await sync()).bucks,125)
 assert.equal((await friendsActivity({DB:db},3,'2024-12-22',()=>false)).xp,0)
})
test('Stream samples deduplicate and require audience, duration and offline transition',async()=>{
 const {db,sql}=setup()
 for(const id of [1,2,3,4]){
 const tick=(i,on)=>friendsLive(db,id,on?1:null,60000*i,id===2?0:1,'d',()=>true)
 const n=id===3?29:id===4?60:30
 for(let i=1;i<=n;i++){await tick(i,true);await tick(i,true)}
 assert.equal(sql.prepare('SELECT count(*) n FROM shift_ledger WHERE owner=?').get(id).n,0)
 await tick(n+1,false);await tick(n+2,false)
 }
 assert.deepEqual(sql.prepare('SELECT amount FROM shift_ledger ORDER BY owner').all().map(x=>x.amount),[50,100])
})
test('Public team rankings honor claim, profile and passport visibility',async()=>{
 const {db,sql}=setup()
 sql.exec(`INSERT INTO employees VALUES(1,'Owner',1,'ACTIVE'),(2,'Private',0,'ACTIVE'),(3,'Hidden',1,'ACTIVE');
 INSERT INTO token_claims VALUES(1,'sol:abc',1,'{}','approved'),(2,'sandbox:abc',1,'{}','approved'),(3,'sol:xyz',2,'{}','approved'),(4,'sol:def',1,'{}','pending');
 INSERT INTO studio_members VALUES(1,1,1,1),(1,2,1,1),(1,3,0,1);`)
 const a=await friendsTeams(db,3,x=>x)
 assert.equal(a.length,1);assert.equal(a[0].joined,1);assert.deepEqual(a[0].leaders.map(x=>x.member),[1])
})
test('Podcast metering runs only on request and stops after the verified award',async()=>{
 const {db}=setup()
 let reads=0
 const env={DB:db,WORLD:{idFromName:n=>n,get:()=>({fetch:async()=>{reads++;return Response.json({completedAt:Date.parse('2024-12-22T20:00Z')})}})}}
 const sync=flag=>friendsActivity(env,7,'2024-12-22',()=>true,flag)
 assert.equal((await sync(false)).xp,0)
 assert.equal(reads,0)
 assert.equal((await sync(true)).bucks,50)
 assert.equal((await sync(true)).xp,50)
 assert.equal(reads,1)
})

import {attendance} from '../backend/attendance.js'
import {creditFeed,saveCredit} from '../backend/clip-credit.js'
import {floorContent} from '../floor-content.js'
import {crosspost} from '../crosspost.js'
import {sampleChannel} from '../backend/live-hq.js'
import {friendsSample} from '../backend/friends.js'
import {readFileSync} from 'node:fs'
test('Attendance requires approved owner, active event, unexpired code and prior RSVP',async()=>{
 const {db,sql}=setup()
 sql.exec(`ALTER TABLE studio_entries ADD COLUMN starts;
 ALTER TABLE studio_entries ADD COLUMN kind;
 CREATE TABLE studio_activity(hub,member,kind,item,day,hits);
 INSERT INTO employees VALUES(1,'Owner',1,'ACTIVE'),(2,'Member',1,'ACTIVE'),(3,'Free',1,'ACTIVE');
 INSERT INTO studio_entries VALUES(9,1,0,0,1000,'Event'),(10,1,0,0,1000,'Event');
 INSERT INTO token_claims VALUES(1,'sol:abc',1,'{}','approved');
 INSERT INTO studio_activity VALUES(1,2,'rsvp',9,0,1),(1,2,'rsvp',10,0,1);`)
 const check=(id,code,now=2000,item=9,day='d')=>attendance(db,id,{action:code?'attend':'host',code,hub:1,item},day,()=>id===2,now)
 await assert.rejects(check(1,null,999))
 await assert.rejects(check(2))
 const {code}=await check(1)
 assert.equal((await check(1)).code,code)
 await assert.rejects(check(1,code))
 await assert.rejects(check(3,code))
 await assert.rejects(check(2,'WRONG'))
 await assert.rejects(check(2,code,602000))
 assert.equal((await check(2,code)).credited,true)
 assert.equal((await check(2,code,3000,9,'d2')).credited,false)
 assert.equal((await check(2,(await check(1,null,2000,10)).code,3000,10)).credited,false)
 sql.exec("INSERT INTO studio_activity VALUES(1,3,'rsvp',9,0,1)")
 assert.equal((await check(3,code)).credited,true)
 assert.deepEqual(sql.prepare('SELECT owner,amount FROM shift_ledger').all().map(r=>[r.owner,r.amount]),[[2,25]])
 sql.exec("UPDATE token_claims SET asset='sandbox:sol:abc'")
 await assert.rejects(check(1))
})
test('Clip tag uses verified streamer, survives archive expiry and honors blocks',async()=>{
 const {db,sql}=setup()
 const mediaUrl='https://maxifriends.com/live/clip/?id='+'a'.repeat(32)+'.0.15'
 sql.exec(`CREATE TABLE mf_clip_shares(link,host);CREATE TABLE world_social(player,peer,state);
 ALTER TABLE employees ADD COLUMN app_username;
 ALTER TABLE maxi_floor_posts ADD COLUMN media_url;
 INSERT INTO employees VALUES(2,'Streamer',1,'ACTIVE','icyeuro');
 INSERT INTO mf_clip_shares VALUES('${mediaUrl}',2);
 INSERT INTO maxi_floor_posts VALUES(8,1,'Clipped from @wrong · 15s','active',1,'${mediaUrl}');`)
 const get=async()=>{const rows=sql.prepare('SELECT * FROM maxi_floor_posts').all();await creditFeed(db,rows,5);return rows[0]}
 const h=(tag,p,text)=>({href:p.href,text})
 const row=await get()
 const p=floorContent(h,{...row,mediaUrl,body:row.body+'\nTOO STUPID'})
 assert.deepEqual(p[1],{href:'/people/2',text:'@icyeuro'})
 assert.equal(p.at(-1),'\nTOO STUPID')
 await saveCredit(db,8,9,mediaUrl) // second credit cannot replace the recovered original
 sql.exec('DELETE FROM mf_clip_shares')
 assert.equal((await get()).clipCreator.id,2)
 sql.exec("INSERT INTO world_social VALUES(2,5,'block')")
 assert.equal((await get()).clipCreator,undefined)
})
test('Cross-posts share only public titles and canonical links under the same session',async()=>{
 let sent=[]
 const run=(source,session='me')=>crosspost((p,b)=>sent.push([p,b.body]),{title:'Test',asset:'sol:abc',ticker:'$A',body:'secret',...source},session,()=>'me')
 for(const kind of ['News','Event','Roadmap','Podcast'])await run({kind,id:'a'.repeat(36)})
 assert.equal(sent.length,4)
 for(const [path,body] of sent){
  assert.equal(path,'/floor/posts');assert.ok(!body.includes('secret'))
  assert.match(floorContent((_,p)=>p.href,{body}).at(-1),/^https:\/\/maxifriends\.com\//)
 }
 await assert.rejects(run({kind:'News',sandbox:true}))
 await assert.rejects(run({kind:'News'},'changed'))
 assert.equal(sent.length,4)
})
test('Stream sampling through HQ and reward settlement credits a public broadcast once',async t=>{
 const {db,sql}=setup(),env={DB:db}
 sql.exec("ALTER TABLE employees ADD COLUMN wallet_address; INSERT INTO employees VALUES(1,'Host',1,'ACTIVE','member:1')")
 const row={employee_id:1,approval:'approved',audience:'Everyone'}
 t.mock.method(globalThis,'fetch',async()=>Response.json({liveViewers:2}))
 for(let i=0;i<62;i++){
  const videos=i<60?[{status:{state:'live-inprogress'},created:new Date(600000).toISOString()}]:[]
  await sampleChannel(env,row,videos,()=>{},10+i)
  await friendsSample(env,row,videos,10+i,'d',()=>[],()=>({active:true}))
 }
 assert.deepEqual(sql.prepare('SELECT amount FROM shift_ledger').all().map(r=>r.amount),[100])
})
test('Podcast host recording signal and room finish settle once at 15 minutes, never for a short take',async t=>{
 // Load just the room class so no Cloudflare bindings or external billing are needed.
 const source=readFileSync(new URL('../backend/podcast.js',import.meta.url),'utf8')
 const {PodcastRoom}=await import('data:text/javascript,'+encodeURIComponent(source.slice(source.indexOf('const month='))))
 const {db,sql}=setup()
 const room=new PodcastRoom({exec:(s,...args)=>sql.prepare(s).all(...args)})
 let now=Date.parse('2024-12-22T18:00:00Z')
 t.mock.method(Date,'now',()=>now)
 const env={DB:db,WORLD:{idFromName:n=>n,get:()=>({fetch:(url,init)=>room.fetch(new Request(url,init))})}}
 const sync=()=>friendsActivity(env,1,'2024-12-22',()=>true,true)
 for(const duration of [899999,900000]){
  assert.ok(room.start(now));room.friendsAt=0
  room.signal('host',{}, {type:'record'})
  now+=duration
  room.signal('host',{}, {type:'end'})
  assert.equal((await sync()).bucks,duration<900000?0:50)
 }
 assert.equal((await sync()).bucks,50)
})
test('Ongoing broadcast at launch gets only pre-meter minutes, once on completion',async()=>{
 const {db,sql}=setup()
 const launch=Date.UTC(2026,11,23,3,13)
 for(const id of [1,2,3,4,5]){
  const start=id===2?launch:launch-41*60000-45000
  const first=launch+(id===3?8*60000:0)
  const tick=(i,on)=>friendsLive(db,id,on?start:null,first+i*60000,id===4?0:1,'day',()=>id!==5)
  for(let i=0;i<22;i++)await tick(i,true)
  assert.equal(sql.prepare('SELECT ticks FROM friends_live WHERE owner=?').get(id).ticks,22)
  assert.equal(sql.prepare('SELECT count(*) n FROM shift_ledger WHERE owner=?').get(id).n,0)
  await tick(22,false);await tick(23,false)
 }
 assert.deepEqual(sql.prepare('SELECT owner,amount FROM shift_ledger').all().map(x=>[x.owner,x.amount]),[[1,100]])
 assert.equal(sql.prepare('SELECT count(*) n FROM friends_points').get().n,2)
})
