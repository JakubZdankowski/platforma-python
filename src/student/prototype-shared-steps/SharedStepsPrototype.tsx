// PROTOTYPE, local preview only. Question: can instruction stages share one program, output and saved work?
// The user selected variant 2; preserve the existing VS Code-style UI instead of generating visual alternatives.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button } from '../../app/ui/Button';
import { Icon } from '../../app/ui/Icon';
import { CodeEditor } from '../../editor/CodeEditor';
import { MarkdownInstructions } from '../../markdown/MarkdownInstructions';
import { OutputPanel } from '../../output/OutputPanel';
import { usePythonRunner } from '../../runtime/usePythonRunner';
import { TurtlePanel } from '../../turtle/TurtlePanel';
import { pl } from '../../i18n/pl';
import blueLogo from '../../assets/blue-logo.png';
import { initialState, prepareMaterials, storageKey, type Draft, type PrototypeExercise, type Snapshot } from './prototypeModel';
import '../../app/styles.css';
import '../notebook.css';
import './prototype.css';

function Demo() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState(false);
  useEffect(() => { void fetch('/__prototype/materials').then(response => {
    if (!response.ok) throw new Error(); return response.json() as Promise<Snapshot>;
  }).then(setSnapshot).catch(() => setError(true)); }, []);
  if (error) return <main className="account-page"><h1>Nie udało się wczytać lokalnej kopii</h1><p>Uruchom demo poleceniem <code>pnpm demo:steps</code>.</p></main>;
  if (!snapshot) return <main className="account-page" role="status">Wczytywanie prywatnej kopii materiałów…</main>;
  return <Workspace exercises={prepareMaterials(snapshot)} capturedAt={snapshot.capturedAt} />;
}

function Workspace({ exercises, capturedAt }: { exercises: PrototypeExercise[]; capturedAt: string }) {
  const [state, setState] = useState(() => initialState(exercises));
  const [saveStatus, setSaveStatus] = useState('Zapis lokalny');
  const [contentsOpen, setContentsOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 720px)').matches);
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const runner = usePythonRunner();
  const exercise = exercises.find(item => item.id === state.exerciseId)!;
  const stage = exercise.stages[state.stageIndex]!;
  const draft = state.drafts[exercise.id]!;
  const project = exercise.stages.length > 1;
  const turtle = exercise.runtimeType === 'python-turtle';
  const currentId = useRef(exercise.id);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px)');
    const change = () => setMobile(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (mobile && contentsOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [mobile, contentsOpen]);
  useEffect(() => {
    if (currentId.current !== exercise.id) { currentId.current = exercise.id; runner.clear(); }
  }, [exercise.id, runner.clear]);
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); setSaveStatus('Zapisano lokalnie'); }
    catch { setSaveStatus('Zapis w pamięci — pamięć przeglądarki niedostępna'); }
  }, [state]);

  function updateDraft(patch: Partial<Draft>) {
    setState(previous => ({ ...previous, drafts: { ...previous.drafts, [exercise.id]: { ...previous.drafts[exercise.id]!, ...patch } } }));
  }
  function select(exerciseId: string, stageIndex: number) {
    if (runner.isBusy) return;
    setState(previous => ({ ...previous, exerciseId, stageIndex }));
    dialog.current?.close(); setContentsOpen(false);
    requestAnimationFrame(() => stageHeading.current?.focus({ preventScroll: true }));
  }
  function closeContents() { dialog.current?.close(); setContentsOpen(false); toggle.current?.focus({ preventScroll: true }); }
  async function run() {
    if (runner.isBusy) return;
    const result = await runner.run(draft.code, pl.inputUnavailable, turtle, pl.inputInitializationFailed);
    if (result) updateDraft({ lastRun: result.success ? 'Program zakończony' : result.errorType ?? result.outcome });
  }
  function clearLocalDemo() {
    if (runner.isBusy || !window.confirm('Wyczyścić kod i ukończenie tylko w lokalnym demie? Opublikowane materiały i prace uczniów pozostaną bez zmian.')) return;
    localStorage.removeItem(storageKey);
    setState(initialState(exercises)); runner.clear();
  }
  function demonstrate() {
    if (runner.isBusy) return;
    const target = exercises.find(item => item.title === 'Projekt: Kreator Postaci')!;
    setState(previous => ({ ...previous, exerciseId: target.id, stageIndex: 0, drafts: { ...previous.drafts,
      [target.id]: { code: '# Program demonstracyjny — możesz go dowolnie rozwijać.\nprint("Ten program pozostaje wspólny dla wszystkich etapów.")\n', completed: false } } }));
    runner.clear();
  }

  const outline = <>
    <div className="notebook-contents-heading"><h2 id={mobile ? 'prototype-mobile-contents-title' : 'prototype-contents-title'}>Ćwiczenia i etapy</h2>
      <Button variant="quiet" size="compact" onClick={closeContents} aria-label="Zamknij spis treści"><Icon kind="close" size={16} /></Button>
    </div>
    <p className="notebook-lesson-name">{exercise.lessonTitle}</p>
    <ol className="prototype-outline">{exercises.filter(item => item.lessonTitle === exercise.lessonTitle).map(item => <li key={item.id}>
      <button type="button" disabled={runner.isBusy} aria-current={item.id === exercise.id && item.stages.length === 1 ? 'step' : undefined}
        className={`prototype-exercise-link${item.id === exercise.id ? ' is-selected' : ''}`} onClick={() => select(item.id, 0)}>
        <Icon kind="code" size={16} /><span>{item.title}</span>{state.drafts[item.id]?.completed && <span className="prototype-completed-dot" title="Całe ćwiczenie ukończone" />}
      </button>
      {item.stages.length > 1 && <ol>{item.stages.map((part, index) => <li key={index}><button type="button" disabled={runner.isBusy}
        aria-current={item.id === exercise.id && index === state.stageIndex ? 'step' : undefined} onClick={() => select(item.id, index)}>
        <span>{index + 1}.</span><span>{part.title.replace(/^(?:Krok|Etap)\s*\d+[.:]?\s*/iu, '') || part.title}</span>
      </button></li>)}</ol>}
    </li>)}</ol>
  </>;

  return <div className="prototype-shell" data-exercise-id={exercise.id} data-stage-index={state.stageIndex}>
    <header className="prototype-toolbar">
      <strong>Demo lokalne</strong>
      <select aria-label="Materiał demo" value={exercise.id} disabled={runner.isBusy} onChange={event => select(event.target.value, 0)}>
        {[...new Set(exercises.map(item => item.lessonTitle))].map(lesson => <optgroup key={lesson} label={lesson}>
          {exercises.filter(item => item.lessonTitle === lesson).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </optgroup>)}
      </select>
      <span className="prototype-local-label">Kopia materiałów · zapis w tej przeglądarce</span>
      <Button size="compact" unstyled className="prototype-toolbar-icon" aria-label="Jak sprawdzić wspólny zapis" title="Jak sprawdzić wspólny zapis" aria-expanded={inspectorOpen} onClick={() => setInspectorOpen(open => !open)}><Icon kind="help" size={19} /></Button>
      <Button size="compact" unstyled className="prototype-toolbar-icon" aria-label="Wyczyść lokalne demo" title="Wyczyść lokalne demo" disabled={runner.isBusy} onClick={clearLocalDemo}><Icon kind="refresh" size={18} /></Button>
    </header>
    {inspectorOpen && <aside className="prototype-inspector" aria-label="Jak działa demo">
      <div><h2>Jeden projekt, jeden wspólny program</h2>
        <p>Wpisz kod i uruchom go. Przejdź do następnego etapu: zmieni się tylko polecenie. Kod, wynik i ukończenie projektu pozostaną wspólne.</p>
        <Button size="compact" disabled={runner.isBusy} onClick={demonstrate}>Wstaw program demonstracyjny</Button>
        <p>Po odświeżeniu wrócą kod i ukończenie. Konsolę ponownie wypełnisz przez uruchomienie programu.</p>
      </div>
      <dl><dt>Etap instrukcji</dt><dd>{state.stageIndex + 1} z {exercise.stages.length}</dd>
        <dt>Zapis programu w tym ćwiczeniu</dt><dd>1 wspólny zapis</dd>
        <dt>Klucz zapisu</dt><dd><code data-testid="prototype-work-key">{exercise.id}</code></dd>
        <dt>Kod</dt><dd>{draft.code.length} znaków</dd>
        <dt>Całe ćwiczenie</dt><dd>{draft.completed ? 'Ukończone' : 'W trakcie'}</dd>
        <dt>Ostatnie uruchomienie</dt><dd>{draft.lastRun ?? 'Jeszcze nie uruchomiono'}</dd>
        <dt>Kopia materiałów</dt><dd>{new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeZone: 'Europe/Warsaw' }).format(new Date(capturedAt))}</dd>
      </dl>
      {exercise.localFixes.length > 0 && <p className="prototype-local-fixes">{exercise.localFixes.join(' ')}</p>}
    </aside>}
    <main className={`page notebook-page${contentsOpen && !mobile ? ' notebook-contents-open' : ''}`}>
      <nav className="coding-activity-bar" aria-label="Panele demo">
        <div className="coding-activity-top"><Button ref={toggle} unstyled className="coding-rail-button" aria-label="Spis treści" title="Spis treści"
          aria-expanded={contentsOpen} aria-controls={mobile ? 'prototype-mobile-contents' : 'prototype-contents'} onClick={() => setContentsOpen(open => !open)}><Icon kind="list" size={24} /></Button></div>
        <div className="coding-activity-bottom"><img className="coding-rail-logo" src={blueLogo} width="1020" height="740" alt="Sky Blue" /></div>
      </nav>
      <div className="notebook-layout">
        {!mobile && <aside id="prototype-contents" className="notebook-contents" aria-labelledby="prototype-contents-title" hidden={!contentsOpen}>{outline}</aside>}
        {mobile && <dialog ref={dialog} id="prototype-mobile-contents" className="notebook-contents-dialog" aria-labelledby="prototype-mobile-contents-title"
          onCancel={event => { event.preventDefault(); closeContents(); }} onClose={() => setContentsOpen(false)} onClick={event => { if (event.target === event.currentTarget) closeContents(); }}><div className="notebook-contents-dialog-body">{outline}</div></dialog>}
        <div className="notebook-step">
          <div className="coding-document-tab"><Icon kind="file" size={15} /><h1>{exercise.title}</h1><span className="coding-lesson-title">{project ? 'Wspólny program dla wszystkich etapów' : exercise.lessonTitle}</span></div>
          <section className="notebook-instructions" aria-labelledby="prototype-stage-title">
            <div className="prototype-stage-heading"><h2 id="prototype-stage-title" ref={stageHeading} tabIndex={-1}>{stage.title}</h2>
              {project && <span>Etap {state.stageIndex + 1} z {exercise.stages.length}</span>}
            </div>
            {exercise.overview && <details className="prototype-overview"><summary>Wprowadzenie do projektu</summary><MarkdownInstructions markdown={exercise.overview} /></details>}
            <MarkdownInstructions key={`${exercise.id}:${state.stageIndex}`} markdown={stage.markdown} />
          </section>
          <div className={`notebook-workspace${turtle ? ' has-drawing' : ''}`}>
            <section className="editor-panel" aria-labelledby="editor-title"><div className="panel-heading"><h2 id="editor-title"><span className="sr-only">Twój kod</span><span className="coding-file-tab" aria-hidden="true"><Icon kind="code" size={16} />main.py</span></h2>
              <div className="editor-toolbar editor-header-actions"><div className="run-controls">
                <Button variant="primary" onClick={() => void run()} disabled={runner.isBusy} aria-keyshortcuts="Control+Enter Meta+Enter">Uruchom</Button>
                {runner.isBusy ? <Button variant="danger" onClick={runner.stop}>Zatrzymaj</Button> : <span className="shortcut">Ctrl + Enter</span>}
                <Button variant="secondary" size="compact" className="reset-code-button" disabled={runner.isBusy} aria-label="Przywróć kod początkowy" title="Przywróć kod początkowy" onClick={() => {
                  if (window.confirm('Przywrócić kod początkowy tego projektu w lokalnym demie?')) { updateDraft({ code: exercise.starterCode }); runner.clear(); }
                }}><Icon kind="refresh" size={17} /></Button>
              </div></div>
            </div><CodeEditor key={exercise.id} value={draft.code} onChange={code => updateDraft({ code })} onRun={() => void run()} label={pl.editorLabel} helpId="prototype-editor-help" autoHeight />
              <p id="prototype-editor-help" className="sr-only">{pl.editorHelp}</p>
            </section>
            {turtle && <div className="notebook-drawing"><TurtlePanel messages={pl} drawing={runner.turtle} speed={runner.turtleSpeed} onSpeedChange={runner.setTurtleSpeed} canSkip={runner.isBusy} onSkip={runner.skipAnimation} /></div>}
            <div className="notebook-output"><OutputPanel messages={pl} locale="pl" status={runner.status} result={runner.result} stdout={runner.output.stdout} stderr={runner.output.stderr} truncated={runner.truncated} drawing={runner.drawing} input={runner.input} onSubmitInput={runner.submitInput} /></div>
          </div>
          <footer className="notebook-statusbar"><nav className="notebook-navigation" aria-label="Etapy ćwiczenia">
            <Button unstyled aria-label="Poprzedni etap" title="Poprzedni etap" disabled={runner.isBusy || state.stageIndex === 0} onClick={() => select(exercise.id, state.stageIndex - 1)}><Icon kind="previous" size={17} /></Button>
            <span className="notebook-step-count">{project ? 'Etap' : 'Krok'} {state.stageIndex + 1} z {exercise.stages.length}</span>
            <Button unstyled aria-label="Następny etap" title="Następny etap" disabled={runner.isBusy || state.stageIndex === exercise.stages.length - 1} onClick={() => select(exercise.id, state.stageIndex + 1)}><Icon kind="next" size={17} /></Button>
          </nav><label className="completion-checkbox"><input type="checkbox" aria-label={project ? 'Oznacz cały projekt jako ukończony' : 'Oznacz ćwiczenie jako ukończone'} checked={draft.completed} disabled={runner.isBusy} onChange={event => updateDraft({ completed: event.target.checked })} />{project ? 'Cały projekt ukończony' : 'Ukończone'}</label>
            <span className="save-status notebook-save-status" role="status">{saveStatus}</span>
          </footer>
        </div>
      </div>
    </main>
  </div>;
}

if (!import.meta.env.DEV) throw new Error('This prototype is available only on its local development server.');
createRoot(document.getElementById('root')!).render(<Demo />);
