import { useMemo, useState } from 'react'
import {
  ArrowLeft, ArrowUpRight, Bell, CalendarDays, Check, ChevronLeft, ChevronRight,
  Gamepad2, Heart, Home, Menu, MessageCircle, Mic2, Radio, Search, Send,
  Sparkles, UsersRound, Video, Volume2, X
} from 'lucide-react'
import logo from './assets/maxi-friends-logo.png'

const shows = [
  { id:'rooftop', title:'Rooftop Radio', headline:'Friday Night Frequency', creator:'DJ Nova', meta:'Dance / Electronic', viewers:'128', tone:'purple', tag:'DJ SET', venue:'The Rooftop', date:'Friday, December 11', time:'9:00 PM PST' },
  { id:'after-hours', title:'After Hours', headline:'After Hours with IcyEuro', creator:'IcyEuro', meta:'Community stream', viewers:'84', tone:'blue', tag:'WATCH PARTY', venue:'Maxi Arcade', date:'Saturday, December 12', time:'8:30 PM PST' },
  { id:'first-listen', title:'First Listen', headline:'First Listen Showcase', creator:'Emerging Artists', meta:'Live showcase', viewers:'52', tone:'amber', tag:'LIVE MUSIC', venue:'The Lounge', date:'Sunday, December 13', time:'7:00 PM PST' },
  { id:'game-night', title:'Maxi Game Night', headline:'Maxi Game Night', creator:'The Stupid MFs', meta:'Games / Community', viewers:'Opening soon', tone:'red', tag:'GAME NIGHT', venue:'Maxi Arcade', date:'Coming soon', time:'TBA' }
]
const channels = [
  ['DN','DJ Nova','The Rooftop','128','violet'], ['IE','IcyEuro','Maxi Arcade','84','blue'],
  ['FL','First Listen','The Lounge','52','orange'], ['MF','MF Radio','Back Room','31','yellow']
]
const starterChat = [
  {name:'MaxiMike', text:'This set is crazy 🔥', color:'violet'},
  {name:'IcyEuro', text:'Everybody pull up to the front', color:'blue'},
  {name:'Fooly', text:'Welcome to Maxi Friends 🫡', color:'yellow'},
]

function Venue({ compact=false, tone='purple', active=false }) {
  return <div className={`venue-visual ${tone} ${compact?'compact':''} ${active?'active':''}`}>
    <div className="grid-lines"/><div className="venue-sign">MAXI <span>ROOFTOP</span></div>
    <div className="dj"><i/><b/></div><div className="crowd c1"/><div className="crowd c2"/><div className="crowd c3"/>
    {active && <div className="reaction-cloud"><span>🔥</span><span>🙌</span><span>💛</span></div>}
  </div>
}

function Modal({ title, children, onClose }) {
  return <div className="modal-backdrop" onMouseDown={onClose}><section className="modal" onMouseDown={e=>e.stopPropagation()}>
    <div className="modal-head"><h2>{title}</h2><button onClick={onClose}><X/></button></div>{children}
  </section></div>
}

export default function App(){
  const [menu,setMenu]=useState(false)
  const [rail,setRail]=useState(true)
  const [view,setView]=useState('home')
  const [mode,setMode]=useState('watch')
  const [selected,setSelected]=useState(shows[0])
  const [query,setQuery]=useState('')
  const [modal,setModal]=useState(null)
  const [toast,setToast]=useState('')
  const [reminders,setReminders]=useState(()=>new Set(JSON.parse(localStorage.getItem('maxi-reminders')||'[]')))
  const [following,setFollowing]=useState(false)
  const [chat,setChat]=useState(starterChat)
  const [message,setMessage]=useState('')

  const filtered=useMemo(()=>shows.filter(s=>`${s.title} ${s.creator} ${s.meta} ${s.venue}`.toLowerCase().includes(query.toLowerCase())),[query])
  const notify=(text)=>{setToast(text);setTimeout(()=>setToast(''),2400)}
  const openShow=(show)=>{setSelected(show);setModal('details')}
  const enterRoom=(show=selected,nextMode='watch')=>{setSelected(show);setMode(nextMode);setModal(null);setView('room');window.scrollTo(0,0)}
  const toggleReminder=(id)=>{
    const next=new Set(reminders);next.has(id)?next.delete(id):next.add(id);setReminders(next)
    localStorage.setItem('maxi-reminders',JSON.stringify([...next]));notify(next.has(id)?'Reminder set':'Reminder removed')
  }
  const sendMessage=(e)=>{e.preventDefault();if(!message.trim())return;setChat([...chat,{name:'You',text:message.trim(),color:'yellow'}]);setMessage('')}
  const submitForm=(e,text)=>{e.preventDefault();setModal(null);notify(text)}

  if(view==='room') return <div className="room-page">
    <header className="topbar room-topbar"><button className="back-button" onClick={()=>setView('home')}><ArrowLeft/> Browse</button><a className="brand" href="#top"><img src={logo}/><span>MAXI FRIENDS</span></a><div className="room-status"><i/> LIVE</div></header>
    <main className="room-layout">
      <section className="room-main">
        <div className="room-player"><Venue tone={selected.tone} active/><div className="player-top"><span>{mode==='venue'?'INSIDE THE VENUE':'WATCHING LIVE'}</span><span><UsersRound/> {selected.viewers} inside</span></div><div className="player-controls"><button><Volume2/></button><span>LIVE</span><button onClick={()=>setMode(mode==='venue'?'watch':'venue')}>{mode==='venue'?'Watch mode':'Enter venue'}</button></div></div>
        <div className="room-info"><div className="feature-avatar">{selected.creator.slice(0,2).toUpperCase()}</div><div><span>{selected.venue.toUpperCase()}</span><h1>{selected.headline}</h1><p>{selected.creator} · {selected.meta}</p></div><button className={following?'following':''} onClick={()=>{setFollowing(!following);notify(following?'Unfollowed':'Following '+selected.creator)}}>{following?<><Check/> Following</>:<><Heart/> Follow</>}</button></div>
        <div className="room-tabs"><button className="active">About</button><button>People inside</button><button>Clips</button></div>
        <div className="about-room"><h2>Tonight’s room</h2><p>Watch the show normally or enter the venue to move through the crowd, react, and meet people who showed up for the same moment.</p><div><span><CalendarDays/> {selected.date}</span><span><UsersRound/> {selected.viewers} attending</span></div></div>
      </section>
      <aside className="chat-panel"><div className="chat-head"><strong>ROOM CHAT</strong><span><i/> {selected.viewers}</span></div><div className="chat-messages">{chat.map((m,i)=><div className="chat-message" key={i}><span className={m.color}>{m.name}</span><p>{m.text}</p></div>)}</div><div className="quick-reactions"><button onClick={()=>setChat([...chat,{name:'You',text:'🔥',color:'yellow'}])}>🔥</button><button onClick={()=>setChat([...chat,{name:'You',text:'🙌',color:'yellow'}])}>🙌</button><button onClick={()=>setChat([...chat,{name:'You',text:'💛',color:'yellow'}])}>💛</button></div><form onSubmit={sendMessage}><input value={message} onChange={e=>setMessage(e.target.value)} placeholder="Send a message"/><button><Send/></button></form></aside>
    </main>
    {toast&&<div className="toast"><Check/>{toast}</div>}
  </div>

  return <div className="app-shell" id="top">
    <header className="topbar">
      <a className="brand" href="#top"><img src={logo}/><span>MAXI FRIENDS</span></a>
      <nav className={menu?'open':''}><a href="#browse">Browse</a><a href="#schedule">Schedule</a><a href="#creators">For Creators</a></nav>
      <label className="search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search shows, creators, and venues"/></label>
      <div className="top-actions"><button className="broadcast" onClick={()=>setModal('creator')}><Video/> Broadcast</button><button className="join" onClick={()=>setModal('join')}>Join Maxi Friends</button><button className="menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button></div>
    </header>
    <aside className={`rail ${rail?'':'collapsed'}`}>
      <div className="rail-title"><strong>LIVE VENUES</strong><button onClick={()=>setRail(!rail)}><ChevronLeft/></button></div>
      {channels.map(([initials,name,venue,count,color],i)=><button className="channel" onClick={()=>enterRoom(shows[i]||shows[0],'watch')} key={name}><span className={`avatar ${color}`}>{initials}<i/></span><span className="channel-name"><strong>{name}</strong><small>{venue}</small></span><span className="count"><i/>{count}</span></button>)}
      <hr/><a className="shortcut" href="#top"><Home/><span>Home</span></a><a className="shortcut" href="#browse"><Sparkles/><span>Discover</span></a><a className="shortcut" href="#schedule"><CalendarDays/><span>Schedule</span></a>
    </aside>
    <main className="content">
      <section className="featured" id="featured"><div className="stage"><Venue/><span className="status"><i/> VENUE PREVIEW</span><span className="inside"><UsersRound/>128 inside</span><button className="play" onClick={()=>enterRoom(shows[0],'watch')}><Radio/></button><div className="stage-foot"><span><Radio/> Watch instantly</span><span>1080p</span></div></div>
        <div className="feature-info"><div className="feature-avatar">DN</div><div><span>FEATURED TONIGHT · THE ROOFTOP</span><h1>Friday Night Frequency</h1><p>DJ Nova · Dance / Electronic</p></div><div className="feature-actions"><button onClick={()=>enterRoom(shows[0],'watch')}>Watch now</button><button onClick={()=>enterRoom(shows[0],'venue')}>Enter venue <ArrowUpRight/></button></div></div>
        <div className="explainer"><Sparkles/><strong>Watch like a stream.</strong><span>Enter the venue to move around, meet people, and become part of the room.</span></div>
      </section>
      <section className="section" id="browse"><div className="section-head"><div><span>{query?'SEARCH RESULTS':'LIVE & OPENING SOON'}</span><h2>{query?`Results for “${query}”`:'Jump into a room'}</h2></div><div><button><ChevronLeft/></button><button><ChevronRight/></button></div></div>
        <div className="show-grid">{filtered.map((s,i)=><article className="show" key={s.id}><button className="show-art" onClick={()=>openShow(s)}><Venue compact tone={s.tone}/><span className="tag">{s.tag}</span><span className="viewers"><i/>{s.viewers==='Opening soon'?s.viewers:s.viewers+' inside'}</span><span className="card-play"><Radio/></span></button><span className={`show-avatar a${i}`}>{s.creator.slice(0,2).toUpperCase()}</span><div><h3>{s.title}</h3><p>{s.creator}</p><small>{s.meta}</small></div><button className="dots" onClick={()=>openShow(s)}>•••</button></article>)}</div>
        {filtered.length===0&&<div className="empty-state"><Search/><h3>No rooms found</h3><p>Try another creator, venue, or category.</p></div>}
      </section>
      <section className="categories"><a href="#browse"><Mic2/><div><strong>Live Music</strong><span>Concerts, DJ sets, first listens</span></div><ChevronRight/></a><a href="#browse"><Gamepad2/><div><strong>Streamer Nights</strong><span>Watch parties, tournaments, games</span></div><ChevronRight/></a><a href="#browse"><UsersRound/><div><strong>Community Rooms</strong><span>Meetups, conversations, networking</span></div><ChevronRight/></a></section>
      <section className="section" id="schedule"><div className="section-head"><div><span>YOUR WEEK</span><h2>Coming up</h2></div><a href="#schedule">View full schedule <ArrowUpRight/></a></div><div className="schedule">{shows.slice(0,3).map((s,i)=><article key={s.id}><div className="date"><strong>{['11','12','13'][i]}</strong><span>{['FRI','SAT','SUN'][i]}</span></div><div><span>{s.venue.toUpperCase()}</span><h3>{s.title}</h3></div><time>{s.time}</time><button className={reminders.has(s.id)?'set':''} onClick={()=>toggleReminder(s.id)}>{reminders.has(s.id)?<><Check/> Reminder set</>:<><Bell/> Set reminder</>}</button></article>)}</div></section>
      <section className="creator" id="creators"><div><span>FOR MUSICIANS & STREAMERS</span><h2>Your audience shouldn’t just watch.<br/>Give them somewhere to go.</h2><p>Broadcast normally, then invite your community into a venue built around your show.</p></div><button onClick={()=>setModal('creator')}>Bring your show here <ArrowUpRight/></button></section>
      <section className="why"><span>WHY MAXI FRIENDS</span><h2>The stream is only the front door.</h2><div><article><b>01</b><Radio/><h3>Watch instantly</h3><p>No account, download, or headset required.</p></article><article><b>02</b><Gamepad2/><h3>Enter optionally</h3><p>Move through the venue when you want more than video.</p></article><article><b>03</b><UsersRound/><h3>Meet naturally</h3><p>Connect around a shared live moment.</p></article></div></section>
      <footer><div className="brand"><img src={logo}/><span>MAXI FRIENDS</span></div><p>Go out online.</p><span>© 2026 MAXI FRIENDS</span></footer>
    </main>

    {modal==='details'&&<Modal title={selected.title} onClose={()=>setModal(null)}><div className="event-detail"><div className="detail-art"><Venue compact tone={selected.tone}/></div><span>{selected.tag} · {selected.venue.toUpperCase()}</span><h3>{selected.headline}</h3><p>{selected.creator} · {selected.meta}</p><div className="detail-meta"><span><CalendarDays/>{selected.date}</span><span><UsersRound/>{selected.viewers} inside</span></div><div className="modal-actions"><button onClick={()=>toggleReminder(selected.id)}>{reminders.has(selected.id)?<><Check/>Reminder set</>:<><Bell/>Set reminder</>}</button><button onClick={()=>enterRoom(selected,'watch')}>Watch now</button><button onClick={()=>enterRoom(selected,'venue')}>Enter venue</button></div></div></Modal>}
    {modal==='join'&&<Modal title="Join Maxi Friends" onClose={()=>setModal(null)}><form className="modal-form" onSubmit={e=>submitForm(e,'You’re on the Maxi Friends list')}><p>Get event drops, early venue access, and an invite when profiles go live.</p><label>Display name<input required placeholder="What should people call you?"/></label><label>Email<input required type="email" placeholder="you@email.com"/></label><label>I’m here as<select><option>Member</option><option>Musician</option><option>Streamer</option></select></label><button>Join the list <ArrowUpRight/></button></form></Modal>}
    {modal==='creator'&&<Modal title="Bring your show here" onClose={()=>setModal(null)}><form className="modal-form" onSubmit={e=>submitForm(e,'Creator request received')}><p>Tell us what you broadcast. We’ll help shape the right room around it.</p><label>Creator or show name<input required placeholder="Your name or channel"/></label><label>Email<input required type="email" placeholder="you@email.com"/></label><label>What do you create?<select><option>Live music</option><option>Gaming / streaming</option><option>Podcast / conversation</option><option>Community event</option></select></label><label>Link<input placeholder="Twitch, YouTube, X, or website"/></label><button>Request a venue <ArrowUpRight/></button></form></Modal>}
    {toast&&<div className="toast"><Check/>{toast}</div>}
  </div>
}
