import { expect, test } from '@playwright/test';
import { sessionFixture } from '../db/sessionFixture';
import { assignLessonModule } from '../db/moduleFixture';

test('Continue saves completion; lesson panels preserve work, select the first visible exercise and stay inside the editor', async ({ page }) => {
  const f = await sessionFixture('admin');
  try {
    const first = (await f.admin.from('exercises').select('*').eq('id', f.exerciseId).single()).data!;
    const lesson = await f.admin.from('lessons').insert({ teacher_id: f.teacherId, slug: 'second-lesson', title: 'Druga lekcja', publication_status: 'approved', position: 1 }).select('id').single();
    expect(lesson.error).toBeNull();
    expect((await f.admin.from('module_lessons').insert({ module_id: f.moduleId, lesson_id: lesson.data!.id, position: 1 })).error).toBeNull();
    const rows = await f.admin.from('exercises').insert([0, 1, 2].map(index => ({ lesson_id: lesson.data!.id, slug: `second-${index}`,
      title: `Ćwiczenie drugiej lekcji ${index}`, instructions_markdown: 'Polecenie.', starter_code: `print("druga-${index}")`, runtime_type: 'python-console', position: index, is_hidden: index === 0 }))).select('id,slug');
    expect(rows.error).toBeNull();
    const secondFirst = rows.data!.find(item => item.slug === 'second-1')!;
    const secondLast = rows.data!.find(item => item.slug === 'second-2')!;
    const third = await f.admin.from('lessons').insert({ teacher_id: f.teacherId, slug: 'third-lesson', title: 'Lekcja z innego modułu', publication_status: 'approved', position: 2 }).select('id').single();
    expect(third.error).toBeNull();
    const thirdExercise = await f.admin.from('exercises').insert({ lesson_id: third.data!.id, slug: 'third', title: 'Ostatnie ćwiczenie', instructions_markdown: 'Zadanie.', starter_code: 'print("trzecia")', runtime_type: 'python-console' }).select('id').single();
    expect(thirdExercise.error).toBeNull();
    await assignLessonModule(f.admin, f.classId, third.data!.id);
    expect((await f.admin.from('lessons').insert({ teacher_id: f.teacherId, slug: 'not-assigned', title: 'Niedostępna lekcja', publication_status: 'approved' })).error).toBeNull();
    await page.goto('/join'); await page.getByLabel('Nazwa użytkownika').fill(f.username); await page.getByLabel('Hasło').fill(f.password);
    await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click(); await expect(page).toHaveURL(/\/student$/);
    await page.goto(`/student/exercises/${first.id}`);
    const editor = page.getByRole('textbox', { name: 'Edytor kodu Python' });
    await expect(editor).toHaveText('print("start")');
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.locator('.notebook-navigation')).toHaveCount(0);
    const instruction = await page.locator('.notebook-instructions').evaluate(element => { const css = getComputedStyle(element); return { background: css.backgroundColor, border: css.borderTopWidth, radius: css.borderRadius }; });
    expect(instruction).toEqual({ background: 'rgb(255, 255, 255)', border: '0px', radius: '0px' });
    const next = page.getByRole('button', { name: 'Przejdź dalej', exact: true });
    const button = (await next.boundingBox())!;
    expect(button.x + button.width).toBeGreaterThan(1300); expect(button.height).toBeGreaterThanOrEqual(40);
    await editor.fill('print("Zapis między lekcjami")');
    await page.route('**/rest/v1/student_work?*', async route => route.request().method() === 'PATCH' ? route.fulfill({ status: 503, body: '{}' }) : route.continue());
    await page.getByRole('button', { name: 'Wszystkie lekcje', exact: true }).click();
    const panel = page.locator('#notebook-contents');
    await expect(panel).not.toContainText('Niedostępna lekcja');
    await expect(panel).toContainText('Lekcja z innego modułu');
    await panel.getByRole('button', { name: /Druga lekcja/ }).click();
    await expect(page.getByRole('alert')).toContainText('nie zostały zapisane');
    await expect(page).toHaveURL(new RegExp(`${first.id}$`)); await expect(editor).toHaveText('print("Zapis między lekcjami")');
    await expect(panel).toBeVisible();
    await page.unroute('**/rest/v1/student_work?*');
    await panel.getByRole('button', { name: /Druga lekcja/ }).click();
    await expect(page).toHaveURL(new RegExp(`${secondFirst.id}$`));
    await expect(editor).toHaveText('print("druga-1")'); await expect(page.locator('.site-header')).toHaveCount(0);
    expect((await f.admin.from('student_work').select('code,status').eq('exercise_id', first.id).single()).data).toEqual({ code: 'print("Zapis między lekcjami")', status: 'in_progress' });
    await page.getByRole('button', { name: 'Wszystkie lekcje', exact: true }).click(); await panel.getByRole('button', { name: /Lekcja sesji/ }).click();
    await expect(editor).toHaveText('print("Zapis między lekcjami")');
    await next.click(); await expect(page).toHaveURL(new RegExp(`${secondFirst.id}$`));
    expect((await f.admin.from('student_work').select('status').eq('exercise_id', first.id).single()).data?.status).toBe('completed');
    await next.click(); await expect(page).toHaveURL(new RegExp(`${secondLast.id}$`));
    await page.getByRole('button', { name: 'Wszystkie lekcje', exact: true }).click(); await panel.getByRole('button', { name: /Druga lekcja/ }).click();
    await expect(page).toHaveURL(new RegExp(`${secondFirst.id}$`)); // selecting the current lesson also opens its first exercise
    await next.click(); await next.click(); await expect(page).toHaveURL(new RegExp(`${thirdExercise.data!.id}$`));
    await next.click(); await expect(panel).toBeVisible();
    await expect(page.getByText('Zapisano ukończenie ćwiczenia. Wybierz lekcję.', { exact: true })).toBeVisible();
    expect((await f.admin.from('student_work').select('status').eq('exercise_id', thirdExercise.data!.id).single()).data?.status).toBe('completed');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: /Lekcja sesji/ }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(editor).toHaveText('print("Zapis między lekcjami")');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await page.goto('/login'); await f.cleanup(); }
});
