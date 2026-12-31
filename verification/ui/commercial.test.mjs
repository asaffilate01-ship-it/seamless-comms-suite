import { test } from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {launchInventory} from '../../src/modules/connectors/launch.ts'
import {workspacePath} from '../../src/components/app/return-path.ts'

const read=path=>readFileSync(path,'utf8')
test("public tour and native workspace share every route and five translations",()=>{
 const pages=JSON.parse(read('native/workspace/pages.json'))
 const workflows=JSON.parse(read('native/workspace/workflows.json'))
 assert.equal(new Set(workflows.map(x=>x.path)).size,8)
 for(const item of workflows){
  assert(pages.some(x=>x[2]===item.path))
  assert.equal(workspacePath(item.path),item.path)
  for(const lang of ['en','de','fr','tr','ar']){
   assert(item.labels[lang])
   assert.equal(item.steps[lang].length,3)
  }
 }
 for(const file of ['src/components/promo/WorkflowTour.tsx','native/workspace/App.js'])assert.match(read(file),/workflows.json/)
 assert.doesNotMatch(read('src/routes/__root.tsx'),/SiteGate/)
 assert.doesNotMatch(read('src/lib/promo-content.ts')+read('src/lib/pricing-content.ts'),/request access|request pilot access|Zugang anfordern|Demander un accès|Erişim talep et|اطلب الوصول/i)
})
function fixture(role){
 const queries=[]
 const db={from(t){
  if(t==='tenant_members')return {select(){return this},eq(){return this},maybeSingle:()=>({data:{role}})}
  return {select(fields,options){
   queries.push([fields,options])
   return {eq(k,v){queries.at(-1).push(k,v);return t==='tenant_products'?{count:2}:t==='connector_health_checks'?{count:0,error:{code:'42P01'}}:{count:0}}}
  }}
 }}
 return {queries,context:{userId:'user',supabase:db}}
}
test("viewer cannot run launch checks",async()=>{
 const {queries,context}=fixture('viewer')
 await assert.rejects(launchInventory(context,'a'),/admin/i)
 assert.equal(queries.length,0)
})
test("only tenant-scoped HEAD counts and unavailable results remain distinct from zero",async()=>{
 const {queries,context}=fixture('owner')
 const rows=await launchInventory(context,'a')
 assert.equal(queries.length,10)
 for(const q of queries)assert.deepEqual(q,['tenant_id',{count:'exact',head:true},'tenant_id','a'])
 assert.equal(rows[0].count,2)
 assert.equal(rows[1].count,0)
 assert.equal(rows.find(x=>x.label==='Connector checks').count,null)
})

test("public products use the inbox and workspace, never tenant provisioning",()=>{
 const catalogue=JSON.parse(read('native/workspace/workflows.json'))
 const routes=Object.fromEntries(catalogue.map(p=>[p.labels.en,p.path]))
 assert.equal(routes.Connect,'/app/inbox')
 assert.equal(routes.One,'/app')
 assert.equal(routes.Buzz,'/app/creative-studio')
 assert.equal(routes.Growth,'/app/growth')
 assert(!Object.values(routes).includes('/app/tenant-factory'))
 for(const product of catalogue) for(const lang of ['en','de','tr','ar','fr']){
   assert.equal(product.labels[lang],product.labels.en)
   assert(product.description[lang].trim())
 }
})
