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
 CREATE TABLE studio_entries(hub,created,closed);
 CREATE TABLE studio_members(hub,member,visible,created);
 CREATE TABLE token_claims(id,asset,applicant,profile,state);
 CREATE TABLE employees(id,display_name,is_public,status);`)
 // D1-style binding including repeated ?1 slots
 const db={prepare(s){let args=[]
 const slots=[];s=s.replace(/\?(\d+)/g,(_,n)=>{slots.push(+n-1);return '?'})
 const st=sql.prepare(s)
 return {bind(...a){args=slots.length?slots.map(i=>a[i]):a;return this},first(){return st.get(...args)},run(){return st.run(...args)},all(){return {results:st.all(...args)}}}},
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
