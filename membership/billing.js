export function billingPanel(plus,count){
 const panel=document.querySelector('#plus')
 panel.hidden=false
 const msg=panel.querySelector('p')
 function action(label,path,plan){
  const button=document.createElement('button')
  button.className='primary'
  button.textContent=label
  panel.querySelector('.cta').append(button)
  button.onclick=async()=>{
   const buttons=panel.querySelectorAll('button')
   buttons.forEach(b=>b.disabled=true)
   try{
    const {url}=await window.MF.api('/plus/'+path,{plan})
    if(!['https://checkout.stripe.com','https://billing.stripe.com'].includes(new URL(url).origin))throw Error('Invalid destination.')
    if(window.MFAccount.current())location.assign(url)
   }catch(err){
    panel.querySelector('output').textContent=err.message
    buttons.forEach(b=>b.disabled=false)
   }
  }
 }
 if(plus.manage){
  const date=new Date(plus.until*1000).toLocaleString('en-US',{
   timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'
  })
  const trial=plus.status==='trialing'
  const message=plus.ending
   ? 'Renewal off. '+(trial?'Trial access':'Subscription access')+' ends '+date+'.'
   : (trial?'Trial converts to a test subscription on ':'Test subscription renews on ')+date+'.'
  msg.textContent=(count?'You have holder access. ':'')+
   (plus.active?message:plus.ending?'Test access ended.':'Check your test payment status.')+' No real charges.'
  action('Manage test billing','portal')
 }else if(count){
  msg.textContent='Your holder access is included. No subscription needed.'
 }else{
  msg.textContent='Get a MAXI+ card and 50 MAXI Bucks per daily clock-in. '+(plus.trial?'Try 7 days free, then renew automatically at the selected price. ':'Renews at the selected price. ')+'Cancel in the billing portal. Use test cards only.'
  action('$4.99 monthly','checkout','month')
  action('$49.99 yearly','checkout','year')
 }
}
