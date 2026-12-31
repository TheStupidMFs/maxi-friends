// One permanent upgrade per correct answer during a practice run. Scores still
// reward rarity. The tour has no game state and cannot grant an upgrade.
const Room = (() => {
  const names = ['Starter room','Velvet sofa','Marble & silk','Home cinema','Private arcade','Skyline suite','Crystal lights','MAXI penthouse'];
  const describe = [
    'A packing crate, a tiny TV and big plans.',
    'Trade the packing crate for a red velvet sofa.',
    'A silk rug and polished marble replace the old floor.',
    'Swap the old TV for a widescreen and stereo speakers.',
    'Bring home a custom neon arcade cabinet.',
    'Open up the back wall for a panoramic city view.',
    'Hang twin crystal chandeliers and golden curtains.',
    'Take the golden throne. The penthouse is yours.'
  ];
  const centers = [[0,0],[117,86],[223,132],[282,63],[55,69],[220,39],[267,25],[178,33]];
  const hero = new Image();
  hero.src='/rooftop/fooly.png';
  const W=352,H=156;
  const ink='#130f2c',shade='#24163a', plum='#492752', gold='#ffb433',sun='#ffec7d',ice='#9bffec',white='#fff9dc',berry='#e83260';
  function count(state) { return state ? state.history.filter(item=>item.reason==='hit').length : 0; }
  function mount(canvas) {
    const ctx=canvas.getContext('2d'),scale=3;
    canvas.width=W*scale;canvas.height=H*scale;
    ctx.scale(scale,scale);
    let level=0,t=0,flare=0,still=false,loop=null,shown=false;
    const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
    function band(y,h,...colors){
      const g=ctx.createLinearGradient(0,y,0,y+h);colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));box(0,y,W,h,g);
    }
    function line(x,y,u,v,c,w=1) {
      const n=Math.max(1,Math.abs(x-u),Math.abs(y-v));
      for(let i=0;i<=n;i++)box(x+(u-x)*i/n,y+(v-y)*i/n,w,w,c);
    }
    function oval(x,y,rx,ry,c){
      for(let j=-ry;j<=ry;j++){const a=Math.round(rx*Math.sqrt(1-j*j/ry/ry)); box(x-a,y+j,a*2+1,1,c);}
    }
    function panel(x,y,w,h,r,c) {
      box(x+r,y,w-r*2,h,c);box(x,y+r,w,h-2*r,c);
      if(r>2){box(x+1,y+r-2,w-2,h-2*r+4,c);box(x+r-2,y+1,w-2*r+4,h-2,c);}
    }
    function glow(x,y,r,color){
      let g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color+'90');g.addColorStop(.5,color+'32');g.addColorStop(1,color+'00');
      box(x-r,y-r,r*2,r*2,g);
    }
    function star(x,y,r,c=white){
      box(x-r,y,r*2+1,1,c);box(x,y-r,1,r*2+1,c);if(r>=3)box(x-1,y-1,3,3,c);
    }
    function skyline(){
      band(0,116,'#1c135a','#5632a3','#db558c','#ffae65','#fa8e5c');
      for(let j=0;j<57;j++){
        const x=(j*103+13)%W,y=j*j%42+6;
        if((j+t)%34<3)star(x,y,2);else box(x,y,1,1,'#e8c2ff');
      }
      glow(219,48,47,'#ff9153');oval(219,48,19,19,sun);
      for(let j=0;j<4;j++)box(198,49+j*5,42,j<2?1:2,'#fb8887');
      for(let i=0;i<13;i++){
        let u=(i*179+(t>>1))%410-46,v=17+(i*41)%43;
        box(u,v,27,1,'#ffbdc48c');box(u+12,v-1,23,1,'#ffc2c17a');
      }
      for(let j=0;j<2;j++){
        for(let i=0;i<28;i++){
          let x=i*14-4,y=46+((i+2)*(i+13)*13)%30+j*21, c=j?shade:'#583677';
          box(x,y,13,112-y,c);box(x+2,y-4,8,6,c);
          if(i%3===0)box(x+4,y-13,1,11,c);
          for(let u=0;u<3;u++)for(let v=0;v<11;v++){
            if((u*5+i+v*3)%8<5)box(x+2+u*4,y+2+v*4,2,2,[gold,'#ed83dd',ice,'#9484ee'][(i+v)%4]);
          }
        }
      }
      for(let x of [5,77,114,240,276,344]){
        box(x,0,5,112,ink);box(x,0,1,112,'#bc8acf');
      }
      for(let y of [10,86])box(0,y,W,4,ink);
      for(let x of [5,98,241,293])for(let n of [0,6])line(x+n,63,x+26+n,15,'#f9eff920',n?2:4);
      box(0,106,W,7,ink);box(0,106,W,1,'#ffa5b7');
    }
    function walls(){
      if(level>=5)skyline();
      else {
        band(0,116,'#584574','#96759a','#ce94a5','#846286');
        for(let i=0;i<352;i+=16){box(i,0,1,110,'#43285819');box(i+1,0,1,110,'#f0abaf19');}
        box(0,0,W,5,'#432653');box(0,5,W,2,'#f9b994');
        box(0,105,W,7,plum);box(0,106,W,2,'#e3a68e');
        // Small window with a patched blind.
        box(122,14,108,61,'#5e4264');box(126,16,100,54,shade);
        ctx.save();ctx.beginPath();ctx.rect(130,19,92,47);ctx.clip();
        ctx.translate(33,12);ctx.scale(.75,.55);skyline();ctx.restore();
        box(175,18,4,47,shade);box(121,67,110,5,ink);box(122,66,108,2,'#fbbe96');
        for(let i=0;i<3;i++){box(124,15+i*4,103,4,shade);box(125,15+i*4,101,2,'#cca4aa');}
        box(228,16,1,27,ink);box(227,43,3,4,plum);
        // Old plaster and brickwork.
        for(let [x,y] of [[0,75],[319,15],[88,42]]){
          for(let [a,b] of [[0,0],[9,0],[5,4],[14,4],[10,8]]){
            box(x+a,y+b,8,3,'#805474');box(x+a,y+b,8,1,'#c8898b');
          }
        }
        for(let [x,y] of [[105,5],[252,15],[26,47],[325,65]]){
          line(x,y,x+4,y+7,plum);line(x+4,y+7,x,y+11,plum);line(x,y+11,x+2,y+18,plum);
        }
        // A taped pixel print on the wall.
        if(level<4){
          box(33,22,38,37,plum);box(32,20,37,37,'#ffd7ac');box(35,23,31,31,'#493578');
          for(let i=0;i<3;i++) for(let j=0;j<5;j++)box(40+(i===1?j:4-j),29+7*i+j,17,1,[ice,'#83acff','#ef71cb'][i]);
          box(29,19,9,4,'#eed397');box(63,19,9,4,'#eed397');box(30,54,7,4,'#efd09d');
        }
      }
    }
    function floor(){
      if(level<2){
        band(112,44,'#6d425b','#915768','#b37577');
        for(let j=0;j<5;j++){
          box(0,112+j*10,W,1,plum);
          for(let k=0;k<7;k++){
            let x=k*60-(j%2)*32;box(x,112+j*10,1,10,'#583052');box(x+2,114+j*10,54,1,'#e49e8559');
            box(x+11+j,119+j*10,19,1,'#6c374e80');
          }
        }
      } else {
        band(112,44,'#272448','#624570','#343056');
        for(let y of [113,120,131,146])box(0,y,W,1,'#af8faa');
        for(let i=-6;i<=6;i++)line(176+i*31,112,176+i*58,156,'#b48ca3');
        for(let j=0;j<11;j++)box(16+j*31,113,4,41,'#e6c4e521');
        // Perspective silk carpet with stepped, woven edging.
        for(let i=0;i<38;i++){
          const r=88+i;
          box(176-r,115+i,2*r,1,[0,1,35,36].includes(i)?gold:i<5||i>32?'#f65e9b':i<8||i>29?'#492059':'#82387e');
          for(let d of [-1,1]){
            for(let a of [0,2,8,10])box(176+d*(r-a),115+i,2,1,a<5?gold:'#fdaa8c');
            if(i%3===0)box(176+d*(r+2),115+i,4,1,sun);
          }
        }
        for(let j=0;j<23;j++)star(67+j*10,149,2,sun);
        for(let d of [-1,1])for(let j=0;j<3;j++)star(176+d*(70+11*j),134,4,'#ff9587');
        oval(176,135,67,8,'#572556');
      }
    }
    function crate(x,y,w,h){
      box(x,y,w,h,ink);box(x+2,y+2,w-4,h-4,'#a65540');
      for(let j=0;j<w-4;j+=10)box(x+j+2,y+2,1,h-4,'#6c3946');
      for(let j of [2,h-7]){box(x+1,y+j,w-2,5,'#de9152');box(x+1,y+j,w-2,1,'#ffc075');}
      for(let j of [2,w-7])box(x+j,y+2,5,h-4,'#c47645');
      line(x+6,y+5,x+w-10,y+h-8,'#e79856',4);
      for(let j of [4,w-5])for(let k of [4,h-5])box(x+j,y+k,2,2,plum);
    }
    function seat(){
      oval(176,125,level?73:48,7,'#231431c0');
      if(level===0){crate(139,91,74,34);return;}
      const royal=level===7;
      const edge=royal?gold:'#641a40', top=royal?white:'#ff6f65',base=royal?'#e99b36':'#b3214c',dark=royal?'#a95b23':'#77143e';
      for(let x of [111,232])box(x,115,9,12,ink);
      if(royal){
        for(let side of [-1,1]){
          const x=176+54*side;
          box(x-5,47,11,61,ink);box(x-3,40,7,65,gold);
          oval(x,42,7,7,ink);oval(x,42,5,5,gold);star(x-1,40,3,white);
          for(let i=0;i<4;i++)line(x,48+i*4,176+side*22,73+i*3,[sun,gold,'#bb672c',gold][i],6);
        }
      }
      panel(107,65,138,50,8,ink);panel(110,68,132,43,7,edge);
      for(let x of [112,155,198]){
        panel(x,69,42,33,5,base);panel(x+1,69,40,28,4,royal?'#d18832':'#de3156');
        box(x+3,70,36,2,top);
        for(let i=0;i<3;i++)for(let k=0;k<2;k++) {
          const a=x+7+13*i,b=79+k*11;
          line(a-3,b-3,a+3,b+3,dark);line(a-3,b+3,a+3,b-3,dark);box(a,b,2,2,top);
        }
      }
      panel(102,99,148,24,5,ink);panel(105,101,142,18,4,dark);
      for(let x of [111,178]){panel(x,98,64,13,4,base);box(x+2,99,60,3,top);}
      for(let x of [118,210]){
        panel(x,81,23,20,4,ink);panel(x+2,82,19,17,3,royal?'#9d32a1':'#fa9352');
        star(x+11,90,5,royal?white:sun);
      }
      for(let x of [99,230]){
        panel(x,88,23,33,6,ink);panel(x+3,91,17,26,4,base);panel(x+3,91,17,12,4,top);panel(x+5,95,13,9,3,base);
        if(royal)star(x+11,103,5,white);
      }
      if(royal)for(let x=110;x<246;x+=5)box(x,116,2,2,sun);
    }
    function leftSide(){
      if(level<4){
        crate(34,99,45,26);crate(15,82,32,38);
        // Houseplant and a dented takeaway cup.
        box(55,86,17,14,ink);box(57,88,13,11,'#eb7961');box(54,84,19,5,'#813844');
        box(55,85,17,2,'#ffb070');box(62,71,2,14,'#23465a');
        for(let [x,y] of [[54,74],[66,71],[59,65]]){
          panel(x-3,y-3,11,7,3,'#19505a');box(x-2,y-3,8,2,'#78d68b');
        }
        box(22,71,9,12,berry);box(21,70,11,3,white);box(24,75,5,3,white);
        return;
      }
      // Neon coin-op with a playable-looking animated marquee.
      glow(55,69,66,'#fa30d8');
      oval(52,127,39,4,ink);panel(23,22,61,105,4,ink);panel(25,24,57,99,3,'#662c9d');
      box(27,27,3,94,'#ee5dff');box(76,27,4,94,'#29f0ef');
      panel(20,20,66,23,4,ink);panel(23,23,60,17,3,'#f956c9');box(25,25,56,12,'#4c147f');
      for(let x of [30,75])star(x,30,t%8<4?2:4,sun);
      // Three pixel space invaders on the marquee.
      for(let x of [37,49,61]){
        box(x+2,27,5,8,ice);box(x,29,9,4,ice);box(x,34,2,2,ice);box(x+7,34,2,2,ice);
        box(x+2,30,1,2,ink);box(x+6,30,1,2,ink);
      }
      panel(29,42,48,38,4,ink);panel(32,45,42,31,3,'#1a155a');
      const shift=(t>>1)%18;
      for(let i=0;i<14;i++)box(35+i*17%38,46+(i*13+shift)%25,1,1,white);
      for(let x of [39,51,63]){box(x,50,6,5,berry);box(x+2,49,2,7,gold);}
      let a=39+Math.abs(23-t%46);
      box(a,65,4,8,ice);box(a-2,68,8,4,white);box(a+1,61-(t%8),1,3,sun);
      panel(18,79,69,15,3,ink);box(20,81,65,6,'#ac54da');box(21,87,63,3,'#5239af');
      box(34,74,2,10,ink);oval(35,73,4,4,'#fd3263');box(33,71,2,2,white);
      for(let i=0;i<3;i++)oval(56+i*8,83,3,2,[gold,ice,berry][i]);
      box(35,97,36,23,shade);box(46,100,15,15,ink);box(49,103,4,8,gold);box(55,103,3,8,'#db5577');
    }
    function rightSide(){
      if(level<3){
        crate(273,102,51,23);
        line(298,78,282,56,ink,2);line(298,78,315,50,ink,2);
        panel(273,74,50,30,4,ink);panel(275,76,46,24,2,'#625178');
        panel(278,78,33,21,3,ink);panel(280,80,29,17,3,'#ad8b98');
        for(let i=0;i<36;i++)box(282+(i*11+t)%24,81+i*7%15,3,1,i%2?'#e0c5bd':'#635973');
        for(let y of [83,91])oval(316,y,3,3,shade);
        box(315,96,2,2,berry);return;
      }
      glow(295,70,61,'#378eff');
      panel(250,44,95,55,3,ink);box(253,47,89,48,'#7148ba');
      const g=ctx.createLinearGradient(0,47,0,95);
      g.addColorStop(0,'#160e4c');g.addColorStop(.5,'#a92da2');g.addColorStop(1,'#ff745b');box(254,48,87,45,g);
      oval(296,71,13,13,'#ffda55');
      for(let i=0;i<4;i++)box(281,71+3*i,29,1,'#e5528c');
      for(let j=0;j<2;j++)for(let i=0;i<87;i++){
        let h=Math.floor(7+j*5+Math.sin((i+j*6)*.15)*3+Math.sin(i*.22)*3);
        box(254+i,94-h,1,h,j?ink:'#53346f');
      }
      for(let i=0;i<12;i++) {
        let h=2+Math.abs(Math.round(Math.sin((t+i*3)*.4)*6));
        box(267+i*5,92-h,3,h,i%2?ice:'#ca8dfc');
      }
      box(296,96,4,1,ice);box(290,99,16,4,ink);
      box(262,102,70,20,ink);box(264,104,66,2,gold);box(265,107,64,11,plum);
      for(let i=0;i<15;i++)box(271+i*4,108,1,9,shade);
      for(let x of [251,321]){
        panel(x,88,20,39,3,ink);box(x+2,91,16,33,'#332849');
        for(let [y,r] of [[98,5],[114,8]]){
          oval(x+10,y,r,r,ink);oval(x+10,y,r-2,r-2,t%9<5?ice:'#6676fa');oval(x+10,y,r-3,r-3,ink);
          box(x+9,y-1,3,3,'#957ce4');
        }
      }
    }
    function chandelier(x) {
      glow(x,23,40,'#ffae34');
      box(x-1,0,3,26,gold);box(x,4,1,26,white);
      for(let i=-2;i<=2;i++){
        const dx=x+i*9,dy=17+(2-Math.abs(i))*3;
        line(dx,dy+2,x,29,'#ab5c22',3);line(dx,dy+1,x,28,sun,2);
        box(dx-2,dy-3,5,6,gold);box(dx-3,dy+2,7,2,sun);
        glow(dx,dy-5,10,'#fff578');oval(dx,dy-4,2,4,white);
        box(dx,dy+4,1,8,sun);oval(dx,dy+12,1,3,ice);
      }
      star(x,38,4,t%10<5?white:sun);
    }
    function luxury(){
      if(level<6)return;
      for(let dir of [-1,1]){
        for(let i=0;i<26;i++){
          const w=6+(26-i)**2*.1;
          box(dir<0?0:W-w,i,w,1,i>22?gold:i%7<3?'#a61b61':'#750b54');
        }
        let x=dir<0?0:W-8;
        box(x,0,8,112,'#99255c');box(x+4,0,2,112,gold);
      }
      box(0,0,W,3,gold);box(0,3,W,1,white);
      chandelier(94);chandelier(261);
    }
    function character(){
      oval(176,137,31,3,'#210e347d');
      const bounce=flare>0&&!still?Math.round(4*Math.sin(flare/18*Math.PI)):0;
      const y=22-bounce;
      if(hero.complete && hero.naturalWidth) ctx.drawImage(hero,131,y,90,117);
      if(level===7){
        let a=y+1;
        glow(175,a,20,'#ffc509');
        for(let d of [-1,1]){
          line(176+d*15,a-4,176+d*13,a+9,ink,3);
          line(176+d*14,a,176+d*11,a+7,gold,5);
        }
        box(163,a+3,27,8,ink);box(164,a+2,25,7,gold);
        for(let i=0;i<3;i++){
          let v=165+i*11;
          for(let k=0;k<7;k++)box(v-k,a-4+k,k*2+2,1,sun);
          oval(v,a-5,2,2,gold);box(v,a+4,3,3,[ice,berry,ice][i]);
        }
        box(164,a+8,26,1,sun);
        for(let x of [86,94,253,268,276]){
          const h=4+x%8;
          for(let i=0;i<h;i++){oval(x,132-i*2,6,2,'#b35916');oval(x,131-i*2,6,1,gold);}
          oval(x,132-h*2,6,2,sun);star(x,129-h*2,2);
        }
      }
    }
    function draw(){
      walls();floor();leftSide();rightSide();luxury();seat();character();
      if(level>0){
        const [x,y]=centers[level];
        const age=18-flare;
        if(flare>0){
          for(let i=0;i<24;i++){
            const a=2*Math.PI*i/24,d=10+age*(i%2?2:3);
            star(x+Math.cos(a)*d,y+Math.sin(a)*d+age*.37,1+flare%4,[white,sun,ice][i%3]);
          }
          flare--;
        }
        for(let i=0;i<3;i++){
          const p=(t+i*9)%28;
          if(p<9)star(x-17+i*16,y-8+(i%2)*12,Math.max(1,4-Math.abs(4-p)),sun);
        }
      }
    }
    function sync(){
      clearInterval(loop);
      if(!shown||document.hidden)return;
      draw();
      if(!still)loop=setInterval(()=>{t++;draw();},100);
    }
    hero.addEventListener('load',sync);document.addEventListener('visibilitychange',sync);
    return (stage,reduced=false,celebrate=false)=>{
      shown=stage!==null;
      if(shown){
        level=stage;still=reduced;flare=celebrate&&!still?18:0;
        canvas.setAttribute('aria-label','Fooly’s place, '+level+' of 7 upgrades. '+names[level]+'. '+describe[level]);
      }
      sync();
    };
  }
  return {names,describe,count,mount};
})();
