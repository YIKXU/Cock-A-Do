-- Small task additions live directly in the workspace; shared scope changes still use approvals.
-- Keep the previous dispatcher private so all its authorization rules remain in place.
alter function public.workspace_command(uuid,integer,text,jsonb) rename to workspace_command_before_quick_tasks;
revoke all on function public.workspace_command_before_quick_tasks(uuid,integer,text,jsonb) from public,anon,authenticated;
create function public.workspace_command(p_id uuid,p_revision integer,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.workspaces; d jsonb; item jsonb; existing jsonb; target jsonb; proposed jsonb; idx integer; proposal_idx integer; uid text:=auth.uid()::text; tid text; did text; due date;
begin
 if p_action<>'add_task' then return public.workspace_command_before_quick_tasks(p_id,p_revision,p_action,p_payload); end if;
 select * into p from public.workspaces where id=p_id for update;
 if uid is null or not found or not exists(select 1 from public.workspace_members where workspace_id=p_id and user_id=auth.uid()) then raise exception 'You are not a member of this project.'; end if;
 if p_revision is distinct from p.revision then raise exception 'This project changed. Refresh and try again.'; end if;
 if p.phase not in ('draft','active') then raise exception 'Tasks cannot be added during recap or after closing.'; end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>10000 then raise exception 'Invalid task.'; end if;
 d:=p.data; did:=p_payload->>'deliverableId';tid:=p_payload->>'id';
 if coalesce(tid,'')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Each task needs a valid ID.'; end if;
 if length(trim(coalesce(p_payload->>'title',''))) not between 1 and 150 then raise exception 'Give the task a title of up to 150 characters.'; end if;
 if not exists(select 1 from public.workspace_members where workspace_id=p_id and user_id::text=p_payload->>'ownerId') then raise exception 'Choose a teammate for the task.'; end if;
 select value,ordinality::integer-1 into target,idx from jsonb_array_elements(d->'plan'->'deliverables') with ordinality where value->>'id'=did and not (value->>'archived')::boolean;
 if target is null then raise exception 'Deliverable not found.'; end if;
 due:=(p_payload->>'dueDate')::date;
 if due is null or due>(target->>'dueDate')::date then raise exception 'Task target must be on or before the deliverable deadline.'; end if;
 select y into existing from jsonb_array_elements(d->'plan'->'deliverables') x cross join lateral jsonb_array_elements(x->'tasks') y where y->>'id'=tid;
 if existing is not null then
  if existing->>'addedBy'=uid and existing->>'title'=trim(p_payload->>'title') and existing->>'ownerId'=p_payload->>'ownerId' and existing->>'dueDate'=p_payload->>'dueDate' and exists(select 1 from jsonb_array_elements(target->'tasks') t where t->>'id'=tid) then return public.workspace_snapshot(p_id); end if;
  raise exception 'This task ID already exists.';
 end if;
 if exists(select 1 from jsonb_array_elements(d->'plan'->'deliverables') x where x->>'id'=tid) then raise exception 'This task ID already exists.'; end if;
 if coalesce((d->'completions'->did->>'done')::boolean,false) then raise exception 'Reopen the deliverable before adding a task.'; end if;
 if jsonb_array_length(target->'tasks')>=50 then raise exception 'Use up to 50 tasks per deliverable.'; end if;
 item:=jsonb_build_object('id',tid,'title',trim(p_payload->>'title'),'ownerId',p_payload->>'ownerId','dueDate',due,'archived',false,'addedBy',uid,'addedAt',now());
 d:=jsonb_set(d,array['plan','deliverables',idx::text,'tasks'],(target->'tasks')||jsonb_build_array(item));
 if p.phase='draft' then
  d:=jsonb_set(d,'{plan,approvals}','[]');
  d:=jsonb_set(d,'{plan,version}',to_jsonb((d->'plan'->>'version')::integer+1));
 elsif d->'planProposal' is not null and d->'planProposal'<>'null'::jsonb then
  select value,ordinality::integer-1 into proposed,proposal_idx from jsonb_array_elements(d->'planProposal'->'deliverables') with ordinality where value->>'id'=did;
  if proposed is not null then d:=jsonb_set(d,array['planProposal','deliverables',proposal_idx::text,'tasks'],(proposed->'tasks')||jsonb_build_array(item)); end if;
 end if;
 update public.workspaces set data=d,revision=revision+1 where id=p_id;
 insert into public.workspace_events(workspace_id,user_id,kind,detail,snapshot) values(p_id,auth.uid(),'add_task','Added task: '||(item->>'title')||'.',jsonb_build_object('deliverableId',did,'task',item));
 return public.workspace_snapshot(p_id);
end $$;
revoke all on function public.workspace_command(uuid,integer,text,jsonb) from public,anon;
grant execute on function public.workspace_command(uuid,integer,text,jsonb) to authenticated;
