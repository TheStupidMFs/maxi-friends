import {summitStatus} from './ascent-save.js'
import {provider, publicSnapshot, observe} from './health.js'
const accepted = new Set('BTC ETH SOL BNB USDC USDT XRP DOGE ADA AVAX LINK DOT'.split(' '))
const headlineFeed = 'https://www.coindesk.com/arc/outboundfeeds/rss/'
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").trim()

export function parseNews(xml,source){
  if(!/<rss[\s>]/i.test(xml)||!/<\/rss>/i.test(xml)) throw Error('Invalid feed')
  const entries = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []
  const host=source==='CoinDesk'?'coindesk.com':'cointelegraph.com'
  return entries.flatMap(item=>{
    const read = tag => decode(item.match(new RegExp('<'+tag+'[^>]*>([\\s\\S]*?)</'+tag+'>','i'))?.[1]||'')
    const title = read('title'), url = read('link'), date = Date.parse(read('pubDate'))
    if(!title || !(url.startsWith('https://'+host+'/')||url.startsWith('https://www.'+host+'/')) || !Number.isFinite(date) || date>Date.now() || /sponsored|press release/i.test(item)) return []
    const assets = Object.entries({BTC:'Bitcoin|BTC',ETH:'Ethereum|ETH|Ether',SOL:'Solana|SOL',DOGE:'Dogecoin|DOGE',XRP:'XRP|Ripple',AVAX:'AVAX|Avalanche',ADA:'Cardano|ADA',BNB:'BNB',USDC:'USDC',USDT:'Tether|USDT',DOT:'Polkadot',LINK:'Chainlink'})
      .filter(([,pattern])=>new RegExp('\\b('+pattern+')\\b','i').test(title)).map(([k])=>k)
    return [{title,url,source,published:new Date(date).toISOString(),assets}]
  }).slice(0,20)
}

export async function headlines(){
  return publicSnapshot('news',600000,async()=>{
    for (const [name,url] of [['CoinDesk',headlineFeed],['Cointelegraph','https://cointelegraph.com/rss']]){
      try{
        const items=await provider(name,url,{headers:{Accept:'application/rss+xml, application/xml'},signal:AbortSignal.timeout(3700)},async res=>parseNews(await res.text(),name))
        return {items,updatedAt:new Date().toISOString(),stale:false}
      }catch{}
    }
    throw Error('News unavailable')
  })
}

export async function extras(request,url,env,cors,helpers) {
  const {json,requireSession,readJson,httpError,portalRole,securityRateLimit}=helpers
  const path = url.pathname
  if (path==='/stream/retention' && request.method==='GET') {
    const row=await env.DB.prepare('SELECT checked_at,healthy FROM mf_stream_maintenance WHERE id=1').first().catch(()=>null)
    observe('stream-maintenance',row?.healthy && Date.now()-Date.parse(row.checked_at)<240000 ? null:'unhealthy')
    const sample=await env.DB.prepare('SELECT checked,level FROM mf_stream_capacity WHERE id=1').first().catch(()=>null)
    const capacity=sample && Date.now()-sample.checked<240000 && ['low','ok','full'].includes(sample.level)?sample.level:'unknown'
    return json({success:true,policy:'live-only',capacity,checkedAt:row?.checked_at||null,healthy:Boolean(row?.healthy && Date.now()-Date.parse(row.checked_at)<240000)},200,cors)
  }
  if (path==='/market/headlines' && request.method==='GET') {
    try {
      const feed = await headlines()
      const symbol = url.searchParams.get('asset')
      return json({success:true,...feed,items:feed.items.filter(s=>!symbol || s.assets.includes(symbol)).slice(0,3)},200,cors)
    } catch {return json({success:false,error:'Headlines temporarily unavailable.'},503,cors)}
  }
  if (!['/stream/alerts','/market/identity'].includes(path)) return null
  const db=env.DB
  if (path==='/stream/alerts') {
    const me=await requireSession(request,env)
    const id=Number(url.searchParams.get('id'))
    if (!Number.isSafeInteger(id)||id<=0) throw httpError(400,'Invalid profile.')
    const row=await db.prepare('SELECT notifications FROM maxi_people_follows WHERE follower_employee_id=? AND target_employee_id=?').bind(me.employee_id,id).first()
    return json({success:true,mine:Number(me.employee_id)===id,following:!!row,alerts:!!row?.notifications},200,cors)
  }
  await db.prepare(`CREATE TABLE IF NOT EXISTS mf_identity(employee_id INTEGER PRIMARY KEY,banner TEXT NOT NULL,snapshot TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  const target=Number(url.searchParams.get('id'))
  const me=request.method==='GET' && target ? null : await requireSession(request,env)
  const id=Number(me?.employee_id||target)
  if(!Number.isSafeInteger(id)||id<1) throw httpError(400,'Invalid profile.')
  if(request.method==='POST') {
    await securityRateLimit(request,env,'profile-share',24,600)
    const b=await readJson(request)
    const banner=String(b.banner||'')
    if(banner && !/^#[a-f0-9]{6}$/i.test(banner)) throw httpError(400,'Select a banner colour.')
    const items=b.publish===true && Array.isArray(b.items) ? b.items : []
    const normalized=items.map(o=>({symbol:String(o.symbol||'').toUpperCase(),percent:Number(o.percent)}))
    if(normalized.length>8 || normalized.some(o=>!accepted.has(o.symbol)||!Number.isInteger(o.percent)||o.percent<=0) ||
      (normalized.length && (normalized.reduce((a,x)=>a+x.percent,0)!==100 || new Set(normalized.map(o=>o.symbol)).size!==normalized.length)))
      throw httpError(400,'Use distinct assets and whole percentages adding to 100.')
    await db.prepare(`INSERT INTO mf_identity(employee_id,banner,snapshot) VALUES(?,?,?) ON CONFLICT(employee_id) DO UPDATE SET banner=excluded.banner,snapshot=excluded.snapshot,updated_at=CURRENT_TIMESTAMP`)
      .bind(id,banner,JSON.stringify(normalized)).run()
  }
  const profile=await db.prepare(`SELECT i.banner,i.snapshot,i.updated_at FROM mf_identity i JOIN employees e ON e.id=i.employee_id WHERE i.employee_id=? AND e.status='ACTIVE'`).bind(id).first()
  const communities=await db.prepare(`SELECT t.id,t.name FROM maxi_team_watchlist w JOIN maxi_teams t ON t.id=w.team_id JOIN employees e ON e.id=w.employee_id WHERE e.status='ACTIVE' AND w.employee_id=? AND w.is_public=1 AND t.status='active' ORDER BY w.updated_at DESC LIMIT 12`).bind(id).all().catch(()=>({results:[]}))
  const maxi=await summitStatus(db,id,!!me).catch(()=>false)
  return json({success:true,id,maxi,communities:communities.results,banner:profile?.banner||'',items:JSON.parse(profile?.snapshot||'[]'),updatedAt:profile?.updated_at||null},200,cors)
}
