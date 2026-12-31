// Plain text only. Listing previews are public to members. The full text stays
// behind an owner or purchase check, including after a seller closes a listing.
import {memberAccess} from './member-access.js'
import {visible} from './floor-policy.js'
const initialized=new WeakSet()
const packs=[
 ['clips','Stream clip kit',15,'A timestamp log, three clip openings, a 30-second edit plan and a pre-post checklist.',
`Timestamp log
Copy this line into your show notes. Mark the clock when chat reacts, a prediction fails or someone explains a tricky move.
Time ___  What just happened ___  Why it mattered ___  Best quote ___
Example · 18:42 / guest muted the music / we could finally hear the footsteps / “That was the entire trick.”

Three openings
Surprise · “Listen to what changes when I turn off [sound].”
Question · “Chat asked how I [result]. Watch [detail] in the corner.”
Mistake · “I lost [round or opportunity] here. Can you spot why?”

30-second edit
0–3s · Play the strongest line over the moment it describes.
3–8s · Rewind to the choice. Add one sentence explaining the stakes.
8–22s · Show the move and its result. Cut dead air but keep the order intact.
22–27s · Replay the key detail with a tight crop or caption.
27–30s · Ask “What would you try next?” and credit your guest.

Before posting
Watch once muted. Check names, numbers, captions and the vertical crop. Listen once on a phone speaker. Remove private chats and notifications. Confirm permission for guest footage and music.

Compare two cuts
Keep the moment and length the same. Change the opening. After the same time online, compare average watch time and replies per 100 views. Save the better opening in your notes for the next stream.`],
 ['sponsor','Sponsor pitch kit',50,'A sponsor fit check, pitch email, follow-up and campaign recap you can adapt.',
`Sponsor fit check
Write one question your audience asks, one product feature you can demonstrate and one result viewers can judge for themselves.
Example · “How do I stop my mic picking up the keyboard?” Record the same sentence with a noise filter off and on. Let listeners compare the two takes.

Pitch email
Subject · A [show] segment for [brand] about [audience question]

Hi [name],
My audience of [specific group] keeps asking [question]. I’d like to show how [product] handles it by [short demo]. My last [number] comparable episodes reached a median of [views] views within [time window] on [platform].

For [fee], I can produce [length] of sponsored coverage on [show] and [number] captioned clips for [channels] by [date]. I’ll label the sponsorship and share [chosen metrics] after [time window]. Would this fit your [campaign] plans? I can send a one-page outline by [day].

[Your name and show]

Before agreeing
Use numbers you can document. If you’re just starting, replace the view count with a sample segment. Agree on the fee, payment date, review deadline, revision count, exclusivity and how long the brand may reuse your footage. Quote paid ad use separately.

Follow-up after five business days
“Hi [name], I sketched a second angle for [campaign] based on [audience question]. Would you prefer [demo A] or [demo B]? If timing is off, I’m happy to close this out.”

Campaign recap
Dates ___  Deliverables ___  Views ___  Average watch time ___
Tracked clicks ___  Most common audience question ___
“Viewers stayed longest during [moment]. Next time I’d test [one change] and compare [metric] over the same window.”`],
 ['launch','Launch week playbook',35,'A seven-day campaign with post prompts, a launch script and a scorecard.',
`Day 1 · Who is this for?
Write “I built [thing] because [people] kept running into [problem].” Ask for one real example from your audience.

Day 2 · Proof
Record a 15-second before and after. Open with the obstacle. End on the result. Caption it with one concrete number.

Day 3 · Invite
“I'm showing how I made [result] on [day and time]. Bring your hardest question about [topic].” Put the event on your calendar.

Day 4 · Behind the scenes
Show the first attempt next to today's version. Share one decision you changed and credit your collaborator.

Day 5 · Live demo
0–2 min · Restate the promise and show the finished result.
2–8 min · Walk through the three decisions that mattered most.
8–12 min · Try it with a viewer's example.
12–15 min · Answer questions and give one next step.

Day 6 · Highlights
Cut one useful answer and one moment of surprise. Add the question as on-screen text. Reply to the person who asked.

Day 7 · Review
Invites ___  Attendees ___  Repeat viewers ___  Inquiries ___
Which promise earned replies? What would you change? Schedule the next test.`],
 ['guest','Guest booking kit',25,'Outreach, a recording checklist, five interview prompts and a follow-up note.',
`Invite
“Hey [name], your piece on [specific detail] stuck with me. Would you join [show] for 25 minutes on [topic]? My listeners are [audience] and I think they'd learn [specific outcome] from your experience. I can do [two times with zone].”

Prep
Agree on the topic, pronunciation, off-limit subjects and where the recording and clips will appear. Confirm permission to record. Check both microphones, headphones and the backup plan.

Run of show
00:00 · One-sentence intro and favorite moment from their work.
02:00 · What was going wrong when you first tried this?
06:00 · Which decision turned it around?
11:00 · Can you show us exactly how you do it?
16:00 · What advice sounds good but fails in practice?
21:00 · What should a beginner try this weekend?
24:00 · Credits, thanks and the guest's next project.

Follow-up
“Thanks for sharing [moment]. Here's the draft clip and proposed credit [credit]. Is there anything you'd like adjusted before [day]? I'll send the published episode when it goes up.”`]
]
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const clean=(s,min,max)=>{
 const v=typeof s==='string'?s.replaceAll('\r\n','\n').trim():''
 if(v.length<min||v.length>max||/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]|https?:|www\./i.test(v))
  fail(400,'Check text length and remove links or control characters.')
 return v
}
async function setup(db,q){
 if(initialized.has(db))return
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS mb_goods(id TEXT PRIMARY KEY,seller INTEGER,kind TEXT,title TEXT,description TEXT,price INTEGER,content TEXT,created INTEGER,active INTEGER DEFAULT 1)'),
  db.prepare('CREATE INDEX IF NOT EXISTS mb_goods_owner ON mb_goods(seller,active,created)'),
  db.prepare('CREATE INDEX IF NOT EXISTS mb_goods_recent ON mb_goods(active,created)'),
  db.prepare("CREATE TABLE IF NOT EXISTS mb_custom(item TEXT,buyer INTEGER,brief TEXT,delivery TEXT,preview TEXT,state TEXT DEFAULT 'requested',created INTEGER,PRIMARY KEY(item,buyer))"),
  db.prepare('CREATE INDEX IF NOT EXISTS mb_custom_by_buyer ON mb_custom(buyer,created)'),
  db.prepare('CREATE TABLE IF NOT EXISTS mb_sales(receipt TEXT PRIMARY KEY,item TEXT,seller INTEGER,buyer INTEGER,price INTEGER,created INTEGER,day TEXT,UNIQUE(item,buyer))'),
  db.prepare('CREATE INDEX IF NOT EXISTS mb_bought ON mb_sales(buyer,created)'),
  db.prepare('CREATE INDEX IF NOT EXISTS mb_sold ON mb_sales(seller,created)'),
  ...packs.map(([key,title,price,desc,text])=>q("INSERT OR IGNORE INTO mb_goods VALUES(?,0,'pack',?,?,?,?,0,1)",key,title,desc,price,text))
 ])
 initialized.add(db)
}
const key='g.id,g.seller,g.kind,g.title,g.description,g.price'
const open=`e.status='ACTIVE' AND e.is_public=1 AND length(e.app_username) BETWEEN 3 AND 20 AND NOT EXISTS(SELECT 1 FROM mf_timeouts WHERE target=e.id AND until>?) AND ${visible('e.id','?')}`
const funds='(SELECT coalesce(sum(amount),0) FROM shift_ledger WHERE owner=?)'
export async function shop({db,q,id,day,body:b,get,params,now,session,env,h},account){
 await setup(db,q)
 const rows=async(sql,...args)=>(await q(sql,...args).all()).results
 const who=[now,id,id]
 const me=await account()
 if(!me)fail(403,'Sign in to continue.')
 if(get){
  const tab=params.get('tab')||'discover',item=params.get('item')
  if(item){
   const result=await q(`SELECT g.title,CASE WHEN g.kind='service' THEN r.delivery ELSE g.content END content
    FROM mb_goods g JOIN mb_sales s ON s.item=g.id AND s.buyer=? LEFT JOIN mb_custom r ON r.item=g.id AND r.buyer=s.buyer
    WHERE g.id=?`,id,item).first()
   if(!result)fail(404,'Purchase unavailable.')
   return result
  }
  const offset=Math.min(100000,Math.max(0,parseInt(params.get('offset'),10)||0)),limit=[13,offset]
  let list
  if(tab==='library'){
   list=await rows(`SELECT ${key},s.created,1 owned FROM mb_sales s JOIN mb_goods g ON s.item=g.id
    WHERE s.buyer=? ORDER BY s.created DESC,s.receipt LIMIT ? OFFSET ?`,id,...limit)
  }else if(tab==='selling'){
   list=await rows(`SELECT ${key},g.active,(SELECT count(*) FROM mb_sales WHERE item=g.id) sold FROM mb_goods g
    WHERE g.seller=? ORDER BY g.created DESC,g.id LIMIT ? OFFSET ?`,id,...limit)
  }else if(tab==='requests'){
   list=await rows(`SELECT ${key},r.buyer,r.brief,r.preview,r.state,e.app_username handle,r.created,
    EXISTS(SELECT 1 FROM mb_sales WHERE item=g.id AND buyer=r.buyer) owned FROM mb_custom r JOIN mb_goods g ON r.item=g.id
    JOIN employees e ON e.id=CASE WHEN r.buyer=? THEN g.seller ELSE r.buyer END
    WHERE (r.buyer=? OR g.seller=?) AND ${open} AND r.state!='closed'
    ORDER BY owned,r.created DESC,g.id,r.buyer LIMIT ? OFFSET ?`,id,id,id,...who,...limit)
  }else{
   const seller=Number(params.get('seller'))||0
   list=await rows(`SELECT ${key},e.app_username handle,r.state,
    EXISTS(SELECT 1 FROM mb_sales WHERE item=g.id AND buyer=?) owned FROM mb_goods g
    LEFT JOIN employees e ON e.id=g.seller LEFT JOIN mb_custom r ON r.item=g.id AND r.buyer=?
    WHERE g.active=1 AND (?=0 OR g.seller=?) AND (g.seller=0 OR (${open}))
    ORDER BY g.created DESC,g.id LIMIT ? OFFSET ?`,id,id,seller,seller,...who,...limit)
  }
  return {list:list.slice(0,12),more:list.length>12,viewer:id,balance:(await q('SELECT '+funds+' amount',id).first()).amount,day,canShare:!!me.canShare}
 }
 if(b.confirm!==true)fail(400,'Review this action first.')
 const action=b.op
 if(typeof b.item!=='string'||!b.item||b.item.length>36)fail(400,'Select a listing.')
 if(['deliver','closeRequest'].includes(action)&&(!Number.isSafeInteger(b.buyer)||b.buyer<1))fail(400,'Choose a request.')
 if(action==='unlist'){
  await q('UPDATE mb_goods SET active=0 WHERE id=? AND seller=?',b.item,id).run()
  return {}
 }
 if(action==='closeRequest'){
  const r=await q(`UPDATE mb_custom SET state='closed',brief='',delivery=NULL,preview=NULL WHERE item=? AND buyer=?
   AND (buyer=? OR EXISTS(SELECT 1 FROM mb_goods WHERE id=item AND seller=?))
   AND NOT EXISTS(SELECT 1 FROM mb_sales s WHERE s.item=mb_custom.item AND s.buyer=mb_custom.buyer)`,b.item,b.buyer,id,id).run()
  if(!r.meta.changes)fail(409,'This request is no longer open.')
  return {}
 }
 if(action==='publish'){
  if(!me.canShare)fail(403,'Use an active public profile with a username.')
  if(!(await memberAccess(env,session,h)).active)fail(403,'Selling requires MAXI+ or a verified Stupid MF NFT.')
  if(!['service','guide'].includes(b.kind)||![10,25,50,75,100].includes(b.price)||typeof b.item!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(b.item))fail(400,'Check the listing details.')
  const result=await q(`INSERT OR IGNORE INTO mb_goods SELECT ?,?,?,?,?,?,?,?,1
   WHERE (SELECT count(*) FROM mb_goods WHERE seller=? AND active=1)<10`,
   b.item,id,b.kind,clean(b.title,4,60),clean(b.description,12,240),b.price,b.kind==='guide'?clean(b.content,60,3500):'',now,id).run()
  if(!result.meta.changes)fail(409,'Check your listings. You can have ten active at a time.')
  return {}
 }
 if(action==='deliver'){
  if(!me.canShare)fail(403,'Use an active public profile.')
  const r=await q(`UPDATE mb_custom SET state='ready',delivery=?,preview=?
   WHERE item=? AND buyer=? AND state='requested' AND EXISTS(SELECT 1 FROM mb_goods WHERE id=? AND seller=?)
   AND EXISTS(SELECT 1 FROM employees e WHERE e.id=? AND ${open})`,
   clean(b.content,60,3500),clean(b.preview,10,200),b.item,b.buyer,b.item,id,b.buyer,...who).run()
  if(!r.meta.changes)fail(409,'This request is no longer available.')
  return {}
 }
 if(!['buy','request'].includes(action)||b.day!==day||typeof b.item!=='string'||!Number.isSafeInteger(b.seller)||!Number.isSafeInteger(b.price))fail(409,'Review the listing again.')
 if(b.seller!==0&&!me.canShare)fail(403,'Use a public profile with a username when trading with another member.')
 const valid=`g.id=? AND g.seller=? AND g.price=? AND g.seller<>? AND (g.seller=0 OR (${open}))`
 const args=[b.item,b.seller,b.price,id,...who]
 if(action==='request'){
  const r=await q(`INSERT OR IGNORE INTO mb_custom(item,buyer,brief,created)
   SELECT g.id,?,?,? FROM mb_goods g JOIN employees e ON g.seller=e.id WHERE ${valid}
   AND g.active=1 AND g.kind='service' AND (SELECT count(*) FROM mb_custom WHERE buyer=? AND created>?)<5`,
   id,clean(b.brief,12,500),now,...args,id,now-86400000).run()
  if(!r.meta.changes)fail(409,'Check your requests. One per service and up to five per day.')
  return {}
 }
 const receipt=crypto.randomUUID()
 // Snapshot the price in the same transaction as both ledger entries. A retry
 // has a new receipt, so it cannot replay a previously successful settlement.
 const [sale]=await db.batch([
  q(`INSERT INTO mb_sales SELECT ?,g.id,g.seller,?,g.price,?,? FROM mb_goods g
    LEFT JOIN employees e ON g.seller=e.id WHERE ${valid}
    AND ((g.kind!='service' AND g.active=1) OR (g.kind='service' AND EXISTS(
     SELECT 1 FROM mb_custom WHERE item=g.id AND buyer=? AND state='ready' AND preview=?)))
    AND ${funds}>=g.price
    ON CONFLICT(item,buyer) DO NOTHING`,receipt,id,now,day,...args,id,b.preview||'',id),
  q(`INSERT INTO shift_ledger SELECT buyer,'purchase/'||receipt,-price,day,created FROM mb_sales WHERE receipt=?
     UNION ALL SELECT seller,'sale/'||receipt,price,day,created FROM mb_sales WHERE receipt=? AND seller>0`,receipt,receipt)
 ])
 if(!sale.meta.changes)fail(409,'Purchase unavailable. Check your library, balance and the current listing.')
 return {purchased:true}
}
