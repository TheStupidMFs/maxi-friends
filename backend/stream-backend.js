import { handleMarketDataRoute } from './market-data.js'

const CF_API = 'https://api.cloudflare.com/client/v4'

export async function handleCreatorStreamRoute(request, url, env, cors, helpers) {
  const { requireSession, requireModerator, json, httpError, readJson, portalRole } = helpers
  const marketResponse = await handleMarketDataRoute(request, url, env, cors, { json })
  if (marketResponse) return marketResponse
  const path = url.pathname

  if (path === '/stream/channels' && request.method === 'GET') {
    await ensureTables(env.DB)
    const rows = await env.DB.prepare(
      `SELECT c.employee_id,c.live_input_uid,c.playback_hls,c.playback_dash,c.status,c.keys_rotated_at,
              e.display_name,e.primary_nft_image,p.title,p.category,p.audience,p.notification_message
       FROM creator_stream_channels c
       JOIN creator_stream_access a ON a.employee_id=c.employee_id AND a.status='approved'
       JOIN employees e ON e.id=c.employee_id
       LEFT JOIN creator_stream_profiles p ON p.employee_id=c.employee_id
       WHERE c.status <> 'disabled'
       ORDER BY c.updated_at DESC LIMIT 100`,
    ).all()
    const channels = await Promise.all((rows.results || []).map(async row => {
      const input = await cloudflare(env, `/stream/live_inputs/${row.live_input_uid}`, {}, httpError).catch(() => null)
      return publicChannel(row, input)
    }))
    return json({ success: true, channels }, 200, cors)
  }

  if (path === '/stream/creator/channel' && request.method === 'GET') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    const access = await accessFor(env.DB, session, portalRole)
    const channel = await channelFor(env.DB, session.employee_id)
    return json({ success: true, access, channel: channel ? publicChannel(channel) : null }, 200, cors)
  }

  if (path === '/stream/creator/channel' && request.method === 'PATCH') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    await requireApproved(env.DB, session, portalRole, httpError)
    const body = await readJson(request)
    const title = clean(body.title, 100)
    const category = clean(body.category, 40) || 'Live'
    const audience = clean(body.audience, 30) || 'Everyone'
    const notification = clean(body.notificationMessage, 180)
    await env.DB.prepare(`INSERT INTO creator_stream_profiles(employee_id,title,category,audience,notification_message,updated_at)
      VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)
      ON CONFLICT(employee_id) DO UPDATE SET title=excluded.title,category=excluded.category,audience=excluded.audience,
      notification_message=excluded.notification_message,updated_at=CURRENT_TIMESTAMP`)
      .bind(session.employee_id, title, category, audience, notification).run()
    const channel = await channelFor(env.DB, session.employee_id)
    return json({ success: true, channel: channel ? publicChannel(channel) : { title, category, audience, notificationMessage: notification } }, 200, cors)
  }

  if (path === '/stream/creator/channel/provision' && request.method === 'POST') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    await requireApproved(env.DB, session, portalRole, httpError)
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
          requireSignedURLs: false,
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
    await requireApproved(env.DB, session, portalRole, httpError)
    const channel = await channelFor(env.DB, session.employee_id)
    if (!channel) throw httpError(404, 'Create your creator channel first.')
    const input = await cloudflare(env, `/stream/live_inputs/${channel.live_input_uid}`, {}, httpError)
    return json({ success: true, credentials: credentials(input), keysRotatedAt: input.keysRotatedAt || null }, 200, cors)
  }

  if (path === '/stream/creator/channel/rotate' && request.method === 'POST') {
    const session = await requireSession(request, env)
    await ensureTables(env.DB)
    await requireApproved(env.DB, session, portalRole, httpError)
    const channel = await channelFor(env.DB, session.employee_id)
    if (!channel) throw httpError(404, 'Create your creator channel first.')
    const input = await cloudflare(env, `/stream/live_inputs/${channel.live_input_uid}/rotate_keys`, { method: 'POST' }, httpError)
    await saveChannel(env.DB, session.employee_id, input)
    return json({ success: true, credentials: credentials(input), keysRotatedAt: input.keysRotatedAt || null }, 200, cors)
  }

  if (path === '/admin/stream/creators' && request.method === 'GET') {
    await requireModerator(request, env)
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

  if (path === '/admin/stream/creators/approval' && request.method === 'POST') {
    const moderator = await requireModerator(request, env)
    await ensureTables(env.DB)
    const body = await readJson(request)
    const employeeId = Number(body.employeeId)
    const status = String(body.status || '').toLowerCase()
    if (!Number.isInteger(employeeId) || employeeId < 1) throw httpError(400, 'Valid creator required.')
    if (!['approved', 'pending', 'denied'].includes(status)) throw httpError(400, 'Approval status is invalid.')
    const exists = await env.DB.prepare('SELECT id FROM employees WHERE id=?').bind(employeeId).first()
    if (!exists) throw httpError(404, 'Creator not found.')
    await env.DB.prepare(
      `INSERT INTO creator_stream_access(employee_id,status,approved_by,approved_at,updated_at)
       VALUES(?,?,?,CASE WHEN ?='approved' THEN CURRENT_TIMESTAMP ELSE NULL END,CURRENT_TIMESTAMP)
       ON CONFLICT(employee_id) DO UPDATE SET status=excluded.status,approved_by=excluded.approved_by,
       approved_at=CASE WHEN excluded.status='approved' THEN CURRENT_TIMESTAMP ELSE NULL END,updated_at=CURRENT_TIMESTAMP`,
    ).bind(employeeId, status, moderator.employee_id, status).run()
    return json({ success: true, employeeId, status }, 200, cors)
  }

  return null
}

async function ensureTables(db) {
  if (!db) throw Object.assign(new Error('D1 database binding DB is not configured.'), { status: 500 })
  await db.batch([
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

async function accessFor(db, session, portalRole) {
  const role = await portalRole(db, session)
  if (role === 'manager') return { status: 'approved', source: 'manager' }
  const row = await db.prepare('SELECT status,approved_at,updated_at FROM creator_stream_access WHERE employee_id=?')
    .bind(session.employee_id).first()
  if (row) return row
  const employee = await db.prepare('SELECT primary_nft_mint,status FROM employees WHERE id=?')
    .bind(session.employee_id).first()
  if (employee?.status === 'ACTIVE' && String(employee?.primary_nft_mint || '').trim()) {
    return { status: 'approved', source: 'verified_holder' }
  }
  return { status: 'not_requested' }
}

async function requireApproved(db, session, portalRole, httpError) {
  const access = await accessFor(db, session, portalRole)
  if (access.status !== 'approved') throw httpError(403, 'Creator streaming access must be approved first.')
  if (['manager', 'verified_holder'].includes(access.source)) {
    await db.prepare(
      `INSERT INTO creator_stream_access(employee_id,status,approved_by,approved_at,updated_at)
       VALUES(?,'approved',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
       ON CONFLICT(employee_id) DO UPDATE SET status='approved',approved_by=excluded.approved_by,
       approved_at=COALESCE(creator_stream_access.approved_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP`,
    ).bind(session.employee_id, session.employee_id).run()
  }
  return access
}

async function channelFor(db, employeeId) {
  return db.prepare(`SELECT c.*,e.display_name,e.primary_nft_image,p.title,p.category,p.audience,p.notification_message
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

function publicChannel(row, input = null) {
  const state = String(input?.status?.current?.state || '').toLowerCase()
  return {
    employeeId: Number(row.employee_id), uid: row.live_input_uid, displayName: row.display_name || '',
    avatarUrl: row.primary_nft_image || '', playbackHls: row.playback_hls || '', playbackDash: row.playback_dash || '',
    status: row.status || 'ready', inputState: state || 'disconnected',
    isLive: ['connected', 'live', 'active'].includes(state),
    customerCode: 'ko2dihwrdhm1mxrf', title: row.title || '', category: row.category || 'Live',
    audience: row.audience || 'Everyone', notificationMessage: row.notification_message || '',
    keysRotatedAt: row.keys_rotated_at || null,
  }
}
