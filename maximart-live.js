(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const FALLBACK_AVATAR = '/assets/maxi-mart-social-icon.png';
  let channels = [];
  const mobile = matchMedia('(max-width: 700px)');
  let loading = false;
  let unavailable = false;
  let lastConfirmed = 0;
  let refreshTimer = 0;
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function emptyMarkup() {
    return `<section class="maxi-live-stage maxi-live-stage--empty" id="maxi-live" aria-label="Maxi Friends Live status">
      <div class="maxi-live-empty"><span class="maxi-live-empty-dot"></span><b>${unavailable ? 'Checking streams…' : 'No one is live right now.'}</b><a href="/live/">Browse Live</a><a href="/creator-studio/">Go live →</a></div>
    </section>`;
  }

  function liveMarkup() {
    const channel = channels[0];
    const watchUrl = `/live/?channel=${encodeURIComponent(channel.uid)}`;
    const profileUrl = channel.employeeId ? `/people/${Number(channel.employeeId)}` : '/search';
    return `<section class="maxi-live-stage" id="maxi-live" aria-labelledby="maxi-live-title">
      <header class="maxi-live-head"><div><p class="maxi-live-kicker"><i></i>FEATURED LIVE</p><h2 id="maxi-live-title">On air now</h2></div><a href="/live/">${channels.length > 1 ? `See all ${channels.length} live →` : 'Browse Live →'}</a></header>
      ${mobile.matches ? '' : `<article class="maxi-live-player"><iframe title="${escapeHtml(channel.displayName)} live" src="https://customer-${escapeHtml(channel.customerCode || '')}.cloudflarestream.com/${encodeURIComponent(channel.uid)}/iframe?autoplay=true&muted=true&preload=metadata" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe><div class="maxi-live-topline"><b>LIVE</b></div></article>`}
      <a class="maxi-live-mobile-preview" href="${watchUrl}" aria-label="Watch ${escapeHtml(channel.displayName)} live"><img src="${escapeHtml(channel.avatarUrl || FALLBACK_AVATAR)}" alt=""><div><span>LIVE NOW · ${escapeHtml(channel.category || 'LIVE')}</span><strong>${escapeHtml(channel.title || `${channel.displayName} is live`)}</strong><small>Tap to watch on Maxi Friends</small></div><b>WATCH →</b></a>
      <div class="maxi-live-meta"><a href="${profileUrl}" aria-label="${escapeHtml(channel.displayName)} profile"><img src="${escapeHtml(channel.avatarUrl || FALLBACK_AVATAR)}" alt="${escapeHtml(channel.displayName)} profile"></a><div><small>MAXI VERIFIED · ${escapeHtml(channel.category || 'LIVE')}</small><h3>${escapeHtml(channel.title || `${channel.displayName} is live`)}</h3><p>Live with <a href="${profileUrl}"><strong>${escapeHtml(channel.displayName)}</strong></a></p></div><div class="maxi-live-actions"><a href="${watchUrl}">Watch live</a><a href="/live/">Live directory</a></div></div>
    </section>`;
  }

  function findTabs() {
    const button = [...document.querySelectorAll('button')].find(el => el.textContent.trim().toUpperCase() === 'FOR YOU');
    if (!button) return null;
    const row = button.parentElement;
    return row?.textContent.toUpperCase().includes('FOLLOWING') ? row : null;
  }

  function ensureNav() {
    if (document.querySelector('.maxi-live-nav')) return;
    const floor = [...document.querySelectorAll('a,button,span,div')].find(el => !el.children.length && el.textContent.trim() === 'Floor');
    const item = floor && floor.closest('a,button');
    if (!item || !item.parentElement) return;
    let live = document.querySelector('.maxi-live-nav');
    if (!live) { live = document.createElement('a'); live.href = '/live/'; live.className = 'maxi-live-nav'; live.innerHTML = '<span>●</span><strong>Live</strong>'; item.insertAdjacentElement('afterend', live); }
  }

  function place(el) {
    const tabs = findTabs();
    if (!tabs?.parentElement) return false;
    el.classList.toggle('maxi-live-stage--feed', Boolean(tabs));
    if (el.classList.contains('maxi-live-stage--empty')) tabs.insertAdjacentElement('afterend', el);
    else tabs.parentElement.insertBefore(el, tabs);
    return true;
  }

  function render() {
    if (location.pathname !== '/' || !findTabs()) return;
    const current = document.querySelector('.maxi-live-stage');
    const key = JSON.stringify([channels[0]?.uid, channels[0]?.title, channels[0]?.category, channels[0]?.displayName, mobile.matches, unavailable]);
    if (current?.dataset.key === key) {
      const more = current.querySelector('.maxi-live-head a');
      if (more) more.textContent = channels.length > 1 ? `${channels.length > 1 ? `See all ${channels.length} live →` : 'Browse Live →'}` : 'Browse Live →';
      return;
    }
    const next = document.createRange().createContextualFragment(channels.length ? liveMarkup() : emptyMarkup()).firstElementChild;
    next.dataset.key = key;
    current?.remove();
    place(next);
  }

  async function refresh() {
    if (loading || document.hidden || location.pathname !== '/' || !findTabs()) return;
    loading = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 11000);
    try {
      const response = await fetch(`${API}/stream/channels`, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('Live status unavailable');
      const data = await response.json();
      if (!data.success || !Array.isArray(data.channels)) throw new Error('Invalid channel list');
      const live = data.channels.filter(channel => channel.isLive === true);
      if (!live.length && data.channels.some(channel => channel.inputState === 'checking')) throw new Error('Checking signal');
      channels = live;
      lastConfirmed = Date.now();
      unavailable = false;
    } catch {
      if (Date.now() - lastConfirmed > 30000) channels = [];
      unavailable = !channels.length;
    } finally {
      clearTimeout(timeout);
      loading = false;
    }
    render();
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, channels.length ? 8000 : 12000);
  }

  function mount() {
    const root = document.querySelector('#root');
    if (!root?.children.length) return;
    ensureNav();
    if (location.pathname === '/' && !document.querySelector('.maxi-live-stage')) refresh();
  }
  mobile.addEventListener('change', render);
  document.addEventListener('visibilitychange', refresh);
  new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
