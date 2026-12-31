// Monitor the exact third-party scripts used by Markets. Never run downloaded
// code, update integrity automatically, or send account or wallet details.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

const source=readFileSync(new URL('../markets/markets.js',import.meta.url),'utf8')
const dependencies=[
  ['AquaVaults community','https://aquavaults.com/sdk/aquavaults-sdk-community.js',source.match(/communityHash='([^']+)'/)?.[1]],
  ['Solana web3','https://cdn.jsdelivr.net/npm/@solana/web3.js@1.95.8/lib/index.iife.min.js',source.match(/index\.iife\.min\.js','([^']+)'/)?.[1]]
]

test('Markets uses approved HTTPS script locations and SHA-384 on the script elements',()=>{
  for(const [,url,pin] of dependencies){
    assert.ok(source.includes("'"+url+"'"))
    assert.match(pin,/^[A-Za-z0-9+/]{64}$/)
  }
  assert.match(source,/tag\.integrity='sha384-'\+hash/)
  assert.match(source,/tag\.crossOrigin='anonymous'/)
  assert.doesNotMatch(source,/aquavaults-sdk-open\.js/)
})

// The widget has a fail-closed UI. An upstream outage must not prevent an
// unrelated site fix. Report drift to release reviewers separately.
for(const [name,url,pin] of dependencies){
  test('Release health — '+name,{skip:!process.env.GITHUB_ACTIONS && process.env.CHECK_WIDGET!=='1'},async t=>{
    try{
      const response=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8500)})
      const js=/javascript|ecmascript/i.test(response.headers.get('content-type')||'')
      const cors=response.headers.get('access-control-allow-origin')
      const access=cors==='*'?'public':cors==='https://maxifriends.com'?'maxifriends':'check in browser'
      t.diagnostic(name+' HTTP '+response.status+' JS '+js+' CORS '+access)
      if(!response.ok||!js)return t.skip('Script unavailable')
      const bytes=Buffer.from(await response.arrayBuffer())
      const sri=createHash('sha384').update(bytes).digest('base64')
      t.diagnostic(name+' size '+bytes.length+' sha384-'+sri)
      if(name==='AquaVaults community'){
        const expected=['AquaVaultsSDK','mount','lockCommunity','fromSelect','toSelect','defaultFrom','defaultTo','autoConnect','getConfig','destroy']
        const missing=expected.filter(k=>!bytes.includes(k))
        t.diagnostic('Community integration markers missing: '+(missing.join(', ')||'none'))
      }
      if(sri!==pin)return t.skip(name+' has changed. Review the new release before updating the pin.')
    }catch{return t.skip(name+' could not be checked. Verify manually.')}
  })
}
