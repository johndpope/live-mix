// What the build gives out: each part with what it brings in, its types, and nothing of an
// earlier build. It builds into a folder of its own, and is passed over where no rolldown is:
// `ROLLDOWN` says where it is, and by itself the one of the repository around it is taken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), rolldown = process.env.ROLLDOWN ?? fileURLToPath(new URL('../../node_modules/rolldown/dist/index.mjs', import.meta.url));
// Every file that a part is, or brings in, and the types of each.
const wanted = (dir) => {
  const parts = readdirSync(`${root}src/parts`).map((f) => f.replace('.js', '')), seen = new Set(parts.map((p) => `${p}.d.ts`));
  const add = (f) => { if (!seen.has(f)) { seen.add(f); for (const [, to] of readFileSync(`${dir}/${f}`, 'utf8').matchAll(/(?:from|import)\s*\(?["']\.\/([\w-]+\.js)["']/g)) add(to); } };
  for (const p of parts) add(`${p}.js`);
  return [...seen].sort();
};
const filesIn = (dir) => readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name).sort();
test('every file among the parts is a part, its types or what a part brings in', () => { const dir = `${root}dist/parts`; assert.deepEqual(filesIn(dir), wanted(dir)); });
test('a build takes away what an earlier one left among the parts, file by file, and nothing else', { skip: !existsSync(rolldown) && 'There is no rolldown here' }, () => {
  const out = mkdtempSync(`${tmpdir()}/pro-ui-build-`), dir = `${out}/parts`, build = () => execFileSync(process.execPath, ['build.mjs'], { cwd: root, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ROLLDOWN: rolldown, OUT: relative(root, out) } });
  mkdirSync(`${dir}/mine`, { recursive: true }); for (const f of ['parts/shared-old.js', 'parts/gone.js', 'parts/gone.d.ts', 'parts/mine/note.txt', 'note.txt']) writeFileSync(`${out}/${f}`, 'export const old = 1;\n');
  assert.match(build(), /shared-old\.js is of an earlier build/); const first = filesIn(dir); assert.deepEqual(first, wanted(dir)); for (const f of ['parts/mine/note.txt', 'note.txt']) assert.ok(existsSync(`${out}/${f}`), f);
  assert.doesNotMatch(build(), /earlier build/); assert.deepEqual(filesIn(dir), first);
});
