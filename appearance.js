// A device preference shared by guest and member screens. The Floor's
// rooftop scene has a separate setting and is deliberately left alone.
const key='maxi.appearance.v1'
const modes=['light','dark','system']
const labels={light:'Light',dark:'Dark',system:'System'}
export function themeChoice(value){
  return modes.includes(value)?value:'light'
}
export function themeFor(choice,systemDark){
  return choice==='dark'||(choice==='system'&&systemDark)?'dark':'light'
}
function setup(){
  const html=document.documentElement
  const preferred=matchMedia('(prefers-color-scheme: dark)')
  const browserColor=document.querySelector('meta[name="theme-color"]')
  const originalColor=browserColor?.content
  if (!document.querySelector('link[data-mf-palette]')) {
  const css=document.createElement('link')
  css.rel='stylesheet'
  css.href='/appearance.css?v=nav3'
  document.head.append(css)
  }

  const icon=path=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>'
  const glyph={
    dark:icon('M20.9 13A9 9 0 1 1 11 3a7 7 0 0 0 9.9 10Z'),
    light:icon('M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1'),
    system:icon('M3 4h18v13H3zM12 17v3M8 20h8')
  }
  const read=()=>{try{return themeChoice(localStorage.getItem(key))}catch{return 'light'}}
  let choice=read()
  const panel=document.createElement('dialog')
  panel.id='maxi-appearance'
  panel.setAttribute('aria-labelledby','maxi-appearance-title')
  panel.innerHTML='<div><strong id="maxi-appearance-title">Appearance</strong><button type="button" aria-label="Close appearance">'+icon('M6 6l12 12M6 18 18 6')+'</button></div>'+
    '<p>Choose a theme for this browser. System follows your device.</p><div role="group" aria-label="Website theme">'+
    modes.map(mode=>'<button type="button" data-pick="'+mode+'">'+glyph[mode]+labels[mode]+'</button>').join('')+'</div>'
  document.body.append(panel)
  const quick=document.createElement('button'),row=document.createElement('button')
  quick.className='mf-theme-quick'
  row.className='mf-theme-row'
  for(const button of [quick,row]){
    button.type='button'
    button.setAttribute('aria-haspopup','dialog')
    button.setAttribute('aria-controls',panel.id)
    button.onclick=()=>{
      panel.showModal()
      panel.querySelector('[aria-pressed="true"]').focus()
    }
  }
  function apply(value){
    choice=themeChoice(value)
    const theme=themeFor(choice,preferred.matches)
    const changed=html.dataset.maxiTheme!==theme
    html.dataset.maxiTheme=theme
    if(browserColor)browserColor.content=theme==='dark'?'#101a2b':originalColor
    quick.title='Appearance · '+labels[choice]
    quick.setAttribute('aria-label',quick.title)
    quick.innerHTML=glyph[theme==='dark'?'light':'dark']
    row.innerHTML=glyph[theme]+'Appearance <span>'+labels[choice]+' ›</span>'
    for(const b of panel.querySelectorAll('[data-pick]'))b.setAttribute('aria-pressed',String(choice===b.dataset.pick))
    if(changed)window.dispatchEvent(new CustomEvent('maxi:theme',{detail:{theme}}))
  }
  panel.onclick=event=>{
    const button=event.target.closest('button')
    if(!button)return
    if(button.dataset.pick){
      apply(button.dataset.pick)
      try{localStorage.setItem(key,choice)}catch{}
    }
    panel.close()
  }
  preferred.addEventListener('change',()=>{if(choice==='system')apply(choice)})
  window.addEventListener('storage',event=>{
    if(event.key===key||event.key===null)apply(read())
  })
  apply(choice)
  // Look up the visible destination on activation. Client-side navigation
  // replaces the page, and several routes already use hashes for state.
  const skip=document.createElement('button')
  skip.type='button'
  skip.className='mf-skip'
  skip.textContent='Jump to main content'
  skip.onclick=()=>{
    const visible=selector=>Array.from(document.querySelectorAll(selector)).find(n=>n.getClientRects().length&&!n.closest('[inert]'))
    const target=visible('main.main-column .desktop-page')||visible('main,[role=main]')
    if(!target)return
    if(!target.hasAttribute('tabindex')){
      target.tabIndex=-1
      target.addEventListener('blur',()=>target.removeAttribute('tabindex'),{once:true})
    }
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'start',behavior:'instant'})
  }
  function attach(){
    if(!skip.isConnected&&document.querySelector('main,[role=main]'))document.body.prepend(skip)
    if(!quick.isConnected){
      const search=document.querySelector('.topbar > .global-search, .social-header > .global-search, .mx-top .mx-search')
      if(search)search.after(quick)
      else if(document.querySelector('.mx-top'))document.querySelector('.mx-top').append(quick)
      else if(document.querySelector('body>header>strong'))document.querySelector('body>header>strong').after(quick)
      else if (document.querySelector('.mx-side .mx-logo,.sidebar .tf-nav')) document.querySelector('.mx-side .mx-logo,.sidebar .tf-nav').after(quick)
      else document.querySelector('body > header nav,body > header.mast > div')?.append(quick)
    }
    if(!row.isConnected){
      const menu=document.querySelector('dialog.mf-menu,dialog.mx-drawer')
      if(menu){
        const first=menu.querySelector('.tf-links,nav,.mx-links')
        if(first)first.before(row)
        else menu.append(row)
      }
    }
  }
  // The Floor replaces its header during client-side navigation. Observe
  // structural changes only there, never the chart mutations or video player.
  const app=document.getElementById('root')
  if(app)new MutationObserver(attach).observe(app,{childList:true,subtree:true})
  if(document.readyState!=='complete')window.addEventListener('load',attach,{once:true})
  attach()
}
if(typeof document!=='undefined')setup()
