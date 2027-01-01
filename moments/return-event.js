// Show only the start time. Keep titles, notes and chat references in Calendar.
export function upcomingEvent(plans, now) {
  if (!Array.isArray(plans) || !Number.isFinite(now) || !Number.isFinite(+new Date(now))) return null
  let at = Infinity
  for (const plan of plans) {
    const start = plan?.at
    if (!Number.isSafeInteger(start) || plan.done || start <= now || start - now > 86400000) continue
    at = Math.min(at, start)
  }
  if (at === Infinity || !Number.isFinite(+new Date(at))) return null

  // Use local calendar days, not 24-hour buckets. The spring transition can
  // put two local midnights within the next 24 hours.
  const start = new Date(at), today = new Date(now)
  const tomorrow = new Date(now)
  tomorrow.setDate(today.getDate() + 1)
  const day = start.toDateString() === today.toDateString() ? 'Today' :
    start.toDateString() === tomorrow.toDateString() ? 'Tomorrow' :
    start.toLocaleDateString('en-US', {weekday:'long'})
  const time = start.toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit', hour12:true})
  return {at, when:day + ' at ' + time}
}
