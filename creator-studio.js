(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const SESSION = 'maxi.employee.session.v1';
  const DETAILS = 'maxi.creator.liveDetails.v1';
  const byId = id => document.getElementById(id);
  const token = localStorage.getItem(SESSION);
  let credentialsLoaded = false;
  let channelLoaded = false;
  let checking = false;

  if (!token) {
    document.body.classList.add('studio-locked');
    document.querySelectorAll('.studio-shell, .live-topbar').forEach(node => { node.inert = true; });
    const gate = document.createElement('div');
    gate.className = 'studio-gate';
    gate.innerHTML = '<section><img src="/assets/maxi-mart-social-icon.png" alt=""><span>CREATOR ACCESS</span><h1>Sign in to open your studio.</h1><p>Your private broadcast credentials stay behind your Maxi Friends wallet session.</p><button type="button">SIGN IN WITH WALLET →</button><a href="/live/">Back to Live</a></section>';
    document.body.appendChild(gate);
    gate.querySelector('button').addEventListener('click', () => {
      sessionStorage.setItem('maxi.auth.return', '/creator-studio/');
      sessionStorage.setItem('maxi.guest.signin', '1');
      window.location.assign('/');
    });
    return;
  }

  async function api(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.error || 'Creator Studio is unavailable.');
    return data;
  }
  function showStatus(message, kind = '') {
    const node = byId('channel-status');
    node.textContent = message;
    node.dataset.kind = kind;
  }
  function setCredentials(value = {}) {
    byId('stream-key').type = 'password';
    byId('toggle-key').textContent = 'Show';
    byId('rtmps-server').value = value.serverUrl || '';
    byId('stream-key').value = value.streamKey || '';
    credentialsLoaded = Boolean(value.streamKey);
    byId('toggle-key').disabled = !credentialsLoaded;
    byId('reveal-key').textContent = credentialsLoaded ? 'Credentials loaded' : 'Reveal OBS credentials';
  }
  function applyChannel(channel) {
    if (!channel) return;
    if (channel.title) byId('studio-title').value = channel.title;
    if (channel.category) byId('studio-category').value = channel.category;
    const next = new Date(channel.nextShow);
    if (next > new Date()) byId('next-show').value = new Date(+next - next.getTimezoneOffset()*60000).toISOString().slice(0,16);
    if (channel.notificationMessage) byId('studio-message').value = channel.notificationMessage;
    byId('preview-title').textContent = channel.title || byId('studio-title').value || 'Your channel';
    const previewAvatar = document.querySelector('.preview-meta img');
    if (previewAvatar && channel.avatarUrl) previewAvatar.src = channel.avatarUrl;
    byId('provision-channel').hidden = true;
    byId('reveal-key').hidden = false;
    byId('rotate-key').hidden = false;
    byId('test-connection').hidden = false;
    if (channel.uid) {
      const url = `/live/?channel=${encodeURIComponent(channel.uid)}`;
      document.querySelectorAll('.studio-link.secondary, .open-live').forEach(link => { link.href = url; });
      byId('channel-preview').src = `https://customer-${encodeURIComponent(channel.customerCode)}.cloudflarestream.com/${encodeURIComponent(channel.uid)}/iframe?muted=true`;
    }
    channelLoaded = true;
    applyConnection(channel);
  }
  function applyConnection(channel = {}) {
    const state = String(channel.inputState || 'disconnected').toLowerCase();
    const live = Boolean(channel.isLive);
    const pill = document.querySelector('.connection-pill');
    const title = pill?.querySelector('b');
    const detail = pill?.querySelector('small');
    const warning = byId('capacity-status');
    const blocked = channel.capacity === 'full' && !live && state !== 'disabled';
    if (warning) {
      const message = channel.capacity === 'full'
        ? 'Maxi Friends recording storage is full. New streams are blocked until an admin frees space or adds capacity. Keep your current OBS key.'
        : channel.capacity === 'low' ? 'Recording storage is nearly full. Ask a Maxi Friends admin to check available space before the next stream.' : '';
      if (warning.textContent !== message) warning.textContent = message;
      warning.hidden = !message;
    }
    pill?.classList.toggle('is-live', live);
    pill?.classList.toggle('is-connecting', !blocked && ['starting','checking','reconnecting', 'new_configuration_accepted'].includes(state));
    if (live) {
      if (title) title.textContent = 'LIVE';
      if (detail) detail.textContent = channel.statusSource === 'playback' ? 'Broadcast active' : 'Signal connected';
      showStatus(channel.statusSource === 'playback' ? 'Cloudflare reports an active broadcast. Open your channel to check playback.' : 'OBS connected. Playback status is temporarily unavailable.', 'live');
    } else if (blocked) {
      if (title) title.textContent = 'STORAGE FULL';
      if (detail) detail.textContent = 'Start blocked';
      showStatus('Once space is available, restart only the Maxi Friends output and test the connection.', 'error');
    } else if (state === 'checking') {
      if (title) title.textContent = 'CHECKING';
      if (detail) detail.textContent = 'Status unavailable';
      showStatus('Waiting for the next signal check. Keep your current key.', 'ready');
    } else if (state === 'disabled') {
      if (title) title.textContent = 'DISABLED';
      if (detail) detail.textContent = 'Contact support';
      showStatus('This channel is disabled. Contact Maxi Friends support.', 'error');
    } else if (['starting', 'reconnecting', 'new_configuration_accepted'].includes(state)) {
      if (title) title.textContent = 'CONNECTING';
      if (detail) detail.textContent = 'Waiting for video';
      showStatus('Waiting for Cloudflare playback. Leave your Maxi Friends output running.', 'ready');
    } else if (['failed_to_connect', 'failed_to_reconnect', 'ttl_exceeded'].includes(state)) {
      if (title) title.textContent = 'CONNECTION ERROR';
      if (detail) detail.textContent = 'Check OBS credentials';
      showStatus('Connection failed · reveal the current credentials and replace both the server and stream key in OBS', 'error');
    } else {
      if (title) title.textContent = 'OFFLINE';
      if (detail) detail.textContent = 'No active video';
      showStatus('No video on this channel. In OBS, check the Maxi Friends output is running and sending data. If needed, copy the current server and key into that destination and restart that output.', 'error');
    }
    const rotation = byId('rotation-status');
    if (rotation && channel.keysRotatedAt) {
      const changed = new Date(channel.keysRotatedAt);
      if (!Number.isNaN(changed.getTime())) {
        rotation.hidden = false;
        rotation.textContent = `Stream key changed ${changed.toLocaleString()}. Any older key saved in OBS will no longer connect.`;
      }
    }
  }
  async function loadChannel() {
    showStatus('Checking creator access…');
    try {
      const data = await api('/stream/creator/channel');
      if (data.channel) return applyChannel(data.channel);
      if (data.access?.status === 'approved') {
        byId('provision-channel').hidden = false;
        showStatus('Approved · create your private channel', 'ready');
      } else if (data.access?.status === 'denied') showStatus('Creator access is not approved', 'error');
      else showStatus('Creator approval required before a channel can be created');
    } catch (error) { showStatus(error.message, 'error'); }
  }
  async function checkConnection() {
    if (!channelLoaded || checking || document.hidden) return;
    checking = true;
    try {
      const data = await api('/stream/creator/channel', { signal: AbortSignal.timeout(11000) });
      applyConnection(data.channel || { inputState: 'checking' });
    } catch (error) {
      applyConnection({ inputState: 'checking' });
      showStatus(`Could not check OBS: ${error.message}`, 'error');
    } finally { checking = false; }
  }
  byId('provision-channel').addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true;
    showStatus('Creating your secure Cloudflare channel…');
    try {
      const data = await api('/stream/creator/channel/provision', { method: 'POST', body: '{}' });
      applyChannel(data.channel);
      if (data.credentials) setCredentials(data.credentials);
    } catch (error) { showStatus(error.message, 'error'); }
    finally { button.disabled = false; }
  });
  byId('reveal-key').addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true;
    try {
      const data = await api('/stream/creator/channel/credentials');
      setCredentials(data.credentials);
      showStatus('Credentials revealed for this session only', 'ready');
    } catch (error) { showStatus(error.message, 'error'); }
    finally { button.disabled = false; }
  });
  byId('rotate-key').addEventListener('click', async event => {
    if (!confirm('Replace this stream key only if it was exposed. The key currently saved in OBS will immediately stop working. Continue?')) return;
    const button = event.currentTarget; button.disabled = true;
    try {
      const data = await api('/stream/creator/channel/rotate', { method: 'POST', body: '{}' });
      setCredentials(data.credentials);
      showStatus('New key created. Update OBS before streaming again.', 'ready');
      const rotation = byId('rotation-status');
      rotation.hidden = false;
      rotation.textContent = 'Your previous OBS key is now invalid. Copy this new server and stream key into OBS before starting the stream.';
    } catch (error) { showStatus(error.message, 'error'); }
    finally { button.disabled = false; }
  });
  byId('test-connection').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = 'Checking…';
    try { await checkConnection(); }
    finally { button.disabled = false; button.textContent = 'Test OBS connection'; }
  });
  try {
    const details = JSON.parse(localStorage.getItem(DETAILS) || '{}');
    if (details.title) byId('studio-title').value = details.title;
    if (details.category) byId('studio-category').value = details.category;
    if (details.audience) byId('studio-audience').value = details.audience;
    if (details.message) byId('studio-message').value = details.message;
    byId('preview-title').textContent = details.title || byId('studio-title').value;
  } catch {}
  document.querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', async () => {
    const input = byId(button.dataset.copy);
    if (!input.value) { button.textContent = 'Reveal first'; return; }
    await navigator.clipboard.writeText(input.value);
    const original = button.textContent;
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = original; }, 1300);
  }));
  byId('toggle-key').addEventListener('click', event => {
    const showing = byId('stream-key').type === 'text';
    byId('stream-key').type = showing ? 'password' : 'text';
    event.currentTarget.textContent = showing ? 'Show' : 'Hide';
  });
  byId('save-details').addEventListener('click', async event => {
    const details = { nextShow: byId('next-show').value ? new Date(byId('next-show').value).toISOString() : null, title: byId('studio-title').value.trim(), category: byId('studio-category').value, audience: byId('studio-audience').value, notificationMessage: byId('studio-message').value.trim() };
    const button = event.currentTarget; button.disabled = true;
    byId('save-status').textContent = 'Saving…';
    try {
      const data = await api('/stream/creator/channel', { method: 'PATCH', body: JSON.stringify(details) });
      localStorage.setItem(DETAILS, JSON.stringify({ ...details, message: details.notificationMessage }));
      byId('preview-title').textContent = data.channel?.title || details.title || 'Your channel';
      byId('save-status').textContent = 'Saved';
    } catch (error) { byId('save-status').textContent = error.message; }
    finally { button.disabled = false; setTimeout(() => { byId('save-status').textContent = ''; }, 2200); }
  });
  window.addEventListener('pagehide', () => { if (credentialsLoaded) setCredentials(); });
  loadChannel();
  document.addEventListener('visibilitychange', checkConnection);
  setInterval(checkConnection, 7000);
})();
