import {floorContent} from './floor-content.js'
import {publicURL,shareURL} from './media/links.js?v=cards2'
import {clipAttachment} from './live/share.js'
// Floor conversations use the app's React instance and existing authenticated API.
const drafts = new Map()
const limit = 800
const person = item => item.authorEmployeeId || item.employeeId
const name = item => item.author || item.displayName || 'MAXI member'
const handle = item => String(item.username || item.xUsername || '').replace(/^@/,'')
const postLink = id => shareURL('post',id)

export function prefixFor(item, quote) {
  const tag = handle(item)
  const who = tag ? '@'+tag : name(item)
  if (!quote) return tag ? who+' ' : ''
  const text = Array.from(item.body.trim())
  return who+' “'+text.slice(0,90).join('')+(text.length>90?'…':'')+'”\n'
}
export function replyCount(n) {
  return n===1 ? '1 reply' : n+' replies'
}
export function showFloorNote(text) {
  const node = document.createElement('div')
  node.className = 'floor-tip'
  node.setAttribute('role','status')
  node.textContent = text
  document.body.append(node)
  setTimeout(()=>node.remove(),3000)
}
export async function shareFloorPost(post, notify) {
  if(typeof document!=='undefined'&&typeof HTMLDialogElement!=='undefined'){
    try{const media=await import('/media/share.js?v=cards2');return await media.share('post',post.id,{fallback:postLink(post.id)})}
    catch{/* Use the original share action if the editor fails to load. */}
  }
  // Keep native share in the tap gesture. The public endpoint checks visibility.
  const url = publicURL('post',post.id)
  try {
    if (navigator.share) await navigator.share({title:name(post)+' on MAXI Friends',url})
    else { await navigator.clipboard.writeText(url); notify('Post link copied') }
  } catch (err) {
    if (err.name!=='AbortError') notify('Couldn’t share the post. Try again.')
  }
}

// Direct links must still work once a post leaves the current batch of feed items.
export function useSharedPost(React, open, notify, feed, current) {
  const [id] = React.useState(()=>{
    const params = new URLSearchParams(location.search)
    const value = Number(params.get('post'))
    return params.get('thread')==='1' && Number.isSafeInteger(value) && value>0 ? value : null
  })
  const resolved = React.useRef(false)
  React.useEffect(()=>{
    if(current&&id&&current.id===id)import('./studio/visit.js').then(m=>m.visit('post',id)).catch(()=>{})
    if (current) resolved.current=true
    if (!id || resolved.current) return
    const match=feed.find(row=>row.id===id)
    if (match) {
      resolved.current=true
      open(match)
    }
  },[feed,current,id])
  React.useEffect(()=>{
    if (!id || resolved.current) return
    let disposed = false
    const read = ()=>window.MF.api('/floor/posts?postId='+id).then(({items})=>{
      if (disposed || resolved.current) return
      const post = items.find(p=>p.id===id)
      if (post) {
        resolved.current=true
        open(current=>current||post)
      } else notify('This post is no longer available.')
    }).catch(()=>{
      if (!disposed && !resolved.current) notify('Couldn’t open the shared post. Reload to try again.')
    })
    if (window.MF) read()
    else document.addEventListener('DOMContentLoaded',read,{once:true})
    return ()=>{disposed=true;document.removeEventListener('DOMContentLoaded',read)}
  },[id])
}

export function viewPhoto(src) {
  const viewer = document.createElement('dialog')
  viewer.className = 'floor-photo'
  viewer.setAttribute('aria-label','Post image')
  const close = document.createElement('button')
  close.setAttribute('aria-label','Close image')
  close.textContent = '×'
  const image = new Image()
  image.alt = 'Shared on the Floor'
  image.src = src
  viewer.append(image,close)
  viewer.onclick = ()=>viewer.close()
  viewer.onclose = ()=>viewer.remove()
  document.body.append(viewer)
  viewer.showModal()
}

function sizeToKeyboard(dialog) {
  const viewport = window.visualViewport
  if (!viewport) return
  const resize = ()=>{
    if (viewport.scale!==1) return
    const shrinking=viewport.height<dialog.clientHeight
    dialog.style.setProperty('--ft-height',viewport.height+'px')
    dialog.style.setProperty('--ft-top',viewport.offsetTop+'px')
    if (shrinking && dialog.querySelector('textarea:focus')) {
      dialog.querySelector('[data-answering]')?.scrollIntoView({block:'end'})
    }
  }
  resize()
  viewport.addEventListener('resize',resize)
  viewport.addEventListener('scroll',resize)
  return ()=>{
    viewport.removeEventListener('resize',resize)
    viewport.removeEventListener('scroll',resize)
  }
}

export function Conversation({React,post,icons,close,profile,avatar,people,Mentions,update}) {
  const {createElement:h,useState,useRef,useLayoutEffect,useEffect} = React
  const {api,token,login,coin} = window.MF
  const session = token()
  const key = session && profile?.employeeId ? profile.employeeId+'/'+post.id : null
  const [draft,setDraft] = useState(()=>drafts.get(key)||{text:'',prefix:''})
  const [items,setItems] = useState(null)
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [status,setStatus] = useState('')
  const [newest,setNewest] = useState(false)
  const [acting,setActing] = useState('')
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const modal=useRef(null), input=useRef(null), scroll=useRef(null)
  const request=useRef(0), posting=useRef(false), locate=useRef(null)
  const count = Math.max(post.commentCount||0,items?.length||0)
  const body = draft.prefix+draft.text.trim()
  const left = limit-draft.text.length-draft.prefix.length
  const author = name(post)
  function change(next) {
    if (key) {
      if (next.text || next.prefix) drafts.set(key,next)
      else drafts.delete(key)
    }
    setDraft(next)
    setStatus('')
  }
  function select(reply,quote) {
    const prefix = prefixFor(reply,quote)
    if (prefix.length+draft.text.length>limit) return setStatus('Shorten your message to fit this reply.')
    change({...draft,prefix,target:reply.id})
    input.current?.focus({preventScroll:true})
  }
  async function load(focusId) {
    const rev=++request.current
    setLoading(true)
    setError('')
    try {
      const data=await api('/floor/comments?postId='+post.id)
      if (rev!==request.current || token()!==session) return
      locate.current=focusId
      setItems(data.items)
      if (data.items.length<100 && (focusId || data.items.length!==post.commentCount)) update(post.id,{commentCount:data.items.length})
    } catch {
      if (rev===request.current) setError('Couldn’t load replies.')
    } finally {
      if (rev===request.current) setLoading(false)
    }
  }
  async function send() {
    if (!session||session!==token()||posting.current||!draft.text.trim()||left<0) return
    posting.current=true
    setBusy(true)
    setStatus('')
    ++request.current
    try {
      const result=await api('/floor/comments',{postId:post.id,body})
      if (session!==token()) return
      change({text:'',prefix:''})
      update(post.id,{commentCount:count+1})
      setStatus('Reply posted')
      input.current?.blur()
      if (modal.current?.open) await load(result.id)
    } catch (err) {
      setLoading(false)
      setStatus(err.message||'Couldn’t post. Try again.')
    } finally {
      posting.current=false
      setBusy(false)
    }
  }
  useLayoutEffect(()=>{
    const d=modal.current
    const previous=document.activeElement
    d.showModal()
    const release=sizeToKeyboard(d)
    return ()=>{
      ++request.current
      release?.()
      d.close()
      previous?.focus({preventScroll:true})
    }
  },[])
  useEffect(()=>{load()},[])
  useLayoutEffect(()=>{
    const box=input.current
    if (!box) return
    box.style.height='auto'
    box.style.height=box.scrollHeight+'px'
  },[draft.text])
  useLayoutEffect(()=>{
    if (!locate.current) return
    const row=scroll.current.querySelector('[data-reply="'+Number(locate.current)+'"]')
    row?.scrollIntoView({block:'nearest'})
    locate.current=null
  },[items])

  const actions = [
    ['like','Like','liked','likeCount'],
    ['repost','Repost','reposted','repostCount'],
    ['bookmark','Save','bookmarked'],
    ['share','Share']
  ]
  function signInForThread(){
    close()
    // Use an internal numeric post URL even when opened from a profile.
    // Returning restores the thread, never the attempted action.
    if(!token() && Number.isSafeInteger(post.id) && post.id>0){
      try{sessionStorage.setItem('maxi.auth.return','/?post='+post.id+'&thread=1')}catch{}
    }
    login()
  }
  async function engage([type,label,flag,counter]) {
    if (type==='share') return shareFloorPost(post,setNotice)
    if (!session || session!==token()) return signInForThread()
    if (acting) return
    setActing(type)
    setNotice('')
    try {
      const value=!post[flag]
      const data=await api('/floor/'+type,{postId:post.id,[type==='bookmark'?'saved':flag]:value})
      if (session!==token()) return
      update(post.id,counter?{[flag]:data[flag],[counter]:data.count}:{[flag]:value})
    } catch { setNotice('Couldn’t '+label.toLowerCase()+' this post. Try again.') }
    finally { setActing('') }
  }
  function identity(item, original=false) {
    const id = person(item)
    const tag = handle(item)
    const href = id ? '/people/'+id : undefined
    const time = String(item.createdAt||'')
    const date = new Date(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(time)?time.replace(' ','T')+'Z':time)
    const stamp = Number.isFinite(date.getTime()) && date.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
    return [
      h('a',{key:'avatar',className:'ft-avatar',href,'aria-label':'View '+name(item)},
        h('img',{src:avatar(item.avatarUrl,name(item),tag),alt:'',width:40,height:40,onError:e=>{e.currentTarget.hidden=true}})),
      h('div',{key:'by',className:'ft-by'},
        h('a',{href},name(item)),
        !original && id && id===person(post) ? h('small',null,'Author') : null,
        h('div',null,tag?'@'+tag:'',tag&&stamp?' · ':null,stamp?h('time',{dateTime:date.toISOString()},stamp):null))
    ]
  }
  function content(item) {
    return h('p',null,floorContent(h,item,text=>text.split(/(\$[A-Za-z0-9]{1,20}\b)/g).map((part,i)=>
      i%2?h('a',{key:i,href:coin(part.slice(1).toUpperCase())},part):part)))
  }
  function reply(item) {
    return h('article',{key:item.id,className:'ft-item','data-reply':item.id,'data-answering':draft.prefix && draft.target===item.id?'':undefined},
      ...identity(item),content(item),
      session && h('div',{className:'ft-tools'},
        handle(item)&&h('button',{disabled:busy,onClick:()=>select(item,false),'aria-label':'Reply to '+name(item)},'Reply'),
        h('button',{disabled:busy,onClick:()=>select(item,true),'aria-label':'Quote '+name(item)},'Quote')))
  }
  const field = h('div',{className:'ft-field'},
    h('textarea',{ref:input,rows:1,value:draft.text,maxLength:limit-draft.prefix.length,readOnly:busy,
      'aria-label':'Write a reply',placeholder:'Write a reply…',onChange:e=>change({...draft,text:e.target.value}),
      onKeyDown:e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&!e.nativeEvent.isComposing){e.preventDefault();send()}}}),
    !busy && h(Mentions,{value:draft.text,people,onPick:tag=>{
      const text=draft.text.replace(/@([a-zA-Z0-9_]*)$/,'@'+tag+' ')
      if(text.length+draft.prefix.length<=limit)change({...draft,text})
      input.current?.focus({preventScroll:true})
    }}))
  return h('dialog',{className:'floor-thread',ref:modal,'aria-label':'Replies to '+author,
    onCancel:e=>{e.preventDefault();if(!posting.current)close()},
    onClick:e=>{if(e.target===modal.current&&!posting.current)close()}},
    h('div',{className:'ft-wrap'},
      h('div',{className:'ft-head'},
        h('img',{src:'/assets/maxi-wordmark.svg',alt:'MAXI',width:58,height:22}),
        h('h2',null,'Conversation'),
        h('button',{'aria-label':'Close replies',disabled:busy,onClick:close},'×')),
      h('div',{className:'ft-scroll',ref:scroll},
        h('article',{className:'ft-item ft-original'},...identity(post,true),content(post),
          clipAttachment(h,post.mediaUrl)||post.mediaUrl&&h('button',{className:'ft-media','aria-label':'Expand image',onClick:()=>viewPhoto(post.mediaUrl)},
            h('img',{src:post.mediaUrl,alt:'Shared on the Floor'})),
          h('div',{className:'ft-actions'},actions.map(action=>{
            const [type,label,flag,counter]=action
            return h('button',{key:type,'data-kind':type,disabled:!!acting,'aria-pressed':flag?!!post[flag]:undefined,
              'aria-label':label,onClick:()=>engage(action)},h(icons[type],{'aria-hidden':true}),
              counter ? post[counter]||0 : flag&&post[flag]?'Saved':label)
          })),
          notice && h('div',{className:'ft-notice',role:'status'},notice)),
        h('div',{className:'ft-tabs'},
          h('h3',null,replyCount(count)),
          !!items?.length && items.length>1 && h('select',{'aria-label':'Sort replies',value:newest?'new':'old',
            onChange:e=>{setNewest(e.target.value==='new');scroll.current.scrollTop=e.target.closest('.ft-tabs').offsetTop}},
            h('option',{value:'old'},'Oldest first'),h('option',{value:'new'},'Newest first')),
          h('button',{'aria-label':'Refresh replies',disabled:loading||busy,onClick:()=>load()},h('span',{className:'mi mi-refresh','aria-hidden':true}))),
        error && h('div',{className:'ft-message',role:'alert'},error,h('button',{onClick:()=>load()},'Try again')),
        loading && h('p',{className:'ft-message',role:'status'},'Loading replies…'),
        !loading&&!error&&!items?.length && h('p',{className:'ft-message'},'Be the first to reply.'),
        items?.length===100 && h('p',{className:'ft-message'},'Showing the latest 100 replies.'),
        (newest?[...(items||[])].reverse():items)?.map(reply)),
      session ? h('div',{className:'ft-compose'},
        draft.prefix && h('div',{className:'ft-target'},
          h('span',null,draft.prefix.endsWith('\n')?'Quoting ':'Replying to ',draft.prefix),
          h('button',{'aria-label':'Remove reply context',disabled:busy,onClick:()=>{change({...draft,prefix:''});input.current?.focus()}},'×')),
        h('div',{className:'ft-entry'},field,
          h('button',{className:'ft-send','aria-label':'Send reply',disabled:busy||!draft.text.trim()||left<0,onClick:send},busy?'Posting…':'Reply')),
        h('div',{className:'ft-status',role:'status'},status,left<100&&h('span',null,left+' left')))
        : h('button',{className:'ft-login',onClick:signInForThread},'Sign in to reply')))
}
