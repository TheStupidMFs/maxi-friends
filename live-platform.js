(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
  const FALLBACK = '/assets/maxi.svg';
  const SESSION = 'maxi.employee.session.v1';
  const params = new URLSearchParams(location.search);
  let activeUid = '';
  let loading = false;
  let directoryKey = '';
  let lastConfirmed = 0;
  let chatTimer = 0;
  let lastMessageId = 0;
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);

  async function load() {
    const shell = document.querySelector('.live-layout');
    if (!shell || loading || document.hidden) return;
    loading = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 11000);
    try {
      const response = await fetch(`${API}/stream/channels`, { cache: 'no-store', signal: controller.signal });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Live directory unavailable.');
      if (!Array.isArray(data.channels)) throw new Error('Invalid channel list');
      const all = data.channels;
      const live = all.filter(channel => channel.isLive === true);
      const requested = params.get('channel');
      const target = all.find(item => item.uid === (requested || activeUid));
      const selected = requested ? live.find(item => item.uid === requested) : live.find(item => item.uid === activeUid) || live[0];
      if (target?.inputState === 'checking' && activeUid === target.uid) throw new Error('Checking stream');
      if (!selected && (target?.inputState === 'checking' || (!requested && all.some(item => item.inputState === 'checking')))) throw new Error('Checking stream');
      const upcoming=all.filter(item=>!item.isLive&&Date.parse(item.nextShow)>Date.now()).sort((a,b)=>Date.parse(a.nextShow)-Date.parse(b.nextShow))
      const key = JSON.stringify([live, upcoming, requested && target?.displayName]);
      if (directoryKey !== key || activeUid !== (selected?.uid || '')) {
        render(shell, selected, live, requested, target);
        toolsForViewer(shell,selected,live,upcoming,requested && target);
        directoryKey = key;
      }
      lastConfirmed = Date.now();
      shell.querySelector('.live-player-badge')?.replaceChildren('LIVE');
    } catch (error) {
      if (activeUid && Date.now() - lastConfirmed < 90000) {
        shell.querySelector('.live-player-badge')?.replaceChildren('CHECKING SIGNAL');
        return;
      }
      document.body.classList.remove('mf-popout')
      document.querySelector('.mf-schedule')?.remove()
      directoryKey = activeUid = '';
      clearInterval(chatTimer);
      document.querySelector('.live-directory')?.remove();
      shell.classList.remove('has-channel');
      renderError(shell);
    } finally {
      clearTimeout(timeout);
      loading = false;
    }
  }

  function playerUrl(channel) {
    return `https://customer-${encodeURIComponent(channel.customerCode || '')}.cloudflarestream.com/${encodeURIComponent(channel.uid)}/iframe?autoplay=true&muted=true&preload=true`;
  }

  function render(shell, channel, live, requested, target) {
    const main = shell.querySelector('.live-main');
    const rail = shell.querySelector('.live-rail');
    document.querySelector('.live-directory')?.remove();

    if (!channel) {
      shell.classList.remove('has-channel');
      activeUid = '';
      clearInterval(chatTimer);
      const headline = requested ? (target ? `${escapeHtml(target.displayName)} is offline.` : 'Channel unavailable.') : 'No one is live right now.';
      main.innerHTML = `<div class="live-empty-page">${creatorPhoto(target,64)}<h2>${headline}</h2><p>${requested && !target ? 'Check the channel link or browse Live.' : 'This page updates automatically when the stream starts.'}</p><a href="${live.length || requested ? '/live/' : '/'}">${live.length || requested ? 'Browse Live' : 'Back to the Floor'} →</a></div>`;
      rail.innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>${live.length} on air</b></div>${live.map(item => channelCard(item, false)).join('')}`;
      return;
    }

    const avatar = escapeHtml(channel.avatarUrl || FALLBACK);
    const name = escapeHtml(channel.displayName || 'Maxi Friends Creator');
    const title = escapeHtml(channel.title || `${channel.displayName || 'A creator'} is live`);
    const category = escapeHtml(channel.category || 'Live');
    const samePlayer = channel.uid === activeUid && main.querySelector('.live-chat');
    activeUid = channel.uid;
    shell.classList.add('has-channel');
    if (samePlayer) {
      const photo=main.querySelector('.stream-avatar img');
      if(photo.getAttribute('src')!==(channel.avatarUrl||FALLBACK))photo.src=channel.avatarUrl||FALLBACK;
      photo.alt=(channel.displayName||'Creator')+' profile';
      main.querySelector('.stream-info p b').textContent=channel.displayName||'Creator';
      main.querySelector('#stream-title').textContent = channel.title || `${channel.displayName} is live`;
      main.querySelector('.stream-info small').textContent = 'MAXI VERIFIED · ' + (channel.category || 'Live').toUpperCase();
      main.querySelector('.live-panel p').textContent = channel.notificationMessage || 'Live now on Maxi Friends.';
    } else {
      main.innerHTML = `<div class="watch-shell"><div class="watch-content"><div class="player-wrap"><iframe id="cloudflare-player" src="${playerUrl(channel)}" title="${name} live on Maxi Friends" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><div class="live-player-badge">LIVE</div></div><div class="stream-info"><a class="stream-avatar" href="/people/${Number(channel.employeeId)}"><img width="26" height="26" src="${avatar}" alt="${name} profile"></a><div><small>MAXI VERIFIED · ${category.toUpperCase()}</small><h2 id="stream-title">${title}</h2><p>Live with <a href="/people/${Number(channel.employeeId)}"><b>${name}</b></a></p></div></div><div class="live-tabs"><button class="active" type="button">About</button></div><div class="live-panel active"><h3>${name}</h3><p>${escapeHtml(channel.notificationMessage || 'Live now on Maxi Friends. Watch the show and connect with the creator through their public profile.')}</p></div></div>${chatMarkup(channel)}</div>`;

      startChat(channel);
    }
    rail.innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>${live.length} on air</b></div>${live.map(item => channelCard(item, item.uid === channel.uid)).join('')}`;

    const directory = document.createElement('section');
    directory.className = 'live-directory';
    directory.innerHTML = `<header><div><span>ON AIR NOW</span><h2>Live channels</h2></div><b>${live.length} LIVE</b></header><div class="live-directory-grid">${live.map(item => directoryCard(item)).join('')}</div>`;
    shell.insertAdjacentElement('afterend', directory);
  }

  let filter = 'All'
  function toolsForViewer(shell, channel, live, upcoming, target) {
    document.querySelector('.mf-schedule')?.remove()
    if(upcoming.length) {
      const panel=document.createElement('section')
      panel.className='mf-schedule'
      panel.innerHTML='<h2>Coming up</h2>'+upcoming.map(item=>`<div><a href="?channel=${encodeURIComponent(item.uid)}"><b>${escapeHtml(item.displayName)}</b> ${escapeHtml(item.title||item.category)} · ${new Date(item.nextShow).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</a><button class="mf-action">Get alerts</button></div>`).join('')
      panel.querySelectorAll('button').forEach((b,i)=>MF.alerts(b,upcoming[i].employeeId))
      shell.parentElement.append(panel)
    }
    if(channel && params.get('pop')==='1')document.body.classList.add('mf-popout')
    else document.body.classList.remove('mf-popout')
    const item=channel||target
    const holder=shell.querySelector(channel?'.watch-content':'.live-empty-page')
    if(item && holder && !holder.querySelector('.mf-buttons')){
      const buttons=document.createElement('div')
      buttons.className='mf-buttons'
      buttons.innerHTML='<button class="mf-action">Get alerts</button><button class="mf-action">Copy channel link</button>'
      MF.alerts(buttons.firstChild,item.employeeId)
      const url=location.origin+'/live/?channel='+encodeURIComponent(item.uid)
      buttons.lastChild.onclick=async e=>{
        const b=e.currentTarget
        try{await navigator.clipboard.writeText(url);b.textContent='Copied'}
        catch{window.prompt('Copy channel link',url)}
      }
      if(channel){
        const pop=document.createElement('button')
        pop.className='mf-action'
        pop.textContent='Pop out'
        pop.onclick=()=>window.open(url+'&pop=1','_blank','noopener,width=800,height=450')
        buttons.append(pop)
        holder.querySelector('.stream-info').after(buttons)
      }else holder.append(buttons)
    }
    const directory=document.querySelector('.live-directory')
    if(!directory)return
    const tags=live.map(x=>[x.category||'Live',...(x.title||'').toUpperCase().match(/\$[A-Z0-9]{1,20}\b/g)||[]])
    const options=['All',...new Set(tags.flat())]
    if(!options.includes(filter))filter='All'
    const controls=document.createElement('div')
    controls.className='mf-filters'
    directory.querySelector('header').after(controls)
    function apply(){
      controls.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===filter)))
      directory.querySelectorAll('.directory-card').forEach((card,i)=>card.hidden=filter!=='All'&&!tags[i].includes(filter))
    }
    for(const key of options){
      const b=document.createElement('button')
      b.textContent=key
      b.onclick=()=>{filter=key;apply()}
      controls.append(b)
    }
    apply()
  }

  function chatMarkup(channel) {
    return `<aside class="live-chat" data-channel="${escapeHtml(channel.uid)}"><header><div><i></i><span><b>LIVE CHAT</b><small>Community conversation</small></span></div><button class="chat-close" type="button" aria-label="Collapse chat">×</button></header><div class="chat-log" role="log" aria-live="polite"><div class="chat-state">Opening live chat…</div></div><div class="chat-status" role="status"></div><form class="chat-composer"><textarea maxlength="280" rows="2" placeholder="Say something…" aria-label="Chat message"></textarea><div><span class="chat-count">0/280</span><button type="submit">SEND</button></div></form></aside>`;
  }

  async function chatFetch(url, options) {
    const session = localStorage.getItem(SESSION);
    const response = await fetch(url, options);
    window.MFAccount?.checkResponse(session,response);
    return response;
  }

  function authHeaders() {
    const token = localStorage.getItem(SESSION);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async function fetchChat(channel, append = false) {
    const log = document.querySelector('.chat-log');
    if (!log || activeUid !== channel.uid) return;
    const response = await chatFetch(`${API}/stream/chat?channel=${encodeURIComponent(channel.uid)}${append && lastMessageId ? `&afterId=${lastMessageId}` : ''}`, { headers: authHeaders(), cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.error || 'Chat is unavailable.');
    if (!log.isConnected || activeUid !== channel.uid) return;
    document.querySelector('.live-chat')?.classList.toggle('can-moderate', Boolean(data.viewer?.canModerate));
    const messages = Array.isArray(data.messages) ? data.messages : [];
    if (!append || messages.length && log.querySelector('.chat-state')) log.innerHTML = '';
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
    return `<article class="chat-message" data-message-id="${Number(message.id)}"><a href="/people/${Number(message.employeeId)}"><img src="${avatar}" alt=""></a><div><header><a href="/people/${Number(message.employeeId)}"><b>${escapeHtml(message.displayName)}</b></a>${badge}<time>${escapeHtml(time)}</time></header><p>${MF.linkCoins(message.body)}</p></div>${canModerate ? `<button class="chat-delete" type="button" data-delete="${Number(message.id)}" aria-label="Delete message">×</button>` : ''}</article>`;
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
        if(window.maxiSignIn)return window.maxiSignIn()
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
        const response = await chatFetch(`${API}/stream/chat`, { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: channel.uid, message }) });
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
        const response = await chatFetch(`${API}/stream/chat/moderate`, { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: channel.uid, action: 'delete', messageId: Number(button.dataset.delete) }) });
        if (!response.ok) throw new Error('Message could not be removed.');
        button.closest('.chat-message')?.remove();
      } catch (error) { status.textContent = error.message; button.disabled = false; }
    });
    fetchChat(channel).catch(error => { if (chat.isConnected) chat.querySelector('.chat-log').innerHTML = `<div class="chat-state error">${escapeHtml(error.message)}</div>`; });
    chatTimer = setInterval(() => fetchChat(channel, true).catch(() => {}), 2500);
  }

  function creatorPhoto(item, size=42) {
    const id=Number(item?.employeeId)
    const photo=`<img width="${size}" height="${size}" src="${escapeHtml(item?.avatarUrl || FALLBACK)}" alt="${escapeHtml(item?.displayName || 'Creator')}">`
    return Number.isSafeInteger(id) && id>0 ? `<a class="creator-photo" href="/people/${id}" aria-label="${escapeHtml(item.displayName)} profile">${photo}</a>` : photo
  }

  function channelCard(item, selected) {
    return `<div class="channel-card${selected ? ' selected' : ''}">${creatorPhoto(item,43)}<a href="?channel=${encodeURIComponent(item.uid)}"><span><b>${escapeHtml(item.displayName || 'Creator')}</b><small>${escapeHtml(item.category || 'Live')}</small></span></a><i>LIVE</i></div>`;
  }

  function directoryCard(item) {
    const href='?channel='+encodeURIComponent(item.uid)
    return `<article class="directory-card"><a class="directory-thumb" href="${href}" aria-label="Watch ${escapeHtml(item.displayName)} live"><img src="${escapeHtml(item.avatarUrl || FALLBACK)}" style="width:100%;height:100%;object-fit:contain" alt="" loading="lazy"><span>LIVE</span></a><div>${creatorPhoto(item)}<a href="${href}"><b>${escapeHtml(item.title || `${item.displayName} is live`)}</b><small>${escapeHtml(item.displayName)} · ${escapeHtml(item.category || 'Live')}</small></a></div></article>`;
  }

  function renderError(shell) {
    shell.querySelector('.live-main').innerHTML = `<div class="live-empty-page"><div class="live-empty-logo">!</div><span>RECONNECTING</span><h2>The directory missed a beat.</h2><p>We could not refresh the live channels. The page will try again automatically.</p></div>`;
    shell.querySelector('.live-rail').innerHTML = `<div class="rail-head"><span>LIVE CHANNELS</span><b>Refreshing…</b></div>`;
  }

  load();
  document.addEventListener('visibilitychange', load);
  setInterval(load, 10000);
})();
