(() => {
 const {token,api,login,esc}=window.MF
 const $=id=>document.getElementById(id)
 const tipId=Number(new URLSearchParams(location.search).get('tip'))
 let tipHandle=''
 const session=token(), dialog=$('review'), send=$('send'), boost=$('boost')
 const units=n=>Number(n).toLocaleString()+(n===1?' Buck':' Bucks')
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
  send.disabled=busy||!state?.canShare||state.available<1
  boost.disabled=busy||!state||(state.spot?!!state.spot.hidden:!state.canShare||state.balance<state.price)
  $('refresh').disabled=busy
  dialog.querySelectorAll('button,input,select').forEach(el=>el.disabled=busy)
 }
 function render(){
  const {balance,history,available,spot,price,canShare}=state
  dispatchEvent(new CustomEvent('mf-wallet-balance',{detail:{balance,day:state.day}}))
  $('total').textContent=balance.toLocaleString()
  $('balance-label').innerHTML=(balance===1?'Buck':'Bucks')+'<span class="available"> available</span>'
  $('feedback').textContent=canShare?(available?'':'You need 1 Buck to send a gift.'):'Sending and promoting require an active public profile with a username.'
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
   return '<div class="gift-row"><span>'+(incoming?'From ':'To ')+(gift.handle?'@'+esc(gift.handle):'a member')+'<small>'+esc(stamp(gift.created))+'</small></span><strong class="'+(incoming?'incoming':'')+'">'+(incoming?'+':'−')+units(gift.amount)+'</strong></div>'
  }).join('')||'<p>Gifts you send and receive will appear here.</p>'
 }
 async function refresh(message=''){
  busy=true
  buttons()
  try{
   state=await request()
   if(tipId&&!tipHandle&&state.canShare&&state.available>=1){
    try{
     tipHandle=(await api('/shift/bucks?view=tip&person='+tipId)).handle
     sessionCheck()
     send.textContent='Tip @'+tipHandle
     message='Select Tip to review your gift to @'+tipHandle+'.'
    }catch{message='This member is unavailable for tips.'}
   }else if(tipId&&!tipHandle)message='You need a public profile and at least 1 MAXI Buck to tip.'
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
  const {available,balance}=state
  step('Send Bucks',`<form id="gift">
    <label>Exact username<input name="handle" autofocus required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@username" maxlength="21" pattern="@?[a-zA-Z0-9_]{3,20}"></label>
    <label for="gift-amount">MAXI Bucks</label>
    <div class="gift-amount"><input id="gift-amount" type="text" inputmode="numeric" required autocomplete="off" name="amount" pattern="[0-9]+" aria-describedby="gift-help" placeholder="Enter amount">
    <button type="button" class="secondary" id="all-bucks">Use all</button></div>
    <p id="gift-help">${available.toLocaleString()} available. Enter a whole amount. No daily or per-person limit.</p>
    <button>Review gift</button></form>`)
  const input=$('gift-amount')
  $('all-bucks').onclick=()=>{input.value=String(available);$('notice').textContent='';input.focus()}
  if(tipHandle){
   $('gift').elements.handle.value='@'+tipHandle
   $('gift').elements.handle.readOnly=true
   input.focus()
  }
  $('gift').onsubmit=async e=>{
   e.preventDefault()
   if(busy)return
   const data=new FormData(e.target), amount=Number(data.get('amount'))
   if(!Number.isSafeInteger(amount)||amount<1||amount>available){
    $('notice').textContent='Enter a whole number from 1 to '+available.toLocaleString()+'.'
    input.focus()
    return
   }
   busy=true
   buttons()
   try{
    const {person,requestId}=await request({action:'lookup',handle:data.get('handle')})
    if(tipHandle&&person.id!==tipId)throw Error('That username changed. Reopen the creator’s profile to try again.')
    confirmAction('Review gift','<p>Send <strong>'+amount.toLocaleString()+(amount===1?' MAXI Buck':' MAXI Bucks')+'</strong> to <strong>'+esc(person.name||'')+' @'+esc(person.handle)+'</strong>?</p><p>You’ll have '+units(balance-amount)+' left. Gifts are final and have no cash value.</p>','Send '+units(amount),
     {action:'give',requestId,recipient:person.id,handle:person.handle,amount,confirm:true},'Sent '+units(amount)+' to @'+person.handle+'.')
   }catch(error){$('notice').textContent=error.message}
   finally{busy=false;buttons()}
  }
 }
 boost.onclick=async()=>{
  const {day,price,spot,handle,balance}=state
  if(spot)return confirmAction('Hide promotion?','<p>Remove your profile from rotation now. No refund. You can promote again after '+esc(stamp(spot.expires))+'.</p>','Hide promotion',{action:'hide',expires:spot.expires},'Your promotion is hidden.')
  busy=true;buttons()
  let opts=[{key:'profile',label:'Profile · @'+handle}]
  try{
   const {options}=await api('/shift/bucks?view=targets')
   sessionCheck()
   opts.push(...options)
  }catch{
   $('feedback').textContent='Couldn’t load promotion options. Refresh to try again.'
   return
  }finally{busy=false;buttons()}
  step('Get featured','<form id="placement"><label>What should we feature?<select name="target">'+opts.map((o,i)=>'<option value="'+i+'">'+esc(o.label)+'</option>').join('')+'</select></label><p>Your profile, recent public posts, approved public channel and claimed communities are eligible. A channel placement can appear while offline.</p><button>Review · '+price+' Bucks</button></form>')
  $('placement').onsubmit=event=>{
   event.preventDefault()
   const {key,label}=opts[Number(event.target.elements.target.value)]
   confirmAction('Review promotion','<p><strong>'+esc(label)+'</strong></p><p>Spend '+price+' MAXI Bucks for 24 hours in the labeled Promoted rotation on Network, MAXI HQ and the marketplace.</p><p>Members see your username and a link to the selected page. Views vary. Hiding or removing it won’t refund or extend the promotion.</p><p>Balance after purchase · '+(balance-price)+' Bucks</p>','Spend '+price+' Bucks',
    {action:'promote',target:key,label,handle,day,cost:price,confirm:true},'Your promotion is in rotation.')
  }
 }
 addEventListener('mf-shop-change',()=>{if(!busy)refresh()})
 $('refresh').onclick=()=>refresh()
 if(session)refresh()
 else{
  $('balance-label').textContent=''
  $('total').textContent='Shop creator kits and custom work.'
  $('feedback').textContent=''
  send.disabled=boost.disabled=false
  send.textContent='Sign in'
  $('live-status').hidden=false
  $('live-status').textContent='75 MAXI Bucks for 24 hours'
  boost.textContent='Sign in to promote'
  send.onclick=boost.onclick=login
 }
})()
