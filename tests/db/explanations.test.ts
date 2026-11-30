import { expect, it } from 'vitest';
import { sessionFixture } from './sessionFixture';
import { anonClient } from './localSupabase';
import { signInTeacher } from '../../src/auth/authService';

it('explanation imports keep existing identities/work, preserve kinds for older clients and reject invalid kinds atomically', async () => {
  const f = await sessionFixture('admin');
  const staff = anonClient();
  try {
    expect(await signInTeacher(staff, f.teacherEmail, f.password)).toBeNull();
    const exercise = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const savedWork = await f.admin.from('student_work').insert({ student_id: f.studentId, exercise_id: exercise.id, code: '# Nie usuwać\nprint("praca")', status: 'completed', last_run_at: '2026-11-01T12:00:00Z', last_run_success: false, last_error_type: 'ValueError', last_error_summary: 'Historia' }).select('*').single();
    expect(savedWork.error).toBeNull();
    const original = { id: exercise.id, slug: exercise.slug, title: exercise.title, markdown: exercise.instructions_markdown, code: exercise.starter_code, runtime: exercise.runtime_type, hidden: false };
    const reading = { slug: 'reading', title: 'Wyjaśnienie', markdown: 'Opis.\n\n![Grafika](/lesson-media/assignment.svg)', code: '', runtime: 'python-console', hidden: false, kind: 'explanation' };
    const args = { p_teacher_id: f.teacherId, p_slug: 'session-test', p_title: 'Mieszana lekcja', p_status: 'approved' };
    expect((await f.admin.rpc('save_notebook', { ...args, p_exercises: [reading, original] })).error).toBeNull();
    const rows = (await f.admin.from('exercises').select('*').eq('lesson_id', exercise.lesson_id).order('position')).data!;
    expect(rows.map(row => row.kind)).toEqual(['explanation', 'exercise']); expect(rows[1]!.id).toBe(exercise.id);
    expect((await staff.rpc('save_material', { p_lesson_id: exercise.lesson_id, p_title: 'Zmiana widoku', p_status: 'approved', p_exercises: [{ ...original, kind: 'explanation' }, reading] })).error).toBeNull();
    expect((await f.admin.from('exercises').select('kind').eq('id', exercise.id).single()).data?.kind).toBe('explanation');
    expect((await staff.rpc('save_material', { p_lesson_id: exercise.lesson_id, p_title: 'Starszy edytor', p_status: 'approved', p_exercises: [original, reading] })).error).toBeNull();
    expect((await f.admin.from('exercises').select('kind').eq('id', exercise.id).single()).data?.kind).toBe('explanation');
    expect((await f.admin.rpc('save_notebook', { ...args, p_exercises: [original, reading] })).error).toBeNull();
    expect((await f.admin.from('exercises').select('kind').eq('id', exercise.id).single()).data?.kind).toBe('explanation');
    for (const kind of ['bad-kind', null, 1]) {
      expect((await f.admin.rpc('save_notebook', { ...args, p_title: 'Nie zapisuj', p_exercises: [{ ...reading, kind }] })).error).not.toBeNull();
      expect((await f.admin.from('lessons').select('title').eq('id', exercise.lesson_id).single()).data?.title).toBe(args.p_title);
    }
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', exercise.id).single()).data).toEqual(savedWork.data);
    expect((await staff.rpc('save_material', { p_lesson_id: exercise.lesson_id, p_title: 'Z powrotem kod', p_status: 'approved', p_exercises: [{ ...original, kind: 'exercise' }, reading] })).error).toBeNull();
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', exercise.id).single()).data).toEqual(savedWork.data);
  } finally { await staff.auth.signOut(); await f.cleanup(); }
});

it('teachers retain explanation kinds when submitting drafts and cannot edit pending or approve content', async () => {
  const f = await sessionFixture(); const teacher = anonClient();
  try {
    expect(await signInTeacher(teacher, f.teacherEmail, f.password)).toBeNull();
    const original = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    expect((await f.admin.from('lessons').update({ publication_status: 'draft' }).eq('id', original.lesson_id)).error).toBeNull();
    const reading = { id: original.id, slug: original.slug, title: 'Wyjaśnienie', markdown: 'Opis.', code: '', runtime: 'python-console', hidden: false, kind: 'explanation' };
    const args = { p_lesson_id: original.lesson_id, p_title: 'Lekcja', p_exercises: [reading], p_status: 'pending' };
    expect((await teacher.rpc('save_material', args)).error).toBeNull();
    expect((await f.admin.from('exercises').select('kind').eq('id', original.id).single()).data?.kind).toBe('explanation');
    expect((await teacher.rpc('save_material', args)).error).not.toBeNull();
    expect((await f.admin.from('lessons').update({ publication_status: 'draft' }).eq('id', original.lesson_id)).error).toBeNull();
    const notebook = { p_teacher_id: f.teacherId, p_slug: 'session-test', p_title: 'Lekcja', p_exercises: [{ ...reading, slug: 'new-reading' }, reading], p_status: 'pending' };
    expect((await teacher.rpc('save_notebook', { ...notebook, p_status: 'approved' })).error).not.toBeNull();
    expect((await teacher.rpc('save_notebook', notebook)).error).toBeNull();
    expect((await f.admin.from('exercises').select('kind').eq('lesson_id', original.lesson_id)).data?.map(row => row.kind)).toEqual(['explanation', 'explanation']);
    expect((await f.admin.from('lessons').select('publication_status').eq('id', original.lesson_id).single()).data?.publication_status).toBe('pending');
  } finally { await teacher.auth.signOut(); await f.cleanup(); }
});
