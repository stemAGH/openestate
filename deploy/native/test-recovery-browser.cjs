// Launched only by test_recovery_console.py against its private test server.
const { chromium, expect } = require('../../apps/e2e/node_modules/@playwright/test');
const [, , host, action, width] = process.argv;

async function run() {
  expect(host).toMatch(/^127\.0\.0\.1:\d+$/);
  const browser = await chromium.launch();
  try {
    const phone = Number(width) < 500;
    const page = await browser.newPage({
      viewport: { width: Number(width), height: 844 }, isMobile: phone, hasTouch: phone,
    });
    await page.goto('http://' + host);
    const status = page.getByRole('status');
    await page.fill('#code', 'ordinary-login');
    await page.click('#open');
    await expect(status).toContainText('Invalid');
    await expect(page.locator('#controls')).toBeHidden();
    await page.fill('#code', 'disposable-test-only');
    await page.click('#open');
    await expect(status).toContainText('Connected');
    if (action === 'backup') {
      await page.click('#backup');
      await expect(status).toContainText('Created and checked');
    } else {
      await page.click('#review');
      await page.fill('#phrase', 'RESTORE');
      await expect(page.locator('#restore')).toBeDisabled();
      await page.click('#cancel');
      await page.click('#review');
      await expect(page.locator('#phrase')).toHaveValue('');
      await expect(page.locator('#confirm')).toContainText('every company');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.fill('#phrase', await page.innerText('#expected'));
      await page.click('#restore');
      await expect(status).toContainText('Pre-restore backup', { timeout: 15000 });
    }
    await page.click('#close');
    await expect(page.locator('#controls')).toBeHidden();
    console.log(action, width, 'passed');
  } finally {
    await browser.close();
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
