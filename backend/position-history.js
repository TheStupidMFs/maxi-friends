// Keep signed sizes private. Only return changes for addresses in the same
// monthly cohort at both ends. A flip means a change of sign between samples.
const majors=['SOL','BTC','ETH']
const interval=300000, day=86400000
export const validSize=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(+v)
export function holdings(wallets,results){
 const positions={}
 results.forEach((r,i)=>{
  if(r.status!=='fulfilled')return
  const amounts={SOL:0,BTC:0,ETH:0}
  for(const {position:p} of r.value.assetPositions){
   if(!p||!majors.includes(p.coin))continue
   if(!validSize(p.szi))return
   amounts[p.coin]=+p.szi
  }
  positions[wallets[i].address.toLowerCase()]=amounts
 })
 return positions
}
export function changes(before,after){
 const result={}
 for(const side of ['winners','laggards']){
  const keys=Object.keys(after[side]).filter(k=>Object.hasOwn(before[side],k))
  if(keys.length<3)continue
  result[side]={matched:keys.length}
  for(const coin of majors){
   let delta=0,flips=0,changed=0,longChange=0,shortChange=0,toLong=0
   for(const key of keys){
    const a=before[side][key][coin],b=after[side][key][coin]
    delta+=b-a
    longChange+=Math.max(0,b)-Math.max(0,a)
    shortChange+=Math.max(0,-b)-Math.max(0,-a)
    if(a*b<0){flips++;if(b>0)toLong++}
    if(a!==b)changed++
   }
   result[side][coin]={delta:+delta.toFixed(8),flips,changed,toLong,longChange:+longChange.toFixed(8),shortChange:+shortChange.toFixed(8)}
  }
 }
 return result
}
// One aggregate for all readers. Private holdings are never selected by the GET route.
export async function latest(db){
 const row=await db.prepare('SELECT payload FROM market_major_latest WHERE id=1').first()
 return row?JSON.parse(row.payload):null
}
export async function record(db,at,groups,sample){
 const bucket=Math.floor(at/interval)
 await db.prepare('CREATE TABLE IF NOT EXISTS market_major_samples (bucket INTEGER PRIMARY KEY, at INTEGER NOT NULL, positions TEXT NOT NULL)').run()
 await db.prepare('CREATE TABLE IF NOT EXISTS market_major_latest (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, payload TEXT NOT NULL)').run()
 async function prior(period){
  const target=at-period,index=Math.floor(target/interval)
  const old=await db.prepare('SELECT at, positions FROM market_major_samples WHERE bucket BETWEEN ? AND ? ORDER BY abs(at-?) LIMIT 1')
   .bind(index-1,index+1,target).first()
  if(!old||Math.abs(target-old.at)>interval)return null
  return {from:old.at,...changes(JSON.parse(old.positions),groups)}
 }
 const [hour,movement]=await Promise.all([prior(day/24),prior(day)])
 const payload={...sample,at,hour,movement}
 await db.batch([
  db.prepare('INSERT OR IGNORE INTO market_major_samples (bucket,at,positions) VALUES (?,?,?)').bind(bucket,at,JSON.stringify(groups)),
  db.prepare('DELETE FROM market_major_samples WHERE bucket < ?').bind(bucket-2*day/interval),
  db.prepare(`INSERT INTO market_major_latest (id,at,payload) VALUES (1,?,?)
   ON CONFLICT(id) DO UPDATE SET at=excluded.at,payload=excluded.payload
   WHERE excluded.at >= (market_major_latest.at - market_major_latest.at % 300000) + 300000`).bind(at,JSON.stringify(payload))
 ])
 return payload
}
