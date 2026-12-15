// Cache the center lines of both streets and detours in one projection.
export function raceMap(canvas,route){
 const ctx=canvas.getContext('2d')
 const paths=[route,...route.branches]
 const points=paths.flatMap(b=>b.samples||route.map.map(p=>({x:p.x,z:-p.y})))
 const xs=points.map(p=>p.x),ys=points.map(p=>p.z)
 const left=Math.min(...xs),top=Math.min(...ys)
 const w=Math.max(...xs)-left,h=Math.max(...ys)-top
 const scale=188/Math.max(w,h)
 function point(s,b=route){
  const p=b.at(s)
  return [112+(p.x-left-w*.5)*scale,112+(p.z-top-h*.5)*scale]
 }
 const outlines=paths.map(b=>{
  const p=new Path2D()
  for(let s=b.start||0;s<=(b.end||route.length);s++)p.lineTo(...point(s,b))
  if(b===route)p.closePath()
  return p
 })
 const frame='#090824'
 function dot(s,r,c,path){
  ctx.beginPath();ctx.arc(...point(s,path),r,0,2*Math.PI)
  ctx.fillStyle=c;ctx.fill();ctx.strokeStyle=frame;ctx.lineWidth=3;ctx.stroke()
 }
 let last=-1
 return run=>{
  if(run.time-last<.066)return
  last=run.time
  ctx.clearRect(0,0,224,224)
  outlines.forEach((p,i)=>{
   ctx.strokeStyle='#0e082adb';ctx.lineWidth=14;ctx.stroke(p)
   ctx.strokeStyle=i?'#ffd32f':'#fffef0cf';ctx.lineWidth=i?4:6;ctx.stroke(p)
  })
  const [x,y]=point(0)
  ctx.fillStyle=frame;ctx.fillRect(x-12,y-6,24,12)
  ctx.fillStyle='white'
  for(let i=-2;i<2;i++)ctx.fillRect(x+i*6,y+(i%2?-6:0),6,6)
  for(const r of run.grid)if(r!==run.me&&!r.done&&!r.out)dot(r.s,7,'#61ebff',r.branch||route)
  if(run.stampede)dot(run.herd,10,'#ff3659')
  dot(run.me.s,12,'#ffde17',run.me.branch||route)
 }
}
