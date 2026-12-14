import test from 'node:test'
import assert from 'node:assert/strict'
import {ownedArtwork} from '../backend/collectibles.js'
import {poolURL,poolHistory,sameAddress} from '../markets/pools.js'
import {handleMarketDataRoute} from '../backend/market-data.js'
import {handleCreatorStreamRoute} from '../backend/stream-backend.js'

test('Only owned, unburned NFT images enter the private picker, never identity or privileges',()=>{
  const a={id:'abc',interface:'V1_NFT',ownership:{owner:'me'},content:{links:{image:'ipfs://art'},metadata:{name:'One'}},grouping:[{group_key:'collection',group_value:'fake'}]}
  const items=ownedArtwork([a,{...a,burnt:true},{...a,ownership:{owner:'them'}},{...a,interface:'FungibleToken'}],'me')
  assert.deepEqual(items,[{name:'One',mint:'abc',images:['https://ipfs.io/ipfs/art']}])
})
test('Contracts remain case-sensitive on Solana, EVM checksums match',()=>{
  assert.equal(sameAddress('abc','Abc'),false)
  assert.ok(sameAddress('0x'+'a'.repeat(40),'0x'+'A'.repeat(40)))
})
test('Pool history uses the requested token, rejects mismatches and ignores prior or future samples',()=>{
  const arg={chain:'ethereum',pool:'a'.repeat(42),range:'1d',token:'Abc'}
  assert.match(poolURL(arg),/networks\/eth\/pools\/a+\/ohlcv\/minute.*token=Abc$/)
  assert.throws(()=>poolURL({...arg,pool:'../../etc'}))
  const data={meta:{quote:{address:'Abc'}},data:{attributes:{ohlcv_list:[100001,97000,96000,1].map(t=>[t,0,0,0,t])}}}
  const series=poolHistory(data,arg,100000000)
  assert.deepEqual(series.points.map(x=>x.price),[96000,97000])
  assert.ok(series.partial&&series.stale)
  assert.throws(()=>poolHistory(data,{...arg,token:'ABC'}))
})
test('Choose the deepest pool and retain artwork only from the same contract',async t=>{
  const p={chainId:'solana',baseToken:{address:'aBC',symbol:'ABC'},priceUsd:1,liquidity:{usd:8000}}
  const imageUrl='https://cdn.dexscreener.com/art'
  t.mock.method(globalThis,'fetch',async()=>Response.json({pairs:[{...p,info:{imageUrl}},{...p,liquidity:{usd:12000}},{...p,chainId:'base'}]}))
  const url=new URL('https://example.org/market/search?q=abc')
  const res=await handleMarketDataRoute(new Request(url),url,{},{},{json:x=>x})
  assert.equal(res.assets[0].image,imageUrl)
  assert.equal(res.assets[0].liquidityUsd,12000)
  assert.ok(!res.assets[1].image)
})
test('Coin introductions use the exact watch key and only opt-in, active profiles',async()=>{
  let lookup
  const DB={prepare(sql){return {
    run:async()=>{},bind(...args){
      if(sql.includes('w.is_public'))lookup={sql,args}
      return {first:async()=>({count:2}),all:async()=>({results:sql.includes('w.is_public')?[{id:2,display_name:'Maxi',wallet_address:'never'}]:[]})}
    }
  }},batch:async()=>{}}
  const url=new URL('https://example.org/market/community?asset=ABC&key=solana:aBC')
  const res=await handleCreatorStreamRoute(new Request(url),url,{DB},{},{json:x=>x})
  assert.match(lookup.sql,/w.symbol=\? AND w.is_public=1 AND e.status='ACTIVE'/)
  assert.deepEqual(lookup.args,['solana:aBC'])
  assert.deepEqual(res.people,[{id:2,name:'Maxi',intro:'',avatar:''}])
})
import {historyPayload} from '../backend/market-data.js'
test('Candle history measures change across the selected range, even if Coinbase sends a larger batch',()=>{
  const rows=Array.from({length:300},(_,index)=>({timestamp:index*3600000,price:index+1}))
  const series=historyPayload({},'7d',rows,'Coinbase')
  assert.equal(series.points.length,169)
  assert.equal(series.stats.openUsd,132)
  assert.equal(series.stats.currentUsd,300)
  assert.equal(series.partial,false)
  assert.equal(historyPayload({},'30d',rows,'Coinbase').partial,true)
})
