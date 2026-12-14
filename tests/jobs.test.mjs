import test from 'node:test'
import assert from 'node:assert/strict'
import {reserve,finish,recordAndSend,credit} from '../backend/job-ledger.js'
import {memory} from './memory-db.js'
const release={job:1,intent:'q',kind:'release',employee:2,wallet:'recipient',amount:100,actor:1}
const tx={signature:'signed',wire:'bytes',lastValidBlockHeight:100}
function setup(){
 const db=memory()
 db.db.exec(`CREATE TABLE maxi_jobs(id INTEGER PRIMARY KEY,funding_status,funded_intent_id,status,updated_at);
 INSERT INTO maxi_jobs VALUES(1,'funded','q','open',null);
 CREATE TABLE maxi_job_applications(job_id,employee_id,status,updated_at);
 INSERT INTO maxi_job_applications VALUES(1,2,'completed',null);
 CREATE TABLE maxi_job_payment_intents(id PRIMARY KEY,job_id,status,platform_fee_raw,funding_signature,payer_wallet,funding_method,settled_at,onchain_verified_at,last_error,pending_payload,updated_at);
 CREATE UNIQUE INDEX one_sig ON maxi_job_payment_intents(funding_signature) WHERE funding_signature<>'';
 INSERT INTO maxi_job_payment_intents(id,job_id,status,platform_fee_raw,funding_signature) VALUES('q',1,'funded','3','sig');
 CREATE TABLE maxi_job_payouts(id INTEGER PRIMARY KEY,job_id,intent_id,kind,to_employee_id,to_wallet,amount_raw,status,initiated_by,tx_signature DEFAULT '',last_valid_block_height,updated_at,error);`)
 const current=()=>db.prepare('SELECT * FROM maxi_job_payouts ORDER BY id DESC LIMIT 1').first()
 const state=()=>db.prepare('SELECT funding_status FROM maxi_jobs WHERE id=1').first().funding_status
 return {db,current,state}
}
test('lost RPC response keeps the signed payment and excludes refunds or another send',async()=>{
 const {db,current,state}=setup()
 const id=await reserve(db,release)
 await recordAndSend(db,id,tx,async()=>{assert.equal(current().tx_signature,'signed');throw Error('timeout')})
 assert.equal(state(),'releasing')
 await assert.rejects(reserve(db,{...release,kind:'refund'}))
 await assert.rejects(recordAndSend(db,id,tx,async()=>{}))
 const p=current()
 assert.ok(await finish(db,p,true))
 assert.equal(await finish(db,p,true),false)
 assert.equal(await finish(db,p,false),false)
 assert.equal(state(),'released')
 assert.equal(db.prepare('SELECT status FROM maxi_job_applications').first().status,'paid')
})
test('only a definitive failure reopens a payout and old results cannot reopen a retry',async()=>{
 const {db,current,state}=setup()
 await reserve(db,release)
 const old=current()
 await finish(db,old,false,'signing failed')
 assert.equal(state(),'funded')
 const id=await reserve(db,{...release,kind:'refund'})
 await finish(db,old,false)
 assert.equal(state(),'refunding')
 await recordAndSend(db,id,tx,async()=>{})
 await finish(db,current(),true)
 assert.equal(state(),'refunded')
 await assert.rejects(reserve(db,release))
})
test('reserves only earned, unclaimed fees',async()=>{
 const {db}=setup(),sweep={...release,intent:'',job:0,kind:'sweep',amount:3}
 await assert.rejects(reserve(db,sweep))
 db.db.exec("UPDATE maxi_jobs SET funding_status='released'")
 await reserve(db,sweep)
 await assert.rejects(reserve(db,sweep))
})
for(const method of ['direct-transfer','x402-v2'])test(method+' requires verification and credits a deposit once',async()=>{
 const {db,state}=setup(),direct=method.startsWith('direct')
 db.db.exec(`UPDATE maxi_jobs SET funding_status='${direct?'unfunded':'funding'}';
 UPDATE maxi_job_payment_intents SET funding_signature='',status='${direct?'quote_created':'settling'}'`)
 const save=verified=>credit(db,{id:'q',job_id:1},{verified,signature:'abc',method,payer:'payer'},'now')
 await assert.rejects(save(false))
 await save(true)
 assert.equal(state(),'funded')
 db.db.exec("UPDATE maxi_jobs SET funding_status='released'")
 await assert.rejects(save(true))
 assert.equal(state(),'released')
})
