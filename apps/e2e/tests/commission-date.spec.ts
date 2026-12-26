import { test, expect } from '@playwright/test';
import { seedVisualFixture } from '../fixtures/visual';
import { login, controlAfterLabel } from '../fixtures/actions';
import { API_URL, DATABASE_URL_SYSTEM } from '../playwright.config';

test('broker payment defaults to the IST day and records the confirmed date', async ({ page, playwright }) => {
  const fixture = await seedVisualFixture(DATABASE_URL_SYSTEM);
  const api = await playwright.request.newContext({ baseURL: API_URL });
  const res = await api.post('/api/v1/auth/login', { data: { email: fixture.adminEmail, password: fixture.adminPassword } });
  expect(res.ok()).toBe(true);
  const csrf = (await api.storageState()).cookies.find((c) => c.name === 'openestate_csrf')!.value;
  const headers = { Authorization: `Bearer ${(await res.json()).accessToken}`, 'X-CSRF-Token': csrf };
  const call = async (method: 'get' | 'post', url: string, data?: unknown) => {
    const r = await api[method](`/api/v1${url}`, { headers, data });
    expect(r.ok(), `${method} ${url}: ${await r.text()}`).toBe(true);
    return r.json();
  };
  const brokerId = (await call('post', '/brokers', { name: 'Commission Broker', phone: '9811166601' })).id;
  const units = await call('get', `/projects/${fixture.projectId}/units?status=AVAILABLE&limit=10`);
  const gst = (await call('get', '/masters/gst-rates?limit=10')).data[0];
  const ap = await call('post', '/applicants', { name: 'Commission Buyer', primaryPhone: '9811166602' });
  const applicantId = ap.applicant?.id ?? ap.id;
  const costLines = [{ kind: 'BASE', label: 'Base', baseAmountPaise: '100000000', gstRateId: gst.id }];
  const quote = await call('post', '/bookings/quote', { unitId: units.data[0].id, costLines });
  const booked = await call('post', '/bookings/with-plan', {
    unitId: units.data[0].id, primaryApplicantId: applicantId, coApplicantIds: [], bookingDate: '2026-11-12', costLines,
    expectedAgreedPricePaise: quote.agreedPricePaise,
    plan: { mode: 'custom', name: 'Custom Plan', installments: [{ label: 'All', dueDate: '2027-03-31', amountPaise: quote.agreedPricePaise }] },
  });
  await call('post', `/brokers/${brokerId}/commission-rules`, { brokerId, commissionType: 'FLAT_PERCENT', flatPercent: 2 });
  await call('post', `/bookings/${booked.booking.id}/broker`, { brokerId });
  await call('post', `/bookings/${booked.booking.id}/commission/accrue`, {});
  const deniedLogin = await api.post('/api/v1/auth/login', { data: { email: fixture.roleUsers!.sales_executive, password: fixture.adminPassword } });
  expect(deniedLogin.ok()).toBe(true);
  const refused = await api.get('/api/v1/commission-payments/brokers', {
    headers: { Authorization: 'Bearer ' + (await deniedLogin.json()).accessToken },
  });
  expect(refused.status()).toBe(403);
  await api.dispose();

  await login(page, { ...fixture, adminEmail: fixture.roleUsers!.accounts });
  await page.clock.setFixedTime(new Date('2026-12-31T18:30:00Z'));
  await page.getByRole('button', { name: 'Brokers', exact: true }).click();
  const lookup = page.waitForResponse(r => r.url().endsWith('/commission-payments/brokers'));
  await page.getByRole('link', { name: 'Commission payments' }).click();
  expect(await (await lookup).json()).toEqual([{ id: brokerId, name: 'Commission Broker' }]);
  await page.getByRole('combobox', { name: 'Broker', exact: true }).selectOption(brokerId);
  await expect(page.getByText('Bank Details', { exact: true })).toHaveCount(0);
  await controlAfterLabel(page, 'Request payment (₹)').fill('100');
  await page.getByRole('button', { name: 'Request', exact: true }).click();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('button', { name: 'Pay', exact: true }).click();
  await expect(page.locator('input[type="date"]')).toHaveValue('2027-01-01');
  const [payment] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/pay') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Confirm', exact: true }).click(),
  ]);
  expect(payment.ok()).toBe(true);
  expect(payment.request().postDataJSON().paymentDate).toBe('2027-01-01');
  await expect(page.getByText('PAID', { exact: true })).toBeVisible();
});
