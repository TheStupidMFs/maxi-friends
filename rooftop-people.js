import {stamp} from './moments/living.js'
import {modal} from './moments/dialog.js'

const topics=[
 ['Markets', /\$[a-z\d]{2,20}\b|\b(markets?|trading|trades?|traders?|coins?|crypto|defi|memecoins?|blockchain|solana|sol|btc|bitcoin|eth|ethereum|charts?|whales?)\b/i,'M3 17l7-7 4 4 7-9m-7 0h7v7'],
 ['Streaming', /\b(live|streams?|streamers?|streaming|livestreams?|livestreaming|gaming|twitch|youtube|gameplay|gamers?|broadcasts?)\b/i,'M3 5h12v14H3zM15 9l6-3v12l-6-3Z'],
 ['Branding', /\b(brands?|branding|logos?|pfp|marketing|designs?|designers?|illustrat\w+|art|artists?|creative|graphics?|identity)\b/i,'M13 6l5 5-10 10-6 1 1-6zm0 0 4-4 5 5-4 4M3 16l5 5'],
 ['Podcasts', /\b(podcasts?|podcasting|podcasters?|episodes?|interviews?|co-?hosts?|hosts?|mics?)\b/i,'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8']
]
const node=(tag,cls,text)=>{
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(text)el.textContent=text
 return el
}
const validId=id=>Number.isSafeInteger(id)&&id>0
const profile=id=>'/people/'+id

// Public profiles from the Living Floor, enriched on demand with published Network details.
export function collectCrew(posts=[],people=[]){
 const crew=new Map()
 function add(id,name,description){
  if(!validId(id)||typeof name!=='string'||!name.trim())return
  if(!crew.has(id))crew.set(id,{id,name:name.trim(),topics:new Set(),skills:''})
  const member=crew.get(id)
  for(const [label,pattern] of topics)if(pattern.test(description))member.topics.add(label)
  return member
 }
 for(const p of posts)add(p.employeeId,p.author,p.body)
 for(const p of people){
  const skills=[p.headline,p.skills,p.specialty,p.open].filter(Boolean).join(' ')
  const member=add(p.id,p.name,skills)
  if(!member)continue
  member.skills=skills
  const src=String(p.avatar||'')
  if(src==='/profile/avatar/public?employeeId='+p.id)member.avatar='https://maxi-friends-beta.foolyonsol.workers.dev'+src
  else if(/^https:\/\//i.test(src))member.avatar=src
 }
 return [...crew.values()]
}

function creatorLink(person,src,compact){
 const a=node('a'),ring=compact?node('b'):a
 a.href=profile(person.id)
 if(compact)a.append(ring)
 a.setAttribute('aria-label','View '+person.name+'’s profile')
 const initial=Array.from(person.name)[0].toUpperCase()
 if(src){
  const img=node('img')
  img.width=img.height=52
  img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer'
  img.onerror=()=>img.replaceWith(initial)
  img.src=src
  ring.append(img)
 }else ring.textContent=initial
 a.append(node('span','',person.name))
 return a
}

// Both the crew and its featured posts must respect the viewer's feed.
function publicAuthor(p,owner){
 return !!p&&validId(p.employeeId)&&p.employeeId!==Number(owner)&&!p.mine&&!p.team&&!p.teamId&&
  !p.private&&!p.isPrivate&&(p.isPublic==null||p.isPublic===true||p.isPublic===1)&&
  !p.blocked&&!p.hidden&&!p.deleted&&!p.deletedAt&&!p.moderationRemoved&&
  (!p.visibility||p.visibility==='public')&&(!p.audience||p.audience==='public')
}

// One recent post per creator. Prefer an unanswered question so there is
// a natural way into a conversation. No popularity or paid placement.
export function spotlightPosts(posts,owner,now=Date.now()){
 const recent=posts.filter(p=>publicAuthor(p,owner)&&validId(p.id)&&
  typeof p.author==='string'&&p.author.trim()&&typeof p.body==='string'&&p.body.trim()&&
  stamp(p.createdAt)<=now&&stamp(p.createdAt)>now-48*3600000)
 const question=p=>Number(p.commentCount===0&&p.body.includes('?'))
 recent.sort((a,b)=>question(b)-question(a)||stamp(b.createdAt)-stamp(a.createdAt))
 const authors=new Map()
 for(const p of recent)if(!authors.has(p.employeeId))authors.set(p.employeeId,p)
 return [...authors.values()]
}

function feature(post,person,avatar){
 const box=node('div','roof-spot')
 const read=node('a','roof-read')
 const excerpt=post.body.trim().replace(/\s+/g,' ').slice(0,140)
 read.href='/?post='+post.id+'&thread=1'
 read.setAttribute('aria-label','Read '+person.name+'’s post · '+excerpt)
 const caption=node('small')
 caption.innerHTML='Read post<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24"><path d="M4 12h15M13 5l7 7-7 7"/></svg>'
 read.append(caption,node('span','',excerpt))
 box.append(creatorLink(person,avatar,true),read)
 return box
}

// A signed-in feed can include the viewer's own posts and team-only posts.
// Enrich only authors the current account can see in the public portion of its feed.
export function visibleCrew(posts,people,memberId){
 const eligible=posts.filter(p=>publicAuthor(p,memberId))
 const authors=new Set(eligible.map(p=>p.employeeId))
 return collectCrew(eligible,people.filter(p=>authors.has(p.id)))
}

export function setupPeople(host,identity,memberId){
 const floor=host.closest('.floor-main'),section=host.querySelector('.roof-crew')
 const label=section.querySelector('.roof-crew-label'),all=section.querySelector('.roof-all')
 const faces=section.querySelector('.roof-faces'),match=host.querySelector('.roof-match')
 const status=section.querySelector('.roof-empty-status')||node('p','roof-empty-status')
 status.setAttribute('role','status')
 section.append(status)
 let posts=[],people=[],crew=[],topic='',directory,active,search,frame=0,disposed=false
 const live=()=>!disposed&&section.isConnected&&location.pathname==='/'&&window.MF.token()===identity
 const avatars=new Map()
 const next=node('button','roof-spot-next','Next')
 next.type='button'
 next.setAttribute('aria-label','Next featured creator')
 next.hidden=true
 const announcement=node('span','roof-spot-status')
 announcement.setAttribute('role','status')
 all.before(announcement,next)
 let featured,choices=[]
 next.onclick=()=>{
  if(!live())return dispose()
  if(choices.length<2)return
  next.focus({preventScroll:true})
  const index=choices.findIndex(p=>p.id===featured)
  featured=choices[(index+1)%choices.length]?.id
  faces.scrollLeft=0
  render()
  announcement.textContent=faces.querySelector('.roof-read')?.getAttribute('aria-label')||''
 }
 faces.addEventListener('focusout',schedule)
 function roster(){
  if(!live())return dispose()
  const d=popup('Meet the crew')
  const input=node('input'),list=node('div','roof-list'),more=node('a','roof-reset','Explore Network')
  input.type='search';input.placeholder='Search names or interests'
  input.setAttribute('aria-label',input.placeholder)
  more.href='/district/#people'
  d.querySelector('section').append(input,list,more)
  search=()=>{
   if(list.matches(':focus-within'))return
   const query=input.value.trim().replace(/^@/,'').toLowerCase()
   const matches=crew.filter(p=>[p.name,p.skills,...p.topics].join(' ').toLowerCase().includes(query))
   list.replaceChildren(...matches.map(p=>creatorLink(p,avatars.get(p.id)||p.avatar,false)))
   if(!matches.length)list.textContent='No matches yet. Try the Network.'
  }
  input.oninput=search;search();input.focus()
 }
 function popup(title){
  active=modal(title)
  active.classList.add('roof-people')
  active.addEventListener('close',ev=>{if(active===ev.target){active=null;search=null}},{once:true})
  // Only expand into the Network when requested, never on a timer.
  if(!directory)directory=window.MF.api('/district/browse').then(data=>{
   if(!live()||!Array.isArray(data.people))return
   people=data.people;render()
  }).catch(()=>{directory=null})
  return active
 }
 function choose(){
  if(!live())return dispose()
  const d=popup('Find my people')
  const panel=node('div','roof-interests')
  for(const [name,,icon] of topics){
   const btn=node('button')
   btn.type='button'
   btn.setAttribute('aria-pressed',name===topic)
   btn.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icon+'"/></svg>'
   btn.append(name)
   btn.onclick=()=>{d.close();filter(name)}
   panel.append(btn)
  }
  const reset=node('button','roof-reset','Show everyone')
  reset.onclick=()=>{d.close();filter('')}
  d.querySelector('section').append(node('p','','What are you into?'),panel,reset)
 }
 function filter(value){
  topic=value
  all.textContent=value?'Clear filter':'See all'
  faces.scrollLeft=0
  render()
 }
 let last='',lastStatus=''
 function render(){
  if(!live())return dispose()
  const cards=[...floor.querySelectorAll('.feed .floor-post[data-post]')]
  const pattern=topics.find(t=>t[0]===topic)?.[1]
  const matches=new Set(),visible=new Map()
  avatars.clear()
  for(const card of cards){
   const link=card.querySelector('a.post-avatar'),img=link?.querySelector('img')
   const id=Number(link?.pathname.match(/^\/people\/(\d+)\/?$/)?.[1])
   if(validId(id)&&img?.getAttribute('src'))avatars.set(id,img.src)
   if(card.hidden||card.classList.contains('off-floor'))continue
   if(pattern&&pattern.test(card.querySelector('p')?.textContent||''))matches.add(card)
   if(validId(id)&&(!pattern||matches.has(card)))visible.set(Number(card.dataset.post),id)
  }
  // Only narrow the loaded feed if the selection has results. Leave the app's
  // own tab selection, sorting, post visibility and event handlers intact.
  for(const card of cards)card.toggleAttribute('data-roof-skip',!!matches.size&&!matches.has(card))
  crew=identity?visibleCrew(posts,people,memberId):collectCrew(posts.filter(p=>publicAuthor(p)),people)
  const shown=crew.filter(p=>!topic||p.topics.has(topic)).slice(0,12)
  // Only preview posts that are present on the selected tab. Honor both
  // topic filters and the account's public feed, even during a refresh.
  const ids=new Set(shown.map(p=>p.id))
  const recap=new Set(host.querySelector('.roof-recap')?.dataset.postIds?.split(',').map(Number))
  choices=spotlightPosts(posts.filter(p=>ids.has(p?.employeeId)&&visible.get(p.id)===p.employeeId&&
   (!pattern||pattern.test(p.body))&&!recap.has(p.id)),memberId)
  const selected=choices.find(p=>p.id===featured)
  const pick=selected||choices.find(p=>p.id!==visible.keys().next().value)||choices[0]
  const signature=JSON.stringify([pick?.id,pick?.body,shown.map(p=>[p.id,p.name,avatars.get(p.id)||p.avatar])])
  if(signature!==last&&(!faces.matches(':focus-within')||(!selected&&featured))){
   last=signature
   announcement.textContent=''
   featured=pick?.id
   const lineup=shown.filter(p=>p.id!==pick?.employeeId).map(p=>creatorLink(p,avatars.get(p.id)||p.avatar,true))
   if(pick){
    const person=shown.find(p=>p.id===pick.employeeId)
    lineup.unshift(feature(pick,person,avatars.get(person.id)||person.avatar))
   }
   faces.replaceChildren(...lineup)
  }
  next.hidden=choices.length<2
  const title=topic?topic+' crew':pick?'Creator spotlight':'Meet the crew'
  if(label.textContent!==title)label.textContent=title
  section.hidden=!topic&&!shown.length
  const notice=[]
  if(topic&&!shown.length)notice.push('No matching creators yet.')
  if(topic&&cards.length&&!matches.size)notice.push('No matching posts here yet. Showing your current feed.')
  const message=notice.join(' ')
  if(lastStatus!==topic+message){
   lastStatus=topic+message
   status.textContent=message
   if(topic&&!shown.length)status.append(' ',Object.assign(node('a','','Search Network'),{href:'/district/#people?q='+encodeURIComponent(topic)}))
  }
  status.hidden=!message
  search?.()
 }
 function schedule(){
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;render()})
 }
 const observer=new MutationObserver(changes=>{
  if(!live())return dispose()
  if(changes.some(c=>c.target===floor||c.target.closest?.('.feed')))schedule()
 })
 function dispose(){
  if(disposed)return
  disposed=true
  observer.disconnect()
  cancelAnimationFrame(frame)
  floor.removeEventListener('change',schedule)
  floor.removeEventListener('maxi:recap-change',schedule)
  for(const card of floor.querySelectorAll('[data-roof-skip]'))card.removeAttribute('data-roof-skip')
  faces.removeEventListener('focusout',schedule)
  next.remove()
  announcement.remove()
  match.onclick=all.onclick=null
  faces.replaceChildren()
  section.hidden=true
  active?.close()
 }
 match.onclick=choose
 all.onclick=()=>topic?filter(''):roster()
 floor.addEventListener('change',schedule)
 floor.addEventListener('maxi:recap-change',schedule)
 observer.observe(floor,{subtree:true,childList:true})
 render()
 const update=data=>{posts=Array.isArray(data)?data:[];render()}
 update.dispose=dispose
 return update
}
