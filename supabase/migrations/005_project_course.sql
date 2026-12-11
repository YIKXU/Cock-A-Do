-- Capture optional course metadata atomically with project creation.
-- The original three-argument endpoint stays available for older clients.
create function public.workspace_create(p_name text,p_due date,p_member_name text,p_course text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p jsonb; pid uuid;
begin
  if length(trim(coalesce(p_course,'')))>60 then raise exception 'Keep the course name under 60 characters.'; end if;
  p:=public.workspace_create(p_name,p_due,p_member_name);
  pid:=(p->>'id')::uuid;
  update public.workspaces set data=jsonb_set(data,'{course}',to_jsonb(trim(coalesce(p_course,'')))) where id=pid;
  return public.workspace_snapshot(pid);
end $$;
revoke all on function public.workspace_create(text,date,text,text) from public,anon;
grant execute on function public.workspace_create(text,date,text,text) to authenticated;

create or replace function public.workspace_list() returns jsonb language sql security definer set search_path = '' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'dueDate',w.due_date,'phase',w.phase,'course',coalesce(w.data->>'course',w.data->'plan'->>'course',''),
  'upcoming',(select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','title',x->>'title','dueDate',x->>'dueDate') order by x->>'dueDate'),'[]') from jsonb_array_elements(coalesce(w.data->'plan'->'deliverables','[]')) x where not (x->>'archived')::boolean and coalesce((w.data->'completions'->(x->>'id')->>'done')::boolean,false)=false)) order by w.created_at desc),'[]')
from public.workspaces w join public.workspace_members m on m.workspace_id=w.id where m.user_id=auth.uid();
$$;
