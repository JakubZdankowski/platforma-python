import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from '../app/ui/Button';
import { Icon } from '../app/ui/Icon';
import type { Exercise } from '../exercises/types';
import type { Messages } from '../i18n/en';
import { MarkdownInstructions } from '../markdown/MarkdownInstructions';
import { AccountControlsTarget } from '../app/AccountControlsTarget';
import blueLogo from '../assets/blue-logo.png';
import type { StagedInstructions } from '../lessons/instructionStages.mjs';
import { PanelResizer } from './PanelResizer';
import './notebook.css';

export interface NotebookLesson { id: string; title: string; disabled?: boolean }

interface Props {
  messages: Messages;
  exercise: Exercise;
  exercises: readonly Exercise[];
  exerciseIndex: number;
  instructions: readonly StagedInstructions[];
  stageIndex: number;
  lessonTitle?: string;
  lessonId?: string;
  lessons?: readonly NotebookLesson[];
  onSelectLesson?: (id: string) => void | Promise<boolean>;
  backLink?: ReactNode;
  warning?: ReactNode;
  saveStatus?: string;
  busy: boolean;
  readOnly: boolean;
  onContinue: () => Promise<'next' | 'end' | false>;
  onSelect: (index: number, stageSlug?: string) => void;
  editor: ReactNode;
  drawing?: ReactNode;
  output: ReactNode;
}

/** Notebook presentation only; work persistence and Python execution stay in their existing owners. */
export function NotebookPage({ messages: t, exercise, exercises, exerciseIndex, instructions, stageIndex, lessonTitle, lessonId, lessons, onSelectLesson, backLink, warning,
  saveStatus, busy, readOnly, onContinue, onSelect, editor, drawing, output }: Props) {
  const [activePanel, setActivePanel] = useState<'contents' | 'lessons' | null>(null);
  const [finished, setFinished] = useState(false);
  const open = activePanel !== null;
  const setAccountTarget = useContext(AccountControlsTarget);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 720px)').matches);
  const panel = useRef<HTMLDialogElement>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const taskHeading = useRef<HTMLHeadingElement>(null);
  const instructionsPanel = useRef<HTMLElement>(null);
  const editorPanel = useRef<HTMLDivElement>(null);
  const [instructionsWidth, setInstructionsWidth] = useState<number | null>(null);
  const instruction = instructions[exerciseIndex]!;
  const stage = instruction.stages[stageIndex];
  const hasCode = exercise.kind !== 'explanation';
  const instructionTitleId = stage ? 'instruction-stage-title' : lessonTitle ? 'instruction-title' : 'step-title';
  const lastStepInLesson = exerciseIndex === exercises.length - 1 && (!stage || stageIndex === instruction.stages.length - 1);
  const position = `${exercise.id}/${stage?.slug ?? ''}`;
  const previous = useRef(position);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px)');
    const update = () => setMobile(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const dialog = panel.current;
    if (!dialog) return;
    if (open && mobile) dialog.showModal();
    else dialog.close();
  }, [open, mobile]);
  useEffect(() => {
    if (position !== previous.current) {
      previous.current = position;
      panel.current?.close();
      setActivePanel(null);
      setFinished(false);
      const target = taskHeading.current ?? heading.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'start' });
    }
  }, [position]);
  function close() { setActivePanel(null); lastTrigger.current?.focus({ preventScroll: true }); }
  function togglePanel(kind: 'contents' | 'lessons', trigger: HTMLButtonElement) {
    lastTrigger.current = trigger;
    setActivePanel(current => current === kind ? null : kind);
  }
  const contents = <>
    <div className="notebook-contents-heading"><h2 id={mobile ? 'mobile-contents-title' : 'contents-title'}>{activePanel === 'lessons' ? t.allLessons : t.contents}</h2>
      <Button type="button" variant="quiet" size="compact" onClick={close} aria-label={t.closeContents}><Icon kind="close" size={18} /></Button>
    </div>
    {activePanel === 'lessons' ? <ol className="lesson-contents-list">{lessons?.map((lesson, index) => <li key={lesson.id}>
      <Button unstyled type="button" disabled={busy || lesson.disabled} aria-current={lesson.id === lessonId ? 'page' : undefined}
        onClick={() => { void Promise.resolve(onSelectLesson?.(lesson.id)).then(ok => { if (ok !== false) close(); }); }}>
        <span className="notebook-step-index">{index + 1}</span><span>{lesson.title}</span>
      </Button>
    </li>)}</ol> : <><p className="notebook-lesson-name">{lessonTitle}</p>
    <ol className="lesson-contents-list">{exercises.map((item, index) => <li key={item.id}>
      <Button unstyled type="button" aria-current={index === exerciseIndex && !instructions[index]?.stages.length ? 'step' : undefined} disabled={busy}
        className={index === exerciseIndex ? 'is-selected' : undefined}
        onClick={() => { if (index === exerciseIndex && stageIndex === 0) close(); else onSelect(index); }}>
        <span className="notebook-step-index">{index + 1}</span><span>{item.title}{item.kind === 'explanation' && <small className="notebook-item-kind">{t.explanation}</small>}</span>
      </Button>
      {instructions[index]!.stages.length > 0 && <ol className="notebook-stage-list">{instructions[index]!.stages.map((part, partIndex) => <li key={part.slug}>
        <Button unstyled type="button" disabled={busy} aria-current={index === exerciseIndex && partIndex === stageIndex ? 'step' : undefined}
          onClick={() => { if (index === exerciseIndex && partIndex === stageIndex) close(); else onSelect(index, part.slug); }}>
          <span className="notebook-step-index">{partIndex + 1}.</span><span>{part.title}</span>
        </Button>
      </li>)}</ol>}
    </li>)}</ol></>}
  </>;
  return <main className={`page notebook-page${!hasCode ? ' notebook-reading' : drawing ? ' notebook-with-turtle' : ''}${open && !mobile ? ' notebook-contents-open' : ''}`}>
    <nav className="coding-activity-bar" aria-label={t.lessonPanels}>
      <div className="coding-activity-top">
        <Button unstyled type="button" className="coding-rail-button" aria-label={t.contents} title={t.contents} aria-expanded={activePanel === 'contents'}
          aria-controls={mobile ? 'notebook-mobile-contents' : 'notebook-contents'} onClick={event => togglePanel('contents', event.currentTarget)}><Icon kind="list" size={24} /></Button>
        {onSelectLesson && lessons ? <Button unstyled type="button" className="coding-rail-button" aria-label={t.allLessons} title={t.allLessons} aria-expanded={activePanel === 'lessons'}
          aria-controls={mobile ? 'notebook-mobile-contents' : 'notebook-contents'} onClick={event => togglePanel('lessons', event.currentTarget)}><Icon kind="book" /></Button> : backLink}
      </div>
      <div className="coding-activity-bottom">
        <div ref={setAccountTarget} className="coding-account-controls" />
        <img className="coding-rail-logo" src={blueLogo} width="1020" height="740" alt="Sky Blue" />
      </div>
    </nav>
    <div className="notebook-layout">
      {!mobile && <aside id="notebook-contents" className="notebook-contents" hidden={!open} aria-labelledby="contents-title">{contents}</aside>}
      {mobile && <dialog ref={panel} id="notebook-mobile-contents" className="notebook-contents-dialog" aria-labelledby="mobile-contents-title"
        onCancel={(event) => { event.preventDefault(); close(); }} onClose={() => setActivePanel(null)} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <div className="notebook-contents-dialog-body">{contents}</div>
      </dialog>}
      <div className="notebook-step">
        <div className="coding-document-tab">
          <Icon kind={exercise.kind === 'explanation' ? 'book' : 'file'} size={15} />
          <h1 id="step-title" ref={heading} tabIndex={-1} title={lessonTitle ?? exercise.title}>{lessonTitle ?? exercise.title}</h1>
        </div>
        {warning && <div className="work-warning" role="alert">{warning}</div>}
        <div className="notebook-exercise-grid"
          style={instructionsWidth === null ? undefined : { '--notebook-instructions-width': `${instructionsWidth}px` } as CSSProperties}>
          <section ref={instructionsPanel} className="notebook-instructions" aria-labelledby={instructionTitleId}>
            {hasCode && !drawing && <PanelResizer label={t.resizeSidebar} editorRef={editorPanel} outputRef={instructionsPanel} onResize={setInstructionsWidth} />}
            {stage
              ? <div className="notebook-stage-heading"><h2 id={instructionTitleId} ref={taskHeading} tabIndex={-1}>{stage.title}</h2><span>{t.stageCount(stageIndex + 1, instruction.stages.length)}</span></div>
              : lessonTitle && <h2 className="notebook-task-title" id={instructionTitleId} ref={taskHeading} tabIndex={-1}>{exercise.title}</h2>}
            {instruction.overview && <details className="notebook-project-overview"><summary>{t.projectIntroduction}</summary><MarkdownInstructions markdown={instruction.overview} /></details>}
            <MarkdownInstructions key={`${exercise.id}/${stage?.slug ?? ''}`} markdown={stage?.markdown ?? exercise.instructionsMarkdown} />
          </section>
          {hasCode && <>
            <div className="notebook-editor" ref={editorPanel}>{editor}</div>
            <div className="notebook-results">
              {drawing}
              {output}
            </div>
          </>}
        </div>
        <footer className="notebook-statusbar">
          <span className="notebook-step-count" aria-live="polite">{stage ? t.stageCount(stageIndex + 1, instruction.stages.length) : t.stepCount(exerciseIndex + 1, exercises.length)}</span>
          {finished && <span className="notebook-finished" role="status">{t.chooseNextLesson}</span>}
          {saveStatus && <span className="save-status notebook-save-status" role="status">{saveStatus}</span>}
          <Button variant="primary" className="notebook-continue" disabled={readOnly || busy} onClick={event => {
            lastTrigger.current = event.currentTarget;
            void onContinue().then(result => { if (result === 'end') { setFinished(true); setActivePanel(onSelectLesson ? 'lessons' : 'contents'); } });
          }}>{lastStepInLesson ? t.nextLesson : t.continueExercise}</Button>
        </footer>
      </div>
    </div>
  </main>;
}
