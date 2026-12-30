import {install as installShift} from './shift.js'
import {socialTable,visible} from './floor-policy.js'

const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const ready=new WeakSet()
const jobSchema=`CREATE TABLE mf_job_bucks(
  job INTEGER PRIMARY KEY, application INTEGER NOT NULL UNIQUE,
  poster INTEGER NOT NULL, worker INTEGER NOT NULL, amount INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('reserved','cancel_requested','released','refunded')),
  requester INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL, receipt TEXT NOT NULL UNIQUE,
  CHECK(poster<>worker AND typeof(amount)='integer' AND amount>0),
  CHECK((state='cancel_requested' AND requester IS NOT NULL AND requester IN (poster,worker))
    OR (state<>'cancel_requested' AND requester IS NULL)))`
const limitedSchema=jobSchema.replace('amount>0','amount BETWEEN 5 AND 500')
const canonical=sql=>sql.replace(/\s+/g,' ').trim()
const schemaError=()=>fail(503,'Job reservations are unavailable. Please contact support.')

async function ensureAmounts(db){
  const schema=await db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='mf_job_bucks'").first()
  if(!schema?.sql)schemaError()
  const ddl=canonical(schema.sql)
  if(ddl===canonical(jobSchema))return
  // Only the known v1 table can be rebuilt. Never discard custom indexes or triggers.
  if(ddl!==canonical(limitedSchema)||await db.prepare(
    "SELECT 1 FROM sqlite_master WHERE tbl_name='mf_job_bucks' AND type IN ('index','trigger') AND sql IS NOT NULL LIMIT 1"
  ).first())schemaError()
  // D1 serializes the entire batch. Even simultaneous cold starts re-read all
  // current rows inside the transaction. No ledger debit or credit is replayed.
  const fields='job,application,poster,worker,amount,state,requester,created,updated,receipt'
  await db.batch([
    db.prepare('ALTER TABLE mf_job_bucks RENAME TO mf_job_bucks_limited'),
    db.prepare(jobSchema),
    db.prepare(`INSERT INTO mf_job_bucks(${fields}) SELECT ${fields} FROM mf_job_bucks_limited`),
    db.prepare('DROP TABLE mf_job_bucks_limited')
  ])
}

export async function installJobBucks(db){
  if(ready.has(db))return
  await installShift(db)
  await db.batch([
    socialTable,
    'CREATE TABLE IF NOT EXISTS mf_timeouts(target INTEGER PRIMARY KEY,until INTEGER)',
    jobSchema.replace('CREATE TABLE','CREATE TABLE IF NOT EXISTS')
  ].map(sql=>db.prepare(sql)))
  await ensureAmounts(db)
  ready.add(db)
}

export function jobTerms(body){
  const type=body.compensationType??'OTHER',value=body.compensationAmount??''
  if(!['MAXI BUCKS','FREE','OTHER'].includes(type))fail(410,'New paid work uses MAXI Bucks only.')
  if(type==='MAXI BUCKS'){
    if(!['string','number'].includes(typeof value)||!/^[1-9]\d*$/.test(String(value))||!Number.isSafeInteger(Number(value)))
      fail(400,'Enter a positive whole number of MAXI Bucks.')
  }else if(value!=='')fail(400,'Only MAXI Bucks jobs can have a payment amount.')
  return {type,amount:String(value)}
}

// An earlier intent may still settle. Never reinterpret an old deposit as points.
export const noJobDeposit=alias=>`${alias}.funding_status='unfunded' AND ${alias}.funded_intent_id=''
  AND NOT EXISTS(SELECT 1 FROM maxi_job_payment_intents i WHERE i.job_id=${alias}.id)`
const available=owner=>`(SELECT coalesce(sum(amount),0) FROM shift_ledger WHERE owner=${owner})`
const eligible=(poster,worker)=>`EXISTS(SELECT 1 FROM employees p JOIN employees wkr ON wkr.id=${worker}
  WHERE p.id=${poster} AND p.status='ACTIVE' AND wkr.status='ACTIVE' AND wkr.is_public=1
  AND NOT EXISTS(SELECT 1 FROM mf_timeouts t WHERE t.target IN (p.id,wkr.id) AND t.until>?)
  AND ${visible('p.id','wkr.id')})`
const confirm=body=>{
  if(body.confirm!==true||!Number.isSafeInteger(body.recipient)||!Number.isSafeInteger(body.amount)||body.amount<1)
    fail(400,'Confirm the member and amount first.')
}
const check=(result,message)=>{
  if(!result.meta.changes)fail(409,message)
}
// D1 executes the batch transactionally. A fresh, server-only receipt binds all
// writes to the winning transition. A retry cannot reuse an earlier debit or pay twice.
function ledger(db,receipt,day,now,kind){
  const toWorker=kind==='job-payout'
  return db.prepare(`INSERT INTO shift_ledger(owner,entry,amount,day,created)
    SELECT ${toWorker?'worker':'poster'},?||job,${kind==='job-hold'?'-':''}amount,?,?
    FROM mf_job_bucks WHERE receipt=?`).bind(kind+'/',day,now,receipt)
}
function setResult(db,receipt,applicationStatus,jobStatus){
  return [
    db.prepare(`UPDATE maxi_job_applications SET status=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=(SELECT application FROM mf_job_bucks WHERE receipt=?)`).bind(applicationStatus,receipt),
    db.prepare(`UPDATE maxi_jobs SET status=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=(SELECT job FROM mf_job_bucks WHERE receipt=?)`).bind(jobStatus,receipt)
  ]
}

export async function reserveJob(db,actor,id,body,day){
  confirm(body)
  await installJobBucks(db)
  const now=Date.now(),receipt=crypto.randomUUID()
  const [result]=await db.batch([
    db.prepare(`INSERT INTO mf_job_bucks(job,application,poster,worker,amount,state,created,updated,receipt)
      SELECT j.id,a.id,j.employee_id,a.employee_id,CAST(j.compensation_amount AS INTEGER),'reserved',?,?,?
      FROM maxi_jobs j JOIN maxi_job_applications a ON a.job_id=j.id
      WHERE a.id=? AND a.status IN ('pending','interested') AND j.employee_id=? AND a.employee_id=?
      AND j.employee_id<>a.employee_id AND j.status='open' AND (j.closes_at IS NULL OR j.closes_at>?)
      AND j.compensation_type='MAXI BUCKS' AND j.compensation_amount=? AND ${noJobDeposit('j')}
      AND ${eligible('j.employee_id','a.employee_id')}
      AND NOT EXISTS(SELECT 1 FROM maxi_job_applications x WHERE x.job_id=j.id AND x.status NOT IN ('interested','pending','declined'))
      AND ${available('j.employee_id')}>=CAST(j.compensation_amount AS INTEGER)
      ON CONFLICT DO NOTHING`).bind(now,now,receipt,id,actor,body.recipient,now,String(body.amount),now),
    ledger(db,receipt,day,now,'job-hold'),
    ...setResult(db,receipt,'accepted','in_progress'),
    db.prepare(`UPDATE maxi_job_applications SET status='declined',updated_at=CURRENT_TIMESTAMP
      WHERE job_id=(SELECT job FROM mf_job_bucks WHERE receipt=?) AND status IN ('pending','interested')`).bind(receipt)
  ])
  check(result,'Could not reserve MAXI Bucks. Check your balance, applicant and current job terms.')
}

export async function finishJob(db,actor,id,body,day,isWorker){
  await installJobBucks(db)
  if(isWorker){
    const submitted=await db.prepare(`UPDATE maxi_job_applications SET status='submitted',updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND employee_id=? AND status IN ('accepted','revision_requested')
      AND EXISTS(SELECT 1 FROM mf_job_bucks b WHERE b.application=maxi_job_applications.id
      AND b.state='reserved' AND b.worker=maxi_job_applications.employee_id
      AND ${visible('b.poster','b.worker')})`).bind(id,actor).run()
    check(submitted,'This work cannot be submitted. Refresh the job to see its status.')
    return 'submitted'
  }
  confirm(body)
  const now=Date.now(),receipt=crypto.randomUUID()
  const [result]=await db.batch([
    db.prepare(`UPDATE mf_job_bucks SET state='released',receipt=?,updated=?
      WHERE application=? AND poster=? AND worker=? AND amount=? AND state='reserved'
      AND EXISTS(SELECT 1 FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id
        WHERE a.id=mf_job_bucks.application AND j.id=mf_job_bucks.job AND a.status='submitted'
        AND j.employee_id=mf_job_bucks.poster AND a.employee_id=mf_job_bucks.worker
        AND j.compensation_type='MAXI BUCKS' AND j.compensation_amount=CAST(mf_job_bucks.amount AS TEXT)
        AND j.status='in_progress' AND ${noJobDeposit('j')} AND ${eligible('j.employee_id','a.employee_id')})`)
      .bind(receipt,now,id,actor,body.recipient,body.amount,now),
    ledger(db,receipt,day,now,'job-payout'),
    ...setResult(db,receipt,'paid','paid')
  ])
  check(result,'No MAXI Bucks released. Check the current delivery, recipient and amount.')
  return 'paid'
}

// Both parties retain access to cancellation after blocking. Neither can
// reclaim a reservation alone, even if the work has already been submitted.
export async function cancelJob(db,actor,id,body,day){
  const transitions={
    request:['reserved','cancel_requested','requester IS NULL'],
    withdraw:['cancel_requested','reserved','requester=?'],
    decline:['cancel_requested','reserved','requester<>?'],
    accept:['cancel_requested','refunded','requester<>?']
  }
  if(body.confirm!==true||typeof body.action!=='string'||!Object.hasOwn(transitions,body.action))
    fail(400,'Confirm a valid cancellation action.')
  await installJobBucks(db)
  const [from,to,condition]=transitions[body.action]
  const request=body.action==='request',now=Date.now(),receipt=crypto.randomUUID()
  const ops=[db.prepare(`UPDATE mf_job_bucks SET state=?,requester=?,updated=?,receipt=?
    WHERE application=? AND ? IN (poster,worker) AND state=? AND ${condition}`)
    .bind(to,request?actor:null,now,receipt,id,actor,from,...(request?[]:[actor]))]
  if(to==='refunded')ops.push(ledger(db,receipt,day,now,'refund/job'),...setResult(db,receipt,'cancelled','closed'))
  const [result]=await db.batch(ops)
  check(result,'Cancellation unavailable. Refresh the job to check its status.')
  return to
}

export async function jobDetail(db,id,actor,jobRow){
  await installJobBucks(db)
  const x=await db.prepare(`SELECT j.*,e.display_name,e.primary_nft_image,e.account_type poster_account_type,
      j.employee_id=v.id mine,a.id application_id,a.status application_status,a.note application_note,a.id IS NOT NULL applied,
      (SELECT count(*) FROM maxi_job_applications apps WHERE apps.job_id=j.id) applications,
      EXISTS(SELECT 1 FROM maxi_job_reviews r WHERE r.job_id=j.id AND r.author_employee_id=v.id) reviewed_by_me,
      b.state buck_state,b.application buck_application_id,b.requester,b.worker,
      CASE WHEN b.worker IS NOT NULL AND ${eligible('b.poster','b.worker')} THEN w.display_name END worker_name,
      CASE WHEN j.employee_id=v.id THEN ${available('j.employee_id')} END balance,
      ${visible('j.employee_id','v.id')} unblocked
    FROM maxi_jobs j JOIN employees e ON e.id=j.employee_id CROSS JOIN (SELECT ? id) v
    LEFT JOIN maxi_job_applications a ON a.job_id=j.id AND a.employee_id=v.id
    LEFT JOIN mf_job_bucks b ON b.job=j.id AND v.id IN (b.poster,b.worker)
    LEFT JOIN employees w ON w.id=b.worker
    WHERE j.id=? AND (v.id=j.employee_id OR b.application IS NOT NULL OR
      (${visible('j.employee_id','v.id')} AND (a.id IS NOT NULL OR
        (j.status='open' AND e.status='ACTIVE' AND (j.closes_at IS NULL OR j.closes_at>?)))))`)
    .bind(Date.now(),actor,id,Date.now()).first()
  if(!x)fail(404,'Work listing unavailable.')
  if(!actor||!x.unblocked)x.application_url=''
  if(!x.mine&&!['accepted','submitted','completed','revision_requested','paid','verified_paid'].includes(x.application_status))x.funded_intent_id=''
  if(!x.unblocked){x.display_name='';x.primary_nft_image=''}
  const job=jobRow(x)
  if(x.mine)job.availableBucks=Number(x.balance)
  return {...job,buckState:x.buck_state||'',buckApplicationId:x.buck_application_id||null,
    workerId:x.worker_name?x.worker:null,workerName:x.worker_name||'',
    cancelRequestedBy:x.requester?(Number(x.requester)===Number(actor)?'me':'partner'):''}
}
