import {headquarters} from './headquarters.js?v=studio6'
import {stuck,getQuote} from '/markets/stuck.js?v=2'
import {controls} from './studio.js?v=three'

const {esc:e,login,token}=window.MF
const $=s=>document.querySelector(s)
const out='target="_blank" rel="noopener noreferrer nofollow"'
const params=new URLSearchParams(location.search)
const generic=location.pathname.startsWith('/c/token/')
const key=generic?params.get('asset'):stuck.assetKey
const sandbox=params.get('sandbox')==='1'
const route=generic?'/token/community/':'/token/stuck/'
const suffix='?'+new URLSearchParams({...(generic?{asset:key}:{}),...(sandbox?{sandbox:'1',...(params.has('review')?{review:'1'}:{})}:{})})
const api=(path,body)=>MF.api(path.startsWith(route)?path+suffix:path,body)
const market=generic&&!key?'/markets/':generic?'/markets/?dex='+encodeURIComponent(key):'/markets/?asset=stuck'
let first
try{
  if(generic&&!key)throw new Error('Choose a token in Markets to visit its community.')
  first=await api(route+'profile')
  if(!first?.token?.symbol)throw new Error('We couldn’t load this community. Try again or choose another market.')
}
catch(err){
  $('#identity').innerHTML='<div class="claim-message"><h2>Community unavailable</h2><p>'+e(err.message)+'</p><a class="primary" href="'+market+'">Back to market</a> <a href="">Try again</a></div>'
  $('#account-action').onclick=()=>token()?location.assign('/profile'):login()
}
if(first?.token?.symbol)start(first)
else for(const part of document.querySelectorAll('#community .columns,#community .trail [data-action=share]'))part.hidden=true
function start(first){
const asset=first.token
if(sandbox)document.querySelector('[data-action="share"]').textContent='Copy link'
const ticker='$'+asset.symbol
const page=generic?'/c/token/?asset='+encodeURIComponent(asset.assetKey)+'&':'/c/stuck/?'
const home=page+(sandbox?'sandbox=1&':'')
document.title=ticker+' · '+asset.name+' | Maxi Friends'
const listed=generic?{
  logo:/^https:\/\/([^/]+\.)?dexscreener\.com\//i.test(asset.image)?asset.image:'/assets/maxi.svg',
  banner:'/c/token/cover.svg',theme:'blue',bio:'',announcement:'',jobs:[]
}:{
  banner:'https://cdn.dexscreener.com/cms/images/mrbHw7Rn3Vj6UL2o?width=1500&height=500&quality=95&format=auto',
  logo:'/assets/tokens/stuck.jpg',
  website:'https://tks.zone/stuck',x:'https://x.com/_thekonrad',telegram:'https://t.me/StuckTo5m',
  theme:'blue',bio:'',announcement:'',jobs:[]
}
const button=(action,label,style='soft',value='')=>`<button type="button" class="${style}" data-action="${action}" data-id="${e(value)}">${e(label)}</button>`
const url=location.origin+page.slice(0,-1)
const person=(p,role)=>`<a class="person" href="/people/${Number(p.id)}">
  <span class="face">${e((p.name||'M')[0].toUpperCase())}${p.avatar?.startsWith('https://')?`<img alt="" referrerpolicy="no-referrer" src="${e(p.avatar)}">`:''}</span>
  <span><b>${e(p.name||p.handle||'Maxi')}</b><small>${e(role||p.intro||'View profile')}</small></span><i class="mi mi-external" aria-hidden="true"></i></a>`
const empty=(title,body,cta='')=>`<div class="empty"><h3>${e(title)}</h3><p>${e(body)}</p>${cta}</div>`
const state={data:first,profile:first.profile||listed,room:null,tab:['Roadmap','Updates','Events','Work','People','Live'].includes(location.hash.slice(1))?location.hash.slice(1):'Floor',watch:token()?null:false,watchFailed:false}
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
      <div class="name"><h1>${e(asset.name)}</h1>
        <div class="line"><b>${e(ticker)}</b><span class="chain">${e(asset.chainId)}</span>${d&&!d.claimed&&!d.reserved?button('claim',label,'badge'):'<span class="badge">'+(d?.reserved?'Reserved':d?'Team managed':'Community')+'</span>'}</div>
      </div>
      <div class="actions">${button('watch',state.watchFailed?'Retry watchlist':watch?'Watching':'Watch',watch?'dark':'soft')}
        <a class="primary" href="${market}">View chart</a></div>
    </div>`
  $('[data-action="watch"]').disabled=watch===null&&!state.watchFailed
  $('#pinned').innerHTML=p.announcement?`<section class="panel pin"><small>PINNED BY THE TEAM</small><p>${e(p.announcement)}</p></section>`:''
  const links=[['Website',p.website],['X',p.x],['Telegram',p.telegram]].filter(x=>x[1])
  $('#about').innerHTML=`<h2>About ${e(ticker)}</h2><p>${e(p.bio||'Follow the market, share a take and meet other Maxis watching '+ticker+'.')}</p>
    <div class="links">${links.map(([label,href])=>`<a ${out} href="${e(href)}" title="${e(href)}">${label}</a>`).join('')}</div>
    ${d?.profile?'':`<small>Listing from <a ${out} href="https://dexscreener.com/${encodeURIComponent(asset.chainId)}/${encodeURIComponent(asset.pairAddress)}">DEX Screener</a></small>`}
    <div class="contract"><small>${e(asset.chainId)} contract</small><code>${asset.tokenAddress}</code>${button('contract','Copy contract','text')}</div>`
  const m=membership()
  $('#invitation').innerHTML=m&&!m.accepted?`<section class="panel"><h2>Join the ${e(ticker)} team?</h2><p>Your public profile will appear as ${e(m.role)}. Editing access stays with the manager.</p>
    <div class="actions">${button('join','Accept','primary')}${button('leave','Decline')}</div></section>`:''
  let options=''
  if(state.failed)options=`<p>Community details are unavailable. Showing the public listing.</p>${button('reload','Try again')}`
  else if(d?.editor)options=`<h2>Manager tools</h2><div class="actions"><a class="primary" href="#hq">Community Studio</a>${button('edit','Edit profile','soft')}</div>`
  else if(d?.reserved)options=claim?.state==='reserved'?`<h2>Proof approved</h2><p>Your ${e(ticker)} studio is reserved. Activate it to start editing.</p>${button('claim','View activation','gold')}`:'<h2>Claim reserved</h2><p>We’ve accepted proof from a project representative. Activation is pending.</p>'
  else if(d&&!d.claimed)options=`<h2>${claim?.state==='pending'?'Your claim is under review':claim?.state==='draft'?'Finish your claim':'Manage '+ticker}</h2><p>${claim?.state==='pending'?'Keep your proof visible. We’ll notify you when the review is complete.':'Verify a project channel to customize this page, pin news and invite teammates.'}</p>
    ${button('claim',claim?.state==='pending'?'View pending request':claim?.state==='draft'?'Resume claim':'Claim community','gold')}`
  else if(d?.claimed&&!d.manager)options='<p>Community editing is paused while the manager profile is unavailable.</p>'
  if(d&&!d.claimed&&!d.reserved&&(!claim||!['pending','draft'].includes(claim.state)))options='<h2>Represent '+e(ticker)+'?</h2><p>Open your headquarters on Maxi Friends. Reach followers on the Floor, share milestones, host events and recruit your team.</p><p><b>$49.99 once after approval</b></p>'+button('claim',sandbox?'Test community claim':d.open?'Claim community':'Claim information','gold')
  if(claim?.state==='reserved'&&['pending_refund','dispute'].includes(claim.billing))options='<h2>Editing paused</h2><p>'+e(claim.reason)+'</p>'+button('claim','View payment status','soft')
  if(['refunded','lost'].includes(claim?.state)&&!d.claimed&&!d.reserved)options='<h2>Activation ended</h2><p>'+e(claim.reason)+'</p><a href="/support/?topic=Markets">Contact support</a>'+button('claim','Start a new claim','soft')
  if(d?.tester&&!sandbox)options+='<a class="primary" href="'+page+'sandbox=1&claim=1">Test community claim</a>'
  if(sandbox){
    options='<small>PRIVATE TEST · NO LIVE PAYMENT</small>'+options
    if(d?.editor)options+=button('refreshPayment','Check test payment','soft')+button('resetTest','Reset private test','soft')
  }
  if(m?.accepted)options+=button('leave','Leave team','text')
  hq.draw()
  $('#manage').innerHTML=options?`<section class="panel">${options}<maxi-coverage></maxi-coverage></section>`:''
}
function feed(){
  const {room:r,tab,profile:p,data}=state
  const live=r?.live||[],jobs=p.jobs,team=staff(),self=data?.manager
  const featured=live.find(c=>c.employeeId===self?.id||team.some(m=>m.id===c.employeeId))
  $('#featured').innerHTML=featured&&self?`<section class="panel hub-row"><div><small class="onair">TEAM LIVE · ${e(featured.displayName)}</small><h3>${e(featured.title||ticker)}</h3></div><a class="primary" href="/live/?channel=${encodeURIComponent(featured.uid)}">Watch live</a></section>`:''
  const tabs=self?['Floor','Updates','Roadmap','Events','People','Live','Work']:['Floor','People','Live','Work']
  if(!tabs.includes(tab)){state.tab='Floor';return feed()}
  $('#tabs').innerHTML=tabs.map(t=>`<button data-tab="${t}" aria-pressed="${t===tab}">${t==='Floor'?'The Floor':t}${t==='Live'&&live.length?' • '+live.length:t==='Work'&&jobs.length?' '+jobs.length:''}</button>`).join('')
  const pressed=$('#tabs [aria-pressed=true]')
  if(pressed)$('#tabs').scrollLeft=Math.max(0,pressed.offsetLeft-22)
  let content=''
  if(self&&['Updates','Events','Roadmap'].includes(tab))content=hq.content(tab)
  else if(tab==='Work'){
    content=jobs.length?`<h2>Open roles</h2>${jobs.map(j=>`<article><h3>${e(j.title)}</h3><p>${e(j.details)}</p><a href="/people/${self.id}">Contact ${e(self.name||self.handle)}</a> ${hq.jobs(j)}</article>`).join('')}`:
      empty('No open roles right now','Looking to collaborate? Introduce yourself on the Floor.',`<a href="/?discuss=${encodeURIComponent(asset.symbol)}">Introduce yourself</a>`)
  }else{
    if(tab==='People'&&self)content+=`<h2>Project team</h2>${person(self,hq.role()||'Community manager')+hq.practice()}${team.map(m=>person(m,m.role)).join('')}`
    if(!r)content+='<p>Checking activity…</p>'
    else if(r.error)content+=empty('Activity unavailable','The Floor could not be reached.',button('activity','Try again'))
    else if(tab==='People')content+=`<h2>${Number(r.watchCount)} watching</h2>${r.people?.map(m=>person(m)).join('')||'<p>Only people who share this asset on their profile appear here.</p>'}
      <a href="/markets/?watchlist=1">My watchlist</a>`
    else if(tab==='Live')content+=live.length?live.map(c=>`<article><small class="onair">LIVE · ${e(c.displayName)}</small><h3>${e(c.title||ticker)}</h3><a class="primary" href="/live/?channel=${encodeURIComponent(c.uid)}">Watch live</a></article>`).join(''):
      empty('No '+ticker+' streams on air','Creators can add '+ticker+' to a stream title to appear here.','<a href="/live/">Browse live streams</a>')
    else content=`<div class="hub-row"><h2>Community feed</h2><a href="/?discuss=${encodeURIComponent(asset.symbol)}" class="gold">+ Post a take</a></div>`+
      (r.posts?.length?r.posts.map(x=>`<article>${person({id:x.employeeId,name:x.author,avatar:x.avatarUrl},new Date(x.createdAt).toLocaleDateString())}
        <p>${MF.linkCoins(x.body)}</p><a href="/?post=${Number(x.id)}&thread=1">Join conversation</a></article>`).join('')+
        '<small>Posts match the ticker and can include other contracts.</small>':
        empty('Start the conversation','Tag '+ticker+' in a Floor post to show up here.','<a href="'+market+'">Explore chart</a>'))
  }
  $('#feed').innerHTML=content
}
const fmt=n=>n==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:1}).format(n)
async function price(){
  $('#market').innerHTML='<p>Checking the market…</p>'
  const q=generic?(asset.unavailable?null:asset):await getQuote().catch(()=>null)
  if(generic&&!q){$('#market').innerHTML='<p>Current quote unavailable.</p><a href="'+market+'">View chart</a>';return}
  $('#market').innerHTML=`<div class="hub-row"><b>${e(ticker)} · USD</b><a href="${market}">View chart</a></div>`+(q?
    `<div class="line"><strong>${'$'+Number(q.priceUsd.toPrecision(4)).toLocaleString('en-US',{maximumFractionDigits:14})}</strong>
    ${Number.isFinite(q.change24h)?`<b class="${q.change24h<0?'loss':'gain'}">${q.change24h>0?'+':''}${q.change24h.toFixed(2)}% · 24h</b>`:''}</div>
    <div class="hub-row"><div><small>Market cap</small>${fmt(q.marketCapUsd)}</div><div><small>Liquidity</small>${fmt(q.liquidityUsd)}</div><div><small>24h volume</small>${fmt(q.volume24hUsd)}</div></div>
    <small>${e(q.source||'DEX Screener')} · Fetched ${new Date(q.updatedAt||Date.now()).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small>`:
    '<p>Quote unavailable.</p>'+button('quote','Retry'))
}
async function activity(){
  state.room=await api('/market/community?asset='+encodeURIComponent(asset.symbol)+'&key='+encodeURIComponent(asset.assetKey)).catch(()=>({error:true}))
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
  await hq.refresh()
  feed()
}
async function watchState(){
  if(!token())return
  try{
    state.watch=(await api('/market/watchlist')).symbols.includes(asset.assetKey)
    state.watchFailed=false
  }catch{state.watchFailed=true}
  identity()
}
const studio=controls({state,api,route,home,asset,ticker,generic,reload,button,person,copy,tell,listed})
const hq=headquarters({state,asset,api,route,studio,feed,identity,person,ticker,tell,listed,copy})
$('#account-action').textContent=token()?'My profile':'Sign in'
$('#account-action').onclick=()=>token()?location.assign('/profile'):login()
$('#community').onclick=async event=>{
  const b=event.target.closest('button')
  if(!b)return
  const {action,tab}=b.dataset
  if(tab){state.tab=tab;feed();$('#tabs [aria-pressed=true]').focus({preventScroll:true});return}
  try{
    b.disabled=true
    if(action==='share'){
      if(sandbox)await copy(hq.url()||url)
      else try{const media=await import('/media/share.js');await media.share('community',asset.assetKey,{fallback:hq.url()||url})}catch{await copy(hq.url()||url)}
    }
    if(action==='contract')await copy(asset.tokenAddress)
    if(action==='quote')await price()
    if(action==='activity')await activity()
    if(action==='reload'){await reload();await watchState()}
    if(action==='watch'){
      if(!token())return login()
      if(state.watch==null)return await watchState()
      if(state.watch&&!confirm('Remove '+ticker+' from your watchlist?'))return
      await api('/market/watchlist',{...asset,image:listed.logo,watching:!state.watch,isPublic:false})
      state.watch=!state.watch
      identity()
      tell(state.watch?'Added to your private watchlist':'Removed from watchlist')
      activity()
    }
    if(action==='refreshPayment'){
      const result=await api(route+'status',{id:state.data.editor.claim})
      await reload()
      tell(result.status==='paid'?'Test payment confirmed.':'Test payment updated. See your access status.')
    }
    if(action==='resetTest'&&confirm('Clear this private test studio so you can test again?')){
      await api(route+'reset',{});location.replace(home+'claim=1')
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
if(sandbox)$('#identity').insertAdjacentHTML('beforebegin','<div class="test-banner"><b>Private sandbox</b> · Test card only. Studio edits stay private. <a href="'+page.slice(0,-1)+'">Exit test</a></div>')
identity()
feed()
hq.refresh()
activity()
price()
showWatch(asset)
watchState()
Promise.resolve().then(()=>{
  const params=new URLSearchParams(location.search)
  if(params.has('review'))token()?studio.review():login()
  else if(params.has('claim')&&state.data){
    if(state.data.editor)$('#hq').scrollIntoView({block:'start'})
    else if(!state.data.claimed){
      studio.claim()
      if(params.get('return')==='paid'&&state.data.application?.state==='reserved')$('#sheet [data-action="status"]')?.click()
    }
  }
})
$('.mf-bottom a[href="/markets/"]')?.classList.add('selected')
setInterval(async()=>{
  if(document.hidden)return
  if(generic){
    const data=await api(route+'profile').catch(()=>null)
    if(data)Object.assign(asset,data.token)
    else asset.unavailable=true
  }
  price();activity();showWatch(asset)
},180000)
}

// Automated market events are separate from the project's official feed.
async function showWatch(asset){
  const panel=$('#community-watch'),mint=asset.tokenAddress
  if(!panel||sandbox||asset.chainId!=='solana'||!(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).test(mint)||
      asset.assetKey!=='solana:'+mint||key!==asset.assetKey)return
  const link=panel.querySelector('.cw-link'),body=panel.querySelector('.cw-sample')
  link.href='/markets/?watch='+mint+'#community-watch'
  let label='Open Community Watch'
  try{
    const {tokens,events,now}=await api('/watch/feed')
    const pick=tokens.find(t=>t.mint===mint)
    if(!pick){
      label='Nominate for Community Watch'
      body.innerHTML='<h2>Track this pool</h2><p>Verified Stupid MFs holders can nominate eligible tokens for public alerts. No project claim is needed. Nominating a token grants no management rights.</p>'
    }else{
      const event=events.find(x=>x.mint===mint&&x.pool===pick.pool&&x.at>0&&x.at<=now)
      const when=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
      const status=!pick.swapsAt?'First swap check pending':(now-pick.swapsAt>=900000?'Swap checks delayed · ':'Swaps checked · ')+when(pick.swapsAt)
      const heading=now-pick.updated>=900000?'Pool data delayed':'Tracked pool'
      let alert='No alert for this pool in the latest feed.'
      if(event&&Number.isFinite(event.usd)){
        const title=event.kind==='buy'?'Large buy':event.kind==='sell'?'Large sell':
          event.kind==='volume'?'5m volume · '+Number(event.change).toFixed(1)+'×':
          'Liquidity '+(event.change>0?'+':'')+Number(event.change).toFixed(1)+'%'
        const value=event.usd.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0})
        alert='<strong>'+e(title)+' · '+e(value)+'</strong><small>'+e(when(event.at))+'</small>'
      }
      body.innerHTML='<h2>'+heading+'</h2><div class="cw-alert">'+alert+'</div><small>'+e(status)+'</small>'+
        '<small>DEX Screener · GeckoTerminal<br><a href="https://www.coingecko.com/en/api" '+out+'>Powered by CoinGecko</a></small>'
    }
  }catch{
    body.innerHTML='<p>Community Watch status is temporarily unavailable.</p>'
  }
  link.textContent=label
  panel.hidden=false
}
