import {emailWriter,firstDay,paused} from './floor-policy.js'
import {entitlement} from './plus.js'

// Membership scheduling is text-only and rechecked when the post is due.
// An unavailable billing service must never authorize a publication.
async function mayScheduleText(env,session){
  if(session.account_type!=='builder'||paused(env))return false
  const member=await emailWriter(env,session)
  if(!member||member.paused||firstDay(member))return false
  const plan=await entitlement(env,session.employee_id)
  return !!plan?.active&&!plan.privatePass
}
import {floorImage} from './floor-tools.js'

async function install(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS mf_floor_schedule(
      id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER NOT NULL, request_key TEXT NOT NULL,
      body TEXT NOT NULL, image TEXT NOT NULL, due INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'queued',
      revision INTEGER NOT NULL DEFAULT 1, changed INTEGER NOT NULL, UNIQUE(owner,request_key))`),
    db.prepare('CREATE INDEX IF NOT EXISTS mf_floor_due ON mf_floor_schedule(state,due)'),
    db.prepare('CREATE INDEX IF NOT EXISTS mf_floor_owner ON mf_floor_schedule(owner,due)'),
    db.prepare('CREATE INDEX IF NOT EXISTS mf_floor_retention ON mf_floor_schedule(state,changed)')
  ])
}

const editable = "state IN ('queued','blocked')"
const fields = 'id,body,due,revision,state,length(image)>0 AS hasImage'

export async function scheduleFloor(request,url,env,cors,h) {
  const session = await h.requireSession(request,env)
  const owner = session.employee_id
  const db = env.DB
  const ok = (data,status=200)=>h.json({success:true,...data},status,cors)
  const fail = (code,message)=>{throw h.httpError(code,message)}
  await install(db)
  if (request.method==='GET') {
    if (url.searchParams.has('id')) {
      const id = h.positiveId(url.searchParams.get('id'),'Choose a scheduled post.')
      const item = await db.prepare(`SELECT ${fields},image FROM mf_floor_schedule
        WHERE owner=? AND id=? AND ${editable}`).bind(owner,id).first()
      if (!item) fail(404,'This post is no longer scheduled.')
      return ok({item})
    }
    const {results} = await db.prepare(`SELECT ${fields} FROM mf_floor_schedule
      WHERE owner=? AND ${editable} ORDER BY due,id`).bind(owner).all()
    return ok({items:results})
  }
  const data = await h.readJson(request,1_210_000)
  const now = Date.now()
  const action = data.action
  const create = action==='create'
  if (!['create','update','cancel'].includes(action)) fail(400,'Choose a scheduling action.')
  if (!create && (!Number.isSafeInteger(data.id)||!Number.isSafeInteger(data.revision))) fail(400,'Choose a scheduled post.')
  const stale = ()=>fail(409,'The post changed or was already published. Reopen Scheduled to check.')
  if (action==='cancel') {
    const result = await db.prepare(`UPDATE mf_floor_schedule SET state='cancelled',body='',image='',changed=?
      WHERE id=? AND owner=? AND revision=? AND ${editable}`).bind(now,data.id,owner,data.revision).run()
    if (!result.meta.changes) stale()
    return ok({})
  }
  const plus=session.account_type!=='nft_holder'
  if(plus){
    await h.securityRateLimit(request,env,'studio-queue',24,3600)
    if(data.mediaDataUrl||data.clip||!await mayScheduleText(env,session))
      fail(403,'Text scheduling requires an active MAXI+ membership and a verified account at least 24 hours old.')
  }
  if (data.teamId) fail(400,'Schedule from your personal profile.')
  const image = floorImage(data.mediaDataUrl,h.httpError)
  const body = typeof data.body==='string' ? data.body.trim() : ''
  if (!body && !image) fail(400,'Write a post or add a photo.')
  if (body.length>800) fail(400,'Keep the post within 800 characters.')
  if (/^Market check · \$[A-Z]+$/.test(body)) fail(400,'Add your take under the poll first.')
  const due = data.due
  if (!Number.isSafeInteger(due) || due%60000 || !Number.isFinite(new Date(due).getTime())) fail(400,'Choose a date and time.')
  if (create) {
    if (typeof data.key!=='string'||!/^[a-zA-Z0-9-]{16,64}$/.test(data.key)) fail(400,'Reopen Schedule and try again.')
    // Colon is outside the accepted client key alphabet.
    if(plus)data.key='plus:'+data.key
    const existing = await db.prepare('SELECT id,due,state,body,image FROM mf_floor_schedule WHERE owner=? AND request_key=?').bind(owner,data.key).first()
    if (existing) {
      if (existing.state==='queued' && existing.due===due && existing.body===body && existing.image===image) return ok({id:existing.id})
      stale()
    }
  }
  if (due<=now) fail(400,'Choose a time in the future.')
  if (!create) {
    if(plus&&!await db.prepare("SELECT 1 FROM mf_floor_schedule WHERE id=? AND owner=? AND request_key LIKE 'plus:%'").bind(data.id,owner).first())stale()
    await h.securityRateLimit(request,env,'floor-schedule-edit',60,600)
    const result = await db.prepare(`UPDATE mf_floor_schedule SET body=?,image=?,due=?,changed=?,revision=revision+1,state='queued'
      WHERE owner=? AND id=? AND revision=? AND ${editable}`).bind(body,image,due,now,owner,data.id,data.revision).run()
    if (!result.meta.changes) stale()
    return ok({id:data.id})
  }
  await h.securityRateLimit(request,env,'floor-post',12,3600)
  await h.ensureV23Tables(db)
  const result = await db.prepare(`INSERT OR IGNORE INTO mf_floor_schedule(owner,request_key,body,image,due,changed)
    VALUES (?,?,?,?,?,?)`).bind(owner,data.key,body,image,due,now).run()
  if (!result.meta.changes) stale()
  return ok({id:result.meta.last_row_id},201)
}

// D1 executes a batch as a single transaction. The same revision and due-time
// predicate guards both statements. An edit, cancellation or competing tick
// can win before the transaction but cannot interleave the insert and update.
export async function publishDue(env,announce,now=Date.now()) {
  const db = env.DB
  if (!await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mf_floor_schedule'").first()) return
  const due = "state='queued' AND due<=?"
  const {results} = await db.prepare(`SELECT id,owner,body,revision,request_key FROM mf_floor_schedule
    WHERE ${due} ORDER BY due,id LIMIT 20`).bind(now).all()
  const guard = `id=? AND revision=? AND ${due}`
  const holderAllowed = `EXISTS(SELECT 1 FROM employees e WHERE e.id=mf_floor_schedule.owner
    AND e.status='ACTIVE' AND COALESCE(e.account_type,'nft_holder')='nft_holder')`
  for (const row of results) {
    const args = [row.id,row.revision,now]
    let allowed=holderAllowed
    if(row.request_key.startsWith('plus:')){
      let cleared=false
      try{
        const account=await db.prepare("SELECT id employee_id,account_type,wallet_address FROM employees WHERE id=? AND status='ACTIVE'").bind(row.owner).first()
        cleared=account&&await mayScheduleText(env,account)
      }catch{ /* Retain the draft for review if verification fails. */ }
      if(!cleared){
        await db.prepare(`UPDATE mf_floor_schedule SET state='blocked',revision=revision+1 WHERE ${guard}`).bind(...args).run()
        continue
      }
      allowed=`(image='' AND EXISTS(SELECT 1 FROM employees e JOIN mf_logins l ON l.account=e.wallet_address
         WHERE e.id=mf_floor_schedule.owner AND e.status='ACTIVE' AND e.account_type='builder' AND l.kind IN ('email','google')))`
    }
    const [post] = await db.batch([
      db.prepare(`INSERT INTO maxi_floor_posts(employee_id,body,media_url,post_type,status,created_at,updated_at)
        SELECT owner,body,image,'update','active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP FROM mf_floor_schedule
        WHERE ${guard} AND ${allowed}`).bind(...args),
      db.prepare(`UPDATE mf_floor_schedule SET state=CASE WHEN ${allowed} THEN 'published' ELSE 'blocked' END,
        body=CASE WHEN ${allowed} THEN '' ELSE body END,image=CASE WHEN ${allowed} THEN '' ELSE image END,
        changed=?,revision=revision+1 WHERE ${guard}`).bind(now,...args)
    ])
    if (post.meta.changes) {
      try { await announce(env,row.owner,row.body,Number(post.meta.last_row_id)) }
      catch { console.error('Scheduled Floor notification failed',row.id) }
    }
  }
  // Keep short-lived, empty receipts to reject duplicate requests after retries.
  if (Math.floor(now/60000)%60===0) await db.prepare(`DELETE FROM mf_floor_schedule
    WHERE state IN ('cancelled','published') AND changed<?`).bind(now-7*86400000).run()
}
