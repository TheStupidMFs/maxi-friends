// Read-only RugCheck reports. Never forward request headers, caller options, or wallet data.
// https://fluxrpc.com/docs/rugcheck/getTokenReport
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function validMint(mint) {
  if(typeof mint!=='string'||mint.length<32||mint.length>44)return false
  let n=0n
  for(const c of mint) {
    const digit=alphabet.indexOf(c)
    if(digit<0)return false
    n=n*58n+BigInt(digit)
  }
  return n!==0n&&mint.match(/^1*/)[0].length+Math.ceil(n.toString(2).length/8)===32
}

const text=(v,max)=>typeof v==='string'?v.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().slice(0,max):''
const number=v=>Number.isFinite(v)&&v>=0?v:null
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null
const percent=v=>v<=100?number(v):null
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
function authority(data,key) {
  // null explicitly means revoked. An absent field is unknown.
  const values=[data[key],data.token?.[key]].filter(v=>v!==undefined)
  if(values.some(validMint))return true
  return values.length&&values.every(v=>v===null)?false:null
}

function pool(market) {
  const lp=market.lp
  const liquidity=number(lp.baseUSD)!==null&&number(lp.quoteUSD)!==null?number(lp.baseUSD+lp.quoteUSD):null
  return {name:text(market.marketType,36),liquidity,lockedPct:percent(lp.lpLockedPct)}
}

function holderBreakdown(data,markets) {
  const top=Array.isArray(data.topHolders)?data.topHolders.slice(0,20):[]
  const unknown={topHolderPct:null,topHolderCount:null,knownPoolPct:null,topExPoolPct:null}
  if(!top.length||top.some(h=>percent(h?.pct)===null))return unknown
  const sum=top.reduce((total,h)=>total+h.pct,0)
  if(sum>100.00001)return unknown
  const raw={...unknown,topHolderCount:top.length,topHolderPct:Math.min(sum,100)}
  if(!top.every(h=>validMint(h.owner)&&validMint(h.address))||!markets)return raw
  const pools=new Set(),vaults=new Set()
  for(const market of markets){
    if(validMint(market.pubkey))pools.add(market.pubkey)
    for(const id of [market.liquidityA,market.liquidityB])if(validMint(id))vaults.add(id)
  }
  if(!object(data.knownAccounts)&&!pools.size&&!vaults.size)return raw
  // Count each token account once, even if owner AND vault identify the same pool.
  const isPool=h=>pools.has(h.owner)||vaults.has(h.address)||
    data.knownAccounts?.[h.owner]?.type==='AMM'||data.knownAccounts?.[h.address]?.type==='AMM'
  const pooled=top.reduce((n,h)=>n+(isPool(h)?h.pct:0),0)
  return {...raw,knownPoolPct:Math.min(raw.topHolderPct,pooled),topExPoolPct:Math.max(0,raw.topHolderPct-pooled)}
}

export function tokenReport(data,mint) {
  if(!object(data)||data.mint!==mint||data.error||data.token?.isInitialized===false)throw Error('Invalid report')
  const score=number(data.score)>0?percent(data.score_normalised):null
  const flags=Array.isArray(data.risks)?data.risks:null
  const items=(flags||[]).filter(r=>object(r)&&text(r.name,96))
    .sort((a,b)=>Number(b.level==='danger')-Number(a.level==='danger')||(number(b.score)||0)-(number(a.score)||0))
    .map(r=>({name:text(r.name,96),description:text(r.description,300),
      level:['danger','warn','info'].includes(r.level)?r.level:null,value:text(r.value,72)}))
  const risks=items.filter(r=>r.level!=='info')
  const notes=items.filter(r=>r.level==='info')
  if(score===null&&!risks.length)throw Error('No score or risk details')
  const riskCount=flags&&items.length===flags.length&&items.every(r=>r.level)?risks.length:null
  // Use RugCheck's raw bands. Avoid a positive rating if the provider's
  // normalized score or a severe individual finding clearly contradicts it.
  const inconsistent=data.score<1000&&(score>40||risks.some(r=>r.level==='danger'))
  const level=score===null||riskCount===null||inconsistent?null:data.score>5000?'danger':data.score>=1000?'warning':'good'
  const markets=Array.isArray(data.markets)?data.markets:null
  const matching=(markets||[]).filter(m=>object(m?.lp)&&[m.lp.baseMint,m.lp.quoteMint].includes(mint))
  const pools=matching.map(pool)
    .sort((a,b)=>(b.liquidity??-1)-(a.liquidity??-1))
  const ids=matching.map(m=>m.pubkey)
  const complete=markets&&markets.length===matching.length
  const poolIds=complete&&ids.length&&ids.length<=32&&ids.every(validMint)&&new Set(ids).size===ids.length?ids.sort():null
  return {
    success:true,mint,name:text(data.tokenMeta?.name,64),symbol:text(data.tokenMeta?.symbol,20),
    score:level?score:null,level,riskCount,risks:risks.slice(0,12),notes:notes.slice(0,5),
    mintAuthority:authority(data,'mintAuthority'),freezeAuthority:authority(data,'freezeAuthority'),
    liquidity:complete&&pools.length?number(data.totalMarketLiquidity):null,
    pools:pools.slice(0,8),poolCount:markets?pools.length:null,poolIds,
    holders:count(data.totalHolders),...holderBreakdown(data,markets?matching:null),
    networks:Array.isArray(data.insiderNetworks)?data.insiderNetworks.length:null,
    // detectedAt is token discovery time. The full report has no guaranteed generation timestamp.
    reportedAt:null,fetchedAt:new Date().toISOString()
  }
}

async function readReport(res) {
  const reader=res.body.getReader(),decoder=new TextDecoder()
  let size=0,raw=''
  for(;;) {
    const {done,value}=await reader.read()
    if(done)return JSON.parse(raw+decoder.decode())
    size+=value.byteLength
    if(size>2*1024*1024) {
      await reader.cancel()
      throw Error('Oversize report')
    }
    raw+=decoder.decode(value,{stream:true})
  }
}

// Keep at most eight distinct outstanding reads per isolate. Share only public, sanitized results.
// Never serve an expired snapshot if the provider fails. The upstream may itself cache for 10 min.
const pending=new Map()
let retryAt=0
const limited=()=>Object.assign(Error('Scan busy'),{status:429})
async function report(mint) {
  const cache=globalThis.caches?.default
  const key='https://maxifriends.com/_mf-snapshot/risk/v1/'+mint
  const saved=cache&&await cache.match(key).then(r=>r?.json()).catch(()=>null)
  const age=Date.now()-Date.parse(saved?.fetchedAt)
  if(saved?.success===true&&saved.mint===mint&&age>=0&&age<60000)return saved
  if(Date.now()<retryAt)throw limited()
  // This Worker predates support for redirect: 'error'. Never follow a
  // redirect. Manual mode returns the 3xx to the non-OK check below.
  const res=await fetch('https://api.rugcheck.xyz/v1/tokens/'+mint+'/report',{
    headers:{Accept:'application/json'},redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(5500)
  })
  if(!res.ok) {
    if(res.status===429) {
      const seconds=Number(res.headers.get('Retry-After'))||15
      retryAt=Math.max(retryAt,Date.now()+Math.min(120,Math.max(1,seconds))*1000)
      throw limited()
    }
    throw Error('Unavailable')
  }
  const payload=tokenReport(await readReport(res),mint)
  if(cache)await cache.put(key,Response.json(payload,{headers:{'Cache-Control':'public, max-age=60'}})).catch(()=>{})
  return payload
}

export async function tokenRisk(request,url,cors,json) {
  if(request.method!=='GET')return json({success:false,error:'Use GET.'},405,{...cors,Allow:'GET'})
  const mints=url.searchParams.getAll('mint')
  const [mint]=mints
  if(mints.length!==1||!validMint(mint))
    return json({success:false,error:'Enter one Solana mint address.'},400,cors)
  try {
    if(!pending.has(mint)) {
      if(pending.size>=8)throw limited()
      pending.set(mint,report(mint).finally(()=>pending.delete(mint)))
    }
    return json(await pending.get(mint),200,cors)
  }catch(error) {
    if(error.status===429)return json({success:false,error:'Too many checks. Try again shortly.'},429,
      {...cors,'Retry-After':String(Math.max(1,Math.ceil((retryAt-Date.now())/1000)))})
    return json({success:false,error:'No current report available for this mint.'},503,cors)
  }
}
