// A display is five small choices within one expedition. Discovery flags and
// the rest of the pack never belong to the shared camp snapshot.
export const furniture={
 desk:['Field journal','Record player','Survey table'],
 rug:['Camp stripes','Sunset weave','Glacier diamonds'],
 lights:['Firelight','Aurora','Afterglow']
}
const count=mask=>(mask>>>0).toString(2).replaceAll('0','').length
export const finds=[
 ['Empty shelf','Choose a keepsake to display.',()=>true],
 ['Echo crystal','Restore the echo in a cave.',p=>!!p.caves],
 ['Konrad’s tiny TV','Meet Konrad at a campfire.',p=>!!(p.met&((1<<0)|(1<<11)))],
 ['Brass compass','Find three lookout flags.',p=>count(p.stamps)>=3],
 ['Rescue beacon','Complete a rescue for IcyEuro.',p=>!!p.rescues],
 ['Snow fox','Restore the echo in five caves.',p=>count(p.caves)>=5],
 ['Glass bull','Find 12 lookouts and finish 3 rescues.',p=>count(p.stamps)>=12&&count(p.rescues)>=3],
 ['Moon pearl','Skim the surface of a hidden lake.',p=>!!p.lakes],
 ['Closing bell','Open a Lost Exchange cache.',p=>!!p.outposts],
 ['Gilded antlers','Photograph rare wildlife.',p=>!!p.wildlife],
 ['Vault key','Open a secret vault.',p=>!!p.vaults],
 ['Floating summit','Open three vaults.',p=>count(p.vaults)>=3],
 ['Dawn owl','Open seven vaults.',p=>count(p.vaults)>=7]
]
export const cleared=p=>Math.min(21,Math.floor(p.n/50))
export function newFind(before,after){
 return finds.find(([, ,has])=>has(after)&&!has(before))?.[0]
}
export const found=p=>finds.filter(f=>f[2](p)).length-1
const bounds={desk:2,rug:2,lights:2,relic:finds.length-1,trophy:21}
export function selection(source){
 const pick={}
 for(const k of Object.keys(bounds)){
  const n=source?.[k]
  if(Number.isInteger(n)&&n>0&&n<=bounds[k])pick[k]=n
 }
 return pick
}
export function earned(p,source){
 const pick=selection(source)
 if(pick.trophy>cleared(p))delete pick.trophy
 if(pick.relic&&!finds[pick.relic][2](p))delete pick.relic
 return pick
}
export function validDisplay(p,camp){
 const allowed=camp?.tier===2?earned(p,camp):{}
 return Object.keys(bounds).every(k=>camp?.[k]===allowed[k])
}
