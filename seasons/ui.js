import {cosmetics,title} from './rules.js'
export const {api,esc:e,token,login}=window.MF
export const $=s=>document.querySelector(s)
export const date=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
export const dayText=d=>new Date(d+'T12:00:00Z').toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
export const link=(url,label)=>`<a class="act" href="${e(url)}">${e(label)}</a>`
export const btn=(action,label,arg='',primary=false)=>`<button type="button" data-run="${action}" data-id="${e(arg)}" class="${primary?'primary':''}">${e(label)}</button>`
export const sign=()=>btn('login','Sign in',0,true)
export const list=(xs,fn,empty)=>xs.map(fn).join('')||'<p class="empty">'+e(empty)+'</p>'
export const option=(v,label=v,sel=false)=>`<option value="${e(v)}" ${sel?'selected':''}>${e(label)}</option>`
export const box=(label,html)=>`<section class="box"><h2>${e(label)}</h2>${html}</section>`
export const split=(a,b)=>`<div class="columns"><div>${a}</div><div>${b}</div></div>`
export const row=(label,value,url)=>`<${url?'a href="'+e(url)+'"':'div'} class="line"><span>${e(label)}</span><b>${e(value)}</b></${url?'a':'div'}>`
export const grid=stats=>'<div class="stats">'+Object.entries(stats).map(([k,v])=>'<div><b>'+e(v)+'</b><small>'+e(k)+'</small></div>').join('')+'</div>'
export const intro=(label,text,cta='')=>`<div class="intro"><div><h1>${e(label)}</h1><p>${e(text)}</p></div>${cta}</div>`
export const form=(action,contents,label,key='')=>`<form data-action="${action}" data-id="${e(key)}">${contents}<button class="primary">${e(label)}</button></form>`
export const field=(name,label,max,area=false)=>`<label>${e(label)}${area?'<textarea':'<input'} name="${name}" maxlength="${max}" required>${area?'</textarea>':''}</label>`
export const fold=(text,content)=>`<details><summary>${e(text)}</summary>${content}</details>`
export const check=(name,label,on)=>`<label class="check"><input name="${name}" type="checkbox" ${on?'checked':''}>${e(label)}</label>`
export const person=(id,name)=>`<a class="sx-person" href="/people/${Number(id)}">${e(name)}</a>`
export const refresh=()=>btn('refresh','Refresh')
export const stamp=(key)=>cosmetics.find(c=>c.key===key)?.title||''
export const art=(worn,name,sub)=>`<div class="sx-art" data-art="${e(worn.Art||(sub.startsWith('Season ')?'cup':''))}" data-plate="${e(worn.Plate||'')}">
 <div><strong>${e(name)}</strong><small>${e(sub)}</small></div>
 ${worn.Badge?'<span data-badge="'+e(worn.Badge)+'">'+e(stamp(worn.Badge))+'</span>':''}</div>`
export function careerStrip(d){
 const {stats,p,worn,calls,s}=d
 const honor=d.history[0]
 return art(worn,p.name,d.joined?title(s.n)+' / '+s.name:honor?title(honor.season)+' / '+honor.badge:'MAXI Friends')+
 `<a class="sx-career" href="/seasons/#career?id=${p.id}">Career → &nbsp; ${stats.shifts} shifts · ${stats.projects} collaborations · ${calls.decided?Math.round(calls.hits*100/calls.decided)+'% hit rate':'No scored calls'}</a>`
}
