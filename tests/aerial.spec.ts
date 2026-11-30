import { type Page, expect, test } from '@playwright/test';
import { newDisplay } from './helpers';

/**
 * Measure from above, offline: drawn tiles stand in for the aerial photos, and a fixed answer for
 * the address lookup puts the house in a field (39.8, -85.9), not anyone's house.
 */
const TILE = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#8a9a7b"/><path d="M0 0H256V256" fill="none" stroke="#e8e2cf" stroke-width="2"/></svg>`;
const FOUND = { result: { addressMatches: [{ matchedAddress: '1 TEST RD, ANYTOWN, IN, 46000', coordinates: { x: -85.9, y: 39.8 }, addressComponents: { state: 'IN' } }] } };

async function offline(page: Page) {
  const asked: string[] = [];
  await page.route('https://di-ingov.img.arcgis.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: TILE }));
  await page.route('https://basemap.nationalmap.gov/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: TILE }));
  await page.route('https://geocoding.geo.census.gov/**', (r) => {
    asked.push(new URL(r.request().url()).searchParams.get('address') ?? '');
    return r.fulfill({ contentType: 'text/javascript', body: `/**/found(${JSON.stringify(FOUND)})` });
  });
  return asked;
}

async function sampleHouse(page: Page) {
  await page.goto('./');
  await newDisplay(page);
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  await page.getByRole('button', { name: 'Try it with a sample house' }).click();
  await expect(page.locator('.photo-stage img')).toBeVisible();
  await page.waitForTimeout(300);
}

/**
 * Tap the map (screen pixels from its top middle). The photo keeps its place under the top edge
 * when the panel below changes height, as a person sees it.
 */
async function tapMap(page: Page, dx: number, dy: number) {
  await page.waitForTimeout(150);
  const b = (await page.locator('.aerial-map').boundingBox())!;
  await page.mouse.click(b.x + b.width / 2 + dx, b.y + 160 + dy);
}

test('measure from above: find the house, measure an edge, and use it as the photo scale', async ({ page }) => {
  const asked = await offline(page);
  await sampleHouse(page);
  await page.getByRole('button', { name: /Measure|Scale set/ }).first().click();
  await page.getByRole('button', { name: '🛰 Measure from above' }).click();
  const screen = page.getByRole('dialog', { name: 'Measure from above' });
  await screen.getByLabel('Street address').fill('1 Test Rd, Anytown, IN 46000');
  await screen.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(screen.getByLabel('Measured', { exact: true })).toHaveText('No runs yet');
  expect(asked).toEqual(['1 Test Rd, Anytown, IN 46000']); // only the address goes out
  await expect(screen.getByRole('group', { name: 'Aerial photos' }).getByRole('button', { name: 'Indiana (6-inch)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(screen.getByText('Imagery: Indiana Geographic Information Office (CC0)')).toBeVisible();

  // Two taps 200 pixels apart at zoom 20: 200 × 0.1147 m ≈ 22.9 m ≈ 75 ft.
  await tapMap(page, -100, -40);
  await tapMap(page, 100, -40);
  await expect(screen.getByText('New run: 2 points · 75 ft')).toBeVisible();
  await screen.getByRole('button', { name: 'Finish run' }).click();
  await screen.getByRole('button', { name: 'Front roofline' }).click();
  await screen.getByRole('button', { name: 'Save run' }).click();
  await expect(screen.getByRole('list', { name: 'Runs measured from above' })).toContainText('Front roofline75 ft');

  // A gable edge: sloped, 6/12 adds 12%.
  await tapMap(page, -60, 60);
  await tapMap(page, 60, 60);
  await screen.getByRole('button', { name: 'Finish run' }).click();
  await screen.getByRole('button', { name: 'Garage' }).click();
  await screen.getByRole('group', { name: 'Edge' }).getByRole('button', { name: 'Sloped edge (gable)' }).click();
  await expect(screen.getByLabel('Length')).toHaveText('50 ft'); // 120 px ≈ 45 ft from above
  await screen.getByRole('button', { name: 'Save run' }).click();
  await expect(screen.getByLabel('Measured', { exact: true })).toHaveText('Total 125 ft');
  await screen.getByRole('button', { name: '← Photo' }).click();

  // Back on the photo, still measuring: draw along the same edge and pick it.
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  await page.mouse.click(img.x + img.width * 0.17, img.y + img.height * 0.43);
  await page.waitForTimeout(150);
  await page.mouse.click(img.x + img.width * 0.65, img.y + img.height * 0.43);
  const fromAbove = page.getByRole('group', { name: 'Measured from above' });
  await expect(fromAbove).toContainText('Front roofline 75 ft');
  await expect(fromAbove).toContainText('Garage 50 ft');
  await fromAbove.getByRole('button', { name: 'Front roofline 75 ft' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: /Scale set/ }).click();
  await expect(page.getByLabel('Measurements')).toContainText('Front roofline (from above) 75 ft');

  // It opens where it was, with its runs; a run can be deleted.
  await page.getByRole('button', { name: '🛰 Measure from above' }).click();
  await expect(screen.getByLabel('Street address')).toHaveCount(0);
  await screen.getByRole('list', { name: 'Runs measured from above' }).getByRole('button', { name: /Garage/ }).click();
  await screen.getByRole('button', { name: 'Delete run' }).click();
  await expect(screen.getByLabel('Measured', { exact: true })).toHaveText('Total 75 ft');
  await page.keyboard.press('Escape');
  await expect(screen).toHaveCount(0);
});

test('measure from above: "I\'m at the house" uses this device\'s location; nothing is looked up', async ({ page, context }) => {
  const asked = await offline(page);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 39.8, longitude: -85.9 });
  await sampleHouse(page);
  await page.getByLabel('Photo options').click();
  await page.getByRole('menuitem', { name: '🛰 Measure from above…' }).click();
  const screen = page.getByRole('dialog', { name: 'Measure from above' });
  await screen.getByRole('button', { name: "📍 I'm at the house" }).click();
  await expect(screen.getByLabel('Measured', { exact: true })).toHaveText('No runs yet');
  expect(asked).toEqual([]);
});

test('drawing helpers (follow and suggest edges) are off until turned on, and small', async ({ page }) => {
  await sampleHouse(page);
  await page.getByRole('button', { name: '✏️ Draw lights' }).click();
  await page.getByRole('button', { name: 'Draw C9 roofline run' }).click();
  const helpers = page.getByRole('group', { name: 'Drawing helpers' });
  await expect(helpers.getByRole('button', { name: 'Follow edges' })).toHaveAttribute('aria-pressed', 'false');
  await expect(helpers.getByRole('button', { name: 'Suggest edges' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.suggest-add')).toHaveCount(0);
  await helpers.getByRole('button', { name: 'Suggest edges' }).click();
  await expect(page.getByRole('button', { name: 'Add suggested edge 1', exact: true })).toBeVisible();
});
