import { Button } from '../app/ui/Button';
import { Icon } from '../app/ui/Icon';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Exercise } from '../exercises/types';
import type { ExecutionResult } from '../runtime/protocol';
import { MarkdownInstructions } from '../markdown/MarkdownInstructions';
import { OutputPanel } from '../output/OutputPanel';
import { usePythonRunner } from '../runtime/usePythonRunner';
import { TurtlePanel } from '../turtle/TurtlePanel';
import { PanelResizer } from './PanelResizer';
import { SampleExercisePicker } from './SampleExercisePicker';
import type { Messages, Locale } from '../i18n/en';
import { NotebookPage, type NotebookLesson } from './NotebookPage';
import { parseInstructionStages } from '../lessons/instructionStages.mjs';

const CodeEditor = lazy(() => import('../editor/CodeEditor').then((module) => ({ default: module.CodeEditor })));

interface Props {
  messages: Messages;
  locale: Locale;
  exercise: Exercise;
  exercises: readonly Exercise[];
  exerciseIndex: number;
  code: string;
  onChange: (code: string) => void;
  onSelect: (index: number) => void | boolean | Promise<void | boolean>;
  lessonTitle?: string;
  lessonId?: string;
  lessons?: readonly NotebookLesson[];
  onSelectLesson?: (lessonId: string) => void | boolean | Promise<void | boolean>;
  saveStatus?: string;
  beforeRun?: () => Promise<boolean>;
  onRunResult?: (result: ExecutionResult) => void;
  onReset?: () => void;
  backLink?: ReactNode;
  warning?: ReactNode;
  readOnly?: boolean;
  completed?: boolean;
  switching?: boolean;
  notebook?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onCompletedChange?: (completed: boolean) => void;
}

export function ExercisePage({ messages: t, locale, exercise, exercises, exerciseIndex, code, onChange: setCode,
  onSelect, lessonTitle, lessonId, lessons, onSelectLesson, saveStatus, beforeRun, onRunResult, onReset, backLink, warning, readOnly = false, completed, onCompletedChange, switching = false, notebook = false, onBusyChange }: Props) {
  const turtleEnabled = exercise.runtimeType === 'python-turtle';
  const [activePanel, setActivePanel] = useState<'instructions' | 'contents' | null>('instructions');
  useEffect(() => { setActivePanel('instructions'); }, [exercise.id]);
  const instructionsCollapsed = activePanel === null;
  // Width of the console and drawing column; null uses the responsive default.
  const [outputWidth, setOutputWidth] = useState<number | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const editorRef = useRef<HTMLElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const runner = usePythonRunner();
  const [preparing, setPreparing] = useState(false);
  const preparingRef = useRef(false);
  const [selecting, setSelecting] = useState(false);
  const selectingRef = useRef(false);
  const [stagePosition, setStagePosition] = useState<{ exerciseId: string; slug?: string }>();
  const [stageSaveFailed, setStageSaveFailed] = useState(false);
  const instructions = useMemo(() => exercises.map(item => {
    try { return { ...parseInstructionStages(item.instructionsMarkdown), invalid: false }; }
    catch { return { overview: '', stages: [], invalid: true }; }
  }), [exercises]);
  const instruction = instructions[exerciseIndex]!;
  const stageIndex = stagePosition?.exerciseId === exercise.id
    ? Math.max(0, instruction.stages.findIndex(stage => stage.slug === stagePosition.slug)) : 0;
  const previousExercise = useRef(exercise.id);
  useEffect(() => {
    if (previousExercise.current !== exercise.id) {
      previousExercise.current = exercise.id;
      runner.clear();
      setStageSaveFailed(false);
    }
  }, [exercise.id, runner.clear]);
  const busy = runner.isBusy || preparing || switching || selecting;
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  const run = useCallback(() => {
    if (exercise.kind === 'explanation' || readOnly || switching || selectingRef.current || preparingRef.current || runner.isBusy) return;
    preparingRef.current = true;
    setPreparing(true);
    void (async () => {
      try {
        if (beforeRun && !await beforeRun()) return;
        const result = await runner.run(code, t.inputUnavailable, turtleEnabled, t.inputInitializationFailed);
        if (result) onRunResult?.(result);
      } finally { preparingRef.current = false; setPreparing(false); }
    })();
  }, [exercise.kind, readOnly, switching, runner.run, runner.isBusy, code, t.inputUnavailable, t.inputInitializationFailed, turtleEnabled, beforeRun, onRunResult]);
  const navigateSafely = useCallback(async (action: () => void | boolean | Promise<void | boolean>, complete = false) => {
    if (preparingRef.current || selectingRef.current || runner.isBusy || switching || complete && readOnly) return false;
    selectingRef.current = true;
    setSelecting(true);
    setStageSaveFailed(false);
    try {
      if (complete) onCompletedChange?.(true);
      if (beforeRun && !await beforeRun()) { setStageSaveFailed(true); return false; }
      return await action() !== false;
    } catch { setStageSaveFailed(true); return false; }
    finally { selectingRef.current = false; setSelecting(false); }
  }, [beforeRun, onCompletedChange, runner.isBusy, switching, readOnly]);
  const selectExercise = useCallback((index: number, stageSlug?: string, complete = false) => {
    if (index < 0 || index >= exercises.length) return Promise.resolve(false);
    const target = exercises[index]!;
    const targetSlug = stageSlug ?? instructions[index]?.stages[0]?.slug;
    if (!complete && index === exerciseIndex && targetSlug === instruction.stages[stageIndex]?.slug) return Promise.resolve(true);
    return navigateSafely(async () => {
      if (index !== exerciseIndex && await onSelect(index) === false) return false;
      setStagePosition({ exerciseId: target.id, slug: targetSlug });
    }, complete);
  }, [exerciseIndex, exercises, instructions, instruction, stageIndex, navigateSafely, onSelect]);
  const selectLesson = (id: string) => id === lessonId ? selectExercise(0)
    : navigateSafely(async () => {
      if (!onSelectLesson || await onSelectLesson(id) === false) return false;
      setStagePosition(undefined);
    });
  async function continueExercise(): Promise<'next' | 'end' | false> {
    if (stageIndex < instruction.stages.length - 1) {
      return await selectExercise(exerciseIndex, instruction.stages[stageIndex + 1]!.slug) ? 'next' : false;
    }
    if (exerciseIndex < exercises.length - 1) return await selectExercise(exerciseIndex + 1, undefined, true) ? 'next' : false;
    const lessonIndex = lessons?.findIndex(item => item.id === lessonId) ?? -1;
    const nextLesson = lessonIndex >= 0 ? lessons?.slice(lessonIndex + 1).find(item => !item.disabled) : undefined;
    if (nextLesson && onSelectLesson) return await navigateSafely(() => onSelectLesson(nextLesson.id), true) ? 'next' : false;
    return await navigateSafely(() => true, true) ? 'end' : false;
  }
  const output = <OutputPanel messages={t} locale={locale} status={runner.status} result={runner.result} stdout={runner.output.stdout} stderr={runner.output.stderr} truncated={runner.truncated} drawing={runner.drawing} input={runner.input} onSubmitInput={runner.submitInput} autoReveal={notebook} />;

  if (notebook) return <NotebookPage messages={t} exercise={exercise} exercises={exercises} exerciseIndex={exerciseIndex}
    lessonTitle={lessonTitle} backLink={backLink} warning={stageSaveFailed ? t.stagesSaveFailed : warning ?? (instruction.invalid ? t.stagesInvalid : undefined)} busy={busy} readOnly={readOnly}
    instructions={instructions} stageIndex={stageIndex}
    lessonId={lessonId} lessons={lessons} onSelectLesson={onSelectLesson ? selectLesson : undefined}
    onContinue={continueExercise} onSelect={selectExercise} saveStatus={saveStatus}
    editor={<section className="editor-panel" aria-labelledby="editor-title">
      <div className="panel-heading">
        <h2 id="editor-title"><span className="sr-only">{t.editorTitle}</span><span className="coding-file-tab" aria-hidden="true"><Icon kind="code" size={16} />main.py</span></h2>
        <div className="editor-toolbar editor-header-actions"><div className="run-controls">
          <Button type="button" variant="primary" onClick={run} disabled={readOnly || busy} aria-keyshortcuts="Control+Enter Meta+Enter">
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5 13 8l-9 5.5z" fill="currentColor" /></svg>{runner.status === 'error' ? t.retry : t.run}
          </Button>
          {runner.isBusy ? <Button type="button" variant="danger" onClick={runner.stop}><span className="stop-symbol" aria-hidden="true" />{t.stop}</Button> : <span className="shortcut">{t.shortcut}</span>}
          {onReset && <Button type="button" variant="secondary" size="compact" className="reset-code-button" aria-label={t.resetCode} title={t.resetCode} disabled={readOnly || busy}
            onClick={() => { if (window.confirm(t.confirmResetCode)) { onReset(); runner.clear(); } }}><Icon kind="refresh" size={18} /></Button>}
        </div></div>
      </div>
      <Suspense fallback={<div className="code-editor editor-loading" role="status">{t.loadingEditor}</div>}>
        <CodeEditor key={exercise.id} value={code} onChange={setCode} onRun={run} label={t.editorLabel} helpId="editor-help" readOnly={readOnly} autoHeight />
      </Suspense>
      <p id="editor-help" className="sr-only">{t.editorHelp}</p>
    </section>}
    drawing={turtleEnabled ? <TurtlePanel messages={t} drawing={runner.turtle} speed={runner.turtleSpeed} onSpeedChange={runner.setTurtleSpeed} canSkip={runner.isBusy} onSkip={runner.skipAnimation} /> : undefined}
    output={output} />;

  return (
    <main className={`page${saveStatus ? ' saved-exercise' : ''}`}>
      {backLink && <h1 className="sr-only">{exercise.title}</h1>}
      <header className={`exercise-header${backLink ? ' exercise-header-compact' : ''}`}>
        <div>
          {!backLink && <p className="eyebrow">{lessonTitle ?? t.lessonLabel}</p>}
          {backLink ? <div className="exercise-back">{backLink}</div> : <>
            <h1>{exercise.title}</h1>
            <p className="exercise-description">{t.lessonDescription}</p>
          </>}
        </div>
        {onCompletedChange && <label className="completion-checkbox"><input type="checkbox" checked={completed ?? false} disabled={readOnly} onChange={(event) => onCompletedChange(event.target.checked)} />{t.markCompleted}</label>}
        <SampleExercisePicker
          exercises={exercises}
          selectedIndex={exerciseIndex}
          disabled={runner.isBusy || preparing || switching}
          labels={{ navigation: lessonTitle ? t.lessonExercises : t.sampleExercises, previous: t.previousExercise, next: t.nextExercise, exercises: t.exercises }}
          onSelect={selectExercise}
        />
      </header>
      {warning && <div className="work-warning" role="alert">{warning}</div>}
      <div
        className={`exercise-layout lesson-workspace${instructionsCollapsed ? ' lesson-panel-collapsed' : ''}`}
        style={{ ...(outputWidth === null ? {} : { '--output-width': `${outputWidth}px` }), ...(sidebarWidth === null ? {} : { '--sidebar-width': `${sidebarWidth}px` }) } as CSSProperties}
      >
        <nav className="lesson-tool-rail" aria-label={t.lessonPanels}>
          <Button unstyled type="button" aria-label={t.instructions} title={t.instructions} aria-expanded={activePanel === 'instructions'} aria-controls="lesson-side-panel" onClick={() => setActivePanel((panel) => panel === 'instructions' ? null : 'instructions')}>
            <Icon kind="file" />
          </Button>
          <Button unstyled type="button" aria-label={t.lessonExercises} title={t.lessonExercises} aria-expanded={activePanel === 'contents'} aria-controls="lesson-side-panel" onClick={() => setActivePanel((panel) => panel === 'contents' ? null : 'contents')}>
            <Icon kind="list" />
          </Button>
        </nav>
        <aside ref={sidebarRef} id="lesson-side-panel" className="instructions-panel" aria-labelledby="instructions-title" hidden={instructionsCollapsed}>
          <PanelResizer side="left" label={t.resizeSidebar} editorRef={editorRef} outputRef={sidebarRef} onResize={setSidebarWidth} />
          {activePanel === 'contents'
            ? <div className="panel-heading"><h2 id="instructions-title">{lessonTitle ?? t.lessonExercises}</h2></div>
            : <h2 id="instructions-title" className="sr-only">{exercise.title}</h2>}
          <div className="instructions-content">
            {activePanel === 'contents' ? <ol className="lesson-contents-list">{exercises.map((item, index) => <li key={item.id}><Button unstyled type="button" aria-current={index === exerciseIndex ? 'step' : undefined} disabled={runner.isBusy || preparing || switching} onClick={() => selectExercise(index)}><Icon kind="code" /><span>{item.title}</span></Button></li>)}</ol> : <>
              <span className="exercise-number">{exercise.title}</span>
              <MarkdownInstructions key={`markdown-${exercise.id}`} markdown={exercise.instructionsMarkdown} />
            </>}
          </div>
        </aside>
          <section ref={editorRef} className="editor-panel" aria-labelledby="editor-title">
            <div className="panel-heading">
              <h2 id="editor-title">{t.editorTitle}</h2>
              <div className="editor-toolbar editor-header-actions">
                <div className="run-controls">
                  <Button type="button" variant="primary" onClick={run} disabled={readOnly || runner.isBusy || preparing || switching} aria-keyshortcuts="Control+Enter Meta+Enter">
                    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5 13 8l-9 5.5z" fill="currentColor" /></svg>
                    {runner.status === 'error' ? t.retry : t.run}
                  </Button>
                  {runner.isBusy
                    ? <Button type="button" variant="danger" onClick={runner.stop}><span className="stop-symbol" aria-hidden="true" />{t.stop}</Button>
                    : <span className="shortcut">{t.shortcut}</span>}
                  {onReset && <Button type="button" variant="secondary" size="compact" className="reset-code-button" aria-label={t.resetCode} title={t.resetCode} disabled={readOnly || runner.isBusy || preparing}
                    onClick={() => { if (window.confirm(t.confirmResetCode)) { onReset(); runner.clear(); } }}><Icon kind="refresh" size={18} /></Button>}
                </div>
              </div>
            </div>
            <Suspense fallback={<div className="code-editor editor-loading" role="status">{t.loadingEditor}</div>}>
              <CodeEditor key={exercise.id} value={code} onChange={setCode} onRun={run} label={t.editorLabel} helpId="editor-help" readOnly={readOnly} />
            </Suspense>
            <p id="editor-help" className="sr-only">{t.editorHelp}</p>
          </section>
        <div ref={outputRef} className="output-column">
          <PanelResizer label={t.resizePanels} editorRef={editorRef} outputRef={outputRef} onResize={setOutputWidth} />
          {turtleEnabled && <TurtlePanel
            messages={t}
            drawing={runner.turtle}
            speed={runner.turtleSpeed}
            onSpeedChange={runner.setTurtleSpeed}
            canSkip={runner.isBusy}
            onSkip={runner.skipAnimation}
          />}
          {output}
        </div>
      </div>
      <footer className="page-footer">{saveStatus ? t.savedNotice : t.localNotice}</footer>
    </main>
  );
}
