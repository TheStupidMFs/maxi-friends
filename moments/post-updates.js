import {stamp} from './living.js'
import {isVisiblePublicPost} from './return-picks.js?v=pulse1'

// null is an explicit guest. Wait for a known employee ID in signed-in views.
export function newPosts(rows, owner, first, since, now=Date.now()){
  if (!Array.isArray(rows) || !Number.isSafeInteger(first) || first < 0 ||
      !Number.isSafeInteger(since) || since <= 0 ||
      (owner !== null && (!Number.isSafeInteger(owner) || owner <= 0))) return []
  const posts = new Map()
  for (const post of rows) {
    if (!(post?.id > first)) continue
    // A conflicting second copy is not a trustworthy preview.
    if (posts.has(post.id) || !isVisiblePublicPost(post, now) ||
        post.employeeId === owner || stamp(post.createdAt) < since) {
      posts.set(post.id, null)
    } else posts.set(post.id, post)
  }
  return [...posts.values()].filter(Boolean).sort((a,b)=>b.id-a.id)
}

// Keep an open list still during refreshes. Remove previews if the feed
// no longer confirms the very same public text and author.
export function unchangedBatch(batch, rows, owner, since, now=Date.now()){
  const next = new Map(newPosts(rows,owner,0,since,now).map(post=>[post.id,post]))
  return batch.every(post=>{
    const live = next.get(post.id)
    return live && live.employeeId === post.employeeId && live.author === post.author &&
      live.body === post.body && live.createdAt === post.createdAt
  })
}
