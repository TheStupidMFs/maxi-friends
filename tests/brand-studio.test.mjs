import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'
import {desk} from '../backend/desk.js'
import {brandStudio} from '../backend/brand-studio.js'
import {pack,refine,reminder,suggestions} from '../studio/create.js'
const kit={name:'Fooly',bio:'Founder',link:'https://maxifriends.com',color:'#112244',voice:'Direct',audience:'artists',projects:'work',wins:'a launch'}
function setup(t){
 const {DB}=fixture(),db=DB.db
 t.after(()=>db.close())
 db.exec(`ALTER TABLE employees ADD COLUMN created_at TEXT;
 ALTER TABLE employees ADD COLUMN app_username TEXT;
 ALTER TABLE employees ADD COLUMN bio TEXT;
 CREATE TABLE maxi_floor_posts(id,employee_id,created_at,status,body,team_id);
 INSERT INTO maxi_floor_posts VALUES(1,1,CURRENT_TIMESTAMP,'active','my work',NULL),(2,2,CURRENT_TIMESTAMP,'active','other',NULL),(3,1,CURRENT_TIMESTAMP,'deleted','removed',NULL);
 CREATE TABLE maxi_floor_likes(post_id); INSERT INTO maxi_floor_likes VALUES(1);
 CREATE TABLE mf_floor_replies(post_id); INSERT INTO mf_floor_replies VALUES(2);
 CREATE TABLE mf_links(lo,hi,sender,created); INSERT INTO mf_links VALUES(1,2,2,unixepoch()*1000);
 CREATE TABLE maxi_people_follows(target_employee_id,created_at); INSERT INTO maxi_people_follows VALUES(1,CURRENT_TIMESTAMP);`)
 const call=(id,b,holder=id===1,path='studio')=>desk({method:b?'POST':'GET'},new URL('https://localhost/desk/'+path),{DB},{},{
  requireSession:()=>({employee_id:id,wallet_address:holder?'wallet-'+id:'member:'+id}),securityRateLimit(){},ownedNfts:()=>holder?[{}]:[],json:x=>x,readJson:()=>b})
 return {call,db,DB}
}
test('free limits hold across simultaneous requests and caller-supplied tiers, with UTC rollover',async t=>{
 const {call,db}=setup(t)
 const make={action:'generate',limit:999,premium:true,owner:1}
 const results=await Promise.allSettled(Array.from({length:10},()=>call(2,make)))
 assert.equal(results.filter(r=>r.status==='fulfilled').length,3)
 assert.ok(results.filter(r=>r.status==='rejected').every(r=>r.reason.status===429))
 assert.equal((await call(2)).used,3)
 assert.equal((await call(1)).used,0)
 await call(2,{action:'clear',version:0})
 await assert.rejects(call(2,make),{status:429})
 db.exec("UPDATE mf_brand_studio SET period='2000-01'")
 assert.equal((await call(2,make)).used,1)
})
test('premium allowance is capped and downgrade never grants another free allowance',async t=>{
 const {call,DB}=setup(t)
 for(let i=1;i<=30;i++)assert.equal((await call(1,{action:'generate'})).used,i)
 await assert.rejects(call(1,{action:'generate'}),{status:429})
 await assert.rejects(call(1,{action:'generate'},false),{status:429})
 const plus=await brandStudio({db:DB,id:2,holder:false,active:true,write:false,ok:x=>x})
 assert.equal(plus.limit,30)
 assert.equal(plus.premium,true)
})
test('brand kit and weekly drafts are private, versioned and erasable after expiry',async t=>{
 const {call}=setup(t)
 const save={action:'save',version:0,kit,plan:[{day:'2026-12-22',body:'Private'}]}
 await assert.rejects(call(2,save),{status:403})
 for(const bad of [{link:'javascript:alert(1)'},{logo:'data:image/svg+xml,test'},{bio:'x'.repeat(281)}])await assert.rejects(call(1,{...save,kit:{...kit,...bad}}),{status:400})
 await assert.rejects(call(1,{...save,plan:Array(8).fill({})}),{status:400})
 assert.equal((await call(1,save)).version,1)
 await assert.rejects(call(1,save),{status:409})
 const r=await call(1)
 assert.equal(r.kit.name,kit.name)
 assert.equal(r.plan[0].body,'Private')
 assert.deepEqual(r.posts.map(v=>v.body),['my work'])
 assert.equal(r.posts[0].likes,1)
 assert.equal(r.requests,1)
 assert.equal(r.followers.week,1)
 assert.equal((await call(2,undefined,true)).kit,null)
 assert.equal((await call(1,undefined,false)).kit,undefined)
 await call(1,{action:'clear',version:1},false)
 assert.equal((await call(1)).kit,null)
})
test('signed-in opens count public destinations only without storing viewer identities',async t=>{
 const {call,db}=setup(t)
 for(const [kind,target] of [['profile',1],['post',1],['post',3],['profile',2],['profile',3]])await call(2,{action:'unused',kind,target},false,'visit')
 assert.deepEqual({...((await call(1)).opens)},{profiles:1,posts:1})
 assert.equal(db.prepare('SELECT COUNT(*) n FROM mf_studio_visits').get().n,1)
})
test('six channel drafts and seven planning prompts stay local',async t=>{
 t.mock.method(globalThis,'fetch',()=>assert.fail('remote generation'))
 const drafts=pack('Space on Sunday',4,kit)
 assert.equal(new Set(drafts).size,6)
 assert.ok(drafts.every(d=>d.includes('Space on Sunday')&&d.length<=800))
 assert.equal(suggestions(kit,[]).length,7)
 assert.ok(!reminder('2026-12-23','Hello\nEND:VEVENT').includes('\nEND:VEVENT\r\nEND:VEVENT'))
 let closed=false
 assert.equal(await refine({create:async()=>({prompt:async()=>'Revised',destroy:()=>{closed=true}})},'Text',kit),'Revised')
 assert.ok(closed)
})
