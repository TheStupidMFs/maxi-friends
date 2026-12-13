(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const FALLBACK = '/assets/maxi-mart-social-icon.png';
  const SESSION = 'maxi.employee.session.v1';
  const params = new URLSearchParams(location.search);
  let activeUid = '';
  let chatTimer = 0;
  let lastMessageId = 0;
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
      if ((selected?.uid || '') !== activeUid || !shell.querySelector('.live-chat')) render(shell, selected, live);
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
      shell.classList.remove('has-channel');
      activeUid = '';
      clearInterval(chatTimer);
      main.innerHTML = `<div class="live-empty-page"><div class="live-empty-logo">MF</div><span>OFF AIR</span><h2>The stage is quiet.</h2><p>No creators are broadcasting right now. Streams appear here automatically when OBS connects.</p><a href="/creator-studio/">Open Creator Studio →</a></div>`;
      rail.innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>0 on air</b></div><div class="coming-card"><b>READY WHEN THEY ARE</b><p>Follow creators and check back when the next show begins.</p></div><a class="rail-cta" href="/creator-studio/">Creator Studio</a>`;
      return;
    }

    const avatar = escapeHtml(channel.avatarUrl || FALLBACK);
    const name = escapeHtml(channel.displayName || 'Maxi Friends Creator');
    const title = escapeHtml(channel.title || `${channel.displayName || 'A creator'} is live`);
    const category = escapeHtml(channel.category || 'Live');
    activeUid = channel.uid;
    shell.classList.add('has-channel');
    main.innerHTML = `<div class="watch-shell"><div class="watch-content"><div class="player-wrap"><iframe id="cloudflare-player" src="${playerUrl(channel)}" title="${name} live on Maxi Friends" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><div class="live-player-badge">LIVE</div></div><div class="stream-info"><a class="stream-avatar" href="/people/${Number(channel.employeeId)}"><img src="${avatar}" alt="${name} profile"></a><div><small>MAXI VERIFIED · ${category.toUpperCase()}</small><h2 id="stream-title">${title}</h2><p>Live with <a href="/people/${Number(channel.employeeId)}"><b>${name}</b></a></p></div><a href="/people/${Number(channel.employeeId)}">View profile</a></div><div class="live-tabs"><button class="active" type="button">About</button></div><div class="live-panel active"><h3>${name}</h3><p>${escapeHtml(channel.notificationMessage || 'Live now on Maxi Friends. Watch the show and connect with the creator through their public profile.')}</p></div></div>${chatMarkup(channel)}</div>`;

    rail.innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>${live.length} on air</b></div>${live.map(item => channelCard(item, item.uid === channel.uid)).join('')}<a class="rail-cta" href="/creator-studio/">Creator Studio</a>`;

    const directory = document.createElement('section');
    directory.className = 'live-directory';
    directory.innerHTML = `<header><div><span>ON AIR NOW</span><h2>Live channels</h2></div><b>${live.length} LIVE</b></header><div class="live-directory-grid">${live.map(item => directoryCard(item)).join('')}</div>`;
    shell.insertAdjacentElement('afterend', directory);
    startChat(channel);
  }

  function chatMarkup(channel) {
    return `<aside class="live-chat" data-channel="${escapeHtml(channel.uid)}"><header><div><i></i><span><b>LIVE CHAT</b><small>Community conversation</small></span></div><button class="chat-close" type="button" aria-label="Collapse chat">×</button></header><div class="chat-log" role="log" aria-live="polite"><div class="chat-state">Opening live chat…</div></div><div class="chat-status" role="status"></div><form class="chat-composer"><textarea maxlength="280" rows="2" placeholder="Say something…" aria-label="Chat message"></textarea><div><span class="chat-count">0/280</span><button type="submit">SEND</button></div></form></aside>`;
  }

  function authHeaders() {
    const token = localStorage.getItem(SESSION);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async function fetchChat(channel, append = false) {
    const log = document.querySelector('.chat-log');
    if (!log || activeUid !== channel.uid) return;
    const response = await fetch(`${API}/stream/chat?channel=${encodeURIComponent(channel.uid)}${append && lastMessageId ? `&afterId=${lastMessageId}` : ''}`, { headers: authHeaders(), cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.error || 'Chat is unavailable.');
    document.querySelector('.live-chat')?.classList.toggle('can-moderate', Boolean(data.viewer?.canModerate));
    const messages = Array.isArray(data.messages) ? data.messages : [];
    if (!append) log.innerHTML = '';
    messages.forEach(message => {
      if (log.querySelector(`[data-message-id="${Number(message.id)}"]`)) return;
      log.insertAdjacentHTML('beforeend', messageMarkup(message, Boolean(data.viewer?.canModerate)));
      lastMessageId = Math.max(lastMessageId, Number(message.id || 0));
    });
    if (!log.children.length) log.innerHTML = '<div class="chat-state">Chat is quiet. Say what’s up.</div>';
    if (messages.length) log.scrollTop = log.scrollHeight;
    const composer = document.querySelector('.chat-composer');
    if (composer) {
      composer.classList.toggle('guest', !data.viewer?.signedIn);
      const textarea = composer.querySelector('textarea');
      textarea.placeholder = data.viewer?.signedIn ? 'Say something…' : 'Sign in to join the chat';
      textarea.readOnly = !data.viewer?.signedIn;
    }
  }

  function messageMarkup(message, canModerate) {
    const avatar = escapeHtml(message.avatarUrl || FALLBACK);
    const badge = message.verified ? '<em title="Maxi Verified">MAXI</em>' : '';
    const time = message.createdAt ? new Date(`${message.createdAt}Z`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    return `<article class="chat-message" data-message-id="${Number(message.id)}"><a href="/people/${Number(message.employeeId)}"><img src="${avatar}" alt=""></a><div><header><a href="/people/${Number(message.employeeId)}"><b>${escapeHtml(message.displayName)}</b></a>${badge}<time>${escapeHtml(time)}</time></header><p>${escapeHtml(message.body)}</p></div>${canModerate ? `<button class="chat-delete" type="button" data-delete="${Number(message.id)}" aria-label="Delete message">×</button>` : ''}</article>`;
  }

  function startChat(channel) {
    clearInterval(chatTimer);
    lastMessageId = 0;
    const chat = document.querySelector('.live-chat');
    const form = chat?.querySelector('.chat-composer');
    const textarea = form?.querySelector('textarea');
    const status = chat?.querySelector('.chat-status');
    chat?.querySelector('.chat-close')?.addEventListener('click', () => chat.classList.toggle('collapsed'));
    textarea?.addEventListener('input', () => { chat.querySelector('.chat-count').textContent = `${textarea.value.length}/280`; });
    textarea?.addEventListener('click', () => {
      if (!localStorage.getItem(SESSION)) {
        sessionStorage.setItem('maxi.auth.return', `/live/?channel=${channel.uid}`);
        sessionStorage.setItem('maxi.guest.signin', '1');
        location.assign('/');
      }
    });
    form?.addEventListener('submit', async event => {
      event.preventDefault();
      if (!localStorage.getItem(SESSION)) return textarea.click();
      const message = textarea.value.trim();
      if (!message) return;
      form.querySelector('button').disabled = true;
      status.textContent = '';
      try {
        const response = await fetch(`${API}/stream/chat`, { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: channel.uid, message }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.error || 'Message could not be sent.');
        textarea.value = '';
        chat.querySelector('.chat-count').textContent = '0/280';
        await fetchChat(channel, true);
      } catch (error) { status.textContent = error.message; }
      finally { form.querySelector('button').disabled = false; }
    });
    chat?.addEventListener('click', async event => {
      const button = event.target.closest('[data-delete]');
      if (!button) return;
      button.disabled = true;
      try {
        const response = await fetch(`${API}/stream/chat/moderate`, { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: channel.uid, action: 'delete', messageId: Number(button.dataset.delete) }) });
        if (!response.ok) throw new Error('Message could not be removed.');
        button.closest('.chat-message')?.remove();
      } catch (error) { status.textContent = error.message; button.disabled = false; }
    });
    fetchChat(channel).catch(error => { document.querySelector('.chat-log').innerHTML = `<div class="chat-state error">${escapeHtml(error.message)}</div>`; });
    chatTimer = setInterval(() => fetchChat(channel, true).catch(() => {}), 2500);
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
