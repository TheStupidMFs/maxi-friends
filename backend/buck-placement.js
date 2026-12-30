import {pageFor} from './claim-asset.js'
const publicChannel=`FROM creator_stream_channels c JOIN creator_stream_access a ON c.employee_id=a.employee_id
 LEFT JOIN creator_stream_profiles p ON p.employee_id=c.employee_id
 WHERE c.employee_id=? AND a.status='approved' AND c.status NOT IN ('blocked','restricted','disabled')
 AND coalesce(p.audience,'Everyone')='Everyone'`
const sources={
 post:"SELECT id,substr(body,1,100) title FROM maxi_floor_posts WHERE employee_id=? AND status='active' AND team_id IS NULL",
 stream:"SELECT c.live_input_uid id,p.title "+publicChannel,
 community:"SELECT id,asset FROM token_claims WHERE applicant=? AND state='approved' AND asset NOT LIKE 'sandbox:%'"
}
const format=(type,row)=>{
 if(type==='post')return {key:'post/'+row.id,label:'Post · '+(row.title||'Media post'),url:'/?post='+Number(row.id)+'&thread=1'}
 if(type==='stream'&&/^[0-9a-f]{32}$/i.test(row.id))return {key:'stream/'+row.id,label:'Stream channel · '+(row.title||'Watch channel'),url:'/live/?channel='+row.id}
 if(type==='community')return {key:'community/'+row.id,label:'Community · '+row.asset,url:pageFor(row.asset).replace(/[?&]$/,'')}
}
export async function placements(q,id){
 const tables=new Set((await q("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('maxi_floor_posts','creator_stream_channels','creator_stream_profiles','creator_stream_access','token_claims')").all()).results.map(t=>t.name))
 const options=[]
 for(const [type,sql] of Object.entries(sources)){
  if(type==='post'&&!tables.has('maxi_floor_posts')||type==='community'&&!tables.has('token_claims')||type==='stream'&&!['channels','access','profiles'].every(n=>tables.has('creator_stream_'+n)))continue
  const rows=(await q(sql+' ORDER BY 1 DESC LIMIT 12',id).all()).results
  options.push(...rows.map(r=>format(type,r)).filter(Boolean))
 }
 return options
}
// Revalidate at render time. No user-entered URL, channel credential or unlisted post.
export async function placement(q,id,key){
 if(!key||key==='profile')return {key:'profile',label:'Creator profile',url:'/people/'+id}
 if(typeof key!=='string'||!/^(?:(?:post|community)\/[1-9]\d{0,15}|stream\/[a-f0-9]{32})$/i.test(key))return null
 const [type,value]=key.split('/')
 if(!Object.hasOwn(sources,type))return null
 const field=type==='stream'?'c.live_input_uid':'id'
 const row=await q(sources[type]+' AND '+field+'=?',id,type==='stream'?value:Number(value)).first()
 return row?format(type,row):null
}
