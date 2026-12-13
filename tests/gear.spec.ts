import { expect, test } from '@playwright/test';
import { expectText, newDisplay, setText, menuItem } from './helpers';

test('gear across plans: one number per thing, clashes fixed in a tap, gear reused with its number', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# Christmas 2026\nO01 Porch\n  C01 green cord 25ft\n  C02 black cord 10ft\n');
  await newDisplay(page);
  await setText(page, '# Halloween 2026\nO01 Porch\n  C01 green cord 25ft\n  C02 green cord 6ft\n');
  await page.waitForTimeout(800);

  await menuItem(page, 'Your gear across plans…');
  const gear = page.getByRole('dialog', { name: 'Your gear across plans' });
  await expect(gear).toContainText('C02 means different things');
  // The Halloween cord gets the next number no plan uses.
  await gear.getByRole('button', { name: 'Give it a new number in Halloween 2026' }).click();
  await expect(page.locator('.toast')).toContainText('C02 in “Halloween 2026” is now C03');
  await expect(gear).toContainText('No clashes');
  await gear.getByRole('button', { name: 'Close' }).click();
  await expectText(page, { contains: 'C03 green cord 6ft' });

  // Christmas's black cord can be plugged in here with its own number.
  await page.locator('.react-flow__node[aria-label^="O01"]').click();
  await page.getByRole('region', { name: 'Selected O01' }).getByRole('button', { name: '+ Plug in' }).click();
  const picker = page.getByRole('dialog', { name: 'Plug into O01' });
  // Folded at the bottom: most plans are other houses with other gear (D84).
  await expect(picker.getByRole('button', { name: 'Add C02 10 ft black cord' })).toBeHidden();
  await picker.getByText(/^Your gear from other plans \(\d+\)/).click();
  await picker.getByRole('button', { name: 'Add C02 10 ft black cord' }).click();
  await expectText(page, { contains: 'C02 black cord 10ft' });
  // A brand-new cord gets a number no plan has used.
  await page.getByRole('region', { name: 'Selected C02' }).getByRole('button', { name: '+ Another into O01' }).click();
  await page.getByRole('dialog', { name: 'Plug into O01' }).getByRole('button', { name: 'Add Extension cord', exact: true }).first().click();
  await expectText(page, { contains: 'C04 Extension cord' });
});
