import { type Page, expect, test } from '@playwright/test';
import { expectText, newDisplay, setText, menuItem, photoAdd } from './helpers';

async function load(page: Page, text: string) {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, text);
  await page.waitForTimeout(1100);
}

const PLAN = '# Season\nO01 Porch outlet\n  C01 green cord 25ft\n    L01 C9 roofline run\n  L02 Wreath\n  S01 3-way splitter\n';

/** Tap a spot on the sample house (1600 × 1000 drawing). */
async function tap(page: Page, x: number, y: number) {
  await page.waitForTimeout(150);
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  await page.mouse.click(img.x + (img.width * x) / 1600, img.y + (img.height * y) / 1000);
}

test('measure the yard: two things on the ground at different depths give a yard scale that follows the depth', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: 'Try it with a sample house' }).click();
  await expect(page.locator('.photo-stage img')).toBeVisible();
  await page.getByRole('button', { name: /Measure|Scale set/ }).first().click();
  // The garage door, on the house.
  await tap(page, 1040, 760);
  await tap(page, 1340, 760);
  await page.getByRole('button', { name: 'Double garage door 16 ft' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  // A sidewalk square by the house, and one nearer the camera, in the yard.
  for (const [x0, x1, y] of [
    [560, 640, 850],
    [540, 680, 960],
  ] as const) {
    await page.getByRole('button', { name: /Scale set/ }).click();
    await tap(page, x0, y);
    await tap(page, x1, y);
    await page.getByRole('group', { name: 'Where it is' }).getByRole('button', { name: 'In the yard' }).click();
    await page.getByRole('button', { name: 'Sidewalk square (often) 5 ft' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
  }
  await page.getByRole('button', { name: /Scale set/ }).click();
  const list = page.getByLabel('Measurements');
  await expect(list).toContainText('Sidewalk square 5 ft · yard');
  await expect(list).toContainText('The yard scale follows the depth');
});

test('suggest edges: dashed roof edges while drawing; tapping + adds the whole edge, and Undo point takes it back', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('wiring-sketchpad.followEdges', '0');
    localStorage.setItem('wiring-sketchpad.suggestEdges', '1');
  });
  await page.goto('./');
  await newDisplay(page);
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: 'Try it with a sample house' }).click();
  await expect(page.locator('.photo-stage img')).toBeVisible();
  await photoAdd(page, '✏️ Draw lights');
  await page.getByRole('button', { name: 'Draw C9 stringer' }).click();
  const toggle = page.getByRole('button', { name: /Suggest edges/ });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).not.toContainText('reading photo');
  const first = page.getByRole('button', { name: 'Add suggested edge 1', exact: true });
  await expect(first).toBeVisible();
  // Where the + chips are on the drawing (measured together with the photo, which re-fits
  // when the banner changes height).
  const where = () =>
    page.locator('.suggest-add').evaluateAll((els) => {
      const img = document.querySelector('.photo-stage img')!.getBoundingClientRect();
      return els.map((el) => {
        const b = el.getBoundingClientRect();
        return [((b.x + b.width / 2 - img.x) / img.width) * 1600, ((b.y + b.height / 2 - img.y) / img.height) * 1000];
      });
    });
  const nearRake = (list: number[][]) => list.some(([x, y]) => Math.hypot(x - 845, y - 310) < 30);
  const rakeSuggested = async () => nearRake(await where());
  // The best one is the right slope of the main roof, (650, 190) to (1040, 430).
  expect(nearRake((await where()).slice(0, 1))).toBe(true);
  const banner = page.locator('.photo-banner');
  await expect(banner).toContainText('tap + on a dashed edge');

  await first.click();
  await expect(banner).toContainText('2 points');
  await expect.poll(rakeSuggested).toBe(false); // drawn now, so no longer suggested
  await page.getByRole('button', { name: 'Undo point' }).click();
  await expect(banner).not.toContainText('points');
  await expect.poll(rakeSuggested).toBe(true);
  await first.click();
  await page.getByRole('button', { name: 'Done' }).click();

  const roofY = (x: number) => 190 + ((x - 650) * 240) / 390;
  await expect(page.getByLabel('Point 2 of L01')).toBeVisible();
  await page.waitForTimeout(300); // the photo re-fits on a phone after Done
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  for (const n of [1, 2]) {
    const b = (await page.getByLabel(`Point ${n} of L01`).boundingBox())!;
    const x = ((b.x + b.width / 2 - img.x) / img.width) * 1600;
    const y = ((b.y + b.height / 2 - img.y) / img.height) * 1000;
    expect(Math.abs(y - roofY(x))).toBeLessThan(10);
  }
  await expect(page.getByLabel('Point 3 of L01')).toHaveCount(0);

  // The next run: that slope is taken, so it is not suggested again; the toggle turns them off.
  await page.getByRole('region', { name: 'Selected L01' }).getByRole('button', { name: 'Deselect' }).click();
  await photoAdd(page, '✏️ Draw lights');
  await page.getByRole('button', { name: 'Draw C9 stringer' }).click();
  await expect(first).toBeVisible();
  await expect.poll(rakeSuggested).toBe(false);
  await toggle.click();
  await expect(page.locator('.suggest-add')).toHaveCount(0);
});

test('pack: give everything a bin, rename one, find where something is, tick it packed, print bin labels', async ({ page }) => {
  await load(page, PLAN);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Pack', exact: true }).click();
  const loose = page.getByRole('region', { name: 'No bin yet' });
  await expect(loose.locator('li')).toHaveCount(4); // C01, L01, L02, S01 (outlets are not packed)

  // A new bin for the roofline, then everything else in one go.
  await loose.getByLabel('Bin for L01').selectOption({ label: 'New bin…' });
  await loose.getByLabel('New bin for Bin for L01').fill('Roofline tote');
  await loose.getByRole('button', { name: 'OK' }).click();
  await loose.getByLabel('Bin for everything with no bin').selectOption({ label: 'New bin…' });
  await loose.getByRole('button', { name: 'OK' }).click(); // "Bin 1"
  await expect(page.getByRole('region', { name: 'No bin yet' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Bin 1' }).locator('li')).toHaveCount(3);

  await page.getByRole('button', { name: 'Rename Bin 1' }).click();
  await page.getByLabel('New name for Bin 1').fill('Cords and wreath');
  await page.getByLabel('New name for Bin 1').press('Enter');
  await page.getByLabel('Where is').fill('wreath');
  await expect(page.getByRole('list', { name: 'Where it is' })).toContainText('L02 Wreath → 📦 Cords and wreath');
  await page.getByRole('region', { name: 'Roofline tote' }).getByRole('checkbox', { name: 'L01 C9 roofline run: packed' }).check();
  await expect(page.locator('.pack .it-total')).toHaveText('2 bins · 1 of 4 packed');
  // The take-down steps say where each thing goes.
  await page.getByRole('button', { name: 'Take down', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Steps to take it down' })).toContainText('Store in Roofline tote.');

  await page.getByRole('button', { name: 'Pack', exact: true }).click();
  await page.getByRole('button', { name: '🖨 Bin labels' }).click();
  const labels = page.getByRole('dialog', { name: 'Bin labels' });
  await expect(labels.getByRole('article')).toHaveCount(2);
  const tote = labels.getByRole('article', { name: 'Bin label Roofline tote' });
  await expect(tote).toContainText('C9 roofline run L01');
  // Zip-tie marks off: no ties on the bin labels.
  await expect(labels.locator('.bin-ties, .bin-tie-key')).toHaveCount(0);
  await labels.getByRole('button', { name: 'Close bin labels' }).click();
  await expectText(page, { contains: 'C01 green cord 25ft' });

  // Marks on (the porch outlet is red, the roofline is on the 2nd story): each item on a bin
  // label shows its ties, in words as well as dots, with a key.
  await menuItem(page, 'Labels and zip ties…');
  const sheet = page.getByRole('dialog', { name: 'Labels' });
  await sheet.getByRole('checkbox', { name: 'A color for each outlet' }).check();
  await sheet.getByText(/^Set up/).click();
  await sheet.getByRole('checkbox', { name: /One tie per story/ }).check();
  const upper = sheet.getByRole('group', { name: 'Story for L01' }).getByRole('button', { name: '2' });
  page.once('dialog', async dialog => { await dialog.dismiss(); });
  await upper.click();
  await expect(upper).toHaveAttribute('aria-pressed','false');
  let message = '';
  page.once('dialog', async dialog => { message = dialog.message(); await dialog.accept(); });
  await upper.click();
  expect(message).toContain('L01 · 1 red tie → 2 red ties');
  await expect(upper).toHaveAttribute('aria-pressed','true');
  await sheet.getByRole('button', { name: 'Close labels' }).click();
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Pack', exact: true }).click();
  await page.getByRole('button', { name: '🖨 Bin labels' }).click();
  await expect(tote.locator('li')).toHaveText('C9 roofline run L01 · 2 red ties');
  await expect(tote).toContainText('Zip ties: Color = outlet (brown = stakes, green = trees) · dots = story');
  await expect(tote.locator('.tie-dots i')).toHaveCount(2);
  await expect(labels.getByRole('article', { name: 'Bin label Cords and wreath' })).toContainText('Wreath L02 · 1 red tie');
  await labels.getByRole('button', { name: 'Close bin labels' }).click();
});

test('take down: flag what needs fixing; it shows on the shopping list and carries into next year', async ({ page }) => {
  await load(page, PLAN);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Take down', exact: true }).click();
  await page.getByRole('button', { name: 'Needs fixing: L01' }).click();
  await page.getByLabel('What is wrong with L01').fill('3 bulbs out');
  await page.getByLabel('What is wrong with L01').press('Enter');
  await page.getByRole('button', { name: 'Put up', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Steps to put it up' })).toContainText('🔧 3 bulbs out');

  await menuItem(page, 'Copy for next year…');
  await page.getByRole('dialog', { name: 'Copy for next year' }).getByRole('button', { name: 'Make the copy' }).click();
  await menuItem(page, 'Shopping list…');
  const list = page.getByRole('dialog', { name: 'Shopping list' });
  await expect(list.getByRole('region', { name: 'Fix or replace' })).toContainText('L01 C9 roofline run');
  await expect(list.getByRole('region', { name: 'Fix or replace' })).toContainText('3 bulbs out');
});

test('shopping list: prices give a total; ticking what you bought shows what is left', async ({ page }) => {
  await load(page, '# Budget\nO01 Porch outlet\n  C01 green cord 25ft\n  C02 green cord 25ft\n  S01 3-way splitter\n');
  await menuItem(page, 'Shopping list…');
  const list = page.getByRole('dialog', { name: 'Shopping list' });
  const status = list.getByRole('status', { name: 'Budget' });
  await expect(status).toContainText('Add prices');
  await list.getByLabel('Price per cord for 25 ft green extension cord').fill('12.50');
  await list.getByLabel('Price per cord for 25 ft green extension cord').press('Enter');
  await expect(list.getByRole('region', { name: 'Extension cords' })).toContainText('= $25.00');
  await list.getByLabel('Price per each for 3-way splitter').fill('6.99');
  await list.getByLabel('Price per each for 3-way splitter').press('Enter');
  await expect(status).toContainText('Total $31.99');
  await list.getByRole('checkbox', { name: 'Bought: 25 ft green extension cord' }).check();
  await expect(status).toContainText('bought $25.00 · left to buy $6.99');
});
