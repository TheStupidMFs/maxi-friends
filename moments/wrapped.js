import {controls,accuracy} from './cards.js?v=clear1'
import {medals,title} from '../seasons/rules.js'
import {dayText} from '../seasons/ui.js'
const e=window.MF.esc
const count=(n,word,plural=word+'s')=>n+' '+(n===1?word:plural)
export function week(d){
 const {stats:x,calls:c,mine:m}=d
 const sameYear=d.start.slice(0,4)===d.end.slice(0,4)
 const dates=(sameYear?dayText(d.start).split(',')[0]:dayText(d.start))+' – '+dayText(d.end)
 const score=m?'#'+m.place:'—'
 const pages=[
  ['Your week',x.shifts+' / 7','days clocked in',count(x.posts,'Floor post'),'/shift/','Open timecard'],
  ['Your network',x.friends,x.friends===1?'new connection':'new connections',count(x.reviews,'pitch','pitches')+' reviewed · '+count(x.projects,'collaboration'),'/district/','Meet people'],
  ['Your calls',c.decided?accuracy(c):'0',c.decided?'call accuracy':'calls scored',c.decided?count(c.hits,'hit')+' out of '+count(c.decided,'scored call'):'Accuracy appears once a call is scored.','/community/#calls','See calls'],
  [title(d.s.n),m?score:'Unranked',m?'current rank':'Join the season',m?count(m.points,'point')+' · '+medals(m.points):'Your activity counts from day one.','/seasons/','Open Seasons']
 ]
 const design={name:'MAXI-Wrapped-'+d.end,type:'WRAPPED',head:d.name,sub:dates,tag:title(d.s.n).toUpperCase(),
 stats:[['Clock-ins',x.shifts],['Connections',x.friends],['Reviews',x.reviews],['Call accuracy',accuracy(c)]],
 footer:(m?'Current rank '+score+'  ·  ':'')+count(x.projects,'collaboration')+'  ·  '+count(c.decided,'scored call'),url:'https://maxifriends.com/community/#wrapped'}
 return {pages,dates,design}
}
export function renderWeek(d){
 const {dates}=week(d)
 return `<div class="intro"><div><h1>MAXI Wrapped</h1><p>${dates} · Pacific</p></div><button data-card>View share card</button></div>
 <div class="columns mx-week"><div><section class="mx-story" aria-label="Weekly highlights"></section>
 <details><summary>How your week is counted</summary><p>The last seven days update daily on Pacific time. Projects count if they started this week and both partners confirmed them. Accuracy uses calls scored this week. Rank is current.</p></details></div>
 <div><section class="box" aria-label="Share your week" tabindex="-1"><h2>Share your week</h2><canvas class="mx-card" width="1200" height="675" role="img"></canvas><div class="mx-actions"></div><small>Private until you share. To post on X, download the PNG and attach it to your draft.</small></section>
 <div class="actions"><a class="act" href="#rewind">Make a badge card</a><a class="act" href="/seasons/#career">My MAXI ID</a></div></div></div>`
}
export function bindWeek(d,root){
 const {pages,design}=week(d)
 const stage=root.querySelector('.mx-story'),card=root.querySelector('.mx-week .box')
 let start
 function show(){
  card.focus({preventScroll:true})
  card.scrollIntoView({block:'center'})
 }
 root.querySelector('[data-card]').onclick=show
 function go(i,focus=false){
  const [label,value,sub,desc,url,cta]=pages[i]
  stage.dataset.page=i
  stage.innerHTML=`<div class="mx-dots">${pages.map((p,j)=>'<i class="'+(j<=i?'seen':'')+'"></i>').join('')}</div>
   <b>${e(label)} · 0${i+1} / 04</b>
   <div aria-live="polite"><strong${String(value).length>5?' class="mx-phrase"':''}>${e(value)}</strong><h2>${e(sub)}</h2><p>${e(desc)}</p></div>
   <a href="${url}">${e(cta)}</a><div class="between"><button aria-label="Previous highlight"><i class="mi mi-back" aria-hidden="true"></i></button><button>${i===3?'View share card':'Next'}</button></div>`
  const [prev,next]=stage.querySelectorAll('button')
  prev.onclick=()=>go((i+3)%4,'prev')
  next.onclick=i===3?show:()=>go(i+1,'next')
  if(focus)(focus==='prev'?prev:next).focus({preventScroll:true})
 }
 stage.onkeydown=ev=>{
  if(!['ArrowLeft','ArrowRight'].includes(ev.key)||ev.altKey||ev.ctrlKey||ev.metaKey)return
  ev.preventDefault()
  go((Number(stage.dataset.page)+(ev.key==='ArrowRight'?1:3))%4,'next')
 }
 stage.ontouchstart=ev=>{start=ev.touches.length===1?ev.touches[0]:null}
 stage.ontouchend=ev=>{
  if(!start)return
  const end=ev.changedTouches[0],dx=end.clientX-start.clientX
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(end.clientY-start.clientY))go((Number(stage.dataset.page)+(dx<0?1:3))%4)
  start=null
 }
 go(0)
 controls(card,design)
}
