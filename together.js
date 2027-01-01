(()=>{
const one=(s,p=document)=>p.querySelector(s)
const make=(type,text,cls='')=>{const n=document.createElement(type);n.className=cls;if(text)n.textContent=text;return n}
const link=(name,url)=>{const a=make('a',name);a.href=url;return a}
const btn=(text,fn)=>{const b=make('button',text);b.type='button';b.onclick=fn;return b}
const route=()=>location.pathname.replace(/\/$/,'')||'/'
const account=()=>window.MF?.token?.()
const referrals='/desk/?view=invites'
const icons={
 Refer:'M14 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M8 3a4 4 0 1 0 .01 0M19 7v8M15 11h8',
 Arcade:'M7 5h10q3 0 4 5l1 6q0 5-4 2l-3-3H9l-3 3q-4 3-4-2l1-6q1-5 4-5ZM6 10h4M8 8v4m7-1h.2m2-2h.2',
 Maximalist:'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 6 5 6m11-6h4q0 6-5 6M12 15v6m-5 0h10',
 Calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
 Wallet:'M20 8V5H4v15h16v-4M4 8h17v8h-6a4 4 0 0 1 0-8M16 12h1',
 Help:'M12 2a10 10 0 1 0 .01 0M9 9a3 3 0 1 1 4 3l-1 2m0 3v.1',
 Dashboard:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 Art:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M16 7a1.5 1.5 0 1 0 .01 0',
 Idea:'M9 17h6c0-4 4-4 4-9a7 7 0 0 0-14 0c0 5 4 5 4 9zM10 21h4M12 17v-6l-2-2m2 2 2-2',
 Home:'M3 10l9-7 9 7v11h-6v-7H9v7H3z',Markets:'M3 18l7-8 4 4 7-9m-6 0h6v6',Live:'M5 5q-6 7 0 14M19 5q6 7 0 14M8 8q-3 4 0 8m8-8q3 4 0 8M11 12h2',
 Communities:'M4 11v10h16V11M3 5h18l1 6q-3 4-7 0-3 4-6 0-3 4-7 0zM9 21v-5h6v5',
 Network:'M12 21v-2a5 5 0 0 0-10 0v2M7 4a4 4 0 1 0 .01 0M16 5a4 4 0 0 1 0 8m1 2q5 0 5 6',
 Podcast:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8',Brand:'M13 4H3v17h17V11M9 15l1-4L20 1l3 3-10 10z',
 Messages:'M3 4h18v14H8l-5 4zM7 9h10M7 13h6',Notifications:'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 21h4',Rewards:'M12 3l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
 Account:'M12 3a5 5 0 1 0 .01 0M3 21a9 7 0 0 1 18 0',Create:'M12 4v16M4 12h16'
}
const home=['Home','/','The Floor'],markets=['Markets','/markets/'],network=['Network','/district/'],mePage=['Account']
const sidebarGroups=[
 ['Explore',[home,markets,['Live','/live/'],network,['Arcade','/maximalist/']]],
 ['Create',[['Brand','/studio/','My Brand']]],
 ['Personal',[['Messages','/inbox'],['Notifications','/alerts'],['Rewards','/bucks/','MAXI Bucks'],['Refer',referrals,'Share & earn'],mePage,['Calendar','/calendar']]]
]
const mobilePages=[home,markets,['Create'],network,mePage]
function action([key,url,name],small=false){
 const label=small&&key==='Home'?'Home':small&&key==='Account'?'Me':name||key
 const a=url?link('',url):btn('',key==='Create'?create:()=>one('.mf-menu')?one('.tf-account-trigger,[data-more]')?.click():location.assign('/profile'))
 a.title=name||key;a.setAttribute('aria-label',name||key)
 const svg=glyph(key)
 if(key==='Create')a.setAttribute('aria-haspopup','dialog')
 a.append(svg,make('span',label));a.className='tf-item tf-'+key
 const inNetwork=key==='Network'&&/^\/(communities|groups|teams|c|studio\/record)(\/|$)/.test(route())
 if(url&&(key==='Refer'?route()==='/desk'&&new URLSearchParams(location.search).get('view')==='invites':route()===(a.pathname.replace(/\/$/,'')||'/')||inNetwork))a.setAttribute('aria-current','page')
 return a
}
function glyph(key){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),d=document.createElementNS(ns,'path')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');d.setAttribute('d',icons[key]);svg.append(d)
 return svg
}
const offerURL='/work?tab=offers&create=1'
function create(){
 const d=make('dialog','','tf-panel tf-launch'),head=make('header'),grid=make('div','','tf-choices')
 d.setAttribute('aria-label','Create')
 const close=btn('×',()=>d.close())
 close.setAttribute('aria-label','Close')
 head.append(make('strong','Create'),close)
 for(const [name,url,icon] of [
  ['Write a post','/?compose=1','Brand'],['Go live','/creator-studio/','Live'],
  ['Add event','/calendar#add','Calendar'],['Start a team chat','/groups/?new=1','Messages'],['Design a graphic','/studio/','Art'],
  ['Start a podcast','/studio/record/','Podcast'],['Pitch an idea','/boiler/','Idea']
 ]){
  const a=link('',url)
  if(icon==='Calendar'&&route()==='/calendar')a.onclick=()=>d.close()
  a.append(glyph(icon),make('span',name))
  grid.append(a)
 }
 const offer=link('',offerURL),copy=make('span')
 offer.className='tf-offer'
 copy.append(make('strong','Share an offer'),make('small','Services, guides & 1-on-1 sessions'))
 offer.append(glyph('Communities'),copy)
 grid.append(offer);d.append(head,grid)
 d.onclick=e=>{if(e.target===d&&!d.matches(':hover'))d.close()}
 d.onclose=()=>d.remove();document.body.append(d);d.showModal()
}
// Only render room names in the signed-in user's own views.
let roomSession,roomPath,refreshRooms
function roomLinks(){
 const path=route(),session=account()
 const anchor=path==='/district'?one('#welcome'):path==='/profile'?one('.own-profile .profile-nav'):
   ['/inbox','/teams'].includes(path)?one('.desktop-page .scene-head'):path==='/communities'?one('#tf-teams'):null
 const old=one('#tf-rooms')
 if(old&&anchor&&path===roomPath&&session===roomSession)return
 old?.remove()
 refreshRooms=null
 if(!anchor)return
 roomPath=path;roomSession=session
 const box=make('section','','tf-box'),row=make('div','','tf-line'),items=make('div','','tf-wrap')
 box.id='tf-rooms'
 if(path==='/district'||path==='/communities'){
  const tabs=make('nav','','tf-switch')
  tabs.setAttribute('aria-label','Browse Network')
  for(const [label,url,key] of [['People','/district/','Network'],['Teams','/communities/','Communities']]){
   const a=link(label,url)
   a.prepend(glyph(key))
   if(path+'/'===url)a.setAttribute('aria-current','page')
   tabs.append(a)
  }
  box.append(tabs)
 }
 if(path==='/district'){
  const lead=one('.net-lead h1')
  if(lead)lead.textContent='Your network'
  row.append(link('Handshakes','/district/?panel=handshakes'),link('Messages','/inbox/'))
 }
 if(path==='/inbox'){
  for(const [key,title,url] of [['Network','Find people','/quick-find'],['Messages','Team chats','/groups/'],['Create','New team chat','/groups/?new=1']]){
   const a=link(title,url)
   a.prepend(glyph(key))
   row.append(a)
  }
 }else row.append(link('Team chats','/groups/'),link(path==='/profile'?'+ New chat':'+ Start a team chat','/groups/?new=1'))
 if(path==='/profile'&&session)row.append(link('Share & earn',referrals))
 if(path==='/teams'||path==='/district')row.append(link('Maximalist · Daily team high scores','/maximalist/#teams'))
 box.append(row,items)
 if(path==='/communities')anchor.prepend(box)
 else anchor.after(box)
 const update=async()=>{
  if(!box.isConnected||!session||account()!==session||document.hidden)return
  try{
   const {mine}=await MF.api('/gather/rooms?summary=1')
   if(account()!==session||!box.isConnected)return
   items.replaceChildren(...mine.slice(0,5).map(t=>link(t.name+(t.requests?' · '+t.requests+' requests':t.unread&&!t.muted?' · '+t.unread+' new':''),'/groups/?room='+t.id)))
   if(mine.length>5)items.append(link('All chats','/groups/'))
   if(!mine.length)items.append(make('small','Start a private team chat or join one by invitation.'))
  }catch{items.replaceChildren()}
 }
 refreshRooms=update
 update()
}
setInterval(()=>refreshRooms?.(),45000)
addEventListener('focus',()=>refreshRooms?.())
addEventListener('storage',roomLinks)
function mountNavigation(){
 for(const parent of document.querySelectorAll('.sidebar,.mx-side')){
  if(one('.tf-nav',parent))continue
  const n=make('nav','','tf-nav');n.setAttribute('aria-label','Explore Maxi Friends')
  for(const [name,items] of sidebarGroups){
   n.append(make('small',name))
   for(const page of items)n.append(action(page))
  }
  const anchor=one('.primary-nav,.mx-links',parent)
  if(anchor)anchor.after(n)
 }
}
// The sidebar is created by the app after initial HTML. Insert the final
// navigation in the first mutation batch, before the legacy links can paint.
function firstNavigation(){
 if(!one('.sidebar .primary-nav'))return
 mountNavigation()
 initialNav.disconnect()
}
const initialNav=new MutationObserver(firstNavigation)
if(document.documentElement?.dataset?.maxiArea==='floor' && document.body){
 initialNav.observe(document.body,{childList:true,subtree:true})
 firstNavigation()
 addEventListener('pagehide',()=>initialNav.disconnect(),{once:true})
}
function mount(){
 roomLinks()
 accountPanel()
 mountNavigation()
 const dock=one('.mf-bottom')
 const notice=one('.mf-menu a[href="/alerts"][data-count],.mf-menu a[href="/district/#projects"][data-count]')
 const me=one('.tf-dock .tf-Account')
 if(me)me.classList.toggle('tf-unread',!!notice)
 if(dock&&!one('.tf-item',dock)){
  dock.classList.add('tf-dock')
  dock.append(...mobilePages.map(v=>action(v,true)))
 }
 const bell=one('.bell')
 if(bell?.dataset.memberKey&&account()&&!one('.tf-start')){
  if(+bell.dataset.memberKey.split('/')[1]<2&&!dismissed()&&!one('.mf-pane6[data-coach-done]'))coachCard(bell)
  else if(!one('.tf-meet'))meet(bell)
 }
 if(one('.bell-face.on-shift')&&!one('.tf-mission-link')){
  const line=link(window.tfMissionCount==null?'Daily missions':'Missions '+window.tfMissionCount+'/3','/shift/#missions');line.className='tf-mission-link'
  one('.bell-face.on-shift .bell-actions')?.append(line)
 }
 if(route()==='/'&&new URLSearchParams(location.search).get('compose')==='1'){
  const t=one('.floor-composer textarea,.floor-compose textarea,.composer textarea,textarea[placeholder*="happening"]')
  if(t){history.replaceState(null,'','/');t.scrollIntoView({block:'center'});t.focus()}
 }
}
function accountPanel(){
 const menu=one('.mf-menu')
 if(!menu||one('.tf-account-trigger')||!one('#v6hub',menu))return
 const trig=btn('Account');trig.className='tf-account-trigger';trig.hidden=true;trig.dataset.more='';document.body.append(trig)
 one('h2',menu).textContent='Me'
 menu.setAttribute('aria-label','Account')
 const panel=make('div','','tf-links')
 const groups=[
  ['', [['MAXI Bucks','/bucks/'],['Calendar','/calendar'],['My profile','/profile'],['Messages','/inbox']]],
  ['Creator tools',[['Podcast','/studio/record/'],['My Brand','/studio/'],['Live','/live/'],['Dashboard','/desk/']]],
  ['Work & community',[['My work','/work?tab=desk'],['My teams','/communities/?view=mine'],['Maximalist','/maximalist/'],['Notifications','/alerts']]],
  ['Account',[['Membership','/membership/'],['Wallet & access','/wallet'],['Help','/support/']]]
 ]
 for(const [title,items] of groups){
  if(title==='Creator tools'){
   const invite=link('',referrals)
   invite.className='tf-refer'
   const text=make('span','Share & earn')
   text.append(make('small','When a friend pays for MAXI+'))
   invite.append(glyph('Refer'),text,make('b','1,000 MAXI Bucks'))
   panel.append(invite)
  }
  const parent=title?make('details'):panel
  if(title){parent.open=title==='Creator tools';parent.append(make('summary',title));panel.append(parent)}
  for(const pair of items){
   const a=link(...pair)
   const key=({'MAXI Bucks':'Rewards','My work':'Communities','My teams':'Network','My profile':'Account','My Brand':'Brand',Membership:'Rewards','Wallet & access':'Wallet'})[pair[0]]||pair[0]
   a.prepend(glyph(key))
   if(['MAXI Bucks','Calendar'].includes(pair[0]))a.append(make('strong',key==='Rewards'?'Marketplace':'My plans','dy-'+key))
   parent.append(a)
  }
 }

 new MutationObserver(()=>{
  const exit=one('form .mf-exit',menu)
  if(exit)panel.lastElementChild.append(exit)
 }).observe(one('form',menu),{childList:true,subtree:true})
 const search=one('.v6tools input',menu)
 if(search){search.placeholder='Find any tool';search.addEventListener('input',()=>{panel.hidden=!!search.value.trim()});menu.addEventListener('close',()=>panel.hidden=false)}
 one('nav',menu).before(panel);menu.classList.add('tf-menu')
 for(const [url,name] of [['/studio/record/','Podcast'],['/studio/','My Brand'],['/desk/','Dashboard'],['/boardroom/','Project listings']]){
  const a=one('nav a[href="'+url+'"]',menu)
  if(a)for(const t of a.childNodes)if(t.nodeType===3&&t.nodeValue.trim())t.nodeValue=name
 }
}
const key=()=> 'mf.goals.2.'+one('.bell')?.dataset.memberKey?.split('/')[0]
const choices=[['Offer my services',offerURL],['Grow my brand','/studio/'],['Meet people','/district/'],['Find work','/district/#jobs'],['Find a team','/communities/'],['Record a podcast','/studio/record/'],['Watch live','/live/'],['Follow markets','/markets/']]
async function meet(bell){
 const panel=make('details','','tf-meet'),row=make('div','','tf-wrap')
 let picks=[]
 try{const saved=JSON.parse(localStorage.getItem(key()));if(Array.isArray(saved))picks=choices.filter(c=>saved.includes(c[1]))}catch{}
 panel.append(make('summary',picks.length?'My picks & people to meet':'People to meet'),row)
 const bar=make('div','','tf-wrap')
 bar.append(...picks.map(c=>link(...c)),btn(picks.length?'Edit picks':'Pick shortcuts',()=>{panel.remove();welcome(bell,picks)}))
 row.before(bar)
 const session=account()
 const extras=bell.querySelector('.floor-extras')
 if(extras)extras.append(panel)
 else bell.after(panel)
 panel.ontoggle=async()=>{
  if(!panel.open||row.children.length)return
  row.append(link('Browse Network','/district/'),link('Find a team','/communities/'))
  try{
   const {people}=await MF.api('/district/browse')
   if(session!==account())return
   for(const p of people.filter(p=>p.id!==+bell.dataset.memberKey.split('/')[0]).slice(0,3)){
    const a=link(p.name+(p.headline?' · '+p.headline:''),'/people/'+Number(p.id))
    row.prepend(a)
   }
  }catch{}
 }
}
function dismissed(){try{return !!localStorage.getItem(key())}catch{return true}}
function coachCard(bell){
 if(!one('#v6hub'))return
 const card=make('section','','tf-start tf-box tf-coach'),head=make('div','','tf-line')
 const open=skip=>document.dispatchEvent(new CustomEvent('maxi:preferences',{detail:{skip}}))
 head.append(make('strong','MAXI Coach'),btn('Skip',()=>open(true)))
 card.append(head,make('p','What do you want to do on MAXI? Choose a goal and get three steps you can take today.'),btn('Choose my goal',()=>open(false)))
 bell.after(card)
}
document.addEventListener('maxi:coach-done',()=>{
 const card=one('.tf-coach')
 if(!card)return
 try{if(!dismissed())localStorage.setItem(key(),'1')}catch{}
 card.remove()
})
function welcome(bell,picks=[]){
 let saved=JSON.stringify(picks.map(c=>c[1]))
 const card=make('section','','tf-start tf-box'),head=make('div','','tf-line'),row=make('div','','tf-wrap')
 const close=()=>{try{localStorage.setItem(key(),saved)}catch{}card.remove()}
 head.append(make('strong','Choose shortcuts'),btn('Cancel',close))
 const next=make('div','','tf-wrap'),done=btn('Show my picks',()=>{
  const chosen=choices.filter((_,i)=>row.children[i].getAttribute('aria-pressed')==='true')
  if(!chosen.length){saved='1';return close()}
  saved=JSON.stringify(chosen.map(c=>c[1]))
  try{localStorage.setItem(key(),saved)}catch{}
  head.firstChild.textContent='Start here';head.lastChild.textContent='Done'
  next.append(link('Set up my profile','/profile'),...chosen.map(c=>link(...c)))
  row.replaceWith(next);done.remove()
 })
 choices.forEach((choice)=>{const b=btn(choice[0],()=>b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true')));b.setAttribute('aria-pressed',String(picks.includes(choice)));row.append(b)})
 card.append(head,row,done);bell.after(card)
}
const rank=n=>['Recruit','Regular','Contributor','Veteran','Captain','Legend'][[250,1000,3000,7500,15000].filter(x=>n>=x).length]
async function teams(){
 const host=one('#tf-teams'),session=account()
 if(!host)return
 const out=one('#tf-list'),query=one('#tf-query'),filters=one('#tf-filters')
 try{
 const {items}=await MF.api('/token/community/directory?view=teams')
 if(account()!==session)return
 let view=session&&new URLSearchParams(location.search).get('view')==='mine'?'My teams':'All',weekly=false
 function draw(){
  const rows=items.filter(r=>(view==='All'||(view==='My teams'?r.joined:view==='Recruiting'?r.openings:r.recent))&&[r.symbol,r.asset,r.name,r.mission,r.bio].join(' ').toLowerCase().includes(query.value.toLowerCase().trim()))
  out.replaceChildren()
  for(const r of rows){
   if(!/^\/c\/(token|stuck)\//.test(r.url))continue
   const box=make('article','','tf-box'),line=make('div','','tf-line')
   line.append(link(r.symbol?'$'+r.symbol:r.asset,r.url),make('small',r.size+' member'+(r.size===1?'':'s')))
   box.append(line,link('Led by '+r.name,'/people/'+r.owner),make('p',r.mission||r.bio||r.asset))
   const actions=make('div','','tf-wrap')
   actions.append(link(r.joined?'Open community':'View & join',r.url))
   if(r.openings)actions.append(link(r.openings+' open roles',r.url+'#Recruitment'))
   if(r.recent)actions.append(link(r.recent+' updates this week',r.url+'#Updates'))
   box.append(actions)
   if(r.leaders?.length){
    const d=make('details'),list=make('ol'),switcher=btn('This week',()=>{weekly=!weekly;leaders()})
    function leaders(){
     const field=weekly?'week':'xp';switcher.textContent=weekly?'Show lifetime':'Show this week'
     list.replaceChildren()
     for(const l of [...r.leaders].sort((a,b)=>b[field]-a[field]).slice(0,10)){
      const li=make('li');li.append(link(l.name,'/people/'+l.member),' · '+rank(l.xp)+' · '+l[field]+' XP');list.append(li)
     }
    }
    leaders();d.append(make('summary','Community leaders'),switcher,list,make('small','Public passports only. XP reflects participation since joining.'));box.append(d)
   }
   out.append(box)
  }
  if(!out.childElementCount)out.append(make('p',view==='My teams'?'No teams here yet. Choose All and open a community to join.':'No matching claimed communities yet.'),link('Explore teams on Network','/teams'),link('Find a token in Markets','/markets/'))
 }
 for(const v of ['All','Active this week','Recruiting','My teams']){
  const b=btn(v,()=>{view=v;for(const n of filters.children)n.setAttribute('aria-pressed',String(n===b));draw()})
  b.setAttribute('aria-pressed',String(v===view));filters.append(b)
 }
 query.oninput=draw;draw()
 }catch{out.replaceChildren(make('p','Community listings are unavailable.'),btn('Try again',()=>location.reload()))}
}
let pending=false,last=0
async function missions(){
 const session=account()
 if(!session||pending||document.hidden||Date.now()-last<30000)return
 pending=true;last=Date.now()
 try{
 const r=await MF.api('/shift/activity',{checkPodcast:['/studio/record','/shift'].includes(route())})
 if(account()!==session||!r.tasks)return
 const count=r.tasks.filter(t=>t.done).length
 window.mfDailyActivity=r;window.dispatchEvent(new CustomEvent('mf-activity',{detail:r}))
 window.tfMissionCount=count;const title=one('.tf-mission-link')
 if(title)title.textContent='Missions '+count+'/3'
 const box=one('#missions')
 if(!box)return
 const line=make('div','','tf-line')
 line.append(make('strong',rank(r.xp)+' · '+r.xp+' XP'),link('Spend MAXI Bucks','/bucks/#shop'))
 const rewards=make('div','','dy-rewards')
 box.replaceChildren(rewards,line,make('h2','Daily missions · '+count+'/3'),make('p','+'+r.bucks+' activity Bucks today · Resets at midnight Pacific'))
 for(const t of r.tasks){
  const row=make('div','','tf-line')
  row.classList.add('dy-task');if(t.done)row.classList.add('dy-done');row.append(link(t.label,t.url),make('strong',t.done?'Done':'+'+t.xp+' XP'));box.append(row)
 }
 if(r.flash){
  const special=make('div','','tf-line')
  special.append(link('Flash · '+r.flash.label,r.flash.url),make('strong',r.flash.done?'Done':'+30 XP by '+new Date(r.flash.until).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})))
  box.append(special)
 }
 const track=make('div','','dy-track')
 for(let i=0;i<4;i++)track.append(make('i','',i<r.progress?'filled':''))
 box.append(track)
 box.append(make('p','Weekly challenge · '+Math.min(r.progress||0,4)+'/4 daily sets for 100 XP.'))
 box.append(make('small','Complete all three for 25 extra XP. MAXI+ and verified NFT holders also earn up to 200 activity Bucks per day. Clock-in is separate.'))
 const d=make('details')
 d.append(make('summary','Event, recording and streaming rewards'),make('p','RSVP to a community event, then enter the host code in the first hour for 25 XP once a day. Host a recorded podcast for 15 minutes for 50 XP. A public broadcast earns 50 or 100 XP after 30 or 60 verified live samples, with viewers in at least five. First qualifying session of each type per Pacific day.'))
 box.append(d)
 box.append(link('Pass the Mic · Team challenge','/studio/record/#challenge'))
 }catch{const box=one('#missions');if(box)box.textContent='Missions unavailable. Your existing balance is unchanged by this display.'}
 finally{pending=false}
}
function init(){
 const css=make('link');css.rel='stylesheet';css.href='/daily.css?v=plan3';document.head.append(css)
 accountPanel();mount();teams()
 import('/daily.js?v=return1').then(m=>m.start()).catch(()=>{})
 if(route()==='/shift'&&account()){
  const box=make('section','Checking daily missions…','tf-box');box.id='missions'
  one('#desk .sections')?.after(box)
  if(location.hash!=='#missions')box.hidden=true
  const show=()=>{box.hidden=location.hash!=='#missions';if(!box.hidden)requestAnimationFrame(()=>box.scrollIntoView({block:'start'}))}
  const a=link('Daily missions & XP','/shift/#missions');a.className='tf-show';box.before(a)
  addEventListener('hashchange',show);show()
 }
 let scheduled=false
 new MutationObserver(()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount()})}}).observe(document.body,{childList:true,subtree:true})
 if(account()&&['/','/shift','/studio/record','/creator-studio','/district'].includes(route())){
  if(route()==='/studio/record')addEventListener('mf-recording-finished',()=>setTimeout(()=>{last=0;missions()},1800))
  missions();addEventListener('focus',missions);setInterval(missions,180000)
 }
}
if(document.readyState==='loading'||!window.MF&&document.readyState!=='complete')document.addEventListener('DOMContentLoaded',init);else init()
})()
