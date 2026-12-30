import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const page=await readFile(new URL('../district/index.html',import.meta.url),'utf8')

async function openNetwork(t,session){
 const [,href,textContent]=page.match(/<a id="identity" href="([^"]+)">([^<]+)<\/a>/)
 const identity=Object.assign(new EventTarget(),{href,textContent})
 const location=new URL('https://maxifriends.com/district/?ref=home')
 const login=t.mock.fn(),reload=t.mock.fn(),storage=new Map()
 location.reload=reload
 const element={
  elements:{compensationType:{}},children:[],querySelector:()=>({}),
  append(){},replaceChildren(){},setAttribute(){},addEventListener(){},close(){}
 }
 const events=new EventTarget()
 const environment={
  window:{MF:{token:()=>session,login,esc:String,api:()=>new Promise(()=>{})},scrollTo(){}},
  document:{getElementById:id=>id==='identity'?identity:element,body:{classList:{toggle(){}}},addEventListener(){},querySelector:()=>null},
  history:{},location,sessionStorage:{setItem:(k,v)=>storage.set(k,v)},
  addEventListener:events.addEventListener.bind(events)
 }
 for(const [key,value] of Object.entries(environment)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key])
 }
 t.mock.method(globalThis,'setInterval',()=>0)
 await import('../district/district.js?session='+session)
 return {identity,login,reload,storage,location,events,
  click:()=>identity.dispatchEvent(new Event('click',{cancelable:true})),
  change:value=>{session=value}}
}

test('Network guests sign in from the current tab, including filters and query',async t=>{
 const {identity,login,storage,location,events,click}=await openNetwork(t,null)
 assert.equal(identity.href,'/')
 assert.equal(identity.textContent,'Sign in')
 for(const hash of ['','#jobs','#people?q=audio%20editor','#projects']){
  location.hash=hash
  events.dispatchEvent(new Event('hashchange'))
  assert.equal(click(),false)
  assert.equal(storage.get('maxi.auth.return'),'/district/?ref=home'+hash)
 }
 assert.equal(login.mock.callCount(),4)
})

test('MAXI HQ is a normal member link and cannot open after sign-out',async t=>{
 const {identity,login,reload,click,change}=await openNetwork(t,'member')
 assert.equal(identity.href,'/shift/')
 assert.equal(identity.textContent,'MAXI HQ')
 assert.equal(click(),true)
 change(null)
 assert.equal(click(),false)
 assert.equal(reload.mock.callCount(),1)
 assert.equal(login.mock.callCount(),0)
})
