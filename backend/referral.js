// A referral is an introduction, never a balance in money or a discount.
const referralBucks=1000
const installed=new WeakSet()
export async function referralSchema(db){
 if(installed.has(db))return
 await db.batch([
  "mf_desk(owner INTEGER PRIMARY KEY,code TEXT UNIQUE,settings TEXT DEFAULT '{}',version INTEGER DEFAULT 0)",
  'mf_member_refs(member INTEGER PRIMARY KEY,sponsor INTEGER NOT NULL,joined INTEGER,invoice TEXT UNIQUE,CHECK(member<>sponsor))',
  'mf_invites(owner INTEGER PRIMARY KEY,code TEXT UNIQUE,source INTEGER,created INTEGER)',
  'shift_ledger(owner INTEGER,entry TEXT,amount INTEGER,day TEXT,created INTEGER,PRIMARY KEY(owner,entry))'
 ].map(s=>db.prepare('CREATE TABLE IF NOT EXISTS '+s)))
 await db.prepare('CREATE INDEX IF NOT EXISTS mf_ref_owners ON mf_member_refs(sponsor)').run()
 installed.add(db)
}
export async function reward(db,member,invoice,eligible){
 await referralSchema(db)
 const ref=await db.prepare(`SELECT r.sponsor,e.wallet_address,e.status
   FROM mf_member_refs r LEFT JOIN employees e ON e.id=r.sponsor
   WHERE r.member=? AND r.invoice IS NULL`).bind(member).first()
 if(!ref)return
 // Check the inviter again at settlement. A verification outage must leave
 // the invoice retryable, while a confirmed free account consumes its turn.
 const credit=ref.status==='ACTIVE' && !!ref.wallet_address &&
   await eligible(ref.sponsor,ref.wallet_address)===true
 const now=Date.now()
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
 // Both statements require a still-unclaimed first invoice in one D1 batch.
 // A duplicate webhook after the sponsor upgrades cannot backfill a reward.
 const pending=`member=? AND sponsor=? AND invoice IS NULL
   AND NOT EXISTS(SELECT 1 FROM mf_member_refs WHERE invoice=?)`
 const ops=[]
 if(credit)ops.push(db.prepare(`INSERT OR IGNORE INTO shift_ledger(owner,entry,amount,day,created)
   SELECT sponsor,'referral/'||member,?,?,? FROM mf_member_refs WHERE ${pending}
   AND EXISTS(SELECT 1 FROM employees WHERE id=sponsor AND status='ACTIVE' AND wallet_address=?)`)
   .bind(referralBucks,day,now,member,ref.sponsor,invoice,ref.wallet_address))
 ops.push(db.prepare(`UPDATE mf_member_refs SET invoice=? WHERE ${pending}`)
   .bind(invoice,member,ref.sponsor,invoice))
 await db.batch(ops)
}
