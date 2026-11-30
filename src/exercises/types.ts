export type RuntimeType = 'python-console' | 'python-turtle';
export type LessonItemKind = 'exercise' | 'explanation';

export interface Exercise {
  id: string;
  /** Omitted by legacy materials; those remain coding exercises. */
  kind?: LessonItemKind;
  title: string;
  instructionsMarkdown: string;
  starterCode: string;
  /** `python-turtle` shows the Turtle canvas and provides Turtle functions without an import. */
  runtimeType: RuntimeType;
}
