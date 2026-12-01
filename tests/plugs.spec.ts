import { type Page, expect, test } from '@playwright/test';
import { newDisplay } from './helpers';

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
  await page.getByRole('button', { name: /Place from plan/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /O01/ }).click();
  await tap(page, 580, 700);
  const runs: [number, number][][] = [
    [[262, 432], [650, 192]],
    [[650, 192], [1038, 432]],
    [[1432, 455], [1190, 332]],
  ];
  for (const [i, pts] of runs.entries()) {
    await page.getByRole('button', { name: '✏️ Draw lights' }).click();
    await page.getByRole('button', { name: 'Draw C9 roofline run' }).click();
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
    await expect(page.getByRole('button', { name: `L0${i + 1} C9 roofline run light run` })).toBeVisible();
  }
  await page.waitForTimeout(300);
}

test('plugs and females are easy to tell apart: a key, labels on the selected strand, one connector where strands join', async ({ page }) => {
  await strands(page);
  const key = page.getByRole('note', { name: 'Plug key' });
  await expect(key).toContainText('Plug (male)');
  await expect(key).toContainText('Open female');
  // L02 plugs straight into L01's end: one joined connector there, not L02's plug on top of it.
  await expect(page.getByRole('button', { name: /^Plug end of L01/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Plug end of L02/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Plug end of L03/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'L01 end: L02 plugs in here' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open female end on L02' })).toBeVisible();

  // The selected strand says which end is which, and arrows show the way power flows.
  await page.getByRole('button', { name: 'L01 C9 roofline run light run' }).click({ force: true });
  await expect(page.locator('.conn-label')).toHaveText(['plug', '→ L02']);
  await expect(page.locator('.flow-arrows path').first()).toBeAttached();

  // The key can be put away, and stays away.
  await key.getByRole('button', { name: 'Hide the plug key' }).click();
  await expect(key).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Plug end of L01/ })).toBeVisible();
  await expect(page.getByRole('note', { name: 'Plug key' })).toHaveCount(0);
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
