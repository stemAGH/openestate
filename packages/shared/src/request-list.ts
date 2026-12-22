import { z } from 'zod';

// This is a budget for diagnostics, never a limit on valid records. Zod 3
// collects issues for every element before returning. For long requests,
// check one batch at a time and stop at the first invalid one. Only use
// synchronous, side-effect-free item schemas here. Valid input still goes
// through the original array schema for its coercions and list-level checks.
const BATCH_SIZE = 64;

export function requestList<T extends z.ZodTypeAny>(item: T, min: 0 | 1 = 0) {
  const items = z.array(item);
  return z.preprocess((input, ctx) => {
    if (!Array.isArray(input) || input.length <= BATCH_SIZE) return input;

    for (let offset = 0; offset < input.length; offset += BATCH_SIZE) {
      const batch = items.safeParse(input.slice(offset, offset + BATCH_SIZE));
      if (batch.success) continue;

      for (const issue of batch.error.issues) {
        const [index, ...rest] = issue.path;
        const path = typeof index === 'number' ? [offset + index, ...rest] : issue.path;
        // A non-fatal preprocessing error would still parse the entire list.
        ctx.addIssue({ ...issue, path, fatal: true });
      }
      return z.NEVER;
    }
    return input;
  }, min ? items.min(min) : items);
}
