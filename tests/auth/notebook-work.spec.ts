import { expect, test } from '@playwright/test';
import { sessionFixture } from '../db/sessionFixture';

test('student navigation waits for autosave and retains both code and console on a write failure', async ({ page }) => {
  const f = await sessionFixture('admin');
  try {
    const first = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const second = await f.admin.from('exercises').insert({ lesson_id: first.lesson_id, slug: 'second-step', title: 'Drugi krok',
      instructions_markdown: 'Druga instrukcja.', starter_code: 'print("drugi")', runtime_type: 'python-console', position: 2 }).select('id').single();
    if (second.error) throw second.error;
    await page.goto('/join');
    await page.getByLabel('Nazwa użytkownika').fill(f.username);
    await page.getByLabel('Hasło').fill(f.password);
    await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
    await expect(page).toHaveURL(/\/student$/);
    await page.goto(`/student/exercises/${first.id}`);
    const editor = page.getByRole('textbox', { name: 'Edytor kodu Python' });
    await expect(editor).toHaveText(first.starter_code);
    await expect(page.locator('.site-header')).toHaveCount(0);
    const rail = page.locator('.coding-activity-bar');
    await expect(rail.getByRole('img', { name: 'Sky Blue' })).toBeVisible();
    await expect(rail.getByRole('link', { name: 'Pomoc', exact: true })).toBeVisible();
    await expect(rail.getByRole('button', { name: 'Wyloguj się', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Uruchom', exact: true }).click();
    await expect(page.getByTestId('stdout')).toHaveText('start\n', { timeout: 60_000 });
    await expect(page.locator('.save-status')).toHaveText('Zapisano');
    await page.route('**/rest/v1/student_work?*', async route => {
      if (route.request().method() === 'PATCH') await route.fulfill({ status: 503, body: '{}' });
      else await route.continue();
    });
    await editor.fill('print("Moje rozwiązanie")');
    await page.getByRole('checkbox', { name: 'Oznacz jako ukończone', exact: true }).check();
    await page.getByRole('button', { name: 'Następne zadanie', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('nie zostały zapisane');
    await expect(page).toHaveURL(new RegExp(`${first.id}$`));
    await expect(page.getByTestId('stdout')).toHaveText('start\n');
    await expect(editor).toHaveText('print("Moje rozwiązanie")');
    await page.unroute('**/rest/v1/student_work?*');
    await page.getByRole('button', { name: 'Następne zadanie', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${second.data.id}$`));
    await expect(editor).toHaveText('print("drugi")');
    await expect(page.getByTestId('stdout')).toHaveCount(0);
    await page.getByRole('button', { name: 'Poprzednie zadanie', exact: true }).click();
    await expect(editor).toHaveText('print("Moje rozwiązanie")');
    await expect(page.getByRole('checkbox', { name: 'Oznacz jako ukończone', exact: true })).toBeChecked();
    const work = (await f.admin.from('student_work').select('code,status,last_run_success').eq('student_id', f.studentId).eq('exercise_id', first.id).single()).data;
    expect(work).toEqual({ code: 'print("Moje rozwiązanie")', status: 'completed', last_run_success: true });
    await page.screenshot({ path: 'test-results/notebook-saved-desktop.png', fullPage: true });
    await rail.getByRole('link', { name: 'Wszystkie lekcje', exact: true }).click();
    await expect(page.locator('.site-header')).toBeVisible();
    await expect(page.locator('.site-header').getByRole('button', { name: 'Wyloguj się', exact: true })).toBeVisible();
    await page.goto(`/student/exercises/${first.id}`);
    await expect(editor).toHaveText('print("Moje rozwiązanie")');
    await expect(page.locator('.site-header')).toHaveCount(0);
    await expect(rail.getByRole('button', { name: 'Wyloguj się', exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/notebook-saved-mobile.png', fullPage: true });
    await rail.getByRole('button', { name: 'Wyloguj się', exact: true }).click();
    await expect(page).toHaveURL(/\/join$/);
    await expect(page.locator('.site-header')).toBeVisible();
  } finally { await page.goto('/login'); await f.cleanup(); }
});
