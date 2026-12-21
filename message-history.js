// One keyed component per conversation. Keep page state and drafts out of browser storage.
export function useMaxThread(React, read, id) {
  const {useRef,useState,useEffect,useLayoutEffect,createElement:h}=React
  const container=useRef(null), active=useRef(0), anchor=useRef(null)
  const [data,setData]=useState({items:[]})
  const [loading,setLoading]=useState(true), [error,setError]=useState('')
  const [paging,setPaging]=useState(false), [retry,setRetry]=useState(false)
  const path='/messages/thread?conversationId='+encodeURIComponent(id)
  async function load(before=null) {
    const ticket=++active.current
    setRetry(false)
    setPaging(before!==null)
    setError('')
    try {
      const page=await read(path+(before===null?'':'&before='+before))
      if(ticket!==active.current)return
      if(!Array.isArray(page.items))throw Error('Messages unavailable')
      const first=container.current?.querySelector('[data-message]')
      anchor.current=before!==null&&first?{node:first,top:first.getBoundingClientRect().top}:null
      setData(prev=>{
        if(before===null&&!prev.items.length)return page
        const all=new Map(prev.items.map(item=>[item.id,item]))
        for(const m of page.items)all.set(m.id,m)
        const overlap=before===null&&page.items.some(m=>m.id===prev.items.at(-1)?.id)
        if(before===null&&!overlap)return page
        return {...page,items:Array.from(all.values()).sort((x,y)=>x.id-y.id),
          nextBefore:overlap?prev.nextBefore:page.nextBefore}
      })
    }catch(e){
      if(ticket!==active.current)return
      if(before!==null)setRetry(true)
      else setError(e.message||'Could not load messages.')
    }finally{
      if(ticket===active.current){setLoading(false);setPaging(false)}
    }
  }
  useEffect(()=>{
    load()
    return ()=>{active.current++}
  },[])
  useLayoutEffect(()=>{
    const saved=anchor.current
    anchor.current=null
    if(!container.current||loading||error)return
    if(saved?.node.isConnected){
      window.scrollBy({top:saved.node.getBoundingClientRect().top-saved.top,behavior:'instant'})
    }else if(data.items.length){
      container.current.closest('.thread-page')?.lastElementChild?.scrollIntoView({block:'end',behavior:'instant'})
    }
  },[data,loading,error])
  const pager=data.nextBefore?h('button',{key:'older',type:'button',disabled:paging,
    style:{display:'block',margin:'0 auto 14px',minHeight:44,borderRadius:16,padding:'8px 16px',
      background:'#eef3ff',border:'none',fontWeight:700,color:'#1740ce',cursor:'pointer'},
    onClick:()=>load(data.nextBefore)},paging?'Loading…':retry?'Retry older messages':'Load older messages'):null
  return {container,pager,data,error,loading,reload:()=>load()}
}
