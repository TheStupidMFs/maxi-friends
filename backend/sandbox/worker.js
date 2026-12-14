import {providers} from '../shop-provider.js'
import {shop} from '../shop.js'
const urlBase='https://maxi-shop-test.foolyonsol.workers.dev'
const reject=(status,message)=>{throw Object.assign(Error(message),{status})}
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}})
async function sha256(text){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}
export const handleTest = {
 async fetch(request,env){
  try{
   const url=new URL(request.url)
   if(!url.pathname.startsWith('/api/shop/'))return json({error:'Not found'},404)
   url.pathname=url.pathname.slice(4)
   if(url.pathname!=='/shop/stripe' && request.method==='POST' && request.headers.get('Origin')!==urlBase)reject(403,'Test shop only.')
   if(!env.SHOP_TEST_EMAILS?.trim()){
    if(request.method==='GET'&&url.pathname==='/shop/browse')return json({success:true,items:[],orders:[],signed:false,cards:null,login:providers(env).login,ready:false,manager:false})
    if(url.pathname!=='/shop/login')reject(403,'The test shop is closed.')
   }
   const config={DB:env.DB,SHOP_TEST_PLATFORM_HASH:'f2fff3cbe9a6d4b7a571b78745e1a6787f78f83196015aa44b80adf97073d828',SHOP_STRIPE_MODE:'test',SHOP_STRIPE_KEY:env.SHOP_STRIPE_KEY,SHOP_WEBHOOK_SECRET:env.SHOP_WEBHOOK_SECRET,
     SHOP_AUTH_DOMAIN:env.SHOP_AUTH_DOMAIN,SHOP_AUTH_CLIENT:env.SHOP_AUTH_CLIENT,SHOP_TEST_EMAILS:env.SHOP_TEST_EMAILS,SHOP_SANDBOX:true}
   await env.DB.batch(['CREATE TABLE IF NOT EXISTS employees(id INTEGER PRIMARY KEY,status TEXT)',
     'CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, window INTEGER, hits INTEGER)'].map(sql=>env.DB.prepare(sql)))
   return await shop(request,url,config,{},{
    json,sha256,requireSession:()=>reject(401,'Use your test login.'),
    async readJson(req,max){
     const text=await req.text()
     if(text.length>max)reject(413,'Too large')
     try{return JSON.parse(text)}catch{reject(400,'Invalid JSON')}
    },
    async securityRateLimit(req,_,bucket,limit,seconds){
     const key=await sha256(bucket+'|'+(req.headers.get('CF-Connecting-IP')||'unknown'))
     const window=Math.floor(Date.now()/1000/seconds)
     const row=await env.DB.prepare(`INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET
      hits=CASE WHEN window=excluded.window THEN hits+1 ELSE 1 END,window=excluded.window RETURNING hits`).bind(key,window).first()
     if(row.hits>limit)reject(429,'Try later.')
    }
   })
  }catch(e){return json({success:false,error:e.status<500?e.message:'Test shop unavailable.'},e.status||500)}
 }
}

// Keep all sandbox records inside a single SQLite-backed test object.
export class TestShop {
 constructor(ctx,env){
  const storage=ctx.storage
  const DB={
   prepare(query){
    const bind=(...args)=>{
     const execute=()=>storage.sql.exec(query,...args)
     return {bind,first:()=>execute().toArray()[0]??null,all:()=>({results:execute().toArray()}),
       run(){const cursor=execute();cursor.toArray();return {meta:{changes:cursor.rowsWritten}}}}
    }
    return bind()
   },
   batch(statements){return storage.transactionSync(()=>statements.map(stmt=>stmt.run()))}
  }
  this.config={...env,DB}
 }
 fetch(req){return handleTest.fetch(req,this.config)}
}
export default {
 fetch(request,env){
  return env.TEST_STORE.get(env.TEST_STORE.idFromName('shop-test-v1')).fetch(request)
 }
}
