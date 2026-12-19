// Group by actual interval. A SOL swap never supplies a USD quote.
export function buckets(rows,step){
  const groups=new Map()
  for(const row of rows){
    const time=Math.floor(row.time/step)*step
    if(!groups.has(time))groups.set(time,[])
    groups.get(time).push(row)
  }
  return groups
}
export function timeline(points,step,compact){
  const ticks=[]
  let previous
  for(const p of points){
    if(!compact&&previous!=null)
      for(let t=previous+step;t<p.timestamp;t+=step)ticks.push({time:t/1000})
    ticks.push({time:p.timestamp/1000,open:p.open,high:p.high,low:p.low,close:p.close,value:p.close})
    previous=p.timestamp
  }
  return ticks
}
