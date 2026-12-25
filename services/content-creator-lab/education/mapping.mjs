// Private, read-only compiler. No decision or receipt is ever generated here.
import {candidates} from "../delivery/preflight.mjs";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export function stageMapping({central,inbox,org,studioTenant}){
 const matches=candidates(central,inbox,studioTenant,org);
 if(matches.length!==1)throw Error("Expected one unambiguous mapping");
 const {source,sourceRevision,destination,destinationRevision,event}=matches[0];
 const fingerprint=inbox.find(d=>d.event_id===event).fingerprint;
 const schema=org==="aviation"?"oq_aviation_inbox":"oq_inbox";
 // candidates validates all interpolated IDs, institutions, hashes and revisions.
 return `do $review$
begin
 perform pg_catalog.pg_advisory_xact_lock(7218901,pg_catalog.hashtext('${org}'));
 if not exists(select 1 from ${schema}.drafts where event_id='${event}' and institution='${org}'
    and course='${destination}' and revision=${destinationRevision} and state='pending_local_review'
    and encode(sha256(convert_to(payload::text,'UTF8')),'hex')='${fingerprint}')
 or exists(select 1 from ${schema}.drafts where course='${source}' or (event_id<>'${event}' and
    (course='${destination}' or encode(sha256(convert_to(payload::text,'UTF8')),'hex')='${fingerprint}')))
 then raise exception 'Stale or ambiguous mapping'; end if;
 insert into ${schema}.identity_review(old_event,old_course,old_revision,source_course,source_revision,fingerprint)
 values('${event}','${destination}',${destinationRevision},'${source}',${sourceRevision},'${fingerprint}')
 on conflict(old_event) do nothing;
 if not exists(select 1 from ${schema}.identity_review where old_event='${event}' and old_course='${destination}'
    and old_revision=${destinationRevision} and source_course='${source}' and source_revision=${sourceRevision}
    and fingerprint='${fingerprint}' and withdrawn_at is null and decision is null)
 then raise exception 'Prior mapping differs or already decided'; end if;
end $review$;`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(stageMapping(JSON.parse(readFileSync(0,"utf8"))))}
 catch{console.error("Mapping cannot be staged. Check current private exports.");process.exitCode=1}
}
