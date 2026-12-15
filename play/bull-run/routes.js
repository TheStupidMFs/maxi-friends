// Progress stays in lap coordinates on both roads. Each branch is sampled at
// equal arc lengths so steering, chase camera, pickups and map agree in bends.
const choices={
 ny:[
  ['sky','Skyline Express',64,260,-1,13,[[-23,-111],[-5,-157],[55,-173],[115,-155],[139,-121]]],
  ['rail','Ghost Station',548,787,1,5,[[140,113],[111,105],[68,112],[32,102]]]
 ],
 la:[
  ['hills','Canyon Run',94,283,1,17,[[8,-134],[-17,-159],[-70,-169],[-116,-151],[-153,-112]]],
  ['set','Studio 09',502,694,-1,6,[[-97,121],[-68,111],[-43,120],[-12,116]]]
 ]
}
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
export function branches(track){
 return choices[track.key].map(([id,name,start,end,side,height,interior])=>{
  const entry=side*4.85,span=end-start
  const a=track.at(start,entry),b=track.at(end,entry)
  const extend=(p,t)=>[p.x+t*Math.sin(p.a),p.z-t*Math.cos(p.a)]
  const knots=[extend(a,0),...interior,extend(b,0)]
  const tangent=(p,q,dir)=>{
   const dist=Math.hypot(p.x-q[0],p.z-q[1])
   return [q[0]+dir*2*dist*Math.sin(p.a),q[1]-dir*2*dist*Math.cos(p.a)]
  }
  knots.unshift(tangent(a,interior[0],-1))
  knots.push(tangent(b,interior.at(-1),1))
  const pts=[]
  let length=0
  for(let i=1;i<knots.length-2;i++)for(let j=0;j<=80;j++){
   if(i>1&&!j)continue
   const u=j/80
   const axis=k=>{
    const [w,x,y,z]=knots.slice(i-1,i+3).map(p=>p[k])
    return x+.5*u*(y-w+u*(2*w-5*x+4*y-z+u*(3*(x-y)+z-w)))
   }
   const x=axis(0),z=axis(1),prev=pts.at(-1)
   if(prev)length+=Math.hypot(x-prev.x,z-prev.z)
   pts.push({x,z,length})
  }
  let n=1
  const samples=[]
  for(let i=0;i<=span*2;i++){
   const d=i/2,s=d+start,l=d*length/span
   while(n<pts.length-1&&pts[n].length<l)n++
   const p=pts[n-1],q=pts[n],u=(l-p.length)/(q.length-p.length)
   const edge=Math.min(d,span-d),mix=smooth(edge/33)
   const rise=smooth(edge/49),wave=Math.sin(d/span*Math.PI*4)
   const y=.045+rise*(height+wave*(id==='hills'?3.1:id==='sky'?1.5:.5))
   samples.push({x:p.x+(q.x-p.x)*u,z:p.z+(q.z-p.z)*u,y,width:2.72+2.65*mix,s})
  }
  const around=(i,n)=>samples[Math.min(samples.length-1,Math.max(0,i+n))]
  samples.forEach((p,i)=>{
   const l=around(i,-3),r=around(i,3)
   p.a=Math.atan2(r.x-l.x,l.z-r.z)
   p.pitch=Math.atan2(r.y-l.y,Math.hypot(r.x-l.x,r.z-l.z))
  })
  samples[0].a=a.a;samples.at(-1).a=b.a
  samples.forEach((p,i)=>{
   const l=around(i,-5),r=around(i,5)
   p.k=angle(l.a,r.a)/Math.max(1,Math.hypot(r.x-l.x,r.z-l.z))
  })
  function at(s,x=0){
   const d=s-Math.floor(s/track.length)*track.length
   if(d<start-1e-7||d>end+1e-7)return {...track.at(s,x+entry),width:2.72,y:0,pitch:0}
   const f=Math.max(0,Math.min(span,d-start))*2,i=Math.floor(f),p=samples[i],q=samples[i+1]||p,t=f-i
   const yaw=p.a+angle(p.a,q.a)*t
   return {x:p.x+(q.x-p.x)*t+Math.cos(yaw)*x,z:p.z+(q.z-p.z)*t+Math.sin(yaw)*x,
    y:p.y+(q.y-p.y)*t,a:yaw,k:p.k+(q.k-p.k)*t,width:p.width+(q.width-p.width)*t,pitch:p.pitch+(q.pitch-p.pitch)*t}
  }
  const stars=[.24,.52,.77].map((v,i)=>({s:start+v*span,x:[-2.35,2.4,-1.7][i]*side,bit:1<<i}))
  return {id,name,side,start,end,entry,at,stars,length,samples}
 })
}
export function nearBranch(track,x,z,padding){
 return track.branches.some(b=>b.samples.some((p,i)=>i%6===0&&(p.x-x)**2+(p.z-z)**2<(p.width+padding)**2))
}
