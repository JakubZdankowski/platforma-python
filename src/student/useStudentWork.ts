import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSupabaseClient } from '../database/supabase';
import { supabaseConfig } from '../database/supabase';
import type { Exercise } from '../exercises/types';
import type { ExecutionResult } from '../runtime/protocol';
import { WorkAutosaver, type SaveStatus, type WorkPatch } from './WorkAutosaver';
import type { Database } from '../database/database.types';

type State = { status: 'loading' | 'error' } | { status: 'ready'; code: string; completed: boolean; save: SaveStatus };
export type PreparedWork = { exerciseId: string; code: string; status: string };

export async function prepareStudentWork(client: AppSupabaseClient, studentId: string, exercise: Exercise): Promise<PreparedWork> {
  let result = await client.from('student_work').select('code, status').eq('student_id', studentId).eq('exercise_id', exercise.id).maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) {
    const created = await client.from('student_work').insert({ student_id: studentId, exercise_id: exercise.id, code: exercise.starterCode });
    if (created.error && created.error.code !== '23505') throw created.error;
    result = await client.from('student_work').select('code, status').eq('student_id', studentId).eq('exercise_id', exercise.id).single();
    if (result.error) throw result.error;
  }
  if (!result.data) throw new Error('Work unavailable');
  return { exerciseId: exercise.id, ...result.data };
}

export function useStudentWork(client: AppSupabaseClient, studentId: string, exercise: Exercise, prepared?: PreparedWork) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [stateExercise, setStateExercise] = useState(exercise.id);
  if (stateExercise !== exercise.id) {
    setStateExercise(exercise.id);
    setAttempt(0);
    setState(prepared?.exerciseId === exercise.id
      ? { status: 'ready', code: prepared.code, completed: prepared.status === 'completed', save: 'saved' }
      : { status: 'loading' });
  }
  const saver = useRef<WorkAutosaver | null>(null);
  const runWriter = useRef<WorkAutosaver | null>(null);
  const [accessLost, setAccessLost] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [teacherEditing, setTeacherEditing] = useState(false);
  const [recoveredDrafts, setRecoveredDrafts] = useState<{ code: string; title: string }[]>([]);
  const recovery = useRef(recoveredDrafts);
  recovery.current = recoveredDrafts;

  useEffect(() => {
    let active = true;
    let checking = false;
    const check = async () => {
      if (checking || !navigator.onLine) return;
      checking = true;
      try {
        const result = await client.from('exercises').select('id').eq('id', exercise.id).maybeSingle();
        // A network/server error must never be treated as revoked access.
        if (active && !result.error) setAccessLost(!result.data);
      } catch { /* Keep the last confirmed access state while the request fails. */ }
      finally { checking = false; }
    };
    const online = () => { setOffline(false); void check(); };
    const offline = () => setOffline(true);
    const focus = () => { void check(); };
    const visible = () => { if (document.visibilityState === 'visible') void check(); };
    void check();
    const timer = window.setInterval(() => { void check(); }, 5000);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', visible);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [client, exercise.id]);

  useEffect(() => {
    let active = true;
    let writer: WorkAutosaver | null = null;
    let token: string | null = null;
    let epoch: number | null = null;
    let locked = false;
    let reading = false;
    let requested = false;
    const { data: auth } = client.auth.onAuthStateChange((_event, session) => { token = session?.access_token ?? null; });
    const initial = attempt === 0 && prepared?.exerciseId === exercise.id ? prepared : undefined;
    if (!initial) setState({ status: 'loading' });
    const flush = () => { void writer?.flush(); };
    const visibility = () => { if (document.visibilityState === 'hidden') flush(); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!writer?.hasUnsavedChanges && !recovery.current.length) return;
      event.preventDefault();
      event.returnValue = '';
    };
    const retainCode = (event: Event) => {
      const drafts = [...recovery.current];
      if (writer?.hasUnsavedChanges) drafts.push({ code: writer.currentCode, title: exercise.title });
      if (!drafts.length) return;
      const retained = drafts.length === 1 ? drafts[0]!
        : { code: drafts.map(draft => `# ${draft.title}\n${draft.code}`).join('\n\n'), title: 'Niezapisane szkice' };
      (event as CustomEvent<{ retainCode: (code: string, title: string) => void }>).detail.retainCode(retained.code, retained.title);
    };
    window.addEventListener('app-session-ended', retainCode);
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', visibility);
    function createWriter(data: Database['public']['Tables']['student_work']['Row']) {
      const expectedEpoch = data.teacher_edit_epoch;
      const write = async (patch: WorkPatch) => {
        const config = supabaseConfig();
        if (!config || !token) throw new Error('No session');
        // keepalive allows the final small request to finish during pagehide.
        // RLS still uses the student's JWT, exactly as Supabase client requests do.
        const body = JSON.stringify(patch);
        const response = await fetch(`${config.url}/rest/v1/student_work?student_id=eq.${encodeURIComponent(studentId)}&exercise_id=eq.${encodeURIComponent(exercise.id)}`, {
          method: 'PATCH', keepalive: new TextEncoder().encode(body).length < 60_000,
          headers: { apikey: config.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', 'x-work-edit-epoch': String(expectedEpoch) },
          body,
        });
        if (!response.ok) { void refresh(); throw new Error('Save failed'); }
        const rows: unknown = await response.json();
        if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Work is no longer writable');
      };
      const next = new WorkAutosaver(data.code, data.status as WorkPatch['status'], write, (save) => {
        if (active && writer === next) setState((previous) => previous.status === 'ready' ? { ...previous, save } : previous);
      });
      writer = next;
      saver.current = writer;
    }
    async function refresh() {
      requested = true;
      if (reading || !active) return;
      reading = true;
      try {
        while (requested && active) {
          requested = false;
          const result = await client.rpc('student_work_snapshot', { p_exercise_id: exercise.id });
          if (!active) return;
          if (result.error || !result.data?.[0]) throw new Error('Work unavailable');
          const snapshot = result.data[0];
          const data = snapshot.work as unknown as Database['public']['Tables']['student_work']['Row'];
          if (epoch !== data.teacher_edit_epoch || snapshot.teacher_editing || locked) {
            if (writer?.hasUnsavedChanges && writer.currentCode !== data.code) {
              const draft = { code: writer.currentCode, title: exercise.title };
              setRecoveredDrafts(previous => [...previous, draft]);
            }
            writer?.abandon();
            writer = null;
            saver.current = null;
            epoch = data.teacher_edit_epoch;
            locked = snapshot.teacher_editing;
            if (!locked) createWriter(data);
            setTeacherEditing(locked);
            setState({ status: 'ready', code: data.code, completed: data.status === 'completed', save: 'saved' });
          }
        }
      } catch {
        if (active && epoch === null) setState({ status: 'error' });
      } finally { reading = false; }
    }
    let initialized = false;
    let channel: ReturnType<typeof client.channel> | undefined;
    const synchronize = () => { if (initialized) void refresh(); };
    const poll = window.setInterval(synchronize, 2000);
    window.addEventListener('online', synchronize);
    window.addEventListener('focus', synchronize);
    void (async () => {
      const session = await client.auth.getSession();
      token = session.data.session?.access_token ?? null;
      if (!initial) await prepareStudentWork(client, studentId, exercise);
      if (!active) return;
      initialized = true;
      channel = client.channel(`student-work-${exercise.id}-${crypto.randomUUID()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'student_work', filter: `student_id=eq.${studentId}` }, synchronize)
        .subscribe(synchronize);
      await refresh();
    })().catch(() => { if (active) setState({ status: 'error' }); });
    return () => {
      active = false;
      writer?.dispose();
      saver.current = null;
      auth.subscription.unsubscribe();
      clearInterval(poll);
      if (channel) void client.removeChannel(channel);
      window.removeEventListener('online', synchronize);
      window.removeEventListener('focus', synchronize);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('app-session-ended', retainCode);
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [client, studentId, exercise.id, exercise.starterCode, attempt]);

  const change = useCallback((code: string) => {
    if (!saver.current) return;
    setState((previous) => previous.status === 'ready' ? { ...previous, code, save: 'saving' } : previous);
    saver.current?.change(code);
  }, []);
  const setCompleted = useCallback((completed: boolean) => {
    if (accessLost || !saver.current) return;
    setState((previous) => previous.status === 'ready' ? { ...previous, completed, save: 'saving' } : previous);
    saver.current?.setCompleted(completed);
  }, [accessLost]);
  const flush = useCallback(() => {
    runWriter.current = saver.current;
    return saver.current?.flush() ?? Promise.resolve(teacherEditing);
  }, [teacherEditing]);
  const recordRun = useCallback((result: ExecutionResult) => {
    if (runWriter.current === saver.current) saver.current?.recordRun(result);
  }, []);
  return { state, change, setCompleted, flush, recordRun, accessLost, offline, teacherEditing, recoveredDrafts,
    dismissRecoveredDraft: (index: number) => setRecoveredDrafts(previous => previous.filter((_, position) => position !== index)), retry: () => setAttempt((value) => value + 1) };
}
