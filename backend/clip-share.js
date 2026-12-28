import {signed} from './stream-shield.js'
import {readClip} from '../live/share.js'
const week=7*86400000
const media='https://customer-ko2dihwrdhm1mxrf.cloudflarestream.com/'
const valid=id=>/^[a-f0-9]{32}$/.test(id)
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
async function setup(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS mf_clip_shares(
    link TEXT PRIMARY KEY,host INTEGER,input TEXT,created INTEGER,expires INTEGER,
    archive TEXT UNIQUE,state TEXT,checked INTEGER)`).run()
}
async function stream(env,path,init={}){
  const url='https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/stream/'+path
  const r=await fetch(url,{...init,signal:AbortSignal.timeout(6500),headers:{
    'Content-Type':'application/json',Authorization:'Bearer '+env.CLOUDFLARE_STREAM_API_TOKEN}})
  if(init.method==='DELETE'&&[204,404].includes(r.status))return
  if(r.status===404)fail(410,'This recording is no longer available.')
  const data=await r.json().catch(()=>null)
  if(!r.ok||!data?.success||!data.result)fail(503,'Could not check this clip. Try again.')
  return data.result
}
const find=(db,link)=>db.prepare('SELECT * FROM mf_clip_shares WHERE link=?').bind(link).first()
async function creator(db,input){
  const row=await db.prepare(`SELECT e.id,e.app_username,e.display_name FROM creator_stream_channels c
    JOIN employees e ON e.id=c.employee_id AND e.status='ACTIVE'
    JOIN creator_stream_access a ON a.employee_id=e.id AND a.status='approved'
    LEFT JOIN creator_stream_profiles p ON p.employee_id=e.id
    WHERE c.live_input_uid=? AND c.status NOT IN ('blocked','restricted','disabled')
    AND COALESCE(p.audience,'Everyone')='Everyone'`).bind(input).first()
  if(!row)fail(410,'This channel is no longer public.')
  return {id:row.id,tag:row.app_username?'@'+row.app_username:row.display_name}
}
export async function resolveClip(env,link,create=false){
  const cut=readClip(link)
  if(!cut||cut.start>864000)fail(400,'Choose a valid Maxi clip.')
  const db=env.DB,now=Date.now()
  await setup(db)
  let row=await find(db,link)
  if(!row&&create){
    const video=await stream(env,cut.video)
    if(video.uid!==cut.video||!valid(video.liveInput)||
       !['ready','live-inprogress','inprogress'].includes(video.status?.state))
      fail(410,'This recording is unavailable.')
    const author=await creator(db,video.liveInput)
    if(video.requireSignedURLs){
      const active=await stream(env,'live_inputs/'+video.liveInput+'/videos')
      if(!active.some(x=>x.uid===cut.video&&x.status?.state==='live-inprogress'))fail(410,'This stream has ended.')
    }
    const key=video.requireSignedURLs?await signed(env,cut.video,null,true):null
    const check=await fetch(media+(key||video.liveInput)+'/manifest/video.m3u8?duration=1s',{
      headers:{Origin:'https://maxifriends.com',Referer:'https://maxifriends.com/'},signal:AbortSignal.timeout(5500)})
    await check.body?.cancel()
    const offset=check.headers.get('preview-start-seconds')
    if(!check.ok||check.headers.get('stream-media-id')!==cut.video||!offset||!Number.isFinite(+offset)||cut.start+cut.length>+offset+3)
      fail(410,'That moment is outside the current broadcast.')
    const claim=await db.prepare(`INSERT OR IGNORE INTO mf_clip_shares(link,host,input,created,expires,state,checked)
      VALUES(?,?,?,?,?,'saving',?)`).bind(link,author.id,video.liveInput,now,now+week,now).run()
    if(claim.meta.changes){
      let archive=null
      try{
        const {totalStorageMinutes:used,totalStorageMinutesLimit:limit}=await stream(env,'storage-usage')
        if(Number.isFinite(used)&&used>=0&&Number.isFinite(limit)&&used+1<=limit*.8){
          const result=await stream(env,'copy',{method:'POST',body:JSON.stringify({
            requireSignedURLs:true,
            url:media+(key||cut.video)+'/clip.mp4?time='+cut.start+'s&duration='+cut.length+'s',
            allowedOrigins:['maxifriends.com','www.maxifriends.com'],
            meta:{name:'Maxi clip · '+cut.video.slice(0,8)+' · '+cut.start,maxiClip:link}
          })})
          if(valid(result.uid)&&result.uid!==cut.video&&result.uid!==video.liveInput)archive=result.uid
        }
      }catch{console.warn('Clip storage unavailable')}
      await db.prepare('UPDATE mf_clip_shares SET archive=?,state=? WHERE link=?')
        .bind(archive,archive?'processing':'temporary',link).run()
    }
    row=await find(db,link)
  }
  if(!row)fail(404,'Clip has not been shared yet.')
  if(row.expires<=now)fail(410,'This clip has expired.')
  const author=await creator(db,row.input)
  if(row.host!==author.id)fail(410,'This channel has changed.')
  if(row.state==='processing'&&row.checked<now-6000){
    try{await checkCopy(env,row);row=await find(db,link)}catch{}
  }
  return {...author,length:cut.length,expires:row.expires,state:row.state,archive:row.state==='ready'?row.archive:null}
}
async function checkCopy(env,row){
  const result=await stream(env,row.archive)
  if(result.uid!==row.archive||result.liveInput||result.meta?.maxiClip!==row.link)return
  const state=result.status?.state==='error'?'temporary':result.readyToStream?'ready':'processing'
  await env.DB.prepare('UPDATE mf_clip_shares SET state=?,checked=? WHERE link=?').bind(state,Date.now(),row.link).run()
}
export async function expireClips(env){
  const db=env.DB,now=Date.now()
  await setup(db)
  const {results}=await db.prepare(`SELECT * FROM mf_clip_shares WHERE expires<=? OR
    (state='processing' AND checked<?) OR (state='saving' AND created<?) ORDER BY (expires<=?) DESC,checked,expires LIMIT 8`).bind(now,now-15000,now-60000,now).all()
  for(const row of results){
    try{
      if(row.expires>now){
        if(row.archive)await checkCopy(env,row)
        else await db.prepare("UPDATE mf_clip_shares SET state='temporary' WHERE link=? AND state='saving'").bind(row.link).run()
        continue
      }
      // Move failed or mismatched expired copies behind other pending work.
      await db.prepare('UPDATE mf_clip_shares SET checked=? WHERE link=? AND expires<=?').bind(now,row.link,now).run()
      if(row.archive){
        const cut=readClip(row.link)
        if(!cut||!valid(row.archive)||[cut.video,row.input].includes(row.archive))continue
        const copy=await stream(env,row.archive).catch(e=>{if(e.status!==410)throw e})
        if(copy){
          if(copy.uid!==row.archive||copy.liveInput||copy.meta?.maxiClip!==row.link)continue
          await stream(env,row.archive,{method:'DELETE'})
        }
      }
      await db.prepare('DELETE FROM mf_clip_shares WHERE link=? AND expires<=?').bind(row.link,now).run()
    }catch{console.warn('Clip cleanup pending')}
  }
}

// Only completed public copies belong in the directory. Local downloads and
// temporary links have no playable archive after a stream ends.
export async function listClips(db,params,now=Date.now()){
  await setup(db)
  const cursor=params.get('before')||''
  if(cursor&&!/^\d{1,16}\.\d{1,16}$/.test(cursor))fail(400,'Invalid page.')
  const [date,row]=cursor?cursor.split('.').map(Number):[now+1,0]
  const q=(params.get('q')||'').trim().replace(/^@/,'').toLowerCase().slice(0,60)
  const {results}=await db.prepare(`SELECT s.rowid seq,s.link,s.created,s.expires,s.archive,s.host,
      e.display_name name,e.app_username handle
    FROM mf_clip_shares s JOIN employees e ON e.id=s.host AND e.status='ACTIVE'
    JOIN creator_stream_channels c ON c.employee_id=e.id AND c.live_input_uid=s.input
    JOIN creator_stream_access a ON a.employee_id=e.id AND a.status='approved'
    LEFT JOIN creator_stream_profiles p ON p.employee_id=e.id
    WHERE s.state='ready' AND s.archive IS NOT NULL AND s.expires>? AND s.created>? AND s.created<=?
    AND c.status NOT IN ('blocked','restricted','disabled') AND COALESCE(p.audience,'Everyone')='Everyone'
    AND (s.created<? OR (s.created=? AND s.rowid<?))
    AND (?='' OR instr(lower(e.display_name),?) OR instr(lower(e.app_username),?))
    ORDER BY s.created DESC,s.rowid DESC LIMIT 13`).bind(now,now-week,now,date,date,row,q,q,q).all()
  const items=results.slice(0,12).flatMap(r=>{
    const cut=readClip(r.link)
    if(!cut||!valid(r.archive))return []
    return [{url:r.link,creator:r.host,name:r.name||r.handle||'Creator',handle:r.handle||'',
      seconds:cut.length,created:r.created,expires:r.expires,
      image:media+r.archive+'/thumbnails/thumbnail.jpg?time=1s&width=640'}]
  })
  return {items,next:results.length>12?results[11].created+'.'+results[11].seq:null}
}
