// Public, provider-generated pool activity. The authorizing accounts, their
// wallets and the tokens they individually nominate never enter the feed.
import {readSwaps} from './watch-swaps.js'
const minute=60000, day=1440*minute
const ready=new WeakSet()
const q=(db,sql,...args)=>db.prepare(sql).bind(...args)
const rows=async(...args)=>(await q(...args).all()).results
function fail(status,message){throw Object.assign(Error(message),{status})}
export function watchLimit(n){return n>=10?10:n>=5?5:n>=3?3:n>=2?2:n>=1?1:0}
const address=value=>typeof value==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)
async function install(db){
 if(ready.has(db))return
 await db.batch([
  'CREATE TABLE IF NOT EXISTS cw_holder(owner INTEGER PRIMARY KEY,quota INTEGER,checked INTEGER,attempt INTEGER)',
  'CREATE TABLE IF NOT EXISTS cw_pick(owner INTEGER,mint TEXT,PRIMARY KEY(owner,mint))',
  'CREATE TABLE IF NOT EXISTS cw_token(mint TEXT PRIMARY KEY,pool TEXT,symbol TEXT,name TEXT,price REAL,liquidity REAL,volume REAL,updated INTEGER,swapsAt INTEGER DEFAULT 0,attempt INTEGER DEFAULT 0,eligible INTEGER DEFAULT 1)',
  'CREATE TABLE IF NOT EXISTS cw_event(id INTEGER PRIMARY KEY AUTOINCREMENT,mint TEXT,pool TEXT,kind TEXT,at INTEGER,usd REAL,change REAL,tx TEXT,dedupe TEXT UNIQUE)',
  'CREATE INDEX IF NOT EXISTS cw_time ON cw_event(at)',
  'CREATE INDEX IF NOT EXISTS cw_rate ON cw_event(mint,kind,at)',
  'CREATE TABLE IF NOT EXISTS cw_tick(id INTEGER PRIMARY KEY,minute INTEGER)'
 ].map(sql=>db.prepare(sql)))
 ready.add(db)
}
// Active slots are assigned in nomination order, including after a downgrade.
// A failed background check never extends a holder's lease.
const active=`WITH ranked AS (
 SELECT p.mint,h.quota,row_number() OVER (PARTITION BY p.owner ORDER BY p.rowid) pos
 FROM cw_pick p JOIN cw_holder h ON h.owner=p.owner JOIN employees e ON e.id=p.owner
 WHERE e.status='ACTIVE' AND h.checked>?
), active AS (SELECT DISTINCT mint FROM ranked WHERE pos<=quota)`
async function ownership(env,h,owner,wallet,now){
 const assets=await h.ownedNfts(wallet,env.HELIUS_API_KEY)
 const count=new Set(assets.map(x=>x.mint).filter(Boolean)).size
 const limit=watchLimit(count)
 await q(env.DB,`INSERT INTO cw_holder VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET
  quota=excluded.quota,checked=excluded.checked,attempt=excluded.attempt WHERE excluded.checked>=checked`,owner,limit,now,now).run()
 return {count,limit}
}
const positive=n=>Number.isFinite(n)&&n>0
export function pickPool(list,mint,now){
 if(!Array.isArray(list))throw Error('Unexpected DEX response')
 const candidates=list.filter(x=>x?.chainId==='solana'&&x.baseToken?.address===mint&&address(x.pairAddress)&&
    positive(Number(x.priceUsd))&&Number.isFinite(x.liquidity?.usd)&&x.liquidity.usd>=5000&&
    typeof x.baseToken.symbol==='string'&&/^\$?[a-zA-Z0-9._-]{1,24}$/.test(x.baseToken.symbol))
 const pair=candidates.sort((a,b)=>b.liquidity.usd-a.liquidity.usd || a.pairAddress.localeCompare(b.pairAddress))[0]
 if(!pair)return null
 const {name}=pair.baseToken,symbol=pair.baseToken.symbol.replace(/^\$/,'')
 const v=pair.volume||{}
 return {mint,pool:pair.pairAddress,symbol,name:String(name||symbol).replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069<>]/g,'').slice(0,70),
  price:Number(pair.priceUsd),liquidity:pair.liquidity.usd,volume:positive(v.h24)?v.h24:0,updated:now,swapsAt:0,
  m5:v.m5,h1:v.h1,created:pair.pairCreatedAt}
}
// The token endpoint is also used by the existing Solana charts. Fall back
// on provider errors, never on an explicit below-floor liquidity reading.
function geckoPairs(result,mint){
 if(!Array.isArray(result?.data))throw Error('Unavailable')
 const base='solana_'+mint
 const token=result.included?.find(t=>t.id===base)?.attributes
 if(result.data.length&&(!token||token.address!==mint))throw Error('Unverified address')
 return result.data.filter(p=>p.relationships?.base_token?.data?.id===base).map(({attributes:a})=>({
  chainId:'solana',baseToken:token,pairAddress:a.address,priceUsd:a.base_token_price_usd,
  liquidity:{usd:Number(a.reserve_in_usd)},pairCreatedAt:Date.parse(a.pool_created_at),
  volume:{m5:Number(a.volume_usd?.m5),h1:Number(a.volume_usd?.h1),h24:Number(a.volume_usd?.h24)}
 }))
}
export async function quote(mint,now,timeout=2050){
 const dex='https://api.dexscreener.com/'
 const endpoints=[dex+'latest/dex/tokens/'+mint,dex+'tokens/v1/solana/'+mint,
  'https://api.geckoterminal.com/api/v2/networks/solana/tokens/'+mint+'/pools?include=base_token']
 const failures=[]
 for(const [i,url] of endpoints.entries()){
  try{
   const r=await fetch(url,{headers:{Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(timeout),cf:{cacheEverything:true,cacheTtl:30}})
   if(!r.ok){failures.push(r.status);continue}
   const data=await r.json()
   const pairs=i===2?geckoPairs(data,mint):Array.isArray(data)?data:data.pairs
   if(!Array.isArray(pairs))throw Error('Incomplete provider result')
   const t=pickPool(pairs,mint,now)
   if(t)return t
   if(pairs.some(x=>x?.chainId==='solana'&&x.baseToken?.address===mint)||i===2)return null
  }catch{failures.push(0)}
 }
 fail(424,failures.includes(429)?'Market providers are rate limited. Try again in a minute.':'The pool data providers did not return a usable quote. Try again shortly.')
}
const fields='t.mint,t.pool,t.symbol,t.name,t.price,t.liquidity,t.volume,t.updated,t.swapsAt'
async function publicFeed(db,now,brief){
 const cutoff=now-45*minute
 const from=' FROM active a JOIN cw_token t ON a.mint=t.mint '
 const filter=' t.eligible=1 AND t.updated>? '
 const tokens=brief?[]:await rows(db,active+' SELECT '+fields+from+' WHERE '+filter+'ORDER BY lower(t.symbol),t.mint',cutoff,now-day)
 const events=await rows(db,active+` SELECT v.id,v.mint,v.pool,t.symbol,v.kind,v.at,v.usd,v.change,v.tx`+from+
  'JOIN cw_event v ON v.mint=t.mint AND v.pool=t.pool WHERE '+filter+'AND v.at>? ORDER BY v.at DESC,v.id DESC LIMIT ?',cutoff,now-day,now-(brief?60*minute:day),brief?8:100)
 return {tokens,events,now}
}
export async function communityWatch(req,url,env,cors,h){
 const db=env.DB,action=url.pathname.slice('/watch/'.length),now=Date.now()
 const ok=data=>h.json({success:true,...data},200,cors)
 if(action==='feed'&&req.method==='GET'){
  await install(db)
  return ok(await publicFeed(db,now,url.searchParams.get('brief')==='1'))
 }
 if(!['add','preview','mine','remove'].includes(action))fail(404,'Choose a Community Watch action.')
 if(req.method!==(action==='mine'?'GET':'POST'))fail(405,'Unsupported method.')
 const user=await h.requireSession(req,env),owner=user.employee_id
 await h.securityRateLimit(req,env,'watch-'+action,action==='mine'?30:12,60)
 await install(db)
 const b=action==='mine'?null:await h.readJson(req,1024)
 if(action!=='mine'&&!address(b?.mint))fail(400,'Use the full Solana token mint.')
 const person=await q(db,"SELECT wallet_address FROM employees WHERE id=? AND status='ACTIVE'",owner).first()
 if(!person||!person.wallet_address||person.wallet_address!==user.wallet_address)fail(403,'Sign in again to check your wallet.')
 const {count,limit}=await ownership(env,h,owner,person.wallet_address,now)
 const mine=async()=>ok({count,limit,mints:(await rows(db,'SELECT mint FROM cw_pick WHERE owner=? ORDER BY rowid',owner)).map(p=>p.mint)})
 if(action==='mine')return mine()
 if(action==='remove'){
  await q(db,'DELETE FROM cw_pick WHERE owner=? AND mint=?',owner,b.mint).run()
  return mine()
 }
 if(!limit)fail(403,'A verified Stupid MF is required to nominate a token.')
 const token=await quote(b.mint,now)
 if(!token)fail(422,'No eligible Solana pool with a price and at least $5,000 in liquidity was found for this mint.')
 if(action==='preview'){
  // Preview the real trade source without creating a public watch or alert.
  const remaining=Math.min(4500,8500-(Date.now()-now))
  if(remaining>500){
   try{
    await readSwaps(token.pool,token.mint,Date.now(),remaining)
    token.swapsAt=Date.now()
   }catch(error){token.delay=error.reason||'provider'}
  }else token.delay='timeout'
  return ok({token})
 }
 if(token.pool!==b.pool)fail(409,'The leading pool changed. Preview the mint again.')
 // D1 serializes this conditional insert. A concurrent nomination cannot use
 // the same last slot. The client never supplies token metadata or events.
 const r=await q(db,`INSERT OR IGNORE INTO cw_pick(owner,mint)
   SELECT owner,? FROM cw_holder WHERE owner=? AND quota>(SELECT count(*) FROM cw_pick WHERE owner=?)`,b.mint,owner,owner).run()
 if(!r.meta.changes)fail(409,'That mint is already on your list or your slots are full. Refresh your list.')
 try{
  await q(db,`INSERT OR IGNORE INTO cw_token(mint,pool,symbol,name,price,liquidity,volume,updated)
   VALUES(?,?,?,?,?,?,?,?)`,token.mint,token.pool,token.symbol,token.name,token.price,token.liquidity,token.volume,now).run()
 }catch(err){
  await q(db,'DELETE FROM cw_pick WHERE rowid=? AND owner=? AND mint=?',r.meta.last_row_id,owner,b.mint).run()
  throw err
 }
 return mine()
}

export function changes(old,t,now){
 const events=[]
 if(old.eligible&&old.pool===t.pool&&old.updated<now&&old.updated>=now-15*minute&&positive(old.liquidity)){
  const delta=t.liquidity-old.liquidity
  if(Math.abs(delta)>=5000&&Math.abs(delta)>=.2*old.liquidity)
   events.push({kind:'liquidity',change:delta/old.liquidity*100,usd:t.liquidity,at:now})
 }
 // m5 is inside h1. Exclude it before computing a 5-minute baseline.
 if(positive(t.created)&&t.created<=now-60*minute&&positive(t.m5)&&t.m5>=10000&&positive(t.h1)&&t.h1>t.m5){
  const ratio=11*t.m5/(t.h1-t.m5)
  if(ratio>=3)events.push({kind:'volume',change:ratio,usd:t.m5,at:now})
 }
 return events
}
async function scan(db,old,now){
 const t=await quote(old.mint,now)
 if(!t){
  await q(db,'UPDATE cw_token SET eligible=0 WHERE mint=? AND updated<=?',old.mint,now).run()
  return
 }
 const events=changes(old,t,now)
 let swapsAt=old.pool===t.pool?old.swapsAt:0
 try{
  const trades=await readSwaps(t.pool,t.mint,now)
  swapsAt=now
  for(const trade of trades)events.push({...trade,kind:trade.side})
 }catch{console.warn('Community Watch swap sample unavailable')}
 const writes=[q(db,`UPDATE cw_token SET pool=?,symbol=?,name=?,price=?,liquidity=?,volume=?,updated=?,swapsAt=?,eligible=1
  WHERE mint=? AND updated<=?`,t.pool,t.symbol,t.name,t.price,t.liquidity,t.volume,now,swapsAt,t.mint,now)]
 // Keep the largest fresh swap per side per scan, limit announcements and
 // deduplicate repeated provider snapshots by transaction signature.
 const seen=new Set()
 for(const x of events.sort((a,b)=>b.usd-a.usd)){
  if(seen.has(x.kind))continue
  seen.add(x.kind)
  const key=x.tx?t.mint+'/'+x.tx:t.mint+'/'+x.kind+'/'+Math.floor(now/minute)
  writes.push(q(db,`INSERT OR IGNORE INTO cw_event(mint,pool,kind,at,usd,change,tx,dedupe)
    SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM cw_event WHERE mint=? AND kind=? AND at>=?)`,
    t.mint,t.pool,x.kind,x.at,x.usd,x.change??null,x.tx||'',key,t.mint,x.kind,x.at-(x.tx?minute:30*minute)))
 }
 await db.batch(writes)
}
export async function watchTick(env,h,now=Date.now()){
 const db=env.DB
 await install(db)
 const slot=Math.floor(now/minute)
 const lock=await q(db,`INSERT INTO cw_tick VALUES(1,?) ON CONFLICT(id) DO UPDATE SET minute=excluded.minute
  WHERE excluded.minute>minute`,slot).run()
 if(!lock.meta.changes)return
 if(slot%60===0)await db.batch([
  q(db,'DELETE FROM cw_event WHERE at<=?',now-day),
  db.prepare('DELETE FROM cw_token WHERE mint NOT IN (SELECT mint FROM cw_pick)'),
  db.prepare('DELETE FROM cw_holder WHERE owner NOT IN (SELECT owner FROM cw_pick)')
 ])
 const owners=await rows(db,`SELECT h.owner,e.wallet_address FROM cw_holder h JOIN employees e ON h.owner=e.id
  WHERE e.status='ACTIVE' AND h.attempt<? AND EXISTS(SELECT 1 FROM cw_pick p WHERE p.owner=h.owner)
  ORDER BY h.attempt LIMIT 3`,now-15*minute)
 for(const x of owners){
  await q(db,'UPDATE cw_holder SET attempt=? WHERE owner=?',now,x.owner).run()
  try{await ownership(env,h,x.owner,x.wallet_address,now)}catch{console.warn('Watch holder check deferred')}
 }
 const batch=await rows(db,active+` SELECT t.* FROM cw_token t JOIN active a ON a.mint=t.mint
  ORDER BY t.attempt,t.mint LIMIT 5`,now-45*minute)
 if(!batch.length)return
 await db.batch(batch.map(t=>q(db,'UPDATE cw_token SET attempt=? WHERE mint=?',now,t.mint)))
 const tasks=await Promise.allSettled(batch.map(t=>scan(db,t,now)))
 if(tasks.some(t=>t.status==='rejected'))console.warn('Community Watch pool sample unavailable')
}
