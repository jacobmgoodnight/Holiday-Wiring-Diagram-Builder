import { expect, test } from '@playwright/test';
import { expectText, newDisplay } from './helpers';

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
  await page.getByLabel('More display actions').click();
  await page.getByRole('menuitem', { name: 'Rename this plan…' }).click();
  const renaming = page.getByRole('dialog', { name: 'Rename this plan' });
  await expect(renaming.getByLabel('Plan name')).toHaveValue('Front yard 2026');
  await renaming.getByLabel('Plan name').fill('Christmas 2026');
  await renaming.getByLabel('Plan name').press('Enter');
  await expect(plans).toContainText('Christmas 2026');
  await expect(plans.locator('option', { hasText: 'Front yard 2026' })).toHaveCount(0);
  await expectText(page, { contains: '# Christmas 2026\n' });

  // "Later" keeps the default name; Cancel changes nothing.
  await newDisplay(page);
  await page.getByLabel('More display actions').click();
  await page.getByRole('menuitem', { name: 'Rename this plan…' }).click();
  await page.getByRole('dialog', { name: 'Rename this plan' }).getByLabel('Plan name').fill('Nope');
  await page.getByRole('dialog', { name: 'Rename this plan' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(plans).not.toContainText('Nope');
});
