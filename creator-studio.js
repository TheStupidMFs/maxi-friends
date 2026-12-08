(() => {
  const SESSION = 'maxi.employee.session.v1';
  const KEY = 'maxi.creator.rtmpsKey.v1';
  const DETAILS = 'maxi.creator.liveDetails.v1';
  const byId = id => document.getElementById(id);
  if (!localStorage.getItem(SESSION)) {
    document.body.classList.add('studio-locked');
    const gate = document.createElement('div');
    gate.className = 'studio-gate';
    gate.innerHTML = '<section><img src="/assets/maxi-mart-social-icon.png" alt=""><span>CREATOR ACCESS</span><h1>Sign in to open your studio.</h1><p>Your stream key and broadcast controls stay behind your Maxi Friends wallet session.</p><button type="button">SIGN IN WITH WALLET →</button><a href="/live/">Back to Live</a></section>';
    document.body.appendChild(gate);
    gate.querySelector('button').addEventListener('click', () => {
      sessionStorage.setItem('maxi.auth.return', '/creator-studio/');
      sessionStorage.setItem('maxi.guest.signin', '1');
      window.location.assign('/');
    });
    return;
  }
  const keyInput = byId('stream-key');
  keyInput.value = localStorage.getItem(KEY) || '';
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
    if (!input.value) { button.textContent = 'Add key'; input.focus(); return; }
    await navigator.clipboard.writeText(input.value);
    const original = button.textContent;
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = original; }, 1300);
  }));
  byId('toggle-key').addEventListener('click', event => {
    const showing = keyInput.type === 'text';
    keyInput.type = showing ? 'password' : 'text';
    event.currentTarget.textContent = showing ? 'Show' : 'Hide';
  });
  byId('save-key').addEventListener('click', event => {
    const value = keyInput.value.trim();
    if (!value) { keyInput.focus(); event.currentTarget.textContent = 'Paste a key first'; return; }
    localStorage.setItem(KEY, value);
    event.currentTarget.textContent = 'Saved on this device';
    setTimeout(() => { event.currentTarget.textContent = 'Save key on this device'; }, 1800);
  });
  byId('save-details').addEventListener('click', () => {
    const details = { title: byId('studio-title').value.trim(), category: byId('studio-category').value, audience: byId('studio-audience').value, message: byId('studio-message').value.trim() };
    localStorage.setItem(DETAILS, JSON.stringify(details));
    byId('preview-title').textContent = details.title || 'Untitled stream';
    byId('save-status').textContent = 'Saved';
    setTimeout(() => { byId('save-status').textContent = ''; }, 1600);
  });
})();
