import type { NotebookExercise } from '../lessons/notebookFormat.mjs';

export type ExerciseDraft = NotebookExercise & { id?: string };

/** Match identities before saving; omitted steps remain recoverable in the teacher's outline. */
export function mergeNotebookExercises(existing: readonly ExerciseDraft[], incoming: readonly NotebookExercise[]): ExerciseDraft[] {
  const bySlug = new Map(existing.map(exercise => [exercise.slug, exercise]));
  const included = new Set(incoming.map(exercise => exercise.slug));
  return [
    ...incoming.map(exercise => ({ ...exercise, id: bySlug.get(exercise.slug)?.id })),
    ...existing.filter(exercise => !included.has(exercise.slug)).map(exercise => ({ ...exercise, hidden: true })),
  ];
}
