export interface NotebookExercise {
  kind?: 'exercise' | 'explanation';
  slug: string;
  title: string;
  markdown: string;
  code: string;
  runtime: 'python-console' | 'python-turtle';
  hidden: boolean;
}
export interface LessonNotebook {
  slug: string;
  title: string;
  exercises: readonly NotebookExercise[];
}
export function parseFrontmatter(source: string, filename: string): { metadata: Record<string, string>; body: string };
export function parseNotebook(source: string, filename?: string): LessonNotebook;
export function serializeNotebook(lesson: LessonNotebook): string;
export function normalizeStepMarkdown(source: string): string;
