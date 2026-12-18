export function rights(role) {
  const owner = role === 'manager',
    publish = owner || role === 'admin'
  return { owner, publish, review: publish || role === 'supervisor' }
}

export function notificationPath({ type, targetType, targetId }) {
  const n = Number(targetId),
    id = Number.isSafeInteger(n) && n > 0 ? n : null
  if (targetType === 'support' || targetType === 'support_staff')
    return '/support/?' + (targetType === 'support_staff' ? 'desk' : 'tickets') + '=1' + (id ? '&ticket=' + id : '')
  if (targetType === 'stuck_community') return '/c/stuck/'
  if (['event', 'calendar'].includes(targetType)) return '/calendar'
  if (id) {
    if (['profile', 'person'].includes(targetType)) return '/people/' + id
    if (['post', 'floor_post'].includes(targetType)) return '/?post=' + id + '&thread=1'
    if (targetType === 'message') return '/inbox/' + id
    if (targetType === 'team') return '/teams/' + id + (/join|team_request/.test(type) ? '?tab=requests' : '')
    if (['job', 'payment'].includes(targetType)) return '/work/' + id
  }
  return type === 'payment' ? '/wallet' : type === 'message' ? '/inbox' : ''
}

export function stamp(v) {
  if (v == null || v === '') return null
  const value = typeof v === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d/.test(v) ? v.replace(' ', 'T') + 'Z' : v
  const date = new Date(value)
  return Number.isFinite(+date) ? date : null
}
export function dayString(d) {
  const digit = (n) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + digit(d.getMonth() + 1) + '-' + digit(d.getDate())
}
const zones = {
  PT: 'America/Los_Angeles',
  PST: 'America/Los_Angeles',
  PDT: 'America/Los_Angeles',
  ET: 'America/New_York',
  EST: 'America/New_York',
  EDT: 'America/New_York',
  CT: 'America/Chicago',
  MT: 'America/Denver',
}

// Calendar entries are wall times in the organizer's zone. Team events can
// also be ISO instants. Never silently assign an unknown zone to the viewer.
export function asInstant(day, time, zone = 'PT') {
  if (!time) return null
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: zones[zone] || zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    const target = Date.parse(day + 'T' + time.slice(0, 5) + ':00Z')
    let ms = target
    for (let i = 0; i < 4; i++) {
      const v = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value]))
      const delta = target - Date.UTC(+v.year, +v.month - 1, +v.day, +v.hour, +v.minute)
      if (delta === 0) return new Date(ms)
      ms += delta
    }
  } catch {}
  return null
}
export function agenda(official = [], teams = []) {
  const items = []
  for (const [source, rows] of [
    ['MAXI', official],
    ['Teams', teams],
  ])
    for (const x of rows) {
      if (x.status && !['published', 'active'].includes(x.status)) continue
      const day = x.eventDate || x.startsAt?.slice(0, 10),
        time = x.startTime || x.startsAt?.slice(11, 16) || ''
      if (!day || !stamp(day)) continue
      const date =
        x.startsAt && /(Z|[+-]\d\d:?\d\d)$/i.test(x.startsAt)
          ? stamp(x.startsAt)
          : asInstant(day, time, x.timezone)
      const end = asInstant(day, x.endTime, x.timezone)
      const key = date ? dayString(date) : day
      items.push({
        ...x,
        source,
        key,
        uid: source + '-' + x.id,
        start: date,
        end: date && end > date ? end : null,
        unsure: !date && !!time,
        display: date
          ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
          : time
            ? time + ' ' + (x.timezone || '')
            : 'All day',
      })
    }
  return items.sort((a, b) => a.key.localeCompare(b.key) || Number(a.start) - Number(b.start))
}
export function eventFile(item) {
  const esc = (s) =>
    String(s || '')
      .replace(/[\\,;]/g, '\\$&')
      .replace(/\r\n?|\n/g, '\\n')
  const utc = (date) =>
    date
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+Z/, 'Z')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Maxi Friends//Calendar//EN',
    'BEGIN:VEVENT',
    'UID:' + item.uid + '@maxifriends.com',
    'DTSTAMP:' + utc(new Date()),
    'SUMMARY:' + esc(item.title),
    item.start ? 'DTSTART:' + utc(item.start) : 'DTSTART;VALUE=DATE:' + item.key.replaceAll('-', ''),
  ]
  if (item.end) lines.push('DTEND:' + utc(item.end))
  if (item.description) lines.push('DESCRIPTION:' + esc(item.description))
  if (item.locationLabel) lines.push('LOCATION:' + esc(item.locationLabel))
  lines.push('URL:https://maxifriends.com/calendar', 'END:VEVENT', 'END:VCALENDAR', '')
  return lines.join('\r\n')
}
