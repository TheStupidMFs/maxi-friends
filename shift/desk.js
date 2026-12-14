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
const row=(url,name,meta='',end='↗')=>'<a class="row" href="'+url+'"><div><strong>'+e(name)+'</strong><small>'+e(meta)+'</small></div><em>'+end+'</em></a>'
const btn=(url,text)=>'<a class="btn" href="'+url+'">'+e(text)+'</a>'
const fine=text=>'<p class="fine">'+e(text)+'</p>'
const msg=text=>{clearTimeout(toastTimer);$('error').textContent=text;$('error').hidden=false;toastTimer=setTimeout(()=>$('error').hidden=true,4600)}
const amount=v=>Number(v).toLocaleString('en-US')+' MB'
const empty=text=>'<p>'+e(text)+'</p>'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function ensureAccount(){if(token()!==account){root.replaceChildren();location.reload();throw Error('Your session changed.')}}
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
 return '<section class="machine"><div class="rail">'+tag('MF / 01 • Time recorder')+'<span class="mono"><i class="led"></i>Online</span></div><div id="time">'+now()+' <small>PT</small></div><div class="feed"><div class="ticket"><div class="rail"><img src="/assets/maxi-wordmark.svg" alt="Maxi Friends"><div class="bars"></div></div><h2>'+e(name)+'</h2><div class="mono">Employee '+e(state?.person.number||'—')+'</div><div class="rule rail">'+tag(date(state?.today||day(),{weekday:'short',month:'short',day:'numeric'}))+'<b class="mono">AM / PM</b></div></div></div><div class="slot"></div><button class="btn" id="punch">'+(account?'Clock in →':'Sign in to clock in →')+'</button>'+fine('One punch per Pacific day · Briefing included')+'</section>'
}
function locked(){
 root.innerHTML=columns(recorder(),block('Your day starts here.',empty('Clock in to see market moves, openings matched to your skills, people to meet and upcoming events.')+(state?stats():'')+'<div class="inline">'+btn('/markets/','Explore Markets')+btn('/work','Browse Work')+'</div>','Morning report · Locked')+block('Daily rewards',empty('Earn 25 MAXI Bucks per shift. Verified holder clock-ins earn 50, with no stacking.')+fine('Virtual rewards only. No cash value, withdrawals or promised token conversion.')))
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
function bank(){
 const first=state.today.slice(0,7)+'-01',d=new Date(first+'T12:00:00Z'),length=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()
 let calendar='<div class="days">'+'SMTWTFS'.split('').map(tag).join('')+'<i></i>'.repeat(d.getUTCDay())
 for(let i=1;i<=length;i++){
  const key=first.slice(0,-2)+String(i).padStart(2,'0')
  calendar+='<span '+(state.dates.includes(key)?'aria-label="'+i+' worked"':'')+' class="'+(state.dates.includes(key)?'worked ':'')+(key===state.today?'today':'')+'">'+i+'</span>'
 }
 calendar+='</div>'
 const ranks=[[7,'Regular'],[30,'Mainstay'],[90,'Veteran'],[180,'All-star'],[365,'One-year club']]
 const next=ranks.find(([n])=>n>state.total)
 const history=state.ledger.map(r=>'<div class="row"><div><strong>'+e(r.amount>0?'Morning Shift':r.entry.split('/')[1]+' card')+'</strong>'+tag(date(r.day,{month:'short',day:'numeric',year:'numeric'}))+'</div><em class="'+(r.amount>0?'pos':'')+'">'+(r.amount>0?'+':'')+amount(r.amount)+'</em></div>').join('')
 const styles=Object.entries({ink:0,cobalt:25,rose:75,jade:125}).map(([k,v])=>'<div class="row"><strong>'+k[0].toUpperCase()+k.slice(1)+'</strong>'+(state.desk.theme===k?'Selected':'<button class="btn light" data-style="'+k+'">'+(state.styles.includes(k)?'Use':'Unlock · '+amount(v))+'</button>')+'</div>').join('')
 root.innerHTML=columns(block(date(first,{month:'long',year:'numeric'}),calendar+stats()+fine(next?(next[0]-state.total)+' more shifts to '+next[1]+'. Your total survives a missed day.':'All milestones reached.')+'<div class="inline">'+ranks.filter(([n])=>state.total>=n).map(([,t])=>'<b class="pill">'+t+'</b>').join('')+'</div>','Timecard · Pacific time')+block('Activity',history||empty('Your clock-in credits will appear here.'),'Most recent 30 entries'),pass('Maxi Friends')+block('Card finishes',styles+fine('One-time unlocks. MB are virtual MAXI Bucks with no cash value or promised conversion.')+'<label><input id="sound" type="checkbox" '+(localStorage.getItem('mf.clockSound')==='yes'?'checked':'')+'>Play a sound on punch</label>','Personalize'))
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
 root.innerHTML=columns(block('Make your introduction.','<form data-save="resume">'+fields+publish(d)+'</form>','Résumé · Choose what to share'),block('Collaborations',fine('A member can credit a project and endorse a skill. Confirming displays their reference on your public profile, separately from your résumé.')+(refs||empty('No references yet.')),'Your approval required')+block('Profile tools',row('/profile','View your profile','Edit your photo, skills and availability')+row('/quick-find','Quick Find','Find a collaborator')+row('/play/','Meet in the Plaza','Optional social space')))
}
function logoField(s){
 return '<label>Business logo<input type="file" accept="image/png,image/jpeg,image/webp" data-image></label><input type="hidden" name="logo" value="'+e(s.logo)+'"><img width="96" alt="Logo preview" '+(s.logo?'src="'+e(s.logo)+'"':'hidden')+'>'+(s.logo?'<label><input type="checkbox" name="clearLogo">Remove logo</label>':'')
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
 const stores=d.licenses.map((l,i)=>{
  const s=l.store||{}
  return '<details '+(!i?'open':'')+'><summary>'+e(l.name)+' · '+e(s.name||'Set up business')+'</summary><form data-save="business"><input type="hidden" name="key" value="'+e(l.key)+'">'+field(s,'name','Business name',60,false,true)+logoField(s)+select(s,'category','Space',['Creative studio','Retail','Office','Nightclub','Gallery'])+select(s,'theme','Brand finish',['ink','cobalt','rose','jade'])+field(s,'description','What do you offer?',240,true,true)+field(s,'url','Website',400)+publish(s)+'</form></details>'
 }).join('')
 root.innerHTML=columns(pass(d.licenses.length?'Stupid MFs · Founding collection':'Maxi Friends · Member')+block(d.licenses.length+' business license'+(d.licenses.length===1?'':'s'),empty('One license per currently verified Stupid MF. Daily clock-in rewards cap at 50 MB, however many you own.')+fine('Card and collection details stay private. Business pages can be displayed separately. No hosted payments.')+btn('#bank','Customize my card')+btn('/district/#space','My space')),block('Business profiles',stores||empty('No eligible collection items found. You can still publish your work and meet collaborators.')+btn('#resume','Build my résumé'),'Holder benefits'))
}
async function markets(v){
 const [prices,list,news]=await Promise.allSettled(['/market/assets','/market/watchlist','/market/headlines'].map(p=>api(p)))
 if(v!==version||!$('prices'))return
 const quotes=prices.value||{},stars=list.value?.symbols||[]
 const assets=(quotes.assets||[]).filter(a=>Number.isFinite(a.priceUsd)&&Number.isFinite(a.change24h))
 const movers=assets.slice().sort((a,b)=>Math.abs(b.change24h)-Math.abs(a.change24h))
 const mine=assets.filter(a=>stars.includes(a.symbol))
 const picked=[...new Set([...mine,...assets.filter(a=>['BTC','ETH','SOL'].includes(a.symbol)),...movers])].slice(0,6)
 $('prices').innerHTML=(picked.length?fine((quotes.stale?'Delayed · ':'')+quotes.source+' · '+new Date(quotes.updatedAt).toLocaleString()+' · 24h change')+picked.map(a=>row(MF.coin(a.symbol),(stars.includes(a.symbol)?'★ ':'')+a.symbol,a.priceUsd.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:6}),'<span class="'+(a.change24h>=0?'pos':'neg')+'">'+(a.change24h>0?'+':'')+a.change24h.toFixed(2)+'%</span>')).join(''):empty('Quotes unavailable.'))+row('/markets/?watchlist=1','Full watchlist',list.status==='rejected'?'Watchlist unavailable':'Tracked majors appear first')
 const headlines=news.value
 $('stories').innerHTML=(headlines?.stale?fine('Delayed headlines'):'')+((headlines?.items||[]).filter(n=>safe(n.url)).slice(0,4).map(n=>row(safe(n.url),n.title,n.source+' · '+new Date(n.published).toLocaleDateString())).join('')||empty('No current headlines available.'))
 if(movers.length&&!quotes.stale)$('pulse').textContent=assets.filter(a=>a.change24h>0).length+' of '+assets.length+' tracked assets are up over 24 hours. '+movers[0].symbol+' moved the most at '+movers[0].change24h.toFixed(2)+'%.'
}
async function briefing(v){
 const data=await request('brief')
 if(v!==version)return
 const task=(k,t)=>'<label class="todo"><input data-task="'+k+'" type="checkbox" '+(data.tasks.includes(k)?'checked':'')+'>'+e(t)+'</label>'
 const focus=task('learn','Review the market board')+task('work',data.goal||'Review one opportunity')+task('connect','Follow up with a collaborator')+'<form data-save="note">'+field(state.desk,'note','Private desk note',320,true)+'<button class="btn light">Save note</button></form>'
 const jobs=data.jobs.map(j=>row('/work/'+j.id,j.title,[j.project,j.category,...j.match].filter(Boolean).join(' · '))).join('')
 const people=data.people.map(p=>row('/people/'+p.id,p.name,[p.specialty||p.headline,p.open,...p.match].filter(Boolean).join(' · '))).join('')
 const events=data.events.map(r=>row('/calendar',r.title,[date(r.day),r.time,r.zone].join(' '))).join('')
 const stamp=date(state.today)
 const welcome='<section class="pane"><div class="stamp">Clocked in · '+stamp+'</div><h2>Welcome, '+e(state.person.name)+'.</h2><p id="pulse">Checking today’s market…</p>'+stats()+'<div class="inline"><b class="pill">+'+amount(state.award)+' today</b>'+btn('#bank','View timecard')+'</div></section>'
 root.innerHTML=columns(welcome+block('Market briefing','<div id="prices">Loading quotes…</div>','MAXI Bot · Market data')+block('Headlines','<div id="stories">Checking sources…</div>')+block('Open opportunities',jobs||empty('No openings right now.'),'Work · Skill overlaps first')+block('People to meet',people||empty('Check Quick Find for more people.'),'Public profiles'),block('My desk',focus,'Today’s focus')+block('On the calendar',events||empty('No upcoming events listed.'))+block('Shortcuts',row('/district/','The District','Studios, project requests & meetups')+row('/markets/','Markets')+row('/work','Work')+row('/play/','Enter the Plaza')+row('/inbox','Inbox')+row('#resume','Personalize my matches')))
 $('pulse').textContent='Your report is open for the rest of the Pacific day.'
 markets(v).catch(()=>msg('Markets unavailable.'))
}
async function load(current){
 const v=++version,key=location.hash.slice(1)||'today'
 document.querySelectorAll('.sections a').forEach(a=>a.classList.toggle('on',a.hash==='#'+key))
 $('date').textContent=date(day(),{weekday:'short',month:'short',day:'numeric',year:'numeric'})+' · PT'
 window.scrollTo(0,0)
 try{
  if(!account){$('identity').textContent='Sign in';$('identity').onclick=ev=>{ev.preventDefault();login()};locked();return}
  root.textContent='Opening your desk…'
  const data=current||await request('state')
  if(v!==version)return
  state=data
  $('cash').hidden=false;$('cash').textContent=amount(state.balance)+' ↗'
  if(key==='bank')return bank()
  if(key==='resume')return await resume(v)
  if(key==='membership')return await membership(v)
  if(!state.active)return locked()
  if(!state.award){const claimed=await request('claim',{});if(v!==version)return;state=claimed;$('cash').textContent=amount(state.balance)+' ↗'}
  await briefing(v)
 }catch(err){
  if(v===version)root.innerHTML=block('Desk unavailable',empty(err.message)+'<button class="btn" id="retry">Try again</button> '+btn('/','Back to Floor'))
 }
}
root.onclick=async ev=>{
 const b=ev.target.closest('button')
 if(!b||b.id==='punch')return
 if(b.id==='retry')return load()
 b.disabled=true
 try{
  const {style,accept,remove}=b.dataset
  if(style){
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
 const form=ev.target,b=form.querySelector('button'),data=Object.fromEntries(new FormData(form))
 b.disabled=true
 try{
  if(data.clearLogo)data.logo=''
  await request(form.dataset.save,{...data,published:data.published==='on'})
  msg('Saved.')
  if(form.dataset.save==='business')load()
 }catch(err){msg(err.message)}finally{b.disabled=false}
}
root.onchange=async ev=>{
 const c=ev.target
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
 try{await request('focus',{day:state.today,task:c.dataset.task,done:c.checked})}catch(err){c.checked=!c.checked;msg(err.message)}finally{c.disabled=false}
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
