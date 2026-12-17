-- Additive migration for logical files split into private storage objects.
alter table public.sz_courses add column if not exists chunk_count integer not null default 1;
alter table public.sz_courses add column if not exists instruction text not null default '';

-- Allow a signed-in student to advance only their own course while the library is open.
create or replace function public.sz_claim_course(p_course uuid,p_owner uuid)
returns setof public.sz_jobs language plpgsql security definer set search_path=public,pg_temp as $$
declare j sz_jobs;
begin
 if not exists(select 1 from sz_courses where id=p_course and owner_id=p_owner and state in ('queued','running')) then return; end if;
 update sz_jobs set state='failed',error='Worker lease expired after final attempt',lease_token=null
 where course_id=p_course and state='running' and lease_until<now() and attempts>=4;
 update sz_courses set state='failed' where id=p_course and state in ('queued','running')
 and exists(select 1 from sz_jobs where course_id=p_course and state='failed');
 select * into j from sz_jobs where course_id=p_course and attempts<4
 and ((state='queued' and available_at<=now()) or (state='running' and lease_until<now()))
 and exists(select 1 from sz_courses where id=p_course and owner_id=p_owner and state in ('queued','running'))
 order by available_at,created_at for update skip locked limit 1;
 if not found then return; end if;
 update sz_jobs set state='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '6 minutes'
 where id=j.id returning * into j;
 update sz_courses set state='running' where id=p_course and state in ('queued','running');
 return next j;
end $$;
revoke all on function public.sz_claim_course(uuid,uuid) from public,anon,authenticated;
grant execute on function public.sz_claim_course(uuid,uuid) to service_role;
