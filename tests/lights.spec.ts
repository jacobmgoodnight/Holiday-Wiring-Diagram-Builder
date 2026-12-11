import { expect, test } from '@playwright/test';
import { menuItem, newDisplay, openDetails, openLook, setText } from './helpers';

test('strands and wire colour on a light item go on the shopping list, and text edits keep them (D86)', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# Minis\nO01 Porch\n  L01 Porch rail minis 30ft\n');
  await page.locator('.react-flow__node[aria-label^="L01"]').click();
  let details = await openDetails(page, 'L01');
  const strands = details.getByLabel('Strands', { exact: true });
  await strands.fill('3');
  await strands.press('Enter');
  await openLook(details);
  await details.getByLabel('Wire color').selectOption('white');
  await expect(details.getByLabel('Wire color')).toHaveValue('white');
  await page.keyboard.press('Escape'); // close the details sheet on phones

  // Editing the text (a new length) keeps them: they are not in the outline.
  await setText(page, '# Minis\nO01 Porch\n  L01 Porch rail minis 40ft\n');
  await page.locator('.react-flow__node[aria-label^="L01"]').click();
  details = await openDetails(page, 'L01');
  await expect(details.getByLabel('Strands', { exact: true })).toHaveValue('3');
  await page.keyboard.press('Escape'); // close the details sheet on phones

  await menuItem(page, 'Shopping list…');
  const lights = page.getByRole('dialog', { name: 'Shopping list' }).getByRole('region', { name: 'Lights along the house' });
  await expect(lights).toContainText('Mini light strings · Warm white · white wire · 4″ apart');
  await expect(lights).toContainText('3 strands');
  await expect(lights).toContainText('40 ft of lights');
});
