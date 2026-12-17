import {controls,accuracy} from './cards.js'
import {medals,title} from '../seasons/rules.js'
import {dayText} from '../seasons/ui.js'
const e=window.MF.esc
export function week(d){
 const {stats:x,calls:c,mine:m}=d
 const dates=dayText(d.start)+' – '+dayText(d.end)
 const score=m?'#'+m.place:'—'
 const pages=[
  ['Your week',x.shifts+' / 7','days clocked in',x.posts+' Floor posts','/shift/','Open timecard'],
  ['Your network',x.friends,'new connections',x.reviews+' pitches reviewed · '+x.projects+' new confirmed collaborations','/district/','Meet people'],
  ['Your calls',accuracy(c),'accuracy',c.decided?c.hits+' hits out of '+c.decided+' scored calls':'No calls settled this week.','/community/#calls','See calls'],
  [title(d.s.n),m?score:'Unranked',m?'current rank':'Join the season',m?m.points+' pts · '+medals(m.points):'Eligible activity counts from day one.','/seasons/','Open Seasons']
 ]
 const design={name:'MAXI-Wrapped-'+d.end,type:'WRAPPED',head:d.name,sub:dates,tag:title(d.s.n).toUpperCase(),
 stats:[['Shifts',x.shifts],['Connections',x.friends],['Reviews',x.reviews],['Call accuracy',accuracy(c)]],
 footer:(m?'Current rank '+score+'  ·  ':'')+x.projects+' new collaborations  ·  '+c.decided+' scored calls',url:'https://maxifriends.com/community/#wrapped'}
 return {pages,dates,design}
}
export function renderWeek(d){
 const {dates}=week(d)
 return `<div class="intro"><div><h1>MAXI Wrapped</h1><p>${dates} · Pacific</p></div><a class="act" href="#rewind">Weekly Rewind →</a></div>
 <div class="columns mx-week"><div><section class="mx-story" aria-label="Weekly highlights"></section>
 <small>Updates daily. Collaborations count projects started in the last seven Pacific days and confirmed by both partners. Accuracy uses calls scored in that window. Rank is current.</small></div>
 <div><section class="box"><h2>Share your week</h2><canvas class="mx-card" width="1200" height="675" role="img"></canvas><div class="mx-actions"></div><small>Only you see this recap until you share it. Save the PNG and attach it to your X draft.</small></section>
 <a class="act" href="/seasons/#career">View career &amp; MAXI ID →</a></div></div>`
}
export function bindWeek(d,root){
 const {pages,design}=week(d)
 const stage=root.querySelector('.mx-story')
 let start
 function go(i,focus=false){
  const [label,value,sub,desc,url,cta]=pages[i]
  stage.dataset.page=i
  stage.innerHTML=`<div class="mx-dots">${pages.map((p,j)=>'<i class="'+(j<=i?'seen':'')+'"></i>').join('')}</div>
   <b>${e(label)} · 0${i+1} / 04</b>
   <div aria-live="polite"><strong>${e(value)}</strong><h2>${e(sub)}</h2><p>${e(desc)}</p></div>
   <a href="${url}">${e(cta)} →</a><div class="between"><button aria-label="Previous highlight">←</button><button>${i===3?'Replay':'Next →'}</button></div>`
  const [prev,next]=stage.querySelectorAll('button')
  prev.onclick=()=>go((i+3)%4,'prev')
  next.onclick=()=>go((i+1)%4,'next')
  if(focus)(focus==='prev'?prev:next).focus({preventScroll:true})
 }
 stage.ontouchstart=ev=>{start=ev.touches[0].clientX}
 stage.ontouchend=ev=>{
  const dx=ev.changedTouches[0].clientX-start
  if(Math.abs(dx)>65)go((Number(stage.dataset.page)+(dx<0?1:3))%4)
 }
 go(0)
 controls(root.querySelector('.box'),design)
}
