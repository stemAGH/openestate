import { describe, expect, it } from 'vitest';
import { PERMISSIONS, ROLE_PERMISSIONS } from '@openestate/shared';
import { csvCell } from './company-export.csv';
import { EXPORT_TABLES } from './company-export.tables';

describe('company export format', () => {
  it('preserves quotes, commas, multiline text, nulls and exact money values', () => {
    expect(csvCell('A, "B"\nC', 'notes')).toBe('"A, ""B""\nC"');
    expect(csvCell(null, 'notes')).toBe('');
    expect(csvCell('', 'notes')).toBe('""');
    expect(csvCell(-9007199254740993n, 'signedAmountPaise')).toBe('"-9007199254740993"');
    expect(csvCell(new Date('2026-12-14T12:00:00Z'), 'createdAt')).toBe('"2026-12-14T12:00:00.000Z"');
  });

  it('escapes spreadsheet-sensitive text without stripping original characters', () => {
    expect(csvCell('+919000000001', 'phone')).toBe('"\'+919000000001"');
    expect(csvCell('  =1+1', 'notes')).toBe('"\'  =1+1"');
    expect(csvCell("'Literal", 'notes')).toBe('"\'\'Literal"');
  });

  it('uses explicit datasets and never includes raw sign-in or identifier columns', () => {
    for (const { name, columns, cursorKey } of EXPORT_TABLES) {
      expect(name).toMatch(/^[a-z0-9-]+$/);
      expect(columns).toContain(cursorKey);
      expect(new Set(columns).size).toBe(columns.length);
      expect(columns.join(' ')).not.toMatch(/passwordHash|tokenHash|totpSecret|recoveryCodes|panCiphertext|panKeyVersion|storedName|accountNumber/i);
    }
    const names = EXPORT_TABLES.map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining(['applicant', 'booking', 'ledger-entry', 'receipt', 'receipt-allocation', 'commission-ledger-entry']));
    expect(new Set(names).size).toBe(names.length);
    expect(csvCell({ safe: 'value', panCiphertext: 'not exported' }, 'customFields')).not.toContain('not exported');
  });

  it('grants company export only to the two built-in admin roles', () => {
    expect(Object.keys(ROLE_PERMISSIONS).filter((role) => ROLE_PERMISSIONS[role as keyof typeof ROLE_PERMISSIONS].includes(PERMISSIONS.ADMIN_COMPANY_EXPORT))).toEqual(
      ['super_admin', 'company_admin'],
    );
  });
});
