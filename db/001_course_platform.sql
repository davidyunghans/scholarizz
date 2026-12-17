-- Run in the Supabase SQL editor as the project database owner.
create extension if not exists pgcrypto;
create table if not exists public.sz_courses (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 title text not null, object_path text not null unique, file_size bigint not null,
 state text not null default 'uploading', created_at timestamptz not null default now()
);
create table if not exists public.sz_jobs (
 id uuid primary key default gen_random_uuid(), course_id uuid not null references public.sz_courses(id) on delete cascade,
 job_key text not null, stage text not null, payload jsonb not null default '{}', output jsonb,
 state text not null default 'queued', attempts int not null default 0, available_at timestamptz not null default now(),
 lease_token uuid, lease_until timestamptz, error text, created_at timestamptz not null default now(),
 unique(course_id,job_key)
);
create index if not exists sz_jobs_ready on public.sz_jobs(state,available_at);
create table if not exists public.sz_learning (
 course_id uuid not null references public.sz_courses(id) on delete cascade, section_key text not null,
 attempts int not null default 0, correct int not null default 0, updated_at timestamptz not null default now(),
 primary key(course_id,section_key)
);
create table if not exists public.sz_events (
 id bigint generated always as identity primary key, course_id uuid references public.sz_courses(id) on delete cascade,
 kind text not null, detail jsonb not null default '{}', created_at timestamptz not null default now()
);
-- Public educational metadata only. Never store uploads, identities, or student text here.
create table if not exists public.sz_knowledge (
 topic_hash text primary key, evidence jsonb not null, expires_at timestamptz not null
);
alter table public.sz_courses enable row level security;
alter table public.sz_jobs enable row level security;
alter table public.sz_learning enable row level security;
alter table public.sz_events enable row level security;
alter table public.sz_knowledge enable row level security;
revoke all on public.sz_courses,public.sz_jobs,public.sz_learning,public.sz_events,public.sz_knowledge from anon,authenticated;
grant all on public.sz_courses,public.sz_jobs,public.sz_learning,public.sz_events,public.sz_knowledge to service_role;
grant usage,select on sequence public.sz_events_id_seq to service_role;

create or replace function public.sz_start(p_course uuid,p_owner uuid) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update sz_courses set state='queued' where id=p_course and owner_id=p_owner and state='uploading';
 if not found then return false; end if;
 insert into sz_jobs(course_id,job_key,stage) values(p_course,'extract:0','extract') on conflict do nothing;
 return true;
end $$;

create or replace function public.sz_claim() returns setof public.sz_jobs
language plpgsql security definer set search_path=public,pg_temp as $$
declare j sz_jobs;
begin
 -- Expired final attempts need an explicit retry by the owner.
 update sz_jobs set state='failed',error='Worker lease expired after final attempt',lease_token=null
 where state='running' and lease_until<now() and attempts>=4;
 update sz_courses c set state='failed' where state in ('queued','running')
 and exists(select 1 from sz_jobs x where x.course_id=c.id and x.state='failed');
 select * into j from sz_jobs where attempts<4 and
 ((state='queued' and available_at<=now()) or (state='running' and lease_until<now()))
 and exists(select 1 from sz_courses c where c.id=course_id and c.state in ('queued','running'))
 order by available_at,created_at for update skip locked limit 1;
 if not found then return; end if;
 update sz_jobs set state='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '6 minutes'
 where id=j.id returning * into j;
 update sz_courses set state='running' where id=j.course_id;
 return next j;
end $$;

create or replace function public.sz_complete(p_job uuid,p_token uuid,p_output jsonb,p_children jsonb) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare j sz_jobs; child jsonb;
begin
 select * into j from sz_jobs where id=p_job and state='running' and lease_token=p_token and lease_until>now() for update;
 if not found then return false; end if;
 if not exists(select 1 from sz_courses where id=j.course_id and state in ('queued','running')) then return false; end if;
 update sz_jobs set state='complete',output=p_output,lease_token=null,lease_until=null,error=null where id=p_job;
 for child in select * from jsonb_array_elements(p_children) loop
 insert into sz_jobs(course_id,job_key,stage,payload) values(j.course_id,child->>'key',child->>'stage',coalesce(child->'payload','{}')) on conflict(course_id,job_key) do nothing;
 end loop;
 insert into sz_events(course_id,kind,detail) values(j.course_id,'stage_complete',jsonb_build_object('stage',j.stage,'job',j.id));
 if not exists(select 1 from sz_jobs where course_id=j.course_id and state in ('queued','running','failed')) then
 update sz_courses set state='complete' where id=j.course_id and state in ('queued','running');
 end if;
 return true;
end $$;

create or replace function public.sz_fail(p_job uuid,p_token uuid,p_error text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare j sz_jobs;
begin
 update sz_jobs set state=case when attempts>=4 then 'failed' else 'queued' end,
 available_at=now()+make_interval(secs=>least(300, power(2,attempts)::int*10)),
 error=left(p_error,300),lease_token=null,lease_until=null
 where id=p_job and state='running' and lease_token=p_token returning * into j;
 if found and j.state='failed' then update sz_courses set state='failed' where id=j.course_id and state in ('queued','running'); end if;
end $$;

create or replace function public.sz_control(p_course uuid,p_owner uuid,p_action text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform 1 from sz_courses where id=p_course and owner_id=p_owner for update;
 if not found then return false; end if;
 if p_action='pause' then
 update sz_courses set state='paused' where id=p_course and state in ('queued','running');
 if not found then return false; end if;
 update sz_jobs set state='queued',lease_token=null,lease_until=null,attempts=greatest(0,attempts-1) where course_id=p_course and state='running';
 elsif p_action='resume' then
 update sz_courses set state='queued' where id=p_course and state in ('paused','failed');
 if not found then return false; end if;
 update sz_jobs set state='queued',attempts=0,error=null,available_at=now() where course_id=p_course and state='failed';
 elsif p_action='cancel' then
 update sz_courses set state='cancelled' where id=p_course and state not in ('complete','cancelled');
 if not found then return false; end if;
 update sz_jobs set state='cancelled',lease_token=null,lease_until=null where course_id=p_course and state in ('queued','running','failed');
 else return false;
 end if;
 return true;
end $$;

revoke all on function public.sz_start(uuid,uuid),public.sz_claim(),public.sz_complete(uuid,uuid,jsonb,jsonb),public.sz_fail(uuid,uuid,text),public.sz_control(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.sz_start(uuid,uuid),public.sz_claim(),public.sz_complete(uuid,uuid,jsonb,jsonb),public.sz_fail(uuid,uuid,text),public.sz_control(uuid,uuid,text) to service_role;

-- Private bucket. Set your project's global upload limit high enough for your intended files.
insert into storage.buckets(id,name,public,file_size_limit)
values('scholarizz-private','scholarizz-private',false,209715200)
on conflict(id) do nothing;

-- Reconcile courses whose final jobs committed concurrently.
create or replace function public.sz_reconcile() returns void
language sql security definer set search_path=public,pg_temp as $$
 update sz_courses c set state='complete' where c.state in ('queued','running')
 and exists(select 1 from sz_jobs j where j.course_id=c.id)
 and not exists(select 1 from sz_jobs j where j.course_id=c.id and j.state<>'complete');
$$;
create or replace function public.sz_practice(p_course uuid,p_owner uuid,p_section text,p_correct boolean) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from sz_courses where id=p_course and owner_id=p_owner) then return false; end if;
 if not exists(select 1 from sz_jobs where course_id=p_course and job_key=p_section and stage='lesson' and state='complete') then return false; end if;
 insert into sz_learning(course_id,section_key,attempts,correct) values(p_course,p_section,1,case when p_correct then 1 else 0 end)
 on conflict(course_id,section_key) do update set attempts=sz_learning.attempts+1,
 correct=sz_learning.correct+excluded.correct,updated_at=now();
 return true;
end $$;
revoke all on function public.sz_reconcile(),public.sz_practice(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.sz_reconcile(),public.sz_practice(uuid,uuid,text,boolean) to service_role;
create table if not exists public.sz_usage (
 owner_id uuid not null references auth.users(id) on delete cascade, day date not null default current_date,
 requests int not null default 0, primary key(owner_id,day)
);
alter table public.sz_usage enable row level security;
revoke all on public.sz_usage from anon,authenticated;
grant all on public.sz_usage to service_role;
create or replace function public.sz_take_request(p_owner uuid,p_limit int) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare n int;
begin
 insert into sz_usage(owner_id,day,requests) values(p_owner,current_date,1)
 on conflict(owner_id,day) do update set requests=sz_usage.requests+1
 where sz_usage.requests<p_limit returning requests into n;
 return n is not null;
end $$;
revoke all on function public.sz_take_request(uuid,int) from public,anon,authenticated;
grant execute on function public.sz_take_request(uuid,int) to service_role;

-- Limit lesson generations per owner per UTC day. Reservations survive retries.
create table if not exists public.sz_course_usage (
 owner_id uuid not null references auth.users(id) on delete cascade, day date not null,
 sections int not null default 0, primary key(owner_id,day)
);
create table if not exists public.sz_reservations (
 job_id uuid primary key references public.sz_jobs(id) on delete cascade
);
alter table public.sz_course_usage enable row level security;
alter table public.sz_reservations enable row level security;
revoke all on public.sz_course_usage,public.sz_reservations from anon,authenticated;
grant all on public.sz_course_usage,public.sz_reservations to service_role;
create or replace function public.sz_reserve(p_job uuid,p_token uuid,p_limit int) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare owner uuid; n int;
begin
 select c.owner_id into owner from sz_jobs j join sz_courses c on c.id=j.course_id
 where j.id=p_job and j.state='running' and j.lease_token=p_token and j.lease_until>now() and c.state='running'
 for update of j;
 if not found then return false; end if;
 if exists(select 1 from sz_reservations where job_id=p_job) then return true; end if;
 insert into sz_course_usage(owner_id,day,sections) values(owner,(now() at time zone 'UTC')::date,1)
 on conflict(owner_id,day) do update set sections=sz_course_usage.sections+1
 where sz_course_usage.sections<p_limit returning sections into n;
 if n is null then return false; end if;
 insert into sz_reservations(job_id) values(p_job);
 return true;
end $$;
create or replace function public.sz_defer(p_job uuid,p_token uuid) returns void
language sql security definer set search_path=public,pg_temp as $$
 update sz_jobs set state='queued',attempts=greatest(0,attempts-1),lease_token=null,lease_until=null,
 available_at=(((now() at time zone 'UTC')::date+1)::timestamp at time zone 'UTC'),
 error='Waiting for daily section allowance'
 where id=p_job and state='running' and lease_token=p_token;
$$;
revoke all on function public.sz_reserve(uuid,uuid,int),public.sz_defer(uuid,uuid) from public,anon,authenticated;
grant execute on function public.sz_reserve(uuid,uuid,int),public.sz_defer(uuid,uuid) to service_role;
