import {drive} from '/studio/record/files.js'
const client='995537030572-3af7652ot8eb2l5mailhmfo0j1nbellc.apps.googleusercontent.com'
const picker=document.querySelector('#file')
const save=document.querySelector('#save')
const message=document.querySelector('#message')
let script
picker.onchange=()=>{
  save.disabled=true
  message.textContent=''
  const file=picker.files[0]
  if(!file)return
  if(!file.size||!/[.](mkv|mp4|mov|flv|ts|m4v|webm|aac|m4a|wav|mp3|ogg|opus|avi|mts|m2ts|flac)$/i.test(file.name)){
    message.textContent='Choose a nonempty OBS video or audio recording.'
    return
  }
  if(window.google?.accounts?.oauth2){save.disabled=false;return}
  if(script)return
  message.textContent='Loading Google Drive…'
  script=document.createElement('script')
  script.src='https://accounts.google.com/gsi/client'
  script.onload=script.onerror=()=>{
    script.remove()
    script=null
    if(window.google?.accounts?.oauth2)picker.onchange()
    else message.textContent='Google Drive could not load. Check your connection and choose the recording again.'
  }
  document.head.append(script)
}
function warn(event){event.preventDefault();event.returnValue=true}
save.onclick=async()=>{
  const file=picker.files[0]
  if(!file||save.disabled)return
  picker.disabled=save.disabled=true
  window.addEventListener('beforeunload',warn)
  message.textContent='Confirm your Google account and keep this tab open.'
  try{
    const data=file.type?file:file.slice(0,file.size,'application/octet-stream')
    await drive(data,file.name,client,n=>message.textContent='Uploading · '+n+'%')
    message.textContent='Saved to Google Drive. Check your copy in Drive before removing the original.'
    picker.value=''
  }catch{
    message.textContent='Save unconfirmed. Check Google Drive for a copy and available space before retrying. Your original is unchanged.'
    save.disabled=false
  }finally{
    window.removeEventListener('beforeunload',warn)
    picker.disabled=false
  }
}
