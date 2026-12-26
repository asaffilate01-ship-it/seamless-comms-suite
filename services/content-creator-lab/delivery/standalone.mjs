import fs from "node:fs";
import JSZip from "jszip";
import {pack} from "../curriculum/pilots.mjs";
import {schools} from "../web/course.js";
import {createRequire} from "node:module";
import {join,dirname} from "node:path";
import {reviewPack} from "./review-pack.mjs";
import {institutions} from "../education/connector.mjs";
const resolve=createRequire(import.meta.url).resolve;
const zipDir=dirname(resolve("jszip/package.json"));
const pakoDir=dirname(resolve("pako/package.json",{paths:[zipDir]}));
const folder=process.argv[2];
if(!folder)throw Error("Supply a new output directory");
fs.mkdirSync(folder,{mode:0o700});
const bytes=await reviewPack(institutions),z=await JSZip.loadAsync(bytes,{checkCRC32:true});
const rows=JSON.parse(await z.file("Review.json").async("string")),index=[];
for(const review of rows){
 const {institution:org,programme:id}=review,c=pack(id,org),root=org+'/'+id+'/';
 const html=await z.file(root+"Classroom.html").async('string'),lessons=JSON.parse(html.split('const data=')[1].split(',el=s=>')[0]);
 if(lessons.length!==review.lessons||review.learnerRelease!==false)throw Error(id);
 index.push({org,id,title:c.title,name:schools[org],lang:c.language,root,lessons:lessons.map(x=>x.title),slides:lessons.reduce((n,x)=>n+x.slides.length,0),changes:review.proposedActivities,review});
}
const script=fs.readFileSync(zipDir+'/dist/jszip.min.js','utf8');
const licences=fs.readFileSync(zipDir+'/LICENSE.markdown','utf8').split('GPL version 3')[0]+fs.readFileSync(pakoDir+'/LICENSE','utf8');
const html=fs.readFileSync(new URL('./start.template',import.meta.url),'utf8').replace('/*LIBRARY*/',()=> '/*'+licences+'*/\n'+script).replace('/*INDEX*/',()=>JSON.stringify(index).replaceAll('<','\\u003c')).replace('ARCHIVE_BYTES',()=>bytes.toString('base64'));
for(const [name,data] of [["Omniqora-Teaching-Packs.zip",bytes],["Start.html",html]])
 fs.writeFileSync(join(folder,name),data,{flag:"wx",mode:0o600});
