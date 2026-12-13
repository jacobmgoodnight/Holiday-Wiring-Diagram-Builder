import { expect, test, type Page } from '@playwright/test';
import { expectText, newDisplay, setText } from './helpers';

const node = (page: Page, label: string) => page.locator(`.react-flow__node[aria-label^="${label}"]`);

// As a real device opens the plan: top to bottom on a phone, left to right on a computer
// (the other tests pin left to right).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem('wiring-sketchpad.layout'));
});

/** A finger held still on the screen (a real touch, so the page sees pointerType "touch"). */
async function hold(page: Page, x: number, y: number, ms = 700) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Right-click on a computer, press and hold on a phone. */
async function openMenuAt(page: Page, isMobile: boolean, target: ReturnType<Page['locator']>) {
  const box = (await target.boundingBox())!;
  if (isMobile) await hold(page, box.x + 20, box.y + box.height / 2);
  else await target.click({ button: 'right', position: { x: 20, y: box.height / 2 } });
}

test('an item has one menu: right-click on a computer, press and hold on a phone (D103)', async ({ page, isMobile }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# Menu\nO01 Porch\n  S01 2-way splitter\n    SPT-1 zip cord\n');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await openMenuAt(page, isMobile, node(page, 'S01'));
  const menu = page.getByRole('menu', { name: 'S01 2-way splitter' });
  await expect(menu).toBeVisible();
  // The lift that ends a hold chooses nothing: the menu is still open a moment later.
  await page.waitForTimeout(300);
  await expect(menu).toBeVisible();
  for (const name of ['+ Plug in', '+ Another into O01', 'Rename', 'Duplicate', 'Move…', 'Save as preset…', 'Delete']) {
    await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible();
  }
  await expect(menu.getByRole('menuitemcheckbox', { name: 'Installed' })).toHaveAttribute('aria-checked', 'false');
  // A splitter takes no inline females; the zip cord does.
  await expect(menu.getByRole('menuitem', { name: '+ Female' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await openMenuAt(page, isMobile, node(page, 'C01'));
  const cord = page.getByRole('menu', { name: 'C01 SPT-1 zip cord' });
  await cord.getByRole('menuitem', { name: '+ Female' }).click();
  await expect(page.locator('.toast')).toContainText('C01 has 1 inline female now');
  // Chosen from the menu: Delete takes the item away (Undo brings it back).
  await openMenuAt(page, isMobile, node(page, 'S01'));
  await page.getByRole('menu', { name: 'S01 2-way splitter' }).getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await expectText(page, { notContains: 'S01' });
});

test('the plan\'s empty space has its own menu: + Outlet, Find, Fit, fold (D103)', async ({ page, isMobile }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# Space\nO01 Porch\n');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  const pane = (await page.locator('.diagram').boundingBox())!;
  // Top left, below the toolbar, clear of the outlet (centred) and the colour key (bottom left).
  const x = pane.x + 12;
  const y = pane.y + 72;
  if (isMobile) await hold(page, x, y);
  else await page.mouse.click(x, y, { button: 'right' });
  const menu = page.getByRole('menu', { name: 'Plan' });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: '+ Outlet' }).click();
  await expect(page.getByRole('dialog')).toBeVisible(); // the picker, for a new outlet
});

test('a mini string has one female, at the end: once it is in use, + Plug in offers the item before it or a splitter (D102)', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, '# Minis\nO01 Porch\n  S01 3-way splitter\n    Mini lights rail\n      Mini lights rail 2\n');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await node(page, 'L01').click();
  const bar = page.getByRole('region', { name: 'Selected L01' });
  // No inline females on a mini string, in the menu or the details.
  await bar.getByRole('button', { name: 'More for L01' }).click();
  await expect(page.getByRole('menuitem', { name: '+ Female' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await bar.getByRole('button', { name: '+ Plug in' }).click();
  const ask = page.getByRole('menu', { name: 'Plug into L01?' });
  await expect(ask).toContainText("L01's end female is in use (it feeds L02)");
  await expect(ask.getByRole('menuitem', { name: '+ Into S01 instead' })).toBeVisible();
  await ask.getByRole('menuitem', { name: "+ Splitter on L01's end" }).click();
  // The splitter goes on L01's end and L02 moves onto it; the picker opens to plug more into it.
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expectText(page, '# Minis\nO01 Porch\n  S01 3-way splitter\n    Mini lights rail\n      S02 3-way splitter\n        Mini lights rail 2\n');
});
