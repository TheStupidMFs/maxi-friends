import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import worker from '../backend/worker.js'
import {memory} from './memory-db.js'

const origin='https://maxi-friends-beta.foolyonsol.workers.dev'
function setup(t){
  const DB=memory(),db=DB.db
  t.after(()=>db.close())
  db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY, display_name TEXT,status TEXT,is_public INTEGER);
    CREATE TABLE maxi_teams(id INTEGER PRIMARY KEY,name TEXT);
    CREATE TABLE maxi_floor_posts(id INTEGER PRIMARY KEY,employee_id INTEGER,team_id INTEGER,body TEXT,post_type TEXT,status TEXT,media_url TEXT);
    CREATE TABLE cm_calls(post INTEGER UNIQUE,owner INTEGER,coin TEXT,days INTEGER,goal REAL,opening REAL);
    INSERT INTO employees VALUES (3,'Fooly','ACTIVE',1);
    INSERT INTO maxi_floor_posts VALUES(50,3,NULL,'Conviction · $SOL · ≥ $60 in 30d
Stack your solamis.','update','active','');
    INSERT INTO cm_calls VALUES(50,3,'SOL',30,60,55.4);`)
  const get=(path='',method='GET')=>worker.fetch(new Request('https://example.org/p/50'+path,
    {method,headers:{'User-Agent':'TelegramBot (like TwitterBot)'}}),{DB})
  return {get,db}
}

test('Preview exposes the recorded target, author and note on first fetch and opens the original thread',async t=>{
  const {get,db}=setup(t)
  const response=await get('?post=2&target=0&next=https://evil.example')
  assert.equal(response.status,200)
  assert.match(response.headers.get('content-security-policy'),/script-src 'nonce-/)
  const body=await response.text()
  assert.ok(body.includes('property="og:title" content="Fooly’s conviction · $SOL ≥ $60 in 30 days"'))
  assert.ok(body.includes('property="og:description" content="Stack your solamis."'))
  assert.ok(body.includes('property="og:url" content="'+origin+'/p/50"'))
  assert.ok(body.includes('name="twitter:image" content="'+origin+'/p/50/card.png"'))
  assert.ok(body.includes('name="twitter:card" content="summary_large_image"'))
  assert.ok(body.includes('location.replace("https://maxifriends.com/?post=50&thread=1")'))
  assert.doesNotMatch(body,/evil\.example|example\.org/)
  db.exec("UPDATE cm_calls SET opening=75,days=1")
  assert.match(await (await get()).text(),/≤ \$60 in 1 day"/)
  db.exec('DELETE FROM cm_calls')
  assert.match(await (await get()).text(),/property="og:title" content="Fooly on the Floor"/)
})

test('Cards are valid indexed PNGs and vary per post, including polls and long text',async t=>{
  const {get,db}=setup(t)
  async function png(){
    const response=await get('/card.png')
    assert.equal(response.headers.get('Content-Type'),'image/png')
    const data=Buffer.from(await response.arrayBuffer())
    assert.deepEqual([...data.slice(0,8)],[137,80,78,71,13,10,26,10])
    assert.equal(data.readUInt32BE(16),1000)
    assert.equal(data.readUInt32BE(20),525)
    const start=data.indexOf('IDAT')
    const pixels=inflateSync(data.subarray(start+4,start+4+data.readUInt32BE(start-4)))
    assert.equal(pixels.length,1001*525)
    for(let i=0;i<525;i++)assert.equal(pixels[i*1001],0)
    return data
  }
  const first=await png()
  db.exec("DELETE FROM cm_calls;UPDATE maxi_floor_posts SET body='Market check · $BTC'||char(10)||'Next move?'")
  assert.match(await (await get()).text(),/Fooly · \$BTC market poll/)
  const second=await png()
  assert.ok(!first.equals(second))
  db.prepare('UPDATE maxi_floor_posts SET body=?').run('x'.repeat(800))
  assert.ok(!second.equals(await png()))
  assert.equal((await get('/card.png','HEAD')).body,null)
})

test('Use the uploaded photo and safely encode captions, author names and team names',async t=>{
  const {get,db}=setup(t)
  db.exec("DELETE FROM cm_calls")
  db.prepare('UPDATE maxi_floor_posts SET media_url=?,body=?').run('data:image/jpeg;base64,/9j/2Q==','😎 "><script>alert(1)</script> & <img onload>')
  db.prepare('UPDATE employees SET display_name=?').run('Ana & "B"')
  const html=await (await get()).text()
  assert.ok(html.includes('Ana &amp; &quot;B&quot; shared a photo'))
  assert.ok(html.includes('😎 &quot;&gt;&lt;script&gt;'))
  assert.doesNotMatch(html,/<script>alert|<img onload|base64/)
  assert.ok(html.includes(origin+'/p/50/photo.jpg'))
  const photo=await get('/photo.jpg')
  assert.equal(photo.headers.get('Content-Type'),'image/jpeg')
  assert.deepEqual([...new Uint8Array(await photo.arrayBuffer())],[255,216,255,217])
  db.exec("INSERT INTO maxi_teams VALUES(1,'Team A');UPDATE maxi_floor_posts SET team_id=1,media_url='https://example.net/track'")
  const team=await (await get()).text()
  assert.match(team,/Team A on the Floor/)
  assert.doesNotMatch(team,/example\.net/)
})

test('Private accounts, removed posts and unpublished IDs cannot be previewed or fetched as images',async t=>{
  const {get,db}=setup(t)
  assert.equal((await get('','POST')).status,405)
  for(const suffix of ['.html','/photo.jpg','0','/abc'])assert.equal((await get(suffix)).status,404)
  db.exec("UPDATE maxi_floor_posts SET media_url='data:image/jpeg;base64,/9j/2Q=='")
  for(const update of ["UPDATE employees SET is_public=0","UPDATE employees SET is_public=1,status='SUSPENDED'",
    "UPDATE employees SET status='ACTIVE';UPDATE maxi_floor_posts SET status='hidden'","DELETE FROM maxi_floor_posts"]){
    db.exec(update)
    for(const path of ['','/photo.jpg','/card.png']){
      const response=await get(path)
      assert.equal(response.status,404)
      assert.equal(response.headers.get('Cache-Control'),'no-store')
      assert.doesNotMatch(await response.text(),/SOL|Fooly/)
    }
  }
})
