// Only the channel service can confirm an active broadcast.
export function channelPlan(channels, requested, playing, now = Date.now()) {
  const available = channels.filter(c => c?.uid && c.enabled !== false && c.inputState !== 'disabled')
  const live = available.filter(c => c.isLive === true)
  const upcoming = available.filter(c => c.isLive !== true && Date.parse(c.nextShow) > now)
    .sort((a,b) => Date.parse(a.nextShow) - Date.parse(b.nextShow))
  const later = new Set(upcoming)
  const others = available.filter(c => c.isLive !== true && !later.has(c))
    .sort((a,b) => (a.displayName || '').localeCompare(b.displayName || ''))
  const target = available.find(c => c.uid === (requested || playing))
  const selected = live.find(c => c.uid === (requested || playing)) || (requested ? undefined : live[0])
  return {live, upcoming, ordered:[...live,...upcoming,...others], selected, target}
}

export function matchesChannel(item, query, category) {
  const fields = [item.displayName, item.title, item.category || 'Live'].join(' ').toLowerCase()
  return (!category || (item.category || 'Live') === category) &&
    query.trim().toLowerCase().replace(/^@/,'').split(/\s+/).every(word => fields.includes(word))
}

export function showTime(value) {
  return new Date(value).toLocaleString(undefined, {
    weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'
  })
}
