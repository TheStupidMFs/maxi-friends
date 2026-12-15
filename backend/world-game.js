export {startRound,advance} from './paused-play/circuit.js'
export function finishRound(r){
 const [a,b]=r.game.scores,win=a===b?-1:a>b?0:1
 if(win>=0)r.wins[win]++
 r.players.forEach((p,i)=>{
  if(p?.ws&&p.active>=1.5){p.xp+=10+((i>>1)===win?5:0);p.rounds++}
 })
 r.phase=r.round===(r.gp?12:r.racing?9:6)?'end':'break'
 r.until=Date.now()+(r.phase==='end'?90000:9500)
}
