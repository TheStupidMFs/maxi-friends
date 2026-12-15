import {publicSnapshot} from './health.js'
// Read a bounded prefix instead of downloading the complete public leaderboard.
export async function leaders(stream,paired=false){
 const reader=stream.getReader(),decoder=new TextDecoder(),list=[]
 let raw='',depth=0,start=-1,quoted=false,escape=false,array=false
 try{
  while(list.length<100&&raw.length<400000){
   const {done,value}=await reader.read()
   if(done)break
   let i=raw.length
   raw+=decoder.decode(value,{stream:true})
   for(;i<raw.length&&list.length<100;i++){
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
 if(list.length!==100)throw Error('Incomplete leaderboard')
 const valid=[...new Map(list.filter(x=>/^0x[0-9a-f]{40}$/i.test(x.address)&&Number.isFinite(x.month)).map(x=>[x.address.toLowerCase(),x])).values()]
 const winners=valid.filter(x=>x.month>0&&x.all>0).sort((a,b)=>b.month-a.month).slice(0,5)
 const laggards=valid.filter(x=>x.month<0).sort((a,b)=>a.month-b.month).slice(0,5)
 return paired?{winners,laggards}:winners
}
export function summarize(states){
 const coins=new Map()
 for(const s of states){
  for(const {position:p} of s.assetPositions){
   if(!p||!/^\w{1,24}$/.test(p.coin)||!(+p.positionValue>0)||!(Math.abs(+p.szi)>0))continue
   const r=coins.get(p.coin)||{coin:p.coin,long:0,short:0,levels:[]}
   r[+p.szi>0?'long':'short']+=+p.positionValue
   if(+p.liquidationPx>0&&Number.isFinite(+p.liquidationPx))r.levels.push({price:+p.liquidationPx,value:+p.positionValue})
   coins.set(p.coin,r)
  }
 }
 return [...coins.values()].sort((a,b)=>b.long+b.short-a.long-a.short)
}
export function radar(){
 return publicSnapshot('hl-pair-2',300000,async()=>{
  const res=await fetch('https://stats-data.hyperliquid.xyz/Mainnet/leaderboard',{signal:AbortSignal.timeout(8000)})
  if(!res.ok)throw Error('No leaderboard')
  const {winners,laggards}=await leaders(res.body,true)
  const group=[...winners,...laggards]
  const results=await Promise.allSettled(group.map(async w=>{
   const r=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'clearinghouseState',user:w.address}),signal:AbortSignal.timeout(5500)})
   if(!r.ok)throw Error()
   const data=await r.json()
   if(!Array.isArray(data.assetPositions)||!(Math.abs(Date.now()-Number(data.time))<600000))throw Error()
   return data
  }))
  function side(batch){
   const states=batch.filter(r=>r.status==='fulfilled').map(r=>r.value)
   return states.length>=3?{accounts:states.length,selected:batch.length,items:summarize(states)}:null
  }
  const primary=side(results.slice(0,winners.length))
  if(!primary)throw Error('Insufficient accounts')
  return {success:true,at:Date.now(),...primary,laggards:side(results.slice(winners.length)),sample:100}
 })
}
