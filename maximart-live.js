(() => {
  const streams = [
    { id: 'icy', name: 'IcyEuro', title: 'THE ROAD TO ELITE — LIVE TOURNAMENT RUN', category: 'Battlefield · Competitive', viewers: '84 watching', image: '/assets/Icy.jpg', channel: 'icyeuro' },
    { id: 'fooly', name: 'Fooly', title: 'BUILDING THE NEXT STUPID MFs CAMPAIGN', category: 'Creative · Behind the scenes', viewers: '52 watching', image: '/assets/Fooly.jpg' },
    { id: 'konrad', name: 'Konrad', title: 'DESIGN REVIEW: COMMUNITY BRANDS', category: 'Art · Live critique', viewers: '31 watching', image: '/assets/konrad.jpg' },
  ];
  const key = 'maxiMartSelectedLive';
  let selected = Math.max(0, streams.findIndex(stream => stream.id === localStorage.getItem(key)));
  let touched = false;
  let timer;
  const escapeHtml = value => String(value).replace(/[&<>"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]);

  function markup() {
    return `<section class="maxi-live-stage" id="maxi-live" aria-labelledby="maxi-live-title">
      <header class="maxi-live-head"><div><p class="maxi-live-kicker"><i></i>LIVE ON MAXI FRIENDS</p><h2 id="maxi-live-title">Live now</h2></div><span>Verified creators · ${streams.length} channels</span></header>
      <article class="maxi-live-player"><div class="maxi-live-topline"><b>LIVE</b><span><i></i><strong data-live-viewers></strong></span></div><button class="maxi-live-play" type="button" aria-label="Watch selected live stream" data-live-watch></button></article>
      <div class="maxi-live-meta"><img data-live-avatar alt=""><div><small>MAXI VERIFIED · <span data-live-category></span></small><h3 data-live-title></h3><p>Live with <strong data-live-name></strong></p></div><div class="maxi-live-actions"><button type="button" data-live-primary>Watch live</button><a data-live-profile href="/search">Profile</a></div></div>
      <div class="maxi-live-channels" data-live-channels aria-label="Other live channels"></div>
    </section>`;
  }

  function watch(el) {
    const stream = streams[selected];
    const player = el.querySelector('.maxi-live-player');
    if (!stream.channel) {
      player.classList.add('maxi-live-waiting');
      player.innerHTML = '<div class="maxi-live-waiting-copy"><b>CHANNEL PREVIEW</b><span>This creator is preparing their Maxi Friends broadcast.</span></div>';
      return;
    }
    player.classList.add('maxi-live-embedded');
    player.innerHTML = `<iframe src="https://player.twitch.tv/?channel=${encodeURIComponent(stream.channel)}&parent=maxifriends.com&autoplay=true&muted=false" title="${escapeHtml(stream.name)} live stream" allowfullscreen allow="autoplay; fullscreen" loading="eager"></iframe>`;
  }

  function render(el) {
    const stream = streams[selected];
    const player = el.querySelector('.maxi-live-player');
    player.style.setProperty('--ml-art', `url('${stream.image}')`);
    ['title', 'category', 'name', 'viewers'].forEach(field => { el.querySelector(`[data-live-${field}]`).textContent = stream[field]; });
    el.querySelector('[data-live-avatar]').src = stream.image;
    el.querySelector('[data-live-profile]').href = `/search?q=${encodeURIComponent(stream.name)}`;
    el.querySelector('[data-live-channels]').innerHTML = streams.map((item, index) => `<button type="button" data-live-index="${index}" aria-selected="${index === selected}"><img src="${escapeHtml(item.image)}" alt=""><span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.category)}</small></span><b>LIVE</b></button>`).join('');
    el.querySelectorAll('[data-live-index]').forEach(button => {
      button.onclick = () => {
        selected = Number(button.dataset.liveIndex);
        touched = true;
        clearInterval(timer);
        localStorage.setItem(key, streams[selected].id);
        el.replaceWith(document.createRange().createContextualFragment(markup()).firstElementChild);
        mount();
      };
    });
    el.querySelector('[data-live-watch]').onclick = () => watch(el);
    el.querySelector('[data-live-primary]').onclick = () => watch(el);
  }

  function findTabs() {
    const label = [...document.querySelectorAll('button,div,span')].find(element => !element.children.length && element.textContent.trim().toUpperCase() === 'FOR YOU');
    if (!label) return null;
    let tabs = label;
    for (let index = 0; index < 5 && tabs.parentElement; index += 1) {
      if (tabs.textContent.toUpperCase().includes('FOLLOWING')) return tabs;
      tabs = tabs.parentElement;
    }
    return null;
  }

  function ensureNav() {
    if (document.querySelector('.maxi-live-nav')) return;
    const floor = [...document.querySelectorAll('a,button,span,div')].find(element => !element.children.length && element.textContent.trim() === 'Floor');
    const item = floor && floor.closest('a,button');
    if (!item || !item.parentElement) return;
    const live = document.createElement('button');
    live.type = 'button';
    live.className = 'maxi-live-nav';
    live.innerHTML = '<span>◉</span><strong>Live</strong><em>BETA</em>';
    live.onclick = () => document.querySelector('#maxi-live')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    item.insertAdjacentElement('afterend', live);
  }

  function mount() {
    const path = location.pathname.endsWith('/') ? location.pathname.slice(0, -1) : location.pathname;
    if (path !== '') return;
    const root = document.querySelector('#root');
    if (!root || !root.children.length) return;
    ensureNav();
    const tabs = findTabs();
    const current = document.querySelector('.maxi-live-stage');
    if (current) {
      if (tabs && current.nextElementSibling !== tabs) tabs.parentElement.insertBefore(current, tabs);
      else if (!tabs && current !== root.lastElementChild) root.append(current);
      current.classList.toggle('maxi-live-stage--feed', Boolean(tabs));
      if (!current.dataset.rendered) { current.dataset.rendered = '1'; render(current); }
      return;
    }
    const el = document.createRange().createContextualFragment(markup()).firstElementChild;
    if (tabs) { el.classList.add('maxi-live-stage--feed'); tabs.parentElement.insertBefore(el, tabs); }
    else root.append(el);
    el.dataset.rendered = '1';
    render(el);
    ['pointerenter', 'focusin'].forEach(eventName => el.addEventListener(eventName, () => { touched = true; clearInterval(timer); }, { once: true }));
    timer = setInterval(() => { if (!touched) { selected = (selected + 1) % streams.length; render(el); } }, 24000);
  }

  new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
