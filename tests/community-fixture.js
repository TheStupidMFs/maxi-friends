import {districtFixture} from './district-fixture.js'
import {community,installCommunity} from '../backend/community.js'
import {pacific} from '../community/rules.js'

export async function socialFixture(){
 const {DB}=districtFixture(),{db}=DB
 db.exec(`ALTER TABLE employees ADD COLUMN app_username TEXT;
 ALTER TABLE maxi_jobs ADD COLUMN brief TEXT NOT NULL DEFAULT '';
 UPDATE employees SET app_username=lower(display_name);
 CREATE TABLE maxi_market_watchlists(employee_id INTEGER,symbol TEXT,is_public INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
 INSERT INTO maxi_market_watchlists VALUES(1,'SOL',0,CURRENT_TIMESTAMP),(2,'BTC',1,CURRENT_TIMESTAMP),(3,'SOL',1,CURRENT_TIMESTAMP);
 CREATE TABLE maxi_floor_posts(id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER,body TEXT,post_type TEXT,status TEXT DEFAULT 'active',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE maxi_notifications(id INTEGER PRIMARY KEY,employee_id,notification_type,title,body,target_type,target_id,read_at,created_at DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE maxi_notification_preferences(employee_id PRIMARY KEY,jobs,messages);
 CREATE TABLE maxi_market_cache(cache_key TEXT PRIMARY KEY,payload_json TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);`)
 const prices={success:true,source:'Fixture',updatedAt:new Date().toISOString(),assets:['SOL','BTC','ETH'].map((symbol,i)=>({symbol,priceUsd:[100,60000,2000][i],change24h:[-1,3,2][i]}))}
 db.prepare("INSERT INTO maxi_market_cache(cache_key,payload_json) VALUES('market-assets-v1',?)").run(JSON.stringify(prices))
 await installCommunity(DB,{})
 const today=pacific(Date.now())
 db.prepare('INSERT INTO attendance VALUES(1,?,1)').run(today)
 const call=(id,path,body,account_type='nft_holder')=>community(new Request('https://example.org/community/'+path,{method:body?'POST':'GET'}),{DB},{},{
  requireSession(){if(!id)throw Error('Sign in');return {employee_id:id,account_type}},
  optionalSession:()=>id?{employee_id:id,account_type}:null,json:x=>x,readJson:()=>body,securityRateLimit(){}
 })
 return {call,db,DB,prices,today}
}
