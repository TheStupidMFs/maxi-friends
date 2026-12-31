import test from 'node:test'
import assert from 'node:assert/strict'
import {boardSearchTerm,swapTarget} from '../markets/markets.js'

test('cashtags and plain tickers use the same board filter',()=>{
  for(const symbol of ['SOL','BTC','ETH','STUPID','A1']){
    assert.equal(boardSearchTerm('  $'+symbol+' '),symbol.toLowerCase())
    assert.equal(boardSearchTerm('$'+symbol.toLowerCase()),boardSearchTerm(symbol))
  }
  assert.equal(boardSearchTerm(' Solana '),'solana')
  assert.equal(boardSearchTerm('  '),'')
  assert.equal(boardSearchTerm('$'),'$')
  assert.equal(boardSearchTerm('MY$TOKEN'),'my$token')
})

test('a ticker match alone cannot select a Solana swap destination',()=>{
  const term=boardSearchTerm('$SOL')
  assert.equal(swapTarget({id:term,symbol:'SOL'}),undefined)
  assert.equal(swapTarget({chainId:'solana',tokenAddress:term,symbol:'SOL'}),undefined)
  assert.equal(swapTarget({id:'solana'}).address,'So11111111111111111111111111111111111111112')
})
