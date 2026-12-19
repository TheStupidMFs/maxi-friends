import {stuck,getQuote} from '/markets/stuck.js?v=2'
import {controls} from './studio.js?v=coverage1'

const {esc:e,api,login,token}=window.MF
const $=s=>document.querySelector(s)
const out='target="_blank" rel="noopener noreferrer nofollow"'
const route='/token/stuck/',market='/markets/?asset=stuck'
const listed={
  banner:'https://cdn.dexscreener.com/cms/images/mrbHw7Rn3Vj6UL2o?width=1500&height=500&quality=95&format=auto',
  logo:'https://cdn.dexscreener.com/cms/images/q4K-PJoRTAMzzIbK?width=800&height=800&quality=95&format=auto',
  website:'https://tks.zone/stuck',x:'https://x.com/_thekonrad',telegram:'https://t.me/StuckTo5m',
  theme:'blue',bio:'',announcement:'',jobs:[]
}
const button=(action,label,style='soft',value='')=>`<button type="button" class="${style}" data-action="${action}" data-id="${e(value)}">${e(label)}</button>`
const url=location.origin+'/c/stuck/'
const person=(p,role)=>`<a class="person" href="/people/${Number(p.id)}">
  <span class="face">${e((p.name||'M')[0].toUpperCase())}${p.avatar?.startsWith('https://')?`<img alt="" referrerpolicy="no-referrer" src="${e(p.avatar)}">`:''}</span>
  <span><b>${e(p.name||p.handle||'Maxi')}</b><small>${e(role||p.intro||'View profile')}</small></span><i class="mi mi-external" aria-hidden="true"></i></a>`
const empty=(title,body,cta='')=>`<div class="empty"><h3>${e(title)}</h3><p>${e(body)}</p>${cta}</div>`
const state={data:null,profile:listed,room:null,tab:'Floor',watch:token()?null:false,watchFailed:false}
let timer
function tell(message){
  clearTimeout(timer)
  $('#feedback').textContent=message
  timer=setTimeout(()=>$('#feedback').textContent='',3600)
}
async function copy(text){
  try{await navigator.clipboard.writeText(text);tell('Copied to clipboard')}
  catch{window.prompt('Copy this text',text)}
}
document.addEventListener('error',ev=>{
  if(ev.target.matches?.('.hub img'))ev.target.hidden=true
},true)
const staff=()=>state.data?.members?.filter(m=>m.accepted)||[]
const membership=()=>state.data?.members?.find(m=>m.id===state.data.viewer)
function identity(){
  const {profile:p,data:d,watch}=state
  const claim=d?.application
  const label=d?.reserved?'Reserved':claim?.state==='pending'?'Under review':claim?.state==='draft'?'Resume claim':'Unclaimed'

  $('#community').dataset.theme=p.theme
  $('#identity').innerHTML=`<div class="cover"><img fetchpriority="high" referrerpolicy="no-referrer" alt="" src="${e(p.banner||listed.banner)}"></div>
    <div class="intro">
      <div class="logo"><span>$</span><img referrerpolicy="no-referrer" alt="" src="${e(p.logo||listed.logo)}"></div>
      <div class="name"><h1>Stuck to 5M</h1>
        <div class="line"><b>$STUCK</b><span class="chain">Solana</span>${d&&!d.claimed&&!d.reserved?button('claim',label,'badge'):'<span class="badge">'+(d?.reserved?'Reserved':d?'Claimed':'Community')+'</span>'}</div>
      </div>
      <div class="actions">${button('watch',state.watchFailed?'Retry watchlist':watch?'Watching':'Watch',watch?'dark':'soft')}
        <a class="primary" href="${market}">View chart</a></div>
    </div>`
  $('[data-action="watch"]').disabled=watch===null&&!state.watchFailed
  $('#pinned').innerHTML=p.announcement?`<section class="panel pin"><small>PINNED BY THE TEAM</small><p>${e(p.announcement)}</p></section>`:''
  const links=[['Website',p.website],['X',p.x],['Telegram',p.telegram]].filter(x=>x[1])
  $('#about').innerHTML=`<h2>About $STUCK</h2><p>${e(p.bio||'Stuck to 5M is a Solana token. Follow the market, share a take and meet other Maxis watching $STUCK.')}</p>
    <div class="links">${links.map(([label,href])=>`<a ${out} href="${e(href)}" title="${e(href)}">${label}</a>`).join('')}</div>
    ${d?.profile?'':`<small>Listing from <a ${out} href="https://dexscreener.com/solana/${stuck.pairAddress}">DEX Screener</a></small>`}
    <div class="contract"><small>Solana contract</small><code>${stuck.tokenAddress}</code>${button('contract','Copy contract','text')}</div>`
  const m=membership()
  $('#invitation').innerHTML=m&&!m.accepted?`<section class="panel"><h2>Join the $STUCK team?</h2><p>Your public profile will appear as ${e(m.role)}. Editing access stays with the manager.</p>
    <div class="actions">${button('join','Accept','primary')}${button('leave','Decline')}</div></section>`:''
  let options=''
  if(state.failed)options=`<p>Community details are unavailable. Showing the public listing.</p>${button('reload','Try again')}`
  else if(d?.editor)options=`<h2>Community studio</h2><p>Past 7 days · ${d.editor.stats.mentions} ticker mentions from ${d.editor.stats.authors} people.</p>
    <div class="actions">${button('edit','Edit profile','primary')}${button('team','Manage team')}</div>`
  else if(d?.reserved)options=claim?.state==='reserved'?`<h2>Proof approved</h2><p>Your $STUCK studio is reserved. Activate it to start editing.</p>${button('claim','View activation','gold')}`:'<h2>Claim reserved</h2><p>We’ve accepted proof from a project representative. Activation is pending.</p>'
  else if(d&&!d.claimed)options=`<h2>${claim?.state==='pending'?'Your claim is under review':claim?.state==='draft'?'Finish your claim':'Manage $STUCK'}</h2><p>${claim?.state==='pending'?'Keep your proof visible. We’ll notify you when the review is complete.':'Verify a project channel to customize this page, pin news and invite teammates.'}</p>
    ${button('claim',claim?.state==='pending'?'View pending request':claim?.state==='draft'?'Resume claim':'Claim community','gold')}`
  else if(d?.claimed&&!d.manager)options='<p>Community editing is paused while the manager profile is unavailable.</p>'
  if(m?.accepted)options+=button('leave','Leave team','text')
  $('#manage').innerHTML=options?`<section class="panel">${options}<maxi-coverage></maxi-coverage></section>`:''
}
function feed(){
  const {room:r,tab,profile:p,data}=state
  const live=r?.live||[],jobs=p.jobs,team=staff(),self=data?.manager
  const featured=live.find(c=>c.employeeId===self?.id||team.some(m=>m.id===c.employeeId))
  $('#featured').innerHTML=featured&&self?`<section class="panel hub-row"><div><small class="onair">TEAM LIVE · ${e(featured.displayName)}</small><h3>${e(featured.title||'$STUCK')}</h3></div><a class="primary" href="/live/?channel=${encodeURIComponent(featured.uid)}">Watch live</a></section>`:''
  const tabs=['Floor','People','Live','Work']
  $('#tabs').innerHTML=tabs.map(t=>`<button data-tab="${t}" aria-pressed="${t===tab}">${t==='Floor'?'The Floor':t}${t==='Live'&&live.length?' • '+live.length:t==='Work'&&jobs.length?' '+jobs.length:''}</button>`).join('')
  let content=''
  if(tab==='Work'){
    content=jobs.length?`<h2>Open roles</h2>${jobs.map(j=>`<article><h3>${e(j.title)}</h3><p>${e(j.details)}</p><a href="/people/${self.id}">Contact ${e(self.name||self.handle)}</a></article>`).join('')}`:
      empty('No open roles right now','Looking to collaborate? Introduce yourself on the Floor.','<a href="/?discuss=STUCK">Introduce yourself</a>')
  }else{
    if(tab==='People'&&self)content+=`<h2>Project team</h2>${person(self,'Community manager')}${team.map(m=>person(m,m.role)).join('')}`
    if(!r)content+='<p>Checking activity…</p>'
    else if(r.error)content+=empty('Activity unavailable','The Floor could not be reached.',button('activity','Try again'))
    else if(tab==='People')content+=`<h2>${Number(r.watchCount)} watching</h2>${r.people?.map(m=>person(m)).join('')||'<p>Only people who share $STUCK on their profile appear here.</p>'}
      <a href="/markets/?watchlist=1">My watchlist</a>`
    else if(tab==='Live')content+=live.length?live.map(c=>`<article><small class="onair">LIVE · ${e(c.displayName)}</small><h3>${e(c.title||'$STUCK')}</h3><a class="primary" href="/live/?channel=${encodeURIComponent(c.uid)}">Watch live</a></article>`).join(''):
      empty('No $STUCK streams on air','Creators can add $STUCK to a stream title to appear here.','<a href="/live/">Browse live streams</a>')
    else content=`<div class="hub-row"><h2>Community feed</h2><a href="/?discuss=STUCK" class="gold">+ Post a take</a></div>`+
      (r.posts?.length?r.posts.map(x=>`<article>${person({id:x.employeeId,name:x.author,avatar:x.avatarUrl},new Date(x.createdAt).toLocaleDateString())}
        <p>${MF.linkCoins(x.body)}</p><a href="/?post=${Number(x.id)}&thread=1">Join conversation</a></article>`).join('')+
        '<small>Posts match the ticker and can include other contracts.</small>':
        empty('Start the conversation','What caught your eye on the $STUCK chart? Tag $STUCK in a Floor post to show up here.','<a href="'+market+'&amp;view=advanced">Explore recent trades</a>'))
  }
  $('#feed').innerHTML=content
}
const fmt=n=>n==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:1}).format(n)
async function price(){
  $('#market').innerHTML='<b>$STUCK · USD</b><p>Checking the market…</p>'
  const q=await getQuote().catch(()=>null)
  $('#market').innerHTML=`<div class="hub-row"><b>$STUCK · USD</b><a href="${market}&amp;view=tks">TKS chart</a></div>`+(q?
    `<div class="line"><strong>${'$'+Number(q.priceUsd.toPrecision(4)).toLocaleString('en-US',{maximumFractionDigits:14})}</strong>
    ${Number.isFinite(q.change24h)?`<b class="${q.change24h<0?'loss':'gain'}">${q.change24h>0?'+':''}${q.change24h.toFixed(2)}% · 24h</b>`:''}</div>
    <div class="hub-row"><div><small>Market cap</small>${fmt(q.marketCapUsd)}</div><div><small>Liquidity</small>${fmt(q.liquidityUsd)}</div><div><small>24h volume</small>${fmt(q.volume24hUsd)}</div></div>
    <small>DEX Screener · Fetched ${new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small>`:
    '<p>Quote unavailable.</p>'+button('quote','Retry'))
}
async function activity(){
  state.room=await api('/market/community?asset=STUCK&key='+encodeURIComponent(stuck.assetKey)).catch(()=>({error:true}))
  feed()
}
async function reload(){
  try{
    const data=await api(route+'profile')
    state.data=data
    state.failed=false
    state.profile=data.profile||listed
  }catch{
    state.data=null
    state.profile=listed
    state.failed=true
  }
  identity()
  feed()
}
async function watchState(){
  if(!token())return
  try{
    state.watch=(await api('/market/watchlist')).symbols.includes(stuck.assetKey)
    state.watchFailed=false
  }catch{state.watchFailed=true}
  identity()
}
const studio=controls({state,api,route,reload,button,person,copy,tell,listed})
$('#account-action').textContent=token()?'My profile':'Sign in'
$('#account-action').onclick=()=>token()?location.assign('/profile'):login()
$('#community').onclick=async event=>{
  const b=event.target.closest('button')
  if(!b)return
  const {action,tab}=b.dataset
  if(tab){state.tab=tab;feed();$('#tabs [aria-pressed=true]').focus({preventScroll:true});return}
  try{
    b.disabled=true
    if(action==='share')await copy(url)
    if(action==='contract')await copy(stuck.tokenAddress)
    if(action==='quote')await price()
    if(action==='activity')await activity()
    if(action==='reload'){await reload();await watchState()}
    if(action==='watch'){
      if(!token())return login()
      if(state.watch==null)return await watchState()
      if(state.watch&&!confirm('Remove $STUCK from your watchlist?'))return
      await api('/market/watchlist',{...stuck,image:listed.logo,watching:!state.watch,isPublic:false})
      state.watch=!state.watch
      identity()
      tell(state.watch?'Added to your private watchlist':'Removed from watchlist')
      activity()
    }
    if(action==='claim')studio.claim()
    if(action==='edit')studio.edit()
    if(action==='team')studio.team()
    if(action==='join'||action==='leave'){
      if(action==='leave'&&membership()?.accepted&&!confirm('Leave the public team?'))return
      await api(route+'respond',{accept:action==='join'})
      await reload()
      state.tab='People'
      feed()
    }
  }catch(err){tell(err.message)}
  finally{b.disabled=false}
}
identity()
feed()
activity()
price()
watchState()
reload().then(()=>{
  const params=new URLSearchParams(location.search)
  if(params.has('review'))token()?studio.review():login()
  else if(params.has('claim')&&state.data){
    if(state.data.editor)$('#manage').scrollIntoView({block:'center'})
    else if(!state.data.claimed){
      studio.claim()
      if(params.get('return')==='paid'&&state.data.application?.state==='reserved')$('#sheet [data-action="status"]')?.click()
    }
  }
})
$('.mf-bottom a[href="/markets/"]')?.classList.add('selected')
setInterval(()=>{if(!document.hidden){price();activity()}},180000)
