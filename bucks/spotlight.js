(() => {
 const slot=document.querySelector('[data-maxi-promo]')
 const mf=window.MF, session=mf?.token()
 if(!session||!slot)return
 const clear=()=>{slot.hidden=true;slot.replaceChildren()}
 addEventListener('storage',()=>{if(mf.token()!==session)clear()})
 addEventListener('pagehide',clear)
 // One read per visit. No impression tracking, automatic refresh or messages.
 mf.api('/shift/bucks?view=spotlight').then(({creator:c,destination})=>{
  if(!c||!Number.isSafeInteger(c.id)||c.expires<=Date.now()||mf.token()!==session)return
  const host=document.createElement('div')
  const content=host.attachShadow({mode:'open'})
  content.innerHTML='<style>:host{display:block;margin:15px 0;min-width:0;font:15px/1.35 system-ui}section{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;padding:14px 16px;background:#fff5c8;border:1px solid #e2ca67;color:#172140;border-radius:16px}small{display:block;color:#655010;font-size:11px;font-weight:850;letter-spacing:.06em;text-transform:uppercase}a{display:flex;align-items:center;min-height:44px;text-decoration:none;color:#1a40b5;font-size:14px;font-weight:700}a:hover{text-decoration:underline}a:first-child{display:grid;flex:1 1 180px;min-width:0;overflow-wrap:anywhere;font-size:16px;color:#172140}span{font-size:14px;font-weight:500}</style><section><a href="'+mf.esc(destination?.url||'/people/'+c.id)+'"><small>Promoted · '+mf.esc(destination?.key?.split('/')[0]||'Creator spotlight')+'</small><div>'+mf.esc(destination?.label||c.name||'')+' <span>@'+mf.esc(c.handle)+'</span></div></a><a href="/bucks/#promote">Promote yours</a></section>'
  slot.replaceChildren(host)
  slot.hidden=false
  setTimeout(clear,Math.min(86400000,c.expires-Date.now()))
 }).catch(clear)
})()
