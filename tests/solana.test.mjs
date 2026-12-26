import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {changes,record,holdings,latest} from '../backend/position-history.js'
import {radar,sampleMarkets} from '../backend/radar.js'
import {solanaPools,marketBrief} from '../markets/solana.js'
import {compareGroups} from '../markets/positioning.js'
const mint='A'.repeat(44)
const pool={chainId:'solana',pairAddress:'B'.repeat(44),baseToken:{symbol:'SOLTEST',address:mint},priceUsd:'0.02',liquidity:{usd:5000}}
test('discovery uses exact mints and only the deepest eligible pool',()=>{
 const rows=solanaPools([pool,{...pool,liquidity:{usd:6000}},{...pool,chainId:'eth',liquidity:{usd:8000}},{...pool,baseToken:{symbol:'SOLTEST',address:mint.toLowerCase()}}],new Set([mint]))
 assert.equal(rows.length,1)
 assert.equal(rows[0].liquidityUsd,6000)
 assert.equal(rows[0].change24h,null)
 assert.equal(solanaPools([{...pool,liquidity:{usd:4999}},{...pool,priceUsd:0},{...pool,baseToken:{symbol:'<x>',address:mint}}],new Set([mint])).length,0)
})
test('opposite long shares and missing exposure',()=>{
 const sample={items:[{coin:'SOL',long:161,short:839}],laggards:{items:[{coin:'SOL',long:858,short:142}]}}
 assert.equal(compareGroups(sample)[1].gap.toFixed(1),'69.7')
 assert.equal(compareGroups({...sample,laggards:null})[1].gap,null)
})
const make=(a,b,c,k)=>({winners:{a:{SOL:a,BTC:0,ETH:0},b:{SOL:b,BTC:0,ETH:0},c:{SOL:c,BTC:0,ETH:0},[k]:{SOL:500,BTC:0,ETH:0}},laggards:{}})
const start=make(5,0,-10,'exited'),end=make(-5,1,0,'new')
test('changes match wallets, exclude churn and distinguish closes from flips',()=>{
 const d=changes(start,end)
 assert.equal(d.winners.matched,3)
 assert.deepEqual(d.winners.SOL,{delta:1,flips:1,changed:3,longChange:-4,shortChange:-5,toLong:0})
 assert.equal(d.laggards,undefined)
 assert.deepEqual(holdings([{address:'a'}],[{status:'rejected'}]),{})
})
function database(){
 const raw=new DatabaseSync(':memory:')
 return {prepare(sql){const stmt=raw.prepare(sql);return {first:()=>stmt.get(),run:()=>stmt.run(),bind(...args){return {run:()=>stmt.run(...args),first:()=>stmt.get(...args)}}}},batch:statements=>statements.map(s=>s.run())}
}
test('history handles first visit, duplicate buckets and missing days',async()=>{
 const db=database(),at=1800000000000
 assert.equal((await record(db,at,start)).movement,null)
 await record(db,at+10,end)
 assert.equal((await latest(db)).at,at)
 assert.equal((await record(db,at+3600000,end)).hour.winners.SOL.delta,1)
 assert.equal((await record(db,at+86400000,end)).movement.winners.SOL.flips,1)
 assert.equal((await record(db,at+4*86400000,end)).movement,null)
})
test('expanded public leaderboard sample never exposes wallet IDs',async t=>{
 const leaderboardRows=Array.from({length:500},(_,i)=>({ethAddress:'0x'+i.toString(16).padStart(40,'0'),windowPerformances:[['month',{pnl:i-250}],['allTime',{pnl:100}]]}))
 t.mock.method(globalThis,'fetch',async url=>String(url).includes('leaderboard')?Response.json({leaderboardRows}):Response.json({time:Date.now(),assetPositions:[{position:{coin:'SOL',szi:'4',positionValue:'520',unrealizedPnl:'34',leverage:{value:2}}}]}))
 const db=database()
 const at=Date.now()
 const data=await sampleMarkets(db,at)
 assert.deepEqual(await sampleMarkets(db,at),data)
 assert.deepEqual(await radar(db),data)
 assert.equal(fetch.mock.callCount(),31)
 assert.equal(data.accounts,15)
 assert.equal(data.laggards.accounts,15)
 assert.equal(data.items[0].long,7800)
 assert.equal(data.top[0].pnl,34)
 assert.doesNotMatch(JSON.stringify(data),/0x[0-9a-f]{40}/)
})
test('exact hour and day windows reject gaps and ignore delayed older writes',async()=>{
 const db=database(),at=1800000000000
 await record(db,at,start)
 const data=await record(db,at+3600000+300001,end)
 assert.equal(data.hour,null)
 await record(db,at+600000,end)
 assert.equal((await latest(db)).at,data.at)
 assert.equal((await record(db,at+86400000+300000,end)).movement.winners.SOL.delta,1)
})
test('an increase in shorts is distinct from a drop in longs',()=>{
 const change=changes(make(-1,4,0,'old'),make(3,1,-4,'new')).winners.SOL
 assert.deepEqual(change,{delta:-3,flips:1,changed:3,toLong:1,longChange:0,shortChange:3})
})
test('provider outages keep recent results labeled as delayed, with no history writes',async t=>{
 const db=database(),at=Date.now()-7200000
 await record(db,at,start,{success:true,items:[]})
 t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}))
 assert.equal((await radar(db)).stale,true)
 await assert.rejects(sampleMarkets(db,Date.now()))
 assert.equal((await latest(db)).at,at)
 await assert.rejects(radar(database()))
})
test('discovery distinguishes missing prints from zero trades',()=>{
 const read=h24=>solanaPools([{...pool,txns:{h24}}],new Set([mint]))[0].trades
 assert.equal(read({buys:12,sells:8}),20)
 assert.equal(read({buys:0,sells:0}),0)
 assert.equal(read({buys:0}),null)
 assert.equal(read({buys:-1,sells:8}),null)
})
test('creator brief carries context and excludes missing comparisons and wallet addresses',()=>{
 const d={at:1800000000000,accounts:10,items:[{coin:'SOL',long:20,short:80}],laggards:{accounts:8,items:[{coin:'SOL',long:55,short:45}]},movement:{winners:{matched:5,SOL:{delta:300}}}}
 const text=marketBrief(d,'SOL')
 assert.match(text,/UTC/)
 assert.match(text,/80.0% short/)
 assert.match(text,/35.0 percentage points/)
 assert.match(text,/\+300 SOL across 5 matched wallets/)
 assert.doesNotMatch(marketBrief(d,'SOL','hour'),/Net change/)
 assert.equal(marketBrief(d,'BTC'),'')
 assert.equal(marketBrief({...d,laggards:null},'SOL'),'')
})
test('liquidity comparisons require the same mint and pool within a day',async()=>{
 const {compareLiquidity}=await import('../markets/solana.js')
 const t=solanaPools([{...pool,txns:{h1:{buys:0,sells:10}}}],new Set([mint]))[0]
 assert.equal(t.buys1h,0)
 const saved=compareLiquidity([t],[],1000)
 const same={...t,liquidityUsd:7000},other={...t,pairAddress:'C'.repeat(44)}
 compareLiquidity([same,other],saved,62000)
 assert.equal(same.baseline.usd,5000)
 assert.equal(other.baseline,null)
 compareLiquidity([same],saved,86402000)
 assert.equal(same.baseline,null)
})
