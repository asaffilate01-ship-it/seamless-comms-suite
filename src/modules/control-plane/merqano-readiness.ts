export type MerqanoFactoryReadinessInput={
 productStatus?:string|null;connectionStatus?:string|null;externalTenantId?:string|null;baseUrl?:string|null;lastVerifiedAt?:string|null;
 services:Record<string,{status:string;enabled:boolean}>;domain?:{verificationStatus:string;sslStatus:string}|null;
};
export type MerqanoFactoryReadiness={ready:boolean;score:number;checks:Array<{key:string;ok:boolean;required:boolean;detail:string}>};
export function validMerqanoId(value:unknown):value is string {
 return typeof value==="string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) && value!=="00000000-0000-0000-0000-000000000000";
}
export function httpsOrigin(value:unknown):string|null {
 if(typeof value!=="string" || value.trim()!==value || /[\u0000-\u0020\u007f]/.test(value))return null;
 try {const u=new URL(value);return u.protocol==="https:" && !u.username && !u.password && u.pathname==="/" && !u.search && !u.hash ? u.origin : null;}catch{return null;}
}
export function freshMerqanoVerification(value:unknown,now=Date.now()) {
 if(typeof value!=="string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value))return false;
 const age=now-Date.parse(value);
 return Number.isFinite(age) && age>=0 && age<24*60*60*1000;
}
export function evaluateMerqanoFactoryReadiness(x:MerqanoFactoryReadinessInput):MerqanoFactoryReadiness{
 const checks=[
 {key:"product",ok:x.productStatus==="active",required:true,detail:"Merqano tenant product must be active."},
 {key:"connection",ok:x.connectionStatus==="connected"&&validMerqanoId(x.externalTenantId),required:true,detail:"Verified external Merqano workspace UUID required."},
 {key:"endpoint",ok:Boolean(httpsOrigin(x.baseUrl)),required:true,detail:"Deployment-approved HTTPS Merqano origin required."},
 {key:"freshness",ok:freshMerqanoVerification(x.lastVerifiedAt),required:true,detail:"Control-plane handshake must have been verified within the past 24 hours."},
 {key:"ai",ok:x.services["merqano.omniqora-ai"]?.enabled===true,required:false,detail:"Omniqora AI is optional but recommended."},
 {key:"marktpass",ok:x.services["merqano.marktpass"]?.enabled===true,required:false,detail:"MarktPass entitlement required when compliance gating is enabled."},
 {key:"domain",ok:!x.domain||(x.domain.verificationStatus==="verified"&&x.domain.sslStatus==="active"),required:Boolean(x.domain),detail:"Configured primary domain must have verified DNS and active SSL."},
 ];
 const required=checks.filter(c=>c.required);const score=Math.round(100*required.filter(c=>c.ok).length/Math.max(required.length,1));
 return{ready:required.every(c=>c.ok),score,checks};
}
