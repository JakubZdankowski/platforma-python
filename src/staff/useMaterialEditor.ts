import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth, useProfile } from '../auth/AuthProvider';
import type { Json } from '../database/database.types';
import { parseNotebook } from '../lessons/notebookFormat.mjs';
import { mergeNotebookExercises, type ExerciseDraft } from './notebookDraft';
import { parseInstructionStages } from '../lessons/instructionStages.mjs';

type PublicationStatus = 'draft' | 'pending' | 'approved';
const newKey = (prefix: string) => `${prefix}-${crypto.randomUUID().replaceAll('-', '')}`;
const emptyExercise = (): ExerciseDraft => ({ slug: newKey('exercise'), title: 'Nowe ćwiczenie', markdown: '### Zadanie\n\nNapisz program, który wypisze Twoje imię.\n\n> Wskazówka: użyj `print()`.', code: 'print("Cześć!")', runtime: 'python-console', hidden: false });
const toDraft = (x: { id: string; kind: string; slug: string; title: string; instructions_markdown: string; starter_code: string; runtime_type: string; is_hidden: boolean }): ExerciseDraft => ({
  id: x.id, slug: x.slug, title: x.title, markdown: x.instructions_markdown, code: x.starter_code,
  runtime: x.runtime_type as ExerciseDraft['runtime'], hidden: x.is_hidden,
  kind: x.kind as ExerciseDraft['kind'],
});

/** Coordinates one mounted lesson draft; the database remains authoritative for permissions and saves. */
export function useMaterialEditor(lessonId: string) {
  const { client } = useAuth(), profile = useProfile(), navigate = useNavigate();
  const admin = profile.role === 'admin', base = admin ? '/admin' : '/teacher';
  const [id, setId] = useState(lessonId === 'new' ? null : lessonId);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState(() => newKey('lesson'));
  const [imported, setImported] = useState(false);
  const [exercises, setExercises] = useState<ExerciseDraft[]>(() => [emptyExercise()]);
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState('draft');
  const [owner, setOwner] = useState(profile.id);
  const [loading, setLoading] = useState(lessonId !== 'new');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dirty, setDirty] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (lessonId === 'new') return;
    let active = true;
    setLoading(true); setError('');
    void (async () => {
      const [l,e] = await Promise.all([client.from('lessons').select('*').eq('id', lessonId).maybeSingle(), client.from('exercises').select('*').eq('lesson_id', lessonId).order('position')]);
      if (l.error || e.error || !l.data) throw new Error('unavailable');
      if (!active) return;
      setTitle(l.data.title); setStatus(l.data.publication_status); setOwner(l.data.teacher_id);
      setSlug(l.data.slug);
      setImported(false);
      setExercises(e.data.map(toDraft));
      setSelected(0);
      setDirty(false);
    })().catch(() => { if (active) setError('Nie udało się wczytać lekcji lub nie masz do niej dostępu.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [client, lessonId, attempt]);
  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    const navigation = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (dirty && anchor instanceof HTMLAnchorElement && anchor.target !== '_blank' && anchor.href !== window.location.href
        && !window.confirm('Opuścić edytor bez zapisania zmian?')) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener('click', navigation, true);
    window.addEventListener('beforeunload', leaving);
    return () => { window.removeEventListener('beforeunload', leaving); window.removeEventListener('click', navigation, true); };
  }, [dirty]);
  const editable = !loading && !error && (admin || owner === profile.id && status === 'draft');
  function update(patch: Partial<ExerciseDraft>) { setDirty(true); setNotice(''); setExercises(prev => prev.map((x,i) => i === selected ? { ...x,...patch } : x)); }
  function moveExercise(direction: -1 | 1) {
    const target = selected + direction;
    if (!editable || busy || target < 0 || target >= exercises.length) return;
    const reordered = [...exercises];
    [reordered[selected], reordered[target]] = [reordered[target]!, reordered[selected]!];
    setExercises(reordered);
    setSelected(target);
    setDirty(true);
    setNotice(`Ćwiczenie „${reordered[target]!.title}” przeniesiono na pozycję ${target + 1} z ${exercises.length}. Kolejność zostanie zapisana razem z lekcją.`);
  }
  function toggleHidden() {
    if (!editable || busy || !exercises[selected]) return;
    const hidden = !exercises[selected]!.hidden;
    update({ hidden });
    setNotice(hidden ? 'Ćwiczenie będzie ukryte dla uczniów po zapisaniu lekcji. Treść i prace pozostaną zachowane.' : 'Ćwiczenie będzie widoczne dla uczniów po zapisaniu lekcji.');
  }
  function removeExercise() {
    const exercise = exercises[selected];
    if (!editable || busy || !exercise) return;
    if (exercise.id) { if (!exercise.hidden) toggleHidden(); return; }
    if (!window.confirm(`Usunąć niezapisane ćwiczenie „${exercise.title}”?`)) return;
    setExercises(prev => prev.filter((_, i) => i !== selected));
    setSelected(Math.max(0, selected - 1)); setDirty(true); setNotice('Usunięto niezapisane ćwiczenie.');
  }
  async function removeLesson() {
    if (!id || !editable || busy || !window.confirm(`Trwale usunąć lekcję „${title}”, wszystkie jej ćwiczenia i prace uczniów? Tej operacji nie można cofnąć.`)) return;
    setBusy(true); setNotice('');
    try {
      const result = await client.from('lessons').delete().eq('id', id).select('id').single();
      if (result.error) throw result.error;
      setDirty(false); void navigate(`${base}/materials`);
    } catch { setNotice('Nie udało się usunąć lekcji.'); }
    finally { setBusy(false); }
  }
  async function save(nextStatus: PublicationStatus) {
    if (!editable || busy) return;
    if (status === 'approved' && nextStatus === 'draft' && !window.confirm('Przywrócić lekcję do szkicu? Uczniowie stracą dostęp do ponownego zatwierdzenia.')) return;
    if (!title.trim() || exercises.some(x => !x.title.trim() || !x.markdown.trim())) { setNotice('Uzupełnij tytuł lekcji, tytuły ćwiczeń i instrukcje.'); return; }
    try { for (const exercise of exercises) parseInstructionStages(exercise.markdown, exercise.title); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Sprawdź format etapów.'); return; }
    setBusy(true); setNotice('');
    try {
      const payload = exercises.map(x => ({ id: x.id ?? null, slug: x.slug, title: x.title.trim(), markdown: x.markdown, code: x.code, runtime: x.runtime, hidden: x.hidden, kind: x.kind ?? 'exercise' })) as Json;
      const r = imported || !id
        ? await client.rpc('save_notebook', { p_teacher_id: owner, p_slug: slug, p_title: title.trim(), p_exercises: payload, p_status: nextStatus })
        : await client.rpc('save_material', { p_lesson_id: id, p_title: title.trim(), p_exercises: payload, p_status: nextStatus });
      if (r.error) throw r.error;
      setDirty(false); setId(r.data); setStatus(nextStatus); setNotice(nextStatus === 'pending' ? 'Wysłano do zatwierdzenia.' : nextStatus === 'approved' ? 'Lekcja zatwierdzona. Możesz dodać ją do modułu.' : 'Zapisano szkic.');
      if (lessonId !== r.data) void navigate(`${base}/materials/${r.data}`, { replace: true });
      else setAttempt(v => v + 1);
    } catch { setNotice('Nie udało się zapisać lekcji. Twoje zmiany pozostały w edytorze.'); }
    finally { setBusy(false); }
  }
  function changeTitle(value: string) { setTitle(value); setDirty(true); }
  function addExercise() {
    setExercises(prev => [...prev, emptyExercise()]);
    setSelected(exercises.length);
    setDirty(true);
  }
  function addExplanation() {
    setExercises(prev => [...prev, { ...emptyExercise(), kind: 'explanation', title: 'Nowe wyjaśnienie', code: '', markdown: '### Wyjaśnienie\n\nOpisz nowe zagadnienie. Możesz dodać grafikę, GIF lub film.' }]);
    setSelected(exercises.length); setDirty(true);
  }
  function copyToDraft() {
    setId(null); setStatus('draft'); setOwner(profile.id);
    setSlug(newKey('lesson')); setImported(false);
    setExercises(prev => prev.map(x => ({ ...x, id: undefined })));
    setTitle(title + ' — kopia'); setDirty(true);
  }
  async function importNotebook(source: string) {
    if (!editable || busy) return;
    setBusy(true); setNotice('');
    try {
      const notebook = parseNotebook(source);
      if (id && notebook.slug !== slug) throw new Error('Plik ma inny klucz lekcji. Otwórz właściwą lekcję albo zaimportuj plik w nowej lekcji.');
      let original = id || dirty ? exercises : [];
      let existingLesson = null;
      if (!id) {
        const result = await client.from('lessons').select('*').eq('teacher_id', profile.id).eq('slug', notebook.slug).maybeSingle();
        if (result.error) throw new Error('Nie udało się sprawdzić klucza lekcji. Spróbuj ponownie.');
        existingLesson = result.data;
        if (existingLesson) {
          if (!admin && existingLesson.publication_status !== 'draft') throw new Error('Ta lekcja już istnieje i jest zablokowana do edycji. Otwórz ją w Materiałach.');
          const result = await client.from('exercises').select('*').eq('lesson_id', existingLesson.id).order('position');
          if (result.error) throw new Error('Nie udało się wczytać dotychczasowych kroków. Spróbuj ponownie.');
          original = result.data.map(toDraft);
        }
      }
      const merged = mergeNotebookExercises(original, notebook.exercises);
      if (existingLesson) { setId(existingLesson.id); setStatus(existingLesson.publication_status); setOwner(existingLesson.teacher_id); }
      setSlug(notebook.slug); setTitle(notebook.title); setExercises(merged); setSelected(0); setImported(true); setDirty(true);
      setNotice('Wczytano lekcję z pliku. Pominięte kroki zostaną ukryte, a prace uczniów zachowane. Zapisz lekcję, aby zastosować zmiany.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Nie udało się wczytać pliku lekcji.'); }
    finally { setBusy(false); }
  }
  return {
    state: { id, slug, title, exercises: exercises as readonly Readonly<ExerciseDraft>[], selected, status,
      admin, base, loading, busy, error, notice, dirty, editable } as const,
    actions: {
      changeTitle, updateExercise: update, selectExercise: (index: number) => setSelected(index), addExercise, addExplanation,
      moveExercise, toggleHidden, removeExercise, removeLesson, copyToDraft, importNotebook,
      saveDraft: () => save('draft'),
      submitForApproval: () => save('pending'),
      approve: () => save('approved'),
      retry: () => setAttempt(value => value + 1),
    },
  };
}
