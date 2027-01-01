import {stuck} from './stuck.js?v=3'

const mintOK=x=>typeof x==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x)
const short=x=>x.slice(0,5)+'…'+x.slice(-5)
const starKey='maxi.watch.stars.v1'
export function readStars(value){
 try{
  const items=JSON.parse(value)
  if(Array.isArray(items))return new Set(items.filter(mintOK).slice(0,100))
 }catch{}
 return new Set()
}
function savedStars(){
 try{return readStars(localStorage.getItem(starKey))}catch{return new Set()}
}
const label=x=>'$'+String(x||'Token').replace(/^\$/,'').slice(0,24)
const source=(url,name)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`
const sources=pool=>mintOK(pool)?source('https://www.geckoterminal.com/solana/pools/'+pool,'GeckoTerminal')+source('https://dexscreener.com/solana/'+pool,'DEX Screener'):''
const community=m=>m===stuck.tokenAddress?'/c/stuck/':'/c/token/?asset=solana%3A'+m
const stamp=at=>new Date(at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
export function checkTime(at,now){
 if(!(at>0))return 'Pending'
 return (now-at>=900000?'Delayed · ':'')+stamp(at)
}
export function tradeStatus(t){
 if(t.swapsAt)return 'Recent pool trades checked'
 const reason={limited:'Trade provider rate limit reached.',timeout:'Trade lookup timed out.',invalid:'Trade data could not be validated.',unverified:'No verifiable trade IDs in the sample.',size:'Trade sample was too large.',connection:'Trade source connection failed.'}
 return (Object.hasOwn(reason,t.delay)?reason[t.delay]:'Trade provider unavailable.')+' Swaps will be checked again during tracking.'
}
export function signal(row){
 if(row.kind==='buy'||row.kind==='sell')return row.kind==='buy'?'Whale buy':'Whale sell'
 if(row.kind==='volume')return '5m volume · '+Number(row.change).toFixed(1)+'×'
 return 'Liquidity '+(row.change>0?'+':'')+Number(row.change).toFixed(1)+'%'
}
export function filterEvents(events,mint,kind){
 return events.filter(x=>mintOK(x.mint)&&(!mint||mint===x.mint)&&
  ['buy','sell','liquidity','volume'].includes(x.kind)&&(!kind||(kind==='swaps'?x.kind==='buy'||x.kind==='sell':kind===x.kind)))
}

export function mount(panel,{money,escapeHtml:e}){
 const {token,api,login}=window.MF
 const $=s=>panel.querySelector(s)
 const initial=new URLSearchParams(location.search).get('watch')
 let mint=mintOK(initial)?initial:'',kind='',feed,member,preview,viewer=token(),revision=0,busy=false,loading=0,limit=10
 let stars=savedStars(),favorites=false,prefill=mint
 panel.innerHTML=`
  <div class="cw-head">
   <div>
    <div class="cw-kicker">SOLANA · COMMUNITY WATCH</div>
    <h2>Whale alerts</h2>
    <p>Follow large swaps and pool changes on tokens nominated by Stupid MFs holders.</p>
    <button class="cw-primary" data-cw="manage">+ Nominate a token</button>
   </div>
   <svg class="cw-art" aria-hidden="true" viewBox="0 0 116 82" shape-rendering="crispEdges">
    <path fill="#ffd83f" d="M32 2h8v8h-8zM21 7h8v7h-8zm21 0h8v7h-8zm-10 6h8v8h-8z"/>
    <path fill="#68d6fa" d="M8 38h6v-7h10v-6h29v6h8v8h7v7h18v-9h-7v-6h-5V20h11v4h8v6h5v-6h8v-4h8v12h-5v6h-9v13h-6v7h-6v6h-9v6H27v-5H16v-7H8z"/>
    <path fill="#faf9e9" d="M8 52h22v6h37v-6h19v6h-7v6H28v-4H16v-3H8z"/>
    <path fill="#0b1f49" d="M21 39h7v7h-7zM49 48h7v5h9v5H55v-4h-6z"/>
    <path fill="#fff" d="M21 39h3v3h-3zM5 76h20v4H5zm30 0h28v4H35zm41 0h19v4H76z"/>
   </svg>
  </div>
  <div class="cw-bar"><span class="cw-stamp" role="status">Checking the feed…</span><button data-cw="reload">Refresh</button></div>
  <div class="cw-grid">
   <div class="cw-main">
    <div class="cw-title"><h3>Latest alerts</h3><select aria-label="Filter alerts by token"></select></div>
    <div class="cw-tabs" role="group" aria-label="Alert type">${[['','All'],['swaps','Swaps'],['volume','Volume'],['liquidity','Liquidity']].map(([k,l])=>`<button data-filter="${k}" aria-pressed="${!k}">${l}</button>`).join('')}</div>
    <div class="cw-favorites"><button data-cw="stars" aria-pressed="false"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" style="vertical-align:-2px" stroke="currentColor" stroke-width="2" fill="none"><path d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z"/></svg> Starred only</button><small>Saved on this device</small></div>
    <div class="cw-star-note" role="status"></div>
    <div class="cw-feed"></div>
    <details class="cw-rules"><summary>What triggers an alert?</summary>
     <p>Swaps of at least $10,000 in the selected pool. “Whale” describes trade size. A swap doesn’t identify the trader.</p>
     <p>Liquidity changes by at least 20% and $5,000 between checks of the same pool. Five-minute volume reaches $10,000 and 3× its five-minute average over the previous 55 minutes.</p>
     <p>The highest-liquidity eligible pool is selected per mint. Scans rotate through five pools per minute. Recent indexed trades can be incomplete or delayed. Repeat alerts are limited. Values are estimates in USD. Times are local.</p>
    </details>
    <div class="cw-credit">Data by GeckoTerminal and DEX Screener · ${source('https://www.coingecko.com/en/api','Powered by CoinGecko')}</div>
   </div>
   <div class="cw-side">
    <details class="cw-manage"><summary>My nominations</summary>
     <div class="cw-mine"></div>
     <div class="cw-note" role="status"></div>
     <p>1, 2, 3–4, 5–9 or 10+ verified NFTs unlock 1, 2, 3, 5 or 10 slots respectively. MAXI+ alone doesn’t unlock a slot.</p>
     <div class="cw-links"><a href="/collection/">The 2,222</a><a href="/shift/#membership">Brand Slots</a></div>
    </details>
    <div class="cw-pools"><h3>Tracked tokens</h3><div class="cw-list"></div></div>
   </div>
  </div>`
 const valid=()=>panel.isConnected&&viewer===token()
 const notice=msg=>$('.cw-note').textContent=msg
 const time=(at,now)=>`<span class="${at>0&&now-at>=900000?'cw-late':''}">${e(checkTime(at,now))}</span>`
 function pool(t,review=false){
  const m=t.mint
  return `<article>
   <div class="cw-title"><b>${e(label(t.symbol))}</b> <strong>${money(t.price)}</strong></div>
   <div>${e(t.name)}</div>
   <code>${m}</code>
   <div>${money(t.liquidity,true)} liquidity · ${money(t.volume,true)} vol 24h</div>
   ${review?`<div>Pool</div><code>${t.pool}</code><small>${e(tradeStatus(t))}</small>`:`<div>Pool checked · ${time(t.updated,feed.now)}</div><div>Swaps checked · ${time(t.swapsAt,feed.now)}</div>`}
   <div class="cw-links">${sources(t.pool)}</div>
   ${review?'':`<div class="cw-links"><button data-star-mint="${m}" aria-pressed="${stars.has(m)}">${stars.has(m)?'<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" style="vertical-align:-2px" stroke="currentColor" stroke-width="2" fill="currentColor"><path d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z"/></svg> Starred':'<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" style="vertical-align:-2px" stroke="currentColor" stroke-width="2" fill="none"><path d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z"/></svg> Star'}</button><button data-filter-mint="${m}">View alerts</button>
     <a href="/markets/?dex=solana%3A${m}">Chart</a><a href="${community(m)}">Community &amp; claims</a></div>`}
   </article>`
 }
 function render(){
  if(!feed)return
  const names=new Map()
  for(const t of [...feed.tokens,...feed.events])if(mintOK(t.mint)&&!names.has(t.mint))names.set(t.mint,label(t.symbol))
  if(mint&&!names.has(mint))names.set(mint,'Mint')
  if(document.activeElement!==$('select')){
   $('select').innerHTML='<option value="">All tokens</option>'+[...names].map(([m,l])=>`<option value="${m}">${e(l)} · ${short(m)}</option>`).join('')
  }
  $('select').value=mint
  const rows=filterEvents(feed.events,mint,kind).filter(r=>!favorites||stars.has(r.mint))
  $('[data-cw="stars"]').setAttribute('aria-pressed',String(favorites))
  $('.cw-feed').innerHTML=rows.slice(0,limit).map(r=>{
   const swap=r.kind==='buy'||r.kind==='sell'
   const tx=swap&&/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(r.tx)?source('https://solscan.io/tx/'+r.tx,'Transaction'):''
   return `<article>
    <div class="cw-title"><span class="cw-kind cw-${r.kind}">${signal(r)}</span><small>${e(stamp(r.at))}</small></div>
    <div class="cw-title"><a href="/markets/?dex=solana%3A${r.mint}"><b>${e(label(r.symbol))}</b> · ${short(r.mint)}</a><strong>${money(r.usd)}</strong></div>
    <div class="cw-links">${tx}${sources(r.pool)}</div>
   </article>`
  }).join('')+(rows.length>limit?'<button data-cw="more">More alerts</button>':'')||
   `<div class="cw-empty"><b>${mint||kind?'No matching alerts':'No recent alerts'}</b><p>${mint||kind?'Try another token or alert type.':feed.tokens.length?'The next qualifying swap or pool change will appear here.':'Verified Stupid MF holders can nominate the first Solana token. Everyone can follow the alerts.'}</p>${mint||kind?'<button data-cw="reset">Clear filters</button>':'<button data-cw="manage">Nominate a token</button>'}</div>`
  if(!rows.length&&favorites)$('.cw-feed').innerHTML='<p>No alerts for starred tokens.</p><button data-cw="reset">Show all tokens</button>'
  const selected=feed.tokens.filter(t=>mintOK(t.mint)&&(!mint||mint===t.mint)&&(!favorites||stars.has(t.mint)))
  $('.cw-list').innerHTML=selected.map(t=>pool(t)).join('')||(favorites?'<p>Turn off the filter to star a token on this device.</p>':mint?
   `<p>No active scan for this mint.</p><code>${mint}</code><div class="cw-links"><button data-cw="manage">Nominate this token</button><a href="${community(mint)}">Community &amp; claims</a></div>`:'<p>No active pools yet.</p>')
 }
 async function refresh(auto=false){
  if(auto&&(document.hidden||loading||$('.cw-feed').contains(document.activeElement)||$('.cw-pools').contains(document.activeElement)))return
  const seq=++loading
  const button=$('[data-cw="reload"]')
  button.disabled=true
  try{
   const data=await api('/watch/feed')
   if(!panel.isConnected||seq!==loading)return
   if(!Array.isArray(data.tokens)||!Array.isArray(data.events)||!Number.isFinite(data.now))throw Error()
   feed=data
   render()
   $('.cw-stamp').textContent='Feed checked '+stamp(feed.now)+' · '+feed.tokens.length+' tracked'
  }catch{
   if(seq===loading)$('.cw-stamp').textContent=feed?'Delayed · Last feed check '+stamp(feed.now):'Feed unavailable. Try refreshing.'
  }finally{if(seq===loading){button.disabled=false;loading=0}}
 }
 function drawMine(){
  const box=$('.cw-mine')
  if(!viewer){box.innerHTML='<p>Verified Stupid MFs holders can nominate a Solana token for public alerts.</p><button data-cw="login">Sign in</button>';return}
  if(!member){box.innerHTML='<button data-cw="mine">Check holder access</button>';return}
  const {count,limit:slots,mints}=member
  const list=mints.map((m,i)=>`<div class="cw-entry"><code>${m}</code><div class="cw-title">${i>=slots?'Paused · above limit':'Nominated'} <button data-unlist="${m}">Remove</button></div></div>`).join('')
  box.innerHTML=`<p><b>${count} verified · ${mints.length} of ${slots} slots used</b></p>${list}`+
   (!slots?'<p>Sign in with your holder wallet to unlock nominations.</p>':
    mints.length>=slots?'<p>Remove a nomination to free a slot.</p>':
    `<p>Public alerts are automatic. Nominating a token grants no project control or custom announcement rights.</p>
    <form><label>Solana mint address<input name="mint" value="${prefill}" required spellcheck="false" autocomplete="off" autocapitalize="none" placeholder="Paste the exact mint" maxlength="90"></label>
    <small>Minimum $5,000 pool liquidity</small><button type="submit">Preview token</button></form>
    <div class="cw-preview"></div>`)
 }
 async function privateAction(action,data){
  if(busy||!valid()||!viewer)return
  const rev=revision
  busy=true
  $('.cw-mine').inert=true
  notice(action==='mine'?'Checking ownership…':action==='preview'?'Checking the pool…':'Saving…')
  try{
   const result=await api('/watch/'+action,data)
   if(rev!==revision||!valid())return
   if(action==='preview'){
    const t=result.token
    if(t?.mint!==data.mint||!mintOK(t.pool))throw Error('The pool could not be verified.')
    preview=t
    $('.cw-preview').innerHTML=pool(t,true)+'<p>Check the mint and pool before confirming. Alerts are public. Your name and wallet stay off the feed.</p><button class="cw-primary" data-cw="add">Confirm nomination</button>'
    notice('')
   }else{
    if(!Array.isArray(result.mints)||!result.mints.every(mintOK)||!Number.isInteger(result.count)||!Number.isInteger(result.limit))throw Error('Recheck your holder access.')
    member=result;preview=null
    if(action==='add')prefill=''
    drawMine()
    notice(action==='mine'?'':action==='add'?'Nominated. Scans may take a few minutes.':'Removed. Other holders may still track this token.')
    if(action!=='mine')refresh()
   }
  }catch(err){
   if(valid()&&rev===revision)notice(err.message||'Could not check nominations. Try again.')
  }finally{
   if(rev===revision){busy=false;$('.cw-mine').inert=false}
  }
 }
 function resetAccount(){
  if(viewer===token())return
  revision++;member=preview=null;viewer=token();busy=false
  $('.cw-mine').inert=false;notice('');drawMine()
  if($('.cw-manage').open)privateAction('mine')
 }
 function filter(m,k){
  mint=m;kind=k;limit=10
  if(mint)favorites=false
  const url=new URL(location.href)
  if(mint)url.searchParams.set('watch',mint)
  else url.searchParams.delete('watch')
  history.replaceState(history.state,'',url)
  for(const b of panel.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b.dataset.filter===kind))
  render()
 }
 $('.cw-manage').ontoggle=()=>{if($('.cw-manage').open&&!member)privateAction('mine')}
 panel.oninput=ev=>{if(ev.target.name==='mint'){preview=null;notice('');$('.cw-preview').replaceChildren()}}
 panel.onsubmit=ev=>{
  ev.preventDefault()
  const m=ev.target.elements.mint.value.trim()
  if(!mintOK(m))return notice('Paste a complete Solana mint address.')
  privateAction('preview',{mint:m})
 }
 $('select').onchange=ev=>filter(ev.target.value,kind)
 panel.onclick=ev=>{
  resetAccount()
  const b=ev.target.closest('button')
  if(!b)return
  const a=b.dataset.cw
  if(a==='manage'){
   prefill=mint
   if(mint&&$('input[name=mint]')&&!busy){
    $('input[name=mint]').value=mint
    preview=null;$('.cw-preview').replaceChildren()
   }
   $('.cw-manage').open=true
   $('.cw-manage').scrollIntoView({block:'nearest'})
  }
  if(a==='reload')refresh()
  if(a==='login')login()
  if(a==='mine')privateAction('mine')
  if(a==='more'){limit+=10;render()}
  if(a==='reset'){favorites=false;filter('','')}
  if(a==='stars'){favorites=!favorites;filter('',kind)}
  if(b.dataset.starMint){
   const m=b.dataset.starMint,next=savedStars()
   if(next.has(m))next.delete(m)
   else next.add(m)
   if(next.size>100){$('.cw-star-note').textContent='You can star up to 100 tokens.';return}
   try{
    localStorage.setItem(starKey,JSON.stringify([...next]))
    stars=next;$('.cw-star-note').textContent='';render()
   }catch{$('.cw-star-note').textContent='Allow local storage to save starred tokens.'}
  }
  if(b.hasAttribute('data-filter'))filter(mint,b.dataset.filter)
  if(b.dataset.filterMint){filter(b.dataset.filterMint,'');$('.cw-main').scrollIntoView({block:'start'})}
  if(a==='add'&&preview&&preview.mint===$('input[name=mint]').value.trim())privateAction('add',{mint:preview.mint,pool:preview.pool})
  if(b.dataset.unlist&&confirm('Remove your nomination for '+b.dataset.unlist+'? Other nominations will stay active.'))privateAction('remove',{mint:b.dataset.unlist})
 }
 drawMine();refresh()
 const timer=setInterval(()=>{resetAccount();refresh(true)},60000)
 window.addEventListener('storage',resetAccount)
 window.addEventListener('pageshow',resetAccount)
 return ()=>{clearInterval(timer);window.removeEventListener('storage',resetAccount);window.removeEventListener('pageshow',resetAccount)}
}
