import {routes,start,peak,landing} from './climb.js?v=peak2'
const key=q=>q?[q.row,q.line]:null
export function snapshot(p,camp){
 if(p.mode==='summit')return null
 const hold=p.mode==='fall'?p.anchor:p.mode==='reach'?p.prev:p.hold
 return {n:p.n,stamps:p.stamps,hold:key(hold),anchor:key(p.anchor),bolts:p.bolts,grip:p.grip,
  steps:p.steps,time:p.time,falls:p.falls,clips:p.clips,best:p.best,camp:{...camp}}
}
export function restore(s){
 if(!s||!Number.isInteger(s.n)||!routes[s.n])return
 const p=start(s.n)
 if(Number.isInteger(s.stamps))p.stamps=s.stamps&7
 for(const k of ['steps','time','falls','clips','best','bolts','grip']){
  if(!Number.isFinite(s[k])||s[k]<0)return
  p[k]=s[k]
 }
 if(p.best>peak||p.bolts>2||p.grip>100||!Number.isInteger(p.bolts))return
 const get=a=>routes[p.n].find(h=>h.row===a?.[0]&&h.line===a?.[1])
 p.hold=get(s.hold)||null;p.anchor=get(s.anchor)||null
 if((s.hold&&!p.hold)||(s.anchor&&!p.anchor)||p.anchor&&(!p.hold||p.anchor.row>p.hold.row))return
 if(p.hold){
  const q=p.hold
  Object.assign(p,{mode:'cling',hand:1,x:q.x,y:q.y-1.43,z:q.z+.51,grip:Math.max(1,p.grip)})
 }else if(p.n)p.z=landing(p.n)+2.15
 return p
}
export function forecast(data,now=Date.now()){
 const btc=data?.assets?.find(a=>a.symbol==='BTC'),age=now-Date.parse(btc?.providerUpdatedAt||data?.updatedAt)
 if(!Number.isFinite(age)||age>15*60000||age< -60000||!Number.isFinite(btc?.change24h)||data.stale)return {level:0,text:'Local conditions · Calm'}
 const v=btc.change24h,level=v<=-2?-1:v>=2?1:0
 return {level,text:'BTC 24h '+(v>0?'+':'')+v.toFixed(1)+'% · '+(level<0?'Gusts · faster grip drain':level?'Tailwind · faster recovery':'Calm')}
}
