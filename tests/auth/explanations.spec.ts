import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sessionFixture } from '../db/sessionFixture';
import { parseNotebook } from '../../src/lessons/notebookFormat.mjs';

test('staff authors explanation media; import and student reading preserve coding work and completion', async ({ page, browser }) => {
  const f = await sessionFixture('admin');
  const studentContext = await browser.newContext();
  try {
    const original = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const oldWork = await f.admin.from('student_work').insert({ student_id: f.studentId, exercise_id: original.id, code: 'print("Moje rozwiązanie")', status: 'in_progress', last_run_at: '2026-11-01T12:00:00Z', last_run_success: true }).select('*').single();
    expect(oldWork.error).toBeNull();
    await page.goto('/login'); await page.getByLabel('Adres e-mail').fill(f.teacherEmail); await page.getByLabel('Hasło').fill(f.password);
    await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click(); await expect(page).toHaveURL(/\/admin$/);
    await page.goto(`/admin/materials/${original.lesson_id}`);
    await page.getByRole('button', { name: '+ Wyjaśnienie', exact: true }).click();
    await page.getByLabel('Tytuł wyjaśnienia', { exact: true }).fill('Zmienna — wyjaśnienie');
    await expect(page.getByLabel('Typ elementu')).toHaveValue('explanation');
    await expect(page.getByLabel('Kod początkowy ucznia')).toHaveCount(0);
    await expect(page.getByLabel('Środowisko', { exact: true })).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Instrukcja Markdown', exact: true }).fill('Zmienna przechowuje wartość.');
    await page.getByRole('button', { name: 'Grafika / GIF', exact: true }).click();
    await page.getByLabel('Adres grafiki lub GIF').fill(new URL('/lesson-media/assignment.svg', page.url()).href);
    await page.getByLabel('Opis grafiki', { exact: true }).fill('Przypisanie wartości');
    await page.getByRole('button', { name: 'Wstaw grafikę', exact: true }).click();
    await page.getByRole('button', { name: 'Film / animacja', exact: true }).click();
    await page.getByLabel('Adres filmu (MP4 / WebM)').fill(new URL('/lesson-media/assignment.webm', page.url()).href);
    await page.getByLabel('Tytuł filmu', { exact: true }).fill('Przypisanie w ruchu');
    await page.getByRole('button', { name: 'Wstaw film', exact: true }).click();
    const preview = page.getByRole('region', { name: 'Podgląd instrukcji', exact: true });
    await expect(preview.getByRole('img', { name: 'Przypisanie wartości' })).toBeVisible();
    await expect.poll(() => preview.locator('video').evaluate(video => (video as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2);
    await page.getByRole('button', { name: 'Przesuń wcześniej', exact: true }).click();
    await page.getByRole('button', { name: 'Zatwierdź i zapisz', exact: true }).click();
    await expect(page.locator('.authoring-feedback')).toContainText('Lekcja zatwierdzona');
    const rows = (await f.admin.from('exercises').select('*').eq('lesson_id', original.lesson_id).order('position')).data!;
    const explanation = rows[0]!;
    expect(explanation.kind).toBe('explanation'); expect(explanation.starter_code).toBe(''); expect(rows[1]!.id).toBe(original.id);
    const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Pobierz lekcję .md', exact: true }).click();
    const source = await readFile((await (await download).path())!, 'utf8');
    const parsed = parseNotebook(source); expect(parsed.exercises.map(item => item.kind)).toEqual(['explanation', 'exercise']);
    await page.getByLabel('Plik lekcji Markdown').setInputFiles({ name: 'lesson.md', mimeType: 'text/markdown', buffer: Buffer.from(source) });
    await page.getByRole('button', { name: 'Zatwierdź i zapisz', exact: true }).click(); await expect(page.locator('.authoring-feedback')).toContainText('Lekcja zatwierdzona');
    expect((await f.admin.from('exercises').select('id').eq('lesson_id', original.lesson_id).order('position')).data?.map(item => item.id)).toEqual(rows.map(item => item.id));
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', original.id).single()).data).toEqual(oldWork.data);
    await page.screenshot({ path: 'test-results/explanation-author-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/explanation-author-mobile.png', fullPage: true });

    const student = await studentContext.newPage();
    let pythonLoaded = false; student.on('request', request => { if (request.url().includes('/pyodide/')) pythonLoaded = true; });
    await student.goto('/join'); await student.getByLabel('Nazwa użytkownika').fill(f.username); await student.getByLabel('Hasło').fill(f.password);
    await student.getByRole('button', { name: 'Zaloguj się', exact: true }).click(); await expect(student).toHaveURL(/\/student$/);
    await student.goto(`/student/exercises/${explanation.id}`);
    await expect(student.locator('h1')).toHaveText('Zmienna — wyjaśnienie');
    await expect(student.locator('.cm-editor, .output-panel, .turtle-panel')).toHaveCount(0);
    await expect(student.getByRole('button', { name: 'Uruchom', exact: true })).toHaveCount(0);
    await expect(student.getByRole('img', { name: 'Przypisanie wartości' })).toBeVisible();
    await expect.poll(() => student.locator('video').evaluate(video => (video as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2);
    await student.locator('video').evaluate(async video => { const player = video as HTMLVideoElement; player.muted = true; await player.play(); });
    await expect.poll(() => student.locator('video').evaluate(video => (video as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
    await student.locator('video').evaluate(video => (video as HTMLVideoElement).pause());
    expect(pythonLoaded).toBe(false);
    await student.screenshot({ path: 'test-results/explanation-desktop.png', fullPage: true });
    await student.route('**/rest/v1/student_work?*', async route => route.request().method() === 'PATCH' ? route.fulfill({ status: 503, body: '{}' }) : route.continue());
    await student.getByRole('button', { name: 'Przejdź dalej', exact: true }).click();
    await expect(student.getByRole('alert')).toContainText('nie zostały zapisane');
    await expect(student).toHaveURL(new RegExp(`${explanation.id}$`));
    await student.unroute('**/rest/v1/student_work?*');
    await student.getByRole('button', { name: 'Przejdź dalej', exact: true }).click();
    await expect(student.getByRole('textbox', { name: 'Edytor kodu Python' })).toHaveText('print("Moje rozwiązanie")');
    expect((await f.admin.from('student_work').select('code,status,last_run_at').eq('exercise_id', explanation.id).single()).data).toEqual({ code: '', status: 'completed', last_run_at: null });
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', original.id).single()).data).toEqual(oldWork.data);
    await student.setViewportSize({ width: 390, height: 844 });
    await student.getByRole('button', { name: 'Spis treści', exact: true }).click();
    await student.getByRole('dialog').getByRole('button', { name: /Zmienna — wyjaśnienie/ }).click();
    await expect(student.locator('.cm-editor, .output-panel')).toHaveCount(0);
    expect(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await student.screenshot({ path: 'test-results/explanation-mobile.png', fullPage: true });
  } finally {
    await studentContext.close();
    try { page.once('dialog', dialog => dialog.accept()); await page.goto('/login'); }
    finally { await f.cleanup(); }
  }
});
