export const practiceProducts=["omniqora","omniqora-accounts","taxcenda"] as const;
export const humanStatus=(status:string)=>status.replaceAll("_"," ").replace(/^./,s=>s.toUpperCase());
export function practiceMoney(minor:number,currency:string){
 try{const fmt=new Intl.NumberFormat("en-GB",{style:"currency",currency});return fmt.format(minor/10**(fmt.resolvedOptions().maximumFractionDigits??2));}catch{return "Amount unavailable";}
}
export function practiceDate(value:string|null|undefined){
 if(!value)return "Not set";
 const date=new Date(value);return Number.isNaN(date.getTime())?"Not set":new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"UTC"}).format(date);
}
export function canRespond(role:string|undefined,status:string){return ["client_owner","client_contributor"].includes(role??"")&&["outstanding","rejected"].includes(status);}
export function proposalOpen(status:string,validUntil:string|null,now=Date.now()){return status==="issued"&&(!validUntil||new Date(validUntil).getTime()>now);}
export function requestReviewActions(status:string):("accepted"|"rejected"|"waived")[]{
 return status==="submitted"?["accepted","rejected","waived"]:["outstanding","rejected"].includes(status)?["waived"]:[];
}
