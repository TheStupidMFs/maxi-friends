export const prompts=[
 'What did you make this week, and who is it for?',
 'What problem did you solve for a customer?',
 'What can someone joining your community do today?',
 'What changed, and why does it matter?',
 'What are you hosting? Include the date, time and time zone.',
 'Show one thing your product makes easier.',
 'What did you finish, and who helped you get there?',
 'Paste your post or choose a recent update.'
]
export const titles=['Behind the work','Business update','Community notes','Just announced','Join me live','Product spotlight','A new milestone','From the Floor']
const asks=['What are you working on?','Let’s talk about your project.','Want to get involved?','What would you like to know?','Bring a question.','Want a closer look?','What’s your next goal?','What’s your take?']
export const clip=(s,n)=>Array.from(s).length>n?Array.from(s).slice(0,n-1).join('')+'…':s
export function pack(idea,i,brand){
 const voice=brand.voice==='Playful'?'Okay, hear me out. ':brand.voice==='Direct'?'':'A quick update from '+brand.name+'. '
 const ask=asks[i],title=titles[i]
 const target=brand.audience?'For '+brand.audience+'\n\n':''
 const end=brand.link?'\n'+brand.link:''
 return [clip(voice+idea+'\n\n'+ask+end,800),clip(idea+'\n\n'+ask,135),
 title.toUpperCase()+'\n'+clip(idea,110)+'\n'+ask,
 title+' · '+brand.name+'\n\n'+target+idea+'\n\n'+ask+end,
 '0–3s · On screen\n'+title+'\n\n3–20s · To camera\n'+clip(idea,210)+'\n\n20–25s · Show the work\n'+clip(brand.projects||idea,72)+'\n\n25–30s · Close\n'+ask,
 'In case you missed it — '+idea+'\n\n'+ask+end]
}
export const modelOptions={expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]}
export async function refine(model,idea,kit){
 const signal=AbortSignal.timeout(15000)
 const session=await model.create({...modelOptions,signal})
 try{
  const text=await session.prompt('Rewrite this update as one short first-person English caption. Preserve facts and dates. No invented claims or extra commentary. Voice: '+kit.voice+'. Intended readers: '+kit.audience+'. Update: '+idea,{signal})
  return clip(text.trim()||idea,260)
 }finally{session.destroy()}
}
export function suggestions(kit,posts){
 return ['Introduce yourself. '+(kit.bio||'What do you want to be known for?'),
 'Share a work in progress. '+kit.projects,
 'Ask '+(kit.audience||'your community')+' what they need help with.',
 posts?.length?'Follow up on this conversation. '+clip(posts[0].body||'',180):'Share a lesson from your last project.',
 'Highlight a collaborator and their contribution.',
 'Celebrate a win. '+kit.wins,
 'Share what’s next and invite feedback.']
}
export function reminder(day,body){
 const escape=s=>s.replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,m=>'\\'+m)
 const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MAXI Friends//Studio//EN','BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@maxifriends.com','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+day.replaceAll('-',''),'SUMMARY:Review MAXI Studio draft','DESCRIPTION:'+escape(body),'END:VEVENT','END:VCALENDAR',''].join('\r\n')
}
