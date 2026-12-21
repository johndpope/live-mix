// What a clip, a lane, a mark, the line over a clip, a wave and the words have to say:
// what is written and drawn on each, and what a hand, a finger and the keys do with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, near } from './tools.mjs';
const t = onPage();
const eq = assert.deepEqual;

// Everything that is told, with the names of the elements in it. The markup first.
const TYPES = 'seek choose remove change input edit mark seen fault speaker accept leave drop-it take';
const put = async (html) => {
  await t.put(html);
  await t.run((types) => {
    const name = (v) => (v instanceof Element ? v.label || v.id || v.localName : Array.isArray(v) ? v.map(name) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, name(x)])) : v);
    if (!window.told) for (const type of types.split(' ')) document.addEventListener(type, (e) => { window.told.push({ type, on: e.target.localName, ...name(e.detail) }); (window.raw ??= {})[type] = e.detail; });
    window.told = [];
  }, TYPES);
};
const told = (type) => t.run((k) => window.told.filter((e) => e.type === k), type);
const line = (lanes, more = '', style = '') => `<pro-timeline id="tl" length="60" zoom="20" time="40" ${more} style="height:360px;width:860px;${style}">${lanes}</pro-timeline>`;
const lane = (clips, more = '') => `<pro-lane label="A" kind="v" ${more}>${clips}</pro-lane>`;
const frames = (n = 3) => t.run((k) => new Promise((r) => { const go = (i) => (i ? requestAnimationFrame(() => go(i - 1)) : r()); go(k); }), n);
const clip = (sel, ...keys) => t.run(([s, k]) => { const c = document.querySelector(s); return Object.fromEntries(k.map((p) => [p, c[p]])); }, [sel, keys]);
// Where a time stands on a lane, on the page.
const at = (time, label = 'A', part = 0.5) => t.run(([s, l, p]) => { const tl = document.querySelector('pro-timeline'), r = [...tl.lanes].find((x) => x.label === l).$('.body').getBoundingClientRect(); return { x: tl.x(s), y: r.y + r.height * p }; }, [time, label, part]);
const finger = async () => { await t.open({ viewport: { width: 860, height: 700 }, hasTouch: true, isMobile: true }); const cdp = await t.context.newCDPSession(t.page); return (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: p.map((q, id) => ({ x: q.x, y: q.y, id })) }); };
const tap = async (sel, part) => { const p = await t.at(sel, part); await t.page.touchscreen.tap(p.x, p.y); await t.wait(60); };
// The words that are seen in the head of a clip.
const head = (sel) => t.run((s) => { const q = (n) => [...document.querySelector(s).shadowRoot.querySelectorAll(n)].filter((e) => e.offsetWidth).map((e) => e.textContent); return { name: q('.name')[0] ?? '', note: q('.note')[0] ?? '', tags: q('.tag'), long: q('.long')[0] ?? '' }; }, sel);
// A wave that is loud all along, so that a picture of it is easily asked.
const sound = (sel, more = {}) => t.run(([s, m]) => { const el = document.querySelector(s), n = 400; el.peaks = { rate: 100, min: Array(n).fill(-1), max: Array(n).fill(1), ...m }; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, [sel, more]);
// How much ink the drawing on a clip has at these places, from 0 to 255: x is the time on
// the timeline, y from 0 to 1 of the clip's height.
const ink = (sel, ...points) => t.run(([s, all]) => {
  const c = document.querySelector(s), tl = c.closest('pro-timeline'), cv = c.shadowRoot.querySelector('canvas'), r = cv.getBoundingClientRect(), ctx = cv.getContext('2d'), k = cv.width / r.width;
  return all.map(([time, y]) => ctx.getImageData(Math.round((tl.x(time) - r.x) * k), Math.min(cv.height - 1, Math.round(y * cv.height)), 1, 1).data[3]);
}, [sel, points]);

// ——— What is said after a name

test('the facts of a clip leave whole, the last one first, and the name stays', async () => {
  await put(line(lane('<pro-clip id="c" label="Dusty break" note="96 bpm" tags="straight | 2 bars" start="0" end="20"></pro-clip>')));
  const seen = [];
  for (const end of [20, 13, 11, 8.5, 5]) { await t.set('#c', { end }); await frames(); const h = await head('#c'); seen.push([h.note, ...h.tags, h.long].filter(Boolean).length); assert.equal(h.name, 'Dusty break', `at ${end} s`); }
  eq(seen, [...seen].sort((a, b) => b - a)); assert.equal(seen[0], 4); assert.equal(seen.at(-1), 0);
  await t.set('#c', { end: 20 }); await frames(); eq(await head('#c'), { name: 'Dusty break', note: '96 bpm', tags: ['straight', '2 bars'], long: '20.0 s' });
  // Nothing of it is cut or goes past the clip at any width.
  const bad = await t.run(async () => { const c = document.querySelector('#c'), out = []; for (let end = 1; end < 20; end += 0.35) { c.end = end; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const box = c.getBoundingClientRect(); for (const e of c.shadowRoot.querySelectorAll('.note, .tag, .long')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > box.right || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'hidden')) out.push([end, e.textContent]); } } return out; }); eq(bad, []);
});
test('the facts are in the words of a clip for who does not see it, and in its tip, however narrow it is', async () => {
  await put(line(lane('<pro-clip id="c" label="Pad" note="Am7" tags="60%" start="0" end="1"></pro-clip>')));
  const w = await t.run(() => { const c = document.querySelector('#c'); return [c.getAttribute('aria-label'), c.dataset.proTip]; }); assert.match(w[0], /^Pad, .*Am7, 60%$/); assert.match(w[1], /Am7, 60%/);
  await t.set('#c', { note: '' }); await frames(); assert.doesNotMatch(await t.run(() => document.querySelector('#c').getAttribute('aria-label')), /Am7/);
});
test('a tag of an app has an icon, a tone and a tip, and a press on it takes the clip', async () => {
  await put(line(lane('<pro-clip id="c" label="Room" start="0" end="20"></pro-clip>')));
  await t.set('#c', { tags: [{ text: 'unlinked', icon: 'unlink', tone: 'warn', tip: 'It no longer moves with its picture' }, { icon: 'lock', tip: 'Kept' }] }); await frames();
  const r = await t.run(() => [...document.querySelector('#c').shadowRoot.querySelectorAll('.tag')].map((e) => ({ warn: e.matches('.warn'), svg: Boolean(e.querySelector('svg')), text: e.textContent, tip: e.dataset.proTip }))); eq(r, [{ warn: true, svg: true, text: 'unlinked', tip: 'It no longer moves with its picture' }, { warn: false, svg: true, text: '', tip: 'Kept' }]);
  // Who has no pointer to hold over it has it in the clip's own words.
  assert.match(await t.run(() => document.querySelector('#c').getAttribute('aria-label')), /unlinked: It no longer moves with its picture, Kept/);
  const p = await t.at('#c', '.tag'); await t.page.mouse.move(p.x, p.y); await t.wait(900); assert.match(await t.run(() => [...document.querySelectorAll('[popover]:popover-open')].map((e) => (e.shadowRoot ?? e).textContent).join()), /It no longer moves/);
  await t.page.mouse.click(p.x, p.y); assert.equal(await t.get('#c', 'selected'), true); await t.dragBy(p, 60, 0, { keys: ['Control'] }); near((await clip('#c', 'start')).start, 3, 0.1);
});
test('where there is no room under it, a name has the colour of its clip behind it', async () => {
  await put(line(`${lane('<pro-clip id="low" label="Low one" start="0" end="20"></pro-clip>', 'height="28"')}<pro-lane label="B"><pro-clip id="high" label="High one" start="0" end="20"></pro-clip></pro-lane>`));
  for (const id of ['#low', '#high']) await sound(id);
  const back = async (id) => t.run((s) => { const c = document.querySelector(s), b = getComputedStyle(c.$('.bar')).backgroundColor; return { same: b === getComputedStyle(c).backgroundColor, none: b === 'rgba(0, 0, 0, 0)' }; }, id); eq(await back('#low'), { same: true, none: false }); eq(await back('#high'), { same: false, none: true });
});
test('a long name of a clip loses its middle, and its tip has the whole', async () => {
  const a = 'Interview, evening, camera left take 2', b = 'Interview, evening, camera left take 3';
  await put(line(lane(`<pro-clip id="a" label="${a}" start="0" end="7"></pro-clip><pro-clip id="b" label="${b}" start="8" end="15"></pro-clip>`))); await frames();
  const [x, y] = [(await head('#a')).name, (await head('#b')).name]; assert.match(x, /^Interv.*….*take 2$/); assert.match(y, /….*take 3$/); assert.notEqual(x, y); assert.ok((await t.run(() => document.querySelector('#a').dataset.proTip)).startsWith(`${a}|`));
  assert.ok(await t.run(() => { const c = document.querySelector('#a'), n = c.$('.name'); return n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().right <= c.getBoundingClientRect().right; }));
  await t.set('#a', { end: 7.9, start: 0 }); await t.run(() => document.querySelector('#tl').zoomTo(60, 0)); await frames(); assert.equal((await head('#a')).name, a);
});
test('a name on a clip has room for the space that the page gives between its words', async () => {
  await put(line(lane('<pro-clip id="a" label="A day in the old town with Anna, take 2" start="0" end="7"></pro-clip>'), '', 'word-spacing:6px')); await frames();
  const [name, over, space] = await t.run(() => { const n = document.querySelector('#a').$('.name'); return [n.textContent, n.scrollWidth - n.clientWidth, getComputedStyle(n).wordSpacing]; }); assert.equal(space, '6px'); assert.match(name, /….*take 2$/); assert.ok(over <= 1, `${name}: ${over} too wide`);
});
test('a long name of a lane loses its middle too, and comes back whole when the head is wider', async () => {
  await put(line('<pro-lane id="l" label="Rooftop interview, camera 2 left"></pro-lane><pro-lane id="r" label="Rooftop interview, camera 2 right"></pro-lane>', 'head="136"')); await frames();
  const of = (s) => t.run((q) => { const n = document.querySelector(q).$('.name'); return [n.textContent, n.scrollWidth <= n.clientWidth + 1, n.title || n.dataset.proTip || '']; }, s), a = await of('#l'), b = await of('#r');
  assert.match(a[0], /….*left$/); assert.match(b[0], /….*right$/); assert.ok(a[1] && b[1]); assert.match(a[2], /Rooftop interview, camera 2 left/);
  await t.set('#tl', { head: 320 }); await frames(4); assert.equal((await of('#l'))[0], 'Rooftop interview, camera 2 left');
});

// ——— What is drawn on it

test('hits and notes stand in every pass, and are turned round where it runs backwards', async () => {
  await put(line(lane('<pro-clip id="c" start="2" end="14" source="4" loops></pro-clip>', 'height="96"')));
  await t.run(() => { document.querySelector('#c').hits = [1]; }); await frames();
  // One hit at 1 s of a source of 4: at 3, 7 and 11 s. In between there is nothing.
  let r = await ink('#c', [3, 0.8], [7, 0.8], [11, 0.8], [5, 0.8], [9, 0.8]); assert.ok(r[0] > 60 && r[1] > 60 && r[2] > 60, r.join()); eq(r.slice(3), [0, 0]);
  await t.set('#c', { reversed: true }); await frames(); r = await ink('#c', [5, 0.8], [9, 0.8], [13, 0.8], [3, 0.8], [7, 0.8]); assert.ok(r[0] > 60 && r[1] > 60 && r[2] > 60, r.join()); eq(r.slice(3), [0, 0]);
  await t.run(() => { const c = document.querySelector('#c'); c.hits = []; c.reversed = false; c.look = 'notes'; c.notes = [{ start: 0, length: 1, pitch: 60 }]; }); await frames();
  const full = (a) => a.map((v) => v > 100); eq(full(await ink('#c', [2.5, 0.96], [6.5, 0.96], [10.5, 0.96], [4.5, 0.96], [8.5, 0.96])), [true, true, true, false, false]);
  await t.set('#c', { reversed: true }); await frames(); eq(full(await ink('#c', [5.5, 0.96], [9.5, 0.96], [13.5, 0.96], [3.5, 0.96], [7.5, 0.96])), [true, true, true, false, false]);
  // A source that starts later, and runs twice as fast, by the same rule.
  await t.set('#c', { reversed: false, offset: 2, rate: 2 }); await frames(); eq(full(await ink('#c', [3.25, 0.96], [5.25, 0.96], [2.25, 0.96])), [true, true, false]);
});
test('a clip that is carried takes a hit of a later pass', async () => {
  await put(line(`${lane('<pro-clip id="loop" label="Loop" start="0" end="12" source="4" loops></pro-clip>')}<pro-lane label="B" kind="v"><pro-clip id="c" label="C" start="20" end="22"></pro-clip></pro-lane>`));
  await t.run(() => { document.querySelector('#loop').hits = [1]; }); await frames(); await t.dragBy(await at(21, 'B', 0.88), (9.2 - 20) * 20, 0); near((await clip('#c', 'start')).start, 9, 0.001);
  await put(line(`${lane('<pro-clip id="loop" label="Loop" start="0" end="12" source="4" loops reversed></pro-clip>')}<pro-lane label="B" kind="v"><pro-clip id="c" label="C" start="20" end="22"></pro-clip></pro-lane>`));
  await t.run(() => { document.querySelector('#loop').hits = [1]; }); await frames(); await t.dragBy(await at(21, 'B', 0.88), (7.2 - 20) * 20, 0); near((await clip('#c', 'start')).start, 7, 0.001);
});
test('an average is drawn full inside its peaks, which are soft', async () => {
  await put(line(lane('<pro-clip id="c" start="0" end="4"></pro-clip>', 'height="96"'), 'zoom="60"')); await sound('#c', { mean: Array(400).fill(0.3) });
  const y = await t.run(() => { const c = document.querySelector('#c'), h = c.offsetHeight, top = c._top; return { mid: (top + (h - top) / 2) / h, out: (top + (h - top) * 0.15) / h }; }), [mid, out] = await ink('#c', [2, y.mid], [2, y.out]); assert.ok(out > 40 && mid > out * 1.6, `${mid} ${out}`);
  await sound('#c', { mean: undefined }); const [a, b] = await ink('#c', [2, y.mid], [2, y.out]); near(a, b, 2);
});
test('the pass that is not chosen is an outline behind the sound, and only where it is high enough', async () => {
  await put(line(`${lane('<pro-clip id="c" start="0" end="4"></pro-clip>', 'height="96"')}<pro-lane label="B" height="24"><pro-clip id="low" start="0" end="4"></pro-clip></pro-lane>`, 'zoom="60"'));
  const any = (s) => t.run((q) => { const cv = document.querySelector(q).shadowRoot.querySelector('canvas'); if (!cv) return 0; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n += 1; return n / (d.length / 4); }, s);
  await t.run(() => { for (const id of ['c', 'low']) document.querySelector(`#${id}`).behind = { rate: 100, max: Array(400).fill(0.7) }; }); await frames(); const n = await any('#c'); assert.ok(n > 0.005 && n < 0.12, `${n}`); assert.equal(await any('#low'), 0);
});
test('a change over a span is a hatch as long as it takes, and no longer', async () => {
  await put(line(lane('<pro-clip id="c" start="0" end="10" fade-in="3" look="span"></pro-clip>'))); await frames();
  const n = await t.run(() => { const c = document.querySelector('#c'), cv = c.shadowRoot.querySelector('canvas'), k = cv.width / cv.getBoundingClientRect().width, d = cv.getContext('2d').getImageData(0, cv.height - 3, cv.width, 1).data, on = []; for (let x = 0; x < cv.width; x += 1) if (d[x * 4 + 3] > 60) on.push(x / k); return on; }); assert.ok(n.length >= 18 && n.length <= 21, `${n.length}`); assert.ok(Math.max(...n) < 60); assert.equal(n[1] - n[0], 3);
});
test('each of the eight colours has its own ink, which an app may choose', async () => {
  await put(line(`<pro-lane label="A" color="3"><pro-clip id="a" label="Bright" start="0" end="8"></pro-clip><pro-clip id="b" label="Dark" color="2" start="9" end="17"></pro-clip></pro-lane>${lane('<pro-mark id="m" time="3" label="Here" color="3"></pro-mark>')}`));
  const of = (s, part) => t.style(s, part, 'color'), was = await of('#a', '.name'); assert.equal(await of('#b', '.name'), was);
  await t.run(() => document.documentElement.style.setProperty('--pro-on-clip-3', 'rgb(10, 20, 30)')); await frames(); assert.equal(await of('#a', '.name'), 'rgb(10, 20, 30)'); assert.equal(await of('#b', '.name'), was); assert.equal(await of('#m', '.body'), 'rgb(10, 20, 30)');
  await t.run(() => document.documentElement.style.removeProperty('--pro-on-clip-3'));
});

// ——— Slopes

test('a corner of a slope is dragged, and two slopes that would cross share the length', async () => {
  await put(line(lane('<pro-clip id="c" label="Zoom" note="2.2×" start="2" end="12" fade-in="2" fade-out="2" look="slopes"></pro-clip>'), 'grid="off"')); await t.click('#c'); await frames();
  const a = await t.at('#c', '.dot.fade-in'); near(a.x, (await at(4)).x, 1); await t.dragBy(a, 40, 0, { keys: ['Control'] }); near((await clip('#c', 'fadeIn')).fadeIn, 4, 0.06); assert.ok((await told('change')).at(-1).to.pieces[0].fadeIn > 3.9);
  await t.set('#c', { fadeIn: 9, fadeOut: 9 }); await frames(); eq(await t.run(() => document.querySelector('#c').fades), { fadeIn: 5, fadeOut: 5 }); near((await t.at('#c', '.dot.fade-in')).x, (await at(7)).x, 1); near((await t.at('#c', '.dot.fade-out')).x, (await at(7)).x, 1); assert.equal((await head('#c')).note, '2.2×');
  // The outline is high in the middle and low at its ends.
  const r = await ink('#c', [7, 0.5], [2.15, 0.2], [11.85, 0.2]); assert.ok(r[0] > 40, r.join()); eq(r.slice(1), [0, 0]);
});
test('the corners of a slope go by the keys as well', async () => {
  await put(line(lane('<pro-clip id="c" label="Zoom" start="2" end="12" fade-in="2" fade-out="2" look="slopes" selected></pro-clip>'), 'grid="off"')); await frames(); await t.run(() => document.querySelector('#c').$('.dot.fade-in').focus());
  await t.key('ArrowRight'); const { fadeIn } = await clip('#c', 'fadeIn'); assert.ok(fadeIn > 2, `${fadeIn}`); assert.match(await t.run(() => document.querySelector('#c').$('.dot.fade-in').getAttribute('aria-valuetext')), /s|f/);
});
test('on narrow slopes the amount stays when there is no room for the name', async () => {
  await put(line(lane('<pro-clip id="c" label="Punch in slowly" note="3×" start="2" end="8" fade-in="2" fade-out="2" look="slopes"></pro-clip>'))); await frames(); const h = await head('#c'); assert.equal(h.note, '3×'); assert.equal(h.name, '');
  await t.set('#c', { end: 30 }); await frames(); eq([(await head('#c')).name, (await head('#c')).note], ['Punch in slowly', '3×']);
});

// ——— More than one row high

const FIELD = (clips, more = '') => line(`<pro-lane label="A" kind="v" rows="6" height="240">${clips}</pro-lane>`, `grid="off" overlap="refuse" ${more}`);
const tall = (s) => t.run((q) => { const c = document.querySelector(q), r = c.getBoundingClientRect(), b = c.parentElement.$('.body').getBoundingClientRect(); return { top: Math.round((r.y - b.y) / (b.height / 6)), rows: Math.round(r.height / (b.height / 6)) }; }, s);
test('a clip of three rows is three rows high, and its name and its sound have that room', async () => {
  await put(FIELD('<pro-clip id="c" label="Strings" start="2" end="12" row="1" row-span="3"></pro-clip>')); await sound('#c'); eq(await tall('#c'), { top: 1, rows: 3 }); assert.ok(await t.run(() => { const c = document.querySelector('#c'); return c.shadowRoot.querySelector('canvas').getBoundingClientRect().height > 100 && !c.matches(':state(over)'); }));
});
test('it is carried along the rows, stays inside the lane, and is stopped by what stands on any of its rows', async () => {
  await put(FIELD('<pro-clip id="c" label="Tall" start="2" end="8" row="0" row-span="2"></pro-clip><pro-clip id="d" label="Wall" start="2" end="8" row="5"></pro-clip>')); const row = await t.run(() => document.querySelector('pro-lane').$('.body').offsetHeight / 6);
  await t.dragBy(await at(5, 'A', 0.1), 0, row * 2, { keys: ['Control'] }); eq(await tall('#c'), { top: 2, rows: 2 }); assert.equal((await told('change')).at(-1).to.pieces[0].row, 2);
  // Two further would put its foot on the wall's row, so it goes beside the wall.
  await t.dragBy(await at(5, 'A', 0.45), 0, row * 2, { keys: ['Control'] }); const c = await clip('#c', 'row', 'start', 'end'); assert.equal(c.row, 4); assert.ok(c.start >= 8 || c.end <= 2, JSON.stringify(c));
  await t.run(() => document.querySelector('#d').remove()); await t.set('#c', { row: 0 }); await frames(); await t.dragBy(await at((c.start + c.end) / 2, 'A', 0.1), 0, row * 9, { keys: ['Control'] }); eq(await tall('#c'), { top: 4, rows: 2 });
});
test('⌥↑ and ⌥↓ take it along the rows, and then to the next lane', async () => {
  await put(line('<pro-lane label="A" kind="v" rows="4" height="160"><pro-clip id="c" label="Tall" start="2" end="8" row="1" row-span="2"></pro-clip></pro-lane><pro-lane label="B" kind="v" rows="4" height="160"></pro-lane>')); await t.click('#c'); await t.key('Alt+ArrowDown'); assert.equal((await clip('#c', 'row')).row, 2);
  const where = () => t.run(() => [document.querySelector('#c').parentElement.label, document.querySelector('#c').row]); await t.key('Alt+ArrowDown'); eq(await where(), ['B', 0]); await t.key('Alt+ArrowUp'); eq(await where(), ['A', 2]); await t.key('Alt+ArrowUp', 'Alt+ArrowUp'); eq(await where(), ['A', 0]);
});
test('a brush of two rows shows and asks for what it lays, on the row under the hand', async () => {
  await put(FIELD('<pro-clip id="d" label="Wall" start="2" end="8" row="0"></pro-clip>', 'tool="paint"')); await t.run(() => { document.querySelector('#tl').brush = { label: 'Pad', length: 4, rowSpan: 2 }; });
  const p = await at(3, 'A', 2.5 / 6); await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); await t.page.mouse.move(p.x + 6, p.y); await frames();
  const g = await t.run(() => { const tl = document.querySelector('#tl'), g_ = tl.$('.ghosts').firstChild?.getBoundingClientRect(), b = document.querySelector('pro-lane').$('.body').getBoundingClientRect(); return g_ && [Math.round((g_.y - b.y) / (b.height / 6)), Math.round(g_.height / (b.height / 6))]; }); eq(g, [2, 2]);
  await t.page.mouse.up(); const e = (await told('edit')).at(-1); eq([e.row, e.brush.rowSpan], [2, 2]);
});
test('a lane that finds its own rows finds as many as a clip needs', async () => {
  await put(line('<pro-lane label="A" kind="v" rows="auto" height="160"><pro-clip id="a" label="One" start="0" end="8"></pro-clip><pro-clip id="b" label="Two" start="2" end="9" row-span="2"></pro-clip><pro-clip id="c" label="Three" start="8.5" end="12"></pro-clip><pro-clip id="d" label="Four" start="4" end="6"></pro-clip></pro-lane>')); await frames();
  const r = await t.run(() => { const b = [...document.querySelectorAll('pro-clip')].map((c) => [c.label, c.getBoundingClientRect()]), out = []; for (const [n, p] of b) for (const [m, q] of b) if (n < m && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push([n, m]); return { out, many: document.querySelector('pro-lane').many }; }); eq(r, { out: [], many: 4 });
});

// ——— What a lane says

const META = '<pro-lane id="v" label="Camera A" kind="video" link="a"><pro-clip id="c" label="A001" start="0" end="30"></pro-clip></pro-lane><pro-lane id="s" label="Camera A" kind="audio" link="a" height="64"><pro-meter slot="meter" flat thin label="Camera A" level="-14" from="left"></pro-meter></pro-lane><pro-lane id="o" label="Bed" kind="audio" link="b"></pro-lane>';
const states = (s, ...names) => t.run(([q, n]) => n.filter((k) => document.querySelector(q).matches(`:state(${k})`)), [s, names]);
test('neighbours with the same link have one bracket, and it lets the hand through', async () => {
  await put(line(META)); eq(await states('#v', 'tied', 'first', 'final'), ['tied', 'first']); eq(await states('#s', 'tied', 'first', 'final'), ['tied', 'final']); eq(await states('#o', 'tied', 'first', 'final'), []);
  const [a, b] = [await t.at('#v', '.tie i'), await t.at('#s', '.tie i')]; near(a.b, b.t, 2); assert.equal(a.x, b.x); const n = await t.at('#v', '.name'); assert.ok(a.r <= n.l);
  assert.match(await t.run(() => document.querySelector('#v').$('.words').getAttribute('aria-label')), /linked/); await t.page.mouse.click(a.x - 1, a.y); assert.equal(await t.get('#v', 'selected'), true);
  // It follows what is true now.
  await t.set('#o', { link: 'a' }); await frames(); eq(await states('#s', 'tied', 'first', 'final'), ['tied']); eq(await states('#o', 'tied', 'final'), ['tied', 'final']); await t.set('#v', { link: '' }); await frames(); eq(await states('#v', 'tied'), []); assert.equal(await t.run(() => Boolean(document.querySelector('#v').$('.tie'))), false);
});
test('the line is stronger where one kind of lane ends and the next begins', async () => {
  await put(line(META)); eq(await states('#v', 'turn'), []); eq(await states('#s', 'turn'), ['turn']); eq(await states('#o', 'turn'), []); assert.notEqual(await t.style('#s', '.row', 'boxShadow'), await t.style('#o', '.row', 'boxShadow'));
});
test('a level stands under the name where the lane is high enough and its head is wide', async () => {
  await put(line(META)); const seen = () => t.run(() => { const r = document.querySelector('pro-meter').getBoundingClientRect(); return r.height > 0 && r.width > 40; }), n = await t.at('#s', '.name'), m = await t.at('pro-meter'); assert.ok(await seen()); assert.ok(m.t >= n.b - 1 && m.b <= (await t.at('#s', '.row')).b);
  await t.set('#s', { height: 32 }); await frames(4); assert.equal(await seen(), false); await t.set('#s', { height: 64 }); await frames(4); assert.ok(await seen()); await t.set('#tl', { head: 48 }); await frames(4); assert.equal(await seen(), false);
});
test('a lane has playheads of its own, which are moved and never drawn again', async () => {
  await put(line(META)); await sound('#c'); const r = await t.run(async () => {
    const l = document.querySelector('#v'), c = document.querySelector('#c'), old = c.sketch; let drawn = 0; c.sketch = function (...a) { drawn += 1; return old.apply(this, a); }; let many = 0; const sees = new MutationObserver((all) => { many += all.filter((m) => m.type === 'childList').length; });
    l.heads = [{ time: 3 }, { time: 8, level: 0.5, color: 2 }]; sees.observe(l.shadowRoot, { subtree: true, childList: true });
    for (let i = 0; i < 20; i += 1) { l.heads = [{ time: 3 + i / 10 }, { time: 8 + i / 10, level: 0.5, color: 2 }]; await new Promise(requestAnimationFrame); }
    const tl = document.querySelector('#tl'), all = [...l.$('.heads').children].map((e) => e.getBoundingClientRect()), row = l.$('.body').getBoundingClientRect(); return { drawn, many, x: all.map((b) => b.x), want: [tl.x(4.9), tl.x(9.9)], tall: all.map((b) => b.height / row.height), inside: all.every((b) => b.top >= row.top - 1 && b.bottom <= row.bottom + 1) };
  }); assert.equal(r.drawn, 0); assert.equal(r.many, 0); near(r.x[0], r.want[0], 1); near(r.x[1], r.want[1], 1); near(r.tall[0], 1, 0.02); near(r.tall[1], 0.5, 0.02); assert.ok(r.inside);
  await t.set('#v', { heads: [] }); assert.equal(await t.run(() => document.querySelector('#v').$('.heads').children.length), 0);
});
const faulty = async () => { await put(line(META)); await t.run(() => { document.querySelector('#s').faults = [{ start: 14, end: 20, text: 'Loud', amount: '+3 dB', kind: 'danger' }, { start: 5, end: 9, text: 'Sound runs late', amount: '+0.4 s' }]; document.querySelector('#v').faults = [{ start: 24, end: 24.02, text: 'Black' }]; }); await frames(4); };
test('a fault is pressed on its lane or under the ruler: it goes there, and says which', async () => {
  await faulty(); const f = await t.at('#s', '.fault'); await t.page.mouse.click(f.x, f.b - 2); near(await t.get('#tl', 'time'), 5, 0.001); let e = (await told('fault')).at(-1); eq([e.lane, e.fault.text, e.fault.amount], ['Camera A', 'Sound runs late', '+0.4 s']);
  const all = await t.run(() => [...document.querySelector('#tl').shadowRoot.querySelectorAll('.faults .fault')].map((b) => { const r = b.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, name: b.getAttribute('aria-label'), up: r.bottom <= document.querySelector('#v').getBoundingClientRect().top + 1 }; }));
  eq(all.map((b) => b.name.split(',')[0]), ['Sound runs late', 'Loud', 'Black']); assert.ok(all.every((b) => b.up)); assert.match(all[1].name, /\+3 dB/); await t.page.mouse.click(all[1].x + 5, all[1].y); near(await t.get('#tl', 'time'), 14, 0.001); eq((await told('fault')).length, 2); eq(await told('change'), []);
  // It has a tip, since the mark alone is only a place.
  await t.page.mouse.move(all[2].x + 1, all[2].y); await t.wait(900); assert.match(await t.run(() => [...document.querySelectorAll('[popover]:popover-open')].map((p) => (p.shadowRoot ?? p).textContent).join()), /Black/);
  // Without faults there is no strip.
  const h = (await t.at('#tl', '.top')).h; await t.run(() => { document.querySelector('#s').faults = []; document.querySelector('#v').faults = []; }); await frames(4); assert.ok((await t.at('#tl', '.top')).h < h - 6); near((await t.at('#v')).t, (await t.at('#tl', '.top')).b, 1);
});
test('the faults are one stop of the keys, with ← and → along them', async () => {
  await faulty(); await t.run(() => document.querySelector('#tl').shadowRoot.querySelector('.faults [tabindex="0"]').focus()); const on = () => t.run(() => document.querySelector('#tl').shadowRoot.activeElement?.getAttribute('aria-label')?.split(',')[0]);
  assert.equal(await on(), 'Sound runs late'); await t.key('ArrowRight'); assert.equal(await on(), 'Loud'); await t.key('Enter'); near(await t.get('#tl', 'time'), 14, 0.001); await t.key('ArrowRight', 'Space'); near(await t.get('#tl', 'time'), 24, 0.001); eq((await told('fault')).map((e) => e.fault.text), ['Loud', 'Black']); assert.equal(await t.run(() => document.querySelector('#tl').shadowRoot.querySelectorAll('.faults [tabindex="0"]').length), 1);
});
test('the amount of a fault is written at its start, whole or not at all', async () => {
  await faulty(); const seen = () => t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('.fault b')].map((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && [b.textContent, Math.round(r.x - b.parentElement.getBoundingClientRect().x)]; })); eq(await seen(), [['+0.4 s', 0], ['+3 dB', 0]]);
  await t.run(() => document.querySelector('#tl').zoomTo(4, 0)); await frames(4); eq(await seen(), [false, ['+3 dB', 0]]); await t.set('#s', { height: 24 }); await frames(4); eq(await seen(), [false, false]);
});
test('a band has a colour, may be off, and says what it is', async () => {
  await put(line('<pro-lane id="l" label="Seen" kind="signal" height="40"></pro-lane>', 'empty-press="seek"')); await t.run(() => { document.querySelector('#l').bands = [{ start: 1, end: 9, color: 1, label: 'Ada', text: 'Ada, on camera A' }, { start: 9, end: 17, color: 4, text: 'Ben' }, { start: 17, end: 25, off: true, text: 'Camera off' }, { start: 26, end: 30 }]; }); await frames(4);
  const c = await t.run(() => { const tl = document.querySelector('#tl'), cv = document.querySelector('#l').$('.back canvas'), r = cv.getBoundingClientRect(), k = cv.width / r.width, ctx = cv.getContext('2d'); return [7, 9.02, 15, 21, 28].map((s) => [...ctx.getImageData(Math.round((tl.x(s) - r.x) * k), Math.round(cv.height * 0.8), 1, 1).data]); });
  assert.notEqual(c[0].slice(0, 3).join(), c[2].slice(0, 3).join()); assert.ok(c[1][3] > c[2][3] + 40, 'a line where the next one begins'); assert.equal(c[3][3], 0); assert.ok(c[4][3] > 20 && c[4][3] < c[0][3]);
  const p = await at(5, 'Seen'); await t.page.mouse.move(p.x, p.y); await t.wait(900); assert.match(await t.run(() => [...document.querySelectorAll('[popover]:popover-open')].map((e) => (e.shadowRoot ?? e).textContent).join()), /Ada, on camera A/); assert.match(await t.run(() => document.querySelector('#l').$('.said').textContent), /Ada, on camera A.*Ben.*Camera off/);
  // It is behind the hand: a press between two clips still goes there.
  await t.page.mouse.click(p.x, p.y); near(await t.get('#tl', 'time'), 5, 0.1);
});

// ——— Marks

test('a mark shows who made it by its shape and a sign, and says it', async () => {
  await put(line(lane('<pro-mark id="p" time="2" label="Mine" by="person"></pro-mark><pro-mark id="a" time="8" label="Theirs" by="agent"></pro-mark><pro-mark id="o" time="14" label="Sent" by="outside"></pro-mark><pro-mark id="n" time="20" label="Plain"></pro-mark>'))); await frames();
  const of = (s) => t.run((q) => { const m = document.querySelector(q), b = getComputedStyle(m.$('.body')); return { sign: Boolean(m.$('.i svg')), full: b.backgroundColor, says: m.getAttribute('aria-label') }; }, s), [p, a, o, n] = [await of('#p'), await of('#a'), await of('#o'), await of('#n')];
  assert.equal(p.full, n.full); assert.notEqual(a.full, n.full); eq([p.sign, a.sign, o.sign, n.sign], [false, true, true, false]); assert.match(p.says, /by a person/); assert.match(a.says, /by an agent/); assert.match(o.says, /from outside/); assert.doesNotMatch(n.says, /by /);
});
test('a mark that was changed has a corner until it is looked at', async () => {
  await put(line(lane('<pro-mark id="m" time="8" label="Too long" changed-by="Codex"></pro-mark>'))); await frames(); const corner = () => t.run(() => !document.querySelector('#m').$('.new').hidden); assert.ok(await corner()); assert.match(await t.run(() => document.querySelector('#m').getAttribute('aria-label')), /changed by Codex/);
  await t.click('#m'); await frames(); assert.equal(await corner(), false); assert.equal(await t.get('#m', 'changedBy'), ''); eq((await told('seen')).map((e) => e.mark), ['Too long']); await t.click('#m'); eq((await told('seen')).length, 1);
});

// ——— The line over a clip

const LINED = (more = '', name = 'Loop', end = 22) => line(lane(`<pro-clip id="c" label="${name}" start="2" end="${end}"><pro-automation id="u" ${more} min="0" max="100"><pro-keyframe id="k1" time="0" value="50"></pro-keyframe><pro-keyframe id="k2" time="10" value="50"></pro-keyframe><pro-keyframe id="k3" time="20" value="50"></pro-keyframe></pro-automation></pro-clip>`, 'height="80"'));
test('the line over a clip says what it is, whole or not at all', async () => {
  await put(LINED('label="Level"')); await frames(4); const what = () => t.run(() => { const e = document.querySelector('#u').$('.what'), r = e.getBoundingClientRect(), c = document.querySelector('#c').getBoundingClientRect(); return r.width ? { text: e.textContent, right: c.right - r.right < 60, inside: r.bottom <= c.bottom + 1 && r.left > c.left, whole: e.scrollWidth <= Math.ceil(r.width) } : null; }); eq(await what(), { text: 'Level', right: true, inside: true, whole: true });
  await t.set('#c', { end: 5 }); await frames(4); assert.equal(await what(), null); await put(LINED()); await frames(4); assert.equal(await what(), null);
});
test('the line over a clip leaves the name of the clip alone, also where it is laid over it later', async () => {
  const over = () => t.run(() => { const c = document.querySelector('#c'), n = c.$('.name').getBoundingClientRect(), a = document.querySelector('#u').$('.area').getBoundingClientRect(); return [n.height > 0, a.top >= n.bottom - 2, a.bottom <= c.getBoundingClientRect().bottom + 1]; });
  await put(LINED('label="Level"')); await frames(4); eq(await over(), [true, true, true]);
  await put(LINED('label="Level"')); await frames(4); await t.run(() => { const c = document.querySelector('#c'), u = document.querySelector('#u'); u.remove(); window.u = u; c.touch(); }); await frames(4); await t.run(() => document.querySelector('#c').append(window.u)); await frames(4); eq(await over(), [true, true, true]);
});
test('a point under the mouse shows where a press adds a key', async () => {
  await put(LINED('label="Level"')); await frames(4); const p = await t.run(() => { const r = document.querySelector('#u').$('.area').getBoundingClientRect(), x = document.querySelector('#tl').x(7); return { x, y: r.y + r.height / 2 }; }), cue = () => t.run(() => { const c = document.querySelector('#u').$('.cue'), r = c.getBoundingClientRect(); return c.hidden ? null : [r.x + r.width / 2, r.y + r.height / 2]; });
  assert.equal(await cue(), null); await t.page.mouse.move(p.x, p.y + 2); let c = await cue(); near(c[0], p.x, 1); near(c[1], p.y, 1); await t.page.mouse.move(p.x + 30, p.y); c = await cue(); near(c[0], p.x + 30, 1); await t.page.mouse.move(p.x, p.y + 14); assert.equal(await cue(), null);
  await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); assert.equal(await cue(), null); await t.page.mouse.move(p.x, p.y - 12, { steps: 4 }); await t.page.mouse.up(); const keys = await t.run(() => [...document.querySelectorAll('pro-keyframe')].map((k) => k.time).sort((a, b) => a - b)); assert.equal(keys.length, 4); near(keys[1], 5, 0.05);
});
test('⌥ and a click takes a key off, and ⌥ and a drag still copies it', async () => {
  await put(LINED('label="Level"')); await frames(4); const times = () => t.run(() => [...document.querySelectorAll('pro-keyframe')].map((k) => Math.round(k.time * 10) / 10).sort((a, b) => a - b)), k = await t.at('#k2'); await t.page.keyboard.down('Alt'); await t.page.mouse.click(k.x, k.y); await t.page.keyboard.up('Alt'); eq(await times(), [0, 20]);
  await t.run(() => { const e = window.raw.change; document.querySelector('#u').restore(e.from); }); await frames(4); eq(await times(), [0, 10, 20]); await t.dragBy(await t.run(() => { const r = [...document.querySelectorAll('pro-keyframe')].find((x) => x.time === 10).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }), 60, 0, { keys: ['Alt', 'Control'] }); const now = await times(); assert.equal(now.length, 4); assert.ok(now.includes(10));
});

// ——— A wave

test('a wave has a head for each note, as high as it is loud, and is not drawn again for them', async () => {
  await put('<pro-wave id="w" label="Kick" length="4" style="width:400px;margin:20px"></pro-wave>'); await sound('#w'); const r = await t.run(async () => {
    const w = document.querySelector('#w'), cv = w.shadowRoot.querySelector('canvas'), ctx = cv.getContext('2d'), fill = ctx.fill; let drawn = 0; ctx.fill = function (...a) { drawn += 1; return fill.apply(this, a); };
    for (let i = 0; i < 10; i += 1) { w.heads = [{ time: 1 + i / 100, level: 1 }, { time: 3, level: 0.25, color: 5 }]; await new Promise(requestAnimationFrame); }
    const all = [...w.$('.heads').children].map((e) => e.getBoundingClientRect()), b = w.$('.heads').getBoundingClientRect(); return { drawn, x: all.map((e) => (e.x - b.x) / b.width * 4), tall: all.map((e) => e.height / b.height) };
  }); assert.equal(r.drawn, 0); near(r.x[0], 1.09, 0.02); near(r.x[1], 3, 0.02); near(r.tall[0], 1, 0.02); near(r.tall[1], 0.25, 0.02);
  // They stay at their time when the view is moved closer.
  await t.set('#w', { zoom: 200 }); await frames(4); const x = await t.run(() => { const w = document.querySelector('#w'); return [w.$('.heads').children[0].getBoundingClientRect().x - w.$('.heads').getBoundingClientRect().x, w.x(1.09)]; }); near(x[0], x[1], 1);
});

// ——— Words

const TALK = async (more = '') => { await put(`<pro-words id="w" style="width:560px;height:260px;margin:10px" ${more}></pro-words>`); await t.run(async () => { const say = 'So um the first thing we did was we we moved it.'.split(' '); document.querySelector('#w').words = [...say.map((text, i) => ({ id: i, text, speaker: 'Ada', start: i, end: i + 0.8, ...(i === 1 && { state: 'filler proposed', note: 'A filler' }), ...((i === 7 || i === 8) && { state: 'proposed', note: 'Said twice' }) })), ...['And', 'then?'].map((text, i) => ({ id: 20 + i, text, speaker: 'Ben', start: 20 + i, end: 20.8 + i }))]; await new Promise((r) => setTimeout(r, 80)); }); };
const word = (i) => t.at('#w', `.w[data-i="${i}"]`), asked = () => t.run(() => { const a = document.querySelector('#w').$('.ask'); return a.offsetWidth > 0 ? [...document.querySelector('#w').shadowRoot.querySelectorAll('.asked')].map((e) => Number(e.dataset.i)) : null; });
const press = async (n) => { const p = await t.at('#w', `.ask button:nth-child(${n})`); await t.page.mouse.click(p.x, p.y); };
test('the head of a speaker goes to where they begin, and says who', async () => {
  await TALK(); const p = await t.run(() => { const r = [...document.querySelector('#w').shadowRoot.querySelectorAll('.who')].at(-1).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await t.page.mouse.click(p.x, p.y); eq((await told('speaker')).map(({ speaker, start, end }) => [speaker, start, end]), [['Ben', 20, 21.8]]); assert.equal((await told('seek')).at(-1).time, 20);
  // By the keys from any word they say.
  const q = await word(4); await t.page.mouse.click(q.x, q.y); await t.key('F2'); eq((await told('speaker')).at(-1).speaker, 'Ada'); assert.equal(await t.get('#w', 'time'), 0);
});
test('one proposal is taken or left by itself', async () => {
  await TALK(); assert.equal(await asked(), null); let p = await word(8); await t.page.mouse.click(p.x, p.y); eq(await asked(), [7, 8]); await press(1); let e = (await told('accept'))[0]; eq([e.words.map((w) => w.id), e.start, e.end], [[7, 8], 7, 8.8]);
  p = await word(1); await t.page.mouse.click(p.x, p.y); eq(await asked(), [1]); await press(2); eq((await told('leave'))[0].words.map((w) => w.id), [1]); eq((await told('accept')).length, 1); p = await word(4); await t.page.mouse.click(p.x, p.y); assert.equal(await asked(), null);
  await TALK('readonly'); p = await word(8); await t.page.mouse.click(p.x, p.y); assert.equal(await asked(), null);
});
test('and so by the keys: Tab to the buttons, Enter, and Escape sends them away', async () => {
  await TALK(); const p = await word(0); await t.page.mouse.click(p.x, p.y); await t.key('ArrowRight'); eq(await asked(), [1]); await t.key('Tab'); assert.equal(await t.run(() => document.querySelector('#w').shadowRoot.activeElement?.textContent), 'Take out'); await t.key('Tab', 'Enter'); eq((await told('leave')).map((e) => e.words[0].id), [1]);
  // The hand is on the words again, so the arrows go on from there.
  await t.key('ArrowLeft', 'ArrowRight'); eq(await asked(), [1]); await t.key('Escape'); assert.equal(await asked(), null); await t.key('ArrowRight', 'ArrowLeft'); eq(await asked(), [1]);
});
test('a word on a lane has the whole of it in a card', async () => {
  await put('<pro-timeline id="tl" length="60" zoom="60" style="height:140px;width:860px"><pro-lane label="Words"><pro-words on-lane id="w"></pro-words></pro-lane></pro-timeline>'); await t.run(async () => { document.querySelector('#w').words = [{ text: 'So', start: 1, end: 1.6 }, { text: 'um', start: 2, end: 2.8, state: 'filler proposed', note: 'A filler' }]; await new Promise((r) => setTimeout(r, 80)); });
  const p = await t.at('#w', '.strip span:nth-child(2)'); await t.page.mouse.move(p.x, p.y); await t.wait(900); assert.match(await t.run(() => [...document.querySelectorAll('[popover]:popover-open')].map((e) => (e.shadowRoot ?? e).textContent).join()), /um.*0:02.*A filler/);
});

// ——— A finger

test('a finger has 44 points on a fault, a speaker and a proposal, and a tap does what a click does', async () => {
  await finger(); await faulty(); const size = await t.run(() => { const b = document.querySelector('#tl').shadowRoot.querySelector('.faults .fault:last-child'), s = getComputedStyle(b, '::before'); return [parseFloat(s.width), parseFloat(s.height)]; }); assert.ok(size[0] >= 44 && size[1] >= 44, size.join());
  const f = await t.at('#tl', '.faults .fault:last-child'); await t.page.touchscreen.tap(f.x + 12, f.y - 18); await t.wait(80); near(await t.get('#tl', 'time'), 24, 0.001); eq((await told('fault')).map((e) => e.fault.text), ['Black']);
  await TALK(); const p = await word(8); await t.page.touchscreen.tap(p.x, p.y); await t.wait(80); eq(await asked(), [7, 8]); const b = await t.at('#w', '.ask button'); assert.ok(b.h >= 44 && b.w >= 44, `${b.w} ${b.h}`); await tap('#w', '.ask button'); eq((await told('accept')).length, 1);
  await tap('#w', '.who'); eq((await told('speaker')).map((e) => e.speaker), ['Ada']);
});
test('a finger carries a clip of two rows, and the corner of a slope', async () => {
  const send = await finger(), slide = async (a, dx, dy) => { await send('Start', a); await t.wait(30); for (let i = 1; i <= 8; i += 1) { await send('Move', { x: a.x + dx * i / 8, y: a.y + dy * i / 8 }); await t.wait(16); } await send('End'); await t.wait(60); };
  await put(FIELD('<pro-clip id="c" label="Tall" start="2" end="12" row="0" row-span="2" selected></pro-clip>')); const row = await t.run(() => document.querySelector('pro-lane').$('.body').offsetHeight / 6); await slide(await at(7, 'A', 1.6 / 6), 0, row * 2); eq(await tall('#c'), { top: 2, rows: 2 });
  await put(line(lane('<pro-clip id="c" label="Zoom" start="2" end="22" fade-in="4" fade-out="4" look="slopes" selected></pro-clip>'), 'grid="off"')); await frames(); const d = await t.at('#c', '.dot.fade-in'); assert.ok(d.w >= 44, `${d.w}`); await slide(d, 60, 0); const { fadeIn } = await clip('#c', 'fadeIn'); assert.ok(fadeIn > 6, `${fadeIn}`);
});

// ——— A sound that stands alone, and the line of a player

const slides = (send) => async (a, dx, dy, still = 0) => { await send('Start', a); await t.wait(still); for (let i = 1; i <= 10; i += 1) { await send('Move', { x: a.x + dx * i / 10, y: a.y + dy * i / 10 }); await t.wait(12); } await send('End'); await t.wait(120); };
const SOUND = (more = '') => put(`<button id="first">a</button><pro-wave id="w" label="Kick" length="4" start="0" end="4" gain="-6" fade-in="0.2" fade-out="0.2" points="1 2 3" time="0.5" ${more} style="width:400px;height:100px;margin:20px"></pro-wave><button id="last">b</button><div style="height:2000px"></div>`);
const inWave = (s, part) => t.run(([time, p]) => { const w = document.querySelector('#w'), r = w.getBoundingClientRect(); return { x: r.x + w.x(time), y: r.y + r.height * p }; }, [s, part]);
const stops = async (from, to) => { await t.run((f) => document.querySelector(f).focus(), from); const out = []; for (let i = 0; i < 20; i += 1) { await t.key('Tab'); const at = await t.run(() => { let a = document.activeElement; if (a.id === 'last') return 'last'; while (a.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a.dataset.grip ?? a.className; }); if (at === to) break; out.push(at); } return out; };
test('a finger that passes over the level or a slice scrolls the page or seeks; held still it takes them', async () => {
  const slide = slides(await finger()), now = () => clip('#w', 'gain', 'points', 'time'); await SOUND(); const g = await inWave(2.5, 1 - 10 ** (-18 / 40)), c = await inWave(2, 0.8), was = await now();
  for (const p of [g, c]) { await slide(p, 0, -90); assert.ok(await t.run(() => scrollY) > 40); await t.run(() => scrollTo(0, 0)); await t.wait(60); } eq(await now(), was); eq((await told('change')).length, 0);
  await t.page.touchscreen.tap(g.x, g.y); await t.wait(60); near(await t.get('#w', 'time'), 2.5, 0.03); await t.page.touchscreen.tap(c.x + 6, c.y); await t.wait(60); near(await t.get('#w', 'time'), 2.06, 0.03);
  await slide(g, 60, 0); near(await t.get('#w', 'time'), 3.1, 0.12); eq([(await now()).gain, (await now()).points], [was.gain, was.points]);
  await slide(g, 0, -30, 480); assert.ok((await now()).gain > -2, `${(await now()).gain}`); await slide(c, 40, 0, 480); near(await t.run(() => document.querySelector('#w').list[1]), 2.32, 0.15);
  // What was taken is chosen, so it needs no waiting the next time.
  const next = await inWave((await t.run(() => document.querySelector('#w').list[1])), 0.8); await slide(next, -40, 0); assert.ok(await t.run(() => document.querySelector('#w').list[1]) < 2.1);
});
test('a click on the level or a slice goes there too, and along the line of the level a drag seeks', async () => {
  await SOUND(); const g = await inWave(2.5, 1 - 10 ** (-18 / 40)), c = await inWave(1, 0.8); await t.page.mouse.click(g.x, g.y); near(await t.get('#w', 'time'), 2.5, 0.02); await t.page.mouse.click(c.x, c.y); near(await t.get('#w', 'time'), 1, 0.02);
  await t.wait(450); await t.dragBy(g, 50, 0); near(await t.get('#w', 'time'), 3, 0.05); assert.equal(await t.get('#w', 'gain'), -6); await t.dragBy(g, 0, -15); assert.ok(await t.get('#w', 'gain') > -3);
});
test('the slices are one stop: the arrows go from one to the next, and with ⌥ they move it', async () => {
  await SOUND(); eq(await stops('#first', 'last'), ['now', 'gain', 'start', 'end', 'fadeIn', 'fadeOut', 'cut']); const list = () => t.run(() => document.querySelector('#w').list), on = () => t.run(() => document.querySelector('#w').shadowRoot.activeElement?.getAttribute('aria-label'));
  await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.cut').focus()); await t.key('ArrowRight'); assert.equal(await on(), 'Slice 2 of 3, 0:02.000'); eq(await list(), [1, 2, 3]);
  await t.key('Enter'); assert.equal(await t.get('#w', 'time'), 2); await t.key('Alt+ArrowRight', 'Alt+ArrowRight'); await t.wait(600); eq(await list(), [1, 2.02, 3]); eq((await told('change')).map((e) => [e.from.points, e.to.points]), [['1 2 3', '1 2.02 3']]);
  await t.key('End', 'Delete'); eq(await list(), [1, 2.02]); assert.match(await on(), /^Slice 2 of 2/); await t.key('Delete', 'Delete'); eq(await list(), []); assert.equal(await on(), 'Playhead');
});
test('a slice with the focus of the keys shows it', async () => {
  await SOUND(); const p = await t.at('#w', '.cut'), shot = () => t.page.screenshot({ clip: { x: p.x - 8, y: p.t + 30, width: 16, height: 30 } }); const was = await shot(); await t.key('Tab'); await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.cut').focus()); await t.wait(60); assert.ok(!was.equals(await shot()));
});
test('of what is off the keys reach nothing, or what says why', async () => {
  const PLAYER = (more) => put(`<button id="first">a</button><pro-scrub id="s" length="60" in="10" out="40" ${more} style="width:400px"></pro-scrub><button id="last">b</button>`);
  await SOUND('disabled'); eq(await stops('#first', 'last'), []); await PLAYER('disabled'); eq(await stops('#first', 'last'), []);
  await SOUND('disabled why="It is locked"'); assert.equal((await stops('#first', 'last')).length, 7); eq(await t.run(() => [...document.querySelector('#w').shadowRoot.querySelectorAll('[role]')].map((e) => [e.getAttribute('aria-disabled'), e.getAttribute('aria-description')].join()).filter((x) => x !== 'true,It is locked')), []);
  await PLAYER(''); eq(await stops('#first', 'last'), ['line', 'in', 'out']); await t.key('Shift+Tab', 'Delete'); eq((await told('input')).at(-1).value, { in: 10, out: null }); eq((await told('change')).at(-1).from, { in: 10, out: 40 });
});
test('nothing of this made an error', async () => { await put(line(META)); eq(t.errors, []); });
