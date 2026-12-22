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
