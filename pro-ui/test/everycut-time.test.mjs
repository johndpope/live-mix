// What a close look at every element of the time part found, each held by what is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, clean = () => eq(t.errors, []);
const as = (scheme, scale = 1) => t.run(([s, n]) => { document.documentElement.dataset.proScheme = s; document.documentElement.style.setProperty('--pro-scale', n); }, [scheme, scale]);
const sharp = (scheme = 'graphite', more = {}) => t.open({ deviceScaleFactor: 2, ...more }).then(() => as(scheme));
// The height at which the letters of a part stand: the foot of a box of no height that is put among them.
const foot = (sel, part) => t.run(([s, p]) => { const letters = (n) => (n.nodeType === 3 && n.data.trim() ? n : [...n.childNodes].map(letters).find(Boolean)), el = letters(document.querySelector(s).shadowRoot.querySelector(p)).parentElement, b = document.createElement('b'); b.style.cssText = 'display:inline-block;width:0;height:0'; el.append(b); const y = b.getBoundingClientRect().bottom; b.remove(); return y; }, [sel, part]);
const pictures = (sel) => t.run((s) => [...document.querySelector(s).shadowRoot.querySelectorAll('.film img')].map((i) => ({ x: Number.parseFloat(i.style.left), w: Number.parseFloat(i.style.width) })).sort((a, b) => a.x - b.x), sel);
const film = `<pro-timeline id="tl" style="width:800px;height:300px" length="70" zoom="10">`;

// Zoom.
test('a part of a zoom that is pressed with no pointer over it keeps its edge', async () => {
  await sharp(); await t.put(`<pro-zoom id="z" for="tl"></pro-zoom>${film}<pro-lane label="A"></pro-lane></pro-timeline>`); await t.page.mouse.move(700, 600); await t.key('Tab'); await t.page.keyboard.down(' ');
  const r = await t.at('#z', '.less'), [line, on] = await t.colours([[r.x, r.t + 0.75], [r.x, r.t + 4]], 0.5, 0.5); assert.ok(!alike(line, on, 12), `${line} stands off from ${on}`); await t.page.keyboard.up(' '); clean();
});
test('a zoom with no timeline says that there is nothing to show, and no number', async () => {
  await t.put('<pro-zoom id="z"></pro-zoom>'); const all = await t.run(() => [...document.querySelector('#z').shadowRoot.querySelectorAll('button')].map((b) => [b.textContent.trim(), b.getAttribute('aria-label')])); eq(all.find(([, name]) => /Show all of it/.test(name ?? '')), ['–', 'Show all of it']); clean();
});

// Rulers.
const ring = async (sel, part) => {
  const r = await t.at(sel, part), accent = await t.colour('accent'), xs = Array.from({ length: 60 }, (_, i) => [r.l + 8 + (i * (r.w - 16)) / 59, r.b - 1]);
  const off = (await t.colours(xs, 1, 1)).filter((c) => !alike(c, accent, 60)); return off.length;
};
test('the ring of a ruler is whole under its numbers', async () => {
  await sharp(); await t.put('<pro-ruler id="r" style="width:400px" time="90" length="100"></pro-ruler>'); await t.key('Tab'); assert.equal(await ring('#r', '.way'), 0); clean();
});
test('the ring of the ruler of a timeline is whole, also past the end of a loop', async () => {
  await sharp(); await t.put(`${film}<pro-lane label="A"></pro-lane></pro-timeline>`); await t.set('#tl', { loop: true, loopStart: 5, loopEnd: 20 }); await t.run(() => document.querySelector('#tl').shadowRoot.querySelector('.way').focus()); await t.key('ArrowRight');
  const at = await t.at('#tl', '.ruler'), accent = await t.colour('accent'), way = await t.at('#tl', '.way'), l = Math.max(at.l, way.l), r = Math.min(at.r, way.r, 800), xs = Array.from({ length: 60 }, (_, i) => [l + 30 + (i * (r - l - 60)) / 59, at.b - 1]);
  const off = (await t.colours(xs, 1, 1)).filter((c) => !alike(c, accent, 60)); assert.ok(off.length <= 3, `${off.length} of 60 places have no ring`); clean();
});
test('a ruler is named by its page', async () => { await t.put('<pro-ruler id="r" aria-label="Width of the page" time="3"></pro-ruler>'); assert.match(await t.run(() => document.querySelector('#r').shadowRoot.querySelector('.way').getAttribute('aria-label')), /^Width of the page/); clean(); });

test('what is dragged stands under the hand, however quick the first movement was', async () => {
  await t.put(`${film}<pro-lane label="A"><pro-clip id="a" label="One" start="10" end="20"></pro-clip></pro-lane></pro-timeline><pro-ruler id="r" for="tl" style="width:700px"></pro-ruler>`); await t.set('#tl', { snap: false });
  const x = (s) => t.run((n) => document.querySelector('#tl').left + n * 10, s), quick = async (from, y, by) => { await t.page.mouse.move(from, y); await t.page.mouse.down(); await t.page.mouse.move(from + by, y); await t.page.mouse.move(from + by + 10, y); await t.page.mouse.up(); };
  await quick(await x(20), (await t.at('#tl', '.way')).y, 40); near(await t.get('#tl', 'time'), 25, 0.05); await quick(await x(20), (await t.at('#r')).y, 90); near(await t.get('#r', 'now'), 30, 0.05);
  await quick(await x(15), (await t.at('#a')).y, 90); near(await t.get('#a', 'start'), 19.6, 0.05); clean();
});

// The timeline.
test('a box is drawn from a gap as from any empty place, and a press still chooses the gap', async () => {
  await t.put(`${film}<pro-lane id="v" label="A"><pro-clip id="a" label="One" start="2" end="10"></pro-clip><pro-clip id="b" label="Two" start="30" end="40"></pro-clip></pro-lane><pro-lane label="B"><pro-clip id="c" label="Three" start="14" end="20"></pro-clip></pro-lane></pro-timeline>`); await t.set('#tl', { gaps: true, time: 60 });
  const x = await t.run(() => document.querySelector('#tl').left + 120), y = (await t.at('#a')).y, c = await t.at('#c'), sign = () => t.run(() => document.querySelector('#tl').shadowRoot.querySelector('.gap').hidden), chosen = () => t.run(() => document.querySelector('#tl').chosen.map((n) => n.id)); await t.page.mouse.move(x, y); await t.wait(40); assert.equal(await sign(), false);
  await t.page.mouse.down(); await t.page.mouse.move(x + 60, c.y, { steps: 6 }); assert.deepEqual([await sign(), await t.run(() => document.querySelector('#tl').shadowRoot.querySelector('.box').hidden)], [true, false]); await t.page.mouse.up(); eq(await chosen(), ['c']);
  await t.page.mouse.move(x, y + 2); await t.page.mouse.down(); await t.page.mouse.up(); eq(await chosen(), []); assert.equal(await t.run(() => document.querySelector('#tl').gap?.end), 30); clean();
});
test('the ends of a loop and of a range answer where they are seen, under the pointer and with the focus', async () => {
  await sharp(); await t.put(`${film}<pro-lane label="A"></pro-lane></pro-timeline>`); await t.set('#tl', { loop: true, loopStart: 10, loopEnd: 30, ranges: true, endHandle: true, length: 60 }); await t.run(() => document.querySelector('#tl').setRange(36, 50)); await t.page.mouse.move(700, 560); await t.wait(60);
  const accent = await t.colour('accent'), text = await t.colour('text');
  for (const [part, edge] of [['.brace', 30], ['.chosen', 50]]) {
    const r = await t.at('#tl', part), end = await t.at('#tl', `${part} .end.b`), spot = [r.r - 1.5, r.y + (part === '.brace' ? 5 : 2)]; near(r.r, await t.run((n) => document.querySelector('#tl').left + n * 10, edge), 0.6);
    await t.page.mouse.move(end.x, end.y); await t.wait(40); assert.ok(alike((await t.colours([spot], 0.5, 0.5))[0], text, 40), `${part} under the pointer`); await t.page.mouse.move(700, 560);
    await t.run(() => document.querySelector('#tl').shadowRoot.querySelector('.way').focus()); await t.key('Tab'); for (let i = 0; i < 8 && !(await t.run((p) => document.querySelector('#tl').shadowRoot.activeElement?.matches(`${p} .end.b`), part)); i += 1) await t.key('Tab'); await t.wait(40);
    const [on, off] = await t.colours([[r.r + 2, r.y], [end.r - 1, end.b - 1]], 0.5, 0.5); assert.ok(alike(on, accent, 60), `${part} has its ring at its end`); assert.ok(!alike(off, accent, 60), `${part} has none round what is not seen`);
  } clean();
});

test('a handle of a clip answers to the pointer that is over it, and none lies half under a crossfade', async () => {
  await t.put(`${film}<pro-lane label="A" kind="sound" height="64"><pro-clip id="a" label="One" start="4" end="24" fade-in="1.5" level-line></pro-clip><pro-clip id="b" label="Two" start="22" end="50"></pro-clip></pro-lane></pro-timeline>`); await t.wait(60);
  const size = (part) => t.run((p) => { const c = getComputedStyle(document.querySelector('#a').shadowRoot.querySelector(p), '::after'); return [Number.parseFloat(c.width), Number.parseFloat(c.height)]; }, part), a = await t.at('#a'); await t.page.mouse.move(a.x, a.b - 6); await t.wait(40);
  for (const [part, i] of [['.fade-in', 0], ['.level', 1], ['.end.a', 0]]) { const was = (await size(part))[i], r = await t.at('#a', part); await t.page.mouse.move(part === '.level' ? r.x + 30 : r.x, part === '.end.a' ? a.b - 8 : r.y); await t.wait(40); const now = (await size(part))[i]; assert.ok(now > was, `${part} ${now} from ${was}`); }
  assert.equal(await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.fade-out').hidden), true); await t.set('#a', { fadeOut: 1 }); await t.wait(60); assert.equal(await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.fade-out').hidden), false); await t.set('#b', { start: 24 }); await t.set('#a', { fadeOut: 0 }); await t.wait(60); assert.equal(await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.fade-out').hidden), false); clean();
});

test('with a tool that cuts, lays or takes off a clip shows no handle to hold it by', async () => {
  await t.put(`${film}<pro-lane label="A" kind="sound" height="64"><pro-clip id="a" label="One" start="4" end="24" fade-in="1" level-line selected></pro-clip></pro-lane></pro-timeline>`); await t.wait(60); const seen = () => t.run(() => ['.fade-in', '.level', '.end.a'].map((p) => getComputedStyle(document.querySelector('#a').shadowRoot.querySelector(p)).display !== 'none')), size = () => t.run(() => getComputedStyle(document.querySelector('pro-lane').shadowRoot.querySelector('.size')).display !== 'none');
  for (const [tool, is] of [['select', true], ['razor', false], ['paint', false], ['erase', false], ['slip', true], ['select', true]]) { await t.set('#tl', { tool }); await t.wait(40); eq(await seen(), [is, is, is], tool); assert.equal(await size(), true, tool); } await t.set('#tl', { readonly: true }); await t.wait(40); eq(await seen(), [false, false, false]); clean();
});

// Lanes.
const heads = `${film}<pro-lane id="v" label="Interview" controls="eye lock"></pro-lane><pro-lane id="s" label="Voice" kind="sound" controls="mute solo record"></pro-lane></pro-timeline>`;
test('a button of a lane that is on keeps its sign under the pointer', async () => {
  await t.put(heads); for (const scheme of ['graphite', 'paper']) for (const [lane, key] of [['#v', 'eye'], ['#v', 'lock'], ['#s', 'mute'], ['#s', 'solo'], ['#s', 'record']]) {
    await as(scheme); const part = `[data-k=${key}]`, ink = () => t.style(lane, part, 'color'); await t.page.mouse.move(700, 500); if (await t.run(([l, p]) => document.querySelector(l).shadowRoot.querySelector(p).getAttribute('aria-pressed') === 'false', [lane, part])) await t.click(lane, part);
    await t.page.mouse.move(700, 500); const was = await ink(), r = await t.at(lane, part); await t.page.mouse.move(r.x, r.y); assert.equal(await ink(), was, `${scheme} ${key}`); assert.notEqual(await t.style(lane, part, 'boxShadow'), 'none');
  } clean();
});
test('the buttons of a lane never stand past its head, from the first moment on', async () => {
  for (const [scale, head] of [[1, 104], [1, 128], [1.3, 128]]) { await as('graphite', scale); await t.put(`<pro-timeline id="tl" style="width:700px;height:300px" head="${head}"><pro-lane label="G" kind="group"><pro-lane id="v" label="Close" controls="mute solo lock record eye"></pro-lane></pro-lane><pro-lane id="s" label="Far" controls="mute solo lock record eye"></pro-lane></pro-timeline>`); await t.wait(80);
    for (const lane of ['#v', '#s']) { const past = await t.run((l) => { const r = document.querySelector(l).shadowRoot, h = r.querySelector('.lane-head').getBoundingClientRect().right; return [...r.querySelectorAll('.keys button')].filter((b) => b.offsetWidth && b.getBoundingClientRect().right > h).length; }, lane); assert.equal(past, 0, `${lane} at ${head} and ${scale}`); } } await as('graphite'); clean();
});
test('a name that is typed in a lane has the room of the buttons beside it', async () => {
  await t.put(heads); const n = await t.at('#s', '.name'), last = await t.at('#s', '[data-k=record]'); await t.page.mouse.dblclick(n.l + 6, n.y); const f = await t.at('#s', 'input.rename'); assert.ok(f.r > last.x, `${f.r} reaches over ${last.x}`);
  await t.key('Escape'); near((await t.at('#s', '[data-k=record]')).x, last.x, 0.5); clean();
});
test('with Shift the edge of a lane goes by single steps, and a lane taken in and out again is not folded', async () => {
  await t.put(heads); const z = await t.at('#v', '.size'); await t.page.mouse.move(z.x, z.y); await t.page.mouse.down(); await t.page.keyboard.down('Shift'); await t.page.mouse.move(z.x, z.y + 34, { steps: 10 }); await t.page.mouse.up(); await t.page.keyboard.up('Shift'); assert.equal(await t.get('#v', 'height'), 51);
  const w = await t.at('#v', '.words'); await t.page.keyboard.down('Control'); await t.page.mouse.dblclick(w.r - 3, w.y); await t.page.keyboard.up('Control'); assert.equal(await t.get('#v', 'open'), true); await t.wait(520); await t.page.mouse.dblclick(w.r - 3, w.y); assert.equal(await t.get('#v', 'open'), false); clean();
});

// Clips.
test('the length and the note of a clip stand on the line of its name', async () => {
  await sharp(); await t.put(`${film}<pro-lane label="A"><pro-clip id="a" label="Harbour" note="wide" start="0" end="30" rate="2"></pro-clip></pro-lane></pro-timeline>`);
  const name = await foot('#a', '.name'); for (const part of ['.long', '.facts', '.speed']) near(await foot('#a', part), name, 0.3); clean();
});
test('the pictures of a clip end with it, and none is a sliver', async () => {
  for (const end of [6, 9.3, 14, 21.7, 33.1]) {
    await t.put(`${film}<pro-lane label="A" kind="picture" height="60"><pro-clip id="a" label="" start="0" end="${end}"></pro-clip></pro-lane></pro-timeline>`);
    await t.run(() => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const u = c.toDataURL(); document.querySelector('#a').frames = () => u; }); await t.wait(200);
    const all = await pictures('#a'), w = (await t.at('#a')).w, last = all.at(-1), most = Math.max(...all.map((p) => p.w)); assert.ok(all.length, `${end}`); near(last.x + last.w, w, 1.5);
    all.forEach((p, i) => { if (i) near(p.x, all[i - 1].x + all[i - 1].w, 0.6); assert.ok(all.length === 1 || p.w > most / 6, `${end}: a picture of ${p.w} beside one of ${most}`); });
  } clean();
});
test('a clip whose work failed shows it in the colour of an error', async () => {
  await sharp(); await t.put(`${film}<pro-lane label="A"><pro-clip id="a" label="Harbour" start="0" end="30" failed="It could not be read"></pro-clip></pro-lane></pro-timeline>`);
  const r = await t.at('#a', '.signs svg'), [c] = await t.colours([[r.l - 0.5, r.y]], 0.5, 2); assert.ok(alike(c, await t.colour('danger'), 40), String(c)); clean();
});
test('what a clip says at its top edge is over the plate of its name, with a line that stands off from it', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put(`${film}<pro-lane label="A" kind="picture" height="28"><pro-clip id="a" label="Harbour" start="0" end="30" changed-by="agent"></pro-clip></pro-lane></pro-timeline>`);
    const r = await t.at('#a', '.corner'), warn = await t.colour('warn'), [c] = await t.colours([[r.r - 2, r.t + 2]], 1, 1); assert.ok(alike(c, warn, 30), `${scheme}: ${c}`); assert.equal(await t.style('#a', '.corner', 'zIndex'), '2');
  } clean();
});
test('without a name what is drawn on a clip has all of its height', async () => {
  await t.put(`${film}<pro-lane label="A" kind="picture" height="60"><pro-clip id="a" start="0" end="3"></pro-clip><pro-clip id="b" label="Named" start="32" end="60"></pro-clip></pro-lane></pro-timeline>`);
  await t.run(() => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const u = c.toDataURL(); for (const el of document.querySelectorAll('pro-clip')) el.frames = () => u; }); await t.wait(200);
  const top = (id) => t.run((s) => { const el = document.querySelector(s); return el.shadowRoot.querySelector('.film img').getBoundingClientRect().top - el.getBoundingClientRect().top; }, id);
  assert.ok((await top('#a')) < 4, `${await top('#a')}`); assert.ok((await top('#b')) > 10); clean();
});
test('the handles of a fade stand only where the name leaves them room', async () => {
  for (const [high, is] of [[40, false], [64, true]]) { await t.put(`${film}<pro-lane label="A" kind="sound" height="${high}"><pro-clip id="a" label="Harbour" start="0" end="30" fade-in="1" fade-out="1"></pro-clip></pro-lane></pro-timeline>`); await t.run(() => { document.querySelector('#a').peaks = Array.from({ length: 200 }, (_, i) => Math.abs(Math.sin(i))); }); await t.wait(100); const r = await t.at('#a'); await t.page.mouse.move(r.x, r.y); await t.wait(60);
    assert.equal(await t.run(() => [...document.querySelector('#a').shadowRoot.querySelectorAll('.dot')].some((d) => d.checkVisibility())), is, `${high}`); } clean();
});

// Lanes.
const lanes = `${film}<pro-lane id="a" label="Voice" controls="mute solo record" selected><pro-clip label="A" start="1" end="9"></pro-clip></pro-lane><pro-lane id="b" label="Street" controls="mute solo" height="20" thin><pro-clip label="B" start="1" end="9"></pro-clip></pro-lane><pro-lane id="c" label="Rain" controls="mute"></pro-lane></pro-timeline>`;
test('with a mouse a chosen lane has no grip for a finger, however large the page is', async () => {
  for (const scale of [1, 1.3]) { await as('graphite', scale); await t.put(lanes); await t.wait(60); assert.equal(await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.row, .lane-head').closest('.finger') !== null || Boolean(document.querySelector('#a').shadowRoot.querySelector('.finger'))), false, `${scale}`); } clean();
});
test('the buttons of a thin lane stay within its lines', async () => {
  for (const scale of [1, 1.3]) { await as('graphite', scale); await t.put(lanes); await t.wait(60); const row = await t.at('#b'), b = await t.at('#b', '.mute'); assert.ok(b.t >= row.t + 1 && b.b <= row.b - 1, `${b.t} to ${b.b} in ${row.t} to ${row.b}`); } clean();
});
test('the head of a lane is no higher than its row', async () => {
  await t.put(`${film}<pro-lane id="g" label="Band" data-pro-kind="group" folded><pro-clip label="A" start="1" end="9"></pro-clip></pro-lane><pro-lane id="b" label="Street" height="12" controls="mute"></pro-lane></pro-timeline>`);
  for (const id of ['#g', '#b']) { const row = await t.at(id), head = await t.at(id, '.lane-head'); assert.ok(head.b <= row.b + 0.1, `${id}: ${head.b} in ${row.b}`); } clean();
});
test('the ring of the name of a lane leaves its first letter and the buttons under it free', async () => {
  await sharp(); await t.put(`${film}<pro-lane id="a" label="Voice" controls="mute solo record eye lock"></pro-lane></pro-timeline>`); await t.focus('#tl'); await t.focus('#a'); await t.key('ArrowDown', 'ArrowUp');
  const name = await t.at('#a', '.name'), key = await t.at('#a', '.mute'), accent = await t.colour('accent'), at = [[name.l - 1.5, name.y], [key.x, key.t - 0.25]]; for (const c of await t.colours(at, 0.5, 0.5)) assert.ok(!alike(c, accent, 40), String(c)); clean();
});
test('a lane that is empty cuts its words with a sign', async () => {
  await t.put('<pro-timeline id="tl" style="width:300px;height:200px" length="12" zoom="20"><pro-lane id="a" label="Empty" empty="Drop a sound here, or record one from the microphone"></pro-lane></pro-timeline>'); await t.wait(60);
  const none = await t.at('#a', '.none'), tl = await t.at('#tl'); assert.ok(none.r <= tl.r, `${none.r} in ${tl.r}`); assert.equal(await t.style('#a', '.none', 'textOverflow'), 'ellipsis'); clean();
});
test('a name that is written has the selection of every other field', async () => {
  await sharp(); await t.put(lanes); await t.double('#a', '.name'); await t.wait(60); const f = await t.at('#a', '.rename'), accent = await t.colour('accent'); const [c] = await t.colours([[f.l + 5, f.y - 6]], 0.5, 0.5); assert.ok(alike(c, accent, 30), `${c}`); clean();
});

// Marks.
const marks = (m, more = '') => t.put(`<pro-timeline id="tl" style="width:600px;height:140px" length="20" zoom="25" head="60">${m}<pro-lane label="Voice">${more}</pro-lane></pro-timeline>`).then(() => t.page.mouse.move(590, 500)).then(() => t.wait(60));
const ends = [['', 'a flag'], ['state="done"', 'done'], ['by="agent"', 'an agent\'s'], ['end="6"', 'a stretch'], ['end="6" look="bracket"', 'a bracket'], ['state="proposed"', 'proposed'], ['look="pin" number="4"', 'a pin']];
// The colour just outside of the right edge of a mark, which is the ground where nothing is drawn there.
const beside = async (far) => { const b = await t.at('#m', '.body'); return (await t.colours([[b.r + far, b.y]], 0.5, 2))[0]; };
test('a mark of every kind shows that it is chosen, and that the pointer is over it', async () => {
  for (const [how, name] of ends) {
    await sharp(); await marks(`<pro-mark id="m" slot="marks" time="2" label="Verse" ${how}></pro-mark>`); const accent = await t.colour('accent'), text = await t.colour('text');
    assert.ok(!alike(await beside(1), accent, 40), name); await t.set('#m', { selected: true }); await t.wait(40); assert.ok(alike(await beside(1), accent, 40), `${name} is chosen`);
    await t.set('#m', { selected: false }); const r = await t.at('#m'); await t.page.mouse.move(r.x, r.y); await t.wait(60); assert.ok(alike(await beside(0.5), text, 60), `${name} is under the pointer: ${await beside(0.5)}`);
  } clean();
});
test('the ring of a mark that has the focus is whole, also at the very start', async () => {
  for (const [time, how] of [[2, ''], [0, ''], [0, 'look="pin" number="4"']]) {
    await sharp(); await marks(`<pro-mark id="m" slot="marks" time="${time}" label="Verse" ${how}></pro-mark>`); await t.key('Tab'); await t.focus('#m'); await t.key('Shift'); await t.wait(40);
    const b = await t.at('#m', '.body'), ruler = await t.at('#tl', '.ruler'), accent = await t.colour('accent'), left = Math.max(ruler.l + 1, b.l - 2); for (const at of [[b.x, b.t - 2], [b.x, b.b + 2], [b.r + 2, b.y], [left, b.y]]) { const [c] = await t.colours([at], 0.5, 0.5); assert.ok(alike(c, accent, 40), `${time} ${how}: ${c} at ${at}`); }
  } clean();
});
test('a pin at the very start is whole, and so is a heap', async () => {
  await marks('<pro-mark id="m" slot="marks" time="0" look="pin" number="4"></pro-mark>'); const ruler = await t.at('#tl', '.ruler'); let b = await t.at('#m', '.body'); assert.ok(b.l >= ruler.l, `${b.l} in ${ruler.l}`); near(b.w, b.h, 0.1);
  await marks('<pro-mark id="m" slot="marks" time="0" label="A"></pro-mark><pro-mark slot="marks" time="0.2" label="B"></pro-mark>'); b = await t.at('#m', '.body'); assert.ok(b.l >= ruler.l, `${b.l} in ${ruler.l}`); clean();
});
test('several marks that stand together look like a heap, and like no pin with that number', async () => {
  await marks('<pro-mark id="m" slot="marks" time="4" label="A" state="done"></pro-mark><pro-mark slot="marks" time="4.2" label="B"></pro-mark><pro-mark id="p" slot="marks" time="8" look="pin" number="2"></pro-mark>');
  assert.notEqual(await t.style('#m', '.body', 'boxShadow'), await t.style('#p', '.body', 'boxShadow')); assert.equal(await t.style('#m', '.body', 'backgroundColor'), await t.style('#p', '.body', 'backgroundColor')); clean();
});
test('a pin with nothing but a sign is round', async () => { await marks('<pro-mark id="m" slot="marks" time="4" look="pin" icon="camera"></pro-mark>'); const b = await t.at('#m', '.body'); near(b.w, b.h, 0.1); clean(); });
test('what was changed on a mark stands off from it in every scheme', async () => {
  for (const scheme of ['graphite', 'paper']) for (const how of ['', 'look="pin" number="4"']) {
    await sharp(scheme); await marks(`<pro-mark id="m" slot="marks" time="4" label="Verse" changed-by="agent" ${how}></pro-mark>`); const n = await t.at('#m', '.new'), accent = await t.colour('accent');
    const at = how ? [n.x, n.y] : [n.r - 1.5, n.t + 1.5], line = how ? [n.l - 0.5, n.y + 0.5] : [n.x, n.y], [a, b] = await t.colours([at, line], 0.5, 0.5), dark = (c) => c[0] + c[1] + c[2]; assert.ok(alike(a, accent, 40), `${scheme} ${how}: ${a}`); assert.ok(Math.abs(dark(a) - dark(b)) > 150, `${scheme} ${how}: ${a} beside ${b}`);
  } clean();
});
test('a mark that is locked shows it, and is not moved, named or taken off', async () => {
  await marks('<pro-mark id="m" slot="marks" time="4" label="Verse" locked></pro-mark>'); assert.ok(await t.run(() => Boolean(document.querySelector('#m').shadowRoot.querySelector('.i svg')))); assert.match(await t.get('#m', 'title') + (await t.run(() => document.querySelector('#m').dataset.proTip)), /locked/);
  await t.dragBy(await t.at('#m'), 60, 0); await t.wait(500); await t.double('#m'); await t.wait(60); await t.key('F2', 'Delete'); await t.wait(60);
  assert.equal(await t.run(() => Boolean(document.querySelector('#tl').shadowRoot.querySelector('input.rename'))), false); eq([await t.get('#m', 'time'), (await t.said('remove', 'change')).length], [4, 0]); clean();
});

// Transitions.
test('a transition that is locked is not taken off by a key', async () => {
  for (const [how, n] of [['', 1], ['locked', 0]]) { await marks('', `<pro-clip start="1" end="6"></pro-clip><pro-clip start="6" end="12"></pro-clip><pro-transition id="x" start="5" end="7" ${how}></pro-transition>`); await t.focus('#x'); await t.key('Delete'); assert.equal((await t.said('remove')).length, n, how); } clean();
});

const turned = (how, more = '') => marks('', `<pro-clip id="a" label="One" start="1" end="8"></pro-clip><pro-clip id="b" label="Two" start="8" end="16"></pro-clip><pro-transition id="x" ${how}></pro-transition>${more}`);
test('a transition stands about its cut however short it is, or on its own side of it', async () => {
  for (const [how, side] of [['start="7.98" end="8.02"', 0.5], ['start="7.96" end="8" side="before"', 1], ['start="8" end="8.04" side="after"', 0], ['start="6" end="10"', 0.5]]) { await turned(how); const r = await t.at('#x'), cut = (await t.at('#b')).l; near(r.l + r.w * side, cut, 0.6); } clean();
});
test('the line of a transition has the room that its words leave, and a long name is cut with a sign', async () => {
  await turned('label="Dissolve" start="4" end="12"'); const w = await t.at('#x', '.w'), line = await t.at('#x', 'svg.turn'), x = await t.at('#x'); assert.ok(line.l >= w.r && line.r <= x.r + 0.1, `${line.l} to ${line.r}, after ${w.r}`); near(await foot('#x', '.long'), await foot('#x', '.name'), 0.3);
  await turned('label="Dissolve" start="6.6" end="9.4"'); assert.ok((await t.at('#x', '.name')).w > 30); assert.equal((await t.at('#x', 'svg.turn')).w, 0, 'no piece of a line where the words leave no room');
  await turned('label="A page that turns to the left" start="6" end="10"'); const n = await t.at('#x', '.name'); assert.ok(n.w > 30, `${n.w}`); assert.ok(n.r <= (await t.at('#x')).r); assert.equal(await t.style('#x', '.name', 'textOverflow'), 'ellipsis'); assert.match(await t.run(() => document.querySelector('#x').dataset.proTip), /^A page that turns to the left\|4\.00 s/); clean();
});
test('a transition that is chosen shows it under the pointer too, and one that has the focus looks another way', async () => {
  await sharp(); await turned('label="Dissolve" start="4" end="12"'); await t.set('#x', { selected: true }); const r = await t.at('#x'), accent = await t.colour('accent'), edge = async () => (await t.colours([[r.x, r.t + 1]], 1, 1))[0], round = async () => (await t.colours([[r.x, r.t - 2]], 1, 1))[0];
  assert.ok(alike(await edge(), accent, 40)); await t.page.mouse.move(r.x, r.y); await t.wait(60); assert.ok(alike(await edge(), accent, 40), 'under the pointer'); assert.ok(!alike(await round(), accent, 40));
  await t.page.mouse.move(590, 500); await t.set('#x', { selected: false }); await t.key('Tab'); await t.focus('#x'); await t.key('Shift'); await t.wait(40); assert.ok(!alike(await edge(), accent, 40), 'has the focus alone'); assert.ok(alike(await round(), accent, 40)); clean();
});
test('Tab goes from a clip to how it turns into the next, and Space chooses that', async () => {
  await turned('label="Dissolve" start="6" end="10"'); await t.focus('#a'); await t.key('Tab'); for (let i = 0; i < 4 && (await t.focused()) !== 'pro-transition#x'; i += 1) await t.key('Tab'); assert.equal(await t.focused(), 'pro-transition#x'); await t.key('Space'); assert.equal(await t.get('#x', 'selected'), true); clean();
});
test('a transition that is locked shows it and says it', async () => { await turned('label="Dissolve" start="4" end="12" locked'); assert.ok(await t.run(() => Boolean(document.querySelector('#x').shadowRoot.querySelector('.i svg')))); assert.match(await t.run(() => document.querySelector('#x').getAttribute('aria-label')), /locked/); clean(); });

// Timelines.
test('a timeline says as the hand lets go whether it did anything', async () => {
  await marks('<pro-mark id="m" slot="marks" time="2" label="Verse"></pro-mark>', '<pro-clip id="c" label="One" start="6" end="12"></pro-clip>');
  const how = async (act) => { await t.run(() => { window.said = []; }); await act(); await t.wait(40); return (await t.said('release')).map((r) => r.changed); };
  for (const id of ['#m', '#c']) { eq(await how(async () => t.dragBy(await t.at(id), 50, 0)), [true], id); eq(await how(async () => { await t.dragBy(await t.at(id), 50, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); }), [false], `${id}, Escape`); } clean();
});

// The overview.
const whole = (how = '', more = '') => t.put(`<pro-overview id="ov" for="tl" ${how} style="width:600px"></pro-overview><pro-timeline id="tl" length="60" zoom="40" time="30.13" style="width:600px;height:200px;margin-top:20px"><pro-lane label="A" kind="picture"><pro-clip label="One" start="0" end="60"></pro-clip>${more}</pro-lane></pro-timeline>`);
test('the ring of an overview is whole, over its window too', async () => {
  await sharp(); await whole(); await t.run(() => document.querySelector('#tl').scrollFrom(10)); await t.focus('body'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-overview#ov'); await t.wait(60); const r = await t.at('#ov'), w = await t.at('#ov', '.box'), accent = await t.colour('accent');
  for (const [x, y] of [[r.l + 20, r.t + 1], [w.x, r.t + 1], [w.x, r.b - 1], [w.l + 1, r.b - 1], [r.r - 1, r.y]]) assert.ok(alike((await t.colours([[x, y]], 1, 1))[0], accent, 30), `${x},${y}`); clean();
});
test('the window of an overview answers to the pointer, and so does an end of it', async () => {
  await sharp(); await whole(); await t.run(() => document.querySelector('#tl').scrollFrom(10)); await t.page.mouse.move(590, 590); await t.wait(80); const w = await t.at('#ov', '.box'), ground = async () => (await t.colours([[w.x, w.t + 4]], 1, 1))[0], was = await ground(), tall = async () => t.run(() => parseFloat(getComputedStyle(document.querySelector('#ov').shadowRoot.querySelector('.end.b'), '::after').height)), low = await tall();
  await t.page.mouse.move(w.x, w.y); await t.wait(60); assert.ok(!alike(await ground(), was, 12)); await t.page.mouse.move(w.r + 3, w.y); await t.wait(60); assert.ok(await tall() > low); assert.ok(alike(await ground(), was, 4)); await t.page.mouse.move(590, 590); clean();
});
test('an overview that moves the playhead has no ends to take', async () => { await whole('seeks'); const w = await t.at('#ov', '.box'); assert.equal((await t.at('#ov', '.end.b')).w, 0); assert.equal(await t.run(([x, y]) => getComputedStyle(document.querySelector('#ov').shadowRoot.elementFromPoint(x, y)).cursor, [w.r + 3, w.y]), 'default'); clean(); });
test('letting an overview go says whether anything moved, and after Escape that nothing did', async () => {
  for (const how of ['', 'seeks']) { await whole(how); const r = await t.at('#ov'), w = await t.at('#ov', '.win'), last = () => t.run(() => window.said.filter((x) => x.type === 'release').at(-1).full.changed);
    await t.page.mouse.move(w.x, w.y); await t.page.mouse.down(); await t.page.mouse.move(w.x + 60, w.y, { steps: 5 }); await t.page.mouse.up(); assert.equal(await last(), true, how);
    await t.page.mouse.move(r.l + 500, r.y); await t.page.mouse.down(); await t.page.mouse.move(r.l + 440, r.y, { steps: 5 }); await t.key('Escape'); await t.page.mouse.up(); assert.equal(await last(), false, `${how} back`); } clean();
});
test('the playhead of an overview is one line of whole pixels', async () => { await whole(); for (const at of [30.13, 41.27]) { await t.set('#tl', { time: at }); await t.wait(60); const x = (await t.at('#ov', '.head')).l * (await t.run(() => devicePixelRatio)); near(x, Math.round(x), 0.01); } clean(); });
test('an overview whose timeline is gone tells no time of it and is no stop for Tab', async () => { await whole(); assert.match(await t.run(() => document.querySelector('#ov').getAttribute('aria-valuetext')), /of 1:00/); await t.run(() => document.querySelector('#tl').remove()); await t.wait(120); assert.deepEqual(await t.run(() => { const o = document.querySelector('#ov'); return [o.getAttribute('aria-valuetext'), o.tabIndex, o.getAttribute('aria-disabled')]; }), [null, -1, 'true']); clean(); });

// The time.
const letters = (sel, part) => t.run(([s, p]) => { const el = document.querySelector(s).shadowRoot.querySelector(p); if (el.localName === 'input') { const c = getComputedStyle(el), g = document.createElement('canvas').getContext('2d'); g.font = c.font; const r = el.getBoundingClientRect(); return r.right - Number.parseFloat(c.paddingRight); } const g = document.createRange(); g.selectNodeContents(el); return g.getBoundingClientRect().right; }, [sel, part]);
test('the letters of a time stay where they are when it is typed in, and how long the whole is stays in view', async () => {
  for (const how of ['value="83.5" of="3840"', 'value="83.5" units="bars"', 'value="83.5" size="small"']) { await t.put(`<pro-time id="m" ${how}></pro-time>`); const was = await letters('#m', '.t'), of = await t.at('#m', '.of'); await t.click('#m', '.box'); near(await letters('#m', 'input'), was, 0.3); if (of.w) assert.ok((await t.at('#m', 'input')).r < of.l + of.w / 4, how); } clean();
});
test('with a finger a small time that is typed in is not cut', async () => {
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put('<pro-time id="m" value="83.5" size="small"></pro-time>'); await t.click('#m', '.box'); const [has, wants] = await t.run(() => { const i = document.querySelector('#m').shadowRoot.querySelector('input'); i.setSelectionRange(0, 0); const s = document.createElement('span'); s.style.cssText = `position:absolute;white-space:pre;font:${getComputedStyle(i).font};font-variant-numeric:tabular-nums`; s.textContent = i.value; document.querySelector('#m').shadowRoot.append(s); const c = getComputedStyle(i); return [i.clientWidth - Number.parseFloat(c.paddingLeft) - Number.parseFloat(c.paddingRight), s.getBoundingClientRect().width]; }); await t.run(() => { delete document.documentElement.dataset.proSize; });
  assert.ok(has >= wants - 0.5, `${has} for ${wants}`); clean();
});
test('what is typed in a time that counts what is left is what is left', async () => {
  const left = async (keys) => { await t.put('<pro-time id="m" value="83.5" of="3840" remaining></pro-time>'); await t.click('#m', '.box'); await keys(); await t.key('Enter'); return t.get('#m', 'value'); };
  assert.equal(await left(() => t.page.keyboard.type('-1:02:36:00')), 84); assert.equal(await left(() => t.page.keyboard.type('-0:10')), 3830); near(await left(() => t.key('ArrowUp')), 83.5 + 1 / 30, 1e-3); assert.equal(await left(() => t.page.keyboard.type('1:30')), 90); assert.equal(await left(() => {}), 83.5); clean();
});
test('↑ in a time that has just been opened turns its frames, and not its hours', async () => { await t.put('<pro-time id="m" value="5025"></pro-time>'); await t.click('#m', '.box'); await t.key('ArrowUp', 'ArrowUp', 'Enter'); near(await t.get('#m', 'value'), 5025 + 2 / 30, 1e-3); clean(); });
test('a time that is typed in has one line around it, red where it can not be read', async () => {
  await sharp(); await t.put('<pro-time id="m" value="83.5"></pro-time>'); await t.click('#m', '.box'); const line = async () => { const r = await t.at('#m', 'input'); return t.colours([[r.x, r.b + 0.5], [r.x, r.b - 0.5], [r.x, r.b + 2.5]], 0.5, 0.5); }, field = () => t.run(() => getComputedStyle(document.querySelector('#m').shadowRoot.querySelector('input')).outlineStyle), accent = await t.colour('accent'), danger = await t.colour('danger');
  let [out, into] = await line(); assert.ok(alike(out, accent, 30) && alike(into, accent, 30)); assert.equal(await field(), 'none'); await t.page.keyboard.type('x'); [out, into] = await line(); assert.ok(alike(out, danger, 30) && alike(into, danger, 30)); clean();
});
test('a time that stands for several is typed in from nothing', async () => { await t.put('<pro-time id="m" value="3" mixed></pro-time>'); await t.click('#m', '.box'); assert.equal(await t.run(() => document.querySelector('#m').shadowRoot.querySelector('input').value), ''); clean(); });

// The transport.
test('the ring of a button of a transport is seen between two that are on', async () => {
  await sharp(); await t.put('<div style="padding:8px"><pro-transport id="m" parts="play loop follow metronome" loop loop-length="4 bars" follow="on" metronome></pro-transport></div>'); await t.key('Tab', 'ArrowRight', 'ArrowRight'); assert.match(await t.run(() => document.activeElement.shadowRoot.activeElement.dataset.part), /follow/);
  const r = await t.at('#m', '[data-part=follow]'), ground = await t.colour('ground'), accent = await t.colour('accent'); for (const [gap, line] of [[[r.r + 0.5, r.y], [r.r + 2, r.y]], [[r.l - 0.5, r.y], [r.l - 2, r.y]], [[r.x, r.t - 0.5], [r.x, r.t - 2]]]) { const [a, b] = await t.colours([gap, line], 0.5, 0.5); assert.ok(alike(a, ground, 30) && alike(b, accent, 30), `${a} and ${b}`); } clean();
});
test('how far play is pushed stands at the foot of its button', async () => {
  await t.put('<div style="padding:20px"><pro-transport id="m" parts="play stop" push></pro-transport></div>'); const r = await t.at('#m', '[data-part=play]'); await t.page.mouse.move(r.x, r.y); await t.page.mouse.down(); await t.wait(220); await t.page.mouse.move(r.x + 60, r.y, { steps: 5 }); await t.wait(40);
  const bar = await t.run(() => { const b = document.querySelector('#m').shadowRoot.querySelector('[data-part=play]'), c = getComputedStyle(b, '::after'); return Number.parseFloat(c.top); }); await t.page.mouse.up(); assert.ok(bar > r.h / 2, `${bar} from the top of ${r.h}`); clean();
});
test('the menu of a transport says where it is, as it opens and while it is open', async () => {
  await t.put('<div style="width:130px"><pro-transport id="m" for="tl" parts="play stop time length"></pro-transport></div><pro-timeline id="tl" length="100" time="5" style="height:120px;margin-top:120px"></pro-timeline>'); await t.wait(80); const line = () => t.run(() => document.querySelector('#m').shadowRoot.querySelector('pro-menu > [value=time]').textContent);
  await t.set('#tl', { time: 12 }); await t.wait(60); await t.click('#m', '[data-part=more]'); await t.wait(80); assert.equal(await line(), 'Position 00:12:00'); await t.set('#tl', { time: 13 }); await t.wait(80); assert.equal(await line(), 'Position 00:13:00'); await t.key('Escape'); clean();
});
test('a play that was asked for while it loaded is a wish no more once it was told', async () => {
  await t.put('<pro-transport id="m" parts="play" busy></pro-transport>'); const kind = () => t.run(() => document.querySelector('#m').shadowRoot.querySelector('[data-part=play]').className); await t.click('#m', '[data-part=play]'); await t.wait(40); assert.equal(await kind(), 'wants'); await t.set('#m', { busy: false }); await t.wait(80); assert.equal(await kind(), ''); clean();
});
test('Record answers to the pointer in every state of it', async () => {
  for (const state of ['idle', 'waiting', 'on', 'refused']) { await t.put(`<div style="padding:8px"><pro-transport id="m" parts="record" record-state="${state}" recorded="3"></pro-transport></div>`); await t.page.mouse.move(590, 590); const line = () => t.run(() => getComputedStyle(document.querySelector('#m').shadowRoot.querySelector('button')).borderTopColor), was = await line(), r = await t.at('#m', 'button'); await t.page.mouse.move(r.x, r.y); await t.wait(30); assert.notEqual(await line(), was, state); } await t.page.mouse.move(590, 590); clean();
});

// Automation and its keys.
const FIVE = [[1, -14, 'smooth'], [4, 0], [7, -6, 'hold'], [10, 2], [13, -40]];
const keysOf = (list) => list.map(([time, value, ease = 'line'], i) => `<pro-keyframe id="k${i}" time="${time}" value="${value}" ease="${ease}"></pro-keyframe>`).join('');
const auto = (how = '', keys = FIVE, more = '') => t.put(`<pro-timeline id="tl" style="width:590px;height:300px" length="15" zoom="28" time="5.5"><pro-lane label="A" kind="sound" height="40"><pro-clip label="One" start="0" end="14"></pro-clip><pro-automation id="m" slot="under" label="Volume" min="-60" max="6" unit="dB" taper="db" default="0" ${how}>${keysOf(keys)}</pro-automation>${more}</pro-lane></pro-timeline>`).then(() => t.wait(120));
const inner = (part, name, pseudo = null) => t.run(([p, n, q]) => getComputedStyle(document.querySelector('#m').shadowRoot.querySelector(p), q)[n], [part, name, pseudo]);
test('a line of automation that is left out is drawn as one that does nothing, with its keys', async () => {
  await auto(); assert.equal(await inner('.way', 'strokeDasharray'), 'none'); assert.equal(await t.run(() => getComputedStyle(document.querySelector('#k0')).opacity), '1');
  for (const how of ['on="false"', 'write="off" modes="off read touch latch"']) { await auto(how); assert.notEqual(await inner('.way', 'strokeDasharray'), 'none', how); assert.equal(await inner('.fill', 'display'), 'none', how); assert.ok(Number(await t.run(() => getComputedStyle(document.querySelector('#k0')).opacity)) < 1, how); }
  await auto('silent'); assert.ok(Number(await t.run(() => getComputedStyle(document.querySelector('#k0')).opacity)) < 1, 'silent'); clean();
});
test('a line and its keys are seen on a bright picture', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<pro-timeline id="tl" style="width:590px;height:200px" length="15" zoom="28"><pro-lane label="V" kind="picture" height="80"><pro-clip id="c" label="One" start="0.5" end="12"><pro-automation id="m" label="Opacity" min="0" max="100" default="100"><pro-keyframe id="k0" time="4" value="50"></pro-keyframe></pro-automation></pro-clip></pro-lane></pro-timeline>'); await t.run(() => { const c = document.createElement('canvas'); c.width = 16; c.height = 9; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 9); const u = c.toDataURL(); document.querySelector('#c').frames = () => u; }); await t.wait(250);
    const k = await t.at('#k0'), ys = Array.from({ length: 21 }, (_, i) => [k.x + 60, k.y - 5 + i / 2]), light = ([r, g, b]) => (r + g + b) / 3, tones = async (all) => (await t.colours(all, 0.5, 0.5)).map((c) => light(String(c).split(',').map(Number))), line = await tones(ys), on = await tones([[k.x, k.y]]); assert.ok(Math.max(...line) > 240 && Math.min(...line) < 190, `${scheme}: ${line.map(Math.round)}`); assert.ok(on[0] < 80, `${scheme}: ${on}`);
  } clean();
});
test('the frame round keys that are chosen leaves room for them, and stands back while a box is drawn', async () => {
  await auto('', [[1, -14], [4, 0], [7, -6]]); await t.run(() => { for (const k of document.querySelectorAll('pro-keyframe')) k.selected = true; }); await t.wait(60); const f = await t.at('#m', '.frame'), a = await t.at('#k0'), b = await t.at('#k2'); near(a.x - f.l, 11, 0.6); near(f.r - b.x, 11, 0.6);
  await auto(); const k = await t.at('#k0'); await t.page.mouse.move(k.x - 20, k.y - 20); await t.page.mouse.down(); await t.page.mouse.move(k.x + 120, k.y + 14, { steps: 5 }); await t.wait(60); assert.equal(await inner('.frame', 'display'), 'none'); assert.equal((await t.run(() => document.querySelector('#m').chosen.length)), 2); await t.page.mouse.up(); await t.wait(60); assert.equal(await inner('.frame', 'display'), 'block'); clean();
});
test('the number beside a key that is moved leaves the key in sight', async () => {
  await auto(); const k = await t.at('#k1'); await t.page.mouse.move(k.x, k.y); await t.page.mouse.down(); await t.page.mouse.move(k.x + 20, k.y + 14, { steps: 6 }); const box = await t.run(() => { const b = [...document.querySelectorAll('[popover]')].find((x) => x.matches(':popover-open')).getBoundingClientRect(); return b.bottom; }), at = await t.at('#k1'); await t.page.mouse.up(); assert.ok(box <= at.y - 9, `${box} over ${at.y}`); clean();
});
test('with Shift a key leaves the value of another as finely as it goes', async () => {
  await auto('', [[1, -14], [4, -6], [7, -6]]); const k = await t.at('#k1'); await t.page.mouse.move(k.x, k.y); await t.page.mouse.down(); await t.page.keyboard.down('Shift'); await t.page.mouse.move(k.x, k.y - 20, { steps: 10 }); await t.page.mouse.up(); await t.page.keyboard.up('Shift'); const v = await t.get('#k1', 'value'); assert.ok(v > -6 && v < -3, `${v}`); clean();
});
test('an app hears which keys are chosen by a key press, and whether a hand changed any', async () => {
  await auto(); const told = (type) => t.run((n) => window.said.filter((x) => x.type === n).map((x) => x.full), type); await t.focus('#k1'); await t.run(() => { window.said = []; }); await t.key('Control+a'); assert.equal((await told('choose')).length, 1); await t.key('Escape'); assert.equal((await told('choose')).length, 2); assert.equal(await t.run(() => document.querySelector('#m').chosen.length), 0);
  const k = await t.at('#k1'); await t.page.mouse.move(k.x, k.y); await t.page.mouse.down(); await t.page.mouse.move(k.x + 30, k.y, { steps: 5 }); await t.page.mouse.up(); assert.equal((await told('release')).at(-1).changed, true); clean();
});
test('the number in the head of a line shows what it can not read, and takes it back as it is left', async () => {
  await auto(); await t.click('#m', '.now'); await t.page.keyboard.type('zz'); const says = () => t.run(() => { const n = document.querySelector('#m').shadowRoot.querySelector('.now'); return [n.value, n.classList.contains('wrong')]; }); assert.deepEqual(await says(), ['zz', true]); await t.key('Tab'); const [text, wrong] = await says(); assert.match(text, /dB$/); assert.equal(wrong, false);
  assert.equal(await t.run(() => document.querySelector('#m').shadowRoot.querySelector('.add').hasAttribute('aria-pressed')), false); clean();
});
test('a wave that is written in the markup is as high as the same numbers in a list', async () => {
  await t.put('<pro-timeline id="tl" style="width:590px;height:200px" length="15" zoom="28"><pro-lane label="A" kind="sound" height="80"><pro-clip id="c" label="One" start="0" end="12" peaks="0,.9,.9,.4"></pro-clip></pro-lane></pro-timeline>'); await t.wait(120);
  const seen = () => t.run(() => document.querySelector('#c').shadowRoot.querySelector('canvas').toDataURL()), written = await seen(); await t.set('#c', { peaks: [0, 0.01, 0.01, 0] }); await t.wait(120); const flat = await seen(); await t.set('#c', { peaks: [0, 0.9, 0.9, 0.4] }); await t.wait(120); const listed = await seen();
  assert.notEqual(written, flat); assert.equal(written, listed); await t.set('#c', { peaks: '0 90 90 40' }); await t.wait(120); assert.equal(await seen(), listed); clean();
});

// Second look: what is in the hand, and where the keys go after a press.
const TWO = '<pro-timeline id="tl" style="width:700px;height:240px" length="40" zoom="15"><pro-lane id="l1" label="One"><pro-clip id="a" label="Ann" start="2" end="8"></pro-clip><pro-clip id="b" label="Bob" start="12" end="18"></pro-clip></pro-lane><pro-lane id="l2" label="Two"></pro-lane></pro-timeline>';
test('a key does nothing to a clip that is in the hand', async () => {
  for (const k of ['ArrowRight', 'Delete', 'Control+d', 'Control+a', 'Control+x']) {
    await t.put(TWO); await t.click('#a'); await t.run(() => { window.said = []; window.from = []; document.querySelector('#tl').addEventListener('change', (e) => window.from.push(e.detail.from.pieces[0].start)); }); await t.dragBy(await t.at('#a'), 60, 0, { hold: true }); await t.key(k); eq(await t.said('change', 'edit', 'remove', 'choose'), [], k);
    await t.page.mouse.up(); eq(await t.run(() => window.from), [2], k); eq(await t.said('edit', 'remove', 'choose'), [], k);
  } clean();
});
test('after a box, a range or a press on nothing the keys are still those of the timeline', async () => {
  await t.put(TWO); const l2 = await t.at('#l2'), x = (await t.at('#a')).l; await t.dragBy({ x: x - 8, y: l2.y }, 300, -70); eq(await t.run(() => document.querySelector('#tl').chosen.map((c) => c.id)), ['a', 'b']); assert.equal(await t.focused(), 'pro-clip#a');
  const at = await t.get('#b', 'start'); await t.key('ArrowRight'); assert.ok(await t.get('#b', 'start') > at); await t.key('Escape');
  await t.run(() => document.activeElement.blur()); await t.page.mouse.click(x + 420, l2.y); assert.equal(await t.focused(), 'pro-timeline#tl'); await t.key('Control+a'); assert.equal(await t.run(() => document.querySelector('#tl').chosen.length), 2);
  await t.set('#tl', { tool: 'range' }); await t.run(() => document.activeElement.blur()); await t.dragBy({ x: x + 5, y: l2.y }, 120, 0); assert.equal(await t.focused(), 'pro-timeline#tl'); clean();
});
test('a clip whose beginning is scrolled away is brought into view to be named', async () => {
  for (const [end, by] of [[40, 300], [40, 90], [22, 90]]) {
    await t.put(`<pro-timeline id="tl" style="width:500px;height:160px" length="60" zoom="20"><pro-lane label="One"><pro-clip id="a" label="Interview" start="4" end="${end}"></pro-clip></pro-lane></pro-timeline>`);
    await t.run((x) => { document.querySelector('#tl').shadowRoot.querySelector('.scroll').scrollLeft = x; }, by); await t.wait(60); await t.page.mouse.click(300, (await t.at('#a')).y); await t.key('F2'); await t.wait(120);
    const [field, head] = await t.run(() => [document.querySelector('#a').shadowRoot.querySelector('input').getBoundingClientRect().left, document.querySelector('pro-lane').shadowRoot.querySelector('.lane-head').getBoundingClientRect().right]); assert.ok(field >= head - 1 && field < head + 200, `${field} beside ${head}, ${[end, by]}`);
  } clean();
});
test('the ring of a transition stands off from the clip it lies on', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<pro-timeline style="width:600px;height:130px" length="20" zoom="25"><pro-lane label="P" color="1"><pro-clip id="a" start="0" end="8"></pro-clip><pro-clip id="b" start="8" end="16"></pro-clip><pro-transition id="x" start="6" end="10"></pro-transition></pro-lane></pro-timeline>');
    await t.focus('#b'); await t.key('ArrowLeft'); await t.run(() => document.querySelector('#x').focus()); await t.page.mouse.move(5, 500); await t.wait(80); const r = await t.at('#x'); assert.ok(await t.run(() => document.querySelector('#x').matches(':focus-visible')));
    const [ring, round] = await t.colours([[r.l - 2, r.y], [r.l - 3.5, r.y]], 0.5, 4); assert.ok(alike(ring, await t.colour('accent')), `${scheme}: ${ring}`); assert.ok(alike(round, await t.colour('ground')), `${scheme}: ${round}`);
  } clean();
});
