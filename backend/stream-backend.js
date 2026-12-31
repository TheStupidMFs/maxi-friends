import {reviewInput,playback,issueLive,authorizeView,signed,reserve} from './stream-shield.js'
import {streamPoster} from './stream-poster.js'
import {installLive} from './live-hq.js'
import {readClip} from '../live/share.js'
import {resolveClip} from './clip-share.js'
import {driveControl} from './live-drive.js'
import {outputs} from './simulcast.js'
import {memberAccess} from './member-access.js'
import {liveHQ,storageSample,sampleChannel,held} from './live-hq.js'
import {inputState,accessFor,authorize,applications,auditInputs} from './broadcast.js'
export const auditStreams=(env,minute,owned)=>auditInputs(env,minute,owned,cloudflare)
import {observe} from './health.js'
import {extras} from './social.js'
import { handleMarketDataRoute } from './market-data.js'

const stopInput=(env,id)=>inputState(env,id,false,cloudflare)
export const reviewSigning=(env,row,videos)=>reviewInput(env,row,videos,cloudflare)
export const sampleLive=(env,row,videos,minute)=>sampleChannel(env,row,videos,id=>stopInput(env,id),minute)
const CF_API = 'https://api.cloudflare.com/client/v4'

// marketSymbol restricts the alphabet. Dots and dashes are literal under SQLite GLOB.
// Pad the body so the same boundary rule works at the start and end of a post.
export const exactTag = symbol => '*[^A-Z0-9_$]$'+symbol+'[^A-Z0-9_]*'
const authorImage = `CASE WHEN e.status='ACTIVE' AND e.is_public=1 THEN
    CASE WHEN EXISTS(SELECT 1 FROM maxi_profile_avatars av WHERE av.employee_id=e.id)
    THEN 'https://maxi-friends-beta.foolyonsol.workers.dev/profile/avatar/public?employeeId='||e.id
    ELSE e.primary_nft_image END ELSE '' END primary_nft_image`
export async function handleCreatorStreamRoute(request, url, env, cors, helpers) {
  if(url.pathname==='/stream/poster' && request.method==='GET')return streamPoster(request,env,cors)
  const { requireSession, optionalSession, requireModerator, json, httpError, readJson, portalRole } = helpers
  const extra = await extras(request,url,env,cors,helpers)
  if (extra) return extra
  const marketResponse = await handleMarketDataRoute(request, url, env, cors, { json })
  if (marketResponse) return marketResponse
  const path = url.pathname
  if(path==='/admin/stream/hq')return liveHQ(request,env,{...helpers,cors},id=>stopInput(env,id))
  if(path==='/stream/playback'&&request.method==='POST'){
    await installLive(env.DB)
    return json({success:true,...await playback(request,env,helpers,cloudflare)},200,cors)
  }
  if(path==='/stream/clip-playback'&&request.method==='POST'){
    await installLive(env.DB)
    const b=await readJson(request,4096)
    const viewer=await authorizeView(request,env,helpers,b)
    if(viewer.challenge)return json({success:true,...viewer},200,cors)
    const link='https://maxifriends.com/live/clip/?id='+b.id
    const clip=await resolveClip(env,link)
    if(!clip.archive||b.temporary){
      const saved=await env.DB.prepare('SELECT input FROM mf_clip_shares WHERE link=? AND host=?').bind(link,clip.id).first()
      if(!saved)throw httpError(410,'Clip unavailable.')
      return json({success:true,...await issueLive(env,helpers,cloudflare,viewer,saved.input,readClip(link).video)},200,cors)
    }
    await reserve(env.DB,viewer.member?'clip-member':'clip-guest',Date.now(),viewer.member?200:100)
    return json({success:true,key:await signed(env,clip.archive,viewer.ip)},200,cors)
  }
  const securityLimit=()=>helpers.securityRateLimit(request,env,'broadcast-keys',20,600)

  if (path === '/market/trends' && request.method === 'GET') {
    await ensureMarketSocialTables(env.DB)
    const trends = await Promise.all([...MARKET_SYMBOLS].map(async (symbol) => {
      const [watchers, posts] = await Promise.all([
        env.DB.prepare(`SELECT COUNT(*) count FROM maxi_market_watchlists WHERE symbol=? AND created_at>=datetime('now','-30 days')`).bind(symbol).first(),
        env.DB.prepare(`SELECT COUNT(DISTINCT employee_id) users,COUNT(*) count FROM maxi_floor_posts WHERE status='active' AND created_at>=datetime('now','-7 days') AND UPPER(' '||body||' ') GLOB ?`).bind(exactTag(symbol)).first(),
      ])
      const watcherCount = Number(watchers?.count || 0)
      const postCount = Number(posts?.count || 0)
      const uniquePosters = Number(posts?.users || 0)
      return { symbol, watcherCount, postCount, uniquePosters, score: watcherCount * 3 + uniquePosters * 4 + postCount }
    }))
    return json({ success: true, updatedAt: new Date().toISOString(), trends: trends.filter((item) => item.score > 0).sort((a, b) => b.score - a.score) }, 200, cors)
  }

  if (path === '/market/community' && request.method === 'GET') {
    await ensureMarketSocialTables(env.DB)
    await ensureTables(env.DB)
    const symbol = marketSymbol(url.searchParams.get('asset'), httpError)
    const contract = url.searchParams.get('key')
    const watchKey = contract && contract.includes(':') ? cleanAssetKey(contract,httpError) : marketSymbol(symbol,httpError)
    const [posts, watchCount, streams, people] = await Promise.all([
      env.DB.prepare(`SELECT p.id,p.employee_id,p.body,p.media_url,p.created_at,e.display_name,e.app_username,${authorImage}
        FROM maxi_floor_posts p JOIN employees e ON e.id=p.employee_id
        WHERE p.status='active' AND UPPER(' '||p.body||' ') GLOB ? ORDER BY p.created_at DESC LIMIT 24`).bind(exactTag(symbol)).all(),
      env.DB.prepare(`SELECT COUNT(*) count FROM maxi_market_watchlists WHERE symbol=?`).bind(watchKey).first(),
      env.DB.prepare(`SELECT c.employee_id,c.live_input_uid,c.playback_hls,c.playback_dash,c.status,c.keys_rotated_at,
        e.display_name,${authorImage},p.title,p.category,p.audience,p.notification_message,(SELECT starts_at FROM mf_show_times WHERE employee_id=c.employee_id) next_show,EXISTS(SELECT 1 FROM mf_studio_cast WHERE employee_id=c.employee_id) studio_cast,EXISTS(SELECT 1 FROM mf_plaza_cast WHERE employee_id=c.employee_id) plaza_cast
        FROM creator_stream_channels c
        JOIN creator_stream_access a ON a.employee_id=c.employee_id AND a.status='approved'
        JOIN employees e ON e.id=c.employee_id
        LEFT JOIN creator_stream_profiles p ON p.employee_id=c.employee_id
        WHERE c.status NOT IN ('blocked','restricted','disabled') AND COALESCE(p.audience,'Everyone')='Everyone' AND (UPPER(COALESCE(p.title,'')) LIKE ? OR UPPER(COALESCE(p.category,'')) LIKE ?)
        ORDER BY c.updated_at DESC LIMIT 12`).bind(`%${symbol}%`, '%MARKET%').all(),
      env.DB.prepare(`SELECT e.id,e.display_name,e.app_username,e.primary_nft_image,d.headline,d.looking_for,a.employee_id avatar
        FROM maxi_market_watchlists w JOIN employees e ON e.id=w.employee_id
        LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id
        LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id
        WHERE w.symbol=? AND w.is_public=1 AND e.status='ACTIVE' AND e.is_public=1
        ORDER BY w.created_at DESC,e.id DESC LIMIT 6`).bind(watchKey).all().catch(()=>null),
    ])
    const tagged = text => new RegExp('(?:^|[^a-z0-9_])\\$'+symbol.replaceAll('.','\\.')+'(?![a-z0-9_])','i').test(text || '')
    const live = await Promise.all((streams.results || []).filter(row=>tagged(row.title) || row.category===symbol).map(row => checkChannel(row, env, httpError)))
    return json({
      success: true,
      symbol,
      people: people?.results?.map(x=>({id:Number(x.id),name:x.display_name||x.app_username||'Maxi',
        intro:x.looking_for?'Looking for '+x.looking_for:x.headline||'',
        avatar:x.avatar?url.origin+'/profile/avatar/public?employeeId='+Number(x.id):x.primary_nft_image||''}))??null,
      watchCount: Number(watchCount?.count || 0),
      posts: (posts.results || []).filter(row=>tagged(row.body)).map((row) => ({
        id: Number(row.id), body: row.body, mediaUrl: row.media_url || '', createdAt: row.created_at,
        author: row.display_name || 'Maxi', username: row.app_username || '', employeeId: Number(row.employee_id), avatarUrl: row.primary_nft_image || '',
      })),
      live: live.filter((channel) => channel.isLive),
    }, 200, cors)
  }

  if (path === '/market/watchlist' && request.method === 'GET') {
    const session = await requireSession(request, env)
    await ensureMarketSocialTables(env.DB)
    const rows = await env.DB.prepare(`SELECT symbol,asset_symbol,asset_name,chain_id,token_address,image_url,is_public,created_at FROM maxi_market_watchlists WHERE employee_id=? ORDER BY created_at DESC`)
      .bind(session.employee_id).all()
    const items = (rows.results || []).map(watchlistRow)
    return json({ success: true, symbols: items.map((item) => item.assetKey), publicSymbols: items.filter((item) => item.isPublic).map((item) => item.assetKey), items }, 200, cors)
  }

  if (path === '/market/watchlist' && request.method === 'POST') {
    const session = await requireSession(request, env)
    await ensureMarketSocialTables(env.DB)
    const body = await readJson(request)
    const asset = watchlistAsset(body, httpError)
    if (asset.chainId || asset.tokenAddress) {
      if (!/^[a-z0-9-]{1,32}$/.test(asset.chainId) || !/^[a-z0-9._-]{2,120}$/i.test(asset.tokenAddress) || asset.assetKey!==asset.chainId+':'+asset.tokenAddress) throw httpError(400,'Choose a valid contract.')
    } else if(asset.assetKey!==asset.symbol || !MARKET_SYMBOLS.has(asset.symbol)) throw httpError(400,'Unknown asset.')
    const watching = Boolean(body.watching)
    if (watching) {
      await env.DB.prepare(`INSERT INTO maxi_market_watchlists(employee_id,symbol,asset_symbol,asset_name,chain_id,token_address,image_url,is_public,created_at)
        VALUES(?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(employee_id,symbol) DO UPDATE SET asset_symbol=excluded.asset_symbol,asset_name=excluded.asset_name,chain_id=excluded.chain_id,token_address=excluded.token_address,image_url=excluded.image_url,is_public=excluded.is_public`)
        .bind(session.employee_id, asset.assetKey, asset.symbol, asset.name, asset.chainId, asset.tokenAddress, asset.image, body.isPublic ? 1 : 0).run()
    } else {
      await env.DB.prepare(`DELETE FROM maxi_market_watchlists WHERE employee_id=? AND symbol=?`)
        .bind(session.employee_id, asset.assetKey).run()
    }
    return json({ success: true, assetKey: asset.assetKey, symbol: asset.symbol, watching, isPublic: watching && Boolean(body.isPublic) }, 200, cors)
  }

  if (path === '/market/watchlist/visibility' && request.method === 'POST') {
    const session = await requireSession(request, env)
    await ensureMarketSocialTables(env.DB)
    const body = await readJson(request)
    const assetKey = cleanAssetKey(body.assetKey, httpError)
    const result = await env.DB.prepare(`UPDATE maxi_market_watchlists SET is_public=? WHERE employee_id=? AND symbol=?`)
      .bind(body.isPublic ? 1 : 0, session.employee_id, assetKey).run()
    if (!Number(result?.meta?.changes || 0)) throw httpError(404, 'Add this asset to your watchlist first.')
    return json({ success: true, assetKey, isPublic: Boolean(body.isPublic) }, 200, cors)
  }

  if (path === '/market/profile-watchlist' && request.method === 'GET') {
    await ensureMarketSocialTables(env.DB)
    const employeeId = Math.max(0, Number(url.searchParams.get('employeeId') || 0))
    const username = String(url.searchParams.get('username') || '').trim().replace(/^@/, '').toLowerCase().slice(0, 32)
    if (!employeeId && !username) throw httpError(400, 'Choose a Maxi profile.')
    const employee = employeeId
      ? await env.DB.prepare(`SELECT id,display_name,app_username FROM employees WHERE id=? AND status='ACTIVE'`).bind(employeeId).first()
      : await env.DB.prepare(`SELECT id,display_name,app_username FROM employees WHERE lower(app_username)=? AND status='ACTIVE'`).bind(username).first()
    if (!employee) throw httpError(404, 'Maxi profile not found.')
    const rows = await env.DB.prepare(`SELECT symbol,asset_symbol,asset_name,chain_id,token_address,image_url,is_public,created_at FROM maxi_market_watchlists WHERE employee_id=? AND is_public=1 ORDER BY created_at DESC LIMIT 30`)
      .bind(employee.id).all()
    return json({ success: true, employeeId: Number(employee.id), displayName: employee.display_name, items: (rows.results || []).map(watchlistRow) }, 200, cors)
  }

  if (path === '/stream/channels' && request.method === 'GET') {
    await ensureTables(env.DB)
    const rows = await env.DB.prepare(
      `SELECT c.employee_id,c.live_input_uid,c.playback_hls,c.playback_dash,c.status,c.keys_rotated_at,
              e.app_username,e.display_name,${authorImage},p.title,p.category,p.audience,p.notification_message,(SELECT starts_at FROM mf_show_times WHERE employee_id=c.employee_id) next_show,EXISTS(SELECT 1 FROM mf_studio_cast WHERE employee_id=c.employee_id) studio_cast,EXISTS(SELECT 1 FROM mf_plaza_cast WHERE employee_id=c.employee_id) plaza_cast
       FROM creator_stream_channels c
       JOIN creator_stream_access a ON a.employee_id=c.employee_id AND a.status='approved'
       JOIN employees e ON e.id=c.employee_id
       LEFT JOIN creator_stream_profiles p ON p.employee_id=c.employee_id
       WHERE c.status NOT IN ('blocked','restricted','disabled') AND COALESCE(p.audience,'Everyone')='Everyone'
       ORDER BY c.updated_at DESC LIMIT 100`,
    ).all()
    const channels = await Promise.all((rows.results || []).map(row => checkChannel(row, env, httpError)))
    observe('stream-directory',channels.some(c=>c.statusSource==='unknown')?'signal-unavailable':null)
    return json({ success: true, channels }, 200, cors)
  }

  if (path === '/stream/chat' && request.method === 'GET') {
    await ensureChatTables(env.DB)
    const channelUid = clean(url.searchParams.get('channel'), 80)
    if (!channelUid) throw httpError(400, 'Choose a live channel.')
    const channel = await chatChannel(env.DB, channelUid)
    if (!channel) throw httpError(404, 'Live channel not found.')
    const afterId = Math.max(0, Number(url.searchParams.get('afterId') || 0))
    const session = await optionalSession(request, env).catch(() => null)
    const viewer = await chatViewer(env.DB, session, channel)
    const rows = afterId
      ? await env.DB.prepare(`SELECT m.id,m.employee_id,m.body,m.created_at,e.display_name,e.app_username,${authorImage},e.primary_nft_mint
          FROM creator_stream_chat_messages m JOIN employees e ON e.id=m.employee_id
          WHERE m.channel_uid=? AND m.status='active' AND m.id>? ORDER BY m.id ASC LIMIT 100`).bind(channelUid, afterId).all()
      : await env.DB.prepare(`SELECT * FROM (SELECT m.id,m.employee_id,m.body,m.created_at,e.display_name,e.app_username,${authorImage},e.primary_nft_mint
          FROM creator_stream_chat_messages m JOIN employees e ON e.id=m.employee_id
          WHERE m.channel_uid=? AND m.status='active' ORDER BY m.id DESC LIMIT 75) ORDER BY id ASC`).bind(channelUid).all()
    // Reconcile just the viewer's retained window. Keep older clients on the original response.
    const sync = {}
    const firstId = Number(url.searchParams.get('firstId'))
    if (Number.isSafeInteger(firstId) && firstId>0 && firstId<=afterId && Number.isSafeInteger(afterId)) {
      // The existing (channel_uid,status,id) index makes an unchanged room an empty range read.
      const removed = await env.DB.prepare(`SELECT id FROM creator_stream_chat_messages
        WHERE channel_uid=? AND status='deleted' AND id BETWEEN ? AND ? LIMIT 251`).bind(channelUid,firstId,afterId).all()
      if (removed.results.length<=250) sync.removedIds=removed.results.map(row=>Number(row.id))
      else {
        const active = await env.DB.prepare(`SELECT id FROM creator_stream_chat_messages
          WHERE channel_uid=? AND status='active' AND id BETWEEN ? AND ? ORDER BY id DESC LIMIT 250`).bind(channelUid,firstId,afterId).all()
        sync.activeIds = active.results.map(row=>Number(row.id))
      }
    }
    return json({ success: true, channel: channelUid, ...sync, messages: (rows.results || []).map(chatMessage), viewer }, 200, cors)
  }

  if (path === '/stream/chat' && request.method === 'POST') {
    const session = await requireSession(request, env)
    await ensureChatTables(env.DB)
    const body = await readJson(request)
    const channelUid = clean(body.channel, 80)
    const message = cleanChatMessage(body.message, httpError)
    const channel = await chatChannel(env.DB, channelUid)
    if (!channel) throw httpError(404, 'Live channel not found.')
    const banned = await env.DB.prepare(`SELECT id FROM creator_stream_chat_restrictions WHERE channel_uid=? AND employee_id=? AND type='ban' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1`).bind(channelUid, session.employee_id).first()
    if (banned) throw httpError(403, 'You cannot chat in this channel.')
    const recent = await env.DB.prepare(`SELECT COUNT(*) count FROM creator_stream_chat_messages WHERE channel_uid=? AND employee_id=? AND created_at>=datetime('now','-8 seconds')`).bind(channelUid, session.employee_id).first()
    if (Number(recent?.count || 0) >= 3) throw httpError(429, 'Slow down for a moment before sending again.')
    const duplicate = await env.DB.prepare(`SELECT id FROM creator_stream_chat_messages WHERE channel_uid=? AND employee_id=? AND body=? AND created_at>=datetime('now','-30 seconds') LIMIT 1`).bind(channelUid, session.employee_id, message).first()
    if (duplicate) throw httpError(409, 'That message was already sent.')
    const result = await env.DB.prepare(`INSERT INTO creator_stream_chat_messages(channel_uid,employee_id,body,status,created_at) SELECT ?,?,?,'active',CURRENT_TIMESTAMP
      WHERE NOT EXISTS (SELECT 1 FROM creator_stream_chat_restrictions WHERE channel_uid=? AND employee_id=? AND type='ban'
        AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP))`).bind(channelUid, session.employee_id, message,channelUid,session.employee_id).run()
    if (!result.meta.changes) throw httpError(403, 'You cannot chat in this channel.')
    const row = await env.DB.prepare(`SELECT m.id,m.employee_id,m.body,m.created_at,e.display_name,e.app_username,${authorImage},e.primary_nft_mint FROM creator_stream_chat_messages m JOIN employees e ON e.id=m.employee_id WHERE m.id=?`).bind(result.meta.last_row_id).first()
    return json({ success: true, message: chatMessage(row) }, 201, cors)
  }

  if (path === '/stream/chat/moderate' && request.method === 'POST') {
    const session = await requireSession(request, env)
    await ensureChatTables(env.DB)
    const body = await readJson(request)
    const channelUid = clean(body.channel, 80)
    const channel = await chatChannel(env.DB, channelUid)
    if (!channel) throw httpError(404, 'Live channel not found.')
    if (Number(channel.employee_id) !== Number(session.employee_id)) throw httpError(403, 'Only the channel creator can moderate this chat.')
    const action = String(body.action || '').toLowerCase()
    if (action === 'delete') {
      const messageId = Math.max(0, Number(body.messageId || 0))
      await env.DB.prepare(`UPDATE creator_stream_chat_messages SET status='deleted',moderated_by=?,moderated_at=CURRENT_TIMESTAMP WHERE id=? AND channel_uid=?`).bind(session.employee_id, messageId, channelUid).run()
      return json({ success: true, action, messageId }, 200, cors)
    }
    if (action === 'ban') {
      const employeeId = Math.max(0, Number(body.employeeId || 0))
      if (!employeeId || employeeId === Number(session.employee_id)) throw httpError(400, 'Choose another viewer.')
      await env.DB.prepare(`INSERT INTO creator_stream_chat_restrictions(channel_uid,employee_id,type,reason,created_by,created_at) VALUES(?,?,'ban','Channel moderation',?,CURRENT_TIMESTAMP) ON CONFLICT(channel_uid,employee_id,type) DO UPDATE SET expires_at=NULL,created_by=excluded.created_by,created_at=CURRENT_TIMESTAMP`).bind(channelUid, employeeId, session.employee_id).run()
      await env.DB.prepare(`UPDATE creator_stream_chat_messages SET status='deleted',moderated_by=?,moderated_at=CURRENT_TIMESTAMP WHERE channel_uid=? AND employee_id=? AND status='active'`).bind(session.employee_id, channelUid, employeeId).run()
      return json({ success: true, action, employeeId }, 200, cors)
    }
    throw httpError(400, 'Choose a valid moderation action.')
  }

  if(['/stream/creator/application','/admin/stream/applications'].includes(path)){
    await ensureTables(env.DB)
    return applications(request,path,env,cors,helpers,cloudflare)
  }
  if(path==='/stream/creator/drive'){
    await ensureTables(env.DB)
    return driveControl(request,env,{...helpers,approvedInput:async session=>{
      if(await held(env.DB,session.employee_id)||(await accessFor(env,session,helpers)).status!=='approved')
        throw httpError(403,'Approved creator access required.')
      const row=await env.DB.prepare("SELECT live_input_uid FROM creator_stream_channels c JOIN creator_stream_access a ON c.employee_id=a.employee_id WHERE c.employee_id=? AND c.status='ready' AND a.status='approved'").bind(session.employee_id).first()
      if(!row)return null
      const videos=await cloudflare(env,'/stream/live_inputs/'+row.live_input_uid+'/videos',{signal:AbortSignal.timeout(6000)},httpError)
      if(!Array.isArray(videos)||videos.some(v=>v.status?.state==='live-inprogress'))throw httpError(409,'Enable automatic saving before you start streaming.')
      return row.live_input_uid
    }},cors)
  }
  if(path==='/stream/creator/outputs'&&['GET','POST'].includes(request.method)){
    const session=await requireSession(request,env)
    await securityLimit()
    const body=request.method==='POST'?await readJson(request,512):null
    const enabled=env.DESK_SIMULCAST==='open'
    if(!enabled&&body?.action!=='remove')throw httpError(403,'Simulcasting is not enabled.')
    await ensureTables(env.DB)
    const channel=await channelFor(env.DB,session.employee_id)
    if(!channel)throw httpError(404,'Create your creator channel first.')
    if(body?.action==='add'){
      await authorize(env,session,helpers,cloudflare)
      if(!(await memberAccess(env,session,helpers)).active)
        throw httpError(403,'Membership required.')
    }
    return json({success:true,outputs:await outputs(env,channel.live_input_uid,body,enabled)},200,cors)
  }

  if (path === '/stream/creator/channel' && request.method === 'GET') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    if(await held(env.DB,session.employee_id))return json({success:true,access:{status:'denied',reason:'Broadcasting is paused by MAXI HQ.'},channel:null},200,cors)
    const access = await accessFor(env,session,helpers,true)
    if(access.status!=='approved')return json({success:true,access,channel:null},200,cors)
    const channel = await channelFor(env.DB, session.employee_id)
    if(['blocked','restricted'].includes(channel?.status))return json({success:true,access,channel:null,resume:true},200,cors)
    return json({ success: true, access, channel: channel ? await checkChannel(channel, env, httpError, true) : null }, 200, cors)
  }

  if (path === '/stream/creator/channel' && request.method === 'PATCH') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    await securityLimit()
    await authorize(env,session,helpers,cloudflare)
    const body = await readJson(request)
    const title = clean(body.title, 100)
    const category = clean(body.category, 40) || 'Live'
    const audience = clean(body.audience, 30) || 'Everyone'
    if (audience !== 'Everyone') throw httpError(400,'Only public live broadcasts are supported.')
    const nextShow = body.nextShow ? new Date(body.nextShow) : null
    if (nextShow && !Number.isFinite(nextShow.getTime())) throw httpError(400,'Choose a valid date.')
    const notification = clean(body.notificationMessage, 180)
    await env.DB.prepare(`INSERT INTO creator_stream_profiles(employee_id,title,category,audience,notification_message,updated_at)
      VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)
      ON CONFLICT(employee_id) DO UPDATE SET title=excluded.title,category=excluded.category,audience=excluded.audience,
      notification_message=excluded.notification_message,updated_at=CURRENT_TIMESTAMP`)
      .bind(session.employee_id, title, category, audience, notification).run()
    if(typeof body.studioCast==='boolean')await env.DB.prepare(body.studioCast?'INSERT OR IGNORE INTO mf_studio_cast(employee_id) VALUES(?)':'DELETE FROM mf_studio_cast WHERE employee_id=?').bind(session.employee_id).run()
    if (typeof body.plazaCast==='boolean')await env.DB.prepare(body.plazaCast?'INSERT OR IGNORE INTO mf_plaza_cast(employee_id) VALUES(?)':'DELETE FROM mf_plaza_cast WHERE employee_id=?').bind(session.employee_id).run()
    if (body.nextShow !== undefined) await env.DB.prepare('INSERT INTO mf_show_times(employee_id,starts_at) VALUES(?,?) ON CONFLICT(employee_id) DO UPDATE SET starts_at=excluded.starts_at').bind(session.employee_id,nextShow?.toISOString()||null).run()
    const channel = await channelFor(env.DB, session.employee_id)
    return json({ success: true, channel: channel ? publicChannel(channel) : { title, category, audience, notificationMessage: notification } }, 200, cors)
  }

  if (path === '/stream/creator/channel/provision' && request.method === 'POST') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    await securityLimit()
    await authorize(env,session,helpers,cloudflare)
    let channel = await channelFor(env.DB, session.employee_id)
    if (channel) return json({ success: true, created: false, channel: publicChannel(channel) }, 200, cors)

    const employee = await env.DB.prepare('SELECT display_name,employee_number FROM employees WHERE id=?')
      .bind(session.employee_id).first()
    const input = await cloudflare(env, '/stream/live_inputs', {
      method: 'POST',
      body: JSON.stringify({
        defaultCreator: String(session.employee_id),
        meta: {
          name: `Maxi Friends · ${employee?.display_name || 'Creator'}`,
          maxiEmployeeId: String(session.employee_id),
          maxiEmployeeNumber: String(employee?.employee_number || ''),
        },
        preferLowLatency: true,
        recording: {
          mode: 'automatic',
          timeoutSeconds: 0,
          requireSignedURLs: true,
          allowedOrigins: ['maxifriends.com', 'www.maxifriends.com'],
        },
      }),
      headers: { 'Idempotency-Key': `maxi-friends-creator-${session.employee_id}` },
    }, httpError)
    await saveChannel(env.DB, session.employee_id, input)
    channel = await channelFor(env.DB, session.employee_id)
    return json({ success: true, created: true, channel: publicChannel(channel), credentials: credentials(input) }, 201, cors)
  }

  if (path === '/stream/creator/channel/credentials' && request.method === 'GET') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    await securityLimit()
    await authorize(env,session,helpers,cloudflare)
    const channel = await channelFor(env.DB, session.employee_id)
    if (!channel) throw httpError(404, 'Create your creator channel first.')
    const input = await cloudflare(env, `/stream/live_inputs/${channel.live_input_uid}`, {}, httpError)
    return json({ success: true, credentials: credentials(input), keysRotatedAt: input.keysRotatedAt || null }, 200, cors)
  }

  if (path === '/stream/creator/channel/rotate' && request.method === 'POST') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    await securityLimit()
    await authorize(env,session,helpers,cloudflare)
    const channel = await channelFor(env.DB, session.employee_id)
    if (!channel) throw httpError(404, 'Create your creator channel first.')
    const input = await cloudflare(env, `/stream/live_inputs/${channel.live_input_uid}/rotate_keys`, { method: 'POST' }, httpError)
    await saveChannel(env.DB, session.employee_id, input)
    return json({ success: true, credentials: credentials(input), keysRotatedAt: input.keysRotatedAt || null }, 200, cors)
  }

  if (path === '/admin/stream/creators' && request.method === 'GET') {
    await helpers.requireManager(request, env)
    await ensureTables(env.DB)
    const rows = await env.DB.prepare(
      `SELECT e.id employee_id,e.display_name,e.employee_number,e.wallet_address,e.primary_nft_image,
              COALESCE(a.status,'not_requested') access_status,a.approved_at,a.updated_at,
              c.live_input_uid,c.status channel_status,c.playback_hls
       FROM employees e
       LEFT JOIN creator_stream_access a ON a.employee_id=e.id
       LEFT JOIN creator_stream_channels c ON c.employee_id=e.id
       WHERE e.status='ACTIVE' ORDER BY e.display_name ASC LIMIT 500`,
    ).all()
    return json({ success: true, creators: rows.results || [] }, 200, cors)
  }

  if (path === '/admin/stream/creators/approval')throw httpError(410,'Review streaming applications in Manager Tools.')

  return null
}

const MARKET_SYMBOLS = new Set(['BTC','ETH','SOL','USDT','USDC','XRP','BNB','DOGE','ADA','AVAX','LINK','DOT'])
function marketSymbol(value, httpError) {
  const symbol = String(value || '').trim().replace(/^\$/, '').toUpperCase()
  if (!/^[A-Z0-9._-]{1,24}$/.test(symbol)) throw httpError(400, 'Choose a supported market asset.')
  return symbol
}

export async function ensureMarketSocialTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_market_watchlists(
    employee_id INTEGER NOT NULL,
    symbol TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(employee_id,symbol)
  )`).run()
  for (const statement of [
    `ALTER TABLE maxi_market_watchlists ADD COLUMN asset_symbol TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE maxi_market_watchlists ADD COLUMN asset_name TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE maxi_market_watchlists ADD COLUMN chain_id TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE maxi_market_watchlists ADD COLUMN token_address TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE maxi_market_watchlists ADD COLUMN image_url TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE maxi_market_watchlists ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0`,
  ]) {
    try { await db.prepare(statement).run() } catch (error) { if (!/duplicate column/i.test(String(error?.message || error))) throw error }
  }
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_market_watchlists_symbol ON maxi_market_watchlists(symbol,created_at)`).run()
}

function cleanAssetKey(value, httpError) {
  const key = String(value || '').trim().slice(0, 180)
  if (!/^[a-z0-9._:-]{2,180}$/i.test(key)) throw httpError(400, 'Choose a valid market asset.')
  return key
}

function watchlistAsset(body, httpError) {
  const symbol = String(body.symbol || '').trim().replace(/^\$/, '').toUpperCase().slice(0, 24)
  const chainId = String(body.chainId || '').trim().toLowerCase().slice(0, 32)
  const tokenAddress = String(body.tokenAddress || '').trim().slice(0, 120)
  const assetKey = cleanAssetKey(body.assetKey || (chainId && tokenAddress ? `${chainId}:${tokenAddress}` : symbol), httpError)
  if (!symbol || !/^[A-Z0-9._-]{1,24}$/.test(symbol)) throw httpError(400, 'Choose a valid market asset.')
  return {
    assetKey, symbol,
    name: String(body.name || symbol).trim().slice(0, 80),
    chainId, tokenAddress,
    image: /^https:\/\//i.test(String(body.image || '')) ? String(body.image).slice(0, 500) : '',
  }
}

function watchlistRow(row) {
  const assetKey = String(row.symbol || '')
  return {
    assetKey,
    symbol: String(row.asset_symbol || (assetKey.includes(':') ? '' : assetKey)).toUpperCase(),
    name: String(row.asset_name || row.asset_symbol || assetKey),
    chainId: String(row.chain_id || ''), tokenAddress: String(row.token_address || ''),
    image: String(row.image_url || ''), isPublic: Boolean(row.is_public), createdAt: row.created_at,
  }
}

export async function ensureTables(db) {
  if (!db) throw Object.assign(new Error('D1 database binding DB is not configured.'), { status: 500 })
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS mf_studio_cast(employee_id INTEGER PRIMARY KEY)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS mf_plaza_cast(employee_id INTEGER PRIMARY KEY)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS mf_show_times(employee_id INTEGER PRIMARY KEY, starts_at TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS creator_stream_access (
      employee_id INTEGER PRIMARY KEY,status TEXT NOT NULL DEFAULT 'pending',approved_by INTEGER,
      approved_at TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS creator_stream_channels (
      employee_id INTEGER PRIMARY KEY,live_input_uid TEXT NOT NULL UNIQUE,playback_hls TEXT NOT NULL DEFAULT '',
      playback_dash TEXT NOT NULL DEFAULT '',rtmps_url TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'ready',
      keys_rotated_at TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS creator_stream_profiles (
      employee_id INTEGER PRIMARY KEY,title TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT 'Live',
      audience TEXT NOT NULL DEFAULT 'Everyone',notification_message TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
  ])
}

async function ensureChatTables(db) {
  await ensureTables(db)
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS creator_stream_chat_messages(
      id INTEGER PRIMARY KEY AUTOINCREMENT,channel_uid TEXT NOT NULL,employee_id INTEGER NOT NULL,body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',moderated_by INTEGER,moderated_at TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_stream_chat_channel ON creator_stream_chat_messages(channel_uid,status,id)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS creator_stream_chat_restrictions(
      id INTEGER PRIMARY KEY AUTOINCREMENT,channel_uid TEXT NOT NULL,employee_id INTEGER NOT NULL,type TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',expires_at TEXT,created_by INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(channel_uid,employee_id,type))`),
  ])
}

async function chatChannel(db, uid) {
  if (!uid) return null
  return db.prepare(`SELECT c.employee_id,c.live_input_uid,e.display_name FROM creator_stream_channels c JOIN creator_stream_access a ON a.employee_id=c.employee_id AND a.status='approved' JOIN employees e ON e.id=c.employee_id WHERE c.live_input_uid=? AND c.status NOT IN ('blocked','restricted','disabled')`).bind(uid).first()
}

async function chatViewer(db, session, channel) {
  if (!session) return { signedIn: false, canSend: false, canModerate: false }
  const employee = await db.prepare(`SELECT display_name, EXISTS(SELECT 1 FROM creator_stream_chat_restrictions
    WHERE channel_uid=? AND employee_id=? AND type='ban' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)) banned
    FROM employees WHERE id=?`).bind(channel.live_input_uid,session.employee_id,session.employee_id).first()
  return { signedIn: true, canSend: !!employee && !employee.banned, canModerate: Number(channel.employee_id) === Number(session.employee_id), employeeId: Number(session.employee_id), displayName: employee?.display_name || 'Maxi' }
}

function chatMessage(row) {
  return { id: Number(row?.id || 0), employeeId: Number(row?.employee_id || 0), body: String(row?.body || ''), createdAt: row?.created_at,
    displayName: row?.display_name || 'Maxi', username: row?.app_username || '', avatarUrl: row?.primary_nft_image || '', verified: Boolean(String(row?.primary_nft_mint || '').trim()) }
}

function cleanChatMessage(value, httpError) {
  const message = String(value || '').replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s{3,}/g, ' ').trim().slice(0, 280)
  if (!message) throw httpError(400, 'Write a message first.')
  return message
}

async function channelFor(db, employeeId) {
  return db.prepare(`SELECT c.*,e.display_name,${authorImage},p.title,p.category,p.audience,p.notification_message,(SELECT starts_at FROM mf_show_times WHERE employee_id=c.employee_id) next_show,EXISTS(SELECT 1 FROM mf_studio_cast WHERE employee_id=c.employee_id) studio_cast,EXISTS(SELECT 1 FROM mf_plaza_cast WHERE employee_id=c.employee_id) plaza_cast
    FROM creator_stream_channels c JOIN employees e ON e.id=c.employee_id
    LEFT JOIN creator_stream_profiles p ON p.employee_id=c.employee_id WHERE c.employee_id=?`).bind(employeeId).first()
}

async function cloudflare(env, path, init, httpError) {
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim()
  const token = String(env.CLOUDFLARE_STREAM_API_TOKEN || '').trim()
  if (!accountId || !token) throw httpError(503, 'Streaming provisioning is not configured yet.')
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) }
  const response = await fetch(`${CF_API}/accounts/${accountId}${path}`, { ...init, headers })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.success || !payload?.result) {
    console.error('Cloudflare Stream API request failed', { status: response.status, errors: payload?.errors || [] })
    throw httpError(502, 'Cloudflare could not prepare this creator channel. Try again shortly.')
  }
  return payload.result
}

async function saveChannel(db, employeeId, input) {
  await db.prepare(
    `INSERT INTO creator_stream_channels(employee_id,live_input_uid,playback_hls,playback_dash,rtmps_url,status,keys_rotated_at,updated_at)
     VALUES(?,?,?,?,?,'ready',?,CURRENT_TIMESTAMP)
     ON CONFLICT(employee_id) DO UPDATE SET live_input_uid=excluded.live_input_uid,playback_hls=excluded.playback_hls,
     playback_dash=excluded.playback_dash,rtmps_url=excluded.rtmps_url,status='ready',keys_rotated_at=excluded.keys_rotated_at,
     updated_at=CURRENT_TIMESTAMP`,
  ).bind(employeeId, String(input.uid || ''), String(input.playback?.hls || ''), String(input.playback?.dash || ''),
    String(input.rtmps?.url || ''), input.keysRotatedAt || null).run()
}

function credentials(input) {
  return {
    serverUrl: String(input.rtmps?.url || ''),
    streamKey: String(input.rtmps?.streamKey || ''),
    srtUrl: String(input.srt?.url || ''),
    srtStreamId: String(input.srt?.streamId || ''),
    srtPassphrase: String(input.srt?.passphrase || ''),
  }
}

function clean(value, max) {
  return String(value || '').replace(/[<>]/g, '').trim().slice(0, max)
}

// The newest video for an automatic live input is the active broadcast, if any.
// Only cache the boolean, never the Stream response or OBS credentials.
async function playbackStatus(channel, env, httpError) {
  const uid = encodeURIComponent(channel.uid)
  const cache = globalThis.caches?.default
  const key = 'https://maxi-friends-beta.foolyonsol.workers.dev/_broadcast/' + uid
  const cached = await cache?.match(key).catch(() => null)
  if (cached) return cached.json()
  const videos = await cloudflare(env, `/stream/live_inputs/${uid}/videos`, { signal: AbortSignal.timeout(4000) }, httpError)
  if (!Array.isArray(videos) || (videos.length && !videos[0]?.status?.state)) return null
  const status = { live: videos[0]?.status?.state === 'live-inprogress' }
  if (cache) await cache.put(key, Response.json(status, { headers: { 'Cache-Control': 'public, max-age=5' } })).catch(() => {})
  return status
}

// Account-wide storage blocks new broadcasts even after OBS connects.
// Share only a health flag with Creator Studio. Do not publish usage or billing.
async function streamCapacity(env, httpError, capture) {
  const cache = globalThis.caches?.default
  const key = 'https://maxi-friends-beta.foolyonsol.workers.dev/_stream-capacity/' + encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)
  const cached = !capture && await cache?.match(key).catch(() => null)
  if (cached) return cached.json()
  const usage = await cloudflare(env, '/stream/storage-usage', { signal: AbortSignal.timeout(2200) }, httpError)
  const { totalStorageMinutes: used, totalStorageMinutesLimit: limit } = usage
  if (!Number.isFinite(used) || used < 0 || !Number.isFinite(limit) || limit <= 0) return 'unknown'
  capture?.(usage)
  const level = used >= limit ? 'full' : used >= limit * 0.8 ? 'low' : 'ok'
  if (cache) await cache.put(key, Response.json(level, { headers: { 'Cache-Control': 'public, max-age=30' } })).catch(() => {})
  return level
}

// Keep the account numbers private. Sample even when no creator has Studio open.
export async function monitorStorage(env,ownerWallet,ensureNotifications) {
  let usage
  const level=await streamCapacity(env,()=>Error('Storage check failed'),value=>{usage=value}).catch(()=>'unknown')
  observe('stream-storage',level==='ok'?null:'storage-'+level)
  if(level==='low') console.warn('Stream storage at least 80% used')
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS mf_stream_capacity(id INTEGER PRIMARY KEY,checked INTEGER,level TEXT)').run()
  await env.DB.prepare('INSERT OR REPLACE INTO mf_stream_capacity(id,checked,level) VALUES(1,?,?)').bind(Date.now(),level).run()
  if(ownerWallet&&usage)await storageSample(env,usage,ownerWallet,ensureNotifications)
}

async function checkChannel(row, env, httpError, studio = false) {
  const base = publicChannel(row)
  if (!base.enabled) return base
  const getInput = () => cloudflare(env, `/stream/live_inputs/${base.uid}`, { signal: AbortSignal.timeout(3200) }, httpError).catch(() => null)
  const [playback, diagnostics, capacity] = await Promise.all([
    playbackStatus(base, env, httpError).catch(() => null), studio ? getInput() : null,
    studio ? streamCapacity(env, httpError).catch(() => 'unknown') : null,
  ])
  const input = studio || playback ? diagnostics : await getInput()
  const channel = publicChannel(row, input)
  if (studio) {
    channel.capacity = capacity
    observe('stream-storage',capacity==='full'?'storage-full':capacity==='unknown'?'unavailable':null)
    observe('stream-playback',!playback&&!input?'unavailable':channel.isLive && playback && !playback.live?'signal-missing':null)
  }
  if (playback && channel.enabled) {
    const receiving = channel.isLive
    channel.isLive = playback.live
    channel.inputState = playback.live ? 'live' : receiving ? 'starting' : input && channel.inputState !== 'checking' ? channel.inputState : 'disconnected'
    channel.statusSource = 'playback'
  } else if (capacity === 'full') {
    // An accepted encoder connection alone cannot prove playback at quota.
    channel.isLive = false
  }
  return channel
}

function publicChannel(row, input = null) {
  const raw = input?.status
  const state = String(raw?.current?.state || raw?.state || (typeof raw === 'string' ? raw : '') || (input?.uid && raw == null ? 'disconnected' : '')).toLowerCase()
  const enabled = row.status !== 'disabled' && input?.enabled !== false
  const code = /^https:\/\/customer-([a-z0-9]+)\.cloudflarestream\.com\//i.exec(row.playback_hls || row.playback_dash || '')?.[1]
  return {
    employeeId: Number(row.employee_id), uid: row.live_input_uid, username:row.app_username||'', displayName: row.display_name || '',
    avatarUrl: row.primary_nft_image || '', playbackHls: row.playback_hls || '', playbackDash: row.playback_dash || '',
    status: row.status || 'ready', inputState: !enabled ? 'disabled' : state || 'checking',
    isLive: enabled && ['connected', 'reconnected', 'live', 'active'].includes(state),
    enabled, statusSource: state ? 'input' : 'unknown',
    customerCode: code || 'ko2dihwrdhm1mxrf', title: row.title || '', category: row.category || 'Live',
    studioCast: !!row.studio_cast, plazaCast: !!row.plaza_cast, nextShow: row.next_show || null, audience: row.audience || 'Everyone', notificationMessage: row.notification_message || '',
    keysRotatedAt: input?.keysRotatedAt || row.keys_rotated_at || null,
  }
}
