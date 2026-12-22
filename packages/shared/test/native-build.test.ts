import { execFileSync } from 'node:child_process';
import {
  cpSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// pnpm 9 deploy can hard-link compiled workspace files into a live native
// release. Exercise the build scripts an old upgrader calls after checkout.
describe('native rollback isolation', () => {
  it.each(['packages/shared', 'packages/db', 'packages/plugin-sdk', 'plugins/generic-sales'])(
    'keeps the previous %s output intact when the source changes',
    (pkg) => {
      const root = mkdtempSync(join(tmpdir(), 'oe-build-'));
      try {
        const cwd = join(root, pkg);
        mkdirSync(join(cwd, 'dist'), { recursive: true });
        mkdirSync(join(root, 'scripts'));
        cpSync(
          resolve('../../scripts/clean-workspace-dist.mjs'),
          join(root, 'scripts/clean-workspace-dist.mjs'),
        );
        cpSync(resolve('../..', pkg, 'package.json'), join(cwd, 'package.json'));
        writeFileSync(
          join(cwd, 'tsconfig.json'),
          JSON.stringify({
            compilerOptions: { outDir: 'dist', types: [], skipLibCheck: true },
            files: ['example.ts'],
          }),
        );
        writeFileSync(join(cwd, 'example.ts'), 'export const data = "updated";');
        const previous = join(root, 'previous.js');
        const output = join(cwd, 'dist/example.js');
        writeFileSync(previous, 'original');
        linkSync(previous, output);
        execFileSync('pnpm', ['run', 'build'], { cwd, stdio: 'pipe' });
        expect(readFileSync(output, 'utf8')).toContain('updated');
        expect(readFileSync(previous, 'utf8')).toBe('original');
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
    30_000,
  );
});
