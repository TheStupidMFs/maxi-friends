import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const routes = {
  floor: ['','profile','calendar','wallet','inbox','work','clock-in','teams'],
  creator: ['studio','studio/record','creator-studio','creator-studio/drive','live','live/clip'],
  markets: ['markets','c/token','c/stuck'],
  people: ['district','membership','collection'],
  community: ['communities','community','seasons','boardroom','boiler'],
  desk: ['desk','shift'],
  secondary: ['groups','maxibot','coffee','coffee/interest','terms','privacy','billing','support','community-guidelines','account-deletion']
}

test('Direct entries load shared styles followed by the scoped page design', async () => {
  for (const [family,paths] of Object.entries(routes)) {
    const css = await readFile(new URL('design/'+family+'.css',root),'utf8')
    for (const route of paths) {
      const url = new URL((route ? route+'/' : '')+'index.html',root)
      const html = await readFile(url,'utf8')
      const area = html.match(/<html[^>]*data-maxi-area="([^"]+)"/)?.[1]
      assert.ok(area && css.includes('[data-maxi-area="'+area+'"]'),url.pathname)
      const links = [...html.matchAll(/<link rel="stylesheet" href="\/design\/([\w-]+)\.css/g)].map(m=>m[1])
      assert.deepEqual(links,family==='floor'?['core','floor','account']:['core',family],url.pathname)
    }
  }
})

test('The isolated marketplace includes its own theme', async () => {
  const html = await readFile(new URL('shop/index.html',root),'utf8')
  const css = await readFile(new URL('shop/shop.css',root),'utf8')
  assert.ok(html.includes('href="shop.css'))
  assert.ok(!html.includes('href="/design/'))
  assert.ok(css.includes('[data-maxi-area="shop"]'))
})

test('All design art is served locally with no active SVG content', async () => {
  for (const file of await readdir(new URL('design/',root))) {
    if (!file.endsWith('.css')) continue
    const url = new URL('design/'+file,root)
    const css = await readFile(url,'utf8')
    for (const [,src] of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
      const asset = new URL(src.startsWith('/') ? src.slice(1) : src,src.startsWith('/')?root:url)
      assert.ok(asset.href.startsWith(root.href) && asset.pathname.endsWith('.svg'),src)
      const svg = await readFile(asset,'utf8')
      assert.match(svg,/<svg\b/)
      assert.doesNotMatch(svg,/<script\b|<foreignObject\b|\bon\w+\s*=|(?:href|src)\s*=\s*["'](?:https?:|\/\/|javascript:)/i)
    }
  }
})
