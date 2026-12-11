(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const FALLBACK = '/assets/maxi-mart-social-icon.png';
  const params = new URLSearchParams(location.search);

  document.querySelectorAll('[data-live-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-live-tab]').forEach(item => item.classList.toggle('active', item === button));
    document.querySelectorAll('[data-live-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.livePanel === button.dataset.liveTab));
  }));

  async function load() {
    const shell = document.querySelector('.live-layout');
    if (!shell) return;
    try {
      const response = await fetch(`${API}/stream/channels`, { cache: 'no-store' });
      const data = await response.json();
      const all = Array.isArray(data.channels) ? data.channels : [];
      const live = all.filter(channel => channel.isLive);
      const requested = params.get('channel');
      const channel = live.find(item => item.uid === requested) || live[0];
      render(shell, channel, live);
    } catch { render(shell, null, []); }
  }

  function render(shell, channel, live) {
    const main = shell.querySelector('.live-main');
    const rail = shell.querySelector('.live-rail');
    if (!channel) {
      main.innerHTML = `<div class="live-empty-page"><div class="live-empty-logo">MF</div><span>OFF AIR</span><h2>The stage is quiet.</h2><p>No creators are broadcasting right now. Streams appear here automatically when OBS connects.</p><a href="/creator-studio/">Open Creator Studio →</a></div>`;
      rail.innerHTML = `<div class="rail-head"><span>CHANNELS</span><b>0 live</b></div><div class="coming-card"><b>READY WHEN THEY ARE</b><p>Approved creators can connect through Creator Studio. No fake streams, no placeholder viewer counts.</p></div><a class="rail-cta" href="/creator-studio/">Start streaming</a>`;
      return;
    }
    const avatar = channel.avatarUrl || FALLBACK;
    main.querySelector('#cloudflare-player').src = `https://customer-${channel.customerCode}.cloudflarestream.com/${channel.uid}/iframe?autoplay=true&muted=true`;
    main.querySelector('#cloudflare-player').title = `${channel.displayName} live on Maxi Friends`;
    main.querySelector('#offline-card')?.remove();
    main.querySelector('.stream-info img').src = avatar;
    main.querySelector('.stream-info small').textContent = `MAXI VERIFIED · ${(channel.category || 'LIVE').toUpperCase()}`;
    main.querySelector('#stream-title').textContent = channel.title || `${channel.displayName} is live`;
    main.querySelector('.stream-info p').innerHTML = `<b>${channel.displayName}</b> · Live on Maxi Friends`;
    main.querySelector('.stream-info a').href = `/search?q=${encodeURIComponent(channel.displayName)}`;
    rail.innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>${live.length} on air</b></div>${live.map(item => `<a class="channel-card${item.uid === channel.uid ? ' selected' : ''}" href="?channel=${encodeURIComponent(item.uid)}"><img src="${item.avatarUrl || FALLBACK}" alt=""><span><b>${item.displayName}</b><small>${item.category || 'Live'}</small></span><i>LIVE</i></a>`).join('')}<a class="rail-cta" href="/creator-studio/">Open Creator Studio</a>`;
  }
  load();
  setInterval(load, 30000);
})();
