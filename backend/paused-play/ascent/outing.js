import {completed,sites,sealCode,seals,hints,prices,byPrice,finishStop} from './backcountry.js?v=peak13'
import {newFind} from './collection.js?v=peak13'
import {atSite} from './landmarks.js?v=peak13'
const $=id=>document.getElementById(id)
const payouts=['Up to 35 warmth and one hot tea','Emergency rations · Up to 45 food','Field photo saved · Up to 20 warmth','Food and warmth restored']
const narrative=['Ripples part around a mark etched in blue stone.','The last closing bell rang years ago. There’s still a ration tin behind the board.','The outline of a seal appears in the tracks.','Behind the last door, a kettle is still warm.']
const sealText=(p,s)=>sites[s.stage].slice(0,3).map((spot,i)=>completed(p,spot)||completed(p,sites[s.stage][3])?seals[sealCode(s.stage)[i]]:'?')
const glyphs=['☀','≈','▲','☾']
export function outings({player,land,renderer,reduced,enter,leave,popup,close,commit,tone}){
 let spot,elapsed,ready,hits,live=false,browsing=false
 const status=$('missionText'),panel=$('fieldTools')
 function button(label,action,id){
  const b=document.createElement('button')
  b.textContent=label;b.type='button';b.onclick=action
  if(id)b.id=id
  panel.append(b)
  return b
 }
 function stop(){
  live=false;browsing=false
  $('outing').classList.remove('detour')
  panel.removeAttribute('data-kind')
  status.classList.remove('lit')
 }
 function report(s,item){
  const p=player(),next=sites[s.stage][s.i+1]
  popup('<div class="trailResult"><small>'+s.n*20+' m · '+s.name+'</small><h2>'+(s.i===3?'Vault opened':s.i===2?'Photo logged':'Seal found')+'</h2>'+
   '<p>'+narrative[s.i]+'</p><div class="sealRow">'+sealText(p,s).map((a,i)=>'<b class="'+(s.i===i?'latest':'')+'">'+a+'</b>').join('')+'</div>'+
   (item?'<p class="earnedFind">Cabin find · '+item+'</p>':'')+
   '<p>'+(item!==undefined?payouts[s.i]:'Already recorded in Camp · Side trails')+'</p>'+
   (next?'<p>Next · '+next.name+' at '+next.n*20+' m on the '+(next.side>0?'right':'left')+'</p>':'')+
   '<button class="primary" id="returnTrail">Back to climb</button></div>')
  $('returnTrail').onclick=close
 }
 function win(){
  const p=player(),s=spot,before={...p}
  if(!live||!atSite(p,s)||!finishStop(p,s))return
  const item=newFind(before,p)
  leave();commit();tone(485,.4,995);report(s,item||'')
 }
 function timed(){
  const photo=spot.i===2
  const b=button(photo?'Take photo':'Skim the water',()=>{
   if(!live)return
   if(ready){win();return}
   tone(155,.12,132)
   status.textContent=photo?'Wait until it looks at you.':'Wait for the rings to meet.'
  },'capture')
  b.className='primary'
 }
 function sequence(){
  const s=spot,p=player(),vault=s.i===3
  const answer=vault?sealCode(s.stage):byPrice(s.stage)
  const entries=vault?[0,1,2,3]:prices(s.stage)
  const clue=sealText(p,s)
  const prompt=vault?clue.join('  ·  '):'Tap the prices from lowest to highest.'
  const row=document.createElement('div');row.className='trailKeys';panel.append(row)
  const picked=[]
  function press(v,b){
   if(!live||hits>=3)return
   picked.push(v);hits++
   if(!vault)b.disabled=true
   tone(390+80*hits,.14,530)
   status.textContent=picked.map(k=>vault?seals[k]:k).join('  ·  ')+('  ·  –').repeat(3-hits)
   if(hits<3)return
   if(answer.every((a,i)=>picked[i]===a)){win();return}
   hits=0;picked.length=0
   for(const b of row.children)b.disabled=false
   status.textContent='Try again · '+prompt
  }
  for(const v of entries){
   const b=document.createElement('button')
   b.innerHTML=vault?'<strong>'+glyphs[v]+'</strong>'+seals[v]:String(v)
   b.onclick=()=>press(v,b);row.append(b)
  }
  status.textContent=prompt
  if(vault){
   const guide=document.createElement('div')
   guide.className='carvings'
   guide.textContent=clue.includes('?')?'Carvings · '+clue.map((v,i)=>v==='?'?hints[answer[i]]:v).join(' / '):'Match the three seals in order.'
   panel.prepend(guide)
  }
 }
 function open(s){
  const p=player()
  if(!atSite(p,s))return
  if(completed(p,s)){report(s);return}
  enter()
  spot=s;elapsed=hits=0;ready=null;live=true
  $('outing').classList.add('detour')
  $('missionTitle').textContent=s.name+' · '+s.n*20+' m'
  delete status.dataset.lit;delete status.dataset.demo
  status.textContent=''
  panel.replaceChildren();panel.dataset.kind=s.key
  if(s.i===0||s.i===2)timed()
  else sequence()
 }
 // Recreate the wildlife sightings from saved flags. No camera permission
 // or image uploads, and the journal works across devices.
 function album(){
  const p=player(),book=sites.map(row=>row[2]).filter(s=>completed(p,s))
  if(!book.length)return
  enter()
  browsing=live=true
  $('outing').classList.add('detour')
  panel.replaceChildren();panel.dataset.kind='album'
  let index=book.length-1
  function view(step){
   index=(index+step+book.length)%book.length
   spot=book[index]
   $('missionTitle').textContent='Wildlife journal · '+(index+1)+' / '+book.length
   status.textContent=spot.name+' · '+(spot.n*20).toLocaleString('en-US')+' m'
  }
  if(book.length>1){
   button('Previous',()=>view(-1))
   button('Next',()=>view(1))
  }
  view(0)
 }
 function draw(dt,w,h){
  if(!live)return
  if(browsing){land.render(renderer,spot,w,h,0,.94,false);return}
  elapsed+=dt
  const photo=spot.i===2,phase=(1-Math.cos(elapsed*(reduced?1.22:1.97)))*.5
  const ok=photo?phase>.78:Math.abs(phase-.5)<(reduced?.29:.204)
  if((photo||spot.i===0)&&ok!==ready){
   ready=ok
   status.textContent=ok?(photo?'Looking your way · Snap!':'Rings aligned · Tap now!'):(photo?'Wait for eye contact.':'Tap when the ripples meet the white ring.')
   status.classList.toggle('lit',ok)
   $('capture').classList.toggle('lit',ok)
   if(ok)tone(658,.17,790)
  }
  land.render(renderer,spot,w,h,reduced?0:elapsed,phase,ok)
 }
 return {open,album,draw,stop}
}
