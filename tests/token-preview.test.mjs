import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import worker from '../backend/worker.js'
import {tokenID,spotAssets,site,gateway} from '../markets/share-id.js'
import {stuck} from '../markets/stuck.js'
import {communityCards,communityCard} from '../markets/share-list.js'
import {shareButton} from '../markets/share-token.js'

const page=(path,method='GET')=>worker.fetch(new Request(gateway+path,{method}),{}, {})
const file=path=>readFileSync(new URL('..'+path,import.meta.url))
const mint='So11111111111111111111111111111111111111112'
const route='/token/solana/'+mint
const pair=(address,symbol,name,chainId='solana')=>({
 chainId,baseToken:{address,symbol,name},liquidity:{usd:100000},priceUsd:1,pairAddress:stuck.pairAddress
})
function png(buf){
 assert.equal(buf.toString('hex',0,8),'89504e470d0a1a0a')
 assert.equal(buf.readUInt32BE(16),1000)
 assert.equal(buf.readUInt32BE(20),525)
 assert.ok(buf.length<1000000)
}
function card(html,url,market){
 assert.ok(html.includes('property="og:url" content="'+url+'"'))
 const image=url.replace(/\/?$/,'/')+'card.png'
 assert.ok(html.includes('property="og:image" content="'+image+'"'))
 assert.ok(html.includes('name="twitter:image" content="'+image+'"'))
 assert.match(html,/name="twitter:card" content="summary_large_image"/)
 assert.ok(html.includes('location.replace("'+market+'")'))
 assert.ok(html.includes('href="'+market+'"'))
}
test('first-party card pages cover the curated spot list and pinned community mints',()=>{
 const curated=file('/backend/market-data.js').toString().split('const CURATED_ASSETS = [')[1].split('\n]')[0]
 assert.deepEqual([...curated.matchAll(/\['([^']+)', '[^']+', '([^']+)', '([^']+)'\]/g)].map(x=>x.slice(1)),spotAssets)
 const all=spotAssets.map(([id])=>tokenID('spot',id)).concat(communityCards.map(a=>tokenID(a.chainId,a.tokenAddress)))
 for(const item of all){
  const html=file(item.path+'/index.html').toString()
  card(html,site+item.path+'/',item.market)
  assert.ok(html.includes('$'+(item.symbol||communityCard(item).symbol)))
  png(file(item.path+'/card.png'))
 }
 png(file('/assets/maxi-markets-v1.png'))
})
test('only supported IDs produce controls or routes, never ticker-only or crossed identities',async()=>{
 assert.ok(shareButton({id:'solana',symbol:'BAD'}).includes('Share $SOL'))
 assert.ok(shareButton(stuck).includes(stuck.tokenAddress))
 assert.equal(shareButton({symbol:'SOL'}),'')
 assert.equal(shareButton({...stuck,tokenAddress:mint}),'')
 assert.equal(shareButton({id:'solana',chainId:'spot',tokenAddress:'solana'}),'')
 for(const [chain,id] of [['solana','SOL'],['spot','SOL'],['solana','1'.repeat(32)],['solana','0'.repeat(44)],['eth','x/xx'],['eth','a..b'],['eth','a"b'],['community','bitcoin'],['stuck','bitcoin']]){
  assert.equal(tokenID(chain,id),null)
 }
 for(const path of ['/token/spot/BTC','/token/solana/BTC','/token/eth/a%2Fb',route+'/more']){
  assert.equal((await page(path)).status,404,path)
 }
 assert.equal((await page(route,'POST')).status,405)
})
test('public endpoints ignore private query strings and spoofed identity, preserving the exact mint',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
  calls.push(url)
  return Response.json({pairs:[pair(mint,'BAD','Wrong chain','ethereum'),pair(stuck.tokenAddress,'BAD','Wrong mint'),pair(mint,'wSol','W"><script>attack()</script>')]})
 })
 const response=await page(route+'?ref=secret&swap=1&symbol=BAD&redirect=https://example.org')
 assert.equal(response.status,200)
 const html=await response.text()
 card(html,gateway+route,site+'/markets/?dex=solana%3A'+mint)
 assert.match(html,/\$WSOL/)
 assert.doesNotMatch(html,/secret|swap=1|BAD|example.org|<script>attack/)
 assert.equal(calls.length,1)
 assert.ok(calls[0].endsWith('/tokens/'+mint))
 const image=await page(route+'/card.png')
 assert.equal(image.headers.get('content-type'),'image/png')
 png(Buffer.from(await image.arrayBuffer()))
 for(const path of [route,route+'/card.png']){
  const header=await page(path,'HEAD')
  assert.equal(header.status,200)
  assert.equal(header.body,null)
 }
})
test('missing, case-mismatched and unavailable listings preserve the link without a misleading ticker',async t=>{
 let down=false
 t.mock.method(globalThis,'fetch',async()=>{
  if(down)throw Error('offline')
  return Response.json({pairs:[pair(mint.toLowerCase(),'BAD','Do not match')]})
 })
 for(down of [false,true]){
  const html=await (await page(route)).text()
  card(html,gateway+route,site+'/markets/?dex=solana%3A'+mint)
  assert.doesNotMatch(html,/BAD|AquaVaults/)
  assert.match(html,/Token · SOLANA/)
 }
})

test('contract lookup falls back to a matching pool when the primary provider misses',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
  calls.push(url)
  if(!url.includes('search?q='))return new Response(null,{status:503})
  return Response.json({pairs:[pair(mint,'wSOL','Wrapped Solana')]})
 })
 const html=await (await page(route)).text()
 assert.ok(calls.some(url=>url.endsWith('search?q='+mint)))
 assert.match(html,/\$WSOL/)
 card(html,gateway+route,site+'/markets/?dex=solana%3A'+mint)
})
test('community link identity is pinned by full contract even with an unavailable directory',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request')})
 for(const asset of communityCards){
  const target=tokenID(asset.chainId,asset.tokenAddress)
  const html=await (await page(target.path+'?symbol=BAD')).text()
  assert.ok(html.includes('$'+asset.symbol))
  assert.ok(html.includes(asset.name))
  assert.doesNotMatch(html,/BAD/)
  assert.equal(communityCard({...target,key:'ethereum:'+target.id}),undefined)
 }
 assert.equal(fetch.mock.callCount(),0)
})
