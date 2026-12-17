import {renderCard} from './post-card.js'
import {coins,periods} from '../community/rules.js'

// The app runs on static Pages. Chat crawlers need all tags on the first
// response, before any scripts run. Keep the share origin independent of Host.
const origin='https://maxi-friends-beta.foolyonsol.workers.dev'
const app='https://maxifriends.com/'
const clean=value=>String(value||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\s]+/gu,' ').trim()
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
function brief(value,n=190){
  const chars=Array.from(clean(value))
  return chars.length>n?chars.slice(0,n-1).join('').trimEnd()+'…':chars.join('')
}
const kinds={job:'JOB',available:'AVAILABLE',clock:'CLOCK IN',alpha:'ALPHA',ore:'ORE'}
export function describe(row){
  const author=brief(row.team||row.author,44)||'MAXI member'
  const text=brief(row.body)
  const note=brief(row.body.split('\n').slice(1).join(' '))
  // Use the recorded call, never award a conviction card for a lookalike caption.
  if(coins.includes(row.coin)&&periods.includes(row.days)&&row.goal>0&&row.opening>0){
    const amount=row.goal.toLocaleString('en-US',{maximumSignificantDigits:15})
    const target=(row.goal>row.opening?'≥':'≤')+' $'+amount
    const duration=row.days===1?'1 day':row.days+' days'
    const headline='$'+row.coin
    const title=author+'’s conviction · '+headline+' '+target+' in '+duration
    return {label:'CONVICTION   /   '+duration.toUpperCase(),author,headline,target,
      detail:note||'View the conviction on Maxi Friends',title,
      description:note||'Open the conviction to see the starting price and follow the discussion.'}
  }
  const symbol=/^Market check · \$([A-Z]+)\r?\n/.exec(row.body)?.[1]
  if(coins.includes(symbol)){
    return {label:'MARKET POLL   /   24H',author,headline:'$'+symbol,detail:note||'Bullish, neutral or bearish?',
      title:author+' · $'+symbol+' market poll',description:note||'Bullish, neutral or bearish over the next 24 hours?'}
  }
  const photo=!!row.photo
  const label=Object.hasOwn(kinds,row.kind)?kinds[row.kind]:'THE FLOOR'
  const title=author+(photo?' shared a photo':label==='THE FLOOR'?' on the Floor':' · '+label)
  const description=text||(photo?'View the photo on Maxi Friends.':'Open the post on Maxi Friends.')
  return {label,author,headline:description,description,title,photo}
}
const common={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store'}
const missing=()=>new Response('Post unavailable.',{status:404,headers:common})
export async function postPreview(request,url,env){
  const match=/^\/p\/([1-9]\d{0,14})(?:\/(card\.png|photo\.jpg))?\/?$/.exec(url.pathname)
  if(!match)return missing()
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
  const [,id,file]=match
  const head=request.method==='HEAD'
  const row=await env.DB.prepare(`SELECT p.body,p.post_type kind,e.display_name author,t.name team,
    c.coin,c.days,c.opening,c.goal,substr(p.media_url,1,23)='data:image/jpeg;base64,' photo
    ${file==='photo.jpg'?',p.media_url image':''}
    FROM maxi_floor_posts p JOIN employees e ON e.id=p.employee_id
    LEFT JOIN maxi_teams t ON t.id=p.team_id
    LEFT JOIN cm_calls c ON c.post=p.id AND c.owner=p.employee_id
    WHERE p.id=? AND p.status='active' AND e.status='ACTIVE' AND e.is_public=1`).bind(Number(id)).first()
  if(!row)return missing()
  const card=describe(row)
  const page=origin+'/p/'+id
  const image=page+(card.photo?'/photo.jpg':'/card.png')
  const mime=card.photo?'image/jpeg':'image/png'
  if(file){
    if(file==='photo.jpg'&&!card.photo)return missing()
    const headers={...common,'Content-Type':file==='photo.jpg'?'image/jpeg':'image/png','Cache-Control':'public, max-age=60, must-revalidate'}
    if(head)return new Response(null,{headers})
    if(file==='card.png')return new Response(await renderCard(card),{headers})
    if(!row.image.startsWith('data:image/jpeg;base64,/9j/'))return missing()
    const raw=atob(row.image.slice(23))
    const bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
    return new Response(bytes,{headers})
  }
  const destination=app+'?post='+id+'&thread=1'
  const nonce=crypto.randomUUID()
  const headers={...common,'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':`default-src 'none'; base-uri 'none'; frame-ancestors 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self'`}
  if(head)return new Response(null,{headers})
  const alt=card.photo?card.description:brief(card.label+' · '+card.title+' · '+card.description,360)
  const og={type:'article',site_name:'Maxi Friends',url:page,title:card.title,description:card.description,
    image,'image:secure_url':image,'image:type':mime,'image:alt':alt,...(!card.photo?{'image:width':1000,'image:height':525}:{})}
  const twitter={card:'summary_large_image',site:'@maxifriendscom',title:card.title,description:card.description,image,'image:alt':alt}
  const tags=(obj,key,ns)=>Object.entries(obj).map(([name,value])=>`<meta ${key}="${ns}:${name}" content="${escape(value)}">`).join('\n')
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${escape(card.title)} · Maxi Friends</title>
${tags(og,'property','og')}
${tags(twitter,'name','twitter')}
<meta name="description" content="${escape(card.description)}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="canonical" href="${page}">
<script nonce="${nonce}">location.replace("${destination}")</script>
<style nonce="${nonce}">body{font:18px/1.4 system-ui;color:#101c39;margin:8vh auto;padding:18px;max-width:560px;overflow-wrap:anywhere}img{width:100%;border-radius:18px}a{color:#1746bd;font-weight:700}</style>
</head><body><main><img src="${image}" alt="${escape(alt)}"><h1>${escape(card.title)}</h1><p>${escape(card.description)}</p><a href="${escape(destination)}">Open post on Maxi Friends →</a></main></body></html>`,{headers})
}
