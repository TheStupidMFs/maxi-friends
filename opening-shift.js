const interval = 24 * 60 * 60 * 1000
const seen = new Map()
const keyFor = id => 'maxi.opening.' + id

// The invitation is on a rolling timer. Reward eligibility remains Pacific-day based.
export function eligible(shift, today, lastShown, now = Date.now()) {
  if (!shift?.person?.id || shift.active !== false || shift.today !== today) return false
  const recent = value => Number(value) > now - interval && Number(value) <= now
  return !recent(lastShown) && !shift.ledger?.some(row => row.entry.startsWith('punch/') && recent(row.created))
}

function remember(key) {
  const stamp = Date.now()
  seen.set(key, stamp)
  try { localStorage.setItem(key, String(stamp)) } catch {}
}

export function markClockedIn(shift) {
  if (shift.person?.id) remember(keyFor(shift.person.id))
}

const model = 'https://viewer.roastify.app?productType=CoffeeBox12oz&artworkUrl=https://storage.roastify.app/design-upload/0e360552-a251-4506-994d-76a76cb1152b.png'
function coffee(dialog) {
  const get = selector => dialog.querySelector(selector)
  const details = get('.op-coffee')
  const viewer = get('.op-viewer')
  const preview = get('.op-preview')
  const form = get('form')
  const ask = get('.op-ask')
  const status = get('output')
  const frame = get('.op-frame')
  function back() {
    frame.replaceChildren()
    viewer.hidden = true
    details.hidden = false
    get('.op-face').hidden = false
    dialog.setAttribute('aria-labelledby','op-title')
    preview.focus()
  }
  preview.onclick = () => {
    const iframe = document.createElement('iframe')
    iframe.title = 'Rotate the Clock In coffee box'
    iframe.referrerPolicy = 'no-referrer'
    iframe.src = model
    frame.replaceChildren(iframe)
    details.hidden = true
    get('.op-face').hidden = true
    dialog.setAttribute('aria-labelledby','op-model')
    viewer.hidden = false
    get('.op-back').focus()
    dialog.scrollTop = 0
  }
  get('.op-back').onclick = back
  dialog.addEventListener('cancel', event => {
    if (!viewer.hidden) { event.preventDefault(); back() }
  })
  ask.onclick = () => {
    ask.hidden = true
    form.hidden = false
    form.elements.email.focus()
    details.scrollIntoView({block:'nearest'})
  }
  form.onsubmit = async event => {
    event.preventDefault()
    const button = form.querySelector('button')
    if (button.disabled) return
    button.disabled = true
    status.textContent = 'Saving…'
    try {
      await window.MF.api('/coffee/notify', Object.fromEntries(new FormData(form)))
      form.reset()
      form.hidden = true
      status.textContent = 'You’re on the list! We’ll email you when Clock In drops.'
    } catch (err) {
      status.textContent = err.message || 'Couldn’t save your email. Try again.'
    } finally {
      button.disabled = false
      if (dialog.open && !details.hidden) status.scrollIntoView({block:'nearest'})
    }
  }
}

export function offerShift({el, shift, today, date, recorder, punch, brief, valid}) {
  if (!shift?.person?.id || !valid() || document.hidden || location.pathname !== '/' ||
      location.search || location.hash || [...document.querySelectorAll('dialog[open], [aria-modal="true"]')].some(node => node.getClientRects().length) ||
      document.activeElement?.matches('input,select,[contenteditable=true]') ||
      (document.activeElement?.matches('textarea') && document.activeElement.value)) return
  const key = keyFor(shift.person.id)
  let previous = seen.get(key)
  try {
    if (sessionStorage.getItem('mf.invite')) return
    previous = localStorage.getItem(key) || previous
  } catch {}
  if (!eligible(shift, today, previous)) return

  const dialog = document.createElement('dialog')
  if (!dialog.showModal) return
  const get = selector => dialog.querySelector(selector)
  dialog.className = 'opening-shift'
  dialog.setAttribute('aria-labelledby','op-title')
  dialog.setAttribute('aria-describedby','op-copy')
  dialog.innerHTML = `
    <div class="op-head">
      <img src="/assets/maxi-wordmark.svg" width="81" height="30" alt="MAXI">
      <time datetime="${today}">${date}</time>
      <button class="op-exit" aria-label="Close and go to the Floor">×</button>
    </div>
    <div class="op-face">
      <div class="op-art" aria-hidden="true"></div>
      <div class="op-content" aria-live="polite" aria-atomic="true">
        <div class="op-tag"></div>
        <h2 id="op-title"></h2>
        <p id="op-copy"></p>
      </div>
      <div class="op-controls">
        <button class="op-punch" autofocus>Clock in <span aria-hidden="true"><i class="mi mi-next" aria-hidden="true"></i></span></button>
        <button class="op-skip">Maybe later</button>
      </div>
      <p role="alert"></p>
    </div>
    <div class="op-coffee">
      <button class="op-preview" aria-label="View Clock In Coffee in 3D">
        <img src="/coffee/clock-in.webp" width="78" height="139" alt="">
        <span>View in 3D</span>
      </button>
      <div class="op-offer">
        <div class="op-tag">Coming soon</div>
        <h3><a href="/coffee/">Clock In Coffee</a></h3>
        <p>Colombian whole beans · 12 oz</p>
        <button class="op-ask">I’m interested</button>
      </div>
      <div class="op-signup">
        <form hidden>
          <label for="op-email">Get one email when we launch. <a href="/privacy/" target="_blank" rel="noopener">Privacy</a></label>
          <div><input id="op-email" type="email" autocomplete="email" name="email" maxlength="254" placeholder="Your email" required>
          <input hidden name="website" autocomplete="off" tabindex="-1">
          <button>Notify me</button></div>
        </form>
        <output role="status"></output>
      </div>
    </div>
    <div class="op-viewer" hidden>
      <div><button class="op-back">Back to coffee</button><a href="${model}" target="_blank" rel="noopener noreferrer">Open viewer</a></div>
      <h3 id="op-model">Clock In Coffee</h3>
      <p>Drag to rotate the box once it loads.</p>
      <div class="op-frame"></div>
    </div>`
  const action = get('.op-punch')
  const skip = get('.op-skip')
  function paint(data) {
    const active = data.active
    const name = data.person.name?.trim().split(/\s+/)[0]
    const number = Number(data.total) + (active ? 0 : 1)
    get('.op-art').innerHTML = recorder(active).replaceAll('pc-', 'op-pc-')
    get('.op-tag').textContent = 'Shift #' + String(number).padStart(3,'0')
    get('#op-title').textContent = active ? 'Clocked\nin!' : name && name.length <= 9 ? 'Ready,\n'+name+'?' : 'Ready to\nclock in?'
    const copy = get('#op-copy')
    if (active) {
      const receipt = data.receipt
      if (receipt) {
        if (receipt.title !== 'Clocked in') get('.op-tag').textContent = receipt.title
        if (receipt.type === 'saved') get('#op-title').textContent = 'Welcome\nback!'
        dialog.dataset.receipt = receipt.type
      }
      copy.textContent = receipt?.run || 'Shift recorded'
      if (receipt?.extra) {
        const bonus = document.createElement('strong')
        bonus.textContent = receipt.extra
        copy.append(bonus)
      }
    } else copy.textContent = data.streak ? 'Keep your '+data.streak+'-day streak going.' : 'Clock in to start your streak.'
  }
  paint(shift)
  coffee(dialog)
  const close = () => dialog.close()
  get('.op-exit').onclick = skip.onclick = close
  dialog.onclick = event => {
    if (event.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close()
  }
  action.onclick = async () => {
    if (!valid() || !el.isConnected) return close()
    const keyboard = action.matches(':focus-visible')
    action.disabled = true
    action.textContent = 'Clocking in…'
    get('[role=alert]').textContent = ''
    try {
      const claim = await punch()
      if (!dialog.open || !valid()) return close()
      paint(claim)
      if (claim.receipt && claim.receipt.type !== 'saved') dialog.classList.add('bell-rung')
      action.innerHTML = 'Daily brief <span aria-hidden="true"><i class="mi mi-next" aria-hidden="true"></i></span>'
      action.onclick = () => { close(); brief() }
      try {
        if (localStorage.getItem('mf.deskAfter.'+shift.person.id)) {
          action.textContent = 'Open MAXI Desk'
          action.onclick = () => { close(); location.assign('/desk/') }
        }
      } catch {}
      skip.textContent = 'Go to the Floor'
    } catch (error) {
      get('[role=alert]').textContent = error.message
      action.textContent = 'Retry clock-in'
    } finally {
      action.disabled = false
      if (keyboard && dialog.open && document.activeElement === document.body) action.focus({preventScroll:true})
    }
  }
  dialog.addEventListener('close', () => {
    dialog.remove()
    if (document.activeElement === document.body) el.querySelector('.bell-button')?.focus({preventScroll:true})
  }, {once:true})
  document.body.append(dialog)
  if (document.activeElement?.matches('textarea')) document.activeElement.blur()
  dialog.showModal()
  remember(key)
}
