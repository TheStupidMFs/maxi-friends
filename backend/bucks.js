import {shop} from './buck-shop.js'
import {placement,placements} from './buck-placement.js'
import {socialTable} from './floor-policy.js'

// In-app promotional points only. No cash, token or external payment routes.
const ready=new WeakSet()
const price=75,duration=86400000
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
// A message is a gift only when linked to its original transfer. Never parse
// receipt text from a sender, and never expose internal ledger keys to chat.
const chatTables=[
 socialTable,
 `CREATE TABLE IF NOT EXISTS mf_buck_transfers(
    receipt TEXT PRIMARY KEY,sender INTEGER NOT NULL,recipient INTEGER NOT NULL,day TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount>0),created INTEGER NOT NULL,
    request_id TEXT NOT NULL,UNIQUE(sender,request_id),CHECK(sender<>recipient))`,
 'CREATE TABLE IF NOT EXISTS mf_buck_messages(receipt TEXT PRIMARY KEY,message_id INTEGER NOT NULL UNIQUE)'
]
const chatReady=new WeakSet()
export async function ensureChatGifts(db){
 if(chatReady.has(db))return
 await db.batch(chatTables.map(s=>db.prepare(s)))
 chatReady.add(db)
}
async function install(db){
 if(ready.has(db))return
 await db.batch([
  ...chatTables,
  'CREATE TABLE IF NOT EXISTS mf_timeouts(target INTEGER PRIMARY KEY,until INTEGER)',
  // The old pair/day constraint belongs only to historical gifts. Keep
  // that table read-only so earlier receipts and ledger keys stay intact.
  `CREATE TABLE IF NOT EXISTS mf_buck_gifts(
    receipt TEXT PRIMARY KEY,sender INTEGER NOT NULL,recipient INTEGER NOT NULL,day TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount>0),created INTEGER NOT NULL,
    UNIQUE(sender,recipient,day),CHECK(sender<>recipient))`,
  'CREATE INDEX IF NOT EXISTS mf_buck_gifts_in ON mf_buck_gifts(recipient,created DESC)',
  'CREATE INDEX IF NOT EXISTS mf_buck_gifts_out ON mf_buck_gifts(sender,created DESC)',
  'CREATE INDEX IF NOT EXISTS mf_buck_transfers_in ON mf_buck_transfers(recipient,created DESC)',
  'CREATE INDEX IF NOT EXISTS mf_buck_transfers_out ON mf_buck_transfers(sender,created DESC)',
  `CREATE TABLE IF NOT EXISTS mf_buck_spots(
    owner INTEGER PRIMARY KEY,receipt TEXT UNIQUE,expires INTEGER NOT NULL,hidden INTEGER DEFAULT 0)`,
  'CREATE TABLE IF NOT EXISTS mf_buck_dest(owner INTEGER PRIMARY KEY,receipt TEXT,target TEXT)',
  'CREATE INDEX IF NOT EXISTS mf_buck_places ON mf_buck_spots(hidden,expires)'
 ].map(s=>db.prepare(s)))
 ready.add(db)
 chatReady.add(db)
}
const publicAccount=alias=>`${alias}.status='ACTIVE' AND ${alias}.is_public=1 AND length(${alias}.app_username) BETWEEN 3 AND 20
 AND NOT EXISTS(SELECT 1 FROM mf_timeouts t WHERE t.target=${alias}.id AND t.until>?)`
const unblocked=`NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND
 ((w.player=? AND w.peer=e.id) OR (w.player=e.id AND w.peer=?)))`
const funds='SELECT COALESCE(SUM(amount),0) balance FROM shift_ledger WHERE owner=?'
export async function bucks({db,q,id,day,get,body,params,h,env,session,now=Date.now()}){
 if(!Number.isSafeInteger(id)||id<1)fail(401,'Sign in to use MAXI Bucks.')
 await install(db)
 const op=get?params.get('view')||'home':body.action
 if(get&&op==='spotlight'){
  const creator=await q(`SELECT e.id,e.app_username handle,e.display_name name,s.expires,d.target
   FROM mf_buck_spots s JOIN employees e ON e.id=s.owner LEFT JOIN mf_buck_dest d ON d.owner=s.owner AND d.receipt=s.receipt
   WHERE s.hidden=0 AND s.expires>? AND s.owner<>? AND ${publicAccount('e')} AND ${unblocked}
   ORDER BY random() LIMIT 1`,now,id,now,id,id).first()
  if(!creator)return {creator:null}
  const destination=await placement(q,creator.id,creator.target)
  const {target,...profile}=creator
  return {creator:destination?profile:null,...(target&&target!=='profile'&&destination?{destination}:{})}
 }
 const account=()=>q(`SELECT e.app_username handle,(${publicAccount('e')}) canShare FROM employees e WHERE e.id=? AND e.status='ACTIVE'`,now,id).first()
 if(op==='shop')return shop({db,q,id,day,get,body,params,h,env,session,now},account)
 if(get&&op==='targets')return {options:await placements(q,id)}
 if(get&&op==='tip'){
  const person=await q(`SELECT e.app_username handle FROM employees e WHERE e.id=? AND e.id<>? AND ${publicAccount('e')} AND ${unblocked}`,Number(params.get('person'))||0,id,now,id,id).first()
  if(!person)fail(404,'This profile is not available for tips.')
  return person
 }
 if(get&&(op==='home'||op==='balance')){
  const me=await account()
  if(!me)fail(403,'Account unavailable.')
  const {balance}=await q(funds,id).first()
  if(op==='balance')return {day,canShare:!!me.canShare,balance}
  const spot=await q('SELECT s.expires,s.hidden,d.target FROM mf_buck_spots s LEFT JOIN mf_buck_dest d ON d.owner=s.owner AND d.receipt=s.receipt WHERE s.owner=? AND s.expires>?',id,now).first()
  // A blocked or private user disappears from the receipt without hiding the amount.
  const history=(await q(`SELECT g.direction,g.amount,g.created,e.app_username handle FROM (
    SELECT 'out' direction,recipient peer,amount,created FROM mf_buck_gifts WHERE sender=?
    UNION ALL SELECT 'in',sender,amount,created FROM mf_buck_gifts WHERE recipient=?
    UNION ALL SELECT 'out',recipient,amount,created FROM mf_buck_transfers WHERE sender=?
    UNION ALL SELECT 'in',sender,amount,created FROM mf_buck_transfers WHERE recipient=?
    ORDER BY created DESC LIMIT 15) g
    LEFT JOIN employees e ON e.id=g.peer AND ${publicAccount('e')} AND ${unblocked}
    ORDER BY g.created DESC`,id,id,id,id,now,id,id).all()).results
  return {day,handle:me.handle,canShare:!!me.canShare,balance,available:balance,history,spot:spot||null,price}
 }
 if(get)fail(404,'Unknown rewards page.')
 if(op==='hide'){
  await q('UPDATE mf_buck_spots SET hidden=1 WHERE owner=? AND expires=?',id,Number(body.expires)||0).run()
  return {hidden:true}
 }
 const me=await account()
 if(!me?.canShare)fail(403,'An active public profile with a username is required.')
 const chat=op==='chatGift'
 if(op==='lookup'||op==='give'||chat){
  const handle=String(body.handle||'').trim().replace(/^@/,'').toLowerCase()
  if(!/^[a-z0-9_]{3,20}$/.test(handle))fail(400,'Enter an exact username.')
  const person=await q(`SELECT e.id,e.app_username handle,e.display_name name FROM employees e
   WHERE lower(e.app_username)=? AND e.id<>? AND ${publicAccount('e')} AND ${unblocked}`,handle,id,now,id,id).first()
  if(!person)fail(404,'This member is unavailable for gifts.')
  if(op==='lookup')return {person,requestId:crypto.randomUUID()}
  if(body.recipient!==person.id||body.confirm!==true)fail(409,'Review the recipient again.')
  const {amount,requestId,conversationId,note=''}=body
  if(!Number.isSafeInteger(amount)||amount<1)fail(400,'Enter a positive whole number of MAXI Bucks.')
  if(typeof requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId))
    fail(409,'Refresh the page and review this gift again.')
  if(chat){
   if(!Number.isSafeInteger(conversationId)||conversationId<1)fail(400,'Choose a conversation.')
   if(typeof note!=='string'||note.length>600||note.includes('\0'))fail(400,'Use a note of up to 600 characters.')
   await h?.ensureJobsTables?.(db)
  }
  // Bind both conversation members to the actual sender and verified recipient
  // inside the debit statement. A username or conversation ID alone is insufficient.
  const threadGuard=chat?`AND EXISTS(SELECT 1 FROM maxi_conversations c WHERE c.id=? AND
    ((c.member_one=s.id AND c.member_two=e.id) OR (c.member_one=e.id AND c.member_two=s.id)))`:''
  // Each new review gets its own key. Only the batch which actually inserted
  // the row can reference this fresh internal receipt for the two ledger legs.
  const receipt=crypto.randomUUID()
  const writes=[
   q(`INSERT INTO mf_buck_transfers(receipt,sender,recipient,day,amount,created,request_id)
    SELECT ?,s.id,e.id,?,?,?,? FROM employees s,employees e
    WHERE s.id=? AND ${publicAccount('s')} AND e.id=? AND lower(e.app_username)=?
    AND ${publicAccount('e')} AND ${unblocked} AND (${funds})>=? ${threadGuard}
    ON CONFLICT(sender,request_id) DO NOTHING`,
    receipt,day,amount,now,requestId,id,now,person.id,handle,now,id,id,id,amount,...(chat?[conversationId]:[])),
   q(`INSERT INTO shift_ledger(owner,entry,amount,day,created)
    SELECT sender,'gift/out/'||receipt,-amount,day,created FROM mf_buck_transfers WHERE receipt=?
    UNION ALL SELECT recipient,'gift/in/'||receipt,amount,day,created FROM mf_buck_transfers WHERE receipt=?`,receipt,receipt)
  ]
  if(chat)writes.push(
   q(`INSERT INTO maxi_messages(conversation_id,sender_employee_id,body,created_at)
      SELECT ?,sender,?,CURRENT_TIMESTAMP FROM mf_buck_transfers WHERE receipt=?`,conversationId,note.trim(),receipt),
   // AUTOINCREMENT and the single D1 batch guarantee the newest message in
   // this thread is ours. No other writer can interleave between statements.
   q(`INSERT INTO mf_buck_messages(receipt,message_id)
      SELECT receipt,(SELECT MAX(id) FROM maxi_messages WHERE conversation_id=?)
      FROM mf_buck_transfers WHERE receipt=?`,conversationId,receipt),
   q(`UPDATE maxi_conversations SET updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND EXISTS(SELECT 1 FROM mf_buck_messages WHERE receipt=?)`,conversationId,receipt)
  )
  const [result]=await db.batch(writes)
  if(!result.meta.changes){
   // A lost response can be retried with the same key. Reusing it for a new
   // amount, recipient, thread, note or an ordinary gift never counts as success.
   if(chat&&await q(`SELECT 1 FROM mf_buck_transfers t
      JOIN mf_buck_messages g ON g.receipt=t.receipt JOIN maxi_messages m ON m.id=g.message_id
      WHERE t.sender=? AND t.request_id=? AND t.recipient=? AND t.amount=?
      AND m.conversation_id=? AND m.sender_employee_id=t.sender AND m.body=?`,
      id,requestId,person.id,amount,conversationId,note.trim()).first())return {sent:amount}
   fail(409,'No new transfer. Check your current balance and recent gifts.')
  }
  if(chat&&h?.notifyEmployees){
   // Delivery of a push is best effort. Keep private notes and amounts off the lock screen.
   const notify=h.notifyEmployees(env,[person.id],'message','@'+me.handle+' sent MAXI Bucks',
    'Open Messages to view your gift.','message',conversationId).catch(()=>{})
   if(h.ctx?.waitUntil)h.ctx.waitUntil(notify)
   else await notify
  }
  return {sent:amount}
 }
 if(op==='promote'){
  const dest=await placement(q,id,body.target??'profile')
  if(!dest||dest.key!==(body.target??'profile')||(dest.key!=='profile'&&body.label!==dest.label))fail(409,'This placement changed. Review your selection again.')
  if(body.confirm!==true||body.cost!==price||body.day!==day||body.handle!==me.handle)fail(409,'Review your profile and the current price again.')
  const receipt=crypto.randomUUID()
  const [result]=await db.batch([
   q(`INSERT INTO mf_buck_spots(owner,receipt,expires,hidden)
    SELECT e.id,?,?,0 FROM employees e WHERE e.id=? AND e.app_username=? AND ${publicAccount('e')}
    AND (SELECT COALESCE(SUM(amount),0) FROM shift_ledger WHERE owner=?)>=?
    ON CONFLICT(owner) DO UPDATE SET receipt=excluded.receipt,expires=excluded.expires,hidden=0
    WHERE mf_buck_spots.expires<=?`,receipt,now+duration,id,body.handle,now,id,price,now),
   q('INSERT OR REPLACE INTO mf_buck_dest SELECT owner,receipt,? FROM mf_buck_spots WHERE owner=? AND receipt=?',dest.key,id,receipt),
   q(`INSERT INTO shift_ledger(owner,entry,amount,day,created)
    SELECT owner,'spotlight/'||receipt,?,?,? FROM mf_buck_spots WHERE owner=? AND receipt=?`,-price,day,now,id,receipt)
  ])
  if(!result.meta.changes)fail(409,'Check your balance or existing promotion before trying again.')
  return {expires:now+duration}
 }
 fail(400,'Unknown rewards action.')
}
