// The browser submits a choice, never an identity, a score or a clock.
// Public trivia and practice share a bank. Ranked points have no cash/XP value.
import {Decks} from '../maximalist/decks.js'
import {MaxiGame} from '../maximalist/engine.js'

const publicPlayer="e.status='ACTIVE' AND e.is_public=1"
const membership=who=>`t.status='active' AND (t.owner_employee_id=${who} OR EXISTS (
  SELECT 1 FROM maxi_team_members m WHERE m.team_id=t.id AND m.employee_id=${who}
  AND m.role IN ('owner','admin','moderator','member')))`

// Same topics and difficulty for everyone today. Store each player's shuffled
// choice order so a refresh or another device can't reroll a question.
function daily(day){
  const serial=Date.parse(day+'T00:00:00Z')/86400000
  let seed=serial
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const set=serial%3===0?1:0
  const {pack}=Decks.deal(set,{turn:serial%7},random)
  const ids=pack.map(q=>{
    const [topic,tier,order]=q.id.split(':')
    const digits=[...order]
    for(let i=digits.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[digits[i],digits[j]]=[digits[j],digits[i]]
    }
    return [topic,tier,digits.join('')].join(':')
  })
  return {set,ids}
}

function snapshot(row){
  const pack=Decks.restore(JSON.parse(row.ids),row.deck)
  if(!pack)throw new Error('Unrecognized daily deck')
  let state=MaxiGame.create(pack,0,false,row.deck)
  for(const [index,digit] of [...row.picks].entries()){
    state=MaxiGame.step(pack,state,{type:'choose',index,pick:Number(digit)},0)
    state=MaxiGame.step(pack,state,{type:'next',index},0)
  }
  return {day:row.day,teamId:row.team_id,score:state.score,history:state.history,
    pack:pack.map(({question,choices,category,tier,answer,explanation,source},i)=>{
      if(i>row.picks.length)return null
      const prompt={question,choices,category,tier}
      return i===row.picks.length?prompt:{...prompt,answer,explanation,source}
    })}
}

const provisioned=new WeakSet()
async function setup(db,h){
  if(provisioned.has(db))return
  await h.ensureDiscoveryTables(db)
  await h.ensureTeamsTables(db)
  await db.prepare(`CREATE TABLE IF NOT EXISTS maximalist_runs(
    day TEXT NOT NULL, employee_id INTEGER NOT NULL, team_id INTEGER,
    deck INTEGER NOT NULL, ids TEXT NOT NULL, picks TEXT NOT NULL DEFAULT '' CHECK(length(picks)<=7),
    score INTEGER NOT NULL DEFAULT 0 CHECK(score BETWEEN 0 AND 375),
    PRIMARY KEY(day,employee_id))`).run()
  provisioned.add(db)
}

export async function maximalist(request,env,h){
  const url=new URL(request.url),db=env.DB
  const action=url.pathname.split('/').at(-1)
  if(!['board','start','answer'].includes(action)||url.pathname!=='/maximalist/'+action)
    throw h.httpError(404,'Unknown arcade route.')
  const reading=action==='board'
  if(request.method!==(reading?'GET':'POST'))throw h.httpError(405,'Unsupported method.')
  await h.securityRateLimit(request,env,'maximalist-'+action,reading?120:action==='answer'?280:60,60)
  const session=reading?await h.optionalSession(request,env):await h.requireSession(request,env)
  const id=Number(session?.employee_id||0)
  const one=(sql,...args)=>db.prepare(sql).bind(...args).first()
  const all=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results
  await setup(db,h)
  const day=h.pacificDate()
  const current=()=>one('SELECT * FROM maximalist_runs WHERE day=? AND employee_id=?',day,id)
  const eligible=!!id&&!!await one(`SELECT 1 FROM employees e WHERE e.id=? AND ${publicPlayer}`,id)

  if(reading){
    const period=url.searchParams.get('period')||'today'
    if(!['today','week'].includes(period))throw h.httpError(400,'Choose today or this week.')
    const offset=(new Date(day+'T12:00:00Z').getUTCDay()+6)%7
    const from=period==='week'?h.addDays(day,-offset):day
    // Separate tied ranks from display order. Return the first 25 plus the
    // viewer's own row even when they fall outside that group.
    const players=await all(`WITH totals AS (
      SELECT e.id,CASE WHEN e.app_username<>'' THEN '@'||e.app_username
        ELSE coalesce(nullif(e.display_name,''),'MAXI player') END name,
        sum(r.score) score,e.id=? me
      FROM maximalist_runs r JOIN employees e ON e.id=r.employee_id
      WHERE r.day BETWEEN ? AND ? AND length(r.picks)=7 AND ${publicPlayer}
        AND NOT EXISTS (SELECT 1 FROM world_social WHERE state='block'
          AND ((player=e.id AND peer=?) OR (player=? AND peer=e.id)))
      GROUP BY e.id
    ), ranked AS (
      SELECT *,rank() OVER (ORDER BY score DESC) rank,
        row_number() OVER (ORDER BY score DESC,name,id) pos FROM totals
    ) SELECT id,rank,name,score,me FROM ranked WHERE pos<=25 OR me ORDER BY pos`,id,from,day,id,id)
    // Daily top three, then sum those days. A solo player can always start
    // a team score. No roster or member identity is returned on this board.
    const teams=await all(`WITH daily AS (
      SELECT t.id,t.name,r.score,r.employee_id,
        row_number() OVER (PARTITION BY t.id,r.day ORDER BY r.score DESC,e.id) slot
      FROM maximalist_runs r JOIN employees e ON e.id=r.employee_id
        JOIN maxi_teams t ON t.id=r.team_id
      WHERE r.day BETWEEN ? AND ? AND length(r.picks)=7 AND ${publicPlayer} AND ${membership('e.id')}
    ), totals AS (
      SELECT id,name,sum(CASE WHEN slot<=3 THEN score ELSE 0 END) score,
        count(DISTINCT CASE WHEN slot<=3 THEN employee_id END) contributors,max(employee_id=?) me
      FROM daily GROUP BY id
    ), ranked AS (
      SELECT *,rank() OVER (ORDER BY score DESC) rank,
        row_number() OVER (ORDER BY score DESC,name,id) pos FROM totals
    ) SELECT id,rank,name,score,contributors,me FROM ranked WHERE pos<=25 OR me ORDER BY pos`,from,day,id)
    const row=id?await current():null
    const mine=eligible?await all(`SELECT t.id,t.name FROM maxi_teams t
      WHERE ${membership('?')} ORDER BY t.name,t.id`,id,id):[]
    return {day,period,from,players,teams,me:id?{eligible,teams:mine,run:row?snapshot(row):null}:null}
  }

  if(!eligible)throw h.httpError(403,'Ranked play requires a public MAXI Friends profile.')
  const body=await h.readJson(request,512)
  if(body?.day!==day)throw h.httpError(409,'A new Pacific day started. Open High scores for today’s run.')
  if(action==='start'){
    const team=body.teamId??null
    if(team!==null&&(!Number.isSafeInteger(team)||team<=0))throw h.httpError(400,'Choose a valid team.')
    const {set,ids}=daily(day)
    // One slot per employee and day. Authorize team selection inside the write.
    await db.prepare(`INSERT INTO maximalist_runs(day,employee_id,team_id,deck,ids)
      SELECT ?,e.id,?,?,? FROM employees e WHERE e.id=? AND ${publicPlayer} AND
        (? IS NULL OR EXISTS(SELECT 1 FROM maxi_teams t WHERE t.id=? AND ${membership('e.id')}))
      ON CONFLICT(day,employee_id) DO NOTHING`).bind(day,team,set,JSON.stringify(ids),id,team,team).run()
    const row=await current()
    if(!row)throw h.httpError(403,'Choose a team you belong to or play solo.')
    if(row.team_id!==team)throw h.httpError(409,'You already chose a team or solo run today. Resume from High scores.')
    return {run:snapshot(row)}
  }

  const {index,pick}=body
  if(!Number.isInteger(pick)||pick<0||pick>3||!Number.isInteger(index)||index<0||index>6)
    throw h.httpError(400,'Choose one of the four answers.')
  const row=await current()
  if(!row)throw h.httpError(409,'Start today’s challenge first.')
  const conflict=()=>h.httpError(409,'Your run changed. Resume it from High scores.')
  if(index!==row.picks.length){
    // A response may be lost in transit. Replaying an identical tap is safe.
    if(index===row.picks.length-1&&row.picks[index]===String(pick))return {run:snapshot(row)}
    throw conflict()
  }
  const picks=row.picks+pick
  const run=snapshot({...row,picks})
  const result=await db.prepare(`UPDATE maximalist_runs SET picks=?,score=?
    WHERE day=? AND employee_id=? AND picks=?`).bind(picks,run.score,day,id,row.picks).run()
  if(result.meta.changes!==1)throw conflict()
  return {run}
}
