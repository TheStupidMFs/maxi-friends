// Never infer the streamer from an editable caption.
export function floorContent(h,post,plain=t=>t){
 let text=String(post.body||'')
 const credit=post.clipCreator
 const parts=[]
 const first=/^Clipped from [^\n]+( · \d{1,2}s)(?=\n|$)/.exec(text)
 if(first&&Number.isSafeInteger(credit?.id)&&credit.id>0&&post.mediaUrl?.startsWith('https://maxifriends.com/live/clip/?id=')){
  parts.push('Clipped from ',h('a',{key:'streamer',href:'/people/'+credit.id,style:{fontWeight:700,color:'#1844bd'}},credit.tag),first[1])
  text=text.slice(first[0].length)
 }
 const match=/\n(https:\/\/maxifriends\.com\/(studio\/record\/\?episode=[a-f0-9-]{36}|c\/(?:stuck\/|token\/\?asset=[\w.%_-]+)#(?:Updates|Events|Roadmap)))$/.exec(text)
 if(match){
  const label=match[2].startsWith('studio')?'Watch episode':match[2].endsWith('#Events')?'View event':match[2].endsWith('#Roadmap')?'View milestone':'Read update'
  parts.push(plain(text.slice(0,match.index)),h('a',{key:'source',href:match[1],style:{display:'block',marginTop:8,color:'#1844bd',fontWeight:700}},label))
 }else parts.push(plain(text))
 return parts
}
