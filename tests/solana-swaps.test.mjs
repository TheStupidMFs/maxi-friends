import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const marketFile=name=>readFileSync(new URL('../markets/'+name,import.meta.url),'utf8')

test('The STUCK footer credits the actual swap widget and keeps the price sources separate',()=>{
  const app=marketFile('markets.js')
  const coin=marketFile('coin.js')
  const footer=coin.match(/<footer>(.*?)<\/footer>/s)?.[1]
  assert.match(footer,/DEX Screener.*GeckoTerminal/)
  const link=footer.match(/Solana swaps powered by <a [^>]*href="([^"]+)"[^>]*>AquaVaults<\/a>/)?.[1]
  assert.equal(link,'https://aquavaults.com/swap?community=maxifriends')
  assert.ok(app.includes("apiBase:'"+new URL(link).origin+"/'"))
  assert.match(app,/AquaVaultsSDK\.mount\(/)
  assert.doesNotMatch(footer,/tks/i)
  assert.match(coin,/TKS · Trades in SOL/)
})
