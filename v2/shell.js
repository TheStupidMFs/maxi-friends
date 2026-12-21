// Use the site's menu, routing and account handlers. Never copy session data into the shell.
const routes = [['/','Floor'],['/markets/','Markets'],['/live/','Live'],['/district/','Network'],['/merch/','Shop']]
function links(nav){
  for(const [href,name] of routes){
    const a=document.createElement('a')
    a.href=href
    a.textContent=name
    nav.append(a)
  }
}
function mount(){
  const top=document.querySelector('.topbar,.social-header')
  if(top && !top.querySelector('.two-menu')){
    const existing=top.querySelector('nav[aria-label="Main navigation"]')
    if(existing){
      const shop=document.createElement('a')
      shop.href='/merch/'
      shop.textContent='Shop'
      existing.insertBefore(shop,existing.querySelector('[data-more]'))
    }else{
      const nav=document.createElement('nav')
      nav.className='two-nav'
      nav.setAttribute('aria-label','Main navigation')
      links(nav)
      top.querySelector('.global-search')?.before(nav)
    }
    const button=document.createElement('button')
    button.type='button'
    button.className='two-menu'
    button.setAttribute('aria-label','Dashboard and menu')
    button.setAttribute('aria-haspopup','dialog')
    button.dataset.more=''
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>'
    top.append(button)
  }
  const floor=document.querySelector('.floor-main')
  if(floor && !floor.parentElement.querySelector('.two-title')){
    const h=document.createElement('h1')
    h.className='two-title'
    h.textContent='The Floor'
    floor.before(h)
  }
  const entry=document.querySelector('.mf-entry')
  if(entry&&!entry.querySelector('.two-login')&&window.maxiSignIn){
    const sign=document.createElement('button')
    sign.className='two-login'
    sign.type='button'
    sign.textContent='More sign-in options'
    sign.onclick=()=>window.maxiSignIn()
    entry.querySelector('.mf-enter')?.after(sign)
  }
  for(const a of document.querySelectorAll('.two-nav a')){
    if(a.pathname===location.pathname)a.setAttribute('aria-current','page')
    else if(a.hasAttribute('aria-current'))a.removeAttribute('aria-current')
  }
}
if(document.body.classList.contains('merch-shop')){
  const nav=document.createElement('nav')
  nav.className='two-nav two-store'
  nav.setAttribute('aria-label','Main navigation')
  links(nav)
  document.body.prepend(nav)
}
mount()
const root=document.querySelector('#root')
if(root){
  let frame=0
  new MutationObserver(records=>{
    if(frame||!records.some(r=>r.target===root||[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('.topbar,.floor-main,.mf-entry,.main-column')||n.querySelector('.topbar,.floor-main,.mf-entry')))))return
    frame=requestAnimationFrame(()=>{frame=0;mount()})
  }).observe(root,{childList:true,subtree:true})
  window.addEventListener('popstate',mount)
  window.addEventListener('load',mount,{once:true})
}
