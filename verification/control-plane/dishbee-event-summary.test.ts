import {test,expect} from "bun:test";
import {summariseDishbeeEvents} from "../../src/modules/analytics/dishbee-event-summary";
const id=(n:number)=>"aaaaaaaa-aaaa-4aaa-8aaa-"+String(n).padStart(12,"0");
const order=(n:number,payload:Record<string,unknown>)=>({event_type:"dishbee.order.created",payload:{orderId:id(n),source:"web",...payload}});
test("only complete retrieved rows with explicit currency and integer amounts support money",()=>{
 const result=summariseDishbeeEvents([order(1,{currency:"PKR",totalMinor:1250}),order(2,{currency:"PKR",totalMinor:750,source:"till"})],2);
 expect(result.currencyScope).toBe("single");expect(result.currency).toBe("PKR");
 expect(result.metrics.recordedRevenueMinor).toBe(2000);expect(result.metrics.averageOrderMinor).toBe(1000);
 expect(result.sources.map(row=>row.revenueMinor)).toEqual([750,1250]);
 expect(result.metrics.cancellationRate).toBeNull();
});
test("legacy unlabelled pence, malformed amounts, duplicate identity and mixed currencies withhold monetary totals",()=>{
 for(const events of [[order(1,{totalPence:900})],[order(1,{currency:"GBP",totalMinor:"900"})],[order(1,{currency:"GBP",totalMinor:-1})],[order(1,{currency:"GBP",totalMinor:10,totalPence:11})],[order(1,{currency:"GBP",totalMinor:1}),order(1,{currency:"GBP",totalMinor:2})],[order(1,{currency:"GBP",totalMinor:1}),order(2,{currency:"PKR",totalMinor:2})]]){
  const result=summariseDishbeeEvents(events,events.length);
  expect(result.metrics.orders).toBe(events.length);expect(result.metrics.recordedRevenueMinor).toBeNull();
  expect(result.metrics.averageOrderMinor).toBeNull();expect(result.sources.every(row=>row.revenueMinor===null)).toBe(true);
 }
 expect(summariseDishbeeEvents([order(1,{currency:"GBP",totalPence:900})],1).metrics.recordedRevenueMinor).toBe(900);
});
test("partial, empty or unverified event sets never present aggregate revenue as complete",()=>{
 const row=order(1,{currency:"GBP",totalMinor:0});
 expect(summariseDishbeeEvents([row],1).metrics.recordedRevenueMinor).toBe(0);
 for(const count of [2,null,5001]){const result=summariseDishbeeEvents([row],count);expect(result.coverage).toBe("partial_or_unverified");expect(result.metrics.recordedRevenueMinor).toBeNull();}
 expect(summariseDishbeeEvents([],0).metrics.recordedRevenueMinor).toBeNull();
});
test("counts exact operational types and preserves unattributed channel rather than guessing",()=>{
 const result=summariseDishbeeEvents([order(1,{source:null,totalPence:1}),{event_type:"dishbee.order.status.cancelled"},{event_type:"campaign.cancelled"},{event_type:"dishbee.order.status.ready"},{event_type:"support.completed"}],5);
 expect(result.metrics.cancelledOrders).toBe(1);expect(result.metrics.readyOrCompletedEvents).toBe(1);
 expect(result.sources[0]?.source).toBe("unattributed");expect(result.metrics.cancellationRate).toBeNull();expect(result.metrics.busiestHour).toBeNull();
});
