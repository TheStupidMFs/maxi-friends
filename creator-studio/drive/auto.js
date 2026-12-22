import {connect} from '/studio/record/files.js'
const status=document.querySelector('#state'),arm=document.querySelector('#arm'),cancel=document.querySelector('#cancel')
const token=localStorage.getItem('maxi.employee.session.v1')
const endpoint='https://maxi-friends-beta.foolyonsol.workers.dev/stream/creator/drive'
let current,timer,busy=false
const states={
 off:'Automatic save is off.',
 recording:'Broadcast detected. Your save will start when the recording is ready.',
 preparing:'Preparing your MP4. You can close this tab.',
 uploading:'Sending to Drive. You can close this tab.',
 saved:'Last broadcast saved to Google Drive. Automatic save is now off.',
 failed:'Save unconfirmed. Check Google Drive and available space. Use your local recording below if needed.',
 expired:'Setup expired without a broadcast. Connect again before going live.',
 cancelled:'Automatic save cancelled.'
}
function session(){
 if(!token||localStorage.getItem('maxi.employee.session.v1')!==token)throw Error('Sign in to Creator Studio and reopen this page.')
}
async function api(body){
 session()
 const r=await fetch(endpoint,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(18000)})
 const data=await r.json()
 if(!r.ok||!data.success)throw Error(data.error||'Could not check automatic save.')
 return data
}
function render(row){
 current=row
 const armed=row.state==='armed'
 status.textContent=armed&&row.until<Date.now()?'Setup window ended. Checking for broadcasts…':armed?'Ready. Start by '+new Date(row.until).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})+'. You can close this tab.':states[row.state]
 cancel.hidden=!armed
 arm.hidden=armed||['recording','preparing','uploading'].includes(row.state)
 if(arm.hidden)timer=setTimeout(()=>run(),30000)
}
async function run(action){
 if(busy)return
 clearTimeout(timer)
 busy=arm.disabled=cancel.disabled=true
 try{
  session()
  let body
  if(action==='arm'){
   if(!window.google?.accounts?.oauth2)throw Error('Google is still loading or blocked. Try again.')
   status.textContent='Choose a Drive account. Wait for Ready before streaming.'
   const auth=await connect('995537030572-3af7652ot8eb2l5mailhmfo0j1nbellc.apps.googleusercontent.com')
   session()
   const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size',{
    method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json','X-Upload-Content-Type':'video/mp4'},
    body:JSON.stringify({name:'Maxi Live '+new Date().toISOString().replace(/[:.]/g,'-')+'.mp4',mimeType:'video/mp4'}),
    signal:AbortSignal.timeout(20000)})
   if(!r.ok||!r.headers.get('location'))throw Error('Google Drive could not start the upload. Check your storage and reconnect.')
   body={action,upload:r.headers.get('location')}
  }else if(action==='cancel')body={action,job:current.job}
  render(await api(body))
 }catch(e){
  status.textContent=e.message+' Refresh to confirm your save status.'
 }finally{busy=arm.disabled=cancel.disabled=false}
}
arm.onclick=()=>run('arm')
cancel.onclick=()=>run('cancel')
if(token){
 const script=document.createElement('script')
 script.src='https://accounts.google.com/gsi/client'
 document.head.append(script)
 run()
}else{
 status.textContent='Sign in to Creator Studio to enable automatic saves.'
 arm.hidden=true
}
