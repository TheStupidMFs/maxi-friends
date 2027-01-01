import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const source=read('desk/desk.js')
const route='/desk/?view=invites'
const member={active:true,code:'ABCDEF123456',refs:{joined:8,paid:3,bucks:150},prefs:{hidden:['invites']}}

async function load(data,url=route){
 const elements=new Map(),calls=[],copied=[],shares=[]
 const select=key=>{
  if(!elements.has(key))elements.set(key,{classList:{add(){}},innerHTML:''})
  return elements.get(key)
 }
 let session=data?'viewer':''
 const MF={token:()=>session,esc:String,api:async(...args)=>{calls.push(args);return data}}
 await runInNewContext(source,{
  window:{MF,addEventListener(){}},document:{querySelector:select},URLSearchParams,
  location:new URL(url,'https://maxifriends.com'),
  navigator:{clipboard:{writeText:value=>copied.push(value)},share:payload=>shares.push({url:payload.url,text:payload.text})}
 })
 return {board:select('#board').innerHTML,invite:select('#invite').innerHTML,
  code:select('#invite input').value,calls,copied,shares,
  click:act=>select('#desk').onclick({target:{closest:()=>({dataset:{act}})}})}
}

test('Share & earn opens with a hidden Desk panel and shares only on request',async()=>{
 const page=await load(member)
 assert.match(page.board,/ABCDEF123456/)
 assert.match(page.board,/1,000 MAXI Bucks/)
 assert.match(page.board,/150<\/b>Bucks earned/)
 assert.deepEqual(page.copied,[])
 assert.deepEqual(page.shares,[])
 await page.click('copy')
 await page.click('code')
 await page.click('share')
 const url='https://maxifriends.com/desk/?ref=ABCDEF123456&card=1'
 assert.deepEqual(page.copied,[url,'ABCDEF123456'])
 assert.deepEqual(page.shares.map(share=>share.url),[url])
 assert.match(page.shares[0].text,/1,000 MAXI Bucks.*first qualifying MAXI\+ payment/)
 assert.deepEqual(page.calls,[['/desk/home']])
})

test('Guests, nonmembers and unavailable accounts get no sender credentials',async()=>{
 for(const [data,action] of [[null,'Sign in'],[{...member,active:false},'Explore MAXI+'],
  [{...member,unavailable:true},'Try again'],[{...member,code:null},'Try again']]){
  const page=await load(data)
  assert.ok(page.board.includes(action))
  assert.doesNotMatch(page.board,/ABCDEF123456|Copy code|Copy invite link/)
  assert.deepEqual(page.calls,data?[['/desk/home']]:[])
 }
})

test('A new member can enter a code before upgrading and a recipient link takes priority',async()=>{
 const account={active:false,eligible:true}
 const manual=await load(account)
 assert.match(manual.invite,/Accept invitation/)
 assert.match(manual.invite,/1,000 MAXI Bucks/)
 assert.match(manual.invite,/before starting MAXI\+/)
 assert.deepEqual(manual.calls,[['/desk/home']])
 for(const url of ['/desk/?ref=ABCDEF123456','/desk/?ref=ABCDEF123456&card=1',route+'&ref=ABCDEF123456']){
  const prefill=await load(account,url)
  assert.equal(prefill.code,'ABCDEF123456')
  assert.doesNotMatch(prefill.board,/ref-card/)
  assert.deepEqual(prefill.calls,[['/desk/home']])
 }
})

test('The referral card displays the actual ledger total across reward changes',async()=>{
 const page=await load({...member,refs:{joined:2,paid:2,bucks:1050}})
 assert.match(page.board,/1,050<\/b>Bucks earned/)
})

test('Menu, Desk and Marketplace shortcuts use the sender view',()=>{
 for(const file of ['together.js','mobile.js','experience.js','desk/index.html','bucks/index.html']){
  assert.ok(read(file).includes(route),file)
 }
 for(const file of ['together.js','mobile.js','experience.js','bucks/index.html']){
  assert.ok(read(file).includes('1,000 MAXI Bucks'),file)
 }
 assert.equal(read('bucks/index.html').split(route).length-1,2)
})

test('Invite previews are available without scripts and keep the original referral URL',()=>{
 const head=read('desk/index.html').split('</head>')[0]
 const tags=new Map(Array.from(head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g),m=>[m[1],m[2]]))
 assert.equal(tags.get('twitter:card'),'summary_large_image')
 assert.equal(tags.get('og:image:type'),'image/jpeg')
 assert.equal(tags.get('og:image:width'),'1200')
 assert.equal(tags.get('og:image:height'),'600')
 for(const field of ['title','description','image','image:alt']){
  assert.ok(tags.get('og:'+field))
  assert.equal(tags.get('twitter:'+field),tags.get('og:'+field))
 }
 assert.doesNotMatch(head,/og:url|rel="canonical"/i)
 const asset=new URL(tags.get('og:image'))
 assert.equal(asset.origin,'https://maxifriends.com')
 assert.match(asset.pathname,/^\/assets\/[\w-]+\.jpg$/)
 const data=readFileSync(new URL('..'+asset.pathname,import.meta.url))
 assert.equal(data.readUInt16BE(0),0xffd8)
 assert.ok(data.length<5_000_000)
})
