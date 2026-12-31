// Public crawler pages only. Never forward client cookies, credentials, or queries.
const upstream='https://maxi-friends-beta.foolyonsol.workers.dev'
const branded='https://share.maxifriends.com'
const pages='https://maxifriends-share.pages.dev'
const route=/^\/(?:p\/[1-9]\d{0,14}|media\/(?:profile\/[1-9]\d{0,14}|community\/[a-z0-9-]{1,32}\/[a-zA-Z0-9._-]{2,120}|clip\/[a-f0-9]{32}\.\d{1,6}\.\d{1,2}))(?:\/(?:card\.png|photo\.jpg))?\/?$/
const denied=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
export default {
 async fetch(request){
  const {pathname,origin}=new URL(request.url)
  // Keep every tag and the image on the working host, even during custom
  // domain outages. Never build absolute URLs from an arbitrary Host.
  const cardOrigin=origin===pages?pages:branded
  if(!['GET','HEAD'].includes(request.method))return denied(405)
  if(pathname==='/robots.txt')return new Response('User-agent: *\nAllow: /\n')
  if(pathname==='/')return Response.redirect('https://maxifriends.com/',302)
  if(!route.test(pathname))return denied(404)
  const path=pathname.replace(/\/$/,'')
  try{
   const r=await fetch(upstream+path,{method:request.method,redirect:'manual'})
   if(!r.ok)return denied([404,410].includes(r.status)?r.status:502)
   const type=r.headers.get('content-type')||''
   const image=/\.(jpg|png)$/.test(path)
   if(image?!/^image\/(png|jpeg)\b/i.test(type):!/^text\/html\b/i.test(type))return denied(502)
   const headers=new Headers({'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff',
    'access-control-allow-origin':'https://maxifriends.com','x-maxi-preview':'1','x-maxi-card-origin':cardOrigin,
    'access-control-expose-headers':'x-maxi-preview, x-maxi-card-origin'})
   const csp=r.headers.get('content-security-policy')
   if(csp)headers.set('content-security-policy',csp)
   if(request.method==='HEAD')return new Response(null,{headers})
   if(image)return new Response(r.body,{headers})
   const html=await r.text()
   return new Response(html.replaceAll('content="'+upstream+'/','content="'+cardOrigin+'/')
     .replaceAll('href="'+upstream+'/','href="'+cardOrigin+'/').replaceAll('src="'+upstream+'/','src="'+cardOrigin+'/'),{headers})
  }catch{return denied(502)}
 }
}
