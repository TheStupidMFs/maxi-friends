// Keep React in charge of jobs, custom quotes and their original funding flows.
// Each Work page gets its own isolated instance of the same store as /shop/.
(()=>{
 let current
 function install(tabs){
  const page=tabs.parentElement
  const [jobs,offers,desk]=tabs.querySelectorAll('button')
  const [custom,post]=page.querySelectorAll('.scene-head .page-actions button')
  if(!desk||!post)return
  const banner=document.createElement('div')
  banner.className='work-banner'
  banner.innerHTML=`<div><small>MAXI FRIENDS</small><h1>Work</h1><p>Meet creators and plan projects in Inbox.</p>
    <div><button>Post a job</button><button>Share an offer</button></div></div><img alt="" src="/shop/dash.svg">`
  const panel=document.createElement('div')
  panel.className='work-offers'
  const root=panel.attachShadow({mode:'open'})
  root.innerHTML=`<link rel="stylesheet" href="/shop/shop.css?v=direct1">
   <button id="account" hidden></button><div id="notice" role="status"></div>
   <section id="browse"><input type="search" id="search" placeholder="Search offers or creators" aria-label="Search offers or creators">
   <div id="tabs" aria-label="Categories"></div><div class="grid" id="items">Loading offers…</div></section>
   <section id="desk" hidden></section>
   <dialog aria-labelledby="title"><button class="close" aria-label="Close" data-do="close">×</button><div id="detail"></div></dialog>`
  const link=document.createElement('link')
  link.rel='stylesheet';link.href='/shop/work.css?v=direct1'
  banner.append(link)
  tabs.before(banner)
  const notice=document.createElement('div')
  notice.className='work-direct'
  notice.innerHTML='<b>Deals are between members.</b> Agree on terms in chat and handle payments yourselves. Maxi Friends doesn’t hold funds or guarantee deals. <a href="/support/#safety">Safety tips</a>'
  tabs.after(notice,panel)
  page.classList.add('work-hub')
  offers.firstChild.textContent='Offers'
  // Retain the native desk button's text for the guest sign-in guard.
  desk.setAttribute('aria-label','My work')
  const [hire,sell]=banner.querySelectorAll('button')
  let active,store,lastRows
  const controls={
   openDesk(){desk.click()},
   custom(){offers.click();custom.click();requestAnimationFrame(()=>page.querySelector('form.editor')?.scrollIntoView({block:'nearest'}))},
   filterServices(category,search){
    let count=0
    const rows=page.querySelectorAll('.service-work-row')
    for(const row of rows){
     const show=['all','service'].includes(category)&&row.textContent.toLowerCase().includes(search)
     row.toggleAttribute('data-filtered',!show)
     if(show)count++
    }
    return count
   }
  }
  const ready=import('/shop/shop.js?v=direct1').then(({mountOffers})=>{
    if(!panel.isConnected)return
    store=mountOffers(root,controls)
    store.setDesk(active===desk)
    return store
  }).catch(()=>{
    root.querySelector('#items').textContent='Offers unavailable. Please reload the page.'
    sell.textContent='Offer a service'
    sell.onclick=()=>custom.click()
  })
  hire.onclick=()=>{jobs.click();post.click()}
  sell.onclick=async()=>{offers.click();(await ready)?.sell()}
  function update(){
   const editing=!!page.querySelector("form.editor")
   hire.disabled=editing;sell.disabled=editing
   const next=tabs.querySelector('.active')
   if(next!==active){
    active=next
    panel.hidden=active===jobs
    page.dataset.board=active===offers?'offers':active===desk?'desk':'jobs'
    for(const tab of [jobs,offers,desk])tab.setAttribute('aria-pressed',String(tab===active))
    store?.setDesk(active===desk)
    const url=new URL(location.href)
    if((initialized||!tab||active!==jobs)&&url.pathname.replace(/\/$/,'')==='/work'){
     if(active===jobs)url.searchParams.delete('tab')
     else url.searchParams.set('tab',page.dataset.board)
     if(active!==offers)url.searchParams.delete('item')
     history.replaceState(history.state,'',url)
    }
   }
   if(active===offers){
    const rows=page.querySelector('.work-results')
    if(rows!==lastRows){lastRows=rows;store?.syncServices()}
    const state=page.querySelector('.state-card')
    if(state)state.toggleAttribute('data-filtered',state.textContent.trim()==='No services are listed yet.')
   }
   const empty=page.querySelector('.state-card')
   if(active===jobs&&empty?.textContent.trim()==='No open shifts right now.'){
    empty.innerHTML='<strong>No open jobs yet</strong><span>Have a project in mind? Post a job or find a creator.</span><button>Browse offers →</button>'
    empty.querySelector('button').onclick=()=>offers.click()
   }
  }
  let initialized=false
  const tab=new URLSearchParams(location.search).get('tab')
  if(tab==='offers')offers.click()
  else if(tab==='desk')desk.click()
  return {tabs,update(){update();initialized=true}}
 }
 function mount(){
  const tabs=document.querySelector('.work-tabs')
  if(!tabs){current=null;return}
  if(tabs!==current?.tabs)current=install(tabs)
  current?.update()
 }
 new MutationObserver(mount).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']})
 mount()
})()
