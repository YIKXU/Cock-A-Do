-- Public readiness flags contain no secrets. Delivery stays off until deployment is verified.
create table public.workspace_delivery_config (
 singleton boolean primary key default true check (singleton),
 public_key text not null default '', push_ready boolean not null default false,
 email_ready boolean not null default false
);
insert into public.workspace_delivery_config(singleton) values(true);
alter table public.workspace_delivery_config enable row level security;
revoke all on public.workspace_delivery_config from public,anon,authenticated;
grant select on public.workspace_delivery_config to service_role;

create function public.workspace_notification_config() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Please sign in.'; end if;
 return (select jsonb_build_object('publicKey',public_key,'pushReady',push_ready,'emailReady',email_ready)
  from public.workspace_delivery_config where singleton);
end $$;
revoke all on function public.workspace_notification_config() from public,anon;
grant execute on function public.workspace_notification_config() to authenticated;

create function public.workspace_configure_delivery(p_public_key text default null,p_push_ready boolean default null,p_email_ready boolean default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_public_key is not null and p_public_key<>'' and p_public_key!~'^[A-Za-z0-9_-]{87}$' then raise exception 'Invalid public key.'; end if;
 update public.workspace_delivery_config set public_key=coalesce(p_public_key,public_key),
  push_ready=coalesce(p_push_ready,push_ready),email_ready=coalesce(p_email_ready,email_ready) where singleton;
 if exists(select 1 from public.workspace_delivery_config where push_ready and public_key='') then raise exception 'Set the public key first.'; end if;
end $$;
revoke all on function public.workspace_configure_delivery(text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.workspace_configure_delivery(text,boolean,boolean) to service_role;

create table public.workspace_push_devices (
 id uuid primary key default gen_random_uuid(), user_id uuid not null,
 endpoint text not null unique, subscription jsonb not null, public_key text not null,
 updated_at timestamptz not null default now()
);
alter table public.workspace_push_devices enable row level security;
revoke all on public.workspace_push_devices from public,anon,authenticated;

-- A member can only inspect/remove their own device. Saving requires the browser's full subscription.
create function public.workspace_push_device(p_action text,p_subscription jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); ep text:=p_subscription->>'endpoint'; pk text; ak text; config public.workspace_delivery_config;
begin
 if uid is null then raise exception 'Please sign in.'; end if;
 if ep is null or length(ep)>2048 then raise exception 'Invalid notification device.'; end if;
 if p_action='status' then
  return exists(select 1 from public.workspace_push_devices s join public.workspace_delivery_config c on c.singleton
   where s.user_id=uid and s.endpoint=ep and s.public_key=c.public_key);
 elsif p_action='remove' then
  delete from public.workspace_push_devices where user_id=uid and endpoint=ep;
  return false;
 elsif p_action<>'save' or p_action is null then raise exception 'Invalid notification action.';
 end if;
 select * into config from public.workspace_delivery_config where singleton;
 if not config.push_ready then raise exception 'Phone reminders are not set up yet.'; end if;
 -- Prevent sending authenticated worker requests to arbitrary URLs (including private networks).
 if ep!~'^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[A-Za-z0-9_/?=&%+.:~-]+$' then
  raise exception 'This notification provider is not supported.';
 end if;
 pk:=rtrim(coalesce(p_subscription->'keys'->>'p256dh',''),'=');
 ak:=rtrim(coalesce(p_subscription->'keys'->>'auth',''),'=');
 if pk!~'^[A-Za-z0-9_-]{87}$' or ak!~'^[A-Za-z0-9_-]{22}$' then raise exception 'Invalid notification keys.'; end if;
 if exists(select 1 from public.workspace_push_devices where endpoint=ep
  and (subscription->'keys'->>'p256dh'<>pk or subscription->'keys'->>'auth'<>ak)) then
  raise exception 'This device changed. Disable notifications and try again.';
 end if;
 insert into public.workspace_push_devices(user_id,endpoint,subscription,public_key)
 values(uid,ep,jsonb_build_object('endpoint',ep,'keys',jsonb_build_object('p256dh',pk,'auth',ak)),config.public_key)
 on conflict(endpoint) do update set user_id=excluded.user_id,subscription=excluded.subscription,
  public_key=excluded.public_key,updated_at=now();
 return true;
end $$;
revoke all on function public.workspace_push_device(text,jsonb) from public,anon;
grant execute on function public.workspace_push_device(text,jsonb) to authenticated;

create table public.workspace_push_outbox (
 id uuid primary key default gen_random_uuid(),device_id uuid not null references public.workspace_push_devices(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id),deliverable_id text not null,due_date date not null,kind text not null,
 payload jsonb not null,sent_at timestamptz,attempted_at timestamptz not null default now(),
 first_attempt_at timestamptz not null default now(),claim_token uuid not null default gen_random_uuid(),
 unique(device_id,workspace_id,deliverable_id,due_date,kind)
);
alter table public.workspace_push_outbox enable row level security;
revoke all on public.workspace_push_outbox from public,anon,authenticated;

create function public.workspace_push_jobs() returns jsonb
language plpgsql security definer set search_path='' as $$
declare candidate record; job public.workspace_push_outbox; result jsonb:='[]';
begin
 for candidate in
  select s.id as device_id,s.subscription,w.id as workspace_id,d->>'id' as deliverable_id,(d->>'dueDate')::date as due_date,
   case when (d->>'dueDate')::date<(now() at time zone (prefs.value->>'timezone'))::date then 'overdue' else 'upcoming' end as kind,
   jsonb_build_object('projectId',w.id,'deliverableId',d->>'id','title',d->>'title','dueDate',d->>'dueDate') as payload
  from public.workspace_push_devices s
  join public.workspace_delivery_config c on c.singleton and c.push_ready and s.public_key=c.public_key
  join public.workspace_members m on m.user_id=s.user_id
  join public.workspaces w on w.id=m.workspace_id
  join public.workspace_user_preferences prefs on prefs.user_id=s.user_id
  cross join lateral jsonb_array_elements(coalesce(w.data->'plan'->'deliverables','[]')) d
  where w.phase='active' and (prefs.value->>'onboarded')::boolean
   and not (d->>'archived')::boolean and not coalesce((w.data->'completions'->(d->>'id')->>'done')::boolean,false)
   and ((d->>'dueDate')::date between (now() at time zone (prefs.value->>'timezone'))::date
     and (now() at time zone (prefs.value->>'timezone'))::date+(prefs.value->>'beforeDays')::integer
    or ((prefs.value->>'overdue')::boolean and (d->>'dueDate')::date<(now() at time zone (prefs.value->>'timezone'))::date))
  order by w.id,s.id,d->>'id'
 loop
  insert into public.workspace_push_outbox(device_id,workspace_id,deliverable_id,due_date,kind,payload)
  values(candidate.device_id,candidate.workspace_id,candidate.deliverable_id,candidate.due_date,candidate.kind,candidate.payload)
  on conflict(device_id,workspace_id,deliverable_id,due_date,kind) do update set attempted_at=now(),claim_token=gen_random_uuid()
   where workspace_push_outbox.sent_at is null and workspace_push_outbox.attempted_at<now()-interval '15 minutes'
    and workspace_push_outbox.first_attempt_at>now()-interval '23 hours'
  returning * into job;
  if found then result:=result||jsonb_build_array(jsonb_build_object('id',job.id,'token',job.claim_token,
   'subscription',candidate.subscription,'kind',job.kind,'payload',job.payload)); end if;
  if jsonb_array_length(result)>=20 then exit; end if;
 end loop;
 return result;
end $$;
create function public.workspace_push_result(p_id uuid,p_token uuid,p_expired boolean default false) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_expired then
  delete from public.workspace_push_devices where id in
   (select device_id from public.workspace_push_outbox where id=p_id and claim_token=p_token);
 else update public.workspace_push_outbox set sent_at=now() where id=p_id and claim_token=p_token;
 end if;
end $$;
revoke all on function public.workspace_push_jobs(),public.workspace_push_result(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.workspace_push_jobs(),public.workspace_push_result(uuid,uuid,boolean) to service_role;
