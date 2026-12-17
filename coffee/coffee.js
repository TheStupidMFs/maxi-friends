const form = document.querySelector('#notify')
const submit = form.querySelector('button')
const statusText = document.querySelector('#status')
submit.disabled = false
form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled) return
  submit.disabled = true
  statusText.textContent = 'Saving…'
  try {
    const response = await fetch(form.action, {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
      signal: AbortSignal.timeout(12000)
    })
    if (response.status === 429) {
      statusText.textContent = 'Too many attempts. Please try again in 10 minutes.'
    } else if (response.status === 400) {
      statusText.textContent = 'Check your email address and try again.'
      form.elements.email.focus()
    } else if (response.ok && (await response.json()).success) {
      form.reset()
      form.hidden = true
      statusText.className = 'saved'
      statusText.textContent = 'You’re on the list. We’ll email you when Clock In is available.'
    } else throw Error()
  } catch {
    statusText.textContent = 'We couldn’t confirm your signup. Please try again.'
  } finally {
    submit.disabled = false
  }
})

// Keep the third-party WebGL viewer off the initial page and release it on close.
const viewer = document.querySelector('#viewer')
const frame = viewer.querySelector('.frame')
document.querySelector('#open-viewer').addEventListener('click', () => {
  const iframe = document.createElement('iframe')
  iframe.title = 'Rotate the Clock In coffee box'
  iframe.referrerPolicy = 'no-referrer'
  iframe.src = document.querySelector('#direct').href
  frame.replaceChildren(iframe)
  viewer.showModal()
})
viewer.addEventListener('close', () => frame.replaceChildren())
