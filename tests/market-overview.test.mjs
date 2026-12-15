import {test} from 'node:test'
import assert from 'node:assert/strict'
import {layout,directorySnapshot,heatRows} from '../markets/overview.js'

test('Layout settings ignore unknown and duplicate keys and cannot hide everything',()=>{
  const custom=layout({order:['social','map','map','constructor','missing',{}],hidden:['wire','board','board']})
  assert.deepEqual(custom,{order:['social','map','wire','board'],hidden:['wire','board']})
  assert.deepEqual(layout({hidden:custom.order}),layout(null))
})
test('Spot directory preserves valid ranks, rejects old Coinbase ranks, dates and invalid prices',()=>{
  const updatedAt='2026-01-01T01:00:00Z', now=Date.parse(updatedAt)
  const a={id:'solana',symbol:'SOL',priceUsd:3,rank:3}
  const payload={assets:[a,{...a,priceUsd:0},{...a,priceUsd:null}],updatedAt,source:'CoinGecko'}
  const fresh=directorySnapshot(payload,now)
  assert.deepEqual(fresh.assets,[a])
  assert.equal(fresh.assetsStale,false)
  assert.equal(directorySnapshot({...payload,source:'Coinbase Exchange'},now).assets[0].rank,null)
  assert.equal(directorySnapshot(payload,now+600001).assetsStale,true)
  assert.equal(directorySnapshot({...payload,stale:true},now).assetsStale,true)
  assert.equal(directorySnapshot({...payload,updatedAt:null},now).assetsStale,true)
})
test('Heatmap counts missing separately from flat and sorts moves by magnitude in either direction',()=>{
  const rows=[null,0,1,-2,5,-6].map((change24h,i)=>({symbol:String(i),change24h,change7d:i,volume24hUsd:10-i}))
  assert.deepEqual(heatRows(rows,'change24h','move').map(r=>r.band),['fall3','rise3','fall2','rise1','flat','unknown'])
  assert.deepEqual(heatRows(rows,'change7d','move').map(r=>r.change),[5,4,3,2,1,0])
  assert.deepEqual(heatRows(rows,'change7d','volume').map(r=>r.asset),rows)
  assert.deepEqual(heatRows([...rows].reverse(),'change7d','symbol').map(r=>r.asset),rows)
})
