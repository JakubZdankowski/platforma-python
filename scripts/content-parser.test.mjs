import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExercise, readCourse } from './content-parser.mjs';
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serializeNotebook } from '../src/lessons/notebookFormat.mjs';

const document = (body) => `---\ntitle: "Zażółć gęślą jaźń"\nruntime: python-console\n---\n${body}`;
test('legacy explanation files accept media without a starter and validate their kind', () => {
  const source = '---\ntitle: Wyjaśnienie\nkind: explanation\n---\nOpis.\n\n![Grafika](https://example.test/image.gif)';
  const parsed = parseExercise(source, 'exercise-01.md');
  assert.equal(parsed.kind, 'explanation'); assert.equal(parsed.starter_code, ''); assert.equal(parsed.runtime_type, 'python-console');
  assert.throws(() => parseExercise(source.replace('kind: explanation', 'kind: bad-kind'), 'exercise-01.md'), /kind/);
});
test('extracts starter and removes solutions without damaging ordinary fenced code', () => {
  const parsed = parseExercise(document('## Zadanie\n```python\nprint("example")\n```\n```python starter\nprint("start")\n```\n```python solution\nSECRET_SOLUTION\n```'), 'exercise-01.md');
  assert.equal(parsed.starter_code, 'print("start")\n');
  assert.equal(parsed.title, 'Zażółć gęślą jaźń');
  assert.equal(parsed.instructions_markdown, '## Zadanie\n```python\nprint("example")\n```');
  assert.ok(!JSON.stringify(parsed).includes('SECRET_SOLUTION'));
});
test('rejects malformed content before import', () => {
  assert.throws(() => parseExercise(document('```python starter\nx\n'), 'exercise-01.md'), /unclosed/);
  assert.throws(() => parseExercise(document('instructions only'), 'exercise-01.md'), /starter/);
  assert.throws(() => parseExercise(document('```python starter\nx\n```\n```python starter\ny\n```'), 'exercise-01.md'), /duplicate/);
});
test('supports CRLF and longer fences; nested examples remain instructions', () => {
  const parsed = parseExercise(document('````markdown\n```python solution\nexample\n```\n````\n~~~python starter\nx = 1\n~~~').replaceAll('\n', '\r\n'), 'exercise-01.md');
  assert.equal(parsed.starter_code, 'x = 1\n');
  assert.ok(parsed.instructions_markdown.includes('example'));
});
test('loads the public sample course in lesson/exercise order', async () => {
  const lessons = await readCourse('course-example');
  assert.equal(lessons.length, 1);
  assert.deepEqual(lessons[0].exercises.map((e) => e.runtime_type), ['python-console', 'python-turtle']);
});

test('reads a single notebook file, flat course, and lesson directory with stable keys', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'python-notebook-'));
  const source = serializeNotebook({ slug: 'old-lesson-key', title: 'Nowa nazwa', exercises: [
    { slug: 'exercise-02', title: 'Nowy tytuł', markdown: '## Zadanie\n\nNapisz kod.', code: '', runtime: 'python-console', hidden: false },
  ] });
  try {
    const file = join(directory, 'renamed-file.md');
    await writeFile(file, source);
    const single = await readCourse(file);
    assert.equal(single[0].slug, 'old-lesson-key');
    assert.equal(single[0].notebook, true);
    assert.equal(single[0].exercises[0].slug, 'exercise-02');
    assert.equal(single[0].exercises[0].instructions_markdown, '### Zadanie\n\nNapisz kod.');
    assert.deepEqual(await readCourse(directory), single);
    const subdirectory = join(directory, 'old-directory');
    await mkdir(subdirectory);
    await writeFile(join(subdirectory, 'lesson.md'), source);
    assert.deepEqual(await readCourse(subdirectory), single);
    await assert.rejects(readCourse(directory), /Duplicate lesson slug/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
