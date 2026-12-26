import { Controller, Get, Inject, Injectable, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { PrismaClient, runWithTenant, withTenantTx } from '@openestate/db';
import { BOOKING_STATUS, PERMISSIONS, type JwtPayload } from '@openestate/shared';
import { RequirePermissions } from '../auth/guards/permissions.guard';
import { TENANT_PRISMA } from '../database/database.module';
import { TeamScopeService } from '../team-scope/team-scope.service';

class BookingListQuery extends createZodDto(z.object({
  status: z.nativeEnum(BOOKING_STATUS).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
}).strict()) {}

@Injectable()
export class BookingListService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: PrismaClient,
    private readonly team: TeamScopeService,
  ) {}

  async list(user: JwtPayload, { status, page }: BookingListQuery) {
    const { companyId } = user;
    const creators = await this.team.getVisibleUserIds(companyId, user.sub, user.permissions);
    return runWithTenant({ companyId }, () =>
      withTenantTx(this.prisma, companyId, async tx => {
        const rows = await tx.booking.findMany({
          where: { companyId, status, unit: { companyId }, ...(creators ? { createdById: { in: creators } } : {}) },
          select: { id: true, bookingNumber: true, bookingDate: true, status: true, unit: { select: { number: true } } },
          orderBy: [{ bookingDate: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * 25, take: 26,
        });
        return { data: rows.slice(0, 25), hasMore: rows.length > 25 };
      }),
    );
  }
}

@ApiTags('Bookings')
@Controller('bookings')
export class BookingListController {
  constructor(private readonly bookings: BookingListService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.POSTSALES_BOOKING_READ)
  @ApiOperation({ summary: 'List bookings created by visible team members' })
  list(@Query() query: BookingListQuery, @Req() req: Request) {
    return this.bookings.list(req.user as JwtPayload, query);
  }
}
