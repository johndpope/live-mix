// What makes music: keys, pads, steps, devices, a mixer and their pictures.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, near, alike } from './tools.mjs';
const t = onPage();
const eq = assert.deepEqual, is = assert.equal, ok = assert.ok;
// The events that only these elements tell are written down beside the others.
const listen = () => t.run(() => { for (const type of 'noteon noteoff launch stop clear add hear join connect depth mapping learn map unmap listen toggle disconnect'.split(' ')) document.addEventListener(type, (e) => window.said.push({ type, full: (() => { try { return JSON.parse(JSON.stringify(e.detail)); } catch { return null; } })() })); });
beforeEach(listen);
const finger = async (options = {}) => { await t.open({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 }, ...options }); await listen(); const cdp = await t.context.newCDPSession(t.page); return (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: points.map(([x, y, id], i) => ({ x, y, id: id ?? i })) }); };
const inside = (sel, part) => t.at(sel, part);
const change = async () => (await t.said('change')).map(({ from, to }) => ({ from, to }));
const history = () => t.run(() => { window.h = new ui.ProUndoStack(); });
const undo = () => t.run(() => window.h.undo());
const shadow = (sel, fn, arg) => t.run(([s, f, a]) => new Function('root', 'el', 'arg', `return (${f})(root, el, arg)`)(document.querySelector(s).shadowRoot, document.querySelector(s), a), [sel, String(fn), arg]);

const KEYS = '<pro-keyboard id="k"></pro-keyboard>', key = (n) => t.at('#k', `[data-n="${n}"]`), foot = async (n) => { const k = await key(n); return [k.x, k.b - 8]; };
const paired = async () => { const on = new Map(); let bad = 0; for (const e of await t.said('noteon', 'noteoff')) { const was = on.get(e.note) ?? 0; if (e.type === 'noteon' ? was : !was) bad += 1; on.set(e.note, e.type === 'noteon' ? 1 : 0); } return { bad, left: [...on].filter(([, n]) => n).map(([n]) => n) }; };
test('keyboard: three fingers are three notes, and each lets go of its own', async () => {
  const send = await finger(); await t.put(KEYS); const p = [await foot(60), await foot(64), await foot(67)];
  await send('Start', p[0]); await send('Start', p[0], p[1]); await send('Start', ...p); eq((await t.said('noteon')).map((e) => e.note), [60, 64, 67]); await send('End'); eq((await t.said('noteoff')).map((e) => e.note).sort(), [60, 64, 67]);
});
test('keyboard: a slide goes from key to key and leaves none on', async () => {
  await t.put(KEYS); const [ax, y] = await foot(60), [bx] = await foot(67); await t.page.mouse.move(ax, y); await t.page.mouse.down(); await t.page.mouse.move(bx, y, { steps: 20 }); eq((await t.said('noteon')).map((e) => e.note), [60, 62, 64, 65, 67]); await t.page.mouse.up(); eq(await paired(), { bad: 0, left: [] });
});
test('keyboard: it is louder at the foot than at the top', async () => {
  await t.put(KEYS); const k = await key(64); await t.page.mouse.click(k.x, k.b - 3); await t.page.mouse.click(k.x, k.t + 6); const [a, b] = (await t.said('noteon')).map((e) => e.velocity); ok(a > 0.95 && b < 0.5, `${a} ${b}`);
});
test('keyboard: another window, Escape, switching off and leaving the page let go of all', async () => {
  for (const how of ['blur', 'escape', 'off', 'gone']) {
    await t.put(KEYS); await t.run(() => { const k = document.querySelector('#k'); window.heard = []; for (const x of ['noteon', 'noteoff']) k.addEventListener(x, (e) => window.heard.push(x + e.detail.note)); }); await t.set('#k', { typing: true }); await t.page.keyboard.down('a'); await t.page.keyboard.down('d');
    if (how === 'escape') await t.key('Escape'); else await t.run((h) => { const k = document.querySelector('#k'); if (h === 'blur') dispatchEvent(new Event('blur')); if (h === 'off') k.disabled = true; if (h === 'gone') k.remove(); }, how);
    await t.wait(20); eq((await t.run(() => window.heard)).sort(), ['noteoff60', 'noteoff64', 'noteon60', 'noteon64'], how); await t.page.keyboard.up('a'); await t.page.keyboard.up('d');
  }
});
test('keyboard: the letters of the computer play, once a press, and never while something is typed', async () => {
  await t.put(`${KEYS.replace('id', 'typing id')}<input id="i">`); await t.key('a', 's', 'd'); eq((await t.said('noteon')).map((e) => e.note), [60, 62, 64]); await t.page.keyboard.down('f'); await t.page.keyboard.down('f'); await t.page.keyboard.up('f'); is((await t.said('noteon')).length, 4);
  await t.key('z', 'a', 'c'); eq((await t.said('noteon')).at(-1), { type: 'noteon', note: 48, velocity: 0.8 }); await t.key('a'); is((await t.said('noteon')).at(-1).velocity, 0.7); const n = (await t.said('noteon')).length; await t.key('Control+a'); await t.focus('#i'); await t.key('a'); is((await t.said('noteon')).length, n); is(await t.get('#i', 'value'), 'a'); eq(await paired(), { bad: 0, left: [] });
});
test('keyboard: every note of two hundred random gestures is let go of', async () => {
  const send = await finger(); await t.put('<pro-keyboard id="k" low="36" high="84"></pro-keyboard>'); const r = await t.at('#k', '.keys'); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, down = new Map();
  for (let i = 0; i < 200; i += 1) { const id = Math.floor(rnd() * 4), at = [r.l + rnd() * r.w, r.t - 20 + rnd() * (r.h + 40), id], had = down.has(id); if (had && rnd() < 0.4) { down.delete(id); await send(down.size ? 'End' : 'End', ...down.values()); } else { down.set(id, at); await send(had ? 'Move' : 'Start', ...down.values()); } }
  await send('Cancel'); eq(await paired(), { bad: 0, left: [] }); ok((await t.said('noteon')).length > 40);
});
test('keyboard: a key is as wide as a finger, and what does not fit is an octave away', async () => {
  const send = await finger({ viewport: { width: 320, height: 600 } }); await t.put(KEYS); const k = await t.at('#k', '.key'); ok(k.w >= 44, k.w); is(await shadow('#k', (r) => r.querySelector('.key').dataset.n), '48'); const go = await t.at('#k', '.go[data-by="12"]'); await send('Start', [go.x, go.y]); await send('End'); await t.wait(40); is(await shadow('#k', (r) => r.querySelector('.key').dataset.n), '60'); is(await t.run(() => document.documentElement.scrollWidth), 320);
});
test('keyboard: one stop for Tab, arrows walk, Space plays while it is down and Enter holds', async () => {
  await t.put(`${KEYS}<button id="next">x</button>`); await t.key('Tab', 'ArrowRight', 'ArrowRight'); await t.page.keyboard.down(' '); eq((await t.said('noteon')).map((e) => e.note), [50]); await t.page.keyboard.up(' '); is((await t.said('noteoff')).length, 1); await t.key('Enter'); eq(await t.get('#k', 'sounding'), [50]); is(await shadow('#k', (r) => r.querySelector('[data-n="50"]').getAttribute('aria-pressed')), 'true'); await t.key('Enter'); eq(await t.get('#k', 'sounding'), []); await t.key('Tab'); is(await t.focused(), 'button#next');
});
test('keyboard: latched a note stays until it is pressed again, and locked a key outside the scale is silent', async () => {
  await t.put('<pro-keyboard id="k" latch lock scale="major"></pro-keyboard>'); const [x, y] = await foot(60); await t.page.mouse.click(x, y); eq(await t.get('#k', 'sounding'), [60]); await t.page.mouse.click(x, y); eq(await t.get('#k', 'sounding'), []); const b = await key(61); await t.page.mouse.click(b.x, b.y); is((await t.said('noteon')).length, 1);
});
test('keyboard: picking keys is one change that undo puts back, and lit from outside draws nothing anew', async () => {
  await t.put('<pro-keyboard id="k" pick chosen="60"></pro-keyboard>'); await history(); const [ax, y] = await foot(64), [bx] = await foot(67); await t.drag({ x: ax, y }, { x: bx, y }); eq(await change(), [{ from: '60', to: '60,64,65,67' }]); eq(await t.said('noteon'), []); await undo(); is(await t.get('#k', 'chosen'), '60');
  await t.drag({ x: ax, y }, { x: bx, y }, { hold: true }); is(await t.get('#k', 'chosen'), '60,64,65,67'); await t.key('Escape'); is(await t.get('#k', 'chosen'), '60'); await t.page.mouse.move(ax, y); await t.page.mouse.up(); is(await t.get('#k', 'chosen'), '60'); is((await change()).length, 1);
  is(await t.run(async () => { const k = document.querySelector('#k'); let n = 0; const d = k.draw; k.draw = function draw() { n += 1; d.call(this); }; for (let i = 0; i < 60; i += 1) { k.litNotes = `60:${i / 60},64:.5`; await 0; } return n; }), 0); is(await shadow('#k', (r) => r.querySelector('[data-n="64"]').style.getPropertyValue('--s')), '0.5');
});
test('keyboard: the end of a range is dragged and moved by keys', async () => {
  await t.put(KEYS); await history(); await t.run(() => { document.querySelector('#k').bands = [{ low: 48, high: 59, label: 'Bass' }]; }); await t.wait(30); const e = await t.at('#k', '.end[data-k=high]'), to = await key(64); near(e.x, (await key(59)).r, 2); await t.drag(e, { x: to.x - 4, y: e.y }); is((await t.said('change')).length, 1); is((await t.get('#k', 'bands'))[0].high, 64); await undo(); is((await t.get('#k', 'bands'))[0].high, 59);
});

const GRID = (more = '') => `<pro-launch id="g" columns="2" style="width:300px" ${more}><pro-pad-button slot="column" label="Drums"></pro-pad-button><pro-pad-button slot="column" label="Bass"></pro-pad-button><pro-pad-button slot="row" id="r1" label="Intro"></pro-pad-button><pro-pad-button slot="row" id="r2" label="Verse"></pro-pad-button><pro-pad-button id="a" value="a" label="A"></pro-pad-button><pro-pad-button id="b" value="b" label="B" state="playing"></pro-pad-button><pro-pad-button id="c" value="c" label="C" state="waiting"></pro-pad-button><pro-pad-button id="d" value="d" state="empty"></pro-pad-button></pro-launch>`;
test('pads: a press starts what is still and stops what plays, by row and by column too', async () => {
  await t.put(GRID()); await t.click('#a'); await t.click('#b'); await t.click('#r2'); const c = await t.at('#g > [slot=column]:nth-of-type(2)'); await t.page.mouse.click(c.x, c.y);
  eq(await t.said('launch', 'stop'), [{ type: 'launch', value: 'a', row: 1, column: 1, on: true, velocity: 0.8 }, { type: 'launch', value: 'b', row: 1, column: 2, on: false, velocity: 0.8 }, { type: 'launch', value: '', row: 2, on: true, velocity: 0.8 }, { type: 'stop', column: 2 }]);
});
test('pads: a gate is on as long as it is held, also let go outside, in another window, and by two fingers', async () => {
  await t.put(GRID('mode="gate"')); const ways = async () => (await t.said('launch')).map((e) => `${e.value}${e.on ? '+' : '-'}`); const a = await t.at('#a'); await t.page.mouse.move(a.x, a.y); await t.page.mouse.down(); await t.page.mouse.move(600, 600); await t.page.mouse.up(); eq(await ways(), ['a+', 'a-']);
  await t.page.mouse.move(a.x, a.y); await t.page.mouse.down(); await t.run(() => dispatchEvent(new Event('blur'))); await t.page.mouse.up(); eq(await ways(), ['a+', 'a-', 'a+', 'a-']); await t.focus('#a'); await t.page.keyboard.down(' '); await t.page.keyboard.down(' '); await t.page.keyboard.up(' '); eq((await ways()).slice(4), ['a+', 'a-']);
  const send = await finger(); await t.put(GRID('mode="gate"')); const p = await t.at('#a'), q = await t.at('#b'); await send('Start', [p.x, p.y]); await send('Start', [p.x, p.y], [q.x, q.y]); eq(await ways(), ['a+', 'b+']); await send('End', [q.x, q.y, 1]); await send('End'); eq((await ways()).sort(), ['a+', 'a-', 'b+', 'b-']);
});
test('pads: a key presses it, off it says why, and no state is told by colour alone', async () => {
  await t.put(GRID()); await t.set('#a', { keys: 'q', disabled: false }); await t.wait(20); await t.key('q'); is((await t.said('launch')).length, 1); await t.set('#a', { disabled: true, why: 'Muted' }); await t.click('#a'); eq((await t.said('refused')).map((e) => e.why), ['Muted']); is((await t.said('launch')).length, 1);
  const edge = async (s) => { await t.set('#a', { state: s, disabled: false }); await t.wait(20); return t.run(() => { const e = document.querySelector('#a'), b = getComputedStyle(e, '::before'); return [b.borderTopStyle, b.borderTopWidth, e.shadowRoot.querySelector('.is').innerHTML].join(); }); }; const all = []; for (const s of ['stopped', 'waiting', 'playing', 'stopping', 'recording', 'missing', 'empty']) all.push(await edge(s)); is(new Set(all).size, 7);
});
test('pads: the arrows go by row and column, ⌥ click chooses, ⌫ clears, and Tab stops once', async () => {
  await t.put(`${GRID()}<button id="next">x</button>`); await t.focus('#a'); await t.key('ArrowRight'); is(await t.focused(), 'pro-pad-button#b'); await t.key('ArrowDown'); is(await t.focused(), 'pro-pad-button#d'); await t.key('ArrowLeft', 'ArrowLeft'); is(await t.focused(), 'pro-pad-button#r2'); await t.key('ArrowRight', 'Delete'); eq((await t.said('clear')).map((e) => e.value), ['c']); await t.key('Tab'); is(await t.focused(), 'button#next');
  await t.page.keyboard.down('Alt'); await t.click('#b'); await t.page.keyboard.up('Alt'); eq((await t.said('choose')).map((e) => e.value), ['b']); eq(await t.said('launch'), []); is(await t.get('#b', 'selected'), true); is(await t.run(() => document.querySelector('#b').getAttribute('aria-label')), 'B, playing');
});
test('pads: where it is edited a pad is carried to another place, which undo puts back', async () => {
  await t.put(GRID('editing')); await history(); await t.drag(await t.at('#a'), await t.at('#d')); const [c] = await t.said('change'); is(c.prop, 'pads'); eq([c.from, c.to].map(({ pads: [p] }) => [p.row, p.column]), [[1, 1], [2, 2]]); eq(await t.said('launch', 'place'), []); near((await t.at('#a')).x, (await t.at('#b')).x, 1); await undo(); ok((await t.at('#a')).x < (await t.at('#b')).x);
  await t.focus('#a'); await t.key('Alt+ArrowRight'); ok((await t.at('#a')).x > (await t.at('#b')).x);
});
test('pads: a sound dropped on an empty pad says where', async () => {
  await t.put(`<div id="s" data-pro-drag="sound" data-pro-value="kick.wav" style="height:24px;width:80px">Kick</div>${GRID('accepts="sound"')}`); await t.run(() => ui.carry(document.querySelector('#s'))); await t.drag(await t.at('#s'), await t.at('#d')); eq((await t.said('place')).map(({ items, value, row, column }) => ({ items, value, row, column })), [{ items: ['kick.wav'], value: 'd', row: 2, column: 2 }]);
});
test('pads: places nobody filled are there, a last one adds, and progress draws nothing anew', async () => {
  await t.put('<pro-launch id="g" columns="4" rows="2" adds><pro-pad-button id="a" label="A"></pro-pad-button></pro-launch>'); is(await shadow('#g', (r) => r.querySelectorAll('[data-fill]').length), 7); const p = await shadow('#g', (r) => { const b = r.querySelector('[data-plus]').getBoundingClientRect(); return [b.x + 9, b.y + 9]; }); await t.page.mouse.click(...p); is((await t.said('add')).length, 1);
  is(await t.run(async () => { const a = document.querySelector('#a'); let n = 0; const d = a.draw; a.draw = function draw() { n += 1; d.call(this); }; for (let i = 0; i < 60; i += 1) { a.progress = i / 60; await 0; } a.flash(); return n; }), 0);
});
test('pads: a name gets smaller before it is cut, and never breaks inside a word', async () => {
  await t.put('<div style="width:210px"><pro-launch columns="4"><pro-pad-button id="a" label="Kick"></pro-pad-button><pro-pad-button id="b" label="Guitar"></pro-pad-button><pro-pad-button id="c" label="Harpsichord"></pro-pad-button><pro-pad-button id="d" label="Rain on"></pro-pad-button></pro-launch></div>'); await t.wait(60);
  const name = (id) => shadow(id, (r) => { const n = r.querySelector('.name'), range = document.createRange(); range.selectNodeContents(n); return { size: parseFloat(getComputedStyle(n).fontSize), lines: new Set([...range.getClientRects()].map((x) => Math.round(x.top))).size, whole: n.scrollWidth <= n.clientWidth, dots: getComputedStyle(n).textOverflow }; }); const [a, b, c, d] = [await name('#a'), await name('#b'), await name('#c'), await name('#d')];
  eq([a.size, a.whole, a.lines], [12, true, 1]); ok(b.size < 12 && b.whole && b.lines === 1, JSON.stringify(b)); eq([c.whole, c.lines, c.dots], [false, 1, 'ellipsis']); ok(c.size >= 10); eq([d.lines, d.whole], [2, true]);
  const was = await t.at('#b'); await t.set('#b', { state: 'playing' }); await t.wait(40); eq([(await name('#b')).size, (await t.at('#b')).h], [b.size, was.h]);
});
const DEALT = (more) => `<pro-launch id="g" columns="2" style="width:300px" ${more}><pro-pad-button id="a" value="a" label="Bell" dots="1 2:hollow 3:faint" state-label="Coming" state="waiting"></pro-pad-button><pro-pad-button id="b" value="b" label="Rain"></pro-pad-button><pro-pad-button id="e" state="empty"></pro-pad-button></pro-launch>`;
test('pads: it says what is in it and what it does, in dots and a word', async () => {
  await t.put(DEALT('')); eq(await shadow('#a', (r) => [[...r.querySelectorAll('.dots i')].map((d) => `${d.className}${getComputedStyle(d).opacity}`), r.querySelector('.status').textContent, r.querySelector('.is').hidden]), [['1', 'hollow1', 'faint0.4'], 'Coming', true]); is(await t.run(() => document.querySelector('#a').getAttribute('aria-label')), 'Bell, Coming');
});
test('pads: a right click, a finger that holds and ⌥ ↵ keep a pad, start nothing, and undo lets it go', async () => {
  await t.put(DEALT('keeps')); await history(); await t.click('#a', null, { button: 'right' }); eq((await t.said('change')).map(({ from, to, prop }) => ({ from, to, prop })), [{ from: { kept: false }, to: { kept: true }, prop: 'kept' }]); is(await t.get('#a', 'kept'), true); is(await shadow('#a', (r) => r.querySelector('.lock').hidden), false); await t.wait(20); await undo(); is(await t.get('#a', 'kept'), false);
  await t.focus('#b'); await t.key('Alt+Enter'); is(await t.get('#b', 'kept'), true); await t.click('#e', null, { button: 'right' }); is(await t.get('#e', 'kept'), false); eq(await t.said('launch'), []); await t.click('#b'); is((await t.said('launch')).length, 1);
  const send = await finger(); await t.put(DEALT('keeps')); const p = await t.at('#a'); await send('Start', [p.x, p.y]); await t.wait(620); await send('End'); is(await t.get('#a', 'kept'), true); eq(await t.said('launch'), []); await t.page.touchscreen.tap(p.x, p.y); is((await t.said('launch')).length, 1); is(await t.get('#a', 'kept'), true);
  await t.put(DEALT('')); await t.click('#a', null, { button: 'right' }); is(await t.get('#a', 'kept'), false);
});
test('pads: a pad is carried out to the timeline, and is not started by it', async () => {
  await t.put(`${DEALT('drag="loop"')}<pro-timeline id="time" length="60" zoom="20" accepts="loop" style="width:600px;height:200px"><pro-lane id="l" label="Keys"></pro-lane></pro-timeline>`); await t.wait(60); await t.run(() => { window.put = []; document.addEventListener('place', ({ detail: d }) => window.put.push([d.kind, d.items.join(), d.text, Math.round(d.time)])); }); const put = () => t.run(() => window.put), l = await t.at('#l'); await t.drag(await t.at('#b'), { x: 400, y: l.y + 30 }); const [[kind, items, text, time]] = await put(); eq([kind, items, text], ['loop', 'b', 'Rain']); ok(time > 1, time); eq(await t.said('launch', 'change'), []);
  await t.drag(await t.at('#b'), await t.at('#e')); is((await put()).length, 1, 'its own grid takes nothing'); await t.click('#b'); eq((await t.said('launch')).map((e) => e.value), ['b']); await t.key('Control+c'); await t.focus('#l'); await t.key('Control+v'); is((await put()).length, 2);
});

const SHOWN = (more = '') => `<pro-device id="v"><pro-knob id="cut" label="Cutoff" value="50" default="20"></pro-knob><pro-knob id="res" label="Peak" value="50" default="10"></pro-knob><pro-knob id="gain" label="Gain" value="50"></pro-knob><pro-display id="d" label="Filter" style="width:200px" x="#cut" y="#res" wheel="#gain" ${more}></pro-display></pro-device>`;
const two = () => t.run(() => ['#cut', '#res'].map((s) => document.querySelector(s).value));
test('display: a drag in the picture turns both knobs, Escape and one undo put both back', async () => {
  await t.put(SHOWN('handle')); await history(); await t.dragBy(await t.at('#d'), 40, -24); const [a, b] = await two(); near(a, 70, 3); near(b, 75, 4); is((await t.said('change')).length, 2); await t.wait(20); await undo(); eq(await two(), [50, 50]);
  await t.dragBy(await t.at('#d'), 40, -24, { hold: true }); ok((await two())[0] > 60); await t.key('Escape'); await t.page.mouse.up(); eq(await two(), [50, 50]); await t.double('#d'); await t.wait(20); eq(await two(), [20, 10]);
});
test('display: the keys turn both, and the wheel a third once it has the focus', async () => {
  await t.put(SHOWN()); const at = await t.at('#d'); await t.page.mouse.move(at.x, at.y); await t.page.mouse.wheel(0, -120); is(await t.get('#gain', 'value'), 50); await t.page.mouse.click(at.x, at.y); await t.page.mouse.wheel(0, -120); await t.wait(40); ok(await t.get('#gain', 'value') > 51); await t.key('ArrowRight', 'ArrowDown'); eq(await two(), [51, 49]); is(await shadow('#d', (r) => r.querySelector('.box').getAttribute('aria-valuetext')), 'Cutoff 51, Peak 49');
});
test('display: of several places the nearest is taken, and none from far away', async () => {
  await t.put(SHOWN('').replace('x="#cut" y="#res" wheel="#gain"', '')); await t.run(() => { document.querySelector('#d').handles = [{ x: '#cut', label: 'Low' }, { x: '#gain', y: '#res', label: 'High' }]; document.querySelector('#gain').value = 90; }); await t.wait(40); const b = await t.at('#d', '.box'); await t.dragBy({ x: b.l + b.w * 0.88, y: b.y + 6 }, -20, 0); ok(await t.get('#gain', 'value') < 86); is(await t.get('#cut', 'value'), 50); await t.dragBy({ x: b.l + 8, y: b.y }, 20, 0); is(await t.get('#cut', 'value'), 50);
});
test('display: it draws when something changed, in as many pixels as the screen has, and one that fails stops alone', async () => {
  await t.open({ deviceScaleFactor: 2 }); await t.put(`${SHOWN()}<pro-display id="bad" label="Bad" live></pro-display>`); await t.run(() => { console.error = () => { window.errs = (window.errs ?? 0) + 1; }; window.n = 0; document.querySelector('#d').paint = (c, { w, h, values }) => { window.n += 1; window.size = [c.canvas.width, w, h, values.x]; }; document.querySelector('#bad').paint = () => { throw new Error('no'); }; }); await t.wait(100); const n = await t.run(() => window.n); await t.wait(400); is(await t.run(() => window.n), n);
  await t.set('#cut', { value: 70 }); await t.wait(80); is(await t.run(() => window.n), n + 1); eq(await t.run(() => [window.size[0] / window.size[1], window.size[3], window.errs]), [2, 70, 1]); is(await shadow('#bad', (r) => r.querySelector('.caption').textContent), 'No picture'); is(await shadow('#bad', (r) => r.querySelector('.box').getAttribute('role')), 'img');
  await t.set('#d', { live: true }); await t.wait(200); ok(await t.run(() => window.n) > n + 5); await t.run(() => { document.querySelector('#d').style.display = 'none'; }); await t.wait(80); const m = await t.run(() => window.n); await t.wait(200); ok(await t.run(() => window.n) - m <= 1);
});
test('trace: a thousand numbers a second are drawn once a frame, a press holds it still and it reads back', async () => {
  await t.put('<pro-trace id="r" label="Level" seconds="1" min="0" max="100" style="width:300px"></pro-trace>'); const got = await t.run(async () => { const r = document.querySelector('#r'); let i = 0, most = 0, last = performance.now(); const end = last + 600; while (performance.now() < end) { await new Promise((f) => requestAnimationFrame(f)); const now = performance.now(); most = Math.max(most, now - last); last = now; for (let k = 0; k < 16; k += 1) r.push(40 + (i += 1) % 3); } return most; }); ok(got < 60, got);
  await t.click('#r'); is(await t.get('#r', 'frozen'), true); const b = await t.at('#r', '.box'); await t.page.mouse.move(b.l + b.w * 0.8, b.y); ok(/^4\d\.0 {3}0\.2 s ago$/.test(await shadow('#r', (r) => r.querySelector('.read').textContent))); await t.focus('#r'); await t.key('Enter'); is(await t.get('#r', 'frozen'), false);
});
test('display: of two on each other the last moved is taken, not the first', async () => {
  await t.put('<pro-knob id="a" label="A" value="50"></pro-knob><pro-knob id="b" label="B" value="50"></pro-knob><pro-knob id="c" label="C" value="50"></pro-knob><pro-knob id="e" label="D" value="50"></pro-knob><pro-display id="d" label="Two" style="width:200px"></pro-display>'); await t.run(() => { document.querySelector('#d').handles = [{ x: '#a', y: '#c', label: 'One' }, { x: '#b', y: '#e', label: 'Two' }]; }); await t.wait(60);
  const h = await t.at('#d', '.hs :nth-child(2)'); await t.set('#a', { value: 20 }); await t.set('#c', { value: 20 }); await t.wait(60); await t.dragBy(h, 30, 0); const moved = await t.get('#b', 'value'); ok(moved > 60, moved);
  await t.set('#a', { value: moved }); await t.set('#c', { value: await t.get('#e', 'value') }); await t.wait(60); await t.dragBy(await t.at('#d', '.hs :nth-child(2)'), -30, 0); ok(await t.get('#b', 'value') < moved); is(await t.get('#a', 'value'), moved);
});
test('trace: a line with a name is dragged, by keys, back with Escape and with one undo', async () => {
  await t.put('<pro-trace id="r" label="Level" min="-60" max="0" unit="dB" height="120" lines="-14:threshold -30" style="width:300px"></pro-trace>'); await t.run(() => { window.h = new ProUndoStack(); }); await t.wait(40);
  const line = () => t.at('#r', '.own'), at = () => t.run(() => document.querySelector('#r').line('threshold')), a = await line(); is(await t.run(() => document.querySelector('#r').shadowRoot.querySelectorAll('.line:not(.own)').length), 1);
  await t.dragBy(a, 0, 20, { hold: true }); is(await at() < -20, true); await t.key('Escape'); await t.page.mouse.up(); is(await at(), -14); eq(await t.said('change'), []);
  await t.dragBy(a, 0, 20); const v = await at(); near(v, -24, 1.1); is((await t.said('change')).length, 1); is(await t.get('#r', 'frozen'), false); near((await line()).y, a.y + 20, 1.5);
  await t.run(() => window.h.undo()); is(await at(), -14); await t.key('ArrowUp', 'ArrowUp'); near(await at(), -13.4, 0.01); await t.key('Home'); is(await at(), -60); await t.key('Delete'); is(await at(), -14); is(await t.get('#r', 'lines'), '-14:threshold -30');
  is(await t.run(() => document.querySelector('#r').shadowRoot.querySelector('.own').getAttribute('aria-valuetext')), '−14.0 dB');
});
test('trace: a wave stands still at the place where it rises', async () => {
  await t.put('<pro-trace id="r" scope min="-1" style="width:300px"></pro-trace>'); eq(await t.run(() => { const r = document.querySelector('#r'); return [0, 1, 2].map((p) => { r.feed(Float32Array.from({ length: 800 }, (_, i) => Math.sin(i / 20 + p))); return Math.abs(Math.round(r.wave[0] * 10)) + 0; }); }), [0, 0, 0]);
});

const ENV = (more = '') => `<pro-envelope id="e" label="Amp" style="width:600px" ${more}></pro-envelope>`, corner = (k) => t.at('#e', `[data-k=${k}]`);
test('envelope: a corner stays under the hand from a millisecond to ten seconds, and Escape gives all back', async () => {
  await t.put(ENV('attack=".001"')); await history(); const was = await t.get('#e', 'value'), a = await corner('attack'); await t.page.mouse.move(a.x, a.y); await t.page.mouse.down(); await t.page.mouse.move(a.x + 4, a.y); for (const dx of [20, 60, 120, 146]) { await t.page.mouse.move(a.x + 4 + dx, a.y); await t.wait(20); near((await corner('attack')).x, a.x + dx, 1); } await t.page.mouse.move(a.x + 400, a.y); await t.wait(20); is(await t.get('#e', 'attack'), 10); await t.key('Escape'); await t.page.mouse.up(); eq(await t.get('#e', 'value'), was); eq(await t.said('change'), []);
  await t.dragBy(await corner('decay'), 30, 20); const v = await t.get('#e', 'value'); ok(v.decay > was.decay && v.sustain < was.sustain); is((await t.said('change')).length, 1); await undo(); eq(await t.get('#e', 'value'), was);
});
test('envelope: each corner is a slider by its part, its slope bends, and a field is the same number', async () => {
  await t.put(ENV('curve fields attack="1"')); eq(await shadow('#e', (r) => [...r.querySelectorAll('.h')].map((h) => h.getAttribute('aria-label'))), ['Attack', 'Decay and sustain', 'Release', 'Attack bend', 'Decay bend', 'Release bend']); await shadow('#e', (r) => r.querySelector('[data-k=decay]').focus()); await t.key('ArrowUp', 'ArrowUp'); near(await t.get('#e', 'sustain'), 0.72, 1e-9); await t.key('Delete'); is(await t.get('#e', 'sustain'), 0.7);
  const m = await corner('curveA'); await t.dragBy(m, 0, -12); await t.wait(20); ok(await t.get('#e', 'curveA') > 0.2); near((await corner('curveA')).y, m.y - 12, 1.5); await t.double('#e', '[data-k=curveA]'); is(await t.get('#e', 'curveA'), 0);
  await t.run(() => { window.said = []; const f = document.querySelector('#e').shadowRoot.querySelector('pro-field[name=release]'); f.change(1200); }); is(await t.get('#e', 'release'), 1.2); const [c, ...rest] = await t.said('change'); eq([c.from.release, c.to.release, rest.length], [0.5, 1.2, 0]);
});
test('envelope: a dot for every voice runs along the line, and nothing is drawn anew', async () => {
  await t.put(ENV()); eq(await t.run(async () => { const e = document.querySelector('#e'); let n = 0; const d = e.draw; e.draw = function draw() { n += 1; d.call(this); }; for (let i = 0; i < 60; i += 1) { e.now = [i / 60, e.place('sustain', 0.5)]; await 0; } const dot = e.shadowRoot.querySelectorAll('.dot')[1]; return [n, parseFloat(dot.style.top).toFixed(1)]; }), [0, '30.0']);
});
const BARS = (more = '') => `<pro-bars id="b" label="Steps" count="16" values="${Array(16).fill('.5').join(' ')}" style="width:480px" ${more}></pro-bars>`, bar = (i) => t.at('#b', `[data-i="${i}"]`);
test('bars: a fast stroke leaves none out and is one change', async () => {
  await t.put(BARS()); await history(); const a = await bar(0), b = await bar(15); await t.page.mouse.move(a.x, a.t + 4); await t.page.mouse.down(); await t.page.mouse.move(b.x, b.b - 4); await t.page.mouse.up(); const v = await t.get('#b', 'list'); ok(v.every((x, i) => !i || x < v[i - 1]), v.join()); is((await t.said('change')).length, 1); await undo(); ok((await t.get('#b', 'list')).every((x) => x === 0.5));
});
test('bars: ⇧ takes the first alone, ⌥ sets all, a double click puts one back and a number is typed', async () => {
  await t.put(BARS('default="0"')); const a = await bar(3), b = await bar(9); await t.drag(a, { x: b.x, y: b.y - 20 }, { keys: ['Shift'] }); let v = await t.get('#b', 'list'); ok(v[3] > 0.5 && v[3] < 0.56 && v.every((x, i) => i === 3 || x === 0.5), v.join()); await t.drag(a, { x: b.x, y: b.t + 10 }, { keys: ['Alt'] }); v = await t.get('#b', 'list'); is(new Set(v).size, 1); ok(v[0] > 0.8); await t.double('#b', '[data-i="5"]'); is((await t.get('#b', 'list'))[5], 0);
  await t.key('ArrowRight', 'ArrowUp'); near((await t.get('#b', 'list'))[6], v[6] + 0.01, 1e-6); await t.key('.', '2', 'Enter'); is((await t.get('#b', 'list'))[6], 0.2); is(await shadow('#b', (r) => r.activeElement.getAttribute('aria-label')), 'Step 7');
});
test('bars: the step that plays and the levels draw nothing anew, and how many are in use is dragged', async () => {
  await t.put(BARS('taken="8"')); is(await t.run(async () => { const e = document.querySelector('#b'); let n = 0; const d = e.draw; e.draw = function draw() { n += 1; d.call(this); }; for (let i = 0; i < 60; i += 1) { e.now = i % 16; e.levels = Array(16).fill(i / 60); await 0; } return n; }), 0); await history(); await t.dragBy(await t.at('#b', '.end'), 60, 0); is(await t.get('#b', 'taken'), 10); await undo(); is(await t.get('#b', 'taken'), 8);
});

const EQ = '<pro-eq id="q" fields style="width:600px"><pro-band id="b1" type="low-cut" freq="60" q=".71"></pro-band><pro-band id="b2" freq="1000" gain="0" q="1"></pro-band></pro-eq>';
const band = (i) => t.at('#q', `[data-i="${i}"]`), of = (sel) => t.get(sel, 'value');
test('eq: the curve is what the filters do', async () => {
  const [bell, cut, both, off] = await t.run(() => [ui.response([{ type: 'bell', freq: 1000, gain: 6, q: 1 }], [1000, 20]), ui.response([{ type: 'low-cut', freq: 100, q: Math.SQRT1_2 }], [100, 10]), ui.response([{ freq: 1000, gain: 6 }, { freq: 1000, gain: -2 }], [1000]), ui.response([{ freq: 1000, gain: 6, on: false }], [1000])]);
  near(bell[0], 6, 0.001); near(bell[1], 0, 0.02); near(cut[0], -3.01, 0.01); ok(cut[1] < -39); near(both[0], 4, 0.001); near(off[0], 0, 1e-9);
});
test('eq: a drag is one change with frequency and gain, and Escape is exact', async () => {
  await t.put(EQ); await history(); const from = await of('#b2'), p = await band(1), box = await t.at('#q', '.box'); await t.dragBy(p, 87, -20); const [c, ...more] = await t.said('change'); is(more.length, 0); eq(c.from, from); near(c.to.gain, 20 / box.h * 36, 0.7); ok(c.to.freq > 2500 && c.to.freq < 3000, c.to.freq); is(c.to.q, 1); await undo(); eq(await of('#b2'), from);
  await t.dragBy(await band(1), 60, -30, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await of('#b2'), from); is((await t.said('change')).length, 1);
  // The way to nought pulls, and a cut has a width where another has a gain.
  await t.set('#b2', { gain: 3 }); await t.wait(40); const at = await band(1); await t.dragBy(at, 0, 3 / 36 * box.h); is((await of('#b2')).gain, 0); const was = await of('#b1'); await t.dragBy(await band(0), 0, -30); const now = await of('#b1'); is(now.gain, was.gain); ok(now.q > was.q * 1.5, now.q);
});
test('eq: the wheel makes a band wider only once it is chosen, and ⌥ hears it alone', async () => {
  await t.put(EQ); const p = await band(1); await t.page.mouse.move(p.x, p.y); await t.page.mouse.wheel(0, -100); await t.wait(40); is((await of('#b2')).q, 1); await t.page.mouse.click(p.x, p.y); eq(await t.said('choose'), [{ type: 'choose', value: 1, values: [1] }]); await t.page.mouse.wheel(0, -100); await t.wait(700); const q = (await of('#b2')).q; ok(q !== 1, q); is((await t.said('change')).length, 1);
  await t.dragBy(p, 0, -30, { keys: ['Alt'] }); eq((await t.said('listen')).map(({ band: b, on }) => [b, on]), [[1, true], [1, false]]); const to = await of('#b2'); is(to.gain, 0); ok(to.q > q, to.q);
});
test('eq: every number of it by keys, and Tab goes from band to band', async () => {
  await t.put(EQ); await t.key('Tab', 'Tab'); is(await shadow('#q', (r) => r.activeElement.dataset.i), '1'); await t.key('ArrowRight'); near((await of('#b2')).freq, 1060, 2); await t.key('ArrowUp', 'ArrowUp', ']'); await t.wait(700); const to = await of('#b2'); is(to.gain, 1); is(to.q, 1.2); is((await t.said('change')).length, 1);
  is(await shadow('#q', (r) => r.activeElement.getAttribute('aria-valuetext')), '1.06 kHz, +1.0 dB, Q 1.20'); await t.key('Delete'); eq((await t.said('remove')).map((e) => e.band), [1]);
});
test('eq: a double click makes a band flat, and beside them it asks for a new one', async () => {
  await t.put(EQ.replace('gain="0"', 'gain="6"')); const p = await band(1), box = await t.at('#q', '.box'); await t.page.mouse.dblclick(p.x, p.y); is((await of('#b2')).gain, 0); is((await t.said('change')).length, 1); await t.page.mouse.dblclick(box.l + box.w * 2 / 3, box.t + box.h / 4); const [a] = await t.said('add'); near(a.freq, 2000, 40); near(a.gain, 9, 0.3); is(a.type, 'bell');
});
test('eq: of two bands on one place the chosen one is on top, and its fields are under it', async () => {
  await t.put(EQ.replace('freq="60"', 'freq="1000" on="false"').replace('low-cut', 'bell').replace('gain="0"', 'gain="0" selected')); const top = () => t.run(() => { const r = document.querySelector('#q').shadowRoot, b = r.querySelector('[data-i="0"]').getBoundingClientRect(); return r.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2).closest('button').dataset.i; });
  is(await top(), '1'); await t.set('#b2', { selected: false }); await t.set('#b1', { selected: true }); await t.wait(40); is(await top(), '0'); is(await shadow('#q', (r) => r.querySelector('.foot pro-button').on), false); await t.click('#q', '.foot pro-button'); eq(await change(), [{ from: { type: 'bell', freq: 1000, gain: 0, q: 0.71, on: false }, to: { type: 'bell', freq: 1000, gain: 0, q: 0.71, on: true } }]);
  await t.click('#q', '.foot [name="gain"]'); await t.page.keyboard.type('-4'); await t.key('Enter'); is((await of('#b1')).gain, -4); is((await t.said('change')).length, 2);
});
test('eq: sound is drawn behind it in less than two thousandths of a second', async () => {
  await t.put(EQ); const ms = await t.run(async () => { const q = document.querySelector('#q'), d = new Float32Array(2048).map((_, i) => -20 - i / 40), paint = q.paint.bind(q), all = []; q.paint = (...a) => { const t0 = performance.now(); paint(...a); all.push(performance.now() - t0); }; for (let i = 0; i < 30; i += 1) { q.feed(d, { rate: 48000 }); await new Promise(requestAnimationFrame); } return all.sort((a, b) => a - b)[all.length >> 1]; }); ok(ms < 2, ms); eq(t.errors, []);
});

const DYN = '<pro-dynamics id="d" threshold="-20" ratio="4" knee="0"></pro-dynamics>';
test('dynamics: what comes out follows the threshold, the ratio and the knee', async () => {
  const v = await t.run(() => [[-30, {}], [-20, {}], [0, {}], [0, { makeup: 6 }], [-20, { knee: 6 }], [-40, { kind: 'expand', ratio: 2 }], [-19, { kind: 'gate' }], [-22, { kind: 'gate' }]].map(([x, o]) => ui.transfer(x, { threshold: -20, ratio: 4, ...o }))); [-30, -20, -15, -9, -20.5625, -60, -19].forEach((x, i) => near(v[i], x, 0.001)); ok(v[7] < -200);
});
test('dynamics: the bend goes along, the end pulls the ratio, and each is one change', async () => {
  await t.put(DYN); await history(); const [bend, end] = await shadow('#d', (r) => [...r.querySelectorAll('.h')].map((h) => { const b = h.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })), w = (await t.at('#d', '.box')).w; await t.dragBy(bend, -w / 6, 0); near((await of('#d')).threshold, -30, 1); is((await of('#d')).ratio, 4); await undo(); eq(await of('#d'), { threshold: -20, ratio: 4, knee: 0, makeup: 0 });
  await t.dragBy(end, 0, -w / 12); near((await of('#d')).ratio, 2, 0.2); is((await t.said('change')).length, 2); await t.key('Delete'); is((await of('#d')).ratio, 4); await t.dragBy(end, 0, -20, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); is((await of('#d')).ratio, 4);
});
test('dynamics: keys turn both, and a gate has no ratio', async () => {
  await t.put(DYN); await t.key('Tab', 'ArrowLeft', 'ArrowLeft'); is((await of('#d')).threshold, -22); await t.key('Tab', 'ArrowUp'); is((await of('#d')).ratio, 4.5); is(await shadow('#d', (r) => r.activeElement.getAttribute('aria-valuetext')), 'Ratio 4.5:1'); await t.set('#d', { kind: 'gate' }); await t.wait(40); is(await shadow('#d', (r) => r.querySelectorAll('.h:not([hidden])').length), 1); await t.set('#d', { reduction: 6, level: -10 }); is(await shadow('#d', (r) => r.querySelector('.less').textContent), '−6.0 dB'.replace('−', await shadow('#d', (r) => r.querySelector('.less').textContent[0])));
});
test('dynamics: each of its numbers has a name, and one that comes with every frame writes only what changed', async () => {
  const lines = () => shadow('#d', (r) => r.querySelector('.says').innerText.split(/\n+/).map((x) => x.trim()).filter(Boolean)), read = async () => { const l = await lines(); return Object.fromEntries(l.flatMap((x, i) => (i % 2 ? [] : [[x, l[i + 1]]]))); };
  await t.put(DYN); await t.set('#d', { threshold: -18, ratio: 3, reduction: 5 }); await t.wait(40); eq(await read(), { Threshold: '−18 dB', Ratio: '3:1', Reduction: '−5.0 dB' });
  // And each is of its own property, whatever the others are.
  for (const [props, now] of [[{ threshold: -30 }, { Threshold: '−30 dB' }], [{ ratio: 100 }, { Ratio: '∞:1' }], [{ reduction: 12.5 }, { Reduction: '−12.5 dB' }]]) { const was = await read(); await t.set('#d', props); await t.wait(40); eq(await read(), { ...was, ...now }); }
  const written = await t.run(async () => {
    const d = document.querySelector('#d'), all = [], see = new MutationObserver((l) => all.push(...l.map((m) => m.target.textContent.trim()))), frame = () => new Promise(requestAnimationFrame), of = async (...v) => { all.length = 0; for (const x of v) { d.reduction = x; await frame(); } await frame(); return [...all]; };
    see.observe(d.shadowRoot.querySelector('.says'), { childList: true, characterData: true, subtree: true }); return [await of(...Array(30).fill(12.5)), await of(12.52, 12.48), await of(6, 6, 6)];
  }); eq(written, [[], [], ['−6.0']]);
  await t.set('#d', { kind: 'gate' }); await t.wait(40); eq(Object.keys(await read()), ['Threshold', 'Reduction'], 'a gate has no ratio');
  // Under a small picture stand the numbers alone, and in a wide place all of it beside: nothing lies over anything else or sticks out.
  for (const [size, wide, names] of [[60, '', 0], [80, '', 0], [120, '', 3], [120, '300px', 3]]) {
    await t.put(`<pro-dynamics id="d" threshold="-24.5" ratio="2.5" reduction="12.5" style="--pro-dynamics-size:${size}px;width:${wide}"></pro-dynamics>`); await t.wait(60);
    eq(await shadow('#d', (r) => { const all = [r.querySelector('.box'), ...[...r.querySelectorAll('.says p > span')].filter((n) => n.checkVisibility())].map((n) => n.getBoundingClientRect()), h = r.host.getBoundingClientRect(); return [r.querySelectorAll('.says .label').length && all.length - 4, all.some((a, i) => all.some((b, j) => i < j && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5)), all.every((a) => a.left >= h.left - 0.5 && a.right <= h.right + 0.5 && a.bottom <= h.bottom + 0.5)]; }), [names, false, true], `${size} ${wide}`);
  }
});

const KNOBS = (n, at = 0) => Array.from({ length: n }, (_, i) => `<pro-knob id="n${at + i}" label="K${at + i}" value="50" default="50"></pro-knob>`).join('');
const DEV = `<pro-device id="d" value="rv" kind="Reverb" style="width:300px">${KNOBS(2)}<input id="i"></pro-device>`;
// Every text inside against what is behind it, as the worst of them.
const worst = () => t.run(() => {
  const nums = (c) => c.match(/[\d.]+/g).map(Number), solid = (el) => { for (let n = el; n; n = n.assignedSlot ?? n.parentElement ?? n.getRootNode().host) { const b = nums(getComputedStyle(n).backgroundColor); if (b[3] !== 0) return b; } return [255, 255, 255]; }, all = [];
  const walk = (root) => { for (const el of root.querySelectorAll('*')) { if (el.shadowRoot) walk(el.shadowRoot); if ([...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && el.getClientRects().length && !/^(STYLE|OPTION)$/i.test(el.tagName)) all.push([ui.contrast(nums(getComputedStyle(el).color).slice(0, 3), solid(el).slice(0, 3)), el.className, el.textContent]); } };
  const d = document.querySelector('#d'); walk(d.shadowRoot); walk(d); return all.sort((a, b) => a[0] - b[0])[0];
});
test('device: twelve grounds from black to white, and every word on them is read', async () => {
  await t.put('<pro-device id="d" kind="Echo" label="Mine" summary="x" failed="It stopped" accent="#3366ff"><pro-select slot="preset" bare label="Preset" value="a"><option value="a">Hall</option></pro-select><span slot="reading">−6 dB</span><pro-knob label="Time" value="3" unit="s"></pro-knob><pro-slider label="Mix" value="3" unit="%"></pro-slider><pro-field label="Gain" value="3" unit="dB"></pro-field><pro-button>Freeze</pro-button><pro-button on>Sync</pro-button></pro-device>');
  for (let i = 0; i < 12; i += 1) { const v = Math.round(i * 255 / 11).toString(16).padStart(2, '0'); await t.set('#d', { ground: `#${v}${v}${v}` }); await t.wait(30); const [r, , text] = await worst(); ok(r >= 4.5, `${v}: ${text} ${r}`); }
  for (const g of ['#7a1f2b', '#e8d9b0', 'teal', '']) { await t.set('#d', { ground: g }); await t.wait(30); const [r, , text] = await worst(); ok(r >= 4.45, `${g}: ${text} ${r}`); }
});
test('device: the light is one change with undo, and what is off can still be turned', async () => {
  await t.put(DEV); await history(); await t.click('#d', '.power'); eq(await change(), [{ from: { on: true }, to: { on: false } }]); is(await t.run(() => { const c = (sel, part) => getComputedStyle(document.querySelector(sel).shadowRoot.querySelector(part)).color; return c('#n0', '.typed .n') === c('#n0', '.name') && c('#n0', '.typed .n') !== getComputedStyle(document.querySelector('#d')).color; }), true); await t.dragBy(await t.at('#n0', '.dial'), 0, -40); ok(await t.get('#n0', 'value') > 60); is(await t.run(() => document.querySelector('#d').getAttribute('aria-description')), 'Off'); await undo(); await undo(); is(await t.get('#d', 'on'), true); is(await t.get('#n0', 'value'), 50);
});
test('device: what is missing keeps its controls, off and with the reason, and gives them back', async () => {
  await t.put(DEV); await t.set('#n1', { disabled: true }); await t.set('#d', { missing: 'Reverb is not installed' }); await t.wait(40); eq(await t.run(() => ['#n0', '#n1'].map((s) => { const n = document.querySelector(s); return [n.disabled, n.why]; })), [[true, 'Reverb is not installed'], [true, 'Reverb is not installed']]); await t.click('#d', '.power'); is((await t.said('change')).length, 0); await t.set('#d', { missing: false }); await t.wait(40); eq(await t.run(() => ['#n0', '#n1'].map((s) => document.querySelector(s).disabled)), [false, true]);
});
test('device: one row of nine knobs keeps the rest behind a cell, out of the way of Tab', async () => {
  await t.put(`<pro-device id="d" kind="Synth" rows="1" style="width:360px">${KNOBS(9)}</pro-device>`); const rest = () => shadow('#d', (r) => { const b = r.querySelector('.rest'); return [b.hidden, b.textContent, b.getAttribute('aria-expanded'), b.classList.contains('changed')]; }), shown = () => t.run(() => [...document.querySelectorAll('pro-knob')].filter((k) => k.getClientRects().length).length);
  const n = await shown(); ok(n > 2 && n < 9, n); eq(await rest(), [false, `+${9 - n}`, 'false', false]); is(await shadow('#d', (r) => r.querySelector('.rest').getAttribute('aria-label')), `Show ${9 - n} more`);
  const tops = await t.run(() => [...new Set([...document.querySelectorAll('pro-knob')].filter((k) => k.getClientRects().length).map((k) => Math.round(k.getBoundingClientRect().top)))]); is(tops.length, 1);
  await t.click('#d', '.rest'); is(await shown(), 9); eq((await rest()).slice(1, 3), ['Less', 'true']); await t.set('#n8', { value: 70 }); await t.click('#d', '.rest'); is(await shown(), n); is((await rest())[3], true);
});
test('device: Delete takes out the device, and never from inside a field', async () => {
  await t.put(DEV); await t.click('#i'); await t.key('a', 'Backspace', 'Delete'); is((await t.said('remove')).length, 0); await t.focus('#d'); await t.key('Delete'); eq(await t.said('remove'), [{ type: 'remove', value: 'rv' }]);
});
test('device: its bare face chooses it, a double click opens it, F2 names it and a control does none of this', async () => {
  await t.put(DEV); await t.click('#n0', '.dial'); is((await t.said('choose')).length, 0); const p = await t.at('#d', '.title'); await t.page.mouse.click(p.l + 60, p.y); eq(await t.said('choose'), [{ type: 'choose', value: 'rv', values: ['rv'] }]); is(await t.get('#d', 'selected'), true); await t.page.mouse.dblclick(p.l + 60, p.y); eq(await t.said('open'), [{ type: 'open', value: 'rv' }]);
  await t.focus('#d'); await t.key('F2'); await t.page.keyboard.type('Big room'); await t.key('Enter'); is(await t.get('#d', 'label'), 'Big room'); eq((await change()).at(-1), { from: { label: '' }, to: { label: 'Big room' } }); is(await t.focused(), 'pro-device#d'); is(await t.run(() => document.querySelector('#d').getAttribute('aria-label')), 'Big room');
});
test('device: its menu holds the lines of the app too, and folds leave the head', async () => {
  await t.put(DEV.replace('<input', '<pro-item slot="menu" value="save">Save preset…</pro-item><input')); await t.click('#d', '.more button'); await t.key('ArrowDown', 'ArrowDown', 'Enter'); eq(await t.said('pick'), [{ type: 'pick', value: 'save' }]); await t.click('#d', '.fold.b'); eq(await t.said('fold'), [{ type: 'fold', open: false, value: 'rv' }]); await t.wait(40); ok((await t.at('#d')).h < 40); is(await t.run(() => document.querySelector('#n0').getClientRects().length), 0);
});

test('what is off says Off beside its name, whole or not at all, and to who does not see it by its button alone', async () => {
  await t.open({ deviceScaleFactor: 2, viewport: { width: 900, height: 800 } }); await listen();
  // Where a screen has no finer points all of it is twice as large, or a thin letter is never drawn in its whole colour.
  const u = await t.run(() => devicePixelRatio === 1) ? 2 : 1; if (u > 1) { await t.page.setViewportSize({ width: 1800, height: 1600 }); await t.run(() => document.documentElement.style.setProperty('--pro-scale', 2)); }
  const KINDS = { effect: ['pro-device', (on) => `<pro-device kind="Harbour" on="${on}" open="false"></pro-device>`], panel: ['pro-panel', (on) => `<pro-panel heading="Harbour" switch on="${on}" open="false"><i>x</i></pro-panel>`], row: ['pro-line', (on) => `<pro-list label="A"><pro-line value="a" label="Harbour" switch on="${on}"></pro-line></pro-list>`], LFO: ['pro-lfo', (on) => `<pro-lfo label="Harbour" on="${on}"></pro-lfo>`] };
  for (const scheme of ['graphite', 'paper']) for (const [name, [tag, html]] of Object.entries(KINDS)) {
    await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); const wide = [250, 190, 170, 160, 150, 140, 130, 120, 110, 100, 90, 80, 70];
    const read = async (on) => { await t.put(`<div style="display:flex;flex-wrap:wrap;gap:6px">${wide.map((w) => `<div style="width:${w * u}px">${html(on)}</div>`).join('')}</div>`); await t.wait(80); return t.reads(tag); }, off = await read(false), word = (r) => r.text.replace(/[^Of]/g, '');
    off.forEach((r, i) => { ok(/^(Off)?$/.test(word(r)), `${name}, ${wide[i]} wide: ${r.text}`); if (word(r)) ok(r.text.startsWith('HarbourOff') && r.least >= 4.5, `${name}, ${wide[i]} wide: ${JSON.stringify(r)}`); });
    is(word(off[0]), 'Off', name); is(word(off.at(-1)), '', `${name}: the name needs the room`);
    eq(await t.run((x) => { const r = document.querySelector(x).shadowRoot, said = [...r.querySelectorAll('*')].filter((n) => n.textContent === 'Off' && n.checkVisibility() && !n.closest('[aria-hidden=true]')).length, b = [...r.querySelectorAll('button')].find((n) => n.getAttribute('aria-label') === 'Harbour on'); return [said, b.ariaChecked ?? b.ariaPressed]; }, tag), [0, 'false'], name);
    eq((await read(true)).filter(word), [], `${name} that is on`);
  }
});

test('what is off has no colour in it, and has it again once it is on', async () => {
  const IN = '<pro-knob label="A" value="60" color="3"></pro-knob><pro-slider label="B" value="70"></pro-slider><pro-check label="C" on></pro-check><pro-eq label="D"><pro-band kind="bell" freq="400" gain="6"></pro-band></pro-eq><pro-button tone="solo" toggle on>S</pro-button><pro-button tone="mute" toggle on>M</pro-button><pro-button tone="automation" toggle on>A</pro-button><pro-meter level="2" true-peak="1" hold="100000" readout></pro-meter><pro-meter unit="LUFS" loudness="-8" true-peak="-3"></pro-meter>';
  for (const [name, html] of Object.entries({ effect: `<pro-device id="x" kind="Harbour" on="false">${IN}</pro-device>`, panel: `<pro-panel id="x" heading="Harbour" switch on="false" open>${IN}</pro-panel>`, LFO: '<pro-lfo id="x" label="Harbour" on="false"></pro-lfo>' })) for (const scheme of ['graphite', 'paper']) {
    await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); await t.put(`<div style="width:240px">${html}</div>`); await t.wait(60); const p = await t.at('#x'), all = [];
    for (let y = p.t + 1.5; y < p.b; y += 3) for (let x = p.l + 1.5; x < p.r; x += 3) all.push([x, y]);
    // Every place on it that is no grey.
    const vivid = async () => (await t.colours(all, 3, 3)).filter((c) => Math.max(...c) - Math.min(...c) > 40).length, off = await vivid(); await t.set('#x', { on: true }); await t.wait(60); const on = await vivid(); await t.set('#x', { on: false }); await t.wait(60);
    eq([off, on > 50, await vivid()], [0, true, 0], `${name}, ${scheme}: ${on} places with colour while it is on`);
    if (name === 'LFO') continue;
    // Each thing in it has its own colour again, and not only some of them. And what is written on a button reads when it is grey.
    const each = async () => { const out = []; for (const sel of ['[tone=solo]', '[tone=mute]', '[tone=automation]', '[level]', '[loudness]']) { const r = await t.at(sel), spots = []; for (let y = r.t + 2; y < r.b; y += 4) for (let x = r.l + 2; x < r.r; x += 2) spots.push([x, y]); out.push((await t.colours(spots, 1, 1)).some((c) => Math.max(...c) - Math.min(...c) > 60)); } return out; };
    const reads = async () => (await t.reads('pro-button')).filter((r) => r.least < 4.5); eq([await each(), await reads()], [Array(5).fill(false), []], `${name}, ${scheme}, off`); await t.set('#x', { on: true }); await t.wait(60); eq(await each(), Array(5).fill(true), `${name}, ${scheme}, on`);
  }
  // What records and what is wrong stays red: that is so whether it is heard or not.
  await t.put('<pro-device id="x" kind="Harbour" on="false" style="width:240px"><pro-button id="r" tone="record" toggle on>R</pro-button><pro-field id="f" label="Drive" value="3" wrong="Too little"></pro-field></pro-device>'); await t.wait(60);
  for (const [sel, what] of [['#r', 'what records'], ['#f', 'what is wrong']]) { const p = await t.at(sel), spots = []; for (let y = p.t + 1.5; y < p.b; y += 1) for (let x = p.l + 1.5; x < p.r; x += 3) spots.push([x, y]); ok((await t.colours(spots, 1, 1)).filter((c) => c[0] - Math.max(c[1], c[2]) > 90).length > 60, what); }
});

const CHAIN = (ids = 'a b c d', attrs = 'id="A" label="Effects"', at = 0) => `<pro-chain ${attrs}>${ids.split(' ').filter(Boolean).map((v, i) => `<pro-device id="${v}" value="${v}" kind="${v.toUpperCase()}" look="upright" width="160">${KNOBS(1, at + i)}</pro-device>`).join('')}</pro-chain>`;
const head = (v) => t.at(`#${v}`, '.title'), order = (sel = '#A') => t.get(sel, 'value'), line = (sel = '#A') => shadow(sel, (r) => r.querySelector('.to').hidden);
test('chain: a device is carried by its head to another place, in one change with undo', async () => {
  await t.put(CHAIN()); await history(); const c = await head('c'), a = await head('a'); await t.drag(c, { x: a.l, y: a.y }, { hold: true }); is(await line(), false); await t.page.mouse.up(); eq(await order(), ['c', 'a', 'b', 'd']); eq(await change(), [{ from: ['a', 'b', 'c', 'd'], to: ['c', 'a', 'b', 'd'] }]); is((await t.said('place')).length, 0); is(await line(), true); await undo(); eq(await order(), ['a', 'b', 'c', 'd']);
  await t.drag(await head('c'), { x: a.l, y: a.y }, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await order(), ['a', 'b', 'c', 'd']); is((await t.said('change')).length, 1);
});
test('chain: no line stands where nothing would change, and a knob is only turned', async () => {
  await t.put(CHAIN()); const b = await head('b'), c = await head('c'); await t.drag(b, { x: c.l + 20, y: c.y }, { hold: true }); is(await line(), true); await t.page.mouse.up(); is((await t.said('change')).length, 0); const k = await t.at('#n1', '.dial'); await t.drag(k, { x: k.x + 200, y: k.y - 5 }); eq(await order(), ['a', 'b', 'c', 'd']); ok(await t.get('#n1', 'value') > 60);
});
test('chain: from one chain to another tells both, and one undo brings it back', async () => {
  await t.put(CHAIN('a b') + CHAIN('x', 'id="B" label="Others"', 4)); await history(); const x = await head('x'); await t.drag(await head('b'), { x: x.r + 60, y: x.y }); eq([await order(), await order('#B')], [['a'], ['x', 'b']]); eq((await t.said('place')).map(({ index, kind, items }) => ({ index, kind, items })), [{ index: 1, kind: 'device', items: ['b'] }]); eq((await t.said('remove')).map(({ value, moved }) => ({ value, moved })), [{ value: 'b', moved: true }]); is(await t.focused(), 'pro-device#b');
  await undo(); eq([await order(), await order('#B')], [['a', 'b'], ['x']]); await t.run(() => window.h.redo()); eq([await order(), await order('#B')], [['a'], ['x', 'b']]); await undo(); eq([await order(), await order('#B')], [['a', 'b'], ['x']]); is(await t.run(() => window.h.canUndo), null);
});
test('chain: ⌥ makes a copy, and a chain that is only read is left alone', async () => {
  await t.put(CHAIN('a b')); const b = await head('b'); await t.drag(await head('a'), { x: b.r + 60, y: b.y }, { keys: ['Alt'] }); eq(await t.said('edit'), [{ type: 'edit', do: 'duplicate', value: 'a', index: 2 }]); eq(await order(), ['a', 'b']); await t.set('#A', { readonly: true }); await t.wait(40); await t.drag(await head('a'), { x: b.r + 60, y: b.y }); eq(await order(), ['a', 'b']); is(await t.style('#A', '.plus', 'display'), 'none'); await t.focus('#a'); await t.key('Delete'); is((await t.said('remove')).length, 0);
});
test('chain: held at its edge it goes on by itself', async () => {
  await t.put(`<div style="width:420px">${CHAIN('a b c d e f')}</div>`); const far = () => shadow('#A', (r) => r.querySelector('.view').scrollLeft), r = await t.at('#A'); await t.drag(await head('a'), { x: r.l + 200, y: r.t + 14 }, { hold: true }); await t.page.mouse.move(r.r - 6, r.t + 14, { steps: 3 }); await t.wait(900); ok(await far() > 150, await far()); is(await line(), false); await t.page.mouse.up(); ok((await order()).indexOf('a') >= 3, await order());
});
test('chain: ⌥→ three times is one change, says where it is, and keeps the focus', async () => {
  await t.put(CHAIN()); await history(); await t.focus('#a'); await t.key('Alt+ArrowRight', 'Alt+ArrowRight', 'Alt+ArrowRight'); eq(await order(), ['b', 'c', 'd', 'a']); is(await t.focused(), 'pro-device#a'); await t.wait(700); eq(await change(), [{ from: ['a', 'b', 'c', 'd'], to: ['b', 'c', 'd', 'a'] }]); is(await t.run(() => document.querySelector('[aria-live]').textContent), 'A, 4 of 4'); await undo(); eq(await order(), ['a', 'b', 'c', 'd']); await t.focus('#b'); await t.key('ArrowRight'); is(await t.focused(), 'pro-device#c');
});
test('chain: after one is taken out the focus is on the next, and a new one comes into view', async () => {
  await t.put(`<div style="width:420px">${CHAIN()}</div>`); await t.run(() => document.querySelector('#A').addEventListener('remove', (e) => e.target.remove())); await t.focus('#b'); await t.key('Delete'); await t.wait(40); is(await t.focused(), 'pro-device#c');
  await t.run(() => document.querySelector('#A').addEventListener('add', (e) => { const d = document.createElement('pro-device'); Object.assign(d, { id: 'z', value: 'z', label: 'Z', look: 'upright' }); e.target.insertBefore(d, e.target.devices[e.detail.index] ?? null); })); await shadow('#A', (r) => r.querySelector('.plus').click()); await t.wait(60); eq(await t.said('add'), [{ type: 'add', index: 3 }]); is(await t.focused(), 'pro-device#z'); const z = await t.at('#z'), a = await t.at('#A'); ok(z.r <= a.r + 1, `${z.r} ${a.r}`);
});
test('chain: + between two asks for one there, and down it works the same', async () => {
  await t.put(`<div style="width:240px">${CHAIN('a b c', 'id="A" down label="Inserts"')}</div>`); const b = await t.at('#b'); await t.page.mouse.click(b.r - 10, b.t - 3); eq(await t.said('add'), [{ type: 'add', index: 1 }]); const c = await head('c'), a = await t.at('#a'); await t.drag(c, { x: c.x, y: a.t + 4 }); eq(await order(), ['c', 'a', 'b']); await t.focus('#c'); await t.key('Alt+ArrowDown'); eq(await order(), ['a', 'c', 'b']);
});
test('chain: a finger scrolls it by a name, and carries by the dots', async () => {
  const send = await finger(); await t.put(CHAIN('a b c d e')); const a = await head('a'), g = await t.at('#a', '.grip'), c = await head('c'); await swipe(send, a.x, a.y, 0, -120); eq(await order(), ['a', 'b', 'c', 'd', 'e']); ok(await shadow('#A', (r) => r.querySelector('.view').scrollLeft) > 60); await shadow('#A', (r) => { r.querySelector('.view').scrollLeft = 0; }); await t.wait(60);
  await send('Start', [g.x, g.y]); await send('Move', [g.x + 30, g.y]); await send('Move', [c.l + 4, c.y]); await send('End'); eq((await order()).slice(0, 2), ['b', 'a']);
});

const STRIP = (name, attrs = '', inside = '') => `<pro-strip id="${name}" label="${name.toUpperCase()}" ${attrs}>${inside}</pro-strip>`;
const FX = (n) => `<pro-chain slot="inserts" down>${Array.from({ length: n }, (_, i) => `<pro-device value="${i}" kind="Fx ${i}"></pro-device>`).join('')}</pro-chain>`, SEND = '<pro-slider slot="sends" label="Reverb" value="20"></pro-slider>';
const MIX = (strips, attrs = '') => `<pro-mixer id="m" ${attrs}>${strips}</pro-mixer>`;
const inner = (s, sel) => t.run(([a, b]) => { const f = document.querySelector(a).shadowRoot.querySelector(b), r = (f.shadowRoot?.querySelector('.cap') ?? f.shadowRoot?.querySelector('.thumb') ?? f).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, [s, sel]), values = (...ids) => t.run((all) => all.map((i) => document.querySelector(`#${i}`).value), ids), solos = () => t.run(() => [...document.querySelectorAll('pro-strip')].map((s) => `${s.id}${s.solo ? '+' : ''}${s.silent ? '-' : ''}`).join(' '));
test('strip: every part tells with the name of what changed, and each is undone', async () => {
  await t.put(STRIP('a', 'value="-6"')); await history(); await t.dragBy(await inner('#a', 'pro-fader'), 0, -20); const [c] = await t.said('change'); is(c.prop, 'value'); is(c.from.value, -6); ok(c.to.value > -6); eq(await t.run(() => window.said.filter((s) => s.type === 'change').length), 1); await t.click('#a', '[data-k=muted]'); await t.click('#a', '[data-k=armed]'); eq((await change()).slice(1), [{ from: { muted: false }, to: { muted: true } }, { from: { armed: false }, to: { armed: true } }]); is(await t.run(() => document.querySelector('#a').getAttribute('aria-label')), 'A, track, muted, armed');
  const k = await t.at('#a', '[data-k=pan]'); await t.dragBy({ x: k.x, y: k.t + 32 }, 0, -30); ok(await t.get('#a', 'pan') > 10); for (let i = 0; i < 4; i += 1) await undo(); eq(await t.run(() => { const s = document.querySelector('#a'); return [s.value, s.pan, s.muted, s.armed]; }), [-6, 0, false, false]);
  await t.focus('#a'); await t.key('F2'); await t.page.keyboard.type('Kick'); await t.key('Enter'); is(await t.get('#a', 'label'), 'Kick');
});
test('strip: its meter is on the scale of its fader, and the peak stands until it is pressed', async () => {
  await t.put(STRIP('a', 'value="0"')); await t.run(() => document.querySelector('#a').setLevels({ level: 0 })); await t.wait(60); const [cap, top] = await t.run(() => { const s = document.querySelector('#a').shadowRoot, mid = (el) => { const r = el.getBoundingClientRect(); return { y: r.y + r.height / 2 }; }, b = s.querySelector('pro-meter').shadowRoot.querySelector('.bar'), off = b.querySelector('.off').getBoundingClientRect(); return [mid(s.querySelector('pro-fader').shadowRoot.querySelector('.cap')), off.bottom]; }); near(cap.y, top, 1.2);
  await t.run(() => { const s = document.querySelector('#a'); s.level = 2.5; s.level = -20; }); is(await shadow('#a', (r) => [r.querySelector('.peak').textContent, r.querySelector('.peak').className].join()), '+2.5,peak number over'.replace('+', await shadow('#a', (r) => (/^\d/.test(r.querySelector('.peak').textContent) ? '' : r.querySelector('.peak').textContent[0])))); await t.click('#a', '.peak'); await t.run(() => { document.querySelector('#a').level = -20; }); ok(/20\.0$/.test(await shadow('#a', (r) => r.querySelector('.peak').textContent)));
});
test('mixer: strips with other inserts have their faders on one line', async () => {
  await t.put(MIX(STRIP('a', 'value="0"', FX(3) + SEND) + STRIP('b', 'value="0"') + STRIP('c', 'value="0" narrow', FX(1)) + STRIP('r', 'kind="return" value="0" parts="fader name"') + STRIP('z', 'kind="master" value="0" parts="fader name"'))); await t.wait(80); const ys = []; for (const i of ['a', 'b', 'c', 'r', 'z']) ys.push((await inner(`#${i}`, 'pro-fader')).y); for (const y of ys) near(y, ys[0], 1); const z = await t.at('#z'), m = await t.at('#m'); near(z.r, m.r, 1);
});
for (const [where, down] of [['a narrow strip', true], ['a chain that stands', true], ['a chain that lies', false]]) test(`chain: in ${where} + comes up in the middle between the two effects that the pointer is between, clear of their names, and adds one there`, async () => {
  const chain = (more) => `<pro-chain id="c" ${more}><pro-device value="eq" kind="EQ"></pro-device><pro-device value="comp" kind="Compressor"></pro-device><pro-device value="lim" kind="Limiter"></pro-device></pro-chain>`;
  await t.put(where === 'a narrow strip' ? MIX(STRIP('a', '', chain('slot="inserts" down')), 'style="height:560px"') : `<div style="padding:20px;width:${down ? 240 : 800}px">${chain(down ? 'down' : '')}</div>`); await t.wait(80);
  // The middle of each gap, and a place in it where the pointer goes: near the right end of one that is under another, at the head of one beside another.
  const gaps = await t.run((d) => { const all = document.querySelector('#c').devices.map((x) => x.getBoundingClientRect()); return all.slice(1).map((r, i) => (d ? [all[0].right - 12, (all[i].bottom + r.top) / 2] : [(all[i].right + r.left) / 2, r.top + 16])); }, down);
  for (const [i, [x, y]] of gaps.entries()) {
    await t.page.mouse.move(x, y); await t.wait(30);
    const { seen, over } = await t.run(() => { const c = document.querySelector('#c'), plus = [...c.shadowRoot.querySelectorAll('.gap i')].filter((n) => n.checkVisibility({ opacityProperty: true })).map((n) => n.getBoundingClientRect()); return { seen: plus.map((r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2]), over: c.devices.filter((d) => { const n = document.createRange(); n.selectNodeContents(d.shadowRoot.querySelector('.title b')); const q = n.getBoundingClientRect(); return plus.some((r) => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top); }).map((d) => d.value) }; });
    is(seen.length, 1, `one + between ${i} and ${i + 1}: ${seen}`); near(seen[0][down ? 1 : 0], down ? y : x, 1); eq(over, []); await t.page.mouse.click(...seen[0]);
  }
  eq((await t.said('add')).map((e) => e.index), [1, 2]);
});
// Two sends of a strip, as rows with their name and number in them or as a name over a line.
const SENDS = (row, n = 20) => ['Room', 'Echo'].map((name) => `<pro-slider slot="sends" ${row} label="${name}" value="${n}" unit="%"></pro-slider>`).join('');
test('mixer: one send is on one line in all strips, under the effects, however many of those each of them has', async () => {
  for (const wide of ['wide', '']) for (const row of ['inside', '']) {
    await t.put(MIX(STRIP('a', wide, FX(3) + SENDS(row)) + STRIP('b', wide, SENDS(row)) + STRIP('c', wide, FX(1) + SENDS(row)), 'style="height:660px"')); await t.wait(80);
    const at = (sel) => t.run((q) => [...document.querySelectorAll(q)].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }), sel), [room, echo] = [await at('[label=Room]'), await at('[label=Echo]')], under = async (id) => Math.max(...(await at(`#${id} pro-device`)).map(([, b]) => b)), how = `${wide || 'narrow'}, ${row || 'a line'}`;
    eq([new Set(room.map(String)).size, new Set(echo.map(String)).size], [1, 1], `${how}: ${room} and ${echo}`); ok(echo[0][0] >= room[0][1] - 1 && room[0][0] >= await under('a') && room[0][0] >= await under('c'), how);
  }
});
test('mixer: a send that is a row has its name and its number in it, and is dragged and typed like any slider', async () => {
  // A word counts where it is seen, and all of it stands in the row and in the strip.
  const drawn = (id) => t.run((i) => { const el = document.querySelector(`#${i} [label=Room]`), all = [el, document.querySelector(`#${i}`)].map((x) => x.getBoundingClientRect()), say = (sel) => { const x = el.shadowRoot.querySelector(sel), range = document.createRange(); range.selectNodeContents(x); const r = range.getBoundingClientRect(); return x.checkVisibility({ visibilityProperty: true }) && all.every((b) => r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1) ? x.innerText.replace(/\s+/g, '') : ''; }; return [say('.name'), say('.typed')]; }, id), value = (id) => t.get(`#${id} [label=Room]`, 'value');
  await t.put(MIX(STRIP('a', 'wide', FX(2) + SENDS('inside')) + STRIP('n', '', FX(2) + SENDS('inside')), 'style="height:520px"')); await t.wait(80); eq(await drawn('a'), ['Room', '20%']); eq(await drawn('n'), ['Room', ''], 'a narrow one has room for the name alone');
  for (const id of ['a', 'n']) {
    const p = await t.at(`#${id} [label=Room]`); await t.dragBy({ x: p.x, y: p.y }, p.w * 0.2, 0); near(await value(id), 71, 5); await t.wait(560);
    if (id === 'a') await t.click(`#${id} [label=Room]`, '.typed'); else await t.focus(`#${id} [label=Room]`); const fx = await t.at(`#${id} pro-device`); await t.page.keyboard.type('35'); const [box_, field] = [await t.at(`#${id}`), await t.at(`#${id} [label=Room]`, 'input')]; ok(field.w > 20 && field.l >= box_.l && field.r <= box_.r, `${id}: what is typed is seen`); eq(await t.at(`#${id} pro-device`), fx, `${id}: nothing else moves`); await t.key('Enter'); is(await value(id), 35, id);
  }
  eq(await drawn('a'), ['Room', '35%']);
});
test('mixer: at heights from 200 to 600 nothing overlaps', async () => {
  await t.put(MIX(STRIP('a', 'number="1"', FX(4) + SEND + SEND) + STRIP('b', 'number="2" pan="20"', '<span slot="reading">LUFS −14</span>') + STRIP('z', 'kind="master"')));
  for (let h = 200; h <= 600; h += 50) {
    await t.run((v) => { document.querySelector('#m').style.height = `${v}px`; }, h); await t.wait(70);
    for (const s of ['a', 'b', 'z']) {
      const rows = await shadow(`#${s}`, (r, el) => { const host = el.getBoundingClientRect(), all = ['.top', '.upper', '.count', '.pan', '.reading', '.peak', '.fade', '.set', '.name'].map((c) => [c, r.querySelector(c)]).filter(([, x]) => x.offsetHeight && getComputedStyle(x).visibility !== 'hidden').map(([c, x]) => { const b = x.getBoundingClientRect(); return [c, b.top, b.bottom]; }), f = r.querySelector('pro-fader').shadowRoot, typed = f.querySelector('.typed').getBoundingClientRect(), slot = f.querySelector('.body').getBoundingClientRect(), pan = r.querySelector('.pan > *').getBoundingClientRect(); return { all, end: host.bottom, typed: typed.bottom, set: r.querySelector('.set').getBoundingClientRect().top, slot: slot.height, pan: pan.bottom, peak: r.querySelector('.peak').getBoundingClientRect().top, seen: getComputedStyle(r.querySelector('.set')).visibility }; });
      for (let i = 1; i < rows.all.length; i += 1) ok(rows.all[i][1] >= rows.all[i - 1][2] - 0.6, `${h} ${s}: ${rows.all[i - 1]} over ${rows.all[i]}`); ok(rows.all.at(-1)[2] <= rows.end + 0.6, `${h} ${s}: out of the strip`); ok(rows.slot >= 24, `${h} ${s}: a fader of ${rows.slot}`); ok(rows.typed <= rows.set + 1, `${h} ${s}: the number under the buttons`); if (s !== 'z') ok(rows.pan <= rows.peak + 4, `${h} ${s}: pan ${rows.pan} ${rows.peak}`);
    }
  }
  await t.run(() => { document.querySelector('#m').style.height = '300px'; }); await t.wait(70); is(await shadow('#a', (r) => r.querySelector('.count').textContent), '4 effects');
});
test('mixer: S silences the others, never a safe return, and ⌥ leaves only one', async () => {
  await t.put(MIX(STRIP('a') + STRIP('b') + STRIP('c') + STRIP('r', 'kind="return" solo-safe') + STRIP('q', 'kind="return"') + STRIP('z', 'kind="master"'))); await history(); await t.click('#a', '[data-k=solo]'); is(await solos(), 'a+ b- c- r q- z'); await t.click('#c', '[data-k=solo]'); is(await solos(), 'a+ b- c+ r q- z'); await t.wait(20); await t.page.keyboard.down('Alt'); await t.click('#b', '[data-k=solo]'); await t.page.keyboard.up('Alt'); is(await solos(), 'a- b+ c- r q- z'); await undo(); await t.wait(30); is(await solos(), 'a+ b- c+ r q- z');
  await t.page.keyboard.down('Alt'); await t.click('#b', '[data-k=solo]'); await t.click('#b', '[data-k=solo]'); await t.page.keyboard.up('Alt'); is(await solos(), 'a b c r q z'); await t.set('#m', { soloMode: 'app' }); await t.click('#a', '[data-k=solo]'); is(await solos(), 'a+ b c r q z');
});
test('mixer: what is silent by another’s solo says so, a strip in words where its peak stands and a lane by a ringed M, and only what a hand muted has a filled one', async () => {
  await t.open({ deviceScaleFactor: 2 }); await listen(); const LANE = (id, more = '') => `<pro-lane id="${id}" label="${id.toUpperCase()}" controls="mute solo" ${more}></pro-lane>`, tip = () => t.run(() => document.querySelector('[role=tooltip]:popover-open')?.shadowRoot.firstElementChild.innerText.replace(/\s+/g, ' ').trim() ?? '');
  // Of lanes the app says which are silent.
  await t.run(() => document.addEventListener('change', () => { const all = [...document.querySelectorAll('pro-lane')], one = all.some((l) => l.solo); for (const l of all) l.silent = one && !l.solo; }));
  for (const scheme of ['graphite', 'paper']) for (const [what, html, m, s] of [['strip', MIX(STRIP('a') + STRIP('b') + STRIP('c', 'muted')), '[data-k=muted]', '[data-k=solo]'], ['lane', `<pro-timeline length="20" style="height:200px;width:500px">${LANE('a')}${LANE('b')}${LANE('c', 'muted')}</pro-timeline>`, '[data-k=mute]', '[data-k=solo]']]) {
    await t.run((x) => { document.documentElement.dataset.proScheme = x; }, scheme); await t.put(html); await t.wait(60); const mute = await t.colour('mute'), where = `${what}, ${scheme}`, one = what === 'strip', hushed = one ? 'plain plain filled' : 'plain ringed filled';
    // At its edge, and between that and the letter.
    const looks = async () => { await t.page.mouse.move(5, 690); await t.wait(40); const at = []; for (const id of ['#a', '#b', '#c']) { const p = await t.at(id, m); at.push([p.l + 1, p.y], [p.l + 4, p.t + 4]); } const c = (await t.colours(at, 1, 1)).map((x) => alike(x, mute, 45)); return [0, 2, 4].map((i) => (c[i + 1] ? 'filled' : c[i] ? 'ringed' : 'plain')).join(' '); };
    const says = async (id) => { const p = await t.at(id, m); await t.page.mouse.move(5, 690); await t.page.waitForFunction(() => !document.querySelector('[role=tooltip]:popover-open')); await t.page.mouse.move(p.x - 1, p.y); await t.page.mouse.move(p.x, p.y); await t.page.waitForFunction(() => document.querySelector('[role=tooltip]:popover-open')); return tip(); }, reads = async () => { for (const r of await t.reads(`pro-${what}`)) ok(r.text.includes('MS') && r.least >= 4.5, `${where}: ${JSON.stringify(r)}`); };
    // In a strip the reason and the number of the peak have one place, so just one of them is seen.
    const why = (id) => t.run((x) => { const q = document.querySelector(x).shadowRoot, seen = (e) => (e?.checkVisibility() ? e.innerText.trim() : ''); return [seen(q.querySelector('.by')), Boolean(q.querySelector('.peak')?.checkVisibility({ visibilityProperty: true }))]; }, id);
    is(await looks(), 'plain plain filled', where); await reads(); ok(!/silent/i.test(await says('#b')), where);
    await t.click('#a', s); is(await looks(), hushed, `${where}, A is solo`); await reads(); if (one) { eq(await why('#b'), ['Solo: A', false]); eq(await why('#c'), ['', true], 'what a hand has muted says so by its M'); eq(await why('#a'), ['', true]); }
    const [S, M] = await Promise.all([t.at('#a', s), t.at('#c', m)]).then((all) => t.colours(all.map((p) => [p.l + 4, p.t + 4]), 1, 1)); ok(!alike(S, M) && alike(M, mute), `${where}: solo ${S}, muted ${M}`);
    ok(/^Silent, another( lane)? is solo\b/.test(await says('#b')), `${where}: ${await tip()}`); ok(!/silent/i.test(await says('#c')), where);
    await t.click('#b', m); is(await looks(), 'plain filled filled', `${where}, and B is muted by hand`); await t.click('#b', m); is(await looks(), hushed, where);
    await t.click('#a', s); is(await looks(), 'plain plain filled', `${where}, no more solo`); if (one) eq(await why('#b'), ['', true]); ok(!/silent/i.test(await says('#b')), where);
  }
});
test('mixer: the name of a chosen strip is filled with the accent, and is read on that, also where the strip is muted or silent', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await t.open({ deviceScaleFactor: 2 }); await listen(); await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme);
    await t.put(MIX(STRIP('drums') + STRIP('bass', 'muted') + STRIP('keys') + STRIP('voice', 'armed'), 'many style="height:340px"')); await t.click('#drums', '[data-k=solo]'); const names = ['drums', 'bass', 'keys', 'voice'], accent = await t.colour('accent');
    const filled = async () => { await t.page.mouse.move(5, 690); await t.wait(40); const c = await t.colours(await Promise.all(names.map(async (n) => { const p = await t.at(`#${n}`, '.name'); return [p.l + 5, p.y]; }))); return names.filter((_, i) => alike(c[i], accent, 12)).join(' '); };
    await t.click('#bass', '.name'); is(await filled(), 'bass', scheme); await t.page.keyboard.down('Control'); for (const n of ['drums', 'keys', 'voice']) await t.click(`#${n}`, '.name'); await t.page.keyboard.up('Control'); is(await filled(), 'drums bass keys voice', scheme);
    for (const r of await t.reads('pro-strip')) ok(r.text.endsWith(r.el.toUpperCase()) && r.least >= 4.5, `${scheme}: ${JSON.stringify(r)}`);
  }
});
test('mixer: a strip that is not heard lies in the shade, by its own M and by the solo of another, and is out of it at once when it is heard again', async () => {
  const names = ['drums', 'bass', 'keys'];
  for (const scheme of ['graphite', 'paper']) {
    await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); await t.put(MIX(names.map((n) => STRIP(n)).join(''), 'style="height:340px"')); const lit = await t.colour('panel'), dark = await t.colour('ground');
    // The plate beside the knob of each: which have that of the others no more, but the ground of the page.
    const shaded = async () => { const c = await t.colours(await Promise.all(names.map(async (n) => { const p = await t.at(`#${n}`, '.pan'); return [p.l + 6, p.t + 8]; }))); return names.filter((n, i) => { ok(alike(c[i], lit, 3) !== alike(c[i], dark, 3), `${scheme}, ${n}: ${c[i]}`); return alike(c[i], dark, 3); }).join(' '); };
    const press = async (n, k) => { await t.click(`#${n}`, `[data-k=${k}]`); return shaded(); };
    is(await shaded(), '', scheme); is(await press('bass', 'muted'), 'bass', scheme); is(await press('keys', 'solo'), 'drums bass', scheme); is(await press('bass', 'muted'), 'drums bass', `${scheme}, still silent by the solo`); is(await press('keys', 'solo'), '', scheme);
  }
});
test('mixer: record is an empty ring until it is armed, on a strip as on a lane', async () => {
  await t.open({ deviceScaleFactor: 2 }); await listen(); await t.put(`${MIX(STRIP('a'), 'style="height:340px"')}<pro-timeline length="20" style="height:120px;width:500px"><pro-lane id="b" label="B" controls="mute solo record"></pro-lane></pro-timeline>`); await t.wait(40);
  for (const [id, part] of [['#a', '[data-k=armed]'], ['#b', '[data-k=record]']]) {
    // The middle of the sign, what is around it, and how much of the row through its middle is drawn.
    const looks = async () => { await t.page.mouse.move(5, 690); await t.wait(40); const p = await t.at(id, part), row = Array.from({ length: 27 }, (_, i) => [p.x + (i - 13) / 2, p.y]), [ground, ...c] = await t.colours([[p.x, p.t + 4], ...row], 0.5, 0.5); return c.map((x) => (alike(x, ground, 40) ? '.' : '#')).join('').replace(/(.)\1+/g, '$1'); };
    is(await looks(), '.#.#.', `${id}: a ring`); await t.click(id, part); is(await looks(), '.#.', `${id}: filled`); await t.click(id, part); is(await looks(), '.#.#.', `${id}: a ring again`);
  }
});
test('mixer: a clip that is chosen on a timeline chooses the strip it sounds through and brings it in view, before its lane does, and what names none leaves it', async () => {
  await t.put(`<pro-timeline length="20" zoom="20" style="height:220px;width:700px"><pro-lane id="v" label="Voice" data-pro-strip="voice"><pro-clip id="one" label="One" start="1" end="6"></pro-clip><pro-clip id="two" label="Two" start="8" end="14" data-pro-strip="keys"></pro-clip></pro-lane><pro-lane label="Bass"><pro-clip id="three" label="Three" start="2" end="9"></pro-clip></pro-lane></pro-timeline><div style="width:240px">${MIX(['drums', 'voice', 'bass', 'brass', 'keys'].map((n) => STRIP(n)).join(''), 'style="height:300px"')}</div>`); await t.wait(80);
  const press = async (id, on = '.name') => { await t.click(id, on); await t.wait(60); return t.run(() => { const v = document.querySelector('#m').getBoundingClientRect(); return [...document.querySelectorAll('pro-strip')].filter((s) => s.selected).map((s) => { const r = s.getBoundingClientRect(); return `${s.id}${r.left >= v.left - 1 && r.right <= v.right + 1 ? '' : ', out of view'}`; }).join(); }); };
  is(await press('#one'), 'voice'); is(await press('#two'), 'keys'); is(await press('#three'), 'keys'); is(await press('#v'), 'voice'); is(await press('#two'), 'keys');
  // By its head: over its name lies the bar for scrolling in WebKit on Linux.
  is(await press('#brass', '.top'), 'brass'); is(await t.get('#two', 'selected'), true, 'the mixer leaves the timeline as it is');
});
test('mixer: a low one has no empty head, but the sign of a strip beside its name, by which the strip is taken to another place', async () => {
  const put = async (h) => { await t.put(MIX(STRIP('a', 'wide icon="mic"') + STRIP('b', 'wide icon="video"') + STRIP('c', 'wide icon="text"'), `style="height:${h}px"`)); await t.wait(80); };
  // Where the first control of a strip begins under its edge, and how far the sign that is seen lies from its name.
  const looks = () => shadow('#a', (r, el) => { const sign = [...r.querySelectorAll('.icon')].find((x) => x.checkVisibility() && x.getBoundingClientRect().width && !x.closest('button')).getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(r.querySelector('.name span')); const name = range.getBoundingClientRect(); return { first: r.querySelector('.pan').getBoundingClientRect().top - el.getBoundingClientRect().top, beside: Math.abs(sign.top + sign.height / 2 - name.top - name.height / 2) < 3 && name.left > sign.right && name.left - sign.right < 10 }; });
  for (const h of [190, 160]) { await put(h); const { first, beside } = await looks(); ok(first < 8, `${h} high: ${first} of nothing over the first control`); ok(beside, `${h} high: the sign beside the name`); }
  const a = await shadow('#a', (r) => { const s = [...r.querySelectorAll('.icon')].find((x) => x.checkVisibility() && x.getBoundingClientRect().width && !x.closest('button')).getBoundingClientRect(); return { x: s.x + s.width / 2, y: s.y + s.height / 2 }; }), c = await t.at('#c', '.name'); await t.drag(a, { x: c.r - 6, y: c.y }); await t.wait(60); eq(await t.run(() => [...document.querySelectorAll('pro-strip')].map((s) => s.id)), ['b', 'c', 'a']);
  await put(420); is((await looks()).beside, false, 'a high one has its head');
});
test('mixer: chosen faders move together, keep their distance past an end, and are one undo', async () => {
  await t.put(MIX(STRIP('a', 'value="0" selected') + STRIP('b', 'value="-6" selected') + STRIP('c', 'value="-10"'))); await history(); const f = await inner('#a', 'pro-fader'); await t.page.mouse.move(f.x, f.y); await t.page.mouse.down(); await t.page.mouse.move(f.x, f.y - 4); await t.page.mouse.move(f.x, f.y - 200, { steps: 5 }); eq(await values('a', 'b', 'c'), [6, 0, -10]); await t.page.mouse.move(f.x, f.y + 14, { steps: 5 }); const [a, b, c] = await values('a', 'b', 'c'); ok(a < 0); near(a - b, 6, 0.05); is(c, -10); await t.page.mouse.up(); is((await t.said('change')).length, 2); is((await t.run(() => window.h.here)), 1); await undo(); eq(await values('a', 'b', 'c'), [0, -6, -10]);
  await t.dragBy(await inner('#b', 'pro-fader'), 0, 400, { hold: true }); eq(await values('a', 'b'), [-54, -60]); await t.key('Escape'); await t.page.mouse.up(); eq(await values('a', 'b', 'c'), [0, -6, -10]);
});
test('mixer: a strip is carried by its top beside another, or onto it', async () => {
  await t.put(MIX(STRIP('a') + STRIP('b') + STRIP('c') + STRIP('z', 'kind="master"'))); await history(); const top = (i) => t.at(`#${i}`, '.top'), a = await top('a'), c = await top('c'); await t.drag(c, { x: a.l + 5, y: a.y }); eq(await t.get('#m', 'value'), ['c', 'a', 'b']); eq(await t.said('change'), [{ type: 'change', from: ['a', 'b', 'c'], to: ['c', 'a', 'b'] }]); await undo(); eq(await t.get('#m', 'value'), ['a', 'b', 'c']); eq(await t.run(() => [...document.querySelector('#m').children].map((x) => x.id)), ['a', 'b', 'c', 'z'], 'what is held stays at the end'); const end = await top('c'); await t.drag(end, { x: end.x + 12, y: end.y }); eq(await t.run(() => [...document.querySelector('#m').children].map((x) => x.id)), ['a', 'b', 'c', 'z'], 'and so it does where the last one is dropped on its own place'); is((await t.said('change')).length, 1); await t.drag(await top('c'), await top('a'), { hold: true }); is(await shadow('#m', (r) => r.querySelector('.join').hidden), false); await t.page.mouse.up(); eq(await t.said('join'), [{ type: 'join', strip: 'c', onto: 'a' }]); eq(await t.get('#m', 'value'), ['a', 'b', 'c']);
  await t.focus('#a'); await t.key('Alt+ArrowRight', 'Alt+ArrowRight'); await t.wait(600); eq(await t.get('#m', 'value'), ['b', 'c', 'a']); is((await t.said('change')).length, 2);
});
test('mixer: the master is held at the end only where two other strips are still seen whole beside it', async () => {
  const seen = () => t.run(() => { const m = document.querySelector('#m'), b = m.getBoundingClientRect(), whole = m.strips.filter((s) => { const r = s.getBoundingClientRect(); return [r.left + 2, r.right - 2].every((x) => x > b.left && x < b.right && document.elementFromPoint(x, r.top + 60)?.closest('pro-strip') === s); }).map((s) => s.id); return [whole, Math.round(b.right - document.querySelector('#z').getBoundingClientRect().right)]; });
  const mix = (width, more, n = 6) => t.put(`<div style="width:${width}px"><pro-mixer id="m">${'abcdef'.slice(0, n).split('').map((c) => STRIP(c, more)).join('')}${STRIP('z', `kind="master" ${more}`)}</pro-mixer></div>`).then(() => t.wait(80));
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await mix(390, 'wide'); eq((await seen())[0], ['a', 'b']);
  // It is the last in the row then, a key goes there, and the rings of the first strip and of the last have their room.
  const box = () => shadow('#m', (r) => { const b = r.querySelector('.mix').getBoundingClientRect(); return [b.left, b.right]; }); near((await t.at('#a')).l - (await box())[0], 2, 0.5); await t.run(() => document.querySelector('#f').focus()); await t.key('ArrowRight'); await t.wait(60); is(await t.run(() => document.activeElement.id), 'z'); eq((await seen())[0], ['f', 'z']);
  await shadow('#m', (r) => { r.querySelector('.mix').scrollLeft = 9999; }); near((await box())[1] - (await t.at('#z')).r, 2, 0.5); ok(await t.run(() => document.querySelector('#m').parentNode.scrollWidth <= 390), 'nothing around it scrolls');
  // Narrower strips leave it held, and so does a wide mixer, or one that has all its strips in sight.
  await mix(390, ''); eq(await seen(), [['a', 'b', 'z'], 0]); await mix(820, 'wide'); eq(await seen(), [['a', 'b', 'c', 'z'], 0]); await mix(390, 'wide', 1); eq((await seen())[0], ['a', 'z']);
  await t.run(() => { document.querySelector('#m').parentNode.style.width = '320px'; }); await t.wait(80); eq((await seen())[0], ['a']);
  await t.run(() => { document.documentElement.dataset.proSize = 'mouse'; }); await mix(390, 'wide'); eq((await seen())[0], ['a', 'b', 'z']); await mix(360, 'wide'); eq((await seen())[0], ['a', 'b']);
});
test('mixer: Tab goes through one strip, and the arrows go to the same control of the next', async () => {
  await t.put(`${MIX(STRIP('a') + STRIP('b') + STRIP('c'))}<button id="next">x</button>`); await t.key('Tab'); is(await t.focused(), 'pro-strip#a'); for (let i = 0; i < 5; i += 1) { await t.key('Tab'); if (await shadow('#a', (r) => r.activeElement?.dataset.k) === 'value') break; } await t.key('ArrowRight'); is(await t.focused(), 'pro-strip#b'); is(await shadow('#b', (r) => r.activeElement.dataset.k), 'value'); await t.key('ArrowUp'); ok((await values('b'))[0] > 0); is((await values('a'))[0], 0);
  let n = 0; while (await t.focused() !== 'button#next' && n < 12) { await t.key('Tab'); n += 1; if (await t.focused() !== 'button#next') is(await t.focused(), 'pro-strip#b'); } ok(n < 8, n);
});
test('mixer: a group folds to its own strip, and names choose several', async () => {
  await t.put(MIX(STRIP('a', 'group="g"') + STRIP('b', 'group="g"') + STRIP('g', 'kind="group"') + STRIP('c'))); await t.wait(60); await t.click('#m', '.groups button'); eq(await t.said('fold'), [{ type: 'fold', open: false, value: 'g' }]); await t.wait(40); eq(await t.run(() => ['a', 'b', 'g', 'c'].map((i) => document.querySelector(`#${i}`).getClientRects().length)), [0, 0, 1, 1]); await t.click('#m', '.groups button'); await t.wait(40); const n = await t.at('#a', '.name'), c = await t.at('#c', '.name'); await t.page.mouse.click(n.x, n.y); await t.page.keyboard.down('Shift'); await t.page.mouse.click(c.x, c.y); await t.page.keyboard.up('Shift'); eq((await t.said('choose')).at(-1), { type: 'choose', value: 'c', values: ['a', 'c'] });
});
test('mixer: the levels of 24 strips, sixty times a second, cost less than three thousandths', async () => {
  await t.put(MIX(Array.from({ length: 24 }, (_, i) => STRIP(`s${i}`)).join(''))); await t.wait(100); const ms = await t.run(async () => { const m = document.querySelector('#m'), all = []; for (let i = 0; i < 60; i += 1) { const by = {}; for (let k = 0; k < 24; k += 1) by[`s${k}`] = -30 + 20 * Math.sin(i / 5 + k); const t0 = performance.now(); m.setLevels(by); await Promise.resolve(); await Promise.resolve(); all.push(performance.now() - t0); await new Promise(requestAnimationFrame); } return all.sort((a, b) => a - b)[30]; }); ok(ms < 3, ms); eq(t.errors, []);
});
test('chain: an arrow pressed again and again with the pointer still moves the same device, and stays in focus', async () => {
  await t.put(CHAIN('a b c', 'id="A" label="Effects" moves').replaceAll('width="160"', 'width="200"')); await history(); const order = () => t.get('#A', 'value'), arrow = (id, by) => t.at(id, `.steps [data-by="${by}"]`), named = () => t.run(() => document.activeElement.shadowRoot.activeElement?.getAttribute('aria-label'));
  is(await t.style('#a', '.steps', 'opacity'), '0'); const p = await arrow('#a', 1); await t.page.mouse.move(p.x, p.y); is(await t.style('#a', '.steps', 'opacity'), '1'); await t.page.mouse.click(p.x, p.y); await t.page.mouse.click(p.x, p.y, { clickCount: 2 }); eq(await order(), ['b', 'c', 'a']); eq([await t.focused(), await named()], ['pro-device#a', 'Move A later']); is(await shadow('#a', (r) => r.querySelector('[data-by="1"]').getAttribute('aria-disabled')), 'true'); eq((await t.said('open', 'choose')).length, 0);
  await t.page.mouse.click(p.x, p.y); eq(await order(), ['b', 'c', 'a']); await t.wait(560); await undo(); if ((await order()).join('') !== 'abc') await undo(); eq(await order(), ['a', 'b', 'c']);
  const q = await arrow('#b', -1); await t.page.mouse.click(q.x, q.y); eq(await order(), ['b', 'a', 'c']); await t.page.mouse.move(q.x + 30, q.y); await t.page.mouse.click(q.x, q.y + 120); eq(await order(), ['b', 'a', 'c']);
  await t.run(() => document.querySelector('#c').shadowRoot.querySelector('.steps button').focus()); await t.key('Enter', 'Enter'); eq(await order(), ['c', 'b', 'a']); await t.set('#A', { moves: false }); await t.wait(20); is(await shadow('#a', (r) => r.querySelector('.steps').childElementCount), 0);
});
test('device: upright three knobs stand in a row, and a long name is cut in its middle with the whole as its tip', async () => {
  for (const size of ['mouse', 'finger']) { await t.put(`<div data-pro-size="${size}"><pro-device id="d" kind="Tape" look="upright">${KNOBS(3)}</pro-device></div>`); is(await t.run(() => new Set([...document.querySelectorAll('#d pro-knob')].map((k) => k.offsetTop)).size), 1, size); }
  await t.put('<pro-device id="d" kind="Harbour reverb, long and dark, take 2" style="width:240px"></pro-device>'); const b = () => shadow('#d', (r) => { const x = r.querySelector('.title b'); return [x.textContent, x.dataset.proTip ?? '']; }); const [text, tip] = await b(); ok(/^Harb.*….*take 2$/.test(text), text); is(tip, 'Harbour reverb, long and dark, take 2'); await t.run(() => { document.querySelector('#d').style.width = '500px'; }); await t.wait(60); eq(await b(), ['Harbour reverb, long and dark, take 2', '']);
});
test('strip: under a finger a device in it shows its name, and nothing hangs outside', async () => {
  for (const more of ['', 'wide']) { await t.put(`<div data-pro-size="finger">${STRIP('a', `${more} style="height:400px"`, '<pro-chain slot="inserts" down><pro-device id="d" kind="Compressor"></pro-device></pro-chain>')}</div>`); await t.wait(60); const s = await t.at('#a'), out = await shadow('#d', (r) => Math.max(...[...r.querySelectorAll('.head > *')].map((x) => x.getBoundingClientRect().right))), b = await t.at('#d', '.title b'); ok(out <= s.r, `${out} ${s.r}`); ok(b.w >= 50, b.w); is(await shadow('#d', (r) => r.querySelector('.more button').offsetWidth), 0, 'no button for the menu, which holding the name opens'); }
  await t.put(STRIP('a', 'wide style="height:300px"').replace('label="A"', 'label="Overhead microphone left"')); await t.wait(60); const n = await shadow('#a', (r) => [r.querySelector('.name span').textContent, r.querySelector('.name span').dataset.proTip]); ok(/^Over.+…left$/.test(n[0]), n[0]); is(n[1], 'Overhead microphone left');
  await t.put(STRIP('a', 'style="height:300px"').replace('label="A"', 'label="Harbour at 5 am, wide"')); await t.wait(60); const s = await shadow('#a', (r) => r.querySelector('.name span').textContent); ok(/^Har.*…wide$/.test(s), s);
});
test('mixer: after a strip is taken out the focus is on the one in its place', async () => {
  await t.put(MIX(['a', 'b', 'c'].map((x) => STRIP(x)).join('') + STRIP('m1', 'kind="master"'))); await t.focus('#b'); await t.run(() => document.querySelector('#b').remove()); await t.wait(40); is(await t.focused(), 'pro-strip#c'); await t.run(() => document.querySelector('#c').shadowRoot.querySelector('[data-k=muted]').focus()); await t.run(() => document.querySelector('#c').remove()); await t.wait(40); is(await t.focused(), 'pro-strip#m1'); await t.key('ArrowLeft'); is(await t.focused(), 'pro-strip#a');
  await t.put(`<button id="x">x</button>${MIX(STRIP('a') + STRIP('b'))}`); await t.focus('#b'); await t.focus('#x'); await t.run(() => document.querySelector('#b').remove()); await t.wait(40); is(await t.focused(), 'button#x');
});
test('mixer: as rows every strip is one line, with the same parts', async () => {
  await t.put(`<div style="width:360px">${MIX(STRIP('a', 'value="0"') + STRIP('b', 'value="-12"') + STRIP('z', 'kind="master"'), 'as-rows')}</div>`); await t.wait(60); const a = await t.at('#a'), b = await t.at('#b'); near(a.w, 360, 1); ok(a.h < 50, a.h); ok(b.t >= a.b); const x = await t.run(() => { const r = document.querySelector('#a').shadowRoot.querySelector('pro-fader').shadowRoot.querySelector('.cap').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await t.dragBy(x, -30, 0); ok((await values('a'))[0] < -1); is((await t.said('change'))[0].prop, 'value'); is(await t.run(() => document.documentElement.scrollWidth <= innerWidth), true);
});

const LFO = '<pro-lfo id="l" label="LFO 1" rate="1" depth="80"></pro-lfo>', lfo = () => t.get('#l', 'value');
test('lfo: along changes only the rate, up and down only the depth, each in one change', async () => {
  await t.put(LFO); await history(); const p = await t.at('#l', '.box'), from = await lfo(); await t.dragBy({ x: p.x + 20, y: p.y }, 60, 3); let to = await lfo(); ok(to.rate > 5, to.rate); is(to.depth, 80); eq((await t.said('change')).map(({ from: f, prop }) => ({ f, prop })), [{ f: { rate: 1 }, prop: 'rate' }]); await undo(); eq(await lfo(), from);
  await t.dragBy({ x: p.x + 20, y: p.y }, 0, 30); to = await lfo(); near(to.depth, 50, 1); is(to.rate, 1); await t.dragBy({ x: p.x + 20, y: p.y }, 0, 20, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); near((await lfo()).depth, 50, 1); await t.double('#l', '.box'); is((await lfo()).depth, 80);
});
test('lfo: the dot at the edge is the phase, by hand and by keys', async () => {
  await t.put(LFO); const h = await t.at('#l', '.h'); await t.dragBy(h, 30, 0); const { phase, rate } = await lfo(); ok(phase > 0 && phase % 15 === 0, phase); is(rate, 1); await t.key('ArrowRight', 'ArrowRight'); await t.wait(600); is((await lfo()).phase, phase + 30); is((await t.said('change')).length, 2);
});
test('lfo: a rate in beats, and back to its own', async () => {
  await t.put(LFO); near(await t.run(() => ui.beatsOf('1/8T')), 1 / 3, 1e-6); is(await t.run(() => ui.beatsOf('1/4D')), 1.5); await t.click('#l', '[data-k=sync]'); eq((await change()).at(-1), { from: { sync: '' }, to: { sync: '1/4' } }); await t.wait(40); is(await shadow('#l', (r) => r.querySelector('[data-k=rate]').text), '1/4'); is(await t.get('#l', 'hz'), 2); await t.dragBy(await t.run(() => { const r = document.querySelector('#l').shadowRoot.querySelector('[data-k=rate]').shadowRoot.querySelector('.dial').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }), 0, -20); ok((await lfo()).sync !== '1/4'); is((await lfo()).rate, 1); is((await t.said('change')).length, 2); await t.click('#l', '[data-k=sync]'); is((await lfo()).sync, '');
});
test('lfo: its shape is chosen or drawn', async () => {
  await t.put(LFO); eq(await t.run(() => [ui.wave('sine', 0.25), ui.wave('square', 0.75), ui.wave('triangle', 0.5), ui.wave('ramp', 0.25), ui.wave('custom', 0.25, '0,0 .5,1 1,0')].map((v) => Math.round(v * 1e6) / 1e6)), [1, -1, 0, 0.5, 0]); await t.set('#l', { shape: 'custom' }); await t.wait(40); await t.double('#l', 'pro-curve'); const [c] = await t.said('change'); is(c.prop, 'points'); is((await lfo()).points.split(' ').length, 4);
});
test('lfo: every shape is inside its box and can be pressed, however narrow it stands, with a mouse and with a finger', async () => {
  for (const size of ['mouse', 'finger']) for (const w of [212, 180, 170, 142, 120]) {
    await t.put(`<div data-pro-size="${size}" style="width:${w}px;padding:20px">${LFO}</div>`); await t.wait(60); const all = await t.run(() => { const l = document.querySelector('#l'), r = l.getBoundingClientRect(), s = l.shadowRoot.querySelector('pro-segment'), o = s.shadowRoot.querySelector('.set').getBoundingClientRect(); return [...s.shadowRoot.querySelectorAll('[role=radio]')].map((b) => { const q = b.getBoundingClientRect(); return { name: b.value, x: q.x + q.width / 2, y: q.y + q.height / 2, in: q.left >= r.left - 0.5 && q.right <= r.right + 0.5 && q.top >= o.top - 0.5 && q.bottom <= o.bottom + 0.5 }; }); });
    is(all.length, 7); eq(all.filter((b) => !b.in).map((b) => b.name), [], `${size}, ${w} wide: these stick out`); is(new Set(all.map((b) => Math.round(b.y))).size === 1, size === 'mouse' && w >= 170, `${size}, ${w} wide: one line as long as there is room for it`);
    for (const b of all.reverse()) { await t.page.mouse.click(b.x, b.y); is((await lfo()).shape, b.name, `${size}, ${w} wide`); }
  }
});
test('lfo: the numbers of Rate and Depth stand apart, and Sync is read whole and pressed, however narrow it stands', async () => {
  for (const [size, all] of [['mouse', [212, 150, 140, 130, 124, 110, 100]], ['finger', [212, 180, 150, 140, 110]]]) for (const w of all) {
    await t.put(`<div data-pro-size="${size}" style="width:${w}px;padding:20px"><pro-lfo id="l" label="LFO 1" rate="12.35" depth="100"></pro-lfo></div>`); await t.wait(60);
    const [rate, depth] = await shadow('#l', (r) => ['rate', 'depth'].map((k) => { const n = document.createRange(); n.selectNodeContents(r.querySelector(`[data-k=${k}]`).shadowRoot.querySelector('.number')); const q = n.getBoundingClientRect(); return [q.left, q.right]; })); ok(depth[0] - rate[1] >= 3, `${size}, ${w} wide: ${(depth[0] - rate[1]).toFixed(1)} between them`);
    const { word, room } = await shadow('#l', (r) => { const b = r.querySelector('[data-k=sync]'), n = document.createRange(); n.selectNodeContents(b); return { word: n.getBoundingClientRect().right, room: b.shadowRoot.querySelector('.w').getBoundingClientRect().right }; }); ok(word <= room + 0.6, `${size}, ${w} wide: Sync is cut by ${(word - room).toFixed(1)}`);
    await t.click('#l', '[data-k=sync]'); is((await lfo()).sync, '1/4', `${size}, ${w} wide`);
  }
});
test('lfo: it runs with the frames, and rests out of sight', async () => {
  await t.put(`${LFO.replace('rate="1"', 'rate="2" runs')}<div style="height:3000px"></div>`); await t.wait(150); const at = () => t.get('#l', 'now'); const a = await at(); await t.wait(80); ok(await at() !== a); await t.run(() => scrollTo(0, 2500)); await t.wait(150); const b = await at(); await t.wait(120); is(await at(), b); await t.set('#l', { runs: false }); is((await t.said('change', 'input')).length, 0);
});

const MOD = '<pro-mod id="m" value="lfo1" label="LFO 1"></pro-mod><div style="padding:40px;display:flex;gap:40px"><pro-knob id="k" name="cutoff" label="Cutoff" value="50"></pro-knob><pro-slider id="s" name="mix" label="Mix" value="50" style="width:240px"></pro-slider><pro-knob id="off" name="no" label="No" disabled></pro-knob></div><button id="next">x</button>';
const links = () => t.get('#m', 'links'), plug = () => t.at('#m', '.plug');
test('mod: its plug is pulled onto a knob, and up and down there is how far', async () => {
  await t.put(MOD); await history(); const p = await plug(), k = await t.at('#k', '.dial'); await t.drag(p, k, { hold: true }); eq(await t.run(() => ['k', 's', 'off'].map((i) => document.querySelector(`#${i}`).dataset.proDrop ?? null)), ['over', 'can', null]); await t.wait(200); await t.page.mouse.move(k.x + 4, k.y - 21); await t.page.mouse.up(); const [c] = await t.said('connect'); is(c.source, 'lfo1'); is(c.target, 'cutoff'); near(c.depth, 50, 1); eq(await links(), [{ target: 'cutoff', depth: c.depth }]); is(await t.get('#k', 'value'), 50); eq(await t.run(() => [...document.querySelectorAll('[data-pro-drop]')].length), 0); await undo(); eq(await links(), []);
  await t.drag(await plug(), k, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); await t.drag(await plug(), { x: 500, y: 500 }); is((await t.said('connect')).length, 1);
});
test('mod: a press on the plug and one on a knob say the same, by hand and by keys', async () => {
  await t.put(MOD); await t.click('#m', '.plug'); is(await shadow('#m', (r) => r.querySelector('.plug').getAttribute('aria-pressed')), 'true'); await t.click('#k', '.dial'); eq(await t.said('connect'), [{ type: 'connect', source: 'lfo1', target: 'cutoff', depth: 25 }]); is(await t.get('#k', 'value'), 50); is((await t.said('grab')).length, 0);
  await t.run(() => { window.said = []; }); await t.focus('#next'); await t.run(() => document.querySelector('#m').shadowRoot.querySelector('.plug').focus()); await t.key('Enter', 'Tab', 'Tab', 'Enter'); eq(await t.said('connect'), [{ type: 'connect', source: 'lfo1', target: 'mix', depth: 25 }]);
  await t.click('#m', '.plug'); await t.key('Escape'); is(await shadow('#m', (r) => r.querySelector('.plug').getAttribute('aria-pressed')), 'false'); await t.click('#k', '.dial'); is((await t.said('connect')).length, 1);
});
test('mod: the list of what it moves changes how far, unties, and is undone', async () => {
  await t.put(MOD); await history(); await t.set('#m', { links: [{ target: 'cutoff', depth: 40 }, { target: 'mix', depth: -20 }] }); await t.wait(40); await t.click('#m', '.name'); const track = await t.run(() => { const s = document.querySelector('#m').shadowRoot.querySelector('.links pro-slider').shadowRoot.querySelector('.thumb:not(.first)').getBoundingClientRect(); return { x: s.x + s.width / 2, y: s.y + s.height / 2 }; }); await t.dragBy(track, 10, 0); ok((await links())[0].depth > 45); is((await t.said('change')).length, 1); ok((await t.said('depth')).length > 0); await undo(); is((await links())[0].depth, 40); await shadow('#m', (r) => r.querySelector('.links .link:last-child button').click()); eq(await links(), [{ target: 'cutoff', depth: 40 }]); eq(await t.said('disconnect'), [{ type: 'disconnect', source: 'lfo1', target: 'mix' }]); await undo(); is((await links()).length, 2);
});
test('mod: pointing at one lights the other, and ⌘ on the ring turns how far', async () => {
  await t.put(MOD); await t.set('#m', { links: [{ target: 'cutoff', depth: 40 }] }); await t.wait(40); const k = await t.at('#k', '.dial'); await t.page.mouse.move(k.x, k.y); is(await t.run(() => document.querySelector('#m').hasAttribute('data-lit')), true); await t.page.mouse.move(5, 600); is(await t.run(() => document.querySelector('#m').hasAttribute('data-lit')), false); const m = await t.at('#m', '.name'); await t.page.mouse.move(m.x, m.y); is(await t.run(() => document.querySelectorAll('[popover]:popover-open svg').length), 1);
  await t.dragBy({ x: k.x + k.w / 2 - 2, y: k.y }, 0, -20, { keys: ['Control'] }); near((await links())[0].depth, 60, 5); is(await t.get('#k', 'value'), 50); is((await t.said('change')).length, 1); await t.dragBy({ x: k.x, y: k.y }, 0, -20); ok(await t.get('#k', 'value') > 50);
});

const MAP = '<div id="app" style="padding:40px;display:flex;gap:40px"><pro-knob id="k" name="cutoff" label="Cutoff" value="50"></pro-knob><pro-knob id="r" name="res" label="Resonance" value="20"></pro-knob><pro-button id="b" name="freeze">Freeze</pro-button><pro-knob id="x" label="No name"></pro-knob></div><button id="tab">Tab</button><pro-map id="m" for="#app" on></pro-map>';
const boxes = () => shadow('#m', (r) => [...r.querySelectorAll('.box:not([hidden])')].map((b) => [b.value, b.textContent])), bound = () => t.get('#m', 'bindings');
test('map: what is under a box does not move by a press, and with ⇧ it does', async () => {
  await t.put(MAP); const k = await t.at('#k', '.dial'); eq(await boxes(), [['cutoff', ''], ['res', ''], ['freeze', '']]); await t.dragBy(k, 0, -40); is(await t.get('#k', 'value'), 50); eq(await t.order(), []); await t.page.mouse.move(k.x, k.y); await t.page.mouse.wheel(0, -50); is(await t.get('#k', 'value'), 50);
  await t.dragBy(k, 0, -40, { keys: ['Shift'] }); ok(await t.get('#k', 'value') > 50); is((await t.said('change')).length, 1); await t.run(() => { window.clicks = 0; document.querySelector('#tab').onclick = () => { window.clicks += 1; }; document.querySelector('#b').addEventListener('press', () => { window.clicks += 10; }); }); await t.click('#tab'); await t.click('#b'); is(await t.run(() => window.clicks), 1);
});
test('map: a press waits, the answer of the app is its tag, and it is told once', async () => {
  await t.put(MAP); await history(); await t.click('#k', '.dial'); eq(await t.said(), [{ type: 'learn', name: 'cutoff' }]); is(await t.get('#m', 'waiting'), 'cutoff'); await t.wait(30); is(await shadow('#m', (r) => r.querySelector('.ask').textContent), 'Turn a knob or press a key'); eq((await boxes())[0], ['cutoff', '…']); await t.run(() => { const m = document.querySelector('#m'); m.bind(m.waiting, 'CC 21'); m.bind('cutoff', 'CC 21'); }); await t.wait(30);
  eq(await t.said('map'), [{ type: 'map', name: 'cutoff', source: 'CC 21', was: null }]); is(await t.get('#m', 'waiting'), null); eq((await boxes())[0], ['cutoff', 'CC 21']); await undo(); eq(await bound(), []); eq((await boxes())[0], ['cutoff', '']);
});
test('map: a source that is used already is asked about', async () => {
  await t.put(MAP); await t.set('#m', { bindings: [{ name: 'cutoff', source: 'CC 21', min: 10 }] }); await t.click('#r', '.dial'); is(await t.run(() => document.querySelector('#m').bind('res', 'CC 21')), false); await t.wait(40); is(await shadow('#m', (r) => r.querySelector('.ask span').textContent), 'CC 21 already moves Cutoff.'); is(await shadow('#m', (r) => r.querySelectorAll('.box.at').length), 2); await t.key('Escape'); is(await t.get('#m', 'waiting'), 'res'); eq((await bound()).length, 1);
  await t.run(() => document.querySelector('#m').bind('res', 'CC 21')); await t.wait(40); await t.key('Enter'); eq((await bound()).map((b) => b.name), ['cutoff', 'res']); await t.click('#b'); await t.run(() => document.querySelector('#m').bind('freeze', 'CC 21')); await t.wait(40); await t.key('Tab', 'Enter'); eq(await bound(), [{ name: 'freeze', source: 'CC 21' }]);
});
test('map: ⌫ takes it off, which is undone; Escape stops waiting, and then leaves', async () => {
  await t.put(MAP); await history(); await t.set('#m', { bindings: [{ name: 'cutoff', source: 'CC 21' }] }); await t.click('#k', '.dial'); await t.key('Delete'); eq(await bound(), []); eq(await t.said('unmap'), [{ type: 'unmap', name: 'cutoff', source: 'CC 21' }]); await undo(); is((await bound()).length, 1); await t.click('#r', '.dial'); await t.key('Escape'); is(await t.get('#m', 'waiting'), null); is(await t.get('#m', 'on'), true); eq(await t.said('mapping'), []); await t.key('Escape'); is(await t.get('#m', 'on'), false); eq(await t.said('mapping'), [{ type: 'mapping', on: false }]); await t.wait(30); is(await shadow('#m', (r) => r.querySelector('.layer').matches(':popover-open')), false); await t.dragBy(await t.at('#k', '.dial'), 0, -40); ok(await t.get('#k', 'value') > 50);
});
test('map: a key is learned by the element itself, and the arrows go to the nearest box', async () => {
  await t.put(MAP.replace(' on>', ' on kind="key">')); await t.click('#k', '.dial'); await t.key('Shift+K'); eq(await bound(), [{ name: 'cutoff', source: 'shift+k' }]); await t.key('ArrowRight', 'Enter'); is(await t.get('#m', 'waiting'), 'res'); await t.key('ArrowUp'); eq((await bound())[1], { name: 'res', source: 'arrowup' }); await t.click('#r', '.dial'); await t.wait(30); await shadow('#m', (r) => r.querySelector('.ask button').click()); eq((await bound()).map((b) => b.name), ['cutoff']);
});
test('map: the boxes stay on their controls while a panel scrolls, and go with what is hidden', async () => {
  await t.put(`<div id="p" style="height:120px;overflow:auto;width:300px"><div style="height:80px"></div>${[1, 2, 3, 4].map((i) => `<pro-slider id="s${i}" name="s${i}" label="S${i}" style="margin-bottom:10px"></pro-slider>`).join('')}</div><pro-map id="m" on></pro-map>`); const places = () => t.run(() => new Promise((done) => { document.querySelector('#p').scrollTop += 30; requestAnimationFrame(() => setTimeout(() => done([...document.querySelector('#m').shadowRoot.querySelectorAll('.box:not([hidden])')].map((b) => { const c = document.getElementById(b.value).getBoundingClientRect(), r = b.getBoundingClientRect(); return Math.abs(c.y + c.height / 2 - r.y - r.height / 2); })))); }));
  is((await boxes()).length, 2); for (let i = 0; i < 3; i += 1) { const off = await places(); ok(off.length > 1 && off.every((d) => d < 1), off.join()); } await t.run(() => { document.querySelector('#s4').hidden = true; }); await t.wait(60); ok(!(await boxes()).some(([n]) => n === 's4'));
});
test('map: a knob of the hardware waits until it comes by, and moves through the curve between least and most', async () => {
  await t.put(MAP); await t.set('#m', { on: false }); const to = (...a) => t.run((x) => document.querySelector('#m').setByPosition(...x), a); is(await to('cutoff', 0.1, { takeover: true }), false); is(await t.get('#k', 'value'), 50); is(await shadow('#m', (r) => r.querySelectorAll('.ghost').length), 1); await to('cutoff', 0.4, { takeover: true }); is(await t.get('#k', 'value'), 50); is(await to('cutoff', 0.55, { takeover: true }), true); is(await t.get('#k', 'value'), 55); await to('cutoff', 0.8, { takeover: true }); is(await t.get('#k', 'value'), 80); is((await t.said('change')).length, 0); is((await t.said('input')).length, 2); is(await shadow('#m', (r) => r.querySelectorAll('.ghosts:popover-open').length), 0);
  await t.set('#k', { value: 20 }); is(await to('cutoff', 0.82, { takeover: true }), false); await t.set('#m', { bindings: [{ name: 'res', source: 'CC 1', min: 80, max: 40 }] }); await to('res', 0); is(await t.get('#r', 'value'), 80); await to('res', 0.5); is(await t.get('#r', 'value'), 60); await t.run(() => { window.n = 0; document.querySelector('#b').addEventListener('click', () => { window.n += 1; }); }); for (const p of [1, 1, 0, 1]) await to('freeze', p); is(await t.run(() => window.n), 2);
});
test('map: its list has the least and the most, and goes to the control', async () => {
  await t.put(`${MAP.replace(' on>', ' list style="width:500px">')}<pro-mixer style="width:200px"><pro-strip id="drums" label="Drums"></pro-strip></pro-mixer>`); await history(); await t.set('#m', { for: '', bindings: [{ name: 'cutoff', source: 'CC 21' }, { name: 'drums.value', source: 'CC 7' }, { name: 'gone', source: 'CC 9' }] }); await t.wait(40); eq(await shadow('#m', (r) => [...r.querySelectorAll('.go')].map((b) => b.textContent)), ['Cutoff', 'Drums, Level', 'gone']); await shadow('#m', (r) => { const f = r.querySelector('pro-field'); f.change(20); }); is((await bound())[0].min, 20); is((await t.said('change')).length, 1); await undo(); is((await bound())[0].min, undefined); await shadow('#m', (r) => r.querySelector('.x').click()); eq((await bound()).map((b) => b.name), ['drums.value', 'gone']);
});

const STEPS = '<pro-cells id="c" label="Drums" names="Kick,Snare,Hat,Clap" style="width:600px"></pro-cells>', vals = () => t.get('#c', 'values');
const cell = (r, c) => t.run(([row, col]) => { const el = document.querySelector('#c'), b = el.shadowRoot.querySelector('.field').getBoundingClientRect(), { cw, rh } = el.size, isN = el.isNotes; return { x: b.x + (col + (isN ? 0 : 0.5)) * cw, y: b.y + ((isN ? el.high - row : row) + 0.5) * rh }; }, [r, c]);
test('cells: one stroke puts on all it passes, with no gap, as one change', async () => {
  await t.put(STEPS); await history(); const a = await cell(0, 0), b = await cell(0, 7); await t.page.mouse.move(a.x, a.y); await t.page.mouse.down(); await t.page.mouse.move(a.x + 5, a.y); await t.page.mouse.move(b.x, b.y); await t.page.mouse.up(); is(await vals(), [0, 1, 2, 3, 4, 5, 6, 7].map((c) => `0:${c}:0.8`).join(' ')); eq((await t.said('change')).map((s) => s.from), ['']); is((await t.said('hear')).length, 1); await undo(); is(await vals(), ''); await t.drag(await cell(0, 1), await cell(3, 4)); eq([...new Set((await vals()).split(' ').map((s) => s[0]))], ['0', '1', '2', '3']); eq((await t.said('hear')).map((s) => s.row), [0, 0, 1, 2, 3]);
});
test('cells: a stroke that starts on a lit step takes off, and Escape puts all back', async () => {
  await t.put(STEPS); await t.set('#c', { values: '0:0 0:1:.5 0:2 1:1:.5' }); await t.drag(await cell(0, 0), await cell(0, 3)); is(await vals(), '1:1:0.5'); await t.click('#c', '.field'); await t.set('#c', { values: '0:0' }); await t.drag(await cell(1, 0), await cell(1, 6), { hold: true }); ok((await vals()).split(' ').length > 5); await t.key('Escape'); await t.page.mouse.up(); is(await vals(), '0:0'); await t.wait(500); const p = await cell(0, 0); await t.page.mouse.click(p.x, p.y); is(await vals(), ''); await t.page.mouse.click(p.x, p.y); is(await vals(), '0:0:0.8');
});
test('cells: up and down on a lit step is how loud, ⇧ fine', async () => {
  await t.put(STEPS); await t.set('#c', { values: '2:4:.5' }); await t.dragBy(await cell(2, 4), 0, -30); near(Number((await vals()).split(':')[2]), 0.8, 0.07); is((await t.said('change')).length, 1); const was = Number((await vals()).split(':')[2]); await t.dragBy(await cell(2, 4), 0, 50, { keys: ['Shift'] }); near(Number((await vals()).split(':')[2]), was - 0.05, 0.04); const p = await cell(0, 0); await t.page.mouse.click(p.x, p.y); is((await vals()).split(' ')[0].split(':')[2], (await vals()).split(' ')[1].split(':')[2]);
});
test('cells: the arrows walk the steps, Space and Enter work them', async () => {
  await t.put(`${STEPS}<input>`); await history(); await shadow('#c', (r) => r.querySelector('.field').focus()); const says = () => shadow('#c', (r) => r.querySelector('#cell').textContent); await t.key('ArrowDown', 'ArrowRight', 'ArrowRight', 'Space'); is(await vals(), '1:2:0.8'); is(await says(), 'Snare, step 3, on, 80 percent'); await t.key('Alt+ArrowUp', 'Alt+ArrowUp', 'Alt+ArrowDown'); is(await vals(), '1:2:0.9'); await t.wait(600); is((await t.said('change')).length, 2); await undo(); is(await vals(), '1:2:0.8'); await t.key('Enter'); is(await vals(), ''); await t.key('Tab'); ok(await t.focused() !== 'pro-cells#c');
});
test('cells: a shorter row takes nothing past its end, and the lit column costs no drawing', async () => {
  await t.put(STEPS); await t.run(() => { document.querySelector('#c').lengths = [4]; }); await t.drag(await cell(0, 2), await cell(0, 9)); is(await vals(), '0:2:0.8 0:3:0.8'); const n = await t.run(async () => { const c = document.querySelector('#c'); let k = 0; const draw = c.draw.bind(c), paint = c.paint.bind(c); c.draw = () => { k += 1; draw(); }; c.paint = (...a) => { k += 1; paint(...a); }; await new Promise((r) => setTimeout(r, 60)); k = 0; for (let i = 0; i < 16; i += 1) { c.now = i; await new Promise(requestAnimationFrame); } return k; }); is(n, 0); const at = await t.run(() => { const s = document.querySelector('#c').shadowRoot, a = s.querySelector('.now').getBoundingClientRect(), f = s.querySelector('.field').getBoundingClientRect(); return (a.x - f.x) / a.width; }); near(at, 15, 0.05);
});
test('cells: the strengths under it are painted across, and off says why', async () => {
  await t.put(STEPS.replace('>', ' show-velocity>')); await t.set('#c', { values: '0:0:.2 0:1:.2 0:2:.2 0:8:.2' }); await t.wait(40); const s = await t.at('#c', '.strip'), a = await cell(0, 0), b = await cell(0, 3); await t.drag({ x: a.x, y: s.t + 6 }, { x: b.x, y: s.b - 24 }); const v = (await vals()).split(' ').map((x) => Number(x.split(':')[2])); ok(v[0] > 0.7 && v[1] < v[0] && v[2] < v[1] && v[3] === 0.2, v.join()); is((await t.said('change')).length, 1); await t.set('#c', { disabled: true, why: 'No kit' }); await t.wait(30); await t.click('#c', '.field'); eq(await t.said('refused'), [{ type: 'refused', why: 'No kit' }]); is((await t.said('change')).length, 1);
});

test('cells: steps that all fit leave a turn of the wheel sideways to what is around them, from the first and after another size, and steps that do not keep it', async () => {
  await t.put(`<div id="around" style="width:500px;overflow:auto"><div id="room" style="width:900px">${STEPS.replace('width:600px', 'width:100%')}</div></div>`); await t.wait(80);
  const turns = async (fits) => { const p = await t.at('#around'); await t.run(() => { document.querySelector('#around').scrollLeft = 0; document.querySelector('#c').scroll.scrollLeft = 1e6; }); await t.page.mouse.move(p.x + 40, p.y); await t.page.mouse.wheel(80, 0); let on = false; for (let i = 0; i < (fits ? 60 : 6) && !on; i += 1) { await t.wait(50); on = await t.run(() => document.querySelector('#around').scrollLeft > 20); } return on; };
  is(await turns(true), true, 'as it came'); for (const [size, wide] of [['finger', 900], ['mouse', 640], ['mouse', 820], ['finger', 640], ['mouse', 900]]) { await t.run(([s, w]) => { document.documentElement.dataset.proSize = s; document.querySelector('#room').style.width = `${w}px`; }, [size, wide]); await t.wait(80); is(await turns(true), true, `${size}, ${wide} wide`); }
  await t.set('#c', { zoomX: 120 }); await t.wait(80); is(await turns(false), false, 'zoomed in');
});

const ROLL = '<pro-cells id="c" mode="notes" length="8" low="55" high="72" zoom-x="60" zoom-y="14" style="width:600px;height:320px"></pro-cells>', notes = async () => (await t.get('#c', 'notes')).map((n) => [n.start, n.length, n.pitch]);
test('cells: a note is drawn, sized, moved, copied and taken out by hand', async () => {
  await t.put(ROLL); await history(); let p = await cell(60, 1.1); await t.dragBy({ x: p.x, y: p.y }, 45, 0); eq(await notes(), [[1, 1, 60]]); eq(await t.said('hear'), [{ type: 'hear', pitch: 60, velocity: 0.8 }]); is((await t.said('change')).length, 1); p = await cell(60, 1.95); await t.dragBy(p, 30, 0); eq(await notes(), [[1, 1.5, 60]]); await undo(); eq(await notes(), [[1, 1, 60]]);
  p = await cell(60, 1.5); await t.dragBy(p, 60, -28); eq(await notes(), [[2, 1, 62]]); is((await t.said('hear')).at(-1).pitch, 62); p = await cell(62, 2.4); await t.dragBy(p, 120, 0, { keys: ['Alt'] }); eq(await notes(), [[2, 1, 62], [4, 1, 62]]); await undo(); eq(await notes(), [[2, 1, 62]]); p = await cell(62, 2.4); await t.dragBy(p, 60, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await notes(), [[2, 1, 62]]); await t.wait(500); await t.page.mouse.dblclick(p.x, p.y); eq(await notes(), []); await undo(); eq(await notes(), [[2, 1, 62]]);
});
test('cells: ⌘ lands off the grid, and a scale holds the pitch', async () => {
  await t.put(ROLL); await t.set('#c', { notes: [{ start: 1, length: 1, pitch: 60 }] }); await t.dragBy(await cell(60, 1.4), 20, 0, { keys: ['Control'] }); const [[start]] = await notes(); near(start, 1 + 20 / 60, 0.03); ok(start % 0.25 > 0.01); await t.set('#c', { scale: 'minor', root: 9 }); await t.wait(30); await t.dragBy(await cell(60, start + 0.4), 0, -14); eq((await notes())[0][2], 62); const p = await cell(61, 5.1); await t.page.mouse.click(p.x, p.y); ok([60, 62].includes((await notes())[1][2]));
});
test('cells: notes by keys alone', async () => {
  await t.put(ROLL); await history(); await shadow('#c', (r) => r.querySelector('.field').focus()); await t.key('Enter', 'Alt+ArrowUp', 'Alt+ArrowRight', 'Alt+ArrowRight', 'Alt+Shift+ArrowRight'); const [n] = await notes(); is(n[0], 0.5); is(n[1], 0.5); await t.key('Control+c', 'Control+v'); eq((await notes()).map((x) => x[0]), [0.5, 1]); await t.key('Control+d'); eq((await notes()).map((x) => x[0]), [0.5, 1, 1.5]); await t.key('ArrowLeft', 'Delete'); eq((await notes()).map((x) => x[0]), [0.5, 1.5]); await t.key('Control+a'); is((await t.get('#c', 'chosen')).length, 2); await t.key('Delete'); eq(await notes(), []); await undo(); is((await notes()).length, 2); ok((await shadow('#c', (r) => r.querySelector('#cell').textContent)).length > 3);
});
test('cells: a box chooses, and what is chosen moves together', async () => {
  await t.put(ROLL.replace('mode', 'tool="select" mode')); await t.set('#c', { notes: [{ start: 1, length: 1, pitch: 60 }, { start: 2, length: 1, pitch: 64 }, { start: 5, length: 1, pitch: 60 }] }); await t.drag(await cell(66, 0.5), await cell(59, 3.5)); is((await t.get('#c', 'chosen')).length, 2); is((await t.said('choose')).at(-1).values.length, 2); is((await t.said('change')).length, 0); await t.dragBy(await cell(60, 1.4), 60, 0); eq((await notes()).map((n) => n[0]), [2, 3, 5]); await t.dragBy(await cell(60, 2.4), -400, 0); eq((await notes()).map((n) => n[0]), [0, 1, 5]); await t.set('#c', { tool: 'erase' }); await t.drag(await cell(60, 0.2), await cell(60, 5.5)); eq((await notes()).map((n) => n[2]), [64]);
});
test('cells: ⌘ and the wheel zoom about the pointer', async () => {
  await t.put(ROLL.replace('length="8"', 'length="64"')); await t.run(() => { document.querySelector('#c').scroll.scrollLeft = 600; }); await t.wait(40); const beat = (x) => t.run((px) => { const c = document.querySelector('#c'); return c.spot({ x: px, y: 0 }).x / c.size.cw; }, x), p = await t.at('#c', '.scroll'), was = await beat(p.x); await t.page.mouse.move(p.x, p.y); await t.page.keyboard.down('Control'); await t.page.mouse.wheel(0, -100); await t.page.keyboard.up('Control'); await t.wait(40); ok(await t.get('#c', 'zoomX') > 70); near(await beat(p.x), was, 0.05); ok((await t.said('zoom')).length > 0);
});
test('cells: 128 rows of 64 bars scroll at the pace of the screen', async () => {
  await t.put('<pro-cells id="c" mode="notes" length="256" low="0" high="127" style="width:800px;height:500px"></pro-cells>'); const ms = await t.run(async () => { const c = document.querySelector('#c'); c.notes = Array.from({ length: 3000 }, (_, i) => ({ start: (i * 0.37) % 250, length: 0.5, pitch: (i * 7) % 128, velocity: 0.5 })); await new Promise((r) => setTimeout(r, 200)); const s = c.scroll; let took = 0; const paint = c.paint.bind(c); c.paint = (...a) => { const t0 = performance.now(); paint(...a); took = Math.max(took, performance.now() - t0); }; for (let i = 0; i < 40; i += 1) { s.scrollLeft += 60; s.scrollTop += 20; await new Promise(requestAnimationFrame); } return took; }); ok(ms < 12, `${ms} ms`);
});
test('cells: a finger scrolls, a tap puts on, and held still it paints', async () => {
  const send = await finger(); await t.put(STEPS); const p = await cell(1, 3); await t.page.touchscreen.tap(p.x, p.y); is(await vals(), '1:3:0.8'); await t.page.touchscreen.tap(p.x, p.y); is(await vals(), ''); const a = await cell(2, 1), b = await cell(2, 5), along = async () => { for (let i = 1; i <= 5; i += 1) { await send('Move', [a.x + (b.x - a.x) * i / 5, a.y]); await t.wait(20); } await send('End'); };
  await send('Start', [a.x, a.y]); await along(); is(await vals(), ''); await t.wait(100); await send('Start', [a.x, a.y]); await t.wait(500); await along(); is((await vals()).split(' ').length, 5);
});

// How wide and high a part is taken hold of, from its middle: what is drawn, and its reach.
const reach = (sel, part) => t.run(([s, p]) => {
  const el = document.querySelector(s), it = p ? el.shadowRoot.querySelector(p) : el; it.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const deep = (x, y) => { let n = document.elementFromPoint(x, y); while (n?.shadowRoot) { const m = n.shadowRoot.elementFromPoint(x, y); if (!m || m === n) break; n = m; } return n; };
  const r = it.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, go = (dx, dy) => { let n = 0; while (n < 90 && it.contains(deep(x + dx * n / 2, y + dy * n / 2))) n += 1; return n / 2; };
  return { w: go(1, 0) + go(-1, 0), h: go(0, 1) + go(0, -1) };
}, [sel, part]);
// A finger that goes over the page and rests before it is lifted, so that the page does not go on by itself.
const swipe = async (send, x, y, dy = -160, dx = 0) => { await send('Start', [x, y]); for (let i = 1; i <= 8; i += 1) await send('Move', [x + dx * i / 8, y + dy * i / 8]); await t.wait(150); await send('Move', [x + dx, y + dy + Math.sign(dy)]); await t.wait(60); await send('End'); await t.wait(80); };
// Where Tab stops, from before the first to after the last, by the innermost thing that has the focus.
const stops = async (n = 40) => {
  await t.run(() => { document.activeElement?.blur(); for (const [id, where] of [['first', 'prepend'], ['last', 'append']]) if (!document.querySelector(`#${id}`)) document.querySelector('#at')[where](Object.assign(document.createElement('button'), { id, textContent: id })); document.querySelector('#first').focus(); });
  const all = [];
  for (let i = 0; i < n; i += 1) { await t.key('Tab'); const at = await t.run(() => { let a = document.activeElement; const p = []; while (a) { p.push(`${a.localName}${a.id ? `#${a.id}` : ''}${a.dataset?.k ? `.${a.dataset.k}` : a.className ? `.${String(a.className).split(' ')[0]}` : ''}`); a = a.shadowRoot?.activeElement; } return p; }); if (at[0] === 'button#last') return all; all.push(at.at(-1)); }
  return all;
};

test('chain: off, nothing of its devices is changed by a press or a key, and each says why', async () => {
  await t.put(CHAIN('a b', 'id="A" disabled why="Playing now"')); await t.focus('#a'); await t.key('Delete', 'F2'); await t.click('#a', '.power'); await t.click('#n0', '.dial');
  eq(await t.said('remove', 'change', 'input'), []); is(await t.get('#a', 'on'), true); ok((await t.said('refused')).length >= 3); ok((await t.said('refused')).every((e) => e.why === 'Playing now'));
  is(await shadow('#a', (r) => r.querySelector('.title input')), null, 'no field to write a name in');
  is(await shadow('#a', (r) => r.querySelector('.power').getAttribute('aria-description')), 'Playing now'); is(await t.run(() => document.querySelector('#a').getAttribute('aria-disabled')), 'true');
  await t.set('#A', { disabled: false }); await t.wait(30); await t.click('#a', '.power'); is(await t.get('#a', 'on'), false); is(await t.get('#n0', 'disabled'), false); await t.focus('#a'); await t.key('Delete'); is((await t.said('remove')).length, 1);
});
test('device: off, it is not named, not taken out and not turned, and says why', async () => {
  await t.put(DEV.replace('kind=', 'disabled why="Frozen" kind=')); await t.focus('#d'); await t.key('Delete', 'F2'); await t.click('#d', '.power'); eq((await t.order()).filter((x) => /remove|change|input/.test(x)), []); eq((await t.said('refused')).map((e) => e.why), ['Frozen', 'Frozen', 'Frozen']);
  ok((await stops()).some((s) => s.startsWith('button.b')), 'its power is reached, to say why'); await t.set('#d', { why: '' }); await t.wait(30); eq(await stops(), [], 'with no reason Tab goes past it');
});
test('device: one press on its light is an input and then a change', async () => {
  await t.put(DEV); await t.click('#d', '.power'); eq(await t.said('input', 'change'), [{ type: 'input', value: false, prop: 'on' }, { type: 'change', from: { on: true }, to: { on: false }, prop: 'on' }]);
});
test('chain: one device is the stop for Tab, and the arrows go to the others', async () => {
  await t.put(CHAIN('a b c')); await t.wait(30); const all = await stops(); eq(all.filter((s) => /pro-device/.test(s)), ['pro-device#a']); ok(all.length <= 6, all.join(' '));
  await t.focus('#a'); await t.key('ArrowRight'); is(await t.focused(), 'pro-device#b'); eq((await stops()).filter((s) => /pro-device/.test(s)), ['pro-device#b']);
  await t.click('#n2', '.name'); await t.click('#n2', '.dial'); await t.key('Shift+Tab', 'Shift+Tab'); ok(/pro-device#c/.test(await t.focused()), await t.focused());
});
test('chain: the button before a device has the name the device has now', async () => {
  await t.put(CHAIN('a b')); const names = () => shadow('#A', (r) => [...r.querySelectorAll('.gap')].map((b) => b.getAttribute('aria-label'))); eq(await names(), ['Add before A', 'Add before B']); await t.set('#b', { label: 'Tape' }); await t.wait(40); eq(await names(), ['Add before A', 'Add before Tape']);
});
test('chain and mixer: undo of an order tells one input and no change', async () => {
  await t.put(CHAIN('a b c') + MIX(STRIP('x') + STRIP('y') + STRIP('z'))); await history(); await t.focus('#a'); await t.key('Alt+ArrowRight'); await t.wait(600); await t.focus('#x'); await t.key('Alt+ArrowRight'); await t.wait(600); eq((await t.said('change')).length, 2);
  await t.run(() => { window.said = []; }); await undo(); await undo(); eq(await t.said('input', 'change'), [{ type: 'input', value: ['x', 'y', 'z'] }, { type: 'input', value: ['a', 'b', 'c'] }]);
});
test('device: in a strip and folded across, a name that is held opens a menu that is seen', async () => {
  for (const [html, sel] of [[MIX(STRIP('x', '', FX(1))), '#x pro-device'], [`<pro-chain><pro-device id="f" kind="Tape" open="false"></pro-device></pro-chain>`, '#f']]) {
    const send = await finger(); await t.put(html); await t.wait(60); await t.run((s) => { document.querySelector(s).id = 'it'; }, sel); if (sel === '#f') await t.set('#it', { open: false }); await t.wait(60); const p = await t.at('#it', '.title b');
    await send('Start', [p.x, p.y]); await t.wait(650); await send('End'); await t.wait(80); const m = await shadow('#it', (r) => { const f = r.querySelector('.more').shadowRoot.querySelector('.float'), b = f.getBoundingClientRect(); return [f.matches(':popover-open'), b.width, b.height]; }); ok(m[0] && m[1] > 100 && m[2] > 60, m.join());
  }
});
test('strip: the light of a device in it is as large as a finger and as a pointer need', async () => {
  for (const [size, least] of [['mouse', 24], ['finger', 44]]) { await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put(MIX(STRIP('x', '', FX(2)), 'style="height:900px"')); await t.wait(80); const r = await t.run(() => { document.querySelector('#x pro-device').id = 'it'; }); const p = await reach('#it', '.power'); ok(p.w >= least && p.h >= least, `${size}: ${p.w} by ${p.h}`); }
});
test('strip: one press on M, S or the dot is an input and then a change', async () => {
  await t.put(STRIP('a', 'style="height:400px"')); for (const k of ['muted', 'solo', 'armed']) { await t.run(() => { window.said = []; }); await t.click('#a', `[data-k=${k}]`); eq(await t.said('input', 'change'), [{ type: 'input', value: true, prop: k }, { type: 'change', from: { [k]: false }, to: { [k]: true }, prop: k }]); }
  is(await shadow('#a', (r) => r.querySelector('[data-k=armed]').textContent.trim()), '', 'record is a dot, not a letter'); is(await shadow('#a', (r) => r.querySelector('[data-k=armed]').getAttribute('aria-label')), 'Record A');
});
test('strip: its small buttons are as high as a finger, at every height of the mixer', async () => {
  const send = await finger(); void send;
  for (const height of [560, 420]) {
    await t.put(MIX(STRIP('x', '', FX(2)) + STRIP('y'), `style="height:${height}px"`)); await t.set('#x', { level: 1 }); await t.wait(80);
    for (const part of ['[data-k=muted]', '[data-k=solo]', '[data-k=armed]', '.peak']) { const r = await reach('#x', part); ok(r.h >= 43, `${height} ${part}: ${r.h} high`); }
    if (await shadow('#x', (r) => !r.querySelector('.count').hidden)) { const r = await reach('#x', '.count'); ok(r.h >= 43 && r.w >= 44, `${height} count: ${r.w} by ${r.h}`); } else is(height, 560, 'low, the count stands for the inserts');
  }
});
test('strip: a master, which has nothing to record, fills its row of buttons at every height', async () => {
  for (const height of [500, 300]) for (const more of ['', 'narrow']) {
    await t.put(MIX(STRIP('x', more) + STRIP('z', `kind="master" ${more}`), `style="height:${height}px"`)); await t.wait(80);
    for (const id of ['#x', '#z']) { const [r, l, w] = await shadow(id, (root) => { const all = [...root.querySelectorAll('.set button')].filter((b) => b.offsetWidth), last = Math.max(...all.map((b) => b.offsetTop)); return [Math.max(...all.filter((b) => b.offsetTop === last).map((b) => b.offsetLeft + b.offsetWidth)), all[0].offsetLeft, root.querySelector('.set').offsetWidth]; }); near(w - r, l, 1.5, `${id} ${height} ${more}`); }
  }
});
test('mixer: a value or a pan that is set does not measure every strip, and another name or part does', async () => {
  await t.put(MIX([1, 2, 3, 4].map((i) => STRIP(`s${i}`)).join(''))); await t.wait(60);
  const drawn = (how) => t.run(async (h) => { const m = document.querySelector('#m'), s = document.querySelector('#s2'); let n = 0; const d = m.draw; m.draw = function draw() { n += 1; d.call(this); }; for (let i = 0; i < 5; i += 1) { if (h === 'move') Object.assign(s, { value: -i, pan: i }); else s.label = `N${i}`; await new Promise(requestAnimationFrame); } delete m.draw; return n; }, how);
  is(await drawn('move'), 0); ok(await drawn('name') >= 1);
  const faders = () => t.run(() => [...document.querySelectorAll('pro-strip')].map((s) => Math.round(s.shadowRoot.querySelector('.fade').getBoundingClientRect().top))); await t.set('#s1', { parts: 'fader name' }); await t.wait(60); is(new Set(await faders()).size, 1, 'all faders still stand on one line');
});
test('mixer and strip: only to read, and other ends of a fader, count also when they are set later', async () => {
  await t.put(MIX(STRIP('a') + STRIP('b'))); await t.wait(40); const moves = () => t.run(() => document.querySelector('#a').hasAttribute('data-move')); is(await moves(), true); await t.set('#m', { readonly: true }); await t.wait(40); is(await moves(), false); await t.set('#m', { readonly: false }); await t.wait(40); is(await moves(), true);
  await t.put(STRIP('a', 'style="height:400px"') + STRIP('b', 'min="-40" max="12" style="height:400px"')); await t.set('#a', { min: -40, max: 12 }); await t.wait(80); const at = (id) => shadow(id, (r) => { const f = r.querySelector('pro-fader').shadowRoot.querySelector('.meter'), m = r.querySelector('pro-meter'); return [f.style.getPropertyValue('--at0'), m.min, m.max]; }); eq(await at('#a'), await at('#b'));
});
test('strip: off, it says why, and its pan is written as everywhere', async () => {
  await t.put(STRIP('a', 'disabled why="Frozen" style="height:400px"') + STRIP('b', 'pan="-20" style="height:400px"')); await t.click('#a', '[data-k=muted]'); eq((await t.said('refused')).map((e) => e.why), ['Frozen']); eq(await t.said('input', 'change'), []); is(await t.run(() => document.querySelector('#a').getAttribute('aria-description')), 'Frozen');
  is(await shadow('#b', (r) => r.querySelector('.pan [data-k=pan]').shadowRoot.querySelector('[role=slider]').getAttribute('aria-valuetext')), 'L 20'); await t.focus('#a'); await t.key('F2'); is(await shadow('#a', (r) => r.querySelector('.name input')), null);
});
test('pads: a finger that swipes over a grid of clips scrolls the page and starts nothing, and what is played sounds at once', async () => {
  const send = await finger(), TALL = (html) => `${html}<div style="height:3000px"></div>`, top = () => t.run(() => { const y = scrollY; scrollTo(0, 0); return y; });
  await t.put(TALL(GRID('adds show-stops'))); for (const id of ['#a', '#r2', '#g > [slot=column]']) { const p = await t.at(id); await swipe(send, p.x, p.y); ok(await top() > 60, `${id} leaves the swipe to the page`); await t.wait(60); } eq(await t.said('launch', 'stop'), []);
  const a = await t.at('#a'); await t.page.touchscreen.tap(a.x, a.y); await t.wait(40); eq((await t.said('launch')).map((e) => e.value), ['a'], 'a tap starts it');
  await t.put(TALL(GRID('mode="now"'))); await send('Start', [a.x, a.y]); eq((await t.said('launch')).map((e) => e.value), ['a'], 'now is as the finger lands'); await send('End');
  await t.put(TALL(GRID())); await t.set('#g', { mode: 'gate' }); await t.wait(30); await swipe(send, a.x, a.y); is(await top(), 0); eq((await t.said('launch')).map((e) => e.on), [true, false]);
});
test('pads: the heads go with their columns, and what stops a column has the name of its head, also later', async () => {
  await t.put(GRID('show-stops')); const stops = () => shadow('#g', (r) => [...r.querySelectorAll('.stops [slot]')].map((s) => s.getAttribute('aria-label'))), col = (n) => `#g > [slot=column]:nth-of-type(${n})`; eq(await stops(), ['Stop Drums', 'Stop Bass']);
  await t.run(() => { const g = document.querySelector('#g'), [a, b] = g.querySelectorAll('[slot=column]'); b.after(a); }); await t.wait(40); ok((await t.at(col(1))).x < (await t.at(col(2))).x, 'Bass is first now'); eq(await stops(), ['Stop Bass', 'Stop Drums']); await t.click(col(1)); eq(await t.said('stop'), [{ type: 'stop', column: 1 }]);
  await t.set(col(2), { label: 'Beat' }); await t.wait(40); eq(await stops(), ['Stop Bass', 'Stop Beat']); await t.run(() => { const g = document.querySelector('#g'), on = g.parentNode; g.remove(); on.append(g); }); await t.wait(40); await shadow('#g', (r) => r.querySelectorAll('.stops [slot]').forEach((s) => s.draw())); eq(await stops(), ['Stop Bass', 'Stop Beat']);
  await t.set('#g', { showStops: false }); await t.set('#g', { rows: 3 }); await t.wait(40); eq(await stops(), []);
});
test('pads: at the width of a phone the names of columns, rows and clips are whole, and the columns scroll by themselves', async () => {
  for (const size of ['mouse', 'finger']) {
    await t.page.setViewportSize({ width: 390, height: 700 }); await t.run((s) => { document.documentElement.dataset.proSize = s; }, size);
    const pad = (label, more = '') => `<pro-pad-button label="${label}" ${more}></pro-pad-button>`; await t.put(`<pro-launch id="g" columns="4">${['Drums', 'Bass', 'Rhodes', 'Field'].map((x) => pad(x, 'slot="column"')).join('')}${pad('Dawn', 'slot="row"')}${pad('First light', 'slot="row"')}${pad('Brushes', 'state="playing"')}${pad('Walking')}${pad('Rhodes, answer')}${pad('Harbour', 'state="waiting"')}${pad('Slow chords', 'kept')}</pro-launch>`); await t.wait(80);
    eq(await t.run(() => [...document.querySelectorAll('#g > pro-pad-button')].filter((p) => { const n = p.shadowRoot.querySelector('.name'); return n.scrollWidth > n.clientWidth + 1; }).map((p) => p.label)), [], size); ok(await t.run(() => document.documentElement.scrollWidth <= innerWidth), 'the page is not wider than its window');
  }
  await shadow('#g', (r) => { r.querySelector('.grid').scrollLeft = 80; }); await t.wait(30); ok((await t.at('#g > [slot=row]')).l >= 0, 'the name of a row stays'); await t.page.setViewportSize({ width: 1200, height: 800 });
});
test('pads: the name of a column starts where the names of its pads do, and a sign alone stands in the middle', async () => {
  for (const size of ['mouse', 'finger']) {
    await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put(GRID('show-stops')); await t.wait(40);
    const name = (sel) => t.run((s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s).shadowRoot.querySelector('.name')); return r.getBoundingClientRect().left; }, sel);
    near(await name('#g > [slot=column]:nth-of-type(1)'), await name('#a')); near(await name('#g > [slot=column]:nth-of-type(2)'), await name('#b'));
    near(await shadow('#g', (r) => { const s = r.querySelector('.stops [slot]'), a = s.getBoundingClientRect(), b = s.shadowRoot.querySelector('.is svg').getBoundingClientRect(); return b.x + b.width / 2 - a.x - a.width / 2; }), 0, 2);
  }
});
test('pads: every sign on a pad that sounds has the ink of its colour, in a light scheme too', async () => {
  for (const scheme of ['paper', 'graphite']) for (const state of ['playing', 'stopping', 'recording']) {
    await t.put(`<div data-pro-scheme="${scheme}"><pro-launch id="g" columns="2" keeps style="width:300px"><pro-pad-button id="a" label="Bell" kept note="In" state-label="Now" state="${state}"></pro-pad-button></pro-launch></div>`);
    eq(await shadow('#a', (r) => ['.lock', '.is', '.status', '.note'].filter((s) => getComputedStyle(r.querySelector(s)).color !== getComputedStyle(r.host).color)), [], `${scheme} ${state}`);
  }
});
test('pads: a pad that changes places, and one that is kept, tell an input and then a change, and undo an input alone', async () => {
  await t.put(GRID('editing')); await history(); await t.drag(await t.at('#a'), await t.at('#d')); const now = [{ value: 'a', row: 2, column: 2 }, { value: 'd', row: 1, column: 1 }], was = [{ value: 'a', row: 1, column: 1 }, { value: 'd', row: 2, column: 2 }];
  eq(await t.said('input', 'change'), [{ type: 'input', value: { pads: now }, prop: 'pads' }, { type: 'change', from: { pads: was }, to: { pads: now }, prop: 'pads' }]); await t.run(() => { window.said = []; }); await undo(); eq(await t.said('input', 'change'), [{ type: 'input', value: { pads: was }, prop: 'pads' }]);
  await t.put(DEALT('keeps')); await t.click('#a', null, { button: 'right' }); eq((await t.said('input', 'change')).map((e) => [e.type, e.prop]), [['input', 'kept'], ['change', 'kept']]);
});
const PICK = (more = '') => `<pro-keyboard id="k" pick ${more}></pro-keyboard>`, BANDS = (list) => t.run(async (b) => { document.querySelector('#k').bands = b; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); window.said = []; }, list), rangeOf = (i = 0) => t.run((n) => document.querySelector('#k').bands[n], i);
test('keyboard: choosing with the hand is one grab, one change and one release, and Escape puts it back and goes no further', async () => {
  await t.put(PICK('chosen="60"')); await t.run(() => { window.esc = 0; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.esc += 1; }); }); const [ax, y] = await foot(64), [bx] = await foot(67); await t.drag({ x: ax, y }, { x: bx, y });
  eq((await t.order()).filter((x, i, all) => x !== all[i - 1] && /grab|input|change|release/.test(x)), ['grab', 'input', 'change', 'release']); await t.run(() => { window.said = []; });
  await t.drag({ x: ax, y }, { x: bx, y }, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); is(await t.get('#k', 'chosen'), '60,64,65,67'); is(await t.run(() => window.esc), 0); eq((await t.said('change')), []); eq((await t.order()).filter((x) => /grab|release/.test(x)), ['grab', 'release']); is((await t.said('input')).at(-1).value, '60,64,65,67');
});
test('keyboard: a note that a key chooses is an input and then a change', async () => {
  await t.put(PICK()); await t.key('Tab', 'Enter'); eq(await t.said('input', 'change'), [{ type: 'input', value: '48' }, { type: 'change', from: '', to: '48' }]);
});
test('keyboard: where notes are chosen a finger scrolls across the keys, chooses along them, and a tap is one note', async () => {
  const send = await finger(); await t.put(`${PICK('low="48" high="65" small')}<div style="height:3000px"></div>`); const [x, y] = await foot(60), [far] = await foot(64); await swipe(send, x, y); ok(await t.run(() => scrollY) > 60, 'the page is scrolled'); eq(await t.said('input', 'change', 'grab'), []); await t.run(() => scrollTo(0, 0)); await t.wait(60);
  await t.page.touchscreen.tap(x, y); is(await t.get('#k', 'chosen'), '60'); await send('Start', [x, y]); for (let i = 1; i <= 6; i += 1) await send('Move', [x + (far - x) * i / 6, y]); await send('End'); is(await t.get('#k', 'chosen'), '', 'it began on one that was chosen, so it takes off'); is((await change()).length, 2);
});
test('keyboard: the ends of its ranges are one stop, → and ← walk them, and up, down, Page, Home and End move the one they are at', async () => {
  await t.put(KEYS); await t.run(() => { window.gone = []; document.addEventListener('keydown', (e) => window.gone.push(e.key)); }); await BANDS([{ low: 48, high: 55, label: 'Bass' }, { low: 60, high: 72, label: 'Keys' }]); eq((await stops()).filter((s) => /low|high/.test(s)).length, 1);
  await shadow('#k', (r) => r.querySelector('.end').focus()); const at = () => shadow('#k', (r) => r.activeElement.getAttribute('aria-label')); is(await at(), 'Bass, lowest key'); await t.key('ArrowRight'); is(await at(), 'Bass, highest key'); eq(await t.said('input'), []); await t.key('ArrowUp'); is((await rangeOf()).high, 56); await t.key('Home'); is((await rangeOf()).high, 48); await t.key('End'); is((await rangeOf()).high, 72); await t.key('PageDown'); is((await rangeOf()).high, 60);
  await t.key('ArrowRight', 'End'); is((await rangeOf(1)).low, 72); await t.key('Home'); is((await rangeOf(1)).low, 48); eq((await t.run(() => window.gone)).filter((k) => /Home|End|Arrow|Page/.test(k)), [], 'none of it scrolls the page');
  await BANDS([{ low: 0, high: 60 }]); await shadow('#k', (r) => r.querySelector('.end').focus()); await t.key('ArrowDown'); is((await rangeOf()).low, 0); await t.key('ArrowUp'); is((await rangeOf()).low, 48);
});
test('keyboard: a range out of sight is not drawn, and a name that does not fit is left out', async () => {
  await t.page.setViewportSize({ width: 390, height: 600 }); await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put('<pro-keyboard id="k" low="36" high="84"></pro-keyboard>'); await BANDS([{ low: 36, high: 59, label: 'Bass' }, { low: 40, high: 40, label: 'Vibraphone' }, { low: 60, high: 84, label: 'Rhodes' }]); await t.wait(40);
  const seen = () => shadow('#k', (r) => [...r.querySelectorAll('.band')].map((b) => (b.offsetWidth ? b.textContent || '-' : ''))), ends = () => shadow('#k', (r) => [...r.querySelectorAll('.end')].map((b) => (b.offsetWidth ? 1 : 0)).join('')); eq(await seen(), ['Bass', '-', '']); is(await ends(), '101100');
  await shadow('#k', (r) => { const b = r.querySelectorAll('.go')[1]; b.click(); b.click(); }); await t.wait(40); eq(await seen(), ['', '', 'Rhodes']); is(await ends(), '000010'); await t.page.setViewportSize({ width: 1200, height: 800 });
});
test('keyboard: off, its keys and the ends of its ranges say why, and with no reason Tab goes past it', async () => {
  await t.put(KEYS.replace('id=', 'disabled why="Not in this take" id=')); await BANDS([{ low: 48, high: 55 }]); const all = await stops(); is(all.length, 2); const why = (part) => shadow('#k', (r, el, p) => [r.querySelector(p).getAttribute('aria-disabled'), r.querySelector(p).getAttribute('aria-description')], part); eq([await why('.key'), await why('.end')], [['true', 'Not in this take'], ['true', 'Not in this take']]);
  const k = await key(60); await t.page.mouse.click(k.x, k.b - 5); await t.dragBy(await t.at('#k', '.end'), 80, 0); eq((await t.said('refused')).map((e) => e.why), ['Not in this take', 'Not in this take']); eq(await t.said('noteon', 'input', 'change'), []); await t.set('#k', { why: '' }); await t.wait(40); eq(await stops(), []);
});
test('keyboard: folded away, the letters of the computer are the page’s again', async () => {
  await t.put(`<div id="fold">${KEYS.replace('id', 'typing id')}</div>`); await t.run(() => { window.got = 0; document.addEventListener('keydown', () => { window.got += 1; }); }); await t.key('a'); is((await t.said('noteon')).length, 1);
  for (const how of ['display:none', 'visibility:hidden']) { await t.run((h) => { document.querySelector('#fold').style.cssText = h; window.got = 0; }, how); await t.key('a'); is((await t.said('noteon')).length, 1, how); is(await t.run(() => window.got), 1, how); } await t.run(() => { document.querySelector('#fold').style.cssText = ''; }); await t.key('a'); is((await t.said('noteon')).length, 2);
});
// How many pixels of the foot of a part are quite another colour once it has the focus.
const ringed = async (sel, part) => { const clip = async () => { const r = await t.at(sel, part); return { x: Math.floor(r.l), y: Math.floor(r.b - r.h * 0.3), width: Math.ceil(r.w), height: Math.ceil(r.h * 0.3) }; }, shot = async () => (await t.page.screenshot({ clip: await clip() })).toString('base64'); await t.key('Shift'); const a = await shot(); await shadow(sel, (r, el, p) => r.querySelector(p).focus({ focusVisible: true }), part); await t.wait(40); const b = await shot();
  return t.run(async (all) => { const [p, q] = await Promise.all(all.map(async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; })); let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 150) n += 1; return n; }, [a, b]); };
test('keyboard: the ring of a chosen key is seen on white and on black', async () => {
  for (const more of ['', 'small']) { await t.put(PICK(`chosen="60,61" ${more}`)); for (const n of [60, 61]) { const seen = await ringed('#k', `[data-n="${n}"]`); ok(seen > 40, `${n} ${more}: ${seen} pixels`); } }
});
const pointsOf = (off = '') => [ // What is drawn and has handles: its markup, where a handle is, and where there is none.
  ['eq', EQ.replace('id="q"', `id="it" ${off}`), '[data-i="1"]', [0.7, 0.85]], ['dynamics', DYN.replace('id="d"', `id="it" ${off}`), '[data-k=threshold]', [0.2, 0.2]], ['envelope', ENV(off).replace('id="e"', 'id="it"'), '[data-k=decay]', [0.9, 0.4]],
  ['lfo', LFO.replace('id="l"', `id="it" ${off}`), '[data-k=phase]', [0.6, 0.5]], ['display', `${SHOWN(`handle ${off}`).replace('id="d"', 'id="it"')}`, '.h', [0.15, 0.2]], ['bars', BARS(off).replace('id="b"', 'id="it"'), null, [0.4, 0.5]],
];
const faceOf = async ([fx, fy]) => { const b = await t.run(() => { const r = document.querySelector('#it').shadowRoot, b = (r.querySelector('.in .bar')?.parentNode ?? r.querySelector('.box')).getBoundingClientRect(); return { l: b.x, t: b.y, w: b.width, h: b.height }; }); return [b.l + b.w * fx, b.t + b.h * fy]; };
test('eq, dynamics, envelope, lfo and bars: a drag tells its change before it lets go, and Escape an input', async () => {
  for (const [name, html, part, face] of pointsOf()) {
    if (name === 'display') continue;
    await t.put(html); await t.wait(40); const at = part ? await t.at('#it', part) : null, [x, y] = at ? [at.x, at.y] : await faceOf(face), order = async () => (await t.order()).filter((k, i, all) => k !== all[i - 1] && /grab|input|change|release/.test(k)); await t.dragBy({ x, y }, 24, -16); eq(await order(), ['grab', 'input', 'change', 'release'], name);
    await t.put(html); await t.dragBy({ x, y }, 24, -16, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await order(), ['grab', 'input', 'release'], name);
  }
});
test('eq, dynamics, envelope, lfo, display and bars: a finger that swipes over the picture scrolls the page, and one on a handle, or on what was chosen, moves it', async () => {
  const send = await finger(), top = () => t.run(() => { const y = scrollY; scrollTo(0, 0); return y; }), told = async () => (await t.said('input', 'change')).length;
  for (const [name, html, part, face] of pointsOf()) {
    await t.put(`${html}<div style="height:3000px"></div>`); await t.wait(60); const [x, y] = await faceOf(face); await swipe(send, x, y, -140); ok(await top() > 50, `${name} leaves the swipe to the page`); is(await told(), 0, name); await t.wait(60);
    if (part) { const h = await t.at('#it', part); await swipe(send, h.x, h.y, name === 'lfo' ? -1 : 40, 40); is(await top(), 0, `${name}, its handle`); ok(await told() > 1, `${name}, its handle moves`); } else { await t.page.touchscreen.tap(x, y); is(await t.run(() => window.said.filter((s) => s.type === 'change').length), 1, 'a tap sets one'); await swipe(send, x, y, 30, 60); is(await top(), 0); ok((await t.said('change')).length === 2, 'then they are painted'); }
  }
  await t.put(`${BARS()}<div style="height:3000px"></div>`); const b = await bar(3); await send('Start', [b.x, b.y]); await t.wait(520); for (let i = 1; i < 6; i += 1) await send('Move', [b.x + i * 20, b.y - 20]); await send('End'); is((await t.said('change')).length, 1, 'held still it paints at once'); is(await top(), 0);
});
test('eq, dynamics, envelope, lfo, display and bars: off, each says why to a press, a key and the reader, and with no reason Tab goes past', async () => {
  for (const [name, html, part, face] of pointsOf('disabled why="Frozen"')) {
    await t.put(html); if (name === 'bars') await t.set('#it', { taken: 4 }); await t.wait(40); const h = part ? await t.at('#it', part) : null, [x, y] = h ? [h.x, h.y] : await faceOf(face); await t.dragBy({ x, y }, 24, -16); eq((await t.said('refused')).map((e) => e.why), ['Frozen'], name); const at = part ?? '[data-i="1"]';
    eq(await shadow('#it', (r, el, p) => ['aria-disabled', 'aria-description'].map((a) => r.querySelector(p).getAttribute(a)), at), ['true', 'Frozen'], name); await shadow('#it', (r, el, p) => r.querySelector(p).focus(), at); await t.key(name === 'bars' ? 'ArrowUp' : 'ArrowRight'); is((await t.said('refused')).length, 2, `${name}, a key`); eq(await t.said('input', 'change', 'grab'), [], name);
    if (name === 'lfo') { await t.click('#it', '.power'); is((await t.said('refused')).length, 3); is(await t.get('#it', 'on'), true); }
    const inner = await shadow('#it', (r) => [...r.querySelectorAll('pro-field, pro-select, pro-knob, pro-segment, pro-button')].filter((el) => el.disabled && el.why !== 'Frozen').length); is(inner, 0, `${name}, the controls in it say it too`);
    await t.set('#it', { why: '' }); await t.wait(40); const all = await stops(); eq(name === 'display' ? all.filter((s) => /^(i|div)\.(h|box)/.test(s)) : all, [], name); // Its device and its knobs are not off.
  }
});
test('eq and lfo: an option click puts back what a double click does', async () => {
  const alt = async (sel, part) => { await t.page.keyboard.down('Alt'); await t.click(sel, part); await t.page.keyboard.up('Alt'); };
  await t.put(EQ); await t.set('#b2', { gain: 9 }); await t.wait(40); await alt('#q', '[data-i="1"]'); is(await t.get('#b2', 'gain'), 0); await t.put(LFO); await t.set('#l', { phase: 90 }); await t.wait(40); await alt('#l', '[data-k=phase]'); is(await t.get('#l', 'phase'), 0);
});
test('envelope: the longest time counts for its fields also when it is set later', async () => {
  await t.put(ENV('fields')); await t.set('#e', { max: 20 }); await t.wait(40); eq(await shadow('#e', (r) => [...r.querySelectorAll('pro-field')].map((f) => f.max)), [20000, 20000, 100, 20000]);
});
test('bars: the ring is seen on a bar that is full', async () => {
  for (const scheme of ['graphite', 'paper']) { await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); await t.put('<pro-bars id="b" values="1 1 1" style="width:240px"></pro-bars>'); const n = await ringed('#b', '[data-i="1"]'); ok(n > 60, `${scheme}: ${n} pixels`); }
});
test('dynamics: both handles are as large as a finger, and what stands beside it does not lie over them', async () => {
  await finger(); await t.put(DYN.replace('id="d"', 'id="d" makeup="0"')); for (const k of ['threshold', 'ratio']) { const r = await reach('#d', `[data-k=${k}]`); ok(r.w >= 43 && r.h >= 43, `${k}: ${r.w} by ${r.h}`); }
});
test('lfo and mod: the light, a tie and an untie are an input and then a change, and undo is an input alone', async () => {
  await t.put(LFO); await history(); await t.click('#l', '.power'); eq(await t.said('input', 'change'), [{ type: 'input', value: false, prop: 'on' }, { type: 'change', from: { on: true }, to: { on: false }, prop: 'on' }]);
  await t.put(MOD); await history(); await t.click('#m', '.plug'); await t.click('#k'); const tie = [{ target: 'cutoff', depth: 25 }]; eq(await t.said('input', 'change'), [{ type: 'input', value: tie, prop: 'links' }, { type: 'change', from: { links: [] }, to: { links: tie }, prop: 'links' }]);
  await t.run(() => { window.said = []; }); await undo(); eq(await t.said('input', 'change'), [{ type: 'input', value: [], prop: 'links' }]); eq(await t.get('#m', 'links'), []);
});
test('trace, eq and display: a number stands over its line in the letters of numbers, and words in a picture have a ground', async () => {
  await t.put(`<pro-trace id="r" label="Level" min="-60" max="0" unit="dB" height="120" lines="-14:threshold -30 -2" style="width:300px"></pro-trace>${EQ}<pro-display id="d" caption="Grains"></pro-display>`); await t.wait(40);
  const over = await shadow('#r', (r) => [...r.querySelectorAll('.line span')].map((s) => [Math.round(s.getBoundingClientRect().bottom - s.parentNode.getBoundingClientRect().top) <= 1, getComputedStyle(s).fontFamily === getComputedStyle(r.querySelector('.read')).fontFamily])); ok(over.length >= 2 && over.flat().every(Boolean), JSON.stringify(over));
  ok(await shadow('#q', (r) => { const s = getComputedStyle(r.querySelector('.db')); return s.fontVariantNumeric === 'tabular-nums' && s.fontFamily === getComputedStyle(r.host).getPropertyValue('--pro-figures').trim(); })); ok(!/, 0\)|transparent/.test(await t.style('#d', '.caption', 'backgroundColor')));
});
test('tap: a finger that swipes over it scrolls the page and is no tap', async () => {
  const send = await finger(); await t.put('<pro-tap id="t" value="100"></pro-tap><div style="height:3000px"></div>'); const p = await t.at('#t'); await t.page.touchscreen.tap(p.x, p.y); await swipe(send, p.x, p.y); ok(await t.run(() => scrollY) > 50); await t.run(() => scrollTo(0, 0)); eq(await t.said('change'), []); is(await t.get('#t', 'value'), 100);
  is(await shadow('#t', (r) => r.querySelectorAll('.pips:not([hidden]) .is').length), 0);
});
test('all of music: undo tells one input and no change', async () => {
  const press = (sel, ...keys) => async () => { await shadow('#it', (r, el, s) => (s ? r.querySelector(s) : el).focus(), sel); await t.key(...keys); await t.wait(650); };
  const all = [[EQ.replace('id="q"', 'id="it"'), press('[data-i="1"]', 'ArrowUp')], [DYN.replace('id="d"', 'id="it"'), press('[data-k=threshold]', 'ArrowUp')], [ENV().replace('id="e"', 'id="it"'), press('[data-k=attack]', 'ArrowRight')], [BARS('taken="6"').replace('id="b"', 'id="it"'), press('[data-i="1"]', 'ArrowUp')], [BARS('taken="6"').replace('id="b"', 'id="it"'), press('.end', 'ArrowLeft')],
    [LFO.replace('id="l"', 'id="it"'), press('[data-k=phase]', 'ArrowUp')], [LFO.replace('id="l"', 'id="it"'), press('.power', 'Enter')], ['<pro-keyboard id="it" pick></pro-keyboard>', press('.key', 'Enter')], [DEV.replace('id="d"', 'id="it"'), press('.power', 'Enter')], [STRIP('it'), press('[data-k=muted]', 'Enter')], [DEALT('keeps').replace('id="a"', 'id="it"'), press('', 'Alt+Enter')]];
  for (const [html, change_] of all) { await t.put(html); await history(); await change_(); is((await t.said('change')).length, 1, html.slice(0, 40)); await t.run(() => { window.said = []; }); await undo(); await t.wait(30); eq((await t.said('input', 'change')).map((e) => e.type), ['input'], html.slice(0, 40)); }
});
test('strip and chain: a finger that swipes over the title of a device scrolls the page', async () => {
  const send = await finger(), top = () => t.run(() => { const y = scrollY; scrollTo(0, 0); return y; });
  for (const [name, html, sel] of [['strip', MIX(STRIP('x', '', FX(2)) + STRIP('y'), 'style="height:600px"'), '#x pro-device'], ['a low strip', MIX(STRIP('x', '', FX(6)) + STRIP('y'), 'style="height:500px"'), '#x pro-device'], ['chain', CHAIN('a b'), '#a']]) {
    await t.put(`${html}<div style="height:3000px"></div>`); await t.wait(80); await t.run((s) => { document.querySelector(s).id = 'it'; }, sel); const p = await t.at('#it', '.title b'); await swipe(send, p.x, p.y, -200); const moved = await top(), inside = await t.run(() => document.querySelector('#x')?.shadowRoot.querySelector('.upper').scrollTop ?? 0); ok(moved > 50 || inside > 20, `${name}: ${moved}, ${inside}`); eq(await t.said('change', 'choose', 'open').then((all) => all.filter((e) => e.type === 'change')), []);
  }
});
test('map: a tag is clear of the name under it, a name of the edge of its box, and only the one that waits is marked', async () => {
  await t.put(`<div style="padding:40px;display:flex;gap:40px" id="on"><pro-knob name="cutoff" label="Cutoff" value="50"></pro-knob><pro-slider name="mix" label="Mix" value="50" style="width:240px"></pro-slider></div><pro-map id="map" for="#on" list></pro-map>`); await t.run(() => { const m = document.querySelector('#map'); m.bindings = [{ name: 'cutoff', source: 'CC 74' }, { name: 'mix', source: 'CC 1' }]; m.on = true; }); await t.wait(120);
  const marked = () => shadow('#map', (r) => [...r.querySelectorAll('.box')].map((b) => b.classList.contains('at'))); eq(await marked(), [false, false]);
  const got = await t.run(() => { const box = (n) => document.querySelector('#map').shadowRoot.querySelector(`.box[value="${n}"]`).getBoundingClientRect(), tag = document.querySelector('#map').shadowRoot.querySelector('.box[value=cutoff] .tag').getBoundingClientRect(), word = (n) => document.querySelector(`[name=${n}]`).shadowRoot.querySelector('.label').getBoundingClientRect(); return { over: word('cutoff').top - tag.bottom, side: word('mix').left - box('mix').left }; }); ok(got.over >= 0, `the tag ends ${-got.over} px under the top of the name`); ok(got.side >= 3, `${got.side} px`);
  await t.run(() => document.querySelector('#map').pick('mix')); await t.wait(40); eq(await marked(), [false, true]); await t.key('Escape'); await t.wait(40); eq(await marked(), [false, false]);
});
test('map: on a narrow page the two numbers of a tie have their names, in line with the control', async () => {
  await t.put('<div id="w" style="width:360px"><pro-knob name="cutoff" label="Cutoff" value="50" unit="%"></pro-knob><pro-map id="map" list></pro-map></div>'); await t.run(() => { document.querySelector('#map').bindings = [{ name: 'cutoff', source: 'CC 74' }]; }); await t.wait(60); const seen = () => shadow('#map', (r) => [...r.querySelectorAll('.end span')].filter((s) => s.offsetWidth).map((s) => s.textContent)); eq(await seen(), ['Least', 'Most']);
  near(...await shadow('#map', (r) => [r.querySelector('.end span').getBoundingClientRect().left, r.querySelector('.go').getBoundingClientRect().left + parseFloat(getComputedStyle(r.querySelector('.go')).paddingLeft)]), 1); await t.run(() => { document.querySelector('#w').style.width = '700px'; }); await t.wait(60); eq(await seen(), []); is(await shadow('#map', (r) => r.querySelectorAll('.head span')[2].offsetWidth > 0), true);
});
test('map: a tie, its numbers and taking it off are an input and then a change, and undo is an input alone', async () => {
  await t.put('<pro-knob name="cutoff" label="Cutoff" value="50"></pro-knob><pro-map id="map" list></pro-map>'); await history(); await t.set('#map', { on: true }); await t.wait(60); const heard = async () => { const all = (await t.said('input', 'change', 'grab', 'release')).map((e) => [e.type, e.prop].filter(Boolean).join(' ')); await t.run(() => { window.said = []; }); return all.filter((x, i) => x !== all[i - 1]); };
  await t.run(() => document.querySelector('#map').bind('cutoff', 'CC 1')); eq(await heard(), ['input bindings', 'change bindings']); await undo(); eq(await heard(), ['input bindings']); await t.run(() => document.querySelector('#map').bind('cutoff', 'CC 1')); await heard(); await t.set('#map', { on: false }); await t.wait(60);
  const f = await shadow('#map', (r) => { const b = r.querySelector('pro-field').shadowRoot.querySelector('.box').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }); await t.dragBy(f, 30, 0); eq(await heard(), ['grab', 'input bindings', 'change bindings', 'release']); await t.run(() => document.querySelector('#map').unbind('cutoff')); eq(await heard(), ['input bindings', 'change bindings']);
});
test('pads: a pad that the app gives another place goes there', async () => {
  await t.put('<pro-launch id="g" columns="2" rows="2" style="width:400px"><pro-pad-button id="a" value="a" label="A" row="1" column="1"></pro-pad-button><pro-pad-button id="b" value="b" label="B" row="1" column="2"></pro-pad-button></pro-launch>');
  const a = await t.at('#a'); await t.set('#a', { row: 2 }); await t.wait(60); const b = await t.at('#a'); ok(b.t >= a.b, `${b.t} under ${a.b}`); near(b.l, a.l); await t.focus('#b'); await t.key('ArrowDown', 'ArrowLeft'); is(await t.focused(), 'pro-pad-button#a');
});
test('chain: the name of a folded device stands in one line with its power and its arrow, for a mouse and a finger', async () => {
  for (const finger of [false, true]) {
    if (finger) await t.open({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 700 } });
    await t.put('<pro-chain style="height:260px"><pro-device id="d" label="Compressor" fold><pro-knob label="Mix"></pro-knob></pro-device><pro-device label="EQ" fold><pro-knob label="Mix"></pro-knob></pro-device></pro-chain>'); await t.set('#d', { open: false }); await t.wait(120);
    const power = await t.at('#d', '.power'), name = await t.at('#d', '.title b'), arrow = await t.at('#d', '.fold'); near(name.x, power.x, 1.5); near(arrow.x, power.x, 1.5); ok(name.t >= power.b - 6, 'under it');
  }
});
