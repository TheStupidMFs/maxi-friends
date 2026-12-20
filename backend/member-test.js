import {checkLink,paused,pauseMessage} from './floor-policy.js'
import {canPreview} from './monthly-preview.js'
import {floorImage} from './floor-tools.js'
// Fixtures never enter the real Floor, notification, attendance or payment systems.
const rates={guest:0,free:0,plus:50,nft1:50,nft3:65,nft5:80,nft10:100}
const prices={SOL:100,BTC:50000,ETH:3000,DOGE:0.15,LINK:15,AVAX:22}
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const initial=()=>({tier:'free',started:Date.now(),balance:0,paid:'',profile:{name:'Punch',bio:'',style:'Classic'},posts:[{id:'sample',author:'Studio',body:'Which session would you join this week?',poll:['Chart breakdown','Creator meetup'],replies:[]}],flags:[],watch:[],holdings:{},alerts:{},ideas:[],count:0,unlocks:[]})
const normal=v=>v.normalize('NFKC').toLowerCase().replace(/[\s\p{Cf}]+/gu,'')
const toggle=(list,key)=>list.includes(key)?list.filter(v=>v!==key):[...list,key]
const clean=(s,v,n)=>{
 if(typeof v!=='string'||!v.trim()||v.trim().length>n)fail(400,'Enter between 1 and '+n+' characters.')
 if(Date.now()-s.started<86400000)checkLink(v)
 return v.trim()
}
function change(s,b,day){
 const a=b.action,paid=!!rates[s.tier]
 const premium=()=>{if(!paid)fail(403,'Upgrade to MAXI+ or verify a qualifying NFT.')}
 if(a==='reset')return initial()
 if(a==='pauseFloor'){
  if(typeof b.paused!=='boolean')fail(400,'Choose pause or resume.')
  s.floorPaused=b.paused
  return s
 }
 if(a==='tier'){
 if(typeof b.tier!=='string'||!Object.hasOwn(rates,b.tier))fail(400,'Choose an experience.')
 s.tier=b.tier;return s
 }
 if(s.tier==='guest')fail(403,'Sign in to participate.')
 if(a==='punch'){
 premium()
 if(s.paid===day)fail(409,'You already collected today’s test reward.')
 s.paid=day;s.balance+=rates[s.tier]
 }else if(a==='profile'){
 Object.assign(s.profile,{name:clean(s,b.name,32),bio:b.bio?clean(s,b.bio,180):''})
 }else if(a==='style'){
 premium()
 const item=b.item
 if(!['Classic','After hours','Sunrise'].includes(item))fail(400,'Choose a style.')
 if(item!=='Classic'&&!s.unlocks.includes(item)){
 if(s.balance<25)fail(400,'Earn 25 test Bucks first.')
 s.balance-=25;s.unlocks.push(item)
 }
 s.profile.style=item
 }else if(a==='post'){
 const body=typeof b.body==='string'&&b.body.trim()?clean(s,b.body,800):''
 const image=floorImage(b.image,(status,message)=>Object.assign(Error(message),{status}))
 if(image.length>140000)fail(413,'Choose a smaller image.')
 if(!body&&!image)fail(400,'Write a post or choose a photo.')
 if(b.poll&&(!body||!Array.isArray(b.poll)||b.poll.length!==2||image))fail(400,'Add a question and two options.')
 const poll=b.poll?b.poll.map(o=>clean(s,o,60)):null
 if(poll&&normal(poll[0])===normal(poll[1]))fail(400,'Use two different poll options.')
 if(s.posts.some(p=>!p.author&&((body&&normal(p.body)===normal(body))||(image&&image===p.image))))fail(409,'You already shared that post.')
 if(Date.now()-s.started<86400000&&s.count>=5)fail(429,'Five original posts in your first 24 hours. Replies are still open.')
 if(b.when){
 premium()
 if(!Number.isSafeInteger(b.when)||b.when<=Date.now()||b.when>Date.now()+30*86400000)fail(400,'Choose a time within the next 30 days.')
 }
 s.count++
 s.posts.unshift({id:crypto.randomUUID(),body,image,poll,replies:[],time:b.when||Date.now()})
 }else if(a==='studio'){
 const post=s.posts.find(p=>!p.author&&p.id===b.id&&p.time<=Date.now())
 if(!post||s.flags.includes('blocked'))fail(404,'Studio cannot see this post.')
 // One sample peer retries the same like and reply. No real notifications.
 post.studio={liked:true,reply:'Count me in. What’s next?'}
 }else if(['like','reply','repost','vote','delete','report','block'].includes(a)){
 const p=s.posts.find(x=>x.id===b.id)
 if(!p||p.author&&s.flags.includes('blocked')&&a!=='block')fail(404,'That post is unavailable.')
 if(a==='delete'&&!p.author)s.posts=s.posts.filter(x=>x!==p)
 else if(p.time>Date.now())fail(409,'That post is scheduled.')
 else if(a==='report'&&p.author)p.reported=true
 else if(a==='block'&&p.author)s.flags=toggle(s.flags,'blocked')
 else if(a==='like'||a==='repost')p[a]=!p[a]
 else if(a==='vote'&&p.poll&&[0,1].includes(b.choice))p.vote=b.choice
 else if(a==='reply'){
 const reply=clean(s,b.text,320)
 if(p.replies.some(v=>normal(v)===normal(reply)))fail(409,'That reply is already here.')
 p.replies.push(reply)
 }else fail(400,'Unavailable action.')
 }else if(a==='toggle'){
 if(!['joined','applied','following','handshake','rsvp','blocked','wallet','session'].includes(b.item))fail(400,'Unknown activity.')
 if(['wallet','session'].includes(b.item))premium()
 s.flags=toggle(s.flags,b.item)
 }else if(a==='idea'){
 const text=clean(s,b.text,240)
 if(s.ideas.some(v=>normal(v)===normal(text)))fail(409,'Already submitted.')
 s.ideas.unshift(text)
 }else if(a==='watch'||a==='holding'||a==='alert'){
 const c=b.coin
 if(typeof c!=='string'||!Object.hasOwn(prices,c))fail(400,'Unknown market.')
 if(a==='watch'){
 if(!paid&&s.watch.length>=3&&!s.watch.includes(c))fail(403,'Upgrade to watch more than three markets.')
 s.watch=toggle(s.watch,c)
 }else{
 const target=a==='holding'?s.holdings:s.alerts
 if(!Number.isFinite(b.value)||b.value<0||b.value>1e10)fail(400,'Choose a valid amount.')
 if(!b.value)delete target[c]
 else{
 if(!paid&&!target[c]&&Object.keys(target).length>=(a==='holding'?2:1))fail(403,'Upgrade to add more.')
 target[c]=b.value
 }
 }
 }else if(a==='desk'){
 premium()
 if(!['Watchlist','Portfolio','Alerts'].includes(b.item))fail(400,'Choose a tool.')
 s.desk=b.item
 }else if(a==='claim'){
 s.claim=4999
 }else fail(400,'Unknown test action.')
 return s
}
export async function memberTest({req,env,h,session,day,ok}){
 const id=Number(session.employee_id)
 if(![25,27].includes(id)||!(await canPreview(env,session)))fail(403,'This test is private.')
 if(!['GET','POST'].includes(req.method))fail(405,'Unsupported request.')
 const db=env.DB
 await h.securityRateLimit(req,env,'member-test-'+id,100,60)
 await db.prepare('CREATE TABLE IF NOT EXISTS mf_member_test_v1 (owner INTEGER PRIMARY KEY, revision INTEGER NOT NULL, content TEXT NOT NULL)').run()
 await db.prepare('INSERT OR IGNORE INTO mf_member_test_v1 VALUES(?,0,?)').bind(id,JSON.stringify(initial())).run()
 const row=await db.prepare('SELECT revision,content FROM mf_member_test_v1 WHERE owner=?').bind(id).first()
 let state=JSON.parse(row.content),revision=row.revision
 if(req.method==='POST'){
 const b=await h.readJson(req,160000)
 if(!b||b.revision!==revision)fail(409,'Your preview changed on another screen. Refresh and try again.')
 if(b.action==='post'&&state.tier==='free'&&(paused(env)||state.floorPaused))fail(403,pauseMessage)
 state=change(state,b,day)
 const content=JSON.stringify(state)
 if(new TextEncoder().encode(content).length>950000)fail(413,'Private test storage full. Delete a photo or reset the test.')
 const write=await db.prepare('UPDATE mf_member_test_v1 SET revision=revision+1,content=? WHERE owner=? AND revision=?').bind(content,id,revision).run()
 if(!write.meta.changes)fail(409,'Refresh the preview and retry.')
 revision++
 }
 if(state.flags.includes('blocked')){
 state.posts=state.posts.filter(p=>!p.author)
 for(const p of state.posts)delete p.studio
 }
 if(state.tier==='guest'){
 const posts=state.posts.filter(p=>p.author||p.time<=Date.now()).map(p=>({...p,reported:false,vote:undefined,like:false,repost:false}))
 state={...initial(),tier:'guest',posts,profile:{name:state.profile.name,bio:state.profile.bio,style:'Classic'}}
 }
 return ok({revision,state,day,operatorPaused:paused(env),rate:rates[state.tier],prices,now:Date.now()})
}
