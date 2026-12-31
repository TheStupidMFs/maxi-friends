import test from 'node:test'
import assert from 'node:assert/strict'
import {handleMarketDataRoute} from '../backend/market-data.js'
import {tokenReport} from '../backend/token-risk.js'

const mint='E3jahqz3Gk3Tc5wzwjzNxGUw2Rs3ZyVkXLwaCtsepump'
const other='So11111111111111111111111111111111111111112'
const report={
  mint,token:{mintAuthority:null,freezeAuthority:other,isInitialized:true},
  tokenMeta:{name:'Sample',symbol:'SMP',uri:'unwanted'},
  score:1272,score_normalised:24,risks:[{name:'Low liquidity',description:'Small pool',value:'$2228.92',level:'warn'}],
  totalMarketLiquidity:50000,totalHolders:202,
  markets:[{marketType:'raydium',lp:{baseMint:mint,quoteMint:other,baseUSD:5000,quoteUSD:5000,lpLockedPct:75.5}}],
  topHolders:[{pct:11.2,owner:'unwanted'},{pct:10}],insiderNetworks:[{size:32}],
  detectedAt:'2023-10-10T00:00:00Z',rugged:true
}
const origin='https://maxifriends.com'
const json=(data,status,headers)=>Response.json(data,{status,headers})
function scan(query='mint='+mint,method='GET') {
  const url=new URL('https://example.org/market/risk?'+query)
  const request=new Request(url,{method,headers:{Authorization:'Bearer confidential',Cookie:'s=private'}})
  return handleMarketDataRoute(request,url,{}, {'Access-Control-Allow-Origin':origin},{json})
}

test('rejects duplicate, malformed, wrong byte length and non-GET requests before any lookup',async t=>{
  const stub=t.mock.method(globalThis,'fetch',()=>{ throw Error() })
  for(const query of ['','mint=SOL','mint='+mint+'&mint='+other,'mint='+mint+'/extra','mint='+mint.slice(1),
    'mint='+mint.slice(1)+'0','mint='+'1'.repeat(32),'mint='+'1'.repeat(33),'mint='+'z'.repeat(44),'mint='+'a'.repeat(32),'mint='+mint+'%0A']) {
    assert.equal((await scan(query)).status,400,query)
  }
  assert.equal((await scan(undefined,'POST')).status,405)
  assert.equal(stub.mock.callCount(),0)
})

test('coalesces public reads by exact mint and strips upstream/private details',async t=>{
  const stub=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.rugcheck.xyz/v1/tokens/'+mint+'/report')
    assert.equal(options.redirect,'manual')
    assert.equal(options.credentials,'omit')
    assert.deepEqual(options.headers,{Accept:'application/json'})
    assert.ok(options.signal)
    return Response.json(report)
  })
  const [a,b]=await Promise.all([scan(),scan('mint='+mint+'&refresh=true&token=private')])
  assert.equal(a.status,200)
  assert.equal(a.headers.get('Access-Control-Allow-Origin'),origin)
  assert.equal(stub.mock.callCount(),1)
  const data=await a.json()
  assert.deepEqual(data,await b.json())
  assert.equal(data.mint,mint)
  assert.equal(data.score,24)
  assert.equal(data.level,'warning')
  assert.deepEqual(data.risks,report.risks)
  assert.equal(data.mintAuthority,false)
  assert.equal(data.freezeAuthority,true)
  assert.equal(data.topHolderPct,21.2)
  assert.equal(data.topHolderCount,2)
  assert.equal(data.holders,202)
  assert.equal(data.networks,1)
  assert.equal(data.liquidity,50000)
  assert.deepEqual(data.pools,[{name:'raydium',liquidity:10000,lockedPct:75.5}])
  assert.equal(data.reportedAt,null)
  assert.ok(Number.isFinite(Date.parse(data.fetchedAt)))
  assert.doesNotMatch(JSON.stringify(data),/unwanted|rugged|confidential|private/)
})

test('raw score sets the tier and the normalized score remains on its own scale',()=>{
  for(const [raw,level] of [[1,'good'],[999,'good'],[1000,'warning'],[5000,'warning'],[5001,'danger']]) {
    assert.equal(tokenReport({...report,score:raw},mint).level,level)
  }
  const data=tokenReport({mint,score:1,score_normalised:1},mint)
  for(const key of ['riskCount','level','liquidity','mintAuthority','freezeAuthority','poolCount','networks','holders','topHolderPct'])
    assert.equal(data[key],null,key)
  assert.equal(tokenReport({...report,risks:null},mint).riskCount,null)
  assert.equal(tokenReport({...report,risks:[]},mint).riskCount,0)
  for(const score_normalised of [null,undefined,-1,101,'0',false]) {
    const invalid=tokenReport({...report,score_normalised},mint)
    assert.equal(invalid.score,null)
    assert.equal(invalid.level,null)
    assert.equal(invalid.riskCount,1)
  }
})

test('keeps high priority findings, caps output, and excludes unrelated pairs',()=>{
  const data=tokenReport({...report,risks:[...Array(40).fill(report.risks[0]),{name:'Issue',level:'danger'}],
    markets:[{lp:{baseMint:other,lpLockedPct:100}},{lp:{quoteMint:mint,lpLockedPct:170}}]},mint)
  assert.equal(data.risks.length,12)
  assert.equal(data.risks[0].name,'Issue')
  assert.equal(data.riskCount,41)
  assert.deepEqual(data.pools,[{name:'',liquidity:null,lockedPct:null}])
})

test('wrong mint, upstream errors, oversized body, and incomplete reports fail closed',async t=>{
  let response
  t.mock.method(globalThis,'fetch',async()=>response)
  for(response of [Response.json({...report,mint:mint.replace('G','g')}),Response.json({mint}),
    Response.json({...report,error:'sensitive'}),new Response('sensitive',{status:502}),
    Response.json({...report,extra:'a'.repeat(2*1024*1024)}),new Response('not JSON')]) {
    const result=await scan()
    assert.equal(result.status,503)
    assert.doesNotMatch(await result.text(),/sensitive|score/)
  }
})

test('Worker rejects a redirect even when its body looks like a valid report',async t=>{
  const stub=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.redirect,'manual')
    return Response.json(report,{status:302,headers:{Location:'https://example.org/untrusted'}})
  })
  const result=await scan()
  assert.equal(result.status,503)
  assert.equal(stub.mock.callCount(),1)
  assert.doesNotMatch(await result.text(),/untrusted|score/)
})

test('60-second cache never serves expired reports after an upstream failure',async t=>{
  const cache=new Map(),previous=Object.getOwnPropertyDescriptor(globalThis,'caches')
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{
    async match(k){return cache.get(k)?.clone()},
    async put(k,res){cache.set(k,res.clone())}
  }}})
  t.after(()=>previous?Object.defineProperty(globalThis,'caches',previous):delete globalThis.caches)
  const stub=t.mock.method(globalThis,'fetch',async()=>Response.json(report))
  assert.equal((await scan()).status,200)
  assert.equal((await scan()).status,200)
  assert.equal(stub.mock.callCount(),1)
  const [[key,res]]=cache
  assert.equal(res.headers.get('Cache-Control'),'public, max-age=60')
  const expired={...await res.json(),fetchedAt:new Date(Date.now()-61000).toISOString()}
  cache.set(key,Response.json(expired))
  stub.mock.mockImplementation(async()=>{throw Error('unavailable')})
  assert.equal((await scan()).status,503)
  assert.equal(stub.mock.callCount(),2)
})

test('provider throttling backs off rather than retrying',async t=>{
  const stub=t.mock.method(globalThis,'fetch',async()=>new Response('busy',{status:429,headers:{'Retry-After':'30'}}))
  const first=await scan()
  assert.equal(first.status,429)
  assert.ok(Number(first.headers.get('Retry-After'))>0)
  assert.equal((await scan('mint='+other)).status,429)
  assert.equal(stub.mock.callCount(),1)
})

test('separates known pools from the top accounts exactly once and retains no wallet identities',()=>{
  const owner='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  const input={...report,topHolders:[{owner:mint,address:owner,pct:26.1},{owner:other,address:other,pct:4}],
    markets:[{...report.markets[0],pubkey:mint,liquidityA:owner}],knownAccounts:{[mint]:{type:'AMM'}}}
  const d=tokenReport(input,mint)
  assert.equal(d.topHolderPct,30.1)
  assert.equal(d.topExPoolPct,4)
  assert.equal(d.knownPoolPct,26.1)
  assert.equal(JSON.stringify(d).includes(owner),false)
  assert.equal(tokenReport({...input,markets:[]},mint).knownPoolPct,26.1)
  assert.equal(tokenReport({...input,markets:null},mint).knownPoolPct,null)
})

test('uses only complete sets of matched pools to compare liquidity',()=>{
  const a={...report.markets[0],pubkey:mint}
  const b={marketType:'amm',pubkey:other,lp:{quoteMint:mint,lpLockedPct:88}}
  const d=tokenReport({...report,markets:[b,a]},mint)
  assert.deepEqual(d.poolIds,[mint,other].sort())
  assert.equal(d.pools[1].lockedPct,88)
  assert.equal(d.pools[1].liquidity,null)
  for(const markets of [[a,a],[a,{...b,pubkey:'bad'}],[a,{}],null,[]]){
    assert.equal(tokenReport({...report,markets},mint).poolIds,null)
  }
  const incomplete=tokenReport({...report,markets:[a,{lp:{quoteMint:other}}]},mint)
  assert.equal(incomplete.poolCount,1)
  assert.equal(incomplete.liquidity,null)
})

test('informational notes stay separate and conflicting scores are never graded as low risk',()=>{
  const info={name:'Metadata',level:'info'}
  const note=tokenReport({...report,risks:[info]},mint)
  assert.equal(note.riskCount,0)
  assert.equal(note.notes[0].name,'Metadata')
  for(const data of [{score_normalised:92},{risks:[{name:'Issue',level:'danger'}]},{risks:[{name:'Unrecognized',level:'unknown'}]}]){
    const d=tokenReport({...report,score:1,score_normalised:1,risks:[],...data},mint)
    assert.equal(d.score,null)
    assert.equal(d.level,null)
  }
})
