import {plans,edit,exportURL,setDone,threadRef,threadPath,file as planFile} from './daily-plans.js?v=nav3'
import {PartnerPlan,communityAgenda} from './calendar/social.js?v=nav3'
// My Account runs in the same session and React tree as the Floor.
import { agenda, dayString, eventFile, notificationPath, stamp, rights } from './account-data.js?v=ticket2'

const glyphs = {
  search: 'M10 3a7 7 0 1 1-.01 0M15 15l6 6',
  done: 'M2 13l4 4L17 6M10 15l3 3L23 8',
  handshake: 'M1 6l5-3 5 1 5-1 7 3v8l-3 2M1 6v8l8 7q2 1 3-1l1 1q2 1 3-2 3 1 3-2 3 0 1-3l-7-5-4 3q-3 1-3-2l5-6m1 16-4-3m8 2-5-4m8 2-5-4M4 5v11M20 5v8',
  radio: 'M12 10a2 2 0 1 0 .01 0M7 7q-5 5 0 10M17 7q5 5 0 10M4 4q-7 8 0 16M20 4q7 8 0 16',
  heart: 'M12 21 4 13C-3 5 7 0 12 7 17 0 27 5 20 13Z',
  work: 'M3 7h18v13H3zM8 7V4h8v3M3 11q9 6 18 0M12 12v3',
  reply: 'M10 5 2 12l8 7v-5q8 0 12 5-1-11-12-11z',
  bell: 'M5 10a7 7 0 1 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 20q2 3 4 0',
  chat: 'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',
  trophy: 'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 6 5 6M18 5h4q0 6-5 6M12 15v6m-5 0h10',
  date: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 14h1m4 0h1m-6 3h1',
  wallet: 'M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14q0 2 2 2h15v-5m0-9v4m1 0h-5a2.5 2.5 0 0 0 0 5h5z',
  shield: 'M12 2l9 4v5q0 7-9 11Q3 18 3 11V6zM8 11l3 3 5-5',
  send: 'M3 3l19 9-19 9 4-9zM7 12h14',
  photo: 'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M16 7h.1',
  next: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  check: 'M4 12l5 5L20 6',
  close: 'M5 5l14 14M5 19L19 5',
  refresh: 'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  people: 'M9 4a3 3 0 1 1-.01 0M2 20v-2a7 6 0 0 1 14 0v2M16 5q6 3 0 6M18 14q4 1 4 6',
  coins: 'M12 2a10 10 0 1 1-.01 0M7 16V8l5 5 5-5v8',
  copy: 'M8 8h12v13H8zM4 16V3h12',
  clock: 'M12 2a10 10 0 1 0 .1 0M12 6v6l4 2',
}
const human = (s) =>
  String(s || '')
    .replaceAll('_', ' ')
    .replace(/^\w/, (x) => x.toUpperCase())
const num = (n) => Number(n || 0).toLocaleString()
const when = (s) =>
  stamp(s)?.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) || ''
const signed = (n) => (n > 0 ? '+' : '') + num(n)
const holder = (p) => !!(p?.verifiedHolder || p?.isHolder || p?.accountType === 'nft_holder')
const unread = (a) => !a.readAt && !a.read
const short = (s) => s.slice(0, 6) + '…' + s.slice(-5)
const group = (a) =>
  /mention|reply|follow|floor|person_update|gather|circle/.test(a.type)
    ? 'Social'
    : /message/.test(a.type)
      ? 'Messages'
      : 'Updates'

// Keep destinations in notificationPath. Labels and glyphs only describe the activity.
const noticeKinds = new Map([
  ['floor_like', ['heart', 'Like']], ['floor_reply', ['reply', 'Reply']],
  ['floor_repost', ['send', 'Repost']], ['person_update', ['people', 'Profile update']],
  ['mention', ['chat', 'Mention']], ['message', ['chat', 'Message']],
  ['stream_live', ['radio', 'Live stream']], ['voice_live', ['radio', 'Live room']],
  ['voice_scheduled', ['date', 'Scheduled room']], ['calendar', ['date', 'Calendar']],
  ['team_update', ['people', 'Team update']], ['team_request', ['people', 'Team request']],
  ['job', ['work', 'Work']], ['opportunity', ['work', 'Opportunity']],
  ['payment', ['wallet', 'Payment']], ['support', ['chat', 'Support']],
  ['moderation', ['shield', 'Moderation']], ['gather', ['people', 'Community']],
  ['circle', ['people', 'Circle']],
])
function noticeKind(x) {
  if (x.type === 'team_update' && x.title === 'Stream Shield') return ['shield', 'Live controls']
  if (x.type === 'gather' && ['New handshake', 'Handshake accepted', 'A friend says hi'].includes(x.title))
    return ['handshake', 'Handshake']
  if (x.type === 'mention' && /replied/i.test(x.title)) return ['reply', 'Reply']
  return noticeKinds.get(x.type) || [{Messages:'chat', Social:'people'}[group(x)] || 'bell', human(x.type || 'Update')]
}
function noticeAction(path) {
  if (path.startsWith('/?post=')) return 'View conversation'
  if (path.startsWith('/people/')) return 'View profile'
  if (path.startsWith('/inbox')) return 'Open messages'
  if (path.startsWith('/calendar')) return 'View calendar'
  if (path.startsWith('/teams/')) return path.endsWith('?tab=requests') ? 'Review requests' : 'View team'
  if (path.startsWith('/support/')) return 'Open support'
  if (path.startsWith('/work/')) return 'View work'
  if (path === '/wallet') return 'Open wallet'
  return 'Open'
}

export function accountPages({ React, useNavigate, get, post, useAuth, prepareImage, viewPhoto, avatar }) {
  const {
    createElement: h,
    useState: state,
    useEffect: effect,
    useLayoutEffect: layout,
    useRef: ref,
    useCallback,
  } = React
  const div = (name, ...children) => h('div', { className: 'mx-' + name }, ...children)
  const b = (x) => h('b', null, x),
    p = (x) => h('p', null, x),
    small = (x) => h('small', null, x)
  const icon = (name, size = 20) =>
    h(
      'svg',
      {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('path', { d: glyphs[name] }),
    )
  const btn = (text, onClick, cls = '', props = {}) =>
    h('button', { type: 'button', className: 'mx-btn ' + cls, onClick, ...props }, text)
  const link = (text, href, cls = '') => h('a', { className: 'mx-btn ' + cls, href }, text)
  const tool = (name, label, fn, disabled = false) =>
    btn(icon(name), fn, 'mx-icon', { 'aria-label': label, title: label, disabled })
  const status = (msg, error = false) =>
    msg && h('p', { role: error ? 'alert' : 'status', className: error ? 'mx-error' : 'mx-note' }, msg)
  const row = (key, ...children) => h('div', { className: 'mx-row', key }, ...children)
  const face = (src, label) =>
    src
      ? h('img', {
          className: 'mx-face',
          src: avatar(src),
          alt: '',
          loading: 'lazy',
          onError: (e) => {
            if (!e.currentTarget.src.endsWith('/assets/maxi-touch.png'))
              e.currentTarget.src = '/assets/maxi-touch.png'
          },
        })
      : div(
          'face',
          String(label || 'M')
            .slice(0, 1)
            .toUpperCase(),
        )
  const tabs = (name, list, value, set) =>
    h(
      'div',
      { className: 'mx-tabs', 'aria-label': name, role: 'group' },
      list.map((k) =>
        btn(typeof k === 'string' ? k : k[1], () => set(typeof k === 'string' ? k : k[0]), '', {
          key: typeof k === 'string' ? k : k[0],
          'aria-pressed': (typeof k === 'string' ? k : k[0]) === value,
        }),
      ),
    )
  const search = (text, set, label) =>
    h('input', {
      type: 'search',
      'aria-label': label,
      placeholder: label,
      value: text,
      onChange: (e) => set(e.target.value),
    })
  const empty = (title, tip, action) => div('empty', b(title), tip && p(tip), action)
  const title = (label, right) => div('title', h('h2', null, label), right)
  const head = (type, label, info, ...actions) =>
    div('header', div('emblem', icon(type, 26)), div('grow', h('h1', null, label), info && p(info)), ...actions)
  const page = (name, ...nodes) => h('section', { className: 'mx-page mx-' + name }, ...nodes)
  const jump = (glyph, label, text, url) =>
    h(
      'a',
      { className: 'mx-row mx-jump', href: url },
      div('symbol', icon(glyph)),
      div('grow', b(label), small(text)),
      icon('next', 17),
    )
  const hero = (label, large, caption, art, action) =>
    div('hero', div('heroText', small(label), h('strong', null, large), p(caption), action), art)
  function useData(path, interval) {
    const [snapshot, set] = state(null),
      [error, fail] = state(''),
      [loading, load] = state(true),
      seq = ref(0)
    const reload = useCallback(async () => {
      if (!path) return
      const id = ++seq.current
      load(true)
      try {
        const result = await get(path)
        if (seq.current === id) {
          set({ path, value: result })
          fail('')
        }
      } catch (e) {
        if (seq.current === id) fail(e.message)
      } finally {
        if (seq.current === id) load(false)
      }
    }, [path])
    layout(() => {
      set(null)
      fail('')
      load(!!path)
      if (!path) return
      reload()
      const tick = () => {
        if (!document.hidden) reload()
      }
      const timer = interval && setInterval(tick, interval)
      if (interval) document.addEventListener('visibilitychange', tick)
      return () => {
        seq.current++
        clearInterval(timer)
        document.removeEventListener('visibilitychange', tick)
      }
    }, [reload, interval])
    return { data: snapshot?.path === path ? snapshot.value : null, error, loading, reload }
  }
  const feedback = (d) =>
    d.error ? div('error', d.error, btn('Retry', d.reload)) : d.loading && !d.data ? status('Loading…') : null
  function useAction() {
    const lock = ref(false),
      [busy, wait] = state(false),
      [error, fail] = state(''),
      [note, tell] = state('')
    async function run(fn) {
      if (lock.current) return
      lock.current = true
      wait(true)
      fail('')
      tell('')
      try {
        await fn(tell)
      } catch (e) {
        fail(e.message)
      } finally {
        lock.current = false
        wait(false)
      }
    }
    return {
      run,
      busy,
      feedback: status(error, true) || status(note),
      clear: () => {
        fail('')
        tell('')
      },
    }
  }
  function Dialog({ name, children, close, busy }) {
    const node = ref()
    layout(() => {
      const d = node.current
      d.showModal()
      return () => d.close()
    }, [])
    return h(
      'dialog',
      {
        ref: node,
        className: 'mx-dialog',
        'aria-label': name,
        onCancel: (e) => {
          e.preventDefault()
          if (!busy) close()
        },
      },
      title(name, tool('close', 'Close', close, busy)),
      children,
    )
  }
  function Preferences({ initial, close, done }) {
    const [s, set] = state(initial),
      a = useAction()
    // The feed polls in the background. Compare against the settings the user opened.
    const original = ref(initial)
    const dismiss = () => {
      const dirty = Object.keys(s).some(key => {
        const before = original.current[key]
        if (key === 'teamLevel') return (s[key] || 'all') !== (before || 'all')
        if (key === 'quietStart' || key === 'quietEnd') return (s[key] || '') !== (before || '')
        return !!s[key] !== !!before
      })
      if (!dirty || window.confirm('Discard unsaved notification settings?')) close()
    }
    const patch = (field) => (e) =>
      set({ ...s, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
    const muted = s.teamLevel === 'muted'
    return h(
      Dialog,
      { name: 'Notification settings', close: dismiss, busy: a.busy },
      h(
        'form',
        {
          onSubmit: (e) => {
            e.preventDefault()
            a.run(async () => {
              await post('/notifications/preferences', s)
              done()
            })
          },
        },
        h(
          'label',
          null,
          'Updates',
          h(
            'select',
            { value: s.teamLevel, onChange: patch('teamLevel') },
            ['All updates', 'Important only', 'Mute team activity'].map((v, i) =>
              h('option', { key: v, value: ['all', 'important', 'muted'][i] }, v),
            ),
          ),
        ),
        p('Mentions and team requests stay on. Choose All updates for Floor likes and reposts.'),
        [
          ['messages', 'Messages'],
          ['jobs', 'Work'],
          ['calendar', 'Calendar'],
          ['voice', 'Voice rooms'],
          ['campaigns', 'Campaigns'],
          ['quietHours', 'Quiet hours for push alerts'],
        ].map(([key, label]) => {
          const off = muted && ['calendar', 'voice', 'campaigns'].includes(key)
          return h(
            'label',
            { className: 'mx-toggle', key },
            label,
            h('input', { type: 'checkbox', checked: !off && !!s[key], disabled: off, onChange: patch(key) }),
          )
        }),
        s.quietHours &&
          div(
            'pair',
            ...['quietStart', 'quietEnd'].map((k, i) =>
              h(
                'label',
                { key: k },
                i ? 'Until' : 'From',
                h('input', { type: 'time', required: true, value: s[k], onChange: patch(k) }),
              ),
            ),
          ),
        a.feedback,
        h('button', { className: 'mx-btn mx-yellow', disabled: a.busy }, a.busy ? 'Saving…' : 'Save settings'),
      ),
    )
  }
  function Alerts() {
    const navigate = useNavigate()
    const [tab, pick] = state('All')
    const d = useData(tab === 'Unread' ? '/notifications?unread=1' : '/notifications', 15000),
      people = useData('/discovery'),
      a = useAction()
    const [query, type] = state(''),
      [settings, show] = state(false)
    const items = d.data?.items || [],
      count = d.data?.unreadCount ?? items.filter(unread).length
    const needle = query.trim().toLowerCase()
    const visible = items.filter(
      (x) =>
        (tab === 'All' || (tab === 'Unread' ? unread(x) : group(x) === tab)) &&
        (!needle || [x.title, x.body || x.message, noticeKind(x)[1]].join(' ').toLowerCase().includes(needle)),
    )
    function timeline() {
      const today = new Date(), previous = new Date()
      previous.setDate(today.getDate() - 1)
      const buckets = new Map()
      for (const item of visible) {
        const date = stamp(item.createdAt)
        const heading = !date ? 'Earlier' : dayString(date) === dayString(today) ? 'Today' :
          dayString(date) === dayString(previous) ? 'Yesterday' : date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
        if (!buckets.has(heading)) buckets.set(heading, [])
        buckets.get(heading).push(item)
      }
      return [...buckets].flatMap(([heading,list]) => [
        h('h2', {className:'notice-day',key:'day-'+heading},heading), ...list.map(notification)
      ])
    }
    async function mark(id) {
      await post('/notifications/read', { id })
      window.dispatchEvent(new Event('mf:alerts-read'))
      await d.reload()
    }
    function notification(x) {
      const dest = notificationPath(x),
        isNew = unread(x)
      const member = people.data?.items?.find(
        (y) => y.employeeId === (x.actorEmployeeId || (['person','profile'].includes(x.targetType) ? x.targetId : null)),
      )
      const follow = member && !member.following && /follow/i.test(x.type)
      const open = () =>
        a.run(async () => {
          if (isNew) {
            try {
              await mark(x.id)
            } catch (e) {
              if (!dest) throw e
            }
          }
          if (dest === '/c/stuck/' || dest?.startsWith('/support/?')) location.assign(dest)
          else if (dest) navigate(dest)
        })
      const [glyph, label] = noticeKind(x)
      const time = stamp(x.createdAt)
      const headline = x.title === 'Your Maxi Mart shift was paid' ? 'Payment received' : x.title
      const contents = [
        h('span', {className:'notice-art', key:'art', 'data-icon':glyph, 'aria-hidden':true},
          member && face(member.avatarUrl, member.displayName),
          h('span', null, icon(glyph, member ? 14 : 23)),
        ),
        h('span', {className:'notice-copy', key:'copy'},
          h('span', {className:'notice-meta'},
            h('span', null, label),
            isNew && h('span', {className:'notice-dot'}, 'Unread'),
            time && h('time', {dateTime:time.toISOString(),title:when(x.createdAt)},
              time.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})),
          ),
          h('strong', null, headline),
          (x.body || x.message) && h('span', {className:'notice-body'}, x.body || x.message),
          dest && h('span', {className:'notice-cta'}, noticeAction(dest), icon('next',13)),
        ),
      ]
      return h(
        'article',
        { key:x.id, className:'notice-row', 'data-unread':isNew },
        dest || isNew
          ? h('button', {type:'button', className:'notice-main', onClick:open, disabled:a.busy}, ...contents)
          : h('div', {className:'notice-main'}, ...contents),
        isNew && btn(icon('check',17), () => a.run(() => mark(x.id)), 'notice-read', {
          disabled:a.busy, 'aria-label':'Mark as read', 'aria-description':headline, title:'Mark as read',
        }),
        follow &&
          btn(
            'Follow back',
            () =>
              a.run(async (tell) => {
                await post('/discovery/follow', {
                  targetEmployeeId: member.employeeId,
                  following: true,
                  notifications: false,
                })
                tell('Following ' + member.displayName)
                await people.reload()
              }),
            'mx-soft',
            { disabled: a.busy },
          ),
      )
    }
    return page(
      'alerts',
      h('header', {className:'notice-head'},
        h('div', {className:'notice-sky'},
          h('h1', null, 'Notifications'),
          h('div', {className:'notice-summary'},
            h('span', {role:'status','data-new':!!count}, d.data ? (count ? num(count) + ' unread' : 'All caught up') : ''),
            count > 0 && btn(h('span', null, icon('done',17), 'Mark all read'),
              () => a.run(() => mark(null)), 'notice-all', {disabled:a.busy}),
          ),
        ),
        h('nav', {className:'v-paths notice-links', 'aria-label':'Related pages'},
          h('a', {href:'/inbox'}, icon('chat',18), 'Messages'),
          h('a', {href:'/district/?panel=handshakes'}, icon('handshake',20), 'Handshakes'),
          h('a', {href:'/calendar'}, icon('date',18), 'Calendar'),
        ),
      ),
      h('div', {className:'notice-tools'},
        h('label', null, icon('search',19), search(query, type, 'Search notifications')),
        tool('refresh', 'Refresh notifications', d.reload, d.loading),
        d.data?.preferences && tool('tune', 'Notification settings', () => show(true)),
      ),
      h('div', {className:'notice-tabs', role:'group', 'aria-label':'Filter notifications'},
        ['All','Unread','Social','Messages','Updates'].map(name =>
          btn(name, () => pick(name), '', {key:name, 'aria-pressed':name === tab})),
      ),
      count > items.filter(unread).length && p(tab === 'Unread' ? 'Showing the latest 100 unread alerts. Mark all read includes older alerts.' : 'Use Unread to find older alerts. Mark all read includes older alerts.'),
      a.feedback,
      feedback(d),
      d.data &&
        (visible.length
          ? timeline()
          : empty(
              query ? 'No results' : tab === 'Unread' ? (count ? 'No unread alerts in recent activity' : 'All caught up') : 'No notifications here',
              query ? 'Try another name or phrase.' : 'New activity will appear here.',
              query || tab !== 'All'
                ? btn(query ? 'Clear search and filters' : 'View all', () => {
                    pick('All')
                    type('')
                  })
                : link('Browse the Floor', '/'),
            )),
      settings && d.data?.preferences &&
        h(Preferences, {
          initial: d.data.preferences,
          close: () => show(false),
          done: () => {
            show(false)
            d.reload()
          },
        }),
    )
  }

  function Photo({ id, pinned }) {
    const visible = ref(),
      [ready, load] = state(!window.IntersectionObserver)
    effect(() => {
      if (ready) return
      const watch = new IntersectionObserver(
        (entries) => {
          if (entries.some((x) => x.isIntersecting)) load(true)
        },
        { rootMargin: '200px' },
      )
      watch.observe(visible.current)
      return () => watch.disconnect()
    }, [ready])
    const d = useData(ready ? '/chat?photo=' + id : null)
    if (!ready) return h('div', { ref: visible, style: { height: 140 } }, 'Photo')
    if (!d.data) return feedback(d)
    return btn(
      h('img', { src: d.data.image, alt: 'Photo in holder chat', onLoad: pinned }),
      () => viewPhoto(d.data.image),
      'mx-photo',
      { 'aria-label': 'Expand photo' },
    )
  }
  function Chat() {
    const { profile: me } = useAuth()
    if (!holder(me))
      return page(
        'chat',
        head('lock', 'Holder chat', 'Private community room'),
        hero(
          'HOLDERS ONLY',
          'Join the conversation',
          'Verify a Stupid MF in your Solana wallet to chat with other holders.',
          icon('chat', 96),
          link('Wallet & access', '/wallet', 'mx-yellow'),
        ),
        jump('wallet', 'My Membership', 'Explore holder benefits', '/membership/'),
      )
    return h(Room, { me })
  }
  function Room({ me }) {
    const d = useData('/chat', 15000),
      a = useAction()
    const [text, type] = state(''),
      [photo, set] = state(''),
      [query, filter] = state(''),
      [find, toggle] = state(false),
      [fresh, nudge] = state(false)
    const input = ref(),
      file = ref(),
      log = ref(),
      bottom = ref(true),
      latest = ref(),
      box = ref()
    const messages = d.data?.messages || [],
      end = messages.at(-1)?.id
    const list = messages.filter((x) =>
      (x.displayName + ' ' + x.message).toLowerCase().includes(query.toLowerCase()),
    )
    function down() {
      if (!log.current) return
      log.current.scrollTop = log.current.scrollHeight
      bottom.current = true
      nudge(false)
    }
    layout(() => {
      if (!query && bottom.current) down()
      else if (!query && latest.current && end !== latest.current) nudge(true)
      latest.current = end
    }, [end, query, photo])
    effect(() => {
      const viewport = window.visualViewport
      const fit = () => {
        const node = box.current
        if (!node) return
        const top = node.getBoundingClientRect().top
        const gap = innerWidth <= 920 ? 84 : 25
        node.style.height =
          Math.max(
            300,
            (viewport?.height || innerHeight) -
              Math.max(0, top) -
              (viewport?.height < innerHeight - 100 ? 8 : gap),
          ) + 'px'
        if (bottom.current && !query) down()
      }
      fit()
      window.addEventListener('resize', fit)
      viewport?.addEventListener('resize', fit)
      return () => {
        window.removeEventListener('resize', fit)
        viewport?.removeEventListener('resize', fit)
      }
    }, [query])
    const send = () =>
      a.run(async () => {
        if (!text.trim() && !photo) return
        await post('/chat', { message: text.trim(), mediaDataUrl: photo })
        bottom.current = true
        type('')
        set('')
        filter('')
        toggle(false)
        await d.reload()
      })
    return page(
      'chat',
      h(
        'div',
        { ref: box, className: 'mx-room' },
        head(
          'chat',
          'Holder chat',
          'Private · Stupid MF holders',
          tool('tune', 'Search messages', () => {
            filter('')
            toggle(!find)
          }),
          tool('refresh', 'Refresh chat', d.reload, d.loading),
        ),
        find &&
          div(
            'tools',
            search(query, filter, 'Search recent messages'),
            btn('Done', () => {
              filter('')
              toggle(false)
              bottom.current = true
            }),
          ),
        feedback(d),
        h(
          'div',
          {
            className: 'mx-log',
            ref: log,
            role: 'log',
            'aria-label': 'Holder messages',
            onScroll: (e) => {
              const n = e.currentTarget
              bottom.current = n.scrollHeight - n.scrollTop - n.clientHeight < 56
              if (bottom.current) nudge(false)
            },
          },
          d.data &&
            !list.length &&
            empty(
              query ? 'No messages match' : 'Start the conversation',
              query ? 'Try another name or keyword.' : 'What are you watching today?',
              query ? btn('Clear search', () => filter('')) : null,
            ),
          list.map((x, i) => {
            const mine = x.mine,
              day = stamp(x.createdAt)?.toDateString()
            const id = x.id || i
            return h(
              React.Fragment,
              { key: id },
              day && day !== stamp(list[i - 1]?.createdAt)?.toDateString() && div('day', day),
              h(
                'article',
                { className: 'mx-bubble' + (mine ? ' mx-mine' : '') },
                !mine && face(x.nftImage || x.avatarUrl, x.displayName),
                div(
                  'message',
                  div(
                    'meta',
                    b(mine ? 'You' : x.displayName),
                    small(stamp(x.createdAt)?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })),
                  ),
                  x.message && p(x.message),
                  x.hasPhoto &&
                    h(Photo, {
                      id,
                      pinned: () => {
                        if (bottom.current && !query) down()
                      },
                    }),
                ),
              ),
            )
          }),
        ),
        fresh && btn('New messages', down, 'mx-soft mx-new'),
        a.feedback,
        photo &&
          div(
            'attach',
            h('img', { alt: 'Attachment', src: photo }),
            tool('close', 'Remove attachment', () => set(''), a.busy),
          ),
        div(
          'composer',
          h('input', {
            type: 'file',
            hidden: true,
            accept: 'image/jpeg,image/png,image/webp',
            ref: file,
            onChange: (e) => {
              const f = e.target.files[0]
              e.target.value = ''
              if (f) a.run(async () => set(await prepareImage(f)))
            },
          }),
          tool('photo', 'Attach a photo', () => file.current.click(), a.busy),
          h('textarea', {
            ref: input,
            placeholder: 'Message holders…',
            'aria-label': 'Message holders',
            rows: 1,
            maxLength: 240,
            value: text,
            disabled: a.busy,
            onChange: (e) => type(e.target.value),
            onKeyDown: (e) => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                matchMedia('(pointer:fine)').matches
              ) {
                e.preventDefault()
                send()
              }
            },
          }),
          btn(icon('send'), send, 'mx-yellow', {
            'aria-label': 'Send message',
            disabled: a.busy || (!text.trim() && !photo),
          }),
        ),
        div('foot', small('Posting as ' + me.displayName), small(text.length + '/240')),
      ),
    )
  }

  function Progress() {
    const { profile: me } = useAuth(),
      d = useData('/shift/state', 60000)
    const [tab, pick] = state('MAXI Bucks')
    const s = d.data,
      c = me.career || {},
      rank = c.rank || me.rank
    const active = s?.active ?? me.clockedInToday
    const days = s?.dates || [],
      balance = s?.balance
    const detail = (text) =>
      text === 'First official Maxi Mart shift.'
        ? 'Your first Maxi Friends check-in.'
        : text === 'Your MF entered the Maxi Mart employee system.'
          ? 'Your Stupid MF joined Maxi Friends.'
          : text
    const activity = c.recentActivity || [],
      badges = c.badges || []
    const progress = (label, now, goal) =>
      div(
        'meter',
        div('meta', b(label), small(num(now) + ' / ' + num(goal))),
        h('progress', { max: goal, value: Math.min(now || 0, goal), 'aria-label': label }),
      )
    const date = s?.today ? new Date(s.today + 'T12:00:00Z') : null
    const month = date && new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
    return page(
      'progress',
      head(
        'trophy',
        'My progress',
        'Your shifts, rewards and milestones',
        tool('refresh', 'Refresh progress', d.reload, d.loading),
      ),
      hero(
        active ? 'CLOCKED IN TODAY' : 'DAILY CHECK-IN',
        num(s?.streak ?? me.currentStreak) + '-day streak',
        active
          ? s?.award
            ? '+' + num(s.award) + ' MAXI Bucks today'
            : 'Your shift is recorded.'
          : 'Clock in to keep your streak going.',
        null,
        link(active ? 'View season' : 'Clock in', active ? '/seasons/' : '/shift/', 'mx-yellow'),
      ),
      feedback(d),
      div(
        'stats',
        div('stat', b(num(s?.total ?? me.totalClockIns)), small('Shifts')),
        div('stat', b(balance == null ? '—' : num(balance)), small('MAXI Bucks')),
        div('stat', b(num(c.totalXp ?? me.totalXp)), small('Total XP')),
      ),
      date &&
        div(
          'panel',
          title(
            date.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }) + ' check-ins',
            small(days.length + (days.length === 1 ? ' day' : ' days') + ' · PT'),
          ),
          div(
            'punches',
            ...Array.from({ length: month }, (_, i) => {
              const id = s.today.slice(0, 8) + String(i + 1).padStart(2, '0')
              const ok = days.includes(id),
                today = id === s.today
              return h(
                'span',
                {
                  key: id,
                  className: (ok ? 'done ' : '') + (today ? 'today' : ''),
                  title: id + (ok ? ' · Clocked in' : ''),
                  'aria-label': id + (ok ? ' clocked in' : ''),
                },
                ok ? icon('check', 15) : i + 1,
              )
            }),
          ),
        ),
      tabs('Progress history', ['MAXI Bucks', 'Rank & XP', 'Badges'], tab, pick),
      tab === 'MAXI Bucks' &&
        s &&
        div(
          'panel',
          title('Recent activity', link('MAXI HQ', '/shift/')),
          s.ledger?.length
            ? s.ledger.map((x) =>
                row(
                  x.entry,
                  div('symbol', icon('coins')),
                  div(
                    'grow',
                    b(
                      { punch: 'Daily clock-in', style: 'HQ design', task: 'Season task' }[
                        x.entry.split('/')[0]
                      ] || human(x.entry.split('/')[0]),
                    ),
                    small(
                      new Date(x.day + 'T12:00:00Z').toLocaleDateString([], {
                        timeZone: 'UTC',
                        month: 'short',
                        day: 'numeric',
                      }),
                    ),
                  ),
                  b(signed(x.amount)),
                ),
              )
            : empty('No rewards yet', 'MAXI+ members and verified Stupid MFs holders earn MAXI Bucks when they clock in.', link('View membership', '/membership/')),
        ),
      tab === 'Rank & XP' &&
        div(
          'panel',
          title(rank || 'Your rank', small(num(c.totalXp) + ' XP')),
          holder(me) && c.nextRank && c.nextRank !== rank
            ? div(
                'level',
                p('Next rank · ' + c.nextRank),
                c.nextXp > 0 && progress('XP', c.totalXp, c.nextXp),
                c.nextShifts > 0 && progress('Verified shifts', c.totalClockIns, c.nextShifts),
                c.nextMilestones > 0 && progress('Milestones', c.milestones, c.nextMilestones),
              )
            : p(c.retired ? 'You’ve reached the highest rank.' : 'Your account tracks daily shifts and streaks.'),
          title('Recent XP'),
          activity.length
            ? activity.map((x, i) =>
                row(
                  i,
                  div('grow', b(x.title), p(detail(x.detail)), small(when(x.createdAt))),
                  b(signed(x.xp) + ' XP'),
                ),
              )
            : empty('No XP recorded yet', 'New XP will show up here.'),
        ),
      tab === 'Badges' &&
        div(
          'panel',
          title('Your badges', small(num(badges.length) + ' earned')),
          badges.length
            ? badges.map((x) =>
                row(
                  x.key,
                  div('symbol', icon('trophy')),
                  div('grow', b(x.name), p(detail(x.detail)), small(when(x.earnedAt))),
                ),
              )
            : empty('No badges yet', 'Milestones you earn will appear here.'),
        ),
      jump('trophy', 'MAXI Seasons', 'Explore the leaderboard and season tasks', '/seasons/'),
      jump('clock', 'MAXI Wrapped', 'See your weekly recap', '/community/#wrapped'),
    )
  }

  function Wallet() {
    const auth = useAuth(),
      me = auth.profile,
      address = auth.wallet || '',
      linked = !!address && !address.startsWith('member:')
    const d = useData(linked ? '/shift/member' : null),
      a = useAction()
    const [visible, reveal] = state(false),
      [verification, report] = state('')
    const verified = holder(me),
      m = d.data
    const verify = () =>
      a.run(async () => {
        report('Checking your wallet…')
        try {
          if (await window.MFAccount.verify(address, me, post, report)) {
            await auth.refresh()
            await d.reload()
          }
        } finally {
          report('')
        }
      })
    return page(
      'wallet',
      head('wallet', 'Wallet & access', 'Sign-in and membership'),
      hero(
        linked ? 'SOLANA WALLET' : 'ACCOUNT SIGN-IN',
        linked ? short(address) : 'Email or Google',
        linked
          ? verified
            ? 'Stupid MF holder verified'
            : 'Holder access hasn’t been verified.'
          : 'This profile uses a separate sign-in.',
        verified && me.nftImage ? face(me.nftImage, me.displayName) : icon('wallet', 88),
        linked && btn(visible ? 'Hide address' : 'Show address', () => reveal(!visible), 'mx-yellow'),
      ),
      linked &&
        div(
          'panel',
          visible && h('code', null, address),
          div(
            'tools',
            btn(
              'Copy address',
              () =>
                a.run(async (tell) => {
                  await navigator.clipboard.writeText(address)
                  tell('Wallet address copied.')
                }),
              'mx-soft',
            ),
            h(
              'a',
              {
                href: 'https://explorer.solana.com/address/' + encodeURIComponent(address),
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'mx-btn',
              },
              'Solana Explorer',
            ),
          ),
        ),
      a.feedback,
      status(verification),
      div(
        'panel',
        title('Your access', small(verified ? 'Verified holder' : 'Member')),
        row(
          'me',
          face(me.avatarUrl || me.nftImage, me.displayName),
          div('grow', b(me.displayName), small(verified ? me.nftName || 'Stupid MF' : 'Maxi Friends profile')),
          link('Profile', '/profile'),
        ),
        linked && feedback(d),
        m &&
          row(
            'nfts',
            div('symbol', icon('coins')),
            div(
              'grow',
              b(num(m.licenses?.length) + (m.licenses?.length === 1 ? ' Stupid MF' : ' Stupid MFs')),
              small(
                m.plus?.unavailable
                  ? 'Membership refresh unavailable'
                  : (m.plus?.active ? 'MAXI+ · ' : '') + num(m.dailyBucks) + ' MAXI Bucks per daily clock-in',
              ),
            ),
            tool('refresh', 'Recheck membership', d.reload, d.loading),
          ),
        verified
          ? jump('chat', 'Holder chat', 'Private room unlocked', '/holder-chat')
          : linked
            ? div(
                'level',
                p('Verify a Stupid MF to post on the Floor and enter holder chat.'),
                btn(a.busy ? 'Checking…' : 'Verify ownership', verify, 'mx-yellow', { disabled: a.busy }),
                h(
                  'a',
                  {
                    className: 'mx-btn',
                    href: 'https://launchmynft.io/mint/stupidmaxifriends',
                    target: '_blank',
                    rel: 'noopener noreferrer',
                  },
                  'Mint a Stupid MF',
                ),
              )
            : p(
                'To use a Solana wallet, sign out and choose wallet sign-in. Wallet profiles are separate from this account.',
              ),
        jump('wallet', 'My Membership', 'See your benefits and daily rewards', '/membership/'),
      ),
      div(
        'panel',
        title('Account controls'),
        p('Never share your recovery phrase.'),
        div(
          'tools',
          btn('Account settings', () => document.dispatchEvent(new Event('maxi:account')), 'mx-soft'),
          btn(
            'Sign out',
            () => {
              if (confirm('Sign out on this device?')) window.MFAccount.leave()
            },
            'mx-danger',
          ),
        ),
      ),
    )
  }

  function PlanChat({owner,session,plan,focus}){
    const navigate=useNavigate()
    const action=useAction(),button=ref(null)
    effect(()=>{
      if(focus&&button.current){
        button.current.focus({preventScroll:true})
        button.current.closest('.mx-row')?.scrollIntoView({block:'center'})
      }
    },[focus])
    return h(React.Fragment,null,
      btn(action.busy?'Checking…':'Open chat',()=>action.run(async()=>{
        const path=await threadPath(owner,session,plan,get).catch(()=>null)
        if(!button.current?.isConnected)return
        if(!path)throw Error('Chat unavailable. Refresh Calendar or try again.')
        document.querySelector('a.dy-toast[href="/calendar"]')?.remove()
        navigate(path)
        window.scrollTo({top:0,behavior:'instant'})
      }),'mx-yellow',{ref:button,disabled:action.busy,style:{minHeight:44}}),
      action.feedback)
  }
  function Calendar() {
    const [mode,setMode]=state('Month')
    const [pivot, move] = state(() => new Date()),
      [selected, select] = state(''),
      [tab, pick] = state('All')
    const month = pivot.getMonth(),
      year = pivot.getFullYear(),
      first = new Date(year, month, 1)
    const from = new Date(year, month, 0),
      until = new Date(year, month + 1, 1)
    const d = useData('/calendar?from=' + dayString(from) + '&to=' + dayString(until), 60000)
    const teams = useData('/activity/pulse', 60000)
    const groups = useData('/token/community/directory?view=events&from='+first.getTime()+'&until='+until.getTime())
    const identity=useData('/shift/state', 300000)
    const session=window.MF?.token()
    const owner=session&&window.MFAccount?.current()!==false?identity.data?.person?.id:null
    const [focusPlan,focus]=state('')
    const [partner,setPartner]=state(null)
    const mark=useAction()
    const openPartner=(extra={})=>{
      if(!owner||!session||window.MF?.token()!==session)return
      setPartner({owner,session,...extra})
    }
    const [week, setWeek]=state(null)
    const planner=useAction()
    const openWeek=()=>planner.run(async()=>{
      if(!owner||!session)throw Error('Sign in to plan your week.')
      const {active}=await get('/desk/access')
      const view=active?(await import('./calendar/creator-week.js?v=nav3')).CreatorWeek:null
      if(session!==window.MF?.token())throw Error('Account changed. Reopen Calendar.')
      setWeek({view,session,owner})
    })
    const [,redraw]=state(0)
    effect(()=>{
      function update(e){
        redraw(n=>n+1)
        if(e.detail>0){
          const date=new Date(e.detail)
          move(date);select(dayString(date));pick('All');setMode('Agenda')
        }
      }
      window.addEventListener('mf-plans',update)
      window.addEventListener('storage',update)
      const add=()=>{
       if(owner&&session&&location.hash==='#saved'){
        history.replaceState(history.state,'',location.pathname+location.search)
        try{
          const target=sessionStorage.getItem('mf.plan.focus')
          sessionStorage.removeItem('mf.plan.focus')
          const item=plans(owner).find(x=>x.uid===target&&threadRef(owner,x))
          if(item){update({detail:item.at});focus(item.uid)}
        }catch{}
        return
       }
       if(owner&&session&&location.hash.startsWith('#checkin=')){
        const invite=location.hash
        history.replaceState(history.state,'',location.pathname+location.search)
        openPartner({invite})
        return
       }
       if(owner&&location.hash==='#week'){
        history.replaceState(history.state,'',location.pathname+location.search)
        openWeek()
        return
       }
       if(owner&&location.hash==='#add'){
        history.replaceState(history.state,'',location.pathname+location.search)
        edit(owner)
       }
      }
      add()
      window.addEventListener('hashchange',add)
      return ()=>{
        window.removeEventListener('mf-plans',update)
        window.removeEventListener('storage',update)
        window.removeEventListener('hashchange',add)
      }
    },[owner,session])
    const mine=plans(owner)
    const communities=communityAgenda(groups.data?.items)
    const all = [...agenda(d.data?.events, teams.data?.events),...communities,...mine].sort((a,b)=>a.key.localeCompare(b.key)||Number(a.start)-Number(b.start))
    const today = dayString(new Date())
    const items = all.filter((x) => tab === 'All' || x.source === tab)
    const thisMonth = dayString(first).slice(0, 7)
    const pageDays = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) =>
      dayString(new Date(year, month, i + 1)),
    )
    const days = new Set(items.map((x) => x.key))
    const filtered = items.filter((x) =>
      selected
        ? x.key === selected
        : x.key.startsWith(thisMonth) && (thisMonth !== today.slice(0, 7) || x.key >= today),
    )
    const change = (n) => {
      move(n ? new Date(year, month + n, 1) : new Date())
      select('')
    }
    function event(x) {
      const date = new Date(x.key + 'T12:00:00')
      const linked=x.source==='Mine'&&threadRef(owner,x)
      return row(
        x.uid,
        div('dateBox', small(date.toLocaleDateString([], { weekday: 'short' })), b(date.getDate())),
        div(
          'grow',
          small([x.source==='Mine'?(x.checkin?'Partner check-in':'My plan'):x.teamName || 'MAXI', x.checkin?(x.done?'Done':'Scheduled'):x.type].filter(Boolean).join(' · ')),
          h('h3', null, x.title),
          b(
            x.display +
              (x.end ? ' – ' + x.end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''),
          ),
          x.locationLabel && p(x.locationLabel),
          x.description && p(x.description),
          div(
            'buttons',
            x.checkin&&btn(x.done?'Undo completion':'Mark done',()=>mark.run(async tell=>{
              setDone(owner,session,x)
              tell(x.done?'Reopened check-in.':'Check-in complete.')
            }),x.done?'mx-soft':'mx-yellow',{disabled:mark.busy,'aria-pressed':!!x.done}),
            x.checkin&&!x.done&&x.at>Date.now()&&btn('Invite link',()=>openPartner({existing:x}),'mx-soft',{'aria-haspopup':'dialog'}),
            x.communityURL&&link(x.start>Date.now()?'RSVP & details':'Event details',x.communityURL,'mx-yellow'),
            x.communityURL&&owner&&x.start>Date.now()&&btn('Set reminder',()=>edit(owner,{starts:x.start,title:x.title.slice(0,80),type:x.type==='Livestream'?'Stream':'Meetup'})),
            linked&&h(PlanChat,{owner,session,plan:x,focus:x.uid===focusPlan}),
            x.source==='Mine' && btn('Edit',()=>edit(owner,{original:x})),
            x.source==='Mine' && x.type==='Podcast' && link('Studio','/studio/record/'),
            x.source==='Mine' && x.type==='Stream' && (typeof x.channel==='string' && x.channel ? link('View channel','/live/?channel='+encodeURIComponent(x.channel),'mx-yellow') : link('Studio','/creator-studio/')),
            linked ? btn('Export .ics',()=>{
              const url=URL.createObjectURL(new Blob([planFile(x)],{type:'text/calendar;charset=utf-8'}))
              const a=document.createElement('a')
              a.href=url
              a.download=x.uid+'.ics'
              a.click()
              setTimeout(()=>URL.revokeObjectURL(url),10000)
            },'mx-soft') : !x.unsure &&
              h(
                'a',
                {
                  className: 'mx-btn mx-soft',
                  download: x.uid + '.ics',
                  href: exportURL(x),
                },
                x.source==='Mine'?'Export .ics':'Add to calendar',
              ),
            /^https:\/\//i.test(x.eventUrl || '') &&
              h(
                'a',
                { className: 'mx-btn', href: x.eventUrl, target: '_blank', rel: 'noopener noreferrer' },
                'Event link',
              ),
            x.teamId && link('Team', '/teams/' + x.teamId),
          ),
        ),
      )
    }
    return page(
      'calendar',
      head(
        'date',
        'Calendar',
        'Your plans, communities and teams',
        tool(
          'refresh',
          'Refresh events',
          () => {
            d.reload()
            teams.reload()
            groups.reload()
          },
          d.loading || teams.loading || groups.loading,
        ),
      ),
      h('section',{className:'dy-quick'},
        h('div',null,small('MY PLANS'),h('strong',null,selected?new Date(selected+'T12:00').toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'}):'Plan your next move')),
        btn('+ Add event',()=>edit(owner,{day:selected}),'mx-yellow',{disabled:!owner}),
        h('div',{className:'dy-kinds'},...['Podcast','Stream','Meetup','Focus'].map(type=>btn(type,()=>edit(owner,{type,day:selected}),'mx-soft',{key:type,disabled:!owner}))),
        btn([h('span',{key:'label'},planner.busy?'Checking access…':'Plan a creator week'),h('span',{key:'arrow'},icon('next',17))],openWeek,'mx-week-launch',{disabled:!owner||planner.busy,'aria-haspopup':'dialog'}),
        identity.error && feedback(identity),
        small('Private to this browser · Export a plan for offline reminders')),
      planner.feedback,
      h('div',{className:'mx-plan-actions'},
        btn([h('span',{key:'icon'},icon('people')),h('span',{key:'text'},b('Partner check-in'),small('Set a time together'))],
          ()=>openPartner(),'mx-soft',{disabled:!owner,'aria-haspopup':'dialog'}),
        btn([h('span',{key:'icon'},icon('date')),h('span',{key:'text'},b('Community events'),small(groups.data?communities.length+(groups.data.more?'+':'')+' in '+pivot.toLocaleDateString([],{month:'long'}):'Browse schedules'))],
          ()=>{pick('Community');setMode('Agenda');select('');requestAnimationFrame(()=>document.querySelector('.mx-calendar .mx-month')?.scrollIntoView({block:'center'}))},'mx-soft')),
      partner&&partner.owner===owner&&partner.session===session&&h(Dialog,{name:'Partner check-in',close:()=>setPartner(null)},
        h(PartnerPlan,{React,...partner,selected,close:()=>setPartner(null)})),
      week&&week.owner===owner&&week.session===session&&h(Dialog,{name:'Plan a creator week',close:()=>setWeek(null)},
        week.view?h(week.view,{React,owner,session:week.session,selected,close:()=>setWeek(null)}):
          div('week-offer',p('Pick a topic, then schedule prep, recording and follow-up together. Export the week with reminders.'),
            p('Included with MAXI+ or a verified Stupid MF NFT. You can still add individual events for free.'),
            link('View membership','/membership/','mx-yellow'))),
      tabs('Calendar view', ['Month','Agenda'], mode, (next)=>{setMode(next);select('')}),
      tabs('Event source', ['All', 'Mine', 'Community', 'MAXI', 'Teams'], tab, pick),
      div(
        'month',
        div(
          'heading',
          h('h2', null, pivot.toLocaleDateString([], { month: 'long', year: 'numeric' })),
          btn('Today', () => change(0), 'mx-soft'),
          tool('back', 'Previous month', () => change(-1)),
          tool('next', 'Next month', () => change(1)),
        ),
        mode==='Month' && div(
          'days',
          ...['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((s) => small(s)),
          ...Array(first.getDay())
            .fill(null)
            .map(() => h('span')),
          ...pageDays.map((key, i) =>
            btn(
              i + 1,
              () => select(key === selected ? '' : key),
              (key === today ? 'mx-today ' : '') + (days.has(key) ? 'mx-has' : ''),
              {
                'aria-pressed': selected === key,
                key,
                'aria-label': key + (days.has(key) ? ', events scheduled' : ''),
              },
            ),
          ),
        ),
      ),
      div(
        'panel',
        title(
          selected
            ? new Date(selected + 'T12:00:00').toLocaleDateString([], {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })
            : thisMonth === today.slice(0, 7)
              ? 'Coming up'
              : 'This month',
          selected
            ? btn('Show all', () => select(''))
            : small(filtered.length + (filtered.length === 1 ? ' event' : ' events')),
        ),
        mark.feedback,
        ['All','MAXI'].includes(tab) && feedback(d),
        ['All','Teams'].includes(tab) && feedback(teams),
        ['All','Community'].includes(tab) && feedback(groups),
        ['All','Community'].includes(tab) && groups.data?.more && p('Showing the first 100 community events this month.'),
        filtered.length
          ? filtered.map(event)
          : ![d,teams,groups].some((feed,i)=>(tab==='All'||tab===['MAXI','Teams','Community'][i])&&(feed.loading||feed.error)) &&
              empty(
                selected ? 'Nothing scheduled that day' : tab==='Community'?'No upcoming community events this month':'No events on the calendar',
                tab==='Community'?'See scheduled events from public communities here as organizers publish them.':'Upcoming events appear here when published.',
                tab==='Community'?link('Browse communities', '/communities/'):link('Browse live streams', '/live/'),
              ),
      ),
      teams.data?.pulse &&
        div(
          'foot',
          small(num(teams.data.pulse.teamsActiveToday) + ' active teams today'),
          small(num(teams.data.pulse.liveVoiceRooms) + ' live rooms'),
        ),
    )
  }

  function EventForm({ item, close, saved }) {
    const a = useAction()
    const field = (name, label, type = 'text', props = {}) =>
      h('label', null, label, h('input', { name, type, defaultValue: item[name] || '', ...props }))
    const save = (e) => {
      e.preventDefault()
      const data = { ...item, ...Object.fromEntries(new FormData(e.currentTarget)) }
      a.run(async () => {
        if (data.endTime && (!data.startTime || data.endTime <= data.startTime))
          throw Error('Set an end time later than the start on the same day.')
        if (data.status === 'published' && !confirm('Publish this event on the public calendar?')) return
        await post('/calendar/event', data)
        saved()
      })
    }
    return h(
      Dialog,
      { name: item.id ? 'Edit event' : 'New event', close, busy: a.busy },
      h(
        'form',
        { onSubmit: save },
        field('title', 'Event title', 'text', { maxLength: 100, required: true }),
        div(
          'pair',
          field('eventDate', 'Date', 'date', {
            required: true,
            defaultValue: item.eventDate || dayString(new Date()),
          }),
          h(
            'label',
            null,
            'Category',
            h(
              'select',
              { name: 'type', defaultValue: item.type || 'Community' },
              [
                'Community',
                'Live Stream',
                'Space',
                'Content',
                'Drop',
                'Tournament',
                'Gaming',
                'Maxi University',
                'Other',
              ].map((v) => h('option', { key: v }, v)),
            ),
          ),
        ),
        div(
          'pair',
          field('startTime', 'Starts · ' + (item.timezone || 'PT'), 'time'),
          field('endTime', 'Ends · ' + (item.timezone || 'PT'), 'time'),
        ),
        field('locationLabel', 'Location', 'text', { maxLength: 100 }),
        field('eventUrl', 'Event link (optional)', 'url', { placeholder: 'https://', pattern: 'https://.+' }),
        h(
          'label',
          null,
          'Description',
          h('textarea', { name: 'description', rows: 3, maxLength: 500, defaultValue: item.description || '' }),
        ),
        h(
          'label',
          null,
          'Visibility',
          h(
            'select',
            { name: 'status', defaultValue: item.status || 'draft' },
            h('option', { value: 'draft' }, 'Draft'),
            h('option', { value: 'published' }, 'Published'),
          ),
        ),
        a.feedback,
        h('button', { className: 'mx-btn mx-yellow', disabled: a.busy }, a.busy ? 'Saving…' : 'Save event'),
      ),
    )
  }
  function Manager() {
    const { profile } = useAuth(),
      access = rights(profile?.portalRole)
    if (!access.review)
      return page(
        'manager',
        head('lock', 'Manager Tools', 'Restricted access'),
        empty(
          'Manager access required',
          'This area is limited to authorized accounts.',
          link('Back to the Floor', '/', 'mx-yellow'),
        ),
      )
    return h(Desk, { access, role: profile.portalRole })
  }
  function Desk({ access, role }) {
    const [tab, pick] = state('Reports'),
      [query, type] = state(''),
      [filter, filterBy] = state('All')
    const [event, form] = state(null),
      [decision, decide] = state(null),
      [reason, setReason] = state('')
    const a = useAction()
    const requests = {
      Reports: '/admin/moderation/queue',
      ...(access.owner ? { People: '/admin/employees' } : {}),
      ...(access.publish ? { Posts: '/admin/moderation/content', Events: '/calendar/manage' } : {}),
      Audit: '/admin/moderation/audit',
    }
    const queue = useData(requests.Reports)
    const tickets = useData(access.owner ? '/help/staff/count' : null, 15000)
    const other = useData(tab === 'Reports' ? null : requests[tab])
    const d = tab === 'Reports' ? queue : other
    const rows = d.data?.[tab === 'People' ? 'employees' : tab === 'Events' ? 'events' : 'items'] || []
    const labels = {
      Reports: 'Reported posts',
      People: 'Member access',
      Posts: 'Floor posts',
      Events: 'MAXI events',
      Audit: 'Audit trail',
    }
    const filters = {
      Reports: ['High priority', 'Other'],
      People: ['Active', 'Suspended'],
      Posts: ['Active', 'Removed'],
      Events: ['Published', 'Draft'],
    }
    function groupOf(x) {
      if (tab === 'Reports') return x.severity === 'high' ? 'High priority' : 'Other'
      if (tab === 'People') return x.status === 'ACTIVE' ? 'Active' : 'Suspended'
      if (tab === 'Posts') return x.moderationRemoved ? 'Removed' : 'Active'
      return human(x.status)
    }
    const list = rows.filter(
      (x) =>
        (filter === 'All' || groupOf(x) === filter) &&
        [
          x.displayName,
          x.employeeNumber,
          x.department,
          x.role,
          x.walletAddress,
          x.actorName,
          x.preview,
          x.action,
          x.note,
          x.title,
          x.targetId,
          x.ruleCodes?.join(' '),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    if (tab === 'Reports') list.sort((x, y) => Number(y.severity === 'high') - Number(x.severity === 'high'))
    if (tab === 'Events') list.sort((x, y) => y.eventDate.localeCompare(x.eventDate))
    const reset = (k) => {
      pick(k)
      filterBy('All')
      type('')
      a.clear()
    }
    const start = (x, action, role) => {
      a.clear()
      decide({ x, action, role })
      setReason('')
    }
    const close = () => {
      decide(null)
      setReason('')
      a.clear()
    }
    function submit() {
      a.run(async (tell) => {
        const { action, x, role } = decision
        if (action === 'Change role') await post('/admin/employees/role', { employeeId: x.id, role })
        else if (tab === 'People')
          await post('/admin/employees/status', {
            employeeId: x.id,
            status: action === 'Suspend' ? 'BANNED' : 'ACTIVE',
            note: reason.trim(),
          })
        else
          await post('/admin/moderation/action', {
            action: action.toLowerCase(),
            reason: reason.trim(),
            ...(tab === 'Reports' ? { eventId: x.id } : { targetType: x.targetType, targetId: x.id }),
          })
        decide(null)
        setReason('')
        tell('Action recorded.')
        await Promise.all([d.reload(), tab === 'Reports' ? null : queue.reload()])
      })
    }
    function render(x) {
      if (tab === 'People')
        return row(
          x.id,
          face(x.nftImage, x.displayName),
          div(
            'grow',
            b(x.displayName),
            small([x.employeeNumber, human(x.role), groupOf(x)].join(' · ')),
            x.walletAddress && !x.walletAddress.startsWith('member:') && small(short(x.walletAddress)),
            x.role !== 'manager' &&
              div(
                'buttons',
                h(
                  'select',
                  {
                    'aria-label': 'Role for ' + x.displayName,
                    value: x.role,
                    onChange: (e) => start(x, 'Change role', e.target.value),
                  },
                  ['employee', 'supervisor', 'admin'].map((k) => h('option', { value: k, key: k }, human(k))),
                ),
                x.status === 'ACTIVE'
                  ? btn('Suspend', () => start(x, 'Suspend'), 'mx-danger')
                  : btn('Restore', () => start(x, 'Restore'), 'mx-soft'),
              ),
          ),
        )
      if (tab === 'Audit')
        return row(
          x.id,
          div('symbol', icon('shield')),
          div(
            'grow',
            b(human(x.action)),
            small(
              [x.actorName || 'System', human(x.targetType) + ' #' + x.targetId, when(x.createdAt)].join(' · '),
            ),
            x.note && p(x.note),
          ),
        )
      if (tab === 'Events')
        return row(
          x.id,
          div(
            'grow',
            b(x.title),
            small(x.eventDate + ' · ' + (x.startTime || 'All day') + ' · ' + human(x.status)),
          ),
          btn('Edit', () => form(x), 'mx-soft'),
        )
      const options =
        tab === 'Posts'
          ? [x.moderationRemoved ? 'Restore' : 'Remove']
          : ['Dismiss', 'Warn', ...(access.publish ? ['Remove'] : [])]
      return row(
        x.id,
        face(x.avatarUrl, x.actorName),
        div(
          'grow',
          div('meta', b(x.actorName), small(when(x.createdAt))),
          small(
            'Post #' +
              (x.targetId || x.id) +
              ' · ' +
              (x.ruleCodes?.length ? x.ruleCodes.map(human).join(', ') : groupOf(x)),
          ),
          p(x.preview),
          div(
            'buttons',
            ...options.map((k) => btn(k, () => start(x, k), k === 'Remove' ? 'mx-danger' : 'mx-soft', { key: k })),
            !x.moderationRemoved && link('View post', '/?post=' + (x.targetId || x.id) + '&thread=1'),
          ),
        ),
      )
    }
    const pending = queue.data?.items || []
    const unsafe = decision && ['Remove', 'Suspend'].includes(decision.action)
    return page(
      'manager',
      head(
        'shield',
        'Manager Tools',
        human(role) + ' access',
        tool(
          'refresh',
          'Refresh tools',
          () => {
            d.reload()
            if (tab !== 'Reports') queue.reload()
            if (access.owner) tickets.reload()
          },
          d.loading,
        ),
      ),
      div(
        'summary',
        div(
          'grow',
          b(queue.data ? pending.length + ' open report' + (pending.length === 1 ? '' : 's') : 'Review queue'),
          small(
            queue.data
              ? pending.filter((x) => x.severity === 'high').length + ' high priority'
              : 'Floor moderation',
          ),
          access.owner && div('buttons',
            link('Support tickets' + (tickets.data?.open ? ' · ' + tickets.data.open + ' open' : ''), '/support/?desk=1', 'mx-yellow'),
            link('Streaming applications', '/creator-studio/?review=1', 'mx-yellow'),
            link('Community claims', '/c/stuck/?review=1', 'mx-yellow'),
            link('Coffee waitlist', '/coffee/interest/', 'mx-yellow'),
          ),
        ),
      ),
      tabs('Manager section', Object.keys(requests), tab, reset),
      div(
        'panel',
        title(
          labels[tab],
          tab === 'Events'
            ? btn('New event', () => form({ timezone: 'PT' }), 'mx-yellow')
            : small(num(list.length) + (list.length === 1 ? ' result' : ' results')),
        ),
        div(
          'tools',
          search(query, type, 'Search ' + tab.toLowerCase()),
          filters[tab] &&
            h(
              'select',
              { 'aria-label': 'Filter ' + tab, value: filter, onChange: (e) => filterBy(e.target.value) },
              ['All', ...filters[tab]].map((x) => h('option', { key: x }, x)),
            ),
        ),
        !decision && a.feedback,
        feedback(d),
        d.data &&
          (list.length
            ? list.map(render)
            : empty(
                query || filter !== 'All'
                  ? 'No matching results'
                  : tab === 'Reports'
                    ? 'No open reports'
                    : 'Nothing here yet',
                query || filter !== 'All' ? 'Try another filter.' : '',
                (query || filter !== 'All') && btn('Clear search and filters', () => {
                  type('')
                  filterBy('All')
                }),
              )),
      ),
      event &&
        h(EventForm, {
          item: event,
          close: () => form(null),
          saved: () => {
            form(null)
            d.reload()
          },
        }),
      decision &&
        h(
          Dialog,
          { name: decision.action, close, busy: a.busy },
          h(
            'form',
            {
              onSubmit: (e) => {
                e.preventDefault()
                submit()
              },
            },
            b(decision.x.displayName || decision.x.actorName),
            decision.x.preview && p(decision.x.preview),
            decision.role
              ? p('Change role from ' + human(decision.x.role) + ' to ' + human(decision.role) + '?')
              : h(
                  'label',
                  null,
                  'Reason for the audit trail',
                  h('textarea', {
                    required: true,
                    value: reason,
                    onChange: (e) => setReason(e.target.value),
                    maxLength: 240,
                    rows: 3,
                  }),
                ),
            a.feedback,
            h(
              'button',
              {
                className: 'mx-btn ' + (unsafe ? 'mx-danger' : 'mx-yellow'),
                disabled: a.busy || (!decision.role && !reason.trim()),
              },
              a.busy ? 'Saving…' : 'Confirm ' + decision.action.toLowerCase(),
            ),
          ),
        ),
    )
  }
  return { Alerts, Progress, Calendar, Wallet, Chat, Manager }
}
