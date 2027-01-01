import {billingPanel} from './billing.js?v=polish6'
import {prepare,paint,cardImage} from './card.js?v=slots1'
import {renderTools} from './art.js?v=start41'
import {tiers,getMembership} from './tiers.js'

const {api,login,token}=window.MF
const session=token()
const $=s=>document.querySelector(s)
const dialog=$('#options')

function modal(title,html){
 $('#dtitle').textContent=title
 $('#detail').innerHTML=html
 dialog.showModal()
 dialog.scrollTop=0
}
$('#close').onclick=()=>dialog.close()
function signIn(event){
 event.preventDefault()
 sessionStorage.setItem('maxi.auth.return','/membership/'+(event.currentTarget.closest('#plus')?'#plus':location.hash))
 login()
}
function render(member,balance,award,clockedIn){
 const rates=[member?.plus?50:0,50,65,80,100]
 const active=member?.level
 const current=tiers[active]
 // An unconfirmed checkout or an unavailable plan says nothing about the
 // member's actual tier. Keep previews separate from an issued card.
 const unresolved=member?.billingState==='unknown'||member?.billingState==='pending'
 const billingTitle=member?.billingState==='pending'?'Confirmation pending':'Plan not verified'
 let selected
 const status=$('#status')
 if(member){
  status.innerHTML='<button id="refresh">Refresh</button>'
  $('#refresh').onclick=()=>location.reload()
 }else{
  status.textContent='Guest preview · Sign in to see your own card'
  $('#account').textContent='Sign in'
  $('#account').onclick=signIn
 }
 const buttons=tiers.map((tier,i)=>{
  const btn=document.createElement('button')
  btn.textContent=unresolved&&active===i?'Status':tier.label
  btn.setAttribute('aria-label',btn.textContent+(active===i&&!unresolved?' · Your tier':''))
  btn.onclick=()=>show(i)
  $('.tiers').append(btn)
  return btn
 })
 function show(i){
  selected=i
  $('.top').classList.toggle('is-preview',i!==active)
  const tier=tiers[i],preview=i!==active,count=preview?tier.min:member.count
  const freePreview=!member&&i===0
  const waiting=unresolved&&!preview
  $('.top .stage').hidden=waiting
  $('.top .panel').style.gridColumn=waiting?'1 / -1':''
  $('.summary .metrics').hidden=freePreview
  if(!waiting)paint(tier,i,preview,count)
  buttons.forEach((btn,n)=>btn.setAttribute('aria-pressed',n===i))
  $('#mode').textContent=freePreview?'FREE PLAN':preview?'CARD PREVIEW':'YOUR MEMBERSHIP'
  $('#title').textContent=waiting?billingTitle:tier.title
  $('#intro').textContent=freePreview?'Post on the Floor, follow people and build a watchlist for free. No wallet required.':preview?
   'Preview · '+tier.range+' · '+tier.finish+'. '+(member?'Your membership stays the same.':'Sign in to load your card and balance.'):
   count?count+' verified Stupid MF'+(count===1?'':'s')+' on this account.':
   member.billingState==='pending'?'We’re waiting for a billing update. Refresh to check your membership before starting another checkout.':
   member.billingState==='unknown'?'We couldn’t verify your plan. Refresh or check billing below.':
   member.billingState==='inactive'?'Your MAXI+ subscription is inactive. Check billing to review your payment and renewal options.':
   member.privatePass?'Your daily rate is 50 MAXI Bucks. Earlier rewards stay the same.':
   member.preview?'Test card only. Your real account and MAXI Bucks balance are unchanged.':
   member.plus?'Your MAXI+ subscription is active.':
   'Your free membership includes a profile and a watchlist. Upgrade to start earning MAXI Bucks.'
  $('#bucks').textContent=Number.isFinite(balance)?balance.toLocaleString('en-US'):'—'
  $('#bucks + span').textContent=member?'MAXI Bucks':'MAXI Bucks balance'
  $('#licenses').parentElement.parentElement.hidden=!preview&&!count
  $('#licenses').textContent=count
  $('#licenseName').textContent=(preview?'Sample ':'')+(count===1?'Brand Slot':'Brand Slots')
  const rate=preview?rates[i]:member.dailyBucks
  const daily=!preview&&clockedIn&&!award?'Clocked in today. Resets at midnight PT. ':rate?(preview?'Sample rate · ':award?'Earned today · +':'Clock in for ')+(preview?rate:award||rate)+' MAXI Bucks'+(preview?' per day. ':award?' · Resets at midnight PT. ':' today. '):''
  $('#perk').textContent=freePreview?'MAXI+ members and verified Stupid MFs holders earn MAXI Bucks when they clock in.':daily+(preview?'':
   count?'Manage Brand Slots in MAXI HQ.':
   member.privatePass?'One reward per Pacific day.':
   member.preview?'Test billing is available below.':
   member.plus?'':
   member.billingState?'':'Hold a Stupid MF? Sign in with the wallet that holds it to see your holder card.')
  const next=document.createElement('a')
  if(!preview&&!member.preview){
   next.className='member-next'
   next.href=rate?(clockedIn||award?'/shift/#bank':'/'):'#plus'
   next.textContent=rate?(clockedIn||award?'Bucks history':'Go to clock-in'):member.billingState?'Check billing':'View MAXI+'
   if(rate||!$('#plus').hidden)$('#perk').append(next)
  }
  $('#manage').textContent=!member?'Sign in':preview?(unresolved?'Show my status':'Show my card'):'Manage membership'
  $('#manage').onclick=!member?signIn:preview?()=>show(active):manage
 }
 function manage(){
  modal('Manage membership',
   '<p>'+(unresolved?billingTitle:current.title)+(member.count?' · '+member.count+' verified Stupid MF'+(member.count===1?'':'s'):'')+'</p>'+
   '<a class="plan" href="/profile">Edit name and profile image</a>'+
   '<a class="plan" href="/wallet">Wallet &amp; access</a>'+
   (member.count?'<a class="plan" href="/shift/#membership">Manage Brand Slots</a><a class="plan" href="/markets/#community-watch">Community Watch</a><a class="plan" href="/collection/">The 2,222</a><a class="plan" href="/holder-chat">Holder chat</a>':'')+
   '<a class="plan" href="/bucks/">MAXI Bucks marketplace</a><a class="plan" href="/shift/#bank">MAXI Bucks history</a>'+
   ($('#plus').hidden?'':'<button class="plan" id="view-plus">View MAXI+ and billing</button>')+
   '<p class="note">Card designs follow your verified collection. No subscription is required for holder benefits.</p>')
  if($('#view-plus'))$('#view-plus').onclick=()=>{dialog.close();$('#plus').scrollIntoView({block:'center'})}
 }
 $('#compare').onclick=()=>{
  $('#compare-plans').focus({preventScroll:true})
  $('#compare-plans').scrollIntoView({block:'start'})
 }
 $('#save').onclick=()=>{
  const {src,side}=cardImage()
  const preview=selected!==active
  modal(preview?'Save preview':'Save your card','<img id="cardPNG" alt="Membership card '+side+'"><p>Download this side or press and hold the image to save it on your phone.</p><a class="primary" id="cardDownload">Download PNG</a>')
  $('#cardDownload').download='maxi-'+(preview?'preview-':'card-')+side+'.png'
  $('#cardPNG').src=$('#cardDownload').href=src
 }
 show(active??0)
 renderTools()
 $('.top').hidden=$('#benefits').hidden=false
}
function showPlans(){
 const panel=$('#plus')
 if(panel.hidden){
  panel.hidden=false
  panel.querySelector('.eyebrow span').textContent='Membership plans'
  $('#plus-title').textContent='$4.99 monthly or $49.99 yearly'
  panel.querySelector('p').textContent='Get a MAXI+ card and 50 MAXI Bucks per daily clock-in. New subscribers get a 7-day free trial.'
  const note=panel.querySelector('.plus-note')
  if(session)note.textContent='Checkout is currently closed. You can keep using your free account.'
  else{
   const button=document.createElement('button')
   button.textContent='Sign in to check availability'
   button.onclick=signIn
   panel.querySelector('.plus-choices').append(button)
  }
 }
}
function jumpToPlan(){
 if(location.hash==='#holder-options')$('#holder-options').open=true
 if(['#plus','#compare-plans','#holder-options','#benefits','#signins'].includes(location.hash))$(location.hash).scrollIntoView({block:'start'})
}
window.addEventListener('hashchange',jumpToPlan)
async function start(){
 let member,balance,award,clockedIn
 let person={name:'Maxi Friend',handle:'@maxifriends',number:'DEMO',image:'/assets/maxi-touch.png'}
 if(session){
  const [auth,verified,state]=await Promise.all([api('/auth/me'),api('/shift/member'),api('/shift/state').catch(()=>null)])
  if(!window.MFAccount.current())return endLoading()
  window.MFAccount.connect(auth.walletAddress)
  member=getMembership(verified)
  member.dailyBucks=verified.dailyBucks
  if(verified.monthlyPreview||verified.linkActive)import('./link.js?v=shared3').then(m=>m.signins()).catch(()=>{
   const el=$('#signins')
   if(el&&window.MFAccount.current()){
    el.hidden=false
    el.textContent='Couldn’t load sign-in settings. Refresh to try again.'
   }
  })
  if(verified.plus?.privatePass && verified.plus.active && !member.count){
   member.privatePass=member.plus=true
   Object.assign(tiers[0],{title:'MAXI+ benefits test',stamp:'MAXI+',label:'MAXI+',range:'Private pass',finish:'Cobalt plus'})
   const panel=$('#plus')
   panel.hidden=false
   panel.querySelector('.eyebrow span').textContent='Private pass'
   $('#plus-title').textContent='MAXI+ benefits active'
   panel.querySelector('p').textContent='Try MAXI Desk, market analytics and exclusive profile designs. This pass ends at midnight PT after December 20 and won’t renew.'
   panel.querySelector('.plus-note').textContent=state?.active?
    'Already clocked in today. See your reward in Bucks history.':
    'Clock in on the Floor for 50 MAXI Bucks. This changes your real balance.'
   const choices=panel.querySelector('.plus-choices')
   choices.style.flexWrap='wrap'
   for(const [label,path] of [['Open MAXI Desk','/desk/'],['Profile store','/seasons/#store'],['Analytics','/seasons/#markets'],[state?.active?'Bucks history':'Go to Floor',state?.active?'/shift/#bank':'/']]){
    const btn=document.createElement('button')
    btn.type='button'
    btn.textContent=label
    btn.onclick=()=>location.assign(path)
    choices.append(btn)
   }
   const params=new URLSearchParams(location.search)
   if(params.get('annual')==='1'||params.has('wallet')||params.has('decline')||params.has('preview')||params.has('billing')){
    const {monthlyPreview}=await import('./preview.js?v=pair1')
    await monthlyPreview(true)
   }
  }else if(verified.monthlyPreview&&!member.count&&!verified.plus?.manage){
   const {monthlyPreview}=await import('./preview.js?v=pair1')
   if(await monthlyPreview()){
    member.preview=true
    Object.assign(tiers[0],{title:'MAXI+ test member',stamp:'TEST',label:'MAXI+',range:'Sandbox',finish:'Cobalt plus'})
   }
  }else if(verified.plus){
   if(!member.count){
    if(verified.plus.unavailable){
     member.billingState='unknown'
     member.dailyBucks=null
    }else if(!verified.plus.active){
     if(verified.plus.manage)member.billingState='inactive'
     else if(verified.plus.open&&new URLSearchParams(location.search).get('checkout')==='complete')member.billingState='pending'
    }
   }
   billingPanel(verified.plus,member.count)
   if(verified.plus.active&&!member.count){
    Object.assign(tiers[0],{title:'MAXI+ subscriber',stamp:'MAXI+',label:'MAXI+',range:'Subscription',finish:'Cobalt plus'})
    member.plus=true
   }
  }
  if(!member.count){
   showPlans()
   if(verified.linkActive && (verified.plus?.open || verified.plus?.manage)){
    const shared=document.createElement('p')
    shared.textContent='Google and email use the same MAXI+ membership and MAXI Bucks balance.'
    $('#plus-title').after(shared)
   }
  }
  balance=state?.balance
  award=state?.award
  clockedIn=state?.active===true
  const p=auth.profile
  person={name:p.displayName?.trim()||'Maxi Friend',handle:p.username?'@'+p.username.replace(/^@/,''):'Maxi Friends',
   number:p.employeeNumber||'—',image:p.avatarUrl||p.nftImage||''}
 }
 if(!session)showPlans()
 await prepare(person)
 endLoading()
 if(window.MFAccount.current()&&token()===session){render(member,balance,award,clockedIn);jumpToPlan()}
}
function endLoading(){
 $('.member-loading')?.remove()
 $('.plans-loading')?.remove()
}
start().catch(()=>{
 const slot=$('.member-loading')
 if(slot){
  slot.className='member-recovery'
  slot.removeAttribute('aria-hidden')
  slot.innerHTML='<div><h2>Membership guide</h2><p>You can still compare benefits and daily rewards while your card is unavailable.</p><a href="#compare-plans">Compare plans</a><a href="#holder-options">How NFT access works</a></div>'
 }
 endLoading()
 $('#status').innerHTML='Couldn’t load your card. <button>Try again</button>'
 $('#status button').onclick=()=>location.reload()
})
