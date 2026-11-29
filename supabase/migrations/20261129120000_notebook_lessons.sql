-- Stable keys for Markdown round trips. Neither function changes student_work.
-- Existing editors keep the original save_material signature and explicit deletion behavior.
create or replace function public.save_material(p_lesson_id uuid, p_title text, p_exercises jsonb, p_status text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  lesson_uuid uuid := p_lesson_id; item jsonb; n integer := 0; exercise_uuid uuid; exercise_slug text;
  current_status text; normalized jsonb := '[]'::jsonb; retained uuid[] := '{}'::uuid[]; keys text[] := '{}'::text[];
begin
  if not private.is_current_session() or not (private.is_admin() or private.is_teacher()) then raise exception 'Forbidden'; end if;
  if p_status is null or p_status not in ('draft','pending','approved') or (p_status='approved' and not private.is_admin()) then raise exception 'Forbidden status'; end if;
  if coalesce(length(btrim(p_title)),0) not between 1 and 200 or coalesce(jsonb_typeof(p_exercises),'') <> 'array' then raise exception 'Invalid material'; end if;
  if lesson_uuid is null then
    insert into public.lessons(teacher_id,slug,title,publication_status)
      values(auth.uid(),'lesson-' || replace(gen_random_uuid()::text,'-',''), btrim(p_title),'draft') returning id into lesson_uuid;
  else
    select publication_status into current_status from public.lessons where id=lesson_uuid for update;
    if current_status is null or (not private.is_admin() and (current_status <> 'draft' or not private.can_edit_lesson(lesson_uuid))) then raise exception 'Material is locked'; end if;
    update public.lessons set title=btrim(p_title),publication_status='draft' where id=lesson_uuid;
  end if;

  -- Resolve and validate every identity BEFORE deleting anything. Older clients may omit slug.
  for item in select value from jsonb_array_elements(p_exercises) loop
    if coalesce(length(btrim(item->>'title')),0) not between 1 and 200 or coalesce(length(btrim(item->>'markdown')),0)=0
      or coalesce(item->>'runtime','') not in ('python-console','python-turtle')
      or (item ? 'hidden' and jsonb_typeof(item->'hidden') <> 'boolean') then raise exception 'Invalid exercise'; end if;
    exercise_uuid := nullif(item->>'id','')::uuid;
    exercise_slug := nullif(item->>'slug','');
    if item ? 'slug' and (exercise_slug is null or exercise_slug !~ '^[a-z0-9][a-z0-9_-]*$') then raise exception 'Invalid exercise key'; end if;
    if exercise_uuid is not null then
      select slug into exercise_slug from public.exercises where id=exercise_uuid and lesson_id=lesson_uuid;
      if not found or (item ? 'slug' and item->>'slug' <> exercise_slug) then raise exception 'Exercise identity mismatch'; end if;
    elsif exercise_slug is not null then
      select id into exercise_uuid from public.exercises where lesson_id=lesson_uuid and slug=exercise_slug;
    else
      exercise_slug := 'exercise-' || replace(gen_random_uuid()::text,'-','');
    end if;
    if exercise_slug = any(keys) or exercise_uuid = any(retained) then raise exception 'Duplicate exercise key'; end if;
    keys := array_append(keys,exercise_slug);
    if exercise_uuid is not null then retained := array_append(retained,exercise_uuid); end if;
    normalized := normalized || jsonb_build_array(item || jsonb_build_object('id',exercise_uuid,'slug',exercise_slug));
  end loop;
  delete from public.exercises where lesson_id=lesson_uuid and not (id = any(retained));
  for item in select value from jsonb_array_elements(normalized) loop
    exercise_uuid := (item->>'id')::uuid;
    if exercise_uuid is null then
      insert into public.exercises(lesson_id,slug,title,position,instructions_markdown,starter_code,runtime_type,is_hidden)
        values(lesson_uuid,item->>'slug',btrim(item->>'title'),n,item->>'markdown',coalesce(item->>'code',''),item->>'runtime',coalesce((item->>'hidden')::boolean,false));
    else
      update public.exercises set title=btrim(item->>'title'),position=n,instructions_markdown=item->>'markdown',starter_code=coalesce(item->>'code',''),runtime_type=item->>'runtime',is_hidden=coalesce((item->>'hidden')::boolean,is_hidden)
        where id=exercise_uuid and lesson_id=lesson_uuid;
    end if;
    n := n + 1;
  end loop;
  update public.lessons set publication_status=p_status where id=lesson_uuid;
  return lesson_uuid;
end $$;

-- A notebook is reconciled by (owner, lesson slug, exercise slug), atomically.
-- Staff use their normal RLS permissions; the CLI uses the trusted service role.
create or replace function public.save_notebook(p_teacher_id uuid, p_slug text, p_title text, p_exercises jsonb, p_status text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  trusted boolean := coalesce(auth.role(),'') = 'service_role';
  lesson_uuid uuid; current_status text; item jsonb; keys text[] := '{}'::text[]; n integer := 0;
begin
  if not trusted then
    if not private.is_current_session() or not (private.is_admin() or (private.is_teacher() and p_teacher_id=auth.uid())) then raise exception 'Forbidden'; end if;
  end if;
  if not exists(select 1 from public.profiles where id=p_teacher_id and role in ('admin','teacher')) then raise exception 'Invalid owner'; end if;
  if p_status is null or p_status not in ('draft','pending','approved') then raise exception 'Forbidden status'; end if;
  if not trusted then
    if p_status='approved' and not private.is_admin() then raise exception 'Forbidden status'; end if;
  end if;
  if coalesce(p_slug,'') !~ '^[a-z0-9][a-z0-9_-]*$' or coalesce(length(btrim(p_title)),0) not between 1 and 200
    or coalesce(jsonb_typeof(p_exercises),'') <> 'array' then raise exception 'Invalid notebook'; end if;
  if jsonb_array_length(p_exercises) < 1 then raise exception 'Notebook requires a step'; end if;
  for item in select value from jsonb_array_elements(p_exercises) loop
    if coalesce(item->>'slug','') !~ '^[a-z0-9][a-z0-9_-]*$'
      or coalesce(length(btrim(item->>'title')),0) not between 1 and 200
      or coalesce(length(btrim(item->>'markdown')),0)=0
      or coalesce(item->>'runtime','') not in ('python-console','python-turtle')
      or coalesce(jsonb_typeof(item->'hidden'),'') <> 'boolean'
      or coalesce(jsonb_typeof(item->'code'),'') <> 'string' then raise exception 'Invalid notebook step'; end if;
    if item->>'slug' = any(keys) then raise exception 'Duplicate notebook step key'; end if;
    keys := array_append(keys,item->>'slug');
  end loop;

  select id,publication_status into lesson_uuid,current_status from public.lessons
    where teacher_id=p_teacher_id and slug=p_slug for update;
  if lesson_uuid is null then
    insert into public.lessons(teacher_id,slug,title,publication_status)
      values(p_teacher_id,p_slug,btrim(p_title),'draft') on conflict(teacher_id,slug) do nothing;
    select id,publication_status into lesson_uuid,current_status from public.lessons
      where teacher_id=p_teacher_id and slug=p_slug for update;
  end if;
  if lesson_uuid is null then raise exception 'Material is locked'; end if;
  if not trusted then
    if not private.can_edit_lesson(lesson_uuid) then raise exception 'Material is locked'; end if;
  end if;
  update public.lessons set title=btrim(p_title),publication_status='draft' where id=lesson_uuid;
  -- Hiding avoids ON DELETE CASCADE on students' saved work, including concurrent additions.
  update public.exercises set is_hidden=true where lesson_id=lesson_uuid and not (slug = any(keys));
  for item in select value from jsonb_array_elements(p_exercises) loop
    insert into public.exercises(lesson_id,slug,title,position,instructions_markdown,starter_code,runtime_type,is_hidden)
      values(lesson_uuid,item->>'slug',btrim(item->>'title'),n,item->>'markdown',item->>'code',item->>'runtime',(item->>'hidden')::boolean)
      on conflict(lesson_id,slug) do update set title=excluded.title,position=excluded.position,
        instructions_markdown=excluded.instructions_markdown,starter_code=excluded.starter_code,
        runtime_type=excluded.runtime_type,is_hidden=excluded.is_hidden;
    n := n + 1;
  end loop;
  update public.lessons set publication_status=p_status where id=lesson_uuid;
  return lesson_uuid;
end $$;
revoke all on function public.save_notebook(uuid,text,text,jsonb,text) from public,anon;
grant execute on function public.save_notebook(uuid,text,text,jsonb,text) to authenticated,service_role;
