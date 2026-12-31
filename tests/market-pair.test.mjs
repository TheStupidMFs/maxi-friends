import test from 'node:test'
import assert from 'node:assert/strict'
import {swapPair,widgetMatches,widgetURL} from '../markets/markets.js'
import {riskLabel,reportHTML} from '../markets/token-risk.js'
const sol='So11111111111111111111111111111111111111112'
const usdc='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const mint='9RjwNo6hBPkxayWHCqQD1VjaH8igSizEseNZNbddpump'
test('the MAXI launcher receives only the verified input/output and community',()=>{
  for(const [asset,input,output] of [
    [{id:'solana'},usdc,sol],
    [{chainId:'solana',tokenAddress:sol},usdc,sol],
    [{id:'usd-coin'},sol,usdc],
    [{chainId:'solana',tokenAddress:mint,symbol:'SOL'},sol,mint]
  ]){
    const pair=swapPair(asset)
    assert.deepEqual(pair,{input,output,url:'https://aquavaults.com/launch/swap/?community=maxifriends&input='+input+'&output='+output})
    const ok={community:'maxifriends',lockCommunity:true}
    assert.ok(widgetMatches(ok,input,output,pair))
    assert.ok(!widgetMatches(ok,output,input,pair))
    for(const bad of [null,{...ok,lockCommunity:false},{...ok,community:'stupidmfs'},{...ok,community:'other'}])
      assert.ok(!widgetMatches(bad,input,output,pair))
  }
})
test('no pair for spoofed tickers, other chains, or malformed addresses',()=>{
  for(const a of [{id:'bitcoin',symbol:'SOL'},{chainId:'ethereum',tokenAddress:mint},{chainId:'solana',tokenAddress:'SOL'},
    {id:'solana',tokenAddress:mint},{chainId:'solana',tokenAddress:mint+'&amount=7'}])assert.equal(swapPair(a),null)
})
test('risk labels expire and never invent a rating, and totals are separate from chart liquidity',()=>{
  const now=Date.now(),fixture={score:1,riskCount:0,level:'good',risks:[],fetchedAt:new Date(now-3000).toISOString()}
  assert.equal(riskLabel(fixture,now),'Lower risk · 1/100')
  assert.equal(riskLabel(fixture,now+60000),'Rug check')
  for(const a of [{score:null},{riskCount:null},{score:90},{level:'missing'}])assert.equal(riskLabel({...fixture,...a},now),'Rug check')
  const html=reportHTML({...fixture,mint,poolCount:3,pools:[],liquidity:3000})
  assert.match(html,/3 pools/)
  assert.match(html,/total across pools/)
  assert.match(html,/chart shows one pool/)
})

test('only verified chart mints enter AquaVaults and unrelated URL state survives',()=>{
  const input='https://maxifriends.com/markets/?asset=solana&av_buy=bad&input=x&outputMint=bad&av_sell=bad&av_buy=bad&inputMint=x&output=x#chart'
  const preload=widgetURL(input,swapPair({id:'solana'}))
  assert.deepEqual([...preload.searchParams],[['asset','solana'],['av_sell',usdc],['av_buy',sol]])
  assert.equal(widgetURL(preload).href,'https://maxifriends.com/markets/?asset=solana#chart')
  const custom=widgetURL(input,swapPair({chainId:'solana',tokenAddress:mint}))
  assert.equal(custom.searchParams.get('av_buy'),mint)
})

test('the approved alias requires Maxi Friends branding, a locked listing and the exact pair',()=>{
  const pair=swapPair({id:'solana'})
  const config={community:'stupidmfs',lockCommunity:true}
  const matches=(c,brand)=>widgetMatches(c,usdc,sol,pair,brand)
  assert.ok(matches(config,'Maxi Friends'))
  assert.ok(!matches(config,''))
  assert.ok(!matches(config,'Other'))
  assert.ok(!matches({...config,community:'other'},'Maxi Friends'))
  assert.ok(!matches({...config,lockCommunity:false},'Maxi Friends'))
  assert.ok(!widgetMatches(config,sol,usdc,pair,'Maxi Friends'))
})
