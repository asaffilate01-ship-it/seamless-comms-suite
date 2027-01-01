import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {catalogue,inbox} from './internal-voice.mjs'
import {CONNECT_PRODUCT_MANIFESTS as manifests} from '../../src/modules/connect/product-manifests.ts'
const registry=JSON.parse(readFileSync(new URL('../../src/modules/control-plane/portfolio-factory-registry.json',import.meta.url)))
const products=catalogue(manifests,registry)
test('every Connect manifest and Factory key is represented without enabling delivery',()=>{
 for(const row of registry.products)assert(products.some(p=>p.factory===row.productKey))
 for(const m of manifests)assert.equal(products.filter(p=>p.connect===m.product).length,1)
 assert.equal(products.find(p=>p.factory==='all-road-aid').connect,'motoresq')
 assert.equal(products.find(p=>p.factory==='unipathway').connect,'unipathways')
})
test('internal receipt policy, privacy and retries',()=>{
 const lab=inbox(products)
 try{
  for(const p of products){
   const e={product:p.factory,scope:'internal-lab/'+p.factory,kind:'callback',caseId:randomUUID(),market:'PK',version:4}
   const submit=()=>lab.accept(p.factory,e)
   if(!p.connect||p.mode==='private'){assert.throws(submit);continue}
   if(p.mode==='receipt-only'){assert.throws(submit);e.kind='connection.check'}
   assert.throws(()=>lab.accept(p.factory,{...e,transcript:'redacted'}))
   assert.equal(submit().external,false)
   assert.equal(submit().duplicate,true)
   assert.equal(lab.list(p.factory).length,1)
   assert.throws(()=>lab.accept(p.factory,{...e,market:'GB'}))
  }
 }finally{lab.close()}
})
