import { test, expect, type Locator } from '@playwright/test';
import { login } from '../fixtures/actions';
import { readFixture } from '../fixtures/state';
import { PORTAL_URL } from '../playwright.config';

async function expectCredit(link: Locator) {
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', 'https://www.stemagh.com/');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(link).toHaveAttribute('referrerpolicy', 'no-referrer');
}

test('staff sign-in and mobile menu credit the creator without leaving the app', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await expectCredit(page.getByRole('link', { name: 'Made by StemAGH', exact: true }));
  await login(page, readFixture('mastersCrud'), { navigate: false });
  await page.getByRole('button', { name: 'Open menu' }).click();
  const credit = page.getByRole('link', { name: 'Made by StemAGH', exact: true });
  await expectCredit(credit);
  await expect(credit).toBeInViewport();
  // Intercept only the new tab; the test never contacts the external website.
  await page.context().route('https://www.stemagh.com/', (route) => {
    expect(route.request().headers()['referer']).toBeUndefined();
    return route.fulfill({ contentType: 'text/html', body: '<title>StemAGH</title>' });
  });
  const popupPromise = page.waitForEvent('popup');
  await credit.click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL('https://www.stemagh.com/');
  await expect(page).toHaveURL(/\/$/);
  await popup.close();
});

test('customer portal credits the creator on login and signed-in pages', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${PORTAL_URL}/portal/login`);
  await expectCredit(page.getByRole('link', { name: 'Made by StemAGH', exact: true }));
  const fixture = readFixture('portalScreens');
  await page.locator('#identifier').fill(fixture.portalIdentifier!);
  await page.locator('#password').fill(fixture.portalPassword!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/portal\/profile$/);
  const credit = page.getByRole('link', { name: 'Made by StemAGH', exact: true });
  await expectCredit(credit);
  await credit.scrollIntoViewIfNeeded();
  await expect(credit).toBeInViewport();
  await page.getByRole('link', { name: /Security/ }).click();
  await expectCredit(credit);
});
