// Store only a per-member high-water mark. Never cache post content,
// restricted posts, or a list of the people someone reads.
import {stamp} from './living.js'

function isPublicPost(p, owner, now) {
  return Number.isSafeInteger(p.id) && p.id > 0 &&
    Number.isSafeInteger(p.employeeId) && p.employeeId > 0 &&
    p.employeeId !== owner && !p.mine && !p.private && !p.isPrivate && (p.isPublic==null||!!p.isPublic) &&
    !p.team && !p.teamId && (!p.audience||p.audience==='public') &&
    (!p.visibility || p.visibility === 'public') &&
    typeof p.author === 'string' && p.author.trim() &&
    typeof p.body === 'string' && p.body.trim() &&
    stamp(p.createdAt) <= now && stamp(p.createdAt) > now - 48 * 3600_000
}

export function recapFor(posts, owner, previous, now = Date.now()) {
  const publicPosts = posts.filter(p => isPublicPost(p, owner, now))
  const cursor = Math.max(0, ...publicPosts.map(p => stamp(p.createdAt)))
  if (!Number.isSafeInteger(owner) || owner <= 0 || !Number.isFinite(previous) || previous <= 0 || previous >= now)
    return {cursor}
  const newer = publicPosts.filter(p => stamp(p.createdAt) > previous)
  // Prioritize creators this member follows, then active discussions and recency.
  newer.sort((a,b) => Number(!!b.following) - Number(!!a.following) ||
    Number(b.commentCount > 0) - Number(a.commentCount > 0) ||
    stamp(b.createdAt) - stamp(a.createdAt))
  return newer.length ? {cursor, post:newer[0]} : {cursor}
}

export function showRecap(host, posts, owner) {
  const slot = host.querySelector('.roof-pick')
  if (!slot || !Number.isSafeInteger(owner) || owner <= 0 || document.hidden) return
  const key = 'mf.floor.seen.' + owner
  let post
  try {
    const previous = Number(localStorage.getItem(key))
    const result = recapFor(posts,owner,previous)
    if (result.post && (slot.matches(':focus-within,:hover') || window.scrollY > 20 ||
        slot.dataset.spot !== 'pad' || document.querySelector('dialog[open]') ||
        new URLSearchParams(location.search).has('post'))) return
    if (result.cursor && (!previous || previous > Date.now() || result.cursor > previous))
      localStorage.setItem(key,String(result.cursor))
    post = result.post
  } catch { return }
  if (!post) return
  const recap = document.createElement('section')
  recap.className = 'roof-recap'
  recap.setAttribute('aria-label','While you were away')
  recap.innerHTML = '<a><span><small>While you were away</small><strong></strong></span><b>Read</b></a>' +
    '<button type="button" aria-label="Dismiss and show Arcade" title="Dismiss and show Arcade">' +
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path stroke="currentColor" stroke-width="2" d="M5 5l14 14M19 5L5 19"/></svg></button>'
  const link = recap.querySelector('a')
  link.href = '/?post=' + post.id + '&thread=1'
  link.querySelector('strong').textContent = post.author.trim().slice(0,44) + ' · ' + post.body.trim().replace(/\s+/g,' ').slice(0,120)
  function close() {
    recap.remove()
    slot.hidden = false
  }
  recap.querySelector('button').onclick = () => {
    close()
    slot.querySelector('.roof-feature:not([hidden])')?.focus({preventScroll:true})
  }
  slot.before(recap)
  slot.hidden = true

  // Retire this preview when access changes or an edit invalidates the excerpt.
  // Never substitute another post while someone is reading.
  return (current = []) => {
    if (!recap.isConnected) return
    const latest = current.find(p => p.id === post.id)
    const visible = latest && isPublicPost(latest,owner,Date.now())
    if (!visible || latest.employeeId !== post.employeeId ||
        latest.author !== post.author || latest.body !== post.body) close()
  }
}
