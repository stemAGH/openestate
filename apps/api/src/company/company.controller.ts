import { Body, Controller, Get, Patch, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CompanyExportService } from './company-export.service';
import { createZodDto } from 'nestjs-zod';
import {
  updateCompanySchema,
  updateCompanyConfigSchema,
  PERMISSIONS,
} from '@openestate/shared';
import type { JwtPayload } from '@openestate/shared';
import { RequirePermissions } from '../auth/guards/permissions.guard';
import { CompanyService } from './company.service';

class UpdateCompanyDto extends createZodDto(updateCompanySchema) {}
class UpdateCompanyConfigDto extends createZodDto(updateCompanyConfigSchema) {}

@ApiTags('Company')
@Controller('company')
export class CompanyController {
  constructor(
    private readonly companyService: CompanyService,
    private readonly companyExportService: CompanyExportService,
  ) {}

  @Get('export')
  @RequirePermissions(PERMISSIONS.ADMIN_COMPANY_EXPORT, PERMISSIONS.ADMIN_TEAM_SCOPE_ALL)
  @ApiOperation({ summary: 'Download an audited CSV archive for the signed-in company' })
  @ApiProduces('application/zip')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async exportData(@Req() req: Request, @Res() res: Response): Promise<void> {
    const archive = await this.companyExportService.createArchive(req.user as JwtPayload, req.ip);
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="openestate-company-data.zip"',
      'Cache-Control': 'private, no-store',
    });
    res.send(archive);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.ADMIN_COMPANY_READ)
  @ApiOperation({ summary: 'Get current company' })
  findOne(@Req() req: Request) {
    const user = req.user as JwtPayload;
    return this.companyService.findOne(user.companyId);
  }

  @Patch()
  @RequirePermissions(PERMISSIONS.ADMIN_COMPANY_UPDATE)
  @ApiOperation({ summary: 'Update company' })
  update(@Body() dto: UpdateCompanyDto, @Req() req: Request) {
    const user = req.user as JwtPayload;
    return this.companyService.update(user.companyId, dto);
  }

  @Get('config')
  @RequirePermissions(PERMISSIONS.ADMIN_CONFIG_READ)
  @ApiOperation({ summary: 'Get company config' })
  getConfig(@Req() req: Request) {
    const user = req.user as JwtPayload;
    return this.companyService.getConfig(user.companyId);
  }

  @Patch('config')
  @RequirePermissions(PERMISSIONS.ADMIN_CONFIG_UPDATE)
  @ApiOperation({ summary: 'Update company config' })
  updateConfig(@Body() dto: UpdateCompanyConfigDto, @Req() req: Request) {
    const user = req.user as JwtPayload;
    return this.companyService.updateConfig(user.companyId, dto);
  }

  @Get('terminology')
  @ApiOperation({ summary: 'Get terminology labels' })
  getTerminology(@Req() req: Request) {
    const user = req.user as JwtPayload;
    return this.companyService.getTerminology(user.companyId);
  }
}
