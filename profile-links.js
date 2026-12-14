// Use only IDs supplied by the owning record. Display names need not be unique.
(() => {
  const avatars = '.chat-message a img,.stream-avatar img,.creator-photo img,.post-avatar img,.mf-author img,.person-row img,.rail-person img,.team-person img,.comment-list article a img,.maxi-live-meta a img,.profile-chip img,.top-profile img,.profile-peek-person img'
  function fallback(img) {
    if (!img.matches(avatars) || img.dataset.fallback === img.src) return
    const owner = img.closest('a,button,article')
    const label = (img.alt || owner?.querySelector('b,strong')?.textContent || '').replace(/['’]s profile$/i,'').trim()
    const initials = label.split(/\s+/).map(s=>Array.from(s)[0]).join('').replace(/[^\p{L}\p{N}]/gu,'').slice(0,2).toUpperCase()
    const src = initials ? 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="#1539d1"/><text x="24" y="31" text-anchor="middle" font-family="sans-serif" font-size="19" font-weight="700" fill="white">'+initials+'</text></svg>') : '/assets/maxi.svg'
    img.src = img.dataset.fallback = src
  }
  document.addEventListener('error',event=>{if(event.target instanceof HTMLImageElement)fallback(event.target)},true)
  document.addEventListener('load',event=>{
    const img=event.target
    if(img instanceof HTMLImageElement && img.getAttribute('src')==='/assets/maxi.svg')fallback(img)
  },true)
  for (const img of document.querySelectorAll(avatars)) if (img.complete && (!img.naturalWidth || img.getAttribute('src')==='/assets/maxi.svg')) fallback(img)
})()
