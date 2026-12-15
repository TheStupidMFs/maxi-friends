export function activity(me){
 const projects=me?.projects||[]
 const incoming=projects.filter(p=>p.stage==='pending' && p.recipient===me.id)
 const active=projects.filter(p=>p.stage==='active')
 const sent=projects.filter(p=>p.stage==='pending' && p.sender===me.id)
 return {incoming,active,sent}
}

export function statusList(items, id, now=Date.now()){
 return (items||[]).filter(x=>x.id!==id && x.until_at>now)
}

export function matchReason(p){
 for(const [key,label] of [['provides','Offers what you’re looking for'],['needsHelp','Looking for your skills'],['shared','Shared skills'],['match','In common']]){
  if(p[key]?.length)return label+' · '+p[key].join(', ')
 }
 return ''
}

// Prioritize conversation on recently updated pitches, then fill from public Boardroom listings.
export function projectFeed(ideas,listings){
 const board=new Map(listings.map(x=>[x.id,x]))
 const ranked=ideas.map(x=>({...x,votes:x.build+x.work+x.scrap,listed:board.has(x.id)}))
 ranked.sort((a,b)=>(b.votes+b.replies)-(a.votes+a.replies)||b.changed-a.changed)
 const seen=new Set(ranked.map(x=>x.id))
 const rest=listings.filter(x=>!seen.has(x.id)).map(x=>({...x,ask:x.detail,topic:x.tag,listed:true}))
 return [...ranked,...rest]
}
