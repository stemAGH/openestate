import { test, expect } from '@playwright/test';
import { version } from '../../web/package.json';
import { login } from '../fixtures/actions';
import { readFixture } from '../fixtures/state';

test.use({ locale: 'en-US', timezoneId: 'Asia/Kolkata' });

test('the desktop header shows ticking local time and Settings shows the build version', async ({ page }) => {
  await login(page, readFixture('mastersCrud'));

  const clock = page.getByRole('banner').locator('time');
  await page.clock.setFixedTime(new Date('2026-12-15T07:29:59Z'));
  await expect(clock).toHaveText('12:59:59 PM');
  await page.clock.setFixedTime(new Date('2026-12-15T07:30:00Z'));
  await expect(clock).toHaveText('1:00:00 PM');

  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'About OpenEstate' })).toBeVisible();
  await expect(page.getByText(`App version: ${version}`, { exact: true })).toBeVisible();
  await expect(clock).toHaveText('1:00:00 PM');
});

test('on narrow phones the clock and menu both fit and Settings remains reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await login(page, readFixture('mastersCrud'));

  const menu = page.getByRole('button', { name: 'Open menu' });
  const clock = page.getByRole('banner').locator('time');
  await expect(menu).toBeInViewport();
  await expect(clock).toBeInViewport({ ratio: 1 });
  const clockBox = (await clock.boundingBox())!;
  const menuBox = (await menu.boundingBox())!;
  expect(clockBox.x).toBeGreaterThan(menuBox.x + menuBox.width);
  expect(clockBox.x + clockBox.width).toBeLessThanOrEqual(320);

  await menu.click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByText(`App version: ${version}`, { exact: true })).toBeVisible();
});
