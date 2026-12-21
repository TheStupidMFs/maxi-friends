async function googleButton(){
 if(!window.google?.accounts?.id)await new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  const timer=setTimeout(()=>reject(Error('Google took too long. Refresh and try again.')),12000)
  script.src='https://accounts.google.com/gsi/client'
  script.onload=()=>{clearTimeout(timer);resolve()}
  script.onerror=()=>{clearTimeout(timer);reject(Error('Couldn’t load Google. Refresh to try again.'))}
  document.head.append(script)
 })
 return window.google.accounts.id
}
export async function signins(){
 const panel=document.querySelector('#signins'),session=window.MF.token()
 const current=()=>session&&window.MFAccount.current()&&session===window.MF.token()
 const api=body=>window.MF.api('/access/link',body)
 const {profiles,main,revision}=await api()
 if(!current())return
 const [mail,google]=profiles.map(p=>p.handle)
 const target=main?0:profiles[0].id
 const action=main?'Unlink sign-ins':'Link Google & email'
 const detail=main?'Google and email both open '+mail+'. Your membership and MAXI Bucks stay on this profile.':'Use either sign-in for '+mail+' and keep your original MAXI Bucks.'
 const summary=main?'Email will open '+mail+' again and Google will open '+google+'. Any MAXI+ plan stays with '+mail+'.':'Google will open '+mail+' instead of '+google+'. Unlink to access '+google+' again.'
 panel.hidden=false
 let generation=0
 function add(tag,text,parent=panel){
  const el=document.createElement(tag)
  el.textContent=text
  parent.append(el)
  return el
 }
 function button(label,run,secondary=false){
  const b=add('button',label)
  b.type='button'
  if(secondary)b.className='quiet'
  b.onclick=run
  return b
 }
 function step(title,caption){
  generation++
  panel.replaceChildren()
  add('small',caption)
  const h=add('h2',title)
  if(generation>1){h.tabIndex=-1;h.focus()}
 }
 function home(){
  step(main?'Sign-ins linked':'One profile, two ways in','Sign-in settings')
  add('p',detail)
  button(action,start)
 }
 function field(label,type,complete){
  const input=add('input','',add('label',label))
  input.type=type
  input.autocomplete=complete
  input.required=true
  return input
 }
 function start(){
  step(main?'Separate your sign-ins':'Keep '+mail+' as primary','1 of 3')
  add('p',summary+' Each profile keeps its posts, Bucks and subscriptions. Nothing is transferred or canceled.')
  const email=field('Sign-in email for '+mail,'email','email')
  const next=button('Continue',()=>{
   if(email.reportValidity())verify(email.value.trim())
  })
  email.onkeydown=e=>{if(e.key==='Enter')next.click()}
  button('Cancel',home,true)
 }
 async function verify(email){
  step('Verify '+google,'2 of 3')
  const gen=generation
  add('p','Choose the Google account for '+google+'. We’ll then email a code to '+mail+'.')
  const host=add('div','')
  const output=add('output','Loading Google…')
  button('Start over',start,true)
  button('Cancel',home,true)
  let busy=false
  try{
   const [{ticket,client},gis]=await Promise.all([api({step:'begin',target,revision}),googleButton()])
   if(!current()||gen!==generation)return
   output.textContent=''
   gis.initialize({client_id:client,nonce:ticket,auto_select:false,callback:async r=>{
    if(!current()||gen!==generation||busy)return
    busy=true
    output.textContent='Verifying Google and sending your code…'
    try{
     await api({step:'send',target,revision,ticket,email,credential:r.credential})
     if(current()&&gen===generation)confirmCode(ticket)
    }catch(e){output.textContent=e.message;busy=false}
   }})
   gis.renderButton(host,{type:'standard',size:'large',width:Math.min(340,host.clientWidth)})
  }catch(e){output.textContent=e.message}
 }
 function confirmCode(ticket){
  step(main?'Confirm separation':'Confirm link to '+mail,'3 of 3')
  add('p',summary+' This signs both profiles out on all devices. No payments or subscription changes.')
  const input=field('8-digit code sent to '+mail+'’s email','text','one-time-code')
  input.pattern='[0-9]{8}'
  input.inputMode='numeric'
  input.maxLength=8
  const output=add('output','Enter the code here only. You have 10 minutes from the Google step.')
  const submit=button(main?'Confirm unlink':'Confirm link & sign out',async()=>{
   if(!current()||!input.reportValidity())return
   submit.disabled=back.disabled=cancel.disabled=true
   output.textContent='Saving sign-in settings…'
   try{
    const result=await api({step:'confirm',target,revision,ticket,code:input.value,confirm:true})
    if(result.changed&&current())window.MFAccount.leave(true,true)
   }catch(e){
    output.textContent=e.message
    submit.disabled=back.disabled=cancel.disabled=false
   }
  })
  const back=button('Start over',start,true),cancel=button('Cancel',home,true)
 }
 home()
 if(location.hash==='#signins')panel.scrollIntoView()
}
