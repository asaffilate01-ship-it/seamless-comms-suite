import {test,expect} from "bun:test";
import {buildDishbeeDemandBaseline} from "../../src/modules/analytics/dishbee-demand-baseline";
const now=new Date("2026-12-12T12:00:00Z"),day=86400000,today=Date.parse("2026-12-12T00:00:00Z");
let n=0;
const make=(ms:number)=>({event_type:"dishbee.order.created",payload:{orderId:"aaaaaaaa-aaaa-4aaa-8aaa-"+String(++n).padStart(12,"0"),createdAt:new Date(ms).toISOString()}});
const complete=()=>Array.from({length:28},(_,i)=>Array.from({length:i%7+1},()=>make(today-(28-i)*day+3600000))).flat();
test("four positive historical observations per UTC weekday yield a seven-day recorded-event scenario",()=>{
 const rows=complete(),r=buildDishbeeDemandBaseline(rows,rows.length,30,now);
 expect(r.status).toBe("available");
 if(r.status!=="available")throw Error("unavailable");
 expect(r.historyStart).toBe("2026-11-14");expect(r.historyEnd).toBe("2026-12-11");
 expect(r.timezone).toBe("UTC");expect(r.sourceCoverage).toBe("not_independently_verified");
 expect(r.rows.map(x=>x.baseline)).toEqual([1,2,3,4,5,6,7]);
 expect(r.rows[0]).toEqual({date:"2026-12-12",observations:4,baseline:1,observedMin:1,observedMax:1});
 expect(r.rows[6]?.date).toBe("2026-12-18");
});
test("insufficient history, capped query and absent dates never imply zero demand",()=>{
 const rows=complete();
 expect(buildDishbeeDemandBaseline(rows,rows.length,7,now)).toEqual({status:"unavailable",reason:"period_too_short"});
 expect(buildDishbeeDemandBaseline(rows,rows.length+1,30,now)).toEqual({status:"unavailable",reason:"partial_or_unverified_rows"});
 expect(buildDishbeeDemandBaseline(rows,null,30,now)).toEqual({status:"unavailable",reason:"partial_or_unverified_rows"});
 const missing=rows.slice(1);
 expect(buildDishbeeDemandBaseline(missing,missing.length,30,now)).toEqual({status:"unavailable",reason:"missing_observed_days"});
});
test("duplicate identity, malformed/future timestamp and missing event type fail closed",()=>{
 const rows=complete();
 for(const invalid of [rows[0],{...rows[0],payload:{...rows[0].payload,orderId:rows[0].payload.orderId.toUpperCase()}},make(now.getTime()+1000),{event_type:"dishbee.order.created",payload:{orderId:make(today).payload.orderId,createdAt:"yesterday"}}]){
  expect(buildDishbeeDemandBaseline([...rows,invalid],rows.length+1,90,now)).toEqual({status:"unavailable",reason:"invalid_order_evidence"});
 }
 expect(buildDishbeeDemandBaseline([...rows,{}],rows.length+1,30,now)).toEqual({status:"unavailable",reason:"partial_or_unverified_rows"});
});
test("today and other valid non-window observations do not inflate the scenario",()=>{
 const rows=complete(),expanded=[...rows,make(today+3600000),make(today-29*day)];
 expect(buildDishbeeDemandBaseline(expanded,expanded.length,30,now)).toEqual(buildDishbeeDemandBaseline(rows,rows.length,30,now));
});
