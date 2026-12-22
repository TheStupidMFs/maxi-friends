import {stuck} from '../markets/stuck.js'

// Crawler and image endpoints stay separate from links sent to people.
const previews={profile:'media/profile/',post:'p/',community:'media/community/'}
export function publicURL(kind,id){
 const key=String(id)
 if(!Object.hasOwn(previews,kind)||!(kind==='community'?/^[a-z0-9-]{1,32}:[A-Za-z0-9._-]{2,120}$/.test(key)&&!/^.+:\.+$/.test(key):/^[1-9]\d{0,14}$/.test(key)))throw Error('Unavailable')
 return 'https://maxi-friends-beta.foolyonsol.workers.dev/'+previews[kind]+key.replace(':','/')
}

export function shareURL(kind,id){
 const key=String(id)
 publicURL(kind,key)
 const site='https://maxifriends.com'
 if(kind==='post')return site+'/?post='+key+'&thread=1'
 if(kind==='profile')return site+'/people/'+key
 return site+(key===stuck.assetKey?'/c/stuck/':'/c/token/?asset='+encodeURIComponent(key))
}

// Verify the exact public card over HTTPS before offering it to a visitor.
// The app link still works during DNS setup, certificate delays and outages.
export async function checkedPreview(source,direct){
 const path=new URL(source).pathname
 const url='https://share.maxifriends.com'+path
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),1800)
 try{
  const r=await fetch(url,{method:'HEAD',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal})
  if(r.status===200&&r.headers.get('x-maxi-preview')==='1'&&r.headers.get('content-type')?.startsWith('text/html'))return url
 }catch{}finally{clearTimeout(timer)}
 return direct
}
