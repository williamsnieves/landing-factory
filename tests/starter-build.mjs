// Build the starter into a folder for a browser test. Test files run in parallel and two `astro build` runs of the
// same project at once race on its generated `.astro/` files, so builds of the starter wait for each other through a
// lock folder (removed afterwards; a lock older than five minutes is taken as stale).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const LOCK = join(tmpdir(), 'landing-factory-starter-build.lock');
const STALE_MS = 5 * 60 * 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function acquire() {
  for (;;) {
    try {
      mkdirSync(LOCK);
      return;
    } catch {
      try {
        if (Date.now() - statSync(LOCK).mtimeMs > STALE_MS)
          rmSync(LOCK, { recursive: true, force: true });
      } catch {
        // the other build just released it
      }
      await sleep(250);
    }
  }
}

/** Run `astro build --outDir <outDir>` in `root`, one starter build at a time. Returns the spawnSync result. */
export async function buildStarter(root, outDir) {
  const pkg = createRequire(join(root, 'package.json')).resolve(
    'astro/package.json',
  );
  const meta = JSON.parse(readFileSync(pkg, 'utf8'));
  const bin = join(
    dirname(pkg),
    typeof meta.bin === 'string' ? meta.bin : meta.bin.astro,
  );
  await acquire();
  try {
    return spawnSync(process.execPath, [bin, 'build', '--outDir', outDir], {
      cwd: root,
      encoding: 'utf8',
    });
  } finally {
    rmSync(LOCK, { recursive: true, force: true });
  }
}
