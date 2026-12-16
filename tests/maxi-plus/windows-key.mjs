import {execFileSync} from 'node:child_process'
import {win32} from 'node:path'

// Read once per explicit confirmation. Unrelated clipboard text stays in PowerShell.
const readKey = [
 "$ErrorActionPreference = 'Stop'",
 "$candidate = [string](Get-Clipboard -Format Text -Raw)",
 "$candidate = $candidate.Trim()",
 "if ($candidate -cmatch '^rk_test_[a-zA-Z0-9_]{12,}$') { [Console]::Out.Write($candidate) }"
].join('; ')

export function readWindowsKey(run=execFileSync,root=process.env.SystemRoot){
 const ps=win32.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe')
 try{
  const value=run(ps,['-NoLogo','-NoProfile','-NonInteractive','-STA','-Command',readKey],{
   stdio:['ignore','pipe','ignore'],encoding:'utf8',timeout:10000,maxBuffer:1024,windowsHide:true
  }).trim()
  return /^rk_test_[a-zA-Z0-9_]{12,}$/.test(value)?value:''
 }catch{
  throw Error('Could not read the Windows clipboard. Copy the restricted sandbox key and try again.')
 }
}

export async function askWindowsKey(confirm,read=readWindowsKey,report=console.log){
 report('Copy the restricted rk_test_ key in Stripe. No pasting needed.')
 while(true){
  await confirm()
  let key
  try{key=read()}catch{
   report('Clipboard unavailable. Copy the key again or press Ctrl+C to exit.')
   continue
  }
  if(key){
   report('Restricted test key detected. Checking with Stripe...')
   return key
  }
  report('No restricted test key found. Copy the full rk_test_ key again in Stripe.')
 }
}
