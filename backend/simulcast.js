// Staged until operator testing. Never expose an output key, even on provider errors.
const targets={twitch:'rtmps://live.twitch.tv:443/app',youtube:'rtmps://a.rtmps.youtube.com:443/live2'}
const valid=v=>typeof v==='string'&&/^[a-f0-9]{32}$/i.test(v)
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
export async function outputs(env,uid,body,allow){
 if(!valid(uid))fail(404,'Create a channel first.')
 const path='https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/stream/live_inputs/'+uid+'/outputs'
 async function send(suffix='',method='GET',data){
  const r=await fetch(path+suffix,{method,headers:{Authorization:'Bearer '+env.CLOUDFLARE_STREAM_API_TOKEN,'Content-Type':'application/json'},body:data&&JSON.stringify(data),signal:AbortSignal.timeout(4500)})
  if(method==='DELETE'&&r.status===204)return
  const result=await r.json().catch(()=>null)
  if(!r.ok||!result?.success)fail(502,'Unable to confirm destinations. Refresh before retrying.')
  return result.result
 }
 const list=async()=>{
  const entries=await send()
  if(!Array.isArray(entries))fail(502,'Destination list unavailable.')
  return entries.flatMap(x=>{
   const service=Object.keys(targets).find(k=>targets[k]===x.url)
   return service&&valid(x.uid)?[{service,uid:x.uid}]:[]
  })
 }
 if(!body)return list()
 if(body.action==='remove'&&valid(body.uid)){
  if(!(await list()).some(x=>x.uid===body.uid))fail(404,'Destination unavailable.')
  await send('/'+body.uid,'DELETE')
 }else if(body.action==='add'&&allow&&Object.hasOwn(targets,body.service)){
  if(typeof body.key!=='string'||!/^[a-z0-9_-]{10,180}$/i.test(body.key))fail(400,'Check the destination stream key.')
  if((await list()).some(x=>x.service===body.service))fail(409,'Remove the existing destination first.')
  await send('','POST',{url:targets[body.service],streamKey:body.key})
 }else fail(403,'Destination changes unavailable.')
 return list()
}
