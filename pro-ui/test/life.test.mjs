// How the elements come to life. A page of a server holds its markup before the script,
// React builds a tree and hangs it in at once, and an app may load the parts one by one.
// Each way ends in the same page as putting the markup in when all is there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { onPage, dist } from './tools.mjs';

const t = onPage({ width: 1200, height: 900 });
const PARTS = readdirSync(new URL('../demo/parts/', import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5));
const html = (name) => readFileSync(new URL(`../demo/parts/${name}.html`, import.meta.url), 'utf8');

// What every element drew, and how large it came out.
const look = () => t.page.evaluate(async () => {
  document.fonts.ready.then(() => {}); for (let i = 0; i < 12; i += 1) await new Promise(requestAnimationFrame); await new Promise((r) => setTimeout(r, 300));
  // The order of two attributes says nothing, and neither do a made-up id and a running number.
  const drawn = (n) => [...n.childNodes].map((c) => (c.nodeType === 3 ? c.data : c.nodeType !== 1 || c.localName === 'style' ? '' : `<${c.localName} ${[...c.attributes].filter((a) => !/^(id|for|href|aria-(controls|labelledby|describedby|owns|activedescendant))$/.test(a.name)).map((a) => `${a.name}=${a.value}`).sort().join(' ')}>${drawn(c)}`)).join('').replace(/\d+(\.\d+)?/g, 'n');
  const all = []; const walk = (root, path) => { for (const [i, el] of [...root.children].entries()) { const p = `${path}/${el.localName}:${i}`; if (el.localName.startsWith('pro-') && el.shadowRoot) { const r = el.getBoundingClientRect(); all.push([p, `${Math.round(r.width)} by ${Math.round(r.height)}`, drawn(el.shadowRoot)]); } walk(el, p); } };
  walk(document.querySelector('#at'), ''); return all;
});
const same = (got, want, how) => {
  const by = new Map(got.map(([p, ...r]) => [p, r])), bad = [];
  for (const [p, size, inside] of want) { const g = by.get(p); if (!g) bad.push(`${p} is not alive`); else if (g[0] !== size) bad.push(`${p} is ${g[0]}, not ${size}`); else if (g[1] !== inside) { let i = 0; while (g[1][i] === inside[i]) i += 1; bad.push(`${p} drew …${g[1].slice(Math.max(0, i - 60), i + 60)}… not …${inside.slice(Math.max(0, i - 60), i + 60)}…`); } }
  assert.deepEqual(bad.slice(0, 6), [], `${bad.length} of ${want.length} differ ${how}`);
};
const bare = async () => { await t.page.goto(t.page.url().replace(/blank\.html.*/, 'bare.html')); await t.page.evaluate((d) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${d}pro-ui.css`; document.head.append(l); document.documentElement.dataset.proScheme = 'graphite'; document.body.style.margin = 0; return new Promise((r) => { l.onload = r; }); }, dist); };
const lib = `${dist}pro-ui.js`;

for (const name of PARTS) {
  test(`${name}: markup that was there first`, async () => {
    await t.put(html(name)); const want = await look();
    await bare(); await t.page.evaluate((h) => { document.querySelector('#at').innerHTML = h; }, html(name));
    await t.page.evaluate((l) => import(new URL(l, location.href)), lib);
    same(await look(), want, 'when the script comes last'); assert.deepEqual(t.errors, []);
  });
  test(`${name}: a tree that is built first and hung in at once`, async () => {
    await t.put(html(name)); const want = await look();
    await t.open(); await t.page.evaluate((h) => {
      const made = (from) => { if (from.nodeType !== 1) return from.cloneNode(); const el = from.namespaceURI === 'http://www.w3.org/1999/xhtml' ? document.createElement(from.localName) : from.cloneNode(); for (const a of from.attributes) if (!el.hasAttribute(a.name)) el.setAttribute(a.name, a.value); for (const c of (from instanceof HTMLTemplateElement ? from.content : from).childNodes) el.append(made(c)); return el; };
      document.querySelector('#at').append(...[...new DOMParser().parseFromString(`<body>${h}`, 'text/html').body.childNodes].map(made));
    }, html(name));
    same(await look(), want, 'when it is built first'); assert.deepEqual(t.errors, []);
  });
  test(`${name}: the parts come one by one, the last first`, async () => {
    await t.put(html(name)); const want = await look();
    await bare(); await t.page.evaluate((h) => { document.querySelector('#at').innerHTML = h; }, html(name));
    for (const p of ['frame', 'picture', 'music', 'time', 'press', 'numbers']) await t.page.evaluate((l) => import(new URL(l, location.href)), `${dist}parts/${p}.js`);
    same(await look(), want, 'when the parts come one by one'); assert.deepEqual(t.errors, []);
  });
}

test('a picture of two knobs reads them, whichever of them comes first', async () => {
  await t.put('<pro-device style="width:260px"><pro-display slot="display" label="Filter" x="[name=cutoff]" handle></pro-display><pro-knob name="cutoff" label="Cutoff" max="100" value="40"></pro-knob></pro-device>');
  assert.equal(await t.run(() => document.querySelector('pro-display').shadowRoot.querySelector('.h').getAttribute('aria-valuetext')), 'Cutoff 40');
});
test('the keys of a control that is hidden do nothing', async () => {
  await t.put('<div id="view"><pro-button id="snap" keys="n">Snap</pro-button></div>');
  await t.run(() => { window.ran = 0; document.querySelector('#snap').addEventListener('click', () => { window.ran += 1; }); });
  const ran = () => t.run(() => { const n = window.ran; window.ran = 0; return n; });
  await t.key('n'); assert.equal(await ran(), 1);
  for (const how of ['hidden', 'inert']) {
    await t.run((h) => { const v = document.querySelector('#view'); v.hidden = v.inert = false; v[h] = true; }, how);
    await t.key('n'); assert.equal(await ran(), 0, how);
  }
});
test('a button that opens the palette with its own key opens it once', async () => {
  await t.put('<pro-button id="find" keys="mod+k">Find</pro-button><pro-palette><pro-item value="fit">Fit</pro-item></pro-palette>');
  await t.run(() => document.querySelector('#find').addEventListener('click', () => { document.querySelector('pro-palette').open = true; }));
  await t.key('Control+k'); await t.wait(60);
  assert.equal(await t.get('pro-palette', 'open'), true);
});
test('a closed drawer stays away, whatever the app says about how it is laid out', async () => {
  await t.put('<style>#d { display: flex; }</style><pro-drawer id="d" below="2000" label="Sounds"><p>One</p></pro-drawer>');
  assert.equal(await t.style('#d', null, 'display'), 'none');
  await t.set('#d', { open: true }); await t.wait(60); assert.notEqual(await t.style('#d', null, 'display'), 'none');
});
test('a bar draws no line before its first group, and leaves out what the app hides', async () => {
  await t.put('<style>.no { display: none; }</style><pro-bar style="width:700px"><pro-group id="a" class="no"><pro-button>One</pro-button></pro-group><pro-group id="b"><pro-button>Two</pro-button></pro-group><pro-group id="c"><pro-button>Three</pro-button></pro-group></pro-bar>');
  const lines = () => t.run(() => ['a', 'b', 'c'].map((id) => getComputedStyle(document.querySelector(`#${id}`)).borderLeftWidth));
  assert.deepEqual((await lines()).slice(1), ['0px', '1px']);
  await t.run(() => document.querySelector('#a').classList.remove('no')); await t.wait(120);
  assert.deepEqual(await lines(), ['0px', '1px', '1px']);
});
test('a secret field, a clip and a picker can be watched like a number', async () => {
  await t.put('<pro-text id="t" secret value="a"></pro-text><pro-picker id="p"><pro-item value="one">One</pro-item></pro-picker><pro-clip id="c" start="0" end="4">Clip</pro-clip>');
  await t.run(() => { window.woke = []; for (const id of ['t', 'p', 'c']) { const el = document.querySelector(`#${id}`); (el._after ??= new Set()).add(() => window.woke.push(id)); el.touch(); } });
  await t.wait(60); assert.deepEqual(await t.run(() => window.woke.sort()), ['c', 'p', 't']); assert.deepEqual(t.errors, []);
});

test('nothing stays in memory of what was on the page and went', async () => {
  await t.put(''); const cdp = await t.context.newCDPSession(t.page);
  const names = await t.run(() => Object.keys(ui.names)); assert.ok(names.length > 90);
  await t.run(async (all) => {
    window.gone = []; const at = document.querySelector('#at'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const name of all) for (let i = 0; i < 5; i += 1) { const el = document.createElement(name); el.setAttribute('accepts', 'file:*'); el.setAttribute('label', 'X'); at.append(el); window.gone.push([name, new WeakRef(el)]); }
    await wait(700); const again = [...at.children]; for (const el of again) el.remove(); await wait(50); at.append(...again); await wait(300);
    at.replaceChildren(); again.length = 0; await wait(900);
  }, names);
  // What the browser itself keeps of the last ones, such as what the pointer was on, it lets go of later.
  for (let i = 0; i < 4; i += 1) { await cdp.send('HeapProfiler.collectGarbage'); await t.wait(100); }
  const kept = await t.run(() => Object.entries(Object.groupBy(window.gone.filter(([, r]) => r.deref()), ([n]) => n)).filter(([, l]) => l.length > 1).map(([n, l]) => `${n} ${l.length}`));
  assert.deepEqual(kept, []);
});

test('a picture is drawn again on a sharper screen', async () => {
  await t.put('<pro-wave style="width:300px;height:80px" length="4"></pro-wave><pro-cells style="width:300px;height:100px"></pro-cells>'); await t.wait(200);
  const wide = () => t.run(() => ['pro-wave', 'pro-cells'].map((n) => { const c = document.querySelector(n).shadowRoot.querySelector('canvas'); return Math.round(c.width / c.clientWidth); })); assert.deepEqual(await wide(), [1, 1]);
  const cdp = await t.context.newCDPSession(t.page); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 880, deviceScaleFactor: 2, mobile: false }); await t.wait(300); assert.deepEqual(await wide(), [2, 2]);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false }); await t.wait(300); assert.deepEqual(await wide(), [1, 1]);
});
// An app shows all of a project as soon as it has one, also in a panel that is still shut or
// before the element is on the page. What it asked then is what it finds when the panel opens.
test('what is asked of an element before it has a size is done once it has one, in the order it was asked', async () => {
  const PEAKS = Array.from({ length: 400 }, (_, i) => Math.abs(Math.sin(i / 9)).toFixed(2)).join(','), line = '<pro-timeline id="x" length="60" time="30" style="width:700px;height:200px"><pro-lane label="A"></pro-lane></pro-timeline>';
  const wave = (more = '') => `<pro-wave id="x" length="100" time="50" ${more} peaks="${PEAKS}"></pro-wave>`, stage = '<pro-stage id="x" size="1920x1080" style="height:300px"><pro-box id="b" x="60" y="60" w="20" h="20" selected label="B"></pro-box></pro-stage>', cells = '<pro-cells id="x" mode="notes" length="64" style="height:200px"></pro-cells>';
  const cases = {
    fit: [line, [['fit']]], part: [line, [['fit', 10, 20]]], zoomTo: [line, [['zoomTo', 50, 200]]], reveal: [line, [['zoomTo', 60, 0], ['reveal', 50]]], 'reveal the playhead': [line, [['zoomTo', 60, 0], ['reveal']]], 'in the middle': [line, [['zoomTo', 60, 0], ['reveal', 30, 'middle']]], scrollFrom: [line, [['zoomTo', 40, 0], ['scrollFrom', 12]]], zoomBy: [line, [['zoomBy', 1.4], ['zoomBy', 1.4]]], zoomStep: [line, [['zoomStep', 1]]], 'the last of them': [line, [['reveal', 50], ['zoomTo', 90, 400], ['fit']]],
    'a wave': [wave('zoom="40"'), [['reveal', 50]]], 'a whole wave': [wave(), [['zoomBy', 2]]], 'a wave from a time': [wave('zoom="40"'), [['scrollFrom', 30]]],
    'the chosen box': [stage, [['zoomTo', 'chosen']]], 'every pixel': [stage, [['zoomTo', 100]]], 'a view': [stage, [['viewTo', 80, 10, 10]]], 'twice as near': [stage, [['zoomBy', 2]]],
    notes: [cells, [['zoomBy', 2, 100]]], keys: ['<pro-keyboard id="x" low="0" high="127" style="width:400px"></pro-keyboard>', [['reveal', 100]]], 'a comparison': ['<pro-compare id="x" style="height:200px"><img slot="a" alt="a"><img slot="b" alt="b"></pro-compare>', [['zoomBy', 2, 100, 100]]],
    'an overview': ['<pro-timeline id="tl" length="60" style="width:700px;height:200px"></pro-timeline><pro-overview id="x" for="tl"></pro-overview>', [['span', 10, 20]]], 'its end stays': ['<pro-timeline id="tl" length="60" style="width:700px;height:200px"></pro-timeline><pro-overview id="x" for="tl"></pro-overview>', [['span', 10, 20, 'to']]],
  };
  const after = (html, asks, when) => t.run(async ([markup, calls, how]) => {
    const wait = (ms) => new Promise((r) => { setTimeout(r, ms); }), at = document.querySelector('#at'), box = Object.assign(document.createElement('div'), { style: `width:700px;${how === 'hidden' ? 'display:none' : ''}` }); at.textContent = ''; await wait(20);
    if (how !== 'before') at.append(box); box.innerHTML = markup; if (how === 'before') customElements.upgrade(box); if (how === 'shown') await wait(60);
    const el = box.querySelector('#x'); let wrong = ''; try { for (const [name, ...args] of calls) el[name](...args); } catch (e) { wrong = e.message; }
    if (how === 'hidden') await wait(60); if (how === 'before') at.append(box); box.style.display = ''; await wait(80);
    const tl = box.querySelector('pro-timeline') ?? el, s = tl.shadowRoot.querySelector('.scroll');
    return [wrong, tl.zoom ?? null, tl.zoomX ?? null, tl.from ?? null, tl.panX ?? null, tl.panY ?? null, s?.scrollLeft ?? null, el._shown?.length ? el._shown[0] : null];
  }, [html, asks, when]);
  const bad = [];
  for (const [name, [html, asks]] of Object.entries(cases)) {
    const want = await after(html, asks, 'shown'); assert.equal(want[0], '', name);
    for (const when of ['before', 'hidden']) { const got = await after(html, asks, when); if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${name}, ${when}: ${got} and not ${want}`); }
  }
  assert.deepEqual(bad, []);
});
test('a size that nobody has told a timeline of yet counts in what is asked of it', async () => {
  await t.put('<div id="b" style="display:none;width:700px"><pro-timeline id="tl" length="60" style="height:200px"></pro-timeline></div>');
  const over = await t.run(async () => {
    const tl = document.querySelector('#tl'), b = document.querySelector('#b'), s = tl.shadowRoot.querySelector('.scroll'), out = [], is = async () => { out.push(s.scrollWidth - s.clientWidth); await new Promise((r) => { setTimeout(r, 80); }); out.push(s.scrollWidth - s.clientWidth); };
    tl.fit(); b.style.display = ''; tl.fit(); await is(); b.style.width = '500px'; tl.fit(); await is(); tl.head = 240; tl.length = 90; tl.fit(); await is();
    b.style.display = 'none'; await new Promise((r) => { setTimeout(r, 60); }); tl.length = 10; tl.fit(); b.style.display = ''; await is(); return out;
  });
  assert.deepEqual(over, Array(8).fill(0));
});
test('a timeline that plays where nobody sees it goes on without a fault, and stands at the playhead once it is seen', async () => {
  const bad = [];
  for (const follow of ['page', 'smooth', 'off']) for (const when of ['hidden', 'before', 'shown']) {
    const got = await t.run(async ([how, shut]) => {
      const wait = (ms) => new Promise((r) => { setTimeout(r, ms); }), at = document.querySelector('#at'), box = Object.assign(document.createElement('div'), { style: `width:700px;${shut === 'hidden' ? 'display:none' : ''}` }); at.textContent = '';
      if (shut !== 'before') at.append(box); box.innerHTML = `<pro-timeline id="tl" follow="${how}" length="600" zoom="20" style="height:200px"><pro-lane label="A"></pro-lane></pro-timeline>`; if (shut === 'before') customElements.upgrade(box); await wait(60);
      const tl = box.querySelector('#tl'); let wrong = ''; try { tl.playing = true; tl.time = 3; tl.seek(4); for (let i = 0; i < 20; i += 1) tl.time = 300 + i / 50; } catch (e) { wrong = e.message; }
      if (shut === 'before') at.append(box); box.style.display = ''; await wait(80); const r = tl.$('.scroll').getBoundingClientRect(), x = tl.x(tl.time);
      return [wrong, x >= r.left + tl.view.head - 1 && x <= r.right];
    }, [follow, when]);
    if (got[0] || got[1] !== (follow !== 'off')) bad.push(`${follow}, ${when}: ${got}`);
  }
  assert.deepEqual(bad, []); assert.deepEqual(t.errors, []);
});
