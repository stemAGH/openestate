import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { PrismaClient } from '@openestate/db';
import { isContactPhoneField, PERMISSIONS, type JwtPayload } from '@openestate/shared';
import type { Request, Response } from 'express';
import { SYSTEM_PRISMA } from '../../database/database.module';

export function hasDefaultPhoneAccess(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.ADMIN_USER_UPDATE)
    && permissions.includes(PERMISSIONS.ADMIN_TEAM_SCOPE_ALL);
}

export async function loadContactPhoneFieldKeys(prisma: PrismaClient, companyId: string): Promise<string[]> {
  const definitions = await prisma.customFieldDefinition.findMany({
    where: { companyId, fieldType: { in: ['PHONE', 'TEXT', 'NUMBER'] } },
    select: { key: true, fieldType: true, label: true },
  });
  return [...new Set(definitions.filter(isContactPhoneField).map((definition) => definition.key))];
}

/** Resolve against the current account, not a potentially stale JWT claim.
 * Grants never expand the caller's existing record or company scope. */
@Injectable()
export class ContactPhoneAccessGuard implements CanActivate {
  constructor(@Inject(SYSTEM_PRISMA) private readonly prisma: PrismaClient) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const user = http.getRequest<Request>().user as JwtPayload | undefined;
    if (user?.surface !== 'staff') return true;

    const account = await this.prisma.user.findFirst({
      where: { id: user.sub, companyId: user.companyId, isActive: true, applicantId: null, brokerId: null },
      select: { revealContactPhones: true },
    });
    user.canRevealContactPhones = !!account && (account.revealContactPhones ?? hasDefaultPhoneAccess(user.permissions));
    user.contactPhoneCustomFieldKeys = await loadContactPhoneFieldKeys(this.prisma, user.companyId);
    http.getResponse<Response>().setHeader('Cache-Control', 'private, no-store');
    return true;
  }
}
