import {capacity,newGame,input,advanceGame,snapshot} from './paused-play/says/rules.js'
export function stage(r){
 r.says=true;r.gp=r.racing=false
 r.players=Array(capacity).fill(null)
 r.roster=Array(capacity).fill(0)
}
export function startShow(r,now){
 r.show=newGame(r.players.filter(Boolean).map(p=>p.slot),now)
 r.phase='count';r.until=r.show.until
}
export function showMessage(r,p,m,now,send,update){
 if(m.type==='listen'){
  p.listening=m.on===true
  return
 }
 // The caller has the floor during a round. No voice reaches observers.
 if(m.type==='audio'){
  if(!p.listening||!['lobby','end'].includes(r.phase)&&r.show?.caller!==p.slot)return
  if(now-(p.audio||0)<55||typeof m.data!=='string'||!(/^[A-Za-z0-9+/]{1366}==$/.test(m.data)))return
  p.audio=now
  for(const q of r.players)if(q?.ws&&q!==p&&q.listening&&q.expires>now)send(q.ws,{type:'audio',id:p.id,data:m.data})
  return
 }
 if(r.phase!=='play'||!input(r.show,p.slot,m,now))return
 if(m.type==='call'){r.until=r.show.until;update(r)}
 else send(p.ws,{type:'ack',number:r.show.number,step:m.step??0,move:m.move})
}
export function stepShow(r,now){
 const g=r.show
 for(const s of g.seats)if(!r.players[s.slot])s.left=true
 if(!advanceGame(g,now))return false
 r.until=g.until;r.phase=g.phase==='end'?'end':'play';r.round=g.number
 if(r.phase==='end'){
  const played=g.seats.filter(s=>!s.left&&s.active>=3&&r.players[s.slot]?.ws)
  if(played.length>=2)for(const s of played){
   const p=r.players[s.slot]
   p.rounds=s.active;p.won=g.winners.includes(s.slot)
   p.xp=Math.min(45,3*s.active+s.correct+(p.won?5:0))
  }
 }
 return true
}
export function showState(r){
 return r.says?{says:true,show:r.show?snapshot(r.show):null}:{}
}
