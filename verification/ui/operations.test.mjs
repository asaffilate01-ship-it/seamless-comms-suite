import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {recommend,validStop,covers,bookable} from "../../src/modules/dispatch/operations.ts";
import {reviewServices} from "../../src/modules/dispatch/service-review.ts";
import {desks} from "../../src/modules/dispatch/desks.ts";

const scope={tenant_id:"a",product_key:"one"};
const job={...scope,status:"unassigned",required_skills:["cold"],required_vehicle_types:["bike"],capacity_demand:"2"};
const driver={...scope,id:"d",name:"Sam",status:"available",skills:["cold"],capacity:3};
const vehicle={...scope,id:"v",status:"available",vehicle_type:"bike",capacity:2};
test("no first-agent fallback, no crossing tenant, product or job state",()=>{
 for(const change of [{tenant_id:"b"},{product_key:"two"},{status:"busy"},{status:"offline"},{skills:[]},{capacity:null},{capacity:1}]){
 assert.equal(recommend(job,[{...driver,...change}],[vehicle]),null);
 }
 for(const change of [{tenant_id:"b"},{product_key:"two"},{status:"assigned"},{vehicle_type:"car"},{capacity:1}]){
 assert.equal(recommend(job,[driver],[{...vehicle,...change}]),null);
 }
 for(const status of ["completed","failed","cancelled","assigned","offered"])assert.equal(recommend({...job,status},[driver],[vehicle]),null);
})
test("match smallest suitable capacity without mutating inputs or reserving optional vehicles",()=>{
 const pool=[driver,{...driver,id:"e",capacity:2}]
 assert.equal(recommend(job,pool,[vehicle]).agent.id,"e")
 assert.equal(pool[0].id,"d")
 assert.equal(recommend({...job,required_vehicle_types:[]},pool,[vehicle]).vehicle,null)
})
test("stops must have an address and bounded coordinates, including legitimate zero",()=>{
 const stop={address:"Depot",lat:"0",lng:"0"}
 assert(validStop(stop))
 for(const change of [{address:" "},{lat:"91"},{lng:"-181"},{lat:""},{lng:"NaN"}])assert(!validStop({...stop,...change}))
})
test("location-specific carrier accounts cannot quote an unspecified or different venue",()=>{
 const req={...scope,location_id:null},account={...scope,enabled:true,location_id:"venue"}
 assert(!covers(req,account))
 assert(!covers({...req,location_id:"elsewhere"},account))
 assert(covers({...req,location_id:"venue"},account))
 assert(covers(req,{...account,location_id:null}))
})
test("booking rechecks the account, tenant, request, provider, availability and expiry",()=>{
 const req={...scope,id:"r",location_id:null,status:"selected"},account={...scope,enabled:true,id:"a",provider_key:"p",location_id:null}
 const quote={tenant_id:"a",request_id:"r",provider_key:"p",provider_account_id:"a",available:true,expires_at:"2030-01-01T00:00:00Z"}
 const now=Date.parse("2027-01-01")
 assert(bookable(req,account,quote,now))
 for(const change of [{tenant_id:"b"},{available:false},{request_id:"x"},{provider_key:"wrong"},{provider_account_id:"x"},{expires_at:"invalid"},{expires_at:"2027-01-01"}])assert(!bookable(req,account,{...quote,...change},now))
 assert(!bookable(req,{...account,enabled:false},quote,now))
 assert(!bookable({...req,status:"booked"},account,quote,now))
})
test("directory covers real routes, preserves unavailable results and checks membership first",async()=>{
 const tree=readFileSync("src/routeTree.gen.ts","utf8");
 const calls=[];let role="viewer"
 const context={userId:"u",supabase:{from(){return{select(){return this},eq(){return this},maybeSingle(){return {data:{role}}}}},rpc(name,args){calls.push([name,args]);if(args._service==="omniqora.crm")throw Error("private");return {data:args._service==="omniqora.dispatch"}}}}
 await assert.rejects(reviewServices(context,"a"),/admin/i)
 assert.equal(calls.length,0)
 role="admin"
 const result=await reviewServices(context,"a")
 assert.equal(result.crm,null);assert.equal(result.dispatch,true);assert.equal(result.agent,false)
 for(const [,key,path] of desks){
 assert(tree.includes("fullPath: '/app/"+path+"'"),path)
 assert(calls.some(([name,args])=>name==="has_tenant_entitlement"&&args._tenant==="a"&&args._service==="omniqora."+key))
 }
})
