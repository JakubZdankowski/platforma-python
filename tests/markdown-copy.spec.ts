import { expect, test } from '@playwright/test';

for (const width of [1366, 390]) {
  test(`copies only the selected code block and keeps its formatting at ${width}px`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/tests/fixtures/markdown.html');
    const blocks = page.locator('.instruction-code-block');
    await expect(blocks).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Kopiuj kod' })).toHaveCount(2);
    const button = blocks.first().getByRole('button');
    const box = (await blocks.first().boundingBox())!;
    const buttonBox = (await button.boundingBox())!;
    expect(box.x + box.width - buttonBox.x - buttonBox.width).toBeCloseTo(4);
    expect(buttonBox.y - box.y).toBeCloseTo(4);
    const codeTop = await blocks.first().locator('code').evaluate(code => code.getBoundingClientRect().top);
    expect(codeTop).toBeGreaterThanOrEqual(buttonBox.y + buttonBox.height);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAccessibleName('Skopiowano kod');
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe('for i in range(3):\n    print("Żółw <&>", i)\n\n');
    await blocks.nth(1).getByRole('button').click();
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe('print("drugi przykład")\n');
    await expect(button).toHaveAccessibleName('Kopiuj kod');
  });
}

test('reports clipboard failures and allows retrying', async ({ page }) => {
  await page.goto('/tests/fixtures/markdown.html');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: () => Promise.reject(new Error('Clipboard denied')),
    } });
  });
  const block = page.locator('.instruction-code-block').first();
  await block.getByRole('button').click();
  await expect(block.getByRole('status')).toContainText('Nie udało się skopiować');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() } });
  });
  await block.getByRole('button').click();
  await expect(block.getByRole('status')).toHaveText('Skopiowano kod');
});
