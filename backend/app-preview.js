import {tester} from './monthly-preview.js'

// This pilot is independent of billing, posting permissions and entitlement flags.
export async function appPreview(req,env,cors,h){
 const deny=status=>h.json({success:false},status,cors)
 if(req.method!=='GET')return deny(405)
 if(req.headers.get('Origin')!=='https://maxifriends.com'||env.APP_PREVIEW_DISABLED==='1')return deny(403)
 const s=await h.requireSession(req,env)
 if(Number(s.employee_id)!==25||s.status!=='ACTIVE'||s.account_type!=='builder'||!s.wallet_address?.startsWith('member:'))return deny(403)
 const match=await env.DB.prepare(`SELECT 1 FROM employees e JOIN mf_logins m ON m.account=e.wallet_address
  WHERE e.id=25 AND e.status='ACTIVE' AND e.account_type='builder' AND e.wallet_address=?
  AND m.kind='email' AND m.subject=?`).bind(s.wallet_address,tester).first()
 if(!match)return deny(403)
 return h.json({success:true,version:1,sections:[
  ['Connect',['Floor','/'],['My profile','/profile'],['Inbox','/inbox'],['Notifications','/alerts']],
  ['Markets',['Explore coins','/markets/'],['Watchlist','/markets/?watchlist=1'],['MAXI Desk','/desk/'],['$STUCK','/c/stuck/'],['Market intelligence','/seasons/#markets']],
  ['Live',['Watch live','/live/'],['Channel guide','/live/#guide'],['Clips','/live/#clips'],['Creator Studio','/creator-studio/']],
  ['Network',['Meet people','/district/#people'],['Find work','/district/#jobs'],['Find talent','/district/#talent'],['Handshakes','/district/?panel=handshakes']],
  ['Account',['Membership','/membership/'],['Billing','/billing/'],['Wallet & access','/wallet'],['Help & reports','/support/'],['Community rules','/community-guidelines/'],['Privacy','/privacy/'],['Account deletion','/account-deletion/']]
 ]},200,cors)
}
