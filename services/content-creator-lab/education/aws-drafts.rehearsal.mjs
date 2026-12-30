import {stage,prepare} from './aws-drafts.mjs'
import {gateway} from './gateway.mjs'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
const dir=process.argv[2], ids=new Set()
for(const org of ['skillfinch','unipathway','traindirekt']){
 const rows=readdirSync(dir).filter(f=>f.startsWith(org+'-')).map(f=>JSON.parse(readFileSync(dir+'/'+f)))
 const local=prepare(rows,org)
 for(const x of local){assert(!ids.has(x.id));ids.add(x.id)}
 const bad=structuredClone(rows);bad[0].draft.classes[0].content.reading='https://youtube.com'
 assert.throws(()=>prepare(bad,org));assert.throws(()=>prepare([...rows.slice(1),rows[1]],org))
 assert.throws(()=>prepare(rows,org==='skillfinch'?'unipathway':'skillfinch'))
 const db=new Map(),user='mock-author',token='test.'+Buffer.from(JSON.stringify({sub:user,aal:'aal2',exp:4102444800})).toString('base64url')+'.stub'
 const env={OQ_EDUCATION_SPACES:JSON.stringify({[org]:{enabled:true,space:'private-'+org,staff:[user],expires:'2099-01-01'}}),OQ_STUDIO_GRANTS:JSON.stringify({[user]:[org]}),OQ_AUTH_URL:'https://auth.invalid',SUPABASE_URL:'https://auth.invalid',SUPABASE_SERVICE_ROLE_KEY:'stub'}
 async function remote(url,opt){
   if(String(url).endsWith('/user'))return Response.json({id:user,factors:[{status:'verified',factor_type:'totp'}]})
   if(String(url).endsWith('is_platform_admin'))return Response.json(true)
   const {p_action:a,p_data:d,p_space:s}=JSON.parse(opt.body)
   assert.equal(s,'private-'+org)
   if(a==='list')return Response.json([...db.keys()].map(id=>({id})))
   if(a==='read')return Response.json(db.get(d.id))
   assert.equal(a,'save');assert(!db.has(d.id));assert.equal(d.revision,0)
   assert(!/"(answer|notes|markScheme|rubric)":/.test(JSON.stringify(d.learner)))
   db.set(d.id,{revision:1,draft:d.draft});return Response.json({id:d.id,revision:1})
 }
 const send=(url,o)=>gateway(new Request(url,o),env,remote)
 assert.equal((await stage(rows,org,token,send)).length,13)
 assert((await stage(rows,org,token,send)).every(r=>r.status.includes('prior')))
 db.get(rows[0].id).revision=2
 await assert.rejects(stage(rows,org,token,send),/differs/)
 assert.equal(db.size,13)
 console.log(org,db.size,'draft round trips, retry and conflict OK')
}
