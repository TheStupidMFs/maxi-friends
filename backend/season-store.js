import {cosmetics} from '../seasons/rules.js'
import {day} from '../community/rules.js'

export const storeTables=[
 'sx_wear(owner INTEGER,slot TEXT,item TEXT,PRIMARY KEY(owner,slot))',
 "sx_task(id TEXT PRIMARY KEY,owner INTEGER,title TEXT,brief TEXT,reward INTEGER,due INTEGER,created INTEGER,state TEXT DEFAULT 'open',winner INTEGER,closed INTEGER)",
 'sx_entry(task TEXT,author INTEGER,body TEXT,created INTEGER,PRIMARY KEY(task,author))',
 "sx_promo(id INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER,brand TEXT,title TEXT,kind TEXT,body TEXT,season INTEGER,created INTEGER,state TEXT DEFAULT 'pending',winner INTEGER,reviewer INTEGER,destination TEXT)",
 'sx_compete(promo INTEGER,person INTEGER,body TEXT,created INTEGER,PRIMARY KEY(promo,person))'
]
const balance='(SELECT coalesce(sum(amount),0) FROM shift_ledger WHERE owner=?)'
export async function store(ctx){
 const {q,id,b,write,read,ok,fail,s,now,plus}=ctx
 if(write){
  const item=cosmetics.find(c=>c.key===b.item)
  if(!item)fail(400,'Choose a design.')
  const receipt='closet/'+item.key
  if(b.action==='remove'){
   await q('DELETE FROM sx_wear WHERE owner=? AND slot=? AND item=?',id,item.slot,item.key).run()
  }else{
   if(b.action!=='equip'&&b.action!=='buy')fail(400,'Choose an action.')
   if(item.limit==='plus'&&!plus)fail(403,'An active MAXI+ membership is required.')
   if(item.cost){
    if(b.action==='buy'){
     if(item.limit==='first'&&s.n!==1)fail(409,'This edition has closed.')
     await q('INSERT OR IGNORE INTO shift_ledger SELECT ?,?,?,?,? WHERE '+balance+'>=?',id,receipt,-item.cost,s.today,now,id,item.cost).run()
    }
    if(!await q('SELECT 1 FROM shift_ledger WHERE owner=? AND entry=?',id,receipt).first())fail(409,'More MAXI Bucks are needed.')
   }
   await q('INSERT OR REPLACE INTO sx_wear VALUES(?,?,?)',id,item.slot,item.key).run()
  }
 }
 const owned=(await read(q("SELECT entry FROM shift_ledger WHERE owner=? AND entry LIKE 'closet/%'",id))).map(x=>x.entry.slice(7))
 return ok({owned,balance:(await q('SELECT '+balance+' total',id).first()).total,worn:await worn(q,read,id,plus)})
}
export async function worn(q,read,id,plus){
 const items=await read(q('SELECT slot,item FROM sx_wear WHERE owner=?',id))
 return Object.fromEntries(items.filter(x=>cosmetics.some(c=>c.key===x.item&&(plus||c.limit!=='plus'))).map(x=>[x.slot,x.item]))
}
// Each task has one debit and at most one terminal credit. The terminal update and receipt share a D1 transaction.
const credit=(q,today,now,where,...args)=>q(`INSERT OR IGNORE INTO shift_ledger(owner,entry,amount,day,created)
 SELECT coalesce(winner,owner),CASE WHEN winner IS NULL THEN 'refund/' ELSE 'award/' END||id,reward+CASE WHEN winner IS NULL THEN 0 ELSE (SELECT coalesce(sum(amount),0) FROM sx_boost WHERE task=sx_task.id) END,?,?
 FROM sx_task WHERE ${where} AND state IN('awarded','refunded')`,today,now,...args)
const refunds=(q,today,now,where,...args)=>q(`INSERT OR IGNORE INTO shift_ledger(owner,entry,amount,day,created)
 SELECT b.person,'refund/back/'||b.task,b.amount,?,? FROM sx_task t JOIN sx_boost b ON b.task=t.id
 WHERE t.state='refunded' AND b.amount>0 AND ${where}`,today,now,...args)
export async function expireTasks(db,q,today,now){
 await db.batch([q("UPDATE sx_task SET state='refunded',closed=? WHERE state='open' AND due<=?",now,now-3*day),
 credit(q,today,now,'closed=?',now),refunds(q,today,now,'t.closed=?',now)])
}
export async function tasks(ctx){
 const {db,q,id,b,write,read,ok,fail,s,now,publicOnly,str,visible,access,num}=ctx
 if(!write){
  const tasks=await read(q(`SELECT t.*,e.display_name name,
   (SELECT sum(amount) FROM sx_boost WHERE task=t.id) bonus,
   EXISTS(SELECT 1 FROM sx_boost WHERE task=t.id AND person=? AND amount>0) backed,
   (SELECT count(*) FROM sx_entry WHERE task=t.id) submissions
   FROM sx_task t JOIN employees e ON e.id=t.owner WHERE (t.owner=? OR (${visible} AND ${access}))
   AND (t.state='open' OR t.owner=? OR t.winner=? OR EXISTS(SELECT 1 FROM sx_entry WHERE task=t.id AND author=?))
   ORDER BY t.state='open' DESC,t.owner=? DESC,t.created DESC LIMIT 80`,id,id,id,id,id,id,id,id))
  const entries=id?await read(q(`SELECT a.*,e.display_name name FROM sx_entry a JOIN sx_task t ON t.id=a.task JOIN employees e ON e.id=a.author
   WHERE (a.author=? OR (t.owner=? AND ${visible} AND ${access})) ORDER BY a.created DESC LIMIT 300`,id,id,id,id)):[]
  return ok({tasks,entries,balance:id?(await q('SELECT '+balance+' total',id).first()).total:0})
 }
 if(b.action==='create'){
  publicOnly()
  const task=crypto.randomUUID(),reward=num(b.reward),days=num(b.days)
  if(reward>500||reward<5||days>30)fail(400,'Choose 5–500 Bucks and 1–30 days.')
  const [r]=await db.batch([q('INSERT INTO shift_ledger SELECT ?,?,?,?,? WHERE '+balance+'>=?',id,'reserve/'+task,-reward,s.today,now,id,reward),
   q(`INSERT INTO sx_task(id,owner,title,brief,reward,due,created) SELECT ?,?,?,?,?,?,?
     WHERE EXISTS(SELECT 1 FROM shift_ledger WHERE owner=? AND entry=?)`,task,id,str(b.title,70),str(b.brief,700),reward,now+days*day,now,id,'reserve/'+task),
   ...(b.pool==='on'?[q('INSERT INTO sx_boost SELECT id,owner,0,? FROM sx_task WHERE id=?',task,task)]:[])])
  if(!r.meta.changes)fail(409,'You need enough MAXI Bucks to reserve the reward.')
  return ok({task})
 }
 const key=str(b.task,40)
 const task=await q(`SELECT t.* FROM sx_task t JOIN employees e ON e.id=t.owner WHERE t.id=? AND t.state='open' AND (t.owner=? OR (${visible} AND ${access}))`,key,id,id,id).first()
 if(!task)fail(404,'Open bounty unavailable.')
 if(b.action==='back'){
  publicOnly()
  if(b.confirm!==true||b.amount!==10||id===task.owner)fail(400,'Review your contribution.')
  const receipt=crypto.randomUUID()
  const [r]=await db.batch([
   q(`INSERT INTO sx_boost(task,person,amount,receipt)
    SELECT t.id,?,10,? FROM sx_task t JOIN employees e ON e.id=t.owner
    WHERE t.id=? AND t.state='open' AND t.due>? AND ${visible} AND ${access}
    AND EXISTS(SELECT 1 FROM sx_boost WHERE task=t.id AND amount=0)
    AND NOT EXISTS(SELECT 1 FROM sx_entry WHERE task=t.id AND author=?)
    AND t.reward+(SELECT sum(amount) FROM sx_boost WHERE task=t.id)<=490
    AND ${balance}>=10 ON CONFLICT(task,person) DO NOTHING`,id,receipt,key,now,id,id,id,id),
   q("INSERT INTO shift_ledger SELECT person,'back/'||task,-amount,?,? FROM sx_boost WHERE receipt=?",s.today,now,receipt)
  ])
  if(!r.meta.changes)fail(409,'Check your balance and refresh the challenge. Each supporter can contribute once before entries close.')
  return ok({backed:true})
 }
 if(b.action==='submit'){
  publicOnly()
  if(task.owner===id)fail(403,'You cannot enter your own bounty.')
  const r=await q(`INSERT OR REPLACE INTO sx_entry SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM sx_task WHERE id=? AND state='open' AND due>?) AND NOT EXISTS(SELECT 1 FROM sx_boost WHERE task=? AND person=?)`,key,id,str(b.body,900),now,key,now,key,id).run()
  if(!r.meta.changes)fail(409,'Submissions have closed.')
  return ok({})
 }
 if(task.owner!==id)fail(403,'Only the host can do that.')
 const decision=b.action==='cancel'?q(`UPDATE sx_task SET state='refunded',closed=? WHERE id=? AND state='open' AND NOT EXISTS(SELECT 1 FROM sx_entry WHERE task=?)`,now,key,key):
 b.action==='award'?q(`UPDATE sx_task SET winner=?,state='awarded',closed=? WHERE id=? AND state='open' AND due>? AND
  EXISTS(SELECT 1 FROM sx_entry a JOIN employees e ON e.id=a.author WHERE a.task=? AND a.author=? AND ${visible} AND ${access})`,num(b.peer),now,key,now-3*day,key,num(b.peer),id,id):null
 if(!decision)fail(400,'Unknown bounty action.')
 const [r]=await db.batch([decision,credit(q,s.today,now,'id=?',key),refunds(q,s.today,now,'t.id=?',key)])
 if(!r.meta.changes)fail(409,'That action is no longer available.')
 return ok({})
}
export async function sponsors(ctx){
 const {q,id,b,write,read,ok,fail,s,now,publicOnly,str,visible,access,num,mod}=ctx
 if(!write){
  const promos=await read(q(`SELECT p.*,e.display_name name FROM sx_promo p JOIN employees e ON e.id=p.owner
   WHERE p.season=? AND ((p.state='approved' AND ${visible} AND ${access}) OR p.owner=? OR ?=1) ORDER BY p.id DESC LIMIT 100`,s.n,id,id,id,+mod))
  const entries=await read(q(`SELECT c.*,e.display_name name FROM sx_compete c JOIN sx_promo p ON p.id=c.promo JOIN employees e ON e.id=c.person
   WHERE p.season=? AND p.state='approved' AND (p.owner=? OR c.person=? OR c.person=p.winner OR ?=1) AND ${visible} AND ${access}`,s.n,id,id,+mod,id,id))
  return ok({promos,entries,mod})
 }
 const act=b.action
 if(act==='propose'){
  publicOnly()
  if(!['Competition','Event','Creator'].includes(b.kind))fail(400,'Choose a category.')
  const destination=String(b.destination||'').trim().replace(/^https:\/\/maxifriends\.com/i,'')
  if(destination&&!/^\/(?:people\/[1-9]\d{0,11}\/?|live\/\?channel=[0-9a-f]{32}|boiler\/\?id=[1-9]\d{0,11}|calendar\/?|live\/)$/.test(destination))fail(400,'Use a MAXI Friends profile, Live channel, Boiler Room pitch or Calendar link.')
  await q('INSERT INTO sx_promo(owner,brand,title,kind,body,season,created,destination) VALUES(?,?,?,?,?,?,?,?)',id,str(b.brand,48),str(b.title,80),b.kind,str(b.body,700),s.n,now,destination).run()
 }else if(['approved','declined'].includes(act)){
  if(!mod)fail(403,'Moderator access required.')
  const r=await q("UPDATE sx_promo SET state=?,reviewer=? WHERE id=? AND season=? AND state<>?",act,id,num(b.promo),s.n,act).run()
  if(!r.meta.changes)fail(409,'Refresh the proposal list.')
 }else{
  const p=await q(`SELECT p.* FROM sx_promo p JOIN employees e ON e.id=p.owner WHERE p.id=? AND p.season=? AND p.kind='Competition' AND p.state='approved' AND p.winner IS NULL AND ${visible} AND ${access}`,num(b.promo),s.n,id,id).first()
  if(!p)fail(404,'Competition closed.')
  if(act==='enter'&&p.owner!==id){
   publicOnly()
   await q('INSERT OR REPLACE INTO sx_compete VALUES(?,?,?,?)',p.id,id,str(b.body,700),now).run()
  }else if(act==='choose'&&p.owner===id){
   const r=await q(`UPDATE sx_promo SET winner=? WHERE id=? AND winner IS NULL AND EXISTS(SELECT 1 FROM sx_compete c JOIN employees e ON e.id=c.person WHERE c.promo=? AND c.person=? AND ${visible} AND ${access})`,num(b.peer),p.id,p.id,num(b.peer),id,id).run()
   if(!r.meta.changes)fail(409,'Entry unavailable.')
  }else fail(403,'That action is unavailable.')
 }
 return ok({})
}
