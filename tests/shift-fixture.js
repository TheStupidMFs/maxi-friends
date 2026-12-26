import {memory} from './memory-db.js'
import {shift} from '../backend/shift.js'
export function fixture(){
 const DB=memory()
 DB.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,employee_number,display_name,wallet_address,is_public,status,updated_at);
 INSERT INTO employees VALUES(1,'0042','Milo','wallet-one',1,'ACTIVE',100),(2,'0138','Rene','wallet-two',1,'ACTIVE',102),(3,'0999','Secret','wallet-three',0,'ACTIVE',103);
 CREATE TABLE attendance(employee_id,clock_in_date,xp_earned,PRIMARY KEY(employee_id,clock_in_date));
 CREATE TABLE maxi_discovery_profiles(employee_id,skills,looking_for,headline);
 INSERT INTO maxi_discovery_profiles VALUES(1,'["Design"]','Video','Art direction'),(2,'["Video"]','Branding','Music video producer'),(3,'[]','Private','Secret');
 CREATE TABLE maxi_jobs(id,employee_id,title,project_name,category,status,created_at);
 INSERT INTO maxi_jobs VALUES(5,2,'Album design','Northside','Creative','open',0),(6,1,'My project','ABC','Other','open',1),(7,2,'Closed project','ABC','Other','closed',2);
 CREATE TABLE maxi_calendar_events(title,event_date,start_time,timezone,status);
 INSERT INTO maxi_calendar_events VALUES('Open studio','2030-01-16','13:30','PT','published');`)
 const state={day:'2026-12-14',owner:'wallet-one'}
 async function call(id,path,body){
  const url=new URL(path,'https://example.org/shift/')
  return shift({method:body?'POST':'GET'},url,{DB},{},{
   requireSession:()=>{if(!id)throw Error('Not signed in');return {employee_id:id,wallet_address:id===1?'wallet-one':'wallet-two'}},
   json:d=>d,readJson:()=>body,securityRateLimit(){},pacificDate:()=>state.day,ensureJobsTables,ensureDiscoveryTables(){},ensureMaxiCalendarTables(){},
   ownedNfts:wallet=>wallet===state.owner?[{mint:'abc',name:'MF #1'},{mint:'def',name:'MF #2'}]:[],sha256:k=>'key'+k.slice(-3)
  })
 }
 function punch(id=1,xp=1){DB.db.prepare('INSERT OR IGNORE INTO attendance VALUES(?,?,?)').run(id,state.day,xp)}
 return {DB,call,punch,state}
}

export function ensureJobsTables({db}){
 const existing=new Set(db.prepare('PRAGMA table_info(maxi_jobs)').all().map(x=>x.name))
 for(const [key,type] of Object.entries({
  brief:"TEXT DEFAULT ''",compensation_type:"TEXT DEFAULT 'OTHER'",compensation_amount:"TEXT DEFAULT ''",
  compensation_detail:"TEXT DEFAULT ''",closes_at:'INTEGER',opportunity_kind:"TEXT DEFAULT 'Job'"
 })){
  if(!existing.has(key))db.exec('ALTER TABLE maxi_jobs ADD COLUMN '+key+' '+type)
 }
}
