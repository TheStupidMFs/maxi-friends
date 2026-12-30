import {labels,founder,highlights,reputation} from '../moments/cards.js?v=clear1'
import {e,btn,link,sign,list,box,split,row,grid,intro,form,field,fold,check,option,date,dayText,person,refresh,art} from './ui.js'
import {title,cosmetics,topics,medals} from './rules.js'
import {coins} from '../community/rules.js'
const progress=(text,n,goal)=>`<div class="target"><div class="between"><b>${text}</b><span>${n} / ${goal}</span></div><progress max="${goal}" value="${n}"></progress></div>`
const podium=xs=>list(xs,x=>`<a class="result" href="#career?id=${x.person}"><b>${x.place}</b><div>${e(x.name)}<small>${medals(x.points)}${x.shifts!=null?' · '+x.shifts+' shifts':''}</small></div><strong>${x.points} pts</strong></a>`,'Join the season to get the leaderboard started.')
function guide({mine,s}){
 const pts=mine?.points||0
 const goal=[5,50,150].find(x=>x>pts)
 const heading=!mine?'Earn your first badge':goal?`${goal-pts} ${goal-pts===1?'point':'points'} to ${medals(goal)}`:'Pioneer reached'
 const note=mine?`Stay enrolled with a public profile through ${dayText(s.through)} to keep your badge on your career record.`:
 'Join with a public profile. Clock in and review someone else’s pitch to earn Contributor. Eligible activity counts from day one.'
 const steps=(mine?.reviews>=20?[]:[['/boiler/','Review a new pitch','+3']])
 steps.unshift(['/shift/','Clock in','+2'])
 steps.push(['#social','Weekly debate','+4'])
 return `<section class="badge-path" aria-label="Season progress">
 <div>${mine?`<strong>#${mine.place} · ${pts} pts · ${medals(pts)}</strong>`:'<strong>5 pts · Contributor</strong>'}
 <h2>${heading}</h2>${mine&&goal?`<progress aria-label="Points toward ${medals(goal)}" value="${pts}" max="${goal}"></progress>`:''}
 <small>${note}</small></div>
 <div>${steps.map(([url,label,points])=>`<a href="${url}"><b>${points}</b>${label}<span aria-hidden="true"><i class="mi mi-next" aria-hidden="true"></i></span></a>`).join('')}</div></section>`
}
export function season(d){
 const {s,viewer,mine,totals:t}=d
 const header=`<section class="arena"><div><span class="ribbon">MAXI SEASONS &nbsp; / &nbsp; ${title(s.n)}</span>
 <h1>${e(s.name)}<i>.</i></h1><p>${dayText(s.from)} – ${dayText(s.through)} · Pacific</p>
 <div class="actions">${!viewer?btn('login','Sign in to join'):mine?link('#career','My career'):btn('join','Join season',s.n)}${btn('invite',mine?'Share my pass':'Invite friends')}</div></div>
 <img src="./cup.svg" alt=""></section>`
 const strip=`<div class="season-line"><b>Day ${s.day} of 90</b><progress value="${s.day}" max="90"></progress><span>${d.count} joined</span></div>`
 const score=mine?box('Your season',grid({'Points':mine.points,'Rank':'#'+mine.place})+row('Current tier',medals(mine.points))+
 row('Shifts · 2 pts each',mine.shifts,'/shift/')+row('Floor days · 1 pt each',mine.posts,'/')+row('Reviews · 3 pts each',mine.reviews,'/boiler/')+
 row('Debates · 4 pts each',mine.debates,'#social')+row('Collaborations · 10 pts each',mine.projects,'/district/#projects')+
 fold('Leave season',btn('leave','Remove me from standings'))):''
 const show=box('Season awards',list(d.shows,x=>row(title(x.season)+' · '+date(x.starts),'MAXI Live','/live/?channel='+encodeURIComponent(x.uid)),'Results lock at the end of day 90. The broadcast time will appear here once a host is booked.')+
 link('/live/','Browse MAXI Live')+(d.mod?fold('Schedule awards on MAXI Live',form('show',
 `<label>Channel<select name="uid" required id="channels"><option value="">Loading channels…</option></select></label>
 <label>Start in your time zone<input type="datetime-local" name="starts" required></label><small>Pick a time between ${date(s.end)} and ${date(s.end+604800000)}.</small>`,'Schedule show')+(d.shows.some(x=>x.season===s.n)?btn('cancelShow','Cancel broadcast listing'):'')):''))
 return header+strip+guide(d)+split(box('Season standings',`<div class="between"><small>${title(s.n)} · Top 50</small>${refresh()}</div>${podium(d.board)}
 ${fold('Scoring and permanent badges','<p>Each shift earns 2 points. Active Floor days (UTC) earn 1. Review up to 20 different pitches for 3 each. Take a side in a weekly debate for 4. Up to 10 jointly confirmed projects started this season earn 10 each.</p><p>All eligible activity since the start counts when you join. Tied members share rank. Badges become permanent at the close. Earn Contributor at 5, Builder at 50 and Pioneer at 150 points.</p>')}`)+
 (s.n>1?box('Last season’s podium',podium(d.past)):'')+
 box('Ways to participate',row('Bounties','Find work','#tasks')+row('Weekly debate','Take a side','#social')+row('Sponsored competitions','Browse','#sponsors')+row('Profile collectibles','Visit store','#store')),
 score+(d.features.length?box('Sponsored',d.features.map(x=>row(x.title,x.brand+'',x.destination||'#sponsors')).join('')):'')+box('Community goals',progress('Clock-ins',t.shifts,250)+progress('Ideas reviewed',t.reviews,50)+progress('Collaboration credits',t.projects,20)+
 '<small>Contributions from visible season members. Each confirmed partner earns one credit.</small>')+show)
}
export function tasks(d){
 const host=box('Post a bounty',d.viewer?fold('Reserve MAXI Bucks for a task',form('create',`<b>${d.balance} MAXI Bucks available</b>${field('title','Title',70)}${field('brief','What counts as finished?',700,true)}
 <div class="pair"><label>Reward<input name="reward" type="number" min="5" max="500" value="25" required></label><label>Days open<input name="days" type="number" min="1" max="30" value="7" required></label></div>
 ${check('pool','Community challenge · let supporters add 10 Bucks each, up to 500 total',false)}
 <p>The task and winner are public. Only the poster can read the submission. We reserve the reward immediately. You may cancel before the first submission. Pick one winner by three days after submissions close or your Bucks return automatically.</p>`,'Reserve & post')):sign())
 return intro('Bounties','Offer MAXI Bucks for a specific task. Bucks are virtual rewards with no cash value.',refresh())+
 split(list(d.tasks,t=>{
  const owner=t.owner===d.viewer,open=t.state==='open',active=open&&d.now<t.due
  const entries=d.entries.filter(x=>x.task===t.id),total=t.reward+(t.bonus||0)
  return box(t.title,`<div class="between"><b class="gold">${total} MB</b>${person(t.owner,t.name)}</div><p class="body">${e(t.brief)}</p>
  ${t.bonus==null?'':'<p><b>Community challenge</b> · '+(t.bonus/10)+' supporters · '+t.bonus+' bonus Bucks</p>'}
  ${t.backed?'<p>You backed this challenge with 10 Bucks.</p>':active&&d.viewer&&!owner&&!entries.length&&t.bonus!=null&&total<=490?btn('back','Back with 10 Bucks',t.id):''}
  <small>${open?(active?'Due '+date(t.due):'Under review until '+date(t.due+259200000)):t.state==='awarded'?'Awarded':'Refunded'} · ${t.submissions} submitted</small>`+
  entries.map(x=>`<article class="event">${person(x.author,x.name)}<p class="body">${e(x.body)}</p>
  ${t.winner===x.author?'<b>Winner</b>':owner&&open&&d.now<t.due+259200000?btn('award','Award '+total+' MB',t.id+'/'+x.author):''}</article>`).join('')+
  (owner?(open&&!t.submissions?btn('cancel','Cancel & refund',t.id):''):active&&!t.backed?d.viewer?fold(entries.length?'Replace submission':'Submit work',form('submit',field('body','Notes or public portfolio link for the host',900,true),'Send to host',t.id)):sign():''))
 },'No bounties yet. Post a task to start the board.'),host)
}
export function sponsors(d){
 const submit=box('Sponsor a feature',d.viewer?fold('Propose a placement',form('propose',`${field('brand','Brand or community',48)}<label>Placement<select name="kind"><option>Competition</option><option>Creator</option><option>Event</option></select></label>
 ${field('title','Headline',80)}${field('body','Details, timing and any terms',700,true)}<label>Optional MAXI Friends link<input name="destination" maxlength="120" placeholder="Profile, Live, Boiler Room or Calendar"></label><small>Submissions need moderator approval. Listings run for this season. Arrange any sponsorship terms directly. No payments are collected here.</small>`,'Send for review')):sign())
 return intro('Sponsored features','Season competitions, community events and featured creators.',refresh())+split(
 list(d.promos,p=>{
  const entries=d.entries.filter(x=>x.promo===p.id)
  const own=p.owner===d.viewer
  return box(p.title,`<b>${e(p.brand)} · ${p.kind} · ${p.state}</b><p class="body">${e(p.body)}</p>${p.destination?link(p.destination,'View feature'):''}${person(p.owner,p.name)}`+
  (d.mod?'<div class="actions">'+(p.state!=='approved'?btn('approved','Approve',p.id):'')+(p.state!=='declined'?btn('declined','Decline or remove',p.id):'')+'</div>':'')+
  (p.kind==='Competition'&&p.state==='approved'?entries.map(x=>`<article class="event">${person(x.person,x.name)}<p class="body">${e(x.body)}</p>${x.person===p.winner?'<b>Winner</b>':own&&!p.winner?btn('choose','Select winner',p.id+'/'+x.person):''}</article>`).join('')+
   (p.winner?'<small>Competition closed</small>':own?'':d.viewer?fold('Enter competition',form('enter',field('body','The host and moderators can review entries. The winner’s entry becomes public.',700,true),'Submit entry',p.id)):sign()):''))
 },'No approved features yet. Submit a proposal to get started.'),submit)
}
const pct=x=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(2)+'%':'—'
export function report(p){
 if(!p)return sign()
 if(p.locked)return '<p>Clock in to unlock your watchlist briefing.</p>'+link('/shift/','Clock in')
 const moves=p.items.filter(x=>x.overnight!=null).sort((a,b)=>Math.abs(b.overnight)-Math.abs(a.overnight))
 const lead=moves[0]
 return `<p>${lead?lead.coin+' moved the most since the previous close, '+pct(lead.overnight)+'. '+moves.filter(x=>x.overnight>0).length+' of '+moves.length+' tracked markets rose.':'No comparable close yet. Here are the available 24-hour moves.'}</p>
 <small>${p.personal?'Your watchlist':'Market highlights'} · ${p.stale?'Delayed · ':''}${p.updated?e(p.source)+' · '+date(p.updated):'Prices unavailable'}</small>`+
 p.items.map(x=>row(x.coin,(x.overnight!=null?pct(x.overnight)+' since close · ':'')+pct(x.change)+' 24h','/markets/?asset='+x.coin)).join('')+
 (p.stamp?'<small>Previous snapshot · '+date(p.stamp)+'</small>':'')+link('/markets/?watchlist=1','Edit watchlist')
}
export function markets(d,coin){
 const votes=d.votes.filter(x=>x.coin===coin)
 const total=votes.reduce((n,x)=>n+x.total,0)
 const sentiment=box('Market sentiment',`<label>Market<select id="coin">${coins.map(x=>option(x,x,x===coin)).join('')}</select></label>
 <div class="poll">${['Bullish','Neutral','Bearish'].map(v=>{
 const x=votes.find(x=>x.choice===v)
 return `<button data-run="sentiment" data-id="${v}" aria-pressed="${!!x?.mine}" ${d.viewer?'':'disabled'}>${v}<b>${x?.total||0}</b><small>${total?Math.round((x?.total||0)*100/total)+'%':'—'}</small></button>`}).join('')}</div>
 <small>${total} public vote${total===1?'':'s'} today · Resets at midnight Pacific</small>${!d.viewer?sign():votes.some(v=>v.mine)?btn('sentiment','Clear my vote','Clear'):'<p>Pick a side to cast your vote.</p>'}`)
 const board=box('Conviction leaders',list(d.board,(x,i)=>`<a class="result" href="/community/#calls?owner=${x.owner}"><b>${i+1}</b><div>${e(x.name)}<small>${x.hits} of ${x.n} · Best streak ${x.best}</small></div><strong>${x.rate}%</strong></a>`,'The first member with five scored calls will appear here.')+
 fold('How ranking works','<p>We rank public records with five or more scored calls by the lower bound of a 95% Wilson interval. This accounts for sample size. The longest run of hits breaks ties.</p>')+link('/community/#calls','View all calls'))
 const active=d.trends.filter(t=>t.recent||t.prior)
 const trends=box('Narrative tracker',list(active,t=>row(t.sector,t.recent+' now · '+t.prior+' prior','/community/#map?coin='+t.symbols[0]),'No public calls or tagged posts in the last 48 hours.')+
 fold('Explore all sectors',d.trends.map(t=>row(t.sector,t.symbols.join(', '),'/community/#map?coin='+t.symbols[0])).join('')+'<small>Last 24 hours vs the previous 24. Counts public calls and up to 1,000 recent tagged Floor posts. A cross-post counts in both.</small>'))
 const analytics=box('MAXI+ analytics',d.plus?
  list(d.breakdown.filter(x=>x.n),x=>`<div class="mt-stats"><b>${e(x.label)} <span>${e(x.rate)}%</span></b><progress aria-label="${e(x.label)} accuracy" max="100" value="${e(x.rate)}"></progress><small>${e(x.hits)} of ${e(x.n)} correct · Best streak ${e(x.best)}</small></div>`,
  'See your accuracy by market, direction and duration once your first call is scored. Sentiment votes don’t count.')+
  '<div class="mt-actions">'+link('/community/#calls','Open public calls')+link('/community/#calls?owner='+Number(d.viewer),'My record')+'</div>':
  '<p>See accuracy by market, direction and duration with MAXI+.</p>'+link('/membership/','Membership details'))
 const briefing=box('MAXI Bot briefing',report(d.personal))
 const wallets=box('Public wallet feed',d.viewer?'<div id="watch">Opening your private list…</div>':sign())
 return intro('Market intelligence','',refresh())+
  '<div class="mt-actions">'+['Analytics','Briefing','Wallets','Sentiment'].map((label,i)=>`<button class="act" type="button" data-market-jump="${i}">${label}</button>`).join('')+'</div>'+
  split(analytics+briefing+wallets,sentiment+trends+board)
}
export function walletView(d){
 const save=fold('Follow a public address',form('follow',field('label','Private label',28)+'<label>Public Solana address<input name="address" minlength="32" maxlength="44" autocapitalize="off" autocomplete="off" required pattern="[1-9A-HJ-NP-Za-km-z]{32,44}"></label><small>Never enter a seed phrase or private key. Public addresses are sent to a Solana data provider for read-only lookup.</small>','Follow'))
 return `<p>Only you see your list. Up to six recent transactions per address.</p>${save}${d.wallets.map(x=>`<div class="event"><b>${e(x.label)}</b><small>${e(x.address)}</small>${x.unavailable?'<p>Feed unavailable. Try refreshing.</p>':''}${btn('forget','Unfollow',x.address)}</div>`).join('')}${d.events.map(x=>`<a class="line" target="_blank" rel="noopener noreferrer" href="https://explorer.solana.com/tx/${e(x.signature)}"><span>${e(x.label)} · ${x.failed?'Failed':'Finalized'}<small>${x.time?date(x.time):'Time unavailable'} · ${e(x.signature.slice(0,8))}…</small></span><i class="mi mi-next" aria-hidden="true"></i></a>`).join('')}${d.wallets.length?refresh():''}`
}
export function social(d){
 const {s,viewer,debate,prefs}=d
 const poll=box('Weekly debate',`<h2>${topics[s.week%topics.length]}</h2><small>Through ${dayText(s.debateEnd)} · Pacific</small>
 ${!viewer?sign():debate.some(x=>x.person===viewer)?'<b>You took a side this week.</b>':form('speak','<label>My position<select name="stance"><option>Agree</option><option>Disagree</option></select></label>'+field('body','Defend your position',650,true)+'<small>One public argument per week. Removing it ends your entry.</small>','Post argument',s.week+1)}
 <p>Give one vote to the strongest argument. You can move it to a different reply.</p>`+
 list(debate,x=>`<article class="event"><div class="between">${person(x.person,x.name)}<b>${x.stance} · ${x.votes} votes</b></div><p class="body">${e(x.body)}</p><div class="actions">${viewer&&x.person!==viewer?btn('vote',x.mine?'Your vote':'Vote',x.person,x.mine):''}${x.person===viewer||d.mod?btn('hide','Remove',x.person):''}</div></article>`,'Be the first to weigh in.'))
 const controls=box('Your privacy',viewer?form('prefs',check('online','Show when I’m around to connected friends',prefs.online)+check('visits','Share profile visits with other opted-in members',prefs.visits)+check('earnings','Show lifetime MAXI Bucks earned on my career',prefs.earnings)+
 '<small>Public profiles only. Visits are kept for seven days. Turning visits off clears your history in both directions.</small>','Save privacy') : sign())
 const here=box('Who’s around',viewer?list(d.friends,x=>`<div class="between">${person(x.id,x.name)}<button data-shake="${x.id}"></button></div>`,'No connected friends sharing activity right now.')+'<small>Active in the past 2½ minutes</small>'+link('#audio','Open audio rooms'):sign())
 return intro('Social club','Meet a friend, take a side or see what people shipped.',refresh())+split(poll+box('Community milestones',list(d.milestones,x=>row(x.name,x.label,'/people/'+x.id),'Confirmed milestones will appear here.')),here+controls+
 (prefs.visits?box('Recent visitors',list(d.visitors,x=>row(x.name,date(x.stamp),'/people/'+x.id),'No shared profile visits in the past seven days.')):''))
}
export function career(d){
 const {p,own,stats:x,worn,calls:c,s}=d
 const pins=d.display||['projects','launches','endorsements']
 const honors=(founder(d)&&s.n!==1?'<span class="mx-founder">Founding Class</span>':'')+(reputation(d)?'<span>'+e(reputation(d))+'</span>':'')
 const summary=d.joined?title(s.n)+' / '+s.name:p.handle?'@'+p.handle:'MAXI Friends'
 const tagline=pins.includes('shifts')||!x.shifts?summary:summary+' · '+x.shifts+(x.shifts===1?' clock-in':' clock-ins')
 const showcase='<div class="mx-cred mx-pins">'+highlights(d).map(([label,n])=>'<span><b>'+e(n)+'</b>'+e(label)+'</span>').join('')+'</div>'
 const edit=own?'<div class="actions">'+btn('idcard','My MAXI ID','',true)+link('/community/#wrapped','MAXI Wrapped')+'</div>'+
 fold('Edit highlights',form('showcase','<p>Pick up to three stats for your profile and ID. Other public stats stay visible.</p><output aria-live="polite"></output>'+Object.entries(labels).map(([k,label])=>check(k,label,pins.includes(k))).join(''),'Save highlights')):''
 const totals=Object.fromEntries(Object.entries(labels).filter(([k])=>k!=='accuracy'&&!pins.includes(k)).map(([k,label])=>[label,x[k]]))
 return intro('MAXI Identity','Career stats carry over each season.',link('/people/'+p.id,'View profile'))+
 split('<section class="box mx-identity">'+art(worn,p.name,tagline)+(honors?'<div class="mx-cred">'+honors+'</div>':'')+showcase+edit+
 fold('More career stats',grid(totals)+
 (x.earned!=null?row('Lifetime Bucks earned',x.earned+' MB'):'')+(own?'<small>'+(p.earnings?'Lifetime earnings are public.':'Only you see lifetime earnings.')+'</small>':'')+
 '<small>Peer-confirmed achievements include collaborations confirmed by both partners, accepted endorsements, bounty wins and contest wins. Earnings exclude refunds.</small>')+
 (own?'<div class="actions">'+link('#social','Privacy')+link('#store','Customize')+link('/community/#rewind','Badge card')+'</div>':'')+'</section>',
 box('Season honors',(d.joined?row(s.name,'In progress','#season'):own?link('#season','Join the season'):'')+list(d.history,x=>row((x.season===1?'The Founding Class':title(x.season))+' · '+x.badge,'#'+x.place+' · '+x.points+' pts'),'Finished seasons and permanent badges appear here.'))+
 box('Market calls',(c.decided||c.open?grid({'Accuracy':c.decided?Math.round(100*c.hits/c.decided)+'%':'—','Scored':c.decided,'Open':c.open}):'<p>No calls yet.</p>')+link('/community/#calls?owner='+p.id,'View calls')))
}
export function store(d){
 const {worn,s,plus,owned}=d
 return intro('Profile store',plus?'Prism and After hours are included with MAXI+. Equip them together or separately.':'Customize your badge, nameplate and background.',link('/profile','View profile'))+
 `<div class="season-line"><b>${d.balance} MAXI Bucks</b><span>${plus?'MAXI+ · Up to 24 Circles':'Up to 12 Circles'}</span>${link('#career','My career')} ${link('/shift/#store','HQ store')}</div>
 <div class="shelf">${[...cosmetics].sort((a,b)=>plus?Number(b.limit==='plus')-Number(a.limit==='plus'):0).map(c=>{
 const active=worn[c.slot]===c.key,unlocked=owned.includes(c.key)||c.limit==='plus'&&plus
 return box(c.title,art({[c.slot]:c.key},c.title,c.slot)+
 '<small>'+c.slot+(c.limit==='first'?' · Season 01 collectible':c.limit==='plus'?' · MAXI+ exclusive':'')+'</small>'+
 (active?btn('remove','Unequip',c.key):unlocked?btn('equip','Equip',c.key):c.limit==='plus'?link('/membership/','Membership details'):c.limit==='first'&&s.n!==1?'<b>Edition closed</b>':c.cost>d.balance?link('/shift/','Earn '+(c.cost-d.balance)+' more MB'):btn('buy','Buy & equip · '+c.cost+' MB',c.key,true)))
 }).join('')}</div>`
}
export function audio(d){
 return intro('Live audio','Eight seats per room. Listen first, then take the mic for up to a minute.',refresh())+
 split(box('Open rooms',list(d.rooms,r=>`<div class="event"><h3>${e(r.title)}</h3><small>${e(r.name)} · Closes by ${date(r.expires)}</small><div class="actions">${btn('listen',r.owner===d.viewer?'Host room':'Listen',r.id,true)}${r.owner===d.viewer||d.mod?btn('end','End room',r.id):''}</div></div>`,'No open rooms. Start one to bring people together.')),
 box('Host a room',form('create',field('title','Room topic',50)+'<p>Anyone with a public profile can join. Your microphone stays off until you choose to speak. Rooms expire after one hour. Leaving disconnects listeners.</p>','Open room')))
}

