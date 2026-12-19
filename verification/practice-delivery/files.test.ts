import {describe,expect,test} from "bun:test";
import {validatePracticeUpload,resolvePracticeDownload,cleanPracticeFileName,PRACTICE_BUCKET} from "../../src/modules/practice-delivery/files.server";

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
