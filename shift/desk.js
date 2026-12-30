import {cosmetics} from '../seasons/rules.js'
import {idCard,store,dashboard,fill,clearHQ,botPanel,setupBot} from './hq.js?v=bucks1'
const {token,api,login,esc:e}=window.MF
const $=id=>document.getElementById(id)
const root=$('body'),pt='America/Los_Angeles'
let state,version=0,toastTimer,account=token(),busy=false
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:pt}).format(new Date())
const now=()=>new Date().toLocaleTimeString('en-US',{timeZone:pt,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
const date=(d,options={month:'short',day:'numeric'})=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:pt,...options})
const safe=u=>{try{const x=new URL(u);return x.protocol==='https:'?e(x.href):''}catch{return ''}}
const tag=(text)=>'<small>'+e(text)+'</small>'
const block=(title,html,kicker='')=>'<section class="pane">'+(kicker?tag(kicker):'')+'<h2>'+e(title)+'</h2>'+html+'</section>'
const columns=(a,b)=>'<div class="grid"><div class="stack">'+a+'</div><div class="stack">'+b+'</div></div>'
const row=(url,name,meta='',end='')=>'<a class="row" href="'+url+'"><div><strong>'+e(name)+'</strong><small>'+e(meta)+'</small></div><em>'+end+'</em></a>'
const btn=(url,text)=>'<a class="btn" href="'+url+'">'+e(text)+'</a>'
const fine=text=>'<p class="fine">'+e(text)+'</p>'
const msg=text=>{clearTimeout(toastTimer);$('error').textContent=text;$('error').hidden=false;toastTimer=setTimeout(()=>$('error').hidden=true,4600)}
const amount=v=>v!=null&&Number.isFinite(Number(v))?Number(v).toLocaleString('en-US')+' MAXI Bucks':'Balance unavailable'
const empty=text=>'<p>'+e(text)+'</p>'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function ensureAccount(){if(token()!==account){clearHQ();root.replaceChildren();location.reload();throw Error('Your session changed.')}}
async function request(path,body){
 ensureAccount()
 const data=await api('/shift/'+path,body)
 ensureAccount()
 return data
}
function sound(){
 try{
  const ctx=new AudioContext()
  for(const [delay,hz] of [[0,165],[.09,88],[.17,800]]){
   const o=ctx.createOscillator(),g=ctx.createGain(),start=ctx.currentTime+delay
   o.type=delay<.15?'triangle':'sine';o.frequency.value=hz
   g.gain.setValueAtTime(.08,start);g.gain.exponentialRampToValueAtTime(.0001,start+.12)
   o.connect(g);g.connect(ctx.destination);o.start(start);o.stop(start+.14)
  }
  setTimeout(()=>ctx.close(),600)
 }catch{}
}
const stats=()=>'<div class="stats"><div><b>'+state.total+'</b>'+tag('Shifts')+'</div><div><b>'+state.streak+'</b>'+tag('Day streak')+'</div><div><b>'+state.balance+'</b>'+tag('MAXI Bucks')+'</div></div>'
function recorder(){
 const name=state?.person.name||'Future member'
 return '<section class="machine"><div class="rail">'+tag('MF / 01 • Time recorder')+'<span class="mono"><i class="led"></i>Online</span></div><div id="time">'+now()+' <small>PT</small></div><div class="feed"><div class="ticket"><div class="rail"><img src="/assets/maxi-wordmark.svg" alt="Maxi Friends"><div class="bars"></div></div><h2>'+e(name)+'</h2><div class="mono">Employee '+e(state?.person.number||'—')+'</div><div class="rule rail">'+tag(date(state?.today||day(),{weekday:'short',month:'short',day:'numeric'}))+'<b class="mono">AM / PM</b></div></div></div><div class="slot"></div><button class="btn" id="punch">'+(account?'Clock in':'Sign in to clock in')+'</button>'+fine('One punch per Pacific day · Briefing included')+'</section>'
}
function locked(){
 root.innerHTML=columns(recorder(),'<section class="hq-start"><small>YOUR DAILY SHIFT</small><h2>'+(state?'Pick up where you left off.':'Your day starts here.')+'</h2><p>Clock in for your market briefing, skill matches and three daily missions.</p>'+(state?stats():'')+'<div class="inline"><button class="btn" data-gs="handshakes">Handshakes</button>'+btn('/live/','Live')+btn('/district/','Network')+'</div></section>'+block('Daily rewards',empty('Free clock-ins keep your streak going. Upgrade to start earning MAXI Bucks. Check My Membership for your current rate. Verified holders earn 50 with 1–2 NFTs, 65 with 3–4, 80 with 5–9 and 100 with 10 or more.')+fine('Virtual rewards only. No cash value, withdrawals or promised token conversion.')))
 root.insertAdjacentHTML('afterbegin',botPanel(false))
 setupBot(false)
 $('punch').onclick=punch
}
async function punch(){
 if(!account)return login()
 if(busy)return
 busy=true
 const button=$('punch')
 button.disabled=true;button.textContent='Recording…'
 button.closest('.machine').classList.add('punching')
 if(localStorage.getItem('mf.clockSound')==='yes')sound()
 try{
  await Promise.all([api('/clock-in',{}),sleep(matchMedia('(prefers-reduced-motion: reduce)').matches?0:1000)])
  state=await request('claim',{})
  if(!state.active)throw Error('Refresh to check today’s shift.')
  document.dispatchEvent(new CustomEvent('maxi:moment',{detail:{kind:'Opening bell',text:state.streak+'-day streak · '+(state.award?'+'+state.award+' MAXI Bucks':'Upgrade to start earning MAXI Bucks'),quiet:true}}))
  if(location.hash&&location.hash!=='#today')location.hash='today'
  else await load(state)
 }catch(err){
  msg(err.message)
  if(button.isConnected){button.disabled=false;button.textContent='Check shift & retry';button.closest('.machine').classList.remove('punching')}
 }finally{busy=false}
}
function pass(title){
 return '<div class="pass '+e(state.desk.theme)+'"><div class="rail">'+tag(title)+'<b>MAXI</b></div><h2>'+e(state.person.name)+'</h2><div class="rail">'+tag('Employee '+(state.person.number||'—'))+tag('Private card')+'</div></div>'
}
function bank(desk){
 const first=state.today.slice(0,7)+'-01',d=new Date(first+'T12:00:00Z'),length=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()
 let calendar='<div class="days">'+'SMTWTFS'.split('').map(tag).join('')+'<i></i>'.repeat(d.getUTCDay())
 for(let i=1;i<=length;i++){
  const key=first.slice(0,-2)+String(i).padStart(2,'0')
  calendar+='<span '+(state.dates.includes(key)?'aria-label="'+i+' worked"':'')+' class="'+(state.dates.includes(key)?'worked ':'')+(key===state.today?'today':'')+'">'+i+'</span>'
 }
 calendar+='</div>'
 const ranks=[[7,'Regular'],[30,'Mainstay'],[90,'Veteran'],[180,'All-star'],[365,'One-year club']]
 const next=ranks.find(([n])=>n>state.total)
 const receipt=entry=>{
  const [kind,item]=entry.split('/')
  if(kind==='gift')return item==='in'?'Gift received':'Gift sent'
  if(kind==='spotlight')return 'Promoted placement · 24 hours'
  if(kind==='back')return 'Community challenge contribution'
  if(kind==='purchase')return 'Marketplace purchase'
  if(kind==='sale')return 'Creator sale'
  if(kind==='job-hold')return 'Job #'+item+' · Bucks reserved'
  if(kind==='job-payout')return 'Job #'+item+' · Work approved'
  if(kind==='refund'&&item==='job')return 'Job #'+entry.split('/')[2]+' · Bucks returned'
  if(kind==='activity')return 'Activity · '+entry.split('/').slice(2).join(' ').replaceAll('_',' ')
  if(kind==='closet')return cosmetics.find(c=>c.key===item)?.title||'Profile design'
  if(kind==='item')return desk.catalogue.find(c=>c.key===item)?.name||'Store item'
  return ({referral:'Member referral',punch:'Morning Shift',style:item+' card',award:'Bounty won',reserve:'Bounty reserved',refund:'Bounty refunded'})[kind]||'MAXI Bucks'
 }
 const history=state.ledger.map(r=>'<div class="row"><div><strong>'+e(receipt(r.entry))+'</strong>'+tag(date(r.day,{month:'short',day:'numeric',year:'numeric'}))+'</div><em class="'+(r.amount>0?'pos':'')+'">'+(r.amount>0?'+':'')+amount(r.amount)+'</em></div>').join('')
 const styles=Object.entries({ink:0,cobalt:25,rose:75,jade:125}).map(([k,v])=>'<div class="row"><strong>'+k[0].toUpperCase()+k.slice(1)+'</strong>'+(state.desk.theme===k?'Selected':'<button class="btn light" data-style="'+k+'">'+(state.styles.includes(k)?'Use':'Unlock · '+amount(v))+'</button>')+'</div>').join('')
 root.innerHTML=columns(block(date(first,{month:'long',year:'numeric'}),calendar+stats()+fine(next?(next[0]-state.total)+' more shifts to '+next[1]+'. Your total survives a missed day.':'All milestones reached.')+'<div class="inline">'+ranks.filter(([n])=>state.total>=n).map(([,t])=>'<b class="pill">'+t+'</b>').join('')+'</div>','Timecard · Pacific time')+block('Activity',history||empty('Your clock-in credits will appear here.'),'Most recent 30 entries'),idCard(desk,state)+block('My collection',btn('/bucks/','MAXI Bucks marketplace')+btn('#store','My rewards')+btn('/seasons/#career','Shareable MAXI ID')+fine('Your private number and balance stay here. Share career highlights from your profile.'))+block('Card finishes',styles+fine('One-time unlocks. MB are virtual MAXI Bucks with no cash value or promised conversion.')+'<label><input id="sound" type="checkbox" '+(localStorage.getItem('mf.clockSound')==='yes'?'checked':'')+'>Play sounds for clock-ins and milestones</label>','Personalize'))
 $('sound').onchange=ev=>localStorage.setItem('mf.clockSound',ev.target.checked?'yes':'no')
}
const field=(data,k,label,max=100,area=false,required=false)=>'<label>'+e(label)+(area?'<textarea':'<input')+' name="'+k+'" maxlength="'+max+'" '+(required?'required ':'')+(area?'>'+e(data[k])+'</textarea>':' value="'+e(data[k])+'"'+(k==='url'?' type="url" placeholder="https://"':'')+'>')+'</label>'
const select=(data,k,label,options)=>'<label>'+label+'<select name="'+k+'">'+options.map(o=>'<option '+(data[k]===o?'selected':'')+'>'+e(o)+'</option>').join('')+'</select></label>'
const publish=d=>'<label><input type="checkbox" name="published" '+(d.published?'checked':'')+'>Show on my public profile</label><p class="fine">Private until enabled. Your main profile must also be public.</p><button class="btn">Save changes</button>'
async function resume(v){
 const {resume:d,requests}=await request('resume')
 if(v!==version)return
 const fields=select(d,'preset','Layout',['Professional','Creator','Social'])+field(d,'specialty','What are you a MAXI of?')+field(d,'open','Open to',110)+field(d,'experience','Experience',600,true)+field(d,'project','Featured project',140)+field(d,'url','Portfolio',400)+field(d,'goal','What’s next?',180)
 const refs=requests.map(r=>'<article><h3>'+e(r.project)+'</h3><p>'+e(r.body)+'</p>'+row('/people/'+r.author,r.name,r.skill)+'<div class="inline">'+(r.accepted?'<b class="pill">Confirmed</b>':'<button class="btn" data-accept="'+r.author+'">Confirm & publish</button>')+'<button class="btn light" data-remove="'+r.author+'">Remove</button></div></article>').join('<hr>')
 root.innerHTML=columns(block('Make your introduction.','<form data-save="resume">'+fields+publish(d)+'</form>','Résumé · Choose what to share'),block('Collaborations',fine('A member can credit a project and endorse a skill. Confirming displays their reference on your public profile, separately from your résumé.')+(refs||empty('No references yet.')),'Your approval required')+block('Profile tools',row('/profile','View your profile','Edit your photo, skills and availability')+row('/quick-find','Quick Find','Find a collaborator')))
}
function logoField(s){
 return '<label>Brand logo<input type="file" accept="image/png,image/jpeg,image/webp" data-image></label><input type="hidden" name="logo" value="'+e(s.logo)+'"><img width="96" alt="Logo preview" '+(s.logo?'src="'+e(s.logo)+'"':'hidden')+'>'+(s.logo?'<label><input type="checkbox" name="clearLogo">Remove logo</label>':'')
}
async function resizeLogo(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5000000)throw Error('Choose a PNG, JPEG or WebP under 5 MB.')
 const img=await createImageBitmap(file)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=144
 const ctx=canvas.getContext('2d'),scale=144/Math.max(img.width,img.height)
 ctx.fillStyle='white';ctx.fillRect(0,0,144,144)
 ctx.drawImage(img,(144-img.width*scale)/2,(144-img.height*scale)/2,img.width*scale,img.height*scale)
 img.close()
 return canvas.toDataURL('image/jpeg',0.78)
}
async function membership(v){
 root.innerHTML=columns(pass('Maxi Friends'),block('Verifying membership…',fine('Checking the connected account for eligible Stupid MFs.')))
 const d=await request('member')
 if(v!==version)return
 membershipEditor(d)
}
function membershipEditor(d){
 const number=d.licenses.length
 const stores=d.licenses.map((l,i)=>{
  const s=l.store||{}
  const listed=s.published&&state.person.visible
  const gallery=!!(s.gallery&&listed)
  return `<details class="brand-slot" ${!i?'open':''}>
   <summary>${e(l.name)} · ${e(s.name||'Set up brand')} <small>${listed?'Published':'Private'}</small></summary>
   ${gallery?btn('/collection/?brand='+s.gallery,'Open public card'):''}
   <form data-save="business">
    <input type="hidden" name="key" value="${e(l.key)}">
    ${field(s,'name','Brand name',60,false,true)}
    ${select(s,'category','Category',['Creative studio','Retail','Office','Nightclub','Gallery','Podcast','Community','Services','Media','Other'])}
    ${field(s,'description','What do you offer?',240,true,true)}
    ${logoField(s)}
    ${select(s,'theme','Brand color',['ink','cobalt','rose','jade'])}
    ${field(s,'url','Website or services link',400)}
    ${select(s,'cta','Link label',['Visit website','View services','Shop','Watch','Listen'])}
    <div class="slot-visibility">
     <label><input type="checkbox" name="published" ${s.published?'checked':''}> Publish my brand in Network and on my public profile</label>
     ${!state.person.visible?'<p>Your profile is private. Published listings will appear when you <a href="/profile">make your profile public</a>.</p>':''}
     <label><input type="checkbox" name="gallery" ${s.gallery?'checked':''} ${s.published?'':'disabled'}> Feature this brand in The 2,222</label>
     <p class="fine">This also links your public name and brand to ${e(l.name)} and its artwork. People may be able to identify your wallet from this NFT. Uncheck and save to remove the card.</p>
     <div data-highlight ${s.gallery?'':'hidden'}>${field(s,'highlight','Public highlight · optional',120)}</div>
    </div>
    <button class="btn">Save brand</button>
   </form></details>`
 }).join('')
 const summary=block(number+' Brand Slot'+(number===1?'':'s'),empty('Each verified Stupid MF gives you a space to feature a brand, project or show. It stays visible while you hold the NFT.')+
  '<div class="inline">'+btn('/collection/','Explore The 2,222')+btn('/district/#discover?type=Brands','Network brands')+'</div>'+
  fine('A Brand Slot is separate from official token community management. Sales take place on your own site.'),'Holder benefits')
 const watch=block('Community Watch',empty('Track Solana tokens with the community. Holders can nominate a token by mint address.')+btn('/markets/#community-watch','Open Community Watch'))
 root.innerHTML=columns(summary+block('Your brands',stores||empty('No verified Stupid MFs on this account. You can still showcase your work on your profile.')+btn('/profile','Open profile')),
  pass(number?'Stupid MFs · Founding collection':d.plus?.active?'MAXI+ · Subscriber':'Maxi Friends · Member')+
  block('Your membership',fine('Your daily rate is '+(d.dailyBucks??(number?50:0))+' MAXI Bucks.')+btn('#bank','Customize my card')+btn('/membership/','My membership'))+watch)
}
function progress(){
 const track=$('mission-track')
 if(!track)return
 const n=root.querySelectorAll('[data-task]:checked').length
 track.querySelector('progress').value=n
 track.querySelector('b').textContent=n+' of 3 complete'
}
async function briefing(v){
 const [data,hq]=await Promise.all([request('brief'),request('hq')])
 if(v!==version)return
 const task=(k,t)=>'<label class="todo"><input data-task="'+k+'" type="checkbox" '+(data.tasks.includes(k)?'checked':'')+'>'+e(t)+'</label>'
 const focus=task('learn','Review the market board')+task('work',data.goal||'Review one opportunity')+task('connect','Follow up with a collaborator')+'<form data-save="note">'+field(state.desk,'note','Private desk note',320,true)+'<button class="btn light">Save note</button></form>'
 const jobs=data.jobs.map(j=>row('/work/'+j.id,j.title,[j.project,j.category,...j.match].filter(Boolean).join(' · '))).join('')
 const people=data.people.map(p=>'<div class="hq-contact">'+row('/people/'+p.id,p.name,[p.specialty||p.headline,p.open,...p.match].filter(Boolean).join(' · '))+'<button data-shake="'+Number(p.id)+'"></button></div>').join('')
 const events=data.events.map(r=>row('/calendar',r.title,[date(r.day),r.time,r.zone].join(' '))).join('')
 root.innerHTML=dashboard(hq,state,focus,jobs||empty('No openings right now.'),people||empty('Check Quick Find for more people.'),events)
 progress();fill(data,state,request)
 const dest=location.hash.slice(1)
 if(['career','deskMoney','money','progressHQ','macro','networkHQ'].includes(dest))$(dest)?.scrollIntoView()
}
async function load(current){
 clearHQ()
 const v=++version,key=location.hash.slice(1)||'today'
 document.querySelectorAll('.sections a').forEach(a=>a.classList.toggle('on',a.hash==='#'+(key==='bot'?'today':key)))
 $('date').textContent=date(day(),{weekday:'short',month:'short',day:'numeric',year:'numeric'})+' · PT'
 window.scrollTo(0,0)
 try{
  if(!account){
   $('identity').textContent='Sign in'
   $('identity').onclick=ev=>{ev.preventDefault();login()}
   const privateTabs={store:'Store',bank:'MAXI ID',resume:'Résumé',membership:'Brand Slots'}
   if(Object.hasOwn(privateTabs,key)){
    root.innerHTML=block(privateTabs[key],empty('Sign in to open this part of your HQ.')+'<button class="btn" id="desk-login">Sign in</button> '+btn('#today','Back to Today'))
    $('desk-login').onclick=login
   }else locked()
   return
  }
  root.textContent='Opening your desk…'
  const data=current||await request('state')
  if(v!==version)return
  state=data
  if(!data.person.liveManager)$('liveHQTab')?.remove()
  if(data.person.liveManager&&!$('liveHQTab'))document.querySelector('.sections').insertAdjacentHTML('afterbegin','<a id="liveHQTab" href="#live" class="'+(key==='live'?'on':'')+'">Live controls</a>')
  if(key==='live'&&data.person.liveManager){
   const {openLive}=await import('./live-hq.js?v=shield1')
   if(v===version)openLive(root,()=>v===version&&token()===account)
   return
  }
  $('cash').hidden=false;$('cash').textContent=amount(state.balance)+''
  if(state.active&&!state.award){const claimed=await request('claim',{});if(v!==version)return;state=claimed;$('cash').textContent=amount(state.balance)+''}
  if(key==='missions'){root.replaceChildren();window.dispatchEvent(new Event('mf-bank'));return}
  if(key==='bank'||key==='store'){
   const d=await request('hq')
   if(v!==version)return
   if(key==='bank')return bank(d)
   root.innerHTML=store(d,state);return
  }
  if(key==='resume')return await resume(v)
  if(key==='membership')return await membership(v)
  if(!state.active)return locked()

  await briefing(v)
 }catch(err){
  if(v===version)root.innerHTML=block('MAXI HQ unavailable',empty(window.MF.viewError(err))+'<button class="btn" id="retry">Try again</button> '+btn('/','Back to Floor'))
 }
}
root.onclick=async ev=>{
 const b=ev.target.closest('button')
 if(!b||b.id==='punch'||b.closest('#bot')||b.matches('[data-gs],[data-shake]'))return
 if(b.dataset.jump){$(b.dataset.jump)?.scrollIntoView();return}
 if(b.dataset.item){
  const {item,cost,action}=b.dataset
  if(action==='buy'&&Number(cost)&&!confirm('Spend '+cost+' virtual MAXI Bucks and equip this item?'))return
  b.disabled=true
  const top=window.scrollY,v=version
  try{
   await request('hq-item',{item,cost:Number(cost),action,day:state.today})
   if(v!==version)return
   await load();window.scrollTo(0,top);msg(action==='remove'?'Unequipped.':'Equipped.')
  }catch(err){msg(err.message)}finally{b.disabled=false}
  return
 }
 if(b.id==='retry')return load()
 b.disabled=true
 try{
  const {style,accept,remove}=b.dataset
  if(style){
   const cost={jade:125,rose:75,cobalt:25}[style]
   if(cost&&!state.styles.includes(style)&&!confirm('Spend '+cost+' MAXI Bucks on the '+style+' ID?'))return
   const result=await request('style',{theme:style})
   await load(result)
  }else if(accept||remove){
   if(remove&&!confirm('Remove this reference?'))return
   await request('credit',{peer:Number(accept||remove),action:accept?'accept':'remove'});load()
  }
 }catch(err){msg(err.message)}finally{b.disabled=false}
}
root.onsubmit=async ev=>{
 ev.preventDefault()
 if(!ev.target.dataset.save)return
 const form=ev.target,b=form.querySelector('button'),data=Object.fromEntries(new FormData(form))
 b.disabled=true
 try{
  if(data.clearLogo)data.logo=''
  await request(form.dataset.save,{...data,published:data.published==='on',gallery:data.gallery==='on'})
  msg('Saved.')
  if(form.dataset.save==='business')load()
 }catch(err){msg(err.message)}finally{b.disabled=false}
}
root.onchange=async ev=>{
 const c=ev.target
 if(c.form?.dataset.save==='business'&&['published','gallery'].includes(c.name)){
  const {published,gallery}=c.form.elements
  gallery.disabled=!published.checked
  if(gallery.disabled)gallery.checked=false
  c.form.querySelector('[data-highlight]').hidden=!gallery.checked
  return
 }
 if(c.hasAttribute('data-image')&&c.files.length){
  const form=c.form,preview=form.querySelector('img'),save=form.querySelector('button')
  save.disabled=c.disabled=true
  try{
   const url=await resizeLogo(c.files[0])
   form.elements.logo.value=preview.src=url
   preview.hidden=false
   if(form.elements.clearLogo)form.elements.clearLogo.checked=false
  }catch(err){msg(err.message);c.value=''}finally{save.disabled=c.disabled=false}
  return
 }
 if(!c.dataset.task)return
 c.disabled=true
 try{
  await request('focus',{day:state.today,task:c.dataset.task,done:c.checked})
 }catch(err){
  if(c.isConnected){c.checked=!c.checked;msg(err.message)}
  return
 }finally{c.disabled=false;progress()}
 // A failed summary refresh must not undo a mission already saved on the server.
 try{
  const updated=await request('hq')
  if(!c.isConnected)return
  if($('weekly'))$('weekly').textContent=updated.week+'/3 complete days this week · Resets Monday PT'
  if(c.checked&&updated.rewards.includes('stripe')&&root.querySelectorAll('[data-task]:checked').length===3)msg('Daily missions complete. Check the store for unlocks.')
 }catch{if(c.isConnected)msg('Mission saved. Refresh to check weekly progress.')}
}
addEventListener('hashchange',()=>load())
function refresh(){
 ensureAccount()
 if(state&&state.today!==day()){state=null;load()}
 if($('time'))$('time').innerHTML=now()+' <small>PT</small>'
}
setInterval(refresh,1000)
addEventListener('pageshow',ev=>{if(ev.persisted)load()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
load()
