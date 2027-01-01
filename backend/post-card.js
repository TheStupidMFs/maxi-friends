import {tokenPalette,tokenLayer} from './token-art.js'
import {art,compressed} from './card-art.js'

// Small indexed PNGs keep cards compatible with clients that ignore SVG.
// Reuse the immutable background and glyph masks across requests in one isolate.
const {w,h,palette,glyphs}=art
const size=(w+1)*h
let atlas
async function loadArt(source=compressed){
  const raw=atob(source)
  const data=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i)
  return new Uint8Array(await new Response(new Response(data).body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
}
const crcTable=Uint32Array.from({length:256},(_,v)=>{
  for(let bit=0;bit<8;bit++)v=(v>>>1)^((v&1)?0xedb88320:0)
  return v
})
function chunk(type,bytes){
  const out=new Uint8Array(bytes.length+12)
  const view=new DataView(out.buffer)
  view.setUint32(0,bytes.length)
  out.set(new TextEncoder().encode(type),4)
  out.set(bytes,8)
  let crc=0xffffffff
  for(let i=4;i<out.length-4;i++)crc=crcTable[(crc^out[i])&255]^(crc>>>8)
  view.setUint32(out.length-4,~crc)
  return out
}
const prefix=[
  new Uint8Array([137,80,78,71,13,10,26,10]),
  chunk('IHDR',[0,0,w>>8,w&255,0,0,h>>8,h&255,8,3,0,0,0]),
]
const posts=chunk('PLTE',palette),tokens=chunk('PLTE',tokenPalette)
async function png(pixels,colors=posts){
  const stream=new Response(pixels).body.pipeThrough(new CompressionStream('deflate'))
  return new Blob([...prefix,colors,chunk('IDAT',new Uint8Array(await new Response(stream).arrayBuffer())),chunk('IEND',[])],{type:'image/png'})
}
const printable=text=>Array.from(text.normalize('NFC'),ch=>glyphs[ch]?ch:' ').join('').replace(/\s+/g,' ').trim()
const width=(text,px)=>Array.from(text).reduce((n,ch)=>n+glyphs[ch][0]-2,0)*px/96
function wrap(text,px,limit){
  const lines=[]
  let line=''
  for(const word of text.split(' ')){
    if(line && width(line+' '+word,px)>870){lines.push(line);line=''}
    if(line)line+=' '
    for(const ch of word){
      if(width(line+ch,px)>875){lines.push(line);line=''}
      line+=ch
    }
    if(lines.length>=limit)break
  }
  if(line)lines.push(line)
  if(lines.length>limit){
    let last=lines[limit-1]
    while(width(last+'…',px)>875)last=last.slice(0,-1)
    lines[limit-1]=last.trimEnd()+'…'
  }
  return lines.slice(0,limit)
}
function canvas(pixels){
  return function draw(text,x,y,px,gold=false){
    const scale=px/96
    for(const ch of text){
      const [advance,stride,offset]=glyphs[ch]
      const start=Math.round(x-10*scale),top=Math.round(y-100*scale)
      const rows=Math.floor(132*scale),cols=Math.floor(stride*scale)
      for(let j=0;j<rows;j++){
        const src=size+offset+Math.floor((j+.25)/scale)*stride
        const next=size+offset+Math.floor((j+.75)/scale)*stride
        const dest=1+(top+j)*(w+1)+start
        for(let i=0;i<cols;i++){
          const x0=Math.floor((i+.25)/scale),x1=Math.floor((i+.75)/scale)
          const a=(atlas[src+x0]+atlas[src+x1]+atlas[next+x0]+atlas[next+x1]+2)>>2
          if(a)pixels[dest+i]=a+(gold?16:0)
        }
      }
      x+=(advance-2)*scale
    }
    return x
  }
}
export async function renderCard({label,author,headline,detail,target}){
  if(!atlas)atlas=await loadArt()
  const pixels=atlas.slice(0,size)
  const draw=canvas(pixels)
  draw(label,270,84,32,true)
  const by=printable(author)||'MAXI member'
  draw(by,56,479,Math.min(39,580/width(by,1)))
  const title=printable(headline)
  if(target||detail){
    const px=Math.min(118,860/width(title+(target?' '+target:''),1))
    const x=draw(title,52,257,px)
    if(target)draw(' '+target,x,257,px,true)
    const note=printable(detail)
    if(note){
      const lines=wrap(note,39,2)
      lines.forEach((line,i)=>draw(line,56,(lines.length===1?349:322)+i*48,39))
    }
  }else{
    const text=title||'View post on the Floor'
    const px=Math.min(96,Math.max(61,864/width(text,1)))
    const lines=wrap(text,px,3)
    lines.forEach((line,i)=>draw(line,54,262+px*(.33+(i-(lines.length-1)/2)*1.2),px))
  }
  return png(pixels)
}

// Identifiers only. A cached social image should never look like a current quote.
let background
export async function renderToken({ticker,name,chain,identity}){
  if(!atlas)atlas=await loadArt()
  if(!background)background=await loadArt(tokenLayer)
  const pixels=background.slice(),draw=canvas(pixels)
  const fit=(text,x,y,px,room,gold=false)=>{
    const clean=printable(text)
    if(clean)draw(clean,x,y,Math.min(px,room/width(clean,1)),gold)
  }
  draw('FRIENDS',217,100,30)
  const display=printable(name)
  const title=display.length>25?display.slice(0,24).trimEnd()+'…':display
  fit(ticker,48,235,119,464,true)
  fit(title,54,293,43,453)
  fit(chain+(identity?'   /   '+identity:''),85,343,24,422)
  draw('maxifriends.com',101,439,32)
  return png(pixels,tokens)
}
