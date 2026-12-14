const {api,login,token,esc:e}=window.MF
const $=id=>document.getElementById(id),root=$('results'),dialog=$('pitch')
const account=token(),get=(path,data)=>api('/district/'+path,data)
const btn=(url,label)=>'<a class="btn light" href="'+e(url)+'">'+e(label)+'</a>'
const act=(action,id,label)=>'<button class="btn" data-action="'+action+'" data-id="'+e(id)+'">'+e(label)+'</button>'
const tile=(name,info,body,buttons)=>'<article class="pane"><small>'+e(info)+'</small><h3>'+e(name)+'</h3><p>'+e(body)+'</p><div class="inline">'+buttons+'</div></article>'
const tiles=(name,cards,empty)=>'<h2>'+name+'</h2><div class="tiles">'+(cards.join('')||'<p>'+empty+'</p>')+'</div>'
const pitch=(id,name)=>id===mine?.id?'':'<button class="btn" data-action="pitch" data-id="'+id+'" data-name="'+e(name)+'">Send pitch</button>'
const profile=id=>btn('/people/'+id,'Profile ↗')
const date=n=>new Date(n).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
let mine,revision=0,q='',filter='All',last=false,subject,toast,d,offset=0
function message(t){clearTimeout(toast);$('error').hidden=false;$('error').textContent=t;toast=setTimeout(()=>$('error').hidden=true,4200)}
function suite(s){
 return '<article class="pane suite"><header class="'+e(s.theme)+'">'+(s.logo?'<img width="66" height="66" src="'+e(s.logo)+'" alt="">':'')+'<small>'+e(s.category)+'</small><h3>'+e(s.name)+'</h3></header><div><p>'+e(s.description)+'</p><b>'+e(s.host)+'</b></div><div class="inline">'+btn('/play/?space='+s.key,'Visit →')+profile(s.owner)+pitch(s.owner,s.host)+'</div></article>'
}
function discover(){
 const show=k=>filter==='All'||filter===k
 const matches=r=>r.match.length?' · Matches '+r.match.join(', '):''
 root.innerHTML='<form id="find"><input name="query" value="'+e(q)+'" aria-label="Search" maxlength="60" placeholder="Skills, studios or jobs"><button class="btn">Search</button></form><div class="filters">'+['All','Businesses','People','Spaces','Jobs'].map(k=>'<button data-action="filter" data-id="'+k+'" class="'+(filter===k?'active':'')+'">'+k+'</button>').join('')+'</div>'+
 (account?'<p>Shared skills and goals come first. '+btn('/shift/#resume','Edit my résumé')+'</p>':'<p>Sign in for matches based on your skills and goals.</p>')+
 (show('Businesses')?tiles('Businesses',d.spaces.map(suite),'No matching storefronts. '+btn('/shift/#membership','Set up a business'))+(d.partial?'<p>Some ownership checks were unavailable.</p>':'')+(d.more?act('more',0,'Load more businesses'):''):'')+
 (show('People')?tiles('People',d.people.map(p=>tile(p.name,'Member'+matches(p),[p.specialty||p.headline,p.skills,p.open||p.needs].filter(Boolean).join('\n'),profile(p.id)+pitch(p.id,p.name))),'No matching public profiles. '+btn('/quick-find','Quick Find')):'')+
 (show('Spaces')?tiles('Open spaces',d.homes.map(suite),'No open spaces here yet. '+btn('#space','Set up your space')):'')+
 (show('Jobs')?tiles('Opportunities',d.jobs.map(j=>tile(j.title,j.category+matches(j),j.project,btn('/work/'+j.id,'View opening →'))),'No matching openings. '+btn('/work','Browse Work')):'')
}
function projects(){
 const records=mine.jobs.map(j=>{
  const mineApproved=mine.id===j.creator?j.approved:j.confirmed
  return tile(j.title,'MAXI Work · '+(j.approved&&j.confirmed?'Published':mineApproved?'Awaiting collaborator':'Private'),mine.id===j.creator?j.worker:j.client,act(mineApproved?'withdraw':'share',j.application,mineApproved?'Withdraw approval':'Approve for profiles'))
 })
 root.innerHTML='<p>Accept a pitch to open a conversation. Arrange terms directly. Confirm only work you actually finished. Both parties must confirm to publish the title, purpose and names on both profiles.</p>'+tiles('Project requests',mine.projects.map(p=>{
  const out=p.sender===mine.id,ok=out?p.author_ok:p.partner_ok,peer=out?p.recipient:p.sender
  let actions=profile(peer)
  if(p.stage==='pending'&&!out)actions+=act('accept',p.id,'Accept')
  if(p.chat&&p.stage!=='closed')actions+=btn('/inbox/'+p.chat,'Inbox')
  if(['active','completed'].includes(p.stage))actions+=ok?act('hide',p.id,'Withdraw confirmation'):act('confirm',p.id,'Confirm & publish together')
  if(['active','pending'].includes(p.stage))actions+=act('close',p.id,p.stage==='active'?'Close project':out?'Cancel':'Pass')
  return tile(p.title,p.kind+' · '+(p.author_ok&&p.partner_ok?'Public':p.stage==='completed'?'Hidden':p.stage),(out?'To '+p.partner:'From '+p.creator)+'\n'+p.description,actions)
 }),'No projects yet. '+btn('#discover','Find collaborators'))+tiles('Completed on MAXI Work',records,'Completed jobs with two public profiles can be listed here with both members’ approval. '+btn('/work','View Work'))
}
function space(){
 const h=mine.home||{}
 const select=(k,options)=>'<select name="'+k+'">'+options.map(x=>'<option '+(x===h[k]?'selected':'')+'>'+x+'</option>').join('')+'</select>'
 root.innerHTML='<div class="grid"><form id="home" class="pane"><small>Personal space</small><h2>Open your door</h2><label>Name<input name="title" maxlength="48" required value="'+e(h.title)+'"></label><label>Welcome note<textarea maxlength="220" name="about">'+e(h.about)+'</textarea></label><label>Layout'+select('layout',['Apartment','Office'])+'</label><label>Palette'+select('theme',['ink','cobalt','rose','jade'])+'</label><label><input type="checkbox" name="published" '+(h.published?'checked':'')+'>List publicly and admit visitors</label><p>Requires a public profile. Anyone can visit while listed. Unlisting stops new visits. Current visitors may stay until they leave.</p><button class="btn">Save space</button></form><div class="stack">'+tile(h.title||'Your space',h.published&&mine.visible?'Open to visitors':'Unlisted',h.about||'Set up an apartment or office with your own welcome message.',(h.published&&mine.visible?btn('/play/?space=h'+mine.id,'Visit my space')+act('copy',mine.id,'Copy link'):'')+btn('/profile','Profile'))+tile('Business storefronts','Membership','Apply a business logo and palette in Membership. Published businesses appear in the directory while you hold the corresponding license.',btn('/shift/#membership','Manage businesses'))+'</div></div>'
}
function events(x){
 root.innerHTML=tiles('Weekly meetups',x.events.map(r=>tile(r.title,date(r.start),r.going+' going · Community drop-in',btn(r.path,'Visit venue')+act('rsvp',r.key,mine?.going.includes(r.key)?'Cancel RSVP':'RSVP'))),'')+'<section class="pane"><small>Link Up · '+(last?'Last week':'This week')+'</small><h2>MAXI Cup</h2><p>Best five ranked matches · Most wins, then XP. Play public matches with four active players. Only public profiles appear. Resets Monday at 00:00 UTC. Bragging rights only.</p><div class="inline">'+btn('/play/?game=linkup','Play Link Up')+act('week',0,last?'Current standings':'Previous results')+'</div>'+(x.cup.map((p,i)=>'<a class="row" href="/people/'+p.id+'"><b>#'+(i+1)+' '+e(p.name)+'</b><span>'+p.wins+' wins / '+p.games+' games · '+p.xp+' XP</span></a>').join('')||'<p>No ranked matches yet.</p>')+'</section>'
}
async function load(){
 const v=++revision,tab=location.hash.slice(1)||'discover'
 document.querySelectorAll('.sections a').forEach(a=>a.classList.toggle('on',a.hash==='#'+tab))
 root.textContent='Opening the District…'
 try{
  const [self,data]=await Promise.all([account?get('me'):null,tab==='events'?get('events?last='+(+last)):['projects','space'].includes(tab)?null:get('browse?q='+encodeURIComponent(q))])
  if(v!==revision)return
  mine=self
  if(mine){
   const n=mine.projects.filter(p=>p.recipient===mine.id&&p.stage==='pending').length
   document.querySelector('[href="#projects"]').textContent='Projects'+(n?' ('+n+')':'')
  }
  if(tab==='events')return events(data)
  if(!account&&['space','projects'].includes(tab)){root.innerHTML=act('login',0,'Sign in to continue');return}
  if(tab==='projects')return projects()
  if(tab==='space')return space()
  d=data;offset=0;discover()
  const target=Number(new URLSearchParams(location.search).get('pitch'))
  if(target&&target!==mine?.id){history.replaceState(null,'',location.pathname);openPitch(target,'member #'+target)}
 }catch(err){root.innerHTML='<p>'+e(err.message)+'</p>'+act('retry',0,'Retry')}
}
function openPitch(id,name){
 if(!account)return login()
 subject=Number(id);$('send').reset();$('send').querySelector('output').textContent='';$('to').textContent='Pitch to '+name;dialog.showModal()
}
$('cancel').onclick=()=>dialog.close()
$('send').onsubmit=async ev=>{
 ev.preventDefault();const f=ev.target,b=f.querySelector('button');b.disabled=true
 try{await get('pitch',{...Object.fromEntries(new FormData(f)),peer:subject});dialog.close();location.hash='projects';message('Pitch sent.')}catch(err){f.querySelector('output').textContent=err.message}finally{b.disabled=false}
}
root.onsubmit=async ev=>{
 ev.preventDefault()
 const f=ev.target,data=Object.fromEntries(new FormData(f))
 if(f.id==='find'){q=data.query;return load()}
 try{await get('home',{...data,published:!!data.published});message('Space saved.');load()}catch(err){message(err.message)}
}
root.onclick=async ev=>{
 const b=ev.target.closest('button[data-action]')
 if(!b)return
 const {action:a,id}=b.dataset;b.disabled=true
 try{
  if(a==='login')return login()
  if(a==='filter'){filter=id;return discover()}
  if(a==='pitch')return openPitch(id,b.dataset.name)
  if(a==='copy'){await navigator.clipboard.writeText(location.origin+'/play/?space=h'+id);return message('Link copied.')}
  if(a==='more'){
   const v=revision,x=await get('browse?q='+encodeURIComponent(q)+'&offset='+(offset+6))
   if(v!==revision)return
   offset+=6;d.spaces.push(...x.spaces);d.more=x.more;d.partial||=x.partial;return discover()
  }
  if(a==='withdraw'||a==='share'){
   if(a==='share'&&!confirm('Allow the completed job title and both names to appear on both profiles once the other person agrees?'))return
   await get('record',{id,action:a});return load()
  }
  if(a==='week')last=!last
  else if(a==='rsvp'){
   if(!account)return login()
   await get('rsvp',{event:id,going:!mine.going.includes(id)})
  }else if(a!=='retry'){
   if(['confirm','close'].includes(a)&&!confirm(a==='confirm'?'Confirm the work is complete and allow both profiles to display it?':'Close this request?'))return
   await get('project',{action:a,id})
  }
  load()
 }catch(err){message(err.message)}finally{b.disabled=false}
}
function check(){if(account!==token()){root.replaceChildren();dialog.close();location.reload()}}
setInterval(check,1200);addEventListener('pageshow',check);addEventListener('hashchange',load);load()
