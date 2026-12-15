import {trailRecord,validRecord} from './backcountry.js?v=peak13'
import {readPack} from './survival.js?v=peak10'
import {onTrail,routes,looseLimit,start,peak,landing,levels,lookouts} from './climb.js?v=peak10'
const key=q=>q?[q.row,q.line]:null
export function snapshot(p,camp){

 const hold=p.mode==='fall'?p.anchor:p.mode==='reach'?p.prev:p.hold
 const hand=p.mode==='reach'?p.previousHand:p.mode==='fall'?0:p.hand
 const strain=hold?.loose?Math.min(looseLimit(p.n),p.mode==='reach'?p.previousTime:p.clock):0
 const brace=key(p.mode==='reach'?p.previousBrace:p.mode==='fall'?null:p.brace)
 return {...trailRecord(p),pack:{...p.pack},...(p.mode==='walk'?{walkX:p.x,walkZ:p.z}:{}),n:p.n,hand,brace,strain,caves:p.caves,rescues:p.rescues,mission:p.mission,tea:p.tea,met:p.met,stocked:p.stocked,stamps:p.stamps,hold:key(hold),anchor:key(p.anchor),bolts:p.bolts,grip:p.grip,
  steps:p.steps,time:p.time,falls:p.falls,clips:p.clips,best:p.best,camp:{...camp}}
}
export function restore(s){
 if(!s||!Number.isInteger(s.n)||s.n<0||s.n>levels)return
 if(!validRecord(s))return
 const p=Object.assign(start(s.n),trailRecord(s))
 p.pack=readPack(s.pack)
 if(!p.pack)return
 for(const k of ['caves','rescues'])if(Number.isInteger(s[k]))p[k]=s[k]&2097151
 if(Number.isInteger(s.mission)&&s.mission>=0&&s.mission<21)p.mission=s.mission
 if(Number.isInteger(s.tea)&&s.tea>=0&&s.tea<=2)p.tea=s.tea
 if(Number.isInteger(s.met))p.met=s.met&2097151
 if(Number.isInteger(s.stocked)&&s.stocked>=-1&&s.stocked<=s.n)p.stocked=s.stocked
 if(Number.isInteger(s.stamps))p.stamps=s.stamps&((1<<lookouts.length)-1)
 for(const k of ['steps','time','falls','clips','best','bolts','grip']){
  if(!Number.isFinite(s[k])||s[k]<0)return
  p[k]=s[k]
 }
 if(p.best>peak||p.bolts>2||p.grip>100||!Number.isInteger(p.bolts))return
 if(s.n===levels){
  if(s.hold||s.anchor||p.best!==peak)return
  p.mode='summit'
  return p
 }
 const get=a=>routes[p.n].find(h=>h.row===a?.[0]&&h.line===a?.[1])
 p.hold=get(s.hold)||null;p.anchor=get(s.anchor)||null
 if((s.hold&&!p.hold)||(s.anchor&&!p.anchor)||p.anchor&&(!p.hold||p.anchor.row>p.hold.row))return
 if(p.hold){
  const q=p.hold
  const brace=get(s.brace)
  if(brace&&!brace.loose&&brace.row+1===q.row&&Math.abs(q.x-brace.x)<.66)p.brace=brace
  const hand=[-1,1].includes(s.hand)?s.hand:0
  if(q.loose&&Number.isFinite(s.strain))p.clock=Math.max(0,Math.min(looseLimit(p.n),s.strain))
  Object.assign(p,{mode:'cling',hand,x:q.x,y:q.y-1.43,z:q.z+.51,grip:Math.max(1,p.grip)})
 }else if(onTrail(s.n,s.walkX,s.walkZ)){p.x=s.walkX;p.z=s.walkZ}
 else if(p.n)p.z=landing(p.n)+2.15
 return p
}
export function forecast(data,now=Date.now()){
 const btc=data?.assets?.find(a=>a.symbol==='BTC'),age=now-Date.parse(btc?.providerUpdatedAt||data?.updatedAt)
 if(!Number.isFinite(age)||age>15*60000||age< -60000||!Number.isFinite(btc?.change24h)||data.stale)return {level:0,text:'Local conditions · Calm'}
 const v=btc.change24h,level=v<=-2?-1:v>=2?1:0
 return {level,text:'BTC 24h '+(v>0?'+':'')+v.toFixed(1)+'% · '+(level<0?'Gusts · faster grip drain':level?'Tailwind · faster recovery':'Calm')}
}
