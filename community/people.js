const {esc:e}=window.MF
export const who=id=>'/people/'+Number(id)
export const tags=items=>items.map(x=>'<span class="cm-chip">'+e(x)+'</span>').join('')
export const pic=p=>`<span class="cm-face">${e(Array.from(p.name||'M')[0])}${/^https:\/\//i.test(p.avatar)?'<img alt="" loading="lazy" referrerpolicy="no-referrer" src="'+e(p.avatar)+'">':''}</span>`
export const identity=p=>`<a class="cm-person" href="${who(p.id)}">${pic(p)}<span>${e(p.name)}<small>${e(p.handle?'@'+p.handle:p.headline||'MAXI Friends')}</small></span></a>`
export const rate=s=>s.decided?Math.round(s.hits*100/s.decided)+'%':'—'
export const strip=p=>`<section class="cm-strip" data-theme="${e(p.theme)}">
<div>${p.badge?'<strong>'+e(p.badge)+'</strong> ':''}${tags(p.interests)}
${p.feature?'<div>Featured · '+e(p.feature.title)+'</div>':''}</div>
<a href="/community/#calls?owner=${Number(p.id)}">Convictions → &nbsp; ${p.stats.hits} hits · ${p.stats.decided-p.stats.hits} misses · ${p.stats.open} open</a></section>`
export const preview=(p,viewer)=>`${identity(p)}${p.headline?'<p>'+e(p.headline)+'</p>':''}${strip(p)}
<p>${p.stats.projects} confirmed projects · ${p.stats.feedback} ideas reviewed · ${p.stats.days} active Floor days</p>
<div class="cm-actions"><a href="${who(p.id)}">View profile →</a>${viewer===p.id?'<a href="/community/#profile">Customize</a>':'<button data-shake="'+Number(p.id)+'"></button>'}</div>`
