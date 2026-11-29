import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../app/ui/Button';
import { Icon } from '../app/ui/Icon';
import type { Exercise } from '../exercises/types';
import type { Messages } from '../i18n/en';
import { MarkdownInstructions } from '../markdown/MarkdownInstructions';
import { AccountControlsTarget } from '../app/AccountControlsTarget';
import blueLogo from '../assets/blue-logo.png';
import './notebook.css';

interface Props {
  messages: Messages;
  exercise: Exercise;
  exercises: readonly Exercise[];
  exerciseIndex: number;
  lessonTitle?: string;
  backLink?: ReactNode;
  warning?: string;
  saveStatus?: string;
  busy: boolean;
  readOnly: boolean;
  completed?: boolean;
  onCompletedChange?: (completed: boolean) => void;
  onSelect: (index: number) => void;
  editor: ReactNode;
  drawing?: ReactNode;
  output: ReactNode;
}

/** Notebook presentation only; work persistence and Python execution stay in their existing owners. */
export function NotebookPage({ messages: t, exercise, exercises, exerciseIndex, lessonTitle, backLink, warning,
  saveStatus, busy, readOnly, completed, onCompletedChange, onSelect, editor, drawing, output }: Props) {
  const [open, setOpen] = useState(false);
  const setAccountTarget = useContext(AccountControlsTarget);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 720px)').matches);
  const panel = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(exercise.id);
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
    if (exercise.id !== previous.current) {
      previous.current = exercise.id;
      panel.current?.close();
      setOpen(false);
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'start' });
    }
  }, [exercise.id, mobile]);
  function close() { setOpen(false); toggle.current?.focus({ preventScroll: true }); }
  const contents = <>
    <div className="notebook-contents-heading"><h2 id={mobile ? 'mobile-contents-title' : 'contents-title'}>{t.contents}</h2>
      <Button type="button" variant="quiet" size="compact" onClick={close} aria-label={t.closeContents}><Icon kind="close" size={18} /></Button>
    </div>
    <p className="notebook-lesson-name">{lessonTitle}</p>
    <ol className="lesson-contents-list">{exercises.map((item, index) => <li key={item.id}>
      <Button unstyled type="button" aria-current={index === exerciseIndex ? 'step' : undefined} disabled={busy}
        onClick={() => { if (index === exerciseIndex && mobile) close(); else onSelect(index); }}>
        <span className="notebook-step-index">{index + 1}</span><span>{item.title}</span>
      </Button>
    </li>)}</ol>
  </>;
  return <main className={`page notebook-page${drawing ? ' notebook-with-turtle' : ''}${open && !mobile ? ' notebook-contents-open' : ''}`}>
    <nav className="coding-activity-bar" aria-label={t.lessonPanels}>
      <div className="coding-activity-top">
        <Button ref={toggle} unstyled type="button" className="coding-rail-button" aria-label={t.contents} title={t.contents} aria-expanded={open}
          aria-controls={mobile ? 'notebook-mobile-contents' : 'notebook-contents'} onClick={() => setOpen(value => !value)}><Icon kind="list" size={24} /></Button>
        {backLink}
      </div>
      <div className="coding-activity-bottom">
        <div ref={setAccountTarget} className="coding-account-controls" />
        <img className="coding-rail-logo" src={blueLogo} width="1020" height="740" alt="Sky Blue" />
      </div>
    </nav>
    <div className="notebook-layout">
      {!mobile && <aside id="notebook-contents" className="notebook-contents" hidden={!open} aria-labelledby="contents-title">{contents}</aside>}
      {mobile && <dialog ref={panel} id="notebook-mobile-contents" className="notebook-contents-dialog" aria-labelledby="mobile-contents-title"
        onCancel={(event) => { event.preventDefault(); close(); }} onClose={() => setOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <div className="notebook-contents-dialog-body">{contents}</div>
      </dialog>}
      <div className="notebook-step">
        <div className="coding-document-tab">
          <Icon kind="file" size={15} />
          <h1 id="step-title" ref={heading} tabIndex={-1} title={exercise.title}>{exercise.title}</h1>
          {lessonTitle && <span className="coding-lesson-title" title={lessonTitle}>{lessonTitle}</span>}
        </div>
        {warning && <div className="work-warning" role="alert">{warning}</div>}
        <section className="notebook-instructions" aria-labelledby="step-title">
          <MarkdownInstructions key={exercise.id} markdown={exercise.instructionsMarkdown} />
        </section>
        <div className={`notebook-workspace${drawing ? ' has-drawing' : ''}`}>
          {editor}
          {drawing && <div className="notebook-drawing">{drawing}</div>}
          <div className="notebook-output">{output}</div>
        </div>
        <footer className="notebook-statusbar">
          <nav className="notebook-navigation" aria-label={t.lessonExercises}>
            <Button unstyled type="button" title={t.previousExercise} disabled={busy || exerciseIndex === 0} onClick={() => onSelect(exerciseIndex - 1)} aria-label={t.previousExercise}><Icon kind="previous" size={17} /></Button>
            <span className="notebook-step-count" aria-live="polite">{t.stepCount(exerciseIndex + 1, exercises.length)}</span>
            <Button unstyled type="button" title={t.nextExercise} disabled={busy || exerciseIndex === exercises.length - 1} onClick={() => onSelect(exerciseIndex + 1)} aria-label={t.nextExercise}><Icon kind="next" size={17} /></Button>
          </nav>
          {onCompletedChange && <label className="completion-checkbox"><input type="checkbox" checked={completed ?? false} aria-label={t.markCompleted} disabled={readOnly || busy} onChange={event => onCompletedChange(event.target.checked)} />{t.completed}</label>}
          {saveStatus && <span className="save-status notebook-save-status" role="status">{saveStatus}</span>}
        </footer>
      </div>
    </div>
  </main>;
}
