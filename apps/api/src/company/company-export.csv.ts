import { maskAadhaarLike, stripRestrictedFields } from '@openestate/shared';

function protectCustomValue(value: unknown): unknown {
  if (typeof value === 'string' || typeof value === 'number') {
    const raw = String(value);
    const masked = maskAadhaarLike(raw);
    return raw === masked ? value : masked;
  }
  if (Array.isArray(value)) return value.map(protectCustomValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, protectCustomValue(child)]));
  }
  return value;
}

export function csvCell(value: unknown, column: string): string {
  if (value === null || value === undefined) return '';
  let text: string;
  if (value instanceof Date) {
    text = value.toISOString();
  } else if (typeof value === 'object') {
    const safe = stripRestrictedFields(value);
    text = JSON.stringify(
      ['customFields', 'fieldChanges', 'defaultValue', 'options'].includes(column)
        ? protectCustomValue(safe)
        : safe,
    );
  } else if (typeof value === 'string') {
    text = ['notes', 'remarks', 'reviewNote', 'body', 'description', 'subject', 'reason', 'defaultValue', 'options'].includes(column)
      ? maskAadhaarLike(value)
      : value;
    // Protect spreadsheet imports. Doubling a literal leading apostrophe
    // keeps the prefix reversible for migrations using a plain CSV parser.
    if (/^(?:'|[\s\uFEFF]*[=+\-@]|[\t\r\n])/u.test(text)) text = "'" + text;
  } else {
    text = String(value);
  }
  return '"' + text.replace(/"/g, '""') + '"';
}
