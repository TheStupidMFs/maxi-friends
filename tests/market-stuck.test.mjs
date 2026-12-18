import test from 'node:test'
import assert from 'node:assert/strict'
import {stuck,isPilot,readQuote,swaps,byWallet,day,chartLink,chartOptions,tradeSummary} from '../markets/stuck.js'

const mint=stuck.tokenAddress,sol='So11111111111111111111111111111111111111112'
const now=Date.parse('2026-12-17T17:10:00Z')
const pair={chainId:'solana',pairAddress:stuck.pairAddress,baseToken:{address:mint},
  quoteToken:{address:sol},priceUsd:'0.00001',liquidity:{usd:6100}}
const wallet='A'.repeat(44)
const trade={
  block_timestamp:new Date(now-1000).toISOString(),tx_hash:'A'.repeat(88),
  tx_from_address:wallet,from_token_address:sol,to_token_address:mint,
  price_from_in_usd:'50',price_to_in_usd:'0.00001',volume_in_usd:'10',
  from_token_amount:'0.2',to_token_amount:'1000000'
}
const event=(id,fields)=>({id,attributes:{...trade,...fields}})

test('STUCK preview only opens via its short route or exact Solana identity',()=>{
  assert.ok(isPilot('stuck',null))
  assert.ok(isPilot('',stuck.assetKey))
  assert.ok(!isPilot('stuck','solana:'+mint.toLowerCase()))
  assert.ok(!isPilot('stuck','ethereum:'+mint))
  assert.ok(!isPilot('sol',null))
})

test('quote selects the configured pair even when a different pool ranks first',()=>{
  const other={...pair,pairAddress:mint,priceUsd:'0.001'}
  assert.equal(readQuote({pairs:[other,pair]}).priceUsd,.00001)
  for(const changed of [other,{baseToken:{address:mint.toLowerCase()}},{chainId:'eth'},
    {quoteToken:{address:mint}},{priceUsd:'Infinity'},{priceUsd:0}]){
    assert.throws(()=>readQuote({pairs:[{...pair,...changed}]}))
  }
})

test('swap direction, volume and USD price use the STUCK leg, grouped by exact wallet',()=>{
  const sale=event('second',{from_token_address:mint,to_token_address:sol,price_from_in_usd:0.000012,
    from_token_amount:'2000000',volume_in_usd:24,block_timestamp:new Date(now).toISOString()})
  const rows=swaps({data:[event('first'),sale,sale,event('third',{tx_from_address:wallet.toLowerCase()})]},now)
  assert.deepEqual(rows.map(x=>[x.side,x.amount,x.price]),[
    ['Sell',2000000,.000012],['Buy',1000000,.00001],['Buy',1000000,.00001]])
  assert.deepEqual(byWallet(rows),[{wallet,Buy:1,Sell:1,volume:34},{wallet:wallet.toLowerCase(),Buy:1,Sell:0,volume:10}])
})

test('invalid, anomalous, out-of-window or unrelated swaps never become chart markers',()=>{
  const bad=[{tx_from_address:'" onload="x'},{tx_hash:'bad'}, {is_anomalous:true},
    {block_timestamp:new Date(now-day-1).toISOString()},{block_timestamp:new Date(now+1).toISOString()},
    {volume_in_usd:'NaN'},{price_to_in_usd:'0'},{to_token_address:mint.toLowerCase()},
    {from_token_address:mint},{from_token_address:wallet}]
  assert.deepEqual(swaps({data:bad.map((fields,i)=>event(String(i),fields))},now),[])
})

test('chart links restore exact wallet, range, view and trade side without accepting unsafe parameters',()=>{
 const config={advanced:true,wallet,range:'7d',candles:false,side:'Sell'}
 assert.deepEqual(chartOptions(new URL(chartLink(config),'https://maxifriends.com').search),config)
 assert.deepEqual(chartOptions('?view=advanced&range=constructor&wallet=%22evil&side=unknown'),
   {advanced:true,wallet:'',range:'1d',candles:true,side:''})
 assert.equal(chartOptions('?wallet='+wallet).wallet,'')
})
test('wallet prices are weighted by token amount within each side',()=>{
 const sample=tradeSummary([{side:'Buy',amount:10,volume:20},{side:'Buy',amount:30,volume:120}])
 assert.deepEqual(sample.Buy,{count:2,volume:140,units:40,average:3.5})
 assert.equal(sample.Sell.average,null)
})
