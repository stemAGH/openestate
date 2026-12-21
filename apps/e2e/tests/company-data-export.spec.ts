import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { login } from '../fixtures/actions';
import { readFixture } from '../fixtures/state';

test('an admin downloads the company CSV ZIP from the Admin screen', async ({ page }) => {
  await login(page, readFixture('mastersCrud'));
  await page.goto('/admin/data-export');
  await expect(page.getByRole('heading', { name: 'Export Company Data' })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download CSV ZIP' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('openestate-company-data.zip');
  expect(await download.failure()).toBeNull();
  expect((await readFile(await download.path())).subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 3, 4]));
  await expect(page.getByRole('status')).toContainText('started downloading');
});
