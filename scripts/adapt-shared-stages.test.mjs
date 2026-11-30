import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptExercise, adaptSnapshot } from './adapt-shared-stages.mjs';
import { parseInstructionStages } from '../src/lessons/instructionStages.mjs';
import { parseNotebook } from '../src/lessons/notebookFormat.mjs';

test('legacy conversion is idempotent, closes missing fences and keeps all exercise settings', () => {
  const source = { id: 'old-exercise-uuid', slug: 'existing-key', title: 'Projekt', starterCode: '# starter\n', runtimeType: 'python-turtle', hidden: true,
    instructionsMarkdown: '# Projekt\n\n## Etap 1\n\nTreść.\n\n## Etap 2\n\n### Podpowiedź\n\n```python\nprint("wskazówka")' };
  const first = adaptExercise(source);
  assert.deepEqual(first.fixes, ['closed-code-fence']);
  assert.equal(parseInstructionStages(first.exercise.instructionsMarkdown).stages.length, 2);
  assert.deepEqual(adaptExercise(first.exercise).exercise, first.exercise);
  const snapshot = { lessons: [{ id: 'old-lesson-uuid', slug: 'lesson', title: 'Lekcja', exercises: [source] }] };
  const adapted = adaptSnapshot(snapshot);
  assert.equal(adapted.lessons[0].id, snapshot.lessons[0].id);
  assert.equal(adapted.lessons[0].exercises[0].id, source.id);
  const parsed = parseNotebook(adapted.lessons[0].markdown).exercises[0];
  assert.equal(parsed.slug, source.slug); assert.equal(parsed.code, source.starterCode);
  assert.equal(parsed.runtime, source.runtimeType); assert.equal(parsed.hidden, source.hidden);
});
