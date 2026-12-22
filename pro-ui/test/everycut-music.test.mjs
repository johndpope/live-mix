// What a close look at every element of the music part found, each held by what is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, ok = assert.ok, clean = () => eq(t.errors, []);
const as = (scheme, scale = 1) => t.run(([s, n]) => { document.documentElement.dataset.proScheme = s; document.documentElement.style.setProperty('--pro-scale', n); }, [scheme, scale]);
const sharp = (scheme = 'graphite', more = {}) => t.open({ deviceScaleFactor: 2, ...more }).then(() => as(scheme));
// The box of a part that lies in the shadow of a part, as `pro-fader >>> .cap`.
const box = (sel, path) => t.run(([s, p]) => { let el = document.querySelector(s); for (const q of p.split(' >>> ')) el = el.shadowRoot.querySelector(q); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, b: r.bottom }; }, [sel, path]);
const levels = (of) => t.run((all) => { for (const [id, v] of Object.entries(all)) document.getElementById(id).setLevels(v); }, of);

// Strips and mixers.
test('a meter of one channel or two stands inside its strip, whatever its width, and its peak ends where it ends', async () => {
  for (const size of ['mouse', 'finger']) {
    await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); const u = size === 'finger' ? 1.4 : 1;
    await t.put(`<div style="display:flex;height:420px">${['', 'narrow', 'wide', 'kind="master"', 'kind="master" narrow'].map((how, i) => `<pro-strip id="a${i}" label="A" ${how}></pro-strip><pro-strip id="b${i}" label="B" ${how}></pro-strip>`).join('')}</div>`);
    await levels(Object.fromEntries(Array.from({ length: 5 }, (_, i) => [[`a${i}`, { level: -9 }], [`b${i}`, { level: -9, right: -8 }]]).flat())); await t.wait(120);
    for (const id of Array.from({ length: 5 }, (_, i) => [`#a${i}`, `#b${i}`]).flat()) {
      const s = await t.at(id), m = await box(id, 'pro-meter >>> .bars'), cap = await box(id, 'pro-fader >>> .cap'), peak = await box(id, '.peak');
      ok(m.r <= s.r - 1 && cap.l >= s.l + 1, `${size} ${id}: ${cap.l} to ${m.r} in ${s.l} to ${s.r}`); near(peak.r, m.r, 1.6 * u);
    }
  }
  clean();
});
test('a mixer that is put away and shown again stands as it stood, and draws none of its strips anew', async () => {
  await t.put(`<div id="p" style="width:900px;height:480px"><pro-mixer style="height:100%">${[1, 2, 3].map((n) => `<pro-strip label="Voice ${n}" db="-3"></pro-strip>`).join('')}<pro-strip kind="master" label="Master"></pro-strip></pro-mixer></div>`); await t.wait(150);
  await t.run(() => { window.said = 0; const eye = new MutationObserver((all) => { window.said += all.filter((m) => m.target.className !== 'to' && (m.type === 'attributes' || [...m.addedNodes].some((n) => n.localName))).length; }); for (const s of document.querySelectorAll('pro-mixer, pro-strip')) { eye.observe(s, { attributes: true }); eye.observe(s.shadowRoot, { attributes: true, childList: true, characterData: true, subtree: true }); } });
  const how = () => t.run(() => [...document.querySelectorAll('pro-strip')].map((s) => s.shadowRoot.querySelector('.fade').getBoundingClientRect().height)), was = await how(); ok(was.every((h) => h > 100), was.join());
  for (const away of ['none', '', 'none', '']) { await t.run((d) => { document.querySelector('#p').style.display = d; }, away); await t.wait(80); }
  eq(await how(), was); eq(await t.run(() => window.said), 0);
  await t.run(() => { document.querySelector('#p').style.display = 'none'; }); await t.wait(60); await t.run(() => { const p = document.querySelector('#p'); p.style.height = '240px'; p.style.display = ''; }); await t.wait(120); ok((await how()).every((h, i) => h < was[i]), 'one that comes back lower is measured anew');
  clean();
});
test('the figures of a strip with M and S are lines under them, and each keeps its word', async () => {
  await t.put('<pro-strip id="s" label="Master" kind="master" style="height:440px"></pro-strip>'); await t.set('#s', { figures: [{ label: 'Now', value: -14.2 }, { label: 'Short', value: -15 }, { label: 'Whole', value: -16 }] }); await t.wait(80);
  const m = await box('#s', '[data-k=muted]'), f = await box('#s', '.figures'); ok(f.t >= m.b, 'under the buttons'); ok(m.w > 30, 'M is as wide as it was');
  ok(await t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('dt')].every((x) => x.clientWidth > 0 && x.scrollWidth <= x.clientWidth)), 'no word is cut');
  await t.set('#s', { wide: true }); await t.wait(80); eq(new Set(await t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('.figures div')].map((x) => Math.round(x.getBoundingClientRect().top)))).size, 1, 'beside each other where there is room');
  // The words would be read as one sentence with only a space between them, so all the room that is over stands there.
  await t.run(() => { const s = document.querySelector('#s'); s.style.width = '184px'; s.figures = [{ label: 'Integrated', value: -14.2 }, { label: 'Short-term', value: -15 }, { label: 'True peak', value: -1.5 }]; }); await t.wait(80);
  const [between, ends] = await t.run(() => { const r = document.querySelector('#s').shadowRoot, all = r.querySelector('.figures').getBoundingClientRect(), at = [...r.querySelectorAll('.figures dt')].map((x) => { const g = document.createRange(); g.selectNodeContents(x); return g.getBoundingClientRect(); }); return [at.slice(1).map((x, i) => x.left - at[i].right), [at[0].left - all.left, all.right - at[2].right]]; });
  ok(between.every((x) => x > 5.5), String(between)); near(between[0], between[1]); near(ends[0], 0); near(ends[1], 0); clean();
});
test('a peak that went over is read on a strip that is muted', async () => {
  for (const scheme of ['graphite', 'paper']) { await sharp(scheme); await t.put('<pro-strip id="s" label="A" muted style="height:400px"></pro-strip>'); await levels({ s: { level: 3 } }); await t.wait(80); const [r] = await t.reads('#s'); ok(r.text.includes('3.0') && r.least >= 4.5, `${scheme} ${JSON.stringify(r)}`); }
  clean();
});
test('what has the focus on a strip that is muted has the ring of every other', async () => {
  await t.put('<pro-strip id="s" label="A" muted style="height:400px"></pro-strip>'); const accent = await t.colour('accent'), ring = () => t.run(() => { let a = document.activeElement; while (a.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return getComputedStyle(a).outlineColor.match(/\d+/g).map(Number); });
  await t.focus('#s'); await t.key('Tab'); eq(await ring(), accent, 'pan'); await t.key('Tab'); eq(await ring(), accent, 'peak'); clean();
});
test('strips that lie have the knob, the names and the buttons of all of them on one line', async () => {
  await t.put('<pro-mixer as-rows style="width:520px"><pro-strip id="a" label="A"></pro-strip><pro-strip id="m" label="Master" kind="master"></pro-strip></pro-mixer>'); await t.wait(80);
  const row = await t.at('#a'), dial = await box('#a', '.pan pro-knob >>> .dial'); near(dial.y, row.y, 1);
  for (const part of ['.name span', '[data-k=muted]']) near((await box('#a', part)).l, (await box('#m', part)).l, 0.6); clean();
});
test('a short strip that lies shows the whole light of its meter under a finger', async () => {
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put('<div style="width:420px"><pro-strip id="s" flat label="Drums"></pro-strip></div>'); await t.wait(120);
  ok(await t.run(() => document.querySelector('#s').hasAttribute('data-short'))); const light = await box('#s', 'pro-meter >>> .over'), fade = await box('#s', '.fade'); ok(light.r <= fade.r, `${light.r} in ${fade.r}`); clean();
});
test('the name of a strip is typed where it stands, and the name of a group stays in sight as its strips scroll', async () => {
  await t.put(`<pro-mixer id="m" style="width:260px;height:420px">${['a', 'b', 'c', 'd', 'e'].map((x) => `<pro-strip id="${x}" label="${x}" ${/[abc]/.test(x) ? 'group="Rhythm"' : ''}></pro-strip>`).join('')}</pro-mixer>`); await t.wait(80);
  await t.run(() => document.querySelector('#a').rename()); eq(await t.style('#a', 'input.rename', 'textAlign'), 'center'); await t.key('Escape');
  await t.run(() => { document.querySelector('#m').shadowRoot.querySelector('.view').scrollLeft = 120; }); await t.wait(60); const view = await box('#m', '.view'), name = await box('#m', '.groups span'); ok(name.l >= view.l && name.r <= view.r, `${name.l} to ${name.r} in ${view.l}`); clean();
});
test('a button of ours that a mixer offers is drawn once and whole', async () => {
  await t.put('<pro-mixer id="m" style="height:300px"><pro-button id="b" slot="offer">Add a track</pro-button></pro-mixer>'); await t.wait(60); eq(await t.style('#b', null, 'borderTopWidth'), '0px'); ok(await t.run(() => { const x = document.querySelector('#b').shadowRoot.querySelector('button'); return x.scrollWidth <= x.clientWidth; }), 'its words are whole'); clean();
});

// Devices and chains.
const inkOf = async (sel, part) => (await t.style(sel, part, 'color')).match(/[\d.]+/g).slice(0, 3).map(Number);
const PRESET = '<pro-select slot="preset" bare label="Preset" value="Warm voice"><option>Warm voice<option>Loud</pro-select><pro-button slot="tools" bare icon="copy" label="Compare"></pro-button>';
const touch = async () => { const cdp = await t.context.newCDPSession(t.page), send = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] }); return { down: (p) => send('touchStart', { x: p.x, y: p.y }), up: () => send('touchEnd') }; };
test('a head too narrow for all it holds puts its presets under it, then leaves out its menu, and nothing lies over anything', async () => {
  for (const [size, widths] of [['mouse', [320, 260, 200, 150, 110]], ['finger', [320, 260, 200]]]) for (const w of widths) {
    await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put(`<pro-device id="d" kind="Compressor" style="width:${w}px">${PRESET}</pro-device>`); await t.wait(80);
    const parts = await t.run(() => { const d = document.querySelector('#d'), q = (s) => d.shadowRoot.querySelector(s); return [q('.power'), q('.title'), ...d.querySelectorAll('[slot=preset], [slot=tools]'), q('.more button'), q('.fold')].map((n) => n.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round)); });
    const d = await t.at('#d'); for (const [i, a] of parts.entries()) { ok(a[2] <= d.r && a[0] >= d.l, `${size} ${w}: part ${i} stands outside`); for (const [j, b] of parts.entries()) ok(j <= i || a[2] <= b[0] + 1 || b[2] <= a[0] + 1 || a[3] <= b[1] + 1 || b[3] <= a[1] + 1, `${size} ${w}: ${i} lies over ${j}`); }
    const power = await t.at('#d', '.power'), fold = await t.at('#d', '.fold'); near(power.y, fold.y, 1);
  }
  clean();
});
test('a name has all the room that nothing else takes', async () => {
  await t.put('<div style="width:160px"><pro-chain down><pro-device id="d" kind="Compressor" open="false" summary="−18 dB"></pro-device></pro-chain></div>'); await t.wait(80);
  const [name, more] = [await box('#d', '.title b'), await box('#d', '.more button')]; ok(more.l - name.r < 14, `${more.l - name.r} are left`); clean();
});
test('a device that is off with a reason says it beside its name, and its name is off with the rest', async () => {
  await t.put('<pro-device id="d" kind="EQ" disabled why="Frozen" style="width:260px"></pro-device>'); eq(await t.run(() => document.querySelector('#d').shadowRoot.querySelector('.sum').innerText), 'Frozen'); eq(await inkOf('#d', '.title b'), await t.colour('off')); clean();
});
test('folded, a device still shows that it is missing, has failed or works', async () => {
  const seen = async (id) => [await inkOf(id, '.title b'), await t.run((i) => { const s = document.querySelector(i).shadowRoot.querySelector('.sum'); return s.checkVisibility() && Boolean(s.querySelector('.s').firstElementChild); }, id)], D = '<pro-device id="ok" kind="EQ" open="false"></pro-device><pro-device id="gone" kind="EQ" open="false" missing></pro-device><pro-device id="bad" kind="EQ" open="false" failed="It stopped"></pro-device><pro-device id="busy" kind="EQ" open="false" busy></pro-device>';
  for (const how of [`<pro-chain>${D}</pro-chain>`, `<div style="width:240px"><pro-chain down>${D}</pro-chain></div>`, `<div style="width:80px"><pro-chain down>${D}</pro-chain></div>`]) {
    await t.put(how); await t.wait(80); const text = await t.colour('text'), danger = await t.colour('danger'); eq(await seen('#ok'), [text, false]); eq(await seen('#gone'), [danger, true]); eq(await seen('#bad'), [danger, true]); eq(await seen('#busy'), [text, true]);
  }
  clean();
});
test('a menu asked for by a key stands on its first line', async () => {
  await t.put('<pro-device id="d" kind="EQ"></pro-device>'); await t.focus('#d'); await t.key('Shift+F10'); await t.wait(80); eq(await t.run(() => document.querySelector('#d').shadowRoot.activeElement?.textContent), 'Rename'); clean();
});
test('a finger that lies on the power sign opens the menu, and turns nothing off', async () => {
  await t.open({ hasTouch: true }); await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put('<div style="width:200px"><pro-chain down><pro-device id="a" kind="Gate" open="false"></pro-device><pro-device id="b" kind="Limiter" open="false"></pro-device></pro-chain></div>'); const f = await touch();
  for (const id of ['#a', '#b', '#a']) { const p = await t.at(id, '.power'); await f.down(p); await t.wait(700); await f.up(); await t.wait(120); eq([await t.get(id, 'on'), await t.run((i) => document.querySelector(i).shadowRoot.querySelector('pro-menu').open, id)], [true, true], id); await t.key('Escape'); await t.wait(150); }
  const p = await t.at('#a', '.power'); await f.down(p); await f.up(); await t.wait(120); eq(await t.get('#a', 'on'), false, 'the next tap is one'); clean();
});
test('the ring of a device in a chain is whole', async () => {
  await sharp(); await t.put('<pro-chain><pro-device id="d" kind="EQ"></pro-device></pro-chain>'); await t.focus('#d'); await t.key('Shift+Tab', 'Tab'); const d = await t.at('#d'), view = await box('pro-chain', '.view'); for (const by of [d.t - view.t, d.l - view.l, view.b - d.b]) ok(by >= 4, `${by} for a ring of 4`); clean();
});
test('the + of a chain that is off is off, and without words its sign stands in the middle', async () => {
  await t.put('<pro-chain id="c" disabled why="Frozen"></pro-chain><pro-chain id="d" plus=""></pro-chain>'); await t.wait(60); eq(await inkOf('#c', '.plus'), await t.colour('off')); const b = await box('#d', '.plus'), i = await box('#d', '.plus .icon'); near(b.x, i.x); clean();
});

// Pictures that are dragged: a display, an EQ and what a compressor does.
const PAINTED = async (more, w = 200, slots = '') => { await t.put(`<div style="padding:60px"><pro-knob id="x" label="Cutoff" value="50"></pro-knob><pro-knob id="y" label="Peak" value="50"></pro-knob><pro-display id="d" label="Filter" x="#x" y="#y" handle height="90" style="width:${w}px" ${more}>${slots}</pro-display></div>`); await t.run(() => { document.querySelector('#d').paint = (g, { w: W, h, colour }) => { g.fillStyle = colour('accent'); g.fillRect(0, h / 2, W, h / 2); }; }); await t.wait(80); };
const told = () => t.run(() => { const r = document.querySelector(':popover-open')?.getBoundingClientRect(); return r && { t: r.top, b: r.bottom, l: r.left, r: r.right }; });
const hues = (list) => list.filter(([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) > 24);
// Every colour that is drawn in this box, from a picture of it.
const drawnIn = async (r) => { const at = []; for (let x = r.l + 3; x < r.r - 2; x += 3) for (let y = r.t + 3; y < r.b - 2; y += 3) at.push([x, y]); return t.colours(at, 1, 1); };
test('what stands at the foot of a display shares one line, however long it is', async () => {
  await PAINTED('caption="A caption that is far too long for this"', 180, '<span slot="over">12.4 kHz</span>'); const a = await box('#d', '.caption'), b = await t.at('[slot=over]'), d = await t.at('#d');
  ok(a.r <= b.l && b.r <= d.r && a.l >= d.l, `${a.l} to ${a.r}, ${b.l} to ${b.r}`); near(a.b, b.b, 1.5); clean();
});
test('a handle at the end of its way is seen whole, on a display and on an EQ', async () => {
  await PAINTED(''); const inside = (h, b, by) => ok(h.x - by >= b.l && h.x + by <= b.r && h.y - by >= b.t && h.y + by <= b.b, JSON.stringify([h, b]));
  for (const [x, y] of [[0, 0], [100, 100]]) { await t.set('#x', { value: x }); await t.set('#y', { value: y }); await t.wait(60); inside(await t.at('#d', '.h'), await t.at('#d', '.box'), 7); }
  await t.put('<pro-eq id="q" style="width:400px"><pro-band freq="20" gain="18"></pro-band><pro-band freq="20000" gain="-18"></pro-band></pro-eq>'); await t.wait(60); for (const i of [0, 1]) inside(await t.at('#q', `[data-i="${i}"]`), await t.at('#q', '.box'), 9); clean();
});
test('a picture that is off has no colour left in it: a display, an EQ and dynamics', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await as(scheme); await PAINTED('disabled'); eq(hues(await drawnIn(await t.at('#d', '.box'))), [], `${scheme} display`);
    await t.put('<div style="padding:20px"><pro-eq id="q" disabled style="width:400px"><pro-band freq="200" gain="9" selected></pro-band><pro-band freq="4000" gain="-9"></pro-band></pro-eq><pro-dynamics id="c" disabled threshold="-30" ratio="4" reduction="9" input="-12"></pro-dynamics></div>'); await t.wait(100);
    eq(hues(await drawnIn(await t.at('#q', '.box'))), [], `${scheme} EQ`); eq(hues(await drawnIn(await t.at('#c'))), [], `${scheme} dynamics`);
  }
  clean();
});
test('a number told on a drag never lies over the handle that is dragged', async () => {
  const clear = async (from, sel, part, dy) => { await t.dragBy(from, 6, dy, { hold: true }); await t.wait(40); const [r, a] = [await told(), await t.at(sel, part)]; ok(r, 'it is told'); ok(r.b <= a.y - 7 || r.t >= a.y + 7 || r.r < a.x - 7 || r.l > a.x + 7, `${sel} ${JSON.stringify([r, a])}`); await t.page.mouse.up(); await t.wait(40); };
  await PAINTED(''); const d = await t.at('#d', '.box'); await clear({ x: d.x + 4, y: d.y + 20 }, '#d', '.h', -4);
  await t.put('<div style="padding:90px 20px"><pro-eq id="q" style="width:400px"><pro-band freq="1000" gain="3"></pro-band></pro-eq><pro-dynamics id="c" threshold="-30" ratio="4"></pro-dynamics></div>'); await t.wait(60);
  const e = await t.at('#q', '[data-i="0"]'), c = await t.at('#c', '[data-k=ratio]'); await clear({ x: e.x, y: e.y + 9 }, '#q', '[data-i="0"]', 6); await clear({ x: c.x - 6, y: c.y + 20 }, '#c', '[data-k=ratio]', 4); clean();
});
test('an EQ of a small range has numbers beside its lines', async () => {
  const says = () => t.run(() => [...document.querySelector('#q').shadowRoot.querySelectorAll('.db')].map((x) => x.textContent));
  await t.put('<pro-eq id="q" range="6" style="width:400px"></pro-eq>'); await t.wait(60); eq(await says(), ['−3', '0', '+3 dB']); await t.set('#q', { range: 3 }); await t.wait(60); ok((await says()).includes('+2 dB'), (await says()).join()); await t.set('#q', { range: 18 }); await t.wait(60); ok((await says()).includes('+12 dB'), (await says()).join()); clean();
});
test('the band that is chosen is told from the one under the pointer', async () => {
  await t.put('<div style="padding:20px"><pro-eq id="q" style="width:400px"><pro-band freq="200" gain="6" selected></pro-band><pro-band freq="4000" gain="-6"></pro-band></pro-eq></div>'); const p = await t.at('#q', '[data-i="1"]'); await t.page.mouse.move(p.x, p.y); await t.wait(150);
  const [at, over] = [await t.style('#q', '.at span', 'boxShadow'), await t.style('#q', '[data-i="1"] span', 'boxShadow')]; assert.notEqual(at, over); clean();
});
test('a band added by a double-click is the chosen one, and when it goes the next has the focus', async () => {
  await t.put('<div style="padding:20px"><pro-eq id="q" style="width:400px"><pro-band freq="200" gain="6"></pro-band></pro-eq></div>');
  await t.run(() => { const q = document.querySelector('#q'); q.addEventListener('add', (e) => { const b = document.createElement('pro-band'); b.freq = e.detail.freq; b.gain = e.detail.gain; q.append(b); }); q.addEventListener('remove', (e) => q.bands[e.detail.band ?? e.detail.value]?.remove()); });
  const r = await t.at('#q', '.box'), on = () => t.run(() => { const q = document.querySelector('#q'); return [q.bands.length, q.bands.indexOf(q.chosen), q.shadowRoot.activeElement?.dataset.i]; }); await t.page.mouse.dblclick(r.l + 280, r.t + 40); await t.wait(80); eq(await on(), [2, 1, '1']);
  await t.key('Delete'); await t.wait(80); eq(await on(), [1, 0, '0']); clean();
});
test('the words under dynamics are clear of a handle at the foot of its picture', async () => {
  await t.put('<div style="padding:20px"><pro-dynamics id="c" threshold="-60" ratio="4" style="width:150px"></pro-dynamics></div>'); await t.wait(80); const h = await t.at('#c', '[data-k=threshold]'), w = await box('#c', '.says p'); ok(w.t + 2 >= h.y + 6.5, `${w.t} under ${h.y}`); clean();
});
test('Shift and an arrow move a ratio, and the end of an expander goes with the hand to the side', async () => {
  await t.put('<div style="padding:20px"><pro-dynamics id="c" threshold="-30" ratio="2"></pro-dynamics></div>'); await t.run(() => document.querySelector('#c').shadowRoot.querySelector('[data-k=ratio]').focus()); await t.key('Shift+ArrowUp'); near(await t.get('#c', 'ratio'), 2.1, 0.001);
  await t.put('<div style="padding:20px"><pro-dynamics id="c" kind="expand" threshold="-20" ratio="2"></pro-dynamics></div>'); await t.wait(60); const h = await t.at('#c', '[data-k=ratio]'); await t.dragBy(h, 20, 0, { hold: true }); await t.wait(40); const n = await t.at('#c', '[data-k=ratio]'); ok(n.x - h.x > 8, `${n.x - h.x} of 20`); await t.page.mouse.up(); clean();
});

// Envelopes.
test('the fields of an envelope never lie over each other, and stand in rows that are alike', async () => {
  for (const [size, u] of [['mouse', 1], ['finger', 1.4]]) for (const [w, holds, rows] of [[160, '', 2], [260, '', 2], [300, '', 1], [260, 'holds', 2], [400, 'holds', 1]]) {
    await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put(`<div style="width:${w * u}px"><pro-envelope id="e" fields ${holds}></pro-envelope></div>`); await t.wait(80);
    const e = await t.at('#e'), all = await t.run(() => [...document.querySelector('#e').shadowRoot.querySelectorAll('pro-field')].map((f) => { const i = f.shadowRoot.querySelector('input'), r = f.getBoundingClientRect(), n = f.shadowRoot.firstElementChild.getBoundingClientRect(); return { l: r.left, r: Math.max(r.right, n.right), t: Math.round(r.top), whole: i.scrollWidth <= i.clientWidth + 1 }; }));
    eq(new Set(all.map((f) => f.t)).size, rows, `${size} ${w} ${holds}`); all.forEach((f, i) => { ok(f.whole && f.r <= e.r + 0.5, `${size} ${w}: ${i}`); if (all[i + 1]?.t === f.t) ok(f.r <= all[i + 1].l, `${size} ${w}: ${i} lies over the next`); });
  }
  clean();
});
test('an envelope that is off is grey, its bends and voices too', async () => {
  await t.put('<div style="padding:20px;width:300px"><pro-envelope id="e" disabled curve></pro-envelope></div>'); await t.set('#e', { now: [0.3] }); await t.wait(80); eq(hues(await drawnIn(await t.at('#e', '.box'))), []); eq(await t.style('#e', '.dot', 'backgroundColor').then((c) => c.match(/\d+/g).map(Number)), await t.colour('off')); clean();
});
test('a corner of an envelope is seen while it is dragged, and says what its field says', async () => {
  await t.put('<div style="padding:90px 20px;width:300px"><pro-envelope id="e" attack=".1" decay=".5" sustain=".6" fields></pro-envelope></div>'); for (const [k, dy] of [['attack', 8], ['decay', 9]]) {
    await t.dragBy(await t.at('#e', `[data-k=${k}]`), 12, dy, { hold: true }); await t.wait(60); const [r, a] = [await told(), await t.at('#e', `[data-k=${k}]`)]; ok(r.b <= a.y - 7, `${k} ${JSON.stringify([r, a])}`);
    if (k === 'decay') { const s = await t.run(() => document.querySelector('#e').shadowRoot.querySelector('[name=sustain]').text); ok(/^\d+%$/.test(s) && (await t.run(() => document.querySelector(':popover-open').textContent)).endsWith(s), s); } await t.page.mouse.up(); await t.wait(40);
  }
  clean();
});
test('a key moves a time of an envelope by what is read of it at least', async () => {
  await t.put('<pro-envelope id="e" attack="0"></pro-envelope>'); await t.run(() => document.querySelector('#e').shadowRoot.querySelector('[data-k=attack]').focus()); const says = () => t.run(() => document.querySelector('#e').shadowRoot.activeElement.getAttribute('aria-valuetext'));
  await t.key('ArrowRight'); eq(await says(), 'Attack 0.1 ms'); await t.key('Shift+ArrowRight'); eq(await says(), 'Attack 0.2 ms'); await t.key('ArrowLeft', 'ArrowLeft', 'ArrowLeft'); eq(await t.get('#e', 'attack'), 0); clean();
});

// Bars.
test('bars stay inside their box, however many there are', async () => {
  for (const n of [8, 40, 64]) { await t.put(`<div style="width:160px"><pro-bars id="b" label="B" values="${Array(n).fill('.5').join(' ')}"></pro-bars></div>`); await t.wait(80); const b = await t.at('#b', '.box'), last = await t.at('#b', '.bar:last-child'); ok(last.r <= b.r && last.w > 1, `${n}: ${last.r} in ${b.r}`); } clean();
});
test('a number is typed on bars that have no name, and is seen while it is typed', async () => {
  await t.put('<div style="padding:20px;width:300px"><pro-bars id="b" values=".5 .5 .5 .5"></pro-bars></div>'); const high = (await t.at('#b')).h; await t.key('Tab'); await t.wait(60);
  const n = await t.at('#b', '.n'), b = await t.at('#b', '.box'); ok(n.w > 20 && n.l > b.x && n.r <= b.r && n.t >= b.t, 'its number is in the corner'); await t.page.keyboard.type('0.9'); await t.wait(40); ok((await t.at('#b', '.n input')).w > 40); await t.key('Enter'); eq(await t.get('#b', 'values'), '0.9 0.5 0.5 0.5'); eq((await t.at('#b')).h, high, 'and nothing moved');
  await t.key('End'); await t.wait(40); ok((await t.at('#b', '.n')).r < b.x, 'in the other corner for the bars it would lie over'); clean();
});
test('the number of a bar is clear of a long name, and is that of the end while the end is moved', async () => {
  await t.put('<div style="padding:20px;width:260px"><pro-bars id="b" label="A name that is far longer than there is room for" values=".5 .5 .5 .5" taken="3"></pro-bars></div>'); await t.key('Tab'); await t.wait(60); const says = () => t.run(() => document.querySelector('#b').shadowRoot.querySelector('.n').textContent);
  ok((await t.at('#b', '.n')).l - (await t.at('#b', '.label')).r >= 6); eq(await says(), 'Step 1  0.50'); await t.key('Tab'); eq(await says(), '3 in use'); await t.key('ArrowLeft'); await t.wait(40); eq(await says(), '2 in use'); await t.key('Shift+Tab'); eq(await says(), 'Step 1  0.50'); clean();
});
test('bars that are off are off with their names, their end and their number', async () => {
  await t.put('<div style="padding:20px;width:260px"><pro-bars id="b" label="Off" disabled why="Frozen" names="C,D,E,F" values=".5 .5 .5 .5" taken="3"></pro-bars></div>'); const off = await t.colour('off'); await t.key('Tab'); eq(await inkOf('#b', '.names span'), off); eq(await inkOf('#b', '.n'), off); eq((await t.style('#b', '.end', 'backgroundColor')).match(/\d+/g).map(Number), off); clean();
});

// What moves by itself.
test('the handle of a wave lies on the wave, whole, and its number is that of the knob', async () => {
  for (const [shape, more] of [['triangle', ''], ['sine', 'depth="60"'], ['saw', 'phase="90"'], ['custom', ''], ['square', '']]) {
    await t.put(`<div style="padding:80px 20px"><pro-lfo id="l" shape="${shape}" ${more} rate="2.5"></pro-lfo></div>`); await t.wait(150); const h = await t.at('#l', '.h'), b = await t.at('#l', '.box'); ok(h.y - 7 >= b.t && h.y + 7 <= b.b, `${shape} is cut`);
    const y = await t.run((x) => { const p = document.querySelector('#l').shadowRoot.querySelector('.way'), m = p.getScreenCTM(); let best; for (let i = 0; i <= p.getTotalLength(); i += 0.25) { const q = p.getPointAtLength(i).matrixTransform(m); if (!best || Math.abs(q.x - x) < Math.abs(best.x - x)) best = q; } return best.y; }, h.x); near(h.y, y, shape === 'square' ? 2.5 : 1.5);
  }
  const b = await t.at('#l', '.box'); await t.dragBy({ x: b.x, y: b.y }, 20, 0, { hold: true }); await t.wait(80); const [a, k] = await t.run(() => [document.querySelector(':popover-open').textContent, document.querySelector('#l').shadowRoot.querySelector('[data-k=rate]').text]); eq(a, `Rate ${k}`); await t.page.mouse.up(); clean();
});
test('the power sign of a wave ends where its picture ends, and its ring is whole', async () => {
  for (const [size, w] of [['mouse', 16], ['finger', 22.4]]) { await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put('<div style="padding:20px"><pro-lfo id="l"></pro-lfo></div>'); await t.wait(100); const i = await t.at('#l', '.power i'), b = await t.at('#l', '.box'), p = await t.at('#l', '.power'); near(i.w, w, 0.5); ok(i.r <= b.r + 0.6 && b.r - i.r < 6, `${size} ${i.r} ${b.r}`); const by = parseFloat(await t.style('#l', '.power', '--pro-ring-offset') || 0); ok(p.w); await t.run(() => document.querySelector('#l').shadowRoot.querySelector('.power').focus()); await t.key('Shift+Tab', 'Tab'); const o = parseFloat(await t.style('#l', '.power', 'outlineOffset')); ok(p.b + o + 2 <= b.t + 0.5, `${size}: the ring ends at ${p.b + o + 2}, the picture begins at ${b.t}, ${by}`); }
  clean();
});
test('a plug with a long name stays in its place, and one that is off has no colour', async () => {
  await t.put('<div style="padding:20px;width:90px"><pro-mod id="m" label="A name that is far too long" color="2"></pro-mod></div><div style="padding:20px"><pro-mod id="o" label="Off" color="5" disabled></pro-mod></div>'); const m = await t.at('#m'), c = await t.at('#m', '.chip'), p = await t.at('#m', '.plug'); ok(m.w <= 90 && c.r <= m.r + 0.5 && p.r <= c.r + 0.5 && p.w >= 20, JSON.stringify([m.w, c.r, p.r]));
  eq(hues(await drawnIn(await t.at('#o', '.chip'))), []); clean();
});
test('while a plug waits, the control under the pointer is told from the others', async () => {
  await t.put('<div style="padding:60px"><pro-mod id="m" label="LFO"></pro-mod><pro-knob id="a" label="A"></pro-knob><pro-knob id="b" label="B"></pro-knob></div>'); await t.click('#m', '.plug'); const b = await t.at('#b'), how = () => t.run(() => ['a', 'b'].map((i) => document.getElementById(i).dataset.proDrop)); eq(await how(), ['can', 'can']); await t.page.mouse.move(b.x, b.y); eq(await how(), ['can', 'over']); await t.page.mouse.move(b.x, 5); eq(await how(), ['can', 'can']); clean();
});
test('how far a plug moves a knob is seen on the knob while it is set', async () => {
  await t.put('<div style="padding:90px 60px"><pro-mod id="m" label="LFO"></pro-mod><pro-knob id="a" label="A"></pro-knob></div>'); const p = await t.at('#m', '.plug'), k = await t.at('#a', '.dial'); await t.drag(p, k, { hold: true }); await t.wait(200); await t.page.mouse.move(k.x + 4, k.y - 10); await t.wait(40); const r = await t.run(() => { const x = [...document.querySelectorAll(':popover-open')].find((n) => /%/.test(n.textContent)).getBoundingClientRect(); return { b: x.bottom, t: x.top }; }); ok(r.b <= k.t || r.t >= k.b, JSON.stringify([r, k])); await t.page.mouse.up(); clean();
});

// Ties to hardware.
const MAPPED = '<div style="padding:40px 20px"><div id="z"><pro-knob name="a" label="A"></pro-knob><pro-knob name="b" label="B"></pro-knob><div style="padding-top:12px"><pro-slider name="c" label="C" style="width:300px"></pro-slider></div></div><div style="width:560px"><pro-map id="m" for="#z" list></pro-map></div></div>';
const deep = () => t.run(() => { const a = document.querySelector('#m').shadowRoot.activeElement; return a && `${a.classList[0] ?? a.localName}${a.dataset.k ? `.${a.dataset.k}` : ''} ${a.name || a.value}`; });
test('a control that was tied keeps the focus on its box, beside a list that has its name too', async () => {
  await t.put(MAPPED); await t.run(() => { const m = document.querySelector('#m'); m.addEventListener('learn', (e) => m.bind(e.detail.name, 'CC 1')); m.turn(true); }); await t.wait(80); await t.click('[name=b]'); await t.wait(80); eq(await deep(), 'box b'); await t.key('ArrowLeft'); eq(await deep(), 'box a'); clean();
});
test('the list of what is tied keeps the focus as it is drawn anew, and hands it on where a line goes', async () => {
  await t.put(MAPPED); await t.run(() => { const m = document.querySelector('#m'); m.bindings = ['a', 'b', 'c'].map((name, i) => ({ name, source: `CC ${i}`, min: 0, max: 90 })); m.addEventListener('input', () => { m.bindings = m.bindings; }); }); await t.wait(80);
  await t.run(() => document.querySelector('#m').shadowRoot.querySelectorAll('.x')[1].focus()); await t.key('Enter'); await t.wait(60); eq(await deep(), 'x c'); await t.key('Enter'); await t.wait(60); eq(await deep(), 'x a');
  await t.run(() => document.querySelector('#m').shadowRoot.querySelector('[data-k=max]').focus()); await t.key('ArrowUp'); await t.wait(900); eq(await deep(), 'pro-field.max a'); eq((await t.get('#m', 'bindings'))[0].max, 91); await t.run(() => document.querySelector('#m').shadowRoot.querySelector('.x').focus()); await t.key('Enter'); await t.wait(60); eq(await deep(), 'list undefined'); clean();
});
test('a source with a longer name is read whole in the list', async () => {
  await t.put(MAPPED); await t.set('#m', { bindings: [{ name: 'a', source: 'CC 21 on channel 10' }] }); await t.wait(80); ok(await t.run(() => { const s = document.querySelector('#m').shadowRoot.querySelector('.src'); return s.scrollWidth <= s.clientWidth && s.title === 'CC 21 on channel 10'; })); clean();
});
test('the question of one control takes no box from the control under it', async () => {
  await t.put(MAPPED); await t.run(() => { const m = document.querySelector('#m'); m.turn(true); m.wait('b'); }); await t.wait(400); const c = await t.at('[name=c]'), a = await t.at('#m', '.ask'); ok(a.l < c.x && a.r > c.x && a.b > c.y, 'the question lies over the middle of it'); eq(await t.run(() => document.querySelector('#m').shadowRoot.querySelector('.box[value=c]').hidden), false); clean();
});

// Steps and notes.
const STEPS = '<div style="padding:60px 20px;width:560px"><pro-cells id="s" label="Beat" names="Kick,Snare,Hat" values="0:0:.9 1:4:.5" show-velocity></pro-cells></div>', ROLL = (more = '', inside = '') => `<div style="padding:60px 20px;width:560px"><pro-cells id="n" mode="notes" label="Notes" length="8" low="36" high="96" show-velocity ${more} style="height:300px">${inside}</pro-cells></div>`;
const step = async (r, c) => { const f = await t.at('#s', '.field'); return { x: f.l + (f.r - f.l) / 16 * (c + 0.5), y: f.t + (f.b - f.t) / 3 * (r + 0.5) }; }, note = (i = 0) => t.run((k) => { const c = document.querySelector('#n'), n = c.notes[k], f = c.shadowRoot.querySelector('.field').getBoundingClientRect(), { cw, rh } = c.size, l = f.left + n.start * cw, at = f.top + (c.high - n.pitch) * rh; return { l, r: l + n.length * cw, t: at, b: at + rh, x: l + n.length * cw / 2, y: at + rh / 2 }; }, i);
const row = () => t.run(() => { const s = document.querySelector('#s').shadowRoot; return [s.querySelector('.low').textContent, s.querySelector('.names .at').textContent]; }), heard = (sel) => t.run((s) => document.querySelector(s).shadowRoot.querySelector('#cell').textContent, sel);
test('the strengths under the steps say whose they are while a row is painted', async () => {
  await t.put(STEPS); await t.wait(80); await t.drag(await step(2, 3), await step(2, 7), { hold: true }); eq(await row(), ['Hat', 'Hat']); await t.page.mouse.up();
  await t.page.mouse.move(...Object.values(await step(1, 4))); await t.page.mouse.down(); eq(await row(), ['Snare', 'Snare']); await t.page.mouse.up(); clean();
});
test('the number of a step or a note stands clear of it', async () => {
  await t.put(STEPS); await t.wait(80); let a = await step(0, 0); await t.dragBy(a, 0, 40, { hold: true }); await t.wait(40); ok((await told()).b <= (await t.at('#s', '.field')).t, 'over the step'); await t.page.mouse.up();
  await t.put(ROLL('', '<pro-note start="1" length="2" pitch="64"></pro-note>')); await t.wait(120); a = await note(); await t.dragBy({ x: a.x, y: a.b - 2 }, 60, 0, { hold: true }); await t.wait(40); ok((await told()).b <= (await note()).t, 'over the note'); await t.page.mouse.up(); clean();
});
test('a note that is moved by less than a beat says so, and one that is muted is told as that', async () => {
  await t.put(ROLL('', '<pro-note start="1" length="1" pitch="64" muted></pro-note>')); await t.wait(120); const a = await note(), cw = a.r - a.l; await t.drag({ x: a.x, y: a.y }, { x: a.x + cw / 2, y: a.y }, { hold: true }); await t.wait(40); eq(await t.run(() => document.querySelector(':popover-open').textContent), 'E4   1.2.3'); await t.page.mouse.up();
  eq(await heard('#n'), 'E4, at 1.2.3, 1 beat, 80 percent, muted'); clean();
});
test('a roll opens where its notes are, also where they come after it, and stays where the person has moved it', async () => {
  const high = '<pro-note start="1" length="1" pitch="88"></pro-note>', seen = async () => { const a = await note(), f = await t.at('#n', '.scroll'); return a.t > f.t && a.b < f.b; };
  await t.put(ROLL('', high)); await t.wait(120); ok(await seen(), 'in the markup');
  await t.put(ROLL()); await t.wait(120); await t.set('#n', { notes: [{ start: 1, length: 1, pitch: 88 }] }); await t.wait(120); ok(await seen(), 'given later');
  await t.put(ROLL()); await t.wait(120); await t.run(() => { document.querySelector('#n').scroll.scrollTop = 700; }); await t.wait(80); await t.set('#n', { notes: [{ start: 1, length: 1, pitch: 88 }] }); await t.wait(120); eq(await t.run(() => document.querySelector('#n').scroll.scrollTop), 700); clean();
});
test('after a click the arrows show which step they are on', async () => {
  await t.put(STEPS); await t.wait(80); const a = await step(0, 8), b = await step(0, 9), edge = async () => (await t.colours([[(a.x + b.x) / 2 + 2, a.y]], 1, 1))[0]; await t.page.mouse.click(a.x, a.y); await t.wait(40); const was = await edge(); await t.key('ArrowRight'); await t.wait(60); const [r, g, bl] = await edge(); ok(g > was[1] + 60 && g > r + 40, `${was} and then ${[r, g, bl]}`); clean();
});
test('notes that are off or muted have no colour, and a chosen one among them is as grey', async () => {
  const at = async () => { const a = await note(); return drawnIn({ l: a.l - 3, r: a.r, t: a.t - 3, b: a.b }); };
  await t.put(ROLL('disabled', '<pro-note start="1" length="3" pitch="64" selected></pro-note>')); await t.wait(120); eq(hues(await at()), []);
  const a = await note(); ok(Math.max(...(await t.colours([[a.l + 1, a.y]], 1, 1))[0]) < 200, 'the edge of the chosen one is bright');
  await t.put(ROLL('', '<pro-note start="1" length="3" pitch="64" muted></pro-note>')); await t.wait(120); eq(hues(await at()), []); clean();
});
test('a click with Shift chooses a note beside the others, and a second one lets it go', async () => {
  await t.put(ROLL('', '<pro-note start="0" length="1" pitch="64"></pro-note><pro-note start="2" length="1" pitch="66"></pro-note><pro-note start="4" length="1" pitch="68"></pro-note>')); await t.wait(120); const chosen = async () => (await t.run(() => document.querySelector('#n').notes.map((n) => Number(n.el.selected)))).join(''), [a, b] = [await note(0), await note(1)];
  await t.page.mouse.click(a.x, a.y); await t.page.keyboard.down('Shift'); await t.page.mouse.click(b.x, b.y); eq(await chosen(), '110'); await t.wait(500); await t.page.mouse.click(b.x, b.y); eq(await chosen(), '100'); await t.wait(500); await t.page.mouse.click(a.x, a.y); eq(await chosen(), '100', 'the last one stays'); await t.page.keyboard.up('Shift'); clean();
});
test('copies of the last notes do not lie unseen on the last notes', async () => {
  await t.put(ROLL('', '<pro-note start="7" length="1" pitch="64"></pro-note>')); await t.wait(120); const a = await note(); await t.page.mouse.click(a.x, a.y); await t.key('Control+d'); eq((await t.get('#n', 'notes')).length, 1); await t.key('Control+c', 'Control+v'); eq((await t.get('#n', 'notes')).length, 1); clean();
});

// Keys of a piano.
const NARROW = (more) => `<div style="padding:60px 20px;width:220px"><pro-keyboard id="k" ${more}></pro-keyboard></div>`, shown = () => t.run(() => { const all = [...document.querySelector('#k').shadowRoot.querySelectorAll('.key')].map((k) => Number(k.dataset.n)); return [Math.min(...all), Math.max(...all)]; }), piano = (n) => t.at('#k', `[data-n="${n}"]`);
const BANDED = [{ low: 48, high: 59, label: 'Bass' }, { low: 60, high: 72, label: 'Lead' }], onKey = () => t.run(() => Number(document.querySelector('#k').shadowRoot.activeElement?.dataset.n));
test('where not all keys fit, it opens at what is chosen or where the letters play, and keeps still once it is worked', async () => {
  await t.put(NARROW('low="24" high="96" pick chosen="61 64"')); eq((await shown())[0], 60); await t.put(NARROW('low="24" high="96" typing')); eq((await shown())[0], 60); await t.put(NARROW('low="24" high="96"')); eq((await shown())[0], 24);
  await t.put(NARROW('low="24" high="96" pick')); await t.set('#k', { chosen: '64 67' }); await t.wait(60); eq((await shown())[0], 64); const a = await piano(64); await t.page.mouse.click(a.x, a.b - 6); eq([await t.get('#k', 'chosen'), (await shown())[0]], ['67', 64]); clean();
});
test('the arrows and the Page keys go on to keys that are out of sight, and up is higher', async () => {
  await t.put(NARROW('low="24" high="96"')); await t.run(() => document.querySelector('#k').shadowRoot.querySelector('.key').focus()); await t.key('ArrowUp'); eq(await onKey(), 25); await t.key('ArrowDown'); eq(await onKey(), 24); await t.key('PageUp', 'PageUp'); eq(await onKey(), 48); const [a, b] = await shown(); ok(a <= 48 && b >= 48);
  await t.key('End'); eq(await onKey(), 96); await t.key('ArrowRight'); eq(await onKey(), 96); await t.key('Home', 'ArrowRight'); eq(await onKey(), 25); await t.run(() => document.querySelector('#k').reveal(61)); await t.wait(40); eq((await shown())[0], 60, 'a black key is brought in with the one before it'); clean();
});
test('a range that begins right after the last key in sight is not drawn over the others', async () => {
  await t.put(NARROW('low="48" high="84"')); eq((await shown())[1], 59); await t.run((n) => { const k = document.querySelector('#k'); k.bands = [{ low: 48, high: 59 }, { low: n, high: 84, label: 'Lead' }]; }, (await shown())[1] + 1); await t.wait(60);
  eq(await t.run(() => [...document.querySelector('#k').shadowRoot.querySelectorAll('.band')].map((b) => b.offsetWidth > 0)), [true, false]); clean();
});
test('the end of a range says which keys it reaches while it is dragged', async () => {
  await t.put('<div style="padding:60px 20px;width:420px"><pro-keyboard id="k"></pro-keyboard></div>'); await t.run((b) => { document.querySelector('#k').bands = b; }, BANDED); await t.wait(60); const e = await t.run(() => { const r = document.querySelector('#k').shadowRoot.querySelectorAll('.end')[3].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }), to = await piano(67);
  await t.drag(e, { x: to.x, y: e.y }, { hold: true }); eq(await t.run(() => document.querySelector(':popover-open')?.textContent), 'Lead   C4 to G4'); ok((await told()).b < (await t.at('#k', '.bands')).t); await t.page.mouse.up(); ok(!await told()); clean();
});
test('what sounds from outside is read with spaces between, as it is written in its page of words', async () => {
  await t.put('<pro-keyboard id="k" lit-notes="60 64:0.5"></pro-keyboard>'); eq(await t.run(() => [...document.querySelector('#k').shadowRoot.querySelectorAll('.lit')].map((k) => [k.dataset.n, k.style.getPropertyValue('--s')])), [['60', '1'], ['64', '0.5']]); clean();
});
test('beside the rows a letter stands apart from the name of its key, and the name inside its frame', async () => {
  await t.put('<div style="padding:20px"><pro-keyboard id="k" down low="55" high="67" names="all" typing chosen="60"></pro-keyboard></div>'); const [b, n] = await t.run(() => ['b', '.n'].map((s) => { const r = document.querySelector('#k').shadowRoot.querySelector(`[data-n="60"] ${s}`).getBoundingClientRect(); return { l: r.left, r: r.right }; })), key = await piano(60); ok(n.l - b.r >= 5, `${n.l - b.r}`);
  const [inset, wide] = await t.run(() => { const s = getComputedStyle(document.querySelector('#k').shadowRoot.querySelector('[data-n="60"]'), '::before'); return [[s.left, s.right], s.borderLeftWidth].map((v) => [].concat(v).map(parseFloat)); }); ok(n.l >= key.l + inset[0] + wide[0] && n.r <= key.r - inset[1] - wide[0], 'the frame touches the name'); clean();
});

// Pads and the grid they stand in.
const PADS = (inside, more = '', wide = 300) => `<div style="padding:20px;width:${wide}px"><pro-launch id="g" label="Clips" ${more}>${inside}</pro-launch></div>`, PAD = (label, more = '') => `<pro-pad-button label="${label}" value="${label}" ${more}></pro-pad-button>`;
const FIVE = ['A', 'B', 'C', 'D', 'E'].map((l) => PAD(l)).join(''), HEADED = PAD('Intro', 'slot="row"') + PAD('Verse', 'slot="row"') + FIVE, grid = () => box('#g', '.grid'), onPad = () => t.run(() => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; const r = a.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, name: a.label }; });
test('a pad too low for its foot shows its name whole and nothing half under it', async () => {
  await t.put(`${PAD('Two words here', 'note="8 bars" id="p" style="width:70px;height:40px"')}${PAD('Two words here', 'note="8 bars" id="q" style="width:70px;height:70px"')}`); await t.wait(60);
  const seen = async (id) => { const [p, f] = [await t.at(id), await box(id, '.foot')]; return Math.max(0, Math.min(p.r, f.r) - Math.max(p.l, f.l)) * Math.max(0, Math.min(p.b, f.b) - Math.max(p.t, f.t)) / (f.w * f.h); }; eq([await seen('#p'), await seen('#q')], [0, 1]); clean();
});
test('a pad that is only hit answers the hand, and one that is off with nothing to say is no stop for Tab', async () => {
  await t.put(`${PAD('Hit', 'id="p" mode="now"')}${PAD('Off', 'id="o" disabled')}${PAD('Off', 'id="w" disabled why="Being drawn"')}`); const a = await t.at('#p'); await t.page.mouse.move(a.x, a.y); await t.page.mouse.down(); ok(await t.run(() => document.querySelector('#p').hasAttribute('data-flash'))); await t.page.mouse.up(); eq([await t.get('#o', 'tabIndex'), await t.get('#w', 'tabIndex')], [-1, 0]); clean();
});
test('a name that got smaller stands on the line of its neighbours', async () => {
  await t.put(PADS(['Drums', 'Keys, left hand', 'Bass'].map((l) => PAD(l, 'slot="column"')).join('') + FIVE, 'columns="3"')); await t.wait(80);
  const [a, b] = await t.run(() => [...document.querySelectorAll('#g > [slot=column]')].slice(0, 2).map((p) => { const n = p.shadowRoot.querySelector('.name'), i = document.createElement('i'); i.style.cssText = 'display:inline-block;width:0;height:0'; n.prepend(i); const r = i.getBoundingClientRect().bottom; i.remove(); return [r, n.style.fontSize]; })); ok(a[1] !== b[1], 'one of them is smaller'); near(b[0], a[0], 0.3); clean();
});
test('pads that do not fit scroll in their grid, and lie over nothing beside it', async () => {
  await t.put(PADS(FIVE, 'columns="8"', 200)); await t.wait(80); const g = await grid(); ok(await t.run(() => { const e = document.elementFromPoint(document.querySelector('#g').getBoundingClientRect().right + 30, 40); return !e.closest('pro-launch'); })); ok(g.w <= 206);
  await t.run(() => document.querySelector('#g pro-pad-button').focus()); for (let i = 0; i < 6; i += 1) await t.key('ArrowRight'); const p = await onPad(); ok(p.l >= g.l + 4 && p.r <= g.r - 4, `${p.l} to ${p.r} in ${g.l} to ${g.r}`); clean();
});
test('the pad the arrows go to is in sight, clear of the heads of the rows and of the edge of the window', async () => {
  await t.put(PADS(HEADED, 'columns="5"')); await t.wait(80); const g = await grid(), head = await t.at('#g > [slot=row]'); await t.run(() => document.querySelector('#g > :not([slot])').focus());
  for (const [k, n] of [['ArrowRight', 4], ['ArrowLeft', 3]]) for (let i = 0; i < n; i += 1) { await t.key(k); const p = await onPad(); ok(p.l >= head.r + 4 && p.r <= g.r - 4, `${p.name}: ${p.l} to ${p.r} in ${head.r} to ${g.r}`); }
  await t.put(`<div style="height:${await t.run(() => innerHeight - 100)}px"></div>${PADS(FIVE + FIVE, 'columns="2"')}<div style="height:600px"></div>`); await t.wait(80); await t.run(() => document.querySelector('#g pro-pad-button').focus({ preventScroll: true })); await t.key('ArrowDown', 'ArrowDown', 'ArrowDown'); ok((await onPad()).b <= await t.run(() => innerHeight) - 4); await t.run(() => scrollTo(0, 0)); clean();
});
test('the place a carried pad would take is lit, an empty one too, and what takes nothing is not', async () => {
  await t.put(PADS(PAD('A', 'id="a"') + PAD('B', 'id="b"') + PAD('Off', 'id="o" disabled why="Being drawn"'), 'columns="3" rows="2" editing')); await t.wait(80); const a = await t.at('#a'), b = await t.at('#b');
  const edges = () => t.run(() => [document.querySelector('#b'), document.querySelector('#o'), ...document.querySelector('#g').shadowRoot.querySelectorAll('[data-fill]')].map((p) => { const s = getComputedStyle(p, '::before'); return `${s.borderTopWidth} ${s.borderTopStyle}${p.style.outline || getComputedStyle(p).outlineStyle === 'none' ? '' : ' lined'}`; }));
  await t.drag(a, { x: b.x, y: b.y + 46 }, { hold: true }); await t.wait(40); const [B, off, , under, last] = await edges(); eq([off, under, last], ['1px solid', '2px solid', '1px dashed']); ok(/dashed/.test(B)); await t.page.mouse.up(); clean();
});
test('what is carried to an edge lands on the pad that came under the hand, and a second time it scrolls as well', async () => {
  await t.put(PADS(HEADED, 'columns="8" editing')); await t.wait(80); const g = await grid(), left = () => t.run(() => document.querySelector('#g').shadowRoot.querySelector('.grid').scrollLeft);
  for (const n of [1, 2]) {
    await t.run(() => { document.querySelector('#g').shadowRoot.querySelector('.grid').scrollLeft = 0; }); const from = await t.at(`#g > [value="${n === 1 ? 'A' : 'B'}"]`), to = { x: g.r - 20, y: from.y + 46 }; await t.drag(from, to, { hold: true }); await t.page.waitForFunction(() => { const s = document.querySelector('#g').shadowRoot.querySelector('.grid'); return s.scrollLeft >= s.scrollWidth - s.clientWidth - 1; }); await t.wait(40);
    ok(await left() > 100); if (n === 2) await t.key('Escape'); await t.page.mouse.up(); if (n === 1) eq((await t.get('#g > [value=A]', 'place')).column, 8);
  }
  clean();
});

// A line of the last seconds.
const TRACE = (more = '', wide = 300) => `<pro-trace id="r" label="Level" seconds="1" min="-60" max="0" unit="dB" height="100" ${more} style="width:${wide}px"></pro-trace>`, inTrace = (f, a) => t.run(([g, x]) => new Function('r', 'x', `return (${g})(r, x)`)(document.querySelector('#r').shadowRoot, x), [String(f), a]), readsAs = () => inTrace((r) => r.querySelector('.read').textContent);
const pushed = (n = 30) => t.run(async (k) => { const r = document.querySelector('#r'); for (let i = 0; i < k; i += 1) { r.push(-20); await new Promise(requestAnimationFrame); } }, n);
test('the first press on a running line reads what is there, and nothing is read where nothing came', async () => {
  await t.put(TRACE()); await pushed(); const r = await t.at('#r', '.box'); await t.page.mouse.click(r.r - 30, r.y); ok(/^−20\.0 dB/.test(await readsAs()), await readsAs()); await t.page.mouse.move(r.l + 10, r.y); await t.wait(30); ok(/^Nothing/.test(await readsAs()), await readsAs()); clean();
});
test('Escape in a slide over a running line lets it go on', async () => {
  await t.put(TRACE()); await pushed(10); const r = await t.at('#r', '.box'); await t.drag({ x: r.l + 100, y: r.y }, { x: r.l + 200, y: r.y }, { hold: true }); eq(await t.get('#r', 'frozen'), true); await t.key('Escape'); eq(await t.get('#r', 'frozen'), false); await t.page.mouse.up(); clean();
});
test('of two lines that touch both names are read, in a narrow one the number is whole, and a number is written as it was given', async () => {
  const spans = () => inTrace((r) => [...r.querySelectorAll('.line span')].map((s) => { const b = s.getBoundingClientRect(); return { t: b.top, b: b.bottom, r: b.right, text: s.textContent }; }));
  await t.put(TRACE('lines="-20:threshold -21:gate"')); await t.wait(60); const [a, b] = await spans(); ok(b.t >= a.b - 1, `${a.b} and ${b.t}`);
  await t.put(TRACE('lines="-30:threshold"', 90)); await t.wait(60); const [c] = await spans(), box_ = await t.at('#r', '.box'); ok(c.r <= box_.r, `${c.r} in ${box_.r}`); ok(await inTrace((r) => { const w = r.querySelector('.line b'); return w.scrollWidth > w.clientWidth && getComputedStyle(w).textOverflow === 'ellipsis'; }));
  await t.put(TRACE('lines="-14.5 -30"')); await t.wait(60); eq((await spans()).map((s) => s.text), ['−14.5', '−30']); clean();
});
test('a line in the hand is drawn whole, and the release says that it was moved', async () => {
  await t.put(TRACE('lines="-30:threshold"')); await t.wait(60); const l = await t.at('#r', '.own'), how = () => inTrace((r) => getComputedStyle(r.querySelector('.own')).borderTopStyle); eq(await how(), 'dashed'); await t.drag(l, { x: l.x, y: l.y + 20 }, { hold: true }); await t.wait(30); eq(await how(), 'solid'); await t.page.mouse.up(); await t.page.mouse.move(5, 5); await t.wait(30); eq([await how(), (await t.said('release')).at(-1)?.changed], ['dashed', true]); clean();
});
test('with a line of its own it still says that it is held', async () => {
  await t.put(TRACE('lines="-30:threshold"')); await t.wait(40); const says = () => t.run(() => document.querySelector('#r').getAttribute('aria-label')); eq(await says(), 'Level, hold it still'); await t.run(() => document.querySelector('#r').keep(true)); await t.wait(40); eq(await says(), 'Level, held'); clean();
});
test('in a narrow one the word of a line gives way to what is read there, and comes back', async () => {
  await t.put(TRACE('lines="-14:threshold -40"', 90)); await pushed(30); const seen = () => inTrace((r) => [...r.querySelectorAll('.line span')].map((s) => getComputedStyle(s).visibility)); eq(await seen(), ['visible', 'visible']);
  await t.run(() => { const r = document.querySelector('#r'); r.keep(true); r.read(0.8); }); await t.wait(40); eq(await seen(), ['hidden', 'visible']); await t.run(() => document.querySelector('#r').keep(false)); await t.wait(40); eq(await seen(), ['visible', 'visible']); clean();
});
test('at another number of seconds what was keeps its time', async () => {
  await t.put(TRACE()); await pushed(20); const ages = () => t.run(() => { const r = document.querySelector('#r'); r.keep(true); const p = r.points(0).map((q) => (1 - q[0]) * r.seconds); return [p.length, Math.min(...p), Math.max(...p)]; }), a = await ages();
  for (const [s, more] of [[4, 0], [0.5, 0.002]]) { await t.set('#r', { seconds: s }); const b = await t.run(() => { const r = document.querySelector('#r'), p = r.points(0).map((q) => (1 - q[0]) * r.seconds); return [p.length, Math.min(...p), Math.max(...p)]; }); ok(b[0] >= 15 && b[0] <= 20, `${b[0]} of ${a[0]} at ${s}`); near(b[1], a[1], 0.01 + more); near(b[2], a[2], 0.01 + more); } clean();
});

// Second look.
test('a peak of which nothing was heard is no stop for Tab', async () => {
  await t.put('<pro-strip id="s" label="Voice" meter style="height:300px"></pro-strip>'); const stop = () => t.run(() => document.querySelector('#s').shadowRoot.querySelector('.peak').tabIndex); eq(await stop(), -1);
  await t.set('#s', { level: -6 }); await t.wait(60); eq(await stop(), 0); await t.set('#s', { level: -90 }); await t.click('#s', '.peak'); await t.wait(60); eq(await stop(), -1); clean();
});
test('a bar beyond its range ends at the edge of its field', async () => {
  await t.put('<pro-bars id="b" label="Accent" values="80 -5 .5" style="width:300px;height:120px"></pro-bars>'); await t.wait(60);
  const [field, ...bars] = await t.run(() => { const s = document.querySelector('#b').shadowRoot, r = (n) => { const b = n.getBoundingClientRect(); return [b.top, b.bottom]; }; return [r(s.querySelector('.bar').parentElement), ...[...s.querySelectorAll('.bar i')].map(r)]; }); for (const [a, b] of bars) ok(a >= field[0] - 0.6 && b <= field[1] + 0.6, `${[a, b]} in ${field}`); clean();
});
test('the word of what moves a control at the top of the page leaves its name free', async () => {
  await t.run(() => { document.querySelector('#at').style.cssText = 'padding:0;margin:0'; document.body.style.margin = 0; }); await t.put('<div id="all"><pro-knob name="cutoff" label="Cutoff" value="40"></pro-knob></div><pro-map id="m" for="#all" on></pro-map>'); await t.set('#m', { bindings: [{ name: 'cutoff', source: 'CC 74' }] }); await t.wait(200);
  const [tag, knob] = await t.run(() => { const one = document.querySelector('#m').shadowRoot.querySelector('.tag'), a = one.getBoundingClientRect(), b = document.querySelector('pro-knob').getBoundingClientRect(); return [[a.top, a.height, one.textContent], [b.top, b.bottom]]; }); eq(tag[2], 'CC 74'); ok(tag[1] > 8); ok(knob[0] < 12, `${knob}`); ok(tag[0] >= knob[1] - 1, `${tag} under ${knob}`); clean();
});

// A mixer of wide strips that keeps a line of its lists.
const ROW = (name) => `<div style="height:22px">${name}</div>`, DESK = (h, more = '') => t.put(`<pro-mixer id="m" keeps-one solo-mode="app" style="width:640px;height:${h}px"><pro-strip id="a" label="Voice 1" wide apart icon="mic" ${more}><div slot="inserts">${['EQ', 'Gate', 'Limiter'].map(ROW).join('')}</div><pro-slider slot="sends" inside label="Hall" value="20"></pro-slider></pro-strip><pro-strip id="b" label="Voice 2" wide apart parts="inserts sends pan fader buttons name"></pro-strip><pro-strip id="out" kind="master" label="Master" wide parts="inserts fader name"></pro-strip></pro-mixer>`).then(() => t.wait(150));
test('a mixer of wide strips that keeps a line of its lists has no head, and each part stands where it stood while it is made lower', async () => {
  await sharp(); for (const h of [480, 380, 310, 250]) {
    await DESK(h); const [strip, own, peak, number, fade] = [await box('#a', '.name'), await box('#a', '.own svg'), await box('#a', '.peak'), await box('#a', 'pro-fader >>> .typed'), await box('#a', '.fade')];
    ok(own.w > 8 && own.t >= strip.t && own.b <= strip.b, `${h}: its sign is beside its name`); near(peak.y, number.y, 2); ok(fade.h >= (h > 300 ? 130 : 80), `${h}: ${fade.h}`);
    eq(await t.run(() => ['a', 'b'].map((x) => document.getElementById(x).shadowRoot.querySelector('.pan > *').localName)), ['pro-slider', 'pro-slider'], String(h));
  }
  // How many more there are stands at the end of the first, and lies on none of its letters.
  await DESK(310); const [count, first] = [await box('#a', '.count'), await t.at('#a [slot=inserts] > div')]; near(count.y, first.y, 2); ok(count.l >= first.r - 1, `${count.l} after ${first.r}`); clean();
});
test('what the app sets while a run of keys waits for its end is what the strip stands at', async () => {
  await DESK(310); await t.run(() => { const s = document.querySelector('#a'); s.shadowRoot.querySelector('pro-fader').shadowRoot.querySelector('[role=slider]').focus(); }); await t.key('ArrowUp'); await t.key('ArrowUp'); ok(await t.get('#a', 'value') > 0); await t.set('#a', { value: 0 }); await t.wait(40);
  const at = () => t.run(() => { const s = document.querySelector('#a'); return [s.value, s.shadowRoot.querySelector('pro-fader').value]; }); eq(await at(), [0, 0]); await t.wait(650); eq(await at(), [0, 0]); clean();
});
test('the number of a fader is dragged up and down, and a click still types it', async () => {
  await t.put('<div style="padding:120px;height:260px;display:flex"><pro-fader id="f" label="Level" value="-12"></pro-fader></div>'); await t.wait(60); const n = await box('#f', '.typed'); await t.run(() => { window.told = []; for (const type of ['grab', 'change', 'release']) document.querySelector('#f').addEventListener(type, () => window.told.push(type)); });
  await t.page.mouse.move(n.x, n.y); await t.page.mouse.down(); await t.page.mouse.move(n.x, n.y - 30, { steps: 5 }); await t.page.mouse.up(); ok(await t.get('#f', 'value') > -12); eq(await t.run(() => window.told), ['grab', 'change', 'release']); eq(await t.run(() => document.querySelector('#f').shadowRoot.querySelector('input')), null);
  await t.page.mouse.click(n.x, n.y); ok(await t.run(() => Boolean(document.querySelector('#f').shadowRoot.querySelector('input')))); await t.key('Escape'); clean();
});
test('an app that reads a typed level says in words why it takes none', async () => {
  await DESK(310); await t.run(() => { window.why = []; const s = document.querySelector('#a'); s.read = (text, n) => (Number.isNaN(n) ? `${text} is no level.` : n); s.addEventListener('refused', (e) => window.why.push(e.detail)); });
  const type = async (text) => { const n = await box('#a', 'pro-fader >>> .typed'); await t.page.mouse.click(n.x, n.y); await t.page.keyboard.type(text); await t.key('Enter'); }; await type('loud'); eq(await t.run(() => window.why), [{ why: 'loud is no level.', text: 'loud' }]); eq(await t.get('#a', 'value'), 0); await type('-6'); eq(await t.get('#a', 'value'), -6); clean();
});
test('what an app says of one part of a strip stands on that part, and a strip whose name is not to be changed has no field for it', async () => {
  await DESK(310); await t.run(() => { const s = document.querySelector('#a'); s.renames = false; s.insertAdjacentHTML('beforeend', '<i of="level" data-about="fader"></i><i of="mute" data-about="mute"></i>'); s.label = 'Voice one'; }); await t.wait(60);
  eq(await t.run(() => ['level', 'mute', 'solo'].map((p) => document.querySelector('#a').shadowRoot.querySelector(`[data-part=${p}]`).dataset.about ?? '')), ['fader', 'mute', '']);
  await t.run(() => document.querySelector('#a').focus()); await t.key('F2'); eq(await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.name input')), null); clean();
});
test('a pan that lies along its strip is moved by the arrows along it, and from its fader they go to the next strip', async () => {
  await DESK(310); const on = (part) => t.run((p) => { const s = document.querySelector('#a').shadowRoot; s.querySelector(p).shadowRoot.querySelector('[role=slider]').focus(); }, part);
  await on('.pan pro-slider'); await t.key('ArrowRight'); await t.key('ArrowRight'); await t.key('ArrowLeft'); eq([await t.get('#a', 'pan'), await t.focused()], [1, 'pro-strip#a']); await on('pro-fader'); await t.key('ArrowRight'); eq([await t.get('#a', 'value'), await t.focused()], [0, 'pro-strip#b']); clean();
});
test('a desk whose wheel means what is under the pointer turns the fader of a strip there, with the focus elsewhere', async () => {
  await DESK(310); const f = await box('#a', 'pro-fader'); await t.page.mouse.move(f.x, f.y + 20); await t.page.mouse.wheel(0, 120); await t.wait(40); eq(await t.get('#a', 'value'), 0); await t.run(() => { document.querySelector('#m').dataset.proWheel = 'hover'; }); await t.page.mouse.move(f.x + 2, f.y + 20); await t.page.mouse.wheel(0, 120); await t.wait(40); ok(await t.get('#a', 'value') < 0); clean();
});
test('a wide strip has a wide meter, and a send in a strip shows no mark of a change', async () => {
  await DESK(310); const [wide, send] = [await box('#a', 'pro-meter'), await t.run(() => { const s = document.querySelector('#a pro-slider'); s.default = 0; return s.updateComplete; }).then(() => t.wait(60)).then(() => t.run(() => getComputedStyle(document.querySelector('#a pro-slider').shadowRoot.querySelector('.dot')).display))];
  eq(send, 'none'); await t.set('#a', { wide: false }); await t.wait(60); const slim = await box('#a', 'pro-meter'); ok(wide.w > slim.w, `${wide.w} against ${slim.w}`); clean();
});
test('with the master alone held the returns scroll with the tracks, and no track is put down after them', async () => {
  const all = (more) => t.put(`<pro-mixer id="m" ${more} style="width:700px;height:300px">${['a', 'b', 'c'].map((id) => `<pro-strip id="${id}" label="${id}" wide></pro-strip>`).join('')}${['r', 'q', 'p'].map((id) => `<pro-strip id="${id}" label="${id}" kind="return" wide></pro-strip>`).join('')}<pro-strip id="out" kind="master" label="Master" wide></pro-strip></pro-mixer>`).then(() => t.wait(150));
  await all('master-alone'); const read = () => t.run(() => { const m = document.querySelector('#m'), at = (id) => document.getElementById(id).getBoundingClientRect(), v = m.shadowRoot.querySelector('.view'); v.scrollLeft = v.scrollWidth; return { loose: m.hasAttribute('data-loose'), last: at('p').right <= at('out').left + 1, first: at('a').left < m.getBoundingClientRect().left, out: at('out').right <= m.getBoundingClientRect().right + 1, value: m.value }; });
  eq(await read(), { loose: false, last: true, first: true, out: true, value: ['a', 'b', 'c'] }); await all(''); eq((await read()).loose, true); clean();
});
test('a strip whose arrows go by step moves its level a tenth of a decibel, and a hundredth with Shift', async () => {
  await DESK(310, 'by-step'); await t.run(() => document.querySelector('#a').shadowRoot.querySelector('pro-fader').shadowRoot.querySelector('[role=slider]').focus()); const at = async () => Math.round((await t.get('#a', 'value')) * 1000) / 1000;
  await t.key('ArrowDown'); await t.key('ArrowDown'); await t.key('ArrowUp'); eq(await at(), -0.1); await t.key('Shift+ArrowDown'); eq(await at(), -0.11); await t.key('PageDown'); eq(await at(), -1.1); clean();
});
test('a strip that is brought into view has the room of its ring at both ends', async () => {
  await t.put(`<pro-mixer id="m" style="width:500px;height:300px">${['a', 'b', 'c', 'd', 'e'].map((id) => `<pro-strip id="${id}" label="${id}" wide></pro-strip>`).join('')}<pro-strip id="out" kind="master" label="Master" wide></pro-strip></pro-mixer>`); await t.wait(120);
  const at = (id) => t.run((x) => { const s = document.getElementById(x), v = document.querySelector('#m').shadowRoot.querySelector('.view'); s.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const [r, box] = [s.getBoundingClientRect(), v.getBoundingClientRect()]; return [r.left - box.left, box.right - r.right]; }, id);
  ok((await at('e'))[1] >= 1.5); ok((await at('a'))[0] >= 1.5); clean();
});
// This browser draws no scroll bar: an edge of the same height takes the same from what scrolls.
test('a scroll bar under the strips takes its height from the master too', async () => {
  await t.put(`<pro-mixer id="m" style="width:460px;height:300px">${['a', 'b', 'c', 'd', 'e'].map((id) => `<pro-strip id="${id}" label="${id}" wide></pro-strip>`).join('')}<pro-strip id="out" kind="master" label="Master" wide></pro-strip></pro-mixer>`);
  const [bar, a, out] = await t.run(async () => { const m = document.querySelector('#m'); m.shadowRoot.append(Object.assign(document.createElement('style'), { textContent: '.view { border-bottom: 11px solid; }' })); m.style.width = '470px'; await new Promise((r) => setTimeout(r, 200)); const v = m.shadowRoot.querySelector('.view'), h = (id) => document.getElementById(id).shadowRoot.querySelector('pro-fader').getBoundingClientRect().height; return [v.offsetHeight - v.clientHeight, h('a'), h('out')]; });
  ok(bar > 5, `the bar is ${bar}`); eq(a, out); clean();
});
test('a low strip that has an effect and a send holds both whole, with its send on the line of the others', async () => {
  await DESK(310); await t.run(() => document.querySelector('#b').insertAdjacentHTML('beforeend', '<pro-slider slot="sends" inside label="Hall" value="20"></pro-slider>')); await t.wait(200);
  const [a, b] = await t.run(() => ['a', 'b'].map((id) => { const s = document.getElementById(id), u = s.shadowRoot.querySelector('.upper'); return { send: s.querySelector('pro-slider').getBoundingClientRect().top, more: u.classList.contains('more'), over: u.scrollHeight - u.clientHeight }; })); eq(a, b); eq([a.more, a.over], [false, 0]); clean();
});
test('the ring round a send is whole at every height of a desk that keeps both in view', async () => {
  for (const h of [250, 310, 380, 480]) {
    await DESK(h); await t.run(() => document.querySelector('#a pro-slider').focus());
    const room = await t.run(() => { const send = document.querySelector('#a pro-slider'); if (document.querySelector('#a').shadowRoot.querySelector('.out[name=sends]')) return null; const ring = send.getBoundingClientRect(), s = getComputedStyle(send), out = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth), up = document.querySelector('#a').shadowRoot.querySelector('.upper'), box = up.querySelector('[name=sends]'), b = box.getBoundingClientRect(), top = b.top + box.clientTop; return { out, over: ring.top - top, under: Math.min(top + box.clientHeight, up.getBoundingClientRect().bottom) - ring.bottom, moves: box.scrollHeight - box.clientHeight }; });
    if (h > 250) ok(room, `${h}: it is in view`); if (room) ok(room.out > 0 && room.over >= room.out - 0.5 && room.under >= room.out - 0.5 && room.moves <= 0, `${h}: ${JSON.stringify(room)}`);
  }
  clean();
});
test('the name of a strip is cut anew where its letters become wider', async () => {
  await DESK(310); await t.set('#a', { label: 'Lavalier mic 2' }); await t.wait(60); const read = () => t.run(() => { const n = document.querySelector('#a').shadowRoot.querySelector('.name span'); return [n.textContent, n.scrollWidth <= n.clientWidth]; }); eq(await read(), ['Lavalier mic 2', true]);
  await t.run(() => { document.querySelector('#m').style.setProperty('--pro-font', 'monospace'); }); await t.wait(120); const [words, whole] = await read(); ok(/…/.test(words) && whole, `${words}`); clean();
});
test('the meter of a strip whose fader goes a little up and down has the whole way of a level', async () => {
  await t.put('<pro-strip id="a" label="A" min="-12" max="12" style="height:300px"></pro-strip><pro-strip id="b" label="B" min="-60" max="6" style="height:300px"></pro-strip>');
  const read = (id) => t.run((x) => { const r = document.querySelector(x).shadowRoot, m = r.querySelector('pro-meter'); return [m.range.min, m.range.max, m.at(m.bars[0].now), r.querySelector('.peak').textContent, r.querySelector('pro-fader').min]; }, id);
  await levels({ a: { level: -20 }, b: { level: -20 } }); await t.wait(150); const [a, b] = [await read('#a'), await read('#b')];
  eq([a[0], a[1], a[3], a[4]], [-60, 6, '−20.0', -12]); near(a[2], b[2], 0.01); ok(a[2] > 0.2, `${a}`); eq(b.slice(0, 2), [-60, 6]); clean();
});
test('a strip that is off says why once: where the line under its name has the words, its fader has none', async () => {
  await t.put('<pro-strip id="a" label="A" detail="No clip" disabled why="No clip" style="height:300px"></pro-strip><pro-strip id="b" label="B" detail="Take 1" disabled why="No clip" style="height:300px"></pro-strip>'); await t.wait(80);
  const said = (id) => t.run((x) => { const f = document.querySelector(x).shadowRoot.querySelector('pro-fader').shadowRoot, n = f.querySelector('.typed .n'); return [f.querySelector('.why')?.textContent ?? '', getComputedStyle(n).visibility]; }, id);
  eq(await said('#a'), ['', 'hidden']); eq(await said('#b'), ['No clip', 'hidden']);
  await t.set('#a', { disabled: false, why: '' }); await t.wait(80); eq(await said('#a'), ['', 'visible']); clean();
});
test('a meter has no line of a peak at its foot before anything was heard', async () => {
  await t.put(''); const first = await t.run(() => { const s = document.createElement('pro-strip'); s.label = 'A'; s.style.height = '300px'; document.body.append(s); return new Promise((done) => { const look = () => (s.shadowRoot?.querySelector('pro-meter')?.bars ? done(s.shadowRoot.querySelector('pro-meter').bars[0].peak.visibility) : queueMicrotask(look)); look(); }); }); eq(first, 'hidden');
  await t.run(() => document.querySelector('pro-strip').remove()); clean();
});
test('a frame that began before what asked for it turns no meter up', async () => {
  await t.put(''); const seen = await t.run(async () => { const real = window.requestAnimationFrame; window.requestAnimationFrame = (f) => real((at) => f(at - 400)); const s = document.createElement('pro-strip'); s.label = 'A'; s.style.height = '300px'; document.body.append(s); s.setLevels({ level: -60 }); const all = []; for (let i = 0; i < 12; i++) { await new Promise((r) => real(r)); all.push(s.shadowRoot.querySelector('pro-meter')?.bars?.[0].now ?? -60); } window.requestAnimationFrame = real; s.remove(); return Math.max(...all); }); eq(seen, -60); clean();
});
test('a tall desk that keeps both in view has the sends of a strip under its effects, however many those are, and its faders keep their height', async () => {
  const strip = (id, n) => `<pro-strip id="${id}" label="${id}" wide><ul slot="inserts" style="margin:0;padding:0;list-style:none">${Array.from({ length: n }, (_, i) => `<li style="height:24px">Effect ${i + 1}</li>`).join('')}</ul><pro-slider slot="sends" inside label="Reverb" value="30" max="100" unit="%"></pro-slider></pro-strip>`;
  await t.put(`<pro-mixer id="m" keeps-one style="width:420px;height:440px">${strip('a', 12)}${strip('b', 1)}</pro-mixer>`); await t.wait(200);
  const read = () => t.run(() => ['a', 'b'].map((id) => { const s = document.getElementById(id), q = s.shadowRoot, list = q.querySelector('slot[name=inserts]'), send = s.querySelector('pro-slider').getBoundingClientRect(), up = q.querySelector('.upper').getBoundingClientRect(); return { send: Math.round(send.top), seen: send.bottom <= up.bottom + 1, more: list.classList.contains('more'), fader: Math.round(q.querySelector('.fade').getBoundingClientRect().height), upper: Math.round(up.height) }; }));
  const [a, b] = await read(); eq([a.seen, a.more, b.seen, b.more], [true, true, true, false]); eq([a.send, a.fader], [b.send, b.fader]); ok(a.upper <= 440 * 0.4 + 1 && a.fader > 120, JSON.stringify(a));
  await t.run(() => { const l = document.querySelector('#a').shadowRoot.querySelector('slot[name=inserts]'); l.scrollTop = 999; }); await t.set('#m', { label: 'Again' }); await t.wait(120); eq((await read())[0].upper, a.upper); eq((await read())[0].more, false, 'at its end nothing fades'); clean();
});
test('a master that is held by itself stays where there is room for one strip beside it', async () => {
  const all = (w) => t.put(`<pro-mixer id="m" master-alone style="width:${w}px;height:300px">${['a', 'b', 'c'].map((id) => `<pro-strip id="${id}" label="${id}" wide></pro-strip>`).join('')}<pro-strip id="out" kind="master" label="Master" wide style="--w:180px"></pro-strip></pro-mixer>`).then(() => t.wait(150)).then(() => t.run(() => document.querySelector('#m').hasAttribute('data-loose')));
  eq([await all(400), await all(330), await all(290)], [false, false, true]); clean();
});
test('on a wide strip what is read has the size of the words and the numbers elsewhere, and no two things that are pressed lie on each other', async () => {
  for (const h of [212, 300, 440]) {
    await t.put(`<pro-mixer id="m" style="height:${h}px;width:420px"><pro-strip id="a" label="Voice" wide apart style="height:100%"><pro-chain slot="inserts"><pro-device label="Compressor"></pro-device><pro-device label="EQ"></pro-device><pro-device label="Gate"></pro-device></pro-chain><pro-slider slot="sends" inside label="Reverb" value="30" max="100" unit="%"></pro-slider></pro-strip><pro-strip id="b" kind="master" label="Master" wide parts="inserts fader name" style="width:180px"></pro-strip></pro-mixer>`);
    await t.set('#b', { figures: [{ label: 'Integrated', value: -14.2 }, { label: 'Short-term', value: -15 }, { label: 'True peak', value: -1.5 }] }); await levels({ a: { level: -10.2 }, b: { level: -3 } }); await t.wait(150);
    const read = await t.run(() => [...document.querySelectorAll('pro-strip')].map((s) => {
      const q = s.shadowRoot, f = q.querySelector('pro-fader').shadowRoot, seen = (e) => e?.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width, size = (e) => parseFloat(getComputedStyle(e).fontSize), on = (a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1; };
      const pressed = [...q.querySelectorAll('.set button, .peak, .count.rest'), f.querySelector('.typed')].filter(seen);
      return { small: [...[...q.querySelectorAll('.set button')].map((e) => [e, 12]), ...[...q.querySelectorAll('dt, dd, .peak, .count.rest'), ...f.querySelectorAll('.mark, .n')].map((e) => [e, 11])].filter(([e, n]) => seen(e) && size(e) < n).map(([e]) => e.className || e.localName), over: pressed.flatMap((a, i) => pressed.slice(i + 1).filter((b) => on(a, b)).map((b) => `${a.className} on ${b.className}`)), cut: [...q.querySelectorAll('dt')].filter((e) => e.scrollWidth > e.clientWidth + 1).length };
    })); for (const r of read) eq(r, { small: [], over: [], cut: 0 }, `${h}`);
  }
  clean();
});
test('how many effects a low strip has is counted anew as one more comes into the page\'s own list and as one goes', async () => {
  await t.put('<pro-mixer id="m" keeps-one style="width:420px;height:310px"><pro-strip id="a" label="Voice" wide apart><ul slot="inserts" style="margin:0;padding:0;list-style:none"><li style="height:24px">Compressor</li></ul></pro-strip></pro-mixer>'); await t.wait(150);
  const read = () => t.run(() => { const c = document.querySelector('#a').shadowRoot.querySelector('.count'); return [c.offsetHeight > 0, c.textContent.trim()]; }); eq((await read())[0], false);
  await t.run(() => { const ul = document.querySelector('#a ul'); for (const x of ['EQ', 'Gate', 'Delay']) ul.append(Object.assign(document.createElement('li'), { textContent: x, style: 'height:24px' })); }); await t.wait(120); eq(await read(), [true, '+3']);
  await t.run(() => document.querySelector('#a li').remove()); await t.wait(120); eq(await read(), [true, '+2']); clean();
});
test('at every height a strip says that it has more effects than are seen, by their number or by a list that fades', async () => {
  await t.put(`<pro-mixer keeps-one style="width:420px;height:220px"><pro-strip id="a" label="Voice" wide apart><ul slot="inserts" style="margin:0;padding:0;list-style:none">${['EQ', 'Gate', 'Tamer', 'Compressor'].map((x) => `<li style="height:24px">${x}</li>`).join('')}</ul></pro-strip></pro-mixer>`);
  for (const h of [220, 260, 300, 340, 380, 420, 460, 500, 460, 420, 380, 340, 300, 220]) {
    await t.run((h) => { document.querySelector('pro-mixer').style.height = `${h}px`; }, h); await t.wait(120);
    const [hidden, number, fades, room] = await t.run(() => { const q = document.querySelector('#a').shadowRoot, l = q.querySelector('slot[name=inserts]'), foot = l.getBoundingClientRect().bottom; return [[...document.querySelectorAll('#a li')].filter((e) => e.getBoundingClientRect().bottom > foot + 1).length, q.querySelector('.count').offsetHeight > 0, l.classList.contains('more'), parseFloat(getComputedStyle(l).paddingRight)]; });
    eq([number || fades, number && fades], [hidden > 0, false], `${h}: ${hidden} out of sight`); eq(room > 9, number, `${h}: room for the number`);
    // Scrolled to its last, what is over that is told in the same way.
    const [past, more] = await t.run(async () => { const l = document.querySelector('#a').shadowRoot.querySelector('slot[name=inserts]'); l.scrollTop = 999; await new Promise((done) => setTimeout(done, 60)); const is = [l.classList.contains('past'), l.classList.contains('more')]; l.scrollTop = 0; await new Promise((done) => setTimeout(done, 60)); return is; });
    eq([past, more], [fades, false], `${h}: at its end`);
  }
  clean();
});
test('a typed level that is none has a red edge on its number, and says why to who hears the page', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<pro-strip id="s" label="A" wide style="height:300px"></pro-strip>'); await t.wait(60); const read = () => t.run(() => { const f = document.querySelector('#s').shadowRoot.querySelector('pro-fader').shadowRoot, b = f.querySelector('[role=slider]'); return [getComputedStyle(f.querySelector('.typed')).boxShadow, b.getAttribute('aria-invalid'), b.getAttribute('aria-description') ?? '']; });
    const was = await read(); await t.set('#s', { wrong: 'That is no level' }); await t.wait(40); const [edge, invalid, says] = await read(); ok(edge.startsWith(`rgb(${(await t.colour('danger')).join(', ')})`), edge); eq(invalid, 'true'); ok(says.includes('That is no level')); await t.set('#s', { wrong: '' }); await t.wait(40); eq(await read(), was);
  }
  clean();
});
test('a peak that reached the top is as red as the light over its meter', async () => {
  await t.put('<pro-strip id="s" label="A" wide style="height:300px"></pro-strip>'); const read = () => t.run(() => { const q = document.querySelector('#s').shadowRoot, p = q.querySelector('.peak'); return [p.textContent, p.classList.contains('over')]; });
  await levels({ s: { level: -0.1 } }); eq(await read(), ['−0.1', false]); await levels({ s: { level: 0 } }); eq((await read())[1], true);
  await t.put('<pro-mixer style="width:420px;height:220px"><pro-strip id="s" label="A" wide apart></pro-strip></pro-mixer>'); await levels({ s: { level: 0 } }); await t.wait(150);
  const [box, words, solo] = await t.run(() => { const q = document.querySelector('#s').shadowRoot, p = q.querySelector('.peak'), r = document.createRange(), at = (x) => { const b = x.getBoundingClientRect(); return [b.left, b.right]; }; r.selectNodeContents(p); return [at(p), at(r), at([...q.querySelectorAll('.set button')].at(-1))]; });
  near(box[1], solo[1], 0.6); near(words[0] - box[0], box[1] - words[1], 1.1); clean();
});
test('an offer beside strips that are all seen is told when its words have no room, and one after strips that scroll is not', async () => {
  const at = (w) => t.put(`<pro-mixer id="m" master-alone style="height:300px;width:${w}px"><pro-strip id="a" label="A" wide></pro-strip><pro-strip id="out" kind="master" label="Master" wide></pro-strip><pro-button id="o" slot="offer" icon="plus"><span>Reverb and more</span></pro-button></pro-mixer><style>[data-slim] > span { display: none; }</style>`).then(() => t.wait(150)).then(() => t.run(() => [document.querySelector('#o').hasAttribute('data-slim'), document.querySelector('#m').hasAttribute('data-loose')]));
  eq([await at(620), await at(310), await at(258)], [[false, false], [true, false], [false, false]]);
  await t.run(() => { document.querySelector('#m').style.width = '620px'; }); await t.wait(120); eq(await t.run(() => document.querySelector('#o').hasAttribute('data-slim')), false); clean();
});
test('the line of a number of the scale stands clear of its minus, and the ring of a fader beside a meter is whole', async () => {
  await sharp(); await t.put('<pro-strip id="s" label="A" wide style="height:300px"></pro-strip>'); await t.wait(80);
  const [line, minus, ring, meter] = await t.run(() => { const q = document.querySelector('#s').shadowRoot, f = q.querySelector('pro-fader').shadowRoot, m = [...f.querySelectorAll('.mark')].find((x) => x.textContent.startsWith('−')), r = m.getBoundingClientRect(), css = getComputedStyle(m, '::before'), b = f.querySelector('[role=slider]'); b.focus(); const o = getComputedStyle(b); return [r.left + parseFloat(css.left) + parseFloat(css.width), r.left, b.getBoundingClientRect().right + parseFloat(o.outlineOffset) + parseFloat(o.outlineWidth), q.querySelector('pro-meter').getBoundingClientRect().left]; });
  ok(minus - line >= 6, `${line} before ${minus}`); await t.key('ArrowUp'); ok(ring <= meter + 0.5, `the ring ends at ${ring}, the meter begins at ${meter}`); clean();
});
