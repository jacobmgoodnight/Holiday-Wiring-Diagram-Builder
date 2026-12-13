import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { expectText, newDisplay, setText, menuItem } from './helpers';

const halloween = readFileSync(new URL('../fixtures/halloween-2026.outline.txt', import.meta.url), 'utf8');
const christmas = readFileSync(new URL('../fixtures/christmas-2026.outline.txt', import.meta.url), 'utf8');

async function load(page: Page, text: string) {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, text);
  await page.waitForTimeout(1100); // end the typing burst: later edits are their own undo steps
}

const menu = menuItem;

test('install tab: tick steps in plug-in order; ticks write status into the same plan', async ({ page }) => {
  await load(page, halloween);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  const total = page.locator('.it-total');
  await expect(total).toHaveText('1 of 55 up'); // S08 is [installed] in the fixture
  const steps = page.getByRole('list', { name: 'Steps to put it up' });
  await expect(steps.locator('li').first()).toContainText('1. Start at Front porch outlet (O01');
  // The next step is up top, with a big button to tick it.
  const next = page.getByRole('region', { name: 'Next step' });
  await expect(next).toContainText('1. Start at Front porch outlet (O01');
  await next.getByRole('button', { name: '✓ Front porch outlet is up' }).click();
  await expect(total).toHaveText('2 of 55 up');
  await expect(next).toContainText('2. Plug Kasa 2-port smart plug (K01)');
  await steps.getByRole('checkbox', { name: /Plug black cord 10 ft \(C02\)/ }).check();
  await expect(total).toHaveText('3 of 55 up');
  await page.getByRole('checkbox', { name: 'Hide done' }).check();
  await expect(steps.getByRole('checkbox', { name: /Plug black cord 10 ft \(C02\)/ })).toHaveCount(0);
  // Back on the plan (K01 is not on a photo): the outline line carries the status, and the item is selected.
  await steps.locator('li', { hasText: 'Plug Kasa 2-port smart plug (K01)' }).getByRole('button', { name: 'Show K01' }).click();
  await expectText(page, { contains: '    left: C02 black cord 10ft [installed]\n' });
  await expect(page.getByRole('region', { name: 'Selected K01' })).toBeVisible();
});

test('take down runs back to the wall and remembers what is packed; the tab is remembered', async ({ page }) => {
  await load(page, halloween);
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Take down', exact: true }).click();
  const steps = page.getByRole('list', { name: 'Steps to take it down' });
  await expect(steps.locator('li:not(.head)').first()).toContainText(/^1\. (Unplug|Take down|Disconnect) /);
  await expect(steps).not.toContainText('Start at'); // outlets stay
  await steps.getByRole('checkbox', { name: /Unplug 3-way power inside Husky work tote \(S07\)/ }).check();
  await expect(page.locator('.it-total')).toHaveText(/^1 of \d+ packed$/);
  await expect(page.locator('.react-flow')).toHaveCount(0); // the install tab shows the steps only
  await page.waitForTimeout(600);
  await page.reload();
  // Opens on the Install tab again.
  await expect(page.getByRole('button', { name: 'Install', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Take down', exact: true }).click();
  await expect(page.locator('.it-total')).toHaveText(/^1 of \d+ packed$/);
});

test('copy for next year: fresh statuses, new items flagged, changes listed', async ({ page }) => {
  await load(page, halloween);
  await menu(page, 'Copy for next year…');
  const dialog = page.getByRole('dialog', { name: 'Copy for next year' });
  await expect(dialog.getByLabel('Name')).toHaveValue('Halloween 2027');
  await dialog.getByRole('button', { name: 'Make the copy' }).click();
  await expect(page.getByRole('combobox', { name: 'Current plan' })).toHaveValue(/.+/);
  await expectText(page, /^# Halloween 2027\n/);
  await expectText(page, { notContains: '[installed]' });
  // The original is untouched.
  await expect(page.getByRole('combobox', { name: 'Current plan' }).locator('option', { hasText: 'Halloween 2026' })).toHaveCount(1);

  // Find S03 from the install steps, then plug something into it from its panel.
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Show S03' }).click();
  await page.getByRole('region', { name: 'Selected S03' }).getByRole('button', { name: '+ Plug in' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add Inflatable', exact: true }).first().click();
  await expectText(page, { contains: '      3: Inflatable [new]\n' });

  await menu(page, 'Changes since last year…');
  const changes = page.getByRole('dialog', { name: 'Changes since Halloween 2026' });
  await expect(changes).toContainText('Added (1)');
  await expect(changes).toContainText('Inflatable · into S03 · 3');
});

test('restore points: save, change, restore, and undo the restore', async ({ page }) => {
  await load(page, '# Restore\nO01 Porch\n  Wreath\n');
  await menu(page, 'Restore points…');
  await page.getByRole('button', { name: 'Save a restore point now' }).click();
  await expect(page.getByRole('dialog').locator('.snap-list li')).not.toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await setText(page, '# Restore\nO01 Porch\n  Wreath\n  Inflatable\n');
  await menu(page, 'Restore points…');
  const manual = page.getByRole('dialog').locator('.snap-list li', { hasText: 'Saved by you' });
  await manual.getByRole('button', { name: 'Restore' }).click();
  await expectText(page, '# Restore\nO01 Porch\n  Wreath\n');
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expectText(page, '# Restore\nO01 Porch\n  Wreath\n  Inflatable\n');
});

test('tag filter fades everything else', async ({ page }) => {
  await load(page, christmas);
  await page.getByRole('button', { name: 'All outlets', exact: true }).click();
  await page.getByRole('combobox', { name: 'Highlight tag' }).selectOption('roofline');
  await expect(page.locator('.dn:not(.dim):not(.ghost)')).toHaveCount(2);
  await page.getByRole('combobox', { name: 'Highlight tag' }).selectOption('');
  await expect(page.locator('.dn.dim')).toHaveCount(0);
});
