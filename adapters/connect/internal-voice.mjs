// Omniqora internal training inbox. No provider imports, external dispatch or mutations.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export function catalogue(manifests,registry){
 const aliases={motoresq:'all-road-aid',unipathways:'unipathway','courier-broker':'courier-connect'}
 const entries=new Map()
 for(const m of manifests){
  const factory=aliases[m.product]??m.product
  assert(!entries.has(factory))
  entries.set(factory,{factory,connect:m.product,label:m.name,
   mode:m.product==='nafsi'?'private':m.receiptOnly?'receipt-only':'review'})
 }
 for(const p of registry.products)if(!entries.has(p.productKey))
  entries.set(p.productKey,{factory:p.productKey,connect:null,label:p.displayName,mode:'discovery'})
 return [...entries.values()]
}

export function inbox(products,path=':memory:'){
 const db=new DatabaseSync(path)
 db.exec(`CREATE TABLE IF NOT EXISTS voice_lab (
   event_id TEXT PRIMARY KEY, product TEXT, payload TEXT, status TEXT, received INTEGER)`)
 const bindings=new Map(products.map(p=>[p.factory,p]))
 const lookup=db.prepare('SELECT * FROM voice_lab WHERE event_id=?')
 function accept(binding,event){
  const entry=bindings.get(binding)
  assert(entry && entry.mode!=='private' && entry.connect)
  assert.deepEqual(Object.keys(event).sort(),['caseId','kind','market','product','scope','version'])
  assert.equal(binding,event.product)
  assert.equal(event.scope,'internal-lab/'+binding)
  assert.match(event.caseId,/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/)
  assert(Number.isSafeInteger(event.version)&&event.version>0)
  assert(['PK','GB'].includes(event.market))
  const limited=entry.mode==='receipt-only'
  assert(limited?event.kind==='connection.check':['resolved','callback','escalated'].includes(event.kind))
  const key=[binding,event.caseId,event.version].join('/')
  const payload=JSON.stringify(event,Object.keys(event).sort())
  const status=limited?'checked':event.kind==='resolved'?'closed':'staff-review'
  const result=db.prepare('INSERT OR IGNORE INTO voice_lab VALUES(?,?,?,?,?)').run(key,binding,payload,status,Date.now())
  const prior=lookup.get(key)
  assert.equal(prior.payload,payload,'Conflicting internal event')
  return {key,status:prior.status,duplicate:!result.changes,external:false}
 }
 function list(binding){
  assert(bindings.has(binding))
  return db.prepare('SELECT payload,status FROM voice_lab WHERE product=? ORDER BY rowid DESC LIMIT 100').all(binding)
   .map(x=>({...JSON.parse(x.payload),status:x.status}))
 }
 return {accept,list,close:()=>db.close()}
}

// Run from the Omniqora checkout to regenerate the staff desk catalogue.
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {CONNECT_PRODUCT_MANIFESTS}=await import('../../src/modules/connect/product-manifests.ts')
 const registry=JSON.parse(readFileSync(new URL('../../src/modules/control-plane/portfolio-factory-registry.json',import.meta.url)))
 const rows=catalogue(CONNECT_PRODUCT_MANIFESTS,registry)
 assert.equal(rows.filter(r=>r.connect).length,CONNECT_PRODUCT_MANIFESTS.length)
 for(const p of registry.products)assert(rows.some(r=>r.factory===p.productKey))
 console.log(JSON.stringify(rows,null,2))
}
