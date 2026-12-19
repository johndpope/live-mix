// What failed in a run of run.sh, once more with everything 80 pixels off the
// edge, and what still fails at 300: WebDriver cannot take the hand past the edge
// of a page, and a drag of 40 pixels up from a knob at the top wants just that.
//   node test/webkit/again.mjs out.tap > again.tap
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const here = new URL('.', import.meta.url).pathname;
const failedIn = (text) => { const by = {}; for (const m of text.matchAll(/^\s*not ok \d+ - (.*)\n\s*---\n([\s\S]*?)\n\s*\.\.\./gm)) { const f = /\/([a-z]+\.test\.mjs):/.exec(m[2])?.[1]; if (f && !m[1].endsWith('.mjs')) (by[f] ??= []).push(m[1].replace(/\\(.)/g, '$1')); } return by; };
let left = failedIn(readFileSync(process.argv[2], 'utf8'));
const count = (by) => Object.values(by).flat().length, all = count(left);
for (const SHIFT of ['80', '300']) {
  let out = '';
  for (const [f, names] of Object.entries(left)) out += spawnSync('node', ['--test', '--test-timeout=900000', '--test-reporter=tap', ...names.map((n) => `--test-name-pattern=^${n.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`), `${here}../${f}`], { env: { ...process.env, SHIFT, NODE_PATH: here }, encoding: 'utf8', maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'inherit'] }).stdout;
  process.stdout.write(out); left = failedIn(out);
}
console.error(`${all} again, ${count(left)} still fail`);
for (const [f, names] of Object.entries(left)) for (const n of names) console.error(`  ${f}: ${n}`);
