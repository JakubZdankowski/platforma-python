import { expect, test, type Page } from '@playwright/test';
import { sessionFixture } from '../db/sessionFixture';

const markdown = 'Wprowadzenie do projektu.\n\n### Pierwszy etap\n<!-- stage: {"slug":"first"} -->\n\nPobierz dane.\n\n### Podpowiedź\n\nUżyj input().\n\n### Drugi etap\n<!-- stage: {"slug":"second"} -->\n\nWyświetl wynik.';

async function chooseStage(page: Page, title: string) {
  await page.getByRole('button', { name: 'Spis treści', exact: true }).click();
  const contents = page.viewportSize()!.width <= 720 ? page.getByRole('dialog') : page.locator('#notebook-contents');
  await contents.getByRole('button', { name: new RegExp(title) }).click();
}

test('existing work survives adaptation; stages share autosave, editor, output, completion and safe navigation', async ({ page }) => {
  const f = await sessionFixture('admin');
  try {
    const first = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const work = await f.admin.from('student_work').insert({ student_id: f.studentId, exercise_id: first.id, code: 'print("Moja wcześniejsza praca")', status: 'completed',
      last_run_at: '2026-11-01T12:00:00Z', last_run_success: false, last_error_type: 'ValueError', last_error_summary: 'Poprzedni błąd' }).select('*').single();
    expect(work.error).toBeNull();
    const converted = await f.admin.rpc('save_notebook', { p_teacher_id: f.teacherId, p_slug: 'session-test', p_title: 'Projekt', p_status: 'approved',
      p_exercises: [{ slug: first.slug, title: 'Wspólny projekt', markdown, code: '# zmieniony starter', runtime: 'python-console', hidden: false }] });
    expect(converted.error).toBeNull();
    expect((await f.admin.from('student_work').select('*').eq('student_id', f.studentId).single()).data).toEqual(work.data);
    await page.goto('/join');
    await page.getByLabel('Nazwa użytkownika').fill(f.username); await page.getByLabel('Hasło').fill(f.password);
    await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
    await expect(page).toHaveURL(/\/student$/);
    await page.goto(`/student/exercises/${first.id}`);
    const editor = page.getByRole('textbox', { name: 'Edytor kodu Python' });
    await expect(editor).toHaveText('print("Moja wcześniejsza praca")');
    const mountedEditor = await editor.elementHandle();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.locator('#notebook-contents')).toBeHidden();
    await page.getByRole('button', { name: 'Uruchom', exact: true }).click();
    await expect(page.getByTestId('stdout')).toHaveText('Moja wcześniejsza praca\n', { timeout: 60_000 });
    await page.route('**/rest/v1/student_work?*', async route => route.request().method() === 'PATCH'
      ? route.fulfill({ status: 503, body: '{}' }) : route.continue());
    await editor.fill('print("Dalsza praca")');
    await page.getByRole('button', { name: 'Przejdź dalej', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('nie zostały zapisane');
    await expect(page.locator('#instruction-stage-title')).toHaveText('Pierwszy etap');
    await expect(editor).toHaveText('print("Dalsza praca")');
    await expect(page.getByTestId('stdout')).toHaveText('Moja wcześniejsza praca\n');
    await page.unroute('**/rest/v1/student_work?*');
    await page.getByRole('button', { name: 'Przejdź dalej', exact: true }).click();
    await expect(page.locator('#instruction-stage-title')).toHaveText('Drugi etap');
    await expect(page.getByRole('button', { name: 'Następna lekcja', exact: true })).toBeVisible();
    expect(await mountedEditor!.evaluate(element => element === document.querySelector('.cm-content'))).toBe(true);
    await expect(page).toHaveURL(new RegExp(`${first.id}$`));
    await expect(page.getByTestId('stdout')).toHaveText('Moja wcześniejsza praca\n');
    await editor.focus(); await editor.press('Control+End'); await editor.pressSequentially(' # historia');
    await chooseStage(page, 'Pierwszy etap');
    await editor.focus(); await editor.press('Control+z');
    await expect(editor).toHaveText('print("Dalsza praca")');
    await editor.fill('print(input("Imię: "))');
    await page.getByRole('button', { name: 'Uruchom', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Twoja odpowiedź' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Przejdź dalej', exact: true })).toBeDisabled();
    await page.getByRole('textbox', { name: 'Twoja odpowiedź' }).fill('Ania'); await page.getByRole('textbox', { name: 'Twoja odpowiedź' }).press('Enter');
    await expect(page.getByTestId('stdout')).toContainText('Ania');
    await page.getByRole('button', { name: 'Przejdź dalej', exact: true }).click();
    await page.screenshot({ path: 'test-results/shared-stages-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Spis treści', exact: true }).click();
    const dialog = page.getByRole('dialog'); await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Pierwszy etap/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('stdout')).toContainText('Ania');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/shared-stages-mobile.png', fullPage: true });
    await page.reload();
    await expect(editor).toHaveText('print(input("Imię: "))');
    const saved = (await f.admin.from('student_work').select('*').eq('student_id', f.studentId).single()).data!;
    expect(saved.exercise_id).toBe(first.id); expect(saved.status).toBe('completed'); expect(saved.last_run_success).toBe(true);
  } finally { await page.goto('/login'); await f.cleanup(); }
});

test('Turtle drawing survives stage changes and the boundary selects the adjacent independent exercise', async ({ page }) => {
  const f = await sessionFixture('admin');
  try {
    const first = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    expect((await f.admin.from('exercises').update({ instructions_markdown: markdown, runtime_type: 'python-turtle' }).eq('id', first.id)).error).toBeNull();
    const second = await f.admin.from('exercises').insert({ lesson_id: first.lesson_id, slug: 'next-project', title: 'Osobny program', instructions_markdown: 'Inne ćwiczenie.', starter_code: 'print("osobny")', runtime_type: 'python-console', position: 2 }).select('id').single();
    expect(second.error).toBeNull();
    await page.goto('/join'); await page.getByLabel('Nazwa użytkownika').fill(f.username); await page.getByLabel('Hasło').fill(f.password);
    await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click(); await expect(page).toHaveURL(/\/student$/);
    await page.goto(`/student/exercises/${first.id}`);
    const editor = page.getByRole('textbox', { name: 'Edytor kodu Python' });
    const code = 'for i in range(4):\n    forward(80)\n    left(90)\nprint("Kwadrat")';
    await editor.fill(code); await page.getByRole('button', { name: 'Uruchom', exact: true }).click();
    await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '4', { timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Przejdź dalej', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Przejdź dalej', exact: true }).click();
    expect((await f.admin.from('student_work').select('status').eq('exercise_id', first.id).single()).data?.status).toBe('in_progress');
    await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '4');
    await expect(page.getByTestId('stdout')).toContainText('Kwadrat');
    const drawing = (await page.locator('.turtle-panel').boundingBox())!;
    const coding = (await page.locator('.editor-panel').boundingBox())!;
    expect(drawing.x).toBeGreaterThan(coding.x + coding.width);
    await page.getByRole('button', { name: 'Przejdź dalej', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${second.data!.id}$`));
    expect((await f.admin.from('student_work').select('status').eq('exercise_id', first.id).single()).data?.status).toBe('completed');
    await expect(editor).toHaveText('print("osobny")'); await expect(page.getByTestId('stdout')).toHaveCount(0);
    await chooseStage(page, 'Drugi etap');
    await expect(page.locator('#instruction-stage-title')).toHaveText('Drugi etap');
    await expect(editor).toHaveText(code.replaceAll('\n', ''));
    await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
  } finally { await page.goto('/login'); await f.cleanup(); }
});
