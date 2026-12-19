// Runs each example of README.md as it stands there: in a page, by Ruby with Action View, and with
// React, in the browser, on a server and come alive from one. What is of Ruby or of React is
// passed over where that is not on the machine: `MODULES` says where React and rolldown are.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const at = (path) => fileURLToPath(new URL(path, import.meta.url)), text = (path) => readFileSync(at(path), 'utf8');
const LIB = process.env.LIB ?? 'dist/pro-ui.js', MODULES = process.env.MODULES ?? fileURLToPath(new URL('../../node_modules', import.meta.url));

// ---- The examples, each found by a word that only it has
const blocks = [...text('../README.md').matchAll(/^```(\w+)\n([^]*?)^```$/gm)].map(([, kind, code]) => ({ kind, code })), ran = new Set();
const example = (kind, word) => { const all = blocks.filter((b) => b.kind === kind && b.code.includes(word)); assert.equal(all.length, 1, `${kind} with ${word}`); ran.add(all[0]); return all[0].code; };

// ---- A site with the library where the README puts it
const files = { '/pro-ui.js': [text(`../${LIB}`), 'text/javascript'], '/pro-ui.css': [text(`../${LIB.replace(/[^/]+$/, '')}pro-ui.css`), 'text/css'] };
let site, browser, context, page, errors, posted;
after(async () => { await browser?.close(); site?.close(); });
const open = async (html) => {
  site ??= await new Promise((ok) => { const s = createServer((q, a) => { const f = files[q.url]; if (q.method === 'POST') { posted = ''; q.on('data', (d) => { posted += d; }); } a.writeHead(f ? 200 : 404, { 'content-type': f?.[1] ?? 'text/plain' }); a.end(f?.[0]); }).listen(0, '127.0.0.1', () => ok(s)); });
  browser ??= await chromium.launch(); await context?.close(); context = await browser.newContext({ viewport: { width: 900, height: 700 } }); page = await context.newPage(); errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('favicon') && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  files['/'] = [html, 'text/html']; await page.goto(`http://127.0.0.1:${site.address().port}/`); await page.waitForFunction(() => Boolean(customElements.get('pro-knob'))); await page.waitForTimeout(50);
};
const whole = (body, script = '') => `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Test</title><link rel="stylesheet" href="/pro-ui.css"><script type="module" src="/pro-ui.js"></script><body>${body}<script type="module">${script}</script></body></html>`;
const run = (fn, arg) => page.evaluate(fn, arg), calm = () => assert.deepEqual(errors, []);
// An attribute that its element does not know does nothing, so an example has none.
const known = async () => assert.deepEqual(await run(() => {
  const of = (el) => { for (let n = el.parentElement, out = []; ; n = n.parentElement) { if (!n) return out; out.push(n.localName); } };
  return [...document.body.querySelectorAll('*')].filter((el) => el.localName.startsWith('pro-')).flatMap((el) => {
    const own = Object.keys(customElements.get(el.localName)?.props ?? {}).map((p) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));
    return customElements.get(el.localName) ? el.getAttributeNames().filter((a) => !own.includes(a) && !/^(id|class|style|slot|role|tabindex|title|name|disabled|why|aria-.*|data-.*|label|value)$/.test(a)).map((a) => `${a} on ${el.localName} in ${of(el)[0]}`) : [`no ${el.localName}`];
  });
}), []);

test('plain HTML: the page hears the knob as it turns and once when it is done', async () => {
  await open(example('html', '<!DOCTYPE html>')); await known();
  await run(() => document.querySelector('#cutoff').shadowRoot.querySelector('[role=slider]').focus());
  const was = await run(() => document.querySelector('#cutoff').value); await page.keyboard.press('ArrowUp'); assert.match(await run(() => document.querySelector('#heard').textContent), /^Now \d+ Hz$/);
  await page.waitForFunction(() => /^From \d+ to \d+ Hz$/.test(document.querySelector('#heard').textContent)); assert.ok(await run(() => document.querySelector('#cutoff').value) > was); calm();
});

test('forms: each element with a name is sent, and what is needed is asked for', async () => {
  await open(whole(example('html', '<form id="export">'))); await known();
  const sent = () => run(() => [...new FormData(document.querySelector('form'))].map(([k, v]) => `${k}=${v}`));
  assert.deepEqual(await sent(), ['title=Take 3', 'range=10,40', 'captions=1']);
  await run(() => { document.querySelector('pro-text').value = ''; document.querySelector('pro-check').on = false; }); await page.waitForTimeout(50); assert.equal(await run(() => document.querySelector('form').checkValidity()), false);
  assert.ok(!(await sent()).some((x) => x.startsWith('captions'))); await run(() => document.querySelector('form').reset()); assert.deepEqual(await sent(), ['title=Take 3', 'range=10,40', 'captions=1']);
  await run(() => { document.querySelector('form').insertAdjacentHTML('beforebegin', '<label for="x">Mute</label><pro-switch id="x"></pro-switch>'); document.querySelector('label').click(); }); assert.equal(await run(() => document.querySelector('#x').on), true); calm();
});

test('undo: one line gives a knob an undo by the keys', async () => {
  await open(whole('<pro-knob id="k" label="Gain" value="10"></pro-knob>', example('js', 'new ProUndoStack')));
  const value = () => run(() => document.querySelector('#k').value); await run(() => document.querySelector('#k').shadowRoot.querySelector('[role=slider]').focus());
  await page.keyboard.press('ArrowUp'); assert.equal(await value(), 11); await page.waitForTimeout(700); await page.keyboard.press('Control+z'); assert.equal(await value(), 10); await page.keyboard.press('Control+Shift+z'); assert.equal(await value(), 11); calm();
});

test('help: what the book says is found, and shown on the button', async () => {
  await open(whole(example('html', 'data-pro-help="split"'), example('js', 'help.add'))); await known();
  assert.equal(await run(async () => (await import('/pro-ui.js')).help.find('cut')[0].id), 'split');
  assert.deepEqual(await run(async () => { const { help } = await import('/pro-ui.js'), s = await help.show('split'); return [s.shown, s.how]; }), [true, 'Cuts the clip at the playhead in two.']); calm();
});

test('a drawer stands beside the work, and in a narrow window the button opens it', async () => {
  await open(whole(example('html', 'fold-under'))); await known(); const seen = () => run(() => document.querySelector('#adjust pro-knob').checkVisibility({ visibilityProperty: true }) && document.querySelector('#adjust pro-knob').getBoundingClientRect().height > 0);
  assert.equal(await seen(), true); await page.setViewportSize({ width: 600, height: 700 }); await page.waitForTimeout(400); assert.equal(await seen(), false);
  await page.click('[data-pro-opens]'); await page.waitForTimeout(400); assert.equal(await seen(), true); calm();
});

test('colours: a colour at the root of the app is the one that is drawn', async () => {
  await open(whole(`<style>${example('css', '--pro-accent')}</style><pro-button kind="first">Go</pro-button>`));
  assert.equal(await run(() => getComputedStyle(document.querySelector('pro-button').shadowRoot.querySelector('button')).backgroundColor), 'rgb(230, 57, 70)'); calm();
});

test('a gesture on anything: it goes along, and Escape puts it back', async () => {
  await open(whole('<div id="dot" style="position:absolute;left:40px;top:40px;width:40px;height:40px;background:red;touch-action:none"></div>', example('js', "querySelector('#dot')")));
  const left = () => run(() => document.querySelector('#dot').offsetLeft); await page.mouse.move(60, 60); await page.mouse.down(); await page.mouse.move(70, 60); await page.mouse.move(160, 60, { steps: 4 }); assert.ok(await left() > 120 && await left() <= 140, `${await left()}`);
  await page.keyboard.press('Escape'); assert.equal(await left(), 40); await page.mouse.up(); calm();
});

// ---- Rails. Only Action View is asked for, so what a whole app gives a form is made here.
const RUBY = `require 'action_view'; require 'json'
Name = Struct.new(:param_key, :i18n_key, :singular_route_key, :route_key) { def human(*) = param_key }
Model = Module.new { def model_name = Name.new(self.class.name.downcase, self.class.name.downcase.to_sym, self.class.name.downcase, "#{self.class.name.downcase}s"); def to_model = self; def to_key = [id]; def persisted? = false; def errors = Hash.new([]) }
Track = Struct.new(:id, :gain, :muted) { include Model; def muted? = muted }
ActionView::Helpers::FormTagHelper.default_enforce_utf8 = false
Clip = Struct.new(:id, :name, :starts_at, :ends_at) { include Model }
Lane = Struct.new(:name, :clips); Edit = Struct.new(:duration, :lanes)
view = Class.new(ActionView::Base.with_empty_template_cache) { include ActionView::RecordIdentifier; def polymorphic_path(*) = '/tracks'; def protect_against_forgery? = false }.new(ActionView::LookupContext.new([]), { track: Track.new(1, -12, false), edit: Edit.new(60, [Lane.new('Voice', [Clip.new(7, 'Take 3 & 4', 2, 8.5)])]) }, nil)
puts JSON.dump(JSON.parse($stdin.read).map { |source| view.render(inline: source) })`;
const ruby = spawnSync('ruby', ['-e', "require 'action_view'"]).status === 0;
const views = (...sources) => { const r = spawnSync('ruby', ['-e', RUBY], { input: JSON.stringify(sources), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
test('Rails: a form in a view sends the level and the switch, and a lane has its clips', { skip: !ruby && 'There is no Action View here' }, async () => {
  const [form, timeline] = views(example('erb', 'form_with'), example('erb', '<pro-timeline')); await open(whole(form + timeline)); await known();
  const sent = () => run(() => Object.fromEntries(new FormData(document.querySelector('form')))); assert.deepEqual(await sent(), { 'track[gain]': '-12', 'track[muted]': '0' });
  await run(() => { document.querySelector('pro-switch').on = true; }); assert.equal((await sent())['track[muted]'], '1');
  await page.click('pro-button'); for (let i = 0; !posted && i < 100; i++) await page.waitForTimeout(20); assert.match(decodeURIComponent(posted), /track\[gain\]=-12&track\[muted\]=1/);
  await open(whole(form + timeline)); assert.deepEqual(await run(() => { const c = document.querySelector('pro-clip'); return [c.id, c.label, c.start, c.end, c.parentElement.label, document.querySelector('pro-timeline').length]; }), ['clip_7', 'Take 3 & 4', 2, 8.5, 'Voice', 60]); calm();
});

// ---- React, bundled as an app would be
const react = existsSync(`${MODULES}/react-dom`) && existsSync(`${MODULES}/rolldown`), skip = !react && 'There is no React here';
const bundled = async (entry, { platform = 'browser', mode = 'production' } = {}) => {
  const { rolldown } = await import(`${MODULES}/rolldown/dist/index.mjs`), dir = mkdtempSync(`${tmpdir()}/pro-ui-readme-`), lib = at(`../${LIB}`);
  for (const [name, code] of Object.entries({ Threshold: example('tsx', 'function Threshold'), Effects: example('tsx', 'function Effects'), Fonts: example('tsx', 'function Fonts') })) writeFileSync(`${dir}/${name}.tsx`, code);
  writeFileSync(`${dir}/app.tsx`, "import { Threshold } from './Threshold'; import { Effects } from './Effects'; import { Fonts } from './Fonts';\nexport const App = () => <><Threshold onSave={(db) => { (globalThis as any).saved = db; }} /><Effects /><Fonts fonts={[{ value: 'inter', label: 'Inter' }, { value: 'mono', label: 'Mono' }]} /></>;"); writeFileSync(`${dir}/main.tsx`, `import { App } from './app';\n${entry}`);
  const b = await rolldown({ input: `${dir}/main.tsx`, platform, logLevel: 'silent', resolve: { alias: { 'pro-ui/react': lib, react: `${MODULES}/react`, 'react-dom': `${MODULES}/react-dom` } }, transform: { define: { 'process.env.NODE_ENV': JSON.stringify(mode) }, jsx: { runtime: 'automatic', development: false } } });
  await b.write({ file: `${dir}/out.mjs`, format: 'esm', codeSplitting: false }); return `${dir}/out.mjs`;
};
const react19 = async () => {
  const turn = async (key) => { await run(() => document.querySelector('pro-knob').shadowRoot.querySelector('[role=slider]').focus()); await page.keyboard.press(key); };
  await turn('ArrowUp'); assert.equal(await run(() => document.querySelector('pro-knob').value), -23); await page.waitForFunction(() => window.saved === -23);
  // The app's list moves the device, after the hand has asked for it.
  const order = () => run(() => [...document.querySelectorAll('pro-device')].map((d) => d.value)); assert.deepEqual(await order(), ['Gate', 'Delay', 'Room']);
  await run(() => { const c = document.querySelector('pro-chain'); c.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: { from: ['Gate', 'Delay', 'Room'], to: ['Delay', 'Gate', 'Room'] } })); }); await page.waitForTimeout(50); assert.deepEqual(await order(), ['Delay', 'Gate', 'Room']);
  assert.equal(await run(() => document.querySelector('pro-picker').items.length), 2); await run(() => document.querySelector('pro-picker').dispatchEvent(new CustomEvent('pick', { bubbles: true, detail: { value: 'mono' } }))); await page.waitForTimeout(50); assert.equal(await run(() => document.querySelector('pro-picker').value), 'mono');
};
test('React: drawn in the browser, the examples hear and are set', { skip }, async () => {
  files['/app.js'] = [readFileSync(await bundled("import { createRoot } from 'react-dom/client'; createRoot(document.querySelector('#root')!).render(<App />);"), 'utf8'), 'text/javascript'];
  await open('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>'); await known(); await react19(); calm();
});
test('React: drawn on a server, they come alive in the browser and are the same elements', { skip }, async () => {
  const { html } = await import(await bundled("import { renderToString } from 'react-dom/server'; export const html = renderToString(<App />);", { platform: 'node' }));
  assert.match(html, /<pro-knob[^>]* value="-24"/); assert.doesNotMatch(html, /pro-picker/);
  const come = "import { hydrateRoot } from 'react-dom/client'; const knob = document.querySelector('pro-knob'); hydrateRoot(document.querySelector('#root')!, <App />); (window as any).same = () => knob === document.querySelector('pro-knob');", body = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><body><script>window.told = []; console.error = (...all) => window.told.push(all.join(' '));</script><div id="root">${html}</div><script type="module" src="/app.js"></script></body></html>`;
  files['/app.js'] = [readFileSync(await bundled(come), 'utf8'), 'text/javascript']; await open(body); await page.waitForFunction(() => Boolean(document.querySelector('pro-picker'))); assert.equal(await run(() => window.same()), true); await react19(); calm(); assert.deepEqual(await run(() => window.told), []);
  // What it says of development is so: one warning, and nothing else.
  files['/app.js'] = [readFileSync(await bundled(come, { mode: 'development' }), 'utf8'), 'text/javascript']; await open(body); await page.waitForFunction(() => Boolean(document.querySelector('pro-picker'))); const told = await run(() => window.told); assert.equal(told.length, 1); assert.match(told[0], /some attributes of the server rendered HTML didn't match/); assert.equal(await run(() => window.same()), true);
});

test('each example was run', { skip: !(ruby && react) && 'Ruby or React is not here' }, () => assert.deepEqual(blocks.filter((b) => !ran.has(b)).map((b) => b.code), []));
