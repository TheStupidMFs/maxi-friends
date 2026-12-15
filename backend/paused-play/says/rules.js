// Shared by practice and the room worker. Only the worker advances online games.
export const moves=['Jump','Duck','Wave','Spin']
export const capacity=16
const alive=g=>g.seats.filter(s=>s.lives>0&&!s.left)
export function newGame(slots,now,practice=false,tutorial=practice){
 return {seats:slots.map(slot=>({slot,lives:3,points:0,streak:0,active:0,correct:0})),
  practice,phase:'count',until:now+3100,number:0,limit:practice?10:Math.max(12,slots.length),
  caller:-1,tutorial,fakes:0,allowFake:false,winners:[],deck:[]}
}
const valid=i=>Number.isInteger(i)&&i>=0&&i<moves.length
// A short shuffled deck guarantees variety without broadcasting the next rule.
function drawRule(g,random){
 if(g.number<=(g.tutorial?2:1))return 'single'
 if(!g.deck.length){
  g.deck=['double','memory','reverse','rush']
  if(g.number>=6)g.deck.push('triple')
 }
 const choices=g.deck.filter(k=>k!==g.rule)
 const card=choices[Math.floor(random()*choices.length)]||g.deck[0]
 g.deck.splice(g.deck.indexOf(card),1)
 return card
}
export function required(g){
 return g.rule==='reverse'?[...g.sequence].reverse():g.sequence
}
function lock(g,sequence,real,now){
 g.pending={sequence,real}
 g.phase='armed';g.until=now+g.lead
}
export function input(g,slot,m,now){
 if(!g||now>=g.until||m.number!==g.number||!valid(m.move))return false
 const seat=alive(g).find(s=>s.slot===slot)
 if(!seat)return false
 if(g.phase==='pick'&&slot===g.caller&&m.type==='call'&&typeof m.real==='boolean'&&(m.real||g.allowFake)){
  const seq=m.sequence??[m.move]
  if(!Array.isArray(seq)||seq.length!==g.size||m.move!==seq[0]||!seq.every(valid))return false
  seat.active++;g.manual=true
  lock(g,[...seq],m.real,now)
  return true
 }
 if(g.phase!=='act'||m.type!=='answer'||slot===g.caller)return false
 const step=seat.answers?.length||0
 if((m.step??0)!==step||step>=g.size)return false
 if(step===0){seat.move=m.move;seat.active++;seat.answers=[]}
 seat.answers.push(m.move)
 seat.bonus=Math.round(40*Math.min(1,(g.until-now)/g.duration))
 return true
}
function judge(g){
 const runners=alive(g).filter(s=>s.slot!==g.caller)
 let missed=0
 for(const s of runners){
  s.ok=g.real?required(g).every((n,i)=>s.answers?.[i]===n):s.move==null
  if(s.ok){
   s.correct++;s.streak++
   s.delta=(100+(g.real?(g.size-1)*35:0)+(s.bonus||0))*(s.streak>=3?2:1)
   s.points+=s.delta
  }else{
   missed++;s.streak=0;s.lives--
  }
 }
 const host=g.seats.find(s=>s.slot===g.caller)
 if(host&&!host.left){
  if(g.manual){
   host.delta=50+Math.round(90*missed/Math.max(1,runners.length))
   host.points+=host.delta
  }else{host.lives=Math.max(0,host.lives-1);host.streak=0}
 }
 g.missed=missed
}
export function standings(g){
 return [...g.seats].sort((a,b)=>Number(!!a.left)-Number(!!b.left)||b.lives-a.lives||b.points-a.points||a.slot-b.slot)
}
function finish(g,now){
 g.phase='end';g.until=now+90000
 const best=standings(g)[0]
 g.winners=g.seats.filter(s=>!s.left&&s.lives===best.lives&&s.points===best.points).map(s=>s.slot)
}
export function advanceGame(g,now,random=Math.random){
 if(g.phase==='end'||now<g.until)return false
 const players=alive(g)
 if(players.length<2||g.practice&&!players.some(s=>s.slot===0)){
  finish(g,now);return true
 }
 switch(g.phase){
  case 'count':
  case 'reveal':{
   if(g.number===g.limit){finish(g,now);break}
   for(const s of g.seats){
    delete s.move;delete s.ok;delete s.bonus;delete s.delta;delete s.answers
   }
   g.number++;g.manual=false
   g.rule=drawRule(g,random)
   const advanced=g.number>=8&&['memory','reverse'].includes(g.rule)&&random()<.6
   if(g.rule==='single'||g.rule==='rush')g.size=1
   else g.size=g.rule==='triple'||advanced?3:2
   g.lead=g.rule==='single'?550+Math.floor(430*random()):1100
   g.pickTime=4200+600*(g.size-1)
   g.caller=g.practice?-1:(players.find(s=>s.slot>g.caller)||players[0]).slot
   g.allowFake=g.fakes<2
   g.phase='pick';g.until=now+(g.practice?320:g.pickTime)
   break
  }
  case 'pick':{
   const real=g.tutorial&&g.number<=2?g.number===1:!g.allowFake||random()>=.36
   const seq=[]
   for(let i=0;i<g.size;i++){
    const move=Math.floor(random()*moves.length)
    seq.push(move===seq.at(-1)?(move+1)%moves.length:move)
   }
   lock(g,seq,real,now)
   break
  }
  case 'armed':
   if(g.rule==='memory'){
    g.phase='study';g.duration=g.size===2?1700:2250;g.until=now+g.duration
    break
   }
   // Non-memory calls go directly to the response window.
  case 'study':
   g.phase='act';g.real=g.pending.real;g.sequence=g.pending.sequence;g.move=g.sequence[0]
   g.decoy=g.number<3?'':['MAXI asks','Market says',''][Math.floor(3*random())]
   g.fakes=g.real?0:g.fakes+1
   delete g.pending
   g.duration=g.rule==='rush'?Math.max(1100,1500-35*g.number):
    Math.max(1300,2350-(g.number-1)*125)+(g.size-1)*590+(['memory','reverse'].includes(g.rule)?400:0)
   g.until=now+g.duration
   break
  case 'act':
   judge(g);g.phase='reveal';g.until=now+1530
   break
 }
 return true
}
// Never expose the caller's selection before the cue, or other players' inputs
// before scoring. Spectators receive the exact same delayed reveal.
export function snapshot(g){
 const reveal=g.phase==='reveal'||g.phase==='end'
 const cue=g.phase==='act'||g.phase==='reveal'
 const visible=cue&&(g.rule!=='memory'||reveal)
 return {number:g.number,limit:g.limit,rule:g.rule,tutorial:g.tutorial,caller:g.caller,size:g.size,pickTime:g.pickTime,phase:g.phase,allowFake:g.allowFake,
  winners:g.winners,duration:g.duration,...(cue?{real:g.real,decoy:g.decoy}:{}),
  ...(g.phase==='study'?{sequence:g.pending.sequence}:visible?{sequence:g.sequence,move:g.move}:{}),
  ...(reveal?{missed:g.missed,manual:g.manual}:{}),
  seats:g.seats.map(({slot,lives,streak,points,left,ok,move,delta,answers})=>({
   slot,lives,streak,points,left,...(reveal?{ok,move,delta,answers}:{})
  }))}
}
