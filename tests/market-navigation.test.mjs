import test from 'node:test'
import assert from 'node:assert/strict'
import {readMarket,marketURL} from '../markets/navigation.js'

const market='https://example.org/markets/'
const parse=s=>readMarket(new URL(s,market))
test('Market navigation round-trips each independent tool and drops the previous filters',()=>{
 const dirty=market+'?tool=compare&coin=BTC&range=7D&vs=SOL&watchlist=1&search=wrong&watch=stale&ref=abc#community-watch'
 for(const name of ['solana','community-watch','discover','watchlist','search','radar','overview','spot','tks','pulse','perps','compare','alerts']){
  const link=marketURL(dirty,name,'ETH','sol & btc')
  const view=readMarket(link)
  assert.equal(view.tool,name)
  assert.equal(link.searchParams.get('ref'),'abc')
  assert.equal(view.query,name==='search'?'sol & btc':'')
  assert.equal(link.searchParams.has('watch'),false)
  assert.equal(view.range,'24H')
  assert.equal(view.coin,['solana','compare','alerts','radar'].includes(name)?'ETH':'SOL')
 }
})
test('Old links, bookmarked comparisons and invalid tools open predictable views',()=>{
 assert.equal(parse('?tool=old#community-watch').tool,'community-watch')
 assert.equal(parse('?tool=bad&search=%20').tool,'solana')
 assert.equal(parse('?tool=spot&search=doge').tool,'search')
 assert.equal(parse('?watchlist=1&search=doge').query,'')
 assert.deepEqual(parse('?tool=compare&coin=BTC&vs=SOL&range=30D'),
  {tool:'compare',coin:'BTC',peer:'SOL',range:'30D',query:''})
 assert.equal(parse('?tool=compare&range=invalid').range,'24H')
})
test('Going to Discover or Dashboard clears the whale filter without losing tracking arguments',()=>{
 const from=market+'?watch=old&via=network#community-watch'
 const discover=marketURL(from,'discover','BTC')
 assert.equal(discover.href,market+'?via=network&tool=discover')
 assert.equal(marketURL(discover,'solana','BTC').href,market+'?via=network&coin=BTC')
 assert.equal(marketURL(discover,'solana','SOL').href,market+'?via=network')
})
