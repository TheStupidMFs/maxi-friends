// Only order and presentation are stored. Resolve the underlying records on each visit.
export const sections = {
  feature:'Featured link', project:'Selected work', post:'Pinned Floor post', seeking:'Looking for',
  business:'Business', ideas:'Boiler Room ideas', credits:'Confirmed work', markets:'Public watchlist'
}
export const presets = {
  Creator:['feature','project','post','seeking','credits'],
  Professional:['project','seeking','credits','business','feature'],
  'Market enthusiast':['markets','post','ideas','seeking','feature'],
  Founder:['business','project','ideas','seeking','credits','feature'],
  Community:['post','seeking','ideas','credits','feature']
}
export const accents = {Cobalt:'#153dc1',Plum:'#7432ad',Emerald:'#006550',Crimson:'#ae163d',Midnight:'#152347'}
export function safeLink(value){
  try{
    const url=new URL(value)
    if(url.protocol==='https:'&&!url.username&&!url.password&&url.href.length<=420)return url.href
  }catch{}
  return ''
}
export function layout(input){
  const {preset,accent,order,pin=0,feature=null,showStreak=false}=input||{}
  if(!Object.hasOwn(presets,preset)||typeof preset!=='string'||typeof accent!=='string'||!Object.hasOwn(accents,accent))return null
  if(!Array.isArray(order)||order.length>Object.keys(sections).length||new Set(order).size!==order.length||
     order.some(x=>typeof x!=='string'||!Object.hasOwn(sections,x)))return null
  if(!Number.isSafeInteger(pin)||pin<0)return null
  const result={preset,accent,order,showStreak:showStreak===true,pin:order.includes('post')?pin:0}
  for(const field of ['working','listening']){
    if(input[field]!=null&&typeof input[field]!=='string')return null
    const value=input[field]?.trim()
    if(value&&value.length>80)return null
    if(value)result[field]=value
  }
  if(input.guestbook){
    if(!Number.isSafeInteger(input.guestbook)||input.guestbook<1)return null
    result.guestbook=input.guestbook
  }
  if(feature&&order.includes('feature')){
    const href=safeLink(feature.href)
    if(!href||typeof feature.title!=='string'||!feature.title.trim()||feature.title.length>80||
      !['Video','Portfolio','Project','Collection','Business'].includes(feature.kind))return null
    result.feature={href,title:feature.title.trim(),kind:feature.kind}
  }
  return result
}
