// Prepare private, reviewable files only. This command has NO database connection.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { adaptSnapshot } from './adapt-shared-stages.mjs';

const sourcePath = resolve(process.argv[2] ?? 'course/shared-steps-demo/materials.local.json');
const outputPath = resolve('course/shared-stages');
const raw = await readFile(sourcePath, 'utf8');
const original = JSON.parse(raw);
const adapted = adaptSnapshot(original);
if (!original.lessons.length || new Set(original.lessons.map(lesson => lesson.id)).size !== original.lessons.length) throw new Error('Invalid source lesson identities');
const exercises = original.lessons.flatMap(lesson => lesson.exercises);
if (new Set(exercises.map(exercise => exercise.id)).size !== exercises.length) throw new Error('Duplicate source exercise identity');
const quote = value => `'${String(value).replaceAll("'", "''")}'`;

function sql(rollback = false) {
  const lessonRows = original.lessons.map(lesson => `(${quote(lesson.id)}::uuid,${quote(lesson.slug)},${quote(lesson.title)},${lesson.exercises.length})`);
  const rows = adapted.lessons.flatMap((lesson, lessonIndex) => lesson.exercises.map((after, index) => {
    const before = original.lessons[lessonIndex].exercises[index];
    const current = rollback ? after : before, next = rollback ? before : after;
    return `(${[quote(before.id) + '::uuid', quote(lesson.id) + '::uuid', quote(before.slug), quote(current.title), quote(current.instructionsMarkdown), quote(before.starterCode), quote(before.runtimeType), String(before.hidden), quote(next.title), quote(next.instructionsMarkdown)].join(',')})`;
  }));
  return `-- PRIVATE: reviewed content update only; no INSERT/DELETE and no writes to student_work.\n-- ${rollback ? 'Rollback' : 'Apply'} only after approval; original source SHA-256: ${createHash('sha256').update(raw).digest('hex')}\nbegin;\nlock table public.lessons, public.exercises in share row exclusive mode;\ncreate temporary table staged_lessons (id uuid, slug text, title text, exercise_count integer) on commit drop;\ninsert into staged_lessons values\n${lessonRows.join(',\n')};\ncreate temporary table staged_exercises (id uuid, lesson_id uuid, slug text, old_title text, old_markdown text, starter text, runtime text, hidden boolean, new_title text, new_markdown text) on commit drop;\ninsert into staged_exercises values\n${rows.join(',\n')};\ndo $checks$ begin\n  if exists(select 1 from staged_lessons s left join public.lessons l on l.id=s.id where l.id is null or l.slug<>s.slug or l.title<>s.title or (select count(*) from public.exercises e where e.lesson_id=l.id)<>s.exercise_count) then raise exception 'Lesson changed since snapshot; refresh and review the conversion'; end if;\n  if exists(select 1 from staged_exercises s left join public.exercises e on e.id=s.id where e.id is null or e.lesson_id<>s.lesson_id or e.slug<>s.slug or e.title<>s.old_title or e.instructions_markdown<>s.old_markdown or e.starter_code<>s.starter or e.runtime_type<>s.runtime or e.is_hidden<>s.hidden) then raise exception 'Exercise changed since snapshot; refresh and review the conversion'; end if;\nend $checks$;\nupdate public.exercises e set title=s.new_title,instructions_markdown=s.new_markdown from staged_exercises s where e.id=s.id and (e.title is distinct from s.new_title or e.instructions_markdown is distinct from s.new_markdown);\ncommit;\n`;
}

await mkdir(outputPath, { recursive: true });
for (const lesson of adapted.lessons) await writeFile(resolve(outputPath, `${lesson.slug}.md`), lesson.markdown);
await writeFile(resolve(outputPath, 'manifest.local.json'), JSON.stringify({ sourcePath, sourceCapturedAt: original.capturedAt,
  sourceSha256: createHash('sha256').update(raw).digest('hex'), lessons: original.lessons.length, exercises: exercises.length,
  report: adapted.report }, null, 2));
await writeFile(resolve(outputPath, 'apply.local.sql'), sql());
await writeFile(resolve(outputPath, 'rollback.local.sql'), sql(true));
console.log(JSON.stringify({ outputPath, lessons: original.lessons.length, exercises: exercises.length,
  stagedProjects: adapted.report.filter(item => item.stages.length).length,
  stageCounts: adapted.report.filter(item => item.stages.length).map(item => ({ title: item.title, stages: item.stages.length })), databaseWrites: 0 }, null, 2));
