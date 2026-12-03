/**
 * A project saved by an earlier version (fixtures/saved-project-2026.backup.json), imported the
 * way a user would: its photos show the lengths and bulbs recorded before the code was split into
 * smaller modules (fixtures/saved-project-2026.golden.json, PLAN.md D80), on a phone and a computer.
 */
import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { expectText } from './helpers';

const BACKUP = 'fixtures/saved-project-2026.backup.json';
type GoldenView = { id: string; bulbs: { bulbs: number; runs: number; counted: number; approx: boolean }; items: { id: string; ft: number | null; bulbs: number | null }[] };
const golden = JSON.parse(readFileSync('fixtures/saved-project-2026.golden.json', 'utf8')) as { views: GoldenView[] };
const view = (id: string) => golden.views.find((v) => v.id === id)!;
const item = (viewId: string, id: string) => view(viewId).items.find((i) => i.id === id)!;

/** Screen point for a spot on a photo of the given size. */
async function tapPhoto(page: Page, x: number, y: number, size: [number, number]) {
  let last = '';
  for (let i = 0; i < 20; i++) {
    const box = JSON.stringify(await page.locator('.photo-stage img').boundingBox());
    if (box === last) break;
    last = box;
    await page.waitForTimeout(60);
  }
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  await page.mouse.click(img.x + (img.width * x) / size[0], img.y + (img.height * y) / size[1]);
}

const bulbNote = (v: GoldenView) => {
  const b = v.bulbs;
  return `💡 ${b.approx ? '~' : ''}${b.bulbs.toLocaleString('en-US')} bulbs${b.counted < b.runs ? ` · ${b.runs - b.counted} not measured` : ''}`;
};

test('a project saved by an earlier version opens with the same lengths and bulbs on its photos', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('combobox', { name: 'Display' })).toBeVisible();
  await page.getByLabel('Backup file').setInputFiles(BACKUP);
  await expect(page.locator('.toast')).toContainText('Imported 1 display');
  await expect(page.getByRole('combobox', { name: 'Display' })).toContainText('Christmas 2026 (example plan, not as-built)');
  await expectText(page, { contains: 'O01 Front porch outlet' });

  await page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Photo' }).click();
  const tabs = page.getByRole('tablist', { name: 'Photos' });
  await expect(tabs.getByRole('tab', { name: 'Front of house' })).toHaveAttribute('aria-selected', 'true');
  const note = page.getByRole('status', { name: 'Bulbs on this photo' });
  await expect(note).toHaveText(bulbNote(view('v-front')));

  // The roofline run: selected, its tag shows the recorded length and bulbs, and its details
  // offer that length.
  await tapPhoto(page, 455, 310, [1600, 1000]);
  const l01 = item('v-front', 'L01');
  await expect(page.locator('.photo-svg')).toContainText(`L01 · ~${Math.round(l01.ft!)} ft · ${l01.bulbs} bulbs`);
  await expect(page.getByRole('region', { name: 'Selected L01' }).getByRole('button', { name: `Use ~${Math.round(l01.ft!)} ft as length` })).toBeVisible();

  // The other photo has its own scale.
  await tabs.getByRole('tab', { name: 'Left side' }).click();
  await expect(note).toHaveText(bulbNote(view('v-side')));

  // Saving it again and reloading changes nothing.
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Display' })).toContainText('Christmas 2026 (example plan, not as-built)');
  await expect(page.getByRole('status', { name: 'Bulbs on this photo' })).toBeVisible();
  await tabs.getByRole('tab', { name: 'Front of house' }).click();
  await expect(note).toHaveText(bulbNote(view('v-front')));
});
