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
// Both the Worker and browser validate and normalize the same provider rows.
export function candles(rows,provider,now=Date.now()){
  const unique=new Map()
  for(const row of rows||[]){
    if(!Array.isArray(row))continue
    const [time,open,high,low,close,volume]=provider==='coinbase'
      ?[row[0],row[3],row[2],row[1],row[4],row[5]]:row
    const timestamp=Number(time)*1000,price=Number(close)
    if(!Number.isSafeInteger(timestamp)||timestamp<=0||timestamp>now||!Number.isFinite(price)||price<=0)continue
    const item={timestamp,price}
    if([open,high,low].every(v=>Number.isFinite(Number(v))&&Number(v)>0)){
      if(Number(high)<Math.max(Number(open),price)||Number(low)>Math.min(Number(open),price))continue
      Object.assign(item,{open:Number(open),high:Number(high),low:Number(low),close:price,
        volume:volume!=null&&volume!==''&&Number.isFinite(Number(volume))&&Number(volume)>=0?Number(volume):null})
    }
    unique.set(timestamp,item)
  }
  return [...unique.values()].sort((a,b)=>a.timestamp-b.timestamp)
}

export function seriesPayload(asset,range,points,source,sourceUrl,stepMs,now=Date.now()){
  const windowMs=periods[range][2]*periods[range][3]*1000
  const last=points.at(-1)?.timestamp
  points=points.filter(p=>p.timestamp>=last-windowMs && p.price>0 && Number.isFinite(p.price))
  if(points.length<2)throw Error('Insufficient samples in the requested period')
  const first=points[0],currentUsd=points.at(-1).price
  const hasCandles=points.every(p=>p.open>0 && p.low>0 && p.high>0)
  const openUsd=hasCandles?first.open:first.price
  const gaps=stepMs && points.some((p,i)=>i && p.timestamp-points[i-1].timestamp>stepMs*1.5)
  return {success:true,asset,range,source,sourceUrl,points,hasCandles,stepMs,
    updatedAt:new Date(last).toISOString(),partial:!!gaps||last-first.timestamp+(stepMs||0)<windowMs,
    stale:now-last>2*(stepMs||windowMs/100),
    stats:{openUsd,currentUsd,highUsd:Math.max(...points.map(p=>hasCandles?p.high:p.price)),
      lowUsd:Math.min(...points.map(p=>hasCandles?p.low:p.price)),changePercent:(currentUsd-openUsd)/openUsd*100}}
}

export function poolHistory(data,{chain,pool,range,token='base'},now=Date.now()){
  const {base,quote}=data.meta||{}
  if(token!=='base'&&![base,quote].some(x=>sameAddress(token,x?.address)))throw Error('Token mismatch')
  const [,,limit,interval]=periods[range]
  const points=candles(data.data.attributes.ohlcv_list,'gecko',now).filter(p=>p.timestamp>=now-limit*interval*1000)
  return {...seriesPayload({id:pool,name:token==='base'||sameAddress(token,base?.address)?base?.name:quote?.name},range,points,'GeckoTerminal','https://www.geckoterminal.com/',interval*1000,now),chain,pool,token}
}
