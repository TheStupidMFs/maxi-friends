(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const FALLBACK = '/assets/maxi-mart-social-icon.png';
  const params = new URLSearchParams(location.search);
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);

  async function load() {
    const shell = document.querySelector('.live-layout');
    if (!shell) return;
    try {
      const response = await fetch(`${API}/stream/channels?ts=${Date.now()}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Live directory unavailable.');
      const all = Array.isArray(data.channels) ? data.channels : [];
      const live = all.filter(channel => channel.isLive === true);
      const requested = params.get('channel');
      const selected = live.find(item => item.uid === requested) || live[0] || null;
      render(shell, selected, live);
    } catch (error) {
      console.error('Maxi Friends live directory failed', error);
      renderError(shell);
    }
  }

  function playerUrl(channel) {
    return `https://customer-${encodeURIComponent(channel.customerCode || '')}.cloudflarestream.com/${encodeURIComponent(channel.uid)}/iframe?autoplay=true&muted=true&preload=true`;
  }

  function render(shell, channel, live) {
    const main = shell.querySelector('.live-main');
    const rail = shell.querySelector('.live-rail');
    document.querySelector('.live-directory')?.remove();

    if (!channel) {
      main.innerHTML = `<div class="live-empty-page"><div class="live-empty-logo">MF</div><span>OFF AIR</span><h2>The stage is quiet.</h2><p>No creators are broadcasting right now. Streams appear here automatically when OBS connects.</p><a href="/creator-studio/">Open Creator Studio →</a></div>`;
      rail.innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>0 on air</b></div><div class="coming-card"><b>READY WHEN THEY ARE</b><p>Follow creators and check back when the next show begins.</p></div><a class="rail-cta" href="/creator-studio/">Creator Studio</a>`;
      return;
    }

    const avatar = escapeHtml(channel.avatarUrl || FALLBACK);
    const name = escapeHtml(channel.displayName || 'Maxi Friends Creator');
    const title = escapeHtml(channel.title || `${channel.displayName || 'A creator'} is live`);
    const category = escapeHtml(channel.category || 'Live');
    main.innerHTML = `<div class="player-wrap"><iframe id="cloudflare-player" src="${playerUrl(channel)}" title="${name} live on Maxi Friends" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><div class="live-player-badge">LIVE</div></div><div class="stream-info"><img src="${avatar}" alt=""><div><small>MAXI VERIFIED · ${category.toUpperCase()}</small><h2 id="stream-title">${title}</h2><p><b>${name}</b> · Live on Maxi Friends</p></div><a href="/search?q=${encodeURIComponent(channel.displayName || '')}">View profile</a></div><div class="live-tabs"><button class="active" type="button">About</button><button type="button">Chat soon</button></div><div class="live-panel active"><h3>${name}</h3><p>${escapeHtml(channel.notificationMessage || 'Live now on Maxi Friends. Watch the show and connect with the creator through their public profile.')}</p></div>`;

    rail.innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>${live.length} on air</b></div>${live.map(item => channelCard(item, item.uid === channel.uid)).join('')}<a class="rail-cta" href="/creator-studio/">Creator Studio</a>`;

    const directory = document.createElement('section');
    directory.className = 'live-directory';
    directory.innerHTML = `<header><div><span>ON AIR NOW</span><h2>Live channels</h2></div><b>${live.length} LIVE</b></header><div class="live-directory-grid">${live.map(item => directoryCard(item)).join('')}</div>`;
    shell.insertAdjacentElement('afterend', directory);
  }

  function channelCard(item, selected) {
    return `<a class="channel-card${selected ? ' selected' : ''}" href="?channel=${encodeURIComponent(item.uid)}"><img src="${escapeHtml(item.avatarUrl || FALLBACK)}" alt=""><span><b>${escapeHtml(item.displayName || 'Creator')}</b><small>${escapeHtml(item.category || 'Live')}</small></span><i>LIVE</i></a>`;
  }

  function directoryCard(item) {
    return `<a class="directory-card" href="?channel=${encodeURIComponent(item.uid)}"><div class="directory-thumb"><iframe src="${playerUrl(item)}" title="${escapeHtml(item.displayName)} preview" tabindex="-1" loading="lazy" allow="autoplay; encrypted-media"></iframe><span>LIVE</span></div><div><img src="${escapeHtml(item.avatarUrl || FALLBACK)}" alt=""><span><b>${escapeHtml(item.title || `${item.displayName} is live`)}</b><small>${escapeHtml(item.displayName)} · ${escapeHtml(item.category || 'Live')}</small></span></div></a>`;
  }

  function renderError(shell) {
    shell.querySelector('.live-main').innerHTML = `<div class="live-empty-page"><div class="live-empty-logo">!</div><span>RECONNECTING</span><h2>The directory missed a beat.</h2><p>We could not refresh the live channels. The page will try again automatically.</p></div>`;
    shell.querySelector('.live-rail').innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>Refreshing…</b></div>`;
  }

  load();
  setInterval(load, 15000);
})();
