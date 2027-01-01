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
   assert(!['connector_health_checks','education_institutions','bi_powerbi_connections','whatsapp_channels'].includes(t))
   queries.push([fields,options])
   return {eq(k,v){queries.at(-1).push(k,v);return t==='tenant_products'?{count:2}:t==='bi_powerbi_runs'?{count:0,error:{code:'42P01'}}:{count:0}}}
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
 assert.equal(queries.length,15)
 for(const q of queries)assert.deepEqual(q,['tenant_id',{count:'exact',head:true},'tenant_id','a'])
 for(const {path} of rows)assert(read('src/routeTree.gen.ts').includes("'"+path+"'"),path)
 assert.equal(rows[0].count,2)
 assert.equal(rows[1].count,0)
 assert.equal(rows.find(x=>x.label==='Analytics runs').count,null)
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

test("public service descriptions do not name implementation suppliers",()=>{
 const privateTerms=/\b(?:WhatsApp|Aida|Instagram|Facebook|Telegram|WATI|HubRise|Deliverect|Twilio|Stripe|Supabase|Lovable|Haccora|TaxNuvia|Aramco|OpenAI|Anthropic|webhooks?|RLS)\b|واتساب|إنستغرام/i
 for(const f of ["src/components/marketing/Guide.tsx","src/components/promo/PublicSearch.tsx","src/components/marketing/nav.tsx","native/workspace/workflows.json","src/lib/capabilities-content.ts","src/lib/promo-content.ts","src/lib/pricing-content.ts","src/routes/workflow-packs.tsx","src/routes/platform.tsx","src/routes/features.tsx","src/routes/compliance.tsx"]){
   assert(!privateTerms.test(read(f)),f)
 }
 const translations=read('src/lib/translations.ts').replaceAll('whatsapp: "WhatsApp Live"','')
 assert(!privateTerms.test(translations))
})

import { reviewOrders, inQueue } from '../../src/modules/connectors/service-review.ts'
test("only open conversations qualify for the two assignment queues",()=>{
 const open={status:"open",assignee:null}
 assert(inQueue(open,"unassigned","a"))
 assert(!inQueue(open,"mine","a"))
 assert(inQueue({...open,assignee:"a"},"mine","a"))
 assert(!inQueue({...open,assignee:"b"},"mine","a"))
 assert(!inQueue({...open,status:"closed"},"unassigned","a"))
 assert(inQueue({...open,status:"closed"},"all","a"))
})
test("order review groups full channel references and holds cancellations in any sequence",()=>{
 const h={source:"hubrise",order:{id:"h",location_id:"A",channel:"X",ref:"123",status:"new"}}
 const d={source:"deliverect",order:{_id:"d",location:"B",channelLink:"Y",channelOrderId:"123",status:100}}
 const review=items=>reviewOrders(items,{location:"A",channel:"X"},{location:"B",channel:"Y"})
 for(const rows of [[h,h,d],[d,h,h]])assert.deepEqual(review(rows),{references:1,conflicts:1,repeats:2,holds:1})
 for(const patch of [{channelLink:"Z"},{location:"A"},{status:99},{channelOrderId:null,channelOrderDisplayId:"123"}])
   assert.throws(()=>review([h,{...d,order:{...d.order,...patch}}]))
 assert.throws(()=>review(Array(101).fill(h)))
 assert.throws(()=>review([{source:"unknown",order:h.order}]))
})

test("public guide destinations exist and lookup stays on the public catalogue",()=>{
 const routes=read("src/routeTree.gen.ts")
 for(const path of ["/features","/platform","/compliance","/workflow-packs","/pricing","/auth","/agb","/impressum","/datenschutz","/cookies"]){
   assert(routes.includes("fullPath: '"+path+"'"),path)
 }
 const lookup=read("src/components/promo/PublicSearch.tsx")
 assert.match(lookup,/workspace\/workflows\.json/)
 assert.doesNotMatch(lookup,/workspace\/pages\.json|portfolio-factory-registry|\/landlord|\/app\//)
 const home=read("src/routes/index.tsx")
 for(const id of ["screens","access","faq"]) assert(home.includes('id="'+id+'"'),id)
 const pricing=read("src/components/promo/pricing-section.tsx")
 for(const id of ["modules","quote-summary","pricing"]) assert(pricing.includes('id="'+id+'"'),id)
})
