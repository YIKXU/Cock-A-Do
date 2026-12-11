-- Email outbox is server-only. One advance email and one overdue follow-up per due date.
create table public.workspace_email_outbox (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null, workspace_id uuid not null references public.workspaces(id),
 deliverable_id text not null, due_date date not null, kind text not null,
 payload jsonb not null, sent_at timestamptz, attempted_at timestamptz not null default now(),
 first_attempt_at timestamptz not null default now(), claim_token uuid not null default gen_random_uuid(),
 unique(user_id,workspace_id,deliverable_id,due_date,kind)
);
alter table public.workspace_email_outbox enable row level security;
revoke all on public.workspace_email_outbox from anon,authenticated;
create function public.workspace_email_jobs() returns jsonb
language plpgsql security definer set search_path='' as $$
declare candidate record; job public.workspace_email_outbox; result jsonb:='[]';
begin
 for candidate in
  select m.user_id,w.id as workspace_id,d->>'id' as deliverable_id,(d->>'dueDate')::date as due_date,
   case when (d->>'dueDate')::date<(now() at time zone (prefs.value->>'timezone'))::date then 'overdue' else 'upcoming' end as kind,
   jsonb_build_object('email',u.email,'projectName',w.name,'title',d->>'title','dueDate',d->>'dueDate','projectId',w.id) as payload
  from public.workspaces w join public.workspace_members m on w.id=m.workspace_id
  join public.workspace_user_preferences prefs on prefs.user_id=m.user_id
  join auth.users u on u.id=m.user_id
  cross join lateral jsonb_array_elements(coalesce(w.data->'plan'->'deliverables','[]')) d
  where w.phase='active' and u.email is not null and (prefs.value->>'email')::boolean and (prefs.value->>'onboarded')::boolean
   and not (d->>'archived')::boolean and not coalesce((w.data->'completions'->(d->>'id')->>'done')::boolean,false)
   and (
    (d->>'dueDate')::date between (now() at time zone (prefs.value->>'timezone'))::date and (now() at time zone (prefs.value->>'timezone'))::date+(prefs.value->>'beforeDays')::integer
    or ((prefs.value->>'overdue')::boolean and (d->>'dueDate')::date<(now() at time zone (prefs.value->>'timezone'))::date)
   )
  order by w.id,m.user_id,d->>'id'
 loop
  insert into public.workspace_email_outbox(user_id,workspace_id,deliverable_id,due_date,kind,payload)
  values(candidate.user_id,candidate.workspace_id,candidate.deliverable_id,candidate.due_date,candidate.kind,candidate.payload)
  on conflict(user_id,workspace_id,deliverable_id,due_date,kind) do update
   set attempted_at=now(),claim_token=gen_random_uuid()
   where workspace_email_outbox.sent_at is null and workspace_email_outbox.attempted_at<now()-interval '15 minutes'
    and workspace_email_outbox.first_attempt_at>now()-interval '23 hours'
  returning * into job;
  if found then result:=result||jsonb_build_array(jsonb_build_object('id',job.id,'token',job.claim_token,'kind',job.kind,'payload',job.payload)); end if;
  if jsonb_array_length(result)>=20 then exit; end if;
 end loop;
 return result;
end $$;
create function public.workspace_email_sent(p_id uuid,p_token uuid) returns void
language sql security definer set search_path='' as $$
 update public.workspace_email_outbox set sent_at=now() where id=p_id and claim_token=p_token;
$$;
revoke all on function public.workspace_email_jobs(),public.workspace_email_sent(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workspace_email_jobs(),public.workspace_email_sent(uuid,uuid) to service_role;
