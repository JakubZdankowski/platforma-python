import { describe, expect, it } from 'vitest';
import { normalizeStepMarkdown, parseNotebook, serializeNotebook, type LessonNotebook } from './notebookFormat.mjs';
import { mergeNotebookExercises } from '../staff/notebookDraft';

const notebook: LessonNotebook = {
  slug: 'pierwsza-lekcja', title: 'Lekcja „Python”: "żółw"', exercises: [
    { slug: 'exercise-01', title: 'Powitanie <imię> #1', markdown: '## Zadanie\n\nWypisz imię.\n\n### Podpowiedź\n\nUżyj `print()`.', code: 'print("Cześć!")', runtime: 'python-console', hidden: false },
    { slug: 'exercise-02', title: 'Kwadrat', markdown: 'Narysuj **kwadrat**.', code: 'forward(40)\n', runtime: 'python-turtle', hidden: true },
  ],
};

describe('lesson notebook format', () => {
  it('round trips explanation items without a starter, preserving kind, media and legacy starter data', () => {
    const explanation = { slug: 'explanation', title: 'Wyjaśnienie', kind: 'explanation' as const, markdown: 'Opis.\n\n![Grafika](/lesson-media/assignment.svg)\n\n<video controls src="https://example.test/demo.webm"></video>', code: '', runtime: 'python-console' as const, hidden: false };
    const source = serializeNotebook({ ...notebook, exercises: [explanation, notebook.exercises[0]!] });
    expect(parseNotebook(source).exercises[0]).toEqual(explanation);
    expect((source.match(/python starter/g) ?? [])).toHaveLength(1);
    const preserved = { ...explanation, code: '# wcześniejszy starter\n' };
    expect(parseNotebook(serializeNotebook({ ...notebook, exercises: [preserved] })).exercises[0]).toEqual(preserved);
    expect(() => parseNotebook(source.replace('"kind":"explanation"', '"kind":"unknown"'))).toThrow(/typ elementu/);
  });
  it('round trips keys, Unicode, starter code, runtimes and hidden steps; normalizes old headings once', () => {
    const source = serializeNotebook(notebook);
    const parsed = parseNotebook(source.replaceAll('\n', '\r\n'));
    expect(parsed).toEqual({ ...notebook, exercises: notebook.exercises.map(e => ({ ...e, markdown: normalizeStepMarkdown(e.markdown) })) });
    expect(serializeNotebook(parsed)).toBe(source);
    expect(parsed.exercises[0]!.markdown).toContain('#### Podpowiedź');
  });

  it.each(['', 'x = 1', 'x = 1\n', 'x = 1\n\n', 's = "```"'])('preserves starter code exactly: %j', code => {
    const lesson = { ...notebook, exercises: [{ ...notebook.exercises[0]!, code }] };
    expect(parseNotebook(serializeNotebook(lesson)).exercises[0]!.code).toBe(code);
  });

  it('ignores H2 inside fenced code, lists, quotes and HTML, and strips private solutions', () => {
    const markdown = 'Treść.\n\n````markdown\n## Przykład\n```python\nx = 1\n```\n````\n\n> ## Cytat\n\n- Punkt\n\n  ## W liście\n\n<div>\n## HTML\n</div>\n\n```python solution\nSECRET_SOLUTION\n```';
    const parsed = parseNotebook(serializeNotebook({ ...notebook, exercises: [{ ...notebook.exercises[0]!, markdown }] }));
    expect(parsed.exercises).toHaveLength(1);
    expect(parsed.exercises[0]!.markdown).toContain('## Przykład');
    expect(JSON.stringify(parsed)).not.toContain('SECRET_SOLUTION');
  });

  it('rejects duplicate keys, malformed metadata and unfinished starter fences', () => {
    const source = serializeNotebook(notebook);
    expect(() => parseNotebook(source.replace('exercise-02', 'exercise-01'))).toThrow(/powtórzony klucz/);
    expect(() => parseNotebook(source.replace('"slug":"exercise-01"', '"slug":"Zły klucz"'))).toThrow(/nieprawidłowy klucz/);
    expect(() => parseNotebook(source.replace('"hidden":false', '"hidden":"false"'))).toThrow(/hidden/);
    expect(() => parseNotebook(source.trimEnd().slice(0, -3))).toThrow(/niezamknięty/);
    expect(() => parseNotebook(source.replace('<!-- exercise:', '<!-- unknown:'))).toThrow(/brak komentarza/);
  });

  it('preserves an indented code example at the beginning of an instruction', () => {
    const markdown = '    print("przykład")\n\nNapisz własny program.';
    expect(parseNotebook(serializeNotebook({ ...notebook, exercises: [{ ...notebook.exercises[0]!, markdown }] })).exercises[0]!.markdown).toBe(markdown);
  });

  it('matches saved identities through renames/reordering and retains omitted exercises as hidden', () => {
    const existing = notebook.exercises.map((e, index) => ({ ...e, id: `uuid-${index}` }));
    const incoming = [{ ...notebook.exercises[1]!, title: 'Nowa nazwa', hidden: false }, { ...notebook.exercises[0]!, slug: 'new-step' }];
    const merged = mergeNotebookExercises(existing, incoming);
    expect(merged.map(e => [e.slug, e.id, e.hidden])).toEqual([
      ['exercise-02', 'uuid-1', false], ['new-step', undefined, false], ['exercise-01', 'uuid-0', true],
    ]);
    expect(existing[0]!.hidden).toBe(false);
  });
});
