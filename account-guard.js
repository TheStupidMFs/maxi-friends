// Keep pending actions and asynchronous responses tied to one signed-in session.
(() => {
  const key = 'maxi.employee.session.v1'
  const token = () => localStorage.getItem(key) || ''
  let active = token(), wallet = '', leaving = false
  localStorage.removeItem('maxiVerifiedHolderWallet')
  function clearActions() {
    for (const suffix of ['', '.pins', '.guide', '.quiet']) sessionStorage.removeItem('mf.preview.1'+suffix)
    for (const name of ['mf.pendingWatch','mf.recentPools.v1','maxi.auth.return','maxi.guest.signin']) sessionStorage.removeItem(name)
    localStorage.removeItem('maxiVerifiedHolderWallet')
  }
  function leave(remove = true, expired = false) {
    if (leaving) return
    leaving = true
    document.documentElement.hidden = true
    clearActions()
    if (remove && token() === active) localStorage.removeItem(key)
    if (expired && !token()) {
      sessionStorage.setItem('maxi.guest.signin','1')
      sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
    }
    location.replace('/')
  }
  const provider = () => window.phantom?.solana?.isPhantom ? window.phantom.solana : window.solflare?.isSolflare ? window.solflare : window.solana
  const attached = new WeakSet()
  function connect(address) {
    active = token()
    wallet = address
    const api = provider()
    if (!api || !wallet || wallet.startsWith('member:')) return
    if (api.publicKey && String(api.publicKey) !== wallet) return leave()
    if (api.on && !attached.has(api)) {
      attached.add(api)
      api.on('accountChanged', account => {
        if (active && api === provider() && String(account || '') !== wallet) leave()
      })
    }
  }
  addEventListener('storage', event => {
    if ((!event.key || event.key === key) && token() !== active) leave(false)
  })
  addEventListener('pageshow', event => {
    if (event.persisted) {
      if (token() !== active) leave(false)
      else if (active) location.reload()
    }
  })
  async function verify(address, profile, post, report) {
    const original = token()
    const check = () => {
      const pubkey = provider()?.publicKey
      if (!original || original !== token() || leaving || (pubkey && String(pubkey) !== address))
        throw Error('Wallet changed. Sign in again.')
    }
    check()
    const result = await post('/verify-holder',{walletAddress:address})
    check()
    const choices = result.qualifyingNfts || []
    if (!result.verified || !choices.length) throw Error('No Stupid MF found in this wallet. Check the account or try again after minting.')
    const dialog = document.createElement('dialog')
    dialog.className = 'mf-holder-choice'
    dialog.setAttribute('aria-labelledby','mf-nft-title')
    dialog.innerHTML = '<form method="dialog"><h2 id="mf-nft-title">Verify your Stupid MF</h2><label>Choose your NFT<select name="mint"></select></label><p>This links the selected NFT and its career to this account. A previous account using this NFT will lose access to it.</p><button value="cancel">Cancel</button> <button value="verify">Verify ownership</button></form>'
    const select = dialog.querySelector('select')
    for (const item of choices) select.add(new Option(item.name+' · '+item.mint.slice(0,5)+'…'+item.mint.slice(-4),item.mint,false,item.mint===profile?.nftMint))
    document.body.append(dialog)
    await new Promise(resolve=>{dialog.onclose=resolve;dialog.showModal()})
    const mint = select.value
    dialog.remove()
    if (dialog.returnValue !== 'verify') return false
    check()
    report('Confirming ownership…')
    const confirmed = await post('/profile/upgrade-to-holder',{walletAddress:address,nftMint:mint})
    check()
    if (!confirmed.profile?.verifiedHolder || confirmed.profile.nftMint !== mint)
      throw Error('Unable to confirm the selected NFT. Please refresh.')
    return true
  }
  // Pages serves the app shell for IDs created since the last deployment.
  // Restore the public route before React reads it, preserving filters and fragments.
  const url = new URL(location.href)
  const route = url.searchParams.get('mfRoute')
  if (url.pathname==='/' && /^\/(teams|people)\/[1-9]\d{0,11}\/?$/.test(route||'')) {
    url.pathname=route
    url.searchParams.delete('mfRoute')
    history.replaceState(history.state,'',url)
  }
  window.MFAccount = {connect, leave, verify,
    checkResponse(session, response) {
      if (!session) return
      if (session !== token() || session !== active || leaving) throw Error('Session changed.')
      if (response.status === 401) {
        leave(true, true)
        throw Error('Sign in again to continue.')
      }
    },
    start(value) { if (active && active !== value) clearActions();active = value;localStorage.setItem(key,value) },
    current: () => !leaving && token()===active }
  if (active && /^\/(live|markets|creator-studio)(?:\/|$)/.test(url.pathname)) {
    const original=active
    fetch('https://maxi-friends-beta.foolyonsol.workers.dev/auth/me',{
      headers:{Authorization:'Bearer '+original},cache:'no-store',signal:AbortSignal.timeout(9000)
    }).then(async response=>{
      window.MFAccount.checkResponse(original,response)
      if (!response.ok) return
      const data=await response.json()
      if (!leaving && original===token() && data.walletAddress) connect(data.walletAddress)
    }).catch(()=>{})
  }
})()
