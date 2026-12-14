// D1 batches commit or roll back as one unit. Only a recorded signature may be broadcast.
export async function reserve(db, p) {
  const {job, intent, kind, employee, wallet, amount, actor} = p
  const state = kind === 'refund' ? 'refunding' : 'releasing'
  const guards = job
    ? "EXISTS(SELECT 1 FROM maxi_jobs WHERE id=? AND funding_status='funded' AND funded_intent_id=?)"
    : `CAST(? AS INTEGER) + COALESCE((SELECT SUM(CAST(amount_raw AS INTEGER)) FROM maxi_job_payouts WHERE kind='sweep' AND status!='failed'),0)
      <= COALESCE((SELECT SUM(CAST(i.platform_fee_raw AS INTEGER)) FROM maxi_job_payment_intents i JOIN maxi_jobs j ON j.funded_intent_id=i.id WHERE j.funding_status='released'),0)`
  const ops = [db.prepare(`INSERT INTO maxi_job_payouts(job_id,intent_id,kind,to_employee_id,to_wallet,amount_raw,status,initiated_by)
    SELECT ?,?,?,?,?,?,'pending',? WHERE ${guards}
    AND NOT EXISTS(SELECT 1 FROM maxi_job_payouts WHERE job_id=? AND status IN ('pending','sent','review'))`)
    .bind(job,intent,kind,employee,wallet,String(amount),actor,...(job?[job,intent]:[String(amount)]),job)]
  if (job) ops.push(db.prepare(`UPDATE maxi_jobs SET funding_status=?,updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND funded_intent_id=? AND funding_status='funded'
    AND EXISTS(SELECT 1 FROM maxi_job_payouts WHERE job_id=? AND intent_id=? AND kind=? AND status='pending')`)
    .bind(state,job,intent,job,intent,kind))
  const [added] = await db.batch(ops)
  if (!added.meta.changes) throw Object.assign(Error('Payment already reserved or unavailable. Refresh the payment status.'),{status:409})
  return added.meta.last_row_id
}

export async function recordAndSend(db,id,tx,send) {
  if (!tx.signature || !tx.wire || !(tx.lastValidBlockHeight>0)) throw Error('Incomplete signed payment')
  const row = await db.prepare(`UPDATE maxi_job_payouts SET status='sent',tx_signature=?,last_valid_block_height=?,updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND status='pending' AND tx_signature=''`).bind(tx.signature,tx.lastValidBlockHeight,id).run()
  if (!row.meta.changes) throw Object.assign(Error('Payment is already processing.'),{status:409})
  // Lost responses must never release the reservation. Reconcile the same signature.
  await send(tx.wire).catch(()=>null)
}

export async function finish(db,p,success,error='') {
  const before = p.tx_signature ? 'sent' : 'pending'
  const after = success?'confirmed':'failed'
  const ops = [db.prepare(`UPDATE maxi_job_payouts SET status=?,error=?,updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND status=? AND tx_signature=?`).bind(after,String(error).slice(0,500),p.id,before,p.tx_signature||'')]
  if(p.job_id){
    const release = p.kind==='release'
    const next = success ? (release?'released':'refunded') : 'funded'
    const change = success ? (release ? ",status='paid'" : ",status=CASE WHEN status='open' THEN 'closed' ELSE status END") : ''
    ops.push(db.prepare(`UPDATE maxi_jobs SET funding_status=?${change},updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND funding_status=? AND funded_intent_id=? AND EXISTS(
      SELECT 1 FROM maxi_job_payouts WHERE id=? AND status=? AND job_id=maxi_jobs.id
      AND id=(SELECT MAX(id) FROM maxi_job_payouts WHERE job_id=maxi_jobs.id))`)
      .bind(next,p.job_id,release?'releasing':'refunding',p.intent_id,p.id,after))
    if(success && release) ops.push(db.prepare(`UPDATE maxi_job_applications SET status='paid',updated_at=CURRENT_TIMESTAMP
      WHERE job_id=? AND employee_id=? AND status IN ('accepted','submitted','completed')
      AND EXISTS(SELECT 1 FROM maxi_job_payouts WHERE id=? AND status='confirmed')`).bind(p.job_id,p.to_employee_id,p.id))
  }
  const [result]=await db.batch(ops)
  return !!result.meta.changes
}

export async function credit(db,intent,{signature,payer,method,verified},now) {
  const httpError=(status,message)=>Object.assign(Error(message),{status})
  if(!signature || !verified) throw httpError(409,'Deposit verification is pending.')
  const direct = method.startsWith('direct')
  const guard = direct ? "funding_status='unfunded'" : "funding_status='funding' AND (funded_intent_id='' OR funded_intent_id=maxi_job_payment_intents.id)"
  const [saved] = await db.batch([
    db.prepare(`UPDATE maxi_job_payment_intents SET status='funded',funding_signature=?,payer_wallet=?,funding_method=?,settled_at=?,onchain_verified_at=?,last_error='',pending_payload='',updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND job_id=? AND status IN ('settling','quote_created','expired') AND funding_signature=''
      AND EXISTS(SELECT 1 FROM maxi_jobs WHERE id=? AND ${guard})`)
      .bind(signature,payer||'',method,now,now,intent.id,intent.job_id,intent.job_id),
    db.prepare(`UPDATE maxi_jobs SET funding_status='funded',funded_intent_id=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND EXISTS(SELECT 1 FROM maxi_job_payment_intents WHERE id=? AND funding_signature=? AND status='funded' AND ${guard})`)
      .bind(intent.id,intent.job_id,intent.id,signature)
  ])
  if (!saved.meta.changes) throw httpError(409,'Funding state changed. Refresh before continuing.')
}
