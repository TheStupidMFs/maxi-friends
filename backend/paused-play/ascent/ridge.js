// Each stage has a trailhead, a rescue two ledges higher, and one cavern.
// Offset the marks within each kilometre, away from shelters and visitors.
export const routes5=Array.from({length:21},(_,i)=>{
 const n=i*50
 return {stage:i,cave:n+[2,14,27,36,42,18,33][i%7],call:n+[5,21,32,11,44][i%5],side:i%2?-1:1}
})
export const zone=p=>routes5[Math.floor(p.n/50)]
export const tally=mask=>(mask>>>0).toString(2).replaceAll('0','').length
export function feature(p){
 const a=zone(p)
 if(!a||p.mode!=='walk')return ''
 if(p.n===a.cave&&!(p.caves&(1<<a.stage)))return Math.abs(p.x-a.side*3.1)<1.45?'cave':'fox'
 if(p.rescues&(1<<a.stage))return ''
 if(p.n===a.call)return p.mission===a.stage?'climb':'beacon'
 if(p.n===a.call+2&&p.mission===a.stage)return 'rescue'
 return ''
}
export function progress(p,action){
 const kind=feature(p),a=zone(p)
 if(kind!==action||!['beacon','cave','rescue'].includes(kind))return false
 if(kind==='beacon')p.mission=a.stage
 if(kind==='cave'){p.caves|=1<<a.stage;p.tea=2}
 if(kind==='rescue'){p.rescues|=1<<a.stage;p.mission=-1;p.tea=2}
 return true
}
export function front(p,market){
 if(p.n<1||!zone(p))return {level:market,force:0,warning:'',seconds:0}
 const period=market<0?142:market>0?210:175
 const phase=(p.time+Math.floor(p.n/50)*29)%period
 const t=phase-period+28
 const seconds=Math.ceil(28-t)
 if(t<0)return {level:market,force:0,seconds,warning:t>=-15?'Storm in '+Math.ceil(-t)+'s':''}
 return {level:-1,seconds,force:Math.min(1,t/4,(28-t)/5),warning:'Storm · '+seconds+'s'}
}
