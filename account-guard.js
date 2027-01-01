// Keep pending actions and asynchronous responses tied to one signed-in session.
(() => {
  const key = 'maxi.employee.session.v1'
  const token = () => localStorage.getItem(key) || ''
  let active = token(), wallet = '', leaving = false, cancelVerification
  // Only /auth/me supplies the MAXI identity. The wallet selected for a swap can
  // change independently, including in another tab using the same extension.
  function identityLabel() {
    if (leaving || !active || active !== token() || !wallet) return ''
    if (wallet.startsWith('member:')) return 'Email or Google'
    return /^[a-zA-Z0-9]{10,}$/.test(wallet) ? wallet.slice(0,4)+'…'+wallet.slice(-4) : 'Wallet'
  }
  function publishIdentity() {
    window.dispatchEvent?.(new Event('maxi:account-identity'))
  }
  function connect(address) {
    if (leaving || !active || active !== token()) return
    const next = typeof address === 'string' ? address : ''
    if (wallet !== next) cancelVerification?.()
    wallet = next
    publishIdentity()
  }
  localStorage.removeItem('maxiVerifiedHolderWallet')
  function clearActions() {
    for (const suffix of ['', '.pins', '.guide', '.quiet']) sessionStorage.removeItem('mf.preview.1'+suffix)
    for (const name of ['mf.pendingWatch','mf.recentPools.v1','maxi.auth.return','maxi.guest.signin']) sessionStorage.removeItem(name)
    localStorage.removeItem('maxiVerifiedHolderWallet')
  }
  function leave(remove = true, expired = false) {
    if (leaving) return
    leaving = true
    cancelVerification?.()
    wallet = ''
    publishIdentity()
    document.documentElement.hidden = true
    clearActions()
    if (remove && token() === active) localStorage.removeItem(key)
    if (expired && !token()) {
      sessionStorage.setItem('maxi.guest.signin','1')
      sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
    }
    location.replace('/')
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
  function providers() {
    return [...new Set([window.phantom?.solana, window.solflare, window.backpack, window.solana].filter(Boolean))]
  }
  const addressOf = key => typeof key === 'string' ? key : key?.toBase58?.() || ''
  function connectedKey(api) {
    if (api.isConnected === false || api.connected === false) return ''
    return addressOf(api.publicKey)
  }
  async function verify(address, profile, post, report) {
    if (cancelVerification) throw Error('Finish the open verification first.')
    const original = token()
    let api, dialog, changed = false
    const cancel = () => { changed = true; if (dialog?.open) dialog.close() }
    const switched = key => { if (addressOf(key) !== address) cancel() }
    const check = () => {
      if (!original || original !== token() || original !== active || leaving) throw Error('Session changed. Reopen Wallet & access.')
      if (!wallet || wallet.startsWith('member:') || wallet !== address)
        throw Error('Verify ownership with the wallet used to sign in to MAXI.')
      if (changed || (api && (!providers().includes(api) || connectedKey(api) !== address)))
        throw Error('Wallet changed. Switch back to your MAXI wallet '+identityLabel()+' and try again.')
    }
    async function choose(html, options) {
      dialog = document.createElement('dialog')
      dialog.className = 'mf-holder-choice'
      dialog.setAttribute('aria-labelledby','mf-nft-title')
      dialog.innerHTML = '<form method="dialog">'+html+'</form>'
      const select = dialog.querySelector('select')
      options.forEach(option=>select.add(option))
      document.body.append(dialog)
      await new Promise(resolve=>{dialog.onclose=resolve;dialog.showModal()})
      const selected = dialog.returnValue === 'verify' ? select.value : ''
      dialog.remove()
      dialog = null
      check()
      return selected
    }
    cancelVerification = cancel
    try {
      check()
      const available = providers()
      api = available.find(p=>connectedKey(p) === address)
      if (!api) {
        // Ask before reconnecting. Never connect or sign with a different
        // active account just because its provider was injected first.
        const idle = available.filter(p=>!connectedKey(p) && typeof p.connect === 'function')
        if (!idle.length) throw Error('Switch to your MAXI wallet '+identityLabel()+' in your wallet app, then try again.')
        const id = await choose(
          '<h2 id="mf-nft-title">Reconnect your MAXI wallet</h2><p>Select '+identityLabel()+' in your wallet app before connecting to verify ownership.</p><label>Wallet app<select name="provider"></select></label><button value="cancel">Cancel</button> <button value="verify">Connect</button>',
          idle.map((p,i)=>new Option(p.isPhantom?'Phantom':p.isSolflare?'Solflare':p.isBackpack?'Backpack':'Solana wallet', String(i)))
        )
        if (!id) return false
        check()
        api = idle[Number(id)]
        if (!api || !providers().includes(api)) throw Error('Reopen your MAXI wallet and try again.')
        if (!connectedKey(api)) {
          const result = await api.connect()
          if (result?.publicKey) switched(result.publicKey)
        }
      }
      check()
      api.on?.('accountChanged', switched)
      api.on?.('disconnect', cancel)
      check()
      const result = await post('/verify-holder',{walletAddress:address})
      check()
      const choices = result.qualifyingNfts || []
      if (!result.verified || !choices.length) throw Error('No Stupid MF found in this wallet. Check the account or try again after minting.')
      const mint = await choose(
        '<h2 id="mf-nft-title">Verify your Stupid MF</h2><label>Choose your NFT<select name="mint"></select></label><p>This links the selected NFT and its career to this account. A previous account using this NFT will lose access to it.</p><button value="cancel">Cancel</button> <button value="verify">Verify ownership</button>',
        choices.map(item=>new Option(item.name+' · '+item.mint.slice(0,5)+'…'+item.mint.slice(-4),item.mint,false,item.mint===profile?.nftMint))
      )
      if (!mint) return false
      check()
      report('Confirming ownership…')
      check()
      const confirmed = await post('/profile/upgrade-to-holder',{walletAddress:address,nftMint:mint})
      check()
      if (!confirmed.profile?.verifiedHolder || confirmed.profile.nftMint !== mint)
        throw Error('Unable to confirm the selected NFT. Please refresh.')
      return true
    } finally {
      cancelVerification = undefined
      dialog?.remove()
      const remove = api?.off || api?.removeListener
      remove?.call(api,'accountChanged',switched)
      remove?.call(api,'disconnect',cancel)
    }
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
  window.MFAccount = {connect, leave, verify, identityLabel,
    checkResponse(session, response) {
      if (!session) return
      if (session !== token() || session !== active || leaving) throw Error('Session changed.')
      if (response.status === 401) {
        leave(true, true)
        throw Error('Sign in again to continue.')
      }
    },
    start(value) {
      if (active !== value) {
        cancelVerification?.()
        if (active) clearActions()
        wallet = ''
      }
      active = value
      localStorage.setItem(key,value)
      publishIdentity()
    },
    current: () => !leaving && token()===active }
  if (active && /^\/(live|markets|creator-studio)(?:\/|$)/.test(url.pathname)) {
    const original=active
    fetch('https://maxi-friends-beta.foolyonsol.workers.dev/auth/me',{
      headers:{Authorization:'Bearer '+original},cache:'no-store',signal:AbortSignal.timeout(9000)
    }).then(async response=>{
      window.MFAccount.checkResponse(original,response)
      if (!response.ok) return
      const data=await response.json()
      if (!leaving && original===token() && data?.success!==false && data?.walletAddress) connect(data.walletAddress)
    }).catch(()=>{})
  }
})()
