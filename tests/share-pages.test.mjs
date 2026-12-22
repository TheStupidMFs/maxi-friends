import test from 'node:test'
import assert from 'node:assert/strict'
import pages from '../share-pages/_worker.js'
const base='https://share.maxifriends.com'
const origin='https://maxi-friends-beta.foolyonsol.workers.dev'
test('public preview gateway limits paths, preserves privacy and serves branded cards',async t=>{
 const get=(path,method='GET')=>pages.fetch(new Request(base+path,{method,headers:{cookie:'local',authorization:'local'}}))
 let calls=0
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  calls++
  assert.equal(init.headers,undefined)
  assert.equal(init.redirect,'manual')
  assert.ok(url.startsWith(origin+'/'))
  assert.ok(!url.includes('?'))
  if(url.endsWith('/p/4'))return new Response(null,{status:404})
  if(url.endsWith('/p/5'))return Response.redirect('https://example.org/')
  if(url.endsWith('.png'))return new Response('image',{headers:{'content-type':'image/png'}})
  return new Response('<link rel="canonical" href="'+url+'"><meta property="og:image" content="'+url+'/card.png"><meta name="twitter:image" content="'+url+'/card.png"><img src="'+url+'/card.png"><script nonce="abc">location.replace("https://maxifriends.com/?post=3&thread=1")</script>',{headers:{'content-type':'text/html','content-security-policy':"script-src 'nonce-abc'"}})
 })
 for(const path of ['/auth/me','/p/3/public.json','/p/0','/media/profile/1/public.json','/media/clip/invalid','/p/3%2f..'])assert.equal((await get(path)).status,404)
 assert.equal((await get('/p/3','POST')).status,405)
 assert.equal(calls,0)
 for(const path of ['/p/3','/media/profile/1','/media/community/solana/FOO','/media/clip/'+'a'.repeat(32)+'.0.15']){
  const r=await get(path+'?secret=drop')
  assert.equal(r.headers.get('content-security-policy'),"script-src 'nonce-abc'")
  const html=await r.text()
  assert.ok(!html.includes(origin))
  assert.ok(html.includes(base+path+'/card.png'))
  assert.ok(html.includes('https://maxifriends.com/?post=3&thread=1'))
  assert.equal(await (await get(path+'/card.png')).text(),'image')
  assert.equal((await get(path,'HEAD')).body,null)
 }
 assert.equal((await get('/p/4')).status,404)
 assert.equal((await get('/p/5')).status,502)
})

import {checkedPreview} from '../media/links.js'
test('only a validated, reachable branded preview replaces the direct link',async t=>{
 const direct='https://maxifriends.com/?post=3&thread=1'
 let response
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  assert.equal(url,base+'/p/3')
  assert.equal(init.method,'HEAD')
  assert.equal(init.credentials,'omit')
  if(!response)throw Error('Offline')
  return response
 })
 const resolve=()=>checkedPreview(origin+'/p/3',direct)
 assert.equal(await resolve(),direct)
 response=new Response(null,{status:200,headers:{'content-type':'text/html'}})
 assert.equal(await resolve(),direct)
 response.headers.set('x-maxi-preview','1')
 assert.equal(await resolve(),base+'/p/3')
 response=new Response(null,{status:404,headers:response.headers})
 assert.equal(await resolve(),direct)
})
