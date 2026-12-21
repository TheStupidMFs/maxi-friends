// Scope is /app-preview/ only. No runtime storage, account or API caching.
self.addEventListener('fetch',event=>{
 const r=event.request
 if(r.mode!=='navigate'||r.method!=='GET'||new URL(r.url).pathname!=='/app-preview/')return
 event.respondWith(fetch(r).catch(()=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Offline · Maxi Friends</title></head><body style="background:#fffaf1;color:#101932;font:18px/1.5 system-ui;margin:12vw"><main><strong>MAXI FRIENDS</strong><h1>You’re offline</h1>Reconnect to check access. <p><a style="display:inline-block;padding:12px 18px;background:#143fcc;color:white;border-radius:12px" href="/app-preview/">Try again</a></p></main></body></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})))
})
