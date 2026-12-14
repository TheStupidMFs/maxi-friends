// Virtual cosmetics only. The ledger's (owner,entry) key is the receipt.
export const catalogue=[
 ['halo','Orbit','head',15,'A floating gold halo'],
 ['crown','Day one','head',50,'A crown for your avatar'],
 ['lime','Acid green','feet',10,'Green trainers'],
 ['cherry','Cherry red','feet',15,'Red trainers'],
 ['scarf','Varsity','neck',20,'A striped scarf'],
 ['lamp','Sunrise','decor',20,'Twin globe lamps'],
 ['discs','Side A','decor',40,'A pair of turntables'],
 ['bench','Daybed','seat',25,'A lounge bench'],
 ['plush','Velvet','seat',65,'Rose lounge seating'],
 ['glass','Blue hour','sign',45,'Electric blue marquee'],
 ['ticker','Opening bell','sign',80,'Illuminated gold ticker'],
 ['snow','First frost','decor',25,'Winter snow globes','2027-01-31'],
 ['stripe','On a roll','feet',0,'Finish three missions on one day'],
 ['comet','Comet','head',0,'Complete a three-day mission week'],
 ['neon','Night shift','sign',0,'Reach seven total shifts'],
 ['club','Club gold','seat',0,'Unlock on a verified holder shift']
].map(([key,name,slot,cost,info,until])=>({key,name,slot,cost,info,until}))
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const slotKeys=['head','feet','neck','decor','seat','sign']
const dayOffset=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+86400000*n).toISOString().slice(0,10)
const title=[[1,'Rookie'],[7,'Regular'],[30,'Mainstay'],[90,'Veteran'],[180,'All-star'],[365,'One-year club']]
export async function worn(db,id,wardrobe){
 const slots=wardrobe?slotKeys.slice(0,3):slotKeys.slice(3)
 const {results}=await db.prepare('SELECT slot,item FROM hq_equipped WHERE owner=?').bind(id).all()
 return Object.fromEntries(results.filter(r=>slots.includes(r.slot)).map(r=>[r.slot,r.item]))
}
export async function hq({db,path,id,day,get,body,first,rows,query,balance,ok}){
 const start=dayOffset(day,-((new Date(day+'T12:00:00Z').getUTCDay()+6)%7))
 const attendance=await first('SELECT count(*) total,MAX(CASE WHEN clock_in_date=? THEN xp_earned ELSE -1 END) today FROM attendance WHERE employee_id=? AND clock_in_date<=?',day,id,day)
 const active=attendance.today>=0&&attendance.today!==null
 if(path==='hq-calendar'&&get){if(!active)fail(403,'Clock in first.');return ok(await calendar(day))}
 const days=await rows(`SELECT f.day FROM shift_focus f JOIN attendance a ON a.employee_id=f.owner AND a.clock_in_date=f.day WHERE f.owner=? AND f.day BETWEEN ? AND ? AND f.done=1 GROUP BY f.day HAVING COUNT(DISTINCT f.task)=3`,id,start,day)
 const unlocked=await rows("SELECT entry FROM shift_ledger WHERE owner=? AND entry LIKE 'item/%'",id)
 const owned=unlocked.map(x=>x.entry.slice(5))
 const rewards=[]
 if(days.some(r=>r.day===day))rewards.push('stripe')
 if(days.length>=3)rewards.push('comet')
 if(attendance.total>=7)rewards.push('neon')
 if(active&&attendance.today>0)rewards.push('club')
 if(path==='hq'&&get){
  const equipped=await rows('SELECT slot,item FROM hq_equipped WHERE owner=?',id)
  const settings=await first('SELECT presence FROM hq_preferences WHERE owner=?',id)
  const confirmed=await first('SELECT COUNT(*) n FROM shift_credit WHERE recipient=? AND accepted=1',id)
  return ok({active,owned,rewards,catalogue,equipped:Object.fromEntries(equipped.map(x=>[x.slot,x.item])),
   balance:await balance(),week:days.length,weekStart:start,total:attendance.total,holderDay:attendance.today>0,
   rank:title.filter(([n])=>n<=attendance.total).at(-1)?.[1]||'New member',next:title.find(([n])=>n>attendance.total)||null,
   presence:!!settings?.presence,references:confirmed.n})
 }
 if(!get&&path==='hq-presence'){
  await query('INSERT OR REPLACE INTO hq_preferences VALUES(?,?)',id,+(body.on===true)).run()
  return ok({})
 }
 if(!get&&path==='hq-item'){
  const item=catalogue.find(x=>x.key===body.item)
  if(!item)fail(400,'Choose a store item.')
  const {slot,key,cost,until}=item
  if(body.action==='remove'){
   await query('DELETE FROM hq_equipped WHERE owner=? AND slot=? AND item=?',id,slot,key).run()
   return ok({})
  }
  if(!['buy','equip'].includes(body.action))fail(400,'Choose an action.')
  if(!owned.includes(key)){
   if(!active||!await first("SELECT 1 FROM shift_ledger WHERE owner=? AND entry=?",id,'punch/'+day))fail(403,'Open today’s shift first.')
   if(body.action!=='buy'||body.cost!==cost||body.day!==day)fail(409,'Refresh your store and check the price.')
   if(until&&day>until)fail(409,'This release has ended.')
   if(!cost&&!rewards.includes(key))fail(403,'Complete this unlock first.')
   await query(`INSERT OR IGNORE INTO shift_ledger SELECT ?,?,?,?,?
    WHERE (SELECT COALESCE(SUM(amount),0) FROM shift_ledger WHERE owner=?)>=?`,id,'item/'+key,-cost,day,Date.now(),id,cost).run()
   if(!await first('SELECT 1 FROM shift_ledger WHERE owner=? AND entry=?',id,'item/'+key))fail(409,'Not enough MAXI Bucks.')
  }
  await query('INSERT OR REPLACE INTO hq_equipped VALUES(?,?,?)',id,slot,key).run()
  return ok({balance:await balance()})
 }
 fail(404,'Unknown HQ action.')
}

export function releases(raw){
 const events=[]
 for(const event of raw.split('BEGIN:VEVENT').slice(1)){
  const m=event.match(/DTSTART;TZID=(?:US-Eastern|America\/New_York):(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/)
  const name=event.match(/^SUMMARY:([^\r\n]+)/m)?.[1].trim()
  if(!m||!name||!/^(Employment Situation|Consumer Price Index|Producer Price Index|Job Openings|Employer Costs|U.S. Import|Employment Cost Index|Productivity and Costs)/.test(name))continue
  events.push({date:m[1]+'-'+m[2]+'-'+m[3],time:m[4]+':'+m[5]+' ET',name,source:'BLS'})
 }
 return events
}
let schedule
async function calendar(day){
 let delayed=false
 if(!schedule||Date.now()-schedule.at>21600000){
  try{
   const r=await fetch('https://www.bls.gov/schedule/news_release/bls.ics',{signal:AbortSignal.timeout(4500),cf:{cacheEverything:true,cacheTtl:21600}})
   const events=r.ok?releases(await r.text()):[]
   if(!events.length)throw Error()
   schedule={events,at:Date.now()}
  }catch{delayed=true}
 }
 const meetings=['01-27','03-17','04-28','06-09','07-28','09-15','10-27','11-17'].map(d=>({date:'2027-'+d,time:'Tentative',source:'Fed',name:'FOMC meeting ends'}))
 return {delayed,events:[...(schedule?.events||[]),...meetings].filter(x=>x.date>=day).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,8)}
}
