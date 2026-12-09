import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { closeText, expectText, newDisplay, openDetails, openText, outline, setText, menuItem } from './helpers';

const halloween = readFileSync(new URL('../fixtures/halloween-2026.outline.txt', import.meta.url), 'utf8');

async function load(page: Page, text: string) {
  await page.goto('./');
  await newDisplay(page);
  await setText(page, text);
  await page.waitForTimeout(1100);
}

const menu = menuItem;

test('save an item as a preset, add it, autocomplete it, remove it', async ({ page }) => {
  await load(page, '# Lib\nO01 Porch\n  C01 green cord 25ft\n  S01 3-way splitter\n');
  await page.locator('.react-flow__node[aria-label^="C01"]').click();
  const panel = await openDetails(page, 'C01');
  await panel.getByRole('button', { name: 'Save as preset' }).click();
  await panel.getByLabel('Preset name').fill('Green 25');
  await panel.getByRole('button', { name: 'Save preset' }).click();
  await expect(page.locator('.toast')).toContainText('Saved "Green 25"');

  // In the picker under My presets.
  await page.keyboard.press('Escape'); // close the details sheet on phones
  await page.locator('.react-flow__node[aria-label^="S01"]').click();
  await page.getByRole('region', { name: 'Selected S01' }).getByRole('button', { name: '+ Plug in' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'My presets' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Add Green 25', exact: true }).first().click();
  await expectText(page, '# Lib\nO01 Porch\n  C01 green cord 25ft\n  S01 3-way splitter\n    C02 green cord 25ft\n');

  // "Edit as text" autocomplete offers it while typing.
  await openText(page);
  await outline(page).focus();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('    gre');
  const sug = page.getByRole('button', { name: /green cord 25ft/ });
  await expect(sug).toBeVisible();
  await sug.click();
  await expect(outline(page)).toHaveValue(/\n    green cord 25ft$/);
  await closeText(page);

  // Remove it from My presets.
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await page.locator('.react-flow__node[aria-label^="S01"]').click();
  await page.getByRole('region', { name: 'Selected S01' }).getByRole('button', { name: '+ Plug in' }).click();
  await dialog.getByRole('button', { name: 'Remove my preset Green 25' }).click();
  await page.getByRole('dialog', { name: 'Remove preset' }).getByRole('button', { name: 'Remove preset' }).click();
  await expect(dialog.getByRole('heading', { name: 'My presets' })).toHaveCount(0);
});

test('labels: paper sheet prints only the labels; label-maker text and CSV', async ({ page }) => {
  await load(page, halloween);
  await menu(page, 'Labels and zip ties…');
  const sheet = page.getByRole('dialog', { name: 'Labels' });
  await expect(sheet.locator('.label').first()).toContainText('K01');
  // Cords: the same short label on both ends (the flag format prints each side twice).
  await expect(sheet.getByLabel('Label 10 ft · C02', { exact: true })).toHaveCount(2);

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.bar')).toBeHidden();
  await expect(sheet.locator('.labels-controls')).toBeHidden();
  await expect(sheet.locator('.label').first()).toBeVisible();
  await page.emulateMedia({ media: 'screen' });

  await sheet.getByLabel('Format').selectOption('maker');
  await sheet.getByRole('checkbox', { name: 'Where it plugs in' }).check();
  await expect(sheet.getByLabel('Label maker text')).toContainText('10 ft · C02 · into Kasa 2-port smart plug left');
  // Which outlet, and wrap-around labels: the line three times, to read from any side.
  await sheet.getByRole('checkbox', { name: /Which outlet/ }).check();
  await expect(sheet.getByLabel('Label maker text')).toContainText(/10 ft · C02 · on O\d+ · into Kasa 2-port smart plug left/);
  await sheet.getByLabel('Format').selectOption('wrap');
  await expect(sheet.getByLabel('Label maker text')).toContainText(/(10 ft · C02 · on O\d+ · into Kasa 2-port smart plug left {3}){2}10 ft · C02/);
  await expect(sheet.getByText(/Wrap each one around the cord just behind the male plug/)).toBeVisible();
  const dl = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Download CSV for label software' }).click();
  expect((await dl).suggestedFilename()).toBe('halloween-2026-labels.csv');
  await sheet.getByRole('button', { name: 'Close labels' }).click();
  await expect(sheet).toHaveCount(0);
});

test('labels: zip ties by outlet colour and story, where lights go; marks show on install day', async ({ page }) => {
  await load(page, '# Ties\nO01 Porch outlet\n  C01 green cord 25ft\n    L01 C9 roofline run\nO02 Garage outlet\n  L02 Wreath\n');
  await menu(page, 'Labels and zip ties…');
  const sheet = page.getByRole('dialog', { name: 'Labels' });
  const prep = sheet.getByRole('status');
  await expect(prep).toHaveText('4 labels'); // C01 (both ends), L01, L02; no ties yet
  await expect(sheet.locator('.tie-dots')).toHaveCount(0);

  // Colours: each outlet gets a different one, and you can change it.
  await sheet.getByRole('checkbox', { name: 'A colour for each outlet' }).check();
  await sheet.getByText(/^Set up/).click();
  await expect(sheet.getByLabel('Zip-tie colour for O01')).toHaveValue('red');
  await expect(sheet.getByLabel('Zip-tie colour for O02')).toHaveValue('blue');
  await sheet.getByLabel('Zip-tie colour for O02').selectOption('white');
  await expect(prep).toHaveText('4 labels · zip ties: 3 red, 1 white');

  // Stories: the roofline goes on the second story, so it gets two ties.
  await sheet.getByRole('checkbox', { name: /One tie per story/ }).check();
  await sheet.getByRole('group', { name: 'Story for L01' }).getByRole('button', { name: '2' }).click();
  await expect(prep).toHaveText('4 labels · zip ties: 4 red, 1 white');
  await expect(sheet.getByRole('img', { name: '2 red ties' }).first()).toBeVisible();

  // Where the lights go becomes their label.
  await sheet.getByLabel('Where L01 goes').fill('Garage peak');
  await sheet.getByLabel('Where L01 goes').press('Enter');
  await expect(sheet.getByLabel('Label Garage peak · L01', { exact: true })).toHaveCount(1);
  await sheet.getByRole('button', { name: 'Close labels' }).click();

  // On install day the steps show the same marks, and say what goes up high.
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  const step = page.getByRole('list', { name: 'Steps to put it up' }).locator('li', { hasText: 'L01' });
  await expect(step).toContainText('Plug C9 roofline run (L01, 2nd story) into green cord (C01).');
  await expect(step).toContainText('Marked with 2 red ties.');
  await expect(step.locator('.tie-dots i')).toHaveCount(2);

  // On take-down day the step says which ties to put on; the dots beside it are just a picture.
  await page.getByRole('button', { name: 'Take down', exact: true }).click();
  const down = page.getByRole('list', { name: 'Steps to take it down' });
  await expect(down.locator('li', { hasText: 'L01' })).toContainText('Unplug C9 roofline run (L01, 2nd story) from green cord (C01). Add 2 red ties at the plug.');
  await expect(down.locator('li', { hasText: 'green cord 25 ft (C01' })).toContainText('Add 1 red tie at each end.');
  await expect(down.locator('li', { hasText: 'L02' })).toContainText('Add 1 white tie at the plug.');
  await expect(down.locator('li', { hasText: 'L01' }).locator('.tie-dots')).toHaveAttribute('aria-hidden', 'true');
});

test('labels: ground stakes brown, trees and bushes green; each can be changed, and any item can have its own colour', async ({ page }) => {
  await load(page, '# Yard\nO01 Garage outlet\n  Pathway lights\n  Bush mini lights\n  C9 roofline run\nO02 Porch outlet\n  Lit tree\n');
  await menu(page, 'Labels and zip ties…');
  const sheet = page.getByRole('dialog', { name: 'Labels' });
  const prep = sheet.getByRole('status');
  await sheet.getByRole('checkbox', { name: 'A colour for each outlet' }).check();
  await expect(sheet.getByLabel('Zip-tie colour for ground stakes')).toHaveValue('brown');
  await expect(sheet.getByLabel('Zip-tie colour for trees and bushes')).toHaveValue('green');
  await expect(prep).toHaveText('4 labels · zip ties: 1 red, 2 green, 1 brown');

  // Each item shows what it gets on its own (Auto), and can be given its own colour.
  await sheet.getByText(/^Set up/).click();
  const tree = sheet.getByLabel('Zip-tie colour for L04');
  await expect(tree.locator('option').first()).toHaveText('Auto: Green (trees)');
  await expect(sheet.getByLabel('Zip-tie colour for L03').locator('option').first()).toHaveText('Auto: Red (outlet)');
  await tree.selectOption('white');
  await expect(prep).toHaveText('4 labels · zip ties: 1 red, 1 white, 1 green, 1 brown');

  // Ground stakes back to their outlet's colour.
  await sheet.getByLabel('Zip-tie colour for ground stakes').selectOption('');
  await expect(prep).toHaveText('4 labels · zip ties: 2 red, 1 white, 1 green');
  await sheet.getByRole('button', { name: 'Close labels' }).click();

  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: 'Take down', exact: true }).click();
  const down = page.getByRole('list', { name: 'Steps to take it down' });
  await expect(down.locator('li', { hasText: 'Bush mini lights' })).toContainText('Add 1 green tie at the plug.');
  await expect(down.locator('li', { hasText: 'Pathway lights' })).toContainText('Add 1 red tie at the plug.');
  await expect(down.locator('li', { hasText: 'Lit tree' })).toContainText('Add 1 white tie at the plug.');

  // The plan diagram: each card says its ties, each outlet its colour, and a key says what they mean.
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  const all = page.getByRole('button', { name: 'All outlets', exact: true });
  if ((await all.isVisible()) && (await all.getAttribute('aria-pressed')) !== 'true') await all.click();
  const card = (id: string) => page.locator(`.react-flow__node[aria-label^="${id}"]`);
  await expect(card('L02').locator('.dn-ties')).toHaveText('1 green tie');
  await expect(card('L02')).toHaveAttribute('aria-label', /, 1 green tie$/);
  await expect(card('L04').locator('.dn-ties')).toHaveText('1 white tie');
  await expect(card('O01').locator('.dn-ties')).toHaveText('Red ties');
  await expect(page.locator('.dg-key-ties')).toHaveText('Zip ties: Colour = outlet (green = trees)');
});

test('labels: from the Install tab or one item; Avery sheets from any label; only what is not printed yet', async ({ page }) => {
  await load(page, '# Sheets\nO01 Porch outlet\n  C01 green cord 25ft\n    L01 C9 roofline run\n  C02 black cord 10ft\n');
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: '🏷 Labels' }).click();
  const sheet = page.getByRole('dialog', { name: 'Labels' });
  const prep = sheet.getByRole('status');
  await expect(prep).toHaveText('5 labels'); // C01 and C02 both ends, L01

  // An Avery 5160 sheet, starting at label 5 of a sheet already partly used.
  await sheet.getByLabel('Format').selectOption('avery5160');
  await sheet.getByLabel('Start at label number').fill('5');
  await expect(sheet.locator('.label-sheet')).toHaveCount(1);
  await expect(sheet.locator('.label-sheet .label.blank')).toHaveCount(4);
  await expect(prep).toHaveText('5 labels on 1 sheet');

  // Your own text, and leave one item out.
  await sheet.getByText(/^Set up/).click();
  await sheet.getByLabel('Label text for C02').fill('Porch to bushes');
  await sheet.getByLabel('Label text for C02').press('Enter');
  await expect(sheet.getByLabel('Label Porch to bushes · C02', { exact: true })).toHaveCount(2);
  await sheet.getByRole('checkbox', { name: 'Label L01' }).uncheck();
  await expect(prep).toHaveText('4 labels on 1 sheet');

  // Printed: next time, only what has not been printed yet.
  await sheet.getByRole('button', { name: '✓ Mark these as printed' }).click();
  await sheet.getByRole('button', { name: 'Not printed yet' }).click();
  await expect(prep).toHaveText('0 labels');
  await sheet.getByRole('button', { name: 'Close labels' }).click();

  // A cord added later gets its own label from its details.
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.locator('.react-flow__node[aria-label^="O01"]').click();
  await page.getByRole('region', { name: 'Selected O01' }).getByRole('button', { name: '+ Plug in' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add Extension cord', exact: true }).first().click();
  const details = await openDetails(page, 'C03');
  await details.getByText('More details').click();
  await details.getByRole('button', { name: '🏷 Print a label for C03' }).click();
  await expect(sheet.getByLabel('Labels for')).toHaveValue('item:C03');
  await expect(sheet.locator('.label-sheet .label:not(.blank)')).toHaveCount(2); // both ends of C03
});

test('CSV of items', async ({ page }) => {
  await load(page, halloween);
  const dl = page.waitForEvent('download');
  await menu(page, 'Download items as CSV');
  const file = await dl;
  expect(file.suggestedFilename()).toBe('halloween-2026.csv');
  const text = readFileSync((await file.path())!, 'utf8');
  expect(text.split('\r\n')[0]).toMatch(/^id,kind,name,plugs_into,socket/);
  expect(text).toContain('C02,cord,black cord,K01,left,power,planned');
});

test('back up all displays and import them again without overwriting', async ({ page }) => {
  await load(page, halloween);
  const dl = page.waitForEvent('download');
  await menu(page, 'Back up all displays (JSON)');
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^wiring-sketchpad-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = (await file.path())!;

  await page.getByLabel('Backup file').setInputFiles(path);
  await expect(page.locator('.toast')).toContainText('already here came in as copies');
  await expectText(page, /^# .* \(imported\)\n/);
  // The original is still there, unchanged.
  await page.getByRole('combobox', { name: 'Display' }).selectOption({ label: 'Halloween 2026' });
  await expectText(page, halloween);
});

test('a file that is not a backup is refused with a reason', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('combobox', { name: 'Display' })).toBeVisible();
  await page.getByLabel('Backup file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.locator('.toast')).toContainText('This is not a Plug & Glow backup');
});

test('one-click Back up button downloads the same backup', async ({ page }) => {
  await load(page, halloween);
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up', exact: true }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^wiring-sketchpad-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(readFileSync((await file.path())!, 'utf8'));
  expect(backup.format).toBe('wiring-sketchpad-backup');
  expect(backup.displays.some((d: { title: string }) => d.title === 'Halloween 2026')).toBe(true);
});

test('Excel: download, then import it back as a new display', async ({ page }) => {
  await load(page, halloween);
  const dl = page.waitForEvent('download');
  await menu(page, 'Download as Excel (.xlsx)');
  const file = await dl;
  expect(file.suggestedFilename()).toBe('halloween-2026.xlsx');

  await page.getByLabel('Excel file').setInputFiles((await file.path())!);
  await expect(page.locator('.toast')).toContainText('Imported "Halloween 2026 (imported)" with 55 items as a new display.');
  await expectText(page, /^# Halloween 2026 \(imported\)\n/);
  // The original is still there, unchanged.
  await page.getByRole('combobox', { name: 'Display' }).selectOption({ label: 'Halloween 2026' });
  await expectText(page, halloween);
});

test('an Excel file that is not a workbook is refused with a reason', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('combobox', { name: 'Display' })).toBeVisible();
  await page.getByLabel('Excel file').setInputFiles({ name: 'x.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('nope') });
  await expect(page.locator('.toast')).toContainText('not an Excel workbook');
});

test('device list for the dashboard', async ({ page }) => {
  await load(page, halloween);
  const dl = page.waitForEvent('download');
  await menu(page, 'Device list for dashboard (JSON)');
  const file = await dl;
  expect(file.suggestedFilename()).toBe('halloween-2026-devices.json');
  const data = JSON.parse(readFileSync((await file.path())!, 'utf8'));
  expect(data.format).toBe('holiday-devices');
  expect(data.devices).toHaveLength(55);
  expect(data.devices.find((d: { id: string }) => d.id === 'C02')).toMatchObject({ plugsInto: 'K01', socket: 'left', outlet: 'O01' });
});
