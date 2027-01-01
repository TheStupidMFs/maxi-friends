import {plans,edit,check,when} from './daily-plans.js?v=nav3'
import {coins} from './daily-art.js?v=1'

const $=s=>document.querySelector(s)
const options=[['Jade',125],['Rose',75],['Cobalt',25]]
function celebrate(message){
 const el=document.createElement('div')
 el.className='dy-toast dy-win'
 el.setAttribute('role','status')
 // Only celebrate confirmed changes in the activity response.
 const fooly=document.createElement('img')
 fooly.src='/rooftop/fooly.png'
 fooly.alt=''
 fooly.width=28
 fooly.height=36
 el.append(fooly,document.createTextNode('Great work!  '+message))
 document.body.append(el)
 setTimeout(()=>el.remove(),4800)
}
export function start(){
 const session=MF.token()
 if(!session)return
 let data,r=window.mfDailyActivity,seq=0,signature='',owner
 const current=()=>session===MF.token()
 const text=(selector,value)=>{
  const n=$(selector)
  if(n&&n.textContent!==value)n.textContent=value
 }
 function draw(){
  if(!current()||!data||!owner)return
  const next=plans(owner).find(p=>!p.done&&p.at>Date.now())
  const balance=$('.bell[data-member-key^="'+owner+'/"] .roof-bucks b')
  if(balance){
   const from=balance.dataset.previous
   if(from&&Number(from)!==data.balance&&balance.getBoundingClientRect().bottom>0&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
    balance.animate?.([{color:'#ffdc50'},{color:'#fff'}],{duration:320})
   balance.dataset.previous=String(data.balance)
  }
  const amount=data.balance.toLocaleString()+' Bucks'
  text('.dy-Rewards',amount)
  text('.bell[data-member-key^="'+owner+'/"] .roof-bucks b',data.balance.toLocaleString())
  text('.dy-Calendar',next?when(next):'Plan an event')
  const bell=$('.bell[data-member-key] .bell-face')
  if(bell&&!$('.dy-today')){
   const section=document.createElement('section')
   section.className='dy-today'
   bell.after(section)
  }
  const home=$('.dy-today'),box=$('.dy-rewards')
  if(!home&&!box)return
  const key='mf.goal.'+owner
  const left=options.filter(([name])=>!data.styles?.includes(name.toLowerCase()))
  let chosen
  try{chosen=localStorage.getItem(key)}catch{}
  const [name,cost]=left.find(x=>x[0]===chosen)||left[0]||['',0]
  const goal=cost?(cost>data.balance?(cost-data.balance)+' Bucks to '+name+' ID':name+' ID ready to unlock'):'All ID finishes unlocked'
  const stamp=JSON.stringify([data.balance,goal,next,r?.xp,r?.bucks,data.award,data.desk?.theme])
  if(signature===stamp&&(!home||home.firstChild)&&(!box||box.firstChild))return
  signature=stamp
  const wallet=`<a class="dy-wallet" href="/bucks/">${coins()}<span>MAXI BUCKS</span><b>${data.balance.toLocaleString()}</b>
   <progress max="${cost||1}" value="${Math.min(cost||1,cost?data.balance:1)}"></progress><strong>${goal}</strong></a>`
  if(home){
   home.innerHTML=wallet+`<div class="dy-row"><a href="/calendar"><b>Calendar</b><span></span></a><button type="button">＋ Add event</button></div>`
   home.querySelector('.dy-row span').textContent=next?next.title+' · '+when(next):'Plan your next show'
   home.querySelector('button').onclick=()=>edit(owner)
  }
  if(box){
   box.innerHTML=wallet+`<div class="dy-row"><b>Activity Bucks</b><b>${Number(r?.bucks||0)} / 200 today</b></div><progress max="200" value="${Number(r?.bucks||0)}"></progress>
   <small>+${data.award||0} clock-in Bucks · Separate from activity</small>
   ${cost?'<h3>Choose a goal</h3><div class="dy-targets"></div>':''}
   <a class="dy-pass" href="#bank" data-finish="${name}"><small>MAXI ID  /  ${name||'Collection'}</small><strong></strong><span></span></a>
   <div class="dy-row"><a href="#bank">History & finishes</a><a href="/calendar">Calendar</a></div>`
   for(const [label,price] of left){
    const b=document.createElement('button')
    b.textContent=label+' · '+price;b.type='button';b.setAttribute('aria-pressed',label===name)
    b.onclick=()=>{try{localStorage.setItem(key,label);draw()}catch{b.textContent='Storage off'}}
    box.querySelector('.dy-targets').append(b)
   }
   if(cost&&data.balance>=cost){
    const unlock=document.createElement('button')
    unlock.className='dy-unlock'
    unlock.type='button'
    unlock.textContent='Unlock '+name+' ID · '+cost+' Bucks'
    unlock.onclick=async()=>{
     if(!current()||!confirm('Spend '+cost+' MAXI Bucks to unlock and equip the '+name+' ID?'))return
     unlock.disabled=true
     try{
      const updated=await MF.api('/shift/style',{theme:name.toLowerCase()})
      if(!current()||updated.person?.id!==owner)return
      seq++;data=updated;signature='';draw()
      const cash=$('#cash')
      if(cash)cash.textContent=data.balance.toLocaleString()+' MAXI Bucks'
      celebrate(name+' ID equipped')
     }catch(e){if(current()){unlock.disabled=false;unlock.textContent=e.message}}
    }
    box.querySelector('.dy-pass').after(unlock)
   }
   box.querySelector('.dy-pass strong').textContent=data.person.name
   box.querySelector('.dy-pass span').textContent=cost?'View finishes · '+cost+' Bucks':'View your collection'
  }
 }
 async function refresh(){
  if(!current()||document.hidden)return
  const v=++seq
  try{
   const result=await MF.api('/shift/state')
   if(!current()||v!==seq||!result.person?.id||!Number.isFinite(result.balance))return
   data=result;owner=result.person.id
   if(r&&r.day===data.today){
    const key='mf.progress.'+owner
    try{
     const prev=JSON.parse(localStorage.getItem(key)||'null')
     const count=r.tasks.filter(t=>t.done).length
     if(prev?.day===r.day&&r.xp>prev.xp){
      const change=Math.max(0,r.bucks-prev.bucks)
      celebrate((count===3&&prev.count<3?'Daily set complete · ':'')+'+'+(r.xp-prev.xp)+' XP'+(change?' · +'+change+' MAXI Bucks':''))
     }
     localStorage.setItem(key,JSON.stringify({day:r.day,xp:r.xp,bucks:r.bucks,count}))
    }catch{}
   }
   draw();check(owner)
  }catch{}
 }
 const menu=$('.mf-menu')
 const menuChange=new MutationObserver(()=>{
  if(menu?.open){
   const group=menu.querySelector('.tf-links details')
   if(group)group.open=true
   draw();refresh()
  }
 })
 if(menu)menuChange.observe(menu,{attributes:true,attributeFilter:['open']})
 let queued=false
 new MutationObserver(()=>{
  if(!queued&&($('.bell[data-member-key] .bell-face')&&!$('.dy-today')||$('.dy-rewards:empty'))){
   queued=true;requestAnimationFrame(()=>{queued=false;draw()})
  }
 }).observe(document.body,{childList:true,subtree:true})
 window.addEventListener('mf-activity',e=>{r=e.detail;refresh()})
 window.addEventListener('mf-bank',refresh)
 document.addEventListener('maxi:moment',e=>{if(e.detail?.kind==='Opening bell')refresh()})
 window.addEventListener('mf-plans',draw)
 window.addEventListener('storage',e=>{if(current()&&e.key?.startsWith('mf.plans.'))draw()})
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
 const tick=()=>{if(!document.hidden&&current()&&owner){check(owner);draw()}}
 setInterval(tick,30000)
 document.addEventListener('visibilitychange',tick)
 if(['/','/shift/','/calendar','/studio/record/'].includes(location.pathname)||$('.mf-menu[open]'))refresh()
 else if(Object.keys(localStorage).some(k=>k.startsWith('mf.plans.')))refresh()
}
