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

import {checkedPreview,postCardURL} from '../media/links.js'
import {postPreview} from '../backend/post-preview.js'
import {memory} from './memory-db.js'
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

test('a validated post keeps its card when the custom domain is offline',async t=>{
 const direct='https://maxifriends.com/?post=61&thread=1'
 const backup='https://maxifriends-share.pages.dev'
 const source=origin+'/p/61'
 const resolve=()=>checkedPreview(source,direct,61)
 let ready=false,host=backup
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  assert.equal(init.method,'HEAD')
  assert.equal(init.redirect,'error')
  assert.equal(init.credentials,'omit')
  assert.ok([base+'/p/61',backup+'/p/61'].includes(url))
  if(!ready&&url.startsWith(base))throw Error('Domain unavailable')
  return new Response(null,{headers:{'content-type':'text/html','x-maxi-preview':'1','x-maxi-card-origin':host}})
 })
 assert.equal(await resolve(),postCardURL(61))
 host=base
 assert.equal(await resolve(),source)
 ready=true
 assert.equal(await resolve(),base+'/p/61')
 assert.throws(()=>postCardURL('61?x=1'))
})

test('the copied post page serves social tags and the actual image without JavaScript',async t=>{
 const DB=memory(),db=DB.db
 t.after(()=>db.close())
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY, display_name TEXT,status TEXT,is_public INTEGER);
  CREATE TABLE maxi_teams(id INTEGER PRIMARY KEY,name TEXT);
  CREATE TABLE maxi_floor_posts(id INTEGER PRIMARY KEY,employee_id INTEGER,team_id INTEGER,body TEXT,post_type TEXT,status TEXT,media_url TEXT);
  CREATE TABLE cm_calls(post INTEGER UNIQUE,owner INTEGER,coin TEXT,days INTEGER,goal REAL,opening REAL);
  INSERT INTO employees VALUES(1,'Max','ACTIVE',1);
  INSERT INTO maxi_floor_posts VALUES(61,1,NULL,'Launch 🚀 & <friends>','update','active','');`)
 t.mock.method(globalThis,'fetch',(url,init)=>{
  assert.ok(url.startsWith(origin+'/p/61'))
  return postPreview(new Request(url,init),new URL(url),{DB})
 })
 for(const root of [origin,'https://maxifriends-share.pages.dev',base]){
  const get=url=>root===origin?fetch(url):pages.fetch(new Request(url))
  const link=root+'/p/61'
  const response=await get(link+'?post=4')
  const html=await response.text()
  if(root!==origin)assert.equal(response.headers.get('x-maxi-card-origin'),root)
  assert.ok(html.includes('property="og:title" content="Max on the Floor"'))
  assert.ok(html.includes('property="og:description" content="Launch 🚀 &amp; &lt;friends&gt;"'))
  assert.ok(html.includes('property="og:url" content="'+link+'"'))
  assert.ok(html.includes('property="og:image" content="'+link+'/card.png"'))
  assert.ok(html.includes('name="twitter:image" content="'+link+'/card.png"'))
  assert.ok(html.includes('location.replace("https://maxifriends.com/?post=61&thread=1")'))
  const png=await get(link+'/card.png')
  assert.equal(png.headers.get('content-type'),'image/png')
  assert.equal(Buffer.from(await png.arrayBuffer()).toString('hex',0,8),'89504e470d0a1a0a')
 }
 const url=postCardURL(61)
 db.exec("UPDATE maxi_floor_posts SET media_url='data:image/jpeg;base64,/9j/2Q=='")
 assert.ok((await (await pages.fetch(new Request(url))).text()).includes('property="og:image" content="'+url+'/photo.jpg"'))
 assert.equal((await pages.fetch(new Request(url+'/photo.jpg'))).headers.get('content-type'),'image/jpeg')
 for(const change of ['UPDATE employees SET is_public=0',"UPDATE employees SET is_public=1; UPDATE maxi_floor_posts SET status='hidden'","DELETE FROM maxi_floor_posts"]){
  db.exec(change)
  for(const suffix of ['','/card.png','/photo.jpg']){
   const response=await pages.fetch(new Request(url+suffix))
   assert.equal(response.status,404)
   assert.equal(await response.text(),'')
  }
 }
})
