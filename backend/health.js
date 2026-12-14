// Only fixed service names and failure classes go to Worker logs. Never log a request or its body.
const incidents = new Map()
export function observe(service, failure, now = Date.now()) {
  const current = incidents.get(service)
  if (!failure) {
    if (current?.open) console.info('mf.health',{service,event:'recovered'})
    incidents.delete(service)
    return
  }
  const record = !current || (!current.open && now-current.since>300000)
    ? {since:now,count:0,open:false} : current
  record.count++
  if (!record.open && (record.count>=3 || service==='stream-maintenance'||failure==='storage-full')) {
    record.open=true
    console.error('mf.health',{service,event:'open',failure,since:record.since,
      action:service.startsWith('stream')?'Check Stream input, playback and storage':'Check route error rates and upstream availability'})
  }
  incidents.set(service,record)
}
const pending = new Map()
export function shared(key,loader) {
  if (!pending.has(key)) pending.set(key,Promise.resolve().then(loader).finally(()=>pending.delete(key)))
  return pending.get(key)
}
export async function provider(service,url,options={},parse=r=>r.json()){
  const start=Date.now()
  for(let attempt=0;attempt<2;attempt++) {
    let res
    try{
      res=await fetch(url,{...options,signal:options.signal||AbortSignal.timeout(4500)})
      if(!res.ok)throw Error('Provider unavailable')
      const value=await parse(res)
      if(value==null)throw Error('Empty')
      observe(service,null)
      return value
    }catch(error){
      const status=res?.status
      const failure=status===429?'rate-limit':status>=500?'upstream':status>=400?'rejected':
        ['TimeoutError','AbortError'].includes(error.name)?'timeout':error instanceof SyntaxError?'invalid-json':res?'invalid-data':'network'
      console.warn('mf.provider',{service,failure,status,ms:Date.now()-start,attempt})
      if(!attempt && status>=500 && !res.headers?.get('retry-after') && Date.now()-start<1200){
        await new Promise(resolve=>setTimeout(resolve,180))
        continue
      }
      observe(service,failure)
      throw Error('Market provider unavailable')
    }
  }
}
// Public data only. Cache age is separate from the timestamp of the last trade.
export async function publicSnapshot(key,ttl,load){
  return shared(key,async()=>{
    const cache=globalThis.caches?.default
    const url='https://maxifriends.com/_mf-snapshot/v3/'+encodeURIComponent(key)
    const previous=cache && await cache.match(url).then(r=>r?.json()).catch(()=>null)
    if(previous && Date.now()-previous.at<ttl)return previous.payload
    let payload
    try{payload=await load()}catch(err){
      if(previous)return {...previous.payload,stale:true}
      throw err
    }
    if(cache)await cache.put(url,Response.json({at:Date.now(),payload},{headers:{'Cache-Control':'public,max-age=86400'}})).catch(()=>{})
    return payload
  })
}
