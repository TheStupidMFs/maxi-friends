import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../backend/worker.js'
import {memory} from './memory-db.js'
import {ensureTables} from '../backend/stream-backend.js'
import {resolveClip,expireClips} from '../backend/clip-share.js'
import {clipLink,readClip,publicClipLink} from '../live/share.js'
import {createHash} from 'node:crypto'
const input='a'.repeat(32),video='b'.repeat(32),archive='c'.repeat(32)
const clip=clipLink({video,start:125,length:15})
test('only canonical short clips may be embedded',()=>{
 assert.equal(readClip(clip).start,125)
 for(const bad of [clip+'.html',clip+'#x',clip.replace('15','90'),clip.replace('maxifriends.com','example.com'),clip.replace('125','-1')])assert.equal(readClip(bad),null)
})
test('share uses real host, tags once, respects post permissions, archives once and expires only the saved copy',async t=>{
 const DB=memory(),db=DB.db,env={DB,HELIUS_API_KEY:'test',CLOUDFLARE_STREAM_API_TOKEN:'test',CLOUDFLARE_ACCOUNT_ID:'test'}
 t.after(()=>db.close())
 await ensureTables(DB)
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,app_username,status,is_public,account_type,wallet_address,primary_nft_image);
 INSERT INTO employees VALUES(1,'Test','poster','ACTIVE',1,'nft_holder','wallet',''),(2,'Icy','icyeuro','ACTIVE',1,'builder','wallet2','');
 CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id,wallet_address,expires_at,last_seen_at,token_hash);
 CREATE TABLE api_rate_limits(bucket,key_hash,window_start,hits,updated_at,PRIMARY KEY(bucket,key_hash));
 INSERT INTO creator_stream_channels(employee_id,live_input_uid) VALUES(2,'${input}');
 INSERT INTO creator_stream_access(employee_id,status) VALUES(2,'approved');`)
 db.prepare("INSERT INTO employee_sessions VALUES(1,1,'wallet',datetime('now','+1 hour'),NULL,?)").run(createHash('sha256').update('test').digest('hex'))
 const call=async(path,body)=>{
   const res=await worker.fetch(new Request('https://test'+path,{method:'POST',headers:{Origin:'https://maxifriends.com',Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body)}),env,{waitUntil(){}})
   return {status:res.status,...await res.json()}
 }
 let copies=0,used=20
 const deleted=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   const ok=result=>Response.json({success:true,result})
   if(url.includes('duration=1s'))return new Response('',{headers:{'stream-media-id':video,'preview-start-seconds':'150'}})
   if(url.endsWith('/storage-usage'))return ok({totalStorageMinutes:used,totalStorageMinutesLimit:100})
   if(url.endsWith('/copy')){
     copies++
     assert.ok(JSON.parse(init.body).url.endsWith('/'+video+'/clip.mp4?time=125s&duration=15s'))
     return ok({uid:archive})
   }
   if(init.method==='DELETE'){deleted.push(url.split('/').pop());return new Response(null,{status:204})}
   if(url.endsWith(archive))return ok({uid:archive,meta:{maxiClip:clip},readyToStream:true})
   return ok({uid:video,liveInput:input,status:{state:'live-inprogress'}})
 })
 assert.equal((await call('/stream/clip',{clip})).state,'processing')
 const data=await call('/floor/posts',{body:'Watch this',clip,username:'wrong'})
 assert.equal(data.status,201,JSON.stringify(data))
 assert.equal((await call('/floor/posts',{body:'Watch this',clip})).id,data.id)
 assert.equal(db.prepare('SELECT body FROM maxi_floor_posts').get().body,'Clipped from @icyeuro · 15s\nWatch this')
 assert.equal(db.prepare("SELECT count(*) n FROM maxi_notifications WHERE employee_id=2 AND notification_type='mention'").get().n,1)
 assert.equal(copies,1)
 db.exec("UPDATE employees SET account_type='builder' WHERE id=1;UPDATE mf_clip_shares SET checked=0")
 assert.equal((await call('/floor/posts',{clip})).status,403)
 assert.equal((await resolveClip(env,clip)).archive,archive)
 assert.equal(deleted.length,0)
 used=98
 assert.equal((await resolveClip(env,clipLink({video,start:124,length:15}),true)).state,'temporary')
 assert.equal(copies,1)
 db.exec('UPDATE mf_clip_shares SET expires=0')
 await assert.rejects(resolveClip(env,clip),{status:410})
 await expireClips(env)
 assert.deepEqual(deleted,[archive])
})

test('gallery filters access and expiry, paginates tied dates, and searches by handle',async t=>{
 const {listClips}=await import('../backend/clip-share.js')
 const DB=memory(),db=DB.db,now=Date.now()
 t.after(()=>db.close())
 await ensureTables(DB)
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,app_username,status);
 INSERT INTO employees VALUES(2,'Creator','icyeuro','ACTIVE');
 INSERT INTO creator_stream_channels(employee_id,live_input_uid) VALUES(2,'${input}');
 INSERT INTO creator_stream_access(employee_id,status) VALUES(2,'approved');`)
 const list=(o={})=>listClips(DB,new URLSearchParams(o),now)
 assert.equal((await list()).items.length,0)
 for(let i=1;i<=17;i++)db.prepare(`INSERT INTO mf_clip_shares(link,host,input,created,expires,state,archive) VALUES(?,2,?,?,?,?,?)`)
   .run(clipLink({video,start:i,length:15}),input,i===16?now-604800000:now-10,i===17?now:now+10000,i===15?'processing':i===14?'temporary':'ready',i.toString(16).padStart(32,'0'))
 const card=(i,suffix='')=>worker.fetch(new Request(publicClipLink(clipLink({video,start:i,length:15}))+suffix),{DB})
 const html=await (await card(1)).text()
 assert.match(html,/twitter:card/);assert.match(html,/og:image/);assert.match(html,/@icyeuro/)
 assert.ok(html.includes(clipLink({video,start:1,length:15})))
 assert.equal((await card(1,'/card.png')).headers.get('content-type'),'image/png')
 for(const i of [14,15,16,17,18])assert.equal((await card(i)).status,404)
 const first=await list({q:'@ICYeuro'})
 assert.equal(first.items.length,12)
 assert.equal(first.items[0].url,clipLink({video,start:13,length:15}))
 const last=await list({before:first.next})
 assert.equal(last.items.length,1)
 assert.equal(last.next,null)
 assert.equal(last.items[0].url,clipLink({video,start:1,length:15}))
 assert.equal((await list({q:'unknown'})).items.length,0)
 await assert.rejects(list({before:'x'}),{status:400})
 db.exec("UPDATE creator_stream_channels SET status='blocked'")
 assert.equal((await card(1)).status,404)
 assert.equal((await card(1,'/card.png')).status,404)
 assert.equal((await list()).items.length,0)
 db.exec("UPDATE creator_stream_channels SET status='ready';UPDATE creator_stream_access SET status='denied'")
 assert.equal((await card(1)).status,404)
 assert.equal((await card(1,'/card.png')).status,404)
 assert.equal((await list()).items.length,0)
 db.exec("UPDATE creator_stream_access SET status='approved';INSERT INTO creator_stream_profiles(employee_id,audience) VALUES(2,'Private')")
 assert.equal((await card(1)).status,404)
 assert.equal((await card(1,'/card.png')).status,404)
 assert.equal((await list()).items.length,0)
})
