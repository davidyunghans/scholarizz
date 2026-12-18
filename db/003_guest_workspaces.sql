-- Private, account-free workspaces. Existing signed-in owners retain their courses.
begin;
create table if not exists public.sz_owners (
 id uuid primary key,
 auth_user_id uuid unique references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.sz_owners enable row level security;
revoke all on public.sz_owners from public,anon,authenticated;
grant all on public.sz_owners to service_role;
insert into public.sz_owners(id,auth_user_id)
select id,id from auth.users where id in (select owner_id from public.sz_courses union select owner_id from public.sz_usage union select owner_id from public.sz_course_usage) on conflict(id) do nothing;

alter table public.sz_courses drop constraint if exists sz_courses_owner_id_fkey;
alter table public.sz_usage drop constraint if exists sz_usage_owner_id_fkey;
alter table public.sz_course_usage drop constraint if exists sz_course_usage_owner_id_fkey;
alter table public.sz_courses add constraint sz_courses_owner_id_fkey foreign key(owner_id) references public.sz_owners(id) on delete cascade;
alter table public.sz_usage add constraint sz_usage_owner_id_fkey foreign key(owner_id) references public.sz_owners(id) on delete cascade;
alter table public.sz_course_usage add constraint sz_course_usage_owner_id_fkey foreign key(owner_id) references public.sz_owners(id) on delete cascade;

create table if not exists public.sz_guest_rates (
 key text not null, day date not null, count int not null default 0,
 primary key(key,day)
);
create index if not exists sz_guest_rates_day on public.sz_guest_rates(day);
alter table public.sz_guest_rates enable row level security;
revoke all on public.sz_guest_rates from public,anon,authenticated;
grant all on public.sz_guest_rates to service_role;

create or replace function public.sz_guest_rate(p_key text,p_limit int) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare n int;
begin
 delete from sz_guest_rates where day < (now() at time zone 'UTC')::date-2;
 insert into sz_guest_rates(key,day,count) values(p_key,(now() at time zone 'UTC')::date,1)
 on conflict(key,day) do update set count=sz_guest_rates.count+1
 where sz_guest_rates.count<p_limit returning count into n;
 return n is not null;
end $$;
create or replace function public.sz_guest_create(p_key text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare v uuid;
begin
 if not sz_guest_rate(p_key,20) then return null; end if;
 if not sz_guest_rate('global:create',500) then return null; end if;
 v=gen_random_uuid();
 insert into sz_owners(id) values(v);
 return v;
end $$;
create or replace function public.sz_register_owner(p_id uuid) returns void
language sql security definer set search_path=public,pg_temp as $$
 insert into sz_owners(id,auth_user_id) values(p_id,p_id) on conflict(id) do nothing;
$$;
-- Bound paid lesson generation across all anonymous workspaces.
create or replace function public.sz_reserve_workspace(p_job uuid,p_token uuid,p_limit int)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare guest boolean; owner uuid;
begin
 select o.id,o.auth_user_id is null into owner,guest
 from sz_jobs j join sz_courses c on c.id=j.course_id join sz_owners o on o.id=c.owner_id
 where j.id=p_job and j.state='running' and j.lease_token=p_token and j.lease_until>now() and c.state='running'
 for update of j;
 if not found then return false; end if;
 if guest and not exists(select 1 from sz_reservations where job_id=p_job) then
  perform pg_advisory_xact_lock(hashtextextended(owner::text,0));
  if exists(select 1 from sz_course_usage where owner_id=owner and day=(now() at time zone 'UTC')::date and sections>=p_limit) then return false; end if;
  if not sz_guest_rate('global:lessons',200) then return false; end if;
 end if;
 return sz_reserve(p_job,p_token,p_limit);
end $$;
revoke all on function public.sz_reserve_workspace(uuid,uuid,int) from public,anon,authenticated;
grant execute on function public.sz_reserve_workspace(uuid,uuid,int) to service_role;
revoke all on function public.sz_guest_rate(text,int),public.sz_guest_create(text),public.sz_register_owner(uuid) from public,anon,authenticated;
grant execute on function public.sz_guest_rate(text,int),public.sz_guest_create(text),public.sz_register_owner(uuid) to service_role;
commit;
