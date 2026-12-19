import {describe,expect,test} from "bun:test";
import {validatePracticeUpload,resolvePracticeDownload,cleanPracticeFileName,PRACTICE_BUCKET,practiceUploadId,practiceUploadChecksum,matchesPracticeUpload,preparePracticeBatch} from "../../src/modules/practice-delivery/files.server";

describe("Practice portal file validation",()=>{
 test("accepts a minimal PDF signature",()=>{
  const bytes=Buffer.concat([Buffer.from("%PDF-1.4\n"),Buffer.from("fixture")]);
  expect(validatePracticeUpload(bytes.toString("base64"),"application/pdf").length).toBe(bytes.length);
 });
 test("rejects spoofed file signatures",()=>{
  expect(()=>validatePracticeUpload(Buffer.from("not-a-pdf").toString("base64"),"application/pdf")).toThrow("PDF signature mismatch");
 });
 test("rejects unsupported MIME types",()=>{
  expect(()=>validatePracticeUpload(Buffer.from("abc").toString("base64"),"application/zip")).toThrow("Unsupported practice file type");
 });
});

const scope={id:"10000000-0000-4000-8000-000000000001",tenant_id:"10000000-0000-4000-8000-000000000002",client_id:"10000000-0000-4000-8000-000000000003",product_key:"omniqora"};
const doc={id:"10000000-0000-4000-8000-000000000004",tenant_id:scope.tenant_id,product_key:scope.product_key,subject_type:"practice_document_request",subject_id:scope.id,status:"active",current_version:2,title:"Records.pdf",metadata:{storagePath:"untrusted"}};
const path=[scope.tenant_id,scope.client_id,scope.id,"10000000-0000-4000-8000-000000000005"].join("/");
const version={document_id:doc.id,tenant_id:scope.tenant_id,version:2,storage_ref:PRACTICE_BUCKET+":"+path,mime_type:"application/pdf",size_bytes:1024,checksum_sha256:"a".repeat(64),metadata:{bucket:PRACTICE_BUCKET,storagePath:path}};
test("sign only current scoped version metadata, including legacy UUID storage suffix",()=>{
 expect(resolvePracticeDownload(scope,doc,version)).toEqual({path,fileName:"Records.pdf",mimeType:"application/pdf",sizeBytes:1024});
});
test("reject corrupt or cross-scope attachment records",()=>{
 for(const change of [{subject_id:"different"},{tenant_id:"different"},{product_key:"taxcenda"},{status:"deleted"},{current_version:3}])expect(()=>resolvePracticeDownload(scope,{...doc,...change},version)).toThrow();
 for(const change of [{storage_ref:"bad"},{tenant_id:"other"},{document_id:"different"},{metadata:{bucket:"public",storagePath:path}},{metadata:{bucket:PRACTICE_BUCKET,storagePath:path+"/../escape"}},{checksum_sha256:"bad"},{size_bytes:0}])expect(()=>resolvePracticeDownload(scope,doc,{...version,...change})).toThrow();
});
test("reject noncanonical base64 and non-text CSV, sanitize filenames",()=>{
 expect(()=>validatePracticeUpload("!!!!","text/csv")).toThrow("Invalid file encoding");
 expect(()=>validatePracticeUpload(Buffer.from([0]).toString("base64"),"text/csv")).toThrow("CSV must be valid UTF-8 text");
 expect(cleanPracticeFileName("a/b\\c\n.pdf")).toBe("a_b_c_.pdf");
});

test("stable scoped attempt IDs and byte recovery refuse changed inputs",()=>{
 const bytes=Buffer.from("%PDF-1.4 fixture");
 const checksum=practiceUploadChecksum(bytes);
 const input={requestId:scope.id,actorId:"actor-a",attemptId:"attempt-a",fileName:"Records.pdf",mimeType:"application/pdf",checksum,response:"December"};
 const first=practiceUploadId(input);
 expect(first).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-8[a-f0-9]{3}-[a-f0-9]{12}$/);
 expect(practiceUploadId({...input})).toBe(first);
 for(const changed of [{actorId:"actor-b"},{requestId:"other"},{attemptId:"new"},{fileName:"other.pdf"},{response:"Other"},{checksum:"b".repeat(64)}])expect(practiceUploadId({...input,...changed})).not.toBe(first);
 expect(matchesPracticeUpload(bytes,bytes.length,checksum)).toBe(true);
 expect(matchesPracticeUpload(Buffer.from("different content"),bytes.length,checksum)).toBe(false);
 expect(matchesPracticeUpload(bytes,bytes.length+1,checksum)).toBe(false);
});

test("batch identity binds the complete ordered manifest and note",()=>{
 const pdf={fileName:"Records.pdf",mimeType:"application/pdf",base64:Buffer.from("%PDF-1.4 fixture").toString("base64")};
 const csv={fileName:"Transactions.csv",mimeType:"text/csv",base64:Buffer.from("date,value\n").toString("base64")};
 const input={requestId:scope.id,actorId:"actor-a",attemptId:"attempt-a",response:"December",files:[pdf,csv]};
 const first=preparePracticeBatch(input);
 expect(first.manifest).toHaveLength(2);
 expect(first.files[0].document_id).not.toBe(first.files[1].document_id);
 expect(preparePracticeBatch({...input}).manifest).toEqual(first.manifest);
 for(const changed of [{actorId:"actor-b"},{response:"Other"},{files:[csv,pdf]},{files:[pdf,{...csv,fileName:"Other.csv"}]}])expect(preparePracticeBatch({...input,...changed}).batchId).not.toBe(first.batchId);
 expect(()=>preparePracticeBatch({...input,files:[pdf]})).toThrow();
 expect(()=>preparePracticeBatch({...input,files:[pdf,{...pdf,base64:csv.base64}]})).toThrow("PDF signature mismatch");
 const large={...csv,base64:Buffer.alloc(3*1024*1024,65).toString("base64")};
 expect(()=>preparePracticeBatch({...input,files:[large,large]})).toThrow();
});
