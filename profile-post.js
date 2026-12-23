import {Conversation,shareFloorPost,showFloorNote,viewPhoto} from './conversation.js?v=credit2'
import {floorContent} from './floor-content.js'
import {clipAttachment} from './live/share.js'

export function ProfilePost({React,summary,author,avatar,icons,Mentions}){
 const {createElement:h,useRef,useState,useEffect}=React
 const {api,login,token}=window.MF
 const node=useRef(null),session=token(),id=summary.id
 const [post,setPost]=useState(null),[opened,open]=useState(false)
 const [busy,setBusy]=useState(false),[failed,fail]=useState(false)
 const [retry,repeat]=useState(0)
 useEffect(()=>{
  let active=true
  const watch=new IntersectionObserver(entries=>{
   if(!entries.some(entry=>entry.isIntersecting))return
   watch.disconnect()
   api('/floor/posts?postId='+id).then(({items})=>{
    const detail=items.find(item=>item.id===id)
    if(!detail)throw Error()
    if(active&&session===token())setPost(detail)
   }).catch(()=>{if(active)fail(true)})
  },{rootMargin:'160px'})
  watch.observe(node.current)
  return ()=>{active=false;watch.disconnect()}
 },[id,session,retry])
 const update=(key,changes)=>{if(key===id)setPost(old=>({...old,...changes}))}
 async function act(type,flag,count){
  if(type==='reply')return open(true)
  if(type==='share')return shareFloorPost(post,showFloorNote)
  if(!session||token()!==session)return login()
  if(busy)return
  setBusy(true)
  try{
   const field=type==='bookmark'?'saved':flag
   const data=await api('/floor/'+type,{postId:id,[field]:!post[flag]})
   if(token()===session)update(id,{[flag]:data[field],...(count?{[count]:data.count}:{})})
  }catch(error){showFloorNote(error.message||'Please try again.')}
  finally{setBusy(false)}
 }
 const actions=[['like','Like','liked','likeCount'],['reply','Reply',null,'commentCount'],['repost','Repost','reposted','repostCount'],['bookmark','Save','bookmarked'],['share','Share']]
 const item=post||summary
 return h('div',{className:'visitor-post',ref:node},
  h('p',null,floorContent(h,item)),
  clipAttachment(h,item.mediaUrl)||item.mediaUrl&&h('button',{className:'visitor-photo',onClick:()=>viewPhoto(item.mediaUrl)},h('img',{src:item.mediaUrl,alt:'Expand post image'})),
  failed?h('button',{onClick:()=>{fail(false);repeat(x=>x+1)}},'Retry post actions'):
  h('div',{className:'ft-actions'},actions.map(([type,label,flag,count])=>
   h('button',{key:type,type:'button','aria-label':label,title:label,'data-kind':type,
    disabled:!post||busy,'aria-pressed':flag&&post?!!post[flag]:undefined,onClick:()=>act(type,flag,count)},
    type==='reply'?h('svg',{viewBox:'0 0 24 24','aria-hidden':true},h('path',{d:'M4 4h16v13H9l-5 4Z'})):h(icons[type],{'aria-hidden':true}),count&&post?post[count]:null))),
  opened&&h(Conversation,{React,post,icons,avatar,people:[author],Mentions,update,close:()=>open(false)}))
}
