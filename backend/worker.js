import {maximalist} from './maximalist.js'
import {livePlus} from './buck-eligibility.js'
import {installJobBucks,jobTerms,noJobDeposit,reserveJob,finishJob,cancelJob,jobDetail} from './job-bucks.js'
import {communityWatch,watchTick} from './community-watch.js'
import {listingFields} from './network-roles.js'
import {creditFeed,saveCredit} from './clip-credit.js'
import {friendsSample} from './friends.js'
import {processDrive} from './live-drive.js'
import {merchApi,processMerch} from './merch-commerce.js'
import {manageBlocks,floorSwitch,emailWriter,firstDay,checkLink,blocked,visible,socialTable,sameBody,recent,pauseMessage} from './floor-policy.js'
import {desk} from './desk.js'
import {resolveClip,expireClips,listClips as publicClips} from './clip-share.js'
import {expireMail} from './mail.js'
import {tokenPreview} from './token-preview.js'
import {postPreview} from './post-preview.js'
import {scheduleFloor,publishDue} from './floor-schedule.js'
import {tokenCommunity,refreshClaimPayments} from './token-community.js'
import {support} from './support.js'
import {coffee} from './coffee.js'
import {billing,entitlement} from './plus.js'
import {boardroom} from './boardroom.js'
import {ideas} from './ideas.js'
import {access} from './access.js'
import {district} from "./district.js"
import {shift,recordPunch} from './shift.js'
import {ensureChatGifts} from './bucks.js'
export {WorldRoom} from './world-room.js'
import {shop} from './shop.js'
import {reserve,recordAndSend,finish,credit} from './job-ledger.js'
import {seasons,maintenance} from './seasons.js'
import {socket as audioSocket} from './season-voice.js'
import {community,refreshCommunity} from './community.js'
import {gather,runGather} from "./gather.js"
import {observe} from './health.js'
import {sampleMarkets} from './radar.js'
import {ownedArtwork} from './collectibles.js'
import {floorReview,floorImage} from './floor-tools.js'
import { maintainStreams } from './live-only.js'
import {shieldTick} from './stream-shield.js'
import { reviewSigning, handleCreatorStreamRoute, auditStreams, monitorStorage, sampleLive } from './stream-backend.js'

// Maxi Mart Worker v0.14.0 — NFT-only career progression, paid-job XP and desktop-ready profile contracts,
// plus workforce discovery, unique usernames, mutual-interest matching,
// native-intercom metadata, team push notifications, notification inbox/preferences,
// calendar-first team scheduling, manager controls and the v2.1 mobile polish pass, plus v0.11.0 Team Hub,
// plus Project Radar, team-logo upload, team roles, public voice-room discovery/access control,
// real Market activity and the
// official-collection event scanner, plus the v0.10.0 optional ORE features (switched
// off unless ORE_ENABLED=1): the stORE Stash, legacy bonus history and the ORE Staker badge. Routes /ore/config,
// /ore/state, /ore/prefs, /ore/prepare, /ore/submit, /ore/action; see the ORE section at the end and ORE-INTEGRATION.md.
// v0.9.2: v0.8.1 plus mainnet x402 hardening (wallet guard
// layouts, PayAI merchant auth, blockhash-proven settlement recovery, finalized-only payouts), wallet-first onboarding
// intents, lossless Worker -> MF holder upgrade, Stupid MF reward review, team-owner Alpha Rooms and holder post boosts.
// Earlier: v0.6.3 plus x402 job funding, vault payouts, refunds, fee sweeps and reconciliation.
// New routes: /jobs/x402/config, /jobs/x402/blockhash, /jobs/x402/wallet, /jobs/fund, /jobs/fund/confirm, /jobs/funding-status, /jobs/release, /jobs/refund,
// /admin/jobs/escrow, /admin/jobs/escrow/resolve, /admin/jobs/escrow/sweep, /admin/jobs/escrow/reconcile.
// Cron Trigger handler: scheduled(). See X402-INTEGRATION.md and PRODUCTION-SETUP.md.
const OFFICIAL_COLLECTION = 'FD2k6uSYStUdw9g3PmBHWVcs7btAfxCMFRutUpyeB7nV'
const ALLOWED_ORIGINS = [
  'https://maxifriends.com',
  'https://www.maxifriends.com',
  'https://www.stupidmfs.com',
  'https://stupidmfs.com',
  'https://thestupidmfs.github.io',
  'https://thestupidmfs.com',
  'https://www.thestupidmfs.com',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
]

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request.headers.get('Origin') || '')
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

    const path=new URL(request.url).pathname
    const monitor=request.method==='POST' && (/^\/auth\/(session|challenge)$/.test(path)?'authentication':/^\/floor\//.test(path)?'social-write':'')
    try {
      const response=await routeRequest(request, env, cors, ctx)
      if(monitor && response.ok)observe(monitor,null)
      return response
    } catch (error) {
      const requestId = crypto.randomUUID()
      const status = Number(error?.status || 500)
      if(status>=500)console.error('Worker request failed', { requestId, status })
      if(monitor && (status>=500 || status===429 || (monitor==='authentication' && [401,403].includes(status))))observe(monitor,'http-'+status)
      return json(
        {
          success: false,
          error:
            status < 500
              ? error?.message || 'The request could not be completed.'
              : 'The Maxi Friends personnel system is unavailable right now.',
          requestId,
          ...(status < 500 && error?.alreadyFunded ? { alreadyFunded: true } : {}),
          ...(status < 500 && error?.extra && typeof error.extra === 'object' ? error.extra : {}),
        },
        status,
        cors,
      )
    }
  },
  // Cron Trigger (Cloudflare / Worker / Settings / Triggers / Cron: */10 * * * *): finishes pending payouts,
  // recovers interrupted settlements, expires stale quotes and emails the manager about problems. ORE actions are
  // settled on their own, so a payment problem never holds them up (and the reverse).
  async scheduled(event, env, ctx) {
    if (event.cron === '* * * * *') {
      const jobs = await Promise.allSettled([
        maintainStreams(env, Math.floor(event.scheduledTime / 60000),async(row,videos,m)=>{
          await sampleLive(env,row,videos,m)
          try{await friendsSample(env,row,videos,m,pacificDate(),ownedNfts,entitlement)}catch{console.warn('Activity sample unavailable')}
          try{await reviewSigning(env,row,videos)}catch{console.warn('Signing review unavailable')}
        }),
        publishDue(env,announceFloorPost),
        auditStreams(env,Math.floor(event.scheduledTime/60000),ownedNfts), expireClips(env), monitorStorage(env,MANAGER_WALLET,ensureNotificationTables), processDrive(env)
      ])
      try{await shieldTick(env,MANAGER_WALLET,ensureNotificationTables)}catch{console.warn('Shield telemetry unavailable')}
      // Give stream settlement priority. Isolate market provider failures.
      try{await watchTick(env,{ownedNfts},event.scheduledTime)}catch{console.warn('Community Watch scan deferred')}
      observe('stream-maintenance',jobs[0].status==='fulfilled'?null:'maintenance-failed')
      if (jobs[1].status==='rejected') console.error('Scheduled Floor publication failed')
      const failed = jobs.find(job=>job.status==='rejected')
      if (failed) throw failed.reason
      return
    }
    const work = Promise.all([
      event.cron==='*/10 * * * *' && sampleMarkets(env.DB,event.scheduledTime)
        .then(()=>observe('market-sampling',null))
        .catch(()=>observe('market-sampling','sample-unavailable')),
      processMerch({...env,MERCH_PAYOUTS:'off'}).catch(()=>console.warn('Merch update deferred')),
      refreshClaimPayments(env,{ctx,ensureNotificationTables}).catch(()=>console.warn('Claim payment refresh failed')),
      expireMail(env).catch(()=>console.warn('Email cleanup failed')),
      maintenance(env,communityHooks()).catch(()=>console.error('Season refresh failed')),
      refreshCommunity(env,communityHooks()).catch(()=>console.error('Community refresh failed')),
      runGather(env,{ensureNotificationTables}).catch(()=>console.error("Gather refresh failed")),
      reconcileEscrow(env, 'cron').catch((error) => console.error('x402 reconcile failed', error)),
      reconcileOre(env).catch((error) => console.error('ORE reconcile failed', error)),
    ])
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(work)
    else await work
  },
}

// Routing table (v0.7.0+: split out of fetch() so thrown errors are caught and returned as JSON).
function communityHooks(){
  return {ownedNfts,isPlatformOwner,portalRole,requireSession,optionalSession,readJson,json,securityRateLimit,ensureJobsTables,ensureNotificationTables,ensureDiscoveryTables,ensureV23Tables}
}
async function routeRequest(request, env, cors, ctx) {
    // Retain signed payment events and authenticated order history for prior orders.
    const merchUrl=new URL(request.url)
    if(merchUrl.pathname.startsWith('/merch-api/')){
      if(merchUrl.pathname==='/merch-api/list')return json({success:true,items:[]},200,cors)
      if(!['/merch-api/events','/merch-api/orders'].includes(merchUrl.pathname))return json({success:false,error:'Store closed.'},410,cors)
      return merchApi(request,merchUrl,{...env,MERCH_PAYOUTS:'off'},cors,{...communityHooks(),requireManager})
    }
    if(/^\/token\/(community|stuck)\/merch(?:-|$)/.test(merchUrl.pathname))return json({success:false,error:'Store closed.'},410,cors)
    if(new URL(request.url).pathname==='/seasons/socket')return audioSocket(request,env)
    if(new URL(request.url).pathname.startsWith('/seasons/'))return seasons(request,env,cors,communityHooks())
    if(new URL(request.url).pathname.startsWith('/community/'))return community(request,env,cors,communityHooks())
    const url = new URL(request.url)
    if(url.pathname==='/stream/clips'&&request.method==='GET')return json({success:true,...await publicClips(env.DB,url.searchParams)},200,cors)
    if(url.pathname==='/stream/clip'){
      const write=request.method==='POST'
      if(!write&&request.method!=='GET')throw httpError(405,'Unsupported method.')
      if(write)await securityRateLimit(request,env,'clip-save',12,3600)
      const link=write?(await readJson(request,1024)).clip:'https://maxifriends.com/live/clip/?id='+url.searchParams.get('id')
      return json({success:true,...await resolveClip(env,link,write)},200,cors)
    }
    if(url.pathname.startsWith('/p/')||url.pathname.startsWith('/media/'))return postPreview(request,url,env,cors)
    // Pause the game service, including old clients and invite links. Keep all saves.
    if(url.pathname.startsWith('/world/')||['/district/events','/district/rsvp'].includes(url.pathname))
      return json({success:false,error:'Play is currently unavailable.'},410,cors)
    if(url.pathname.startsWith('/token/stuck/')||url.pathname.startsWith('/token/community/'))return tokenCommunity(request,url,env,cors,{ctx,...communityHooks(),requireManager})
    if(url.pathname.startsWith('/token/'))return tokenPreview(request,url)
    if(url.pathname.startsWith('/watch/'))return communityWatch(request,url,env,cors,communityHooks())
    if(url.pathname.startsWith('/help/'))return support(request,url,env,cors,{ctx,...communityHooks(),requireManager,sha256,MANAGER_WALLET})
    if(url.pathname.startsWith('/coffee/'))return coffee(request,url,env,cors,{ctx,requireManager,json,readJson,securityRateLimit})
    if(url.pathname.startsWith('/desk/'))return desk(request,url,env,cors,communityHooks())
    if(url.pathname.startsWith('/plus/'))return billing(request,url,env,cors,{requireSession,securityRateLimit,readJson,ownedNfts,json})
    if(url.pathname.startsWith('/boardroom/'))return boardroom(request,url,env,cors,{requireModerator,requireSession,optionalSession,json,readJson,securityRateLimit,ensureDiscoveryTables,ensureJobsTables,ensureTeamsTables})
    if(url.pathname.startsWith('/maximalist/')){
      const data=await maximalist(request,env,{requireSession,optionalSession,ensureDiscoveryTables,ensureTeamsTables,
        readJson,securityRateLimit,pacificDate,addDays,httpError})
      return json({success:true,...data},200,cors)
    }
    if(url.pathname.startsWith('/ideas/'))return ideas(request,url,env,cors,{requireSession,optionalSession,requireModerator,json,readJson,securityRateLimit,pacificDate})
    if(url.pathname.startsWith('/access/'))return access(request,url,env,cors,{ctx,json,readJson,securityRateLimit,sha256,ensureMarketplaceAccounts,createEmployeeNumber,issueEmployeeSession,requireModerator,requireSession,portalRole})
    if(url.pathname.startsWith('/district/'))return district(request,url,env,cors,{requireSession,json,readJson,securityRateLimit,ownedNfts,isPlatformOwner,sha256,ensureJobsTables,ensureConversation,ensureDiscoveryTables,pacificDate,ensureV23Tables})
    if(url.pathname.startsWith('/shift/'))return shift(request,url,env,cors,{isPlatformOwner,requireSession,json,readJson,securityRateLimit,pacificDate,ownedNfts,sha256,ensureDiscoveryTables,ensureJobsTables,ensureMaxiCalendarTables,notifyEmployees,ctx})
    // No new deposits. Keep status, confirmation of prior transfers, refunds and release available.
    if(['/jobs/funding-quote','/jobs/fund','/jobs/x402/blockhash','/jobs/x402/wallet','/jobs/verify-paid'].includes(url.pathname))
      throw httpError(410,'New crypto funding is closed. Network jobs use MAXI Bucks.')
    if(url.pathname==='/jobs/x402/config')return json({success:true,enabled:false,configured:false},200,cors)
    if(url.pathname.startsWith("/shop/"))return shop(request,url,env,cors,{ensureConversation,ensureJobsTables,requireSession,json,readJson,securityRateLimit,sha256,manager:MANAGER_WALLET})
    if(url.pathname.startsWith("/gather/"))return gather(request,url,env,cors,{requireSession,optionalSession,json,readJson,securityRateLimit,ensureNotificationTables,ownedNfts,isPlatformOwner})
    const streamResponse = await handleCreatorStreamRoute(request, url, env, cors, {
      requireSession, optionalSession, requireModerator, json, httpError, readJson, portalRole, securityRateLimit, requireManager, ensureNotificationTables, ownedNfts, isPlatformOwner, ctx,
    })
    if (streamResponse) return streamResponse
    if (url.pathname === '/' && request.method === 'GET') {
      return json(
        { success: true, service: 'Maxi Friends Employee Services', version: X402_WORKER_VERSION, status: 'online', database: Boolean(env.DB) },
        200,
        cors,
      )
    }
    if (url.pathname === '/board-game/create' && request.method === 'POST')
      return createBoardGameRoom(request, env, cors)
    if (url.pathname === '/board-game/join' && request.method === 'POST') return joinBoardGameRoom(request, env, cors)
    if (url.pathname === '/board-game/state' && request.method === 'GET')
      return getBoardGameState(request, url, env, cors)
    if (url.pathname === '/board-game/action' && request.method === 'POST') return boardGameAction(request, env, cors)
    if (url.pathname === '/hr/ask' && request.method === 'POST') return askHumanResources(request, env, cors)
    if (url.pathname === '/printify/shops' && request.method === 'GET') return listPrintifyShops(request, env, cors)
    if (url.pathname === '/printify/products' && request.method === 'GET')
      return listPrintifyProducts(request, env, cors)
    if (url.pathname === '/store/catalog' && request.method === 'GET') return storeCatalog(request, env, cors)
    if (url.pathname === '/virtual/catalog' && request.method === 'GET') return virtualCatalog(request, env, cors)
    if (url.pathname === '/virtual/create-order' && request.method === 'POST')
      return createVirtualOrder(request, env, cors)
    if (url.pathname === '/virtual/verify-payment' && request.method === 'POST')
      return verifyVirtualPayment(request, env, cors)
    if (url.pathname === '/virtual/order-status' && request.method === 'GET')
      return virtualOrderStatus(request, url, env, cors)
    if (url.pathname === '/entertainment/feed' && request.method === 'GET')
      return publicEntertainmentFeed(request, env, cors)
    if (url.pathname === '/entertainment/trending' && request.method === 'GET')
      return publicEntertainmentTrending(request, env, cors)
    if (url.pathname === '/entertainment/click' && request.method === 'POST')
      return recordEntertainmentClick(request, env, cors)
    if (url.pathname === '/calendar' && request.method === 'GET') return publicMaxiCalendar(request, url, env, cors)
    if (url.pathname === '/store/create-order' && request.method === 'POST')
      return createStoreOrder(request, env, cors)
    if (url.pathname === '/store/verify-payment' && request.method === 'POST')
      return verifyStorePayment(request, env, cors)
    if (url.pathname === '/store/phantom-rpc' && request.method === 'POST') return storePhantomRpc(request, env, cors)
    if (url.pathname === '/store/debug-payment' && request.method === 'POST')
      return debugStorePayment(request, env, cors)
    if (url.pathname === '/store/order-status' && request.method === 'GET')
      return storeOrderStatus(request, env, cors)
    if (url.pathname === '/admin/store-orders' && request.method === 'GET')
      return listAdminStoreOrders(request, env, cors)
    if (url.pathname === '/admin/store-orders/approve' && request.method === 'POST')
      return approveStoreOrder(request, env, cors)
    if (url.pathname === '/admin/store-orders/retry' && request.method === 'POST')
      return retryStoreOrder(request, env, cors)
    if (url.pathname === '/admin/store-orders/recheck' && request.method === 'POST')
      return recheckStoreOrderPayment(request, env, cors)
    if (url.pathname === '/admin/store-orders/manual-confirm' && request.method === 'POST')
      return manualConfirmStoreOrder(request, env, cors)
    if (url.pathname === '/admin/virtual-orders' && request.method === 'GET')
      return listAdminVirtualOrders(request, env, cors)
    if (url.pathname === '/admin/virtual-orders/update' && request.method === 'POST')
      return updateAdminVirtualOrder(request, env, cors)
    if (url.pathname === '/tournaments/current' && request.method === 'GET')
      return publicTournamentCurrent(request, env, cors)
    if (url.pathname === '/tournaments' && request.method === 'GET') return publicTournamentList(request, env, cors)
    if (url.pathname === '/tournaments/event' && request.method === 'GET')
      return publicTournamentGet(request, url, env, cors)
    if (url.pathname === '/tournaments/register' && request.method === 'POST')
      return registerTournamentTeam(request, env, cors)
    if (url.pathname === '/communities' && request.method === 'GET') return publicCommunities(request, url, env, cors)
    if (url.pathname === '/communities/me' && request.method === 'GET') return communityMe(request, env, cors)
    if (url.pathname === '/communities/rep' && request.method === 'POST') return repCommunity(request, env, cors)
    if (url.pathname === '/admin/communities' && request.method === 'GET') return adminCommunities(request, env, cors)
    if (url.pathname === '/admin/communities/settings' && request.method === 'POST')
      return adminCommunitySettings(request, env, cors)
    if (url.pathname === '/admin/communities/update' && request.method === 'POST')
      return adminCommunityUpdate(request, env, cors)
    if (url.pathname === '/profiles/public' && request.method === 'GET')
      return publicMfProfile(request, url, env, cors)
    if (url.pathname === '/collection/status' && request.method === 'GET')
      return publicCollectionStatus(request, env, cors)
    if (url.pathname === '/maxi-score/scan' && (request.method === 'GET' || request.method === 'POST'))
      return scanMaxiScore(request, url, env, cors)
    // ===== PUBLIC MAXI NETWORK V1 — PRESERVED FROM LIVE WEBSITE WORKER =====
    if (url.pathname === '/network/auth/session' && request.method === 'POST')
      return createSupporterSession(request, env, cors)
    if (url.pathname === '/network/feed' && request.method === 'GET') return publicNetworkFeed(request, env, cors)
    if (url.pathname === '/network/me' && request.method === 'GET') return supporterMe(request, env, cors)
    if (url.pathname === '/network/profile' && request.method === 'POST')
      return saveSupporterProfile(request, env, cors)
    if (url.pathname === '/network/posts' && request.method === 'POST') return createSupporterPost(request, env, cors)
    if (url.pathname === '/network/props' && request.method === 'POST') return giveNetworkProp(request, env, cors)
    if (url.pathname === '/moderation/network' && request.method === 'GET')
      return listNetworkModeration(request, env, cors)
    if (url.pathname === '/moderation/network' && request.method === 'POST')
      return updateNetworkModeration(request, env, cors)
    if (url.pathname === '/moderation/candidates' && request.method === 'GET')
      return listSupporterCandidates(request, env, cors)
    // ===== DIGITAL PACKS / BLASTER BOX V1 — ADDITIVE ONLY =====
    if (url.pathname === '/mint/blaster/challenge' && request.method === 'POST')
      return await createBlasterChallenge(request, env, cors)
    if (url.pathname === '/mint/blaster/start' && request.method === 'POST')
      return await startBlasterSession(request, env, cors)
    if (url.pathname === '/mint/blaster/verify' && request.method === 'POST')
      return await verifyBlasterSession(request, env, cors)
    if (url.pathname === '/mint/blaster/result' && request.method === 'GET')
      return await getBlasterResult(request, url, env, cors)
    if (url.pathname === '/admin/blaster' && request.method === 'GET')
      return await listAdminBlasterSessions(request, env, cors)
    if (url.pathname === '/admin/blaster/mark-paid' && request.method === 'POST')
      return await markAdminBlasterPaid(request, env, cors)

    const workRoute=/^\/jobs(?:\/(?:detail|mine|apply|contact|complete|review|update|withdraw|applications(?:\/review)?|bucks\/cancel))?$/.test(url.pathname)
    if (!workRoute && url.pathname!=='/ore/prepare' && !env.HELIUS_API_KEY) return json({ success: false, error: 'Helius API secret is not configured.' }, 500, cors)

    if (url.pathname === '/identity/nfts' && request.method === 'GET') return listPlayableNfts(request, env, cors)
    if (url.pathname === '/auth/session' && request.method === 'POST') return createSession(request, env, cors)
    if (url.pathname === '/auth/me' && request.method === 'GET') return getSessionProfile(request, env, cors)
    if (url.pathname === '/builder/profile' && request.method === 'POST')
      return saveBuilderProfile(request, env, cors)
    if (url.pathname === '/presence' && request.method === 'GET') return listPresence(request, env, cors)
    if (url.pathname === '/presence' && request.method === 'POST') return updatePresence(request, env, cors)
    if (url.pathname === '/discussion/feed' && request.method === 'GET')
      return discussionFeed(request, url, env, cors)
    if (url.pathname === '/discussion/post' && request.method === 'POST')
      return createDiscussionPost(request, env, cors)
    if (url.pathname === '/discussion/reply' && request.method === 'POST')
      return createDiscussionReply(request, env, cors)
    if (url.pathname === '/chat' && request.method === 'GET') return listChat(request, env, cors)
    if (url.pathname === '/chat' && request.method === 'POST') return sendChat(request, env, cors)
    if (url.pathname === '/parties' && request.method === 'GET') return listParties(request, env, cors)
    if (url.pathname === '/parties' && request.method === 'POST') return createParty(request, env, cors)
    if (url.pathname === '/parties/join' && request.method === 'POST') return joinParty(request, env, cors)
    if (url.pathname === '/parties/leave' && request.method === 'POST') return leaveParty(request, env, cors)
    if (url.pathname === '/parties/close' && request.method === 'POST') return closeParty(request, env, cors)
    if (url.pathname === '/party-chat' && request.method === 'GET') return listPartyChat(request, url, env, cors)
    if (url.pathname === '/party-chat' && request.method === 'POST') return sendPartyChat(request, env, cors)
    if (url.pathname === '/clips' && request.method === 'GET') return listClips(request, env, cors)
    if (url.pathname === '/clips' && request.method === 'POST') return createClip(request, env, cors)
    if (url.pathname === '/music' && request.method === 'GET') return listMusic(request, env, cors)
    if (url.pathname === '/music' && request.method === 'POST') return createMusic(request, env, cors)
    if (url.pathname === '/leaderboards' && request.method === 'GET') return getLeaderboards(request, env, cors)
    if (url.pathname === '/activity' && request.method === 'GET') return getActivity(request, env, cors)
    if (url.pathname === '/avatar-claims' && request.method === 'POST') return createAvatarClaim(request, env, cors)
    if (url.pathname === '/avatar-claims/me' && request.method === 'GET')
      return listMyAvatarClaims(request, env, cors)
    if (url.pathname === '/admin/avatar-claims' && request.method === 'GET')
      return listAdminAvatarClaims(request, env, cors)
    if (url.pathname === '/admin/avatar-claims/update' && request.method === 'POST')
      return updateAdminAvatarClaim(request, env, cors)
    if (url.pathname === '/dinner-reservations' && request.method === 'POST')
      return createDinnerReservation(request, env, cors)
    if (url.pathname === '/admin/dinner-reservations' && request.method === 'GET')
      return listAdminDinnerReservations(request, env, cors)
    if (url.pathname === '/admin/dinner-reservations/update' && request.method === 'POST')
      return updateAdminDinnerReservation(request, env, cors)
    if (url.pathname === '/admin/submissions' && request.method === 'GET')
      return listAdminSubmissions(request, env, cors)
    if (url.pathname === '/admin/submissions/update' && request.method === 'POST')
      return updateAdminSubmission(request, env, cors)
    if (url.pathname === '/submissions/me' && request.method === 'GET') return listMySubmissions(request, env, cors)
    if (url.pathname === '/content/submit' && request.method === 'POST')
      return createContentSubmission(request, env, cors)
    if (url.pathname === '/content/mine' && request.method === 'GET') return listMyContent(request, env, cors)
    if (url.pathname === '/content/review' && request.method === 'GET')
      return listContentReviewQueue(request, env, cors)
    if (url.pathname === '/content/review' && request.method === 'POST')
      return reviewContentSubmission(request, env, cors)
    if (url.pathname === '/content/publish' && request.method === 'POST')
      return publishContentSubmission(request, env, cors)
    if (url.pathname === '/admin/content' && request.method === 'GET') return listAdminContent(request, env, cors)
    if (url.pathname === '/admin/content/action' && request.method === 'POST')
      return adminContentAction(request, env, cors)
    if (url.pathname === '/calendar/manage' && request.method === 'GET')
      return manageMaxiCalendar(request, url, env, cors)
    if (url.pathname === '/calendar/event' && request.method === 'POST')
      return saveMaxiCalendarEvent(request, env, cors)
    if (url.pathname === '/calendar/event/delete' && request.method === 'POST')
      return deleteMaxiCalendarEvent(request, env, cors)
    if (url.pathname === '/work-board' && request.method === 'GET') return listWorkBoard(request, env, cors)
    if (url.pathname === '/work-board' && request.method === 'POST') return createWorkBoardItem(request, env, cors)
    if (url.pathname === '/work-board/delete' && request.method === 'POST')
      return deleteWorkBoardItem(request, env, cors)
    if (url.pathname === '/jobs' && request.method === 'GET') return listJobs(request, env, cors)
    if (url.pathname === '/jobs' && request.method === 'POST') return createJob(request, env, cors)
    if (url.pathname === '/jobs/contact' && request.method === 'POST') {
      const session=await requireSession(request,env)
      await securityRateLimit(request,env,'contact-applicant',40,3600)
      await ensureJobsTables(env.DB)
      const {applicationId}=await readJson(request)
      const row=await env.DB.prepare(`SELECT a.employee_id,a.job_id FROM maxi_job_applications a
        JOIN maxi_jobs j ON a.job_id=j.id JOIN employees e ON a.employee_id=e.id
        WHERE a.id=? AND j.employee_id=? AND a.status IN ('interested','accepted','submitted','revision_requested','completed','paid')
        AND e.status='ACTIVE'`).bind(positiveId(applicationId,'Select an applicant.'),session.employee_id).first()
      await env.DB.prepare(socialTable).run()
      if(!row||await blocked(env.DB,session.employee_id,row.employee_id))throw httpError(404,'Applicant unavailable.')
      const thread=await ensureConversation(env.DB,session.employee_id,row.employee_id,'job',row.job_id)
      return json({success:true,conversationId:Number(thread.id)},200,cors)
    }
    if (url.pathname === '/jobs/apply' && request.method === 'POST') return applyForJob(request, env, cors)
    if (url.pathname === '/jobs/mine' && request.method === 'GET') return listMyJobs(request, env, cors)
    if (url.pathname === '/jobs/detail' && request.method === 'GET') {
      const actor=(await optionalSession(request,env))?.employee_id || 0
      const id=positiveId(url.searchParams.get('jobId'),'Valid job required.')
      await ensureJobsTables(env.DB)
      const job=await jobDetail(env.DB,id,actor,jobRow)
      return json({success:true,job},200,cors)
    }
    if (url.pathname === '/jobs/bucks/cancel' && request.method === 'POST') {
      const s=await requireSession(request,env)
      await securityRateLimit(request,env,'job-cancel',40,3600)
      const b=await readJson(request)
      const id=positiveId(b.applicationId,'Valid application required.')
      const buckState=await cancelJob(env.DB,s.employee_id,id,b,pacificDate())
      return json({success:true,buckState},200,cors)
    }
    if (url.pathname === '/jobs/fund/confirm' && request.method === 'POST')
      return confirmDirectJobFunding(request, env, cors)
    if (url.pathname === '/jobs/funding-status' && request.method === 'GET')
      return jobFundingStatus(request, url, env, cors)
    if (url.pathname === '/jobs/release' && request.method === 'POST') return releaseJobPayout(request, env, cors)
    if (url.pathname === '/jobs/refund' && request.method === 'POST') return refundJobFunding(request, env, cors)
    if (url.pathname === '/admin/jobs/escrow' && request.method === 'GET') return adminJobEscrow(request, env, cors)
    if (url.pathname === '/admin/jobs/escrow/resolve' && request.method === 'POST')
      return adminResolveJobEscrow(request, env, cors)
    if (url.pathname === '/admin/jobs/escrow/sweep' && request.method === 'POST')
      return adminSweepFees(request, env, cors)
    if (url.pathname === '/admin/jobs/escrow/reconcile' && request.method === 'POST')
      return adminReconcileEscrow(request, env, cors)
    if (url.pathname === '/jobs/update' && request.method === 'POST') return updateJob(request, env, cors)
    if (url.pathname === '/jobs/withdraw' && request.method === 'POST')
      return withdrawJobApplication(request, env, cors)
    if (url.pathname === '/jobs/applications' && request.method === 'GET')
      return listJobApplications(request, env, cors)
    if (url.pathname === '/jobs/applications/review' && request.method === 'POST')
      return reviewJobApplication(request, env, cors)
    if (url.pathname === '/jobs/complete' && request.method === 'POST') return completeJob(request, env, cors)
    if (url.pathname === '/jobs/review' && request.method === 'POST') return reviewCompletedJob(request, env, cors)
    if (url.pathname === '/services' && request.method === 'GET') return listServices(request, env, cors)
    if (url.pathname === '/services' && request.method === 'POST') return createService(request, env, cors)
    if (url.pathname === '/services/update' && request.method === 'POST') return updateService(request, env, cors)
    if (url.pathname === '/services/inquire' && request.method === 'POST') return inquireService(request, env, cors)
    if (url.pathname === '/market/feed' && request.method === 'GET') return marketFeed(request, env, cors)
    if ((request.method==='POST' && ['/floor/report','/admin/moderation/action'].includes(url.pathname)) ||
        (request.method==='GET' && ['/admin/moderation/queue','/admin/moderation/content'].includes(url.pathname)))
      return floorReview(request,env,cors,{json,requireSession,requireModerator,securityRateLimit,ensureTeamHubTables,ensureNotificationTables,readJson,httpError,positiveId,cleanText})
    if(url.pathname==='/floor/image' && request.method==='GET') {
      const avatar=url.searchParams.has('avatar')
      const id=positiveId(url.searchParams.get(avatar?'avatar':'post'),'Missing image.')
      const row=await env.DB.prepare(avatar?
        `SELECT mime_type,data_base64 FROM maxi_profile_avatars WHERE employee_id=? AND EXISTS(SELECT 1 FROM employees e WHERE e.id=?1 AND e.is_public=1 AND e.status='ACTIVE') AND EXISTS(SELECT 1 FROM maxi_floor_posts WHERE employee_id=?1 AND status='active')`:
        `SELECT media_url FROM maxi_floor_posts WHERE id=? AND status='active'`).bind(id).first()
      const image=avatar && row ? 'data:'+row.mime_type+';base64,'+row.data_base64 : row?.media_url
      const found=/^data:(image\/(?:jpeg|jpg|webp|gif|png));base64,([a-z0-9+/=]+)$/i.exec(image||'')
      if(!found)throw httpError(404,'Image unavailable.')
      const bytes=Uint8Array.from(atob(found[2]), c=>c.charCodeAt(0))
      return new Response(bytes,{headers:{...cors,'Content-Type':found[1],'Cache-Control':avatar?'private, no-cache':'public,max-age=120','X-Content-Type-Options':'nosniff'}})
    }
    if (url.pathname === '/floor/scheduled' && ['GET','POST'].includes(request.method))
      return scheduleFloor(request,url,env,cors,{requireSession,readJson,httpError,positiveId,securityRateLimit,ensureV23Tables,json})
    if(url.pathname==='/floor/blocks' && ['GET','POST'].includes(request.method))return manageBlocks(request,env,cors,{requireSession,positiveId,securityRateLimit,readJson,json})
    if(url.pathname==='/admin/floor-switch' && ['GET','POST'].includes(request.method))return floorSwitch(request,env,cors,{requireSession,isPlatformOwner,readJson,json})
    if (url.pathname === '/floor/comments' && ['GET','POST'].includes(request.method)) return floorReplies(request, env, cors)
    if (url.pathname === '/floor/posts' && request.method === 'GET') return listFloorPosts(request, env, cors)
    if (url.pathname === '/floor/posts' && request.method === 'POST') return createFloorPost(request, env, cors)
    if (url.pathname === '/floor/posts/delete' && request.method === 'POST') return deleteFloorPost(request, env, cors)
    if (url.pathname === '/floor/like' && request.method === 'POST') return toggleFloorLike(request, env, cors)
    if (url.pathname === '/floor/repost' && request.method === 'POST') return toggleFloorRepost(request, env, cors)
    if (url.pathname === '/floor/bookmark' && request.method === 'POST') return toggleFloorBookmark(request, env, cors)
    if (url.pathname === '/discovery' && request.method === 'GET') return listDiscovery(request, url, env, cors)
    if (url.pathname === '/discovery/quick' && request.method === 'GET') return quickDiscovery(request, env, cors)
    if (url.pathname === '/discovery/profile' && request.method === 'GET')
      return getDiscoveryProfile(request, url, env, cors)
    if (url.pathname === '/discovery/action' && request.method === 'POST')
      return discoveryAction(request, env, cors)
    if (url.pathname === '/discovery/follow' && request.method === 'POST') return followDiscoveryProfile(request, env, cors)
    if (url.pathname === '/profile/discovery' && request.method === 'POST')
      return updateDiscoveryProfile(request, env, cors)
    if (url.pathname === '/profile/work-rep' && request.method === 'GET') return getWorkRep(request, env, cors)
    if (url.pathname === '/profile/network' && request.method === 'GET') return getProfileNetwork(request, env, cors)
    if (url.pathname === '/profile/whale' && request.method === 'GET') return getWhaleStatus(request, env, cors)
    if (url.pathname === '/profile/whale' && request.method === 'POST') return updateWhaleVisibility(request, env, cors)
    if (url.pathname === '/profile/whale/verify' && request.method === 'POST') return verifyWhaleStatus(request, env, cors)
    if (url.pathname === '/messages' && request.method === 'GET') return listMessages(request, env, cors)
    if (url.pathname === '/messages' && request.method === 'POST') return sendDirectMessage(request, env, cors)
    if (url.pathname === '/messages/thread' && request.method === 'GET')
      return getMessageThread(request, url, env, cors)
    // A session token edits the marketplace profile; a signed wallet challenge (no token) saves the MF holder badge.
    if (url.pathname === '/profile' && request.method === 'POST' && /^Bearer\s/.test(request.headers.get('Authorization') || ''))
      return updateMarketplaceProfile(request, env, cors)
    if (url.pathname === '/profile/intent' && request.method === 'POST') return setProfileIntent(request, env, cors)
    if (url.pathname === '/profile/collectibles' && request.method === 'GET') {
      const s=await requireSession(request,env)
      await securityRateLimit(request,env,'profile-collectibles',30,60)
      const page=Number(url.searchParams.get('page')||1)
      if(!Number.isSafeInteger(page)||page<1||page>10000)throw httpError(400,'Invalid page.')
      const limit=60
      const result=await fetch('https://mainnet.helius-rpc.com/?api-key='+encodeURIComponent(env.HELIUS_API_KEY),{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(7500),
        body:JSON.stringify({jsonrpc:'2.0',id:'artwork',method:'getAssetsByOwner',
          params:{ownerAddress:s.wallet_address,page,limit,displayOptions:{showFungible:false,showNativeBalance:false}}})
      }).then(r=>r.ok?r.json():null).catch(()=>null)
      const items=result?.result?.items
      if(!Array.isArray(items))throw httpError(503,'NFT images are temporarily unavailable.')
      return json({success:true,items:ownedArtwork(items,s.wallet_address),more:items.length===limit},200,cors)
    }
    if (url.pathname === '/profile/avatar' && request.method === 'POST') return updateProfileAvatar(request, env, cors)
    if (url.pathname === '/profile/banner' && request.method === 'POST') return updateProfileBanner(request, env, cors)
    if (url.pathname === '/profile/avatar/public' && request.method === 'GET') return publicProfileAvatar(url, env, cors)
    if (url.pathname === '/profile/upgrade-to-holder' && request.method === 'POST') return upgradeToHolder(request, env, cors)
    if (url.pathname === '/admin/rewards' && request.method === 'GET') return adminListRewards(request, env, cors)
    if (url.pathname === '/admin/rewards/update' && request.method === 'POST') return adminUpdateReward(request, env, cors)
    if (url.pathname === '/teams' && request.method === 'GET') return listTeams(request, env, cors)
    if (url.pathname === '/teams' && request.method === 'POST') return createTeam(request, env, cors)
    if (url.pathname === '/teams/logo' && request.method === 'GET') return getTeamLogo(request, url, env, cors)
    if (url.pathname === '/teams/logo' && request.method === 'POST') return updateTeamLogo(request, env, cors)
    if (url.pathname === '/teams/join' && request.method === 'POST') return requestTeamJoin(request, env, cors)
    if (url.pathname === '/teams/requests' && request.method === 'GET') return listTeamRequests(request, env, cors)
    if (url.pathname === '/teams/requests/review' && request.method === 'POST')
      return reviewTeamRequest(request, env, cors)
    if (url.pathname === '/teams/updates' && request.method === 'GET') return listTeamUpdates(request, url, env, cors)
    if (url.pathname === '/teams/updates' && request.method === 'POST') return postTeamUpdate(request, env, cors)
    if (url.pathname === '/teams/alpha' && request.method === 'GET') return listAlphaRoom(request, url, env, cors)
    if (url.pathname === '/teams/alpha' && request.method === 'POST') return postAlphaRoom(request, env, cors)
    if (url.pathname === '/teams/posts/delete' && request.method === 'POST') return deleteTeamPost(request, env, cors)
    if (url.pathname === '/teams/members' && request.method === 'GET') return listTeamMembers(request, url, env, cors)
    if (url.pathname === '/teams/members/role' && request.method === 'POST') return updateTeamMemberRole(request, env, cors)
    if (url.pathname === '/teams/members/remove' && request.method === 'POST') return removeTeamMember(request, env, cors)
    if (url.pathname === '/teams/leave' && request.method === 'POST') return leaveTeam(request, env, cors)
    if (url.pathname === '/teams/voice' && request.method === 'GET') return listTeamVoiceRooms(request, url, env, cors)
    if (url.pathname === '/teams/voice' && request.method === 'POST') return createTeamVoiceRoom(request, env, cors)
    if (url.pathname === '/teams/voice/update' && request.method === 'POST') return updateTeamVoiceRoom(request, env, cors)
    if (url.pathname === '/teams/voice/request' && request.method === 'POST') return requestTeamVoiceAccess(request, env, cors)
    if (url.pathname === '/teams/voice/requests' && request.method === 'GET') return listTeamVoiceRequests(request, url, env, cors)
    if (url.pathname === '/teams/voice/access' && request.method === 'POST') return reviewTeamVoiceAccess(request, env, cors)
    if (url.pathname === '/teams/voice/token' && request.method === 'POST') return createNativeVoiceToken(request, env, cors)
    if (url.pathname === '/teams/campaigns' && request.method === 'GET') return listTeamCampaigns(request, url, env, cors)
    if (url.pathname === '/teams/campaigns' && request.method === 'POST') return createTeamCampaign(request, env, cors)
    if (url.pathname === '/teams/campaigns/archive' && request.method === 'POST') return archiveTeamCampaign(request, env, cors)
    if (url.pathname === '/teams/milestones' && request.method === 'GET') return listTeamMilestones(request, url, env, cors)
    if (url.pathname === '/teams/milestones' && request.method === 'POST') return createTeamMilestone(request, env, cors)
    if (url.pathname === '/teams/milestones/archive' && request.method === 'POST') return archiveTeamMilestone(request, env, cors)
    if (url.pathname === '/teams/events' && request.method === 'GET') return listTeamEvents(request, url, env, cors)
    if (url.pathname === '/teams/events' && request.method === 'POST') return createTeamEvent(request, env, cors)
    if (url.pathname === '/teams/events/archive' && request.method === 'POST') return archiveTeamEvent(request, env, cors)
    if (url.pathname === '/teams/follow' && request.method === 'GET') return getTeamFollow(request, url, env, cors)
    if (url.pathname === '/teams/follow' && request.method === 'POST') return toggleTeamFollow(request, env, cors)
    if (url.pathname === '/teams/watchlist' && request.method === 'GET') return listTeamWatchlist(request, env, cors)
    if (url.pathname === '/teams/watch' && request.method === 'POST') return toggleTeamWatch(request, env, cors)
    if (url.pathname === '/teams/metadata' && request.method === 'POST') return updateTeamTokenMetadata(request, env, cors)
    if (url.pathname === '/teams/verification/quote' && request.method === 'POST') return createTeamVerificationQuote(request, env, cors)
    if (url.pathname === '/teams/verification/verify' && request.method === 'POST') return verifyTeamVerificationPayment(request, env, cors)
    if (url.pathname === '/teams/archive' && request.method === 'POST') return archiveTeam(request, env, cors)
    if (url.pathname === '/activity/pulse' && request.method === 'GET') return maxiActivityPulse(request, env, cors)
    if (url.pathname === '/notifications' && request.method === 'GET') return listNotifications(request, env, cors)
    if (url.pathname === '/notifications/device' && request.method === 'POST') return registerPushDevice(request, env, cors)
    if (url.pathname === '/notifications/preferences' && request.method === 'POST') return saveNotificationPreferences(request, env, cors)
    if (url.pathname === '/notifications/read' && request.method === 'POST') return readNotifications(request, env, cors)
    if (url.pathname === '/admin/jobs/archive' && request.method === 'POST') return adminArchiveJob(request, env, cors)
    if (url.pathname === '/admin/jobs/moderate' && request.method === 'POST') return moderateUnacceptedJob(request, env, cors)
    if (url.pathname === '/wallet/tx-status' && request.method === 'GET') return walletTxStatus(request, url, env, cors)
    if (url.pathname === '/wallet/send-transaction' && request.method === 'POST')
      return walletSendTransaction(request, env, cors)
    // ORE (v0.10.0): optional, switched off unless ORE_ENABLED=1. See the ORE section at the end of this file.
    if (url.pathname === '/ore/config' && request.method === 'GET') return oreConfigStatus(request, env, cors)
    if (url.pathname === '/ore/state' && request.method === 'GET') return oreState(request, env, cors)
    if (url.pathname === '/ore/prefs' && request.method === 'POST') return oreSavePrefs(request, env, cors)
    if (url.pathname === '/ore/prepare' && request.method === 'POST') return orePrepare(request, env, cors)
    if (url.pathname === '/ore/submit' && request.method === 'POST') return oreSubmit(request, env, cors)
    if (url.pathname === '/ore/action' && request.method === 'GET') return oreActionStatus(request, url, env, cors)
    if (url.pathname === '/boosts/me' && request.method === 'GET') return getMyBoosts(request, env, cors)
    if (url.pathname === '/boosts/activate' && request.method === 'POST') return activateBoost(request, env, cors)
    if (url.pathname === '/moderation/discussion/delete' && request.method === 'POST')
      return moderateDiscussionDelete(request, env, cors)
    if (url.pathname === '/admin/employees' && request.method === 'GET') return listAdminEmployees(request, env, cors)
    if (url.pathname === '/admin/employees/role' && request.method === 'POST')
      return updateEmployeeRole(request, env, cors)
    if (url.pathname === '/admin/employees/status' && request.method === 'POST')
      return updateEmployeeStatus(request, env, cors)
    if (url.pathname === '/admin/moderation/audit' && request.method === 'GET') return listModerationAudit(request, env, cors)
    if (url.pathname === '/admin/tournaments' && request.method === 'GET')
      return adminTournamentList(request, env, cors)
    if (url.pathname === '/admin/tournaments/create' && request.method === 'POST')
      return adminTournamentCreate(request, env, cors)
    if (url.pathname === '/admin/tournaments/update' && request.method === 'POST')
      return adminTournamentUpdate(request, env, cors)
    if (url.pathname === '/admin/tournaments/team/update' && request.method === 'POST')
      return adminTournamentTeamUpdate(request, env, cors)
    if (url.pathname === '/admin/tournaments/match' && request.method === 'POST')
      return adminTournamentMatchUpsert(request, env, cors)
    if (url.pathname === '/admin/tournaments/finalize' && request.method === 'POST')
      return adminTournamentFinalize(request, env, cors)
    if (url.pathname === '/admin/tournaments/archive' && request.method === 'POST')
      return adminTournamentArchive(request, env, cors)

    if (url.pathname === '/career/assessment' && request.method === 'GET')
      return getCareerAssessment(request, env, cors)
    if (url.pathname === '/career/assessment' && request.method === 'POST')
      return saveCareerAssessment(request, env, cors)
    if (url.pathname === '/career/social' && request.method === 'GET') return listCareerSocial(request, env, cors)
    if (url.pathname === '/career/social' && request.method === 'POST') return submitCareerSocial(request, env, cors)
    if (url.pathname === '/career/milk' && request.method === 'POST') return giveCoworkerMilk(request, env, cors)
    if (url.pathname === '/career/record' && request.method === 'GET') return getCareerRecord(request, env, cors)
    if (url.pathname === '/university/catalog' && request.method === 'GET')
      return universityCatalog(request, env, cors)
    if (url.pathname === '/university/progress' && request.method === 'GET')
      return universityProgress(request, env, cors)
    if (url.pathname === '/university/progress' && request.method === 'POST')
      return saveUniversityProgress(request, env, cors)
    if (url.pathname === '/admin/career/social' && request.method === 'GET')
      return listAdminCareerSocial(request, env, cors)
    if (url.pathname === '/admin/career/social/update' && request.method === 'POST')
      return updateAdminCareerSocial(request, env, cors)
    if (url.pathname === '/admin/career/award' && request.method === 'POST')
      return adminCareerAward(request, env, cors)
    if (url.pathname === '/admin/career/employees' && request.method === 'GET')
      return listAdminCareerEmployees(request, env, cors)

    if (url.pathname === '/verify-holder' && request.method === 'POST') return verifyHolder(request, env, cors)
    if (url.pathname === '/auth/challenge' && request.method === 'POST') return createChallenge(request, env, cors)
    if (url.pathname === '/profile' && request.method === 'GET') return getProfile(url, env, cors)
    if (url.pathname === '/profile' && request.method === 'POST') return saveProfile(request, env, cors)
    if (url.pathname === '/employees' && request.method === 'GET') return listEmployees(env, cors)
    if (url.pathname === '/clock-in' && request.method === 'POST') return clockIn(request, env, cors)

    return json({ success: false, error: 'Route not found.' }, 404, cors)
}

// ===== PUBLIC MAXI NETWORK V1 — PRESERVED FROM LIVE WEBSITE WORKER =====
// Public identities do not create employee records or inherit Employee Portal permissions.
async function ensureNetworkTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS supporter_profiles(id INTEGER PRIMARY KEY AUTOINCREMENT,wallet_address TEXT NOT NULL UNIQUE,display_name TEXT NOT NULL DEFAULT '',bio TEXT NOT NULL DEFAULT '',maxi_types TEXT NOT NULL DEFAULT '[]',avatar_url TEXT NOT NULL DEFAULT '',xp INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS supporter_sessions(id INTEGER PRIMARY KEY AUTOINCREMENT,token_hash TEXT NOT NULL UNIQUE,supporter_id INTEGER NOT NULL,wallet_address TEXT NOT NULL,expires_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_supporter_session_token ON supporter_sessions(token_hash)`).run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS network_posts(id INTEGER PRIMARY KEY AUTOINCREMENT,supporter_id INTEGER NOT NULL,kind TEXT NOT NULL DEFAULT 'note',title TEXT NOT NULL,body TEXT NOT NULL,media_url TEXT NOT NULL DEFAULT '',thumbnail_url TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'pending',risk_flags TEXT NOT NULL DEFAULT '[]',moderator_employee_id INTEGER,moderator_note TEXT NOT NULL DEFAULT '',props_count INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,published_at TEXT)`,
    )
    .run()
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_network_post_status ON network_posts(status,published_at,created_at)`)
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS network_props(id INTEGER PRIMARY KEY AUTOINCREMENT,supporter_id INTEGER NOT NULL,target_type TEXT NOT NULL,target_id INTEGER NOT NULL,day_key TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(supporter_id,target_type,target_id,day_key))`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_network_props_day ON network_props(supporter_id,day_key)`).run()
}
function supporterRank(xp) {
  if (xp >= 250) return 'NEW HIRE CANDIDATE'
  if (xp >= 100) return 'MAXI SCOUT'
  if (xp >= 25) return 'REGULAR'
  return 'VISITOR'
}
function supporterTrust(row) {
  const ageDays = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(row.created_at || new Date().toISOString())) / 86400000),
  )
  const activeDays = Number(row.active_days || 0),
    uniqueTargets = Number(row.unique_targets || 0),
    approvedPosts = Number(row.approved_posts || 0),
    rejectedPosts = Number(row.rejected_posts || 0),
    flaggedPosts = Number(row.flagged_posts || 0),
    xp = Number(row.xp || 0)
  const profileComplete = Boolean((row.display_name || '').trim() && (row.bio || '').trim())
  const score = Math.max(
    0,
    Math.min(
      100,
      Math.min(20, ageDays) +
        Math.min(30, activeDays * 2) +
        Math.min(20, uniqueTargets) +
        Math.min(20, approvedPosts * 5) +
        (profileComplete ? 10 : 0) -
        Math.min(30, rejectedPosts * 10 + flaggedPosts * 10),
    ),
  )
  const requirements = {
    xp: xp >= 250,
    accountAge: ageDays >= 30,
    activeDays: activeDays >= 20,
    uniqueSupport: uniqueTargets >= 25,
    approvedPosts: approvedPosts >= 2,
    cleanRecord: rejectedPosts <= 1 && flaggedPosts === 0,
    profile: profileComplete,
  }
  return {
    score,
    eligible: Object.values(requirements).every(Boolean),
    requirements,
    ageDays,
    activeDays,
    uniqueTargets,
    approvedPosts,
    rejectedPosts,
    flaggedPosts,
  }
}
function mapSupporter(row, remaining = 5) {
  let maxiTypes = []
  try {
    maxiTypes = JSON.parse(row.maxi_types || '[]')
  } catch {}
  const xp = Number(row.xp || 0)
  return {
    id: Number(row.id),
    displayName: row.display_name || '',
    bio: row.bio || '',
    maxiTypes,
    avatarUrl: normalizeImage(row.avatar_url),
    xp,
    rank: supporterRank(xp),
    propsRemaining: remaining,
    status: row.status,
    createdAt: row.created_at,
    trust: supporterTrust(row),
  }
}
function mapNetworkPost(row) {
  let riskFlags = []
  try {
    riskFlags = JSON.parse(row.risk_flags || '[]')
  } catch {}
  return {
    id: Number(row.id),
    source: 'supporter',
    kind: row.kind,
    title: row.title,
    body: row.body,
    mediaUrl: row.media_url || '',
    thumbnailUrl: row.thumbnail_url || '',
    status: row.status,
    riskFlags,
    propsCount: Number(row.props_count || 0),
    displayName: row.display_name || 'SUPPORTER',
    avatarUrl: normalizeImage(row.avatar_url),
    rank: supporterRank(Number(row.xp || 0)),
    createdAt: row.created_at,
    publishedAt: row.published_at || '',
  }
}
async function createSupporterSession(request, env, cors) {
  requireDb(env)
  await ensureNetworkTables(env.DB)
  await securityRateLimit(request, env, 'supporter-session', 20, 3600)
  const b = await readJson(request),
    wallet = cleanWallet(b.walletAddress)
  await verifySignedChallenge(env.DB, wallet, b.message, b.signature, 'supporter-session', b.signedPayload)
  await env.DB.prepare(
    `INSERT INTO supporter_profiles(wallet_address,created_at,updated_at) VALUES(?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(wallet_address) DO UPDATE SET updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(wallet)
    .run()
  const profile = await env.DB.prepare('SELECT id FROM supporter_profiles WHERE wallet_address=?').bind(wallet).first()
  const token = crypto.randomUUID() + crypto.randomUUID(),
    hash = await sha256(token),
    expiresAt = new Date(Date.now() + 30 * 86400000).toISOString()
  await env.DB.prepare(
    `INSERT INTO supporter_sessions(token_hash,supporter_id,wallet_address,expires_at,created_at,last_seen_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(hash, profile.id, wallet, expiresAt)
    .run()
  await consumeChallenge(env.DB, wallet)
  return json({ success: true, token, expiresAt }, 200, cors)
}
async function requireSupporter(request, env) {
  requireDb(env)
  await ensureNetworkTables(env.DB)
  const auth = request.headers.get('Authorization') || '',
    token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) throw httpError(401, 'Supporter session required.')
  const hash = await sha256(token),
    row = await env.DB.prepare(
      `SELECT s.*,p.status supporter_status FROM supporter_sessions s JOIN supporter_profiles p ON p.id=s.supporter_id WHERE s.token_hash=?`,
    )
      .bind(hash)
      .first()
  if (!row || row.supporter_status !== 'active' || Date.parse(row.expires_at) < Date.now())
    throw httpError(401, 'Supporter session expired.')
  await env.DB.prepare('UPDATE supporter_sessions SET last_seen_at=CURRENT_TIMESTAMP WHERE id=?').bind(row.id).run()
  return row
}
async function usedProps(db, id, day) {
  const row = await db
    .prepare('SELECT COUNT(*) n FROM network_props WHERE supporter_id=? AND day_key=?')
    .bind(id, day)
    .first()
  return Number(row?.n || 0)
}
async function supporterMe(request, env, cors) {
  const session = await requireSupporter(request, env),
    used = await usedProps(env.DB, session.supporter_id, pacificDate())
  const row = await env.DB.prepare(
    `SELECT p.*,(SELECT COUNT(DISTINCT day_key) FROM network_props WHERE supporter_id=p.id) active_days,(SELECT COUNT(DISTINCT target_type||':'||target_id) FROM network_props WHERE supporter_id=p.id) unique_targets,(SELECT COUNT(*) FROM network_posts WHERE supporter_id=p.id AND status='published') approved_posts,(SELECT COUNT(*) FROM network_posts WHERE supporter_id=p.id AND status='rejected') rejected_posts,(SELECT COUNT(*) FROM network_posts WHERE supporter_id=p.id AND risk_flags<>'[]') flagged_posts FROM supporter_profiles p WHERE p.id=?`,
  )
    .bind(session.supporter_id)
    .first()
  return json({ success: true, profile: mapSupporter(row, Math.max(0, 5 - used)) }, 200, cors)
}
async function saveSupporterProfile(request, env, cors) {
  const session = await requireSupporter(request, env),
    b = await readJson(request),
    name = cleanText(b.displayName, 30, true),
    bio = cleanText(b.bio, 180),
    avatar = b.avatarUrl ? cleanHttpsContentUrl(b.avatarUrl, 'Avatar URL', false) : '',
    types = Array.isArray(b.maxiTypes)
      ? [...new Set(b.maxiTypes.map((x) => cleanText(x, 24)).filter(Boolean))].slice(0, 3)
      : []
  await env.DB.prepare(
    `UPDATE supporter_profiles SET display_name=?,bio=?,maxi_types=?,avatar_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(name, bio, JSON.stringify(types), avatar, session.supporter_id)
    .run()
  return supporterMe(request, env, cors)
}
function networkRisk(title, body, url) {
  const text = `${title} ${body}`.toLowerCase(),
    flags = []
  if (/\b(seed phrase|private key|guaranteed return|double your|send sol)\b/.test(text)) flags.push('scam-language')
  if ((text.match(/https?:\/\//g) || []).length > 2) flags.push('link-spam')
  if (url && !/^https:\/\//i.test(url)) flags.push('unsafe-media')
  if (/(.)\1{12,}/.test(text)) flags.push('repetition')
  return flags
}
async function createSupporterPost(request, env, cors) {
  const session = await requireSupporter(request, env)
  await securityRateLimit(request, env, 'supporter-post', 6, 3600)
  const b = await readJson(request),
    kind = ['note', 'art', 'music', 'video', 'link'].includes(b.kind) ? b.kind : 'note',
    title = cleanText(b.title, 100, true),
    body = cleanText(b.body, 800, true),
    media = b.mediaUrl ? cleanHttpsContentUrl(b.mediaUrl, 'Media URL', false) : '',
    thumb = b.thumbnailUrl ? cleanHttpsContentUrl(b.thumbnailUrl, 'Thumbnail URL', false) : '',
    flags = networkRisk(title, body, media)
  const result = await env.DB.prepare(
    `INSERT INTO network_posts(supporter_id,kind,title,body,media_url,thumbnail_url,status,risk_flags,created_at,updated_at) VALUES(?,?,?,?,?,?,'pending',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(session.supporter_id, kind, title, body, media, thumb, JSON.stringify(flags))
    .run()
  await sendManagerEmail(env, {
    subject: 'MAXI NETWORK · Supporter post waiting',
    html: `<p><strong>${escapeHtml(title)}</strong></p><p>${escapeHtml(body)}</p><p>Open Manager Office to review.</p>`,
  })
  return json(
    { success: true, id: Number(result.meta?.last_row_id || 0), status: 'pending', riskFlags: flags },
    201,
    cors,
  )
}
async function publicNetworkFeed(request, env, cors) {
  requireDb(env)
  await ensureNetworkTables(env.DB)
  const result = await env.DB.prepare(
    `SELECT n.*,p.display_name,p.avatar_url,p.xp FROM network_posts n JOIN supporter_profiles p ON p.id=n.supporter_id WHERE n.status='published' ORDER BY n.published_at DESC,n.id DESC LIMIT 60`,
  ).all()
  return json({ success: true, items: (result.results || []).map(mapNetworkPost) }, 200, cors)
}
async function giveNetworkProp(request, env, cors) {
  const session = await requireSupporter(request, env)
  await securityRateLimit(request, env, 'network-prop', 20, 3600)
  const b = await readJson(request),
    day = pacificDate(),
    used = await usedProps(env.DB, session.supporter_id, day)
  if (used >= 5) throw httpError(429, 'You used all five Props for today.')
  let type, id
  if (b.contentId) {
    type = 'employee-content'
    id = positiveId(b.contentId, 'Choose valid employee content.')
    await ensureContentDeskTables(env.DB)
    const row = await env.DB.prepare(`SELECT id FROM entertainment_content WHERE id=? AND status='published'`)
      .bind(id)
      .first()
    if (!row) throw httpError(404, 'Published employee content not found.')
  } else {
    type = 'supporter-post'
    id = positiveId(b.postId, 'Choose a valid post.')
    const row = await env.DB.prepare(`SELECT supporter_id FROM network_posts WHERE id=? AND status='published'`)
      .bind(id)
      .first()
    if (!row) throw httpError(404, 'Published post not found.')
    if (Number(row.supporter_id) === Number(session.supporter_id))
      throw httpError(409, 'You cannot Prop your own post.')
  }
  try {
    await env.DB.prepare(
      `INSERT INTO network_props(supporter_id,target_type,target_id,day_key,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)`,
    )
      .bind(session.supporter_id, type, id, day)
      .run()
  } catch {
    throw httpError(409, 'You already Propped this item today.')
  }
  if (type === 'supporter-post')
    await env.DB.prepare('UPDATE network_posts SET props_count=props_count+1 WHERE id=?').bind(id).run()
  await env.DB.prepare('UPDATE supporter_profiles SET xp=xp+1,updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .bind(session.supporter_id)
    .run()
  return json({ success: true, propsRemaining: Math.max(0, 4 - used) }, 201, cors)
}
async function listNetworkModeration(request, env, cors) {
  const manager = await requireModerator(request, env)
  await ensureNetworkTables(env.DB)
  const result = await env.DB.prepare(
    `SELECT n.*,p.display_name,p.avatar_url,p.xp FROM network_posts n JOIN supporter_profiles p ON p.id=n.supporter_id WHERE n.status='pending' ORDER BY CASE WHEN n.risk_flags='[]' THEN 1 ELSE 0 END,n.created_at ASC LIMIT 150`,
  ).all()
  return json(
    { success: true, role: manager.portal_role, items: (result.results || []).map(mapNetworkPost) },
    200,
    cors,
  )
}
async function updateNetworkModeration(request, env, cors) {
  const manager = await requireModerator(request, env)
  await ensureNetworkTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Choose a valid post.'),
    action = String(b.action || ''),
    note = cleanText(b.note, 240)
  if (!['approve', 'reject', 'remove'].includes(action)) throw httpError(400, 'Unknown moderation action.')
  const exists = await env.DB.prepare('SELECT id FROM network_posts WHERE id=?').bind(id).first()
  if (!exists) throw httpError(404, 'Network post not found.')
  const status = action === 'approve' ? 'published' : action === 'reject' ? 'rejected' : 'removed'
  await env.DB.prepare(
    `UPDATE network_posts SET status=?,moderator_employee_id=?,moderator_note=?,published_at=CASE WHEN ?='published' THEN CURRENT_TIMESTAMP ELSE published_at END,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(status, manager.employee_id, note, status, id)
    .run()
  return json({ success: true, id, status }, 200, cors)
}
async function listSupporterCandidates(request, env, cors) {
  await requireManager(request, env)
  await ensureNetworkTables(env.DB)
  const result = await env.DB.prepare(
    `SELECT p.*,(SELECT COUNT(DISTINCT day_key) FROM network_props WHERE supporter_id=p.id) active_days,(SELECT COUNT(DISTINCT target_type||':'||target_id) FROM network_props WHERE supporter_id=p.id) unique_targets,(SELECT COUNT(*) FROM network_posts WHERE supporter_id=p.id AND status='published') approved_posts,(SELECT COUNT(*) FROM network_posts WHERE supporter_id=p.id AND status='rejected') rejected_posts,(SELECT COUNT(*) FROM network_posts WHERE supporter_id=p.id AND risk_flags<>'[]') flagged_posts FROM supporter_profiles p WHERE p.status='active' ORDER BY p.xp DESC,p.created_at ASC LIMIT 150`,
  ).all()
  return json(
    {
      success: true,
      items: (result.results || [])
        .map((row) => mapSupporter(row, 0))
        .map((profile) => ({
          id: profile.id,
          displayName: profile.displayName || 'SUPPORTER',
          rank: profile.rank,
          xp: profile.xp,
          createdAt: profile.createdAt,
          trust: profile.trust,
        })),
    },
    200,
    cors,
  )
}

async function printifyFetch(env, path) {
  if (!env.PRINTIFY_API_TOKEN) {
    throw httpError(500, 'Printify API token is not configured.')
  }

  const response = await fetch(`https://api.printify.com/v1${path}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${env.PRINTIFY_API_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'MAXI-MART/1.0',
    },
  })

  const text = await response.text()
  let data = null

  try {
    data = JSON.parse(text)
  } catch {
    data = { raw: text }
  }

  if (!response.ok) {
    console.error('Printify API error', response.status, data)
    throw httpError(response.status, `Printify returned HTTP ${response.status}.`)
  }

  return data
}

async function listPrintifyShops(request, env, cors) {
  await requireManager(request, env)
  const shops = await printifyFetch(env, '/shops.json')
  return json({ success: true, shops }, 200, cors)
}

async function listPrintifyProducts(request, env, cors) {
  await requireManager(request, env)

  const url = new URL(request.url)
  const shopId = String(url.searchParams.get('shopId') || '').trim()

  if (!/^\d+$/.test(shopId)) {
    throw httpError(400, 'A valid numeric shopId is required.')
  }

  const products = await printifyFetch(env, `/shops/${encodeURIComponent(shopId)}/products.json`)

  return json({ success: true, shopId, products }, 200, cors)
}

async function verifyHolder(request, env, cors) {
  await securityRateLimit(request, env, 'verify-holder', 30, 60)
  const body = await readJson(request)
  const walletAddress = cleanWallet(body.walletAddress)
  const assets = await getAllAssetsByOwner(walletAddress, env.HELIUS_API_KEY)
  const qualifying = assets.filter(belongsToCollection).map(formatNft)
  return json(
    {
      success: true,
      verified: qualifying.length > 0,
      nftCount: qualifying.length,
      collectionAddress: OFFICIAL_COLLECTION,
      primaryNft: qualifying[0] || null,
      qualifyingNfts: qualifying,
    },
    200,
    cors,
  )
}

async function createChallenge(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'auth-challenge', 30, 60)
  const body = await readJson(request)
  const allowedActions = ['profile', 'clock-in', 'session']
  const action = allowedActions.includes(body.action) ? body.action : 'profile'
  // OPEN sign-in challenge (no walletAddress): Android 15+ cuts an app's network while another app (the wallet) is in
  // front, so the phone asks for its sign-in challenge BEFORE opening the wallet, when it does not know the account
  // yet. It names no wallet, is single-use, expires in 5 minutes and is verified against the wallet that signs it.
  const open = action === 'session' && !String(body.walletAddress || '').trim()
  const walletAddress = open ? '' : cleanWallet(body.walletAddress)
  const nonce = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()
  const message = [
    'MAXI FRIENDS WALLET AUTHORIZATION',
    `Action: ${action}`,
    `Wallet: ${open ? 'the wallet approving this sign-in' : walletAddress}`,
    `Nonce: ${nonce}`,
    `Expires: ${expiresAt}`,
    'Signing this message does not move funds.',
  ].join('\n')
  if (open)
    await env.DB.prepare("DELETE FROM auth_challenges WHERE wallet_address LIKE 'open:%' AND expires_at < ?")
      .bind(new Date().toISOString())
      .run()
  await env.DB.prepare(
    `INSERT INTO auth_challenges (wallet_address, challenge, expires_at, created_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(wallet_address) DO UPDATE SET challenge=excluded.challenge, expires_at=excluded.expires_at, created_at=CURRENT_TIMESTAMP`,
  )
    .bind(open ? `open:${nonce}` : walletAddress, message, expiresAt)
    .run()
  return json({ success: true, message, expiresAt, open }, 200, cors)
}

async function getProfile(url, env, cors) {
  requireDb(env)
  const walletAddress = cleanWallet(url.searchParams.get('wallet') || '')
  const profile = await fetchProfile(env.DB, walletAddress)
  if (!profile) return json({ success: false, error: 'Employee profile not found.' }, 404, cors)
  return json({ success: true, profile }, 200, cors)
}

async function saveProfile(request, env, cors) {
  requireDb(env)
  const body = await readJson(request)
  const walletAddress = cleanWallet(body.walletAddress)
  await verifySignedChallenge(env.DB, walletAddress, body.message, body.signature, 'profile', body.signedPayload)
  const ownership = await ownedNfts(walletAddress, env.HELIUS_API_KEY)
  const selected = ownership.find((nft) => nft.mint === String(body.nftMint || ''))
  if (!selected) throw httpError(403, 'The selected NFT is not currently in this wallet.')

  const displayName = cleanText(body.displayName, 24, true)
  const department = cleanText(body.department, 30, true)
  const bio = cleanText(body.bio, 140)
  const xUsername = cleanUsername(body.xUsername, 30)
  const telegramUsername = cleanUsername(body.telegramUsername, 32)
  const favoriteAisle = cleanText(body.favoriteAisle, 30)
  const employeeNumber = createEmployeeNumber(walletAddress)

  await ensureCareerTables(env.DB)
  await ensureMarketplaceAccounts(env.DB)
  const before = await env.DB
    .prepare('SELECT id,account_type,primary_nft_mint FROM employees WHERE wallet_address=?')
    .bind(walletAddress)
    .first()
  // The NFT is the career identity. If it was sold, the former operator is no longer
  // the active public employee for this character, but the NFT career itself remains.
  await env.DB.prepare(
    `UPDATE employees SET status='TRANSFERRED',updated_at=CURRENT_TIMESTAMP
    WHERE primary_nft_mint=? AND wallet_address<>? AND status='ACTIVE'`,
  )
    .bind(selected.mint, walletAddress)
    .run()

  await env.DB.prepare(
    `INSERT INTO employees (
    employee_number, wallet_address, primary_nft_mint, primary_nft_name, primary_nft_image,
    display_name, department, position, bio, x_username, telegram_username, favorite_aisle,
    status, is_public, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Trainee', ?, ?, ?, ?, 'ACTIVE', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  ON CONFLICT(wallet_address) DO UPDATE SET
    primary_nft_mint=excluded.primary_nft_mint,
    primary_nft_name=excluded.primary_nft_name,
    primary_nft_image=excluded.primary_nft_image,
    display_name=excluded.display_name,
    department=excluded.department,
    bio=excluded.bio,
    x_username=excluded.x_username,
    telegram_username=excluded.telegram_username,
    favorite_aisle=excluded.favorite_aisle,
    status='ACTIVE',
    updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(
      employeeNumber,
      walletAddress,
      selected.mint,
      selected.name,
      selected.image || '',
      displayName,
      department,
      bio,
      xUsername,
      telegramUsername,
      favoriteAisle,
    )
    .run()

  const employee = await env.DB.prepare('SELECT id FROM employees WHERE wallet_address = ?').bind(walletAddress).first()
  await env.DB.prepare(`INSERT OR IGNORE INTO employee_stats (employee_id) VALUES (?)`).bind(employee.id).run()
  await env.DB.prepare(`INSERT OR IGNORE INTO employee_benefits (employee_id) VALUES (?)`).bind(employee.id).run()
  await env.DB.prepare(
    `INSERT OR IGNORE INTO employee_achievements (employee_id, achievement_id)
    SELECT ?, id FROM achievements WHERE achievement_key='FOUNDING_EMPLOYEE'`,
  )
    .bind(employee.id)
    .run()

  const intent = cleanIntent(body.intent)
  if (intent)
    await env.DB.prepare('UPDATE employees SET primary_intent=? WHERE id=?').bind(intent, employee.id).run()
  if (before && before.account_type === 'builder') {
    // Worker -> MF holder: same employee record, history archived and carried over (see upgradeEmployeeToHolder).
    await upgradeEmployeeToHolder(env, { id: employee.id, account_type: 'builder' }, selected)
  } else {
    await env.DB.prepare(`UPDATE employees SET account_type='nft_holder' WHERE id=?`).bind(employee.id).run()
    await ensureNftCareer(env.DB, selected, employee.id, false)
    await syncLegacyEmployeeStatsFromCareer(env.DB, employee.id, selected.mint)
  }
  await consumeChallenge(env.DB, walletAddress)
  const session = await issueEmployeeSession(env, employee.id, walletAddress)
  return json({ success: true, profile: await fetchProfile(env.DB, walletAddress), ...session }, 200, cors)
}

// Upgrades an existing employee record to (or switches) its Stupid MF identity. Never creates a new account.
// A Worker's XP, shifts, streaks, verified jobs, reviews, applications, teams and inbox all stay on the same
// employee id. If the MF has no career yet, the Worker's own record seeds it; if the MF already has a career
// (a transferred character), that career is kept and the Worker's record is archived and still shown.
async function upgradeEmployeeToHolder(env, employee, selected) {
  const db = env.DB
  await ensureCareerTables(db)
  await ensureMarketplaceAccounts(db)
  const wasBuilder = employee.account_type === 'builder'
  await db
    .prepare(
      `UPDATE employees SET status='TRANSFERRED',updated_at=CURRENT_TIMESTAMP WHERE primary_nft_mint=? AND id<>? AND status='ACTIVE'`,
    )
    .bind(selected.mint, employee.id)
    .run()
  const existingCareer = await db.prepare('SELECT nft_mint FROM nft_careers WHERE nft_mint=?').bind(selected.mint).first()
  if (wasBuilder) {
    await refreshBuilderReward(db, employee.id)
    const stats = await db.prepare('SELECT * FROM employee_stats WHERE employee_id=?').bind(employee.id).first()
    const reward = await db
      .prepare('SELECT verified_paid_jobs,reward_status FROM builder_reward_progress WHERE employee_id=?')
      .bind(employee.id)
      .first()
    // A brand-new profile (onboarding: create profile, then apply the MF) has nothing to archive.
    const hasHistory =
      Number(stats?.total_xp || 0) > 0 || Number(stats?.total_clock_ins || 0) > 0 || Number(reward?.verified_paid_jobs || 0) > 0
    if (hasHistory) await db
      .prepare(
        `INSERT INTO employee_builder_history(employee_id,total_xp,total_clock_ins,current_streak,longest_streak,last_clock_in_date,verified_paid_jobs,reward_status,upgraded_to_mint,carried_into_career,archived_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
         ON CONFLICT(employee_id) DO UPDATE SET total_xp=excluded.total_xp,total_clock_ins=excluded.total_clock_ins,current_streak=excluded.current_streak,longest_streak=excluded.longest_streak,last_clock_in_date=excluded.last_clock_in_date,verified_paid_jobs=excluded.verified_paid_jobs,reward_status=excluded.reward_status,upgraded_to_mint=excluded.upgraded_to_mint,carried_into_career=excluded.carried_into_career,archived_at=CURRENT_TIMESTAMP`,
      )
      .bind(
        employee.id,
        Number(stats?.total_xp || 0),
        Number(stats?.total_clock_ins || 0),
        Number(stats?.current_streak || 0),
        Number(stats?.longest_streak || 0),
        stats?.last_clock_in_date || null,
        Number(reward?.verified_paid_jobs || 0),
        String(reward?.reward_status || ''),
        selected.mint,
        existingCareer ? 0 : 1,
      )
      .run()
  }
  await db
    .prepare(
      `UPDATE employees SET primary_nft_mint=?,primary_nft_name=?,primary_nft_image=?,account_type='nft_holder',status='ACTIVE',
       holder_upgraded_at=CASE WHEN ?=1 THEN COALESCE(holder_upgraded_at,CURRENT_TIMESTAMP) ELSE holder_upgraded_at END,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
    .bind(selected.mint, selected.name || 'Stupid MF', selected.image || '', wasBuilder ? 1 : 0, employee.id)
    .run()
  await db.prepare('INSERT OR IGNORE INTO employee_stats (employee_id) VALUES (?)').bind(employee.id).run()
  // A brand-new MF career starts from the Worker's own XP / shifts / streak instead of zero.
  await ensureNftCareer(db, selected, employee.id, wasBuilder && !existingCareer)
  await syncLegacyEmployeeStatsFromCareer(db, employee.id, selected.mint)
  try {
    await db.prepare('INSERT OR IGNORE INTO employee_benefits (employee_id) VALUES (?)').bind(employee.id).run()
    await db
      .prepare(
        `INSERT OR IGNORE INTO employee_achievements (employee_id, achievement_id) SELECT ?, id FROM achievements WHERE achievement_key='FOUNDING_EMPLOYEE'`,
      )
      .bind(employee.id)
      .run()
  } catch {
    // optional legacy tables
  }
  if (wasBuilder) {
    await db
      .prepare(
        `UPDATE builder_reward_progress SET reward_status=CASE WHEN reward_status IN ('approved','qualified_review') THEN 'fulfilled' ELSE reward_status END,
         fulfilled_at=CASE WHEN reward_status IN ('approved','qualified_review') THEN CURRENT_TIMESTAMP ELSE fulfilled_at END,
         reward_mint=CASE WHEN reward_status IN ('approved','qualified_review') THEN ? ELSE reward_mint END,updated_at=CURRENT_TIMESTAMP WHERE employee_id=?`,
      )
      .bind(selected.mint, employee.id)
      .run()
    await addActivity(db, employee.id, 'holder_upgrade', `upgraded to an MF employee identity (${selected.name || 'Stupid MF'}).`)
  }
}

// POST /profile/upgrade-to-holder {nftMint}: session-authenticated, no extra wallet prompt.
async function upgradeToHolder(request, env, cors) {
  const s = await requireSession(request, env)
  await securityRateLimit(request, env, 'holder-upgrade', 10, 3600)
  const b = await readJson(request)
  if (b.walletAddress && b.walletAddress !== s.wallet_address) throw httpError(403, 'Sign in with the selected wallet.')
  const mint = cleanText(b.nftMint, 60, true)
  const owned = await ownedNfts(s.wallet_address, env.HELIUS_API_KEY)
  const selected = owned.find((nft) => nft.mint === mint)
  if (!selected) throw httpError(403, 'That Stupid MF is not currently in this wallet.')
  const employee = await env.DB.prepare('SELECT id,account_type FROM employees WHERE id=?').bind(s.employee_id).first()
  if (!employee) throw httpError(404, 'Employee profile not found.')
  await upgradeEmployeeToHolder(env, employee, selected)
  const profile = await fetchProfile(env.DB, s.wallet_address)
  profile.portalRole = await portalRole(env.DB, s)
  return json({ success: true, profile }, 200, cors)
}

// POST /profile/intent {intent}: onboarding intentions are never locked; change any time.
async function setProfileIntent(request, env, cors) {
  const s = await requireSession(request, env)
  const b = await readJson(request)
  const intent = cleanIntent(b.intent)
  if (!intent) throw httpError(400, 'Choose worker, project_owner or alpha.')
  await env.DB.prepare('UPDATE employees SET primary_intent=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .bind(intent, s.employee_id)
    .run()
  const profile = await fetchProfile(env.DB, s.wallet_address)
  profile.portalRole = await portalRole(env.DB, s)
  return json({ success: true, profile }, 200, cors)
}

let marketplaceAccountsReady = false
async function addColumnIfMissing(db, table, name, definition) {
  try {
    const info = await db.prepare(`PRAGMA table_info(${table})`).all()
    if ((info.results || []).some((column) => String(column.name) === name)) return
  } catch {
    // fall through to the ALTER, which reports a duplicate column harmlessly
  }
  try {
    await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`).run()
  } catch (error) {
    if (!/duplicate column|already exists/i.test(String(error?.message || error))) throw error
  }
}
async function ensureMarketplaceAccounts(db) {
  if (marketplaceAccountsReady) return
  await addColumnIfMissing(db, 'employees', 'account_type', "TEXT NOT NULL DEFAULT 'nft_holder'")
  // Maxi Friends: onboarding intent (worker | project_owner | alpha), separate from NFT ownership.
  await addColumnIfMissing(db, 'employees', 'primary_intent', "TEXT NOT NULL DEFAULT ''")
  await addColumnIfMissing(db, 'employees', 'holder_upgraded_at', 'TEXT')
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS builder_reward_progress (
        employee_id INTEGER PRIMARY KEY,
        verified_paid_jobs INTEGER NOT NULL DEFAULT 0,
        qualified_at TEXT,
        reward_status TEXT NOT NULL DEFAULT 'in_progress',
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
    )
    .run()
  await addColumnIfMissing(db, 'builder_reward_progress', 'note', "TEXT NOT NULL DEFAULT ''")
  await addColumnIfMissing(db, 'builder_reward_progress', 'approved_at', 'TEXT')
  await addColumnIfMissing(db, 'builder_reward_progress', 'fulfilled_at', 'TEXT')
  await addColumnIfMissing(db, 'builder_reward_progress', 'reward_mint', "TEXT NOT NULL DEFAULT ''")
  await addColumnIfMissing(db, 'builder_reward_progress', 'updated_by', 'INTEGER')
  // Snapshot of a Worker's own record taken at the moment they upgrade to an MF identity (never lost).
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS employee_builder_history (
        employee_id INTEGER PRIMARY KEY,
        total_xp INTEGER NOT NULL DEFAULT 0,
        total_clock_ins INTEGER NOT NULL DEFAULT 0,
        current_streak INTEGER NOT NULL DEFAULT 0,
        longest_streak INTEGER NOT NULL DEFAULT 0,
        last_clock_in_date TEXT,
        verified_paid_jobs INTEGER NOT NULL DEFAULT 0,
        reward_status TEXT NOT NULL DEFAULT '',
        upgraded_to_mint TEXT NOT NULL DEFAULT '',
        carried_into_career INTEGER NOT NULL DEFAULT 0,
        archived_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
    )
    .run()
  marketplaceAccountsReady = true
}
const PROFILE_INTENTS = ['worker', 'project_owner', 'alpha']
function cleanIntent(value) {
  const intent = String(value || '').trim().toLowerCase()
  return PROFILE_INTENTS.includes(intent) ? intent : ''
}

async function saveBuilderProfile(request, env, cors) {
  requireDb(env)
  const body = await readJson(request)
  const walletAddress = cleanWallet(body.walletAddress)
  await verifySignedChallenge(env.DB, walletAddress, body.message, body.signature, 'profile', body.signedPayload)
  await ensureMarketplaceAccounts(env.DB)
  const displayName = cleanText(body.displayName, 24, true)
  const department = cleanText(body.department, 30) || 'Builder'
  const bio = cleanText(body.bio, 280)
  const intent = cleanIntent(body.intent)
  const employeeNumber = createEmployeeNumber(walletAddress)
  // A wallet that already carries an MF identity keeps it: this call only refreshes the profile fields.
  await env.DB.prepare(
    `INSERT INTO employees (
      employee_number,wallet_address,primary_nft_mint,primary_nft_name,primary_nft_image,
      display_name,department,position,bio,x_username,telegram_username,favorite_aisle,
      status,is_public,account_type,primary_intent,created_at,updated_at
    ) VALUES (?,?,'','NO MF YET','',?,?,'Builder',?,'','','','ACTIVE',1,'builder',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
    ON CONFLICT(wallet_address) DO UPDATE SET
      display_name=excluded.display_name,department=excluded.department,
      bio=CASE WHEN excluded.bio<>'' THEN excluded.bio ELSE employees.bio END,
      position=CASE WHEN employees.account_type='nft_holder' THEN employees.position ELSE 'Builder' END,
      status='ACTIVE',
      account_type=CASE WHEN employees.account_type='nft_holder' THEN 'nft_holder' ELSE 'builder' END,
      primary_intent=CASE WHEN excluded.primary_intent<>'' THEN excluded.primary_intent ELSE employees.primary_intent END,
      updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(employeeNumber, walletAddress, displayName, department, bio, intent)
    .run()
  const employee = await env.DB.prepare('SELECT id FROM employees WHERE wallet_address=?').bind(walletAddress).first()
  await env.DB.prepare('INSERT OR IGNORE INTO employee_stats (employee_id) VALUES (?)').bind(employee.id).run()
  await env.DB.prepare('INSERT OR IGNORE INTO builder_reward_progress (employee_id) VALUES (?)').bind(employee.id).run()
  await consumeChallenge(env.DB, walletAddress)
  // One signature, one wallet session: the app signs in with this token instead of asking the wallet again.
  const session = await issueEmployeeSession(env, employee.id, walletAddress)
  return json({ success: true, profile: await fetchProfile(env.DB, walletAddress), ...session }, 200, cors)
}

async function listEmployees(env, cors) {
  requireDb(env)
  const result = await env.DB.prepare(
    `SELECT e.employee_number, e.display_name, e.department, e.position, e.bio,
    e.x_username, e.telegram_username, e.favorite_aisle, e.primary_nft_name, e.primary_nft_image, e.created_at, COALESCE(s.rank,'Cart Collector') AS rank, COALESCE(s.total_clock_ins,0) AS total_clock_ins
    FROM employees e LEFT JOIN employee_stats s ON s.employee_id=e.id WHERE e.status='ACTIVE' ORDER BY e.created_at DESC LIMIT 250`,
  ).all()
  const employees = (result.results || []).map((row) => ({
    employeeNumber: row.employee_number,
    displayName: row.display_name,
    department: row.department,
    position: row.position,
    bio: row.bio,
    xUsername: row.x_username,
    telegramUsername: row.telegram_username,
    favoriteAisle: row.favorite_aisle,
    nftName: row.primary_nft_name,
    nftImage: normalizeImage(row.primary_nft_image),
    employeeSince: row.created_at,
    rank: row.rank,
    totalClockIns: Number(row.total_clock_ins || 0),
  }))
  return json({ success: true, employees }, 200, cors)
}

async function clockIn(request, env, cors) {
  requireDb(env)
  const body = await readJson(request)

  // A valid Employee Portal session was already created with a wallet signature.
  // On mobile, asking Phantom to sign a second message for every clock-in can fail
  // with "account has not been authorized" even though the holder is logged in.
  // Prefer the authenticated session, then re-check live NFT ownership with Helius.
  let walletAddress = ''
  let session = null
  try {
    session = await requireSession(request, env)
    walletAddress = session.wallet_address.startsWith('member:') ? session.wallet_address : cleanWallet(session.wallet_address)
    if (body.walletAddress && cleanWallet(body.walletAddress) !== walletAddress) {
      throw httpError(403, 'The connected wallet does not match this employee session.')
    }
  } catch (sessionError) {
    if (session) throw sessionError
    // Backward-compatible signed-challenge path for older clients without a session.
    walletAddress = cleanWallet(body.walletAddress)
    if (!body.message || !body.signature) throw sessionError
    await verifySignedChallenge(env.DB, walletAddress, body.message, body.signature, 'clock-in', body.signedPayload)
  }

  if (session?.account_type === 'builder') {
    const verified = await ownedNfts(walletAddress, env.HELIUS_API_KEY)
    const plus = verified.length ? null : await entitlement(env,session.employee_id)
    const today = pacificDate()
    const result = await recordPunch(env.DB, session.employee_id, today, 0, verified, livePlus(plus))
    if (Number(result.meta?.changes || 0)) {
      await env.DB.prepare(
        `UPDATE employee_stats SET total_clock_ins=COALESCE(total_clock_ins,0)+1,last_clock_in_date=?,updated_at=CURRENT_TIMESTAMP WHERE employee_id=?`,
      )
        .bind(today, session.employee_id)
        .run()
      await addActivity(env.DB, session.employee_id, 'builder_clock_in', 'clocked in. XP is reserved for verified Stupid MF holders.')
    }
    return json(
      {
        success: true,
        alreadyClockedIn: Number(result.meta?.changes || 0) === 0,
        profile: await fetchProfile(env.DB, walletAddress),
      },
      200,
      cors,
    )
  }

  const holderNfts = await ownedNfts(walletAddress, env.HELIUS_API_KEY)
  if (!holderNfts.length) {
    // A subscriber can upgrade to holder and later transfer the NFT. Keep the
    // account's daily benefit, without granting NFT XP or modifying its career.
    const plus = session && await entitlement(env, session.employee_id)
    if (!livePlus(plus)) throw httpError(403, 'An active MAXI+ membership or verified Stupid MF is required to clock in.')
    const result = await recordPunch(env.DB, session.employee_id, pacificDate(), 0, [], true)
    const profile = await fetchProfile(env.DB, walletAddress)
    return json({ success: true, alreadyClockedIn: !result.meta?.changes,
      profile: { ...profile, clockedInToday: true, verifiedHolder: false } }, 200, cors)
  }
  const employee = await env.DB.prepare(
    "SELECT id,primary_nft_mint FROM employees WHERE wallet_address=? AND status='ACTIVE'",
  )
    .bind(walletAddress)
    .first()
  if (!employee) throw httpError(404, 'Create your employee profile before clocking in.')
  const selected = holderNfts.find((n) => n.mint === employee.primary_nft_mint)
  if (!selected)
    throw httpError(
      409,
      'Your active employee character is no longer in this wallet. Log out and reconnect to select an NFT you currently own.',
    )

  await ensureCareerTables(env.DB)
  await ensureNftCareer(env.DB, selected, employee.id, true)
  const today = pacificDate()
  const result = await recordPunch(env.DB, employee.id, today, 1, holderNfts)
  const alreadyClockedIn = Number(result.meta?.changes || 0) === 0
  if (!alreadyClockedIn) {
    await updateNftCareerClockIn(env.DB, selected.mint, employee.id, today)
    await syncLegacyEmployeeStatsFromCareer(env.DB, employee.id, selected.mint)
    await addActivity(env.DB, employee.id, 'clock_in', 'clocked in for today’s shift.')
  }
  if (!session && body.message && body.signature) await consumeChallenge(env.DB, walletAddress)
  return json({ success: true, alreadyClockedIn, profile: await fetchProfile(env.DB, walletAddress) }, 200, cors)
}

async function updateStats(db, employeeId, today) {
  // Legacy compatibility wrapper. New career progression is NFT-bound.
  const employee = await db.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(employeeId).first()
  if (!employee?.primary_nft_mint) return
  await updateNftCareerClockIn(db, employee.primary_nft_mint, employeeId, today)
  await syncLegacyEmployeeStatsFromCareer(db, employeeId, employee.primary_nft_mint)
}

async function fetchProfile(db, walletAddress) {
  await ensureCareerTables(db)
  await ensureMarketplaceAccounts(db)
  await ensureProfileAvatarTable(db)
  await ensureDiscoveryTables(db)
  const row = await db.prepare(`SELECT e.* FROM employees e WHERE e.wallet_address=?`).bind(walletAddress).first()
  if (!row) return null
  const avatar = await db
    .prepare(`SELECT mime_type,data_base64 FROM maxi_profile_avatars WHERE employee_id=?`)
    .bind(row.id)
    .first()
  const banner = await db.prepare(`SELECT mime_type,data_base64 FROM maxi_profile_banners WHERE employee_id=?`).bind(row.id).first()
  const discovery = await db.prepare(`SELECT * FROM maxi_discovery_profiles WHERE employee_id=?`).bind(row.id).first()
  let career = null
  if (row.primary_nft_mint) {
    career = await db.prepare(`SELECT * FROM nft_careers WHERE nft_mint=?`).bind(row.primary_nft_mint).first()
    if (!career) {
      const legacy = await db.prepare(`SELECT * FROM employee_stats WHERE employee_id=?`).bind(row.id).first()
      await createCareerFromLegacy(
        db,
        { mint: row.primary_nft_mint, name: row.primary_nft_name, image: row.primary_nft_image, isAlpha: false },
        row.id,
        legacy,
      )
      career = await db.prepare(`SELECT * FROM nft_careers WHERE nft_mint=?`).bind(row.primary_nft_mint).first()
    }
  }
  let summary = career ? await careerSummary(db, career) : emptyCareerSummary()
  if (!career && row.account_type === 'builder') {
    const builderStats = await db
      .prepare(
        `SELECT total_xp,total_clock_ins,current_streak,longest_streak,last_clock_in_date,rank FROM employee_stats WHERE employee_id=?`,
      )
      .bind(row.id)
      .first()
    summary = {
      ...summary,
      totalXp: Number(builderStats?.total_xp || 0),
      totalClockIns: Number(builderStats?.total_clock_ins || 0),
      currentStreak: Number(builderStats?.current_streak || 0),
      longestStreak: Number(builderStats?.longest_streak || 0),
      lastClockInDate: builderStats?.last_clock_in_date || null,
      rank: builderStats?.rank || 'Builder',
    }
  }
  const accountType = row.account_type || 'nft_holder'
  if (accountType === 'builder') await refreshBuilderReward(db, row.id)
  const builderReward =
    accountType === 'builder'
      ? await db
          .prepare(
            `SELECT verified_paid_jobs,reward_status,qualified_at,note,approved_at,fulfilled_at,reward_mint FROM builder_reward_progress WHERE employee_id=?`,
          )
          .bind(row.id)
          .first()
      : null
  const builderHistory = await db
    .prepare('SELECT * FROM employee_builder_history WHERE employee_id=?')
    .bind(row.id)
    .first()
  return {
    employeeNumber: row.employee_number,
    displayName: row.display_name,
    department: row.department,
    position: row.position,
    bio: row.bio,
    xUsername: row.x_username,
    telegramUsername: row.telegram_username,
    username: row.app_username || '',
    headline: discovery?.headline || '',
    skills: (() => { try { return JSON.parse(discovery?.skills || '[]') } catch { return [] } })(),
    availability: discovery?.availability || 'open',
    rateLabel: discovery?.rate_label || '',
    portfolioUrl: discovery?.portfolio_url || '',
    lookingFor: discovery?.looking_for || '',
    favoriteAisle: row.favorite_aisle,
    nftMint: row.primary_nft_mint,
    nftName: row.primary_nft_name,
    nftImage: normalizeImage(row.primary_nft_image),
    avatarUrl: avatar?.data_base64 ? `data:${avatar.mime_type};base64,${avatar.data_base64}` : '',
    bannerUrl: banner?.data_base64 ? `data:${banner.mime_type};base64,${banner.data_base64}` : '',
    status: row.status,
    employeeSince: row.created_at,
    totalXp: summary.totalXp,
    totalClockIns: summary.totalClockIns,
    currentStreak: summary.currentStreak,
    longestStreak: summary.longestStreak,
    rank: summary.rank,
    clockedInToday: summary.lastClockInDate === pacificDate(),
    career: summary,
    accountType,
    primaryIntent: row.primary_intent || '',
    verifiedHolder: accountType === 'nft_holder',
    holderUpgradedAt: row.holder_upgraded_at || null,
    builderReward: builderReward
      ? {
          verifiedPaidJobs: Number(builderReward.verified_paid_jobs || 0),
          target: 10,
          rewardStatus: builderReward.reward_status || 'in_progress',
          qualifiedAt: builderReward.qualified_at || null,
          note: builderReward.note || '',
          approvedAt: builderReward.approved_at || null,
          fulfilledAt: builderReward.fulfilled_at || null,
          rewardMint: builderReward.reward_mint || '',
        }
      : null,
    builderHistory: builderHistory
      ? {
          totalXp: Number(builderHistory.total_xp || 0),
          totalClockIns: Number(builderHistory.total_clock_ins || 0),
          longestStreak: Number(builderHistory.longest_streak || 0),
          verifiedPaidJobs: Number(builderHistory.verified_paid_jobs || 0),
          carriedIntoCareer: Boolean(builderHistory.carried_into_career),
          archivedAt: builderHistory.archived_at || null,
        }
      : null,
  }
}

async function ensureProfileAvatarTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_profile_avatars (employee_id INTEGER PRIMARY KEY,mime_type TEXT NOT NULL,data_base64 TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS maxi_profile_banners (employee_id INTEGER PRIMARY KEY,mime_type TEXT NOT NULL,data_base64 TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  ).run()
}

async function updateProfileAvatar(request, env, cors) {
  const session = await requireSession(request, env)
  await ensureProfileAvatarTable(env.DB)
  await securityRateLimit(request, env, 'profile-avatar', 12, 3600)
  const body = await readJson(request)
  const avatar = cleanTeamLogo(body.avatarDataUrl)
  if (!avatar) throw httpError(400, 'Choose a profile image first.')
  await env.DB.prepare(
    `INSERT INTO maxi_profile_avatars(employee_id,mime_type,data_base64,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP)
     ON CONFLICT(employee_id) DO UPDATE SET mime_type=excluded.mime_type,data_base64=excluded.data_base64,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(session.employee_id, avatar.mimeType, avatar.dataBase64)
    .run()
  return json({ success: true, avatarUrl: `data:${avatar.mimeType};base64,${avatar.dataBase64}` }, 200, cors)
}

async function updateProfileBanner(request, env, cors) {
  const session = await requireSession(request, env)
  await ensureProfileAvatarTable(env.DB)
  await securityRateLimit(request, env, 'profile-banner', 8, 3600)
  const body = await readJson(request)
  if (body.remove === true) {
    await env.DB.prepare(`DELETE FROM maxi_profile_banners WHERE employee_id=?`).bind(session.employee_id).run()
    return json({ success: true, bannerUrl: '' }, 200, cors)
  }
  const banner = cleanTeamLogo(body.bannerDataUrl)
  if (!banner) throw httpError(400, 'Choose a banner image first.')
  await env.DB.prepare(
    `INSERT INTO maxi_profile_banners(employee_id,mime_type,data_base64,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP)
     ON CONFLICT(employee_id) DO UPDATE SET mime_type=excluded.mime_type,data_base64=excluded.data_base64,updated_at=CURRENT_TIMESTAMP`,
  ).bind(session.employee_id, banner.mimeType, banner.dataBase64).run()
  return json({ success: true, bannerUrl: `data:${banner.mimeType};base64,${banner.dataBase64}` }, 200, cors)
}

async function publicProfileAvatar(url, env, cors) {
  await ensureProfileAvatarTable(env.DB)
  const employeeId = positiveId(url.searchParams.get('employeeId'), 'Choose an employee.')
  const avatar = await env.DB.prepare(`SELECT mime_type,data_base64 FROM maxi_profile_avatars WHERE employee_id=? AND EXISTS (SELECT 1 FROM employees e WHERE e.id=?1 AND e.status='ACTIVE' AND e.is_public=1)`).bind(employeeId).first()
  if (!avatar?.data_base64) throw httpError(404, 'Profile image not found.')
  const binary = atob(avatar.data_base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return new Response(bytes, { status: 200, headers: { ...cors, 'content-type': avatar.mime_type, 'cache-control': 'private, no-cache' } })
}

async function verifySignedChallenge(db, walletAddress, message, signatureBase64, action, signedPayloadBase64 = '') {
  const readChallenge = (key) =>
    db.prepare('SELECT challenge, expires_at FROM auth_challenges WHERE wallet_address=?').bind(key).first()
  let stored = await readChallenge(walletAddress)
  let openKey = ''
  if ((!stored || stored.challenge !== message) && action === 'session') {
    // An open sign-in challenge (see createChallenge), found by the nonce in the signed message.
    const nonce = /^Nonce: ([0-9a-f-]{36})$/m.exec(String(message || ''))?.[1]
    const open = nonce ? await readChallenge(`open:${nonce}`) : null
    if (open && open.challenge === message) {
      stored = open
      openKey = `open:${nonce}`
    }
  }
  if (!stored || stored.challenge !== message) throw httpError(401, 'Authorization challenge is missing or invalid.')
  if (new Date(stored.expires_at).getTime() < Date.now())
    throw httpError(401, 'Authorization challenge expired. Try again.')
  if (!String(message).includes(`Action: ${action}`)) throw httpError(401, 'Authorization action does not match.')
  const publicKey = base58Decode(walletAddress)
  const key = await crypto.subtle.importKey('raw', publicKey, { name: 'Ed25519' }, false, ['verify'])
  const messageBytes = new TextEncoder().encode(message)
  // Wallets differ in what sign_messages returns: the 64-byte signature, message + signature, or signature + message.
  const candidates = []
  const decode = (value) => {
    try {
      return value ? base64Decode(String(value)) : null
    } catch {
      return null
    }
  }
  const direct = decode(signatureBase64)
  if (direct && direct.length === 64) candidates.push(direct)
  for (const bytes of [decode(signedPayloadBase64), direct && direct.length > 64 ? direct : null]) {
    if (!bytes || bytes.length < 64) continue
    candidates.push(bytes.slice(bytes.length - 64), bytes.slice(0, 64))
  }
  for (const signature of candidates) {
    if (signature.length === 64 && (await crypto.subtle.verify({ name: 'Ed25519' }, key, signature, messageBytes))) {
      if (openKey) {
        // Single use: only the request that deletes the open challenge may continue.
        const used = await db
          .prepare('DELETE FROM auth_challenges WHERE wallet_address=? AND challenge=?')
          .bind(openKey, message)
          .run()
        if (!Number(used?.meta?.changes || 0)) throw httpError(401, 'Authorization challenge was already used. Try again.')
      }
      return
    }
  }
  throw httpError(401, 'Wallet signature could not be verified.')
}

async function consumeChallenge(db, walletAddress) {
  await db.prepare('DELETE FROM auth_challenges WHERE wallet_address=?').bind(walletAddress).run()
}
async function ownedNfts(wallet, key) {
  if(String(wallet).startsWith('member:'))return []
  return (await getAllAssetsByOwner(wallet, key)).filter(belongsToCollection).map(formatNft)
}

async function listPlayableNfts(request, env, cors) {
  const session = await requireSession(request, env)
  const nfts = await ownedNfts(session.wallet_address, env.HELIUS_API_KEY)
  return json({ success: true, nfts }, 200, cors)
}

async function getAllAssetsByOwner(walletAddress, apiKey) {
  const endpoint = `https://mainnet.helius-rpc.com/?api-key=${apiKey}`
  const all = []
  let page = 1
  const limit = 1000
  while (page <= 10) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `maxi-${page}`,
        method: 'getAssetsByOwner',
        params: {
          ownerAddress: walletAddress,
          page,
          limit,
          displayOptions: { showFungible: false, showNativeBalance: false },
        },
      }),
    })
    if (!response.ok) throw new Error(`Helius returned HTTP ${response.status}.`)
    const data = await response.json()
    if (data.error) throw new Error(data.error.message || 'Helius request failed.')
    const items = Array.isArray(data.result?.items) ? data.result.items : []
    all.push(...items.filter(item => !item.burnt && item.ownership?.owner === walletAddress))
    if (items.length < limit) break
    page++
  }
  return all
}

function belongsToCollection(asset) {
  return (
    Array.isArray(asset.grouping) &&
    asset.grouping.some((g) => g.group_key === 'collection' && g.group_value === OFFICIAL_COLLECTION && g.verified !== false)
  )
}
function formatNft(asset) {
  const files = Array.isArray(asset.content?.files) ? asset.content.files : []
  const image =
    asset.content?.links?.image ||
    files.find((f) => f.cdn_uri)?.cdn_uri ||
    files.find((f) => f.uri)?.uri ||
    asset.content?.metadata?.image ||
    ''
  const attributes = Array.isArray(asset.content?.metadata?.attributes) ? asset.content.metadata.attributes : []
  const traits = attributes.map((a) => ({
    traitType: String(a?.trait_type || a?.traitType || '').slice(0, 80),
    value: String(a?.value ?? '').slice(0, 120),
  }))
  const isAlpha = traits.some((t) => /background/i.test(t.traitType) && /(^|\b)red(\b|$)/i.test(t.value))
  return {
    mint: asset.id,
    name: asset.content?.metadata?.name || 'Stupid MF',
    image: normalizeImage(image),
    traits,
    isAlpha,
  }
}
function normalizeImage(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  if (raw.startsWith('ipfs://')) return `https://ipfs.io/ipfs/${raw.slice(7)}`
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' ? u.toString() : ''
  } catch {
    return ''
  }
}
function createEmployeeNumber(wallet) {
  let hash = 0
  for (const ch of wallet) hash = (hash * 31 + ch.charCodeAt(0)) % 900000
  return String(hash + 100000)
}
function rankFromXp(xp) {
  if (xp >= 365) return 'THE MAXI'
  if (xp >= 300) return 'Regional Manager'
  if (xp >= 240) return 'Store Manager'
  if (xp >= 180) return 'Assistant Manager'
  if (xp >= 120) return 'Department Manager'
  if (xp >= 60) return 'Night Shift'
  if (xp >= 30) return 'Produce Associate'
  if (xp >= 14) return 'Milk Stocker'
  if (xp >= 7) return 'Cashier'
  return 'Cart Collector'
}
function pacificDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}
function addDays(dateString, days) {
  const d = new Date(`${dateString}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
function cleanWallet(value) {
  const wallet = String(value || '').trim()
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet)) throw httpError(400, 'A valid Solana wallet address is required.')
  return wallet
}
function cleanText(value, max, required = false) {
  const text = String(value || '')
    .trim()
    .slice(0, max)
  if (required && !text) throw httpError(400, 'Required profile fields are missing.')
  return text
}
function cleanUsername(value, max) {
  return String(value || '')
    .trim()
    .replace(/^@/, '')
    .replace(/[^A-Za-z0-9_]/g, '')
    .slice(0, max)
}
function requireDb(env) {
  if (!env.DB) throw httpError(500, 'D1 database binding DB is not configured.')
}
async function readJson(request, limit=1_000_000) {
  const contentType = String(request.headers.get('Content-Type') || '').toLowerCase()
  if (!contentType.includes('application/json')) throw httpError(415, 'Content-Type must be application/json.')
  const declaredLength = Number(request.headers.get('Content-Length') || 0)
  if (declaredLength > limit) throw httpError(413, 'Request body is too large.')
  try {
    const raw = await request.text()
    if (raw.length > limit) throw httpError(413, 'Request body is too large.')
    return JSON.parse(raw)
  } catch (error) {
    if (error?.status === 413 || error?.status === 415) throw error
    throw httpError(400, 'Request body must be valid JSON.')
  }
}
function httpError(status, message) {
  const e = new Error(message)
  e.status = status
  return e
}
function corsHeaders(origin) {
  const normalized = String(origin || '').replace(/\/$/, '')
  const allowed = ALLOWED_ORIGINS.includes(normalized)
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, PAYMENT-SIGNATURE, X-PAYMENT',
    'Access-Control-Expose-Headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE',
    'Access-Control-Max-Age': '86400',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    Vary: 'Origin',
  }
  if (allowed) headers['Access-Control-Allow-Origin'] = normalized
  return headers
}
function json(data, status, cors) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store', ...cors },
  })
}
function base64Decode(value) {
  const binary = atob(value)
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}
function base58Decode(value) {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const bytes = [0]
  for (const char of value) {
    const digit = alphabet.indexOf(char)
    if (digit < 0) throw httpError(400, 'Invalid wallet public key.')
    let carry = digit
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58
      bytes[i] = carry & 255
      carry >>= 8
    }
    while (carry) {
      bytes.push(carry & 255)
      carry >>= 8
    }
  }
  for (let i = 0; value[i] === '1' && i < value.length - 1; i++) bytes.push(0)
  return new Uint8Array(bytes.reverse())
}

async function createSession(request, env, cors) {
  requireDb(env)
  const body = await readJson(request)
  const walletAddress = cleanWallet(body.walletAddress)
  await verifySignedChallenge(env.DB, walletAddress, body.message, body.signature, 'session', body.signedPayload)
  await ensureMarketplaceAccounts(env.DB)
  let employee = await env.DB.prepare('SELECT id,primary_nft_mint,account_type FROM employees WHERE wallet_address=?')
    .bind(walletAddress)
    .first()
  if (employee?.account_type === 'builder') return createBuilderSession(env, cors, walletAddress, employee)
  if (!employee) throw httpError(404, 'Create your employee profile first.')
  const holderNfts = await ownedNfts(walletAddress, env.HELIUS_API_KEY)
  if (!holderNfts.length) {
    // The MF left this wallet: keep the same employee record (history, jobs, teams, inbox) as a Worker.
    await env.DB.prepare(
      `UPDATE employees SET account_type='builder',primary_nft_mint='',primary_nft_name='NO MF YET',primary_nft_image='',status='ACTIVE',updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(employee.id)
      .run()
    await env.DB.prepare('INSERT OR IGNORE INTO builder_reward_progress (employee_id) VALUES (?)').bind(employee.id).run()
    // The MF's career stays with the MF (it moved to its new owner). This wallet goes back to its own Worker record:
    // the one archived when it upgraded, or a fresh one. Jobs, reviews, teams and inbox are untouched.
    const history = await env.DB.prepare('SELECT * FROM employee_builder_history WHERE employee_id=?').bind(employee.id).first()
    await env.DB.prepare('INSERT OR IGNORE INTO employee_stats (employee_id) VALUES (?)').bind(employee.id).run()
    await env.DB.prepare(
      `UPDATE employee_stats SET total_xp=?,total_clock_ins=?,current_streak=?,longest_streak=?,last_clock_in_date=?,updated_at=CURRENT_TIMESTAMP WHERE employee_id=?`,
    )
      .bind(
        Number(history?.total_xp || 0),
        Number(history?.total_clock_ins || 0),
        Number(history?.current_streak || 0),
        Number(history?.longest_streak || 0),
        history?.last_clock_in_date || null,
        employee.id,
      )
      .run()
    await addActivity(env.DB, employee.id, 'holder_downgrade', 'no longer holds a Stupid MF; continuing as a Worker.')
    return createBuilderSession(env, cors, walletAddress, employee)
  }
  let activeNft = holderNfts.find((n) => n.mint === employee.primary_nft_mint)
  const retainedPrimary = Boolean(activeNft)
  if (!activeNft) {
    // A sold primary character must never keep granting access. If the wallet still owns
    // another MF, safely move the employee badge to the first currently-owned character.
    activeNft = holderNfts[0]
    await env.DB.prepare(
      `UPDATE employees SET primary_nft_mint=?,primary_nft_name=?,primary_nft_image=?,status='ACTIVE',updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(activeNft.mint, activeNft.name, activeNft.image || '', employee.id)
      .run()
  } else {
    await env.DB.prepare(`UPDATE employees SET status='ACTIVE',updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(employee.id)
      .run()
  }
  await ensureCareerTables(env.DB)
  await ensureNftCareer(env.DB, activeNft, employee.id, retainedPrimary)
  await syncLegacyEmployeeStatsFromCareer(env.DB, employee.id, activeNft.mint)
  const token = crypto.randomUUID() + crypto.randomUUID()
  const tokenHash = await sha256(token)
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString()
  await env.DB.prepare(
    `INSERT INTO employee_sessions (token_hash,employee_id,wallet_address,expires_at,created_at,last_seen_at)
    VALUES (?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(tokenHash, employee.id, walletAddress, expiresAt)
    .run()
  await consumeChallenge(env.DB, walletAddress)
  return json({ success: true, token, expiresAt }, 200, cors)
}

// A 7-day employee session for a wallet that just proved itself with a signed challenge.
async function issueEmployeeSession(env, employeeId, walletAddress) {
  const token = crypto.randomUUID() + crypto.randomUUID()
  const tokenHash = await sha256(token)
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString()
  await env.DB.prepare(
    `INSERT INTO employee_sessions (token_hash,employee_id,wallet_address,expires_at,created_at,last_seen_at)
    VALUES (?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(tokenHash, employeeId, walletAddress, expiresAt)
    .run()
  return { token, expiresAt }
}

async function createBuilderSession(env, cors, walletAddress, builder) {
  const token = crypto.randomUUID() + crypto.randomUUID()
  const tokenHash = await sha256(token)
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString()
  await env.DB.prepare(
    `INSERT INTO employee_sessions (token_hash,employee_id,wallet_address,expires_at,created_at,last_seen_at)
    VALUES (?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(tokenHash, builder.id, walletAddress, expiresAt)
    .run()
  await consumeChallenge(env.DB, walletAddress)
  return json({ success: true, token, expiresAt }, 200, cors)
}

async function getSessionProfile(request, env, cors) {
  await ensureMarketplaceAccounts(env.DB)
  const s = await requireSession(request, env)
  const profile = await fetchProfile(env.DB, s.wallet_address)
  profile.portalRole = await portalRole(env.DB, s)
  return json({ success: true, walletAddress: s.wallet_address, profile }, 200, cors)
}
async function requireSession(request, env) {
  requireDb(env)
  await ensureMarketplaceAccounts(env.DB)
  const auth = request.headers.get('Authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) throw httpError(401, 'Employee session required.')
  const hash = await sha256(token)
  const row = await env.DB.prepare(
    `SELECT s.*,e.status,COALESCE(e.account_type,'nft_holder') account_type FROM employee_sessions s JOIN employees e ON e.id=s.employee_id WHERE s.token_hash=?`,
  )
    .bind(hash)
    .first()
  if (!row || row.status !== 'ACTIVE' || !(Date.parse(row.expires_at) > Date.now()))
    throw httpError(401, 'Employee session expired.')
  await env.DB.prepare('UPDATE employee_sessions SET last_seen_at=CURRENT_TIMESTAMP WHERE id=?').bind(row.id).run()
  return row
}
async function optionalSession(request, env) {
  requireDb(env)
  const auth = request.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) return null
  return requireSession(request, env)
}
async function employeeSummary(db, id) {
  return db
    .prepare(
      `SELECT e.id,e.employee_number,e.display_name,e.department,e.primary_nft_image,COALESCE(s.rank,'Cart Collector') rank,COALESCE(s.total_clock_ins,0) total_clock_ins FROM employees e LEFT JOIN employee_stats s ON s.employee_id=e.id WHERE e.id=?`,
    )
    .bind(id)
    .first()
}
async function addActivity(db, employeeId, type, text) {
  await db
    .prepare('INSERT INTO activity_feed (employee_id,type,text,created_at) VALUES (?,?,?,CURRENT_TIMESTAMP)')
    .bind(employeeId, type, text)
    .run()
}
async function updatePresence(request, env, cors) {
  const s = await requireSession(request, env),
    b = await readJson(request)
  const status = cleanText(b.status, 30) || 'Online',
    game = cleanText(b.game, 60),
    party = cleanText(b.partySize, 20),
    rawJoin = cleanText(b.joinUrl, 500),
    note = cleanText(b.note, 100)
  // The website accepts either a verified external join link or a plain gamertag.
  // A gamertag is displayed as text beside the game and is never made clickable.
  const isLink = /^https?:\/\//i.test(rawJoin)
  const join = rawJoin && isLink ? requireTrustedExternalUrl(rawJoin, 'Coworker join link') : ''
  const gameWithGamertag = rawJoin && !isLink ? cleanText(`${game}${game ? ' · ' : ''}GT: ${rawJoin}`, 82) : game
  await env.DB.prepare(
    `INSERT INTO employee_presence(employee_id,status,current_game,party_size,party_max,join_link,updated_at) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(employee_id) DO UPDATE SET status=excluded.status,current_game=excluded.current_game,party_size=excluded.party_size,party_max=excluded.party_max,join_link=excluded.join_link,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(s.employee_id, status, gameWithGamertag, parsePartySize(party).size, parsePartySize(party).max, join)
    .run()
  if (join)
    await recordAutoApprovedLink(env.DB, {
      sourceType: 'presence_link',
      sourceId: s.employee_id,
      employeeId: s.employee_id,
      url: join,
      label: `${status}${gameWithGamertag ? ' · ' + gameWithGamertag : ''}`,
    })
  return json({ success: true, linkStatus: join ? 'approved' : 'none' }, 200, cors)
}
async function listPresence(request, env, cors) {
  await requireSession(request, env)
  requireDb(env)
  const r = await env.DB.prepare(
    `SELECT e.id,e.display_name,e.primary_nft_image,e.primary_nft_mint,COALESCE(s.rank,'Cart Collector') rank,p.status,p.current_game AS game,p.party_size,p.party_max,p.join_link AS join_url,p.updated_at AS last_seen_at FROM employee_presence p JOIN employees e ON e.id=p.employee_id LEFT JOIN employee_stats s ON s.employee_id=e.id WHERE p.updated_at>=datetime('now','-5 minutes') ORDER BY p.updated_at DESC`,
  ).all()
  return json(
    {
      success: true,
      employees: (r.results || []).map((x) => ({
        displayName: x.display_name,
        nftImage: normalizeImage(x.primary_nft_image),
        nftMint: x.primary_nft_mint,
        rank: x.rank,
        status: x.status,
        game: x.game,
        partySize: x.party_size,
        joinUrl: x.join_url ? trustedExternalUrlOrEmpty(x.join_url) : '',
        joinLinkStatus: x.join_url ? 'approved' : 'none',
        note: '',
        lastSeen: x.last_seen_at,
      })),
    },
    200,
    cors,
  )
}
async function createDiscussionPost(request, env, cors) {
  const s = await requireSession(request, env),
    b = await readJson(request),
    cat = cleanText(b.category, 30, true),
    title = cleanText(b.title, 80, true),
    msg = cleanText(b.message, 600, true)
  await securityRateLimit(request, env, 'discussion-post', 20, 3600)
  await env.DB.prepare(
    'INSERT INTO discussion_posts(employee_id,category,title,message,created_at,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)',
  )
    .bind(s.employee_id, cat, title, msg)
    .run()
  await addActivity(env.DB, s.employee_id, 'post', 'pinned a note in the locker room.')
  return json({ success: true }, 201, cors)
}
async function createDiscussionReply(request, env, cors) {
  const s = await requireSession(request, env),
    b = await readJson(request),
    id = Number(b.postId),
    msg = cleanText(b.message, 300, true)
  await securityRateLimit(request, env, 'discussion-reply', 60, 3600)
  if (!Number.isInteger(id) || id < 1) throw httpError(400, 'Valid post required.')
  const p = await env.DB.prepare('SELECT id FROM discussion_posts WHERE id=?').bind(id).first()
  if (!p) throw httpError(404, 'Post not found.')
  await env.DB.prepare(
    'INSERT INTO discussion_replies(post_id,employee_id,message,created_at) VALUES(?,?,?,CURRENT_TIMESTAMP)',
  )
    .bind(id, s.employee_id, msg)
    .run()
  return json({ success: true }, 201, cors)
}
async function discussionFeed(request, url, env, cors) {
  await requireSession(request, env)
  requireDb(env)
  const cat = String(url.searchParams.get('category') || '').slice(0, 30)
  const q = cat ? `WHERE p.category=?` : ``
  const stmt = env.DB.prepare(
    `SELECT p.id,p.category,p.title,p.message,p.created_at,e.display_name,e.primary_nft_image,COALESCE(s.rank,'Cart Collector') rank FROM discussion_posts p JOIN employees e ON e.id=p.employee_id LEFT JOIN employee_stats s ON s.employee_id=e.id ${q} ORDER BY p.created_at DESC LIMIT 80`,
  )
  const r = cat ? await stmt.bind(cat).all() : await stmt.all()
  const posts = []
  for (const p of r.results || []) {
    const rr = await env.DB.prepare(
      `SELECT r.message,r.created_at,e.display_name,COALESCE(s.rank,'Cart Collector') rank FROM discussion_replies r JOIN employees e ON e.id=r.employee_id LEFT JOIN employee_stats s ON s.employee_id=e.id WHERE r.post_id=? ORDER BY r.created_at ASC LIMIT 100`,
    )
      .bind(p.id)
      .all()
    posts.push({
      id: p.id,
      category: p.category,
      title: p.title,
      message: p.message,
      createdAt: p.created_at,
      displayName: p.display_name,
      nftImage: normalizeImage(p.primary_nft_image),
      rank: p.rank,
      replies: (rr.results || []).map((x) => ({
        message: x.message,
        createdAt: x.created_at,
        displayName: x.display_name,
        rank: x.rank,
      })),
    })
  }
  return json({ success: true, posts }, 200, cors)
}
// Keep holder photos out of the public Floor media endpoint and chat poll payload.
async function chatPhotos(db,install=false) {
  const exists=async()=>(await db.prepare('PRAGMA table_info(breakroom_chat)').all()).results.some(c=>c.name==='holder_photo')
  if(await exists())return true
  if(!install)return false
  try {await db.prepare('ALTER TABLE breakroom_chat ADD COLUMN holder_photo TEXT').run()}
  catch(error){if(!await exists())throw error}
  return true
}
async function sendChat(request, env, cors) {
  const s=await requireNftHolderSession(request,env)
  const b=await readJson(request,1_210_000)
  const photo=floorImage(b.mediaDataUrl,httpError)
  const message=String(b.message||'').trim()
  if(!message&&!photo)throw httpError(400,'Add a message or photo.')
  if(message.length>240)throw httpError(400,'Keep messages to 240 characters.')
  await securityRateLimit(request,env,'breakroom-chat',90,3600)
  if(photo){
    await securityRateLimit(request,env,'holder-chat-photo',12,3600)
    await chatPhotos(env.DB,true)
    await env.DB.prepare('INSERT INTO breakroom_chat(employee_id,message,created_at,holder_photo) VALUES(?,?,CURRENT_TIMESTAMP,?)')
      .bind(s.employee_id,message,photo).run()
  }else{
    await env.DB.prepare('INSERT INTO breakroom_chat(employee_id,message,created_at) VALUES(?,?,CURRENT_TIMESTAMP)')
      .bind(s.employee_id,message).run()
  }
  return json({success:true},201,cors)
}
async function listChat(request,env,cors){
  const s=await requireNftHolderSession(request,env)
  const params=new URL(request.url).searchParams
  const media=await chatPhotos(env.DB)
  if(params.has('photo')){
    const id=positiveId(params.get('photo'),'Choose a photo.')
    const row=media && await env.DB.prepare('SELECT holder_photo FROM breakroom_chat WHERE rowid=?')
      .bind(id).first()
    if(!row?.holder_photo)throw httpError(404,'Photo unavailable.')
    return json({success:true,image:row.holder_photo},200,cors)
  }
  const {results}=await env.DB.prepare(`SELECT c.rowid id,c.employee_id,c.message,c.created_at,
    ${media?'c.holder_photo IS NOT NULL':'0'} has_photo,e.display_name,e.primary_nft_image,
    COALESCE(s.rank,'Cart Collector') rank FROM breakroom_chat c JOIN employees e ON e.id=c.employee_id
    LEFT JOIN employee_stats s ON s.employee_id=e.id ORDER BY c.created_at DESC,c.rowid DESC LIMIT 100`).all()
  return json({success:true,messages:results.reverse().map(x=>({
    id:Number(x.id),mine:x.employee_id===s.employee_id,message:x.message,createdAt:x.created_at,
    displayName:x.display_name,nftImage:normalizeImage(x.primary_nft_image),rank:x.rank,hasPhoto:!!x.has_photo
  }))},200,cors)
}
async function requireNftHolderSession(request, env) {
  const session = await requireSession(request, env)
  if (session.account_type === 'builder') throw httpError(403, 'The Locker Room is for verified Stupid MF holders.')
  return session
}
async function createParty(request, env, cors) {
  const session = await requireSession(request, env),
    b = await readJson(request)
  const game = cleanText(b.game, 60, true),
    status = cleanText(b.status, 30) || 'Recruiting'
  const maxMembers = Math.max(2, Math.min(16, Number(b.maxMembers || 4) || 4))
  const meetupType = cleanText(b.meetupType, 30) || 'Discord'
  const rawMeetupValue = cleanPublicText(b.meetupValue, 500, false)
  const meetupValue = isWebUrl(rawMeetupValue)
    ? requireTrustedExternalUrl(rawMeetupValue, 'Gaming meetup link')
    : rawMeetupValue
  const lobbyCode = cleanText(b.lobbyCode, 100)
  const startsAt = cleanText(b.startsAt, 40)
  const note = cleanText(b.note, 300)
  const requirements = cleanText(b.requirements, 300)
  const joinUrl = isWebUrl(meetupValue) ? meetupValue : ''
  await env.DB.prepare(
    'UPDATE gaming_parties SET is_active=0,updated_at=CURRENT_TIMESTAMP WHERE employee_id=? AND is_active=1',
  )
    .bind(session.employee_id)
    .run()
  const result = await env.DB.prepare(
    'INSERT INTO gaming_parties(employee_id,game,status,party_size,join_url,note,is_active,created_at,updated_at) VALUES(?,?,?,?,?,?,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)',
  )
    .bind(session.employee_id, game, status, `1 / ${maxMembers}`, joinUrl, note)
    .run()
  const partyId = Number(result.meta?.last_row_id || 0)
  await env.DB.prepare(
    `INSERT INTO gaming_party_details(party_id,max_members,meetup_type,meetup_value,lobby_code,starts_at,requirements,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(partyId, maxMembers, meetupType, meetupValue, lobbyCode, startsAt, requirements)
    .run()
  if (isWebUrl(meetupValue))
    await recordAutoApprovedLink(env.DB, {
      sourceType: 'party_link',
      sourceId: partyId,
      employeeId: session.employee_id,
      url: meetupValue,
      label: `${game} · ${meetupType}`,
    })
  await env.DB.prepare(
    'INSERT OR IGNORE INTO gaming_party_members(party_id,employee_id,joined_at) VALUES(?,?,CURRENT_TIMESTAMP)',
  )
    .bind(partyId, session.employee_id)
    .run()
  await addActivity(env.DB, session.employee_id, 'party', `started a ${game} gaming shift.`)
  return json({ success: true, partyId }, 201, cors)
}
async function listParties(request, env, cors) {
  const session = await requireSession(request, env)
  const r = await env.DB.prepare(
    `SELECT p.id,p.employee_id,p.game,p.status,p.note,p.created_at,p.updated_at,
    d.max_members,d.meetup_type,d.meetup_value,d.lobby_code,d.starts_at,d.requirements,
    e.display_name,e.primary_nft_image,COALESCE(es.rank,'Cart Collector') rank
    FROM gaming_parties p
    JOIN employees e ON e.id=p.employee_id
    LEFT JOIN employee_stats es ON es.employee_id=e.id
    LEFT JOIN gaming_party_details d ON d.party_id=p.id
    WHERE p.is_active=1 ORDER BY p.updated_at DESC LIMIT 50`,
  ).all()
  const parties = []
  for (const p of r.results || []) {
    const mr = await env.DB.prepare(
      `SELECT e.id,e.display_name,e.primary_nft_image,COALESCE(es.rank,'Cart Collector') rank,m.joined_at
      FROM gaming_party_members m JOIN employees e ON e.id=m.employee_id
      LEFT JOIN employee_stats es ON es.employee_id=e.id WHERE m.party_id=? ORDER BY m.joined_at ASC`,
    )
      .bind(p.id)
      .all()
    const members = (mr.results || []).map((m) => ({
      employeeId: Number(m.id),
      displayName: m.display_name,
      nftImage: normalizeImage(m.primary_nft_image),
      rank: m.rank,
      joinedAt: m.joined_at,
    }))
    const maxMembers = Number(p.max_members || parsePartySize(p.party_size || '1 / 4').max || 4)
    parties.push({
      id: Number(p.id),
      game: p.game,
      status: p.status,
      note: p.note || '',
      displayName: p.display_name,
      nftImage: normalizeImage(p.primary_nft_image),
      rank: p.rank,
      hostEmployeeId: Number(p.employee_id),
      isHost: Number(p.employee_id) === Number(session.employee_id),
      isMember: members.some((m) => m.employeeId === Number(session.employee_id)),
      memberCount: members.length,
      maxMembers,
      full: members.length >= maxMembers,
      members,
      meetupType: p.meetup_type || 'Custom',
      meetupValue: isWebUrl(p.meetup_value) ? trustedExternalUrlOrEmpty(p.meetup_value) : p.meetup_value || '',
      linkStatus: isWebUrl(p.meetup_value) ? 'approved' : 'none',
      lobbyCode: p.lobby_code || '',
      startsAt: p.starts_at || '',
      requirements: p.requirements || '',
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    })
  }
  return json({ success: true, parties }, 200, cors)
}
async function joinParty(request, env, cors) {
  const session = await requireSession(request, env),
    b = await readJson(request),
    partyId = positiveId(b.partyId, 'Valid party required.')
  const party = await env.DB.prepare(
    `SELECT p.id,p.employee_id,p.game,p.is_active,COALESCE(d.max_members,4) max_members FROM gaming_parties p LEFT JOIN gaming_party_details d ON d.party_id=p.id WHERE p.id=?`,
  )
    .bind(partyId)
    .first()
  if (!party || Number(party.is_active) !== 1) throw httpError(404, 'This gaming shift is closed.')
  const count = await env.DB.prepare('SELECT COUNT(*) total FROM gaming_party_members WHERE party_id=?')
    .bind(partyId)
    .first()
  if (Number(count?.total || 0) >= Number(party.max_members || 4))
    throw httpError(409, 'This gaming shift is already full.')
  await env.DB.prepare(
    'INSERT OR IGNORE INTO gaming_party_members(party_id,employee_id,joined_at) VALUES(?,?,CURRENT_TIMESTAMP)',
  )
    .bind(partyId, session.employee_id)
    .run()
  await env.DB.prepare(
    "UPDATE gaming_parties SET party_size=(SELECT COUNT(*) FROM gaming_party_members WHERE party_id=?) || ' / ' || ?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
  )
    .bind(partyId, Number(party.max_members || 4), partyId)
    .run()
  await addActivity(env.DB, session.employee_id, 'party_join', `clocked into a ${party.game} gaming shift.`)
  return json({ success: true }, 200, cors)
}
async function leaveParty(request, env, cors) {
  const session = await requireSession(request, env),
    b = await readJson(request),
    partyId = positiveId(b.partyId, 'Valid party required.')
  const party = await env.DB.prepare(
    `SELECT p.employee_id,p.game,COALESCE(d.max_members,4) max_members FROM gaming_parties p LEFT JOIN gaming_party_details d ON d.party_id=p.id WHERE p.id=?`,
  )
    .bind(partyId)
    .first()
  if (!party) throw httpError(404, 'Party not found.')
  if (Number(party.employee_id) === Number(session.employee_id))
    return closePartyById(env.DB, partyId, session.employee_id, cors)
  await env.DB.prepare('DELETE FROM gaming_party_members WHERE party_id=? AND employee_id=?')
    .bind(partyId, session.employee_id)
    .run()
  await env.DB.prepare(
    "UPDATE gaming_parties SET party_size=(SELECT COUNT(*) FROM gaming_party_members WHERE party_id=?) || ' / ' || ?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
  )
    .bind(partyId, Number(party.max_members || 4), partyId)
    .run()
  return json({ success: true }, 200, cors)
}
async function closeParty(request, env, cors) {
  const session = await requireSession(request, env),
    b = await readJson(request)
  return closePartyById(env.DB, positiveId(b.partyId, 'Valid party required.'), session.employee_id, cors)
}
async function closePartyById(db, partyId, employeeId, cors) {
  const p = await db.prepare('SELECT employee_id FROM gaming_parties WHERE id=?').bind(partyId).first()
  if (!p) throw httpError(404, 'Party not found.')
  if (Number(p.employee_id) !== Number(employeeId)) throw httpError(403, 'Only the party host can close this shift.')
  await db.prepare('UPDATE gaming_parties SET is_active=0,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(partyId).run()
  return json({ success: true }, 200, cors)
}
async function listPartyChat(request, url, env, cors) {
  const session = await requireSession(request, env),
    partyId = positiveId(url.searchParams.get('partyId'), 'Valid party required.')
  await requirePartyMember(env.DB, partyId, session.employee_id)
  const r = await env.DB.prepare(
    `SELECT m.id,m.message,m.created_at,e.display_name,e.primary_nft_image,COALESCE(es.rank,'Cart Collector') rank
    FROM gaming_party_messages m JOIN employees e ON e.id=m.employee_id LEFT JOIN employee_stats es ON es.employee_id=e.id
    WHERE m.party_id=? ORDER BY m.created_at ASC LIMIT 200`,
  )
    .bind(partyId)
    .all()
  return json(
    {
      success: true,
      messages: (r.results || []).map((x) => ({
        id: Number(x.id),
        message: x.message,
        createdAt: x.created_at,
        displayName: x.display_name,
        nftImage: normalizeImage(x.primary_nft_image),
        rank: x.rank,
      })),
    },
    200,
    cors,
  )
}
async function sendPartyChat(request, env, cors) {
  const session = await requireSession(request, env),
    b = await readJson(request),
    partyId = positiveId(b.partyId, 'Valid party required.'),
    message = cleanText(b.message, 400, true)
  await requirePartyMember(env.DB, partyId, session.employee_id)
  await env.DB.prepare(
    'INSERT INTO gaming_party_messages(party_id,employee_id,message,created_at) VALUES(?,?,?,CURRENT_TIMESTAMP)',
  )
    .bind(partyId, session.employee_id, message)
    .run()
  await env.DB.prepare('UPDATE gaming_parties SET updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(partyId).run()
  return json({ success: true }, 201, cors)
}
async function requirePartyMember(db, partyId, employeeId) {
  const row = await db
    .prepare('SELECT 1 ok FROM gaming_party_members WHERE party_id=? AND employee_id=?')
    .bind(partyId, employeeId)
    .first()
  if (!row) throw httpError(403, 'Clock into this gaming shift to use party chat.')
}
function positiveId(value, message) {
  const id = Number(value)
  if (!Number.isInteger(id) || id < 1) throw httpError(400, message)
  return id
}
async function createClip(request, env, cors) {
  const s = await requireSession(request, env)
  await securityRateLimit(request, env, 'clip-submit', 12, 3600)
  const b = await readJson(request),
    game = cleanText(b.game, 60, true),
    url = requireTrustedExternalUrl(b.clipUrl, 'Clip link'),
    caption = cleanText(b.caption, 120, true)
  const result = await env.DB.prepare(
    'INSERT INTO gaming_clips(employee_id,game,clip_url,caption,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)',
  )
    .bind(s.employee_id, game, url, caption)
    .run()
  const id = Number(result.meta?.last_row_id || 0)
  await recordAutoApprovedLink(env.DB, {
    sourceType: 'clip',
    sourceId: id,
    employeeId: s.employee_id,
    url,
    label: `${game} · ${caption}`,
  })
  await addActivity(env.DB, s.employee_id, 'clip', 'submitted a verified-platform gaming clip.')
  return json({ success: true, status: 'approved', platform: trustedPlatformName(url) }, 201, cors)
}
async function listClips(request, env, cors) {
  await requireSession(request, env)
  requireDb(env)
  const r = await env.DB.prepare(
    `SELECT c.*,e.display_name,COALESCE(s.rank,'Cart Collector') rank FROM gaming_clips c JOIN employees e ON e.id=c.employee_id LEFT JOIN employee_stats s ON s.employee_id=e.id ORDER BY c.created_at DESC LIMIT 50`,
  ).all()
  return json(
    {
      success: true,
      clips: (r.results || []).map((x) => ({
        game: x.game,
        clipUrl: trustedExternalUrlOrEmpty(x.clip_url),
        caption: x.caption,
        displayName: x.display_name,
        rank: x.rank,
        createdAt: x.created_at,
      })),
    },
    200,
    cors,
  )
}
async function createMusic(request, env, cors) {
  const s = await requireSession(request, env)
  await securityRateLimit(request, env, 'music-submit', 12, 3600)
  const b = await readJson(request),
    artist = cleanText(b.artist, 80, true),
    title = cleanText(b.title, 100, true),
    genre = cleanText(b.genre, 50),
    url = requireTrustedExternalUrl(b.streamUrl, 'Streaming link'),
    notes = cleanText(b.notes, 300)
  const result = await env.DB.prepare(
    'INSERT INTO music_submissions(employee_id,artist,song_title,genre,stream_url,notes,created_at) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP)',
  )
    .bind(s.employee_id, artist, title, genre, url, notes)
    .run()
  const id = Number(result.meta?.last_row_id || 0)
  await recordAutoApprovedLink(env.DB, {
    sourceType: 'music',
    sourceId: id,
    employeeId: s.employee_id,
    url,
    label: `${artist} — ${title}`,
  })
  await addActivity(env.DB, s.employee_id, 'music', 'submitted a verified-platform track.')
  return json({ success: true, status: 'approved', platform: trustedPlatformName(url) }, 201, cors)
}
async function listMusic(request, env, cors) {
  await requireSession(request, env)
  requireDb(env)
  const r = await env.DB.prepare(
    `SELECT m.*,e.display_name,COALESCE(s.rank,'Cart Collector') rank FROM music_submissions m JOIN employees e ON e.id=m.employee_id LEFT JOIN employee_stats s ON s.employee_id=e.id ORDER BY m.created_at DESC LIMIT 50`,
  ).all()
  return json(
    {
      success: true,
      tracks: (r.results || []).map((x) => ({
        artist: x.artist,
        title: x.song_title,
        genre: x.genre,
        streamUrl: trustedExternalUrlOrEmpty(x.stream_url),
        notes: x.notes,
        displayName: x.display_name,
        rank: x.rank,
        createdAt: x.created_at,
      })),
    },
    200,
    cors,
  )
}
async function getLeaderboards(request, env, cors) {
  await requireSession(request, env)
  requireDb(env)
  async function board(sql) {
    const r = await env.DB.prepare(sql).all()
    return (r.results || []).map((x) => ({
      displayName: x.display_name,
      nftImage: normalizeImage(x.primary_nft_image),
      rank: x.rank || 'Cart Collector',
      value: String(x.value),
    }))
  }
  const clockins = await board(
    `SELECT e.display_name,e.primary_nft_image,COALESCE(s.rank,'Cart Collector') rank,COALESCE(s.total_clock_ins,0) value FROM employees e LEFT JOIN employee_stats s ON s.employee_id=e.id WHERE e.status='ACTIVE' ORDER BY value DESC LIMIT 10`,
  )
  const streaks = await board(
    `SELECT e.display_name,e.primary_nft_image,COALESCE(s.rank,'Cart Collector') rank,COALESCE(s.current_streak,0) value FROM employees e LEFT JOIN employee_stats s ON s.employee_id=e.id WHERE e.status='ACTIVE' ORDER BY value DESC LIMIT 10`,
  )
  const posts = await board(
    `SELECT e.display_name,e.primary_nft_image,COALESCE(s.rank,'Cart Collector') rank,COUNT(p.id) value FROM employees e LEFT JOIN employee_stats s ON s.employee_id=e.id LEFT JOIN discussion_posts p ON p.employee_id=e.id  GROUP BY e.id ORDER BY value DESC LIMIT 10`,
  )
  return json(
    { success: true, leaderboards: { clock_ins: clockins, current_streak: streaks, locker_room_posts: posts } },
    200,
    cors,
  )
}
async function getActivity(request, env, cors) {
  await requireSession(request, env)
  requireDb(env)
  const r = await env.DB.prepare(
    `SELECT a.type,a.text,a.created_at,e.display_name FROM activity_feed a JOIN employees e ON e.id=a.employee_id ORDER BY a.created_at DESC LIMIT 40`,
  ).all()
  return json(
    {
      success: true,
      activity: (r.results || []).map((x) => ({
        type: x.type,
        text: x.text,
        createdAt: x.created_at,
        displayName: x.display_name,
      })),
    },
    200,
    cors,
  )
}
async function sha256(value) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
function parsePartySize(value) {
  const m = String(value || '').match(/(\d+)\s*\/\s*(\d+)/)
  return m ? { size: Number(m[1]), max: Number(m[2]) } : { size: 1, max: 1 }
}
function cleanUrl(value, required = false) {
  const s = String(value || '')
    .trim()
    .slice(0, 500)
  if (required && !s) throw httpError(400, 'A valid link is required.')
  if (!s) return ''
  try {
    const u = new URL(s)
    if (!['http:', 'https:'].includes(u.protocol)) throw 0
    return u.toString()
  } catch {
    if (required) throw httpError(400, 'A valid http(s) link is required.')
    return ''
  }
}

// ===== SECURITY + MODERATION V1 =====
function isWebUrl(value) {
  try {
    const u = new URL(String(value || ''))
    return ['http:', 'https:'].includes(u.protocol)
  } catch {
    return false
  }
}

const TRUSTED_LINK_PLATFORMS = Object.freeze([
  { name: 'Discord', domains: ['discord.gg', 'discord.com'] },
  { name: 'YouTube', domains: ['youtube.com', 'youtu.be'] },
  { name: 'Twitch', domains: ['twitch.tv'] },
  { name: 'X', domains: ['x.com', 'twitter.com'] },
  { name: 'TikTok', domains: ['tiktok.com'] },
  { name: 'Instagram', domains: ['instagram.com'] },
  { name: 'Spotify', domains: ['spotify.com'] },
  { name: 'Apple Music', domains: ['music.apple.com'] },
  { name: 'SoundCloud', domains: ['soundcloud.com'] },
  { name: 'Telegram', domains: ['t.me', 'telegram.me'] },
  { name: 'Steam', domains: ['steamcommunity.com', 'steampowered.com'] },
  { name: 'Xbox', domains: ['xbox.com', 'microsoft.com'] },
  { name: 'PlayStation', domains: ['playstation.com'] },
  { name: 'GitHub', domains: ['github.com'] },
  { name: 'Stupidverse', domains: ['portals.to'] },
  { name: 'Stupid MFs', domains: ['stupidmfs.com'] },
])

function normalizedHostname(hostname) {
  return String(hostname || '')
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '')
}
function hostnameMatches(hostname, domain) {
  const h = normalizedHostname(hostname),
    d = normalizedHostname(domain)
  return h === d || h.endsWith(`.${d}`)
}
function trustedPlatformForUrl(value) {
  let u
  try {
    u = new URL(String(value || '').trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.username || u.password) return null
  if (u.port && u.port !== '443') return null
  const platform = TRUSTED_LINK_PLATFORMS.find((p) => p.domains.some((d) => hostnameMatches(u.hostname, d)))
  if (!platform) return null
  // Reject known redirector-style endpoints that can bounce an approved domain to an unapproved one.
  const path = u.pathname.toLowerCase()
  if (
    (hostnameMatches(u.hostname, 'youtube.com') || hostnameMatches(u.hostname, 'youtu.be')) &&
    ['/redirect', '/attribution_link'].includes(path)
  )
    return null
  const redirectKeys = new Set([
    'url',
    'redirect',
    'redirect_url',
    'redirecturi',
    'redirect_uri',
    'target',
    'dest',
    'destination',
    'continue',
    'next',
    'return',
    'return_to',
    'returnurl',
    'r',
    'u',
  ])
  for (const [key, val] of u.searchParams.entries()) {
    if (!redirectKeys.has(key.toLowerCase())) continue
    if (/^https?:\/\//i.test(val) && !trustedPlatformForUrl(val)) return null
  }
  return { platform: platform.name, url: u.toString(), hostname: normalizedHostname(u.hostname) }
}
function trustedPlatformName(value) {
  return trustedPlatformForUrl(value)?.platform || ''
}
function trustedExternalUrlOrEmpty(value) {
  return trustedPlatformForUrl(value)?.url || ''
}
function requireTrustedExternalUrl(value, label = 'Link') {
  const raw = String(value || '').trim()
  if (!raw) throw httpError(400, `${label} is required.`)
  const result = trustedPlatformForUrl(raw)
  if (!result) {
    const allowed = [...new Set(TRUSTED_LINK_PLATFORMS.map((p) => p.name))].join(', ')
    throw httpError(
      400,
      `${label} rejected. MAXI MART only accepts HTTPS links from verified platforms: ${allowed}. Custom domains, shortened links, redirect links, login-bearing URLs, and unsupported sites are blocked.`,
    )
  }
  return result.url
}
function safePublicUrl(value) {
  return trustedExternalUrlOrEmpty(value)
}
async function recordAutoApprovedLink(db, { sourceType, sourceId, employeeId, url, label }) {
  const safe = trustedExternalUrlOrEmpty(url)
  if (!safe) return
  // submission_reviews is retained as an audit log, but trusted-platform links never wait for manager approval.
  try {
    await db
      .prepare(
        `INSERT INTO submission_reviews(source_type,source_id,employee_id,submitted_url,submitted_label,status,manager_note,reviewed_at,created_at,updated_at)
      VALUES(?,?,?,?,?,'approved','AUTO-APPROVED: verified platform',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
      ON CONFLICT(source_type,source_id) DO UPDATE SET employee_id=excluded.employee_id,submitted_url=excluded.submitted_url,submitted_label=excluded.submitted_label,status='approved',manager_note='AUTO-APPROVED: verified platform',reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP`,
      )
      .bind(sourceType, Number(sourceId), Number(employeeId) || null, safe, cleanText(label, 120))
      .run()
  } catch (error) {
    // Link publishing must not depend on the optional audit-log table.
    console.warn('Link audit log unavailable', error?.message || error)
  }
}
async function reviewStatus(db, sourceType, sourceId) {
  return db
    .prepare('SELECT status,submitted_url,manager_note FROM submission_reviews WHERE source_type=? AND source_id=?')
    .bind(sourceType, Number(sourceId))
    .first()
}
async function securityRateLimit(request, env, bucket, limit, windowSeconds) {
  requireDb(env)
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  const key = await sha256(`${bucket}|${ip}`)
  const now = Math.floor(Date.now() / 1000)
  const win = Math.floor(now / windowSeconds) * windowSeconds
  await env.DB.prepare(
    `INSERT INTO api_rate_limits(bucket,key_hash,window_start,hits,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(bucket,key_hash) DO UPDATE SET hits=CASE WHEN window_start=? THEN hits+1 ELSE 1 END,window_start=?,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(bucket, key, win, 1, win, win)
    .run()
  const row = await env.DB.prepare('SELECT hits,window_start FROM api_rate_limits WHERE bucket=? AND key_hash=?')
    .bind(bucket, key)
    .first()
  if (Number(row?.hits || 0) > limit) throw httpError(429, 'Too many requests. Please wait and try again.')
}
function submissionRow(r) {
  return {
    id: Number(r.id),
    sourceType: r.source_type,
    sourceId: Number(r.source_id),
    employeeId: Number(r.employee_id || 0),
    submittedUrl: r.submitted_url,
    submittedLabel: r.submitted_label || '',
    status: r.status || 'pending',
    managerNote: r.manager_note || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    displayName: r.display_name || '',
  }
}
async function listAdminSubmissions(request, env, cors) {
  await requireManager(request, env)
  const r = await env.DB.prepare(
    `SELECT s.*,e.display_name FROM submission_reviews s LEFT JOIN employees e ON e.id=s.employee_id ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'needs_info' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END,s.created_at DESC LIMIT 500`,
  ).all()
  return json({ success: true, submissions: (r.results || []).map(submissionRow) }, 200, cors)
}
async function updateAdminSubmission(request, env, cors) {
  await requireManager(request, env)
  const b = await readJson(request),
    id = positiveId(b.submissionId, 'Valid submission ID required.'),
    allowed = ['pending', 'approved', 'needs_info', 'rejected']
  const status = allowed.includes(b.status) ? b.status : 'pending',
    managerNote = cleanText(b.managerNote, 600)
  const row = await env.DB.prepare('SELECT id FROM submission_reviews WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Submission not found.')
  await env.DB.prepare('UPDATE submission_reviews SET status=?,manager_note=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .bind(status, managerNote, id)
    .run()
  return json({ success: true }, 200, cors)
}
async function listMySubmissions(request, env, cors) {
  const s = await requireSession(request, env)
  const r = await env.DB.prepare(
    'SELECT * FROM submission_reviews WHERE employee_id=? ORDER BY created_at DESC LIMIT 100',
  )
    .bind(s.employee_id)
    .all()
  return json({ success: true, submissions: (r.results || []).map(submissionRow) }, 200, cors)
}

// ===== ENTERTAINMENT CONTENT DESK V1 =====
const CONTENT_CATEGORIES = new Set(['Clip / Video', 'Meme / Art', 'Music', 'Gaming', 'Community', 'Announcement'])
async function ensureContentDeskTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS entertainment_content (id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER NOT NULL,category TEXT NOT NULL,title TEXT NOT NULL,caption TEXT NOT NULL DEFAULT '',media_url TEXT NOT NULL,thumbnail_url TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'submitted',featured INTEGER NOT NULL DEFAULT 0,reviewer_employee_id INTEGER,publisher_employee_id INTEGER,published_at TEXT,removed_at TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_entertainment_content_status ON entertainment_content(status,published_at)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS entertainment_content_audit (id INTEGER PRIMARY KEY AUTOINCREMENT,content_id INTEGER NOT NULL,actor_employee_id INTEGER,action TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_entertainment_audit_content ON entertainment_content_audit(content_id,created_at)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS entertainment_content_clicks (id INTEGER PRIMARY KEY AUTOINCREMENT,content_id INTEGER NOT NULL,visitor_hash TEXT NOT NULL,clicked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_entertainment_clicks_content_time ON entertainment_content_clicks(content_id,clicked_at)`,
    )
    .run()
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_entertainment_clicks_visitor_time ON entertainment_content_clicks(visitor_hash,clicked_at)`,
    )
    .run()
}
function cleanHttpsContentUrl(value, label, required = true) {
  const raw = String(value || '')
    .trim()
    .slice(0, 700)
  if (!raw && !required) return ''
  if (!raw) throw httpError(400, `${label} is required.`)
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password) throw 0
    return u.toString()
  } catch {
    throw httpError(400, `${label} must be a valid HTTPS URL.`)
  }
}
function cleanContentCategory(value) {
  const c = String(value || '').trim()
  if (!CONTENT_CATEGORIES.has(c)) throw httpError(400, 'Choose a valid content type.')
  return c
}
async function contentAudit(db, contentId, actorId, action, note = '') {
  await db
    .prepare(
      `INSERT INTO entertainment_content_audit(content_id,actor_employee_id,action,note,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)`,
    )
    .bind(
      Number(contentId),
      actorId ? Number(actorId) : null,
      String(action).slice(0, 40),
      String(note || '').slice(0, 240),
    )
    .run()
}
function mapContentRow(x) {
  return {
    id: Number(x.id),
    employeeId: Number(x.employee_id),
    category: x.category,
    title: x.title,
    caption: x.caption || '',
    mediaUrl: x.media_url,
    thumbnailUrl: x.thumbnail_url || '',
    status: x.status || 'submitted',
    featured: Boolean(x.featured),
    authorName: x.author_name || '',
    reviewerName: x.reviewer_name || '',
    publisherName: x.publisher_name || '',
    createdAt: x.created_at,
    updatedAt: x.updated_at,
    publishedAt: x.published_at || '',
    clicks7d: Number(x.clicks_7d || 0),
  }
}
async function createContentSubmission(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureContentDeskTables(env.DB)
  await securityRateLimit(request, env, 'content-submit', 20, 3600)
  const b = await readJson(request),
    category = cleanContentCategory(b.category),
    title = cleanText(b.title, 100, true),
    caption = cleanText(b.caption, 500, true),
    mediaUrl = cleanHttpsContentUrl(b.mediaUrl, 'Media / post link'),
    thumbnailUrl = cleanHttpsContentUrl(b.thumbnailUrl, 'Thumbnail URL', false)
  const r = await env.DB.prepare(
    `INSERT INTO entertainment_content(employee_id,category,title,caption,media_url,thumbnail_url,status,created_at,updated_at) VALUES(?,?,?,?,?,?,'submitted',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(s.employee_id, category, title, caption, mediaUrl, thumbnailUrl)
    .run()
  const id = Number(r.meta?.last_row_id || 0)
  await contentAudit(env.DB, id, s.employee_id, 'submitted')
  await addActivity(env.DB, s.employee_id, 'content_submit', 'submitted content to the Entertainment desk.')
  await sendManagerEmail(env, {
    subject: `MAXI MART · New Content Desk Submission`,
    html: `<p><strong>${escapeHtml(title)}</strong></p><p>${escapeHtml(category)} · ${escapeHtml(caption)}</p><p>Open the Content Desk / Manager Office to review.</p>`,
  })
  return json({ success: true, id, status: 'submitted' }, 201, cors)
}
async function listMyContent(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureContentDeskTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT c.*,a.display_name author_name,rv.display_name reviewer_name,pb.display_name publisher_name FROM entertainment_content c JOIN employees a ON a.id=c.employee_id LEFT JOIN employees rv ON rv.id=c.reviewer_employee_id LEFT JOIN employees pb ON pb.id=c.publisher_employee_id WHERE c.employee_id=? ORDER BY c.created_at DESC LIMIT 100`,
  )
    .bind(s.employee_id)
    .all()
  return json({ success: true, items: (r.results || []).map(mapContentRow) }, 200, cors)
}
async function listContentReviewQueue(request, env, cors) {
  const s = await requireModerator(request, env)
  await ensureContentDeskTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT c.*,a.display_name author_name,rv.display_name reviewer_name,pb.display_name publisher_name FROM entertainment_content c JOIN employees a ON a.id=c.employee_id LEFT JOIN employees rv ON rv.id=c.reviewer_employee_id LEFT JOIN employees pb ON pb.id=c.publisher_employee_id WHERE c.status IN ('submitted','reviewed','needs_changes') ORDER BY CASE c.status WHEN 'submitted' THEN 0 WHEN 'needs_changes' THEN 1 ELSE 2 END,c.created_at ASC LIMIT 200`,
  ).all()
  return json({ success: true, role: s.portal_role, items: (r.results || []).map(mapContentRow) }, 200, cors)
}
async function reviewContentSubmission(request, env, cors) {
  const s = await requireModerator(request, env)
  await ensureContentDeskTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid content item required.'),
    allowed = ['reviewed', 'needs_changes', 'rejected'],
    status = allowed.includes(String(b.status)) ? String(b.status) : 'reviewed'
  const row = await env.DB.prepare('SELECT * FROM entertainment_content WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Content submission not found.')
  if (row.status === 'published' || row.status === 'removed')
    throw httpError(409, 'Published or removed content must be managed from Content Control.')
  const title = b.title != null ? cleanText(b.title, 100, true) : row.title,
    caption = b.caption != null ? cleanText(b.caption, 500, true) : row.caption,
    thumbnail =
      b.thumbnailUrl != null ? cleanHttpsContentUrl(b.thumbnailUrl, 'Thumbnail URL', false) : row.thumbnail_url
  await env.DB.prepare(
    `UPDATE entertainment_content SET title=?,caption=?,thumbnail_url=?,status=?,reviewer_employee_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(title, caption, thumbnail, status, s.employee_id, id)
    .run()
  await contentAudit(env.DB, id, s.employee_id, status)
  if (status === 'reviewed') {
    await awardCareerXpForSource(
      env.DB,
      row.employee_id,
      'content',
      id,
      5,
      'Approved Content Desk submission',
      'CREATOR',
    ).catch((e) => console.warn('Career XP content award failed', e?.message || e))
  }
  return json({ success: true, status }, 200, cors)
}
async function requirePublisher(request, env) {
  const s = await requireSession(request, env)
  const role = await portalRole(env.DB, s)
  if (!['manager', 'admin'].includes(role)) throw httpError(403, 'Admin publishing authorization required.')
  return { ...s, portal_role: role }
}
async function publishContentSubmission(request, env, cors) {
  const s = await requirePublisher(request, env)
  await ensureContentDeskTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid content item required.')
  const row = await env.DB.prepare('SELECT * FROM entertainment_content WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Content submission not found.')
  if (row.status === 'removed') throw httpError(409, 'Removed content must be restored by the Manager first.')
  await env.DB.prepare(
    `UPDATE entertainment_content SET status='published',publisher_employee_id=?,published_at=CURRENT_TIMESTAMP,removed_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(s.employee_id, id)
    .run()
  await contentAudit(env.DB, id, s.employee_id, 'published')
  await addActivity(env.DB, s.employee_id, 'content_publish', 'published content to Entertainment.')
  return json({ success: true, status: 'published' }, 200, cors)
}
async function publicEntertainmentFeed(request, env, cors) {
  requireDb(env)
  await ensureContentDeskTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT c.*,a.display_name author_name,pb.display_name publisher_name FROM entertainment_content c JOIN employees a ON a.id=c.employee_id LEFT JOIN employees pb ON pb.id=c.publisher_employee_id WHERE c.status='published' ORDER BY c.featured DESC,c.published_at DESC LIMIT 60`,
  ).all()
  return json({ success: true, items: (r.results || []).map(mapContentRow) }, 200, cors)
}
async function recordEntertainmentClick(request, env, cors) {
  requireDb(env)
  await ensureContentDeskTables(env.DB)
  await securityRateLimit(request, env, 'entertainment-click', 120, 3600)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid content item required.')
  const item = await env.DB.prepare(`SELECT id FROM entertainment_content WHERE id=? AND status='published'`)
    .bind(id)
    .first()
  if (!item) throw httpError(404, 'Published content item not found.')
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('x-forwarded-for') || 'unknown',
    ua = String(request.headers.get('User-Agent') || '').slice(0, 180),
    visitorHash = await sha256(`${ip}|${ua}|entertainment-click-v1`)
  const result = await env.DB.prepare(
    `INSERT INTO entertainment_content_clicks(content_id,visitor_hash,clicked_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM entertainment_content_clicks WHERE content_id=? AND visitor_hash=? AND clicked_at>=datetime('now','-6 hours'))`,
  )
    .bind(id, visitorHash, id, visitorHash)
    .run()
  return json({ success: true, counted: Number(result.meta?.changes || 0) > 0 }, 200, cors)
}
async function publicEntertainmentTrending(request, env, cors) {
  requireDb(env)
  await ensureContentDeskTables(env.DB)
  const minClicks = Math.max(1, Math.min(1000, Number(env.TRENDING_MIN_CLICKS || 5) || 5))
  const r = await env.DB.prepare(
    `SELECT c.*,a.display_name author_name,pb.display_name publisher_name,COUNT(k.id) clicks_7d FROM entertainment_content c JOIN employees a ON a.id=c.employee_id LEFT JOIN employees pb ON pb.id=c.publisher_employee_id LEFT JOIN entertainment_content_clicks k ON k.content_id=c.id AND k.clicked_at>=datetime('now','-7 days') WHERE c.status='published' AND c.category IN ('Clip / Video','Gaming') GROUP BY c.id HAVING COUNT(k.id)>=? ORDER BY clicks_7d DESC,c.published_at DESC LIMIT 3`,
  )
    .bind(minClicks)
    .all()
  return json({ success: true, windowDays: 7, minClicks, items: (r.results || []).map(mapContentRow) }, 200, cors)
}
async function listAdminContent(request, env, cors) {
  await requireManager(request, env)
  await ensureContentDeskTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT c.*,a.display_name author_name,rv.display_name reviewer_name,pb.display_name publisher_name FROM entertainment_content c JOIN employees a ON a.id=c.employee_id LEFT JOIN employees rv ON rv.id=c.reviewer_employee_id LEFT JOIN employees pb ON pb.id=c.publisher_employee_id ORDER BY c.updated_at DESC LIMIT 300`,
  ).all()
  const items = []
  for (const row of r.results || []) {
    const a = await env.DB.prepare(
      `SELECT au.action,au.note,au.created_at,e.display_name actor_name FROM entertainment_content_audit au LEFT JOIN employees e ON e.id=au.actor_employee_id WHERE au.content_id=? ORDER BY au.created_at DESC LIMIT 20`,
    )
      .bind(row.id)
      .all()
    items.push({
      ...mapContentRow(row),
      audit: (a.results || []).map((x) => ({
        action: x.action,
        note: x.note || '',
        createdAt: x.created_at,
        actorName: x.actor_name || 'SYSTEM',
      })),
    })
  }
  return json({ success: true, items }, 200, cors)
}
async function adminContentAction(request, env, cors) {
  const s = await requireManager(request, env)
  await ensureContentDeskTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid content item required.'),
    action = String(b.action || '')
  const row = await env.DB.prepare('SELECT * FROM entertainment_content WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Content item not found.')
  if (action === 'publish') {
    await env.DB.prepare(
      `UPDATE entertainment_content SET status='published',publisher_employee_id=?,published_at=COALESCE(published_at,CURRENT_TIMESTAMP),removed_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(s.employee_id, id)
      .run()
  } else if (action === 'unpublish') {
    await env.DB.prepare(`UPDATE entertainment_content SET status='reviewed',updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(id)
      .run()
  } else if (action === 'feature') {
    await env.DB.prepare(`UPDATE entertainment_content SET featured=1,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(id)
      .run()
  } else if (action === 'unfeature') {
    await env.DB.prepare(`UPDATE entertainment_content SET featured=0,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(id)
      .run()
  } else if (action === 'remove') {
    await env.DB.prepare(
      `UPDATE entertainment_content SET status='removed',featured=0,removed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(id)
      .run()
  } else if (action === 'restore') {
    await env.DB.prepare(
      `UPDATE entertainment_content SET status='reviewed',removed_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(id)
      .run()
  } else throw httpError(400, 'Unknown content action.')
  await contentAudit(env.DB, id, s.employee_id, action)
  return json({ success: true, action }, 200, cors)
}

// ===== MAXI CALENDAR V1 =====
// Public calendar is read-only. Only Manager/Admin roles can create, edit, publish or remove events.
const MAXI_CALENDAR_TYPES = new Set([
  'Space',
  'Gaming',
  'Maxi University',
  'Community',
  'Content',
  'Tournament',
  'Live Stream',
  'Drop',
  'Other',
])
async function ensureMaxiCalendarTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_calendar_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    event_date TEXT NOT NULL,
    start_time TEXT NOT NULL DEFAULT '',
    end_time TEXT NOT NULL DEFAULT '',
    timezone TEXT NOT NULL DEFAULT 'PT',
    event_type TEXT NOT NULL DEFAULT 'Other',
    description TEXT NOT NULL DEFAULT '',
    location_label TEXT NOT NULL DEFAULT '',
    event_url TEXT NOT NULL DEFAULT '',
    artwork_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    created_by_employee_id INTEGER,
    published_by_employee_id INTEGER,
    published_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_maxi_calendar_date_status ON maxi_calendar_events(event_date,status)`)
    .run()
}
function cleanCalendarDate(value) {
  const d = String(value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw httpError(400, 'Choose a valid event date.')
  return d
}
function cleanCalendarTime(value, required = false) {
  const t = String(value || '').trim()
  if (!t && !required) return ''
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw httpError(400, 'Use a valid event time.')
  return t
}
function cleanCalendarType(value) {
  const t = String(value || 'Other').trim()
  return MAXI_CALENDAR_TYPES.has(t) ? t : 'Other'
}
function calendarEventRow(x) {
  return {
    id: Number(x.id),
    title: x.title,
    eventDate: x.event_date,
    startTime: x.start_time || '',
    endTime: x.end_time || '',
    timezone: x.timezone || 'PT',
    type: x.event_type || 'Other',
    description: x.description || '',
    locationLabel: x.location_label || '',
    eventUrl: x.event_url || '',
    artworkUrl: x.artwork_url || '',
    status: x.status || 'draft',
    publishedAt: x.published_at || '',
    createdAt: x.created_at,
    updatedAt: x.updated_at,
    createdBy: x.created_by_name || '',
    publishedBy: x.published_by_name || '',
  }
}
async function publicMaxiCalendar(request, url, env, cors) {
  requireDb(env)
  await ensureMaxiCalendarTables(env.DB)
  const from = String(url.searchParams.get('from') || '').trim(),
    to = String(url.searchParams.get('to') || '').trim()
  let sql = `SELECT c.*,ce.display_name created_by_name,pe.display_name published_by_name FROM maxi_calendar_events c LEFT JOIN employees ce ON ce.id=c.created_by_employee_id LEFT JOIN employees pe ON pe.id=c.published_by_employee_id WHERE c.status='published'`,
    bind = []
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    sql += ' AND c.event_date>=?'
    bind.push(from)
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    sql += ' AND c.event_date<=?'
    bind.push(to)
  }
  sql += ' ORDER BY c.event_date ASC,c.start_time ASC,c.id ASC LIMIT 300'
  const stmt = env.DB.prepare(sql),
    r = bind.length ? await stmt.bind(...bind).all() : await stmt.all()
  return json(
    { success: true, timezone: 'America/Los_Angeles', events: (r.results || []).map(calendarEventRow) },
    200,
    cors,
  )
}
async function manageMaxiCalendar(request, url, env, cors) {
  const s = await requirePublisher(request, env)
  await ensureMaxiCalendarTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT c.*,ce.display_name created_by_name,pe.display_name published_by_name FROM maxi_calendar_events c LEFT JOIN employees ce ON ce.id=c.created_by_employee_id LEFT JOIN employees pe ON pe.id=c.published_by_employee_id ORDER BY c.event_date ASC,c.start_time ASC,c.id ASC LIMIT 500`,
  ).all()
  return json({ success: true, role: s.portal_role, events: (r.results || []).map(calendarEventRow) }, 200, cors)
}
async function saveMaxiCalendarEvent(request, env, cors) {
  const s = await requirePublisher(request, env)
  await ensureMaxiCalendarTables(env.DB)
  const b = await readJson(request)
  const id = Number(b.id || 0),
    title = cleanText(b.title, 100, true),
    eventDate = cleanCalendarDate(b.eventDate),
    startTime = cleanCalendarTime(b.startTime, false),
    endTime = cleanCalendarTime(b.endTime, false),
    timezone = cleanText(b.timezone || 'PT', 20) || 'PT',
    type = cleanCalendarType(b.type),
    description = cleanText(b.description, 500),
    locationLabel = cleanText(b.locationLabel, 100),
    eventUrl = cleanUrl(b.eventUrl, false),
    artworkUrl = cleanUrl(b.artworkUrl, false),
    status = String(b.status) === 'published' ? 'published' : 'draft'
  if (id) {
    const existing = await env.DB.prepare('SELECT id FROM maxi_calendar_events WHERE id=?').bind(id).first()
    if (!existing) throw httpError(404, 'Calendar event not found.')
    await env.DB.prepare(
      `UPDATE maxi_calendar_events SET title=?,event_date=?,start_time=?,end_time=?,timezone=?,event_type=?,description=?,location_label=?,event_url=?,artwork_url=?,status=?,published_by_employee_id=CASE WHEN ?='published' THEN ? ELSE published_by_employee_id END,published_at=CASE WHEN ?='published' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE NULL END,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(
        title,
        eventDate,
        startTime,
        endTime,
        timezone,
        type,
        description,
        locationLabel,
        eventUrl,
        artworkUrl,
        status,
        status,
        s.employee_id,
        status,
        id,
      )
      .run()
    return json({ success: true, id, status }, 200, cors)
  }
  const r = await env.DB.prepare(
    `INSERT INTO maxi_calendar_events(title,event_date,start_time,end_time,timezone,event_type,description,location_label,event_url,artwork_url,status,created_by_employee_id,published_by_employee_id,published_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,CASE WHEN ?='published' THEN CURRENT_TIMESTAMP ELSE NULL END,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(
      title,
      eventDate,
      startTime,
      endTime,
      timezone,
      type,
      description,
      locationLabel,
      eventUrl,
      artworkUrl,
      status,
      s.employee_id,
      status === 'published' ? s.employee_id : null,
      status,
    )
    .run()
  return json({ success: true, id: Number(r.meta?.last_row_id || 0), status }, 201, cors)
}
async function deleteMaxiCalendarEvent(request, env, cors) {
  const s = await requirePublisher(request, env)
  await ensureMaxiCalendarTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid calendar event required.')
  await env.DB.prepare('DELETE FROM maxi_calendar_events WHERE id=?').bind(id).run()
  return json({ success: true, role: s.portal_role }, 200, cors)
}

// ===== AVATAR CLAIMS V1 =====
const MANAGER_WALLET = '3vEb4ECM4tqfG1CLrdXqgA56KA4UcuWx9mw7puiWWQKG'
function cleanEmail(value) {
  const email = String(value || '')
    .trim()
    .toLowerCase()
    .slice(0, 160)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'A valid delivery email is required.')
  return email
}
function claimRow(row) {
  return {
    id: Number(row.id),
    walletAddress: row.wallet_address,
    nftMint: row.nft_mint,
    nftName: row.nft_name,
    nftImage: normalizeImage(row.nft_image),
    email: row.delivery_email,
    employeeName: row.employee_name,
    notes: row.notes || '',
    status: row.status || 'pending',
    managerNote: row.manager_note || '',
    deliveryUrl: row.delivery_url || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    displayName: row.display_name || '',
  }
}
async function createAvatarClaim(request, env, cors) {
  const s = await requireSession(request, env),
    b = await readJson(request)
  const nftMint = cleanText(b.nftMint, 80, true),
    email = cleanEmail(b.email),
    employeeName = cleanText(b.employeeName, 60, true),
    notes = cleanText(b.notes, 600)
  const owned = await ownedNfts(s.wallet_address, env.HELIUS_API_KEY)
  const nft = owned.find((n) => n.mint === nftMint)
  if (!nft) throw httpError(403, 'The selected NFT is not currently in this wallet.')
  try {
    await env.DB.prepare(
      `INSERT INTO avatar_claims(employee_id,wallet_address,nft_mint,nft_name,nft_image,delivery_email,employee_name,notes,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'pending',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
      .bind(s.employee_id, s.wallet_address, nft.mint, nft.name, nft.image || '', email, employeeName, notes)
      .run()
  } catch (e) {
    if (
      String(e.message || e)
        .toLowerCase()
        .includes('unique')
    )
      throw httpError(409, 'This NFT already has an active avatar claim.')
    throw e
  }
  await addActivity(env.DB, s.employee_id, 'avatar_claim', 'submitted a custom avatar claim.')
  await sendManagerEmail(env, {
    subject: `MAXI MART · New Avatar Claim — ${escapeHtml(employeeName)}`,
    html: `<p><strong>New Avatar Claim</strong></p><p>${escapeHtml(employeeName)} · ${escapeHtml(nft.name)}</p><p>Delivery: ${escapeHtml(email)}</p><p>Open Manager Office to review.</p>`,
  })
  return json({ success: true }, 201, cors)
}
async function listMyAvatarClaims(request, env, cors) {
  const s = await requireSession(request, env)
  const r = await env.DB.prepare(`SELECT * FROM avatar_claims WHERE employee_id=? ORDER BY created_at DESC LIMIT 50`)
    .bind(s.employee_id)
    .all()
  return json({ success: true, claims: (r.results || []).map(claimRow) }, 200, cors)
}
async function requireManager(request, env) {
  const s = await requireSession(request, env)
  if (!(await isPlatformOwner(env.DB, s))) throw httpError(403, 'Manager authorization required.')
  return s
}

// ===== EMPLOYEE WORK BOARD + PORTAL ROLES V1 =====
async function ensurePortalManagementTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS employee_roles (employee_id INTEGER PRIMARY KEY, role TEXT NOT NULL DEFAULT 'employee', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS work_board_items (id INTEGER PRIMARY KEY AUTOINCREMENT, employee_id INTEGER NOT NULL, work_date TEXT NOT NULL, title TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'Work', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_work_board_date ON work_board_items(work_date)`).run()
}
async function ensureJobsTables(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS maxi_offer_topics(id INTEGER PRIMARY KEY AUTOINCREMENT, listing TEXT UNIQUE, title TEXT)').run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, employee_id INTEGER NOT NULL, project_name TEXT NOT NULL, title TEXT NOT NULL, brief TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Other', compensation_type TEXT NOT NULL DEFAULT 'OTHER', compensation_amount TEXT NOT NULL DEFAULT '', compensation_detail TEXT NOT NULL DEFAULT '', application_url TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_job_applications (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, employee_id INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'interested', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(job_id,employee_id))`,
    )
    .run()
  await addColumnIfMissing(db,'maxi_jobs','closes_at','INTEGER')
  await addColumnIfMissing(db,'maxi_jobs','opportunity_kind',"TEXT NOT NULL DEFAULT 'Job'")
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_maxi_jobs_status ON maxi_jobs(status,created_at)`).run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_services (id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT 'Other',price_label TEXT NOT NULL DEFAULT '',turnaround TEXT NOT NULL DEFAULT '',portfolio_url TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_conversations (id INTEGER PRIMARY KEY AUTOINCREMENT,member_one INTEGER NOT NULL,member_two INTEGER NOT NULL,context_type TEXT NOT NULL DEFAULT 'direct',context_id INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(member_one,member_two,context_type,context_id))`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_messages (id INTEGER PRIMARY KEY AUTOINCREMENT,conversation_id INTEGER NOT NULL,sender_employee_id INTEGER NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare("CREATE INDEX IF NOT EXISTS maxi_messages_thread_order ON maxi_messages(conversation_id,id)").run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_job_reviews (id INTEGER PRIMARY KEY AUTOINCREMENT,job_id INTEGER NOT NULL,author_employee_id INTEGER NOT NULL,target_employee_id INTEGER NOT NULL,rating INTEGER NOT NULL,body TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(job_id,author_employee_id))`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_job_payment_intents (id TEXT PRIMARY KEY,job_id INTEGER NOT NULL,employer_employee_id INTEGER NOT NULL,builder_pay_raw TEXT NOT NULL,platform_fee_raw TEXT NOT NULL,total_raw TEXT NOT NULL,token TEXT NOT NULL DEFAULT 'USDC',network TEXT NOT NULL DEFAULT 'solana',protocol TEXT NOT NULL DEFAULT 'x402',status TEXT NOT NULL DEFAULT 'awaiting_x402_configuration',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await ensureJobEscrowTables(db)
}
function jobRow(x) {
  return {
    id: Number(x.id),
    projectName: x.project_name,
    title: x.title,
    deadline: x.closes_at,
    kind: x.opportunity_kind,
    brief: x.brief,
    category: x.category || 'Other',
    compensationType: x.compensation_type || 'OTHER',
    compensationAmount: x.compensation_amount || '',
    compensationDetail: x.compensation_detail || '',
    applicationUrl: x.application_url || '',
    status: x.status || 'open',
    createdAt: x.created_at,
    postedBy: x.display_name || '',
    ownerAvatarUrl: x.avatar_data
      ? `data:${x.avatar_mime};base64,${x.avatar_data}`
      : normalizeImage(x.primary_nft_image),
    applications: Number(x.applications || 0),
    applied: Boolean(x.applied),
    mine: Boolean(x.mine),
    applicationId: Number(x.application_id || 0) || null,
    applicationStatus: x.application_status || '',
    applicationNote: x.application_note || '',
    reviewedByMe: Boolean(x.reviewed_by_me),
    fundingStatus: x.funding_status || 'unfunded',
    fundedIntentId: x.funded_intent_id || '',
    postedByHolder: x.poster_account_type === 'nft_holder',
    postedByOreStaker: Number(x.poster_ore_staker || 0) > 0,
    boostedUntil: x.boosted_until || null,
  }
}
async function listJobs(request, env, cors) {
  const s = (await optionalSession(request, env)) || {employee_id:0}
  await ensureJobsTables(env.DB)
  await ensureBoostTables(env.DB)
  await ensureProfileAvatarTable(env.DB)
  const oreStaker = await oreBadgeColumn(env, 'j.employee_id', 'poster_ore_staker')
  const r = await env.DB.prepare(
    `SELECT j.*,e.display_name,e.primary_nft_image,a.mime_type avatar_mime,a.data_base64 avatar_data,
      (SELECT COUNT(*) FROM maxi_job_applications a WHERE a.job_id=j.id) applications,
      (SELECT COUNT(*) FROM maxi_job_applications a WHERE a.job_id=j.id AND a.employee_id=?) applied,
      (SELECT id FROM maxi_job_applications a WHERE a.job_id=j.id AND a.employee_id=? LIMIT 1) application_id,
      (SELECT status FROM maxi_job_applications a WHERE a.job_id=j.id AND a.employee_id=? LIMIT 1) application_status,
      CASE WHEN j.employee_id=? THEN 1 ELSE 0 END mine,
      COALESCE(e.account_type,'nft_holder') poster_account_type,${oreStaker},
      (SELECT MAX(b.expires_at) FROM holder_post_boosts b WHERE b.target_type='job' AND b.target_id=j.id AND b.expires_at>?) boosted_until
      FROM maxi_jobs j JOIN employees e ON e.id=j.employee_id LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id WHERE j.status='open' AND (j.closes_at IS NULL OR j.closes_at>unixepoch()*1000)
      ORDER BY CASE WHEN boosted_until IS NULL THEN 1 ELSE 0 END, j.created_at DESC LIMIT 100`,
  )
    .bind(s.employee_id, s.employee_id, s.employee_id, s.employee_id, nowIso())
    .all()
  return json({ success: true, items: (r.results || []).map(row => s.employee_id ? jobRow(row) : jobRow({...row,application_url:"",funded_intent_id:"",application_note:""})) }, 200, cors)
}
async function createJob(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await securityRateLimit(request, env, 'job-post', 8, 3600)
  const b = await readJson(request),
    {deadline,kind} = listingFields(b),
    project = cleanText(b.projectName, 80, true),
    title = cleanText(b.title, 100, true),
    brief = cleanText(b.brief, 600, true),
    category = ['Creative', 'Community', 'Tech', 'Other'].includes(String(b.category)) ? String(b.category) : 'Other',
    {type:compType,amount} = jobTerms(b),
    detail = cleanText(b.compensationDetail, 240),
    url = cleanText(b.applicationUrl, 500)
  const r = await env.DB.prepare(
    `INSERT INTO maxi_jobs(employee_id,project_name,title,brief,category,compensation_type,compensation_amount,compensation_detail,application_url,closes_at,opportunity_kind,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,'open',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(s.employee_id, project, title, brief, category, compType, amount, detail, url, deadline, kind)
    .run()
  await addActivity(env.DB, s.employee_id, 'job_post', `posted ${title} to Maxi Friends Work.`)
  return json({ success: true, id: Number(r.meta?.last_row_id || 0) }, 201, cors)
}
function jobUsdcRaw(value) {
  const text = String(value || '').trim()
  if (!/^\d+(?:\.\d{1,6})?$/.test(text)) return 0n
  const [whole, decimal = ''] = text.split('.')
  return BigInt(whole) * 1000000n + BigInt((decimal + '000000').slice(0, 6))
}
function jobUsdcDisplay(raw) {
  const value = Number(raw) / 1000000
  return value.toFixed(6).replace(/\.?0+$/, '')
}
async function applyForJob(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await securityRateLimit(request, env, 'job-apply', 20, 3600)
  const b = await readJson(request),
    id = positiveId(b.jobId, 'Valid job required.'),
    note = cleanText(b.note, 400)
  const job = await env.DB.prepare(`SELECT id,title,status,employee_id,compensation_type,compensation_amount FROM maxi_jobs WHERE id=? AND (closes_at IS NULL OR closes_at>?)`).bind(id,Date.now()).first()
  await env.DB.prepare(socialTable).run()
  if (!job || job.status !== 'open' || await blocked(env.DB,job.employee_id,s.employee_id)) throw httpError(404, 'This job is no longer open.')
  jobTerms({compensationType:job.compensation_type,compensationAmount:job.compensation_amount})
  if (Number(job.employee_id) === Number(s.employee_id)) throw httpError(409, 'You cannot apply to your own job post.')
  const applied=await env.DB.prepare(
    `INSERT INTO maxi_job_applications(job_id,employee_id,note,status,created_at,updated_at)
      SELECT j.id,?,?,'interested',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP FROM maxi_jobs j
      WHERE j.id=? AND j.status='open' AND (j.closes_at IS NULL OR j.closes_at>?)
        AND j.compensation_type=? AND j.compensation_amount=? AND ${noJobDeposit('j')}
        AND ${visible('j.employee_id','?')}
      ON CONFLICT(job_id,employee_id) DO NOTHING`,
  ).bind(s.employee_id,note,id,Date.now(),job.compensation_type,job.compensation_amount,s.employee_id,s.employee_id).run()
  if(!applied.meta.changes)throw httpError(409,'Interest was already recorded or this listing changed. Refresh the job.')
  await addActivity(env.DB, s.employee_id, 'job_interest', `marked interest in ${job.title}.`)
  return json({ success: true, status: 'interested' }, 201, cors)
}

function ownerPair(a, b) {
  return Number(a) < Number(b) ? [Number(a), Number(b)] : [Number(b), Number(a)]
}
async function ensureConversation(db, a, b, contextType = 'direct', contextId = 0) {
  const [one, two] = ownerPair(a, b)
  await db
    .prepare(
      `INSERT OR IGNORE INTO maxi_conversations(member_one,member_two,context_type,context_id,created_at,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
    .bind(one, two, contextType, contextId || null)
    .run()
  return db
    .prepare(
      `SELECT id FROM maxi_conversations WHERE member_one=? AND member_two=? AND context_type=? AND COALESCE(context_id,0)=?`,
    )
    .bind(one, two, contextType, contextId || 0)
    .first()
}
async function listMyJobs(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await ensureBoostTables(env.DB)
  await env.DB.prepare(socialTable).run()
  const oreStaker = await oreBadgeColumn(env, 'j.employee_id', 'poster_ore_staker')
  const posted = await env.DB.prepare(
    `SELECT j.*,e.display_name,(SELECT COUNT(*) FROM maxi_job_applications a WHERE a.job_id=j.id) applications,0 applied,1 mine,
      EXISTS(SELECT 1 FROM maxi_job_reviews r WHERE r.job_id=j.id AND r.author_employee_id=?) reviewed_by_me,
      COALESCE(e.account_type,'nft_holder') poster_account_type,${oreStaker},
      (SELECT MAX(b.expires_at) FROM holder_post_boosts b WHERE b.target_type='job' AND b.target_id=j.id AND b.expires_at>?) boosted_until
      FROM maxi_jobs j JOIN employees e ON e.id=j.employee_id WHERE j.employee_id=? ORDER BY j.updated_at DESC`,
  )
    .bind(s.employee_id, nowIso(), s.employee_id)
    .all()
  const applied = await env.DB.prepare(
    `SELECT j.*,e.display_name,${visible('j.employee_id','a.employee_id')} unblocked,0 applications,1 applied,0 mine,a.id application_id,a.status application_status,a.note application_note,
      EXISTS(SELECT 1 FROM maxi_job_reviews r WHERE r.job_id=j.id AND r.author_employee_id=?) reviewed_by_me,${oreStaker} FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id JOIN employees e ON e.id=j.employee_id WHERE a.employee_id=? ORDER BY a.updated_at DESC`,
  )
    .bind(s.employee_id, s.employee_id)
    .all()
  return json(
    { success: true, posted: (posted.results || []).map(jobRow), applied: (applied.results || []).map(x=>jobRow(x.unblocked?x:{...x,display_name:'',application_url:'',funded_intent_id:'',poster_ore_staker:0})) },
    200,
    cors,
  )
}
async function updateJob(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const id = positiveId(b.jobId, 'Valid job required.')
  await installJobBucks(env.DB)
  const status = ['open', 'closed', 'archived'].includes(b.status) ? b.status : null
  // The application and reservation predicates also run in the write statement.
  // An edit that races a hire must not change the agreed terms or reopen a paid job.
  const editable=`id=? AND employee_id=? AND status IN ('open','closed','archived')
    AND NOT EXISTS(SELECT 1 FROM mf_job_bucks WHERE job=maxi_jobs.id)
    AND NOT EXISTS(SELECT 1 FROM maxi_job_applications a WHERE a.job_id=maxi_jobs.id
      AND a.status NOT IN ('interested','pending','declined'))`
  const current=`compensation_type IN ('MAXI BUCKS','FREE','OTHER') AND ${noJobDeposit('maxi_jobs')}`
  let result
  if (status) {
    result=await env.DB.prepare(`UPDATE maxi_jobs SET status=?,closes_at=CASE WHEN ?='open' AND closes_at<=? THEN NULL ELSE closes_at END,updated_at=CURRENT_TIMESTAMP
      WHERE ${editable} AND ((?<>'open' AND funding_status='unfunded') OR (${current}))`)
      .bind(status,status,Date.now(),id,s.employee_id,status).run()
  } else {
    const {type,amount}=jobTerms(b)
    const projectName = cleanText(b.projectName, 100, true),
      title = cleanText(b.title, 100, true),
      brief = cleanText(b.brief, 600, true),
      category = ['Creative', 'Community', 'Tech', 'Other'].includes(String(b.category)) ? String(b.category) : 'Other',
      detail = cleanText(b.compensationDetail, 240)
    result=await env.DB.prepare(
      `UPDATE maxi_jobs SET project_name=?,title=?,brief=?,category=?,compensation_type=?,compensation_amount=?,compensation_detail=?,updated_at=CURRENT_TIMESTAMP
        WHERE ${editable} AND ${current} AND NOT EXISTS(SELECT 1 FROM maxi_job_applications a WHERE a.job_id=maxi_jobs.id)`,
    ).bind(projectName,title,brief,category,type,amount,detail,id,s.employee_id).run()
  }
  if(!result.meta.changes)throw httpError(409,'This listing cannot be changed. Existing applications and payments keep their original terms.')
  return json({ success: true }, 200, cors)
}
async function withdrawJobApplication(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const id = positiveId(b.applicationId, 'Valid application required.')
  const r = await env.DB.prepare(
    `DELETE FROM maxi_job_applications WHERE id=? AND employee_id=? AND status IN ('interested','pending')`,
  )
    .bind(id, s.employee_id)
    .run()
  if (!Number(r.meta?.changes || 0)) throw httpError(409, 'This application can no longer be withdrawn.')
  return json({ success: true }, 200, cors)
}
async function listJobApplications(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await env.DB.prepare(socialTable).run()
  const oreStaker = await oreBadgeColumn(env, 'a.employee_id', 'applicant_ore_staker')
  const r = await env.DB.prepare(
    `SELECT a.*,CASE WHEN e.is_public=1 AND e.status='ACTIVE' AND ${visible('j.employee_id','a.employee_id')} THEN a.employee_id END applicant_id,j.title,j.project_name,e.display_name,e.x_username,${oreStaker} FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id JOIN employees e ON e.id=a.employee_id WHERE j.employee_id=? ORDER BY a.updated_at DESC`,
  )
    .bind(s.employee_id)
    .all()
  return json(
    {
      success: true,
      items: (r.results || []).map((x) => ({
        id: Number(x.id),
        jobId: Number(x.job_id),
        jobTitle: x.title,
        projectName: x.project_name,
        applicantEmployeeId: x.applicant_id ? Number(x.applicant_id) : null,
        applicantName: x.applicant_id ? x.display_name : 'Member unavailable',
        applicantX: x.applicant_id ? x.x_username || '' : '',
        applicantOreStaker: !!x.applicant_id && Number(x.applicant_ore_staker || 0) > 0,
        note: x.applicant_id ? x.note || '' : '',
        status: x.status,
        createdAt: x.created_at,
      })),
    },
    200,
    cors,
  )
}
async function reviewJobApplication(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const id = positiveId(b.applicationId, 'Valid application required.'),
    status = ['accepted', 'declined'].includes(b.status) ? b.status : ''
  if (!status) throw httpError(400, 'Choose accepted or declined.')
  const a = await env.DB.prepare(
    `SELECT a.*,j.employee_id poster_id,j.title job_title,j.compensation_type FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id WHERE a.id=?`,
  )
    .bind(id)
    .first()
  if (!a || Number(a.poster_id) !== Number(s.employee_id)) throw httpError(404, 'Application not found.')
  if (status==='accepted' && a.compensation_type==='MAXI BUCKS') {
    await reserveJob(env.DB,s.employee_id,id,b,pacificDate())
  } else {
    // A stale review must not undo an accepted, withdrawn or completed application.
    await env.DB.prepare(socialTable).run()
    const decision=await env.DB.prepare(`UPDATE maxi_job_applications SET status=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND status IN ('pending','interested')
      AND EXISTS (SELECT 1 FROM maxi_jobs j WHERE j.id=maxi_job_applications.job_id AND j.employee_id=?
        AND j.status='open' AND ${visible('j.employee_id','maxi_job_applications.employee_id')}
        AND (?='declined' OR (j.compensation_type IN ('FREE','OTHER') AND j.compensation_amount=''
          AND (j.closes_at IS NULL OR j.closes_at>?) AND ${noJobDeposit('j')})))
      AND NOT EXISTS (SELECT 1 FROM maxi_job_applications other WHERE other.job_id=maxi_job_applications.job_id
        AND other.status IN ('accepted','submitted','revision_requested','completed','verified_paid','paid'))`)
      .bind(status, id, s.employee_id,status,Date.now()).run()
    if(!decision.meta.changes)throw httpError(409,'This application is no longer available. Refresh your work desk.')
    if(status==='accepted')await env.DB.batch([
      env.DB.prepare(`UPDATE maxi_job_applications SET status='declined',updated_at=CURRENT_TIMESTAMP WHERE job_id=? AND id<>? AND status IN ('interested','pending')`).bind(a.job_id,id),
      env.DB.prepare(`UPDATE maxi_jobs SET status='in_progress',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='open'`).bind(a.job_id)
    ])
  }
  if (status === 'accepted') {
    await Promise.allSettled([
      ensureConversation(env.DB,s.employee_id,a.employee_id,'job',a.job_id),
      notifyEmployees(env,[Number(a.employee_id)],'job','You were selected for a job. Open Inbox to connect.',String(a.job_title||'Open My Work Desk for the job details.'),'job',Number(a.job_id))
    ])
  }
  return json({ success: true, status }, 200, cors)
}
async function completeJob(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const id = positiveId(b.applicationId, 'Valid application required.')
  const a = await env.DB.prepare(
    `SELECT a.*,j.employee_id poster_id,j.id job_id,j.title job_title,j.compensation_type FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id WHERE a.id=?`,
  )
    .bind(id)
    .first()
  if (!a || ![a.employee_id, a.poster_id].map(Number).includes(Number(s.employee_id)))
    throw httpError(404, 'Work thread not found.')
  if(a.compensation_type==='MAXI BUCKS'){
    const worker=Number(a.employee_id)===Number(s.employee_id)
    const status=await finishJob(env.DB,s.employee_id,id,b,pacificDate(),worker)
    const title=worker?'Work submitted for review':'MAXI Bucks received'
    await notifyEmployees(env,[Number(worker?a.poster_id:a.employee_id)],'job',title,String(a.job_title),'job',Number(a.job_id)).catch(()=>{})
    return json({success:true,status},200,cors)
  }
  if (Number(a.employee_id) === Number(s.employee_id)) {
    if (!['accepted', 'submitted', 'revision_requested'].includes(a.status)) throw httpError(409, 'This work item cannot be submitted.')
    await env.DB.prepare(`UPDATE maxi_job_applications SET status='submitted',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('accepted','revision_requested','submitted')`)
      .bind(id)
      .run()
    await notifyEmployees(env,[Number(a.poster_id)],'job','Work submitted for review',`${a.job_title||'A worker delivered the job'}. Review the delivery and discuss next steps in Inbox.`,'job',Number(a.job_id))
    return json({ success: true, status: 'submitted' }, 200, cors)
  }
  if (a.status !== 'submitted') throw httpError(409, 'The builder must submit the work before it can be approved.')
  const completed=await env.DB.prepare(`UPDATE maxi_job_applications SET status='completed',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='submitted'`).bind(id).run()
  if(!completed.meta.changes)throw httpError(409,'This work has already been reviewed.')
  await env.DB.prepare(`UPDATE maxi_jobs SET status='completed',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='in_progress'`)
    .bind(a.job_id)
    .run()
  await notifyEmployees(env,[Number(a.employee_id)],'job','Your shift was marked complete',`${a.job_title||'The job'} was marked complete. Confirm any remaining details in Inbox.`,'job',Number(a.job_id))
  return json({ success: true, status: 'completed' }, 200, cors)
}
async function reviewCompletedJob(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const jobId = positiveId(b.jobId, 'Valid job required.'),
    rating = Math.max(1, Math.min(5, Number(b.rating) || 0)),
    body = cleanText(b.body, 400)
  const a = await env.DB.prepare(
    `SELECT a.employee_id,j.employee_id poster_id,j.status job_status,j.compensation_type FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id WHERE a.job_id=? AND a.status IN ('completed','paid','verified_paid') AND (a.employee_id=? OR j.employee_id=?)`,
  )
    .bind(jobId, s.employee_id, s.employee_id)
    .first()
  if (!a) throw httpError(409, 'Reviews unlock after completed work.')
  const target = Number(a.employee_id) === Number(s.employee_id) ? a.poster_id : a.employee_id
  await env.DB.prepare(socialTable).run()
  if(await blocked(env.DB,s.employee_id,target))throw httpError(409,'Reviews are unavailable for this job.')
  const existing = await env.DB.prepare(`SELECT id FROM maxi_job_reviews WHERE job_id=? AND author_employee_id=?`).bind(jobId,s.employee_id).first()
  if (existing) throw httpError(409, 'You already reviewed this completed job.')
  await env.DB.prepare(`INSERT INTO maxi_job_reviews(job_id,author_employee_id,target_employee_id,rating,body,created_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)`).bind(jobId, s.employee_id, target, rating, body).run()
  if (rating === 5 && a.compensation_type!=='MAXI BUCKS' && ['paid', 'verified_paid'].includes(String(a.job_status)))
    await awardFiveStarCareerXp(env.DB, jobId, s.employee_id, target)
  return json({ success: true }, 201, cors)
}
async function listServices(request, env, cors) {
  const s = (await optionalSession(request, env)) || {employee_id:0}
  await ensureJobsTables(env.DB)
  await ensureBoostTables(env.DB)
  const oreStaker = await oreBadgeColumn(env, 'sv.employee_id', 'owner_ore_staker')
  const r = await env.DB.prepare(
    `SELECT sv.*,e.display_name,e.x_username,
      (SELECT COUNT(*) FROM maxi_job_reviews r WHERE r.target_employee_id=sv.employee_id) review_count,
      (SELECT ROUND(AVG(rating),1) FROM maxi_job_reviews r WHERE r.target_employee_id=sv.employee_id) rating,
      CASE WHEN sv.employee_id=? THEN 1 ELSE 0 END mine,
      COALESCE(e.account_type,'nft_holder') owner_account_type,${oreStaker},
      (SELECT MAX(b.expires_at) FROM holder_post_boosts b WHERE b.target_type='service' AND b.target_id=sv.id AND b.expires_at>?) boosted_until
      FROM maxi_services sv JOIN employees e ON e.id=sv.employee_id WHERE sv.status='active'
      ORDER BY CASE WHEN boosted_until IS NULL THEN 1 ELSE 0 END, sv.updated_at DESC`,
  )
    .bind(s.employee_id, nowIso())
    .all()
  return json(
    {
      success: true,
      items: (r.results || []).map((x) => ({
        id: Number(x.id),
        title: x.title,
        description: x.description,
        category: x.category || 'Other',
        priceLabel: x.price_label || '',
        turnaround: x.turnaround || '',
        portfolioUrl: x.portfolio_url || '',
        ownerName: x.display_name || '',
        ownerX: x.x_username || '',
        mine: Boolean(x.mine),
        rating: Number(x.rating || 0),
        reviewCount: Number(x.review_count || 0),
        ownerIsHolder: x.owner_account_type === 'nft_holder',
        ownerIsOreStaker: Number(x.owner_ore_staker || 0) > 0,
        boostedUntil: x.boosted_until || null,
      })),
    },
    200,
    cors,
  )
}
async function createService(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const title = cleanText(b.title, 80, true),
    description = cleanText(b.description, 500, true),
    category = ['Creative', 'Community', 'Tech', 'Other'].includes(b.category) ? b.category : 'Other',
    price = cleanText(b.priceLabel, 50),
    turnaround = cleanText(b.turnaround, 60),
    portfolio = cleanText(b.portfolioUrl, 300)
  const r = await env.DB.prepare(
    `INSERT INTO maxi_services(employee_id,title,description,category,price_label,turnaround,portfolio_url,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(s.employee_id, title, description, category, price, turnaround, portfolio)
    .run()
  return json({ success: true, id: Number(r.meta?.last_row_id || 0) }, 201, cors)
}
async function updateService(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const id = positiveId(b.serviceId, 'Valid service required.'),
    status = ['active', 'archived'].includes(b.status) ? b.status : null
  const own = await env.DB.prepare(`SELECT id FROM maxi_services WHERE id=? AND employee_id=?`)
    .bind(id, s.employee_id)
    .first()
  if (!own) throw httpError(404, 'You can only manage your own services.')
  if (status)
    await env.DB.prepare(`UPDATE maxi_services SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(status, id)
      .run()
  else
    await env.DB.prepare(
      `UPDATE maxi_services SET title=?,description=?,category=?,price_label=?,turnaround=?,portfolio_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(
        cleanText(b.title, 80, true),
        cleanText(b.description, 500, true),
        ['Creative', 'Community', 'Tech', 'Other'].includes(b.category) ? b.category : 'Other',
        cleanText(b.priceLabel, 50),
        cleanText(b.turnaround, 60),
        cleanText(b.portfolioUrl, 300),
        id,
      )
      .run()
  return json({ success: true }, 200, cors)
}
async function inquireService(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const id = positiveId(b.serviceId, 'Valid service required.')
  const sv = await env.DB.prepare(`SELECT employee_id FROM maxi_services WHERE id=? AND status='active'`)
    .bind(id)
    .first()
  if (!sv || Number(sv.employee_id) === Number(s.employee_id)) throw httpError(404, 'Service unavailable.')
  const c = await ensureConversation(env.DB, s.employee_id, sv.employee_id, 'service', id)
  return json({ success: true, conversationId: Number(c.id) }, 200, cors)
}
async function listMessages(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await ensureDiscoveryTables(env.DB)
  await ensureChatGifts(env.DB)
  const r = await env.DB.prepare(
    `SELECT c.id,c.context_type,c.context_id,c.updated_at,
      CASE WHEN c.member_one=? THEN c.member_two ELSE c.member_one END other_id,
      e.display_name other_name,e.app_username other_username,e.primary_nft_image,
      a.mime_type avatar_mime,a.data_base64 avatar_data,
      (SELECT CASE WHEN t.amount IS NULL THEN m.body
              ELSE t.amount || CASE WHEN t.amount=1 THEN ' MAXI Buck' ELSE ' MAXI Bucks' END ||
                   CASE WHEN m.body='' THEN '' ELSE ' · ' || m.body END END
       FROM maxi_messages m LEFT JOIN mf_buck_messages g ON g.message_id=m.id
       LEFT JOIN mf_buck_transfers t ON t.receipt=g.receipt AND t.sender=m.sender_employee_id
       WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) last_body,
      CASE c.context_type
        WHEN 'offer' THEN (SELECT title FROM maxi_offer_topics WHERE id=c.context_id)
        WHEN 'job' THEN (SELECT title FROM maxi_jobs WHERE id=c.context_id)
        WHEN 'service' THEN (SELECT title FROM maxi_services WHERE id=c.context_id)
        WHEN 'team' THEN (SELECT name FROM maxi_teams WHERE id=c.context_id)
        WHEN 'district' THEN 'THE DISTRICT · PROJECT'
        WHEN 'world' THEN 'MAXI WORLD · LINK UP'
        WHEN 'match' THEN 'QUICK FIND MATCH'
        ELSE 'DIRECT CONVERSATION' END context_title,
      CASE c.context_type
        WHEN 'offer' THEN 'Agree on scope and timing. Use a MAXI Bucks job for paid work. Maxi Friends does not handle funds.'
        WHEN 'job' THEN (SELECT brief FROM maxi_jobs WHERE id=c.context_id)
        WHEN 'service' THEN (SELECT description FROM maxi_services WHERE id=c.context_id)
        WHEN 'team' THEN (SELECT bio FROM maxi_teams WHERE id=c.context_id)
        WHEN 'district' THEN 'Your pitch was accepted. Discuss details directly.'
        WHEN 'world' THEN 'You connected after a game on the Plaza rooftop.'
        WHEN 'match' THEN 'You both showed interest. Start building.'
        ELSE '' END context_description
      FROM maxi_conversations c
      JOIN employees e ON e.id=CASE WHEN c.member_one=? THEN c.member_two ELSE c.member_one END
      LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id
      WHERE c.member_one=? OR c.member_two=? ORDER BY c.updated_at DESC`,
  )
    .bind(s.employee_id, s.employee_id, s.employee_id, s.employee_id)
    .all()
  return json(
    {
      success: true,
      items: (r.results || []).map((x) => ({
        id: Number(x.id),
        otherName: x.other_name,
        otherUsername: x.other_username || '',
        contextType: x.context_type,
        lastBody: x.last_body || '',
        updatedAt: x.updated_at,
        otherAvatarUrl: x.avatar_data ? `data:${x.avatar_mime};base64,${x.avatar_data}` : normalizeImage(x.primary_nft_image),
        contextTitle: x.context_title || `${String(x.context_type || 'direct').toUpperCase()} THREAD`,
        contextDescription: x.context_description || '',
      })),
    },
    200,
    cors,
  )
}

async function getProfileNetwork(request, env, cors) {
  const s = await requireSession(request, env)
  await ensurePeopleFollowTable(env.DB); await ensureJobsTables(env.DB); await ensureProfileAvatarTable(env.DB)
  const followers = await env.DB.prepare(`SELECT COUNT(*) n FROM maxi_people_follows WHERE target_employee_id=?`).bind(s.employee_id).first()
  const following = await env.DB.prepare(`SELECT COUNT(*) n FROM maxi_people_follows WHERE follower_employee_id=?`).bind(s.employee_id).first()
  const coworkers = await env.DB.prepare(`SELECT DISTINCT e.id,e.display_name,e.app_username,e.primary_nft_image,a.mime_type avatar_mime,a.data_base64 avatar_data
    FROM maxi_job_applications ja JOIN maxi_jobs j ON j.id=ja.job_id
    JOIN employees e ON e.id=CASE WHEN j.employee_id=? THEN ja.employee_id ELSE j.employee_id END
    LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id
    WHERE (j.employee_id=? OR ja.employee_id=?) AND ja.status IN ('accepted','submitted','revision_requested','disputed')
    ORDER BY ja.updated_at DESC LIMIT 12`).bind(s.employee_id,s.employee_id,s.employee_id).all()
  return json({success:true,followerCount:Number(followers?.n||0),followingCount:Number(following?.n||0),coworkers:(coworkers.results||[]).map(x=>({employeeId:Number(x.id),displayName:x.display_name,username:x.app_username||'',avatarUrl:x.avatar_data?`data:${x.avatar_mime};base64,${x.avatar_data}`:normalizeImage(x.primary_nft_image)}))},200,cors)
}
// Apply the block in the write itself, including system-generated team replies.
async function appendConversationMessage(db, conversationId, sender, body) {
  const inserted = await db.prepare(
    `INSERT INTO maxi_messages(conversation_id,sender_employee_id,body,created_at)
      SELECT c.id,?,?,CURRENT_TIMESTAMP FROM maxi_conversations c
      WHERE c.id=? AND (c.member_one=? OR c.member_two=?) AND ${visible('c.member_one','c.member_two')}`,
  ).bind(sender, body, conversationId, sender, sender).run()
  if (!inserted.meta.changes) return false
  await db.prepare('UPDATE maxi_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(conversationId).run()
  return true
}
async function sendDirectMessage(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await securityRateLimit(request, env, 'direct-message', 90, 3600)
  const b = await readJson(request)
  const conversationId = positiveId(b.conversationId, 'Valid conversation required.'),
    body = cleanText(b.body, 600, true)
  const c = await env.DB.prepare(`SELECT id,member_one,member_two FROM maxi_conversations WHERE id=? AND (member_one=? OR member_two=?)`)
    .bind(conversationId, s.employee_id, s.employee_id)
    .first()
  if (!c) throw httpError(404, 'Conversation not found.')
  await env.DB.prepare(socialTable).run()
  if (!await appendConversationMessage(env.DB, conversationId, s.employee_id, body))
    throw httpError(403, 'Messaging is unavailable for this conversation.')
  const recipientId = Number(c.member_one) === Number(s.employee_id) ? Number(c.member_two) : Number(c.member_one)
  const sender = await env.DB.prepare(`SELECT display_name FROM employees WHERE id=?`).bind(s.employee_id).first()
  await notifyEmployees(env, [recipientId], 'message', `${sender?.display_name || 'A Maxi Friends member'} sent a message`, body.slice(0, 180), 'message', conversationId)
  return json({ success: true }, 201, cors)
}
async function getMessageThread(request, url, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const id = positiveId(url.searchParams.get('conversationId'), 'Valid conversation required.')
  const cursor = url.searchParams.get('before')
  if (cursor !== null && (!/^[1-9][0-9]*$/.test(cursor) || !Number.isSafeInteger(Number(cursor))))
    throw httpError(400, 'Invalid message cursor.')
  const c = await env.DB.prepare(`SELECT member_one,member_two FROM maxi_conversations WHERE id=? AND (member_one=? OR member_two=?)`)
    .bind(id, s.employee_id, s.employee_id)
    .first()
  if (!c) throw httpError(404, 'Conversation not found.')
  await ensureChatGifts(env.DB)
  const canSend = !await blocked(env.DB,c.member_one,c.member_two)
  const otherId = Number(c.member_one) === Number(s.employee_id) ? Number(c.member_two) : Number(c.member_one)
  const size = 250
  const r = await env.DB.prepare(
    `SELECT m.id,m.body,m.created_at,m.sender_employee_id,e.display_name,t.amount AS gift_amount
     FROM maxi_messages m JOIN employees e ON e.id=m.sender_employee_id
     LEFT JOIN mf_buck_messages g ON g.message_id=m.id
     LEFT JOIN mf_buck_transfers t ON t.receipt=g.receipt AND t.sender=m.sender_employee_id
     WHERE m.conversation_id=? ${cursor === null ? '' : 'AND m.id < ?'}
     ORDER BY m.id DESC LIMIT ?`,
  )
    .bind(id, ...(cursor === null ? [] : [Number(cursor)]), size+1)
    .all()
  const rows = r.results || []
  const items = rows.slice(0,size).reverse()
  return json(
    {
      success: true,
      canSend,
      otherId,
      chatGifts: true,
      nextBefore: rows.length > size ? Number(items[0].id) : null,
      items: items.map((x) => ({
        id: Number(x.id),
        body: x.body,
        ...(x.gift_amount == null ? {} : { giftAmount: Number(x.gift_amount) }),
        createdAt: x.created_at,
        sentByMe: Number(x.sender_employee_id) === Number(s.employee_id),
        senderName: x.display_name,
      })),
    },
    200,
    cors,
  )
}
async function updateMarketplaceProfile(request, env, cors) {
  const s = await requireSession(request, env)
  const b = await readJson(request)
  const name = cleanText(b.displayName, 30, true),
    bio = cleanText(b.bio, 500),
    x = cleanUsername(b.xUsername, 50),
    telegram = cleanUsername(b.telegramUsername, 50),
    department = cleanText(b.department, 30)
  await env.DB.prepare(
    `UPDATE employees SET display_name=?,bio=?,x_username=?,telegram_username=?,department=CASE WHEN ?='' THEN department ELSE ? END,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(name, bio, x, telegram, department, department, s.employee_id)
    .run()
  return json({ success: true, profile: await fetchProfile(env.DB, s.wallet_address) }, 200, cors)
}

// ===== WORKFORCE DISCOVERY V1 =====
let discoverySchemaReady = false
async function ensureDiscoveryTables(db) {
  if (discoverySchemaReady) return
  await addColumnIfMissing(db, 'employees', 'app_username', "TEXT NOT NULL DEFAULT ''")
  await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_app_username_unique ON employees(lower(app_username)) WHERE app_username<>''`).run()
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_discovery_profiles(employee_id INTEGER PRIMARY KEY,headline TEXT NOT NULL DEFAULT '',skills TEXT NOT NULL DEFAULT '[]',availability TEXT NOT NULL DEFAULT 'open',rate_label TEXT NOT NULL DEFAULT '',portfolio_url TEXT NOT NULL DEFAULT '',looking_for TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_discovery_actions(id INTEGER PRIMARY KEY AUTOINCREMENT,sender_employee_id INTEGER NOT NULL,target_employee_id INTEGER NOT NULL,action TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(sender_employee_id,target_employee_id))`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_discovery_actions_target ON maxi_discovery_actions(target_employee_id,action,updated_at)`).run()
  await db.prepare('CREATE TABLE IF NOT EXISTS world_social(player INTEGER,peer INTEGER,state TEXT,PRIMARY KEY(player,peer))').run()
  discoverySchemaReady = true
}
function appUsername(value, required = false) {
  const username = String(value || '').trim().toLowerCase().replace(/^@/, '')
  if (!username && !required) return ''
  if (!/^[a-z0-9_]{3,20}$/.test(username)) throw httpError(400, 'Username must be 3–20 letters, numbers or underscores.')
  return username
}
function discoverySkills(value) {
  const input = Array.isArray(value) ? value : String(value || '').split(',')
  const skills = [...new Set(input.map(item => String(item || '').trim()).filter(Boolean))].slice(0, 8)
  if (skills.some(skill => skill.length > 80)) throw httpError(400, 'Keep each skill to 80 characters or fewer.')
  return skills
}
function discoveryRow(row) {
  let skills = []
  try { skills = JSON.parse(row.skills || '[]') } catch {}
  return {
    employeeId: Number(row.id),
    username: row.app_username || '',
    displayName: row.display_name || 'MAXI BUILDER',
    avatarUrl: row.avatar_data ? `data:${row.avatar_mime};base64,${row.avatar_data}` : normalizeImage(row.primary_nft_image),
    bannerUrl: row.banner_data ? `data:${row.banner_mime};base64,${row.banner_data}` : '',
    headline: row.headline || row.position || row.department || '',
    bio: row.bio || '',
    skills: Array.isArray(skills) ? skills : [],
    availability: row.availability || 'open',
    rateLabel: row.rate_label || '',
    portfolioUrl: row.portfolio_url || '',
    lookingFor: row.looking_for || '',
    intent: row.primary_intent || '',
    isHolder: (row.account_type || 'nft_holder') === 'nft_holder',
    rating: Number(row.rating || 0),
    reviewCount: Number(row.review_count || 0),
    serviceCount: Number(row.service_count || 0),
    matchStatus: row.match_status || '',
  }
}
const DISCOVERY_SELECT = `SELECT e.id,e.app_username,e.display_name,e.bio,e.department,e.position,e.primary_nft_image,e.account_type,e.primary_intent,
  d.headline,d.skills,d.availability,d.rate_label,d.portfolio_url,d.looking_for,
  a.mime_type avatar_mime,a.data_base64 avatar_data,
  bn.mime_type banner_mime,bn.data_base64 banner_data,
  (SELECT ROUND(AVG(r.rating),1) FROM maxi_job_reviews r WHERE r.target_employee_id=e.id) rating,
  (SELECT COUNT(*) FROM maxi_job_reviews r WHERE r.target_employee_id=e.id) review_count,
  (SELECT COUNT(*) FROM maxi_services sv WHERE sv.employee_id=e.id AND sv.status='active') service_count`
async function listDiscovery(request, url, env, cors) {
  const s = await optionalSession(request, env)
  const viewerId = Number(s?.employee_id || 0)
  await ensureDiscoveryTables(env.DB); await ensureJobsTables(env.DB); await ensureProfileAvatarTable(env.DB)
  const query = cleanText(url.searchParams.get('q'), 60).toLowerCase()
  const term = query.replace(/^@(?=[a-z0-9_])/, '')
  const r = await env.DB.prepare(`${DISCOVERY_SELECT},
    (SELECT action FROM maxi_discovery_actions x WHERE x.sender_employee_id=? AND x.target_employee_id=e.id) match_status
    FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id LEFT JOIN maxi_profile_banners bn ON bn.employee_id=e.id
    WHERE e.id<>? AND e.status='ACTIVE' AND e.is_public=1
      AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((player=? AND peer=e.id) OR (peer=? AND player=e.id))) AND (?='' OR instr(lower(e.app_username),?)>0 OR instr(lower(e.display_name),?)>0 OR instr(lower(e.bio),?)>0 OR instr(lower(COALESCE(d.headline,'')),?)>0 OR instr(lower(COALESCE(d.skills,'')),?)>0)
    ORDER BY CASE COALESCE(d.availability,'open') WHEN 'open' THEN 0 ELSE 1 END,service_count DESC,e.updated_at DESC LIMIT 60`)
    .bind(viewerId,viewerId,viewerId,viewerId,term,term,term,term,term,term).all()
  return json({success:true,items:(r.results||[]).map(discoveryRow)},200,cors)
}
async function quickDiscovery(request, env, cors) {
  const s = await optionalSession(request, env)
  const viewerId = Number(s?.employee_id || 0)
  await ensureDiscoveryTables(env.DB); await ensureJobsTables(env.DB); await ensureProfileAvatarTable(env.DB)
  const r = await env.DB.prepare(`${DISCOVERY_SELECT},'' match_status
    FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id LEFT JOIN maxi_profile_banners bn ON bn.employee_id=e.id
    WHERE e.id<>? AND e.status='ACTIVE' AND e.is_public=1
      AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((player=? AND peer=e.id) OR (peer=? AND player=e.id))) AND NOT EXISTS(SELECT 1 FROM maxi_discovery_actions x WHERE x.sender_employee_id=? AND x.target_employee_id=e.id)
    ORDER BY CASE WHEN COALESCE(d.availability,'open')='open' THEN 0 ELSE 1 END,RANDOM() LIMIT 20`).bind(viewerId,viewerId,viewerId,viewerId).all()
  return json({success:true,items:(r.results||[]).map(discoveryRow)},200,cors)
}
async function getDiscoveryProfile(request, url, env, cors) {
  const s = await optionalSession(request, env)
  const viewerId = Number(s?.employee_id || 0)
  await ensureDiscoveryTables(env.DB); await ensureJobsTables(env.DB); await ensureProfileAvatarTable(env.DB); await ensureTeamsTables(env.DB); await ensurePeopleFollowTable(env.DB)
  const id = Number(url.searchParams.get('employeeId')||0), username = appUsername(url.searchParams.get('username'))
  if (!id && !username) throw httpError(400,'Choose a worker profile.')
  const r = await env.DB.prepare(`${DISCOVERY_SELECT},
    (SELECT COUNT(*) FROM maxi_people_follows WHERE target_employee_id=e.id) followerCount,
    (SELECT COUNT(*) FROM maxi_people_follows WHERE follower_employee_id=e.id) followingCount,
    (SELECT action FROM maxi_discovery_actions x WHERE x.sender_employee_id=? AND x.target_employee_id=e.id) match_status
    FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id LEFT JOIN maxi_profile_banners bn ON bn.employee_id=e.id
    WHERE e.status='ACTIVE' AND e.is_public=1
      AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((player=? AND peer=e.id) OR (peer=? AND player=e.id))) AND (${id ? 'e.id=?' : 'lower(e.app_username)=?'}) LIMIT 1`).bind(viewerId,viewerId,viewerId,id||username).first()
  if (!r) throw httpError(404,'Worker profile not found.')
  const services = await env.DB.prepare(`SELECT id,title,description,category,price_label,turnaround,portfolio_url FROM maxi_services WHERE employee_id=? AND status='active' ORDER BY updated_at DESC LIMIT 20`).bind(r.id).all()
  const posts = await env.DB.prepare(`SELECT id,body,created_at,CASE WHEN media_url LIKE 'https://maxifriends.com/live/clip/?id=%' THEN media_url END media_url FROM maxi_floor_posts WHERE employee_id=? AND status='active' ORDER BY created_at DESC LIMIT 30`).bind(r.id).all()
  try{await creditFeed(env.DB,posts.results||[],viewerId)}catch{console.warn('Profile clip attribution unavailable')}
  const teams = await env.DB.prepare(`SELECT t.id,t.name,m.role,l.mime_type logo_mime,l.data_base64 logo_data FROM maxi_team_members m JOIN maxi_teams t ON t.id=m.team_id LEFT JOIN maxi_team_logos l ON l.team_id=t.id WHERE m.employee_id=? AND t.status='active' ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END,t.updated_at DESC LIMIT 30`).bind(r.id).all()
  const reviews = await env.DB.prepare(`SELECT rv.id,rv.rating,rv.body,rv.created_at,e.display_name author_name FROM maxi_job_reviews rv JOIN employees e ON e.id=rv.author_employee_id WHERE rv.target_employee_id=? ORDER BY rv.created_at DESC LIMIT 30`).bind(r.id).all()
  const follow = Number(r.id) === Number(viewerId) ? null : await env.DB.prepare(`SELECT notifications FROM maxi_people_follows WHERE follower_employee_id=? AND target_employee_id=?`).bind(viewerId,r.id).first()
  return json({success:true,followerCount:r.followerCount,followingCount:r.followingCount,following:Boolean(follow),notifications:Boolean(follow?.notifications),profile:discoveryRow(r),services:(services.results||[]).map(x=>({id:Number(x.id),title:x.title,description:x.description,category:x.category,priceLabel:x.price_label||'',turnaround:x.turnaround||'',portfolioUrl:x.portfolio_url||''})),posts:(posts.results||[]).map(x=>({id:Number(x.id),body:x.body,createdAt:x.created_at,clipCreator:x.clipCreator,mediaUrl:x.clipCreator?x.media_url:undefined})),teams:(teams.results||[]).map(x=>({id:Number(x.id),name:x.name,role:x.role||'member',logoUrl:x.logo_data?`data:${x.logo_mime};base64,${x.logo_data}`:''})),reviews:(reviews.results||[]).map(x=>({id:Number(x.id),rating:Number(x.rating),body:x.body,authorName:x.author_name,createdAt:x.created_at}))},200,cors)
}
async function updateDiscoveryProfile(request, env, cors) {
  const s = await requireSession(request, env), b = await readJson(request)
  await ensureDiscoveryTables(env.DB)
  const username = appUsername(b.username,true), headline = cleanText(b.headline,80), skills = discoverySkills(b.skills),
    availability = ['open','busy','not_looking'].includes(String(b.availability)) ? String(b.availability) : 'open',
    rate = cleanText(b.rateLabel,50), portfolio = cleanUrl(b.portfolioUrl,false), lookingFor = cleanText(b.lookingFor,160)
  try {
    await env.DB.prepare(`UPDATE employees SET app_username=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(username,s.employee_id).run()
  } catch (error) {
    if (/unique/i.test(String(error?.message||error))) throw httpError(409,'That Maxi Mart username is already taken.')
    throw error
  }
  await env.DB.prepare(`INSERT INTO maxi_discovery_profiles(employee_id,headline,skills,availability,rate_label,portfolio_url,looking_for,updated_at) VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(employee_id) DO UPDATE SET headline=excluded.headline,skills=excluded.skills,availability=excluded.availability,rate_label=excluded.rate_label,portfolio_url=excluded.portfolio_url,looking_for=excluded.looking_for,updated_at=CURRENT_TIMESTAMP`).bind(s.employee_id,headline,JSON.stringify(skills),availability,rate,portfolio,lookingFor).run()
  return json({success:true,username},200,cors)
}
async function ensurePeopleFollowTable(db){await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_people_follows(follower_employee_id INTEGER NOT NULL,target_employee_id INTEGER NOT NULL,notifications INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(follower_employee_id,target_employee_id))`).run()}
async function followDiscoveryProfile(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensurePeopleFollowTable(env.DB)
  const target=positiveId(b.targetEmployeeId,'Choose a profile.');if(target===Number(s.employee_id))throw httpError(400,'You already receive your own activity.')
  const following=Boolean(b.following),notifications=following&&Boolean(b.notifications)
  if(following){
    await env.DB.prepare(socialTable).run()
    if(await blocked(env.DB,s.employee_id,target))throw httpError(404,'Profile unavailable.')
  }
  if(following)await env.DB.prepare(`INSERT INTO maxi_people_follows(follower_employee_id,target_employee_id,notifications,created_at,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(follower_employee_id,target_employee_id) DO UPDATE SET notifications=excluded.notifications,updated_at=CURRENT_TIMESTAMP`).bind(s.employee_id,target,notifications?1:0).run()
  else await env.DB.prepare(`DELETE FROM maxi_people_follows WHERE follower_employee_id=? AND target_employee_id=?`).bind(s.employee_id,target).run()
  return json({success:true,following,notifications},200,cors)
}
async function discoveryAction(request, env, cors) {
  const s = await requireSession(request, env), b = await readJson(request)
  await ensureDiscoveryTables(env.DB); await ensureJobsTables(env.DB)
  const target = positiveId(b.targetEmployeeId,'Choose a worker.'), action = ['interested','pass'].includes(String(b.action)) ? String(b.action) : ''
  if (!action || target===Number(s.employee_id)) throw httpError(400,'Choose interest or pass on another worker.')
  const exists = await env.DB.prepare(`SELECT id,display_name FROM employees WHERE id=? AND status='ACTIVE'`).bind(target).first()
  if (!exists) throw httpError(404,'That worker is no longer available.')
  await env.DB.prepare(`INSERT INTO maxi_discovery_actions(sender_employee_id,target_employee_id,action,created_at,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(sender_employee_id,target_employee_id) DO UPDATE SET action=excluded.action,updated_at=CURRENT_TIMESTAMP`).bind(s.employee_id,target,action).run()
  let matched=false,conversationId=null
  if(action==='interested'){
    const mutual=await env.DB.prepare(`SELECT id FROM maxi_discovery_actions WHERE sender_employee_id=? AND target_employee_id=? AND action='interested'`).bind(target,s.employee_id).first()
    if(mutual){
      matched=true
      const c=await ensureConversation(env.DB,s.employee_id,target,'match',Math.min(Number(s.employee_id),target))
      conversationId=Number(c?.id||0)||null
      const me=await env.DB.prepare(`SELECT display_name FROM employees WHERE id=?`).bind(s.employee_id).first()
      await notifyEmployees(env,[target],'message','New Maxi Match',`${me?.display_name||'A builder'} wants to connect. Your private work thread is open.`,'message',conversationId)
    }
  }
  return json({success:true,matched,conversationId,targetName:exists.display_name},200,cors)
}
async function marketFeed(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB); await ensureTeamsTables(env.DB); await ensureDiscoveryTables(env.DB); await ensureProfileAvatarTable(env.DB)
  const [jobs,services,updates] = await Promise.all([
    env.DB.prepare(`SELECT j.id,j.title,j.brief body,j.project_name source,j.created_at,e.display_name author,COALESCE('data:'||a.mime_type||';base64,'||a.data_base64,e.primary_nft_image,'') avatar_url FROM maxi_jobs j JOIN employees e ON e.id=j.employee_id LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id WHERE j.status='open' AND (j.closes_at IS NULL OR j.closes_at>unixepoch()*1000) ORDER BY j.created_at DESC LIMIT 20`).all(),
    env.DB.prepare(`SELECT sv.id,sv.title,sv.description body,sv.category source,sv.created_at,e.display_name author,COALESCE('data:'||a.mime_type||';base64,'||a.data_base64,e.primary_nft_image,'') avatar_url FROM maxi_services sv JOIN employees e ON e.id=sv.employee_id LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id WHERE sv.status='active' ORDER BY sv.updated_at DESC LIMIT 20`).all(),
    env.DB.prepare(`SELECT p.id,substr(p.body,1,500) body,t.name title,t.name source,p.created_at,e.display_name author,COALESCE('data:'||a.mime_type||';base64,'||a.data_base64,e.primary_nft_image,'') avatar_url FROM maxi_team_posts p JOIN maxi_teams t ON t.id=p.team_id JOIN employees e ON e.id=p.author_employee_id LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id WHERE p.visibility='public' AND p.status='active' ORDER BY p.created_at DESC LIMIT 20`).all(),
  ])
  const map=(type)=>x=>({id:Number(x.id),type,title:x.title,body:x.body||'',source:x.source||'',author:x.author||'MAXI BUILDER',avatarUrl:x.avatar_url||'',createdAt:x.created_at})
  const items=[...(jobs.results||[]).map(map('job')),...(services.results||[]).map(map('service')),...(updates.results||[]).map(map('team'))].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,40)
  return json({success:true,employeeId:Number(s.employee_id),items},200,cors)
}

let v23SchemaReady = false
async function ensureV23Tables(db) {
  if (v23SchemaReady) return
  await ensureTeamsTables(db)
  for (const [name, definition] of [
    ['ticker', "TEXT NOT NULL DEFAULT ''"],
    ['token_network', "TEXT NOT NULL DEFAULT ''"],
    ['token_mint', "TEXT NOT NULL DEFAULT ''"],
    ['token_verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['maxi_verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['maxi_verified_until', 'TEXT'],
  ]) await addColumnIfMissing(db, 'maxi_teams', name, definition)
  const statements = [
    `CREATE TABLE IF NOT EXISTS maxi_team_watchlist(employee_id INTEGER NOT NULL,team_id INTEGER NOT NULL,is_public INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(employee_id,team_id))`,
    `CREATE INDEX IF NOT EXISTS idx_team_watchlist_team ON maxi_team_watchlist(team_id,updated_at)`,
    `CREATE TABLE IF NOT EXISTS maxi_work_rep(employee_id INTEGER PRIMARY KEY,score INTEGER NOT NULL DEFAULT 0,reliability INTEGER NOT NULL DEFAULT 0,communication INTEGER NOT NULL DEFAULT 0,delivery INTEGER NOT NULL DEFAULT 0,collaboration INTEGER NOT NULL DEFAULT 0,leadership INTEGER NOT NULL DEFAULT 0,response_rate INTEGER NOT NULL DEFAULT 0,repeat_collaborators INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS maxi_whale_status(employee_id INTEGER PRIMARY KEY,tier TEXT NOT NULL DEFAULT '',valuation_band TEXT NOT NULL DEFAULT '',public_badge INTEGER NOT NULL DEFAULT 0,verified_at TEXT,expires_at TEXT,methodology_version TEXT NOT NULL DEFAULT 'v1',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS maxi_team_verification_orders(id TEXT PRIMARY KEY,team_id INTEGER NOT NULL,owner_employee_id INTEGER NOT NULL,route TEXT NOT NULL,amount_usdc TEXT NOT NULL DEFAULT '49',payment_reference TEXT NOT NULL UNIQUE,payment_signature TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'pending_payment',review_note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    socialTable,
    `CREATE TABLE IF NOT EXISTS maxi_floor_posts(id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER NOT NULL,team_id INTEGER,body TEXT NOT NULL,media_url TEXT NOT NULL DEFAULT '',post_type TEXT NOT NULL DEFAULT 'update',status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    'CREATE INDEX IF NOT EXISTS mf_post_writer_time ON maxi_floor_posts(employee_id,created_at)',
    `CREATE INDEX IF NOT EXISTS idx_floor_posts_live ON maxi_floor_posts(status,created_at)`,
    `CREATE TABLE IF NOT EXISTS mf_floor_replies(id INTEGER PRIMARY KEY AUTOINCREMENT,post_id INTEGER NOT NULL,employee_id INTEGER NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    'CREATE INDEX IF NOT EXISTS mf_reply_writer_time ON mf_floor_replies(employee_id,post_id,created_at)',
    `CREATE INDEX IF NOT EXISTS mf_reply_post ON mf_floor_replies(post_id,id)`,
    `CREATE TABLE IF NOT EXISTS maxi_floor_likes(employee_id INTEGER NOT NULL,post_id INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(employee_id,post_id))`,
    `CREATE INDEX IF NOT EXISTS idx_floor_likes_post ON maxi_floor_likes(post_id,created_at)`,
    `CREATE TABLE IF NOT EXISTS maxi_floor_reposts(employee_id INTEGER NOT NULL,post_id INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(employee_id,post_id))`,
    `CREATE INDEX IF NOT EXISTS idx_floor_reposts_post ON maxi_floor_reposts(post_id,created_at)`,
    `CREATE TABLE IF NOT EXISTS maxi_floor_bookmarks(employee_id INTEGER NOT NULL,post_id INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(employee_id,post_id))`,
    `CREATE TABLE IF NOT EXISTS maxi_job_moderation_actions(id INTEGER PRIMARY KEY AUTOINCREMENT,job_id INTEGER NOT NULL,actor_employee_id INTEGER NOT NULL,action TEXT NOT NULL,reason TEXT NOT NULL,previous_status TEXT NOT NULL DEFAULT '',resulting_status TEXT NOT NULL DEFAULT '',refund_requested INTEGER NOT NULL DEFAULT 0,refund_signature TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  ]
  for (const sql of statements) await db.prepare(sql).run()
  v23SchemaReady = true
}

function workRepLevel(score) {
  if (score >= 85) return 'Store Legend'
  if (score >= 65) return 'Floor Leader'
  if (score >= 45) return 'Proven'
  if (score >= 25) return 'Reliable'
  if (score >= 10) return 'Clocked In'
  return 'New Hire'
}
async function calculateWorkRep(db, employeeId) {
  await ensureV23Tables(db); await ensureJobsTables(db)
  const [stats, reviews, completed, repeats] = await Promise.all([
    db.prepare(`SELECT total_clock_ins,current_streak,longest_streak FROM employee_stats WHERE employee_id=?`).bind(employeeId).first(),
    db.prepare(`SELECT COUNT(*) count,COALESCE(AVG(rating),0) average FROM maxi_job_reviews WHERE target_employee_id=?`).bind(employeeId).first(),
    db.prepare(`SELECT COUNT(*) count FROM maxi_job_applications WHERE employee_id=? AND status IN ('completed','paid','verified_paid')`).bind(employeeId).first(),
    db.prepare(`SELECT COUNT(*) count FROM (SELECT j.employee_id FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id WHERE a.employee_id=? AND a.status IN ('completed','paid','verified_paid') GROUP BY j.employee_id HAVING COUNT(*)>1)`).bind(employeeId).first(),
  ])
  const jobs = Number(completed?.count || 0), reviewCount = Number(reviews?.count || 0), average = Number(reviews?.average || 0)
  const reliability = Math.min(100, jobs * 12 + Number(stats?.longest_streak || 0) * 2)
  const communication = reviewCount ? Math.min(100, Math.round((average / 5) * 100)) : 0
  const delivery = Math.min(100, jobs * 16)
  const collaboration = Math.min(100, jobs * 10 + Number(repeats?.count || 0) * 15)
  const leadership = 0
  const score = Math.round(reliability * .3 + communication * .2 + delivery * .3 + collaboration * .15 + leadership * .05)
  await db.prepare(`INSERT INTO maxi_work_rep(employee_id,score,reliability,communication,delivery,collaboration,leadership,repeat_collaborators,updated_at) VALUES(?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(employee_id) DO UPDATE SET score=excluded.score,reliability=excluded.reliability,communication=excluded.communication,delivery=excluded.delivery,collaboration=excluded.collaboration,leadership=excluded.leadership,repeat_collaborators=excluded.repeat_collaborators,updated_at=CURRENT_TIMESTAMP`).bind(employeeId,score,reliability,communication,delivery,collaboration,leadership,Number(repeats?.count||0)).run()
  return { score, level: workRepLevel(score), reliability, communication, delivery, collaboration, leadership, completedJobs: jobs, reviewCount, rating: average, repeatCollaborators: Number(repeats?.count||0) }
}
async function getWorkRep(request, env, cors) {
  const s=await requireSession(request,env), rep=await calculateWorkRep(env.DB,Number(s.employee_id))
  return json({success:true,rep},200,cors)
}
async function listTeamWatchlist(request,env,cors){
  const s=await requireSession(request,env);await ensureV23Tables(env.DB)
  const r=await env.DB.prepare(`SELECT t.*,w.is_public,w.updated_at watched_at,(SELECT COUNT(*) FROM maxi_team_watchlist x WHERE x.team_id=t.id) watcher_count FROM maxi_team_watchlist w JOIN maxi_teams t ON t.id=w.team_id WHERE w.employee_id=? AND t.status='active' ORDER BY w.updated_at DESC`).bind(s.employee_id).all()
  return json({success:true,items:(r.results||[]).map(x=>({id:Number(x.id),name:x.name,ticker:x.ticker||'',stage:x.stage||'',focus:x.focus||'',isPublic:Boolean(x.is_public),watcherCount:Number(x.watcher_count||0),maxiVerified:Boolean(x.maxi_verified)}))},200,cors)
}
async function toggleTeamWatch(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB)
  const teamId=positiveId(b.teamId,'Choose a team.'), watching=Boolean(b.watching), isPublic=Boolean(b.isPublic)
  const team=await env.DB.prepare(`SELECT id,name,ticker FROM maxi_teams WHERE id=? AND status='active'`).bind(teamId).first();if(!team)throw httpError(404,'Team not found.')
  if(watching) await env.DB.prepare(`INSERT INTO maxi_team_watchlist(employee_id,team_id,is_public,created_at,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(employee_id,team_id) DO UPDATE SET is_public=excluded.is_public,updated_at=CURRENT_TIMESTAMP`).bind(s.employee_id,teamId,isPublic?1:0).run()
  else await env.DB.prepare(`DELETE FROM maxi_team_watchlist WHERE employee_id=? AND team_id=?`).bind(s.employee_id,teamId).run()
  if(watching&&isPublic) await addActivity(env.DB,s.employee_id,'team_watch',`is watching ${team.ticker?`$${team.ticker}`:team.name}.`)
  return json({success:true,watching,isPublic},200,cors)
}
async function updateTeamTokenMetadata(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB)
  const teamId=positiveId(b.teamId,'Choose a team.'),access=await teamAccess(env.DB,teamId,s.employee_id);if(!access.canManage)throw httpError(403,'Only team staff can edit token details.')
  const ticker=cleanText(b.ticker,12).replace(/^\$/,'').toUpperCase();if(ticker&&!/^[A-Z0-9]{2,12}$/.test(ticker))throw httpError(400,'Ticker must be 2–12 letters or numbers.')
  const network=['solana','ethereum','base',''].includes(String(b.network||'').toLowerCase())?String(b.network||'').toLowerCase():''
  const mint=cleanText(b.mint,100);if(mint&&network==='solana'&&!isBase58Address(mint))throw httpError(400,'Enter a valid Solana mint address.')
  await env.DB.prepare(`UPDATE maxi_teams SET ticker=?,token_network=?,token_mint=?,token_verified=0,updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(ticker,network,mint,teamId).run()
  return json({success:true,ticker,network,mint,tokenVerified:false},200,cors)
}
async function createTeamVerificationQuote(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB);await securityRateLimit(request,env,'team-verification-quote',8,3600)
  const teamId=positiveId(b.teamId,'Choose a team.'),access=await teamAccess(env.DB,teamId,s.employee_id),platformRole=await portalRole(env.DB,s);if(!access.canManage&&!['manager','admin','supervisor'].includes(platformRole))throw httpError(403,'Only team staff or Maxi Mart management can verify this project.')
  const me=await env.DB.prepare(`SELECT account_type FROM employees WHERE id=?`).bind(s.employee_id).first()
  const until=new Date(Date.now()+365*86400000).toISOString()
  if(me?.account_type!=='builder'){
    await env.DB.prepare(`UPDATE maxi_teams SET maxi_verified=1,maxi_verified_until=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(until,teamId).run()
    return json({success:true,verified:true,route:'nft_holder',verifiedUntil:until},200,cors)
  }
  const current=await env.DB.prepare(`SELECT * FROM maxi_team_verification_orders WHERE team_id=? AND status='pending_payment' ORDER BY created_at DESC LIMIT 1`).bind(teamId).first()
  const id=current?.id||crypto.randomUUID(),reference=current?.payment_reference||newPaymentReference(),orderNumber=`TEAM-${teamId}-${id.slice(0,6).toUpperCase()}`
  if(!current)await env.DB.prepare(`INSERT INTO maxi_team_verification_orders(id,team_id,owner_employee_id,route,amount_usdc,payment_reference,status,created_at,updated_at) VALUES(?,?,?,'usdc','49',?,'pending_payment',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`).bind(id,teamId,s.employee_id,reference).run()
  return json({success:true,verified:false,orderId:id,amountUsdc:'49.00',recipient:MAXI_MART_USDC_WALLET,paymentReference:reference,paymentUrl:buildSolanaPayUrl(orderNumber,reference,4900)},201,cors)
}
async function verifyTeamVerificationPayment(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB);await securityRateLimit(request,env,'team-verification-check',30,3600)
  const orderId=cleanText(b.orderId,80,true),order=await env.DB.prepare(`SELECT * FROM maxi_team_verification_orders WHERE id=?`).bind(orderId).first();if(!order)throw httpError(404,'Verification order not found.')
  const access=await teamAccess(env.DB,Number(order.team_id),s.employee_id),platformRole=await portalRole(env.DB,s);if(!access.canManage&&!['manager','admin','supervisor'].includes(platformRole))throw httpError(403,'Only team staff or Maxi Mart management can verify this payment.')
  if(order.status==='verified')return json({success:true,verified:true},200,cors)
  const payment=await findVerifiedStorePayment(env,order.payment_reference,4900,order.created_at);if(!payment)throw httpError(409,'The 49 USDC payment is not confirmed yet. Wait a moment and check again.')
  const used=await env.DB.prepare(`SELECT id FROM maxi_team_verification_orders WHERE payment_signature=? AND id<>?`).bind(payment.signature,orderId).first();if(used)throw httpError(409,'That payment was already used for another team.')
  const until=new Date(Date.now()+365*86400000).toISOString()
  await env.DB.batch([
    env.DB.prepare(`UPDATE maxi_team_verification_orders SET payment_signature=?,status='verified',updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(payment.signature,orderId),
    env.DB.prepare(`UPDATE maxi_teams SET maxi_verified=1,maxi_verified_until=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(until,order.team_id),
  ])
  return json({success:true,verified:true,verifiedUntil:until,signature:payment.signature},200,cors)
}
async function listFloorPosts(request,env,cors){
  const s=await optionalSession(request,env),viewerId=Number(s?.employee_id||0),params=new URL(request.url).searchParams,followingOnly=params.get('following')==='1';await ensureV23Tables(env.DB);await ensurePeopleFollowTable(env.DB);await ensureProfileAvatarTable(env.DB)
  const mediaBase=new URL('/floor/image',request.url).href
  const mine=params.get('mine')==='1'
  if(mine&&!viewerId)throw httpError(401,'Sign in to see your posts.')
  // A small view of the public feed for the Living Floor. Reuse the feed's visibility policy.
  if(params.get('living')==='1'&&!mine&&!followingOnly&&!params.has('postId')){
    const {results}=await env.DB.prepare(`SELECT p.id,p.employee_id employeeId,e.display_name author,p.body,p.created_at createdAt,
      CASE WHEN e.is_public=1 AND e.created_at>=datetime('now','-7 days') THEN 1 ELSE 0 END newcomer,
      p.team_id teamId,t.name teamName,
      (SELECT count(*) FROM maxi_floor_likes WHERE post_id=p.id AND employee_id<>p.employee_id) likeCount,
      (SELECT count(*) FROM maxi_floor_reposts WHERE post_id=p.id AND employee_id<>p.employee_id) repostCount,
      (SELECT count(*) FROM mf_floor_replies r WHERE r.post_id=p.id AND r.employee_id<>p.employee_id AND ${visible('r.employee_id','?')}) commentCount,
      EXISTS(SELECT 1 FROM maxi_people_follows f WHERE f.follower_employee_id=? AND f.target_employee_id=p.employee_id) following
      FROM maxi_floor_posts p JOIN employees e ON e.id=p.employee_id LEFT JOIN maxi_teams t ON t.id=p.team_id
      WHERE p.status='active' AND e.status='ACTIVE' AND e.is_public=1 AND ${visible('p.employee_id','?')} ORDER BY p.created_at DESC,p.id DESC LIMIT 80`)
      .bind(...Array(5).fill(viewerId)).all()
    return json({success:true,items:results.map(row=>({...row,mine:row.employeeId===viewerId}))},200,cors)
  }
  const requested=params.has('postId')?positiveId(params.get('postId'),'Choose a post.'):null
  const followingFilter=mine?' AND p.employee_id=?':followingOnly?` AND (p.employee_id=? OR EXISTS(SELECT 1 FROM maxi_people_follows f2 WHERE f2.follower_employee_id=? AND f2.target_employee_id=p.employee_id))`:``
  const statement=env.DB.prepare(`SELECT p.id,p.body,p.created_at,p.employee_id,p.team_id,p.post_type,
    CASE WHEN substr(p.media_url,1,11)='data:image/' THEN 'data:image/' ELSE p.media_url END media_url,
    e.display_name,e.app_username,e.is_public,e.status author_status,e.primary_nft_image,e.account_type,a.employee_id avatar_data,t.name team_name,t.ticker,(SELECT COUNT(*) FROM mf_floor_replies r WHERE post_id=p.id AND ${visible('r.employee_id','?')}) reply_count,(SELECT COUNT(*) FROM maxi_floor_likes l WHERE l.post_id=p.id) like_count,(SELECT 1 FROM maxi_floor_likes l WHERE l.employee_id=? AND l.post_id=p.id) liked,(SELECT COUNT(*) FROM maxi_floor_reposts r WHERE r.post_id=p.id) repost_count,(SELECT 1 FROM maxi_floor_reposts r WHERE r.employee_id=? AND r.post_id=p.id) reposted,(SELECT 1 FROM maxi_floor_bookmarks b WHERE b.employee_id=? AND b.post_id=p.id) bookmarked,(SELECT 1 FROM maxi_people_follows f WHERE f.follower_employee_id=? AND f.target_employee_id=p.employee_id) following FROM maxi_floor_posts p JOIN employees e ON e.id=p.employee_id LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id LEFT JOIN maxi_teams t ON t.id=p.team_id WHERE p.status='active' AND ${visible('p.employee_id','?')}${followingFilter}${requested?" AND p.id=?":""} ORDER BY p.created_at DESC,p.id DESC LIMIT 80`)
  const filterArgs=mine?[viewerId]:followingOnly?[viewerId,viewerId]:[]
  if(requested)filterArgs.push(requested)
  const r=await statement.bind(...Array(8).fill(viewerId),...filterArgs).all()
  try{await creditFeed(env.DB,r.results||[],viewerId)}catch{console.warn('Clip attribution unavailable')}
  return json({success:true,items:(r.results||[]).map(x=>({id:Number(x.id),body:x.body,clipCreator:x.clipCreator,mediaUrl:x.media_url?.startsWith('data:image/')?mediaBase+'?post='+x.id:x.media_url||'',type:x.post_type,author:x.display_name,username:x.app_username||'',authorEmployeeId:Number(x.employee_id),employeeId:Number(x.employee_id),avatarUrl:!x.is_public||x.author_status!=='ACTIVE'?'':x.avatar_data?mediaBase+"?avatar="+x.employee_id:(x.primary_nft_image||''),isHolder:x.account_type!=='builder',mine:Number(x.employee_id)===Number(viewerId),following:Boolean(x.following),teamId:x.team_id?Number(x.team_id):null,teamName:x.team_name||'',ticker:x.ticker||'',commentCount:Number(x.reply_count||0),liked:Boolean(x.liked),likeCount:Number(x.like_count||0),reposted:Boolean(x.reposted),repostCount:Number(x.repost_count||0),bookmarked:Boolean(x.bookmarked),createdAt:x.created_at}))},200,cors)
}
async function createFloorPost(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request,1_210_000);await ensureV23Tables(env.DB);await securityRateLimit(request,env,'floor-post',12,3600)
  const me=await env.DB.prepare(`SELECT account_type FROM employees WHERE id=?`).bind(s.employee_id).first(),teamId=Number(b.teamId||0)||null
  let official=false;if(teamId){const access=await teamAccess(env.DB,teamId,s.employee_id);official=Boolean(access.canManage)}
  if(b.action||b.revision!==undefined||b.private)throw httpError(400,'Private drafts cannot be published here.')
  let restricted=false
  if(me?.account_type==='builder'&&!official){
    const member=await emailWriter(env,s)
    if(!member)throw httpError(403,'Original email posts are not available for this account yet.')
    if(member.paused)throw httpError(403,pauseMessage)
    if(teamId)throw httpError(403,'Only team managers can post for a team.')
    restricted=firstDay(member)
    if(restricted){
      checkLink(String(b.body||''))
      if(b.mediaUrl||b.clip)throw httpError(403,'External media unlocks after 24 hours.')
    }
  }
  const clip=b.clip?await resolveClip(env,b.clip,true):null
  const mediaUrl=clip?b.clip:floorImage(b.mediaDataUrl,httpError)||cleanOptionalHttps(b.mediaUrl,'Media link')
  const body=clip?['Clipped from '+clip.tag+' · '+clip.length+'s',cleanText(b.body,420)].filter(Boolean).join('\n'):cleanText(b.body,800,!mediaUrl),postType=clip?'update':['update','available','job','clock','ore','alpha'].includes(String(b.postType))?String(b.postType):'update'
  if(clip){
    const existing=await env.DB.prepare("SELECT id FROM maxi_floor_posts WHERE employee_id=? AND media_url=? AND status='active' AND created_at>=datetime('now','-5 minutes') LIMIT 1").bind(s.employee_id,mediaUrl).first()
    if(existing)return json({success:true,id:existing.id,clip},200,cors)
  }
  const result=await env.DB.prepare(`INSERT INTO maxi_floor_posts(employee_id,team_id,body,media_url,post_type,status,created_at,updated_at)
    SELECT ?,?,?,?,?,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
    WHERE NOT EXISTS (SELECT 1 FROM maxi_floor_posts WHERE employee_id=? AND ${recent}
      AND status='active' AND team_id IS ? AND ${sameBody} AND coalesce(media_url,'')=?)
    AND (?=0 OR (SELECT count(*) FROM maxi_floor_posts WHERE employee_id=? AND created_at>=datetime('now','-1 day'))<5)`)
    .bind(s.employee_id,teamId,body,mediaUrl,postType,s.employee_id,teamId,body,mediaUrl||'',Number(restricted),s.employee_id).run()
  if(!result.meta.changes){
    if(restricted && (await env.DB.prepare("SELECT COUNT(*) n FROM maxi_floor_posts WHERE employee_id=? AND created_at>=datetime('now','-1 day')").bind(s.employee_id).first()).n>=5)
      throw httpError(429,'Five posts in your first day. Replies are still open.')
    throw httpError(409,'You already shared that post recently.')
  }
  const id=Number(result.meta?.last_row_id||0)
  if(clip)await saveCredit(env.DB,id,clip.id,mediaUrl).catch(()=>console.warn('Clip credit pending'))
  await announceFloorPost(env,s.employee_id,body,id,clip?.id)
  if(clip&&Number(clip.id)!==Number(s.employee_id)&&!await blocked(env.DB,s.employee_id,clip.id))
    await notifyEmployees(env,[clip.id],'mention','Someone clipped your stream',body.slice(0,180),'post',id)
  return json({success:true,id,clip:clip||undefined},201,cors)
}
async function announceFloorPost(env,owner,body,id,creator=null){
  await ensurePeopleFollowTable(env.DB)
  const followers=await env.DB.prepare(`SELECT follower_employee_id FROM maxi_people_follows WHERE target_employee_id=? AND notifications=1 AND ${visible('follower_employee_id','?')}`).bind(owner,owner,owner).all()
  const author=await env.DB.prepare(`SELECT display_name FROM employees WHERE id=?`).bind(owner).first()
  await notifyEmployees(env,(followers.results||[]).map(x=>Number(x.follower_employee_id)).filter(x=>x!==creator),'person_update',`${author?.display_name||'A builder'} posted an update`,body.slice(0,180),'post',id)
  await notifyMentions(env,owner,creator?body.split('\n').slice(1).join('\n'):body,'post',id,creator)
}
async function deleteFloorPost(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB)
  const postId=positiveId(b.postId,'Choose a post.')
  const post=await env.DB.prepare(`SELECT employee_id,status FROM maxi_floor_posts WHERE id=?`).bind(postId).first()
  if(!post||post.status!=='active')throw httpError(404,'That post is no longer on the Floor.')
  const role=await portalRole(env.DB,s)
  if(Number(post.employee_id)!==Number(s.employee_id)&&!['manager','admin','supervisor'].includes(role))throw httpError(403,'Only the author can delete this post.')
  await env.DB.prepare(`UPDATE maxi_floor_posts SET status='deleted',updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(postId).run()
  return json({success:true},200,cors)
}
async function activeFloorPost(db,postId,viewer){
  const post=await db.prepare(`SELECT id,employee_id,body FROM maxi_floor_posts WHERE id=? AND status='active'`).bind(postId).first()
  if(!post||viewer&&await blocked(db,viewer,post.employee_id))throw httpError(404,'That post is no longer on the Floor.')
  return post
}
async function toggleFloorLike(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB)
  const postId=positiveId(b.postId,'Choose a post.'),liked=Boolean(b.liked),post=await activeFloorPost(env.DB,postId,s.employee_id)
  let inserted
  if(liked)inserted=await env.DB.prepare(`INSERT OR IGNORE INTO maxi_floor_likes(employee_id,post_id) VALUES(?,?)`).bind(s.employee_id,postId).run()
  else await env.DB.prepare(`DELETE FROM maxi_floor_likes WHERE employee_id=? AND post_id=?`).bind(s.employee_id,postId).run()
  const countRow=await env.DB.prepare(`SELECT COUNT(*) count FROM maxi_floor_likes WHERE post_id=?`).bind(postId).first()
  if(inserted?.meta.changes&&Number(post.employee_id)!==Number(s.employee_id)){
    const actor=await env.DB.prepare(`SELECT display_name FROM employees WHERE id=?`).bind(s.employee_id).first()
    await notifyEmployees(env,[Number(post.employee_id)],'floor_like',`${actor?.display_name||'A Maxi'} liked your post`,String(post.body||'').slice(0,180),'post',postId)
  }
  return json({success:true,liked,count:Number(countRow?.count||0)},200,cors)
}
async function toggleFloorRepost(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB)
  const postId=positiveId(b.postId,'Choose a post.'),reposted=Boolean(b.reposted),post=await activeFloorPost(env.DB,postId,s.employee_id)
  let inserted
  if(reposted)inserted=await env.DB.prepare(`INSERT OR IGNORE INTO maxi_floor_reposts(employee_id,post_id) VALUES(?,?)`).bind(s.employee_id,postId).run()
  else await env.DB.prepare(`DELETE FROM maxi_floor_reposts WHERE employee_id=? AND post_id=?`).bind(s.employee_id,postId).run()
  const countRow=await env.DB.prepare(`SELECT COUNT(*) count FROM maxi_floor_reposts WHERE post_id=?`).bind(postId).first()
  if(inserted?.meta.changes&&Number(post.employee_id)!==Number(s.employee_id)){
    const actor=await env.DB.prepare(`SELECT display_name FROM employees WHERE id=?`).bind(s.employee_id).first()
    await notifyEmployees(env,[Number(post.employee_id)],'floor_repost',`${actor?.display_name||'A Maxi'} reposted your post`,String(post.body||'').slice(0,180),'post',postId)
  }
  return json({success:true,reposted,count:Number(countRow?.count||0)},200,cors)
}
async function toggleFloorBookmark(request,env,cors){
  const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB);const postId=positiveId(b.postId,'Choose a post.'),saved=Boolean(b.saved)
  if(saved)await activeFloorPost(env.DB,postId,s.employee_id)
  if(saved)await env.DB.prepare(`INSERT OR IGNORE INTO maxi_floor_bookmarks(employee_id,post_id) VALUES(?,?)`).bind(s.employee_id,postId).run();else await env.DB.prepare(`DELETE FROM maxi_floor_bookmarks WHERE employee_id=? AND post_id=?`).bind(s.employee_id,postId).run()
  return json({success:true,saved},200,cors)
}
async function getWhaleStatus(request,env,cors){const s=await requireSession(request,env);await ensureV23Tables(env.DB);const row=await env.DB.prepare(`SELECT * FROM maxi_whale_status WHERE employee_id=? AND expires_at>datetime('now')`).bind(s.employee_id).first();return json({success:true,status:row?{tier:row.tier,valuationBand:row.valuation_band,publicBadge:Boolean(row.public_badge),verifiedAt:row.verified_at,expiresAt:row.expires_at}:{tier:'',valuationBand:'',publicBadge:false,verifiedAt:null,expiresAt:null},thresholds:{backer:10000,whale:25000,maxiWhale:100000},exactBalanceStored:false},200,cors)}
async function updateWhaleVisibility(request,env,cors){const s=await requireSession(request,env),b=await readJson(request);await ensureV23Tables(env.DB);const row=await env.DB.prepare(`SELECT tier,expires_at FROM maxi_whale_status WHERE employee_id=? AND expires_at>datetime('now')`).bind(s.employee_id).first();if(!row)throw httpError(409,'Verify the wallet valuation before showing a whale badge.');await env.DB.prepare(`UPDATE maxi_whale_status SET public_badge=?,updated_at=CURRENT_TIMESTAMP WHERE employee_id=?`).bind(b.publicBadge?1:0,s.employee_id).run();return json({success:true,publicBadge:Boolean(b.publicBadge),tier:row.tier},200,cors)}
async function verifyWhaleStatus(request,env,cors){
  const s=await requireSession(request,env);await ensureV23Tables(env.DB);await securityRateLimit(request,env,'whale-verify',4,3600)
  if(!env.HELIUS_API_KEY)throw httpError(503,'Portfolio verification is not configured.')
  const response=await fetch(`https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(env.HELIUS_API_KEY)}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:'maxi-whale',method:'getAssetsByOwner',params:{ownerAddress:s.wallet_address,page:1,limit:1000,displayOptions:{showFungible:true,showNativeBalance:true}}})})
  if(!response.ok)throw httpError(502,'Portfolio provider is temporarily unavailable.')
  const payload=await response.json();if(payload?.error)throw httpError(502,'Portfolio provider could not value this wallet.')
  const result=payload?.result||{},items=Array.isArray(result.items)?result.items:[]
  let stableUsd=0,volatileUsd=0
  for(const asset of items){
    const info=asset?.token_info||{},price=info?.price_info||{},mint=String(asset?.id||'')
    let usd=Number(price.total_price)
    if(!Number.isFinite(usd)||usd<0){const raw=Number(info.balance),decimals=Number(info.decimals||0),unit=Number(price.price_per_token);usd=Number.isFinite(raw)&&Number.isFinite(unit)?raw/(10**decimals)*unit:0}
    if(!Number.isFinite(usd)||usd<=0)continue
    if(mint===SOLANA_USDC_MINT)stableUsd+=usd;else volatileUsd+=usd
  }
  const native=result?.nativeBalance||result?.native_balance||{},nativeUsd=Number(native.total_price||native.totalPrice||0)
  if(Number.isFinite(nativeUsd)&&nativeUsd>0)volatileUsd+=nativeUsd
  const conservativeUsd=Math.floor(stableUsd+volatileUsd*.75)
  const tier=conservativeUsd>=100000?'maxi_whale':conservativeUsd>=25000?'whale':conservativeUsd>=10000?'backer':''
  const band=tier==='maxi_whale'?'$100K+':tier==='whale'?'$25K–$99K':tier==='backer'?'$10K–$24K':'BELOW $10K'
  const verifiedAt=new Date().toISOString(),expiresAt=new Date(Date.now()+86400000).toISOString()
  if(tier)await env.DB.prepare(`INSERT INTO maxi_whale_status(employee_id,tier,valuation_band,public_badge,verified_at,expires_at,methodology_version,updated_at) VALUES(?,?,?,0,?,?,'v1-haircut',CURRENT_TIMESTAMP) ON CONFLICT(employee_id) DO UPDATE SET tier=excluded.tier,valuation_band=excluded.valuation_band,public_badge=CASE WHEN maxi_whale_status.tier=excluded.tier THEN maxi_whale_status.public_badge ELSE 0 END,verified_at=excluded.verified_at,expires_at=excluded.expires_at,methodology_version=excluded.methodology_version,updated_at=CURRENT_TIMESTAMP`).bind(s.employee_id,tier,band,verifiedAt,expiresAt).run()
  else await env.DB.prepare(`DELETE FROM maxi_whale_status WHERE employee_id=?`).bind(s.employee_id).run()
  return json({success:true,qualified:Boolean(tier),status:{tier,valuationBand:band,publicBadge:false,verifiedAt,expiresAt},methodology:'Stablecoins count fully; priced volatile assets receive a 25% risk haircut. Exact balances are not stored.'},200,cors)
}
async function ensureTeamsTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_teams (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_employee_id INTEGER NOT NULL, name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', x_username TEXT NOT NULL DEFAULT '', website_url TEXT NOT NULL DEFAULT '', started_on TEXT NOT NULL DEFAULT '', focus TEXT NOT NULL DEFAULT 'Community', stage TEXT NOT NULL DEFAULT 'Building', seeking TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_team_join_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, team_id INTEGER NOT NULL, employee_id INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(team_id,employee_id))`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_team_members (id INTEGER PRIMARY KEY AUTOINCREMENT, team_id INTEGER NOT NULL, employee_id INTEGER NOT NULL, role TEXT NOT NULL DEFAULT 'member', joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(team_id,employee_id))`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_team_logos (team_id INTEGER PRIMARY KEY, mime_type TEXT NOT NULL, data_base64 TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_maxi_teams_status ON maxi_teams(status,created_at)`).run()
  if (teamsSchemaReady) return
  await addColumnIfMissing(db, 'maxi_teams', 'stage', "TEXT NOT NULL DEFAULT 'Building'")
  await addColumnIfMissing(db, 'maxi_teams', 'seeking', "TEXT NOT NULL DEFAULT ''")
  // Maxi Friends: a request is either to join the team or for access to its private Alpha Room.
  await addColumnIfMissing(db, 'maxi_team_join_requests', 'request_type', "TEXT NOT NULL DEFAULT 'team_member'")
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_team_posts (id INTEGER PRIMARY KEY AUTOINCREMENT,team_id INTEGER NOT NULL,author_employee_id INTEGER NOT NULL,visibility TEXT NOT NULL DEFAULT 'public',body TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_team_voice_rooms (id INTEGER PRIMARY KEY AUTOINCREMENT,team_id INTEGER NOT NULL,created_by INTEGER NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',join_url TEXT NOT NULL,scheduled_at TEXT,status TEXT NOT NULL DEFAULT 'scheduled',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_team_voice_access (id INTEGER PRIMARY KEY AUTOINCREMENT,room_id INTEGER NOT NULL,employee_id INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',decided_by INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(room_id,employee_id))`,
    )
    .run()
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_maxi_team_posts_team ON maxi_team_posts(team_id,visibility,status,created_at)`)
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_team_voice_rooms_status ON maxi_team_voice_rooms(status,scheduled_at,created_at)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_team_voice_access_room ON maxi_team_voice_access(room_id,status,created_at)`).run()
  await addColumnIfMissing(db, 'maxi_team_voice_rooms', 'native_room_name', "TEXT NOT NULL DEFAULT ''")
  await addColumnIfMissing(db, 'maxi_team_voice_rooms', 'participant_count', 'INTEGER NOT NULL DEFAULT 0')
  teamsSchemaReady = true
}
let teamsSchemaReady = false
const TEAM_ROLES = ['owner', 'admin', 'moderator', 'member', 'alpha']
const TEAM_STAFF_ROLES = ['owner', 'admin', 'moderator']
const TEAM_MANAGEMENT_ROLES = ['owner', 'admin']
// owner > member > alpha. Members and the owner see the team's Alpha Room; alpha users see only that room.
async function teamAccess(db, teamId, employeeId) {
  const team = await db.prepare('SELECT * FROM maxi_teams WHERE id=?').bind(teamId).first()
  if (!team || team.status !== 'active') throw httpError(404, 'Team not found.')
  let role = ''
  if (Number(team.owner_employee_id) === Number(employeeId)) role = 'owner'
  else {
    const member = await db
      .prepare('SELECT role FROM maxi_team_members WHERE team_id=? AND employee_id=?')
      .bind(teamId, employeeId)
      .first()
    role = TEAM_ROLES.includes(String(member?.role || '')) ? String(member.role) : ''
  }
  return { team, role }
}
function teamPostRow(x, viewerId, ownerId, viewerRole = '', origin = '') {
  const visible = x.author_public === 1 && x.author_status === 'ACTIVE'
  const employee = Number(x.author_employee_id)
  return {
    id: Number(x.id),
    teamId: Number(x.team_id),
    visibility: x.visibility,
    body: x.body,
    authorEmployeeId: visible ? employee : null,
    avatarUrl: visible ? (x.avatar_owner ? origin + '/profile/avatar/public?employeeId=' + employee : normalizeImage(x.primary_nft_image)) : '',
    authorName: visible || viewerId ? x.display_name || '' : 'Team member',
    authorIsHolder: visible && x.account_type === 'nft_holder',
    authorRole: x.author_role || (Number(x.author_employee_id) === Number(ownerId) ? 'owner' : ''),
    mine: Number(x.author_employee_id) === Number(viewerId),
    canDelete:
      Number(x.author_employee_id) === Number(viewerId) ||
      Number(viewerId) === Number(ownerId) ||
      TEAM_STAFF_ROLES.includes(viewerRole),
    boostedUntil: x.boosted_until || null,
    createdAt: x.created_at,
  }
}
function nowIso() {
  return new Date().toISOString()
}
async function listTeamPosts(db, team, visibility, viewerId, viewerRole = '', origin = '') {
  await ensureProfileAvatarTable(db)
  const rows = await db
    .prepare(
      `SELECT p.*,e.display_name, e.primary_nft_image, e.status author_status, e.is_public author_public,
        (SELECT employee_id FROM maxi_profile_avatars WHERE employee_id=e.id) avatar_owner, COALESCE(e.account_type,'nft_holder') account_type,
        CASE WHEN p.author_employee_id=? THEN 'owner' ELSE (SELECT role FROM maxi_team_members m WHERE m.team_id=p.team_id AND m.employee_id=p.author_employee_id) END author_role,
        (SELECT MAX(b.expires_at) FROM holder_post_boosts b WHERE b.target_type='team_update' AND b.target_id=p.id AND b.expires_at>?) boosted_until
       FROM maxi_team_posts p JOIN employees e ON e.id=p.author_employee_id
       WHERE p.team_id=? AND p.visibility=? AND p.status='active'
       ORDER BY CASE WHEN boosted_until IS NULL THEN 1 ELSE 0 END, p.created_at DESC LIMIT 100`,
    )
    .bind(team.owner_employee_id, nowIso(), team.id, visibility)
    .all()
  return (rows.results || []).map((x) => teamPostRow(x, viewerId, team.owner_employee_id, viewerRole, origin))
}
// Public directory teams use status=active. Never mix role-specific metadata into guest results.
async function listTeamUpdates(request, url, env, cors) {
  const session = await optionalSession(request, env)
  await ensureTeamsTables(env.DB)
  await ensureBoostTables(env.DB)
  const teamId = positiveId(url.searchParams.get('teamId'), 'Valid team required.')
  const viewer = session?.employee_id || 0
  const { team, role } = await teamAccess(env.DB, teamId, viewer)
  if (!session && (team.is_public === 0 || (team.visibility && team.visibility !== 'public')))
    throw httpError(404, 'Team unavailable.')
  const items = await listTeamPosts(env.DB, team, 'public', viewer, role, url.origin)
  const result = {success:true, team:{id:teamId, name:team.name},items}
  if (session) {
    Object.assign(result.team,{myRole:role,canPostUpdates:TEAM_MANAGEMENT_ROLES.includes(role),alphaAccess:Boolean(role)})
    if (role) {
      const count=await env.DB.prepare("SELECT COUNT(*) n FROM maxi_team_posts WHERE team_id=? AND visibility='alpha' AND status='active'").bind(teamId).first()
      result.alphaPostCount=Number(count?.n || 0)
    }
  }
  return json(result,200,cors)
}
async function createTeamPost(env, s, teamId, visibility, body) {
  const created = await env.DB
    .prepare(
      `INSERT INTO maxi_team_posts(team_id,author_employee_id,visibility,body,status,created_at,updated_at) VALUES(?,?,?,?,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
    .bind(teamId, s.employee_id, visibility, body)
    .run()
  await env.DB.prepare('UPDATE maxi_teams SET updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(teamId).run()
  return Number(created.meta?.last_row_id || 0)
}
// POST /teams/updates {teamId, body}: the owner and Admins publish public updates.
async function postTeamUpdate(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  await securityRateLimit(request, env, 'team-update', 30, 3600)
  const b = await readJson(request)
  const teamId = positiveId(b.teamId, 'Valid team required.')
  const body = cleanText(b.body, 1000, true)
  const { team, role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (!TEAM_MANAGEMENT_ROLES.includes(role)) throw httpError(403, 'Only the team owner or an Admin can post public updates.')
  await ensureTeamHubTables(env.DB)
  const id = await createTeamPost(env, s, teamId, 'public', body)
  await addActivity(env.DB, s.employee_id, 'team_update', `posted an update for ${team.name}.`)
  await notifyTeamFollowers(env, teamId, s.employee_id, 'team_update', `${team.name} posted an update`, body.slice(0, 180), 'team', teamId)
  return json({ success: true, id }, 201, cors)
}
// GET /teams/alpha?teamId= : the team's private Alpha Room (owner, members, approved alpha users of THIS team).
async function listAlphaRoom(request, url, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  await ensureBoostTables(env.DB)
  const teamId = positiveId(url.searchParams.get('teamId'), 'Valid team required.')
  const { team, role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (!role) throw httpError(403, 'Alpha Room access is approved by this team’s owner. Request access from the team page.')
  return json(
    {
      success: true,
      team: { id: Number(team.id), name: team.name, myRole: role },
      notice: 'Behind-the-scenes progress and discussion from this team. Nothing here is an investment offer or a promise of returns.',
      items: await listTeamPosts(env.DB, team, 'alpha', s.employee_id, role, url.origin),
    },
    200,
    cors,
  )
}
// POST /teams/alpha {teamId, body}
async function postAlphaRoom(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  await securityRateLimit(request, env, 'team-alpha-post', 60, 3600)
  const b = await readJson(request)
  const teamId = positiveId(b.teamId, 'Valid team required.')
  const body = cleanText(b.body, 1000, true)
  const { role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (!role) throw httpError(403, 'Only people this team approved can post in its Alpha Room.')
  const id = await createTeamPost(env, s, teamId, 'alpha', body)
  return json({ success: true, id }, 201, cors)
}
// POST /teams/posts/delete {postId}: the author or the team owner (moderation).
async function deleteTeamPost(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const b = await readJson(request)
  const postId = positiveId(b.postId, 'Valid post required.')
  const post = await env.DB
    .prepare(`SELECT p.id,p.team_id,p.author_employee_id,t.owner_employee_id FROM maxi_team_posts p JOIN maxi_teams t ON t.id=p.team_id WHERE p.id=? AND p.status='active'`)
    .bind(postId)
    .first()
  if (!post) throw httpError(404, 'Post not found.')
  const { role } = await teamAccess(env.DB, Number(post.team_id), s.employee_id)
  if (Number(post.author_employee_id) !== Number(s.employee_id) && !TEAM_STAFF_ROLES.includes(role))
    throw httpError(403, 'Only the author or team staff can remove this post.')
  await env.DB.prepare(`UPDATE maxi_team_posts SET status='deleted',updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(postId).run()
  return json({ success: true }, 200, cors)
}
// GET /teams/members?teamId= : visible to the owner, members and alpha users of that team.
async function listTeamMembers(request, url, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const teamId = positiveId(url.searchParams.get('teamId'), 'Valid team required.')
  const { team, role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (!role) throw httpError(403, 'Only people in this team can see its member list.')
  const rows = await env.DB
    .prepare(
      `SELECT m.employee_id,m.role,m.joined_at,e.display_name,e.x_username,COALESCE(e.account_type,'nft_holder') account_type
       FROM maxi_team_members m JOIN employees e ON e.id=m.employee_id WHERE m.team_id=?
       ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 WHEN 'member' THEN 3 ELSE 4 END, m.joined_at ASC`,
    )
    .bind(teamId)
    .all()
  const items = (rows.results || []).map((x) => ({
    employeeId: Number(x.employee_id),
    role: Number(x.employee_id) === Number(team.owner_employee_id) ? 'owner' : x.role,
    name: x.display_name || '',
    xUsername: x.x_username || '',
    isHolder: x.account_type === 'nft_holder',
    joinedAt: x.joined_at,
    me: Number(x.employee_id) === Number(s.employee_id),
  }))
  return json(
    {
      success: true,
      team: {
        id: Number(team.id),
        name: team.name,
        myRole: role,
        canManageRoles: role === 'owner',
        canModerate: TEAM_STAFF_ROLES.includes(role),
      },
      items,
    },
    200,
    cors,
  )
}
// POST /teams/members/role {teamId, employeeId, role}: the owner promotes or demotes team members.
async function updateTeamMemberRole(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const b = await readJson(request)
  const teamId = positiveId(b.teamId, 'Valid team required.')
  const employeeId = positiveId(b.employeeId, 'Valid member required.')
  const nextRole = ['admin', 'moderator', 'member'].includes(String(b.role)) ? String(b.role) : ''
  if (!nextRole) throw httpError(400, 'Choose Admin, Moderator or Member.')
  const { team, role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (role !== 'owner') throw httpError(403, 'Only the team owner can assign roles.')
  if (Number(employeeId) === Number(team.owner_employee_id)) throw httpError(409, 'The owner role cannot be changed.')
  const changed = await env.DB
    .prepare(`UPDATE maxi_team_members SET role=? WHERE team_id=? AND employee_id=? AND role<>'alpha'`)
    .bind(nextRole, teamId, employeeId)
    .run()
  if (!Number(changed.meta?.changes || 0)) throw httpError(404, 'That team member was not found.')
  await addActivity(env.DB, s.employee_id, 'team_role', `assigned a ${nextRole} role in ${team.name}.`)
  return json({ success: true, role: nextRole }, 200, cors)
}
// POST /teams/members/remove {teamId, employeeId}: owner removes a member or revokes Alpha Room access.
async function removeTeamMember(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const b = await readJson(request)
  const teamId = positiveId(b.teamId, 'Valid team required.')
  const employeeId = positiveId(b.employeeId, 'Valid member required.')
  const { team, role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (!TEAM_MANAGEMENT_ROLES.includes(role)) throw httpError(403, 'Only the team owner or an Admin can remove people.')
  if (Number(employeeId) === Number(team.owner_employee_id)) throw httpError(409, 'The owner cannot be removed.')
  await env.DB.prepare('DELETE FROM maxi_team_members WHERE team_id=? AND employee_id=?').bind(teamId, employeeId).run()
  await env.DB
    .prepare(`UPDATE maxi_team_join_requests SET status='removed',updated_at=CURRENT_TIMESTAMP WHERE team_id=? AND employee_id=? AND status='accepted'`)
    .bind(teamId, employeeId)
    .run()
  return json({ success: true }, 200, cors)
}
// POST /teams/leave {teamId}
async function leaveTeam(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const b = await readJson(request)
  const teamId = positiveId(b.teamId, 'Valid team required.')
  const { team, role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (role === 'owner') throw httpError(409, 'Owners cannot leave their own team.')
  if (!role) throw httpError(404, 'You are not in this team.')
  await env.DB.prepare('DELETE FROM maxi_team_members WHERE team_id=? AND employee_id=?').bind(teamId, s.employee_id).run()
  await env.DB
    .prepare(`UPDATE maxi_team_join_requests SET status='left',updated_at=CURRENT_TIMESTAMP WHERE team_id=? AND employee_id=? AND status='accepted'`)
    .bind(teamId, s.employee_id)
    .run()
  await addActivity(env.DB, s.employee_id, 'team_leave', `left ${team.name}.`)
  return json({ success: true }, 200, cors)
}

function cleanRoomTime(value) {
  const input = String(value || '').trim()
  if (!input) return null
  const time = Date.parse(input)
  if (!Number.isFinite(time)) throw httpError(400, 'Use a valid date and time for the room.')
  return new Date(time).toISOString()
}
async function voiceRoomAccess(db, room, employeeId) {
  const { role } = await teamAccess(db, Number(room.team_id), employeeId)
  const teamMember = ['owner', 'admin', 'moderator', 'member'].includes(role)
  const grant = await db
    .prepare('SELECT status FROM maxi_team_voice_access WHERE room_id=? AND employee_id=?')
    .bind(room.id, employeeId)
    .first()
  const accessStatus = String(grant?.status || '')
  return {
    role,
    canManage: TEAM_STAFF_ROLES.includes(role),
    canJoin: teamMember || ['approved', 'invited'].includes(accessStatus),
    accessStatus,
  }
}
async function voiceRoomJson(db, room, employeeId) {
  const access = await voiceRoomAccess(db, room, employeeId)
  return {
    id: Number(room.id),
    teamId: Number(room.team_id),
    teamName: room.team_name || '',
    title: room.title || '',
    description: room.description || '',
    hostName: room.host_name || '',
    scheduledAt: room.scheduled_at || null,
    status: room.status || 'scheduled',
    canManage: access.canManage,
    canJoin: access.canJoin,
    accessStatus: access.accessStatus,
    joinUrl: access.canJoin ? room.join_url || '' : '',
    nativeRoomName: access.canJoin ? room.native_room_name || '' : '',
    participantCount: Number(room.participant_count || 0),
    createdAt: room.created_at || '',
  }
}
// GET /teams/voice[?teamId=]: public room board. Join links stay private until access is earned or approved.
async function listTeamVoiceRooms(request, url, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const rawTeamId = url.searchParams.get('teamId')
  const teamId = rawTeamId ? positiveId(rawTeamId, 'Valid team required.') : 0
  const rows = await env.DB
    .prepare(
      `SELECT r.*,t.name team_name,e.display_name host_name FROM maxi_team_voice_rooms r
       JOIN maxi_teams t ON t.id=r.team_id JOIN employees e ON e.id=r.created_by
       WHERE t.status='active' AND r.status IN ('scheduled','live') AND (?=0 OR r.team_id=?)
       ORDER BY CASE r.status WHEN 'live' THEN 0 ELSE 1 END, COALESCE(r.scheduled_at,r.created_at) ASC LIMIT 60`,
    )
    .bind(teamId, teamId)
    .all()
  const items = []
  for (const room of rows.results || []) items.push(await voiceRoomJson(env.DB, room, s.employee_id))
  return json({ success: true, items }, 200, cors)
}
// POST /teams/voice: Owner/Admin/Moderator schedules a native Maxi Mart intercom room.
async function createTeamVoiceRoom(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  await securityRateLimit(request, env, 'team-voice-create', 12, 3600)
  const b = await readJson(request)
  const teamId = positiveId(b.teamId, 'Valid team required.')
  const title = cleanText(b.title, 80, true)
  const description = cleanText(b.description, 400)
  const joinUrl = b.joinUrl ? cleanOptionalHttps(b.joinUrl, 'Backup room link') : ''
  const scheduledAt = cleanRoomTime(b.scheduledAt)
  const status = b.status === 'live' ? 'live' : 'scheduled'
  const { team, role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (!TEAM_STAFF_ROLES.includes(role)) throw httpError(403, 'Only an Owner, Admin or Moderator can open a voice room.')
  const created = await env.DB
    .prepare(
      `INSERT INTO maxi_team_voice_rooms(team_id,created_by,title,description,join_url,scheduled_at,status,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
    .bind(teamId, s.employee_id, title, description, joinUrl, scheduledAt, status)
    .run()
  const id = Number(created.meta?.last_row_id || 0)
  const nativeRoomName = `maxi-team-${teamId}-${id}`
  await env.DB.prepare(`UPDATE maxi_team_voice_rooms SET native_room_name=? WHERE id=?`).bind(nativeRoomName, id).run()
  if (scheduledAt) {
    await ensureTeamHubTables(env.DB)
    await env.DB.prepare(`INSERT INTO maxi_team_events(team_id,created_by,title,description,event_type,starts_at,timezone,event_url,status,created_at,updated_at) VALUES(?,?,?,?, 'Voice Room',?,'America/Los_Angeles','', 'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`).bind(teamId,s.employee_id,title,description,scheduledAt).run()
  }
  await addActivity(
    env.DB,
    s.employee_id,
    status === 'live' ? 'voice_live' : 'voice_scheduled',
    status === 'live' ? `${team.name} went live in ${title}.` : `${team.name} scheduled ${title}.`,
  )
  await notifyTeamFollowers(env, teamId, s.employee_id, status === 'live' ? 'voice_live' : 'voice_scheduled',
    status === 'live' ? `${team.name} is live on the intercom` : `${team.name} scheduled an intercom room`,
    status === 'live' ? title : `${title}${scheduledAt ? ` · ${scheduledAt}` : ''}`, 'voice', id)
  return json({ success: true, id, status, nativeRoomName }, 201, cors)
}
// POST /teams/voice/update {roomId,status}: room staff starts, ends or cancels a room.
async function updateTeamVoiceRoom(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const b = await readJson(request)
  const roomId = positiveId(b.roomId, 'Valid room required.')
  const status = ['scheduled', 'live', 'ended', 'cancelled'].includes(String(b.status)) ? String(b.status) : ''
  if (!status) throw httpError(400, 'Choose scheduled, live, ended or cancelled.')
  const room = await env.DB
    .prepare(`SELECT r.*,t.name team_name FROM maxi_team_voice_rooms r JOIN maxi_teams t ON t.id=r.team_id WHERE r.id=?`)
    .bind(roomId)
    .first()
  if (!room) throw httpError(404, 'Voice room not found.')
  const access = await voiceRoomAccess(env.DB, room, s.employee_id)
  if (!access.canManage) throw httpError(403, 'Only an Owner, Admin or Moderator can manage this room.')
  await env.DB.prepare(`UPDATE maxi_team_voice_rooms SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(status, roomId).run()
  if (status === 'live') {
    await addActivity(env.DB, s.employee_id, 'voice_live', `${room.team_name} went live in ${room.title}.`)
    await notifyTeamFollowers(env, Number(room.team_id), s.employee_id, 'voice_live', `${room.team_name} is live on the intercom`, room.title, 'voice', roomId)
  }
  return json({ success: true, status }, 200, cors)
}

function base64Url(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}
async function liveKitJwt(secret, header, payload) {
  const unsigned = `${base64Url(header)}.${base64Url(payload)}`
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(unsigned))
  let binary = ''
  for (const byte of new Uint8Array(signature)) binary += String.fromCharCode(byte)
  return `${unsigned}.${btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}`
}
async function createNativeVoiceToken(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET)
    throw httpError(503, 'Native intercom is not configured yet. Add the LiveKit URL, API key and API secret to the Worker.')
  const b = await readJson(request), roomId = positiveId(b.roomId, 'Valid voice room required.')
  const room = await env.DB.prepare(`SELECT r.*,t.name team_name,e.display_name FROM maxi_team_voice_rooms r JOIN maxi_teams t ON t.id=r.team_id JOIN employees e ON e.id=? WHERE r.id=? AND r.status IN ('scheduled','live')`).bind(s.employee_id, roomId).first()
  if (!room) throw httpError(404, 'This intercom room is no longer available.')
  const access = await voiceRoomAccess(env.DB, room, s.employee_id)
  if (!access.canJoin) throw httpError(403, 'Ask the room staff for access first.')
  await ensureProfileAvatarTable(env.DB)
  const avatar = await env.DB.prepare(`SELECT mime_type,data_base64 FROM maxi_profile_avatars WHERE employee_id=?`).bind(s.employee_id).first()
  const employee = await env.DB.prepare(`SELECT primary_nft_image FROM employees WHERE id=?`).bind(s.employee_id).first()
  const avatarUrl = avatar?.data_base64 ? `${new URL(request.url).origin}/profile/avatar/public?employeeId=${s.employee_id}` : normalizeImage(employee?.primary_nft_image)
  const now = Math.floor(Date.now() / 1000), identity = `employee-${s.employee_id}`
  const participantToken = await liveKitJwt(env.LIVEKIT_API_SECRET, { alg: 'HS256', typ: 'JWT' }, {
    iss: env.LIVEKIT_API_KEY, sub: identity, name: room.display_name || identity, nbf: now - 5, exp: now + 60 * 60 * 4,
    video: { roomJoin: true, room: room.native_room_name || `maxi-team-${room.team_id}-${room.id}`, canSubscribe: true, canPublish: true, canPublishData: true },
    metadata: JSON.stringify({ employeeId: Number(s.employee_id), teamId: Number(room.team_id), platformRole: await portalRole(env.DB, s), avatarUrl }),
  })
  return json({ success: true, serverUrl: env.LIVEKIT_URL, participantToken, roomName: room.native_room_name || `maxi-team-${room.team_id}-${room.id}`, roomTitle: room.title, teamName: room.team_name, canManage: access.canManage }, 200, cors)
}
// POST /teams/voice/request {roomId}: non-members ask the room staff to let them in.
async function requestTeamVoiceAccess(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  await securityRateLimit(request, env, 'team-voice-request', 30, 3600)
  const b = await readJson(request)
  const roomId = positiveId(b.roomId, 'Valid room required.')
  const room = await env.DB.prepare(`SELECT * FROM maxi_team_voice_rooms WHERE id=? AND status IN ('scheduled','live')`).bind(roomId).first()
  if (!room) throw httpError(404, 'That room is no longer accepting requests.')
  const access = await voiceRoomAccess(env.DB, room, s.employee_id)
  if (access.canJoin) throw httpError(409, 'You can already enter this room.')
  const saved = await env.DB
    .prepare(
      `INSERT INTO maxi_team_voice_access(room_id,employee_id,status,created_at,updated_at) VALUES(?,?,'pending',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
       ON CONFLICT(room_id,employee_id) DO UPDATE SET status='pending',decided_by=NULL,updated_at=CURRENT_TIMESTAMP
       WHERE maxi_team_voice_access.status IN ('declined','removed')`,
    )
    .bind(roomId, s.employee_id)
    .run()
  if (!Number(saved.meta?.changes || 0)) throw httpError(409, 'Your request is already waiting for the team.')
  return json({ success: true, status: 'pending' }, 201, cors)
}
// GET /teams/voice/requests?teamId=: staff review queue.
async function listTeamVoiceRequests(request, url, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const teamId = positiveId(url.searchParams.get('teamId'), 'Valid team required.')
  const { role } = await teamAccess(env.DB, teamId, s.employee_id)
  if (!TEAM_STAFF_ROLES.includes(role)) throw httpError(403, 'Only team staff can review room requests.')
  const rows = await env.DB
    .prepare(
      `SELECT a.id,a.room_id,a.employee_id,a.created_at,r.title,e.display_name,e.x_username,COALESCE(e.account_type,'nft_holder') account_type
       FROM maxi_team_voice_access a JOIN maxi_team_voice_rooms r ON r.id=a.room_id JOIN employees e ON e.id=a.employee_id
       WHERE r.team_id=? AND a.status='pending' AND r.status IN ('scheduled','live') ORDER BY a.created_at ASC`,
    )
    .bind(teamId)
    .all()
  return json(
    {
      success: true,
      items: (rows.results || []).map((x) => ({
        id: Number(x.id),
        roomId: Number(x.room_id),
        roomTitle: x.title || '',
        employeeId: Number(x.employee_id),
        name: x.display_name || '',
        xUsername: x.x_username || '',
        isHolder: x.account_type === 'nft_holder',
        createdAt: x.created_at || '',
      })),
    },
    200,
    cors,
  )
}
// POST /teams/voice/access {accessId,status}: staff approves or declines a room request.
async function reviewTeamVoiceAccess(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const b = await readJson(request)
  const accessId = positiveId(b.accessId, 'Valid room request required.')
  const status = b.status === 'approved' ? 'approved' : b.status === 'declined' ? 'declined' : ''
  if (!status) throw httpError(400, 'Choose approved or declined.')
  const row = await env.DB
    .prepare(
      `SELECT a.id,a.status,r.team_id,r.title,t.name team_name FROM maxi_team_voice_access a
       JOIN maxi_team_voice_rooms r ON r.id=a.room_id JOIN maxi_teams t ON t.id=r.team_id WHERE a.id=?`,
    )
    .bind(accessId)
    .first()
  if (!row) throw httpError(404, 'Room request not found.')
  const { role } = await teamAccess(env.DB, Number(row.team_id), s.employee_id)
  if (!TEAM_STAFF_ROLES.includes(role)) throw httpError(403, 'Only team staff can decide room access.')
  if (row.status !== 'pending') throw httpError(409, `This request was already ${row.status}.`)
  await env.DB
    .prepare(`UPDATE maxi_team_voice_access SET status=?,decided_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .bind(status, s.employee_id, accessId)
    .run()
  return json({ success: true, status }, 200, cors)
}

// ===== TEAM HUB + MAXI MART PULSE V2 =====
const teamHubSchemaReady = new WeakSet()
async function ensureTeamHubTables(db) {
  if (teamHubSchemaReady.has(db)) return
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_team_campaigns(id INTEGER PRIMARY KEY AUTOINCREMENT,team_id INTEGER NOT NULL,created_by INTEGER NOT NULL,title TEXT NOT NULL,goal TEXT NOT NULL DEFAULT '',instructions TEXT NOT NULL DEFAULT '',source_url TEXT NOT NULL DEFAULT '',deliverable TEXT NOT NULL DEFAULT '',deadline_at TEXT,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_team_milestones(id INTEGER PRIMARY KEY AUTOINCREMENT,team_id INTEGER NOT NULL,created_by INTEGER NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',lane TEXT NOT NULL DEFAULT 'building',target_date TEXT NOT NULL DEFAULT '',proof_url TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_team_events(id INTEGER PRIMARY KEY AUTOINCREMENT,team_id INTEGER NOT NULL,created_by INTEGER NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',event_type TEXT NOT NULL DEFAULT 'Other',starts_at TEXT NOT NULL,timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',event_url TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_team_follows(team_id INTEGER NOT NULL,employee_id INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(team_id,employee_id))`).run()
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_moderation_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor_employee_id INTEGER NOT NULL,action TEXT NOT NULL,target_type TEXT NOT NULL,target_id INTEGER NOT NULL,note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_team_campaigns_team ON maxi_team_campaigns(team_id,status,deadline_at,created_at)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_team_milestones_team ON maxi_team_milestones(team_id,status,lane,created_at)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_team_events_time ON maxi_team_events(status,starts_at,team_id)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_team_follows_employee ON maxi_team_follows(employee_id,created_at)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_moderation_audit_target ON maxi_moderation_audit(target_type,target_id,created_at)`).run()
  teamHubSchemaReady.add(db)
}
async function teamHubPermission(db, session, teamId) {
  const access = await teamAccess(db, teamId, session.employee_id)
  const platformRole = await portalRole(db, session)
  return {
    ...access,
    platformRole,
    canManage: TEAM_STAFF_ROLES.includes(access.role) || ['manager', 'admin', 'supervisor'].includes(platformRole),
  }
}
async function moderationAudit(db, actorId, action, targetType, targetId, note = '') {
  await ensureTeamHubTables(db)
  await db.prepare(`INSERT INTO maxi_moderation_audit(actor_employee_id,action,target_type,target_id,note,created_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)`)
    .bind(actorId, cleanText(action, 40), cleanText(targetType, 40), Number(targetId), cleanText(note, 240)).run()
}
function cleanOptionalHttps(value, label = 'Link') {
  const raw = String(value || '').trim()
  if (!raw) return ''
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password) throw 0
    return url.toString().slice(0, 700)
  } catch {
    throw httpError(400, `${label} must be a valid HTTPS link.`)
  }
}
function teamCampaignRow(row, permission) {
  return { id:Number(row.id),teamId:Number(row.team_id),title:row.title,goal:row.goal || '',instructions:row.instructions || '',sourceUrl:row.source_url || '',deliverable:row.deliverable || '',deadlineAt:row.deadline_at || null,status:row.status,authorName:row.author_name || '',canManage:Boolean(permission),createdAt:row.created_at }
}
async function listTeamCampaigns(request, url, env, cors) {
  const s = await requireSession(request, env); await ensureTeamsTables(env.DB); await ensureTeamHubTables(env.DB)
  const teamId = positiveId(url.searchParams.get('teamId'), 'Valid team required.')
  const permission = await teamHubPermission(env.DB, s, teamId)
  const rows = await env.DB.prepare(`SELECT c.*,e.display_name author_name FROM maxi_team_campaigns c JOIN employees e ON e.id=c.created_by WHERE c.team_id=? AND c.status='active' ORDER BY CASE WHEN c.deadline_at IS NULL THEN 1 ELSE 0 END,c.deadline_at ASC,c.created_at DESC LIMIT 100`).bind(teamId).all()
  return json({success:true,items:(rows.results || []).map(row => teamCampaignRow(row, permission.canManage))},200,cors)
}
async function createTeamCampaign(request, env, cors) {
  const s = await requireSession(request, env); await ensureTeamsTables(env.DB); await ensureTeamHubTables(env.DB); await securityRateLimit(request, env, 'team-campaign', 30, 3600)
  const b = await readJson(request), teamId = positiveId(b.teamId, 'Valid team required.'), permission = await teamHubPermission(env.DB, s, teamId)
  if (!permission.canManage) throw httpError(403,'Only team staff can create campaigns.')
  const title=cleanText(b.title,100,true),goal=cleanText(b.goal,300),instructions=cleanText(b.instructions,800),deliverable=cleanText(b.deliverable,200),sourceUrl=cleanOptionalHttps(b.sourceUrl,'Campaign link'),deadlineAt=String(b.deadlineAt || '').trim() || null
  if (deadlineAt && Number.isNaN(Date.parse(deadlineAt))) throw httpError(400,'Choose a valid campaign deadline.')
  const result=await env.DB.prepare(`INSERT INTO maxi_team_campaigns(team_id,created_by,title,goal,instructions,source_url,deliverable,deadline_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`).bind(teamId,s.employee_id,title,goal,instructions,sourceUrl,deliverable,deadlineAt).run()
  const id=Number(result.meta?.last_row_id || 0);await addActivity(env.DB,s.employee_id,'team_campaign',`opened a campaign for ${permission.team.name}.`)
  await notifyTeamFollowers(env,teamId,s.employee_id,'campaign',`${permission.team.name} opened a promotion`,title,'campaign',id)
  return json({success:true,id},201,cors)
}
async function archiveTeamCampaign(request, env, cors) {
  const s=await requireSession(request,env); await ensureTeamHubTables(env.DB); const b=await readJson(request),id=positiveId(b.id,'Valid campaign required.')
  const row=await env.DB.prepare(`SELECT team_id FROM maxi_team_campaigns WHERE id=? AND status='active'`).bind(id).first(); if(!row) throw httpError(404,'Campaign not found.')
  const permission=await teamHubPermission(env.DB,s,Number(row.team_id)); if(!permission.canManage) throw httpError(403,'Only team staff can remove campaigns.')
  await env.DB.prepare(`UPDATE maxi_team_campaigns SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(id).run(); await moderationAudit(env.DB,s.employee_id,'archive','campaign',id)
  return json({success:true},200,cors)
}
function teamMilestoneRow(row, permission) { return {id:Number(row.id),teamId:Number(row.team_id),title:row.title,description:row.description || '',lane:row.lane || 'building',targetDate:row.target_date || '',proofUrl:row.proof_url || '',authorName:row.author_name || '',canManage:Boolean(permission),createdAt:row.created_at} }
async function listTeamMilestones(request,url,env,cors){const s=await requireSession(request,env);await ensureTeamsTables(env.DB);await ensureTeamHubTables(env.DB);const teamId=positiveId(url.searchParams.get('teamId'),'Valid team required.'),permission=await teamHubPermission(env.DB,s,teamId);const rows=await env.DB.prepare(`SELECT m.*,e.display_name author_name FROM maxi_team_milestones m JOIN employees e ON e.id=m.created_by WHERE m.team_id=? AND m.status='active' ORDER BY CASE m.lane WHEN 'building' THEN 0 WHEN 'next' THEN 1 ELSE 2 END,m.created_at DESC`).bind(teamId).all();return json({success:true,items:(rows.results||[]).map(row=>teamMilestoneRow(row,permission.canManage))},200,cors)}
async function createTeamMilestone(request,env,cors){const s=await requireSession(request,env);await ensureTeamsTables(env.DB);await ensureTeamHubTables(env.DB);const b=await readJson(request),teamId=positiveId(b.teamId,'Valid team required.'),permission=await teamHubPermission(env.DB,s,teamId);if(!permission.canManage)throw httpError(403,'Only team staff can update progress.');const lane=['completed','building','next'].includes(String(b.lane))?String(b.lane):'building',title=cleanText(b.title,100,true),description=cleanText(b.description,500),targetDate=cleanText(b.targetDate,20),proofUrl=cleanOptionalHttps(b.proofUrl,'Proof link');const result=await env.DB.prepare(`INSERT INTO maxi_team_milestones(team_id,created_by,title,description,lane,target_date,proof_url,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`).bind(teamId,s.employee_id,title,description,lane,targetDate,proofUrl).run();await addActivity(env.DB,s.employee_id,'team_milestone',`updated progress for ${permission.team.name}.`);return json({success:true,id:Number(result.meta?.last_row_id||0)},201,cors)}
async function archiveTeamMilestone(request,env,cors){const s=await requireSession(request,env);await ensureTeamHubTables(env.DB);const b=await readJson(request),id=positiveId(b.id,'Valid milestone required.'),row=await env.DB.prepare(`SELECT team_id FROM maxi_team_milestones WHERE id=? AND status='active'`).bind(id).first();if(!row)throw httpError(404,'Milestone not found.');const permission=await teamHubPermission(env.DB,s,Number(row.team_id));if(!permission.canManage)throw httpError(403,'Only team staff can remove progress.');await env.DB.prepare(`UPDATE maxi_team_milestones SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(id).run();await moderationAudit(env.DB,s.employee_id,'archive','milestone',id);return json({success:true},200,cors)}
const TEAM_EVENT_TYPES=['Meeting','Campaign','Voice Room','Launch','Gaming','Premiere','Deadline','Community Event','Other']
function teamEventRow(row, viewerId, canManage){return {id:Number(row.id),teamId:Number(row.team_id),teamName:row.team_name||'',title:row.title,description:row.description||'',type:row.event_type||'Other',startsAt:row.starts_at,timezone:row.timezone||'America/Los_Angeles',eventUrl:row.event_url||'',authorName:row.author_name||'',mine:Number(row.created_by)===Number(viewerId),canManage:Boolean(canManage),createdAt:row.created_at}}
async function listTeamEvents(request,url,env,cors){const s=await requireSession(request,env);await ensureTeamsTables(env.DB);await ensureTeamHubTables(env.DB);const teamId=positiveId(url.searchParams.get('teamId'),'Valid team required.'),permission=await teamHubPermission(env.DB,s,teamId);const rows=await env.DB.prepare(`SELECT v.*,t.name team_name,e.display_name author_name FROM maxi_team_events v JOIN maxi_teams t ON t.id=v.team_id JOIN employees e ON e.id=v.created_by WHERE v.team_id=? AND v.status='active' AND v.starts_at>=datetime('now','-12 hours') ORDER BY v.starts_at ASC LIMIT 100`).bind(teamId).all();return json({success:true,items:(rows.results||[]).map(row=>teamEventRow(row,s.employee_id,permission.canManage))},200,cors)}
async function createTeamEvent(request,env,cors){const s=await requireSession(request,env);await ensureTeamsTables(env.DB);await ensureTeamHubTables(env.DB);await securityRateLimit(request,env,'team-event',20,3600);const b=await readJson(request),teamId=positiveId(b.teamId,'Valid team required.'),access=await teamAccess(env.DB,teamId,s.employee_id);const title=cleanText(b.title,100,true),description=cleanText(b.description,500),type=TEAM_EVENT_TYPES.includes(String(b.type))?String(b.type):'Other',startsAt=String(b.startsAt||'').trim(),timezone=cleanText(b.timezone||'America/Los_Angeles',50),eventUrl=cleanOptionalHttps(b.eventUrl,'Event link');if(!startsAt||Number.isNaN(Date.parse(startsAt)))throw httpError(400,'Choose a valid event date and time.');const result=await env.DB.prepare(`INSERT INTO maxi_team_events(team_id,created_by,title,description,event_type,starts_at,timezone,event_url,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`).bind(teamId,s.employee_id,title,description,type,startsAt,timezone,eventUrl).run();const id=Number(result.meta?.last_row_id||0);await addActivity(env.DB,s.employee_id,'team_event',`added ${title} to the team calendar.`);await notifyTeamFollowers(env,teamId,s.employee_id,'calendar',`${access.team.name} added an event`,`${title} · ${new Date(startsAt).toLocaleString()}`,'event',id);return json({success:true,id},201,cors)}
async function archiveTeamEvent(request,env,cors){const s=await requireSession(request,env);await ensureTeamHubTables(env.DB);const b=await readJson(request),id=positiveId(b.id,'Valid event required.'),row=await env.DB.prepare(`SELECT team_id FROM maxi_team_events WHERE id=? AND status='active'`).bind(id).first();if(!row)throw httpError(404,'Event not found.');const permission=await teamHubPermission(env.DB,s,Number(row.team_id));if(!permission.canManage)throw httpError(403,'Only team moderators, admins or the owner can remove events.');await env.DB.prepare(`UPDATE maxi_team_events SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(id).run();await moderationAudit(env.DB,s.employee_id,'archive','event',id);return json({success:true},200,cors)}
async function getTeamFollow(request,url,env,cors){const s=await requireSession(request,env);await ensureTeamHubTables(env.DB);const teamId=positiveId(url.searchParams.get('teamId'),'Valid team required.'),row=await env.DB.prepare(`SELECT 1 following FROM maxi_team_follows WHERE team_id=? AND employee_id=?`).bind(teamId,s.employee_id).first();return json({success:true,following:Boolean(row)},200,cors)}
async function toggleTeamFollow(request,env,cors){const s=await requireSession(request,env);await ensureTeamHubTables(env.DB);const b=await readJson(request),teamId=positiveId(b.teamId,'Valid team required.');const team=await env.DB.prepare(`SELECT id FROM maxi_teams WHERE id=? AND status='active'`).bind(teamId).first();if(!team)throw httpError(404,'Team not found.');const existing=await env.DB.prepare(`SELECT 1 following FROM maxi_team_follows WHERE team_id=? AND employee_id=?`).bind(teamId,s.employee_id).first();if(existing)await env.DB.prepare(`DELETE FROM maxi_team_follows WHERE team_id=? AND employee_id=?`).bind(teamId,s.employee_id).run();else await env.DB.prepare(`INSERT INTO maxi_team_follows(team_id,employee_id,created_at) VALUES(?,?,CURRENT_TIMESTAMP)`).bind(teamId,s.employee_id).run();return json({success:true,following:!existing},200,cors)}
async function archiveTeam(request,env,cors){const s=await requireSession(request,env);await ensureTeamsTables(env.DB);await ensureTeamHubTables(env.DB);const b=await readJson(request),teamId=positiveId(b.teamId,'Valid team required.'),permission=await teamHubPermission(env.DB,s,teamId);if(permission.role!=='owner'&&!['manager','admin'].includes(permission.platformRole))throw httpError(403,'Only the team owner or platform administration can archive this team.');await env.DB.prepare(`UPDATE maxi_teams SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(teamId).run();await moderationAudit(env.DB,s.employee_id,'archive','team',teamId,cleanText(b.note,240));return json({success:true,recoverable:true},200,cors)}
async function adminArchiveJob(request,env,cors){const s=await requireModerator(request,env);await ensureJobsTables(env.DB);await ensureTeamHubTables(env.DB);const b=await readJson(request),jobId=positiveId(b.jobId,'Valid job required.'),row=await env.DB.prepare(`SELECT id,status FROM maxi_jobs WHERE id=?`).bind(jobId).first();if(!row)throw httpError(404,'Job not found.');const archived=await env.DB.prepare(`UPDATE maxi_jobs SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE id=? AND NOT (compensation_type='MAXI BUCKS' AND status='in_progress')`).bind(jobId).run();if(!archived.meta.changes)throw httpError(409,'Resolve the reserved MAXI Bucks before archiving this job.');await moderationAudit(env.DB,s.employee_id,'archive','job',jobId,cleanText(b.note,240));return json({success:true,recoverable:true},200,cors)}
async function moderateUnacceptedJob(request,env,cors){
  const s=await requireModerator(request,env)
  await ensureJobsTables(env.DB)
  await ensureV23Tables(env.DB)
  await securityRateLimit(request,env,'job-moderate',30,3600)
  const b=await readJson(request)
  const jobId=positiveId(b.jobId,'Valid job required.')
  const action=['remove','refund_remove'].includes(String(b.action))?String(b.action):'remove'
  const reason=cleanText(b.reason,500,true)
  const job=await env.DB.prepare(`SELECT * FROM maxi_jobs WHERE id=?`).bind(jobId).first()
  if(!job)throw httpError(404,'Job not found.')
  const engaged=await env.DB.prepare(`SELECT id,status FROM maxi_job_applications WHERE job_id=? AND status IN ('accepted','submitted','completed') LIMIT 1`).bind(jobId).first()
  if(engaged)throw httpError(409,'This listing already has an accepted builder. Resolve it through the escrow desk instead.')
  if(String(job.status)==='archived')throw httpError(409,'This listing is already removed.')
  await env.DB.prepare(`INSERT INTO maxi_job_moderation_actions(job_id,actor_employee_id,action,reason,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)`).bind(jobId,s.employee_id,action,reason).run()
  await moderationAudit(env.DB,s.employee_id,action,'job',jobId,reason)
  if(action==='refund_remove'&&String(job.funding_status||'unfunded')==='funded'){
    const cfg=x402Config(env)
    const snap=await jobEscrowSnapshot(env,cfg,jobId)
    const response=await performRefund(env,cfg,cors,snap,s.employee_id)
    await env.DB.prepare(`UPDATE maxi_jobs SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(jobId).run()
    return response
  }
  const archived=await env.DB.prepare(`UPDATE maxi_jobs SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE id=? AND NOT (compensation_type='MAXI BUCKS' AND status='in_progress')`).bind(jobId).run()
  if(!archived.meta.changes)throw httpError(409,'Resolve the reserved MAXI Bucks before archiving this job.')
  return json({success:true,status:'archived',recoverable:true,refunded:false},200,cors)
}
async function maxiActivityPulse(request,env,cors){const s=await optionalSession(request,env),viewerId=Number(s?.employee_id||0);await ensureTeamsTables(env.DB);await ensureTeamHubTables(env.DB);await ensureJobsTables(env.DB);const [teams,jobs,campaigns,events,voice,updates]=await Promise.all([env.DB.prepare(`SELECT COUNT(DISTINCT team_id) n FROM (SELECT team_id FROM maxi_team_posts WHERE status='active' AND created_at>=datetime('now','-1 day') UNION ALL SELECT team_id FROM maxi_team_milestones WHERE status='active' AND created_at>=datetime('now','-1 day'))`).first(),env.DB.prepare(`SELECT COUNT(*) n FROM maxi_job_payment_intents WHERE status IN ('funded','released') AND created_at>=datetime('now','-7 days')`).first().catch(()=>({n:0})),env.DB.prepare(`SELECT COUNT(*) n FROM maxi_team_campaigns WHERE status='active' AND (deadline_at IS NULL OR deadline_at>=CURRENT_TIMESTAMP)`).first(),env.DB.prepare(`SELECT COUNT(*) n FROM maxi_team_events WHERE status='active' AND starts_at>=CURRENT_TIMESTAMP`).first(),env.DB.prepare(`SELECT COUNT(*) n FROM maxi_team_voice_rooms WHERE status='live'`).first(),env.DB.prepare(`SELECT COUNT(*) n FROM maxi_team_posts WHERE visibility='public' AND status='active' AND created_at>=datetime('now','-7 days')`).first()]);const rows=await env.DB.prepare(`SELECT v.*,t.name team_name,e.display_name author_name FROM maxi_team_events v JOIN maxi_teams t ON t.id=v.team_id JOIN employees e ON e.id=v.created_by WHERE v.status='active' AND t.status='active' AND v.starts_at>=CURRENT_TIMESTAMP ORDER BY v.starts_at ASC LIMIT 8`).all();return json({success:true,pulse:{teamsActiveToday:Number(teams?.n||0),jobsFundedThisWeek:Number(jobs?.n||0),activeCampaigns:Number(campaigns?.n||0),upcomingEvents:Number(events?.n||0),liveVoiceRooms:Number(voice?.n||0),updatesThisWeek:Number(updates?.n||0)},events:(rows.results||[]).map(row=>teamEventRow(row,viewerId,false))},200,cors)}

// ===== DEVICE NOTIFICATIONS + IN-APP ANNOUNCEMENT INBOX V2.1 =====
const notificationSchemaReady = new WeakSet()
async function ensureNotificationTables(db) {
  if (notificationSchemaReady.has(db)) return
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_push_devices(id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER NOT NULL,push_token TEXT NOT NULL UNIQUE,platform TEXT NOT NULL DEFAULT 'android',device_name TEXT NOT NULL DEFAULT '',timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  await addColumnIfMissing(db,'maxi_push_devices','timezone',"TEXT NOT NULL DEFAULT 'America/Los_Angeles'")
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_notification_preferences(employee_id INTEGER PRIMARY KEY,team_level TEXT NOT NULL DEFAULT 'important',jobs INTEGER NOT NULL DEFAULT 1,messages INTEGER NOT NULL DEFAULT 1,voice INTEGER NOT NULL DEFAULT 1,calendar INTEGER NOT NULL DEFAULT 1,campaigns INTEGER NOT NULL DEFAULT 1,quiet_hours INTEGER NOT NULL DEFAULT 0,quiet_start TEXT NOT NULL DEFAULT '22:00',quiet_end TEXT NOT NULL DEFAULT '08:00',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_notifications(id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER NOT NULL,notification_type TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,target_type TEXT NOT NULL DEFAULT '',target_id INTEGER,read_at TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_push_devices_employee ON maxi_push_devices(employee_id,status,updated_at)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_notifications_employee ON maxi_notifications(employee_id,read_at,created_at)`).run()
  notificationSchemaReady.add(db)
}
function notificationPrefs(row) {
  return { teamLevel: row?.team_level || 'important', jobs: row?.jobs !== 0, messages: row?.messages !== 0, voice: row?.voice !== 0, calendar: row?.calendar !== 0, campaigns: row?.campaigns !== 0, quietHours: row?.quiet_hours === 1, quietStart: row?.quiet_start || '22:00', quietEnd: row?.quiet_end || '08:00' }
}
async function listNotifications(request, env, cors) {
  const s = await requireSession(request, env); await ensureNotificationTables(env.DB)
  const unreadOnly=new URL(request.url).searchParams.get('unread')==='1'
  const [unread, desk, rows, prefs] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM maxi_notifications WHERE employee_id=? AND read_at IS NULL').bind(s.employee_id).first(),
    env.DB.prepare("SELECT COUNT(DISTINCT target_id) AS unread FROM maxi_notifications WHERE employee_id=? AND target_type='support_staff' AND read_at IS NULL").bind(s.employee_id).first(),
    env.DB.prepare(`SELECT * FROM maxi_notifications WHERE employee_id=?${unreadOnly?' AND read_at IS NULL':''} ORDER BY created_at DESC,id DESC LIMIT 100`).bind(s.employee_id).all(),
    env.DB.prepare(`SELECT * FROM maxi_notification_preferences WHERE employee_id=?`).bind(s.employee_id).first(),
  ])
  return json({ success: true, unreadCount:Number(unread.n), supportUnread:Number(desk.unread), preferences: notificationPrefs(prefs), items: (rows.results || []).map(x => ({ id:Number(x.id),type:x.notification_type,title:x.title,body:x.body,targetType:x.target_type||'',targetId:x.target_id==null?null:Number(x.target_id),readAt:x.read_at||null,createdAt:x.created_at })) }, 200, cors)
}
async function registerPushDevice(request, env, cors) {
  const s = await requireSession(request, env); await ensureNotificationTables(env.DB); const b = await readJson(request)
  const pushToken = cleanText(b.pushToken, 260, true)
  if (!/^ExponentPushToken\[[A-Za-z0-9_-]+\]$|^ExpoPushToken\[[A-Za-z0-9_-]+\]$/.test(pushToken)) throw httpError(400, 'Valid Expo push token required.')
  const platform = ['android','ios'].includes(String(b.platform)) ? String(b.platform) : 'android', deviceName = cleanText(b.deviceName, 80), timezone=cleanText(b.timezone||'America/Los_Angeles',60)
  await env.DB.prepare(`INSERT INTO maxi_push_devices(employee_id,push_token,platform,device_name,timezone,status,created_at,updated_at) VALUES(?,?,?,?,?,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(push_token) DO UPDATE SET employee_id=excluded.employee_id,platform=excluded.platform,device_name=excluded.device_name,timezone=excluded.timezone,status='active',updated_at=CURRENT_TIMESTAMP`).bind(s.employee_id,pushToken,platform,deviceName,timezone).run()
  await env.DB.prepare(`INSERT OR IGNORE INTO maxi_notification_preferences(employee_id) VALUES(?)`).bind(s.employee_id).run()
  return json({ success:true }, 200, cors)
}
async function saveNotificationPreferences(request, env, cors) {
  const s=await requireSession(request,env);await ensureNotificationTables(env.DB);const b=await readJson(request)
  if(!b||typeof b!=='object'||Array.isArray(b))throw httpError(400,'Check notification settings.')
  const columns={teamLevel:'team_level',jobs:'jobs',messages:'messages',voice:'voice',calendar:'calendar',campaigns:'campaigns',quietHours:'quiet_hours',quietStart:'quiet_start',quietEnd:'quiet_end'}
  const keys=Object.keys(columns).filter(k=>Object.hasOwn(b,k))
  if(!keys.length)throw httpError(400,'Choose a notification setting.')
  const values=keys.map(k=>{
    const v=b[k]
    if(k==='teamLevel'){
      if(['all','important','muted'].includes(v))return v
    }else if(k==='quietStart'||k==='quietEnd'){
      if(typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))return v
    }else if(typeof v==='boolean'||v===0||v===1)return Number(v)
    throw httpError(400,'Check notification settings and quiet hours.')
  })
  // Update only submitted, allowlisted columns, including on simultaneous partial saves.
  const names=keys.map(k=>columns[k])
  const row=await env.DB.prepare(`INSERT INTO maxi_notification_preferences(employee_id,${names.join(',')})
    VALUES(?,${names.map(()=>'?').join(',')}) ON CONFLICT(employee_id) DO UPDATE SET
    ${names.map(k=>k+'=excluded.'+k).join(',')},updated_at=CURRENT_TIMESTAMP RETURNING *`)
    .bind(s.employee_id,...values).first()
  return json({success:true,preferences:notificationPrefs(row)},200,cors)
}
async function readNotifications(request,env,cors){
  const s=await requireSession(request,env)
  await ensureNotificationTables(env.DB)
  const b=await readJson(request)
  // The community page sends {} and the account page sends {id:null} for all.
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>k!=='id'))throw httpError(400,'Invalid read request.')
  const all=b.id==null
  if(!all&&(!['number','string'].includes(typeof b.id)||!(/^[1-9][0-9]*$/.test(String(b.id)))||!Number.isSafeInteger(Number(b.id))))
    throw httpError(400,'Invalid notification ID.')
  await env.DB.prepare('UPDATE maxi_notifications SET read_at=CURRENT_TIMESTAMP WHERE employee_id=? AND read_at IS NULL'+(all?'':' AND id=?'))
    .bind(s.employee_id,...(all?[]:[Number(b.id)])).run()
  return json({success:true},200,cors)
}
function notificationAllowed(prefs,type){if(prefs.teamLevel==='muted'&&['team_update','campaign','calendar','voice','voice_live'].includes(type))return false;if(type==='voice'||type==='voice_live')return prefs.voice;if(type==='calendar')return prefs.calendar;if(type==='campaign')return prefs.campaigns;if(type==='message')return prefs.messages;if(type==='job')return prefs.jobs;return prefs.teamLevel==='all'||['moderation','payment','mention','team_request','floor_reply'].includes(type)}
async function sendExpoPush(messages){if(!messages.length)return;try{await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','Accept-Encoding':'gzip, deflate'},body:JSON.stringify(messages.slice(0,100))})}catch(error){console.warn('Push delivery failed',error?.message||error)}}
function inQuietHours(prefs,timezone){if(!prefs.quietHours)return false;try{const current=new Intl.DateTimeFormat('en-US',{timeZone:timezone||'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()),toMinutes=value=>{const [hour,minute]=String(value).split(':').map(Number);return hour*60+minute},now=toMinutes(current),start=toMinutes(prefs.quietStart),end=toMinutes(prefs.quietEnd);return start>end?now>=start||now<end:now>=start&&now<end}catch{return false}}
async function notifyEmployees(env,employeeIds,type,title,body,targetType='',targetId=null){await ensureNotificationTables(env.DB);const ids=[...new Set(employeeIds.map(Number).filter(Number.isInteger))];if(!ids.length)return;const pushes=[];for(const employeeId of ids){const prefRow=await env.DB.prepare(`SELECT * FROM maxi_notification_preferences WHERE employee_id=?`).bind(employeeId).first(),prefs=notificationPrefs(prefRow);if(!notificationAllowed(prefs,type))continue;await env.DB.prepare(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id,created_at) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP)`).bind(employeeId,cleanText(type,40),cleanText(title,100),cleanText(body,300),cleanText(targetType,40),targetId==null?null:Number(targetId)).run();const tokens=await env.DB.prepare(`SELECT push_token,timezone FROM maxi_push_devices WHERE employee_id=? AND status='active'`).bind(employeeId).all();for(const row of tokens.results||[]){if(inQuietHours(prefs,row.timezone))continue;pushes.push({to:row.push_token,title,body,sound:null,channelId:type==='job'||type==='payment'?'jobs-payments':'team-activity',data:{targetType,targetId,type}})}}await sendExpoPush(pushes)}
async function notifyMentions(env,actorId,text,targetType,targetId,skip=null){const handles=[...new Set([...String(text||'').matchAll(/@([a-zA-Z0-9_]{3,20})/g)].map(match=>match[1].toLowerCase()))].slice(0,10);if(!handles.length)return;const recipients=[];for(const handle of handles){const row=await env.DB.prepare(`SELECT id FROM employees WHERE lower(app_username)=? LIMIT 1`).bind(handle).first();if(row?.id&&Number(row.id)!==Number(actorId)&&row.id!==skip&&!(targetType==='post'&&await blocked(env.DB,actorId,row.id)))recipients.push(Number(row.id))}const actor=await env.DB.prepare(`SELECT display_name FROM employees WHERE id=?`).bind(actorId).first();await notifyEmployees(env,recipients,'mention',`${actor?.display_name||'A builder'} mentioned you`,String(text||'').slice(0,180),targetType,targetId)}
async function notifyTeamFollowers(env,teamId,actorId,type,title,body,targetType,targetId){await ensureTeamHubTables(env.DB);await ensureNotificationTables(env.DB);const rows=await env.DB.prepare(`SELECT employee_id FROM maxi_team_members WHERE team_id=? UNION SELECT employee_id FROM maxi_team_follows WHERE team_id=? UNION SELECT owner_employee_id employee_id FROM maxi_teams WHERE id=?`).bind(teamId,teamId,teamId).all();await notifyEmployees(env,(rows.results||[]).map(x=>Number(x.employee_id)).filter(id=>id!==Number(actorId)),type,title,body,targetType,targetId)}

// GET /wallet/tx-status?signature= : whether a transaction (e.g. the WALLET CHECK memo) landed, via the Worker's RPC.
async function walletTxStatus(request, url, env, cors) {
  await requireSession(request, env)
  await securityRateLimit(request, env, 'wallet-tx-status', 240, 3600)
  const signature = String(url.searchParams.get('signature') || '').trim()
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) throw httpError(400, 'A transaction signature is required.')
  const cfg = x402Config(env)
  const statuses = await x402Rpc(cfg, 'getSignatureStatuses', [[signature], { searchTransactionHistory: true }])
  const status = statuses?.value?.[0] || null
  return json(
    {
      success: true,
      found: Boolean(status),
      confirmationStatus: status?.confirmationStatus || null,
      err: status?.err || null,
      network: cfg.network.key,
      explorerUrl: x402ExplorerUrl(cfg, signature),
    },
    200,
    cors,
  )
}

// Sends a transaction the user's wallet signed (sign only). Wallets on the older Mobile Wallet Adapter protocol (MWA
// 1.x; Phantom still speaks it) must support signing but only MAY support "sign and send", and in the field one simply
// ignored it (the wallet opened and showed nothing). So the app asks every wallet that can to sign only, and the Worker
// sends the signed bytes to Solana through its own RPC. The Worker never signs anything here: it relays the user's own
// fully signed transaction and returns its signature, or a readable reason when Solana's preflight refuses it.
async function walletSendTransaction(request, env, cors) {
  await requireSession(request, env)
  await securityRateLimit(request, env, 'wallet-send', 60, 3600)
  const body = await readJson(request)
  const wire = String(body.transaction || '').trim()
  if (!wire || wire.length > 1800) throw httpError(400, 'A signed transaction is required.')
  let tx
  try {
    tx = decodeSolanaWireTransaction(wire)
  } catch (error) {
    throw httpError(400, `That is not a valid Solana transaction (${error.message}). Nothing was sent.`)
  }
  if (
    tx.signatures.length !== tx.header.numRequiredSignatures ||
    tx.signatures.some((sig) => sig.every((byte) => byte === 0))
  )
    throw httpError(400, 'The wallet did not sign every required part of this transaction. Nothing was sent.')
  const cfg = x402Config(env)
  const signature = base58Encode(tx.signatures[0])
  const refused = (status, reasonCode, message) => {
    const e = httpError(status, message)
    e.extra = { reasonCode, signature }
    return e
  }
  const response = await fetch(cfg.rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'maxi-wallet-send',
      method: 'sendTransaction',
      // Preflight on, so a transaction that would fail is refused with a reason instead of burning a fee. No
      // maxRetries: the RPC keeps re-sending until the blockhash expires.
      params: [wire, { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' }],
    }),
  }).catch(() => null)
  if (!response || !response.ok)
    throw refused(502, 'rpc_unavailable', 'Could not reach Solana just now. Nothing was sent; try again.')
  const data = await response.json().catch(() => ({}))
  if (data.error) {
    const detail = `${data.error.message || ''} ${JSON.stringify(data.error.data?.err ?? '')} ${(data.error.data?.logs || []).join(' ')}`
    if (!/already been processed|AlreadyProcessed/i.test(detail)) {
      if (/no record of a prior credit|InsufficientFundsForFee|insufficient lamports|AccountNotFound/i.test(detail))
        throw refused(
          402,
          'no_sol',
          'Your wallet has no SOL for the Solana network fee (about 0.00001 SOL). Add a little SOL to this wallet and try again. Nothing was sent.',
        )
      if (/insufficient funds/i.test(detail))
        throw refused(402, 'insufficient_funds', 'Your wallet does not hold enough USDC for this payment. Nothing was sent.')
      if (/Blockhash not found|BlockhashNotFound|block height exceeded/i.test(detail))
        throw refused(409, 'expired', 'The transaction expired before it reached Solana. Try again. Nothing was sent.')
      if (/signature verification fail|SignatureFailure/i.test(detail))
        throw refused(
          400,
          'bad_signature',
          "The wallet's signature did not verify. Nothing was sent. Try again; if it repeats, share the WALLET LOG.",
        )
      throw refused(
        502,
        'send_failed',
        `Solana refused the transaction (${String(data.error.message || 'unknown error').slice(0, 160)}). Nothing was sent.`,
      )
    }
  }
  const sent = typeof data.result === 'string' && data.result ? data.result : signature
  return json(
    { success: true, signature: sent, network: cfg.network.key, explorerUrl: x402ExplorerUrl(cfg, sent) },
    200,
    cors,
  )
}

// ===== STUPID MF HOLDER POST BOOSTS =====
// Five free boosts per calendar month (America/Los_Angeles, like shift days) per holder wallet; each lasts exactly 24 h.
const BOOSTS_PER_MONTH = 5
const BOOST_DURATION_MS = 24 * 60 * 60 * 1000
const BOOST_TARGETS = ['job', 'service', 'team_update']
let boostSchemaReady = false
async function ensureBoostTables(db) {
  if (boostSchemaReady) return
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS holder_post_boosts (id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER NOT NULL,wallet_address TEXT NOT NULL,month_key TEXT NOT NULL,monthly_allowance INTEGER NOT NULL DEFAULT 5,target_type TEXT NOT NULL,target_id INTEGER NOT NULL,nft_mint TEXT NOT NULL,activated_at TEXT NOT NULL,expires_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_holder_boosts_month ON holder_post_boosts(employee_id,month_key)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_holder_boosts_target ON holder_post_boosts(target_type,target_id,expires_at)`).run()
  boostSchemaReady = true
}
function boostMonthKey() {
  return pacificDate().slice(0, 7)
}
function nextBoostReset(monthKey) {
  const [y, m] = monthKey.split('-').map(Number)
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
}
async function boostState(db, s) {
  await ensureBoostTables(db)
  const monthKey = boostMonthKey()
  const used = await db
    .prepare('SELECT COUNT(*) n FROM holder_post_boosts WHERE employee_id=? AND month_key=?')
    .bind(s.employee_id, monthKey)
    .first()
  const active = await db
    .prepare(
      `SELECT b.*,CASE b.target_type WHEN 'offer' THEN (SELECT title FROM maxi_offer_topics WHERE id=c.context_id)
        WHEN 'job' THEN (SELECT title FROM maxi_jobs WHERE id=b.target_id) WHEN 'service' THEN (SELECT title FROM maxi_services WHERE id=b.target_id) ELSE (SELECT substr(body,1,80) FROM maxi_team_posts WHERE id=b.target_id) END target_label
       FROM holder_post_boosts b WHERE b.employee_id=? AND b.expires_at>? ORDER BY b.expires_at ASC`,
    )
    .bind(s.employee_id, nowIso())
    .all()
  const usedCount = Number(used?.n || 0)
  return {
    eligible: s.account_type === 'nft_holder',
    monthKey,
    allowance: BOOSTS_PER_MONTH,
    used: usedCount,
    remaining: Math.max(0, BOOSTS_PER_MONTH - usedCount),
    resetsOn: nextBoostReset(monthKey),
    resetTimeZone: 'America/Los_Angeles',
    durationHours: 24,
    active: (active.results || []).map((x) => ({
      id: Number(x.id),
      targetType: x.target_type,
      targetId: Number(x.target_id),
      targetLabel: x.target_label || '',
      activatedAt: x.activated_at,
      expiresAt: x.expires_at,
    })),
  }
}
// GET /boosts/me
async function getMyBoosts(request, env, cors) {
  const s = await requireSession(request, env)
  return json({ success: true, boosts: await boostState(env.DB, s) }, 200, cors)
}
// POST /boosts/activate {targetType: job|service|team_update, targetId}
async function activateBoost(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureBoostTables(env.DB)
  await ensureTeamsTables(env.DB)
  await securityRateLimit(request, env, 'boost-activate', 20, 3600)
  const b = await readJson(request)
  const targetType = BOOST_TARGETS.includes(String(b.targetType)) ? String(b.targetType) : ''
  if (!targetType) throw httpError(400, 'Boost a job listing, a service listing or a team update.')
  const targetId = positiveId(b.targetId, 'Valid post required.')
  if (s.account_type !== 'nft_holder') throw httpError(403, 'Post boosts are a Stupid MF holder perk.')
  let target = null
  if (targetType === 'job')
    target = await env.DB.prepare(`SELECT id FROM maxi_jobs WHERE id=? AND employee_id=? AND status='open'`).bind(targetId, s.employee_id).first()
  else if (targetType === 'service')
    target = await env.DB
      .prepare(`SELECT id FROM maxi_services WHERE id=? AND employee_id=? AND status='active'`)
      .bind(targetId, s.employee_id)
      .first()
  else
    target = await env.DB
      .prepare(`SELECT id FROM maxi_team_posts WHERE id=? AND author_employee_id=? AND visibility='public' AND status='active'`)
      .bind(targetId, s.employee_id)
      .first()
  if (!target) throw httpError(404, 'You can only boost your own open job, active service or public team update.')
  // Ownership is checked on-chain at the moment of activation, not taken from the profile.
  const employee = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  const owned = await ownedNfts(s.wallet_address, env.HELIUS_API_KEY)
  const mint = (owned.find((nft) => nft.mint === employee?.primary_nft_mint) || owned[0])?.mint || ''
  if (!mint) throw httpError(403, 'No Stupid MF is in this wallet right now, so post boosts are paused.')
  const monthKey = boostMonthKey()
  const activatedAt = nowIso()
  const expiresAt = new Date(Date.parse(activatedAt) + BOOST_DURATION_MS).toISOString()
  // One statement = one atomic check-and-insert: never more than five per month, never two live boosts on one post.
  const inserted = await env.DB
    .prepare(
      `INSERT INTO holder_post_boosts(employee_id,wallet_address,month_key,monthly_allowance,target_type,target_id,nft_mint,activated_at,expires_at)
       SELECT ?,?,?,?,?,?,?,?,?
       WHERE (SELECT COUNT(*) FROM holder_post_boosts WHERE employee_id=? AND month_key=?) < ?
         AND NOT EXISTS (SELECT 1 FROM holder_post_boosts WHERE target_type=? AND target_id=? AND expires_at>?)`,
    )
    .bind(
      s.employee_id,
      s.wallet_address,
      monthKey,
      BOOSTS_PER_MONTH,
      targetType,
      targetId,
      mint,
      activatedAt,
      expiresAt,
      s.employee_id,
      monthKey,
      BOOSTS_PER_MONTH,
      targetType,
      targetId,
      activatedAt,
    )
    .run()
  if (!Number(inserted.meta?.changes || 0)) {
    const live = await env.DB
      .prepare('SELECT expires_at FROM holder_post_boosts WHERE target_type=? AND target_id=? AND expires_at>?')
      .bind(targetType, targetId, activatedAt)
      .first()
    if (live) throw httpError(409, 'This post is already boosted.')
    throw httpError(409, `All ${BOOSTS_PER_MONTH} boosts for this month are used. They reset on ${nextBoostReset(monthKey)}.`)
  }
  return json({ success: true, expiresAt, boosts: await boostState(env.DB, s) }, 201, cors)
}
function teamRow(row, origin = '') {
  return {
    id: Number(row.id),
    name: row.name,
    bio: row.bio || '',
    xUsername: row.x_username || '',
    websiteUrl: row.website_url || '',
    startedOn: row.started_on || '',
    focus: row.focus || 'Community',
    stage: row.stage || 'Building',
    ticker: row.ticker || '',
    tokenNetwork: row.token_network || '',
    tokenMint: row.token_mint || '',
    tokenVerified: Boolean(row.token_verified),
    maxiVerified: Boolean(row.maxi_verified),
    watching: Boolean(row.watching),
    watcherCount: Number(row.watcher_count || 0),
    seeking: String(row.seeking || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    logoUrl: Boolean(row.has_logo) && origin ? `${origin}/teams/logo?teamId=${Number(row.id)}` : '',
    status: row.status || 'active',
    ownerName: row.owner_name || '',
    ownerIsHolder: row.owner_account_type === 'nft_holder',
    pendingRequests: TEAM_MANAGEMENT_ROLES.includes(row.my_role) ? Number(row.pending_requests || 0) : 0,
    requested: Boolean(row.requested),
    joined: Boolean(row.joined),
    memberCount: Number(row.member_count || 0),
    myRole: row.my_role || '',
    isOwner: row.my_role === 'owner',
    myRequestType: row.my_request_type || '',
    myRequestStatus: row.my_request_status || '',
    alphaCount: row.my_role ? Number(row.alpha_count || 0) : 0,
    updateCount: Number(row.update_count || 0),
    latestUpdate: row.latest_update || '',
    boostedUntil: row.boosted_until || null,
  }
}
async function listTeams(request, env, cors) {
  const session = await optionalSession(request, env)
  const viewerId = Number(session?.employee_id || 0)
  await ensureTeamsTables(env.DB)
  await ensureV23Tables(env.DB)
  await ensureBoostTables(env.DB)
  const rows = await env.DB.prepare(
    `SELECT t.*,e.display_name owner_name,COALESCE(e.account_type,'nft_holder') owner_account_type,
      EXISTS(SELECT 1 FROM maxi_team_logos l WHERE l.team_id=t.id) has_logo,
      (SELECT COUNT(*) FROM maxi_team_join_requests r WHERE r.team_id=t.id AND r.status='pending') pending_requests,
      (SELECT COUNT(*) FROM maxi_team_join_requests r WHERE r.team_id=t.id AND r.employee_id=? AND r.status='pending') requested,
      (SELECT COUNT(*) FROM maxi_team_members m WHERE m.team_id=t.id AND m.employee_id=?) joined,
      (SELECT COUNT(*) FROM maxi_team_members m WHERE m.team_id=t.id) member_count,
      CASE WHEN t.owner_employee_id=? THEN 'owner' ELSE (SELECT role FROM maxi_team_members m WHERE m.team_id=t.id AND m.employee_id=?) END my_role,
      (SELECT request_type FROM maxi_team_join_requests r WHERE r.team_id=t.id AND r.employee_id=?) my_request_type,
      (SELECT status FROM maxi_team_join_requests r WHERE r.team_id=t.id AND r.employee_id=?) my_request_status,
      (SELECT COUNT(*) FROM maxi_team_members m WHERE m.team_id=t.id AND m.role='alpha') alpha_count,
      (SELECT COUNT(*) FROM maxi_team_posts p WHERE p.team_id=t.id AND p.visibility='public' AND p.status='active') update_count,
      (SELECT substr(p.body,1,160) FROM maxi_team_posts p WHERE p.team_id=t.id AND p.visibility='public' AND p.status='active' ORDER BY p.created_at DESC LIMIT 1) latest_update,
      (SELECT MAX(b.expires_at) FROM holder_post_boosts b JOIN maxi_team_posts p ON p.id=b.target_id WHERE b.target_type='team_update' AND p.team_id=t.id AND p.status='active' AND b.expires_at>?) boosted_until
      ,EXISTS(SELECT 1 FROM maxi_team_watchlist w WHERE w.team_id=t.id AND w.employee_id=?) watching
      ,(SELECT COUNT(*) FROM maxi_team_watchlist w WHERE w.team_id=t.id) watcher_count
      FROM maxi_teams t JOIN employees e ON e.id=t.owner_employee_id
      WHERE t.status='active' ORDER BY CASE WHEN boosted_until IS NULL THEN 1 ELSE 0 END, t.created_at DESC LIMIT 100`,
  )
    .bind(
      viewerId,
      viewerId,
      viewerId,
      viewerId,
      viewerId,
      viewerId,
      nowIso(),
      viewerId,
    )
    .all()
  const origin = new URL(request.url).origin
  return json({ success: true, items: (rows.results || []).map((row) => teamRow(row, origin)) }, 200, cors)
}
const TEAM_STAGES = ['Idea', 'Building', 'Live', 'Growing']
const TEAM_NEEDS = ['Workers', 'Creators', 'Moderators', 'Partners', 'Feedback', 'Community']
function cleanTeamNeeds(value) {
  const items = Array.isArray(value) ? value : String(value || '').split(',')
  return [...new Set(items.map((item) => cleanText(item, 24)).filter((item) => TEAM_NEEDS.includes(item)))].slice(0, 4)
}
function cleanTeamLogo(value) {
  const raw = String(value || '').trim()
  if (!raw) return null
  const match = raw.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) throw httpError(400, 'Team logo must be a JPG, PNG or WEBP image.')
  const mimeType = `image/${match[1]}`
  const dataBase64 = match[2]
  let bytes
  try {
    bytes = base64Decode(dataBase64)
  } catch {
    throw httpError(400, 'Team logo could not be read.')
  }
  if (!bytes.length || bytes.length > 180000)
    throw httpError(413, 'Team logo is too large. Choose a simpler image and try again.')
  return { mimeType, dataBase64 }
}
async function saveTeamLogo(db, teamId, logo) {
  if (!logo) return
  await db
    .prepare(
      `INSERT INTO maxi_team_logos(team_id,mime_type,data_base64,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP)
       ON CONFLICT(team_id) DO UPDATE SET mime_type=excluded.mime_type,data_base64=excluded.data_base64,updated_at=CURRENT_TIMESTAMP`,
    )
    .bind(teamId, logo.mimeType, logo.dataBase64)
    .run()
}
async function getTeamLogo(request, url, env, cors) {
  await ensureTeamsTables(env.DB)
  const teamId = Number(url.searchParams.get('teamId') || 0)
  if (!teamId) throw httpError(400, 'Team is required.')
  const row = await env.DB.prepare(`SELECT mime_type,data_base64 FROM maxi_team_logos WHERE team_id=?`).bind(teamId).first()
  if (!row) throw httpError(404, 'Team logo not found.')
  return new Response(base64Decode(row.data_base64), {
    status: 200,
    headers: {
      'Content-Type': row.mime_type,
      'Cache-Control': 'public, max-age=3600',
      ...cors,
    },
  })
}
async function updateTeamLogo(request, env, cors) {
  const session = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  await securityRateLimit(request, env, 'team-logo', 12, 3600)
  const body = await readJson(request)
  const teamId = Number(body.teamId || 0)
  const team = await env.DB.prepare(`SELECT owner_employee_id FROM maxi_teams WHERE id=? AND status='active'`).bind(teamId).first()
  if (!team || Number(team.owner_employee_id) !== Number(session.employee_id))
    throw httpError(403, 'Only the team owner can change its logo.')
  const logo = cleanTeamLogo(body.logoDataUrl)
  if (!logo) throw httpError(400, 'Choose a team logo first.')
  await saveTeamLogo(env.DB, teamId, logo)
  return json({ success: true }, 200, cors)
}
async function createTeam(request, env, cors) {
  const session = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  await ensureV23Tables(env.DB)
  await securityRateLimit(request, env, 'team-create', 4, 3600)
  const b = await readJson(request)
  const name = cleanText(b.name, 60, true)
  const bio = cleanText(b.bio, 500, true)
  const xUsername = cleanText(b.xUsername, 50)
  const websiteUrl = cleanText(b.websiteUrl, 300)
  const startedOn = cleanText(b.startedOn, 20)
  const stage = TEAM_STAGES.includes(String(b.stage)) ? String(b.stage) : 'Building'
  const seeking = cleanTeamNeeds(b.seeking)
  const logo = cleanTeamLogo(b.logoDataUrl)
  const focus = ['Creative', 'Community', 'Tech', 'Gaming', 'Other'].includes(String(b.focus))
    ? String(b.focus)
    : 'Community'
  const ticker = String(b.ticker || '')
    .trim()
    .replace(/^\$/, '')
    .toUpperCase()
  const tokenNetwork = ['solana', 'base', 'ethereum', 'other'].includes(String(b.tokenNetwork || '').toLowerCase())
    ? String(b.tokenNetwork).toLowerCase()
    : ''
  const tokenMint = cleanText(b.tokenMint, 120)
  if (ticker && !/^[A-Z0-9]{1,12}$/.test(ticker)) throw httpError(400, 'Ticker must be 1–12 letters or numbers.')
  // Treat rapid repeated taps / network retries as the same intent instead of creating duplicates.
  const existing = await env.DB.prepare(
    `SELECT id FROM maxi_teams WHERE owner_employee_id=? AND status='active' AND lower(trim(name))=lower(trim(?)) ORDER BY id DESC LIMIT 1`,
  )
    .bind(session.employee_id, name)
    .first()
  if (existing?.id) return json({ success: true, id: Number(existing.id), duplicatePrevented: true }, 200, cors)
  const created = await env.DB.prepare(
    `INSERT INTO maxi_teams(owner_employee_id,name,bio,x_username,website_url,started_on,focus,stage,seeking,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,'active',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(session.employee_id, name, bio, xUsername, websiteUrl, startedOn, focus, stage, seeking.join(','))
    .run()
  const teamId = Number(created.meta?.last_row_id || 0)
  if (teamId && (ticker || tokenNetwork || tokenMint))
    await env.DB
      .prepare(`UPDATE maxi_teams SET ticker=?,token_network=?,token_mint=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(ticker, tokenNetwork, tokenMint, teamId)
      .run()
  if (teamId && logo) await saveTeamLogo(env.DB, teamId, logo)
  if (teamId)
    await env.DB.prepare(
      `INSERT OR IGNORE INTO maxi_team_members(team_id,employee_id,role,joined_at) VALUES(?,?, 'owner',CURRENT_TIMESTAMP)`,
    )
      .bind(teamId, session.employee_id)
      .run()
  await addActivity(env.DB, session.employee_id, 'team_create', `created the ${name} team.`)
  return json({ success: true, id: teamId }, 201, cors)
}
async function requestTeamJoin(request, env, cors) {
  const session = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  await securityRateLimit(request, env, 'team-join', 20, 3600)
  const b = await readJson(request)
  const teamId = positiveId(b.teamId, 'Valid team required.')
  const note = cleanText(b.note, 400)
  const requestType = String(b.requestType || 'team_member') === 'alpha_access' ? 'alpha_access' : 'team_member'
  const team = await env.DB.prepare(`SELECT id,name,owner_employee_id,status FROM maxi_teams WHERE id=?`)
    .bind(teamId)
    .first()
  await env.DB.prepare(socialTable).run()
  if (!team || team.status !== 'active' || await blocked(env.DB,team.owner_employee_id,session.employee_id)) throw httpError(404, 'This team is not accepting requests.')
  if (Number(team.owner_employee_id) === Number(session.employee_id)) throw httpError(409, 'You already run this team.')
  const member = await env.DB
    .prepare('SELECT role FROM maxi_team_members WHERE team_id=? AND employee_id=?')
    .bind(teamId, session.employee_id)
    .first()
  if (member && (member.role !== 'alpha' || requestType === 'alpha_access'))
    throw httpError(409, requestType === 'alpha_access' ? 'You already have access to this team’s Alpha Room.' : 'You are already on this team.')
  // One request row per person per team: a decided request can be re-opened (for example alpha -> member).
  const saved = await env.DB.prepare(
    `INSERT INTO maxi_team_join_requests(team_id,employee_id,note,status,request_type,created_at,updated_at) VALUES(?,?,?,'pending',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
     ON CONFLICT(team_id,employee_id) DO UPDATE SET note=excluded.note,request_type=excluded.request_type,status='pending',updated_at=CURRENT_TIMESTAMP
     WHERE maxi_team_join_requests.status<>'pending'`,
  )
    .bind(teamId, session.employee_id, note, requestType)
    .run()
  if (!Number(saved.meta?.changes || 0)) throw httpError(409, 'You already have a pending request for this team.')
  await addActivity(
    env.DB,
    session.employee_id,
    'team_request',
    requestType === 'alpha_access' ? `requested Alpha Room access for ${team.name}.` : `requested to join ${team.name}.`,
  )
  const applicant = await env.DB.prepare(`SELECT display_name FROM employees WHERE id=?`).bind(session.employee_id).first()
  await notifyEmployees(
    env,
    [Number(team.owner_employee_id)],
    'team_request',
    `${applicant?.display_name || 'A builder'} requested team access`,
    requestType === 'alpha_access' ? `Alpha Room request for ${team.name}.` : `Join request for ${team.name}.`,
    'team',
    teamId,
  )
  return json({ success: true, status: 'pending', requestType }, 201, cors)
}
async function listTeamRequests(request, env, cors) {
  const session = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const rows = await env.DB.prepare(
    `SELECT r.id,r.team_id,r.employee_id,r.note,r.status,r.created_at,COALESCE(r.request_type,'team_member') request_type,t.name team_name,e.display_name applicant_name,e.x_username applicant_x,
      COALESCE(e.primary_intent,'') applicant_intent,COALESCE(e.account_type,'nft_holder') applicant_account_type
      FROM maxi_team_join_requests r JOIN maxi_teams t ON t.id=r.team_id JOIN employees e ON e.id=r.employee_id
      WHERE (t.owner_employee_id=? OR EXISTS(SELECT 1 FROM maxi_team_members m WHERE m.team_id=t.id AND m.employee_id=? AND m.role='admin'))
        AND r.status='pending' ORDER BY r.created_at DESC LIMIT 100`,
  )
    .bind(session.employee_id, session.employee_id)
    .all()
  return json(
    {
      success: true,
      items: (rows.results || []).map((row) => ({
        id: Number(row.id),
        teamId: Number(row.team_id),
        teamName: row.team_name || '',
        applicantName: row.applicant_name || '',
        applicantX: row.applicant_x || '',
        applicantIntent: row.applicant_intent || '',
        applicantIsHolder: row.applicant_account_type === 'nft_holder',
        requestType: row.request_type || 'team_member',
        note: row.note || '',
        createdAt: row.created_at || '',
      })),
    },
    200,
    cors,
  )
}
async function reviewTeamRequest(request, env, cors) {
  const session = await requireSession(request, env)
  await ensureTeamsTables(env.DB)
  const b = await readJson(request)
  const requestId = positiveId(b.requestId, 'Valid team request required.')
  const status = b.status === 'accepted' ? 'accepted' : b.status === 'declined' ? 'declined' : ''
  if (!status) throw httpError(400, 'Choose accepted or declined.')
  // Only this team's owner or an assigned Admin can decide; Maxi Mart is never the global approver.
  const requestRow = await env.DB.prepare(
    `SELECT r.id,r.team_id,r.employee_id,r.status,COALESCE(r.request_type,'team_member') request_type,t.name,t.owner_employee_id
     FROM maxi_team_join_requests r JOIN maxi_teams t ON t.id=r.team_id WHERE r.id=?`,
  )
    .bind(requestId)
    .first()
  if (!requestRow) throw httpError(404, 'Team request not found.')
  const reviewer = await teamAccess(env.DB, Number(requestRow.team_id), session.employee_id)
  if (!TEAM_MANAGEMENT_ROLES.includes(reviewer.role)) throw httpError(404, 'Team request not found.')
  if (requestRow.status !== 'pending') throw httpError(409, `This request was already ${requestRow.status}.`)
  await env.DB.prepare(socialTable).run()
  const noContact=await blocked(env.DB,session.employee_id,requestRow.employee_id) ||
    (Number(session.employee_id)!==Number(requestRow.owner_employee_id) && await blocked(env.DB,requestRow.owner_employee_id,requestRow.employee_id))
  if(noContact && status==='accepted')throw httpError(409,'This request is no longer available.')
  const decision=await env.DB.prepare(`UPDATE maxi_team_join_requests SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'`)
    .bind(status, requestId)
    .run()
  if(!decision.meta.changes)throw httpError(409,'This request has already been reviewed.')
  const role = requestRow.request_type === 'alpha_access' ? 'alpha' : 'member'
  if (status === 'accepted')
    await env.DB.prepare(
      `INSERT INTO maxi_team_members(team_id,employee_id,role,joined_at) VALUES(?,?,?,CURRENT_TIMESTAMP)
       ON CONFLICT(team_id,employee_id) DO UPDATE SET role=CASE WHEN maxi_team_members.role IN ('owner','member') THEN maxi_team_members.role ELSE excluded.role END`,
    )
      .bind(requestRow.team_id, requestRow.employee_id, role)
      .run()
  await addActivity(env.DB, session.employee_id, 'team_request_review', `${status} a request for ${requestRow.name}.`)
  if(noContact)return json({success:true,status,role:null},200,cors)
  // Tell the requester in their inbox (a team thread with the owner).
  try {
    await ensureJobsTables(env.DB)
    const thread = await ensureConversation(env.DB, session.employee_id, requestRow.employee_id, 'team', requestRow.team_id)
    const what = requestRow.request_type === 'alpha_access' ? `Alpha Room access for ${requestRow.name}` : `joining ${requestRow.name}`
    const text =
      status === 'accepted'
        ? `Approved: ${what}. Open Teams / ${requestRow.name} to see ${role === 'alpha' ? 'the Alpha Room' : 'the team space'}.`
        : `Your request for ${what} was declined by the team owner.`
    if (thread?.id) await appendConversationMessage(env.DB, thread.id, session.employee_id, text)
  } catch (error) {
    console.warn('team decision message failed', error?.message || error)
  }
  return json({ success: true, status, role: status === 'accepted' ? role : null }, 200, cors)
}
async function refreshBuilderReward(db, employeeId) {
  await ensureMarketplaceAccounts(db)
  const employee = await db.prepare(`SELECT account_type FROM employees WHERE id=?`).bind(employeeId).first()
  if (employee?.account_type !== 'builder') return null
  const completed = await db
    .prepare(`SELECT COUNT(*) count FROM maxi_job_applications WHERE employee_id=? AND status='verified_paid'`)
    .bind(employeeId)
    .first()
  const funded = await db
    .prepare(`SELECT COUNT(*) count FROM maxi_jobs WHERE employee_id=? AND status='verified_paid'`)
    .bind(employeeId)
    .first()
  const total = Number(completed?.count || 0) + Number(funded?.count || 0)
  const status = total >= 10 ? 'qualified_review' : 'in_progress'
  await db
    .prepare(
      `INSERT INTO builder_reward_progress(employee_id,verified_paid_jobs,qualified_at,reward_status,updated_at)
       VALUES(?,?,CASE WHEN ?>=10 THEN CURRENT_TIMESTAMP ELSE NULL END,?,CURRENT_TIMESTAMP)
       ON CONFLICT(employee_id) DO UPDATE SET
         verified_paid_jobs=excluded.verified_paid_jobs,
         qualified_at=CASE WHEN excluded.verified_paid_jobs>=10 AND builder_reward_progress.qualified_at IS NULL THEN CURRENT_TIMESTAMP ELSE builder_reward_progress.qualified_at END,
         reward_status=CASE WHEN builder_reward_progress.reward_status IN ('approved','fulfilled') THEN builder_reward_progress.reward_status ELSE excluded.reward_status END,
         updated_at=CURRENT_TIMESTAMP`,
    )
    .bind(employeeId, total, total, status)
    .run()
  return { verifiedPaidJobs: total, target: 10, rewardStatus: status }
}
// GET /admin/rewards: Workers on the Stupid MF reward path, most verified jobs first.
async function adminListRewards(request, env, cors) {
  await requireManager(request, env)
  await ensureMarketplaceAccounts(env.DB)
  const rows = await env.DB.prepare(
    `SELECT e.id,e.display_name,e.wallet_address,e.account_type,p.verified_paid_jobs,p.reward_status,p.qualified_at,p.note,p.approved_at,p.fulfilled_at,p.reward_mint
     FROM builder_reward_progress p JOIN employees e ON e.id=p.employee_id
     WHERE p.verified_paid_jobs>0 OR p.reward_status<>'in_progress' ORDER BY p.verified_paid_jobs DESC,p.updated_at DESC LIMIT 200`,
  ).all()
  return json(
    {
      success: true,
      items: (rows.results || []).map((x) => ({
        employeeId: Number(x.id),
        displayName: x.display_name,
        wallet: x.wallet_address,
        accountType: x.account_type,
        verifiedPaidJobs: Number(x.verified_paid_jobs || 0),
        rewardStatus: x.reward_status,
        qualifiedAt: x.qualified_at || null,
        note: x.note || '',
        approvedAt: x.approved_at || null,
        fulfilledAt: x.fulfilled_at || null,
        rewardMint: x.reward_mint || '',
      })),
    },
    200,
    cors,
  )
}
// POST /admin/rewards/update {employeeId, status, note, rewardMint}: manual confirmation / fulfilment of the reward.
async function adminUpdateReward(request, env, cors) {
  const manager = await requireManager(request, env)
  await ensureMarketplaceAccounts(env.DB)
  const b = await readJson(request)
  const employeeId = positiveId(b.employeeId, 'Valid employee required.')
  const status = ['in_progress', 'qualified_review', 'approved', 'fulfilled'].includes(String(b.status)) ? String(b.status) : ''
  if (!status) throw httpError(400, 'Choose in_progress, qualified_review, approved or fulfilled.')
  const note = cleanText(b.note, 280)
  const rewardMint = cleanText(b.rewardMint, 60)
  await env.DB.prepare('INSERT OR IGNORE INTO builder_reward_progress (employee_id) VALUES (?)').bind(employeeId).run()
  await env.DB.prepare(
    `UPDATE builder_reward_progress SET reward_status=?,note=?,reward_mint=CASE WHEN ?<>'' THEN ? ELSE reward_mint END,
     approved_at=CASE WHEN ?='approved' THEN COALESCE(approved_at,CURRENT_TIMESTAMP) ELSE approved_at END,
     fulfilled_at=CASE WHEN ?='fulfilled' THEN COALESCE(fulfilled_at,CURRENT_TIMESTAMP) ELSE fulfilled_at END,
     updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE employee_id=?`,
  )
    .bind(status, note, rewardMint, rewardMint, status, status, manager.employee_id, employeeId)
    .run()
  await addActivity(env.DB, manager.employee_id, 'reward_update', `set a Stupid MF reward to ${status}.`)
  return json({ success: true, status }, 200, cors)
}
async function verifyPaidJob(request, env, cors) {
  const manager = await requireManager(request, env)
  await ensureJobsTables(env.DB)
  const b = await readJson(request)
  const applicationId = positiveId(b.applicationId, 'Valid job application required.')
  const application = await env.DB.prepare(
    `SELECT a.id,a.employee_id worker_id,j.id job_id,j.employee_id poster_id FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id WHERE a.id=?`,
  )
    .bind(applicationId)
    .first()
  if (!application) throw httpError(404, 'Job application not found.')
  await env.DB.prepare(
    `UPDATE maxi_job_applications SET status='verified_paid',updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(applicationId)
    .run()
  await env.DB.prepare(`UPDATE maxi_jobs SET status='verified_paid',updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .bind(application.job_id)
    .run()
  await refreshBuilderReward(env.DB, application.worker_id)
  await refreshBuilderReward(env.DB, application.poster_id)
  await addActivity(env.DB, manager.employee_id, 'job_verify', 'verified a paid Maxi Mart job.')
  return json({ success: true }, 200, cors)
}
async function portalRole(db, session) {
  if (await isPlatformOwner(db, session)) return 'manager'
  await ensurePortalManagementTables(db)
  const r = await db.prepare('SELECT role FROM employee_roles WHERE employee_id=?').bind(session.employee_id).first()
  return ['admin', 'supervisor'].includes(r?.role) ? r.role : 'employee'
}
async function isPlatformOwner(db, session) {
  if (session.wallet_address === MANAGER_WALLET) return true
  const employee = await db.prepare('SELECT primary_nft_name FROM employees WHERE id=?').bind(session.employee_id).first()
  return /^stupid\s*mf\s*#?0$/i.test(String(employee?.primary_nft_name || '').trim())
}
async function requireModerator(request, env) {
  const s = await requireSession(request, env)
  const role = await portalRole(env.DB, s)
  if (!['manager', 'admin', 'supervisor'].includes(role)) throw httpError(403, 'Supervisor authorization required.')
  return { ...s, portal_role: role }
}
function cleanWorkDate(value) {
  const d = String(value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw httpError(400, 'Choose a valid calendar date.')
  return d
}
async function listWorkBoard(request, env, cors) {
  const session = await requireSession(request, env)
  await ensurePortalManagementTables(env.DB)
  const role = await portalRole(env.DB, session)
  const r = await env.DB.prepare(
    `SELECT w.id,w.employee_id,w.work_date,w.title,w.details,w.category,w.created_at,e.display_name FROM work_board_items w JOIN employees e ON e.id=w.employee_id ORDER BY w.work_date ASC,w.created_at ASC LIMIT 500`,
  ).all()
  return json(
    {
      success: true,
      role,
      items: (r.results || []).map((x) => ({
        id: Number(x.id),
        employeeId: Number(x.employee_id),
        date: x.work_date,
        title: x.title,
        details: x.details || '',
        category: x.category || 'Work',
        displayName: x.display_name,
        createdAt: x.created_at,
        canDelete:
          Number(x.employee_id) === Number(session.employee_id) || ['manager', 'admin', 'supervisor'].includes(role),
      })),
    },
    200,
    cors,
  )
}
async function createWorkBoardItem(request, env, cors) {
  const s = await requireSession(request, env)
  await ensurePortalManagementTables(env.DB)
  const b = await readJson(request),
    date = cleanWorkDate(b.date),
    title = cleanText(b.title, 80, true),
    details = cleanText(b.details, 240),
    category = cleanText(b.category, 30) || 'Work'
  const result = await env.DB.prepare(
    `INSERT INTO work_board_items(employee_id,work_date,title,details,category,created_at,updated_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(s.employee_id, date, title, details, category)
    .run()
  await addActivity(env.DB, s.employee_id, 'work_board', `added ${title} to the work calendar.`)
  return json({ success: true, id: Number(result.meta?.last_row_id || 0) }, 201, cors)
}
async function deleteWorkBoardItem(request, env, cors) {
  const s = await requireSession(request, env)
  await ensurePortalManagementTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid work item required.')
  const row = await env.DB.prepare('SELECT employee_id FROM work_board_items WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Work item not found.')
  const role = await portalRole(env.DB, s)
  if (Number(row.employee_id) !== Number(s.employee_id) && !['manager', 'admin', 'supervisor'].includes(role))
    throw httpError(403, 'You cannot remove this work item.')
  await env.DB.prepare('DELETE FROM work_board_items WHERE id=?').bind(id).run()
  return json({ success: true }, 200, cors)
}
async function moderateDiscussionDelete(request, env, cors) {
  const s = await requireModerator(request, env),
    b = await readJson(request),
    id = positiveId(b.postId, 'Valid post required.')
  await env.DB.prepare('DELETE FROM discussion_replies WHERE post_id=?').bind(id).run()
  await env.DB.prepare('DELETE FROM discussion_posts WHERE id=?').bind(id).run()
  return json({ success: true, role: s.portal_role }, 200, cors)
}
async function listAdminEmployees(request, env, cors) {
  await requireManager(request, env)
  await ensurePortalManagementTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT e.id,e.employee_number,e.display_name,e.department,e.primary_nft_name,e.primary_nft_image,e.wallet_address,e.status,COALESCE(r.role,'employee') role FROM employees e LEFT JOIN employee_roles r ON r.employee_id=e.id ORDER BY CASE WHEN e.status='ACTIVE' THEN 0 ELSE 1 END,e.display_name COLLATE NOCASE`,
  ).all()
  return json(
    {
      success: true,
      employees: (r.results || []).map((x) => ({
        id: Number(x.id),
        employeeNumber: x.employee_number,
        displayName: x.display_name,
        department: x.department,
        nftImage: normalizeImage(x.primary_nft_image),
        walletAddress: x.wallet_address,
        status: x.status || 'ACTIVE',
        role: x.wallet_address === MANAGER_WALLET || /^stupid\s*mf\s*#?0$/i.test(String(x.primary_nft_name || '').trim()) ? 'manager' : x.role,
      })),
    },
    200,
    cors,
  )
}
async function updateEmployeeStatus(request, env, cors) {
  const manager = await requireManager(request, env)
  await ensurePortalManagementTables(env.DB)
  await ensureTeamHubTables(env.DB)
  const b = await readJson(request),
    employeeId = positiveId(b.employeeId, 'Valid employee required.'),
    status = String(b.status || '').toUpperCase()
  if (!['ACTIVE', 'BANNED'].includes(status)) throw httpError(400, 'Invalid employee status.')
  const employee = await env.DB.prepare('SELECT wallet_address,primary_nft_name FROM employees WHERE id=?').bind(employeeId).first()
  if (!employee) throw httpError(404, 'Employee not found.')
  if (employee.wallet_address === MANAGER_WALLET || /^stupid\s*mf\s*#?0$/i.test(String(employee.primary_nft_name || '').trim())) throw httpError(409, 'The platform owner cannot be banned.')
  await env.DB.prepare('UPDATE employees SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(status, employeeId).run()
  await moderationAudit(env.DB, manager.employee_id, status === 'BANNED' ? 'ban' : 'restore', 'employee', employeeId, cleanText(b.note, 240))
  return json({ success: true, status }, 200, cors)
}
async function updateEmployeeRole(request, env, cors) {
  const manager = await requireManager(request, env)
  await ensurePortalManagementTables(env.DB)
  const b = await readJson(request),
    employeeId = positiveId(b.employeeId, 'Valid employee required.'),
    role = String(b.role || 'employee').toLowerCase()
  if (!['employee', 'supervisor', 'admin'].includes(role)) throw httpError(400, 'Invalid portal role.')
  const e = await env.DB.prepare('SELECT wallet_address,primary_nft_name FROM employees WHERE id=?').bind(employeeId).first()
  if (!e) throw httpError(404, 'Employee not found.')
  if (e.wallet_address === MANAGER_WALLET || /^stupid\s*mf\s*#?0$/i.test(String(e.primary_nft_name || '').trim())) throw httpError(409, 'The Manager role cannot be changed here.')
  await env.DB.prepare(
    `INSERT INTO employee_roles(employee_id,role,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(employee_id) DO UPDATE SET role=excluded.role,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(employeeId, role)
    .run()
  return json({ success: true, role, manager: true }, 200, cors)
}
async function listModerationAudit(request,env,cors){await requireModerator(request,env);await ensureTeamHubTables(env.DB);const rows=await env.DB.prepare(`SELECT a.*,e.display_name actor_name FROM maxi_moderation_audit a JOIN employees e ON e.id=a.actor_employee_id ORDER BY a.created_at DESC LIMIT 100`).all();return json({success:true,items:(rows.results||[]).map(x=>({id:Number(x.id),actorName:x.actor_name,action:x.action,targetType:x.target_type,targetId:Number(x.target_id),note:x.note||'',createdAt:x.created_at}))},200,cors)}

async function listAdminAvatarClaims(request, env, cors) {
  await requireManager(request, env)
  const r = await env.DB.prepare(
    `SELECT a.*,e.display_name FROM avatar_claims a JOIN employees e ON e.id=a.employee_id ORDER BY CASE a.status WHEN 'pending' THEN 0 WHEN 'needs_info' THEN 1 WHEN 'approved' THEN 2 WHEN 'delivered' THEN 3 ELSE 4 END,a.created_at DESC LIMIT 250`,
  ).all()
  return json({ success: true, claims: (r.results || []).map(claimRow) }, 200, cors)
}
async function updateAdminAvatarClaim(request, env, cors) {
  await requireManager(request, env)
  const b = await readJson(request),
    id = Number(b.claimId),
    allowed = ['pending', 'approved', 'needs_info', 'delivered', 'rejected']
  if (!Number.isInteger(id) || id < 1) throw httpError(400, 'Valid claim ID required.')
  const status = allowed.includes(b.status) ? b.status : 'pending',
    managerNote = cleanText(b.managerNote, 600),
    deliveryUrl = cleanUrl(b.deliveryUrl)
  const existing = await env.DB.prepare('SELECT id FROM avatar_claims WHERE id=?').bind(id).first()
  if (!existing) throw httpError(404, 'Avatar claim not found.')
  await env.DB.prepare(
    `UPDATE avatar_claims SET status=?,manager_note=?,delivery_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(status, managerNote, deliveryUrl, id)
    .run()
  return json({ success: true }, 200, cors)
}

// ===== DINNER FOR DEVS + EMAIL NOTIFICATIONS V2 =====
const NOTIFICATION_EMAIL = 'Foolyonsol@gmail.com'
function cleanPublicText(value, max, required = false, label = 'Required field') {
  const text = String(value || '')
    .trim()
    .slice(0, max)
  if (required && !text) throw httpError(400, `${label} is required.`)
  return text
}
function cleanDate(value) {
  const date = String(value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw httpError(400, 'A valid preferred date is required.')
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(y, m - 1, d).getDay()
  if (day < 1 || day > 4) throw httpError(400, 'Dinner For Devs accepts reservations Monday through Thursday only.')
  return date
}
function cleanDinnerTime(value) {
  const time = String(value || '').trim()
  const allowed = ['5:00 PM PST', '6:00 PM PST', '7:00 PM PST', '8:00 PM PST']
  if (!allowed.includes(time)) throw httpError(400, 'Select a valid Dinner For Devs start time.')
  return time
}
function dinnerRow(r) {
  return {
    id: Number(r.id),
    projectName: r.project_name,
    founderName: r.founder_name,
    email: r.email,
    xUsername: r.x_username,
    website: r.website,
    community: r.community,
    preferredDate: r.preferred_date,
    preferredTime: r.preferred_time,
    projectDescription: r.project_description,
    additionalNotes: r.additional_notes || '',
    reservationPriceUsdc: Number(r.reservation_price_usdc || 99),
    paymentNetwork: r.payment_network || 'solana',
    paymentStatus: r.payment_status || 'unverified',
    transactionSignature: r.transaction_signature || '',
    status: r.status || 'requested',
    managerNote: r.manager_note || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}
async function createDinnerReservation(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'dinner-reservation', 6, 3600)
  const b = await readJson(request)
  if (cleanPublicText(b._gotcha, 120)) return json({ success: true }, 201, cors)
  const projectName = cleanPublicText(b.projectName, 100, true, 'Project name'),
    founderName = cleanPublicText(b.founderName, 80, true, 'Founder name'),
    email = cleanEmail(b.email),
    xUsername = cleanPublicText(b.xUsername, 50, true, 'X username'),
    website = cleanUrl(b.website, true),
    community = cleanPublicText(b.community, 100, true, 'Telegram or Discord'),
    preferredDate = cleanDate(b.preferredDate),
    preferredTime = cleanDinnerTime(b.preferredTime),
    projectDescription = cleanPublicText(b.projectDescription, 2000, true, 'Project description'),
    additionalNotes = cleanPublicText(b.additionalNotes, 1200),
    price = Math.max(0, Math.min(100000, Number(b.reservationPriceUsdc || 99) || 99)),
    paymentNetwork = cleanPublicText(b.paymentNetwork, 30) || 'solana',
    paymentStatus = cleanPublicText(b.paymentStatus, 30) || 'unverified',
    transactionSignature = cleanPublicText(b.transactionSignature, 160)
  const recent = await env.DB.prepare(
    `SELECT id FROM dinner_reservations WHERE lower(email)=lower(?) AND project_name=? AND created_at>=datetime('now','-10 minutes') LIMIT 1`,
  )
    .bind(email, projectName)
    .first()
  if (recent) throw httpError(429, 'This table request was already received. Please wait before submitting again.')
  const result = await env.DB.prepare(
    `INSERT INTO dinner_reservations(project_name,founder_name,email,x_username,website,community,preferred_date,preferred_time,project_description,additional_notes,reservation_price_usdc,payment_network,payment_status,transaction_signature,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'requested',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(
      projectName,
      founderName,
      email,
      xUsername,
      website,
      community,
      preferredDate,
      preferredTime,
      projectDescription,
      additionalNotes,
      price,
      paymentNetwork,
      paymentStatus,
      transactionSignature,
    )
    .run()
  const id = Number(result.meta?.last_row_id || 0)
  return json({ success: true, reservationId: id, status: 'requested' }, 201, cors)
}
async function listAdminDinnerReservations(request, env, cors) {
  await requireManager(request, env)
  const r = await env.DB.prepare(
    `SELECT * FROM dinner_reservations ORDER BY CASE status WHEN 'requested' THEN 0 WHEN 'contacted' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'completed' THEN 3 ELSE 4 END,created_at DESC LIMIT 500`,
  ).all()
  return json({ success: true, reservations: (r.results || []).map(dinnerRow) }, 200, cors)
}
async function updateAdminDinnerReservation(request, env, cors) {
  await requireManager(request, env)
  const b = await readJson(request),
    id = Number(b.reservationId),
    allowed = ['requested', 'contacted', 'confirmed', 'declined', 'completed']
  if (!Number.isInteger(id) || id < 1) throw httpError(400, 'Valid reservation ID required.')
  const status = allowed.includes(b.status) ? b.status : 'requested',
    managerNote = cleanPublicText(b.managerNote, 1000)
  const existing = await env.DB.prepare('SELECT id FROM dinner_reservations WHERE id=?').bind(id).first()
  if (!existing) throw httpError(404, 'Dinner reservation not found.')
  await env.DB.prepare(`UPDATE dinner_reservations SET status=?,manager_note=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .bind(status, managerNote, id)
    .run()
  return json({ success: true }, 200, cors)
}
function escapeHtml(value) {
  return String(value || '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
}
async function sendManagerEmail(env, { subject, html }) {
  if (!env.RESEND_API_KEY) return false
  const from = env.NOTIFICATION_FROM || 'MAXI MART <onboarding@resend.dev>'
  const to = env.MANAGER_EMAIL || env.NOTIFICATION_EMAIL || NOTIFICATION_EMAIL
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], reply_to: env.SUPPORT_REPLY_TO, subject, html }),
    })
    if (!response.ok) console.warn('Resend notification failed', response.status, await response.text())
    return response.ok
  } catch (error) {
    console.warn('Resend notification error', error)
    return false
  }
}
async function sendStoreCustomerEmail(env, { to, subject, html }) {
  if (!env.RESEND_API_KEY || !to) return false
  const from = env.STORE_EMAIL_FROM || env.NOTIFICATION_FROM || 'MAXI MART <orders@stupidmfs.com>'
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html }),
    })
    if (!response.ok) console.warn('Store customer email failed', response.status, await response.text())
    return response.ok
  } catch (error) {
    console.warn('Store customer email error', error)
    return false
  }
}
function storePaidEmailHtml(row) {
  const items = JSON.parse(row.items_json || '[]')
    .map((x) => `<li>${escapeHtml(x.quantity)} × ${escapeHtml(x.title)} — ${escapeHtml(x.variantTitle)}</li>`)
    .join('')
  return `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto"><h2>MAXI MART received your payment.</h2><p>Thanks for shopping with us, ${escapeHtml(row.customer_first_name)}.</p><p><strong>Order ${escapeHtml(row.order_number)}</strong> is paid and is now waiting for manager approval before it is submitted for production.</p><ul>${items}</ul><p>Total paid: <strong>$${(Number(row.total_cents || 0) / 100).toFixed(2)} USDC</strong></p><p>Once approved, Printify will handle fulfillment. Shipping/tracking details will be sent as they become available.</p><p>Keep Maxin’ Out.<br>MAXI MART</p></div>`
}
function storeApprovedEmailHtml(row) {
  return `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto"><h2>Your MAXI MART order is approved.</h2><p>Order <strong>${escapeHtml(row.order_number)}</strong> has been submitted to Printify for production.</p><p>Printify will handle fulfillment, and shipping/tracking details will be sent as they become available.</p><p>Keep Maxin’ Out.<br>MAXI MART</p></div>`
}

// ===== MAXI MART HUMAN RESOURCES V1 =====
const HR_MODEL = '@cf/meta/llama-3.2-3b-instruct'
const HR_HANDBOOK = `
MAXI MART HUMAN RESOURCES — APPROVED PRE-LAUNCH HANDBOOK

BRAND:
- The community and token project is Stupid Maxi Friends. The ticker is planned as $MAXI.
- The Maxi philosophy means having conviction, consistently showing up, and going all in on what matters to you.
- Core phrase: “There’s a $MAXI in every one of us.” Sign-off: “Keep Maxin’ Out.”

ECOSYSTEM:
- Stupid Maxi Friends NFTs are employee badges and character identities.
- Verified NFT holders can access the Employee Portal, create profiles, choose an NFT badge photo, meet coworkers, clock in, earn XP and use community features.
- $MAXI is the planned public ownership and memecoin layer connecting entertainment, content, community, NFTs and Maxi Mart.
- Maxi Mart is the headquarters and branded world connecting the website, Employee Portal, metaverse, content, gaming, music, merch and future products.

CREATOR-REWARD FRAMEWORK — PRE-LAUNCH, NOT YET ACTIVE:
- 40% planned for the Maxi Fund / operating costs.
- 25% planned for contribution-based Employee / Builder $MAXI Checks.
- 25% planned for publicly verifiable $MAXI buybacks.
- 10% planned for Gaming Rewards, including tournaments, player rewards and future game experiences.
- Sunday is planned as payday, branded as $MAXI Checks.
- $MAXI Checks are not guaranteed wages, passive yield or automatic holder rewards. Final eligibility and payout rules must be published before activation.

CURRENT HIRING:
- The immediate open role is Clipper.
- Clippers identify moments from streams and long-form content, edit short clips, write captions, create memes/screenshots and distribute culture across X, TikTok, Instagram, YouTube Shorts and Telegram.
- Gamers, streamers, editors, artists and hosts are possible later hiring waves but are not currently open unless publicly announced.

MAXI FUND / OPERATING COSTS:
- Intended uses include website and Cloudflare infrastructure, software, editing, content production, artists, animation, events, gaming tournaments, merch samples, Maxi Flex content, music, podcasts and future app development.
- The founder currently handles substantial production from one PC, so sustainable operating funding is necessary.

BUYBACKS — PRE-LAUNCH:
- 25% of creator-reward revenue is planned for publicly verifiable $MAXI open-market buybacks.
- Exact timing, wallet, venue and execution rules are not yet final.

NFT-TO-LIQUIDITY FRAMEWORK — PRE-LAUNCH:
- NFTs are currently discussed at a 1 SOL mint price, but pricing can change and SOL fluctuates.
- Every completed hiring wave of 20 new NFT mints is planned to allocate 50% of that wave’s gross mint revenue to $MAXI liquidity.
- The commitment is percentage-based, not a fixed dollar amount.
- Pool venue, timing and transaction reporting will be confirmed before activation.

CONTENT AND VALUE:
- Entertainment is the utility: vlogs, Maxi Interviews, Maxi Flex, Maxi Decisions, cartoons, gaming, music, X Spaces, podcasts, clips and community participation.
- NFT holders can become characters and cast members through freeze-frame introductions showing their NFT, Web3 name, socials and information.
- The project aims to show how a legitimate entertainment brand can be built around deep culture, ownership, contribution and community.

STATUS RULES:
- The token contract address is COMING SOON.
- Do not provide a contract address, launch date, guaranteed return, price prediction, APY, guaranteed payment or legal/financial promise.
- Clearly label unlaunched systems as planned, proposed, pre-launch or coming soon.
- If the handbook does not confirm something, say: “That has not been finalized by Maxi Mart HR.”
`

async function askHumanResources(request, env, cors) {
  requireDb(env)
  if (!env.AI) throw httpError(503, 'Workers AI binding AI is not configured.')
  const body = await readJson(request)
  const question = cleanPublicText(body.question, 280, true, 'Question')
  await ensureHrUsageTable(env.DB)

  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('x-forwarded-for') || 'unknown'
  const visitorHash = await sha256(`${ip}|maxi-hr-v1`)
  const today = pacificDate()
  const row = await env.DB.prepare('SELECT questions_used FROM hr_daily_usage WHERE visitor_hash=? AND usage_date=?')
    .bind(visitorHash, today)
    .first()
  const used = Number(row?.questions_used || 0)
  if (used >= 3)
    throw httpError(429, 'HR has answered all three of your questions for today. Please clock back in tomorrow.')

  const system = `You are HR Representative #004 for Maxi Mart. Answer only from the approved handbook below. Be accurate, concise, warm and in-character. Use plain language and keep the answer under 130 words. Never invent details, promises, token addresses, launch dates, returns, payout guarantees or finalized rules. When something is planned but not active, say that clearly. When the handbook does not answer the question, say exactly: “That has not been finalized by Maxi Mart HR.” Do not answer unrelated general questions.\n\n${HR_HANDBOOK}`
  const result = await env.AI.run(HR_MODEL, {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: question },
    ],
    max_tokens: 220,
    temperature: 0.2,
  })
  const answer = String(result?.response || result?.result?.response || result?.output_text || '').trim()
  if (!answer) throw httpError(502, 'HR did not return an answer. Please try again.')

  await env.DB.prepare(
    `INSERT INTO hr_daily_usage(visitor_hash,usage_date,questions_used,updated_at)
    VALUES(?,?,1,CURRENT_TIMESTAMP)
    ON CONFLICT(visitor_hash,usage_date) DO UPDATE SET questions_used=questions_used+1,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(visitorHash, today)
    .run()
  return json({ success: true, answer, remaining: Math.max(0, 2 - used) }, 200, cors)
}

async function ensureHrUsageTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS hr_daily_usage (
    visitor_hash TEXT NOT NULL,
    usage_date TEXT NOT NULL,
    questions_used INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(visitor_hash, usage_date)
  )`,
    )
    .run()
}

// ===== MAXI MART STORE V1 =====
// Default is TEST mode. Add STORE_MODE=live in Worker Variables only after completing a real 1 USDC test.
const PRINTIFY_SHOP_ID = '23363077'
const MAXI_MART_USDC_WALLET = '4BeK2UZekpbcSGgt4i7d91e61vw61KT3Cxf2S7uaQRyj'
const SOLANA_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

const STORE_PRODUCTS = Object.freeze({
  '6a763ef1477f596fd2055aeb': {
    title: 'Maxi Mart Lunch Bag',
    slug: 'lunch-bag',
    variants: { 91358: { title: '8" x 12.5" x 5.5" / Natural', price: 1499 } },
  },
  '6a763cd4e55def401507cb83': {
    title: 'Maxi Mart Uniform Cap',
    slug: 'uniform-cap',
    variants: { 118238: { title: 'Black / One size', price: 2499 } },
  },
  '6a763b55f69ca5980f0c7285': {
    title: 'Maxi Mart “Thank You for Shopping” Ringer Tee',
    slug: 'ringer-tee',
    variants: {
      102300: { title: 'Natural/Midnight Navy / XS', price: 2999 },
      102301: { title: 'Natural/Midnight Navy / S', price: 2999 },
      102302: { title: 'Natural/Midnight Navy / M', price: 2999 },
      102303: { title: 'Natural/Midnight Navy / L', price: 2999 },
      102304: { title: 'Natural/Midnight Navy / XL', price: 2999 },
      102305: { title: 'Natural/Midnight Navy / 2XL', price: 2999 },
      102306: { title: 'Natural/Midnight Navy / 3XL', price: 2999 },
    },
  },
  '6a76340d6a5b9275cd092997': {
    title: 'The Maxi Mart Employee Jacket',
    slug: 'employee-jacket',
    variants: {
      121904: { title: 'XS / Navy', price: 9999 },
      121896: { title: 'S / Navy', price: 9999 },
      121892: { title: 'M / Navy', price: 9999 },
      121888: { title: 'L / Navy', price: 9999 },
      121900: { title: 'XL / Navy', price: 9999 },
      121868: { title: '2XL / Navy', price: 9999 },
      121872: { title: '3XL / Navy', price: 9999 },
      121876: { title: '4XL / Navy', price: 9999 },
      121880: { title: '5XL / Navy', price: 9999 },
      121884: { title: '6XL / Navy', price: 9999 },
    },
  },
  '6a6d0110cfe732a69b07a322': {
    title: 'The Maxi - Missing Milk Carton Graphic Tee',
    slug: 'maxi-missing-milk-tee',
    variants: {
      103545: { title: 'White / XS', price: 3499 },
      103546: { title: 'White / S', price: 3499 },
      103547: { title: 'White / M', price: 3499 },
      103548: { title: 'White / L', price: 3499 },
      103549: { title: 'White / XL', price: 3499 },
      103550: { title: 'White / 2XL', price: 3499 },
      103551: { title: 'White / 3XL', price: 3499 },
    },
  },
  '69f8babc7cb8a3547c0c4377': {
    title: 'Stupid MF’s Graphic Long Sleeve Tee – Funny Retro Box Logo Shirt',
    slug: 'stupid-mfs-long-sleeve',
    variants: {
      33791: { title: 'S / White', price: 2098 },
      33792: { title: 'M / White', price: 2098 },
      33793: { title: 'L / White', price: 2098 },
      33794: { title: 'XL / White', price: 2098 },
      33795: { title: '2XL / White', price: 2422 },
      64722: { title: '3XL / White', price: 2637 },
      77146: { title: '4XL / White', price: 2637 },
      77170: { title: '5XL / White', price: 2928 },
      33796: { title: 'S / Black', price: 2098 },
      33797: { title: 'M / Black', price: 2098 },
      33798: { title: 'L / Black', price: 2098 },
      33799: { title: 'XL / Black', price: 2098 },
      33800: { title: '2XL / Black', price: 2422 },
      64723: { title: '3XL / Black', price: 2637 },
      77147: { title: '4XL / Black', price: 2637 },
      77171: { title: '5XL / Black', price: 2928 },
    },
  },
  '6929debf1a81a881fe096790': {
    title: 'Stupid MFs Coffee Mug — 15oz',
    slug: 'stupid-mfs-coffee-mug-15oz',
    variants: {
      105883: { title: '15oz / Black', price: 1499 },
      105885: { title: '15oz / Navy', price: 1499 },
      105886: { title: '15oz / Pink', price: 1499 },
      105887: { title: '15oz / Red', price: 1499 },
      105889: { title: '15oz / Light Blue', price: 1499 },
    },
  },
})

function storeMode(env) {
  return String(env.STORE_MODE || 'test').toLowerCase() === 'live' ? 'live' : 'test'
}

async function printifyApi(env, path, method = 'GET', body = null) {
  if (!env.PRINTIFY_API_TOKEN) throw httpError(500, 'Printify API token is not configured.')
  const response = await fetch(`https://api.printify.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.PRINTIFY_API_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'MAXI-MART/1.0',
    },
    body: body == null ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let data = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { raw: text }
  }
  if (!response.ok) {
    console.error('Printify API error', response.status, data)
    const message = data?.message || data?.error || `Printify returned HTTP ${response.status}.`
    throw httpError(502, String(message).slice(0, 300))
  }
  return data
}

function cleanStoreEmail(value) {
  const email = String(value || '')
    .trim()
    .toLowerCase()
    .slice(0, 160)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'A valid email is required.')
  return email
}
function cleanStoreField(value, max, label, required = true) {
  const s = String(value || '')
    .trim()
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, max)
  if (required && !s) throw httpError(400, `${label} is required.`)
  return s
}
function normalizeStoreItems(raw) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 8) throw httpError(400, 'Your cart is empty or too large.')
  return raw.map((item, index) => {
    const productId = String(item.productId || '')
    const variantId = String(item.variantId || '')
    const quantity = Math.max(1, Math.min(5, Number(item.quantity || 1) || 1))
    const product = STORE_PRODUCTS[productId],
      variant = product?.variants?.[variantId]
    if (!product || !variant)
      throw httpError(400, `Cart item ${index + 1} is not an approved Maxi Mart product/variant.`)
    return {
      productId,
      variantId: Number(variantId),
      quantity,
      title: product.title,
      variantTitle: variant.title,
      unitPriceCents: Number(variant.price),
    }
  })
}
function storeOrderNumber() {
  return `MM-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
}
function base58Encode(bytes) {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  let digits = [0]
  for (const byte of bytes) {
    let carry = byte
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8
      digits[j] = carry % 58
      carry = (carry / 58) | 0
    }
    while (carry) {
      digits.push(carry % 58)
      carry = (carry / 58) | 0
    }
  }
  for (let k = 0; k < bytes.length - 1 && bytes[k] === 0; k++) digits.push(0)
  return digits
    .reverse()
    .map((d) => alphabet[d])
    .join('')
}
function newPaymentReference() {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return base58Encode(b)
}
function usdcAmountString(cents) {
  return (Number(cents) / 100).toFixed(2)
}
function buildSolanaPayUrl(orderNumber, reference, totalCents) {
  const q = new URLSearchParams({
    amount: usdcAmountString(totalCents),
    'spl-token': SOLANA_USDC_MINT,
    reference,
    label: 'MAXI MART',
    message: `MAXI MART ${orderNumber}`,
    memo: `MAXI-MART:${orderNumber}`,
  })
  return `solana:${MAXI_MART_USDC_WALLET}?${q.toString()}`
}
async function storeCatalog(request, env, cors) {
  await securityRateLimit(request, env, 'store-catalog', 60, 60)
  let printify = {}

  try {
    const response = await printifyApi(env, `/shops/${PRINTIFY_SHOP_ID}/products.json`)

    for (const p of response?.data || []) {
      if (STORE_PRODUCTS[p.id]) printify[p.id] = p
    }
  } catch (error) {
    console.warn('Catalog refresh failed', error?.message || error)
  }

  const products = Object.entries(STORE_PRODUCTS).map(([id, p]) => {
    const live = printify[id]

    // Keep every usable Printify mockup/photo.
    // Default image is placed first.
    const liveImages = Array.isArray(live?.images)
      ? live.images
          .filter((x) => x?.src)
          .sort((a, b) => Number(Boolean(b.is_default)) - Number(Boolean(a.is_default)))
          .map((x) => ({
            src: x.src,
            isDefault: Boolean(x.is_default),
            position: x.position || null,
            variantIds: Array.isArray(x.variant_ids) ? x.variant_ids : [],
          }))
      : []

    // Remove duplicate image URLs.
    const seen = new Set()
    const images = liveImages.filter((x) => {
      if (seen.has(x.src)) return false
      seen.add(x.src)
      return true
    })

    // Preserve original single-image field so nothing existing breaks.
    const image = images[0]?.src || ''

    return {
      id,
      title: p.title,
      slug: p.slug,
      image,
      images,
      variants: Object.entries(p.variants).map(([variantId, v]) => ({
        id: Number(variantId),
        title: v.title,
        priceCents: v.price,
        available: live?.variants?.find((x) => Number(x.id) === Number(variantId))?.is_available !== false,
      })),
    }
  })

  return json(
    {
      success: true,
      mode: storeMode(env),
      currency: 'USDC',
      network: 'Solana',
      milkFundPercent: 25,
      products,
    },
    200,
    cors,
  )
}
async function createStoreOrder(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'store-create-order', 12, 3600)
  const b = await readJson(request),
    items = normalizeStoreItems(b.items)
  const address = {
    first_name: cleanStoreField(b.firstName, 60, 'First name'),
    last_name: cleanStoreField(b.lastName, 60, 'Last name'),
    email: cleanStoreEmail(b.email),
    phone: cleanStoreField(b.phone, 30, 'Phone', false),
    country:
      String(b.country || 'US').toUpperCase() === 'US'
        ? 'US'
        : (() => {
            throw httpError(400, 'MAXI MART Store V1 currently ships to United States addresses only.')
          })(),
    region: cleanStoreField(b.region, 40, 'State'),
    address1: cleanStoreField(b.address1, 120, 'Street address'),
    address2: cleanStoreField(b.address2, 80, 'Address line 2', false),
    city: cleanStoreField(b.city, 80, 'City'),
    zip: cleanStoreField(b.zip, 20, 'ZIP code'),
  }
  const subtotal = items.reduce((n, x) => n + x.unitPriceCents * x.quantity, 0)
  const printifyItems = items.map((x, i) => ({
    product_id: x.productId,
    variant_id: x.variantId,
    quantity: x.quantity,
    external_id: `cart-${i + 1}`,
  }))
  let shipping = 0
  try {
    const quote = await printifyApi(env, `/shops/${PRINTIFY_SHOP_ID}/orders/shipping.json`, 'POST', {
      line_items: printifyItems,
      address_to: address,
    })
    shipping = Number(quote?.standard ?? quote?.economy ?? 0)
    if (!Number.isFinite(shipping) || shipping < 0) throw new Error('Invalid shipping quote.')
  } catch (error) {
    throw httpError(400, `Shipping could not be calculated: ${error.message}`)
  }
  const mode = storeMode(env)
  const total = mode === 'test' ? 100 : subtotal + shipping
  const orderNumber = storeOrderNumber(),
    publicToken = crypto.randomUUID() + crypto.randomUUID(),
    reference = newPaymentReference()
  await env.DB.prepare(
    `INSERT INTO store_orders(
    order_number,public_token,payment_reference,status,store_mode,
    customer_first_name,customer_last_name,customer_email,customer_phone,address1,address2,city,region,postal_code,country,
    items_json,subtotal_cents,shipping_cents,total_cents,created_at,updated_at
  ) VALUES(?,?,?,'pending_payment',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(
      orderNumber,
      publicToken,
      reference,
      mode,
      address.first_name,
      address.last_name,
      address.email,
      address.phone,
      address.address1,
      address.address2,
      address.city,
      address.region,
      address.zip,
      address.country,
      JSON.stringify(items),
      subtotal,
      shipping,
      total,
    )
    .run()
  return json(
    {
      success: true,
      orderNumber,
      publicToken,
      mode,
      subtotalCents: subtotal,
      shippingCents: shipping,
      totalCents: total,
      usdcAmount: usdcAmountString(total),
      network: 'Solana',
      usdcMint: SOLANA_USDC_MINT,
      recipient: MAXI_MART_USDC_WALLET,
      paymentReference: reference,
      paymentUrl: buildSolanaPayUrl(orderNumber, reference, total),
    },
    201,
    cors,
  )
}
async function heliusRpc(env, method, params) {
  if (!env.HELIUS_API_KEY) throw httpError(500, 'Helius API secret is not configured.')
  const r = await fetch(`https://mainnet.helius-rpc.com/?api-key=${env.HELIUS_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 'maxi-store', method, params }),
  })
  const d = await r.json()
  if (d.error) throw new Error(d.error.message || 'Solana RPC failed.')
  return d.result
}

async function storePhantomRpc(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'store-phantom-rpc', 120, 3600)
  const b = await readJson(request)
  const action = String(b.action || '')

  if (action === 'tokenAccounts') {
    const owner = cleanWallet(b.owner)
    const result = await heliusRpc(env, 'getTokenAccountsByOwner', [
      owner,
      { mint: SOLANA_USDC_MINT },
      { encoding: 'jsonParsed', commitment: 'confirmed' },
    ])
    const accounts = (result?.value || [])
      .map((x) => {
        const info = x?.account?.data?.parsed?.info || {}
        return { pubkey: String(x?.pubkey || ''), amount: String(info?.tokenAmount?.amount || '0') }
      })
      .filter((x) => x.pubkey)
    return json({ success: true, accounts }, 200, cors)
  }

  if (action === 'blockhash') {
    const result = await heliusRpc(env, 'getLatestBlockhash', [{ commitment: 'confirmed' }])
    const blockhash = String(result?.value?.blockhash || result?.blockhash || '')
    const lastValidBlockHeight = Number(result?.value?.lastValidBlockHeight || result?.lastValidBlockHeight || 0)
    if (!blockhash) throw httpError(502, 'Could not load a recent Solana blockhash.')
    return json({ success: true, blockhash, lastValidBlockHeight }, 200, cors)
  }

  throw httpError(400, 'Unsupported Phantom checkout request.')
}

async function heliusEnhancedAddressTransactions(env, address, limit = 30) {
  if (!env.HELIUS_API_KEY) throw httpError(500, 'Helius API secret is not configured.')
  const endpoint = `https://api.helius.xyz/v0/addresses/${encodeURIComponent(address)}/transactions?api-key=${encodeURIComponent(env.HELIUS_API_KEY)}&limit=${Math.max(1, Math.min(100, Number(limit) || 30))}`
  const r = await fetch(endpoint, { headers: { Accept: 'application/json' } })
  const text = await r.text()
  let data = []
  try {
    data = text ? JSON.parse(text) : []
  } catch {}
  if (!r.ok) throw new Error(`Helius Enhanced API returned HTTP ${r.status}.`)
  return Array.isArray(data) ? data : []
}

function parseD1TimestampUtc(value) {
  const raw = String(value || '').trim()
  if (!raw) return NaN
  // D1 CURRENT_TIMESTAMP is UTC but returns "YYYY-MM-DD HH:MM:SS".
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw
  return Date.parse(normalized)
}
function tokenRaw(balance) {
  try {
    return BigInt(balance?.uiTokenAmount?.amount || '0')
  } catch {
    return 0n
  }
}
async function findVerifiedStorePayment(env, reference, requiredCents, orderCreatedAt) {
  const required = BigInt(Math.round(Number(requiredCents) * 10000)) // USDC 6 decimals: cents -> 10,000 raw units.
  const parsedCreated = parseD1TimestampUtc(orderCreatedAt)
  const createdAfterMs = Number.isFinite(parsedCreated) ? parsedCreated - 120000 : Date.now() - 20 * 60 * 1000
  const candidates = new Map()

  async function addCandidate(signature, blockTime = 0, source = 'unknown') {
    if (!signature) return
    const current = candidates.get(signature)
    if (!current || Number(blockTime || 0) > Number(current.blockTime || 0)) {
      candidates.set(signature, { signature, blockTime: Number(blockTime || 0), source })
    }
  }

  async function collectRpc(address, source) {
    if (!address) return
    try {
      const sigs = await heliusRpc(env, 'getSignaturesForAddress', [address, { limit: 40, commitment: 'confirmed' }])
      for (const s of sigs || []) if (s?.signature && !s.err) await addCandidate(s.signature, s.blockTime || 0, source)
    } catch (error) {
      console.warn('Store RPC payment discovery failed', source, error?.message || error)
    }
  }

  // 1) Strongest signal: unique Solana Pay reference.
  await collectRpc(reference, 'solana-pay-reference')

  // 2) Scan the actual native-USDC token account(s) owned by Maxi Mart.
  try {
    const accountResult = await heliusRpc(env, 'getTokenAccountsByOwner', [
      MAXI_MART_USDC_WALLET,
      { mint: SOLANA_USDC_MINT },
      { encoding: 'jsonParsed', commitment: 'confirmed' },
    ])
    for (const account of accountResult?.value || []) {
      if (account?.pubkey) await collectRpc(account.pubkey, 'usdc-token-account')
    }
  } catch (error) {
    console.warn('USDC token account discovery failed', error?.message || error)
  }

  // 3) Helius Enhanced API indexes parsed token transfers by user wallet.
  // This catches wallet apps/payment flows where the reference or ATA is not
  // returned by getSignaturesForAddress the way we expect.
  try {
    const enhanced = await heliusEnhancedAddressTransactions(env, MAXI_MART_USDC_WALLET, 40)
    for (const tx of enhanced) {
      const timestampMs = Number(tx?.timestamp || 0) * 1000
      if (timestampMs && timestampMs < createdAfterMs) continue
      const transfers = Array.isArray(tx?.tokenTransfers) ? tx.tokenTransfers : []
      const looksRelevant = transfers.some((t) => {
        const mint = String(t?.mint || '')
        const to = String(t?.toUserAccount || t?.toUser || '')
        const amount = Number(t?.tokenAmount ?? t?.amount ?? 0)
        const expected = Number(requiredCents) / 100
        // Discovery is intentionally a little broader than final verification.
        // Tangem can deduct a tiny fee before the merchant receives the USDC.
        const autoOverpay = Math.max(25, expected * 0.5)
        return (
          mint === SOLANA_USDC_MINT &&
          to === MAXI_MART_USDC_WALLET &&
          amount >= expected - 0.05 &&
          amount <= expected + autoOverpay
        )
      })
      if (looksRelevant && tx?.signature) await addCandidate(tx.signature, tx.timestamp || 0, 'helius-enhanced')
    }
  } catch (error) {
    console.warn('Helius Enhanced payment discovery failed', error?.message || error)
  }

  // 4) Owner wallet as a final discovery fallback.
  await collectRpc(MAXI_MART_USDC_WALLET, 'owner-wallet')

  const ordered = [...candidates.values()].sort((a, b) => Number(b.blockTime || 0) - Number(a.blockTime || 0))
  for (const candidate of ordered) {
    const hintedMs = Number(candidate.blockTime || 0) * 1000
    if (hintedMs && hintedMs < createdAfterMs) continue

    const tx = await heliusRpc(env, 'getTransaction', [
      candidate.signature,
      { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 },
    ])
    if (!tx || tx.meta?.err) continue

    const blockMs = Number(tx.blockTime || 0) * 1000
    if (blockMs && blockMs < createdAfterMs) continue

    const pre = (tx.meta.preTokenBalances || [])
      .filter((x) => x.mint === SOLANA_USDC_MINT && x.owner === MAXI_MART_USDC_WALLET)
      .reduce((n, x) => n + tokenRaw(x), 0n)
    const post = (tx.meta.postTokenBalances || [])
      .filter((x) => x.mint === SOLANA_USDC_MINT && x.owner === MAXI_MART_USDC_WALLET)
      .reduce((n, x) => n + tokenRaw(x), 0n)

    // First validate by raw wallet-owned USDC balance delta.
    const delta = post - pre
    const paymentToleranceRaw = 50000n // allow up to 0.05 USDC short for wallet rounding
    const autoOverpayRaw = BigInt(Math.round(Math.max(25, (Number(requiredCents) / 100) * 0.5) * 1000000))
    if (delta >= required - paymentToleranceRaw && delta <= required + autoOverpayRaw) {
      console.log('MAXI MART PAYMENT MATCHED', 'raw-balance-delta', candidate.signature, {
        requiredRaw: String(required),
        receivedRaw: String(delta),
        discoveredBy: candidate.source,
      })
      return { signature: candidate.signature, receivedCents: Number(delta / 10000n), source: candidate.source }
    }

    // Tangem/other wallets may represent token ownership in RPC balance metadata
    // differently. Helius Enhanced gives us the parsed transfer destination directly.
    // Use it as an independent validation path for this exact transaction signature.
    try {
      const parsedResponse = await fetch(
        `https://api.helius.xyz/v0/transactions/?api-key=${encodeURIComponent(env.HELIUS_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transactions: [candidate.signature] }),
        },
      )
      const parsedData = await parsedResponse.json()
      const parsedTx = Array.isArray(parsedData) ? parsedData[0] : null
      const expectedUi = Number(requiredCents) / 100
      const transfers = Array.isArray(parsedTx?.tokenTransfers) ? parsedTx.tokenTransfers : []
      const merchantTransfer = transfers.find(
        (t) =>
          String(t?.mint || '') === SOLANA_USDC_MINT &&
          String(t?.toUserAccount || t?.toUser || '') === MAXI_MART_USDC_WALLET,
      )

      if (merchantTransfer) {
        const merchantAmount = Number(merchantTransfer?.tokenAmount ?? merchantTransfer?.amount ?? 0)
        const sender = String(merchantTransfer?.fromUserAccount || merchantTransfer?.fromUser || '')

        // Tangem can deduct a tiny USDC service/gas fee from the amount requested.
        // Verify the entire same-transaction USDC outflow from the SAME sender:
        // merchant receipt + wallet fee(s) must equal the order total (within tiny rounding).
        const senderUsdcOutflow = transfers
          .filter(
            (t) =>
              String(t?.mint || '') === SOLANA_USDC_MINT && String(t?.fromUserAccount || t?.fromUser || '') === sender,
          )
          .reduce((sum, t) => sum + Number(t?.tokenAmount ?? t?.amount ?? 0), 0)

        const paymentTolerance = 0.05 // accept wallet/QR rounding from 5 cents below through 5 cents above
        const merchantShortfall = expectedUi - merchantAmount
        const autoOverpay = Math.max(25, expectedUi * 0.5)
        const directWithinTolerance =
          merchantAmount >= expectedUi - paymentTolerance && merchantAmount <= expectedUi + autoOverpay
        const totalMatches = Math.abs(senderUsdcOutflow - expectedUi) <= 0.000001

        if (directWithinTolerance) {
          console.log('MAXI MART PAYMENT MATCHED', 'helius-enhanced-fee-aware', candidate.signature, {
            expectedUsdc: expectedUi,
            merchantReceivedUsdc: merchantAmount,
            senderTotalUsdcOutflow: senderUsdcOutflow,
            inferredWalletFeeUsdc: Math.max(0, expectedUi - merchantAmount),
            discoveredBy: candidate.source,
          })
          return {
            signature: candidate.signature,
            receivedCents: Math.round(merchantAmount * 100),
            source: candidate.source,
          }
        }
      }
    } catch (error) {
      console.warn('Enhanced candidate verification failed', candidate.signature, error?.message || error)
    }
  }

  console.log('MAXI MART PAYMENT NOT FOUND', {
    requiredCents: Number(requiredCents),
    candidateCount: candidates.size,
    createdAfterMs,
    enhancedFallbackChecked: true,
    feeAware: true,
  })
  return ''
}

async function debugStorePayment(request, env, cors) {
  await requireManager(request, env)
  const body = await readJson(request)
  const signature = String(body.signature || '').trim()
  if (!/^[1-9A-HJ-NP-Za-km-z]{80,100}$/.test(signature))
    throw httpError(400, 'A valid Solana transaction signature is required.')

  const tx = await heliusRpc(env, 'getTransaction', [
    signature,
    { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 },
  ])
  if (!tx) return json({ success: true, inspection: { found: false } }, 200, cors)

  let enhanced = null
  try {
    const r = await fetch(`https://api.helius.xyz/v0/transactions/?api-key=${encodeURIComponent(env.HELIUS_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transactions: [signature] }),
    })
    const d = await r.json()
    enhanced = Array.isArray(d) ? d[0] || null : d
  } catch (error) {
    enhanced = { error: error?.message || String(error) }
  }

  let merchantTokenAccounts = []
  try {
    const a = await heliusRpc(env, 'getTokenAccountsByOwner', [
      MAXI_MART_USDC_WALLET,
      { mint: SOLANA_USDC_MINT },
      { encoding: 'jsonParsed', commitment: 'confirmed' },
    ])
    merchantTokenAccounts = (a?.value || []).map((x) => x?.pubkey).filter(Boolean)
  } catch {}

  const usdcPre = (tx.meta?.preTokenBalances || []).filter((x) => x.mint === SOLANA_USDC_MINT)
  const usdcPost = (tx.meta?.postTokenBalances || []).filter((x) => x.mint === SOLANA_USDC_MINT)
  const transfers = (enhanced?.tokenTransfers || []).map((t) => ({
    mint: t?.mint || null,
    tokenAmount: t?.tokenAmount ?? null,
    fromUserAccount: t?.fromUserAccount || null,
    toUserAccount: t?.toUserAccount || null,
    fromTokenAccount: t?.fromTokenAccount || null,
    toTokenAccount: t?.toTokenAccount || null,
  }))

  const inspection = {
    found: true,
    transactionError: tx.meta?.err || null,
    blockTime: tx.blockTime || null,
    blockTimeIso: tx.blockTime ? new Date(Number(tx.blockTime) * 1000).toISOString() : null,
    maxiWallet: MAXI_MART_USDC_WALLET,
    merchantTokenAccounts,
    usdcPre,
    usdcPost,
    enhancedType: enhanced?.type || null,
    enhancedDescription: enhanced?.description || null,
    enhancedTokenTransfers: transfers,
  }
  console.log('MAXI MART PAYMENT DIAGNOSTIC', inspection)
  return json({ success: true, inspection }, 200, cors)
}

async function submitStoreOrderToPrintify(env, row) {
  const items = JSON.parse(row.items_json || '[]')
  const body = {
    external_id: row.order_number,
    label: row.order_number,
    line_items: items.map((x, i) => ({
      product_id: x.productId,
      variant_id: Number(x.variantId),
      quantity: Number(x.quantity),
      external_id: `${row.order_number}-${i + 1}`,
    })),
    shipping_method: 1,
    send_shipping_notification: true,
    address_to: {
      first_name: row.customer_first_name,
      last_name: row.customer_last_name,
      email: row.customer_email,
      phone: row.customer_phone || '',
      country: row.country,
      region: row.region,
      address1: row.address1,
      address2: row.address2 || '',
      city: row.city,
      zip: row.postal_code,
    },
  }
  const created = await printifyApi(env, `/shops/${PRINTIFY_SHOP_ID}/orders.json`, 'POST', body)
  const printifyId = String(created?.id || created?.data?.id || '')
  if (!printifyId) throw new Error('Printify created the order but did not return an order ID.')
  return printifyId
}
async function syncStoreOrderCosts(env, db, row) {
  if (!row.printify_order_id) return row
  try {
    const p = await printifyApi(
      env,
      `/shops/${PRINTIFY_SHOP_ID}/orders/${encodeURIComponent(row.printify_order_id)}.json`,
    )
    const productCost = (p?.line_items || []).reduce((n, x) => n + Number(x.cost || 0) * Number(x.quantity || 1), 0)
    const shippingCost = Number(p?.total_shipping || 0)
    const tax = Number(p?.total_tax || 0)
    const profit = Math.max(0, Number(row.subtotal_cents) - productCost - tax)
    const milk = Math.floor(profit * 0.25)
    const shipment = (p?.shipments || [])[0] || {}
    await db
      .prepare(
        `UPDATE store_orders SET printify_status=?,printify_product_cost_cents=?,printify_shipping_cost_cents=?,printify_tax_cents=?,actual_profit_cents=?,milk_fund_cents=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
      )
      .bind(String(p?.status || ''), productCost, shippingCost, tax, profit, milk, row.id)
      .run()
    if (milk > 0)
      await db
        .prepare(
          `INSERT OR IGNORE INTO milk_fund_ledger(order_id,amount_cents,currency,entry_type,note) VALUES(?,?,'USDC','merch_profit_reserve',?)`,
        )
        .bind(row.id, milk, `25% of finalized merchandise profit for ${row.order_number}`)
        .run()
    return {
      ...row,
      printify_status: p?.status || row.printify_status,
      printify_product_cost_cents: productCost,
      printify_shipping_cost_cents: shippingCost,
      printify_tax_cents: tax,
      actual_profit_cents: profit,
      milk_fund_cents: milk,
      _shipment: shipment,
    }
  } catch (error) {
    console.warn('Printify order sync failed', row.order_number, error?.message || error)
    return row
  }
}
async function ensureStorePaymentRecoveryColumns(db) {
  const alters = [
    'ALTER TABLE store_orders ADD COLUMN payment_received_cents INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE store_orders ADD COLUMN payment_override INTEGER NOT NULL DEFAULT 0',
    "ALTER TABLE store_orders ADD COLUMN payment_note TEXT NOT NULL DEFAULT ''",
  ]
  for (const sql of alters) {
    try {
      await db.prepare(sql).run()
    } catch (error) {
      if (!/duplicate column|already exists/i.test(String(error?.message || error)))
        console.warn('Store recovery schema', error?.message || error)
    }
  }
}
async function markStoreOrderPaid(env, db, row, { signature, receivedCents, override = false, note = '' }) {
  await ensureStorePaymentRecoveryColumns(db)
  if (row.paid_at) return await db.prepare('SELECT * FROM store_orders WHERE id=?').bind(row.id).first()
  const received = Math.max(0, Number(receivedCents || row.total_cents || 0))
  await db
    .prepare(
      `UPDATE store_orders SET payment_signature=?,payment_received_cents=?,payment_override=?,payment_note=?,status='paid',paid_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
    .bind(String(signature || ''), received, override ? 1 : 0, String(note || '').slice(0, 500), row.id)
    .run()
  const paid = await db.prepare('SELECT * FROM store_orders WHERE id=?').bind(row.id).first()
  if (paid.store_mode !== 'test') {
    await sendStoreCustomerEmail(env, {
      to: paid.customer_email,
      subject: `MAXI MART payment received — ${paid.order_number}`,
      html: storePaidEmailHtml(paid),
    })
    await sendManagerEmail(env, {
      subject: `MAXI MART order awaiting approval — ${paid.order_number}`,
      html: `<p><strong>${escapeHtml(paid.order_number)}</strong> has been paid${override ? ' via manager confirmation' : ''} and is waiting for manager approval.</p><p>${escapeHtml(paid.customer_first_name)} ${escapeHtml(paid.customer_last_name)} · ${escapeHtml(paid.customer_email)}</p><p>Required: $${(Number(paid.total_cents || 0) / 100).toFixed(2)} USDC · Received: $${(received / 100).toFixed(2)} USDC</p>`,
    })
  }
  return paid
}
async function fulfillPaidStoreOrder(env, db, row) {
  if (row.store_mode === 'test') return { row, status: 'test_paid', printifyOrderId: '' }
  if (row.printify_order_id) return { row, status: row.status, printifyOrderId: row.printify_order_id }
  try {
    const printifyId = await submitStoreOrderToPrintify(env, row)
    await db
      .prepare(
        "UPDATE store_orders SET status='printify_created',printify_order_id=?,error_message='',printify_created_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      )
      .bind(printifyId, row.id)
      .run()
    let updated = await db.prepare('SELECT * FROM store_orders WHERE id=?').bind(row.id).first()
    await syncStoreOrderCosts(env, db, updated)
    await sendStoreCustomerEmail(env, {
      to: updated.customer_email,
      subject: `MAXI MART order approved — ${updated.order_number}`,
      html: storeApprovedEmailHtml(updated),
    })
    return { row: updated, status: 'printify_created', printifyOrderId: printifyId }
  } catch (error) {
    await db
      .prepare(
        "UPDATE store_orders SET status='paid_attention',error_message=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      )
      .bind(String(error.message || error).slice(0, 500), row.id)
      .run()
    throw error
  }
}
async function verifyStorePayment(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'store-verify-payment', 90, 3600)
  await ensureStorePaymentRecoveryColumns(env.DB)
  const b = await readJson(request),
    orderNumber = cleanStoreField(b.orderNumber, 80, 'Order number'),
    publicToken = cleanStoreField(b.publicToken, 100, 'Order token')
  let row = await env.DB.prepare('SELECT * FROM store_orders WHERE order_number=? AND public_token=?')
    .bind(orderNumber, publicToken)
    .first()
  if (!row) throw httpError(404, 'Order not found.')
  if (row.status !== 'pending_payment')
    return json(
      {
        success: true,
        paid: Boolean(row.paid_at),
        status: row.status,
        orderNumber,
        receivedCents: Number(row.payment_received_cents || 0),
      },
      200,
      cors,
    )
  const payment = await findVerifiedStorePayment(env, row.payment_reference, row.total_cents, row.created_at)
  if (!payment) return json({ success: true, paid: false, status: 'pending_payment', orderNumber }, 200, cors)
  const used = await env.DB.prepare('SELECT id FROM store_orders WHERE payment_signature=? AND id<>?')
    .bind(payment.signature, row.id)
    .first()
  if (used) throw httpError(409, 'This payment transaction has already been assigned to another order.')
  row = await markStoreOrderPaid(env, env.DB, row, {
    signature: payment.signature,
    receivedCents: payment.receivedCents,
  })
  const over = Math.max(0, Number(payment.receivedCents || 0) - Number(row.total_cents || 0))
  if (row.store_mode === 'test')
    return json(
      {
        success: true,
        paid: true,
        status: 'test_paid',
        orderNumber,
        signature: payment.signature,
        receivedCents: Number(payment.receivedCents || 0),
        overpaymentCents: over,
        message: 'TEST PAYMENT VERIFIED. No Printify order was created.',
      },
      200,
      cors,
    )
  return json(
    {
      success: true,
      paid: true,
      status: 'paid',
      orderNumber,
      signature: payment.signature,
      receivedCents: Number(payment.receivedCents || 0),
      overpaymentCents: over,
      message:
        over > 0
          ? `Payment verified. You sent $${(over / 100).toFixed(2)} extra; your order is still safely marked paid.`
          : 'Payment verified. Your order is waiting for MAXI MART manager approval before production.',
    },
    200,
    cors,
  )
}
async function recheckStoreOrderPayment(request, env, cors) {
  await requireManager(request, env)
  await ensureStorePaymentRecoveryColumns(env.DB)
  const b = await readJson(request),
    id = positiveId(b.orderId, 'Valid order ID required.')
  let row = await env.DB.prepare('SELECT * FROM store_orders WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Order not found.')
  if (row.paid_at)
    return json(
      { success: true, paid: true, status: row.status, message: 'This order is already marked paid.' },
      200,
      cors,
    )
  const payment = await findVerifiedStorePayment(env, row.payment_reference, row.total_cents, row.created_at)
  if (!payment)
    return json(
      {
        success: true,
        paid: false,
        status: row.status,
        message: 'No safe automatic payment match found. If you independently verified the funds, use MANUAL CONFIRM.',
      },
      200,
      cors,
    )
  const used = await env.DB.prepare('SELECT id FROM store_orders WHERE payment_signature=? AND id<>?')
    .bind(payment.signature, row.id)
    .first()
  if (used) throw httpError(409, 'This payment transaction is already assigned to another order.')
  row = await markStoreOrderPaid(env, env.DB, row, {
    signature: payment.signature,
    receivedCents: payment.receivedCents,
    note: 'Manager recheck',
  })
  return json(
    {
      success: true,
      paid: true,
      status: 'paid',
      receivedCents: Number(payment.receivedCents || 0),
      message: 'Payment found and order marked PAID.',
    },
    200,
    cors,
  )
}
async function manualConfirmStoreOrder(request, env, cors) {
  await requireManager(request, env)
  await ensureStorePaymentRecoveryColumns(env.DB)
  const b = await readJson(request),
    id = positiveId(b.orderId, 'Valid order ID required.'),
    note = cleanText(b.note, 500)
  let row = await env.DB.prepare('SELECT * FROM store_orders WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Order not found.')
  if (!row.paid_at)
    row = await markStoreOrderPaid(env, env.DB, row, {
      signature: `MANAGER-OVERRIDE-${crypto.randomUUID()}`,
      receivedCents: Number(b.receivedCents || row.total_cents),
      override: true,
      note: note || 'Manager independently verified funds received.',
    })
  const fulfilled = await fulfillPaidStoreOrder(env, env.DB, row)
  return json(
    {
      success: true,
      paid: true,
      status: fulfilled.status,
      printifyOrderId: fulfilled.printifyOrderId || '',
      message:
        fulfilled.status === 'printify_created'
          ? 'Payment manually confirmed, customer emailed, and order sent to Printify.'
          : 'Payment manually confirmed.',
    },
    200,
    cors,
  )
}
async function storeOrderStatus(request, env, cors) {
  requireDb(env)
  const url = new URL(request.url),
    orderNumber = String(url.searchParams.get('order') || ''),
    token = String(url.searchParams.get('token') || '')
  let row = await env.DB.prepare('SELECT * FROM store_orders WHERE order_number=? AND public_token=?')
    .bind(orderNumber, token)
    .first()
  if (!row) throw httpError(404, 'Order not found.')
  if (row.printify_order_id) row = await syncStoreOrderCosts(env, env.DB, row)
  return json(
    {
      success: true,
      orderNumber: row.order_number,
      status: row.status,
      printifyStatus: row.printify_status || '',
      paid: Boolean(row.paid_at),
      totalCents: Number(row.total_cents),
      milkFundCents: Number(row.milk_fund_cents || 0),
      tracking: row._shipment?.url || '',
      carrier: row._shipment?.carrier || '',
    },
    200,
    cors,
  )
}

async function getStoreVariantCostMap(env) {
  const map = new Map()
  try {
    const response = await printifyApi(env, `/shops/${PRINTIFY_SHOP_ID}/products.json?limit=50`)
    for (const product of response?.data || []) {
      if (!STORE_PRODUCTS[product.id]) continue
      for (const variant of product?.variants || []) {
        const cost = Number(variant?.cost)
        if (Number.isFinite(cost) && cost >= 0) map.set(`${product.id}:${Number(variant.id)}`, cost)
      }
    }
  } catch (error) {
    console.warn('Could not load current Printify variant costs', error?.message || error)
  }
  return map
}
function estimateStoreOrderProfit(row, costMap) {
  let productCost = 0,
    complete = true
  let items = []
  try {
    items = JSON.parse(row.items_json || '[]')
  } catch {
    items = []
  }
  for (const item of items) {
    const key = `${item.productId}:${Number(item.variantId)}`
    const cost = costMap.get(key)
    if (!Number.isFinite(cost)) {
      complete = false
      continue
    }
    productCost += cost * Number(item.quantity || 1)
  }
  if (!complete) return null
  const profit = Math.max(0, Number(row.subtotal_cents || 0) - productCost)
  return {
    productCostCents: productCost,
    profitCents: profit,
    milkFundCents: Math.floor(profit * 0.25),
  }
}

async function listAdminStoreOrders(request, env, cors) {
  await requireManager(request, env)
  await ensureStorePaymentRecoveryColumns(env.DB)
  const r = await env.DB.prepare('SELECT * FROM store_orders ORDER BY created_at DESC LIMIT 100').all()
  const costMap = await getStoreVariantCostMap(env)
  const rows = []

  for (const raw of r.results || []) {
    let row = raw
    if (row.printify_order_id) row = await syncStoreOrderCosts(env, env.DB, row)

    let productCostCents = Number(row.printify_product_cost_cents || 0)
    let profitCents = Number(row.actual_profit_cents || 0)
    let milkFundCents = Number(row.milk_fund_cents || 0)
    let profitEstimated = false

    // Before manager approval there is no Printify order yet, so use the live
    // Printify variant fulfillment cost to show the manager a useful estimate.
    if (!row.printify_order_id && row.status === 'paid') {
      const estimate = estimateStoreOrderProfit(row, costMap)
      if (estimate) {
        productCostCents = estimate.productCostCents
        profitCents = estimate.profitCents
        milkFundCents = estimate.milkFundCents
        profitEstimated = true
      }
    }

    rows.push({
      id: Number(row.id),
      orderNumber: row.order_number,
      status: row.status,
      mode: row.store_mode,
      email: row.customer_email,
      name: `${row.customer_first_name} ${row.customer_last_name}`,
      address: `${row.address1}${row.address2 ? ' ' + row.address2 : ''}, ${row.city}, ${row.region} ${row.postal_code}`,
      items: JSON.parse(row.items_json || '[]'),
      subtotalCents: Number(row.subtotal_cents),
      shippingCents: Number(row.shipping_cents),
      totalCents: Number(row.total_cents),
      paymentSignature: row.payment_signature || '',
      paymentReceivedCents: Number(row.payment_received_cents || 0),
      paymentOverride: Boolean(row.payment_override),
      paymentNote: row.payment_note || '',
      printifyOrderId: row.printify_order_id || '',
      printifyStatus: row.printify_status || '',
      productCostCents,
      taxCents: Number(row.printify_tax_cents || 0),
      profitCents,
      milkFundCents,
      profitEstimated,
      error: row.error_message || '',
      createdAt: row.created_at,
      paidAt: row.paid_at,
    })
  }

  const milk = await env.DB.prepare('SELECT COALESCE(SUM(amount_cents),0) total FROM milk_fund_ledger').first()
  return json({ success: true, milkFundReserveCents: Number(milk?.total || 0), orders: rows }, 200, cors)
}
async function approveStoreOrder(request, env, cors) {
  await requireManager(request, env)
  const b = await readJson(request),
    id = positiveId(b.orderId, 'Valid order ID required.')
  let row = await env.DB.prepare('SELECT * FROM store_orders WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Order not found.')
  if (!row.paid_at) throw httpError(409, 'This order has not been paid.')
  if (!['paid', 'paid_attention', 'printify_created'].includes(String(row.status || '')))
    throw httpError(409, `Order cannot be approved from status ${row.status}.`)
  const done = await fulfillPaidStoreOrder(env, env.DB, row)
  return json({ success: true, status: done.status, printifyOrderId: done.printifyOrderId || '' }, 200, cors)
}

async function retryStoreOrder(request, env, cors) {
  await requireManager(request, env)
  const b = await readJson(request),
    id = positiveId(b.orderId, 'Valid order ID required.')
  let row = await env.DB.prepare('SELECT * FROM store_orders WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Order not found.')
  if (!row.paid_at) throw httpError(409, 'This order has not been paid.')
  if (row.printify_order_id)
    return json({ success: true, status: row.status, printifyOrderId: row.printify_order_id }, 200, cors)
  if (row.store_mode === 'test') throw httpError(409, 'Test orders are intentionally never sent to Printify.')
  const printifyId = await submitStoreOrderToPrintify(env, row)
  await env.DB.prepare(
    "UPDATE store_orders SET status='printify_created',printify_order_id=?,error_message='',printify_created_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?",
  )
    .bind(printifyId, id)
    .run()
  row = await env.DB.prepare('SELECT * FROM store_orders WHERE id=?').bind(id).first()
  await syncStoreOrderCosts(env, env.DB, row)
  return json({ success: true, status: 'printify_created', printifyOrderId: printifyId }, 200, cors)
}

// ===== MAXI COMMUNITIES V1 =====
// Public discovery + NFT-bound community affiliation. $MAXI-only access is intentionally
// dormant until a mint address is configured and token gating is explicitly enabled.
async function ensureCommunityTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS community_settings (id INTEGER PRIMARY KEY CHECK(id=1),maxi_mint_address TEXT NOT NULL DEFAULT '',min_maxi_tokens INTEGER NOT NULL DEFAULT 500000,token_gate_live INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `INSERT OR IGNORE INTO community_settings(id,maxi_mint_address,min_maxi_tokens,token_gate_live) VALUES(1,'',500000,0)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_communities (ticker TEXT PRIMARY KEY,display_name TEXT NOT NULL,verified INTEGER NOT NULL DEFAULT 0,featured INTEGER NOT NULL DEFAULT 0,hidden INTEGER NOT NULL DEFAULT 0,image_path TEXT NOT NULL DEFAULT '',created_by_nft TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  // Existing installs predate community artwork. Add the column once without requiring a manual D1 migration.
  const communityColumns = await db.prepare(`PRAGMA table_info(maxi_communities)`).all()
  if (!(communityColumns.results || []).some((c) => String(c.name) === 'image_path')) {
    await db.prepare(`ALTER TABLE maxi_communities ADD COLUMN image_path TEXT NOT NULL DEFAULT ''`).run()
  }
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS community_memberships (nft_mint TEXT PRIMARY KEY,employee_id INTEGER NOT NULL,ticker TEXT NOT NULL,joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_community_memberships_ticker ON community_memberships(ticker)`).run()
}
function cleanCommunityTicker(value) {
  let t = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/^\$+/, '')
    .replace(/[^A-Z0-9_]/g, '')
    .slice(0, 16)
  if (!t || t.length < 2) throw httpError(400, 'Enter a community ticker, like $STUPID.')
  return t
}
function cleanCommunityImage(value) {
  const raw = String(value || '')
    .trim()
    .slice(0, 300)
  if (!raw) return ''
  // Manager can point to artwork committed inside /communities/ (ex: stupid.jpg)
  // or a direct HTTPS image. Block traversal, scripts, data URLs and unsupported file types.
  if (/^https:\/\//i.test(raw)) {
    try {
      const u = new URL(raw)
      if (u.protocol !== 'https:' || u.username || u.password) throw 0
      return u.toString()
    } catch {
      throw httpError(400, 'Community image must be a safe HTTPS image URL or a local filename such as stupid.jpg.')
    }
  }
  if (
    raw.includes('..') ||
    raw.startsWith('/') ||
    raw.includes('\\') ||
    !/[.](png|jpe?g|webp|gif)$/i.test(raw) ||
    !/^[A-Za-z0-9_./-]+$/.test(raw)
  ) {
    throw httpError(400, 'Use a local image filename/path such as stupid.jpg or assets/stupid.png.')
  }
  return raw
}
async function communityRows(db) {
  await ensureCommunityTables(db)
  const month = pacificDate().slice(0, 7) + '-01'
  const r = await db
    .prepare(
      `SELECT c.ticker,c.display_name,c.verified,c.featured,c.hidden,c.image_path,c.created_at,
    COUNT(DISTINCT m.nft_mint) members,
    COUNT(DISTINCT CASE WHEN e.status='ACTIVE' THEN m.nft_mint END) verified_mfs,
    (SELECT COUNT(*) FROM activity_feed a JOIN employees ae ON ae.id=a.employee_id JOIN community_memberships cm ON cm.nft_mint=ae.primary_nft_mint WHERE cm.ticker=c.ticker AND a.created_at>=?) activity_count,
    (SELECT COUNT(*) FROM entertainment_content ec JOIN employees ce ON ce.id=ec.employee_id JOIN community_memberships cm2 ON cm2.nft_mint=ce.primary_nft_mint WHERE cm2.ticker=c.ticker AND ec.status='published' AND ec.published_at>=?) published_count
    FROM maxi_communities c LEFT JOIN community_memberships m ON m.ticker=c.ticker LEFT JOIN employees e ON e.primary_nft_mint=m.nft_mint
    GROUP BY c.ticker ORDER BY c.featured DESC,(activity_count + published_count*3) DESC,members DESC,c.ticker ASC`,
    )
    .bind(month, month)
    .all()
  return (r.results || []).map((x) => ({
    ticker: x.ticker,
    displayName: x.display_name || `$${x.ticker} MAXIS`,
    verified: Boolean(x.verified),
    featured: Boolean(x.featured),
    hidden: Boolean(x.hidden),
    imagePath: x.image_path || '',
    members: Number(x.members || 0),
    verifiedMfs: Number(x.verified_mfs || 0),
    activity: Number(x.activity_count || 0),
    published: Number(x.published_count || 0),
    score: Number(x.activity_count || 0) + Number(x.published_count || 0) * 3,
    createdAt: x.created_at,
  }))
}
async function publicCommunities(request, url, env, cors) {
  requireDb(env)
  await ensureCommunityTables(env.DB)
  const settings = await env.DB.prepare('SELECT * FROM community_settings WHERE id=1').first()
  const tickerRaw = url.searchParams.get('ticker') || ''
  const rows = (await communityRows(env.DB)).filter((x) => !x.hidden)
  if (tickerRaw) {
    const ticker = cleanCommunityTicker(tickerRaw),
      community = rows.find((x) => x.ticker === ticker)
    if (!community) throw httpError(404, 'Community not found.')
    const members = await env.DB.prepare(
      `SELECT e.display_name,e.employee_number,e.primary_nft_name,e.primary_nft_image,e.primary_nft_mint,COALESCE(n.career_rank,'NEW HIRE') rank,COALESCE(n.total_xp,0) xp FROM community_memberships m JOIN employees e ON e.primary_nft_mint=m.nft_mint LEFT JOIN nft_careers n ON n.nft_mint=m.nft_mint WHERE m.ticker=? AND e.status='ACTIVE' ORDER BY n.total_xp DESC,e.display_name COLLATE NOCASE LIMIT 100`,
    )
      .bind(ticker)
      .all()
    return json(
      {
        success: true,
        settings: {
          minMaxiTokens: Number(settings?.min_maxi_tokens || 500000),
          tokenGateLive: Boolean(settings?.token_gate_live),
          maxiConfigured: Boolean(settings?.maxi_mint_address),
        },
        community,
        members: (members.results || []).map((x) => ({
          displayName: x.display_name,
          employeeNumber: x.employee_number,
          nftName: x.primary_nft_name,
          nftImage: normalizeImage(x.primary_nft_image),
          nftMint: x.primary_nft_mint,
          rank: x.rank,
          xp: Number(x.xp || 0),
        })),
      },
      200,
      cors,
    )
  }
  return json(
    {
      success: true,
      settings: {
        minMaxiTokens: Number(settings?.min_maxi_tokens || 500000),
        tokenGateLive: Boolean(settings?.token_gate_live),
        maxiConfigured: Boolean(settings?.maxi_mint_address),
      },
      communities: rows,
    },
    200,
    cors,
  )
}
async function communityMe(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureCommunityTables(env.DB)
  const e = await env.DB.prepare(
    'SELECT display_name,primary_nft_mint,primary_nft_name,primary_nft_image FROM employees WHERE id=?',
  )
    .bind(s.employee_id)
    .first()
  if (!e?.primary_nft_mint) throw httpError(409, 'Choose an active MF first.')
  const m = await env.DB.prepare('SELECT ticker,joined_at FROM community_memberships WHERE nft_mint=?')
    .bind(e.primary_nft_mint)
    .first()
  return json(
    {
      success: true,
      member: {
        displayName: e.display_name,
        nftMint: e.primary_nft_mint,
        nftName: e.primary_nft_name,
        nftImage: normalizeImage(e.primary_nft_image),
        ticker: m?.ticker || '',
        joinedAt: m?.joined_at || '',
      },
    },
    200,
    cors,
  )
}
async function repCommunity(request, env, cors) {
  const s = await requireSession(request, env),
    b = await readJson(request)
  await ensureCommunityTables(env.DB)
  const ticker = cleanCommunityTicker(b.ticker)
  const e = await env.DB.prepare("SELECT primary_nft_mint FROM employees WHERE id=? AND status='ACTIVE'")
    .bind(s.employee_id)
    .first()
  if (!e?.primary_nft_mint) throw httpError(409, 'Choose an active MF first.')
  await env.DB.prepare(
    `INSERT OR IGNORE INTO maxi_communities(ticker,display_name,created_by_nft,created_at,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(ticker, `$${ticker} MAXIS`, e.primary_nft_mint)
    .run()
  await env.DB.prepare(
    `INSERT INTO community_memberships(nft_mint,employee_id,ticker,joined_at,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(nft_mint) DO UPDATE SET employee_id=excluded.employee_id,ticker=excluded.ticker,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(e.primary_nft_mint, s.employee_id, ticker)
    .run()
  await addActivity(env.DB, s.employee_id, 'community', `started representing $${ticker}.`)
  return json({ success: true, ticker, message: `YOU ARE NOW A $${ticker} MAXI.` }, 200, cors)
}
async function adminCommunities(request, env, cors) {
  await requireManager(request, env)
  await ensureCommunityTables(env.DB)
  const settings = await env.DB.prepare('SELECT * FROM community_settings WHERE id=1').first()
  return json(
    {
      success: true,
      settings: {
        maxiMintAddress: settings?.maxi_mint_address || '',
        minMaxiTokens: Number(settings?.min_maxi_tokens || 500000),
        tokenGateLive: Boolean(settings?.token_gate_live),
      },
      communities: await communityRows(env.DB),
    },
    200,
    cors,
  )
}
async function adminCommunitySettings(request, env, cors) {
  await requireManager(request, env)
  await ensureCommunityTables(env.DB)
  const b = await readJson(request),
    min = Math.max(1, Math.min(1000000000000, Math.floor(Number(b.minMaxiTokens || 500000) || 500000))),
    mint = String(b.maxiMintAddress || '')
      .trim()
      .slice(0, 60),
    live = Boolean(b.tokenGateLive) && Boolean(mint)
  if (mint && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint))
    throw httpError(400, 'Enter a valid Solana $MAXI mint address or leave it blank.')
  await env.DB.prepare(
    `UPDATE community_settings SET maxi_mint_address=?,min_maxi_tokens=?,token_gate_live=?,updated_at=CURRENT_TIMESTAMP WHERE id=1`,
  )
    .bind(mint, min, live ? 1 : 0)
    .run()
  return json({ success: true, minMaxiTokens: min, maxiMintAddress: mint, tokenGateLive: live }, 200, cors)
}
async function adminCommunityUpdate(request, env, cors) {
  await requireManager(request, env)
  await ensureCommunityTables(env.DB)
  const b = await readJson(request),
    ticker = cleanCommunityTicker(b.ticker)
  const row = await env.DB.prepare('SELECT ticker FROM maxi_communities WHERE ticker=?').bind(ticker).first()
  if (!row) throw httpError(404, 'Community not found.')
  const imagePath = cleanCommunityImage(b.imagePath)
  await env.DB.prepare(
    `UPDATE maxi_communities SET verified=?,featured=?,hidden=?,display_name=?,image_path=?,updated_at=CURRENT_TIMESTAMP WHERE ticker=?`,
  )
    .bind(
      b.verified ? 1 : 0,
      b.featured ? 1 : 0,
      b.hidden ? 1 : 0,
      cleanText(b.displayName || `$${ticker} MAXIS`, 60, true),
      imagePath,
      ticker,
    )
    .run()
  return json({ success: true, ticker, imagePath }, 200, cors)
}

// ===== STUPID MAXI FRIENDS BOARD GAME V1 =====
// Additive only. Uses the existing D1 `DB` binding. No existing Employee, HR,
// Store, Printify, Helius or community tables/routes are modified.

const SMF_BOARD = Object.freeze([
  { type: 'start', name: 'CLOCK OUT' },
  { type: 'business', name: 'SIDE HUSTLE STAND', price: 250, rent: 60, upgrade: 180 },
  { type: 'maxi', name: 'MAXI DECISION' },
  { type: 'business', name: 'STUPID STUDIOS', price: 400, rent: 90, upgrade: 260 },
  { type: 'stupid', name: 'STUPID DECISION' },
  { type: 'business', name: 'MILK ROUTE', price: 520, rent: 120, upgrade: 330 },
  { type: 'business', name: 'MAXI MEDIA', price: 600, rent: 135, upgrade: 380 },
  { type: 'work', name: 'GO TO WORK' },
  { type: 'business', name: 'COMEDY CLUB', price: 650, rent: 150, upgrade: 410 },
  { type: 'maxi', name: 'MAXI DECISION' },
  { type: 'business', name: 'STUPID RECORDS', price: 720, rent: 165, upgrade: 460 },
  { type: 'business', name: 'SOLANA LAUNDROMAT', price: 780, rent: 180, upgrade: 500 },
  { type: 'stupid', name: 'STUPID DECISION' },
  { type: 'business', name: 'MF BURGER STAND', price: 850, rent: 200, upgrade: 550 },
  { type: 'bunker', name: "MAXI'S BUNKER" },
  { type: 'business', name: 'MAXI MARKETPLACE', price: 950, rent: 230, upgrade: 620 },
  { type: 'maxi', name: 'MAXI DECISION' },
  { type: 'business', name: 'MILK BAR', price: 1050, rent: 255, upgrade: 680 },
  { type: 'business', name: 'STUPID GAMING', price: 1150, rent: 285, upgrade: 760 },
  { type: 'stupid', name: 'STUPID DECISION' },
  { type: 'business', name: 'MAXI MART FRANCHISE', price: 1250, rent: 320, upgrade: 850 },
  { type: 'maxout', name: "MAXIN' OUT" },
  { type: 'business', name: 'STUPID TOWERS', price: 1400, rent: 360, upgrade: 950 },
  { type: 'maxi', name: 'MAXI DECISION' },
  { type: 'business', name: 'MAXI MANSION', price: 1550, rent: 410, upgrade: 1050 },
  { type: 'stupid', name: 'STUPID DECISION' },
  { type: 'business', name: 'THE STUPID FUND', price: 1700, rent: 470, upgrade: 1200 },
  { type: 'business', name: 'FINANCIAL FREEDOM HQ', price: 1900, rent: 540, upgrade: 1400 },
])
const SMF_MAXI_CARDS = Object.freeze([
  { title: 'THE MILK RUN', text: 'Maxi went to get milk again. Somehow you got stuck with the bill.', cash: -180 },
  { title: 'OLD BITCOIN WALLET', text: 'Maxi found a wallet he forgot existed behind a cereal box.', cash: 650 },
  { title: 'COSTCO MAXI', text: "Maxi bought 84 gallons because they were 'basically free in bulk.'", cash: -320 },
  {
    title: 'DAD ADVICE',
    text: 'Maxi gives terrible financial advice. You ignore it and accidentally profit.',
    cash: 280,
  },
  { title: 'MISSING AGAIN', text: 'Maxi disappears. You inherit his weekend responsibilities.', skip: 1 },
  { title: 'MILK ARBITRAGE', text: 'Against all logic, the milk trade worked.', cash: 420 },
  { title: 'MAXI MART EMERGENCY', text: 'The night shift called out. You have to cover.', goWork: true },
  { title: 'BOOMER BAG', text: 'Maxi refuses to sell anything and one of his ancient bags pumps.', cash: 500 },
])
const SMF_STUPID_CARDS = Object.freeze([
  { title: 'VIRAL CLIP', text: 'One stupid clip hits the algorithm. Collect creator money.', cash: 350 },
  { title: 'RUGGED YOURSELF', text: 'You aped first and researched never.', cash: -300 },
  { title: 'COMMUNITY PULLS UP', text: 'The gang supports your new business.', cash: 250 },
  { title: 'PARKING TICKET', text: 'You parked in front of Maxi Mart for 11 hours.', cash: -120 },
  { title: 'GOOD STUPID IDEA', text: 'The idea sounded terrible, which is exactly why it worked.', cash: 400 },
  { title: 'GROUP CHAT DISTRACTION', text: 'You spent your entire workday arguing about nothing.', skip: 1 },
  { title: 'SOLD TOO EARLY', text: 'Pain.', cash: -220 },
  { title: 'FRIEND COVERS SHIFT', text: 'Somebody covers your next Maxi Mart shift.', workPass: true },
])
const SMF_CHARACTERS = new Set(['fooly', 'icy', 'stacey', 'konrad'])

async function ensureBoardGameTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS board_game_rooms (
    room_code TEXT PRIMARY KEY,
    state_json TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL
  )`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_board_game_rooms_expires ON board_game_rooms(expires_at)`).run()
}
function smfCleanName(value) {
  const name = String(value || '')
    .trim()
    .replace(/[^\w .'-]/g, '')
    .slice(0, 16)
  if (!name) throw httpError(400, 'Pick a player name.')
  return name
}
function smfCharacter(value) {
  const c = String(value || '').toLowerCase()
  return SMF_CHARACTERS.has(c) ? c : 'fooly'
}
function smfRoomCode(value) {
  const code = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6)
  if (code.length !== 6) throw httpError(400, 'Enter a valid 6-character room code.')
  return code
}
function smfRandomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  for (const b of bytes) out += chars[b % chars.length]
  return out
}
function smfToken() {
  return crypto.randomUUID() + crypto.randomUUID()
}
function smfDice() {
  const b = new Uint8Array(2)
  crypto.getRandomValues(b)
  return [1 + (b[0] % 6), 1 + (b[1] % 6)]
}
function smfCard(deck) {
  const b = new Uint8Array(1)
  crypto.getRandomValues(b)
  return deck[b[0] % deck.length]
}
function smfEventId() {
  return crypto.randomUUID()
}
function smfPublicState(state, viewerToken) {
  // Tokens are stripped from every player except the requesting player. The
  // requesting player's token is preserved client-side so it can identify itself.
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, token: p.token === viewerToken ? p.token : '' })),
    pending: state.pending
      ? { ...state.pending, playerToken: state.pending.playerToken === viewerToken ? viewerToken : '' }
      : null,
  }
}
async function smfLoadRoom(db, code) {
  const row = await db
    .prepare('SELECT state_json,version,expires_at FROM board_game_rooms WHERE room_code=?')
    .bind(code)
    .first()
  if (!row) throw httpError(404, 'Board game room not found.')
  if (Date.parse(String(row.expires_at || '')) < Date.now()) throw httpError(410, 'This board game room expired.')
  const state = JSON.parse(row.state_json)
  state.version = Number(row.version || 1)
  return state
}
async function smfSaveRoom(db, state) {
  const nextVersion = Number(state.version || 1) + 1
  state.version = nextVersion
  await db
    .prepare(
      "UPDATE board_game_rooms SET state_json=?,version=?,updated_at=CURRENT_TIMESTAMP,expires_at=datetime('now','+6 hours') WHERE room_code=?",
    )
    .bind(JSON.stringify(state), nextVersion, state.roomCode)
    .run()
}
function smfFindPlayer(state, token) {
  const p = state.players.find((x) => x.token === String(token || ''))
  if (!p) throw httpError(403, 'You are not a player in this room.')
  return p
}
function smfTurnPlayer(state) {
  const p = state.players[state.turnIndex]
  if (!p) throw httpError(409, 'Current player is unavailable.')
  return p
}
function smfNetWorth(state, p) {
  return (
    Number(p.cash || 0) +
    (p.properties || []).reduce((sum, i) => {
      const b = SMF_BOARD[i],
        owned = state.board[i]
      return sum + Number(b?.price || 0) + Number(owned?.level || 0) * Number(b?.upgrade || 0)
    }, 0)
  )
}
function smfLog(state, text) {
  state.log = state.log || []
  state.log.push(String(text).slice(0, 180))
  if (state.log.length > 40) state.log = state.log.slice(-40)
}
function smfCheckBankruptcy(state, p) {
  if (p.cash > 0) return
  if (!(p.properties || []).length) {
    p.bankrupt = true
    p.cash = 0
    smfLog(state, `${p.name} is completely broke.`)
    return
  }
  const idx = p.properties.pop(),
    b = SMF_BOARD[idx]
  p.cash += Math.round(b.price * 0.55)
  state.board[idx] = null
  smfLog(state, `${p.name} panic-sold ${b.name}.`)
}
function smfCheckWinner(state, p) {
  const worth = smfNetWorth(state, p)
  if (worth >= 10000) {
    state.status = 'finished'
    state.winner = { name: p.name, character: p.character, netWorth: worth }
    state.pending = null
    smfLog(state, `${p.name} reached FINANCIAL FREEDOM.`)
    return true
  }
  return false
}
function smfRequireOwnTurn(state, p) {
  if (state.status !== 'playing') throw httpError(409, 'The game has not started.')
  if (smfTurnPlayer(state).token !== p.token) throw httpError(409, 'It is not your turn.')
}
function smfAdvanceTurn(state) {
  let tries = 0
  do {
    state.turnIndex = (state.turnIndex + 1) % state.players.length
    tries++
  } while (state.players[state.turnIndex]?.bankrupt && tries <= state.players.length)
  state.rolled = false
  state.lastDice = [0, 0]
  state.pending = null
}
function smfSendToWork(state, p) {
  p.pos = 7
  p.inWork = true
  p.workTurns = 0
  smfLog(state, `${p.name} got sent to Maxi Mart. Welcome to the 9-to-5.`)
}
function smfResolveCard(state, p, card, label) {
  if (card.cash) {
    p.cash += card.cash
    smfLog(state, `${p.name}: ${card.title} (${card.cash >= 0 ? '+' : ''}$${Math.abs(card.cash)})`)
  }
  if (card.skip) {
    p.skip = (p.skip || 0) + card.skip
    smfLog(state, `${p.name} will miss the next turn.`)
  }
  if (card.workPass) {
    p.workPass = true
    smfLog(state, `${p.name} got a COVER MY SHIFT pass.`)
  }
  if (card.goWork) smfSendToWork(state, p)
  smfCheckBankruptcy(state, p)
  state.pending = {
    id: smfEventId(),
    playerToken: p.token,
    kind: 'ack',
    type: label,
    title: card.title,
    text: card.text,
    meta: card.cash ? `${card.cash >= 0 ? '+' : ''}$${Math.abs(card.cash)}` : '',
  }
}
function smfResolveLanding(state, p) {
  const i = p.pos,
    s = SMF_BOARD[i]
  smfLog(state, `${p.name} landed on ${s.name}.`)
  if (s.type === 'business') {
    const owned = state.board[i]
    if (!owned) {
      if (p.cash < s.price) {
        state.pending = {
          id: smfEventId(),
          playerToken: p.token,
          kind: 'ack',
          type: 'BUSINESS OPPORTUNITY',
          title: s.name,
          text: 'You cannot afford this one yet.',
          meta: `PRICE $${s.price}`,
        }
        return
      }
      state.pending = {
        id: smfEventId(),
        playerToken: p.token,
        kind: 'business-buy',
        space: i,
        type: 'BUSINESS OPPORTUNITY',
        title: s.name,
        text: 'Another perfectly questionable business opportunity.',
        meta: `PRICE $${s.price} · BASE INCOME $${s.rent}`,
      }
      return
    }
    if (owned.owner === state.turnIndex) {
      const cost = Math.round(s.upgrade * (1 + Number(owned.level || 0) * 0.45))
      state.pending = {
        id: smfEventId(),
        playerToken: p.token,
        kind: 'business-upgrade',
        space: i,
        cost,
        type: 'MAX YOUR BUSINESS',
        title: s.name,
        text: 'You already own this. Make the dumb idea bigger.',
        meta: `UPGRADE $${cost}`,
      }
      return
    }
    const owner = state.players[owned.owner],
      due = Math.round(s.rent * (1 + Number(owned.level || 0) * 0.75)),
      paid = Math.min(p.cash, due)
    p.cash -= paid
    owner.cash += paid
    smfLog(state, `${p.name} paid ${owner.name} $${paid}.`)
    smfCheckBankruptcy(state, p)
    smfCheckWinner(state, owner)
    state.pending = {
      id: smfEventId(),
      playerToken: p.token,
      kind: 'ack',
      type: 'PAY THE ENTREPRENEUR',
      title: s.name,
      text: `${owner.name} owns this business. You are now a customer.`,
      meta: `$${paid} LEFT YOUR POCKET`,
    }
    return
  }
  if (s.type === 'maxi') {
    smfResolveCard(state, p, smfCard(SMF_MAXI_CARDS), 'MAXI DECISION')
    return
  }
  if (s.type === 'stupid') {
    smfResolveCard(state, p, smfCard(SMF_STUPID_CARDS), 'STUPID DECISION')
    return
  }
  if (s.type === 'work') {
    smfSendToWork(state, p)
    state.pending = {
      id: smfEventId(),
      playerToken: p.token,
      kind: 'ack',
      type: 'GO TO WORK',
      title: 'MAXI MART',
      text: 'Your dreams of financial freedom have been temporarily replaced by an employee badge and fluorescent lighting.',
      meta: 'WORK 2 TURNS · EARN $120 PER SHIFT',
    }
    return
  }
  if (s.type === 'bunker') {
    const b = new Uint8Array(2)
    crypto.getRandomValues(b)
    const found = 150 + ((b[0] * 256 + b[1]) % 451)
    p.cash += found
    smfLog(state, `${p.name} found $${found} in Maxi's bunker.`)
    state.pending = {
      id: smfEventId(),
      playerToken: p.token,
      kind: 'ack',
      type: 'MAXI LORE',
      title: "MAXI'S BUNKER",
      text: 'You found old receipts, canned milk and money Maxi forgot about.',
      meta: `FOUND $${found}`,
    }
    return
  }
  if (s.type === 'maxout') {
    const stake = Math.min(500, Math.max(100, Math.floor(p.cash * 0.25)))
    if (p.cash < 100) {
      state.pending = {
        id: smfEventId(),
        playerToken: p.token,
        kind: 'ack',
        type: "MAXIN' OUT",
        title: 'NOT ENOUGH TO MAX',
        text: 'You need at least $100 to make an irresponsible decision.',
        meta: '',
      }
      return
    }
    state.pending = {
      id: smfEventId(),
      playerToken: p.token,
      kind: 'max-out',
      stake,
      type: "MAXIN' OUT",
      title: 'DOUBLE OR REGRET IT',
      text: `Risk $${stake} on a 50/50 Maxi Decision. Because moderation is not the brand.`,
      meta: `WIN +$${stake} · LOSE -$${stake}`,
    }
    return
  }
  if (s.type === 'start') {
    p.cash += 100
    smfLog(state, `${p.name} found $100 under the time clock.`)
  }
  smfCheckWinner(state, p)
}
async function createBoardGameRoom(request, env, cors) {
  requireDb(env)
  await ensureBoardGameTables(env.DB)
  await securityRateLimit(request, env, 'board-game-create', 20, 3600)
  const b = await readJson(request),
    name = smfCleanName(b.name),
    character = smfCharacter(b.character),
    token = smfToken()
  let code = ''
  for (let i = 0; i < 8; i++) {
    const candidate = smfRandomCode()
    const exists = await env.DB.prepare('SELECT 1 ok FROM board_game_rooms WHERE room_code=?').bind(candidate).first()
    if (!exists) {
      code = candidate
      break
    }
  }
  if (!code) throw httpError(503, 'Could not create a room. Try again.')
  const state = {
    roomCode: code,
    status: 'lobby',
    players: [
      {
        token,
        name,
        character,
        host: true,
        cash: 2000,
        pos: 0,
        properties: [],
        skip: 0,
        inWork: false,
        workTurns: 0,
        workPass: false,
        bankrupt: false,
      },
    ],
    board: Array(SMF_BOARD.length).fill(null),
    turnIndex: 0,
    rolled: false,
    lastDice: [0, 0],
    pending: null,
    log: [`${name} opened the break room.`],
    winner: null,
    version: 1,
  }
  await env.DB.prepare(
    "INSERT INTO board_game_rooms(room_code,state_json,version,expires_at) VALUES(?,?,1,datetime('now','+6 hours'))",
  )
    .bind(code, JSON.stringify(state))
    .run()
  return json({ success: true, roomCode: code, playerToken: token, state: smfPublicState(state, token) }, 201, cors)
}
async function joinBoardGameRoom(request, env, cors) {
  requireDb(env)
  await ensureBoardGameTables(env.DB)
  await securityRateLimit(request, env, 'board-game-join', 40, 3600)
  const b = await readJson(request),
    code = smfRoomCode(b.roomCode),
    name = smfCleanName(b.name),
    character = smfCharacter(b.character),
    state = await smfLoadRoom(env.DB, code)
  if (state.status !== 'lobby') throw httpError(409, 'That shift already started.')
  if (state.players.length >= 4) throw httpError(409, 'This room is full.')
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    throw httpError(409, 'Someone in this room already has that name.')
  const token = smfToken()
  state.players.push({
    token,
    name,
    character,
    host: false,
    cash: 2000,
    pos: 0,
    properties: [],
    skip: 0,
    inWork: false,
    workTurns: 0,
    workPass: false,
    bankrupt: false,
  })
  smfLog(state, `${name} clocked into the break room.`)
  await smfSaveRoom(env.DB, state)
  return json({ success: true, roomCode: code, playerToken: token, state: smfPublicState(state, token) }, 200, cors)
}
async function getBoardGameState(request, url, env, cors) {
  requireDb(env)
  await ensureBoardGameTables(env.DB)
  const code = smfRoomCode(url.searchParams.get('room')),
    token = String(url.searchParams.get('playerToken') || ''),
    state = await smfLoadRoom(env.DB, code)
  smfFindPlayer(state, token)
  return json({ success: true, state: smfPublicState(state, token) }, 200, cors)
}
async function boardGameAction(request, env, cors) {
  requireDb(env)
  await ensureBoardGameTables(env.DB)
  await securityRateLimit(request, env, 'board-game-action', 180, 60)
  const b = await readJson(request),
    code = smfRoomCode(b.roomCode),
    token = String(b.playerToken || ''),
    type = String(b.type || ''),
    state = await smfLoadRoom(env.DB, code),
    p = smfFindPlayer(state, token)
  if (type === 'start') {
    if (!p.host) throw httpError(403, 'Only the room manager can start the game.')
    if (state.status !== 'lobby') throw httpError(409, 'The game already started.')
    if (state.players.length < 2) throw httpError(409, 'At least 2 players are required.')
    state.status = 'playing'
    state.turnIndex = 0
    state.rolled = false
    smfLog(state, 'The shift started. Everybody has $2,000 and a dream.')
  } else if (type === 'roll') {
    smfRequireOwnTurn(state, p)
    if (state.rolled) throw httpError(409, 'You already rolled.')
    if (state.pending) throw httpError(409, 'Finish the current decision first.')
    if (p.skip > 0) {
      p.skip--
      state.rolled = true
      smfLog(state, `${p.name} lost the turn.`)
    } else if (p.inWork) {
      if (p.workPass) {
        p.workPass = false
        p.inWork = false
        p.workTurns = 0
        smfLog(state, `${p.name} used a COVER MY SHIFT pass and escaped Maxi Mart.`)
      } else {
        p.workTurns++
        p.cash += 120
        state.rolled = true
        smfLog(state, `${p.name} worked an 8-hour Maxi Mart shift and made $120.`)
        if (p.workTurns >= 2) {
          p.inWork = false
          p.workTurns = 0
          smfLog(state, `${p.name} finished the sentence and CLOCKED OUT.`)
        }
      }
    }
    if (!state.rolled) {
      const dice = smfDice(),
        steps = dice[0] + dice[1],
        old = p.pos,
        next = (old + steps) % SMF_BOARD.length
      state.lastDice = dice
      state.rolled = true
      if (next < old) {
        p.cash += 250
        smfLog(state, `${p.name} CLOCKED OUT and collected $250.`)
      }
      p.pos = next
      smfResolveLanding(state, p)
    }
  } else if (['buy', 'upgrade', 'decline', 'max-out', 'ack'].includes(type)) {
    smfRequireOwnTurn(state, p)
    const pending = state.pending
    if (!pending || pending.playerToken !== p.token) throw httpError(409, 'There is no decision waiting for you.')
    if (type === 'buy') {
      if (pending.kind !== 'business-buy') throw httpError(409, 'That purchase is not available.')
      const i = pending.space,
        s = SMF_BOARD[i]
      if (p.cash < s.price) throw httpError(409, 'You cannot afford this business.')
      p.cash -= s.price
      state.board[i] = { owner: state.turnIndex, level: 0 }
      p.properties.push(i)
      smfLog(state, `${p.name} bought ${s.name} for $${s.price}.`)
    } else if (type === 'upgrade') {
      if (pending.kind !== 'business-upgrade') throw httpError(409, 'That upgrade is not available.')
      const i = pending.space,
        owned = state.board[i]
      if (!owned || owned.owner !== state.turnIndex) throw httpError(409, 'You do not own this business.')
      if (p.cash < pending.cost) throw httpError(409, 'You cannot afford this upgrade.')
      p.cash -= pending.cost
      owned.level = Number(owned.level || 0) + 1
      smfLog(state, `${p.name} upgraded ${SMF_BOARD[i].name}.`)
    } else if (type === 'max-out') {
      if (pending.kind !== 'max-out') throw httpError(409, 'There is nothing to max out.')
      const r = new Uint8Array(1)
      crypto.getRandomValues(r)
      const win = r[0] % 2 === 0
      p.cash += win ? pending.stake : -pending.stake
      smfLog(state, `${p.name} maxed out and ${win ? 'WON' : 'LOST'} $${pending.stake}.`)
      smfCheckBankruptcy(state, p)
    }
    state.pending = null
    smfCheckWinner(state, p)
  } else if (type === 'end-turn') {
    smfRequireOwnTurn(state, p)
    if (!state.rolled) throw httpError(409, 'Roll before ending your turn.')
    if (state.pending) throw httpError(409, 'Finish the current decision first.')
    smfAdvanceTurn(state)
  } else throw httpError(400, 'Unknown board game action.')
  await smfSaveRoom(env.DB, state)
  return json({ success: true, state: smfPublicState(state, token) }, 200, cors)
}

// ===== THE CAREER — NFT-BOUND LIFESTYLE PROGRESSION V1 =====
// Additive architecture: existing wallet auth, store, Printify, Content Desk, gaming,
// HR and community routes remain intact. Career state is keyed by NFT mint so it follows
// the character when the NFT is transferred.
const CAREER_RANKS = Object.freeze([
  { key: 'THE_MAXI', name: 'THE MAXI', xp: 1000, shifts: 365, milestones: 0 },
  { key: 'GENERAL_MANAGER', name: 'GENERAL MANAGER', xp: 750, shifts: 270, milestones: 0 },
  { key: 'MANAGER', name: 'MANAGER', xp: 500, shifts: 180, milestones: 0 },
  { key: 'SHIFT_LEAD', name: 'SHIFT LEAD', xp: 250, shifts: 90, milestones: 0 },
  { key: 'EMPLOYEE', name: 'EMPLOYEE', xp: 100, shifts: 30, milestones: 0 },
  { key: 'NEW_HIRE', name: 'NEW HIRE', xp: 0, shifts: 0, milestones: 0 },
])
const CAREER_MANUAL_AWARDS = Object.freeze({
  work_board: { xp: 10, label: 'Completed Work Board assignment', badge: 'CLOCKED_IN' },
  tournament: { xp: 5, label: 'Official tournament participation', badge: 'GAMER' },
  podium: { xp: 10, label: 'Official tournament podium', badge: 'PODIUM' },
  win: { xp: 10, label: 'Official tournament victory', badge: 'CHAMPION' },
  maxi_radio: { xp: 10, label: 'Featured on Maxi Radio', badge: 'ON_AIR' },
  teaching: { xp: 10, label: 'Taught at Maxi University', badge: 'TRAINER' },
  community_event: { xp: 5, label: 'Official community event', badge: 'SHOWED_UP' },
  major_contribution: { xp: 15, label: 'Major Stupid MFs contribution', badge: 'CONTRIBUTOR' },
})
const UNIVERSITY_CATALOG = Object.freeze([
  {
    id: 'find-your-lane',
    title: 'Find Your Online Lane',
    category: 'Personal Branding',
    format: 'written',
    access: 'free',
    level: 'NEW HIRE',
    summary: 'Figure out what you want to be known for and choose a lane you can actually stick with.',
  },
  {
    id: 'online-identity',
    title: 'Build an Online Identity People Remember',
    category: 'Personal Branding',
    format: 'written',
    access: 'free',
    level: 'NEW HIRE',
    summary: 'Turn your MF, bio, voice and interests into one recognizable online identity.',
  },
  {
    id: 'first-30-days',
    title: 'Your First 30 Days of Posting',
    category: 'Content',
    format: 'written',
    access: 'free',
    level: 'NEW HIRE',
    summary: 'A simple consistency plan that helps you learn without turning your account into spam.',
  },
  {
    id: 'gaming-brand',
    title: 'Build a Gaming Identity',
    category: 'Gaming & Streaming',
    format: 'video',
    access: 'holder',
    level: 'EMPLOYEE',
    summary: 'Build a recognizable gamer profile instead of just uploading random clips.',
  },
  {
    id: 'clips-that-hit',
    title: 'Make Clips People Actually Watch',
    category: 'Content',
    format: 'video',
    access: 'holder',
    level: 'EMPLOYEE',
    summary: 'Hooks, pacing, captions and selecting moments worth posting.',
  },
  {
    id: 'faceless-brand',
    title: 'Build a Brand Without Showing Your Face',
    category: 'Personal Branding',
    format: 'video',
    access: 'holder',
    level: 'EMPLOYEE',
    summary: 'Use character identity, voice and repeatable formats without becoming a face-first creator.',
  },
  {
    id: 'artist-release',
    title: 'Artist Release Strategy',
    category: 'Music & Artists',
    format: 'live',
    access: 'holder',
    level: 'SHIFT LEAD',
    summary: 'Plan releases like a campaign and turn every song into weeks of useful content.',
  },
  {
    id: 'stream-zero',
    title: 'Streaming When Nobody Is Watching',
    category: 'Gaming & Streaming',
    format: 'live',
    access: 'holder',
    level: 'SHIFT LEAD',
    summary: 'Build the habits, clips and community loops that make early streams worth doing.',
  },
  {
    id: 'brand-to-business',
    title: 'Turn Attention Into a Business',
    category: 'Business & Monetization',
    format: 'masterclass',
    access: 'holder',
    level: 'MANAGER',
    summary: 'Package your skills, audience and proof of work into real opportunities without becoming a salesman.',
  },
  {
    id: 'teach-your-lane',
    title: 'Become Maxi University Faculty',
    category: 'Community',
    format: 'workshop',
    access: 'holder',
    level: 'GENERAL MANAGER',
    summary: 'Turn what you learned into a useful class for the next group of employees.',
  },
])

async function ensureCareerTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS nft_careers (
    nft_mint TEXT PRIMARY KEY,
    nft_name TEXT NOT NULL DEFAULT 'Stupid MF',
    nft_image TEXT NOT NULL DEFAULT '',
    total_xp INTEGER NOT NULL DEFAULT 0,
    total_clock_ins INTEGER NOT NULL DEFAULT 0,
    current_streak INTEGER NOT NULL DEFAULT 0,
    longest_streak INTEGER NOT NULL DEFAULT 0,
    last_clock_in_date TEXT,
    career_rank TEXT NOT NULL DEFAULT 'NEW HIRE',
    career_started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    retired_at TEXT,
    prestige INTEGER NOT NULL DEFAULT 0,
    is_alpha INTEGER NOT NULL DEFAULT 0,
    career_reach INTEGER NOT NULL DEFAULT 0,
    viral_posts INTEGER NOT NULL DEFAULT 0,
    best_reach INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS career_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,nft_mint TEXT NOT NULL,employee_id INTEGER,event_type TEXT NOT NULL,
    title TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '',xp_delta INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_career_events_mint ON career_events(nft_mint,created_at)`).run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS career_badges (
    nft_mint TEXT NOT NULL,badge_key TEXT NOT NULL,badge_name TEXT NOT NULL,earned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    detail TEXT NOT NULL DEFAULT '',PRIMARY KEY(nft_mint,badge_key)
  )`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS career_xp_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,nft_mint TEXT NOT NULL,employee_id INTEGER,source_type TEXT NOT NULL,source_id TEXT NOT NULL,
    xp INTEGER NOT NULL,label TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(nft_mint,source_type,source_id)
  )`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_career_xp_mint_time ON career_xp_ledger(nft_mint,created_at)`).run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS career_assessments (
    nft_mint TEXT PRIMARY KEY,employee_id INTEGER,answers_json TEXT NOT NULL,primary_lane TEXT NOT NULL,secondary_lane TEXT NOT NULL,
    lane_scores_json TEXT NOT NULL,goal TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS career_social_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER NOT NULL,nft_mint TEXT NOT NULL,post_url TEXT NOT NULL,caption TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',views INTEGER NOT NULL DEFAULT 0,manager_note TEXT NOT NULL DEFAULT '',xp_awarded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,reviewed_at TEXT,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_career_social_status ON career_social_submissions(status,created_at)`)
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS coworker_milk (
    id INTEGER PRIMARY KEY AUTOINCREMENT,sender_employee_id INTEGER NOT NULL,recipient_nft_mint TEXT NOT NULL,month_key TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(sender_employee_id,recipient_nft_mint,month_key)
  )`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS university_progress (
    nft_mint TEXT NOT NULL,course_code TEXT NOT NULL,completed INTEGER NOT NULL DEFAULT 0,reflection TEXT NOT NULL DEFAULT '',
    completed_at TEXT,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(nft_mint,course_code)
  )`,
    )
    .run()
}
function emptyCareerSummary() {
  return {
    totalXp: 0,
    totalClockIns: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastClockInDate: null,
    rank: 'NEW HIRE',
    rankKey: 'NEW_HIRE',
    nextRank: 'EMPLOYEE',
    nextXp: 100,
    nextShifts: 30,
    milestones: 0,
    progressPercent: 0,
    retired: false,
    retiredAt: null,
    prestige: 0,
    isAlpha: false,
    careerReach: 0,
    viralPosts: 0,
    bestReach: 0,
    badges: [],
    assessmentCompleted: false,
    recommendedLanes: [],
    careerStartedAt: null,
  }
}
async function createCareerFromLegacy(db, nft, employeeId, legacy = null) {
  await ensureCareerTables(db)
  const exists = await db.prepare('SELECT nft_mint FROM nft_careers WHERE nft_mint=?').bind(nft.mint).first()
  if (exists) return
  const xp = Number(legacy?.total_xp || 0),
    shifts = Number(legacy?.total_clock_ins || 0),
    current = Number(legacy?.current_streak || 0),
    longest = Number(legacy?.longest_streak || 0),
    last = legacy?.last_clock_in_date || null
  await db
    .prepare(
      `INSERT INTO nft_careers(nft_mint,nft_name,nft_image,total_xp,total_clock_ins,current_streak,longest_streak,last_clock_in_date,is_alpha,career_started_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
    .bind(
      nft.mint,
      nft.name || 'Stupid MF',
      normalizeImage(nft.image),
      xp,
      shifts,
      current,
      longest,
      last,
      nft.isAlpha ? 1 : 0,
    )
    .run()
  await addCareerEvent(
    db,
    nft.mint,
    employeeId,
    'career_started',
    'CAREER STARTED',
    'Your Stupid MF joined Maxi Friends.',
    0,
  )
  await refreshCareerBadgesAndRank(db, nft.mint, employeeId)
}
async function ensureNftCareer(db, nft, employeeId, allowLegacy = false) {
  await ensureCareerTables(db)
  let c = await db.prepare('SELECT * FROM nft_careers WHERE nft_mint=?').bind(nft.mint).first()
  if (!c) {
    const legacy = allowLegacy
      ? await db.prepare('SELECT * FROM employee_stats WHERE employee_id=?').bind(employeeId).first()
      : null
    await createCareerFromLegacy(db, nft, employeeId, legacy)
  }
  await db
    .prepare(
      `UPDATE nft_careers SET nft_name=?,nft_image=?,is_alpha=CASE WHEN ?=1 THEN 1 ELSE is_alpha END,updated_at=CURRENT_TIMESTAMP WHERE nft_mint=?`,
    )
    .bind(nft.name || 'Stupid MF', normalizeImage(nft.image), nft.isAlpha ? 1 : 0, nft.mint)
    .run()
}
async function addCareerEvent(db, mint, employeeId, type, title, detail = '', xpDelta = 0) {
  await db
    .prepare(
      `INSERT INTO career_events(nft_mint,employee_id,event_type,title,detail,xp_delta,created_at) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
    )
    .bind(
      mint,
      employeeId || null,
      String(type).slice(0, 40),
      String(title).slice(0, 120),
      String(detail || '').slice(0, 400),
      Number(xpDelta || 0),
    )
    .run()
}
async function addCareerBadge(db, mint, key, name, employeeId, detail = '') {
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO career_badges(nft_mint,badge_key,badge_name,detail,earned_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)`,
    )
    .bind(mint, key, name, detail)
    .run()
  if (Number(r.meta?.changes || 0) > 0) await addCareerEvent(db, mint, employeeId, 'achievement', name, detail, 0)
  return Number(r.meta?.changes || 0) > 0
}
async function milestoneCount(db, mint) {
  const r = await db
    .prepare(
      `SELECT COUNT(*) n FROM career_badges WHERE nft_mint=? AND badge_key IN ('FIRST_SHIFT','30_SHIFTS','100_SHIFTS','180_SHIFTS','270_SHIFTS','365_CLUB','REPRESENT_10','CREATOR','GOOD_COWORKER','MAKING_NOISE','VIRAL_MF','MILLION_MF','CLOCKED_IN','GAMER','CHAMPION','ON_AIR','TRAINER')`,
    )
    .bind(mint)
    .first()
  return Number(r?.n || 0)
}
function rankForCareer(xp, shifts, milestones) {
  return (
    CAREER_RANKS.find((r) => xp >= r.xp && shifts >= r.shifts && milestones >= r.milestones) ||
    CAREER_RANKS[CAREER_RANKS.length - 1]
  )
}
async function refreshCareerBadgesAndRank(db, mint, employeeId) {
  let c = await db.prepare('SELECT * FROM nft_careers WHERE nft_mint=?').bind(mint).first()
  if (!c) return
  const shifts = Number(c.total_clock_ins || 0)
  if (shifts >= 1)
    await addCareerBadge(db, mint, 'FIRST_SHIFT', 'FIRST SHIFT', employeeId, 'Your first Maxi Friends check-in.')
  if (shifts >= 30) await addCareerBadge(db, mint, '30_SHIFTS', '30 SHIFT CLUB', employeeId, '30 lifetime clock-ins.')
  if (shifts >= 100) await addCareerBadge(db, mint, '100_SHIFTS', '100 SHIFTS', employeeId, '100 lifetime clock-ins.')
  if (shifts >= 180) await addCareerBadge(db, mint, '180_SHIFTS', 'HALF YEAR', employeeId, '180 lifetime clock-ins.')
  if (shifts >= 270) await addCareerBadge(db, mint, '270_SHIFTS', '270 SHIFTS', employeeId, '270 lifetime clock-ins.')
  if (shifts >= 365) await addCareerBadge(db, mint, '365_CLUB', '365 CLUB', employeeId, '365 lifetime clock-ins.')
  const reps = await db
    .prepare(`SELECT COUNT(*) n FROM career_social_submissions WHERE nft_mint=? AND status='approved'`)
    .bind(mint)
    .first()
  if (Number(reps?.n || 0) >= 10)
    await addCareerBadge(db, mint, 'REPRESENT_10', 'REPRESENT', employeeId, '10 approved public MF posts.')
  const milk = await db
    .prepare(`SELECT COUNT(DISTINCT sender_employee_id) n FROM coworker_milk WHERE recipient_nft_mint=?`)
    .bind(mint)
    .first()
  if (Number(milk?.n || 0) >= 5)
    await addCareerBadge(
      db,
      mint,
      'GOOD_COWORKER',
      'GOOD COWORKER',
      employeeId,
      'Received Milk from 5 unique coworkers.',
    )
  const milestones = await milestoneCount(db, mint),
    rank = rankForCareer(Number(c.total_xp || 0), shifts, milestones)
  const previous = String(c.career_rank || 'NEW HIRE')
  const retired = rank.key === 'THE_MAXI'
  await db
    .prepare(
      `UPDATE nft_careers SET career_rank=?,retired_at=CASE WHEN ?=1 THEN COALESCE(retired_at,CURRENT_TIMESTAMP) ELSE retired_at END,updated_at=CURRENT_TIMESTAMP WHERE nft_mint=?`,
    )
    .bind(rank.name, retired ? 1 : 0, mint)
    .run()
  if (previous !== rank.name)
    await addCareerEvent(
      db,
      mint,
      employeeId,
      retired ? 'maxed_out' : 'promotion',
      retired ? 'YOU MAXED OUT' : `PROMOTED: ${rank.name}`,
      retired ? '365 shifts. 1,000 XP. Career complete. Welcome to retirement.' : `Career promotion to ${rank.name}.`,
      0,
    )
}
async function syncLegacyEmployeeStatsFromCareer(db, employeeId, mint) {
  const c = await db.prepare('SELECT * FROM nft_careers WHERE nft_mint=?').bind(mint).first()
  if (!c) return
  await db
    .prepare(
      `INSERT INTO employee_stats(employee_id,total_xp,total_clock_ins,current_streak,longest_streak,last_clock_in_date,rank,updated_at)
    VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(employee_id) DO UPDATE SET total_xp=excluded.total_xp,total_clock_ins=excluded.total_clock_ins,current_streak=excluded.current_streak,longest_streak=excluded.longest_streak,last_clock_in_date=excluded.last_clock_in_date,rank=excluded.rank,updated_at=CURRENT_TIMESTAMP`,
    )
    .bind(
      employeeId,
      Number(c.total_xp || 0),
      Number(c.total_clock_ins || 0),
      Number(c.current_streak || 0),
      Number(c.longest_streak || 0),
      c.last_clock_in_date,
      c.career_rank || 'NEW HIRE',
    )
    .run()
}
async function updateNftCareerClockIn(db, mint, employeeId, today) {
  await ensureCareerTables(db)
  const c = await db.prepare('SELECT * FROM nft_careers WHERE nft_mint=?').bind(mint).first()
  if (!c) throw httpError(409, 'Career record is not initialized.')
  if (c.last_clock_in_date === today) return false
  const yesterday = addDays(today, -1),
    current = c.last_clock_in_date === yesterday ? Number(c.current_streak || 0) + 1 : 1,
    longest = Math.max(Number(c.longest_streak || 0), current),
    shifts = Number(c.total_clock_ins || 0) + 1,
    xp = Number(c.total_xp || 0) + 1
  await db
    .prepare(
      `UPDATE nft_careers SET total_xp=?,total_clock_ins=?,current_streak=?,longest_streak=?,last_clock_in_date=?,updated_at=CURRENT_TIMESTAMP WHERE nft_mint=?`,
    )
    .bind(xp, shifts, current, longest, today, mint)
    .run()
  await db
    .prepare(
      `INSERT OR IGNORE INTO career_xp_ledger(nft_mint,employee_id,source_type,source_id,xp,label,created_at) VALUES(?,?,?,?,1,'Daily clock-in',CURRENT_TIMESTAMP)`,
    )
    .bind(mint, employeeId, 'clock_in', today)
    .run()
  await addCareerEvent(db, mint, employeeId, 'clock_in', `SHIFT ${shifts}`, 'Clocked in for today’s shift.', 1)
  await refreshCareerBadgesAndRank(db, mint, employeeId)
  return true
}
async function awardCareerXp(db, mint, employeeId, xp, label, sourceType, sourceId, badgeKey = '', badgeName = '') {
  await ensureCareerTables(db)
  const amount = Math.max(0, Math.min(100, Number(xp) || 0))
  if (!amount) return { awarded: 0 }
  const insert = await db
    .prepare(
      `INSERT OR IGNORE INTO career_xp_ledger(nft_mint,employee_id,source_type,source_id,xp,label,created_at) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
    )
    .bind(mint, employeeId || null, sourceType, String(sourceId), amount, label)
    .run()
  if (Number(insert.meta?.changes || 0) === 0) return { awarded: 0, duplicate: true }
  await db
    .prepare(`UPDATE nft_careers SET total_xp=total_xp+?,updated_at=CURRENT_TIMESTAMP WHERE nft_mint=?`)
    .bind(amount, mint)
    .run()
  await addCareerEvent(db, mint, employeeId, 'xp', label, 'Verified career contribution.', amount)
  if (badgeKey) await addCareerBadge(db, mint, badgeKey, badgeName || badgeKey, employeeId, label)
  await refreshCareerBadgesAndRank(db, mint, employeeId)
  return { awarded: amount }
}
async function awardCareerXpForSource(db, employeeId, sourceType, sourceId, xp, label, badgeKey = '') {
  await ensureCareerTables(db)
  const e = await db
    .prepare('SELECT primary_nft_mint,primary_nft_name,primary_nft_image,account_type,status FROM employees WHERE id=?')
    .bind(employeeId)
    .first()
  if (!e?.primary_nft_mint || e.account_type !== 'nft_holder' || e.status !== 'ACTIVE') return { awarded: 0 }
  await ensureNftCareer(
    db,
    { mint: e.primary_nft_mint, name: e.primary_nft_name, image: e.primary_nft_image, isAlpha: false },
    employeeId,
    true,
  )
  return awardCareerXp(
    db,
    e.primary_nft_mint,
    employeeId,
    xp,
    label,
    sourceType,
    sourceId,
    badgeKey,
    badgeKey === 'CREATOR' ? 'CREATOR' : badgeKey,
  )
}

async function awardPaidJobCareerXp(db, jobId, workerId, hirerId, title = 'Maxi Mart job') {
  const workerAward = await awardCareerXpForSource(
    db,
    workerId,
    'paid_job_worker',
    jobId,
    10,
    `Paid job completed: ${String(title).slice(0, 80)}`,
    'PAID_JOB',
  )
  if (Number(workerAward.awarded || 0) > 0)
    await awardCareerXpForSource(
      db,
      workerId,
      'first_paid_job',
      'lifetime',
      5,
      'First paid Maxi Mart job',
      'FIRST_PAID_JOB',
    )
  await awardCareerXpForSource(
    db,
    hirerId,
    'paid_job_hirer',
    jobId,
    5,
    `Funded and completed: ${String(title).slice(0, 80)}`,
    'JOB_CREATOR',
  )
}

async function awardFiveStarCareerXp(db, jobId, authorId, targetId) {
  return awardCareerXpForSource(
    db,
    targetId,
    'five_star_review',
    `${jobId}:${authorId}`,
    3,
    'Earned a verified five-star review',
    'FIVE_STAR',
  )
}
async function careerSummary(db, c) {
  const milestones = await milestoneCount(db, c.nft_mint),
    rank = rankForCareer(Number(c.total_xp || 0), Number(c.total_clock_ins || 0), milestones),
    idx = CAREER_RANKS.findIndex((r) => r.key === rank.key),
    next = idx > 0 ? CAREER_RANKS[idx - 1] : rank
  const badgesResult = await db
    .prepare(`SELECT badge_key,badge_name,earned_at,detail FROM career_badges WHERE nft_mint=? ORDER BY earned_at DESC`)
    .bind(c.nft_mint)
    .all()
  const assessment = await db
    .prepare(`SELECT primary_lane,secondary_lane,lane_scores_json,goal FROM career_assessments WHERE nft_mint=?`)
    .bind(c.nft_mint)
    .first()
  const xpNeed = Math.max(0, next.xp - Number(c.total_xp || 0)),
    shiftNeed = Math.max(0, next.shifts - Number(c.total_clock_ins || 0)),
    mileNeed = Math.max(0, next.milestones - milestones)
  let progress = 100
  if (rank.key !== 'THE_MAXI') {
    const xpP = Math.min(1, Number(c.total_xp || 0) / Math.max(1, next.xp)),
      shiftP = Math.min(1, Number(c.total_clock_ins || 0) / Math.max(1, next.shifts)),
      mileP = next.milestones ? Math.min(1, milestones / next.milestones) : 1
    progress = Math.round(((xpP + shiftP + mileP) / 3) * 100)
  }
  return {
    nftMint: c.nft_mint,
    totalXp: Number(c.total_xp || 0),
    totalClockIns: Number(c.total_clock_ins || 0),
    currentStreak: Number(c.current_streak || 0),
    longestStreak: Number(c.longest_streak || 0),
    lastClockInDate: c.last_clock_in_date || null,
    rank: rank.name,
    rankKey: rank.key,
    nextRank: next.name,
    nextXp: next.xp,
    nextShifts: next.shifts,
    nextMilestones: next.milestones,
    xpRemaining: xpNeed,
    shiftsRemaining: shiftNeed,
    milestonesRemaining: mileNeed,
    milestones,
    progressPercent: progress,
    retired: rank.key === 'THE_MAXI',
    retiredAt: c.retired_at || null,
    prestige: Number(c.prestige || 0),
    isAlpha: Boolean(c.is_alpha),
    careerReach: Number(c.career_reach || 0),
    viralPosts: Number(c.viral_posts || 0),
    bestReach: Number(c.best_reach || 0),
    badges: (badgesResult.results || []).map((b) => ({
      key: b.badge_key,
      name: b.badge_name,
      earnedAt: b.earned_at,
      detail: b.detail || '',
    })),
    assessmentCompleted: Boolean(assessment),
    recommendedLanes: assessment ? [assessment.primary_lane, assessment.secondary_lane].filter(Boolean) : [],
    laneScores: assessment ? JSON.parse(assessment.lane_scores_json || '{}') : {},
    careerGoal: assessment?.goal || '',
    careerStartedAt: c.career_started_at || null,
    destination: 'Reach THE MAXI at 1,000 XP and 365 clock-ins.',
    stakingStatus: 'FUTURE',
    stakingCopy: 'Reaching THE MAXI is planned to unlock NFT staking eligibility when $MAXI launches.',
    earnRules: [
      { key: 'clock_in', label: 'Daily holder clock-in', xp: 1, limit: 'Once per day' },
      { key: 'paid_job_worker', label: 'Complete and receive payment for a job', xp: 10, limit: 'Once per paid job' },
      { key: 'first_paid_job', label: 'Finish your first paid job', xp: 5, limit: 'One-time bonus' },
      { key: 'paid_job_hirer', label: 'Fund and complete a worker payout', xp: 5, limit: 'Once per paid job' },
      { key: 'five_star_review', label: 'Earn a verified five-star review', xp: 3, limit: 'Once per reviewer and job' },
    ],
    recentActivity: (
      (
        await db
          .prepare(
            `SELECT event_type,title,detail,xp_delta,created_at FROM career_events WHERE nft_mint=? ORDER BY id DESC LIMIT 8`,
          )
          .bind(c.nft_mint)
          .all()
      ).results || []
    ).map((event) => ({
      type: event.event_type,
      title: event.title,
      detail: event.detail || '',
      xp: Number(event.xp_delta || 0),
      createdAt: event.created_at,
    })),
  }
}
function careerLaneScores(a) {
  const scores = { GAMER: 0, CREATOR: 0, ARTIST: 0, PERSONALITY: 0, COMMUNITY: 0, BUILDER: 0 }
  const add = (k, n = 1) => {
    if (k in scores) scores[k] += n
  }
  const interest = Array.isArray(a.interests) ? a.interests : []
  interest.forEach((x) => add(String(x).toUpperCase(), 4))
  const skills = Array.isArray(a.skills) ? a.skills : []
  for (const x of skills) {
    const v = String(x).toLowerCase()
    if (/game|stream/.test(v)) add('GAMER', 2)
    if (/design|edit|video|meme|art|write/.test(v)) add('CREATOR', 2)
    if (/music|rap|producer|song/.test(v)) add('ARTIST', 2)
    if (/talk|host|space|podcast/.test(v)) add('PERSONALITY', 2)
    if (/network|organize|help|community/.test(v)) add('COMMUNITY', 2)
    if (/code|web|build|develop/.test(v)) add('BUILDER', 2)
  }
  if (a.faceComfort === 'yes') {
    add('PERSONALITY', 2)
    add('GAMER', 1)
  }
  if (a.faceComfort === 'no') {
    add('CREATOR', 1)
    add('BUILDER', 1)
    add('ARTIST', 1)
  }
  const ordered = Object.entries(scores).sort((a, b) => b[1] - a[1])
  return { scores, primary: ordered[0]?.[0] || 'CREATOR', secondary: ordered[1]?.[0] || 'COMMUNITY' }
}
async function getCareerAssessment(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureCareerTables(env.DB)
  const e = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  const row = await env.DB.prepare('SELECT * FROM career_assessments WHERE nft_mint=?').bind(e.primary_nft_mint).first()
  return json(
    {
      success: true,
      assessment: row
        ? {
            primaryLane: row.primary_lane,
            secondaryLane: row.secondary_lane,
            laneScores: JSON.parse(row.lane_scores_json || '{}'),
            goal: row.goal,
            answers: JSON.parse(row.answers_json || '{}'),
          }
        : null,
    },
    200,
    cors,
  )
}
async function saveCareerAssessment(request, env, cors) {
  const s = await requireSession(request, env),
    b = await readJson(request)
  await ensureCareerTables(env.DB)
  const e = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  if (!e?.primary_nft_mint) throw httpError(409, 'Choose an active MF first.')
  const answers = {
    interests: Array.isArray(b.interests) ? b.interests.slice(0, 6) : [],
    skills: Array.isArray(b.skills) ? b.skills.slice(0, 10) : [],
    goal: cleanText(b.goal, 120),
    faceComfort: cleanText(b.faceComfort, 20),
    time: cleanText(b.time, 30),
  }
  const lanes = careerLaneScores(answers)
  await env.DB.prepare(
    `INSERT INTO career_assessments(nft_mint,employee_id,answers_json,primary_lane,secondary_lane,lane_scores_json,goal,created_at,updated_at) VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(nft_mint) DO UPDATE SET employee_id=excluded.employee_id,answers_json=excluded.answers_json,primary_lane=excluded.primary_lane,secondary_lane=excluded.secondary_lane,lane_scores_json=excluded.lane_scores_json,goal=excluded.goal,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(
      e.primary_nft_mint,
      s.employee_id,
      JSON.stringify(answers),
      lanes.primary,
      lanes.secondary,
      JSON.stringify(lanes.scores),
      answers.goal,
    )
    .run()
  await addCareerEvent(
    env.DB,
    e.primary_nft_mint,
    s.employee_id,
    'assessment',
    'CAREER PROFILE CREATED',
    `${lanes.primary} / ${lanes.secondary}`,
    0,
  )
  return json(
    {
      success: true,
      primaryLane: lanes.primary,
      secondaryLane: lanes.secondary,
      laneScores: lanes.scores,
      profile: await fetchProfile(env.DB, s.wallet_address),
    },
    200,
    cors,
  )
}
function cleanCareerPostUrl(value) {
  const raw = String(value || '').trim()
  const safe = trustedPlatformForUrl(raw)
  if (!safe || !['X', 'TikTok', 'Instagram', 'YouTube', 'Twitch'].includes(safe.platform))
    throw httpError(400, 'REP YOUR MF accepts public X, TikTok, Instagram, YouTube or Twitch links.')
  return safe.url
}
async function submitCareerSocial(request, env, cors) {
  const s = await requireSession(request, env)
  await securityRateLimit(request, env, 'career-social', 12, 3600)
  await ensureCareerTables(env.DB)
  const b = await readJson(request),
    url = cleanCareerPostUrl(b.postUrl),
    caption = cleanText(b.caption, 240)
  const e = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  if (!e?.primary_nft_mint) throw httpError(409, 'Choose an active MF first.')
  const recent = await env.DB.prepare(
    `SELECT id FROM career_social_submissions WHERE nft_mint=? AND post_url=? LIMIT 1`,
  )
    .bind(e.primary_nft_mint, url)
    .first()
  if (recent) throw httpError(409, 'That post is already on this MF’s Career record.')
  const r = await env.DB.prepare(
    `INSERT INTO career_social_submissions(employee_id,nft_mint,post_url,caption,status,created_at,updated_at) VALUES(?,?,?,?,'pending',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(s.employee_id, e.primary_nft_mint, url, caption)
    .run()
  await sendManagerEmail(env, {
    subject: `MAXI MART · New REP YOUR MF Submission`,
    html: `<p><strong>REP YOUR MF review waiting</strong></p><p>${escapeHtml(caption || 'New public post submitted.')}</p><p><a href="${escapeHtml(url)}">Open post</a></p>`,
  })
  return json({ success: true, id: Number(r.meta?.last_row_id || 0), status: 'pending' }, 201, cors)
}
async function listCareerSocial(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureCareerTables(env.DB)
  const e = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  const r = await env.DB.prepare(
    `SELECT id,post_url,caption,status,views,manager_note,xp_awarded,created_at,reviewed_at FROM career_social_submissions WHERE nft_mint=? ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(e.primary_nft_mint)
    .all()
  return json(
    {
      success: true,
      posts: (r.results || []).map((x) => ({
        id: Number(x.id),
        postUrl: x.post_url,
        caption: x.caption || '',
        status: x.status,
        views: Number(x.views || 0),
        managerNote: x.manager_note || '',
        xpAwarded: Number(x.xp_awarded || 0),
        createdAt: x.created_at,
        reviewedAt: x.reviewed_at || '',
      })),
    },
    200,
    cors,
  )
}
function viralTier(views) {
  const v = Number(views || 0)
  if (v >= 1000000) return { key: 'MILLION_MF', name: 'MILLION MF', xp: 50 }
  if (v >= 100000) return { key: 'VIRAL_MF', name: 'VIRAL MF', xp: 25 }
  if (v >= 10000) return { key: 'MAKING_NOISE', name: 'MAKING NOISE', xp: 10 }
  return null
}
async function listAdminCareerSocial(request, env, cors) {
  await requireManager(request, env)
  await ensureCareerTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT s.*,e.display_name,e.primary_nft_name FROM career_social_submissions s JOIN employees e ON e.id=s.employee_id ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END,s.created_at DESC LIMIT 300`,
  ).all()
  return json(
    {
      success: true,
      posts: (r.results || []).map((x) => ({
        id: Number(x.id),
        displayName: x.display_name,
        nftName: x.primary_nft_name,
        nftMint: x.nft_mint,
        postUrl: x.post_url,
        caption: x.caption || '',
        status: x.status,
        views: Number(x.views || 0),
        managerNote: x.manager_note || '',
        xpAwarded: Number(x.xp_awarded || 0),
        createdAt: x.created_at,
      })),
    },
    200,
    cors,
  )
}
async function updateAdminCareerSocial(request, env, cors) {
  const manager = await requireManager(request, env),
    b = await readJson(request)
  await ensureCareerTables(env.DB)
  const id = positiveId(b.id, 'Valid REP YOUR MF submission required.'),
    status = ['approved', 'rejected', 'needs_info'].includes(String(b.status)) ? String(b.status) : 'approved',
    views = Math.max(0, Math.min(1000000000, Number(b.views || 0) || 0)),
    note = cleanText(b.managerNote, 500)
  const row = await env.DB.prepare('SELECT * FROM career_social_submissions WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'REP YOUR MF submission not found.')
  let awarded = Number(row.xp_awarded || 0)
  if (status === 'approved' && row.status !== 'approved') {
    // Base social XP: max three approved rewarded posts per rolling calendar week.
    const weekStart = new Date()
    const day = (weekStart.getUTCDay() + 6) % 7
    weekStart.setUTCDate(weekStart.getUTCDate() - day)
    weekStart.setUTCHours(0, 0, 0, 0)
    const weekIso = weekStart.toISOString().replace('T', ' ').slice(0, 19)
    const count = await env.DB.prepare(
      `SELECT COUNT(*) n FROM career_xp_ledger WHERE nft_mint=? AND source_type='social' AND created_at>=?`,
    )
      .bind(row.nft_mint, weekIso)
      .first()
    if (Number(count?.n || 0) < 3) {
      const a = await awardCareerXp(
        env.DB,
        row.nft_mint,
        row.employee_id,
        3,
        'Approved REP YOUR MF post',
        'social',
        id,
        '',
        '',
      )
      awarded += Number(a.awarded || 0)
    }
    const t = viralTier(views)
    if (t) {
      const existed = await env.DB.prepare('SELECT 1 ok FROM career_badges WHERE nft_mint=? AND badge_key=?')
        .bind(row.nft_mint, t.key)
        .first()
      if (!existed) {
        await addCareerBadge(
          env.DB,
          row.nft_mint,
          t.key,
          t.name,
          row.employee_id,
          `${views.toLocaleString()} verified organic views.`,
        )
        const va = await awardCareerXp(
          env.DB,
          row.nft_mint,
          row.employee_id,
          t.xp,
          `${t.name} viral achievement`,
          'viral',
          t.key,
          '',
          '',
        )
        awarded += Number(va.awarded || 0)
      }
      await env.DB.prepare(
        `UPDATE nft_careers SET career_reach=career_reach+?,viral_posts=viral_posts+1,best_reach=MAX(best_reach,?),updated_at=CURRENT_TIMESTAMP WHERE nft_mint=?`,
      )
        .bind(views, views, row.nft_mint)
        .run()
    }
  }
  await env.DB.prepare(
    `UPDATE career_social_submissions SET status=?,views=?,manager_note=?,xp_awarded=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(status, views, note, awarded, id)
    .run()
  await refreshCareerBadgesAndRank(env.DB, row.nft_mint, row.employee_id)
  await syncLegacyEmployeeStatsFromCareer(env.DB, row.employee_id, row.nft_mint)
  return json({ success: true, status, xpAwarded: awarded }, 200, cors)
}
async function giveCoworkerMilk(request, env, cors) {
  const s = await requireSession(request, env),
    b = await readJson(request)
  await ensureCareerTables(env.DB)
  const recipient = String(b.nftMint || '').trim(),
    note = cleanText(b.note, 160)
  if (!recipient) throw httpError(400, 'Choose a coworker MF.')
  const own = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  if (own?.primary_nft_mint === recipient) throw httpError(409, 'You cannot give your own MF Milk.')
  const valid = await env.DB.prepare(`SELECT id FROM employees WHERE primary_nft_mint=? AND status='ACTIVE'`)
    .bind(recipient)
    .first()
  if (!valid) throw httpError(404, 'That coworker MF is not active.')
  const month = pacificDate().slice(0, 7)
  try {
    await env.DB.prepare(
      `INSERT INTO coworker_milk(sender_employee_id,recipient_nft_mint,month_key,note,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)`,
    )
      .bind(s.employee_id, recipient, month, note)
      .run()
  } catch (e) {
    throw httpError(409, 'You already gave this coworker Milk this month.')
  }
  await refreshCareerBadgesAndRank(env.DB, recipient, valid.id)
  return json({ success: true, message: 'MILK DELIVERED.' }, 201, cors)
}
async function getCareerRecord(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureCareerTables(env.DB)
  const url = new URL(request.url),
    requested = String(url.searchParams.get('mint') || '').trim()
  const me = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  const mint = requested || me.primary_nft_mint
  const c = await env.DB.prepare('SELECT * FROM nft_careers WHERE nft_mint=?').bind(mint).first()
  if (!c) throw httpError(404, 'Career record not found.')
  const career = await careerSummary(env.DB, c),
    events = await env.DB.prepare(
      `SELECT event_type,title,detail,xp_delta,created_at FROM career_events WHERE nft_mint=? ORDER BY created_at DESC LIMIT 60`,
    )
      .bind(mint)
      .all()
  const milk = await env.DB.prepare(`SELECT COUNT(*) n FROM coworker_milk WHERE recipient_nft_mint=?`)
    .bind(mint)
    .first()
  return json(
    {
      success: true,
      career,
      milkReceived: Number(milk?.n || 0),
      events: (events.results || []).map((x) => ({
        type: x.event_type,
        title: x.title,
        detail: x.detail || '',
        xpDelta: Number(x.xp_delta || 0),
        createdAt: x.created_at,
      })),
    },
    200,
    cors,
  )
}
async function universityCatalog(request, env, cors) {
  let member = false,
    rank = 'PUBLIC'
  try {
    const s = await requireSession(request, env)
    member = true
    const e = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first(),
      c = e?.primary_nft_mint
        ? await env.DB.prepare('SELECT * FROM nft_careers WHERE nft_mint=?').bind(e.primary_nft_mint).first()
        : null
    if (c) {
      const sum = await careerSummary(env.DB, c)
      rank = sum.rank
    }
  } catch {}
  const rankOrder = { 'NEW HIRE': 0, EMPLOYEE: 1, 'SHIFT LEAD': 2, MANAGER: 3, 'GENERAL MANAGER': 4, 'THE MAXI': 5 }
  const current = rankOrder[rank] ?? -1
  const classes = UNIVERSITY_CATALOG.map((x) => ({
    ...x,
    unlocked: x.access === 'free' || (member && current >= (rankOrder[x.level] ?? 0)),
  }))
  return json({ success: true, member, rank, classes }, 200, cors)
}

async function universityProgress(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureCareerTables(env.DB)
  const e = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  if (!e?.primary_nft_mint) throw httpError(409, 'Choose an active MF first.')
  const r = await env.DB.prepare(
    `SELECT course_code,completed,reflection,completed_at,updated_at FROM university_progress WHERE nft_mint=? ORDER BY updated_at DESC`,
  )
    .bind(e.primary_nft_mint)
    .all()
  return json(
    {
      success: true,
      nftMint: e.primary_nft_mint,
      progress: (r.results || []).map((x) => ({
        courseCode: x.course_code,
        completed: Boolean(x.completed),
        reflection: x.reflection || '',
        completedAt: x.completed_at || '',
        updatedAt: x.updated_at,
      })),
    },
    200,
    cors,
  )
}
async function saveUniversityProgress(request, env, cors) {
  const s = await requireSession(request, env),
    b = await readJson(request)
  await ensureCareerTables(env.DB)
  const e = await env.DB.prepare('SELECT primary_nft_mint FROM employees WHERE id=?').bind(s.employee_id).first()
  if (!e?.primary_nft_mint) throw httpError(409, 'Choose an active MF first.')
  const code = cleanText(b.courseCode, 40, true).toUpperCase(),
    completed = b.completed !== false,
    reflection = cleanText(b.reflection, 500)
  await env.DB.prepare(
    `INSERT INTO university_progress(nft_mint,course_code,completed,reflection,completed_at,updated_at)
    VALUES(?,?,?,?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END,CURRENT_TIMESTAMP)
    ON CONFLICT(nft_mint,course_code) DO UPDATE SET completed=excluded.completed,reflection=excluded.reflection,
    completed_at=CASE WHEN excluded.completed=1 THEN COALESCE(university_progress.completed_at,CURRENT_TIMESTAMP) ELSE NULL END,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(e.primary_nft_mint, code, completed ? 1 : 0, reflection, completed ? 1 : 0)
    .run()
  return json({ success: true, courseCode: code, completed }, 200, cors)
}

async function listAdminCareerEmployees(request, env, cors) {
  await requireManager(request, env)
  await ensureCareerTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT e.id employee_id,e.display_name,e.primary_nft_name,e.primary_nft_image,e.primary_nft_mint,c.* FROM employees e JOIN nft_careers c ON c.nft_mint=e.primary_nft_mint WHERE e.status='ACTIVE' ORDER BY c.total_xp DESC`,
  ).all()
  const out = []
  for (const x of r.results || []) {
    out.push({
      employeeId: Number(x.employee_id),
      displayName: x.display_name,
      nftName: x.primary_nft_name,
      nftImage: normalizeImage(x.primary_nft_image),
      nftMint: x.primary_nft_mint,
      totalXp: Number(x.total_xp || 0),
      clockIns: Number(x.total_clock_ins || 0),
      rank: x.career_rank,
      isAlpha: Boolean(x.is_alpha),
      prestige: Number(x.prestige || 0),
    })
  }
  return json({ success: true, employees: out }, 200, cors)
}
async function adminCareerAward(request, env, cors) {
  const manager = await requireManager(request, env),
    b = await readJson(request)
  await ensureCareerTables(env.DB)
  const mint = cleanText(b.nftMint, 80, true),
    kind = String(b.kind || ''),
    def = CAREER_MANUAL_AWARDS[kind]
  if (!def) throw httpError(400, 'Choose a valid verified Career award.')
  const row = await env.DB.prepare(`SELECT e.id FROM employees e WHERE e.primary_nft_mint=? AND e.status='ACTIVE'`)
    .bind(mint)
    .first()
  if (!row) throw httpError(404, 'Active employee for that MF was not found.')
  let xp = def.xp
  if (kind === 'major_contribution' && b.xp != null) xp = Math.max(10, Math.min(25, Number(b.xp) || 15))
  const sourceId = String(b.sourceId || crypto.randomUUID())
  const a = await awardCareerXp(
    env.DB,
    mint,
    row.id,
    xp,
    def.label,
    `manual_${kind}`,
    sourceId,
    def.badge,
    def.badge.replaceAll('_', ' '),
  )
  await syncLegacyEmployeeStatsFromCareer(env.DB, row.id, mint)
  return json(
    { success: true, awarded: Number(a.awarded || 0), kind, manager: manager.wallet_address === MANAGER_WALLET },
    200,
    cors,
  )
}

// ===== PUBLIC MF SOCIAL PROFILE + DISCOVERY V1 =====
// Public profile data is intentionally limited to the NFT Career and fields the employee
// has already chosen to publish. Wallet addresses, emails, sessions and private data never
// leave authenticated routes.
async function publicMfProfile(request, url, env, cors) {
  requireDb(env)
  await ensureCareerTables(env.DB)
  const mint = String(url.searchParams.get('mint') || '')
    .trim()
    .slice(0, 80)
  const x = cleanUsername(url.searchParams.get('x') || '', 30)
  const employeeNumber = String(url.searchParams.get('employee') || '')
    .trim()
    .slice(0, 20)
  let row = null
  if (mint)
    row = await env.DB.prepare(`SELECT e.* FROM employees e WHERE e.primary_nft_mint=? AND e.status='ACTIVE' LIMIT 1`)
      .bind(mint)
      .first()
  else if (x)
    row = await env.DB.prepare(
      `SELECT e.* FROM employees e WHERE lower(e.x_username)=lower(?) AND e.status='ACTIVE' LIMIT 1`,
    )
      .bind(x)
      .first()
  else if (employeeNumber)
    row = await env.DB.prepare(`SELECT e.* FROM employees e WHERE e.employee_number=? AND e.status='ACTIVE' LIMIT 1`)
      .bind(employeeNumber)
      .first()
  if (!row) throw httpError(404, 'Public MF profile not found.')
  const careerRow = row.primary_nft_mint
    ? await env.DB.prepare(`SELECT * FROM nft_careers WHERE nft_mint=?`).bind(row.primary_nft_mint).first()
    : null
  const career = careerRow ? await careerSummary(env.DB, careerRow) : emptyCareerSummary()
  const recent = await env.DB.prepare(
    `SELECT event_type,title,detail,xp_delta,created_at FROM career_events WHERE nft_mint=? ORDER BY created_at DESC LIMIT 12`,
  )
    .bind(row.primary_nft_mint || '')
    .all()
  return json(
    {
      success: true,
      profile: {
        employeeNumber: row.employee_number,
        displayName: row.display_name,
        department: row.department,
        position: row.position,
        bio: row.bio || '',
        xUsername: row.x_username || '',
        favoriteAisle: row.favorite_aisle || '',
        nftMint: row.primary_nft_mint,
        nftName: row.primary_nft_name,
        nftImage: normalizeImage(row.primary_nft_image),
        employeeSince: row.created_at,
        career: {
          rank: career.rank,
          rankKey: career.rankKey,
          totalXp: career.totalXp,
          totalClockIns: career.totalClockIns,
          currentStreak: career.currentStreak,
          longestStreak: career.longestStreak,
          progressPercent: career.progressPercent,
          milestones: career.milestones,
          careerReach: career.careerReach,
          viralPosts: career.viralPosts,
          bestReach: career.bestReach,
          isAlpha: career.isAlpha,
          retired: career.retired,
          retiredAt: career.retiredAt,
          recommendedLanes: career.recommendedLanes,
          badges: (career.badges || []).slice(0, 12),
          careerStartedAt: career.careerStartedAt,
        },
        recentActivity: (recent.results || []).map((r) => ({
          type: r.event_type,
          title: r.title,
          detail: r.detail || '',
          xpDelta: Number(r.xp_delta || 0),
          createdAt: r.created_at,
        })),
      },
    },
    200,
    cors,
  )
}

async function ensureCollectionStatusCache(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS collection_status_cache (cache_key TEXT PRIMARY KEY,minted_count INTEGER NOT NULL DEFAULT 0,recent_json TEXT NOT NULL DEFAULT '[]',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await addColumnIfMissing(db, 'collection_status_cache', 'asset_ids_json', "TEXT NOT NULL DEFAULT '[]'")
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS collection_mint_events (mint TEXT PRIMARY KEY,name TEXT NOT NULL DEFAULT 'Stupid MF',image TEXT NOT NULL DEFAULT '',detected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
}
async function recentCollectionMintEvents(db) {
  const rows = await db
    .prepare(`SELECT mint,name,image,detected_at FROM collection_mint_events ORDER BY detected_at DESC LIMIT 12`)
    .all()
  return (rows.results || []).map((x) => ({
    mint: x.mint,
    name: x.name || 'Stupid MF',
    image: x.image || '',
    detectedAt: x.detected_at,
  }))
}
async function publicCollectionStatus(request, env, cors) {
  requireDb(env)
  if (!env.HELIUS_API_KEY) throw httpError(503, 'Collection scanner is unavailable.')
  await ensureCollectionStatusCache(env.DB)
  const cached = await env.DB.prepare(
    `SELECT * FROM collection_status_cache WHERE cache_key='official' AND updated_at>=datetime('now','-2 minutes')`,
  ).first()
  if (cached)
    return json(
      {
        success: true,
        collection: OFFICIAL_COLLECTION,
        supply: 2222,
        minted: Number(cached.minted_count || 0),
        remaining: Math.max(0, 2222 - Number(cached.minted_count || 0)),
        recent: JSON.parse(cached.recent_json || '[]'),
        events: await recentCollectionMintEvents(env.DB),
        cached: true,
      },
      200,
      cors,
    )
  const endpoint = `https://mainnet.helius-rpc.com/?api-key=${env.HELIUS_API_KEY}`
  let page = 1,
    count = 0,
    recent = [],
    assets = []
  while (page <= 3) {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `smf-collection-${page}`,
        method: 'getAssetsByGroup',
        params: { groupKey: 'collection', groupValue: OFFICIAL_COLLECTION, page, limit: 1000 },
      }),
    })
    if (!r.ok) throw httpError(502, `Collection scanner returned HTTP ${r.status}.`)
    const d = await r.json()
    if (d.error) throw httpError(502, d.error.message || 'Collection scanner failed.')
    const items = Array.isArray(d.result?.items) ? d.result.items : []
    assets.push(...items)
    count += items.length
    if (page === 1)
      recent = items.slice(0, 6).map((a) => ({
        mint: a.id,
        name: String(a.content?.metadata?.name || 'Stupid MF').slice(0, 80),
        image: normalizeImage(a.content?.links?.image || ''),
      }))
    if (items.length < 1000) break
    page++
  }
  const previous = await env.DB.prepare(`SELECT asset_ids_json FROM collection_status_cache WHERE cache_key='official'`).first()
  let previousIds = []
  try {
    previousIds = JSON.parse(previous?.asset_ids_json || '[]')
  } catch {
    previousIds = []
  }
  const currentIds = assets.map((asset) => String(asset.id || '')).filter(Boolean)
  // The first scan establishes a baseline. Later scans create real events only for newly observed collection assets.
  if (previousIds.length) {
    const known = new Set(previousIds)
    const newlyObserved = assets.filter((asset) => asset.id && !known.has(String(asset.id))).slice(0, 12)
    for (const asset of newlyObserved) {
      await env.DB
        .prepare(
          `INSERT OR IGNORE INTO collection_mint_events(mint,name,image,detected_at) VALUES(?,?,?,CURRENT_TIMESTAMP)`,
        )
        .bind(
          String(asset.id),
          String(asset.content?.metadata?.name || 'Stupid MF').slice(0, 80),
          normalizeImage(asset.content?.links?.image || ''),
        )
        .run()
    }
  }
  await env.DB.prepare(
    `INSERT INTO collection_status_cache(cache_key,minted_count,recent_json,asset_ids_json,updated_at) VALUES('official',?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(cache_key) DO UPDATE SET minted_count=excluded.minted_count,recent_json=excluded.recent_json,asset_ids_json=excluded.asset_ids_json,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(count, JSON.stringify(recent), JSON.stringify(currentIds))
    .run()
  return json(
    {
      success: true,
      collection: OFFICIAL_COLLECTION,
      supply: 2222,
      minted: count,
      remaining: Math.max(0, 2222 - count),
      recent,
      events: await recentCollectionMintEvents(env.DB),
      cached: false,
    },
    200,
    cors,
  )
}

async function ensureMaxiScoreTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_score_cache (username TEXT PRIMARY KEY,result_json TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
}
function maxiScoreClamp(v) {
  return Math.max(0, Math.min(20, Math.round(Number(v) || 0)))
}
function maxiScoreGrade(total) {
  if (total >= 90) return 'S-TIER'
  if (total >= 80) return 'A'
  if (total >= 70) return 'B'
  if (total >= 60) return 'C'
  if (total >= 50) return 'D'
  return 'NEEDS WORK'
}
async function scanMaxiScore(request, url, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'maxi-score', 12, 3600)
  await ensureMaxiScoreTables(env.DB)
  let rawUsername = ''
  if (request.method === 'GET') rawUsername = url.searchParams.get('username') || ''
  else {
    const b = await readJson(request)
    rawUsername = b.username || ''
  }
  const username = cleanUsername(rawUsername, 30)
  if (!username) throw httpError(400, 'Enter a valid X username.')
  const cached = await env.DB.prepare(
    `SELECT result_json FROM maxi_score_cache WHERE username=? AND updated_at>=datetime('now','-6 hours')`,
  )
    .bind(username.toLowerCase())
    .first()
  if (cached) return json({ success: true, ...JSON.parse(cached.result_json), cached: true }, 200, cors)
  if (!env.X_BEARER_TOKEN) throw httpError(503, 'MAXI SCORE is installed but the X API key has not been connected yet.')
  const headers = { Authorization: `Bearer ${env.X_BEARER_TOKEN}` }
  const uf = 'created_at,description,profile_image_url,public_metrics,url,verified,verified_type'
  const ur = await fetch(
    `https://api.x.com/2/users/by/username/${encodeURIComponent(username)}?user.fields=${encodeURIComponent(uf)}`,
    { headers },
  )
  const ud = await ur.json()
  if (!ur.ok || !ud?.data)
    throw httpError(ur.status === 404 ? 404 : 502, ud?.detail || ud?.title || 'X profile could not be scanned.')
  const u = ud.data,
    m = u.public_metrics || {}
  const tr = await fetch(
    `https://api.x.com/2/users/${encodeURIComponent(u.id)}/tweets?max_results=20&exclude=retweets&tweet.fields=created_at,public_metrics,referenced_tweets`,
    { headers },
  )
  const td = tr.ok ? await tr.json() : { data: [] },
    tweets = Array.isArray(td.data) ? td.data : []
  const followers = Math.max(1, Number(m.followers_count || 0)),
    now = Date.now()
  const recent14 = tweets.filter((t) => now - Date.parse(t.created_at || 0) <= 14 * 86400000)
  const recent7 = tweets.filter((t) => now - Date.parse(t.created_at || 0) <= 7 * 86400000)
  const last = tweets[0]?.created_at ? Math.max(0, (now - Date.parse(tweets[0].created_at)) / 86400000) : 999
  const engagements = tweets.map((t) => {
    const p = t.public_metrics || {}
    return (
      Number(p.like_count || 0) + Number(p.retweet_count || 0) + Number(p.reply_count || 0) + Number(p.quote_count || 0)
    )
  })
  const avgEng = engagements.length ? engagements.reduce((a, c) => a + c, 0) / engagements.length : 0
  const engRate = avgEng / followers
  const replies = tweets.filter((t) => (t.referenced_tweets || []).some((r) => r.type === 'replied_to')).length
  let identity = 0
  identity += u.profile_image_url && !String(u.profile_image_url).includes('default_profile') ? 7 : 1
  identity += String(u.description || '').length >= 60 ? 7 : String(u.description || '').length >= 25 ? 4 : 1
  identity += u.url ? 3 : 0
  identity += String(u.name || '').trim() ? 3 : 0
  let activity = Math.min(14, recent14.length) + (last <= 1 ? 6 : last <= 3 ? 4 : last <= 7 ? 2 : 0)
  let engagement =
    engRate >= 0.08
      ? 20
      : engRate >= 0.04
        ? 17
        : engRate >= 0.02
          ? 14
          : engRate >= 0.01
            ? 11
            : engRate >= 0.005
              ? 8
              : engRate > 0
                ? 5
                : 1
  let community =
    Math.min(12, replies * 2) +
    Math.min(8, Math.round((Number(m.following_count || 0) > 0 ? Number(m.following_count || 0) / followers : 0) * 8))
  let brand = 0
  const bio = String(u.description || '')
  brand += bio.length >= 40 ? 6 : bio.length ? 3 : 0
  brand +=
    /\b(creator|artist|gamer|founder|designer|music|stream|build|community|host|developer|writer|solana|web3)\b/i.test(
      bio,
    )
      ? 6
      : 2
  brand += recent7.length >= 4 ? 4 : recent7.length ? 2 : 0
  brand += u.profile_image_url ? 2 : 0
  brand += u.url ? 2 : 0
  const categories = {
    identity: maxiScoreClamp(identity),
    activity: maxiScoreClamp(activity),
    engagement: maxiScoreClamp(engagement),
    community: maxiScoreClamp(community),
    brand: maxiScoreClamp(brand),
  }
  const total = Object.values(categories).reduce((a, c) => a + c, 0)
  const weakest = Object.entries(categories)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 3)
    .map(([k]) => k)
  const adviceMap = {
    identity: 'Make the page instantly recognizable: tighten the PFP, banner, bio and positioning into one identity.',
    activity: 'Build a repeatable posting rhythm. Sporadic activity makes even strong profiles feel abandoned.',
    engagement: 'Create more conversation-worthy posts and stronger hooks instead of optimizing only for output.',
    community: 'Reply, collaborate and become useful inside a smaller group before chasing raw follower count.',
    brand:
      'Pick a clearer lane and repeat recognizable topics, visuals and language until people know what you are about.',
  }
  const result = {
    username: u.username,
    name: u.name,
    avatar: u.profile_image_url || '',
    followers: Number(m.followers_count || 0),
    following: Number(m.following_count || 0),
    posts: Number(m.tweet_count || 0),
    verified: Boolean(u.verified),
    score: total,
    grade: maxiScoreGrade(total),
    categories,
    scan: {
      recent14: recent14.length,
      recent7: recent7.length,
      averageEngagement: Number(avgEng.toFixed(1)),
      engagementRate: Number((engRate * 100).toFixed(2)),
    },
    lockedRecommendations: weakest.map((k) => ({ category: k.toUpperCase(), text: adviceMap[k] })),
  }
  await env.DB.prepare(
    `INSERT INTO maxi_score_cache(username,result_json,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(username) DO UPDATE SET result_json=excluded.result_json,updated_at=CURRENT_TIMESTAMP`,
  )
    .bind(username.toLowerCase(), JSON.stringify(result))
    .run()
  return json({ success: true, ...result, cached: false }, 200, cors)
}

// ===== STUPID MFs TOURNAMENT HUB V1 =====
// Public league infrastructure. Tournament registration never requires NFT ownership.
// Manager routes are protected by the existing Manager Office session.
const TOURNAMENT_STATUSES = new Set(['upcoming', 'registration', 'live', 'completed', 'archived', 'draft'])
const TEAM_STATUSES = new Set(['registered', 'pending', 'rejected', 'withdrawn'])

async function ensureTournamentTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS tournaments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_number INTEGER NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    game TEXT NOT NULL,
    format TEXT NOT NULL DEFAULT '',
    team_size INTEGER NOT NULL DEFAULT 1,
    max_teams INTEGER NOT NULL DEFAULT 32,
    min_teams INTEGER NOT NULL DEFAULT 2,
    status TEXT NOT NULL DEFAULT 'upcoming',
    registration_open INTEGER NOT NULL DEFAULT 0,
    event_date TEXT,
    date_label TEXT NOT NULL DEFAULT 'TBD',
    prize_title TEXT NOT NULL DEFAULT 'PRIZE PACKAGE',
    prize_description TEXT NOT NULL DEFAULT 'Prize details coming soon.',
    stream_url TEXT NOT NULL DEFAULT '',
    hero_tagline TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    is_current INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    champion_team_id INTEGER,
    finalist_team_id INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_tournaments_current ON tournaments(is_current,status)`).run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS tournament_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_id INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    rule_text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_tournament_rules_event ON tournament_rules(tournament_id,sort_order)`)
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS tournament_teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_id INTEGER NOT NULL,
    team_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'registered',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_tournament_teams_event ON tournament_teams(tournament_id,status,created_at)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS tournament_players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER NOT NULL,
    slot INTEGER NOT NULL,
    player_name TEXT NOT NULL,
    game_id TEXT NOT NULL,
    discord TEXT NOT NULL,
    employee_nft_mint TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(team_id,slot)
  )`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_tournament_players_team ON tournament_players(team_id,slot)`).run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS tournament_matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tournament_id INTEGER NOT NULL,
    match_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'upcoming',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tournament_id,match_number)
  )`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS tournament_match_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL,
    placement INTEGER NOT NULL,
    eliminated INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(match_id,team_id)
  )`,
    )
    .run()
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_tournament_results_match ON tournament_match_results(match_id,placement)`)
    .run()
  await seedMaxiRoyale(db)
}

async function seedMaxiRoyale(db) {
  const existing = await db.prepare(`SELECT id FROM tournaments WHERE slug='maxi-royale'`).first()
  if (existing) return
  const r = await db
    .prepare(
      `INSERT INTO tournaments(
    tournament_number,slug,name,game,format,team_size,max_teams,min_teams,status,registration_open,event_date,date_label,
    prize_title,prize_description,stream_url,hero_tagline,description,is_current,archived,created_at,updated_at
  ) VALUES(1,'maxi-royale','MAXI ROYALE','Battlefield REDSEC','Duos · 3-Match Elimination',2,50,10,'upcoming',0,NULL,'DATE TBD',
    'MAXI ROYALE PRIZE PACKAGE','One prize package awarded to the winning duo and split between both players. Exact package details coming soon.',
    'https://www.twitch.tv/icyeuro','DUOS · PLACEMENT WINS · ONE DUO LEFT',
    'The first official Stupid MFs tournament. Public entry. Discord required for tournament communications.',1,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
    .run()
  const id = Number(r.meta?.last_row_id || 0)
  const rules = [
    'Discord is required for official tournament communication.',
    'Maxi Royale is a duo tournament. Teams register exactly two players.',
    'Match 1: all registered teams compete. The Top 3 teams advance.',
    'Match 2: the remaining 3 teams compete. The Top 2 teams advance.',
    'Match 3: the final 2 teams compete. The finalist duo that places higher wins Maxi Royale.',
    'Placement is the only scoring system for Tournament #001. No kill points or bonus scoring.',
    'Players must use the registered EA IDs unless tournament staff approves a change.',
    'Tournament staff may update operational rules if REDSEC custom-server limitations require it.',
  ]
  for (let i = 0; i < rules.length; i++)
    await db
      .prepare(`INSERT INTO tournament_rules(tournament_id,sort_order,rule_text) VALUES(?,?,?)`)
      .bind(id, i + 1, rules[i])
      .run()
  const matches = [
    [1, 'MATCH 01 · QUALIFIER', 'QUALIFIER', 'All registered teams compete. Top 3 advance.'],
    [2, 'MATCH 02 · ELIMINATION', 'ELIMINATION', 'Three teams remain. Top 2 advance.'],
    [3, 'MATCH 03 · FINAL', 'FINAL', 'Two finalist duos. Higher placement wins Maxi Royale.'],
  ]
  for (const m of matches)
    await db
      .prepare(
        `INSERT INTO tournament_matches(tournament_id,match_number,title,stage,status,notes) VALUES(?,?,?,?,'upcoming',?)`,
      )
      .bind(id, ...m)
      .run()
}

function tournamentMap(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    number: Number(row.tournament_number),
    slug: row.slug,
    name: row.name,
    game: row.game,
    format: row.format,
    teamSize: Number(row.team_size || 1),
    maxTeams: Number(row.max_teams || 0),
    minTeams: Number(row.min_teams || 0),
    status: row.status,
    registrationOpen: Boolean(row.registration_open),
    eventDate: row.event_date || '',
    dateLabel: row.date_label || 'TBD',
    prizeTitle: row.prize_title || 'PRIZE PACKAGE',
    prizeDescription: row.prize_description || '',
    streamUrl: row.stream_url || '',
    heroTagline: row.hero_tagline || '',
    description: row.description || '',
    isCurrent: Boolean(row.is_current),
    archived: Boolean(row.archived),
    championTeamId: row.champion_team_id ? Number(row.champion_team_id) : null,
    finalistTeamId: row.finalist_team_id ? Number(row.finalist_team_id) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
async function tournamentTeamMap(db, row, includePrivate = false) {
  const p = await db.prepare(`SELECT * FROM tournament_players WHERE team_id=? ORDER BY slot`).bind(row.id).all()
  return {
    id: Number(row.id),
    teamName: row.team_name,
    status: row.status,
    notes: includePrivate ? row.notes || '' : '',
    createdAt: row.created_at,
    players: (p.results || []).map((x) => ({
      slot: Number(x.slot),
      name: x.player_name,
      ...(includePrivate ? { gameId: x.game_id, discord: x.discord, employeeNftMint: x.employee_nft_mint || '' } : {}),
    })),
  }
}
async function buildTournamentPayload(db, row, includePrivate = false) {
  const tournament = tournamentMap(row)
  const teamRows = await db
    .prepare(
      `SELECT * FROM tournament_teams WHERE tournament_id=? ${includePrivate ? '' : "AND status='registered'"} ORDER BY created_at ASC`,
    )
    .bind(row.id)
    .all()
  const teams = []
  for (const t of teamRows.results || []) teams.push(await tournamentTeamMap(db, t, includePrivate))
  const rr = await db
    .prepare(`SELECT * FROM tournament_rules WHERE tournament_id=? ORDER BY sort_order,id`)
    .bind(row.id)
    .all()
  const mm = await db
    .prepare(`SELECT * FROM tournament_matches WHERE tournament_id=? ORDER BY match_number`)
    .bind(row.id)
    .all()
  const matches = []
  for (const m of mm.results || []) {
    const res = await db
      .prepare(
        `SELECT r.*,t.team_name FROM tournament_match_results r JOIN tournament_teams t ON t.id=r.team_id WHERE r.match_id=? ORDER BY r.placement ASC`,
      )
      .bind(m.id)
      .all()
    matches.push({
      id: Number(m.id),
      matchNumber: Number(m.match_number),
      title: m.title,
      stage: m.stage,
      status: m.status,
      notes: m.notes || '',
      results: (res.results || []).map((x) => ({
        teamId: Number(x.team_id),
        teamName: x.team_name,
        placement: Number(x.placement),
        eliminated: Boolean(x.eliminated),
        notes: x.notes || '',
      })),
    })
  }
  const registered = teams.filter((t) => t.status === 'registered').length
  const champion = teams.find((t) => t.id === tournament.championTeamId) || null
  const finalist = teams.find((t) => t.id === tournament.finalistTeamId) || null
  return {
    tournament,
    capacity: {
      registered,
      max: tournament.maxTeams,
      players: registered * tournament.teamSize,
      playerMax: tournament.maxTeams * tournament.teamSize,
    },
    teams,
    rules: (rr.results || []).map((x) => ({ id: Number(x.id), order: Number(x.sort_order), text: x.rule_text })),
    matches,
    champion,
    finalist,
  }
}
async function publicTournamentCurrent(request, env, cors) {
  requireDb(env)
  await ensureTournamentTables(env.DB)
  let row = await env.DB.prepare(
    `SELECT * FROM tournaments WHERE is_current=1 ORDER BY updated_at DESC LIMIT 1`,
  ).first()
  if (!row)
    row = await env.DB.prepare(
      `SELECT * FROM tournaments WHERE archived=0 ORDER BY tournament_number DESC LIMIT 1`,
    ).first()
  if (!row) throw httpError(404, 'No tournament is currently scheduled.')
  return json({ success: true, ...(await buildTournamentPayload(env.DB, row, false)) }, 200, cors)
}
async function publicTournamentList(request, env, cors) {
  requireDb(env)
  await ensureTournamentTables(env.DB)
  const r = await env.DB.prepare(
    `SELECT t.*,(SELECT COUNT(*) FROM tournament_teams tm WHERE tm.tournament_id=t.id AND tm.status='registered') registered_teams,(SELECT team_name FROM tournament_teams tm WHERE tm.id=t.champion_team_id) champion_name FROM tournaments t WHERE status<>'draft' ORDER BY tournament_number DESC`,
  ).all()
  return json(
    {
      success: true,
      tournaments: (r.results || []).map((x) => ({
        ...tournamentMap(x),
        registeredTeams: Number(x.registered_teams || 0),
        championName: x.champion_name || '',
      })),
    },
    200,
    cors,
  )
}
async function publicTournamentGet(request, url, env, cors) {
  requireDb(env)
  await ensureTournamentTables(env.DB)
  const slug = String(url.searchParams.get('slug') || '')
    .trim()
    .slice(0, 80)
  const row = slug
    ? await env.DB.prepare(`SELECT * FROM tournaments WHERE slug=? AND status<>'draft'`).bind(slug).first()
    : null
  if (!row) throw httpError(404, 'Tournament not found.')
  return json({ success: true, ...(await buildTournamentPayload(env.DB, row, false)) }, 200, cors)
}
function cleanTournamentField(v, max, label, required = true) {
  const s = String(v || '')
    .trim()
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, max)
  if (required && !s) throw httpError(400, `${label} is required.`)
  return s
}
function cleanDiscord(v) {
  const s = cleanTournamentField(v, 80, 'Discord')
  if (!/^@?[A-Za-z0-9._-]{2,80}$/.test(s)) throw httpError(400, 'Enter a valid Discord username.')
  return s.replace(/^@/, '')
}
async function registerTournamentTeam(request, env, cors) {
  requireDb(env)
  await ensureTournamentTables(env.DB)
  await securityRateLimit(request, env, 'tournament-register', 8, 3600)
  const b = await readJson(request)
  const tournamentId = positiveId(b.tournamentId, 'Valid tournament required.')
  const t = await env.DB.prepare(`SELECT * FROM tournaments WHERE id=?`).bind(tournamentId).first()
  if (!t) throw httpError(404, 'Tournament not found.')
  if (!Number(t.registration_open) || !['registration', 'upcoming'].includes(String(t.status)))
    throw httpError(409, 'Registration is not open for this tournament.')
  const count = await env.DB.prepare(
    `SELECT COUNT(*) n FROM tournament_teams WHERE tournament_id=? AND status='registered'`,
  )
    .bind(tournamentId)
    .first()
  if (Number(count?.n || 0) >= Number(t.max_teams || 0)) throw httpError(409, 'This tournament is full.')
  const teamName = cleanTournamentField(b.teamName, 60, 'Team name')
  const duplicate = await env.DB.prepare(
    `SELECT id FROM tournament_teams WHERE tournament_id=? AND lower(team_name)=lower(?) AND status IN ('registered','pending') LIMIT 1`,
  )
    .bind(tournamentId, teamName)
    .first()
  if (duplicate) throw httpError(409, 'That team name is already registered.')
  const players = Array.isArray(b.players) ? b.players : []
  if (players.length !== Number(t.team_size || 1))
    throw httpError(400, `This tournament requires exactly ${Number(t.team_size || 1)} players per team.`)
  const cleaned = players.map((p, i) => ({
    slot: i + 1,
    name: cleanTournamentField(p.name, 50, `Player ${i + 1} name`),
    gameId: cleanTournamentField(p.gameId, 80, `Player ${i + 1} game ID`),
    discord: cleanDiscord(p.discord),
  }))
  for (const p of cleaned) {
    const used = await env.DB.prepare(
      `SELECT tp.id FROM tournament_players tp JOIN tournament_teams tt ON tt.id=tp.team_id WHERE tt.tournament_id=? AND tt.status IN ('registered','pending') AND (lower(tp.game_id)=lower(?) OR lower(tp.discord)=lower(?)) LIMIT 1`,
    )
      .bind(tournamentId, p.gameId, p.discord)
      .first()
    if (used) throw httpError(409, `${p.name}'s game ID or Discord is already registered in this tournament.`)
  }
  const r = await env.DB.prepare(
    `INSERT INTO tournament_teams(tournament_id,team_name,status,created_at,updated_at) VALUES(?,?,'registered',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(tournamentId, teamName)
    .run()
  const teamId = Number(r.meta?.last_row_id || 0)
  for (const p of cleaned)
    await env.DB.prepare(
      `INSERT INTO tournament_players(team_id,slot,player_name,game_id,discord,created_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)`,
    )
      .bind(teamId, p.slot, p.name, p.gameId, p.discord)
      .run()
  return json({ success: true, teamId, teamName, status: 'registered' }, 201, cors)
}

async function adminTournamentList(request, env, cors) {
  await requireManager(request, env)
  await ensureTournamentTables(env.DB)
  const r = await env.DB.prepare(`SELECT * FROM tournaments ORDER BY tournament_number DESC`).all()
  const out = []
  for (const row of r.results || []) out.push(await buildTournamentPayload(env.DB, row, true))
  return json({ success: true, tournaments: out }, 200, cors)
}
async function adminTournamentCreate(request, env, cors) {
  await requireManager(request, env)
  await ensureTournamentTables(env.DB)
  const b = await readJson(request)
  const name = cleanTournamentField(b.name, 100, 'Tournament name'),
    game = cleanTournamentField(b.game, 100, 'Game'),
    slug = cleanTournamentField(
      b.slug ||
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, ''),
      80,
      'Slug',
    )
  const maxRow = await env.DB.prepare(`SELECT COALESCE(MAX(tournament_number),0) n FROM tournaments`).first()
  const number = Number(maxRow?.n || 0) + 1
  const r = await env.DB.prepare(
    `INSERT INTO tournaments(tournament_number,slug,name,game,format,team_size,max_teams,min_teams,status,registration_open,date_label,prize_title,prize_description,stream_url,hero_tagline,description,is_current,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?, 'upcoming',0,'DATE TBD','PRIZE PACKAGE','Prize details coming soon.','','','',0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(
      number,
      slug,
      name,
      game,
      cleanTournamentField(b.format || 'Tournament', 100, 'Format'),
      Math.max(1, Math.min(16, Number(b.teamSize || 1) || 1)),
      Math.max(2, Math.min(500, Number(b.maxTeams || 32) || 32)),
      Math.max(2, Math.min(500, Number(b.minTeams || 2) || 2)),
    )
    .run()
  return json({ success: true, id: Number(r.meta?.last_row_id || 0), number }, 201, cors)
}
async function adminTournamentUpdate(request, env, cors) {
  await requireManager(request, env)
  await ensureTournamentTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid tournament required.')
  const old = await env.DB.prepare(`SELECT * FROM tournaments WHERE id=?`).bind(id).first()
  if (!old) throw httpError(404, 'Tournament not found.')
  const status = TOURNAMENT_STATUSES.has(String(b.status)) ? String(b.status) : old.status
  const stream = b.streamUrl ? requireTrustedExternalUrl(b.streamUrl, 'Tournament stream') : ''
  const current = b.isCurrent ? 1 : 0
  if (current) await env.DB.prepare(`UPDATE tournaments SET is_current=0`).run()
  await env.DB.prepare(
    `UPDATE tournaments SET name=?,game=?,format=?,team_size=?,max_teams=?,min_teams=?,status=?,registration_open=?,event_date=?,date_label=?,prize_title=?,prize_description=?,stream_url=?,hero_tagline=?,description=?,is_current=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(
      cleanTournamentField(b.name, 100, 'Tournament name'),
      cleanTournamentField(b.game, 100, 'Game'),
      cleanTournamentField(b.format, 120, 'Format'),
      Math.max(1, Math.min(16, Number(b.teamSize) || 1)),
      Math.max(2, Math.min(500, Number(b.maxTeams) || 32)),
      Math.max(2, Math.min(500, Number(b.minTeams) || 2)),
      status,
      b.registrationOpen ? 1 : 0,
      String(b.eventDate || '').slice(0, 10) || null,
      cleanTournamentField(b.dateLabel || 'DATE TBD', 60, 'Date label'),
      cleanTournamentField(b.prizeTitle || 'PRIZE PACKAGE', 100, 'Prize title'),
      cleanTournamentField(b.prizeDescription || '', 800, 'Prize description', false),
      stream,
      cleanTournamentField(b.heroTagline || '', 140, 'Hero tagline', false),
      cleanTournamentField(b.description || '', 1000, 'Description', false),
      current,
      id,
    )
    .run()
  if (Array.isArray(b.rules)) {
    await env.DB.prepare(`DELETE FROM tournament_rules WHERE tournament_id=?`).bind(id).run()
    let n = 0
    for (const rule of b.rules
      .map((x) => String(x || '').trim())
      .filter(Boolean)
      .slice(0, 50)) {
      n++
      await env.DB.prepare(`INSERT INTO tournament_rules(tournament_id,sort_order,rule_text) VALUES(?,?,?)`)
        .bind(id, n, rule.slice(0, 500))
        .run()
    }
  }
  return json({ success: true }, 200, cors)
}
async function adminTournamentTeamUpdate(request, env, cors) {
  await requireManager(request, env)
  await ensureTournamentTables(env.DB)
  const b = await readJson(request),
    teamId = positiveId(b.teamId, 'Valid team required.')
  const status = TEAM_STATUSES.has(String(b.status)) ? String(b.status) : 'registered'
  const row = await env.DB.prepare(`SELECT id FROM tournament_teams WHERE id=?`).bind(teamId).first()
  if (!row) throw httpError(404, 'Team not found.')
  await env.DB.prepare(`UPDATE tournament_teams SET status=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .bind(status, cleanTournamentField(b.notes || '', 500, 'Notes', false), teamId)
    .run()
  return json({ success: true, status }, 200, cors)
}
async function adminTournamentMatchUpsert(request, env, cors) {
  await requireManager(request, env)
  await ensureTournamentTables(env.DB)
  const b = await readJson(request),
    tournamentId = positiveId(b.tournamentId, 'Valid tournament required.'),
    matchNumber = Math.max(1, Math.min(99, Number(b.matchNumber) || 1))
  let match = await env.DB.prepare(`SELECT * FROM tournament_matches WHERE tournament_id=? AND match_number=?`)
    .bind(tournamentId, matchNumber)
    .first()
  if (!match) {
    const r = await env.DB.prepare(
      `INSERT INTO tournament_matches(tournament_id,match_number,title,stage,status,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
      .bind(
        tournamentId,
        matchNumber,
        cleanTournamentField(b.title || `MATCH ${matchNumber}`, 100, 'Match title'),
        cleanTournamentField(b.stage || '', 60, 'Stage', false),
        cleanTournamentField(b.status || 'upcoming', 30, 'Status'),
        cleanTournamentField(b.notes || '', 500, 'Notes', false),
      )
      .run()
    match = { id: Number(r.meta?.last_row_id || 0) }
  } else {
    await env.DB.prepare(
      `UPDATE tournament_matches SET title=?,stage=?,status=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(
        cleanTournamentField(b.title || match.title, 100, 'Match title'),
        cleanTournamentField(b.stage || match.stage || '', 60, 'Stage', false),
        cleanTournamentField(b.status || match.status || 'upcoming', 30, 'Status'),
        cleanTournamentField(b.notes || match.notes || '', 500, 'Notes', false),
        match.id,
      )
      .run()
  }
  const results = Array.isArray(b.results) ? b.results : []
  for (const item of results) {
    const teamId = positiveId(item.teamId, 'Valid result team required.'),
      placement = Math.max(1, Math.min(500, Number(item.placement) || 1))
    await env.DB.prepare(
      `INSERT INTO tournament_match_results(match_id,team_id,placement,eliminated,notes,created_at,updated_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(match_id,team_id) DO UPDATE SET placement=excluded.placement,eliminated=excluded.eliminated,notes=excluded.notes,updated_at=CURRENT_TIMESTAMP`,
    )
      .bind(
        match.id,
        teamId,
        placement,
        item.eliminated ? 1 : 0,
        cleanTournamentField(item.notes || '', 300, 'Result note', false),
      )
      .run()
  }
  return json({ success: true, matchId: Number(match.id) }, 200, cors)
}
async function adminTournamentFinalize(request, env, cors) {
  await requireManager(request, env)
  await ensureTournamentTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid tournament required.'),
    champion = positiveId(b.championTeamId, 'Champion team required.'),
    finalist = b.finalistTeamId ? positiveId(b.finalistTeamId, 'Finalist team required.') : null
  const t = await env.DB.prepare(`SELECT * FROM tournaments WHERE id=?`).bind(id).first()
  if (!t) throw httpError(404, 'Tournament not found.')
  const valid = await env.DB.prepare(`SELECT COUNT(*) n FROM tournament_teams WHERE tournament_id=? AND id IN (?,?)`)
    .bind(id, champion, finalist || champion)
    .first()
  if (Number(valid?.n || 0) < (finalist && finalist !== champion ? 2 : 1))
    throw httpError(400, 'Champion/finalist must be registered to this tournament.')
  await env.DB.prepare(
    `UPDATE tournaments SET champion_team_id=?,finalist_team_id=?,status='completed',registration_open=0,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(champion, finalist, id)
    .run()
  return json({ success: true, status: 'completed' }, 200, cors)
}
async function adminTournamentArchive(request, env, cors) {
  await requireManager(request, env)
  await ensureTournamentTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.id, 'Valid tournament required.')
  await env.DB.prepare(
    `UPDATE tournaments SET status='archived',archived=1,is_current=0,registration_open=0,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(id)
    .run()
  return json({ success: true, status: 'archived' }, 200, cors)
}

// ===== STUPID MFs DIGITAL PACKS / BLASTER BOX V1 =====
// ADDITIVE ONLY.
// Uses existing DB, Helius, CORS, crypto, cleanWallet(), base58Decode(),
// json(), httpError(), securityRateLimit(), sha256(), requireManager(),
// getAllAssetsByOwner(), belongsToCollection() and formatNft() helpers.
// No existing table, route or subsystem is altered.

const BLASTER_PACK_CONFIG = Object.freeze({
  white: Object.freeze({ label: 'WHITE PACK', weight: 60, rebatePercent: 10 }),
  silver: Object.freeze({ label: 'SILVER PACK', weight: 30, rebatePercent: 25 }),
  gold: Object.freeze({ label: 'GOLD PACK', weight: 10, rebatePercent: 50 }),
})
const BLASTER_SESSION_MINUTES = 45
const BLASTER_REQUIRED_MINTS = 5

async function ensureBlasterTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS blaster_challenges (
    wallet_address TEXT PRIMARY KEY,
    challenge TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS blaster_sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    wallet_address TEXT NOT NULL,
    baseline_count INTEGER NOT NULL DEFAULT 0,
    baseline_mints_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'waiting',
    tier TEXT NOT NULL DEFAULT '',
    rebate_percent INTEGER NOT NULL DEFAULT 0,
    rebate_sol REAL NOT NULL DEFAULT 0,
    roll_value REAL,
    nfts_json TEXT NOT NULL DEFAULT '[]',
    provenance_json TEXT NOT NULL DEFAULT '[]',
    payment_status TEXT NOT NULL DEFAULT 'unpaid',
    payment_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verified_at TEXT,
    paid_at TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL
  )`,
    )
    .run()

  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_blaster_wallet_status
    ON blaster_sessions(wallet_address,status,created_at)`,
    )
    .run()

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS blaster_nfts (
    nft_mint TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    nft_name TEXT NOT NULL DEFAULT 'Stupid MF',
    nft_image TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()

  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_blaster_nfts_session
    ON blaster_nfts(session_id)`,
    )
    .run()
}

function blasterMintPriceSol(env) {
  const n = Number(env.BLASTER_MINT_PRICE_SOL || 0.5)
  return Number.isFinite(n) && n > 0 ? n : 0.5
}

function blasterSessionToken() {
  return crypto.randomUUID() + crypto.randomUUID()
}

function blasterExpiration() {
  return new Date(Date.now() + BLASTER_SESSION_MINUTES * 60 * 1000).toISOString()
}

async function createBlasterChallenge(request, env, cors) {
  requireDb(env)
  await ensureBlasterTables(env.DB)
  await securityRateLimit(request, env, 'blaster-challenge', 30, 3600)

  const body = await readJson(request)
  const walletAddress = cleanWallet(body.walletAddress)
  const nonce = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()
  const challenge = [
    'STUPID MFs BLASTER BOX AUTHORIZATION',
    `Wallet: ${walletAddress}`,
    `Nonce: ${nonce}`,
    `Expires: ${expiresAt}`,
    'Signing this message does not move funds.',
  ].join('\n')

  await env.DB.prepare(
    `INSERT INTO blaster_challenges(wallet_address,challenge,expires_at,created_at)
    VALUES(?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(wallet_address) DO UPDATE SET
      challenge=excluded.challenge,
      expires_at=excluded.expires_at,
      created_at=CURRENT_TIMESTAMP`,
  )
    .bind(walletAddress, challenge, expiresAt)
    .run()

  return json({ success: true, challenge, expiresAt }, 200, cors)
}

async function verifyBlasterWalletSignature(db, walletAddress, challenge, signatureBase64) {
  const row = await db
    .prepare(`SELECT challenge,expires_at FROM blaster_challenges WHERE wallet_address=?`)
    .bind(walletAddress)
    .first()
  if (!row || row.challenge !== challenge)
    throw httpError(401, 'Blaster authorization challenge is missing or invalid.')
  if (Date.parse(String(row.expires_at || '')) < Date.now())
    throw httpError(401, 'Blaster authorization challenge expired.')

  const publicKey = base58Decode(walletAddress)
  const signature = base64Decode(signatureBase64 || '')
  const key = await crypto.subtle.importKey('raw', publicKey, { name: 'Ed25519' }, false, ['verify'])
  const valid = await crypto.subtle.verify({ name: 'Ed25519' }, key, signature, new TextEncoder().encode(challenge))
  if (!valid) throw httpError(401, 'Wallet signature could not be verified.')

  await db.prepare('DELETE FROM blaster_challenges WHERE wallet_address=?').bind(walletAddress).run()
}

async function startBlasterSession(request, env, cors) {
  requireDb(env)
  await ensureBlasterTables(env.DB)
  await securityRateLimit(request, env, 'blaster-start', 12, 3600)

  const body = await readJson(request)
  const walletAddress = cleanWallet(body.walletAddress)
  await verifyBlasterWalletSignature(env.DB, walletAddress, String(body.challenge || ''), String(body.signature || ''))

  const baselineAssets = await getAllAssetsByOwner(walletAddress, env.HELIUS_API_KEY)
  const baseline = baselineAssets.filter(belongsToCollection).map(formatNft)
  const baselineMints = baseline.map((n) => n.mint).filter(Boolean)

  // One open Blaster session per wallet. Old waiting sessions become cancelled,
  // but completed/qualified records are never modified or rerolled.
  await env.DB.prepare(
    `UPDATE blaster_sessions
    SET status='cancelled',updated_at=CURRENT_TIMESTAMP
    WHERE wallet_address=? AND status IN ('waiting','indexing')`,
  )
    .bind(walletAddress)
    .run()

  const id = crypto.randomUUID()
  const token = blasterSessionToken()
  const tokenHash = await sha256(token)
  const expiresAt = blasterExpiration()

  await env.DB.prepare(
    `INSERT INTO blaster_sessions(
    id,token_hash,wallet_address,baseline_count,baseline_mints_json,status,expires_at,created_at,updated_at
  ) VALUES(?,?,?,?,?,'waiting',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
  )
    .bind(id, tokenHash, walletAddress, baseline.length, JSON.stringify(baselineMints), expiresAt)
    .run()

  return json(
    {
      success: true,
      sessionId: id,
      sessionToken: token,
      walletAddress,
      baselineCount: baseline.length,
      requiredFreshMints: BLASTER_REQUIRED_MINTS,
      expiresAt,
    },
    201,
    cors,
  )
}

async function requireBlasterSession(db, sessionId, token) {
  const id = String(sessionId || '').trim()
  if (!id || !token) throw httpError(401, 'Blaster session authorization required.')
  const tokenHash = await sha256(String(token))
  const row = await db.prepare('SELECT * FROM blaster_sessions WHERE id=? AND token_hash=?').bind(id, tokenHash).first()
  if (!row) throw httpError(401, 'Blaster session could not be authorized.')
  return row
}

function parseBlasterJson(value, fallback = []) {
  try {
    const v = JSON.parse(String(value || ''))
    return v ?? fallback
  } catch {
    return fallback
  }
}

function publicBlasterRow(row) {
  const nfts = parseBlasterJson(row.nfts_json, [])
  return {
    sessionId: row.id,
    walletAddress: row.wallet_address,
    status: row.status,
    tier: row.tier || '',
    rebatePercent: Number(row.rebate_percent || 0),
    rebateSol: Number(row.rebate_sol || 0),
    nfts,
    paymentStatus: row.payment_status || 'unpaid',
    createdAt: row.created_at,
    verifiedAt: row.verified_at || '',
    paidAt: row.paid_at || '',
  }
}

function rollBlasterPack() {
  const bytes = new Uint32Array(1)
  crypto.getRandomValues(bytes)
  const roll = (bytes[0] / 0x100000000) * 100
  let tier = 'white'
  if (roll >= 90) tier = 'gold'
  else if (roll >= 60) tier = 'silver'
  return { tier, roll, ...BLASTER_PACK_CONFIG[tier] }
}

async function blasterRecentWalletTransactions(env, walletAddress, sinceMs) {
  if (!env.HELIUS_API_KEY) throw httpError(500, 'Helius API secret is not configured.')
  const endpoint = `https://api.helius.xyz/v0/addresses/${encodeURIComponent(walletAddress)}/transactions?api-key=${encodeURIComponent(env.HELIUS_API_KEY)}&limit=100`
  const response = await fetch(endpoint, { headers: { Accept: 'application/json' } })
  const text = await response.text()
  let data = []
  try {
    data = text ? JSON.parse(text) : []
  } catch {}
  if (!response.ok) throw httpError(502, `Helius transaction indexing returned HTTP ${response.status}.`)
  return (Array.isArray(data) ? data : []).filter((tx) => {
    const ms = Number(tx?.timestamp || 0) * 1000
    return !ms || ms >= sinceMs - 120000
  })
}

function blasterTxMentionsMint(tx, mint) {
  try {
    return JSON.stringify(tx).includes(String(mint))
  } catch {
    return false
  }
}
function blasterEnhancedType(tx) {
  return String(tx?.type || tx?.events?.nft?.type || '').toUpperCase()
}
function blasterTxIsNftMint(tx) {
  const type = blasterEnhancedType(tx)
  return type === 'NFT_MINT' || type === 'COMPRESSED_NFT_MINT' || /(^|_)NFT_MINT($|_)/.test(type)
}
function blasterTxIsTransfer(tx) {
  const type = blasterEnhancedType(tx)
  return type === 'TRANSFER' || type === 'NFT_TRANSFER' || type === 'COMPRESSED_NFT_TRANSFER' || /TRANSFER/.test(type)
}

function blasterLooksLikeMintSource(tx) {
  const source = String(tx?.source || tx?.description || '').toUpperCase()
  return /LAUNCH|CANDY|METAPLEX|MINT/.test(source)
}

async function verifyBlasterMintProvenance(env, walletAddress, freshNfts, createdAt) {
  const createdMs = parseD1TimestampUtc(createdAt)
  const sinceMs = Number.isFinite(createdMs) ? createdMs : Date.now() - 60 * 60 * 1000
  const transactions = await blasterRecentWalletTransactions(env, walletAddress, sinceMs)

  const evidence = freshNfts.map((nft) => {
    const related = transactions.filter((tx) => blasterTxMentionsMint(tx, nft.mint))
    const strictMintTx = related.find(blasterTxIsNftMint)
    const sourceMintTx = related.find((tx) => blasterLooksLikeMintSource(tx) && !blasterTxIsTransfer(tx))
    const anyNonTransferTx = related.find((tx) => !blasterTxIsTransfer(tx))
    const acceptedMintTx = strictMintTx || sourceMintTx || anyNonTransferTx || null

    // A distinct enhanced transfer event for the same NFT is treated as transfer-in
    // and prevents automatic qualification.
    const transferTx = related.find((tx) => blasterTxIsTransfer(tx) && tx !== acceptedMintTx)

    return {
      mint: nft.mint,
      minted: Boolean(acceptedMintTx),
      verificationMode: strictMintTx
        ? 'helius_nft_mint'
        : sourceMintTx
          ? 'recognized_mint_source'
          : anyNonTransferTx
            ? 'recent_non_transfer_provenance'
            : 'not_indexed',
      mintType: blasterEnhancedType(acceptedMintTx),
      mintSource: String(acceptedMintTx?.source || ''),
      mintSignature: acceptedMintTx?.signature || '',
      transferInSeen: Boolean(transferTx),
      transferSignature: transferTx?.signature || '',
      relatedTransactionCount: related.length,
    }
  })

  return {
    verified: evidence.length === BLASTER_REQUIRED_MINTS && evidence.every((x) => x.minted && !x.transferInSeen),
    evidence,
  }
}

async function verifyBlasterSession(request, env, cors) {
  requireDb(env)
  await ensureBlasterTables(env.DB)
  await securityRateLimit(request, env, 'blaster-verify-v2', 900, 3600)

  const body = await readJson(request)
  let row = await requireBlasterSession(env.DB, body.sessionId, body.sessionToken)

  if (row.status === 'qualified' || row.status === 'paid') {
    return json({ success: true, qualified: true, ...publicBlasterRow(row) }, 200, cors)
  }
  if (row.status === 'cancelled') throw httpError(409, 'This Blaster session was replaced by a newer session.')
  if (Date.parse(String(row.expires_at || '')) < Date.now()) {
    await env.DB.prepare("UPDATE blaster_sessions SET status='expired',updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(row.id)
      .run()
    throw httpError(410, 'This Blaster session expired. Start a new one before minting.')
  }

  const baseline = new Set(parseBlasterJson(row.baseline_mints_json, []))
  const currentAssets = await getAllAssetsByOwner(row.wallet_address, env.HELIUS_API_KEY)
  const current = currentAssets.filter(belongsToCollection).map(formatNft)
  const fresh = current.filter((n) => n?.mint && !baseline.has(n.mint))

  if (fresh.length < BLASTER_REQUIRED_MINTS) {
    await env.DB.prepare("UPDATE blaster_sessions SET status='waiting',updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(row.id)
      .run()
    return json(
      {
        success: true,
        qualified: false,
        status: 'waiting',
        freshCount: fresh.length,
        requiredFreshMints: BLASTER_REQUIRED_MINTS,
        message: `Waiting for ${BLASTER_REQUIRED_MINTS - fresh.length} more fresh Stupid MF mint(s) to index.`,
      },
      200,
      cors,
    )
  }

  if (fresh.length > BLASTER_REQUIRED_MINTS) {
    await env.DB.prepare("UPDATE blaster_sessions SET status='needs_review',updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(row.id)
      .run()
    return json(
      {
        success: true,
        qualified: false,
        status: 'needs_review',
        freshCount: fresh.length,
        message: 'More than 5 new Stupid MFs appeared in this session. Manager review is required; no pack was rolled.',
      },
      200,
      cors,
    )
  }

  const reused = []
  for (const nft of fresh) {
    const existing = await env.DB.prepare('SELECT session_id FROM blaster_nfts WHERE nft_mint=?').bind(nft.mint).first()
    if (existing) reused.push(nft.mint)
  }
  if (reused.length) {
    await env.DB.prepare("UPDATE blaster_sessions SET status='needs_review',updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(row.id)
      .run()
    throw httpError(409, 'One or more of these NFTs has already been assigned to a Blaster claim.')
  }

  let provenance
  try {
    provenance = await verifyBlasterMintProvenance(env, row.wallet_address, fresh, row.created_at)
  } catch (error) {
    console.warn('Blaster provenance indexing unavailable', error?.message || error)
    provenance = { verified: false, evidence: fresh.map((n) => ({ mint: n.mint, minted: false, indexing: true })) }
  }

  if (!provenance.verified) {
    await env.DB.prepare(
      `UPDATE blaster_sessions SET status='indexing',provenance_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
      .bind(JSON.stringify(provenance.evidence), row.id)
      .run()
    return json(
      {
        success: true,
        qualified: false,
        status: 'indexing',
        freshCount: fresh.length,
        requiredFreshMints: BLASTER_REQUIRED_MINTS,
        message: 'All 5 MFs are visible. Waiting for mint transaction provenance to finish indexing.',
      },
      200,
      cors,
    )
  }

  const result = rollBlasterPack()
  const mintPrice = blasterMintPriceSol(env)
  const rebateSol = Number(((mintPrice * BLASTER_REQUIRED_MINTS * result.rebatePercent) / 100).toFixed(6))
  const nftsJson = JSON.stringify(
    fresh.map((n) => ({
      mint: n.mint,
      name: n.name || 'Stupid MF',
      image: n.image || '',
    })),
  )

  const statements = fresh.map((nft) =>
    env.DB.prepare(
      `INSERT INTO blaster_nfts(nft_mint,session_id,nft_name,nft_image,created_at)
      VALUES(?,?,?,?,CURRENT_TIMESTAMP)`,
    ).bind(nft.mint, row.id, nft.name || 'Stupid MF', nft.image || ''),
  )
  statements.push(
    env.DB.prepare(
      `UPDATE blaster_sessions SET
      status='qualified',tier=?,rebate_percent=?,rebate_sol=?,roll_value=?,
      nfts_json=?,provenance_json=?,verified_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND status IN ('waiting','indexing')`,
    ).bind(
      result.tier,
      result.rebatePercent,
      rebateSol,
      result.roll,
      nftsJson,
      JSON.stringify(provenance.evidence),
      row.id,
    ),
  )

  try {
    await env.DB.batch(statements)
  } catch (error) {
    // If another verification request won the race, return the already-saved result.
    row = await env.DB.prepare('SELECT * FROM blaster_sessions WHERE id=?').bind(row.id).first()
    if (row?.status === 'qualified' || row?.status === 'paid') {
      return json({ success: true, qualified: true, ...publicBlasterRow(row) }, 200, cors)
    }
    throw error
  }

  row = await env.DB.prepare('SELECT * FROM blaster_sessions WHERE id=?').bind(row.id).first()

  await sendManagerEmail(env, {
    subject: `STUPID MFs · ${String(row.tier || '').toUpperCase()} BLASTER PULL`,
    html: `<p><strong>New Blaster Box pull</strong></p>
      <p>Wallet: ${escapeHtml(row.wallet_address)}</p>
      <p>Pack: ${escapeHtml(String(row.tier || '').toUpperCase())} · Rebate: ${Number(row.rebate_percent || 0)}% · ${Number(row.rebate_sol || 0)} SOL</p>
      <p>Session: ${escapeHtml(row.id)}</p>
      <p>Open the Blaster Desk in Manager Office to review and mark paid.</p>`,
  }).catch(() => {})

  return json({ success: true, qualified: true, ...publicBlasterRow(row) }, 200, cors)
}

async function getBlasterResult(request, url, env, cors) {
  requireDb(env)
  await ensureBlasterTables(env.DB)
  const row = await requireBlasterSession(env.DB, url.searchParams.get('sessionId'), url.searchParams.get('token'))
  return json(
    {
      success: true,
      qualified: row.status === 'qualified' || row.status === 'paid',
      ...publicBlasterRow(row),
    },
    200,
    cors,
  )
}

async function listAdminBlasterSessions(request, env, cors) {
  await requireManager(request, env)
  await ensureBlasterTables(env.DB)
  const result = await env.DB.prepare(
    `SELECT * FROM blaster_sessions
    ORDER BY created_at DESC LIMIT 300`,
  ).all()

  return json(
    {
      success: true,
      config: {
        requiredFreshMints: BLASTER_REQUIRED_MINTS,
        mintPriceSol: blasterMintPriceSol(env),
        packs: BLASTER_PACK_CONFIG,
      },
      pulls: (result.results || []).map((row) => ({
        ...publicBlasterRow(row),
        baselineCount: Number(row.baseline_count || 0),
        provenance: parseBlasterJson(row.provenance_json, []),
        paymentNote: row.payment_note || '',
      })),
    },
    200,
    cors,
  )
}

async function markAdminBlasterPaid(request, env, cors) {
  const manager = await requireManager(request, env)
  await ensureBlasterTables(env.DB)
  const body = await readJson(request)
  const id = String(body.sessionId || '').trim()
  if (!id) throw httpError(400, 'A Blaster session ID is required.')
  const note = cleanText(body.note, 500)

  const row = await env.DB.prepare('SELECT * FROM blaster_sessions WHERE id=?').bind(id).first()
  if (!row) throw httpError(404, 'Blaster pull not found.')
  if (!['qualified', 'paid'].includes(String(row.status || '')))
    throw httpError(409, 'Only a qualified Blaster pull can be marked paid.')

  await env.DB.prepare(
    `UPDATE blaster_sessions SET
    status='paid',payment_status='paid',payment_note=?,paid_at=COALESCE(paid_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP
    WHERE id=?`,
  )
    .bind(note || `Marked paid by manager ${manager.wallet_address}`, id)
    .run()

  const updated = await env.DB.prepare('SELECT * FROM blaster_sessions WHERE id=?').bind(id).first()
  return json({ success: true, pull: publicBlasterRow(updated) }, 200, cors)
}

// ===== METAVERSE / VIRTUAL CLOSET V1 =====
// Virtual goods are manual GLB fulfillment. These orders never touch Printify.
const VIRTUAL_RESERVATION_MINUTES = 20
const VIRTUAL_PRODUCTS = Object.freeze({
  'grey-maxi-tee': {
    name: 'Grey Maxi Friends Tee',
    category: 'top',
    image: 'greymaxishirt.png',
    priceCents: 400,
    stock: 20,
  },
  'black-maxi-tee': {
    name: 'Black MAXI Tee',
    category: 'top',
    image: 'blackmaxishirt.png',
    priceCents: 500,
    stock: 18,
  },
  'white-smf-tee': { name: 'White SMF Tee', category: 'top', image: 'SMFSHIRTWHITE.png', priceCents: 500, stock: 18 },
  'blue-smf-tee': { name: 'Blue SMF Tee', category: 'top', image: 'SMFSHIRTBLUE.png', priceCents: 600, stock: 15 },
  'white-long-sleeve': {
    name: 'White Stupid MFs Long Sleeve',
    category: 'top',
    image: 'whitelongsleeve.png',
    priceCents: 600,
    stock: 15,
    longSleeve: true,
  },
  'black-long-sleeve': {
    name: 'Black Stupid MFs Long Sleeve',
    category: 'top',
    image: 'blacklongsleeve.png',
    priceCents: 700,
    stock: 15,
    longSleeve: true,
  },
  'maxi-jersey': { name: 'MAXI Jersey', category: 'top', image: 'maxijersey.png', priceCents: 800, stock: 12 },
  'white-maxi-polo': {
    name: 'White MAXI Polo',
    category: 'top',
    image: 'maxipolowhite.png',
    priceCents: 800,
    stock: 12,
  },
  'red-maxi-polo': { name: 'Red MAXI Polo', category: 'top', image: 'maxipolored.png', priceCents: 1000, stock: 10 },
  'maxi-friends-jacket': {
    name: 'Maxi Friends Jacket',
    category: 'top',
    image: 'maxidodgerjacket.png',
    priceCents: 1200,
    stock: 10,
    longSleeve: true,
  },
  'black-pants': { name: 'Black Pants', category: 'bottom', image: 'blackpants.png', priceCents: 300, stock: 20 },
  'khaki-pants': { name: 'Khaki Pants', category: 'bottom', image: 'khakipants.png', priceCents: 400, stock: 18 },
  'blue-pants': { name: 'Blue Pants', category: 'bottom', image: 'bluepants.png', priceCents: 400, stock: 18 },
  'white-painter-pants': {
    name: 'White Painter Pants',
    category: 'bottom',
    image: 'whitepants.png',
    priceCents: 500,
    stock: 15,
  },
  'camo-cargos': { name: 'Camo Cargos', category: 'bottom', image: 'camopants.png', priceCents: 600, stock: 12 },
  'black-maxi-vans': { name: 'Black MAXI Vans', category: 'shoes', image: 'blackvans.png', priceCents: 500, stock: 18 },
  'blue-maxi-vans': { name: 'Blue MAXI Vans', category: 'shoes', image: 'bluevans.png', priceCents: 600, stock: 15 },
  'maxi-shell-toes': {
    name: 'MAXI Shell Toes',
    category: 'shoes',
    image: 'shelltoesmaxi.png',
    priceCents: 800,
    stock: 12,
  },
  'white-maxi-af1': { name: 'White MAXI AF1s', category: 'shoes', image: 'af1maxi.png', priceCents: 1200, stock: 10 },
  'red-maxi-watch': {
    name: 'Red MAXI Watch',
    category: 'accessory',
    kind: 'watch',
    image: 'maxirolexred.png',
    priceCents: 1500,
    stock: 10,
  },
  'blue-maxi-watch': {
    name: 'Blue Diamond MAXI Watch',
    category: 'accessory',
    kind: 'watch',
    image: 'maxirolexblue.png',
    priceCents: 2000,
    stock: 8,
  },
  'iced-smf-chain': {
    name: 'Iced Stupid MFs Chain',
    category: 'accessory',
    kind: 'chain',
    image: 'maxichain.png',
    priceCents: 2500,
    stock: 5,
  },
})

async function ensureVirtualTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS virtual_inventory (
    sku TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,image TEXT NOT NULL,price_cents INTEGER NOT NULL,
    stock_total INTEGER NOT NULL,stock_reserved INTEGER NOT NULL DEFAULT 0,stock_sold INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS virtual_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,order_number TEXT UNIQUE NOT NULL,public_token TEXT UNIQUE NOT NULL,payment_reference TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_payment',avatar_name TEXT NOT NULL,customer_email TEXT NOT NULL,telegram_username TEXT NOT NULL DEFAULT '',
    items_json TEXT NOT NULL,total_cents INTEGER NOT NULL,payment_signature TEXT UNIQUE,paid_at TEXT,reservation_expires_at TEXT NOT NULL,
    manager_note TEXT NOT NULL DEFAULT '',delivery_url TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_virtual_orders_status ON virtual_orders(status,created_at)`).run()
  for (const [sku, p] of Object.entries(VIRTUAL_PRODUCTS)) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO virtual_inventory(sku,name,category,image,price_cents,stock_total,stock_reserved,stock_sold,active,updated_at)
      VALUES(?,?,?,?,?,?,0,0,1,CURRENT_TIMESTAMP)`,
      )
      .bind(sku, p.name, p.category, p.image, p.priceCents, p.stock)
      .run()
    // Product metadata/pricing can update from code, but stock_total is intentionally preserved once launched.
    await db
      .prepare(
        `UPDATE virtual_inventory SET name=?,category=?,image=?,price_cents=?,updated_at=CURRENT_TIMESTAMP WHERE sku=?`,
      )
      .bind(p.name, p.category, p.image, p.priceCents, sku)
      .run()
  }
}
async function releaseExpiredVirtualReservations(db) {
  await ensureVirtualTables(db)
  const r = await db
    .prepare(
      `SELECT id,items_json FROM virtual_orders WHERE status='pending_payment' AND reservation_expires_at<=CURRENT_TIMESTAMP LIMIT 100`,
    )
    .all()
  for (const order of r.results || []) {
    let items = []
    try {
      items = JSON.parse(order.items_json || '[]')
    } catch {}
    for (const item of items) {
      await db
        .prepare(
          `UPDATE virtual_inventory SET stock_reserved=MAX(0,stock_reserved-1),updated_at=CURRENT_TIMESTAMP WHERE sku=?`,
        )
        .bind(item.sku)
        .run()
    }
    await db
      .prepare(
        `UPDATE virtual_orders SET status='expired',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending_payment'`,
      )
      .bind(order.id)
      .run()
  }
}
function virtualOrderNumber() {
  return `VM-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
}
function virtualPublicProduct(row) {
  const def = VIRTUAL_PRODUCTS[row.sku] || {}
  return {
    sku: row.sku,
    name: row.name,
    category: row.category,
    image: row.image,
    priceCents: Number(row.price_cents),
    stockTotal: Number(row.stock_total),
    available: Math.max(0, Number(row.stock_total) - Number(row.stock_reserved) - Number(row.stock_sold)),
    longSleeve: Boolean(def.longSleeve),
    kind: def.kind || '',
  }
}
async function virtualCatalog(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'virtual-catalog', 90, 60)
  await ensureVirtualTables(env.DB)
  await releaseExpiredVirtualReservations(env.DB)
  const r = await env.DB.prepare(
    `SELECT * FROM virtual_inventory WHERE active=1 ORDER BY CASE category WHEN 'top' THEN 1 WHEN 'bottom' THEN 2 WHEN 'shoes' THEN 3 ELSE 4 END,price_cents ASC,sku ASC`,
  ).all()
  return json(
    {
      success: true,
      currency: 'USDC',
      network: 'Solana',
      reservationMinutes: VIRTUAL_RESERVATION_MINUTES,
      products: (r.results || []).map(virtualPublicProduct),
    },
    200,
    cors,
  )
}
function normalizeVirtualSelection(raw) {
  if (!Array.isArray(raw)) throw httpError(400, 'Choose your virtual fit.')
  const skus = [...new Set(raw.map((x) => String(x || '')))]
  const items = skus.map((sku) => ({ sku, ...VIRTUAL_PRODUCTS[sku] })).filter((x) => x.name)
  const count = (cat) => items.filter((x) => x.category === cat).length
  if (count('top') !== 1 || count('bottom') !== 1 || count('shoes') !== 1)
    throw httpError(400, 'A virtual fit requires exactly one top, one bottom and one pair of shoes.')
  if (count('accessory') > 1) throw httpError(400, 'Choose no more than one accessory for this GLB.')
  if (items.length < 3 || items.length > 4) throw httpError(400, 'Choose one complete virtual fit.')
  return items
}
async function createVirtualOrder(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'virtual-create-order', 12, 3600)
  await ensureVirtualTables(env.DB)
  await releaseExpiredVirtualReservations(env.DB)
  const b = await readJson(request)
  if (!b.ack) throw httpError(400, 'Please acknowledge how virtual GLB outfits work before checkout.')
  const chosen = normalizeVirtualSelection(b.items),
    avatarName = cleanPublicText(b.avatarName, 80, true, 'Avatar name'),
    email = cleanEmail(b.email),
    telegram = cleanUsername(b.telegram, 40)
  const reserved = []
  try {
    for (const item of chosen) {
      const u = await env.DB.prepare(
        `UPDATE virtual_inventory SET stock_reserved=stock_reserved+1,updated_at=CURRENT_TIMESTAMP WHERE sku=? AND active=1 AND (stock_total-stock_reserved-stock_sold)>=1`,
      )
        .bind(item.sku)
        .run()
      if (Number(u.meta?.changes || 0) !== 1)
        throw httpError(
          409,
          `${item.name} just sold out or is currently reserved by another checkout. Refresh the closet and choose another piece.`,
        )
      reserved.push(item.sku)
    }
    const total = chosen.reduce((n, x) => n + Number(x.priceCents || 0), 0),
      orderNumber = virtualOrderNumber(),
      publicToken = crypto.randomUUID() + crypto.randomUUID(),
      reference = newPaymentReference()
    const expires = new Date(Date.now() + VIRTUAL_RESERVATION_MINUTES * 60000).toISOString()
    const stored = chosen.map((x) => ({
      sku: x.sku,
      name: x.name,
      category: x.category,
      image: x.image,
      priceCents: x.priceCents,
    }))
    await env.DB.prepare(
      `INSERT INTO virtual_orders(order_number,public_token,payment_reference,status,avatar_name,customer_email,telegram_username,items_json,total_cents,reservation_expires_at,created_at,updated_at)
      VALUES(?,?,?,'pending_payment',?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
      .bind(orderNumber, publicToken, reference, avatarName, email, telegram, JSON.stringify(stored), total, expires)
      .run()
    return json(
      {
        success: true,
        orderNumber,
        publicToken,
        totalCents: total,
        usdcAmount: usdcAmountString(total),
        network: 'Solana',
        usdcMint: SOLANA_USDC_MINT,
        recipient: MAXI_MART_USDC_WALLET,
        paymentReference: reference,
        paymentUrl: buildSolanaPayUrl(orderNumber, reference, total),
        reservationExpiresAt: expires,
      },
      201,
      cors,
    )
  } catch (error) {
    for (const sku of reserved) {
      await env.DB.prepare(
        `UPDATE virtual_inventory SET stock_reserved=MAX(0,stock_reserved-1),updated_at=CURRENT_TIMESTAMP WHERE sku=?`,
      )
        .bind(sku)
        .run()
        .catch(() => {})
    }
    throw error
  }
}
async function verifyVirtualPayment(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'virtual-verify-payment', 90, 3600)
  await ensureVirtualTables(env.DB)
  await releaseExpiredVirtualReservations(env.DB)
  const b = await readJson(request),
    orderNumber = cleanStoreField(b.orderNumber, 80, 'Order number'),
    publicToken = cleanStoreField(b.publicToken, 100, 'Order token')
  let row = await env.DB.prepare(`SELECT * FROM virtual_orders WHERE order_number=? AND public_token=?`)
    .bind(orderNumber, publicToken)
    .first()
  if (!row) throw httpError(404, 'Virtual order not found.')
  if (row.status === 'paid' || row.status === 'in_progress' || row.status === 'ready' || row.status === 'delivered')
    return json({ success: true, paid: true, status: row.status, orderNumber }, 200, cors)
  if (row.status === 'expired')
    throw httpError(409, 'This fit reservation expired. No stock was charged. Please rebuild your fit.')
  const payment = await findVerifiedStorePayment(env, row.payment_reference, row.total_cents, row.created_at)
  if (!payment) return json({ success: true, paid: false, status: 'pending_payment', orderNumber }, 200, cors)
  const usedVirtual = await env.DB.prepare(`SELECT id FROM virtual_orders WHERE payment_signature=? AND id<>?`)
    .bind(payment.signature, row.id)
    .first()
  if (usedVirtual) throw httpError(409, 'This payment transaction is already assigned to another virtual order.')
  try {
    const usedStore = await env.DB.prepare(`SELECT id FROM store_orders WHERE payment_signature=?`)
      .bind(payment.signature)
      .first()
    if (usedStore) throw httpError(409, 'This payment transaction is already assigned to a merchandise order.')
  } catch (error) {
    if (Number(error?.status) === 409) throw error
  }
  let items = []
  try {
    items = JSON.parse(row.items_json || '[]')
  } catch {}
  for (const item of items) {
    await env.DB.prepare(
      `UPDATE virtual_inventory SET stock_reserved=MAX(0,stock_reserved-1),stock_sold=stock_sold+1,updated_at=CURRENT_TIMESTAMP WHERE sku=?`,
    )
      .bind(item.sku)
      .run()
  }
  await env.DB.prepare(
    `UPDATE virtual_orders SET payment_signature=?,status='paid',paid_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(payment.signature, row.id)
    .run()
  row = await env.DB.prepare(`SELECT * FROM virtual_orders WHERE id=?`).bind(row.id).first()
  await sendStoreCustomerEmail(env, {
    to: row.customer_email,
    subject: `MAXI MART virtual order received — ${row.order_number}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto"><h2>Your virtual fit is paid.</h2><p><strong>${escapeHtml(row.order_number)}</strong> is now in the Stupid MFs Virtual Department queue.</p><p>Avatar: <strong>${escapeHtml(row.avatar_name)}</strong></p><p>We will create a new GLB version wearing the exact outfit you purchased. Your previous GLB versions remain yours.</p><p>Keep Maxin’ Out.<br>MAXI MART</p></div>`,
  })
  await sendManagerEmail(env, {
    subject: `MAXI MART · New Virtual Order — ${row.order_number}`,
    html: `<p><strong>${escapeHtml(row.order_number)}</strong> is PAID and ready for manual GLB fulfillment.</p><p>${escapeHtml(row.avatar_name)} · ${escapeHtml(row.customer_email)} ${row.telegram_username ? `· @${escapeHtml(row.telegram_username)}` : ''}</p>`,
  })
  return json(
    {
      success: true,
      paid: true,
      status: 'paid',
      orderNumber,
      message: 'Payment verified. Your GLB is now in the Virtual Department queue.',
    },
    200,
    cors,
  )
}
async function virtualOrderStatus(request, url, env, cors) {
  requireDb(env)
  await ensureVirtualTables(env.DB)
  await releaseExpiredVirtualReservations(env.DB)
  const order = String(url.searchParams.get('order') || ''),
    token = String(url.searchParams.get('token') || '')
  const r = await env.DB.prepare(
    `SELECT order_number,status,total_cents,reservation_expires_at,paid_at FROM virtual_orders WHERE order_number=? AND public_token=?`,
  )
    .bind(order, token)
    .first()
  if (!r) throw httpError(404, 'Virtual order not found.')
  return json(
    {
      success: true,
      orderNumber: r.order_number,
      status: r.status,
      totalCents: Number(r.total_cents),
      paid: Boolean(r.paid_at),
      reservationExpiresAt: r.reservation_expires_at,
    },
    200,
    cors,
  )
}
function adminVirtualRow(r) {
  let items = []
  try {
    items = JSON.parse(r.items_json || '[]')
  } catch {}
  return {
    id: Number(r.id),
    orderNumber: r.order_number,
    status: r.status,
    avatarName: r.avatar_name,
    email: r.customer_email,
    telegram: r.telegram_username || '',
    items,
    totalCents: Number(r.total_cents),
    paymentSignature: r.payment_signature || '',
    managerNote: r.manager_note || '',
    deliveryUrl: r.delivery_url || '',
    createdAt: r.created_at,
    paidAt: r.paid_at || '',
    reservationExpiresAt: r.reservation_expires_at,
  }
}
async function listAdminVirtualOrders(request, env, cors) {
  await requireManager(request, env)
  await ensureVirtualTables(env.DB)
  await releaseExpiredVirtualReservations(env.DB)
  const r = await env.DB.prepare(
    `SELECT * FROM virtual_orders ORDER BY CASE status WHEN 'paid' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'ready' THEN 2 WHEN 'pending_payment' THEN 3 WHEN 'delivered' THEN 4 ELSE 5 END,created_at DESC LIMIT 250`,
  ).all()
  return json({ success: true, orders: (r.results || []).map(adminVirtualRow) }, 200, cors)
}
async function updateAdminVirtualOrder(request, env, cors) {
  await requireManager(request, env)
  await ensureVirtualTables(env.DB)
  const b = await readJson(request),
    id = positiveId(b.orderId, 'Valid virtual order required.'),
    allowed = ['paid', 'in_progress', 'ready', 'delivered', 'cancelled'],
    status = allowed.includes(String(b.status)) ? String(b.status) : 'paid',
    note = cleanText(b.managerNote, 600),
    deliveryUrl = cleanUrl(b.deliveryUrl, false)
  const row = await env.DB.prepare(`SELECT * FROM virtual_orders WHERE id=?`).bind(id).first()
  if (!row) throw httpError(404, 'Virtual order not found.')
  if (!row.paid_at && status !== 'cancelled') throw httpError(409, 'Unpaid virtual orders cannot enter fulfillment.')
  await env.DB.prepare(
    `UPDATE virtual_orders SET status=?,manager_note=?,delivery_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
  )
    .bind(status, note, deliveryUrl, id)
    .run()
  return json({ success: true, status }, 200, cors)
}

// ===== JOB ESCROW · x402 FUNDING + USDC PAYOUTS (Worker v0.8.0) =====
// Funding: the hirer pays the job total (builder pay + 2.5% Maxi Friends fee) through the x402 protocol into the
//          Maxi Friends job vault. The x402 facilitator verifies the partially-signed Solana transaction, pays the
//          network fee, and broadcasts it. The Worker then double-checks the deposit on-chain.
// Release: after the builder delivers, the hirer (or a manager) releases the builder pay. The Worker signs that
//          USDC transfer with MAXI_JOB_VAULT_SECRET_KEY (a Worker Secret). The 2.5% fee stays in the vault and can be
//          swept to MAXI_FEE_WALLET by a manager.
// Refund:  before any builder is engaged, the hirer can recall the full amount. Managers can force either outcome.
// Ops:     every state change is logged to maxi_job_escrow_events; reconcileEscrow() (Cron Trigger or
//          POST /admin/jobs/escrow/reconcile) finishes pending payouts, recovers interrupted settlements, expires
//          stale quotes and emails the manager when the vault runs low on SOL or a payout fails.
// Nothing here can move money until X402_FACILITATOR_URL, MAXI_JOB_VAULT_ADDRESS and (for payouts)
// MAXI_JOB_VAULT_SECRET_KEY are configured. Keys never appear in this file.

const X402_WORKER_VERSION = '0.14.0'
const X402_NETWORKS = {
  solana: {
    key: 'solana',
    caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
    usdcMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    heliusRpc: 'https://mainnet.helius-rpc.com/?api-key=',
    publicRpc: 'https://api.mainnet-beta.solana.com',
    explorerSuffix: '',
    label: 'Solana Mainnet',
  },
  'solana-devnet': {
    key: 'solana-devnet',
    caip2: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
    usdcMint: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
    heliusRpc: 'https://devnet.helius-rpc.com/?api-key=',
    publicRpc: 'https://api.devnet.solana.com',
    explorerSuffix: '?cluster=devnet',
    label: 'Solana Devnet',
  },
}
const SOL_PROGRAMS = {
  system: '11111111111111111111111111111111',
  token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  ata: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  computeBudget: 'ComputeBudget111111111111111111111111111111',
  memo: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
}
const USDC_DECIMALS = 6
const X402_QUOTE_TTL_MS = 15 * 60 * 1000
const X402_MAX_TIMEOUT_SECONDS = 300
const X402_ENGAGED_APPLICATION_STATUSES = ['accepted', 'submitted', 'completed']
// A Solana blockhash stays valid for ~60-90 s. A settlement whose answer we lost is only reopened for a new
// payment after this grace period, so a slow-landing transaction can never be paid twice.
const X402_SETTLE_GRACE_MS = 3 * 60 * 1000
const ED25519_PKCS8_PREFIX = Uint8Array.from([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20,
])
// Client transaction policy (x402 exact/SVM static layout; see schemes/exact/scheme_exact_svm.md).
// Mainnet measurements: TransferChecked ~105 CU, SPL Memo ~1,770 CU + ~355 CU per byte (35-byte memo ~13.8k CU).
// Phantom injects up to 3 Lighthouse assertions and Solflare 2, so the client limit leaves generous headroom.
const X402_CLIENT_COMPUTE_UNIT_LIMIT = 40000
const X402_DIRECT_COMPUTE_UNIT_LIMIT = 60000
const X402_MAX_CLIENT_COMPUTE_UNITS = 200000
const X402_MAX_CLIENT_PRICE_MICROLAMPORTS = 5000000n
const LIGHTHOUSE_PROGRAM = 'L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95'
// 35-byte on-chain tag carried by every funding payment (x402 extra.memo and direct transfers).
function intentMemo(intentId) {
  return `mf:${String(intentId).replace(/-/g, '').toLowerCase()}`
}
// Tags accepted when matching deposits (the 1.6.0 app used "maxi-job:<uuid>").
function intentMemoTags(intentId) {
  return [intentMemo(intentId), `maxi-job:${intentId}`]
}
const x402SchemaReady = new WeakSet()
let x402FacilitatorCache = { url: '', network: '', feePayer: '', versions: [], fetchedAt: 0 }
const x402AtaCache = new Map()

function x402Config(env) {
  const rawNetwork = String(env.X402_NETWORK || 'solana')
    .trim()
    .toLowerCase()
  const networkKey = ['mainnet', 'solana-mainnet', 'mainnet-beta', 'production'].includes(rawNetwork)
    ? 'solana'
    : ['devnet'].includes(rawNetwork)
      ? 'solana-devnet'
      : rawNetwork
  const network = X402_NETWORKS[networkKey]
  if (!network) throw httpError(500, `X402_NETWORK must be "solana" (mainnet) or "solana-devnet" (got "${rawNetwork}").`)
  const facilitatorUrl = String(env.X402_FACILITATOR_URL || 'https://facilitator.payai.network')
    .trim()
    .replace(/\/+$/, '')
  const vaultAddress = String(env.MAXI_JOB_VAULT_ADDRESS || '').trim()
  const vaultLooksValid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(vaultAddress)
  const rpcUrl =
    String(env.X402_SOLANA_RPC_URL || '').trim() ||
    (env.HELIUS_API_KEY ? `${network.heliusRpc}${env.HELIUS_API_KEY}` : network.publicRpc)
  const usdcMint = String(env.X402_USDC_MINT || '').trim() || network.usdcMint
  const maxTotalUsdc = Number(env.X402_MAX_TOTAL_USDC) > 0 ? Number(env.X402_MAX_TOTAL_USDC) : 1000
  const cdpKeyId = String(env.CDP_API_KEY_ID || '').trim()
  const cdpKeySecret = String(env.CDP_API_KEY_SECRET || '').trim()
  const facilitatorApiKey = String(env.X402_FACILITATOR_API_KEY || '').trim()
  const payaiKeyId = String(env.PAYAI_API_KEY_ID || '').trim()
  const payaiKeySecret = String(env.PAYAI_API_KEY_SECRET || '').trim()
  return {
    network,
    mode: network.key === 'solana' ? 'production' : 'devnet',
    facilitatorUrl,
    facilitatorApiKey,
    cdpKeyId,
    cdpKeySecret,
    payaiKeyId,
    payaiKeySecret,
    facilitatorAuth:
      cdpKeyId && cdpKeySecret ? 'cdp' : payaiKeyId && payaiKeySecret ? 'payai' : facilitatorApiKey ? 'bearer' : 'none',
    vaultAddress,
    feeWallet: String(env.MAXI_FEE_WALLET || '').trim(),
    rpcUrl,
    rpcIsPublic: rpcUrl === network.publicRpc,
    usdcMint,
    maxTotalRaw: BigInt(Math.floor(maxTotalUsdc * 1000000)),
    maxTotalUsdc,
    minVaultSol: Number(env.X402_MIN_VAULT_SOL) > 0 ? Number(env.X402_MIN_VAULT_SOL) : 0.05,
    directTransfer: String(env.X402_ALLOW_DIRECT_TRANSFER || '1').trim() !== '0',
    autoVerifyPaid: String(env.X402_AUTO_VERIFY_PAID || '').trim() === '1',
    notifyFunding: String(env.X402_NOTIFY_FUNDING || '').trim() === '1',
    priorityFeeMicroLamports: Math.max(
      0,
      Math.min(1000000, Number(env.X402_PRIORITY_FEE_MICROLAMPORTS || 5000) || 0),
    ),
    configured: Boolean(facilitatorUrl && vaultLooksValid),
    releaseConfigured: Boolean(String(env.MAXI_JOB_VAULT_SECRET_KEY || '').trim()),
    // 'x402' = gasless x402 first, direct transfer as compatibility fallback; 'direct' = skip the facilitator.
    fundingMode: String(env.X402_FUNDING_MODE || 'x402').trim().toLowerCase() === 'direct' ? 'direct' : 'x402',
    clientPriorityMicroLamports: Math.max(
      1,
      Math.min(5000000, Math.floor(Number(env.X402_CLIENT_PRIORITY_MICROLAMPORTS || 1)) || 1),
    ),
    payoutPriorityMaxMicroLamports: Math.max(
      1000,
      Math.min(5000000, Math.floor(Number(env.X402_PAYOUT_PRIORITY_MAX_MICROLAMPORTS || 1000000)) || 1000000),
    ),
    appChain: network.key === 'solana' ? 'solana:mainnet' : 'solana:devnet',
  }
}
function x402ExplorerUrl(cfg, signature) {
  return `https://explorer.solana.com/tx/${signature}${cfg.network.explorerSuffix}`
}
function x402ExplorerAddressUrl(cfg, address) {
  return `https://explorer.solana.com/address/${address}${cfg.network.explorerSuffix}`
}
async function x402Rpc(cfg, method, params) {
  const r = await fetch(cfg.rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 'maxi-x402', method, params }),
  })
  if (!r.ok) throw httpError(502, `Solana RPC returned HTTP ${r.status} for ${method}.`)
  const d = await r.json()
  if (d.error) throw httpError(502, `Solana RPC ${method} failed: ${d.error.message || 'unknown error'}`)
  return d.result
}
function parseDbTime(value) {
  const text = String(value || '').trim()
  if (!text) return 0
  const iso = /T/.test(text) ? text : text.replace(' ', 'T')
  return Date.parse(/Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`) || 0
}

// ----- byte helpers (no dependencies; the Worker is deployed as a single file) -----
function bytesToBase64(bytes) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}
function base64UrlEncode(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function base64UrlToBytes(value) {
  const normalized = String(value || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  return base64Decode(normalized + '='.repeat((4 - (normalized.length % 4)) % 4))
}
function utf8Bytes(text) {
  return new TextEncoder().encode(text)
}
function concatBytes(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}
function u32le(n) {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setUint32(0, Number(n), true)
  return b
}
function u64le(n) {
  const b = new Uint8Array(8)
  new DataView(b.buffer).setBigUint64(0, BigInt(n), true)
  return b
}
function compactU16(n) {
  const out = []
  let v = n
  for (;;) {
    const e = v & 0x7f
    v >>= 7
    if (v === 0) {
      out.push(e)
      break
    }
    out.push(e | 0x80)
  }
  return Uint8Array.from(out)
}
async function sha256Bytes(bytes) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
}
function bytesEqual(a, b) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
function isBase58Address(value) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(value || ''))
}

// ----- ed25519 curve check (needed to derive Associated Token Accounts) -----
const ED25519_P = (1n << 255n) - 19n
function edMod(a) {
  const r = a % ED25519_P
  return r < 0n ? r + ED25519_P : r
}
function edPow(base, exp) {
  let result = 1n
  let b = edMod(base)
  let e = exp
  while (e > 0n) {
    if (e & 1n) result = (result * b) % ED25519_P
    b = (b * b) % ED25519_P
    e >>= 1n
  }
  return result
}
const ED25519_D = edMod(-121665n * edPow(121666n, ED25519_P - 2n))
function ed25519IsOnCurve(bytes32) {
  if (bytes32.length !== 32) return false
  let y = 0n
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(bytes32[i])
  const sign = (y >> 255n) & 1n
  y &= (1n << 255n) - 1n
  if (y >= ED25519_P) return false
  const y2 = (y * y) % ED25519_P
  const u = edMod(y2 - 1n)
  const v = edMod(ED25519_D * y2 + 1n)
  const v3 = (((v * v) % ED25519_P) * v) % ED25519_P
  const v7 = (((v3 * v3) % ED25519_P) * v) % ED25519_P
  let x = (((u * v3) % ED25519_P) * edPow((u * v7) % ED25519_P, (ED25519_P - 5n) / 8n)) % ED25519_P
  const vx2 = (v * ((x * x) % ED25519_P)) % ED25519_P
  if (vx2 === u) {
    // x is a valid square root
  } else if (vx2 === edMod(-u)) {
    x = (x * edPow(2n, (ED25519_P - 1n) / 4n)) % ED25519_P
  } else return false
  if (x === 0n && sign === 1n) return false
  return true
}
async function findProgramAddress(seeds, programId) {
  const programBytes = base58Decode(programId)
  for (let bump = 255; bump >= 0; bump--) {
    const hash = await sha256Bytes(
      concatBytes(...seeds, Uint8Array.of(bump), programBytes, utf8Bytes('ProgramDerivedAddress')),
    )
    if (!ed25519IsOnCurve(hash)) return { address: base58Encode(hash), bump }
  }
  throw new Error('Unable to find a program address.')
}
async function associatedTokenAddress(owner, mint) {
  const key = `${owner}|${mint}`
  const cached = x402AtaCache.get(key)
  if (cached) return cached
  const pda = await findProgramAddress(
    [base58Decode(owner), base58Decode(SOL_PROGRAMS.token), base58Decode(mint)],
    SOL_PROGRAMS.ata,
  )
  if (x402AtaCache.size > 500) x402AtaCache.clear()
  x402AtaCache.set(key, pda.address)
  return pda.address
}

// ----- minimal legacy Solana transaction builder (only used for vault payouts) -----
function ixComputeUnitLimit(units) {
  return { programId: SOL_PROGRAMS.computeBudget, keys: [], data: concatBytes(Uint8Array.of(2), u32le(units)) }
}
function ixComputeUnitPrice(microLamports) {
  return {
    programId: SOL_PROGRAMS.computeBudget,
    keys: [],
    data: concatBytes(Uint8Array.of(3), u64le(microLamports)),
  }
}
function ixCreateAtaIdempotent(payer, ata, owner, mint) {
  return {
    programId: SOL_PROGRAMS.ata,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: ata, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: false },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: SOL_PROGRAMS.system, isSigner: false, isWritable: false },
      { pubkey: SOL_PROGRAMS.token, isSigner: false, isWritable: false },
    ],
    data: Uint8Array.of(1),
  }
}
function ixTransferChecked(source, mint, destination, authority, amountRaw, decimals) {
  return {
    programId: SOL_PROGRAMS.token,
    keys: [
      { pubkey: source, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: destination, isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
    ],
    data: concatBytes(Uint8Array.of(12), u64le(amountRaw), Uint8Array.of(decimals)),
  }
}
function ixMemo(text) {
  return { programId: SOL_PROGRAMS.memo, keys: [], data: utf8Bytes(text) }
}
function compileLegacyMessage({ feePayer, recentBlockhash, instructions }) {
  const metas = new Map()
  const upsert = (pubkey, isSigner, isWritable) => {
    const m = metas.get(pubkey) || { isSigner: false, isWritable: false }
    m.isSigner = m.isSigner || isSigner
    m.isWritable = m.isWritable || isWritable
    metas.set(pubkey, m)
  }
  upsert(feePayer, true, true)
  for (const ix of instructions) {
    for (const k of ix.keys) upsert(k.pubkey, k.isSigner, k.isWritable)
    upsert(ix.programId, false, false)
  }
  const rank = (m) => (m.isSigner ? 0 : 2) + (m.isWritable ? 0 : 1)
  const rest = [...metas.entries()].filter(([k]) => k !== feePayer).sort((a, b) => rank(a[1]) - rank(b[1]))
  const ordered = [[feePayer, metas.get(feePayer)], ...rest]
  const keys = ordered.map(([k]) => k)
  const numSigners = ordered.filter(([, m]) => m.isSigner).length
  const numReadonlySigned = ordered.filter(([, m]) => m.isSigner && !m.isWritable).length
  const numReadonlyUnsigned = ordered.filter(([, m]) => !m.isSigner && !m.isWritable).length
  const indexOf = (k) => keys.indexOf(k)
  const parts = [
    Uint8Array.of(numSigners, numReadonlySigned, numReadonlyUnsigned),
    compactU16(keys.length),
    ...keys.map((k) => base58Decode(k)),
    base58Decode(recentBlockhash),
    compactU16(instructions.length),
  ]
  for (const ix of instructions) {
    parts.push(
      Uint8Array.of(indexOf(ix.programId)),
      compactU16(ix.keys.length),
      Uint8Array.from(ix.keys.map((k) => indexOf(k.pubkey))),
      compactU16(ix.data.length),
      ix.data,
    )
  }
  return { message: concatBytes(...parts), numSigners, keys }
}
function decodeVaultSecret(raw) {
  const text = String(raw || '').trim()
  let bytes
  try {
    bytes = text.startsWith('[') ? Uint8Array.from(JSON.parse(text)) : base58Decode(text)
  } catch {
    throw httpError(500, 'MAXI_JOB_VAULT_SECRET_KEY could not be decoded (expected base58 or a JSON byte array).')
  }
  if (bytes.length === 64) return { seed: bytes.slice(0, 32), publicKey: bytes.slice(32) }
  if (bytes.length === 32) return { seed: bytes, publicKey: null }
  throw httpError(500, 'MAXI_JOB_VAULT_SECRET_KEY must be a 64-byte keypair or a 32-byte seed.')
}
async function loadVaultSigner(env, cfg) {
  if (!cfg.releaseConfigured)
    throw httpError(503, 'Vault payouts are not enabled yet (MAXI_JOB_VAULT_SECRET_KEY is missing).')
  const { seed, publicKey } = decodeVaultSecret(env.MAXI_JOB_VAULT_SECRET_KEY)
  const key = await crypto.subtle.importKey('pkcs8', concatBytes(ED25519_PKCS8_PREFIX, seed), { name: 'Ed25519' }, true, [
    'sign',
  ])
  let derivedPublic = publicKey
  try {
    const jwk = await crypto.subtle.exportKey('jwk', key)
    if (jwk?.x) derivedPublic = base64UrlToBytes(jwk.x)
  } catch {
    // Some runtimes cannot export; fall back to the public half supplied with the secret.
  }
  if (!derivedPublic) throw httpError(500, 'Could not derive the vault public key from MAXI_JOB_VAULT_SECRET_KEY.')
  if (publicKey && !bytesEqual(publicKey, derivedPublic))
    throw httpError(500, 'MAXI_JOB_VAULT_SECRET_KEY is corrupt: its public half does not match its seed.')
  const address = base58Encode(derivedPublic)
  if (address !== cfg.vaultAddress)
    throw httpError(500, `MAXI_JOB_VAULT_SECRET_KEY belongs to ${address}, which is not MAXI_JOB_VAULT_ADDRESS.`)
  return {
    address,
    sign: async (message) => new Uint8Array(await crypto.subtle.sign('Ed25519', key, message)),
  }
}
// Recent priority fee (75th percentile of non-zero samples) for the given writable accounts, clamped.
async function estimatePriorityFee(cfg, accounts, floor, ceiling) {
  let estimate = 0
  try {
    const samples = await x402Rpc(cfg, 'getRecentPrioritizationFees', [accounts.filter(Boolean).slice(0, 128)])
    const fees = (samples || [])
      .map((sample) => Number(sample?.prioritizationFee || 0))
      .filter((fee) => fee > 0)
      .sort((a, b) => a - b)
    if (fees.length) estimate = fees[Math.floor((fees.length - 1) * 0.75)]
  } catch {
    estimate = 0
  }
  return Math.max(floor, Math.min(ceiling, Math.max(estimate, cfg.priorityFeeMicroLamports || 0)))
}
function buildVaultPayoutInstructions(cfg, signerAddress, vaultAta, toWallet, toAta, amountRaw, memo, units, price) {
  return [
    ixComputeUnitLimit(units),
    ixComputeUnitPrice(price),
    ixCreateAtaIdempotent(signerAddress, toAta, toWallet, cfg.usdcMint),
    ixTransferChecked(vaultAta, cfg.usdcMint, toAta, signerAddress, amountRaw, USDC_DECIMALS),
    ixMemo(memo),
  ]
}
async function prepareVaultPayout(env, cfg, { toWallet, amountRaw, memo }) {
  if (!isBase58Address(toWallet)) throw httpError(400, 'Payout wallet address is invalid.')
  const signer = await loadVaultSigner(env, cfg)
  const vaultAta = await associatedTokenAddress(signer.address, cfg.usdcMint)
  const toAta = await associatedTokenAddress(toWallet, cfg.usdcMint)
  const latest = await x402Rpc(cfg, 'getLatestBlockhash', [{ commitment: 'confirmed' }])
  const blockhash = String(latest?.value?.blockhash || '')
  if (!blockhash) throw httpError(502, 'Could not load a recent Solana blockhash.')
  const price = await estimatePriorityFee(cfg, [vaultAta, toAta, signer.address], 5000, cfg.payoutPriorityMaxMicroLamports)
  // Simulate once with a generous limit to learn the real cost (creating the builder's USDC account costs more),
  // then pay priority only on what is needed. A failing simulation (no SOL, no USDC) never reaches the chain.
  const probe = compileLegacyMessage({
    feePayer: signer.address,
    recentBlockhash: blockhash,
    instructions: buildVaultPayoutInstructions(cfg, signer.address, vaultAta, toWallet, toAta, amountRaw, memo, 200000, price),
  })
  const probeWire = concatBytes(compactU16(1), new Uint8Array(64), probe.message)
  const simulation = await x402Rpc(cfg, 'simulateTransaction', [
    bytesToBase64(probeWire),
    { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' },
  ])
  if (simulation?.value?.err) {
    const logs = (simulation.value.logs || []).slice(-4).join(' | ')
    const text = JSON.stringify(simulation.value.err)
    const hint = /InsufficientFundsForFee|AccountNotFound|insufficient lamports/i.test(`${text} ${logs}`)
      ? 'The vault needs SOL for network fees.'
      : /insufficient funds/i.test(logs)
        ? 'The vault does not hold enough USDC.'
        : 'The payout transaction would fail.'
    throw httpError(502, `${hint} (simulation: ${text}${logs ? ` · ${logs.slice(0, 240)}` : ''})`)
  }
  const consumed = Number(simulation?.value?.unitsConsumed || 0)
  const units = Math.max(30000, Math.min(200000, Math.ceil(consumed * 1.3) + 3000))
  const { message } = compileLegacyMessage({
    feePayer: signer.address,
    recentBlockhash: blockhash,
    instructions: buildVaultPayoutInstructions(cfg, signer.address, vaultAta, toWallet, toAta, amountRaw, memo, units, price),
  })
  const signature = await signer.sign(message)
  const wire = bytesToBase64(concatBytes(compactU16(1), signature, message))
  return {
    signature: base58Encode(signature),
    wire,
    lastValidBlockHeight: Number(latest?.value?.lastValidBlockHeight || 0),
    vaultTokenAccount: vaultAta,
    destinationTokenAccount: toAta,
    computeUnits: units,
    priorityMicroLamports: price,
  }
}
// Re-sends the same signed payout every few seconds until it confirms, fails, or its blockhash expires.
async function confirmWithRebroadcast(cfg, sent, maxMs = 40000) {
  const started = Date.now()
  let lastSend = Date.now()
  while (Date.now() - started < maxMs) {
    await new Promise((resolve) => setTimeout(resolve, 2000))
    const st = await x402SignatureStatus(cfg, sent.signature).catch(() => ({ found: false }))
    if (st.failed || st.confirmed) return st
    if (sent.lastValidBlockHeight) {
      const height = Number(await x402Rpc(cfg, 'getBlockHeight', [{ commitment: 'confirmed' }]).catch(() => 0))
      if (height && height > sent.lastValidBlockHeight) return { found: false, expired: true }
    }
    if (Date.now() - lastSend >= 4000 && sent.wire) {
      lastSend = Date.now()
      await x402Rpc(cfg, 'sendTransaction', [sent.wire, { encoding: 'base64', skipPreflight: true, maxRetries: 0 }]).catch(() => null)
    }
  }
  return { found: false, pending: true }
}
async function x402SignatureStatus(cfg, signature) {
  const r = await x402Rpc(cfg, 'getSignatureStatuses', [[signature], { searchTransactionHistory: true }])
  const st = r?.value?.[0]
  if (!st) return { found: false }
  if (st.confirmationStatus !== "finalized") return {found:true,confirmed:false}
  if (st.err) return { found: true, failed: true, error: JSON.stringify(st.err) }
  return { found: true, confirmed: ['confirmed', 'finalized'].includes(String(st.confirmationStatus || '')) }
}
async function waitForConfirmation(cfg, signature, attempts = 8, delayMs = 1500) {
  for (let i = 0; i < attempts; i++) {
    const st = await x402SignatureStatus(cfg, signature)
    if (st.failed) return st
    if (st.confirmed) return st
    await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
  return { found: false, pending: true }
}

// ----- Coinbase CDP facilitator auth (optional; PayAI needs no key) -----
function pemToDer(pem) {
  const body = String(pem)
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '')
  return base64Decode(body)
}
function derLength(n) {
  if (n < 128) return Uint8Array.of(n)
  if (n < 256) return Uint8Array.of(0x81, n)
  return Uint8Array.of(0x82, n >> 8, n & 255)
}
function derWrap(tag, content) {
  return concatBytes(Uint8Array.of(tag), derLength(content.length), content)
}
function sec1ToPkcs8(sec1) {
  const algorithm = derWrap(
    0x30,
    concatBytes(
      Uint8Array.from([0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01]),
      Uint8Array.from([0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07]),
    ),
  )
  return derWrap(0x30, concatBytes(Uint8Array.of(0x02, 0x01, 0x00), algorithm, derWrap(0x04, sec1)))
}
async function cdpSigningKey(secret) {
  const text = String(secret || '').trim()
  if (text.includes('-----BEGIN')) {
    const der = pemToDer(text)
    const pkcs8 = /BEGIN EC PRIVATE KEY/.test(text) ? sec1ToPkcs8(der) : der
    const key = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
    return {
      alg: 'ES256',
      sign: async (data) => new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, data)),
    }
  }
  let bytes
  try {
    bytes = base64Decode(text)
  } catch {
    throw httpError(500, 'CDP_API_KEY_SECRET is not valid base64.')
  }
  if (bytes.length !== 64 && bytes.length !== 32)
    throw httpError(500, 'CDP_API_KEY_SECRET must be a base64 Ed25519 key (64 bytes) or an EC private key PEM.')
  const key = await crypto.subtle.importKey('pkcs8', concatBytes(ED25519_PKCS8_PREFIX, bytes.slice(0, 32)), { name: 'Ed25519' }, false, [
    'sign',
  ])
  return { alg: 'EdDSA', sign: async (data) => new Uint8Array(await crypto.subtle.sign('Ed25519', key, data)) }
}
async function cdpBearerToken(cfg, method, url) {
  const signer = await cdpSigningKey(cfg.cdpKeySecret)
  const target = new URL(url)
  const now = Math.floor(Date.now() / 1000)
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => String(b % 10)).join('')
  const header = { alg: signer.alg, kid: cfg.cdpKeyId, typ: 'JWT', nonce }
  const claims = {
    sub: cfg.cdpKeyId,
    iss: 'cdp',
    aud: ['cdp_service'],
    nbf: now,
    exp: now + 120,
    uris: [`${method} ${target.host}${target.pathname}`],
  }
  const signingInput = `${base64UrlEncode(utf8Bytes(JSON.stringify(header)))}.${base64UrlEncode(utf8Bytes(JSON.stringify(claims)))}`
  const signature = await signer.sign(utf8Bytes(signingInput))
  return `${signingInput}.${base64UrlEncode(signature)}`
}

// ----- PayAI merchant auth (optional: keyless works inside PayAI's free allowance) -----
// Protocol: https://docs.payai.network/x402/facilitators/authentication (EdDSA JWT, iss payai-merchant, 120 s).
let payaiTokenCache = { keyId: '', token: '', exp: 0 }
async function payaiBearerToken(cfg) {
  const now = Math.floor(Date.now() / 1000)
  if (payaiTokenCache.keyId === cfg.payaiKeyId && payaiTokenCache.token && payaiTokenCache.exp - now > 30)
    return payaiTokenCache.token
  const secret = cfg.payaiKeySecret.startsWith('payai_sk_') ? cfg.payaiKeySecret.slice(9) : cfg.payaiKeySecret
  let der
  try {
    der = base64Decode(secret.replace(/-/g, '+').replace(/_/g, '/'))
  } catch {
    throw httpError(500, 'PAYAI_API_KEY_SECRET is not valid base64.')
  }
  let key
  try {
    key = await crypto.subtle.importKey('pkcs8', der, { name: 'Ed25519' }, false, ['sign'])
  } catch {
    throw httpError(500, 'PAYAI_API_KEY_SECRET must be the Ed25519 PKCS#8 key from the PayAI merchant dashboard.')
  }
  const header = { alg: 'EdDSA', typ: 'JWT', kid: cfg.payaiKeyId }
  const claims = { sub: cfg.payaiKeyId, iss: 'payai-merchant', iat: now, exp: now + 120, jti: crypto.randomUUID() }
  const signingInput = `${base64UrlEncode(utf8Bytes(JSON.stringify(header)))}.${base64UrlEncode(utf8Bytes(JSON.stringify(claims)))}`
  const signature = new Uint8Array(await crypto.subtle.sign('Ed25519', key, utf8Bytes(signingInput)))
  const token = `${signingInput}.${base64UrlEncode(signature)}`
  payaiTokenCache = { keyId: cfg.payaiKeyId, token, exp: claims.exp }
  return token
}
function facilitatorUnavailable(message) {
  const e = httpError(503, message)
  e.extra = {
    reasonCode: 'facilitator_unavailable',
    userMessage: message,
    retryable: true,
    suggestDirect: true,
  }
  return e
}

// ----- facilitator client -----
async function facilitatorFetch(cfg, path, body, options = {}) {
  if (!cfg.facilitatorUrl) throw httpError(503, 'x402 facilitator is not configured (X402_FACILITATOR_URL).')
  const url = `${cfg.facilitatorUrl}${path}`
  const method = body ? 'POST' : 'GET'
  const headers = { Accept: 'application/json' }
  if (cfg.facilitatorAuth === 'cdp') headers.Authorization = `Bearer ${await cdpBearerToken(cfg, method, url)}`
  else if (cfg.facilitatorAuth === 'payai') headers.Authorization = `Bearer ${await payaiBearerToken(cfg)}`
  else if (cfg.facilitatorAuth === 'bearer') headers.Authorization = `Bearer ${cfg.facilitatorApiKey}`
  const init = { method, headers }
  // A facilitator may hold /settle open for up to ~100 s; the Worker answers the phone sooner and reconciles later.
  if (options.timeoutMs) init.signal = AbortSignal.timeout(options.timeoutMs)
  if (body) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  let r
  try {
    r = await fetch(url, init)
  } catch (error) {
    throw facilitatorUnavailable(`Could not reach the x402 payment network (${error?.message || error}). You can pay the vault directly instead.`)
  }
  if (r.status === 429 || r.status === 503 || r.status === 502 || r.status === 504)
    throw facilitatorUnavailable(`The x402 payment network is busy right now (HTTP ${r.status}). Try again in a moment or pay the vault directly.`)
  const text = await r.text()
  let data = null
  try {
    data = JSON.parse(text)
  } catch {
    data = null
  }
  if (!data) throw httpError(502, `x402 facilitator ${path} returned HTTP ${r.status} without JSON.`)
  if (r.status === 401 || r.status === 403) {
    const keys =
      cfg.facilitatorAuth === 'cdp'
        ? 'CDP_API_KEY_ID / CDP_API_KEY_SECRET'
        : cfg.facilitatorAuth === 'payai'
          ? 'PAYAI_API_KEY_ID / PAYAI_API_KEY_SECRET'
          : cfg.facilitatorAuth === 'bearer'
            ? 'X402_FACILITATOR_API_KEY'
            : 'PAYAI_API_KEY_ID / PAYAI_API_KEY_SECRET (the keyless free allowance may be used up)'
    throw facilitatorUnavailable(`The x402 facilitator refused our credentials (HTTP ${r.status}). Manager: check ${keys}.`)
  }
  return { status: r.status, data }
}
async function facilitatorSupport(cfg) {
  const now = Date.now()
  if (
    x402FacilitatorCache.url === cfg.facilitatorUrl &&
    x402FacilitatorCache.network === cfg.network.key &&
    now - x402FacilitatorCache.fetchedAt < 10 * 60 * 1000
  )
    return x402FacilitatorCache
  const { data } = await facilitatorFetch(cfg, '/supported')
  const kinds = Array.isArray(data?.kinds) ? data.kinds : []
  const exact = kinds.filter(
    (k) => k?.scheme === 'exact' && [cfg.network.caip2, cfg.network.key].includes(String(k?.network || '')),
  )
  const withFeePayer =
    exact.find((k) => k?.network === cfg.network.caip2 && k?.extra?.feePayer) ||
    exact.find((k) => k?.extra?.feePayer)
  if (!withFeePayer)
    throw httpError(
      503,
      `The x402 facilitator at ${cfg.facilitatorUrl} does not list the exact scheme with a fee payer for ${cfg.network.label}. Check X402_FACILITATOR_URL / X402_NETWORK.`,
    )
  const versions = [...new Set(exact.map((k) => Number(k?.x402Version || 1)))].sort()
  x402FacilitatorCache = {
    url: cfg.facilitatorUrl,
    network: cfg.network.key,
    feePayer: String(withFeePayer.extra.feePayer),
    versions,
    fetchedAt: now,
  }
  return x402FacilitatorCache
}
function x402Requirement(cfg, intent, feePayer, version) {
  const base = {
    scheme: 'exact',
    network: version === 1 ? cfg.network.key : cfg.network.caip2,
    asset: cfg.usdcMint,
    payTo: cfg.vaultAddress,
    maxTimeoutSeconds: X402_MAX_TIMEOUT_SECONDS,
    extra: { feePayer, memo: intentMemo(intent.id) },
  }
  if (version === 1)
    return {
      ...base,
      maxAmountRequired: String(intent.total_raw),
      resource: intent.resource_url,
      description: intent.description,
      mimeType: 'application/json',
    }
  return { ...base, amount: String(intent.total_raw) }
}
function x402Resource(intent) {
  return { url: intent.resource_url, description: intent.description, mimeType: 'application/json' }
}
function x402PaymentRequired(cfg, intent, feePayer, version, error) {
  const requirement = x402Requirement(cfg, intent, feePayer, version)
  if (version === 1)
    return { x402Version: 1, error: error || 'Payment required to fund this Maxi Friends job.', accepts: [requirement] }
  return {
    x402Version: 2,
    ...(error ? { error } : {}),
    resource: x402Resource(intent),
    accepts: [requirement],
    extensions: {},
  }
}
// Turns a facilitator invalidReason into words a hirer can act on, and tells the app whether a direct
// transfer (normal Phantom send) would get around the problem.
function describeFacilitatorRejection(reason, detail) {
  const text = `${reason || ''} ${detail || ''}`
  if (/fee_payer_not_managed|invalid_fee_payer|fee_payer_mismatch|network_mismatch|unsupported_scheme/i.test(text))
    return {
      reasonCode: 'stale_quote',
      userMessage: 'The payment network changed its settings since this quote. Tap FUND JOB again for a fresh quote.',
      retryable: true,
      suggestDirect: false,
    }
  if (/amount_mismatch|recipient_mismatch|mint_mismatch|quote_mismatch/i.test(text))
    return {
      reasonCode: 'quote_mismatch',
      userMessage: 'That payment does not match this job’s funding quote. Tap FUND JOB again.',
      retryable: true,
      suggestDirect: false,
    }
  if (/memo|unknown_\w+_instruction|instructions_length|optional_instruction|no_transfer_instruction|excessive_signers/i.test(text))
    return {
      reasonCode: 'layout_changed',
      userMessage:
        'Your wallet changed the payment before signing it, so the payment network refused it. You can pay the Maxi Friends vault directly instead.',
      retryable: true,
      suggestDirect: true,
    }
  if (/transaction_failed|not_landed/i.test(text) && !/simulation/i.test(text))
    return {
      reasonCode: 'not_landed',
      userMessage: 'The payment did not land on Solana in time, so nothing was taken. Tap FUND JOB and approve again.',
      retryable: true,
      suggestDirect: false,
    }
  if (/insufficient|InvalidAccountData|could not find account|AccountNotFound|TokenAccountNotFound|not enough/i.test(text))
    return {
      reasonCode: 'insufficient_usdc',
      userMessage:
        'Your wallet does not have enough USDC on Solana for this job (or has no USDC account yet). Add USDC to your wallet and try again.',
      retryable: false,
      suggestDirect: false,
    }
  if (/blockhash/i.test(text))
    return {
      reasonCode: 'expired',
      userMessage: 'The payment took too long and expired before it could be settled. Tap FUND JOB and approve again.',
      retryable: true,
      suggestDirect: false,
    }
  if (/signature/i.test(text))
    return {
      reasonCode: 'bad_signature',
      userMessage: 'The signed payment was not valid. Tap FUND JOB and approve again.',
      retryable: true,
      suggestDirect: false,
    }
  if (/compute|instruction|layout|lighthouse|fee_payer|feepayer|program_not_allowed|smart_wallet/i.test(text))
    return {
      reasonCode: 'layout_changed',
      userMessage:
        'Your wallet changed the payment before signing it, so the payment network refused it. You can pay the Maxi Friends vault directly instead.',
      retryable: true,
      suggestDirect: true,
    }
  return {
    reasonCode: 'facilitator_rejected',
    userMessage: `The payment could not be verified (${String(reason || 'unknown reason').slice(0, 80)}). Tap FUND JOB and try again.`,
    retryable: true,
    suggestDirect: false,
  }
}
// ----- local pre-check of a wallet-signed x402 payment (independent of the facilitator's own checks) -----
function readShortVec(bytes, offset) {
  let value = 0
  let size = 0
  for (;;) {
    if (offset >= bytes.length) throw new Error('truncated length prefix')
    const byte = bytes[offset++]
    value |= (byte & 0x7f) << (size * 7)
    size++
    if ((byte & 0x80) === 0) break
    if (size >= 3) throw new Error('invalid length prefix')
  }
  return [value, offset]
}
function decodeSolanaWireTransaction(base64) {
  const bytes = base64Decode(String(base64 || ''))
  let offset = 0
  let count
  ;[count, offset] = readShortVec(bytes, offset)
  if (count < 1 || count > 12) throw new Error('unexpected signature count')
  const signatures = []
  for (let i = 0; i < count; i++) {
    if (offset + 64 > bytes.length) throw new Error('truncated signatures')
    signatures.push(bytes.slice(offset, offset + 64))
    offset += 64
  }
  const messageStart = offset
  let version = 'legacy'
  if (bytes[offset] & 0x80) {
    version = bytes[offset] & 0x7f
    offset++
    if (version !== 0) throw new Error(`unsupported transaction version ${version}`)
  }
  const header = {
    numRequiredSignatures: bytes[offset],
    numReadonlySigned: bytes[offset + 1],
    numReadonlyUnsigned: bytes[offset + 2],
  }
  offset += 3
  ;[count, offset] = readShortVec(bytes, offset)
  const accountKeys = []
  for (let i = 0; i < count; i++) {
    if (offset + 32 > bytes.length) throw new Error('truncated account keys')
    accountKeys.push(base58Encode(bytes.slice(offset, offset + 32)))
    offset += 32
  }
  if (offset + 32 > bytes.length) throw new Error('truncated blockhash')
  const recentBlockhash = base58Encode(bytes.slice(offset, offset + 32))
  offset += 32
  ;[count, offset] = readShortVec(bytes, offset)
  const instructions = []
  for (let i = 0; i < count; i++) {
    const programIndex = bytes[offset++]
    let n
    ;[n, offset] = readShortVec(bytes, offset)
    const accountIndexes = Array.from(bytes.slice(offset, offset + n))
    offset += n
    ;[n, offset] = readShortVec(bytes, offset)
    const data = bytes.slice(offset, offset + n)
    offset += n
    if (offset > bytes.length) throw new Error('truncated instruction')
    instructions.push({
      programId: accountKeys[programIndex] || '',
      accounts: accountIndexes.map((index) => accountKeys[index] || ''),
      data,
    })
  }
  let lookups = 0
  if (version === 0) {
    ;[lookups, offset] = readShortVec(bytes, offset)
    for (let i = 0; i < lookups; i++) {
      offset += 32
      let n
      ;[n, offset] = readShortVec(bytes, offset)
      offset += n
      ;[n, offset] = readShortVec(bytes, offset)
      offset += n
    }
  }
  if (offset !== bytes.length) throw new Error('unexpected trailing bytes')
  return { signatures, messageBytes: bytes.slice(messageStart), version, header, accountKeys, recentBlockhash, instructions, lookups }
}
function readU64le(bytes, offset) {
  let value = 0n
  for (let i = 7; i >= 0; i--) value = (value << 8n) | BigInt(bytes[offset + i])
  return value
}
async function verifyEd25519Signature(publicKeyBase58, signature, message) {
  try {
    const key = await crypto.subtle.importKey('raw', base58Decode(publicKeyBase58), { name: 'Ed25519' }, false, ['verify'])
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, signature, message)
  } catch {
    return false
  }
}
// Returns { ok, payer, reasonCode, message, facilitatorReason } without calling the facilitator.
async function inspectX402Transaction(cfg, intent, feePayer, transactionBase64) {
  const fail = (reasonCode, message, facilitatorReason) => ({ ok: false, reasonCode, message, facilitatorReason })
  let tx
  try {
    tx = decodeSolanaWireTransaction(transactionBase64)
  } catch (error) {
    return fail('malformed', 'The signed payment could not be read. Tap FUND JOB and approve again.', `decode: ${error?.message || error}`)
  }
  if (tx.lookups) return fail('layout_changed', 'The wallet added an address lookup table to the payment.', 'address_lookup_table')
  if (tx.header.numRequiredSignatures !== 2 || tx.signatures.length !== 2)
    return fail('layout_changed', 'The payment asks for unexpected signers.', 'invalid_exact_svm_payload_excessive_signers')
  if (tx.accountKeys[0] !== feePayer)
    return fail('stale_quote', 'The payment was built for a different fee sponsor. Tap FUND JOB again.', 'invalid_exact_svm_fee_payer_mismatch')
  const payer = tx.accountKeys[1]
  if (!(await verifyEd25519Signature(payer, tx.signatures[1], tx.messageBytes)))
    return fail('bad_signature', 'The signed payment was not valid. Tap FUND JOB and approve again.', 'invalid_exact_svm_payload_signature_invalid')
  const ix = tx.instructions
  if (ix.length < 3 || ix.length > 8)
    return fail('layout_changed', 'The wallet changed the payment layout.', 'invalid_exact_svm_payload_transaction_instructions_length')
  // Wallet safety guards (Lighthouse) are assertion-only; Phantom's guards also read the fee payer's balance.
  const isGuard = (instruction) => instruction.programId === LIGHTHOUSE_PROGRAM
  for (const instruction of ix)
    if (!isGuard(instruction) && (instruction.programId === feePayer || instruction.accounts.includes(feePayer)))
      return fail('layout_changed', 'The payment touches the fee sponsor account.', 'invalid_exact_svm_payload_transaction_fee_payer_transferring_funds')
  const guards = ix.filter(isGuard).length
  if (guards > 4)
    return fail('layout_changed', 'The wallet added too many safety checks to the payment.', 'invalid_exact_svm_payload_too_many_lighthouse_instructions')
  const [limitIx, priceIx] = ix
  const transferIndex = ix.findIndex((instruction, index) => index >= 2 && !isGuard(instruction))
  const transferIx = transferIndex >= 0 ? ix[transferIndex] : { programId: '', data: new Uint8Array(0), accounts: [] }
  if (limitIx.programId !== SOL_PROGRAMS.computeBudget || limitIx.data.length !== 5 || limitIx.data[0] !== 2)
    return fail('layout_changed', 'The payment has no compute-unit limit.', 'invalid_exact_svm_payload_transaction_instructions_compute_limit_instruction')
  const units = limitIx.data[1] | (limitIx.data[2] << 8) | (limitIx.data[3] << 16) | (limitIx.data[4] * 16777216)
  if (units > X402_MAX_CLIENT_COMPUTE_UNITS)
    return fail('layout_changed', 'The payment requests too much compute.', 'invalid_exact_svm_payload_transaction_instructions_compute_limit_instruction_too_high')
  if (priceIx.programId !== SOL_PROGRAMS.computeBudget || priceIx.data.length !== 9 || priceIx.data[0] !== 3)
    return fail('layout_changed', 'The payment has no compute-unit price.', 'invalid_exact_svm_payload_transaction_instructions_compute_price_instruction')
  if (readU64le(priceIx.data, 1) > X402_MAX_CLIENT_PRICE_MICROLAMPORTS)
    return fail('layout_changed', 'The payment priority fee is too high.', 'invalid_exact_svm_payload_transaction_instructions_compute_price_instruction_too_high')
  if (transferIx.programId !== SOL_PROGRAMS.token || transferIx.data.length !== 10 || transferIx.data[0] !== 12 || transferIx.accounts.length < 4)
    return fail('layout_changed', 'The payment is not a USDC TransferChecked.', 'invalid_exact_svm_payload_no_transfer_instruction')
  const [, mint, destination, authority] = transferIx.accounts
  const vaultAta = intent.pay_to_token_account || (await associatedTokenAddress(cfg.vaultAddress, cfg.usdcMint))
  if (mint !== cfg.usdcMint) return fail('quote_mismatch', 'The payment is not in USDC.', 'invalid_exact_svm_payload_mint_mismatch')
  if (destination !== vaultAta)
    return fail('quote_mismatch', 'The payment does not go to the Maxi Friends vault.', 'invalid_exact_svm_payload_recipient_mismatch')
  if (authority !== payer) return fail('layout_changed', 'The payment is authorised by a different account.', 'authority_mismatch')
  if (readU64le(transferIx.data, 1) !== BigInt(intent.total_raw) || transferIx.data[9] !== USDC_DECIMALS)
    return fail('quote_mismatch', 'The payment amount does not match this funding quote.', 'invalid_exact_svm_payload_amount_mismatch')
  const optional = ix.slice(transferIndex + 1)
  for (const instruction of optional)
    if (instruction.programId !== SOL_PROGRAMS.memo && !isGuard(instruction))
      return fail('layout_changed', 'The wallet added an unexpected instruction to the payment.', 'invalid_exact_svm_payload_unknown_optional_instruction')
  const memos = optional.filter((instruction) => instruction.programId === SOL_PROGRAMS.memo)
  if (memos.length !== 1) return fail('layout_changed', 'The payment memo is missing or duplicated.', 'invalid_exact_svm_payload_memo_count')
  const memoValue = new TextDecoder().decode(memos[0].data)
  if (memoValue !== intentMemo(intent.id))
    return fail('quote_mismatch', 'This payment belongs to a different funding quote.', 'invalid_exact_svm_payload_memo_mismatch')
  return {
    ok: true,
    payer,
    units,
    version: tx.version,
    lighthouse: guards,
    guardsBeforeTransfer: transferIndex - 2,
    recentBlockhash: tx.recentBlockhash,
  }
}
// PayAI mainnet (measured 2026-09-27) accepts guards after the transfer but refuses any guard placed before it
// (invalid_exact_svm_smart_wallet_program_not_allowed). Current Phantom builds that shape, so such wallets are
// steered to the direct transfer, and the choice is remembered per wallet for 14 days.
const WALLET_PREFER_DIRECT_MS = 14 * 24 * 60 * 60 * 1000
function walletGuardRejection(inspection, described) {
  if (!inspection?.guardsBeforeTransfer || described.reasonCode !== 'layout_changed') return described
  return {
    reasonCode: 'wallet_guard_layout',
    userMessage:
      'Your wallet adds its own safety checks to payments, and the gasless x402 route cannot accept them yet. Approve once more to send the USDC directly (Solana network fee under $0.01).',
    retryable: true,
    suggestDirect: true,
  }
}
async function rememberWalletPrefersDirect(env, wallet, reason) {
  if (!isBase58Address(wallet)) return
  try {
    await env.DB.prepare(
      `INSERT INTO x402_wallet_prefs(wallet,prefer_direct_until,reason,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP)
       ON CONFLICT(wallet) DO UPDATE SET prefer_direct_until=excluded.prefer_direct_until,reason=excluded.reason,updated_at=CURRENT_TIMESTAMP`,
    )
      .bind(wallet, new Date(Date.now() + WALLET_PREFER_DIRECT_MS).toISOString(), String(reason || '').slice(0, 200))
      .run()
  } catch (error) {
    console.warn('wallet preference not saved', error?.message || error)
  }
}
async function walletPrefersDirect(env, wallet) {
  if (!isBase58Address(wallet)) return null
  try {
    const row = await env.DB.prepare('SELECT prefer_direct_until,reason FROM x402_wallet_prefs WHERE wallet=?').bind(wallet).first()
    if (row && Date.parse(row.prefer_direct_until) > Date.now()) return String(row.reason || 'wallet_guard_layout')
  } catch {
    // table missing on an old database: no preference
  }
  return null
}
function decodeBase64Json(value) {
  try {
    return JSON.parse(new TextDecoder().decode(base64Decode(String(value || '').trim())))
  } catch {
    throw httpError(400, 'The payment header is not valid base64 JSON.')
  }
}
function jsonWithHeaders(data, status, cors, extraHeaders) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': 'no-store',
      ...cors,
      ...extraHeaders,
    },
  })
}
function intentPublicRow(cfg, x) {
  if (!x) return null
  return {
    intentId: x.id,
    jobId: Number(x.job_id),
    status: x.status,
    builderPayUsdc: jobUsdcDisplay(BigInt(x.builder_pay_raw || 0)),
    platformFeeUsdc: jobUsdcDisplay(BigInt(x.platform_fee_raw || 0)),
    totalUsdc: jobUsdcDisplay(BigInt(x.total_raw || 0)),
    totalRaw: String(x.total_raw || '0'),
    network: x.network_id || cfg.network.caip2,
    asset: x.asset || cfg.usdcMint,
    payTo: x.pay_to || cfg.vaultAddress,
    payer: x.payer_wallet || '',
    fundingMethod: x.funding_method || '',
    fundingSignature: x.funding_signature || '',
    fundingExplorerUrl: x.funding_signature ? x402ExplorerUrl(cfg, x.funding_signature) : '',
    settledAt: x.settled_at || null,
    onchainVerifiedAt: x.onchain_verified_at || null,
    expiresAt: x.expires_at || null,
    lastError: x.last_error || '',
    createdAt: x.created_at,
  }
}
function payoutPublicRow(cfg, x) {
  return {
    id: Number(x.id),
    jobId: Number(x.job_id),
    kind: x.kind,
    toWallet: x.to_wallet,
    amountUsdc: jobUsdcDisplay(BigInt(x.amount_raw || 0)),
    amountRaw: String(x.amount_raw || '0'),
    status: x.status,
    signature: x.tx_signature || '',
    explorerUrl: x.tx_signature ? x402ExplorerUrl(cfg, x.tx_signature) : '',
    error: x.error || '',
    createdAt: x.created_at,
    updatedAt: x.updated_at,
  }
}
function eventPublicRow(x) {
  let detail = null
  try {
    detail = x.detail ? JSON.parse(x.detail) : null
  } catch {
    detail = x.detail || null
  }
  return {
    id: Number(x.id),
    jobId: Number(x.job_id || 0),
    intentId: x.intent_id || '',
    payoutId: Number(x.payout_id || 0),
    event: x.event,
    actorEmployeeId: x.actor_employee_id ? Number(x.actor_employee_id) : null,
    detail,
    createdAt: x.created_at,
  }
}

// ----- schema -----
async function ensureJobEscrowTables(db) {
  if (x402SchemaReady.has(db)) return
  const addColumn = async (table, name, def) => {
    let existing = null
    try {
      const info = await db.prepare(`PRAGMA table_info(${table})`).all()
      existing = new Set((info.results || []).map((c) => String(c.name)))
    } catch {
      existing = null
    }
    if (existing && existing.has(name)) return
    try {
      await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`).run()
    } catch (error) {
      if (!/duplicate column|already exists/i.test(String(error?.message || error))) throw error
    }
  }
  await addColumn('maxi_jobs', 'funding_status', `TEXT NOT NULL DEFAULT 'unfunded'`)
  await addColumn('maxi_jobs', 'funded_intent_id', `TEXT NOT NULL DEFAULT ''`)
  const intentColumns = [
    ['payer_wallet', `TEXT NOT NULL DEFAULT ''`],
    ['fee_payer', `TEXT NOT NULL DEFAULT ''`],
    ['network_id', `TEXT NOT NULL DEFAULT ''`],
    ['asset', `TEXT NOT NULL DEFAULT ''`],
    ['pay_to', `TEXT NOT NULL DEFAULT ''`],
    ['pay_to_token_account', `TEXT NOT NULL DEFAULT ''`],
    ['resource_url', `TEXT NOT NULL DEFAULT ''`],
    ['description', `TEXT NOT NULL DEFAULT ''`],
    ['facilitator', `TEXT NOT NULL DEFAULT ''`],
    ['funding_method', `TEXT NOT NULL DEFAULT ''`],
    ['funding_signature', `TEXT NOT NULL DEFAULT ''`],
    ['settled_at', 'TEXT'],
    ['onchain_verified_at', 'TEXT'],
    ['expires_at', 'TEXT'],
    ['last_error', `TEXT NOT NULL DEFAULT ''`],
    ['pending_signature', `TEXT NOT NULL DEFAULT ''`],
    ['pending_blockhash', `TEXT NOT NULL DEFAULT ''`],
    ['pending_payload', `TEXT NOT NULL DEFAULT ''`],
  ]
  for (const [name, def] of intentColumns) await addColumn('maxi_job_payment_intents', name, def)
  try {
    // One on-chain deposit can fund exactly one quote.
    await db
      .prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_maxi_job_intents_funding_sig ON maxi_job_payment_intents(funding_signature) WHERE funding_signature<>''`,
      )
      .run()
  } catch (error) {
    console.error('Funding uniqueness check unavailable')
    throw error
  }
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS x402_wallet_prefs (wallet TEXT PRIMARY KEY,prefer_direct_until TEXT NOT NULL,reason TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_job_payouts (id INTEGER PRIMARY KEY AUTOINCREMENT,job_id INTEGER NOT NULL,intent_id TEXT NOT NULL DEFAULT '',kind TEXT NOT NULL,to_employee_id INTEGER,to_wallet TEXT NOT NULL,amount_raw TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',tx_signature TEXT NOT NULL DEFAULT '',last_valid_block_height INTEGER NOT NULL DEFAULT 0,error TEXT NOT NULL DEFAULT '',initiated_by INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_maxi_job_payouts_job ON maxi_job_payouts(job_id,created_at)`).run()
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_maxi_job_intents_job ON maxi_job_payment_intents(job_id,status)`)
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_job_escrow_events (id INTEGER PRIMARY KEY AUTOINCREMENT,job_id INTEGER NOT NULL DEFAULT 0,intent_id TEXT NOT NULL DEFAULT '',payout_id INTEGER NOT NULL DEFAULT 0,event TEXT NOT NULL,actor_employee_id INTEGER,detail TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_maxi_job_escrow_events_job ON maxi_job_escrow_events(job_id,id)`).run()
  x402SchemaReady.add(db)
}
async function logEscrowEvent(env, { jobId = 0, intentId = '', payoutId = 0, event, actor = null, detail = null }) {
  try {
    await env.DB.prepare(
      `INSERT INTO maxi_job_escrow_events(job_id,intent_id,payout_id,event,actor_employee_id,detail,created_at) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
    )
      .bind(
        Number(jobId) || 0,
        String(intentId || ''),
        Number(payoutId) || 0,
        String(event),
        actor ? Number(actor) : null,
        detail ? JSON.stringify(detail).slice(0, 2000) : '',
      )
      .run()
  } catch (error) {
    console.warn('escrow event log failed', error?.message || error)
  }
}
async function notifyManager(env, subject, html) {
  try {
    await sendManagerEmail(env, { subject, html })
  } catch (error) {
    console.warn('manager email failed', error?.message || error)
  }
}
async function lastEventAt(env, event, intentId = '') {
  const row = intentId
    ? await env.DB.prepare(`SELECT created_at FROM maxi_job_escrow_events WHERE event=? AND intent_id=? ORDER BY id DESC LIMIT 1`).bind(event, intentId).first()
    : await env.DB.prepare(`SELECT created_at FROM maxi_job_escrow_events WHERE event=? ORDER BY id DESC LIMIT 1`).bind(event).first()
  return row ? parseDbTime(row.created_at) : 0
}

// ----- on-chain deposit verification (used after x402 settlement and for direct transfers) -----
async function verifyVaultDeposit(cfg, signature, expectedRaw, memoTags = null) {
  const tx = await x402Rpc(cfg, 'getTransaction', [
    signature,
    { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 },
  ])
  if (!tx) return { status: 'pending' }
  if (tx.meta?.err) return { status: 'failed', error: JSON.stringify(tx.meta.err) }
  const pre = tx.meta?.preTokenBalances || []
  const post = tx.meta?.postTokenBalances || []
  const balanceOf = (list, owner) =>
    list
      .filter((b) => String(b.mint) === cfg.usdcMint && String(b.owner) === owner)
      .reduce((sum, b) => sum + BigInt(b.uiTokenAmount?.amount || '0'), 0n)
  const received = balanceOf(post, cfg.vaultAddress) - balanceOf(pre, cfg.vaultAddress)
  const owners = new Set(
    [...pre, ...post].filter((b) => String(b.mint) === cfg.usdcMint).map((b) => String(b.owner)),
  )
  let payer = ''
  for (const owner of owners) {
    if (owner !== cfg.vaultAddress && balanceOf(pre, owner) - balanceOf(post, owner) >= BigInt(expectedRaw)) {
      payer = owner
      break
    }
  }
  const memos = []
  for (const ix of tx.transaction?.message?.instructions || []) {
    if (ix?.program === 'spl-memo' && typeof ix.parsed === 'string') memos.push(ix.parsed)
  }
  for (const line of tx.meta?.logMessages || []) {
    const m = String(line).match(/Memo \(len \d+\): "(.*)"$/)
    if (m) memos.push(m[1])
  }
  if (received < BigInt(expectedRaw))
    return { status: 'mismatch', received: received.toString(), payer, memos, slot: tx.slot }
  // Intent-bound checks: the deposit must carry this quote's memo, so one transfer can never fund another job.
  if (Array.isArray(memoTags) && memoTags.length && !memos.some((m) => memoTags.some((tag) => String(m).includes(tag))))
    return { status: 'memo_mismatch', received: received.toString(), payer, memos, slot: tx.slot }
  return {
    status: 'verified',
    received: received.toString(),
    payer,
    memos,
    slot: tx.slot,
    blockTime: tx.blockTime || null,
  }
}

// ----- vault accounting -----
async function vaultLedger(env, cfg) {
  const tokenAccount = await associatedTokenAddress(cfg.vaultAddress, cfg.usdcMint)
  const sol = await x402Rpc(cfg, 'getBalance', [cfg.vaultAddress, { commitment: 'confirmed' }])
  const info = await x402Rpc(cfg, 'getAccountInfo', [tokenAccount, { encoding: 'jsonParsed', commitment: 'confirmed' }])
  const exists = Boolean(info?.value)
  const usdcRaw = exists ? BigInt(info.value?.data?.parsed?.info?.tokenAmount?.amount || '0') : 0n
  const liabilities = await env.DB.prepare(
    `SELECT COALESCE(SUM(CAST(i.total_raw AS INTEGER)),0) v FROM maxi_job_payment_intents i JOIN maxi_jobs j ON j.funded_intent_id=i.id WHERE i.status='funded' AND j.funding_status IN ('funded','releasing','refunding')`,
  ).first()
  const fees = await env.DB.prepare(
    `SELECT COALESCE(SUM(CAST(i.platform_fee_raw AS INTEGER)),0) v FROM maxi_job_payment_intents i JOIN maxi_jobs j ON j.funded_intent_id=i.id WHERE j.funding_status='released'`,
  ).first()
  const inflight = await env.DB.prepare(
    `SELECT COALESCE(SUM(CAST(amount_raw AS INTEGER)),0) v FROM maxi_job_payouts WHERE status IN ('pending','sent','review')`,
  ).first()
  const swept = await env.DB.prepare(
    `SELECT COALESCE(SUM(CAST(amount_raw AS INTEGER)),0) v FROM maxi_job_payouts WHERE kind='sweep' AND status='confirmed'`,
  ).first()
  const liabilitiesRaw = BigInt(liabilities?.v || 0) + BigInt(inflight?.v || 0)
  const surplus = usdcRaw > liabilitiesRaw ? usdcRaw - liabilitiesRaw : 0n
  const earned = BigInt(fees?.v||0)-BigInt(swept?.v||0)
  const availableRaw = earned < 0n ? 0n : earned < surplus ? earned : surplus
  return {
    tokenAccount,
    tokenAccountExists: exists,
    solBalance: Number(sol?.value || 0) / 1e9,
    usdcBalance: jobUsdcDisplay(usdcRaw),
    usdcRaw,
    liabilitiesUsdc: jobUsdcDisplay(liabilitiesRaw),
    liabilitiesRaw,
    feesEarnedUsdc: jobUsdcDisplay(BigInt(fees?.v || 0)),
    feesSweptUsdc: jobUsdcDisplay(BigInt(swept?.v || 0)),
    availableToSweepUsdc: jobUsdcDisplay(availableRaw),
    availableRaw,
  }
}

// ----- public config / health: GET /jobs/x402/config -----
async function x402ConfigStatus(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'x402-config', 60, 3600)
  await ensureJobsTables(env.DB)
  const cfg = x402Config(env)
  const report = {
    success: true,
    workerVersion: X402_WORKER_VERSION,
    mode: cfg.mode,
    configured: cfg.configured,
    network: cfg.network.key,
    networkId: cfg.network.caip2,
    networkLabel: cfg.network.label,
    usdcMint: cfg.usdcMint,
    facilitatorUrl: cfg.facilitatorUrl || null,
    facilitatorAuth: cfg.facilitatorAuth,
    rpc: cfg.rpcIsPublic ? 'public' : 'configured',
    directTransferEnabled: cfg.directTransfer,
    fundingMode: cfg.fundingMode,
    appChain: cfg.appChain,
    clientPolicy: {
      memoFormat: 'mf:<intent id without dashes>',
      x402ComputeUnitLimit: X402_CLIENT_COMPUTE_UNIT_LIMIT,
      x402ComputeUnitPriceMicroLamports: cfg.clientPriorityMicroLamports,
      directComputeUnitLimit: X402_DIRECT_COMPUTE_UNIT_LIMIT,
    },
    autoVerifyPaid: cfg.autoVerifyPaid,
    maxTotalUsdc: cfg.maxTotalUsdc,
    minVaultSol: cfg.minVaultSol,
    feeWallet: cfg.feeWallet || null,
    vault: {
      address: cfg.vaultAddress || null,
      explorerUrl: cfg.vaultAddress ? x402ExplorerAddressUrl(cfg, cfg.vaultAddress) : null,
    },
    facilitator: null,
    releaseSigner: { configured: cfg.releaseConfigured, ok: false, detail: '' },
    checks: [],
  }
  const check = (name, ok, detail, required = true) => report.checks.push({ name, ok, detail, required })
  if (cfg.facilitatorUrl) {
    try {
      const support = await facilitatorSupport(cfg)
      report.facilitator = { feePayer: support.feePayer, x402Versions: support.versions }
      check('facilitator', true, `exact scheme available on ${cfg.network.label} (auth: ${cfg.facilitatorAuth})`)
    } catch (error) {
      check('facilitator', false, error?.message || String(error))
    }
  } else check('facilitator', false, 'X402_FACILITATOR_URL is not set.')
  if (isBase58Address(cfg.vaultAddress)) {
    try {
      const ledger = await vaultLedger(env, cfg)
      report.vault = {
        ...report.vault,
        tokenAccount: ledger.tokenAccount,
        tokenAccountExists: ledger.tokenAccountExists,
        solBalance: ledger.solBalance,
        usdcBalance: ledger.usdcBalance,
        escrowLiabilitiesUsdc: ledger.liabilitiesUsdc,
        feesEarnedUsdc: ledger.feesEarnedUsdc,
        feesSweptUsdc: ledger.feesSweptUsdc,
        availableToSweepUsdc: ledger.availableToSweepUsdc,
      }
      check(
        'vault-token-account',
        ledger.tokenAccountExists,
        ledger.tokenAccountExists
          ? `USDC account ${ledger.tokenAccount} exists`
          : `Create the vault USDC account first (send any USDC to ${cfg.vaultAddress}).`,
      )
      check(
        'vault-sol',
        ledger.solBalance >= cfg.minVaultSol,
        `${ledger.solBalance} SOL for payout network fees (minimum ${cfg.minVaultSol}, keep 0.2+ on mainnet).`,
      )
    } catch (error) {
      check('vault-rpc', false, error?.message || String(error))
    }
  } else check('vault', false, 'MAXI_JOB_VAULT_ADDRESS is not a valid Solana address.')
  if (cfg.releaseConfigured) {
    try {
      await loadVaultSigner(env, cfg)
      report.releaseSigner = { configured: true, ok: true, detail: 'Secret matches the vault address.' }
    } catch (error) {
      report.releaseSigner = { configured: true, ok: false, detail: error?.message || String(error) }
    }
  } else report.releaseSigner.detail = 'MAXI_JOB_VAULT_SECRET_KEY is not set; funding works, payouts are disabled.'
  check('release-signer', report.releaseSigner.ok, report.releaseSigner.detail)
  const lastReconcile = await lastEventAt(env, 'reconcile')
  report.lastReconcileAt = lastReconcile ? new Date(lastReconcile).toISOString() : null
  check(
    'cron',
    lastReconcile > Date.now() - 45 * 60 * 1000,
    lastReconcile
      ? `last reconcile ${new Date(lastReconcile).toISOString()}`
      : 'No reconcile run yet. Add a Cron Trigger (*/10 * * * *) in Cloudflare so pending payouts finish on their own.',
    false,
  )
  report.ready = report.checks.filter((c) => c.required).every((c) => c.ok)
  return json(report, 200, cors)
}

// ----- GET /jobs/x402/blockhash: a fresh blockhash right before the wallet signs (quotes can be minutes old) -----
async function x402Blockhash(request, env, cors) {
  requireDb(env)
  await securityRateLimit(request, env, 'x402-blockhash', 240, 3600)
  const cfg = x402Config(env)
  const latest = await x402Rpc(cfg, 'getLatestBlockhash', [{ commitment: 'confirmed' }])
  const blockhash = String(latest?.value?.blockhash || '')
  if (!blockhash) throw httpError(502, 'Could not load a recent Solana blockhash.')
  return json(
    {
      success: true,
      network: cfg.network.key,
      blockhash,
      lastValidBlockHeight: Number(latest?.value?.lastValidBlockHeight || 0),
      slot: Number(latest?.context?.slot || 0),
      fetchedAt: new Date().toISOString(),
    },
    200,
    cors,
  )
}
// ----- GET /jobs/x402/wallet?address=: USDC + SOL of the paying wallet, so the app can warn before opening Phantom -----
async function x402WalletStatus(request, url, env, cors) {
  await requireSession(request, env)
  await securityRateLimit(request, env, 'x402-wallet', 240, 3600)
  const cfg = x402Config(env)
  const owner = cleanWallet(url.searchParams.get('address') || '')
  const tokenAccount = await associatedTokenAddress(owner, cfg.usdcMint)
  const [sol, info] = await Promise.all([
    x402Rpc(cfg, 'getBalance', [owner, { commitment: 'confirmed' }]),
    x402Rpc(cfg, 'getAccountInfo', [tokenAccount, { encoding: 'jsonParsed', commitment: 'confirmed' }]),
  ])
  const exists = Boolean(info?.value)
  const usdcRaw = exists ? String(info.value?.data?.parsed?.info?.tokenAmount?.amount || '0') : '0'
  return json(
    {
      success: true,
      network: cfg.network.key,
      address: owner,
      tokenAccount,
      tokenAccountExists: exists,
      usdc: jobUsdcDisplay(BigInt(usdcRaw)),
      usdcRaw,
      sol: Number(sol?.value || 0) / 1e9,
    },
    200,
    cors,
  )
}

// ----- funding quote: POST /jobs/funding-quote (replaces the v0.6.3 placeholder) -----
async function createJobFundingQuote(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await securityRateLimit(request, env, 'job-funding-quote', 20, 3600)
  const b = await readJson(request)
  const jobId = positiveId(b.jobId, 'Valid job required.')
  const job = await env.DB
    .prepare(
      `SELECT id,employee_id,title,compensation_type,compensation_amount,status,funding_status FROM maxi_jobs WHERE id=?`,
    )
    .bind(jobId)
    .first()
  if (!job || Number(job.employee_id) !== Number(s.employee_id)) throw httpError(404, 'You can only fund your own job post.')
  if (job.compensation_type !== 'USDC') throw httpError(400, 'x402 funding is available only for USDC jobs.')
  if (['closed', 'archived', 'paid', 'verified_paid'].includes(String(job.status)))
    throw httpError(409, 'This job can no longer be funded.')
  const cfg = x402Config(env)
  const fundingState = job.funding_status || 'unfunded'
  if (fundingState === 'funding')
    throw httpError(409, 'A payment for this job is still being confirmed. Give it a minute, then refresh your Work Desk.')
  if (fundingState !== 'unfunded') throw httpError(409, 'This job is already funded.')
  if (cfg.configured) {
    // A direct transfer whose confirmation never reached us (app closed mid-payment) is found by its memo.
    const openIntent = await env.DB
      .prepare(
        `SELECT i.*,j.title job_title,j.funding_status job_funding_status FROM maxi_job_payment_intents i JOIN maxi_jobs j ON j.id=i.job_id WHERE i.job_id=? AND i.status IN ('quote_created','expired') AND i.created_at > datetime('now','-1 day') ORDER BY i.created_at DESC LIMIT 1`,
      )
      .bind(jobId)
      .first()
    if (openIntent && (await recoverDirectDeposit(env, cfg, openIntent)) === 'recovered') {
      const e = httpError(409, 'Good news: your earlier transfer arrived and this job is already funded. Refresh your Work Desk.')
      e.alreadyFunded = true
      throw e
    }
  }
  const builderPayRaw = jobUsdcRaw(job.compensation_amount)
  if (builderPayRaw <= 0n) throw httpError(400, 'Add a valid USDC amount before funding this job.')
  const platformFeeRaw = (builderPayRaw * 25n + 999n) / 1000n // 2.5%, rounded up
  const totalRaw = builderPayRaw + platformFeeRaw
  if (totalRaw > cfg.maxTotalRaw)
    throw httpError(
      400,
      `Job funding is capped at ${cfg.maxTotalUsdc} USDC per job right now (X402_MAX_TOTAL_USDC).`,
    )
  const intentId = crypto.randomUUID()
  const x402Ready = cfg.configured
  let feePayer = ''
  let versions = []
  let payToTokenAccount = ''
  let recentBlockhash = null
  let x402Available = false
  let x402Unavailable = ''
  let walletPreference = null
  let directPriority = 1000
  if (x402Ready) {
    payToTokenAccount = await associatedTokenAddress(cfg.vaultAddress, cfg.usdcMint)
    if (cfg.fundingMode === 'x402') {
      try {
        const support = await facilitatorSupport(cfg)
        feePayer = support.feePayer
        versions = support.versions
        x402Available = true
      } catch (error) {
        // The facilitator being down must not block funding: the app pays the vault directly instead.
        x402Unavailable = String(error?.message || error).slice(0, 200)
        await logEscrowEvent(env, { jobId, event: 'facilitator_unavailable', detail: { error: x402Unavailable } })
      }
    } else x402Unavailable = 'X402_FUNDING_MODE=direct'
    if (!x402Available && !cfg.directTransfer)
      throw httpError(503, 'Job funding is temporarily unavailable (payment network unreachable). Try again shortly.')
    if (x402Available && cfg.directTransfer) walletPreference = await walletPrefersDirect(env, s.wallet_address)
    try {
      const latest = await x402Rpc(cfg, 'getLatestBlockhash', [{ commitment: 'confirmed' }])
      recentBlockhash = {
        blockhash: String(latest?.value?.blockhash || ''),
        lastValidBlockHeight: Number(latest?.value?.lastValidBlockHeight || 0),
        slot: Number(latest?.context?.slot || 0),
      }
    } catch {
      recentBlockhash = null
    }
    directPriority = await estimatePriorityFee(cfg, [payToTokenAccount, cfg.usdcMint], 1000, 200000)
  }
  const origin = new URL(request.url).origin
  const resourceUrl = `${origin}/jobs/fund?intent=${intentId}`
  const description = `Fund Maxi Friends job #${jobId} "${String(job.title || '').slice(0, 60)}": ${jobUsdcDisplay(builderPayRaw)} USDC builder pay + ${jobUsdcDisplay(platformFeeRaw)} USDC Maxi Friends fee`
  const expiresAt = new Date(Date.now() + X402_QUOTE_TTL_MS).toISOString()
  await env.DB
    .prepare(
      `UPDATE maxi_job_payment_intents SET status='superseded',updated_at=CURRENT_TIMESTAMP WHERE job_id=? AND status IN ('quote_created','awaiting_x402_configuration')`,
    )
    .bind(jobId)
    .run()
  await env.DB
    .prepare(
      `INSERT INTO maxi_job_payment_intents(id,job_id,employer_employee_id,builder_pay_raw,platform_fee_raw,total_raw,status,fee_payer,network_id,asset,pay_to,pay_to_token_account,resource_url,description,facilitator,expires_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
    .bind(
      intentId,
      jobId,
      s.employee_id,
      builderPayRaw.toString(),
      platformFeeRaw.toString(),
      totalRaw.toString(),
      x402Ready ? 'quote_created' : 'awaiting_x402_configuration',
      feePayer,
      cfg.network.caip2,
      cfg.usdcMint,
      cfg.vaultAddress,
      payToTokenAccount,
      resourceUrl,
      description,
      cfg.facilitatorUrl,
      expiresAt,
    )
    .run()
  await logEscrowEvent(env, {
    jobId,
    intentId,
    event: x402Ready ? 'quote_created' : 'quote_unconfigured',
    actor: s.employee_id,
    detail: { totalRaw: totalRaw.toString(), network: cfg.network.key },
  })
  const intentLike = { id: intentId, total_raw: totalRaw.toString(), resource_url: resourceUrl, description }
  const memo = intentMemo(intentId)
  return json(
    {
      success: true,
      intentId,
      payment: {
        protocol: 'x402',
        network: cfg.network.key,
        networkId: cfg.network.caip2,
        networkLabel: cfg.network.label,
        token: 'USDC',
        decimals: USDC_DECIMALS,
        builderPayUsdc: jobUsdcDisplay(builderPayRaw),
        platformFeeUsdc: jobUsdcDisplay(platformFeeRaw),
        totalUsdc: jobUsdcDisplay(totalRaw),
        builderPayRaw: builderPayRaw.toString(),
        platformFeeRaw: platformFeeRaw.toString(),
        totalRaw: totalRaw.toString(),
        status: x402Ready ? 'quote_created' : 'awaiting_x402_configuration',
        configured: x402Ready,
        asset: cfg.usdcMint,
        payTo: cfg.vaultAddress || null,
        payToTokenAccount: payToTokenAccount || null,
        feePayer: feePayer || null,
        facilitatorUrl: cfg.facilitatorUrl || null,
        facilitatorX402Versions: versions,
        fundUrl: resourceUrl,
        expiresAt,
        recentBlockhash,
        memo,
        appChain: cfg.appChain,
        preferredMethod: x402Available && !walletPreference ? 'x402' : 'direct',
        preferredReason: walletPreference || (x402Available ? null : 'x402_unavailable'),
        x402Available,
        x402Unavailable: x402Unavailable || null,
        compute: {
          x402: { unitLimit: X402_CLIENT_COMPUTE_UNIT_LIMIT, unitPriceMicroLamports: String(cfg.clientPriorityMicroLamports) },
          direct: { unitLimit: X402_DIRECT_COMPUTE_UNIT_LIMIT, unitPriceMicroLamports: String(directPriority) },
        },
        paymentRequired: x402Ready && x402Available ? x402PaymentRequired(cfg, intentLike, feePayer, 2) : null,
        directTransfer:
          x402Ready && cfg.directTransfer
            ? { enabled: true, memo, confirmUrl: `${origin}/jobs/fund/confirm` }
            : { enabled: false },
      },
    },
    200,
    cors,
  )
}

// ----- x402 resource endpoint: GET/POST /jobs/fund?intent=<id> -----
async function loadIntentWithJob(env, intentId) {
  if (!/^[0-9a-f-]{36}$/i.test(String(intentId || '')))
    throw httpError(400, 'A funding intent id is required (?intent=...).')
  const row = await env.DB
    .prepare(
      `SELECT i.*,j.status job_status,j.funding_status job_funding_status,j.employee_id poster_id,j.title job_title FROM maxi_job_payment_intents i JOIN maxi_jobs j ON j.id=i.job_id WHERE i.id=?`,
    )
    .bind(intentId)
    .first()
  if (!row) throw httpError(404, 'Funding intent not found. Request a new funding quote.')
  return row
}
function readX402Payload(request, body) {
  const v2 = request.headers.get('PAYMENT-SIGNATURE')
  const v1 = request.headers.get('X-PAYMENT')
  if (v2) return { payload: decodeBase64Json(v2), source: 'header-v2' }
  if (v1) return { payload: decodeBase64Json(v1), source: 'header-v1' }
  if (body && typeof body === 'object') {
    if (body.paymentPayload && typeof body.paymentPayload === 'object')
      return { payload: body.paymentPayload, source: 'body' }
    if (typeof body.transaction === 'string')
      return { payload: { x402Version: 2, payload: { transaction: body.transaction } }, source: 'body-transaction' }
    if (body.x402Version && body.payload) return { payload: body, source: 'body' }
  }
  return { payload: null, source: '' }
}
async function markJobFunded(env, cfg, intent, { signature, payer, method, verified }) {
  const now = new Date().toISOString()
  const reused = await env.DB
    .prepare(`SELECT id FROM maxi_job_payment_intents WHERE funding_signature=? AND id<>? LIMIT 1`)
    .bind(signature, intent.id)
    .first()
  if (reused) {
    await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'signature_reuse_blocked', detail: { signature, otherIntent: reused.id } })
    throw httpError(409, 'That on-chain payment already funded another job.')
  }
  await credit(env.DB,intent,{signature,payer,method,verified},now)
  await addActivity(
    env.DB,
    intent.employer_employee_id,
    'job_funded',
    `funded ${intent.job_title || 'a job'} with ${jobUsdcDisplay(BigInt(intent.total_raw))} USDC through x402.`,
  )
  await logEscrowEvent(env, {
    jobId: intent.job_id,
    intentId: intent.id,
    event: 'funded',
    actor: intent.employer_employee_id,
    detail: { signature, payer, method, verified, totalRaw: String(intent.total_raw) },
  })
  if (cfg.notifyFunding)
    await notifyManager(
      env,
      `MAXI FRIENDS · Job #${intent.job_id} funded (${jobUsdcDisplay(BigInt(intent.total_raw))} USDC)`,
      `<p>Job <strong>#${intent.job_id}</strong> "${escapeHtml(intent.job_title || '')}" was funded with ${jobUsdcDisplay(BigInt(intent.total_raw))} USDC via ${escapeHtml(method)}.</p><p><a href="${x402ExplorerUrl(cfg, signature)}">${escapeHtml(signature)}</a></p>`,
    )
}
async function fundJobWithX402(request, url, env, cors) {
  requireDb(env)
  await ensureJobsTables(env.DB)
  await securityRateLimit(request, env, 'job-fund', 60, 3600)
  const cfg = x402Config(env)
  let body = null
  if (request.method === 'POST') {
    const text = await request.text()
    if (text) {
      try {
        body = JSON.parse(text)
      } catch {
        throw httpError(400, 'Request body must be valid JSON.')
      }
    }
  }
  const intentId = url.searchParams.get('intent') || url.searchParams.get('intentId') || body?.intentId || ''
  const intent = await loadIntentWithJob(env, intentId)
  if (intent.status === 'funded')
    return json(
      { success: true, status: 'funded', alreadyFunded: true, intent: intentPublicRow(cfg, intent) },
      200,
      cors,
    )
  if (!cfg.configured)
    return json(
      { success: false, error: 'x402 funding is not configured on the server yet.', status: intent.status },
      503,
      cors,
    )
  if (intent.status === 'settling')
    return json(
      {
        success: false,
        status: 'settling',
        error: 'This payment is still being settled. Check the funding status in a few seconds.',
      },
      409,
      cors,
    )
  if (intent.status !== 'quote_created')
    throw httpError(409, `This funding quote is ${intent.status}. Request a new quote.`)
  if (intent.expires_at && Date.parse(intent.expires_at) < Date.now()) {
    await env.DB
      .prepare(`UPDATE maxi_job_payment_intents SET status='expired',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='quote_created'`)
      .bind(intent.id)
      .run()
    throw httpError(410, 'This funding quote expired. Request a new quote.')
  }
  if ((intent.job_funding_status || 'unfunded') !== 'unfunded') throw httpError(409, 'This job is already funded.')
  if (cfg.fundingMode === 'direct')
    throw httpError(409, 'Gasless x402 funding is switched off (X402_FUNDING_MODE=direct). Pay the vault directly.')
  const support = await facilitatorSupport(cfg)
  const feePayer = intent.fee_payer || support.feePayer
  const { payload, source } = readX402Payload(request, body)
  const challengeHeaders = (error) => ({
    'PAYMENT-REQUIRED': bytesToBase64(utf8Bytes(JSON.stringify(x402PaymentRequired(cfg, intent, feePayer, 2, error)))),
  })
  const challengeBody = (error) => ({
    success: false,
    error: error || 'Payment required to fund this Maxi Friends job.',
    status: 'payment_required',
    ...x402PaymentRequired(cfg, intent, feePayer, 1, error),
    paymentRequired: x402PaymentRequired(cfg, intent, feePayer, 2, error),
    intent: intentPublicRow(cfg, intent),
  })
  if (!payload) return jsonWithHeaders(challengeBody(''), 402, cors, challengeHeaders(''))

  // Normalise + sanity-check the payload before spending a facilitator call on it.
  const version = Number(payload.x402Version) === 1 ? 1 : 2
  if (!support.versions.includes(version))
    return jsonWithHeaders(
      challengeBody(`The facilitator does not accept x402 version ${version} on ${cfg.network.label}.`),
      402,
      cors,
      challengeHeaders(''),
    )
  const transaction = payload?.payload?.transaction
  if (typeof transaction !== 'string' || transaction.length < 100 || transaction.length > 4000)
    throw httpError(400, 'Payment payload must include payload.transaction (base64, partially signed).')
  const requirement = x402Requirement(cfg, intent, feePayer, version)
  if (version === 1) {
    payload.scheme = payload.scheme || 'exact'
    payload.network = payload.network || cfg.network.key
    if (payload.scheme !== 'exact' || payload.network !== cfg.network.key)
      throw httpError(
        400,
        `Payment payload targets ${payload.network}/${payload.scheme}; expected ${cfg.network.key}/exact.`,
      )
  } else {
    payload.x402Version = 2
    if (!payload.accepted) payload.accepted = requirement
    if (!payload.resource) payload.resource = x402Resource(intent)
    const a = payload.accepted
    if (
      a.scheme !== 'exact' ||
      a.network !== cfg.network.caip2 ||
      String(a.amount) !== String(intent.total_raw) ||
      a.payTo !== cfg.vaultAddress ||
      a.asset !== cfg.usdcMint
    )
      throw httpError(
        400,
        'Payment payload does not match this funding quote (network, amount, payTo or asset differ).',
      )
  }
  // Our own static-layout check first: exact amount, vault account, memo, fee payer isolation and the wallet's
  // Ed25519 signature. Facilitators differ in what they check before simulating; this makes the Worker independent.
  const inspection = await inspectX402Transaction(cfg, intent, feePayer, transaction)
  if (!inspection.ok) {
    await env.DB
      .prepare(`UPDATE maxi_job_payment_intents SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(`precheck: ${inspection.facilitatorReason}`.slice(0, 500), intent.id)
      .run()
    await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'precheck_rejected', detail: { reason: inspection.facilitatorReason, source } })
    const described = describeFacilitatorRejection(inspection.facilitatorReason, '')
    return jsonWithHeaders(
      {
        ...challengeBody(inspection.message),
        ...described,
        reasonCode: inspection.reasonCode === 'malformed' ? 'bad_signature' : inspection.reasonCode,
        userMessage: inspection.message,
        facilitatorReason: inspection.facilitatorReason,
        stage: 'precheck',
      },
      402,
      cors,
      challengeHeaders(inspection.facilitatorReason),
    )
  }
  const facilitatorBody = { x402Version: version, paymentPayload: payload, paymentRequirements: requirement }
  const verify = await facilitatorFetch(cfg, '/verify', facilitatorBody, { timeoutMs: 20000 })
  if (!verify.data?.isValid) {
    const reason = String(
      verify.data?.invalidReason || verify.data?.error || verify.data?.message || `HTTP ${verify.status}`,
    )
    const detail = verify.data?.invalidMessage ? ` (${String(verify.data.invalidMessage).slice(0, 200)})` : ''
    await env.DB
      .prepare(`UPDATE maxi_job_payment_intents SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(`verify: ${reason}${detail}`.slice(0, 500), intent.id)
      .run()
    await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'verify_rejected', detail: { reason, source } })
    const described = walletGuardRejection(inspection, describeFacilitatorRejection(reason, verify.data?.invalidMessage))
    if (described.reasonCode === 'wallet_guard_layout') await rememberWalletPrefersDirect(env, inspection.payer, described.reasonCode)
    return jsonWithHeaders(
      { ...challengeBody(described.userMessage), ...described, facilitatorReason: `${reason}${detail}` },
      402,
      cors,
      challengeHeaders(reason),
    )
  }
  const verifiedPayer = inspection.payer || (isBase58Address(verify.data?.payer) ? String(verify.data.payer) : '')
  // Claim the job so two settlements can never race each other.
  const [claim] = await env.DB.batch([
    env.DB.prepare(`UPDATE maxi_jobs SET funding_status='funding',funded_intent_id=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND funding_status='unfunded' AND EXISTS(SELECT 1 FROM maxi_job_payment_intents WHERE id=? AND status='quote_created')`)
      .bind(intent.id,intent.job_id,intent.id),
    env.DB.prepare(`UPDATE maxi_job_payment_intents SET status='settling',payer_wallet=?,pending_signature='',pending_blockhash=?,pending_payload=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND status='quote_created' AND EXISTS(SELECT 1 FROM maxi_jobs WHERE id=? AND funding_status='funding' AND funded_intent_id=?)`)
      .bind(verifiedPayer,String(inspection.recentBlockhash || ''),JSON.stringify(facilitatorBody).slice(0,20000),intent.id,intent.job_id,intent.id)
  ])
  if(!claim.meta.changes) throw httpError(409,'This job is already being funded.')
  await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'settling', detail: { payer: verifiedPayer, version, source } })
  const revert = async (reason) => {
    await resetSettlement(env.DB,intent,'settle: '+reason)
    await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'settle_failed', detail: { reason } })
  }
  const settlingResponse = (message) =>
    json({ success: false, status: 'settling', intentId: intent.id, jobId: Number(intent.job_id), error: message }, 202, cors)
  // Confirms a broadcast the facilitator reported as pending/duplicate by reading the chain for ~20 s.
  const confirmPending = async (signature) => {
    for (let attempt = 0; attempt < 8; attempt++) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 2500))
      let deposit
      try {
        deposit = await verifyVaultDeposit(cfg, signature, intent.total_raw, intentMemoTags(intent.id))
      } catch {
        continue
      }
      if (deposit.status === 'verified') {
        await markJobFunded(env, cfg, intent, { signature, payer: deposit.payer || verifiedPayer, method: `x402-v${version}`, verified: true })
        return true
      }
      if (deposit.status === 'failed') return false
    }
    return false
  }
  let settle
  try {
    settle = await facilitatorFetch(cfg, '/settle', facilitatorBody, { timeoutMs: 25000 })
    // Reference facilitators return settlement_pending when a broadcast has not confirmed yet; retrying the
    // same payload reconciles against the already-broadcast signature instead of sending again.
    if (!settle.data?.success && /settlement_pending/i.test(String(settle.data?.errorReason || '')) && !settle.data?.transaction) {
      await new Promise((resolve) => setTimeout(resolve, 3000))
      settle = await facilitatorFetch(cfg, '/settle', facilitatorBody, { timeoutMs: 12000 })
    }
  } catch (error) {
    // The facilitator may have broadcast before the connection dropped. Leave the intent in 'settling';
    // funding-status / reconcile will look for the deposit on-chain and either confirm or revert it.
    await env.DB
      .prepare(`UPDATE maxi_job_payment_intents SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(`settle: ${error?.message || error}`.slice(0, 500), intent.id)
      .run()
    await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'settle_unknown', detail: { error: String(error?.message || error) } })
    return settlingResponse(
      'The payment network did not answer in time. Do not pay again: this job will show as funded, or be freed for a new payment, within a few minutes.',
    )
  }
  if (!settle.data?.success) {
    const reason = String(
      settle.data?.errorReason || settle.data?.error || settle.data?.message || `HTTP ${settle.status}`,
    )
    const pendingSignature = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(String(settle.data?.transaction || ''))
      ? String(settle.data.transaction)
      : ''
    if (pendingSignature || /settlement_pending|duplicate_settlement|timeout|timed out|confirm|expired|block ?height|not found|unknown/i.test(reason)) {
      // Broadcast may have happened. Keep the intent settling, remember the signature, and let the chain decide.
      await env.DB
        .prepare(`UPDATE maxi_job_payment_intents SET last_error=?,pending_signature=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .bind(`settle: ${reason}`.slice(0, 500), pendingSignature, intent.id)
        .run()
      await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'settle_pending', detail: { reason, signature: pendingSignature } })
      if (pendingSignature && (await confirmPending(pendingSignature)))
        return json(
          {
            success: true,
            status: 'funded',
            intentId: intent.id,
            jobId: Number(intent.job_id),
            signature: pendingSignature,
            explorerUrl: x402ExplorerUrl(cfg, pendingSignature),
            payer: verifiedPayer,
            totalUsdc: jobUsdcDisplay(BigInt(intent.total_raw)),
            onchainVerification: 'verified',
            source,
          },
          200,
          cors,
        )
      return settlingResponse(
        'Your payment was sent and is waiting for Solana to confirm it. Do not pay again: this job will show as funded within a few minutes, or be freed if the payment never lands.',
      )
    }
    await revert(reason)
    const described = walletGuardRejection(inspection, describeFacilitatorRejection(reason, settle.data?.errorMessage || settle.data?.message))
    if (described.reasonCode === 'wallet_guard_layout') await rememberWalletPrefersDirect(env, inspection.payer, described.reasonCode)
    return jsonWithHeaders(
      { ...challengeBody(described.userMessage), ...described, facilitatorReason: reason, stage: 'settle' },
      402,
      cors,
      challengeHeaders(reason),
    )
  }
  const signature = String(settle.data.transaction || '')
  let payer = String(settle.data.payer || verifiedPayer || '')
  let deposit = { status: 'pending' }
  for (let attempt = 0; attempt < 4 && deposit.status === 'pending'; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 1500))
    try {
      deposit = await verifyVaultDeposit(cfg, signature, intent.total_raw, intentMemoTags(intent.id))
    } catch {
      deposit = { status: 'pending' }
    }
  }
  if (deposit.status !== 'verified' || !signature) {
    await env.DB.prepare("UPDATE maxi_job_payment_intents SET pending_signature=?,last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='settling'")
      .bind(signature,'Awaiting deposit verification: '+deposit.status,intent.id).run()
    return settlingResponse('Checking your deposit. Do not pay again.')
  }
  if (deposit.payer) payer = deposit.payer
  await markJobFunded(env, cfg, intent, {
    signature,
    payer,
    method: `x402-v${version}`,
    verified: deposit.status === 'verified',
  })
  const settlement = { success: true, transaction: signature, network: requirement.network, payer }
  const settlementHeader = bytesToBase64(utf8Bytes(JSON.stringify(settlement)))
  return jsonWithHeaders(
    {
      success: true,
      status: 'funded',
      intentId: intent.id,
      jobId: Number(intent.job_id),
      signature,
      explorerUrl: x402ExplorerUrl(cfg, signature),
      payer,
      totalUsdc: jobUsdcDisplay(BigInt(intent.total_raw)),
      onchainVerification: deposit.status,
      settlement,
      source,
    },
    200,
    cors,
    { 'PAYMENT-RESPONSE': settlementHeader, 'X-PAYMENT-RESPONSE': settlementHeader },
  )
}
// Finds a verified vault deposit tagged with this intent's memo (x402 payments and direct transfers both carry it).
async function findMemoTaggedDeposit(env, cfg, intent) {
  const tokenAccount = intent.pay_to_token_account || (await associatedTokenAddress(cfg.vaultAddress, cfg.usdcMint))
  const tags = intentMemoTags(intent.id)
  const entries = await x402Rpc(cfg, 'getSignaturesForAddress', [tokenAccount, { limit: 100, commitment: 'confirmed' }])
  for (const entry of entries || []) {
    const memo = memoText(entry)
    if (entry?.err || !tags.some((tag) => memo.includes(tag))) continue
    const signature = String(entry.signature)
    const used = await env.DB
      .prepare(`SELECT id FROM maxi_job_payment_intents WHERE funding_signature=? LIMIT 1`)
      .bind(signature)
      .first()
    if (used) continue
    let deposit
    try {
      deposit = await verifyVaultDeposit(cfg, signature, intent.total_raw, tags)
    } catch {
      continue
    }
    if (deposit.status === 'verified') return { signature, deposit }
  }
  return null
}
// A settlement whose HTTP answer was lost: look for the deposit on-chain, otherwise free the job again.
async function resetSettlement(db,intent,reason) {
  await db.batch([
    db.prepare(`UPDATE maxi_jobs SET funding_status='unfunded',funded_intent_id='',updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND funding_status='funding' AND funded_intent_id IN ('',?) AND EXISTS(
        SELECT 1 FROM maxi_job_payment_intents WHERE id=? AND status='settling' AND pending_signature='')`)
      .bind(intent.job_id,intent.id,intent.id),
    db.prepare(`UPDATE maxi_job_payment_intents SET status='quote_created',last_error=?,pending_payload='',pending_blockhash='',updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND status='settling' AND pending_signature=''`).bind(String(reason).slice(0,500),intent.id)
  ])
}
async function recoverStuckSettlement(env, cfg, intent) {
  const age = Date.now() - parseDbTime(intent.updated_at)
  const payer = intent.payer_wallet
  const tags = intentMemoTags(intent.id)
  // Checked BEFORE the scans: once the blockhash has expired nothing new can land, so a scan that follows is final.
  let blockhashExpired = null
  if (intent.pending_blockhash) {
    try {
      const valid = await x402Rpc(cfg, 'isBlockhashValid', [intent.pending_blockhash, { commitment: 'confirmed' }])
      if (typeof valid?.value === 'boolean') blockhashExpired = !valid.value
    } catch {
      blockhashExpired = null
    }
  }
  const recovered = async (signature, deposit, by) => {
    await markJobFunded(env, cfg, intent, { signature, payer: deposit.payer || payer || '', method: 'x402-recovered', verified: true })
    await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'settlement_recovered', detail: { signature, by } })
    return 'recovered'
  }
  try {
    if (/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(String(intent.pending_signature || ''))) {
      const deposit = await verifyVaultDeposit(cfg, intent.pending_signature, intent.total_raw, tags)
      if (deposit.status === 'verified') return recovered(intent.pending_signature, deposit, 'pending_signature')
    }
    // Facilitators keep the outcome of a settlement: re-posting the identical payload returns it (or finishes it).
    if (intent.pending_payload && age > 10 * 1000) {
      let again = null
      try {
        again = await facilitatorFetch(cfg, '/settle', JSON.parse(intent.pending_payload), { timeoutMs: 8000 })
      } catch {
        again = null
      }
      const signature = String(again?.data?.transaction || '')
      if (again?.data?.success && /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) {
        const deposit = await verifyVaultDeposit(cfg, signature, intent.total_raw, tags)
        if (deposit.status === 'verified') return recovered(signature, deposit, 'facilitator_record')
        if (deposit.status === 'pending') {
          await env.DB
            .prepare(`UPDATE maxi_job_payment_intents SET pending_signature=? WHERE id=?`)
            .bind(signature, intent.id)
            .run()
          return 'pending'
        }
      }
    }
    const tagged = await findMemoTaggedDeposit(env, cfg, intent)
    if (tagged) return recovered(tagged.signature, tagged.deposit, 'memo')
  } catch (error) {
    await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'recover_error', detail: { error: String(error?.message || error) } })
    return 'pending'
  }
  if (blockhashExpired === false) return 'pending'
  if (blockhashExpired === null || intent.pending_signature) return 'pending'
  await resetSettlement(env.DB,intent,'Payment expired without landing on Solana.')
  await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'settlement_reverted', detail: { blockhashExpired } })
  return 'reverted'
}

// A direct transfer the app never confirmed (killed mid-payment): find it on the vault token account by memo.
function memoText(entry) {
  const raw = String(entry?.memo || '')
  const m = raw.match(/^\[\d+\]\s*(.*)$/)
  return m ? m[1] : raw
}
async function recoverDirectDeposit(env, cfg, intent) {
  if (!intent || !['quote_created', 'expired'].includes(String(intent.status))) return 'none'
  if ((intent.job_funding_status || 'unfunded') !== 'unfunded') return 'none'
  let tagged
  try {
    tagged = await findMemoTaggedDeposit(env, cfg, intent)
  } catch (error) {
    await logEscrowEvent(env, {
      jobId: intent.job_id,
      intentId: intent.id,
      event: 'recover_direct_error',
      detail: { error: String(error?.message || error) },
    })
    return 'none'
  }
  if (tagged) {
    const { signature, deposit } = tagged
    await markJobFunded(env, cfg, intent, { signature, payer: deposit.payer || '', method: 'direct-recovered', verified: true })
    await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'direct_deposit_recovered', detail: { signature } })
    return 'recovered'
  }
  return 'none'
}

// ----- fallback: hirer sent USDC directly (signAndSend wallets) and reports the signature -----
async function confirmDirectJobFunding(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await securityRateLimit(request, env, 'job-fund-confirm', 30, 3600)
  const cfg = x402Config(env)
  if (!cfg.directTransfer)
    throw httpError(403, 'Direct transfer confirmation is disabled (X402_ALLOW_DIRECT_TRANSFER).')
  if (!cfg.configured) throw httpError(503, 'x402 funding is not configured on the server yet.')
  const b = await readJson(request)
  const intent = await loadIntentWithJob(env, String(b.intentId || ''))
  if (Number(intent.poster_id) !== Number(s.employee_id))
    throw httpError(404, 'You can only confirm funding for your own job.')
  if (intent.status === 'funded')
    return json(
      { success: true, status: 'funded', alreadyFunded: true, intent: intentPublicRow(cfg, intent) },
      200,
      cors,
    )
  if (intent.status !== 'quote_created')
    throw httpError(409, `This funding quote is ${intent.status}. Request a new quote.`)
  if ((intent.job_funding_status || 'unfunded') !== 'unfunded') throw httpError(409, 'This job is already funded.')
  const signature = String(b.signature || '').trim()
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) throw httpError(400, 'A valid transaction signature is required.')
  const used = await env.DB
    .prepare(`SELECT id FROM maxi_job_payment_intents WHERE funding_signature=? LIMIT 1`)
    .bind(signature)
    .first()
  if (used) throw httpError(409, 'That transaction was already used to fund a job.')
  const deposit = await verifyVaultDeposit(cfg, signature, intent.total_raw)
  if (deposit.status === 'pending')
    return json(
      { success: false, status: 'pending', error: 'The transaction is not confirmed yet. Try again in a few seconds.' },
      202,
      cors,
    )
  if (deposit.status === 'failed') throw httpError(400, `That transaction failed on-chain: ${deposit.error}`)
  if (deposit.status === 'mismatch')
    throw httpError(
      400,
      `The vault received ${jobUsdcDisplay(BigInt(deposit.received || 0))} USDC in that transaction; ${jobUsdcDisplay(BigInt(intent.total_raw))} USDC is required.`,
    )
  const memoMatches = (deposit.memos || []).some((m) => intentMemoTags(intent.id).some((tag) => String(m).includes(tag)))
  if (!memoMatches && deposit.payer !== s.wallet_address)
    throw httpError(400, 'That transaction is not linked to this quote (memo missing and payer is not your wallet).')
  await markJobFunded(env, cfg, intent, {
    signature,
    payer: deposit.payer || s.wallet_address,
    method: 'direct-transfer',
    verified: true,
  })
  return json(
    {
      success: true,
      status: 'funded',
      intentId: intent.id,
      jobId: Number(intent.job_id),
      signature,
      explorerUrl: x402ExplorerUrl(cfg, signature),
      payer: deposit.payer || s.wallet_address,
    },
    200,
    cors,
  )
}

// ----- status: GET /jobs/funding-status?jobId= -----
async function jobEscrowSnapshot(env, cfg, jobId) {
  const job = await env.DB
    .prepare(`SELECT j.*,e.display_name FROM maxi_jobs j JOIN employees e ON e.id=j.employee_id WHERE j.id=?`)
    .bind(jobId)
    .first()
  if (!job) throw httpError(404, 'Job not found.')
  if (job.compensation_type==='MAXI BUCKS') throw httpError(410,'MAXI Bucks job details are available in My Work Desk.')
  const intent = job.funded_intent_id
    ? await env.DB.prepare(`SELECT * FROM maxi_job_payment_intents WHERE id=?`).bind(job.funded_intent_id).first()
    : await env.DB
        .prepare(`SELECT * FROM maxi_job_payment_intents WHERE job_id=? ORDER BY created_at DESC LIMIT 1`)
        .bind(jobId)
        .first()
  const payouts = await env.DB
    .prepare(`SELECT * FROM maxi_job_payouts WHERE job_id=? ORDER BY created_at DESC LIMIT 20`)
    .bind(jobId)
    .all()
  const worker = await env.DB
    .prepare(
      `SELECT a.id application_id,a.status application_status,a.employee_id,e.display_name,e.wallet_address FROM maxi_job_applications a JOIN employees e ON e.id=a.employee_id WHERE a.job_id=? AND a.status IN ('accepted','submitted','completed','paid','verified_paid') ORDER BY a.updated_at DESC LIMIT 1`,
    )
    .bind(jobId)
    .first()
  const events = await env.DB
    .prepare(`SELECT * FROM maxi_job_escrow_events WHERE job_id=? ORDER BY id DESC LIMIT 20`)
    .bind(jobId)
    .all()
  return { job, intent, payouts: payouts.results || [], worker, events: events.results || [] }
}
async function holdForReview(env,p) {
  const reason='Uncertain payment. Reconcile against vault history before taking action.'
  const change=await env.DB.prepare("UPDATE maxi_job_payouts SET status='review',error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=?").bind(reason,p.id,p.status).run()
  if(change.meta.changes){
    await logEscrowEvent(env,{jobId:p.job_id,payoutId:p.id,event:'payout_review'})
    await notifyManager(env,'Maxi Friends · Payment review required',`<p>Payment #${p.id}. ${reason}</p>`)
  }
  return {...p,status:'review',error:reason}
}
async function reconcilePayout(env, cfg, payout) {
  if (payout.status !== 'sent' || !payout.tx_signature) return payout
  const st = await x402SignatureStatus(cfg, payout.tx_signature)
  if (st.confirmed) return finalizePayout(env, cfg, payout)
  if (st.failed) return failPayout(env, payout, `On-chain failure: ${st.error}`)
  if (!st.found && payout.last_valid_block_height) {
    const height = Number(await x402Rpc(cfg, 'getBlockHeight', [{ commitment: 'confirmed' }]))
    if (height > Number(payout.last_valid_block_height) + 150)
      return holdForReview(env, payout)
  }
  return payout
}
async function failPayout(env, payout, error) {
  if (!await finish(env.DB,payout,false,error)) return env.DB.prepare('SELECT * FROM maxi_job_payouts WHERE id=?').bind(payout.id).first()
  await logEscrowEvent(env, { jobId: payout.job_id, payoutId: payout.id, event: 'payout_failed', detail: { kind: payout.kind, error: String(error) } })
  await notifyManager(
    env,
    `MAXI FRIENDS · ${payout.kind || 'payout'} failed${Number(payout.job_id) ? ` for job #${payout.job_id}` : ''}`,
    `<p>A vault ${escapeHtml(payout.kind || 'payout')} of ${jobUsdcDisplay(BigInt(payout.amount_raw || 0))} USDC to ${escapeHtml(payout.to_wallet || '')} failed.</p><p>${escapeHtml(String(error))}</p><p>The job is back in the funded state; retry the release from the app or the manager tools.</p>`,
  )
  return { ...payout, status: 'failed', error: String(error) }
}
async function finalizePayout(env, cfg, payout) {
  if (!await finish(env.DB,payout,true)) return env.DB.prepare('SELECT * FROM maxi_job_payouts WHERE id=?').bind(payout.id).first()
  if (payout.kind === 'release') {
    if (payout.to_employee_id)
      await addActivity(
        env.DB,
        payout.to_employee_id,
        'job_paid',
        `received ${jobUsdcDisplay(BigInt(payout.amount_raw))} USDC for a completed Maxi Friends job.`,
      )
    const paidJob=await env.DB.prepare(`SELECT employee_id,title FROM maxi_jobs WHERE id=?`).bind(payout.job_id).first()
    await notifyEmployees(env,[Number(payout.to_employee_id)],'payment','Payment received',`${jobUsdcDisplay(BigInt(payout.amount_raw))} USDC was released for ${paidJob?.title||`job #${payout.job_id}`}.`,'payment',Number(payout.job_id))
    if (cfg.autoVerifyPaid) {
      const job = await env.DB.prepare(`SELECT employee_id FROM maxi_jobs WHERE id=?`).bind(payout.job_id).first()
      await env.DB
        .prepare(
          `UPDATE maxi_job_applications SET status='verified_paid',updated_at=CURRENT_TIMESTAMP WHERE job_id=? AND employee_id=? AND status='paid'`,
        )
        .bind(payout.job_id, payout.to_employee_id)
        .run()
      await env.DB
        .prepare(`UPDATE maxi_jobs SET status='verified_paid',updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .bind(payout.job_id)
        .run()
      if (payout.to_employee_id) await refreshBuilderReward(env.DB, payout.to_employee_id)
      if (job?.employee_id) await refreshBuilderReward(env.DB, job.employee_id)
    }
    await awardPaidJobCareerXp(env.DB, payout.job_id, payout.to_employee_id, paidJob?.employee_id, paidJob?.title)
    const fiveStarReviews = await env.DB
      .prepare(`SELECT author_employee_id,target_employee_id FROM maxi_job_reviews WHERE job_id=? AND rating=5`)
      .bind(payout.job_id)
      .all()
    for (const review of fiveStarReviews.results || [])
      await awardFiveStarCareerXp(env.DB, payout.job_id, review.author_employee_id, review.target_employee_id)
  }
  await logEscrowEvent(env, { jobId: payout.job_id, payoutId: payout.id, event: 'payout_confirmed', detail: { kind: payout.kind, signature: payout.tx_signature, amountRaw: String(payout.amount_raw) } })
  if (cfg.notifyFunding && payout.kind !== 'sweep')
    await notifyManager(
      env,
      `MAXI FRIENDS · ${payout.kind} confirmed for job #${payout.job_id}`,
      `<p>${jobUsdcDisplay(BigInt(payout.amount_raw || 0))} USDC ${escapeHtml(payout.kind)} to ${escapeHtml(payout.to_wallet || '')} confirmed.</p><p><a href="${x402ExplorerUrl(cfg, payout.tx_signature)}">${escapeHtml(payout.tx_signature)}</a></p>`,
    )
  return { ...payout, status: 'confirmed', error: '' }
}
async function jobFundingStatus(request, url, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  const cfg = x402Config(env)
  const jobId = positiveId(url.searchParams.get('jobId'), 'Valid job required.')
  let snap = await jobEscrowSnapshot(env, cfg, jobId)
  const isPoster = Number(snap.job.employee_id) === Number(s.employee_id)
  const isWorker = snap.worker && Number(snap.worker.employee_id) === Number(s.employee_id)
  const isManager = s.wallet_address === MANAGER_WALLET
  if (!isPoster && !isWorker && !isManager)
    throw httpError(403, 'Only the hirer, the builder or a manager can view funding.')
  const payouts = []
  for (const p of snap.payouts) payouts.push(await reconcilePayout(env, cfg, p))
  if (snap.intent && snap.intent.status === 'settling' && Date.now() - parseDbTime(snap.intent.updated_at) > 15 * 1000) {
    const intent = { ...snap.intent, job_title: snap.job.title }
    await recoverStuckSettlement(env, cfg, intent)
    snap = await jobEscrowSnapshot(env, cfg, jobId)
  }
  if (
    cfg.configured &&
    snap.intent &&
    ['quote_created', 'expired'].includes(String(snap.intent.status)) &&
    (snap.job.funding_status || 'unfunded') === 'unfunded'
  ) {
    const intent = { ...snap.intent, job_title: snap.job.title, job_funding_status: snap.job.funding_status }
    if ((await recoverDirectDeposit(env, cfg, intent)) === 'recovered') snap = await jobEscrowSnapshot(env, cfg, jobId)
  }
  if (snap.intent && snap.intent.status === 'funded' && !snap.intent.onchain_verified_at && snap.intent.funding_signature) {
    try {
      const deposit = await verifyVaultDeposit(cfg, snap.intent.funding_signature, snap.intent.total_raw, intentMemoTags(snap.intent.id))
      if (deposit.status === 'verified') {
        const now = new Date().toISOString()
        await env.DB
          .prepare(
            `UPDATE maxi_job_payment_intents SET onchain_verified_at=?,payer_wallet=CASE WHEN payer_wallet='' THEN ? ELSE payer_wallet END,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
          )
          .bind(now, deposit.payer || '', snap.intent.id)
          .run()
        snap.intent.onchain_verified_at = now
        if (!snap.intent.payer_wallet) snap.intent.payer_wallet = deposit.payer || ''
      }
    } catch {
      // leave pending; the next status call retries
    }
  }
  const job = await env.DB
    .prepare(`SELECT id,status,funding_status,funded_intent_id FROM maxi_jobs WHERE id=?`)
    .bind(jobId)
    .first()
  return json(
    {
      success: true,
      job: { id: Number(job.id), status: job.status, fundingStatus: job.funding_status || 'unfunded' },
      intent: intentPublicRow(cfg, snap.intent),
      payouts: payouts.map((p) => payoutPublicRow(cfg, p)),
      worker: snap.worker
        ? {
            displayName: snap.worker.display_name,
            wallet: snap.worker.wallet_address,
            applicationStatus: snap.worker.application_status,
          }
        : null,
      events: isPoster || isManager ? snap.events.map(eventPublicRow) : [],
      network: cfg.network.key,
      canRelease: isPoster || isManager,
    },
    200,
    cors,
  )
}

// ----- release / refund / sweep -----
async function executeVaultPayout(env, cfg, { job, intent, kind, toWallet, toEmployeeId, amountRaw, initiatedBy }) {
  if (!cfg.releaseConfigured)
    throw httpError(503, 'Vault payouts are not enabled yet (MAXI_JOB_VAULT_SECRET_KEY is missing).')
  if (BigInt(amountRaw) <= 0n) throw httpError(400, 'Payout amount must be positive.')
  const jobId = Number(job?.id || 0)
  const payoutId = await reserve(env.DB,{job:jobId,intent:intent?.id||'',kind,employee:toEmployeeId||null,wallet:toWallet,amount:amountRaw,actor:initiatedBy})
  await logEscrowEvent(env, { jobId, intentId: intent?.id || '', payoutId, event: `${kind}_started`, actor: initiatedBy, detail: { toWallet, amountRaw: String(amountRaw) } })
  let sent
  try {
    sent = await prepareVaultPayout(env, cfg, {
      toWallet,
      amountRaw: BigInt(amountRaw),
      memo: jobId ? `maxi-job:${jobId}:${kind}:${payoutId}` : `maxi-fees:${kind}:${payoutId}`,
    })
  } catch (error) {
    await failPayout(env, { id: payoutId, job_id: jobId, intent_id:intent?.id||'', kind, amount_raw: String(amountRaw), to_wallet: toWallet }, error?.message || String(error))
    throw httpError(Number(error?.status || 502), `Payout could not be sent: ${error?.message || error}`)
  }
  await recordAndSend(env.DB,payoutId,sent,wire=>x402Rpc(cfg,'sendTransaction',[
    wire,{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:0}
  ]))
  await logEscrowEvent(env, { jobId, intentId: intent?.id || '', payoutId, event: 'payout_sent', detail: { signature: sent.signature } })
  let payout = await env.DB.prepare(`SELECT * FROM maxi_job_payouts WHERE id=?`).bind(payoutId).first()
  const confirmation = await confirmWithRebroadcast(cfg, sent)
  if (confirmation.confirmed) payout = await finalizePayout(env, cfg, payout)
  else if (confirmation.failed) payout = await failPayout(env, payout, `On-chain failure: ${confirmation.error}`)
  return { payout, signature: sent.signature, pending: !confirmation.confirmed && !confirmation.failed }
}
async function releaseJobPayout(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await securityRateLimit(request, env, 'job-release', 30, 3600)
  const cfg = x402Config(env)
  const b = await readJson(request)
  const jobId = positiveId(b.jobId, 'Valid job required.')
  const snap = await jobEscrowSnapshot(env, cfg, jobId)
  const isManager = s.wallet_address === MANAGER_WALLET
  if (Number(snap.job.employee_id) !== Number(s.employee_id) && !isManager)
    throw httpError(403, 'Only the hirer or a manager can release a payout.')
  if (!isManager && String(snap.worker?.application_status || '') !== 'completed')
    throw httpError(409, 'Approve the submitted work before releasing payment.')
  return performRelease(env, cfg, cors, snap, s.employee_id)
}
// Payouts move real USDC out of the vault: only against a funding transaction that Solana has finalized.
async function requireFinalizedFunding(cfg, intent) {
  if (!intent.funding_signature) throw httpError(409,'Missing funding record.')
  const statuses = await x402Rpc(cfg, 'getSignatureStatuses', [[intent.funding_signature], { searchTransactionHistory: true }])
  const status = statuses?.value?.[0]
  if (!status) throw httpError(409, 'The funding payment is not visible on Solana yet. Try again in a few seconds.')
  if (status.err) throw httpError(409, 'The funding payment failed on Solana. Ask a manager to review this job.')
  if (status.confirmationStatus !== 'finalized')
    throw httpError(409, 'The funding payment is still finalizing on Solana (usually under 15 seconds). Try again shortly.')
}
async function performRelease(env, cfg, cors, snap, initiatedBy) {
  const { job, intent, worker } = snap
  for (const p of snap.payouts) if (p.status === 'sent') await reconcilePayout(env, cfg, p)
  const fresh = await env.DB.prepare(`SELECT funding_status FROM maxi_jobs WHERE id=?`).bind(job.id).first()
  if ((fresh?.funding_status || 'unfunded') !== 'funded')
    throw httpError(
      409,
      `This job cannot be released right now (funding status: ${fresh?.funding_status || 'unfunded'}).`,
    )
  if (!intent || intent.status !== 'funded') throw httpError(409, 'No settled funding was found for this job.')
  if (!worker || !X402_ENGAGED_APPLICATION_STATUSES.includes(String(worker.application_status)))
    throw httpError(409, 'Accept a builder before releasing the payout.')
  if (!isBase58Address(worker.wallet_address)) throw httpError(409, 'The builder has no payout wallet on file.')
  if (!intent.onchain_verified_at) {
    const deposit = await verifyVaultDeposit(cfg, intent.funding_signature, intent.total_raw, intentMemoTags(intent.id))
    if (deposit.status !== 'verified')
      throw httpError(409, `The funding deposit is not confirmed on-chain yet (${deposit.status}). Try again shortly.`)
    await env.DB
      .prepare(`UPDATE maxi_job_payment_intents SET onchain_verified_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(new Date().toISOString(), intent.id)
      .run()
  }
  await requireFinalizedFunding(cfg, intent)
  const result = await executeVaultPayout(env, cfg, {
    job,
    intent,
    kind: 'release',
    toWallet: worker.wallet_address,
    toEmployeeId: worker.employee_id,
    amountRaw: intent.builder_pay_raw,
    initiatedBy,
  })
  if (result.payout.status === 'failed') throw httpError(502, `Payout failed: ${result.payout.error}`)
  return json(
    {
      success: true,
      status: result.pending ? 'pending' : 'released',
      jobId: Number(job.id),
      payout: payoutPublicRow(cfg, result.payout),
      signature: result.signature,
      explorerUrl: x402ExplorerUrl(cfg, result.signature),
      builderPayUsdc: jobUsdcDisplay(BigInt(intent.builder_pay_raw)),
      feeRetainedUsdc: jobUsdcDisplay(BigInt(intent.platform_fee_raw)),
      note: result.pending
        ? 'The payout was broadcast and is waiting for confirmation. Check /jobs/funding-status.'
        : 'Builder paid from the vault.',
    },
    200,
    cors,
  )
}
async function refundJobFunding(request, env, cors) {
  const s = await requireSession(request, env)
  await ensureJobsTables(env.DB)
  await securityRateLimit(request, env, 'job-refund', 30, 3600)
  const cfg = x402Config(env)
  const b = await readJson(request)
  const jobId = positiveId(b.jobId, 'Valid job required.')
  const snap = await jobEscrowSnapshot(env, cfg, jobId)
  const isManager = s.wallet_address === MANAGER_WALLET
  if (Number(snap.job.employee_id) !== Number(s.employee_id) && !isManager)
    throw httpError(403, 'Only the hirer or a manager can refund funding.')
  if (!isManager && snap.worker && X402_ENGAGED_APPLICATION_STATUSES.includes(String(snap.worker.application_status)))
    throw httpError(409, 'A builder is already engaged on this job. Ask a manager to resolve the escrow.')
  return performRefund(env, cfg, cors, snap, s.employee_id)
}
async function performRefund(env, cfg, cors, snap, initiatedBy) {
  const { job, intent } = snap
  for (const p of snap.payouts) if (p.status === 'sent') await reconcilePayout(env, cfg, p)
  const fresh = await env.DB.prepare(`SELECT funding_status FROM maxi_jobs WHERE id=?`).bind(job.id).first()
  if ((fresh?.funding_status || 'unfunded') !== 'funded')
    throw httpError(
      409,
      `This job cannot be refunded right now (funding status: ${fresh?.funding_status || 'unfunded'}).`,
    )
  if (!intent || intent.status !== 'funded') throw httpError(409, 'No settled funding was found for this job.')
  let payer = intent.payer_wallet
  await requireFinalizedFunding(cfg, intent)
  if (!intent.onchain_verified_at || !isBase58Address(payer)) {
    const deposit = await verifyVaultDeposit(cfg, intent.funding_signature, intent.total_raw, intentMemoTags(intent.id))
    if (deposit.status !== 'verified' || !deposit.payer)
      throw httpError(409, 'The original payer wallet could not be determined yet. Try again shortly.')
    payer = deposit.payer
    await env.DB
      .prepare(
        `UPDATE maxi_job_payment_intents SET payer_wallet=?,onchain_verified_at=COALESCE(onchain_verified_at,?),updated_at=CURRENT_TIMESTAMP WHERE id=?`,
      )
      .bind(payer, new Date().toISOString(), intent.id)
      .run()
  }
  const result = await executeVaultPayout(env, cfg, {
    job,
    intent,
    kind: 'refund',
    toWallet: payer,
    toEmployeeId: intent.employer_employee_id,
    amountRaw: intent.total_raw,
    initiatedBy,
  })
  if (result.payout.status === 'failed') throw httpError(502, `Refund failed: ${result.payout.error}`)
  return json(
    {
      success: true,
      status: result.pending ? 'pending' : 'refunded',
      jobId: Number(job.id),
      payout: payoutPublicRow(cfg, result.payout),
      signature: result.signature,
      explorerUrl: x402ExplorerUrl(cfg, result.signature),
      refundedUsdc: jobUsdcDisplay(BigInt(intent.total_raw)),
    },
    200,
    cors,
  )
}

// ----- manager tools -----
async function adminJobEscrow(request, env, cors) {
  await requireManager(request, env)
  await ensureJobsTables(env.DB)
  const cfg = x402Config(env)
  const jobs = await env.DB
    .prepare(
      `SELECT j.id,j.title,j.status,j.funding_status,j.funded_intent_id,j.updated_at,e.display_name poster FROM maxi_jobs j JOIN employees e ON e.id=j.employee_id WHERE COALESCE(j.funding_status,'unfunded')<>'unfunded' ORDER BY j.updated_at DESC LIMIT 200`,
    )
    .all()
  const intents = await env.DB
    .prepare(
      `SELECT * FROM maxi_job_payment_intents WHERE status IN ('funded','settling','quote_created') ORDER BY created_at DESC LIMIT 200`,
    )
    .all()
  const payouts = await env.DB.prepare(`SELECT * FROM maxi_job_payouts ORDER BY created_at DESC LIMIT 200`).all()
  const events = await env.DB.prepare(`SELECT * FROM maxi_job_escrow_events ORDER BY id DESC LIMIT 100`).all()
  let ledger = null
  let ledgerError = ''
  if (cfg.configured) {
    try {
      const l = await vaultLedger(env, cfg)
      ledger = {
        address: cfg.vaultAddress,
        tokenAccount: l.tokenAccount,
        solBalance: l.solBalance,
        usdcBalance: l.usdcBalance,
        escrowLiabilitiesUsdc: l.liabilitiesUsdc,
        feesEarnedUsdc: l.feesEarnedUsdc,
        feesSweptUsdc: l.feesSweptUsdc,
        availableToSweepUsdc: l.availableToSweepUsdc,
        feeWallet: cfg.feeWallet || null,
      }
    } catch (error) {
      ledgerError = error?.message || String(error)
    }
  }
  return json(
    {
      success: true,
      network: cfg.network.key,
      mode: cfg.mode,
      ledger,
      ledgerError,
      jobs: (jobs.results || []).map((x) => ({
        id: Number(x.id),
        title: x.title,
        poster: x.poster,
        status: x.status,
        fundingStatus: x.funding_status,
        fundedIntentId: x.funded_intent_id || '',
        updatedAt: x.updated_at,
      })),
      intents: (intents.results || []).map((x) => intentPublicRow(cfg, x)),
      payouts: (payouts.results || []).map((x) => payoutPublicRow(cfg, x)),
      events: (events.results || []).map(eventPublicRow),
    },
    200,
    cors,
  )
}
async function adminResolveJobEscrow(request, env, cors) {
  const manager = await requireManager(request, env)
  await ensureJobsTables(env.DB)
  const cfg = x402Config(env)
  const b = await readJson(request)
  const jobId = positiveId(b.jobId, 'Valid job required.')
  const action = ['release', 'refund'].includes(String(b.action)) ? String(b.action) : ''
  if (!action) throw httpError(400, 'Choose release or refund.')
  const snap = await jobEscrowSnapshot(env, cfg, jobId)
  await addActivity(env.DB, manager.employee_id, 'job_escrow', `${action === 'release' ? 'released' : 'refunded'} escrow for job #${jobId} as manager.`)
  await logEscrowEvent(env, { jobId, intentId: snap.intent?.id || '', event: `manager_${action}`, actor: manager.employee_id })
  return action === 'release'
    ? performRelease(env, cfg, cors, snap, manager.employee_id)
    : performRefund(env, cfg, cors, snap, manager.employee_id)
}
async function adminSweepFees(request, env, cors) {
  const manager = await requireManager(request, env)
  await ensureJobsTables(env.DB)
  const cfg = x402Config(env)
  if (!cfg.configured) throw httpError(503, 'x402 escrow is not configured.')
  const b = await readJson(request)
  const ledger = await vaultLedger(env, cfg)
  const toWallet = cleanWallet(b.toWallet || cfg.feeWallet || manager.wallet_address)
  const amountRaw = b.amountUsdc !== undefined && b.amountUsdc !== '' ? jobUsdcRaw(String(b.amountUsdc)) : ledger.availableRaw
  if (amountRaw <= 0n) throw httpError(400, 'Nothing is available to sweep right now.')
  if (amountRaw > ledger.availableRaw)
    throw httpError(
      400,
      `Only ${ledger.availableToSweepUsdc} USDC is free to sweep; the rest is escrow owed to funded jobs.`,
    )
  const result = await executeVaultPayout(env, cfg, {
    job: null,
    intent: null,
    kind: 'sweep',
    toWallet,
    toEmployeeId: manager.employee_id,
    amountRaw,
    initiatedBy: manager.employee_id,
  })
  if (result.payout.status === 'failed') throw httpError(502, `Sweep failed: ${result.payout.error}`)
  return json(
    {
      success: true,
      status: result.pending ? 'pending' : 'swept',
      toWallet,
      amountUsdc: jobUsdcDisplay(amountRaw),
      signature: result.signature,
      explorerUrl: x402ExplorerUrl(cfg, result.signature),
      payout: payoutPublicRow(cfg, result.payout),
    },
    200,
    cors,
  )
}

// ----- reconciliation (Cron Trigger `scheduled` handler, or POST /admin/jobs/escrow/reconcile) -----
async function reconcileEscrow(env, trigger = 'cron') {
  requireDb(env)
  await ensureJobsTables(env.DB)
  const cfg = x402Config(env)
  const summary = {
    trigger,
    network: cfg.network.key,
    payoutsChecked: 0,
    payoutsFinalized: 0,
    payoutsFailed: 0,
    settlementsRecovered: 0,
    settlementsReverted: 0,
    depositsVerified: 0,
    quotesExpired: 0,
    alerts: [],
  }
  if (!cfg.configured) {
    summary.skipped = 'x402 not configured'
    return summary
  }
  const sent = await env.DB.prepare(`SELECT * FROM maxi_job_payouts WHERE status='sent' ORDER BY id ASC LIMIT 50`).all()
  for (const p of sent.results || []) {
    try {
      const r = await reconcilePayout(env, cfg, p)
      summary.payoutsChecked++
      if (r.status === 'confirmed') summary.payoutsFinalized++
      else if (r.status === 'failed') summary.payoutsFailed++
    } catch (error) {
      summary.alerts.push(`payout ${p.id}: ${error?.message || error}`)
    }
  }
  const stuckPending = await env.DB
    .prepare(`SELECT * FROM maxi_job_payouts WHERE status='pending' AND created_at < datetime('now','-10 minutes') LIMIT 50`)
    .all()
  for (const p of stuckPending.results || []) {
    await holdForReview(env,p)
    summary.alerts.push('Review payment '+p.id)
  }
  const settling = await env.DB
    .prepare(
      `SELECT i.*,j.title job_title,j.employee_id poster_id,j.funding_status job_funding_status FROM maxi_job_payment_intents i JOIN maxi_jobs j ON j.id=i.job_id WHERE i.status='settling' AND i.updated_at < datetime('now','-15 seconds') LIMIT 20`,
    )
    .all()
  for (const intent of settling.results || []) {
    const outcome = await recoverStuckSettlement(env, cfg, intent)
    if (outcome === 'recovered') summary.settlementsRecovered++
    else if (outcome === 'reverted') summary.settlementsReverted++
  }
  const openQuotes = await env.DB
    .prepare(
      `SELECT i.*,j.title job_title,j.funding_status job_funding_status FROM maxi_job_payment_intents i JOIN maxi_jobs j ON j.id=i.job_id WHERE i.status IN ('quote_created','expired') AND COALESCE(j.funding_status,'unfunded')='unfunded' AND i.created_at > datetime('now','-1 day') ORDER BY i.created_at DESC LIMIT 20`,
    )
    .all()
  summary.directDepositsRecovered = 0
  for (const intent of openQuotes.results || []) {
    if ((await recoverDirectDeposit(env, cfg, intent)) === 'recovered') summary.directDepositsRecovered++
  }
  const unverified = await env.DB
    .prepare(
      `SELECT * FROM maxi_job_payment_intents WHERE status='funded' AND onchain_verified_at IS NULL AND funding_signature<>'' ORDER BY updated_at ASC LIMIT 20`,
    )
    .all()
  for (const intent of unverified.results || []) {
    try {
      const deposit = await verifyVaultDeposit(cfg, intent.funding_signature, intent.total_raw, intentMemoTags(intent.id))
      if (deposit.status === 'verified') {
        await env.DB
          .prepare(
            `UPDATE maxi_job_payment_intents SET onchain_verified_at=?,payer_wallet=CASE WHEN payer_wallet='' THEN ? ELSE payer_wallet END,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
          )
          .bind(new Date().toISOString(), deposit.payer || '', intent.id)
          .run()
        summary.depositsVerified++
      } else if (
        (deposit.status === 'mismatch' || deposit.status === 'failed' || deposit.status === 'memo_mismatch') &&
        Date.now() - parseDbTime(intent.settled_at || intent.updated_at) > 15 * 60 * 1000 &&
        !(await lastEventAt(env, 'deposit_alert', intent.id))
      ) {
        await logEscrowEvent(env, { jobId: intent.job_id, intentId: intent.id, event: 'deposit_alert', detail: deposit })
        summary.alerts.push(`intent ${intent.id}: deposit ${deposit.status}`)
        await notifyManager(
          env,
          `MAXI FRIENDS · Funding for job #${intent.job_id} needs a look`,
          `<p>The facilitator reported job #${intent.job_id} as settled, but the on-chain check says <strong>${escapeHtml(deposit.status)}</strong> (received ${jobUsdcDisplay(BigInt(deposit.received || 0))} USDC of ${jobUsdcDisplay(BigInt(intent.total_raw))}).</p><p>Signature: ${escapeHtml(intent.funding_signature)}</p><p>Payouts for this job are blocked until it verifies. Review it in the manager escrow tools.</p>`,
        )
      }
    } catch (error) {
      summary.alerts.push(`intent ${intent.id}: ${error?.message || error}`)
    }
  }
  const expired = await env.DB
    .prepare(`UPDATE maxi_job_payment_intents SET status='expired',updated_at=CURRENT_TIMESTAMP WHERE status='quote_created' AND expires_at IS NOT NULL AND expires_at < ?`)
    .bind(new Date().toISOString())
    .run()
  summary.quotesExpired = Number(expired.meta?.changes || 0)
  try {
    const sol = await x402Rpc(cfg, 'getBalance', [cfg.vaultAddress, { commitment: 'confirmed' }])
    const balance = Number(sol?.value || 0) / 1e9
    summary.vaultSol = balance
    if (balance < cfg.minVaultSol && Date.now() - (await lastEventAt(env, 'alert_low_sol')) > 6 * 60 * 60 * 1000) {
      await logEscrowEvent(env, { event: 'alert_low_sol', detail: { balance, minimum: cfg.minVaultSol } })
      summary.alerts.push(`vault SOL low: ${balance}`)
      await notifyManager(
        env,
        'MAXI FRIENDS · Job vault is low on SOL',
        `<p>The job vault ${escapeHtml(cfg.vaultAddress)} holds ${balance} SOL; payouts need network fees (minimum ${cfg.minVaultSol} SOL). Send it some SOL.</p>`,
      )
    }
  } catch (error) {
    summary.alerts.push(`vault balance: ${error?.message || error}`)
  }
  await logEscrowEvent(env, { event: 'reconcile', detail: summary })
  return summary
}
async function adminReconcileEscrow(request, env, cors) {
  await requireManager(request, env)
  const summary = await reconcileEscrow(env, 'manual')
  return json({ success: true, summary }, 200, cors)
}

// =====================================================================================================================
// ===== ORE (v0.10.0): the stORE Stash, legacy bonus history and the ORE Staker badge ==========================
// =====================================================================================================================
// Optional and switched off unless ORE_ENABLED=1 (mainnet only). ORE is a third-party protocol by Regolith Labs; stORE
// is its liquid staking token (regolith-labs/ore-lst), which earns a share of ORE protocol revenue.
//
// - Maxi Friends never holds anyone's ORE or stORE and never signs for anyone. Every action is ONE transaction that the
//   user's own wallet signs. The Worker only builds it (a Jupiter route, plus ORE's own stORE program for the Stash),
//   simulates it on mainnet before the wallet opens, relays the signed bytes and reads the result back from the chain.
// - USDC job payments, refunds, payouts and the vault are untouched: nothing here reads or moves vault funds.
// - Stash: USDC -> ORE (Jupiter) -> stORE minted by ORE's stORE program (Wrap), in one atomic transaction. If that
//   route does not fit in one transaction or cannot be simulated, the Stash falls back to a direct Jupiter USDC -> stORE
//   route. Withdraw: stORE -> USDC (Jupiter). Unwrap: stORE -> ORE (ORE's stORE program). Bonus: a hirer's USDC -> stORE
//   delivered straight to the paid builder's wallet, only after that job's payout is confirmed.
// - ORE Staker badge: opt-in, shown only while the wallet really holds stORE (or ORE staked directly); re-checked by
//   the cron.
// - Actions are recorded in ore_actions (prepared -> sent -> confirmed | failed | refused | expired) so the app can
//   always tell the user what happened, even after it was closed. See ORE-INTEGRATION.md.
const ORE_MINT = 'oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp'
const ORE_STORE_MINT = 'storenSbvkfzircixnaosc5CbzNZVrHJ6S3EKrS1yqR'
const ORE_DECIMALS = 11
const ORE_PROGRAMS = Object.freeze({
  lst: 'storeD7bEkywTTMrje19WRoyrkEhbhrvyjVnLxWih6a', // stORE program (regolith-labs/ore-lst)
  stake: 'stakecNP3FpiExZPCgZfqRgumVzi6dNqnfrjwXyTgeH', // ORE staking (regolith-labs/ore-stake)
  jupiter: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4', // Jupiter aggregator v6
  lookupTable: 'AddressLookupTab1e1111111111111111111111111',
})
// The stORE vault's program-derived accounts (ore-lst api/src/sdk.rs). Derived from the seeds and checked against
// mainnet on 2026-10-01; the rig re-derives them so a typo can never ship.
const ORE_LST_ACCOUNTS = Object.freeze({
  vault: 'GexGotZVLZdJ7N7w3BgHpKYmPs915pwZoZAqZVkCS8F7',
  vaultTokens: 'HMtLfw8VvYoeDx7WAYALUNQkz6oCBoa1kJwP8NPDRSbt',
  stake: '4apcWHDc5RF2mpu4MDj6aRQ91aH5rZqbmJviBc75jwi8',
  stakeTokens: 'GuAsZMNfo4eTZaxagWxT3Qjpkj7iyy9Jdaj985s5FUJD',
  treasury: 'F3ajpARUkbMnYsrbAmgnsjyp991DVbGYRzfaVXy1Dfvu',
  treasuryTokens: 'BHnZihpszx6e9rmN2ZQkABBUhwQ1AFYUUpjY6yrVzz3h',
  vesting: '8dPF5obsJxPsZeecAFqJbSWPEw9FkR1XGyRSJbry8B21',
})
// ORE's own address lookup table for the stORE accounts above (authority oreUg2dGS6ZsGMrukfu4JK7wpFvJ2sUSsgvBuGQsbot,
// found in ore.com's stORE transactions). Loading those accounts from it keeps a Stash small enough for the best Jupiter
// route. Optional: if it is ever deactivated or closed, transactions are simply built without it.
const ORE_LST_LOOKUP_TABLE = 'DJmb4row5HmbpszwaYetyJKxvFiPs4a3tghKEwMoGJv4'
const ORE_LST_WRAP = 3
const ORE_LST_UNWRAP = 2
const ORE_U64_MAX = (1n << 64n) - 1n
const ORE_ATA_RENT_LAMPORTS = 2039280
const ORE_SIGNATURE_FEE_LAMPORTS = 5000
const ORE_TX_MAX_BYTES = 1232
// Wallets may add their own safety instructions when they sign (Phantom/Solflare Lighthouse assertions): a Stash
// route is chosen to leave about 100 bytes for them.
const ORE_TX_SOFT_BYTES = 1130
const ORE_MAX_COMPUTE_UNITS = 1400000
const ORE_KINDS = ['stash', 'withdraw', 'unwrap', 'bonus']
const ORE_EXIT_KINDS = ['withdraw', 'unwrap']
// Programs a prepared ORE transaction may call at the top level. Anything else Jupiter might return is refused.
const ORE_ALLOWED_PROGRAMS = new Set([
  SOL_PROGRAMS.computeBudget,
  SOL_PROGRAMS.ata,
  SOL_PROGRAMS.token,
  ORE_PROGRAMS.jupiter,
  ORE_PROGRAMS.lst,
])
// Errors caused by the user's wallet or amount: never retried on another route, shown as they are.
const ORE_USER_REASONS = new Set(['insufficient_funds', 'no_sol', 'amount_too_small', 'amount_too_large', 'too_small'])
let oreSchemaReady = false
let oreStatsCache = { at: 0, data: null }
const oreLookupTableCache = new Map()
const oreStakeAddressCache = new Map()

function oreError(status, reasonCode, message, extra = {}) {
  const e = httpError(status, message)
  e.extra = { reasonCode, ...extra }
  return e
}
async function oreFetch(url, init = {}, timeoutMs = 10000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

// ----- configuration -----
function oreConfig(env) {
  const flag = String(env.ORE_ENABLED || '')
    .trim()
    .toLowerCase()
  const requested = ['1', 'true', 'on', 'yes'].includes(flag)
  let cfg = null
  let reason = ''
  try {
    cfg = x402Config(env)
  } catch (error) {
    reason = `ORE needs a valid Solana network setting (${error?.message || error}).`
  }
  const mainnet = cfg?.network?.key === 'solana'
  if (!reason && !requested) reason = 'ORE features are switched off on this server (ORE_ENABLED).'
  if (!reason && !mainnet) reason = 'ORE exists only on Solana mainnet (X402_NETWORK=solana).'
  const num = (value, fallback, min, max) => {
    const n = Number(value)
    return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : fallback
  }
  const usdcRaw = (usdc) => BigInt(Math.round(usdc * 1e6))
  const stashMin = num(env.ORE_STASH_MIN_USDC, 0.5, 0.1, 10000)
  const stashMax = Math.max(stashMin, num(env.ORE_STASH_MAX_USDC, 100, 0.1, 100000))
  const bonusMin = num(env.ORE_BONUS_MIN_USDC, 0.5, 0.1, 10000)
  const bonusMax = Math.max(bonusMin, num(env.ORE_BONUS_MAX_USDC, 25, 0.1, 100000))
  const badgeMinOre = num(env.ORE_BADGE_MIN_ORE, 0.001, 0.000001, 1000000)
  return {
    cfg,
    enabled: requested && mainnet && Boolean(cfg),
    reason,
    stash: { min: stashMin, max: stashMax, minRaw: usdcRaw(stashMin), maxRaw: usdcRaw(stashMax) },
    bonus: { min: bonusMin, max: bonusMax, minRaw: usdcRaw(bonusMin), maxRaw: usdcRaw(bonusMax) },
    slippageBps: Math.round(num(env.ORE_SLIPPAGE_BPS, 100, 10, 300)),
    maxImpactPct: num(env.ORE_MAX_PRICE_IMPACT_PCT, 2, 0.1, 15),
    badgeMinOre,
    badgeMinRaw: BigInt(Math.round(badgeMinOre * 1e11)),
    maxPriorityLamports: Math.round(num(env.ORE_MAX_PRIORITY_LAMPORTS, 50000, 5000, 2000000)),
    jupiterBase: (String(env.ORE_JUPITER_API || '').trim() || 'https://lite-api.jup.ag/swap/v1').replace(/\/+$/, ''),
    jupiterKey: String(env.JUPITER_API_KEY || '').trim(),
    statsBase: (String(env.ORE_STATS_API || '').trim() || 'https://api.ore.com').replace(/\/+$/, ''),
    // ORE_LOOKUP_TABLE: another table address, or "off" to never use ORE's table.
    oreTables: (() => {
      const value = String(env.ORE_LOOKUP_TABLE || '').trim()
      if (value.toLowerCase() === 'off') return []
      return [isBase58Address(value) ? value : ORE_LST_LOOKUP_TABLE]
    })(),
  }
}

// ----- storage -----
async function ensureOreTables(db) {
  if (oreSchemaReady) return
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ore_prefs (employee_id INTEGER PRIMARY KEY,enabled INTEGER NOT NULL DEFAULT 0,show_badge INTEGER NOT NULL DEFAULT 0,badge_verified INTEGER NOT NULL DEFAULT 0,badge_wallet TEXT NOT NULL DEFAULT '',badge_amount_raw TEXT NOT NULL DEFAULT '0',badge_checked_at TEXT,stash_prompt INTEGER NOT NULL DEFAULT 1,intro_seen INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ore_actions (id TEXT PRIMARY KEY,employee_id INTEGER NOT NULL,wallet TEXT NOT NULL,kind TEXT NOT NULL,job_id INTEGER NOT NULL DEFAULT 0,to_employee_id INTEGER,to_wallet TEXT NOT NULL DEFAULT '',in_mint TEXT NOT NULL DEFAULT '',in_raw TEXT NOT NULL DEFAULT '0',out_mint TEXT NOT NULL DEFAULT '',expected_out_raw TEXT NOT NULL DEFAULT '0',min_out_raw TEXT NOT NULL DEFAULT '0',actual_in_raw TEXT NOT NULL DEFAULT '',actual_out_raw TEXT NOT NULL DEFAULT '',route TEXT NOT NULL DEFAULT '',fingerprint TEXT NOT NULL DEFAULT '',blockhash TEXT NOT NULL DEFAULT '',last_valid_block_height INTEGER NOT NULL DEFAULT 0,signature TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'prepared',reason_code TEXT NOT NULL DEFAULT '',error TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,confirmed_at TEXT)`,
    )
    .run()
  await db
    .prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_ore_actions_signature ON ore_actions(signature) WHERE signature<>''`)
    .run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_ore_actions_employee ON ore_actions(employee_id,created_at)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_ore_actions_recipient ON ore_actions(to_employee_id,created_at)`).run()
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_ore_actions_status ON ore_actions(status,updated_at)`).run()
  oreSchemaReady = true
}
async function orePrefs(db, employeeId) {
  const row = await db.prepare(`SELECT * FROM ore_prefs WHERE employee_id=?`).bind(employeeId).first()
  return {
    enabled: Number(row?.enabled || 0) === 1,
    showBadge: Number(row?.show_badge || 0) === 1,
    badgeVerified: Number(row?.badge_verified || 0) === 1,
    badgeHeldOre: oreFormat(BigInt(row?.badge_amount_raw || '0'), ORE_DECIMALS, 6),
    badgeCheckedAt: row?.badge_checked_at || null,
    stashPrompt: row ? Number(row.stash_prompt) === 1 : true,
    introSeen: Number(row?.intro_seen || 0) === 1,
  }
}
async function oreHasHistory(db, employeeId) {
  const row = await db
    .prepare(
      `SELECT 1 x FROM ore_actions WHERE status='confirmed' AND (employee_id=? OR (kind='bonus' AND to_employee_id=?)) LIMIT 1`,
    )
    .bind(employeeId, employeeId)
    .first()
  return Boolean(row)
}
// Badge column for list queries (jobs, applicants, services). ORE off -> a constant, so no ORE table is touched.
async function oreBadgeColumn(env, employeeColumn, alias) {
  let enabled = false
  try {
    enabled = oreConfig(env).enabled
  } catch {
    enabled = false
  }
  if (!enabled || !env.DB) return `0 ${alias}`
  await ensureOreTables(env.DB)
  return `(SELECT COUNT(*) FROM ore_prefs op WHERE op.employee_id=${employeeColumn} AND op.enabled=1 AND op.show_badge=1 AND op.badge_verified=1) ${alias}`
}
// Every ORE route: a signed-in employee and the ORE switch. Withdraw/unwrap (and reading the state) stay open while
// ORE is switched off for anyone who already used it, so a paused feature can never strand someone's stORE.
async function oreGate(request, env, { allowExitOnly = false } = {}) {
  const s = await requireSession(request, env)
  const ocfg = oreConfig(env)
  await ensureOreTables(env.DB)
  if (ocfg.enabled) return { s, ocfg, exitOnly: false }
  if (allowExitOnly && ocfg.cfg && ocfg.cfg.network.key === 'solana' && (await oreHasHistory(env.DB, s.employee_id)))
    return { s, ocfg, exitOnly: true }
  throw oreError(404, 'ore_off', ocfg.reason || 'ORE features are not available.')
}

// ----- amounts -----
function oreParseAmount(value, decimals) {
  const text = String(value ?? '')
    .trim()
    .replace(/,/g, '')
  if (!/^\d{1,15}(\.\d+)?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  const padded = (fraction + '0'.repeat(decimals)).slice(0, decimals)
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || '0')
}
function oreFormat(raw, decimals, maxFraction = decimals) {
  const value = BigInt(raw)
  const negative = value < 0n
  const abs = negative ? -value : value
  const base = 10n ** BigInt(decimals)
  const fraction = (abs % base)
    .toString()
    .padStart(decimals, '0')
    .slice(0, maxFraction)
    .replace(/0+$/, '')
  return `${negative ? '-' : ''}${abs / base}${fraction ? `.${fraction}` : ''}`
}
const oreSol = (lamports) => oreFormat(BigInt(Math.max(0, Math.ceil(Number(lamports) || 0))), 9, 6)
function oreMintInfo(ocfg, mint) {
  if (mint === ORE_MINT) return { symbol: 'ORE', decimals: ORE_DECIMALS }
  if (mint === ORE_STORE_MINT) return { symbol: 'stORE', decimals: ORE_DECIMALS }
  if (mint === ocfg.cfg?.usdcMint) return { symbol: 'USDC', decimals: USDC_DECIMALS }
  return { symbol: '?', decimals: 0 }
}

// ----- chain reads -----
function oreAccountBytes(account) {
  if (!account || !Array.isArray(account.data)) return null
  try {
    return base64Decode(String(account.data[0] || ''))
  } catch {
    return null
  }
}
function oreTokenAmount(account) {
  const data = oreAccountBytes(account)
  if (!data || data.length < 72 || account.owner !== SOL_PROGRAMS.token) return null
  return readU64le(data, 64)
}
function oreMintSupply(account) {
  const data = oreAccountBytes(account)
  if (!data || data.length < 44) return null
  return readU64le(data, 36)
}
// ore-stake `Stake`: 8-byte discriminator, authority (32), balance u64 @40 ... rewards u64 @104 (len 120).
function oreStakeAccount(account) {
  const data = oreAccountBytes(account)
  if (!data || data.length < 112 || account.owner !== ORE_PROGRAMS.stake) return null
  return { authority: base58Encode(data.slice(8, 40)), balance: readU64le(data, 40), rewards: readU64le(data, 104) }
}
async function oreUserStakeAddress(wallet) {
  const cached = oreStakeAddressCache.get(wallet)
  if (cached) return cached
  const pda = await findProgramAddress([utf8Bytes('stake'), base58Decode(wallet)], ORE_PROGRAMS.stake)
  if (oreStakeAddressCache.size > 500) oreStakeAddressCache.clear()
  oreStakeAddressCache.set(wallet, pda.address)
  return pda.address
}
// Solana RPC with two short retries for rate limits and transient failures (every ORE read is safe to repeat).
const ORE_RPC_RETRYABLE = /HTTP (429|5\d\d)|fetch failed|network|timed out|aborted|ECONNRESET|Too many requests/i
async function oreRpcRetrying(cfg, method, params) {
  let lastError = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await x402Rpc(cfg, method, params)
    } catch (error) {
      lastError = error
      if (!ORE_RPC_RETRYABLE.test(String(error?.message || error)) || attempt === 2) break
      await new Promise((resolve) => setTimeout(resolve, attempt ? 1200 : 400))
    }
  }
  throw lastError
}
async function oreRpc(cfg, method, params) {
  try {
    return await oreRpcRetrying(cfg, method, params)
  } catch (error) {
    throw oreError(503, 'rpc_unavailable', `Could not reach Solana just now (${method}). Nothing was sent; try again.`, {
      detail: String(error?.message || error).slice(0, 200),
    })
  }
}
// One RPC call: SOL, USDC, ORE and stORE of the wallet, plus the stORE vault's stake and supply (for the ORE value).
async function oreWalletSnapshot(ocfg, wallet) {
  const cfg = ocfg.cfg
  const [usdcAta, oreAta, storeAta, userStake] = await Promise.all([
    associatedTokenAddress(wallet, cfg.usdcMint),
    associatedTokenAddress(wallet, ORE_MINT),
    associatedTokenAddress(wallet, ORE_STORE_MINT),
    oreUserStakeAddress(wallet),
  ])
  const keys = [wallet, usdcAta, oreAta, storeAta, ORE_LST_ACCOUNTS.stake, ORE_STORE_MINT, userStake]
  const res = await oreRpc(cfg, 'getMultipleAccounts', [keys, { encoding: 'base64', commitment: 'confirmed' }])
  const v = res?.value || []
  const vaultStake = oreStakeAccount(v[4])
  const own = oreStakeAccount(v[6])
  return {
    wallet,
    usdcAta,
    oreAta,
    storeAta,
    lamports: Number(v[0]?.lamports || 0),
    usdcAtaExists: Boolean(v[1]),
    usdcRaw: oreTokenAmount(v[1]) ?? 0n,
    oreAtaExists: Boolean(v[2]),
    oreRaw: oreTokenAmount(v[2]) ?? 0n,
    storeAtaExists: Boolean(v[3]),
    storeRaw: oreTokenAmount(v[3]) ?? 0n,
    vaultStakeRaw: vaultStake?.balance ?? 0n,
    storeSupplyRaw: oreMintSupply(v[5]) ?? 0n,
    stakedRaw: own && own.authority === wallet ? own.balance + own.rewards : 0n,
  }
}
// stORE -> ORE at the vault's current rate (excludes yield not yet compounded, so it never overstates).
function oreStoreAsOre(storeRaw, snap) {
  if (!snap.storeSupplyRaw || !snap.vaultStakeRaw) return storeRaw
  return (storeRaw * snap.vaultStakeRaw) / snap.storeSupplyRaw
}
function oreRate(snap) {
  if (!snap.storeSupplyRaw || !snap.vaultStakeRaw) return null
  return Number((snap.vaultStakeRaw * 1000000000n) / snap.storeSupplyRaw) / 1e9
}
// Live ORE price and staking APY from ORE's public API (api.ore.com, same source as ore.com). Cached 5 minutes;
// informational only, so an outage never blocks an action.
async function oreStats(ocfg) {
  const now = Date.now()
  if (oreStatsCache.data && now - oreStatsCache.at < 5 * 60 * 1000) return oreStatsCache.data
  try {
    const r = await oreFetch(`${ocfg.statsBase}/stats/history`, { headers: { Accept: 'application/json' } }, 6000)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const d = await r.json()
    const last = Array.isArray(d?.snapshots) ? d.snapshots[d.snapshots.length - 1] : null
    const price = Number(last?.price)
    if (!last || !Number.isFinite(price) || price <= 0) throw new Error('no snapshot')
    const apy = Number(last.staking_apy)
    const data = {
      priceUsd: Math.round(price * 100) / 100,
      apyPct: Number.isFinite(apy) && apy > 0 && apy < 1000 ? Math.round(apy * 10) / 10 : null,
      holders: Number(last.holders) || null,
      at: String(last.ts || ''),
      source: 'api.ore.com',
    }
    oreStatsCache = { at: now, data }
    return data
  } catch {
    if (oreStatsCache.data && now - oreStatsCache.at < 60 * 60 * 1000) return oreStatsCache.data
    return null
  }
}

// ----- Jupiter -----
async function oreJupiter(ocfg, path, { query, body } = {}) {
  const url = `${ocfg.jupiterBase}${path}${query ? `?${new URLSearchParams(query)}` : ''}`
  const headers = { Accept: 'application/json' }
  if (body) headers['Content-Type'] = 'application/json'
  if (ocfg.jupiterKey) headers['x-api-key'] = ocfg.jupiterKey
  let r
  try {
    r = await oreFetch(
      url,
      { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined },
      12000,
    )
  } catch {
    throw oreError(503, 'swap_unavailable', 'The swap route service (Jupiter) did not answer. Nothing was sent; try again in a minute.')
  }
  const data = await r.json().catch(() => null)
  if (r.status === 429)
    throw oreError(503, 'swap_busy', 'The swap route service (Jupiter) is busy. Nothing was sent; try again in a minute.')
  if (!r.ok || !data || data.error || data.errorCode) {
    const code = `${data?.errorCode || ''} ${data?.error || ''}`.trim()
    if (/COULD_NOT_FIND|NO_ROUTE|ROUTE_NOT_FOUND|no route/i.test(code))
      throw oreError(409, 'no_route', 'No swap route is available for this amount right now. Nothing was sent; try another amount or try again later.')
    if (/CANNOT_COMPUTE|TOO_SMALL|amount/i.test(code))
      throw oreError(400, 'amount_too_small', 'This amount is too small to route. Nothing was sent; try a slightly larger amount.')
    if (/NOT_TRADABLE|TOKEN_NOT/i.test(code))
      throw oreError(409, 'no_route', 'This token cannot be traded right now. Nothing was sent; try again later.')
    throw oreError(502, 'swap_unavailable', `The swap route service refused the request (${(code || `HTTP ${r.status}`).slice(0, 120)}). Nothing was sent.`)
  }
  return data
}
async function oreQuote(ocfg, inputMint, outputMint, amountRaw, maxAccounts = 0) {
  const query = {
    inputMint,
    outputMint,
    amount: amountRaw.toString(),
    slippageBps: String(ocfg.slippageBps),
    swapMode: 'ExactIn',
    restrictIntermediateTokens: 'true',
  }
  if (maxAccounts) query.maxAccounts = String(maxAccounts)
  const q = await oreJupiter(ocfg, '/quote', { query })
  const out = BigInt(String(q?.outAmount || '0'))
  const min = BigInt(String(q?.otherAmountThreshold || '0'))
  if (
    q?.inputMint !== inputMint ||
    q?.outputMint !== outputMint ||
    String(q?.inAmount) !== amountRaw.toString() ||
    (q?.swapMode && q.swapMode !== 'ExactIn') ||
    out <= 0n ||
    min <= 0n ||
    min > out
  )
    throw oreError(502, 'swap_unavailable', 'The swap route came back incomplete. Nothing was sent; try again.')
  // Jupiter reports the impact as a fraction (0.0366 = 3.66%).
  const impactPct = Math.abs(Number(q.priceImpactPct || 0)) * 100
  if (!Number.isFinite(impactPct) || impactPct > ocfg.maxImpactPct)
    throw oreError(
      409,
      'price_impact',
      `This amount would move the market price by about ${impactPct.toFixed(2)}% (the limit is ${ocfg.maxImpactPct}%). Nothing was sent; try a smaller amount.`,
    )
  return { quote: q, outRaw: out, minRaw: min, impactPct }
}
function oreFromJupiterIx(ix) {
  if (!ix || !ix.programId) return null
  return {
    programId: String(ix.programId),
    keys: (ix.accounts || []).map((a) => ({
      pubkey: String(a.pubkey),
      isSigner: Boolean(a.isSigner),
      isWritable: Boolean(a.isWritable),
    })),
    data: base64Decode(String(ix.data || '')),
  }
}
// Jupiter's swap instructions for this wallet, checked: only allowed programs, and the user is the only signer.
async function oreSwapInstructions(ocfg, quote, wallet, extra = {}) {
  const ix = await oreJupiter(ocfg, '/swap-instructions', {
    body: {
      quoteResponse: quote,
      userPublicKey: wallet,
      wrapAndUnwrapSol: false,
      dynamicComputeUnitLimit: false,
      ...extra,
    },
  })
  const list = [
    ...(ix.setupInstructions || []),
    ix.swapInstruction,
    ...(ix.cleanupInstruction ? [ix.cleanupInstruction] : []),
    ...(ix.otherInstructions || []),
  ].map(oreFromJupiterIx)
  if (!ix.swapInstruction || list.some((i) => !i))
    throw oreError(502, 'swap_unavailable', 'The swap route came back incomplete. Nothing was sent; try again.')
  for (const i of list) {
    if (!ORE_ALLOWED_PROGRAMS.has(i.programId))
      throw oreError(502, 'swap_unavailable', `The swap route used an unexpected program (${i.programId.slice(0, 8)}…). Nothing was sent.`)
    if (i.keys.some((k) => k.isSigner && k.pubkey !== wallet))
      throw oreError(502, 'swap_unavailable', 'The swap route asked for an extra signer. Nothing was sent.')
  }
  // Jupiter's suggested priority price (micro-lamports per compute unit), if it sent one.
  let suggestedPrice = 0
  for (const cb of ix.computeBudgetInstructions || []) {
    const data = base64Decode(String(cb.data || ''))
    if (data[0] === 3 && data.length >= 9) suggestedPrice = Number(readU64le(data, 1))
  }
  return { instructions: list, lookupTableAddresses: (ix.addressLookupTableAddresses || []).map(String), suggestedPrice }
}

// ----- transaction building -----
function oreLstInstruction(discriminator, wallet, amountRaw, snap) {
  const w = (pubkey) => ({ pubkey, isSigner: false, isWritable: true })
  const r = (pubkey) => ({ pubkey, isSigner: false, isWritable: false })
  return {
    programId: ORE_PROGRAMS.lst,
    // Account order of ore-lst sdk.rs wrap()/unwrap(): signer, payer, sender ORE, sender stORE, ORE mint, stORE mint,
    // stake, stake tokens, treasury, treasury tokens, vault, vault tokens, vesting, system, token, ATA, ore-stake.
    keys: [
      { pubkey: wallet, isSigner: true, isWritable: true },
      { pubkey: wallet, isSigner: true, isWritable: true },
      w(snap.oreAta),
      w(snap.storeAta),
      w(ORE_MINT),
      w(ORE_STORE_MINT),
      w(ORE_LST_ACCOUNTS.stake),
      w(ORE_LST_ACCOUNTS.stakeTokens),
      w(ORE_LST_ACCOUNTS.treasury),
      w(ORE_LST_ACCOUNTS.treasuryTokens),
      w(ORE_LST_ACCOUNTS.vault),
      w(ORE_LST_ACCOUNTS.vaultTokens),
      w(ORE_LST_ACCOUNTS.vesting),
      r(SOL_PROGRAMS.system),
      r(SOL_PROGRAMS.token),
      r(SOL_PROGRAMS.ata),
      r(ORE_PROGRAMS.stake),
    ],
    data: concatBytes(Uint8Array.of(discriminator), u64le(amountRaw)),
  }
}
function ixCloseTokenAccount(account, destination, owner) {
  return {
    programId: SOL_PROGRAMS.token,
    keys: [
      { pubkey: account, isSigner: false, isWritable: true },
      { pubkey: destination, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: false },
    ],
    data: Uint8Array.of(9),
  }
}
function oreKeyBytes(key) {
  const bytes = base58Decode(key)
  if (bytes.length !== 32) throw new Error(`not a 32-byte account: ${key}`)
  return bytes
}
// Versioned (v0) message with address lookup tables, built like Solana's MessageV0::try_compile: the payer, signers
// and invoked programs stay static; any other account found in a lookup table is loaded from it.
function oreCompileV0({ feePayer, recentBlockhash, instructions, lookupTables = [] }) {
  const metas = new Map()
  const upsert = (pubkey, signer, writable, invoked) => {
    const m = metas.get(pubkey) || { signer: false, writable: false, invoked: false }
    m.signer = m.signer || signer
    m.writable = m.writable || writable
    m.invoked = m.invoked || invoked
    metas.set(pubkey, m)
  }
  upsert(feePayer, true, true, false)
  for (const ix of instructions) {
    upsert(ix.programId, false, false, true)
    for (const k of ix.keys) upsert(k.pubkey, k.isSigner, k.isWritable, false)
  }
  const loaded = new Set()
  const lookups = []
  for (const table of lookupTables) {
    const position = new Map()
    table.addresses.forEach((a, i) => {
      if (i < 256 && !position.has(a)) position.set(a, i)
    })
    const writable = []
    const readonly = []
    for (const [key, m] of metas) {
      if (key === feePayer || m.signer || m.invoked || loaded.has(key) || !position.has(key)) continue
      ;(m.writable ? writable : readonly).push(key)
      loaded.add(key)
    }
    if (writable.length || readonly.length) lookups.push({ table: table.address, position, writable, readonly })
  }
  const rank = (key, m) => (key === feePayer ? -1 : (m.signer ? 0 : 2) + (m.writable ? 0 : 1))
  const statics = [...metas.entries()].filter(([key]) => !loaded.has(key))
  statics.sort((a, b) => rank(a[0], a[1]) - rank(b[0], b[1]))
  const staticKeys = statics.map(([key]) => key)
  const numSigners = statics.filter(([, m]) => m.signer).length
  const numReadonlySigned = statics.filter(([, m]) => m.signer && !m.writable).length
  const numReadonlyUnsigned = statics.filter(([, m]) => !m.signer && !m.writable).length
  const index = new Map(staticKeys.map((key, i) => [key, i]))
  let next = staticKeys.length
  for (const l of lookups) for (const key of l.writable) index.set(key, next++)
  for (const l of lookups) for (const key of l.readonly) index.set(key, next++)
  if (next > 256) throw new Error('too many accounts for one transaction')
  const parts = [
    Uint8Array.of(0x80, numSigners, numReadonlySigned, numReadonlyUnsigned),
    compactU16(staticKeys.length),
    ...staticKeys.map(oreKeyBytes),
    oreKeyBytes(recentBlockhash),
    compactU16(instructions.length),
  ]
  for (const ix of instructions) {
    parts.push(
      Uint8Array.of(index.get(ix.programId)),
      compactU16(ix.keys.length),
      Uint8Array.from(ix.keys.map((k) => index.get(k.pubkey))),
      compactU16(ix.data.length),
      ix.data,
    )
  }
  parts.push(compactU16(lookups.length))
  for (const l of lookups)
    parts.push(
      oreKeyBytes(l.table),
      compactU16(l.writable.length),
      Uint8Array.from(l.writable.map((key) => l.position.get(key))),
      compactU16(l.readonly.length),
      Uint8Array.from(l.readonly.map((key) => l.position.get(key))),
    )
  return { message: concatBytes(...parts), numSigners, staticKeys }
}
// What the user agreed to: every instruction except compute-budget settings and wallet safety assertions (Lighthouse),
// which wallets may add or adjust when they sign. A signed transaction must match its prepared action exactly here.
function oreFingerprint(instructions) {
  return JSON.stringify(
    instructions
      .filter((ix) => ix.programId !== SOL_PROGRAMS.computeBudget && ix.programId !== LIGHTHOUSE_PROGRAM)
      .map((ix) => [ix.programId, bytesToBase64(ix.data)]),
  )
}
function oreUnsignedWire(compiled) {
  return concatBytes(compactU16(compiled.numSigners), new Uint8Array(64 * compiled.numSigners), compiled.message)
}
async function oreLookupTables(cfg, addresses, { optional = false } = {}) {
  const now = Date.now()
  const unique = [...new Set(addresses)]
  const missing = unique.filter((a) => {
    const c = oreLookupTableCache.get(a)
    return !c || now - c.at > 30 * 60 * 1000
  })
  if (missing.length) {
    const res = await oreRpc(cfg, 'getMultipleAccounts', [missing, { encoding: 'base64', commitment: 'confirmed' }])
    ;(res?.value || []).forEach((account, i) => {
      const data = oreAccountBytes(account)
      if (!data || account.owner !== ORE_PROGRAMS.lookupTable || data.length < 56 || (data.length - 56) % 32) return
      // A deactivated table (deactivation slot != u64::MAX) is on its way to being closed: never build on it.
      if (readU64le(data, 4) !== ORE_U64_MAX) return
      const list = []
      for (let o = 56; o < data.length; o += 32) list.push(base58Encode(data.slice(o, o + 32)))
      oreLookupTableCache.set(missing[i], { at: now, addresses: list })
    })
    if (oreLookupTableCache.size > 300) oreLookupTableCache.clear()
  }
  const tables = []
  for (const address of unique) {
    const cached = oreLookupTableCache.get(address)
    if (cached) tables.push({ address, addresses: cached.addresses })
    else if (!optional)
      throw oreError(503, 'rpc_unavailable', 'Could not load the swap route from Solana. Nothing was sent; try again.')
  }
  return tables
}
async function oreSimulate(cfg, wire, watch = []) {
  const options = { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' }
  if (watch.length) options.accounts = { encoding: 'base64', addresses: watch }
  try {
    const result = await oreRpcRetrying(cfg, 'simulateTransaction', [bytesToBase64(wire), options])
    return result?.value || { err: 'no simulation result', logs: [] }
  } catch (error) {
    throw oreError(503, 'rpc_unavailable', 'Could not check this transaction with Solana. Nothing was sent; try again.', {
      detail: String(error?.message || error).slice(0, 200),
    })
  }
}
// Reads a failure from Solana (simulation, preflight or a landed transaction) as a reason code and plain words.
function oreFailureReason(kind, err, logs) {
  const lines = Array.isArray(logs) ? logs.map(String) : []
  const failedLine = [...lines].reverse().find((l) => / failed: /.test(l)) || ''
  const match = failedLine.match(/^Program (\S+) failed: (.*)$/)
  const program = match?.[1] || ''
  const detail = (match?.[2] || '').trim()
  const all = `${typeof err === 'string' ? err : JSON.stringify(err ?? '')} ${lines.join(' ')}`
  const spends = kind === 'stash' || kind === 'bonus' ? 'USDC' : 'stORE'
  if (/insufficient lamports|InsufficientFundsForRent|InsufficientFundsForFee|no record of a prior credit|AccountNotFound/i.test(all))
    return ['no_sol', 'Your wallet needs a little more SOL for the Solana network fee (and, the first time, a token account deposit). Add some SOL and try again.']
  if (program === ORE_PROGRAMS.jupiter && /0x1771|slippage/i.test(detail))
    return ['price_moved', 'The price moved more than the allowed slippage while this was being approved. Try again for a fresh price.']
  if ((program === SOL_PROGRAMS.token && /0x1$|0x1\b/.test(detail)) || /insufficient funds/i.test(all))
    return ['insufficient_funds', `Your wallet does not hold enough ${spends} for this.`]
  if (program === ORE_PROGRAMS.lst && /0x0\b/.test(detail))
    return ['too_small', 'This amount is too small for the stORE program. Try a slightly larger amount.']
  if (program === ORE_PROGRAMS.stake)
    return ['ore_unavailable', `ORE staking refused this right now (${detail.slice(0, 80) || 'unknown'}). Try again later.`]
  if (/Blockhash not found|BlockhashNotFound|block height exceeded/i.test(all))
    return ['expired', 'It took too long to reach Solana, so it expired.']
  if (/signature verification|SignatureFailure/i.test(all))
    return ['bad_signature', "The wallet's signature did not verify. Try again; if it repeats, share the WALLET LOG."]
  if (/exceeded CUs meter|ComputationalBudgetExceeded|exceeded maximum compute/i.test(all))
    return ['compute', 'Solana ran out of compute for this route. Try again; a new route is chosen each time.']
  if (/non-native account can only be closed if its balance is zero/i.test(all))
    return ['balance_changed', 'Your balance changed while this was being prepared. Try again.']
  return ['failed', `Solana refused it (${(detail || String(typeof err === 'string' ? err : JSON.stringify(err ?? ''))).slice(0, 140)}).`]
}
// Simulates with the maximum compute budget, sizes the real budget from what it used (+20%), then builds the final
// transaction on a fresh blockhash. The transaction is never handed to the wallet unless Solana accepted the
// simulation.
async function oreBuildTransaction(
  ocfg,
  { kind, wallet, instructionsFor, lookupTableAddresses = [], watch = [], suggestedPrice = 0, softLimit = false },
) {
  const cfg = ocfg.cfg
  const tables = lookupTableAddresses.length ? await oreLookupTables(cfg, lookupTableAddresses) : []
  if (ocfg.oreTables.length)
    tables.push(...(await oreLookupTables(cfg, ocfg.oreTables, { optional: true }).catch(() => [])))
  const placeholder = base58Encode(new Uint8Array(32).fill(7))
  const draftCompiled = oreCompileV0({
    feePayer: wallet,
    recentBlockhash: placeholder,
    instructions: instructionsFor(ORE_MAX_COMPUTE_UNITS, 1),
    lookupTables: tables,
  })
  const draft = oreUnsignedWire(draftCompiled)
  if (draft.length > (softLimit ? ORE_TX_SOFT_BYTES : ORE_TX_MAX_BYTES)) return { tooLarge: true, size: draft.length }
  const sim = await oreSimulate(cfg, draft, watch)
  if (sim.err) {
    const [reasonCode, message] = oreFailureReason(kind, sim.err, sim.logs)
    return { simFailed: true, reasonCode, message, logs: (sim.logs || []).slice(-8) }
  }
  const units = Number(sim.unitsConsumed || 0)
  // A few random extra compute units make every prepared transaction unique: two identical actions prepared in the
  // same second would otherwise be the same transaction (same signature) and could never be told apart.
  const jitter = crypto.getRandomValues(new Uint32Array(1))[0] % 10000
  const limit = Math.min(ORE_MAX_COMPUTE_UNITS, Math.max(60000, Math.ceil(units * 1.2) + 10000 + jitter))
  // Priority price: Jupiter's suggestion (or the recent network fee), capped so the whole priority fee stays below
  // ORE_MAX_PRIORITY_LAMPORTS.
  let price = suggestedPrice
  if (!price) price = await estimatePriorityFee(cfg, watch.concat([ORE_LST_ACCOUNTS.vault]), 1000, 2000000)
  const cap = Math.floor((ocfg.maxPriorityLamports * 1000000) / limit)
  price = Math.max(1, Math.min(Math.floor(price) || 1, cap))
  const latest = await oreRpc(cfg, 'getLatestBlockhash', [{ commitment: 'confirmed' }])
  const blockhash = latest?.value?.blockhash
  const lastValidBlockHeight = Number(latest?.value?.lastValidBlockHeight || 0)
  if (!blockhash || !lastValidBlockHeight)
    throw oreError(503, 'rpc_unavailable', 'Could not get a fresh Solana blockhash. Nothing was sent; try again.')
  const instructions = instructionsFor(limit, price)
  const compiled = oreCompileV0({ feePayer: wallet, recentBlockhash: blockhash, instructions, lookupTables: tables })
  const wire = oreUnsignedWire(compiled)
  if (wire.length > ORE_TX_MAX_BYTES) return { tooLarge: true, size: wire.length }
  return {
    wire,
    fingerprint: oreFingerprint(instructions),
    sim,
    units,
    limit,
    price,
    blockhash,
    lastValidBlockHeight,
    feeLamports: ORE_SIGNATURE_FEE_LAMPORTS + Math.ceil((limit * price) / 1000000),
  }
}
function oreSimTokenAmount(sim, i) {
  const account = sim?.accounts?.[i]
  if (!account) return 0n
  return oreTokenAmount(account) ?? 0n
}
function oreNeedSol(ocfg, snap, newAccounts) {
  const need = ORE_SIGNATURE_FEE_LAMPORTS + ocfg.maxPriorityLamports + newAccounts * ORE_ATA_RENT_LAMPORTS
  if (snap.lamports >= need) return
  throw oreError(
    402,
    'no_sol',
    `This needs about ${oreSol(need)} SOL in your wallet for Solana fees${newAccounts ? ' and a one-time token account deposit (refundable)' : ''}; your wallet holds ${oreSol(snap.lamports)} SOL. Add a little SOL and try again. Nothing was sent.`,
    { needLamports: need, haveLamports: snap.lamports },
  )
}
function oreUsdcAmount(ocfg, value, limits, label) {
  const raw = oreParseAmount(value, USDC_DECIMALS)
  if (raw === null || raw <= 0n) throw oreError(400, 'bad_amount', `Enter the USDC amount to ${label}.`)
  if (raw < limits.minRaw) throw oreError(400, 'amount_too_small', `The smallest amount is ${limits.min} USDC.`)
  if (raw > limits.maxRaw)
    throw oreError(400, 'amount_too_large', `During the beta the most you can ${label} at once is ${limits.max} USDC.`)
  return raw
}
function oreStoreAmount(value, snap) {
  if (String(value ?? '').trim().toLowerCase() === 'max') {
    if (snap.storeRaw <= 0n) throw oreError(402, 'insufficient_funds', 'This wallet holds no stORE. Nothing was sent.')
    return snap.storeRaw
  }
  const raw = oreParseAmount(value, ORE_DECIMALS)
  if (raw === null || raw <= 0n) throw oreError(400, 'bad_amount', 'Enter the stORE amount.')
  if (raw > snap.storeRaw)
    throw oreError(402, 'insufficient_funds', `This wallet holds ${oreFormat(snap.storeRaw, ORE_DECIMALS)} stORE. Nothing was sent.`)
  return raw
}
function oreCuIxs(limit, price) {
  return [ixComputeUnitLimit(limit), ixComputeUnitPrice(price)]
}

// Stash: USDC -> stORE in the user's own wallet. Preferred route: USDC -> ORE through Jupiter, then ORE's stORE program
// (Wrap) stakes it and mints fresh stORE at the vault's rate, all in one atomic transaction. The ORE account it passes
// through is closed again when this transaction created it (its deposit comes straight back). Fallback route: Jupiter
// USDC -> stORE. Either way the USDC leaves only if the stORE arrives (one transaction).
async function oreBuildStash(ocfg, snap, body) {
  const cfg = ocfg.cfg
  const amountRaw = oreUsdcAmount(ocfg, body.amount, ocfg.stash, 'stash')
  if (snap.usdcRaw < amountRaw)
    throw oreError(402, 'insufficient_funds', `Your wallet holds ${oreFormat(snap.usdcRaw, USDC_DECIMALS)} USDC. Nothing was sent.`)
  oreNeedSol(ocfg, snap, (snap.storeAtaExists ? 0 : 1) + (snap.oreAtaExists ? 0 : 1))
  let primaryProblem = ''
  // Wrap everything only when the wallet held no ORE before: then the ORE balance is exactly what this swap bought.
  // A wallet that already holds ORE wraps the guaranteed minimum, so its own ORE is never touched.
  const wrapAll = !snap.oreAtaExists || snap.oreRaw === 0n
  const closeOre = !snap.oreAtaExists
  // Swap + Wrap must fit in ONE transaction (1232 bytes). A route with fewer accounts makes a smaller transaction, so
  // step down until it fits; the direct stORE route is the last resort.
  for (const maxAccounts of [40, 30, 22]) {
    try {
      const q = await oreQuote(ocfg, cfg.usdcMint, ORE_MINT, amountRaw, maxAccounts)
      const swap = await oreSwapInstructions(ocfg, q.quote, snap.wallet)
      const wrapAmount = wrapAll ? ORE_U64_MAX : q.minRaw
      const built = await oreBuildTransaction(ocfg, {
        kind: 'stash',
        wallet: snap.wallet,
        softLimit: true,
        suggestedPrice: swap.suggestedPrice,
        lookupTableAddresses: swap.lookupTableAddresses,
        watch: [snap.storeAta],
        instructionsFor: (limit, price) => [
          ...oreCuIxs(limit, price),
          ...swap.instructions,
          oreLstInstruction(ORE_LST_WRAP, snap.wallet, wrapAmount, snap),
          ...(closeOre ? [ixCloseTokenAccount(snap.oreAta, snap.wallet, snap.wallet)] : []),
        ],
      })
      if (built.simFailed && ORE_USER_REASONS.has(built.reasonCode))
        throw oreError(402, built.reasonCode, `${built.message} Nothing was sent.`, { logs: built.logs })
      if (built.tooLarge) {
        primaryProblem = `route too large (${built.size} bytes with up to ${maxAccounts} route accounts)`
        continue
      }
      if (built.simFailed) {
        primaryProblem = `${built.reasonCode}: ${built.message}`
        break
      }
      const out = oreSimTokenAmount(built.sim, 0) - snap.storeRaw
      if (out <= 0n) {
        primaryProblem = 'simulation minted no stORE'
        break
      }
      return {
        built,
        route: 'jupiter+ore-wrap',
        inMint: cfg.usdcMint,
        inRaw: amountRaw,
        outMint: ORE_STORE_MINT,
        expectedOutRaw: out,
        // The swap guarantees the ORE; the stORE follows at the vault rate, so the minimum scales the same way.
        minOutRaw: (out * q.minRaw) / q.outRaw,
        impactPct: q.impactPct,
        newAccounts: snap.storeAtaExists ? [] : ['stORE'],
        notes: closeOre ? ['A temporary ORE account is opened and closed again in the same transaction.'] : [],
      }
    } catch (error) {
      if (ORE_USER_REASONS.has(error?.extra?.reasonCode) || error?.extra?.reasonCode === 'price_impact') throw error
      primaryProblem = String(error?.message || error)
      break
    }
  }
  // Fallback: Jupiter USDC -> stORE (Jupiter opens the stORE account when needed).
  const q = await oreQuote(ocfg, cfg.usdcMint, ORE_STORE_MINT, amountRaw, 40)
  const swap = await oreSwapInstructions(ocfg, q.quote, snap.wallet)
  const built = await oreBuildTransaction(ocfg, {
    kind: 'stash',
    wallet: snap.wallet,
    suggestedPrice: swap.suggestedPrice,
    lookupTableAddresses: swap.lookupTableAddresses,
    watch: [snap.storeAta],
    instructionsFor: (limit, price) => [...oreCuIxs(limit, price), ...swap.instructions],
  })
  oreThrowIfUnbuilt(built, 'stash')
  return {
    built,
    route: 'jupiter',
    inMint: cfg.usdcMint,
    inRaw: amountRaw,
    outMint: ORE_STORE_MINT,
    expectedOutRaw: q.outRaw,
    minOutRaw: q.minRaw,
    impactPct: q.impactPct,
    newAccounts: snap.storeAtaExists ? [] : ['stORE'],
    notes: [],
    fallbackFrom: primaryProblem.slice(0, 200),
  }
}
function oreThrowIfUnbuilt(built, kind) {
  if (built.tooLarge)
    throw oreError(409, 'no_route', 'The swap route is too large for one Solana transaction right now. Nothing was sent; try a different amount.')
  if (built.simFailed) {
    const status = ORE_USER_REASONS.has(built.reasonCode) ? 402 : 409
    throw oreError(status, built.reasonCode, `${built.message} Nothing was sent.`, { logs: built.logs, kind })
  }
}
// Withdraw: stORE -> USDC through Jupiter. Withdrawing everything also closes the stORE account, which returns its
// ~0.002 SOL deposit.
async function oreBuildWithdraw(ocfg, snap, body) {
  const cfg = ocfg.cfg
  const amountRaw = oreStoreAmount(body.amount, snap)
  const closeStore = amountRaw === snap.storeRaw
  oreNeedSol(ocfg, snap, snap.usdcAtaExists ? 0 : 1)
  const q = await oreQuote(ocfg, ORE_STORE_MINT, cfg.usdcMint, amountRaw, 40)
  const swap = await oreSwapInstructions(ocfg, q.quote, snap.wallet)
  const built = await oreBuildTransaction(ocfg, {
    kind: 'withdraw',
    wallet: snap.wallet,
    suggestedPrice: swap.suggestedPrice,
    lookupTableAddresses: swap.lookupTableAddresses,
    watch: [snap.usdcAta],
    instructionsFor: (limit, price) => [
      ...oreCuIxs(limit, price),
      ...swap.instructions,
      ...(closeStore ? [ixCloseTokenAccount(snap.storeAta, snap.wallet, snap.wallet)] : []),
    ],
  })
  oreThrowIfUnbuilt(built, 'withdraw')
  return {
    built,
    route: 'jupiter',
    inMint: ORE_STORE_MINT,
    inRaw: amountRaw,
    outMint: cfg.usdcMint,
    expectedOutRaw: q.outRaw,
    minOutRaw: q.minRaw,
    impactPct: q.impactPct,
    newAccounts: snap.usdcAtaExists ? [] : ['USDC'],
    notes: closeStore ? ['Withdrawing everything closes your stORE account and returns its ~0.002 SOL deposit.'] : [],
  }
}
// Unwrap: stORE -> ORE through ORE's own stORE program (burns stORE, withdraws the staked ORE plus its yield).
async function oreBuildUnwrap(ocfg, snap, body) {
  const amountRaw = oreStoreAmount(body.amount, snap)
  const closeStore = amountRaw === snap.storeRaw
  oreNeedSol(ocfg, snap, snap.oreAtaExists ? 0 : 1)
  const built = await oreBuildTransaction(ocfg, {
    kind: 'unwrap',
    wallet: snap.wallet,
    watch: [snap.oreAta],
    instructionsFor: (limit, price) => [
      ...oreCuIxs(limit, price),
      oreLstInstruction(ORE_LST_UNWRAP, snap.wallet, amountRaw, snap),
      ...(closeStore ? [ixCloseTokenAccount(snap.storeAta, snap.wallet, snap.wallet)] : []),
    ],
  })
  oreThrowIfUnbuilt(built, 'unwrap')
  const out = oreSimTokenAmount(built.sim, 0) - snap.oreRaw
  if (out <= 0n) throw oreError(409, 'too_small', 'This amount is too small to unwrap. Nothing was sent.')
  return {
    built,
    route: 'ore-unwrap',
    inMint: ORE_STORE_MINT,
    inRaw: amountRaw,
    outMint: ORE_MINT,
    expectedOutRaw: out,
    minOutRaw: out,
    impactPct: 0,
    newAccounts: snap.oreAtaExists ? [] : ['ORE'],
    notes: closeStore ? ['Unwrapping everything closes your stORE account and returns its ~0.002 SOL deposit.'] : [],
  }
}
// The builder a hirer can thank: the wallet this job's payout was CONFIRMED to (never a wallet the app sends).
async function oreBonusTarget(env, s, jobId) {
  if (!Number.isInteger(jobId) || jobId <= 0) throw oreError(400, 'bad_job', 'Choose the paid job this bonus is for.')
  await ensureJobsTables(env.DB)
  await ensureJobEscrowTables(env.DB)
  const job = await env.DB.prepare(`SELECT id,title,employee_id FROM maxi_jobs WHERE id=?`).bind(jobId).first()
  if (!job) throw oreError(404, 'not_found', 'That job was not found.')
  if (Number(job.employee_id) !== Number(s.employee_id))
    throw oreError(403, 'not_poster', 'Only the person who posted and paid this job can send its bonus.')
  const payout = await env.DB
    .prepare(
      `SELECT p.to_wallet,p.to_employee_id,e.display_name FROM maxi_job_payouts p LEFT JOIN employees e ON e.id=p.to_employee_id WHERE p.job_id=? AND p.kind='release' AND p.status='confirmed' ORDER BY p.id DESC LIMIT 1`,
    )
    .bind(jobId)
    .first()
  if (!payout || !isBase58Address(payout.to_wallet))
    throw oreError(409, 'not_paid', "A bonus can be sent once this job's pay has been released to the builder and confirmed on Solana.")
  if (payout.to_wallet === s.wallet_address || Number(payout.to_employee_id) === Number(s.employee_id))
    throw oreError(409, 'self_bonus', 'This job paid your own wallet, so there is no one else to send a bonus to.')
  return {
    job,
    recipient: payout.to_wallet,
    recipientId: Number(payout.to_employee_id || 0) || null,
    recipientName: payout.display_name || 'the builder',
  }
}
// Bonus: the hirer's USDC -> stORE, delivered by Jupiter straight into the builder's stORE account (opened here, paid
// by the hirer, when the builder has none yet).
async function oreBuildBonus(env, ocfg, s, snap, body) {
  const cfg = ocfg.cfg
  const target = await oreBonusTarget(env, s, Number(body.jobId))
  const amountRaw = oreUsdcAmount(ocfg, body.amount, ocfg.bonus, 'send as a bonus')
  if (snap.usdcRaw < amountRaw)
    throw oreError(402, 'insufficient_funds', `Your wallet holds ${oreFormat(snap.usdcRaw, USDC_DECIMALS)} USDC. Nothing was sent.`)
  const recipientStoreAta = await associatedTokenAddress(target.recipient, ORE_STORE_MINT)
  const existing = await oreRpc(cfg, 'getMultipleAccounts', [[recipientStoreAta], { encoding: 'base64', commitment: 'confirmed' }])
  const recipientAccount = existing?.value?.[0] || null
  const recipientBefore = oreTokenAmount(recipientAccount) ?? 0n
  oreNeedSol(ocfg, snap, recipientAccount ? 0 : 1)
  const q = await oreQuote(ocfg, cfg.usdcMint, ORE_STORE_MINT, amountRaw, 40)
  const swap = await oreSwapInstructions(ocfg, q.quote, snap.wallet, { destinationTokenAccount: recipientStoreAta })
  const built = await oreBuildTransaction(ocfg, {
    kind: 'bonus',
    wallet: snap.wallet,
    suggestedPrice: swap.suggestedPrice,
    lookupTableAddresses: swap.lookupTableAddresses,
    watch: [recipientStoreAta],
    instructionsFor: (limit, price) => [
      ...oreCuIxs(limit, price),
      ixCreateAtaIdempotent(snap.wallet, recipientStoreAta, target.recipient, ORE_STORE_MINT),
      ...swap.instructions,
    ],
  })
  oreThrowIfUnbuilt(built, 'bonus')
  const out = oreSimTokenAmount(built.sim, 0) - recipientBefore
  return {
    built,
    route: 'jupiter',
    inMint: cfg.usdcMint,
    inRaw: amountRaw,
    outMint: ORE_STORE_MINT,
    expectedOutRaw: out > 0n ? out : q.outRaw,
    minOutRaw: q.minRaw,
    impactPct: q.impactPct,
    newAccounts: recipientAccount ? [] : ["the builder's stORE"],
    notes: [],
    jobId: Number(target.job.id),
    jobTitle: target.job.title,
    toWallet: target.recipient,
    toEmployeeId: target.recipientId,
    toName: target.recipientName,
  }
}

// ----- action records -----
function orePublicAction(ocfg, a) {
  const cfg = ocfg.cfg
  const inInfo = oreMintInfo(ocfg, a.in_mint)
  const outInfo = oreMintInfo(ocfg, a.out_mint)
  const fmt = (raw, info) => (raw === '' || raw === null || raw === undefined ? '' : oreFormat(BigInt(raw), info.decimals))
  return {
    id: a.id,
    kind: a.kind,
    status: a.status,
    route: a.route,
    jobId: Number(a.job_id || 0) || null,
    jobTitle: a.job_title || '',
    toName: a.to_name || '',
    fromName: a.from_name || '',
    in: { symbol: inInfo.symbol, raw: String(a.in_raw), amount: fmt(a.in_raw, inInfo) },
    out: {
      symbol: outInfo.symbol,
      expectedRaw: String(a.expected_out_raw),
      expected: fmt(a.expected_out_raw, outInfo),
      min: fmt(a.min_out_raw, outInfo),
    },
    actualIn: fmt(a.actual_in_raw, inInfo),
    actualOut: fmt(a.actual_out_raw, outInfo),
    signature: a.signature || '',
    explorerUrl: a.signature && cfg ? x402ExplorerUrl(cfg, a.signature) : '',
    reasonCode: a.reason_code || '',
    error: a.error || '',
    lastValidBlockHeight: Number(a.last_valid_block_height || 0),
    createdAt: a.created_at,
    confirmedAt: a.confirmed_at || null,
  }
}
async function oreLoadAction(db, id, employeeId) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return null
  return db.prepare(`SELECT * FROM ore_actions WHERE id=? AND employee_id=?`).bind(String(id), employeeId).first()
}
async function oreSetAction(db, id, fields) {
  const keys = Object.keys(fields)
  await db
    .prepare(`UPDATE ore_actions SET ${keys.map((k) => `${k}=?`).join(',')},updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .bind(...keys.map((k) => fields[k]), id)
    .run()
}
function oreTokenDeltas(meta) {
  const deltas = new Map()
  const add = (b, sign) => {
    if (!b?.owner || !b?.mint) return
    const key = `${b.owner}|${b.mint}`
    deltas.set(key, (deltas.get(key) || 0n) + sign * BigInt(String(b.uiTokenAmount?.amount || '0')))
  }
  for (const b of meta?.preTokenBalances || []) add(b, -1n)
  for (const b of meta?.postTokenBalances || []) add(b, 1n)
  return deltas
}
// Brings one recorded action up to date with the chain. Never marks anything confirmed that Solana did not confirm,
// and never calls something failed while it could still land.
async function oreRefreshAction(env, ocfg, action) {
  const cfg = ocfg.cfg
  if (!cfg || !['prepared', 'sent'].includes(action.status)) return action
  const height = async () => Number((await oreRpc(cfg, 'getBlockHeight', [{ commitment: 'confirmed' }])) || 0)
  if (action.status === 'prepared' || !action.signature) {
    if ((await height()) > Number(action.last_valid_block_height || 0)) {
      const fields = { status: 'expired', reason_code: 'not_sent', error: 'Never sent: it was not approved and submitted in time, so nothing moved.' }
      await oreSetAction(env.DB, action.id, fields)
      return { ...action, ...fields }
    }
    return action
  }
  const statuses = await oreRpc(cfg, 'getSignatureStatuses', [[action.signature], { searchTransactionHistory: true }])
  const status = statuses?.value?.[0] || null
  if (!status) {
    // Not seen by Solana. Once its blockhash is past (with a small margin) it can never land.
    if ((await height()) > Number(action.last_valid_block_height || 0) + 10) {
      const fields = { status: 'expired', reason_code: 'expired', error: 'Solana never included this transaction, so nothing moved. You can try again.' }
      await oreSetAction(env.DB, action.id, fields)
      return { ...action, ...fields }
    }
    return action
  }
  if (!['confirmed', 'finalized'].includes(String(status.confirmationStatus)) && !status.err) return action
  const tx = await oreRpc(cfg, 'getTransaction', [
    action.signature,
    { encoding: 'json', maxSupportedTransactionVersion: 0, commitment: 'confirmed' },
  ])
  if (!tx) return action
  if (status.err || tx.meta?.err) {
    const [reasonCode, message] = oreFailureReason(action.kind, status.err || tx.meta?.err, tx.meta?.logMessages)
    const fields = { status: 'failed', reason_code: reasonCode, error: `${message} Only the network fee was spent; your tokens did not move.` }
    await oreSetAction(env.DB, action.id, fields)
    return { ...action, ...fields }
  }
  const deltas = oreTokenDeltas(tx.meta)
  const delta = (owner, mint) => deltas.get(`${owner}|${mint}`) || 0n
  const wallet = action.wallet
  const owner = action.kind === 'bonus' ? action.to_wallet : wallet
  const spent = -delta(wallet, action.in_mint)
  const received = delta(owner, action.out_mint)
  const fields = {
    status: 'confirmed',
    actual_in_raw: (spent > 0n ? spent : 0n).toString(),
    actual_out_raw: (received > 0n ? received : 0n).toString(),
    reason_code: '',
    error: '',
    confirmed_at: new Date().toISOString(),
  }
  await oreSetAction(env.DB, action.id, fields)
  return { ...action, ...fields }
}

// ----- badge -----
async function oreVerifyBadge(env, ocfg, employeeId, wallet) {
  const snap = await oreWalletSnapshot(ocfg, wallet)
  const heldRaw = oreStoreAsOre(snap.storeRaw, snap) + snap.stakedRaw
  const verified = heldRaw >= ocfg.badgeMinRaw
  await env.DB
    .prepare(
      `INSERT INTO ore_prefs (employee_id,badge_verified,badge_wallet,badge_amount_raw,badge_checked_at,updated_at) VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)
       ON CONFLICT(employee_id) DO UPDATE SET badge_verified=excluded.badge_verified,badge_wallet=excluded.badge_wallet,badge_amount_raw=excluded.badge_amount_raw,badge_checked_at=excluded.badge_checked_at,updated_at=CURRENT_TIMESTAMP`,
    )
    .bind(employeeId, verified ? 1 : 0, wallet, heldRaw.toString(), new Date().toISOString())
    .run()
  return { verified, heldRaw, snap }
}

// ----- routes -----
async function oreConfigStatus(request, env, cors) {
  const s = await requireSession(request, env)
  const ocfg = oreConfig(env)
  await ensureOreTables(env.DB)
  const exitOnly = !ocfg.enabled && ocfg.cfg?.network?.key === 'solana' && (await oreHasHistory(env.DB, s.employee_id))
  const stats = ocfg.enabled || exitOnly ? await oreStats(ocfg) : null
  return json(
    {
      success: true,
      workerVersion: X402_WORKER_VERSION,
      enabled: ocfg.enabled,
      exitOnly,
      reason: ocfg.enabled ? '' : ocfg.reason,
      network: ocfg.cfg?.network?.key || '',
      limits: {
        stash: { minUsdc: ocfg.stash.min, maxUsdc: ocfg.stash.max },
        bonus: { enabled:false },
      },
      slippageBps: ocfg.slippageBps,
      maxPriceImpactPct: ocfg.maxImpactPct,
      badgeMinOre: ocfg.badgeMinOre,
      stats,
      mints: { usdc: ocfg.cfg?.usdcMint || '', ore: ORE_MINT, store: ORE_STORE_MINT },
      programs: { ...ORE_PROGRAMS },
    },
    200,
    cors,
  )
}
async function oreState(request, env, cors) {
  const { s, ocfg, exitOnly } = await oreGate(request, env, { allowExitOnly: true })
  await securityRateLimit(request, env, 'ore-state', 600, 3600)
  const db = env.DB
  // Bring this user's in-flight actions up to date first, so the screen never shows a stale "sending".
  const inflight = await db
    .prepare(`SELECT * FROM ore_actions WHERE employee_id=? AND status IN ('prepared','sent') ORDER BY created_at DESC LIMIT 4`)
    .bind(s.employee_id)
    .all()
  for (const a of inflight.results || []) await oreRefreshAction(env, ocfg, a).catch(() => null)
  const [snap, stats, prefs] = await Promise.all([
    oreWalletSnapshot(ocfg, s.wallet_address).catch((error) => ({ error: String(error?.message || error) })),
    oreStats(ocfg),
    orePrefs(db, s.employee_id),
  ])
  const history = await db
    .prepare(
      `SELECT a.*,e.display_name to_name,j.title job_title FROM ore_actions a LEFT JOIN employees e ON e.id=a.to_employee_id LEFT JOIN maxi_jobs j ON j.id=a.job_id
       WHERE a.employee_id=? AND NOT (a.status='expired' AND a.signature='') AND NOT (a.status='refused' AND a.created_at < datetime('now','-1 day'))
       ORDER BY a.created_at DESC LIMIT 15`,
    )
    .bind(s.employee_id)
    .all()
  const received = await db
    .prepare(
      `SELECT a.*,e.display_name from_name,j.title job_title FROM ore_actions a LEFT JOIN employees e ON e.id=a.employee_id LEFT JOIN maxi_jobs j ON j.id=a.job_id
       WHERE a.kind='bonus' AND a.to_employee_id=? AND a.status='confirmed' ORDER BY a.confirmed_at DESC LIMIT 20`,
    )
    .bind(s.employee_id)
    .all()
  let balances = null
  if (snap && !snap.error) {
    const storeAsOre = oreStoreAsOre(snap.storeRaw, snap)
    const price = stats?.priceUsd || 0
    // The badge follows the wallet right away: every balance read re-checks it (the cron covers people who are away).
    if (prefs.showBadge) {
      const heldRaw = storeAsOre + snap.stakedRaw
      const verified = heldRaw >= ocfg.badgeMinRaw
      if (verified !== prefs.badgeVerified) {
        await db
          .prepare(`UPDATE ore_prefs SET badge_verified=?,badge_amount_raw=?,badge_checked_at=?,updated_at=CURRENT_TIMESTAMP WHERE employee_id=?`)
          .bind(verified ? 1 : 0, heldRaw.toString(), new Date().toISOString(), s.employee_id)
          .run()
        prefs.badgeVerified = verified
        prefs.badgeHeldOre = oreFormat(heldRaw, ORE_DECIMALS, 6)
      }
    }
    balances = {
      sol: oreSol(snap.lamports),
      usdc: oreFormat(snap.usdcRaw, USDC_DECIMALS),
      ore: oreFormat(snap.oreRaw, ORE_DECIMALS),
      store: oreFormat(snap.storeRaw, ORE_DECIMALS),
      storeRaw: snap.storeRaw.toString(),
      storeAsOre: oreFormat(storeAsOre, ORE_DECIMALS),
      stakedOre: oreFormat(snap.stakedRaw, ORE_DECIMALS),
      storeUsd: price ? Math.round(Number(oreFormat(storeAsOre, ORE_DECIMALS)) * price * 100) / 100 : null,
      orePerStore: oreRate(snap),
      storeAccountOpen: snap.storeAtaExists,
    }
  }
  return json(
    {
      success: true,
      enabled: ocfg.enabled,
      exitOnly,
      wallet: s.wallet_address,
      balances,
      balancesError: snap?.error ? 'Could not read your balances from Solana just now.' : '',
      stats,
      prefs,
      history: (history.results || []).map((a) => orePublicAction(ocfg, a)),
      bonusesReceived: (received.results || []).map((a) => orePublicAction(ocfg, a)),
    },
    200,
    cors,
  )
}
async function oreSavePrefs(request, env, cors) {
  const { s, ocfg } = await oreGate(request, env)
  await securityRateLimit(request, env, 'ore-prefs', 60, 3600)
  const body = await readJson(request)
  const current = await orePrefs(env.DB, s.employee_id)
  const next = { ...current }
  if (typeof body.enabled === 'boolean') next.enabled = body.enabled
  if (typeof body.stashPrompt === 'boolean') next.stashPrompt = body.stashPrompt
  if (body.introSeen === true) next.introSeen = true
  if (typeof body.showBadge === 'boolean') next.showBadge = body.showBadge
  // Turning ORE off also hides the badge; the badge needs ORE on.
  if (!next.enabled) next.showBadge = false
  if (next.showBadge && (!current.showBadge || body.recheckBadge === true)) {
    const badge = await oreVerifyBadge(env, ocfg, s.employee_id, s.wallet_address)
    if (!badge.verified)
      throw oreError(
        409,
        'badge_not_eligible',
        `The ORE Staker badge needs at least ${ocfg.badgeMinOre} ORE staked (stORE counts). This wallet holds ${oreFormat(badge.heldRaw, ORE_DECIMALS, 6)}. Stash some first, then turn the badge on.`,
      )
  }
  await env.DB
    .prepare(
      `INSERT INTO ore_prefs (employee_id,enabled,show_badge,stash_prompt,intro_seen,updated_at) VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)
       ON CONFLICT(employee_id) DO UPDATE SET enabled=excluded.enabled,show_badge=excluded.show_badge,stash_prompt=excluded.stash_prompt,intro_seen=excluded.intro_seen,updated_at=CURRENT_TIMESTAMP`,
    )
    .bind(s.employee_id, next.enabled ? 1 : 0, next.showBadge ? 1 : 0, next.stashPrompt ? 1 : 0, next.introSeen ? 1 : 0)
    .run()
  return json({ success: true, prefs: await orePrefs(env.DB, s.employee_id) }, 200, cors)
}
async function orePrepare(request, env, cors) {
  const body = await readJson(request)
  const kind = String(body.kind || '')
  if(kind==='bonus')throw httpError(410,'Builder bonuses now use MAXI Bucks.')
  if (!ORE_KINDS.includes(kind)) throw oreError(400, 'bad_kind', 'Unknown ORE action.')
  const { s, ocfg } = await oreGate(request, env, { allowExitOnly: ORE_EXIT_KINDS.includes(kind) })
  await securityRateLimit(request, env, 'ore-prepare', 40, 3600)
  if (!ORE_EXIT_KINDS.includes(kind) && !(await orePrefs(env.DB, s.employee_id)).enabled)
    throw oreError(403, 'not_enrolled', 'Turn on ORE features in your profile first.')
  const wallet = String(s.wallet_address || '')
  if (!isBase58Address(wallet)) throw oreError(409, 'no_wallet', 'This account has no wallet on file.')
  const snap = await oreWalletSnapshot(ocfg, wallet)
  const result =
    kind === 'stash'
      ? await oreBuildStash(ocfg, snap, body)
      : kind === 'withdraw'
        ? await oreBuildWithdraw(ocfg, snap, body)
        : kind === 'unwrap'
          ? await oreBuildUnwrap(ocfg, snap, body)
          : await oreBuildBonus(env, ocfg, s, snap, body)
  const id = crypto.randomUUID()
  const built = result.built
  await env.DB
    .prepare(
      `INSERT INTO ore_actions (id,employee_id,wallet,kind,job_id,to_employee_id,to_wallet,in_mint,in_raw,out_mint,expected_out_raw,min_out_raw,route,fingerprint,blockhash,last_valid_block_height,status,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'prepared',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
    .bind(
      id,
      s.employee_id,
      wallet,
      kind,
      Number(result.jobId || 0),
      result.toEmployeeId ?? null,
      result.toWallet || '',
      result.inMint,
      result.inRaw.toString(),
      result.outMint,
      result.expectedOutRaw.toString(),
      result.minOutRaw.toString(),
      result.route,
      built.fingerprint,
      built.blockhash,
      built.lastValidBlockHeight,
    )
    .run()
  const inInfo = oreMintInfo(ocfg, result.inMint)
  const outInfo = oreMintInfo(ocfg, result.outMint)
  const newAccountLamports = result.newAccounts.length * ORE_ATA_RENT_LAMPORTS
  return json(
    {
      success: true,
      action: { id, kind, status: 'prepared', route: result.route, lastValidBlockHeight: built.lastValidBlockHeight },
      transaction: bytesToBase64(built.wire),
      summary: {
        in: { symbol: inInfo.symbol, amount: oreFormat(result.inRaw, inInfo.decimals), raw: result.inRaw.toString() },
        out: {
          symbol: outInfo.symbol,
          amount: oreFormat(result.expectedOutRaw, outInfo.decimals),
          raw: result.expectedOutRaw.toString(),
          min: oreFormat(result.minOutRaw, outInfo.decimals),
        },
        priceImpactPct: Math.round(result.impactPct * 1000) / 1000,
        slippageBps: ocfg.slippageBps,
        networkFeeSol: oreSol(built.feeLamports),
        newAccounts: result.newAccounts,
        depositSol: newAccountLamports ? oreSol(newAccountLamports) : '',
        notes: result.notes,
        recipient: result.toWallet ? { name: result.toName, wallet: result.toWallet, jobTitle: result.jobTitle } : null,
        computeUnits: built.limit,
        fallbackFrom: result.fallbackFrom || '',
      },
    },
    200,
    cors,
  )
}
async function oreSubmit(request, env, cors) {
  const { s, ocfg } = await oreGate(request, env, { allowExitOnly: true })
  await securityRateLimit(request, env, 'ore-submit', 60, 3600)
  const body = await readJson(request)
  const action = await oreLoadAction(env.DB, body.actionId, s.employee_id)
  if (!action) throw oreError(404, 'not_found', 'That ORE action was not found. Nothing was sent.')
  const cfg = ocfg.cfg
  const done = (row, status = 200) => json({ success: true, action: orePublicAction(ocfg, row) }, status, cors)
  if (['confirmed', 'failed', 'expired', 'refused'].includes(action.status) && action.signature) return done(action)
  if (['expired', 'refused'].includes(action.status))
    throw oreError(409, action.reason_code || 'expired', `${action.error || 'This action can no longer be sent.'} Start again.`)
  if (body.transaction) {
    if(action.kind==='bonus')throw httpError(410,'New crypto bonuses are closed. Nothing was sent.')
    const wire = String(body.transaction).trim()
    if (!wire || wire.length > 1800) throw oreError(400, 'bad_transaction', 'A signed transaction is required. Nothing was sent.')
    let tx
    try {
      tx = decodeSolanaWireTransaction(wire)
    } catch (error) {
      throw oreError(400, 'bad_transaction', `That is not a valid Solana transaction (${error.message}). Nothing was sent.`)
    }
    if (tx.accountKeys[0] !== action.wallet)
      throw oreError(400, 'wrong_wallet', 'This was signed by a different wallet than the one it was prepared for. Nothing was sent.')
    if (tx.recentBlockhash !== action.blockhash || (action.fingerprint && oreFingerprint(tx.instructions) !== action.fingerprint))
      throw oreError(400, 'mismatch', 'The signed transaction is not the one Maxi Friends prepared for this action. Nothing was sent; start again.')
    if (tx.signatures.length !== tx.header.numRequiredSignatures || tx.signatures.some((sig) => sig.every((b) => b === 0)))
      throw oreError(400, 'unsigned', 'The wallet did not sign every required part of this transaction. Nothing was sent.')
    if (!(await verifyEd25519Signature(action.wallet, tx.signatures[0], tx.messageBytes)))
      throw oreError(400, 'bad_signature', "The wallet's signature did not verify. Nothing was sent; try again.")
    const signature = base58Encode(tx.signatures[0])
    if (action.signature && action.signature !== signature)
      throw oreError(409, 'already_sent', 'A different signed version of this action was already sent. Check its status instead.')
    // Record the signature BEFORE broadcasting: if anything breaks after this, the cron still finds the transaction.
    if (!action.signature) {
      try {
        await oreSetAction(env.DB, action.id, { status: 'sent', signature })
      } catch (error) {
        // The exact same signed transaction is already recorded under another action (it can only ever run once).
        const owner = await env.DB.prepare(`SELECT id,status FROM ore_actions WHERE signature=?`).bind(signature).first()
        throw oreError(409, 'duplicate', 'This exact transaction was already sent once. Check that action instead; nothing new was sent.', {
          duplicateOf: owner?.id || '',
        })
      }
    }
    // Sending the same signed bytes again is always safe (one signature runs at most once), so a rate-limited or
    // failed request is simply repeated twice before giving up.
    let response = null
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await oreFetch(
        cfg.rpcUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 'maxi-ore-send',
            method: 'sendTransaction',
            params: [wire, { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' }],
          }),
        },
        20000,
      ).catch(() => null)
      if (response && response.ok) break
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, attempt ? 1200 : 400))
    }
    if (!response || !response.ok)
      // Unknown outcome: keep it 'sent' (the RPC may have it). The status route and the cron settle it from the chain.
      throw oreError(502, 'rpc_unavailable', 'Could not confirm that Solana received it. Checking the chain instead; do not send it again.', {
        signature,
        actionId: action.id,
        unknownOutcome: true,
      })
    const data = await response.json().catch(() => ({}))
    if (data.error) {
      const detail = `${data.error.message || ''} ${JSON.stringify(data.error.data?.err ?? '')}`
      if (!/already been processed|AlreadyProcessed/i.test(detail)) {
        const [reasonCode, message] = oreFailureReason(action.kind, data.error.data?.err || data.error.message, data.error.data?.logs)
        const fields = { status: 'refused', reason_code: reasonCode, error: `${message} Nothing was sent.` }
        await oreSetAction(env.DB, action.id, fields)
        throw oreError(reasonCode === 'expired' ? 409 : 402, reasonCode, fields.error, { actionId: action.id })
      }
    }
    return done({ ...action, status: 'sent', signature })
  }
  // A wallet that could only sign-and-send already sent it: record its signature and let the chain decide.
  const signature = String(body.signature || '').trim()
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature))
    throw oreError(400, 'bad_signature', 'A signed transaction or its signature is required.')
  if (action.signature && action.signature !== signature)
    throw oreError(409, 'already_sent', 'A different transaction was already recorded for this action.')
  if (!action.signature) await oreSetAction(env.DB, action.id, { status: 'sent', signature })
  return done({ ...action, status: 'sent', signature })
}
async function oreActionStatus(request, url, env, cors) {
  const { s, ocfg } = await oreGate(request, env, { allowExitOnly: true })
  await securityRateLimit(request, env, 'ore-action', 1500, 3600)
  const action = await oreLoadAction(env.DB, url.searchParams.get('id'), s.employee_id)
  if (!action) throw oreError(404, 'not_found', 'That ORE action was not found.')
  const fresh = await oreRefreshAction(env, ocfg, action)
  return json({ success: true, action: orePublicAction(ocfg, fresh) }, 200, cors)
}
// Cron: settle sent actions, expire never-sent ones, and re-check visible badges every 6 hours.
async function reconcileOre(env) {
  if (!env.DB) return { skipped: 'no database' }
  const exists = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='ore_actions'`).first()
  if (!exists) return { skipped: 'ORE never used' }
  const ocfg = oreConfig(env)
  if (!ocfg.cfg || ocfg.cfg.network.key !== 'solana') return { skipped: 'not mainnet' }
  await ensureOreTables(env.DB)
  const summary = { checked: 0, confirmed: 0, failed: 0, expired: 0, badgesChecked: 0, badgesRemoved: 0, alerts: [] }
  const rows = await env.DB
    .prepare(`SELECT * FROM ore_actions WHERE status IN ('prepared','sent') AND updated_at < datetime('now','-1 minutes') ORDER BY updated_at ASC LIMIT 25`)
    .all()
  for (const a of rows.results || []) {
    try {
      const fresh = await oreRefreshAction(env, ocfg, a)
      summary.checked++
      if (fresh.status === 'confirmed') summary.confirmed++
      else if (fresh.status === 'failed') summary.failed++
      else if (fresh.status === 'expired') summary.expired++
    } catch (error) {
      summary.alerts.push(`action ${a.id}: ${error?.message || error}`)
    }
  }
  if (ocfg.enabled) {
    const stale = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString()
    const badges = await env.DB
      .prepare(
        `SELECT p.employee_id,e.wallet_address FROM ore_prefs p JOIN employees e ON e.id=p.employee_id WHERE p.enabled=1 AND p.show_badge=1 AND (p.badge_checked_at IS NULL OR p.badge_checked_at < ?) LIMIT 20`,
      )
      .bind(stale)
      .all()
    for (const b of badges.results || []) {
      try {
        const result = await oreVerifyBadge(env, ocfg, b.employee_id, b.wallet_address)
        summary.badgesChecked++
        if (!result.verified) summary.badgesRemoved++
      } catch (error) {
        summary.alerts.push(`badge ${b.employee_id}: ${error?.message || error}`)
      }
    }
  }
  return summary
}

async function floorReplies(request,env,cors) {
  const writing=request.method==='POST'
  const viewer=writing ? await requireSession(request,env) : await optionalSession(request,env)
  const data=writing ? await readJson(request) : Object.fromEntries(new URL(request.url).searchParams)
  const mine=!writing && data.mine==='1'
  if(mine&&!viewer) throw httpError(401,'Sign in to view your replies.')
  const id=mine?null:positiveId(data.postId,'Choose a post.')
  await ensureV23Tables(env.DB)
  const parent=mine?null:await activeFloorPost(env.DB,id,viewer?.employee_id)
  if(writing){
    await securityRateLimit(request,env,'floor-reply',30,600)
    const body=cleanText(data.body,800,true)
    const result=await env.DB.prepare(`INSERT INTO mf_floor_replies(post_id,employee_id,body)
       SELECT id,?,? FROM maxi_floor_posts WHERE id=? AND status='active'
       AND ${visible('maxi_floor_posts.employee_id','?')}
       AND NOT EXISTS (SELECT 1 FROM mf_floor_replies WHERE employee_id=? AND post_id=? AND ${recent} AND ${sameBody})`)
       .bind(viewer.employee_id,body,id,viewer.employee_id,viewer.employee_id,viewer.employee_id,id,body).run()
    if(!result.meta.changes){
      await activeFloorPost(env.DB,id,viewer.employee_id)
      throw httpError(409,'You already posted that reply recently.')
    }
    if(parent.employee_id!==viewer.employee_id)
      await notifyEmployees(env,[parent.employee_id],'floor_reply','New reply to your post',body.slice(0,180),'post',id)
    await notifyMentions(env,viewer.employee_id,body,'post',id,parent.employee_id)
    return json({success:true,id:result.meta.last_row_id},201,cors)
  }
  await ensureProfileAvatarTable(env.DB)
  const rows=await env.DB.prepare(`SELECT r.id,r.post_id,r.employee_id,r.body,r.created_at,e.display_name,e.app_username,
    e.is_public,e.primary_nft_image,a.employee_id avatar_owner,${mine?'p.body':'NULL'} parent
    FROM mf_floor_replies r JOIN employees e ON e.id=r.employee_id JOIN maxi_floor_posts p ON p.id=r.post_id
    LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id
    WHERE ${mine?'r.employee_id':'r.post_id'}=? AND p.status='active' AND e.status='ACTIVE'
    AND ${visible('r.employee_id','?')} AND ${visible('p.employee_id','?')}
    ORDER BY r.id DESC LIMIT 100`).bind(mine?viewer.employee_id:id,...Array(4).fill(viewer?.employee_id||0)).all()
  const avatarBase=new URL('/profile/avatar/public',request.url).href
  const items=mine?rows.results:rows.results.reverse()
  return json({success:true,items:items.map(r=>({id:r.id,employeeId:r.employee_id,authorEmployeeId:r.employee_id,
    author:r.display_name,displayName:r.display_name,username:r.app_username,body:r.body,createdAt:r.created_at,
    ...(mine?{postBody:r.parent,postId:r.post_id}:{}),
    avatarUrl:!r.is_public?'':r.avatar_owner?avatarBase+'?employeeId='+r.employee_id:normalizeImage(r.primary_nft_image),
    mine:r.employee_id===viewer?.employee_id}))},200,cors)
}
