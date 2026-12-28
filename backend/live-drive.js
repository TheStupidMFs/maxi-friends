// One encrypted, single-file Drive upload session. Never receive a Google OAuth token.
import {signed} from './stream-shield.js'
const hour=3600000
const q=(db,sql,...values)=>db.prepare(sql).bind(...values)
const valid=id=>/^[a-f0-9]{32}$/.test(id)
const bytes=s=>new TextEncoder().encode(s)
export async function setupDrive(db){
 await db.prepare(`CREATE TABLE IF NOT EXISTS mf_live_drive(
 owner INTEGER PRIMARY KEY, input TEXT, job TEXT UNIQUE, secret TEXT, armed INTEGER,
 until_ms INTEGER, video TEXT, state TEXT, attempts INTEGER DEFAULT 0, lease INTEGER DEFAULT 0,
 size INTEGER DEFAULT 0, requested INTEGER DEFAULT 0)`).run()
}
function target(value){
 const u=new URL(value)
 if(u.origin!=='https://www.googleapis.com'||u.username||u.password||u.hash||
    u.pathname!=='/upload/drive/v3/files'||u.searchParams.get('uploadType')!=='resumable'||
    !u.searchParams.get('upload_id')||[...u.searchParams.keys()].some(k=>!['uploadType','upload_id','fields','supportsAllDrives'].includes(k)))throw Error('Invalid upload')
 return u.href
}
async function seal(env,row,value){
 const material=await crypto.subtle.importKey('raw',bytes(env.CLOUDFLARE_STREAM_API_TOKEN),'HKDF',false,['deriveKey'])
 const key=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:bytes(row.job),info:bytes('maxi/live-drive/v1')},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 const iv=value?crypto.getRandomValues(new Uint8Array(12)):Uint8Array.from(atob(row.secret.slice(0,16)),c=>c.charCodeAt(0))
 const cfg={name:'AES-GCM',iv,additionalData:bytes(row.owner+'/'+row.input)}
 if(value)return btoa(String.fromCharCode(...iv,...new Uint8Array(await crypto.subtle.encrypt(cfg,key,bytes(value)))))
 return target(new TextDecoder().decode(await crypto.subtle.decrypt(cfg,key,Uint8Array.from(atob(row.secret.slice(16)),c=>c.charCodeAt(0)))))
}
const lookup=(db,id)=>q(db,'SELECT * FROM mf_live_drive WHERE owner=?',id).first()
export async function driveControl(request,env,h,cors){
 const {requireSession,httpError,json,readJson,securityRateLimit}=h
 const session=await requireSession(request,env),id=session.employee_id,db=env.DB
 await setupDrive(db)
 if(request.method==='POST'){
  await securityRateLimit(request,env,'live-drive',12,600)
  const body=await readJson(request,4096)
  if(body.action==='cancel'){
   const result=await q(db,"UPDATE mf_live_drive SET state='cancelled',secret=NULL WHERE owner=? AND job=? AND state='armed'",id,String(body.job)).run()
   if(!result.meta.changes)throw httpError(409,'This save has already started or changed. Refresh to check.')
  }else{
   if(body.action!=='arm'||!env.CLOUDFLARE_STREAM_API_TOKEN)throw httpError(400,'Drive setup unavailable.')
   let url
   try{url=target(body.upload)}catch{throw httpError(400,'Please reconnect Google Drive.')}
   const input=await h.approvedInput(session)
   if(!valid(input))throw httpError(403,'Set up an approved live channel first.')
   const row={owner:id,input,job:crypto.randomUUID()}
   const encrypted=await seal(env,row,url)
   const now=Date.now()
   const result=await q(db,`INSERT INTO mf_live_drive(owner,input,job,secret,armed,until_ms,state) VALUES(?,?,?,?,?,?,'armed')
    ON CONFLICT(owner) DO UPDATE SET input=excluded.input,job=excluded.job,secret=excluded.secret,armed=excluded.armed,
    until_ms=excluded.until_ms,state='armed',attempts=0,requested=0,video=NULL,lease=0,size=0
    WHERE secret IS NULL`,id,input,row.job,encrypted,now,now+2*hour).run()
   if(!result.meta.changes)throw httpError(409,'Another save is pending. Refresh for its status.')
  }
 }else if(request.method!=='GET')throw httpError(405,'Unsupported method.')
 const row=await lookup(db,id)
 return json({success:true,state:row?.state||'off',job:row?.job,until:row?.until_ms},200,cors)
}
const finish=(db,row,state)=>q(db,'UPDATE mf_live_drive SET state=?,secret=NULL,lease=0 WHERE job=? AND secret IS NOT NULL',state,row.job).run()
// Called before retention filters the provider list. Protect exactly one new recording.
export async function reserveDrive(db,channel,videos){
 if(!channel.employee_id)return
 const row=await lookup(db,channel.employee_id)
 if(!row?.secret)return
 if(row.input!==channel.live_input_uid){await finish(db,row,'failed');return}
 if(channel.status!=='ready'||channel.approval!=='approved'||(channel.audience&&channel.audience!=='Everyone')){
  await finish(db,row,'failed');return
 }
 if(!row.video){
  const video=videos.filter(v=>valid(v.uid)&&v.uid!==row.input&&(!v.liveInput||v.liveInput===row.input)&&
    Date.parse(v.created)>=row.armed&&Date.parse(v.created)<=row.until_ms).sort((a,b)=>Date.parse(a.created)-Date.parse(b.created))[0]
  if(!video)return
  await q(db,"UPDATE mf_live_drive SET video=?,state='recording',until_ms=? WHERE job=? AND state='armed'",video.uid,row.armed+26*hour,row.job).run()
 }
 const current=await lookup(db,channel.employee_id)
 if(!current?.secret)return
 const v=videos.find(x=>x.uid===current.video)
 if(v?.status?.state==='error'){await finish(db,current,'failed');return}
 if(v?.status?.state==='ready'&&current.state==='recording')
  await q(db,"UPDATE mf_live_drive SET state='preparing',until_ms=? WHERE job=? AND state='recording'",Date.now()+2*hour,current.job).run()
 return current.video
}
const media='https://customer-ko2dihwrdhm1mxrf.cloudflarestream.com/'
async function provider(env,path,method='GET'){
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/stream/'+path,{
  method,headers:{Authorization:'Bearer '+env.CLOUDFLARE_STREAM_API_TOKEN},redirect:'error',signal:AbortSignal.timeout(12000)})
 const data=await r.json()
 if(!r.ok||!data.success||!data.result)throw Error('Provider unavailable')
 return data.result
}
async function transfer(env,row){
 const db=env.DB
 const v=await provider(env,row.video)
 if(v.uid!==row.video||v.liveInput!==row.input||v.status?.state!=='ready')return
 const result=await provider(env,row.video+'/downloads',row.requested?'GET':'POST')
 if(!row.requested&&result.default)await q(db,'UPDATE mf_live_drive SET requested=1 WHERE job=?',row.job).run()
 if(result.default?.status==='error')return finish(db,row,'failed')
 if(result.default?.status!=='ready')return
 const url=await seal(env,row)
 let start=0
 const confirm=async(r,total)=>{
  const data=await r.json()
  if(!data.id||(data.size!=null&&Number(data.size)!==total))throw Error('Unconfirmed')
  await finish(db,row,'saved')
 }
 if(row.size){
  const check=await fetch(url,{method:'PUT',redirect:'manual',headers:{'Content-Range':'bytes */'+row.size},body:'',signal:AbortSignal.timeout(15000)})
  if(check.ok)return confirm(check,row.size)
  if(check.status!==308){
   if([400,401,403,404,410].includes(check.status))return finish(db,row,'failed')
   return
  }
  const range=check.headers.get('range')
  if(range&&!/^bytes=0-\d+$/.test(range))return
  if(range)start=1+Number(range.split('-')[1])
 }
 if(row.attempts>=3)return finish(db,row,'failed')
 const headers={Origin:'https://maxifriends.com',Referer:'https://maxifriends.com/','Accept-Encoding':'identity'}
 if(start)headers.Range='bytes='+start+'-'
 const signal=AbortSignal.timeout(8*60000)
 await q(db,"UPDATE mf_live_drive SET attempts=attempts+1,state='uploading' WHERE job=?",row.job).run()
 const playbackId=v.requireSignedURLs?await signed(env,row.video,null,true):row.video
 const source=await fetch(media+playbackId+'/downloads/default.mp4',{headers,redirect:'error',signal})
 const length=Number(source.headers.get('Content-Length')),total=length+start
 if(!source.body||!Number.isSafeInteger(total)||length<=0||source.status!==(start?206:200)||
   !/^video\/mp4|^application\/octet-stream/i.test(source.headers.get('content-type')||'')||
   (row.size&&total!==row.size)||(start&&source.headers.get('content-range')!=='bytes '+start+'-'+(total-1)+'/'+total)){
  await source.body?.cancel();return
 }
 const lock=await q(db,'UPDATE mf_live_drive SET size=? WHERE job=? AND secret IS NOT NULL AND until_ms>?',total,row.job,Date.now()).run()
 if(!lock.meta.changes){await source.body.cancel();return}
 const upload=await fetch(url,{method:'PUT',redirect:'manual',signal,headers:{'Content-Type':'video/mp4','Content-Range':'bytes '+start+'-'+(total-1)+'/'+total},body:source.body,duplex:'half'})
 if(upload.ok)return confirm(upload,total)
 if([400,401,403,404,410].includes(upload.status))await finish(db,row,'failed')
}
export async function processDrive(env){
 const db=env.DB,now=Date.now()
 await setupDrive(db)
 await q(db,"UPDATE mf_live_drive SET state=CASE WHEN state='armed' THEN 'expired' ELSE 'failed' END,secret=NULL WHERE secret IS NOT NULL AND until_ms+CASE WHEN state='armed' THEN 180000 ELSE 0 END<? AND lease<=?",now,now).run()
 const {results}=await q(db,`SELECT d.* FROM mf_live_drive d JOIN creator_stream_channels c ON c.employee_id=d.owner AND c.live_input_uid=d.input
  JOIN creator_stream_access a ON a.employee_id=d.owner WHERE c.status='ready' AND a.status='approved' AND d.secret IS NOT NULL
  AND d.state IN ('preparing','uploading') AND d.lease<=? AND d.until_ms>? ORDER BY d.lease LIMIT 2`,now,now).all()
 await Promise.all(results.map(async row=>{
  const lease=now+10*60000
  if(!(await q(db,'UPDATE mf_live_drive SET lease=? WHERE job=? AND lease<=? AND secret IS NOT NULL',lease,row.job,now).run()).meta.changes)return
  try{await transfer(env,row)}catch{console.warn('Live Drive transfer deferred')}
  finally{await q(db,'UPDATE mf_live_drive SET lease=? WHERE job=? AND lease=?',Date.now()+10000,row.job,lease).run()}
 }))
}
