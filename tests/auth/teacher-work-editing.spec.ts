import { expect, test, type Page } from '@playwright/test';
import { sessionFixture } from '../db/sessionFixture';

async function signInTeacherPage(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Adres e-mail').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
  await expect(page).toHaveURL(/\/teacher$/);
}

async function signInStudentPage(page: Page, username: string, password: string, exerciseId: string) {
  await page.goto('/join');
  await page.getByLabel('Nazwa użytkownika').fill(username);
  await page.getByLabel('Hasło', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
  await expect(page).toHaveURL(/\/student$/);
  await page.goto(`/student/exercises/${exerciseId}`);
}

test('teacher takes over, preserves pending student code, saves and hands back an editable document', async ({ page, browser }) => {
  const f = await sessionFixture();
  const context = await browser.newContext();
  const student = await context.newPage();
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let requested!: () => void;
  const pendingRequest = new Promise<void>(resolve => { requested = resolve; });
  try {
    await signInStudentPage(student, f.username, f.password, f.exerciseId);
    const studentEditor = student.getByRole('textbox', { name: 'Edytor kodu Python', exact: true });
    await expect(studentEditor).toHaveText('print("start")');
    await signInTeacherPage(page, f.teacherEmail, f.password);
    await page.goto(`/teacher/classes/${f.classId}/live?student=${f.studentId}`);
    await expect(page.getByRole('button', { name: 'Edytuj kod ucznia', exact: true })).toBeVisible();
    await student.route('**/rest/v1/student_work?*', async route => {
      if (route.request().method() === 'PATCH') { requested(); await held; }
      await route.continue();
    });
    await studentEditor.fill('print("Niezapisany szkic ucznia")');
    await pendingRequest;
    await page.getByRole('button', { name: 'Edytuj kod ucznia', exact: true }).click();
    const teacherEditor = page.getByRole('textbox', { name: 'Kod Python ucznia — edycja nauczyciela', exact: true });
    await expect(teacherEditor).toHaveText('print("start")');
    await expect(studentEditor).toHaveAttribute('contenteditable', 'false');
    await expect(student.getByRole('alert')).toContainText('Nauczyciel edytuje Twój kod');
    await expect(student.getByRole('button', { name: 'Uruchom', exact: true })).toBeDisabled();
    await student.getByText('Zachowany niezapisany kod:', { exact: false }).click();
    await expect(student.getByLabel('Kod zachowany przed edycją nauczyciela')).toHaveValue('print("Niezapisany szkic ucznia")');
    await expect(page.getByLabel('Podgląd ucznia')).toBeDisabled();
    await teacherEditor.fill('print("Poprawka nauczyciela — żółw")');
    await expect(studentEditor).toHaveText('print("Poprawka nauczyciela — żółw")');
    await page.screenshot({ path: 'test-results/teacher-work-editing-desktop.png', fullPage: true });
    await student.screenshot({ path: 'test-results/student-work-locked.png', fullPage: true });
    await page.getByRole('button', { name: 'Zakończ edycję', exact: true }).click();
    await expect(studentEditor).toHaveAttribute('contenteditable', 'true');
    release();
    await expect(student.locator('.save-status')).toHaveText('Zapisano');
    await student.unroute('**/rest/v1/student_work?*');
    await studentEditor.fill('print("Uczeń kontynuuje")');
    await expect(student.locator('.save-status')).toHaveText('Zapisano');
    await expect(page.getByRole('textbox', { name: 'Kod Python ucznia (tylko do odczytu)', exact: true })).toHaveText('print("Uczeń kontynuuje")');
    const work = await f.admin.from('student_work').select('code, teacher_edit_owner').eq('student_id', f.studentId).eq('exercise_id', f.exerciseId).single();
    expect(work.data).toEqual({ code: 'print("Uczeń kontynuuje")', teacher_edit_owner: null });
  } finally { release(); await context.close(); await f.cleanup(); }
});

test('disconnected teacher keeps a local draft while the lease expires and the student resumes', async ({ page, browser }) => {
  const f = await sessionFixture();
  const context = await browser.newContext();
  const student = await context.newPage();
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInStudentPage(student, f.username, f.password, f.exerciseId);
    const studentEditor = student.getByRole('textbox', { name: 'Edytor kodu Python', exact: true });
    await expect(studentEditor).toHaveText('print("start")');
    await signInTeacherPage(page, f.teacherEmail, f.password);
    await page.goto(`/teacher/classes/${f.classId}/live?student=${f.studentId}`);
    await page.getByRole('button', { name: 'Edytuj kod ucznia', exact: true }).click();
    const teacherEditor = page.getByRole('textbox', { name: 'Kod Python ucznia — edycja nauczyciela', exact: true });
    await teacherEditor.fill('print("Szkic nauczyciela")');
    await expect(page.getByRole('button', { name: 'Zakończ edycję', exact: true })).toBeInViewport();
    await page.screenshot({ path: 'test-results/teacher-work-editing-mobile.png', fullPage: true });
    await page.context().setOffline(true);
    await expect(page.getByText(/Utracono możliwość edycji/)).toBeVisible();
    await expect(page.locator('.cm-content')).toHaveText('print("Szkic nauczyciela")');
    await expect(page.locator('.cm-content')).toHaveAttribute('contenteditable', 'false');
    // Advance server expiry without a minute-long sleep; no client owns this clock.
    expect((await f.admin.from('student_work').update({ teacher_edit_expires_at: '2020-01-01T00:00:00Z' }).eq('student_id', f.studentId).eq('exercise_id', f.exerciseId)).error).toBeNull();
    await expect(studentEditor).toHaveAttribute('contenteditable', 'true');
    await studentEditor.fill('print("Po wygaśnięciu blokady")');
    await expect(student.locator('.save-status')).toHaveText('Zapisano');
    await page.context().setOffline(false);
    await expect(page.getByText(/Utracono możliwość edycji/)).toBeVisible();
    await expect.poll(async () => (await f.admin.from('student_work').select('code').eq('student_id', f.studentId).eq('exercise_id', f.exerciseId).single()).data?.code).toBe('print("Po wygaśnięciu blokady")');
  } finally { await page.context().setOffline(false); await context.close(); await f.cleanup(); }
});

test('revoking teacher access preserves the local draft after the group snapshot becomes unavailable', async ({ page }) => {
  const f = await sessionFixture();
  try {
    await signInTeacherPage(page, f.teacherEmail, f.password);
    await page.goto(`/teacher/classes/${f.classId}/live?student=${f.studentId}`);
    // The teacher can also start from the starter code of an unopened exercise.
    const lesson = await f.admin.from('exercises').select('lesson_id').eq('id', f.exerciseId).single();
    await page.getByLabel('Lekcja ucznia').selectOption(lesson.data!.lesson_id);
    await page.getByLabel('Ćwiczenie ucznia').selectOption(f.exerciseId);
    await page.getByRole('button', { name: 'Edytuj kod ucznia', exact: true }).click();
    const editor = page.getByRole('textbox', { name: 'Kod Python ucznia — edycja nauczyciela', exact: true });
    await expect(editor).toHaveText('print("start")');
    await editor.fill('print("Szkic po odebraniu dostępu")');
    expect((await f.admin.from('class_teachers').delete().eq('class_id', f.classId).eq('teacher_id', f.teacherId)).error).toBeNull();
    await expect(page.getByText(/Utracono możliwość edycji/)).toBeVisible();
    await expect(page.getByText(/Utracono dostęp do grupy/)).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('.cm-content')).toHaveText('print("Szkic po odebraniu dostępu")');
    await expect(page.locator('.cm-content')).toHaveAttribute('contenteditable', 'false');
  } finally { await f.cleanup(); }
});
