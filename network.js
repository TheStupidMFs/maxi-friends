(() => {
  const endpoint='https://maxi-friends-beta.foolyonsol.workers.dev'
  const $ = s=>document.querySelector(s)
  const token=()=>localStorage.getItem('maxi.employee.session.v1')
  const esc=x=>String(x??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
  const api=async(path,body)=>{
    const session=token()
    // Leave room for slower connections when loading a shared conversation.
    const timeout=body?.clip?35000:!body && (path.startsWith('/floor/posts?postId=') || path.startsWith('/floor/comments?postId=')) ? 45000 : 10000
    const res=await fetch(endpoint+path,{method:body?'POST':'GET',headers:{...(token()?{Authorization:'Bearer '+token()}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(timeout)})
    window.MFAccount?.checkResponse(session,res)
    const data=await res.json()
    if(!res.ok||!data.success)throw Error(data.error||'Please try again.')
    return data
  }
  const login=()=>{
    if(window.maxiSignIn)return window.maxiSignIn()
    sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
    sessionStorage.setItem('maxi.guest.signin','1')
    location.assign('/')
  }
  const major='BTC ETH SOL USDC USDT ADA DOGE XRP BNB LINK DOT AVAX'.split(' ')
  const coin=s=>'/markets/?'+(major.includes(s.toUpperCase())?'asset=':'search=')+encodeURIComponent(s)
  const linkCoins=text=>esc(text).replace(/(^|[^\w$])\$([a-z0-9]{1,20})\b/gi,(_,space,s)=>space+'<a class="mf-tag" href="'+coin(s)+'">$'+s.toUpperCase()+'</a>')
  const icons={
    Brand:'M4 20l4-1L21 6l-3-3L5 16zM13 4H3v17h17v-9',
    Coffee:'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2',
    Seasons:'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 6 5 6m11-6h4q0 6-5 6M12 15v6m-5 0h10',
    Radar:'M12 12L20 4M15 3a9.5 9.5 0 1 0 6 6M12 7a5 5 0 1 0 5 5',
    Network:'M9 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M1 20v-2a5 5 0 0 1 10 0v2M21 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M13 20v-2a5 5 0 0 1 10 0v2',
    Membership:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 9h20M6 14h4m6 0h2',
    Me:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
    Boardroom:'M3 6h7l2 2h9v12H3zM8 12h8M8 16h5',
    Boiler:'M12 3C10 9 18 9 13 15Q9 13 9 9Q3 14 6 19C11 25 24 20 18 10Z',
    HQ:'M4 21V9L12 3L20 9V21H15V14H9V21Z',
    Floor:'M3 10L12 3L21 10V21H15V14H9V21H3Z',
    Live:'M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
    Studio:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8',
    Markets:'M3 17L10 10L14 14L21 6M15 6H21V12',
    Watchlist:'M12 3L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',
    Inbox:'M3 4H21V18H9L3 22ZM7 9H17M7 13H14',
    More:'M3 5h18M3 12h18M3 19h18'
  }
  function item(label,path,title=label){
    const active=path===location.pathname||path==='/markets/?watchlist=1'&&location.pathname==='/markets/'&&new URLSearchParams(location.search).get('watchlist')==='1'
    return `<${path?'a href="'+path+'"':'button type="button" data-more'} class="mf-item ${active?'selected':''}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[label]}"/></svg><span>${title}</span></${path?'a':'button'}>`
  }
  const primary=item('Floor','/')+item('Markets','/markets/')+item('Live','/live/')+item('Network','/district/')
  document.addEventListener('error',event=>{
    if(event.target.matches?.('.floor-post .post-avatar img'))event.target.classList.add('mf-offline')
  },true)
  document.addEventListener('load',event=>{
    if(event.target.matches?.('.floor-post .post-avatar img'))event.target.classList.remove('mf-offline')
  },true)
  const menu=document.createElement('dialog')
  menu.className='mf-menu'
  menu.setAttribute('aria-label','More destinations')
  const draw=path=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
  const serviceLinks='<a href="/support/">Help center</a><a href="/terms/">Terms</a><a href="/privacy/">Privacy</a><a href="/billing/">Billing</a>'
  if(/^\/(?:markets|c\/stuck|district|membership|desk|boardroom|boiler|seasons|community|shift|creator-studio)\/?$/.test(location.pathname))
    document.body.insertAdjacentHTML('beforeend','<nav class="mf-service-links" aria-label="Help and policies">'+serviceLinks+'</nav>')
  const destinations=[
    ['My profile','/profile',icons.Me],
    ['Brand Slots','/shift/#membership','M3 9l2-6h14l2 6q-2 5-6 1-3 4-6 0-4 4-6-1zM5 13v8h14v-8M10 21v-6h4v6'],
    ['The 2,222','/collection/','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
    ['Community Watch','/markets/#community-watch',icons.Radar],
    ['My Membership','/membership/',icons.Membership],
    ['MAXI Desk','/desk/','M3 4h18v16H3zM3 10h18M11 10v10'],
    ['MAXI Studio','/studio/record/',icons.Studio],
    ['The Floor','/',icons.Floor],
    ['Watch live','/live/',icons.Live],
    ['Clips','/live/#clips',icons.Live],
    ['Save a stream to Drive','/creator-studio/drive/',icons.Live],
    ['Billing & refunds','/billing/',icons.Membership],
    ['Help & support','/support/','M3 13v-2a9 9 0 0 1 18 0v5q0 5-6 5h-3M3 11h4v6H5q-2 0-2-2zM21 11h-4v6h3'],
    ['Messages','/inbox',icons.Inbox],
    ['Notifications','/alerts','M5 10a7 7 0 1 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 20q2 3 4 0'],
    ['Holder chat','/holder-chat','M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3'],
    ['My progress','/career',icons.Seasons],
    ['Calendar','/calendar','M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 14h1m4 0h1m-6 3h1'],
    ['Wallet & access','/wallet','M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14q0 2 2 2h15v-5m0-9v4m1 0h-5a2.5 2.5 0 0 0 0 5h5z'],
    ['MAXI Coffee','/coffee/',icons.Coffee],
    ['MAXI HQ','/shift/',icons.HQ],
    ['MAXI Bot','/shift/#bot','M12 3v4M4 7h16v12H4ZM8 12v2m8-2v2M1 11v4m22-4v4'],
    ['Handshakes','/district/?panel=handshakes','M2 8l6-4 4 1 5-1 5 4v7l-9 6L2 15Zm10-3-5 5q2 3 6-1l7 7m-5 1 2 2'],
    ['MAXI Wrapped','/community/#wrapped','M3 17V7m6 13V4m6 14V6m6 10V8'],
    ['MAXI Seasons','/seasons/',icons.Seasons],
    ['Maximalist','/maximalist/',icons.Seasons],
    ['Live audio','/seasons/#audio','M3 9v6m4-9v12m5-15v18m5-15v12m4-9v6'],
    ['Bounties','/seasons/#tasks',icons.Boardroom],
    ['MAXI Radar','/community/',icons.Radar],
    ['Circles','/community/#circles',icons.Network],
    ['Convictions','/community/#calls',icons.Markets],
    ['Project directory','/boardroom/',icons.Boardroom],
    ['Boiler Room','/boiler/',icons.Boiler],
    ['Markets','/markets/',icons.Markets],
    ['Network','/district/','M4 21V5h10v16M14 9h6v12M2 21h20M8 9h2M8 13h2'],
    ['Your activity','/district/#projects','M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l4 2'],
    ['Watchlist','/markets/?watchlist=1',icons.Watchlist],
    ['Radar alerts','/community/#alerts','M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 20q2 3 4 0'],
    ['Work','/work','M3 7h18v13H3zM9 7V4h6v3M3 11q9 5 18 0M12 13v2'],
    ['Find people','/quick-find','M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 7l-3 7-7 3 3-7z'],
    ['Teams','/teams','M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20a7 6 0 0 1 14 0M17 4a4 4 0 0 1 0 8m1 3q4 1 4 5'],
    ['Brand tools','/studio/','M4 20l4-1L21 6l-3-3L5 16zM13 4H3v17h17v-9'],
    ['Go live','/creator-studio/','M3 5h13v14H3zM16 10l6-4v12l-6-4M7 9l4 3-4 3z'],
    ['Terms of Service','/terms/','M5 3h10l4 4v14H5zM14 3v6h5M9 12h6m-6 4h4'],
    ['Privacy Policy','/privacy/','M12 2l9 4v5q-1 8-9 11-8-3-9-11V6zM8 12l3 3 5-6'],
    ['Follow us on X','https://x.com/maxifriendscom','M3 3h5l13 18h-5zM20 3l-7.1 8M4 21l7.2-8'],
  ]
  menu.innerHTML=`<form method="dialog"><h2 tabindex="-1" autofocus>Menu</h2><button aria-label="Close menu">${draw('M6 6l12 12M6 18L18 6')}</button></form>
    <nav aria-label="More destinations">${destinations.map(([name,path,icon])=>`<a href="${path}">${draw(icon)}${name}</a>`).join('')}</nav>
    <div class="gs-menu" role="group" aria-label="Community and activity">
      <button type="button" data-gs="pulse" data-value="">${draw('M2 12h5l3-9 4 18 3-9h5')}<span>Community Pulse</span></button>
      <button type="button" data-gs="mine" data-value="">${draw('M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l3 2')}<span>My activity</span></button>
    </div>`
  const xLink=menu.querySelector('a[href="https://x.com/maxifriendscom"]')
  xLink.target='_blank'
  xLink.rel='noopener noreferrer'
  const grip=menu.querySelector('form')
  let drag
  grip.addEventListener('pointerdown',e=>{
    if(e.target.closest('button')||!e.isPrimary||e.button!==0)return
    drag=e.clientY
    grip.setPointerCapture(e.pointerId)
  })
  grip.addEventListener('pointermove',e=>{
    if(drag!=null)menu.style.transform='translateY('+Math.max(0,e.clientY-drag)+'px)'
  })
  grip.addEventListener('lostpointercapture',()=>{drag=null;menu.style.transform=''})
  grip.addEventListener('pointerup',e=>{if(drag!=null&&e.clientY-drag>65)menu.close()})
  menu.addEventListener('close',()=>{drag=null;menu.style.transform=''})
  document.body.append(menu)
  // Some standalone pages load Gather in the script immediately after this one.
  function checkGather(){
    if(!document.querySelector('script[src^="/gather.js"]'))menu.querySelector('.gs-menu')?.remove()
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',checkGather,{once:true})
  else checkGather()
  // Keep guest sign-in in context even on pages outside the Floor app.
  document.addEventListener('click',event=>{
    const a=event.target.closest('a[href]')
    if(!a||token()||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||
       a.target==='_blank'||a.origin!==location.origin||!window.maxiSignIn)return
    if(!/^\/(inbox|holder-chat|profile|career|wallet|alerts|clock-in|creator-studio)(\/|$)/.test(a.pathname))return
    event.preventDefault()
    event.stopImmediatePropagation()
    if(menu.open)menu.close()
    sessionStorage.setItem('maxi.auth.return',a.pathname+a.search+a.hash)
    window.maxiSignIn()
  },true)
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-more]')){
      e.preventDefault()
      menu.querySelector('.mf-exit')?.remove()
      const session=token()
      if(session){
        const exit=document.createElement('button')
        exit.type='button'
        exit.className='mf-exit'
        exit.textContent='Sign out'
        exit.style.cssText='flex:none;width:auto;min-height:44px;margin:0 8px 0 auto;padding:0 12px;background:#fff0eb;color:#982f21;border-radius:14px;font:700 14px system-ui'
        exit.onclick=async()=>{
          if(exit.disabled||session!==token())return
          exit.disabled=true
          // A 401 here means we are already signed out. Avoid reopening sign-in.
          try{
            await fetch(endpoint+'/access/signout',{method:'POST',headers:{Authorization:'Bearer '+session,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(4000)})
          }catch{} // Always clear this device, even offline.
          if(session!==token())return
          if(window.MFAccount)return window.MFAccount.leave()
          localStorage.removeItem('maxi.employee.session.v1')
          location.replace('/')
        }
        grip.querySelector('[aria-label="Close menu"]').before(exit)
      }
      // Several destinations share one page. Highlight the specific view first.
      const links=[...menu.querySelectorAll('nav a')]
      const same=links.filter(a=>a.pathname.replace(/\/$/,'')===location.pathname.replace(/\/$/,''))
      const params=new URLSearchParams(location.search)
      const current=same.find(a=>a.search&&[...new URLSearchParams(a.search)].every(([k,v])=>params.get(k)===v))||
        same.find(a=>a.hash&&a.hash===location.hash.split('?')[0])||same.find(a=>!a.hash&&!a.search)
      for(const a of links){
        if(a===current)a.setAttribute('aria-current','page')
        else a.removeAttribute('aria-current')
      }
      menu.querySelectorAll('details').forEach(g=>g.open=!!current&&current.pathname!=='/'&&g.contains(current))
      menu.showModal()
      menu.scrollTop=0
    }
    const choice=e.target.closest('.mf-menu a')
    if(choice){
      menu.close()
      if(choice.getAttribute('href')==='/district/?panel=handshakes'&&$('.shake-inbox')&&
         !e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
        e.preventDefault()
        $('.shake-inbox').click()
      }
    }
    if(e.target===menu){
      const r=menu.getBoundingClientRect()
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)menu.close()
    }
  })
  let newsRead
  async function news(container,symbol=''){
    if(!container.isConnected)return
    clearTimeout(container.newsTimer)
    if(document.hidden){container.newsTimer=setTimeout(()=>news(container,symbol),60000);return}
    try{
      const route='/market/headlines'+(symbol?'?asset='+encodeURIComponent(symbol):'')
      if(!newsRead||route!==newsRead.route||Date.now()-newsRead.start>60000)newsRead={route,start:Date.now(),promise:api(route)}
      const {items,stale,updatedAt}=await newsRead.promise
      container.hidden=!items.length
      container.innerHTML='<strong>Headlines</strong>'+items.map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}<small>${esc(x.source)} · ${new Date(x.published).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small></a>`).join('')
      if(stale)container.querySelector('strong').textContent='Headlines · Delayed since '+new Date(updatedAt).toLocaleString()
      container.dispatchEvent(new CustomEvent('mf-headlines',{detail:{items,stale,updatedAt}}))
      container.newsTimer=setTimeout(()=>news(container,symbol),600000)
    }catch{
      newsRead=null
      container.hidden=true
      container.dispatchEvent(new CustomEvent('mf-headlines',{detail:{items:[],stale:true}}))
      container.newsTimer=setTimeout(()=>news(container,symbol),120000)
    }
  }
  async function alerts(button,id){
    let following=false, alerts=false
    if(token()){
      try{
        const data=await api('/stream/alerts?id='+id)
        if(data.mine){button.remove();return}
        following=data.following
        alerts=data.alerts
      }catch{button.textContent='Sign in for alerts';button.onclick=login;return}
    }
    function label(){button.textContent=alerts?'Live alerts on':following?'Notify me':'Follow + notify';button.setAttribute('aria-pressed',String(alerts))}
    label()
    button.onclick=async()=>{
      if(!token())return login()
      button.disabled=true
      try{
        const result=await api('/discovery/follow',{targetEmployeeId:id,following:true,notifications:!alerts})
        alerts=result.notifications
        following=result.following
        label()
      }catch{button.textContent='Retry alerts'}
      finally{button.disabled=false}
    }
  }
  // Only curated entries use symbols. DEX tokens always resolve by chain and contract.
  const marks={BTC:'btc-bitcoin',ETH:'eth-ethereum',SOL:'sol-solana',XRP:'xrp-xrp',USDC:'usdc-usd-coin',USDT:'usdt-tether',ADA:'ada-cardano',DOGE:'doge-dogecoin',BNB:'bnb-binance-coin',LINK:'link-chainlink',DOT:'dot-polkadot',AVAX:'avax-avalanche'}
  // Pinned listing artwork keyed by mint, so lookalike tickers never inherit it.
  const tokenLogos=new Map([
    ['solana:E3jahqz3Gk3Tc5wzwjzNxGUw2Rs3ZyVkXLwaCtsepump','/assets/tokens/stuck.jpg'],
    ['solana:FHzrKc8hyaTcozwESTwLeZvGrZRYdkXCZxAWB7kQNibT','/assets/tokens/yap.jpg']
  ])
  function coinImage(asset,trustSource=true){
    const label=Array.from(String(asset.symbol||'').replace(/[^\p{L}\p{N}]/gu,'')).slice(0,2).join('').toUpperCase()||'·'
    const mark='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#e9efff"/><text x="20" y="26" font-family="sans-serif" font-size="16" text-anchor="middle" font-weight="bold" fill="#1246b0">'+label+'</text></svg>')
    const key=asset.chainId&&asset.tokenAddress?asset.chainId+':'+asset.tokenAddress:tokenLogos.has(asset.assetKey)?asset.assetKey:''
    const known=!key&&Object.hasOwn(marks,asset.symbol)?'https://static.coinpaprika.com/coin/'+marks[asset.symbol]+'/logo.png':''
    const src=tokenLogos.get(key)||(trustSource&&/^https:\/\//i.test(asset.image||'')?asset.image:known)
    return `<img class="mf-token" alt="" width="32" height="32" data-mark="${mark}" style="background-image:url(${mark})!important;background-size:cover!important" loading="${['BTC','ETH','SOL'].includes(asset.symbol)?'eager':'lazy'}" decoding="async" referrerpolicy="no-referrer" data-key="${esc(key)}" data-fallback="${esc(known)}" data-text="${label}" src="${esc(src||mark)}">`
  }
  const iconRequests=new Map()
  async function recover(img){
    if(!img.matches?.('img.mf-token')||img.dataset.checked)return
    const d=img.dataset
    d.checked='1'
    const fail=()=>{
      img.onerror=null
      img.src=d.mark
    }
    let url=d.fallback
    if(d.key){
      if(!iconRequests.has(d.key))iconRequests.set(d.key,lookupIcon(d.key,img.src).catch(()=>''))
      url=await iconRequests.get(d.key)
    }
    if(!url||img.src===url)return fail()
    img.onerror=fail
    img.src=url
  }
  async function lookupIcon(key,failed){
    const [chain,token]=key.split(':')
    if(!/^[a-z0-9-]{1,32}$/.test(chain)||!/^[a-zA-Z0-9_-]{20,120}$/.test(token))return ''
    const {networkId,sameAddress}=await import('/markets/pools.js')
    const get=async path=>{
      const r=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
      if(!r.ok)throw Error()
      return r.json()
    }
    const pairs=await get('https://api.dexscreener.com/tokens/v1/'+chain+'/'+token).catch(()=>[])
    const image=pairs.find(p=>p.chainId===chain&&sameAddress(token,p.baseToken?.address)&&/^https:\/\//.test(p.info?.imageUrl))?.info.imageUrl
    if(image&&image!==failed)return image
    const meta=(await get('https://api.geckoterminal.com/api/v2/networks/'+networkId(chain)+'/tokens/'+token)).data?.attributes
    return sameAddress(token,meta?.address)&&/^https:\/\//.test(meta.image_url)&&!meta.image_url.includes('missing')?meta.image_url:''
  }
  document.addEventListener('error',e=>recover(e.target),true)
  document.addEventListener('load',e=>{const img=e.target
    if(!img.matches?.('img.mf-token'))return
    if(img.src===img.dataset.mark)recover(img)
    else img.style.removeProperty('background-image')},true)
  const controls=document.createElement('script')
  controls.src='/mobile.js?v=station1'
  controls.defer=true
  document.head.append(controls)
  const viewError=err=>err instanceof TypeError||err instanceof SyntaxError||err instanceof ReferenceError||err?.name==='AbortError'
    ? 'We couldn’t load this section. Check your connection and try again.' : err.message
  window.MF={viewError,coinImage,api,esc,login,coin,linkCoins,news,alerts,major,token}
  const motion=document.createElement('link')
  motion.rel='stylesheet';motion.href='/moments/moments.css?v=clock1'
  document.head.append(motion)
  import('/moments/events.js?v=clock1').catch(()=>{})
  const communityStyle=document.createElement('link')
  communityStyle.rel='stylesheet'
  communityStyle.href='/community/connect.css'
  document.head.append(communityStyle)
  import('/community/connect.js?v=clarity1').catch(()=>{})
  const identityStyle=document.createElement('link')
  identityStyle.rel='stylesheet'
  identityStyle.href='/seasons/identity.css'
  document.head.append(identityStyle)
  import('/seasons/connect.js?v=clarity1').catch(()=>{})
  if(document.getElementById('root')){
    const css=document.createElement('link');css.rel='stylesheet';css.href='/shift/connect.css'
    const app=document.createElement('script');app.src='/shift/connect.js?v=member5'
    document.head.append(css,app)
  }
  const topNav=$('nav[aria-label="Main navigation"]')
  if(topNav){
    topNav.parentElement.classList.add('social-header')
    topNav.querySelector('.active')?.setAttribute('aria-current','page')
  }
  function mount(){
    const dock=$('.mobile-dock,.market-mobile-nav,.live-mobile-nav')
    if(dock&&!$('.mf-bottom')){
      const bar=document.createElement('nav')
      bar.className='mf-bottom'
      bar.setAttribute('aria-label','Main menu')
      bar.innerHTML=primary+item('More','','Menu')
      const tab=({'/boardroom/':'/district/','/creator-studio/':'/live/','/boiler/':'/'})[location.pathname]
      if(tab)bar.querySelector('[href="'+tab+'"]')?.classList.add('selected')
      bar.querySelector('.selected')?.setAttribute('aria-current','page')
      document.body.append(bar)
    }
    if(!dock)$('.mf-bottom')?.remove()
    const nav=$('.primary-nav')
    if(nav?.querySelector('a[href="/profile"]')&&!nav.querySelector('.mf-extra')){
      const extra=document.createElement('div')
      extra.className='mf-extra'
      extra.innerHTML=item('Watchlist','/markets/?watchlist=1')+
        '<div class="nav-section">Connect</div>'+
        item('Network','/district/','Network')+
        item('Inbox','/inbox','Messages')+
        item('Boardroom','/boardroom/','Project directory')+
        '<div class="nav-section">Create</div>'+
        item('Studio','/studio/record/','MAXI Studio')+
        item('Brand','/studio/','Brand tools')+
        item('Live','/creator-studio/','Go live')+
        item('Boiler','/boiler/','Boiler Room')+
        '<div class="nav-section">Manage</div>'+
        item('Membership','/membership/','My Membership')+
        item('Markets','/desk/','MAXI Desk')+
        item('More','','Menu')
      if(!nav.querySelector('.mf-discover'))nav.insertAdjacentHTML('afterbegin','<div class="nav-section mf-discover">Discover</div>')
      nav.querySelector('a[href="/profile"]').after(extra)
      extra.querySelector('[href="/boiler/"]').title='Boiler Room · Pitch an idea or give feedback'
      extra.querySelector('[href="/boardroom/"]').title='Boardroom · Browse projects and request introductions'
      const sidebar=nav.closest('.sidebar')
      const labels={
        '/':'The Floor','/profile':'My profile','/alerts':'Notifications','/holder-chat':'Holder chat',
        '/career':'My progress','/calendar':'Calendar','/wallet':'Wallet & access'
      }
      for(const [href,label] of Object.entries(labels)){
        const text=sidebar.querySelector('a[href="'+href+'"] span')
        if(text)text.textContent=label
      }
      const heading=sidebar.querySelector('.utility-label')
      if(heading)heading.textContent='Account shortcuts'
      nav.setAttribute('aria-label','Browse Maxi Friends')
      sidebar.querySelector('.utility-nav')?.setAttribute('aria-label','My account')
      const clock=sidebar.querySelector('.clock-button')
      if(clock?.lastChild?.nodeType===3)clock.lastChild.textContent=' Time clock'
      for(const el of nav.querySelectorAll('.mf-extra .mf-item')){
        el.setAttribute('aria-label',el.textContent)
      }
    }
    const network=nav?.querySelector('.mf-extra [href="/district/"]')
    if(network&&/^\/(work|teams|quick-find)(?:\/|$)/.test(location.pathname)){
      network.classList.add('selected')
      network.setAttribute('aria-current','location')
    }
    const messages=nav?.querySelector('.mf-extra [href="/inbox"]')
    if(messages){
      const on=/^\/inbox(?:\/|$)/.test(location.pathname)
      messages.classList.toggle('selected',on)
      if(on)messages.setAttribute('aria-current','page')
      else messages.removeAttribute('aria-current')
    }
    const sign=$('.guest-create')
    if(sign&&sign.textContent!=='Sign in')sign.textContent='Sign in'
    const rail=$('.discovery-rail')
    // Market Pulse also renders a footer, including on every price refresh.
    const footer=rail?.querySelector(':scope > footer')
    if(footer&&!footer.querySelector('.mf-official-x')){
      const follow=xLink.cloneNode(true)
      follow.className='mf-official-x'
      follow.textContent='Follow @maxifriendscom on X'
      follow.style.cssText='display:block;margin:8px 0;color:#164ac6;font-weight:bold;font-size:13px'
      footer.append(follow)
      footer.insertAdjacentHTML('beforeend','<div class="mf-service-links" role="navigation" aria-label="Help and policies">'+serviceLinks+'</div>')
    }
    if(rail&&!rail.querySelector('.mf-discovery')){
      if(!$('link[href^="/floor-rail.css"]')){
        const stylesheet=document.createElement('link')
        stylesheet.rel='stylesheet'
        stylesheet.href='/floor-rail.css?v=1'
        document.head.append(stylesheet)
      }
      const zone=document.createElement('section')
      zone.className='mf-discovery'
      zone.innerHTML='<div class="mf-saved"></div><div class="mf-interest"></div><div class="mf-news">Loading headlines…</div>'
      const filters=document.createElement('div')
      filters.className='floor-filters'
      filters.setAttribute('role','group')
      filters.setAttribute('aria-label','Filter sidebar')
      filters.innerHTML=['All','Markets','News','People'].map(label=>
        `<button type="button" aria-pressed="${label==='All'}">${label}</button>`).join('')
      filters.onclick=e=>{
        const button=e.target.closest('button')
        if(!button)return
        rail.dataset.section=button.textContent
        for(const option of filters.children)option.setAttribute('aria-pressed',String(option===button))
      }
      rail.prepend(filters,zone)
      const feed=zone.querySelector('.mf-news')
      feed.addEventListener('mf-headlines',({detail})=>{
        if(detail.items.length)return
        feed.hidden=false
        feed.innerHTML='<strong>Headlines</strong><p role="status">No headlines available. Checking again soon.</p>'
      })
      news(feed)
      const interest=zone.querySelector('.mf-interest')
      api('/market/trends').then(data=>{
        if(!data.trends?.length)return
        const rows=data.trends.slice(0,4)
        const maxPosts=Math.max(1,...rows.map(x=>Number(x.postCount)))
        interest.innerHTML='<strong>On the Floor</strong>'+rows.map(x=>{
          const posts=Number(x.postCount)
          return `<a href="${coin(x.symbol)}"><b>${coinImage(x)}$${esc(x.symbol)}</b><span>${posts} ${posts===1?'post':'posts'} · ${Number(x.watcherCount)} watching</span><i aria-hidden="true" style="--share:${100*posts/maxPosts}%"></i></a>`
        }).join('')
      }).catch(()=>{})
    }
    // Community shortcuts can be inserted before the saved list.
    const saved=rail?.querySelector('.mf-saved')
    if(saved&&railSessions.get(saved)!==token()){
      const identity=token()
      railSessions.set(saved,identity)
      saved.replaceChildren()
      if(!identity)delete window.mfStarred
      if(identity){
        const stars=api('/market/watchlist')
        window.mfStarred=stars.then(d=>d.items||[]).catch(()=>[])
        stars.then(({items})=>{
          if(!items?.length||token()!==identity||!saved.isConnected)return
          saved.innerHTML='<header><strong>My watchlist</strong><a href="/markets/">Markets</a></header><div>'+items.slice(0,6).map(x=>`<a href="${x.chainId?'/markets/?dex='+encodeURIComponent(x.assetKey):coin(x.symbol)}">${coinImage(x)}$${esc(x.symbol)}</a>`).join('')+'</div>'
        }).catch(()=>{})
      }
    }
    if($('.floor-main')&&!$('link[href^="/floor.css"]')){
      const css=document.createElement('link')
      css.rel='stylesheet';css.href='/floor.css?v=f1';document.head.append(css)
      if(!$('link[href^="/bell.css"]')){const theme=document.createElement('link');theme.rel='stylesheet';theme.href='/bell.css?v=opening1';document.head.append(theme);import('/bell.js?v=day1')}
      import('/floor.js?v=bell10').catch(()=>css.remove())
    }
    const feed=$('.feed')
    if(feed){
      for(const post of feed.querySelectorAll('.floor-post:not([data-market-ready])')){
        const p=post.querySelector('p')
        post.dataset.marketReady='1'
        if(!p||!p.textContent.includes('$'))continue
        const text=p.textContent
        // Keep verified clip credits and cross-post destinations intact.
        for(const child of [...p.childNodes]){
          if(child.nodeType!==3||!child.data.includes('$'))continue
          const fragment=document.createElement('template')
          fragment.innerHTML=linkCoins(child.data)
          child.replaceWith(fragment.content)
        }
        const symbol=text.match(/(?:^|\W)\$([a-z0-9]{1,20})\b/i)?.[1]?.toUpperCase()
        if(!major.includes(symbol))continue
        const el=document.createElement('a')
        el.className='mf-post-coin'
        el.href=coin(symbol)
        el.textContent='See $'+symbol+' conversation'
        p.after(el)
        if(!window.mfQuotes)window.mfQuotes=api('/market/assets').catch(()=>null)
        window.mfQuotes.then(d=>{
          const asset=d?.assets?.find(a=>a.symbol===symbol)
          if(!asset)return
          const vals=(asset.sparkline||[]).filter(Number.isFinite)
          const min=Math.min(...vals),delta=Math.max(...vals)-min||1
          const path=vals.map((n,i)=>[i*110/(vals.length-1),28-25*(n-min)/delta].join(',')).join(' ')
          el.innerHTML=`<b>$${symbol}</b><span>${Number(asset.priceUsd).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:4})}</span>${vals.length>1?'<svg viewBox="0 0 110 30" aria-label="Seven days"><polyline points="'+path+'"/></svg>':''}<small>${d.stale?'Delayed · ':''}${new Date(d.updatedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</small>`
        })
      }
      const target=new URLSearchParams(location.search).get('post')
      if(/^\d+$/.test(target)){
        const match=feed.querySelector('[data-post="'+target+'"]')
        if(match&&!match.dataset.focused){match.dataset.focused='1';match.scrollIntoView({block:'center'})}
      }
    }
    const composer=$('.composer textarea')
    const query=new URLSearchParams(location.search)
    const draft=query.get('discuss')||''
    if(composer&&!composer.value&&!composer.dataset.seeded&&/^[A-Z0-9]{1,20}$/.test(draft)){
      composer.dataset.seeded='1'
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(composer,'$'+draft+' ')
      composer.dispatchEvent(new Event('input',{bubbles:true}))
      composer.focus()
    }
  }
  // Listen across route changes without attaching handlers to each new menu.
  let sidebarIdle
  document.addEventListener('scroll',({target})=>{
    if(!target.matches?.('.parity-shell .sidebar'))return
    target.classList.add('sidebar-scrolling')
    clearTimeout(sidebarIdle)
    sidebarIdle=setTimeout(()=>target.classList.remove('sidebar-scrolling'),650)
  },{capture:true,passive:true})
  const railSessions=new WeakMap()
  let pending=false,firstFloor=location.pathname==='/'
  new MutationObserver(()=>{
    if(firstFloor&&$('.floor-page')&&$('.discovery-rail')){
      firstFloor=false
      mount()
    }else if(!pending){
      pending=true
      requestAnimationFrame(()=>{pending=false;mount()})
    }
  }).observe(document.body,{childList:true,subtree:true})
  mount()
})()

// Retire preview state in this tab without affecting sign-in or member preferences.
;(() => {
  try {
    sessionStorage.removeItem('mf.private.guide.tab')
    for (const suffix of ['', '.pins', '.guide', '.quiet']) sessionStorage.removeItem('mf.preview.1'+suffix)
  } catch {}
})()
