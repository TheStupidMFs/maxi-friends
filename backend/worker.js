Warning: truncated output (original token count: 185557)
Total output lines: 15120

import { handleCreatorStreamRoute } from './stream-backend.js'

// Maxi Mart Worker v0.14.0 — NFT-only career progression, paid-job XP and desktop-ready profile contracts,
// plus workforce discovery, unique usernames, mutual-interest matching,
// native-intercom metadata, team push notifications, notification inbox/preferences,
// calendar-first team scheduling, manager controls and the v2.1 mobile polish pass, plus v0.11.0 Team Hub,
// plus Project Radar, team-logo upload, team roles, public voice-room discovery/access control,
// real Market activity and the
// official-collection event scanner, plus the v0.10.0 optional ORE features (switched
// off unless ORE_ENABLED=1): the stORE Stash, hirer bonuses paid in stORE and the ORE Staker badge. Routes /ore/config,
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
  async fetch(request, env) {
    const cors = corsHeaders(request.headers.get('Origin') || '')
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

    try {
      return await routeRequest(request, env, cors)
    } catch (error) {
      const requestId = crypto.randomUUID()
      console.error('Worker request failed', { requestId, error })
      const status = Number(error?.status || 500)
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
  // Cron Trigger (Cloudflare → Worker → Settings → Triggers → Cron: */10 * * * *): finishes pending payouts,
  // recovers interrupted settlements, expires stale quotes and emails the manager about problems. ORE actions are
  // settled on their own, so a payment problem never holds them up (and the reverse).
  async scheduled(event, env, ctx) {
    const work = Promise.all([
      reconcileEscrow(env, 'cron').catch((error) => console.error('x402 reconcile failed', error)),
      reconcileOre(env).catch((error) => console.error('ORE reconcile failed', error)),
    ])
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(work)
    else await work
  },
}

// Routing table (v0.7.0+: split out of fetch() so thrown errors are caught and returned as JSON).
async function routeRequest(request, env, cors) {
    const url = new URL(request.url)
    const streamResponse = await handleCreatorStreamRoute(request, url, env, cors, {
      requireSession, optionalSession, requireModerator, json, httpError, readJson, portalRole,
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

    if (!env.HELIUS_API_KEY) return json({ success: false, error: 'Helius API secret is not configured.' }, 500, cors)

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
    if (url.pathname === '/jobs/apply' && request.method === 'POST') return applyForJob(request, env, cors)
    if (url.pathname === '/jobs/mine' && request.method === 'GET') return listMyJobs(request, env, cors)
    if (url.pathname === '/jobs/funding-quote' && request.method === 'POST')
      return createJobFundingQuote(request, env, cors)
    if (url.pathname === '/jobs/x402/config' && request.method === 'GET') return x402ConfigStatus(request, env, cors)
    if (url.pathname === '/jobs/x402/blockhash' && request.method === 'GET') return x402Blockhash(request, env, cors)
    if (url.pathname === '/jobs/x402/wallet' && request.method === 'GET') return x402WalletStatus(request, url, env, cors)
    if (url.pathname === '/jobs/fund' && (request.method === 'GET' || request.method === 'POST'))
      return fundJobWithX402(request, url, env, cors)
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
    if (url.pathname === '/jobs/verify-paid' && request.method === 'POST') return verifyPaidJob(request, env, cors)
    if (url.pathname === '/services' && request.method === 'GET') return listServices(request, env, cors)
    if (url.pathname === '/services' && request.method === 'POST') return createService(request, env, cors)
    if (url.pathname === '/services/update' && request.method === 'POST') return updateService(request, env, cors)
    if (url.pathname === '/services/inquire' && request.method === 'POST') return inquireService(request, env, cors)
    if (url.pathname === '/market/feed' && request.method === 'GET') return marketFeed(request, env, cors)
    if (url.pathname === '/floor/posts' && request.method === 'GET') return listFloorPosts(request, env, cors)
    if (url.pathname === '/floor/posts' && request.method === 'POST') return createFloorPost(request, env, cors)
    if (url.pathname === '/floor/posts/delete' && request.method === 'POST') return deleteFloorPost(request, env, cors)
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
    walletAddress = cleanWallet(session.wallet_address)
    if (body.walletAddress && cleanWallet(body.walletAddress) !== walletAddress) {
      throw httpError(403, 'The connected wallet does not match this employee session.')
    }
  } catch (sessionError) {
    // Backward-compatible signed-challenge path for older clients without a session.
    walletAddress = cleanWallet(body.walletAddress)
    if (!body.message || !body.signature) throw sessionError
    await verifySignedChallenge(env.DB, walletAddress, body.message, body.signature, 'clock-in', body.signedPayload)
  }

  if (session?.account_type === 'builder') {
    const today = pacificDate()
    const result = await env.DB.prepare(
      `INSERT OR IGNORE INTO attendance (employee_id,clock_in_date,xp_earned) VALUES (?, ?, 0)`,
    )
      .bind(session.employee_id, today)
      .run()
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
  if (!holderNfts.length) throw httpError(403, 'A Stupid MF is required to clock in.')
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
  const result = await env.DB.prepare(
    `INSERT OR IGNORE INTO attendance (employee_id, clock_in_date, xp_earned) VALUES (?, ?, 1)`,
  )
    .bind(employee.id, today)
    .run()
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
  const avatar = await env.DB.prepare(`SELECT mime_type,data_base64 FROM maxi_profile_avatars WHERE employee_id=?`).bind(employeeId).first()
  if (!avatar?.data_base64) throw httpError(404, 'Profile image not found.')
  const binary = atob(avatar.data_base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return new Response(bytes, { status: 200, headers: { ...cors, 'content-type': avatar.mime_type, 'cache-control': 'public, max-age=3600' } })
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
    all.push(...items)
    if (items.length < limit) break
    page++
  }
  return all
}

function belongsToCollection(asset) {
  return (
    Array.isArray(asset.grouping) &&
    asset.grouping.some((g) => g.group_key === 'collection' && g.group_value === OFFICIAL_COLLECTION)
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
async function readJson(request) {
  const contentType = String(request.headers.get('Content-Type') || '').toLowerCase()
  if (!contentType.includes('application/json')) throw httpError(415, 'Content-Type must be application/json.')
  const declaredLength = Number(request.headers.get('Content-Length') || 0)
  if (declaredLength > 1_000_000) throw httpError(413, 'Request body is too large.')
  try {
    const raw = await request.text()
    if (raw.length > 1_000_000) throw httpError(413, 'Request body is too large.')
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
  if (!row || row.status …135557 tokens truncated… ${escapeHtml(payout.to_wallet || '')} failed.</p><p>${escapeHtml(String(error))}</p><p>The job is back in the funded state; retry the release from the app or the manager tools.</p>`,
  )
  return { ...payout, status: 'failed', error: String(error) }
}
async function finalizePayout(env, cfg, payout) {
  await env.DB
    .prepare(`UPDATE maxi_job_payouts SET status='confirmed',error='',updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .bind(payout.id)
    .run()
  if (payout.kind === 'release') {
    await env.DB
      .prepare(`UPDATE maxi_jobs SET funding_status='released',status='paid',updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(payout.job_id)
      .run()
    await env.DB
      .prepare(
        `UPDATE maxi_job_applications SET status='paid',updated_at=CURRENT_TIMESTAMP WHERE job_id=? AND employee_id=? AND status IN ('accepted','submitted','completed')`,
      )
      .bind(payout.job_id, payout.to_employee_id)
      .run()
    if (payout.to_employee_id)
      await addActivity(
        env.DB,
        payout.to_employee_id,
        'job_paid',
        `received ${jobUsdcDisplay(BigInt(payout.amount_raw))} USDC for a completed Maxi Friends job.`,
      )
    const paidJob=await env.DB.prepare(`SELECT employee_id,title FROM maxi_jobs WHERE id=?`).bind(payout.job_id).first()
    await notifyEmployees(env,[Number(payout.to_employee_id)],'payment','Your Maxi Mart shift was paid',`${jobUsdcDisplay(BigInt(payout.amount_raw))} USDC was released for ${paidJob?.title||`job #${payout.job_id}`}.`,'payment',Number(payout.job_id))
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
  } else if (payout.kind === 'refund') {
    await env.DB
      .prepare(
        `UPDATE maxi_jobs SET funding_status='refunded',status=CASE WHEN status='open' THEN 'closed' ELSE status END,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
      )
      .bind(payout.job_id)
      .run()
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
  if (jobId) {
    const claimStatus = kind === 'refund' ? 'refunding' : 'releasing'
    const claim = await env.DB
      .prepare(`UPDATE maxi_jobs SET funding_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND funding_status='funded'`)
      .bind(claimStatus, jobId)
      .run()
    if (!Number(claim.meta?.changes || 0))
      throw httpError(409, 'A payout for this job is already in progress or finished. Check the funding status.')
  }
  const inserted = await env.DB
    .prepare(
      `INSERT INTO maxi_job_payouts(job_id,intent_id,kind,to_employee_id,to_wallet,amount_raw,status,initiated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,'pending',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
    )
    .bind(jobId, intent?.id || '', kind, toEmployeeId || null, toWallet, String(amountRaw), initiatedBy)
    .run()
  const payoutId = Number(inserted.meta?.last_row_id || 0)
  await logEscrowEvent(env, { jobId, intentId: intent?.id || '', payoutId, event: `${kind}_started`, actor: initiatedBy, detail: { toWallet, amountRaw: String(amountRaw) } })
  let sent
  try {
    sent = await sendUsdcFromVault(env, cfg, {
      toWallet,
      amountRaw: BigInt(amountRaw),
      memo: jobId ? `maxi-job:${jobId}:${kind}:${payoutId}` : `maxi-fees:${kind}:${payoutId}`,
    })
  } catch (error) {
    await failPayout(env, { id: payoutId, job_id: jobId, kind, amount_raw: String(amountRaw), to_wallet: toWallet }, error?.message || String(error))
    throw httpError(Number(error?.status || 502), `Payout could not be sent: ${error?.message || error}`)
  }
  await env.DB
    .prepare(
      `UPDATE maxi_job_payouts SET status='sent',tx_signature=?,last_valid_block_height=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    )
    .bind(sent.signature, sent.lastValidBlockHeight, payoutId)
    .run()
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
  const seenAt = parseDbTime(intent.onchain_verified_at) || parseDbTime(intent.settled_at)
  if (seenAt && Date.now() - seenAt > 2 * 60 * 1000) return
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
  if (!isBase58Address(payer)) {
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
    await failPayout(env, p, 'Payout never left the Worker (interrupted before broadcast). Retry it.')
    summary.payoutsFailed++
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
// ===== ORE (v0.10.0): the stORE Stash, hirer bonuses paid in stORE and the ORE Staker badge ==========================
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
        bonus: { minUsdc: ocfg.bonus.min, maxUsdc: ocfg.bonus.max },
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
