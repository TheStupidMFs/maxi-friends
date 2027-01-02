import {sendBucksLink} from './rewards.js?v=bucks4'
import {opening as job,board,enableBoard} from './board.js?v=bucks4'
import {activity,matchReason,statusList,projectFeed} from './feed.js?v=1'
import {creatorRadar,previewMatches} from './radar.js?v=bucks4'
const {api,login,token,esc:e}=window.MF
const $=id=>document.getElementById(id),root=$('results'),dialog=$('pitch')
const account=token(),get=(path,data)=>api('/district/'+path,data)
const identity=$('identity')
if(account){
 identity.href='/shift/'
 identity.textContent='MAXI HQ'
}
identity.addEventListener('click',event=>{
 if(account!==token()){event.preventDefault();check();return}
 if(account)return
 event.preventDefault()
 // Use the current Network tab and filters, even after an earlier sign-in attempt.
 sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
 login()
})
const btn=(url,label)=>'<a class="btn light" href="'+e(url)+'">'+e(label)+'</a>'
const act=(action,id,label)=>'<button class="btn" data-action="'+action+'" data-id="'+e(id)+'">'+e(label)+'</button>'
const tile=(name,info,body,buttons)=>'<article class="pane"><small>'+e(info)+'</small><h3>'+e(name)+'</h3><p>'+e(body)+'</p><div class="inline">'+buttons+'</div></article>'
const tiles=(name,cards,empty)=>'<h2>'+name+'</h2><div class="tiles">'+(cards.join('')||'<p>'+empty+'</p>')+'</div>'
const pitch=(id,name)=>id===mine?.id?'':'<button class="btn" data-action="pitch" data-id="'+id+'" data-name="'+e(name)+'">Send pitch</button>'
const profile=id=>btn('/people/'+id,'Profile')
let mine,revision=0,q='',filter='',subject,toast,d,offset=0,tab='home'
const routes={
 matches:['My matches','Get a personal shortlist of people and open opportunities when you visit Network.'],
 scan:['Creator Radar','Find people and openings that fit your next project.'],
 people:['Meet people','Find someone you want to know. Open their profile or send a handshake.'],
 jobs:['Opportunities','Find work or offer MAXI Bucks for your next project.'],
 talent:['Find talent','Search for a skill, review someone’s work and send a project pitch.'],
 build:['Projects','See what people are building or invite them to help with your idea.'],
 projects:['My Network','Manage connections, introductions and work you’ve done together.'],
 space:['My listing','Choose how you appear in the directory.'],
 discover:['Search results','Narrow your search by category.']
}
const startLink=(href,label)=>`<a class="text-link" href="${e(href)}">${e(label)}</a>`
const gather=(key,label,id='')=>`<button class="connect" data-gs="${key}" data-value="${Number(id)}">${e(label)}</button>`
const heading=(title,url,label)=>`<div class="group-heading"><h2>${e(title)}</h2>${url?startLink(url,label):''}</div>`
const list=(rows,empty)=>rows.length?'<div class="net-list">'+rows.join('')+'</div>':'<div class="blank">'+empty+'</div>'
const resume=()=>startLink('/shift/#resume','Update résumé')
function face(p,priority=false){
 const url=String(p.avatar||'')
 const src=url==='/profile/avatar/public?employeeId='+p.id?'https://maxi-friends-beta.foolyonsol.workers.dev'+url:/^https:\/\//i.test(url)?url:''
 return `<span class="portrait">${e((p.name||'?').slice(0,1).toUpperCase())}${src?'<img loading="'+(priority?'eager':'lazy')+'" referrerpolicy="no-referrer" alt="" src="'+e(src)+'">':''}</span>`
}
$('desk').addEventListener('error',ev=>{if(ev.target.matches?.('.portrait img'))ev.target.remove()},true)
function person(p,talent=false,preview=false,priority=false){
 const reason=matchReason(p)
 const skills=String(p.skills||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,3)
 const state=d.available?.find(x=>x.id===p.id&&x.until_at>Date.now())
 const project=mine?.projects?.find(x=>x.chat&&x.stage!=='closed'&&(x.sender===mine.id?x.recipient:x.sender)===p.id)
 const needs=p.needs||p.open
 return `<article class="person">
 <a class="profile-card" href="/people/${Number(p.id)}">${face(p,priority)}<div><b>${e(p.name)}</b><span>${e(p.specialty||p.headline||'View profile')}</span></div></a>
 <div class="tags">${state?'<strong data-until="'+Number(state.until_at)+'">'+e(state.mode)+'</strong>':''}${skills.map(k=>'<span>'+e(k)+'</span>').join('')}</div>
 ${needs?'<div class="needs">Looking for · '+e(needs)+'</div>':''}
 ${reason?'<em>'+e(reason)+'</em>':''}
 <div class="actions"><button data-shake="${Number(p.id)}"></button>${project?btn('/inbox/'+Number(project.chat),'Message'):pitch(p.id,p.name)}</div>
 ${account?'<div class="peer-tools">'+sendBucksLink(p.id,mine?.id)+gather('person','Connections & credits',p.id)+(p.headline||p.specialty?startLink('/boardroom/?kind=person&q='+encodeURIComponent(p.name),'Shortlist options'):'')+'</div>':''}</article>`
}
$('introductions').onclick=ev=>{
 const b=ev.target.closest('[data-action="pitch"]')
 if(b)openPitch(b.dataset.id,b.dataset.name)
}
enableBoard(account,id=>d?.jobs.find(j=>j.id===id),note=>{message(note);load()})
function statuses(showAll=false){
 const people=statusList(d?.available,mine?.id)
 const self=d?.available?.find(x=>x.id===mine?.id&&x.until_at>Date.now())
 const current=people.slice(0,showAll?80:4)
 const statusButton=$('welcome').querySelector('[data-gs="available"]')
 statusButton.querySelector('span').textContent=self?'Edit status':'Set my status'
 statusButton.classList.toggle('has-status',!!self)
 return `<section class="side-block">${heading('Available now')}
 ${current.map(p=>`<a class="now" href="/people/${Number(p.id)}">${face(p)}<div><b>${e(p.name)}</b><span>${e(p.mode)}</span></div></a>`).join('')||
 (self?'':'<p>No one has shared a status yet.</p>')}
 ${people.length>current.length?startLink('#people','See everyone'):''}
 ${self?'<p>Your status · '+e(self.mode)+'</p>':''}
 ${gather('available',self?'Change my status':'Set my status')}<span class="fine-print">Public for 3 hours</span></section>`
}
function activityBox(){
 if(!mine)return `<section class="side-block member-box"><h2>Get matched</h2><p>Sign in to see people and jobs that match your skills and goals.</p>${act('login',0,'Sign in')}</section>`
 const {incoming,active,sent}=activity(mine)
 const summary=incoming.length||active.length||sent.length?
  '<dl class="net-counts">'+[['Received',incoming.length],['Active',active.length],['Sent',sent.length]]
   .map(([label,total])=>'<div><dt>'+label+'</dt><dd>'+total+'</dd></div>').join('')+'</dl>':
  '<p>New pitches and collaborations will appear here.</p>'
 return `<section class="side-block member-box ${incoming.length?'needs-review':''}">${heading('Your activity','/profile','My profile')}${summary}
 ${startLink('#projects',incoming.length?'Review pitches':'My Network')}
 <div class="minor-links">${gather('handshakes','Handshakes')}${startLink('/boardroom/?kind=saved','Shortlist')}</div></section>`
}
function projectSection(){
 return '<section id="project-feed" aria-busy="true">'+heading('Projects & ideas','/boardroom/?kind=project','Project directory')+'<p>Checking recent projects…</p></section>'
}
async function fillProjects(v){
 const [ideas,board]=await Promise.allSettled([api('/ideas/list?recent=1'),api('/boardroom/browse?kind=project')])
 if(v!==revision||account!==token()||!$('project-feed'))return
 const items=projectFeed(ideas.value?.items||[],board.value?.items||[])
 const engaged=items.some(x=>x.replies||x.votes)
 const title=engaged?'Projects getting attention':'Projects & ideas'
 $('project-feed').innerHTML=heading(title,'/boardroom/?kind=project','Project directory')+
  list(items.slice(0,tab==='home'?3:12).map(x=>{
   const feedback=[x.replies&&x.replies+(x.replies===1?' reply':' replies'),x.votes&&x.votes+(x.votes===1?' vote':' votes')].filter(Boolean)
   return `<a class="idea" href="/boiler/?id=${Number(x.id)}"><div><small>${e(x.topic)} · ${x.listed?'Project directory':'Boiler Room'}</small><b>${e(x.title)}</b><span>${e(x.ask||x.summary)}</span><em>${e([x.author,...feedback].filter(Boolean).join(' · '))}</em></div><strong>View</strong></a>`
  }),ideas.status==='rejected'||board.status==='rejected'?'Project updates are unavailable right now.':'No public projects yet. Share an idea to get feedback.')+
  '<div class="after-list">'+startLink('/boiler/','Explore the Boiler Room')+'</div>'
 $('project-feed').setAttribute('aria-busy','false')
}
function home(){
 const people=d.people.filter(p=>p.id!==mine?.id)
 const matched=account&&people.some(p=>p.match.length)
 const rail=$('introductions')
 rail.innerHTML=people.length?`<div class="group-heading"><h2>${matched?'People you should meet':'People to meet'}</h2>
 <div class="intro-nav">${people.length>3?'<button id="shuffle">Shuffle</button>':''}${startLink('#people','All people')}</div></div>
 <div class="intro-rail" tabindex="0" aria-label="People to meet"></div>`:''
 const paint=()=>{
  const line=rail.querySelector('.intro-rail')
  if(!line)return
  line.innerHTML=people.slice(0,3).map((p,i)=>person(p,false,true,i<3)).join('')
  line.scrollLeft=0
 }
 paint()
 if($('shuffle'))$('shuffle').onclick=()=>{
  for(let i=people.length-1;i>0;i--){
   const j=Math.floor(Math.random()*i)
   ;[people[i],people[j]]=[people[j],people[i]]
  }
  paint()
 }
 const openings=account&&d.jobs.some(j=>j.match.length)
 root.innerHTML=`<div class="feed"><div class="primary">
 <section>${heading(openings?'Opportunities for you':'Open roles','#jobs','See all')}
 ${list(d.jobs.slice(0,3).map(job),'No openings right now. '+startLink('#talent','Find a collaborator'))}</section>
 <section id='home-people'></section>
 ${projectSection()}</div>
 <aside>${activityBox()}<div id="status-list">${statuses()}</div>
 <details class="side-block more"><summary>More tools</summary>
 ${startLink('/communities/','Find a team')+startLink('#build','Build a project')+startLink('#discover','Full directory')+startLink('/collection/','The 2,222')}${startLink('#space','My listing')}${resume()}${startLink('/calendar','Calendar')}${startLink('/teams','Teams')}${startLink('/quick-find','Quick Find')}
 </details></aside></div>`
 const peopleSection=$('home-people')
 peopleSection.append(rail)
 peopleSection.hidden=!people.length
 // Don't lead with an empty jobs board when there are people to meet.
 if(!d.jobs.length&&people.length)peopleSection.parentElement.prepend(peopleSection)
 fillProjects(revision)
}
function build(){
 root.innerHTML=`<div class="build-paths">
 <a href="/boiler/"><small>Boiler Room</small><b>Pitch an idea</b><span>Share an early idea and ask the community what needs work.</span></a>
 <a href="/boardroom/?kind=project"><small>Project directory</small><b>Join a project</b><span>See what’s in progress and request an introduction.</span></a>
 <a href="/teams"><small>Teams</small><b>Build a team</b><span>Find a group or bring your own collaborators together.</span></a></div>
 <div class="extras">${startLink('#talent','Find collaborators')}${startLink('/work','Post an opening')}</div>${projectSection()}`
 fillProjects(revision)
}
function message(t){clearTimeout(toast);$('error').hidden=false;$('error').textContent=t;toast=setTimeout(()=>$('error').hidden=true,4200)}
function suite(s){
 let site=''
 try{
  const u=new URL(s.url)
  if(u.protocol==='https:'&&!u.username&&!u.password)site='<a class="btn light" href="'+e(u.href)+'" target="_blank" rel="noopener noreferrer nofollow ugc">'+e(s.cta||'Visit website')+'</a>'
 }catch{}
 const brand=s.gallery?btn('/collection/?brand='+s.gallery,'Brand card'):''
 return '<article class="pane suite"><header class="'+e(s.theme)+'">'+(s.logo?'<img width="66" height="66" src="'+e(s.logo)+'" alt="">':'')+'<small>'+e(s.category)+'</small><h3>'+e(s.name)+'</h3></header><div><p>'+e(s.description)+'</p><b>'+e(s.host)+'</b></div><div class="inline">'+brand+site+profile(s.owner)+pitch(s.owner,s.host)+'</div></article>'
}
function discover(){
 const talent=tab==='talent',jobs=tab==='jobs',people=tab==='people'
 const categories=jobs?['Jobs']:people?['People']:talent?['People','Brands']:['All','People','Brands','Spaces','Jobs','Projects']
 if(!categories.includes(filter))filter=categories[0]
 const show=k=>filter==='All'||filter===k
 const placeholder=tab==='discover'?'People, skills, jobs or projects':people?'Search names, interests or skills':jobs?'Job title, project or category':talent?'Try video, design or a creator’s name':'Search people, studios and jobs'
 const extras=people?startLink('/bucks/','Send Bucks')+startLink('/quick-find','Quick Find')+startLink('/communities/','Explore teams'):
   jobs?startLink('/work?tab=offers','Services')+startLink('#talent','Find talent')+startLink('/work?tab=desk','My work')+resume():
   talent?startLink('/work','Post a job in Work')+startLink('/work?tab=offers','Browse services'):
   startLink('#space','My listing')+startLink('/shift/#membership','Brand Slots')+startLink('/collection/','The 2,222')
 const empty=q?'No results for “'+e(q)+'”. '+startLink('#'+tab,'Clear search'):''
 let html=`<form id="find" role="search"><input type="search" name="query" maxlength="60" value="${e(q)}" aria-label="${e(placeholder)}" placeholder="${e(placeholder)}"><button class="btn">Search</button></form>
 <div class="tools">${categories.length>1?'<div class="filters">'+categories.map(k=>`<button data-action="filter" data-id="${k}" class="${k===filter?'active':''}" aria-pressed="${k===filter}">${k}</button>`).join('')+'</div>':''}<div class="extras">${extras}</div></div>`
 if(show('People')){
  const modes=['All people','Skill matches',...new Set((d.available||[]).filter(x=>x.until_at>Date.now()).map(x=>x.mode))]
  const focus=new URLSearchParams(location.hash.split('?')[1]).get('focus')
  const selected=modes.includes(focus)?focus:modes[0]
  if(people)html+='<div class="filters">'+modes.map(k=>`<button data-action="focus" data-id="${e(k)}" aria-pressed="${k===selected}" class="${k===selected?'active':''}">${e(k)}</button>`).join('')+'</div>'
  const rows=d.people.filter(p=>!people||selected===modes[0]||(selected===modes[1]?p.match?.length:d.available.some(x=>x.id===p.id&&x.mode===selected&&x.until_at>Date.now()))).map(p=>person(p,talent))
  const title=talent?'People to recruit':people?'People to meet':'People'
  const results=heading(title)+list(rows,(selected!==modes[0]?'No matches here. '+startLink('#people','Show everyone'):empty)||'No public profiles yet. '+startLink('/quick-find','Try Quick Find'))
  html+=people&&!q?`<div class="feed"><section>${results}</section><aside id="status-list">${statuses(true)}</aside></div>`:results
 }
 if(show('Projects'))html+=heading('Projects','#build','Browse projects')+list((d.listings||[]).map(x=>`<a class="idea" href="/boiler/?id=${Number(x.id)}"><div><b>${e(x.title)}</b><span>${e(x.summary||x.tag)}</span></div><strong>View</strong></a>`),d.listings?empty||'No listed projects yet.':'Project search is unavailable.')
 if(jobs)html+=board(d.jobs,q)
 else if(show('Jobs'))html+=heading('Open roles')+list(d.jobs.map(job),empty||'No openings yet. '+startLink('/work','Browse Work'))
 if(show('Brands'))html+=tiles('Brands',d.spaces.map(suite),empty||'No public brands yet.')+(d.partial?'<p>Some ownership checks were unavailable.</p>':'')+(d.more?act('more',0,'Load more brands'):'')
 if(show('Spaces'))html+=tiles('Member spaces',d.homes.map(suite),empty||'No listings here yet. '+btn('#space','Create a listing'))
 root.innerHTML=html
}
$('net-search').onsubmit=ev=>{
 ev.preventDefault()
 location.hash='discover?'+new URLSearchParams({q:ev.target.elements.q.value.trim()})
}
async function connections(v){
 const {incoming,active,sent}=activity(mine)
 root.insertAdjacentHTML('afterbegin',`<div class="net-summary"><section><h2>Handshakes</h2><div id="my-links">Checking requests…</div></section><section><h2>Saved people</h2><div id="my-saved">Checking shortlist…</div></section><section><h2>Collaborations</h2><p>${incoming.length} received · ${sent.length} sent</p><b>${active.length} active</b></section></div>`)
 const [shakes,saved]=await Promise.allSettled([api('/gather/handshakes'),api('/boardroom/browse?kind=saved&offset=0')])
 if(v!==revision||account!==token())return
 const links=shakes.value?.links
 const people=saved.value?.items?.filter(x=>x.kind==='person')
 const connected=links?.filter(x=>x.state==='accepted')||[]
 const pending=links?.filter(x=>x.state==='pending'&&x.sender!==mine.id)||[]
 $('my-links').innerHTML=links?`<p>${connected.length} connected · ${pending.length} received</p>`+[...pending,...connected].slice(0,3).map(x=>gather('person',x.name,x.id)).join(' '):'Open Handshakes to check requests.'
 $('my-saved').innerHTML=people?.length?people.slice(0,4).map(x=>startLink('/people/'+Number(x.id),x.title)).join(' '):startLink('/boardroom/?kind=person','Find people to save')
 if(saved.value?.more)$('my-saved').innerHTML+='<p>Showing recent saves. Check the full shortlist for older entries.</p>'
}
function projects(){
 const records=mine.jobs.map(j=>{
  const mineApproved=mine.id===j.creator?j.approved:j.confirmed
  return tile(j.title,'MAXI Work · '+(j.approved&&j.confirmed?'Published':mineApproved?'Awaiting collaborator':'Private'),mine.id===j.creator?j.worker:j.client,act(mineApproved?'withdraw':'share',j.application,mineApproved?'Withdraw approval':'Approve for profiles'))
 })
 root.innerHTML='<p>Accept a pitch to open a conversation. Use Opportunities to offer MAXI Bucks for work. Confirm only work you actually finished. Both parties must confirm to publish the title, purpose and names on both profiles.</p>'+tiles('Project requests',mine.projects.map(p=>{
  const out=p.sender===mine.id,ok=out?p.author_ok:p.partner_ok,peer=out?p.recipient:p.sender
  let actions=profile(peer)
  if(['active','completed'].includes(p.stage))actions+=sendBucksLink(peer,mine.id)
  if(p.stage==='pending'&&!out)actions+=act('accept',p.id,'Accept')
  if(p.chat&&p.stage!=='closed')actions+=btn('/inbox/'+p.chat,'Inbox')
  if(['active','completed'].includes(p.stage))actions+=ok?act('hide',p.id,'Withdraw confirmation'):act('confirm',p.id,'Confirm & publish together')
  if(['active','pending'].includes(p.stage))actions+=act('close',p.id,p.stage==='active'?'Close project':out?'Cancel':'Pass')
  return tile(p.title,p.kind+' · '+(p.author_ok&&p.partner_ok?'Public':p.stage==='completed'?'Hidden':p.stage),(out?'To '+p.partner:'From '+p.creator)+'\n'+p.description,actions)
 }),'No projects yet. '+btn('#people','Meet people'))+tiles('Completed on MAXI Work',records,'Completed jobs with two public profiles can be listed here with both members’ approval. '+btn('/work','View Work'))
}
function space(){
 const h=mine.home||{}
 const select=(k,options)=>'<select name="'+k+'">'+options.map(x=>'<option '+(x===h[k]?'selected':'')+'>'+x+'</option>').join('')+'</select>'
 root.innerHTML='<div class="grid"><form id="home" class="pane"><small>Personal space</small><h2>Directory listing</h2><label>Name<input name="title" maxlength="48" required value="'+e(h.title)+'"></label><label>Welcome note<textarea maxlength="220" name="about">'+e(h.about)+'</textarea></label><label>Layout'+select('layout',['Apartment','Office'])+'</label><label>Palette'+select('theme',['ink','cobalt','rose','jade'])+'</label><label><input type="checkbox" name="published" '+(h.published?'checked':'')+'>Show in the public directory</label><p>Requires a public profile. Your listing and welcome note are visible while published.</p><button class="btn">Save listing</button></form><div class="stack">'+tile(h.title||'Your space',h.published&&mine.visible?'Listed':'Unlisted',h.about||'Introduce your work with a short welcome note.',btn('/profile','Profile'))+tile('Brand Slots','Stupid MF holders','Each verified Stupid MF unlocks one brand listing. Feature a project, service or show while you hold it.',btn('/shift/#membership','Manage brands')+btn('/collection/','The 2,222'))+'</div></div>'
}
async function browse(query,v){
 const path='browse?q='+encodeURIComponent(query)
 try{return await get(path)}
 catch(err){
  // Only retry interrupted reads. A pitch or project change must never be submitted twice.
  if(!(err instanceof TypeError||err.name==='TimeoutError'))throw err
  if(v!==revision||account!==token())return
  root.textContent='Reconnecting to Network…'
  await new Promise(resolve=>setTimeout(resolve,600))
  if(v===revision&&account===token())return get(path)
 }
}
async function load(){
 const v=++revision
 const [key,search]=location.hash.slice(1).split('?')
 tab=Object.hasOwn(routes,key)?key:'home'
 const params=new URLSearchParams(search)
 q=(params.get('q')||'').trim().slice(0,60)
 filter=params.get('type')||''
 if(filter==='Businesses')filter='Brands'
 $('start').append($('introductions'))
 $('introductions').replaceChildren()
 $('welcome').hidden=tab!=='home'
 $('radar-tools').hidden=!['home','people','jobs','talent'].includes(tab)
 $('match-label').textContent='My matches'
 $('match-context').textContent='Save a search to get new matches.'
 $('network-spotlight').hidden=tab!=='home'
 const section=({projects:'projects',space:'projects',build:'projects',jobs:'jobs',matches:'jobs',talent:'people',people:'people',scan:'people'})[tab]||'home'
 for(const a of $('net-tabs').children){
  if(a.hash==='#'+section)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 $('start').hidden=true
 $('route').hidden=tab==='home'
 $('route').querySelector('h1').textContent=routes[tab]?.[0]||''
 $('route').querySelector('p').textContent=routes[tab]?.[1]||''
 document.title=(routes[tab]?.[0]||'Network')+' · Maxi Friends'
 document.body.classList.toggle('net-home',tab==='home')
 document.body.classList.toggle('net-mine',tab==='projects')
 root.textContent='Loading Network…'
 root.setAttribute('aria-busy','true')
 try{
  if(key==='events'){location.replace('/calendar');return}
  if(tab==='scan'||tab==='matches'){
   const digest=tab==='matches'
   const owner=account?mine?.id||(await get('me?view=matches')).id:null
   if(v===revision&&account===token())return creatorRadar({root,account,face,pitch,digest,owner})
   return
  }
  const privateView=['space','projects'].includes(tab)
  if(!account&&privateView){root.innerHTML=act('login',0,'Sign in to continue');return}
  if(tab==='build')return build()
  const [self,data,board]=await Promise.all([account?get('me'):null,privateView?null:browse(q,v),
   tab==='discover'&&(!filter||filter==='Projects'||filter==='All')?api('/boardroom/browse?kind=project&q='+encodeURIComponent(q)).catch(()=>null):null])
  if(v!==revision||account!==token())return
  mine=self
  if(tab==='projects'){
   projects()
   connections(v)
   root.insertAdjacentHTML('afterbegin','<div class="extras">'+gather('handshakes','Handshakes')+gather('mine','Invites')+startLink('/boardroom/?kind=saved','My shortlist')+startLink('/inbox','Messages')+startLink('/communities/','Find a team')+startLink('#build','Projects')+startLink('/work?tab=desk','My work')+'</div>')
   return
  }
  if(tab==='space')return space()
  d=data;d.listings=board?.items;offset=0
  if(tab==='home'){
   home()
   if(mine)previewMatches(mine.id,account,summary=>{
    if(v!==revision||account!==token())return
    $('match-label').textContent=summary.label
    $('match-context').textContent=summary.text
   })
  }
  else discover()
  const target=Number(new URLSearchParams(location.search).get('pitch'))
  if(Number.isSafeInteger(target)&&target>0&&target!==mine?.id){
   const podcast=new URLSearchParams(location.search).get('purpose')==='podcast'
   if(account)history.replaceState(null,'',location.pathname+location.hash)
   openPitch(target,d.people.find(p=>p.id===target)?.name||'member #'+target)
   if(account&&podcast){
    $('send').elements.title.value='Podcast invitation'
    $('send').elements.description.value='Would you like to join me for a podcast on MAXI Friends? I’d love to talk about '
    $('send').elements.description.focus()
   }
  }
 }catch(err){if(v===revision)root.innerHTML='<p>'+e(err instanceof TypeError||err.name==='TimeoutError'?'Unable to load Network. Check your connection and try again.':err.message)+'</p>'+act('retry',0,'Retry')}
 finally{if(v===revision)root.setAttribute('aria-busy','false')}
}
function find(query,category,focus){
 const params=new URLSearchParams()
 if(focus)params.set('focus',focus)
 if(query)params.set('q',query)
 if(category)params.set('type',category)
 const hash='#'+tab+(params.size?'?'+params:'')
 if(location.hash===hash)return load()
 location.hash=hash
}
let draft=0
function openPitch(id,name){
 if(!account)return login()
 draft++;$('send').querySelector('button').disabled=false
 subject=Number(id);$('send').reset();if(tab==='talent')$('send').elements.kind.value='Recruitment';$('send').querySelector('output').textContent='';$('to').textContent='Pitch to '+name;dialog.showModal()
}
$('cancel').onclick=()=>dialog.close()
$('send').onsubmit=async ev=>{
 ev.preventDefault()
 const f=ev.target,b=f.querySelector('button'),current=draft
 if(b.disabled || !dialog.open || account!==token())return
 b.disabled=true
 const same=()=>current===draft && dialog.open && account===token()
 try{
  await get('pitch',{...Object.fromEntries(new FormData(f)),peer:subject})
  if(!same())return
  dialog.close()
  location.hash='projects'
  message('Pitch sent.')
 }catch(err){
  if(same())f.querySelector('output').textContent=err.message
 }finally{if(current===draft)b.disabled=false}
}
root.onsubmit=async ev=>{
 ev.preventDefault()
 const f=ev.target,data=Object.fromEntries(new FormData(f))
 if(f.id==='find'){
  if(tab==='jobs'){
   const params=new URLSearchParams(location.hash.split('?')[1])
   params.set('q',data.query.trim())
   location.hash='jobs?'+params
   return
  }
  return find(data.query.trim(),filter)
 }
 const save=f.querySelector('button'),v=revision
 if(save.disabled || token()!==account)return
 save.disabled=true
 try{
  await get('home',{...data,published:!!data.published})
  if(v===revision&&token()===account){message('Listing saved.');load()}
 }catch(err){if(v===revision)message(err.message)}
 finally{save.disabled=false}
}
root.onclick=async ev=>{
 const b=ev.target.closest('button[data-action]')
 if(!b||b.closest('#introductions'))return
 const {action:a,id}=b.dataset;b.disabled=true
 try{
  if(a==='focus')return find(q,'People',id)
  if(a==='login')return login()
  if(a==='filter'){return find(q,id)}
  if(a==='pitch')return openPitch(id,b.dataset.name)
  if(a==='more'){
   const v=revision,x=await get('browse?q='+encodeURIComponent(q)+'&offset='+(offset+6))
   if(v!==revision)return
   offset+=6;d.spaces.push(...x.spaces);d.more=x.more;d.partial||=x.partial;return discover()
  }
  if(a==='withdraw'||a==='share'){
   if(a==='share'&&!confirm('Allow the completed job title and both names to appear on both profiles once the other person agrees?'))return
   await get('record',{id,action:a});return load()
  }
  if(a!=='retry'){
   if(['confirm','close'].includes(a)&&!confirm(a==='confirm'?'Confirm the work is complete and allow both profiles to display it?':'Close this request?'))return
   await get('project',{action:a,id})
  }
  load()
 }catch(err){message(err.message)}finally{b.disabled=false}
}
function check(){if(account!==token()){root.replaceChildren();dialog.close();location.reload()}}
setInterval(check,1200)
addEventListener('pageshow',check)
let positionTimer
let y=history.state?.netY||0,restoring=true
history.scrollRestoration='manual'
addEventListener('scroll',()=>{
 if(!restoring&&root.getAttribute('aria-busy')==='false'){
  y=scrollY
  clearTimeout(positionTimer)
  positionTimer=setTimeout(remember,180)
 }
},{passive:true})
function remember(){
 clearTimeout(positionTimer)
 if(!restoring&&history.state?.netY!==y)history.replaceState({...history.state,netY:y},'')
}
document.addEventListener('click',remember,true)
document.addEventListener('submit',remember,true)
addEventListener('pagehide',remember)
async function enter(){
 clearTimeout(positionTimer)
 const target=history.state?.netY||0
 const current=location.href
 restoring=true
 await load()
 if(location.href!==current){restoring=false;return}
 y=target
 window.scrollTo(0,target)
 restoring=false
}
addEventListener('hashchange',()=>{dialog.close();enter()})
function updateStatus(){
 if(!$('status-list')||!d)return
 $('status-list').innerHTML=statuses(tab==='people')
}
setInterval(()=>{
 for(const el of root.ownerDocument.querySelectorAll(".tags [data-until],#radar-output [data-until]"))if(+el.dataset.until<=Date.now())el.remove()
 if(!document.hidden&&d?.available?.some(x=>x.until_at<=Date.now())){
  d.available=d.available.filter(x=>x.until_at>Date.now())
  updateStatus()
 }
},15000)
let editingStatus=false
document.addEventListener('click',ev=>{if(ev.target.closest('[data-gs="available"]'))editingStatus=true},true)
document.querySelector('.gs-dialog')?.addEventListener('close',async()=>{
 if(!editingStatus)return
 editingStatus=false
 const v=revision
 if(!$('status-list')||!account)return
 try{
  const data=await get('browse')
  if(v===revision&&token()===account){d.available=data.available;updateStatus()}
 }catch{}
})
enter()
