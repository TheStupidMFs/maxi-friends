import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {randomBytes,randomInt} from 'node:crypto'
import {billing,entitlement} from '../../backend/plus.js'
import {recordPunch,shift} from '../../backend/shift.js'
import {memory} from '../memory-db.js'

const host='127.0.0.1:5500'
const origin='http://'+host
const root=new URL('../../',import.meta.url)
const files=new Map(['app.css','app.js','billing.js','card.js','art.js','tiers.js'].map(name=>['/membership/'+name,'membership/'+name]))
for(const name of ['maxi-wordmark.svg','maxi.svg','Fooly.jpg'])files.set('/assets/'+name,'assets/'+name)
files.set('/local.js','tests/maxi-plus/local.js')
const types={js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg'}
const nonce=()=>randomBytes(32).toString('hex')
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(new Date())

async function page(){
 const raw=await readFile(new URL('membership/index.html',root),'utf8')
 const section=raw.match(/<section id="plus".*?<\/section>/)[0]
 return raw.replace(section,'')
  .replace(/<link rel="stylesheet" href="\/[^"]+">/g,'')
  .replace(/<script[^>]+src="\/[^"]+"><\/script>/g,'')
  .replace('<script type="module"', '<script src="/local.js"></script><script type="module"')
  .replace(/<header>[\s\S]*?<main/, '<main')
  .replace('<section class="top"',section+'<p id="instructions">Use a Stripe test card only. This temporary account is separate from your live profile.</p><button hidden class="primary" id="testPunch">Test clock-in</button><p id="outcome" role="status"></p><section class="top"')
  .replace(/<footer>.*?<\/footer>/,'')
  .replace('<h1>My Membership<span>.</span></h1>','<h1>MAXI+ sandbox</h1>')
  .replace('</head>','<style>#plus{margin:0 0 14px}#benefits,#manage{display:none}#instructions,#outcome{margin:12px 0 20px;color:#45526c}.top{padding:14px 0 40px}</style></head>')
}
export async function launch(key){
 if(!key.startsWith('rk_test_'))throw Error('Sandbox only')
 const DB=memory(),env={DB,PLUS_TEST_KEY:key,PLUS_MODE:'sandbox'}
 const id=randomInt(10000000,2000000000)
 DB.db.exec('CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,employee_number,is_public);CREATE TABLE attendance(employee_id,clock_in_date,xp_earned,PRIMARY KEY(employee_id,clock_in_date))')
 DB.db.prepare('INSERT INTO employees VALUES(?,?,?,0)').run(id,'Test member','TEST')
 const h={requireSession:()=>({employee_id:id,wallet_address:'member:test'}),ownedNfts:()=>[],
  securityRateLimit(){},readJson:req=>req.body,json:data=>data,pacificDate:today}
 const ticket=nonce(),cookie='maxi_test='+nonce()
 let entered=false,busy=false
 const html=await page()
 const server=createServer(async(req,res)=>{
  const send=(code,body,type='text/plain')=>{res.writeHead(code,{'Content-Type':type});res.end(body)}
  const json=(code,data)=>send(code,JSON.stringify(data),'application/json')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  if(req.headers.host!==host)return send(403,'Invalid host')
  if(!entered&&req.method==='GET'&&req.url==='/start/'+ticket){
   entered=true
   res.setHeader('Set-Cookie',cookie+'; Path=/; HttpOnly; SameSite=Lax')
   res.setHeader('Location','/membership/')
   return send(303,'')
  }
  if(!req.headers.cookie?.split(/;\s*/).includes(cookie))return send(403,'Use the one-time address from the MAXI+ launcher.')
  const url=new URL(req.url,origin),path=url.pathname
  let locked=false
  try{
   if(req.method==='GET'&&path==='/membership/')return send(200,html,'text/html; charset=utf-8')
   if(req.method==='GET'&&files.has(path))return send(200,await readFile(new URL(files.get(path),root)),types[path.split('.').pop()])
   if(req.headers['x-maxi-test']!=='1')return send(403,'Local app only')
   if(req.method==='GET'){
    if(path==='/auth/me')return json(200,{profile:{displayName:'Test member',username:'sandbox',employeeNumber:'TEST',avatarUrl:'/assets/Fooly.jpg'}})
    if(['/shift/state','/shift/member'].includes(path))return json(200,await shift(req,url,env,{},h))
   }
   if(req.method!=='POST'||req.headers.origin!==origin)return send(403,'Local app only')
   if(busy)return json(409,{error:'A test is already running.'})
   locked=busy=true
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>1024)return send(413,'Too large')}
   if(path==='/test-punch'){
    const member=await entitlement(env,id)
    if(!member.active)return json(409,{error:'Finish a test checkout first.'})
    const punch=await recordPunch(DB,id,today(),0,[],member.active)
    return json(200,{newPunch:!!punch.meta.changes})
   }
   if(['/plus/portal','/plus/checkout'].includes(path))return json(200,await billing({method:'POST',body:JSON.parse(body)},url,env,{},h))
   return send(404,'Unknown test action')
  }catch(err){
   const safe=err.status===409||err.status===400
   json(safe?err.status:502,{error:safe?err.message:'Stripe test request failed. Check the sandbox account and restricted key permissions.'})
  }finally{if(locked)busy=false}
 })
 await new Promise((resolve,reject)=>server.once('error',reject).listen(5500,'127.0.0.1',resolve))
 server.on('close',()=>DB.db.close())
 return {server,start:origin+'/start/'+ticket}
}
