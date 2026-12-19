// A referral is an introduction, never a balance in money or a discount.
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
export async function reward(db,member,invoice){
 await referralSchema(db)
 const now=Date.now()
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
 await db.batch([
  db.prepare(`UPDATE mf_member_refs SET invoice=? WHERE member=? AND invoice IS NULL
    AND EXISTS(SELECT 1 FROM employees WHERE id=sponsor AND status='ACTIVE')`).bind(invoice,member),
  db.prepare(`INSERT OR IGNORE INTO shift_ledger(owner,entry,amount,day,created)
    SELECT sponsor,'referral/'||member,50,?,? FROM mf_member_refs WHERE member=? AND invoice=?`).bind(day,now,member,invoice)
 ])
}
