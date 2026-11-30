import { expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { sessionFixture } from './sessionFixture';
import { anonClient } from './localSupabase';
import { signInTeacher } from '../../src/auth/authService';
import { parseNotebook } from '../../src/lessons/notebookFormat.mjs';
import { parseInstructionStages } from '../../src/lessons/instructionStages.mjs';
import type { Json } from '../../src/database/database.types';

it('older website saves hide omitted exercises without changing any student work field', async () => {
  const f = await sessionFixture('admin');
  const staff = anonClient();
  try {
    expect(await signInTeacher(staff, f.teacherEmail, f.password)).toBeNull();
    const original = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const inserted = await f.admin.from('exercises').insert([1, 2].map(index => ({ lesson_id: original.lesson_id, slug: `old-${index}`,
      title: `Ćwiczenie ${index}`, instructions_markdown: 'Instrukcja', starter_code: '', runtime_type: 'python-console' }))).select('*');
    expect(inserted.error).toBeNull();
    const exercises = [original, ...inserted.data!];
    const work = await f.admin.from('student_work').insert(exercises.map((exercise, index) => ({ student_id: f.studentId, exercise_id: exercise.id,
      code: `# Praca ${index}\nprint("ąęł")`, status: ['not_started', 'in_progress', 'completed'][index],
      last_run_at: '2026-11-01T12:00:00Z', last_run_success: false, last_error_type: 'ValueError', last_error_summary: 'Zachowany błąd' }))).select('*');
    expect(work.error).toBeNull();
    const before = (await f.admin.from('student_work').select('*').eq('student_id', f.studentId).order('exercise_id')).data;
    const saved = await staff.rpc('save_material', { p_lesson_id: original.lesson_id, p_title: 'Lekcja', p_status: 'approved', p_exercises: [{
      id: original.id, title: 'Nowy tytuł', markdown: '### Etap A\n<!-- stage: {"slug":"a"} -->\n\nPierwsza część.\n\n### Etap B\n<!-- stage: {"slug":"b"} -->\n\nDruga część.',
      code: '# nowy starter', runtime: 'python-console' }] });
    expect(saved.error).toBeNull();
    expect((await f.admin.from('student_work').select('*').eq('student_id', f.studentId).order('exercise_id')).data).toEqual(before);
    const after = (await f.admin.from('exercises').select('id,is_hidden').eq('lesson_id', original.lesson_id)).data!;
    expect(after).toHaveLength(3);
    expect(after.filter(exercise => exercise.is_hidden).map(exercise => exercise.id).sort()).toEqual(inserted.data!.map(exercise => exercise.id).sort());
  } finally { await staff.auth.signOut(); await f.cleanup(); }
});

// Private authored content is optional in CI. This workstation verifies all 29 real materials.
it.runIf(existsSync('course/shared-stages/manifest.local.json'))('all copied real materials retain UUIDs and complete work records after staged import', async () => {
  const f = await sessionFixture('admin');
  try {
    const source = JSON.parse(readFileSync('course/shared-steps-demo/materials.local.json', 'utf8')) as {
      lessons: { id: string; slug: string; title: string; exercises: { id: string; slug: string; title: string; instructionsMarkdown: string; starterCode: string; runtimeType: string; hidden: boolean }[] }[] };
    const localLessons: { id: string; slug: string; exercises: { id: string; slug: string }[] }[] = [];
    let index = 0;
    for (const lesson of source.lessons) {
      const saved = await f.admin.from('lessons').insert({ id: lesson.id, teacher_id: f.teacherId, slug: lesson.slug, title: lesson.title, publication_status: 'approved' }).select('id').single();
      expect(saved.error).toBeNull();
      const rows = await f.admin.from('exercises').insert(lesson.exercises.map((exercise, position) => ({ id: exercise.id, lesson_id: saved.data!.id, slug: exercise.slug,
        title: exercise.title, instructions_markdown: exercise.instructionsMarkdown, starter_code: exercise.starterCode, runtime_type: exercise.runtimeType, is_hidden: exercise.hidden, position }))).select('id,slug');
      expect(rows.error).toBeNull();
      localLessons.push({ id: saved.data!.id, slug: lesson.slug, exercises: rows.data! });
      expect((await f.admin.from('student_work').insert(rows.data!.map(exercise => ({ student_id: f.studentId, exercise_id: exercise.id,
        code: `# Istniejąca praca ${index++}\nprint("Zachowaj mnie")`, status: index % 3 === 0 ? 'completed' : index % 3 === 1 ? 'not_started' : 'in_progress',
        last_run_at: '2026-11-01T12:00:00Z', last_run_success: false, last_error_type: 'ValueError', last_error_summary: 'Historia przed adaptacją' })))).error).toBeNull();
    }
    const before = (await f.admin.from('student_work').select('*').eq('student_id', f.studentId).order('exercise_id')).data!;
    expect(before).toHaveLength(29);
    const config = readFileSync(resolve(process.env.SUPABASE_TEST_WORKDIR ?? '.', 'supabase/config.toml'), 'utf8');
    const projectId = /^project_id\s*=\s*"([a-z0-9_-]+)"/m.exec(config)![1]!;
    const execute = (path: string) => execFileSync('docker', ['exec', '-i', `supabase_db_${projectId}`, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
      { input: readFileSync(path), stdio: ['pipe', 'pipe', 'pipe'], timeout: 15_000 });
    execute('course/shared-stages/apply.local.sql');
    expect((await f.admin.from('student_work').select('*').eq('student_id', f.studentId).order('exercise_id')).data).toEqual(before);
    expect(() => execute('course/shared-stages/apply.local.sql')).toThrow(); // stale content aborts atomically
    execute('course/shared-stages/rollback.local.sql');
    expect((await f.admin.from('student_work').select('*').eq('student_id', f.studentId).order('exercise_id')).data).toEqual(before);
    let projectCount = 0;
    for (const lesson of localLessons) {
      const notebook = parseNotebook(readFileSync(`course/shared-stages/${lesson.slug}.md`, 'utf8'));
      projectCount += notebook.exercises.filter(exercise => parseInstructionStages(exercise.markdown).stages.length).length;
      const saved = await f.admin.rpc('save_notebook', { p_teacher_id: f.teacherId, p_slug: lesson.slug, p_title: notebook.title, p_status: 'approved',
        p_exercises: notebook.exercises as unknown as Json });
      expect(saved.error).toBeNull(); expect(saved.data).toBe(lesson.id);
      const identities = (await f.admin.from('exercises').select('id,slug').eq('lesson_id', lesson.id).order('slug')).data;
      expect(identities).toEqual([...lesson.exercises].sort((a, b) => a.slug.localeCompare(b.slug)));
    }
    expect(projectCount).toBe(5);
    expect((await f.admin.from('student_work').select('*').eq('student_id', f.studentId).order('exercise_id')).data).toEqual(before);
  } finally { await f.cleanup(); }
});
