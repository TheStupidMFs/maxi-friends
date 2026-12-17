import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { agenda, asInstant, notificationPath, rights, eventFile, stamp } from '../account-data.js'
import { memory } from './memory-db.js'

async function fixture(t) {
  // The Worker caches its schema per isolate. Each fixture has a fresh database.
  const { default: worker } = await import('../backend/worker.js?fixture=' + crypto.randomUUID())
  const DB = memory(),
    db = DB.db
  t.after(() => db.close())
  db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,status TEXT,is_public INTEGER,primary_nft_image TEXT,account_type TEXT,app_username TEXT);
    INSERT INTO employees VALUES(7,'A','ACTIVE',1,'','nft_holder','creator'),(8,'B','ACTIVE',1,'','nft_holder','other'),(9,'C','ACTIVE',1,'','builder','guest');
    CREATE TABLE api_rate_limits(bucket TEXT,key_hash TEXT,window_start INTEGER,hits INTEGER,updated_at TEXT,PRIMARY KEY(bucket,key_hash));
    CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id INTEGER,wallet_address TEXT,expires_at TEXT,last_seen_at TEXT,token_hash TEXT)`)
  for (const id of [7, 8, 9])
    db.prepare("INSERT INTO employee_sessions VALUES(?,?,?,datetime('now','+1 day'),NULL,?)").run(
      id,
      id,
      'local' + id,
      createHash('sha256')
        .update('user' + id)
        .digest('hex'),
    )
  const call = async (body, member = 7, status = 200, path = 'chat') => {
    const headers = { 'Content-Type': 'application/json', Origin: 'https://maxifriends.com' }
    if (member) headers.Authorization = 'Bearer user' + member
    const response = await worker.fetch(
      new Request('https://worker.test/' + path, {
        headers,
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
      }),
      { DB, HELIUS_API_KEY: 'fixture' },
    )
    const data = await response.json()
    assert.equal(response.status, status, path + ' ' + (data.error || ''))
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    return data
  }

  db.exec(`CREATE TABLE employee_stats(employee_id INTEGER,rank TEXT);
    CREATE TABLE breakroom_chat(id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id INTEGER,message TEXT NOT NULL,created_at TEXT);
    INSERT INTO breakroom_chat VALUES(1,8,'Earlier message',CURRENT_TIMESTAMP)`)
  return call
}

test('Only holders can send and retrieve chat photos, including after upgrading an existing room', async (t) => {
  const call = await fixture(t)
  const mediaDataUrl = 'data:image/jpeg;base64,' + btoa('\xff\xd8\xffEXAMPLE\xff\xd9')
  await call(null, null, 401)
  await call({ mediaDataUrl }, 9, 403)
  await call(null, 9, 403)
  assert.equal((await call(null)).messages[0].message, 'Earlier message')
  await call({ message: 'Text only' }, 7, 201)
  await call({ mediaDataUrl, message: 'Photo with caption' }, 7, 201)
  await call({ mediaDataUrl }, 8, 201)
  const { messages } = await call(null)
  assert.deepEqual(
    messages.map((x) => [x.id, x.mine, x.hasPhoto]),
    [
      [1, false, false],
      [2, true, false],
      [3, true, true],
      [4, false, true],
    ],
  )
  assert.equal(messages[2].message, 'Photo with caption')
  assert(!JSON.stringify(messages).includes('base64'))
  assert.equal((await call(null, 8, 200, 'chat?photo=3')).image, mediaDataUrl)
  await call(null, 9, 403, 'chat?photo=3')
  await call(null, null, 401, 'chat?photo=3')
  await call(null, 7, 404, 'chat?photo=1')
  await call(null, 7, 400, 'chat?photo=invalid')
  await call({ mediaDataUrl: 'https://example.com/invalid.jpg' }, 7, 400)
  await call({ message: ' ' }, 7, 400)
  await call({ message: 'x'.repeat(241) }, 7, 400)
})

test('Only safe, supported notification targets open a thread or team request', () => {
  assert.equal(notificationPath({ targetType: 'post', targetId: 50 }), '/?post=50&thread=1')
  assert.equal(notificationPath({ targetType: 'floor_post', targetId: 50 }), '/?post=50&thread=1')
  assert.equal(
    notificationPath({ targetType: 'team', targetId: 8, type: 'team_request' }),
    '/teams/8?tab=requests',
  )
  assert.equal(notificationPath({ targetType: 'post', targetId: '5&test' }), '')
  assert.equal(notificationPath({ targetType: 'profile', targetId: 'https://example.com' }), '')
})

test('Staff roles show only authorized actions', () => {
  assert.deepEqual(rights('manager'), { owner: true, publish: true, review: true })
  assert.deepEqual(rights('admin'), { owner: false, publish: true, review: true })
  assert.deepEqual(rights('supervisor'), { owner: false, publish: false, review: true })
  for (const role of ['employee', 'builder', undefined])
    assert.deepEqual(rights(role), { owner: false, publish: false, review: false })
})

test('Event times respect daylight saving and exports use UTC with escaped descriptions', () => {
  assert.equal(stamp('2026-12-17 13:00:00').toISOString(), '2026-12-17T13:00:00.000Z')
  assert.equal(asInstant('2026-07-08', '22:00', 'PT').toISOString(), '2026-07-09T05:00:00.000Z')
  assert.equal(asInstant('2026-03-08', '02:30', 'PT'), null)
  const item = {
    eventDate: '2026-12-17',
    startTime: '19:00',
    endTime: '20:00',
    title: 'A, B',
    description: 'Text\r\nATTENDEE:abc',
    id: 1,
  }
  const entries = agenda([item, { ...item, status: 'draft' }], [{ id: 1, startsAt: '2026-12-18T04:00:00Z' }])
  assert.deepEqual(
    entries.map((x) => x.uid),
    ['MAXI-1', 'Teams-1'],
  )
  const file = eventFile(entries[0])
  assert.ok(file.includes('DTSTART:20261218T030000Z\r\nDTEND:20261218T040000Z'))
  assert.ok(file.includes('SUMMARY:A\\, B'))
  assert.ok(!file.includes('\r\nATTENDEE:abc'))
  assert.ok(
    eventFile(agenda([{ id: 2, title: 'All day', eventDate: '2026-12-24' }])[0]).includes(
      'DTSTART;VALUE=DATE:20261224',
    ),
  )
})
