// Suggestions use only the member's existing brief. Completing a mission stays in HQ.
export function mission(brief,role,tracked){
 const order=role==='Professional'||role==='Builder'?['work','connect','learn']:
  role==='Creator'?['connect','work','learn']:['learn','connect','work']
 const remaining=order.filter(k=>!brief.tasks?.includes(k))
 const done=3-remaining.length
 const person=brief.people?.find(p=>Number.isSafeInteger(p.id)&&p.id>0&&p.name)
 const job=brief.jobs?.find(j=>j.title)
 switch(remaining[0]){
  case 'work':return {done,title:job?'Open role · '+job.title:'Explore open roles',label:'Browse work',url:'/work/'}
  case 'connect':return person?{done,title:'Meet '+person.name,label:'View profile',url:'/people/'+person.id}:
   {done,title:'Find a collaborator',label:'Explore Network',url:'/district/'}
  case 'learn':return tracked?{done,title:'Check your watchlist',label:'View watchlist',url:'/markets/?watchlist=1'}:
   {done,title:'Review the market board',label:'Open Markets',url:'/markets/'}
  default:return {done,title:'Daily missions complete',label:'See your progress',url:'/shift/#progressHQ'}
 }
}
export function sinceVisit(rows,viewer,visit,now){
 if(!viewer||!Number.isFinite(visit)||visit<=0)return []
 return rows.filter(row=>row[3]>visit&&row[3]<=now)
}
export function matchPost(body,stars,role,image,market,following){
 const ticker=Array.from(body.toUpperCase().matchAll(/\$([A-Z0-9]{2,20})\b/g)).find(m=>stars.has(m[1]))?.[1]
 const topic=role==='Creator'&&image?'Media':role==='Market watcher'&&market?'Market talk':
  (role==='Builder'||role==='Professional')&&/\b(hire|hiring|collab\w*|design\w*|projects?|looking for|building|launch\w*)\b/i.test(body)?'Projects & work':''
 return {score:(ticker?4:0)+(following?2:0)+(topic?1:0),reason:ticker?'Watchlist · $'+ticker:following?'Following':topic}
}
