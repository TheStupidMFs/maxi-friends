import {memberAccess} from './member-access.js'
import {visible} from './floor-policy.js'

// The browser submits manual searches or one saved digest on entry. No server-side search history.
const groups=[
 ['video','videos','videography','videographer'],['editing','edits','editors','editor'],
 ['design','designers','designer','designing'],['art','artist','artists','artwork'],
 ['photography','photographer','photographers'],['development','developer','developers','coding','coder'],
 ['music','musician','musicians'],['gaming','gamer','gamers','games'],['podcast','podcaster','podcasting','podcasts'],
 ['stream','livestream','streams','streaming','streamer','streamers'],['marketing','marketer','marketers'],
 ['collaboration','collaborate','collab','collabs','collaborations'],['community','communities'],
 ['solana','sol'],['bitcoin','btc'],['ethereum','eth'],['nft','nfts'],['memecoin','memecoins']
]
const aliases=new Map(groups.flatMap(g=>g.map(token=>[token,g[0]])))
const stop=new Set('a an and are as at by for from i in is my of on or the to with'.split(' '))
function terms(value){
 const tokens=String(value||'').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#]*/gu)||[]
 return new Set(tokens.filter(t=>t.length>1&&!stop.has(t)).map(t=>aliases.get(t)||t))
}
const clean=value=>typeof value==='string'?value.trim():''
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
function field(value){
 if(value==null||value==='')return []
 if(typeof value!=='string'||value.length>64)fail(400,'Use up to 64 characters per field.')
 const selected=[...terms(value)]
 if(value.trim()&&!selected.length)fail(400,'Try a specific skill or topic.')
 return selected
}
function rank(rows,match){
 const found=[]
 for(const row of rows){
  const hit=match(row)
  if(hit)found.push(hit)
 }
 return found.sort((a,b)=>b.score-a.score||b.id-a.id).slice(0,6).map(({score,...item})=>item)
}
export async function creatorScan({env,h,session,rows,body}){
 const intent=body?.intent
 if(!['collab','guest','hire','work'].includes(intent))fail(400,'Choose a goal.')
 const topics=field(body.topic),skills=field(body.skill)
 if(!skills.length&&!topics.length)fail(400,'Enter a topic or a skill.')
 const access=await memberAccess(env,session,h,{display:true})
 if(access.unavailable)fail(409,'Membership verification unavailable. Please try again.')
 if(!access.active)fail(403,'Creator Radar requires MAXI+ or a verified Stupid MF NFT.')
 const id=Number(session.employee_id),work=intent==='work',includeJobs=work||intent==='collab'
 await h.ensureDiscoveryTables(env.DB)
 const filter=`e.status='ACTIVE' AND e.is_public=1 AND e.id<>? AND ${visible('e.id','?')}`
 const profiles=await rows(`SELECT e.id,e.display_name name,substr(e.bio,1,450) bio,d.headline,d.skills,d.looking_for needs,
     json_extract(CASE WHEN json_valid(p.content) THEN p.content END,'$.specialty') specialty,
     json_extract(CASE WHEN json_valid(p.content) THEN p.content END,'$.open') wanted,
     CASE WHEN EXISTS(SELECT 1 FROM maxi_profile_avatars a WHERE a.employee_id=e.id)
       THEN '/profile/avatar/public?employeeId='||e.id ELSE e.primary_nft_image END avatar,
     v.mode,v.until_at
   FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id
   LEFT JOIN shift_profile p ON p.owner=e.id AND p.published=1
   LEFT JOIN mf_available v ON v.owner=e.id AND v.until_at>?
   WHERE ${filter} AND coalesce(d.availability,'open')<>'not_looking'
   ORDER BY e.updated_at DESC,e.id DESC LIMIT 180`,Date.now(),id,id,id)
 function match(topicWords,skillWords){
  const topic=topics.filter(t=>topicWords.has(t)),skill=skills.filter(t=>skillWords.has(t))
  if((topics.length&&!topic.length)||(skills.length&&!skill.length))return
  return {matches:[...new Set([...skill,...topic])].slice(0,5),score:topic.length*4+skill.length*6}
 }
 const creators=rank(profiles,row=>{
  const offers=terms([row.skills,row.headline,row.specialty,row.bio].join(' '))
  const need=[...new Set([clean(row.needs),clean(row.wanted)].filter(Boolean))].join(' · ')
  if(work&&!need)return
  const wants=terms([row.needs,row.wanted].join(' '))
  const all=new Set([...offers,...wants])
  const hit=match(work?all:offers,work?wants:offers)
  if(!hit)return
  const preference=intent==='guest'?['podcast','host','guest','stream'].some(k=>offers.has(k)):
    intent==='collab'&&wants.has('collaboration')
  return {...hit,id:row.id,name:row.name,avatar:row.avatar,headline:clean(row.specialty)||clean(row.headline)||clean(row.bio).slice(0,96),
   need,mode:row.mode,until:row.until_at,score:hit.score+(preference?2:0)+(row.mode?1:0)}
 })
 let roles=[]
 if(includeJobs){
  await h.ensureJobsTables(env.DB)
  const digest=body.digest===true
  // Skip opportunities the member already pursued. Never read application notes.
  const exclude=digest?'AND NOT EXISTS(SELECT 1 FROM maxi_job_applications a WHERE a.job_id=j.id AND a.employee_id=?)':''
  roles=await rows(`SELECT j.id,j.title,j.project_name project,j.opportunity_kind kind,substr(j.brief,1,600) brief,
    j.compensation_type pay,j.compensation_amount amount,substr(j.compensation_detail,1,240) terms,j.closes_at deadline
   FROM maxi_jobs j JOIN employees e ON e.id=j.employee_id
   WHERE ${filter} AND j.status='open' AND (j.closes_at IS NULL OR j.closes_at>?)
    AND (?='work' OR j.opportunity_kind='Collaboration')
   ${exclude}
   ORDER BY j.created_at DESC,j.id DESC LIMIT 80`,id,id,id,Date.now(),intent,...(digest?[id]:[]))
 }
 const jobs=rank(roles,j=>{
  const words=terms([j.title,j.project,j.kind,j.brief].join(' '))
  const hit=match(words,words)
  return hit&&{...hit,id:j.id,title:j.title,project:j.project,kind:j.kind,pay:j.pay,amount:j.amount,terms:j.terms,deadline:j.deadline}
 })
 return {creators,jobs,checked:{profiles:profiles.length,roles:roles.length}}
}
