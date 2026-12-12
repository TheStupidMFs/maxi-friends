(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev'
  const TOKEN_KEY = 'maxi.employee.session.v1'
  const state = { assets: [], overview: null, trends: [], watchlist: new Set(), publicWatchlist: new Set(), watchItems: new Map(), dexAssets: [], history: new Map(), activeAsset: null, activeRange: '7d', query: '', sort: 'rank', watchOnly: false, mover: 'change24h' }
  const $ = (selector) => document.querySelector(selector)
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
  const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  const money = (value, compact = false) => {
    if (!finite(value)) return '—'
    const number = Number(value)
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
  const slug = () => decodeURIComponent(new URLSearchParams(location.search).get('asset') || location.pathname.replace(/^\/markets\/?/, '').split('/')[0] || '').toLowerCase()
  // Keep asset detail routing inside the deployed Markets entry point. The
  // production Worker serves known static directories before SPA fallbacks,
  // so query-backed detail URLs are reliable on every Cloudflare route.
  const assetHref = (asset) => `/markets/?asset=${encodeURIComponent(asset.id)}`
  const assetKey = (asset) => String(asset.assetKey || (asset.chainId && asset.tokenAddress ? `${asset.chainId}:${asset.tokenAddress}` : asset.symbol || asset.id)).trim()
  const token = () => localStorage.getItem(TOKEN_KEY) || ''
  const authHeaders = () => token() ? { Authorization: `Bearer ${token()}` } : {}

  async function api(path, options = {}) {
    const response = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(options.headers || {}) }, cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.success === false) throw new Error(data.error || 'Market data is temporarily unavailable.')
    return data
  }

  function signIn(returnTo = location.pathname) {
    sessionStorage.setItem('maxi.auth.return', returnTo)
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

  function logo(asset, className = '') {
    return asset.image ? `<img class="${className}" src="${escapeHtml(asset.image)}" alt="">` : `<span class="asset-mark ${className}">${escapeHtml(asset.symbol.slice(0, 2))}</span>`
  }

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
    $('#market-tape').innerHTML = assets.length ? assets.map((asset) => `<a href="${assetHref(asset)}"><b>${asset.symbol}</b> ${money(asset.priceUsd)} <i class="${direction(asset.change24h)}">${percent(asset.change24h)}</i></a>`).join('') + `<span>${relative(state.overview?.updatedAt || state.assetsUpdatedAt)}</span>` : '<span>Market data temporarily unavailable · The Floor is still open.</span>'
  }

  function renderOverview() {
    const overview = state.overview || {}
    const global = overview.global || {}
    const btc = state.assets.find((asset) => asset.symbol === 'BTC')
    const directionCopy = finite(global.marketCapChange24h) ? (Number(global.marketCapChange24h) >= 0 ? 'The broad market is higher over 24 hours.' : 'The broad market is lower over 24 hours.') : btc ? `Bitcoin is ${Number(btc.change24h) >= 0 ? 'higher' : 'lower'} over 24 hours.` : 'Live market direction is unavailable.'
    $('#overview-panel').innerHTML = `<div class="overview-grid"><div class="overview-lead"><small>MARKET OVERVIEW</small><h2>${escapeHtml(directionCopy)}</h2><p>${relative(overview.updatedAt || state.assetsUpdatedAt)} · Data: ${escapeHtml(overview.source || state.assetsSource || 'market provider')}</p></div><div class="overview-stat"><span>Total market</span><b>${money(global.marketCapUsd, true)}</b></div><div class="overview-stat"><span>24h volume</span><b>${money(global.volume24hUsd, true)}</b></div><div class="overview-stat"><span>BTC dominance</span><b>${finite(global.btcDominance) ? `${Number(global.btcDominance).toFixed(1)}%` : '—'}</b></div></div>`
    $('#freshness').textContent = `${relative(state.assetsUpdatedAt)} · ${state.assetsSource || 'Live provider'}${state.assetsStale ? ' · stale snapshot' : ''}`
  }

  function filteredAssets() {
    let assets = [...state.assets]
    const query = state.query.trim().toLowerCase()
    if (query) assets = assets.filter((asset) => asset.name.toLowerCase().includes(query) || asset.symbol.toLowerCase().includes(query))
    if (state.watchOnly) assets = assets.filter((asset) => state.watchlist.has(asset.symbol))
    const key = state.sort
    assets.sort((a, b) => key === 'rank' ? (Number(a.rank || 9999) - Number(b.rank || 9999)) : key === 'volume' ? Number(b.volume24hUsd || -Infinity) - Number(a.volume24hUsd || -Infinity) : Number(b[key] || -Infinity) - Number(a[key] || -Infinity))
    return assets
  }

  function renderAssets() {
    const assets = filteredAssets()
    const trendBySymbol = new Map(state.trends.map((trend) => [trend.symbol, trend]))
    $('#asset-empty').hidden = assets.length > 0
    $('#asset-list').innerHTML = assets.map((asset) => {
      const trend = trendBySymbol.get(asset.symbol)
      const attention = trend ? `${Number(trend.watcherCount || 0)} watching` : 'Quiet'
      const key = assetKey(asset), watching = state.watchlist.has(key), isPublic = state.publicWatchlist.has(key)
      return `<tr><td class="asset-rank">${finite(asset.rank) ? asset.rank : '—'}</td><td><a class="asset-name" href="${assetHref(asset)}">${logo(asset)}<span><b>${escapeHtml(asset.name)}</b><small>${escapeHtml(asset.symbol)}</small></span></a></td><td><b>${money(asset.priceUsd)}</b></td><td class="${direction(asset.change1h)}">${percent(asset.change1h)}</td><td class="${direction(asset.change24h)}">${percent(asset.change24h)}</td><td class="${direction(asset.change7d)}">${percent(asset.change7d)}</td><td>${money(asset.marketCapUsd, true)}</td><td>${money(asset.volume24hUsd, true)}</td><td>${sparkline(asset.sparkline, `${asset.name} seven-day price shape`)}</td><td><span class="attention-pill${trend ? ' active' : ''}">${attention}</span></td><td><div class="watch-actions"><button type="button" class="watch-button ${watching ? 'active' : ''}" data-watch="${escapeHtml(key)}" aria-label="${watching ? 'Remove' : 'Add'} ${escapeHtml(asset.name)} ${watching ? 'from' : 'to'} watchlist" aria-pressed="${watching}">${watching ? '★' : '☆'}</button>${watching ? `<button type="button" class="visibility-button ${isPublic ? 'active' : ''}" data-visibility="${escapeHtml(key)}" aria-label="${isPublic ? 'Hide' : 'Show'} ${escapeHtml(asset.name)} on your public profile" title="${isPublic ? 'Visible on your profile' : 'Private · click to show on profile'}">${isPublic ? '●' : '○'}</button>` : ''}</div></td></tr>`
    }).join('')
  }

  function renderMovers() {
    const assets = [...state.assets].filter((asset) => finite(asset[state.mover])).sort((a, b) => Number(b[state.mover]) - Number(a[state.mover]))
    const rows = [...assets.slice(0, 3), ...assets.slice(-3).reverse()]
    $('#movers-list').innerHTML = rows.length ? rows.map((asset) => `<a class="mover-row" href="${assetHref(asset)}"><b>${asset.symbol}<span> · ${asset.name}</span></b><strong class="${direction(asset[state.mover])}">${percent(asset[state.mover])}</strong></a>`).join('') : '<p class="empty-copy">Mover data is temporarily unavailable.</p>'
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
    if (!token()) return signIn(location.pathname)
    const asset = [...state.assets, ...state.dexAssets].find((item) => assetKey(item) === key) || state.watchItems.get(key) || { assetKey: key, symbol: key, name: key }
    const watching = !state.watchlist.has(key)
    try {
      await api('/market/watchlist', { method: 'POST', body: JSON.stringify({ assetKey: key, symbol: asset.symbol, name: asset.name, chainId: asset.chainId, tokenAddress: asset.tokenAddress, image: asset.image, watching, isPublic: false }) })
      watching ? state.watchlist.add(key) : state.watchlist.delete(key)
      if (watching) state.watchItems.set(key, asset); else { state.watchItems.delete(key); state.publicWatchlist.delete(key) }
      renderAssets()
      const large = document.querySelector('[data-watch-large]')
      if (large) { large.classList.toggle('active', watching); large.textContent = watching ? '★ WATCHING' : '☆ ADD TO WATCHLIST' }
      renderDexResults()
      toast(watching ? `$${asset.symbol} added privately. Use the circle to show it on your profile.` : `$${asset.symbol} removed from your watchlist.`)
    } catch (error) { toast(error.message) }
  }

  async function toggleVisibility(key) {
    const isPublic = !state.publicWatchlist.has(key)
    try {
      await api('/market/watchlist/visibility', { method: 'POST', body: JSON.stringify({ assetKey: key, isPublic }) })
      isPublic ? state.publicWatchlist.add(key) : state.publicWatchlist.delete(key)
      renderAssets(); renderDexResults()
      toast(isPublic ? 'Now visible on your public profile.' : 'Watchlist item is private again.')
    } catch (error) { toast(error.message) }
  }

  async function loadWatchlist() {
    if (!token()) return
    try {
      const data = await api('/market/watchlist')
      state.watchlist = new Set(data.symbols || [])
      state.publicWatchlist = new Set(data.publicSymbols || [])
      state.watchItems = new Map((data.items || []).map((item) => [item.assetKey, item]))
    } catch {}
  }

  function renderDexResults() {
    const node = $('#dex-results')
    if (!node) return
    if (!state.query.trim() || !state.dexAssets.length) { node.hidden = true; node.innerHTML = ''; return }
    node.hidden = false
    node.innerHTML = `<header><b>MEMECOINS & DEX ASSETS</b><span>Via DEX Screener · minimum $5K liquidity</span></header>${state.dexAssets.map((asset) => {
      const key = assetKey(asset), watching = state.watchlist.has(key), isPublic = state.publicWatchlist.has(key)
      return `<article>${logo(asset)}<div><b>${escapeHtml(asset.name)} <small>$${escapeHtml(asset.symbol)}</small></b><span>${escapeHtml(asset.chainId)} · ${money(asset.priceUsd)} · ${money(asset.liquidityUsd, true)} liquidity</span></div><i class="${direction(asset.change24h)}">${percent(asset.change24h)}</i><button type="button" class="watch-button ${watching ? 'active' : ''}" data-watch="${escapeHtml(key)}" aria-label="${watching ? 'Remove from' : 'Add to'} watchlist">${watching ? '★' : '☆'}</button>${watching ? `<button type="button" class="visibility-button ${isPublic ? 'active' : ''}" data-visibility="${escapeHtml(key)}" title="${isPublic ? 'Visible on your profile' : 'Private · click to show on profile'}">${isPublic ? '●' : '○'}</button>` : ''}</article>`
    }).join('')}<p>DEX assets are unverified. Confirm the contract address before relying on a listing.</p>`
  }

  let searchTimer = 0
  function searchDex(query) {
    clearTimeout(searchTimer)
    if (query.trim().length < 2) { state.dexAssets = []; renderDexResults(); return }
    searchTimer = setTimeout(async () => {
      try {
        const data = await api(`/market/search?q=${encodeURIComponent(query.trim())}`)
        if (state.query.trim() === query.trim()) { state.dexAssets = data.assets || []; renderDexResults() }
      } catch (error) {
        if (state.query.trim() === query.trim()) { state.dexAssets = []; renderDexResults(); toast(error.message) }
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
    node.innerHTML = `<header class="asset-detail-header"><div><a href="/markets/">← ALL MARKETS</a><div class="asset-title">${logo(asset)}<div><span class="asset-eyebrow">MAXI FRIENDS ASSET PAGE</span><h1>${escapeHtml(asset.name)}</h1><p>$${escapeHtml(asset.symbol)} · Rank ${finite(asset.rank) ? `#${asset.rank}` : 'unavailable'}</p></div></div></div><div class="asset-price"><b>${money(asset.priceUsd)}</b><span class="${direction(asset.change24h)}">${percent(asset.change24h)} today</span></div></header><div class="asset-detail-grid"><div><section class="asset-panel premium-chart-panel"><div class="chart-heading"><div><span class="asset-eyebrow">MARKET HISTORY</span><h2>${escapeHtml(asset.name)} price</h2></div><div class="chart-ranges" role="group" aria-label="Chart timeframe">${['1d','7d','30d','1y'].map((range) => `<button type="button" data-chart-range="${range}" class="${range === state.activeRange ? 'active' : ''}">${range.toUpperCase()}</button>`).join('')}</div></div><div id="history-chart" class="history-chart" aria-live="polite"><div class="chart-loading">Loading ${state.activeRange.toUpperCase()} market history…</div></div></section><section class="asset-panel conversation"><span class="asset-eyebrow">MARKET CONVERSATION</span><h2>Maxis talking about $${escapeHtml(asset.symbol)}</h2>${posts.length ? posts.map((post) => `<article>${post.avatarUrl ? `<a href="${post.employeeId ? `/people/${Number(post.employeeId)}` : '/search'}"><img src="${escapeHtml(post.avatarUrl)}" alt="${escapeHtml(post.author)} profile"></a>` : '<span class="asset-mark">MF</span>'}<div><a href="${post.employeeId ? `/people/${Number(post.employeeId)}` : '/search'}"><b>${escapeHtml(post.author)}</b></a><time>${formatDate(post.createdAt)}</time><p>${linkTags(post.body)}</p></div></article>`).join('') : `<p class="empty-copy">No Maxis are talking about this asset yet. Start the conversation on the Floor with $${escapeHtml(asset.symbol)}.</p>`}</section></div><aside class="detail-side"><section class="asset-panel"><button type="button" class="watch-large ${state.watchlist.has(asset.symbol) ? 'active' : ''}" data-watch-large data-watch="${asset.symbol}">${state.watchlist.has(asset.symbol) ? '★ WATCHING' : '☆ ADD TO WATCHLIST'}</button><p class="empty-copy">Private by default. Maxi Friends never publishes your watchlist automatically.</p></section><section class="asset-panel"><span class="asset-eyebrow">MAXI WATCH</span><h2>${Number(community?.watchCount || 0)} Maxis watching</h2><p class="empty-copy">Community interest is not a prediction or trading recommendation.</p></section><section class="asset-panel"><span class="asset-eyebrow">LIVE MARKET CREATORS</span><h2>${live.length ? `${live.length} live now` : 'No one is live.'}</h2>${live.length ? live.map((channel) => `<a class="mover-row" href="/live/"><b>${escapeHtml(channel.displayName)}<span> · ${escapeHtml(channel.title || channel.category)}</span></b><strong class="down">LIVE</strong></a>`).join('') : '<p class="empty-copy">No one is live on this market right now.</p>'}</section><section class="asset-panel"><span class="asset-eyebrow">DATA SOURCE</span><p class="empty-copy">${escapeHtml(state.assetsSource || 'Market provider')} · ${relative(state.assetsUpdatedAt)}. Values may be delayed.</p></section></aside></div>`
  }

  function renderHistory(data) {
    const node = $('#history-chart')
    if (!node || !data?.points?.length) return
    const prices = data.points.map((point) => point.price).filter(finite).map(Number)
    const points = chartPoints(prices, 760, 250)
    const stats = data.stats || {}
    const fill = `0,250 ${points} 760,250`
    node.innerHTML = `<div class="chart-summary"><strong class="${direction(stats.changePercent)}">${percent(stats.changePercent)}</strong><span>${escapeHtml(data.range.toUpperCase())} change</span><small>${relative(data.updatedAt)} · ${escapeHtml(data.source)}</small></div><svg class="asset-chart premium-chart" viewBox="0 0 760 260" role="img" aria-label="${escapeHtml(data.asset.name)} ${escapeHtml(data.range)} price history"><defs><linearGradient id="market-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1539d1" stop-opacity=".22"/><stop offset="1" stop-color="#1539d1" stop-opacity="0"/></linearGradient></defs><polygon points="${fill}" fill="url(#market-fill)"></polygon><polyline points="${points}"></polyline></svg><div class="history-stats"><div><span>OPEN</span><b>${money(stats.openUsd)}</b></div><div><span>HIGH</span><b>${money(stats.highUsd)}</b></div><div><span>LOW</span><b>${money(stats.lowUsd)}</b></div><div><span>CURRENT</span><b>${money(stats.currentUsd)}</b></div></div>`
  }

  async function loadHistory(asset, range = state.activeRange) {
    state.activeRange = range
    document.querySelectorAll('[data-chart-range]').forEach((button) => button.classList.toggle('active', button.dataset.chartRange === range))
    const key = `${asset.id}:${range}`
    const node = $('#history-chart')
    if (state.history.has(key)) return renderHistory(state.history.get(key))
    if (node) node.innerHTML = `<div class="chart-loading">Loading ${range.toUpperCase()} market history…</div>`
    try {
      const data = await api(`/market/history?asset=${encodeURIComponent(asset.id)}&range=${encodeURIComponent(range)}`)
      state.history.set(key, data)
      if (state.activeAsset?.id === asset.id && state.activeRange === range) renderHistory(data)
    } catch (error) {
      if (node) node.innerHTML = `<div class="chart-unavailable"><b>Chart temporarily unavailable.</b><span>${escapeHtml(error.message)}</span></div>`
    }
  }

  function chartPoints(values, width, height) {
    const clean = values.filter(finite).map(Number)
    const min = Math.min(...clean), max = Math.max(...clean), range = max - min || 1
    return clean.map((value, index) => `${(index / Math.max(1,clean.length - 1)) * width},${height - ((value - min) / range) * (height - 12)}`).join(' ')
  }
  function formatDate(value) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined,{month:'short',day:'numeric'}) }
  function linkTags(value) { return escapeHtml(value).replace(/\$(BTC|ETH|SOL|USDT|USDC|XRP|BNB|DOGE|ADA|AVAX|LINK|DOT)\b/gi, (match, symbol) => `<a href="/markets/?asset=${encodeURIComponent(assetId(symbol))}">$${symbol.toUpperCase()}</a>`) }
  function assetId(symbol) { return state.assets.find((asset) => asset.symbol === String(symbol).toUpperCase())?.id || String(symbol).toLowerCase() }

  async function openDetail() {
    const wanted = slug()
    if (!wanted) return
    const asset = state.assets.find((item) => item.id === wanted || item.symbol.toLowerCase() === wanted)
    if (!asset) {
      $('#markets-home').hidden = true
      const node = $('#asset-detail'); node.hidden = false; node.innerHTML = '<section class="asset-panel"><h1>Asset not found.</h1><p class="empty-copy">Maxi Friends only lists a carefully selected market universe right now.</p><a href="/markets/">← View supported markets</a></section>'
      return
    }
    renderAssetDetail(asset)
    loadHistory(asset)
    try { renderAssetDetail(asset, await api(`/market/community?asset=${encodeURIComponent(asset.symbol)}`)); loadHistory(asset) } catch { renderAssetDetail(asset, { posts: [], live: [], watchCount: 0 }); loadHistory(asset) }
  }

  function bind() {
    $('#market-search')?.addEventListener('input', (event) => { state.query = event.target.value; renderAssets(); searchDex(state.query) })
    $('#asset-sort')?.addEventListener('change', (event) => { state.sort = event.target.value; renderAssets() })
    $('#watchlist-filter')?.addEventListener('click', (event) => { if (!token()) return signIn('/markets/'); state.watchOnly = !state.watchOnly; event.currentTarget.setAttribute('aria-pressed', String(state.watchOnly)); renderAssets() })
    document.addEventListener('click', (event) => { const visibility = event.target.closest('[data-visibility]'); if (visibility) { event.preventDefault(); toggleVisibility(visibility.dataset.visibility); return } const watch = event.target.closest('[data-watch]'); if (watch) { event.preventDefault(); toggleWatch(watch.dataset.watch) } const mover = event.target.closest('[data-mover]'); if (mover) { document.querySelectorAll('[data-mover]').forEach((button) => button.classList.toggle('active', button === mover)); state.mover = mover.dataset.mover; renderMovers() } const range = event.target.closest('[data-chart-range]'); if (range && state.activeAsset) loadHistory(state.activeAsset, range.dataset.chartRange) })
    $('#account-action').addEventListener('click', () => token() ? location.assign('/profile') : signIn(location.pathname))
  }

  async function start() {
    bind()
    const initialSearch = new URLSearchParams(location.search).get('search') || ''
    if (initialSearch) { state.query = initialSearch; $('#market-search').value = initialSearch; searchDex(initialSearch) }
    if (token()) $('#account-action').textContent = 'MY PROFILE'
    const results = await Promise.allSettled([api('/market/assets'), api('/market/overview'), api('/market/trends'), loadWatchlist()])
    const assetsResult = results[0].status === 'fulfilled' ? results[0].value : null
    state.overview = results[1].status === 'fulfilled' ? results[1].value : null
    state.trends = results[2].status === 'fulfilled' ? (results[2].value.trends || []) : []
    if (assetsResult) {
      state.assets = assetsResult.assets || []
      state.assetsUpdatedAt = assetsResult.updatedAt
      state.assetsSource = assetsResult.source
      state.assetsStale = assetsResult.stale
    }
    renderTape(); renderOverview(); renderAssets(); renderMovers(); renderTrends(); await openDetail()
    if (!state.assets.length) $('#asset-list').innerHTML = '<tr><td colspan="11"><div class="empty-state">Market data is temporarily unavailable. The Floor is still open.</div></td></tr>'
  }
  start().catch((error) => { toast(error.message); renderTape() })
})()
