import {clubSpace} from './club.js'
import {checkpoint,summitStatus} from './ascent-save.js'
import {expedition} from './expedition.js'
import {prepare} from './access.js'
import {install} from './shift.js'
import {worn} from './hq.js'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
let initialized
async function tables(db){
 if(initialized===db)return
 await db.batch([
 'CREATE TABLE IF NOT EXISTS world_results (match TEXT, player INTEGER, xp INTEGER, ranked INTEGER, won INTEGER, finished INTEGER, PRIMARY KEY(match,player))',
 'CREATE INDEX IF NOT EXISTS world_history ON world_results(player,finished)',
 'CREATE INDEX IF NOT EXISTS world_week ON world_results(finished)',
 'CREATE TABLE IF NOT EXISTS world_social (player INTEGER, peer INTEGER, state TEXT, PRIMARY KEY(player,peer))',
 'CREATE TABLE IF NOT EXISTS world_reports (reporter INTEGER, peer INTEGER, reason TEXT, room TEXT, created INTEGER)'
 ].map(q=>db.prepare(q)))
 initialized=db
}
const name=p=>p.is_public?(p.display_name||p.app_username||'Player').slice(0,24):'Player'
const shared='FROM world_results a JOIN world_results b ON a.match=b.match AND a.player<>b.player'
export async function saveMatch(db,r){
 const active=r.players.filter(p=>p?.ws&&p.rounds>=3)
 if(active.length<2)return []
 const ranked=+(!r.says&&!r.racing&&!r.private&&active.length===4),now=Date.now()
 await db.batch(active.map(p=>db.prepare('INSERT OR IGNORE INTO world_results(match,player,xp,ranked,won,finished) VALUES(?,?,?,?,?,?)')
  .bind(r.id,p.id,p.xp,ranked,+(r.says?p.won:r.wins[p.slot>>1]>r.wins[1-(p.slot>>1)]),now)))
 return active.map(p=>p.id)
}
export async function world(req,url,env,cors,h){
 const action=url.pathname.slice(7),db=env.DB
 const ok=payload=>h.json({success:true,...payload},200,cors)
 const room=()=>env.WORLD.get(env.WORLD.idFromName('plaza-01'))
 const send=async(path,data)=> (await room().fetch('https://internal/'+path,{method:'POST',body:JSON.stringify(data)})).json()
 if(action==='socket'&&req.method==='GET'&&req.headers.get('Upgrade')?.toLowerCase()==='websocket'){
  if(!cors['Access-Control-Allow-Origin'])fail(403,'Invalid origin')
  return room().fetch(req)
 }
 if(action==='list'&&req.method==='GET')return ok(await send('list',{}))
 await tables(db)
 if(action==='board'&&req.method==='GET'){
  const now=new Date()
  now.setUTCHours(0,0,0,0);now.setUTCDate(now.getUTCDate()-(now.getUTCDay()+6)%7)
  const {results}=await db.prepare(`SELECT player id,e.display_name,e.app_username,e.is_public,SUM(xp) xp,SUM(won) wins
   FROM world_results JOIN employees e ON e.id=player WHERE ranked=1 AND finished>=? AND e.status='ACTIVE' AND e.is_public=1
   GROUP BY player ORDER BY xp DESC,wins DESC,player LIMIT 25`).bind(+now).all()
  return ok({board:results.map(p=>({id:p.id,name:name(p),xp:p.xp,wins:p.wins}))})
 }
 const body=req.method==='POST'?await h.readJson(req,2048):{}
 const watch=action==='enter'&&body?.mode==='watch'
 const s=watch?null:await h.requireSession(req,env),id=Number(s?.employee_id||0)
 if(action==='wardrobe'&&req.method==='GET')return ok({maxi:await summitStatus(db,id,true)})
 if(action==='summit'&&req.method==='GET'){
  await prepare(db)
  if(!await summitStatus(db,id,true)||await db.prepare('SELECT 1 FROM mf_timeouts WHERE target=? AND until>?').bind(id,Date.now()).first())fail(403,'Earn MAXI status at 21,000 m to enter.')
  return ok({member:true})
 }
 if(action==='friends'&&req.method==='GET'){
  await install(db)
  const {results}=await db.prepare(`SELECT e.id,e.display_name name FROM world_social a JOIN world_social b ON b.peer=a.player AND b.player=a.peer
    JOIN employees e ON e.id=a.peer JOIN hq_preferences h ON h.owner=e.id
    WHERE a.player=? AND a.state='link' AND b.state='link' AND h.presence=1 AND e.is_public=1 AND e.status='ACTIVE' LIMIT 100`).bind(id).all()
  const {ids}=await send('online',{id,peers:results.map(p=>p.id)})
  return ok({online:results.filter(r=>ids.includes(r.id))})
 }
 if(action==='me'&&req.method==='GET'){
  const stats=await db.prepare('SELECT COALESCE(SUM(xp),0) xp,COUNT(*) games FROM world_results WHERE player=?').bind(id).first()
  const {results}=await db.prepare(`SELECT b.player id,e.display_name,e.app_username,e.is_public,m.state mine,t.state theirs,MAX(a.finished) last
   ${shared} JOIN employees e ON e.id=b.player
   LEFT JOIN world_social m ON m.player=a.player AND m.peer=b.player
   LEFT JOIN world_social t ON t.player=b.player AND t.peer=a.player
   WHERE a.player=? AND e.status='ACTIVE' AND COALESCE(m.state,'')!='block' AND COALESCE(t.state,'')!='block'
   GROUP BY b.player ORDER BY last DESC LIMIT 30`).bind(id).all()
  return ok({...stats,peers:results.map(p=>({id:p.id,name:name(p),public:!!p.is_public,sent:p.mine==='link',invited:p.theirs==='link'}))})
 }
 if(req.method!=='POST'||!body)fail(404,'Unknown game action')
 await h.securityRateLimit(req,env,'world-'+(watch?'watch':id),35,60)
 if(action==='expedition'&&['save','load'].includes(body.action))return ok(await checkpoint(db,id,body))
 if(action==='expedition'){await prepare(db);return ok(await expedition(db,id,body))}
 if(action==='enter'){
  if(!watch){
   await prepare(db)
   if(await db.prepare('SELECT 1 FROM mf_timeouts WHERE target=? AND until>?').bind(id,Date.now()).first())fail(403,'World access temporarily paused by moderation.')
  }
  const {mode,avatar}=body
  const code=['join','watch','resume'].includes(mode)?String(body.code||''):''
  if(!['plaza','watch','quick','public','private','join','resume'].includes(mode)||(['join','resume','watch'].includes(mode)&&!/^[A-Z0-9]{6}$/.test(code)))fail(400,'Check the six-character room code.')
  const user=watch?null:await db.prepare('SELECT display_name,app_username,is_public FROM employees WHERE id=?').bind(id).first()
  const blocked=watch?[]:(await db.prepare("SELECT player,peer FROM world_social WHERE (player=? OR peer=?) AND state='block'").bind(id,id).all()).results.map(p=>p.player===id?p.peer:p.player)
  const space=mode==='plaza'&&typeof body.space==='string'?body.space:''
  if(space==='summit-lodge'){
   if(!await summitStatus(db,id,true))fail(403,'Earn MAXI status at 21,000 m to enter.')
  }else if(space&&!clubSpace(space)&&!['city-club','city-exchange','city-arcade','city-heights','city-studio'].includes(space)){
   const info=await h.space(space)
   if(!info||blocked.includes(info.owner))fail(403,'Space unavailable.')
  }
  if(mode==='plaza')await install(db)
  const outfit=mode==='plaza'?await worn(db,id,true):{}
  const maxi=!watch&&(mode==='plaza'||avatar===2)&&await summitStatus(db,id,true)
  const ticket=await send('ticket',{mode,maxi,says:body.says===true,gp:body.gp===true,racing:body.gp===true||body.racing===true,outfit,space,code,id,blocked,public:!!user?.is_public,name:user?name(user):'',avatar:(avatar!==2||maxi)&&Number.isInteger(avatar)&&avatar>=0&&avatar<26?avatar:0,expires:watch?Date.now()+900000:Date.parse(s.expires_at)})
  if(!ticket.key)fail(429,'Busy right now. Try again soon.')
  return ok(ticket)
 }
 const peer=Number(body.peer)
 if(!Number.isSafeInteger(peer)||peer<1||peer===id)fail(400,'Invalid player')
 const played=await db.prepare('SELECT 1 ok '+shared+' WHERE a.player=? AND b.player=? LIMIT 1').bind(id,peer).first()
 if(!played&&!(await send('together',{id,peer})).ok)fail(403,'Play a match together first.')
 if(action==='report'){
  const reason=String(body.reason||'').trim().slice(0,300)
  if(!reason)fail(400,'Include a reason.')
  await db.prepare('INSERT INTO world_reports VALUES(?,?,?,?,?)').bind(id,peer,reason,String(body.code||'').slice(0,6),Date.now()).run()
  return ok({})
 }
 if(action==='block'){
  await db.prepare("INSERT OR REPLACE INTO world_social VALUES(?,?,'block')").bind(id,peer).run()
  await send('block',{id,peer})
  return ok({})
 }
 if(action==='link'&&played){
  const mutual=async()=> (await db.prepare('SELECT player,state FROM world_social WHERE (player=? AND peer=?) OR (player=? AND peer=?)').bind(id,peer,peer,id).all()).results
  if((await mutual()).some(p=>p.state==='block'))fail(403,'Connection unavailable.')
  await db.prepare("INSERT OR IGNORE INTO world_social VALUES(?,?,'link')").bind(id,peer).run()
  const links=await mutual()
  if(links.length!==2||links.some(p=>p.state!=='link'))return ok({pending:true})
  await h.ensureJobsTables(db)
  const chat=await h.ensureConversation(db,id,peer,'world',1)
  return ok({chat:chat.id})
 }
 fail(404,'Unknown game action')
}
