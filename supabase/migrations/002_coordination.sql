-- The smaller coordination workflow coexists with all original records.
create table public.workspace_user_preferences (
  user_id uuid primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.workspace_user_preferences enable row level security;
revoke all on public.workspace_user_preferences from anon, authenticated;
create function public.workspace_preferences(p_value jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_value is not null then
    if jsonb_typeof(p_value) is distinct from 'object' or jsonb_typeof(p_value->'beforeDays') is distinct from 'number' or (p_value->>'beforeDays')::integer not between 0 and 7
      or jsonb_typeof(p_value->'overdue') is distinct from 'boolean' or jsonb_typeof(p_value->'email') is distinct from 'boolean'
      or jsonb_typeof(p_value->'onboarded') is distinct from 'boolean'
      or not exists(select 1 from pg_timezone_names where name=p_value->>'timezone') then raise exception 'Choose valid reminder preferences.'; end if;
    result:=jsonb_build_object('beforeDays',(p_value->>'beforeDays')::integer,'overdue',p_value->'overdue','email',p_value->'email','timezone',p_value->>'timezone','onboarded',p_value->'onboarded');
    insert into public.workspace_user_preferences(user_id,value) values(auth.uid(),result)
      on conflict(user_id) do update set value=excluded.value,updated_at=now();
  end if;
  select value into result from public.workspace_user_preferences where user_id=auth.uid();
  return coalesce(result,'{"beforeDays":1,"overdue":true,"email":true,"timezone":"Asia/Singapore","onboarded":false}'::jsonb);
end $$;
revoke all on function public.workspace_preferences(jsonb) from public, anon;
grant execute on function public.workspace_preferences(jsonb) to authenticated;

create function public.workspace_plan(p_id uuid,p_plan jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d jsonb; t jsonb; ids text[]:='{}'; tasks jsonb; ds jsonb:='[]'; deadline date;
begin
  select due_date into deadline from public.workspaces where id=p_id;
  if jsonb_typeof(p_plan->'deliverables') is distinct from 'array' or jsonb_array_length(p_plan->'deliverables')>30 then raise exception 'Use up to 30 deliverables.'; end if;
  if length(coalesce(p_plan->>'course',''))>60 or length(coalesce(p_plan->>'expectations',''))>2000 then raise exception 'Keep the course and expectations shorter.'; end if;
  for d in select value from jsonb_array_elements(p_plan->'deliverables') loop
    if coalesce(d->>'id','')!~'^[0-9a-f-]{36}$' or d->>'id'=any(ids) then raise exception 'Deliverables need unique IDs.'; end if;
    ids:=array_append(ids,d->>'id');
    if length(trim(coalesce(d->>'title',''))) not between 1 and 150 or length(coalesce(d->>'criteria',''))>1000 then raise exception 'Give each deliverable a title and shorter description.'; end if;
    if (d->>'dueDate')::date is null or (d->>'dueDate')::date>deadline then raise exception 'Deliverables must be due by the project deadline.'; end if;
    if jsonb_typeof(d->'tasks') is distinct from 'array' or jsonb_array_length(d->'tasks')>50 then raise exception 'Use up to 50 tasks per deliverable.'; end if;
    tasks:='[]';
    for t in select value from jsonb_array_elements(d->'tasks') loop
      if coalesce(t->>'id','')!~'^[0-9a-f-]{36}$' or t->>'id'=any(ids) then raise exception 'Tasks need unique IDs.'; end if;
      ids:=array_append(ids,t->>'id');
      if length(trim(coalesce(t->>'title',''))) not between 1 and 150 then raise exception 'Give each task a title.'; end if;
      if not exists(select 1 from public.workspace_members where workspace_id=p_id and user_id::text=t->>'ownerId') then raise exception 'Choose a teammate for each task.'; end if;
      if (t->>'dueDate')::date is null or (t->>'dueDate')::date>(d->>'dueDate')::date then raise exception 'Task dates must be on or before their deliverable.'; end if;
      tasks:=tasks||jsonb_build_array(jsonb_build_object('id',t->>'id','title',trim(t->>'title'),'ownerId',t->>'ownerId','dueDate',t->>'dueDate','archived',coalesce((t->>'archived')::boolean,false)));
    end loop;
    ds:=ds||jsonb_build_array(jsonb_build_object('id',d->>'id','title',trim(d->>'title'),'criteria',coalesce(d->>'criteria',''),'dueDate',d->>'dueDate','archived',coalesce((d->>'archived')::boolean,false),'tasks',tasks));
  end loop;
  return jsonb_build_object('course',coalesce(p_plan->>'course',''),'expectations',coalesce(p_plan->>'expectations',''),'deliverables',ds);
end $$;
revoke all on function public.workspace_plan(uuid,jsonb) from public,anon,authenticated;

alter function public.workspace_command(uuid,integer,text,jsonb) rename to workspace_command_legacy;
revoke all on function public.workspace_command_legacy(uuid,integer,text,jsonb) from public,anon,authenticated;
create function public.workspace_command(p_id uuid,p_revision integer,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.workspaces; d jsonb; a jsonb; old jsonb; item jsonb; t jsonb; tid text; uid text:=auth.uid()::text;
  detail text; n integer; v integer; approvals jsonb; snapshot jsonb;
begin
  if p_action not in ('save_plan','approve_plan','withdraw_plan','toggle_task','complete_deliverable','add_comment','open_recap','submit_account') then
    return public.workspace_command_legacy(p_id,p_revision,p_action,p_payload);
  end if;
  select * into p from public.workspaces where id=p_id for update;
  if uid is null or not found or not exists(select 1 from public.workspace_members where workspace_id=p_id and user_id=auth.uid()) then raise exception 'You are not a member of this project.'; end if;
  if p_revision is distinct from p.revision then raise exception 'This project changed. Refresh and try again.'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>100000 then raise exception 'Invalid update.'; end if;
  if p.phase='closed' then raise exception 'This project is read-only.'; end if;
  d:=p.data;
  select count(*) into n from public.workspace_members where workspace_id=p_id;
  case p_action
  when 'save_plan' then
    if p.phase not in ('draft','active') then raise exception 'The plan is locked during recap.'; end if;
    a:=public.workspace_plan(p_id,p_payload);
    old:=coalesce(nullif(d->'planProposal','null'),d->'plan');
    for item in select value from jsonb_array_elements(coalesce(old->'deliverables','[]')) loop
      if not exists(select 1 from jsonb_array_elements(a->'deliverables') x where x->>'id'=item->>'id') then raise exception 'Archive existing deliverables instead of deleting them.'; end if;
      for t in select value from jsonb_array_elements(item->'tasks') loop
        if not exists(select 1 from jsonb_array_elements(a->'deliverables') x cross join lateral jsonb_array_elements(x->'tasks') y where y->>'id'=t->>'id' and x->>'id'=item->>'id') then raise exception 'Archive existing tasks instead of deleting them.'; end if;
      end loop;
    end loop;
    v:=coalesce((d->'plan'->>'version')::integer,0)+1;
    a:=a||jsonb_build_object('version',v,'approvals','[]'::jsonb,'authorId',uid,'reason',coalesce(p_payload->>'reason',''));
    if p.phase='active' then
      if length(trim(coalesce(p_payload->>'reason',''))) not between 1 and 1000 then raise exception 'Explain the proposed change.'; end if;
      d:=jsonb_set(d,'{planProposal}',a);
    else d:=jsonb_set(d,'{plan}',a); end if;
    detail:='Saved team plan v'||v||'. Team approvals reset.'; snapshot:=a;
  when 'approve_plan' then
    if p.phase not in ('draft','active') then raise exception 'Plan approvals are closed.'; end if;
    a:=case when p.phase='draft' then d->'plan' else d->'planProposal' end;
    if a is null or a='null'::jsonb then raise exception 'There is no plan to approve.'; end if;
    if n<2 then raise exception 'Invite at least one teammate before agreeing.'; end if;
    if not exists(select 1 from jsonb_array_elements(a->'deliverables') x where not (x->>'archived')::boolean) then raise exception 'Add at least one deliverable.'; end if;
    approvals:=a->'approvals';
    if approvals ? uid then raise exception 'You already agreed to this version.'; end if;
    a:=jsonb_set(a,'{approvals}',approvals||jsonb_build_array(uid));
    if jsonb_array_length(a->'approvals')=n then
      d:=jsonb_set(jsonb_set(d,'{plan}',a),'{planProposal}','null'); p.phase:='active';
      detail:='Everyone agreed. Team plan v'||(a->>'version')||' is active.';
    elsif p.phase='draft' then d:=jsonb_set(d,'{plan}',a); detail:='Agreed to team plan.';
    else d:=jsonb_set(d,'{planProposal}',a); detail:='Agreed to proposed plan change.'; end if;
    snapshot:=a;
  when 'withdraw_plan' then
    if p.phase<>'active' or d->'planProposal'->>'authorId' is distinct from uid then raise exception 'Only the proposal author can withdraw it.'; end if;
    d:=jsonb_set(d,'{planProposal}','null');detail:='Withdrew plan change.';
  when 'toggle_task' then
    if p.phase<>'active' then raise exception 'Tasks can be updated while the project is active.'; end if;
    tid:=p_payload->>'taskId';
    select y into t from jsonb_array_elements(d->'plan'->'deliverables') x cross join lateral jsonb_array_elements(x->'tasks') y where not (x->>'archived')::boolean and not (y->>'archived')::boolean and y->>'id'=tid;
    if t is null or t->>'ownerId'<>uid then raise exception 'Only the task owner can update this task.'; end if;
    if jsonb_typeof(p_payload->'done') is distinct from 'boolean' then raise exception 'Choose To do or Done.'; end if;
    item:=jsonb_build_object('done',p_payload->'done','by',uid,'at',now());
    d:=jsonb_set(d,'{checks}',coalesce(d->'checks','{}')||jsonb_build_object(tid,item));
    detail:=(t->>'title')||case when (p_payload->>'done')::boolean then ': Done.' else ': To do.' end; snapshot:=jsonb_build_object('taskId',tid,'completion',item);
  when 'complete_deliverable' then
    if p.phase<>'active' then raise exception 'Deliverables can be updated while the project is active.'; end if;
    tid:=p_payload->>'deliverableId';
    if not exists(select 1 from jsonb_array_elements(d->'plan'->'deliverables') x where x->>'id'=tid and not (x->>'archived')::boolean) then raise exception 'Deliverable not found.'; end if;
    if jsonb_typeof(p_payload->'done') is distinct from 'boolean' then raise exception 'Choose To do or Done.'; end if;
    item:=jsonb_build_object('done',p_payload->'done','by',uid,'at',now());
    d:=jsonb_set(d,'{completions}',coalesce(d->'completions','{}')||jsonb_build_object(tid,item));
    detail:=case when (p_payload->>'done')::boolean then 'Marked deliverable complete.' else 'Reopened deliverable.' end;snapshot:=jsonb_build_object('deliverableId',tid,'completion',item);
  when 'add_comment' then
    tid:=p_payload->>'deliverableId';
    if not exists(select 1 from jsonb_array_elements(d->'plan'->'deliverables') x where x->>'id'=tid) then raise exception 'Deliverable not found.'; end if;
    if length(trim(coalesce(p_payload->>'text',''))) not between 1 and 2000 then raise exception 'Write a comment of up to 2000 characters.'; end if;
    if jsonb_array_length(coalesce(d->'comments','[]'))>=500 then raise exception 'This project has reached its comment limit.'; end if;
    item:=jsonb_build_object('id',gen_random_uuid(),'deliverableId',tid,'text',trim(p_payload->>'text'),'authorId',uid,'at',now());
    d:=jsonb_set(d,'{comments}',coalesce(d->'comments','[]')||jsonb_build_array(item)); detail:='Added a deliverable comment.';
  when 'open_recap' then
    if p.phase<>'active' or d->'plan' is null then raise exception 'Agree to the team plan first.'; end if;
    if (now() at time zone 'Asia/Singapore')::date<=p.due_date then raise exception 'The recap opens after the project deadline (Singapore time).'; end if;
    if d->'planProposal' is not null and d->'planProposal'<>'null'::jsonb then raise exception 'Resolve the proposed plan change first.'; end if;
    p.phase:='review';detail:='Opened post-project surveys. Task updates are now locked.';
  when 'submit_account' then
    if p.phase<>'review' or d->'plan' is null then raise exception 'The project recap is not open.'; end if;
    if length(trim(coalesce(p_payload->>'note',''))) not between 1 and 2000 then raise exception 'Describe your contribution in up to 2000 characters.'; end if;
    if exists(select 1 from public.workspace_reviews where workspace_id=p_id and user_id=auth.uid()) then raise exception 'Your survey has already been submitted.'; end if;
    insert into public.workspace_reviews values(p_id,auth.uid(),jsonb_build_object('note',trim(p_payload->>'note'),'splits','{}'::jsonb,'disputedTasks','[]'::jsonb),now());
    detail:='Submitted a private contribution account.';
  end case;
  update public.workspaces set data=d,phase=p.phase,revision=revision+1 where id=p_id;
  insert into public.workspace_events(workspace_id,user_id,kind,detail,snapshot) values(p_id,auth.uid(),p_action,detail,snapshot);
  return public.workspace_snapshot(p_id);
end $$;
revoke all on function public.workspace_command(uuid,integer,text,jsonb) from public,anon;
grant execute on function public.workspace_command(uuid,integer,text,jsonb) to authenticated;

create or replace function public.workspace_list() returns jsonb language sql security definer set search_path = '' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'dueDate',w.due_date,'phase',w.phase,'course',coalesce(w.data->'plan'->>'course',''),
  'upcoming',(select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','title',x->>'title','dueDate',x->>'dueDate') order by x->>'dueDate'),'[]') from jsonb_array_elements(coalesce(w.data->'plan'->'deliverables','[]')) x where not (x->>'archived')::boolean and coalesce((w.data->'completions'->(x->>'id')->>'done')::boolean,false)=false)) order by w.created_at desc),'[]')
from public.workspaces w join public.workspace_members m on m.workspace_id=w.id where m.user_id=auth.uid();
$$;

-- Joining a draft invalidates the new plan's approvals as well as the legacy agreement.
create or replace function public.workspace_join(p_code text,p_member_name text) returns jsonb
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
 p.data:=jsonb_set(p.data,'{agreement,approvals}','[]');
 if p.data->'plan' is not null then p.data:=jsonb_set(p.data,'{plan,approvals}','[]'); end if;
 update public.workspaces set revision=revision+1,data=p.data where id=p.id;
 insert into public.workspace_events(workspace_id,user_id,kind,detail) values(p.id,auth.uid(),'joined','Joined the team. Initial approvals reset for the new team.');
 return public.workspace_snapshot(p.id);
end $$;
