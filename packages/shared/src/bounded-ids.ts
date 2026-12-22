import { z } from 'zod';

// Zod 3's array.max reports the limit but still parses every item. Stop before
// UUID validation when the request already exceeds the existing list limit.
export function boundedIds(max: number, min = 0) {
  return z.preprocess((value, ctx) => {
    if (Array.isArray(value) && value.length > max) {
      ctx.addIssue({ code: 'too_big', type: 'array', maximum: max, inclusive: true, fatal: true });
      return z.NEVER;
    }
    return value;
  }, z.array(z.string().uuid()).min(min).max(max));
}
