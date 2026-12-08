import { spawn } from 'node:child_process';
import { build, context } from 'esbuild';

const command = process.argv[2];
const test = command === 'test';
const watch = command === 'watch';
const buildOnly = command === 'build';
const outfile = test ? '.breach/build/api-test.mjs' : '.breach/build/server.mjs';
const config = {
  entryPoints: [test ? 'tests/api.test.ts' : 'server/start.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  packages: 'external',
};
let watcher;
if (watch) {
  watcher = await context(config);
  await watcher.rebuild();
  await watcher.watch();
} else {
  await build(config);
}
if (!buildOnly) {
  const flags = test ? ['--test'] : watch ? ['--watch'] : [];
  const worker = spawn(process.execPath, [...flags, outfile], { stdio: 'inherit' });
  worker.on('exit', async (code) => {
    await watcher?.dispose();
    process.exitCode = code ?? 1;
  });
  worker.on('error', async (error) => {
    console.error(error);
    await watcher?.dispose();
    process.exitCode = 1;
  });
}
