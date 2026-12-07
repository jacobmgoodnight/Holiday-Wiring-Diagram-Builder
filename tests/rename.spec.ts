import { expect, test } from '@playwright/test';
import { expectText, newDisplay, menuItem, setText } from './helpers';

test('New asks for a name; any plan can be renamed from the ⋯ menu', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const naming = page.getByRole('dialog', { name: 'Name this plan' });
  const name = naming.getByLabel('Plan name');
  await expect(name).toHaveValue(/^New display \d{4}$/);
  await expect(name).toBeFocused();
  await name.fill('Front yard 2026');
  await naming.getByRole('button', { name: 'Save' }).click();
  await expect(naming).toHaveCount(0);
  const plans = page.getByRole('combobox', { name: 'Display' });
  await expect(plans).toContainText('Front yard 2026');
  await expectText(page, { contains: '# Front yard 2026\n' });

  // Rename it later from the ⋯ menu.
  await menuItem(page, 'Rename this plan…');
  const renaming = page.getByRole('dialog', { name: 'Rename this plan' });
  await expect(renaming.getByLabel('Plan name')).toHaveValue('Front yard 2026');
  await renaming.getByLabel('Plan name').fill('Christmas 2026');
  await renaming.getByLabel('Plan name').press('Enter');
  await expect(plans).toContainText('Christmas 2026');
  await expect(plans.locator('option', { hasText: 'Front yard 2026' })).toHaveCount(0);
  await expectText(page, { contains: '# Christmas 2026\n' });

  // "Later" keeps the default name; Cancel changes nothing.
  await newDisplay(page);
  await menuItem(page, 'Rename this plan…');
  await page.getByRole('dialog', { name: 'Rename this plan' }).getByLabel('Plan name').fill('Nope');
  await page.getByRole('dialog', { name: 'Rename this plan' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(plans).not.toContainText('Nope');
});

test('Rename on a phone, or off the plan tab, opens a sheet with the name ready to type (D87)', async ({ page, isMobile }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# R\nO01 Porch\n  Wreath\n  Spotlight\n');
  await page.locator('.react-flow__node[aria-label^="L01"]').click();
  // On a computer the plan renames in place (F2, double-click); the photo tab uses the sheet.
  if (!isMobile) {
    await page.getByRole('button', { name: 'Photo', exact: true }).click();
    await page.getByRole('button', { name: 'Try it with a sample house' }).click();
    await expect(page.locator('.photo-stage img')).toBeVisible();
  }
  await page.getByRole('region', { name: 'Selected L01' }).getByRole('button', { name: 'Rename', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Rename L01' });
  const name = sheet.getByRole('textbox', { name: 'Name of L01' });
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Wreath');
  await page.keyboard.type('Door wreath'); // the old name is selected: typing replaces it
  await page.keyboard.press('Enter');
  await expect(sheet).toHaveCount(0);
  await expectText(page, { contains: '  Door wreath\n  Spotlight\n' });

  // Cancel keeps the name.
  await page.getByRole('region', { name: 'Selected L01' }).getByRole('button', { name: 'Rename', exact: true }).click();
  await sheet.getByRole('textbox', { name: 'Name of L01' }).fill('Never mind');
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expectText(page, { contains: '  Door wreath\n' });
});
