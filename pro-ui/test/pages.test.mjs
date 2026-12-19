// The pages in docs/elements and what the build writes into README.md are what the elements say
// now, what is written by hand beside them names nothing that is gone, and its examples run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { bases, elements } from '../api.mjs';
import { facts, kebab, PARTS } from '../facts.mjs';
import { pages, readme, sizes, TITLES } from '../pages.mjs';
import { SAID } from '../src/core/aria.js';
import { onPage } from './tools.mjs';
const LIB = process.env.LIB ?? 'dist/pro-ui.js', ui = await import(new URL(`../${LIB}`, import.meta.url)), all = facts(ui), text = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const none = (list) => assert.deepEqual([...new Set(list)], []), t = onPage(), notes = Object.fromEntries(readdirSync(new URL('../docs/notes', import.meta.url)).map((f) => [f, text(`docs/notes/${f}`)]));

test('each page says what the elements say now', () => {
  const made = pages(ui); none(Object.entries(made).filter(([file, page]) => !existsSync(new URL(`../${file}`, import.meta.url)) || text(file) !== page).map(([file]) => `${file}: run the build`));
  assert.deepEqual(readdirSync(new URL('../docs/elements', import.meta.url)).map((f) => `docs/elements/${f}`).sort(), Object.keys(made).sort());
});
test('README.md has each element in its part, how many there are, and how large they are', () => {
  const now = text('README.md'), said = [...now.matchAll(/^\| \[[^|]*`pro-ui\/(\w+)` \| (\d+) \|/gm)].map(([, part, kb]) => [part, Number(kb)]); assert.deepEqual(said.map(([part]) => part), [...Object.keys(TITLES), 'core']);
  // In the names it is the same to the letter. In the sizes it may be behind by a twentieth.
  const is = sizes(new URL(`../${LIB.replace(/\/[^/]+$/, '')}`, import.meta.url).pathname), whole = Number(/(\d+) KB gzipped/.exec(now)[1]); assert.equal(readme(now, ui, { ...Object.fromEntries(said), all: whole }), now, 'run the build');
  none([...said, ['all', whole]].filter(([part, kb]) => Math.abs(kb - is[part]) > Math.max(1, is[part] / 20)).map(([part, kb]) => `${part}: ${kb} KB said, ${is[part].toFixed(1)} KB built`));
});
test('each helper that an app gets has a sentence', () => none(text('docs/elements/core.md').split('\n## Helpers\n')[1].split('\n```ts')[0].split('\n').filter((l) => /^\| `\w+` \|\s*\|$/.test(l))));

// ---- What is written by hand
test('a note is of an element of its part, or of a part of its page', () => none(Object.entries(notes).flatMap(([f, s]) => [...s.matchAll(/^## (.+)$/gm)].map((m) => m[1]).filter((name) => {
  const part = f.replace('.md', ''); return part === 'README' ? false : name.startsWith('pro-') ? all.find((e) => e.tag === name)?.part !== part : !['every-number', 'every-element', 'your-own', 'helpers', 'commands'].includes(name);
}).map((name) => `${name} in ${f}`))));
test('what a note names is there', () => {
  // All words that the elements, their data and the helpers have, and what is of the browser, of React or of a file.
  const words = new Set([...Object.values(PARTS).flat(), ...SAID, 'data-', 'keydown', 'onInput', 'onChange', 'onClick', 'suppressHydrationWarning', 'viewport', 'forced-colors', 'light-dark', 'autofocus', 'WKWebView', 'dist']), add = (s) => { for (const w of String(s).match(/[A-Za-z_$][\w$-]*/g) ?? []) { words.add(w); words.add(kebab(w)); } };
  for (const e of all) { add(e.tag); for (const a of e.attributes) { add(a.attribute); add(a.name); for (const w of a.words ?? []) add(w); for (const w of a.some ?? []) add(w); } for (const p of e.properties) { add(p.name); add(p.type); } for (const m of e.methods) add(m.line); for (const x of e.events) { add(x.name); add(`on${x.name}`); add(x.detail); } for (const [n] of e.slots) add(n); for (const [, says] of e.on) for (const n of Object.keys(says)) add(n); }
  add(JSON.stringify([bases, elements])); add(text('helpers.d.ts')); add(text('docs/help.md')); const src = readdirSync(new URL('../src/elements', import.meta.url)).map((f) => text(`src/elements/${f}`)).join('\n') + readdirSync(new URL('../src/core', import.meta.url)).map((f) => text(`src/core/${f}`)).join('\n') + text('src/tokens.css');
  const known = (w) => words.has(w) || (/^(data-pro|--pro)-/.test(w) && (src.includes(w) || src.includes(`dataset?.${w.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())}`) || src.includes(`dataset.${w.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())}`)));
  none([...Object.entries(notes), ['README.md', text('README.md')]].flatMap(([f, s]) => [...s.replace(/^```[^]*?^```$/gm, '').matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).filter((c) => /^[a-z-][\w-]*(\(\))?$/i.test(c.split('=')[0]) && !known(c.split('=')[0].replace('()', ''))).map((c) => `${c} in ${f}`)));
});
test('every link in the pages goes somewhere', () => {
  const files = ['README.md', ...['docs', 'docs/elements'].flatMap((d) => readdirSync(new URL(`../${d}`, import.meta.url)).filter((f) => f.endsWith('.md')).map((f) => `${d}/${f}`))];
  const heads = (file) => new Set([...text(file).replace(/^```[^]*?^```$/gm, '').matchAll(/^#+ (.+)$/gm)].map(([, h]) => h.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')));
  none(files.flatMap((file) => [...text(file).replace(/^```[^]*?^```$/gm, '').matchAll(/\]\((?!https?:)([^)\s]*)\)/g)].map((m) => m[1]).filter((to) => {
    const [path, head] = to.split('#'), at = path ? new URL(path, `file:///${file}`).pathname.slice(1) : file; return !existsSync(new URL(`../${at}`, import.meta.url)) || (head && !heads(at).has(head));
  }).map((to) => `${to} in ${file}`)));
});

// ---- The examples in the notes, in the page of the tests
const example = (file, word) => { const [, code] = [...notes[file].matchAll(/^```js\n([^]*?)^```$/gm)].find((m) => m[1].includes(word)); return code; };
test('the control in core.md is a whole one', async () => {
  const code = example('core.md', 'class MyDial').replace("'pro-ui/core'", `'../${LIB}'`); await t.run((src) => new Promise((ok) => { const s = document.createElement('script'); s.type = 'module'; s.textContent = `${src}\nwindow.dial = true;`; document.body.append(s); const wait = () => (window.dial ? ok() : setTimeout(wait, 10)); wait(); }), code);
  await t.put('<form style="padding-top:120px"><my-dial id="d" name="depth" label="Depth" value="40" default="10" unit="%"></my-dial></form>'); await t.run(() => { window.history_ = new window.ProUndoStack(); });
  const d = await t.at('#d', '.dial'), value = () => t.get('#d', 'value'), role = () => t.run(() => { const e = document.querySelector('#d').shadowRoot.querySelector('.dial'); return [e.textContent, e.getAttribute('aria-label'), e.getAttribute('aria-valuenow')]; });
  assert.deepEqual(await role(), ['40%', 'Depth', '40']); await t.dragBy(d, 0, -40); await t.wait(50); const more = await value(); assert.ok(more > 50 && more < 70, `${more}`); assert.deepEqual((await t.said('change')).map((c) => [c.from, c.to]), [[40, more]]);
  assert.equal(await t.run(() => new FormData(document.querySelector('form')).get('depth')), String(more)); await t.key('Control+z'); assert.equal(await value(), 40); await t.focus('#d'); await t.run(() => document.querySelector('#d').shadowRoot.querySelector('.dial').focus()); await t.key('ArrowUp'); assert.equal(await value(), 41);
  await t.double('#d', '.dial'); assert.equal(await value(), 10); assert.deepEqual(t.errors, []);
});
test('the timeline in time.md splits and takes out, and closes the gap', async () => {
  await t.put('<pro-timeline length="20" tool="pointer" style="width:800px"><pro-lane label="Voice"><pro-clip id="a" label="A" start="0" end="4"></pro-clip><pro-clip id="b" label="B" start="6" end="10" offset="1"></pro-clip></pro-lane></pro-timeline>');
  await t.run((code) => new Function('timeline', code)(document.querySelector('pro-timeline')), example('time.md', "detail.do === 'split'"));
  const clips = () => t.run(() => [...document.querySelectorAll('pro-clip')].map((c) => [c.label, c.start, c.end, c.offset])); await t.run(() => { const tl = document.querySelector('pro-timeline'); tl.time = 8; document.querySelector('#b').selected = true; document.querySelector('#b').focus(); });
  await t.run(() => document.querySelector('pro-timeline').emit('edit', { do: 'split', time: 8, clips: [document.querySelector('#b')], lanes: [] })); assert.deepEqual(await clips(), [['A', 0, 4, 0], ['B', 6, 8, 1], ['B', 8, 10, 3]]); assert.equal(await t.run(() => new Set([...document.querySelectorAll('pro-clip')].map((c) => c.id)).size), 3);
  await t.click('#a'); await t.key('Shift+Delete'); await t.wait(50); assert.deepEqual((await clips()).map((c) => c[0]), ['B', 'B']); assert.deepEqual(t.errors, []);
});
test('the words in picture.md stay in the text, struck through', async () => {
  await t.put('<pro-words id="w" style="height:200px"></pro-words>'); await t.run((code) => new Function('talk', code)(document.querySelector('#w')), example('picture.md', 'talk.words')); await t.wait(50);
  await t.run(() => { const w = document.querySelector('#w'); w.emit('remove', { words: [w.words[0]] }); }); await t.wait(50); assert.deepEqual(await t.run(() => document.querySelector('#w').words.map((w) => w.state ?? '')), ['removed', '']); assert.deepEqual(t.errors, []);
});
test('the question in frame.md is answered by its buttons, and the picture in music.md is drawn', async () => {
  const code = example('frame.md', 'ProDialog.ask'); await t.run((src) => { window.gone = false; window.asked = new (Object.getPrototypeOf(async () => {}).constructor)('ProDialog', 'take', `${src}\nreturn answer;`)(window.ui.ProDialog, { remove() { window.gone = true; } }); }, code);
  const press = async (value) => { await t.wait(100); await t.click(`pro-dialog [data-pro-close=${value}]`); }; await press('yes'); await press('other'); assert.deepEqual(await t.run(async () => [await window.asked, window.gone]), ['other', true]);
  await t.put('<pro-knob id="x" value="50"></pro-knob><pro-display id="s" x="#x" y="#x" style="width:200px;height:100px"></pro-display>'); await t.run((src) => { new Function('display', src)(document.querySelector('#s')); document.querySelector('#x').value = 60; }, example('music.md', 'display.paint')); await t.wait(100);
  assert.ok(await t.run(() => { const c = document.querySelector('#s').shadowRoot.querySelector('canvas'), d = c.getContext('2d').getImageData(4, c.height - 4, 1, 1).data; return d[3] > 0; })); assert.deepEqual(t.errors, []);
});
