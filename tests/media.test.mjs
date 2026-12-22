import {test} from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import worker from '../backend/worker.js'
import {publicURL} from '../media/share.js'
import {wrap} from '../media/design.js'
function setup(t){
 const DB=memory(),db=DB.db
 t.after(()=>db.close())
 db.exec(`CREATE TABLE employees(id INTEGER,display_name,app_username,bio,status,is_public,email);
 INSERT INTO employees VALUES (1,'Foo <script>','foo','Build together','ACTIVE',1,'secret@example.org');
 CREATE TABLE maxi_discovery_profiles(employee_id,headline,skills);
 INSERT INTO maxi_discovery_profiles VALUES (1,'','["Design","Video"]');
 CREATE TABLE maxi_profile_avatars(employee_id,mime_type,data_base64);
 CREATE TABLE maxi_profile_banners(employee_id,mime_type,data_base64);
 CREATE TABLE token_claims(asset,applicant,state,profile);
 CREATE TABLE community_assets(asset,listing);
 INSERT INTO community_assets VALUES ('solana:FOO','{"assetKey":"solana:FOO","name":"First","symbol":"TOKEN"}');
 INSERT INTO token_claims VALUES ('solana:FOO',1,'approved','{"bio":"About FOO","private":"hidden"}');
 CREATE TABLE maxi_teams(id,name);
 CREATE TABLE cm_calls(post,owner,coin,days,opening,goal);
 CREATE TABLE maxi_floor_posts(id,employee_id,body,team_id,post_type,status,media_url);
 INSERT INTO maxi_floor_posts VALUES (3,1,'Hiring a designer',NULL,'job','active','');`)
 const get=(path,method='GET')=>worker.fetch(new Request('https://example.org'+path,{method,headers:{Origin:'https://maxifriends.com'}}),{DB})
 return {get,db}
}
test('public share metadata is escaped, anonymous and bound to the canonical profile',async t=>{
 const {get}=setup(t)
 const r=await get('/media/profile/1?next=https://example.org')
 const html=await r.text()
 assert.match(html,/Foo &lt;script&gt;/)
 assert.ok(html.includes('https://maxifriends.com/people/1'))
 assert.doesNotMatch(html,/secret@example|example.org|Foo <script>/)
 assert.ok(html.includes('twitter:card'))
 const payload=await get('/media/profile/1/public.json')
 assert.equal(payload.headers.get('access-control-allow-origin'),'https://maxifriends.com')
 const data=await payload.json()
 assert.equal(data.skills,'Design · Video');assert.equal(data.detail,'Build together')
 assert.equal(data.url,publicURL('profile',1))
 assert.equal(data.email,undefined)
 const png=await get('/media/profile/1/card.png')
 assert.equal(png.headers.get('content-type'),'image/png')
 assert.equal(Buffer.from(await png.arrayBuffer()).toString('hex',0,8),'89504e470d0a1a0a')
 assert.equal(await (await get('/media/profile/1','HEAD')).text(),'')
 assert.equal((await get('/media/profile/1','POST')).status,405)
})
test('profile, post and graphic cannot be retrieved after visibility changes',async t=>{
 const {get,db}=setup(t)
 assert.equal((await (await get('/p/3/public.json')).json()).label,'JOB')
 for(const sql of ["is_public=0","is_public=1,status='BANNED'"]){
 db.exec('UPDATE employees SET '+sql)
 for(const p of ['/media/profile/1','/p/3'])for(const ext of ['','/card.png','/public.json'])assert.equal((await get(p+ext)).status,404)
 }
})
test('only the approved public community bio can appear and chain identity is preserved',async t=>{
 const {get,db}=setup(t)
 const path='/media/community/solana/FOO'
 const html=await (await get(path)).text()
 assert.match(html,/About FOO/);assert.doesNotMatch(html,/hidden/)
 assert.ok(html.includes('https://maxifriends.com/c/token/?asset=solana%3AFOO'))
 const data=await (await get(path+'/public.json')).json()
 assert.equal(data.url,publicURL('community','solana:FOO'))
 db.exec("UPDATE token_claims SET state='draft'")
 assert.doesNotMatch(await (await get(path)).text(),/About FOO/)
 for(const target of ['/media/community/sandbox/FOO','/media/profile/1/test','/media/profile/00','/media/profile/1/card.png/public.json'])assert.equal((await get(target)).status,404)
})
test('only public identifiers can form links and graphic wrapping preserves code points',()=>{
 for(const key of ['0','9?draft=1','1/2','-1'])assert.throws(()=>publicURL('post',key))
 assert.throws(()=>publicURL('community','sandbox:solana:TEST'))
 assert.deepEqual(wrap('🌊🌊🌊🌊🌊',s=>Array.from(s).length,2,2),['🌊🌊','🌊…'])
})

import {shareURL} from '../media/links.js'
import {clipLink,publicClipLink} from '../live/share.js'
import {stuck as pilot} from '../markets/stuck.js'
test('shares open branded app routes and keep metadata requests separate',()=>{
 assert.equal(shareURL('post',42),'https://maxifriends.com/?post=42&thread=1')
 assert.equal(shareURL('profile',42),'https://maxifriends.com/people/42')
 assert.equal(shareURL('community',pilot.assetKey),'https://maxifriends.com/c/stuck/')
 assert.equal(shareURL('community','solana:FOO'),'https://maxifriends.com/c/token/?asset=solana%3AFOO')
 const clip=clipLink({video:'a'.repeat(32),start:0,length:15})
 assert.equal(publicClipLink(clip),clip)
 assert.throws(()=>publicClipLink('https://example.org'))
 assert.throws(()=>shareURL('post','1&draft=1'))
 assert.throws(()=>shareURL('community','sandbox:solana:FOO'))
})
