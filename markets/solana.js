import {shareButton} from './share-token.js?v=card2'
import {priceView} from './price-view.js?v=token2'
import {compareGroups} from './positioning.js?v=sol1'
import {stuck} from './stuck.js?v=3'

export const pulseHeading=`<details class="mk-source">
 <summary aria-label="MAXI Market Pulse, data source and pricing">MAXI Market Pulse<svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><circle cx="10" cy="10" r="8.25"/><path d="M10 9v5M10 6v.2"/></svg></summary>
 <p>Data provided by Hyperliquid. Prices shown are mark prices for perpetual futures. These reference prices can differ from spot prices.</p>
</details>`

const mintOK=v=>typeof v==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)
const number=v=>(typeof v==='number'||typeof v==='string'&&v.trim())&&Number.isFinite(+v)?+v:null
const unit=v=>number(v)==null?'—':v.toLocaleString('en-US',{maximumFractionDigits:4,signDisplay:'exceptZero'})
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null
const major=['SOL','BTC','ETH']
const time=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
export function solanaPools(pairs,mints){
 const byMint=new Map()
 for(const p of pairs){
  const t=p?.baseToken,mint=t?.address,liq=number(p?.liquidity?.usd)
  if(p?.chainId!=='solana'||!mintOK(mint)||!mints.has(mint)||!mintOK(p.pairAddress)||typeof t.symbol!=='string'||!/^[A-Z0-9._-]{1,24}$/i.test(t.symbol))continue
  if(liq<5000||!(number(p.priceUsd)>0)||byMint.get(mint)?.liquidityUsd>=liq)continue
  const buys=count(p.txns?.h24?.buys),sells=count(p.txns?.h24?.sells)
  const trades=buys===null||sells===null?null:buys+sells
  byMint.set(mint,{assetKey:'solana:'+mint,chainId:'solana',pairAddress:p.pairAddress,tokenAddress:mint,symbol:t.symbol.toUpperCase(),
   name:String(t.name||t.symbol).slice(0,90),priceUsd:+p.priceUsd,liquidityUsd:liq,volume24hUsd:number(p.volume?.h24),
   change24h:number(p.priceChange?.h24),buys,sells,trades,buys1h:count(p.txns?.h1?.buys),sells1h:count(p.txns?.h1?.sells)})
 }
 return [...byMint.values()]
}
// Compare only the same pool on this device. Switching to a deeper market
// must not appear as a deposit. Keep a single baseline for up to a day.
export function compareLiquidity(tokens,saved,now){
 const records=new Map()
 for(const r of Array.isArray(saved)?saved:[]){
  if(!mintOK(r?.mint)||!mintOK(r.pair)||!Number.isFinite(r.usd)||r.usd<=0||
     !Number.isSafeInteger(r.at)||now<r.at||now-r.at>86400000)continue
  records.set(r.mint+':'+r.pair,r)
 }
 for(const t of tokens){
  const mint=t.tokenAddress,pair=t.pairAddress,key=mint+':'+pair
  const prior=records.get(key)
  if(!prior)records.set(key,{mint,pair,usd:t.liquidityUsd,at:now})
  t.baseline=prior&&now-prior.at>=60000?prior:null
 }
 return [...records.values()].slice(-240)
}
async function dex(path){
 const r=await fetch('https://api.dexscreener.com/'+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8500)})
 if(!r.ok)throw Error()
 const d=await r.json()
 if(!Array.isArray(d))throw Error()
 return d
}
// Keep the attribution, measurement basis and capture time in every copy.
export function marketBrief(snapshot,coin,period='movement'){
 if(!major.includes(coin)||!['movement','hour'].includes(period))return ''
 const pair=compareGroups(snapshot).find(x=>x.coin===coin)
 if(pair?.gap==null)return ''
 const when=period==='hour'?'1h':'24h'
 const lines=[`MAXI Markets · ${coin} perpetuals · Hyperliquid`,
  `Sampled ${new Date(snapshot.at).toISOString().slice(0,16).replace('T',' ')} UTC`]
 for(const [name,key,share,group] of [['Monthly winners','winners',pair.x,snapshot],['Monthly losers','laggards',pair.y,snapshot.laggards]]){
  const change=snapshot[period]?.[key],delta=change?.[coin]?.delta
  const bias=share===50?'evenly split':Math.max(share,100-share).toFixed(1)+'% '+(share>50?'long':'short')
  lines.push(`${name} (${group.accounts} sampled) · ${bias} by open value.`)
  if(Number.isFinite(delta)&&change.matched>=3){
   lines.push(`Net change over ~${when} · ${unit(delta)} ${coin} across ${change.matched} matched wallets.`)
  }
 }
 lines.push(`Long shares differ by ${pair.gap.toFixed(1)} percentage points.`,
  'Small leaderboard sample. Position changes include closes. Other wallets may differ.')
 return lines.join('\n')
}
export function solanaDesk({body,state,money,percent,escapeHtml:e,assetHref,priceHistory,swapButton}){
 const spot=priceView({state,priceHistory,money,percent,assetHref,swapButton})
 let windowKey='movement',active='SOL',snapshot,stamp=0,waiting=false,failed=false,sort='volume24hUsd',tokens=[],checked=0,loading=false,offline=false,partial=false,limit=6
 let quotes=[],delayed=false,asOf=0
 const panel=()=>body.querySelector('#sol-desk')
 function pricing(){
  const el=panel()
  if(!el)return
  spot.refresh(el,active)
  const r=quotes.find(x=>x.name===active)
  el.querySelector('.mx-future-name').textContent=active+' perpetuals'
  el.querySelector('.sd-time').textContent=(delayed?'Delayed · ':'')+(asOf?time(asOf):delayed?'Marks unavailable':'Checking marks')
  el.querySelector('.sd-stats').innerHTML=`<div><span>Mark price</span><b>${money(r?.price)}</b></div>
    <div><span>24h change</span><b class="${r?.change<0?'mx-fall-text':r?.change>0?'mx-rise-text':''}">${percent(r?.change)}</b></div>
    <div><span>24h volume</span><b>${money(r?.volume,true)}</b></div>
    <div><span>Open interest</span><b>${money(r?.oi,true)}</b></div>
    <div><span>Hourly funding</span><b>${r?unit(r.funding)+'%':'—'}</b></div>`
 }
 function positions(){
  const box=panel()?.querySelector('.sd-compare')
  if(!box)return
  if(!snapshot){
   box.innerHTML=waiting?'Checking public positions…':'<p>Position data unavailable.</p><button data-update>Refresh wallets</button>'
   return
  }
  const changesOpen=[...box.querySelectorAll('.mx-breakdown')].map(d=>d.open)
  const gainsOpen=box.querySelector('.mx-gains')?.open
  const expanded=box.querySelector('.sd-method')?.open
  const briefOpen=box.querySelector('.sd-brief')?.open
  const brief=failed||snapshot.stale||Date.now()-snapshot.at>690000?'':marketBrief(snapshot,active,windowKey)
  const p=compareGroups(snapshot).find(x=>x.coin===active)
  const move=snapshot[windowKey]
  const period=windowKey==='hour'?'1h':'24h'
  const line=(title,g,v,side)=>{
   const m=move?.[side],d=m?.[active]
   const pct=Number.isFinite(v)?v:null
   const change=d?`<div class="sd-changes">
     <div class="sd-between"><span>Long size</span><b>${unit(d.longChange)} ${active}</b></div>
     <div class="sd-between"><span>Short size</span><b>${unit(d.shortChange)} ${active}</b></div>
     <div class="sd-between"><span>Net change</span><b>${unit(d.delta)} ${active}</b></div>
     <small>${e(d.changed)} of ${e(m.matched)} matched wallets changed size or side.</small>
     ${d.flips?`<small>Switched to long · ${e(d.toLong)} &nbsp; To short · ${e(d.flips-d.toLong)}</small>`:''}
    </div>`:`<small>${move?'Fewer than three matching wallets.':'No comparable '+period+' snapshot yet.'}</small>`
   return `<div class="sd-line"><div class="mx-between"><b>${title}</b><small>${g?.accounts||0} wallets</small></div>${pct===null?'No exposure data':`<div class="sd-meter"><i style="width:${pct}%"></i></div><div class="sd-between"><b class="sd-green">${pct.toFixed(1)}% long</b><b class="sd-red">${(100-pct).toFixed(1)}% short</b></div>`}
    <details class="mx-breakdown" ${changesOpen[side==='winners'?0:1]?'open':''}><summary>${period} position changes</summary>${change}</details></div>`
  }
  const top=snapshot.top?.filter(x=>x.coin===active).slice(0,3)
  box.innerHTML=`<div class="sd-between"><h3>${active} positioning</h3><small>${failed||snapshot.stale||Date.now()-snapshot.at>690000?'Delayed · ':''}${time(snapshot.at)}</small></div>
   <div class="sd-between sd-period"><small><button data-update>Refresh wallets</button></small><div role="group" aria-label="Position changes">${[['hour','1h'],['movement','24h']].map(([key,title])=>`<button data-window="${key}" aria-pressed="${windowKey===key}">${title}</button>`).join('')}</div></div>
   <div class="sd-groups">${line('Monthly winners',snapshot,p?.x,'winners')}${line('Monthly losers',snapshot.laggards,p?.y,'laggards')}</div>
   <p>${p?.gap!=null?`<b>${p.gap.toFixed(1)} percentage points</b> between long shares${p.opposite?' · Opposite majority positions':''}`:'Both groups need open positions for comparison.'}</p>
   ${brief?`<details class="sd-brief" ${briefOpen?'open':''}><summary>Creator brief</summary><p>${e(brief)}</p><button data-copy-brief>Copy brief</button><span role="status"></span></details>`:''}
   ${top?.length?`<details class="mx-gains" ${gainsOpen?'open':''}><summary>Largest open gains in sample</summary>${top.map(t=>`<div class="sd-between sd-trade"><b>${active} ${e(t.side)}</b><span>${t.leverage?e(t.leverage)+'× leverage':'—'}</span><strong>+${money(t.pnl)} unrealized</strong></div>`).join('')}</details>`:''}
   <details class="sd-method" ${expanded?'open':''}><summary>How this sample works</summary>Up to ${snapshot.limit===15?15:5} per group from the first ${snapshot.sample===500?500:100} Hyperliquid leaderboard entries. Winners have the highest positive monthly dollar P&amp;L and positive lifetime P&amp;L. Losers have the largest monthly losses. Bars use USD exposure. Counts include wallets without this coin. This small sample can change and does not represent the market. Net change compares signed coin quantities for at least three wallets in the same group at both snapshots, ${period} apart (±5 min). Positive size changes mean the indicated side grew. Net change equals the change in longs minus the change in shorts. A flip crosses from long to short or vice versa. Changes include closing positions. They do not measure cash flows. ${move?'Prior sample '+new Date(move.from).toLocaleString():''}</details>`
 }
 async function load(){
  if(waiting)return
  waiting=true;stamp=Date.now();positions()
  try{
   const d=await window.MF.api('/market/radar')
   if(!Array.isArray(d.items)||!Number.isFinite(d.at)||!Number.isInteger(d.accounts)||d.laggards&&!Number.isInteger(d.laggards.accounts))throw Error()
   if(!snapshot&&!d.movement&&d.hour)windowKey='hour'
   snapshot=d;failed=false
  }catch{failed=true}
  finally{waiting=false;positions()}
 }
 const activity=new Map()
 async function community(box){
  const a=tokens.find(t=>t.tokenAddress===box.dataset.activity)
  if(!a||!box.open)return
  const old=activity.get(a.assetKey)
  if(old&&Date.now()-old.at<60000){box.querySelector('output').textContent=old.text;return}
  const output=box.querySelector('output')
  output.textContent='Checking the Floor…'
  try{
   const d=await window.MF.api('/market/community?'+new URLSearchParams({asset:a.symbol,key:a.assetKey}))
   if(!Array.isArray(d.posts)||!Array.isArray(d.live)||d.symbol!==a.symbol)throw Error()
   const text='Ticker activity · '+d.posts.length+' recent posts shown · '+d.live.length+' live now. Other tokens may share this ticker.'
   activity.set(a.assetKey,{at:Date.now(),text})
   output.textContent=text
  }catch{output.textContent='Ticker activity unavailable. Close and reopen to retry.'}
 }
 function renderTokens(){
  const list=panel()?.querySelector('.sd-list')
  if(!list)return
  const opened=new Set([...list.querySelectorAll('details[open]')].map(x=>x.dataset.activity))
  state.discovery=tokens
  const all=panel().classList.contains('mx-discovery')
  const count=all?limit:3
  list.innerHTML=tokens.slice().sort((a,b)=>(b[sort]??-Infinity)-(a[sort]??-Infinity)).slice(0,count).map(a=>{
   const key=a.assetKey,m=a.tokenAddress,watching=state.watchlist.has(key)
   return `<article><div class="mx-token-id">${window.MF.coinImage(a)}<a href="${assetHref(a)}"><b>$${e(a.symbol)}</b></a><button class="sd-mint" data-mint="${m}" title="Copy mint address" aria-label="Copy mint address for ${e(a.symbol)}">${m.slice(0,5)}…${m.slice(-5)} <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="7" y="7" width="11" height="11" rx="2"/><path d="M4 13H2V2H13V4"/></svg></button></div>
    <div>${money(a.priceUsd)}<small class="${a.change24h<0?'sd-red':'sd-green'}">${percent(a.change24h)} 24h</small></div>
    <div>${money(a.liquidityUsd,true)}<small>Liquidity</small></div><div>${money(a.volume24hUsd,true)}<small>24h volume</small></div>
    <div>${sort==='trades'?(a.trades??'—')+'<small>Trades · 24h</small>':(a.buys??'—')+' / '+(a.sells??'—')+'<small>Buys / sells · 24h</small>'}</div>
    <a class="mx-community" href="/c/token/?asset=${encodeURIComponent(key)}">Community</a>
    <div class="mx-pool-actions">${shareButton(a,true)}
     <button data-watch="${key}" aria-pressed="${watching}" aria-label="Watch ${e(a.symbol)}"><svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21" stroke="currentColor" stroke-width="2" fill="${watching?'currentColor':'none'}"><path d="M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z"/></svg></button></div>
    <details data-activity="${m}" ${opened.has(m)?'open':''}><summary>Pool &amp; activity</summary>
     <div><b>Last hour</b> · ${a.buys1h??'—'} buys / ${a.sells1h??'—'} sells</div>
     <div>${a.baseline?'USD liquidity '+percent((a.liquidityUsd/a.baseline.usd-1)*100)+' since '+e(new Date(a.baseline.at).toLocaleString())+' in this pool on this device.':'Check again in a minute for a same-pool liquidity comparison on this device.'}</div>
     <output aria-live="polite"></output>
     <a href="/c/token/?asset=${encodeURIComponent(key)}#Work">Community roles</a> <a href="/district/#jobs?group=Community+roles">All community roles</a> <a href="${assetHref(a)}">Chart &amp; discussion</a> <a target="_blank" rel="noopener noreferrer" href="https://dexscreener.com/solana/${a.pairAddress}">View pool</a>
    </details></article>`
  }).join('')+(tokens.length>count?(all?'<button data-next>Show more</button>':'<button data-tool="discover">View all tokens</button>'):'')
  panel().querySelector('.sd-status').textContent=[loading?'Refreshing…':offline?'Update failed':partial?'Latest profiles unavailable':'',checked?'Checked '+time(checked):'',!loading&&!tokens.length?'No matching pools. Search by mint above.':''].filter(Boolean).join(' · ')
 }
 let saved=''
 const savedMints=()=>[...state.watchItems.keys()].filter(k=>k.startsWith('solana:')).join(',')
 async function discover(){
  if(loading)return
  loading=true;saved=savedMints();renderTokens()
  try{
   const mints=new Set([stuck.tokenAddress])
   for(const a of state.watchItems.values())if(a.chainId==='solana'&&mintOK(a.tokenAddress)&&mints.size<10)mints.add(a.tokenAddress)
   partial=false
   try{
    for(const a of await dex('token-profiles/latest/v1'))if(a?.chainId==='solana'&&mintOK(a.tokenAddress)&&mints.size<30)mints.add(a.tokenAddress)
   }catch{partial=true}
   tokens=solanaPools(await dex('tokens/v1/solana/'+[...mints].join(',')),mints)
   checked=Date.now();offline=false
   const key='mf.pool.baselines.v1'
   let prior=[]
   try{prior=JSON.parse(localStorage.getItem(key))}catch{}
   const records=compareLiquidity(tokens,prior,checked)
   try{localStorage.setItem(key,JSON.stringify(records))}catch{}
  }catch{offline=true}
  finally{loading=false;renderTokens();if(panel()&&saved!==savedMints())discover()}
 }
 function show(rows,old,last,view,coin){
  const discovery=view==='discover'
  if(!discovery&&major.includes(coin))active=coin
  quotes=rows;delayed=old;asOf=last
  if(!panel()){
   body.innerHTML=`<section id="sol-desk">
    <section class="mx-chart" aria-label="Spot chart"></section>
    <section class="mx-directory" aria-label="Choose a coin"></section>
    <section class="mx-futures"><div class="mx-between"><h3 class="mx-future-name"></h3><small class="sd-time"></small></div>
     <div class="sd-stats"></div><div class="sd-actions"></div>
     <details class="mx-source"><summary>Data source</summary>Hyperliquid perpetual futures. Mark prices can differ from the spot chart. Alerts and comparisons use perpetuals.</details>
    </section>
    <section class="sd-compare" aria-label="Trader positioning"></section>
    <section id="sd-discover"><div class="sd-between"><h3>Solana tokens</h3><button class="cw-open" data-tool="community-watch">Whale alerts</button><select aria-label="Rank Solana pools"><option value="volume24hUsd">24h volume</option><option value="liquidityUsd">Liquidity</option><option value="change24h">24h change</option><option value="trades">24h trades</option></select></div>
    <details class="mx-pool-info"><summary>Unverified listings · DEX Screener</summary>Latest profiles, $STUCK and up to nine saved mints. The deepest returned pool per token needs at least $5K in liquidity. A wallet can make multiple trades. Tap a mint to copy it.</details>
    <div class="sd-between"><small class="sd-status"></small><button data-dex>Refresh pools</button></div><small class="sd-copy" role="status"></small><div class="sd-list"></div></section></section>`
   const el=panel()
   el.addEventListener('toggle',ev=>{
    if(ev.target.matches('details[data-activity]'))community(ev.target)
   },true)
   el.onclick=ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    if(b.hasAttribute('data-copy-brief')){
     const notice=b.nextElementSibling
     if(failed||snapshot.stale||Date.now()-snapshot.at>690000){notice.textContent='Refresh wallets first.';return}
     Promise.resolve().then(()=>navigator.clipboard.writeText(b.previousElementSibling.textContent))
      .then(()=>notice.textContent='Copied',()=>notice.textContent='Select the text above to copy.')
    }
    if(b.matches('.sd-mint')){
     const status=el.querySelector('.sd-copy')
     Promise.resolve().then(()=>navigator.clipboard.writeText(b.dataset.mint))
      .then(()=>status.textContent='Mint copied · '+b.dataset.mint,()=>status.textContent='Mint · '+b.dataset.mint)
    }
    if(b.dataset.window){
     windowKey=b.dataset.window;positions()
     el.querySelector('[data-window="'+windowKey+'"]').focus({preventScroll:true})
    }
    if(b.dataset.major){
     active=b.dataset.major
     const url=new URL(location.href)
     if(active==='SOL')url.searchParams.delete('coin')
     else url.searchParams.set('coin',active)
     history.replaceState(history.state,'',url)
     update();el.querySelector('[data-major="'+active+'"]').focus({preventScroll:true})}
    if(b.hasAttribute('data-dex'))discover()
    if(b.hasAttribute('data-next')){limit+=6;renderTokens()}
    if(b.hasAttribute('data-update'))load()
   }
   el.querySelector('select').value=sort
   el.querySelector('select').onchange=ev=>{sort=ev.target.value;renderTokens()}
  }
  panel().classList.toggle('mx-discovery',discovery)
  panel().querySelector('#sd-discover h3').textContent=discovery?'Discover Solana tokens':'Solana tokens'
  if(!discovery)update()
  renderTokens()
  if(!discovery&&Date.now()-stamp>(failed?60000:300000))load()
  if(Date.now()-checked>300000||(!loading&&saved!==savedMints()))discover()
 }
 function update(){
  pricing();positions()
  const el=panel()
  if(el&&!el.querySelector('.sd-actions [data-coin="'+active+'"]'))el.querySelector('.sd-actions').innerHTML=`<button data-tool="compare" data-coin="${active}">Compare</button><button data-tool="alerts" data-coin="${active}">Set alert</button>`
 }
 return {show,selected:()=>active,renderTokens(){if(!panel())return;spot.update();renderTokens();if(saved!==savedMints()&&!loading)discover()}}
}
