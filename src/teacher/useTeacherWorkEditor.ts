import { useEffect, useRef, useState } from 'react';
import type { AppSupabaseClient } from '../database/supabase';
import { WorkAutosaver, type SaveStatus } from '../student/WorkAutosaver';

export interface WorkEditTarget { classId: string; studentId: string; exerciseId: string }
type Mode = 'viewing' | 'starting' | 'editing' | 'finishing' | 'lost';

/** A token identifies this preview, so another tab cannot renew or save its lease. */
export function useTeacherWorkEditor(client: AppSupabaseClient, target: WorkEditTarget, onEditingChange: (editing: boolean) => void) {
  const [mode, setMode] = useState<Mode>('viewing');
  const [code, setCode] = useState('');
  const [save, setSave] = useState<SaveStatus>('saved');
  const [error, setError] = useState('');
  const controller = useRef<{
    start: () => void; change: (code: string) => void; finish: () => void; close: () => void;
  } | null>(null);
  const onEditing = useRef(onEditingChange);
  onEditing.current = onEditingChange;

  useEffect(() => {
    let active = true;
    let currentMode: Mode = 'viewing';
    let writer: WorkAutosaver | null = null;
    let deadline = 0;
    let renewing = false;
    const token = crypto.randomUUID();
    function transition(next: Mode) { currentMode = next; if (active) setMode(next); }
    function hasLease() { return currentMode === 'editing' || currentMode === 'finishing'; }
    async function request(action: 'start' | 'heartbeat' | 'save' | 'finish', value?: string) {
      const result = await client.rpc('teacher_edit_work', {
        p_class_id: target.classId, p_student_id: target.studentId, p_exercise_id: target.exerciseId,
        p_token: token, p_action: action, ...(value === undefined ? {} : { p_code: value }),
      }).abortSignal(AbortSignal.timeout(10_000));
      if (result.error || !result.data?.[0]) throw new Error('Edit unavailable');
      return result.data[0];
    }
    function loseLease() {
      if (!active || currentMode === 'viewing' || currentMode === 'lost') return;
      writer?.abandon();
      transition('lost');
      setSave('error');
      setError('Utracono możliwość edycji. Niezapisany kod pozostaje w podglądzie — skopiuj go przed zamknięciem. Blokada ucznia wygaśnie najpóźniej po minucie od ostatniego zapisu lub odnowienia.');
    }
    controller.current = {
      start: () => {
        if (currentMode !== 'viewing') return;
        transition('starting'); setError(''); onEditing.current(true);
        void request('start').then(row => {
          if (!active) return; // A detached preview's lease expires automatically.
          deadline = Date.now() + 45_000;
          setCode(row.code); setSave('saved'); transition('editing');
          writer = new WorkAutosaver(row.code, row.status as 'not_started' | 'in_progress' | 'completed', async patch => {
            try {
              await request('save', patch.code);
              if (active && currentMode === 'editing') deadline = Date.now() + 45_000;
            } catch (failure) { loseLease(); throw failure; }
          }, status => { if (active && currentMode !== 'lost') setSave(status); });
        }).catch(() => {
          if (!active) return;
          transition('viewing'); onEditing.current(false);
          setError('Nie można rozpocząć edycji. Inny nauczyciel może już edytować tę pracę albo utracono dostęp lub połączenie. Spróbuj ponownie.');
        });
      },
      change: value => {
        if (currentMode !== 'editing') return;
        setCode(value); writer?.change(value);
      },
      finish: () => {
        if (currentMode !== 'editing' || !writer) return;
        transition('finishing');
        void (async () => {
          if (!await writer!.flush()) { loseLease(); return; }
          await request('finish');
          if (!active || !hasLease()) return;
          writer?.abandon(); writer = null;
          transition('viewing'); setError(''); onEditing.current(false);
        })().catch(loseLease);
      },
      close: () => {
        if (currentMode !== 'lost' || !window.confirm('Zamknąć zachowany kod? Skopiuj go wcześniej, jeśli chcesz go zachować.')) return;
        transition('viewing'); setError(''); onEditing.current(false);
      },
    };
    const heartbeat = window.setInterval(() => {
      if (currentMode !== 'editing' && currentMode !== 'finishing') return;
      if (Date.now() >= deadline) { loseLease(); return; }
      if (renewing) return;
      renewing = true;
      void request('heartbeat').then(() => {
        if (active && (currentMode === 'editing' || currentMode === 'finishing')) deadline = Date.now() + 45_000;
      }).catch(loseLease).finally(() => { renewing = false; });
    }, 15_000);
    const watchdog = window.setInterval(() => {
      if ((currentMode === 'editing' || currentMode === 'finishing') && Date.now() >= deadline) loseLease();
    }, 1000);
    const offline = () => { if (currentMode !== 'starting') loseLease(); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!writer?.hasUnsavedChanges && currentMode !== 'lost') return;
      event.preventDefault(); event.returnValue = '';
    };
    const flush = () => { if (hasLease()) void writer?.flush(); };
    const retainCode = (event: Event) => {
      if (writer?.hasUnsavedChanges || currentMode === 'lost') {
        (event as CustomEvent<{ retainCode: (code: string, title: string) => void }>).detail.retainCode(writer?.currentCode ?? '', 'Kod ucznia — edycja nauczyciela');
      }
    };
    window.addEventListener('offline', offline);
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', flush);
    window.addEventListener('app-session-ended', retainCode);
    return () => {
      active = false;
      if (hasLease()) writer?.dispose(); else writer?.abandon();
      controller.current = null;
      clearInterval(heartbeat); clearInterval(watchdog);
      window.removeEventListener('offline', offline);
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('app-session-ended', retainCode);
      // Do not race an in-flight save with release on unmount. The lease expires.
    };
  }, [client, target.classId, target.studentId, target.exerciseId]);

  return { mode, code, save, error, start: () => controller.current?.start(), change: (value: string) => controller.current?.change(value),
    finish: () => controller.current?.finish(), close: () => controller.current?.close() };
}
