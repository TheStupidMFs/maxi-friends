import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {roles,listingFields} from '../backend/network-roles.js'
function setup(){
 const db=new DatabaseSync(':memory:')
 db.exec(`CREATE TABLE employees(id,display_name,is_public,status);
 INSERT INTO employees VALUES(1,'Crew',1,'ACTIVE'),(2,'Hidden',0,'ACTIVE'),(3,'Gone',1,'OFF');
 CREATE TABLE maxi_jobs(id,employee_id,title,project_name,category,brief,compensation_type,compensation_amount,compensation_detail,closes_at,opportunity_kind,status);
 INSERT INTO maxi_jobs VALUES(7,1,'Editor','Team','Creative','Video','OTHER','','Budget',NULL,'Job','open');
 CREATE TABLE maxi_job_applications(job_id,employee_id,note);
 INSERT INTO maxi_job_applications VALUES(7,5,'PRIVATE');`)
 return {db,rows:async(sql,...args)=>db.prepare(sql).all(...args)}
}
test('Network counts interest without exposing applications and skips closed or expired roles',async()=>{
 const {db,rows}=setup()
 const [j]=await roles(rows,5,'video')
 assert.equal(j.applicants,1)
 assert.equal(j.applied,1)
 assert.equal((await roles(rows,0,''))[0].applied,0)
 assert.ok(!JSON.stringify(j).includes('PRIVATE'))
 db.exec("UPDATE maxi_jobs SET closes_at=1")
 assert.deepEqual(await roles(rows,0,''),[])
 db.exec("UPDATE maxi_jobs SET closes_at=NULL,status='closed'")
 assert.deepEqual(await roles(rows,0,''),[])
})
test('Community roles require an active public manager and approved production claim',async()=>{
 const {db,rows}=setup()
 db.exec(`CREATE TABLE token_claims(id,asset,applicant,profile,state);
 CREATE TABLE studio_hubs(hub,symbol);
 INSERT INTO studio_hubs VALUES(1,'SAME'),(2,'SAME');`)
 const add=db.prepare("INSERT INTO token_claims VALUES(?,?,?,?,?)")
 for(const [i,asset,owner,state] of [[1,'solana:AAA',1],[2,'solana:BBB',1],[3,'sandbox:AAA',1],[4,'solana:CCC',2],[5,'solana:DDD',3],[6,'solana:EEE',1,'pending']]){
  add.run(i,asset,owner,JSON.stringify({jobs:[{title:'Host',details:'Podcast'}],bio:'unrelated'}),state||'approved')
 }
 assert.deepEqual((await roles(rows,0,'same')).map(j=>j.asset),['solana:BBB','solana:AAA'])
 assert.equal((await roles(rows,0,'podcast')).length,2)
 assert.equal((await roles(rows,0,'unrelated')).length,0)
 db.exec('DROP TABLE studio_hubs')
 assert.equal((await roles(rows,0,'host')).length,2)
})
test('Legacy posts keep default settings and invalid deadlines are rejected',()=>{
 assert.deepEqual(listingFields({}),{deadline:null,kind:'Job'})
 for(const deadline of [0,1,10,'20',NaN,Infinity,1e14])assert.throws(()=>listingFields({deadline},10),{status:400})
 assert.equal(listingFields({deadline:12,kind:'Sponsorship'},10).kind,'Sponsorship')
 assert.equal(listingFields({kind:'Community role'}).kind,'Job')
})
