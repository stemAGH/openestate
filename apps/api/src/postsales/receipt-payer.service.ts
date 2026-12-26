import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient, runWithTenant, withTenantTx } from '@openestate/db';
import { maskPhone, normalizePhone } from '@openestate/shared';
import { TENANT_PRISMA } from '../database/database.module';

@Injectable()
export class ReceiptPayerService {
  constructor(@Inject(TENANT_PRISMA) private readonly tenantPrisma: PrismaClient) {}

  async searchPayers(companyId: string, search: string) {
    const digits = normalizePhone(search).replace(/\D/g, '');
    // Avoid revealing hidden digits via arbitrary phone substring searches.
    const phone = /^[+() .0-9-]+$/.test(search);
    if (phone && digits.length !== 4 && digits.length < 10) return [];
    const booking = { companyId, unit: { companyId } };
    return runWithTenant({ companyId }, () =>
      withTenantTx(this.tenantPrisma, companyId, async (tx) => {
        const payers = await tx.applicant.findMany({
          where: {
            companyId, mergedIntoId: null, primaryBookings: { some: booking },
            ...(phone
              ? { primaryPhoneNormalized: digits.length === 4 ? { endsWith: digits } : digits }
              : { name: { contains: search, mode: 'insensitive' } }),
          },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          take: 10,
          select: {
            id: true, name: true, primaryPhone: true,
            primaryBookings: {
              where: booking, orderBy: { bookingNumber: 'asc' },
              select: { id: true, bookingNumber: true, unit: { select: { number: true } } },
            },
          },
        });
        return payers.map(({ id, name, primaryPhone, primaryBookings }) => ({
          id, name, primaryPhone: maskPhone(primaryPhone), bookings: primaryBookings,
        }));
      }),
    );
  }
}
