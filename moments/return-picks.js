// Rank only the public rows already returned to this viewer by the Floor.
// Match interests locally. The cursor is just the newest eligible timestamp.
import {stamp} from './living.js'

const topics = {
  Art: /\b(art|artists?|artwork|illustrat(?:e|ors?|ions?)|painting|sketch(?:es|ing)?|design(?:ers?|ing)?|graphics?|logos?)\b/i,
  Crypto: /\b(crypto|bitcoin|btc|solana|ethereum|eth|memecoins?|defi|nfts?|blockchain|web3|altcoins?)\b/i,
  Tech: /\b(tech|technology|coding|developers?|software|hardware|apps?|ai|programming|apis?)\b/i,
  Business: /\b(business|founders?|startups?|entrepreneurs?|clients?|customers?|sales|revenue|brands?|marketing|hiring)\b/i,
  Media: /\b(media|podcasts?|filming|videos?|livestreams?|stream(?:s|ers?|ing)?|episodes?|interviews?|youtube|twitch|editing)\b/i
}
const positive = n => Number.isSafeInteger(n) && n > 0
const yes = value => value === true || value === 1

export function isPublicPost(post, owner, now = Date.now()) {
  return positive(owner) && isVisiblePublicPost(post, now) && post.employeeId !== owner
}

export function isVisiblePublicPost(post, now = Date.now()) {
  if (!positive(post?.id) || !positive(post.employeeId) ||
      post.mine || post.private || post.isPrivate ||
      (post.isPublic != null && !yes(post.isPublic)) || post.team || post.teamId || post.teamName ||
      post.hidden || post.isHidden || post.blocked || post.isBlocked ||
      post.restricted || post.isRestricted || post.deleted || post.isDeleted || post.deletedAt ||
      post.moderationRemoved || post.removed || post.removedAt || post.edited || post.editedAt ||
      (post.status != null && post.status !== 'active') ||
      (post.visibility != null && post.visibility !== 'public') ||
      (post.audience != null && post.audience !== 'public') ||
      typeof post.author !== 'string' || !post.author.trim() ||
      typeof post.body !== 'string' || !post.body.trim() ||
      (typeof post.createdAt !== 'string' && !positive(post.createdAt))) return false
  const at = stamp(post.createdAt)
  return positive(at) && at <= now && at > now - 48 * 3600_000
}

function interests(focus, watched) {
  const topic = typeof focus?.topic === 'string' && Object.hasOwn(topics, focus.topic) ? topics[focus.topic] : null
  const symbols = new Set()
  for (const entry of Array.isArray(watched) ? watched : []) {
    const value = entry?.symbol
    if (typeof value === 'string' && /^[a-z0-9]{1,20}$/i.test(value)) symbols.add(value.toUpperCase())
  }
  return body => {
    if (topic?.test(body)) return true
    // A matching cashtag is a topic hint, never a claim about a mint or position.
    if (symbols.size) {
      for (const [,token] of body.matchAll(/(?:^|[^\p{L}\p{N}_$])\$([a-z0-9]{1,20})(?![\p{L}\p{N}_])/giu)) {
        if (symbols.has(token.toUpperCase())) return true
      }
    }
    return false
  }
}

export function returnPicks(posts, owner, previous, now = Date.now(), {focus, watched} = {}) {
  const eligible = (Array.isArray(posts) ? posts : []).filter(p => isPublicPost(p, owner, now))
  const cursor = eligible.reduce((max, p) => Math.max(max, stamp(p.createdAt)), 0)
  const items = []
  if (!positive(previous) || previous >= now || previous >= cursor) return {cursor, items}

  const matches = interests(focus, watched)
  const rows = eligible.filter(p => stamp(p.createdAt) > previous).map(post => ({
    post, followed: yes(post.following), relevant: matches(post.body),
    replies: positive(post.commentCount), at: stamp(post.createdAt)
  }))
  rows.sort((a,b) => b.followed - a.followed || b.relevant - a.relevant ||
    b.replies - a.replies || b.at - a.at)

  const authors = new Set()
  for (const {post, followed, relevant, replies} of rows) {
    if (authors.has(post.employeeId)) continue
    authors.add(post.employeeId)
    const reason = followed ? 'Following' : relevant ? 'For you' : replies ? 'With replies' : 'On the Floor'
    items.push({post, reason})
    if (items.length === 3) break
  }
  return {cursor, items}
}
