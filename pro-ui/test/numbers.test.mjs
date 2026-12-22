// How a number is written and read, and the five controls that hold one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, near, alike } from './tools.mjs';
import { say, read, timecode, toPosition, fromPosition, fixed } from '../src/core/value.js';
const t = onPage(), eq = assert.deepEqual, is = assert.equal;
// Longer than a click waits for a second one, and than a run of keys lasts.
const settle = () => t.wait(560);
const part = (sel, inner, fn, arg) => t.run(([s, i, f, a]) => new Function('el', 'a', `return (${f})(el, a)`)(document.querySelector(s).shadowRoot.querySelector(i), a), [sel, inner, String(fn), arg]);
const attr = (sel, inner, name) => part(sel, inner, (el, n) => el.getAttribute(n), name);
const changes = async () => (await t.said('change')).map(({ from, to }) => [from, to]);
const history = () => t.run(() => { window.h = new ui.ProUndoStack(); });
const undo = () => t.run(() => window.h.undo());

// [value, spec, as it is written, how near it is read back]
const TABLE = [
  [50, {}, '50'], [-3, {}, '−3'], [2.5, {}, '2.5'], [0, { signed: true }, '0'], [12, { signed: true }, '+12'], [0.333, { step: 0.01 }, '0.333'], [1 / 3, { step: 0.01 }, '0.3333', 1e-4],
  [-0.001, { step: 0.01, digits: 2 }, '0.00', 0.005], [3, { digits: 2 }, '3.00'], [-6, { unit: 'dB', step: 0.1 }, '−6.0 dB'], [-60, { unit: 'dB', step: 0.1, floor: '−∞', min: -60 }, '−∞ dB'],
  [40, { unit: '%' }, '40%'], [-35, { unit: '%', signed: true }, '−35%'], [90, { unit: 'deg' }, '90°'], [-12.5, { unit: 'deg', step: 0.5 }, '−12.5°'], [1.5, { unit: '×', step: 0.01 }, '1.50×'],
  [440, { unit: 'Hz' }, '440 Hz'], [999.6, { unit: 'Hz' }, '1.00 kHz', 1], [1240, { unit: 'Hz' }, '1.24 kHz'], [18500, { unit: 'Hz' }, '18.5 kHz'], [0.25, { unit: 'Hz', step: 0.01 }, '0.25 Hz'], [0.5, { unit: 'Hz' }, '0.50 Hz'],
  [250, { unit: 'ms' }, '250 ms'], [4, { unit: 'ms' }, '4.0 ms'], [1200, { unit: 'ms' }, '1.20 s'], [0.05, { unit: 's', step: 0.01 }, '50 ms'], [0.004, { unit: 's', step: 0.001 }, '4.0 ms'], [2.5, { unit: 's', step: 0.1 }, '2.5 s'],
  [-20, { unit: 'pan' }, 'L 20'], [0, { unit: 'pan' }, 'C'], [0.3, { unit: 'pan', panRange: 1 }, 'R 30'], [120, { unit: 'BPM' }, '120 BPM'],
  [0, { unit: 'bars' }, '1.1.1'], [8, { unit: 'bars' }, '5.1.1'], [9.125, { unit: 'bars' }, '5.3.2'], [9, { unit: 'bars', tempo: 60, meter: '3/4' }, '4.1.1'], [-0.5, { unit: 'bars' }, '0.4.1'],
  [90, { unit: 'clock' }, '1:30.0'], [59.99, { unit: 'clock' }, '0:59.9', 0.1], [3723.4, { unit: 'clock' }, '1:02:03.4'], [75.256, { unit: 'clock', digits: 2 }, '1:15.25', 0.01], [-5, { unit: 'clock', digits: 0 }, '−0:05'],
  [62.5, { unit: 'time', fps: 30 }, '01:02:15'], [10, { unit: 'time', fps: 25 }, '00:10:00'], [3600, { unit: 'time', fps: 24 }, '1:00:00:00'], [59.999, { unit: 'time', fps: 25 }, '00:59:24', 0.04],
  [600.6, { unit: 'time', fps: 29.97 }, '10:00:00'], [60.06, { unit: 'time', fps: 29.97 }, '01:00:00'], [60.06, { unit: 'time', fps: 29.97, drop: true }, '01:00;02'], [600, { unit: 'time', fps: 29.97, drop: true }, '10:00;00', 0.04], [3600, { unit: 'time', fps: 59.94, drop: true }, '1:00:00;00', 0.02], [10.01, { unit: 'time', fps: 23.976 }, '00:10:00'],
];
test('a number is written, and what is written is read back', () => {
  for (const [v, spec, text, by = 1e-9] of TABLE) { is(say(v, spec), text, `${v} ${JSON.stringify(spec)}`); assert.ok(Math.abs(read(text, spec) - v) <= by, `${text} is read as ${read(text, spec)}, not ${v}`); }
});
test('what a person types is read', () => {
  for (const [text, spec, v] of [['1:30', { unit: 's' }, 90], ['1:02:03', { unit: 's' }, 3723], ['-1:30', { unit: 's' }, -90], ['5', { unit: 'bars' }, 8], ['5.3', { unit: 'bars' }, 9], ['5.3.2', { unit: 'bars' }, 9.125], ['20 R', { unit: 'pan' }, 20], ['-20', { unit: 'pan' }, -20], ['centre', { unit: 'pan' }, 0], ['1.5 kHz', { unit: 'Hz' }, 1500], ['250ms', { unit: 's' }, 0.25], ['.5 s', { unit: 'ms' }, 500], ['-inf', { floor: '−∞', min: -60, unit: 'dB' }, -60], ['-6 dB', { unit: 'dB' }, -6], ['45°', { unit: 'deg' }, 45], ['(2+3)*4', {}, 20], ['01:00;02', { unit: 'time', fps: 29.97 }, 60.06]]) near(read(text, spec), v, 1e-6);
  for (const text of ['abc', '', '1:x', '4 +', '1/0', '1e1', '1920x1080', '3 of 4']) assert.ok(Number.isNaN(read(text, { unit: 's' })), text);
});
test('every frame of a rate has a number of its own, one after the other, and is read back', () => {
  for (const [fps, drop] of [[23.976, false], [25, false], [29.97, false], [29.97, true], [59.94, false], [59.94, true]]) {
    const real = Math.round(fps) / (fps % 1 ? 1.001 : 1), seen = new Set();
    for (let f = 0; f < 80000; f += f % 1700 < 80 ? 1 : 97) {
      const text = timecode(f / real, fps, drop);
      assert.ok(!seen.has(text), `${text} twice at ${fps}`); seen.add(text); near(read(text, { unit: 'time', fps, drop }) * real, f, 0.01);
      if (drop && /^\d\d:[^0]\d?|:00;0[0-3]$/.test(text) && /\d:00;0[01]$/.test(text)) assert.match(text, /0:00;0[01]$/);
    }
  }
});
test('tapers go there and back, and a log range may not touch 0', () => {
  for (const spec of [{ min: 20, max: 20000, taper: 'log' }, { min: -60, max: 6, taper: 'db' }, { min: 0, max: 10, taper: 'skew', skew: 0.5 }, { min: -10, max: 10, taper: 'skew', skew: 2 }, { min: 0, max: 1000, taper: 'log' }, { min: 5, max: 5 }]) for (const p of [0, 0.25, 0.5, 1]) { const v = fromPosition(p, spec); assert.ok(Number.isFinite(v)); if (spec.max > spec.min) near(toPosition(v, spec), p, 1e-9); }
  near(toPosition(2.5, { min: 0, max: 10, taper: 'skew', skew: 0.5 }), 0.5, 1e-9); near(fromPosition(0.5, { min: 0, max: 1000, taper: 'log' }), 500, 1e-9);
});
test('a place is kept for the longest number of a range', () => {
  is(fixed({ min: 0, max: 100, unit: '%' }), 4); is(fixed({ min: -100, max: 100, unit: 'pan' }), 5); is(fixed({ min: 20, max: 20000, unit: 'Hz' }), 8); is(fixed({ min: 0, max: Infinity }), 0);
});

const KNOB = '<pro-knob id="k" label="Mix" value="50" default="20"></pro-knob>';
test('where the app writes a share as a percentage, a percentage is typed', async () => {
  await t.put('<pro-slider id="s" label="Grain" min="0" max="1" step="0.01" value="0.4"></pro-slider><pro-knob id="k" label="Pad" min="0" max="0.125" step="0.001" value="0.05"></pro-knob><pro-knob id="t" label="Turn" min="-180" max="180" value="20"></pro-knob><pro-knob id="c" label="Contrast" min="-1" max="1" step="0.01"></pro-knob>');
  await t.run(() => { const by = (v) => `${Math.round(v * 100)}%`; document.querySelector('#s').format = by; document.querySelector('#k').format = by; document.querySelector('#t').format = (v) => `${v}°`; document.querySelector('#c').format = (v) => `${Math.round(v * 100)}`; });
  // Opened and left as it is, it stays what it was.
  await t.click('#s', '.typed'); await t.key('Enter'); is(await t.get('#s', 'value'), 0.4);
  for (const [id, text, to] of [['#s', '65', 0.65], ['#s', '7%', 0.07], ['#k', '12', 0.12], ['#t', '45', 45], ['#c', '-40', -0.4]]) { await t.click(id, '.typed'); await t.page.keyboard.type(text); await t.key('Enter'); near(await t.get(id, 'value'), to, 1e-9); }
});
for (const [tag, px] of [['pro-knob', 20], ['pro-slider', 20], ['pro-fader', 20]]) test(`a controlled ${tag} stands where the app has it, and asks for the rest`, async () => {
  await t.put(`<${tag} id="k" label="Mix" value="50" min="0" max="100" step="1" taper="linear" default="20" controlled style="${tag === 'pro-fader' ? 'height: 200px' : 'width: 200px'}"></${tag}>`);
  await t.focus('#k'); await t.key('ArrowUp'); const now = () => t.get('#k', 'value'); is(await now(), 50); await t.key('ArrowUp'); await t.wait(600); is(await now(), 50); eq((await t.said('input', 'change')).map((s) => s.value ?? [s.from, s.to]), [51, [50, 51]]);
  // An app that answers with a rounder number gets that one, also under the hand.
  await t.run(() => { const k = document.querySelector('#k'); k.addEventListener('input', () => { k.value = Math.round(k.value / 10) * 10; }); });
  const at = await t.at('#k', tag === 'pro-knob' ? '.dial' : tag === 'pro-slider' ? '.thumb.last' : '.cap'); await t.dragBy(at, tag === 'pro-fader' ? 0 : px, tag === 'pro-fader' ? -px : 0); await t.wait(30); assert.ok(await now() > 50 && await now() % 10 === 0, `${await now()}`);
});
test('a knob holds one of a few names', async () => {
  await t.put('<pro-knob id="k" label="Filter" choices="LP, BP, HP" value="0"></pro-knob>'); await t.focus('#k'); await t.key('ArrowUp');
  eq([await t.get('#k', 'value'), await t.get('#k', 'text'), await attr('#k', '.dial', 'aria-valuetext')], [1, 'BP', 'BP']); is(await part('#k', '.ticks', (el) => el.children.length), 3);
  const at = await t.at('#k', '.dial'); await t.page.mouse.move(at.x, at.y); await t.page.mouse.wheel(0, -120); is(await t.get('#k', 'value'), 2); await settle();
  await t.click('#k', '.typed'); await t.key('Home', 'Enter'); eq([await t.get('#k', 'text'), await t.focused()], ['LP', 'pro-knob#k']);
});
test('a knob with two places is flipped by a click or Enter', async () => {
  await t.put('<pro-knob id="k" label="Phase" choices="Normal,Inverted" value="0"></pro-knob>'); await history();
  await t.click('#k', '.dial'); is(await t.get('#k', 'text'), 'Inverted'); await settle(); eq(await changes(), [[0, 1]]); await undo(); is(await t.get('#k', 'value'), 0);
  await t.focus('#k'); await t.key('Enter'); is(await t.get('#k', 'value'), 1);
  await t.dragBy(await t.at('#k', '.dial'), 0, 120); is(await t.get('#k', 'value'), 0);
});
test('where a knob stands this moment costs one path and no drawing', async () => {
  await t.put('<pro-knob id="k" label="Cutoff" value="50" mod-below="10" mod-above="20" state="modulated automated"></pro-knob>');
  const [draws, first, last, swing] = await t.run(async () => { const k = document.querySelector('#k'), at = () => k.shadowRoot.querySelector('.now').getAttribute('d'); let n = 0; const old = k.draw; k.draw = () => { n += 1; old.call(k); }; k.now = 10; const a = at(); for (let i = 0; i < 60; i += 1) k.now = 20 + i; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return [n, a, at(), k.shadowRoot.querySelector('.swing').getAttribute('d')]; });
  is(draws, 0); assert.notEqual(first, last); assert.ok(swing);
  is(await attr('#k', '.dial', 'aria-description'), 'Modulated. Automated'); is(await part('#k', '.state', (el) => el.children.length), 2);
  await t.run(() => { const k = document.querySelector('#k'); k.setMod({ below: 5, above: 0, now: null }); k.state = 'automated overridden'; }); await t.wait(40);
  eq([await t.get('#k', 'modBelow'), await attr('#k', '.now', 'd'), await attr('#k', '.dial', 'aria-description')], [5, '', 'Moved by hand, automation waits']);
});
test('a small knob is as easy to take, and a compact one shows its whole number', async () => {
  await t.put('<div style="padding:40px"><pro-knob id="k" size="28" compact label="Cutoff" min="20" max="20000" taper="log" unit="Hz" value="12400"></pro-knob></div>');
  is(await part('#k', '.typed', (el) => getComputedStyle(el).opacity), '0'); const at = await t.at('#k', '.dial'); is(at.w, 28); await t.page.mouse.move(at.x, at.y);
  is(await part('#k', '.typed', (el) => getComputedStyle(el).opacity), '1'); is(await part('#k', '.typed', (el) => el.textContent), '12.4 kHz'); assert.ok(await part('#k', '.typed', (el) => el.scrollWidth <= el.clientWidth + 1));
  // The whole of it is dragged up and down: there is no ring to take.
  await t.dragBy({ x: at.x + 12, y: at.y }, 0, -20); assert.ok(await t.get('#k', 'value') > 20000 * 0.9);
  assert.ok(await part('#k', '.dial', (el) => { const r = el.getBoundingClientRect(); return el.getRootNode().elementFromPoint(r.x - 2, r.y + 14) === el; }));
});
test('the short name stands where the whole one does not fit', async () => {
  await t.put('<pro-knob id="k" label="Feedback amount" short="Fdbk"></pro-knob><pro-knob id="w" label="Mix" short="M"></pro-knob><pro-knob id="n" label="Send" value="5" hide-label hide-value></pro-knob>'); await t.wait(60);
  eq([await part('#k', '.name', (el) => el.textContent), await part('#w', '.name', (el) => el.textContent)], ['Fdbk', 'Mix']); is(await attr('#k', '.dial', 'aria-label'), 'Feedback amount');
  eq([(await t.at('#n', '.label')).h, (await t.at('#n', '.typed')).h, await attr('#n', '.dial', 'aria-label'), await attr('#n', '.dial', 'aria-valuetext')], [0, 0, 'Send', '5']);
});

const zero = (sel) => t.run((s) => { const f = document.querySelector(s), m = f.querySelector('pro-meter'), slot = f.shadowRoot.querySelector('.slot').getBoundingClientRect(), bar = m.shadowRoot.querySelector('.bar').getBoundingClientRect(), p = f.scale(0); return [slot.bottom - slot.height * p, bar.bottom - bar.height * p, bar.height - slot.height]; }, sel);
test('0 dB of a fader and of the meter in it are level', async () => {
  for (const high of [80, 140, 300]) { await t.put(`<div style="height:${high}px"><pro-fader id="f" label="Drums" style="height:100%"><pro-meter slot="meter" level="-6"></pro-meter><pro-meter slot="meter" level="-9"></pro-meter></pro-fader></div>`); await t.wait(80); const [a, b, more] = await zero('#f'); near(a, b, 1); near(more, 0, 1); }
});
test('a flat fader goes to the right, and says so', async () => {
  await t.put('<pro-fader id="f" flat label="Level" value="-20" style="width:400px"></pro-fader>'); is(await attr('#f', '.body', 'aria-orientation'), 'horizontal'); const c = await t.at('#f', '.cap'), v = await t.get('#f', 'value');
  await t.drag(c, { x: c.x + 60, y: c.y }, { hold: true }); near((await t.at('#f', '.cap')).x, c.x + 60, 1.5); await t.page.mouse.up(); assert.ok(await t.get('#f', 'value') > v);
});
test('a fader stops at its limit and says why', async () => {
  await t.put('<pro-fader id="f" label="Level" value="-20" limit="0" limit-why="The master is full"></pro-fader>'); await t.focus('#f'); await t.key('End'); is(await t.get('#f', 'value'), 0);
  await t.set('#f', { value: -20 }); await t.wait(30); await t.dragBy(await t.at('#f', '.cap'), 0, -300); is(await t.get('#f', 'value'), 0); eq([await attr('#f', '.body', 'aria-valuemax'), await attr('#f', '.limit', 'data-pro-tip')], ['0', '0.0 dB is the most|The master is full']);
});
test('a fader ends at its least, and the meter beside it goes on below that', async () => {
  await t.put('<pro-fader id="f" label="Level" value="0" least="-12"><pro-meter slot="meter" level="-30"></pro-meter></pro-fader>'); await t.focus('#f'); await t.key('Home'); is(await t.get('#f', 'value'), -12); is(await attr('#f', '.body', 'aria-valuemin'), '-12');
  await t.set('#f', { value: 0 }); await t.wait(30); const s = await t.at('#f', '.slot'); await t.dragBy(await t.at('#f', '.cap'), 0, 300); is(await t.get('#f', 'value'), -12);
  const c = await t.at('#f', '.cap'), cut = await t.run(() => parseFloat(getComputedStyle(document.querySelector('#f').shadowRoot.querySelector('.slot')).clipPath.split(' ')[2])); near(c.y, s.b - (s.b - s.t) * cut / 100, 1.5); is(await t.run(() => document.querySelector('#f pro-meter').min), -60);
  await t.set('#f', { flat: true }); await t.wait(30); assert.match(await t.run(() => document.querySelector('#f').shadowRoot.querySelector('.slot').style.clipPath), /^inset\(0(px)? 0(px)? 0(px)? \d/);
});
test('the marks of a fader never stand on each other', async () => {
  await t.put('<div id="h"><pro-fader id="f" style="height:100%"></pro-fader></div>'); let most = 0;
  for (let high = 24; high <= 300; high += 12) {
    const [n, worst] = await t.run(async (h) => { document.querySelector('#h').style.height = `${h}px`; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))); const y = [...document.querySelector('#f').shadowRoot.querySelectorAll('.mark')].map((m) => { const r = m.getBoundingClientRect(); return r.y + r.height / 2; }).sort((a, b) => a - b); return [y.length, Math.min(99, ...y.slice(1).map((v, i) => v - y[i]))]; }, high);
    assert.ok(worst >= 11.5, `${worst} apart at ${high}`); most = Math.max(most, n);
  }
  is(most, 6);
});
test('a crossfader goes back to its middle, a press beside a cap moves nothing, and jump comes', async () => {
  await t.put('<pro-fader id="f" flat ends="A,B" min="-1" max="1" step="0.01" default="0" value="0.6" taper="linear" unit="pan" pan-range="1" marks="" style="width:300px"></pro-fader>'); is(await t.get('#f', 'text'), 'R 60'); await t.double('#f', '.cap'); is(await t.get('#f', 'value'), 0); eq(await changes(), [[0.6, 0]]);
  const b = await t.at('#f', '.slot'); await t.page.mouse.click(b.l + 20, b.y); is(await t.get('#f', 'value'), 0); await t.set('#f', { press: 'jump' }); await t.page.mouse.click(b.l + b.w / 4, b.y); near(await t.get('#f', 'value'), -0.5, 0.02);
});

test('a slider may be taken where it stands', async () => {
  await t.put('<pro-slider id="s" label="Mix" value="20" press="take" style="width:400px"></pro-slider>'); const r = await t.at('#s', '.track'); await t.page.mouse.click(r.x, r.y); is(await t.get('#s', 'value'), 20); await t.dragBy(r, r.w / 4, 0); near(await t.get('#s', 'value'), 45.5, 2);
});
test('a stop takes hold from near by, unless a key says no', async () => {
  await t.put('<pro-slider id="s" label="Speed" stops="Slow:.5 Normal:1 Fast:2" min="0" max="2" step="0.01" value="0.2" style="width:500px"></pro-slider>'); const r = await t.at('#s', '.track'), x = (v) => r.l + 4 + (r.w - 8) * v / 2;
  await t.page.mouse.click(x(1) + 5, r.y); eq([await t.get('#s', 'value'), await t.get('#s', 'text')], [1, 'Normal']); await settle();
  await t.page.mouse.click(x(1) + 14, r.y); assert.notEqual(await t.get('#s', 'value'), 1); await settle();
  await t.page.mouse.move(x(1.5), r.y); await t.page.mouse.down(); await t.page.mouse.move(x(1.5) - 4, r.y); await t.page.keyboard.down('Control'); await t.page.mouse.move(x(1) + 1, r.y, { steps: 4 }); assert.notEqual(await t.get('#s', 'value'), 1); await t.page.keyboard.up('Control'); await t.page.mouse.move(x(1), r.y); is(await t.get('#s', 'value'), 1); await t.page.mouse.up();
  await t.focus('#s'); await t.key('PageUp'); is(await t.get('#s', 'value'), 2); await t.key('PageDown', 'PageDown'); is(await t.get('#s', 'value'), 0.5); await t.key('Enter'); await t.page.keyboard.type('fast'); await t.key('Enter'); is(await t.get('#s', 'value'), 2);
});
test('a jump and the reset after it are one change', async () => {
  await t.put('<pro-slider id="s" label="Mix" value="20" default="50" style="width:400px"></pro-slider>'); await history(); const r = await t.at('#s', '.track'); await t.page.mouse.dblclick(r.l + r.w * 0.9, r.y); await settle(); is(await t.get('#s', 'value'), 50); eq(await changes(), [[20, 50]]); await undo(); is(await t.get('#s', 'value'), 20);
});
const RANGE = '<pro-slider id="s" label="Part" low="20" high="60" gap="5" name="part" style="width:400px"></pro-slider>', ends = () => t.run(() => { const s = document.querySelector('#s'); return [s.low, s.high]; });
test('a slider with two ends keeps their distance, and lets neither pass', async () => {
  await t.put(`<form id="form">${RANGE}</form>`); await history(); const r = await t.at('#s', '.track'), x = (v) => r.l + 4 + (r.w - 8) * v / 100;
  await t.drag({ x: x(40), y: r.y }, { x: x(50), y: r.y }); const [a, b] = await ends(); near(a, 30, 1.5); is(b - a, 40);
  eq((await t.said('change')).map(({ from, to }) => [from, to]), [[{ low: 20, high: 60 }, { low: a, high: b }]]); await undo(); eq(await ends(), [20, 60]);
  await t.drag({ x: x(20), y: r.y }, { x: x(90), y: r.y }); eq(await ends(), [55, 60]); await undo();
  await t.drag({ x: x(40), y: r.y }, { x: x(99), y: r.y }); eq(await ends(), [60, 100]); await undo();
  await t.page.mouse.click(x(80), r.y); near((await ends())[1], 80, 1); await settle(); is((await ends())[0], 20);
  eq(await t.run(() => [...new FormData(document.querySelector('#form')).values()]), [`20,${(await ends())[1]}`]);
});
test('each end of a slider is a slider, by keys and by a number', async () => {
  await t.put(RANGE); eq(await t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('[role=slider]')].map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-valuenow'), e.getAttribute('aria-valuemin'), e.getAttribute('aria-valuemax')])), [['Part, from', '20', '0', '55'], ['Part, to', '60', '25', '100']]);
  await t.key('Tab', 'ArrowRight', 'Tab', 'ArrowLeft'); eq(await ends(), [21, 59]); await settle(); is((await t.said('change')).length, 1); await t.key('Enter'); await t.page.keyboard.type('10 - 30'); await t.key('Enter'); eq([await ends(), await t.get('#s', 'text')], [[10, 30], '10 – 30']);
  await t.dragBy(await t.at('#s', '.fill'), 40, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await ends(), [10, 30]);
});
test('the words in a bar are read on both halves of it', async () => {
  await t.put('<div style="background:var(--pro-panel)"><pro-slider id="s" inside label="Exposure" value="50" style="width:200px"></pro-slider></div>');
  // Letter by letter, as they are drawn, against the worst of what stands behind each.
  for (const scheme of ['graphite', 'paper']) {
    await t.run(async (s) => { document.documentElement.dataset.proScheme = s; await new Promise((r) => setTimeout(r, 250)); }, scheme);
    const [seen] = await t.reads('#s'); assert.match(seen.text, /Exposure.*50/); assert.ok(seen.least >= 4.5, `${seen.least} of ${seen.at} in ${scheme}`);
  }
  await t.click('#s', '.typed'); await t.page.keyboard.type('30'); await t.key('Enter'); is(await t.get('#s', 'value'), 30); await t.dragBy(await t.at('#s', '.typed'), -40, 0); near(await t.get('#s', 'value'), 10, 2);
});
test('a slider with its name in it keeps its name, its number and its thumb apart at every value, and is dragged wherever it is taken', async () => {
  // A letter that is cut away at the end of a long name is not drawn, so what is measured is no wider than its box.
  const drawn = () => t.run(() => { const q = document.querySelector('#s').shadowRoot, on = (sel) => { const el = q.querySelector(sel), r = document.createRange(), b = el.getBoundingClientRect(); r.selectNodeContents(el); const w = r.getBoundingClientRect(); return { l: Math.max(w.left, b.left), r: Math.min(w.right, b.right), t: w.top, b: w.bottom }; }, box = (sel) => { const { left: l, right: r, top, bottom: b } = q.querySelector(sel).getBoundingClientRect(); return { l, r, t: top, b }; };
    return { name: on('.name'), number: on('.typed'), thumb: box('.thumb.last'), fill: box('.fill'), line: box('.rail') }; }), meet = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  for (const px of [240, 130, 100]) {
    await t.put(`<div style="padding:40px"><pro-slider id="s" inside label="Colour temperature" value="0" min="0" max="100" unit="%" style="width:${px}px"></pro-slider></div>`);
    for (const value of [0, 12, 35, 50, 73, 88, 100]) { await t.set('#s', { value }); await t.wait(20); const { name, number, thumb, fill, line } = await drawn(), mid = (thumb.l + thumb.r) / 2, w = thumb.r - thumb.l, say_ = `${px} wide, at ${value}`; eq([['name', name, number], ...[['the thumb', thumb], ['the line', line], ['its fill', fill]].flatMap(([n, b]) => [[`${n} in the name`, name, b], [`${n} in the number`, number, b]])].filter(([, a, b]) => meet(a, b)).map(([n]) => n), [], say_); assert.ok(Math.abs(fill.r - mid) <= 1, `${say_} the line ends at ${fill.r} and the thumb is at ${mid}`); near((thumb.l - line.l) / (line.r - line.l - w) * 100, value, 1.5); }
  }
  await t.set('#s', { value: 50 }); await t.run(() => { document.querySelector('#s').style.width = '240px'; }); await t.wait(60); const [box_, number] = [await t.at('#s'), (await drawn()).number];
  for (const [where, x, y] of [['its name', box_.l + 20, box_.t + 5], ['its upper edge', box_.x, box_.t + 1], ['its lower edge', box_.x, box_.b - 2], ['its number', number.r - 6, number.t + 5]]) { await t.set('#s', { value: 50 }); await settle(); const was = (await t.said('change')).length; await t.dragBy({ x, y }, where === 'its number' ? -48 : 48, 0); const now = await t.get('#s', 'value'); const to = where === 'its number' ? 29 : (x + 48 - box_.l) / 2.4; assert.ok(Math.abs(now - to) <= 4, `by ${where} it goes to ${now} and not to ${to}`); is((await t.said('change')).length, was + 1, where); }
  // What is off is grey, its name too.
  await t.set('#s', { disabled: true }); await t.wait(60); is(await t.style('#s', '.name', 'color'), await t.style('#s', '.typed', 'color'));
});

const FIELD = '<pro-field id="f" label="Width" value="100" min="0" max="500" unit="px" style="width:260px"></pro-field>';
test('what is not a number is said, and changes nothing', async () => {
  await t.put(`${FIELD}<input id="e">`); await t.key('Tab'); await t.page.keyboard.type('abc'); await t.key('Tab'); is(await t.get('#f', 'value'), 100); const line = await part('#f', '.under', (el) => [el.getAttribute('role'), el.textContent]); is(line[0], 'alert'); assert.match(line[1], /“?"?abc"?”? is not a number, so nothing changed/); is(await attr('#f', 'input', 'aria-invalid'), 'true'); eq(await changes(), []);
  await t.focus('#f'); await t.page.keyboard.type('120'); await t.key('Enter'); eq([await part('#f', '.under', (el) => el.textContent), await attr('#f', 'input', 'aria-invalid')], ['', 'false']);
  await t.page.keyboard.type('900'); await t.key('Enter'); is(await t.get('#f', 'value'), 500); assert.match(await part('#f', '.under', (el) => el.textContent), /500 px is the most/);
  await t.set('#f', { wrong: 'The clip is shorter' }); await t.wait(30); eq([await part('#f', '.under', (el) => el.textContent), await attr('#f', 'input', 'aria-invalid')], ['The clip is shorter', 'true']);
});
test('a page that reads what is typed by a way of its own says why it is not taken, and what it answers is taken as it is', async () => {
  await t.put(FIELD); await t.run(() => { document.querySelector('#f').read = (text, v) => (Number.isNaN(v) ? `${text}: no number here.` : v > 300 ? `The clip is 300 px wide, and ${v} is more.` : text === 'half' ? 150 : v); });
  const under = () => part('#f', '.under', (el) => [el.textContent, el.classList.contains('bad')]), type = async (text) => { await t.focus('#f'); await t.page.keyboard.type(text); await t.key('Enter'); };
  await type('400'); eq([await under(), await t.get('#f', 'value')], [['The clip is 300 px wide, and 400 is more.', true], 100]); await type('abc'); eq(await under(), [['abc: no number here.', true]][0]); eq(await changes(), []);
  await type('33.333'); eq([await under(), await t.get('#f', 'value')], [['', false], 33.333]); await t.page.keyboard.type('900'); await t.key('Enter'); is((await under())[0], 'The clip is 300 px wide, and 900 is more.'); is(await t.get('#f', 'value'), 33.333);
  // While it is typed the word waits for the hand to rest, and what is no number is red at once.
  await t.page.keyboard.type('40'); await t.page.keyboard.type('0'); is(await attr('#f', 'input', 'aria-invalid'), 'false'); await t.wait(700); eq([await attr('#f', 'input', 'aria-invalid'), (await under())[0]], ['true', 'The clip is 300 px wide, and 400 is more.']); await t.page.keyboard.type('?'); eq([await attr('#f', 'input', 'aria-invalid'), (await under())[0]], ['true', '']); await t.key('Escape'); is(await t.get('#f', 'value'), 33.333);
});
test('what such a page answers is taken between two steps too, as a whole number where there are only whole ones', async () => {
  await t.put(FIELD.replace('label', 'step="50" whole label')); const type = async (text) => { await t.focus('#f'); await t.page.keyboard.type(text); await t.key('Enter'); return t.get('#f', 'value'); };
  is(await type('321'), 300, 'without a way to read of its own it goes by its steps'); await t.run(() => { document.querySelector('#f').read = (text, v) => v; }); eq([await type('321'), await type('72.4')], [321, 72]);
  const f = await t.at('#f', 'input'); await t.key('Escape'); await t.run(() => document.activeElement.blur()); await t.drag(f, { x: f.x + 20, y: f.y }); is(await t.get('#f', 'value') % 50, 0, 'a drag goes by its steps');
});
test('a field with a placeholder can be left empty, and goes on from its number', async () => {
  await t.put(FIELD.replace('label', 'placeholder="none" label')); await t.key('Tab'); await t.key('Delete'); await t.key('Enter'); eq([await t.get('#f', 'mixed'), await t.get('#f', 'text')], [true, 'none']); eq(await changes(), [[100, null]]);
  await t.key('Tab'); eq([await part('#f', 'input', (el) => el.value), await attr('#f', 'input', 'aria-valuetext')], ['none', 'none']); await t.key('Shift+Tab'); is(await part('#f', 'input', (el) => el.value), ''); await t.key('Tab'); eq(await changes(), [[100, null]]);
  const f = await t.at('#f', 'input'); await t.drag(f, { x: f.x + 20, y: f.y }); assert.ok(await t.get('#f', 'value') > 100); is(await t.get('#f', 'mixed'), false); is((await changes()).length, 2);
  // Where the app keeps the number, there is none to go on from: a press puts the cursor in it, wherever it goes.
  await t.put(FIELD.replace('label', 'placeholder="none" mixed controlled label')); const g = await t.at('#f', 'input'); await t.drag(g, { x: g.x + 20, y: g.y }); eq([await t.get('#f', 'mixed'), await changes(), await t.said('input')], [true, [], []]); await t.page.keyboard.type('7'); await t.key('Enter'); eq(await changes(), [[null, 7]]);
  // Without one an emptied field is as it was.
  await t.put(FIELD); await t.key('Tab'); await t.key('Delete'); await t.key('Enter'); is(await t.get('#f', 'value'), 100); eq(await changes(), []);
});
test('Escape drops what was typed, and is the page\'s where there is nothing to drop', async () => {
  await t.put(FIELD); await t.run(() => { window.keys_ = []; window.addEventListener('keydown', (e) => window.keys_.push([e.key, e.defaultPrevented])); }); const keys = () => t.run(() => window.keys_.splice(0));
  await t.key('Tab'); await keys(); await t.page.keyboard.type('250'); await t.key('Escape'); eq([await t.get('#f', 'value'), await keys()], [100, []]); await t.focus('#f'); await t.key('Escape'); eq([await t.get('#f', 'value'), await keys()], [100, [['Escape', false]]]);
  await t.key('ArrowUp'); is(await t.get('#f', 'value'), 101); await t.key('Escape'); eq([await t.get('#f', 'value'), await keys()], [100, []]);
});
test('grab says whether a number was written', async () => {
  await t.put(FIELD); const grabs = async () => (await t.said('grab')).map((e) => Boolean(e.typed)), f = await t.at('#f', 'input');
  await t.key('Tab'); await t.page.keyboard.type('120'); await t.key('Enter'); eq(await grabs(), [true]); await t.key('ArrowUp'); await settle(); await t.key('Tab'); await t.drag(f, { x: f.x + 20, y: f.y }); eq(await grabs(), [true, false, false]);
});
test('the reason goes with a press elsewhere, and comes only when the pointer is up', async () => {
  await t.put(`${FIELD}<button id="b">Elsewhere</button>`); const f = await t.at('#f', 'input'), text = () => part('#f', '.under', (el) => el.textContent); await t.page.mouse.click(f.x, f.y); await t.page.keyboard.type('abc'); const b = await t.at('#b');
  await t.page.mouse.move(b.x, b.y); await t.page.mouse.down(); await t.wait(40); is(await text(), ''); await t.page.mouse.up(); await t.wait(40); assert.match(await text(), /abc/); await t.click('#b'); is(await text(), '');
});
test('past an end the way back answers at once', async () => {
  await t.put(FIELD.replace('500', '200')); const at = await t.at('#f', 'input'); await t.drag(at, { x: at.x, y: at.y - 300 }, { hold: true }); is(await t.get('#f', 'value'), 200); await t.page.mouse.move(at.x, at.y - 300); assert.ok(await t.get('#f', 'value') < 200); await t.page.mouse.up(); is((await changes()).length, 1);
});
test('a held plus goes on, and is one change', async () => {
  await t.put(FIELD.replace('unit', 'steps unit')); await history(); const b = await t.at('#f', '.more'); assert.ok(b.w >= 24 && b.h >= 22); await t.page.mouse.move(b.x, b.y); await t.page.mouse.down(); await t.wait(1000); await t.page.mouse.up(); const v = await t.get('#f', 'value'); assert.ok(v > 104 && v < 115, `${v}`); await settle(); eq(await changes(), [[100, v]]); await undo(); is(await t.get('#f', 'value'), 100);
  await t.set('#f', { value: 0 }); await t.wait(30); is(await attr('#f', '.less', 'aria-disabled'), 'true'); await t.click('#f', '.less'); is(await t.get('#f', 'value'), 0);
});
test('of a few numbers it takes the nearest', async () => {
  await t.put('<pro-field id="f" label="Rate" allowed="24 25 30 60" value="25" unit="fps"></pro-field>'); await t.key('Tab'); await t.page.keyboard.type('29'); await t.key('Enter'); is(await t.get('#f', 'value'), 30); assert.match(await part('#f', '.under', (el) => el.textContent), /30/); await t.key('ArrowUp'); is(await t.get('#f', 'value'), 60); await t.key('ArrowDown', 'ArrowDown', 'ArrowDown'); is(await t.get('#f', 'value'), 24);
});
test('the keyframe buttons say what to do, by a click and by keys', async () => {
  await t.put('<pro-field id="f" label="Opacity" keyframe="here" value="80" unit="%"></pro-field><button id="after">After</button>'); await t.click('#f', '.diamond'); await t.click('#f', '.keys button'); await t.click('#f', '.keys button:last-child'); eq((await t.said('keyframe')).map((k) => k.do), ['remove', 'previous', 'next']); is(await attr('#f', '.diamond', 'aria-label'), 'Remove the keyframe');
  await t.set('#f', { keyframe: 'between' }); await t.put('<pro-field id="f" label="Opacity" keyframe="between" value="80" unit="%"></pro-field><button id="after">After</button>');
  const inside = () => t.run(() => document.activeElement.shadowRoot?.activeElement?.getAttribute('aria-label') ?? document.activeElement.id); await t.key('Tab'); is(await inside(), 'Opacity'); await t.key('Tab'); is(await inside(), 'Add a keyframe'); await t.key('Enter', 'ArrowRight', 'Enter'); eq((await t.said('keyframe')).map((k) => k.do), ['add', 'next']); await t.key('Tab'); is(await inside(), 'after');
});
test('an inherited number is set here, and put back', async () => {
  await t.put('<pro-field id="f" label="Tempo" inherited="From the project" value="120"></pro-field>'); await history(); is(await attr('#f', 'input', 'aria-description'), 'From the project'); await t.key('Tab', 'ArrowUp'); await settle(); eq(await changes(), [[null, 121]]); is(await t.get('#f', 'own'), true);
  await t.click('#f', '.dot'); eq((await changes())[1], [121, null]); eq([await t.get('#f', 'value'), await t.get('#f', 'own')], [120, false]); await undo(); eq([await t.get('#f', 'value'), await t.get('#f', 'own')], [121, true]); await undo(); eq([await t.get('#f', 'value'), await t.get('#f', 'own')], [120, false]);
});
test('a field may be read and not set, told while it is typed, and only go one way', async () => {
  await t.put('<pro-field id="f" label="Rate" readonly value="48000"></pro-field>'); await t.dragBy(await t.at('#f', 'input'), 0, -40); await t.click('#f', 'input'); await t.page.mouse.wheel(0, -100); await t.wait(40); await t.key('Tab', 'ArrowUp', '5', 'Enter'); eq([await t.get('#f', 'value'), await attr('#f', 'input', 'aria-readonly')], [48000, 'true']);
  await t.put(FIELD.replace('unit', 'while-typing unit')); await t.key('Tab'); await t.page.keyboard.type('12'); eq((await t.said('input')).map((i) => i.value), [1, 12]); eq(await changes(), []); await t.key('Enter'); eq(await changes(), [[100, 12]]);
  await t.put(FIELD.replace('unit', 'axis="x" travel="100" unit')); const at = await t.at('#f', 'input'); await t.dragBy(at, 0, -40); is(await t.get('#f', 'value'), 100); await t.dragBy(at, 10, 0); is(await t.get('#f', 'value'), 150);
});

const PAD = '<pro-pad id="p" label="Space" x="40" y="-30" default-x="10" default-y="20" style="width:240px"></pro-pad>', xy = () => t.run(() => { const p = document.querySelector('#p'); return [p.x, p.y]; });
test('a pad goes back to where it rests, in one change', async () => {
  await t.put(PAD); await history(); const a = await t.at('#p', '.area'); await t.page.mouse.dblclick(a.l + 20, a.t + 20); await settle(); eq(await xy(), [10, 20]); eq(await changes(), [[{ x: 40, y: -30 }, { x: 10, y: 20 }]]); await undo(); eq(await xy(), [40, -30]);
  await t.run(() => document.querySelector('#p').focus()); await t.key('Delete'); eq(await xy(), [10, 20]);
});
test('the whole puck stays inside, and Escape puts both back', async () => {
  await t.put(PAD); await t.run(() => { const p = document.querySelector('#p'); p.x = 41.3; p.y = 7.7; }); const a = await t.at('#p', '.area'); await t.drag({ x: a.x, y: a.y }, { x: a.r + 60, y: a.t - 60 }, { hold: true }); eq(await xy(), [100, 100]); const d = await t.at('#p', '.dot'), p = await t.at('#p', '.pad'); assert.ok(d.r <= p.r && d.t >= p.t); await t.key('Escape'); await t.page.mouse.up(); eq(await xy(), [41.3, 7.7]); eq(await changes(), []);
});
test('a pad is two sliders for a reader, and one stop for Tab', async () => {
  await t.put(`${PAD}<button id="after">After</button>`); const seen = () => t.run(() => [...document.querySelector('#p').shadowRoot.querySelectorAll('[role=slider]')].map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-valuenow')])); eq(await seen(), [['Space, X', '40'], ['Space, Y', '-30']]); is(await attr('#p', '.pad', 'aria-roledescription'), 'two-way pad');
  await t.key('Tab', 'ArrowRight', 'ArrowUp', 'ArrowUp', 'Shift+ArrowRight', 'PageDown'); near((await xy())[0], 41.1, 1e-9); is((await xy())[1], -38); await settle(); is((await changes()).length, 1); await t.key('End'); is((await xy())[0], 100); await t.key('Tab'); is(await t.focused(), 'button#after');
});
test('both numbers of a pad are typed, Tab between them', async () => {
  await t.put(PAD); await t.click('#p', '.one.x .typed'); await t.page.keyboard.type('-12'); await t.key('Tab'); await t.page.keyboard.type('33'); await t.key('Enter'); eq(await xy(), [-12, 33]); is((await changes()).length, 2);
});
test('a round pad holds an angle and a distance', async () => {
  await t.put('<pro-pad id="p" label="Light" round></pro-pad>'); const a = await t.at('#p', '.area'); await t.page.mouse.click(a.r, a.y); await settle(); eq((await t.said('change'))[0].to, { x: 100, y: 0, angle: 90, distance: 1 }); await t.page.mouse.click(a.x, a.t - 5); eq(await t.run(() => { const p = document.querySelector('#p'); return [p.angle, p.distance]; }), [0, 1]);
  await t.set('#p', { angle: 45, distance: 0.5 }); near(await t.get('#p', 'x'), 35.36, 0.01); await t.set('#p', { x: 0, y: -50 }); eq(await t.run(() => { const p = document.querySelector('#p'); return [p.angle, p.distance]; }), [180, 0.5]);
});
test('a pad is taken where it stands, sends both numbers, and is off with a reason', async () => {
  await t.put(`<form id="form">${PAD.replace('label', 'press="take" name="at" label')}</form>`); const a = await t.at('#p', '.area'); await t.page.mouse.click(a.l + 5, a.t + 5); eq(await xy(), [40, -30]); await t.dragBy({ x: a.l + 5, y: a.b - 5 }, a.w / 10 - 4, 0); near((await xy())[0], 60, 1); is((await xy())[1], -30); eq(await t.run(() => [...new FormData(document.querySelector('#form')).entries()]), [['at', (await xy()).join()]]);
  await t.set('#p', { disabled: true, why: 'No clip is chosen' }); await t.page.mouse.click(a.x, a.y); eq((await t.said('refused')).map((r) => r.why), ['No clip is chosen']); is((await xy())[1], -30);
});

test('an icon is named, or only for the eye', async () => {
  const warned = []; t.page.on('console', (m) => m.type() === 'warning' && warned.push(m.text()));
  await t.put('<pro-icon id="a" name="mic" label="Microphone" size="32"></pro-icon><pro-icon id="b" name="star" filled></pro-icon><pro-icon id="c" name="nobody"></pro-icon><pro-icon id="d" name="nobody"></pro-icon><pro-icon id="e" name="star"></pro-icon>');
  eq(await t.run(() => ['a', 'b'].map((i) => { const e = document.querySelector(`#${i}`); return [e.getAttribute('role'), e.getAttribute('aria-label'), e.getAttribute('aria-hidden')]; })), [['img', 'Microphone', null], [null, null, 'true']]); is((await t.at('#a', 'svg')).w, 32);
  is(await part('#a', 'path', (el) => getComputedStyle(el).vectorEffect), 'non-scaling-stroke'); assert.ok(await part('#c', 'rect', (el) => el.getAttribute('stroke-dasharray'))); is(warned.length, 1);
  assert.notEqual(await part('#b', 'svg', (el) => el.innerHTML), await part('#e', 'svg', (el) => el.innerHTML)); await t.set('#a', { label: '' }); await t.wait(30); is(await t.run(() => document.querySelector('#a').hasAttribute('role')), false);
});

test('a page that scrolls under the pointer turns nothing, also where a wheel needs no focus', async () => {
  await t.put(`<div style="height:300px"></div><div data-pro-wheel="hover">${KNOB}</div><div style="height:2000px"></div>`); const at = await t.at('#k', '.dial'); await t.page.mouse.move(at.x, at.y - 120); await t.page.mouse.wheel(0, 120); await t.wait(200);
  near((await t.at('#k', '.dial')).y, at.y - 120, 2); await t.page.mouse.wheel(0, 30); await t.wait(120); is(await t.get('#k', 'value'), 50); assert.ok(await t.run(() => scrollY) > 120);
  const now = await t.at('#k', '.dial'); await t.page.mouse.move(now.x + 2, now.y); await t.page.mouse.wheel(0, -120); await t.wait(40); is(await t.get('#k', 'value'), 54);
});

const ALL = { knob: '.dial', fader: '.body', slider: '.track', field: 'input', pad: '.pad' };
test('all five are one stop for Tab, take keys, and are undone right after one', async () => {
  await t.put(`${Object.keys(ALL).map((k) => `<pro-${k} label="${k}" value="20" x="20" y="20"></pro-${k}>`).join('')}<button id="after">After</button>`); await history();
  for (const k of Object.keys(ALL)) { await t.key('Tab'); is(await t.focused(), `pro-${k}`); const was = await t.run((s) => JSON.stringify(document.querySelector(s).value), `pro-${k}`), v = () => t.run((s) => JSON.stringify(document.querySelector(s).value), `pro-${k}`); await t.key('ArrowUp'); assert.notEqual(await v(), was); await undo(); is(await v(), was, k); }
  await t.key('Tab'); is(await t.focused(), 'button#after');
});
test('all five show several things as mixed, and one that is off as off', async () => {
  await t.put(Object.keys(ALL).map((k) => `<pro-${k} label="${k}" mixed></pro-${k}>`).join('')); for (const k of Object.keys(ALL)) assert.match(await t.get(`pro-${k}`, 'text'), /^Mixed$/, k);
  await t.put(Object.keys(ALL).map((k) => `<pro-${k} label="${k}" disabled why="It is locked" value="20" x="20" y="20"></pro-${k}>`).join(''));
  for (const [k, sel] of Object.entries(ALL)) { const was = await t.run((s) => JSON.stringify(document.querySelector(s).value), `pro-${k}`); await t.dragBy(await t.at(`pro-${k}`, sel), 10, -30); await t.page.mouse.move(890, 690); is(await t.run((s) => JSON.stringify(document.querySelector(s).value), `pro-${k}`), was, k); } is((await t.said('refused')).length, 5); eq(await t.said('change'), []);
});

const box = () => t.run(() => [...document.querySelectorAll('[popover]')].find((b) => b.matches(':popover-open'))?.textContent ?? null);
const bar = (sel, i) => t.run(([s, n]) => { const r = document.querySelector(s).shadowRoot.querySelectorAll('.bar')[n].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, [sel, i]);
test('a pointer that rests on a bar of a meter reads its name and its value, which goes on moving', async () => {
  await t.put('<div style="padding:60px;display:flex;gap:60px"><pro-meter id="a" level="-6" rms="-18.2"></pro-meter><pro-meter id="b" level="-6" right="-9" right-rms="-20" true-peak="-0.8"></pro-meter><pro-meter id="c" unit="LUFS" loudness="-14.2"></pro-meter><pro-meter id="d" from="top" reduction="-4.2"></pro-meter><pro-meter id="e" unit="%" level="45"></pro-meter></div>');
  const over = async (s, i) => { const b = await bar(s, i); await t.page.mouse.move(b.x, b.y); await t.wait(380); return box(); };
  is(await over('#a', 0), 'Peak −6.0, RMS −18.2 dB'); await t.set('#a', { level: -3 }); await t.wait(600); is(await box(), 'Peak −3.0, RMS −18.2 dB'); await t.page.mouse.move(5, 5); is(await box(), null);
  eq([await over('#b', 0), await over('#b', 1), await over('#b', 2)], ['Left, peak −6.0 dB', 'Right, peak −9.0, RMS −20.0 dB', 'True peak −0.8 dB']); eq([await over('#c', 0), await over('#d', 0), await over('#e', 0)], ['Loudness −14.2 LUFS', 'Reduction −4.2 dB', '45%']);
  await t.wait(500); is(await box(), '45%', 'and its tip does not come as well');
});
// What stands where the number does: its words, in how many lines, and whether all of them are drawn.
const there = (sel) => part(sel, '.typed', (el) => {
  const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange(), all = []; while (words.nextNode()) if (words.currentNode.parentElement.checkVisibility({ visibilityProperty: true })) { range.selectNodeContents(words.currentNode); all.push(...[...range.getClientRects()].filter((r) => r.width)); }
  return { text: el.innerText.replace(/\s+/g, ' ').trim(), lines: new Set(all.map((r) => Math.round(r.top))).size };
});
test('what cannot be used says why in the place of its number, in two lines at most, whole in its tip and to a screen reader, and has its number again once it can', async () => {
  const LONG = 'Only one of the two microphones can be used at a time', WHY = { knob: 'The hall is not connected', fader: 'It is locked', slider: LONG, inside: 'The master is in the hands of the hall' }, all = Object.keys(WHY), tag = (k, more) => `<pro-${k === 'inside' ? 'slider inside' : k} id="${k}" label="The ${k}" value="20" unit="%" ${more}></pro-${k === 'inside' ? 'slider' : k}>`;
  await t.put(`<div style="display:flex;gap:40px;padding:40px;align-items:end">${all.map((k) => `<div style="width:${/s/.test(k) ? 250 : 60}px">${tag(k, `disabled why="${WHY[k]}"`)}</div>`).join('')}</div>`); await t.run(() => { window.ui.tips(); }); await t.wait(60);
  for (const k of all) {
    const { text, lines } = await there(`#${k}`), said = text.replace(/…$/, ''), why = WHY[k]; assert.ok(said.length > 9 && why.startsWith(said) && (said === text ? said === why : /^[\s,]/.test(why.slice(said.length))), `${k}: ${text}`);
    // It lies over neither the name nor what is turned or dragged there.
    eq(await t.run((sel) => { const q = document.querySelector(sel).shadowRoot, words = q.querySelector('.why'), range = document.createRange(); range.selectNodeContents(words); const w = range.getBoundingClientRect(); return ['.name', '.label', '.dial', '.cap', '.thumb', '.rail'].filter((s) => [...q.querySelectorAll(s)].some((el) => { const r = el.getBoundingClientRect(); return el.checkVisibility() && r.width && w.left < r.right - 0.5 && r.left < w.right - 0.5 && w.top < r.bottom - 0.5 && r.top < w.bottom - 0.5; })); }, `#${k}`), [], `the reason of the ${k} lies over these`);
    assert.ok(lines <= 2, `${k} has ${lines} lines`);
    is(await t.page.getByRole('slider', { name: `The ${k}` }).getAttribute('aria-description'), why); const p = await t.at(`#${k}`, '.typed'); await t.page.mouse.move(5, 5); await t.page.mouse.move(p.r - 9, p.y); await t.page.mouse.move(p.r - 10, p.y); await t.page.waitForFunction((w) => [...document.querySelectorAll('[role=tooltip]')].some((x) => x.matches(':popover-open') && x.shadowRoot.textContent.includes(w)), why, { timeout: 5000 }).catch(() => assert.fail(`the tip of the ${k} is without it`));
  }
  assert.ok((await there('#slider')).text.endsWith('…')); for (const k of all) await t.set(`#${k}`, { disabled: false }); await t.wait(60); for (const k of all) eq([k, (await there(`#${k}`)).text.replace(' ', ''), await t.page.getByRole('slider', { name: `The ${k}` }).getAttribute('aria-description')], [k, k === 'fader' ? '+20.0%' : '20%', null]);
});
test('a finger held on a bar reads it and clears nothing; a tap still does', async () => {
  await t.open({ hasTouch: true, isMobile: true }); const cdp = await t.context.newCDPSession(t.page), send = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: p });
  await t.put('<div style="padding:90px"><pro-meter id="a" level="1"></pro-meter></div>'); await t.set('#a', { level: -20 }); const b = await bar('#a', 0), lit = () => t.run(() => document.querySelector('#a').lit);
  await send('Start', { x: b.x, y: b.y }); await t.wait(480); assert.match(await box(), /^Peak −/); await send('End'); await t.wait(40); eq([await box(), await lit()], [null, true]); await t.page.touchscreen.tap(b.x, b.y); await t.wait(40); is(await lit(), false);
});
test('a true peak has a narrower bar of its own, there only while it is given', async () => {
  await t.put('<pro-meter id="a" level="-6"></pro-meter><pro-meter id="b" unit="LUFS" loudness="-15" true-peak="-1.2"></pro-meter>'); is((await bar('#a', 2)).w, 0); await t.set('#a', { truePeak: -0.5 }); await t.wait(60); const [one, real] = [await bar('#a', 0), await bar('#a', 2)]; assert.ok(real.w > 0 && real.w < one.w, `${real.w} of ${one.w}`);
  assert.match(await part('#b', '.read', (el) => el.textContent), /TP −1\.2/); await t.set('#a', { truePeak: null }); await t.wait(60); is((await bar('#a', 2)).w, 0);
});
test('something that broke up is striped long enough to be seen, and is said once', async () => {
  await t.put('<pro-meter id="a" flat unit="%" level="40" label="Processor"></pro-meter>'); const broke = () => part('#a', '.m', (el) => el.classList.contains('broke'));
  await t.run(() => { const m = document.querySelector('#a'); m.fault(300); m.fault(300); }); await t.wait(120); is(await broke(), true); is(await t.run(() => [...document.querySelectorAll('[aria-live], [role=status]')].map((n) => n.textContent).join('|').split('Processor broke up').length), 2); await t.wait(300); is(await broke(), false);
});
test('the colours of a meter are its own where an app sets them', async () => {
  await t.put('<div style="--pro-warm:#010203;--pro-hot:#040506;--pro-average:#070809"><pro-meter id="a" level="1" rms="-20" readout></pro-meter></div>'); eq([await t.style('#a', '.over', 'backgroundColor'), await t.style('#a', '.mean', 'backgroundColor')], ['rgb(4, 5, 6)', 'rgb(7, 8, 9)']); assert.match(await t.style('#a', '.fill', 'backgroundImage'), /rgb\(1, 2, 3\)/);
});
const under = (sel) => part(sel, '.under', (el) => el.textContent), invalid = (sel) => attr(sel, 'input', 'aria-invalid');
test('the arrows between keyframes are off at the ends with the reason, and all of them are cleared by one press', async () => {
  await t.put('<pro-field id="f" label="Opacity" keyframe="here" keyframe-ends="first" keyframe-clear value="80" unit="%"></pro-field>'); const does = async () => (await t.said('keyframe')).map((e) => e.do), sel = '.keys [data-do=previous]';
  eq([await attr('#f', sel, 'aria-disabled'), await attr('#f', sel, 'aria-description'), await attr('#f', '.keys [data-do=next]', 'aria-disabled')], ['true', 'There is none before this', 'false']);
  await t.click('#f', sel); await t.click('#f', '.keys [data-do=next]'); eq(await does(), ['next']); eq((await t.said('refused')).map((e) => e.why), ['There is none before this']);
  await t.key('End', 'Enter'); await t.click('#f', '.keys [data-do=clear]'); eq(await does(), ['next', 'clear', 'clear']);
  await t.set('#f', { keyframeEnds: 'both' }); await t.wait(30); eq([await attr('#f', sel, 'aria-disabled'), await attr('#f', '.keys [data-do=next]', 'aria-disabled')], ['true', 'true']);
  await t.set('#f', { keyframe: 'none' }); await t.wait(30); is(await attr('#f', '.keys [data-do=clear]', 'aria-disabled'), 'true'); await t.set('#f', { keyframe: 'here', keyframeEnds: '', keyframeClear: false }); await t.wait(30); is((await t.at('#f', '.keys [data-do=clear]')).w, 0);
});
test('a figure out of its range is marked while it is typed, says why after a rest, and is not sent until it fits', async () => {
  await t.put('<pro-field id="f" label="Tempo" min="20" max="300" value="120" while-typing></pro-field>'); await t.click('#f', 'input'); const sent = async () => (await t.said('input')).map((e) => e.value);
  await t.page.keyboard.type('9'); is(await invalid('#f'), 'false', 'a letter more may bring it in'); await t.page.keyboard.type('00'); is(await invalid('#f'), 'true'); eq(await sent(), [90]); is(await under('#f'), ''); await t.wait(700); is(await under('#f'), '300 is the most.');
  await t.key('Backspace', 'Backspace', 'Backspace'); await t.page.keyboard.type('9'); is(await under('#f'), ''); await t.wait(700); eq([await invalid('#f'), await under('#f')], ['true', '20 is the least.']); await t.page.keyboard.type('5'); eq([await invalid('#f'), await under('#f'), (await sent()).at(-1)], ['false', '', 95]);
  await t.page.keyboard.type('00'); await t.key('Enter'); is(await t.get('#f', 'value'), 300); eq((await changes()).at(-1), [120, 300]); is(await under('#f'), '300 is the most.'); is(await invalid('#f'), 'false');
});
test('a value that is left as it is stands dim behind its box, and is set by a press, by typing and by undo', async () => {
  await t.put('<pro-field id="f" label="Level" leaves value="-6" min="-60" max="6" unit="dB"></pro-field>'); await history(); const own = () => t.get('#f', 'own'), dim = () => t.style('#f', 'input', 'fontStyle');
  eq([await own(), await dim(), await attr('#f', '.sets', 'aria-checked')], [false, 'italic', 'false']); await t.click('#f', '.sets'); eq([await own(), await dim(), await t.get('#f', 'value')], [true, 'normal', -6]); await t.click('#f', '.sets'); eq(await changes(), [[null, -6], [-6, null]]); is(await own(), false);
  await undo(); is(await own(), true); await undo(); is(await own(), false); await t.click('#f', 'input'); await t.page.keyboard.type('-12'); await t.key('Enter', 'Tab'); eq([await own(), (await changes()).at(-1)], [true, [null, -12]]);
  await t.focus('#f'); await t.key('Shift+Tab', 'Space'); eq([await own(), await t.get('#f', 'value')], [false, -12]);
});
test('a long name under a knob is set closer and narrower before it is cut', async () => {
  await t.put('<pro-knob id="a" label="Resonance"></pro-knob><pro-knob id="b" label="Mix"></pro-knob><pro-knob id="c" label="Resonance of the filter"></pro-knob>'); const name = (s) => part(s, '.name', (el) => [el.scrollWidth <= el.clientWidth, el.style.transform, el.textContent, el.getBoundingClientRect().width <= el.parentElement.getBoundingClientRect().width + 0.5]);
  const [fits, scale, , within] = await name('#a'); eq([fits, within], [true, true]); const by = Number(scale.match(/[\d.]+/)?.[0] ?? 1); assert.ok(by >= 0.85 && by <= 1, scale); eq((await name('#b')).slice(0, 2), [true, '']); eq((await name('#c')).slice(0, 2), [false, '']);
});
test('a dense part is drawn smaller and is no harder to take, beside one that is as it was', async () => {
  const IN = '<pro-knob label="Mix" value="40"></pro-knob><pro-field label="A" value="1"></pro-field>'; await t.put(`<div id="a">${IN}</div><div id="b" data-pro-dense>${IN}</div><div data-pro-size="finger"><div id="c" data-pro-dense>${IN}</div></div>`);
  const sizes = (id) => t.run((s) => { const k = document.querySelector(`#${s} pro-knob`), d = k.shadowRoot.querySelector('.dial'), f = document.querySelector(`#${s} pro-field`), g = getComputedStyle(d, '::before'); return [k.offsetWidth, d.offsetWidth, d.offsetWidth - 2 * parseFloat(g.left), f.offsetHeight, getComputedStyle(f.shadowRoot.querySelector('.box')).borderRadius]; }, id);
  eq(await sizes('a'), [64, 40, 45, 24, '3px']); const b = await sizes('b'), c = await sizes('c'); eq([b[0], b[1], b[3], b[4]], [40, 28, 24, '0px']); assert.ok(b[2] >= 24, `${b[2]}`); assert.ok(c[2] >= 44 && c[3] === 40, `${c}`);
});
// What a token comes to as it is drawn, whatever it is written as.
const drawn = (sel, names) => t.run(([s, all]) => { const el = document.querySelector(s), probe = document.createElement('i'), pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); el.append(probe); const out = Object.fromEntries(all.map((n) => { probe.style.color = `var(--pro-${n})`; pen.fillStyle = getComputedStyle(probe).color; pen.fillRect(0, 0, 1, 1); return [n, [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3)]; })); probe.remove(); return out; }, [sel, names]);
const apart = (a, b) => { const l = (c) => { const [r, g, u] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * u; }, [x, y] = [l(a), l(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('a scheme from three colours of an app is read as the two that are here', async () => {
  const bad = []; for (const [name, ground, text, accent] of [['own', '#1a1626', '#efeaff', '#ffb454'], ['own', '#101010', '#f0f0f0', '#6fb7ff'], ['own', '#0c1f2c', '#e6f2f8', '#7fe0b0'], ['own-light', '#efe6d6', '#2a2014', '#8a3b12'], ['own-light', '#ffffff', '#111111', '#0b57d0']]) {
    await t.put(`<div id="s" data-pro-scheme="${name}" style="--pro-ground:${ground};--pro-text:${text};--pro-accent:${accent}"></div>`); const c = await drawn('#s', ['ground', 'panel', 'raised', 'sunken', 'text', 'muted', 'edge', 'accent', 'on-accent', 'warn', 'danger']);
    const check = (ink, on, least) => { const r = apart(c[ink], c[on]); if (r < least) bad.push(`${ground}: ${ink} on ${on} ${r.toFixed(2)}`); }; for (const on of ['ground', 'panel', 'raised', 'sunken']) { for (const ink of ['text', 'muted', 'accent', 'warn', 'danger']) check(ink, on, 4.5); check('edge', on, 3); } check('on-accent', 'accent', 4.5);
  } eq(bad, []);
});
test('the ring of focus, the corners of a clip, removed words and the lines of the bars take a colour or a size of their own', async () => {
  const SET = '--pro-focus:#010203;--pro-clip-round:7px;--pro-removed:#040506;--pro-grid:#ff0000'; const page = (style) => t.put(`<div style="${style}"><pro-button id="b">Go</pro-button><pro-timeline id="t" length="60" tempo="120" units="bars" style="height:140px"><pro-lane label="A"><pro-clip id="c" label="One" start="0" end="4"></pro-clip></pro-lane></pro-timeline></div>`);
  const seen = async () => { await t.focus('#b'); await t.key('Shift'); await t.wait(120); return [await t.style('#b', 'button', 'outlineColor'), await t.style('#c', '', 'borderTopLeftRadius'), await t.run(() => [...document.querySelector('#t').shadowRoot.querySelectorAll('canvas')].some((el) => { const { data } = el.getContext('2d').getImageData(0, 0, el.width, el.height); for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] < 9 && data[i + 3] > 240) return true; return false; }))]; };
  await page(''); eq(await seen(), ['rgb(127, 208, 189)', '3px', false]); await page(SET); eq(await seen(), ['rgb(1, 2, 3)', '7px', true]);
});
test('the edge of a control on a chosen line is seen, in both schemes', async () => {
  for (const scheme of ['graphite', 'paper']) { await t.put(`<div data-pro-scheme="${scheme}"><pro-list label="Takes" value="a"><pro-line id="l" value="a" selected>Take 1<pro-button id="b" slot="tools" icon="play" label="Play"></pro-button></pro-line></pro-list></div>`); await t.wait(40);
    const r = await t.run(() => { const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'), rgb = (c) => { pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3); }, b = document.querySelector('#b'); b.style.color = 'var(--pro-edge)'; return [rgb(getComputedStyle(b).color), rgb(getComputedStyle(document.querySelector('#l').shadowRoot.querySelector('.row')).backgroundColor)]; }); assert.ok(apart(...r) >= 3, `${scheme} ${apart(...r)}`); }
});
// How far around its middle a part is taken, across and up and down.
const taken = (sel, inner) => part(sel, inner, (el) => {
  const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, root = el.getRootNode(), on = (px, py) => document.elementFromPoint(px, py) === root.host && el.contains(root.elementFromPoint(px, py));
  const far = (dx, dy) => { let n = 0; while (n < 200 && on(x + dx * (n + 0.5), y + dy * (n + 0.5))) n += 0.5; return n; };
  return [far(1, 0) + far(-1, 0) + 0.5, far(0, 1) + far(0, -1) + 0.5];
});
for (const [size, least] of [['mouse', 24], ['finger', 44]]) test(`the dot that puts a value back and every number that is typed are taken over ${least} points with a ${size}`, async () => {
  await t.run((s) => { document.documentElement.dataset.proSize = s; }, size);
  await t.put('<div style="display:grid;gap:14px;padding:20px;width:320px;justify-items:start"><pro-slider id="s" label="Depth" value="30" default="0" unit="%" style="width:300px"></pro-slider><pro-knob id="k" label="Drive" value="4"></pro-knob><pro-fader id="f" label="Vox" value="-6"></pro-fader><pro-pad id="p" label="Filter" label-x="Cutoff" label-y="Drive" x="30" y="20" style="width:280px"></pro-pad></div>'); await t.wait(40);
  const short = []; for (const [sel, inner] of [['#s', '.dot'], ['#s', '.typed'], ['#k', '.typed'], ['#f', '.typed'], ['#p', '.one.x .typed'], ['#p', '.one.y .typed']]) { const [w, h] = await taken(sel, inner); if (w < least - 0.6 || h < least - 0.6) short.push(`${sel} ${inner} ${w}x${h}`); } eq(short, []);
});
test('in a bar a slider gives its value the room of its widest text, and the rest to its line', async () => {
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; });
  await t.put('<pro-bar style="width:800px"><pro-slider id="a" label="Depth" value="100" unit="%" style="width:196px"></pro-slider></pro-bar><div style="width:320px"><pro-slider id="b" label="Depth" value="100" unit="%"></pro-slider><pro-slider id="c" label="Gain" value="0" min="-3" max="3" step="0.1" signed></pro-slider></div>'); await t.wait(60);
  const words = (sel) => part(sel, '.typed', (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; }), typed = await t.at('#a', '.typed'), track = await t.at('#a', '.track'); assert.ok(typed.w - await words('#a') < 18, `${typed.w}`); assert.ok(track.w > 80, `${track.w}`); near(track.l - typed.r, 4);
  // One under the other their lines still begin at one place.
  near((await t.at('#b', '.track')).l, (await t.at('#c', '.track')).l);
});
test('what moves a value takes no room from its line, and does not look like a changed one', async () => {
  await t.put('<div style="display:grid;width:320px"><pro-slider id="a" label="Reverb" value="30" unit="%" state="automated"></pro-slider><pro-slider id="b" label="Reverb" value="30" unit="%" default="0"></pro-slider></div><pro-fader id="c" label="V" state="automated" style="height:180px"></pro-fader><pro-fader id="d" label="V" style="height:180px"></pro-fader>'); await t.wait(40);
  const [a, b, c, d] = [await t.at('#a', '.track'), await t.at('#b', '.track'), await t.at('#c', '.slot'), await t.at('#d', '.slot')]; near(a.l, b.l); near(a.w, b.w); near(c.h, d.h);
  is(await part('#a', '.state', (el) => el.querySelectorAll('path').length), 1); is(await part('#a', '.state', (el) => el.querySelectorAll('circle').length), 0); const s = await t.at('#a', '.state'), n = await part('#a', '.name', (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().right; }); assert.ok(s.l >= n && s.r <= a.l);
  for (const more of [{ bare: true }, { bare: false }]) { await t.set('#a', more); await t.wait(20); is((await t.at('#a', '.state')).w > 0, true); } await t.set('#c', { flat: true }); await t.wait(40); is((await t.at('#c', '.state')).l >= (await t.at('#c', '.typed')).r, true);
});
// Whether a colour is of the hue of another, also where it is laid thin over a grey.
const hued = (c, of) => { const [a, b] = [c, of].map((x) => x.map((v) => v - (x[0] + x[1] + x[2]) / 3)), long = (x) => Math.hypot(...x); return long(a) > 24 && a.reduce((n, v, i) => n + v * b[i], 0) > 0.95 * long(a) * long(b); };
test('what the automation moves is violet, in the arc of a knob, the fill of a fader and a slider, its number and a switch, and is as any other once that is off', async () => {
  const all = [['knob', '.fill'], ['knob', '.typed .n'], ['fader', '.fill'], ['fader', '.typed .n'], ['slider', '.fill'], ['slider', '.typed .n'], ['field', 'input'], ['switch', '.way'], ['switch[look=lamp]', '.lamp']], byHand = 'accent plain accent plain accent plain plain accent accent';
  for (const scheme of ['graphite', 'paper']) {
    await t.open({ deviceScaleFactor: 2 }); await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme);
    await t.put('<div id="box" style="display:grid;gap:16px;padding:20px;width:240px;justify-items:start"><pro-knob label="Drive" value="60"></pro-knob><pro-fader look="bar" label="Vox" value="-6" style="height:160px"></pro-fader><pro-slider label="Reverb" value="60" unit="%" style="width:200px"></pro-slider><pro-field label="Gain" value="42"></pro-field><pro-switch label="Bypass" on></pro-switch><pro-switch label="Loop" look="lamp" on></pro-switch></div>');
    const violet = await t.colour('automation'), accent = await t.colour('accent'), say = (more) => t.run((m) => { for (const el of document.querySelector('#box').children) Object.assign(el, m); }, more);
    // The colour of each part: that of an arc along itself, and of all else over the whole of it.
    const drawn = async () => {
      await t.page.mouse.move(880, 690); await t.wait(200); const out = [];
      for (const [tag, inner] of all) {
        const at = await part(`pro-${tag}`, inner, (el) => { const { x, y, right, bottom } = el.getBoundingClientRect(), list = []; if (el.getTotalLength) for (let i = 1, m = el.getScreenCTM(); i < 12; i += 1) { const p = el.getPointAtLength(el.getTotalLength() * i / 12).matrixTransform(m); list.push([p.x, p.y]); } else for (let b = y + 1; b < bottom; b += 0.5) for (let a = x + 1; a < right; a += 0.5) list.push([a, b]); return list; });
        const colours = await t.colours(at, 0.5, 0.5); out.push(colours.some((c) => hued(c, violet)) ? 'violet' : colours.some((c) => hued(c, accent)) ? 'accent' : 'plain');
      }
      return out.join(' ');
    };
    is(await drawn(), byHand, scheme); await say({ state: 'automated' }); is(await drawn(), all.map(() => 'violet').join(' '), scheme);
    await say({ state: 'automated overridden' }); is(await drawn(), byHand, `${scheme}, taken over by a hand`); await say({ state: 'automated', disabled: true }); is(await drawn(), all.map(() => 'plain').join(' '), `${scheme}, disabled`);
    await say({ state: '', disabled: false }); is(await drawn(), byHand, `${scheme}, off`);
  }
});
test('what moves a pad stands four units from its name, with room for the name and both numbers beside it on a phone', async () => {
  for (const [size, u] of [['mouse', 1], ['finger', 1.4]]) for (const label of ['Filter', 'A rather long name of a pad']) {
    await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put(`<pro-pad id="p" label="${label}" x="20" y="-40" state="automated" style="width:240px"></pro-pad>`); await t.wait(40);
    const [name, sign, two] = [await t.at('#p', '.head .label'), await t.at('#p', '.state'), await t.at('#p', '.two')]; near(sign.l - name.r, 4 * u, 0.3); near(sign.y, name.y, 1.5);
    if (label === 'Filter') { near(two.y, name.y, 1.5); assert.ok(two.l - sign.r >= 4 * u, `${size}: ${two.l - sign.r}`); }
  }
});
test('what moves a fader stands beside its name, within the fader itself', async () => {
  for (const size of ['mouse', 'finger']) for (const more of ['', 'narrow', 'marks=""', 'look="bar"']) {
    await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put(`<div style="display:flex;gap:12px"><pro-fader id="a" label="Drums" ${more}></pro-fader><pro-fader id="b" label="Bass" state="automated" ${more}></pro-fader><pro-fader id="c" label="Keys" ${more}></pro-fader></div>`); await t.wait(40);
    const [host, name, sign, body] = [await t.at('#b'), await t.at('#b', '.label'), await t.at('#b', '.state'), await t.at('#b', '.body')]; near(sign.y, name.y, 1.5); assert.ok(sign.l >= name.r && sign.l - name.r < 8, `${size} ${more} beside the name`); assert.ok(sign.w > 0 && sign.r <= host.r + 0.6 && sign.b <= body.t + 0.6, `${size} ${more} within it`);
    await t.set('#b', { state: '' }); await t.wait(40); near((await t.at('#b', '.slot')).h, (await t.at('#a', '.slot')).h);
  }
  // Without a name it is at the foot of the line, and lying down after its number.
  await t.set('#b', { state: 'automated', label: '' }); await t.wait(40); assert.ok((await t.at('#b', '.state')).b > (await t.at('#b', '.slot')).b - 10); await t.set('#b', { flat: true, label: 'Bass' }); await t.wait(40); assert.ok((await t.at('#b', '.state')).l >= (await t.at('#b', '.typed')).r); near((await t.at('#b', '.label')).y, (await t.at('#b', '.body')).y, 1.5);
});
test('in the head of a pad a number stands nearer to its own name than to the next', async () => {
  await t.put('<pro-pad id="p" label="Filter" label-x="Cutoff" label-y="Drive" x="30" y="-20" unit="%" min-x="-100" min-y="-100" style="width:300px"></pro-pad>'); const box = (inner) => part('#p', inner, (el) => { const r = document.createRange(); r.selectNodeContents(el); const q = r.getBoundingClientRect(); return [q.left, q.right]; }), [x, v, y] = [await box('.one.x .axis'), await box('.one.x .typed'), await box('.one.y .axis')]; assert.ok((y[0] - v[1]) > 1.5 * (v[0] - x[1]), `${v[0] - x[1]} ${y[0] - v[1]}`);
});
test('the head of a pad is one row where its words have room in one, for a finger too', async () => {
  for (const size of ['mouse', 'finger']) {
    await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put('<div style="width:240px"><pro-pad id="p" label="Light" round angle="45" distance="0.7"></pro-pad></div>'); await t.wait(40);
    for (const angle of [45, -180]) { await t.set('#p', { angle }); await t.wait(40); const [name, a, b, box] = [await t.at('#p', '.head .label'), await t.at('#p', '.one.x'), await t.at('#p', '.one.y'), await t.at('#p')]; near(name.y, a.y, 1); near(a.y, b.y, 1); assert.ok(a.l - name.r >= 6 && b.l >= a.r && b.r <= box.r + 0.6, `${size} ${name.r} ${a.l} ${b.r} ${box.r}`); }
  }
});
test('a fader whose ends change takes its meter along', async () => {
  const zero = (sel) => part(sel, '.meter', (el) => el.style.getPropertyValue('--at0')); const METER = '<pro-meter slot="meter" level="-12"></pro-meter>'; await t.put(`<pro-fader id="a" style="height:180px">${METER}</pro-fader><pro-fader id="b" min="-40" max="12" style="height:180px">${METER}</pro-fader>`); await t.wait(40); await t.set('#a', { min: -40, max: 12 }); await t.wait(40);
  eq(await t.run(() => { const m = document.querySelector('#a pro-meter'); return [m.min, m.max]; }), [-40, 12]); is(await zero('#a'), await zero('#b'));
});
test('an arrow of a field that is off has the colour of all that is off', async () => {
  await t.put('<pro-field id="f" label="Turn" value="0" min="0" steps keyframe="none"></pro-field>'); const off = await t.run(() => { const i = Object.assign(document.createElement('i'), { style: 'color: var(--pro-off)' }); document.querySelector('#at').append(i); return getComputedStyle(i).color; }); for (const inner of ['.less', '[data-do=previous]']) { is(await attr('#f', inner, 'aria-disabled'), 'true'); is(await t.style('#f', inner, 'color'), off); }
});
test('what gives a changed slider or colour the focus gives it to its handle, and not to the dot that puts it back', async () => {
  await t.put('<pro-row label="Depth"><pro-slider id="s" label="Depth" bare value="30" default="0"></pro-slider></pro-row><pro-slider id="r" label="Width" value="60" default="50"></pro-slider><pro-colour id="c" label="Shadow" value="#203040" default="#000000"></pro-colour>');
  const on = () => t.run(() => { const a = document.activeElement.shadowRoot?.activeElement; return a && !/^Reset/.test(a.getAttribute('aria-label') ?? '') && a.tabIndex === 0; });
  for (const id of ['#s', '#r', '#c']) { await t.focus(id); is(await on(), true, id); } await t.click('pro-row', '.label'); is(await on(), true); await t.key('ArrowRight'); is(await t.get('#s', 'value'), 31);
});
test('a slider beside a field that holds its number draws none, and has the whole line', async () => {
  await t.put('<div style="width:200px"><pro-slider id="s" label="Frame" bare hide-value value="30"></pro-slider><pro-slider id="r" label="Frame" bare value="30"></pro-slider></div>'); await t.wait(40);
  is(await t.style('#s', '.typed', 'display'), 'none'); is((await t.at('#s', '.track')).w, 200); is((await t.at('#r', '.track')).w < 160, true); await t.focus('#s'); await t.key('ArrowRight'); is(await t.get('#s', 'value'), 31);
});
test('nothing went wrong on the way', async () => { await t.put(KNOB + FIELD + PAD + RANGE + '<pro-fader></pro-fader>'); for (const el of ['knob', 'field', 'pad', 'slider', 'fader']) await t.run((s) => { const e = document.querySelector(s); e.remove(); document.querySelector('#at').append(e); }, `pro-${el}`); await t.wait(60); eq(t.errors, []); });
