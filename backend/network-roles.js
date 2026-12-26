// Keep candidate data in its original inbox. Only public listing fields cross into Network.
export async function roles(rows,viewer,term){
 const jobs=await rows(`SELECT j.id,j.employee_id owner,j.title,j.project_name project,j.category,j.brief,
 j.compensation_type pay,j.compensation_amount amount,j.compensation_detail terms,j.closes_at deadline,j.opportunity_kind kind,
 (SELECT count(*) FROM maxi_job_applications a WHERE a.job_id=j.id) applicants,
 EXISTS(SELECT 1 FROM maxi_job_applications a WHERE a.job_id=j.id AND a.employee_id=?) applied
 FROM maxi_jobs j JOIN employees e ON e.id=j.employee_id
 WHERE j.status='open' AND e.status='ACTIVE' AND (j.closes_at IS NULL OR j.closes_at>?)
 AND instr(lower(j.title||' '||j.project_name||' '||j.category||' '||j.brief||' '||j.opportunity_kind),?)>0
 ORDER BY j.id DESC LIMIT 80`,viewer,Date.now(),term)
 const tables=await rows("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('studio_hubs','token_claims')")
 if(!tables.some(x=>x.name==='token_claims'))return jobs
 const hubs=tables.some(x=>x.name==='studio_hubs')
 const symbol=hubs?"coalesce(nullif(h.symbol,''),e.display_name)":'e.display_name'
 const community=await rows(`SELECT c.applicant owner,c.asset,${symbol} project,
 json_extract(r.value,'$.title') title,json_extract(r.value,'$.details') brief,'Community' category,'Community role' kind
 FROM token_claims c JOIN employees e ON e.id=c.applicant
 ${hubs?'LEFT JOIN studio_hubs h ON h.hub=c.id':''}
 JOIN json_each(CASE WHEN json_valid(c.profile) THEN c.profile ELSE '{}' END,'$.jobs') r
 WHERE c.state='approved' AND e.status='ACTIVE' AND e.is_public=1 AND c.asset NOT LIKE 'sandbox:%'
 AND r.type='object' AND instr(lower(${symbol}||' '||c.asset||' '||json_extract(r.value,'$.title')||' '||json_extract(r.value,'$.details')),?)>0
 ORDER BY c.id DESC,r.key LIMIT 90`,term)
 // Alternate sources before the stable skill sort so small communities get seen.
 return jobs.flatMap((j,i)=>community[i]?[j,community[i]]:[j]).concat(community.slice(jobs.length))
}
export function listingFields(b,now=Date.now()){
 const deadline=b.deadline??null
 if(deadline!==null&&(!Number.isSafeInteger(deadline)||deadline<=now||deadline>now+366*86400000))
   throw Object.assign(Error('Choose a future deadline within one year.'),{status:400})
 const kind=['Job','Collaboration','Sponsorship'].includes(b.kind)?b.kind:'Job'
 return {deadline,kind}
}
