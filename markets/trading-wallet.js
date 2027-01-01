// One connection per widget lifetime. A retired widget, including any promises
// still running inside it, can never start using the next account's adapter.
function installed() {
  const phantom = window.phantom?.solana?.isPhantom ? window.phantom.solana : window.solana
  return [
    ['Phantom', phantom?.isPhantom && phantom],
    ['Solflare', window.solflare?.isSolflare && window.solflare],
    ['Backpack', window.backpack?.isBackpack && window.backpack]
  ].filter(([, wallet]) => wallet && typeof wallet.connect === 'function' &&
    typeof wallet.signTransaction === 'function')
}

const addressOf = key => typeof key === 'string' ? key : key?.toBase58?.() || ''
const changed = 'Trading wallet changed. Reconnect for a new quote.'
const disconnected = 'Trading wallet disconnected. Connect for a new quote.'

export function tradingConnection(isCurrent, onReset) {
  const handlers = new Set()
  const unlisten = []
  let provider, address = '', retired = false, connecting = false, signing = false

  function valid() {
    try {
      return !retired && !!address && isCurrent(provider) &&
        provider.isConnected !== false && provider.connected !== false &&
        addressOf(provider.publicKey) === address
    } catch {
      // Some extensions stop exposing their public key when locked.
      return false
    }
  }

  function retire() {
    retired = true
    handlers.clear()
    for (const remove of unlisten.splice(0)) {
      try { remove() } catch {}
    }
    provider = null
    address = ''
  }

  function reset(reason) {
    if (retired) return
    retire()
    onReset(reason)
  }

  function check() {
    if (address && !valid()) reset(changed)
  }

  function listen(type, fn) {
    if (!provider.on) return
    const target = provider
    const remove = target.off || target.removeListener
    target.on(type, fn)
    unlisten.push(() => remove?.call(target, type, fn))
  }

  async function connect(wallet) {
    if (connecting || address || retired) return
    if (!isCurrent(wallet)) return reset(changed)
    connecting = true
    try {
      const response = await wallet.connect()
      if (retired) return
      if (!isCurrent(wallet)) return reset(changed)
      provider = wallet
      address = addressOf(wallet.publicKey)
      if (!address || (response?.publicKey && addressOf(response.publicKey) !== address) || !valid()) {
        return reset(changed)
      }
      listen('disconnect', () => reset(disconnected))
      listen('accountChanged', key => {
        if (addressOf(key) !== address) reset(changed)
        else check()
      })
      listen('connect', check)
      if (!valid()) return reset(changed)
      for (const fn of handlers) fn(address)
      return address
    } catch (error) {
      if (address) reset(disconnected)
      throw error
    } finally {
      connecting = false
    }
  }

  const adapter = {
    get connected() { return valid() },
    get publicKey() { return valid() ? provider.publicKey : null },
    get publicKeyString() { return valid() ? address : null },
    on(type, fn) { if (!retired && type === 'connect') handlers.add(fn) },
    off(type, fn) { if (type === 'connect') handlers.delete(fn) },
    // The SDK submits only after this returns. Never expose the extension's
    // combined sign-and-send method, which would skip the second check.
    async signTransaction(tx) {
      if (signing) throw Error('A wallet request is already open.')
      const confirm = transaction => {
        if (!valid() || addressOf(transaction?.message?.staticAccountKeys?.[0]) !== address) {
          reset(changed)
          throw Error(changed)
        }
      }
      confirm(tx)
      signing = true
      try {
        const signed = await provider.signTransaction(tx)
        confirm(signed)
        return signed
      } finally {
        signing = false
        check()
      }
    }
  }
  // Detach locally. Calling the extension's disconnect() would affect other
  // consumers of the same extension, including the user's MAXI account.
  return { adapter, connect, check, retire, disconnect: () => reset(disconnected) }
}

export function mountTradingWallet(panel, { isCurrent, signedIn, reset, notice }) {
  const box = panel.querySelector('.av-wallets')
  const note = panel.querySelector('.av-quote-note')
  box.innerHTML = `
    <div class="av-identity">MAXI sign-in <strong class="av-account"></strong></div>
    <div class="av-trade">
      <div>Trading wallet<strong class="av-address">Not connected</strong></div>
      <button class="av-toggle" type="button" aria-label="Connect trading wallet" aria-expanded="false" aria-controls="av-options">Connect</button>
      <button class="av-unlink" type="button" aria-label="Disconnect trading wallet" hidden>Disconnect</button>
    </div>
    <div id="av-options" hidden><p></p><div class="av-providers"></div></div>`
  const find = selector => box.querySelector(selector)
  const toggle = find('.av-toggle'), unlink = find('.av-unlink'), options = find('#av-options')
  const identity = () => {
    find('.av-account').textContent = window.MFAccount?.identityLabel?.() || (signedIn() ? 'Signed in' : 'Guest')
  }
  const trade = tradingConnection(selected => isCurrent() &&
    installed().some(([, provider]) => provider === selected), reset)
  const events = new AbortController()
  const { signal } = events
  let watch
  identity()
  window.addEventListener('maxi:account-identity', identity, { signal })
  note.textContent = notice || 'Estimates require a connected wallet.'

  async function select(name, provider) {
    options.hidden = true
    find('.av-providers').replaceChildren()
    toggle.setAttribute('aria-expanded', 'false')
    toggle.setAttribute('aria-label', 'Connect trading wallet')
    toggle.disabled = true
    toggle.textContent = 'Connecting…'
    note.textContent = 'Confirm the trading account in '+name+'.'
    try {
      const address = await trade.connect(provider)
      if (signal.aborted || !address) return
      find('.av-address').textContent = name+' · '+address.slice(0,4)+'…'+address.slice(-4)
      toggle.hidden = true
      unlink.hidden = false
      note.textContent = 'Check this trading wallet before signing.'
      window.addEventListener('focus', trade.check, { signal })
      document.addEventListener('visibilitychange', trade.check, { signal })
      // Some extensions update publicKey without emitting accountChanged.
      watch = setInterval(trade.check, 1200)
      unlink.focus({ preventScroll: true })
    } catch (error) {
      if (!signal.aborted) note.textContent = error?.code === 4001 ?
        'Connection canceled. Your MAXI sign-in is unchanged.' : 'Could not connect. Unlock your wallet and try again.'
    } finally {
      if (!signal.aborted) {
        toggle.disabled = false
        toggle.textContent = 'Connect'
        if (!toggle.hidden) toggle.focus({ preventScroll: true })
      }
    }
  }

  toggle.onclick = () => {
    options.hidden = !options.hidden
    toggle.setAttribute('aria-expanded', String(!options.hidden))
    toggle.textContent = options.hidden ? 'Connect' : 'Close'
    toggle.setAttribute('aria-label', options.hidden ? 'Connect trading wallet' : 'Close wallet list')
    if (options.hidden) return
    const choices = installed()
    find('#av-options p').textContent = choices.length ?
      'Select the account in your wallet first. Connecting here keeps your MAXI sign-in unchanged.' :
      'Open Markets in a Solana wallet browser or install Phantom, Solflare or Backpack.'
    find('.av-providers').replaceChildren(...choices.map(([name, provider]) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.wallet = button.textContent = name
      button.onclick = () => select(name, provider)
      return button
    }))
  }
  unlink.onclick = trade.disconnect

  return {
    adapter: trade.adapter,
    ready(restoreFocus) {
      box.hidden = false
      if (restoreFocus) toggle.focus({ preventScroll: true })
    },
    dispose() {
      trade.retire()
      events.abort()
      clearInterval(watch)
      box.hidden = true
      box.replaceChildren()
    }
  }
}
