import { type Locator, type Page, expect } from '@playwright/test';

/** The outline text box (only on screen while "Edit as text" is open). */
export const outline = (page: Page) => page.getByRole('textbox', { name: 'Outline' });

/** ⋯ → an item, opening the group it is folded into first when it is in one. */
export async function menuItem(page: Page, name: string) {
  await page.getByLabel('More plan actions').click();
  const item = page.getByRole('menuitem', { name });
  if (!(await item.isVisible())) await page.locator('.menu-list .menu-group').filter({ has: page.getByRole('menuitem', { name, includeHidden: true }) }).locator('summary').click();
  await item.click();
}

export async function openText(page: Page) {
  if (await outline(page).isVisible()) return;
  await menuItem(page, 'Edit as text…');
  await expect(outline(page)).toBeVisible();
}

export async function closeText(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Edit as text' });
  if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toHaveCount(0);
}

/** Replace the whole plan by typing it as text (⋯ → Edit as text…). */
export async function setText(page: Page, text: string) {
  await openText(page);
  await outline(page).fill(text);
  await closeText(page);
}

export async function getText(page: Page): Promise<string> {
  await openText(page);
  const v = await outline(page).inputValue();
  await closeText(page);
  return v;
}

/** The plan's text equals (string), matches (RegExp), or contains ({ contains }) something. */
export async function expectText(page: Page, want: string | RegExp | { contains: string } | { notContains: string }) {
  await expect
    .poll(async () => {
      const v = await getText(page);
      if (typeof want === 'string') return v === want ? true : v;
      if (want instanceof RegExp) return want.test(v) ? true : v;
      if ('contains' in want) return v.includes(want.contains) ? true : v;
      return !v.includes(want.notContains) ? true : v;
    }, { timeout: 6000 })
    .toBe(true);
}

/** New: a button on a computer; on a phone, the plan list's last choice (D97). */
export async function startNew(page: Page) {
  await page.getByRole('combobox', { name: 'Current plan' }).waitFor();
  const button = page.getByRole('button', { name: 'New', exact: true });
  if (await button.isVisible()) await button.click();
  else await page.getByRole('combobox', { name: 'Current plan' }).selectOption({ label: '＋ New plan…' });
}

/** Start a new display and wait until it is open (keeping the default name: "Later"). */
export async function newDisplay(page: Page) {
  await startNew(page);
  await page.getByRole('dialog', { name: 'Name this plan' }).getByRole('button', { name: 'Later' }).click();
  await expect(page.getByRole('combobox', { name: 'Current plan' })).toContainText('New plan');
  await expectText(page, /^# New plan \d{4}\nO01 Outlet\n$/);
}

/** Show an item's details: docked on desktop, a sheet on phones. */
export async function openDetails(page: Page, id: string) {
  const details = page.getByRole('region', { name: `Details for ${id}` });
  if (await details.isVisible()) return details;
  await page.getByRole('region', { name: `Selected ${id}` }).getByRole('button', { name: 'Details' }).click();
  await expect(details).toBeVisible();
  return details;
}

/** Choose an action from a selected item's ⋯ menu (D103): Rename, Duplicate, Move…, Delete… */
export async function itemAction(page: Page, id: string, name: string) {
  await page.getByRole('button', { name: `More for ${id}` }).click();
  const menu = page.getByRole('menu');
  await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemcheckbox', { name, exact: true })).click();
}

/** Unfold "Bulbs and look" in an item's details (folded with a one-line summary, D103). */
export async function openLook(details: Locator) {
  const fold = details.locator('details.lights-section');
  if ((await fold.getAttribute('open')) === null) await fold.locator('summary').click();
  return fold;
}

/**
 * A button in the photo's add row (+ Add item, ✏️ Draw lights, Place from plan). On a phone the
 * row steps aside while something is selected (D104), so deselect first, as a person would.
 */
export async function photoAdd(page: Page, name: string | RegExp) {
  const row = page.locator('.photo-actions');
  if (!(await row.isVisible())) {
    const deselect = page.getByRole('button', { name: 'Deselect' });
    if (await deselect.isVisible()) await deselect.click();
  }
  await row.getByRole('button', { name }).click();
}
