// Shared navigation and discovery. Private results live only in the open dialog.
(()=>{
'use strict'
const $=s=>document.querySelector(s)
const path=()=>location.pathname.replace(/\/$/,'')||'/'
const el=(tag,cls,label)=>{const n=document.createElement(tag);n.className=cls;if(label)n.textContent=label;return n}
const link=(label,url)=>{const a=el('a','v-link',label);a.href=url;return a}
const btn=(text,fn)=>{const b=el('button','v-button',text);b.type='button';b.onclick=fn;return b}
const tools=[
 ['Creator shop','/bucks/#creator-shop','marketplace sell buy guide template unlock custom service'],
 ['Tip a creator','/bucks/','tip gifts send MAXI Bucks rewards'],
 ['Promote a post','/bucks/#promote','creator spotlight promotion stream community'],
 ['My matches','/district/#matches','opportunities work creator radar digest'],
 ['Clip desk','/studio/#clips','video clips captions hooks transcript timecode'],
 ['Community challenges','/seasons/#tasks','sponsor prize back bounty contribute'],
 ['The Floor','/','post timeline feed'],['Communities','/communities/','teams find join claimed tokens'],['Daily missions','/shift/#missions','XP ranks MAXI Bucks'],['Network','/district/','people skills quick find'],['Opportunities','/district/#jobs','work hiring talent bounties'],['Projects','/district/#build','ideas teams collaborators'],['My Network','/district/#projects','handshakes saved pitches connections'],['Markets','/markets/','charts prices compare tokens'],['Watchlist','/markets/?watchlist=1','coins'],['Broadcast live','/creator-studio/','OBS streaming'],['Live channels','/live/','shows'],['Clips','/live/#clips','highlights'],['Audio rooms','/seasons/#audio','live voice'],['My Brand','/studio/','brand tools templates content pack design graphic'],['Record a podcast','/studio/record/','video MAXI Studio'],['Recording library','/studio/record/#recent','episodes drafts'],['Brand kit','/studio/#brand','logo'],['Planner','/studio/#week','schedule'],['Dashboard','/desk/','analytics briefing'],['My membership','/membership/','maxi+ subscription plan'],['Rewards & businesses','/shift/','businesses rewards clock in'],['My progress','/career','bucks streak badges'],['Calendar','/calendar','events'],['Messages','/inbox','inbox chat'],['Notifications','/alerts','updates'],['Account & access','/wallet','wallet settings sign in'],['My profile','/profile','portfolio'],['Support','/support/','help tickets'],['Billing & refunds','/billing/','cancel'],['Boiler Room','/boiler/','pitch feedback'],['Radar','/community/','interests'],['Circles','/community/#circles','groups'],['Seasons','/seasons/','points leaderboard'],['MAXI Coffee','/coffee/','notify']]
const dlg=el('dialog','v-finder')
dlg.setAttribute('aria-label','Search Maxi Friends')
const form=el('form','v-query'),input=el('input','v-input'),tabs=el('div','v-tabs'),out=el('div','v-results')
input.type='search';input.maxLength=60;input.placeholder='Search Maxi Friends';input.setAttribute('aria-label',input.placeholder)
const go=btn('Search',null);go.type='submit'
form.append(input,go,btn('Close',()=>dlg.close()))
out.setAttribute('aria-live','polite')
dlg.append(form,tabs,out);document.body.append(dlg)
let section='All',seq=0,delay,session
const categories=['All','People','Posts','Markets','Projects','Jobs','Live','Tools']
function result(title,meta,href){
 const a=link('',href);a.append(el('b','',String(title||'View').slice(0,100)),el('small','',String(meta||'').slice(0,120)));return a
}
function search(){
 clearTimeout(delay)
 const q=input.value.trim(),key=q.toLowerCase(),v=++seq,all=section==='All'
 const show=k=>all||section===k
 const matches=(...s)=>s.join(' ').toLowerCase().includes(key)
 for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===section))
 out.replaceChildren()
 function group(name,rows){
  if(!rows.length)return
  out.append(el('h3','',name),...rows.slice(0,all?4:24))
 }
 if(!q){
  group('Start here',tools.filter((_,i)=>[1,5,12,13].includes(i)).map(([t,u,m])=>result(t,m,u)))
  if(section==='Tools')group('All tools',tools.map(([t,u,m])=>result(t,m,u)))
  else if(!all)out.prepend(el('p','','Type a keyword to search '+section.toLowerCase()+'.'))
  return
 }
 const pages=tools.filter(([t,u,m])=>matches(t,m)).map(([t,u,m])=>result(t,m,u))
 if(show('Tools'))group('Tools',pages)
 if(show('Markets'))group('Markets',[result('Look up '+q,'Search tokens and contracts in Markets','/markets/?search='+encodeURIComponent(q))])
 const more='/district/#discover?q='+encodeURIComponent(q)
 if(!window.MF){out.append(result('Search Network','People, projects and jobs',more));return}
 const pending=el('p','','Searching…');out.append(pending)
 delay=setTimeout(async()=>{
  const read=p=>window.MF.api(p)
  const [dir,board,posts,live]=await Promise.allSettled([
    show('People')||show('Jobs')?read('/district/browse?q='+encodeURIComponent(q)):null,
    show('Projects')?read('/boardroom/browse?kind=project&q='+encodeURIComponent(q)):null,
    show('Posts')?read('/floor/posts?limit=60'):null,show('Live')?read('/stream/channels'):null])
  if(v!==seq||!dlg.open)return
  if(session!==window.MF.token()){dlg.close();return}
  pending.remove()
  const rows=x=>Array.isArray(x)?x:[]
  if(show('People'))group('People',rows(dir.value?.people).map(p=>result(p.name,p.headline||p.specialty||p.skills,'/people/'+Number(p.id))))
  group('Recent posts',rows(posts.value?.posts||posts.value?.items).filter(p=>matches(p.body,p.author,p.username)).map(p=>result(p.body,p.author||'View post','/?post='+Number(p.id))))
  group('Projects',rows(board.value?.items).map(p=>result(p.title,p.tag,'/boiler/?id='+Number(p.id))))
  if(show('Jobs'))group('Jobs',rows(dir.value?.jobs).map(j=>result(j.title,j.project,'/work/'+Number(j.id))))
  group('Live channels',rows(live.value?.channels).filter(c=>c.uid&&c.enabled!==false&&c.inputState!=='disabled'&&matches(c.displayName,c.title,c.category)).map(c=>result(c.displayName,c.title||c.category,'/live/?channel='+encodeURIComponent(c.uid))))
  if(!out.childElementCount)out.append(el('p','','No matches. Try another keyword.'))
  if([dir,board,posts,live].some(r=>r.status==='rejected'))out.append(el('p','','Some results are unavailable. Search again to retry.'))
  if(all)out.append(result('See Network results','Include businesses and spaces',more))
 },350)
}
for(const k of categories)tabs.append(btn(k,()=>{section=k;search()}))
input.oninput=search
form.onsubmit=e=>{e.preventDefault();search()}
dlg.onclose=()=>{seq++;clearTimeout(delay);input.value='';out.replaceChildren()}
function open(q=''){
 if(document.querySelector('dialog[open]'))return
 section='All';session=window.MF?.token();input.value=q;dlg.showModal();input.focus();search()
}
addEventListener('pagehide',()=>dlg.close())
addEventListener('storage',()=>{if(dlg.open&&session!==window.MF?.token())dlg.close()})
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!e.altKey){e.preventDefault();open()}})
document.addEventListener('submit',e=>{
 if(!e.target.matches('.global-search form.search,.mx-search'))return
 e.preventDefault();e.stopPropagation();open(e.target.querySelector('input').value)
},true)
function links(node,items,heading){
 if(!node)return
 const bar=el('div','v-paths');bar.setAttribute('role','navigation');bar.setAttribute('aria-label',heading)
 for(const [t,u] of items)bar.append(link(t,u))
 node.after(bar)
}
function init(){
 const p=path()
 const box=$('.mx-search input')
 if(box){box.placeholder='Search Maxi Friends';box.setAttribute('aria-label',box.placeholder)}
 const menu=$('.mx-links'),launcher=btn('Search',()=>open())
 launcher.classList.add('v-launch');launcher.title='Search Maxi Friends (Ctrl or Command + K)'
 if(menu&&!box)menu.prepend(launcher)
 if(!box&&$('.mx-title')){const mobile=btn('Search',()=>open());mobile.classList.add('v-mobile');$('.mx-title').after(mobile)}
 if(p==='/district'){
  links($('#net-tabs'),[], 'Related tools')
  const related=()=>{const bar=$('#net-tabs + .v-paths');bar.replaceChildren()
   const sets={jobs:[['Bounties','/seasons/#tasks'],['My applications','/work?tab=desk']],projects:[['Circles','/community/#circles'],['Teams','/teams']],build:[['Saved ideas','/boiler/?saved=1'],['My listings','/boardroom/?kind=mine']],home:[['Find a team','/communities/'],['Quick Find','/quick-find'],['Interests','/community/'],['Find talent','#talent']]}
   for(const x of sets[location.hash.slice(1).split('?')[0]]||(!location.hash?sets.home:[]))bar.append(link(...x))
  };related();addEventListener('hashchange',related)
 }
 if(p==='/markets')links($('.market-title')?.closest('.markets-hero'),[['Convictions','/community/#calls'],['Price alerts','/community/#alerts'],['Watchlist','/markets/?watchlist=1']],'Market shortcuts')
 if(p==='/live'){
  const gallery=$('#clips .clips-grid')
  if(gallery){
   const pick=btn('Play a highlight',()=>{
    const cards=gallery.querySelectorAll('article button')
    if(cards.length)cards[Math.floor(Math.random()*cards.length)].click()
   })
   pick.classList.add('v-highlight')
   const update=()=>{
    const tune=$('#stage .standby .tune')
    if(tune&&gallery.querySelector('article button')){
     if(!tune.contains(pick))tune.prepend(pick)
    }else pick.remove()
   }
   const observer=new MutationObserver(update)
   for(const target of [gallery,$('#stage')])observer.observe(target,{childList:true,subtree:true})
   update()
  }
  links($('.broadcast-bar'),[['Audio rooms','/seasons/#audio'],['Calendar','/calendar'],['Podcast','/studio/record/'],['Promote a stream','/studio/?design=live']],'More ways to join')
  const guide=$('#guide'),clips=$('#clips')
  if(guide&&clips){
   const order=()=>{const upcoming=guide.querySelector('.channel-row'),quiet=$('#stage .standby')
    if(quiet&&upcoming&&!clips.querySelector('.clips-grid a,.clips-grid video,.clips-grid button')&&guide.previousElementSibling===clips)clips.before(guide)}
   new MutationObserver(order).observe(guide,{childList:true,subtree:true});order()
  }
 }
 if(p==='/creator-studio'){
  const grid=$('.studio-grid')
  if(grid){
   const checklist=el('details','v-check');checklist.append(el('summary','','Before going live'))
   for(const task of ['Check camera and microphone in OBS','Confirm title and category','Check the preview and audio','Choose whether to save this broadcast']){
    const label=el('label',''),c=el('input','');c.type='checkbox';label.append(c,document.createTextNode(task));checklist.append(label)
   }
   checklist.append(link('Set up Google Drive before streaming','/creator-studio/drive/'));grid.before(checklist)
   const sync=()=>checklist.hidden=grid.hidden;new MutationObserver(sync).observe(grid,{attributes:true,attributeFilter:['hidden']});sync()
  }
 }
 if(p==='/desk')links($('.topline'),[['Create a post','/studio/'],['My week','/studio/#week'],['Collaborations','/district/#projects'],['Upcoming events','/calendar']],'Workspace')
 if(p==='/membership'){
  const here=$('#membership .top')
  links(here,[['Account & sign-ins','/wallet'],['Rewards history','/career'],['Billing help','/billing/']],'Membership tools')
  if(here&&window.MF?.token()){
   const usage=el('details','v-check')
   usage.append(el('summary','','Studio usage this month'))
   const body=el('div','v-board')
   here.nextElementSibling.after(usage);usage.append(body)
   const owner=window.MF.token()
   usage.ontoggle=async()=>{
    if(!usage.open||owner!==window.MF.token())return
    body.textContent='Checking usage…'
    const [design,audio]=await Promise.allSettled([window.MF.api('/desk/studio'),window.MF.api('/desk/podcast',{action:'home'})])
    if(owner!==window.MF.token())return
    body.replaceChildren()
    for(const [label,url,left,max,unit] of [
     ['Design tools','/studio/',design.value?.limit-design.value?.used,design.value?.limit,'packs'],
     ['Recording','/studio/record/',Math.ceil(audio.value?.left/60000),60,'minutes']
    ]){
     const card=el('div','');card.append(link(label,url))
     if(Number.isFinite(left)&&Number.isFinite(max)&&max>0){
      const meter=el('progress','');meter.max=max;meter.value=Math.max(0,left);meter.setAttribute('aria-label',label+' remaining')
      card.append(el('p','',Math.max(0,left)+' of '+max+' '+unit+' left'),meter)
     }else card.append(el('p','','Open Studio to check access.'))
     body.append(card)
    }
   }
  }
 }
 if(p==='/shift')$('.v-hq')?.addEventListener('click',e=>{if(e.target.closest('a'))$('.v-hq').open=false})
 if(p==='/community'||p==='/seasons'){
  const nav=$('#sections')
  if(nav){
   const more=btn('More sections',()=>{nav.classList.toggle('v-full');sync()})
   function sync(){
    const all=nav.classList.contains('v-full')
    const keep=p==='/seasons'?['#season','#tasks','#store']:['#radar','#circles','#alerts']
    const current=location.hash.split('?')[0]||nav.firstElementChild?.hash
    for(const a of nav.querySelectorAll('a'))a.classList.toggle('v-hidden',!all&&!keep.includes(a.hash)&&a.hash!==current)
    more.textContent=all?'Fewer sections':'More sections'
    more.setAttribute('aria-expanded',String(all))
   }
   nav.classList.add('v-sections')
   more.classList.add('v-more')
   nav.after(more)
   new MutationObserver(sync).observe(nav,{childList:true})
   addEventListener('hashchange',sync);sync()
  }
 }
 if(['/terms','/privacy','/billing','/support'].includes(p)){
  const root=$('main'),heads=[...root.querySelectorAll('h2')].filter(h=>!h.closest('[hidden],dialog'))
  if(heads.length>2){
   const toc=el('details','v-check');toc.append(el('summary','','On this page'))
   heads.forEach((h,i)=>{if(!h.id)h.id='topic-'+i;toc.append(link(h.textContent,'#'+h.id))})
   root.prepend(toc)
  }
 }
}
init()
const root=$('#root')
if(root){
 const pins=new Set()
 const desktop=matchMedia('(min-width:1201px)')
 desktop.addEventListener('change',queue)
 function threadSidebar(){
  const rail=$('.parity-shell .discovery-rail')
  const route=path()
  const old=$('.v-threads')
  if(!desktop.matches||!rail||!identity||!/^\/inbox\/\d+$/.test(route)||!$('.thread-page')){
   old?.remove();return
  }
  if(old?.dataset.route===route)return
  old?.remove()
  const pane=el('section','v-threads')
  pane.dataset.route=route
  pane.append(link('All messages','/inbox'),el('h2','','Conversations'))
  const find=el('input','');find.type='search';find.placeholder='Filter conversations';find.setAttribute('aria-label',find.placeholder)
  const list=el('div','v-chat-list')
  pane.append(find,list)
  rail.prepend(pane)
  const guard=identity
  window.MF.api('/messages').then(data=>{
   if(!pane.isConnected||guard!==window.MF.token()||route!==path())return
   const rows=data.items||data.threads||data.conversations||[]
   const draw=()=>{
    list.replaceChildren()
    for(const t of rows){
     const id=Number(t.id||t.conversationId),name=t.otherName||t.displayName||t.name||'Member'
     if(!Number.isSafeInteger(id)||![name,'@'+(t.otherUsername||''),t.contextTitle,t.lastBody].join(' ').toLowerCase().includes(find.value.trim().toLowerCase()))continue
     const a=result(name,t.contextTitle||t.contextType||'Direct conversation','/inbox/'+id)
     const picture=el('img',''),src=t.otherAvatarUrl||t.avatarUrl
     picture.alt='';picture.loading='lazy';picture.referrerPolicy='no-referrer'
     picture.src=/^(https:\/\/|data:image\/|\/(?!\/))/.test(src)?src:'/assets/maxi.svg'
     picture.onerror=()=>{picture.onerror=null;picture.src='/assets/maxi.svg'}
     a.prepend(picture)
     if(a.pathname===route)a.setAttribute('aria-current','page')
     a.onclick=ev=>{
      if(ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return
      if(a.pathname===route||($('.message-box textarea')?.value&&!confirm('Leave this unsent draft and switch conversations?')))ev.preventDefault()
     }
     list.append(a)
    }
    if(!list.childElementCount)list.append(el('p','','No conversations here.'))
   }
   find.oninput=draw;draw()
  }).catch(()=>{list.textContent='Open all messages to try again.'})
 }
 function floor(){
  const feed=$('.floor-main .feed')
  if(!feed||!feed.querySelector('[data-post]'))return
  if(!feed.querySelector('.v-latest')){
   const n=btn('New posts available',()=>{
    const editor=$('.floor-composer textarea')
    if(editor?.value.trim()||$('.floor-composer img[src^="data:"],.floor-composer img[src^="blob:"],.floor-composer [data-media]')){
     editor?.focus();n.textContent='Finish your post before refreshing';return
    }
    window.scrollTo(0,0);location.reload()
   })
   n.classList.add('v-latest');n.hidden=true;feed.prepend(n)
  }
 }
 let last=Date.now()
 document.addEventListener('visibilitychange',async()=>{
  const n=$('.floor-main .feed .v-latest')
  if(document.hidden||!n||path()!=='/'||Date.now()-last<90000||!identity||n.hidden===false)return
  const ids=[...document.querySelectorAll('.floor-post[data-post]')].map(x=>Number(x.dataset.post)).filter(Number.isSafeInteger)
  if(!ids.length)return
  last=Date.now()
  const guard=identity,tab=$('.floor-tabs .active')?.textContent
  try{
   const d=await window.MF.api('/floor/posts?limit=5'+(/following/i.test(tab)?'&following=1':''))
   if(n.isConnected&&guard===window.MF.token()&&tab===$('.floor-tabs .active')?.textContent&&(d.posts||d.items||[]).some(x=>Number(x.id)>Math.max(...ids)))n.hidden=false
  }catch{}
 })

 let identity=window.MF?.token(),scheduled=false
 function refresh(){
  scheduled=false
  if(identity!==window.MF?.token()){pins.clear();$('.v-threads')?.remove();identity=window.MF?.token()}
  threadSidebar();floor()
  const top=$('.global-search form.search input')
  if(top&&top.placeholder!==(innerWidth<700?'Search':'Search Maxi Friends')){top.placeholder=innerWidth<700?'Search':'Search Maxi Friends';top.setAttribute('aria-label',top.placeholder)}
  const bar=$('.global-search')
  if(bar&&!bar.querySelector('.v-open')){
   const b=btn('All',()=>open(top?.value));b.classList.add('v-open');b.setAttribute('aria-label','Open universal search');bar.append(b)
  }
  for(const box of root.querySelectorAll('.refined-thread-list')){
   for(const a of box.querySelectorAll('a[href^="/inbox/"]')){
    const route=a.getAttribute('href')
    if(!/^\/inbox\/\d+$/.test(route))continue
    const paint=b=>{
     const on=pins.has(route)
     a.style.order=on?'-1':'0'
     b.setAttribute('aria-pressed',String(on))
     b.textContent=on?'Unpin':'Pin'
     b.title=on?'Unpin this chat':'Pin this chat for this visit'
     const name=a.querySelector('.dm-line strong')?.textContent
     if(name)b.setAttribute('aria-label','Pin conversation with '+name)
    }
    if(a.nextElementSibling?.dataset.thread===route)continue
    const b=btn('Pin',()=>{if(pins.has(route))pins.delete(route);else pins.add(route);paint(b);b.style.order=a.style.order})
    b.dataset.thread=route;b.classList.add('v-pin');paint(b);b.style.order=a.style.order
    a.after(b)
   }
   for(const b of box.querySelectorAll('.v-pin'))if(b.previousElementSibling?.getAttribute('href')!==b.dataset.thread)b.remove()
  }
  const page=$('.mx-page')
  if(page&&!page.querySelector('.v-paths')){
   const map={'/wallet':[['Manage membership','/membership/'],['Billing','/billing/'],['Help','/support/']],'/alerts':[['Messages','/inbox'],['Handshakes','/district/?panel=handshakes'],['Calendar','/calendar']],'/calendar':[['Broadcast guide','/live/#guide'],['My teams','/teams'],['Content planner','/studio/#week']],'/career':[['Season standings','/seasons/'],['My timecard','/shift/#bank']],'/manager':[['Reports & support','/support/?desk=1'],['Streams','/creator-studio/?review=1'],['Claims','/c/stuck/?review=1']]}
   if(map[path()]&&path()!=='/manager')links(page.querySelector('.mx-header'),map[path()],'Related pages')
  }
  const cv=$('.own-profile .shift-links')
  if(cv&&!cv.previousElementSibling?.matches('.v-manage')){
   const b=btn('Profile shortcuts',()=>{cv.classList.toggle('v-hidden');b.setAttribute('aria-expanded',String(!cv.classList.contains('v-hidden')))})
   b.classList.add('v-manage');b.setAttribute('aria-expanded','false');cv.classList.add('v-hidden');cv.before(b)
  }
 }
 function queue(){if(!scheduled){scheduled=true;requestAnimationFrame(refresh)}}
 new MutationObserver(queue).observe(root,{childList:true,subtree:true});refresh()
}
})()
