import { fromMarkdown } from 'mdast-util-from-markdown';
import { normalizeStepMarkdown, parseNotebook, serializeNotebook } from '../src/lessons/notebookFormat.mjs';
import { parseInstructionStages } from '../src/lessons/instructionStages.mjs';

const nodeText = node => node.value ?? node.children?.map(nodeText).join('') ?? '';

/** One-time conversion of reviewed legacy content. Does not connect to a database. */
export function adaptExercise(exercise) {
  let markdown = exercise.instructionsMarkdown;
  const fixes = [];
  const last = fromMarkdown(markdown).children.at(-1);
  if (last?.type === 'code') {
    const raw = markdown.slice(last.position.start.offset);
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1];
    if (fence && !raw.split('\n').slice(1).some(line => new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`).test(line))) {
      markdown = `${markdown.trimEnd()}\n${fence}\n`;
      fixes.push('closed-code-fence');
    }
  }
  markdown = normalizeStepMarkdown(markdown);
  const existing = parseInstructionStages(markdown);
  if (!existing.stages.length) {
    const headings = fromMarkdown(markdown).children.filter(node => node.type === 'heading');
    const parts = headings.filter(node => /^(?:Krok|Etap)\s*\d+/iu.test(nodeText(node)));
    if (parts.length >= 2) {
      const stages = headings.filter(node => parts.includes(node) || /^(?:Testowanie gry|Wyzwania dodatkowe)$/iu.test(nodeText(node)));
      for (let index = stages.length - 1; index >= 0; index--) {
        const end = stages[index].position.end.offset;
        markdown = `${markdown.slice(0, end)}\n<!-- stage: ${JSON.stringify({ slug: `stage-${String(index + 1).padStart(2, '0')}` })} -->${markdown.slice(end)}`;
      }
    }
  }
  return { exercise: { ...exercise, instructionsMarkdown: markdown }, fixes };
}

export function adaptSnapshot(snapshot) {
  const report = [];
  const lessons = snapshot.lessons.map(lesson => {
    const converted = lesson.exercises.map(source => {
      const { exercise, fixes } = adaptExercise(source);
      if (exercise.title === 'Nowe ćwiczenie' && parseInstructionStages(exercise.instructionsMarkdown).stages.length) {
        exercise.title = `Projekt: ${lesson.title}`;
        fixes.push('project-title');
      }
      report.push({ lessonId: lesson.id, exerciseId: exercise.id, slug: exercise.slug, title: exercise.title,
        stages: parseInstructionStages(exercise.instructionsMarkdown).stages.map(stage => ({ slug: stage.slug, title: stage.title })), fixes });
      return exercise;
    });
    const notebook = { slug: lesson.slug, title: lesson.title, exercises: converted.map(exercise => ({ slug: exercise.slug, title: exercise.title,
      markdown: exercise.instructionsMarkdown, code: exercise.starterCode, runtime: exercise.runtimeType, hidden: exercise.hidden,
      ...(exercise.kind !== undefined ? { kind: exercise.kind } : {}) })) };
    const markdown = serializeNotebook(notebook);
    const restored = parseNotebook(markdown);
    if (restored.exercises.length !== lesson.exercises.length || restored.exercises.some((exercise, index) =>
      exercise.slug !== lesson.exercises[index].slug || exercise.code !== lesson.exercises[index].starterCode
      || exercise.runtime !== lesson.exercises[index].runtimeType || exercise.hidden !== lesson.exercises[index].hidden
      || (exercise.kind ?? 'exercise') !== (lesson.exercises[index].kind ?? 'exercise'))) throw new Error('Conversion changed exercise identity or starter settings');
    return { ...lesson, exercises: converted, markdown };
  });
  return { lessons, report };
}
