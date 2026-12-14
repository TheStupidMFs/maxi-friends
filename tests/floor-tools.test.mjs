import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {floorImage,floorReview} from '../backend/floor-tools.js'

const httpError=(code,msg)=>Object.assign(Error(msg),{status:code})
test('Floor accepts JPEG uploads and rejects truncated or mislabeled data',()=>{
  const jpeg='data:image/jpeg;base64,'+btoa('\xff\xd8\xffEXAMPLE\xff\xd9')
  assert.equal(floorImage(jpeg,httpError),jpeg)
  assert.equal(floorImage('',httpError),'')
  for(const invalid of [jpeg.slice(0,-4),jpeg.replace('jpeg','svg'),jpeg+'x'.repeat(1200000)])assert.throws(()=>floorImage(invalid,httpError))
})

test('reports are deduplicated, private, permission checked and reversibly moderated',async()=>{
  const db=new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE maxi_floor_posts(id INTEGER,employee_id INTEGER,body TEXT,updated_at TEXT,created_at TEXT,status TEXT);
    INSERT INTO maxi_floor_posts VALUES(1,2,'Hello','','','active'),(2,2,'Deleted','','','deleted');
    CREATE TABLE employees(id INTEGER,display_name TEXT);
    INSERT INTO employees VALUES(2,'Creator');
    CREATE TABLE maxi_moderation_audit(actor_employee_id,action,target_type,target_id,note,created_at);
    CREATE TABLE maxi_notifications(employee_id,notification_type,title,body,target_type,target_id);`)
  const DB={prepare(sql){
    const q=db.prepare(sql)
    return {run:()=>q.run(),all:()=>({results:q.all()}),bind:(...v)=>({run:()=>q.run(...v),first:()=>q.get(...v)})}
  },batch:statements=>statements.map(s=>s.run())}
  const call=(path,body,role)=>floorReview({method:body?'POST':'GET',url:'https://example.test'+path},{DB},{},{
    httpError,positiveId:Number,cleanText:String,requireSession:()=>({employee_id:3}),requireModerator:()=>{
      if(!role)throw Error('Restricted')
      return {employee_id:4,portal_role:role}
    },securityRateLimit(){},ensureTeamHubTables(){},ensureNotificationTables(){},readJson:()=>body,json:x=>x
  })
  for(let i=0;i<2;i++)await call('/floor/report',{reason:'spam',postId:1})
  const queue='/admin/moderation/queue',action='/admin/moderation/action'
  await assert.rejects(call(queue),/Restricted/)
  const {items}=await call(queue,null,'supervisor')
  assert.equal(items.length,1)
  assert.equal(items[0].reporter_id,undefined)
  const remove={action:'remove',eventId:items[0].id,reason:'Review complete'}
  await assert.rejects(call(action,remove,'supervisor'),/Manager/)
  await call(action,remove,'admin')
  assert.equal((await call(queue,null,'admin')).items.length,0)
  const restore={action:'restore',targetType:'floor_post',targetId:1,reason:'Reviewed again'}
  await call(action,restore,'admin')
  await assert.rejects(call(action,{...restore,targetId:2},'admin'),/changed/)
  assert.equal(db.prepare("SELECT count(*) AS n FROM maxi_moderation_audit").get().n,2)
  db.close()
})
