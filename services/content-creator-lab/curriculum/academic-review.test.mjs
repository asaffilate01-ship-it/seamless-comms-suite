import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import assert from 'node:assert/strict'
import {academicReview,digest,inventory} from './academic-review.mjs'
test('academic control lifecycle',()=>{
 const db=new DatabaseSync(':memory:'),api=academicReview(db)
 const m={org:'skillfinch',tenant:'demo',course:'fa',edition:'2026-27',source:digest('guide'),bundle:digest('package'),rows:['outcome','assessment','delivery','access','rights'].map(kind=>({kind,id:kind,sourceRef:'guide p.12',lesson:'session 12',prompt:'Calculate allowance',keyHash:digest('model answer')}))}
 const baseline={source:m.source,ids:m.rows.map(r=>r.id),kinds:Object.fromEntries(m.rows.map(r=>[r.id,r.kind]))}
 const roles={author:'one',reviewer:'two',moderator:'three',approver:'four'}
 const [w,r,t,p]=Object.entries(roles).map(([role,id])=>({role,id,org:m.org,tenant:m.tenant,human:true,mfa:true}))
 const no=assert.throws
 no(()=>api.register(m,baseline,{...roles,reviewer:w.id}))
 no(()=>inventory({...m,rows:m.rows.slice(1)},baseline))
 no(()=>inventory({...m,rows:[m.rows[0],...m.rows.slice(0,4)]},baseline))
 let fingerprint=api.register(m,baseline,roles)
 no(()=>api.register(m,baseline,roles))
 for (const bad of [{tenant:'foreign'},{org:'foreign'},{human:false},{mfa:false},{role:'author'}])no(()=>api.status(m,{...r,...bad}))
 let revision=0
 function act(actor,id,action,key='model answer'){
  const c={fingerprint,id,action,key,request:'change-'+revision,revision,evidence:'reperformed entries',reference:'sheet 1 line 7'}
  assert.equal(api.record(m,actor,c),revision+1)
  assert.equal(api.record(m,actor,c),revision+1)
  no(()=>api.record(m,actor,{...c,evidence:'new evidence'}))
  no(()=>api.record(m,actor,{...c,request:'other'}))
  revision++
 }
 no(()=>act(w,'outcome','blind'));no(()=>act(p,'edition','approve'));no(()=>api.history(m,r))
 for(const {id} of m.rows){
  no(()=>act(r,id,'compare'));act(r,id,'blind');no(()=>act(r,id,'compare','wrong answer'));act(r,id,'compare')
  no(()=>act(r,id,'accept'));act(t,id,'accept')
 }
 const release=()=>api.requireApproved(m,p,'package',fingerprint)
 no(release);act(p,'edition','approve');assert.equal(release(),16)
 no(()=>api.requireApproved(m,p,'mutated',fingerprint));no(()=>api.requireApproved(m,p,'package',digest('other')))
 act(p,'edition','revoke');no(release);no(()=>act(p,'edition','approve'))
 assert.equal(api.history(m,t).length,17)
 m.edition='revision2';revision=0;fingerprint=api.register(m,baseline,roles)
 act(t,'assessment','reject');no(()=>act(r,'outcome','blind'));no(release)
 db.close()
})
