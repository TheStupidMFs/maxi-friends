// All artwork uses integer coordinates. Render the city once, then composite its
// small animated details at 12 fps. No textures, web requests or game libraries.
const Skyline = (() => {
  const navy = '#100f31', ink = '#0d0b27', indigo = '#231b50', lit = '#ffda74';
  const white = '#fff8db', peach = '#ff925d', pink = '#ff5584', cyan = '#57eee8';
  let ctx, W, H, horizon, middle, step, seed;
  const random = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296;
  const int = max => Math.floor(random()*max);
  const rect = (x,y,w,h,c) => {
    ctx.fillStyle=c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  function line(x,y,u,v,color,n=1) {
    const d=Math.max(1,Math.abs(x-u),Math.abs(y-v));
    for(let i=0;i<=d;i++) rect(x+i*(u-x)/d,y+i*(v-y)/d,n,n,color);
  }
  function disc(x,y,r,c) {
    for(let i=-r; i<=r; ++i) {
      const a=Math.round(Math.sqrt(r*r-i*i));
      rect(x-a,y+i,a*2+1,1,c);
    }
  }
  function gradient(y,h,stops) {
    const g=ctx.createLinearGradient(0,y,0,y+h);
    stops.forEach(([j,c]) => g.addColorStop(j,c));
    rect(0,y,W,h,g);
  }
  function sprite(x,y,data,palette,k=1) {
    data.forEach((row,i)=>[...row].forEach((p,j)=> {
      if(palette[p]) rect(x+j*k,y+i*k,k,k,palette[p]);
    }));
  }
  function spark(x,y,c,r=2) {
    rect(x-r,y,2*r+1,1,c);rect(x,y-r,1,r*2+1,c);
    if (r>=3) rect(x-1,y-1,3,3,c);
  }
  // Bespoke block lettering with a deep extrusion and bright beveled edges.
  const glyphs = {
    M:['110000011','111000111','111101111','111111111','111111111','111010111','111000111','111000111','111000111','111000111'],
    A:['00111100','01111110','11100111','11100111','11100111','11111111','11111111','11100111','11100111','11100111'],
    X:['11100111','11100111','11100111','01111110','00111100','00111100','01111110','11100111','11100111','11100111'],
    I:['11111','11111','01110','01110','01110','01110','01110','01110','11111','11111'],
    L:['1110000','1110000','1110000','1110000','1110000','1110000','1110000','1110000','1111111','1111111'],
    S:['01111110','11111111','11100111','11100000','11111110','01111111','00000111','11100111','11111111','01111110'],
    T:['1111111','1111111','0011100','0011100','0011100','0011100','0011100','0011100','0011100','0011100']
  };
  function title(canvas) {
    let x=5, blocks=[];
    for (let l of 'MAXIMALIST') {
      glyphs[l].forEach((r,y)=>[...r].forEach((n,j)=>{
        if(n==='1') blocks.push([x+j*4,y*4+5,y]);
      }));
      x+=(glyphs[l][0].length+1)*4;
    }
    canvas.width=x+1; canvas.height=60;ctx=canvas.getContext('2d');
    for(const [dy,pad,col] of [[8,5,ink],[0,5,ink],[8,2,'#633284'],[5,2,'#cd3e66'],[2,2,ink],[0,2,ink]]) {
      for (const [u,v] of blocks) rect(u-pad,v+dy-pad,4+pad*2,4+pad*2,col);
    }
    let colors=['#fffdf4','#fffdf4','#fff8e0','#fff8d9','#fff3bb','#ffdf5a','#ffd334','#ffc328','#ffb328','#ff9b22'];
    const filled = new Set(blocks.map(([u,v])=>u*100+v));
    for (let [u,v,row] of blocks) {
      rect(u,v,4,4,colors[row]);
      if(!filled.has(u*100+v+4))rect(u,v+3,4,1,'#ef582b');
      if(!filled.has((u-4)*100+v))rect(u,v,1,4,'#ffffd9');
    }
  }
  function cloud(x,y,n,c,edge) {
    let length=0;
    for(let i=0;i<n;i++){
      let l=4+int(11),h=2+int(4)+Math.min(i,n-i)*2;
      rect(x+length,y-h,l,h,c);rect(x+length-3,y-h+2,l+6,h-2,c);
      length+=l;
    }
    rect(x-9,y-1,length+17,2,c);rect(x-5,y+1,length+2,1,edge);
    rect(x+length-8,y+4,19,1,edge);rect(x-17,y+1,8,1,c);
  }
  function windows(x,y,w,h,front,shine,layer){
    const pitch=layer===0 ? 3 : 5;
    for(let u=x+2;u<x+w-2;u+=pitch)for(let v=y+2;v<y+h-2;v+=pitch){
      const on=random()<shine, color=front[int(front.length)];
      const c=on ? (step===5 ? (u%3 ? '#ffcf38' : '#fff397') : color) : layer===0?'#764780': '#39306b';
      rect(u,v,pitch-2,pitch-2,c);
      if(layer && on) rect(u,v+2,3,1,step===5?'#ff9638':'#df6683');
    }
  }
  function palm(x,y,s,dir) {
    const px=(a,b,w,h,c)=>rect(x+dir*a*s,y+b*s,w*s,h*s,c);
    for(let j=0;j<75;j++){
      let a=Math.floor(j*j/520);
      px(a,j,j>41?5:3,1,ink);if(j%5===0)px(a,j,2,1,'#51305e');
    }
    for(let [dx,dy,b] of [[-8,-16,4],[12,-13,6],[23,-5,9],[26,8,10],[18,17,14],[-26,3,11],[-23,13,11],[-13,18,8],[4,14,5]]) {
      for(let j=0;j<22;j++){
        const t=j/22,xx=Math.floor(dx*t),yy=Math.floor(dy*t-4*b*t*(1-t)),a=Math.round(1+4*Math.sin(t*3.14));
        px(xx,yy,2,1,'#472252');px(xx,yy+1,2,a,ink);
        if(j%3===0 && j>3) px(xx,yy+3,1,a,ink);
      }
    }
  }
  function radio(x,y,h) {
    for(let k=0;k<h;k++){
      let a=Math.floor(k/6);
      rect(x-a,y+k,1,1,navy);rect(x+a,y+k,1,1,navy);
      if(k%5===0)rect(x-a,y+k,2*a+1,1,navy);
      if(k%10===0 && k+10<=h){
        line(x-a,y+k,x+a+1,y+k+9,navy);line(x+a,y+k,x-a-1,y+k+9,navy);
      }
    }
    rect(x,y-6,1,7,navy);rect(x-1,y-6,3,3,pink);
    for(let side of [-1,1])for(let r of [6,10]){
      for(let i=-r+2;i<=r-2;i++){
        let dx=Math.round(Math.sqrt(r*r-i*i));
        rect(x+side*dx-1,y-5+i,2,1,step>=4?lit:'#ffad87');
      }
    }
  }
  function sign(x,y) {
    rect(x-19,y-8,38,15,ink);rect(x-18,y-7,36,12,pink);rect(x-17,y-6,34,10,'#892346');
    // Five-by-five neon lettering.
    let i=0;
    for(let bits of [[14,17,17,17,14],[17,25,21,19,17],null,[14,17,31,17,17],[7,2,2,2,7],[30,17,30,18,17]]){
      if(bits) bits.forEach((row,v)=>{for(let j=0;j<5;j++)if(row>>j&1)rect(x-15+i+4-j,y-4+v,1,1,white);});
      i+=bits?6:2;
    }
    rect(x-14,y+6,2,7,ink);rect(x+12,y+6,2,7,ink);
  }
  function tower(x,base,w,h,kind,shine) {
    let y=base-h;
    rect(x,y,w,h,navy);rect(x+1,y+1,w-3,h-1,indigo);
    rect(x,y,w,2,'#bd5183');rect(x+1,y+2,w-3,1,ink);
    windows(x,y+4,w,h-2,[lit,'#ff9667','#6b9ddb',cyan,'#eb72ba'],shine,1);
    const side=x<middle?x:x+w-7;
    rect(side,y+1,7,h,navy);rect(side+1,y+2,2,h-4,'#3a2763');
    if(kind===1) {
      rect(x+4,y-5,w-9,5,navy);radio(x+Math.floor(w/2),y-34,30);

    }else if(kind===2){
      const a=Math.floor(x+w/2);
      for(let j=0;j<4;j++){
        let b=10-j*2;
        rect(a-b,y-j*6-7,2*b+1,7,navy);
        for(let u=a-b+2;u<a+b;u+=3)rect(u,y-j*6-6,1,5,step>=3?lit:'#ff82b4');
      }
      rect(a,y-38,1,16,navy);rect(a-1,y-39,3,2,pink);
    }else{
      rect(x+3,y-4,8,4,indigo);rect(x+5,y-8,1,8,navy);
      if(step>=3)rect(x+2,y-1,w-4,1,step===5?lit:cyan);
    }
  }
  function scene(canvas, count, maxTier, inGame) {
    ctx=canvas.getContext('2d'); seed=1971; step=maxTier;
    W=canvas.width; H=canvas.height; middle=Math.floor(W/2);
    const narrow=W<H, attract=!inGame;
    horizon=Math.floor(H*(attract ? .718 : (narrow ? .35 : .44)));
    const hill = horizon-6;
    const density=attract ? .46 : Math.min(.95,.10+count*.105+(step===5 ? .25 : 0));
    const gold=step===5, stars=[], lamps=[];
    gradient(0,horizon,[[0,'#171445'],[.24,'#382384'],[.5,'#7b3abc'],[.68,'#df528f'],[.82,gold?'#ffa045':'#ff806b'],[1,gold?'#ffef84':'#ffd578']]);
    for(let i=0;i<W*horizon/280;i++){
      const x=int(W),y=int(horizon*.72);
      if(y>horizon*.635 || (y<48 && (x>W*.54||x<W*.25)) || (attract && y>horizon*.38 && y<horizon*.585 && x>W*.32 && x<W*.68))continue;
      if(i%7===0)stars.push([x,y,2+int(2)]);
      else rect(x,y,1,1,[white,'#c18de7','#936bd7','#ffaf89'][int(4)]);
    }
    const r=Math.round(Math.min(horizon*.188,W*.155)),sy=hill-Math.floor(r*(inGame ? .92 : .67));
    const haze=ctx.createRadialGradient(middle,sy,0,middle,sy,r*2.4);
    haze.addColorStop(0,'#ffc16c');haze.addColorStop(1,'#ffad6700');
    rect(0,0,W,horizon,haze);
    for(let y=-r;y<=r;y++){
      const dx=Math.round(Math.sqrt(r*r-y*y)), f=(y+r)/r;
      if(f>.88 && (y+r)%Math.max(5,Math.round(r/7))<Math.floor(f*1.7)) continue;
      rect(middle-dx,y+sy,dx*2,1,f<.53?white:f<1?'#ffed87':f<1.5?'#ffcf56':'#ffac4b');
    }
    for(let d of [-1,1]){
      const far=d<0?0:W;
      cloud(far+(d<0?-12:-44),horizon*.52,7,'#8849ba','#c96dd9');
      cloud(far+(d<0?8:-74),horizon*.71,7,'#ed679f','#ffb59c');
      cloud(middle+d*W*.26-30,horizon*.81,6,'#ff9379','#ffd297');
      cloud(middle+d*r*1.5-18,horizon*.9,3,'#ffb280','#ffdf87');
    }
    for(let j=0;j<2;j++)for(let x=0;x<W;x++){
      let y=hill-(6+j*3)*Math.sin(x*.028+3*j)-Math.sin(x*.086)*2-7;
      rect(x,y,1,horizon-y+1,j?'#a25496':'#d56696');
    }
    for(let x=-4;x<W;) {
      let w=int(6)+4,h=int(13)+3+Math.abs(x-middle)*.05;
      rect(x,horizon-h,w,h,'#794284');
      if(int(3)===0)rect(x+2,horizon-h-4,1,5,'#794284');
      windows(x,horizon-h,w,h,[peach,lit],density,0);x+=w+int(3);
    }
    const high=Math.floor(Math.min(horizon*.32, .16*W));
    for(let d of [-1,1]){
      for(let u=0;u<W*.397;){
        const w=9+int(15),h=6+int(high*.44)+high*.5*(1-u/(W*.40));
        let x=d<0?u:W-u-w;
        rect(x,horizon-h,w,h,indigo);rect(x,horizon-h,w,1,'#e46897');
        if(int(2))rect(x+3,horizon-h-5,4,6,indigo);
        windows(x,horizon-h+1,w,h,[peach,'#af7cda','#ffb87b'],density,0);u+=w+int(5);
      }
      const tx=d<0?Math.round(.193*W):Math.round(.817*W),tw=Math.min(44,Math.floor(W*.168));
      tower(tx-tw/2,horizon,tw,high*.76,inGame&&horizon<95?0:d<0?1:2,density);
      tower(tx-tw/2+d*tw*.69,horizon,tw,high*.61,0,density);
      tower(tx-tw/2-d*tw*.83,horizon,tw*.8,high*.46,0,density);
      for(let x=3;x<W*.36;x+=9){
        let u=d<0?x:W-x;
        rect(u,horizon-5,1,6,ink);rect(u-1,horizon-6,3,1,step>=2?lit:'#ef87a0');
        if (step>=2) lamps.push([u,horizon-6,1]);
      }
    }
    if(high>26 && attract)sign(Math.round(.193*W),Math.round(horizon-high*.76+6));
    rect(0,horizon-2,W,3,navy);
    // Water and reflected sunset.
    gradient(horizon+1,H-horizon,[[0,'#884d9c'],[.18,'#493781'],[.55,'#211e52'],[1,ink]]);
    for(let i=0;i<W*.85;i++){
      const u=int(W),j=int(Math.round(H*.19));
      rect(u,horizon+1+j,2+int(9),1,['#ae5d9d','#8c54b2','#46347f','#2d255b'][int(4)]);
    }
    for(let j=0;j<H*.16;j++){
      const a=Math.max(1,Math.floor(r*(1-j/(H*.16))*.8));
      if(int(3))rect(middle-int(a)-3,horizon+2+j,int(a)+a,1,[peach,'#ffaf73','#fd6794'][int(3)]);
    }
    if(attract){
      const floor=Math.ceil(H*.889);
      for(let d of [-1,1]){
        let x=d===1?W:0;
        for(let i=0;i<3;i++){
          const w=W*.12,y=floor-((3-i)*H*.036);
          rect(x-(d===1?w:0),y,w+1,H-y,navy);rect(x-(d===1?w:0),y,w+1,2,'#39275d');
          x-=d*w;
        }
        const size=Math.min(2, Math.max(1,Math.floor(Math.min(H/136,W/315))));
        palm(d===1?W-W*.07:W*.046,Math.round(horizon-H*(d===1 ? .198 : .143)),size,d);
        if(W>=310) palm(d===1?W-6:5,Math.round(horizon-H*(d===1 ? .075 : .232)),1,d);
      }
      rect(0,floor,W,H-floor,ink); rect(0,floor,W,2,'#634090');rect(0,floor+2,W,2,'#352256');
      for(let u=0;u<W;u+=23){
        rect(u,floor,1,5,ink);rect(u+5,floor+7,18,1,indigo);rect(u+14,floor+8,1,6,indigo);
      }
    } else {
      gradient(horizon+1,H-horizon,[[0,'#0e0b2300'],[.55,'#100e2deb'],[1,ink]]);
    }
    return {stars,lamps,r,sy};
  }
  function mount(canvas,logo){
    title(logo);
    const art=document.createElement('canvas'),surface=canvas.getContext('2d');
    let current='',details,frame=0,interval,active=false,progress=0,tier=0,reduce=false;
    let bursts=[];
    function draw(){
      ctx=surface;ctx.drawImage(art,0,0);
      for(let [i,[x,y,r]] of details.stars.entries()){
        const u=(i*19+frame)%48;
        if(u<6)spark(x,y,white,u<3?r:1);
        else rect(x,y,1,1,'#eeabe3');
      }
      for(let [x,y] of details.lamps)rect(x,y,1,1,white);
      for(let i=0;i<15;i++){
        let t=frame+i*87;
        rect((t%W),horizon+5+i%5*4,2+i%3,1,'#fc92b5');
      }
      // Tiny birds glide over the bay.
      for(let i=0;i<3;i++){
        const x= Math.round((middle*.85+W+frame*.3+i*9)%W),y=details.sy-4+(i===1?4:0)+i*2;
        const lift=(frame+i*2)%12<6?-1:1;
        rect(x,y,1,1,indigo);rect(x-2,y+lift,2,1,indigo);rect(x+1,y+lift,2,1,indigo);
      }
      for(const b of bursts){
        const t=frame-b.time;
        for(let i=0;i<16;i++){
          let a=i*Math.PI/8;
          const d=(i%2 ? .75 : 1)*Math.sqrt(t)*6;
          spark(Math.round(b.x+d*Math.cos(a)),Math.round(b.y+d*Math.sin(a)+t*t*.03),[white,lit,cyan,pink][i%4],t%4===0?2:1);
        }
      }
      bursts=bursts.filter(b=>frame-b.time<18);frame++;
    }
    function update(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const scale=Math.max(1.68,Math.min(w/268,h/245));
      const key=[w,h,active,progress,tier].join('|');
      if(key!==current){
        current=key;
        art.width=canvas.width=Math.round(w/scale);art.height=canvas.height=Math.round(h/scale);
        details=scene(art,progress,tier,active);
      }
      clearInterval(interval);
      if(!document.hidden&&!reduce)interval=setInterval(draw,83);
      draw();
    }
    new ResizeObserver(update).observe(canvas);
    document.addEventListener('visibilitychange',update);
    return (playing,hits,level,reduced,burst=false)=>{
      active=playing;progress=hits;tier=level;reduce=reduced;bursts=[];
      update();
      if(burst&&!reduce)for(let i=0;i<(level===5?5:2);i++){
        bursts.push({x:Math.round(W*(i%2 ? .70 : .30)+int(30)-15),y:Math.round(horizon*.63+int(18)-9),time:frame});
      }
    };
  }
  return {mount};
})();
