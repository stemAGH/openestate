import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createPaymentPlanSchema, installmentInputSchema } from '../src/finance';
import { requestList } from '../src/request-list';
import { updateCompanyConfigSchema } from '../src/company.dto';
import { buildCustomFieldValueSchema } from '../src/custom-field.dto';

describe('request list diagnostics', () => {
  it('stops parsing after the first invalid batch, even with nonfatal item issues', () => {
    let visits = 0;
    const list = requestList(z.string().refine(() => { visits++; return false; }));
    const result = list.safeParse(Array(130).fill('invalid'));
    expect(visits).toBe(64);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues).toHaveLength(64);
  });

  it('preserves ordinary Zod errors including item and list minimums', () => {
    const item = z.string().min(1);
    for (const input of [[], null, [1, '', false], Array(64).fill('')]) {
      const expected = z.array(item).min(1).safeParse(input);
      const actual = requestList(item, 1).safeParse(input);
      expect(actual.success).toBe(false);
      if (!expected.success && !actual.success) {
        expect(actual.error.issues).toEqual(expected.error.issues);
      }
    }
  });

  it('preserves every valid installment, its order, date and exact paise value', () => {
    const installments = Array.from({ length: 131 }, (_, index) => ({
      label: String(index), dueDate: '2026-05-20', amountPaise: '9007199254740993',
    }));
    const plan = createPaymentPlanSchema.parse({ name: 'Standard', installments });
    expect(plan.installments).toEqual(z.array(installmentInputSchema).parse(installments));
    expect(plan.installments[130]?.amountPaise).toBe(9007199254740993n);
    expect(plan.installments[130]?.dueDate).toBeInstanceOf(Date);

    installments[128]!.label = '';
    const result = createPaymentPlanSchema.safeParse({ name: 'Standard', installments });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(['installments', 128, 'label']);
  });

  it('preserves omitted PATCH values and validates dynamic multiselect values', () => {
    expect(updateCompanyConfigSchema.parse({})).toEqual({});
    const schema = buildCustomFieldValueSchema([
      { key: 'areas', fieldType: 'MULTI_SELECT', options: ['East', 'West'], isRequired: false },
    ]);
    const result = schema.safeParse({ areas: [...Array(75).fill('East'), 'Unknown'] });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(['areas', 75]);
  });
});
