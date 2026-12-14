import {providers,identity,onboard,checkout,webhook} from './shop-provider.js'

const schema=[
 'CREATE TABLE IF NOT EXISTS shop_sessions(token TEXT PRIMARY KEY,owner TEXT,expires INTEGER)',
 'CREATE TABLE IF NOT EXISTS shop_sellers(owner TEXT,mode TEXT,account TEXT UNIQUE,ready INTEGER DEFAULT 0,PRIMARY KEY(owner,mode))',
 `CREATE TABLE IF NOT EXISTS shop_listings(id TEXT PRIMARY KEY,owner TEXT,creator TEXT,title TEXT,summary TEXT,kind TEXT,cents INTEGER,content TEXT,duration INTEGER,mode TEXT,status TEXT,created INTEGER)`,
 `CREATE TABLE IF NOT EXISTS shop_orders(id TEXT PRIMARY KEY,listing TEXT,seller TEXT,buyer TEXT,kind TEXT,title TEXT,cents INTEGER,mode TEXT,account TEXT,
 status TEXT,slot INTEGER,note TEXT,reply TEXT DEFAULT '',delivery TEXT DEFAULT '',session TEXT DEFAULT '',payment TEXT DEFAULT '',buyer_done INTEGER DEFAULT 0,seller_done INTEGER DEFAULT 0,created INTEGER)`,
 "CREATE UNIQUE INDEX IF NOT EXISTS shop_payment ON shop_orders(account,payment) WHERE payment<>''",
 "CREATE UNIQUE INDEX IF NOT EXISTS shop_open ON shop_orders(listing,buyer) WHERE status NOT IN ('cancelled','expired') AND (kind='product' OR status!='complete')",
 'CREATE TABLE IF NOT EXISTS shop_holds(account TEXT,payment TEXT,PRIMARY KEY(account,payment))',
 'CREATE TABLE IF NOT EXISTS shop_reviews(order_id TEXT,listing TEXT,author TEXT,score INTEGER,PRIMARY KEY(order_id,author))',
 'CREATE INDEX IF NOT EXISTS shop_public ON shop_listings(status,created)',
 'CREATE INDEX IF NOT EXISTS shop_buyer ON shop_orders(buyer,created)',
 'CREATE INDEX IF NOT EXISTS shop_seller ON shop_orders(seller,created)'
]
const ready=new WeakSet()
function check(ok,msg='This action is unavailable.',status=409){
 if(!ok) throw Object.assign(Error(msg),{status})
}
function text(value,max,min=0){
 const v=String(value??'').trim()
 check(v.length>=min && v.length<=max,'Check the length of your entry.',400)
 return v
}
export async function shop(req,url,env,cors,h){
 const db=env.DB, path=url.pathname.slice(6),post=req.method==='POST',cfg=providers(env)
 const respond=data=>h.json({success:true,...data},200,cors)
 check(post||req.method==='GET','Invalid method.',405)
 if(!ready.has(db)){await db.batch(schema.map(s=>db.prepare(s)));ready.add(db)}
 if(path==='stripe' && post){await webhook(env,db,req);return respond({})}
 const now=Date.now(),id=()=>crypto.randomUUID()
 const q=(s,...v)=>v.length?db.prepare(s).bind(...v):db.prepare(s)
 const all=async(...args)=>(await q(...args).all()).results
 if(post)await h.securityRateLimit(req,env,'shop-'+(path==='publish'?'publish':'actions'),path==='publish'?12:120,3600)
 const b=post?await h.readJson(req,80000):{}
 if(path==='login'&&post){
  check(env.SHOP_SANDBOX===true,'Use your Maxi Friends profile.',410)
  const owner='u'+await h.sha256(await identity(env,b))
  const token=id()+id()
  await db.batch([q('DELETE FROM shop_sessions WHERE expires<=?',now),q('INSERT INTO shop_sessions VALUES(?,?,?)',await h.sha256(token),owner,now+86400000)])
  return respond({token})
 }
 const auth=req.headers.get('Authorization')||''
 let me='',manager=false
 if(auth.startsWith('Shop ')){
   const hash=await h.sha256(auth.slice(5))
   const row=await q('SELECT owner FROM shop_sessions WHERE token=? AND expires>?',hash,now).first()
   check(row,'Please sign in again.',401)
   if(post&&path==='logout'){await q('DELETE FROM shop_sessions WHERE token=?',hash).run();return respond({})}
   me=row.owner
 } else if(auth){
   const s=await h.requireSession(req,env)
   me='w'+s.employee_id
   manager=s.wallet_address===h.manager
 }
 const network=env.SHOP_SANDBOX!==true
 if(network&&['onboard','pay','activate'].includes(path))check(false,'Hosted payments are closed. Connect in Inbox.',410)
 const mode=cfg.cards||'off'
 const seller=me&&await q('SELECT account,ready FROM shop_sellers WHERE owner=? AND mode=?',me,mode).first()
 if(!post && path==='browse'){
   const offer=url.searchParams.get('item')||''
   const items=await all(`SELECT id,creator,title,summary,kind,cents,duration,status,owner=? mine,
     CASE WHEN owner LIKE 'w%' THEN substr(owner,2) END profile,
     (SELECT round(avg(score),1) FROM shop_reviews r WHERE r.listing=l.id AND r.author!=l.owner) rating
     FROM shop_listings l WHERE (status='public' AND (cents=0 OR mode=? OR mode='direct') AND
      (owner NOT LIKE 'w%' OR EXISTS(SELECT 1 FROM employees WHERE id=CAST(substr(l.owner,2) AS INTEGER) AND status='ACTIVE')))
      OR (owner=? AND status IN ('public','draft')) ORDER BY id=? DESC,created DESC LIMIT 150`,me,mode,me,offer)
   const orders=me?await all(`SELECT o.id,o.listing,o.kind,o.title,o.cents,o.status,o.slot,o.note,o.reply,o.delivery,o.buyer_done,o.seller_done,
      o.seller=? selling,(SELECT score FROM shop_reviews WHERE order_id=o.id AND author=?) score
      FROM shop_orders o WHERE (buyer=? OR seller=?) AND (cents=0 OR mode=?) ORDER BY created DESC LIMIT 150`,me,me,me,me,mode):[]
   if(network)return respond({items,orders,network:true,signed:!!me,manager,ready:false,cards:null,login:null})
   return respond({items,orders,signed:!!me,manager,ready:!!seller?.ready,...cfg})
 }
 check(me,'Sign in to continue.',401)
 check(post,'Unknown action.',404)
 if(path==='onboard')return respond(await onboard(env,db,me,mode,seller?.account))
 if(path==='publish'){
   const kind=b.kind
   if(network){
    check(/^w[1-9][0-9]*$/.test(me),'Use a Maxi Friends profile to share offers.')
    check(!Number(b.price)||(!['product','swap'].includes(kind)&&b.direct===true),'Guides and swaps are free. Discuss other rates directly.')
   }
   check(['service','product','session','swap'].includes(kind),'Select a format.')
   const cents=Number(b.price)*100,duration=kind==='session'?Number(b.duration):0
   check(Number.isInteger(Number(b.price)) && cents>=0 && cents<=50000 && (kind!=='swap'||!cents),'Choose a whole dollar amount up to $500.')
   check(kind!=='session'||[15,30,60].includes(duration),'Choose a session length.')
   const content=kind==='product'?text(b.content,60000,10):''
   const title=text(b.title,76,4),summary=text(b.summary,400,10)
   const creator=me.startsWith('w')?(await q("SELECT display_name FROM employees WHERE id=?",Number(me.slice(1))).first()).display_name:'Member '+me.slice(1,9)
   const status=!network&&cents&&!seller?.ready?'draft':'public'
   const listing=id()
   await q('INSERT INTO shop_listings VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',listing,me,creator,title,summary,kind,cents,content,duration,network?'direct':mode,status,now).run()
   return respond({listing,status})
 }
 const key=text(b.id,50,1)
 const l=await q('SELECT * FROM shop_listings WHERE id=?',key).first()
 if(path==='archive'||path==='activate'){
   check(l&&(l.owner===me||manager),undefined,403)
   if(path==='activate')check(l.owner===me&&l.status==='draft'&&seller?.ready)
   await q('UPDATE shop_listings SET status=?,mode=? WHERE id=?',path==='archive'?'archived':'public',mode,key).run()
   return respond({})
 }
 if(path==='connect'&&network){
   check(l&&l.status==='public'&&l.owner!==me&&l.kind!=='product'&&(!l.cents||l.mode==='direct'),'Offer unavailable.')
   check(/^w[1-9][0-9]*$/.test(me)&&/^w[1-9][0-9]*$/.test(l.owner),'A Maxi Friends profile is required.')
   const other=Number(l.owner.slice(1))
   check(await q("SELECT id FROM employees WHERE id=? AND status='ACTIVE'",other).first(),'Creator unavailable.')
   await h.securityRateLimit(req,env,'offer-contact',20,3600)
   await h.ensureJobsTables(db)
   await q('INSERT OR IGNORE INTO maxi_offer_topics(listing,title) VALUES(?,?)',key,l.title).run()
   const topic=await q('SELECT id FROM maxi_offer_topics WHERE listing=?',key).first()
   const thread=await h.ensureConversation(db,Number(me.slice(1)),other,'offer',topic.id)
   return respond({conversationId:Number(thread.id)})
 }
 if(path==='order'){
   if(network)check(l?.kind==='product'&&!l.cents,'Message the creator in Inbox.',410)
   check(l&&l.status==='public'&&l.owner!==me)
   const account=l.cents&&(await q('SELECT account FROM shop_sellers WHERE owner=? AND mode=? AND ready=1',l.owner,mode).first())?.account
   check(!l.cents||(l.mode===mode&&account))
   const slot=l.kind==='session'?Number(b.slot):0
   if(l.kind==='session')check(Number.isSafeInteger(slot)&&slot>now&&slot<now+90*86400000,'Choose a future time within 90 days.')
   const product=l.kind==='product'
   const note=product?'':text(b.note,600,5)
   const order=id(),status=product?(l.cents?'checkout':'complete'):'requested'
   const added=await q(`INSERT OR IGNORE INTO shop_orders(id,listing,seller,buyer,kind,title,cents,mode,account,status,slot,note,created)
     SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM shop_listings WHERE id=? AND status='public')`,
     order,key,l.owner,me,l.kind,l.title,l.cents,l.mode,account||'',status,slot,note,now,key).run()
   check(added.meta.changes,'You already have this in My orders.')
   return respond({order,status})
 }
 const o=await q('SELECT * FROM shop_orders WHERE id=? AND (seller=? OR buyer=?)',key,me,me).first()
 check(o&&(!o.cents||o.mode===mode),'Order unavailable.',404)
 const selling=o.seller===me
 if(path==='read'){
   check(!selling&&o.kind==='product'&&o.status==='complete')
   return respond({content:(await q('SELECT content FROM shop_listings WHERE id=?',o.listing).first()).content})
 }
 if(path==='pay'){
   check(!selling&&o.status==='checkout'&&o.cents>0)
   return respond(await checkout(env,db,o))
 }
 if(path==='rate'){
   check(o.status==='complete'&&Number.isInteger(b.score)&&b.score>=1&&b.score<=5)
   await q('INSERT OR IGNORE INTO shop_reviews VALUES(?,?,?,?)',key,o.listing,me,b.score).run()
   return respond({})
 }
 let action
 if(path==='cancel'&&o.status==='requested')action=q("UPDATE shop_orders SET status='cancelled' WHERE id=? AND status='requested'",key)
 if(network&&path==='accept'&&o.cents)check(false,'New checkout is closed.',410)
 if(path==='accept'&&selling&&o.status==='requested'){
   check(!o.slot||o.slot>now,'That session time has passed.')
   action=q(`UPDATE shop_orders SET status=?,reply=? WHERE id=? AND status='requested' AND (?=0 OR NOT EXISTS(
    SELECT 1 FROM shop_orders a JOIN shop_listings al ON al.id=a.listing JOIN shop_listings bl ON bl.id=?
    WHERE a.seller=? AND a.status IN ('checkout','active','complete') AND a.slot>0 AND a.slot<?+60000*bl.duration AND ?<a.slot+60000*al.duration))`,
    o.cents?'checkout':'active',text(b.reply,600,5),key,o.slot,o.listing,me,o.slot,o.slot)
 }
 if(path==='finish'&&o.status==='active'){
   check(!selling||o.kind==='swap'||!o.seller_done)
   if(selling)action=q(`UPDATE shop_orders SET seller_done=1,delivery=?,status=CASE WHEN buyer_done=1 THEN 'complete' ELSE 'active' END
    WHERE id=? AND seller_done=0 AND status='active'`,text(b.delivery,3000,3),key)
   else action=q(`UPDATE shop_orders SET buyer_done=1,status=CASE WHEN seller_done=1 THEN 'complete' ELSE 'active' END
    WHERE id=? AND buyer_done=0 AND status='active' AND (seller_done=1 OR kind='swap')`,key)
 }
 check(action,'This action is unavailable.')
 check((await action.run()).meta.changes,'Order changed or time already taken. Refresh your orders.')
 return respond({})
}
