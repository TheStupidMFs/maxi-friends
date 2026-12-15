// Cached course outline. Marker positions are measured along the same racing
// line used by collisions, the start grid and lap timing.
export function raceMap(canvas,route){
 const ctx=canvas.getContext('2d'),outline=new Path2D()
 const xs=route.map.map(p=>p.x),ys=route.map.map(p=>-p.y)
 const left=Math.min(...xs),top=Math.min(...ys)
 const w=Math.max(...xs)-left,h=Math.max(...ys)-top
 const scale=180/Math.max(w,h)
 const point=s=>{
  const p=route.at(s)
  return [112+(p.x-left-w*.5)*scale,112+(p.z-top-h*.5)*scale]
 }
 for(let s=0;s<route.length;s+=2)outline.lineTo(...point(s))
 outline.closePath()
 const frame='#090824',dot=(s,r,c)=>{
  ctx.beginPath();ctx.arc(...point(s),r,0,2*Math.PI)
  ctx.fillStyle=c;ctx.fill();ctx.strokeStyle=frame;ctx.lineWidth=3;ctx.stroke()
 }
 let last=-1
 return run=>{
  if(run.time-last<.066)return
  last=run.time
  ctx.clearRect(0,0,224,224)
  ctx.strokeStyle='#0e082adb';ctx.lineWidth=18;ctx.stroke(outline)
  ctx.strokeStyle='#fffef0cf';ctx.lineWidth=6;ctx.stroke(outline)
  const [x,y]=point(0)
  ctx.fillStyle=frame;ctx.fillRect(x-12,y-6,24,12)
  ctx.fillStyle='white'
  for(let i=-2;i<2;i++)ctx.fillRect(x+i*6,y+(i%2?-6:0),6,6)
  for(const r of run.grid)if(r!==run.me&&!r.done&&!r.out)dot(r.s,7,'#61ebff')
  if(run.stampede)dot(run.herd,10,'#ff3659')
  dot(run.me.s,12,'#ffde17')
 }
}
