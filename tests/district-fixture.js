import {fixture,ensureJobsTables} from './shift-fixture.js'
import {district} from '../backend/district.js'
export function districtFixture(){
 const data=fixture()
 data.DB.db.exec("ALTER TABLE employees ADD COLUMN primary_nft_image TEXT; CREATE TABLE maxi_job_applications(id INTEGER PRIMARY KEY,employee_id INTEGER,job_id INTEGER,status TEXT)")
 async function request(id,path,body){
  const req={headers:new Headers(id?{Authorization:'Bearer test'}:{}),method:body?'POST':'GET'}
  return district(req,new URL(path,'https://example.org/district/'),{DB:data.DB},{},{
   json:d=>d,requireSession(){if(!id)throw Error('Sign in');return {employee_id:id}},readJson:()=>body,
   securityRateLimit(){},pacificDate:()=>data.state.day,ensureDiscoveryTables(){},ensureJobsTables,ensureConversation:()=>({id:22}),
   ownedNfts:w=>w===data.state.owner?[{mint:'abc'}]:[],sha256:s=>'key'+s.slice(-3)
  })
 }
 return {...data,request}
}
