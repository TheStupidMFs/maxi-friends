// Work and Network share the same job amount rules. Transfers happen only on
// the server. Always re-read the job after a decision, including a lost reply.
import {isBucksAmount} from './district/rewards.js?v=bucks4'

const bucks = job => job.compensationType === 'MAXI BUCKS'
const legacy = job => ['USDC', 'TOKEN DEAL'].includes(job.compensationType)
const visibleId = id => Number.isSafeInteger(Number(id)) && Number(id) > 0
const human = value => (value || '').replaceAll('_', ' ')
const done = status => ['completed', 'paid', 'verified_paid'].includes(status)
const selected = status => ['accepted', 'revision_requested', 'submitted'].includes(status) || done(status)

export function workReward(job) {
  if (bucks(job)) return job.compensationAmount + (Number(job.compensationAmount) === 1 ? ' MAXI Buck' : ' MAXI Bucks')
  if (legacy(job)) return [job.compensationAmount, job.compensationType, '· Legacy'].filter(Boolean).join(' ')
  return job.compensationType === 'FREE' ? 'Unpaid' : job.compensationAmount || 'Skill exchange'
}

export function JobTerms({React}) {
  const {createElement:h, useState, Fragment} = React
  const [type, setType] = useState('MAXI BUCKS')
  return h(Fragment, null,
    h('label', null, 'COMPENSATION',
      h('select', {name:'compensationType', value:type, onChange:e=>setType(e.target.value)},
        h('option', {value:'MAXI BUCKS'}, 'MAXI Bucks'),
        h('option', {value:'OTHER'}, 'Skill exchange'),
        h('option', {value:'FREE'}, 'Unpaid'))),
    type === 'MAXI BUCKS' ?
      h('label', null, 'TOTAL MAXI BUCKS',
        h('input', {name:'compensationAmount', inputMode:'numeric', type:'text',
          pattern:'[1-9][0-9]*', required:true, placeholder:'e.g. 50'})) :
      h('input', {name:'compensationAmount', type:'hidden', value:''}),
    type === 'OTHER' && h('label', null, 'WHAT WILL YOU EXCHANGE?',
      h('input', {name:'compensationDetail', maxLength:240, required:true, pattern:'.*\\S.*',
        placeholder:'e.g. Artwork for video editing'})),
    type === 'MAXI BUCKS' && h('p', {className:'full job-bucks-hint'},
      'Posting is free. Hiring reserves the full amount. Approving the work transfers it to the creator. Both people must agree to cancel.'))
}

export function jobPayload(form) {
  const data = Object.fromEntries(new FormData(form))
  if (bucks(data) && !isBucksAmount(data.compensationAmount)) throw Error('Enter a positive whole number of MAXI Bucks.')
  if (!bucks(data)) data.compensationAmount = ''
  return data
}

export function openForHire(job) {
  return job.status === 'open' && !job.buckState &&
    (!job.deadline || Number(job.deadline) > Date.now()) &&
    (bucks(job) ? isBucksAmount(job.compensationAmount) : ['FREE','OTHER'].includes(job.compensationType))
}

export function canHire(job, applicant) {
  return job.mine && openForHire(job) && ['interested','pending'].includes(applicant.status) &&
    (!bucks(job) || (visibleId(applicant.applicantEmployeeId) && Number(job.availableBucks) >= Number(job.compensationAmount)))
}

function hire(job, applicant, send) {
  if (!canHire(job, applicant)) return
  const data = {applicationId:applicant.id, status:'accepted'}
  let prompt = 'Hire ' + applicant.applicantName + ' for this job?'
  if (bucks(job)) {
    Object.assign(data, {confirm:true, amount:Number(job.compensationAmount), recipient:Number(applicant.applicantEmployeeId)})
    prompt = 'Hire ' + applicant.applicantName + ' and reserve ' + workReward(job) +
      '? You release them when you approve the work. Both people must agree to cancel.'
  }
  if (window.confirm(prompt)) send('/jobs/applications/review', data,
    bucks(job) ? workReward(job) + ' reserved. Share the brief in your work chat.' : 'Hired. Open Inbox to start working together.')
}

const cancelCopy = {
  request:['Request cancellation', 'Ask to cancel this job? The Bucks stay reserved until both people agree.'],
  withdraw:['Withdraw request', 'Withdraw your cancellation request and continue this job?'],
  decline:['Keep working', 'Decline this cancellation and continue the job?'],
  accept:['Agree to cancel', 'Cancel this job and return the reserved Bucks to the hirer? This is final.']
}

export function cancelChoices(job) {
  if (!bucks(job) || !job.buckApplicationId || (!job.mine && job.applicationId !== job.buckApplicationId)) return []
  if (job.buckState === 'reserved') return ['request']
  if (job.buckState !== 'cancel_requested') return []
  if (job.cancelRequestedBy === 'me') return ['withdraw']
  return job.cancelRequestedBy === 'partner' ? ['accept','decline'] : []
}

function CancelActions({h, job, busy, send}) {
  const choices = cancelChoices(job)
  if (!choices.length) return null
  function respond(action) {
    if (!window.confirm(workReward(job) + ' · ' + cancelCopy[action][1])) return
    send('/jobs/bucks/cancel', {applicationId:job.buckApplicationId, action, confirm:true},
      action === 'accept' ? 'Job cancelled. Bucks returned to the hirer.' :
      action === 'request' ? 'Cancellation requested.' : 'The job is active again.')
  }
  return h('div', {className:'job-bucks-actions'}, choices.map(action=>
    h('button', {key:action, disabled:busy, onClick:()=>respond(action)}, cancelCopy[action][0])))
}

function Reward({h, job, busy, send}) {
  const amount = workReward(job)
  const copy = {
    reserved:!job.workerId ? 'The work thread is unavailable. Both people can still agree to cancel.' :
      job.mine ? 'Review the delivery before releasing the Bucks.' :
      job.applicationStatus === 'submitted' ? 'Waiting for the hirer to approve your delivery.' :
      'Send your work in Inbox, then submit it for approval.',
    cancel_requested:job.cancelRequestedBy === 'me' ? 'Waiting for the other person. The Bucks remain reserved.' :
      'The other person asked to cancel. Agreeing returns the Bucks to the hirer.',
    released:job.mine ? 'Transferred to ' + (job.workerId && job.workerName || 'the creator') + '.' : 'Added to your MAXI Bucks balance.',
    refunded:job.mine ? 'Returned to your MAXI Bucks balance.' : 'Returned to the hirer. This job was cancelled.'
  }
  const labels = {reserved:'Reserved', cancel_requested:'Cancellation requested', released:'Released', refunded:'Refunded'}
  const balance = job.mine && job.availableBucks != null && openForHire(job)
  return h('section', {className:'job-bucks-receipt'},
    h('div', null, h('small', null, labels[job.buckState] || 'Job reward'),
      h('h2', null, amount),
      h('p', null, copy[job.buckState] || 'The hirer reserves the Bucks when they select a creator. Approval transfers the full amount.'),
      balance && h('p', null, job.availableBucks + ' MAXI Bucks available.' +
        (Number(job.availableBucks) < Number(job.compensationAmount) ? ' You need enough Bucks to cover the full reward when hiring.' : '')),
      job.buckState && h('small', null, 'Job #' + job.id),
      h(CancelActions, {h, job, busy, send})),
    h('a', {href:'/bucks/'}, 'My Bucks'))
}

function Delivery({h, job, submitted, send, busy}) {
  if (bucks(job) && (job.buckState !== 'reserved' || !visibleId(job.workerId))) return null
  if (!job.mine) {
    if (!job.applicationId || !selected(job.applicationStatus) || done(job.applicationStatus)) return null
    if (bucks(job) && job.buckApplicationId !== job.applicationId) return null
    return h('div', {className:'job-bucks-actions'},
      h('a', {href:'/inbox'}, 'Open Inbox'),
      job.applicationStatus === 'submitted' ? h('span', null, 'Submitted for approval') :
        h('button', {className:'primary', disabled:busy, onClick:()=>send('/jobs/complete',
          {applicationId:job.applicationId}, 'Work submitted for approval.')}, 'Submit delivery'))
  }
  if (!submitted || (bucks(job) && (job.buckApplicationId !== submitted.id ||
      Number(submitted.applicantEmployeeId) !== Number(job.workerId)))) return null
  function approve() {
    const data = {applicationId:submitted.id}
    if (bucks(job)) {
      const name = job.workerName || submitted.applicantName || 'the selected creator'
      if (!window.confirm('Approve the delivery and release ' + workReward(job) + ' to ' + name + '? This transfer is final.')) return
      Object.assign(data, {confirm:true, amount:Number(job.compensationAmount), recipient:Number(job.workerId)})
    }
    send('/jobs/complete', data, 'Delivery approved.')
  }
  return h('div', {className:'job-bucks-actions'},
    h('button', {className:'primary', onClick:approve, disabled:busy},
      bucks(job) ? 'Approve and release ' + workReward(job) : 'Approve delivery'))
}

// Older funded jobs keep their original receipt and recovery controls. Never
// call funding-status on a new job, or offer a way to initiate funding.
function ExistingFunding({h, job, busy, send, useData}) {
  const {data, loading, error} = useData('/jobs/funding-status?jobId=' + job.id, {})
  if (loading || error) return h('p', {role:'status'}, error || 'Checking original funding…')
  const {intent, worker} = data
  const funded = job.mine && data.job?.fundingStatus === 'funded' && intent
  function recover(action) {
    const release = action === 'release'
    const amount = release ? intent.builderPayUsdc : intent.totalUsdc
    if (window.confirm((release ? 'Release ' : 'Refund ') + amount + ' USDC from this existing deposit? This is final.'))
      send('/jobs/' + action, {jobId:job.id}, 'Request submitted. Check the updated funding record.')
  }
  return h('section', {className:'panel'},
    h('h2', null, 'Original funding · ' + human(data.job?.fundingStatus)),
    intent && h('div', {className:'payment-summary'},
      h('span', null, 'Creator pay ', intent.builderPayUsdc, ' USDC'),
      h('span', null, 'Platform fee ', intent.platformFeeUsdc, ' USDC'),
      h('span', null, 'Total ', intent.totalUsdc, ' USDC'),
      intent.fundingExplorerUrl && h('a', {href:intent.fundingExplorerUrl, target:'_blank', rel:'noreferrer'}, 'View funding transaction')),
    funded && h('div', {className:'job-bucks-actions'},
      worker?.applicationStatus === 'completed' && data.canRelease && h('button', {disabled:busy, onClick:()=>recover('release')}, 'Release existing payment'),
      !worker && h('button', {disabled:busy, onClick:()=>recover('refund')}, 'Refund existing deposit')))
}

function HiringDesk(props) {
  const {h, job, busy, send, useData, Candidates, Loading, ErrorView} = props
  const {data, loading, error} = useData('/jobs/applications', {})
  if (loading) return h(Loading)
  if (error) return h(ErrorView, {message:error})
  const items = (data.items || []).filter(a=>a.jobId === job.id)
    .map(a=>bucks(job) && a.id === job.buckApplicationId && !visibleId(job.workerId) ?
      {id:a.id, status:a.status} : a)
  const submitted = items.find(a=>a.status === 'submitted')
  return h('div', null,
    h(Delivery, {...props, submitted}),
    h(Candidates, {items, busy, send, open:openForHire(job), bucks:bucks(job),
      canHire:applicant=>canHire(job, applicant), hire:applicant=>hire(job, applicant, send)}))
}

function Review({h, job, busy, send}) {
  if (!done(job.status) || (!job.mine && !done(job.applicationStatus)) || job.reviewedByMe) return null
  if (bucks(job) && !visibleId(job.workerId)) return null
  function publish(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    send('/jobs/review', {jobId:job.id, ...data}, 'Review published.')
  }
  return h('form', {className:'review-form', onSubmit:publish},
    h('h2', null, 'Leave a verified review'),
    h('select', {name:'rating', 'aria-label':'Rating'}, [5,4,3,2,1].map(n=>
      h('option', {key:n, value:n}, n + (n === 1 ? ' star' : ' stars')))),
    h('textarea', {name:'body', maxLength:400, 'aria-label':'Review', placeholder:'How did the job go?'}),
    h('button', {className:'primary', disabled:busy}, 'Publish review'))
}

export function WorkJob({React, id, useData, post, Page, Loading, ErrorView, Candidates}) {
  const {createElement:h, useRef, useState} = React
  const detail = useData('/jobs/detail?jobId=' + encodeURIComponent(id), {})
  const job = detail.data.job
  const [note, setNote] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  async function send(path, data, message) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setStatus('Working…')
    try {
      const result = await post(path, data)
      if (path === '/jobs/contact') return location.assign('/inbox/' + Number(result.conversationId))
      setStatus(message)
    } catch (error) {
      setStatus(error.message || 'Check the latest job status before trying again.')
    } finally {
      await detail.reload()
      pending.current = false
      setBusy(false)
    }
  }
  if (detail.loading) return h(Loading)
  if (detail.error || !job) return h(ErrorView, {message:detail.error || 'Job unavailable.'})
  const props = {job, h, useData, send, busy, Candidates, Loading, ErrorView}
  const historical = legacy(job)
  return h(Page, {
    eyebrow:job.projectName || 'Work', title:job.title, intro:job.brief,
    actions:h('a', {className:'job-desk-link', href:'/work/?tab=desk'}, 'My Work Desk')
  },
    h('div', {className:'job-bucks-meta'},
      h('b', null, human(job.status)),
      job.postedBy && h('span', null, 'Posted by ', job.postedBy),
      job.applicationStatus && !job.mine && h('span', null, 'Application · ', human(job.applicationStatus)),
      h('button', {disabled:busy, onClick:()=>{ setStatus(''); detail.reload() }}, 'Refresh')),
    status && h('p', {className:'action-status', role:'status'}, status),
    bucks(job) ? h(Reward, props) :
      h('section', {className:'panel'},
        h('h2', null, workReward(job)),
        job.compensationDetail && h('p', null, job.compensationDetail),
        historical && h('p', null, 'Original terms shown for reference. This job is closed to new applications and hires.')),
    historical && job.fundingStatus && job.fundingStatus !== 'unfunded' &&
      (job.mine || selected(job.applicationStatus)) && h(ExistingFunding, props),
    openForHire(job) && !job.mine && !job.applied && !job.applicationId &&
      h('section', {className:'panel'},
        h('h2', null, 'Application note'),
        h('textarea', {className:'standalone-input', value:note, maxLength:400, 'aria-label':'Application note',
          placeholder:'Tell the team why you’re a fit.', onChange:e=>setNote(e.target.value)}),
        h('div', {className:'job-bucks-actions'},
          h('button', {className:'primary', disabled:busy, onClick:()=>send('/jobs/apply',
            {jobId:job.id, note}, 'Application sent. Track it in My Work Desk.')}, 'Apply for job'))),
    job.mine ? h(HiringDesk, props) : h(Delivery, props),
    h(Review, props))
}
