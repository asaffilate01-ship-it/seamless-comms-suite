# Receipt reconciliation

Use a restricted read-only connection. Confirm the tenant UUID and the destination independently. Export each result as a JSON array in a private temporary directory. Use the corresponding isolated schema for Aviation. Delete snapshots after review. These queries omit course text and credentials.

## Studio
```sql
select s.tenant_id,s.institution,v.course,v.revision,e.event_id,coalesce(e.reviewer<>v.author,false) independent,exists(select 1 from course_studio.receipts a join course_studio.delivery d on d.space=s.id and d.subject=a.recipient and d.enabled where a.event_id=e.event_id) acknowledged,encode(sha256(convert_to((v.staff->'learner')::text,'UTF8')),'hex') fingerprint from course_studio.spaces s join course_studio.revisions v on v.space=s.id left join course_studio.releases e on e.space=v.space and e.course=v.course and e.revision=v.revision where s.enabled and s.tenant_id=(select id from public.tenants where slug='itech-education');
```
## One receiving database
```sql
select institution,course,revision,event_id,state,encode(sha256(convert_to(payload::text,'UTF8')),'hex') fingerprint from oq_inbox.drafts;
```

Run `node education/reconcile.mjs central.json inbox.json TENANT_UUID INSTITUTION` from the lab. An empty inbox still requires a review of unmatched releases. A matching payload alone cannot authorise replay. For differing identifiers, retain the source and inbox records and obtain an independently documented mapping before attempting any reissue. No command here updates either system.
