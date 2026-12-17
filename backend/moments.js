import {day,summary} from '../community/rules.js'
import {midnight} from '../seasons/rules.js'

// Only the signed-in viewer sees their connections. Public totals never identify who clocked in.
export async function headlines({q,read,id,ok,visible,access,s,now}){
 const since=now-day
 const events=await read(q(`SELECT e.id,e.display_name name,m.* FROM (
  SELECT owner,'launch' kind,id item,title label,changed stamp FROM br_pitch WHERE stage=3 AND hidden=0 AND changed>=?
  UNION ALL SELECT owner,'pitch',id,title,created FROM br_pitch WHERE hidden=0 AND stage<3 AND created>=?
  UNION ALL SELECT owner,'call',id,coin,created FROM cm_calls WHERE created>=?
  UNION ALL SELECT winner,'award',id,title,closed FROM sx_task WHERE state='awarded' AND closed>=?
  UNION ALL SELECT iif(lo=?,hi,lo),'friend',0,'',created FROM mf_links
    WHERE ?<>0 AND (lo=? OR hi=?) AND state='accepted' AND created>=?
 ) m JOIN employees e ON e.id=m.owner WHERE ${visible} AND ${access} ORDER BY stamp DESC LIMIT 24`,
 since,since,since,since,id,id,id,id,since,id,id))
 const shifts=await q(`SELECT count(*) n FROM attendance a JOIN employees e ON e.id=a.employee_id WHERE a.clock_in_date=? AND ${visible} AND ${access}`,s.today,id,id).first()
 const links=await q(`WITH members AS (SELECT e.id FROM employees e WHERE ${visible} AND ${access})
  SELECT count(*) n FROM mf_links l JOIN members a ON a.id=l.lo JOIN members b ON b.id=l.hi
  WHERE state='accepted' AND created>=? AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((player=lo AND peer=hi) OR (player=hi AND peer=lo)))`,id,id,since).first()
 const friends=id?await read(q(`SELECT e.id,e.display_name name,
  EXISTS(SELECT 1 FROM maxi_profile_avatars a WHERE a.employee_id=e.id) avatar
  FROM mf_links l JOIN employees e ON e.id=iif(l.lo=?,l.hi,l.lo) JOIN sx_prefs f ON f.person=e.id
  WHERE (l.lo=? OR l.hi=?) AND l.state='accepted' AND f.online=1 AND f.seen>=? AND ${visible} AND ${access} ORDER BY f.seen DESC LIMIT 24`,id,id,id,now-150000,id,id)):[]
 return ok({friends,events,shifts:shifts.n,connections:links.n})
}

export async function wrapped(ctx,ranking){
 const {q,read,id,me,ok,s,visible,access}=ctx
 const end=s.today,start=new Date(Date.parse(end)-6*day).toISOString().slice(0,10),since=midnight(start)
 const stats=await q(`SELECT
  (SELECT count(*) FROM attendance WHERE employee_id=? AND clock_in_date BETWEEN ? AND ?) shifts,
  (SELECT count(*) FROM mf_links l JOIN employees e ON e.id=iif(l.lo=?,l.hi,l.lo)
   WHERE (l.lo=? OR l.hi=?) AND l.state='accepted' AND l.created>=? AND ${visible} AND ${access}) friends,
  (SELECT count(DISTINCT n.pitch) FROM br_note n JOIN br_pitch p ON n.pitch=p.id JOIN employees e ON e.id=p.owner
   WHERE n.writer=? AND p.owner<>n.writer AND p.hidden=0 AND n.hidden=0 AND n.created>=? AND ${visible} AND ${access}) reviews,
  (SELECT count(*) FROM district_projects d JOIN employees e ON e.id=iif(d.sender=?,d.recipient,d.sender)
   WHERE (d.sender=? OR d.recipient=?) AND d.created>=? AND d.stage='completed' AND d.author_ok=1 AND d.partner_ok=1 AND ${visible} AND ${access}) projects,
  (SELECT count(*) FROM maxi_floor_posts WHERE employee_id=? AND status='active' AND created_at>=datetime(?/1000,'unixepoch')) posts`,
  id,start,end,id,id,id,since,id,id,id,since,id,id,id,id,id,since,id,id,id,since).first()
 const calls=summary(await read(q("SELECT result,coin,days FROM cm_calls WHERE owner=? AND checked>=? AND result IN ('hit','miss')",id,since)))
 const mine=me.is_public&&await q('SELECT 1 FROM sx_join WHERE season=? AND person=?',s.n,id).first()?await ranking():null
 return ok({name:me.display_name,start,end,stats,calls,mine})
}
