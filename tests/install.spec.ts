import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { expectText, newDisplay, setText, photoAdd } from './helpers';

test('physical copies are visible on steps and tote labels', async ({page}) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# Spruce 2026\nO01 Yard\n  L01 Bush lights x3\n');
  await page.getByRole('button',{name:'Install',exact:true}).click();
  await expect(page.locator('.tree [data-id="L01"]')).toContainText('×3');
  await page.getByRole('button',{name:'Pack',exact:true}).click();
  const loose = page.getByRole('region',{name:'No bin yet'});
  await expect(loose).toContainText('Bush lights ×3');
  await loose.getByLabel('Bin for L01').selectOption({label:'New bin…'});
  await loose.getByRole('button',{name:'OK'}).click();
  await page.getByRole('button',{name:/Bin labels/}).click();
  await expect(page.getByRole('dialog',{name:'Bin labels'})).toContainText('Bush lights ×3');
});

const halloween = readFileSync(new URL('../fixtures/halloween-2026.outline.txt', import.meta.url), 'utf8');
const SAFE = { name: 'wiring-sketchpad.safety', value: '{"editsSinceBackup":0,"iosTipDone":true,"snoozeUntil":32503680000000}' };

/** Screen point for a spot on the sample house (1600 × 1000 drawing). */
async function tap(page: Page, x: number, y: number) {
  await page.waitForTimeout(150);
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  await page.mouse.click(img.x + (img.width * x) / 1600, img.y + (img.height * y) / 1000);
}

test.describe('first visit', () => {
  // No tab or layout remembered yet.
  test.use({ storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [SAFE] }] } });

  test('opens on the Photo tab; tabs are Photo, Plan, Install; phones get the tall plan', async ({ page, isMobile }) => {
    await page.goto('./');
    const tabs = page.getByRole('group', { name: 'Mode' }).getByRole('button');
    await expect(tabs).toHaveText(['Photo', 'Plan', 'Install']);
    await expect(page.getByRole('button', { name: 'Photo', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Try it with a sample house' })).toBeVisible();

    await page.getByRole('button', { name: 'Plan', exact: true }).click();
    if (!isMobile) await page.getByRole('button', { name: 'All outlets', exact: true }).click();
    const o1 = (await page.locator('.react-flow__node-item', { hasText: 'O01 Front porch outlet' }).boundingBox())!;
    const k1 = (await page.locator('.react-flow__node-item', { hasText: 'K01 Kasa' }).boundingBox())!;
    if (isMobile) {
      // Tall: K01 sits under the outlet, one step in.
      expect(k1.y).toBeGreaterThan(o1.y + o1.height - 2);
      expect(k1.x - o1.x).toBeGreaterThan(20);
      expect(k1.x - o1.x).toBeLessThan(60);
    } else {
      expect(k1.x).toBeGreaterThan(o1.x + o1.width); // wide: to the right
    }
    // Switch layouts from the diagram menu; the choice is remembered.
    await page.getByLabel('More diagram actions').click();
    await page.getByRole('menuitem', { name: isMobile ? 'Wide layout (left to right)' : 'Tall layout (top to bottom)' }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Plan', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('More diagram actions').click();
    await expect(page.getByRole('menuitem', { name: isMobile ? 'Tall layout (top to bottom)' : 'Wide layout (left to right)' })).toBeVisible();
  });
});

test('install sheet: choose what it includes; print the plan diagram one outlet per page', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, halloween);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Install sheet', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Install sheet' });
  // It opens as the tote page (D91): no shopping list there. The full pages have it.
  await expect(sheet.getByRole('button', { name: 'Tote page' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByRole('region', { name: 'What to buy' })).toHaveCount(0);
  await expect(sheet.getByRole('checkbox', { name: 'What to buy' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Full pages' }).click();
  await expect(sheet.getByRole('region', { name: 'What to buy' })).toBeVisible();
  // Already have everything: leave the shopping list off.
  await sheet.getByRole('checkbox', { name: 'What to buy' }).uncheck();
  await expect(sheet.getByRole('region', { name: 'What to buy' })).toHaveCount(0);
  await sheet.getByRole('checkbox', { name: 'Plan diagram' }).check();
  await expect(sheet.getByRole('img', { name: /^Plan diagram: O01/ })).toBeVisible();
  // One order for putting up and taking down (D101): no Put up / Take down choice on the sheet.
  await expect(sheet.getByRole('group', { name: 'Steps for' })).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Take down', exact: true })).toHaveCount(0);
  await expect(sheet.getByRole('region', { name: 'Steps' })).toContainText('Plug in, in this order');
  await expect(sheet.getByRole('region', { name: 'Steps' })).toContainText('1. ');
  await sheet.getByRole('button', { name: 'Close install sheet' }).click();
  // Remembered next time.
  await page.getByRole('button', { name: 'Install sheet', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'Full pages' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByRole('checkbox', { name: 'What to buy' })).not.toBeChecked();
  await sheet.getByRole('button', { name: 'Close install sheet' }).click();

  await page.getByRole('button', { name: 'Plan diagram', exact: true }).click();
  const print = page.getByRole('dialog', { name: 'Print the plan diagram' });
  const outlets = await print.locator('.plan-figure').count();
  expect(outlets).toBeGreaterThan(2); // one per outlet (and one for what is not plugged in)
  await expect(print.locator('.plan-figure.page')).toHaveCount(outlets);
  await print.getByRole('checkbox', { name: 'One outlet per page' }).uncheck();
  await expect(print.locator('.plan-figure.page')).toHaveCount(0);
  await print.getByRole('button', { name: 'Tall', exact: true }).click();
  await expect(print.getByRole('checkbox', { name: 'Sideways (landscape)' })).not.toBeChecked();
  await print.getByRole('button', { name: 'Close plan diagram' }).click();
});

test('zip cord: draw it past the bushes and plug them all in with one tap', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('wiring-sketchpad.followEdges', '0'));
  await page.goto('./');
  await newDisplay(page);
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: 'Try it with a sample house' }).click();
  await expect(page.locator('.photo-stage img')).toBeVisible();
  for (const cx of [390, 848]) {
    await photoAdd(page, '+ Add item');
    await page.getByRole('searchbox').fill('net');
    await page.getByRole('dialog').getByRole('button').filter({ hasText: /Net lights/ }).first().click();
    for (const [dx, dy] of [[0, 735], [40, 715], [0, 700], [-40, 715]] as const) await tap(page, cx + dx, dy);
    await page.getByRole('button', { name: 'Done' }).click();
    // Once something is on the photo, a new item asks what it plugs into: not yet.
    const later = page.locator('.photo-banner').getByRole('button', { name: 'Later' });
    await page.waitForTimeout(200);
    if (await later.count()) await later.click();
  }
  await photoAdd(page, '+ Add item');
  await page.getByRole('searchbox').fill('spt');
  await page.getByRole('dialog').getByRole('button', { name: /SPT-1 zip cord/ }).first().click();
  // No window or arch shapes for a cord.
  await expect(page.getByRole('group', { name: 'Shape' })).toHaveCount(0);
  await tap(page, 250, 760);
  await tap(page, 1000, 760);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.toast')).toContainText('2 items along C01 can plug into it');
  const later = page.locator('.photo-banner').getByRole('button', { name: 'Later' });
  if (await later.count()) await later.click();
  await page.getByRole('region', { name: 'Selected C01' }).getByRole('button', { name: '🔌 Plug in 2 nearby' }).click();
  await expect(page.locator('.toast')).toContainText('Plugged L01, L02 into C01, each at its own female');
  // Both hang off the zip cord, each on its own female (the outline writes "tap2" as the next in order).
  await expectText(page, { contains: 'C01 SPT-1 zip cord\n  tap1: Net lights\n  Net lights\n' });
});

test('tote page (D91): who and where, notes and a photo of it lit up, kept with the plan; steps as a tree, names first', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# Smith house\nO01 Front porch outlet\n  C01 green cord 25ft\n    L01 C9 roofline run\n      end: L02 C9 garage run\n  S01 3-way splitter\n    Wreath\nO02 Garage outlet\n  Inflatable snowman\n');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Install sheet', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Install sheet' });
  await expect(sheet.getByRole('button', { name: 'Tote page' })).toHaveAttribute('aria-pressed', 'true');

  // The tree: the outlet, then what plugs into it, a level in each time; names first, codes small.
  const steps = sheet.getByRole('region', { name: 'Steps' });
  const row = (id: string) => steps.locator(`li[data-id="${id}"]`);
  await expect(row('O01').locator('.row')).toHaveText(/☐\s*1\s*Front porch outlet\s*O01/);
  await expect(row('L02').locator('.row')).toHaveText(/4\s*└\s*C9 garage run\s*L02\s*· its end/);
  await expect(row('L03').locator('.row')).toContainText('Wreath L03 · socket 1');
  // A screen reader hears the sentence.
  await expect(row('L02').locator('.sr-only')).toHaveText('4. Plug C9 garage run (L02) into the end of C9 roofline run (L01).');
  // An empty notes box to write in, on paper.
  await expect(sheet.getByRole('region', { name: 'Notes' }).locator('.write-lines')).toHaveCount(1);

  // Typed in on the sheet, saved with the plan when you leave the box.
  await sheet.getByLabel('Who and where').fill('Smith house · 12 Example St');
  await sheet.getByLabel('Who and where').press('Enter');
  await sheet.getByLabel('Notes for the sheet').fill('Gate code 4411.\nTimer in the garage.');
  await sheet.getByLabel('Notes for the sheet').blur();
  await expect(sheet.locator('.install-who')).toHaveText('Smith house · 12 Example St');
  await expect(sheet.getByRole('region', { name: 'Notes' })).toContainText('Gate code 4411.');
  await sheet.getByLabel('Add a photo of it lit up').setInputFiles({ name: 'night.png', mimeType: 'image/png', buffer: readFileSync('public/icon-512.png') });
  await expect(sheet.getByRole('img', { name: 'Smith house lit up' })).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: 'Your photo lit up' })).toBeChecked();

  await sheet.getByRole('button', { name: 'Close install sheet' }).click();
  // The outline does not change: these belong to the sheet.
  await expectText(page, { notContains: 'Gate code' });

  // Kept with the plan.
  await page.waitForTimeout(700);
  await page.reload();
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Install sheet', exact: true }).click();
  await expect(sheet.locator('.install-who')).toHaveText('Smith house · 12 Example St');
  await expect(sheet.getByLabel('Notes for the sheet')).toHaveValue('Gate code 4411.\nTimer in the garage.');
  await expect(sheet.getByRole('img', { name: 'Smith house lit up' })).toBeVisible();
  // Taken off again: the photo goes, the notes stay.
  await sheet.getByRole('button', { name: 'Remove photo' }).click();
  await expect(sheet.getByRole('img', { name: 'Smith house lit up' })).toHaveCount(0);
  await expect(sheet.getByText('Replace photo')).toHaveCount(0);
  await expect(sheet.getByText('📷 Add a photo of it lit up')).toBeVisible();
  await expect(sheet.getByRole('region', { name: 'Notes' })).toContainText('Timer in the garage.');
});

test('tote page (D92): a long plan can go on more pages: the photos and notes first, then the steps bigger', async ({ page }) => {
  const many = ['# Big house', ...Array.from({ length: 8 }, (_, o) => [`O0${o + 1} Outlet ${o + 1}`, ...Array.from({ length: 8 }, (_, i) => `  Pathway stake lights ${o * 8 + i + 1}`)].join('\n'))].join('\n') + '\n';
  await page.goto('./');
  await newDisplay(page);
  await setText(page, many);
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Install sheet', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Install sheet' });
  // 72 steps: more than one page holds, so it says so and offers more pages.
  const hint = sheet.getByRole('note').filter({ hasText: 'A long plan (72 steps)' });
  await expect(sheet.getByRole('button', { name: 'More pages', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', {name:'One page',exact:true}).click();
  await expect(hint).toBeVisible();
  await hint.getByRole('button', { name: 'Use more pages' }).click();
  await expect(sheet.getByRole('button', { name: 'More pages', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(hint).toHaveCount(0);
  await expect(sheet.locator('.tote-cover').getByRole('region', { name: 'Notes' })).toBeVisible();
  await expect(sheet.locator('.tote-next')).toHaveText('Plug in: 72 steps from 8 outlets, starting on the next page.');
  await expect(sheet.locator('.tote-running')).toHaveCount(4);
  await expect(sheet.locator('.tote-running').last()).toContainText('Sheet 4 of 4');
  await expect(sheet.locator('.tote-steps-pages li[data-id]')).toHaveCount(72);
  await expect(sheet.locator('.tote-steps-pages').getByRole('region', { name: 'Steps' }).first()).toContainText('1. Start at Outlet 1 (O01).');
  // Printed, the steps start on a page of their own.
  await page.emulateMedia({ media: 'print' });
  expect(await sheet.locator('.tote-steps-pages').evaluate((el) => getComputedStyle(el).breakBefore)).toBe('page');
  await page.emulateMedia({ media: 'screen' });
  // Remembered; and a short plan needs no hint.
  await sheet.getByRole('button', { name: 'Close install sheet' }).click();
  await setText(page, '# Small\nO01 Porch outlet\n  Wreath\n');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Install sheet', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'More pages', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: 'One page', exact: true }).click();
  await expect(sheet.getByRole('note').filter({ hasText: 'A long plan' })).toHaveCount(0);
  await expect(sheet.locator('.tote-cover')).toHaveCount(0);
});
