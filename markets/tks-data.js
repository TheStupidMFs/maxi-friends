// https://terminal.tks.zone/ with Accept: text/markdown. All wire numbers are little endian.
export const origin='https://terminal.tks.zone/'
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export const address=s=>typeof s==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)
const sol='So11111111111111111111111111111111111111112'
function base58(bytes){
  let n=0n,s='',zeros=0
  for(const b of bytes){if(!n&&!b)zeros++;n=n*256n+BigInt(b)}
  while(n){s=alphabet[Number(n%58n)]+s;n/=58n}
  return '1'.repeat(zeros)+s
}
export function solPools(pools,mint){
  const result=new Map()
  for(const [id,pair] of Object.entries(pools||{})){
    if(address(id)&&Array.isArray(pair)&&pair.length===2&&pair.includes(mint)&&pair.includes(sol)&&mint!==sol)
      result.set(id,pair.indexOf(mint))
  }
  return result
}
const fees=['LP','Protocol','Creator','Buyback','Referral','Holders','Claim','Cashback']
function line(v,i,meta){
  const kind=v.getUint8(0)
  if(kind!==17&&(kind<33||kind>40))return
  const delta=Number(v.getBigInt64(1+i*8,true))
  const volume=Math.abs(Number(v.getBigInt64(9-i*8,true)))/1e9
  const id=meta.signature+':'+meta.ix+':'+kind
  if(kind!==17)return {...meta,id:id+':'+meta.to,fee:fees[kind-33],volume,raw:Math.abs(delta)}
  const ratio=v.getFloat64(17,true),price=i===0?ratio:1/ratio
  if(!Number.isFinite(price)||price<=0||!delta)return
  return {...meta,id,side:delta<0?'Buy':'Sell',price,volume}
}
export function liveLine(encoded,i){
  const bytes=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0))
  if(bytes.length!==167)throw Error('Unexpected pool record')
  const v=new DataView(bytes.buffer)
  return line(new DataView(bytes.buffer,142),i,{
    time:v.getUint32(10,true)*1000,slot:v.getUint32(0,true),pos:v.getUint32(4,true),ix:v.getUint16(8,true),
    signature:base58(bytes.subarray(14,78)),from:base58(bytes.subarray(78,110)),to:base58(bytes.subarray(110,142))
  })
}
export function readDay(buffer,pools){
  const v=new DataView(buffer),u=n=>v.getUint32(n,true),out=[]
  let tx,addr
  for(let p=0;p<v.byteLength;){
    const n=v.getUint8(p++),name=String.fromCharCode(...new Uint8Array(buffer,p,n))
    p+=n
    const size=u(p),length=u(p+4),end=p+8+length
    p+=8
    if(!size||length%size||end>v.byteLength)throw Error('Invalid TKS day')
    if(name==='txs'||name==='addresses'){
      if(size!==(name==='txs'?76:32))throw Error('Unknown record format')
      const at=index=>{
        const offset=end-length+index*size
        if(offset>=end)throw Error('Invalid reference')
        return offset
      }
      if(name==='txs')tx=at
      else addr=index=>base58(new Uint8Array(buffer,at(index),32))
    }else if(pools.has(name)){
      if(size!==39)throw Error('Unexpected pool format')
      for(;p<end;p+=size){
        const kind=v.getUint8(p+14)
        if(kind!==17&&(kind<33||kind>40))continue
        const t=tx(u(p))
        const row=line(new DataView(buffer,p+14,25),pools.get(name),{
          time:u(t+8)*1000,slot:u(t),pos:u(t+4),ix:v.getUint16(p+4,true),
          signature:base58(new Uint8Array(buffer,t+12,64)),from:addr(u(p+6)),to:addr(u(p+10))
        })
        if(row)out.push(row)
      }
    }
    p=end
  }
  return out
}
export function bars(trades,step){
  const points=[]
  for(const {time,price,volume} of trades){
    const timestamp=Math.floor(time/step)*step
    let bar=points.at(-1)
    if(bar?.timestamp!==timestamp){
      bar={timestamp,open:price,low:price,high:price,volume:0}
      points.push(bar)
    }
    bar.volume+=volume
    bar.low=Math.min(bar.low,price)
    bar.high=Math.max(bar.high,price)
    bar.price=bar.close=price
  }
  return points
}
