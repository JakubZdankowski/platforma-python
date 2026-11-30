import { fromMarkdown } from 'mdast-util-from-markdown';
import { parseInstructionStages } from './instructionStages.mjs';

const slugPattern = /^[a-z0-9][a-z0-9_-]*$/;
const runtimes = new Set(['python-console', 'python-turtle']);

function fail(filename, message) { throw new Error(`${filename}: ${message}`); }
function checkSlug(slug, filename) {
  if (typeof slug !== 'string' || !slugPattern.test(slug)) fail(filename, 'nieprawidłowy klucz (użyj małych liter a–z, cyfr, - lub _).');
}
function checkTitle(title, filename) {
  if (typeof title !== 'string' || !title.trim() || title.length > 200 || /[\r\n]/.test(title)) fail(filename, 'tytuł musi mieć od 1 do 200 znaków w jednej linii.');
}

export function parseFrontmatter(source, filename) {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/.exec(normalized);
  if (!match) fail(filename, 'brak metadanych otoczonych liniami ---.');
  const metadata = {};
  for (const line of match[1].split('\n')) {
    if (!line.trim()) continue;
    const field = /^([a-z_]+):\s*(.*?)\s*$/.exec(line);
    if (!field || Object.hasOwn(metadata, field[1])) fail(filename, 'nieprawidłowe lub powtórzone pole metadanych.');
    let value = field[2];
    if (value.startsWith('"')) {
      try { value = JSON.parse(value); } catch { fail(filename, 'nieprawidłowa wartość w cudzysłowie.'); }
    } else value = value.replace(/^'(.*)'$/, '$1');
    if (typeof value !== 'string') fail(filename, 'wartości metadanych muszą być tekstem.');
    metadata[field[1]] = value;
  }
  checkTitle(metadata.title, filename);
  return { metadata, body: match[2] };
}

function nodeText(node) { return node.value ?? node.children?.map(nodeText).join('') ?? ''; }
function trimBlankLines(source) { return source.replace(/^(?:[\t ]*\n)+/, '').replace(/(?:\n[\t ]*)+$/, ''); }
function visit(node, callback) { callback(node); node.children?.forEach(child => visit(child, callback)); }
function applyEdits(source, edits) {
  for (const edit of edits.sort((a, b) => b.start - a.start)) source = source.slice(0, edit.start) + edit.value + source.slice(edit.end);
  return source;
}

function exerciseBody(source, filename, explanation = false) {
  const tree = fromMarkdown(source);
  const edits = [];
  let code;
  visit(tree, node => {
    if (node.type !== 'code' || node.lang !== 'python' || !['starter', 'solution'].includes(node.meta)) return;
    const start = node.position.start.offset, end = node.position.end.offset;
    const raw = source.slice(start, end);
    const opening = /^(`{3,}|~{3,})/.exec(raw);
    if (!opening || !new RegExp(`\n {0,3}${opening[1][0]}{${opening[1].length},}\\s*$`).test(raw)) fail(filename, 'niezamknięty blok kodu.');
    if (node.meta === 'starter') {
      if (code !== undefined) fail(filename, 'krok zawiera więcej niż jeden blok python starter.');
      if (!tree.children.includes(node)) fail(filename, 'blok python starter musi znajdować się poza listą i cytatem.');
      code = node.value;
    }
    edits.push({ start, end, value: '' });
  });
  if (code === undefined && !explanation) fail(filename, 'ćwiczenie wymaga bloku python starter (może być pusty).');
  const markdown = trimBlankLines(applyEdits(source, edits));
  if (!markdown.trim()) fail(filename, 'uzupełnij treść polecenia.');
  parseInstructionStages(markdown, filename);
  return { markdown, code: code ?? '' };
}

export function parseNotebook(source, filename = 'lesson.md') {
  const { metadata, body } = parseFrontmatter(source, filename);
  if (metadata.format !== 'notebook-v1') fail(filename, 'oczekiwano format: notebook-v1.');
  checkSlug(metadata.slug, filename);
  const nodes = fromMarkdown(body).children;
  const headings = nodes.filter(node => node.type === 'heading' && node.depth === 2);
  if (!headings.length) fail(filename, 'dodaj co najmniej jeden krok z nagłówkiem ##.');
  const preamble = body.slice(0, headings[0].position.start.offset).trim();
  if (preamble) fail(filename, 'treść lekcji musi zaczynać się od pierwszego kroku ##.');
  const keys = new Set();
  const exercises = headings.map((heading, index) => {
    const title = nodeText(heading).trim();
    checkTitle(title, filename);
    const section = trimBlankLines(body.slice(heading.position.end.offset, headings[index + 1]?.position.start.offset));
    const marker = /^ {0,3}<!-- exercise:[\t ]*([^\n]*?)[\t ]*-->[\t ]*(?:\n|$)/.exec(section);
    if (!marker) fail(filename, `krok ${index + 1}: brak komentarza <!-- exercise: {...} --> ze stałym kluczem.`);
    let settings;
    try { settings = JSON.parse(marker[1]); } catch { fail(filename, `krok ${index + 1}: nieprawidłowe metadane kroku.`); }
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) fail(filename, 'nieprawidłowe metadane kroku.');
    if (settings.kind !== undefined && !['exercise', 'explanation'].includes(settings.kind)) fail(filename, 'nieprawidłowy typ elementu.');
    if (settings.kind === 'explanation' && settings.runtime === undefined) settings.runtime = 'python-console';
    checkSlug(settings.slug, filename);
    if (keys.has(settings.slug)) fail(filename, `powtórzony klucz kroku: ${settings.slug}.`);
    keys.add(settings.slug);
    if (!runtimes.has(settings.runtime) || typeof settings.hidden !== 'boolean') fail(filename, 'krok wymaga runtime oraz hidden: true/false.');
    return { slug: settings.slug, title, runtime: settings.runtime, hidden: settings.hidden,
      ...(settings.kind !== undefined ? { kind: settings.kind } : {}), ...exerciseBody(section.slice(marker[0].length), filename, settings.kind === 'explanation') };
  });
  return { slug: metadata.slug, title: metadata.title, exercises };
}

/** Reserve H2 for steps; conversion is stable on subsequent exports. Code, HTML and nested headings stay intact. */
export function normalizeStepMarkdown(source) {
  source = source.replace(/\r\n?/g, '\n');
  const tree = fromMarkdown(source);
  const headings = tree.children.filter(node => node.type === 'heading');
  const shift = Math.max(0, 3 - Math.min(6, ...headings.map(node => node.depth)));
  const edits = headings.map(node => {
    const start = node.position.start.offset, end = node.position.end.offset;
    const raw = source.slice(start, end);
    const text = /^ {0,3}#{1,6}(?:[\t ]+|$)/.test(raw)
      ? raw.replace(/^ {0,3}#{1,6}[\t ]*/, '')
      : raw.replace(/\n {0,3}(?:=+|-+)[\t ]*$/, '');
    return { start, end, value: `${'#'.repeat(Math.min(6, node.depth + shift))} ${text}` };
  });
  visit(tree, node => {
    if (node.type === 'code' && node.lang === 'python' && node.meta === 'solution') edits.push({ start: node.position.start.offset, end: node.position.end.offset, value: '' });
  });
  return trimBlankLines(applyEdits(source, edits));
}

export function serializeNotebook(lesson) {
  checkSlug(lesson.slug, 'lesson.md');
  checkTitle(lesson.title, 'lesson.md');
  const keys = new Set();
  const sections = lesson.exercises.map(exercise => {
    if (exercise.kind !== undefined && !['exercise', 'explanation'].includes(exercise.kind)) fail('lesson.md', 'nieprawidłowy typ elementu.');
    parseInstructionStages(exercise.markdown, 'lesson.md');
    checkSlug(exercise.slug, 'lesson.md');
    checkTitle(exercise.title, 'lesson.md');
    if (keys.has(exercise.slug)) fail('lesson.md', `powtórzony klucz kroku: ${exercise.slug}.`);
    keys.add(exercise.slug);
    const settings = JSON.stringify({ slug: exercise.slug, runtime: exercise.runtime, hidden: exercise.hidden, kind: exercise.kind });
    const title = exercise.title.replace(/[\\`*_[\]<>#~&]/g, '\\$&');
    // A longer fence prevents student starter code containing backticks from closing its own block.
    const fence = '`'.repeat(Math.max(3, ...(exercise.code.match(/`+/g) ?? []).map(run => run.length + 1)));
    const starter = exercise.kind === 'explanation' && !exercise.code ? '' : `\n\n${fence}python starter\n${exercise.code}\n${fence}`;
    return `## ${title}\n<!-- exercise: ${settings} -->\n\n${normalizeStepMarkdown(exercise.markdown)}${starter}`;
  });
  const content = `---\nformat: notebook-v1\nslug: ${lesson.slug}\ntitle: ${JSON.stringify(lesson.title)}\n---\n\n${sections.join('\n\n')}\n`;
  parseNotebook(content);
  return content;
}
