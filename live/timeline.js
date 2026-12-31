// A visible card can request a still. Only a Play gesture can request a viewer
// grant. Removing the player releases HLS, the native source and token renewals.
export function attachPreview(stage, channel, api, loadPlayer = () => import('./clip.js?v=shield1')) {
  const host = stage.querySelector('.maxi-live-player')
  const button = host.querySelector('.maxi-live-play')
  const cover = button.querySelector('.maxi-live-still')
  const label = button.querySelector('.maxi-live-label')
  const slot = host.querySelector('.maxi-live-slot')
  let visible = false, disposed = false, timer, pending, run = 0, nextFrame = 0
  const active = () => !disposed && stage.isConnected && location.pathname === '/' && visible && !document.hidden

  function cancelStill() {
    clearTimeout(timer)
    if (pending) {
      pending.onload = pending.onerror = null
      pending.removeAttribute('src')
      pending = null
    }
  }

  function refreshStill() {
    if (!active() || button.hidden || pending) return
    clearTimeout(timer)
    if (nextFrame > Date.now()) {
      timer = setTimeout(refreshStill, nextFrame - Date.now())
      return
    }
    const image = pending = new Image()
    image.alt = ''
    image.crossOrigin = 'anonymous'
    image.referrerPolicy = 'origin'
    function finish(ok) {
      if (pending !== image) return
      pending = null
      clearTimeout(timer)
      if (!active() || button.hidden) return
      if (ok) cover.replaceChildren(image)
      else cover.replaceChildren()
      nextFrame = Date.now() + 32000
      timer = setTimeout(refreshStill, 32000)
    }
    image.onload = () => finish(true)
    image.onerror = () => finish(false)
    timer = setTimeout(() => finish(false), 8000)
    image.src = api + '/stream/poster?input=' + encodeURIComponent(channel.uid) + '&v=' + Math.floor(Date.now()/30000)
  }

  function stop() {
    ++run
    cancelStill()
    if (!button.hidden) return
    slot.querySelector('video')?.pause()
    slot.replaceChildren()
    slot.hidden = true
    button.hidden = false
    label.textContent = 'Resume live'
    button.setAttribute('aria-label', 'Resume ' + (channel.displayName || 'creator') + ' live')
  }

  button.onclick = async () => {
    if (button.hidden || !active()) return
    cancelStill()
    const attempt = ++run
    button.hidden = true
    slot.hidden = false
    slot.textContent = 'Opening stream…'
    try {
      const {source, trackPlayer} = await loadPlayer()
      if (run !== attempt || !active()) return
      if (!source(channel)) throw Error('Unavailable')
      const frame = document.createElement('iframe')
      frame.id = 'maxi-floor-player'
      frame.title = (channel.displayName || 'Creator') + ' live on MAXI Friends'
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
      frame.allowFullscreen = true
      frame.referrerPolicy = 'origin'
      slot.replaceChildren(frame)
      await trackPlayer(frame, channel)
    } catch {
      if (run !== attempt || !active()) return
      const link = document.createElement('a')
      link.href = '/live/?channel=' + encodeURIComponent(channel.uid)
      link.textContent = 'Open stream on Live ↗'
      slot.replaceChildren(link)
    }
  }

  function sync() {
    if (active()) refreshStill()
    else stop()
  }
  const observer = new IntersectionObserver(entries => {
    const last = entries[entries.length - 1]
    visible = last.isIntersecting && last.intersectionRatio > 0
    sync()
  }, {threshold:[0, 0.01]})
  observer.observe(host)
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('pagehide', stop)
  window.addEventListener('pageshow', sync)
  return {
    stage, uid:channel.uid,
    get playing() { return button.hidden },
    dispose() {
      disposed = true
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pagehide', stop)
      window.removeEventListener('pageshow', sync)
      button.onclick = null
      stop()
    }
  }
}
