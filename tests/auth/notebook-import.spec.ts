import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sessionFixture } from '../db/sessionFixture';
import { parseNotebook, serializeNotebook } from '../../src/lessons/notebookFormat.mjs';

test('website export/import and later manual edits preserve exercise identities and student progress', async ({ page }) => {
  const f = await sessionFixture('admin');
  try {
    const first = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const second = await f.admin.from('exercises').insert({ lesson_id: first.lesson_id, slug: 'omitted-step', title: 'Pomijany krok',
      instructions_markdown: '## Instrukcja\n\nZadanie.', starter_code: '', runtime_type: 'python-console', position: 2 }).select('*').single();
    if (second.error) throw second.error;
    const inserted = await f.admin.from('student_work').insert({ student_id: f.studentId, exercise_id: first.id, code: '# zachowana praca', status: 'completed',
      last_run_at: '2026-11-01T12:00:00Z', last_run_success: true }).select('*').single();
    if (inserted.error) throw inserted.error;
    await page.goto('/login');
    await page.getByLabel('Adres e-mail').fill(f.teacherEmail);
    await page.getByLabel('Hasło').fill(f.password);
    await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto(`/admin/materials/${first.lesson_id}`);
    await expect(page.getByLabel('Tytuł lekcji')).toHaveValue('Lekcja sesji');
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Pobierz lekcję .md', exact: true }).click();
    const file = await downloaded;
    const notebook = parseNotebook(await readFile((await file.path())!, 'utf8'));
    expect(notebook.slug).toBe('session-test');
    expect(notebook.exercises.map(e => e.slug)).toEqual([first.slug, second.data.slug]);
    const changed = { ...notebook, title: 'Zmieniona lekcja', exercises: [
      { ...notebook.exercises[0]!, slug: 'brand-new-step', title: 'Nowy krok', code: 'print("nowy")' },
      { ...notebook.exercises[0]!, title: 'Zmieniony pierwszy krok', code: '# nowy starter', markdown: '### Dane\n<!-- stage: {"slug":"dane"} -->\n\nPobierz dane.\n\n### Wynik\n<!-- stage: {"slug":"wynik"} -->\n\nWyświetl wynik.' },
    ] };
    await page.getByLabel('Plik lekcji Markdown').setInputFiles({ name: 'renamed.md', mimeType: 'text/markdown', buffer: Buffer.from(serializeNotebook(changed)) });
    await expect(page.getByLabel('Tytuł lekcji')).toHaveValue(changed.title);
    await expect(page.locator('.exercise-tab')).toHaveCount(3);
    await expect(page.locator('.exercise-tab').last()).toContainText('Ukryte');
    await page.locator('.exercise-tab').nth(1).click();
    const preview = page.getByRole('region', { name: 'Podgląd instrukcji', exact: true });
    await expect(preview.getByRole('heading', { name: 'Dane', exact: true })).toBeVisible();
    await preview.getByRole('button', { name: 'Następny etap', exact: true }).click();
    await expect(preview.getByRole('heading', { name: 'Wynik', exact: true })).toBeVisible();
    expect((await f.admin.from('exercises').select('id').eq('lesson_id', first.lesson_id)).data).toHaveLength(2);
    await page.getByRole('button', { name: 'Zatwierdź i zapisz', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Lekcja zatwierdzona');
    await expect(page.getByLabel('Tytuł lekcji')).toBeEditable();
    const saved = (await f.admin.from('exercises').select('*').eq('lesson_id', first.lesson_id).order('position')).data!;
    expect(saved.map(e => [e.slug, e.is_hidden])).toEqual([['brand-new-step', false], [first.slug, false], [second.data.slug, true]]);
    expect(saved[1]!.id).toBe(first.id);
    expect(saved[2]!.id).toBe(second.data.id);
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', first.id).single()).data).toEqual(inserted.data);
    await page.locator('.exercise-tab').nth(1).click();
    await page.getByLabel('Tytuł ćwiczenia', { exact: true }).fill('Edycja w panelu');
    await page.getByRole('button', { name: 'Zatwierdź i zapisz', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Lekcja zatwierdzona');
    expect((await f.admin.from('exercises').select('title').eq('id', first.id).single()).data?.title).toBe('Edycja w panelu');
    expect((await f.admin.from('student_work').select('*').eq('exercise_id', first.id).single()).data).toEqual(inserted.data);
  } finally { await page.goto('/login'); await f.cleanup(); }
});
