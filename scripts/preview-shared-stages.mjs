// Review the real application against a LOCAL database and copied authored content.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { adaptSnapshot } from './adapt-shared-stages.mjs';

const workdir = process.env.SUPABASE_TEST_WORKDIR ?? (existsSync('course/shared-stages-db/supabase/config.toml') ? resolve('course/shared-stages-db') : process.cwd());
const keys = JSON.parse(execSync('pnpm exec supabase status -o json', { cwd: workdir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const url = keys.API_URL;
if (!url || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) throw new Error('Review server requires a local database.');
const admin = createClient(url, keys.SECRET_KEY ?? keys.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const check = result => { if (result.error) throw result.error; return result.data; };
const source = JSON.parse(readFileSync('course/shared-steps-demo/materials.local.json', 'utf8'));
const converted = adaptSnapshot(source);
const staffEmail = 'shared-stages-review@example.test';
const staffPassword = 'stages-review-local';
const username = 'demo-etapy', password = 'stages-demo-local';
async function account(email, accountPassword, metadata) {
  const users = check(await admin.auth.admin.listUsers({ perPage: 1000 }));
  const existing = users.users.find(user => user.email === email);
  if (existing) return existing.id;
  return check(await admin.auth.admin.createUser({ email, password: accountPassword, email_confirm: true, app_metadata: metadata })).user.id;
}
const owner = await account(staffEmail, staffPassword, { role: 'admin', display_name: 'Lokalny podgląd etapów' });
const studentId = await account(`${username}.${owner.replaceAll('-', '')}@students.invalid`, password,
  { role: 'student', username, display_name: 'Uczeń demo', created_by: owner });
const classroom = check(await admin.from('classes').select('id').eq('teacher_id', owner).eq('name', 'Podgląd etapów').maybeSingle())
  ?? check(await admin.from('classes').insert({ teacher_id: owner, name: 'Podgląd etapów', join_code: `D${crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}` }).select('id').single());
check(await admin.from('class_members').upsert({ class_id: classroom.id, student_id: studentId }, { onConflict: 'class_id,student_id' }));
const module = check(await admin.from('modules').select('id').eq('teacher_id', owner).eq('title', 'Materiały z etapami').maybeSingle())
  ?? check(await admin.from('modules').insert({ teacher_id: owner, title: 'Materiały z etapami' }).select('id').single());
check(await admin.from('group_module_assignments').upsert({ class_id: classroom.id, module_id: module.id }));
let projectId;
for (const [index, lesson] of source.lessons.entries()) {
  const existing = check(await admin.from('lessons').select('id').eq('teacher_id', owner).eq('slug', lesson.slug).maybeSingle());
  let lessonId = existing?.id;
  if (!existing) {
    const args = { p_teacher_id: owner, p_slug: lesson.slug, p_title: lesson.title, p_status: 'approved' };
    lessonId = check(await admin.rpc('save_notebook', { ...args, p_exercises: lesson.exercises.map(exercise => ({ slug: exercise.slug,
      title: exercise.title, markdown: exercise.instructionsMarkdown, code: exercise.starterCode, runtime: exercise.runtimeType, hidden: exercise.hidden, kind: exercise.kind })) }));
    const exercises = check(await admin.from('exercises').select('id,slug,title,starter_code').eq('lesson_id', lessonId));
    check(await admin.from('student_work').insert(exercises.map(exercise => ({ student_id: studentId, exercise_id: exercise.id,
      code: exercise.title === 'Projekt: Kreator Postaci' ? '# Lokalna praca zapisana przed adaptacją instrukcji.\nprint("Moja wcześniejsza praca")' : exercise.starter_code,
      status: exercise.title === 'Projekt: Kreator Postaci' ? 'completed' : 'not_started',
      last_run_at: exercise.title === 'Projekt: Kreator Postaci' ? '2026-11-01T12:00:00Z' : null,
      last_run_success: exercise.title === 'Projekt: Kreator Postaci' ? true : null }))));
    const before = check(await admin.from('student_work').select('*').eq('student_id', studentId).order('exercise_id'));
    check(await admin.rpc('save_notebook', { ...args, p_exercises: converted.lessons[index].exercises.map(exercise => ({ slug: exercise.slug,
      title: exercise.title, markdown: exercise.instructionsMarkdown, code: exercise.starterCode, runtime: exercise.runtimeType, hidden: exercise.hidden, kind: exercise.kind })) }));
    const after = check(await admin.from('student_work').select('*').eq('student_id', studentId).order('exercise_id'));
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Local work verification failed');
  }
  check(await admin.from('module_lessons').upsert({ module_id: module.id, lesson_id: lessonId, position: index }));
  const project = check(await admin.from('exercises').select('id').eq('lesson_id', lessonId).eq('title', 'Projekt: Kreator Postaci').maybeSingle());
  if (project) projectId = project.id;
}
const mediaLesson = check(await admin.from('lessons').select('id').eq('teacher_id', owner).eq('slug', 'explanations-demo').maybeSingle());
const mediaLessonId = mediaLesson?.id ?? check(await admin.rpc('save_notebook', { p_teacher_id: owner, p_slug: 'explanations-demo',
  p_title: 'Wyjaśnienia i multimedia — demo', p_status: 'approved', p_exercises: [
    { slug: 'explanation-image', kind: 'explanation', title: 'Czym jest zmienna?', markdown: 'Zmienna to nazwa, pod którą przechowujesz wartość.\n\nInstrukcja `x = 7` przypisuje liczbę 7 do zmiennej x.\n\n![Schemat przypisania wartości 7 do zmiennej x](/lesson-media/assignment.svg)\n\nNie musisz tu pisać kodu. Przejdź dalej, kiedy przeczytasz wyjaśnienie.', code: '', runtime: 'python-console', hidden: false },
    { slug: 'explanation-animation', kind: 'explanation', title: 'Zobacz przypisanie w ruchu', markdown: 'Animacja pokazuje, jak wartość trafia do zmiennej. Możesz ją uruchomić i zatrzymać przyciskami odtwarzacza.\n\n<video controls src="/lesson-media/assignment.webm" title="Animacja przypisania wartości do zmiennej">Przypisanie wartości.</video>\n\nTak samo możesz dodać GIF jako grafikę.', code: '', runtime: 'python-console', hidden: false },
    { slug: 'explanation-practice', kind: 'exercise', title: 'Teraz napisz własny program', markdown: 'Przypisz wartość do zmiennej `x`, a następnie wyświetl ją poleceniem `print(x)`.', code: 'x = 7\nprint(x)', runtime: 'python-console', hidden: false },
  ] }));
check(await admin.from('module_lessons').upsert({ module_id: module.id, lesson_id: mediaLessonId, position: source.lessons.length }));
if (process.argv.includes('--seed-only')) { console.log('Lokalna lekcja „Wyjaśnienia i multimedia — demo” jest gotowa. Produkcja pozostaje bez zmian.'); process.exit(0); }
// Only public local browser configuration. The service key stays in this Node process.
for (const key of Object.keys(process.env)) if (key.startsWith('VITE_')) delete process.env[key];
process.env.VITE_SUPABASE_URL = url;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = keys.PUBLISHABLE_KEY ?? keys.ANON_KEY;
const server = await createServer({ configFile: false, envDir: false, plugins: [react(), {
  name: 'local-review-network', configureServer(vite) { vite.middlewares.use((request, response, next) => {
    response.setHeader('Content-Security-Policy', `connect-src 'self' ${url} ${url.replace(/^http/, 'ws')} ws://127.0.0.1:${request.socket.localPort}`);
    next();
  }); },
}], worker: { format: 'es' }, server: { host: '127.0.0.1', port: 4180, strictPort: false } });
await server.listen();
const address = server.resolvedUrls.local[0];
console.log(`\nLokalny podgląd aplikacji: ${address}join\nUczeń: ${username} / ${password}\nPanel lokalnego administratora: ${address}login\nAdministrator: ${staffEmail} / ${staffPassword}\nProjekt: ${address}student/exercises/${projectId}\nMateriały i przykładowe prace istnieją wyłącznie w lokalnej bazie.\n`);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await server.close(); process.exit(0); });
