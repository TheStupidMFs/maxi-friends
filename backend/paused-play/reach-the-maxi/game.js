import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const API = 'https://maxi-friends-beta.foolyonsol.workers.dev';
const SESSION = 'maxi.employee.session.v1';
const screens = [...document.querySelectorAll('.screen')];
const show = id => screens.forEach(screen => screen.classList.toggle('active', screen.id === id));
const state = { character: { name: 'Guest Climber', image: '/assets/maxi-mart-social-icon.png', mint: 'guest' }, running: false, lives: 3, peak: 0 };
let scene, camera, renderer, player, platforms = [], keys = {}, velocity = new THREE.Vector3(), grounded = false, last = 0, finishY = 62, eventTimer = 0, orbit = 0.65, pointerDown = false, lastPointerX = 0;

document.querySelector('#choose-button').onclick = () => { show('chooser'); loadNfts(); };
document.querySelector('#guest-button').onclick = () => startGame(state.character);
document.querySelectorAll('[data-back]').forEach(button => button.onclick = () => show('menu'));
document.querySelector('#retry').onclick = () => startGame(state.character);
document.querySelector('#exit-game').onclick = endToMenu;

async function loadNfts() {
  const status = document.querySelector('#nft-status');
  const grid = document.querySelector('#nft-grid');
  const token = localStorage.getItem(SESSION);
  grid.innerHTML = '';
  if (!token) {
    status.innerHTML = 'Sign into Maxi Friends with your wallet to load every Stupid MF you own. <a href="/">Sign in on the Floor →</a>';
    addCard(grid, state.character, true);
    return;
  }
  try {
    const response = await fetch(`${API}/identity/nfts`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.error || 'Your characters could not be loaded.');
    const nfts = Array.isArray(data.nfts) ? data.nfts : [];
    status.textContent = nfts.length ? `${nfts.length} playable Stupid MF${nfts.length === 1 ? '' : 's'} found in this wallet.` : 'No Stupid MFs were found in this wallet. You can still enter as a guest.';
    nfts.forEach(nft => addCard(grid, nft));
    addCard(grid, state.character, true);
  } catch (error) {
    status.textContent = error.message;
    addCard(grid, state.character, true);
  }
}

function addCard(grid, character, guest = false) {
  const button = document.createElement('button');
  button.className = 'nft-card';
  button.innerHTML = `<img src="${escapeHtml(character.image || state.character.image)}" alt=""><span>${escapeHtml(character.name || 'Stupid MF')}<small>${guest ? 'GUEST CLIMBER' : 'OFFICIAL STUPID MF'}</small></span>`;
  button.onclick = () => startGame({ name: character.name || 'Stupid MF', image: character.image || state.character.image, mint: character.mint || 'guest' });
  grid.append(button);
}

function escapeHtml(value) { return String(value || '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]); }

function startGame(character) {
  state.character = character; state.running = true; state.lives = 3; state.peak = 0;
  show('play-screen');
  document.querySelector('#lives').textContent = '◆ ◆ ◆';
  document.querySelector('#height-fill').style.width = '0%';
  document.querySelector('#height-value').textContent = '0%';
  try { initWorld(); }
  catch (error) {
    console.error(error);
    document.querySelector('#event-copy').textContent = '3D UNAVAILABLE — ENABLE HARDWARE ACCELERATION';
  }
}

function initWorld() {
  const canvas = document.querySelector('#game-canvas');
  renderer?.dispose();
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x06102a);
  scene.fog = new THREE.FogExp2(0x06102a, 0.011);
  camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 300);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true;
  scene.add(new THREE.HemisphereLight(0x88aaff, 0x071028, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(18, 35, 12); sun.castShadow = true; scene.add(sun);
  const grid = new THREE.GridHelper(180, 45, 0x154eff, 0x0d245e); grid.position.y = -1; scene.add(grid);
  createSky(); createCourse(); createPlayer(); resetPlayer();
  eventTimer = 7; last = performance.now(); requestAnimationFrame(loop);
}

function createSky() {
  const stars = new THREE.BufferGeometry(); const positions = [];
  for (let i=0;i<900;i++) positions.push((Math.random()-.5)*180, Math.random()*120, (Math.random()-.5)*180);
  stars.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  scene.add(new THREE.Points(stars,new THREE.PointsMaterial({color:0x6f8fff,size:.18})));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(5,32,32),new THREE.MeshStandardMaterial({color:0xffd400,emissive:0x886600,emissiveIntensity:1})); moon.position.set(10,82,-12); scene.add(moon);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7, .16, 8, 64),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55})); ring.position.copy(moon.position); ring.rotation.x=1.2; scene.add(ring);
}

function createCourse() {
  platforms = [];
  const base = candle(0,0,0,10,1,10,0x1026b8,false); platforms.push(base);
  let x=0,z=0;
  for(let i=1;i<=34;i++){
    const angle=i*.79; const radius=4.5+Math.sin(i*.55)*3.2;
    x=Math.cos(angle)*radius; z=Math.sin(angle)*radius;
    const red=i%7===0 || i%11===0; const width=3.3+(i%3)*.55; const depth=3.2+((i+1)%3)*.45;
    const p=candle(x,i*1.72,z,width+.35,.65,depth+.35,red?0xef2b2d:0x16d984,red); p.userData.level=i; platforms.push(p);
  }
  const summit=candle(0,finishY,-1,12,1.2,12,0xffd400,false); summit.userData.finish=true; platforms.push(summit);
}

function candle(x,y,z,w,h,d,color,fragile){
  const group=new THREE.Group(); group.position.set(x,y,z);
  const body=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.42,metalness:.12,emissive:color,emissiveIntensity:.12})); body.castShadow=true; body.receiveShadow=true; group.add(body);
  const wick=new THREE.Mesh(new THREE.BoxGeometry(.13,h+2.1,.13),new THREE.MeshBasicMaterial({color})); group.add(wick);
  group.userData={w,h,d,fragile,falling:false,landedAt:0,baseY:y}; scene.add(group); return group;
}

function createPlayer(){
  player=new THREE.Group();
  const bodyMaterial=new THREE.MeshStandardMaterial({color:0x154eff,roughness:.5});
  const torso=new THREE.Mesh(new THREE.BoxGeometry(.82,.9,.64),bodyMaterial); torso.castShadow=true; torso.position.y=.83; player.add(torso);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.47,18,14),bodyMaterial); head.castShadow=true; head.position.y=1.48; player.add(head);
  const texture=new THREE.TextureLoader().load(state.character.image, t=>{t.colorSpace=THREE.SRGBColorSpace});
  const face=new THREE.Mesh(new THREE.PlaneGeometry(.88,.88),new THREE.MeshBasicMaterial({map:texture,transparent:true})); face.position.set(0,1.52,.43); player.add(face);
  const glow=new THREE.PointLight(0x154eff,2,5); glow.position.y=1; player.add(glow); scene.add(player);
}

function resetPlayer(){ player.position.set(0,1,0); velocity.set(0,0,0); grounded=false; }

function loop(now){
  if(!state.running)return;
  const dt=Math.min((now-last)/1000,.033); last=now;
  update(dt); renderer.render(scene,camera); requestAnimationFrame(loop);
}

function update(dt){
  const input=new THREE.Vector3((keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),0,(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0));
  if(input.lengthSq()) input.normalize();
  const forward=new THREE.Vector3(Math.sin(orbit),0,Math.cos(orbit)); const right=new THREE.Vector3(forward.z,0,-forward.x);
  const move=right.multiplyScalar(input.x).add(forward.multiplyScalar(input.z));
  velocity.x=THREE.MathUtils.damp(velocity.x,move.x*7,grounded?15:4,dt); velocity.z=THREE.MathUtils.damp(velocity.z,move.z*7,grounded?15:4,dt);
  velocity.y-=19*dt; const previousY=player.position.y; player.position.addScaledVector(velocity,dt); grounded=false;
  for(const p of platforms){
    if(p.userData.falling){p.position.y-=10*dt;continue;}
    const top=p.position.y+p.userData.h/2; const within=Math.abs(player.position.x-p.position.x)<p.userData.w/2+.25&&Math.abs(player.position.z-p.position.z)<p.userData.d/2+.25;
    if(within&&velocity.y<=0&&previousY>=top-.12&&player.position.y<=top+.28){player.position.y=top+.06;velocity.y=0;grounded=true;if(p.userData.finish)return win();if(p.userData.fragile&&!p.userData.landedAt)p.userData.landedAt=performance.now();}
    if(p.userData.fragile&&p.userData.landedAt&&performance.now()-p.userData.landedAt>1150){p.userData.falling=true;toast('RUG PULL!');}
  }
  if((keys.Space||keys.KeyE)&&grounded){velocity.y=9.8;grounded=false;keys.Space=false;keys.KeyE=false;}
  if(player.position.y<-10) loseLife();
  state.peak=Math.max(state.peak,Math.max(0,player.position.y)); const percent=Math.min(100,Math.round(state.peak/finishY*100)); document.querySelector('#height-value').textContent=`${percent}%`;document.querySelector('#height-fill').style.width=`${percent}%`;
  eventTimer-=dt;if(eventTimer<=0){marketEvent();eventTimer=9+Math.random()*7;}
  const target=new THREE.Vector3(player.position.x+Math.sin(orbit)*11,player.position.y+7,player.position.z+Math.cos(orbit)*11);camera.position.lerp(target,1-Math.pow(.001,dt));camera.lookAt(player.position.x,player.position.y+1.2,player.position.z);
}

function marketEvent(){
  const events=[['WHALE BUY','A whale launched the chart.',1.4],['MARKET DUMP','Hold the line.',-.65],['DIAMOND HANDS','Grip restored.',.45]]; const e=events[Math.floor(Math.random()*events.length)];
  document.querySelector('#event-copy').textContent=e[0]; velocity.y+=e[2]; toast(e[0]); setTimeout(()=>document.querySelector('#event-copy').textContent='MARKET OPEN',2600);
}

function loseLife(){
  state.lives--;document.querySelector('#lives').textContent=Array(Math.max(0,state.lives)).fill('◆').join(' ');toast(state.lives?'BACK TO THE CHART':'LIQUIDATED');
  if(state.lives<=0)return finish(false);resetPlayer();
}
function win(){finish(true)}
function finish(won){state.running=false;show('results');document.querySelector('#result-title').textContent=won?'YOU REACHED THE MAXI.':'YOU GOT RUGGED.';document.querySelector('#result-avatar').src=state.character.image;document.querySelector('#result-name').textContent=state.character.name;document.querySelector('#result-stat').textContent=`Peak reached: ${Math.min(100,Math.round(state.peak/finishY*100))}%`;}
function endToMenu(){state.running=false;show('menu')}
function toast(copy){const el=document.querySelector('#toast');el.textContent=copy;el.classList.add('show');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('show'),1600)}

addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()}); addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('pointerdown',e=>{if(e.target.id==='game-canvas'){pointerDown=true;lastPointerX=e.clientX}});addEventListener('pointermove',e=>{if(pointerDown){orbit-=(e.clientX-lastPointerX)*.006;lastPointerX=e.clientX}});addEventListener('pointerup',()=>pointerDown=false);
addEventListener('resize',()=>{if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});

document.querySelectorAll('[data-game-key]').forEach(button => {
  const code = button.dataset.gameKey;
  const hold = event => {
    event.preventDefault();
    keys[code] = true;
    button.classList.add('is-held');
    button.setPointerCapture?.(event.pointerId);
  };
  const release = event => {
    event.preventDefault();
    keys[code] = false;
    button.classList.remove('is-held');
  };
  button.addEventListener('pointerdown', hold);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', event => event.preventDefault());
});
