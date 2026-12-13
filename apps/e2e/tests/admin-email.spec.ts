import { test, expect } from '@playwright/test';
import { createSystemPrismaClient } from '@openestate/db';
import { API_URL, DATABASE_URL_SYSTEM, EMAIL_OWNER_ID } from '../playwright.config';
import { login } from '../fixtures/actions';
import { readFixture } from '../fixtures/state';
import { currentTotpCode } from '../fixtures/totp';

test('private admin changes their login on desktop and phone without changing identity', async ({ page, request }) => {
  test.setTimeout(60000);
  const db = createSystemPrismaClient(DATABASE_URL_SYSTEM);
  const owner = readFixture('loginEmail');
  const other = readFixture('mastersCrud');
  const signIn = async (email: string) => request.post(API_URL + '/api/v1/auth/login', {
    data: { email, password: owner.adminPassword },
  });
  const snapshot = () => db.user.findUniqueOrThrow({
    where: { id: EMAIL_OWNER_ID }, select: { id: true, companyId: true, roleId: true, email: true, passwordHash: true },
  });
  try {
    const before = await snapshot();
    const original = await signIn(owner.adminEmail);
    const token = (await original.json()).accessToken;
    await login(page, owner);
    await page.goto('/admin/users/' + EMAIL_OWNER_ID);
    await page.getByRole('link', { name: 'Change login email in Security' }).click();
    const change = async (email: string, password: string, code?: string) => {
      await page.getByLabel('New login email').fill(email);
      await page.getByLabel('Repeat login email').fill(email);
      await page.getByLabel('Verify current password').fill(password);
      if (code) await page.getByLabel('Authenticator code').fill(code);
      await page.getByRole('button', { name: 'Change email and sign out' }).click();
    };
    const first = 'first-' + owner.adminEmail;
    await change(first, 'wrong');
    await expect(page.getByRole('alert')).toContainText('incorrect');
    await change(other.adminEmail.toUpperCase(), owner.adminPassword);
    await expect(page.getByRole('alert')).toContainText('different login email');
    await change(first, owner.adminPassword);
    await expect(page).toHaveURL(/\/login$/);
    expect((await signIn(owner.adminEmail)).status()).toBe(401);
    expect((await request.get(API_URL + '/api/v1/auth/me', {
      headers: { Authorization: 'Bearer ' + token },
    })).status()).toBe(401);
    expect(await snapshot()).toEqual({ ...before, email: first });

    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, { ...owner, adminEmail: first });
    await page.goto('/settings');
    const setup = page.waitForResponse(r => r.url().endsWith('/auth/totp/setup'));
    await page.getByRole('button', { name: 'Enable 2FA' }).click();
    const { secret } = await (await setup).json();
    await page.locator('input[inputmode="numeric"]').fill(currentTotpCode(secret));
    await page.getByRole('button', { name: 'Confirm' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByLabel('Authenticator code')).toBeVisible();
    const second = 'second-' + owner.adminEmail;
    const invalid = currentTotpCode(secret) === '000000' ? '000001' : '000000';
    await change(second, owner.adminPassword, invalid);
    await expect(page.getByRole('alert')).toContainText('valid authenticator code');
    await change(second, owner.adminPassword, currentTotpCode(secret));
    await expect(page).toHaveURL(/\/login$/);
    expect(await snapshot()).toEqual({ ...before, email: second });
    expect((await signIn(first)).status()).toBe(401);
    expect((await (await signIn(second)).json()).requiresTwoFactor).toBe(true);
  } finally {
    await db.$disconnect();
  }
});

test('a different company super admin cannot enable email changes', async ({ page, request }) => {
  const other = readFixture('mastersCrud');
  await login(page, other);
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: 'Enable 2FA' })).toBeVisible();
  await expect(page.getByLabel('New login email')).toHaveCount(0);
  const res = await request.post(API_URL + '/api/v1/auth/login', {
    data: { email: other.adminEmail, password: other.adminPassword },
  });
  const csrf = (await request.storageState()).cookies.find(c => c.name === 'openestate_csrf')!.value;
  const response = await request.post(API_URL + '/api/v1/auth/change-login-email', {
    headers: { Authorization: 'Bearer ' + (await res.json()).accessToken, 'X-CSRF-Token': csrf },
    data: { email: 'other@example.test', currentPassword: other.adminPassword },
  });
  expect(response.status()).toBe(403);
  expect((await response.json()).message).toContain('disabled');
});
