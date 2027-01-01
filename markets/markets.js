// Resolve only by exact DEX identity or a curated spot ID, never by ticker.
const solMint='So11111111111111111111111111111111111111112'
const usdcMint='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export function swapTarget(asset){
  const {chainId,tokenAddress:address,id}=asset
  if(chainId){
    if(chainId==='solana' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address||'')){
      const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
      let value=0n
      for(const c of address)value=value*58n+BigInt(alphabet.indexOf(c))
      const size=address.match(/^1*/)[0].length+Math.ceil((value?value.toString(2).length:0)/8)
      if(size===32&&value)return {network:'Solana',address}
    }
    return
  }
  if(address)return
  if(id==='solana')return {network:'Solana',address:solMint}
  if(id==='usd-coin')return {network:'Solana',address:usdcMint}
  if(id==='tether')return {network:'Solana',address:'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'}
}
const avCommunity='maxifriends'
export function swapPair(asset){
  const target=swapTarget(asset)
  if(!target)return null
  const output=target.address,input=output===solMint?usdcMint:solMint
  const url=new URL('https://aquavaults.com/launch/swap/')
  url.search=new URLSearchParams({community:avCommunity,input,output})
  return {input,output,url:url.href}
}

export function widgetURL(href,pair){
  const url=new URL(href)
  for(const key of ['av_buy','av_sell','input','output','inputMint','outputMint'])url.searchParams.delete(key)
  if(pair){
    url.searchParams.set('av_sell',pair.input)
    url.searchParams.set('av_buy',pair.output)
  }
  return url
}
// AquaVaults redirects the original project slug to maxifriends. Some
// community builds return the underlying ID even with the new slug locked.
// Never infer an alias from a ticker, a URL supplied by a visitor or a wallet.
function listingID(config){
  const c=config?.community
  return typeof c==='string'?c:c?.id
}
function selectedMaxi(config,brand){
  const id=listingID(config)
  return id===avCommunity || (id==='stupidmfs' && brand==='Maxi Friends')
}
function widgetBrand(root){
  // The picker lists every partner. Only the selected row identifies
  // the actual destination, never an image or a name elsewhere in the menu.
  return root.querySelector('.av-community-selected .av-community-selected-name')?.textContent.trim()||''
}
export function widgetMatches(config,from,to,pair,brand=''){
  return !!pair && config?.lockCommunity===true && selectedMaxi(config,brand) &&
    from===pair.input && to===pair.output
}

// Extend the existing token link to the surrounding data and whitespace.
// Leave the native link in the tab order and keep the row's controls independent.
export function activateMarketRow(event){
  if(event.defaultPrevented||event.altKey||(event.button!==0&&event.button!==1))return
  const row=event.target.closest('#asset-list > tr, #dex-results > article, .sd-list > article, .cw-list > article, .cw-feed > article')
  if(!row||event.target.closest('a, button, input, label, select, textarea, details, [contenteditable], [role="button"], [role="link"]'))return
  const link=row.querySelector('a[href^="/markets/?asset="], a[href^="/markets/?dex="]')
  if(!link)return
  const selection=row.ownerDocument.getSelection()
  if(selection?.rangeCount&&!selection.isCollapsed&&selection.getRangeAt(0).intersectsNode(row))return
  if(event.button===1||event.metaKey||event.ctrlKey||event.shiftKey){
    event.preventDefault()
    window.open(link.href,'_blank','noopener')
  }else link.click()
}

// Accept cashtags on the board, as DEX search does. Never use a normalized
// ticker to identify a mint, open a swap, or select a chart.
export function boardSearchTerm(value){
  return value.trim().replace(/^\$(?=.)/,'').toLowerCase()
}

export function launch({stuck,isPilot,getQuote},{overview,directorySnapshot},{poolURL,poolHistory,sameAddress},marketModule){
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev'
  const TOKEN_KEY = 'maxi.employee.session.v1'
  function preferredRange(){
    try{const v=localStorage.getItem('maxi.chart.range');if(['1d','7d','30d','1y'].includes(v))return v}catch{}
    return '7d'
  }
  const state = { assets: [], overview: null, trends: [], watchlist: new Set(), publicWatchlist: new Set(), watchItems: new Map(), dexAssets: [], history: new Map(), activeAsset: null, activeRange: preferredRange(), chartMode:'candles', query: '', sort: 'rank', watchOnly: false, mover: 'change24h' }
  const $ = (selector) => document.querySelector(selector)
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
  const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  const money = (value, compact = false) => {
    if (!finite(value)) return '—'
    const number = Number(value)
    if(!compact && number>0 && number<0.01) return "$"+Number(number.toPrecision(4)).toLocaleString("en-US",{maximumFractionDigits:14})
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: compact ? 'compact' : 'standard', maximumFractionDigits: compact ? 1 : number >= 1000 ? 0 : number >= 1 ? 2 : 4 }).format(number)
  }
  const percent = (value) => finite(value) ? `${Number(value) > 0 ? '+' : ''}${Number(value).toFixed(2)}%` : '—'
  const direction = (value) => !finite(value) || Number(value) === 0 ? '' : Number(value) > 0 ? 'up' : 'down'
  const relative = (value) => {
    const date = Date.parse(value)
    if (!Number.isFinite(date)) return 'Update time unavailable'
    const minutes = Math.max(0, Math.floor((Date.now() - date) / 60000))
    return minutes < 1 ? 'Updated just now' : minutes < 60 ? `Updated ${minutes}m ago` : `Updated ${Math.floor(minutes / 60)}h ago`
  }
  const slug = () => (new URLSearchParams(location.search).get('asset') || location.pathname.replace(/^\/markets\/?/, '').split('/')[0] || '').toLowerCase()
  // Keep asset detail routing inside the deployed Markets entry point. The
  // production Worker serves known static directories before SPA fallbacks,
  // so query-backed detail URLs are reliable on every Cloudflare route.
  const assetHref = (asset) => asset.chainId ? "/markets/?dex="+encodeURIComponent(asset.assetKey) : `/markets/?asset=${encodeURIComponent(asset.id)}`
  const assetKey = (asset) => String(asset.assetKey || (asset.chainId && asset.tokenAddress ? `${asset.chainId}:${asset.tokenAddress}` : asset.symbol || asset.id)).trim()
  const token = () => localStorage.getItem(TOKEN_KEY) || ''
  const authHeaders = () => token() ? { Authorization: `Bearer ${token()}` } : {}

  async function api(path, options = {}) {
    const session = path.startsWith('/market/watchlist') && token()
    const response = await fetch(`${API}${path}`, { ...options, headers: { ...(options.body ? {'Content-Type':'application/json'} : {}), ...(path.startsWith('/market/watchlist')?authHeaders():{}), ...(options.headers || {}) }, cache: 'no-store' })
    window.MFAccount?.checkResponse(session,response)
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.success === false) throw new Error(data.error || 'Market data is temporarily unavailable.')
    return data
  }

  function signIn(returnTo = location.pathname) {
    sessionStorage.setItem('maxi.auth.return', returnTo)
    if(window.maxiSignIn)return window.maxiSignIn()
    sessionStorage.setItem('maxi.guest.signin', '1')
    location.assign('/')
  }

  function toast(message) {
    const node = $('#market-toast')
    node.textContent = message
    node.classList.add('show')
    clearTimeout(toast.timer)
    toast.timer = setTimeout(() => node.classList.remove('show'), 2600)
  }

  const logo=asset=>MF.coinImage(asset)

  function sparkline(values, label) {
    const clean = (values || []).filter(finite).map(Number)
    if (clean.length < 2) return '<span>—</span>'
    const sampled = clean.filter((_, index) => index % Math.max(1, Math.floor(clean.length / 28)) === 0).slice(-30)
    const min = Math.min(...sampled), max = Math.max(...sampled), range = max - min || 1
    const points = sampled.map((value, index) => `${(index / (sampled.length - 1)) * 100},${28 - ((value - min) / range) * 25}`).join(' ')
    return `<svg class="spark" viewBox="0 0 100 30" role="img" aria-label="${escapeHtml(label)}"><polyline points="${points}"></polyline></svg>`
  }

  function renderTape() {
    const preferred = ['BTC', 'ETH', 'SOL']
    const assets = preferred.map((symbol) => state.assets.find((asset) => asset.symbol === symbol)).filter(Boolean)
    $('#market-tape').innerHTML = assets.length ? assets.map((asset) => `<a href="${assetHref(asset)}"><b>${asset.symbol}</b> ${money(asset.priceUsd)} <i class="${direction(asset.change24h)}">${percent(asset.change24h)}</i></a>`).join('') + `<span>${(state.assetsStale?'Delayed · ':'')+relative(state.assetsUpdatedAt)}</span>` : '<span>Market data temporarily unavailable · The Floor is still open.</span>'
  }

  // Draw the tape from the same snapshot as the summary. No placeholder moves.
  function exchangeBoard(root) {
    const clock = root.querySelector('.exchange-clock')
    const strip = root.querySelector('.exchange-strip')
    const graph = root.querySelector('.exchange-graph')
    const ny = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
    const tick = () => { clock.textContent = ny.format(new Date())+' ET' }
    tick()
    setInterval(tick,15000)
    let lastChart = 0
    async function drawChart() {
      if (document.hidden || !root.getClientRects().length || Date.now()-lastChart<300000) return
      lastChart = Date.now()
      try {
        const data = await priceHistory({id:'bitcoin'},'1d')
        const prices = data.points.map(p=>p.price).filter(finite).map(Number)
        if (data.stale || data.partial || prices.length<3) throw Error()
        const low = Math.min(...prices), range = Math.max(...prices)-low
        const line = prices.map((v,i)=> (i*600/(prices.length-1)).toFixed(1)+','+(range?95-88*(v-low)/range:50).toFixed(1)).join(' ')
        graph.innerHTML = `<svg viewBox="0 0 600 100" preserveAspectRatio="none">
          <defs><linearGradient id="exchange-fill" x2="0" y2="1"><stop stop-color="#26defe" stop-opacity=".48"/><stop offset="1" stop-color="#26defe" stop-opacity="0"/></linearGradient></defs>
          <polygon points="0,100 ${line} 600,100" fill="url(#exchange-fill)"/>
          <polyline points="${line}" fill="none" stroke="#65e6ff" stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
          </svg><span>BTC/USD · 24H</span>`
      } catch { graph.replaceChildren() }
    }
    return function update(snapshot) {
      drawChart()
      const quotes = (snapshot.assets||[]).filter(a=>finite(a.priceUsd)&&finite(a.change24h)).slice(0,6)
      const delayed = snapshot.stale || Date.now()-Date.parse(snapshot.updatedAt)>600000
      strip.hidden = !quotes.length
      if (!quotes.length) return
      const row = quotes.map(a=>{
        const move = Number(a.change24h)
        return `<span>${escapeHtml(a.symbol)} <b>${money(a.priceUsd)}</b> <em class="${direction(move)}">${move>0?'+':move<0?'-':'–'} ${Math.abs(move).toFixed(2)}%</em></span>`
      }).join('')
      strip.querySelector('strong').textContent = delayed?'DELAYED':'24H'
      const track = strip.querySelector('div')
      if (track.firstElementChild?.innerHTML !== row) {
        track.innerHTML = `<div>${row}</div><div aria-hidden="true">${row}</div>`
      }
      strip.classList.toggle('scrolling',quotes.length>1)
    }
  }

  function createWire(root) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let slides = [], index = 0, paused = reduced.matches, timer, hovered = false, touch
    const icon = path => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${path}"/></svg>`
    root.innerHTML = `<div class="wire">
      <div class="exchange-graph" aria-hidden="true"></div>
      <div class="wire-head"><strong>${icon('M0 10h5l3-8 4 16 3-8h5')}<span>Market overview</span></strong>
        <span class="exchange-clock"></span>
        <div class="wire-nav" hidden>
          <button type="button" aria-label="Previous update">${icon('M13 4l-6 6 6 6')}</button>
          <button type="button"></button>
          <button type="button" aria-label="Next update">${icon('M7 4l6 6-6 6')}</button>
        </div>
      </div>
      <div class="wire-stage">Checking the market…</div>
      <div class="wire-steps" aria-hidden="true"></div>
      <div class="exchange-strip" hidden><strong></strong><div></div></div>
    </div>`
    const updateBoard = exchangeBoard(root)
    const nav = root.querySelector('.wire-nav')
    const [prev,toggle,next] = nav.children
    const stage = root.querySelector('.wire-stage')
    const steps = root.querySelector('.wire-steps')
    function schedule() {
      clearTimeout(timer)
      if (paused || hovered || document.hidden || slides.length < 2 || touch || stage.contains(document.activeElement)) return
      timer = setTimeout(() => {
        if (root.getClientRects().length) move(1)
        else schedule()
      }, 8500)
    }
    function select() {
      root.querySelector('.wire-head span').textContent = slides[index].label
      Array.from(stage.children).forEach((el,i) => {
        el.inert = i !== index
        el.classList.toggle('is-current',i === index)
        steps.children[i].classList.toggle('is-current',i === index)
      })
      schedule()
    }
    function move(step) {
      index = (index + step + slides.length) % slides.length
      select()
    }
    function setPaused(value) {
      paused = value
      root.classList.toggle('paused',paused)
      toggle.innerHTML = icon(paused ? 'M6 3l10 7-10 7z' : 'M7 3v14M13 3v14')
      toggle.setAttribute('aria-label',paused ? 'Play updates':'Pause updates')
      schedule()
    }
    prev.onclick = () => move(-1)
    next.onclick = () => move(1)
    toggle.onclick = () => setPaused(!paused)
    setPaused(paused)
    reduced.addEventListener('change',() => setPaused(reduced.matches))
    root.addEventListener('pointerenter',e => { if(e.pointerType==='mouse'){hovered=true;schedule()} })
    root.addEventListener('pointerleave',() => {hovered=false;schedule()})
    root.addEventListener('focusin',schedule)
    root.addEventListener('focusout',() => queueMicrotask(schedule))
    document.addEventListener('visibilitychange',schedule)
    stage.addEventListener('touchstart',e => {touch=e.touches[0];schedule()},{passive:true})
    stage.addEventListener('touchcancel',() => {touch=null;schedule()})
    stage.addEventListener('touchend',e => {
      if (!touch) return
      const dx=e.changedTouches[0].clientX-touch.clientX, dy=e.changedTouches[0].clientY-touch.clientY
      touch=null
      if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.4) move(dx<0?1:-1)
      else schedule()
    })
    return {set(items,snapshot) {
      updateBoard(snapshot)
      const current = slides[index]?.url
      const focused = stage.contains(document.activeElement)
      slides = items
      index = Math.max(0,items.findIndex(s=>s.url===current))
      const solo = slides.length < 2
      steps.hidden = prev.hidden = next.hidden = solo
      nav.hidden = solo && !root.querySelector('.exchange-strip.scrolling:not([hidden])')
      steps.innerHTML = '<i></i>'.repeat(items.length)
      stage.innerHTML = items.map(s => {
        const title = escapeHtml(s.title)
        const stamp = s.url ? new Date(s.time).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : relative(s.time)
        const delayed = s.stale || (!s.url && Date.now()-Date.parse(s.time)>600000)
        return `<div class="wire-item"><div><h2>${s.url ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${title} ${icon('M4 16 16 4M5 4h11v11')}</a>` : title}</h2>
          <small>${delayed?'Delayed · ':''}${escapeHtml([s.source,stamp].filter(Boolean).join(' · '))}</small></div>
          ${(s.stats||[]).map(([k,v])=>`<div class="wire-stat">${k}<b>${v}</b></div>`).join('')}</div>`
      }).join('')
      select()
      if (focused) (stage.children[index].querySelector('a') || toggle).focus({preventScroll:true})
    }}
  }
  const wire = createWire($('#overview-panel'))
  let drawMap
  let headlines = [], wireReady = false

  function renderOverview() {
    const overview = state.overview || {}
    const global = overview.global || {}
    const bitcoin = state.assets.find(a => a.symbol === 'BTC')
    const broad = finite(global.marketCapChange24h)
    const change = broad ? global.marketCapChange24h : bitcoin?.change24h
    const source = broad ? overview : {updatedAt:state.assetsUpdatedAt,source:state.assetsSource,stale:state.assetsStale}
    const stats = [
      ['Total market',money(global.marketCapUsd,true)],
      ['24h volume',money(global.volume24hUsd,true)],
      ['BTC dominance',finite(global.btcDominance) ? Number(global.btcDominance).toFixed(1)+'%' : '—']
    ].filter(([,v]) => v !== '—')
    const summary = {
      label:'Market overview',
      title:finite(change) ? (broad ? 'Crypto market cap' : 'Bitcoin') + ' ' + (Number(change)===0 ? 'is flat' : (change>0?'rose ':'fell ')+Math.abs(change).toFixed(2)+'%') + ' over 24 hours.' : 'Market direction is unavailable.',
      source:source.source, time:source.updatedAt, stale:source.stale, stats
    }
    wire.set([summary,...headlines],{assets:state.assets,updatedAt:state.assetsUpdatedAt,stale:state.assetsStale})
    wireReady = true

  }

  function filteredAssets() {
    let assets = [...state.assets]
    if(state.watchOnly) {
      for(const item of state.watchItems.values()){
        if(!assets.some(a=>assetKey(a)===item.assetKey))assets.push({...item,id:item.assetKey})
      }
    }
    const query = state.query.trim().toLowerCase()
    const term = boardSearchTerm(query)
    if (term) assets = assets.filter((asset) => asset.name.toLowerCase().includes(term) || asset.symbol.toLowerCase().includes(term))
    if (!state.watchOnly&&query&&state.dexQuery===query)assets.push(...state.dexAssets)
    if (state.watchOnly) assets = assets.filter((asset) => state.watchlist.has(assetKey(asset)))
    const key = state.sort
    assets.sort((a, b) => key === 'rank' ? (Number(a.rank || 9999) - Number(b.rank || 9999)) : key === 'volume' ? Number(b.volume24hUsd || -Infinity) - Number(a.volume24hUsd || -Infinity) : Number(b[key] ?? -Infinity) - Number(a[key] ?? -Infinity))
    return assets
  }

  // Never block the main board on a secondary quote or candle request.
  const detailsCache=new Map(),jobs=[]
  let busy=0
  function drain(){
    while(busy<2&&jobs.length){
      const {row,asset}=jobs.shift()
      if(!row.isConnected||!row.offsetWidth)continue
      busy++
      populateRow(row,asset).catch(()=>{}).finally(()=>{busy--;drain()})
    }
  }
  const visible=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue
      visible.unobserve(target)
      jobs.push({row:target,asset:target.quote})
    }
    drain()
  })
  const pendingWeek=new Map()
  async function weekHistory(asset){
    const id=historyKey(asset,'7d')
    const saved=state.history.get(id)
    if(saved && Date.now()-saved.fetchedAt<600000)return saved
    if(!pendingWeek.has(id)){
      pendingWeek.set(id,priceHistory(asset,'7d').then(data=>{
        if(state.history.size>100)state.history.clear()
        data.fetchedAt=Date.now()
        state.history.set(id,data)
        return data
      }).finally(()=>pendingWeek.delete(id)))
    }
    return pendingWeek.get(id)
  }
  function applyWeek(asset,data){
    if(asset.chainId||finite(asset.change7d)||data?.stale||data?.partial||!data?.points?.length||
       !finite(data.stats?.changePercent)||Date.now()-data.fetchedAt>=600000)return
    asset.change7d=data.stats.changePercent
    asset.weekSource=data.source
  }
  async function loadWeeks(assets){
    const queue=assets.filter(a=>!finite(a.change7d))
    async function next(){
      while(queue.length&&!document.hidden){
        const asset=queue.shift()
        try{applyWeek(asset,await weekHistory(asset))}catch{}
      }
    }
    await Promise.all([next(),next()])
    renderMovers()
    renderAssets()
  }
  async function populateRow(row,item){
    let asset=item
    const key=assetKey(item)
    if(detailsCache.size>100)detailsCache.clear()
    if(item.chainId && (!detailsCache.has(key)||item.pairAddress)){
      detailsCache.set(key,(async()=>{
        if(item.chainId&&!item.pairAddress){
          const data=await findCoins(item.tokenAddress)
          const exact=data.assets.find(x=>x.chainId===item.chainId&&sameAddress(x.tokenAddress,item.tokenAddress))
          if(!exact)throw Error('No matching pool')
          Object.assign(item,exact,{updatedAt:data.updatedAt,assetKey:key})
        }
        return item
      })().catch(error=>{detailsCache.delete(key);throw error}))
    }
    if(item.chainId)asset=await detailsCache.get(key)
    if(!row.isConnected)return
    if(asset.chainId){
      row.cells[2].firstChild.textContent=money(asset.priceUsd)
      for(const [index,value] of [[3,asset.change1h],[4,asset.change24h]]){
        row.cells[index].textContent=percent(value)
        row.cells[index].className=direction(value)
      }
      row.cells[6].textContent=money(asset.marketCapUsd,true)
    }
    const cell=row.cells[8]
    if(!cell.offsetWidth||asset.sparkline?.length>1)return
    cell.innerHTML='<a class="chart-link" href="'+assetHref(asset)+'">View chart</a>'
    const chartLink=cell.firstElementChild
    try{
      const data=await weekHistory(asset)
      if(!row.isConnected||!data.points?.length||data.stale)throw Error()
      chartLink.innerHTML=sparkline(data.points.map(x=>x.price),asset.name+' · available prices this week')
      cell.title=data.source+' · '+relative(data.updatedAt)
      if(!data.partial&&!finite(asset.change7d)&&finite(data.stats?.changePercent)){
        if(!asset.chainId){
          applyWeek(asset,data)
          if(state.mover==='change7d')renderMovers()
          drawMap?.()
        }
        row.cells[5].textContent=percent(data.stats.changePercent)
        row.cells[5].className=direction(data.stats.changePercent)
      }
    }catch{chartLink.textContent='View chart'}
  }
  function renderAssets() {
    drawMap?.()
    visible.disconnect()
    jobs.length=0
    const assets = filteredAssets()
    renderBreadth(assets)
    tools?.update()
    const trendBySymbol = new Map(state.trends.map((trend) => [trend.symbol, trend]))
    $('#asset-empty').hidden = assets.length > 0
    $('#asset-empty').textContent=state.watchOnly&&!state.query?(state.watchError?'Your watchlist is temporarily unavailable.':'Star a coin to save it here. Your list starts private.'):(!state.assets.length&&!state.query?'Prices are temporarily unavailable.':'No established assets match.')
    const searching=state.query.trim().length>1&&!state.watchOnly
    if(searching){
      $('#asset-empty').textContent=state.searchText||'No matching pools with at least $5K in liquidity.'
    }
    $('.asset-section h2').textContent=state.watchOnly?'My watchlist':state.query.trim()?'Search results':'Market board'
    $('.asset-section .section-head small').textContent=state.watchOnly?'SAVED COINS':searching?'COINS & DEX POOLS':'ESTABLISHED ASSETS'
    // Results can arrive after someone has tabbed to a row. Follow the
    // exact chart URL and control across refreshes, never the row number.
    const list=$('#asset-list'), focused=document.activeElement
    const focusedRow=focused?.closest('#asset-list > tr')
    const returnHref=focusedRow?.querySelector('a.asset-name')?.href
    const control=returnHref&&['[data-watch]','[data-visibility]','[data-contract]','.av-open','.rc-quick'].find(s=>focused.matches(s))
    const beforePrices=new Map(Array.from(list.rows).filter(r=>r.quote).map(r=>[assetKey(r.quote),r.quote.priceUsd]))
    list.innerHTML = assets.map((asset) => {
      const trend = asset.chainId ? null : trendBySymbol.get(asset.symbol)
      const attention = asset.chainId ? 'View room' : trend ? `${Number(trend.watcherCount || 0)} watching` : 'Quiet'
      const key = assetKey(asset), watching = state.watchlist.has(key), isPublic = state.publicWatchlist.has(key)
      return `<tr><td class="asset-rank">${finite(asset.rank) ? asset.rank : '—'}</td><td><a class="asset-name" href="${assetHref(asset)}">${logo(asset)}<span><b>${escapeHtml(asset.name)}</b><small>${escapeHtml(asset.symbol)} ${escapeHtml(asset.chainId||"")}</small></span></a>${asset.chainId?contract(asset):""}${swapButton(asset,true)}</td><td><b>${money(asset.priceUsd)}</b></td><td class="${direction(asset.change1h)}">${percent(asset.change1h)}</td><td class="${direction(asset.change24h)}">${percent(asset.change24h)}</td><td class="${direction(asset.change7d)}">${percent(asset.change7d)}</td><td>${money(asset.marketCapUsd, true)}</td><td>${money(asset.volume24hUsd, true)}</td><td>${sparkline(asset.sparkline, `${asset.name} seven-day price shape`)}</td><td><span class="attention-pill${trend ? ' active' : ''}">${attention}</span></td><td><div class="watch-actions"><button type="button" class="watch-button ${watching ? 'active' : ''}" data-watch="${escapeHtml(key)}" aria-label="${watching ? 'Remove' : 'Add'} ${escapeHtml(asset.name)} ${watching ? 'from' : 'to'} watchlist" aria-pressed="${watching}">${watching ? '<i class="mi mi-saved" aria-hidden="true"></i>' : '<i class="mi mi-watch" aria-hidden="true"></i>'}</button>${watching ? `<button type="button" class="visibility-button ${isPublic ? 'active' : ''}" data-visibility="${escapeHtml(key)}" aria-label="${isPublic ? 'Hide' : 'Show'} ${escapeHtml(asset.name)} on your public profile" title="${isPublic ? 'Visible on your profile' : 'Private · click to show on profile'}">${isPublic ? '<i class="mi mi-eye" aria-hidden="true"></i>' : '<i class="mi mi-lock" aria-hidden="true"></i>'}</button>` : ''}</div></td></tr>`
    }).join('')
    const table=$('.asset-table')
    let info=$('#results-note')
    if(!info){
      info=document.createElement('p')
      info.id='results-note'
      info.setAttribute('role','status')
      $('.asset-section .section-head').after(info)
    }
    const ranked=assets.some(a=>finite(a.rank))
    table.classList.toggle('no-rank',!ranked)
    $('#asset-sort').options[0].textContent=searching?'Best match':ranked?'Market rank':'Default order'
    $('#freshness').textContent=searching?(state.dexUpdated&&state.dexAssets.length?relative(state.dexUpdated)+' · '+state.dexAssets[0].source:'Search by contract for an exact match'):(state.assetsUpdatedAt?relative(state.assetsUpdatedAt)+' · '+state.assetsSource+(state.assetsStale?' · delayed':''):'Prices unavailable')
    info.hidden=!searching||!assets.length
    info.textContent=state.searchText||(state.dexAssets.length?state.dexAssets[0].source+' · $5K+ liquidity. DEX listings are unverified. Check the chain and contract.':'No matching DEX pools with $5K+ liquidity.')
    $('#overview-panel').hidden=searching||state.watchOnly
    table.classList.toggle('no-cap',!assets.some(x=>finite(x.marketCapUsd)))
    table.classList.toggle('no-hour',!assets.some(x=>finite(x.change1h)))
    Array.from(list.rows).forEach((row,i)=>{
      row.quote=assets[i]
      const old=beforePrices.get(assetKey(row.quote)),price=row.quote.priceUsd
      if(finite(old)&&finite(price)&&+old!==+price)row.cells[2]?.classList.add(+price>+old?'mx-rise':'mx-fall')
      if(row.quote.chainId||!row.quote.sparkline?.length)visible.observe(row)
    })
    if(returnHref){
      const link=Array.from(list.querySelectorAll('a.asset-name')).find(a=>a.href===returnHref)
      const target=control&&link?.closest('tr').querySelector(control)
      if(link)(target||link).focus({preventScroll:true})
      else $('#market-search').focus()
    }
  }

  function renderBreadth(assets) {
    const el = $('#breadth')
    const changes = assets.filter(a=>!a.chainId && finite(a.change24h)).map(a=>Number(a.change24h))
    const n = changes.length
    el.hidden = !n || !!state.query.trim()
    if(el.hidden)return
    const up = changes.filter(x=>x>0).length, down=changes.filter(x=>x<0).length
    const source = state.assetsUpdatedAt ? new Date(state.assetsUpdatedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : ''
    el.innerHTML = '<div><b>'+ (state.watchOnly?'Watchlist':'Board')+' · 24h</b> '+(state.assetsStale?'Delayed · ':'')+source+'<a href="/shift/">Morning Shift</a></div>'+
      '<div class="br-scale" aria-hidden="true"><i style="width:'+up*100/n+'%"></i><i style="width:'+down*100/n+'%"></i></div>'+
      '<div><strong>'+up+' rising</strong><span>'+(n-up-down)+' flat</span><strong>'+down+' falling</strong></div><small>Established assets with reported changes only</small>'
  }

  function renderMovers() {
    const assets = [...state.assets].filter((asset) => finite(asset[state.mover])).sort((a, b) => Number(b[state.mover]) - Number(a[state.mover]))
    const rows = [...new Set([...assets.slice(0, 3), ...assets.slice(-3).reverse()])]
    $('#movers-list').innerHTML = rows.length ? rows.map((asset) => `<a class="mover-row" href="${assetHref(asset)}"><b>${escapeHtml(asset.symbol)}<span> · ${escapeHtml(asset.name)}</span></b><strong class="${direction(asset[state.mover])}">${percent(asset[state.mover])}</strong></a>`).join('') : '<p class="empty-copy">Mover data is temporarily unavailable.</p>'
  }

  function renderTrends() {
    const node = $('#maxi-watch')
    if (!state.trends.length) {
      node.innerHTML = '<p class="empty-copy">No recent Maxi watch activity yet. Watch an asset to help shape this list.</p>'
      return
    }
    node.innerHTML = state.trends.slice(0, 5).map((trend) => {
      const asset = state.assets.find((item) => item.symbol === trend.symbol)
      return `<a class="watch-row" href="${asset ? assetHref(asset) : `/markets/?asset=${encodeURIComponent(trend.symbol.toLowerCase())}`}"><b>$${trend.symbol}<span> · ${trend.watcherCount} watching · ${trend.postCount} posts</span></b><strong>${trend.score}</strong></a>`
    }).join('') + '<div class="maxi-watch-note">Score weighs unique Maxis more than repeated activity.</div>'
  }

  async function toggleWatch(key) {
    if (!token()) {
      sessionStorage.setItem('mf.pendingWatch',key)
      return signIn(location.pathname+location.search)
    }
    const asset = [...state.assets, ...state.dexAssets, ...state.discovery||[], ...state.activeAsset?[state.activeAsset]:[]].find((item) => assetKey(item) === key) || state.watchItems.get(key) || { assetKey: key, symbol: key, name: key }
    const watching = !state.watchlist.has(key)
    try {
      await api('/market/watchlist', { method: 'POST', body: JSON.stringify({ assetKey: key, symbol: asset.symbol, name: asset.name, chainId: asset.chainId, tokenAddress: asset.tokenAddress, image: asset.image, watching, isPublic: false }) })
      watching ? state.watchlist.add(key) : state.watchlist.delete(key)
      if (watching) state.watchItems.set(key, asset); else { state.watchItems.delete(key); state.publicWatchlist.delete(key) }
      renderAssets()
      const large = document.querySelector('[data-watch-large]')
      if (large) { large.classList.toggle('active', watching); large.textContent = watching ? 'WATCHING' : 'ADD TO WATCHLIST' }
      renderDexResults()
      profileOption()
      toast(watching ? `$${asset.symbol} added privately.` : `$${asset.symbol} removed from your watchlist.`)
    } catch (error) { toast(error.message) }
  }

  async function toggleVisibility(key) {
    const isPublic = !state.publicWatchlist.has(key)
    if(isPublic&&!window.confirm('Show your profile on this coin page and list the coin on your public profile? Your balance stays private.'))return
    try {
      await api('/market/watchlist/visibility', { method: 'POST', body: JSON.stringify({ assetKey: key, isPublic }) })
      isPublic ? state.publicWatchlist.add(key) : state.publicWatchlist.delete(key)
      renderAssets(); renderDexResults()
      profileOption()
      toast(isPublic ? 'Now visible on your public profile.' : 'Watchlist item is private again.')
    } catch (error) { toast(error.message) }
  }

  async function loadWatchlist() {
    if (!token()) return
    try {
      const data = await api('/market/watchlist',{signal:AbortSignal.timeout(14000)})
      state.watchlist = new Set(data.symbols || [])
      state.publicWatchlist = new Set(data.publicSymbols || [])
      state.watchItems = new Map((data.items || []).map((item) => [item.assetKey, item]))
    } catch { state.watchError=true;toast('Watchlist unavailable. Check your sign-in.') }
  }

  function renderDexResults() {
    const node = $('#dex-results')
    if (!node) return
    if(!state.watchOnly){node.hidden=true;return}
    if (!state.query.trim() || !state.dexAssets.length) { node.hidden = true; node.innerHTML = ''; return }
    node.hidden = false
    node.innerHTML = `<header><b>MEMECOINS & DEX ASSETS</b><span>${escapeHtml(state.dexAssets[0]?.source)} · $5K+ liquidity</span></header>${state.dexAssets.map((asset) => {
      const key = assetKey(asset), watching = state.watchlist.has(key), isPublic = state.publicWatchlist.has(key)
      return `<article>${logo(asset)}<div><a href="${assetHref(asset)}"><b>${escapeHtml(asset.name)} <small>$${escapeHtml(asset.symbol)}</small></b></a>${contract(asset)}${swapButton(asset,true)}<span>${escapeHtml(asset.chainId)} · ${money(asset.priceUsd)} · ${money(asset.liquidityUsd, true)} liquidity</span></div><i class="${direction(asset.change24h)}">${percent(asset.change24h)}</i><button type="button" class="watch-button ${watching ? 'active' : ''}" data-watch="${escapeHtml(key)}" aria-label="${watching ? 'Remove from' : 'Add to'} watchlist">${watching ? '<i class="mi mi-saved" aria-hidden="true"></i>' : '<i class="mi mi-watch" aria-hidden="true"></i>'}</button>${watching ? `<button type="button" class="visibility-button ${isPublic ? 'active' : ''}" data-visibility="${escapeHtml(key)}" title="${isPublic ? 'Visible on your profile' : 'Private · click to show on profile'}">${isPublic ? '<i class="mi mi-eye" aria-hidden="true"></i>' : '<i class="mi mi-lock" aria-hidden="true"></i>'}</button>` : ''}</article>`
    }).join('')}<p>DEX assets are unverified. Confirm the contract address before relying on a listing.</p>`
  }

  async function findCoins(term) {
    const query=term.trim().replace(/^\$/,'')
    if(query.toUpperCase()==='STUCK'||query===stuck.tokenAddress){
      const quote=await getQuote().catch(()=>null)
      if(quote?.liquidityUsd>=5000)return {assets:[quote],updatedAt:quote.updatedAt}
    }
    try {
      return await api('/market/search?q='+encodeURIComponent(query),{signal:AbortSignal.timeout(13000)})
    }catch {
      // Keyless search only. Never forward the app's auth headers or cookies.
      const response=await fetch('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(query),{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12500)})
      if(!response.ok)throw Error('Coin search unavailable. Try again shortly.')
      const list=new Map()
      for(const pair of (await response.json()).pairs||[]){
        const {baseToken:t,chainId,pairAddress}=pair
        if(!t?.address||!chainId||!(pair.liquidity?.usd>=5000)||!(Number(pair.priceUsd)>0)||!/^[A-Z0-9._-]{1,24}$/i.test(t.symbol))continue
        const id=chainId+':'+t.address
        const current=list.get(id)
        const image=/^https:\/\//.test(pair.info?.imageUrl)?pair.info.imageUrl:current?.image||''
        if(current?.liquidityUsd>=pair.liquidity.usd){current.image ||= image;continue}
        list.set(id,{id,assetKey:id,pairAddress,chainId,tokenAddress:t.address,name:t.name||t.symbol,symbol:t.symbol.toUpperCase(),priceUsd:Number(pair.priceUsd),liquidityUsd:pair.liquidity.usd,change24h:pair.priceChange?.h24,change1h:pair.priceChange?.h1,volume24hUsd:pair.volume?.h24,marketCapUsd:pair.marketCap,image,source:'DEX Screener',unverified:true})
      }
      const rank=a=>a.tokenAddress===query?0:a.symbol===query.toUpperCase()?1:a.name.toUpperCase()===query.toUpperCase()?2:3
      return {assets:[...list.values()].sort((a,b)=>rank(a)-rank(b)||b.liquidityUsd-a.liquidityUsd).slice(0,20),source:'DEX Screener',updatedAt:new Date().toISOString()}
    }
  }
  function swapButton(asset,compact=false){
    const target=swapTarget(asset)
    if(!target)return ''
    const label=escapeHtml(String(asset.symbol).slice(0,32))
    const swap=`<button type="button" class="av-open${compact?' av-small':''}" data-av="${target.network}" data-mint="${target.address}" data-symbol="${label}" aria-label="Swap ${label} on ${target.network} via AquaVaults">Swap${compact?'':' via AquaVaults'}</button>`
    if(compact)return swap+`<button type="button" class="rc-quick" data-check-token="${target.address}" aria-haspopup="dialog" aria-label="Rug check for ${label}">Rug check</button>`
    return `<span class="rc-actions"><button class="rc-open" type="button" data-check-token="${target.address}" aria-haspopup="dialog" aria-label="Check ${label} token risk">Rug check</button>${swap}</span>`
  }
  const validMint=address=>!!swapTarget({chainId:'solana',tokenAddress:address})
  async function checkToken(button){
    const sheet=button.closest('.av-sheet')
    // The user may have reversed the pair or changed it in the SDK. Read
    // the actual receive selector, never the chart mint or a ticker.
    const sheetVisible=()=>sheet?.isConnected&&(!sheet.matches('dialog')||sheet.open)
    const receive=sheet&&!button.dataset.checkToken?()=>sheetVisible()&&sheet.readReceive?.():null
    const input=$('#market-search')?.value.trim()
    const mint=button.dataset.checkToken||(validMint(input)?input:'')
    button.disabled=true
    try{
      const {openChecker}=await marketModule('token-risk.js?v=pair2')
      if(button.isConnected&&(!sheet||sheetVisible())){
        button.disabled=false
        openChecker({api:API,mint,validMint,receive,button})
      }
    }catch{
      if(sheet)button.textContent='Check unavailable. Retry'
      else toast('Token checker unavailable. Try again.')
    }finally{button.disabled=false}
  }
  // Do not execute a changed wallet dependency until its release is reviewed.
  const communityScript='https://aquavaults.com/sdk/aquavaults-sdk-community.js',communityHash='Y9Wn28WVm4Rk8tmDcne7XpElBk7KQHpGKHUUU4nhxhHYw63FTQLnHccUZjoGhmUm'
  const scripts=new Map()
  function library(src,hash){
    if(!scripts.has(src)){
      scripts.set(src,new Promise((resolve,reject)=>{
        const tag=document.createElement('script')
        tag.src=src
        tag.crossOrigin='anonymous'
        tag.integrity='sha384-'+hash
        tag.referrerPolicy='no-referrer'
        tag.onload=resolve
        tag.onerror=()=>{scripts.delete(src);tag.remove();reject(Error('Widget script unavailable'))}
        document.head.append(tag)
      }))
    }
    return scripts.get(src)
  }
  // The SDK owns quotes, confirmation and submission. Each instance gets a fresh trading adapter.
  // One instance follows the chart from a wide layout into a phone dialog.
  const wide=matchMedia('(min-width:1151px)')
  let currentSwap
  function addSwapPanel(node,asset){
    const rail=node.querySelector('.detail-side,.cp-rail')
    const pair=swapPair(asset)
    if(!rail||!pair)return
    if(state.swapPanel?.dataset.mint===pair.output){
      rail.prepend(state.swapPanel)
      return
    }
    const dock=document.createElement('aside')
    dock.className='av-dock'
    dock.dataset.mint=pair.output
    dock.setAttribute('aria-label','AquaVaults swap panel')
    state.swapPanel=dock
    rail.prepend(dock)
    const attach=()=>{
      if(!dock.isConnected||!wide.matches)return
      if(currentSwap?.mint===pair.output){
        currentSwap.dock=dock
        if(!currentSwap.modal?.open)dock.append(currentSwap.panel)
      }else if(!currentSwap?.modal?.open)mountSwap(asset,dock)
    }
    wide.addEventListener('change',attach)
    attach()
  }

  function showSwap(button){
    const {mint,symbol}=button.dataset
    if(currentSwap?.modal?.open)return
    const asset={chainId:'solana',tokenAddress:mint,symbol}
    if(!swapPair(asset))return
    const dock=state.swapPanel?.dataset.mint===mint?state.swapPanel:null
    const modal=document.createElement('dialog')
    modal.className='av-modal'
    modal.setAttribute('aria-label','Swap via AquaVaults')
    document.body.append(modal)
    let view=currentSwap
    if(view?.mint!==mint)view=mountSwap(asset,modal)
    else modal.append(view.panel)
    view.dock=dock
    view.modal=modal
    modal.onclose=()=>{
      view.modal=null
      if(view.dock?.isConnected)view.dock.append(view.panel)
      else view.dispose()
      modal.remove()
      if(button.isConnected)button.focus({preventScroll:true})
    }
    modal.showModal()
    view.panel.querySelector('.av-exit').focus({preventScroll:true})
  }
  function mountSwap(asset,host){
    const pair=swapPair(asset)
    const mint=pair.output
    currentSwap?.dispose()
    const panel=document.createElement('section')
    panel.className='av-sheet'
    panel.setAttribute('aria-label','Swap on Solana')
    const label=escapeHtml(String(asset.symbol).slice(0,24))
    const title=(pair.input===usdcMint?'USDC':'SOL')+' / '+label
    panel.innerHTML=`<div class="av-head">
      <h2><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h16l-5-5m5 13H4l5 5"/></svg><span>Swap<small>AquaVaults</small></span></h2>
      <button class="av-risk" type="button" aria-haspopup="dialog" data-check-token="${mint}">Rug check</button>
      <button class="av-exit" type="button" aria-label="Close swap"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2"><path d="M6 6l12 12M6 18 18 6"/></svg></button>
    </div>
    <div class="av-pending" role="status"><div class="av-skeleton" aria-hidden="true"></div>Loading ${title}…</div>
    <div class="av-wallets" hidden></div>
    <p class="av-quote-note" role="status" id="av-quote-note">Estimates require a connected wallet.</p>
    <div id="swap-widget" aria-describedby="av-quote-note" inert hidden></div>
    <div class="av-failure" hidden>
      <strong>${title}</strong><p role="status"></p>
      <details class="av-verification" hidden><summary>Verification details</summary><div></div></details>
      <button class="av-retry" type="button">Retry swap form</button>
      <a class="av-handoff" href="${escapeHtml(pair.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Open pair on AquaVaults <i class="mi mi-external" aria-hidden="true"></i></a>
    </div>
    <div class="av-credit"><details class="av-help"><summary>Chart mint &amp; link</summary>
      <div><p>Check the receive token, fees and slippage against your quote before signing.</p><code>${escapeHtml(mint)}</code><button type="button">Copy mint</button>
      <button type="button">Copy chart link</button><output aria-live="polite"></output></div></details></div>`
    host.append(panel)
    const status=panel.querySelector('.av-pending')
    const failbox=panel.querySelector('.av-failure'),risk=panel.querySelector('.av-risk')
    const link=new URL('/markets/',location.origin)
    if(mint===solMint)link.searchParams.set('asset','solana')
    else if(mint===usdcMint)link.searchParams.set('asset','usd-coin')
    else link.searchParams.set('dex','solana:'+mint)
    panel.querySelectorAll('.av-help button').forEach((btn,i)=>{
      btn.onclick=async()=>{
        const result=panel.querySelector('output'),value=i?link.href:mint
        try{await navigator.clipboard.writeText(value);result.textContent='Copied'}
        catch{result.textContent=value}
      }
    })
    const lifetime=new AbortController()
    const view=currentSwap={mint,panel,dock:host.matches('aside')?host:null,dispose(){
      lifetime.abort()
      release()
      panel.remove()
      if(currentSwap===view)currentSwap=null
    }}
    panel.querySelector('.av-exit').onclick=()=>view.modal?.close()
    let release=()=>{}
    const retry=panel.querySelector('.av-retry')
    retry.onclick=()=>load()
    window.addEventListener('pagehide',event=>{
      release()
      if(event.persisted)window.addEventListener('pageshow',()=>load(),{once:true,signal:lifetime.signal})
    },{signal:lifetime.signal})
    async function load(notice=''){
      const restoreFocus=!!notice && panel.contains(document.activeElement)
      release()
      // A late SDK response must only be able to update a detached node.
      const old=panel.querySelector('#swap-widget')
      const root=document.createElement('div')
      root.id='swap-widget'
      root.setAttribute('aria-describedby','av-quote-note')
      root.hidden=root.inert=true
      old.replaceWith(root)
      risk.dataset.checkToken=mint
      risk.removeAttribute('aria-label')
      panel.readReceive=null
      let sdk,trading,timer,probe,done=false,checked=false
      const verification=failbox.querySelector('.av-verification')
      verification.hidden=true
      let report=''
      const controller=new AbortController()
      const field=k=>root.querySelector('[data-av-id="'+k+'"],[id="'+k+'"],[id$="-'+k+'"],[id$="_'+k+'"]')
      let reason='The swap service did not respond in time.',selectedURL
      function restoreURL(){
        if(selectedURL&&location.href===selectedURL.href)history.replaceState(history.state,'',widgetURL(location.href))
        selectedURL=null
      }
      const stop=()=>{clearTimeout(timer);clearInterval(probe);restoreURL()}
      release=()=>{
        if(done)return
        done=true
        trading?.dispose()
        stop()
        controller.abort()
        root.hidden=true
        root.inert=true
        try{sdk?.destroy()}catch{}
        root.replaceChildren()
      }
      const cleanup=release
      function fail(message){
        if(done)return
        cleanup()
        status.hidden=true
        failbox.querySelector('p').textContent=message
        if(report){
          verification.querySelector('div').textContent=report
          verification.hidden=false
        }
        failbox.hidden=false
      }
      function ready(){
        if(done||!sdk||!checked||!root.hidden||!panel.isConnected)return
        let config
        try{config=sdk.getConfig()}catch{return fail('AquaVaults could not verify the community.')}
        if(config?.wallet?.adapter!==trading.adapter||config.wallet.headless!==true||config.wallet.autoConnect!==false)
          return fail('The trading wallet controls could not be verified.')
        // Custom mint selectors settle asynchronously. A default or reversed
        // pair must never become visible while the intended token is loading.
        const from=field('fromSelect'),to=field('toSelect')
        const brand=widgetBrand(root)
        if(brand!=='Maxi Friends'||!widgetMatches(config,from?.value,to?.value,pair,brand)){
          const status=(control,expected)=>{
            if(!control)return 'unavailable'
            if(control.value===expected)return 'matched'
            if(!control.value)return 'pending'
            if(control.value===solMint||control.value===usdcMint)return 'different preset'
            return validMint(control.value)?'different mint':'mint unavailable'
          }
          const id=listingID(config)
          const group=selectedMaxi(config,brand)&&brand==='Maxi Friends'?'matched':id==='stupidmfs'?'original ID, name unconfirmed':id==='aquavaults'?'provider default':id?'different listing':'pending'
          report=['Community · '+group,'Listing lock · '+(config?.lockCommunity===true?'confirmed':'unconfirmed'),
            'Pay token · '+status(from,pair.input),'Receive token · '+status(to,pair.output)].join('\n')
          if(!selectedMaxi(config,brand)||brand!=='Maxi Friends')reason='AquaVaults did not select the Maxi Friends community.'
          else if(config?.lockCommunity!==true)reason='AquaVaults did not lock the community selection.'
          else if(!from||!to)reason='AquaVaults did not load both token selectors.'
          else if(from.value!==pair.input)reason='AquaVaults could not select the requested payment token.'
          else reason='AquaVaults could not select the requested receive token.'
          return
        }
        stop()
        status.hidden=true
        root.hidden=false
        root.inert=false
        trading.ready(restoreFocus)
        panel.readReceive=()=>!root.hidden&&!root.inert&&field('toSelect')?.value
        risk.textContent='Rug check'
        risk.dataset.checkToken=''
        risk.setAttribute('aria-label','Rug check for the token you receive')
      }
      status.hidden=false
      failbox.hidden=true
      timer=setTimeout(()=>fail(reason),16000)
      // Untrusted deep links may not override the mint chosen by the chart.
      const clean=widgetURL(location.href)
      if(clean.href!==location.href)history.replaceState(history.state,'',clean)
      try{
        await library('https://cdn.jsdelivr.net/npm/@solana/web3.js@1.95.8/lib/index.iife.min.js','ujeTtvHxhu2g5lnu14Roii2ajvVKJ74KQ6eo6GGfAi0IrKZ1YkF8N68Iw5VmIJO0')
        if(done)return
        const [,walletUI]=await Promise.all([
          library(communityScript,communityHash), marketModule('trading-wallet.js?v=wallet1')
        ])
        if(done)return
        const session=token()
        trading=walletUI.mountTradingWallet(panel,{
          isCurrent:()=>!done && currentSwap===view && root.isConnected && !root.hidden && !root.inert &&
            token()===session && window.MFAccount?.current?.()!==false,
          signedIn:()=>!!token(),notice,
          reset:message=>{if(!done && currentSwap===view)load(message)}
        })
      }catch{return fail('The verified swap widget could not load.')}
      if(done)return
      try{
        // The SDK looks up custom mints asynchronously via its own URL parameters.
        // Only supply the verified chart pair, then remove these temporary keys.
        selectedURL=widgetURL(location.href,pair)
        history.replaceState(history.state,'',selectedURL)
        sdk=window.AquaVaultsSDK.mount('#swap-widget',{
          apiBase:'https://aquavaults.com/',community:avCommunity,lockCommunity:true,
          defaultFrom:pair.input,defaultTo:mint,wallet:{autoConnect:false,headless:true,adapter:trading.adapter},
          settings:{fee:{default:1.0,locked:false},slippage:{default:1.0}},
          onReady:()=>queueMicrotask(ready)
        })
      }catch{return fail('AquaVaults could not start the swap form.')}
      try{
        const res=await fetch('https://aquavaults.com/api/jupiter/tokens/v2/search?query='+encodeURIComponent(mint),{
          credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal
        })
        if(!res.ok)throw Error()
        const json=await res.json()
        if(done)return
        const tokens=Array.isArray(json)?json:json.tokens||json.data
        if(!tokens?.some(t=>(t.id||t.address||t.mint)===mint))return fail('AquaVaults could not confirm this mint.')
        checked=true
        // A programmatic value change may not trigger a mutation event.
        probe=setInterval(ready,125)
        ready()
      }catch{fail('AquaVaults could not confirm token access from this site.')}
    }
    load()
    return view
  }
  document.addEventListener('click',event=>{
    const check=event.target.closest('button[data-check-token]')
    if(check){event.stopPropagation();checkToken(check);return}
    const button=event.target.closest('button.av-open')
    if(button){event.stopPropagation();showSwap(button)}
  },true)
  function contract(asset) {
    const address=asset.tokenAddress
    return `<button type="button" class="mf-copy" data-contract="${escapeHtml(address)}" title="${escapeHtml(address)}">Copy ${escapeHtml(address.slice(0,6))}…${escapeHtml(address.slice(-5))}</button>`
  }
  const historyKey=(asset,range)=>[asset.id,asset.chainId,asset.tokenAddress,asset.pairAddress,range].join(':')
  function xPositions(data) {
    const start=data.points[0].timestamp,span=data.points.at(-1).timestamp-start
    const pad=data.hasCandles?4:0
    return data.points.map(p=>pad+(760-2*pad)*(p.timestamp-start)/span)
  }
  function chartControls(node,data){
    const xs=xPositions(data)
    const svg=node.querySelector('svg')
    if(!svg||data.points.length<2)return
    const panel=document.createElement('div')
    panel.className='mf-inspect'
    const label=document.createElement('output')
    const slider=document.createElement('input')
    slider.type='range'
    slider.min=0
    slider.max=data.points.length-1
    slider.value=slider.max
    slider.setAttribute('aria-label','Inspect historical prices')
    const point=(i)=>{
      const p=data.points[i]
      if(!p)return
      label.textContent=new Date(p.timestamp).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',year:'numeric'})+' · '+money(p.price)
      slider.setAttribute('aria-valuetext',label.textContent)
      if(data.hasCandles && state.chartMode==='candles')label.textContent+='  ·  O '+money(p.open)+'  H '+money(p.high)+'  L '+money(p.low)+'  C '+money(p.close)
      slider.setAttribute('aria-valuetext',label.textContent)
      cursor.setAttribute('x1',xs[i])
      cursor.setAttribute('x2',cursor.getAttribute('x1'))
      slider.value=i
    }
    const cursor=document.createElementNS('http://www.w3.org/2000/svg','line')
    cursor.setAttribute('y2',250)
    cursor.setAttribute('stroke','#292724')
    cursor.setAttribute('stroke-dasharray','5 5')
    svg.append(cursor)
    slider.oninput=()=>point(Number(slider.value))
    svg.onpointermove=e=>{
      const box=svg.getBoundingClientRect()
      const x=(e.clientX-box.left)*760/box.width
      point(xs.reduce((a,v,i)=>Math.abs(v-x)<Math.abs(xs[a]-x)?i:a,0))
    }
    point(data.points.length-1)
    panel.append(label,slider)
    node.querySelector('.chart-dates').after(panel)
    const first=data.points[0].timestamp,last=data.points.at(-1).timestamp
    const pins=document.createElement('div')
    pins.className='mf-pins'
    const taken=[]
    for(const post of state.posts||[]){
      const at=Date.parse(post.createdAt.replace(' ','T').replace(/(\d\d:\d\d:\d\d)$/,'$1Z'))
      if(at<first||at>last||!Number.isFinite(at)||first>=last)continue
      const i=data.points.reduce((a,p,j)=>Math.abs(p.timestamp-at)<Math.abs(data.points[a].timestamp-at)?j:a,0)
      const x=100*(at-first)/(last-first)
      if(taken.some(n=>Math.abs(n-x)<8))continue
      taken.push(x)
      const pin=document.createElement('button')
      pin.textContent=taken.length
      pin.type='button'
      pin.style.left=Math.min(96,Math.max(4,x))+'%'
      pin.title=post.author+' · '+new Date(at).toLocaleString()
      pin.setAttribute('aria-label','Read post by '+pin.title)
      pin.onclick=()=>{
        point(i)
        const target=document.getElementById('talk-'+post.id)
        target?.scrollIntoView({block:'center'})
        target?.focus({preventScroll:true})
      }
      pins.append(pin)
    }
    if(taken.length){svg.after(pins);pins.insertAdjacentHTML('afterend','<small>Numbered markers open Floor posts near that price sample.</small>')}
  }
  function room(asset,community){
    state.posts=community?.posts||[]
    const side=$('.detail-side')
    const heading=$('.conversation h2')
    heading.insertAdjacentHTML('afterend',`<a class="mf-discuss" href="/?discuss=${encodeURIComponent(asset.symbol)}">Post about $${escapeHtml(asset.symbol)}</a>`)
    if(!community) {
      $('.conversation .empty-copy').textContent='Checking the Floor…'
      side.querySelectorAll('section:nth-child(2),section:nth-child(3)').forEach(s=>s.hidden=true)
    }
    if(community?.unavailable){
      $('.conversation .empty-copy').textContent='Discussion is temporarily unavailable.'
      side.querySelectorAll('section:nth-child(2),section:nth-child(3)').forEach(s=>s.hidden=true)
    }
    if(asset.chainId) {
      $('.asset-title p').textContent='$'+asset.symbol+' · '+asset.chainId+' · Unverified'
      $('.asset-title p').insertAdjacentHTML('afterend',contract(asset))
      heading.insertAdjacentHTML('afterend','<p class="empty-copy">Ticker discussion can include different tokens with the same symbol. Check the contract.</p>')
    }
    const stats=[['Market cap',money(asset.marketCapUsd,true)],['24h volume',money(asset.volume24hUsd,true)],['7 days',percent(asset.change7d)],[asset.chainId?'Pool liquidity':'Liquidity',money(asset.liquidityUsd,true)]].filter(x=>x[1]!=='—')
    if(stats.length)$('#asset-detail .premium-chart-panel').insertAdjacentHTML('afterend',
      '<div class="desk-stats">'+stats.map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')+'</div>')
    if(community){
      const news=document.createElement('section')
      news.className='mf-news asset-panel'
      side.append(news)
      MF.news(news,asset.symbol)
    }
  }

  let searchTimer = 0
  function searchDex(query) {
    clearTimeout(searchTimer)
    state.dexQuery=''
    state.dexAssets=[]
    state.searchText='Checking decentralized exchanges…'
    renderAssets()
    if (query.trim().length < 2) { state.dexAssets = []; renderDexResults(); return }
    const results=$('#dex-results')
    results.hidden=!state.watchOnly
    results.textContent='Checking decentralized exchanges…'
    searchTimer = setTimeout(async () => {
      try {
        const data = await findCoins(query)
        if (state.query.trim() === query.trim()) { state.dexAssets = data.assets || []
          state.dexUpdated=data.updatedAt
          state.dexQuery=query.trim().toLowerCase()
          state.searchText=''
          renderAssets()
          renderDexResults()
          if(state.watchOnly&&!state.dexAssets.length){results.hidden=false;results.textContent='No matching pools with at least $5K in liquidity.'} }
      } catch (error) {
        if (state.query.trim() === query.trim()) { state.dexAssets = []; state.searchText="Coin search unavailable. Try again shortly.";renderAssets();results.hidden=!state.watchOnly;results.textContent=state.searchText }
      }
    }, 350)
  }

  function renderAssetDetail(asset, community = null) {
    state.activeAsset = asset
    document.title = `${asset.name} (${asset.symbol}) — Maxi Friends Markets`
    $('#markets-home').hidden = true
    const node = $('#asset-detail')
    node.hidden = false
    const posts = community?.posts || []
    const live = community?.live || []
    node.innerHTML = `<header class="asset-detail-header"><div><a href="/markets/" class="back-markets">Markets</a><div class="asset-title">${logo(asset)}<div><h1>${escapeHtml(asset.name)}</h1><p>$${escapeHtml(asset.symbol)}${finite(asset.rank) ? ` · Rank #${asset.rank}` : ''}</p></div></div></div><div class="asset-price"><b>${money(asset.priceUsd)}</b><span class="${direction(asset.change24h)}">${percent(asset.change24h)} · 24h</span></div></header><div class="asset-detail-grid"><div><section class="asset-panel premium-chart-panel"><div class="chart-heading"><div><h2>Price history</h2></div><div class="chart-ranges" role="group" aria-label="Chart timeframe">${['1d','7d','30d','1y'].map((range) => `<button type="button" data-chart-range="${range}" aria-pressed="${range === state.activeRange}" class="${range === state.activeRange ? 'active' : ''}">${range.toUpperCase()}</button>`).join('')}</div></div><div id="history-chart" class="history-chart" aria-live="polite"><div class="chart-loading">Loading ${state.activeRange.toUpperCase()} market history…</div></div></section><section class="asset-panel conversation"><span class="asset-eyebrow">MARKET CONVERSATION</span><h2>Maxis talking about $${escapeHtml(asset.symbol)}</h2>${posts.length ? posts.map((post) => `<article tabindex="-1" id="talk-${Number(post.id)}">${post.avatarUrl ? `<a href="${post.employeeId ? `/people/${Number(post.employeeId)}` : '/search'}"><img src="${escapeHtml(post.avatarUrl)}" alt="${escapeHtml(post.author)} profile"></a>` : '<span class="asset-mark">MF</span>'}<div><a href="${post.employeeId ? `/people/${Number(post.employeeId)}` : '/search'}"><b>${escapeHtml(post.author)}</b></a><time>${formatDate(post.createdAt)}</time><p>${linkTags(post.body)}</p><a href="/?post=${Number(post.id)}">Open on Floor</a></div></article>`).join('') : `<p class="empty-copy">No Maxis are talking about this asset yet. Start the conversation on the Floor with $${escapeHtml(asset.symbol)}.</p>`}</section></div><aside class="detail-side"><section class="asset-panel"><button type="button" class="watch-large ${state.watchlist.has(assetKey(asset)) ? 'active' : ''}" data-watch-large data-watch="${escapeHtml(assetKey(asset))}">${state.watchlist.has(assetKey(asset)) ? 'WATCHING' : 'ADD TO WATCHLIST'}</button><p class="empty-copy">Private by default. Maxi Friends never publishes your watchlist automatically.</p></section><section class="asset-panel"><span class="asset-eyebrow">MEET THE MAXIS</span><h2>${Number(community?.watchCount || 0)} watching</h2><div class="people-here"></div></section><section class="asset-panel"><span class="asset-eyebrow">LIVE MARKET CREATORS</span><h2>${live.length ? `${live.length} live now` : 'No one is live.'}</h2>${live.length ? live.map((channel) => `<a class="mover-row" href="/live/?channel=${encodeURIComponent(channel.uid)}"><b>${escapeHtml(channel.displayName)}<span> · ${escapeHtml(channel.title || channel.category)}</span></b><strong class="down">LIVE</strong></a>`).join('') : '<p class="empty-copy">No one is live on this market right now.</p>'}</section><section class="asset-panel"><span class="asset-eyebrow">DATA SOURCE</span><p class="empty-copy">${escapeHtml(asset.source || state.assetsSource || 'Market provider')} · ${relative(asset.updatedAt || state.assetsUpdatedAt)}. Values may be delayed.</p></section></aside></div>`
    if(asset.historyOnly){
      node.querySelector('.asset-price').textContent='Live quote unavailable'
      node.querySelector('.detail-side > section:last-child p').textContent='History is shown separately with its source and timestamp.'
    }
    boardLink(node)
    node.classList.add('market-desk')
    node.removeAttribute('aria-live')
    node.dataset.assetKey=assetKey(asset)
    node.querySelector('#history-chart').removeAttribute('aria-live')
    node.querySelector('.chart-loading').setAttribute('role','status')
    const title=node.querySelector('.chart-heading h2')
    title.textContent='$'+asset.symbol+' / USD'
    const expand=document.createElement('button')
    expand.type='button'
    expand.className='desk-expand'
    expand.textContent='Expand'
    expand.onclick=()=>{
      const panel=expand.closest('.premium-chart-panel')
      if(panel.parentElement.tagName==='DIALOG')return panel.parentElement.close()
      const dialog=document.createElement('dialog')
      dialog.className='market-desk desk-full'
      dialog.setAttribute('aria-label',asset.symbol+' price chart')
      panel.placeholder=document.createComment('Chart')
      panel.before(panel.placeholder)
      document.body.append(dialog)
      dialog.append(panel)
      expand.textContent='Exit'
      dialog.onclose=()=>{
        panel.placeholder.replaceWith(panel)
        dialog.remove()
        expand.textContent='Expand'
        expand.focus({preventScroll:true})
      }
      dialog.showModal()
      expand.focus()
    }
    node.querySelector('.chart-heading').append(expand)
    node.querySelector('.chart-heading').insertAdjacentHTML('beforeend',swapButton(asset))
    node.dataset.symbol=asset.symbol
    room(asset,community)
    addSwapPanel(node,asset)
    if(asset.chainId&&asset.tokenAddress){
      const target='/c/token/?asset='+encodeURIComponent(assetKey(asset))
      const entry=document.createElement('section')
      entry.className='asset-panel community-entry'
      entry.innerHTML=`<a href="${target}"><b>$${escapeHtml(asset.symbol)} community</b><span>Visit page</span></a><a class="claim-entry" href="${target}&amp;claim=1">Claim community</a>`
      node.querySelector('.conversation').before(entry)
      if(community)MF.api('/token/community/profile?asset='+encodeURIComponent(assetKey(asset))).then(d=>{
        if(!entry.isConnected)return
        const link=entry.lastElementChild
        if(d.claimed&&!d.editor)link.remove()
        else if(d.editor)link.textContent='Manage community'
        else if(d.reserved)link.textContent='View reservation'
        else if(d.tester){link.textContent='Test community claim';link.href=target+'&sandbox=1&claim=1'}
        else if(!d.open)link.textContent='Claim info · $49.99 once'
        else if(d.application)link.textContent='View my claim'
      }).catch(()=>{})
    }
    introduce(asset,community)
    if(!asset.chainId&&!['USDT','USDC'].includes(asset.symbol)){
      const coin=encodeURIComponent(asset.symbol)
      node.querySelector('.premium-chart-panel').insertAdjacentHTML('afterend','<div class="tool-links"><a href="/markets/?tool=compare&coin='+coin+'">Compare returns</a><a href="/markets/?tool=alerts&coin='+coin+'">Perp price alert</a></div>')
    }
  }

  let plot,chartPending=false
  function renderHistory(data) {
    const node = $('#history-chart')
    if (!node || !data?.points?.length) return
    chartPending=false
    const stats=data.stats, xs=xPositions(data), candles=data.hasCandles&&state.chartMode==='candles'
    const max=candles?stats.highUsd:Math.max(...data.points.map(p=>p.price))
    const min=candles?stats.lowUsd:Math.min(...data.points.map(p=>p.price))
    const y=v=>max===min?125:10+230*(max-v)/(max-min)
    const width=Math.max(1,Math.min(12,(data.stepMs||0)*530/(data.points.at(-1).timestamp-data.points[0].timestamp)))
    let mark=''
    if(candles){
      mark=data.points.map((p,i)=>{
        const color=p.close>=p.open?'#007851':'#b6343c',top=y(Math.max(p.open,p.close))
        return `<line x1="${xs[i]}" x2="${xs[i]}" y1="${y(p.high)}" y2="${y(p.low)}" stroke="${color}" stroke-width="1.3"/><rect x="${xs[i]-width/2}" y="${top}" width="${width}" height="${Math.max(1.3,Math.abs(y(p.close)-y(p.open)))}" fill="${color}"/>`
      }).join('')
    }else{
      const segments=[]
      data.points.forEach((p,i)=>{
        if(!i||data.stepMs&&p.timestamp-data.points[i-1].timestamp>data.stepMs*1.5)segments.push([])
        segments.at(-1).push([xs[i],y(p.price)])
      })
      mark=segments.map(a=>a.length===1?`<circle cx="${a[0][0]}" cy="${a[0][1]}" r="3" fill="#1539d1"/>`:
        `<polygon points="${a[0][0]},250 ${a.join(' ')} ${a.at(-1)[0]},250" fill="url(#market-fill)"/><polyline points="${a.join(' ')}"></polyline>`).join('')
    }
    // Keep the time scale intact. Dashes denote missing samples, never new candles.
    if(data.hasCandles&&data.stepMs){
      const guides=[]
      for(let i=1;i<data.points.length;i++){
        const p=data.points[i],prev=data.points[i-1]
        if(p.timestamp-prev.timestamp>data.stepMs*1.5)
          guides.push(`<line x1="${xs[i-1]}" y1="${y(prev.price)}" x2="${xs[i]}" y2="${y(candles?p.open:p.price)}" stroke="#8998b5" stroke-width="1.5" stroke-dasharray="4 5"/>`)
      }
      const lastY=y(data.points.at(-1).price)
      mark=guides.join('')+mark+`<line x1="0" y1="${lastY}" x2="760" y2="${lastY}" stroke="#1148c9" opacity=".45" stroke-dasharray="3 4"/>`
    }
    const caption=data.hasCandles?({300000:'5 min',900000:'15 min',3600000:'1 hour',14400000:'4 hours',21600000:'6 hours',86400000:'1 day'}[data.stepMs]||''):'Sampled prices'
    const mode=candles?'Candles':'Line'
    node.innerHTML=`<div class="mf-mode"><span>${caption}${data.partial?' · Gaps or partial coverage':''}</span>
      ${data.hasCandles?`<div role="group" aria-label="Chart style"><button data-mode="line" aria-pressed="${!candles}">Line</button><button data-mode="candles" aria-pressed="${candles}">Candles</button></div>`:''}</div>
      <div class="chart-summary"><strong class="${direction(stats.changePercent)}">${percent(stats.changePercent)}</strong><span>${data.partial?'Available history':escapeHtml(data.range.toUpperCase())} change</span><small>${data.stale?'<mark class="delayed-quote">Delayed</mark> ':''}${relative(data.updatedAt)} · ${escapeHtml(data.source)}</small></div>
      <svg class="asset-chart premium-chart" viewBox="0 0 760 260" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(data.asset.name)} ${escapeHtml(data.range)} price history · ${mode}"><defs><linearGradient id="market-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1539d1" stop-opacity=".18"/><stop offset="1" stop-color="#1539d1" stop-opacity="0"/></linearGradient></defs>${mark}</svg>
      <div class="history-stats"><div><span>${data.hasCandles?'OPEN':'FIRST SAMPLE'}</span><b>${money(stats.openUsd)}</b></div><div><span>${data.hasCandles?'HIGH':'SAMPLED HIGH'}</span><b>${money(stats.highUsd)}</b></div><div><span>${data.hasCandles?'LOW':'SAMPLED LOW'}</span><b>${money(stats.lowUsd)}</b></div><div><span>LAST SAMPLE</span><b>${money(stats.currentUsd)}</b></div></div>`
    node.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
      state.chartMode=b.dataset.mode
      renderHistory(data)
      node.querySelector('[aria-pressed="true"]').focus({preventScroll:true})
    })
    const dates=document.createElement('div')
    dates.className='chart-dates'
    for(const p of [data.points[0],data.points.at(-1)]){
      const date=document.createElement('span')
      date.textContent=new Date(p.timestamp).toLocaleString(undefined,data.range==='1d'?{hour:'numeric',minute:'2-digit'}:{month:'short',day:'numeric'})
      dates.append(date)
    }
    node.querySelector('svg').after(dates)
    chartControls(node,data)
    const request=state.chartRequest
    marketModule('spot-chart.js?v=read2').then(({mountSpot})=>{
      if(!dates.isConnected||request!==state.chartRequest)return
      plot=mountSpot(node,data,state,assetKey(state.activeAsset))
    }).catch(()=>{}) // The accessible SVG remains usable if the chart module fails.
    if(data.offline)addRetry(node,state.activeAsset,data.range)
  }

  // Short, tab-local cache of public OHLCV only. Revalidate the source payload on read.
  const poolCache='mf.recentPools.v1'
  function savedPools(){
    try{
      const entries=JSON.parse(sessionStorage.getItem(poolCache)||'[]')
      return entries.filter(x=>x.at<=Date.now() && Date.now()-x.at<7200000)
    }catch{return []}
  }
  async function priceHistory(asset,range){
    if(!asset.chainId){
      const data=await api('/market/history?asset='+encodeURIComponent(asset.id)+'&range='+range,{signal:AbortSignal.timeout(15000)})
      if(data.asset?.id!==asset.id||data.range!==range)throw Error('History mismatch')
      return data
    }
    const params={chain:asset.chainId,pool:asset.pairAddress,token:asset.tokenAddress,range}
    const endpoint=poolURL(params)
    try {
      const data=await api('/market/pool?'+new URLSearchParams(params),{signal:AbortSignal.timeout(4900)})
      if(!data.points?.length||data.chain!==params.chain||!sameAddress(data.pool,params.pool)||!sameAddress(data.token,params.token)||data.range!==range)throw Error()
      return data
    } catch {
      try {
        const res=await fetch(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12500)})
        if(!res.ok)throw Error()
        const raw=await res.json()
        const valid=poolHistory(raw,params)
        try{
          const entries=savedPools().filter(x=>x.endpoint!==endpoint).slice(-7)
          entries.push({endpoint,at:Date.now(),raw})
          sessionStorage.setItem(poolCache,JSON.stringify(entries))
        }catch{}
        return valid
      }catch(error){
        const cached=savedPools().find(x=>x.endpoint===endpoint)
        if(!cached)throw error
        return {...poolHistory(cached.raw,params),stale:true,offline:true}
      }
    }
  }
  function exchangeChart(node,asset,range){
    if(!asset.chainId||!/^[a-z0-9-]+$/.test(asset.chainId)||!/^[a-z0-9_-]{20,120}$/i.test(asset.pairAddress||'')){
      node.innerHTML='<div class="chart-unavailable">Price history unavailable. Try another range.</div>'
      return
    }
    const url='https://dexscreener.com/'+asset.chainId+'/'+asset.pairAddress
    const interval={'1d':15,'7d':60,'30d':240,'1y':'1D'}[range]
    node.innerHTML=`<div class="pair-source"><b>DEX Screener · ${escapeHtml(asset.dexId||asset.chainId)}</b><a href="${url}" target="_blank" rel="noopener noreferrer">Open pair</a></div>
      <p>Price history is temporarily unavailable. Retry or check the original pair.</p>
      <details><summary>Show DEX Screener chart</summary><iframe loading="lazy" class="pair-chart" title="${escapeHtml(asset.name)} pair chart" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups" src="${url}?embed=1&amp;loadChartSettings=0&amp;theme=light&amp;chartTheme=light&amp;trades=0&amp;info=0&amp;tabs=0&amp;chartLeftToolbar=0&amp;chartType=usd&amp;interval=${interval}"></iframe></details>`
  }

  function profileOption(){
    const asset=state.activeAsset,button=$('[data-watch-large]')
    if(!asset||!button)return
    const key=assetKey(asset),visible=state.publicWatchlist.has(key)
    const note=button.nextElementSibling
    note.innerHTML=state.watchlist.has(key)?
      `<button type="button" class="profile-option" data-visibility="${escapeHtml(key)}">${visible?'Make private':'Show on my profile'}</button>${visible?'You appear here and on your profile.':'Private. Share to meet other Maxis here.'}`:
      'Watch privately or choose to appear here.'
  }
  function introduce(asset,community){
    profileOption()
    const list=$('.people-here')
    if(!list||!community?.people)return
    list.innerHTML=community.people.length?community.people.map(x=>`<a href="/people/${Number(x.id)}"><span>${/^https:\/\//.test(x.avatar)?`<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${escapeHtml(x.avatar)}">`:escapeHtml(x.name.slice(0,1))}</span><div><b>${escapeHtml(x.name)}</b><small>${escapeHtml(x.intro||'View profile')}</small></div><i class="mi mi-external" aria-hidden="true"></i></a>`).join(''):'<p class="empty-copy">No public profiles yet. Only people who share this coin appear here.</p>'
  }
  async function loadHistory(asset, range = state.activeRange) {
    const request=state.chartRequest=Symbol()
    plot?.destroy();plot=null;chartPending=true
    state.activeRange = range
    document.querySelectorAll('[data-chart-range]').forEach(button=>{
      const selected=button.dataset.chartRange===range
      button.classList.toggle('active', selected)
      button.setAttribute('aria-pressed',String(selected))
    })
    const key=historyKey(asset,range)
    const node = $('#history-chart')
    const previous=state.history.get(key)
    if(previous && !previous.offline && Date.now()-previous.fetchedAt<180000)return renderHistory(previous)
    if (node) node.innerHTML = `<div class="chart-loading" role="status">Loading ${range.toUpperCase()} market history…</div>`
    try {
      const data=await priceHistory(asset,range)
      if(request!==state.chartRequest)return
      data.fetchedAt=Date.now()
      data.asset={...data.asset,name:asset.name}
      state.history.set(key, data)
      if (state.activeAsset?.id === asset.id && state.activeRange === range) renderHistory(data)

    } catch (error) {
      if(request!==state.chartRequest||!node?.isConnected||state.activeRange!==range||state.activeAsset?.id!==asset.id)return
      if(previous)renderHistory({...previous,stale:true,offline:false})
      else exchangeChart(node,asset,range)
      addRetry(node,asset,range)
    }
  }
  function addRetry(node,asset,range){
    const retry=document.createElement('button')
    retry.textContent='Retry price history'
    retry.className='mf-retry'
    retry.onclick=()=>loadHistory(asset,range)
    node.prepend(retry)
  }

  function chartPoints(values, width, height) {
    const clean = values.filter(finite).map(Number)
    const min = Math.min(...clean), max = Math.max(...clean), range = max - min || 1
    return clean.map((value, index) => `${(index / Math.max(1,clean.length - 1)) * width},${height - ((value - min) / range) * (height - 12)}`).join(' ')
  }
  function formatDate(value) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined,{month:'short',day:'numeric'}) }
  function linkTags(value) { return MF.linkCoins(value) }
  function assetId(symbol) { return state.assets.find((asset) => asset.symbol === String(symbol).toUpperCase())?.id || String(symbol).toLowerCase() }

  // A partial price board is not the supported history list. These IDs match
  // the curated history route in backend/market-data.js, never a DEX ticker.
  const historyAssets=[
    ['bitcoin','BTC','Bitcoin'],
    ['ethereum','ETH','Ethereum'],
    ['solana','SOL','Solana'],
    ['tether','USDT','Tether'],
    ['usd-coin','USDC','USDC'],
    ['ripple','XRP','XRP'],
    ['binancecoin','BNB','BNB'],
    ['dogecoin','DOGE','Dogecoin'],
    ['cardano','ADA','Cardano'],
    ['avalanche-2','AVAX','Avalanche'],
    ['chainlink','LINK','Chainlink'],
    ['polkadot','DOT','Polkadot'],
  ]
  async function openDetail() {
    const wanted = slug()
    const dex=new URLSearchParams(location.search).get('dex')
    if (!wanted&&!dex) return
    let asset = state.assets.find((item) => item.id === wanted || item.symbol.toLowerCase() === wanted)
    if(dex){
      asset=undefined
      $('#markets-home').hidden=true
      $('#asset-detail').hidden=false
      $('#asset-detail').textContent='Checking the contract…'
      try{
        const data=await findCoins(dex.split(':')[1]||'')
        const [chain,address]=dex.split(':')
        if(chain==='solana'){
          // Solana addresses are case sensitive. An ambiguous URL must never select another mint.
          if(dex==='solana:'+address&&validMint(address)){
            asset=data.assets.find(x=>x.chainId==='solana'&&x.tokenAddress===address)
          }
        }else{
          asset=data.assets.find(x=>assetKey(x)===dex)||
            data.assets.find(x=>x.chainId===chain&&sameAddress(x.tokenAddress,address))
        }
        if(asset)asset.updatedAt=data.updatedAt
      }catch{}
      if(!asset){
        $('#asset-detail').innerHTML='<section class="asset-panel"><h2>Pool data unavailable</h2><p>We could not confirm this contract in a liquid pool.</p><a href="/markets/">Back to Markets</a></section>'
        const mint=dex.slice('solana:'.length)
        if(dex==='solana:'+mint&&validMint(mint)){
          const check=document.createElement('button')
          check.type='button'
          check.className='rc-open'
          check.dataset.checkToken=mint
          check.setAttribute('aria-haspopup','dialog')
          check.textContent='Check token risk'
          $('#asset-detail .asset-panel a').before(check,' ')
        }
        return
      }
    }
    if(!asset&&!dex){
      const match=historyAssets.find(([id,symbol])=>id===wanted||symbol.toLowerCase()===wanted)
      if(match){
        const [id,symbol,name]=match
        const snapshot=directorySnapshot(state.overview)
        const quote=snapshot.assets.find(a=>a.id===id&&a.symbol===symbol)
        asset=quote&&!snapshot.assetsStale?
          {...quote,source:snapshot.assetsSource,updatedAt:snapshot.assetsUpdatedAt}:
          {id,symbol,name,historyOnly:true}
      }
    }
    if (!asset) {
      $('#markets-home').hidden = true
      const node = $('#asset-detail'); node.hidden = false; node.innerHTML = '<section class="asset-panel"><h1>Asset not found.</h1><p class="empty-copy">Maxi Friends only lists a carefully selected market universe right now.</p><a href="/markets/">View supported markets</a></section>'
      return
    }
    renderAssetDetail(asset)
    loadHistory(asset)
    const panel=document.querySelector('.desk-full .premium-chart-panel')||$('.premium-chart-panel')
    try { renderAssetDetail(asset, await api(`/market/community?asset=${encodeURIComponent(asset.symbol)}&key=${encodeURIComponent(assetKey(asset))}`,{signal:AbortSignal.timeout(14500)})) } catch { renderAssetDetail(asset, {unavailable:true}) }
    // Keep chart interactions intact while community data arrives.
    const fresh=$('#asset-detail .premium-chart-panel')
    fresh.replaceWith(panel.closest('dialog')?panel.placeholder:panel)
    const cached=state.history.get(historyKey(asset,state.activeRange))
    if(cached&&state.posts.length&&plot)plot.refreshPosts()
    else if(cached&&state.posts.length&&!chartPending)renderHistory(cached)
  }

  let tools
  function setFilters(query,watchOnly) {
    const field=$('#market-search')
    $('#clear-coin-search').hidden=!query.trim()
    $('#watchlist-filter').setAttribute('aria-pressed',String(watchOnly))
    if(field.value.trim()!==query)field.value=query
    if(state.query===query&&state.watchOnly===watchOnly)return
    state.query=query
    state.watchOnly=watchOnly
    state.sort='rank'
    $('#asset-sort').value='rank'
    $('#dex-results').hidden=true
    searchDex(query)
  }
  function findCoin(value){
    if(tools)return tools.search(value)
    const url=new URL(location.href)
    url.searchParams.delete('watchlist')
    if(value.trim())url.searchParams.set('search',value.trim())
    else url.searchParams.delete('search')
    history.replaceState(history.state,'',url)
    setFilters(value.trim(),false)
  }
  function boardLink(node) {
    // Only restore an immediately preceding Markets board in this tab.
    // A shared link or a new tab keeps the ordinary Markets destination.
    const back=node.querySelector('.back-markets,.cp-back a[href="/markets/"]')
    if(!back||history.length<2)return
    const n=window.navigation
    const source=n?n.entries().find(entry=>entry.index===n.currentEntry?.index-1)?.url:document.referrer
    if(!source)return
    const previous=new URL(source)
    if(previous.origin!==location.origin||previous.pathname!=='/markets/'||previous.searchParams.has('asset')||previous.searchParams.has('dex'))return
    const p=previous.searchParams
    const names={spot:'Spot prices',overview:'Heatmap & news',discover:'Discover',radar:'Wallets',compare:'Compare',alerts:'Alerts',solana:'Dashboard'}
    const label=p.get('watchlist')==='1'?'Watchlist':p.get('search')?'Search results':
      previous.hash==='#community-watch'?'Whales':Object.hasOwn(names,p.get('tool'))?names[p.get('tool')]:'Markets'
    back.textContent=label
    back.href=previous.href
    back.onclick=event=>{
      if(event.defaultPrevented||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
      event.preventDefault()
      history.back()
    }
  }
  function bind() {
    const home=$('#markets-home')
    home.addEventListener('click',activateMarketRow)
    home.addEventListener('auxclick',activateMarketRow)
    const field=$('#market-search')
    field.addEventListener('input',event=>findCoin(event.target.value))
    $('#clear-coin-search').addEventListener('click',()=>{findCoin('');field.focus()})
    $('#asset-sort')?.addEventListener('change', (event) => { state.sort = event.target.value; renderAssets() })
    $('#watchlist-filter')?.addEventListener('click',()=>{
      if(tools)tools.switchTo(state.watchOnly?'solana':'watchlist')
      else location.assign(state.watchOnly?'/markets/':'/markets/?watchlist=1')
    })
    document.addEventListener('click', (event) => { const visibility = event.target.closest('[data-visibility]'); if (visibility) { event.preventDefault(); toggleVisibility(visibility.dataset.visibility); return } const watch = event.target.closest('[data-watch]'); if (watch) { event.preventDefault(); toggleWatch(watch.dataset.watch) } const mover = event.target.closest('[data-mover]'); if (mover) { document.querySelectorAll('[data-mover]').forEach((button) => button.classList.toggle('active', button === mover)); state.mover = mover.dataset.mover; renderMovers() } const range = event.target.closest('[data-chart-range]'); if (range && state.activeAsset) {try{localStorage.setItem('maxi.chart.range',range.dataset.chartRange)}catch{}loadHistory(state.activeAsset, range.dataset.chartRange)} })
    $('#account-action').addEventListener('click', () => token() ? location.assign('/profile') : signIn(location.pathname+location.search))
  }

  async function start() {
    bind()
    const home=!slug()&&!new URLSearchParams(location.search).has("dex")
    if(home){
      drawMap=overview({state,assetHref,assetKey,escapeHtml,percent,money,relative,logo,toast,loadWeeks})
      // Advanced tabs have their own providers. They must not hold up spot quotes.
      const nav=$('#tool-nav')
      const pendingTab=event=>{
        const tab=event.target.closest('[data-tool]')
        if(tab){nav.dataset.pending=tab.dataset.tool;$('#level-notice').textContent='Opening market tools…'}
      }
      nav.addEventListener('click',pendingTab)
      marketModule('terminal.js?v=paths2').then(({terminal})=>{
        nav.removeEventListener('click',pendingTab)
        tools=terminal({swapButton,money,percent,escapeHtml,state,assetHref,priceHistory,setFilters,signIn,token})
        if(nav.dataset.pending)nav.querySelector('[data-tool="'+nav.dataset.pending+'"]')?.click()
        tools.update()
      }).catch(()=>{
        nav.removeEventListener('click',pendingTab)
        nav.hidden=true
        $('#level-notice').innerHTML='Advanced tools unavailable. <a href="">Try again</a>'
      })
    }
    const heading=$('.news-hold')
    heading.classList.add('mf-news')
    heading.textContent='Loading headlines…'
    heading.addEventListener('mf-headlines', ({detail}) => {
      headlines = detail.items.slice(0,3).map(item => ({
        label:'Market news',title:item.title,url:item.url,source:item.source,time:item.published,stale:detail.stale
      }))
      if (wireReady) renderOverview()
    })
    MF.news(heading)
    document.addEventListener('click',async e=>{
      const copy=e.target.closest('[data-contract]')
      if(copy){
        try{await navigator.clipboard.writeText(copy.dataset.contract);toast('Contract copied')}catch{copy.textContent=copy.dataset.contract}
      } else if(!e.target.closest('.market-search-wrap'))$('#dex-results').hidden=true
    })
    $('#market-search').onfocus=renderDexResults
    $('#market-search').onkeydown=e=>{
      if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
      if(e.key==='Escape')$('#dex-results').hidden=true
      if(e.key==='ArrowDown'&&state.query.trim()){
        const first=$('#dex-results:not([hidden]) a')||$('#asset-list a.asset-name')
        if(first?.getClientRects().length){e.preventDefault();first.focus()}
      }
    }
    if(home&&!tools){
      const params=new URLSearchParams(location.search)
      const saved=params.get('watchlist')==='1'
      if(saved&&!token())return signIn('/markets/?watchlist=1')
      setFilters(saved?'':params.get('search')||'',saved)
    }
    if (token()) $('#account-action').textContent = 'My profile'
    const dex=new URLSearchParams(location.search).get('dex')
    const mint=isPilot(slug(),dex)?stuck.tokenAddress:dex?.split(':')[0]==='solana'?dex.split(':')[1]:null
    if(mint)marketModule('tks.js?v=desk9').then(m=>m.connect($('#asset-detail'),mint)).catch(()=>{})
    if(mint){
      const detail=$('#asset-detail')
      const attach=()=>{
        const panel=detail.querySelector('.tk-panel .tk-brand')
        if(panel&&!panel.parentElement.querySelector('.av-open')&&state.activeAsset?.tokenAddress===mint)
          panel.insertAdjacentHTML('afterend',swapButton(state.activeAsset))
      }
      new MutationObserver(attach).observe(detail,{childList:true,subtree:true})
    }
    const watches=loadWatchlist()
    let opening
    if(isPilot(slug(),dex)){
      $('#markets-home').hidden=true
      state.activeAsset={...stuck}
      const node=$('#asset-detail')
      node.hidden=false
      node.textContent='Opening $STUCK…'
      opening=marketModule('coin.js?v=pair2').then(({mountCoin})=>{
        mountCoin({node,asset:state.activeAsset,state,watches,api,escapeHtml,money,percent,toast,contract,introduce})
        boardLink(node)
        addSwapPanel(node,stuck)
        node.querySelector('.cp-chart-title')?.insertAdjacentHTML('beforeend',swapButton(stuck))
      }).catch(()=>{
        node.innerHTML='<p>Could not open this market. <a href="/markets/">Back to Markets</a></p>'
      })
    }else if(dex){
      $('#markets-home').hidden=true
      $('#asset-detail').hidden=false
      $('#asset-detail').textContent='Checking the contract…'
      opening=watches.then(openDetail)
    }
    const read=path=>api(path,{signal:AbortSignal.timeout(12000)}).catch(()=>null)
    function paint(){
      renderTape()
      renderOverview()
      renderMovers()
      renderTrends()
      renderAssets()
    }
    // A public preview never replaces a complete directory or decides a detail route.
    let previewing=false
    function preview(data,cached=false){
      if(!home||state.watchOnly||state.query||(state.assets.length&&(!previewing||cached)))return
      const batch=directorySnapshot(data)
      if(!batch.assets.length)return
      previewing=true
      Object.assign(state,batch)
      if(cached)state.assetsStale=true
      paint()
      $('#freshness').textContent=(cached?'Saved prices':'Market preview')+' · Updating price board…'
    }
    try{
      const saved=JSON.parse(localStorage.getItem('maxi.market.overview.v1'))
      const age=Date.now()-Date.parse(saved?.updatedAt)
      if(age>=0&&age<3600000&&saved?.success&&Array.isArray(saved.assets)){
        const assets=saved.assets.slice(0,10).filter(a=>a&&typeof a.name==='string'&&
          typeof a.id==='string'&&/^[A-Za-z0-9-]+$/.test(a.id)&&/^[A-Z0-9]{1,12}$/.test(a.symbol))
        preview({assets,source:'Saved overview',updatedAt:saved.updatedAt},true)
      }
    }catch{}
    // Keep each spot view on a single quote batch. Global figures have their own source and date.
    const globalRequest=read('/market/overview').then(data=>{
      state.overview=data
      if(wireReady&&!previewing)renderOverview()
      else preview(data)
    })
    read('/market/trends').then(data=>{
      state.trends=data?.trends||[]
      if(wireReady){renderTrends();renderAssets()}
    })
    let lastCheck=0,checking=false,lastGlobal=Date.now(),retry,failures=0
    async function quotes(initial=false){
      if(checking||(!initial&&(document.hidden||Date.now()-lastCheck<180000)))return
      checking=true
      try{
        if(Date.now()-lastGlobal>=360000){
          lastGlobal=Date.now()
          read('/market/overview').then(data=>{
            if(data)state.overview=data
            else if(state.overview)state.overview.stale=true
            renderOverview()
          })
        }
        const batch=directorySnapshot(await read('/market/assets'))
        if(batch.assets.length){
          Object.assign(state,batch)
          previewing=false
          failures=0
          clearTimeout(retry)
        }else{
          if(!state.assets.length){
            await globalRequest
            if(!state.assets.length)Object.assign(state,directorySnapshot(state.overview))
          }
          state.assetsStale=true
          if(home){
            clearTimeout(retry)
            const delay=Math.min(60000,3000*2**Math.min(failures++,5))
            retry=setTimeout(()=>{if(!document.hidden)quotes(true)},delay)
          }
        }
        for(const a of state.assets)applyWeek(a,state.history.get(historyKey(a,'7d')))
        paint()
        if(!batch.assets.length&&home&&!state.query){
          $('#freshness').textContent=(state.assets.length?'Showing delayed prices':'Prices unavailable')+' · Retrying automatically'
        }
      }finally{
        lastCheck=Date.now()
        checking=false
      }
    }
    await Promise.all([quotes(true),watches])
    if(token())renderAssets()
    if(home){
      setInterval(()=>quotes(),30000)
      const resume=()=>{if(!document.hidden)quotes(failures>0)}
      document.addEventListener('visibilitychange',resume)
      window.addEventListener('online',resume)
      window.addEventListener('pageshow',resume)
    }
    await (opening||openDetail())
    const pending=sessionStorage.getItem('mf.pendingWatch')
    if(token()&&pending&&!state.watchError){
      sessionStorage.removeItem('mf.pendingWatch')
      if(!state.watchlist.has(pending)){
        if(pending.includes(':') && !state.activeAsset){
          try{state.dexAssets=(await findCoins(pending.split(':')[1])).assets}catch{}
        }
        if([...state.assets,...state.dexAssets,state.activeAsset].some(a=>a&&assetKey(a)===pending))await toggleWatch(pending)
      }
    }

  }
  return start()
}
