import {accuracy,sectors} from '../seasons/rules.js'
import {coins,day} from '../community/rules.js'
import {handleMarketDataRoute} from './market-data.js'
export const marketTables=[
 'sx_vote(owner INTEGER,day TEXT,coin TEXT,choice TEXT,PRIMARY KEY(owner,day,coin))',
 'sx_watch(owner INTEGER,address TEXT,label TEXT,PRIMARY KEY(owner,address))'
]
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function addressOK(address){
 if(typeof address!=='string'||address.length<32||address.length>44)return false
 let n=0n
 for(const c of address){
  const k=alphabet.indexOf(c)
  if(k<0)return false
  n=58n*n+BigInt(k)
 }
 const leading=address.match(/^1*/)[0].length
 return leading+(n?Math.ceil(n.toString(2).length/8):0)===32
}
async function movements(env,address){
 const url=env.HELIUS_API_KEY?'https://mainnet.helius-rpc.com/?api-key='+encodeURIComponent(env.HELIUS_API_KEY):'https://api.mainnet-beta.solana.com'
 const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(6000),
 body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getSignaturesForAddress',params:[address,{limit:6,commitment:'finalized'}]})})
 if(!res.ok)throw Error()
 const {result}=await res.json()
 if(!Array.isArray(result))throw Error()
 return result.filter(x=>/^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(x.signature)).map(x=>({signature:x.signature,time:x.blockTime?x.blockTime*1000:null,failed:!!x.err}))
}
export async function wallets(ctx){
 const {q,id,env,read,write,b,str,ok,fail,params}=ctx
 if(write){
  if(!addressOK(b.address))fail(400,'Enter a public Solana address only.')
  if(b.action==='forget')await q('DELETE FROM sx_watch WHERE owner=? AND address=?',id,b.address).run()
  else if(b.action==='follow'){
   const result=await q('INSERT OR IGNORE INTO sx_watch SELECT ?,?,? WHERE (SELECT count(*) FROM sx_watch WHERE owner=?)<?',id,b.address,str(b.label,28),id,ctx.plus?50:6).run()
   if(!result.meta.changes)fail(409,ctx.plus?'Already followed or 50 addresses saved.':'Already followed or six addresses saved.')
  }else fail(400,'Choose a wallet action.')
  return ok({})
 }
 const wallets=await read(q('SELECT address,label FROM sx_watch WHERE owner=? ORDER BY label',id))
 if(params.get('list')==='1')return ok({wallets})
 const results=[]
 for(let i=0;i<wallets.length;i+=5)results.push(...await Promise.allSettled(wallets.slice(i,i+5).map(w=>movements(env,w.address))))
 return ok({wallets:wallets.map((w,i)=>({...w,unavailable:results[i].status==='rejected'})),
  events:results.flatMap((r,i)=>(r.value||[]).map(x=>({...x,...wallets[i]}))).sort((a,b)=>b.time-a.time)})
}
export async function briefing({id,q,env,s}){
 const locked=!await q('SELECT 1 FROM attendance WHERE employee_id=? AND clock_in_date=?',id,s.today).first()
 if(locked)return {locked}
 const saved=(await q('SELECT symbol FROM maxi_market_watchlists WHERE employee_id=?',id).all()).results.map(x=>x.symbol).filter(c=>coins.includes(c))
 const yesterday=new Date(Date.parse(s.today)-day).toISOString().slice(0,10)
 const close=await q('SELECT stamp,payload FROM cm_closes WHERE day=?',yesterday).first()
 const base=close?JSON.parse(close.payload):[]
 const url=new URL('https://maxifriends.com/market/assets')
 const current=await handleMarketDataRoute(new Request(url),url,env,{}, {json:x=>x}).catch(()=>null)
 const items=(saved.length?saved:['BTC','ETH','SOL']).map(coin=>{
  const x=current?.assets?.find(a=>a.symbol===coin),then=base.find(a=>a.coin===coin)?.price
  return {coin,price:x?.priceUsd??null,change:x?.change24h??null,overnight:then>0&&x?.priceUsd>0?(x.priceUsd/then-1)*100:null}
 })
 return {items,stamp:close?.stamp||null,updated:current?.updatedAt||null,stale:!!current?.stale,source:current?.source||'',personal:!!saved.length}
}
export async function markets(ctx){
 const {q,id,read,write,b,ok,fail,s,now,visible,access,plus,publicOnly}=ctx
 if(write){
  publicOnly()
  if(!coins.includes(b.coin)||!['Bullish','Bearish','Neutral','Clear'].includes(b.choice))fail(400,'Pick a market and sentiment.')
  if(b.choice==='Clear')await q('DELETE FROM sx_vote WHERE owner=? AND day=? AND coin=?',id,s.today,b.coin).run()
  else await q('INSERT OR REPLACE INTO sx_vote VALUES(?,?,?,?)',id,s.today,b.coin,b.choice).run()
  return ok({})
 }
 const [votes,calls,posts,personal]=await Promise.all([
  read(q(`SELECT v.coin,v.choice,count(*) total,max(v.owner=?) mine FROM sx_vote v JOIN employees e ON v.owner=e.id WHERE v.day=? AND ${visible} AND ${access} GROUP BY v.coin,v.choice`,id,s.today,id,id)),
  read(q(`SELECT c.owner,e.display_name name,c.coin,c.days,c.created,c.checked,c.result,c.opening,c.goal
   FROM cm_calls c JOIN employees e ON e.id=c.owner WHERE ${visible} AND ${access} AND (c.result IN ('hit','miss') OR c.created>=?) ORDER BY c.checked,c.id`,id,id,now-2*day)),
  read(q(`SELECT p.body,unixepoch(p.created_at)*1000 stamp FROM maxi_floor_posts p JOIN employees e ON e.id=p.employee_id WHERE p.status='active' AND ${visible} AND ${access}
   AND p.created_at>=datetime(?/1000,'unixepoch') AND instr(p.body,'$')>0 ORDER BY p.id DESC LIMIT 1000`,id,id,now-2*day)),
  id?briefing(ctx):null])
 const grouped=new Map()
 for(const c of calls){
  if(!grouped.has(c.owner))grouped.set(c.owner,[])
  grouped.get(c.owner).push(c)
 }
 const board=Array.from(grouped,([owner,rows])=>({owner,name:rows[0].name,...accuracy(rows)})).filter(x=>x.n>=5)
  .sort((a,b)=>b.score-a.score||b.best-a.best||b.n-a.n).slice(0,30)
 const trends=Object.entries(sectors).map(([sector,symbols])=>{
  const pattern=new RegExp('(?:^|[^A-Z0-9_$])\\$('+symbols.join('|')+')(?![A-Z0-9_])','i')
  const events=posts.filter(p=>pattern.test(p.body)).map(p=>p.stamp).concat(calls.filter(x=>x.created>=now-2*day&&symbols.includes(x.coin)).map(x=>x.created))
  const recent=events.filter(t=>t>=now-day).length,prior=events.length-recent
  return {sector,symbols,recent,prior,delta:recent-prior}
 }).sort((a,b)=>b.delta-a.delta||b.recent-a.recent)
 const mine=grouped.get(id)||[]
 const breakdown=plus?['Above','Below',...coins,...[1,7,30,90].map(n=>n+'d')].map(label=>({label,...accuracy(mine.filter(c=>[c.coin,c.days+'d',c.goal>c.opening?'Above':'Below'].includes(label)))})).filter(x=>x.n):null
 return ok({votes,board,trends,personal,breakdown})
}
