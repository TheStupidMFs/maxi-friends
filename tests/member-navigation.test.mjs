import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8')
const menu = read('mobile.js').match(/const shortcuts\s*=\s*\[([\s\S]*?)\n\s*\]/)[1]
const destinations = [...menu.matchAll(/\[\s*['"]([^'"]+)['"],/g)].map(m=>m[1])

for (const area of ['desk', 'membership']) {
  test(area+' renders the same shortcuts as the mobile menu before scripts load', () => {
    const html = read(area+'/index.html')
    const [head, body] = html.split('</head>')
    assert.match(head, /<link rel="stylesheet" href="\/design\/member-shell\.css[?"]/)
    const rails = [...body.matchAll(/<nav class="mt-rail"[^>]*>([\s\S]*?)<\/nav>/g)]
    assert.equal(rails.length, 1)
    assert.equal((rails[0][1].match(/<svg width="19" height="19"/g)||[]).length, destinations.length)
    const links = [...rails[0][1].matchAll(/<a href="([^"]+)"([^>]*)>/g)]
    assert.ok(destinations.length > 1)
    assert.deepEqual(links.map(link=>link[1]), destinations)
    assert.deepEqual(links.filter(link=>link[2].includes('aria-current="page"')).map(link=>link[1]), ['/'+area+'/'])
  })
}
