import { useState } from 'react'
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Gamepad2, Home, Menu, Mic2, Radio, Search, Sparkles, UsersRound, Video, X } from 'lucide-react'
import logo from './assets/maxi-friends-logo.png'

const channels = [
  ['DN','DJ Nova','The Rooftop','128','violet'], ['IE','IcyEuro','Maxi Arcade','84','blue'],
  ['FL','First Listen','The Lounge','52','orange'], ['MF','MF Radio','Back Room','31','yellow']
]
const shows = [
  ['Rooftop Radio','DJ Nova','Dance / Electronic','128 inside','purple','DJ SET'],
  ['After Hours','IcyEuro','Community stream','84 inside','blue','WATCH PARTY'],
  ['First Listen','Emerging artists','Live showcase','52 inside','amber','LIVE MUSIC'],
  ['Maxi Game Night','The Stupid MFs','Games / Community','Opening soon','red','GAME NIGHT']
]
const schedule = [
  ['11','FRI','Rooftop Radio','9:00 PM','THE ROOFTOP'], ['12','SAT','After Hours','8:30 PM','MAXI ARCADE'],
  ['13','SUN','First Listen','7:00 PM','THE LOUNGE']
]

function Venue({ compact=false, tone='purple' }) {
  return <div className={`venue-visual ${tone} ${compact?'compact':''}`}>
    <div className="grid-lines"/><div className="venue-sign">MAXI <span>ROOFTOP</span></div>
    <div className="dj"><i/><b/></div><div className="crowd c1"/><div className="crowd c2"/><div className="crowd c3"/>
  </div>
}

export default function App(){
  const [menu,setMenu]=useState(false)
  const [rail,setRail]=useState(true)
  return <div className="app-shell" id="top">
    <header className="topbar">
      <a className="brand" href="#top"><img src={logo}/><span>MAXI FRIENDS</span></a>
      <nav className={menu?'open':''}><a href="#browse">Browse</a><a href="#schedule">Schedule</a><a href="#creators">For Creators</a></nav>
      <label className="search"><Search/><input placeholder="Search shows, creators, and venues"/></label>
      <div className="top-actions"><button className="broadcast"><Video/> Broadcast</button><button className="join">Join Maxi Friends</button><button className="menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button></div>
    </header>

    <aside className={`rail ${rail?'':'collapsed'}`}>
      <div className="rail-title"><strong>LIVE VENUES</strong><button onClick={()=>setRail(!rail)}><ChevronLeft/></button></div>
      {channels.map(([initials,name,venue,count,color])=><a className="channel" href="#featured" key={name}>
        <span className={`avatar ${color}`}>{initials}<i/></span><span className="channel-name"><strong>{name}</strong><small>{venue}</small></span><span className="count"><i/>{count}</span>
      </a>)}
      <hr/><a className="shortcut" href="#top"><Home/><span>Home</span></a><a className="shortcut" href="#browse"><Sparkles/><span>Discover</span></a><a className="shortcut" href="#schedule"><CalendarDays/><span>Schedule</span></a>
    </aside>

    <main className="content">
      <section className="featured" id="featured">
        <div className="stage"><Venue/><span className="status"><i/> VENUE PREVIEW</span><span className="inside"><UsersRound/>128 inside</span><button className="play"><Radio/></button><div className="stage-foot"><span><Radio/> Watch instantly</span><span>1080p</span></div></div>
        <div className="feature-info"><div className="feature-avatar">DN</div><div><span>FEATURED TONIGHT · THE ROOFTOP</span><h1>Friday Night Frequency</h1><p>DJ Nova · Dance / Electronic</p></div><div className="feature-actions"><button>Watch now</button><button>Enter venue <ArrowUpRight/></button></div></div>
        <div className="explainer"><Sparkles/><strong>Watch like a stream.</strong><span>Enter the venue to move around, meet people, and become part of the room.</span></div>
      </section>

      <section className="section" id="browse">
        <div className="section-head"><div><span>LIVE & OPENING SOON</span><h2>Jump into a room</h2></div><div><button><ChevronLeft/></button><button><ChevronRight/></button></div></div>
        <div className="show-grid">{shows.map(([title,creator,meta,viewers,tone,tag],i)=><article className="show" key={title}>
          <div className="show-art"><Venue compact tone={tone}/><span className="tag">{tag}</span><span className="viewers"><i/>{viewers}</span><button className="card-play"><Radio/></button></div>
          <span className={`show-avatar a${i}`}>{creator.slice(0,2).toUpperCase()}</span><div><h3>{title}</h3><p>{creator}</p><small>{meta}</small></div><button className="dots">•••</button>
        </article>)}</div>
      </section>

      <section className="categories">
        <a href="#browse"><Mic2/><div><strong>Live Music</strong><span>Concerts, DJ sets, first listens</span></div><ChevronRight/></a>
        <a href="#browse"><Gamepad2/><div><strong>Streamer Nights</strong><span>Watch parties, tournaments, games</span></div><ChevronRight/></a>
        <a href="#browse"><UsersRound/><div><strong>Community Rooms</strong><span>Meetups, conversations, networking</span></div><ChevronRight/></a>
      </section>

      <section className="section" id="schedule">
        <div className="section-head"><div><span>YOUR WEEK</span><h2>Coming up</h2></div><a href="#schedule">View full schedule <ArrowUpRight/></a></div>
        <div className="schedule">{schedule.map(([date,day,title,time,venue])=><article key={title}><div className="date"><strong>{date}</strong><span>{day}</span></div><div><span>{venue}</span><h3>{title}</h3></div><time>{time} PST</time><button>Set reminder</button></article>)}</div>
      </section>

      <section className="creator" id="creators"><div><span>FOR MUSICIANS & STREAMERS</span><h2>Your audience shouldn’t just watch.<br/>Give them somewhere to go.</h2><p>Broadcast normally, then invite your community into a venue built around your show.</p></div><button>Bring your show here <ArrowUpRight/></button></section>
      <section className="why"><span>WHY MAXI FRIENDS</span><h2>The stream is only the front door.</h2><div>
        <article><b>01</b><Radio/><h3>Watch instantly</h3><p>No account, download, or headset required.</p></article>
        <article><b>02</b><Gamepad2/><h3>Enter optionally</h3><p>Move through the venue when you want more than video.</p></article>
        <article><b>03</b><UsersRound/><h3>Meet naturally</h3><p>Connect around a shared live moment.</p></article>
      </div></section>
      <footer><div className="brand"><img src={logo}/><span>MAXI FRIENDS</span></div><p>Go out online.</p><span>© 2026 MAXI FRIENDS</span></footer>
    </main>
  </div>
}
