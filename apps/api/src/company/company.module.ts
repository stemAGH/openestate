import { Module } from '@nestjs/common';
import { CompanyExportService } from './company-export.service';
import { CompanyController } from './company.controller';
import { CompanyService } from './company.service';

@Module({
  controllers: [CompanyController],
  providers: [CompanyService, CompanyExportService],
  exports: [CompanyService],
})
export class CompanyModule {}
