import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'
function start(t){
 const {DB,call,state}=fixture(),db=DB.db
 t.after(()=>db.close())
 db.exec(`ALTER TABLE employees ADD COLUMN app_username TEXT;
 UPDATE employees SET app_username='member'||id;
 CREATE TABLE maxi_floor_posts(id INTEGER PRIMARY KEY,employee_id,status,team_id,body);
 INSERT INTO maxi_floor_posts VALUES(3,1,'active',NULL,'My latest update'),(4,1,'deleted',NULL,'removed'),(5,2,'active',NULL,'competitor'),(6,1,'active',2,'team');
 CREATE TABLE creator_stream_channels(employee_id,live_input_uid,status);
 CREATE TABLE creator_stream_access(employee_id,status);
 CREATE TABLE creator_stream_profiles(employee_id,audience,title);
 INSERT INTO creator_stream_channels VALUES(1,'1234567890abcdef1234567890abcdef','ready');
 INSERT INTO creator_stream_access VALUES(1,'approved');
 INSERT INTO creator_stream_profiles VALUES(1,'Everyone','Showcase');
 CREATE TABLE token_claims(id INTEGER PRIMARY KEY,applicant,asset,state);
 INSERT INTO token_claims VALUES(9,1,'solana:sample','approved'),(10,1,'sandbox:test','approved'),(11,2,'solana:other','approved');
 CREATE TABLE shift_ledger(owner INTEGER,entry TEXT,amount INTEGER,day TEXT,created INTEGER,PRIMARY KEY(owner,entry));
 INSERT INTO shift_ledger VALUES(1,'punch/day',200,'today',0);`)
 const choices=async()=>(await call(1,'bucks?view=targets')).options
 const promote=(option)=>call(1,'bucks',{action:'promote',cost:75,handle:'member1',target:option.key,label:option.label,confirm:true,day:state.day})
 const show=()=>call(2,'bucks?view=spotlight')
 return {db,call,choices,promote,show}
}
test('Promotion menu and actual purchase enforce author, approval, visibility and price',async t=>{
 const {db,call,choices,promote,show}=start(t)
 const offers=await choices()
 assert.deepEqual(offers.map(o=>o.key),['post/3','stream/1234567890abcdef1234567890abcdef','community/9'])
 for(const key of ['post/4','post/5','post/6','community/10','community/11','https://example.org','__proto__/3'])await assert.rejects(promote({key}))
 assert.equal((await call(1,'bucks')).balance,200)
 await promote(offers[0])
 assert.equal((await show()).destination.url,'/?post=3&thread=1')
 assert.equal((await call(1,'bucks')).balance,125)
 db.exec("UPDATE maxi_floor_posts SET status='deleted' WHERE id=3")
 assert.equal((await show()).creator,null)
})
test('Removed channels and revoked claims stop showing, blocked tips fail',async t=>{
 const {db,call,choices,promote,show}=start(t)
 const [,channel,community]=await choices()
 await promote(channel)
 assert.equal((await show()).destination.url,'/live/?channel=1234567890abcdef1234567890abcdef')
 db.exec("UPDATE creator_stream_profiles SET audience='Members'")
 assert.equal((await show()).creator,null)
 db.exec('UPDATE mf_buck_spots SET expires=0')
 await promote(community)
 assert.equal((await show()).destination.url,'/c/token/?asset=solana%3Asample')
 assert.equal((await call(2,'bucks?view=tip&person=1')).handle,'member1')
 db.exec("UPDATE token_claims SET state='revoked'")
 assert.equal((await show()).creator,null)
 db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 await assert.rejects(call(2,'bucks?view=tip&person=1'))
})
