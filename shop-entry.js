(()=>{
 const mount=()=>{
   const tabs=document.querySelector('.work-tabs')
   if(!tabs||tabs.parentElement.querySelector('.mf-shop-entry'))return
   const link=document.createElement('a')
   link.className='mf-shop-entry'
   link.href='/shop/'
   link.innerHTML='<b>Marketplace ↗</b><span>Guides, sessions &amp; skill swaps</span>'
   link.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:14px 16px;border-radius:14px;margin:12px 0;background:#102045;color:white;text-decoration:none;font:13px Arial'
   link.firstChild.style.cssText='font-size:16px;color:#ffdb37'
   tabs.before(link)
 }
 new MutationObserver(mount).observe(document.body,{childList:true,subtree:true})
 mount()
})()
