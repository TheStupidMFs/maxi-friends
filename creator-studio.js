(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const SESSION = 'maxi.employee.session.v1';
  localStorage.removeItem('maxi.creator.liveDetails.v1');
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
    gate.innerHTML = '<section><img src="/assets/maxi-wordmark.svg" alt="Maxi Friends"><span>CREATOR ACCESS</span><h1>Sign in to open your studio.</h1><p>Sign in with a Stupid MF NFT for instant access, or use your Maxi Friends account to apply.</p><button type="button">SIGN IN</button><a href="/live/">Back to Live</a></section>';
    document.body.appendChild(gate);
    gate.querySelector('button').addEventListener('click', () => {
      sessionStorage.setItem('maxi.auth.return', location.pathname+location.search);
      if(window.maxiSignIn)return window.maxiSignIn()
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
    window.MFAccount?.checkResponse(token,response);
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.error || 'Live setup is unavailable.');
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
    document.querySelectorAll('.copy-field [data-copy]').forEach(button => { button.textContent = 'Copy'; });
    byId('toggle-key').disabled = !credentialsLoaded;
    byId('reveal-key').textContent = credentialsLoaded ? 'Credentials loaded' : 'Reveal OBS credentials';
  }
  function applyChannel(channel) {
    if (!channel) return;

    if (channel.title) byId('studio-title').value = channel.title;
    if (channel.audience) byId('studio-audience').value = channel.audience;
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

    }
    channelLoaded = true;
    applyConnection(channel);
  }
  function applyConnection(channel = {}) {
    const state = String(channel.inputState || 'disconnected').toLowerCase();
    const live = Boolean(channel.isLive);
    const preview=byId('channel-preview')
    if(preview&&live&&channel.uid&&preview.dataset.input!==channel.uid){
      preview.dataset.input=channel.uid
      import('/live/access.js?v=1').then(m=>m.preview(preview,channel.uid)).catch(()=>{delete preview.dataset.input})
    }else if(preview&&!live&&state==='disconnected'){
      delete preview.dataset.input
      preview.removeAttribute('src')
    }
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
  const panel=byId('access-panel'),grid=document.querySelector('.studio-grid')
  const applyPath='/stream/creator/application',adminPath='/admin/stream/applications'
  const post=(path,data)=>api(path,{method:'POST',body:JSON.stringify(data)})
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const review=new URLSearchParams(location.search).has('review')
  function screen(title,content){
    grid.hidden=true
    channelLoaded=false
    setCredentials()
    panel.hidden=false
    document.querySelector('.studio-heading p').textContent=review?'Manage streaming access and review applications.':'Use OBS to broadcast to the Live page.'
    document.querySelector('.connection-pill').hidden=true
    panel.innerHTML=`<div class="gate-title"><small>MAXI LIVE</small><h2>${title}</h2></div><div class="gate-body">${content}<p role="alert"></p></div>`
  }
  async function task(btn,fn){
    btn.disabled=true
    try{await fn()}catch(e){panel.querySelector('[role=alert]').textContent=e.message}
    finally{btn.disabled=false}
  }
  function gate(a){
    if(!a?.status)return screen('Couldn’t check streaming access','<p>Reload to check your channel again.</p><a href="/creator-studio/">Try again</a>')
    if(a.status==='pending'||a.status==='denied'){
      screen(a.status==='pending'?'Application under review':'Access restricted',`<p>${a.status==='pending'?'Keep your code in your public bio until the team reviews it. Check Alerts for the decision.':escape(a.reason||'Contact support about your account.')}</p>
      ${a.status==='pending'?`<code>${escape(a.code)}</code>`:''}<a href="/support/?topic=Live">Get help</a>`)
      return
    }
    if(a.status!=='draft'){
      screen('Get streaming access',`${a.reason?'<p>Review note · '+escape(a.reason)+'</p>':''}

        <p>Verify a public profile and tell us what you’ll stream. The Maxi Friends team will review your request.</p><p>Already a Stupid MF holder? <a href="/wallet">Check wallet access</a></p>
        <button>Apply to stream</button><a href="/live/">Keep watching</a>`)
      panel.querySelector('button').onclick=e=>task(e.target,async()=>gate({...await post(applyPath,{action:'start'}),status:'draft'}))
      return
    }
    screen('Apply to stream',`<p>Put this code in your public X, Twitch, Kick or YouTube bio. Keep it there until you receive a decision.</p>
      <div class="code-row"><code>${escape(a.code)}</code><button type="button" id="copy-proof">Copy code</button></div>
      <form><label>Public profile link<input name="profile" type="url" required maxlength="200" placeholder="https://www.twitch.tv/yourchannel"></label>
      <label>What will you stream?<textarea name="plan" required minlength="10" maxlength="300" placeholder="Tell us about your show in a sentence or two."></textarea></label>
      <label class="owned"><input type="checkbox" required> I control this profile and added the code to my bio.</label>
      <p>Only the review team sees your application. Please leave out passwords and stream keys.</p>
      <button>Send for review</button></form>`)
    byId('copy-proof').onclick=async e=>{
      const b=e.target
      try{await navigator.clipboard.writeText(a.code);b.textContent='Copied'}catch{window.prompt('Copy this code',a.code)}
    }
    panel.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const fields=Object.fromEntries(new FormData(e.target))
      task(e.submitter,async()=>{await post(applyPath,{...fields,action:'submit',code:a.code,confirm:true});gate({...a,status:'pending'})})
    }
  }
  async function queue(){
    screen('Streaming applications','<p>Checking the queue…</p>')
    const {items}=await api(adminPath)
    screen('Streaming applications',items.map(a=>`<form data-employee="${a.employee}">
      <small>${a.status==='pending'?'PENDING REVIEW':'VERIFIED CREATOR'}</small><h3>${escape(a.name)} ${escape(a.handle?'@'+a.handle:'')}</h3>
      <p>${escape(a.plan)}</p><a href="${escape(a.profile)}" target="_blank" rel="noopener noreferrer">Open public profile</a>
      ${a.status==='pending'?`<code>${escape(a.code)}</code><label class="owned"><input type="checkbox" name="checked"> I saw this code in the creator’s public bio.</label>
      <button name="approved">Approve streaming</button>`:''}
      <label>Reason for declining or revoking<input name="reason" maxlength="180"></label>
      <button class="secondary" name="${a.status==='pending'?'declined':'revoked'}">${a.status==='pending'?'Decline':'Revoke streaming'}</button><p role="alert"></p>
    </form>`).join('')||'<p>No applications to review.</p>')
    const list=panel.querySelector('.gate-body')
    list.insertAdjacentHTML('afterbegin',`<section class="allow">
      <h3>Whitelist a streamer</h3><p>Give someone streaming access without an NFT or application.</p>
      <form id="find-creator"><label for="creator-query">Name, @handle or account ID</label>
      <div><input id="creator-query" type="search" required maxlength="64" autocomplete="off"><button>Search</button></div></form>
      <div id="matches" aria-live="polite"></div></section>
      <h3>Applications and approved creators</h3>`)
    const find=panel.querySelector('#find-creator'),matches=panel.querySelector('#matches')
    find.onsubmit=async e=>{
      e.preventDefault()
      const term=find.querySelector('input').value.trim()
      if(!term)return
      find.inert=true
      matches.textContent='Searching…'
      try{
        const {people}=await api(adminPath+'?search='+encodeURIComponent(term))
        matches.innerHTML=people.map(a=>{
          const locked=a.channel==='disabled',allowed=a.review==='approved'
          return `<div class="candidate"><div><strong>${escape(a.name)}</strong>
            <span>${a.handle?'@'+escape(a.handle)+' · ':''}ID ${a.employee}</span>
            <a href="/people/${a.employee}/" target="_blank" rel="noopener">View profile</a></div>
            ${locked?'Disabled':allowed?'Approved':`<button>${a.access==='denied'?'Restore access':'Allow streaming'}</button>`}</div>`
        }).join('')||'No active accounts found.'
        matches.querySelectorAll('.candidate').forEach((row,i)=>{
          const a=people[i],button=row.querySelector('button')
          if(!button)return
          button.onclick=async()=>{
            if(!confirm('Allow '+a.name+(a.handle?' (@'+a.handle+')':'')+' · ID '+a.employee+' to stream without an NFT or application?'))return
            button.disabled=true
            try{
              await post(adminPath,{action:'grant',employeeId:a.employee,status:'approved',version:a.code,review:a.review,confirm:true})
              matches.textContent='Streaming access granted.'
              await queue()
              panel.querySelector('#matches').textContent=a.name+' can now go live.'
            }catch(err){matches.textContent=err.message}
          }
        })
      }catch(err){matches.textContent=err.message}
      finally{find.inert=false}
    }
    panel.querySelectorAll('form[data-employee]').forEach((form,i)=>form.onsubmit=async e=>{
      e.preventDefault()
      const status=e.submitter.name,a=items[i],fields=Object.fromEntries(new FormData(form))
      if(status==='revoked'&&!confirm('Disable this creator’s stream and revoke access?'))return
      form.inert=true
      try{
        await post(adminPath,{status,code:a.code,employeeId:a.employee,reason:fields.reason,checked:!!fields.checked})
        await queue()
      }catch(err){form.querySelector('[role=alert]').textContent=err.message}
      finally{form.inert=false}
    })
  }


  async function loadChannel() {
    showStatus('Checking creator access…');
    try {
      const data = await api('/stream/creator/channel');
      if(data.access?.status!=='approved')return gate(data.access)
      panel.hidden=true
      grid.hidden=false
      if(data.channel)return applyChannel(data.channel)
      byId('provision-channel').hidden=false
      if(data.resume)byId('provision-channel').textContent='Reactivate channel'
      showStatus(data.resume?'Access verified. Reactivate OBS.':'Approved · create your private channel','ready')
    }catch(error){screen('Check creator access','<p>'+escape(error.message)+'</p><a href="/creator-studio/">Try again</a>')}
  }
  async function checkConnection() {
    if (!channelLoaded || checking || document.hidden) return;
    checking = true;
    try {
      const data = await api('/stream/creator/channel', { signal: AbortSignal.timeout(11000) });
      if(data.access?.status!=='approved')return gate(data.access)
      applyConnection(data.channel || { inputState: 'checking' });
    } catch (error) {
      setCredentials();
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
  document.querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', async () => {
    const input = byId(button.dataset.copy);
    if (!input.value) { button.textContent = 'Reveal first'; return; }
    try { await navigator.clipboard.writeText(input.value); }
    catch { showStatus('Automatic copy is unavailable. Select the value and copy it manually.', 'error'); input.focus(); input.select(); return; }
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
      byId('preview-title').textContent = data.channel?.title || details.title || 'Your channel';
      byId('save-status').textContent = 'Saved';
    } catch (error) { byId('save-status').textContent = error.message; }
    finally { button.disabled = false; setTimeout(() => { byId('save-status').textContent = ''; }, 2200); }
  });
  window.addEventListener('pagehide', () => { if (credentialsLoaded) setCredentials(); });
  window.addEventListener('storage',e=>{if(e.key===SESSION||e.key===null)location.reload()})
  if(review){queue().catch(e=>screen('Manager access','<p>'+escape(e.message)+'</p>'));return}
  loadChannel();
  document.addEventListener('visibilitychange', () => document.hidden ? setCredentials() : checkConnection());
  setInterval(checkConnection, 7000);
})();
