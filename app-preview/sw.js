// Scope is /app-preview/ only. No runtime storage, account or API caching.
self.addEventListener('fetch',event=>{
 const r=event.request
 if(r.mode!=='navigate'||r.method!=='GET'||new URL(r.url).pathname!=='/app-preview/')return
 event.respondWith(fetch(r).catch(()=>new Response('<meta name="viewport" content="width=device-width"><title>Offline</title><main style="font:18px system-ui;margin:12vw"><h1>You’re offline</h1>Reconnect to check access. <a href="/app-preview/">Try again</a></main>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})))
})
