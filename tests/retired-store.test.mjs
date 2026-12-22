import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import worker from '../backend/worker.js'
test('Retired store has no new transactions even with previous flags enabled',async()=>{
 const env={MERCH_MODE:'test',MERCH_CHECKOUT:'yes',MERCH_PUBLISH:'yes',MERCH_PAYOUTS:'yes'}
 const call=(path,method='POST')=>worker.fetch(new Request('https://example.org/'+path,{method}),env,{})
 for(const path of ['merch-api/buy','merch-api/connect','merch-api/publish','merch-api/preview','token/community/merch-house','token/community/merch','token/stuck/merch','token/community/merch-catalog']){
  for(const method of ['GET','POST'])assert.equal((await call(path,method)).status,410,path)
 }
 assert.deepEqual((await (await call('merch-api/list','GET')).json()).items,[])
})
test('Old shop redirects and navigation no longer advertises community merch',()=>{
 const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
 assert.match(source('merch/index.html'),/http-equiv="refresh" content="0;url=\/"/)
 for(const file of ['network.js','mobile.js','launch-studio.js','c/stuck/headquarters.js','c/token/index.html','c/stuck/index.html','desk/desk.js'])assert.doesNotMatch(source(file),/\/merch\/|MAXI Merch|Merch perks|merch drop/i)
})
