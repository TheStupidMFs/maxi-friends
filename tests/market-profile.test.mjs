import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {extras} from '../backend/social.js'
import {handleMarketDataRoute} from '../backend/market-data.js'

test('public snapshots require consent, cannot target somebody else, and can be cleared',async()=>{
  const db=new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE employees(id INTEGER,status TEXT);
    INSERT INTO employees VALUES(1,'ACTIVE'),(2,'ACTIVE');
    CREATE TABLE maxi_team_watchlist(employee_id INTEGER,team_id INTEGER,is_public INTEGER,updated_at TEXT);
    CREATE TABLE maxi_teams(id INTEGER,name TEXT,status TEXT);
    INSERT INTO maxi_teams VALUES(1,'Public','active'),(2,'Private','active');
    INSERT INTO maxi_team_watchlist VALUES(1,1,1,''),(1,2,0,'');`)
  const DB={prepare(sql){
    const q=db.prepare(sql)
    return {run:async()=>q.run(),bind:(...values)=>({run:async()=>q.run(...values),first:async()=>q.get(...values),all:async()=>({results:q.all(...values)})})}
  }}
  const call=(id,body)=>extras({method:body?'POST':'GET'},new URL('https://test.local/market/identity?id='+id),{DB},{},{
    requireSession:async()=>({employee_id:1}),securityRateLimit:async()=>{},readJson:async()=>body,json:data=>data,httpError:(_,msg)=>Error(msg)
  })
  const items=[{symbol:'SOL',percent:100}]
  await call(2,{items})
  assert.deepEqual((await call(1)).items,[])
  await assert.rejects(call(2,{publish:true,items:[{symbol:'BTC',percent:34}]}),/adding to 100/)
  const result=await call(2,{publish:true,items,banner:'#123456'})
  assert.equal(result.id,1)
  assert.deepEqual(result.communities.map(t=>t.name),['Public'])
  assert.deepEqual((await call(1)).items,items)
  assert.deepEqual((await call(2)).items,[])
  await call(1,{publish:false,items})
  assert.deepEqual((await call(1)).items,[])
  db.close()
})

test('DEX results use chain and contract, exclude dust and prefer the deepest pool',async t=>{
  const base={chainId:'solana',baseToken:{address:'abc123',symbol:'ABC'},priceUsd:'0.01',liquidity:{usd:9000}}
  t.mock.method(globalThis,'fetch',async()=>Response.json({pairs:[base,{...base,chainId:'other'},{...base,liquidity:{usd:10000}},{...base,chainId:'dust',liquidity:{usd:5}}]}))
  const url=new URL('https://example.test/market/search?q=abc123')
  const {assets}=await handleMarketDataRoute(new Request(url),url,{},{},{json:x=>x})
  assert.deepEqual(assets.map(x=>x.assetKey),['solana:abc123','other:abc123'])
  assert.equal(assets[0].liquidityUsd,10000)
})
