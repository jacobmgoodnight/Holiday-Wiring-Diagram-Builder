import { type Page, expect, test } from '@playwright/test';
import { itemAction, newDisplay, menuItem, photoAdd } from './helpers';

/** A spot on the sample house (1600 × 1000 drawing), on screen. */
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  return [img.x + (img.width * x) / 1600, img.y + (img.height * y) / 1000];
}
async function tap(page: Page, x: number, y: number) {
  await page.waitForTimeout(200);
  const [sx, sy] = await at(page, x, y);
  await page.mouse.click(sx, sy);
}

/**
 * The porch outlet; L01 up the left roof slope plugged into it; L02 down the right slope from
 * L01's end (end to end); L03 on the garage roof, not plugged in yet.
 */
async function strands(page: Page) {
  await page.goto('./');
  await newDisplay(page);
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: 'Try it with a sample house' }).click();
  await expect(page.locator('.photo-stage img')).toBeVisible();
  await page.waitForTimeout(300);
  await photoAdd(page, /Place from plan/);
  await page.getByRole('dialog').getByRole('button', { name: /O01/ }).click();
  await tap(page, 580, 700);
  const runs: [number, number][][] = [
    [[262, 432], [650, 192]],
    [[650, 192], [1038, 432]],
    [[1432, 455], [1190, 332]],
  ];
  for (const [i, pts] of runs.entries()) {
    await photoAdd(page, '✏️ Draw lights');
    await page.getByRole('button', { name: 'Draw C9 stringer' }).click();
    for (const [x, y] of pts) await tap(page, x, y);
    await page.getByRole('button', { name: 'Done' }).click();
    const banner = page.locator('.photo-banner');
    if (i === 0) {
      await expect(banner).toContainText('Tap what L01 plugs into');
      await page.getByRole('button', { name: 'O01 Outlet on photo' }).click();
    } else if (i === 2) {
      await expect(banner).toContainText('Tap what L03 plugs into');
      await banner.getByRole('button', { name: 'Later' }).click();
    }
    await expect(page.getByRole('button', { name: `L0${i + 1} C9 stringer light run` })).toBeVisible();
  }
  await page.waitForTimeout(300);
}

test('plugs and females are easy to tell apart: a key, labels on the selected strand, one connector where strands join', async ({ page }) => {
  await strands(page);
  // The key shows for a few seconds, then folds to a small "?" that opens it again.
  const key = page.getByRole('note', { name: 'Plug key' });
  const chip = page.getByRole('button', { name: 'Show the plug key' });
  if (await chip.isVisible().catch(() => false)) await chip.click();
  await expect(key).toContainText(/Plug/);
  await expect(key).toContainText(/Open/);
  // L02 plugs straight into L01's end: one joined connector there, not L02's plug on top of it.
  await expect(page.getByRole('button', { name: /^Plug end of L01/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Plug end of L02/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Plug end of L03/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'L01 end: L02 plugs in here' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open female end on L02' })).toBeVisible();

  // The selected strand says which end is which, and arrows show the way power flows.
  await page.getByRole('button', { name: 'L01 C9 stringer light run' }).click({ force: true });
  await expect(page.locator('.conn-label')).toHaveText(['plug', '→ L02']);
  await expect(page.locator('.flow-arrows path').first()).toBeAttached();

  // ✕ folds the key to the "?", and it stays folded.
  await key.getByRole('button', { name: 'Hide the plug key' }).click();
  await expect(key).toHaveCount(0);
  await expect(chip).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Plug end of L01/ })).toBeVisible();
  await expect(page.getByRole('note', { name: 'Plug key' })).toHaveCount(0);
  await expect(chip).toBeVisible();
});

test('drag a strand\'s plug onto an open female to plug it in; tap a plug to choose what it plugs into', async ({ page }) => {
  await strands(page);
  // Drag L03's plug onto L02's open end.
  const plug = (await page.getByRole('button', { name: /^Plug end of L03/ }).boundingBox())!;
  const [tx, ty] = await at(page, 1038, 432);
  await page.mouse.move(plug.x + plug.width / 2, plug.y + plug.height / 2);
  await page.mouse.down();
  await page.mouse.move((plug.x + tx) / 2, (plug.y + ty) / 2, { steps: 4 });
  await page.mouse.move(tx + 3, ty + 2, { steps: 4 });
  await expect(page.locator('.plug-ghost .conn-label')).toHaveText('Plug into L02 end');
  await page.mouse.up();
  await expect(page.locator('.toast')).toContainText('L02');
  await expect(page.getByRole('button', { name: /^L02 end: /, exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open female end on L02' })).toHaveCount(0);

  // Tap L01's plug: the photo asks what it plugs into, and the open females pulse.
  await page.getByRole('button', { name: /^Plug end of L01/ }).click();
  await expect(page.locator('.photo-banner')).toContainText('Tap what L01 plugs into');
  await expect(page.locator('.socket.pulse').first()).toBeAttached();
});

test('Halloween: items and splitters plug in by dragging their plugs; a splitter shows its free outlets and refuses when full', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await menuItem(page, 'Edit as text…');
  await page.getByRole('textbox', { name: 'Outline' }).fill(
    '# Halloween 2026\nO01 Porch outlet\n  C01 orange cord 25ft\n    S01 3-way splitter\nL01 Inflatable pumpkin\nL02 Inflatable ghost\nL03 Skeleton prop\nL04 Fog machine\n',
  );
  await page.getByRole('dialog', { name: 'Edit as text' }).getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: 'Try it with a sample house' }).click();
  await expect(page.locator('.photo-stage img')).toBeVisible();
  await page.waitForTimeout(300);
  for (const [id, x, y] of [['O01', 580, 700], ['S01', 760, 860], ['L01', 300, 860], ['L02', 1000, 900], ['L03', 450, 930], ['L04', 1250, 880]] as const) {
    await photoAdd(page, /Place from plan/);
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(id) }).first().click();
    await tap(page, x, y);
    const later = page.locator('.photo-banner').getByRole('button', { name: 'Later' });
    if (await later.isVisible().catch(() => false)) await later.click();
  }
  const deselect = page.getByRole('region', { name: /^Selected / }).getByRole('button', { name: 'Deselect' });
  if (await deselect.isVisible().catch(() => false)) await deselect.click();
  await expect(page.getByRole('button', { name: /^Plug of L01 \(not plugged in\)/ })).toBeVisible();
  await expect(page.locator('.conn-label', { hasText: 'free' })).toHaveText('3 free');

  /** A box once it has stopped moving (the photo re-fits on a phone when the selection bar changes). */
  const settledBox = async (loc: ReturnType<Page['locator']>) => {
    let prev = await loc.boundingBox();
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(120);
      const next = await loc.boundingBox();
      if (prev && next && Math.abs(prev.x - next.x) < 0.5 && Math.abs(prev.y - next.y) < 0.5) return next;
      prev = next;
    }
    return prev!;
  };
  const drag = async (id: string, onto: string) => {
    const plug = await settledBox(page.getByRole('button', { name: new RegExp(`^Plug of ${id}`) }));
    const target = await settledBox(page.getByRole('button', { name: new RegExp(`^${onto} .* on photo$`) }));
    await page.mouse.move(plug.x + plug.width / 2, plug.y + plug.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 6 });
    const said = await page.locator('.plug-ghost .conn-label').textContent();
    await page.mouse.up();
    return said;
  };
  expect(await drag('L01', 'S01')).toBe('Plug into S01 · 3 free');
  await expect(page.locator('.toast')).toContainText('Plugged L01 into S01');
  await expect(page.locator('.conn-label', { hasText: 'free' })).toHaveText('2 free');
  await expect(page.getByRole('button', { name: /^Plug of L01:/ })).toBeVisible(); // no longer "not plugged in"
  await drag('L02', 'S01');
  await expect(page.locator('.conn-label', { hasText: 'free' })).toHaveText('1 free');
  await drag('L03', 'S01');
  await expect(page.locator('.conn-label').filter({ hasText: /^full$/ })).toBeVisible();
  // A fourth: S01 is full, so it doesn't take it.
  expect(await drag('L04', 'S01')).toBe('S01 is full');
  await expect(page.getByRole('button', { name: /^Plug of L04 \(not plugged in\)/ })).toBeVisible();
  // Tapping a plug asks what it plugs into instead.
  await page.getByRole('button', { name: /^Plug of L04/ }).click();
  await expect(page.locator('.photo-banner')).toContainText('Tap what L04 plugs into');
});

test('the number of bulbs: on the photo, and in the counts once there are lengths', async ({ page, isMobile }) => {
  await strands(page);
  const note = page.getByRole('status', { name: 'Bulbs on this photo' });
  const key = page.getByRole('note', { name: 'Plug key' });
  if (await key.isVisible()) {
    // One tip at a time (D104): the bulb tip waits until the plug key is folded away.
    await expect(note).toHaveCount(0);
    await key.getByRole('button', { name: 'Hide the plug key' }).click();
  }
  await expect(note).toHaveText('💡 Measure the photo to count bulbs');
  // Measure the 16 ft garage door: the strands get lengths, so bulbs can be counted.
  await page.getByRole('button', { name: /Measure|Scale set/ }).first().click();
  await tap(page, 1040, 760);
  await tap(page, 1340, 760);
  await page.getByRole('button', { name: 'Double garage door 16 ft' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(note).toHaveText(/^💡 ~\d+ bulbs$/);
  const n = Number(/~(\d+)/.exec((await note.textContent())!)![1]);
  expect(n).toBeGreaterThan(60); // three C9 strands, 12" apart
  if (!isMobile) await expect(page.locator('.counts')).toContainText(`💡 ~${n} bulbs`);
  // A strand's tag: just the ID (on a phone or a computer) until it is selected, then its name, length and bulbs.
  const cancel = page.locator('.photo-banner').getByRole('button', { name: /^(Cancel|Done)$/ });
  if (await cancel.isVisible().catch(() => false)) await cancel.click();
  const tag = page.getByRole('button', { name: 'L02 C9 stringer light run' }).locator('text', { hasText: /L02/ });
  await expect(tag).toHaveText('L02');
  await tap(page, 844, 312); // on L02, half way down the right slope
  await expect(tag).toHaveText(/^C9 stringer · L02 · ~\d+ ft · \d+ bulbs$/);
});

test('night is a preview: the lights glow on a darkened photo, with no tags, connectors or cables', async ({ page }) => {
  await strands(page);
  await expect(page.locator('.wire-line').first()).toBeAttached(); // Wiring is on
  await page.getByRole('button', { name: /Night/ }).click();
  await expect(page.locator('.night-sky')).toBeVisible();
  await expect(page.locator('.wire-line')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Plug end of/ })).toHaveCount(0);
  await expect(page.locator('.socket')).toHaveCount(0);
  await expect(page.getByRole('note', { name: 'Plug key' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show the plug key' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'L01 C9 stringer light run' }).locator('g[display="none"]')).toHaveCount(1); // its tag
  await expect(page.getByRole('button', { name: 'O01 Outlet on photo' })).toContainText('🔌'); // its icon, no ID tag
  await expect(page.getByRole('button', { name: 'O01 Outlet on photo' })).not.toContainText('O01');
  // Dusk to night: a slider on the photo, remembered on this device.
  const dark = page.getByLabel('How dark: dusk to night');
  await expect(dark).toHaveValue('80');
  await dark.evaluate((el: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '0');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.locator('.photo.night')).toHaveAttribute('style', /--glow: 0\.65/);
  // Day again: the wiring comes back.
  await page.getByRole('button', { name: /Night/ }).click();
  await expect(page.locator('.wire-line').first()).toBeAttached();
  await page.reload();
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: /Night/ }).click();
  await expect(page.getByLabel('How dark: dusk to night')).toHaveValue('0');
});

test('the plan links back to the photo: a drawn item has "📷 On photo"', async ({ page, isMobile }) => {
  await strands(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  // Everything is on the photo: no "not on a photo" yet. Add an inflatable in the plan: now there is.
  await expect(page.getByRole('button', { name: /not on a photo/ })).toHaveCount(0);
  await page.locator('.react-flow__node-item').filter({ hasText: 'O01' }).first().click();
  await page.getByRole('region', { name: 'Selected O01' }).getByRole('button', { name: '+ Plug in' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add Inflatable', exact: true }).first().click();
  const missing = page.getByRole('button', { name: '📷 1 not on a photo' });
  await missing.click();
  await expect(missing).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.react-flow__node-item').filter({ hasText: 'Inflatable' }).first()).toContainText('📷 not on a photo');
  await missing.click();
  await page.locator('.react-flow__node-item').filter({ hasText: 'L01' }).first().click();
  const bar = page.getByRole('region', { name: 'Selected L01' });
  await expect(bar).toBeVisible();
  await expect(page.locator('.react-flow__node-item').filter({ hasText: 'L01' }).first()).not.toContainText(' W');
  await itemAction(page, 'L01', '📷 On photo');
  await expect(page.getByRole('button', { name: 'Photo', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Selected L01' })).toBeVisible();
  if (!isMobile) await expect(page.locator('.dg-key')).toHaveCount(0); // the colour key is on the plan only
});

test('white zip cord: in the picker, a colour on any cord, and bought apart from green', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the details panel is a sheet on phones; the same fields');
  await page.goto('./');
  await newDisplay(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.locator('.react-flow__node-item').filter({ hasText: 'O01' }).first().click();
  await page.getByRole('region', { name: 'Selected O01' }).getByRole('button', { name: '+ Plug in' }).click();
  const picker = page.getByRole('dialog');
  await picker.getByRole('button', { name: /SPT-1 zip cord \(white\)/ }).first().click();
  const panel = page.getByRole('region', { name: /^Details for C\d+/ });
  await expect(panel.getByLabel('Cord color')).toHaveValue('white');
  // The name is in the item's bar (the details have no second Name box, D103).
  const name = page.getByRole('region', { name: /^Selected C\d+/ }).locator('.selbar-name');
  await expect(name).toHaveText('White SPT-1 zip cord');
  // Green instead: the name follows, so the plan as text keeps it.
  await panel.getByLabel('Cord color').selectOption('green');
  await expect(name).toHaveText('Green SPT-1 zip cord');
  await panel.getByLabel('Cord color').selectOption('white');
  await panel.getByLabel('Length ft').fill('30');
  await panel.getByLabel('Length ft').press('Enter');
  await menuItem(page, 'Shopping list…');
  await expect(page.getByRole('dialog', { name: 'Shopping list' })).toContainText('SPT-1 zip cord (white)');
});
