import {Decks} from './decks.js'
import {MaxiGame} from './engine.js'
import {api,competition} from './highscores.js'

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const titles=Decks.sets.map(set=>set.title);
  let selected=0, pack=null, tourStage=0;
  let ranked=null,saving=null;
  const practice=()=>modal('practiceMenu','Practice');
  const lobby=competition({modal,enter,practice});
  const room=Room.mount($('room')), tour=Room.mount($('tourScene'));
  const {tiers, playMs} = MaxiGame;
  const paint = Skyline.mount($('sky'), $('lettering'));
  const namespace = 'maxi.arcade.practice.v1.';
  function read(key, fallback, tab = false) {
    try {
      return JSON.parse((tab ? sessionStorage : localStorage).getItem(namespace + key)) ?? fallback;
    } catch { return fallback; }
  }
  function write(key,value,tab = false) {
    try {
      const store = tab ? sessionStorage : localStorage;
      if(value === null) store.removeItem(namespace + key);
      else store.setItem(namespace + key, JSON.stringify(value));
    } catch { /* A game still works when browser storage is blocked. */ }
  }
  let state=read('tap.run',null,true);
  const saved=Decks.restore(state?.packIds,state?.set);
  if(saved && MaxiGame.valid(saved,state)){
    select(state.set);
    pack=saved;
  }else state=null;
  function select(id){
    selected=id;
    $('crew').setAttribute('aria-pressed',String(id===0));
    $('air').setAttribute('aria-pressed',String(id===1));
  }
  function showTour(index){
    tourStage=index;
    tour(index,reduce);
    $('tourLabel').textContent=index+' / 7  ·  '+Room.names[index];
    $('tourInfo').textContent=Room.describe[index];
    for (const [i,b] of document.querySelectorAll('.tour-buttons button').entries())
      b.setAttribute('aria-pressed',String(index===i));
    $('backStage').disabled=index===0;
    $('forwardStage').textContent=index===7?'Done':'Next upgrade';
  }
  function openTour(){
    modal('showroom','Fooly’s place');
    showTour(Room.count(state));
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let soundOff = Boolean(read('mute',false));
  let reduce = read('reduce',motion.matches);
  let timed=read('tap.timed',false)===true;
  let best=Number(read('tap.best',0)) || 0;
  let audio, timer, currentScreen = '', previousPhase = '', lastSecond;
  function enableSound(){
    if (soundOff) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{/* Optional on mobile and silent browsers. */}
  }
  function chime(notes) {
    if (!audio || soundOff || document.hidden || audio.state!=='running') return;
    for(let i=0;i<notes.length;i++) {
      const t=audio.currentTime+i*.087, tone=audio.createOscillator(),volume=audio.createGain();
      tone.type='square';tone.frequency.value=notes[i];
      volume.gain.setValueAtTime(.0001,t);
      volume.gain.exponentialRampToValueAtTime(.026,t+.008);
      volume.gain.exponentialRampToValueAtTime(.0001,t+.17);
      tone.connect(volume);volume.connect(audio.destination);tone.start(t);tone.stop(t+.18);
    }
  }
  function showPreferences(){
    const label = soundOff?'Unmute sound':'Mute sound';
    $('sound').setAttribute('aria-label',label);$('sound').title=label;
    $('sound').querySelector('use').setAttribute('href',soundOff?'#silent':'#speaker');
    $('timed').checked=timed;
    $('pace').textContent=timed?'25s each':'No timer';
    $('quiet').checked=soundOff;$('reduced').checked=reduce;
    document.body.classList.toggle('reduced',reduce);
  }
  function toggleSound() {
    soundOff=!soundOff;write('mute',soundOff);showPreferences();
    if(!soundOff){enableSound();chime([523,784]);}
  }
  function updateCity(burst=false) {
    const stage=Room.count(state);
    paint(!!state,0,0,reduce||!!state);
    $('pad').hidden=!state;
    room(state?stage:null,reduce,burst);
    if(!state)return;
    const won=state.phase==='reveal' && state.history.at(-1)?.reason==='hit';
    $('steps').replaceChildren(...Array.from({length:7},(_,i)=>{
      const mark=el('i',''); if(i<stage)mark.classList.add('earned');return mark;
    }));
    $('upgradeCount').textContent=stage+' / 7';
    $('unlock').classList.toggle('won',won);
    $('unlock').textContent=won?'Unlocked  ·  '+Room.names[stage]:
      state.phase==='done'?Room.names[stage]+'  ·  '+stage+' of 7 upgrades':
      'Next upgrade  ·  '+Room.names[stage+1];
  }
  function el(tag,text){
    const item=document.createElement(tag);item.textContent=text;return item;
  }
  function modal(name,title) {
    for(const mode of ['rules','prefs','exit','share','showroom','lobby','practiceMenu'])$(mode).hidden=name!==mode;
    $('dialogTitle').textContent=title;
    if(!$('modal').open)$('modal').showModal();
    $('modal').scrollTop=0;
  }
  function showScore(){
    const playing=currentScreen==='game'||!!ranked;
    $('scoreLabel').textContent=playing?'Score':'Practice PB';
    $('score').textContent=String(playing?state.score:best).padStart(3,'0');
  }
  function reviewQuestion(q,r){
    const row=el('li','');
    row.dataset.tier=r.tier;
    const title=el('div','');
    title.className='review-line';
    title.append(el('div',q.question),el('span',r.reason==='hit'?'+'+r.points+' pts':r.reason==='miss'?'Missed':'Time’s up'));
    row.append(title);
    if(r.reason==='miss')row.append(el('p','You chose '+q.choices[r.pick]+'.'));
    row.append(el('strong','Answer · '+q.answer),el('p',q.explanation));
    if(q.source){
      const link=el('a','Source · '+new URL(q.source).hostname.replace(/^www\./,''));
      link.href=q.source;
      link.target='_blank';
      link.rel='noreferrer noopener';
      link.setAttribute('aria-label','Source for '+q.answer+' (opens in a new tab)');
      row.append(link);
    }
    return row;
  }
  function summary(){
    const hits=Room.count(state);
    $('review').open=false;
    const newBest=!ranked&&state.score>best;
    if(newBest){
      best=state.score;write('tap.best',best);
    }
    $('again').textContent=ranked?'High scores':'Play again';
    $('resultNote').textContent=ranked?'Daily score saved · '+ranked.day:'Practice only · No XP or MAXI Bucks';
    if(ranked){
      const current=ranked;
      api('board?period=today').then(board=>{
        if(ranked!==current||current.day!==board.day)return;
        const mine=board.players.find(r=>r.me),team=board.teams.find(r=>r.me);
        if(mine)$('resultNote').textContent='Today · #'+mine.rank+' among players'+
          (team?' · '+team.name+' #'+team.rank+' among teams':'');
      }).catch(()=>{});
    }
    $('summary').textContent=ranked?'Daily complete':newBest?'Personal best!':'Practice complete';
    $('total').replaceChildren(String(hits),el('small',' / '+pack.length+' correct'));
    $('hits').textContent=state.score+' points · '+(hits===7?'Penthouse unlocked!':Room.names[hits]);
    $('results').replaceChildren(...state.history.map((r,i)=>reviewQuestion(pack[i],r)));
    $('copy').textContent=ranked?'Copy challenge':'Copy score';
    $('announce').textContent=$('summary').textContent+'. '+hits+' of '+pack.length+' correct. '+$('hits').textContent;
    $('total').focus({preventScroll:true});
    chime([392,523,659,784,1047]);
  }
  function progress(){
    $('markers').replaceChildren(...pack.map((q,i)=>{
      const r=state.history[i], item=el('li',r?(r.tier?'✓':'×'):i+1);
      if(r)item.dataset.tier=r.tier;
      else if(i===state.index)item.setAttribute('aria-current','step');
      item.setAttribute('aria-label','Round '+(i+1)+(r?', '+tiers[r.tier].name:''));
      return item;
    }));
  }
  function clock(now){
    const remain=Math.max(state.deadline-now,0), seconds=Math.ceil(remain/1000);
    const playing=state.phase==='play';
    if(lastSecond!==seconds) {
      $('sec').textContent=seconds+'s';
      $('game').classList.toggle('urgent',playing&&seconds<=5);
      if(playing&&seconds<=3&&seconds>0)chime([330]);
      if(playing&&seconds===5)$('announce').textContent='Five seconds left.';
      lastSecond=seconds;
    }
    const fraction=remain/playMs;
    $('meter').firstElementChild.style.transform='scaleX('+(reduce?Math.ceil(fraction*10)/10:fraction)+')';
  }
  // A fast second tap must not activate a different button that just
  // appeared under the same finger. Keyboard activation has detail zero.
  let lastTap;
  function tapOnce(event,callback){
    if(event.detail>0){
      const {timeStamp,clientX,clientY}=event;
      if(lastTap&&timeStamp-lastTap.timeStamp<300&&
         Math.hypot(clientX-lastTap.clientX,clientY-lastTap.clientY)<24)return;
      lastTap={timeStamp,clientX,clientY};
    }
    callback();
  }
  function round(manual){
    const index=state.index;
    const q=pack[index],playing=state.phase==='play';
    const running=playing && state.timed;
    $('saveError').hidden=true;
    $('instruction').textContent=ranked?'Daily challenge · Tap one answer':'Tap one answer';
    $('question').hidden=!playing;
    $('reveal').hidden=playing;
    $('time').hidden=$('meter').hidden=!running;
    $('value').hidden=!playing;
    $('value').textContent=tiers[q.tier].points+' pts';
    $('value').dataset.tier=q.tier;
    $('category').textContent=q.category;
    $('number').textContent=(index+1)+' / '+pack.length;
    $('prompt').textContent=q.question;
    $('game').classList.remove('urgent');
    lastSecond=null;
    progress();
    if(playing){
      if(running)clock(Date.now());
      $('choices').replaceChildren(...q.choices.map((answer,i)=>{
        const button=el('button','');
        button.type='button';
        const letter=el('b','ABCD'[i]);
        letter.setAttribute('aria-hidden','true');
        button.append(letter,el('span',answer));
        button.onclick=event=>tapOnce(event,()=>act('choose',i,index));
        return button;
      }));
      $('announce').textContent='Question '+(index+1)+' of '+pack.length+'. Tap one answer.';
      if(!$('modal').open)$('prompt').focus({preventScroll:true});
      if(manual)chime([392,523]);
      return;
    }
    const r=state.history[index],hit=r.reason==='hit';
    $('choices').replaceChildren();
    $('rarity').dataset.tier=r.tier;
    $('rarity').textContent=hit?'Correct! · '+tiers[r.tier].name+' +'+r.points+' pts':r.reason==='timeout'?'Time’s up':'Not quite';
    $('picked').hidden=r.reason!=='miss';
    $('picked').textContent=r.reason==='miss'?'You picked '+q.choices[r.pick]+'.':'';
    $('solution').textContent=(hit?'':'Correct answer · ')+q.answer;
    $('fact').textContent=q.explanation;
    $('next').textContent=index===pack.length-1?'See results':'Next question';
    $('announce').textContent=[$('rarity').textContent,$('picked').textContent,$('solution').textContent,$('fact').textContent].filter(Boolean).join(' ');
    if(!$('modal').open)$('rarity').focus({preventScroll:true});
    if(manual)chime(hit?[523,659,784,988,1047,1319,1568].slice(0,r.tier+2):[294,220]);
  }
  function render(manual=false){
    const screen=!state?'start':state.phase==='done'?'finish':'game';
    const phase=screen==='game'?state.index+'-'+state.phase:screen;
    const changed=phase!==previousPhase;
    previousPhase=phase;currentScreen=screen;
    for(const name of ['start','game','finish'])$(name).hidden=name!==screen;
    document.body.dataset.screen=screen;
    const quit=ranked?'Pause challenge':'End practice';
    $('quit').title=quit;$('quit').setAttribute('aria-label',quit);
    $('game').setAttribute('aria-label',ranked?'Daily challenge':'Practice game');
    $('options').hidden=screen==='game';$('quit').hidden=screen!=='game';
    if(changed){
      window.scrollTo(0,0);
      if(screen!=='game' && $('modal').open)$('modal').close();
      updateCity(manual && state?.phase==='reveal' && state.history.at(-1)?.tier>0);
    }
    if(screen==='finish')summary();
    if(screen==='game')round(manual);
    showScore();
    if(!ranked)write('tap.run',state,true);
    if(!state?.deadline){clearInterval(timer);timer=null;}
    else if(!timer)timer=setInterval(tick,100);
  }
  // Ranked play never writes a score to storage. Only render a new
  // answer after the Worker accepts the tap and sends the updated run.
  function enter(run,reveal=false){
    if($('modal').open)$('modal').close();
    enableSound();
    ranked=run;
    pack=run.pack;
    const count=run.history.length;
    state={history:run.history,score:run.score,timed:false,deadline:0,
      index:reveal?count-1:Math.min(count,6),phase:reveal?'reveal':count===7?'done':'play'};
    previousPhase='';
    render(true);
  }
  async function commit(index,pick){
    const current=ranked;
    saving=current;
    for(const b of $('choices').children)b.disabled=true;
    $('instruction').textContent='Checking answer…';
    try{
      const result=await api('answer',{day:current.day,index,pick});
      if(current===ranked)enter(result.run,true);
    }catch(e){
      if(current!==ranked)return;
      $('instruction').textContent='Answer unconfirmed';
      $('saveMessage').textContent=e.status&&e.status<500?e.message:'Check your connection and resume to see your saved progress.';
      $('saveError').hidden=false;
      $('recover').focus();
    }finally{if(saving===current)saving=null;}
  }
  function act(type,pick,index=state?.index){
    if(currentScreen!=='game'||saving||index!==state.index)return;
    if(ranked&&state.phase==='play'){
      if(type==='choose')commit(index,pick);
      return;
    }
    const next=MaxiGame.step(pack,state,{type,pick,index},Date.now());
    if(state!==next){state=next;render(true);}
  }
  function tick(){
    if(!state?.deadline)return;
    const now=Date.now();
    if(now>=state.deadline)act('tick');
    else clock(now);
  }
  function play(){
    if($('modal').open)$('modal').close();
    ranked=null;saving=null;
    const key='tap.deal.'+selected;
    const deal=Decks.deal(selected,read(key,{}));
    pack=deal.pack;
    write(key,deal.seen);
    enableSound();
    state=MaxiGame.create(pack,Date.now(),timed,selected);
    render(true);
  }
  function end(){
    ranked=null;saving=null;state=null;$('announce').textContent='';render();$('begin').focus({preventScroll:true});
  }
  async function copy(){
    const challenge=ranked?'Daily challenge · '+ranked.day:'Practice · '+titles[selected];
    const text=['MAXIMALIST • MAXI Friends',challenge+' • '+state.score+' points',
      Room.names[Room.count(state)]+' • '+Room.count(state)+'/7 upgrades',
      'Can you beat my score? https://maxifriends.com/maximalist/'].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      $('copy').textContent='Copied!';$('announce').textContent='Score copied.';
    }catch{
      modal('share','Copy score');$('card').value=text;$('card').select();
    }
  }
  $('levels').replaceChildren(...tiers.slice(1).map((tier,index)=>{
    const row=el('li','');row.dataset.tier=index+1;
    row.append(el('span',tier.name),el('b',tier.points+' pts'));return row;
  }));
  $('crew').onclick=()=>select(0);
  $('air').onclick=()=>select(1);
  $('begin').onclick=()=>lobby();
  $('scores').onclick=()=>lobby('scores');
  $('practice').onclick=practice;
  $('startPractice').onclick=event=>tapOnce(event,play);
  $('again').onclick=event=>tapOnce(event,()=>ranked?lobby('scores'):play());
  $('recover').onclick=()=>{end();lobby()};
  $('tour').onclick=$('compare').onclick=openTour;
  document.querySelector('.tour-buttons').replaceChildren(...Room.names.map((name,i)=>{
    const b=el('button',i);b.setAttribute('aria-label',i+' · '+name);b.onclick=()=>showTour(i);return b;
  }));
  $('backStage').onclick=()=>showTour(Math.max(0,tourStage-1));
  $('forwardStage').onclick=()=>tourStage===7?$('modal').close():showTour(tourStage+1);
  $('next').onclick=event=>tapOnce(event,()=>act('next'));
  $('timed').onchange=()=>{timed=$('timed').checked;write('tap.timed',timed);showPreferences();};
  $('copy').onclick=copy;$('home').onclick=$('leave').onclick=end;
  $('sound').onclick=$('quiet').onchange=toggleSound;
  $('reduced').onchange=()=>{reduce=$('reduced').checked;write('reduce',reduce);showPreferences();updateCity();};
  $('help').onclick=()=>modal('rules','How to play');
  $('options').onclick=()=>modal('prefs','Game settings');
  $('quit').onclick=()=>{
    $('exitInfo').textContent=ranked?'Resume from Daily challenge before midnight Pacific. Your saved answers and team choice stay in place.':'Ending this run clears your progress.';
    $('leave').textContent=ranked?'Pause':'End run';
    modal('exit',ranked?'Pause challenge?':'End practice?');
  };
  $('close').onclick=$('save').onclick=$('stay').onclick=$('gotIt').onclick=()=>$('modal').close();
  $('modal').onclose=()=>{tour(null);};
  document.addEventListener('visibilitychange',tick);
  window.addEventListener('pageshow',tick);
  document.addEventListener('keydown',e=>{
    if(e.repeat&&(e.key==='Enter'||e.key===' ')){e.preventDefault();return;}
    if(e.key==='Escape'&&currentScreen==='game'&&!$('modal').open){e.preventDefault();$('quit').click();}
  });
  showPreferences();
  if(state)state=MaxiGame.step(pack,state,{type:'tick',index:state.index},Date.now());
  render();
  if(!state&&['#daily','#scores','#teams'].includes(location.hash)){
    const hash=location.hash;
    history.replaceState(null,'',location.pathname);
    lobby(hash==='#daily'?'daily':'scores',hash==='#teams'?'teams':'players');
  }
})();
