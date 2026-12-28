import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {communityWatch,watchLimit,changes,pickPool,watchTick} from '../backend/community-watch.js'
const mint='m'.repeat(44),pool='p'.repeat(44),other='q'.repeat(44),tx='t'.repeat(88),now=Date.now(),min=60000
const offer=(opts={})=>({chainId:'solana',baseToken:{symbol:'MAX',name:'Sample',address:mint},
 pairAddress:pool,priceUsd:'1.24',liquidity:{usd:25000},pairCreatedAt:now-86400000,
 volume:{m5:1000,h1:24000,h24:200000},...opts})
function setup(t){
 const DB=memory()
 DB.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,wallet_address,status);
 INSERT INTO employees VALUES(1,'wallet-one','ACTIVE'),(2,'wallet-two','ACTIVE')`)
 t.after(()=>DB.db.close())
 const state={owner:1,count:1,now,pair:{},fail:false}
 const h={json:d=>d,readJson:r=>r.json(),securityRateLimit(){},
  requireSession:()=>({employee_id:state.owner,wallet_address:state.owner===1?'wallet-one':'wallet-two'}),
  ownedNfts:()=>{if(state.fail)throw Error('offline');return Array.from({length:state.count},(_,i)=>({mint:'nft-'+i}))}}
 const env={DB}
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.includes('dexscreener.com')){
   const address=url.split('/').at(-1)
   return Response.json([offer({...state.pair,baseToken:{address,symbol:'MAX',name:'Sample'}})])
  }
  assert.ok(url.includes('geckoterminal.com'))
  return Response.json({data:[{type:'trade',attributes:{block_number:100,block_timestamp:new Date(now).toISOString(),tx_hash:tx,
   kind:'buy',to_token_address:mint,from_token_address:other,volume_in_usd:'15000',from_token_amount:1,to_token_amount:2}}]})
 })
 const api=(path,b)=>{
  const url=new URL('https://test/watch/'+path)
  return communityWatch(new Request(url,{method:b?'POST':'GET',body:JSON.stringify(b)}),url,env,{},h)
 }
 const tick=dt=>watchTick(env,h,now+dt*min)
 return {api,tick,DB,state}
}
test('exact Solana pool eligibility, positive price, deepest pool only, no misleading baselines',()=>{
 assert.deepEqual([0,1,2,3,4,5,9,10,250].map(watchLimit),[0,1,2,3,3,5,5,10,10])
 for(const bad of [{chainId:'base'},{baseToken:{address:other,symbol:'MAX'}},{priceUsd:'0'},{liquidity:{usd:4999}},{pairAddress:'bad'}])
  assert.equal(pickPool([offer(bad)],mint,now),null)
 const t=pickPool([offer(),offer({pairAddress:other,liquidity:{usd:31000}})],mint,now)
 assert.equal(t.pool,other)
 const old={pool,updated:now-60000,eligible:1,liquidity:20000}
 assert.deepEqual(changes(old,t,now),[])
 assert.deepEqual(changes({...old,pool:other,updated:now-16*min},t,now),[])
 assert.deepEqual(changes(old,{...t,h1:t.m5},now),[])
 assert.equal(changes(old,{...t,pool,liquidity:15000},now)[0].change,-25)
})
test('a subscription by itself cannot nominate. Account checks and a conditional insert protect the last slot',async t=>{
 const {api,state}=setup(t)
 state.count=0
 await assert.rejects(api('add',{mint,pool}),{status:403})
 state.count=1
 await assert.rejects(api('add',{mint,pool:other}),{status:409})
 await assert.rejects(api('preview',{mint:'$MAX'}),{status:400})
 assert.equal((await api('preview',{mint})).token.pool,pool)
 const adds=await Promise.allSettled([api('add',{mint,pool}),api('add',{mint:other,pool})])
 assert.equal(adds.filter(x=>x.status==='fulfilled').length,1)
 assert.equal((await api('mine')).mints.length,1)
})
test('public feed deduplicates mints and swaps. Only a provider can generate public alerts',async t=>{
 const {api,state,tick,DB}=setup(t)
 await api('add',{mint,pool,name:'forged',usd:999999})
 state.owner=2
 await api('add',{mint,pool})
 const r=await api('feed')
 assert.equal(r.tokens.length,1)
 assert.equal(r.tokens[0].name,'Sample')
 assert.equal(r.events.length,0)
 state.pair={liquidity:{usd:31000},volume:{h1:40000,m5:10000,h24:150000}}
 await tick(1);await tick(1);await tick(2)
 const data=await api('feed')
 assert.deepEqual(data.events.map(x=>x.kind).sort(),['buy','liquidity','volume'])
 assert.equal(data.events.find(x=>x.kind==='buy').tx,tx)
 assert.doesNotMatch(JSON.stringify(data),/owner|employee|wallet-one|nft-0/)
 assert.equal((await api('feed?brief=1')).tokens.length,0)
 await api('remove',{mint})
 assert.equal((await api('feed')).tokens.length,1)
 DB.db.exec("UPDATE employees SET status='SUSPENDED' WHERE id=1")
 assert.equal((await api('feed')).events.length,0)
})
test('lost ownership pauses excess slots and provider failure cannot renew an expired lease',async t=>{
 const {api,state,tick,DB}=setup(t)
 state.count=2
 await api('add',{mint,pool});await api('add',{mint:other,pool})
 state.count=1
 await tick(16)
 assert.deepEqual((await api('feed')).tokens.map(x=>x.mint),[mint])
 state.fail=true
 DB.db.exec('UPDATE cw_holder SET checked=1,attempt=1')
 await tick(33)
 assert.equal((await api('feed')).tokens.length,0)
 state.fail=false;state.count=0
 await api('remove',{mint})
 assert.deepEqual((await api('mine')).mints,[other])
})
test('pool going below liquidity floor stops all its public alerts',async t=>{
 const {api,state,tick}=setup(t)
 await api('add',{mint,pool})
 await tick(1)
 state.pair.liquidity={usd:2000}
 await tick(2)
 const data=await api('feed')
 assert.deepEqual(data.events,[])
 assert.deepEqual(data.tokens,[])
})
test('provider outage falls back to the same Solana mint and preview never publishes',async t=>{
 const {api}=setup(t)
 const token={address:mint,name:'Other',symbol:'$MAX'}
 globalThis.fetch.mock.mockImplementation(async url=>{
  if(url.includes('dexscreener.com'))return new Response('retry',{status:503})
  if(url.endsWith('/trades'))return Response.json({data:[]})
  return Response.json({
   data:[{attributes:{address:pool,base_token_price_usd:'1.20',reserve_in_usd:'7200.98'},
    relationships:{base_token:{data:{id:'solana_'+mint}}}}],
   included:[{id:'solana_'+mint,attributes:token}]
  })
 })
 const {token:preview}=await api('preview',{mint})
 assert.equal(preview.symbol,'MAX')
 assert.equal(preview.liquidity,7200.98)
 assert.ok(preview.swapsAt)
 assert.deepEqual((await api('feed')).tokens,[])
 await assert.rejects(api('preview',{mint:other}),{status:424})
})
