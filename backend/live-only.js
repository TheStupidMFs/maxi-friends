import {reserveDrive,setupDrive} from './live-drive.js'
// Only Stream inputs provisioned for this site qualify. A previously retained
// recording and anything started before this policy are out of scope.
const cutoff = Date.parse('2026-12-14T02:22:00Z')
const retained = 'a16e2d8f09c417110291466dc590fdab'
const uid = /^[a-f0-9]{32}$/i

export function deletable(input, video) {
  return uid.test(input) && uid.test(video?.uid) && video.uid !== input &&
    video.uid !== retained && (!video.liveInput || video.liveInput === input) &&
    Date.parse(video.created) >= cutoff && ['ready', 'error'].includes(video.status?.state)
}

async function stream(env, path, method = 'GET') {
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + env.CLOUDFLARE_ACCOUNT_ID + '/stream/' + path
  const res = await fetch(url, { method, headers: {Authorization:'Bearer ' + env.CLOUDFLARE_STREAM_API_TOKEN}, signal:AbortSignal.timeout(8000) })
  if (method === 'DELETE' && [204,404].includes(res.status)) return
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) throw Error('Stream maintenance failed (' + res.status + ')')
  return data.result
}

async function announce(db, row, video) {
  // One in-app alert per opted-in follower per live video. Atomic with deduplication.
  await db.batch([
    db.prepare(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
      SELECT f.follower_employee_id,'stream_live',?,?,'profile',f.target_employee_id
      FROM maxi_people_follows f LEFT JOIN maxi_notification_preferences p ON p.employee_id=f.follower_employee_id
      WHERE f.target_employee_id=? AND f.notifications=1 AND COALESCE(p.voice,1)=1
      AND COALESCE(p.team_level,'')!='muted' AND NOT EXISTS(SELECT 1 FROM maxi_announced_live WHERE video=?)`)
      .bind(row.display_name + ' is live',row.notification_message || row.title || 'Join the stream on Maxi Friends.',row.employee_id,video),
    db.prepare('INSERT OR IGNORE INTO maxi_announced_live(video) VALUES(?)').bind(video),
  ])
}

export async function maintainStreams(env, minute, sample) {
  const db = env.DB
  if (!env.CLOUDFLARE_STREAM_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) throw Error('Missing Stream configuration')
  const {results} = await db.prepare(`SELECT c.live_input_uid,c.employee_id,c.status,a.status approval,e.display_name,p.title,p.notification_message,p.audience
    FROM creator_stream_channels c LEFT JOIN creator_stream_access a ON a.employee_id=c.employee_id
    LEFT JOIN employees e ON e.id=c.employee_id LEFT JOIN creator_stream_profiles p ON p.employee_id=c.employee_id ORDER BY c.employee_id`).all()
  await setupDrive(db)
  const offset = (minute * 12) % (results.length || 1)
  const queues = []
  let deleted = 0, errors = 0, active = 0
  for (const row of results.concat(results).slice(offset,offset+Math.min(12,results.length))) {
    const input = row.live_input_uid
    if (!uid.test(input)) continue
    try {
      const videos = await stream(env,'live_inputs/' + input + '/videos')
      if (!Array.isArray(videos)) throw Error('Invalid video list')
      if(sample){
        try{await sample(row,videos,minute)}catch{console.warn('Live HQ sample unavailable')}
      }
      const reserved=await reserveDrive(db,row,videos)
      const pending = videos.filter(video=>video.uid!==reserved&&deletable(input,video))
      if (pending.length) {
        // Rotate past stuck items even if a channel is scanned only once per cycle.
        const start = Math.floor(minute / Math.ceil(results.length/12)) % pending.length
        queues.push({input,items:pending.slice(start).concat(pending.slice(0,start))})
      }
      for (const video of videos) {
        try {
          if (video?.status?.state === 'live-inprogress' && uid.test(video.uid) &&
              !['blocked','restricted','disabled'].includes(row.status) && row.approval === 'approved' && (!row.audience || row.audience === 'Everyone')) {
            active++
            await db.prepare('CREATE TABLE IF NOT EXISTS maxi_announced_live(video TEXT PRIMARY KEY)').run()
            if (!await db.prepare('SELECT 1 FROM maxi_announced_live WHERE video=?').bind(video.uid).first()) await announce(db,row,video.uid)
          }
        } catch { errors++ }
      }
    } catch {
      errors++
      // Retry emergency holds even if the provider cannot list recordings.
      if(sample)try{await sample(row,null,minute)}catch{console.warn('Live pause check unavailable')}
    }
  }
  // One turn per channel before a second pass. Bound all rechecks, including skips.
  for (let attempts=0; queues.length && attempts<12; attempts++) {
    const queue=queues.shift()
    const video=queue.items.shift()
    if (queue.items.length) queues.push(queue)
    try {
      const current=await stream(env,video.uid)
      if (current?.uid!==video.uid || current.liveInput!==queue.input || !deletable(queue.input,current)) continue
      await stream(env,video.uid,'DELETE')
      deleted++
    } catch { errors++ }
  }
  await db.prepare('CREATE TABLE IF NOT EXISTS mf_stream_maintenance(id INTEGER PRIMARY KEY,checked_at TEXT,healthy INTEGER)').run()
  await db.prepare('INSERT OR REPLACE INTO mf_stream_maintenance(id,checked_at,healthy) VALUES(1,?,?)').bind(new Date().toISOString(),errors?0:1).run()
  console.log('Stream maintenance', { deleted, errors, active })
  if (errors) throw Error('Stream maintenance incomplete. Retrying on next tick.')
}
