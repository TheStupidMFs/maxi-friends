import { useState } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  CircleUserRound,
  Gamepad2,
  Headphones,
  Menu,
  Mic2,
  Radio,
  Sparkles,
  UsersRound,
  X,
} from 'lucide-react'
import maxiFriendsLogo from './assets/maxi-friends-logo.png'

const upcoming = [
  { day: 'FRI', date: '11', type: 'DJ SET', name: 'Rooftop Radio', artist: 'with DJ Nova', time: '9:00 PM PST', venue: 'THE ROOFTOP', tone: 'violet' },
  { day: 'SAT', date: '12', type: 'LIVE STREAM', name: 'After Hours', artist: 'with IcyEuro', time: '8:30 PM PST', venue: 'MAXI ARCADE', tone: 'green' },
  { day: 'SUN', date: '13', type: 'ARTIST SHOWCASE', name: 'First Listen', artist: 'four emerging artists', time: '7:00 PM PST', venue: 'THE LOUNGE', tone: 'orange' },
]

const venues = [
  { name: 'The Rooftop', kind: 'DJ sets · release nights', className: 'rooftop', status: 'OPEN FRIDAYS' },
  { name: 'Maxi Arcade', kind: 'Streamers · watch parties', className: 'arcade', status: 'OPEN SATURDAYS' },
  { name: 'The Lounge', kind: 'Live artists · first listens', className: 'lounge', status: 'OPEN SUNDAYS' },
]

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [role, setRole] = useState('Member')

  return (
    <main>
      <nav className="nav shell">
        <a className="brand" href="#top" aria-label="Maxi Friends home"><img src={maxiFriendsLogo} alt="Maxi Friends" /></a>
        <div className={`nav-links ${menuOpen ? 'open' : ''}`}>
          <a href="#live">Live</a><a href="#events">Events</a><a href="#venues">Venues</a><a href="#creators">For Creators</a>
        </div>
        <div className="nav-actions">
          <button className="text-button">Sign in</button>
          <button className="pill-button">Join Maxi Friends <ArrowUpRight size={15} /></button>
          <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">{menuOpen ? <X /> : <Menu />}</button>
        </div>
      </nav>

      <section className="hero shell" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><span className="pulse" /> LIVE ENTERTAINMENT, REIMAGINED</div>
          <h1>YOUR NIGHT OUT.<br /><em>ONLINE.</em></h1>
          <p>Step into live digital venues for music, streams, and the people you want to meet. No download. No headset. Just pull up.</p>
          <div className="hero-buttons">
            <button className="primary-button">See what’s on <ChevronRight size={18} /></button>
            <button className="secondary-button"><Radio size={17} /> Broadcast here</button>
          </div>
          <div className="headphone-note"><Headphones size={16} /> Headphones heavily recommended.</div>
        </div>

        <div className="live-card" id="live">
          <div className="live-visual">
            <div className="visual-glow" />
            <div className="stage-sign">MAXI<br /><span>ROOFTOP</span></div>
            <div className="dj-booth"><div className="dj-head" /><div className="dj-body" /></div>
            <div className="crowd crowd-a" /><div className="crowd crowd-b" /><div className="crowd crowd-c" />
            <div className="live-label"><span /> LIVE NOW</div>
            <div className="viewer-count"><UsersRound size={14} /> 128 inside</div>
          </div>
          <div className="live-info">
            <div><span className="micro-label">THE ROOFTOP</span><h2>Friday Night Frequency</h2><p>DJ Nova · Dance / Electronic</p></div>
            <button className="enter-button">Enter venue <ArrowUpRight size={18} /></button>
          </div>
          <div className="avatar-row">
            <div className="mini-avatars"><span>AM</span><span>IX</span><span>KV</span><span>+125</span></div>
            <p>Musicians, streamers, and friends are already inside.</p>
          </div>
        </div>
      </section>

      <section className="ticker" aria-label="Maxi Friends features">
        <div>LIVE MUSIC <Sparkles size={15} /> DIGITAL VENUES <Sparkles size={15} /> STREAMER NIGHTS <Sparkles size={15} /> REAL PEOPLE <Sparkles size={15} /> NO DOWNLOAD <Sparkles size={15} /> LIVE MUSIC <Sparkles size={15} /></div>
      </section>

      <section className="events shell" id="events">
        <div className="section-heading"><div><span className="section-number">01</span><h2>COMING UP</h2></div><a href="#all">View full schedule <ArrowUpRight size={16} /></a></div>
        <div className="event-list">
          {upcoming.map((event) => (
            <article className={`event-row ${event.tone}`} key={event.name}>
              <div className="event-date"><strong>{event.date}</strong><span>{event.day}</span></div>
              <div className="event-main"><span>{event.type}</span><h3>{event.name}</h3><p>{event.artist}</p></div>
              <div className="event-meta"><span>{event.venue}</span><strong>{event.time}</strong></div>
              <button aria-label={`Open ${event.name}`}><ArrowUpRight /></button>
            </article>
          ))}
        </div>
      </section>

      <section className="venues shell" id="venues">
        <div className="section-heading"><div><span className="section-number">02</span><h2>THREE ROOMS.<br />ONE GOOD NIGHT.</h2></div><p>We keep the venue list small on purpose.<br />A packed room beats an empty world.</p></div>
        <div className="venue-grid">
          {venues.map((venue, index) => (
            <article className={`venue-card ${venue.className}`} key={venue.name}>
              <div className="venue-art"><span className="venue-index">0{index + 1}</span><span className="venue-status"><i />{venue.status}</span><div className="venue-light" /></div>
              <div className="venue-copy"><div><h3>{venue.name}</h3><p>{venue.kind}</p></div><ArrowUpRight /></div>
            </article>
          ))}
        </div>
      </section>

      <section className="choice-section" id="creators">
        <div className="shell choice-inner">
          <div className="choice-copy"><span className="section-number">03</span><h2>HOW ARE YOU<br />SHOWING UP?</h2><p>Come for the entertainment. Stay for the room. Your profile changes based on what you’re here to do.</p></div>
          <div className="role-picker">
            {[
              ['Member', UsersRound, 'Watch, meet people, and be part of the night.'],
              ['Musician', Mic2, 'Perform live, host a release, or take a residency.'],
              ['Streamer', Gamepad2, 'Bring your broadcast into a room built for your community.'],
            ].map(([name, Icon, copy]) => (
              <button className={role === name ? 'active' : ''} onClick={() => setRole(name)} key={name}>
                <Icon /><span><strong>{name}</strong><small>{copy}</small></span><CircleUserRound className="role-check" />
              </button>
            ))}
            <button className="continue-button">Continue as {role} <ChevronRight /></button>
          </div>
        </div>
      </section>

      <section className="promise shell">
        <div className="promise-tag">NO METAVERSE HOMEWORK</div>
        <h2>CLICK THE LINK.<br />HEAR THE MUSIC.<br /><em>ENTER THE ROOM.</em></h2>
        <div className="promise-grid">
          <div><strong>01</strong><h3>Watch instantly</h3><p>The show starts before we ask you to do anything.</p></div>
          <div><strong>02</strong><h3>Enter optionally</h3><p>Step inside the interactive venue when you want more.</p></div>
          <div><strong>03</strong><h3>Connect naturally</h3><p>See who’s around and meet creatives open to connecting.</p></div>
        </div>
      </section>

      <footer className="footer shell"><div className="brand"><img src={maxiFriendsLogo} alt="Maxi Friends" /></div><p>Go out online.</p><span>© 2026 MAXI FRIENDS</span></footer>
    </main>
  )
}

export default App
