import { describe, expect, it } from 'vitest';
import { signInStudentAccount, signInTeacher } from '../../src/auth/authService';
import { anonClient, localKeys } from './localSupabase';
import { sessionFixture } from './sessionFixture';

describe('teacher work edit leases', () => {
  it('hands code back to the student without allowing stale saves or changing completion and run history', async () => {
    const f = await sessionFixture();
    const teacher = anonClient(), student = anonClient();
    try {
      expect(await signInTeacher(teacher, f.teacherEmail, f.password)).toBeNull();
      expect(await signInStudentAccount(student, f.username, f.password)).toBeNull();
      expect((await student.from('student_work').insert({ student_id: f.studentId, exercise_id: f.exerciseId,
        code: 'print("uczeń")', status: 'completed', last_run_success: true, last_run_at: '2026-12-01T10:00:00Z' })).error).toBeNull();
      const args = { p_class_id: f.classId, p_student_id: f.studentId, p_exercise_id: f.exerciseId, p_token: crypto.randomUUID() };
      const start = await teacher.rpc('teacher_edit_work', { ...args, p_action: 'start' });
      expect(start.error).toBeNull();
      expect(start.data?.[0]).toMatchObject({ code: 'print("uczeń")', teacher_edit_epoch: 1 });
      expect((await f.admin.from('student_work').update({ teacher_edit_expires_at: new Date(Date.now() + 10_000).toISOString() }).eq('student_id', f.studentId).eq('exercise_id', f.exerciseId)).error).toBeNull();
      const renewed = await teacher.rpc('teacher_edit_work', { ...args, p_action: 'heartbeat' });
      expect(renewed.error).toBeNull();
      expect(Date.parse(renewed.data![0]!.teacher_edit_expires_at!) - Date.now()).toBeGreaterThan(50_000);
      expect((await student.rpc('student_work_snapshot', { p_exercise_id: f.exerciseId })).data?.[0]?.teacher_editing).toBe(true);
      expect((await student.from('student_work').update({ code: 'late student' }).eq('exercise_id', f.exerciseId)).error).not.toBeNull();
      expect((await student.rpc('teacher_edit_work', { ...args, p_action: 'save', p_code: 'forbidden' })).error).not.toBeNull();
      expect((await teacher.rpc('teacher_edit_work', { ...args, p_token: crypto.randomUUID(), p_action: 'start' })).error).not.toBeNull();
      expect((await teacher.rpc('teacher_edit_work', { ...args, p_action: 'save', p_code: 'print("pomoc nauczyciela")' })).error).toBeNull();
      expect((await teacher.rpc('teacher_edit_work', { ...args, p_action: 'finish' })).error).toBeNull();
      expect((await student.rpc('student_work_snapshot', { p_exercise_id: f.exerciseId })).data?.[0]?.teacher_editing).toBe(false);
      const saved = await student.from('student_work').select('*').eq('exercise_id', f.exerciseId).single();
      expect(saved.data).toMatchObject({ code: 'print("pomoc nauczyciela")', status: 'completed', last_run_success: true, last_run_at: '2026-12-01T10:00:00+00:00' });
      // Old clients without an epoch cannot overwrite a finished teacher edit.
      expect((await student.from('student_work').update({ code: 'stale after release' }).eq('exercise_id', f.exerciseId)).error).not.toBeNull();
      const session = (await student.auth.getSession()).data.session!;
      const { url, publishableKey } = localKeys();
      const patch = (epoch: number) => fetch(`${url}/rest/v1/student_work?student_id=eq.${f.studentId}&exercise_id=eq.${f.exerciseId}`, {
        method: 'PATCH', headers: { apikey: publishableKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json', 'x-work-edit-epoch': String(epoch) },
        body: JSON.stringify({ code: 'print("uczeń kontynuuje")' }),
      });
      expect((await patch(0)).ok).toBe(false);
      expect((await patch(1)).ok).toBe(true);
      expect((await teacher.rpc('teacher_edit_work', { ...args, p_action: 'save', p_code: 'late teacher' })).error).not.toBeNull();
      expect((await student.from('student_work').select('code').eq('exercise_id', f.exerciseId).single()).data?.code).toBe('print("uczeń kontynuuje")');
    } finally { await teacher.auth.signOut(); await student.auth.signOut(); await f.cleanup(); }
  });

  it('rejects outsiders, anonymous callers and direct modification of lease fields', async () => {
    const f = await sessionFixture(), other = await sessionFixture();
    const outsider = anonClient(), student = anonClient(), anonymous = anonClient();
    try {
      expect(await signInTeacher(outsider, other.teacherEmail, other.password)).toBeNull();
      expect(await signInStudentAccount(student, f.username, f.password)).toBeNull();
      expect((await student.from('student_work').insert({ student_id: f.studentId, exercise_id: f.exerciseId, code: 'private code' })).error).toBeNull();
      const args = { p_class_id: f.classId, p_student_id: f.studentId, p_exercise_id: f.exerciseId, p_token: crypto.randomUUID(), p_action: 'start' };
      expect((await outsider.rpc('teacher_edit_work', args)).error).not.toBeNull();
      expect((await anonymous.rpc('teacher_edit_work', args)).error).not.toBeNull();
      expect((await student.from('student_work').update({ teacher_edit_epoch: 99 }).eq('exercise_id', f.exerciseId)).error).not.toBeNull();
      expect((await outsider.rpc('student_work_snapshot', { p_exercise_id: f.exerciseId })).data).toEqual([]);
      expect((await student.from('student_work').select('code, teacher_edit_epoch').eq('exercise_id', f.exerciseId).single()).data).toEqual({ code: 'private code', teacher_edit_epoch: 0 });
    } finally { await outsider.auth.signOut(); await student.auth.signOut(); await f.cleanup(); await other.cleanup(); }
  });

  it('expires disconnected previews, serializes competing takeovers and rechecks teacher membership', async () => {
    const f = await sessionFixture();
    const teacher = anonClient(), student = anonClient();
    try {
      expect(await signInTeacher(teacher, f.teacherEmail, f.password)).toBeNull();
      expect(await signInStudentAccount(student, f.username, f.password)).toBeNull();
      const args = { p_class_id: f.classId, p_student_id: f.studentId, p_exercise_id: f.exerciseId };
      const tokens = [crypto.randomUUID(), crypto.randomUUID()];
      const attempts = await Promise.all(tokens.map(p_token => teacher.rpc('teacher_edit_work', { ...args, p_token, p_action: 'start' })));
      expect(attempts.filter(result => !result.error)).toHaveLength(1);
      const winner = attempts.findIndex(result => !result.error);
      const p_token = tokens[winner]!;
      const expires = attempts[winner]!.data![0]!.teacher_edit_expires_at!;
      expect(Date.parse(expires) - Date.now()).toBeGreaterThan(50_000);
      expect((await f.admin.from('student_work').update({ teacher_edit_expires_at: '2020-01-01T00:00:00Z' }).eq('student_id', f.studentId).eq('exercise_id', f.exerciseId)).error).toBeNull();
      expect((await student.rpc('student_work_snapshot', { p_exercise_id: f.exerciseId })).data?.[0]?.teacher_editing).toBe(false);
      for (const p_action of ['heartbeat', 'save', 'finish']) {
        expect((await teacher.rpc('teacher_edit_work', { ...args, p_token, p_action, p_code: 'stale' })).error).not.toBeNull();
      }
      const restart = await teacher.rpc('teacher_edit_work', { ...args, p_token, p_action: 'start' });
      expect(restart.error).toBeNull();
      expect(restart.data?.[0]?.teacher_edit_epoch).toBe(2);
      expect((await f.admin.from('class_teachers').delete().eq('class_id', f.classId).eq('teacher_id', f.teacherId)).error).toBeNull();
      for (const p_action of ['start', 'heartbeat', 'save', 'finish']) {
        expect((await teacher.rpc('teacher_edit_work', { ...args, p_token, p_action, p_code: 'revoked' })).error).not.toBeNull();
      }
    } finally { await teacher.auth.signOut(); await student.auth.signOut(); await f.cleanup(); }
  });
});
