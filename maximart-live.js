import {attachPreview} from './live/timeline.js?v=inline1';

(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const FALLBACK_AVATAR = '/assets/maxi.svg';
  let channels = [];
  let loading = false;
  let unavailable = false;
  let lastConfirmed = 0;
  let refreshTimer = 0;
  let preview;
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function emptyMarkup() {
    return `<section class="maxi-live-stage maxi-live-stage--empty" id="maxi-live" aria-label="Maxi Friends Live status">
      <div class="maxi-live-empty"><span class="maxi-live-empty-dot"></span><b>${unavailable ? 'Checking streams…' : 'No one is live right now.'}</b><a href="/live/">Browse Live</a><a href="/creator-studio/">Go live</a></div>
    </section>`;
  }

  function liveMarkup(channel) {
    const watchUrl = `/live/?channel=${encodeURIComponent(channel.uid)}`;
    const profileUrl = channel.employeeId ? `/people/${Number(channel.employeeId)}` : '/search';
    const name = escapeHtml(channel.displayName || 'Creator');
    const title = escapeHtml(channel.title || 'Watch live');
    return `<section class="maxi-live-stage" id="maxi-live" aria-label="Featured live stream">
      <div class="maxi-live-player">
        <button type="button" class="maxi-live-play" aria-label="Play ${name} live">
          <span class="maxi-live-still"></span>
          <span class="maxi-live-badge">LIVE</span>
          <span class="maxi-live-start"><span class="maxi-live-disc" aria-hidden="true"></span><span class="maxi-live-label">Watch live</span></span>
        </button>
        <div class="maxi-live-slot" hidden></div>
      </div>
      <div class="maxi-live-meta">
        <a class="maxi-live-profile" href="${profileUrl}" aria-label="${name} profile" title="${name}"><img width="24" height="24" src="${escapeHtml(channel.avatarUrl || FALLBACK_AVATAR)}" alt=""></a>
        <a class="maxi-live-watch" href="${watchUrl}" title="${title}"><strong>${title}</strong><span>${name}</span></a>
        <a class="maxi-live-chat" href="${watchUrl}">Join chat <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13 13 3M4 3h9v9"/></svg></a>
        <a class="maxi-live-browse" href="/live/">${channels.length > 1 ? 'All ' + channels.length + ' live' : 'Browse Live'}</a>
      </div>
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
    const item = document.querySelector('.sidebar .primary-nav a[href="/"]');
    if (!item || !item.parentElement) return;
    let live = document.querySelector('.maxi-live-nav');
    if (!live) { live = document.createElement('a'); live.href = '/live/'; live.className = 'maxi-live-nav'; live.setAttribute('aria-label','Live streams'); live.innerHTML = '<span aria-hidden="true" class="mi mi-live"></span><strong>Live streams</strong>'; item.insertAdjacentElement('afterend', live); }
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
    // Keep the selected stream when the directory reorders during playback.
    const channel = (preview?.playing && channels.find(c => c.uid === preview.uid)) || channels[0];
    const key = JSON.stringify([channel?.uid, channel?.customerCode, channel?.title, channel?.displayName, channel?.employeeId, channel?.avatarUrl, channels.length, unavailable]);
    if (current?.dataset.key === key) return;
    const next = document.createRange().createContextualFragment(channel ? liveMarkup(channel) : emptyMarkup()).firstElementChild;
    next.dataset.key = key;
    const same = channel && current && preview?.stage === current && preview.uid === channel.uid &&
      current.dataset.customer === channel.customerCode && current.dataset.owner === String(channel.employeeId);
    if (same) {
      current.querySelector('.maxi-live-meta').replaceWith(next.querySelector('.maxi-live-meta'));
      current.dataset.key = key;
      return;
    }
    preview?.dispose();
    preview = null;
    current?.remove();
    if (place(next) && channel) {
      next.dataset.customer = channel.customerCode;
      next.dataset.owner = channel.employeeId;
      preview = attachPreview(next, channel, API);
    }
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
      const live = data.channels.filter(c => c?.isLive === true && c.enabled !== false && c.inputState !== 'disabled' &&
        (!c.status || c.status === 'ready') && (!c.audience || c.audience === 'Everyone') &&
        /^[a-f0-9]{32}$/i.test(c.uid) && /^[a-z0-9]+$/i.test(c.customerCode || ''));
      if (!live.length && data.channels.some(channel => channel.inputState === 'checking')) throw new Error('Checking signal');
      channels = live;
      document.dispatchEvent(new CustomEvent('maxi:live',{detail:live}))
      lastConfirmed = Date.now();
      unavailable = false;
    } catch {
      if (Date.now() - lastConfirmed > 30000) channels = [];
      unavailable = !channels.length;
    } finally {
      clearTimeout(timeout);
      loading = false;
    }
    const ids = channels.map(c => Number(c.employeeId)).filter(id => Number.isSafeInteger(id) && id > 0);
    document.dispatchEvent(new CustomEvent('maxi:live-hosts', { detail: ids }));
    render();
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, channels.length ? 8000 : 12000);
  }

  function mount() {
    if (preview && (!preview.stage.isConnected || location.pathname !== '/')) {
      preview.dispose();
      preview.stage.remove();
      preview = null;
    }
    const root = document.querySelector('#root');
    if (!root?.children.length) return;
    ensureNav();
    if (location.pathname === '/' && !document.querySelector('.maxi-live-stage')) refresh();
  }
  document.addEventListener('visibilitychange', refresh);
  new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
