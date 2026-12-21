// Retire preview state in this tab without affecting sign-in or member preferences.
;(() => {
  try {
    sessionStorage.removeItem('mf.private.guide.tab')
    for (const suffix of ['', '.pins', '.guide', '.quiet']) sessionStorage.removeItem('mf.preview.1'+suffix)
  } catch {}
})()

if (location.pathname === '/app-preview/' || location.pathname === '/app-preview/index.html') {
  if ('serviceWorker' in navigator) {
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.getRegistration('/app-preview/'),
        new Promise(resolve => setTimeout(resolve, 800))
      ])
      if (registration?.scope === location.origin + '/app-preview/') await registration.unregister()
    } catch {}
  }
  location.replace('/')
}
