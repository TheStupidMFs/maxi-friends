export function mockMail(t){
  const sent=[]
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    sent.push({url,key:init.headers['Idempotency-Key'],...JSON.parse(init.body)})
    return Response.json({id:'mock'})
  })
  const env={RESEND_API_KEY:'mock',NOTIFICATION_FROM:'Maxi Friends <alerts@example.com>',
    MANAGER_EMAIL:'desk@example.com',SUPPORT_REPLY_TO:'support@example.com',LOGIN_FROM:'login@example.com'}
  return {sent,env}
}
