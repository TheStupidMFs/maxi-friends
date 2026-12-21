const key='mf.preview.1', auth='maxi.employee.session.v1'
const read=()=>localStorage.getItem(auth)
const entry=document.querySelector('#pilot-entry')
const status=message=>{if(entry)entry.querySelector('[role=status]').textContent=message}
const clear=()=>{for(const suffix of ['','.pins','.guide','.quiet'])sessionStorage.removeItem(key+suffix)}
let serial=0,dispose,watch,retryOnReconnect=false
function stop(){
 retryOnReconnect=false
 serial++
 clearInterval(watch)
 dispose?.()
 dispose=null
 entry?.querySelector('button')?.remove()
}
async function boot(){
 stop()
 status('Checking access…')
 const attempt=serial,session=read()
 if(!entry&&sessionStorage.getItem(key)!=='on')return
 if(!session||location.origin!=='https://maxifriends.com'){
  clear()
  status('Sign in on the Floor first, then reopen this link in the same browser.')
  if(entry){
   const login=document.createElement('button')
   login.textContent='Sign in on the Floor'
   login.onclick=()=>{
    sessionStorage.setItem('maxi.auth.return','/app-preview/')
    sessionStorage.setItem('maxi.guest.signin','1')
    location.assign('/')
   }
   entry.querySelector('[role=status]').after(login)
  }
  return
 }
 const valid=()=>attempt===serial&&session===read()
 watch=setInterval(()=>{if(!valid()){clear();stop();status('Account changed. Reopen this link.')}},750)
 try{
  const res=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/shift/app-preview',{
   headers:{Authorization:'Bearer '+session},credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8500)})
  if(!valid())return
  if(!res.ok){
   if([401,403].includes(res.status)){clear();stop();return status('Preview unavailable for this sign-in. Return to the Floor to check your account.')}
   throw Error()
  }
  const data=await res.json()
  if(!valid()||!data.success||data.version!==1||!Array.isArray(data.sections))throw Error()
  if(entry){
   status('Private preview 5 · Access confirmed. Posts, messages, purchases and account changes are live. Explore without submitting anything.')
   const button=document.createElement('button')
   button.textContent='Start private preview'
   button.onclick=async()=>{
    if(!valid())return
    sessionStorage.setItem(key,'on')
    if('serviceWorker' in navigator)navigator.serviceWorker.register('/app-preview/sw.js',{scope:'/app-preview/'}).catch(()=>{})
    location.assign('/')
   }
   entry.querySelector('[role=status]').after(button)
   const link=document.createElement('link')
   link.rel='manifest';link.href='/app-preview/manifest.webmanifest';document.head.append(link)
   dispose=()=>link.remove()
  }else{
   const {mount}=await import('./ui.js?v=5')
   if(valid()&&sessionStorage.getItem(key)==='on')dispose=mount(data.sections,key,()=>{clear();stop()})
  }
 }catch{
  if(!valid())return
  stop()
  retryOnReconnect=!entry
  status('Couldn’t check access. Check your connection and try again.')
  if(entry){
   const retry=document.createElement('button')
   retry.textContent='Try again'
   retry.onclick=boot
   entry.querySelector('[role=status]').after(retry)
  }else if(sessionStorage.getItem(key)==='on'){
   const retry=document.createElement('button')
   retry.type='button'
   retry.textContent='Preview unavailable · Try again'
   retry.style.cssText='position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:10000;max-width:94vw;width:max-content;min-height:44px;padding:10px 16px;border:0;border-radius:16px;background:#143fcc;color:white;font:700 15px system-ui'
   retry.onclick=boot
   document.body.append(retry)
   dispose=()=>retry.remove()
   watch=setInterval(()=>{if(read()!==session){clear();stop()}},750)
  }
 }
}
window.addEventListener('storage',e=>{if(!e.key||e.key===auth){clear();stop();status('Sign-in changed. Refresh to check access.')}})
// A suspended tab may have missed a logout or a server-side rollout change.
let suspended=false
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  suspended=true
  stop()
  status('Checking access…')
 }else if(suspended){
  suspended=false
  boot()
 }
})
window.addEventListener('online',()=>{if(retryOnReconnect&&!document.hidden)boot()})
window.addEventListener('pagehide',()=>{suspended=false;stop()})
window.addEventListener('pageshow',e=>{if(e.persisted){suspended=document.hidden;if(!suspended)boot()}})
boot()
