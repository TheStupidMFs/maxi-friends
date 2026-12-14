// Identical contract and time checks for the Worker and keyless public fallback.
const periods={'1d':['minute',15,96,900],'7d':['hour',1,168,3600],'30d':['hour',4,180,14400],'1y':['day',1,365,86400]}
export const sameAddress=(a,b)=>!!a&&!!b&&(a===b||(/^0x[\da-f]{40}$/i.test(a)&&a.toLowerCase()===b.toLowerCase()))
export function networkId(chain){
  if(!/^[a-z0-9-]{1,32}$/.test(chain||''))throw Error('Unsupported chain')
  return new Map(Object.entries({ethereum:'eth',polygon:'polygon_pos',avalanche:'avax',optimism:'optimism',zksync:'zksync',ton:'ton',pulsechain:'pulsechain',cronos:'cro',linea:'linea',fantom:'ftm'})).get(chain)||chain
}
export function poolURL({chain,pool,range,token='base'}){
  if(!Object.hasOwn(periods,range)||!/^[a-zA-Z0-9_-]{20,120}$/.test(pool||'')||!/^[a-zA-Z0-9._:-]{2,120}$/.test(token)||token.includes('..'))throw Error('Invalid pool')
  const [unit,aggregate,limit]=periods[range]
  return 'https://api.geckoterminal.com/api/v2/networks/'+networkId(chain)+'/pools/'+pool+'/ohlcv/'+unit+'?aggregate='+aggregate+'&limit='+limit+'&currency=usd&token='+encodeURIComponent(token)
}
export function poolHistory(data,{pool,range,token='base'},now=Date.now()){
  const {base,quote}=data.meta||{}
  if(token!=='base'&&![base,quote].some(x=>sameAddress(token,x?.address)))throw Error('Token mismatch')
  const [,,limit,interval]=periods[range]
  const samples=new Map()
  for(const [time,,,,close] of data.data.attributes.ohlcv_list){
    const timestamp=time*1000,price=Number(close)
    if(timestamp<=now&&timestamp>=now-limit*interval*1000&&price>0&&Number.isFinite(price))samples.set(timestamp,price)
  }
  const points=[...samples].map(([timestamp,price])=>({timestamp,price})).sort((a,b)=>a.timestamp-b.timestamp)
  if(points.length<2)throw Error('No price samples')
  const prices=points.map(x=>x.price),openUsd=prices[0],currentUsd=prices.at(-1)
  const last=points.at(-1).timestamp
  return {success:true,source:'GeckoTerminal',sourceUrl:'https://www.geckoterminal.com/',updatedAt:new Date(last).toISOString(),
    asset:{id:pool,name:token==='base'||sameAddress(token,base?.address)?base?.name:quote?.name},range,points,
    partial:last-points[0].timestamp<limit*interval*900,stale:now-last>interval*2000,
    stats:{openUsd,currentUsd,highUsd:Math.max(...prices),lowUsd:Math.min(...prices),changePercent:(currentUsd/openUsd-1)*100}}
}
