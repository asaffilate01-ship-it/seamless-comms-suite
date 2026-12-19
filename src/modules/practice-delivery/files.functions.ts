import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {cleanPracticeFileName,PRACTICE_BUCKET,resolvePracticeDownload,validatePracticeUpload,practiceUploadId,practiceUploadChecksum,matchesPracticeUpload,preparePracticeBatch} from "@/modules/practice-delivery/files.server";

const uuid=z.string().uuid();
const bucket=PRACTICE_BUCKET;
const unavailable="Practice document unavailable";

async function getRequest(db:any,id:string){
 const {data,error}=await db.from("practice_document_requests").select("id,tenant_id,product_key,client_id,status").eq("id",id).maybeSingle();
 if(error||!data)throw new Error("Practice request unavailable");
 return data;
}
async function getLink(db:any,id:string,request:any){
 const {data,error}=await db.from("practice_request_documents").select("id,tenant_id,request_id,document_id,status,created_at").eq("id",id).eq("request_id",request.id).eq("tenant_id",request.tenant_id).maybeSingle();
 if(error||!data)throw new Error(unavailable);
 return data;
}
async function fileMetadata(admin:any,request:any,link:any){
 const {data:doc,error:docError}=await admin.from("document_records").select("id,tenant_id,product_key,subject_type,subject_id,status,current_version,title").eq("id",link.document_id).eq("tenant_id",request.tenant_id).eq("product_key",request.product_key).eq("subject_type","practice_document_request").eq("subject_id",request.id).maybeSingle();
 if(docError||!doc)throw new Error(unavailable);
 const {data:version,error:versionError}=await admin.from("document_versions").select("document_id,tenant_id,version,storage_ref,mime_type,size_bytes,checksum_sha256,metadata").eq("document_id",doc.id).eq("tenant_id",request.tenant_id).eq("version",doc.current_version).maybeSingle();
 if(versionError||!version)throw new Error(unavailable);
 return resolvePracticeDownload(request,doc,version);
}
async function privateBucket(admin:any){
 const result=await admin.storage.getBucket(bucket);
 if(result.error||!result.data||result.data.public)throw new Error("Private practice storage is not commissioned");
}

export const listPracticeRequestDocuments=createServerFn({method:"POST"}).middleware([requireSupabaseAuth])
.inputValidator((i:{requestId:string})=>z.object({requestId:uuid}).parse(i)).handler(async({context,data})=>{
 const db=context.supabase as any;
 const request=await getRequest(db,data.requestId);
 const {data:rows,error}=await db.from("practice_request_documents").select("id,tenant_id,request_id,document_id,status,created_at").eq("request_id",request.id).eq("tenant_id",request.tenant_id).order("created_at",{ascending:false}).limit(100);
 if(error)throw new Error(unavailable);
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");const admin=supabaseAdmin as any;
 let commissioned=false;try{await privateBucket(admin);commissioned=true;}catch{/* Metadata does not make an uncommissioned object downloadable. */}
 const result=await Promise.all(((rows??[]) as any[]).map(async(link:any)=>{
  try{if(!commissioned)throw new Error(unavailable);const info=await fileMetadata(admin,request,link);return{id:link.id,status:link.status,createdAt:link.created_at,fileName:info.fileName,sizeBytes:info.sizeBytes,available:true};}
  catch{return{id:link.id,status:link.status,createdAt:link.created_at,fileName:"Unavailable document",sizeBytes:null,available:false};}
 }));
 await getRequest(db,request.id);
 return result;
});

const upload=z.object({
 requestId:uuid,attemptId:uuid,fileName:z.string().min(1).max(240),mimeType:z.enum(["application/pdf","image/png","image/jpeg","text/csv"]),
 base64:z.string().min(4).max(7_100_000),response:z.string().max(10000).default("")
});
export const uploadPracticeRequestDocument=createServerFn({method:"POST"}).middleware([requireSupabaseAuth])
.inputValidator((i:z.input<typeof upload>)=>upload.parse(i)).handler(async({context,data})=>{
 const db=context.supabase as any;
 const request=await getRequest(db,data.requestId);
 const {data:portal,error:portalError}=await db.from("practice_client_portal_access").select("portal_role,status").eq("tenant_id",request.tenant_id).eq("product_key",request.product_key).eq("client_id",request.client_id).eq("user_id",context.userId).eq("status","active").maybeSingle();
 const {data:membership,error:membershipError}=await db.from("customer_portal_users").select("status").eq("tenant_id",request.tenant_id).eq("product_key",request.product_key).eq("user_id",context.userId).eq("status","active").maybeSingle();
 if(portalError||membershipError||!membership||!portal||!["client_owner","client_contributor"].includes(portal.portal_role))throw new Error("Client portal upload access required");
 const bytes=validatePracticeUpload(data.base64,data.mimeType),safeName=cleanPracticeFileName(data.fileName);
 const checksum=practiceUploadChecksum(bytes);
 const documentId=practiceUploadId({requestId:request.id,actorId:context.userId,attemptId:data.attemptId,fileName:safeName,mimeType:data.mimeType,checksum,response:data.response});
 const storagePath=[request.tenant_id,request.client_id,request.id,documentId].join("/");
 const open=["outstanding","rejected"].includes(request.status);
 // A closed request may only recover its already-visible exact upload receipt.
 // Do not write storage on a closed request, even if a caller supplies an ID.
 if(!open){
  const {data:existing,error}=await db.from("practice_request_documents").select("id").eq("tenant_id",request.tenant_id).eq("request_id",request.id).eq("document_id",documentId).maybeSingle();
  if(error||!existing)throw new Error("Open practice request required");
 }
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");const admin=supabaseAdmin as any;
 await privateBucket(admin);
 const storage=admin.storage.from(bucket);
 let written=false;
 if(open){try{const result=await storage.upload(storagePath,bytes,{contentType:data.mimeType,upsert:false});written=!result.error;}catch{/* Reconcile an uncertain storage response by checking exact bytes. */}}
 if(!written){
  const existing=await storage.download(storagePath);
  if(existing.error||!existing.data||existing.data.size!==bytes.length||existing.data.type!==data.mimeType||
   !matchesPracticeUpload(new Uint8Array(await existing.data.arrayBuffer()),bytes.length,checksum))
   throw new Error("Practice file upload could not be confirmed. Refresh the request before retrying.");
 }
 const parameters={_request:request.id,_actor:context.userId,_document:documentId,_name:safeName,_mime:data.mimeType,_size:bytes.length,_sha:checksum,_response:data.response};
 // Retrying a lost response uses the same ID, scoped key, bytes and SQL receipt.
 // Never overwrite or delete an object when the outcome may be ambiguous.
 for(let n=0;n<2;n++){try{const result=await admin.rpc("practice_commit_portal_document",parameters);if(!result.error&&result.data===documentId)return{documentId,fileName:safeName};}catch{/* Retry same immutable operation. */}}
 throw new Error("Document submission could not be confirmed. Refresh before retrying; contact the practice if it is not listed.");
});

export const getPracticeRequestDocumentDownload=createServerFn({method:"POST"}).middleware([requireSupabaseAuth])
.inputValidator((i:{requestId:string;linkId:string})=>z.object({requestId:uuid,linkId:uuid}).parse(i)).handler(async({context,data})=>{
 const db=context.supabase as any,request=await getRequest(db,data.requestId);
 const link=await getLink(db,data.linkId,request);
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");const admin=supabaseAdmin as any;
 const info=await fileMetadata(admin,request,link);
 await privateBucket(admin);
 // Recheck user-visible link and request before creating a short-lived URL.
 await getRequest(db,request.id);await getLink(db,data.linkId,request);
 const signed=await admin.storage.from(bucket).createSignedUrl(info.path,60,{download:info.fileName});
 if(signed.error||!signed.data?.signedUrl)throw new Error(unavailable);
 return{url:signed.data.signedUrl,fileName:info.fileName};
});

const batchUpload=z.object({requestId:uuid,attemptId:uuid,response:z.string().max(10000).default(""),
 files:z.array(z.object({fileName:z.string().min(1).max(240),mimeType:z.enum(["application/pdf","image/png","image/jpeg","text/csv"]),base64:z.string().min(4).max(7_000_000)})).min(2).max(5)
}).refine(v=>v.files.reduce((sum,f)=>sum+f.base64.length,0)<=7_000_100,"Combined upload exceeds 5 MB");
export const uploadPracticeRequestBatch=createServerFn({method:"POST"}).middleware([requireSupabaseAuth])
.inputValidator((i:z.input<typeof batchUpload>)=>batchUpload.parse(i)).handler(async({context,data})=>{
 const db=context.supabase as any,request=await getRequest(db,data.requestId);
 const prepared=preparePracticeBatch({requestId:request.id,actorId:context.userId,attemptId:data.attemptId,response:data.response,files:data.files});
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server"),admin=supabaseAdmin as any;
 const params={_request:request.id,_actor:context.userId,_batch:prepared.batchId,_files:prepared.manifest,_response:data.response};
 // Fail closed before storing any bytes if 0012 is missing, membership was
 // revoked, request closed, or this is not the exact prior receipt.
 const preflight=await admin.rpc("practice_preflight_portal_batch",params);
 if(preflight.error||!["open","existing"].includes(preflight.data))throw new Error("Batch upload is unavailable. Check request access and database commissioning.");
 await privateBucket(admin);const storage=admin.storage.from(bucket);
 for(const file of prepared.files){
  const path=[request.tenant_id,request.client_id,request.id,file.document_id].join("/");
  let written=false;
  if(preflight.data==="open"){try{const result=await storage.upload(path,file.bytes,{contentType:file.mime_type,upsert:false});written=!result.error;}catch{/* Recover only exact bytes. */}}
  if(!written){
   const existing=await storage.download(path);
   if(existing.error||!existing.data||existing.data.size!==file.size_bytes||existing.data.type!==file.mime_type||
    !matchesPracticeUpload(new Uint8Array(await existing.data.arrayBuffer()),file.size_bytes,file.checksum))
    throw new Error("The complete document set could not be confirmed. Complete document set could not be confirmed. Refresh request status before retrying. Refresh before retrying.");
  }
 }
 const expected=prepared.files.map(f=>f.document_id);
 for(let n=0;n<2;n++){try{const result=await admin.rpc("practice_commit_portal_batch",params);
  if(!result.error&&["committed","existing"].includes(result.data?.status)&&JSON.stringify(result.data.documentIds)===JSON.stringify(expected))return {documentIds:expected,recovered:result.data.status==="existing"};
 }catch{/* Never overwrite or delete an uncertain object. */}}
 throw new Error("The document set could not be confirmed. Refresh request status before retrying.");
});
