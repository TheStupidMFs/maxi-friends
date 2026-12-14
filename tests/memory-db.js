import {DatabaseSync} from 'node:sqlite'
export function memory(){
 const db=new DatabaseSync(':memory:')
 return {db,prepare(sql){
  const bind=(...a)=>({bind,first:()=>db.prepare(sql).get(...a),all:()=>({results:db.prepare(sql).all(...a)}),
   run(){const r=db.prepare(sql).run(...a);return {meta:{...r,last_row_id:r.lastInsertRowid}}}})
  return bind()
 },batch(ops){db.exec('BEGIN');try{const r=ops.map(q=>q.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}}
}
