// Keep native Floor navigation and route-specific tools intact.
// Shared by both the Floor shell and standalone pages. Theme is independent
// of the Morning, Afternoon and Night artwork on the rooftop.
import('/appearance.js?v=nav3').catch(()=>{})
;(()=>{
 const el=(tag,cls,html='')=>{const n=document.createElement(tag);n.className=cls;n.innerHTML=html;return n}
 const icon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
 const toggle=()=>el('button','mx-fold',icon('M3 4h18v16H3zM10 4v16'))
 const doc=document.documentElement,app=document.getElementById('root')
 let compact=false
 try{compact=localStorage.getItem('maxi.compactNav')==='1'}catch{}
 function mode(){
  doc.classList.toggle('mx-small',compact)
  for(const b of document.querySelectorAll('.mx-fold')){
   b.title=compact?'Expand sidebar':'Collapse sidebar'
   b.setAttribute('aria-label',b.title)
   b.setAttribute('aria-expanded',String(!compact))
   b.onclick=()=>{compact=!compact;mode();try{localStorage.setItem('maxi.compactNav',compact?'1':'0')}catch{}}
  }
 }
 if(app){
  function mount(){
   const side=app.querySelector('.sidebar')
   if(!side)return
   if(side.querySelector('.mx-fold')){for(const a of side.querySelectorAll('a:not([title]),button:not([title])'))if(a.textContent.trim())a.title=a.textContent.trim();return}
   side.prepend(toggle())
   for(const a of side.querySelectorAll('a,button'))if(!a.title&&a.textContent.trim())a.title=a.textContent.trim()
   mode()
  }
  new MutationObserver(mount).observe(app,{subtree:true,childList:true})
  mount();return
 }
 const path=location.pathname.replace(/\/$/,'')||'/'
 const aux=['/terms','/billing','/support','/privacy','/coffee','/creator-studio/drive'].includes(path)
 const side=el('div','mx-side')
 const logo=el('div','mx-logo','<a href="/" aria-label="The Floor"><img src="/assets/maxi-wordmark.svg" alt="MAXI"></a>')
 logo.append(toggle());side.append(logo)
 const paths=[
  ['Discover'],['The Floor','/','M3 10l9-7 9 7v11h-6v-7H9v7H3z'],['Markets','/markets/','M3 18l7-8 4 4 7-9m-6 0h6v6'],['Live streams','/live/','M5 5q-6 7 0 14M19 5q6 7 0 14M8 8q-3 4 0 8m8-8q3 4 0 8M11 12h2'],['Watchlist','/markets/?watchlist=1','M12 3l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z'],
  ['Connect'],['Network','/district/','M12 21v-2a5 5 0 0 0-10 0v2M7 4a4 4 0 1 0 .01 0M16 5a4 4 0 0 1 0 8m1 2q5 0 5 6'],['Messages','/inbox','M3 4h18v14H8l-5 4zM7 9h10M7 13h6'],['Project directory','/boardroom/','M3 5h7l3 3h8v12H3zM7 13h9M7 16h5'],
  ['Create'],['MAXI Studio','/studio/record/','M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8'],['Brand tools','/studio/','M13 4H3v17h17V11M9 15l1-4L20 1l3 3-10 10z'],['Go live','/creator-studio/','M2 5h13v14H2zM15 10l7-4v12l-7-4z'],['Boiler Room','/boiler/','M12 2q1 6-4 10l-2-3q-7 13 6 13T12 2z'],
  ['Manage'],['My Membership','/membership/','M2 5h20v14H2zM2 10h20M6 15h5'],['MAXI Desk','/desk/','M3 4h18v16H3zM3 10h18M11 10v10'],['My profile','/profile','M12 3a5 5 0 1 0 .01 0M3 21a9 7 0 0 1 18 0'],['Menu','','M3 5h18M3 12h18M3 19h18'],
  ['Account shortcuts'],['Notifications','/alerts','M5 10a7 7 0 1 1 14 0v4l2 3H3l2-3zM10 21h4'],['MAXI HQ','/shift/','M4 21V4h16v17M2 21h20M9 8h6M9 12h6M10 21v-5h4v5'],['Calendar','/calendar','M3 6h18v15H3zM8 3v6M16 3v6M3 11h18'],['Wallet & access','/wallet','M3 5h17v15H3zM20 10h-6v5h6']
 ]
 // Standalone tools without the shared sidebar still get the full game link.
 if(!document.querySelector('script[src^="/together.js"]')){
  paths.splice(paths.findIndex(([label])=>label==='Connect'),0,
   ['Arcade','/maximalist/','M7 5h10q3 0 4 5l1 6q0 5-4 2l-3-3H9l-3 3q-4 3-4-2l1-6q1-5 4-5ZM6 10h4M8 8v4m7-1h.2m2-2h.2'])
 }
 const nav=el('div','mx-links')
 const active=path==='/markets'&&new URLSearchParams(location.search).get('watchlist')==='1'?'/markets/?watchlist=1':path.startsWith('/c/')?'/markets/':path+'/'
 for(const [label,url,d] of paths){
  if(!d){nav.append(el('div','mx-label',label));continue}
  const n=el(url?'a':'button','mx-link',icon(d)+'<span>'+label+'</span>')
  if(url)n.href=url
  else n.dataset.more=''
  n.title=label;n.setAttribute('aria-label',label)
  if(url===active||url===path)n.setAttribute('aria-current','page')
  nav.append(n)
 }
 side.setAttribute('role','navigation');side.setAttribute('aria-label','Browse Maxi Friends')
 side.append(nav);document.body.append(side)
 const back=el('button','mx-back',icon('M14 5l-7 7 7 7'))
 back.setAttribute('aria-label','Back')
 back.onclick=()=>{
  const hist=window.navigation,prev=hist?.entries()[hist.currentEntry.index-1]
  if(prev?.url&&new URL(prev.url).origin===location.origin||!hist&&document.referrer.startsWith(location.origin+'/')&&history.length>1)history.back()
  else location.assign(path==='/district'&&location.hash?'/district/':'/')
 }
 const header=document.querySelector('body>header')
 const bar=header?.querySelector('[aria-label="Main navigation"]')
 const top=el('div','mx-top')
 top.append(back)
 const search=el('form','mx-search',icon('M10 3a7 7 0 1 0 .01 0M15 15l6 6')+'<input type="search" maxlength="60" aria-label="Search Network" placeholder="Search people, skills, jobs or projects">')
 search.onsubmit=e=>{e.preventDefault();location.assign('/district/#discover?q='+encodeURIComponent(search.querySelector('input').value.trim()))}
 if(path!=='/district')top.append(search)
 else top.append(el('strong','mx-title','Network'))
 const bell=nav.querySelector('[href="/alerts"]').cloneNode(true)
 top.append(bell)
 if(bar){bar.before(top);bar.classList.add('mx-replaced');header.classList.add('mx-headerbar')}
 else if(header&&path.startsWith('/studio')){
  header.prepend(back)
 }else document.body.prepend(top)
 if(!aux&&!document.querySelector('.live-mobile-nav,.market-mobile-nav,.mobile-dock')){
  document.body.append(el('div','live-mobile-nav'))
 }
 if(aux){
  const dock=el('div','mx-dock')
  for(const href of ['/','/markets/','/live/','/district/','']){
   const a=nav.querySelector(href?'[href="'+href+'"]':'button').cloneNode(true)
   if(href==='/live/')a.querySelector('span').textContent='Live'
   dock.append(a)
  }
  const drawer=el('dialog','mx-drawer','<button class="mx-close">Close</button>')
  drawer.append(nav.cloneNode(true));drawer.querySelector('[data-more]').remove()
  drawer.querySelector('button').onclick=()=>drawer.close()
  dock.querySelector('button').onclick=nav.querySelector('button').onclick=()=>drawer.showModal()
  document.body.append(drawer,dock)
 }
 doc.classList.add('mx-page-nav');mode()
})()
