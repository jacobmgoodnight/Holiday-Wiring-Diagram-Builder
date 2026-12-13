import { type Locator, type Page, expect, test } from '@playwright/test';
import { newDisplay, photoAdd } from './helpers';

/**
 * Measure from above, offline: drawn tiles stand in for the aerial photos, and a fixed answer for
 * the address lookup puts the house in a field (39.8, -85.9), not anyone's house.
 */
const TILE = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#8a9a7b"/><path d="M0 0H256V256" fill="none" stroke="#e8e2cf" stroke-width="2"/></svg>`;
const FOUND = { result: { addressMatches: [{ matchedAddress: '1 TEST RD, ANYTOWN, IN, 46000', coordinates: { x: -85.9, y: 39.8 }, addressComponents: { state: 'IN' } }] } };

/** How old each set's photo of the spot is: the State's from 2022, Esri's from July 2025, no county 2024 photo. */
const STATE = { features: [{ attributes: { Name: 'in2022_02651627_06' } }] };
const ESRI_SERVICES = { services: [{ name: 'World_Imagery_Metadata_2026_r05', type: 'MapServer' }, { name: 'World_Imagery_Metadata_2026_r11', type: 'MapServer' }] };
const ESRI_DATE = { results: [{ layerName: '30cm Resolution Metadata', attributes: { SRC_DATE: '20250729', SRC_RES: '0.34', NICE_DESC: 'Vantor' } }] };

/** The State's and USGS's servers let a page read their pictures (a view from above as a photo, D90). */
const CORS = { 'Access-Control-Allow-Origin': '*' };

/** The photo's box once it stops moving (it re-fits when panels open or close). */
async function stableBox(img: Locator) {
  let last = '';
  for (let i = 0; i < 20; i++) {
    const box = (await img.boundingBox())!;
    if (JSON.stringify(box) === last) return box;
    last = JSON.stringify(box);
    await img.page().waitForTimeout(60);
  }
  return (await img.boundingBox())!;
}

async function offline(page: Page) {
  const asked: string[] = [];
  // The photos' age is judged against today: keep "today" fixed so the test reads the same next year.
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00'));
  await page.route('https://di-ingov.img.arcgis.com/**', (r) => {
    const url = r.request().url();
    if (url.includes('/query?')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(url.includes('County_Collect') ? { features: [] } : STATE) });
    return r.fulfill({ contentType: 'image/svg+xml', body: TILE, headers: CORS });
  });
  await page.route('https://basemap.nationalmap.gov/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: TILE, headers: CORS }));
  await page.route('https://server.arcgisonline.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: TILE }));
  await page.route('https://metadata.maptiles.arcgis.com/**', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(r.request().url().includes('/identify?') ? ESRI_DATE : ESRI_SERVICES) }),
  );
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
  await page.getByRole('button', { name: /Google Maps/ }).click();
  await page.getByRole('button', { name: '🛰 Or measure on aerial photos in the app' }).click();
  const screen = page.getByRole('dialog', { name: 'Measure from above' });
  await screen.getByLabel('Street address').fill('1 Test Rd, Anytown, IN 46000');
  await screen.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(screen.getByLabel('Measured', { exact: true })).toHaveText('No runs yet');
  expect(asked).toEqual(['1 Test Rd, Anytown, IN 46000']); // only the address goes out
  // Google Maps is one tap away here too: satellite view on the spot this map shows.
  const maps = screen.getByRole('link', { name: '🗺 Google Maps ↗' });
  await expect(maps).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/@\?api=1&map_action=map&basemap=satellite&center=-?\d+\.\d{6},-?\d+\.\d{6}&zoom=20$/);
  await expect(maps).toHaveAttribute('target', '_blank');
  await expect(screen.getByText('Measured in Google Maps or with a tape? Add it here')).toBeVisible();
  // The newest photo of the spot is picked: Esri's July 2025 one, not the State's 2022 one.
  const photos = screen.getByLabel('Aerial photos');
  await expect(photos).toHaveValue('esri');
  await expect(photos.locator('option')).toHaveText(['Esri · July 2025 · about 1 ft', 'Indiana · 2022 · 3 to 6 inch', 'USGS · older · rough']);
  await expect(screen.getByText('Imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community · photo July 2025')).toBeVisible();
  await expect(screen.getByRole('status').filter({ hasText: 'A house built since' })).toHaveCount(0);
  // An older photo says so, and what to do instead.
  await photos.selectOption('in');
  await expect(screen.getByRole('status').filter({ hasText: 'This photo is from 2022. A house built since then' })).toBeVisible();
  await photos.selectOption('esri');
  // Esri's satellite photo opens one step out (zoom 19), where it is sharp; one step in for the test's numbers.
  await screen.getByRole('button', { name: 'Zoom in' }).click();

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
  const fromAbove = page.getByRole('group', { name: 'Measured lengths' });
  await expect(fromAbove).toContainText('Front roofline 75 ft');
  await expect(fromAbove).toContainText('Garage 50 ft');
  await fromAbove.getByRole('button', { name: 'Front roofline 75 ft' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: /Scale set/ }).click();
  await expect(page.getByLabel('Measurements')).toContainText('Front roofline (from above) 75 ft');
  await page.locator('.photo-banner').getByRole('button', { name: 'Cancel' }).click();

  // It opens where it was, with its runs; a run can be deleted.
  await page.getByLabel('Photo options').click();
  await page.getByRole('menuitem', { name: '🛰 Measure from above…' }).click();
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
  await photoAdd(page, '✏️ Draw lights');
  await page.getByRole('button', { name: 'Draw C9 stringer' }).click();
  const helpers = page.getByRole('group', { name: 'Drawing helpers' });
  await expect(helpers.getByRole('button', { name: 'Follow edges' })).toHaveAttribute('aria-pressed', 'false');
  await expect(helpers.getByRole('button', { name: 'Suggest edges' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.suggest-add')).toHaveCount(0);
  await helpers.getByRole('button', { name: 'Suggest edges' }).click();
  await expect(page.getByRole('button', { name: 'Add suggested edge 1', exact: true })).toBeVisible();
});

test('lengths from Google Maps: open it at the house, type what you measured, and use it as the photo scale', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await sampleHouse(page);
  await page.getByRole('button', { name: /Measure|Scale set/ }).first().click();
  await page.getByRole('button', { name: /Google Maps/ }).click();
  const panel = page.getByRole('group', { name: 'Lengths from Google Maps' });
  const link = panel.getByRole('link', { name: 'Open Google Maps ↗' });
  await expect(link).toHaveAttribute('href', 'https://www.google.com/maps/@?api=1&map_action=map&basemap=satellite');
  await expect(link).toHaveAttribute('target', '_blank');
  await panel.getByLabel('What you measured').fill('Front eave');
  // Copied from Google Maps' Measure distance, then one tap: the length lands in the feet box.
  await page.evaluate(() => navigator.clipboard.writeText('Total distance: 42.30 ft (12.89 m)'));
  await panel.getByRole('button', { name: '📋 Paste' }).click();
  await expect(panel.getByLabel('Its length in feet')).toHaveValue('42.3');
  await panel.getByRole('button', { name: 'Add' }).click();
  await expect(panel.getByLabel('Lengths you added')).toContainText('Front eave 42.3 ft');

  // Draw along the same edge on the photo and pick it.
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  await page.mouse.click(img.x + img.width * 0.17, img.y + img.height * 0.43);
  await page.waitForTimeout(150);
  await page.mouse.click(img.x + img.width * 0.65, img.y + img.height * 0.43);
  await page.getByRole('group', { name: 'Measured lengths' }).getByRole('button', { name: 'Front eave 42.3 ft' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: /Scale set/ }).click();
  await expect(page.getByLabel('Measurements')).toContainText('Front eave (Google Maps) 42.3 ft');
  // It is kept with the plan, and can be removed.
  await page.getByRole('button', { name: /Google Maps/ }).click();
  await panel.getByRole('button', { name: 'Remove Front eave' }).click();
  await expect(panel.getByLabel('Lengths you added')).toHaveCount(0);
});

test('lengths from Google Maps: pasting the measurement text anywhere in the form keeps just the feet', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await sampleHouse(page);
  await page.getByRole('button', { name: /Measure|Scale set/ }).first().click();
  await page.getByRole('button', { name: /Google Maps/ }).click();
  const panel = page.getByRole('group', { name: 'Lengths from Google Maps' });
  await page.evaluate(() => navigator.clipboard.writeText('Total distance: 12.89 m (42.30 ft)'));
  await panel.getByLabel('What you measured').click();
  await page.keyboard.press('ControlOrMeta+V');
  await expect(panel.getByLabel('What you measured')).toHaveValue('');
  await expect(panel.getByLabel('Its length in feet')).toHaveValue('42.3');
  await page.evaluate(() => navigator.clipboard.writeText('Front eave'));
  await panel.getByRole('button', { name: '📋 Paste' }).click();
  await expect(panel.getByRole('status')).toContainText('No length on the clipboard');
});

test('measure from above: add a length measured another way (a taped garage door); the photo offers it, and so does the Google Maps panel', async ({ page }) => {
  await offline(page);
  await sampleHouse(page);
  await page.getByLabel('Photo options').click();
  await page.getByRole('menuitem', { name: '🛰 Measure from above…' }).click();
  const screen = page.getByRole('dialog', { name: 'Measure from above' });
  await screen.getByRole('button', { name: 'Move the map myself' }).click();
  await screen.getByText('Measured in Google Maps or with a tape? Add it here').click();
  const typed = screen.getByRole('group', { name: 'Lengths you measured yourself' });
  await typed.getByRole('group', { name: 'Quick names' }).getByRole('button', { name: 'Garage door' }).click();
  await typed.getByLabel('Its length in feet').fill('16');
  await typed.getByRole('button', { name: 'Add' }).click();
  await expect(typed.getByLabel('Lengths you added')).toContainText('Garage door 16 ft');
  await screen.getByRole('button', { name: '← Photo' }).click();

  await page.getByRole('button', { name: /Measure|Scale set/ }).first().click();
  const img = (await page.locator('.photo-stage img').boundingBox())!;
  await page.mouse.click(img.x + (img.width * 1040) / 1600, img.y + (img.height * 760) / 1000);
  await page.waitForTimeout(150);
  await page.mouse.click(img.x + (img.width * 1340) / 1600, img.y + (img.height * 760) / 1000);
  await page.getByRole('group', { name: 'Measured lengths' }).getByRole('button', { name: 'Garage door 16 ft' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: /Scale set/ }).click();
  await expect(page.getByLabel('Measurements')).toContainText('Garage door (measured) 16 ft');
  // One list: the Google Maps panel shows it too.
  await page.getByRole('button', { name: /Google Maps/ }).click();
  await expect(page.getByRole('group', { name: 'Lengths from Google Maps' }).getByLabel('Lengths you added')).toContainText('Garage door 16 ft');
});

test('measure from above: a big property can use the view from above as a photo, to scale (D90)', async ({ page }) => {
  await offline(page);
  await sampleHouse(page);
  await page.getByLabel('Photo options').click();
  await page.getByRole('menuitem', { name: /Measure from above/ }).click();
  const screen = page.getByRole('dialog', { name: 'Measure from above' });
  await screen.getByLabel('Street address').fill('1 Test Rd, Anytown, IN 46000');
  await screen.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(screen.getByLabel('Aerial photos')).toHaveValue('esri');
  // Tucked away, for the largest properties only.
  const use = screen.getByRole('button', { name: '📸 Use this view as a photo' });
  await expect(use).toHaveCount(0);
  await screen.getByText('Big property? Use this view as a photo').click();
  // Esri's photos may be traced, not kept: it offers the State's instead.
  await expect(screen.getByText("Esri's photos can be measured on, not kept in a plan.")).toBeVisible();
  await expect(use).toHaveCount(0);
  await screen.getByRole('button', { name: "Use Indiana's photo" }).click();
  await expect(screen.getByLabel('Aerial photos')).toHaveValue('in');
  // What the map shows (zoom 19 here, where Esri's photo is sharp) is what the photo covers.
  const mapWidth = (await screen.locator('.aerial-map').boundingBox())!.width;
  await use.click();

  // Back on the photos: a new one, "From above", with its scale already set.
  await expect(screen).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'From above' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Added "From above": a photo from straight above, to scale.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Scale set/ })).toBeVisible();
  const img = page.locator('.photo-stage img');
  const size = await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]);
  expect(Math.max(...size)).toBeGreaterThan(300);
  expect(Math.max(...size)).toBeLessThanOrEqual(2048);

  // A run drawn across it has a length in feet, from the map's scale.
  await photoAdd(page, '✏️ Draw lights');
  await page.getByRole('button', { name: 'Draw C9 stringer' }).click();
  // On a phone the photo re-fits as the drawing bar comes and goes: click where it is now.
  for (const fx of [0.1, 0.9]) {
    const box = await stableBox(img);
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * 0.5);
  }
  await page.getByRole('button', { name: 'Done' }).click();
  const ft = ((0.8 * mapWidth * 156_543.033_92 * Math.cos((39.8 * Math.PI) / 180)) / 2 ** 19) * 3.280_84;
  const label = page.locator('.photo-stage').getByText(/L01 · ~\d+ ft/);
  await expect(label).toBeVisible();
  const shown = Number(/~(\d+) ft/.exec((await label.textContent())!)![1]);
  expect(Math.abs(shown - ft) / ft).toBeLessThan(0.03);
});


test('measure from above: with a mouse, only a held main button moves the map (D105)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a mouse on a computer');
  await offline(page);
  await sampleHouse(page);
  await page.getByRole('button', { name: /Measure|Scale set/ }).first().click();
  await page.getByRole('button', { name: /Google Maps/ }).click();
  await page.getByRole('button', { name: '🛰 Or measure on aerial photos in the app' }).click();
  const screen = page.getByRole('dialog', { name: 'Measure from above' });
  await screen.getByLabel('Street address').fill('1 Test Rd, Anytown, IN 46000');
  await screen.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(screen.getByLabel('Measured', { exact: true })).toHaveText('No runs yet');
  // The Google Maps link follows the spot the map shows.
  const maps = screen.getByRole('link', { name: '🗺 Google Maps ↗' });
  const spot = () => maps.getAttribute('href');
  const b = (await page.locator('.aerial-map').boundingBox())!;
  const [x, y] = [b.x + b.width / 2, b.y + 160];
  await page.mouse.move(x, y);
  const before = await spot();

  await page.mouse.down({ button: 'right' });
  await page.mouse.move(x + 80, y + 20, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(x - 80, y, { steps: 5 });
  await page.mouse.up({ button: 'middle' });
  expect(await spot()).toBe(before);

  // A press whose release went missing: the next move with no button held ends it.
  await page.locator('.aerial-map').dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: y, isPrimary: true });
  await page.mouse.move(x + 120, y + 40, { steps: 5 });
  expect(await spot()).toBe(before);

  // The main button still drags it.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 120, y - 30, { steps: 6 });
  await page.mouse.up();
  await expect.poll(spot).not.toBe(before);
});
