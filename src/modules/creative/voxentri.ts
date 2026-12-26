// Shared brief adapter only. Media and approvals belong to the receiving studio.
export const languages=["English (UK)","English (US)","German","Arabic","Urdu","Punjabi (Shahmukhi)","Punjabi (Gurmukhi)","Hindi","Turkish","French","Spanish","Italian","Portuguese","Dutch","Polish"] as const
export const uses=["lesson","advert"] as const
export type BriefRow={id:string;tenant_id:string;status:string;objective:string;audience:string;message:string;offer:string|null;call_to_action:string|null}
function field(s:unknown,max:number,required=true){
 if(typeof s!=="string"||s.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s)||required&&!s.trim())throw Error("Review the brief fields and shorten the combined objective and message to 1,500 characters.")
 return s.trim()
}
export function makeVideoBrief(row:BriefRow,tenant:string,kind:typeof uses[number],locale:string,second:string){
 if(!row||row.tenant_id!==tenant||row.status!=="ready"||!uses.includes(kind)||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(row.id))throw Error("Select a ready brief from the active workspace.")
 const selected=[locale,...(second?[second]:[])]
 if(new Set(selected).size!==selected.length||selected.some(l=>!languages.some(x=>x===l)))throw Error("Choose distinct supported languages.")
 const lesson=kind==="lesson"
 const goal=field(row.objective,1000)
 const title=goal.length<=120?goal:(lesson?"Learning video":"Campaign video")+" · "+row.id.slice(0,8)
 const objective=field(goal+"\n"+field(row.message,1500),1500)
 return {format:"voxentri.connect-brief.v1",source:lesson?"omniqora.learn":"omniqora.ads",requestId:row.id,title,objective,
 audience:field(row.audience,1000),offer:lesson?"":field(row.offer??"",1500,false),cta:lesson?"":field(row.call_to_action??"",500,false),
 kind:"Video advert",style:lesson?"2D cartoon":"Realistic humans",genre:lesson?"Educational explainer":"Product demonstration",mood:lesson?"Clear and supportive":"Warm and conversational",
 formats:lesson?["Video · custom duration"]:["Reel / TikTok / Short · 30s","YouTube · 16:9 · 30s"],languages:selected}
}
