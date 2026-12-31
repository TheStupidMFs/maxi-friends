import {stuck} from '../markets/stuck.js'

// The public card host validates the post and opens the app's original thread.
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

const branded='https://share.maxifriends.com'
const pages='https://maxifriends-share.pages.dev'
export function postCardURL(id){
 return pages+new URL(publicURL('post',id)).pathname
}

async function reachable(url,signal){
 try{
  const r=await fetch(url,{method:'HEAD',credentials:'omit',redirect:'error',cache:'no-store',signal})
  if(r.status!==200||r.headers.get('x-maxi-preview')!=='1'||!r.headers.get('content-type')?.startsWith('text/html'))return false
  // Older Pages deployments pointed images back at the custom domain.
  return new URL(url).origin===branded||r.headers.get('x-maxi-card-origin')===pages
 }catch{return false}
}

// Only the post editor passes an ID, after checking the public payload.
// If both branded routes fail, the verified Worker itself serves this card.
export async function checkedPreview(source,direct,postId){
 const isPost=postId!=null&&source===publicURL('post',postId)
 const url=branded+new URL(source).pathname
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),1800)
 try{
  if(await reachable(url,controller.signal))return url
  if(!isPost)return direct
  const backup=postCardURL(postId)
  return await reachable(backup,controller.signal)?backup:source
 }finally{clearTimeout(timer)}
}
