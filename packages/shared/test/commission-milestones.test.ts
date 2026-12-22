import { describe, expect, it } from 'vitest';
import { createCommissionRuleSchema, updateCommissionRuleSchema } from '../src/commission';

const allPercents = Array.from({ length: 100 }, (_, i) => i + 1);
const rule = {
  brokerId: '00000000-0000-4000-8000-000000000001',
  commissionType: 'FLAT_PERCENT',
  flatPercent: 1,
};

describe('commission milestone limits', () => {
  for (const [name, schema, fields] of [
    ['create', createCommissionRuleSchema, rule],
    ['patch', updateCommissionRuleSchema, {}],
  ] as const) {
    it(`${name} rejects impossible lengths before checking individual milestones`, () => {
      const result = schema.safeParse({ ...fields, milestones: Array(101).fill(null) });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toHaveLength(1);
        expect(result.error.issues[0]).toMatchObject({
          path: ['milestones'],
          code: 'too_big',
          maximum: 100,
        });
      }
    });

    it(`${name} accepts the full range and preserves the existing validation rules`, () => {
      expect(schema.parse({ ...fields, milestones: allPercents }).milestones).toEqual(allPercents);
      expect(schema.safeParse(fields).success).toBe(true);
      for (const milestones of [[], [1, 1], [2, 1], [0], [1.5], [101], 'invalid']) {
        expect(schema.safeParse({ ...fields, milestones }).success).toBe(false);
      }
    });
  }
});
