// pnpm 9 deploy may hard-link these build outputs into the running native
// release. TypeScript overwrites existing files in place. Unlink the generated
// tree first, even when an older upgrade-native.sh starts the build.
import { rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = relative(root, process.cwd());
if (
  !['packages/shared', 'packages/db', 'packages/plugin-sdk', 'plugins/generic-sales'].includes(
    pkg.split('\\').join('/'),
  )
) {
  throw new Error('Run this from a native workspace package directory');
}
rmSync(join(process.cwd(), 'dist'), { recursive: true, force: true });
