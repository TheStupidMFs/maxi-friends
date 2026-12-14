import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from '../backend/worker.js'
import {candles,poolHistory,seriesPayload} from '../markets/pools.js'
import {handleMarketDataRoute} from '../backend/market-data.js'
import {observe,provider,shared,publicSnapshot} from '../backend/health.js'
import {parseNews} from '../backend/social.js'
import {exactTag} from '../backend/stream-backend.js'

function memoryDB(){
  const db=new DatabaseSync(':memory:')
  return {db,prepare(sql){
    let args=[]
    return {bind(...values){args=values;return this},
      first(){return db.prepare(sql).get(...args)},
      all(){return {results:db.prepare(sql).all(...args)}},
      async run(){return {meta:db.prepare(sql).run(...args)}}}
  },async batch(queries){return Promise.all(queries.map(q=>q.run()))}}
}
test('public team reads expose only public updates and stable authors, private paths stay protected',async t=>{
  const DB=memoryDB(),db=DB.db
  t.after(()=>db.close())
  const call=(path,method='GET')=>worker.fetch(new Request('https://worker.test'+path,{method}),{DB,HELIUS_API_KEY:'fixture'})
  db.exec("CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,status TEXT,is_public INTEGER,primary_nft_image TEXT,account_type TEXT);INSERT INTO employees VALUES(7,'Maxi','ACTIVE',1,'nft','nft_holder'),(8,'Maxi','ACTIVE',0,'private','builder')")
  const path='/teams/updates?teamId=1'
  assert.equal((await call(path)).status,404)
  db.exec("INSERT INTO maxi_teams(id,owner_employee_id,name,status) VALUES(1,7,'test','active')")
  assert.equal((await call(path)).status,200)
  db.exec("INSERT INTO maxi_profile_avatars(employee_id,mime_type,data_base64) VALUES(7,'image/png','YQ==');INSERT INTO maxi_team_posts(team_id,author_employee_id,visibility,body,status) VALUES(1,7,'public','visible','active'),(1,7,'alpha','secret','active'),(1,7,'public','removed','deleted'),(1,8,'public','hidden author','active')")
  const response=await call(path),json=await response.json()
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.equal(json.items.length,2)
  assert.ok(!JSON.stringify(json).match(/secret|removed|alphaPostCount|private/))
  const row=json.items.find(x=>x.body==='visible')
  assert.equal(row.authorEmployeeId,7)
  assert.equal(row.avatarUrl,'https://worker.test/profile/avatar/public?employeeId=7')
  assert.equal(row.canDelete,false)
  assert.equal(json.items.find(x=>x.body==='hidden author').authorEmployeeId,null)
  assert.equal((await call('/teams/alpha?teamId=1')).status,401)
  assert.equal((await call('/teams/updates','POST')).status,401)
  assert.equal((await call('/profile/upgrade-to-holder','POST')).status,401)
  db.exec("UPDATE maxi_teams SET status='inactive'")
  assert.equal((await call(path)).status,404)
})
test('trend SQL accepts whole cashtags and excludes symbol prefixes',()=>{
  const db=new DatabaseSync(':memory:')
  const stmt=db.prepare("SELECT UPPER(' '||?||' ') GLOB ? AS result")
  for(const [body,expected] of [['$sol,',1],['$SOL $SOL',1],['$SOL_test',0],['$SOL2',0],['$SOLANA',0],['word$SOL',0]])
    assert.equal(stmt.get(body,exactTag('SOL')).result,expected)
  db.close()
})
test('equivalent Coinbase and Gecko candles preserve wicks, volumes, timestamps and percent change',()=>{
  const now=172800000
  const points=candles([[172800,90,130,110,120,0],[169200,75,119,100,110],[169200,75,119,100,110],[176400,0,5,5,4],[169300,8,2,4,3]],'coinbase',now)
  const base=seriesPayload({},'7d',points,'Coinbase','',3600000,now)
  const dex=poolHistory({meta:{base:{address:'coin'}},data:{attributes:{ohlcv_list:[[169200,100,119,75,110],[172800,110,130,90,120,0]]}}},{pool:'pool',token:'coin',range:'7d'},now)
  assert.deepEqual(base.points,dex.points)
  assert.deepEqual(base.stats,{openUsd:100,highUsd:130,lowUsd:75,currentUsd:120,changePercent:20})
  assert.equal(base.points[0].volume,null)
  assert.equal(base.points[1].volume,0)
  assert.ok(base.partial&&base.hasCandles)
})
test('pool API binds results to chain, token, range and exact pool',async t=>{
  const now=Math.floor(Date.now()/1000)
  t.mock.method(globalThis,'fetch',async()=>Response.json({meta:{base:{address:'abc'}},data:{attributes:{ohlcv_list:[[now,2,3,1,3],[now-3600,1,2,1,2]]}}}))
  const call=async token=>{
    const u=new URL('https://worker.test/market/pool?chain=solana&range=7d&pool='+'B'.repeat(32)+'&token='+token)
    return handleMarketDataRoute(new Request(u),u,{},{},{json:(body,status)=>({body,status})})
  }
  const {body}=await call('abc')
  assert.equal(body.token,'abc')
  assert.equal(body.pool,'B'.repeat(32))
  assert.equal(body.chain,'solana')
  assert.equal((await call('ABC')).status,503)
})
test('news validates sources, time, asset tags and sponsored exclusions',()=>{
  const item=(title,host='www.coindesk.com')=>'<item><title>'+title+'</title><link>https://'+host+'/story</link><pubDate>2024-05-02</pubDate></item>'
  const items=parseNews('<rss><channel>'+item('Bitcoin news')+item('Solana press release')+item('SOL','untrusted.example')+'</channel></rss>','CoinDesk')
  assert.equal(items.length,1)
  assert.deepEqual(items[0].assets,['BTC'])
  assert.throws(()=>parseNews('<html>Sorry</html>','CoinDesk'))
})
test('deduplicate reads, honor 429 and keep original age during a provider outage',async t=>{
  let calls=0
  t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('',{status:429,headers:{'Retry-After':'20'}})})
  const job=()=>shared('price',()=>provider('test','https://test.invalid'))
  await Promise.all([assert.rejects(job()),assert.rejects(job())])
  assert.equal(calls,1)
  const map=new Map()
  const prior=globalThis.caches
  globalThis.caches={default:{match:async k=>map.get(k)?.clone(),put:async(k,v)=>{map.set(k,v)}}}
  t.after(()=>{globalThis.caches=prior})
  await publicSnapshot('pool:a',0,async()=>({updatedAt:'original'}))
  const fail=async()=>{throw Error('offline')}
  assert.deepEqual(await publicSnapshot('pool:a',0,fail),{updatedAt:'original',stale:true})
  await assert.rejects(publicSnapshot('pool:b',0,fail))
})
test('provider health emits one open and one recovery event per repeated outage',t=>{
  const events=[]
  for(const level of ['error','info'])t.mock.method(console,level,(_,event)=>events.push(event.event))
  for(let i=0;i<6;i++)observe('integration','timeout')
  observe('integration',null);observe('integration',null)
  assert.deepEqual(events,['open','recovered'])
})

test('one-year chart requests the missing days and retains only the requested window',async t=>{
  const DB=memoryDB()
  t.after(()=>DB.db.close())
  const now=Math.floor(Date.now()/86400000)*86400
  const calls=[]
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(new URL(url))
    const offset=calls.length===1?0:349
    return Response.json(Array.from({length:offset?20:350},(_,i)=>[now-(offset+i)*86400,1,4,2,3,20]))
  })
  const url=new URL('https://worker.test/market/history?asset=solana&range=1y')
  const data=await handleMarketDataRoute(new Request(url),url,{DB},{},{json:value=>value})
  assert.equal(calls.length,2)
  assert.ok(calls[1].searchParams.get('start'))
  assert.equal(data.points.length,366)
  assert.equal(data.points.at(-1).timestamp-data.points[0].timestamp,365*86400000)
  assert.equal(data.partial,false)
})

test('350 daily bars never pass for a full year when backfill is unavailable',()=>{
  const points=Array.from({length:350},(_,n)=>({timestamp:n*86400000,price:2}))
  assert.equal(seriesPayload({},'1y',points,'test','',86400000).partial,true)
})
