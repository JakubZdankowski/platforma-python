import { describe, expect, it } from 'vitest';
import { parseInstructionStages } from './instructionStages.mjs';
import { parseNotebook, serializeNotebook } from './notebookFormat.mjs';

const markdown = 'Wspólny wstęp.\n\n### Pobierz dane\n<!-- stage: {"slug":"dane"} -->\n\nPierwsze polecenie.\n\n### Podpowiedź\n\nUżyj input().\n\n### Wynik\n<!-- stage: {"slug":"wynik"} -->\n\nWyświetl wynik.';

describe('explicit instruction stages', () => {
  it('splits marked stages only, retaining the introduction and attached hints', () => {
    const result = parseInstructionStages(markdown);
    expect(result.overview).toBe('Wspólny wstęp.');
    expect(result.stages.map(stage => stage.slug)).toEqual(['dane', 'wynik']);
    expect(result.stages[0]!.markdown).toContain('### Podpowiedź');
    expect(parseInstructionStages('## Zadanie\n\n### Krok 1\n\nTreść.').stages).toEqual([]);
  });
  it('preserves explicit identity through titles, ordering, CRLF, and full lesson round trips', () => {
    const source = serializeNotebook({ slug: 'lekcja', title: 'Lekcja', exercises: [{ slug: 'projekt', title: 'Projekt', markdown,
      code: 'print("starter")\n', runtime: 'python-console', hidden: false }] });
    const exercise = parseNotebook(source.replaceAll('\n', '\r\n')).exercises[0]!;
    expect(parseInstructionStages(exercise.markdown)).toEqual(parseInstructionStages(markdown));
    const { stages } = parseInstructionStages(markdown);
    const reordered = stages.reverse().map(stage => `### Nowy tytuł\n<!-- stage: ${JSON.stringify({ slug: stage.slug })} -->\n\n${stage.markdown}`).join('\n\n');
    expect(parseInstructionStages(reordered).stages.map(stage => stage.slug)).toEqual(['wynik', 'dane']);
  });
  it('ignores headings and markers in examples, lists and quotes', () => {
    const example = '```markdown\n### Przykład\n<!-- stage: {"slug":"example"} -->\n```\n\n> ### Cytat\n> <!-- stage: {"slug":"quote"} -->\n\n- Punkt\n\n  ### Lista\n  <!-- stage: {"slug":"list"} -->';
    expect(parseInstructionStages(example).stages).toEqual([]);
  });
  it('retains indentation of a code example starting a stage', () => {
    expect(parseInstructionStages('### Kod\n<!-- stage: {"slug":"code"} -->\n\n    print("przykład")\n\nPolecenie.').stages[0]!.markdown).toBe('    print("przykład")\n\nPolecenie.');
  });
  it.each([
    markdown.replace('"wynik"', '"dane"'),
    markdown.replace('"wynik"', '"Zły klucz"'),
    markdown.replace('### Wynik', '## Wynik'),
    markdown.replace('{"slug":"wynik"}', '{bad}'),
    markdown.replace('Wyświetl wynik.', ''),
    '<!-- stage: {"slug":"orphan"} -->\n\nTreść.',
  ])('rejects ambiguous or invalid content before saving: %s', source => {
    expect(() => parseInstructionStages(source)).toThrow();
    expect(() => serializeNotebook({ slug: 'lesson', title: 'Lesson', exercises: [{ slug: 'project', title: 'Project', markdown: source, code: '', runtime: 'python-console', hidden: false }] })).toThrow();
  });
});
