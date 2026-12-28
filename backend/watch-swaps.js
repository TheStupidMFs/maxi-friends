// GeckoTerminal indexes the latest 300 trades for this pool. A swap describes
// one pool, not an entire routed transaction or a trader's net exposure.
const address=x=>typeof x==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x)
const signature=x=>typeof x==='string'&&/^[1-9A-HJ-NP-Za-km-z]{85,88}$/.test(x)
const endpoint='https://api.geckoterminal.com/api/v2/networks/solana/pools/'
const maxBytes=512*1024
const unavailable=(reason='invalid')=>{throw Object.assign(Error('Swap data unavailable.'),{reason})}
function positive(x){
  if(typeof x==='string'&&/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(x))x=Number(x)
  return Number.isFinite(x)&&x>0
}
async function fetchRows(pool,timeout){
  // Avoid a minimum-volume filter. Smaller legs can invalidate a large swap.
  // The Worker is pinned to 2026-09-14. Reject every 3xx via !ok instead
  // of redirect:error, which throws before fetch on that compatibility date.
  const response=await fetch(endpoint+pool+'/trades',{
    headers:{Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(timeout),cf:{cacheEverything:true,cacheTtl:25}
  })
  if(!response.ok||Number(response.headers.get('content-length'))>maxBytes){
    await response.body?.cancel().catch(()=>{})
    unavailable(response.status===429?'limited':!response.ok?'provider':'size')
  }
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let text='',size=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>maxBytes){await reader.cancel();unavailable()}
    text+=decoder.decode(value,{stream:true})
  }
  const {data,errors}=JSON.parse(text+decoder.decode())
  if(errors?.length||!Array.isArray(data)||data.length>300)unavailable()
  return data
}

export async function readSwaps(pool,mint,now=Date.now(),timeout=4000){
  if(!address(pool)||!address(mint)||pool===mint||!Number.isSafeInteger(now)||now<=0)unavailable()
  let rows
  try{rows=await fetchRows(pool,timeout)}catch(error){
    unavailable(error?.reason||(error?.name==='TimeoutError'?'timeout':'connection'))
  }
  const seen=new Map()
  for(const row of rows){
    const a=row?.attributes,tx=a?.tx_hash
    if(!signature(tx))continue
    // Keep one exact duplicate, suppress conflicting or multiple legs.
    if(seen.has(tx)){
      if(JSON.stringify(seen.get(tx))!==JSON.stringify(row))seen.set(tx,null)
    }else seen.set(tx,row)
  }
  if(rows.length&&!seen.size)unavailable('unverified')
  const swaps=[]
  for(const [tx,row] of seen){
    if(row?.type!=='trade')continue
    const a=row.attributes,from=a.from_token_address,to=a.to_token_address
    if(!['buy','sell'].includes(a.kind)||a.is_anomalous||
       !Number.isSafeInteger(a.block_number)||a.block_number<=0||
       !address(from)||!address(to)||from===to||from!==mint&&to!==mint||
       !positive(a.from_token_amount)||!positive(a.to_token_amount)||!positive(a.volume_in_usd))continue
    const usd=Number(a.volume_in_usd),at=Date.parse(a.block_timestamp)
    if(!Number.isFinite(at)||at>now||at<now-900000||usd<10000||usd>Number.MAX_SAFE_INTEGER)continue
    // The DEX and data provider may choose opposite base/quote order.
    swaps.push({tx,at,side:to===mint?'buy':'sell',usd})
  }
  return swaps.sort((a,b)=>b.at-a.at)
}
