// USD notional is a snapshot, not a change in contracts or a long/short ratio.
const num=x=>(typeof x==='number'||typeof x==='string'&&x.trim())&&Number.isFinite(+x)?+x:null
export function markets(raw){
 const [meta,values]=raw
 if(!Array.isArray(values)||meta?.universe?.length!==values.length)throw Error('Incomplete market response')
 const rows=[]
 meta.universe.forEach(({name,isDelisted},i)=>{
  const v=values[i]
  if(isDelisted||!v||typeof name!=='string'||!/^[a-zA-Z0-9_-]{1,24}$/.test(name))return
  const price=num(v.markPx),before=num(v.prevDayPx),size=num(v.openInterest),volume=num(v.dayNtlVlm),rate=num(v.funding)
  if(!(price>0)||size===null||size<0||volume===null||volume<0||rate===null)return
  rows.push({name,price,volume,oi:price*size,funding:rate*100,change:before>0?(price/before-1)*100:null})
 })
 if(!rows.length)throw Error('No prices')
 return rows.sort((a,b)=>b.volume-a.volume)
}
export function returns(series,coins,interval,end,period){
 const sets=series.map((data,i)=>new Map(data.filter(p=>p.s===coins[i]&&p.i===interval&&num(p.c)>0&&Number.isSafeInteger(p.T)&&p.T<end&&p.T>=end-period).map(p=>[p.T,+p.c])))
 const times=[...sets[0].keys()].filter(t=>sets.every(m=>m.has(t))).sort((a,b)=>a-b)
 const stride=interval==='15m'?900000:interval==='1h'?3600000:14400000
 if(times.length<2||times.at(-1)<end-stride*2||times[0]>end-period+stride*2||times.some((t,i)=>i&&t-times[i-1]!==stride))throw Error('Incomplete history')
 return times.map(t=>({t,values:sets.map(m=>100*(m.get(t)/m.get(times[0])-1))}))
}
export function checkLevels(levels,quotes,at){
 return levels.map(l=>{
  const row=quotes.find(q=>q.name===l.name)
  if(!row||l.hit||at<=l.created)return l
  return (l.above?row.price>=l.target:row.price<=l.target)?{...l,hit:at,observed:row.price}:l
 })
}
