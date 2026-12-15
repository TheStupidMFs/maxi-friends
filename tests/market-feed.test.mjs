import test from 'node:test'
import assert from 'node:assert/strict'
import {handleMarketDataRoute} from '../backend/market-data.js'

function directory(cache) {
  const DB = {prepare() { return {bind(){return this},run(){},first(){return cache}} }}
  const url = new URL('https://example.org/market/assets')
  return handleMarketDataRoute(new Request(url),url,{DB},{},{json:x=>x})
}

test('Coinbase positions are never ranks, invalid prices and missing volumes stay missing',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    if (!url.includes('coinbase.com')) return new Response(null,{status:503})
    return Response.json({last:url.includes('SOL-USD')?null:'15',open:'10',volume:null})
  })
  const result=await directory()
  assert.equal(result.assets.length,8)
  assert.ok(result.assets.every(a=>a.rank===null && a.change24h===50 && a.volume24hUsd===null))
})
test('An older Coinbase cache loses invented ranks while genuine provider ranks survive',async()=>{
  for(const source of ['Coinbase Exchange','CoinGecko']){
    const res=await directory({updated_at:new Date().toISOString(),payload_json:JSON.stringify({source,assets:[{rank:3}]})})
    assert.equal(res.assets[0].rank,source==='CoinGecko'?3:null)
  }
})
