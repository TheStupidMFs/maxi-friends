import test from 'node:test'
import assert from 'node:assert/strict'
import {readSwaps} from '../backend/watch-swaps.js'

const now=Date.UTC(2026,11,28,12)
const iso=ms=>new Date(now+ms).toISOString()
const pool='P'.repeat(44),mint='M'.repeat(44),other='B'.repeat(44)
const sig=c=>c.repeat(87)
const trade=(key,fields={})=>({
  id:'solana_'+key,type:'trade',
  attributes:{
    tx_hash:sig(key),block_number:12345,block_timestamp:iso(-10000),kind:'buy',
    from_token_address:other,to_token_address:mint,volume_in_usd:'10000',
    from_token_amount:'127581.019',to_token_amount:'20202',is_anomalous:false,...fields
  }
})
function mock(t,data){
  return t.mock.method(globalThis,'fetch',async()=>Response.json({data}))
}
test('reads one bounded public pool sample, uses exact mint direction, orders newest first',async t=>{
  const buy=trade('a',{block_timestamp:iso(-900000)})
  const sell=trade('b',{from_token_address:mint,to_token_address:other,volume_in_usd:'50000.24'})
  const request=mock(t,[buy,buy,sell])
  assert.deepEqual(await readSwaps(pool,mint,now),[
    {tx:sig('b'),at:now-10000,side:'sell',usd:50000.24},
    {tx:sig('a'),at:now-900000,side:'buy',usd:10000}
  ])
  assert.equal(request.mock.callCount(),1)
  const [url,init]=request.mock.calls[0].arguments
  assert.equal(url,'https://api.geckoterminal.com/api/v2/networks/solana/pools/'+pool+'/trades')
  assert.ok(init.signal instanceof AbortSignal)
  assert.equal(init.redirect,'manual')
})
test('suppresses mixed or repeated legs, small swaps, unrelated mints, transfers and anomalies',async t=>{
  mock(t,[
    trade('a'),trade('a',{volume_in_usd:'15'}),trade('a'),
    trade('b'),{...trade('b'),id:'leg-2'},
    trade('c',{kind:'transfer'}),trade('d',{is_anomalous:true}),
    trade('e',{volume_in_usd:'9999.99'}),trade('f',{to_token_address:mint.toLowerCase()}),
    trade('g',{block_timestamp:iso(1)}),trade('h',{block_timestamp:iso(-900001)}),
    trade('i',{from_token_address:mint}),trade('j',{block_number:null}),
    trade('k',{volume_in_usd:'Infinity'}),trade('m',{from_token_amount:0}),
    trade('n',{tx_hash:'fake'}),trade('o',{to_token_amount:null}),
    {...trade('p'),type:'liquidity_event'}
  ])
  assert.deepEqual(await readSwaps(pool,mint,now),[])
})
test('fails closed on bad arguments, provider errors, invalid or oversized responses',async t=>{
  const request=mock(t,[])
  await assert.rejects(readSwaps('../bad',mint,now),/unavailable/)
  await assert.rejects(readSwaps(pool,mint+'?q=bad',now),/unavailable/)
  assert.equal(request.mock.callCount(),0)
  assert.deepEqual(await readSwaps(pool,mint,now),[])
  for(const make of [
    ()=>new Response(null,{status:302,headers:{Location:'https://example.com/'}}),
    ()=>Response.json({data:[]},{status:429}),
    ()=>Response.json({error:'bad'}),
    ()=>Response.json({data:Array(301).fill(null)}),
    ()=>new Response(' '.repeat(512*1024)+'{"data":[]}'),
    ()=>{throw Error('Private failure details')}
  ]){
    request.mock.mockImplementation(make)
    await assert.rejects(readSwaps(pool,mint,now),{message:'Swap data unavailable.'})
  }
  assert.equal(request.mock.callCount(),7)
})
