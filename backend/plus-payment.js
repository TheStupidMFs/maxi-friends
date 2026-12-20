// The invoice can still say "paid" after a refund. Check the underlying charge.
export async function paidInFull(read,invoice,customer,cents,live,unavailable){
  if(invoice?.livemode!==live || invoice.customer!==customer || invoice.currency!=='usd' ||
    invoice.status!=='paid' || !(invoice.amount_paid>=cents) || !/^in_[a-zA-Z0-9]+$/.test(invoice.id))return false
  const list=await read('invoice_payments?invoice='+invoice.id+'&status=paid&expand[]=data.payment.payment_intent')
  if(list.has_more || list.data?.length!==1)unavailable()
  const entry=list.data[0], intent=entry.payment?.payment_intent
  if(entry.invoice!==invoice.id || entry.livemode!==live || entry.status!=='paid' ||
    !intent || intent.livemode!==live || intent.customer!==customer || intent.status!=='succeeded' ||
    !/^ch_[a-zA-Z0-9]+$/.test(intent.latest_charge))unavailable()
  const charge=await read('charges/'+intent.latest_charge)
  const valid=charge.livemode===live && charge.customer===customer && charge.payment_intent===intent.id &&
    charge.id===intent.latest_charge && charge.paid===true && charge.captured===true && charge.refunded===false &&
    charge.currency==='usd' && charge.amount_captured>=cents && charge.amount_refunded<charge.amount_captured
  if(!valid||charge.disputed!==true)return valid&&charge.disputed===false
  // A won dispute can still leave charge.disputed set. Only cleared cases restore access.
  const cases=await read('disputes?charge='+charge.id+'&limit=100')
  return cases.has_more===false && Array.isArray(cases.data) && cases.data.length>0 &&
    cases.data.every(d=>d.livemode===live && d.charge===charge.id && d.payment_intent===intent.id &&
      d.currency==='usd' && ['won','prevented','warning_closed'].includes(d.status))
}

