import {capacity,weight,labels,amount,available,collect,usePack,recovery} from './survival.js?v=peak10'
import {stop} from './lodge.js?v=peak7'
import {landing} from './climb.js?v=peak10'
const $=id=>document.getElementById(id)
const shape={
 wood:'M4 18L17 5M9 21L21 9M4 18a2 2 0 1 0 3-3 2 2 0 0 0-3 3M9 21a2 2 0 1 0 3-3 2 2 0 0 0-3 3M17 5l3 3M21 9l1 3-11 11',
 berries:'M5 15a4 4 0 1 0 0-.1M13 15a4 4 0 1 0 0-.1M13 12C11 4 8 4 5 4q-1 6 8 5 1-6 7-6',
 raw:'M6 12Q13 2 22 12Q13 22 6 12L2 16V8ZM17 11v1',
 meals:'M2 13h20q-1 8-10 8T2 13M7 9q-3-3 0-6M12 9q-3-3 0-6M17 9q-3-3 0-6'
}
const icon=k=>'<svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+shape[k]+'"/></svg>'
const names={wood:'Wood',berries:'Berries',raw:'Catch',meals:'Meals'}
const meter=(title,n)=>'<div><b>'+title+'</b> '+Math.floor(n)+'%<i><b style="width:'+n+'%"></b></i></div>'
const action=(key,text)=>'<button class="secondary" data-use="'+key+'">'+text+'</button>'
export function backpack({player,popup,close,tone,commit,reduced,weather,orient,stove=()=>false}){
 let target=null
 const depth=p=>p.z-landing(p.n)
 function tracked(){
  const p=player()
  if(target&&(target.n!==p.n||target.p!==p||p.pack.taken&(1<<target.id)))target=null
  return target
 }
 function open(note=''){
  const p=player(),b=p.pack,walk=p.mode==='walk',fire=stop(p.n)||stove()||b.lit
  const list=walk?available(p):[]
  const effects=recovery(b)
  const benefit=effects>1?'Well fed and warm · 18% faster grip recovery':effects<1?'Low reserves · Slower grip recovery':'Reach 80% on both for 18% faster grip recovery'
  const risk=weather()<0?'Gusts · 40% faster cooling':weather()>0?'Tailwind · 20% slower cooling':'Calm · Normal cooling'
  const next=Array.from({length:5},(_,i)=>p.n+i+1).find(n=>n<1050&&available({n,pack:{taken:0}}).length===4)
  popup('<div class="inventory"><small>'+p.n*20+' m · '+weight(b)+' / '+capacity+' slots</small><h2>Trail pack</h2>'+
    '<div class="reserves">'+meter('Food',b.food)+meter('Warmth',b.heat)+'</div>'+
    '<p class="packStatus" role="status">'+(note||benefit)+'</p>'+
    (weather()!==0?'<div class="weatherCost">'+risk+'</div>':'')+
    '<div class="stock">'+Object.keys(names).map(k=>'<div>'+icon(k)+'<b>'+b[k]+'</b>'+names[k]+'</div>').join('')+'</div>'+
    (walk?'<div class="recipes">'+
     (!fire&&b.wood>=2?action('fire','Light fire · 2 wood'):'')+
     (fire&&b.heat<100?action('warm','Warm up'):'')+
     (fire&&b.raw?action('cook','Cook a meal'):'')+
     (b.berries&&b.food<100?action('snack','Eat berry · +22 food'):'')+
     (b.meals&&(b.food<100||b.heat<100)?action('eat','Eat meal · +65'):'')+
     (fire&&b.berries>=2&&p.tea<2?action('brew','Brew tea · 2 berries'):'')+'</div>'+
     '<p>'+(fire?(stove()?'Cabin stove':b.lit?'Your fire':'Shelter fire')+' · Cook one catch per meal.': 'Gather 2 wood for a fire on this ledge. Shelters have a fire ready.')+'</p>':
     '<p>Eat, cook and rest when you reach a ledge.</p>')+
    (list.length?'<small>Find on this ledge</small><div class="recipes">'+list.map(s=>'<button data-find="'+s.id+'">'+(tracked()?.id===s.id?'Stop · ':'')+labels[s.id]+' · '+Math.ceil(Math.hypot(s.x-p.x,s.d-depth(p)))+' m</button>').join('')+'</div>':'')+
    '<button class="primary" id="packExit">Back to climb</button>'+
    '<details><summary>Trail conditions &amp; recipes</summary><p>'+risk+'. Climbing and walking use supplies. Resting and time offline cost nothing. Low food or warmth slows grip recovery on rest holds. At 80% each, recovery is 18% faster.</p><p>One catch makes a meal. Eating it adds 65 food and 30 warmth. Two berries make one tea for grip. Fire lasts until you climb to the next ledge.'+(next?' Next full supply stop at '+next*20+' m.':'')+'</p></details>'+
    (walk&&weight(b)?'<details '+(weight(b)>=9?'open':'')+'><summary>Make room</summary><div class="recipes">'+Object.keys(names).filter(k=>b[k]).map(k=>action(k,'Drop 1 · '+names[k])).join('')+'</div></details>':'')+'</div>')
  $('sheet').scrollTop=0
  $('packExit').onclick=close
  for(const btn of document.querySelectorAll('[data-find]'))btn.onclick=()=>{
   const s=list.find(s=>s.id===+btn.dataset.find)
   target=tracked()?.id===s.id?null:{...s,p,n:p.n}
   p.notice=0;close();orient(target)
  }
  for(const btn of document.querySelectorAll('[data-use]'))btn.onclick=()=>{
   if(!btn.isConnected||player()!==p)return
   const key=btn.dataset.use
   if(!usePack(p,key,stop(p.n)||stove()))return
   tone(key==='fire'?195:440,.21,700)
   const notes={cook:'Meal packed · +65 food and +30 warmth when eaten',brew:'Tea brewed · Use it on the wall',warm:'Warmth restored',fire:'Fire lit · Warmth restored'}
   open(notes[key]||(names[key]?'One item dropped':''))
   commit()
  }
 }
 function gather(s){
  const p=player(),id=s.id
  if(weight(p.pack)+amount(id)>capacity){open('Make room for '+amount(id)+' more slot'+(amount(id)>1?'s':''));return}
  function finish(){
   if(player()!==p||!collect(p,depth(p),id))return
   target=null
   if($('sheet').open)close()
   const msg=['+2 wood · Use Pack to light a fire','+2 berries · Eat or brew in Pack','Fish caught · Cook in Pack','Hunt complete · Cook in Pack'][id]
   p.flash=msg;p.notice=3.4
   tone(430,.27,880);commit()
  }
  if(id===2)fishing(finish)
  else if(id===3)hunt(finish)
  else finish()
 }
 function fishing(finish){
  popup('<div class="outingCard"><small>Fishing pool</small><h2>Wait for a bite.</h2><div class="pond"><i></i><b></b></div><p id="bite" role="status">Tap when the float dips and the water turns gold.</p><button id="reel" class="primary">Reel in</button><button id="skipFish">Back to trail</button></div>')
  const button=$('reel'),status=$('bite'),water=document.querySelector('.pond')
  let hooked=false,round=0
  function cast(){
   const run=++round
   hooked=false;water.classList.remove('bite')
   setTimeout(()=>{
    if(run!==round||!button.isConnected||!$('sheet').open)return
    if(document.hidden){cast();return}
    hooked=true;water.classList.add('bite');status.textContent='Bite! Reel in now.';tone(720,.22,930)
    setTimeout(()=>{
     if(run!==round||!button.isConnected||!$('sheet').open)return
     status.textContent='It got away. Watch the float…';cast()
    },reduced?2600:1450)
   },1200+Math.random()*2200)
  }
  button.onclick=()=>{
   if(hooked){round++;finish()}
   else{status.textContent='Too early. Wait for gold…';tone(230,.13,130);cast()}
  }
  $('skipFish').onclick=close
  cast()
 }
 function hunt(finish){
  popup('<div class="outingCard"><small>Game trail</small><h2>Follow the tracks.</h2><p id="huntHint" role="status">Start at the bottom. Find the split hoof print in each row.</p><div id="tracks"></div><button id="stopHunt">Back to trail</button></div>')
  const board=$('tracks')
  let row=0,col=Math.floor(Math.random()*3)
  for(let i=0;i<4;i++){
   const correct=col
   col=Math.max(0,Math.min(2,col+(Math.random()>.5?1:-1)))
   for(let j=0;j<3;j++){
    const button=document.createElement('button'),hoof=j===correct
    button.style.gridRow=4-i;button.style.gridColumn=j+1;button.disabled=i!==0
    button.innerHTML='<svg width="40" height="38" viewBox="0 0 40 38" fill="currentColor" aria-hidden="true"><g transform="rotate('+Math.floor(Math.random()*48-24)+' 20 19)">'+(hoof?
      '<ellipse cx="13" cy="19" rx="5" ry="13" transform="rotate(12 13 19)"/><ellipse cx="27" cy="19" rx="5" ry="13" transform="rotate(-12 27 19)"/>':
      '<ellipse cx="20" cy="24" rx="10" ry="8"/><circle cx="8" cy="14" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="25" cy="8" r="4"/><circle cx="32" cy="14" r="4"/>')+'</g></svg>'
    button.setAttribute('aria-label',hoof?'Split hoof':'Paw print')
    button.onclick=()=>{
     if(i!==row)return
     if(!hoof){
      tone(180,.13,110);$('huntHint').textContent='Paw print. Look for two long marks. Start again.'
      row=0;for(const b of board.children)b.classList.remove('found')
     }else{
      button.classList.add('found');tone(410+row*92,.16);row++
      if(row===4){finish();return}
      $('huntHint').textContent=row+' / 4 · Keep following the hoof prints.'
     }
     for(const b of board.children)b.disabled=Number(b.style.gridRow)!==4-row
    }
    board.append(button)
   }
  }
  $('stopHunt').onclick=close
 }
 return {open,gather,tracked}
}
