// This panel never calls the live Checkout endpoint or grants real benefits.
export async function monthlyPreview(){
 const wallet=new URLSearchParams(location.search).get('wallet')==='1'
 const panel=document.querySelector('#plus')
 const title=panel.querySelector('h2'),copy=panel.querySelector('p'),choices=panel.querySelector('.plus-choices')
 const note=panel.querySelector('small'),output=panel.querySelector('output')
 const session=window.MF.token()
 const current=()=>window.MFAccount.current()&&window.MF.token()===session
 panel.hidden=false
 panel.querySelector('.eyebrow span').textContent=wallet?'Private Apple Pay test':'Private test'
 title.textContent='7 days free, then $4.99/month'
 copy.textContent=wallet?'Stripe sandbox · Choose Apple Pay in Safari. Confirm only in test mode. No real charges or rewards.':'Stripe sandbox · Use a test card only. No real charges or account rewards.'
 note.after(choices)
 const call=(action,agree)=>window.MF.api('/plus/preview',{action:wallet?'wallet-'+action:action,agree})
 const button=(label,run)=>{
  const b=document.createElement('button')
  b.type='button';b.textContent=label;choices.append(b)
  b.onclick=async()=>{
   if(!current())return
   b.disabled=true
   try{await run()}catch(err){output.textContent=err.message}finally{b.disabled=false}
  }
 }
 const redirect=async action=>{
  output.textContent='Opening Stripe sandbox…'
  const data=await call(action,true)
  if(!current())return
  if(!data.url)return location.reload()
  const url=new URL(data.url)
  if(url.origin!==(action==='portal'?'https://billing.stripe.com':'https://checkout.stripe.com'))throw Error('Unexpected checkout address.')
  location.assign(url.href)
 }
 output.textContent='Checking test membership…'
 try{
  const state=await call('status')
  if(!current())return false
  output.textContent=''
  if(state.manage){
   title.textContent=state.active?(state.ending?'Test renewal off':state.status==='trialing'?'Your test trial is active':'Test membership active'):'Test membership inactive'
   note.textContent=state.active?(state.ending?'Access ends ': 'Next simulated charge of $4.99 on ')+new Date(state.until*1000).toLocaleDateString('en-US',{dateStyle:'medium',timeZone:'America/Los_Angeles'})+'.':'Stripe status: '+state.status
   button('Manage test billing',()=>redirect('portal'))
   return state.active
  }
  const label=document.createElement('label'),agree=document.createElement('input')
  label.className='mf-renew';agree.type='checkbox';agree.autocomplete='off'
  label.append(agree,'I understand this simulates automatic monthly renewal after the free trial.')
  note.append(label)
  button(state.status==='open'?'Resume monthly test':wallet?'Test Apple Pay':'Test monthly signup',()=>{
   if(!agree.checked){agree.focus();output.textContent='Check the box to continue.';return}
   return redirect('start')
  })
  if(new URLSearchParams(location.search).get('preview')==='return')output.textContent='Waiting for confirmation. Refresh to check again.'
 }catch(err){
  output.textContent=err.message
  button('Retry',()=>location.reload())
 }
 return false
}
