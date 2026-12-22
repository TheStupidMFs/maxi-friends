const week=[
 ['Sunday recap','What did you learn this week?','Who helped you move forward this week?','Which conversation should we bring to Live?','What would you do differently next week?'],
 ['Monday goals','What’s one thing you’ll ship by Friday?','What would make this a great week?','Who would you like to work with this week?','What’s one habit you’re starting today?'],
 ['Builder Tuesday','What are you making right now?','What’s the smallest version you could launch?','What problem are you stuck on?','What tool saves you the most time?'],
 ['Market Wednesday','Which market has your attention and why?','What changed your mind this week?','Which trend deserves a closer look?','What’s one market metric you actually use?'],
 ['Thursday pitches','What would you build with $1,000?','What product do you wish existed?','Pitch your idea in one sentence.','What would you build for this community?'],
 ['Friday wins','What’s your win of the week?','What finally clicked this week?','What did you finish that felt impossible?','What did you try for the first time?'],
 ['Community Saturday','Who deserves a shoutout today?','Which community made you feel welcome?','What event should we host together?','Whose work should more people see?']
]
export function clock(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now)
 const {year,month,day,hour}=Object.fromEntries(parts.map(p=>[p.type,p.value]))
 const date=new Date(year+'-'+month+'-'+day+'T00:00:00Z'),index=date.getUTCDay(),set=week[index]
 const zone=hour<5||hour>=21?'night':hour<12?'morning':hour<17?'day':'sunset'
 return {zone,greeting:zone==='morning'?'Good morning':zone==='day'?'Good afternoon':'Good evening',label:set[0],question:set[1+Math.floor(+date/604800000)%4],tag:'#MAXI'+year+month+day,
 yesterday:new Date(+date-86400000).toISOString().slice(0,10)}
}
export function stamp(value){
 if(typeof value==='number')return value
 return Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)?value.replace(' ','T')+'Z':value)
}
export function picks(posts,now=Date.now()){
 const day=clock(new Date(now))
 const recent=posts.filter(p=>Number.isSafeInteger(p.id)&&p.id>0&&!p.mine&&p.author&&stamp(p.createdAt)<=now&&stamp(p.createdAt)>now-48*3600000)
 const score=p=>Number(p.likeCount||0)+Number(p.commentCount||0)+Number(p.repostCount||0)
 const ranked=recent.filter(p=>score(p)>0).sort((a,b)=>score(b)-score(a))
 const top=ranked.find(p=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(stamp(p.createdAt))===day.yesterday)
 const used=new Set(),results=[]
 for(const [label,items] of [['Yesterday’s highlight',top?[top]:[]],['Builder spotlight',recent.filter(p=>/\b(building|shipped|launched|prototype|progress)\b/i.test(p.body))],['Community spotlight',recent.filter(p=>p.teamId&&p.teamName)],['Post spotlight',ranked],['Member spotlight',recent.filter(p=>p.commentCount>0&&!p.newcomer)],['Fresh face',recent.filter(p=>p.newcomer&&!p.following)]]){
  const item=items.find(p=>p.employeeId&&!used.has(p.employeeId))
  if(item){used.add(item.employeeId);results.push({label,item})}
 }
 return results
}
export function quiet(prefs,now=new Date()){
 if(!prefs?.quietHours)return false
 const time=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')
 const {quietStart:a,quietEnd:b}=prefs
 return a>b?time>=a||time<b:time>=a&&time<b
}
export const categories={conversation:'Replies & mentions',people:'Handshakes & collaborations',live:'Live creators',updates:'People & communities'}
export function socialCounts(items,prefs,selected){
 const groups={floor_reply:'conversation',mention:'conversation',gather:'people',project:'people',handshake:'people',stream_live:'live',person_update:'updates',community:'updates',idea:'updates'}
 const result={}
 for(const item of items||[]){
  const group=groups[item.type]
  if(!selected.includes(group)||item.readAt)continue
  if(['people','conversation'].includes(group)&&prefs?.messages===false)continue
  if(group==='live'&&(prefs?.voice===false||prefs?.teamLevel==='muted'))continue
  result[group]=(result[group]||0)+1
 }
 return result
}
