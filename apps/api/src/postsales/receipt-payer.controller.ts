import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { PERMISSIONS, type JwtPayload } from '@openestate/shared';
import { RequirePermissions } from '../auth/guards/permissions.guard';
import { ReceiptPayerService } from './receipt-payer.service';

export const payerSearchSchema = z.object({
  search: z.string().trim().min(3).max(100).regex(/^[\p{L}\p{M}\d .+'()-]+$/u),
}).strict();
class PayerSearchDto extends createZodDto(payerSearchSchema) {}

@ApiTags('Receipts')
@Controller('receipts')
export class ReceiptPayerController {
  constructor(private readonly payers: ReceiptPayerService) {}

  // Keep phone search text out of request URLs and access logs.
  @Post('payers/search')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.POSTSALES_RECEIPT_CREATE)
  @ApiOperation({ summary: 'Find primary payers and their bookings for receipt entry' })
  searchPayers(@Body() dto: PayerSearchDto, @Req() req: Request) {
    return this.payers.searchPayers((req.user as JwtPayload).companyId, dto.search);
  }
}
