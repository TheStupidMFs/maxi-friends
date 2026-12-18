import {notice} from './mail.js'
// A standalone, single-purpose list. No account linking, orders or customer mail.
async function ensureList(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS coffee_interest (
    id INTEGER PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run()
}

function address(value) {
  if (typeof value !== 'string') return ''
  const email = value.trim().toLowerCase()
  const [local, domain, ...extra] = email.split('@')
  if (extra.length || email.length > 254 || !domain?.includes('.') || local.length > 64) return ''
  if (!/^[a-z0-9][a-z0-9._+'%-]*$/.test(local) || local.includes('..') || local.endsWith('.')) return ''
  if (!domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return ''
  return /^[a-z]{2,63}$/.test(domain.split('.').pop()) ? email : ''
}

export async function coffee(request, url, env, cors, {ctx, requireManager, json, readJson, securityRateLimit}) {
  const ok = data => json({success: true, ...data}, 200, cors)
  const db = env.DB
  if (url.pathname === '/coffee/notify' && request.method === 'POST') {
    await securityRateLimit(request, env, 'coffee-notify', 10, 600)
    const input = await readJson(request, 1024)
    if (input?.website) return ok({})
    const email = address(input?.email)
    if (!email) return json({success:false, error:'Enter a valid email address.'}, 400, cors)
    await ensureList(db)
    const added=await db.prepare('INSERT INTO coffee_interest(email) VALUES (?) ON CONFLICT(email) DO NOTHING').bind(email).run()
    if(added.meta.changes)await notice(env,ctx,'coffee-'+added.meta.last_row_id,'New coffee signup',
      'Someone joined the coffee waitlist. Sign in as a manager to see the list.','/coffee/interest/','View waitlist')
    // Never reveal whether a given address has already joined.
    return ok({})
  }
  if (url.pathname === '/coffee/interest' && request.method === 'GET') {
    await requireManager(request, env)
    await ensureList(db)
    const before = Number(url.searchParams.get('before'))
    const cursor = Number.isSafeInteger(before) && before > 0 ? before : Number.MAX_SAFE_INTEGER
    const [counts, rows] = await Promise.all([
      db.prepare(`SELECT COUNT(*) AS total, COUNT(CASE WHEN created_at >= datetime('now','-7 days') THEN 1 END) AS week FROM coffee_interest`).first(),
      db.prepare(`SELECT id, email, created_at AS joined FROM coffee_interest WHERE id < ? ORDER BY id DESC LIMIT 101`).bind(cursor).all()
    ])
    const items = rows.results.slice(0,100)
    return ok({...counts, items, next:rows.results.length > 100 ? items[99].id : null})
  }
  return json({success:false,error:'Not found.'},404,cors)
}
