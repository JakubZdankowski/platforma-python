// PROTOTYPE: one exercise owns one draft; instruction stages are presentation only.
import { fromMarkdown } from 'mdast-util-from-markdown';
import type { Exercise } from '../../exercises/types';

export interface SourceExercise extends Exercise { slug: string; hidden: boolean }
export interface Snapshot {
  capturedAt: string;
  lessons: { id: string; slug: string; title: string; exercises: SourceExercise[] }[];
}
export interface Stage { title: string; markdown: string }
export interface PrototypeExercise extends SourceExercise {
  lessonTitle: string;
  overview: string;
  stages: Stage[];
  localFixes: string[];
}
export interface Draft { code: string; completed: boolean; lastRun?: string }
export interface DemoState { drafts: Record<string, Draft>; exerciseId: string; stageIndex: number }
interface MarkdownNode { type: string; value?: string; children?: readonly MarkdownNode[] }
const nodeText = (node: MarkdownNode): string => node.value ?? node.children?.map(nodeText).join('') ?? '';
export const storageKey = 'python-classroom:prototype-shared-steps:v1';

export function prepareMaterials(snapshot: Snapshot): PrototypeExercise[] {
  return snapshot.lessons.flatMap(lesson => lesson.exercises.filter(exercise => !exercise.hidden).map(exercise => {
    let markdown = exercise.instructionsMarkdown;
    const localFixes: string[] = [];
    const last = fromMarkdown(markdown).children.at(-1);
    if (last?.type === 'code') {
      const raw = markdown.slice(last.position!.start.offset!);
      const fence = /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1];
      if (fence && !new RegExp(`\\n {0,3}${fence[0]}{${fence.length},}\\s*$`).test(raw)) {
        markdown = `${markdown.trimEnd()}\n${fence}\n`;
        localFixes.push('Domknięto blok kodu w lokalnej kopii instrukcji.');
      }
    }
    let title = exercise.title;
    if (title === 'Nowe ćwiczenie') { title = `Projekt: ${lesson.title}`; localFixes.push('Nadano projektowi opisowy tytuł w demie.'); }
    const headings = fromMarkdown(markdown).children.filter(node => node.type === 'heading');
    const projectStages = headings.filter(node => /^(?:Krok|Etap)\s*\d+/iu.test(nodeText(node)));
    const starts = projectStages.length >= 2 ? headings.filter(node => projectStages.includes(node)
      || /^(?:Testowanie gry|Wyzwania dodatkowe)$/iu.test(nodeText(node))) : [];
    const stages = starts.length ? starts.map((node, index) => ({ title: nodeText(node),
      markdown: markdown.slice(node.position!.end.offset!, starts[index + 1]?.position!.start.offset).trim() }))
      : [{ title, markdown }];
    let overview = starts.length ? markdown.slice(0, starts[0]!.position!.start.offset!).trim() : '';
    const heading = fromMarkdown(overview).children[0];
    if (heading?.type === 'heading' && heading.depth === 1) overview = overview.slice(heading.position!.end.offset!).trim();
    return { ...exercise, title, lessonTitle: lesson.title, overview, stages, localFixes };
  }));
}

export function initialState(exercises: PrototypeExercise[]): DemoState {
  const defaults = Object.fromEntries(exercises.map(exercise => [exercise.id, { code: exercise.starterCode, completed: false }]));
  const selected = exercises.find(exercise => exercise.title === 'Projekt: Kreator Postaci') ?? exercises[0]!;
  let state: DemoState = { drafts: defaults, exerciseId: selected.id, stageIndex: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as DemoState | null;
    if (saved?.drafts) for (const exercise of exercises) {
      const draft = saved.drafts[exercise.id];
      if (draft && typeof draft.code === 'string') state.drafts[exercise.id] = { code: draft.code, completed: draft.completed === true, lastRun: draft.lastRun };
    }
    const exercise = exercises.find(item => item.id === saved?.exerciseId);
    if (exercise && Number.isInteger(saved?.stageIndex)) state = { ...state, exerciseId: exercise.id, stageIndex: Math.max(0, Math.min(saved!.stageIndex, exercise.stages.length - 1)) };
  } catch { /* An unavailable local cache must not prevent trying the prototype. */ }
  return state;
}
