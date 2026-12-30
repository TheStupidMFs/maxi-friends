(() => {
 const {token,api,login,esc}=window.MF
 const $=id=>document.getElementById(id)
 const session=token(), dialog=$('review'), send=$('send'), boost=$('boost')
 const stamp=time=>new Date(time).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
 let state,busy=false
 const sessionCheck=()=>{
  if(session!==token()){location.reload();throw Error('Account changed.')}
 }
 addEventListener('storage',sessionCheck)
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 async function request(body){
  sessionCheck()
  const data=await api('/shift/bucks',body)
  sessionCheck()
  return data
 }
 function buttons(){
  send.disabled=busy||!state?.canShare||state.available<5
  boost.disabled=busy||!state||(state.spot?!!state.spot.hidden:!state.canShare||state.balance<state.price)
  $('refresh').disabled=busy
  dialog.querySelectorAll('button,input,select').forEach(el=>el.disabled=busy)
 }
 function render(){
  const {balance,history,available,spot,price,canShare}=state
  $('total').textContent=balance.toLocaleString()
  $('balance-label').textContent='Available MAXI Bucks'
  $('feedback').textContent=canShare?available+' Bucks available to send today. Minimum gift 5 Bucks.':'Sending and promoting require an active public profile with a username.'
  if(!canShare){
   const profile=document.createElement('a')
   profile.href='/profile'
   profile.textContent='View profile'
   $('feedback').append(' ',profile)
  }
  boost.textContent=spot?(spot.hidden?'Promotion hidden':'Hide promotion'):'Review · '+price+' Bucks'
  $('live-status').hidden=false
  $('live-status').textContent=spot?(spot.hidden?'Hidden until ':canShare?'In rotation until ':'Unavailable to viewers. Expires ')+stamp(spot.expires):balance<price?'You need '+(price-balance)+' more Bucks.':'One placement at a time.'
  $('receipts').hidden=false
  $('history').innerHTML=history.map(gift=>{
   const incoming=gift.direction==='in'
   return '<div class="gift-row"><span>'+(incoming?'From ':'To ')+(gift.handle?'@'+esc(gift.handle):'a member')+'<small>'+esc(stamp(gift.created))+'</small></span><strong class="'+(incoming?'incoming':'')+'">'+(incoming?'+':'−')+esc(gift.amount)+' Bucks</strong></div>'
  }).join('')||'<p>Gifts you send and receive will appear here.</p>'
 }
 async function refresh(message=''){
  busy=true
  buttons()
  try{
   state=await request()
   render()
   if(message)$('feedback').textContent=message+' '+$('feedback').textContent
  }catch{
   state=null
   $('total').textContent='—'
   $('live-status').hidden=true
   $('feedback').textContent=message+' Couldn’t load your balance. Refresh to try again.'
   $('receipts').hidden=false
   $('history').replaceChildren()
  }finally{busy=false;buttons()}
 }
 function step(title,html){
  $('title').textContent=title
  $('notice').textContent=''
  $('step').innerHTML=html
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  dialog.querySelector('input, .secondary')?.focus()
 }
 $('close').onclick=()=>dialog.close()
 dialog.oncancel=e=>{if(busy)e.preventDefault()}
 function confirmAction(title,summary,label,body,done){
  step(title,summary+'<button class="secondary" id="cancel">Cancel</button><button id="confirm">'+esc(label)+'</button>')
  $('cancel').onclick=()=>dialog.close()
  $('confirm').onclick=async()=>{
   if(busy)return
   busy=true
   buttons()
   let message
   try{await request(body);message=done}
   catch(error){message='Couldn’t confirm. '+error.message+' Check your history before retrying.'}
   dialog.close()
   await refresh(message)
  }
 }
 send.onclick=()=>{
  const {choices,available,day,balance}=state
  step('Send Bucks','<form id="gift"><label>Exact username<input name="handle" autofocus required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@username" maxlength="21" pattern="@?[a-zA-Z0-9_]{3,20}"></label><label>Amount<select name="amount">'+choices.filter(n=>n<=available).map(n=>'<option value="'+n+'">'+n+' MAXI Bucks</option>').join('')+'</select></label><p>'+available+' available to send. One gift per member each Pacific day.</p><button>Review gift</button></form>')
  $('gift').onsubmit=async e=>{
   e.preventDefault()
   if(busy)return
   const data=new FormData(e.target), amount=Number(data.get('amount'))
   busy=true
   buttons()
   try{
    const {person}=await request({action:'lookup',handle:data.get('handle')})
    confirmAction('Review gift','<p>Send <strong>'+amount+' MAXI Bucks</strong> to <strong>'+esc(person.name||'')+' @'+esc(person.handle)+'</strong>?</p><p>You’ll have '+(balance-amount)+' Bucks left. Gifts are final and have no cash value.</p>','Send '+amount+' Bucks',
     {action:'give',recipient:person.id,handle:person.handle,amount,day,confirm:true},'Sent '+amount+' Bucks to @'+person.handle+'.')
   }catch(error){$('notice').textContent=error.message}
   finally{busy=false;buttons()}
  }
 }
 boost.onclick=()=>{
  const {day,price,spot,handle,balance}=state
  if(spot)return confirmAction('Hide promotion?','<p>Remove your profile from rotation now. No refund. You can promote again after '+esc(stamp(spot.expires))+'.</p>','Hide promotion',{action:'hide',expires:spot.expires},'Your promotion is hidden.')
  confirmAction('Promote @'+handle+'?','<p>Spend <strong>'+price+' MAXI Bucks</strong> for 24 hours in the labeled Promoted rotation on Network, MAXI HQ and the marketplace.</p><p>Only your public name and username appear, linked to your profile. No guaranteed views. Hiding or making your profile private won’t refund or extend the promotion.</p><p>Balance after purchase · '+(balance-price)+' Bucks</p>','Spend '+price+' Bucks',
   {action:'promote',handle,day,cost:price,confirm:true},'Your profile joined the promoted rotation.')
 }
 $('refresh').onclick=()=>refresh()
 if(session)refresh()
 else{
  $('balance-label').textContent='Your rewards'
  $('total').textContent='Earn & spend'
  $('feedback').textContent='Sign in to see your balance and send a gift.'
  send.disabled=boost.disabled=false
  send.textContent='Sign in'
  $('live-status').hidden=false
  $('live-status').textContent='75 MAXI Bucks for 24 hours'
  boost.textContent='Sign in to promote'
  send.onclick=boost.onclick=login
 }
})()
