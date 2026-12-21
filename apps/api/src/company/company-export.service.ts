import {
  HttpException, HttpStatus, Inject, Injectable, PayloadTooLargeException,
} from '@nestjs/common';
import { withTenantTx, type PrismaClient } from '@openestate/db';
import { maskApplicantPhoneFields, type JwtPayload } from '@openestate/shared';
import JSZip from 'jszip';
import { TENANT_PRISMA } from '../database/database.module';
import { csvCell } from './company-export.csv';
import { EXPORT_TABLES, PAGE_ROWS } from './company-export.tables';

const MAX_CSV_BYTES = 32 * 1024 * 1024;
const TRANSACTION_MS = 30_000;
const GUIDE = [
  'OpenEstate company export (format version 1)',
  '',
  'This archive contains explicitly listed business datasets for one company, including inactive and historical rows still stored.',
  'It is not an OpenEstate backup, an installer, or a one-click import into another service.',
  '',
  'manifest.json lists the CSV files, fields and row counts. Empty datasets have a header and zero rows.',
  'Files contain UTF-8 CSV with a BOM. Import IDs, references, contact numbers and long numeric values as text to avoid spreadsheet conversions.',
  'Match each record by id and use the linked *Id columns to join datasets. Date/times are ISO 8601 UTC; *Paise values are exact integer subunits, not rupees.',
  'Arrays and objects are JSON inside a cell. An unquoted empty cell is null; a quoted empty string is a stored empty string.',
  "For machine migration, a leading apostrophe added to spreadsheet-sensitive text can be removed once from any text field starting with one; do not strip it before opening in a spreadsheet.",
  'Document and media CSVs contain metadata and related record IDs only. The uploaded files are not included.',
  'Passwords, tokens, integration secrets, audit payloads, raw PAN, bank account numbers and temporary booking drafts are not exported.',
  'Aadhaar-like values in selected free-text and custom fields may be masked. Review which sensitive business data you share with the destination.',
  '',
].join('\n');

@Injectable()
export class CompanyExportService {
  // Keep a large bulk export from competing with normal app traffic. On a
  // multi-instance deployment this limit is per API process.
  private inProgress = false;

  constructor(@Inject(TENANT_PRISMA) private readonly prisma: PrismaClient) {}

  async createArchive(user: JwtPayload, ipAddress?: string): Promise<Buffer> {
    if (this.inProgress) {
      throw new HttpException('Another company export is running. Please try again shortly.', HttpStatus.TOO_MANY_REQUESTS);
    }
    this.inProgress = true;
    try {
      const zip = new JSZip();
      let bytes = 0;
      const contactPhonesMasked = user.canRevealContactPhones !== true;
      const phoneKeys = new Set(user.contactPhoneCustomFieldKeys);
      const files = await withTenantTx(this.prisma, user.companyId, async (tx) => {
        const manifest = [];
        for (const table of EXPORT_TABLES) {
          const name = table.name + '.csv';
          const header = '\uFEFF' + table.columns.join(',') + '\r\n';
          const chunks = [header];
          bytes += Buffer.byteLength(header);
          let cursor: string | undefined;
          let count = 0;
          for (;;) {
            const page = await table.read(tx, user.companyId, cursor);
            for (const raw of page) {
              const row = contactPhonesMasked ? maskApplicantPhoneFields(raw, phoneKeys) : raw;
              const line = table.columns.map((key) => csvCell(row[key], key)).join(',') + '\r\n';
              bytes += Buffer.byteLength(line);
              if (bytes > MAX_CSV_BYTES) {
                throw new PayloadTooLargeException('Company export exceeds 32 MiB of CSV data. No partial archive was created.');
              }
              chunks.push(line);
            }
            count += page.length;
            if (page.length < PAGE_ROWS) break;
            cursor = String(page[page.length - 1][table.cursorKey]);
          }
          zip.file(name, chunks.join(''));
          manifest.push({ file: name, columns: table.columns, rows: count });
        }
        return manifest;
      }, { timeout: TRANSACTION_MS, maxWait: 2_000, isolationLevel: 'RepeatableRead' });

      zip.file('README.txt', GUIDE + (contactPhonesMasked ? 'Customer phone columns are masked for this download.\n' : ''));
      zip.file('manifest.json', JSON.stringify({
        formatVersion: 1,
        contactPhonesMasked,
        companyId: user.companyId,
        exportedAt: new Date().toISOString(),
        files,
      }, null, 2) + '\n');
      const archive = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });

      // Fail closed: no bytes are sent if recording the export fails.
      await withTenantTx(this.prisma, user.companyId, async (tx) => {
        await tx.auditLog.create({ data: {
          companyId: user.companyId,
          userId: user.sub,
          entityType: 'CompanyDataExport',
          entityId: user.companyId,
          action: 'EXPORT',
          after: { format: 'csv-zip', contactPhonesMasked, files: files.length, rows: files.reduce((sum, file) => sum + file.rows, 0) },
          ipAddress,
        } });
      });
      return archive;
    } finally {
      this.inProgress = false;
    }
  }
}
