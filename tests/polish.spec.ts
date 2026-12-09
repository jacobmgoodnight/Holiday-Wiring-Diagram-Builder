import { expect, test } from '@playwright/test';
import { newDisplay } from './helpers';

test('a ⋯ menu closes on a tap outside it, and on Escape (D95)', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  const more = page.locator('summary[aria-label="More display actions"]');
  const open = page.locator('details.menu[open], details.export[open]');
  await more.click();
  await expect(open).toHaveCount(1);
  // A tap inside the menu (on a sub-heading) keeps it open.
  await page.locator('details.menu[open] summary', { hasText: 'History' }).click();
  await expect(page.locator('details.menu').first()).toHaveAttribute('open', '');
  await page.mouse.click(5, 300);
  await expect(open).toHaveCount(0);
  await more.click();
  await expect(open).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(open).toHaveCount(0);
  await expect(more).toBeFocused();
});

test('pickers show drawn icons (D98)', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: 'Try it with a sample house' }).click();
  await expect(page.locator('.photo-stage img')).toBeVisible();
  await page.getByRole('button', { name: '✏️ Draw lights' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Draw C9 roofline run' }).locator('svg.preset-icon')).toBeVisible();
  expect(await sheet.locator('svg.preset-icon').count()).toBeGreaterThan(8);
});
