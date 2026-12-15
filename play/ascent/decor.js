import * as T from '../three.js'
const ink=0x192439,brass=0xd48330,gold=0xffcd53,ivory=0xffefc2,walnut=0x582f23
const pigments=[0x309879,0xdf4633,0x86cfff,0xe39c27,0x8e5ba8,0x3277ad,0x69b6be,0x39378e,0xbf6887,0xbd6134,0x2eaaa8,0x6a86dd,0xb8cfea,0xe35227,0x34425c,0x9663c8,0xde7840,0xfb7289,0xc3deea,0x873767,0x692658]
export const palettes=[
 [0xffc043,0xffed97,0x264c7d,0x163345],
 [0x47ffc6,0x93caff,0x166272,0x103644],
 [0xff8494,0xffdd8b,0x924962,0x402441]
]
export function textiles(box,style,color){
 const c=style===1?[0x9d3634,0xfd793e,0xffbf55]:style===2?[0x114462,0x2388a9,0x9ee2db]:[color,ivory,ivory]
 box(.16,.018,1.54,3.76,.025,2.83,c[0])
 box(1.87,.715,.69,1.48,.13,1.63,c[0])
 for(const s of [-1,1])for(let j=0;j<2;j++)box(.16,.035,1.54+s*(1.3-.13*j),3.75,.008,.042,c[2])
 if(!style){box(1.87,.789,.95,1.48,.015,.095,ivory);return}
 for(const [x,y,z,width] of [[.16,.043,2.39,3.75],[1.87,.79,.97,1.47]]){
  const num=width>2?7:3
  for(let i=-4;i<=4;i++){
   const w=(5-Math.abs(i))*.088
   if(style===1)box(x,y,z+i*.065,width,.012,.062,c[Math.abs(i)%3])
   else for(let j=0;j<num;j++){
    const cx=x+width*((j+.5)/num-.5)
    box(cx,y,z+i*.067,w,.01,.065,c[1])
    if(Math.abs(i)<=2)box(cx,y+.01,z+i*.067,w-.19,.01,.064,c[2])
   }
  }
 }
 for(let j=0;j<31;j++)box(-1.63+j*.12,.022,3,.043,.019,.152,c[2])
}
export function tabletop(box,add,desk){
 if(desk===1){
  box(-.05,.827,1.43,1.02,.18,.82,ink)
  box(-.05,.92,1.05,1.02,.38,.055,walnut)
  for(const [r,c,h] of [[.35,0x111321,.93],[.32,0x353448,.94],[.29,0x16172a,.95],[.14,0xfb5639,.96],[.035,ivory,.97]])
   add(new T.CylinderGeometry(r,r,.015,36),-.16,h,1.44,c)
  box(.31,.984,1.4,.036,.036,.46,ivory)
  box(.23,.984,1.62,.18,.044,.049,ivory)
  for(let j=0;j<2;j++){
   box(.687,1.017,1.29,.33,.57,.34,walnut)
   add(new T.CircleGeometry(j?.084:.123,16),.687,.9+j*.264,1.468,ink)
   add(new T.CircleGeometry(.038,10),.687,.9+j*.264,1.473,gold)
  }
 }else{
  if(desk===2){
   box(-.19,.75,1.4,1.12,.037,.79,ivory)
   for(const s of [-1,1])add(new T.CylinderGeometry(.07,.07,.83,10).rotateX(Math.PI/2),-.19+s*.54,.79,1.4,0xe6ae68)
   for(let i=0;i<3;i++){
    const x=-.48+i*.28,y=.91+i%2*.1
    add(new T.ConeGeometry(.179,(y-.76)*2,5),x,y,1.4,0x337e73)
    add(new T.ConeGeometry(.084,y-.76,5),x,y+(y-.76)*.52,1.4,ivory)
   }
   for(let i=0;i<6;i++)box(-.49+.13*i,.773,1.67-.04*Math.sin(i*2),.067,.012,.036,0xc53724)
  }else{
   for(const s of [-1,1])box(-.25+.22*s,.77,1.47,.45,.052,.62,0xffebc2,s*.07)
   for(let j=0;j<5;j++)box(-.48,.802,1.3+j*.072,.27,.009,.017,0x8d7053)
  }
  box(.54,.87,1.31,.26,.32,.26,0x933c29)
  add(new T.TorusGeometry(.11,.027,6,12),.682,.87,1.31,0x933c29)
 }
}
function shelf(box,x,c){
 box(x,1.59,-.43,1.08,.105,.65,walnut)
 box(x,1.6,-.096,1.09,.037,.035,brass)
 for(const s of [-1,1])box(x+s*.37,1.47,-.54,.07,.19,.2,walnut)
 box(x,2.34,-.834,.77,1.26,.04,c)
 box(x,1.75,-.834,.54,.54,.04,c,.7854)
 for(const s of [-1,1])box(x+s*.32,2.35,-.799,.024,1.21,.017,ivory)
 box(x,2.89,-.8,1.01,.061,.081,gold)
 if(x<0)box(x,2.72,-.79,.147,.147,.02,gold,.7854)
}
export function artifact(box,add,id){
 if(!id)return
 const x=-2.02,z=-.39
 const gem=(g,a,b,c,d,r=0)=>add(g,x+a,1.65+b,z+c,d,r)
 shelf(box,x,0x2b5564)
 if(id===1){
  for(let j=-1;j<=1;j++){
   const y=j?.25:.39,c=j?0x42b6ea:0x65fff7
   gem(new T.OctahedronGeometry(1).scale(.2,y,.18),j*.21,y-.014,0,c,-j*.36)
  }
  for(let i=-2;i<=2;i++)gem(new T.IcosahedronGeometry(.12),i*.156,.06,.054,0x334271)
 }else if(id===2){
  box(x,2,z,.88,.59,.38,ink)
  box(x-.07,2,z+.2,.63,.42,.04,0x30aab5)
  box(x-.07,2,z+.226,.38,.25,.018,0x112444)
  for(let i=0;i<2;i++){
   gem(new T.CircleGeometry(.05,12),.34,.28+i*.16,.205,i?0xf84b41:ivory)
   box(x+(i?1:-1)*.13,2.4,z,.026,.36,.026,brass,i?-.65:.65)
  }
  box(x-.065,2,z+.25,.07,.17,.015,ivory)
  box(x-.065,2,z+.25,.19,.05,.015,ivory)
  box(x-.065,2,z+.25,.075,.19,.015,ivory,Math.PI/4)
 }else if(id===3){
  gem(new T.CircleGeometry(.358,32),0,.39,0,ink)
  gem(new T.TorusGeometry(.36,.044,7,28),0,.39,.02,gold)
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6
   box(x-.286*Math.sin(a),2.04+.286*Math.cos(a),z+.016,.024,.067,.01,ivory,a)
  }
  for(const s of [-1,1])gem(new T.ConeGeometry(.084,.27,4),s*.111,.39+s*.111,.06,s>0?0xff4035:ivory,s>0?-.785:2.356)
 }else if(id===4){
  gem(new T.CylinderGeometry(.265,.32,.24,12),0,.12,0,ink)
  gem(new T.CylinderGeometry(.224,.24,.37,12),0,.42,0,0xff4727)
  gem(new T.SphereGeometry(.222,12,8),0,.59,0,0xff5625)
  box(x,2.13,z+.23,.101,.27,.036,ivory);box(x,2.13,z+.23,.262,.087,.036,ivory)
 }else if(id===5){
  gem(new T.IcosahedronGeometry(.32),0,.23,0,ivory)
  gem(new T.DodecahedronGeometry(.315),0,.53,.04,ivory)
  for(const s of [-1,1]){
   gem(new T.ConeGeometry(.13,.27,4),s*.18,.77,.01,ivory,-s*.27)
   gem(new T.SphereGeometry(.036,6,4),s*.119,.57,.323,ink)
  }
  gem(new T.SphereGeometry(.059,6,4),0,.47,.36,ink)
  gem(new T.OctahedronGeometry(1).scale(.16,.34,.14),.31,.254,0,0x98c6de,-.36)
 }else{
  gem(new T.IcosahedronGeometry(.37),0,.42,0,0x3ddeb6)
  for(const s of [-1,1]){
   gem(new T.ConeGeometry(.117,.43,7),s*.308,.67,0,gold,-s*.57)
   gem(new T.SphereGeometry(.044,6,4),s*.146,.46,.275,ink)
  }
  box(x,1.89,z+.284,.43,.21,.17,0x168672)
  gem(new T.TorusGeometry(.093,.023,6,16),0,.165,.379,gold)
 }
}
export function prize(box,add,n){
 if(!n)return
 const x=2.02,z=-.41,c=pigments[n-1]
 shelf(box,x,c)
 box(x,1.718,z,.63,.143,.44,ink);box(x,1.8,z,.69,.056,.47,gold)
 add(new T.CylinderGeometry(.07,.18,.23,8),x,1.93,z,brass)
 add(new T.CylinderGeometry(.29,.11,.37,12),x,2.15,z,gold)
 add(new T.CylinderGeometry(.327,.311,.064,12),x,2.365,z,ivory)
 box(x,2.15,z+.223,.145,.145,.054,c,.7854)
 for(const s of [-1,1])add(new T.TorusGeometry(.128,.033,6,14),x+s*.29,2.2,z,gold)
 if(n===21)for(let j=-1;j<=1;j++)add(new T.ConeGeometry(.124,j?.17:.29,5),x+.2*j,2.46,z,gold)
 // The pennant colour and two-digit stage identify each region.
 const segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
 for(let j=0;j<2;j++)for(const k of segments[j?n%10:Math.floor(n/10)]){
  const i='abcdefg'.indexOf(k),h=[0,3,6].includes(i)
  box(x+(j-.5)*.155+[0,1,1,0,-1,-1,0][i]*.046,2.69+[2,1,-1,-2,-1,1,0][i]*.046,-.72,h?.1:.026,h?.026:.1,.026,ivory)
 }
}
