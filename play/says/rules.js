// Shared by practice and the room worker. Only the worker advances online games.
export const moves=['Jump','Duck','Wave','Spin']
export const capacity=16
const alive=g=>g.seats.filter(s=>s.lives>0&&!s.left)
export function newGame(slots,now,practice=false){
 return {seats:slots.map(slot=>({slot,lives:3,points:0,streak:0,active:0,correct:0})),
  practice,phase:'count',until:now+3100,number:0,limit:practice?10:Math.max(12,slots.length),
  caller:-1,lastFake:false,allowFake:false,winners:[]}
}
function lock(g,move,real,now){
 g.pending={move,real}
 g.phase='armed';g.until=now+720
}
export function input(g,slot,m,now){
 if(!g||now>=g.until||m.number!==g.number||!Number.isInteger(m.move)||!moves[m.move])return false
 const seat=alive(g).find(s=>s.slot===slot)
 if(!seat)return false
 if(g.phase==='pick'&&slot===g.caller&&m.type==='call'&&typeof m.real==='boolean'&&(m.real||g.allowFake)){
  seat.active++;g.manual=true
  lock(g,m.move,m.real,now)
  return true
 }
 if(g.phase!=='act'||m.type!=='answer'||slot===g.caller||seat.move!=null)return false
 seat.move=m.move;seat.active++
 seat.bonus=Math.round(40*Math.min(1,(g.until-now)/g.duration))
 return true
}
function judge(g){
 const runners=alive(g).filter(s=>s.slot!==g.caller)
 let missed=0
 for(const s of runners){
  s.ok=g.real?s.move===g.move:s.move==null
  if(s.ok){
   s.correct++;s.streak++
   s.delta=(100+(s.bonus||0))*(s.streak>=3?2:1)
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
    delete s.move;delete s.ok;delete s.bonus;delete s.delta
   }
   g.number++;g.manual=false
   g.caller=g.practice?-1:(players.find(s=>s.slot>g.caller)||players[0]).slot
   g.allowFake=!g.lastFake
   g.phase='pick';g.until=now+(g.practice?450:4200)
   break
  }
  case 'pick':{
   const real=g.practice&&g.number<=2?g.number===1:!g.lastFake&&random()<.38?false:true
   lock(g,Math.floor(random()*moves.length),real,now)
   break
  }
  case 'armed':
   g.phase='act';g.real=g.pending.real;g.move=g.pending.move;g.lastFake=!g.real
   delete g.pending
   g.duration=Math.max(1150,2450-(g.number-1)*125)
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
 return {number:g.number,limit:g.limit,caller:g.caller,phase:g.phase,allowFake:g.allowFake,
  winners:g.winners,duration:g.duration,...(cue?{move:g.move,real:g.real}:{}),
  ...(reveal?{missed:g.missed,manual:g.manual}:{}),
  seats:g.seats.map(({slot,lives,streak,points,left,ok,move,delta})=>({
   slot,lives,streak,points,left,...(reveal?{ok,move,delta}:{})
  }))}
}
