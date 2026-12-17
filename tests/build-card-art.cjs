// Run from repo root with Playwright and the Inter Bold TTF. No browser required in production.
const {chromium}=require('playwright')
const fs=require('node:fs')
const {deflateSync}=require('node:zlib')
async function build(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']})
  try{
    const font=fs.readFileSync(process.argv[2]).toString('base64')
    const logo=fs.readFileSync('assets/maxi-wordmark.svg','utf8').replace('#e90608','#ffffff')
    const page=await browser.newPage()
    const art=await page.evaluate(async({logo,font})=>{
      const face=new FontFace('Card','url(data:font/ttf;base64,'+font+')')
      document.fonts.add(await face.load())
      const canvas=document.createElement('canvas')
      const w=canvas.width=1000,h=canvas.height=525
      const c=canvas.getContext('2d',{willReadFrequently:true})
      const white=[255,255,255], gold=[255,219,49], blue=[10,39,141], bright=[27,90,233]
      const palette=[]
      const ramp=(from,to,count)=>{
        for(let n=0;n<count;n++)palette.push(from.map((v,i)=>Math.round(v+(to[i]-v)*n/(count-1))))
      }
      ramp(blue,white,16)
      ramp(blue,gold,16)
      ramp(blue,bright,42)
      ramp(bright,white,20)
      ramp(bright,gold,20)
      const bg=c.createLinearGradient(0,0,w,140)
      bg.addColorStop(0,'#0a278d')
      bg.addColorStop(1,'#1b5ae9')
      c.fillStyle=bg
      c.fillRect(0,0,w,h)
      c.fillStyle='#ffffff0c'
      for(let i=0;i<34;i++){
        c.beginPath()
        c.moveTo(1040,310)
        c.arc(1040,310,730,i*.185,i*.185+.08)
        c.fill()
      }
      for(let y=0;y<h;y+=15)for(let x=735;x<w;x+=15){
        c.beginPath()
        c.arc(x,y,(x-720)/88,0,Math.PI*2)
        c.fill()
      }
      const img=new Image()
      img.src='data:image/svg+xml;base64,'+btoa(logo)
      await img.decode()
      c.drawImage(img,54,43,155,54)
      c.fillStyle='#ffffff65'
      c.fillRect(238,50,2,44)
      c.fillRect(56,409,888,2)
      const star=(x,y,r,color)=>{
        c.fillStyle=color
        c.beginPath()
        c.moveTo(x-r,y)
        c.quadraticCurveTo(x,y,x,y-r)
        c.quadraticCurveTo(x,y,x+r,y)
        c.quadraticCurveTo(x,y,x,y+r)
        c.quadraticCurveTo(x,y,x-r,y)
        c.fill()
      }
      star(911,81,39,'#ffdb31')
      star(861,105,17,'#fff')
      star(858,55,9,'#ffdb31')
      c.fillStyle='#fff'
      c.font='30px Card'
      c.textAlign='right'
      c.fillText('maxifriends.com',940,478)
      const rgba=c.getImageData(0,0,w,h).data
      // Quantize the fixed layer once and include the PNG filter byte for each row.
      const pixels=new Uint8Array((w+1)*h)
      const seen=new Map()
      for(let i=0;i<w*h;i++){
        const [r,g,b]=[rgba[i*4],rgba[i*4+1],rgba[i*4+2]]
        const key=(r<<16)|(g<<8)|b
        if(!seen.has(key)){
          let best=0,d=Infinity
          palette.forEach(([R,G,B],j)=>{
            const diff=(r-R)**2+(g-G)**2+(b-B)**2
            if(diff<d){d=diff;best=j}
          })
          seen.set(key,best)
        }
        pixels[1+i+Math.floor(i/w)]=seen.get(key)
      }
      // Alpha masks for Latin characters and price operators. Keep Unicode in the HTML.
      const glyphs={}
      let masks=''
      c.textAlign='left'
      c.font='96px Card'
      for(const char of Array.from({length:224},(_,i)=>String.fromCharCode(32+i)).concat([...'…≥≤→’“”–—€•'])){
        if(char.charCodeAt(0)>126&&char.charCodeAt(0)<161)continue
        const m=c.measureText(char)
        const width=Math.ceil(m.width)+20
        c.clearRect(0,0,160,132)
        c.fillText(char,10,100)
        const data=c.getImageData(0,0,width,132).data
        glyphs[char]=[m.width,width,masks.length]
        for(let i=3;i<data.length;i+=4)masks+=String.fromCharCode(Math.round(data[i]/17))
      }
      return {glyphs,palette:palette.flat(),w,h,bytes:btoa(Array.from(pixels,p=>String.fromCharCode(p)).join('')+masks)}
    },{font,logo})
    const bytes=deflateSync(Buffer.from(art.bytes,'base64'),{level:9})
    delete art.bytes
    fs.writeFileSync('backend/card-art.js','// Generated with tests/build-card-art.cjs. Inter license in Inter-OFL.txt.\nexport const art='+JSON.stringify(art)+'\nexport const compressed='+JSON.stringify(bytes.toString('base64'))+'\n')
  }finally{await browser.close()}
}
build()
