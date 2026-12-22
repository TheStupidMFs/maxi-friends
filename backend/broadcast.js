import {held} from './live-hq.js'
import {notice} from './mail.js'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const code=()=> 'MAXI-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase()
const profile=value=>{
  let url
  try{url=new URL(value)}catch{}
  if(!url||url.protocol!=='https:'||url.username||url.password||url.port||url.hash||
    !/^(?:(?:x\.com|twitch\.tv|kick\.com)\/[a-z0-9_-]{1,40}|youtube\.com\/(?:@[a-z0-9_.-]{1,50}|channel\/[a-z0-9_-]{10,60}))\/?$/i.test(url.hostname.replace(/^www\./,'')+url.pathname))
    fail(400,'Use a public X, Twitch, Kick or YouTube profile link.')
  return url.origin+url.pathname
}
export async function broadcastSchema(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS mf_broadcast_requests(
    employee INTEGER PRIMARY KEY,code TEXT UNIQUE,status TEXT,profile TEXT,plan TEXT,submitted INTEGER,
    reviewed INTEGER,reviewer INTEGER,reason TEXT)`).run()
}
async function record(db,id){
  return db.prepare('SELECT * FROM mf_broadcast_requests WHERE employee=?').bind(id).first()
}
async function holder(env,s,ownedNfts){
  if(s.account_type!=='nft_holder'||!s.wallet_address||s.wallet_address.startsWith('member:'))return false
  const e=await env.DB.prepare('SELECT primary_nft_mint,wallet_address FROM employees WHERE id=?').bind(s.employee_id).first()
  if(!e?.primary_nft_mint||s.wallet_address!==e.wallet_address)return false
  if(!env.HELIUS_API_KEY)fail(503,'Holder checks are temporarily unavailable. Try again shortly.')
  try{return (await ownedNfts(s.wallet_address,env.HELIUS_API_KEY)).some(n=>n.mint===e.primary_nft_mint)}
  catch{fail(503,'Could not check NFT ownership. Please retry.')}
}
// Display polling only. All credential and write requests check ownership again.
const recent=new Map()
export async function accessFor(env,s,h,poll=false){
  const db=env.DB,id=s.employee_id
  await broadcastSchema(db)
  const a=await record(db,id)
  const prior=await db.prepare('SELECT status FROM creator_stream_access WHERE employee_id=?').bind(id).first()
  if(prior?.status==='denied'||a?.status==='revoked')return {status:'denied',reason:a?.reason}
  if(a?.status==='approved'&&prior?.status==='approved')return {status:'approved',source:'review'}
  const key=s.token_hash
  if(poll&&key&&recent.get(key)>Date.now())return {status:'approved',source:'verified_holder'}
  if(await holder(env,s,h.ownedNfts)){
    if(poll&&key){
      if(recent.size>=256)recent.clear()
      recent.set(key,Date.now()+45000)
    }
    return {status:'approved',source:'verified_holder'}
  }
  if(key)recent.delete(key)
  return {status:a?.status||'not_requested',code:a?.code,reason:a?.reason,profile:a?.profile}
}

export async function inputState(env,id,enable,cloudflare){
  if(enable&&await held(env.DB,id))fail(403,'Broadcasting is paused by MAXI HQ.')
  const c=await env.DB.prepare('SELECT live_input_uid,status FROM creator_stream_channels WHERE employee_id=?').bind(id).first()
  if(!c||c.status==='disabled'||(enable&&c.status!=='restricted'))return
  if(!enable)await env.DB.prepare("UPDATE creator_stream_channels SET status='restricted' WHERE employee_id=?").bind(id).run()
  const path='/stream/live_inputs/'+c.live_input_uid
  const result=await cloudflare(env,path,{method:'PUT',body:JSON.stringify({enabled:enable})},(status,message)=>Object.assign(Error(message),{status}))
  if(result.enabled!==enable)fail(502,'Could not confirm the stream input change.')
  await env.DB.prepare("UPDATE creator_stream_channels SET status=? WHERE employee_id=? AND status='restricted'").bind(enable?'ready':'blocked',id).run()
}
export async function authorize(env,s,h,cloudflare){
  if(await held(env.DB,s.employee_id))fail(403,'Broadcasting is paused by MAXI HQ.')
  const access=await accessFor(env,s,h)
  if(access.status!=='approved')fail(403,'Streaming access must be approved before broadcasting.')
  const db=env.DB,id=s.employee_id
  const r=await db.prepare(`INSERT INTO creator_stream_access(employee_id,status,approved_by,approved_at)
    VALUES(?,'approved',?,CURRENT_TIMESTAMP) ON CONFLICT(employee_id) DO UPDATE SET status='approved',
    updated_at=CURRENT_TIMESTAMP WHERE creator_stream_access.status<>'denied'`).bind(id,id).run()
  if(!r.meta.changes)fail(403,'Broadcasting has been restricted.')
  const channel=await db.prepare('SELECT status FROM creator_stream_channels WHERE employee_id=?').bind(id).first()
  if(channel?.status==='disabled')fail(403,'This channel is disabled.')
  if(channel?.status==='blocked'){
    await db.prepare("UPDATE creator_stream_channels SET status='restricted' WHERE employee_id=? AND status='blocked'").bind(id).run()
  }
  await inputState(env,id,true,cloudflare)
  return access
}

export async function applications(request,path,env,cors,h,cloudflare){
  const db=env.DB,admin=path.startsWith('/admin/'),now=Date.now()
  const s=await (admin?h.requireManager:h.requireSession)(request,env)
  await broadcastSchema(db)
  const json=data=>h.json({success:true,...data},200,cors)
  const q=(sql,...args)=>db.prepare(sql).bind(...args)
  const id=s.employee_id
  if(admin&&request.method==='GET'){
    const search=new URL(request.url).searchParams.get('search')
    if(search!==null){
      const term=search.trim().replace(/^@/,'').toLowerCase()
      if(!term||term.length>64)fail(400,'Search by name, handle or member number.')
      const rows=await q(`SELECT e.id employee,e.display_name name,e.app_username handle,
        r.code,r.status review, a.status access,c.status channel
        FROM employees e LEFT JOIN mf_broadcast_requests r ON r.employee=e.id
        LEFT JOIN creator_stream_access a ON a.employee_id=e.id
        LEFT JOIN creator_stream_channels c ON c.employee_id=e.id
        WHERE e.status='ACTIVE' AND e.id<>? AND (instr(lower(e.display_name),?) OR instr(lower(e.app_username),?) OR CAST(e.id AS TEXT)=?)
        ORDER BY CAST(e.id AS TEXT)=? DESC,lower(e.app_username)=? DESC,e.id LIMIT 12`,id,term,term,term,term,term).all()
      return json({people:rows.results})
    }
    const rows=await q(`SELECT r.employee,r.code,r.profile,r.plan,r.status,r.submitted,e.display_name AS name,e.app_username AS handle
      FROM mf_broadcast_requests r JOIN employees e ON e.id=r.employee
      WHERE r.status IN ('pending','approved') ORDER BY r.status='pending' DESC,r.submitted DESC LIMIT 200`).all()
    return json({items:rows.results})
  }
  if(request.method!=='POST')fail(405,'Use Creator Studio.')
  await h.securityRateLimit(request,env,admin?'broadcast-review':'broadcast-apply',admin?100:12,600)
  const b=await h.readJson(request,2048)
  if(admin){
    const target=Number(b.employeeId),status=b.status
    if(!Number.isSafeInteger(target)||target<1||target===id||!['approved','declined','revoked','denied'].includes(status))fail(400,'Choose another creator and a valid decision.')
    const a=await record(db,target)
    if(b.action==='grant'){
      if(status!=='approved'||b.confirm!==true)fail(400,'Confirm the creator first.')
      if(a?.status==='approved'||(a?.code??null)!==b.version||(a?.status??null)!==b.review)
        fail(409,'Access changed. Search again.')
      const next=code()
      await h.ensureNotificationTables(db)
      const saved=await db.batch([
        q(`INSERT INTO mf_broadcast_requests(employee,code,status,profile,plan,submitted,reviewed,reviewer)
          SELECT id,?,'approved','https://maxifriends.com/people/'||id||'/','Added directly by a manager.',?,?,?
          FROM employees WHERE id=? AND status='ACTIVE'
          AND NOT EXISTS(SELECT 1 FROM creator_stream_channels WHERE employee_id=? AND status='disabled')
          AND (SELECT code FROM mf_broadcast_requests WHERE employee=?) IS ?
          AND (SELECT status FROM mf_broadcast_requests WHERE employee=?) IS ?
          ON CONFLICT(employee) DO UPDATE SET status='approved',code=excluded.code,profile=excluded.profile,
          plan=excluded.plan,submitted=excluded.submitted,reviewed=excluded.reviewed,reviewer=excluded.reviewer,reason=NULL`,
          next,now,now,id,target,target,target,b.version,target,b.review),
        q(`INSERT INTO creator_stream_access(employee_id,status,approved_by,approved_at)
          SELECT employee,'approved',?,CURRENT_TIMESTAMP FROM mf_broadcast_requests WHERE employee=? AND code=?
          ON CONFLICT(employee_id) DO UPDATE SET status='approved',approved_by=excluded.approved_by,
          approved_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP`,id,target,next),
        q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type)
          SELECT employee,'team_update','Streaming approved','Open Creator Studio to connect OBS.','profile'
          FROM mf_broadcast_requests WHERE employee=? AND code=?`,target,next)
      ])
      if(!saved[0].meta.changes)fail(409,'Account unavailable or access changed. Search again.')
      return json({approved:true})
    }
    const block=['revoked','denied'].includes(status)
    if(!a||a.status!==(block?'approved':'pending')||b.code!==a.code)fail(409,'Refresh the queue and review the current request.')
    if(status==='approved'&&b.checked!==true)fail(400,'Check the public code first.')
    const reason=String(b.reason||'').trim()
    if(reason.length>180||(status!=='approved'&&reason.length<3))fail(400,'Give a short reason for your decision.')
    await h.ensureNotificationTables(db)
    const saved=await db.batch([
      q('UPDATE mf_broadcast_requests SET status=?,reason=?,reviewer=?,reviewed=? WHERE employee=? AND status=? AND code=?',block?'revoked':status,reason,id,now,target,a.status,a.code),
      q(`INSERT INTO creator_stream_access(employee_id,status,approved_by,approved_at)
        SELECT ?,?,?,CURRENT_TIMESTAMP WHERE changes()=1 ON CONFLICT(employee_id) DO UPDATE SET
        status=excluded.status,approved_by=excluded.approved_by,approved_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP`,
        target,block?'denied':status==='approved'?'approved':'pending',id),
      q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type)
        SELECT ?,'team_update',?,?,'profile' WHERE changes()=1`,target,'Streaming access '+(block?'revoked':status),reason||'Open Creator Studio to connect OBS.')
    ])
    if(!saved[0].meta.changes)fail(409,'This application has changed.')
    if(block)await inputState(env,target,false,cloudflare)
    return json({})
  }
  const access=await accessFor(env,s,h)
  if(!['not_requested','draft','declined'].includes(access.status))fail(403,'This account cannot submit another request.')
  if(b.action==='start'){
    await q(`INSERT INTO mf_broadcast_requests(employee,code,status) VALUES(?,?,'draft')
      ON CONFLICT(employee) DO UPDATE SET status='draft',code=excluded.code,reason=NULL WHERE status='declined'`,id,code()).run()
    return json({code:(await record(db,id)).code})
  }
  const plan=String(b.plan||'').trim()
  if(b.action!=='submit'||plan.length<10||plan.length>300||b.confirm!==true)fail(400,'Describe your stream and confirm profile ownership.')
  const saved=await q(`UPDATE mf_broadcast_requests SET profile=?,plan=?,status='pending',submitted=? WHERE employee=? AND code=? AND status='draft'`,
    profile(b.profile),plan,now,id,b.code||'').run()
  if(!saved.meta.changes)fail(409,'Refresh to see your current application.')
  await notice(env,h.ctx,'broadcast-'+id+'-'+now,'New creator application','Review the public verification code in Manager Tools.','/creator-studio/?review=1','Review application')
  return json({})
}

// Restore the previously approved IcyEuro input once after the access rollout.
// Use the normal review record so a manager's later revocation always wins.
async function restoreExistingCreator(env,cloudflare){
  const db=env.DB
  const match=()=>db.prepare(`SELECT c.status,r.status review FROM creator_stream_channels c
    JOIN employees e ON e.id=c.employee_id AND e.status='ACTIVE'
    JOIN creator_stream_access a ON a.employee_id=c.employee_id AND a.status='approved'
    LEFT JOIN mf_broadcast_requests r ON r.employee=c.employee_id
    WHERE c.employee_id=18 AND c.live_input_uid='86736d6ef9ba88d0abf44fe3fc0181d3'
    AND c.status<>'disabled'`).first()
  let row=await match()
  if(!row)return
  if(!row.review||['draft','pending'].includes(row.review)){
    const now=Date.now()
    await db.prepare(`INSERT INTO mf_broadcast_requests(employee,code,status,profile,plan,submitted,reviewed)
      VALUES(18,?,'approved','https://maxifriends.com/people/18/','Owner-approved streaming exception for IcyEuro.',?,?)
      ON CONFLICT(employee) DO UPDATE SET status='approved',plan=excluded.plan,
        profile=excluded.profile,reviewed=excluded.reviewed,submitted=COALESCE(submitted,excluded.submitted)
      WHERE mf_broadcast_requests.status IN ('draft','pending')`).bind(code(),now,now).run()
    row=await match()
  }
  if(row?.review!=='approved'||!['blocked','restricted'].includes(row.status)||await held(db,18))return
  await db.prepare(`UPDATE creator_stream_channels SET status='restricted'
    WHERE employee_id=18 AND status='blocked'`).run()
  if((await match())?.review==='approved')await inputState(env,18,true,cloudflare)
}

// OBS can reconnect with an old key without visiting the site. Recheck existing
// inputs in batches as well as checking every credential request.
export async function auditInputs(env,minute,ownedNfts,cloudflare){
  if(!env.CLOUDFLARE_STREAM_API_TOKEN||!env.CLOUDFLARE_ACCOUNT_ID)return
  const db=env.DB
  await broadcastSchema(db)
  try{await restoreExistingCreator(env,cloudflare)}catch{console.warn("Creator restoration pending")}
  const {results}=await db.prepare(`SELECT c.employee_id,c.status,a.status approval,r.status review,e.status active,COALESCE(e.account_type,'nft_holder') account_type,e.wallet_address,
    EXISTS(SELECT 1 FROM employee_sessions s WHERE s.employee_id=c.employee_id AND s.wallet_address=e.wallet_address AND julianday(s.expires_at)>julianday('now')) signedIn
    FROM creator_stream_channels c LEFT JOIN employees e ON e.id=c.employee_id
    LEFT JOIN creator_stream_access a ON a.employee_id=c.employee_id LEFT JOIN mf_broadcast_requests r ON r.employee=c.employee_id
    WHERE c.status NOT IN ('blocked','disabled') ORDER BY c.employee_id`).all()
  if(!results.length)return
  const offset=minute*4%results.length
  for(const row of results.concat(results).slice(offset,offset+Math.min(results.length,4))){
    try{
      if(row.active==='ACTIVE'&&row.approval==='approved'&&(row.review==='approved'||(row.signedIn&&await holder(env,row,ownedNfts))))continue
      await inputState(env,row.employee_id,false,cloudflare)
    }catch{console.warn('Stream access recheck failed')}
  }
}
