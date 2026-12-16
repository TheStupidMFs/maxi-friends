import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {spawn} from 'node:child_process'
import {launch} from './server.mjs'
import {askWindowsKey} from './windows-key.mjs'

async function hiddenKey(){
 if(!process.stdin.isTTY)throw Error('Open the launcher in a terminal.')
 const muted=new Writable({write(_chunk,_encoding,done){done()}})
 const prompt=createInterface({input:process.stdin,output:muted,terminal:true,historySize:0})
 prompt.on('SIGINT',()=>process.exit(0))
 console.log('MAXI+  /  STRIPE SANDBOX\nOnly a restricted test key is accepted. Nothing is saved to disk.')
 try{
  if(process.platform==='win32'&&!process.argv.includes('--manual')){
   return await askWindowsKey(async()=>{
    console.log('Press Enter to read the Windows clipboard once and verify the test key with Stripe. Ctrl+C cancels.')
    await prompt.question('')
   })
  }
  process.stdout.write('Paste rk_test_... here and press Enter (input hidden): ')
  return (await prompt.question('')).trim()
 }
 finally{prompt.close();console.log()}
}
try{
 const key=await hiddenKey()
 if(!/^rk_test_[a-zA-Z0-9_]{12,}$/.test(key))throw Error('Expected a restricted sandbox key beginning with rk_test_.')
 const check=await fetch('https://api.stripe.com/v1/subscriptions?limit=1',{
  headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(10000)
 })
 await check.body?.cancel()
 if(!check.ok)throw Error('Stripe could not confirm sandbox access. Check the test key and Subscriptions read permission.')
 const {start}=await launch(key)
 console.log('Sandbox connected. Keep this window open. Press Ctrl+C to stop.\nIf the browser does not open, use this one-time local link privately:\n'+start)
 if(process.platform==='win32'){
  spawn('rundll32.exe',['url.dll,FileProtocolHandler',start],{stdio:'ignore'}).on('error',()=>console.log('Use the local link above.'))
 }
}catch(e){
 const message=['Open the launcher','Expected a restricted','Stripe could not'].some(p=>e.message.startsWith(p))?e.message:
  e.code==='EADDRINUSE'?'Port 5500 is busy. Close the previous test and try again.':'Connection failed. Check your network and try again.'
 console.error(message)
 process.exitCode=1
}
