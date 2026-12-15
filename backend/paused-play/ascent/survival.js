// A private inventory per expedition. Costs are charged for movement only.
export const capacity=10
export const weight=b=>b.wood+b.berries+b.raw+b.meals
export const fresh=()=>({food:68,heat:65,wood:0,berries:0,raw:0,meals:0,taken:0,lit:false})
export function readPack(data){
 if(data===undefined)return fresh()
 if(!data||typeof data.lit!=='boolean')return null
 const {food,heat,wood,berries,raw,meals,taken,lit}=data
 if(![food,heat].every(x=>Number.isFinite(x)&&x>=0&&x<=100))return null
 if(![wood,berries,raw,meals,taken].every(x=>Number.isInteger(x)&&x>=0)||taken>15||wood+berries+raw+meals>capacity)return null
 return {food,heat,wood,berries,raw,meals,taken,lit}
}
export function effort(b,n,weather,units){
 b.food=Math.max(0,b.food-.12*units)
 b.heat=Math.max(0,b.heat-(.105+n*.00007)*(weather<0?1.4:weather>0?.8:1)*units)
}
export function recovery(b){
 return (b.food<=20?.73:1)*(b.heat<=20?.73:1)*(b.food>=80&&b.heat>=80?1.18:1)
}
export function advancePack(b){
 b.taken=0;b.lit=false
}
export const labels=['Firewood','Berries','Fishing pool','Game trail']
export const verbs=['Gather wood','Pick berries','Fish','Hunt']
export const amount=id=>id<2?2:1
// Depth d is relative to the ledge. Far sites are on the two wide side paths.
export function supplySites(n){
 if(n>=1050)return []
 if(!n)return [{id:0,x:-2.65,d:14.4},{id:1,x:2.65,d:14.4},{id:2,x:11,d:13.3},{id:3,x:-11,d:12.6}]
 if(n%10===0||n%50===25||n===3||n===6||n===9){
  const s=n%4<2?1:-1
  return [{id:0,x:-6.2,d:2.55},{id:1,x:6.2,d:2.55},{id:2,x:s*11.25,d:4.5},{id:3,x:-s*11.25,d:3.7}]
 }
 const side=n%2?1:-1
 return [{id:Math.floor(n/2)%2,x:side*5.65,d:2.47}]
}
export function available(p){
 return supplySites(p.n).filter(s=>!(p.pack.taken&(1<<s.id)))
}
export function nearest(p,depth){
 if(p.mode!=='walk'||p.air>.05)return
 return available(p).find(s=>Math.hypot(p.x-s.x,depth-s.d)<(s.id===2?2.5:2))
}
export function collect(p,depth,id){
 if(nearest(p,depth)?.id!==id)return false
 const b=p.pack
 if(weight(b)+amount(id)>capacity)return false
 b.taken|=1<<id
 b[id===0?'wood':id===1?'berries':'raw']+=amount(id)
 return true
}
export function usePack(p,action,shelter){
 const b=p.pack
 if(p.mode!=='walk')return false
 const fire=shelter||b.lit
 switch(action){
  case 'fire':
   if(fire||b.wood<2)return false
   b.lit=true;b.wood-=2;b.heat=100;break
  case 'warm':
   if(!fire||b.heat>=100)return false
   b.heat=100;break
  case 'cook':
   if(!fire||!b.raw)return false
   b.raw--;b.meals++;break
  case 'eat':
   if(!b.meals||b.food===100&&b.heat===100)return false
   b.meals--;b.food=Math.min(100,b.food+65);b.heat=Math.min(100,b.heat+30);break
  case 'snack':
   if(!b.berries||b.food>=100)return false
   b.berries--;b.food=Math.min(100,b.food+22);break
  case 'brew':
   if(!fire||b.berries<2||p.tea>=2)return false
   b.berries-=2;p.tea++;break
  default:
   if(!['wood','berries','raw','meals'].includes(action)||!b[action])return false
   b[action]--
 }
 return true
}
