const plans={month:'$4.99/month',year:'$49.99/year'}
export function billingPanel(plus,count){
 const panel=document.querySelector('#plus')
 if(!plus.manage && (!plus.open || count))return
 panel.hidden=false
 const title=panel.querySelector('h2'), status=panel.querySelector('.eyebrow span')
 const message=panel.querySelector('p'),note=panel.querySelector('small'),output=panel.querySelector('output')
 const session=window.MF.token()
 const cameBack=new URLSearchParams(location.search).get('checkout')
 if(cameBack)history.replaceState(null,'',location.pathname)
 let agree
 function action(label,path,plan){
  const button=document.createElement('button')
  button.type='button'
  button.textContent=label
  if(plan){
   const price=document.createElement('strong')
   price.textContent=plans[plan]
   button.append(price)
  }
  panel.querySelector('.plus-choices').append(button)
  button.onclick=async()=>{
   if(!window.MFAccount.current() || session!==window.MF.token())return
   if(plan&&!agree.checked){
    output.textContent='Review and accept automatic renewal before continuing.'
    agree.focus()
    return
   }
   const buttons=panel.querySelectorAll('button')
   buttons.forEach(b=>b.disabled=true)
   output.textContent='Opening Stripe…'
   try{
    const {url}=await window.MF.api('/plus/'+path,plan?{plan,renewal:'2026-12-18',trialDays:plus.trial?7:0}:{})
    const destination=new URL(url)
    const allowed=path==='checkout'?'https://checkout.stripe.com':'https://billing.stripe.com'
    if(destination.origin!==allowed)throw Error('Could not open Stripe.')
    if(window.MFAccount.current() && session===window.MF.token())location.assign(destination.href)
   }catch(err){
    output.textContent=err.name==='TimeoutError'?'Stripe is taking a little longer. Refresh to check your membership.':err.message
    buttons.forEach(b=>b.disabled=false)
   }
  }
 }
 if(plus.manage){
  const trial=plus.status==='trialing'
  const date=plus.until?new Date(plus.until*1000).toLocaleString('en-US',{
   timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'
  }):''
  status.textContent=plus.unavailable?'Check status':!plus.active?'Inactive':plus.ending?'Renewal off':trial?'Free trial':'Active'
  title.textContent=plus.unavailable?'Billing status unavailable':!plus.active?'Check your subscription':
   plus.ending?'Your access ends '+date:(trial?'Your first payment is due ':'Your plan renews ')+date
  message.textContent=plus.unavailable?'Refresh to verify your membership or open Stripe to review billing.':
   !plus.active?'Open Stripe to check payment details or manage renewal.':
   plus.ending?'Automatic renewal is off. Your benefits continue until the date above.':
   plans[plus.plan]+' plus any applicable tax. You can cancel before renewal in Stripe.'
  note.textContent=count?'Your holder rewards already include at least 50 MAXI Bucks. They don’t stack with MAXI+. Holding an NFT does not cancel billing.':'Manage payment methods, receipts and cancellations in Stripe.'
  action('Manage billing','portal')
 }else{
  status.textContent=plus.trial?'7 days free':'Welcome back'
  title.textContent='Start earning MAXI Bucks.'
  message.textContent='Earn 50 MAXI Bucks per daily clock-in and get a MAXI+ subscriber card. One reward per Pacific day. MAXI Bucks have no cash value.'
  action('Monthly','checkout','month')
  action('Yearly · 16% off','checkout','year')
  note.textContent=(plus.trial?'First 7 days free. Then your plan renews':'Your plan starts today and renews')+
   ' automatically at the selected price plus any applicable tax. Cancel via My Membership, Manage billing before your trial ends or the next charge. '
  for(const [text,href] of [['Terms','/terms/'],['Privacy','/privacy/'],['Billing and refunds','/billing/']]){
   const link=document.createElement('a')
   link.href=href;link.textContent=text;note.append(link,' ')
  }
  const label=document.createElement('label')
  agree=document.createElement('input')
  agree.type='checkbox'
  agree.autocomplete='off'
  label.className='mf-renew'
  label.append(agree,'I agree to automatic renewal at the price of the plan I select in USD plus applicable tax, until I cancel.')
  note.append(label)
  note.after(panel.querySelector('.plus-choices'))
  if(cameBack==='complete'){
   panel.querySelectorAll('.plus-choices button').forEach(button=>button.disabled=true)
   output.textContent='Waiting for Stripe confirmation. Refresh your card before starting another checkout.'
  }
  if(cameBack==='cancel')output.textContent='You left checkout. You can resume the same plan here.'
 }
}
