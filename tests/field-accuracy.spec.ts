import { test, expect } from '@playwright/test';
import { newDisplay, setText, itemAction, menuItem } from './helpers';

test('a personal first photo leaves the demo in its own plan', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button',{name:'Photo', exact:true}).click();
  await page.getByLabel('Photo file').setInputFiles('public/sample-house.svg');
  await expect(page.getByRole('tab',{name:'Front of house'})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Install',exact:true}).click();
  await expect(page.locator('.it-total')).toHaveText('0 of 1 up');
  await expect(page.getByLabel('Current plan')).toContainText('(example)');
});

test('disconnecting a checked cord reopens the branch', async ({ page }) => {
  await page.goto('./');
  await newDisplay(page);
  await setText(page,'O01 Garage outlet [installed]\n  C01 Black cord 20ft [installed]\n    L01 Front C9 stringer 30ft [verified]\n');
  await page.locator('.react-flow__node[aria-label^="C01"]').click();
  await itemAction(page,'C01','Unplug');
  await page.getByRole('button',{name:'Install',exact:true}).click();
  await expect(page.locator('.it-total')).toHaveText('1 of 3 up');
});

test('doubling a run shows only the additional material as outstanding',async ({page})=>{
  await page.goto('./');
  await newDisplay(page);
  const text='O01 Garage outlet\n  L01 Front C9 stringer 60ft\n';
  await setText(page,text);
  await menuItem(page,'Shopping list…');
  const dialog=page.getByRole('dialog');
  const price=page.getByLabel(/^Price per .*C9 stringer/);
  await price.fill('1');
  await price.blur();
  await page.getByLabel(/^Bought: C9 stringer/).check();
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await setText(page,text.replace('60ft','120ft'));
  await menuItem(page,'Shopping list…');
  await expect(dialog).toContainText('bought $66.00 · left to buy $66.00');
  await expect(page.getByLabel(/^Bought: C9 stringer/)).not.toBeChecked();
});
