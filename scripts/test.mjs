import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';

const scratch = await mkdtemp(join(tmpdir(), 'breach-mechanics-'));
try {
  const target = join(scratch, 'mechanics.mjs');
  await build({ entryPoints: ['tests/mechanics.test.ts'], bundle: true, platform: 'node', format: 'esm', outfile: target });
  const result = spawnSync(process.execPath, ['--test', target], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
} finally {
  await rm(scratch, { recursive: true });
}
