(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const SESSION = 'maxi.employee.session.v1';
  const DETAILS = 'maxi.creator.liveDetails.v1';
  const byId = id => document.getElementById(id);
  const token = localStorage.getItem(SESSION);
  let credentialsLoaded = false;

  if (!token) {
    document.body.classList.add('studio-locked');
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
    if (channel.audience) byId('studio-audience').value = channel.audience;
    if (channel.notificationMessage) byId('studio-message').value = channel.notificationMessage;
    byId('preview-title').textContent = channel.title || byId('studio-title').value || 'Your channel';
    const previewAvatar = document.querySelector('.preview-meta img');
    if (previewAvatar && channel.avatarUrl) previewAvatar.src = channel.avatarUrl;
    byId('provision-channel').hidden = true;
    byId('reveal-key').hidden = false;
    byId('rotate-key').hidden = false;
    if (channel.uid) byId('channel-preview').src = `https://customer-ko2dihwrdhm1mxrf.cloudflarestream.com/${channel.uid}/iframe?muted=true`;
    showStatus('Channel ready · connect OBS when you are ready', 'ready');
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
  byId('provision-channel').addEventListener('click', async event => {
    event.currentTarget.disabled = true;
    showStatus('Creating your secure Cloudflare channel…');
    try {
      const data = await api('/stream/creator/channel/provision', { method: 'POST', body: '{}' });
      applyChannel(data.channel);
      if (data.credentials) setCredentials(data.credentials);
    } catch (error) { showStatus(error.message, 'error'); }
    finally { event.currentTarget.disabled = false; }
  });
  byId('reveal-key').addEventListener('click', async event => {
    event.currentTarget.disabled = true;
    try {
      const data = await api('/stream/creator/channel/credentials');
      setCredentials(data.credentials);
      showStatus('Credentials revealed for this session only', 'ready');
    } catch (error) { showStatus(error.message, 'error'); }
    finally { event.currentTarget.disabled = false; }
  });
  byId('rotate-key').addEventListener('click', async event => {
    if (!confirm('Rotate this stream key? Any live broadcast using the old key will disconnect.')) return;
    event.currentTarget.disabled = true;
    try {
      const data = await api('/stream/creator/channel/rotate', { method: 'POST', body: '{}' });
      setCredentials(data.credentials);
      showStatus('New key created. Update OBS before streaming again.', 'ready');
    } catch (error) { showStatus(error.message, 'error'); }
    finally { event.currentTarget.disabled = false; }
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
    const details = { title: byId('studio-title').value.trim(), category: byId('studio-category').value, audience: byId('studio-audience').value, notificationMessage: byId('studio-message').value.trim() };
    event.currentTarget.disabled = true;
    byId('save-status').textContent = 'Saving…';
    try {
      const data = await api('/stream/creator/channel', { method: 'PATCH', body: JSON.stringify(details) });
      localStorage.setItem(DETAILS, JSON.stringify({ ...details, message: details.notificationMessage }));
      byId('preview-title').textContent = data.channel?.title || details.title || 'Your channel';
      byId('save-status').textContent = 'Saved';
    } catch (error) { byId('save-status').textContent = error.message; }
    finally { event.currentTarget.disabled = false; setTimeout(() => { byId('save-status').textContent = ''; }, 2200); }
  });
  window.addEventListener('pagehide', () => { if (credentialsLoaded) setCredentials(); });
  loadChannel();
})();
