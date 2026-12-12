/** Bounded operational-event summary. Never treat events as settled sales. */
type Row=Record<string,unknown>;
const object=(value:unknown):Row=>value&&typeof value==="object"&&!Array.isArray(value)?value as Row:{};
const countValue=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
const amountValue=countValue;
const knownCurrency=(value:unknown):value is string=>{
  if(typeof value!=="string"||!/^[A-Z]{3}$/.test(value))return false;
  try{return Intl.supportedValuesOf("currency").includes(value);}catch{return false;}
};
const orderId=(value:unknown):value is string=>typeof value==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const cancelTypes=new Set(["dishbee.order.status.cancelled","dishbee.order.status.canceled"]);
const completionTypes=new Set(["dishbee.order.status.ready","dishbee.order.status.fulfilled","dishbee.order.status.completed"]);
export function summariseDishbeeEvents(input:unknown,matchedCount:unknown){
  const events=Array.isArray(input)?input:[];
  const complete=Array.isArray(input)&&countValue(matchedCount)&&matchedCount===events.length&&events.every(event=>typeof object(event)["event_type"]==="string");
  const sources=new Map<string,{orders:number;revenueMinor:number}>();
  const identities=new Set<string>(),currencies=new Set<string>();
  let created=0,cancelled=0,ready=0,total=0,validMoney=true;
  for(const raw of events){
    const event=object(raw),type=event["event_type"],payload=object(event["payload"]);
    if(cancelTypes.has(String(type)))cancelled++;
    if(completionTypes.has(String(type)))ready++;
    if(type!=="dishbee.order.created")continue;
    created++;
    const source=typeof payload["source"]==="string"&&payload["source"].trim()&&payload["source"].length<=160?payload["source"].trim():"unattributed";
    const channel=sources.get(source)??{orders:0,revenueMinor:0};
    channel.orders++;sources.set(source,channel);
    const currency=payload["currency"],id=payload["orderId"];
    if(knownCurrency(currency))currencies.add(currency);else validMoney=false;
    if(!orderId(id)||identities.has(id))validMoney=false;else identities.add(id);
    const minor=payload["totalMinor"],legacy=payload["totalPence"];
    // Historical pence-labelled amounts without explicit GBP are not evidence of currency.
    const amount=minor===undefined&&currency==="GBP"?legacy:minor;
    if(!amountValue(amount)||(minor!==undefined&&legacy!==undefined&&(!amountValue(legacy)||legacy!==minor))||
       (legacy!==undefined&&minor===undefined&&currency!=="GBP")||!Number.isSafeInteger(total+amount)||!Number.isSafeInteger(channel.revenueMinor+amount)){
      validMoney=false;continue;
    }
    total+=amount;channel.revenueMinor+=amount;
  }
  const currencyScope=currencies.size>1?"mixed":complete&&created>0&&validMoney&&currencies.size===1?"single":"unknown";
  const moneyAvailable=currencyScope==="single";
  const currency=moneyAvailable?[...currencies][0]:null;
  const sourceRows=[...sources].map(([source,value])=>({source,orders:value.orders,revenueMinor:moneyAvailable?value.revenueMinor:null})).sort((a,b)=>b.orders-a.orders||a.source.localeCompare(b.source));
  const recommendations:string[]=[];
  if(!complete)recommendations.push("Only a bounded or unverified event subset was retrieved; check the source coverage before making business decisions.");
  if(complete&&!created)recommendations.push("No Dishbee order creation events were recorded in the retrieved period.");
  if(cancelled)recommendations.push("Review the recorded order cancellation events against matched order cohorts before assessing cancellation rates.");
  if(created&&!moneyAvailable)recommendations.push("Sales amounts require complete retrieved order-event coverage, distinct order identities and explicit consistent currency and integer amount evidence.");
  const dataNote=(complete?"All "+events.length+" matched operational event rows were retrieved.":"Retrieved "+events.length+" operational event rows; matching count "+(countValue(matchedCount)?matchedCount:"unavailable")+". Coverage is partial or unverified.")+
    " Counts are events, not reconciled order cohorts. Source delivery coverage is not independently verified. Payment settlement and accounting records remain authoritative.";
  return {currency,currencyScope,coverage:complete?"matched_rows_retrieved":"partial_or_unverified",observedEventCount:events.length,matchedEventCount:countValue(matchedCount)?matchedCount:null,
    metrics:{orders:created,recordedRevenueMinor:moneyAvailable?total:null,averageOrderMinor:moneyAvailable?Math.round(total/created):null,cancelledOrders:cancelled,cancellationRate:null,readyOrCompletedEvents:ready,busiestHour:null},
    sources:sourceRows,recommendations,dataNote};
}
