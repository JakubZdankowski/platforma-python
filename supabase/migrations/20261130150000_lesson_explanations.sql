-- A lesson item keeps its identity/work when its presentation changes.
alter table public.exercises add column kind text not null default 'exercise'
  check (kind in ('exercise','explanation'));
grant insert(kind), update(kind) on public.exercises to authenticated;

-- Reuse the existing validation, permissions and non-destructive reconciliation.
-- Private schema is not exposed through the Data API; no new privileged entry point.
alter function public.save_material(uuid,text,jsonb,text) set schema private;
alter function private.save_material(uuid,text,jsonb,text) rename to save_material_content;
alter function public.save_notebook(uuid,text,text,jsonb,text) set schema private;
alter function private.save_notebook(uuid,text,text,jsonb,text) rename to save_notebook_content;

create function private.check_lesson_item_kinds(items jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare item jsonb;
begin
  if coalesce(jsonb_typeof(items),'') <> 'array' then raise exception 'Invalid lesson items'; end if;
  for item in select value from jsonb_array_elements(items) loop
    if item ? 'kind' then
      if jsonb_typeof(item->'kind') <> 'string' or item->>'kind' not in ('exercise','explanation') then raise exception 'Invalid lesson item kind'; end if;
      if item->>'kind'='explanation' and coalesce(item->>'id','')='' and coalesce(item->>'slug','')='' then raise exception 'Explanation requires a stable key'; end if;
    end if;
  end loop;
end $$;

create function private.write_lesson_item_kinds(lesson_uuid uuid, items jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare item jsonb;
begin
  for item in select value from jsonb_array_elements(items) loop
    -- Omitted kinds from old clients preserve the existing kind.
    if item ? 'kind' then
      if coalesce(item->>'slug','')<>'' then
        update public.exercises set kind=item->>'kind' where lesson_id=lesson_uuid and slug=item->>'slug';
      elsif coalesce(item->>'id','')<>'' then
        update public.exercises set kind=item->>'kind' where lesson_id=lesson_uuid and id=(item->>'id')::uuid;
      end if;
    end if;
  end loop;
end $$;

create or replace function public.save_material(p_lesson_id uuid, p_title text, p_exercises jsonb, p_status text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare lesson_uuid uuid;
begin
  perform private.check_lesson_item_kinds(p_exercises);
  if p_status is null or p_status not in ('draft','pending','approved') or (p_status='approved' and not private.is_admin()) then raise exception 'Forbidden status'; end if;
  -- Apply the kind while a teacher can still edit; publish atomically afterwards.
  lesson_uuid := private.save_material_content(p_lesson_id,p_title,p_exercises,'draft');
  perform private.write_lesson_item_kinds(lesson_uuid,p_exercises);
  update public.lessons set publication_status=p_status where id=lesson_uuid;
  return lesson_uuid;
end $$;

create or replace function public.save_notebook(p_teacher_id uuid, p_slug text, p_title text, p_exercises jsonb, p_status text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare lesson_uuid uuid;
begin
  perform private.check_lesson_item_kinds(p_exercises);
  if p_status is null or p_status not in ('draft','pending','approved') then raise exception 'Forbidden status'; end if;
  if coalesce(auth.role(),'')<>'service_role' then
    if p_status='approved' and not private.is_admin() then raise exception 'Forbidden status'; end if;
  end if;
  lesson_uuid := private.save_notebook_content(p_teacher_id,p_slug,p_title,p_exercises,'draft');
  perform private.write_lesson_item_kinds(lesson_uuid,p_exercises);
  update public.lessons set publication_status=p_status where id=lesson_uuid;
  return lesson_uuid;
end $$;

revoke all on function public.save_material(uuid,text,jsonb,text), public.save_notebook(uuid,text,text,jsonb,text),
  private.check_lesson_item_kinds(jsonb), private.write_lesson_item_kinds(uuid,jsonb) from public,anon;
grant execute on function public.save_material(uuid,text,jsonb,text), public.save_notebook(uuid,text,text,jsonb,text),
  private.check_lesson_item_kinds(jsonb), private.write_lesson_item_kinds(uuid,jsonb) to authenticated,service_role;
