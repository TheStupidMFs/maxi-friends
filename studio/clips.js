// Deliberately local. Source text is never sent to the pack generator or saved.
const limit=140000
const stamp=/^\[?(?:(\d{1,3}):)?(\d{1,3}):([0-5]\d)(?:[.,](\d{1,3}))?\]?(?=\s|$)/
function clock(line){
 const m=line.match(stamp)
 if(!m||m[1]&&Number(m[2])>=60)return null
 return {time:Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number('0.'+(m[4]||0)),rest:line.slice(m[0].length).trim()}
}
const time=seconds=>{
 const s=Math.floor(seconds),pair=n=>String(n).padStart(2,'0')
 return (s>=3600?pair(Math.floor(s/3600))+':':'')+pair(Math.floor(s/60)%60)+':'+pair(s%60)
}
const trim=(s,n)=>{
 if(s.length<=n)return s
 const head=s.slice(0,n-1).replace(/[\ud800-\udbff]$/,'')
 const word=head.lastIndexOf(' ')
 return (word>n*.6?head.slice(0,word):head)+'…'
}
const words=s=>s.split(/\s+/).length
export function cues(source){
 if(typeof source!=='string'||source.length>limit)throw Error('Use up to 140,000 characters. Try one section at a time.')
 const rows=source.replace(/\r\n?/g,'\n').split('\n').map(x=>x.trim())
 const chunks=[]
 const add=(text,start=null,end=null)=>{
  text=text.replace(/\s+/g,' ').trim()
  if(!text||!/[\p{L}\p{N}]/u.test(text))return
  if(chunks.length>=6000)throw Error('Too many lines. Try a smaller section.')
  chunks.push({text,start,end,count:words(text)})
 }
 const subtitles=rows.some(line=>clock(line)?.rest.startsWith('-->'))
 if(subtitles){
  for(let i=0;i<rows.length;i++){
   const from=clock(rows[i])
   if(!from?.rest.startsWith('-->'))continue
   const to=clock(from.rest.slice(3).trim())
   if(!to||to.time<=from.time)throw Error('Check the start and end times in your subtitles.')
   let text=[]
   while(rows[i+1]&&!clock(rows[i+1])?.rest.startsWith('-->')){
    if(/^\d+$/.test(rows[i+1])&&clock(rows[i+2]||'')?.rest.startsWith('-->'))break
    text.push(rows[++i].replace(/<[^<>\n]{1,100}>/g,''))
   }
   const line=text.join(' ').trim()
   if(line&&chunks.at(-1)?.text===line&&from.time<=chunks.at(-1).end+.15)chunks.at(-1).end=to.time
   else add(line,from.time,to.time)
  }
 }else{
  let pending=null
  for(const row of rows){
   if(!row)continue
   const mark=clock(row)
   if(mark&&!mark.rest){pending=mark.time;continue}
   if(mark||pending!==null){
    add(mark?.rest||row,mark?.time??pending)
    pending=null
    continue
   }
   for(const sentence of row.split(/(?<=[.!?])\s+/)){
    const tokens=sentence.split(/\s+/)
    for(let i=0;i<tokens.length;i+=45)add(tokens.slice(i,i+45).join(' '))
   }
  }
 }
 if(!chunks.length)throw Error('Paste a transcript or a few lines of notes first.')
 return chunks
}
function weight({text,count}){
 let score=count>=5&&count<=32?3:0,reason='Short excerpt'
 if(/\d/.test(text)){score+=3;reason='Specific number'}
 if(/\b(tip|lesson|secret|step|trick|instead|mistake|learned|first|finally|never|here’s|how to)\b/i.test(text)){score+=4;reason='Practical takeaway'}
 if(/\?/.test(text)){score+=4;reason='Opening question'}
 if(/^(um|okay|hello|hi|welcome|alright|thanks|thank you)\b/i.test(text))score-=5
 return {score,reason}
}
export function shortlist(source,seconds=30){
 if(![15,30,60].includes(seconds))throw Error('Choose a clip length.')
 const rows=cues(source)
 const sorted=rows.map((row,i)=>({...weight(row),i})).sort((a,b)=>b.score-a.score||a.i-b.i)
 const used=new Set(),seen=new Set(),items=[]
 for(const {i,reason} of sorted){
  const row=rows[i],key=row.text.toLowerCase()
  if(used.has(i)||seen.has(key))continue
  let last=i,count=row.count
  // Keep full cues and use actual times when provided. No synthetic timecodes.
  for(let j=i+1;j<Math.min(i+100,rows.length);j++){
   const next=rows[j],prev=rows[last]
   if(used.has(j)||(row.start===null)!==(next.start===null))break
   if(row.start!==null&&(next.start<prev.start||next.start-row.start>=seconds))break
   if(next.end!==null){
    if(next.end-row.start>seconds||next.start-prev.end>4)break
   }else if((count+next.count)/2.5>seconds)break
   count+=next.count;last=j
  }
  const text=rows.slice(i,last+1).map(x=>x.text).join(' ')
  const end=rows[last].end
  const timing=row.start===null?'Notes · ~'+Math.ceil(count/2.5)+'s read':end===null?'Start '+time(row.start):time(row.start)+' – '+time(Math.ceil(end))
  const hook=trim(text.split(/(?<=[.!?])\s+/,1)[0],64)
  items.push({text,timing,reason,hook,caption:trim(text,800)})
  for(let k=i;k<=last;k++){used.add(k);seen.add(rows[k].text.toLowerCase())}
  if(items.length===3)break
 }
 return items
}
export function cutSheet(items){
 return ['MAXI Friends · Clip notes',...items.map((m,i)=>[
  'Pick '+(i+1)+' · '+m.timing,
  'On screen',m.hook,
  'Caption',m.caption,
  'Source excerpt',m.text
 ].join('\n'))].join('\n\n')
}
const example=`00:08 What would you make if nobody could see the likes?
00:13 Last month we stopped asking for follows. We asked our members who needed a hand first.
01:03 Our first community challenge had 12 entries in a day.
01:10 A musician sent a beat, a designer made cover art and a new editor cut the launch video.
02:22 The biggest lesson was to give everyone a job before hitting record.
02:28 Today our chat picks the topic. A guest brings the story and our editor chooses the best clip.`

export function mountClips({check,design,plan,premium}){
 const $=suffix=>document.getElementById('clip-'+suffix)
 const source=$('source'),hook=$('hook'),caption=$('caption'),results=$('results'),picks=$('picks')
 let items=[],index=0,edited=false
 const note=text=>$('status').textContent=text
 const feedback=text=>$('edited').textContent=text
 const replace=()=>!edited||confirm('Replace your edited clip picks? Download your notes first if you want to keep them.')
 const clear=()=>{
  items=[];edited=false
  picks.replaceChildren()
  results.hidden=true
  $('excerpt').textContent=hook.value=caption.value=''
  note('')
 }
 const reset=()=>{
  clear();source.value='';$('file').value=''
  $('input').open=true
 }
 const select=i=>{
  index=i
  const item=items[i]
  for(const [n,b] of [...picks.children].entries())b.setAttribute('aria-pressed',n===i?'true':'false')
  $('reason').textContent=item.reason
  $('excerpt').textContent=item.text
  hook.value=item.hook
  caption.value=item.caption
  feedback('Check the excerpt and wording before sharing.')
 }
 function scan(){
  check()
  try{
   const draft=shortlist(source.value,Number($('length').value))
   if(!replace())return
   clear()
   items=draft
   items.forEach(({timing},i)=>{
    const b=document.createElement('button')
    b.textContent='Pick '+(i+1)
    b.onclick=()=>select(i)
    const when=document.createElement('span')
    when.textContent=timing
    b.append(when)
    picks.append(b)
   })
   $('input').open=false
   results.hidden=false
   select(0)
   note(items.length===1?'One moment to review.':items.length+' moments to review.')
   picks.firstChild.focus({preventScroll:true})
   $('input').scrollIntoView({block:'start'})
  }catch(e){note(e.message)}
 }
 $('scan').onclick=scan
 $('clear').onclick=()=>{
  if((source.value||items.length)&&!confirm('Clear this source and all picks from Clip desk?'))return
  reset();source.focus()
 }
 $('demo').onclick=()=>{
  if((source.value||items.length)&&!confirm('Replace your source and clip picks with the example?'))return
  reset();source.value=example;scan()
 }
 $('open').onclick=()=>$('file').click()
 $('file').onchange=async e=>{
  const file=e.target.files?.[0];e.target.value=''
  if(!file)return
  if(!/\.(txt|srt|vtt)$/i.test(file.name)||file.size>560000)return note('Choose a small TXT, SRT or VTT file.')
  try{
   const text=await file.text()
   check()
   if(text.includes('\0')||!text.trim()||text.length>limit)return note('Choose a readable text file with 1 to 140,000 characters.')
   if((source.value||items.length)&&!confirm('Replace your source and clip picks with this file?'))return
   reset();source.value=text;note('File ready. Check the transcript and choose Find moments.')
  }catch{note('Couldn’t open this file. Try pasting the text instead.')}
 }
 source.oninput=$('length').onchange=()=>note(items.length?'Your picks still reflect the previous scan. Run Find moments to update them.':'')
 hook.oninput=caption.oninput=()=>{
  items[index].hook=hook.value
  items[index].caption=caption.value
  edited=true
  feedback('Edits stay here until you leave. Save all picks to keep them.')
 }
 $('copy').onclick=async()=>{
  check()
  if(!caption.value.trim())return feedback('Add a caption first.')
  try{await navigator.clipboard.writeText(caption.value);feedback('Caption copied.')}
  catch{caption.focus();caption.select();feedback('Select Copy on your device.')}
 }
 $('art').onclick=()=>{
  check()
  if(!hook.value.trim())return feedback('Write a hook for your graphic first.')
  design(hook.value.trim(),trim(caption.value.trim()||hook.value.trim(),260))
 }
 if(!premium)$('plan').textContent='Planner · MAXI+'
 $('plan').onclick=()=>{
  check()
  if(!caption.value.trim())return feedback('Add a caption first.')
  plan(caption.value)
 }
 $('export').onclick=()=>{
  check()
  const file=new Blob([cutSheet(items)],{type:'text/plain;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file)
  a.download='MAXI-clip-notes.txt'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 addEventListener('pagehide',reset)
 note('')
}
