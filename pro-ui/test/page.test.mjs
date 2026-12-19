// The pages an app may have: one with a strict policy, one that resets every margin, one
// in the colours of a person's own system, and one that loads a single part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { onPage, dist } from './tools.mjs';

const t = onPage({ width: 1200, height: 900 });
const PARTS = readdirSync(new URL('../demo/parts/', import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5));
const lib = `${dist}pro-ui.js`;

// A page with nothing on it but the sheet of the library and `css`, and then the demo of
// one part with its script. The page's own places are set by script, as an app with a policy does.
async function page(name, { policy = '', css = '', from = lib } = {}) {
  const errors = []; t.page.removeAllListeners('pageerror'); t.page.on('pageerror', (e) => errors.push(e.message));
  await t.page.unroute('**/bare.html').catch(() => {});
  await t.page.route('**/bare.html', async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, headers: { ...r.headers(), ...(policy && { 'content-security-policy': policy }) } }); });
  await t.page.goto(t.page.url().replace(/(blank|bare)\.html.*/, 'bare.html'));
  await t.page.evaluate(async ([html, more, url, part]) => {
    window.refused = []; document.addEventListener('securitypolicyviolation', (e) => window.refused.push(`${e.violatedDirective} ${e.sample || e.blockedURI}`));
    const add = (text) => { const s = new CSSStyleSheet(); s.replaceSync(text); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; };
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('pro-ui.css', new URL(url.replace(/parts.*/, ''), location.href)).href }); document.head.append(link); await new Promise((r) => { link.onload = r; });
    if (more) add(more);
    document.documentElement.dataset.proScheme = 'graphite'; document.body.style.margin = '0';
    const at = document.querySelector('#at'), came = new DOMParser().parseFromString(html.replaceAll(' style="', ' data-own="'), 'text/html').body;
    for (const s of came.querySelectorAll('style')) { add(s.textContent); s.remove(); }
    for (const el of came.querySelectorAll('[data-own]')) el.style.cssText = el.dataset.own;
    const ui = await import(new URL(url, location.href)); at.append(...came.childNodes);
    // What moves by itself would differ from one look to the next.
    Math.random = () => 0.4; if (part) (await import(new URL(`../demo/parts/${part}.js`, location.href))).start?.(at, ui);
    for (let i = 0; i < 12; i += 1) await new Promise(requestAnimationFrame); await new Promise((r) => setTimeout(r, 300));
  }, [name ? readFileSync(new URL(`../demo/parts/${name}.html`, import.meta.url), 'utf8') : '', css, from, from === lib ? name : '']);
  return errors;
}
// Every part of every element with a place or a colour of its own.
const placed = () => t.run(() => {
  const all = [], walk = (root) => { for (const el of root.querySelectorAll('*')) { if (el.dataset?.css) { if (!el.style.length) all.push(`unset ${root.host?.localName} ${el.dataset.css}`); const r = el.getBoundingClientRect(); all.push(`${root.host?.localName} ${el.className?.baseVal ?? el.className} ${el.dataset.css} at ${[r.x, r.y, r.width, r.height].map(Math.round)}`); } if (el.shadowRoot) walk(el.shadowRoot); } };
  walk(document); return all;
});

for (const name of PARTS) test(`${name}: a strict policy leaves every key, tick and mark in its place`, async () => {
  await page(name); const want = await placed();
  assert.deepEqual(await page(name, { policy: "style-src 'self'" }), []);
  assert.deepEqual([...new Set(await t.run(() => window.refused))], []);
  const got = await placed(); assert.ok(want.length); assert.deepEqual(got.filter((g) => g.startsWith('unset')), []); assert.equal(got.length, want.length);
  assert.deepEqual(got.filter((g, i) => g !== want[i]).slice(0, 4), []);
});

// What a word stands on, as it is painted: the nearest ground behind it that covers.
const read = () => t.run(() => {
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgba = (c) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const up = (n) => n.assignedSlot ?? n.parentElement ?? n.getRootNode().host, over = ([r, g, b, a], u) => [r, g, b].map((v, i) => v * a + u[i] * (1 - a));
  const ground = (n) => { const all = []; for (; n; n = up(n)) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none') return null; const c = rgba(s.backgroundColor); if (c[3]) all.push(c); if (c[3] === 1) break; } return all.reduceRight((u, c) => over(c, u), rgba('Canvas').slice(0, 3)); };
  const faint = (n) => { let a = 1; for (; n; n = up(n)) a *= getComputedStyle(n).opacity; return a; };
  const all = [], walk = (root) => { for (const el of root.querySelectorAll('*')) { if (el.shadowRoot) walk(el.shadowRoot); if (!root.host || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || ![...el.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) || el.closest('[disabled], [aria-disabled=true]') || root.host.disabled) continue; const g = ground(el), [r, gr, b, a] = rgba(getComputedStyle(el).color); if (g) all.push([Math.round(ui.contrast(over([r, gr, b, a * faint(el)], g), g) * 10) / 10, root.host.localName, el.className, el.textContent.trim().slice(0, 20)]); } };
  walk(document); return all;
});
test('in the colours of a person\'s own system every word is read and every value is seen', async () => {
  await t.open({ forcedColors: 'active', colorScheme: 'dark' });
  for (const name of PARTS) {
    await page(name); await t.run(async (l) => { window.ui = await import(new URL(l, location.href)); }, lib);
    const all = await read(); assert.ok(all.length > 5); assert.deepEqual(all.filter(([n]) => n < 4.5), [], name);
  }
  await t.open({ forcedColors: 'active', colorScheme: 'dark' });
  await t.put('<pro-slider id="s" label="A" value="50"></pro-slider><pro-progress id="p" value="0.5"></pro-progress><pro-swatch id="c" value="#d04050" label="Red"></pro-swatch><pro-keyboard id="k" low="48" high="60" style="width:300px"></pro-keyboard><pro-check id="o" label="Off"></pro-check><pro-panel heading="P" open><p id="own" style="background:#123456">An app\'s own</p></pro-panel><pro-device id="d" label="Tape" ground="#5b3a2e"><pro-knob label="A"></pro-knob></pro-device>');
  const canvas = await t.run(() => { const i = document.createElement('i'); i.style.color = 'Canvas'; document.body.append(i); return getComputedStyle(i).color; });
  for (const [sel, part] of [['#s', '.fill'], ['#s', '.thumb'], ['#p', '.bar i'], ['#k', '.key:not(.black)']]) assert.ok(![canvas, 'rgba(0, 0, 0, 0)'].includes(await t.style(sel, part, 'backgroundColor')), `${sel} ${part}`);
  assert.equal(await t.run(() => getComputedStyle(document.querySelector('#c').shadowRoot.querySelector('.ink'), '::before').backgroundColor), 'rgb(208, 64, 80)');
  assert.equal(await t.style('#own', '', 'backgroundColor'), canvas); // What an app puts in is painted over, as on any page.
  assert.equal(await t.run(() => document.querySelector('#d').shadowRoot.querySelector('.plate').style.length), 0);
});

test('what is off, muted or done is quieter, and its words are still read', async () => {
  await t.put(`<pro-device id="d" label="Tape" on="false" style="width:260px"><pro-knob label="Drive" value="40" unit="%"></pro-knob><pro-slider label="Mix" value="40" unit="%"></pro-slider></pro-device>
    <pro-timeline length="20" style="width:700px;height:160px"><pro-lane label="Music" note="Ada" kind="music" controls="mute solo" muted><pro-clip start="1" end="9" label="Loop take 2"></pro-clip><pro-clip start="10" end="16" label="Two" muted></pro-clip></pro-lane></pro-timeline>
    <pro-mixer style="width:400px;height:300px"><pro-strip label="Bass" value="-6" muted></pro-strip><pro-strip label="Keys" value="-6"></pro-strip></pro-mixer>
    <pro-progress label="Saving" state="done" note="Saved" value="1"></pro-progress><pro-value label="Gain" value="-14.2" tone="good"></pro-value>`);
  await t.run(() => { window.ui = ui; });
  for (const scheme of ['graphite', 'paper']) for (const ground of ['', 'panel']) {
    await t.run(([s, g]) => { document.documentElement.dataset.proScheme = s; document.body.style.background = g && `var(--pro-${g})`; }, [scheme, ground]); await t.wait(120);
    const all = await read(); for (const word of ['Drive', 'Music', 'Bass', 'Saved', 'Loop take 2']) assert.ok(all.some((x) => x[3] === word), word);
    assert.deepEqual(all.filter(([n]) => n < 4.5), [], `${scheme} ${ground}`);
  }
});

test('in a light scheme what is typed into or chosen from is white wherever it stands, and what of it is off is not', async () => {
  // Each with the part that is its ground. Of a row of choices that is one that is not chosen.
  const KINDS = { field: ['label="Width" value="100" unit="px"', '.box'], text: ['label="Name" value="Intro"', '.frame'], search: ['label="Find"', '.frame'], select: ['label="Shape" value="a"', '.open'], segment: ['label="Way" value="a"', '[value=b]'], check: ['label="Snap"', '.box'] };
  const all = (off) => Object.entries(KINDS).map(([k, [attrs]]) => `<pro-${k} id="${k}${off && '-off'}" ${attrs} ${off}><option value="a">Sine</option><option value="b">Saw</option></pro-${k}>`.replace(/<option.*option>/, (o) => (/select|segment/.test(k) ? o : ''))).join('') + `<pro-options label="Turn" value="a" ${off}><pro-option value="a">Once</pro-option><pro-option id="ring${off && '-off'}" value="b">Twice</pro-option></pro-options>`, both = `<div style="display:grid;gap:8px;width:220px">${all('')}${all('disabled')}<pro-knob id="knob" label="Depth" value="20"></pro-knob></div>`;
  const PLACES = { 'the page': both, 'a panel': `<pro-panel heading="Look" style="width:240px">${both}</pro-panel>`, 'a dialog': `<pro-dialog heading="Export">${both}</pro-dialog>`, 'a device': `<pro-device label="Tape" style="width:260px">${both}</pro-device>`, 'a colour of the app': `<div style="background:#cfe3d4;padding:10px;width:240px">${both}</div>` };
  for (const [place, html] of Object.entries(PLACES)) {
    await t.put(html); await t.run(() => { document.documentElement.dataset.proScheme = 'paper'; document.querySelector('pro-dialog')?.show(); }); await t.wait(300);
    // The colour that most of it has, inside its edge.
    const ground = async (id, part) => { const r = await t.at(`#${id}`, part), spots = []; for (let x = r.l + 3; x < r.r - 3; x += 2) for (let y = r.t + 3; y < r.b - 3; y += 2) spots.push([x, y]); const many = {}; for (const c of await t.colours(spots, 1, 1)) many[c] = (many[c] ?? 0) + 1; return Object.entries(many).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number); };
    for (const [k, [, part]] of [...Object.entries(KINDS), ['ring', ['', '.ring']]]) { assert.deepEqual(await ground(k, part), [255, 255, 255], `a ${k} in ${place}`); const off = await ground(`${k}-off`, part); assert.ok(Math.min(...off) < 250, `a ${k} that is off in ${place} is ${off}`); }
    // And where a number is only written until it is typed.
    await t.click('#knob', '.typed'); await t.key('5'); assert.deepEqual(await ground('knob', '.typed input'), [255, 255, 255], `what is typed in ${place}`); await t.key('Escape');
  }
});

test('a page that resets every margin leaves each element its space and its edge', async () => {
  const boxes = () => t.run(() => [...document.querySelectorAll('#at *')].filter((el) => el.localName.startsWith('pro-')).map((el) => { const s = getComputedStyle(el), b = getComputedStyle(el, '::before'); return `${el.localName} padding ${s.padding} edge ${['Top', 'Right', 'Bottom', 'Left'].map((k) => (parseFloat(s[`border${k}Width`]) ? `${s[`border${k}Width`]} ${s[`border${k}Style`]}` : 0))} margin ${s.margin} before ${b.margin}`; }));
  for (const name of PARTS) {
    await page(name); const want = await boxes();
    await page(name, { css: '*, ::before, ::after { margin: 0; padding: 0; border: 0 solid; box-sizing: border-box; }' }); const got = await boxes();
    assert.equal(got.length, want.length); assert.deepEqual(got.map((g, i) => [g, want[i]]).filter(([a, b]) => a !== b).slice(0, 6), [], name);
  }
});

for (const name of ['numbers', 'press', 'time', 'music', 'picture', 'frame']) test(`${name}: the part alone has all it is made of`, async () => {
  const demo = name === 'time' ? 'timeline' : name; await page(demo, { from: new URL(`parts/${name}.js`, new URL(lib, 'http://x/test/')).pathname.replace(/^/, '..') });
  // The page's own markup may name what another part brings. What ours put in is always there.
  const without = await t.run(() => { const all = new Set(), walk = (root) => { for (const el of root.querySelectorAll('*')) { if (root.host && el.localName.startsWith('pro-') && !customElements.get(el.localName)) all.add(`${el.localName} in ${root.host.localName}`); if (el.shadowRoot) walk(el.shadowRoot); } }; walk(document); return [...all]; });
  assert.deepEqual(without, []);
  assert.ok(await t.run(() => document.querySelectorAll('#at *').length) > 5);
});
// The page of every control in a hand: `demo/`, with the build in `dist/`.
test('on the page of controls no two buttons or rows of them touch on a phone, and what belongs together stands in one row', async () => {
  for (const [width, height] of [[393, 852], [360, 740], [820, 1180]]) {
    await t.open({ viewport: { width, height }, hasTouch: true, isMobile: true }); const go = async (part) => { await t.page.goto(new URL(`/demo/index.html?still&scene=controls&part=${part}`, t.page.url()).href); await t.page.waitForFunction(() => window.pro?.history); await t.wait(300); };
    for (const part of ['numbers', 'press', 'timeline', 'music', 'picture', 'frame']) {
      await go(part); assert.deepEqual(await t.run(() => {
        const all = [...document.querySelectorAll('#app-sheet :is(pro-button, pro-segment, pro-zoom, pro-transport, pro-overview)')].filter((b) => b.checkVisibility() && b.getClientRects().length), out = [];
        for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) { const [p, q] = [a, b].map((x) => x.getBoundingClientRect()), one = a.closest('pro-group'); if (a.closest('figure') !== b.closest('figure') || (one && one === b.closest('pro-group'))) continue; if (Math.max(Math.max(p.left, q.left) - Math.min(p.right, q.right), Math.max(p.top, q.top) - Math.min(p.bottom, q.bottom)) < 4) out.push(`${a.label || a.textContent} and ${b.label || b.textContent}`); }
        return out;
      }), [], `${part} at ${width}`);
      const rows = await t.run(() => [...document.querySelectorAll('#app-sheet .meters')].map((m) => [m.getBoundingClientRect().left, [...m.children].filter((x) => x.localName === 'pro-meter').map((x) => { const r = x.getBoundingClientRect(), a = x.shadowRoot.querySelector('.read'), g = document.createRange(); g.selectNodeContents(a); return [r.top, Math.min(x.shadowRoot.querySelector('.bars').getBoundingClientRect().left, a.hidden ? 1e9 : g.getBoundingClientRect().left)]; })]));
      for (const [left, all] of rows) { assert.equal(new Set(all.map(([top]) => Math.round(top))).size, 1, `${part} at ${width}: the meters stand in one row`); assert.ok(all[0][1] - left < 8, `${part} at ${width}: the first begins at the edge`); }
      if (part === 'frame') assert.equal(rows[0][1].length, 4);
      if (part === 'numbers') assert.deepEqual(await t.run(() => [...document.querySelectorAll('#app-sheet pro-pad')].filter((p) => { const y = (s) => { const r = p.shadowRoot.querySelector(s).getBoundingClientRect(); return r.y + r.height / 2; }; return Math.abs(y('.head .label') - y('.two')) > 2; }).map((p) => p.label)), [], `${width}`);
    }
  }
});
test('on our own page Stop ends the recording, in the room of sounds and in the row of buttons that shows all of them', async () => {
  for (const [where, id] of [['scene=ambient', '#app-room-play'], ['scene=controls&part=timeline', '#tl-deck']]) {
    await t.page.goto(new URL(`/demo/index.html?still&${where}`, t.page.url()).href); await t.page.waitForFunction(() => window.pro?.history); await t.wait(300); await t.run((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), id);
    const press = async (part) => { await t.click(id, `[data-part=${part}]`); await t.wait(60); }, records = () => t.run((s) => document.querySelector(s).shadowRoot.querySelector('[data-part=record]').getAttribute('aria-pressed'), id);
    for (const first of [[], ['play']]) { for (const part of first) await press(part); await press('record'); assert.equal(await records(), 'true', `${id} ${first}`); await press('stop'); assert.equal(await records(), 'false', `${id} ${first}, after Stop`); }
  }
});

test('what a file of ours makes by name, it imports', () => {
  const dir = new URL('../src/elements/', import.meta.url), src = Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(new URL(f, dir), 'utf8')])), home = {};
  for (const f in src) for (const [, n] of src[f].matchAll(/define\('(pro-[a-z-]+)'/g)) home[n] = f;
  const reach = (f, seen = new Set()) => { if (!seen.has(f)) { seen.add(f); for (const [, g] of src[f].matchAll(/(?:from |import |import\()'\.\/([a-z-]+\.js)'/g)) reach(g, seen); } return seen; };
  const missing = Object.keys(src).flatMap((f) => [...src[f].matchAll(/(?:<|createElement\(')(pro-[a-z-]+)/g)].map((m) => m[1]).filter((n) => home[n] && !reach(f).has(home[n])).map((n) => `${n} in ${f}`));
  assert.deepEqual([...new Set(missing)], []);
});

test('the README says how large the library is', () => {
  const said = Number(/([\d.]+) KB gzipped/.exec(readFileSync(new URL('../README.md', import.meta.url), 'utf8'))[1]), is = gzipSync(readFileSync(new URL('../dist/pro-ui.min.js', import.meta.url))).length / 1024; assert.ok(Math.abs(said - is) < is / 20, `${said} KB said, ${is.toFixed(1)} KB built`);
});
