#!/usr/bin/env node
/**
 * Copy/refresh the local Provident-Node project instance into node_modules
 * (no production npm release is available yet) and build its dist.
 * Source: sibling ../Provident-Node (or PROVIDENT_NODE_SOURCE override).
 */
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const source = resolve(process.env.PROVIDENT_NODE_SOURCE ?? join(repoRoot, '..', 'Provident-Node'));
const target = join(repoRoot, 'node_modules', 'provident-node');
if (!existsSync(join(source, 'package.json'))) {
  console.error(`Provident-Node local project not found at ${source}`);
  process.exit(1);
}
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(source, target, {
  recursive: true,
  filter: (src) => {
    const rel = resolve(src).slice(resolve(source).length);
    return !/(^|\/)(node_modules|\.git)(\/|$)/.test(rel);
  },
});
const sourceModules = join(source, 'node_modules');
if (existsSync(sourceModules)) {
  symlinkSync(sourceModules, join(target, 'node_modules'), 'dir');
}
execFileSync('npm', ['run', 'build'], { cwd: target, stdio: 'inherit' });
console.log(`Synced local Provident-Node instance to ${target}`);
