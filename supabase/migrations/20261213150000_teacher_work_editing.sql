-- A renewable lease serializes teacher edits with student writes on the same row.
-- The epoch survives release/expiry, fencing off delayed student requests.
alter table public.student_work
  add column teacher_edit_epoch bigint not null default 0,
  add column teacher_edit_owner uuid references public.profiles(id) on delete set null,
  add column teacher_edit_token uuid,
  add column teacher_edit_expires_at timestamptz;

create function private.check_work_edit_lease()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_epoch text;
begin
  if auth.role() = 'authenticated' and auth.uid() = old.student_id then
    if old.teacher_edit_owner is not null and old.teacher_edit_expires_at > clock_timestamp() then
      raise exception 'Teacher is editing this work' using errcode = 'P0001';
    end if;
    v_epoch := (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb)->>'x-work-edit-epoch';
    if (old.teacher_edit_epoch > 0 or v_epoch is not null)
      and v_epoch is distinct from old.teacher_edit_epoch::text then
      raise exception 'Work edit epoch changed; reload work before saving' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger student_work_edit_lease before update on public.student_work
  for each row execute function private.check_work_edit_lease();
revoke all on function private.check_work_edit_lease() from public;

create function public.student_work_snapshot(p_exercise_id uuid)
returns table(work jsonb, teacher_editing boolean)
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(w), w.teacher_edit_owner is not null and coalesce(w.teacher_edit_expires_at > now(), false)
  from public.student_work w
  where w.student_id = auth.uid() and w.exercise_id = p_exercise_id
$$;
revoke all on function public.student_work_snapshot(uuid) from public, anon;
grant execute on function public.student_work_snapshot(uuid) to authenticated;

create function public.teacher_edit_work(
  p_class_id uuid, p_student_id uuid, p_exercise_id uuid,
  p_token uuid, p_action text, p_code text default null
)
returns setof public.student_work
language plpgsql security definer set search_path = '' as $$
declare v_work public.student_work; v_starter text;
begin
  if p_token is null or p_action is null or p_action not in ('start', 'heartbeat', 'save', 'finish')
    or not private.is_current_session() or not (private.is_teacher() or private.is_admin()) then
    raise exception 'Forbidden';
  end if;
  -- Recheck group membership, teacher assignment and the student's available
  -- curriculum on every operation, including heartbeat and save.
  select e.starter_code into v_starter
    from public.class_student_exercises(p_class_id) e
    join public.exercises x on x.id = e.id
    where e.student_id = p_student_id and e.id = p_exercise_id and x.kind = 'exercise';
  if not found then raise exception 'Work unavailable'; end if;

  if p_action = 'start' then
    insert into public.student_work(student_id, exercise_id, code)
      values(p_student_id, p_exercise_id, v_starter) on conflict do nothing;
  end if;
  select * into v_work from public.student_work
    where student_id = p_student_id and exercise_id = p_exercise_id for update;
  if not found then raise exception 'Work unavailable'; end if;

  if p_action = 'start' then
    if v_work.teacher_edit_owner is not null and v_work.teacher_edit_expires_at > clock_timestamp() then
      if v_work.teacher_edit_owner <> auth.uid() or v_work.teacher_edit_token <> p_token then
        raise exception 'Another teacher is editing this work';
      end if;
    else
      v_work.teacher_edit_epoch := v_work.teacher_edit_epoch + 1;
    end if;
    update public.student_work set teacher_edit_owner = auth.uid(), teacher_edit_token = p_token,
      teacher_edit_expires_at = clock_timestamp() + interval '60 seconds', teacher_edit_epoch = v_work.teacher_edit_epoch
      where student_id = p_student_id and exercise_id = p_exercise_id returning * into v_work;
  else
    if v_work.teacher_edit_owner is distinct from auth.uid() or v_work.teacher_edit_token is distinct from p_token
      or v_work.teacher_edit_expires_at is null or v_work.teacher_edit_expires_at <= clock_timestamp() then
      raise exception 'Edit lease expired';
    end if;
    if p_action = 'save' then
      if p_code is null then raise exception 'Code required'; end if;
      -- Teacher changes never alter completion or the student's run history.
      update public.student_work set code = p_code, teacher_edit_expires_at = clock_timestamp() + interval '60 seconds'
        where student_id = p_student_id and exercise_id = p_exercise_id returning * into v_work;
    elsif p_action = 'heartbeat' then
      update public.student_work set teacher_edit_expires_at = clock_timestamp() + interval '60 seconds'
        where student_id = p_student_id and exercise_id = p_exercise_id returning * into v_work;
    else
      update public.student_work set teacher_edit_owner = null, teacher_edit_token = null, teacher_edit_expires_at = null
        where student_id = p_student_id and exercise_id = p_exercise_id returning * into v_work;
    end if;
  end if;
  return next v_work;
end $$;
revoke all on function public.teacher_edit_work(uuid, uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.teacher_edit_work(uuid, uuid, uuid, uuid, text, text) to authenticated;
