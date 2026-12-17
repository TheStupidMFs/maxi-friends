const get = id => document.getElementById(id)
const list = document.querySelector('tbody')
const sessionKey = 'maxi.employee.session.v1'
const token = localStorage.getItem(sessionKey)
const date = new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Los_Angeles'})
let next
async function page(before) {
  const url = new URL('https://maxi-friends-beta.foolyonsol.workers.dev/coffee/interest')
  if (before) url.searchParams.set('before',before)
  const response = await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)})
  if (response.status===401 || response.status===403) throw Error('denied')
  if (!response.ok) throw Error()
  const data = await response.json()
  if (!data.success || token!==localStorage.getItem(sessionKey)) throw Error('denied')
  return data
}
function clearList() {
  get('data').hidden = true
  list.replaceChildren()
  get('total').textContent = get('week').textContent = ''
}
async function run(action) {
  get('retry').hidden = true
  get('message').textContent = 'Loading…'
  const buttons = document.querySelectorAll('button')
  buttons.forEach(button => button.disabled=true)
  try {
    if (!token) throw Error('denied')
    await action()
  } catch (error) {
    const denied = error.message==='denied'
    if (denied) clearList()
    get('message').textContent = denied ? 'Sign in as the owner through Manager Tools to view this list.' : 'Couldn’t load the waitlist. Please try again.'
    get('retry').hidden = denied || !get('data').hidden
  } finally {
    buttons.forEach(button => button.disabled=false)
  }
}
async function render(before) {
  const data = await page(before)
  if (!before) list.replaceChildren()
  for (const row of data.items) {
    const tr = list.insertRow()
    tr.insertCell().textContent = row.email
    tr.insertCell().textContent = date.format(new Date(row.joined.replace(' ','T')+'Z'))
  }
  next = data.next
  get('total').textContent = data.total
  get('week').textContent = data.week
  get('more').hidden = !next
  get('export').hidden = !data.total
  get('message').textContent = data.total ? '' : 'No signups yet.'
  get('data').hidden = false
}
async function download() {
  const rows = ['Email,Joined (UTC)']
  let cursor
  do {
    const data = await page(cursor)
    for (const row of data.items) rows.push(row.email+','+row.joined)
    cursor = data.next
  } while (cursor)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  a.download = 'maxi-coffee-waitlist.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  get('message').textContent = 'CSV prepared. Keep the file private.'
}
get('more').onclick = () => run(()=>render(next))
get('refresh').onclick = get('retry').onclick = () => run(render)
get('export').onclick = () => run(download)
window.addEventListener('pagehide',clearList)
window.addEventListener('storage',()=>{if(token!==localStorage.getItem(sessionKey)) location.reload()})
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
run(render)
