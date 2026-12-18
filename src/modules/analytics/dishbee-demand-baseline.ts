/**
 * Descriptive planning scenario from the last four observed values for each UTC weekday.
 * Not a calibrated forecast, a demand guarantee, or a claim of source completeness.
 */
type Row=Record<string,unknown>;
const object=(v:unknown):Row=>v&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const dayMs=86400000;
const dateKey=(ms:number)=>new Date(ms).toISOString().slice(0,10);
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const timestamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
const unavailable=(reason:"period_too_short"|"partial_or_unverified_rows"|"invalid_order_evidence"|"missing_observed_days")=>({status:"unavailable" as const,reason});
export function buildDishbeeDemandBaseline(input:unknown,matchedCount:unknown,days:number,now:Date){
 const instant=now.getTime();
 if(!Number.isFinite(instant)||!Number.isInteger(days)||days<30||days>90)return unavailable("period_too_short");
 if(!Array.isArray(input)||input.length>5000||!Number.isSafeInteger(matchedCount)||matchedCount!==input.length)return unavailable("partial_or_unverified_rows");
 const today=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
 const start=today-28*dayMs, counts=new Map<string,number>(),ids=new Set<string>();
 for(const raw of input){
  const row=object(raw);
  if(typeof row["event_type"]!=="string")return unavailable("partial_or_unverified_rows");
  if(row["event_type"]!=="dishbee.order.created")continue;
  const payload=object(row["payload"]),id=payload["orderId"],createdAt=payload["createdAt"];
  if(typeof id!=="string"||!uuid.test(id)||ids.has(id.toLowerCase())||typeof createdAt!=="string"||!timestamp.test(createdAt))return unavailable("invalid_order_evidence");
  ids.add(id.toLowerCase());
  const when=Date.parse(createdAt);
  if(!Number.isFinite(when)||when>instant)return unavailable("invalid_order_evidence");
  if(when<start||when>=today)continue;
  const key=dateKey(when);
  counts.set(key,(counts.get(key)??0)+1);
 }
 // Never infer zero trading from an absent date; even positive observations are
 // only recorded events, not independent evidence of full source delivery.
 if(counts.size!==28)return unavailable("missing_observed_days");
 const rows=Array.from({length:7},(_,i)=>{
  const target=today+i*dayMs;
  const observations=Array.from({length:4},(_,j)=>counts.get(dateKey(target-(j+1)*7*dayMs))??0);
  return {date:dateKey(target),observations:4,baseline:Math.round(observations.reduce((a,b)=>a+b,0)/4),observedMin:Math.min(...observations),observedMax:Math.max(...observations)};
 });
 return {status:"available" as const,method:"four_weekday_mean" as const,timezone:"UTC" as const,historyStart:dateKey(start),historyEnd:dateKey(today-dayMs),sourceCoverage:"not_independently_verified" as const,rows};
}
