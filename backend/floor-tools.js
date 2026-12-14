// The composer resizes photos to JPEG before submitting.
export function floorImage(data, error) {
  if (!data) return ''
  if (typeof data!=='string'||data.length>1200000||!/^data:image\/jpeg;base64,\/9j\/[0-9a-z+/]+=*$/i.test(data))
    throw error(400,'Choose a smaller photo and try again.')
  let bytes
  try{bytes=atob(data.split(',')[1])}catch{}
  if(!bytes?.startsWith('\xff\xd8\xff')||!bytes.endsWith('\xff\xd9'))throw error(400,'Photo incomplete. Choose it again.')
  return data
}

// The queue accepts community reports on Floor posts only. Removing a post
// never restores an author-deleted post or changes the author's account.
export async function floorReview(request,env,cors,h) {
  const {json,requireSession,requireModerator,securityRateLimit,ensureTeamHubTables,
    ensureNotificationTables,readJson,httpError,positiveId,cleanText}=h
  const path=new URL(request.url).pathname
  const reporting=path==='/floor/report'
  const viewer=await (reporting?requireSession:requireModerator)(request,env)
  const db=env.DB
  const manager=['manager','admin'].includes(viewer.portal_role)
  await db.prepare(`CREATE TABLE IF NOT EXISTS mf_floor_reports(
    id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL, reporter_id INTEGER NOT NULL, reason TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP, decision TEXT, UNIQUE(post_id,reporter_id))`).run()
  if(reporting){
    await securityRateLimit(request,env,'floor-report',10,3600)
    const body=await readJson(request)
    const id=positiveId(body.postId,'Choose a post.')
    if(!['spam','harassment','scam','unsafe','other'].includes(body.reason))throw httpError(400,'Choose a report reason.')
    const target=await db.prepare("SELECT employee_id FROM maxi_floor_posts WHERE id=? AND status='active'").bind(id).first()
    if(!target||Number(target.employee_id)===Number(viewer.employee_id))throw httpError(400,'Choose another active post.')
    await db.prepare('INSERT OR IGNORE INTO mf_floor_reports(post_id,reporter_id,reason) VALUES(?,?,?)').bind(id,viewer.employee_id,body.reason).run()
    return json({success:true},200,cors)
  }
  if(request.method==='GET'){
    const queue=path.endsWith('/queue')
    if(!queue&&!manager)throw httpError(403,'Manager access required.')
    const {results}=await db.prepare(`SELECT p.id,p.employee_id,p.status,p.body,e.display_name,
      ${queue?'r.id event_id,r.reason,r.created_at':'p.created_at'}
      FROM maxi_floor_posts p JOIN employees e ON e.id=p.employee_id
      ${queue?"JOIN mf_floor_reports r ON r.post_id=p.id WHERE r.decision IS NULL AND p.status='active'":"WHERE p.status IN ('active','moderated')"}
      ORDER BY ${queue?'r.id':'p.id'} DESC LIMIT 100`).all()
    return json({success:true,items:results.map(x=>({
      id:x.event_id||x.id,targetType:'floor_post',targetId:x.id,actorId:x.employee_id,
      actorName:x.display_name,preview:x.body||'Photo post',createdAt:x.created_at,
      status:x.status,moderationRemoved:x.status==='moderated',ruleCodes:x.reason?[x.reason]:[],
      severity:['scam','unsafe'].includes(x.reason)?'high':'medium'
    }))},200,cors)
  }
  const body=await readJson(request)
  const action=body.action, reason=cleanText(body.reason,240,true)
  if(action==='suspend')throw httpError(403,'Account suspensions require owner review in People.')
  if(!['dismiss','warn','restore','remove'].includes(action))throw httpError(400,'Unknown action.')
  if(!manager && !['dismiss','warn'].includes(action))throw httpError(403,'Manager access required.')
  const event=body.eventId?await db.prepare('SELECT post_id FROM mf_floor_reports WHERE id=? AND decision IS NULL')
    .bind(positiveId(body.eventId,'Choose a report.')).first():null
  if(body.eventId&&!event)throw httpError(409,'This report has already been reviewed.')
  if(!event&&(!manager||body.targetType!=='floor_post'||!['remove','restore'].includes(action)))throw httpError(400,'Choose a Floor report.')
  const id=event?.post_id||positiveId(body.targetId,'Choose a post.')
  const status=action==='restore'?'moderated':'active'
  const post=await db.prepare('SELECT employee_id FROM maxi_floor_posts WHERE id=? AND status=?').bind(id,status).first()
  if(!post)throw httpError(409,'That post has changed. Refresh the queue.')
  await ensureTeamHubTables(db)
  const statements=[]
  if(['remove','restore'].includes(action)){
    statements.push(db.prepare('UPDATE maxi_floor_posts SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=?')
      .bind(action==='restore'?'active':'moderated',id,status))
  }
  if(action==='warn'){
    await ensureNotificationTables(db)
    statements.push(db.prepare(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
      SELECT ?,'moderation','Floor post warning',?,'post',? WHERE EXISTS(SELECT 1 FROM mf_floor_reports WHERE id=? AND decision IS NULL)`)
      .bind(post.employee_id,reason,id,body.eventId))
  }
  if(action==='remove')statements.push(db.prepare('UPDATE mf_floor_reports SET decision=? WHERE post_id=? AND decision IS NULL').bind(action,id))
  else if(event)statements.push(db.prepare('UPDATE mf_floor_reports SET decision=? WHERE id=? AND decision IS NULL').bind(action,body.eventId))
  statements.push(db.prepare(`INSERT INTO maxi_moderation_audit(actor_employee_id,action,target_type,target_id,note,created_at)
    VALUES(?,?,'floor_post',?,?,CURRENT_TIMESTAMP)`).bind(viewer.employee_id,action,id,reason))
  await db.batch(statements)
  return json({success:true},200,cors)
}
