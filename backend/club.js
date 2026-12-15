// HQ parties live on the same short-lived, authenticated sockets as the lobby.
// No public list of members or private room codes is stored outside the party.
import {stage} from './says.js'
export const clubSpace=s=>s==='maxi-club'||s==='maxi-terrace'
const send=(p,m)=>{try{p.ws.send(JSON.stringify(m))}catch{}}
const note=(p,text)=>send(p,{type:'notice',text})
const games=['circuit','gp','race','says']
function sync(team){
 const ids=team.members.map(m=>m.id)
 for(const p of team.members)send(p,{type:'crew',ids,game:team.game,ready:team.members.filter(m=>m.confirmed).map(m=>m.id)})
}
function reset(team){
 for(const m of team.members)m.confirmed=false
 sync(team)
}
export function leaveCrew(p){
 const team=p?.team
 if(!team)return
 team.members=team.members.filter(m=>m!==p)
 p.team=null;p.confirmed=false
 send(p,{type:'crew',ids:[]})
 reset(team)
}
export function clubAction(plaza,p,m,now){
 const team=p.team,leader=team?.members[0]===p
 if(m.type==='createCrew'&&!team&&!p.offer){
  p.team={game:games.includes(m.game)?m.game:'circuit',members:[p]}
  return reset(p.team)
 }
 if(m.type==='leaveCrew'){
  plaza.cancel(p,plaza.people.get(p.offer?.other))
  return leaveCrew(p)
 }
 if(m.type==='choose'&&leader&&games.includes(m.game)&&m.game!==team.game){
  team.game=m.game
  return reset(team)
 }
 if(m.type==='confirm'&&team&&m.game===team.game&&team.members.length>1){
  p.confirmed=m.on===true
  return sync(team)
 }
 if(m.type==='launch'&&leader){
  const members=team.members
  if(members.length<2||m.game!==team.game||!members.every(a=>a.confirmed&&a.expires>now&&members.every(b=>a===b||plaza.pair(a.id,b.id))))return note(p,'Everyone needs to ready up first.')
  const r=plaza.host.createRoom(true)
  if(!r)return note(p,'All rooms are busy. Try again in a moment.')
  r.reserved=members.map(a=>a.id)
  r.racing=team.game!=='circuit';r.gp=team.game==='gp'
  if(team.game==='says')stage(r)
  for(const a of members){
   a.team=null
   send(a,{type:'party',code:r.code,says:!!r.says})
   plaza.drop(a)
  }
  return
 }
 const q=plaza.people.get(m.peer)
 if(!q||!plaza.pair(p.id,q.id)||q.expires<=now)return
 if(m.type==='invite'&&leader){
  if(p.offer||q.offer||q.team||team.members.length>=4||now-(p.asked||0)<3500||!team.members.every(a=>plaza.pair(a.id,q.id)))return note(p,'Invite unavailable. Try again in a moment.')
  const until=now+25000
  p.asked=now;p.offer={other:q.id,until,out:true};q.offer={other:p.id,until,out:false}
  send(q,{type:'offer',from:p.id});send(p,{type:'waiting',for:q.id})
  return
 }
 if(p.offer?.other!==q.id||q.offer?.other!==p.id)return
 if(m.type==='decline')return plaza.cancel(p,q)
 if(m.type==='accept'&&!p.offer.out&&q.offer.out){
  const t=q.team
  if(team||p.offer.until<=now||t?.members[0]!==q||t.members.length>=4||!t.members.every(a=>a.expires>now&&plaza.pair(a.id,p.id)))return plaza.cancel(p,q)
  plaza.cancel(p,q)
  p.team=t;t.members.push(p)
  reset(t)
 }
}
