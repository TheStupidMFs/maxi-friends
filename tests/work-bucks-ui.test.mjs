import test from 'node:test'
import assert from 'node:assert/strict'
import {WorkJob, JobTerms, openForHire, canHire, cancelChoices, workReward} from '../work-bucks.js'

const job = {id:21, projectName:'Project', title:'Logo', status:'open',
  compensationType:'MAXI BUCKS', compensationAmount:'40', availableBucks:65, mine:true}
const applicant = {id:9, jobId:21, applicantEmployeeId:72, applicantName:'Builder', status:'interested'}
const hired = {...job, status:'in_progress', buckState:'reserved', workerId:72, workerName:'Builder', buckApplicationId:9}

// Render the controls with no browser or network. Call the actual action handlers
// and inspect what would have been sent through the app's authenticated client.
function render(record, candidate=applicant) {
  const controls = new Map(), reads = [], writes = []
  let candidates
  const React = {
    useRef:current=>({current}), useState:value=>[value,()=>{}],
    createElement:(tag, props, ...children)=>{
      if (typeof tag === 'function') return tag(props)
      if (tag === 'button' && !props.disabled) controls.set(children.join(''), props.onClick)
      return children
    }
  }
  function useData(path) {
    reads.push(path)
    return {data:{job:record, items:[candidate]}, reload:async()=>{}}
  }
  const tree = WorkJob({React, id:'21', Page:'section', useData,
    post:async(...args)=>{writes.push(args);return {}}, Candidates:p=>{candidates=p}})
  return {tree, controls, reads, writes, candidates}
}

test('Job form defaults to whole Bucks. Legacy roles cannot take new applicants or hire',()=>{
  const React = {createElement:(tag,props,...children)=>({tag,props,children}),useState:value=>[value,()=>{}]}
  const form = JSON.stringify(JobTerms({React}))
  assert.match(form,/MAXI BUCKS/)
  assert.doesNotMatch(form,/USDC|TOKEN DEAL|5–500|maxLength|max=|\{0,2\}/)
  for(const amount of [1,4,501,250000]){
    const offer={...job,compensationAmount:String(amount),availableBucks:amount}
    assert.equal(canHire(offer,applicant),true)
    assert.equal(canHire({...offer,availableBucks:amount-1},applicant),false)
  }
  for (const type of ['USDC','TOKEN DEAL']) {
    const previous = {...job, compensationType:type, fundingStatus:'unfunded'}
    assert.equal(openForHire(previous),false)
    assert.equal(canHire(previous,applicant),false)
    assert.equal(workReward(previous),'40 '+type+' · Legacy')
    assert.equal(render({...previous,mine:false}).controls.has('Apply for job'),false)
    assert.deepEqual(render(previous).reads,['/jobs/detail?jobId=21','/jobs/applications'])
    assert.ok(render({...previous,fundingStatus:'funded'}).reads.includes('/jobs/funding-status?jobId=21'))
  }
  for (const type of ['FREE','OTHER']) assert.equal(openForHire({...job, compensationType:type, compensationAmount:''}),true)
  assert.equal(canHire({...job, availableBucks:39},applicant),false)
  assert.equal(canHire(job,{...applicant,applicantEmployeeId:null}),false)
  assert.ok(render({...job,mine:false}).controls.has('Apply for job'))
})

test('Only explicit hire and approval confirm the displayed amount and recipient. Worker only submits',t=>{
  t.after(()=>{delete globalThis.window})
  let agree = false
  globalThis.window = {confirm:text=>{assert.match(text,/40 MAXI Bucks/);assert.match(text,/Builder/);return agree}}
  const hire = render(job)
  assert.deepEqual(hire.reads,['/jobs/detail?jobId=21','/jobs/applications'])
  hire.candidates.hire(applicant)
  assert.deepEqual(hire.writes,[])
  agree = true
  hire.candidates.hire(applicant)
  assert.deepEqual(hire.writes,[['/jobs/applications/review',{applicationId:9,status:'accepted',confirm:true,amount:40,recipient:72}]])
  const worker = render({...hired, mine:false, applicationId:9, applicationStatus:'accepted'})
  worker.controls.get('Submit delivery')()
  assert.deepEqual(worker.writes,[['/jobs/complete',{applicationId:9}]])
  const approve = render(hired,{...applicant,status:'submitted'})
  const button = approve.controls.get('Approve and release 40 MAXI Bucks')
  agree = false
  button()
  assert.deepEqual(approve.writes,[])
  agree = true
  button()
  button()
  assert.deepEqual(approve.writes,[['/jobs/complete',{applicationId:9,confirm:true,amount:40,recipient:72}]])
})

test('Cancellation is bilateral and remains available without the other profile. A receipt has no payment controls',t=>{
  t.after(()=>{delete globalThis.window})
  globalThis.window = {confirm:()=>true}
  const blocked = {...hired, workerId:null, workerName:''}
  const submitted = {...applicant,status:'submitted'}
  const {controls, writes} = render(blocked,submitted)
  assert.equal(controls.has('Approve and release 40 MAXI Bucks'),false)
  controls.get('Request cancellation')()
  assert.deepEqual(writes,[['/jobs/bucks/cancel',{applicationId:9,action:'request',confirm:true}]])
  const pending = {...blocked, buckState:'cancel_requested'}
  assert.deepEqual(cancelChoices({...pending,cancelRequestedBy:'me'}),['withdraw'])
  assert.deepEqual(cancelChoices({...pending,cancelRequestedBy:'partner',mine:false,applicationId:9}),['accept','decline'])
  for (const state of ['released','refunded']) {
    const result = render({...hired,buckState:state},submitted)
    assert.deepEqual(Array.from(result.controls.keys()),['Refresh'])
    assert.match(JSON.stringify(result.tree), /40 MAXI Bucks/)
  }
})
