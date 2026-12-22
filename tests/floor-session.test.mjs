import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import worker from '../backend/worker.js'
function memoryDB(){
  const db=new DatabaseSync(':memory:')
  return {db,prepare(sql){
    let args=[]
    return {bind(...values){args=values;return this},
      first(){return db.prepare(sql).get(...args)},
      all(){return {results:db.prepare(sql).all(...args)}},
      async run(){
        const info=db.prepare(sql).run(...args)
        return {meta:{...info,last_row_id:info.lastInsertRowid}}
      }
    }
  },async batch(queries){return Promise.all(queries.map(q=>q.run()))}}
}

test('authenticated Floor lifecycle and rejection of expired sessions',async t=>{
  const DB=memoryDB(),db=DB.db
  t.after(()=>db.close())
  db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,status TEXT,is_public INTEGER,primary_nft_image TEXT,account_type TEXT,app_username TEXT);
    INSERT INTO employees VALUES(7,'Author','ACTIVE',1,'https://example.org/photo','nft_holder','author');
    CREATE TABLE api_rate_limits(bucket TEXT,key_hash TEXT,window_start INTEGER,hits INTEGER,updated_at TEXT,PRIMARY KEY(bucket,key_hash));
    CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id INTEGER,wallet_address TEXT,expires_at TEXT,last_seen_at TEXT,token_hash TEXT)`)
  db.prepare("INSERT INTO employee_sessions VALUES(1,7,'local',datetime('now','+1 day'),NULL,?)").run(createHash('sha256').update('example').digest('hex'))
  const call=async(path,body,auth=true,status=200)=>{
    const headers={'Content-Type':'application/json'}
    if(auth)headers.Authorization='Bearer example'
    const response=await worker.fetch(new Request('https://worker.test/floor/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),{DB,HELIUS_API_KEY:'fixture'})
    const data=await response.json()
    assert.equal(response.status,status,path+' '+(data.error||''))
    return data
  }
  const {id:postId}=await call('posts',{body:'Testing $SOL'},true,201)
  assert.ok(postId)
  for(const [path,field] of [['like','liked'],['repost','reposted']]){
    for(const on of [true,true,false,true]){
      const data=await call(path,{postId,[field]:on})
      assert.equal(data.count,Number(on))
    }
  }
  await call('comments',{body:'A reply',postId},true,201)
  const mine=(await call('posts')).items[0]
  assert.ok(mine.reposted&&mine.liked&&mine.mine&&mine.commentCount===1)
  const guest=(await call('posts',null,false)).items[0]
  assert.ok(!guest.mine&&!guest.reposted&&!guest.liked)
  assert.equal((await call('comments?postId='+postId,null,false)).items[0].authorEmployeeId,7)
  await call('comments?mine=1',null,false,401)
  db.exec("INSERT INTO maxi_profile_avatars(employee_id,mime_type,data_base64) VALUES(7,'image/png','YQ==')")
  const activity=await call('comments?mine=1&employeeId=10')
  assert.equal(activity.items[0].postBody,'Testing $SOL')
  assert.equal(activity.items[0].avatarUrl,'https://worker.test/profile/avatar/public?employeeId=7')
  db.exec(`ALTER TABLE employees ADD COLUMN bio TEXT;
    ALTER TABLE employees ADD COLUMN department TEXT;
    ALTER TABLE employees ADD COLUMN position TEXT;
    ALTER TABLE employees ADD COLUMN updated_at TEXT;
    ALTER TABLE employees ADD COLUMN created_at TEXT DEFAULT '2025-06-01';
    CREATE TABLE attendance(employee_id INTEGER,clock_in_date TEXT);
    INSERT INTO employees(id,display_name,status,is_public) VALUES(8,'Other member','ACTIVE',1);
    INSERT INTO maxi_floor_posts(employee_id,body) VALUES(8,'Another update');
    INSERT INTO maxi_people_follows(follower_employee_id,target_employee_id) VALUES(8,7)`)
  assert.deepEqual((await call('posts?mine=1')).items.map(p=>p.id),[postId])
  await call('posts?mine=1',null,false,401)
  assert.equal((await call('posts?following=1')).items.length,1)
  const link='posts?postId='+postId
  assert.deepEqual((await call(link,null,false)).items.map(p=>p.id),[postId])
  assert.equal((await call(link)).items[0].liked,true)
  assert.deepEqual((await call('posts?postId=9999')).items,[])
  assert.deepEqual((await call('posts?postId='+(postId+1)+'&mine=1')).items,[])
  await call('posts?postId=bad',null,false,400)
  db.prepare("UPDATE maxi_floor_posts SET status='deleted' WHERE id=?").run(postId+1)
  assert.deepEqual((await call('posts?postId='+(postId+1),null,false)).items,[])
  const living=(await call('posts?living=1',null,false)).items
  assert.equal(living.find(p=>p.id===postId).body,'Testing $SOL')
  assert.equal(living.some(p=>p.id===postId+1),false)
  const prefs={preset:'Creator',accent:'Plum',order:['post'],pin:postId}
  await call('../district/showcase',prefs)
  assert.equal((await call('../district/showcase?id=7',null,false)).pin.body,'Testing $SOL')
  assert.equal((await call('../discovery/profile?employeeId=7',null,false)).followerCount,1)
  assert.equal((await call('../discovery/profile?employeeId=8')).followingCount,1)
  assert.equal((await call('../discovery')).items.length,1)
  db.exec("INSERT INTO world_social VALUES(8,7,'block')")
  await call('../discovery/profile?employeeId=8',null,true,404)
  assert.equal((await call('../discovery/quick')).items.length,0)
  db.exec('UPDATE employees SET is_public=0')
  assert.deepEqual((await call('posts?living=1',null,false)).items,[])
  await call('../discovery/profile?employeeId=7',null,false,404)
  assert.equal((await call('../discovery',null,false)).items.length,0)
  assert.equal((await call('comments?postId='+postId,null,false)).items[0].avatarUrl,'')
  await call('repost',{postId,reposted:false},false,401)
  db.exec("UPDATE employee_sessions SET expires_at='invalid'")
  await call('like',{postId,liked:false},true,401)
  assert.equal(db.prepare('SELECT count(*) n FROM maxi_floor_likes').get().n,1)
})
