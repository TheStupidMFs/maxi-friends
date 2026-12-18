// The preview is scoped to this exact mint and PumpSwap pool, never a ticker match.
const mint='E3jahqz3Gk3Tc5wzwjzNxGUw2Rs3ZyVkXLwaCtsepump'
const pool='64KY59RnFSD4pbEKwHTJkxgUba7dv8Dza5MdxZMYwFxT'
const sol='So11111111111111111111111111111111111111112'
export const stuck=Object.freeze({
  id:'solana:'+mint,assetKey:'solana:'+mint,chainId:'solana',tokenAddress:mint,pairAddress:pool,
  name:'Stuck to 5M',symbol:'STUCK',source:'DEX Screener',unverified:true
})
export const isPilot=(slug,dex)=>dex==null?slug==='stuck':dex===stuck.assetKey
export const ranges={'1d':1,'7d':7,'30d':30,'1y':365}
export const day=86400000
export async function publicData(url){
  const request=()=>fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(18000)})
  let res
  try{res=await request()}catch(error){
    // Some provider errors have no CORS headers, so fetch fails before a
    // response is readable. Back off once. Never loop or retry HTTP errors.
    if(!(error instanceof TypeError)||!url.startsWith('https://api.geckoterminal.com/'))throw error
    await new Promise(done=>setTimeout(done,6000+Math.random()*2000))
    if(document.hidden||!navigator.onLine)throw error
    res=await request()
  }
  if(!res.ok)throw Error('Market provider unavailable')
  return res.json()
}
export function readQuote(data){
  const p=data.pairs?.find(x=>x.chainId==='solana'&&x.baseToken?.address===mint&&
    x.pairAddress===pool&&x.quoteToken?.address===sol)
  if(!p||!(+p.priceUsd>0)||!Number.isFinite(+p.priceUsd))throw Error('Pool quote unavailable')
  return {...stuck,priceUsd:+p.priceUsd,volume24hUsd:p.volume?.h24,change24h:p.priceChange?.h24,
    liquidityUsd:p.liquidity?.usd,marketCapUsd:p.marketCap,change1h:p.priceChange?.h1,
    image:/^https:\/\/cdn\.dexscreener\.com\//.test(p.info?.imageUrl)?p.info.imageUrl:'',
    updatedAt:new Date().toISOString()}
}
export const getQuote=async()=>readQuote(await publicData('https://api.dexscreener.com/latest/dex/tokens/'+mint))

// Normalize public swaps here. A TKS adapter can supply the same rows later.
// A signature may have multiple swaps. Deduplicate by event ID, not wallet or signature.
const address=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const signature=/^[1-9A-HJ-NP-Za-km-z]{64,88}$/
export function swaps(data,now=Date.now()){
  const seen=new Set(),result=[]
  for(const {id,attributes:t} of data.data){
    if(!id||seen.has(id)||!t||t.is_anomalous||typeof t.tx_from_address!=='string'||typeof t.tx_hash!=='string'||!address.test(t.tx_from_address)||!signature.test(t.tx_hash))continue
    const buy=t.to_token_address===mint&&t.from_token_address===sol
    const sell=t.from_token_address===mint&&t.to_token_address===sol
    if(!buy&&!sell)continue
    const time=Date.parse(t.block_timestamp)
    const price=Number(buy?t.price_to_in_usd:t.price_from_in_usd)
    const amount=Number(buy?t.to_token_amount:t.from_token_amount),volume=Number(t.volume_in_usd)
    if(!(time<=now&&time>=now-day)||![price,amount,volume].every(x=>Number.isFinite(x)&&x>0))continue
    seen.add(id)
    result.push({time,price,amount,volume,wallet:t.tx_from_address,hash:t.tx_hash,side:buy?'Buy':'Sell'})
  }
  return result.sort((a,b)=>b.time-a.time)
}
export const getSwaps=async()=>swaps(await publicData('https://api.geckoterminal.com/api/v2/networks/solana/pools/'+pool+'/trades'))
export function byWallet(rows){
  const wallets=new Map()
  for(const {wallet,side,volume} of rows){
    const item=wallets.get(wallet)||{wallet,Buy:0,Sell:0,volume:0}
    item[side]++
    item.volume+=volume
    wallets.set(wallet,item)
  }
  return [...wallets.values()].sort((a,b)=>b.volume-a.volume)
}

export function chartOptions(search){
  const params=new URLSearchParams(search)
  const advanced=params.get('view')==='advanced'
  const range=params.get('range'),style=params.get('style'),wallet=params.get('wallet'),side=params.get('side')
  return {advanced,range:Object.hasOwn(ranges,range)?range:'1d',
    candles:style==='candles'||(advanced&&style!=='line'),
    wallet:advanced&&address.test(wallet||'')?wallet:'',
    side:advanced&&['Buy','Sell'].includes(side)?side:''}
}
export function chartLink({advanced,range,candles,wallet,side}){
  const params=new URLSearchParams({asset:'stuck'})
  if(advanced)params.set('view','advanced')
  if(range!=='1d')params.set('range',range)
  if(candles!==advanced)params.set('style',candles?'candles':'line')
  if(advanced&&wallet)params.set('wallet',wallet)
  if(advanced&&side)params.set('side',side)
  return '/markets/?'+params
}

// Dollar volume per token, weighted by units across the visible sample.
export function tradeSummary(rows){
  const empty=()=>({count:0,volume:0,units:0,average:null})
  const result={Buy:empty(),Sell:empty()}
  for(const trade of rows){
    const group=result[trade.side]
    group.count++
    group.volume+=trade.volume
    group.units+=trade.amount
    group.average=group.volume/group.units
  }
  return result
}
