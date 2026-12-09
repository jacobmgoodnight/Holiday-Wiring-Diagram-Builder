import { type Page, expect, test } from '@playwright/test';
import { expectText, newDisplay, setText } from './helpers';

/** Screen point for a spot on the sample house (1600 × 1000 drawing). */
async function tap(page: Page, x: number, y: number) {
  await page.waitForTimeout(150);
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  await page.mouse.click(img.x + (img.width * x) / 1600, img.y + (img.height * y) / 1000);
}

async function drawC9(page: Page, points: [number, number][]) {
  await page.getByRole('button', { name: '✏️ Draw lights' }).click();
  await page.getByRole('button', { name: 'Draw C9 stringer' }).click();
  for (const [x, y] of points) await tap(page, x, y);
  await page.getByRole('button', { name: 'Done' }).click();
}

test('names that say where (D93): one tap names a drawn run "Garage C9", and a second one is kept apart', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: 'Try it with a sample house' }).click();
  await expect(page.locator('.photo-stage img')).toBeVisible();

  await drawC9(page, [[1040, 520], [1190, 420], [1340, 520]]);
  const bar = page.getByRole('region', { name: 'Selected L01' });
  const places = bar.getByRole('group', { name: 'Where L01 goes' });
  await expect(places).toBeVisible();
  await places.getByRole('button', { name: 'Garage', exact: true }).click();
  await expectText(page, { contains: '\nGarage C9 stringer\n' });
  // Named: the row goes away.
  await expect(places).toHaveCount(0);
  await expect(bar.getByRole('button', { name: 'Garage C9 stringer', exact: true })).toBeVisible();

  // A second run: the same place gets a number, so the two stay apart.
  await bar.getByRole('button', { name: 'Deselect' }).click();
  await drawC9(page, [[260, 430], [650, 190], [1040, 430]]);
  // It asks what it plugs into first; the places come once that's answered (or put off).
  await page.locator('.photo-banner').getByRole('button', { name: 'Later' }).click();
  await page.getByRole('region', { name: 'Selected L02' }).getByRole('group', { name: 'Where L02 goes' }).getByRole('button', { name: 'Garage', exact: true }).click();
  await expectText(page, { contains: '\nGarage C9 stringer 2\n' });

  // Rename offers the places too, and Undo takes a name back.
  await page.getByRole('region', { name: 'Selected L02' }).getByRole('button', { name: 'Rename', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Rename L02' });
  await sheet.getByRole('group', { name: 'Where it goes' }).getByRole('button', { name: 'Front eave' }).click();
  await expect(sheet.getByRole('textbox', { name: 'Name of L02' })).toHaveValue('Front eave C9 stringer');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expectText(page, { contains: '\nFront eave C9 stringer\n' });
});

test('install sheet (D93): things that share a name are listed, and named in one list', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# Same names\nO01 Outlet\n  C9 roofline run\n    end: C9 roofline run\n  Net lights (bush)\n  Net lights (bush)\nO02 Outlet\n  Inflatable snowman\n');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: '🖨 Install sheet' }).click();
  const sheet = page.getByRole('dialog', { name: 'Install sheet' });
  const note = sheet.getByRole('note', { name: 'Same names' });
  await expect(note).toContainText('6 things share a name (“C9 roofline run” ×2, “Net lights (bush)” ×2, “Outlet” ×2)');

  await note.getByRole('button', { name: 'Name them' }).click();
  await note.getByRole('group', { name: 'Where O01 goes' }).getByRole('button', { name: 'Front porch', exact: true }).click();
  await note.getByRole('group', { name: 'Where O02 goes' }).getByRole('button', { name: 'Garage', exact: true }).click();
  await note.getByRole('group', { name: 'Where L01 goes' }).getByRole('button', { name: 'Front eave' }).click();
  await note.getByRole('group', { name: 'Where L02 goes' }).getByRole('button', { name: 'Garage', exact: true }).click();
  await note.getByRole('group', { name: 'Where L03 goes' }).getByRole('button', { name: 'Left bush' }).click();
  // Typed works too.
  await note.getByRole('textbox', { name: 'Name of L04' }).fill('Right bush nets');
  await note.getByRole('textbox', { name: 'Name of L04' }).press('Enter');
  await expect(note).toContainText('Every name is different now');

  // The steps read by place now.
  const steps = sheet.getByRole('region', { name: 'Steps' });
  await expect(steps).toContainText('Plug Garage C9 (L02) into the end of Front eave C9 (L01).');
  await expect(steps).toContainText('Plug Left bush net lights (L03) into Front porch outlet (O01).');
  await note.getByRole('button', { name: 'Done' }).click();
  await expect(note).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Close install sheet' }).click();
  await expectText(page, { contains: 'O01 Front porch outlet\n  Front eave C9\n    end: Garage C9\n  Left bush net lights\n  Right bush nets\nO02 Garage outlet\n' });
});
