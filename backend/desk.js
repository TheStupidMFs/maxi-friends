import {podcast} from './podcast.js'
import {brandStudio,studioVisit} from './brand-studio.js'
import {memberAccess} from './member-access.js'
import {referralSchema} from './referral.js'
import {calendar} from '../seasons/rules.js'

const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const panels=['brief','markets','alerts','wallets','network','studio','news','season','invites','communities']
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):''
const ticker=v=>typeof v==='string'&&/^[A-Z0-9]{1,16}$/.test(v)
function settings(b){
 const list=(k,max,check)=>{
  const arr=b[k]===undefined?[]:b[k]
  if(!Array.isArray(arr)||arr.length>max||!arr.every(x=>x&&check(x)))fail(400,'Check your '+k+' and try again.')
  return arr
 }
 const layout=k=>[...new Set(list(k,panels.length,x=>panels.includes(x)))]
 const hidden=layout('hidden')
 if(hidden.length===panels.length)fail(400,'Keep at least one section visible.')
 const valid=n=>Number.isFinite(n)&&n>0&&n<1e18
 return {badge:b.badge===true,order:layout('order'),hidden,
  alerts:list('alerts',50,x=>ticker(x.symbol)&&valid(x.price)&&['above','below'].includes(x.side)).map(({symbol,price,side})=>({symbol,price,side})),
  holdings:list('holdings',250,x=>ticker(x.symbol)&&valid(x.amount)).map(({symbol,amount})=>({symbol,amount})),
  contacts:list('contacts',100,x=>Number.isSafeInteger(x.id)&&x.id>0).map(x=>({id:x.id,note:clean(x.note,240)})),
  boards:list('boards',8,x=>clean(x.name,24)&&Array.isArray(x.coins)&&x.coins.length<=250&&x.coins.every(ticker)).map(x=>({name:clean(x.name,24),coins:[...new Set(x.coins)]})),
  interest:list('interest',4,x=>['pro','coffee','merch','relay'].includes(x))}
}
export async function desk(request,url,env,cors,h){
 if(['/desk/podcast','/desk/podcast/socket'].includes(url.pathname))return podcast(request,url,env,cors,h)
 const db=env.DB,s=await h.requireSession(request,env),id=Number(s.employee_id)
 const q=(sql,...a)=>db.prepare(sql).bind(...a)
 const ok=data=>h.json({success:true,...data},200,{...cors,'Cache-Control':'private, no-store'})
 const write=request.method==='POST',path=url.pathname.slice(6)
 if(!Number.isSafeInteger(id)||id<1)fail(401,'Sign in again.')
 if(write&&path==='visit'){
  await h.securityRateLimit(request,env,'studio-visit-'+id,60,600)
  return studioVisit({db,id,b:await h.readJson(request,256),ok})
 }
 if((write?!['accept','save','studio'].includes(path):request.method!=='GET'||!['home','access','studio'].includes(path)))fail(404,'Unknown Desk action.')
 await h.securityRateLimit(request,env,'desk-'+id,60,60)
 await referralSchema(db)
 const person=await q("SELECT display_name name,created_at FROM employees WHERE id=? AND status='ACTIVE'",id).first()
 if(!person)fail(403,'Account unavailable.')
 const b=write?await h.readJson(request,90000):{}
 const eligible=async()=>await q(`SELECT 1 FROM employees WHERE id=? AND created_at>=datetime('now','-1 day')
   AND NOT EXISTS(SELECT 1 FROM mf_invites WHERE owner=? AND source IS NOT NULL)`,id,id).first()
 const started=async()=>!!(await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='maxi_plus_accounts'").first() &&
    await q('SELECT 1 FROM maxi_plus_accounts WHERE owner=? AND used=1',id).first())
 if(path==='accept'){
  if(await started())fail(409,'Accept an invite before starting MAXI+.')
  if(!await eligible())fail(409,'Invitations are for new accounts within 24 hours of joining.')
  const code=clean(b.code,20).toUpperCase()
  const source=await q(`SELECT d.owner,e.wallet_address FROM mf_desk d JOIN employees e ON e.id=d.owner
    WHERE d.code=? AND d.owner<>? AND e.status='ACTIVE' AND e.created_at<=?`,code,id,person.created_at).first()
  if(!source||source.wallet_address===s.wallet_address)fail(400,'Check your invite code.')
  const sponsor=await memberAccess(env,{employee_id:source.owner,wallet_address:source.wallet_address},h,{display:true})
  if(sponsor.unavailable)fail(409,'Could not verify this invitation. Please try again.')
  if(!sponsor.active)fail(409,'This invitation is inactive.')
  const [,r]=await db.batch([
   q(`INSERT INTO mf_invites VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET source=excluded.source WHERE source IS NULL`,id,crypto.randomUUID(),source.owner,Date.now()),
   q(`INSERT OR IGNORE INTO mf_member_refs(member,sponsor,joined) SELECT owner,source,? FROM mf_invites WHERE owner=? AND source=?`,Date.now(),id,source.owner)
  ])
  if(!r.meta.changes)fail(409,'An invitation was already accepted.')
  return ok({accepted:true})
 }
 const {active,holder,unavailable}=await memberAccess(env,s,h,{display:true,checkHolder:path!=='access'})
 if(unavailable&&(write||path==='studio'||path==='access'))fail(409,'Membership verification unavailable. Please try again.')
 if(path==='studio')return brandStudio({db,id,active,holder,write,b,ok})
 if(path==='access')return ok({active})
 const canAccept=!write && !!await eligible() && !await started()
 if(!active){
  if(write)fail(403,'An active membership is required.')
  return ok({active,eligible:canAccept,unavailable})
 }
 if(write){
  if(!b || !Number.isSafeInteger(b.version))fail(400,'Reload your Desk.')
  if(b.badge!==undefined && typeof b.badge!=='boolean')fail(400,'Choose whether to show your badge.')
  const current=await q('SELECT settings FROM mf_desk WHERE owner=? AND version=?',id,b.version).first()
  if(!current)fail(409,'Desk changed in another tab. Refresh to load it.')
  const prefs=settings({...JSON.parse(current.settings),...b})
  const row=await q('UPDATE mf_desk SET settings=?,version=version+1 WHERE owner=? AND version=? RETURNING version',JSON.stringify(prefs),id,b.version).first()
  if(!row)fail(409,'Desk changed in another tab. Refresh to load it.')
  return ok({version:row.version})
 }
 await q('INSERT OR IGNORE INTO mf_desk(owner,code) VALUES(?,?)',id,crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase()).run()
 const row=await q('SELECT * FROM mf_desk WHERE owner=?',id).first()
 const prefs=settings(JSON.parse(row.settings))
 const refs=await q(`SELECT count(*) joined,count(invoice) paid,
   (SELECT coalesce(sum(amount),0) FROM shift_ledger WHERE owner=? AND entry LIKE 'referral/%') bucks
   FROM mf_member_refs WHERE sponsor=?`,id,id).first()
 const season=calendar(Date.now())
 const shifts=(await q('SELECT count(*) n FROM attendance WHERE employee_id=? AND clock_in_date BETWEEN ? AND ?',id,season.from,season.through).first()).n
 const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(x=>x.name))
 let stats=null,people=[]
 if(['maxi_floor_posts','mf_floor_replies','maxi_floor_likes'].every(t=>tables.has(t))){
  stats=await q(`SELECT count(*) posts,coalesce(sum((SELECT count(*) FROM maxi_floor_likes l WHERE l.post_id=p.id)),0) likes,
    coalesce(sum((SELECT count(*) FROM mf_floor_replies r WHERE r.post_id=p.id)),0) replies FROM maxi_floor_posts p
    WHERE employee_id=? AND status='active' AND created_at>=datetime('now','-30 days')`,id).first()
 }
 if(tables.has('maxi_market_watchlists')&&tables.has('world_social')){
  people=(await q(`SELECT e.id,e.display_name name,count(*) common FROM maxi_market_watchlists mine
   JOIN maxi_market_watchlists theirs ON mine.symbol=theirs.symbol JOIN employees e ON e.id=theirs.employee_id
   WHERE mine.employee_id=?1 AND theirs.is_public=1 AND e.is_public=1 AND e.status='ACTIVE' AND e.id<>?1
   AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((player=?1 AND peer=e.id) OR (peer=?1 AND player=e.id)))
   GROUP BY e.id ORDER BY common DESC,e.id LIMIT 12`,id).all()).results
 }
 const benefits=['coffee','merch'].flatMap(kind=>{
  const code=env['DESK_'+kind.toUpperCase()+'_CODE']
  return typeof code==='string'&&/^[a-z0-9_-]{3,32}$/i.test(code)?[{kind,code}]:[]
 })
 return ok({active,benefits,simulcast:env.DESK_SIMULCAST==='open',holder,name:person.name,eligible:canAccept,version:row.version,code:row.code,prefs,refs,season,shifts,people,stats,owner:id})
}
