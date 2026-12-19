// The whole library as one file, the same in parts, and one stylesheet.
// Needs rolldown, for the build only.
import { mkdirSync, copyFileSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const { rolldown } = await import(process.env.ROLLDOWN ?? 'rolldown');
const out = process.env.OUT ?? 'dist'; // Another folder lets several builds stand side by side.
mkdirSync(`${out}/parts`, { recursive: true });
const css = { moduleTypes: { '.css': 'text' } };
const bundle = await rolldown({ input: 'src/index.js', ...css, checks: { ineffectiveDynamicImport: false } }); // In one file nothing comes later.
await bundle.write({ file: `${out}/pro-ui.js`, format: 'esm' });
await bundle.write({ file: `${out}/pro-ui.min.js`, format: 'esm', minify: true });
const parts = readdirSync('src/parts').map((f) => f.replace('.js', ''));
// What several parts use stands in one file beside them, so it is loaded once.
const { output } = await (await rolldown({ input: Object.fromEntries(parts.map((p) => [p, `src/parts/${p}.js`])), ...css }))
  .write({ dir: `${out}/parts`, format: 'esm', minify: true, entryFileNames: '[name].js', chunkFileNames: 'shared-[name].js', codeSplitting: { groups: [{ name: 'core', test: /src\/(core|page|tokens)/ }] } });
copyFileSync('src/tokens.css', `${out}/pro-ui.css`);
await import('./types.mjs');
// What an earlier build left among the parts nobody imports any more: each such file goes, by itself.
const made = new Set([...output.map((o) => o.fileName), ...parts.map((p) => `${p}.d.ts`)]);
for (const f of readdirSync(`${out}/parts`, { withFileTypes: true })) if (f.isFile() && !made.has(f.name)) { unlinkSync(`${out}/parts/${f.name}`); console.log(`${out}/parts/${f.name} is of an earlier build and is taken away`); }
// The pages and the sizes in README.md are of the build that is given out, and of no other.
if (out === 'dist') (await import('./pages.mjs')).write(await import('./dist/pro-ui.js'));
const size = (f) => `${(gzipSync(readFileSync(f)).length / 1024).toFixed(1)} KB`;
console.log(`All of it ${size(`${out}/pro-ui.min.js`)} gzipped; ${readdirSync(`${out}/parts`).filter((f) => f.endsWith('.js')).map((f) => `${f.replace('.js', '')} ${size(`${out}/parts/${f}`)}`).join(', ')}`);
