let loaded
async function challenge(sitekey){
 if(!window.turnstile){
  loaded??=new Promise((resolve,reject)=>{
   const el=document.createElement('script')
   el.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
   el.onload=resolve
   el.onerror=()=>{loaded=null;reject(Error('Could not load viewer verification.'))}
   document.head.append(el)
  })
  await loaded
 }
 const box=document.createElement('dialog'),stage=document.createElement('div')
 box.setAttribute('aria-label','Verify playback')
 box.append(stage)
 document.body.append(box)
 box.showModal()
 let widget
 try{
  return await new Promise((resolve,reject)=>{
   const failed=()=>reject(Error('Verification incomplete. Try again.'))
   box.oncancel=failed
   widget=window.turnstile.render(stage,{sitekey,action:'live',size:'flexible',callback:resolve,'error-callback':failed,'expired-callback':failed})
  })
 }finally{if(widget!=null)window.turnstile.remove(widget);box.remove()}
}
export async function access(data,proof){
 const session=localStorage.getItem('maxi.employee.session.v1')
 const response=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/stream/'+(data.input?'playback':'clip-playback'),{
  method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(11000),
  headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session}:{})},
  body:JSON.stringify({...data,proof})
 })
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Viewer check unavailable.')
 if(result.challenge&&!proof)return access(data,await challenge(result.challenge))
 if(!/^[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+$/.test(result.key||''))throw Error('Playback unavailable.')
 return result
}
export async function preview(frame,input){
 while(frame.isConnected&&frame.dataset.input===input){
  try{
   const {key}=await access({input})
   if(!frame.isConnected||frame.dataset.input!==input)return
   frame.src='https://customer-ko2dihwrdhm1mxrf.cloudflarestream.com/'+key+'/iframe?muted=true'
  }catch{delete frame.dataset.input;frame.removeAttribute('src');return}
  await new Promise(resolve=>setTimeout(resolve,240000))
 }
}
