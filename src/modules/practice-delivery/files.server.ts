import {createHash} from "node:crypto";
const allowed=new Set(["application/pdf","image/png","image/jpeg","text/csv"]);
export const PRACTICE_BUCKET="practice-client-documents";
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function cleanPracticeFileName(name:string){
 const clean=name.replace(/[\\/\x00-\x1f\x7f]/g,"_").trim();
 if(!clean||clean.length>240||clean==="."||clean==="..")throw new Error("Invalid file name");
 return clean;
}
export function validatePracticeUpload(base64:string,mimeType:string){
 if(!allowed.has(mimeType))throw new Error("Unsupported practice file type");
 if(base64.length>7_000_000||base64.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(base64))throw new Error("Invalid file encoding");
 const bytes=Buffer.from(base64,"base64");
 if(bytes.toString("base64")!==base64)throw new Error("Invalid file encoding");
 if(!bytes.length||bytes.length>5*1024*1024)throw new Error("Practice file must be between 1 byte and 5 MB");
 if(mimeType==="application/pdf"&&!bytes.subarray(0,5).equals(Buffer.from("%PDF-")))throw new Error("PDF signature mismatch");
 if(mimeType==="image/png"&&!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error("PNG signature mismatch");
 if(mimeType==="image/jpeg"&&!(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[bytes.length-2]===0xff&&bytes[bytes.length-1]===0xd9))throw new Error("JPEG signature mismatch");
 if(mimeType==="text/csv"){try{const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);if(text.includes("\u0000"))throw new Error();}catch{throw new Error("CSV must be valid UTF-8 text");}}
 return bytes;
}

type RequestScope={id:string;tenant_id:string;product_key:string;client_id:string};
type DocumentScope={id:string;tenant_id:string;product_key:string;subject_type:string;subject_id:string;status:string;current_version:number;title:string;metadata?:unknown};
type VersionScope={document_id:string;tenant_id:string;version:number;storage_ref:string;mime_type:string;size_bytes:number;checksum_sha256:string;metadata:unknown};

// Never trust record metadata or a client-provided storage key. Existing legacy
// uploads have an independent random UUID suffix; both formats are allowed.
export function resolvePracticeDownload(request:RequestScope,doc:DocumentScope,version:VersionScope){
 if(doc.tenant_id!==request.tenant_id||doc.product_key!==request.product_key||doc.subject_type!=="practice_document_request"||
 doc.subject_id!==request.id||doc.status!=="active"||version.document_id!==doc.id||version.tenant_id!==request.tenant_id||
 version.version!==doc.current_version||!allowed.has(version.mime_type)||!Number.isSafeInteger(version.size_bytes)||version.size_bytes<1||version.size_bytes>5242880||
 !/^[0-9a-f]{64}$/.test(version.checksum_sha256))throw new Error("Practice document scope mismatch");
 const md=version.metadata as {bucket?:unknown;storagePath?:unknown}|null;
 const prefix=[request.tenant_id,request.client_id,request.id].join("/")+"/";
 const path=md?.storagePath;
 if(md?.bucket!==PRACTICE_BUCKET||typeof path!=="string"||!path.startsWith(prefix)||!uuidPattern.test(path.slice(prefix.length))||version.storage_ref!==PRACTICE_BUCKET+":"+path)
 throw new Error("Practice document storage reference unavailable");
 return {path,fileName:cleanPracticeFileName(doc.title),mimeType:version.mime_type,sizeBytes:version.size_bytes};
}

// Stable within one deliberate upload attempt; not a client-chosen storage key.
// Bind the identity to the authenticated actor, scoped request and exact payload.
export function practiceUploadId(input:{requestId:string;actorId:string;attemptId:string;fileName:string;mimeType:string;checksum:string;response:string}){
 const hex=createHash("sha256").update(JSON.stringify([input.requestId,input.actorId,input.attemptId,input.fileName,input.mimeType,input.checksum,input.response])).digest("hex");
 return hex.slice(0,8)+"-"+hex.slice(8,12)+"-4"+hex.slice(13,16)+"-8"+hex.slice(17,20)+"-"+hex.slice(20,32);
}
export function practiceUploadChecksum(bytes:Uint8Array){return createHash("sha256").update(bytes).digest("hex");}
export function matchesPracticeUpload(bytes:Uint8Array,size:number,checksum:string){
 return bytes.length===size&&practiceUploadChecksum(bytes)===checksum;
}

// All files are validated before any storage write. The entire ordered
// payload participates in the batch ID, including the optional response note.
export function preparePracticeBatch(input:{requestId:string;actorId:string;attemptId:string;response:string;files:{fileName:string;mimeType:string;base64:string}[]}){
 if(input.files.length<2||input.files.length>5||input.files.reduce((s,f)=>s+f.base64.length,0)>7_000_100)throw new Error("Choose two to five files, up to 5 MB combined.");
 const prepared=input.files.map(f=>{const bytes=validatePracticeUpload(f.base64,f.mimeType);return {bytes,name:cleanPracticeFileName(f.fileName),mime_type:f.mimeType,size_bytes:bytes.length,checksum:practiceUploadChecksum(bytes)};});
 if(prepared.reduce((sum,f)=>sum+f.size_bytes,0)>5*1024*1024)throw new Error("The combined document size must not exceed 5 MB.");
 const digest=practiceUploadChecksum(Buffer.from(JSON.stringify(prepared.map(({bytes,...metadata})=>metadata))));
 const batchId=practiceUploadId({requestId:input.requestId,actorId:input.actorId,attemptId:input.attemptId,fileName:"batch",mimeType:"application/json",checksum:digest,response:input.response});
 const files=prepared.map((f,i)=>({...f,document_id:practiceUploadId({requestId:input.requestId,actorId:input.actorId,attemptId:batchId+":"+i,fileName:f.name,mimeType:f.mime_type,checksum:f.checksum,response:input.response})}));
 return {batchId,files,manifest:files.map(({bytes,...metadata})=>metadata)};
}
