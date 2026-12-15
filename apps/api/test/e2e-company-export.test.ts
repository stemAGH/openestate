import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import request from 'supertest';
import JSZip from 'jszip';
import type { IncomingMessage } from 'node:http';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { ZodValidationPipe } from 'nestjs-zod';
import * as argon2 from '@node-rs/argon2';
import { PERMISSIONS, SYSTEM_CLOCK } from '@openestate/shared';
import { makeClients, seedCompany, cleanupCompany, makeApplicant, makeUnit, buildServices, type CompanyFixture } from './helpers/postsales-harness';

const APP_URL = process.env.DATABASE_URL_TEST;
const SYSTEM_URL = process.env.DATABASE_URL_TEST_SYSTEM;
const describeIf = APP_URL && SYSTEM_URL ? describe : describe.skip;

const STAFF_PASSWORD = 'StaffPass123';
const TAG = Date.now();

process.env.THROTTLE_TEST_KEY_PREFIX = `e2e-company-export-${process.pid}-${Date.now()}-`;

async function bootstrapApp(): Promise<INestApplication> {
  process.env.DATABASE_URL = APP_URL;
  process.env.DATABASE_URL_SYSTEM = SYSTEM_URL;
  process.env.REDIS_URL = process.env.REDIS_TEST_URL ?? 'redis://localhost:6379';
  process.env.JWT_ACCESS_SECRET ??= 'e2e-test-access-secret-0123456789';
  process.env.JWT_REFRESH_SECRET ??= 'e2e-test-refresh-secret-0123456789';
  process.env.PAN_ENCRYPTION_KEY ??= 'a1b2c3d4'.repeat(8);
  process.env.TOTP_ENCRYPTION_KEY ??= 'e5f6a7b8'.repeat(8);
  process.env.PLUGIN_SECRET_ENCRYPTION_KEYS ??= `1:${'c9d8e7f6'.repeat(8)}`;
  process.env.CORS_ALLOWLIST ??= 'http://localhost:5174';
  process.env.SWAGGER_ENABLED = 'false';

  const require = createRequire(import.meta.url);
  const { AppModule } = require('../dist/app.module');

  const nestApp = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  nestApp.use(helmet());
  nestApp.use(cookieParser());
  nestApp.setGlobalPrefix('api/v1');
  nestApp.useGlobalPipes(new ZodValidationPipe());
  await nestApp.init();
  return nestApp;
}

function binary(res: IncomingMessage, done: (err: Error | null, body?: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
  res.on('error', done);
}

describeIf('company CSV ZIP through real HTTP guards and tenant RLS', () => {
  let app: INestApplication;
  const { tenantPrisma, systemPrisma } = makeClients();
  const fixtures: CompanyFixture[] = [];
  let bookingId: string;
  let customerId: string;
  let customerPhone: string;
  const customPhone = '020 7946 0123';
  const adminEmail = `export-${TAG}@example.test`;
  const narrowEmail = `reporter-${TAG}@example.test`;
  const fixtureA = () => fixtures[0];
  const fixtureB = () => fixtures[1];

  async function seedLogin(email: string, keys: string[]) {
    const permissions = await Promise.all(keys.map((key) =>
      systemPrisma.permission.upsert({ where: { key }, update: {}, create: { key } }),
    ));
    const role = await systemPrisma.role.create({
      data: {
        companyId: fixtureA().companyId, name: email, slug: email.split('@')[0],
        permissions: { create: permissions.map(({ id }) => ({ permissionId: id })) },
      },
    });
    await systemPrisma.user.create({ data: {
      companyId: fixtureA().companyId, email, name: email, roleId: role.id,
      passwordHash: await argon2.hash(STAFF_PASSWORD), forcePasswordChange: false,
    } });
  }

  beforeAll(async () => {
    app = await bootstrapApp();
    fixtures.push(await seedCompany(systemPrisma), await seedCompany(systemPrisma));
    await seedLogin(adminEmail, [PERMISSIONS.ADMIN_COMPANY_EXPORT, PERMISSIONS.ADMIN_TEAM_SCOPE_ALL]);
    await seedLogin(narrowEmail, [PERMISSIONS.PRESALES_REPORT_EXPORT]);
    customerId = await makeApplicant(systemPrisma, fixtureA().companyId);
    ({ primaryPhone: customerPhone } = await systemPrisma.applicant.findUniqueOrThrow({
      where: { id: customerId },
      select: { primaryPhone: true },
    }));
    await systemPrisma.customFieldDefinition.create({ data: {
      companyId: fixtureA().companyId, entityType: 'APPLICANT', key: 'secondary', label: 'Backup', fieldType: 'PHONE',
      isActive: false,
    } });
    await systemPrisma.applicant.update({ where: { id: customerId }, data: {
      customFields: { secondary: customPhone, plot_reference: 1234567890 },
    } });
    const unitId = await makeUnit(systemPrisma, fixtureA());
    const svc = buildServices(tenantPrisma, systemPrisma, SYSTEM_CLOCK);
    const booking = await svc.bookings.createBooking(fixtureA().companyId, {
      unitId, primaryApplicantId: customerId, coApplicantIds: [],
      bookingDate: new Date('2026-06-01'),
      costLines: [{ kind: 'BASE', label: 'Test price', baseAmountPaise: 30000000n, gstRateId: fixtureA().defaultGstRateId }],
    }, fixtureA().userId);
    bookingId = booking.id;
    await systemPrisma.project.update({ where: { id: fixtureA().projectId }, data: { isActive: false } });
  }, 40_000);

  afterAll(async () => {
    await app?.close();
    for (const fixture of fixtures) await cleanupCompany(systemPrisma, fixture.companyId);
    await tenantPrisma.$disconnect();
    await systemPrisma.$disconnect();
  }, 30_000);

  async function token(email: string) {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password: STAFF_PASSWORD }).expect(200);
    return 'Bearer ' + res.body.accessToken;
  }

  it('rejects unauthenticated requests and report-only staff', async () => {
    await request(app.getHttpServer()).get('/api/v1/company/export').expect(401);
    await request(app.getHttpServer()).get('/api/v1/company/export')
      .set('Authorization', await token(narrowEmail)).expect(403);
  });

  it('exports linked and inactive records only for the signed-in company, and audits the download', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/company/export')
      .set('Authorization', await token(adminEmail)).buffer(true).parse(binary)
      .expect('Content-Type', /application\/zip/)
      .expect('Cache-Control', 'private, no-store').expect(200);
    const zip = await JSZip.loadAsync(res.body, { checkCRC32: true });
    const read = (name: string) => zip.file(name)!.async('string');
    const manifest = JSON.parse(await read('manifest.json'));
    expect(manifest.companyId).toBe(fixtureA().companyId);
    expect(manifest.contactPhonesMasked).toBe(true);
    expect(await read('applicant.csv')).not.toContain(customerPhone);
    expect(await read('applicant.csv')).toContain(`••••••${customerPhone.slice(-4)}`);
    expect(await read('applicant.csv')).not.toContain(customPhone);
    expect(await read('applicant.csv')).toContain('••••••0123');
    expect(await read('applicant.csv')).toContain('1234567890');
    expect(manifest.files.find((file: { file: string }) => file.file === 'booking.csv').rows).toBe(1);
    expect(await read('booking.csv')).toContain(bookingId);
    expect(await read('booking.csv')).toContain(customerId);
    expect(await read('applicant.csv')).toContain(customerId);
    expect(await read('booking-cost-line.csv')).toContain('30000000');
    expect(await read('project.csv')).toContain(fixtureA().projectId);
    expect(await read('project.csv')).toContain('"false"');
    const allCsv = (await Promise.all(manifest.files.map((file: { file: string }) => read(file.file)))).join('\n');
    expect(allCsv).not.toContain(fixtureB().companyId);
    expect(allCsv).not.toContain(fixtureB().projectId);
    expect(allCsv).not.toMatch(/\$argon2|panCiphertext|passwordHash/);
    expect(await systemPrisma.auditLog.count({
      where: { companyId: fixtureA().companyId, entityType: 'CompanyDataExport', action: 'EXPORT', user: { email: adminEmail } },
    })).toBe(1);
  });
  it('an export with explicit phone permission keeps the original number', async () => {
    const auth = await token(adminEmail);
    await systemPrisma.user.updateMany({
      where: { companyId: fixtureA().companyId, email: adminEmail },
      data: { revealContactPhones: true },
    });
    const res = await request(app.getHttpServer()).get('/api/v1/company/export')
      .set('Authorization', auth).buffer(true).parse(binary).expect(200);
    const zip = await JSZip.loadAsync(res.body);
    expect(JSON.parse(await zip.file('manifest.json')!.async('string')).contactPhonesMasked).toBe(false);
    expect(await zip.file('applicant.csv')!.async('string')).toContain(customerPhone);
    expect(await zip.file('applicant.csv')!.async('string')).toContain(customPhone);
  });

});
