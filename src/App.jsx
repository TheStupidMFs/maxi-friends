import { useMemo, useState } from 'react'
import {
  ArrowLeft, ArrowUpRight, Bell, CalendarDays, Check, ChevronLeft, ChevronRight,
  BriefcaseBusiness, CircleUserRound, Gamepad2, Heart, Home, LogIn, Menu, MessageCircle,
  Mic2, Radio, Search, Send, Sparkles, UserPlus, UsersRound, Video, Volume2, X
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
const people = [
  {id:'icy', initials:'IE', name:'IcyEuro', handle:'@icyeuro', role:'Streamer · Competitive FPS', maxi:'Live production & community streams', status:'Open to editors', color:'blue', mutual:'12 mutual friends', bio:'Streamer, tournament competitor, and one of the people building the Stupid MFs universe in public.', skills:['Streaming','OBS','Gaming'], work:'Hosting After Hours · Saturday'},
  {id:'fooly', initials:'FO', name:'Fooly', handle:'@foolyonsol', role:'Host · Community Builder', maxi:'Live conversations & creative direction', status:'Open to guests', color:'yellow', mutual:'18 mutual friends', bio:'Connecting creators, communities, and ideas through live rooms that lead somewhere.', skills:['Hosting','Branding','Community'], work:'Hosting MF Radio · Live now'},
  {id:'stacey', initials:'ST', name:'Stacey', handle:'@stacey', role:'Artist · Designer', maxi:'Illustration & visual identity', status:'Available for projects', color:'orange', mutual:'7 mutual friends', bio:'Visual artist turning internet culture into characters, covers, and worlds people remember.', skills:['Illustration','Merch','Identity'], work:'Looking for a music project'},
  {id:'mike', initials:'MM', name:'MaxiMike', handle:'@maximike', role:'Editor · Clipper', maxi:'Short-form edits & live moments', status:'Taking clip work', color:'violet', mutual:'9 mutual friends', bio:'I find the moments everyone talks about tomorrow and make sure they travel tonight.', skills:['Editing','Clipping','Social'], work:'Clipping Friday Night Frequency'}
]
const scene = [
  {type:'LIVE NOW', who:'IcyEuro', action:'opened After Hours in Maxi Arcade', meta:'84 people inside', icon:'IE', color:'blue'},
  {type:'OPPORTUNITY', who:'DJ Nova', action:'needs a clip editor for tonight’s set', meta:'Paid · Remote · Respond before 9 PM', icon:'DN', color:'violet'},
  {type:'NEW WORK', who:'Stacey', action:'shared cover art from a community collaboration', meta:'Created with 3 people met in The Lounge', icon:'ST', color:'orange'},
  {type:'UPCOMING', who:'Fooly', action:'scheduled Sunday’s community conversation', meta:'“What are you a Maxi of?” · 10 AM PST', icon:'FO', color:'yellow'}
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

function ProfileCard({ person, connected, onConnect }) {
  return <div className="profile-card-full">
    <div className="profile-cover"><span className={`profile-avatar ${person.color}`}>{person.initials}</span><div className="profile-availability"><i/>{person.status}</div></div>
    <div className="profile-identity"><div><h3>{person.name}</h3><span>{person.handle} · {person.role}</span></div><button className={connected?'connected':''} onClick={onConnect}>{connected?<><Check/> Connected</>:<><UserPlus/> Connect</>}</button></div>
    <p className="profile-bio">{person.bio}</p>
    <div className="maxi-statement"><span>I’M A MAXI OF</span><strong>{person.maxi}</strong></div>
    <div className="profile-skills">{person.skills.map(skill=><span key={skill}>{skill}</span>)}</div>
    <div className="profile-context"><div><CalendarDays/><span>NOW / NEXT</span><strong>{person.work}</strong></div><div><UsersRound/><span>YOUR CONTEXT</span><strong>{person.mutual} · Met inside The Rooftop</strong></div></div>
    <div className="profile-tabs"><button className="active">Work</button><button>Appearances</button><button>Clips</button><button>Connections</button></div>
    <div className="profile-work"><div className="work-thumb"><Video/></div><div><span>FEATURED WORK</span><strong>Built in public, found through a live room.</strong><small>Profiles prove what you do through real work and shared experiences.</small></div><ArrowUpRight/></div>
  </div>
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
  const [roomTab,setRoomTab]=useState('about')
  const [profile,setProfile]=useState(null)
  const [connected,setConnected]=useState(()=>new Set())
  const [account,setAccount]=useState(()=>JSON.parse(localStorage.getItem('maxi-account')||'null'))
  const [opportunities,setOpportunities]=useState(()=>JSON.parse(localStorage.getItem('maxi-opportunities')||'[]'))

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
  const openProfile=(person)=>{setProfile(person);setModal('profile')}
  const toggleConnect=(id)=>{const next=new Set(connected);next.has(id)?next.delete(id):next.add(id);setConnected(next);notify(next.has(id)?'Connection request saved':'Connection removed')}
  const saveAccount=(e)=>{
    e.preventDefault();const form=new FormData(e.currentTarget)
    const next={name:form.get('name'),handle:form.get('handle'),role:form.get('role'),maxi:form.get('maxi'),status:form.get('status'),bio:form.get('bio'),skills:form.get('skills').split(',').map(s=>s.trim()).filter(Boolean),initials:form.get('name').split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase()||'MF'}
    setAccount(next);localStorage.setItem('maxi-account',JSON.stringify(next));setModal(null);notify(account?'Profile updated':'Welcome to Maxi Friends')
  }
  const createOpportunity=(e)=>{
    e.preventDefault();const form=new FormData(e.currentTarget);const next={title:form.get('title'),type:form.get('type'),details:form.get('details'),postedBy:account?.name||'You'}
    const all=[next,...opportunities];setOpportunities(all);localStorage.setItem('maxi-opportunities',JSON.stringify(all));setModal(null);notify('Opportunity posted to The Scene')
  }

  if(view==='room') return <div className="room-page">
    <header className="topbar room-topbar"><button className="back-button" onClick={()=>setView('home')}><ArrowLeft/> Browse</button><a className="brand" href="#top"><span className="brand-logo-frame"><img className="brand-logo" src={logo} alt="Maxi Friends"/></span></a><div className="room-status"><i/> LIVE</div></header>
    <main className="room-layout">
      <section className="room-main">
        <div className="room-player"><Venue tone={selected.tone} active/><div className="player-top"><span>{mode==='venue'?'INSIDE THE VENUE':'WATCHING LIVE'}</span><span><UsersRound/> {selected.viewers} inside</span></div><div className="player-controls"><button><Volume2/></button><span>LIVE</span><button onClick={()=>setMode(mode==='venue'?'watch':'venue')}>{mode==='venue'?'Watch mode':'Enter venue'}</button></div></div>
        <div className="room-info"><div className="feature-avatar">{selected.creator.slice(0,2).toUpperCase()}</div><div><span>{selected.venue.toUpperCase()}</span><h1>{selected.headline}</h1><p>{selected.creator} · {selected.meta}</p></div><button className={following?'following':''} onClick={()=>{setFollowing(!following);notify(following?'Unfollowed':'Following '+selected.creator)}}>{following?<><Check/> Following</>:<><Heart/> Follow</>}</button></div>
        <div className="room-tabs"><button className={roomTab==='about'?'active':''} onClick={()=>setRoomTab('about')}>About</button><button className={roomTab==='people'?'active':''} onClick={()=>setRoomTab('people')}>People inside</button><button className={roomTab==='clips'?'active':''} onClick={()=>setRoomTab('clips')}>Clips</button></div>
        {roomTab==='about'&&<div className="about-room"><h2>Tonight’s room</h2><p>Watch the show normally or enter the venue to move through the crowd, react, and meet people who showed up for the same moment.</p><div><span><CalendarDays/> {selected.date}</span><span><UsersRound/> {selected.viewers} attending</span></div></div>}
        {roomTab==='people'&&<div className="people-inside"><div className="people-heading"><div><span>HERE FOR THE SAME THING</span><h2>Meet people in the room</h2></div><p>Profiles show what people make—not what they yell into a feed.</p></div><div className="people-grid">{people.map(person=><button className="person-card" key={person.id} onClick={()=>openProfile(person)}><span className={`person-avatar ${person.color}`}>{person.initials}<i/></span><div><strong>{person.name}</strong><small>{person.role}</small><p><b>MAXI OF</b>{person.maxi}</p><em>{person.mutual} · Met at {selected.venue}</em></div><ArrowUpRight/></button>)}</div></div>}
        {roomTab==='clips'&&<div className="clips-empty"><Video/><div><h2>The best moments will live here.</h2><p>Clips stay attached to the show, creator, and people who made them—not an endless content feed.</p></div><button onClick={()=>notify('Clip moment marked')}>Mark a moment</button></div>}
      </section>
      <aside className="chat-panel"><div className="chat-head"><strong>ROOM CHAT</strong><span><i/> {selected.viewers}</span></div><div className="chat-messages">{chat.map((m,i)=><div className="chat-message" key={i}><span className={m.color}>{m.name}</span><p>{m.text}</p></div>)}</div><div className="quick-reactions"><button onClick={()=>setChat([...chat,{name:'You',text:'🔥',color:'yellow'}])}>🔥</button><button onClick={()=>setChat([...chat,{name:'You',text:'🙌',color:'yellow'}])}>🙌</button><button onClick={()=>setChat([...chat,{name:'You',text:'💛',color:'yellow'}])}>💛</button></div><form onSubmit={sendMessage}><input value={message} onChange={e=>setMessage(e.target.value)} placeholder="Send a message"/><button><Send/></button></form></aside>
    </main>
    {toast&&<div className="toast"><Check/>{toast}</div>}
    {modal==='profile'&&profile&&<Modal title="Member profile" onClose={()=>setModal(null)}><ProfileCard person={profile} connected={connected.has(profile.id)} onConnect={()=>toggleConnect(profile.id)} /></Modal>}
  </div>

  return <div className="app-shell" id="top">
    <header className="topbar">
      <a className="brand" href="#top"><span className="brand-logo-frame"><img className="brand-logo" src={logo} alt="Maxi Friends"/></span></a>
      <nav className={menu?'open':''}><a href="#browse">Browse</a><a href="#scene">The Scene</a><a href="#network">Network</a><a href="#schedule">Schedule</a></nav>
      <label className="search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search shows, creators, and venues"/></label>
      <div className="top-actions"><button className="broadcast" onClick={()=>setModal('creator')}><Video/> Broadcast</button><button className={`join account-button ${account?'signed-in':''}`} onClick={()=>setModal('account')}>{account?<><span>{account.initials}</span>{account.name}</>:<><LogIn/> Join Maxi Friends</>}</button><button className="menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button></div>
    </header>
    <aside className={`rail ${rail?'':'collapsed'}`}>
      <div className="rail-title"><strong>LIVE VENUES</strong><button onClick={()=>setRail(!rail)}><ChevronLeft/></button></div>
      {channels.map(([initials,name,venue,count,color],i)=><button className="channel" onClick={()=>enterRoom(shows[i]||shows[0],'watch')} key={name}><span className={`avatar ${color}`}>{initials}<i/></span><span className="channel-name"><strong>{name}</strong><small>{venue}</small></span><span className="count"><i/>{count}</span></button>)}
      <hr/><a className="shortcut" href="#top"><Home/><span>Home</span></a><a className="shortcut" href="#browse"><Sparkles/><span>Discover</span></a><a className="shortcut" href="#scene"><MessageCircle/><span>The Scene</span></a><a className="shortcut" href="#network"><UsersRound/><span>Network</span></a><a className="shortcut" href="#schedule"><CalendarDays/><span>Schedule</span></a>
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
      <section className="section scene-section" id="scene"><div className="section-head"><div><span>THE SCENE</span><h2>What’s happening around the rooms</h2></div><div className="scene-head-actions"><p className="section-note">No random posts. Just shows, work, opportunities, and people making things together.</p><button onClick={()=>account?setModal('opportunity'):setModal('account')}><BriefcaseBusiness/> Post an opportunity</button></div></div><div className="scene-layout"><div className="scene-feed">{opportunities.map((item,i)=><article key={`user-${i}`}><button className="scene-avatar yellow">{account?.initials||'MF'}</button><div><span>{item.type.toUpperCase()}</span><p><strong>{item.postedBy}</strong> posted “{item.title}”</p><small>{item.details}</small></div><button onClick={()=>notify('Opportunity saved')}><ArrowUpRight/></button></article>)}{scene.map((item,i)=><article key={i}><button className={`scene-avatar ${item.color}`} onClick={()=>openProfile(people.find(p=>p.name===item.who)||people[0])}>{item.icon}</button><div><span>{item.type}</span><p><strong>{item.who}</strong> {item.action}</p><small>{item.meta}</small></div><button onClick={()=>notify(item.type==='OPPORTUNITY'?'Opportunity saved':'Added to your activity')}><ArrowUpRight/></button></article>)}</div><aside className="scene-rule"><Sparkles/><span>THE MAXI FRIENDS RULE</span><h3>If it doesn’t lead to a room, a project, or a real connection, it doesn’t need to be posted.</h3><p>Entertainment brings everyone in. Shared ambition gives them a reason to stay connected.</p></aside></div></section>
      <section className="section network-section" id="network"><div className="section-head"><div><span>PEOPLE WORTH MEETING</span><h2>Find your next collaborator</h2></div><a href="#network">Explore the network <ArrowUpRight/></a></div><div className="network-grid">{people.map(person=><article key={person.id}><button className="profile-hit" onClick={()=>openProfile(person)}><span className={`network-avatar ${person.color}`}>{person.initials}<i/></span><div className="availability">{person.status}</div><h3>{person.name}</h3><small>{person.role}</small><p><b>I’M A MAXI OF</b>{person.maxi}</p><div className="skill-row">{person.skills.map(s=><span key={s}>{s}</span>)}</div><em>{person.work}</em></button><button className={connected.has(person.id)?'connected':''} onClick={()=>toggleConnect(person.id)}>{connected.has(person.id)?<><Check/> Connected</>:<><UserPlus/> Connect</>}</button></article>)}</div><div className="opportunity-strip"><BriefcaseBusiness/><div><span>OPPORTUNITY BOARD</span><strong>Looking for a clip editor for Friday Night Frequency</strong><small>Posted by DJ Nova · Paid · You share 3 mutual connections</small></div><button onClick={()=>notify('Opportunity saved')}>View opportunity <ArrowUpRight/></button></div></section>
      <section className="section" id="schedule"><div className="section-head"><div><span>YOUR WEEK</span><h2>Coming up</h2></div><a href="#schedule">View full schedule <ArrowUpRight/></a></div><div className="schedule">{shows.slice(0,3).map((s,i)=><article key={s.id}><div className="date"><strong>{['11','12','13'][i]}</strong><span>{['FRI','SAT','SUN'][i]}</span></div><div><span>{s.venue.toUpperCase()}</span><h3>{s.title}</h3></div><time>{s.time}</time><button className={reminders.has(s.id)?'set':''} onClick={()=>toggleReminder(s.id)}>{reminders.has(s.id)?<><Check/> Reminder set</>:<><Bell/> Set reminder</>}</button></article>)}</div></section>
      <section className="creator" id="creators"><div><span>FOR MUSICIANS & STREAMERS</span><h2>Your audience shouldn’t just watch.<br/>Give them somewhere to go.</h2><p>Broadcast normally, then invite your community into a venue built around your show.</p></div><button onClick={()=>setModal('creator')}>Bring your show here <ArrowUpRight/></button></section>
      <section className="why"><span>WHY MAXI FRIENDS</span><h2>The stream is only the front door.</h2><div><article><b>01</b><Radio/><h3>Watch instantly</h3><p>No account, download, or headset required.</p></article><article><b>02</b><Gamepad2/><h3>Enter optionally</h3><p>Move through the venue when you want more than video.</p></article><article><b>03</b><UsersRound/><h3>Meet naturally</h3><p>Connect around a shared live moment.</p></article></div></section>
      <footer><div className="brand"><span className="brand-logo-frame"><img className="brand-logo" src={logo} alt="Maxi Friends"/></span></div><p>Go out online.</p><span>© 2026 MAXI FRIENDS</span></footer>
    </main>

    {modal==='details'&&<Modal title={selected.title} onClose={()=>setModal(null)}><div className="event-detail"><div className="detail-art"><Venue compact tone={selected.tone}/></div><span>{selected.tag} · {selected.venue.toUpperCase()}</span><h3>{selected.headline}</h3><p>{selected.creator} · {selected.meta}</p><div className="detail-meta"><span><CalendarDays/>{selected.date}</span><span><UsersRound/>{selected.viewers} inside</span></div><div className="modal-actions"><button onClick={()=>toggleReminder(selected.id)}>{reminders.has(selected.id)?<><Check/>Reminder set</>:<><Bell/>Set reminder</>}</button><button onClick={()=>enterRoom(selected,'watch')}>Watch now</button><button onClick={()=>enterRoom(selected,'venue')}>Enter venue</button></div></div></Modal>}
    {modal==='account'&&<Modal title={account?'Your Maxi profile':'Build your Maxi profile'} onClose={()=>setModal(null)}><form className="modal-form account-form" onSubmit={saveAccount}><p>This is your useful internet identity: what you do, what you’re building, and why someone should connect.</p><div className="form-pair"><label>Display name<input name="name" required defaultValue={account?.name||''} placeholder="Your name"/></label><label>Handle<input name="handle" required defaultValue={account?.handle||''} placeholder="@handle"/></label></div><label>Role<input name="role" required defaultValue={account?.role||''} placeholder="Streamer · Editor · Artist"/></label><label>I’m a Maxi of<input name="maxi" required defaultValue={account?.maxi||''} placeholder="The thing you know deeply"/></label><label>Availability<select name="status" defaultValue={account?.status||'Open to collaborate'}><option>Open to collaborate</option><option>Available for projects</option><option>Open to guests</option><option>Just here to watch</option></select></label><label>Short bio<input name="bio" required defaultValue={account?.bio||''} placeholder="What are you building?"/></label><label>Skills<input name="skills" required defaultValue={account?.skills?.join(', ')||''} placeholder="Streaming, Editing, Branding"/></label><button>{account?'Save profile':'Create profile'} <ArrowUpRight/></button>{account&&<button type="button" className="view-my-profile" onClick={()=>setProfile({...account,id:'me',color:'yellow',mutual:'Your profile',work:'Ready for your next appearance'})||setModal('my-profile')}><CircleUserRound/> Preview profile</button>}</form></Modal>}
    {modal==='my-profile'&&profile&&<Modal title="Your public profile" onClose={()=>setModal(null)}><ProfileCard person={profile} connected onConnect={()=>notify('This is your profile')} /></Modal>}
    {modal==='opportunity'&&<Modal title="Post an opportunity" onClose={()=>setModal(null)}><form className="modal-form" onSubmit={createOpportunity}><p>Every post must lead to real work, a room, or a collaboration.</p><label>What do you need?<input name="title" required placeholder="Clip editor for Friday’s stream"/></label><label>Opportunity type<select name="type"><option>Paid opportunity</option><option>Collaboration</option><option>Guest request</option><option>Community project</option></select></label><label>Important details<input name="details" required placeholder="Remote · Budget · Deadline · Context"/></label><button>Post to The Scene <ArrowUpRight/></button></form></Modal>}
    {modal==='creator'&&<Modal title="Bring your show here" onClose={()=>setModal(null)}><form className="modal-form" onSubmit={e=>submitForm(e,'Creator request received')}><p>Tell us what you broadcast. We’ll help shape the right room around it.</p><label>Creator or show name<input required placeholder="Your name or channel"/></label><label>Email<input required type="email" placeholder="you@email.com"/></label><label>What do you create?<select><option>Live music</option><option>Gaming / streaming</option><option>Podcast / conversation</option><option>Community event</option></select></label><label>Link<input placeholder="Twitch, YouTube, X, or website"/></label><button>Request a venue <ArrowUpRight/></button></form></Modal>}
    {modal==='profile'&&profile&&<Modal title="Member profile" onClose={()=>setModal(null)}><ProfileCard person={profile} connected={connected.has(profile.id)} onConnect={()=>toggleConnect(profile.id)} /></Modal>}
    {toast&&<div className="toast"><Check/>{toast}</div>}
  </div>
}
