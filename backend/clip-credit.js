async function setup(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS floor_clip_credit(post INTEGER PRIMARY KEY,creator INTEGER,link TEXT)').run()
}
export async function saveCredit(db,post,creator,link){
 await setup(db)
 await db.prepare('INSERT OR IGNORE INTO floor_clip_credit VALUES(?,?,?)').bind(post,creator,link).run()
}
export async function creditFeed(db,rows,viewer){
 const clips=rows.filter(p=>p.media_url?.startsWith('https://maxifriends.com/live/clip/?id=')&&p.body?.startsWith('Clipped from '))
 if(!clips.length)return
 await setup(db)
 const legacy=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mf_clip_shares'").first()
 const ids=clips.map(x=>x.id)
 const {results}=await db.prepare(`SELECT p.id,c.post stored,e.id creator,e.app_username handle,e.display_name name
 FROM maxi_floor_posts p LEFT JOIN floor_clip_credit c ON c.post=p.id AND c.link=p.media_url
 ${legacy?'LEFT JOIN mf_clip_shares s ON s.link=p.media_url':''}
 JOIN employees e ON e.id=${legacy?'coalesce(c.creator,s.host)':'c.creator'}
 WHERE p.id IN (${ids.map(()=>'?').join(',')}) AND e.status='ACTIVE' AND e.is_public=1
 AND NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND
 ((w.player=e.id AND w.peer IN (?,p.employee_id)) OR (w.peer=e.id AND w.player IN (?,p.employee_id))))`).bind(...ids,viewer,viewer).all()
 const older=[]
 for(const r of results){
  const p=clips.find(x=>x.id===r.id)
  if(!r.stored)older.push(db.prepare('INSERT OR IGNORE INTO floor_clip_credit VALUES(?,?,?)').bind(p.id,r.creator,p.media_url))
  p.clipCreator={id:r.creator,tag:r.handle?'@'+r.handle:r.name}
 }
 if(older.length)await db.batch(older)
}
