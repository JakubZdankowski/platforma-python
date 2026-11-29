import { expect, it } from 'vitest';
import { sessionFixture } from './sessionFixture';
import { anonClient } from './localSupabase';
import { signInStudentAccount, signInTeacher } from '../../src/auth/authService';

it('notebook imports preserve UUIDs and every work field, hide omissions and reject invalid updates atomically', async () => {
  const f = await sessionFixture('admin');
  const staff = anonClient(), student = anonClient();
  try {
    expect(await signInTeacher(staff, f.teacherEmail, f.password)).toBeNull();
    expect(await signInStudentAccount(student, f.username, f.password)).toBeNull();
    const exercise = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const fields = { student_id: f.studentId, exercise_id: exercise.id, code: '# praca ucznia\nprint("ąęł")', status: 'completed',
      last_run_at: '2026-11-01T10:00:00Z', last_run_success: false, last_error_type: 'ValueError', last_error_summary: 'Zachowany błąd' };
    const inserted = await f.admin.from('student_work').insert(fields).select('*').single();
    expect(inserted.error).toBeNull();
    const originalWork = inserted.data;
    const first = { slug: exercise.slug, title: 'Zmieniony tytuł', markdown: '### Nowa instrukcja\n\nKod.', code: '# nowy starter', runtime: 'python-console', hidden: false };
    const second = { ...first, slug: 'new-step', title: 'Nowy krok', runtime: 'python-turtle' };
    const args = { p_teacher_id: f.teacherId, p_slug: 'session-test', p_title: 'Nowy tytuł lekcji', p_status: 'approved' };
    const saved = await staff.rpc('save_notebook', { ...args, p_exercises: [second, first] });
    expect(saved.error).toBeNull();
    expect(saved.data).toBe(exercise.lesson_id);
    const rows = await f.admin.from('exercises').select('*').eq('lesson_id', exercise.lesson_id).order('position');
    expect(rows.data?.map(e => e.slug)).toEqual(['new-step', exercise.slug]);
    expect(rows.data?.[1]?.id).toBe(exercise.id);
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', exercise.id).single()).data).toEqual(originalWork);

    expect((await staff.rpc('save_notebook', { ...args, p_exercises: [second] })).error).toBeNull();
    expect((await f.admin.from('exercises').select('is_hidden').eq('id', exercise.id).single()).data?.is_hidden).toBe(true);
    expect((await student.from('exercises').select('id').eq('id', exercise.id)).data).toEqual([]);
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', exercise.id).single()).data).toEqual(originalWork);

    // The trusted CLI path uses the same transaction and restores the same identity.
    expect((await f.admin.rpc('save_notebook', { ...args, p_exercises: [first, second] })).error).toBeNull();
    expect((await student.from('exercises').select('id').eq('id', exercise.id).single()).data?.id).toBe(exercise.id);
    const snapshot = (await f.admin.from('exercises').select('*').eq('lesson_id', exercise.lesson_id).order('position')).data;
    for (const invalid of [[first, first], [{ ...first, slug: 'Invalid Key' }], [{ ...first, hidden: 'false' }]]) {
      expect((await staff.rpc('save_notebook', { ...args, p_title: 'Must roll back', p_exercises: invalid })).error).not.toBeNull();
      expect((await f.admin.from('exercises').select('*').eq('lesson_id', exercise.lesson_id).order('position')).data).toEqual(snapshot);
      expect((await f.admin.from('lessons').select('title').eq('id', exercise.lesson_id).single()).data?.title).toBe(args.p_title);
    }
    expect((await student.rpc('save_notebook', { ...args, p_exercises: [first] })).error).not.toBeNull();
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', exercise.id).single()).data).toEqual(originalWork);
  } finally { await Promise.all([staff.auth.signOut(), student.auth.signOut()]); await f.cleanup(); }
});

it('new step keys survive website saves and older editors remain compatible', async () => {
  const f = await sessionFixture('admin');
  const staff = anonClient();
  try {
    expect(await signInTeacher(staff, f.teacherEmail, f.password)).toBeNull();
    const exercise = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const original = { id: exercise.id, title: exercise.title, markdown: exercise.instructions_markdown, code: exercise.starter_code, runtime: exercise.runtime_type };
    const addition = { title: 'Dodane w WWW', slug: 'stable-website-step', markdown: 'Instrukcja', code: '', runtime: 'python-console' };
    const args = { p_lesson_id: exercise.lesson_id, p_title: 'Lekcja', p_status: 'approved' };
    expect((await staff.rpc('save_material', { ...args, p_exercises: [original, addition] })).error).toBeNull();
    const added = (await f.admin.from('exercises').select('*').eq('lesson_id', exercise.lesson_id).eq('slug', addition.slug).single()).data!;
    expect(added).toBeTruthy();
    expect((await staff.rpc('save_material', { ...args, p_exercises: [addition, original] })).error).toBeNull();
    expect((await f.admin.from('exercises').select('id').eq('lesson_id', exercise.lesson_id).eq('slug', addition.slug).single()).data?.id).toBe(added.id);
    expect((await staff.rpc('save_material', { ...args, p_exercises: [{ ...original, slug: 'mismatched' }] })).error).not.toBeNull();
    expect((await f.admin.from('exercises').select('id').eq('lesson_id', exercise.lesson_id)).data).toHaveLength(2);
  } finally { await staff.auth.signOut(); await f.cleanup(); }
});

it('teachers can import their drafts but cannot change approved lessons, approve content or impersonate another owner', async () => {
  const f = await sessionFixture();
  const teacher = anonClient();
  try {
    expect(await signInTeacher(teacher, f.teacherEmail, f.password)).toBeNull();
    const exercise = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const step = { slug: exercise.slug, title: exercise.title, markdown: exercise.instructions_markdown, code: exercise.starter_code, runtime: exercise.runtime_type, hidden: false };
    const args = { p_teacher_id: f.teacherId, p_slug: 'session-test', p_title: 'Szkic nauczyciela', p_exercises: [step], p_status: 'draft' };
    expect((await teacher.rpc('save_notebook', args)).error).not.toBeNull();
    expect((await f.admin.from('lessons').update({ publication_status: 'draft' }).eq('id', exercise.lesson_id)).error).toBeNull();
    expect((await teacher.rpc('save_notebook', { ...args, p_status: 'approved' })).error).not.toBeNull();
    expect((await teacher.rpc('save_notebook', { ...args, p_teacher_id: f.studentId, p_slug: 'other-owner' })).error).not.toBeNull();
    const saved = await teacher.rpc('save_notebook', args);
    expect(saved.error).toBeNull();
    expect(saved.data).toBe(exercise.lesson_id);
    expect((await teacher.rpc('save_notebook', { ...args, p_status: 'pending' })).error).toBeNull();
    expect((await teacher.rpc('save_notebook', args)).error).not.toBeNull();
  } finally { await teacher.auth.signOut(); await f.cleanup(); }
});
