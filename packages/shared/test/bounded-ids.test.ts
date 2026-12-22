import { describe, expect, it } from 'vitest';
import { createBookingSchema } from '../src/finance';
import { changeRateSchema } from '../src/inventory';

const id = '00000000-0000-4000-8000-000000000001';

describe('bounded UUID lists', () => {
  for (const [field, schema, max] of [
    ['coApplicantIds', createBookingSchema.shape.coApplicantIds, 5],
    ['unitIds', changeRateSchema.shape.unitIds, 500],
  ] as const) {
    it(`${field} checks length before validating individual IDs`, () => {
      const result = schema.safeParse(Array(max + 1).fill('invalid'));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toHaveLength(1);
        expect(result.error.issues[0]).toMatchObject({ code: 'too_big', maximum: max, path: [] });
      }
    });
    it(`${field} accepts the maximum and still validates each permitted ID`, () => {
      expect(schema.parse(Array(max).fill(id))).toHaveLength(max);
      expect(schema.safeParse([id, 'invalid']).success).toBe(false);
      expect(schema.safeParse(id).success).toBe(false);
    });
  }

  it('preserves the booking default and the required nonempty rate selection', () => {
    expect(createBookingSchema.shape.coApplicantIds.parse(undefined)).toEqual([]);
    expect(changeRateSchema.shape.unitIds.safeParse([]).success).toBe(false);
  });
});
