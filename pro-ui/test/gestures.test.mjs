// Every gesture, done by a real pointer and real keys in Chromium.
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let site, browser, page, errors;
// Not in a `before`, since a file of which no test is asked for would never end.
const begin = async () => { site ??= await serve(new URL('..', import.meta.url).pathname); browser ??= await chromium.launch(); };
after(async () => { await browser?.close(); site?.close(); });
beforeEach(async () => {
  await begin(); await page?.close();
  page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${site.url}/test/blank.html${process.env.LIB ? `?lib=${process.env.LIB}` : ""}`); await page.waitForFunction(() => window.ready);
});

// Puts markup on the page and writes down what every element says.
const put = (html) => page.evaluate(async (h) => {
  document.querySelector('#at').innerHTML = h; window.said = [];
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}, html);
const said = (type) => page.evaluate((t) => window.said.filter((s) => s.type === t), type);
const get = (sel, prop) => page.evaluate(([s, p]) => document.querySelector(s)[p], [sel, prop]);
const middle = async (sel, inner) => page.evaluate(([s, i]) => { const el = document.querySelector(s), r = (i ? el.shadowRoot.querySelector(i) : el).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, l: r.x, t: r.y }; }, [sel, inner]);
const dragBy = async (at, dx, dy, { hold, before: b, steps = 8 } = {}) => {
  if (b) await page.keyboard.down(b);
  await page.mouse.move(at.x, at.y); await page.mouse.down();
  await page.mouse.move(at.x + Math.sign(dx) * 4, at.y + Math.sign(dy) * 4); // past the slop
  await page.mouse.move(at.x + Math.sign(dx) * 4 + dx, at.y + Math.sign(dy) * 4 + dy, { steps });
  if (!hold) { await page.mouse.up(); if (b) await page.keyboard.up(b); }
};
const near = (a, b, by = 0.02) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);

const KNOB = '<pro-knob label="Mix" value="50" default="50" unit="%"></pro-knob>';
test('a knob turns up for more, once per drag', async () => {
  await put(KNOB); await dragBy(await middle('pro-knob', '.dial'), 0, -40);
  assert.equal(await get('pro-knob', 'value'), 70);
  const c = await said('change'); assert.equal(c.length, 1); assert.deepEqual(c[0].detail, { from: 50, to: 70 });
  assert.ok((await said('input')).length > 3);
});
test('a knob turns by a sideways drag too', async () => { await put(KNOB); await dragBy(await middle('pro-knob', '.dial'), 40, 0); assert.equal(await get('pro-knob', 'value'), 70); });
test('the ring of a knob goes round with the pointer, and stays with it past an end', async () => {
  const round = async (at, a0, a1, r = 18) => { const xy = (a) => [at.x + r * Math.sin(a / 57.296), at.y - r * Math.cos(a / 57.296)]; for (let i = 0, n = Math.ceil(Math.abs(a1 - a0) / 4); i <= n; i += 1) await page.mouse.move(...xy(a0 + (a1 - a0) * i / n)); };
  await put(KNOB); const at = await middle('pro-knob', '.dial'); await page.mouse.move(at.x, at.y - 18); assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('pro-knob').shadowRoot.querySelector('.dial')).cursor), 'grab');
  await page.mouse.down(); await round(at, 0, 82); near(await get('pro-knob', 'value'), 75, 3); await round(at, 82, 165); assert.equal(await get('pro-knob', 'value'), 100); await round(at, 165, 82); near(await get('pro-knob', 'value'), 75, 3); await round(at, 82, -82); near(await get('pro-knob', 'value'), 17, 3); await page.mouse.up(); assert.equal((await said('change')).length, 1);
});
test('a knob told to go only one way does', async () => {
  await put(KNOB.replace('unit', 'turn="line" unit')); const at = await middle('pro-knob', '.dial'); await dragBy({ x: at.x + 17, y: at.y }, 0, -40); assert.equal(await get('pro-knob', 'value'), 70);
});
test('shift is ten times finer', async () => { await put(KNOB); await dragBy(await middle('pro-knob', '.dial'), 0, -100, { before: 'Shift' }); assert.equal(await get('pro-knob', 'value'), 55); });
test('shift pressed in the middle of a drag makes no jump', async () => {
  await put(KNOB); const at = await middle('pro-knob', '.dial'); await dragBy(at, 0, -40, { hold: true });
  await page.keyboard.down('Shift'); await page.mouse.move(at.x, at.y - 45); near(await get('pro-knob', 'value'), 70, 0.3);
  await page.keyboard.up('Shift'); await page.mouse.move(at.x, at.y - 46); near(await get('pro-knob', 'value'), 70, 1); await page.mouse.up();
});
test('past the end, the way back starts at once', async () => {
  await put(KNOB); const at = await middle('pro-knob', '.dial'); await dragBy(at, 0, -300, { hold: true }); assert.equal(await get('pro-knob', 'value'), 100);
  await page.mouse.move(at.x, at.y - 284, { steps: 4 }); assert.equal(await get('pro-knob', 'value'), 90); await page.mouse.up();
});
test('escape puts it back and says no change', async () => {
  await put(KNOB); await dragBy(await middle('pro-knob', '.dial'), 0, -60, { hold: true }); assert.equal(await get('pro-knob', 'value'), 80);
  await page.keyboard.press('Escape'); assert.equal(await get('pro-knob', 'value'), 50); await page.mouse.up();
  assert.equal((await said('change')).length, 0);
});
test('a double click, or a click with alt, resets', async () => {
  await put('<pro-knob label="Mix" value="80" default="50"></pro-knob>'); const at = await middle('pro-knob', '.dial');
  await page.mouse.dblclick(at.x, at.y); assert.equal(await get('pro-knob', 'value'), 50);
  await page.evaluate(() => { document.querySelector('pro-knob').value = 90; });
  await page.keyboard.down('Alt'); await page.mouse.click(at.x, at.y); await page.keyboard.up('Alt'); assert.equal(await get('pro-knob', 'value'), 50);
});
test('a click alone changes nothing', async () => { await put(KNOB); const at = await middle('pro-knob', '.dial'); await page.mouse.click(at.x + 12, at.y - 10); assert.equal(await get('pro-knob', 'value'), 50); assert.equal((await said('change')).length, 0); });
test('the number under a knob is clicked and typed', async () => {
  await put(KNOB); const at = await middle('pro-knob', '.typed'); await page.mouse.click(at.x, at.y); await page.keyboard.type('12+3'); await page.keyboard.press('Enter');
  assert.equal(await get('pro-knob', 'value'), 15); assert.equal((await said('change')).length, 1);
});
test('typing on a knob that has the focus opens its number', async () => { await put(KNOB); await page.keyboard.press('Tab'); await page.keyboard.type('33'); await page.keyboard.press('Enter'); assert.equal(await get('pro-knob', 'value'), 33); await page.keyboard.press('ArrowUp'); assert.equal(await get('pro-knob', 'value'), 34); });
test('the keys of a slider work on a knob', async () => {
  await put(KNOB); await page.keyboard.press('Tab');
  for (const [k, v] of [['ArrowUp', 51], ['ArrowLeft', 50], ['PageUp', 60], ['PageDown', 50], ['End', 100], ['Home', 0], ['Delete', 50]]) { await page.keyboard.press(k); assert.equal(await get('pro-knob', 'value'), v, k); }
});
test('a run of keys is one change', async () => { await put(KNOB); await page.keyboard.press('Tab'); for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowUp'); await page.waitForTimeout(650); const c = await said('change'); assert.equal(c.length, 1); assert.deepEqual(c[0].detail, { from: 50, to: 55 }); });
test('a wheel turns only what has the focus', async () => {
  await put(KNOB); const at = await middle('pro-knob', '.dial'); await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, -120); await page.waitForTimeout(50); assert.equal(await get('pro-knob', 'value'), 50);
  await page.keyboard.press('Tab'); await page.mouse.wheel(0, -120); await page.waitForTimeout(50); assert.equal(await get('pro-knob', 'value'), 54);
});
test('a round knob follows the pointer about its middle', async () => {
  await put('<pro-knob label="R" turn="round" value="50"></pro-knob>'); const at = await middle('pro-knob', '.dial');
  await page.mouse.move(at.x, at.y - 15); await page.mouse.down(); for (let a = 0; a <= 90; a += 5) await page.mouse.move(at.x + 15 * Math.sin(a / 57.3), at.y - 15 * Math.cos(a / 57.3)); await page.mouse.up();
  near(await get('pro-knob', 'value'), 50 + 90 / 280 * 100, 6);
});
test('a disabled knob does nothing', async () => { await put('<pro-knob label="Mix" value="50" disabled></pro-knob>'); await dragBy(await middle('pro-knob', '.dial'), 0, -40); assert.equal(await get('pro-knob', 'value'), 50); });

test('a fader cap stays under the pointer, and a press beside it moves nothing', async () => {
  await put('<pro-fader value="0"></pro-fader>'); const cap = await middle('pro-fader', '.cap'), body = await middle('pro-fader', '.body');
  await page.mouse.click(body.x, body.t + body.h - 12); assert.equal(await get('pro-fader', 'value'), 0);
  await dragBy(cap, 0, 50); near((await middle('pro-fader', '.cap')).y, cap.y + 50, 1.5);
  await page.mouse.dblclick(body.x, body.y); assert.equal(await get('pro-fader', 'value'), 0);
});
test('a fader at its end is off', async () => { await put('<pro-fader value="0"></pro-fader>'); await dragBy(await middle('pro-fader', '.cap'), 0, 300); assert.equal(await get('pro-fader', 'text'), '−∞ dB'); });
test('a slider goes where its line is pressed', async () => {
  await put('<pro-slider label="Opacity" value="10" default="100" style="width:400px"></pro-slider>'); const t = await middle('pro-slider', '.track'); await page.mouse.click(t.x, t.y);
  // The change of a click waits until it is sure that no second one comes.
  near(await get('pro-slider', 'value'), 50, 1); await page.waitForTimeout(450); const c = await said('change'); assert.equal(c.length, 1); assert.equal(c[0].detail.from, 10);
  const d = await middle('pro-slider', '.dot'); await page.mouse.click(d.x, d.y); assert.equal(await get('pro-slider', 'value'), 100);
});

const FIELD = '<pro-field label="Width" value="100" min="0" max="500" unit="px" style="width:260px"></pro-field>';
test('a number field is dragged up, and sideways', async () => {
  await put(FIELD); const at = await middle('pro-field', 'input'); await dragBy(at, 0, -40); assert.equal(await get('pro-field', 'value'), 120);
  await dragBy(at, -40, 0); assert.equal(await get('pro-field', 'value'), 100); assert.equal((await said('change')).length, 2);
  assert.equal(await page.evaluate(() => document.activeElement.localName), 'body');
});
test('a click on a number field still types, and takes a sum', async () => {
  await put(FIELD); const at = await middle('pro-field', 'input'); await page.mouse.click(at.x, at.y); await page.keyboard.type('1920/4'); await page.keyboard.press('Enter'); assert.equal(await get('pro-field', 'value'), 480);
  await page.keyboard.type('abc'); assert.ok(await page.evaluate(() => document.querySelector('pro-field').shadowRoot.querySelector('.wrong'))); await page.keyboard.press('Escape'); assert.equal(await get('pro-field', 'value'), 480);
});
test('arrows step a field while it is typed in', async () => { await put(`${FIELD}<input>`); await page.keyboard.press('Tab'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('PageUp'); assert.equal(await get('pro-field', 'value'), 111); await page.keyboard.type('7'); await page.keyboard.press('Tab'); assert.equal(await get('pro-field', 'value'), 7); });
test('a field reads times and thousands', async () => {
  await put('<pro-field label="T" unit="time" fps="30" step="0.0333333" value="0"></pro-field><pro-knob label="F" unit="Hz" min="20" max="20000" value="100"></pro-knob>');
  const parse = (s, t) => page.evaluate(([a, b]) => document.querySelector(a).parse(b), [s, t]);
  near(await parse('pro-field', '01:02:15'), 62.5); assert.equal(await parse('pro-knob', '1.2k'), 1200); assert.equal(await parse('pro-knob', '−3,5'), -3.5); assert.ok(Number.isNaN(await parse('pro-knob', 'a+b')));
});
test('a form sends the values and resets them', async () => {
  await put('<form><pro-knob name="gain" value="5"></pro-knob><pro-switch name="on" on></pro-switch><pro-select name="v" value="b"><option value="a">A</option><option value="b">B</option></pro-select></form>');
  const sent = () => page.evaluate(() => Object.fromEntries(new FormData(document.querySelector('form')))); assert.deepEqual(await sent(), { gain: '5', on: '1', v: 'b' });
  await page.keyboard.press('Tab'); await page.keyboard.press('ArrowUp'); assert.equal((await sent()).gain, '6'); await page.evaluate(() => document.querySelector('form').reset()); assert.equal((await sent()).gain, '5');
});

test('a pad moves two numbers', async () => { await put('<pro-pad label="Space" style="width:200px"></pro-pad>'); const p = await middle('pro-pad', '.area'); await page.mouse.click(p.x + p.w / 4, p.y - p.h / 4); near((await get('pro-pad', 'value')).x, 50, 2); near((await get('pro-pad', 'value')).y, 50, 2); });
test('a segment is slid across, with one change', async () => {
  await put('<pro-segment label="Fit" value="a" style="width:300px"><option value="a">A</option><option value="b">B</option><option value="c">C</option></pro-segment>'); const s = await middle('pro-segment', '.set');
  await page.mouse.move(s.l + 10, s.y); await page.mouse.down(); await page.mouse.move(s.x, s.y); await page.mouse.move(s.l + s.w - 10, s.y); await page.mouse.up();
  assert.equal(await get('pro-segment', 'value'), 'c'); assert.equal((await said('change')).length, 1);
});
const SELECT = '<pro-select label="Voice" value="b" style="width:260px"><option value="a">Anna</option><option value="b">Bram</option><option value="c">Carla</option></pro-select>';
test('a select is pressed, dragged and let go in one movement', async () => {
  await put(SELECT); const o = await middle('pro-select', '.open'); await page.mouse.move(o.x, o.y); await page.mouse.down(); await page.waitForTimeout(60);
  const c = await middle('pro-select', '[data-i="2"]'); await page.mouse.move(c.x, c.y, { steps: 4 }); await page.mouse.up(); assert.equal(await get('pro-select', 'value'), 'c');
});
test('a select is clicked open and typed at', async () => {
  await put(SELECT); const o = await middle('pro-select', '.open'); await page.mouse.click(o.x, o.y); assert.ok(await page.evaluate(() => document.querySelector('pro-select').hasAttribute('open')));
  await page.keyboard.press('a'); await page.keyboard.press('Enter'); assert.equal(await get('pro-select', 'value'), 'a');
});
test('a menu picks by keys and closes on escape', async () => {
  await put('<pro-menu><pro-button slot="open" label="More">More</pro-button><pro-item value="x">Cut</pro-item><pro-item value="y">Copy</pro-item></pro-menu>'); const o = await middle('pro-button'); await page.mouse.click(o.x, o.y); assert.ok(await page.evaluate(() => document.querySelector('pro-menu').hasAttribute('open')));
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); assert.equal((await said('pick'))[0].detail.value, 'y');
});

const LINE = '<pro-timeline style="height:300px;width:860px" length="60" zoom="10" time="30" fps="30"><pro-lane label="A" kind="v"><pro-clip label="One" start="5" end="15"></pro-clip><pro-clip label="Two" start="20" end="28"></pro-clip></pro-lane><pro-lane label="B" kind="v"></pro-lane><pro-lane label="C" kind="s"></pro-lane></pro-timeline>';
const clip = (n) => page.evaluate((i) => { const c = document.querySelectorAll('pro-clip')[i]; return { start: c.start, end: c.end, lane: c.parentElement.label }; }, n);
test('a clip is moved, one change', async () => {
  await put(LINE); await page.keyboard.down('Control'); await dragBy(await middle('pro-clip'), 37, 0); await page.keyboard.up('Control'); const c = await clip(0); near(c.start, 8.7); near(c.end, 18.7); assert.equal((await said('change')).length, 1);
});
test('a clip takes hold of the edge beside it, and not with ctrl', async () => {
  await put(LINE); const at = await middle('pro-clip'); await dragBy(at, 46, 0, { hold: true }); near((await clip(0)).end, 20, 0.001); assert.equal(await page.evaluate(() => document.querySelector('pro-timeline').shadowRoot.querySelector('.snap').hidden), false);
  await page.keyboard.down('Control'); near((await clip(0)).end, 19.6); await page.mouse.up(); await page.keyboard.up('Control');
});
test('a clip is trimmed at each end and never turned inside out', async () => {
  await put(LINE); let c = await middle('pro-clip'); await page.keyboard.down('Control'); await dragBy({ x: c.l + c.w - 4, y: c.y }, -30, 0); near((await clip(0)).end, 12); near((await clip(0)).start, 5);
  c = await middle('pro-clip'); await dragBy({ x: c.l + 4, y: c.y }, 300, 0); await page.keyboard.up('Control'); const r = await clip(0); near(r.start, r.end - 1 / 30, 0.001);
});
test('a clip goes to a lane of its own kind only', async () => {
  await put(LINE); await page.keyboard.down('Control'); await dragBy(await middle('pro-clip'), 0, 48); assert.equal((await clip(0)).lane, 'A');
  const moved = await page.evaluate(() => { const c = [...document.querySelectorAll('pro-clip')].find((x) => x.label === 'One'); return c.parentElement.label; }); assert.equal(moved, 'B');
  const at = await page.evaluate(() => { const r = [...document.querySelectorAll('pro-clip')].find((x) => x.label === 'One').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await dragBy(at, 0, 48); await page.keyboard.up('Control'); assert.equal(await page.evaluate(() => [...document.querySelectorAll('pro-clip')].find((x) => x.label === 'One').parentElement.label), 'B');
});
test('escape puts a clip back', async () => { await put(LINE); await dragBy(await middle('pro-clip'), 90, 48, { hold: true }); await page.keyboard.press('Escape'); await page.mouse.up(); assert.equal(await page.evaluate(() => { const c = [...document.querySelectorAll('pro-clip')].find((x) => x.label === 'One'); return `${c.start} ${c.end} ${c.parentElement.label}`; }), '5 15 A'); assert.equal((await said('change')).length, 0); });
test('a box round two clips chooses them, and they move together', async () => {
  await put(LINE); const a = await middle('pro-clip'); await page.mouse.move(a.l - 20, a.t + 2); await page.mouse.down(); await page.mouse.move(a.l + 260, a.t + 60, { steps: 5 }); await page.mouse.up();
  assert.equal(await page.evaluate(() => document.querySelector('pro-timeline').chosen.length), 2); await page.keyboard.down('Control'); await dragBy(await middle('pro-clip'), 20, 0); await page.keyboard.up('Control'); near((await clip(0)).start, 7); near((await clip(1)).start, 22);
});
test('the playhead is dragged on the ruler', async () => { await put(LINE); const r = await middle('pro-timeline', '.ruler'); await page.mouse.click(r.l + 100, r.y); near(await get('pro-timeline', 'time'), 10); await dragBy({ x: r.l + 100, y: r.y }, 23, 0); near(await get('pro-timeline', 'time'), 12.7, 0.45); });
test('a zoom keeps the time under the pointer', async () => {
  await put(LINE); const r = await middle('pro-timeline', '.ruler'), x = r.l + 300; await page.mouse.move(x, r.y + 60); const at = () => page.evaluate((px) => document.querySelector('pro-timeline').at(px), x); const was = await at();
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -200); await page.keyboard.up('Control'); await page.waitForTimeout(100); assert.equal(await get('pro-timeline', 'zoom'), 20); near(await at(), was, 0.1); // One event is no more than twice as near.
});
test('a clip is moved and trimmed by keys', async () => { await put(LINE); await page.evaluate(() => document.querySelector('pro-clip').focus()); await page.keyboard.press('Shift+ArrowRight'); near((await clip(0)).start, 5 + 1 / 30, 0.001); await page.evaluate(() => { document.querySelector('pro-timeline').time = 10; }); await page.keyboard.press(']'); near((await clip(0)).end, 10); });

const STAGE = '<pro-stage aspect="16/9" style="width:800px;height:480px"><pro-box label="A" x="20" y="20" w="40" h="40" selected></pro-box></pro-stage>';
const boxed = () => get('pro-box', 'value');
test('a box is moved and takes hold of the middle', async () => {
  await put(STAGE); const f = await middle('pro-stage', '.frame'), b = await middle('pro-box'); await dragBy(b, f.x - b.x + 3, 0); near((await boxed()).x, 30, 0.05); assert.equal((await said('change')).length, 1);
});
test('a corner keeps the shape and the corner across', async () => { await put(STAGE); const b = await middle('pro-box'); await page.keyboard.down('Control'); await dragBy({ x: b.l + b.w, y: b.t + b.h }, 60, 0); await page.keyboard.up('Control'); const v = await boxed(); near(v.x, 20, 0.15); near(v.y, 20, 0.15); near(v.w / v.h, 1, 0.02); assert.ok(v.w > 45); });
test('a turned box is sized from the corner across', async () => {
  await put(STAGE); await page.evaluate(() => { document.querySelector('pro-box').turn = 30; }); await page.waitForTimeout(50);
  const corner = (g) => page.evaluate((k) => { const r = document.querySelector('pro-box').shadowRoot.querySelector(`.${k}`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, g); const was = await corner('nw'); await page.keyboard.down('Control'); await dragBy(await corner('se'), 50, 40); await page.keyboard.up('Control'); await page.waitForTimeout(50); const now = await corner('nw'); near(now.x, was.x, 1); near(now.y, was.y, 1);
});
test('a box is turned by its handle, and stops at 45', async () => {
  await put(STAGE); const b = await middle('pro-box'), h = await middle('pro-box', '.turn'), r = b.y - h.y; await page.mouse.move(h.x, h.y); await page.mouse.down(); for (let a = 0; a <= 46; a += 2) await page.mouse.move(b.x + r * Math.sin(a / 57.296), b.y - r * Math.cos(a / 57.296)); await page.mouse.up(); assert.equal((await boxed()).turn, 45);
});
test('escape puts a box back', async () => { await put(STAGE); await dragBy(await middle('pro-box'), 100, 50, { hold: true }); await page.keyboard.press('Escape'); await page.mouse.up(); const { x, y, w, h, turn } = await boxed(); assert.deepEqual({ x, y, w, h, turn }, { x: 20, y: 20, w: 40, h: 40, turn: 0 }); });

test('a curve point is added, dragged and taken out', async () => {
  await put('<pro-curve label="C" points="0,0 1,1" style="width:400px"></pro-curve>'); const a = await middle('pro-curve', '.area'); await page.mouse.dblclick(a.x, a.y + 20); assert.equal((await get('pro-curve', 'list')).length, 3);
  await dragBy(await middle('pro-curve', '[data-i="1"]'), 0, -40); assert.ok((await get('pro-curve', 'list'))[1][1] > 0.6); const p = await middle('pro-curve', '[data-i="1"]'); await page.mouse.dblclick(p.x, p.y); assert.equal((await get('pro-curve', 'list')).length, 2);
});
test('a list is put in another order by dragging, and by keys', async () => {
  await put('<pro-list label="L" value="a"><pro-line value="a">A</pro-line><pro-line value="b">B</pro-line><pro-line value="c">C</pro-line></pro-list>'); const order = () => page.evaluate(() => document.querySelector('pro-list').items.map((x) => x.value).join('')); await dragBy(await middle('pro-line'), 0, 60); assert.equal(await order(), 'bca');
  await page.evaluate(() => document.querySelector('pro-line').focus()); await page.keyboard.press('Alt+ArrowDown'); assert.equal(await order(), 'cba');
});
test('a split is dragged, and a double click puts it back', async () => { await put('<pro-split size="50" style="width:800px;height:200px"><div slot="a"></div><div slot="b"></div></pro-split>'); const l = await middle('pro-split', '.line'); await dragBy(l, 100, 0); near(await get('pro-split', 'size'), 62.5, 0.3); const n = await middle('pro-split', '.line'); await page.mouse.dblclick(n.x, n.y); assert.equal(await get('pro-split', 'size'), 50); });

test('undo takes back a whole drag, whatever was dragged', async () => {
  await put(`${KNOB}${LINE}`); await page.evaluate(() => { window.h = new window.ProUndoStack(document.querySelector('#at')); }); await dragBy(await middle('pro-knob', '.dial'), 0, -40); await page.keyboard.down('Control'); await dragBy(await middle('pro-clip'), 40, 0); await page.keyboard.up('Control');
  await page.keyboard.press('Control+z'); near((await clip(0)).start, 5); assert.equal(await get('pro-knob', 'value'), 70); await page.keyboard.press('Control+z'); assert.equal(await get('pro-knob', 'value'), 50); await page.keyboard.press('Control+Shift+z'); assert.equal(await get('pro-knob', 'value'), 70);
});
test('the palette finds a command and runs it', async () => { await put('<pro-palette><pro-item value="fit">Fit the timeline</pro-item><pro-item value="split">Split at the playhead</pro-item></pro-palette>'); await page.keyboard.press('Control+k'); await page.keyboard.type('spl'); await page.keyboard.press('Enter'); assert.equal((await said('pick'))[0].detail.value, 'split'); });
test('a finger turns a knob and shows the number above it', async () => {
  const t = await browser.newPage({ viewport: { width: 400, height: 700 }, hasTouch: true }); await t.goto(`${site.url}/test/blank.html${process.env.LIB ? `?lib=${process.env.LIB}` : ""}`); await t.waitForFunction(() => window.ready); await t.evaluate((h) => { document.querySelector('#at').innerHTML = `<div style="padding:200px 100px">${h}</div>`; }, KNOB); await t.waitForTimeout(100);
  const at = await t.evaluate(() => { const r = document.querySelector('pro-knob').shadowRoot.querySelector('.dial').getBoundingClientRect(); return { x: r.x + 20, y: r.y + 20 }; }); const cdp = await t.context().newCDPSession(t); const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: at.x, y }] });
  await touch('touchStart', at.y); await touch('touchMove', at.y - 5); for (let i = 1; i <= 8; i += 1) await touch('touchMove', at.y - 5 - i * 5); await t.waitForTimeout(60); const v = await t.evaluate(() => document.querySelector('pro-knob').value); near(v, 70, 3); assert.equal(await t.evaluate(() => document.querySelector('[popover]:popover-open')?.textContent), `${v}%`); await touch('touchEnd'); await t.close();
});
test('an attribute that says false is off, and a server can read the file', async () => {
  await put('<pro-switch label="S" on="false"></pro-switch><pro-meter flat="false"></pro-meter><pro-panel heading="P" open="false"></pro-panel>'); assert.equal(await get('pro-switch', 'on'), false); assert.equal(await page.evaluate(() => document.querySelector('pro-meter').hasAttribute('flat')), false); assert.equal(await get('pro-panel', 'open'), false);
  const { names } = await import('../dist/pro-ui.js'); assert.ok(Object.keys(names).length >= 31);
});
test('what is drawn into another window is dragged by the hand that is in that window', async () => {
  const other = page.waitForEvent('popup');
  await page.evaluate(() => {
    const { document: there } = window.open('', '', 'width=300,height=200'); const el = there.body.appendChild(there.createElement('div')); el.style.cssText = 'position:fixed;left:20px;top:20px;width:80px;height:60px;background:gray';
    window.hand = []; window.ui.drag(el, { move: (g) => window.hand.push(['move', g.dx]), end: (g) => window.hand.push(['end', g.dx]), cancel: () => window.hand.push(['back']) });
  });
  const floats = await other, hand = () => page.evaluate(() => window.hand.splice(0).at(-1));
  await floats.mouse.move(40, 40); await floats.mouse.down(); await floats.mouse.move(44, 40); await floats.mouse.move(94, 40, { steps: 5 }); await floats.mouse.up(); assert.deepEqual(await hand(), ['end', 50]);
  await floats.mouse.move(40, 40); await floats.mouse.down(); await floats.mouse.move(90, 40, { steps: 5 }); await floats.keyboard.press('Escape'); assert.deepEqual(await hand(), ['back']); await floats.mouse.up(); await floats.close();
});
test('nothing went wrong on the way', async () => { await put(`${KNOB}${FIELD}${LINE}${STAGE}`); assert.deepEqual(errors, []); });
