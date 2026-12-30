import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {memory} from './memory-db.js'
import {installJobBucks} from '../backend/job-bucks.js'
import {friendsInstall} from '../backend/friends.js'

const listing={
 projectName:'Studio',title:'Edit a short',brief:'Edit our new 30-second clip.',category:'Creative',
 compensationType:'MAXI BUCKS',compensationAmount:'75'
}
const review='/jobs/applications/review',complete='/jobs/complete',cancel='/jobs/bucks/cancel'

async function fixture(t,balance=120){
 // Each Worker isolate caches its schema setup. Give each fresh DB its own isolate.
 const {default:worker}=await import('../backend/worker.js?test='+randomUUID())
 const DB=memory(),{db}=DB
 t.after(()=>db.close())
 const outbound=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected external request')})
 t.after(()=>assert.equal(outbound.mock.callCount(),0))
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,app_username TEXT,wallet_address TEXT,account_type TEXT DEFAULT 'builder',
   status TEXT DEFAULT 'ACTIVE',is_public INTEGER DEFAULT 1,x_username TEXT,primary_nft_image TEXT);
 CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,token_hash TEXT UNIQUE,employee_id INTEGER,
   wallet_address TEXT,expires_at TEXT,last_seen_at TEXT);
 CREATE TABLE activity_feed(employee_id INTEGER,type TEXT,text TEXT,created_at TEXT);
 CREATE TABLE api_rate_limits(bucket TEXT,key_hash TEXT,window_start INTEGER,hits INTEGER,updated_at TEXT,
   PRIMARY KEY(bucket,key_hash));`)
 const tokens={}
 for(const [id,name] of [[1,'Owner'],[2,'Editor'],[3,'Other']]){
  tokens[id]=randomUUID()
  const hash=createHash('sha256').update(tokens[id]).digest('hex')
  db.prepare('INSERT INTO employees(id,display_name,app_username,wallet_address) VALUES(?,?,?,?)')
   .run(id,name,name.toLowerCase(),'fixture-'+id)
  db.prepare('INSERT INTO employee_sessions(employee_id,token_hash,wallet_address,expires_at) VALUES(?,?,?,?)')
   .run(id,hash,'fixture-'+id,new Date(Date.now()+3600000).toISOString())
 }
 await friendsInstall(DB)
 db.prepare("INSERT INTO shift_ledger VALUES(1,'punch/test',?,'2026-12-01',1)").run(balance)
 const call=async(id,path,body)=>{
  const headers={'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.'+id}
  if(id)headers.Authorization='Bearer '+tokens[id]
  const req=new Request('https://site.test'+path,{headers,method:body?'POST':'GET',body:JSON.stringify(body)})
  const res=await worker.fetch(req,{DB})
  const data=await res.json()
  if(!res.ok)throw Object.assign(Error(path+' '+res.status+' '+data.error),{status:res.status})
  assert.equal(data.success,true)
  return data
 }
 const post=async(overrides={})=>(await call(1,'/jobs',{...listing,...overrides})).id
 const detail=async(id,job)=>(await call(id,'/jobs/detail?jobId='+job)).job
 const apply=async(jobId,id=2)=>{
  await call(id,'/jobs/apply',{jobId,note:'Private pitch'})
  const {items}=await call(1,'/jobs/applications')
  return items.find(x=>x.jobId===jobId&&x.applicantEmployeeId===id).id
 }
 const prepare=async(amount=75)=>{
  const job=await post({compensationAmount:String(amount)}),applicationId=await apply(job)
  const terms={applicationId,confirm:true,recipient:2,amount}
  return {job,terms,hire:{...terms,status:'accepted'}}
 }
 const ledger=()=>db.prepare("SELECT owner,entry,amount FROM shift_ledger WHERE entry NOT LIKE 'punch/%' ORDER BY rowid")
  .all().map(row=>[row.owner,row.entry,row.amount])
 const balances=()=>[1,2,3].map(id=>db.prepare('SELECT coalesce(sum(amount),0) n FROM shift_ledger WHERE owner=?').get(id).n)
 const state=job=>db.prepare('SELECT state FROM mf_job_bucks WHERE job=?').get(job)?.state
 return {DB,db,call,post,apply,detail,prepare,ledger,balances,state}
}

// A server error or throttling is never a passing negative test.
const denied=promise=>assert.rejects(promise,err=>[400,401,403,404,409,410,422].includes(err.status))

test('Network jobs use authenticated sessions and accept only positive, exact whole Bucks',async t=>{
 const {db,call,post,apply,balances}=await fixture(t)
 await assert.rejects(call(0,'/jobs',listing),{status:401})
 for(const compensationAmount of ['0','9007199254740992','5.5','1e2','-5',''])
  await denied(post({compensationAmount}))
 const jobId=await post({compensationAmount:'1'})
 await post({compensationAmount:'5000'})
 assert.equal(db.prepare('SELECT count(*) n FROM maxi_jobs').get().n,2)
 assert.deepEqual(balances(),[120,0,0])
 await denied(call(1,'/jobs/apply',{jobId}))
 await apply(jobId)
 await denied(call(2,'/jobs/apply',{jobId}))
 await denied(call(1,'/jobs/update',{jobId,...listing}))
})

test('A creator can receive one Buck and a second job covering the entire remaining balance',async t=>{
 const {call,prepare,balances,ledger}=await fixture(t,100001)
 for(const amount of [1,100000]){
  const {hire,terms}=await prepare(amount)
  await call(1,review,hire)
  await call(2,complete,{applicationId:terms.applicationId})
  await call(1,complete,terms)
  await denied(call(1,complete,terms))
 }
 const next=await prepare(1)
 await denied(call(1,review,next.hire))
 assert.deepEqual(balances(),[0,100001,0])
 assert.deepEqual(ledger().map(row=>row[2]),[-1,1,-100000,100000])
})

const cappedJobs=`CREATE TABLE IF NOT EXISTS mf_job_bucks(
      job INTEGER PRIMARY KEY, application INTEGER NOT NULL UNIQUE,
      poster INTEGER NOT NULL, worker INTEGER NOT NULL, amount INTEGER NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('reserved','cancel_requested','released','refunded')),
      requester INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL, receipt TEXT NOT NULL UNIQUE,
      CHECK(poster<>worker AND typeof(amount)='integer' AND amount BETWEEN 5 AND 500),
      CHECK((state='cancel_requested' AND requester IS NOT NULL AND requester IN (poster,worker))
        OR (state<>'cancel_requested' AND requester IS NULL)))`

test('Concurrent upgrades keep old receipts, active deliveries and pending refunds intact',async t=>{
 const {DB,db,call,balances,detail,prepare,ledger}=await fixture(t,150)
 const a=await prepare(),b=await prepare()
 db.exec(cappedJobs)
 for(const {job,terms:{applicationId}} of [a,b]){
  db.prepare("UPDATE maxi_jobs SET status='in_progress' WHERE id=?").run(job)
  db.prepare("UPDATE maxi_job_applications SET status='accepted' WHERE id=?").run(applicationId)
  db.prepare("INSERT INTO shift_ledger VALUES(1,?,-75,'2026-12-01',2)").run('job-hold/'+job)
  db.prepare("INSERT INTO mf_job_bucks VALUES(?,?,1,2,75,?,?,2,3,?)")
    .run(job,applicationId,job===a.job?'reserved':'cancel_requested',job===a.job?null:1,'old-'+job)
 }
 db.exec(`INSERT INTO mf_job_bucks VALUES
 (500,500,3,2,40,'released',NULL,1,2,'done'),(501,501,3,2,40,'refunded',NULL,1,2,'cancelled')`)
 const reservations=()=>db.prepare('SELECT * FROM mf_job_bucks ORDER BY job').all()
 const before=reservations(),entries=ledger()
 await Promise.all([installJobBucks(DB),installJobBucks({...DB})])
 assert.deepEqual(reservations(),before)
 assert.deepEqual(ledger(),entries)
 assert.equal((await detail(2,b.job)).cancelRequestedBy,'partner')
 await call(2,complete,{applicationId:a.terms.applicationId})
 await call(1,complete,a.terms)
 await call(2,cancel,{applicationId:b.terms.applicationId,action:'accept',confirm:true})
 assert.deepEqual(balances(),[75,75,0])
 const next=await prepare(1)
 await call(1,review,next.hire)
 assert.deepEqual(balances(),[74,75,0])
})

test('Unknown schemas are left intact and failed upgrades roll back all reservation changes',async t=>{
 const DB=memory(),{db}=DB
 t.after(()=>db.close())
 db.exec(cappedJobs.replace('receipt TEXT','extra TEXT, receipt TEXT'))
 await assert.rejects(installJobBucks(DB),{status:503})
 assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name='mf_job_bucks'").get().sql,/extra TEXT/)
 db.exec('DROP TABLE mf_job_bucks')
 db.exec(cappedJobs)
 db.exec("INSERT INTO mf_job_bucks VALUES(12,13,1,2,75,'reserved',NULL,1,2,'prior')")
 const before=db.prepare("SELECT sql FROM sqlite_master WHERE name='mf_job_bucks'").get().sql
 const faulty={...DB,prepare:sql=>DB.prepare(sql.startsWith('DROP TABLE')?'SELECT * FROM missing_table':sql)}
 await assert.rejects(installJobBucks(faulty),/missing_table/)
 assert.equal(db.prepare("SELECT sql FROM sqlite_master WHERE name='mf_job_bucks'").get().sql,before)
 assert.equal(db.prepare("SELECT receipt FROM mf_job_bucks").get().receipt,'prior')
 assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name='mf_job_bucks_limited'").get(),undefined)
 await installJobBucks(DB)
 assert.equal(db.prepare("SELECT receipt FROM mf_job_bucks").get().receipt,'prior')
 // Once current, even a fresh isolate does not try rebuilding the table again.
 await installJobBucks(faulty)
})

test('New listings and edits reject crypto terms, while unpaid listings remain usable',async t=>{
 const {call,post,apply,ledger}=await fixture(t)
 for(const compensationType of ['USDC','TOKEN DEAL','FREE','OTHER'])await denied(post({compensationType}))
 const jobId=await post({compensationType:'FREE',compensationAmount:''})
 await post({compensationType:'OTHER',compensationAmount:''})
 await denied(call(1,'/jobs/update',{...listing,jobId,compensationType:'USDC'}))
 const applicationId=await apply(jobId)
 await call(1,review,{applicationId,status:'accepted'})
 await call(2,complete,{applicationId})
 await call(1,complete,{applicationId})
 assert.deepEqual(ledger(),[])
})

test('Only the poster can select an applicant. Declines, blocks and stale confirmations never spend Bucks',async t=>{
 const {call,db,apply,prepare,ledger,detail}=await fixture(t)
 const {job,terms,hire}=await prepare()
 const other=await apply(job,3)
 await denied(call(0,review,hire))
 await denied(call(2,review,hire))
 await denied(call(3,review,hire))
 await denied(call(3,review,{applicationId:terms.applicationId,status:'declined'}))
 await call(1,review,{applicationId:other,status:'declined'})
 await denied(call(1,review,{...hire,applicationId:other,recipient:3}))
 for(const invalid of [{confirm:false},{recipient:3},{amount:70},{amount:0}]){
  await denied(call(1,review,{...hire,...invalid}))
 }
 assert.equal((await detail(2,job)).applicationStatus,'interested')
 db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 await denied(call(1,review,hire))
 assert.deepEqual(ledger(),[])
 db.exec('DELETE FROM world_social')
 await call(1,review,hire)
 assert.deepEqual(ledger(),[[1,'job-hold/'+job,-75]])
})

test('An unfunded hire fails cleanly. Concurrent hires cannot overdraw the shared balance',async t=>{
 const {db,call,balances,prepare,ledger,detail}=await fixture(t,74)
 const a=await prepare(),b=await prepare()
 await denied(call(1,review,a.hire))
 assert.deepEqual(ledger(),[])
 assert.equal((await detail(2,a.job)).applicationStatus,'interested')
 db.exec("INSERT INTO shift_ledger VALUES(1,'punch/next',1,'2026-12-02',2)")
 const attempts=await Promise.allSettled([call(1,review,a.hire),call(1,review,b.hire)])
 assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1)
 assert.equal(attempts.find(r=>r.status==='rejected').reason.status,409)
 assert.deepEqual(balances(),[0,0,0])
 assert.equal(ledger().length,1)
 assert.equal(db.prepare("SELECT count(*) n FROM mf_job_bucks WHERE state='reserved'").get().n,1)
 assert.equal(db.prepare("SELECT count(*) n FROM maxi_job_applications WHERE status='accepted'").get().n,1)
})

test('One job reserves once and pays only the selected member after submission and confirmed approval',async t=>{
 const {db,call,prepare,apply,detail,balances,ledger}=await fixture(t)
 const {job,terms,hire}=await prepare()
 const other=await apply(job,3)
 const {applicationId}=terms
 const before=await detail(1,job)
 assert.equal(before.compensationType,'MAXI BUCKS')
 assert.equal(before.compensationAmount,'75')
 assert.equal(before.mine,true)
 assert.equal(before.availableBucks,120)
 assert.equal(before.buckState,'')
 const publicView=await detail(0,job)
 assert.equal(publicView.availableBucks,undefined)
 assert.equal(publicView.applicationNote,'')
 assert.equal((await detail(2,job)).availableBucks,undefined)
 assert.deepEqual(ledger(),[])
 await call(1,review,hire)
 const held=await detail(1,job)
 assert.equal(held.buckState,'reserved')
 assert.equal(held.workerName,'Editor')
 assert.equal(held.workerId,2)
 assert.equal(held.buckApplicationId,applicationId)
 assert.equal(held.availableBucks,45)
 const assigned=await detail(2,job)
 assert.equal(assigned.applicationId,applicationId)
 assert.equal(assigned.applicationStatus,'accepted')
 assert.equal(assigned.buckState,'reserved')
 assert.equal(assigned.mine,false)
 assert.equal(assigned.availableBucks,undefined)
 const unselected=await detail(3,job)
 assert.equal(unselected.buckState,'')
 assert.equal(unselected.workerId,null)
 assert.equal(unselected.availableBucks,undefined)
 await denied(call(1,review,hire))
 await denied(call(1,review,{...hire,applicationId:other,recipient:3}))
 await denied(call(1,'/jobs/update',{jobId:job,...listing,compensationAmount:'10'}))
 await denied(call(1,'/jobs/update',{jobId:job,status:'open'}))
 await denied(call(1,complete,terms))
 await denied(call(3,complete,{applicationId}))
 await call(2,complete,{applicationId})
 assert.equal((await detail(2,job)).applicationStatus,'submitted')
 for(const invalid of [{confirm:false},{recipient:3},{amount:70},{applicationId:other}]){
  await denied(call(1,complete,{...terms,...invalid}))
 }
 await denied(call(3,complete,terms))
 assert.deepEqual(balances(),[45,0,0])
 assert.deepEqual(ledger(),[[1,'job-hold/'+job,-75]])
 const results=await Promise.allSettled([call(1,complete,terms),call(1,complete,terms)])
 assert.ok(results.some(x=>x.status==='fulfilled'))
 for(const r of results)if(r.status==='rejected')assert.equal(r.reason.status,409)
 await denied(call(2,complete,{applicationId}))
 await denied(call(1,cancel,{applicationId,action:'request',confirm:true}))
 const paid=await detail(1,job)
 assert.equal(paid.buckState,'released')
 assert.equal(paid.status,'paid')
 assert.equal((await detail(2,job)).applicationStatus,'paid')
 assert.deepEqual(ledger(),[[1,'job-hold/'+job,-75],[2,'job-payout/'+job,75]])
 assert.deepEqual(balances(),[45,75,0])
 assert.equal(db.prepare('SELECT count(*) n FROM friends_points').get().n,0)
 assert.equal(db.prepare('SELECT count(*) n FROM maxi_job_payment_intents').get().n,0)
})

test('A cancellation needs the other party. Decline and withdraw preserve the hold, acceptance refunds exactly once',async t=>{
 const {call,prepare,detail,balances,ledger}=await fixture(t)
 const {job,terms,hire}=await prepare()
 const act=(id,action,confirm=true)=>call(id,cancel,{applicationId:terms.applicationId,action,confirm})
 await call(1,review,hire)
 await denied(act(1,'request',false))
 await denied(act(3,'request'))
 await denied(act(2,'accept'))
 await act(1,'request')
 assert.equal((await detail(1,job)).cancelRequestedBy,'me')
 assert.equal((await detail(2,job)).cancelRequestedBy,'partner')
 assert.equal((await detail(2,job)).buckState,'cancel_requested')
 await denied(act(1,'accept'))
 await denied(act(2,'withdraw'))
 await denied(act(3,'accept'))
 await act(2,'decline')
 assert.equal((await detail(2,job)).buckState,'reserved')
 await act(2,'request')
 await act(2,'withdraw')
 assert.equal((await detail(1,job)).cancelRequestedBy,'')
 assert.deepEqual(balances(),[45,0,0])
 await act(2,'request')
 await denied(act(1,'accept',false))
 await act(1,'accept')
 await denied(act(1,'accept'))
 await denied(call(1,complete,terms))
 await denied(call(2,complete,{applicationId:terms.applicationId}))
 assert.equal((await detail(1,job)).buckState,'refunded')
 assert.deepEqual(ledger(),[[1,'job-hold/'+job,-75],[1,'refund/job/'+job,75]])
 assert.deepEqual(balances(),[120,0,0])
})

test('Blocking after submission stops payout while both parties retain cancellation access',async t=>{
 const {db,call,prepare,detail,balances}=await fixture(t)
 const {job,hire,terms}=await prepare()
 const {applicationId}=terms
 await call(1,review,hire)
 await call(2,complete,{applicationId})
 db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 await denied(call(1,complete,terms))
 assert.deepEqual(balances(),[45,0,0])
 assert.equal((await detail(1,job)).workerName,'')
 await call(1,cancel,{applicationId,action:'request',confirm:true})
 await call(2,cancel,{applicationId,action:'accept',confirm:true})
 assert.deepEqual(balances(),[120,0,0])
})

test('A failed ledger insert rolls back the reservation or payout and the same action can retry',async t=>{
 const {db,call,prepare,detail,state,balances,ledger}=await fixture(t)
 const {job,hire,terms}=await prepare()
 const failWrite=()=>db.exec("CREATE TRIGGER stop BEFORE INSERT ON shift_ledger BEGIN SELECT RAISE(ABORT,'fixture'); END")
 const retry=()=>db.exec('DROP TRIGGER stop')
 t.mock.method(console,'error',()=>{})
 failWrite()
 await assert.rejects(call(1,review,hire),{status:500})
 assert.equal(state(job),undefined)
 assert.equal((await detail(2,job)).applicationStatus,'interested')
 assert.deepEqual(ledger(),[])
 retry()
 await call(1,review,hire)
 await call(2,complete,{applicationId:terms.applicationId})
 failWrite()
 await assert.rejects(call(1,complete,terms),{status:500})
 assert.equal(state(job),'reserved')
 assert.equal((await detail(2,job)).applicationStatus,'submitted')
 assert.deepEqual(balances(),[45,0,0])
 retry()
 await call(1,complete,terms)
 assert.deepEqual(balances(),[45,75,0])
})

test('A historical deposit intent or funding status prevents conversion and cannot be paid again in Bucks',async t=>{
 const {db,call,prepare,detail,ledger}=await fixture(t)
 const a=await prepare(),b=await prepare()
 db.prepare(`INSERT INTO maxi_job_payment_intents
   (id,job_id,employer_employee_id,builder_pay_raw,platform_fee_raw,total_raw,status)
   VALUES('old-quote',?,1,'5000000','0','5000000','expired')`).run(a.job)
 db.prepare("UPDATE maxi_jobs SET funding_status='funded' WHERE id=?").run(b.job)
 for(const {job,hire} of [a,b]){
  await denied(call(1,review,hire))
  db.prepare("UPDATE maxi_jobs SET compensation_type='USDC',compensation_amount='5' WHERE id=?").run(job)
  await denied(call(1,'/jobs/update',{jobId:job,...listing}))
  const old=await detail(1,job)
  assert.equal(old.compensationType,'USDC')
  assert.equal(old.compensationAmount,'5')
 }
 assert.deepEqual(ledger(),[])
 assert.equal(db.prepare('SELECT status FROM maxi_job_payment_intents').get().status,'expired')
})

test('Stale clients cannot start x402 funding or prepare USDC bonuses',async t=>{
 const {call,ledger}=await fixture(t)
 for(const body of [undefined,{}])
  await assert.rejects(call(1,'/jobs/x402/wallet',body),{status:410})
 await assert.rejects(call(1,'/ore/prepare',{kind:'bonus'}),{status:410})
 const cfg=await call(1,'/jobs/x402/config')
 assert.equal(cfg.enabled,false)
 assert.equal(cfg.configured,false)
 assert.deepEqual(ledger(),[])
})
