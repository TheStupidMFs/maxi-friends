import {configured,optionalEmail,manageMail,subscribe,notice,updateSubscriber} from './mail.js'
// Only the account holder, a guest with their ticket key, or the platform
// owner can see a thread. Never put guest keys or message bodies in URLs.
const topics=['Account','Billing','Wallet','Privacy','Safety','Markets','Live','Coffee','Other']
function fail(status,message){throw Object.assign(Error(message),{status})}
function plain(value,min,max){
  const s=typeof value==='string'?value.trim():''
  if(s.length<min||s.length>max)fail(400,'Check the length of your subject and message.')
  if(/(?:\d[ -]?){15,18}\d\b|(?:sk|rk)_(?:live|test)_\w+|-----BEGIN .*PRIVATE KEY-----/i.test(s))fail(400,'Remove payment details or private credentials before sending.')
  return s
}
const idFor=()=>crypto.randomUUID().replaceAll('-','')
const ready=new WeakSet()
async function schema(db){
  if(ready.has(db))return
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS mf_tickets(
      ref TEXT PRIMARY KEY, owner INTEGER, guest_hash TEXT, topic TEXT NOT NULL, subject TEXT NOT NULL,
      status TEXT NOT NULL, updated INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1,
      CHECK((owner IS NULL) <> (guest_hash IS NULL)))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS mf_replies(
      id INTEGER PRIMARY KEY, ref TEXT NOT NULL, staff INTEGER NOT NULL, author INTEGER,
      message TEXT NOT NULL, created INTEGER NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS mf_replies_thread ON mf_replies(ref,id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS mf_tickets_inbox ON mf_tickets(owner,updated DESC,ref DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS mf_tickets_queue ON mf_tickets(status,updated DESC,ref DESC)')
  ])
  ready.add(db)
}
export async function support(request,url,env,cors,h){
  const path=url.pathname.slice('/help/'.length)
  if(path==='channels'&&request.method==='GET')return h.json({success:true,email:configured(env)},200,cors)
  const staff=path.startsWith('staff/')
  const action=staff?path.slice(6):path
  if(staff&&action==='count'&&request.method==='GET'){
    await h.requireManager(request,env)
    await schema(env.DB)
    const row=await env.DB.prepare("SELECT COUNT(*) AS total FROM mf_tickets WHERE status='Open'").first()
    return h.json({success:true,open:row.total},200,cors)
  }
  if(!staff&&request.method==='POST'&&['confirm','stop'].includes(action)){
    await h.securityRateLimit(request,env,'mail-preferences',30,600)
    const input=await h.readJson(request,512)
    if(!await manageMail(env.DB,action,input?.token))fail(400,'This link has expired or was already used.')
    return h.json({success:true},200,cors)
  }
  if(!['list','read','reply','close','create'].includes(action)||(staff&&action==='create'))fail(404,'Unknown support action.')
  if(request.method!=='POST')fail(405,'Use the support center.')
  const session=await (staff?h.requireManager:action==='list'?h.requireSession:h.optionalSession)(request,env)
  const actor=session?.employee_id||null
  const write=['create','reply','close'].includes(action)
  await h.securityRateLimit(request,env,'help-'+(staff?'desk':action),staff?300:action==='create'?6:write?35:240,600)
  const b=await h.readJson(request,15000)
  if(!b||typeof b!=='object')fail(400,'Check the ticket fields.')
  const db=env.DB,now=Date.now()
  const q=(sql,...params)=>db.prepare(sql).bind(...params)
  const ok=data=>h.json({success:true,...data},200,cors)
  await schema(db)
  // Stable numeric ticket locator for alerts. Never put the guest secret in a link.
  const locator='(SELECT MIN(id) FROM mf_replies WHERE ref=?)'
  const target=staff?'support_staff':'support'
  const notifyManagers=async(ref,subject)=>{
    await h.ensureNotificationTables(db)
    return q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
      SELECT id,'support',?,'Open Manager Tools to review this ticket.','support_staff',${locator}
      FROM employees WHERE changes()=1 AND status='ACTIVE' AND
      (wallet_address=? OR lower(replace(trim(primary_nft_name),' ','')) IN ('stupidmf#0','stupidmf0'))`,
      subject,ref,h.MANAGER_WALLET)
  }
  if(action==='create'){
    if(!topics.includes(b.topic))fail(400,'Choose a support topic.')
    const subject=plain(b.subject,3,100),message=plain(b.message,5,2400)
    const email=optionalEmail(b.email)
    const ref=idFor(),key=actor?null:idFor()
    const hash=actor?null:await h.sha256(key)
    const saved=await db.batch([
      q("INSERT INTO mf_tickets(ref,owner,guest_hash,topic,subject,status,updated) VALUES(?,?,?,?,?,'Open',?)",ref,actor,hash,b.topic,subject,now),
      q('INSERT INTO mf_replies(ref,staff,author,message,created) VALUES(?,0,?,?,?)',ref,actor,message,now),
      await notifyManagers(ref,'New support ticket')
    ])
    const number=saved[1].meta.last_row_id
    await notice(env,h.ctx,'new-ticket-'+number,'New support ticket','Open Manager Tools to respond privately.',
      '/support/?desk=1&ticket='+number,'Review ticket')
    const requested=await subscribe(env,h.ctx,'ticket-'+number,email)
    return ok({ref,key,requested})
  }
  if(action==='list'){
    const filter=[],values=[]
    if(!staff){filter.push('owner=?');values.push(actor)}
    if(b.status){
      if(!['Open','Answered','Closed'].includes(b.status))fail(400,'Unknown status.')
      filter.push('status=?');values.push(b.status)
    }
    if(b.before){
      if(!Number.isSafeInteger(b.before.time)||!/^[0-9a-f]{32}$/.test(b.before.ref))fail(400,'Invalid page.')
      filter.push('(updated,ref)<(?,?)')
      values.push(b.before.time,b.before.ref)
    }
    const {results}=await q(`SELECT ref,topic,subject,status,updated FROM mf_tickets
      ${filter.length?'WHERE '+filter.join(' AND '):''} ORDER BY updated DESC,ref DESC LIMIT 26`,...values).all()
    const tail=results[24]
    return ok({tickets:results.slice(0,25),before:results.length>25?{time:tail.updated,ref:tail.ref}:null})
  }
  let ref=String(b.ref||'')
  if(action==='read'&&Number.isSafeInteger(b.ticketId)&&b.ticketId>0){
    ref=(await q('SELECT ref FROM mf_replies WHERE id=?',b.ticketId).first())?.ref||''
  }
  const missing=()=>fail(404,'Ticket not found. Check your account or guest key.')
  if(!/^[a-f0-9]{32}$/.test(ref))missing()
  const ticket=await q('SELECT * FROM mf_tickets WHERE ref=?',ref).first()
  if(!ticket)missing()
  if(!staff){
    if(ticket.owner!=null){if(ticket.owner!==actor)missing()}
    else if(!/^[a-f0-9]{32}$/.test(b.key)||await h.sha256(b.key)!==ticket.guest_hash)missing()
  }
  if(write){
    if(b.version!==ticket.version)fail(409,'A newer message arrived. Reload the ticket before replying.')
    const close=action==='close'
    if(close&&ticket.status==='Closed')fail(409,'This ticket is already closed.')
    const message=close?'Ticket closed. Reply to reopen it.':plain(b.message,1,2400)
    const status=close?'Closed':staff?'Answered':'Open'
    const ops=[
      q('UPDATE mf_tickets SET updated=?,status=?,version=version+1 WHERE ref=? AND version=?',now,status,ref,ticket.version),
      q(`INSERT INTO mf_replies(ref,staff,author,message,created) SELECT ?,?,?,?,? WHERE changes()=1`,
        ref,Number(staff),staff||ticket.owner?actor:null,message,now)
    ]
    if(!staff&&!close)ops.push(await notifyManagers(ref,'New reply on a support ticket'))
    if(staff&&ticket.owner){
      await h.ensureNotificationTables(db)
      ops.push(q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
        SELECT ?,'support','Maxi Friends Support',?,'support',${locator} WHERE changes()=1`,
        ticket.owner,close?'Your support ticket was closed.':'You have a new reply in Support.',ref))
    }
    const results=await db.batch(ops)
    if(!results[0].meta.changes)fail(409,'Reload the ticket to see the latest reply.')
    try{
      const number=(await q('SELECT MIN(id) AS n FROM mf_replies WHERE ref=?',ref).first()).n
      if(staff)await updateSubscriber(env,h.ctx,'ticket-'+number,ticket.version,
        close?'Your support ticket was closed':'Maxi Friends Support replied',
        (ticket.owner?'Sign in to view your ticket.':'Use your saved guest code in My tickets.')+' Reply on the site to keep your conversation together.',
        '/support/?tickets=1'+(ticket.owner?'&ticket='+number:''))
      else if(!close)await notice(env,h.ctx,'reply-'+number+'-'+ticket.version,'New reply on a support ticket',
        'Open Manager Tools to read the reply.','/support/?desk=1&ticket='+number,'Review reply')
    }catch{console.warn('Ticket notification unavailable')}
    return ok({})
  }
  if(actor&&(staff||ticket.owner)&&b.seen===true){
    await h.ensureNotificationTables(db)
    await q(`UPDATE maxi_notifications SET read_at=CURRENT_TIMESTAMP WHERE employee_id=? AND target_type=?
      AND target_id=${locator} AND read_at IS NULL AND EXISTS(SELECT 1 FROM mf_tickets WHERE ref=? AND version=?)`,
      actor,target,ref,ref,ticket.version).run()
  }
  if(b.version===ticket.version)return ok({unchanged:true})
  const {results}=await q('SELECT staff,message,created FROM mf_replies WHERE ref=? ORDER BY id',ref).all()
  const {topic,subject,status,updated,version}=ticket
  return ok({ticket:{ref,topic,subject,status,updated,version,...(staff?{owner:ticket.owner}:{})},messages:results})
}
