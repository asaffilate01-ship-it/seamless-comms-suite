-- Portable snapshot for curriculum development. No learner data or publication.
create table source_register(
 name text primary key, area text not null, url text not null, action text not null,
 permissions text not null default 'unverified' check(permissions='unverified'),
 ai_ingestion integer default 0 not null check(ai_ingestion=0));
create table reference_entry(
 org text not null, kind text not null, source_path text not null, source_key text not null,
 title text not null, area text not null, duration text not null,
 primary key(org,source_path,source_key));
create table programme(
 id text primary key, title text not null, edition text not null,
 academic_scope text not null, language text not null, provenance text not null,
 status text not null default 'private_draft' check(status='private_draft'));
create table destination(
 programme_id text references programme(id), org text not null,
 status text not null default 'pending_review' check(status='pending_review'), primary key(programme_id,org));
create table module(
 id text primary key, title text not null, edition text not null);
create table programme_module(
 programme_id text references programme(id), seq integer check(seq>0),
 module_id text not null references module(id), primary key(programme_id,seq));
create table lesson(
 id text primary key, module_id text not null references module(id), seq integer not null,
 title text not null, objective text not null, minutes integer not null check(minutes between 6 and 240),
 unique(module_id,seq));
create table material(
 lesson_id text references lesson(id), kind text not null,
 audience text not null check(audience in ('practice','staff')),
 body text not null, primary key(lesson_id,kind,audience),
 check(audience='staff' or kind in ('explanation','workedExample','activity','lab','quiz','homework','revision','reading','slides')));
create table practice_item(
 lesson_id text primary key references lesson(id), prompt text not null, options_json text not null,
 correct_index integer not null check(correct_index between 0 and 2), rationale text not null);
create table timetable(
 programme_id text references programme(id), plan text not null, session_no integer not null,
 day_no integer not null check(day_no>0), start_minute integer not null check(start_minute between 0 and 1439),
 minutes integer not null check(minutes>0 and minutes+start_minute<=1440),
 lesson_id text references lesson(id), focus text not null,
 primary key(programme_id,plan,session_no));
create table review_task(
 programme_id text references programme(id), gate text not null, owner_role text not null,
 state text not null default 'pending' check(state='pending'), primary key(programme_id,gate));
create view workload as select programme_id,plan,count(*) as sessions,sum(minutes) as planned_minutes,
 sum(case when lesson_id is null then 0 else 1 end) as mapped_sessions from timetable group by programme_id,plan;
