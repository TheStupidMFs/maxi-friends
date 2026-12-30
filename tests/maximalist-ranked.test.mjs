import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {maximalist} from '../backend/maximalist.js'
import {Decks} from '../maximalist/decks.js'
import worker from '../backend/worker.js'

const answers = new Map(Object.values(Decks.bank).flatMap(group =>
  group.rows.map(row => [row.question, row.answer])))

function setup() {
  const DB = memory(), {db} = DB
  db.exec(`
    CREATE TABLE employees(id INTEGER PRIMARY KEY, display_name, app_username, status, is_public, wallet_address, email);
    CREATE TABLE world_social(player, peer, state);
    CREATE TABLE maxi_teams(id INTEGER PRIMARY KEY, name, owner_employee_id, status);
    CREATE TABLE maxi_team_members(team_id, employee_id, role);
    INSERT INTO maxi_teams VALUES(10,'Pixel Crew',1,'active'),(20,'Sol Squad',6,'active'),(30,'Retired',2,'hidden');
    INSERT INTO maxi_team_members VALUES(10,2,'admin'),(10,3,'moderator'),(10,4,'member'),(10,5,'alpha'),(20,1,'member');
  `)
  for (let id = 1; id <= 8; id++) {
    db.prepare("INSERT INTO employees VALUES(?,?,?,'ACTIVE',?,'private-wallet','private-email')").run(
      id, 'Maxi' + id, 'player' + id, id === 8 ? 0 : 1)
  }
  const httpError = (status, message) => Object.assign(new Error(message), {status})
  const clock = {day:'2026-12-30'}
  const call = (id, route, body) => {
    const request = new Request('https://example.org/maximalist/' + route, body ? {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({day:clock.day,...body})
    } : {})
    const session = id ? {employee_id:id} : null
    return maximalist(request, {DB}, {
      httpError, optionalSession:() => session,
      requireSession() { if (!session) throw httpError(401, 'Sign in'); return session },
      readJson:req => req.json(), pacificDate:() => clock.day,
      addDays:(day, delta) => new Date(Date.parse(day) + delta * 86400000).toISOString().slice(0,10),
      ensureTeamsTables(){}, ensureDiscoveryTables(){}, securityRateLimit(){}
    })
  }
  const board = (id = null, period = 'today') => call(id, 'board?period=' + period)
  const start = (id, teamId = null) => call(id, 'start', {teamId})
  const answer = (id, index, pick, extra) => call(id, 'answer', {index,pick,...extra})
  async function finish(id, teamId = null, hits = 7) {
    let {run} = await start(id, teamId)
    for (let i = 0; i < 7; i++) {
      const q = run.pack[i], right = q.choices.indexOf(answers.get(q.question))
      assert.notEqual(right, -1)
      run = (await answer(id, i, i < hits ? right : (right+1)%4)).run
    }
    assert.equal(run.history.length, 7)
    return run.score
  }
  return {db,clock,board,start,answer,finish}
}

test('Ranked play requires a public member and a current, approved team role', async () => {
  const {board,start} = setup()
  assert.equal((await board()).me, null)
  await assert.rejects(start(null), {status:401})
  assert.equal((await board(8)).me.eligible, false)
  await assert.rejects(start(8), {status:403})
  for (const [id, team] of [[2,30],[5,10],[6,10],[7,999]]) {
    assert.ok(!(await board(id)).me.teams.some(t => t.id === team))
    await assert.rejects(start(id, team), e => [400,403,404].includes(e.status))
  }
  assert.deepEqual((await board(1)).me.teams.map(t => t.id).sort(), [10,20])
})

test('Only server-scored taps count, even on duplicate delivery, resume and attempted team change', async () => {
  const {board,start,answer} = setup()
  const {run} = await start(1,10)
  assert.equal(run.score, 0)
  assert.equal(run.pack[0].answer, undefined)
  assert.equal(run.pack[0].explanation, undefined)
  assert.ok(!run.pack[1])
  for (const [index,pick] of [[1,0],[0,-1],[0,4],[0,0.5],[0,'2']]) {
    await assert.rejects(answer(1,index,pick), e => [400,409].includes(e.status))
  }
  const pick = run.pack[0].choices.indexOf(answers.get(run.pack[0].question))
  const replies = await Promise.allSettled([answer(1,0,pick), answer(1,0,pick)])
  assert.ok(replies.some(r => r.status === 'fulfilled'))
  const before = (await board(1)).me.run
  assert.equal(before.score, 10)
  assert.equal(before.history.length, 1)
  assert.equal(before.pack[0].answer, answers.get(run.pack[0].question))
  assert.deepEqual((await board()).players, [])
  assert.deepEqual((await board()).teams, [])
  assert.equal((await board(2)).me.run, null)
  // Retrying a stale action may be rejected or return the committed run.
  for (const replay of [() => answer(1,0,(pick+1)%4), () => start(1,20)]) {
    try { await replay() } catch (e) { assert.equal(e.status,409) }
    assert.deepEqual((await board(1)).me.run, before)
  }
  try { await answer(1,1,0,{score:999999,employee_id:2,teamId:20}) }
  catch (e) { assert.equal(e.status,400) }
  const after = (await board(1)).me.run
  assert.ok(after.score <= 40)
  assert.equal(after.teamId,10)
  assert.equal((await board(2)).me.run,null)
})

test('Equal scores tie and only the best three teammates count each Pacific day', async () => {
  const {clock,board,finish,start,answer} = setup()
  assert.equal(await finish(1,10,1),10)
  assert.equal(await finish(2,10),375)
  assert.equal(await finish(3,10),375)
  assert.equal(await finish(4,10,6),275)
  assert.equal(await finish(6,20),375)
  const today = await board(4)
  assert.equal(today.teams[0].id,10)
  assert.equal(today.teams[0].contributors,3)
  assert.equal(today.players.find(p=>p.me).id,4)
  assert.deepEqual(today.players.map(p => p.score),[375,375,375,275,10])
  assert.deepEqual(today.players.slice(0,3).map(p => p.rank),[1,1,1])
  assert.equal(today.players.find(p => p.me).score,275)
  assert.deepEqual(today.teams.map(t => [t.name,t.score]),[['Pixel Crew',1025],['Sol Squad',375]])
  try { await start(1,20) } catch (e) { assert.equal(e.status,409) }
  assert.equal((await board(1)).me.run.score,10)
  await start(7)
  clock.day = '2026-12-31'
  await assert.rejects(answer(7,0,1,{day:today.day}),{status:409})
  assert.equal((await board(7)).me.run,null)
  assert.deepEqual((await board()).teams,[])
  await finish(1,10)
  const week = await board(1,'week')
  assert.equal(week.players.find(p => p.me).score,385)
  assert.equal(week.teams[0].score,1400)
  clock.day = '2027-01-04'
  const monday = await board(1,'week')
  assert.equal(monday.from,clock.day)
  assert.deepEqual(monday.players,[])
  assert.deepEqual(monday.teams,[])
})

test('The daily challenge is shared and a player outside the top 25 can still find their rank', async () => {
  const {db,board,finish} = setup()
  await finish(1,null,1)
  const prompts = run => run.pack.map(q => q.question)
  const today = prompts((await board(1)).me.run)
  const add = db.prepare("INSERT INTO employees(id,display_name,app_username,status,is_public) VALUES(?,?,?,'ACTIVE',1)")
  for (let id = 10; id < 35; id++) {
    add.run(id,'Player '+id,'player'+id)
    await finish(id,null,2)
  }
  assert.deepEqual(prompts((await board(10)).me.run),today)
  assert.equal((await board()).players.length,25)
  const mine = await board(1)
  assert.equal(mine.players.length,26)
  assert.ok(mine.players.at(-1).me)
  assert.equal(mine.players.at(-1).rank,26)
  assert.deepEqual(mine.teams,[])
})

test('Leaderboards respect both block directions and changes to profile or team visibility', async () => {
  const {db,board,finish} = setup()
  await finish(1,10)
  await finish(2,10,1)
  const guest = await board()
  assert.equal(guest.players.length,2)
  assert.doesNotMatch(JSON.stringify(guest), /private-wallet|private-email|employee_id|history|explanation|question/)
  db.exec("INSERT INTO world_social VALUES(1,2,'block')")
  for (const viewer of [1,2]) {
    const {players} = await board(viewer)
    assert.equal(players.length,1)
    assert.ok(players[0].me)
  }
  db.exec("UPDATE employees SET is_public=0 WHERE id=1")
  assert.deepEqual((await board()).players.map(p => p.score),[10])
  assert.deepEqual((await board()).teams.map(t => t.score),[10])
  db.exec("UPDATE maxi_team_members SET role='alpha' WHERE employee_id=2")
  assert.deepEqual((await board()).teams,[])
  db.exec("UPDATE maxi_team_members SET role='admin' WHERE employee_id=2")
  db.exec("UPDATE maxi_teams SET status='hidden' WHERE id=10")
  assert.deepEqual((await board()).teams,[])
  db.exec("UPDATE employees SET status='INACTIVE' WHERE id=2")
  assert.deepEqual((await board()).players,[])
})

test('Worker serves the public board to MAXI Friends guests without caching personalized data', async () => {
  const DB = memory()
  DB.db.exec(`
    CREATE TABLE employees(id INTEGER PRIMARY KEY, display_name, status, is_public);
    CREATE TABLE api_rate_limits(bucket, key_hash, window_start, hits, updated_at, PRIMARY KEY(bucket,key_hash));
  `)
  const origin = 'https://maxifriends.com'
  const get = await worker.fetch(new Request('https://example.org/maximalist/board?period=today',
    {headers:{Origin:origin}}), {DB})
  assert.equal(get.status,200)
  assert.equal(get.headers.get('Access-Control-Allow-Origin'),origin)
  assert.equal(get.headers.get('Cache-Control'),'no-store')
  const data = await get.json()
  assert.ok(data.success)
  assert.deepEqual(data.players,[])
  const post = await worker.fetch(new Request('https://example.org/maximalist/start',
    {method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({day:data.day})}),{DB})
  assert.equal(post.status,401)
})
