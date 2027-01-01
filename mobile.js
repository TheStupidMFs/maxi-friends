(()=>{
 const {api,token,esc:e}=window.MF
 const $=s=>document.querySelector(s)
 const menu=$('.mf-menu'),panel=document.createElement('dialog')
 panel.className='mf-pane6';panel.setAttribute('aria-label','MAXI Friends account')
 document.body.append(panel)
 const link=(url,name,hint='')=>'<a class="v6link" href="'+e(url)+'"><span>'+e(name)+(hint?'<small>'+e(hint)+'</small>':'')+'</span><b aria-hidden="true"><i class="mi mi-next" aria-hidden="true"></i></b></a>'
 const btn=(id,name,cls='')=>'<button type="button" class="'+cls+'" id="'+id+'">'+e(name)+'</button>'
 let revision=0,account=token(),hub
 function draw(name,content){
  revision++
  if(menu.open)menu.close()
  panel.innerHTML='<header><img width="78" src="/assets/maxi-wordmark.svg" alt="MAXI"><button type="button" aria-label="Close" id="v6x">×</button></header><h2>'+e(name)+'</h2>'+content+'<output role="status"></output>'
  $('#v6x').onclick=()=>panel.close()
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
 }
 const note=t=>{const output=panel.querySelector('output');if(output){output.textContent=t;output.scrollIntoView({block:'nearest'})}}
 panel.addEventListener('click',ev=>{if(ev.target.closest('a'))panel.close()})
 async function action(b,run){
  const v=revision;b.disabled=true
  try{await run()}catch(err){if(v===revision)note(err.message)}finally{b.disabled=false}
 }
 function enter(result){
  if(!result.token||token())return
  window.MFAccount.start(result.token)
  sessionStorage.removeItem('maxi.guest.signin')
  const next=sessionStorage.getItem('maxi.auth.return')||'/'
  sessionStorage.removeItem('maxi.auth.return')
  // The 600ms account poll must not interrupt the sign-in return navigation.
  // Keep the normal session-change check if navigating away fails.
  returningUntil=performance.now()+3500
  location.replace(next.startsWith('/')&&new URL(next,location.origin).origin===location.origin?next:'/')
 }
 let pendingMail
 function email(edit=false){
  if(!edit&&pendingMail&&pendingMail.until>Date.now())return checkMail(pendingMail)
  draw('Sign in by email','<p>We’ll send a one-time code. Your first sign-in creates a private profile. If you already use a wallet, continue with it to keep your membership.</p><form><label>Email<input type="email" name="email" autocomplete="email" autocapitalize="none" spellcheck="false" required maxlength="254"></label><button>Send code</button></form>'+btn('v6back','Other sign-in options','soft'))
  $('#v6back').onclick=()=>signIn()
  const f=panel.querySelector('form')
  if(pendingMail)f.elements.email.value=pendingMail.address
  f.onsubmit=ev=>{
   ev.preventDefault()
   const address=f.elements.email.value.trim().toLowerCase()
   if(pendingMail?.address===address&&pendingMail.until>Date.now())return checkMail(pendingMail)
   sendCode(f.querySelector('button'),address)
  }
 }
 function sendCode(button,address){
  action(button,async()=>{
   const {ticket}=await api('/access/code',{email:address})
   if(!ticket)throw Error('Please try again.')
   pendingMail={address,ticket,until:Date.now()+600000}
   if(button.isConnected&&panel.open)checkMail(pendingMail)
  })
 }
 function checkMail(mail){
  draw('Check your email','<p>Enter the latest 8-digit code sent to <strong>'+e(mail.address)+'</strong>. It expires in 10 minutes.</p><form><label>Sign-in code<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{8}" required placeholder="8 digits"></label><button>Continue</button></form><p>Check spam if it hasn’t arrived. Never share your code.</p>'+btn('v6again','Send a new code','soft')+btn('changeMail','Change email','soft'))
  const again=$('#v6again'),f=panel.querySelector('form'),input=f.elements.code
  function countdown(){
   if(!again.isConnected||!panel.open)return
   const seconds=Math.ceil((mail.until-540000-Date.now())/1000)
   again.disabled=seconds>0
   again.textContent=seconds>0?'Resend in '+seconds+'s':'Send a new code'
   if(seconds>0)setTimeout(countdown,1000)
  }
  countdown()
  input.oninput=()=>{input.value=input.value.replace(/[^0-9]/g,'').slice(0,8)}
  again.onclick=()=>{if(!f.querySelector('button').disabled)sendCode(again,mail.address)}
  $('#changeMail').onclick=()=>email(true)
  f.onsubmit=event=>{
   event.preventDefault()
   if(again.disabled&&Date.now()>=mail.until-540000)return
   action(f.querySelector('button'),async()=>{
    const result=await api('/access/verify',{email:mail.address,ticket:mail.ticket,code:input.value})
    if(f.isConnected&&panel.open)enter(result)
   })
  }
 }
 let signingIn=false,returningUntil=0
 panel.addEventListener('close',()=>{
  if(signingIn&&!token()&&!sessionStorage.getItem('maxi.guest.signin'))sessionStorage.removeItem('maxi.auth.return')
  signingIn=false
 })
 function signIn(){
  signingIn=true
  if(!sessionStorage.getItem('maxi.auth.return'))sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
  draw('Sign in or join',`
   <p>New here? Create a free profile to post and follow people. No wallet required.</p>
   <div id="otherMethods" aria-live="polite"><small>Loading sign-in options…</small></div>`+
   btn('v6wallet','Continue with wallet','soft')+`
   <p class="hint">Already a member? Use your usual sign-in to keep your profile and benefits. Never share a seed phrase or sign-in code.</p>
   <p class="hint">By signing in you confirm you’re 18+ and agree to the <a href="/terms/">Terms</a>. See our <a href="/privacy/">Privacy Policy</a> or <a href="/support/">get help</a>.</p>`+
   btn('v6browse','Keep browsing','soft'))
  $('#v6wallet').onclick=()=>{sessionStorage.setItem('maxi.guest.signin','1');location.assign('/')}
  $('#v6browse').onclick=()=>{
   sessionStorage.removeItem('maxi.auth.return')
   panel.close()
   if(sessionStorage.getItem('maxi.guest.signin')){
    sessionStorage.removeItem('maxi.guest.signin')
    sessionStorage.removeItem('mf.pendingWatch')
    location.replace('/')
   }
  }
  const host=$('#otherMethods')
  api('/access/methods').then(d=>{
   if(!host.isConnected||!panel.open)return
   host.replaceChildren()
   if(d.email){host.innerHTML=btn('v6email','Continue with email');$('#v6email').onclick=()=>email()}
   if(d.client){
    const google=async()=>{
     const {ticket}=await api('/access/nonce',{})
     if(!host.isConnected)return
     window.google.accounts.id.initialize({client_id:d.client,nonce:ticket,callback:r=>{if(panel.open&&host.isConnected)action($('#v6wallet'),async()=>enter(await api('/access/google',{credential:r.credential,ticket})))}})
     window.google.accounts.id.renderButton(host.appendChild(document.createElement('div')),{type:'standard',size:'large',width:Math.min(340,host.clientWidth)})
    }
    if(window.google?.accounts)return google()
    const js=document.createElement('script');js.src='https://accounts.google.com/gsi/client';js.onerror=()=>{if(host.isConnected)note('Google could not load. Try email or your wallet.')};js.onload=()=>google().catch(()=>note('Reopen sign-in to retry Google.'));document.head.append(js)
   }
  }).catch(()=>{if(host.isConnected){host.querySelector('small')?.remove();note('Email or Google sign-in is temporarily unavailable. Please try again shortly.')}})
 }
 window.maxiSignIn=signIn
 const incoming=new URL(location.href).searchParams.get('invite')
 if(incoming&&/^[a-f0-9-]{36}$/.test(incoming)){
  sessionStorage.setItem('mf.invite',incoming)
  const clean=new URL(location.href);clean.searchParams.delete('invite');history.replaceState(history.state,'',clean)
 }
 // Keep the existing Daily Brief roles. Only the specific goal stays on this device.
 const coachGoals=[
  ['Create','Create content','Creator',[
   ['/studio/?today=1','Pick a story','Turn one thing you learned into a short post.'],
   ['/calendar#add','Block out a recording slot','Give yourself a deadline for the first take.'],
   ['/calendar#week','Plan a creator week','MAXI+ or NFT · Set aside time to record, post and follow up.']]],
  ['Brand','Grow my brand','Creator',[
   ['/profile','Make your profile pitch','Say who you help and show one example of your work.'],
   ['/studio/','Build a post','Share what changed for someone who worked with you.'],
   ['/district/#scan','Try Creator Radar','MAXI+ or NFT · Find a partner for a joint post.']]],
  ['Ideas','Launch a project','Builder',[
   ['/boiler/','Pitch one idea','Describe the problem and ask for specific feedback.'],
   ['/district/','Find a teammate','Look for someone with a skill you need.'],
   ['/calendar#add','Set a demo date','Give your first milestone a spot on the calendar.']]],
  ['Work','Find paid work','Professional',[
   ['/profile','Show your best work','Add your skills, availability and portfolio.'],
   ['/work?tab=offers&create=1','Create an offer','Name the result, timeline and price.'],
   ['/district/#jobs','Browse opportunities','Look for a project that fits your offer.']]],
  ['Watchlist','Follow markets','Market watcher',[
   ['/markets/?watchlist=1','Start a watchlist','Pick the markets you want in your daily brief.'],
   ['/markets/#community-watch','Check Community Watch','See which communities have recent activity.'],
   ['/calendar#add','Plan a review','Set a time to revisit what you noticed.']]],
  ['Network','Meet collaborators','Explore',[
   ['/district/','Introduce yourself','Set your availability and browse creators.'],
   ['/communities/','Find a team','Explore communities that share your interests.'],
   ['/district/#scan','Try Creator Radar','MAXI+ or NFT · Look for your next collaborator.']]]
 ]
 const goalKey=()=> 'mf.start.'+hub.me.code
 function coachDone(){
  panel.dataset.coachDone='1'
  document.dispatchEvent(new Event('maxi:coach-done'))
 }
 function welcome(skip=false){
  if(!hub||!account||token()!==account)return
  const key=goalKey()
  let draft,topic='All',chosen=false,topicChanged=false
  const title=()=>{
   const heading=panel.querySelector('h2')
   heading.tabIndex=-1
   heading.focus({preventScroll:true})
  }
  function confirmSkip(){
   draw('Are you sure?', '<p>You can skip MAXI Coach and keep using the site. Your current preferences will stay the same.</p><p>Come back anytime from Me, then Settings, then MAXI Coach.</p>'+btn('v6continue','Choose a goal')+btn('v6skipCoach','Yes, skip for now','soft'))
   $('#v6continue').onclick=choose
   $('#v6skipCoach').onclick=()=>{
    if(token()!==account)return
    try{if(!localStorage.getItem(key))localStorage.setItem(key,'Floor')}catch{}
    coachDone()
    panel.close()
   }
   title()
  }
  function choose(){
   draw('MAXI Coach',`<p>Pick a goal for three things to try today. Your focus also shapes your daily brief.</p>
    <form class="v6-coach">
     <fieldset><legend>What do you want to do?</legend>
      <div class="coach-goals">${coachGoals.map(([value,label])=>'<label><input type="radio" required name="goal" value="'+value+'"><span>'+label+'</span></label>').join('')}</div>
     </fieldset>
     <label>Ideas to highlight<select name="topic">${['All','Art','Crypto','Tech','Business','Media','Other'].map(x=>'<option>'+x+'</option>').join('')}</select></label>
     <button>Save and see my steps</button>
     `+btn('v6later','Skip for now','soft')+'</form>')
   const f=panel.querySelector('form')
   const current=()=>f.isConnected&&panel.open&&token()===account
   const goal=f.elements.goal
   goal.value=draft||''
   f.elements.topic.value=topic
   f.onchange=event=>{
    if(event.target.name==='goal'){chosen=true;draft=goal.value}
    if(event.target.name==='topic'){topicChanged=true;topic=f.elements.topic.value}
   }
   api('/ideas/focus').then(({focus})=>{
    if(!focus||!current())return
    if(!topicChanged)f.elements.topic.value=topic=focus.topic
    if(chosen)return
    const options=coachGoals.filter(g=>g[2]===focus.role)
    let saved
    try{saved=localStorage.getItem(key)}catch{}
    goal.value=draft=(options.find(g=>g[0]===saved)||options[0])?.[0]||''
   }).catch(()=>{})
   const save=f.querySelector('button'),later=$('#v6later')
   f.onsubmit=event=>{
    event.preventDefault()
    const plan=coachGoals.find(g=>g[0]===goal.value)
    if(!plan||!current()||save.disabled)return
    const [value,label,role,steps]=plan
    chosen=topicChanged=true
    draft=value
    topic=f.elements.topic.value
    later.disabled=true
    f.querySelector('fieldset').disabled=true
    f.elements.topic.disabled=true
    action(save,async()=>{
     try{await api('/ideas/focus',{role,topic})}
     finally{later.disabled=false;f.querySelector('fieldset').disabled=false;f.elements.topic.disabled=false}
     if(token()!==account)return
     try{localStorage.setItem(key,value)}catch{}
     coachDone()
     document.dispatchEvent(new Event('maxi:focus'))
     if(!current())return
     draw('MAXI Coach','<div class="coach-steps"><h3>'+e(label)+'</h3>'+steps.map(([path,name,hint],i)=>link(path,(i+1)+'. '+name,hint)).join('')+'</div>'+btn('v6done','Done')+btn('v6change','Change my goal','soft'))
     $('#v6done').onclick=()=>panel.close()
     $('#v6change').onclick=choose
     title()
    })
   }
   later.onclick=confirmSkip
   title()
  }
  if(skip===true)confirmSkip()
  else choose()
 }
 document.addEventListener('maxi:preferences',event=>{
  const open=()=>welcome(event.detail?.skip===true)
  if(hub)open()
  else if(account)getHub().then(()=>{if(hub&&!panel.open)open()}).catch(()=>location.assign('/profile'))
  else signIn()
 })
 // Email and Google accounts start with a generated six-digit member name.
 const placeholder=name=>/^Member [0-9]{6}$/.test(name)
 const setupKey=()=> 'mf.setup.v1.'+hub.me.code
 async function setupProfile(automatic=false){
  const version=revision
  const {profile:p}=await api('/auth/me')
  if(token()!==account||version!==revision)return
  if(automatic&&(panel.open||menu.open||p.displayName!=='Member '+p.employeeNumber))return
  const onboarding=automatic||(!hub.wallet&&placeholder(p.displayName))
  if(automatic)document.querySelector('.opening-shift[open]')?.close()
  draw(onboarding?'Set up your profile':'Edit profile',`
   <div style="color:#143fce;font-weight:750">${onboarding?'Step 1 of 2':'Your profile'}</div>
   <form>
    <label>Display name<input name="display" required maxlength="24" autocomplete="nickname" placeholder="What should we call you?"></label>
    <label>Username<input name="handle" ${onboarding||p.username?"required":""} pattern="@?[a-zA-Z0-9_]{3,20}" maxlength="21" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="@yourname"></label>
    <small>Use 3–20 letters, numbers or underscores.</small>
    <label><input type="checkbox" name="visible"> Make my profile public</label>
    <small>Keep this off for a private profile. This also controls your published résumé and spaces.</small>
    <button>${onboarding?'Save and continue':'Save changes'}</button>
   </form>`+btn('v6skip','Finish later','soft'))
  const form=panel.querySelector('form'),fields=form.elements
  fields.display.value=onboarding?'':p.displayName
  fields.handle.value=p.username||''
  fields.visible.checked=!!hub.me.visible
  const skip=()=>{sessionStorage.setItem(setupKey(),'later');panel.close()}
  $('#v6skip').onclick=$('#v6x').onclick=skip
  const step=revision
  panel.addEventListener('close',()=>{
   if(revision===step)sessionStorage.setItem(setupKey(),'later')
  },{once:true})
  form.onsubmit=event=>{
   event.preventDefault()
   const save=form.querySelector('button')
   if(save.disabled||account!==token())return
   const name=fields.display.value.trim(),username=fields.handle.value.trim().replace(/^@/,'').toLowerCase()
   if(!name||name==='Member '+p.employeeNumber)return note('Enter a display name.')
   const visible=fields.visible.checked
   action(save,async()=>{
    const current=()=>token()===account&&panel.open&&revision===step
    if(username!==(p.username||'')){
     const {headline,skills,availability,rateLabel,portfolioUrl,lookingFor}=p
     try{await api('/profile/discovery',{username,headline,skills,availability,rateLabel,portfolioUrl,lookingFor})}
     catch(err){if(/already taken/i.test(err.message))throw Error('That username is taken. Try another.');throw err}
     if(!current())return
     p.username=username
    }
    try{await api('/access/profile',{name,public:visible})}
    catch{throw Error('Retry to save your display name and privacy settings.')}
    if(!current())return
    hub.me.name=name;hub.me.visible=visible
    sessionStorage.removeItem(setupKey())
    if(!onboarding)return location.reload()
    draw('Welcome, @'+username,`
     <div style="color:#143fce;font-weight:750">Step 2 of 2 · You’re ready</div>
     <p>Your profile is ${visible?'public':'private'}. You can post on the Floor and follow people for free.</p>`+
     btn('v6coach','Choose a goal with MAXI Coach')+
     btn('v6free','Continue free','soft')+
     link('/profile','Add a photo and bio')+
     '<details class="start-plans"><summary>How do I earn MAXI Bucks?</summary><p>Upgrade to MAXI+ or verify a Stupid MF NFT to earn rewards when you clock in.</p>'+
     link('/membership/#plus','MAXI+ · $4.99/month','Or $49.99 yearly. Earn 50 MAXI Bucks per daily clock-in.')+
     link('/membership/#holder-options','Stupid MFs NFT','See holder benefits and how to sign in with your wallet.')+'</details>')
    let following=false
    const leaving=event=>{
     const a=event.target.closest('a')
     if(!a)return
     following=true
     if(a.pathname===location.pathname){location.hash=a.hash;location.reload()}
    }
    panel.addEventListener('click',leaving,true)
    panel.addEventListener('close',()=>{panel.removeEventListener('click',leaving,true);if(!following)location.reload()},{once:true})
    $('#v6free').onclick=()=>panel.close()
    $('#v6coach').onclick=()=>welcome()
   })
  }
 }
 async function getHub(initial=false){
  const result=await api('/access/hub')
  if(token()!==account)return
  hub=result
  if(hub.moderator&&menu?.querySelector('nav a[href="/wallet"]')&&menu.querySelector('nav a[href="/career"]')&&!menu.querySelector('nav a[href="/manager"]')){
   const entry=menu.querySelector('nav a[href="/wallet"]').cloneNode(true)
   entry.href='/manager'
   entry.lastChild.textContent='Manager Tools'
   entry.querySelector('path').setAttribute('d','M12 2l9 4v5q0 7-9 11Q3 18 3 11V6zM8 11l3 3 5-5')
   menu.querySelector('nav a[href="/career"]').after(entry)
  }
  if(localStorage.getItem(goalKey())==="Play")localStorage.setItem(goalKey(),"Markets")
  if(localStorage.getItem(goalKey()))coachDone()
  if(initial&&!hub.wallet&&placeholder(hub.me.name)&&!sessionStorage.getItem(setupKey())&&!panel.open&&!menu.open){
   await setupProfile(true)
  }
  if(panel.open&&sessionStorage.getItem('mf.invite')){
   panel.addEventListener('close',()=>getHub().catch(()=>{}),{once:true})
   return
  }
  const invite=sessionStorage.getItem('mf.invite')
  if(invite&&(invite===hub.me.code||!hub.eligible))sessionStorage.removeItem('mf.invite')
  if(invite&&invite!==hub.me.code&&hub.eligible&&!panel.open){
   draw('You have an invite','<p>Accept to count this introduction. The inviter sees a total only. There are no financial rewards.</p>'+btn('v6yes','Accept invite')+btn('v6no','Skip','soft'))
   $('#v6yes').onclick=ev=>action(ev.target,async()=>{hub=await api('/access/hub',{code:invite});sessionStorage.removeItem('mf.invite');welcome()})
   $('#v6no').onclick=()=>{sessionStorage.removeItem('mf.invite');welcome()}
  } // The Floor opens with clock-in. Preferences remain available from the sliders.
 }
 document.addEventListener('maxi:account',async()=>{
  if(!account||account!==token())return signIn()
  try{
   await getHub()
   if(account===token()&&hub&&!panel.open)profile()
  }catch(err){draw('Account unavailable','<p>'+e(err.message)+'</p>')}
 })
 function profile(){
  draw('My account','<div class="account-list">'+
   '<h3>Profile &amp; privacy</h3>'+btn('v6edit','Name, username & visibility','soft')+
   link('/profile','Photo, bio & showcase')+link('/wallet','Wallet & sign-in')+
   '<h3>Membership</h3>'+link('/membership/','My membership & billing')+link('/bucks/','MAXI Bucks marketplace')+link('/shift/#bank','MAXI Bucks history')+
   link('/desk/?view=invites','Share & earn','Refer a friend to MAXI+ for 1,000 MAXI Bucks')+
   '<h3>Preferences</h3>'+link('/alerts','Notifications')+btn('v6goal','MAXI Coach · My goals & daily brief','soft')+
   btn('v6copy','Community invite (no Bucks)','soft')+
   (hub.moderator?'<h3>Moderation</h3>'+btn('v6cases','Past reports','soft')+link('/boiler/?reports=1','Boiler Room reports')+link('/manager','Manager panel'):'')+
   '<div class="account-foot">'+link('/support/#safety','Safety & support')+btn('v6out','Sign out','danger')+'</div></div>')
  $('#v6edit').onclick=ev=>action(ev.target,()=>setupProfile())
  $('#v6goal').onclick=welcome
  $('#v6copy').onclick=async()=>{
   const url=location.origin+'/?invite='+hub.me.code
   try{if(navigator.share)await navigator.share({title:'Meet me on MAXI Friends',url})
   else{await navigator.clipboard.writeText(url);note('Invite copied.')}}catch(err){if(err.name!=='AbortError')note(url)}
  }
  $('#v6out').onclick=async ev=>{ev.target.disabled=true;try{await api('/access/signout',{})}catch{}window.MFAccount.leave()}
  if(hub.moderator)$('#v6cases').onclick=ev=>action(ev.target,async()=>review(await api('/access/cases')))
 }
 function review(d){
  draw('Past reports',link('/manager','View other moderation tools')+'<p>Review previously submitted reports.</p>'+d.items.map(r=>'<details><summary>'+e(r.name)+' · '+e(r.decision||'Open')+'</summary><p>'+e(r.room)+' · '+e(new Date(r.created).toLocaleString())+'</p><p>'+e(r.reason)+'</p><form data-case="'+r.id+'"><select aria-label="Decision"><option value="dismiss">Dismiss</option><option value="timeout">24-hour timeout</option><option value="restore">Restore</option></select><input required maxlength="300" placeholder="Reason for decision"><button>Record decision</button></form></details>').join('')+'<h3>Recent decisions</h3>'+d.audit.map(r=>'<p>#'+r.report+' · '+e(r.decision)+' by '+r.moderator+' · '+e(r.reason)+'</p>').join(''))
  for(const f of panel.querySelectorAll('form'))f.onsubmit=ev=>{ev.preventDefault();action(f.querySelector('button'),async()=>review(await api('/access/cases',{report:Number(f.dataset.case),decision:f.querySelector('select').value,reason:f.querySelector('input').value})))}
 }
 const identityLink=document.querySelector('header #identity[href="/profile"]')
 if(!account&&identityLink){
  identityLink.textContent='Sign in'
  identityLink.href='/'
  identityLink.onclick=event=>{event.preventDefault();signIn()}
 }
 const nav=menu.querySelector('nav')
 nav.insertAdjacentHTML('beforebegin','<div class="v6tools"><input type="search" placeholder="Find a page" aria-label="Find a page">'+btn('v6hub',account?'Settings':'Sign in')+'</div><div id="v6short"></div>')
 const search=menu.querySelector('input')
 const toolsCSS='/member-tools.css?v=member5'
 const sheet=document.querySelector('link[href="'+toolsCSS+'"]')||document.createElement('link')
 sheet.rel='stylesheet'
 if(!sheet.isConnected){
  sheet.href=toolsCSS
  document.head.append(sheet)
 }
 const links=new Map([...nav.querySelectorAll('a')].map(a=>[a.getAttribute('href'),a]))
 const shortcuts=[
  ['/desk/','Desk','Holdings & alerts','portfolio price assets dashboards creator stats'],
  ['/studio/record/','MAXI Studio','Record a podcast','podcast guest audio video recording clips drive'],
  ['/seasons/#markets','Analytics','Calls & wallets','convictions sentiment intelligence wallet feed briefing'],
  ['/seasons/#store','Profile store','Badges & styles','customize designs nameplate background prism'],
  ['/membership/','Membership','Plans & billing','cancel subscription upgrade apple pay manage benefits']
 ]
 const groups=[
  ['Discover','The Floor, markets and live streams',['/','/maximalist/','/markets/','/markets/#community-watch','/markets/?watchlist=1','/live/','/live/#clips','/seasons/#audio','/community/#calls','/seasons/','/coffee/']],
  ['Connect','People, communities and work',['/district/','/collection/','/quick-find','/district/?panel=handshakes','/community/','/community/#circles','/holder-chat','/teams','/boardroom/','/work','/seasons/#tasks','/district/#projects']],
  ['Create','Design a post, record or go live',['/studio/','/studio/record/','/creator-studio/','/creator-studio/drive/','/boiler/']],
  ['Manage','Membership, rewards and tools',['/membership/','/billing/','/desk/','/shift/','/shift/#membership','/shift/#bank','/wallet','/calendar','/career','/seasons/#store','/seasons/#markets','/community/#alerts','/community/#wrapped','/shift/#bot']]
 ]
 function extra(path,title,icon){
  if(links.has(path))return
  const a=links.get(icon).cloneNode(true)
  a.href=path
  a.replaceChildren(a.querySelector('svg'),title)
  links.set(path,a)
 }
 extra('/seasons/#markets','Analytics','/markets/')
 extra('/seasons/#store','Profile store','/profile')
 extra('/markets/#community-watch','Community Watch','/markets/')
 extra('/collection/','The 2,222','/profile')
 extra('/shift/#membership','Brand Slots','/district/')
 extra('/shift/#bank','MAXI Bucks history','/wallet')
 extra('/desk/?view=invites','Share & earn','/profile')
 const quick=document.createElement('div')
 quick.className='mt-quick'
 nav.prepend(quick)
 for(const path of ['/profile','/inbox','/alerts','/desk/?view=invites'])quick.append(links.get(path))
 const tools=[
  ...shortcuts,
  ['/desk/?view=invites','Share & earn','Refer a friend to MAXI+','referral referrals code invite friends link rewards 1000 1,000 MAXI Bucks share and earn'],
  ['/maximalist/','Maximalist','Daily quiz & team high scores','arcade game play trivia leaderboard rankings challenge players teams highscores'],
  ['/studio/','Brand tools','Design a post','creator studio media kit brand graphics create content'],
  ['/creator-studio/','Go live','Set up OBS','creator studio stream key broadcast streaming simulcast'],
  ['/markets/#community-watch','Community Watch','Solana whale alerts','token swaps liquidity whale tracker nominate solana'],
  ['/collection/','The 2,222','Holder directory','stupid mfs collection nft brands gallery 2222'],
  ['/shift/#membership','Brand Slots','Manage a brand','business listing nft publish launch brand slots'],
  ['/shift/','MAXI HQ','Rewards & progress','bucks time clock business licenses team dashboard']
 ]
 for(const [path,label,hint,keywords] of tools){
  const a=links.get(path)
  if(!a)continue
  a.dataset.keywords=keywords
  a.insertAdjacentHTML('beforeend','<small>'+hint+'</small>')
 }
 for(const [name,hint,paths] of groups){
  const group=document.createElement('details')
  group.innerHTML='<summary><span>'+e(name)+'<small>'+e(hint)+'</small></span></summary>'
  group.firstChild.prepend(links.get(paths[0]).querySelector('svg').cloneNode(true))
  for(const path of paths)if(links.has(path))group.append(links.get(path))
  nav.append(group)
 }
 const footer=document.createElement('div')
 footer.className='mt-help'
 for(const path of ['/support/','/terms/','/privacy/','https://x.com/maxifriendscom'])footer.append(links.get(path))
 nav.append(footer)
 menu.classList.add('mf-grouped')
 const result=$('#v6short')
 result.setAttribute('role','status')
 search.placeholder='Find a tool or page'
 const accountResult=document.createElement('button')
 accountResult.type='button'
 accountResult.id='account-match'
 accountResult.hidden=true
 accountResult.onclick=()=>$('#v6hub').click()
 result.after(accountResult)
 const terms={'/':'home feed timeline posts','/live/':'watch streams live video','/live/#clips':'recording highlights','/creator-studio/drive/':'save google drive livestream recording automatic upload obs','/district/#projects':'my projects pitches collaborations','/boardroom/':'boardroom directory','/boiler/':'ideas feedback pitch','/quick-find':'quick find','/seasons/#store':'customize badges styles','/seasons/#markets':'wallet calls sentiment','/shift/#bank':'balance transaction clock in rewards','/inbox':'chat inbox direct messages dm','/studio/':'maxi studio personal branding graphics creator media kit design weekly planner drafts','/alerts':'notifications messages mentions settings','/wallet':'wallet access nft holder sign in','/profile':'account bio profile edit banner picture photo showcase','/membership/':'maxi+ subscription billing payment cancel upgrade renew manage plan payments','/district/':'network people talent jobs hiring','/markets/':'charts tokens prices crypto'}
 for(const [path,words] of Object.entries(terms)){
  const link=links.get(path)
  if(link)link.dataset.keywords=[link.dataset.keywords,words].join(' ')
 }
 nav.addEventListener('toggle',event=>{
  const group=event.target
  if(group.tagName!=='DETAILS'||!group.open||search.value.trim()||!menu.open)return
  for(const other of nav.querySelectorAll('details[open]'))if(other!==group)other.open=false
  group.querySelector('summary').scrollIntoView({block:'nearest'})
 },true)
 // Me hides the grouped navigation until search starts. Keep the community
 // shortcuts outside that nav, but include them in filtering and Enter.
 const searchItems=()=>[...menu.querySelectorAll('nav :is(a,button),.gs-menu button')]
 search.oninput=()=>{
  const term=search.value.trim().toLowerCase()
  let found=0
  for(const a of searchItems()){
   const words=[a.textContent,a.dataset.keywords,a.closest('details')?.querySelector('summary span')?.firstChild.textContent].join(' ').toLowerCase()
   a.hidden=!term.split(/\s+/).every(w=>words.includes(w))
   if(!a.hidden)found++
  }
  for(const g of menu.querySelectorAll('nav > div,nav details,.gs-menu')){
   g.hidden=!g.querySelector('a:not([hidden]),button:not([hidden])')
   if(g.tagName==='DETAILS'){
    if(term){g.dataset.wasOpen??=String(g.open);g.open=!g.hidden}
    else if(g.dataset.wasOpen){g.open=g.dataset.wasOpen==='true';delete g.dataset.wasOpen}
   }
  }
  const settings=account&&term&&term.split(/\s+/).every(word=>'account settings privacy public private visibility change username name edit handle logout log out sign signout preferences personalize maxi coach goals brief'.split(' ').some(key=>key.startsWith(word)))
  accountResult.hidden=!settings
  accountResult.textContent=/out/.test(term)?'Account settings · Sign out':'Account settings'
  result.textContent=found||settings?'':'No matches. Try “podcast”, “live” or “billing”.'
  menu.classList.toggle('has-search',!!term)
  menu.scrollTop=0
 }
 menu.addEventListener('close',()=>{for(const g of nav.querySelectorAll('details')){delete g.dataset.wasOpen;g.open=false}})
 search.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&search.value){event.preventDefault();search.value='';search.dispatchEvent(new Event('input'));return}
  if(event.key!=='Enter'||!search.value.trim()||event.isComposing)return
  const matches=searchItems().filter(item=>!item.hidden)
  if(!accountResult.hidden){if(!matches.length){event.preventDefault();accountResult.click()}return}
  if(matches.length===1){event.preventDefault();matches[0].click()}
 })
 const host=$('main:is(#desk,#membership,#cm)')
 if(host&&/^\/(desk|membership|seasons)\/?$/.test(location.pathname)){
  // Membership and Desk ship working shortcuts in the initial markup.
  // Reuse the same elements so loading the menu preserves keyboard focus.
  let rail=host.querySelector(':scope > nav.mt-rail')
  if(!rail){
   rail=document.createElement('nav')
   rail.className='mt-rail'
   rail.setAttribute('aria-label','MAXI+ shortcuts')
   for(const [path,label] of shortcuts){
    const a=document.createElement('a')
    a.href=path
    a.append(links.get(path).querySelector('svg').cloneNode(true),label)
    rail.append(a)
   }
   host.prepend(rail)
  }
  function mark(){
   const current=[...rail.children].find(a=>a.pathname.replace(/\/$/,'')===location.pathname.replace(/\/$/,'')&&(!a.hash||a.hash===location.hash.split('?')[0]))
   rail.hidden=!current
   for(const a of rail.children)a.setAttribute('aria-current',a===current?'page':'false')
   const sections=host.querySelector('#sections')
   if(sections){
    if(!sections.parentElement.matches('.mt-sections')){
     const fold=document.createElement('details')
     fold.className='mt-sections'
     fold.innerHTML='<summary>All Seasons tools</summary>'
     sections.before(fold)
     fold.append(sections)
    }
    sections.parentElement.open=!current
   }
  }
  mark()
  window.addEventListener('hashchange',mark)
 }
 $('#v6hub').onclick=async ev=>{
  if(!token())return signIn()
  const b=ev.target;b.disabled=true
  try{hub=await api('/access/hub');if(menu.open)profile()}
  catch(err){
   if(!menu.open)return
   draw('Account unavailable','<p>'+e(err.message)+'</p>'+btn('v6exit','Sign out on this device','danger'))
   $('#v6exit').onclick=()=>window.MFAccount.leave()
  }finally{b.disabled=false}
 }
 menu.addEventListener('close',()=>{search.value='';search.oninput()})
 function active(){
  const path=location.pathname.replace(/\/$/,'')||'/'
  let found=false
  for(const a of document.querySelectorAll('.mf-bottom a')){
   const dest=a.pathname.replace(/\/$/,'')||'/'
   const on=dest==='/'&&path==='/boiler'||dest==='/district'&&(['/work','/teams','/quick-find','/boardroom','/communities','/groups','/studio/record'].includes(path)||path.startsWith('/c/'))||dest==='/live'&&path==='/creator-studio'||dest===path||(dest!=='/'&&path.startsWith(dest+'/'))
   found||=on;a.classList.toggle('selected',on)
   if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
  }
  const more=$('.mf-bottom button')
  more?.classList.toggle('selected',!found)
  if(more){if(found)more.removeAttribute('aria-current');else more.setAttribute('aria-current','page')}
 }
 let lastPending=0,pendingTotal=0
 async function refresh(){
  if(document.hidden||!account||token()!==account)return
  const r=await Promise.allSettled([api('/notifications'),Date.now()-lastPending>120000?api('/district/pending'):null])
  if(token()!==account)return
  if(r[1].value){lastPending=Date.now();pendingTotal=r[1].value.total||0}
  if(!r[0].value)return
  window.dispatchEvent(new CustomEvent('mf:alert-snapshot',{detail:r[0].value}))
  const unread=r[0].value?.items?.filter(i=>!i.readAt&&!i.read).length||0,requests=pendingTotal
  for(const [sel,n] of [['.mf-bottom button',unread+requests],['.mf-menu a[href="/manager"]',r[0].value.supportUnread],['.mf-menu a[href="/alerts"]',unread],['.mf-menu a[href="/district/#projects"]',requests]]){
   const el=$(sel)
   if(!el)continue
   if(n)el.dataset.count=n>99?'99+':String(n)
   else delete el.dataset.count
  }
 }
 const adjust=()=>document.body.classList.toggle('v6typing',!!window.visualViewport&&visualViewport.height<innerHeight*.76&&document.activeElement?.matches('textarea,input,[contenteditable]'))
 // Some keyboards shrink the layout, others only the visual viewport.
 // Give the browser time to pan first. Do not move the page on keystrokes.
 const visibleHeight=()=>window.visualViewport?.height??innerHeight
 let lastHeight=visibleHeight(),revealTimer
 const resizeComposer=()=>{
  adjust()
  const field=document.activeElement,height=visibleHeight(),previousHeight=lastHeight
  lastHeight=height
  if(height>=previousHeight||!field?.matches('.floor-composer textarea'))return
  const previousBottom=(window.visualViewport?.offsetTop??0)+previousHeight
  if(field.getBoundingClientRect().top>=previousBottom)return
  clearTimeout(revealTimer)
  revealTimer=setTimeout(()=>{
   const view=window.visualViewport
   if(document.activeElement!==field||(view&&view.scale!==1)||document.querySelector('dialog[open]'))return
   const bottom=(view?.offsetTop??0)+visibleHeight()
   const dock=$('.tf-dock')?.getBoundingClientRect()
   const edge=dock?.height?Math.min(bottom,dock.top):bottom
   const rect=field.getBoundingClientRect()
   if(rect.bottom<=edge)return
   window.scrollBy({top:Math.ceil(rect.bottom-edge+12),behavior:'instant'})
  },100)
 }
 window.visualViewport?.addEventListener('resize',resizeComposer)
 window.addEventListener('resize',resizeComposer)
 window.addEventListener('mf:alerts-read',refresh)
 if(account){getHub(true).catch(()=>{}).finally(refresh);setInterval(refresh,15000);document.addEventListener('visibilitychange',refresh)}
 else if(location.pathname==='/'&&sessionStorage.getItem('mf.chooseLogin')){
  sessionStorage.removeItem('mf.chooseLogin')
  if(sessionStorage.getItem('maxi.guest.signin')&&sessionStorage.getItem('maxi.auth.return'))signIn()
 }else if(incoming&&!sessionStorage.getItem('maxi.guest.signin'))signIn()
 let last=''
 setInterval(()=>{
  if(document.hidden)return
  if(token()!==account){if(performance.now()>=returningUntil)location.reload();return}
  if(last!==location.pathname&&$('.mf-bottom')){last=location.pathname;active()}
 },600)
 active()
})()
