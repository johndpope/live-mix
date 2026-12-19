// An app in TypeScript that uses every element, and one in React, as `tsc --strict` reads them.
// It is passed over where no TypeScript is: `TSC` says where it is, and by itself the one of
// the repository around it is taken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { elements } from '../api.mjs';
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url)), tsc = process.env.TSC ?? `${MODULES}/typescript/bin/tsc`, types = `${MODULES}/@types/react`;
const at = (path) => fileURLToPath(new URL(path, import.meta.url)), dist = at(`../${process.env.LIB?.replace(/[^/]+$/, '') ?? 'dist/'}`).replace(/\/$/, '');
const passed = (file, more = {}) => {
  const paths = { 'pro-ui': [`${dist}/pro-ui.d.ts`], 'pro-ui/react': [`${dist}/react.d.ts`], 'pro-ui/*': [`${dist}/parts/*.d.ts`], ...more };
  const config = `${mkdtempSync(`${tmpdir()}/pro-ui-types-`)}/tsconfig.json`;
  writeFileSync(config, JSON.stringify({ compilerOptions: { noEmit: true, strict: true, skipLibCheck: false, target: 'es2022', module: 'esnext', moduleResolution: 'bundler', lib: ['es2022', 'dom', 'dom.iterable'], jsx: 'react-jsx', types: [], paths }, files: [file] }));
  try { execFileSync(process.execPath, [tsc, '-p', config], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { assert.fail(`${e.stdout}${e.stderr}`.slice(0, 3000)); }
};
const react = { react: [types], 'react/jsx-runtime': [`${types}/jsx-runtime`] };
const none = !existsSync(tsc) && 'There is no TypeScript here';
test('an app with every element passes a strict compiler', { skip: none }, () => passed(at('types/app.ts')));
test('the elements are known in the JSX of React 19', { skip: none || (!existsSync(types) && 'There are no types of React here') }, () => passed(at('types/app.tsx'), react));
test('the examples of React in README.md pass too', { skip: none || (!existsSync(types) && 'There are no types of React here') }, () => {
  const dir = mkdtempSync(`${tmpdir()}/pro-ui-readme-`), all = [...readFileSync(at('../README.md'), 'utf8').matchAll(/^```tsx\n([^]*?)^```$/gm)].map((m) => m[1]); assert.ok(all.length > 2);
  all.forEach((code, i) => { const file = `${dir}/${i}.tsx`; writeFileSync(file, code); passed(file, react); });
});
test('that app uses every element', () => {
  const app = readFileSync(at('types/app.ts'), 'utf8');
  assert.deepEqual(Object.keys(elements).filter((tag) => !app.includes(`'${tag}'`)), []);
});
