import {entitlement} from './plus.js'
import {calendar} from '../seasons/rules.js'
import {layout} from '../profile-layout.js'
import {attendance,words} from './shift.js'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
export async function showcase({req,env,h,id,get,param,first,query,rows,blocked,ok}){
  const owner=param('id')===null?id:Number(param('id'))
  if(!Number.isSafeInteger(owner)||owner<1)fail(400,'Choose a member.')
  const mine=id===owner
  if(!get&&(!mine||req.method!=='POST'))fail(403,'Only the owner can change this profile.')
  await h.securityRateLimit(req,env,get?'showcase-view':'showcase-save',get?90:15,60)
  const user=await first("SELECT is_public,substr(created_at,1,7) joined FROM employees WHERE id=? AND status='ACTIVE'",owner)
  if(!user||!mine&&(!user.is_public||id&&await blocked(id,owner)))fail(404,'Profile unavailable.')
  const pinned=async key=>{
    if(!key)return null
    await h.ensureV23Tables?.(env.DB)
    return first("SELECT id,body FROM maxi_floor_posts WHERE id=? AND employee_id=? AND status='active'",key,owner)
  }
  if(!get){
    const style=layout(await h.readJson(req,5000))
    if(!style)fail(400,'Check the layout and featured link.')
    if(style.guestbook&&!await pinned(style.guestbook))fail(400,'Choose one of your active posts for the guestbook.')
    if(style.pin&&!await pinned(style.pin))fail(400,'Choose one of your active posts.')
    await query('INSERT INTO profile_showcase(owner,prefs) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET prefs=excluded.prefs',owner,JSON.stringify(style)).run()
    return ok({saved:true})
  }
  const row=await first('SELECT prefs FROM profile_showcase WHERE owner=?',owner)
  const style=row?layout(JSON.parse(row.prefs)):null
  const pin=await pinned(style?.pin)
  if(style&&!pin)style.pin=0
  if(style?.guestbook&&!await pinned(style.guestbook))delete style.guestbook
  const result={owner,mine,visible:!!user.is_public,joined:user.joined,style,pin:pin||null}
  // Badge visibility is opt-in. Never include private Desk settings in public profiles.
  if(await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE name='mf_desk' AND type='table'").first()){
    const badge=await first("SELECT 1 FROM mf_desk WHERE owner=? AND json_extract(settings,'$.badge')=1",owner)
    if(badge){
      const account=await first('SELECT wallet_address FROM employees WHERE id=?',owner)
      const active=(await entitlement(env,owner,true))?.active||
        (h.ownedNfts&&account?.wallet_address&&(await h.ownedNfts(account.wallet_address,env.HELIUS_API_KEY).catch(()=>[])).length)
      if(active){
        const season=calendar(Date.now())
        const {n}=await first('SELECT count(*) n FROM attendance WHERE employee_id=? AND clock_in_date BETWEEN ? AND ?',owner,season.from,season.through)
        result.memberBadge=n>=7?'gold':'blue'
      }
    }
  }
  if(mine||style?.showStreak){
    const today=h.pacificDate()
    const days=await rows('SELECT clock_in_date day FROM attendance WHERE employee_id=? AND clock_in_date<=? ORDER BY clock_in_date DESC',owner,today)
    result.streak=attendance(days.map(r=>r.day),today).streak
  }
  if(id&&!mine){
    await h.ensureDiscoveryTables(env.DB)
    const read=peer=>first('SELECT skills,looking_for FROM maxi_discovery_profiles WHERE employee_id=?',peer)
    const [me,them]=await Promise.all([read(id),read(owner)])
    const overlap=(a,b)=>words(a||'').filter(x=>words(b||'').includes(x)).slice(0,3)
    result.match={shared:overlap(them?.skills,me?.skills),needs:overlap(them?.looking_for,me?.skills),offers:overlap(them?.skills,me?.looking_for)}
  }
  return ok(result)
}
