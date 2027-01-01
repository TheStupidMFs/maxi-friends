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
  content.innerHTML=`<style>
   :host {display:block;min-width:0;margin:12px 0;container-type:inline-size;font:15px/1.35 system-ui,sans-serif}
   section {
    display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;
    padding:9px 14px;border:1px solid var(--mf-stroke,#e2ca67);border-left:5px solid #ffce2e;
    border-radius:16px;background:var(--mf-surface,#fff5c8);color:var(--mf-title,#172140)
   }
   small {color:var(--mf-caption,#655010);font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
   a {display:flex;align-items:center;min-height:44px;text-decoration:none;color:var(--mf-action,#1a40b5);font-size:14px;font-weight:700}
   a:hover {text-decoration:underline}
   a:focus-visible {outline:3px solid var(--mf-focus,currentColor);outline-offset:2px;border-radius:6px}
   a:first-child {display:grid;grid-template-columns:minmax(0,1fr);font-size:16px;color:inherit}
   a :is(small,div) {overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
   span {font-size:14px;font-weight:500;color:var(--mf-caption,#364768)}
   @container (max-width:360px) {
    section {gap:8px;padding:8px 10px}
    a:last-child {font-size:13px;line-height:1.25;max-width:5em;text-align:center;justify-content:center}
    small {font-size:10px;letter-spacing:.01em}
   }
  </style>`+'<section><a href="'+mf.esc(destination?.url||'/people/'+c.id)+'"><small>Promoted · '+mf.esc(destination?.key?.split('/')[0]||'Creator spotlight')+'</small><div>'+mf.esc(destination?.label||c.name||'')+' <span>@'+mf.esc(c.handle)+'</span></div></a><a href="/bucks/#promote">Promote yours</a></section>'
  slot.replaceChildren(host)
  slot.hidden=false
  setTimeout(clear,Math.min(86400000,c.expires-Date.now()))
 }).catch(clear)
})()
