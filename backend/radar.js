import {publicSnapshot} from './health.js'
// Read a bounded prefix instead of downloading the complete public leaderboard.
import {holdings,validSize,record,latest} from './position-history.js'
export async function leaders(stream,paired=false,count=100,limit=5){
 const reader=stream.getReader(),decoder=new TextDecoder(),list=[]
 let raw='',depth=0,start=-1,quoted=false,escape=false,array=false
 try{
  while(list.length<count&&raw.length<count*4000){
   const {done,value}=await reader.read()
   if(done)break
   let i=raw.length
   raw+=decoder.decode(value,{stream:true})
   for(;i<raw.length&&list.length<count;i++){
    const c=raw[i]
    if(!array){
     if(c==='['){if(!/"leaderboardRows"\s*:\s*$/.test(raw.slice(0,i)))throw Error('Unknown list');array=true}
     continue
    }
    if(escape){escape=false;continue}
    if(quoted&&c==='\\'){escape=true;continue}
    if(c==='"'){quoted=!quoted;continue}
    if(quoted)continue
    if(c==='{'&&depth++===0)start=i
    if(c==='}'&&--depth===0){
     const row=JSON.parse(raw.slice(start,i+1))
     const w=Object.fromEntries(row.windowPerformances||[])
     list.push({address:row.ethAddress,month:+w.month?.pnl,all:+w.allTime?.pnl})
    }
   }
  }
 }finally{reader.cancel().catch(()=>{})}
 if(list.length!==count)throw Error('Incomplete leaderboard')
 const valid=[...new Map(list.filter(x=>/^0x[0-9a-f]{40}$/i.test(x.address)&&Number.isFinite(x.month)).map(x=>[x.address.toLowerCase(),x])).values()]
 const winners=valid.filter(x=>x.month>0&&Number.isFinite(x.all)&&x.all>0).sort((a,b)=>b.month-a.month).slice(0,limit)
 const laggards=valid.filter(x=>x.month<0).sort((a,b)=>a.month-b.month).slice(0,limit)
 return paired?{winners,laggards}:winners
}
export function summarize(states){
 const coins=new Map()
 for(const s of states){
  for(const {position:p} of s.assetPositions){
   if(!p||!Number.isFinite(+p.positionValue)||!Number.isFinite(+p.szi)||!/^\w{1,24}$/.test(p.coin)||!(+p.positionValue>0)||!(Math.abs(+p.szi)>0))continue
   const r=coins.get(p.coin)||{coin:p.coin,long:0,short:0,levels:[]}
   r[+p.szi>0?'long':'short']+=+p.positionValue
   if(+p.liquidationPx>0&&Number.isFinite(+p.liquidationPx))r.levels.push({price:+p.liquidationPx,value:+p.positionValue})
   coins.set(p.coin,r)
  }
 }
 return [...coins.values()].sort((a,b)=>b.long+b.short-a.long-a.short)
}
async function capture(){
  const deadline=AbortSignal.timeout(8200)
  const res=await fetch('https://stats-data.hyperliquid.xyz/Mainnet/leaderboard',{signal:deadline})
  if(!res.ok)throw Error('No leaderboard')
  const {winners,laggards}=await leaders(res.body,true,500,15)
  const group=[...winners,...laggards]
  const read=async w=>{
   const r=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'clearinghouseState',user:w.address}),signal:deadline})
   if(!r.ok)throw Error()
   const data=await r.json()
   if(!Array.isArray(data.assetPositions)||!(Math.abs(Date.now()-Number(data.time))<600000))throw Error()
   if(data.assetPositions.some(row=>!row?.position||!validSize(row.position.szi)||
      !validSize(row.position.positionValue)||+row.position.positionValue<0))throw Error('Invalid position')
   return data
  }
  // Alternate cohorts so slow responses don't starve the second group.
  const order=group.map((_,i)=>i).sort((a,b)=>
   (a<winners.length?a:a-winners.length)-(b<winners.length?b:b-winners.length))
  const results=group.map(()=>({status:'rejected'}))
  while(order.length&&!deadline.aborted){
   const ids=order.splice(0,6)
   const batch=await Promise.allSettled(ids.map(i=>read(group[i])))
   ids.forEach((id,i)=>{results[id]=batch[i]})
  }
  function side(batch){
   const states=batch.filter(r=>r.status==='fulfilled').map(r=>r.value)
   return states.length>=3?{accounts:states.length,selected:batch.length,items:summarize(states)}:null
  }
  const primary=side(results.slice(0,winners.length))
  if(!primary)throw Error('Insufficient accounts')
  const at=Date.now()
  const groups={winners:holdings(winners,results.slice(0,winners.length)),laggards:holdings(laggards,results.slice(winners.length))}

  const top=results.flatMap(r=>r.status==='fulfilled'?r.value.assetPositions.map(x=>x.position):[])
    .filter(p=>p&&['SOL','BTC','ETH'].includes(p.coin)&&Number.isFinite(+p.szi)&&+p.szi!==0&&Number.isFinite(+p.unrealizedPnl)&&+p.unrealizedPnl>0)
    .map(p=>({coin:p.coin,side:+p.szi>0?'Long':'Short',pnl:+p.unrealizedPnl,leverage:+p.leverage?.value||null}))
    .sort((a,b)=>b.pnl-a.pnl)
  return {groups,sample:{success:true,at,...primary,laggards:side(results.slice(winners.length)),sample:500,limit:15,top}}
}
const cadence=600000
export async function sampleMarkets(db,scheduledTime){
 if(!db||!Number.isFinite(scheduledTime))throw Error('Missing scheduler configuration')
 const current=await latest(db).catch(()=>null)
 if(current && current.at>=scheduledTime)return current
 const {groups,sample}=await capture()
 return record(db,sample.at,groups,sample)
}
export async function radar(db){
 // Reads must work before the first cron run and must not write history.
 const current=db?await latest(db).catch(()=>null):null
 const age=current?Date.now()-current.at:Infinity
 if(age>=0&&age<=cadence+90000)return current
 try{
  const fresh=await publicSnapshot('hl-pair-4',300000,async()=> (await capture()).sample)
  if(!current||fresh.at>=current.at)return fresh
 }catch{}
 if(current&&age>=0&&age<86400000)return {...current,stale:true}
 throw Error('Sample unavailable')
}
