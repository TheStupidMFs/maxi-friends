;(()=>{
'use strict'
if(location.origin!=='https://maxifriends.com'||window.top!==window.self)return
const enabled=()=>{try{return sessionStorage.getItem('mf.private.guide.tab')==='on'}catch{return false}}
if(!enabled())return
const $=s=>document.querySelector(s),key='maxi.ux.private.v1',uid=25
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const routes={
 floor:['The Floor','/','Read community posts and join a conversation.'],
 post:['Write a post','/#mx-compose','Share an idea, photo or question with the Floor.'],
 market:['Markets','/markets/','Search for a coin and open its chart.'],
 watch:['Watchlist','/markets/?watchlist=1','Keep your favorite markets together.'],
 alerts:['Price alerts','/markets/?tool=alerts','Choose a coin and a price to watch.'],
 compare:['Compare markets','/markets/?tool=compare','Compare two coins over the same period.'],
 desk:['MAXI Desk','/desk/','Customize your workspace, portfolio and alerts.'],
 portfolio:['Private portfolio','/desk/#portfolio','Add holdings in MAXI Desk. Requires access.'],
 intel:['Market intelligence','/seasons/#markets','See sentiment, public activity and wallet tools.'],
 community:['Community map','/community/#map','Find projects and see who’s involved.'],
 claim:['Claim a community','/markets/','Search by contract, open the chart and choose the community. Public claiming is closed.'],
 network:['Find people','/district/','Open a profile and follow someone you want to hear from.'],
 handshake:['Handshakes','/district/?panel=handshakes','Meet people who reached out to you.'],
 projects:['Projects','/district/#projects','Explore projects and meet collaborators.'],
 work:['Open positions','/work','Find teams looking for help.'],
 tasks:['Bounties','/seasons/#tasks','Find a short task to contribute to.'],
 ideas:['Boiler Room','/boiler/','Test an idea and ask for feedback.'],
 live:['Live','/live/','Find channels and see who is broadcasting.'],
 clips:['Recent clips','/live/#clips','Catch up on highlights from the past week.'],
 studio:['Creator Studio','/creator-studio/','Set up a broadcast or plan your next stream.'],
 audio:['Live audio','/seasons/#audio','Find an audio conversation.'],
 calendar:['Calendar','/calendar','Check upcoming events.'],
 profile:['My profile','/profile','Add a photo, bio or featured work.'],
 inbox:['Inbox','/inbox','Continue a private conversation.'],
 news:['Notifications','/alerts','Review replies, updates and alerts.'],
 clock:['Clock in','/clock-in','Check in for today’s MAXI Bucks.'],
 bank:['MAXI Bucks','/shift/#bank','Review rewards and recent activity.'],
 store:['Profile store','/seasons/#store','Explore badges, colors and nameplates.'],
 hq:['MAXI HQ','/shift/','Open your daily workspace.'],
 bot:['MAXI Bot','/shift/#bot','Open the full bot in MAXI HQ.'],
 plus:['My Membership','/membership/','Check MAXI+ benefits, eligibility and billing.'],
 help:['Help center','/support/','Get help with your account or a feature.']
}
const interests={
 'Markets':['watch','market','alerts','portfolio','compare','intel'],
 'Building':['ideas','projects','community','tasks','claim','network'],
 'Creating':['studio','live','clips','audio','calendar','post'],
 'Finding work':['work','network','tasks','profile','handshake','projects'],
 'Exploring':['community','live','network','market','ideas','post']
}
const tasks=[['profile','Set up your profile'],['network','Follow 3 people'],['market','Watch your first market'],['community','Join a community'],['post','Share a Floor post'],['clock','Clock in once']]
const paths={
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M16 8l-2.5 5.5L8 16l2.5-5.5Z',
 star:'M12 2l3 6.5 7 1-5 5 1 7-6-3.4-6 3.4 1-7-5-5 7-1Z',
 arrow:'M4 12h16m-6-6 6 6-6 6',check:'M5 12l5 5 9-10',close:'M6 6l12 12M6 18 18 6',
 bot:'M12 3v4M4 7h16v12H4ZM8 12v2m8-2v2M1 11v4m22-4v4',
 graph:'M4 3v17h17M7 14l4-5 4 3 6-8',dots:'M5 12h.1M12 12h.1M19 12h.1',
 down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6'
}
const icon=(id,fill=false)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="${fill?'#ffda49':'none'}" stroke="currentColor" stroke-width="${id==='dots'?4:2}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`
const css=`
:host{display:block;box-sizing:border-box;min-width:0;grid-column:1/-1;color:#14203b;font:15px/1.4 system-ui,sans-serif;letter-spacing:normal;--blue:#153fc2;--line:#e1e5ef;--tint:#eff3ff;color-scheme:light;text-align:left}
*{box-sizing:border-box}button,a,input{font:inherit;color:inherit}button,a{display:inline-flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;background:none;border:0;text-decoration:none;font-weight:670;min-height:44px;padding:7px 10px;border-radius:12px;text-align:left;overflow-wrap:anywhere}
a:hover,button:hover{background:#edf1ff;color:var(--blue)}:focus-visible{outline:3px solid #4678fc;outline-offset:2px}svg{width:20px;height:20px;flex:none}
h2,h3,p{margin:0}h2{font-size:23px;letter-spacing:-.8px;line-height:1.14}h3{font-size:17px;letter-spacing:-.3px}p,small{color:#52617b}small{display:block;font-weight:450;font-size:13px;line-height:1.4}p{font-size:14px}
.row,.spread{display:flex;align-items:center;gap:8px;min-width:0}.spread{justify-content:space-between}.grow{flex:1;min-width:0}.wrap{display:flex;flex-wrap:wrap;gap:7px}
.box{margin:10px 0 14px;border-radius:18px;border:1px solid #dce2f1;background:white;overflow:hidden;box-shadow:0 3px 12px #11256208}
.top{background:linear-gradient(110deg,#f3f7ff,#fff9e9);padding:10px 13px}.top b{font-size:17px;letter-spacing:-.5px}
.mark{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:#1641c8;color:white;flex:none;transform:rotate(-5deg)}.mark svg{width:25px;height:25px}
.tag{font-size:10px;letter-spacing:1.4px;font-weight:800;text-transform:uppercase;color:#2448a3}
.cta,.cta:hover{background:var(--blue);color:white}.cta:hover{background:#102f91}.soft,.pill{background:var(--tint);color:var(--blue)}.pill{font-size:13px;min-height:40px;padding:7px 12px;border:1px solid transparent;border-radius:24px}
button[aria-pressed=true].pill{color:#132345;background:#ffeb97;border-color:#ebcb49}.back svg{transform:rotate(180deg)}.square{width:44px;flex:none;padding:0}.text{color:var(--blue);padding:5px 2px;font-size:14px}
.pad{padding:14px 16px}.line{border-top:1px solid var(--line)}.item{display:flex;width:100%;justify-content:space-between;padding:10px 3px;gap:12px}.item small{margin-top:3px}
.block{display:block;min-width:0;overflow-wrap:anywhere}.bar{height:6px;display:flex;gap:4px;margin:9px 0 5px}.bar i{background:#e5e9f2;flex:1;border-radius:5px}.bar .on{background:#2250da}
dialog{border:0;padding:0;width:min(510px,calc(100vw - 20px));max-width:none;max-height:90dvh;border-radius:23px;color:inherit;background:white;overflow:auto;overscroll-behavior:contain;box-shadow:0 20px 100px #07163333}
dialog::backdrop{background:#0e193464;backdrop-filter:blur(4px)}
.head{position:sticky;top:0;background:white;padding:15px 17px 11px;border-bottom:1px solid var(--line);z-index:1}
.body{padding:0 18px max(20px,env(safe-area-inset-bottom))}.section{margin-top:18px}.section>h3{margin:0 0 7px}.section>p{margin:5px 0 12px}.tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.tile{background:#f3f5fb;padding:12px;border-radius:14px}.tile b{display:block;font-size:21px}
input{width:100%;min-width:0;min-height:47px;background:#f6f8fc;border:1px solid #cdd4e5;border-radius:13px;padding:10px 12px;font-size:16px}.spot{background:#fff7d6;border-radius:16px;padding:14px}.spot p{color:#54441d}
.task{justify-content:start;width:100%;padding-left:2px}.round{border-radius:100%;border:1px solid #b4bfd7;width:24px;height:24px;display:grid;place-items:center;flex:none}.done{background:#e2f5ed;color:#137354;border:0}.done svg{width:16px}
.chips{display:flex;overflow-x:auto;gap:6px;scrollbar-width:thin;padding:3px}.chips>*{flex:none}.tiny{font-size:13px}.muted{font-weight:500;color:#5a6984}
.hint{margin:8px 0;padding:8px 11px;border:1px solid #dbe3fd;background:#f6f8ff;border-radius:16px}.hint a{color:var(--blue);padding:4px;justify-content:start}
.min{margin:6px 0}.botbox{background:#eff4ff;padding:12px;border-radius:15px}.botbox p{color:#243b7a}.word{overflow-wrap:anywhere}.badge{border-radius:22px;background:#ffe57c;padding:6px 11px;color:#463200;font-weight:750;display:inline-flex;align-items:center;gap:6px}
@media(max-width:540px){dialog{width:100%;max-height:89dvh;margin:auto 0 0;border-radius:22px 22px 0 0}.box{margin:8px 0}.pad{padding:10px 12px}.top{padding:8px 10px}.top b{font-size:16px}.row,.spread{gap:5px}.pill{min-height:44px}.head{padding:12px}.body{padding-inline:14px}h2{font-size:21px}}
@media(forced-colors:active){.on,.done{border:2px solid currentColor}}`

Object.assign(routes,{
 career:['My progress','/career','Check your streak and clock-in history.'],
 circles:['Circles','/community/#circles','Meet groups with shared interests.'],
 calls:['Convictions','/community/#calls','Track market calls.'],
 board:['Boardroom','/boardroom/','Discuss proposals.'],
 wallet:['Wallet & access','/wallet','Review wallet connections.'],
 season:['MAXI Seasons','/seasons/','See seasonal activities.'],
 wrapped:['MAXI Wrapped','/community/#wrapped','Review your highlights.'],
 coffee:['MAXI Coffee','/coffee/','See the coffee project.'],
 chat:['Holder chat','/holder-chat','Join the conversation for holders.']
})
const ids=Object.keys(routes), uniq=a=>[...new Set(a)], now=()=>Date.now()
const blank=()=>({likes:[],pins:[],recent:[],done:[],mute:[],events:[],start:now(),seen:0})
let s,session,pending=false,home,menu,root,dlg,view,prev,info={},url='',offline=false,query='',answer='',lastTry=0
function read(){
 try{
 const v=JSON.parse(localStorage.getItem(key))
 if(v&&['likes','pins','recent','done','mute','events'].every(k=>Array.isArray(v[k]))){
 v.likes=v.likes.filter(k=>Object.hasOwn(interests,k))
 for(const k of ['pins','recent','done'])v[k]=v[k].filter(id=>ids.includes(id))
 return {...blank(),...v}
 }
 }catch{}
 return blank()
}
function save(){try{localStorage.setItem(key,JSON.stringify(s));offline=false}catch{offline=true}}
function log(type,id=''){
 if(!s.paused)s.events=[...s.events.slice(-499),[now(),type,id,matchMedia('(max-width:760px)').matches?'mobile':'desktop']]
 save()
}
function valid(){return enabled()&&!!session&&window.MF?.token?.()===session}
function drop(){
 home?.remove();menu?.remove();root?.remove()
 home=menu=root=dlg=session=s=null;info={};query=answer=url='';lastTry=0
}
const btn=(action,label,cls='soft',extra='')=>`<button type="button" class="${cls}" data-do="${action}" ${extra}>${label}</button>`
const link=(id,label=routes[id][0],cls='pill')=>`<a href="${routes[id][1]}" data-go="${id}" class="${cls}">${label}</a>`
const chips=list=>`<div class="chips">${uniq(list).map(id=>link(id)).join('')}</div>`
const section=(name,body)=>`<section class="section"><h3>${name}</h3>${body}</section>`
const picks=()=>{
 const lists=(s.likes.length?s.likes:['Exploring']).map(k=>interests[k])
 return uniq(lists[0].flatMap((_,i)=>lists.map(group=>group[i])))
}
const next=()=>tasks.find(([id])=>!s.done.includes(id))
const progress=()=>tasks.filter(([id])=>s.done.includes(id)).length
const medal=()=>`<span class="badge">${icon('star',true)} Floor regular · preview badge</span>`
const track=()=>`<div class="bar">${tasks.map(([id])=>`<i class="${s.done.includes(id)?'on':''}"></i>`).join('')}</div>`
const mark=`<span class="mark">${icon('compass')}</span>`
function context(){
 const p=location.pathname.split('/')[1]
 return ({markets:info.watched?['alerts','Watching a market? Set a price alert.']:['watch','Keep a market handy in your watchlist.'],
 live:$('.live-main .standby:not(.loading)')?['clips','Between streams? Catch recent clips.']:['calendar','See what’s coming up.'],
 district:['work','Looking for a team? See open roles.'],profile:['store','Explore profile badges and colors.'],
 desk:['market','Find a market to track.'],c:['calendar','Explore upcoming events.'],community:['network','Meet people behind the projects.'],
 membership:['desk','See what’s in MAXI Desk.'],shift:['bank','Check your MAXI Bucks history.'],seasons:['calls','Review your market calls.'],
 work:['profile','Update your profile before applying.'],boiler:['projects','See what people are building.']})[p]
}
function digest(){
 if(info.loading)return '<p role="status">Checking your updates…</p>'
 const n=info.notes?.filter(x=>!x.readAt&&(!prev||Date.parse(String(x.createdAt).replace(' ','T').replace(/(T\d+:\d+:\d+)$/, '$1Z'))>prev))
 const out=[]
 if(n?.length)out.push(link('news',esc(n[0].title||'New notification')+(n.length>1?` · +${n.length-1} more`:'')+icon('arrow'),'text'))
 if(info.watched)out.push(link('watch',`${info.watched} on your watchlist ${icon('arrow')}`,'text'))
 if(info.active===false)out.push(link('clock','Clock in for today '+icon('arrow'),'text'))
 return `<div class="tag">${prev?'Since your last visit':'Your snapshot'}</div>${out.join('<br>')||'<p class="min">'+(n?'No new unread updates.':'Updates unavailable.')+'</p>'}${info.failed?'<small>Some updates couldn’t load. Refresh to retry.</small>':''}`
}
function paint(){
 if(!valid())return
 const t=next(),p=location.pathname,ctx=context()
 const mini=btn('guide',icon('compass')+' My guide','soft')
 const welcome=`<div class="spread top"><div class="row">${mark}<div><div class="tag">Private preview</div><b>My Floor</b></div></div>${btn('guide','Explore '+icon('search'),'cta')}${btn('fold',icon(s.fold?'down':'up'),'square',`aria-label="${s.fold?'Expand':'Collapse'} My Floor"`)}</div>`
 if(home)home.shadowRoot.innerHTML=`<style>${css}</style>`+(p==='/'?`<div class="box">${welcome}${s.fold?'':`<div class="pad">${!s.likes.length&&!s.skip?`<h3>What brings you here?</h3><p class="min">Pick a few interests to shape your shortcuts.</p><div class="row">${btn('setup','Choose interests','cta')}${btn('skip','Maybe later','text')}</div>`:digest()}${chips([...s.pins,...picks()].slice(0,8))}</div>${s.hide?'':`<div class="line pad">${t?`<div class="spread"><div class="grow"><small>Getting started · ${progress()} of 6</small>${track()}</div>${btn('steps','View steps','text')}</div>${link(t[0],t[1]+icon('arrow'),'text')}`:medal()}</div>`}`}</div>`:
 `<div class="spread hint">${mini}${ctx&&!s.mute.includes(ctx[0])?link(...ctx,'grow tiny')+btn('mute:'+ctx[0],icon('close'),'square','aria-label="Dismiss suggestion"'):''}</div>`)
 if(menu)menu.shadowRoot.innerHTML=`<style>${css}</style><div class="pad"><div class="wrap">${mini} ${btn('bot',icon('bot')+' Ask MAXI','soft')}</div>${chips(s.pins)}</div>`
}
const aliases=[
 [/claim|ownership|verify.*token/i,'claim'],[/job|hir|position|find work/i,'work'],[/alert|price target/i,'alerts'],[/watchlist|watch a|track a/i,'watch'],[/follow|people|friend/i,'network'],[/clock|check in/i,'clock'],[/bucks|reward/i,'bank'],[/upgrade|billing|subscription|maxi\+|cancel/i,'plus'],[/holding|portfolio/i,'portfolio'],[/go live|broadcast|stream myself/i,'studio'],[/post|share an idea/i,'post'],[/community|communities/i,'community'],[/badge|nameplate/i,'store'],[/profile|bio|avatar/i,'profile'],[/idea|feedback/i,'ideas'],[/event|schedule/i,'calendar'],[/chart|coin|token/i,'market']]
function matches(q){
 q=q.trim().toLowerCase()
 if(!q)return uniq([...s.pins,...picks(),...ids])
 return uniq([...aliases.filter(([r])=>r.test(q)).map(x=>x[1]),...ids.filter(k=>(k+' '+routes[k].join(' ')).toLowerCase().includes(q))])
}
function results(){
 return matches(query).map(k=>`<div class="row line">${link(k,`<span class="block">${routes[k][0]}<small>${routes[k][2]}</small></span>`,'grow item')}${btn('pin:'+k,icon('star',s.pins.includes(k)),'square',`aria-label="Pin ${routes[k][0]}" aria-pressed="${s.pins.includes(k)}"`)}</div>`).join('')||'<p class="min">No match. Try “jobs”, “alerts” or “profile”.</p>'+link('help')
}


function stats(){
 const e=s.events.filter(Array.isArray),count=t=>e.filter(x=>x[1]===t).length,first=e.find(x=>['pin','done','interest','open'].includes(x[1]))
 const days=new Set(e.filter(x=>x[1]==='visit').map(x=>Math.floor(x[0]/86400000)))
 const day=Math.floor(s.start/86400000)
 const returned=n=>days.has(day+n)?'Yes':Math.floor(now()/86400000)<=day+n?'Pending':'No visit logged'
 const metrics=[
 ['First guide action',first?Math.max(0,Math.round((first[0]-s.start)/1000))+'s':'—'],
 ['Steps complete',progress()+'/6'],['Days visited',new Set(e.filter(x=>x[1]==='visit').map(x=>new Date(x[0]).toDateString())).size],
 ['Features opened',new Set(e.filter(x=>x[1]==='open').map(x=>x[2])).size],
 ['Next day · UTC',returned(1)],['Day 7 · UTC',returned(7)],['Load errors',count('error')],['Suggestions hidden',count('mute')]]
 return `<p>Last 500 guide events on this browser. No questions or account content saved in this report.</p><div class="tiles">${metrics.map(([k,v])=>`<div class="tile"><small>${k}</small><b>${v}</b></div>`).join('')}</div>`+
 section('Guide clicks and page visits',['plus','claim'].map(k=>`<p>${routes[k][0]} · ${e.filter(x=>x[1]==='open'&&x[2]===k).length} clicks · ${count(k)} visits</p>`).join('')+'<small>Independent counts. Visits include direct arrivals. No payments tracked.</small>')+
 section('Activity', ['mobile','desktop'].map(k=>`<p>${k} width · ${e.filter(x=>x[3]===k).length} events</p>`).join('')+ids.filter(k=>e.some(x=>x[1]==='open'&&x[2]===k)).map(k=>`<small>${routes[k][0]} · ${e.filter(x=>x[1]==='open'&&x[2]===k).length}</small>`).join(''))+
 `<div class="wrap section">${btn('pause',s.paused?'Resume metrics':'Pause metrics')}${btn('reset','Reset preview…')}</div>`
}
const titles={guide:'My guide',setup:'Choose interests',steps:'Getting started',bot:'Ask MAXI Bot',usage:'Private activity',reset:'Reset preview?'}
function render(page){
 const old=dlg.shadowRoot||root.shadowRoot,focus=old.activeElement?.dataset.do,scroll=dlg.scrollTop
 const same=page===view&&dlg.open
 view=page
 let body=''
 if(page==='guide')body=`<input type="search" placeholder="Search features or try “jobs”" aria-label="Find features" maxlength="80" value="${esc(query)}"><div class="chips">${btn('bot',icon('bot')+' Ask MAXI','pill')}${btn('steps','Steps '+progress()+'/6','pill')}${btn('setup','Interests','pill')}${btn('usage','Activity','pill')}</div><a class="text" href="/member-test/">Test membership levels</a><div></div>`+
 (s.pins.length?section('Pinned',chips(s.pins)):'')+(s.recent.length?section('Recent',chips(s.recent)):'')+
 section('Discover','<small>Star a feature to pin it here.</small><div id="matches">'+results()+'</div>')
 if(page==='setup')body=`<p>Pick as many as you like. This changes your local shortcuts.</p><div class="wrap">${Object.keys(interests).map(k=>btn('like:'+k,(s.likes.includes(k)?icon('check'):'')+k,'pill',`aria-pressed="${s.likes.includes(k)}"`)).join('')}</div>`+section('Your shortcuts',chips(picks()))+`<div class="wrap section">${btn('finish','Done','cta')}${btn('skip','Skip','text')}</div>`
 if(page==='steps')body=`<p>${progress()} of 6 complete. We check available activity on the Floor. You can also mark steps yourself.</p>${track()}${next()?'':medal()}`+tasks.map(([k,label])=>`<div class="row line">${btn('done:'+k,`<span class="round ${s.done.includes(k)?'done':''}">${s.done.includes(k)?icon('check'):''}</span>${label}`,'grow task',`aria-pressed="${s.done.includes(k)}"`)}${link(k,'Open','text')}</div>`).join('')+btn('hide',s.hide?'Show on Floor':'Hide on Floor')+'<small class="min">The badge stays in this preview.</small>'
 if(page==='bot')body=`<p>Ask where to find something. This local guide matches phrases to site features.</p><form class="row"><input required maxlength="120" aria-label="Question" placeholder="How do I find work?"><button class="cta">Ask</button></form><div class="wrap min">${['How do I claim a token?','Set a price alert','How do I go live?'].map(q=>btn('ask:'+q,q,'pill')).join('')}</div><div aria-live="polite" id="answer">${answer}</div>`+section('More questions?',link('bot','Open full MAXI Bot '+icon('arrow'),'text'))
 if(page==='usage')body=stats()
 if(page==='reset')body='<p>Clear your guide preferences, progress and activity on this browser? Your Maxi Friends account stays unchanged.</p>'+btn('erase','Clear local preview','cta')
 dlg.innerHTML=`<div class="head spread">${page==='guide'?mark:btn('guide',icon('arrow'),'square back','aria-label="Back to guide"')}<div class="grow"><div class="tag">Private preview</div><h2>${titles[page]}</h2></div>${btn('close',icon('close'),'square','aria-label="Close"')}</div><div class="body"><div class="section">${body}</div><small class="section">${offline?'Browser storage unavailable. Changes may be temporary.':'Preferences stay on this browser.'} Site actions are real.</small><a href="/?myguide=0" class="text">Exit preview</a></div>`
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=same?scroll:0
 const target=same&&[...dlg.querySelectorAll('button')].find(x=>x.dataset.do===focus)
 ;(target||dlg.querySelector('input')||dlg.querySelector('[data-do="close"]')).focus({preventScroll:true})
}
function ask(q){
 const k=matches(q)[0]
 answer=`<div class="botbox">${k&&q.trim()?`<h3>${routes[k][0]}</h3><p>${routes[k][2]}</p>${link(k,'Open '+routes[k][0]+icon('arrow'),'text')}`:'Try asking about a market, a job or your profile.'}</div>`
 dlg.querySelector('#answer').innerHTML=answer
 log('ask',k||'')
}
function click(e){
 const el=e.target.closest('[data-do],[data-go]')
 if(!el)return
 if(!valid()){e.preventDefault();drop();return}
 const k=el.dataset.go
 if(k){
 s.recent=uniq([k,...s.recent]).slice(0,6);log('open',k);dlg.close()
 if(menu?.parentElement?.open)menu.parentElement.close()
 if(k==='post'&&location.pathname==='/'&&$('.floor-composer textarea')){
 e.preventDefault()
 $('.floor-composer textarea').focus()
 }
 return
 }
 const [a,id]=el.dataset.do.split(':')
 const toggle=(key,v)=>s[key]=s[key].includes(v)?s[key].filter(x=>x!==v):[...s[key],v]
 if(Object.hasOwn(titles,a)){query='';log('panel',a);render(a);return}
 if(a==='close'){dlg.close();return}
 if(a==='ask'){ask(id);return}
 if(a==='pin')toggle('pins',id)
 if(a==='done')toggle('done',id)
 if(a==='like'){toggle('likes',id);s.skip=false}
 if(a==='pause')s.paused=!s.paused
 if(a==='hide')s.hide=!s.hide
 if(a==='fold')s.fold=!s.fold
 if(a==='mute')toggle('mute',id)
 if(a==='skip')s.skip=true
 if(a==='erase'){s=blank();answer=query='';prev=0;try{localStorage.removeItem(key)}catch{};dlg.close();paint();return}
 log(a==='like'?'interest':a,id)
 paint()
 if(['finish','skip'].includes(a))dlg.close()
 else if(dlg.open)render(view)
}
function host(){
 const node=document.createElement('div')
 node.dataset.maxiPreview=''
 const shadow=node.attachShadow({mode:'open'})
 shadow.addEventListener('click',click)
 shadow.addEventListener('input',e=>{if(e.target.type==='search'){query=e.target.value;dlg.querySelector('#matches').innerHTML=results()}})
 shadow.addEventListener('submit',e=>{e.preventDefault();ask(e.target.querySelector('input').value)})
 return node
}
async function snapshot(){
 const ref=s
 info={loading:true};paint()
 const get=path=>MF.api(path).catch(()=>null)
 const [shift,watch,profile,passport,notes]=await Promise.all(['/shift/state','/market/watchlist','/discovery/profile?employeeId='+uid,'/token/community/directory?view=passport&member='+uid,'/notifications'].map(get))
 if(!valid()||s!==ref)return
 info={watched:watch?.symbols?.length||watch?.items?.length||0,notes:notes?.items,active:shift?.active,failed:![shift,watch,profile,passport,notes].every(Boolean)}
 if(info.failed)log('error')
 const checks=[profile?.profile?.bio?.trim(),profile?.followingCount>=3,info.watched,passport?.items?.length,profile?.posts?.length,shift?.total>0||shift?.active]
 checks.forEach((ok,i)=>{if(ok&&!s.done.includes(tasks[i][0]))s.done.push(tasks[i][0])})
 if(notes&&(!prev||now()-prev>30*60000))s.seen=now()
 save();paint()
}
function mount(){
 if(!valid())return
 let changed=false
 if(!root){
 root=host();document.body.append(root)
 root.shadowRoot.innerHTML=`<style>${css}</style><dialog aria-label="Private Maxi Friends guide"></dialog>`
 dlg=root.shadowRoot.querySelector('dialog')
 dlg.addEventListener('close',()=>{query=answer=''})
 }
 const parent=$('dialog.mf-menu')
 if(parent&&!menu?.isConnected){
 menu=host();parent.querySelector(':scope > form')?.after(menu)
 if(!menu.isConnected)parent.prepend(menu)
 changed=true
 }
 const floor=location.pathname==='/'
 const main=floor?$('.floor-main'):$('main.markets-shell,main.live-shell,main#desk,main#community,main')
 if(url!==location.href){
 url=location.href;home?.remove();changed=true;log('visit')
 if(location.pathname.startsWith('/membership'))log('plus')
 if(location.pathname.startsWith('/c/')&&new URLSearchParams(location.search).get('claim')==='1')log('claim')
 if(floor)snapshot()
 if(location.hash==='#mx-compose'&&floor)$('.floor-composer textarea')?.focus()
 }
 if(main&&!home?.isConnected&&(floor||context())){
 home=host()
 const daily=floor&&main.querySelector(':scope > .bell')
 if(daily)daily.after(home)
 else main.prepend(home)
 changed=true
 }
 const signature=context()?.join('|')
 if(home&&home.dataset.ctx!==(signature||'')){home.dataset.ctx=signature||'';changed=true}
 if(changed)paint()
}
async function tick(){
 if(session&&!valid()){drop();sessionStorage.removeItem('mf.private.guide.tab')}
 if(session){
 if(!document.hidden)mount()
 return
}
 if(!enabled()||pending||document.hidden||!window.MF?.token?.()||!MF.api||now()-lastTry<30000)return
 const token=MF.token();pending=true;lastTry=now()
 try{
 const g=await MF.api('/token/stuck/profile')
 if(!enabled()||MF.token()!==token)return
 if(g?.tester!==true||g.viewer!==uid){sessionStorage.removeItem('mf.private.guide.tab');return}
 session=token;s=read();prev=s.seen;mount()
 }catch{}finally{pending=false}
}
addEventListener('storage',e=>{if(session&&!valid()){drop();sessionStorage.removeItem('mf.private.guide.tab')}else if(e.key===key&&session){s=read();paint()}})
addEventListener('pagehide',drop)
addEventListener('pageshow',tick)
setInterval(tick,1000);tick()

})()
