// One traversal per region. The first four stops start close together to
// teach the loop. All later routes use the broad, 200 m rest terraces.
export const records=['lakes','outposts','wildlife','vaults']
export const offsets=stage=>stage?[0,10,20,30]:[0,3,6,9]
export const count=bits=>(bits>>>0).toString(2).replaceAll('0','').length
export const completed=(p,s)=>!!(p[s.key]&(1<<s.stage))
export const seals=['Sun','Wave','Peak','Moon']
export const hints=['Rises at dawn','Breaks on the shore','Highest point','Lights the night']
export function sealCode(stage){
 // Index the 24 permutations without repeating a symbol within one vault.
 const k=stage*7%24,deck=[0,1,2,3]
 return [deck.splice(Math.floor(k/6),1)[0],deck.splice(Math.floor(k/2)%3,1)[0],deck[k%2]]
}
export const animals=['Ivory stag','Copper ram','Midnight stag']
export const sites=Array.from({length:21},(_,stage)=>offsets(stage).map((offset,i)=>{
 const side=(stage+i)%2?1:-1
 return {n:stage*50+offset,stage,i,key:records[i],side,
  name:['Mirror Lake','Lost Exchange',animals[stage%3],'The Hollow'][i],
  action:['Skim lake','Open cache','Take photo','Enter vault'][i]}
}))
const indexed=new Map(sites.flat().map(s=>[s.n,s]))
export const stopAt=n=>indexed.get(n)
export const trailRecord=p=>Object.fromEntries(records.filter(k=>p[k]).map(k=>[k,p[k]]))
export function validRecord(p){
 // Replaying the final stage keeps sightings from the previous summit.
 const region=Math.min(20,Math.floor(p.n/50))
 return records.every((k,i)=>{
  const n=region+Number(region===20||sites[region][i].n<=p.n)
  return p[k]===undefined||Number.isInteger(p[k])&&p[k]>=0&&p[k]<(1<<n)
 })
}
export function finishStop(p,s){
 if(!s||p.mode!=='walk'||p.n!==s.n||completed(p,s))return false
 p[s.key]=(p[s.key]||0)|(1<<s.stage)
 if(s.i===0){p.tea=Math.min(2,p.tea+1);p.pack.heat=Math.min(100,p.pack.heat+35)}
 if(s.i===1)p.pack.food=Math.min(100,p.pack.food+45)
 if(s.i===2)p.pack.heat=Math.min(100,p.pack.heat+20)
 if(s.i===3){p.pack.food=p.pack.heat=100}
 return true
}
export function prices(stage){
 const a=10+(stage*11)%31,b=a+6+stage%7,c=b+10+(stage*7)%9
 return [[b,a,c],[c,b,a],[b,c,a],[c,a,b],[a,c,b]][stage%5]
}
export const byPrice=stage=>prices(stage).sort((a,b)=>a-b)
const tally=(mask,label)=>count(mask)+' '+label+(count(mask)===1?'':'s')
export function fieldBook(p){
 const stage=Math.min(20,Math.floor(p.n/50)),code=sealCode(stage)
 const pages=sites[stage].map(s=>{
  const done=completed(p,s)
  const clue=s.i===3?(done?'Opened':'Vault'):done?seals[code[s.i]]:'?'
  const path=s.n===p.n?'Here':s.n<p.n?'Passed':s.n*20+' m'
  return '<div><b>'+s.name+'</b><span>'+path+' · '+(s.side===1?'Right':'Left')+'</span><strong>'+clue+'</strong></div>'
 }).join('')
 return '<details class="routes"><summary>Side trails · '+count(p.vaults)+'/21 vaults</summary><p>Region '+(stage+1)+' · Follow the teal stones beyond camp. Read seals in this order to open the vault. Missed a stop? Read its carving inside.</p>'+pages+
  '<p>'+tally(p.lakes,'lake')+' · '+tally(p.outposts,'outpost')+' · '+tally(p.wildlife,'photo')+'</p>'+
  (p.wildlife?'<button class="secondary" id="fieldAlbum">Wildlife journal</button>':'')+'</details>'
}
