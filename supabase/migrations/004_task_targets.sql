-- Flexible personal target dates, without changing agreed shared deadlines.
create or replace function public.workspace_command(p_id uuid,p_revision integer,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.workspaces; d jsonb; a jsonb; old jsonb; item jsonb; t jsonb; tid text; uid text:=auth.uid()::text;
  detail text; n integer; v integer; approvals jsonb; snapshot jsonb;
begin
  if p_action not in ('save_plan','approve_plan','withdraw_plan','toggle_task','set_task_target','complete_deliverable','add_comment','open_recap','submit_account') then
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
  when 'set_task_target' then
    if p.phase<>'active' then raise exception 'Tasks can be updated while the project is active.'; end if;
    tid:=p_payload->>'taskId';
    select x into a from jsonb_array_elements(d->'plan'->'deliverables') x cross join lateral jsonb_array_elements(x->'tasks') y where not (x->>'archived')::boolean and not (y->>'archived')::boolean and y->>'id'=tid and y->>'ownerId'=uid;
    if a is null then raise exception 'Only the task owner can update this task.'; end if;
    if (p_payload->>'date')::date is null or (p_payload->>'date')::date>(a->>'dueDate')::date then raise exception 'Choose a target on or before the deliverable deadline.'; end if;
    d:=jsonb_set(d,'{targetDates}',coalesce(d->'targetDates','{}')||jsonb_build_object(tid,p_payload->>'date'));
    detail:='Updated personal task target to '||(p_payload->>'date')||'. The shared deadline is unchanged.';snapshot:=p_payload;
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
