(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const FALLBACK_AVATAR = '/assets/maxi-mart-social-icon.png';
  let channels = [];
  let selected = 0;
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function emptyMarkup() {
    return `<section class="maxi-live-stage maxi-live-stage--empty" id="maxi-live" aria-label="Maxi Friends Live status">
      <div class="maxi-live-empty"><span class="maxi-live-empty-dot"></span><b>No one is live right now.</b><span>Streams appear automatically when OBS connects.</span><a href="/live/">Live</a><a href="/creator-studio/">Go live →</a></div>
    </section>`;
  }

  function liveMarkup() {
    const channel = channels[selected];
    return `<section class="maxi-live-stage" id="maxi-live" aria-labelledby="maxi-live-title">
      <header class="maxi-live-head"><div><p class="maxi-live-kicker"><i></i>LIVE ON MAXI FRIENDS</p><h2 id="maxi-live-title">Live now</h2></div><span>${channels.length} creator${channels.length === 1 ? '' : 's'} on air</span></header>
      <article class="maxi-live-player"><iframe title="${escapeHtml(channel.displayName)} live" src="https://customer-${escapeHtml(channel.customerCode || '')}.cloudflarestream.com/${escapeHtml(channel.uid)}/iframe?autoplay=true&muted=true" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><div class="maxi-live-topline"><b>LIVE</b></div></article>
      <div class="maxi-live-meta"><img src="${escapeHtml(channel.avatarUrl || FALLBACK_AVATAR)}" alt=""><div><small>MAXI VERIFIED · ${escapeHtml(channel.category || 'LIVE')}</small><h3>${escapeHtml(channel.title || `${channel.displayName} is live`)}</h3><p>Live with <strong>${escapeHtml(channel.displayName)}</strong></p></div><div class="maxi-live-actions"><a href="/live/?channel=${encodeURIComponent(channel.uid)}">Watch live</a><a href="/search?q=${encodeURIComponent(channel.displayName)}">Profile</a></div></div>
      <div class="maxi-live-channels" aria-label="Live channels">${channels.map((item, i) => `<button type="button" data-live-index="${i}" aria-selected="${i === selected}"><img src="${escapeHtml(item.avatarUrl || FALLBACK_AVATAR)}" alt=""><span><strong>${escapeHtml(item.displayName)}</strong><small>${escapeHtml(item.category || 'Live')}</small></span><b>LIVE</b></button>`).join('')}</div>
    </section>`;
  }

  function findTabs() {
    const button = [...document.querySelectorAll('button')].find(el => el.textContent.trim().toUpperCase() === 'FOR YOU');
    if (!button) return null;
    const row = button.parentElement;
    return row?.textContent.toUpperCase().includes('FOLLOWING') ? row : null;
  }

  function ensureNav() {
    if (document.querySelector('.maxi-play-nav')) return;
    const floor = [...document.querySelectorAll('a,button,span,div')].find(el => !el.children.length && el.textContent.trim() === 'Floor');
    const item = floor && floor.closest('a,button');
    if (!item || !item.parentElement) return;
    let live = document.querySelector('.maxi-live-nav');
    if (!live) { live = document.createElement('a'); live.href = '/live/'; live.className = 'maxi-live-nav'; live.innerHTML = '<span>●</span><strong>Live</strong>'; item.insertAdjacentElement('afterend', live); }
    const play = document.createElement('a'); play.href = '/play/reach-the-maxi/'; play.className = 'maxi-live-nav maxi-play-nav'; play.innerHTML = '<span>▲</span><strong>Play</strong>';
    live.insertAdjacentElement('afterend', play);
  }

  function place(el) {
    const tabs = findTabs();
    el.classList.toggle('maxi-live-stage--feed', Boolean(tabs));
    if (tabs?.parentElement && el.classList.contains('maxi-live-stage--empty')) tabs.insertAdjacentElement('afterend', el);
    else if (tabs?.parentElement) tabs.parentElement.insertBefore(el, tabs);
    else document.querySelector('#root')?.append(el);
  }

  function render() {
    const current = document.querySelector('.maxi-live-stage');
    const next = document.createRange().createContextualFragment(channels.length ? liveMarkup() : emptyMarkup()).firstElementChild;
    if (current) current.replaceWith(next); else place(next);
    next.querySelectorAll('[data-live-index]').forEach(button => button.addEventListener('click', () => { selected = Number(button.dataset.liveIndex); render(); }));
  }

  async function refresh() {
    try {
      const response = await fetch(`${API}/stream/channels`, { cache: 'no-store' });
      const data = await response.json();
      channels = Array.isArray(data.channels) ? data.channels.filter(channel => channel.isLive) : [];
      selected = Math.min(selected, Math.max(0, channels.length - 1));
    } catch { channels = []; }
    render();
  }

  function mount() {
    if ((location.pathname.replace(/\/$/, '') || '/') !== '/') return;
    const root = document.querySelector('#root');
    if (!root?.children.length) return;
    ensureNav();
    if (!document.querySelector('.maxi-live-stage')) refresh();
  }
  new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
  mount();
  setInterval(refresh, 30000);
})();
