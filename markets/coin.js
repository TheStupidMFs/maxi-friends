import {aggregate,postTime} from './chart-tools.js?v=1'
import {poolURL,poolHistory} from './pools.js?v=r1'
import {publicData,getQuote,getSwaps,byWallet,tradeSummary,chartOptions,chartLink,ranges,day} from './stuck.js?v=3'
import {plot} from './price-plot.js?v=desk3'

const short=address=>address.slice(0,5)+'…'+address.slice(-5)
const out='target="_blank" rel="noopener noreferrer"'
const time=t=>new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
const group=(name,options)=>`<div class="cp-switch" role="group" aria-label="${name}">${options.map(([key,label],i)=>
  `<button data-${name}="${key}" aria-pressed="${!i}">${label}</button>`).join('')}</div>`

export function mountCoin({node,asset,state,watches,api,escapeHtml:esc,money,percent,toast,contract,introduce}){
  const $=s=>node.querySelector(s)
  const key=asset.assetKey
  let {advanced,range,candles,wallet,side}=chartOptions(location.search)
  let factor=1,overlay=false
  let picked=null,query='',limit=12,swaps=null,swapError=false,swapTime=0
  let chartRequest=0,community,tab='Floor',series,historyError=false
  const cache=new Map()
  node.dataset.assetKey=key
  node.dataset.symbol=asset.symbol
  node.removeAttribute('aria-live')
  node.classList.add('cp')
  node.hidden=false
  document.title='$STUCK · Maxi Friends Markets'
  node.innerHTML=`<div class="cp-row cp-back"><a href="/markets/">Markets</a>
    <button data-share>Copy link</button></div>
    <header class="cp-head">
      <img alt="" class="token-cover" referrerpolicy="no-referrer" src="https://cdn.dexscreener.com/cms/images/mrbHw7Rn3Vj6UL2o?width=1500&amp;height=500&amp;quality=95&amp;format=auto">
      <div class="cp-token"><span class="cp-icon">S</span><div><h1>$STUCK</h1><b>Stuck to 5M</b></div></div>
      <div class="cp-price"><strong>—</strong><span>Checking price…</span></div>
      <div class="cp-watch"><button data-watch-large data-watch="${key}" disabled>Checking watchlist…</button><p></p></div>
      <div class="cp-contract">Solana · PumpSwap · Unverified ${contract(asset)}</div>
    </header>
    <div class="token-news" hidden><b>Team update</b><span></span></div>
    <div class="cp-stats"></div>
    <nav class="cp-nav" aria-label="Market view">
      <button data-view="overview">USD · Gecko</button>
      <button data-view="advanced">Wallets</button>
      <a class="cp-community" href="/c/stuck/">Community</a>
    </nav>
    <div class="cp-grid">
      <div class="cp-main">
        <section class="cp-card premium-chart-panel">
          <div class="cp-chart-title"><strong>Price <span>USD</span></strong><select aria-label="Price interval" class="cp-interval"></select>
            <button data-wide aria-pressed="false"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/></svg><span>Expand</span></button></div>
          <div class="cp-row cp-controls">
            ${group('style',[['line','Line'],['candles','Candles']])}
            ${group('range',Object.keys(ranges).map(k=>[k,k.toUpperCase()]))}
          </div>
          <div class="cp-selection" hidden></div><div class="cp-summary" hidden></div>
          <div class="cp-bucket" hidden></div>
          <div class="cp-plot">
            <output aria-live="off"></output>
            <svg tabindex="0" role="img" aria-label="STUCK price in US dollars. Use left and right arrows to inspect prices."></svg>
            <div class="cp-empty" hidden></div>
          </div>
          <div class="cp-foot cp-row"><span class="cp-source"></span><button data-refresh>Refresh</button></div>
        </section>
      </div>
      <aside class="cp-card cp-wallets" hidden>
        <div class="cp-row"><h2>Active wallets</h2><span class="cp-number"></span></div>
        <p class="cp-swap-status" role="status" hidden></p>
        <p>Select a wallet to see trades on the chart. Ranked by recent volume.</p>
        <input type="search" aria-label="Search wallet address" placeholder="Search wallet address" autocomplete="off" spellcheck="false">
        <div class="cp-results"></div>
        <div class="cp-tks"><b>Explore on TKS</b><p>This view uses recent PumpSwap trades from GeckoTerminal. Select TKS for on-chain activity when available.</p>
          <a href="https://terminal.tks.zone/${asset.tokenAddress}" ${out}>Open TKS Terminal</a></div>
      </aside>
      <section class="cp-card cp-trades" hidden>
        <div class="cp-row"><h2>Recent trades</h2>${group('side',[['','All'],['Buy','Buys'],['Sell','Sells']])}</div>
        <div class="cp-flow"></div><div class="cp-rows"></div>
      </section>
      <div class="cp-rail">
      <section class="cp-range-card cp-card" hidden></section>
      <section class="cp-card cp-social">
        <div class="cp-row"><h2>$STUCK on Maxi</h2><a class="cp-post" href="/?discuss=STUCK">Post a take</a></div>
        ${group('community',[['Floor','The Floor'],['People','People'],['Live','Live'],['Calls','Convictions']])}
        <div class="cp-feed">Checking the Floor…</div>
        <div class="token-about"></div><a class="cp-hub" href="/c/stuck/">Visit $STUCK community<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></a>
      </section>
      </div>
    </div>
    <footer>Quotes from <a ${out} href="https://dexscreener.com/solana/${asset.pairAddress}">DEX Screener</a> · Chart and trades from <a ${out} href="https://www.geckoterminal.com/solana/pools/${asset.pairAddress}">GeckoTerminal</a>. Data may be delayed.</footer>`

  let imageVersion=0
  function image(el,src){
    if(!src)return
    const version=++imageVersion
    const img=new Image()
    img.referrerPolicy='no-referrer'
    img.alt=''
    img.onload=()=>{if(version===imageVersion)el.replaceChildren(img)}
    img.src=src
  }
  node.addEventListener('pointerdown',e=>{
    if(e.target.closest('.cp-main,.cp-nav'))node.dataset.exploring='1'
  })
  const cover=$('.token-cover')
  cover.onerror=()=>cover.hidden=true
  cover.onload=()=>cover.hidden=false
  image($('.cp-icon'),'https://cdn.dexscreener.com/cms/images/q4K-PJoRTAMzzIbK?width=800&height=800&quality=95&format=auto')
  function identity(p={}){
    if(p.banner)cover.src=p.banner
    if(p.logo)image($('.cp-icon'),p.logo)
    $('.token-news').hidden=!p.announcement
    $('.token-news span').textContent=p.announcement||''
    const links=[['Website',p.website],['X',p.x],['Telegram',p.telegram]].filter(([,v])=>/^https:\/\//.test(v||''))
    $('.token-about').innerHTML='<b>About $STUCK</b><p>'+esc(p.bio||'Stuck to 5M · Solana · PumpSwap')+'</p>'+
      links.map(([label,href])=>'<a '+out+' href="'+esc(href)+'">'+label+'</a>').join('')
  }
  identity({website:'https://tks.zone/stuck',x:'https://x.com/_thekonrad',telegram:'https://t.me/StuckTo5m'})
  api('/token/stuck/profile',{signal:AbortSignal.timeout(10000)}).then(d=>{if(d.profile)identity(d.profile)}).catch(()=>{})
  const intervals={'1d':[15,30,60,240],'7d':[60,240,720,1440],'30d':[240,720,1440],'1y':[1440,10080]}
  function intervalOptions(){
    const choices=intervals[range]
    factor=1
    $('.cp-interval').innerHTML=choices.map(n=>'<option value="'+n/choices[0]+'">'+(n<60?n+' min':n<1440?n/60+' hr':n/1440+'d')+'</option>').join('')
  }
  intervalOptions()
  $('.cp-interval').onchange=e=>{factor=Number(e.target.value);picked=null;renderTrades();draw()}
  $('.cp-plot').addEventListener('chart-trades',()=>{overlay=true;if(!swaps)refreshSwaps()})
  function pressed(name,value){
    node.querySelectorAll('[data-'+name+']').forEach(b=>b.setAttribute('aria-pressed',b.dataset[name]===value))
  }
  function view(){
    node.classList.toggle('advanced',advanced)
    pressed('view',advanced?'advanced':'overview')
    $('[data-view=overview]').setAttribute('aria-pressed','true')
    pressed('range',range)
    pressed('style',candles?'candles':'line')
    $('.cp-trades').hidden=$('.cp-wallets').hidden=!advanced
    if(advanced&&!swaps)refreshSwaps()
    renderTrades()
    draw()
  }
  function watch(){
    const b=$('[data-watch-large]'),on=state.watchlist.has(key)
    b.disabled=!!state.watchError
    b.textContent=state.watchError?'Watchlist unavailable':on?'WATCHING':'ADD TO WATCHLIST'
    b.classList.toggle('active',on)
    introduce(asset,community)
  }
  function social(){
    const feed=$('.cp-feed')
    pressed('community',tab)
    if(tab==='Calls'){
      feed.innerHTML='<p>Scored price targets aren’t available for $STUCK yet. Share your outlook on the Floor or explore calls on supported markets.</p><a href="/community/#calls">Open Conviction Tracker</a>'
      return
    }
    if(!community){feed.textContent='Loading community…';return}
    const {posts=[],live=[],watchCount=0}=community
    if(community.error){feed.innerHTML='<p>Community data unavailable.</p><button data-retry>Try again</button>';return}
    if(tab==='People'){
      feed.innerHTML=`<strong>${Number(watchCount)} watching</strong><div class="people-here"></div>`
      introduce(asset,community)
    }else if(tab==='Live'){
      feed.innerHTML=live.length?live.map(c=>`<article><a href="/live/?channel=${encodeURIComponent(c.uid)}">${esc(c.displayName)} · LIVE</a><p>${esc(c.title)}</p></article>`).join(''):
        '<p>No one is live on $STUCK right now.</p><a href="/live/">Browse live streams</a>'
    }else{
      feed.innerHTML=posts.length?posts.map(p=>`<article><a href="/people/${Number(p.employeeId)}">${esc(p.author)}</a>
        <p>${esc(p.body)}</p><a href="/?post=${Number(p.id)}&thread=1">Open thread</a></article>`).join('')+
        '<p>Posts match the ticker and may refer to other contracts.</p>':
        '<p>No $STUCK posts yet. What are you watching on this chart?</p>'
    }
  }
  async function refreshCommunity(){
    community=null
    social()
    try{community=await api('/market/community?asset=STUCK&key='+encodeURIComponent(key),{signal:AbortSignal.timeout(12000)})}
    catch{community={error:true}}
    node.chartPosts=(community.posts||[]).map(p=>({...p,time:postTime(p.createdAt)})).filter(p=>Number.isSafeInteger(p.id)&&Number.isFinite(p.time))
    social()
    node.onfloorupdate?.()
    draw()
  }
  function stats(){
    $('.cp-stats').innerHTML=[['Market cap',asset.marketCapUsd],['Liquidity',asset.liquidityUsd],['24h volume',asset.volume24hUsd]].map(([k,v])=>
      `<div>${k}<b>${money(v,true)}</b></div>`).join('')
  }
  async function refreshQuote(){
    try{
      Object.assign(asset,await getQuote())
      $('.cp-price').innerHTML=`<strong>${money(asset.priceUsd)}</strong><span class="${asset.change24h>0?'Buy':asset.change24h<0?'Sell':''}">${percent(asset.change24h)} · 24h</span>`
      stats()
    }catch{
      $('.cp-price span').textContent=asset.updatedAt?'Last quote · '+time(asset.updatedAt):'Quote unavailable'
    }
  }
  function activeSwaps(){
    return (swaps||[]).filter(t=>(!wallet||t.wallet===wallet)&&
      (picked==null||t.time>=picked&&t.time<picked+series.stepMs*factor))
  }
  function linkForView(){
    return chartLink({advanced,range,candles,wallet,side})+(advanced?'':'&view=overview')
  }
  function pick(timestamp){
    picked=timestamp===picked?null:timestamp
    side=''
    window.history.replaceState(null,'',linkForView())
    limit=12
    renderTrades()
    draw()
  }
  function draw(){
    const area=$('.cp-plot'),empty=$('.cp-empty')
    const markers=advanced&&(wallet||picked!=null)?activeSwaps().filter(t=>!side||side===t.side):[]
    const bucket=$('.cp-bucket')
    bucket.hidden=!advanced||!series||wallet||!swaps?.length
    if(!bucket.hidden){
      if(picked==null)bucket.textContent='Select a chart point to inspect recent trades.'
      else{
        const date=new Date(picked).toLocaleDateString('en-US',{month:'short',day:'numeric'})
        bucket.innerHTML='<b>'+date+' · '+time(picked)+'</b> · '+markers.length+' recent trades '+
          (markers.length?'<button data-jump>View</button>':'')+'<button data-reset>Clear ×</button>'
      }
    }
    $('.cp-selection').hidden=!(advanced&&wallet)
    $('.cp-summary').hidden=!(advanced&&wallet)
    if(advanced&&wallet){
      const rows=activeSwaps()
      const summary=tradeSummary(rows)
      $('.cp-summary').innerHTML=rows.length?`<div class="cp-metrics">${['Buy','Sell'].map(kind=>{
        const data=summary[kind]
        return `<div><b class="${kind}">${kind==='Buy'?'Bought':'Sold'} · ${data.count}</b><strong>${money(data.volume,data.volume>=10000)}</strong>
          <span>Avg. price ${money(data.average)}</span></div>`
      }).join('')}</div><div class="cp-row"><small>Reported swaps only · Past 24h</small><button data-jump>View trades</button></div>`:
        '<p>'+(swaps?'No trades for this wallet in the latest sample.':swapError?'Wallet data unavailable. Try Refresh.':'Checking recent trades…')+'</p>'
    }
    if(advanced&&wallet)$('.cp-selection').innerHTML=`<a href="https://solscan.io/account/${wallet}" ${out}>${short(wallet)}</a><button data-copy-wallet>Copy address</button><button data-clear>Clear</button>`
    const card=$('.cp-range-card')
    card.hidden=!series
    if(series){
      const {highUsd:hi,lowUsd:lo,currentUsd:last,changePercent:change}=series.stats
      const position=hi===lo?50:Math.max(0,Math.min(100,(last-lo)*100/(hi-lo)))
      card.innerHTML=`<div class="cp-row"><h2>${range.toUpperCase()} range</h2><b class="${change>=0?'Buy':'Sell'}">${percent(change)}</b></div>
      <div class="cp-track" aria-hidden="true"><i style="left:${position}%"></i></div>
      <div class="cp-row"><span>Low<b>${money(lo)}</b></span><span>High<b>${money(hi)}</b></span></div>
      <p>Last close · ${money(last)}</p>`
    }
    empty.hidden=!!series
    area.querySelector('svg').style.visibility=series?'visible':'hidden'
    $('.cp-source').textContent='GeckoTerminal · USD'
    if(!series){
      area.querySelector('output').textContent=''
      empty.textContent=historyError?'Chart unavailable for this range. Try another range or refresh.':'Loading chart…'
      return
    }
    const step={'1d':'15m','7d':'1h','30d':'4h','1y':'1d'}[range]
    $('.cp-source').textContent=`${step} · GeckoTerminal · ${series.partial?'Dashed gaps · ':''}Fetched ${time(series.asOf)}`
    if(historyError)$('.cp-source').textContent='Refresh failed · Last fetched '+time(series.asOf)
    const stepMs=series.stepMs*factor
    const points=factor===1?series.points:aggregate(series.points,stepMs)
    const data={...series,points,stepMs,trades:[...(swaps||[])].reverse(),filtered:advanced&&!!(wallet||picked!=null)}
    plot(area,data,markers,candles,money,advanced&&!wallet&&swaps?.length?pick:null,picked)
  }
  async function history(force=false){
    const request=++chartRequest,selection=range
    historyError=false
    const args={chain:'solana',pool:asset.pairAddress,token:asset.tokenAddress,range}
    const cached=cache.get(range)
    if(!force&&cached&&Date.now()-cached.asOf<60000){series=cached;draw();return}
    if(series?.range!==range)series=null
    draw()
    try{
      const raw=await publicData(poolURL(args)),asOf=Date.now()
      const data={...poolHistory(raw,args,asOf),asOf}
      if(!data.hasCandles)throw Error('Missing candles')
      if(request!==chartRequest)return
      cache.set(selection,data)
      series=data
    }catch{if(request===chartRequest)historyError=true}
    if(request===chartRequest)draw()
  }
  function walletList(){
    const status=$('.cp-swap-status')
    status.hidden=!swapError||!swaps
    if(!status.hidden)status.textContent='Update failed. Showing trades fetched at '+time(swapTime)+'.'
    const wallets=byWallet(swaps||[])
    $('.cp-number').textContent=swaps?wallets.length:''
    const matches=wallets.filter(t=>t.wallet.includes(query))
    $('.cp-results').innerHTML=matches.length?matches.map(t=>`<button data-wallet="${t.wallet}" title="${t.wallet}" aria-pressed="${wallet===t.wallet}">
      <b>${short(t.wallet)}</b><span><i class="Buy">${t.Buy}B</i> / <i class="Sell">${t.Sell}S</i></span><strong>${money(t.volume)}</strong></button>`).join(''):
      `<p>${swapError&&!swaps?'Trades unavailable. Use Refresh to retry.':!swaps?'Loading wallets…':query?'No matching address in recent trades.':'No swaps in the past day.'}</p>`
  }
  function renderTrades(){
    if(!advanced)return
    walletList()
    pressed('side',side)
    const list=activeSwaps()
    const totals=tradeSummary(list)
    const buy=totals.Buy.volume,sell=totals.Sell.volume
    const filtered=list.filter(t=>!side||side===t.side)
    const count=side?`${filtered.length} ${side.toLowerCase()}${filtered.length===1?'':'s'} of ${list.length}`:list.length
    const period=picked!=null?'Selected interval, past 24h':'Past 24h'
    const caption=swaps?`${count} reported ${list.length===1?'swap':'swaps'} · ${period}${wallet?' · Selected wallet':''}${swapError?' · Last fetched '+time(swapTime):''}`:
      swapError?'Trades unavailable':'Loading trades…'
    $('.cp-flow').innerHTML=`<p>${caption}</p>`+
      (picked!=null||wallet?'<button data-clear>Show all trades ×</button>':'')+
      (list.length?`<div class="cp-row"><b class="Buy">Buys ${money(buy)}</b><b class="Sell">Sells ${money(sell)}</b></div>
        <div class="cp-meter"><div style="width:${100*buy/(buy+sell)}%"></div></div>`:'')
    $('.cp-rows').innerHTML=filtered.length?`<div class="cp-tr"><span>Side</span><span>Wallet</span><span>Value</span><span>Price</span><span>Tx</span></div>`+
      filtered.slice(0,limit).map(t=>`<div class="cp-tr">
        <strong class="${t.side}">${t.side}</strong>
        <button data-wallet="${t.wallet}" title="${t.wallet}">${short(t.wallet)}</button>
        <b>${money(t.volume)}<small class="cp-unit">at ${money(t.price)}</small></b><span>${money(t.price)}</span>
        <a href="https://solscan.io/tx/${t.hash}" title="${esc(new Date(t.time).toLocaleString())} · Solscan" ${out}>${time(t.time)}</a></div>`).join('')+
      (filtered.length>limit?'<button class="cp-more" data-cp-more>Show more trades</button>':''):
      (list.length?'<p>No trades match this filter.</p>':swaps&&wallet?'<p>No recent trades for the selected wallet.</p>':'')
  }
  let loading
  function refreshSwaps(){
    if(loading)return loading
    loading=getSwaps().then(rows=>{
      swaps=rows
      swapTime=Date.now()
      swapError=false
      if(!rows.length)picked=null
    }).catch(()=>{
      swapError=true
      if(swaps&&Date.now()-swapTime<15*60000)swaps=swaps.filter(t=>t.time>=Date.now()-day)
      else swaps=null
      if(!swaps?.length)picked=null
    }).finally(()=>{
      loading=null
      renderTrades()
      draw()
    })
    return loading
  }
  async function refresh(){
    const b=$('[data-refresh]')
    if(b.disabled)return
    b.disabled=true
    b.textContent='Updating…'
    try{await Promise.allSettled([refreshQuote(),history(true),(advanced||overlay)&&refreshSwaps()])}
    finally{b.disabled=false;b.textContent='Refresh'}
  }
  function select(value){
    picked=null
    wallet=value
    query=$('.cp-wallets input').value=''
    side=''
    limit=12
    renderTrades()
    draw()
    if(wallet){
      const top=$('.cp-controls').getBoundingClientRect().top
      if(top<60||top>innerHeight/2)$('.cp-controls').scrollIntoView({block:'start'})
    }
  }
  $('.cp-wallets input').oninput=e=>{query=e.target.value.trim();walletList()}
  node.addEventListener('click',async e=>{
    const b=e.target.closest('button')
    if(!b)return
    const d=b.dataset
    if('wide' in d){
      const wide=node.classList.toggle('cp-wide')
      node.querySelectorAll('[data-wide]').forEach(btn=>{
        btn.setAttribute('aria-pressed',String(wide))
        btn.querySelector('span').textContent=wide?'Collapse':'Expand'
      })
      if(wide)b.scrollIntoView({block:'center'})
    }
    if(d.view){
      advanced=d.view==='advanced'&&(!advanced||b.dataset.fromTks==='yes')
      delete b.dataset.fromTks
      picked=null
      if(!advanced){wallet='';side='';query=$('.cp-wallets input').value=''}
      view()
    }
    if('jump' in d)$('.cp-trades').scrollIntoView({block:'start'})
    if('reset' in d)pick(null)
    if(d.range){picked=null;limit=12;renderTrades();range=d.range;intervalOptions();pressed('range',range);history()}
    if(d.style){candles=d.style==='candles';pressed('style',d.style);draw()}
    if(d.wallet)select(d.wallet)
    if('clear' in d)select('')
    if('side' in d){side=d.side;limit=12;renderTrades();draw()}
    if('cpMore' in d){limit+=25;renderTrades()}
    if(d.view||d.range||d.style||d.wallet||'side' in d||'clear' in d||'reset' in d)
      window.history.replaceState(null,'',linkForView())
    if('refresh' in d)refresh()
    if('retry' in d)refreshCommunity()
    if(d.community){tab=d.community;social()}
    if('copyWallet' in d){
      try{await navigator.clipboard.writeText(wallet);toast('Wallet address copied')}
      catch{window.prompt('Copy wallet address',wallet)}
    }
    if('share' in d){
      const link=node.classList.contains("tk-active")?location.href:location.origin+linkForView()
      try{await navigator.clipboard.writeText(link);toast('Market link copied')}
      catch{window.prompt('Copy this market link',link)}
    }
  })
  watches.then(watch)
  stats()
  view()
  refresh()
  refreshCommunity()
  new ResizeObserver(draw).observe($('.cp-plot svg'))
  setInterval(()=>{if(!document.hidden&&!node.querySelector('input:focus,svg:focus,svg:hover')&&!wallet&&picked==null)refresh()},90000)
}
