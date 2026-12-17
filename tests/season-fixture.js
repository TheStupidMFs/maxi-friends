import {socialFixture} from './community-fixture.js'
import {seasons,setup} from '../backend/seasons.js'
export async function seasonFixture(){
 const f=await socialFixture()
 const {DB,db,today}=f
 db.prepare("INSERT INTO shift_ledger VALUES(1,'punch/'||?,120,?,?)").run(today,today,Date.now())
 db.exec(`INSERT INTO mf_links(lo,hi,state) VALUES(1,2,'accepted');
 CREATE TABLE creator_stream_channels(employee_id,live_input_uid,status);
 CREATE TABLE creator_stream_access(employee_id,status);
 CREATE TABLE creator_stream_profiles(employee_id,audience);
 INSERT INTO creator_stream_channels VALUES(1,'0123456789abcdef0123456789abcdef','ready');
 INSERT INTO creator_stream_access VALUES(1,'approved');`)
 const env={DB}
 await setup(DB,{})
 const run=async(id,path,b)=>{
  const session={employee_id:id,account_type:'nft_holder',expires_at:new Date(Date.now()+86400000).toISOString()}
  return seasons(new Request('https://site.test/seasons/'+path,{method:b?'POST':'GET'}),env,{},{
   requireSession(){if(!id)throw Error('Sign in');return session},optionalSession:()=>id?session:null,portalRole:()=>id===1?'manager':'employee',
   json:x=>x,readJson:()=>b,securityRateLimit(){}
  })
 }
 return {...f,run,env}
}
