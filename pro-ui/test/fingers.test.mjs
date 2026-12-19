// The same gestures by fingers, on a page as wide as an iPad and as a phone.
// The fingers are Chromium's own touch input. Safari has not been run by this.
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let site, browser, context, page, cdp, errors;
// Not in a `before`, since a file of which no test is asked for would never end.
const begin = async () => { site ??= await serve(new URL('..', import.meta.url).pathname); browser ??= await chromium.launch(); };
after(async () => { await browser?.close(); site?.close(); });
const open = async (width, height) => {
  await begin(); await context?.close();
  context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  page = await context.newPage(); cdp = await context.newCDPSession(page);
  errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${site.url}/test/blank.html${process.env.LIB ? `?lib=${process.env.LIB}` : ""}`); await page.waitForFunction(() => window.ready);
};
beforeEach(() => open(820, 1180));

const put = (html) => page.evaluate(async (h) => { document.querySelector('#at').innerHTML = h; window.said = []; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, html);
const said = (type) => page.evaluate((t) => window.said.filter((s) => s.type === t), type);
const get = (sel, prop) => page.evaluate(([s, p]) => document.querySelector(s)[p], [sel, prop]);
const at = (sel, inner) => page.evaluate(([s, i]) => { const el = document.querySelector(s), r = (i ? el.shadowRoot.querySelector(i) : el).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, l: r.x, t: r.y }; }, [sel, inner]);
const near = (a, b, by = 0.02) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);

const send = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
const wait = (ms) => page.waitForTimeout(ms);
// One finger or more, from where they are to where they go, as a hand does it.
const slide = async (from, to, { still = 0, stay = false, steps = 12 } = {}) => {
  await send('Start', ...from); if (still) await wait(still);
  for (let i = 1; i <= steps; i += 1) { await send('Move', ...from.map(([x, y], k) => [x + (to[k][0] - x) * i / steps, y + (to[k][1] - y) * i / steps])); await wait(8); }
  if (!stay) await send('End');
};
const tap = async (x, y, still = 0) => { await send('Start', [x, y]); if (still) await wait(still); await send('End'); };
const bubble = () => page.evaluate(() => { const b = document.querySelector('[popover]:popover-open'); return b && (b.shadowRoot ?? b).textContent; });

const KNOB = '<div style="padding:200px 300px"><pro-knob label="Mix" value="50" default="50" unit="%"></pro-knob></div>';
const FIELD = '<div style="padding:200px 40px"><pro-field label="Width" value="100" min="-500" max="500" unit="px" style="width:300px"></pro-field></div>';
const SLIDER = '<div style="padding:200px 40px"><pro-slider label="Opacity" value="50" default="100" unit="%" style="width:600px"></pro-slider></div>';
const TALL = (html) => `<div id="roll" style="height:500px;overflow:auto"><div style="height:120px"></div>${html}<div style="height:900px"></div></div>`;
const LINE = '<pro-timeline style="height:400px;width:800px" length="120" zoom="20" time="60"><pro-lane label="A" kind="v"><pro-clip label="One" start="2" end="12"></pro-clip><pro-clip label="Two" start="15" end="22"></pro-clip></pro-lane><pro-lane label="B" kind="v"></pro-lane></pro-timeline>';
const clip = (n) => page.evaluate((i) => { const c = [...document.querySelectorAll('pro-clip')].find((x) => x.label === i); return { start: c.start, end: c.end, selected: c.selected, lane: c.parentElement.label }; }, n);
const scrolled = () => page.evaluate(() => { const s = document.querySelector('pro-timeline').shadowRoot.querySelector('.scroll'); return s.scrollLeft; });
const STAGE = '<pro-stage aspect="16/9" style="width:800px;height:480px"><pro-box label="A" x="30" y="30" w="40" h="40" selected></pro-box></pro-stage>';

test('under a finger a control stands every 44 points, and follows the scale', async () => {
  await put('<pro-button label="Play" icon="play"></pro-button><pro-slider label="A" value="1"></pro-slider><pro-list><pro-line value="a">A</pro-line></pro-list>');
  assert.equal((await at('pro-button')).h, 40); assert.equal((await at('pro-line')).h, 44);
  await page.evaluate(() => document.documentElement.style.setProperty('--pro-scale', 1.5)); assert.equal((await at('pro-button')).h, 60);
  await page.evaluate(() => { document.documentElement.style.removeProperty('--pro-scale'); document.documentElement.dataset.proSize = 'mouse'; }); assert.equal((await at('pro-button')).h, 24);
  await page.evaluate(() => { document.querySelector('#at').dataset.proSize = 'finger'; }); assert.equal((await at('pro-button')).h, 40);
});
// How far from its middle a part is still taken, up and down or to the sides.
const reach = (sel, part, way = 'y') => page.evaluate(([s, i, w]) => {
  const root = document.querySelector(s).shadowRoot, el = root.querySelector(i), r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, on = (d) => { const [px, py] = w === 'y' ? [x, y + d] : [x + d, y]; const n = document.elementFromPoint(px, py); return n?.getRootNode() === document && n === root.host && (root.elementFromPoint(px, py) === root.host || el.contains(root.elementFromPoint(px, py))); };
  let a = 0, b = 0; while (on(a - 0.5)) a -= 0.5; while (on(b + 0.5)) b += 0.5; return b - a + 0.5;
}, [sel, part, way]);
test('under a finger every button and every control in a row is taken over 44 points', async () => {
  await put(`<div style="display:grid;gap:12px;padding:20px;justify-items:start"><pro-button id="only" icon="play" label="Play"></pro-button><pro-button id="words">Split</pro-button><pro-button id="small">Small</pro-button><pro-segment id="seg" bare label="A" value="a"><option value="a">One</option><option value="b">Two</option></pro-segment><pro-switch id="sw" label="Mirror"></pro-switch><pro-check id="check">Clean</pro-check><pro-chip id="chip" removable>Anna</pro-chip><pro-swatch id="dot" value="#aa3355"></pro-swatch>
    <pro-select id="sel" label="V" value="a" style="width:240px"><option value="a">A</option></pro-select><pro-text id="link" label="Key" value="abc" copy style="width:300px"></pro-text><pro-slider id="sl" label="A" value="4" style="width:300px"></pro-slider><pro-field id="f" label="N" value="3" steps style="width:300px"></pro-field><pro-notice id="note" removable>Saved</pro-notice><pro-list id="list" show-names style="width:300px"><pro-line id="line" value="a">A</pro-line></pro-list></div>`);
  const short = []; for (const [sel, part, both] of [['#only', 'button', true], ['#words', 'button'], ['#small', 'button'], ['#seg', '[value=a]'], ['#sw', '[role=switch]'], ['#check', 'button'], ['#chip', '.main'], ['#dot', 'button', true], ['#sel', '.open'], ['#link', '.copy', true], ['#sl', '.typed'], ['#note', '.close', true], ['#line', '.eye', true]]) for (const way of both ? ['y', 'x'] : ['y']) { const n = await reach(sel, part, way); if (n < 43.5) short.push(`${sel} ${part} ${way} ${n}`); }
  assert.deepEqual(short, []);
  await page.evaluate(() => { document.documentElement.dataset.proSize = 'mouse'; }); assert.ok(await reach('#only', 'button') <= 24.5);
});
test('what opens keeps clear of the notch, the home bar and the keyboard', async () => {
  await open(390, 844); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34, left: 0, right: 0 } });
  await put('<pro-palette id="p"></pro-palette><pro-dialog id="side" kind="side" heading="Export"></pro-dialog><pro-dialog id="ask" size="small" heading="Name it"><p>One</p></pro-dialog><pro-toasts id="t"></pro-toasts><div style="position:fixed;bottom:10px;left:8px"><pro-select id="s" label="V" value="a"></pro-select></div><pro-button id="b" icon="play" label="Play it" style="position:fixed;right:0;top:4px"></pro-button>');
  await page.evaluate(() => { document.querySelector('#s').options = Array.from({ length: 40 }, (_, i) => `Choice ${i}`); });
  const box = (sel, part) => page.evaluate(([s, i]) => { const r = document.querySelector(s).shadowRoot.querySelector(i).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; }, [sel, part]);
  const within = (b, top, bottom, what) => assert.ok(b.h > 0 && b.top >= top && b.bottom <= bottom, `${what} ${b.top} to ${b.bottom}, not in ${top} to ${bottom}`);
  const each = async (top, bottom) => {
    await page.evaluate(() => document.querySelector('#p').show()); await wait(60); within(await box('#p', 'dialog'), top, bottom, 'palette'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await page.evaluate(() => { document.querySelector('#side').open = true; }); await wait(60); within(await box('#side', '.close'), top, bottom, 'side dialog'); within(await box('#side', 'footer.none, .body'), top, bottom, 'its body'); await page.evaluate(() => { document.querySelector('#side').open = false; });
    await page.evaluate(() => { document.querySelector('#ask').open = true; }); await wait(60); within(await box('#ask', '.body'), top, bottom, 'sheet'); await page.evaluate(() => { document.querySelector('#ask').open = false; });
    await page.evaluate(() => { document.querySelector('#t').say('Saved'); }); await wait(60); within(await box('#t', '.stack'), top, bottom, 'toasts');
    await page.evaluate(() => document.querySelector('#s').shadowRoot.querySelector('.open').click()); await wait(60); within(await box('#s', '.pop'), top, bottom, 'select'); await page.keyboard.press('Escape');
  };
  await each(59, 810);
  const b = await at('#b'); await send('Start', [b.x, b.y]); await wait(620); const tip = await page.evaluate(() => { const r = document.querySelector('[role=tooltip]').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; }); await send('End'); within(tip, 59, 810, 'tip');
  // No keyboard comes up here, so its numbers are given: 336 points of the lower edge, as on an iPhone.
  await page.evaluate(() => { const v = visualViewport; Object.defineProperty(v, 'height', { get: () => 508, configurable: true }); v.dispatchEvent(new Event('resize')); });
  await each(59, 508); assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pro-safe-bottom')), '336px');
  await page.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); }); await each(59, 810); assert.equal(await page.evaluate(() => document.documentElement.style.length), 0);
});
test('a finger turns a knob up, and its ring round', async () => {
  await put(KNOB); const k = await at('pro-knob', '.dial'); await slide([[k.x, k.y]], [[k.x, k.y - 48]]); near(await get('pro-knob', 'value'), 72, 4); assert.equal((await said('change')).length, 1);
  await page.evaluate(() => { document.querySelector('pro-knob').value = 50; });
  const r = 27, p = (a) => [k.x + r * Math.sin(a / 57.296), k.y - r * Math.cos(a / 57.296)]; await send('Start', p(0)); for (let a = 5; a <= 90; a += 5) await send('Move', p(a)); await send('End'); near(await get('pro-knob', 'value'), 50 + 80 / 280 * 100, 8);
});
test('two fingers turn a knob as they would a real one', async () => {
  await put(KNOB); const k = await at('pro-knob', '.dial'), r = 34, p = (a) => [[k.x + r * Math.cos(a / 57.296) * 0.7, k.y + r * Math.sin(a / 57.296) * 0.7], [k.x - r * Math.cos(a / 57.296), k.y - r * Math.sin(a / 57.296)]];
  await send('Start', p(0)[0]); await send('Start', ...p(0)); for (let a = 5; a <= 70; a += 5) await send('Move', ...p(a)); near(await get('pro-knob', 'value'), 75, 2); assert.match(await bubble(), /7\d%/); await send('End'); assert.equal((await said('change')).length, 1); assert.equal(await bubble(), null);
});
test('a second finger beside a drag makes it fine', async () => {
  await put(KNOB); const k = await at('pro-knob', '.dial'); await slide([[k.x, k.y]], [[k.x, k.y - 28]], { stay: true, steps: 7 }); await wait(60); const was = await get('pro-knob', 'value'); assert.ok(was > 55);
  await send('Start', [k.x, k.y - 28], [600, 900]); for (let i = 1; i <= 10; i += 1) await send('Move', [k.x, k.y - 28 - i * 4], [600, 900]); near(await get('pro-knob', 'value') - was, 2, 1); assert.match(await bubble(), /fine/); await send('End');
});
test('a double tap resets, a tap on the number types', async () => {
  await put(KNOB.replace('value="50"', 'value="80"')); const k = await at('pro-knob', '.dial'); await tap(k.x, k.y); await tap(k.x + 5, k.y + 4); assert.equal(await get('pro-knob', 'value'), 50);
  const n = await at('pro-knob', '.typed'); await page.touchscreen.tap(n.x, n.y); await wait(50); await page.keyboard.type('12'); await page.keyboard.press('Enter'); assert.equal(await get('pro-knob', 'value'), 12);
});
test('a finger pulled away from a fader moves it slower', async () => {
  await put('<div style="padding:200px"><pro-fader value="0"></pro-fader></div>'); const c = await at('pro-fader', '.cap'); await slide([[c.x, c.y]], [[c.x, c.y + 60]], { stay: true }); const p = () => get('pro-fader', 'position'), a = await p();
  await send('Move', [c.x + 200, c.y + 60]); const b = await p(); await send('Move', [c.x + 200, c.y + 100]); near(b - await p(), 4 / 178, 0.01); assert.ok(a - b < 0.02); assert.match(await bubble(), /fine/); await send('End');
});
test('a finger that scrolls past a slider or a field leaves it as it was', async () => {
  for (const [html, el] of [[SLIDER, 'pro-slider'], [FIELD, 'pro-field'], ['<pro-segment label="Fit" value="a" style="width:300px"><option value="a">A</option><option value="b">B</option></pro-segment>', 'pro-segment'], ['<pro-select label="V" value="a" style="width:300px"><option value="a">A</option><option value="b">B</option></pro-select>', 'pro-select']]) {
    await put(TALL(html)); const s = await at(el), was = await get(el, 'value'); await slide([[s.x + 60, s.y]], [[s.x + 60, s.y - 160]]); await wait(80);
    assert.equal(await get(el, 'value'), was, el); assert.equal((await said('change')).length, 0, el); assert.ok(await page.evaluate(() => document.querySelector('#roll').scrollTop) > 80, `${el} scrolls`); assert.equal(await page.evaluate((e) => document.querySelector(e).hasAttribute('open'), el), false);
  }
});
test('a finger takes a slider where it stands, and a tap goes there', async () => {
  await put(SLIDER); const t = await at('pro-slider', '.track'); await slide([[t.l + 40, t.y]], [[t.l + 40 + t.w / 4, t.y]]); near(await get('pro-slider', 'value'), 73, 4); await tap(t.l + t.w * 0.2, t.y); near(await get('pro-slider', 'value'), 20, 2); await wait(450); assert.equal((await said('change')).length, 2);
});
test('a finger moves a field sideways at once, and up after it has held still', async () => {
  await put(TALL(FIELD)); const f = await at('pro-field', 'input'); await slide([[f.x, f.y]], [[f.x + 60, f.y]]); near(await get('pro-field', 'value'), 126, 6);
  await page.evaluate(() => { document.querySelector('pro-field').value = 100; }); await slide([[f.x, f.y]], [[f.x, f.y - 60]], { still: 480 }); near(await get('pro-field', 'value'), 126, 6); assert.equal(await page.evaluate(() => document.querySelector('#roll').scrollTop), 0);
});
test('a tap on a field types at 16 pixels, with a minus beside it', async () => {
  await put(FIELD); const f = await at('pro-field', 'input'); await page.touchscreen.tap(f.x, f.y); await wait(60);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('pro-field').shadowRoot.querySelector('input')).fontSize), '16px'); await page.keyboard.type('40'); const m = await at('pro-field', '.sign'); await page.touchscreen.tap(m.x, m.y); await page.keyboard.press('Enter'); assert.equal(await get('pro-field', 'value'), -40);
});
test('a select opens at a tap, and its lines are 44 high', async () => {
  await put('<div style="padding:100px"><pro-select label="Voice" value="b" style="width:260px"><option value="a">Anna</option><option value="b">Bram</option></pro-select></div>'); const o = await at('pro-select', '.open'); await page.touchscreen.tap(o.x, o.y); await wait(300); const i = await at('pro-select', '[data-i="0"]'); assert.equal(i.h, 44); await page.touchscreen.tap(i.x, i.y); await wait(50); assert.equal(await get('pro-select', 'value'), 'a');
});

test('a finger on a clip scrolls the timeline; a chosen clip is moved', async () => {
  await put(LINE); const c = await at('pro-clip'); await slide([[c.x + 40, c.y]], [[c.x - 160, c.y]]); await wait(100); assert.ok(await scrolled() > 120); near((await clip('One')).start, 2); await wait(600);
  await page.evaluate(() => { document.querySelector('pro-timeline').shadowRoot.querySelector('.scroll').scrollLeft = 0; }); await wait(400);
  await tap(c.x, c.y); assert.equal((await clip('One')).selected, true); await slide([[c.x, c.y]], [[c.x + 33, c.y]]); near((await clip('One')).start, 3.3, 0.4); assert.equal((await said('change')).length, 1); assert.equal(await scrolled(), 0);
});
test('held still, a clip is picked up in one go', async () => { await put(LINE); const c = await at('pro-clip'); await slide([[c.x, c.y]], [[c.x + 33, c.y]], { still: 480 }); near((await clip('One')).start, 3.3, 0.4); assert.equal(await scrolled(), 0); });
test('a chosen clip is trimmed by its end', async () => { await put(LINE); const c = await at('pro-clip'); await tap(c.x, c.y); await slide([[c.l + c.w - 10, c.y]], [[c.l + c.w - 50, c.y]]); near((await clip('One')).end, 10.4, 0.5); near((await clip('One')).start, 2); });
test('held still and let go is a right click', async () => {
  await put(`${LINE}<pro-menu opens-on="pro-clip"><pro-item value="cut">Cut</pro-item></pro-menu>`); const c = await at('pro-clip'); await tap(c.x, c.y, 500); await wait(40); assert.ok(await page.evaluate(() => document.querySelector('pro-menu').hasAttribute('open'))); await wait(280); const i = await at('pro-item'); await page.touchscreen.tap(i.x, i.y); assert.equal((await said('pick'))[0].detail.value, 'cut');
});
test('two fingers zoom the timeline about the place between them, and carry it', async () => {
  await put(LINE); const c = await at('pro-timeline'), y = c.y; const time = (x) => page.evaluate((px) => document.querySelector('pro-timeline').at(px), x); const was = await time(400);
  await send('Start', [350, y]); await send('Start', [350, y], [450, y]); for (let i = 1; i <= 10; i += 1) await send('Move', [350 - i * 5, y], [450 + i * 5, y]); await wait(60); near(await get('pro-timeline', 'zoom'), 40, 2); near(await time(400), was, 0.3);
  const z = await get('pro-timeline', 'zoom'); for (let i = 1; i <= 10; i += 1) await send('Move', [300 - i * 5, y], [500 - i * 5, y]); await wait(60); near(await time(350), was, 0.4); near(await get('pro-timeline', 'zoom'), z, 1); await send('End'); near((await clip('One')).start, 2);
});
test('an empty place held still draws a box round clips', async () => { await put(LINE); const b = await at('pro-lane:nth-of-type(2)'), c = await at('pro-clip'); await slide([[c.l + 300, b.y]], [[c.l + 60, c.y]], { still: 480, stay: true }); await wait(60); await send('End'); assert.equal(await page.evaluate(() => document.querySelector('pro-timeline').chosen.length), 2); });

test('two fingers move, size and turn a box on the picture', async () => {
  await put(STAGE); const b = await at('pro-box'); await send('Start', [b.x - 60, b.y]); await send('Start', [b.x - 60, b.y], [b.x + 60, b.y]);
  for (let i = 1; i <= 12; i += 1) { const r = 60 + i * 2.5, a = i * 2.5 / 57.296; await send('Move', [b.x - r * Math.cos(a), b.y - r * Math.sin(a)], [b.x + r * Math.cos(a), b.y + r * Math.sin(a)]); }
  await send('End'); const v = await get('pro-box', 'value'); assert.equal(v.turn, 30); near(v.w, 60, 1); near(v.x + v.w / 2, 50, 0.3); near(v.y + v.h / 2, 50, 0.3); assert.equal((await said('change')).length, 1);
});
test('a finger moves a small box although its corners reach over it', async () => { await put(STAGE.replace('w="40" h="40"', 'w="8" h="12"')); const b = await at('pro-box'); await slide([[b.x + 8, b.y + 8]], [[b.x + 88, b.y + 8]]); const v = await get('pro-box', 'value'); near(v.w, 8); assert.ok(v.x > 36); });
test('a finger sizes a box by a corner', async () => { await put(STAGE); const b = await at('pro-box'); await slide([[b.l + b.w + 6, b.t + b.h + 6]], [[b.l + b.w + 66, b.t + b.h + 6]]); const v = await get('pro-box', 'value'); assert.ok(v.w > 45); near(v.x, 30, 0.2); });
test('a list scrolls under a finger, and its grip moves a line', async () => {
  await put(TALL('<pro-list value="a"><pro-line value="a">A</pro-line><pro-line value="b">B</pro-line><pro-line value="c">C</pro-line></pro-list>')); const order = () => page.evaluate(() => document.querySelector('pro-list').items.map((x) => x.value).join('')); const n = await at('pro-line');
  await slide([[n.x, n.y]], [[n.x, n.y - 100]]); await wait(80); assert.equal(await order(), 'abc'); await page.evaluate(() => { document.querySelector('#roll').scrollTop = 0; }); await wait(50);
  const g = await at('pro-line', '.grip'); await slide([[g.x, g.y]], [[g.x, g.y + 100]]); assert.equal(await order(), 'bca'); const l = await at('pro-line:nth-child(1)'); await slide([[l.x, l.y]], [[l.x, l.y + 70]], { still: 480 }); assert.equal(await order(), 'cba');
});
test('in a narrow list the star and the eye of every line stand in one row each, inside the line, and a state is whole', async () => {
  await put(`<pro-list order eyes stars style="width:280px"><pro-line value="a" icon="text">Title</pro-line><pro-line value="b" icon="camera">Camera, wide shot from the balcony</pro-line><pro-line value="c" state="unknown">Old take</pro-line><pro-line value="d" state="working" detail="Camera B, 1:12:04">Interview 2</pro-line></pro-list>`); await wait(80);
  const all = await page.evaluate(() => [...document.querySelectorAll('pro-line')].map((l) => { const r = (s) => l.shadowRoot.querySelector(s).getBoundingClientRect(), s = r('.tail pro-state'), t = r('.tail'); return { end: r('.row').right, star: r('.star').left, eye: r('.eye').left, last: r('.eye').right, name: r('.name').width, cut: s.width > 0 && s.right > t.right + 0.5 }; }));
  for (const l of all) { assert.ok(l.last <= l.end, JSON.stringify(l)); assert.equal(l.star, all[0].star); assert.equal(l.eye, all[0].eye); assert.equal(l.cut, false); assert.ok(l.name >= 60, JSON.stringify(l)); }
});
test('a curve takes a double tap', async () => { await put('<pro-curve points="0,0 1,1" style="width:500px"></pro-curve>'); const a = await at('pro-curve', '.area'); await tap(a.x, a.y + 30); await tap(a.x, a.y + 30); assert.equal((await get('pro-curve', 'list')).length, 3); });
const DRAWER = '<div style="height:100vh;display:grid"><pro-split fold-under="900" size="300" unit="px" from-end><div slot="a" id="work">Work</div><pro-drawer slot="b" id="d" label="Adjust"><pro-slider label="Opacity" value="50"></pro-slider></pro-drawer></pro-split></div><pro-button data-pro-opens="d" style="position:fixed;left:0;top:0">Adjust</pro-button>';
test('on a phone a panel comes from below, is dragged taller and flicked away', async () => {
  await open(390, 750); await put(DRAWER); assert.equal((await at('#work')).w, 390); assert.equal(await page.evaluate(() => document.querySelector('#d').matches(':popover-open')), false);
  const b = await at('pro-button'); await page.touchscreen.tap(b.x, b.y); await wait(60); let d = await at('#d'); near(d.h, 345, 2); near(d.t + d.h, 750, 1); assert.equal((await said('change')).length, 0);
  await slide([[195, d.t + 20]], [[195, d.t - 200]], { steps: 20 }); await wait(60); near((await at('#d')).h, 675, 2); d = await at('#d'); await slide([[195, d.t + 20]], [[195, 700]], { steps: 10 }); await wait(60); assert.equal(await get('#d', 'open'), false); assert.equal(await get('pro-button', 'on'), false);
});
test('on an iPad held upright it stands in a corner below the picture, from the side where the window lies, and beside the work in a wide one', async () => {
  await put(DRAWER); await page.evaluate(() => { document.querySelector('#d').open = true; }); await wait(60); let d = await at('#d'); near(d.l + d.w, 820, 1); near(d.t + d.h, 1180, 1); near(d.h, 543, 2); assert.ok(d.l > 300);
  await page.setViewportSize({ width: 844, height: 390 }); await wait(80); d = await at('#d'); near(d.l + d.w, 844, 1); assert.equal(d.h, 390); await slide([[d.l + 60, 20]], [[d.l + 240, 20]]); await wait(60); assert.equal(await get('#d', 'open'), false);
  await page.setViewportSize({ width: 1180, height: 820 }); await wait(60); assert.equal((await at('#work')).w, 879); assert.equal((await at('#d')).w, 300);
});
test('the line between two panes is not taken through what lies over it: the head of a drawer is dragged, and an open menu picks', async () => {
  const items = Array.from({ length: 9 }, (_, i) => `<pro-item value="${i}">Item ${i}</pro-item>`).join('');
  await open(390, 750); await put(`<div style="height:100vh;display:grid"><pro-split id="s" down size="56"><div slot="a"><pro-menu id="m" label="More"><pro-button slot="open" style="margin:200px 0 0 20px">More</pro-button>${items}</pro-menu></div><div slot="b"><pro-drawer id="d" label="Adjust">Opacity</pro-drawer></div></pro-split></div>`);
  const y = (await at('#s', '.line')).y, b = await at('#m pro-button'); await tap(b.x, b.y); await wait(200);
  const over = await page.evaluate((y) => [...document.querySelectorAll('pro-item')].map((i) => { const r = i.getBoundingClientRect(); return [i.value, r.x + 40, r.y + r.height / 2]; }).sort((a, b) => Math.abs(a[2] - y) - Math.abs(b[2] - y))[0], y); assert.ok(Math.abs(over[2] - y) < 22, String(over)); await tap(over[1], over[2]); await wait(100);
  assert.deepEqual((await said('pick')).map((e) => e.full.value), [over[0]]); assert.equal(await get('#s', 'size'), 56);
  await page.evaluate(() => { document.querySelector('#d').open = true; }); await wait(100); const d = await at('#d'); assert.ok(Math.abs(d.t + 26 - y) < 22, String(d.t - y)); await slide([[120, d.t + 26]], [[120, 740]], { steps: 10 }); await wait(60); assert.equal(await get('#d', 'open'), false); assert.equal(await get('#s', 'size'), 56);
});
test('two fingers tapped at once undo, but on keys and pads they are a chord', async () => {
  await put('<pro-knob id="k" label="Mix" value="50"></pro-knob><pro-keyboard id="y" label="Keys" low="48" high="72" style="width:700px;height:160px"></pro-keyboard><div style="display:flex;gap:8px"><pro-pad-button class="p" label="Kick"></pro-pad-button><pro-pad-button class="p" label="Snare"></pro-pad-button></div>');
  await page.evaluate(() => { window.h = new window.ui.ProUndoStack(); document.querySelector('#k').change(70); }); await wait(30); const k = await at('#y'), p = await at('.p');
  for (const two of [[[k.x - 60, k.t + k.h - 20], [k.x + 60, k.t + k.h - 20]], [[p.x, p.y], [p.x + p.w + 8, p.y]]]) { await send('Start', ...two); await wait(60); await send('End'); await wait(60); assert.equal(await get('#k', 'value'), 70); }
  await send('Start', [300, 700], [360, 700]); await wait(60); await send('End'); await wait(60); assert.equal(await get('#k', 'value'), 50); await page.evaluate(() => window.h.end());
});
test('held still, a button with only an icon says its name and is not pressed', async () => {
  await put('<div style="padding:200px"><pro-button icon="cut" label="Split at the playhead"></pro-button></div>'); await page.evaluate(() => { window.pressed = 0; document.querySelector('pro-button').addEventListener('click', () => { window.pressed += 1; }); }); const b = await at('pro-button');
  await send('Start', [b.x, b.y]); await wait(620); assert.match(await bubble(), /Split at the playhead/); await send('End'); await wait(100); assert.equal(await page.evaluate(() => window.pressed), 0); await page.touchscreen.tap(b.x, b.y); await wait(50); assert.equal(await page.evaluate(() => window.pressed), 1);
});
test('after two fingers on the page a tap still presses', async () => {
  await put('<div style="padding:200px;display:flex;gap:40px"><pro-button class="b" icon="cut" label="Split at the playhead"></pro-button><pro-button class="b" icon="undo" label="Undo"></pro-button></div>'); await page.evaluate(() => { window.pressed = 0; for (const b of document.querySelectorAll('.b')) b.addEventListener('click', () => { window.pressed += 1; }); });
  const b = await at('.b'); await send('Start', [b.x, b.y], [b.x + b.w + 40, b.y]); await wait(300); await send('End'); await wait(300); const was = await page.evaluate(() => window.pressed);
  await page.touchscreen.tap(b.x, b.y); await wait(50); assert.equal(await page.evaluate(() => window.pressed), was + 1); await page.touchscreen.tap(b.x, b.y); await wait(50); assert.equal(await page.evaluate(() => window.pressed), was + 2);
});
test('a lane that a double tap folds does not press the button that comes under the finger', async () => {
  await put('<pro-timeline style="height:400px;width:800px" length="60" zoom="10"><pro-lane id="v" label="Voice" kind="sound" controls="mute solo record"></pro-lane><pro-lane label="Music" kind="sound" controls="mute solo record"></pro-lane></pro-timeline>'); const w = await at('#v', '.words'), x = w.l + w.w - 3;
  await tap(x, w.y); await wait(60); await tap(x, w.y); await wait(120); assert.equal(await get('#v', 'open'), false); assert.deepEqual([await get('#v', 'armed'), await get('#v', 'solo'), await get('#v', 'muted')], [false, false, false]);
});
test('a finger on the ruler of a timeline has the time beside it, and takes it away as it leaves', async () => {
  await put(`<div style="padding-top:200px">${LINE}</div>`); const w = await at('pro-timeline', '.way'); await slide([[w.l + 200, w.y]], [[w.l + 260, w.y]], { stay: true }); assert.equal(await bubble(), await page.evaluate(() => { const tl = document.querySelector('pro-timeline'); return tl.T.write(tl.time); })); await send('End'); await wait(40); assert.equal(await bubble(), null);
});
test('nothing went wrong on the way', async () => { await put(`${KNOB}${FIELD}${LINE}${STAGE}`); assert.deepEqual(errors, []); });
