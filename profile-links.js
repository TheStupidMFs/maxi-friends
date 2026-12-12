(() => {
  const API = 'https://maxi-friends-beta.foolyonsol.workers.dev'
  const cards = ['.floor-post','.post','.person-row','.rail-person','.team-person','.comment-list article','.maxi-live-meta','.conversation article','.coworker-stack','.profile-chip']
  const selectors = cards.join(',')
  const imageSelectors = cards.map((selector) => `${selector} img`).join(',')
  const cache = new Map()

  async function profileFor(card, image) {
    const direct = card.querySelector('a[href^="/people/"]')
    if (direct) return direct.getAttribute('href')
    const name = String(image.alt || image.title || card.querySelector('b,strong')?.textContent || '').replace(/\s*(profile)?$/i, '').trim()
    if (!name || name.length > 80) return ''
    if (cache.has(name)) return cache.get(name)
    try {
      const response = await fetch(`${API}/discovery?q=${encodeURIComponent(name)}`, { cache: 'no-store' })
      const data = await response.json()
      const person = (data.items || []).find((item) => String(item.displayName || '').toLowerCase() === name.toLowerCase()) || data.items?.[0]
      const href = person?.employeeId ? `/people/${person.employeeId}` : ''
      cache.set(name, href)
      return href
    } catch { return '' }
  }

  document.addEventListener('click', async (event) => {
    const image = event.target.closest(imageSelectors)
    if (!image || image.closest('a')) return
    const card = image.closest(selectors)
    if (!card) return
    const href = await profileFor(card, image)
    if (href) location.assign(href)
  })

  function decorate() {
    document.querySelectorAll(cards.map((selector) => `${selector} img:not([data-profile-ready])`).join(',')).forEach((image) => {
      image.dataset.profileReady = '1'
      image.style.cursor = 'pointer'
      if (!image.alt) image.alt = 'Open profile'
    })
  }
  new MutationObserver(decorate).observe(document.documentElement, { childList: true, subtree: true })
  decorate()
})()
