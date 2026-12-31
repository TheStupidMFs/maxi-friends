(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev'
  const STORAGE_KEY = 'maxi.market.overview.v1'
  const REFRESH_MS = 90_000
  let market = null
  let loading = true
  let error = ''
  let refreshTimer = 0

  const escapeHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

  function money(value, compact = false) {
    if (value === null || value === undefined || value === '') return '—'
    const number = Number(value)
    if (!Number.isFinite(number)) return '—'
    if (compact) {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(number)
    }
    const digits = number >= 1000 ? 0 : number >= 1 ? 2 : 4
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: digits,
    }).format(number)
  }

  function staleQuote(){
    const updated=Date.parse(market?.updatedAt)
    return !market || !!market.stale || !Number.isFinite(updated) || updated>Date.now()+60000 || Date.now()-updated>15*60000
  }
  function percent(value) {
    if(value==null||value==='')return '—'
    const number = Number(value)
    if (!Number.isFinite(number)) return '—'
    return `${number > 0 ? '+' : ''}${number.toFixed(2)}%`
  }

  function direction(value) {
    const number = Number(value)
    return !Number.isFinite(number) || number === 0 ? 'neutral' : number > 0 ? 'up' : 'down'
  }

  function relativeTime(value) {
    const date = Date.parse(value)
    if (!Number.isFinite(date)) return 'Update time unavailable'
    const seconds = Math.max(0, Math.round((Date.now() - date) / 1000))
    if (seconds < 60) return 'Updated just now'
    if (seconds < 3600) return `Updated ${Math.floor(seconds / 60)}m ago`
    return `Updated ${Math.floor(seconds / 3600)}h ago`
  }

  function readSavedMarket() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
      if (saved?.success && Array.isArray(saved.assets)) return saved
    } catch {}
    return null
  }

  function saveMarket(value) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {}
  }

  function marketItemsMarkup() {
    return (market?.assets || [])
      .map(
        (asset) => `<a class="market-quote" href="/markets/?asset=${encodeURIComponent(asset.symbol)}" aria-label="View ${escapeHtml(asset.name)}">
          <b>${escapeHtml(asset.symbol)}</b>
          <span>${money(asset.priceUsd)}</span>
          <em class="${direction(asset.change24h)}">${percent(asset.change24h)}</em>
        </a>`,
      )
      .join('')
  }

  function overviewMarkup(full = false) {
    if (loading && !market) {
      return `<div class="market-state" role="status"><i></i><span>Loading the market…</span></div>`
    }
    if (!market) {
      return `<div class="market-state market-state--error"><b>Market data is taking a breather.</b><span>The Floor is still open.</span><button type="button" data-market-retry>Try again</button></div>`
    }
    const global = market.global || {}
    const stale = staleQuote()
    return `<div class="market-overview${full ? ' market-overview--full' : ''}">
      <header>
        <div><small>MARKET PULSE</small><h2>The market right now.</h2></div>
        ${stale ? '<b class="market-stale">STALE DATA</b>' : '<span class="market-live-dot">LIVE DATA</span>'}
      </header>
      <div class="market-assets">${marketItemsMarkup()}</div>
      <dl class="market-global${full ? '' : ' market-global--rail'}">
        <div><dt>Total market</dt><dd>${money(global.marketCapUsd, true)}</dd></div>
        <div><dt>24h volume</dt><dd>${money(global.volume24hUsd, true)}</dd></div>
        <div><dt>BTC dominance</dt><dd>${global.btcDominance !== null && global.btcDominance !== undefined && global.btcDominance !== '' && Number.isFinite(Number(global.btcDominance)) ? `${Number(global.btcDominance).toFixed(1)}%` : '—'}</dd></div>
        ${market.sentiment ? `<div><dt>Sentiment</dt><dd>${escapeHtml(market.sentiment.label)} · ${Math.round(Number(market.sentiment.value))}</dd></div>` : ''}
      </dl>
      <footer>
        <span>${relativeTime(market.updatedAt)}${stale ? ' · showing the last available snapshot' : ''}</span>
        ${full
          ? `<a href="${escapeHtml(market.sourceUrl || 'https://www.coingecko.com/')}" target="_blank" rel="noopener noreferrer">Data: ${escapeHtml(market.source || 'CoinGecko')}</a>`
          : '<a class="market-rail-link" href="/markets/">View markets <span aria-hidden="true"><i class="mi mi-next" aria-hidden="true"></i></span></a>'}
      </footer>
      ${error ? `<p class="market-refresh-note">Live refresh unavailable. Showing the last saved snapshot.</p>` : ''}
    </div>`
  }

  function tapeMarkup() {
    return `<section class="maxi-market-tape" aria-label="Cryptocurrency market">
      <button class="market-tape-label" type="button" data-market-open aria-label="Open Market Pulse" data-delayed="${staleQuote()}"><i></i><span>${market&&staleQuote()?'STALE':'MARKET'}</span></button>
      <div class="market-tape-quotes">${market ? marketItemsMarkup() : '<span class="market-tape-loading">' + (loading?'Checking BTC, ETH and SOL…':'Quotes unavailable') + '</span>'}</div>
      <button class="market-tape-more" type="button" data-market-open aria-label="Open Market Pulse">MARKETS <span><i class="mi mi-external" aria-hidden="true"></i></span></button>
    </section>`
  }

  function ensureTape() {
    const topbar = document.querySelector('.topbar')
    if (!topbar || document.querySelector('.maxi-market-tape')) return
    topbar.insertAdjacentHTML('afterend', tapeMarkup())
  }

  function ensureMarketsNav() {
    document.querySelectorAll('.primary-nav a[href="/live/"],.primary-nav a[href="/live"]').forEach((liveLink) => {
      const nav = liveLink.parentElement
      if (!nav || liveLink.closest('.maxi-live-stage')) return
      let link = nav.querySelector('a[href="/markets/"],a[href="/markets"]')
      if (!link) {
        link = document.createElement('a')
        link.href = '/markets/'
        liveLink.insertAdjacentElement('afterend', link)
      }
      if (!link.classList.contains('maxi-markets-nav-link')) {
        link.classList.add('maxi-markets-nav-link')
        link.innerHTML = `<span class="maxi-nav-symbol maxi-markets-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none"><path d="M4 17.5 9 12l3.3 3.1L20 6.5"/><path d="M15.5 6.5H20V11"/></svg>
        </span><span>Markets</span>`
      }
    })
  }

  function ensureRail() {
    const rail = document.querySelector('.discovery-rail')
    if (!rail || rail.querySelector('.maxi-market-rail')) return
    const section = document.createElement('section')
    section.className = 'rail-section maxi-market-rail'
    section.innerHTML = overviewMarkup()
    rail.prepend(section)
  }

  function ensureDrawer() {
    if (document.querySelector('.maxi-market-drawer')) return
    const drawer = document.createElement('div')
    drawer.className = 'maxi-market-drawer'
    drawer.hidden = true
    drawer.innerHTML = `<button class="market-drawer-shade" type="button" data-market-close aria-label="Close Market Pulse"></button>
      <section role="dialog" aria-modal="true" aria-labelledby="market-drawer-title">
        <div class="market-drawer-head"><div><small>MAXI FRIENDS</small><h2 id="market-drawer-title">Market Pulse</h2></div><button type="button" data-market-close aria-label="Close">×</button></div>
        <div class="market-drawer-body">${overviewMarkup(true)}</div>
        <div class="mf-mini-brief"><a class="mf-action main" href="/markets/">Open Markets</a><div class="mf-interest"></div><div class="mf-news"></div></div>
        <p class="market-disclaimer">Market information may be delayed and is provided for informational purposes only. Nothing on Maxi Friends is financial advice.</p>
      </section>`
    document.body.appendChild(drawer)
  }

  function render() {
    const tape = document.querySelector('.maxi-market-tape')
    if (tape) {
      const active=document.activeElement
      const buttons=[...tape.querySelectorAll('button')]
      const oldQuotes=[...tape.querySelectorAll('a')]
      const index=buttons.indexOf(active)
      const prior=new Map(oldQuotes.map(a=>[a.href,a.querySelector('span')?.textContent]))
      tape.outerHTML=tapeMarkup()
      const next=document.querySelector('.maxi-market-tape')
      if(index>=0)next.querySelectorAll('button')[index]?.focus({preventScroll:true})
      for(const quote of next.querySelectorAll('a')){
        if(oldQuotes.includes(active)&&quote.href===active.href)quote.focus({preventScroll:true})
        const amount=quote.querySelector('span')
        const last=prior.get(quote.href)
        if(last&&last!==amount.textContent&&!staleQuote()&&!document.hidden&&quote.getBoundingClientRect().bottom>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
          amount.animate?.([{backgroundColor:'#ffaa0033'},{backgroundColor:'transparent'}],{duration:320})
      }
    }
    const rail = document.querySelector('.maxi-market-rail')
    if (rail) rail.innerHTML = overviewMarkup()
    const body = document.querySelector('.market-drawer-body')
    if (body) body.innerHTML = overviewMarkup(true)
  }

  let lastOpener
  function openDrawer(opener) {
    lastOpener=opener
    ensureDrawer()
    const drawer = document.querySelector('.maxi-market-drawer')
    drawer.hidden = false
    for(const cls of ['.mf-news','.mf-interest']){
      const original=document.querySelector('.mf-discovery '+cls)
      const dest=drawer.querySelector(cls)
      if(original)dest.innerHTML=original.innerHTML
    }
    drawer.querySelectorAll('.market-global div').forEach(el=>{if(el.querySelector('dd').textContent==='—')el.remove()})
    document.body.classList.add('market-drawer-open')
    drawer.querySelector('.market-drawer-head button')?.focus()
  }

  function closeDrawer() {
    const drawer = document.querySelector('.maxi-market-drawer')
    if (!drawer||drawer.hidden)return
    drawer.hidden=true
    const trigger=lastOpener?.isConnected?lastOpener:document.querySelector('.market-tape-more')
    trigger?.focus({preventScroll:true})
    document.body.classList.remove('market-drawer-open')
  }

  async function refresh() {
    try {
      const response = await fetch(`${API}/market/overview`, { headers: { Accept: 'application/json' } })
      const data = await response.json()
      if (!response.ok || !data?.success || !Array.isArray(data.assets) || !data.assets.length) throw new Error(data?.error || 'Market data unavailable')
      market = data
      error = ''
      saveMarket(data)
      document.dispatchEvent(new CustomEvent('maxi:snapshot',{detail:data}))
    } catch (refreshError) {
      error = refreshError?.message || 'Market data unavailable'
      market = market || readSavedMarket()
      if (market) market = { ...market, stale: true }
    } finally {
      loading = false
      render()
    }
  }

  function mount() {
    ensureMarketsNav()
    if (!document.querySelector('.app-shell,.parity-shell')) return
    ensureTape()
    ensureRail()
    ensureDrawer()
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-market-open]')) openDrawer(event.target.closest('[data-market-open]'))
    if (event.target.closest('[data-market-close]')) closeDrawer()
    if (event.target.closest('[data-market-retry]')) {
      loading = true
      error = ''
      render()
      refresh()
    }
  })
  document.addEventListener('keydown', (event) => {
    const panel=document.querySelector('.maxi-market-drawer:not([hidden]) [role=dialog]')
    if(!panel||document.querySelector('dialog[open]'))return
    if (event.key === 'Escape') closeDrawer()
    if(event.key==='Tab'){
      const stops=[...panel.querySelectorAll('button:enabled,a[href],input:enabled')].filter(el=>el.getClientRects().length)
      const first=stops[0],last=stops.at(-1)
      if(!panel.contains(document.activeElement)||document.activeElement===(event.shiftKey?first:last)){
        event.preventDefault()
        ;(event.shiftKey?last:first)?.focus()
      }
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && market && Date.now() - Date.parse(market.updatedAt) > REFRESH_MS) refresh()
  })

  market = readSavedMarket()
  const observer = new MutationObserver(mount)
  observer.observe(document.documentElement, { childList: true, subtree: true })
  document.addEventListener('DOMContentLoaded', mount)
  mount()
  refresh()
  refreshTimer = window.setInterval(() => !document.hidden && refresh(), REFRESH_MS)
  window.addEventListener('pagehide', () => window.clearInterval(refreshTimer), { once: true })
})()
