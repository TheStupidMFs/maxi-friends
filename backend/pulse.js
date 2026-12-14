// The same member can choose one reaction and one forecast per post.
// Keep individual choices out of public responses.
const emojis=['fire','deal','eyes','laugh','brain']
const sides=['up','flat','down']
export async function pulse({q,id,b,write,path,now,post,send,error,majors}){
 if(path==='outlook'&&!write){
  const r=await q(`WITH latest AS (
   SELECT r.asset,r.choice,ROW_NUMBER() OVER(PARTITION BY r.owner,r.asset ORDER BY r.changed DESC,r.post DESC) AS seq
   FROM mf_reactions r JOIN maxi_floor_posts p ON p.id=r.post JOIN employees e ON e.id=r.owner
   WHERE r.kind='vote' AND p.status='active' AND e.status='ACTIVE' AND r.changed>=?)
   SELECT asset,count(*) total,sum(choice='up') rising,sum(choice='down') falling,sum(choice='flat') flat
   FROM latest WHERE seq=1 GROUP BY asset HAVING count(*)>=3`,now-86400000).all()
  return send({items:r.results})
 }
 const ids=write?[post]:[...new Set(String(b.ids||'').split(',').map(Number))]
 if(!ids.length||ids.length>80||ids.some(n=>!Number.isSafeInteger(n)||n<=0))error(400,'Check post selection.')
 if(write){
  if(!id)error(401,'Sign in first.')
  const {choice,kind}=b
  if(!['vote','reaction'].includes(kind)||!(choice===''||(kind==='vote'?sides:emojis).includes(choice)))error(400,'Unknown reaction.')
  const p=await q("SELECT body FROM maxi_floor_posts WHERE id=? AND status='active'",post).first()
  if(!p)error(404,'Post unavailable.')
  const asset=kind==='vote'?/^Market check · \$([A-Z]+)\r?\n/.exec(p.body)?.[1]:''
  if(kind==='vote'&&!majors.includes(asset))error(400,'No market poll on this post.')
  if(choice==='')await q('DELETE FROM mf_reactions WHERE owner=? AND post=? AND kind=?',id,post,kind).run()
  else await q('INSERT OR REPLACE INTO mf_reactions(post,owner,kind,choice,asset,changed) VALUES(?,?,?,?,?,?)',post,id,kind,choice,asset,now).run()
 }
 const r=await q(`SELECT r.post,r.kind,r.choice,count(*) total,max(r.owner=?) mine
 FROM mf_reactions r JOIN maxi_floor_posts p ON p.id=r.post JOIN employees e ON e.id=r.owner
 WHERE p.status='active' AND e.status='ACTIVE' AND r.post IN (${ids.map(()=>'?').join(',')})
 GROUP BY r.post,r.kind,r.choice`,id,...ids).all()
 return send({items:r.results})
}
