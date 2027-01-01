import {radar} from './radar.js'
import {tokenRisk} from './token-risk.js'
import {observe,provider,shared,publicSnapshot} from './health.js'
import {poolURL,poolHistory,seriesPayload,candles} from '../markets/pools.js'
const COINGECKO_API = 'https://api.coingecko.com/api/v3'
const COINPAPRIKA_API = 'https://api.coinpaprika.com/v1'
const COINBASE_API = 'https://api.exchange.coinbase.com'
const FEAR_GREED_API = 'https://api.alternative.me/fng/?limit=1&format=json'
const DEXSCREENER_API = 'https://api.dexscreener.com/latest/dex'
const CACHE_KEY = 'market-overview-v1'
const ASSETS_CACHE_KEY = 'market-assets-v1'
const HISTORY_CACHE_PREFIX = 'market-history-v5'
const FRESH_SECONDS = 90
const ASSETS_FRESH_SECONDS = 180
const HISTORY_FRESH_SECONDS = 300
const CURATED_ASSETS = [
  ['bitcoin', 'btc-bitcoin', 'BTC', 'Bitcoin'],
  ['ethereum', 'eth-ethereum', 'ETH', 'Ethereum'],
  ['solana', 'sol-solana', 'SOL', 'Solana'],
  ['tether', 'usdt-tether', 'USDT', 'Tether'],
  ['usd-coin', 'usdc-usd-coin', 'USDC', 'USDC'],
  ['ripple', 'xrp-xrp', 'XRP', 'XRP'],
  ['binancecoin', 'bnb-binance-coin', 'BNB', 'BNB'],
  ['dogecoin', 'doge-dogecoin', 'DOGE', 'Dogecoin'],
  ['cardano', 'ada-cardano', 'ADA', 'Cardano'],
  ['avalanche-2', 'avax-avalanche', 'AVAX', 'Avalanche'],
  ['chainlink', 'link-chainlink', 'LINK', 'Chainlink'],
  ['polkadot', 'dot-polkadot', 'DOT', 'Polkadot'],
]

export async function handleMarketDataRoute(request, url, env, cors, helpers) {
  if(url.pathname==='/market/risk')return tokenRisk(request,url,cors,helpers.json)
  if(url.pathname==='/market/radar' && request.method==='GET'){
    try{return helpers.json(await radar(env.DB),200,cors)}catch{return helpers.json({success:false,error:'Position sample unavailable.'},503,cors)}
  }
  if(url.pathname==='/market/pool' && request.method==='GET'){
    const {json}=helpers
    const params=Object.fromEntries(url.searchParams)
    let endpoint
    try {endpoint=poolURL(params)} catch {return json({success:false,error:'Invalid pool.'},400,cors)}
    try {
      const payload=await publicSnapshot('pool:'+endpoint,180000,()=>provider('pool',endpoint,
        {headers:{Accept:'application/json'},signal:AbortSignal.timeout(4100)},
        async response=>poolHistory(await response.json(),params)))
      return json(payload,200,cors)
    }catch{return json({success:false,error:'No recent pool history available.'},503,cors)}
  }
  if (!['/market/overview', '/market/assets', '/market/history', '/market/search'].includes(url.pathname) || request.method !== 'GET') return null
  const { json } = helpers

  if (url.pathname === '/market/search') {
    const query = String(url.searchParams.get('q') || '').trim().slice(0, 80)
    if (query.length < 2) return json({ success: true, source: 'DEX Screener', updatedAt: new Date().toISOString(), assets: [] }, 200, cors)
    try {
      return json(await shared('search:'+query,()=>searchDexAssets(query)), 200, cors)
    } catch (error) {
      console.warn('DEX Screener search failed')
      return json({ success: false, error: 'Memecoin search is temporarily unavailable.' }, 503, cors)
    }
  }

  if (!env.DB) {
    return json({ success: false, error: 'Market data is temporarily unavailable.' }, 503, cors)
  }

  await ensureMarketCache(env.DB)
  const assetsRequest = url.pathname === '/market/assets'
  const historyRequest = url.pathname === '/market/history'
  const history = historyRequest ? historyRequestConfig(url) : null
  if (historyRequest && !history) return json({ success: false, error: 'Unsupported asset or chart range.' }, 400, cors)
  const cacheKey = historyRequest ? `${HISTORY_CACHE_PREFIX}:${history.asset.id}:${history.range}` : assetsRequest ? ASSETS_CACHE_KEY : CACHE_KEY
  const freshness = historyRequest ? HISTORY_FRESH_SECONDS : assetsRequest ? ASSETS_FRESH_SECONDS : FRESH_SECONDS
  const cached = await readCache(env.DB, cacheKey)
  const ageSeconds = cached ? Math.max(0, (Date.now() - Date.parse(cached.updated_at)) / 1000) : Infinity

  if (cached && ageSeconds <= freshness) {
    return json({ ...cachedMarketPayload(cached), cached: true }, 200, cors)
  }

  try {
    const payload = await shared(cacheKey,()=>historyRequest ? fetchMarketHistory(history) : assetsRequest ? fetchMarketAssets() : fetchMarketOverview())
    observe(url.pathname,null)
    await env.DB
      .prepare(
        `INSERT INTO maxi_market_cache(cache_key,payload_json,updated_at)
         VALUES(?,?,CURRENT_TIMESTAMP)
         ON CONFLICT(cache_key) DO UPDATE SET
           payload_json=excluded.payload_json,
           updated_at=CURRENT_TIMESTAMP`,
      )
      .bind(cacheKey, JSON.stringify(payload))
      .run()
    return json({ ...payload, cached: false, stale: !!payload.stale }, 200, cors)
  } catch (error) {
    observe(url.pathname,'unavailable')
    if (cached) {
      const payload = cachedMarketPayload(cached)
      return json(
        {
          ...payload,
          cached: true,
          stale: true,

        },
        200,
        cors,
      )
    }
    return json({ success: false, error: 'Market data is temporarily unavailable.' }, 503, cors)
  }
}

export async function searchDexAssets(query, includeChannels=false, timeout=4500) {
  const get = async url => {
    const res = await fetch(url, {headers:{Accept:'application/json'},cf:{cacheEverything:true,cacheTtl:90},signal:AbortSignal.timeout(timeout)})
    if (!res.ok) throw Error('Search provider unavailable')
    return res.json()
  }
  let pairs, source='DEX Screener', sourceUrl='https://dexscreener.com/'
  try {
    const data=await get(DEXSCREENER_API+'/search?q='+encodeURIComponent(query))
    pairs=data.pairs||[]
  } catch {
    source='GeckoTerminal'
    sourceUrl='https://www.geckoterminal.com/'
    const data=await get('https://api.geckoterminal.com/api/v2/search/pools?query='+encodeURIComponent(query)+'&include=base_token,dex,network')
    const tokens=new Map((data.included||[]).map(x=>[x.id,x.attributes]))
    pairs=(data.data||[]).map(p=>{
      const a=p.attributes, baseToken=tokens.get(p.relationships.base_token.data.id)
      return {baseToken,chainId:({eth:'ethereum',polygon_pos:'polygon',avax:'avalanche',cro:'cronos',ftm:'fantom'})[p.id.slice(0,-a.address.length-1)]||p.id.slice(0,-a.address.length-1),pairAddress:a.address,dexId:p.relationships.dex?.data?.id,
        priceUsd:a.base_token_price_usd,liquidity:{usd:a.reserve_in_usd},priceChange:a.price_change_percentage,
        volume:a.volume_usd,marketCap:a.market_cap_usd,info:{imageUrl:baseToken?.image_url}}
    })
  }
  const byToken = new Map()
  for (const pair of pairs) {
    const token = pair?.baseToken
    const address = String(token?.address || '').trim()
    const chainId = String(pair?.chainId || '').trim().toLowerCase()
    const liquidityUsd = finiteOrNull(pair?.liquidity?.usd)
    const priceUsd = finiteOrNull(pair?.priceUsd)
    if (!/^[a-z0-9._-]{2,120}$/i.test(address) || !/^[a-z0-9-]{1,32}$/.test(chainId) || !/^[a-z0-9._-]{1,24}$/i.test(token?.symbol||'') || !(priceUsd>0) || (liquidityUsd || 0) < 5000) continue
    const key = `${chainId}:${address}`
    const normalized = {
      id: key,
      assetKey: key,
      chainId,
      tokenAddress: address,
      pairAddress: String(pair?.pairAddress || ''),
      dexId: String(pair?.dexId || ''),
      symbol: String(token?.symbol || '').trim().toUpperCase().slice(0, 24),
      name: String(token?.name || token?.symbol || 'Unknown token').trim().slice(0, 80),
      image: safeHttps(pair?.info?.imageUrl),
      priceUsd,
      change1h: finiteOrNull(pair?.priceChange?.h1),
      change24h: finiteOrNull(pair?.priceChange?.h24),
      change7d: null,
      marketCapUsd: finiteOrNull(pair?.marketCap),
      volume24hUsd: finiteOrNull(pair?.volume?.h24),
      liquidityUsd,
      url: safeHttps(pair?.url),
      source,
      unverified: true,
    }
    if(includeChannels){
      // Never render arbitrary provider URLs as proof channels.
      normalized.channels=[]
      for(const social of Array.isArray(pair?.info?.socials)?pair.info.socials:[]){
        const link=String(social?.url||'').match(/^https:\/\/(?:www\.)?(x\.com|twitter\.com|t\.me)\/([a-z0-9_]{1,32})\/?$/i)
        if(link)normalized.channels.push((link[1].toLowerCase()==='t.me'?'t.me':'x.com')+'/'+link[2].toLowerCase())
      }
    }
    const current = byToken.get(key)
    if(current){
      normalized.image ||= current.image
      current.image ||= normalized.image
    }
    if (!current || Number(normalized.liquidityUsd || 0) > Number(current.liquidityUsd || 0)) byToken.set(key, normalized)
  }
  const needle=query.replace(/^\$/,'').toUpperCase()
  const rank=a=>a.tokenAddress===query || (/^0x/i.test(query)&&a.tokenAddress.toUpperCase()===needle) ? 0 : a.symbol===needle ? 1 : a.name.toUpperCase()===needle ? 2 : 3
  const assets = [...byToken.values()]
    .sort((a, b) => rank(a)-rank(b) || Number(b.liquidityUsd || 0) - Number(a.liquidityUsd || 0))
    .slice(0, 20)
  return { success: true, source, sourceUrl, updatedAt: new Date().toISOString(), assets }
}

function historyRequestConfig(url) {
  const requested = String(url.searchParams.get('asset') || '').toLowerCase().trim()
  const asset = CURATED_ASSETS.find(([id, , symbol]) => id === requested || symbol.toLowerCase() === requested)
  const range = String(url.searchParams.get('range') || '7d').toLowerCase()
  if (!asset || !['1d', '7d', '30d', '1y'].includes(range)) return null
  return { asset: { id: asset[0], symbol: asset[2], name: asset[3] }, range }
}

async function fetchMarketHistory({ asset, range }) {
  const headers = { Accept: 'application/json', 'User-Agent': 'MaxiFriends/1.0 (maxifriends.com)' }
  try {
    return await fetchCoinbaseHistory(asset, range, headers)
  } catch {
    return fetchCoinGeckoHistory(asset, range, headers)
  }
}

async function fetchCoinGeckoHistory(asset, range, headers) {
  const days = { '1d': 1, '7d': 7, '30d': 30, '1y': 365 }[range]
  const response = await fetch(`${COINGECKO_API}/coins/${encodeURIComponent(asset.id)}/market_chart?vs_currency=usd&days=${days}`, {
    headers,
    cf: { cacheEverything: true, cacheTtl: HISTORY_FRESH_SECONDS },
  })
  if (!response.ok) throw new Error(`CoinGecko history returned ${response.status}`)
  const payload = await response.json()
  const raw = Array.isArray(payload?.prices) ? payload.prices : []
  const points = raw.map(([timestamp, price]) => ({ timestamp: Number(timestamp), price: finiteOrNull(price) })).filter((point) => Number.isFinite(point.timestamp) && point.price !== null)
  if (points.length < 2) throw new Error('CoinGecko history was incomplete')
  return historyPayload(asset, range, points, 'CoinGecko', 'https://www.coingecko.com/')
}

async function fetchCoinbaseHistory(asset, range, headers) {
  const product = `${asset.symbol}-USD`
  const granularity = { '1d': 300, '7d': 3600, '30d': 21600, '1y': 86400 }[range]
  const url=COINBASE_API+'/products/'+encodeURIComponent(product)+'/candles?granularity='+granularity
  const get=endpoint=>provider('coinbase-candles',endpoint,
    {headers,cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':HISTORY_FRESH_SECONDS,'400-599':0}}})
  const rows=await get(url)
  let points=candles(rows,'coinbase')
  // The default response size varies by provider. Request only missing days.
  if(range==='1y' && points.length){
    const first=points[0].timestamp
    const start=points.at(-1).timestamp-365*86400000
    if(first>start && first-start<300*86400000){
      const params=new URLSearchParams({start:new Date(start).toISOString(),end:new Date(first).toISOString()})
      try{
        const older=await get(url+'&'+params)
        points=candles([...older,...rows],'coinbase')
      }catch{ /* preserve the dated partial series */ }
    }
  }
  return seriesPayload(asset,range,points,'Coinbase Exchange','https://www.coinbase.com/',granularity*1000)
}

export function historyPayload(asset,range,points,source,sourceUrl){
  const unique=new Map()
  for(const p of points)if(Number.isFinite(p.timestamp)&&p.timestamp<=Date.now()&&p.price>0)unique.set(p.timestamp,p)
  const sorted=[...unique.values()].sort((a,b)=>a.timestamp-b.timestamp)
  const intervals=sorted.slice(1).map((p,i)=>p.timestamp-sorted[i].timestamp).sort((a,b)=>a-b)
  return seriesPayload(asset,range,sorted,source,sourceUrl,intervals[Math.floor(intervals.length/2)])
}

async function ensureMarketCache(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS maxi_market_cache(
        cache_key TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
    )
    .run()
}

async function readCache(db, cacheKey = CACHE_KEY) {
  return db.prepare(`SELECT payload_json,updated_at FROM maxi_market_cache WHERE cache_key=?`).bind(cacheKey).first()
}

// Older cached Coinbase directories used array positions as ranks.
function cachedMarketPayload(row) {
  const payload = JSON.parse(row.payload_json)
  if (payload.source === 'Coinbase Exchange' && Array.isArray(payload.assets)) {
    for (const asset of payload.assets) if ('rank' in asset) asset.rank = null
  }
  return payload
}

function validPrice(value) {
  return (typeof value === 'string' || typeof value === 'number') && finiteOrNull(value) > 0
}

async function fetchMarketAssets() {
  const headers = { Accept: 'application/json', 'User-Agent': 'MaxiFriends/1.0 (maxifriends.com)' }
  try {
    return await fetchCoinGeckoAssets(headers)
  } catch (coinGeckoError) {
    console.warn('CoinGecko asset directory failed; trying CoinPaprika')
    try {
      return await fetchCoinPaprikaAssets(headers)
    } catch (coinPaprikaError) {
      console.warn('CoinPaprika asset directory failed; trying Coinbase')
      return fetchCoinbaseAssets(headers)
    }
  }
}

async function fetchCoinGeckoAssets(headers) {
  const ids = CURATED_ASSETS.map(([id]) => id).join(',')
  const url = `${COINGECKO_API}/coins/markets?vs_currency=usd&ids=${ids}&order=market_cap_desc&per_page=${CURATED_ASSETS.length}&page=1&sparkline=true&price_change_percentage=1h,24h,7d`
  const response = await fetch(url, { headers, cf: { cacheEverything: true, cacheTtl: ASSETS_FRESH_SECONDS } })
  if (!response.ok) throw new Error(`CoinGecko assets returned ${response.status}`)
  const payload = await response.json()
  const rows = Array.isArray(payload) ? payload.filter(item => validPrice(item?.current_price)) : []
  if (rows.length < 3) throw new Error('CoinGecko assets were incomplete')
  return {
    success: true,
    source: 'CoinGecko',
    sourceUrl: 'https://www.coingecko.com/',
    updatedAt: new Date().toISOString(),
    assets: rows.map((item) => ({
      id: String(item.id),
      symbol: String(item.symbol || '').toUpperCase(),
      name: String(item.name || item.symbol || ''),
      image: safeHttps(item.image),
      priceUsd: finiteOrNull(item.current_price),
      change1h: finiteOrNull(item.price_change_percentage_1h_in_currency),
      change24h: finiteOrNull(item.price_change_percentage_24h_in_currency),
      change7d: finiteOrNull(item.price_change_percentage_7d_in_currency),
      marketCapUsd: finiteOrNull(item.market_cap),
      volume24hUsd: finiteOrNull(item.total_volume),
      rank: finiteOrNull(item.market_cap_rank),
      high24h: finiteOrNull(item.high_24h),
      low24h: finiteOrNull(item.low_24h),
      sparkline: Array.isArray(item.sparkline_in_7d?.price) ? item.sparkline_in_7d.price.map(finiteOrNull).filter((x) => x !== null).slice(-168) : [],
    })),
  }
}

async function fetchCoinPaprikaAssets(headers) {
  const responses = await Promise.all(
    CURATED_ASSETS.map(([, paprikaId]) =>
      fetch(`${COINPAPRIKA_API}/tickers/${paprikaId}?quotes=USD`, {
        headers,
        cf: { cacheEverything: true, cacheTtl: ASSETS_FRESH_SECONDS },
      }),
    ),
  )
  const assets = []
  for (let index = 0; index < responses.length; index += 1) {
    const response = responses[index]
    if (!response.ok) continue
    const item = await response.json()
    const quote = item?.quotes?.USD || {}
    if (!validPrice(quote.price)) continue
    const [id, , symbol, name] = CURATED_ASSETS[index]
    assets.push({
      id,
      symbol,
      name,
      image: '',
      priceUsd: finiteOrNull(quote.price),
      change1h: finiteOrNull(quote.percent_change_1h),
      change24h: finiteOrNull(quote.percent_change_24h),
      change7d: finiteOrNull(quote.percent_change_7d),
      marketCapUsd: finiteOrNull(quote.market_cap),
      volume24hUsd: finiteOrNull(quote.volume_24h),
      rank: finiteOrNull(item.rank),
      high24h: null,
      low24h: null,
      sparkline: [],
    })
  }
  if (assets.length < 3) throw new Error('CoinPaprika asset directory was incomplete')
  return {
    success: true,
    source: 'CoinPaprika',
    sourceUrl: 'https://coinpaprika.com/',
    updatedAt: new Date().toISOString(),
    assets: assets.sort((a, b) => (a.rank || 9999) - (b.rank || 9999)),
  }
}

async function fetchCoinbaseAssets(headers) {
  const products = [
    ['BTC-USD', 'bitcoin', 'BTC', 'Bitcoin'],
    ['ETH-USD', 'ethereum', 'ETH', 'Ethereum'],
    ['SOL-USD', 'solana', 'SOL', 'Solana'],
    ['XRP-USD', 'ripple', 'XRP', 'XRP'],
    ['DOGE-USD', 'dogecoin', 'DOGE', 'Dogecoin'],
    ['ADA-USD', 'cardano', 'ADA', 'Cardano'],
    ['AVAX-USD', 'avalanche-2', 'AVAX', 'Avalanche'],
    ['LINK-USD', 'chainlink', 'LINK', 'Chainlink'],
    ['DOT-USD', 'polkadot', 'DOT', 'Polkadot'],
  ]
  const results = await Promise.all(products.map(async ([product, id, symbol, name]) => {
    const response = await fetch(`${COINBASE_API}/products/${product}/stats`, {
      headers,
      cf: { cacheEverything: true, cacheTtl: ASSETS_FRESH_SECONDS },
    })
    if (!response.ok) return null
    const item = await response.json()
    const price = Number(item?.last), open = Number(item?.open), baseVolume = finiteOrNull(item?.volume)
    if (!validPrice(item?.last)) return null
    return {
      id, symbol, name, image: '', priceUsd: price, change1h: null,
      change24h: Number.isFinite(open) && open > 0 ? ((price - open) / open) * 100 : null,
      change7d: null, marketCapUsd: null,
      volume24hUsd: Number.isFinite(baseVolume) ? baseVolume * price : null,
      rank: null, high24h: finiteOrNull(item?.high), low24h: finiteOrNull(item?.low), sparkline: [],
    }
  }))
  const assets = results.filter(Boolean)
  if (assets.length < 3) throw new Error('Coinbase asset directory was incomplete')
  return { success: true, source: 'Coinbase Exchange', sourceUrl: 'https://www.coinbase.com/', updatedAt: new Date().toISOString(), assets }
}

async function fetchMarketOverview() {
  const headers = { Accept: 'application/json', 'User-Agent': 'MaxiFriends/1.0 (maxifriends.com)' }
  const sentimentPromise = fetch(FEAR_GREED_API, { headers, cf: { cacheEverything: true, cacheTtl: 600 } })
    .then(async (response) => (response.ok ? response.json() : null))
    .catch(() => null)
  let core
  try {
    core = await fetchCoinGecko(headers)
  } catch (coinGeckoError) {
    console.warn('CoinGecko market refresh failed; trying CoinPaprika')
    try {
      core = await fetchCoinPaprika(headers)
    } catch (coinPaprikaError) {
      console.warn('CoinPaprika market refresh failed; trying Coinbase')
      core = await fetchCoinbase(headers)
      try {
        const res=await fetch(COINPAPRIKA_API+'/global',{headers,signal:AbortSignal.timeout(2500),cf:{cacheEverything:true,cacheTtl:180}})
        if(res.ok){
          const g=await res.json()
          if(g.market_cap_usd>0) {
            core.global={marketCapUsd:g.market_cap_usd,volume24hUsd:g.volume_24h_usd,btcDominance:g.bitcoin_dominance_percentage,marketCapChange24h:g.market_cap_change_24h}
            core.source+=' + CoinPaprika'
          }
        }
      } catch { /* Individual quotes remain available. */ }
    }
  }
  const sentiment = normalizeSentiment(await sentimentPromise)
  return { ...core, sentiment }
}

async function fetchCoinGecko(headers) {
  const priceUrl =
    `${COINGECKO_API}/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd` +
    '&include_market_cap=true&include_24hr_vol=true&include_24hr_change=true&include_last_updated_at=true'

  const [pricesResponse, globalResponse] = await Promise.all([
    fetch(priceUrl, { headers, cf: { cacheEverything: true, cacheTtl: FRESH_SECONDS } }),
    fetch(`${COINGECKO_API}/global`, { headers, cf: { cacheEverything: true, cacheTtl: FRESH_SECONDS } }),
  ])

  if (!pricesResponse.ok || !globalResponse.ok) {
    throw new Error(`Market provider returned ${pricesResponse.status}/${globalResponse.status}`)
  }

  const [prices, globalPayload] = await Promise.all([pricesResponse.json(), globalResponse.json()])
  const global = globalPayload?.data || {}
  const config = [
    ['bitcoin', 'BTC', 'Bitcoin'],
    ['ethereum', 'ETH', 'Ethereum'],
    ['solana', 'SOL', 'Solana'],
  ]
  const assets = config.map(([id, symbol, name]) => {
    const item = prices?.[id]
    if (!item || !validPrice(item.usd)) throw new Error(`Missing ${symbol} market price`)
    return {
      id,
      symbol,
      name,
      priceUsd: Number(item.usd),
      change24h: finiteOrNull(item.usd_24h_change),
      marketCapUsd: finiteOrNull(item.usd_market_cap),
      volume24hUsd: finiteOrNull(item.usd_24h_vol),
      providerUpdatedAt: item.last_updated_at ? new Date(Number(item.last_updated_at) * 1000).toISOString() : null,
    }
  })

  return {
    success: true,
    source: 'CoinGecko',
    sourceUrl: 'https://www.coingecko.com/',
    updatedAt: new Date().toISOString(),
    assets,
    global: {
      marketCapUsd: finiteOrNull(global.total_market_cap?.usd),
      volume24hUsd: finiteOrNull(global.total_volume?.usd),
      btcDominance: finiteOrNull(global.market_cap_percentage?.btc),
      marketCapChange24h: finiteOrNull(global.market_cap_change_percentage_24h_usd),
    },
  }
}

async function fetchCoinPaprika(headers) {
  const tickerIds = ['btc-bitcoin', 'eth-ethereum', 'sol-solana']
  const responses = await Promise.all([
    ...tickerIds.map((id) =>
      fetch(`${COINPAPRIKA_API}/tickers/${id}?quotes=USD`, {
        headers,
        cf: { cacheEverything: true, cacheTtl: FRESH_SECONDS },
      }),
    ),
    fetch(`${COINPAPRIKA_API}/global`, { headers, cf: { cacheEverything: true, cacheTtl: FRESH_SECONDS } }),
  ])
  if (responses.some((response) => !response.ok)) {
    throw new Error(`CoinPaprika returned ${responses.map((response) => response.status).join('/')}`)
  }
  const payloads = await Promise.all(responses.map((response) => response.json()))
  const global = payloads.pop() || {}
  const assets = payloads.map((item) => {
    const quote = item?.quotes?.USD || {}
    if (!item?.symbol || !validPrice(quote.price)) throw new Error('CoinPaprika returned incomplete data')
    return {
      id: item.id,
      symbol: String(item.symbol),
      name: String(item.name || item.symbol),
      priceUsd: Number(quote.price),
      change24h: finiteOrNull(quote.percent_change_24h),
      marketCapUsd: finiteOrNull(quote.market_cap),
      volume24hUsd: finiteOrNull(quote.volume_24h),
      providerUpdatedAt: item.last_updated || null,
    }
  })
  return {
    success: true,
    source: 'CoinPaprika',
    sourceUrl: 'https://coinpaprika.com/',
    updatedAt: new Date().toISOString(),
    assets,
    global: {
      marketCapUsd: finiteOrNull(global.market_cap_usd),
      volume24hUsd: finiteOrNull(global.volume_24h_usd),
      btcDominance: finiteOrNull(global.bitcoin_dominance_percentage),
      marketCapChange24h: finiteOrNull(global.market_cap_change_24h),
    },
  }
}

async function fetchCoinbase(headers) {
  const products = [
    ['BTC-USD', 'bitcoin', 'BTC', 'Bitcoin'],
    ['ETH-USD', 'ethereum', 'ETH', 'Ethereum'],
    ['SOL-USD', 'solana', 'SOL', 'Solana'],
  ]
  const responses = await Promise.all(
    products.map(([product]) =>
      fetch(`${COINBASE_API}/products/${product}/stats`, {
        headers,
        cf: { cacheEverything: true, cacheTtl: FRESH_SECONDS },
      }),
    ),
  )
  if (responses.some((response) => !response.ok)) {
    throw new Error(`Coinbase returned ${responses.map((response) => response.status).join('/')}`)
  }
  const payloads = await Promise.all(responses.map((response) => response.json()))
  const assets = payloads.map((item, index) => {
    const [, id, symbol, name] = products[index]
    const price = Number(item?.last)
    const open = Number(item?.open)
    const baseVolume = finiteOrNull(item?.volume)
    if (!validPrice(item?.last)) throw new Error(`Coinbase returned incomplete ${symbol} data`)
    return {
      id,
      symbol,
      name,
      priceUsd: price,
      change24h: Number.isFinite(open) && open > 0 ? ((price - open) / open) * 100 : null,
      marketCapUsd: null,
      volume24hUsd: Number.isFinite(baseVolume) ? baseVolume * price : null,
      providerUpdatedAt: new Date().toISOString(),
    }
  })
  return {
    success: true,
    source: 'Coinbase Exchange',
    sourceUrl: 'https://www.coinbase.com/',
    updatedAt: new Date().toISOString(),
    assets,
    global: {
      marketCapUsd: null,
      volume24hUsd: null,
      btcDominance: null,
      marketCapChange24h: null,
    },
  }
}

function finiteOrNull(value) {
  if (value == null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function safeHttps(value) {
  const url = String(value || '')
  return /^https:\/\//i.test(url) ? url : ''
}

function normalizeSentiment(payload) {
  const item = Array.isArray(payload?.data) ? payload.data[0] : null
  const value = finiteOrNull(item?.value)
  if (value === null) return null
  return {
    value,
    label: String(item?.value_classification || '').slice(0, 40),
    source: 'Alternative.me',
    sourceUrl: 'https://alternative.me/crypto/fear-and-greed-index/',
  }
}
