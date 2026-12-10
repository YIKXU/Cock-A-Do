-- All team mutations run inside a row-locked transaction. Clients cannot write tables directly.
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100),
  due_date date not null,
  join_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  phase text not null default 'draft' check (phase in ('draft','active','review','closed')),
  revision integer not null default 1,
  data jsonb not null default '{"agreement":{"version":1,"tasks":[],"expectations":"","approvals":[]},"active":null,"proposal":null,"work":{},"extras":[],"resources":[],"final":null}',
  created_at timestamptz not null default now()
);
create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id),
  user_id uuid not null,
  name text not null check (length(name) between 1 and 60),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create table public.workspace_reviews (
  workspace_id uuid not null references public.workspaces(id),
  user_id uuid not null,
  response jsonb not null,
  submitted_at timestamptz not null default now(),
  primary key (workspace_id, user_id),
  foreign key (workspace_id,user_id) references public.workspace_members(workspace_id,user_id)
);
create table public.workspace_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id),
  user_id uuid not null,
  kind text not null,
  detail text not null,
  snapshot jsonb,
  created_at timestamptz not null default now()
);
create index workspace_members_user on public.workspace_members(user_id);
create index workspace_events_project on public.workspace_events(workspace_id,id desc);
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_reviews enable row level security;
alter table public.workspace_events enable row level security;
revoke all on public.workspaces, public.workspace_members, public.workspace_reviews, public.workspace_events from anon, authenticated;
revoke all on sequence public.workspace_events_id_seq from anon, authenticated;

create function public.workspace_snapshot(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.workspaces; members jsonb; responses jsonb; mine jsonb; events jsonb; n integer; r integer;
begin
  if auth.uid() is null or not exists(select 1 from public.workspace_members where workspace_id=p_id and user_id=auth.uid()) then
    raise exception 'You are not a member of this project.';
  end if;
  select * into strict p from public.workspaces where id=p_id;
  select count(*),jsonb_agg(jsonb_build_object('id',user_id,'name',name) order by joined_at,user_id) into n,members from public.workspace_members where workspace_id=p_id;
  select count(*) into r from public.workspace_reviews where workspace_id=p_id;
  select response into mine from public.workspace_reviews where workspace_id=p_id and user_id=auth.uid();
  if r=n then
    select jsonb_object_agg(user_id::text,response) into responses from public.workspace_reviews where workspace_id=p_id;
  end if;
  select coalesce(jsonb_agg(e order by (e->>'id')::bigint desc),'[]') into events from (
    select jsonb_build_object('id',e.id,'actor',m.name,'kind',e.kind,'detail',e.detail,'at',e.created_at,'snapshot',e.snapshot) e
    from public.workspace_events e join public.workspace_members m on m.workspace_id=e.workspace_id and m.user_id=e.user_id
    where e.workspace_id=p_id order by e.id desc limit 100
  ) q;
  return jsonb_build_object('id',p.id,'name',p.name,'dueDate',p.due_date,'joinCode',p.join_code,'phase',p.phase,'revision',p.revision,
    'data',p.data,'members',members,'reviewCount',r,'myReview',mine,'reviews',responses,'history',events);
end $$;

create function public.workspace_list() returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'dueDate',w.due_date,'phase',w.phase) order by w.created_at desc),'[]')
  from public.workspaces w join public.workspace_members m on m.workspace_id=w.id where m.user_id=auth.uid();
$$;

create function public.workspace_create(p_name text,p_due date,p_member_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_name is null or length(trim(p_name)) not between 1 and 100 or p_due is null then raise exception 'Enter a project name and deadline.'; end if;
  if p_member_name is null or length(trim(p_member_name)) not between 1 and 60 then raise exception 'Enter your display name.'; end if;
  insert into public.workspaces(name,due_date) values(trim(p_name),p_due) returning id into pid;
  insert into public.workspace_members values(pid,auth.uid(),trim(p_member_name),now());
  insert into public.workspace_events(workspace_id,user_id,kind,detail) values(pid,auth.uid(),'created','Created the project.');
  return public.workspace_snapshot(pid);
end $$;

create function public.workspace_join(p_code text,p_member_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.workspaces;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_member_name is null or length(trim(p_member_name)) not between 1 and 60 then raise exception 'Enter your display name.'; end if;
  select * into p from public.workspaces where join_code=trim(p_code) for update;
  if not found then raise exception 'That invite code is not valid.'; end if;
  if exists(select 1 from public.workspace_members where workspace_id=p.id and user_id=auth.uid()) then return public.workspace_snapshot(p.id); end if;
  if p.phase<>'draft' then raise exception 'The agreement has started. Team membership is locked.'; end if;
  if (select count(*) from public.workspace_members where workspace_id=p.id)>=4 then raise exception 'This MVP supports 2–4 team members.'; end if;
  insert into public.workspace_members values(p.id,auth.uid(),trim(p_member_name),now());
  update public.workspaces set revision=revision+1,data=jsonb_set(data,'{agreement,approvals}','[]') where id=p.id;
  insert into public.workspace_events(workspace_id,user_id,kind,detail) values(p.id,auth.uid(),'joined','Joined the team. Initial approvals reset for the new team.');
  return public.workspace_snapshot(p.id);
end $$;

-- Normalize each deliverable and validate ownership, dates, IDs and weights on the server.
create function public.workspace_tasks(p_id uuid,p_tasks jsonb,p_strict boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t jsonb; result jsonb:='[]'; seen text[]:='{}'; total numeric:=0; active_count integer:=0; w numeric; owner text; due date; deadline date; archived boolean;
begin
  if jsonb_typeof(p_tasks) is distinct from 'array' or jsonb_array_length(p_tasks)>30 then raise exception 'Use a list of up to 30 deliverables.'; end if;
  select due_date into deadline from public.workspaces where id=p_id;
  for t in select value from jsonb_array_elements(p_tasks) loop
    if coalesce(t->>'id','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or t->>'id'=any(seen) then raise exception 'Each task needs a unique ID.'; end if;
    seen:=array_append(seen,t->>'id');
    if length(trim(coalesce(t->>'title',''))) not between 1 and 150 then raise exception 'Each deliverable needs a title (up to 150 characters).'; end if;
    if length(coalesce(t->>'criteria',''))>1000 then raise exception 'Completion criteria are too long.'; end if;
    archived:=coalesce((t->>'archived')::boolean,false);
    owner:=coalesce(t->>'ownerId','');
    if not exists(select 1 from public.workspace_members where workspace_id=p_id and user_id::text=owner) then raise exception 'Choose a team member as owner.'; end if;
    if jsonb_typeof(t->'weight') is distinct from 'number' then raise exception 'Task weights must be numbers.'; end if;
    w:=(t->>'weight')::numeric;
    if w<0 or w>100 or w<>trunc(w) or (archived and w<>0) then raise exception 'Use whole-number weights from 0 to 100; archived tasks must have weight 0.'; end if;
    due:=(t->>'dueDate')::date;
    if due is null or due>deadline then raise exception 'Task deadlines must be on or before the project deadline.'; end if;
    if not archived then
      total:=total+w; active_count:=active_count+1;
      if p_strict and (w=0 or length(trim(coalesce(t->>'criteria','')))=0) then raise exception 'Active tasks need positive weights and completion criteria.'; end if;
    end if;
    result:=result||jsonb_build_array(jsonb_build_object('id',t->>'id','title',trim(t->>'title'),'criteria',coalesce(t->>'criteria',''),'ownerId',owner,'weight',w,'dueDate',due,'archived',archived));
  end loop;
  if p_strict and (total<>100 or active_count=0) then raise exception 'Active deliverable weights must total exactly 100.'; end if;
  return result;
end $$;

create function public.workspace_splits(p_id uuid,p_splits jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare k text; v jsonb; total numeric:=0; n numeric;
begin
  if jsonb_typeof(p_splits) is distinct from 'object' then raise exception 'Provide contribution shares.'; end if;
  for k,v in select * from jsonb_each(p_splits) loop
    if not exists(select 1 from public.workspace_members where workspace_id=p_id and user_id::text=k) then raise exception 'Shares can only name team members.'; end if;
    if jsonb_typeof(v)<>'number' then raise exception 'Shares must be numbers.'; end if;
    n:=v::text::numeric;
    if n<0 or n>100 or n<>trunc(n) then raise exception 'Shares must be whole numbers from 0 to 100.'; end if;
    total:=total+n;
  end loop;
  if total<>100 then raise exception 'Contribution shares for a credited task must total 100%%.'; end if;
end $$;

create function public.workspace_command(p_id uuid,p_revision integer,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.workspaces; d jsonb; a jsonb; t jsonb; item jsonb; tasks jsonb; approvals jsonb; response jsonb; allocations jsonb; choice jsonb;
  uid text:=auth.uid()::text; n integer; tid text; detail text; event_snapshot jsonb; found_task boolean:=false; v integer; old_tasks jsonb;
begin
  if uid is null then raise exception 'Please sign in.'; end if;
  select * into p from public.workspaces where id=p_id for update;
  if not found or not exists(select 1 from public.workspace_members where workspace_id=p_id and user_id=auth.uid()) then raise exception 'You are not a member of this project.'; end if;
  if p_revision is distinct from p.revision then raise exception 'This project changed. Refresh and try again.'; end if;
  if p.phase='closed' then raise exception 'The final review is complete. This project is read-only.'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>100000 then raise exception 'Invalid update.'; end if;
  d:=p.data;
  select count(*) into n from public.workspace_members where workspace_id=p_id;
  case p_action
  when 'save_agreement' then
    if p.phase not in ('draft','active') then raise exception 'The agreement is locked during review.'; end if;
    if length(coalesce(p_payload->>'expectations',''))>2000 then raise exception 'Keep team expectations under 2000 characters.'; end if;
    tasks:=public.workspace_tasks(p_id,p_payload->'tasks',false);
    old_tasks:=case when p.phase='draft' then d->'agreement'->'tasks' when d->'proposal'<>'null'::jsonb then d->'proposal'->'tasks' else d->'active'->'tasks' end;
    for t in select value from jsonb_array_elements(old_tasks) loop
      if not exists(select 1 from jsonb_array_elements(tasks) x where x->>'id'=t->>'id') then raise exception 'Preserve existing tasks. Archive them with weight 0 instead.'; end if;
    end loop;
    if p.phase='draft' then
      v:=(d->'agreement'->>'version')::integer+1;
      a:=jsonb_build_object('version',v,'tasks',tasks,'expectations',coalesce(p_payload->>'expectations',''),'approvals','[]'::jsonb);
      d:=jsonb_set(d,'{agreement}',a); detail:='Updated initial agreement v'||v||'. Approvals reset.';
    else
      if length(trim(coalesce(p_payload->>'reason',''))) not between 1 and 1000 then raise exception 'Explain why the agreement should change.'; end if;
      v:=(d->'active'->>'version')::integer+1;
      a:=jsonb_build_object('version',v,'tasks',tasks,'expectations',coalesce(p_payload->>'expectations',''),'reason',p_payload->>'reason','authorId',uid,'approvals','[]'::jsonb);
      d:=jsonb_set(d,'{proposal}',a); detail:='Proposed agreement v'||v||'. The current agreement stays active.';
    end if;
    event_snapshot:=a;
  when 'approve_agreement' then
    if p.phase not in ('draft','active') then raise exception 'Agreement approvals are closed.'; end if;
    a:=case when p.phase='draft' then d->'agreement' else d->'proposal' end;
    if a is null or a='null'::jsonb then raise exception 'There is no agreement proposal to approve.'; end if;
    if n<2 then raise exception 'Invite at least one teammate before approving.'; end if;
    perform public.workspace_tasks(p_id,a->'tasks',true);
    approvals:=a->'approvals';
    if approvals ? uid then raise exception 'You already approved this version.'; end if;
    approvals:=approvals||jsonb_build_array(uid); a:=jsonb_set(a,'{approvals}',approvals);
    detail:='Approved agreement v'||(a->>'version')||'.';
    if jsonb_array_length(approvals)=n then
      d:=jsonb_set(jsonb_set(d,'{active}',a),'{proposal}','null');
      d:=jsonb_set(d,'{agreement}',a); p.phase:='active'; detail:='Everyone approved. Agreement v'||(a->>'version')||' is active.';
      event_snapshot:=a;
    elsif p.phase='draft' then d:=jsonb_set(d,'{agreement}',a);
    else d:=jsonb_set(d,'{proposal}',a); end if;
  when 'withdraw_proposal' then
    if p.phase<>'active' or d->'proposal'->>'authorId' is distinct from uid then raise exception 'Only the proposal author can withdraw it.'; end if;
    event_snapshot:=d->'proposal'; d:=jsonb_set(d,'{proposal}','null'); detail:='Withdrew the proposed amendment. The active agreement is unchanged.';
  when 'update_work' then
    if p.phase<>'active' then raise exception 'Work updates are available while the project is active.'; end if;
    tid:=p_payload->>'taskId';
    select value into t from jsonb_array_elements(d->'active'->'tasks') where value->>'id'=tid and not (value->>'archived')::boolean;
    if t is null then raise exception 'This task is not in the active agreement.'; end if;
    if t->>'ownerId'<>uid then raise exception 'Only the task owner can update its status and evidence.'; end if;
    if coalesce(p_payload->>'status','') not in ('todo','doing','blocked','submitted') then raise exception 'Choose a valid status.'; end if;
    if length(coalesce(p_payload->>'note',''))>2000 or length(coalesce(p_payload->>'evidenceUrl',''))>2000 then raise exception 'The work update is too long.'; end if;
    if coalesce(p_payload->>'evidenceUrl','')<>'' and p_payload->>'evidenceUrl'!~'^https?://[^[:space:]]+$' then raise exception 'Evidence links must start with http:// or https://.'; end if;
    if p_payload->>'status'='submitted' and trim(coalesce(p_payload->>'note',''))='' and coalesce(p_payload->>'evidenceUrl','')='' then raise exception 'Add evidence or a completion note before submitting.'; end if;
    item:=jsonb_build_object('status',p_payload->>'status','note',coalesce(p_payload->>'note',''),'evidenceUrl',coalesce(p_payload->>'evidenceUrl',''),'updatedBy',uid,'updatedAt',now());
    d:=jsonb_set(d,array['work',tid],item); detail:=(t->>'title')||': '||(item->>'status')||'.'; event_snapshot:=jsonb_build_object('taskId',tid,'work',item);
  when 'add_resource' then
    if length(trim(coalesce(p_payload->>'title',''))) not between 1 and 100 or length(coalesce(p_payload->>'url',''))>2000 or coalesce(p_payload->>'url','')!~'^https?://[^[:space:]]+$' then raise exception 'Enter a link title and an http(s) URL.'; end if;
    if jsonb_array_length(d->'resources')>=100 then raise exception 'This project already has 100 links.'; end if;
    item:=jsonb_build_object('id',gen_random_uuid(),'title',trim(p_payload->>'title'),'url',p_payload->>'url','authorId',uid);
    d:=jsonb_set(d,'{resources}',d->'resources'||jsonb_build_array(item)); detail:='Added resource: '||(item->>'title')||'.';
  when 'record_extra' then
    if p.phase<>'active' then raise exception 'Record unplanned work while the project is active.'; end if;
    if length(trim(coalesce(p_payload->>'title',''))) not between 1 and 150 or length(trim(coalesce(p_payload->>'note',''))) not between 1 and 2000 then raise exception 'Give the unplanned work a title and description.'; end if;
    if jsonb_array_length(d->'extras')>=50 then raise exception 'This project already has 50 extra work records.'; end if;
    item:=jsonb_build_object('id',gen_random_uuid(),'title',trim(p_payload->>'title'),'note',p_payload->>'note','authorId',uid,'at',now());
    d:=jsonb_set(d,'{extras}',d->'extras'||jsonb_build_array(item)); detail:='Recorded unplanned work: '||(item->>'title')||'. No credit assigned yet.';
  when 'start_review' then
    if p.phase<>'active' then raise exception 'The project must have an active agreement.'; end if;
    if current_date<=p.due_date then raise exception 'The final survey opens after the project deadline (UTC).'; end if;
    if d->'proposal'<>'null'::jsonb then raise exception 'Resolve or withdraw the pending agreement change first.'; end if;
    p.phase:='review'; detail:='Opened independent post-project surveys. Work and agreement edits are now locked.';
  when 'submit_review' then
    if p.phase<>'review' then raise exception 'The post-project survey is not open.'; end if;
    if exists(select 1 from public.workspace_reviews where workspace_id=p_id and user_id=auth.uid()) then raise exception 'Your independent survey has already been submitted.'; end if;
    if length(coalesce(p_payload->>'note',''))>2000 or jsonb_typeof(p_payload->'disputedTasks') is distinct from 'array' or jsonb_typeof(p_payload->'splits') is distinct from 'object' then raise exception 'Invalid survey response.'; end if;
    for t in select value from jsonb_array_elements(d->'active'->'tasks') where not (value->>'archived')::boolean loop
      if d->'work'->(t->>'id')->>'status'='submitted' then perform public.workspace_splits(p_id,p_payload->'splits'->(t->>'id')); end if;
    end loop;
    for item in select value from jsonb_array_elements(p_payload->'disputedTasks') loop
      if not exists(select 1 from jsonb_array_elements(d->'active'->'tasks') as candidate(value) where candidate.value->>'id'=item#>>'{}' and not (candidate.value->>'archived')::boolean) then raise exception 'Disputes must refer to agreed tasks.'; end if;
    end loop;
    response:=jsonb_build_object('splits',p_payload->'splits','disputedTasks',p_payload->'disputedTasks','note',coalesce(p_payload->>'note',''));
    insert into public.workspace_reviews values(p_id,auth.uid(),response,now()); detail:='Submitted an independent final survey. Responses are revealed only after everyone submits.';
  when 'save_final' then
    if p.phase<>'review' or (select count(*) from public.workspace_reviews where workspace_id=p_id)<>n then raise exception 'Everyone must submit an independent survey first.'; end if;
    if length(coalesce(p_payload->>'note',''))>2000 then raise exception 'Keep the resolution note under 2000 characters.'; end if;
    allocations:='{}';
    for t in select value from jsonb_array_elements(d->'active'->'tasks') where not (value->>'archived')::boolean loop
      tid:=t->>'id'; choice:=p_payload->'allocations'->tid;
      if coalesce(choice->>'status','') not in ('credited','unfinished','disputed') then raise exception 'Choose an outcome for every task.'; end if;
      if choice->>'status'='credited' then
        if d->'work'->tid->>'status' is distinct from 'submitted' then raise exception 'Only submitted work can receive credit.'; end if;
        perform public.workspace_splits(p_id,choice->'shares');
      end if;
      allocations:=jsonb_set(allocations,array[tid],jsonb_build_object('status',choice->>'status','shares',case when choice->>'status'='credited' then choice->'shares' else '{}'::jsonb end));
    end loop;
    v:=coalesce((d->'final'->>'version')::integer,0)+1;
    a:=jsonb_build_object('version',v,'allocations',allocations,'note',coalesce(p_payload->>'note',''),'approvals','[]'::jsonb);
    d:=jsonb_set(d,'{final}',a); detail:='Proposed final allocation v'||v||'. Approvals reset.'; event_snapshot:=a;
  when 'approve_final' then
    if p.phase<>'review' or d->'final'='null'::jsonb or d->'final' is null then raise exception 'There is no final allocation to approve.'; end if;
    a:=d->'final'; approvals:=a->'approvals';
    if approvals ? uid then raise exception 'You already approved this allocation.'; end if;
    approvals:=approvals||jsonb_build_array(uid); a:=jsonb_set(a,'{approvals}',approvals); d:=jsonb_set(d,'{final}',a);
    detail:='Approved final allocation v'||(a->>'version')||'.';
    if jsonb_array_length(approvals)=n then p.phase:='closed'; detail:='Everyone approved the final contribution report.'; event_snapshot:=a; end if;
  else raise exception 'Unknown project action.';
  end case;
  update public.workspaces set data=d,phase=p.phase,revision=revision+1 where id=p_id;
  insert into public.workspace_events(workspace_id,user_id,kind,detail,snapshot) values(p_id,auth.uid(),p_action,detail,event_snapshot);
  return public.workspace_snapshot(p_id);
end $$;

-- Internal validators are never callable from the API. Only the five membership-aware endpoints are exposed.
revoke all on function public.workspace_tasks(uuid,jsonb,boolean),public.workspace_splits(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.workspace_snapshot(uuid),public.workspace_list(),public.workspace_create(text,date,text),public.workspace_join(text,text),public.workspace_command(uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.workspace_snapshot(uuid),public.workspace_list(),public.workspace_create(text,date,text),public.workspace_join(text,text),public.workspace_command(uuid,integer,text,jsonb) to authenticated;
