import {readClip} from '../live/share.js'
import {canonical,pageFor} from './claim-asset.js'
import {stuck} from '../markets/stuck.js'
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
export async function postPreview(request,url,env,cors={}){
  if(url.pathname.startsWith('/media/'))return mediaPreview(request,url,env,cors)
  const match=/^\/p\/([1-9]\d{0,14})(?:\/(card\.png|photo\.jpg|public\.json))?\/?$/.exec(url.pathname)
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
  if(file==='public.json')return payload({...card,url:page,image:card.photo?image:''},head,cors)
  if(file){
    if(file==='photo.jpg'&&!card.photo)return missing()
    const headers={...common,...cors,'Content-Type':file==='photo.jpg'?'image/jpeg':'image/png','Cache-Control':'public, max-age=60, must-revalidate'}
    if(head)return new Response(null,{headers})
    if(file==='card.png')return new Response(await renderCard(card),{headers})
    if(!row.image.startsWith('data:image/jpeg;base64,/9j/'))return missing()
    const raw=atob(row.image.slice(23))
    const bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
    return new Response(bytes,{headers})
  }
  const destination=app+'?post='+id+'&thread=1'
  return landing(card,page,destination,image,mime,head,'post')
}
export function landing(card,page,destination,image,mime,head,kind){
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
<title>${escape(card.title)}${kind==='market'?'':' · Maxi Friends'}</title>
${tags(og,'property','og')}
${tags(twitter,'name','twitter')}
<meta name="description" content="${escape(card.description)}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="canonical" href="${page}">
<script nonce="${nonce}">location.replace("${destination}")</script>
<style nonce="${nonce}">body{font:18px/1.4 system-ui;color:#101c39;margin:8vh auto;padding:18px;max-width:560px;overflow-wrap:anywhere}img{width:100%;border-radius:18px}a{color:#1746bd;font-weight:700}</style>
</head><body><main><img src="${image}" alt="${escape(alt)}"><h1>${escape(card.title)}</h1><p>${escape(card.description)}</p><a href="${escape(destination)}">Open ${kind} on Maxi Friends</a></main></body></html>`,{headers})
}

function payload(data,head,cors){
  return new Response(head?null:JSON.stringify(data),{headers:{...common,...cors,'Content-Type':'application/json; charset=utf-8'}})
}
function raster(mime,data){
  return /^image\/(png|jpeg|webp)$/.test(mime)&&data&&data.length<2400000?'data:'+mime+';base64,'+data:''
}
async function mediaPreview(request,url,env,cors){
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
  const clip=/^\/media\/clip\/([a-f0-9]{32}\.\d{1,6}\.\d{1,2})(?:\/(card\.png))?$/.exec(url.pathname)
  if(clip){
    const destination=app+'live/clip/?id='+clip[1],cut=readClip(destination)
    if(!cut||cut.start>864000)return missing()
    const now=Date.now()
    // Match the public clip gallery, with no archive creation or retention changes.
    const row=await env.DB.prepare(`SELECT s.archive,e.app_username,e.display_name FROM mf_clip_shares s
      JOIN employees e ON e.id=s.host AND e.status='ACTIVE'
      JOIN creator_stream_channels c ON c.employee_id=e.id AND c.live_input_uid=s.input
      JOIN creator_stream_access a ON a.employee_id=e.id AND a.status='approved'
      LEFT JOIN creator_stream_profiles p ON p.employee_id=e.id
      WHERE s.link=? AND s.state='ready' AND s.expires>? AND s.created>? AND s.created<=?
      AND c.status NOT IN ('blocked','restricted','disabled') AND COALESCE(p.audience,'Everyone')='Everyone'`)
      .bind(destination,now,now-604800000,now).first()
    if(!row||!/^[a-f0-9]{32}$/.test(row.archive))return missing()
    const author=brief(row.app_username?'@'+row.app_username:row.display_name,42)||'MAXI Live'
    const detail=cut.length+' seconds on MAXI Live'
    const card={author,label:'LIVE CLIP',headline:'Watch the replay',detail,title:author+' · '+detail,description:'Watch this clip before it expires.'}
    const page=origin+'/media/clip/'+clip[1],head=request.method==='HEAD'
    if(clip[2])return new Response(head?null:await renderCard(card),{headers:{...common,'Content-Type':'image/png'}})
    return landing(card,page,destination,page+'/card.png','image/png',head,'clip')
  }
  const m=/^\/media\/(profile|community)\/([A-Za-z0-9._-]{1,32})(?:\/([A-Za-z0-9._-]{2,120}))?(?:\/(public\.json|card\.png))?$/.exec(url.pathname)
  if(!m)return missing()
  const [,kind,id,part,suffix]=m,profile=kind==='profile',file=profile?part:suffix
  const head=request.method==='HEAD',full=file==='public.json'&&!head
  let card,page,destination,portrait='',banner=''
  if(profile){
    if(suffix||!/^[1-9]\d{0,14}$/.test(id)||part&&!['card.png','public.json'].includes(part))return missing()
    const person=await env.DB.prepare(`SELECT e.display_name,e.app_username,e.bio,d.headline,d.skills
      ${full?',a.mime_type am,a.data_base64 av,b.mime_type bm,b.data_base64 bn':''}
      FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id
      ${full?'LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id LEFT JOIN maxi_profile_banners b ON b.employee_id=e.id':''}
      WHERE e.id=? AND e.is_public=1 AND e.status='ACTIVE'`).bind(Number(id)).first()
    if(!person)return missing()
    const name=brief(person.display_name,44)||'MAXI member'
    const author=person.app_username?'@'+brief(person.app_username,32):name
    const detail=brief(person.headline||person.bio||'Meet me on MAXI Friends')
    card={label:'MEMBER PROFILE',headline:name,author,detail,title:name+' · '+author,description:detail,skills:publicSkills(person.skills)}
    portrait=raster(person.am,person.av);banner=raster(person.bm,person.bn)
    page=origin+'/media/profile/'+id
    destination=app+'people/'+id
  }else{
    if(!part)return missing()
    let key
    try{key=canonical(id+':'+part)}catch{return missing()}
    const listing=key===stuck.assetKey?stuck:JSON.parse((await env.DB.prepare('SELECT listing FROM community_assets WHERE asset=?').bind(key).first())?.listing||'null')
    if(!listing||listing.assetKey!==key)return missing()
    const row=await env.DB.prepare("SELECT c.profile FROM token_claims c JOIN employees e ON c.applicant=e.id WHERE c.asset=? AND c.state='approved' AND e.status='ACTIVE' AND e.is_public=1").bind(key).first()
    const info=JSON.parse(row?.profile||'null')
    const headline='$'+brief(listing.symbol,22),author=brief(listing.name,48)||headline
    const detail=brief(info?.bio||'See the market and community on MAXI Friends')
    card={label:'COMMUNITY',author,headline,detail,description:detail,title:headline+' · '+author}
    page=origin+'/media/community/'+key.replace(':','/')
    destination=app.slice(0,-1)+pageFor(key).slice(0,-1)
  }
  if(file==='public.json')return payload({...card,url:page,portrait,banner},head,cors)
  if(file==='card.png')return new Response(head?null:await renderCard(card),{headers:{...common,'Content-Type':'image/png'}})
  return landing(card,page,destination,page+'/card.png','image/png',head,kind)
}
function publicSkills(value){
 try{return brief(JSON.parse(value).filter(x=>typeof x==='string').slice(0,5).join(' · '),100)}catch{return ''}
}
