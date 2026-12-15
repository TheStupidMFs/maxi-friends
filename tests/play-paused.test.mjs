import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import worker from '../backend/worker.js'

const root = new URL('../', import.meta.url)
test('former Play entry points only serve redirects to Markets', async () => {
  const paths = ['index.html', ...['ascent', 'bull-run', 'hq', 'reach-the-maxi', 'says'].map(p => p + '/index.html')]
  const files = await readdir(new URL('play/', root), {recursive: true, withFileTypes: true})
  assert.equal(files.filter(f => !f.isDirectory()).length, paths.length)
  for (const path of paths) {
    const page = await readFile(new URL('play/' + path, root), 'utf8')
    assert.match(page, /location\.replace\('\/markets\/'\)/)
    assert.match(page, /content="0;url=\/markets\/"/)
  }
})

test('navigation and dashboards have no active Play links or game requests', async () => {
  for (const path of ['network.js','mobile.js','index.html','live/index.html','markets/index.html',
    'creator-studio.js','creator-studio/index.html','district/district.js','district/index.html',
    'profile-market.js','shift/index.html','shift/connect.js','shift/desk.js','shift/hq.js']) {
    const source = await readFile(new URL(path, root), 'utf8')
    assert.doesNotMatch(source, /\/(?:play|world)\/|\/district\/(?:events|rsvp)/i, path)
  }
})

test('retired game APIs reject stale clients before accessing player data', async () => {
  for (const [path, method] of [['/world/list','GET'],['/world/socket','GET'],['/world/link','POST'],
    ['/district/events','GET'],['/district/rsvp','POST']]) {
    const response = await worker.fetch(new Request('https://example.org' + path, {method}), {})
    assert.equal(response.status, 410, path)
  }
})
