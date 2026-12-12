const COINGECKO_API = 'https://api.coingecko.com/api/v3'
const COINPAPRIKA_API = 'https://api.coinpaprika.com/v1'
const COINBASE_API = 'https://api.exchange.coinbase.com'
const FEAR_GREED_API = 'https://api.alternative.me/fng/?limit=1&format=json'
const CACHE_KEY = 'market-overview-v1'
const FRESH_SECONDS = 90

export async function handleMarketDataRoute(request, url, env, cors, helpers) {
  if (url.pathname !== '/market/overview' || request.method !== 'GET') return null
  const { json } = helpers

  if (!env.DB) {
    return json({ success: false, error: 'Market data is temporarily unavailable.' }, 503, cors)
  }

  await ensureMarketCache(env.DB)
  const cached = await readCache(env.DB)
  const ageSeconds = cached ? Math.max(0, (Date.now() - Date.parse(cached.updated_at)) / 1000) : Infinity

  if (cached && ageSeconds <= FRESH_SECONDS) {
    return json({ ...JSON.parse(cached.payload_json), cached: true, stale: false }, 200, cors)
  }

  try {
    const payload = await fetchMarketOverview()
    await env.DB
      .prepare(
        `INSERT INTO maxi_market_cache(cache_key,payload_json,updated_at)
         VALUES(?,?,CURRENT_TIMESTAMP)
         ON CONFLICT(cache_key) DO UPDATE SET
           payload_json=excluded.payload_json,
           updated_at=CURRENT_TIMESTAMP`,
      )
      .bind(CACHE_KEY, JSON.stringify(payload))
      .run()
    return json({ ...payload, cached: false, stale: false }, 200, cors)
  } catch (error) {
    console.error('Market overview refresh failed', error)
    if (cached) {
      const payload = JSON.parse(cached.payload_json)
      return json(
        {
          ...payload,
          cached: true,
          stale: true,
          updatedAt: new Date(`${cached.updated_at.replace(' ', 'T')}Z`).toISOString(),
        },
        200,
        cors,
      )
    }
    return json({ success: false, error: 'Market data is temporarily unavailable.' }, 503, cors)
  }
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

async function readCache(db) {
  return db.prepare(`SELECT payload_json,updated_at FROM maxi_market_cache WHERE cache_key=?`).bind(CACHE_KEY).first()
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
    console.warn('CoinGecko market refresh failed; trying CoinPaprika', coinGeckoError)
    try {
      core = await fetchCoinPaprika(headers)
    } catch (coinPaprikaError) {
      console.warn('CoinPaprika market refresh failed; trying Coinbase', coinPaprikaError)
      core = await fetchCoinbase(headers)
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
    if (!item || !Number.isFinite(Number(item.usd))) throw new Error(`Missing ${symbol} market price`)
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
    if (!item?.symbol || !Number.isFinite(Number(quote.price))) throw new Error('CoinPaprika returned incomplete data')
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
    const baseVolume = Number(item?.volume)
    if (!Number.isFinite(price)) throw new Error(`Coinbase returned incomplete ${symbol} data`)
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
  const number = Number(value)
  return Number.isFinite(number) ? number : null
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
