(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev'
  let mountedFor = ''
  const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[char])

  async function mount() {
    const match = location.pathname.match(/^\/people\/(\d+)\/?$/)
    if (!match || mountedFor === match[1] || document.querySelector('.public-market-watchlist')) return
    const page = document.querySelector('.profile-page')
    const anchor = page?.querySelector('.profile-identity, .profile-hero, .public-profile-hero, .profile-header') || page?.firstElementChild
    if (!page || !anchor) return
    mountedFor = match[1]
    try {
      const response = await fetch(`${API}/market/profile-watchlist?employeeId=${encodeURIComponent(match[1])}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok || !data.success) throw new Error(data.error || 'Watchlist unavailable')
      const section = document.createElement('section')
      section.className = 'public-market-watchlist'
      const items = Array.isArray(data.items) ? data.items : []
      section.innerHTML = `<header><div><small>MARKET WATCHLIST</small><h2>${escapeHtml(data.displayName)} is watching</h2></div><a href="/markets/">View markets →</a></header>${items.length ? `<div class="profile-watch-grid">${items.map((item) => `<a href="/markets/?search=${encodeURIComponent(item.symbol || item.tokenAddress || item.name)}">${item.image ? `<img src="${escapeHtml(item.image)}" alt="">` : `<i>${escapeHtml((item.symbol || 'MF').slice(0,2))}</i>`}<span><b>$${escapeHtml(item.symbol || 'TOKEN')}</b><small>${escapeHtml(item.name || item.chainId || 'Market asset')}</small></span></a>`).join('')}</div><p>Shared intentionally by this Maxi. Watchlists are not financial advice.</p>` : `<div class="profile-watch-empty">This Maxi keeps their watchlist private.</div>`}`
      anchor.insertAdjacentElement('afterend', section)
    } catch { mountedFor = '' }
  }
  new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true })
  addEventListener('popstate', () => { mountedFor = ''; mount() })
  mount()
})()
