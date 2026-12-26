import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { PERMISSIONS as P, ROLE_PERMISSIONS } from '@openestate/shared';
import { PermissionsGuard } from '../src/auth/guards/permissions.guard';
import { PostsalesReportsController } from '../src/reports/postsales-reports.controller';
import type { PostsalesReportsService } from '../src/reports/postsales-reports.service';
import type { TeamScopeService } from '../src/team-scope/team-scope.service';

describe('post-sales company scope', () => {
  it('keeps the report view guard even when the caller has company scope', () => {
    const context = {
      getClass: () => PostsalesReportsController,
      getHandler: () => PostsalesReportsController.prototype.duesAgeing,
      switchToHttp: () => ({ getRequest: () => ({ user: { permissions: [P.REPORTS_POSTSALES_COMPANY_WIDE] } }) }),
    } as unknown as ExecutionContext;
    expect(() => new PermissionsGuard(new Reflector()).canActivate(context)).toThrow();
  });

  it('retains creator scope without the key and always passes company and project', async () => {
    const duesAgeing = vi.fn();
    const getVisibleUserIds = vi.fn().mockResolvedValue(['self']);
    const controller = new PostsalesReportsController(
      { duesAgeing } as unknown as PostsalesReportsService,
      { getVisibleUserIds } as unknown as TeamScopeService,
      {} as never,
    );
    const request = (permissions: readonly string[]) =>
      ({ user: { companyId: 'tenant', sub: 'self', permissions } }) as unknown as Request;
    const query = { projectId: 'project' } as Parameters<typeof controller.duesAgeing>[0];
    await controller.duesAgeing(query, request([P.REPORTS_OUTSTANDING_VIEW]));
    expect(duesAgeing).toHaveBeenCalledWith('tenant', { visibleUserIds: ['self'] }, 'project');
    expect(ROLE_PERMISSIONS.accounts).not.toContain(P.ADMIN_TEAM_SCOPE_ALL);
    await controller.duesAgeing(query, request(ROLE_PERMISSIONS.accounts));
    expect(duesAgeing).toHaveBeenLastCalledWith('tenant', { visibleUserIds: null }, 'project');
    expect(getVisibleUserIds).toHaveBeenCalledTimes(1);
  });
});
