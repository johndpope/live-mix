// Pictures and media: the stage and what is on it, a sound, the line under a
// player, scopes, a transcript and a comparison.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, near, alike } from './tools.mjs';
const t = onPage({ width: 1000, height: 760 });
// What these elements say beside the events every page of the tests writes down.
const hear = (...types) => t.run((list) => { for (const type of list) document.addEventListener(type, (e) => window.said.push({ type, detail: null, full: JSON.parse(JSON.stringify(e.detail)) })); }, types);
const rect = () => t.run(() => { const r = document.querySelector('pro-stage').rect; return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const box = (sel = '#a') => t.get(sel, 'value');
const chosen = () => t.run(() => document.querySelector('pro-stage').chosenAll.map((b) => b.id));
// A place on the picture, in percent of it.
const on = async (x, y) => { const r = await rect(); return { x: r.x + r.w * x / 100, y: r.y + r.h * y / 100 }; };
const wheel = async (p, dy, mod) => { await t.page.mouse.move(p.x, p.y); if (mod) await t.page.keyboard.down('Control'); await t.page.mouse.wheel(0, dy); if (mod) await t.page.keyboard.up('Control'); await t.wait(40); };
const noErrors = () => assert.deepEqual(t.errors, []);
const STAGE = (inner, more = '') => `<pro-stage size="1920x1080" style="width:640px;height:360px;margin:20px" ${more}>${inner}</pro-stage>`;
const A = '<pro-box id="a" label="Title" x="20" y="20" w="30" h="30" selected></pro-box>';

// The stage ---------------------------------------------------------------
test('a zoom keeps what is under the pointer, near and far', async () => {
  await t.put(STAGE(A));
  for (const zoom of [100, 800, 10]) {
    await t.run((z) => document.querySelector('pro-stage').zoomTo(z), zoom); await t.wait(30);
    const p = { x: 300, y: 170 }, was = await rect(), at = [(p.x - was.x) / was.w, (p.y - was.y) / was.h];
    await wheel(p, zoom === 800 ? 60 : -60, true);
    const r = await rect(); assert.notEqual(Math.round(r.w), Math.round(was.w));
    near(r.x + r.w * at[0], p.x, 1); near(r.y + r.h * at[1], p.y, 1);
  }
  assert.ok((await t.said('zoom')).length > 0); noErrors();
});
test('at 800 percent a handle is as large as at any other', async () => {
  await t.put(STAGE(A)); await t.run(() => document.querySelector('pro-stage').zoomTo('chosen')); await t.run(() => document.querySelector('pro-stage').zoomTo(800)); await t.wait(30);
  near((await t.at('#a', '.se')).w, 24, 0.1); assert.equal(await t.style('pro-stage', '.frame', 'imageRendering'), 'pixelated');
});
test('the wheel goes about once it is zoomed, a double click fits and goes back', async () => {
  await t.put(STAGE('')); await wheel({ x: 300, y: 200 }, 100); assert.equal(await t.get('pro-stage', 'zoom'), 0);
  await t.run(() => document.querySelector('pro-stage').zoomTo(100)); await wheel({ x: 300, y: 200 }, 100); near(await t.get('pro-stage', 'panY'), 100 / 1080 * 100, 0.1);
  await t.page.mouse.dblclick(300, 200); assert.equal(await t.get('pro-stage', 'zoom'), 0); await t.wait(450); await t.page.mouse.dblclick(300, 200); assert.equal(await t.get('pro-stage', 'zoom'), 100);
});
test('Space and a drag go about and move no box; the middle button too', async () => {
  await t.put(STAGE(A)); await t.run(() => document.querySelector('pro-stage').zoomTo(100)); const was = await box(), p = await on(35, 35), r = await rect();
  await t.drag(p, { x: p.x + 40, y: p.y + 30 }, { keys: ['Space'] }); assert.deepEqual(await box(), was); near((await rect()).x - r.x, 40, 1.5);
  await t.page.mouse.move(p.x, p.y); await t.page.mouse.down({ button: 'middle' }); await t.page.mouse.move(p.x + 10, p.y); await t.page.mouse.move(p.x - 20, p.y); await t.page.mouse.up({ button: 'middle' });
  assert.ok((await rect()).x < r.x + 35); assert.deepEqual(await box(), was);
});
test('a guide is pulled out of a ruler, snapped to, put back and undone', async () => {
  await t.put(STAGE('<pro-box id="a" x="40" y="40" w="10" h="10"></pro-box>', 'rulers')); await t.run(() => { window.h = new ProUndoStack(); });
  const rule = await t.at('pro-stage', '.rule.x'), to = await on(30, 50); await t.drag({ x: rule.x, y: rule.y }, to, { keys: ['Control'] });
  const guides = await t.get('pro-stage', 'guides'); assert.match(guides, /^x:3\d|^x:29/); assert.equal((await t.said('change'))[0].prop, 'guides');
  const at = Number(guides.slice(2)), a = await on(45, 45), px = (await rect()).w / 100; await t.drag(a, { x: a.x + (at - 40) * px + 3, y: a.y + 40 }); near((await box()).x, at, 0.11);
  await t.run(() => { window.h.undo(); window.h.undo(); }); assert.equal(await t.get('pro-stage', 'guides'), '');
  await t.run(() => window.h.redo()); const g = await t.at('pro-stage', '.g'); await t.drag({ x: g.x, y: g.y + 60 }, { x: rule.l, y: g.y + 60 }); assert.equal(await t.get('pro-stage', 'guides'), ''); noErrors();
});
test('a guide goes by keys, and stays where guides are locked', async () => {
  await t.put(STAGE('', 'guides="x:50 y:20"')); await t.run(() => document.querySelector('pro-stage').shadowRoot.querySelector('.g').focus()); await t.key('ArrowRight', 'ArrowRight'); await t.wait(550);
  near(Number((await t.get('pro-stage', 'guides')).split(' ')[0].slice(2)), 50 + 200 / 1920, 0.01); assert.equal((await t.said('change')).length, 1); await t.key('Delete'); assert.equal(await t.get('pro-stage', 'guides'), 'y:20');
  await t.set('pro-stage', { lockGuides: true }); await t.wait(30); const g = await t.at('pro-stage', '.g'); await t.dragBy({ x: g.x + 100, y: g.y }, 0, 60); assert.equal(await t.get('pro-stage', 'guides'), 'y:20');
});
test('handles and badges rest after a while, and not while something there has the focus', async () => {
  await t.put(STAGE(`${A}<span slot="tl">LIVE</span>`, 'rest="0.2"')); await t.page.mouse.move(300, 200); await t.wait(500);
  const shown = () => t.run(() => getComputedStyle(document.querySelector('#a').shadowRoot.querySelector('.grips')).display); assert.equal(await shown(), 'none');
  await t.page.mouse.move(310, 200); await t.wait(50); assert.equal(await shown(), 'block'); await t.focus('#a'); await t.wait(500); assert.equal(await shown(), 'block');
});
test('⇧ click, a box drawn round them and one frame for all', async () => {
  await t.put(STAGE('<pro-box id="a" x="10" y="10" w="20" h="20"></pro-box><pro-box id="b" x="50" y="10" w="20" h="20"></pro-box><pro-box id="c" x="50" y="50" w="20" h="20"></pro-box>'));
  const p = await on(20, 20); await t.page.mouse.click(p.x, p.y); const q = await on(60, 20); await t.page.keyboard.down('Shift'); await t.page.mouse.click(q.x, q.y); await t.page.keyboard.up('Shift'); assert.deepEqual(await chosen(), ['a', 'b']);
  await t.drag(await on(2, 2), await on(75, 75)); assert.deepEqual(await chosen(), ['a', 'b', 'c']);
  const was = await Promise.all(['#a', '#b', '#c'].map(box)), h = await t.at('pro-stage', '.many .se'); await t.dragBy(h, 40, 22, { keys: ['Control'] });
  const now = await Promise.all(['#a', '#b', '#c'].map(box)), frame = (l) => { const x = Math.min(...l.map((v) => v.x)), y = Math.min(...l.map((v) => v.y)); return l.map((v) => [(v.x - x) / (Math.max(...l.map((o) => o.x + o.w)) - x), (v.y - y) / (Math.max(...l.map((o) => o.y + o.h)) - y)]); };
  assert.ok(now[0].w > was[0].w + 1); frame(now).flat().forEach((v, i) => near(v, frame(was).flat()[i], 0.01));
  const told = (await t.said('change')).at(-1); assert.equal(told.prop, 'boxes'); assert.equal(told.from.boxes.length, 3); noErrors();
});
test('several boxes are put back as one', async () => {
  await t.put(STAGE('<pro-box id="a" x="10" y="10" w="20" h="20" selected></pro-box><pro-box id="b" x="50" y="50" w="20" h="20" selected></pro-box>')); await t.run(() => { window.h = new ProUndoStack(); }); const was = [await box('#a'), await box('#b')];
  await t.dragBy(await on(20, 20), 60, 30, { keys: ['Control'] }); assert.ok((await box('#b')).x > 55); await t.run(() => window.h.undo()); assert.deepEqual([await box('#a'), await box('#b')], was);
  await t.dragBy(await on(20, 20), 60, 30, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); assert.deepEqual([await box('#a'), await box('#b')], was);
});
test('a second press takes the box below, a double click on words writes them', async () => {
  await t.put(STAGE('<pro-box id="a" label="Under" x="20" y="20" w="40" h="40"></pro-box><pro-box id="b" label="Over" x="20" y="20" w="40" h="40"></pro-box>')); const p = await on(40, 40);
  await t.page.mouse.click(p.x, p.y); assert.deepEqual(await chosen(), ['b']); await t.wait(450); await t.page.mouse.click(p.x, p.y); assert.deepEqual(await chosen(), ['a']); await t.wait(450); await t.page.mouse.click(p.x, p.y); assert.deepEqual(await chosen(), ['b']);
  await t.set('#b', { isText: true, words: 'Hello' }); await t.wait(500); const w = await t.at('#b', '.words'); await t.page.mouse.dblclick(w.l + 40, w.y); assert.deepEqual(await chosen(), ['b']);
  await t.page.keyboard.type('Bye'); await t.key('Enter'); assert.equal(await t.get('#b', 'words'), 'Bye'); const c = (await t.said('change')).at(-1); assert.deepEqual([c.from.words, c.to.words, c.prop], ['Hello', 'Bye', 'words']);
});
test('a right click names what lies under it', async () => {
  await t.put(STAGE('<pro-box id="a" label="Under" x="20" y="20" w="40" h="40"></pro-box><pro-box id="b" label="Over" x="20" y="20" w="40" h="40"></pro-box>')); await hear('under'); const p = await on(40, 40);
  await t.page.mouse.click(p.x, p.y, { button: 'right' }); assert.equal((await t.said('under'))[0].boxes.length, 2); await t.key('ArrowDown', 'ArrowDown', 'Enter'); await t.wait(50); assert.deepEqual(await chosen(), ['a']); noErrors();
});
test('equal gaps are found and shown', async () => {
  await t.put(STAGE('<pro-box x="5" y="40" w="10" h="10"></pro-box><pro-box x="22" y="40" w="10" h="10"></pro-box><pro-box id="a" x="60" y="42" w="10" h="10"></pro-box>')); const p = await on(65, 47), px = (await rect()).w / 100;
  await t.drag(p, { x: p.x - 21 * px - 3, y: p.y }, { hold: true }); near((await box()).x, 39, 0.15); assert.equal(await t.run(() => document.querySelector('pro-stage').shadowRoot.querySelectorAll('.gap').length), 2); await t.page.mouse.up();
  assert.equal(await t.run(() => document.querySelector('pro-stage').shadowRoot.querySelectorAll('.gap').length), 0);
});
test('lined up and spread out', async () => {
  await t.put(STAGE('<pro-box id="a" x="10" y="10" w="10" h="10" selected></pro-box><pro-box id="b" x="24" y="40" w="20" h="10" selected></pro-box><pro-box id="c" x="70" y="70" w="10" h="10" selected></pro-box>'));
  await t.run(() => document.querySelector('pro-stage').align('spread-across')); near((await box('#b')).x, 35, 0.1); await t.run(() => document.querySelector('pro-stage').align('right')); near((await box('#b')).x, 60, 0.1); near((await box('#a')).x, 70, 0.1);
});
for (const tool of ['pen', 'highlighter', 'box', 'oval', 'arrow', 'line', 'crop', 'eraser']) test(`the ${tool} tells percent of the picture, also zoomed and moved`, async () => {
  await t.put(STAGE('<pro-box id="a" x="40" y="40" w="10" h="10"></pro-box>', `tool="${tool}"`)); await hear('draw');
  for (const zoom of [0, 60]) {
    await t.run((z) => { const s = document.querySelector('pro-stage'); if (z) s.viewTo(z, 6, -4); }, zoom); await t.wait(30); const a = await on(30, 32), b = await on(60, 61);
    await t.page.mouse.move(a.x, a.y); await t.page.mouse.down(); await t.page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await t.page.mouse.move(b.x, b.y, { steps: 4 }); await t.page.mouse.up();
    const d = (await t.said('draw')).at(-1); assert.equal(d.tool, tool); near(d.points[0][0], 30, 0.3); near(d.points.at(-1)[1], 61, 1); near(d.w, 30, 1); near(d.h, 29, 1);
    if (tool !== 'crop') assert.match(d.svg, /^<(path|rect|ellipse)/); if (tool === 'eraser') assert.equal(d.boxes.length, 1);
  }
  noErrors();
});
test('a pin and words are put where it is pressed; Escape in a stroke tells nothing; once goes back', async () => {
  await t.put(STAGE('', 'tool="pin"')); await hear('draw', 'tool'); const p = await on(25, 75); await t.page.mouse.click(p.x, p.y); near((await t.said('draw'))[0].x, 25, 0.2);
  await t.set('pro-stage', { tool: 'text' }); await t.page.mouse.click(p.x, p.y); await t.page.keyboard.type('Louder'); await t.key('Enter'); const d = (await t.said('draw')).at(-1); assert.equal(d.text, 'Louder'); near(d.y, 75, 0.4); // A pointer stands on whole pixels in WebKit.
  await t.set('pro-stage', { tool: 'pen' }); const n = (await t.said('draw')).length; await t.dragBy(p, 80, -40, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); assert.equal((await t.said('draw')).length, n);
  await t.set('pro-stage', { once: true }); await t.dragBy(p, 80, -40); assert.equal(await t.get('pro-stage', 'tool'), ''); assert.equal((await t.said('tool')).length, 1);
});
test('keys tell what is asked for, ⌥ and a drag make a copy', async () => {
  await t.put(STAGE(A)); await t.focus('#a'); await t.key(']', '[', 'Shift+]', 'Shift+[', 'Delete', 'Control+d', 'Control+c', 'Control+v'); assert.deepEqual((await t.said('edit')).map((e) => e.do), ['forward', 'backward', 'to-front', 'to-back', 'remove', 'duplicate', 'copy', 'paste']);
  const was = await box(); await t.dragBy(await on(30, 30), 64, 0, { keys: ['Alt', 'Control'] }); assert.deepEqual(await box(), was); const e = (await t.said('edit')).at(-1); assert.equal(e.do, 'duplicate'); near(e.places[0].x, 20 + 6400 / (await rect()).w, 0.1); assert.equal((await t.said('change')).length, 0);
});
test('Escape lets go, and Tab goes from box to box', async () => {
  await t.put(STAGE('<pro-box id="a" x="10" y="10" w="20" h="20" selected></pro-box><pro-box id="b" x="50" y="10" w="20" h="20"></pro-box>')); await t.focus('#a'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-box#b'); await t.key('Enter'); assert.deepEqual(await chosen(), ['b']); await t.key('Escape'); assert.deepEqual(await chosen(), []);
});
test('it says what is missing and what it waits for', async () => {
  await t.put(STAGE('', 'empty="Nothing here yet"')); const text = () => t.run(() => { const el = document.querySelector('pro-stage').shadowRoot.querySelector('.told'); return el.hidden ? '' : el.textContent; }); assert.equal(await text(), 'Nothing here yet');
  await t.set('pro-stage', { busy: 'Drawing' }); await t.wait(100); assert.notEqual(await text(), 'Drawing'); await t.wait(400); assert.equal(await text(), 'Drawing');
});
test('its own list of zooms, and its keys', async () => {
  await t.put(STAGE(A, 'zooms')); await t.focus('#a'); await t.key('0'); assert.equal(Math.round(await t.get('pro-stage', 'zoom')), 100); await t.key('+'); assert.equal(Math.round(await t.get('pro-stage', 'zoom')), 125); await t.key('Shift+Digit1'); assert.equal(await t.get('pro-stage', 'zoom'), 0); await t.key('Shift+Digit2'); assert.ok(await t.get('pro-stage', 'zoom') > 50);
  await t.run(() => { const s = document.querySelector('pro-stage').shadowRoot.querySelector('pro-select'); s.pick('200'); }); assert.equal(Math.round(await t.get('pro-stage', 'zoom')), 200); assert.equal((await t.said('change')).length, 0);
});
test('a file dropped on it tells where', async () => {
  await t.put(STAGE('', 'accepts="file:image/*"')); const p = await on(50, 25);
  await t.run((q) => { const d = new DataTransfer(); d.items.add(new File(['x'], 'still.png', { type: 'image/png' })); const s = document.querySelector('pro-stage'); for (const type of ['dragenter', 'dragover', 'drop']) s.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: d, clientX: q.x, clientY: q.y })); }, p);
  const e = (await t.said('place'))[0]; near(e.x, 50, 0.4); near(e.y, 25, 0.4);
});

// The box -----------------------------------------------------------------
test('the tag of a turn names what is turned, or says how many layers are, and how far', async () => {
  const tag = () => t.run(() => [...document.querySelectorAll('body > [popover]')].find((p) => p.matches(':popover-open') && !p.shadowRoot)?.textContent ?? null), B = '<pro-box id="b" label="Logo" x="60" y="60" w="20" h="20" selected></pro-box>';
  for (const [boxes, sel, part, words] of [[A, '#a', '.grips', 'Title'], [A.replace('label="Title"', ''), '#a', '.grips', 'Box'], [A.replace('Title', 'The title of the first part'), '#a', '.grips', /^The title .*…part$/], [A + B, 'pro-stage', '.many', '2 layers'], [`${A}${B}${B.replace('"b"', '"c"').replace('x="60"', 'x="30"')}`, 'pro-stage', '.many', '3 layers']]) {
    await t.put(STAGE(boxes)); await t.wait(30); await t.dragBy(await t.at(sel, `${part} > .turn`), 30, 6, { hold: true }); const [name, deg] = (await tag()).split('   '); if (words instanceof RegExp) assert.match(name, words); else assert.equal(name, words);
    assert.match(deg, /^\d+(\.\d)?°$/); if (sel === '#a') assert.equal(parseFloat(deg), await t.get('#a', 'turn')); await t.key('Escape'); await t.page.mouse.up(); assert.equal(await tag(), null);
  }
});
test('while a handle of a box is in the hand only that one is drawn, and filled, of one box, of several and of an arrow, and however it is let go of all are drawn again', async () => {
  // Of what the tag lies over nothing is seen.
  const accent = await t.colour('accent'), drawn = (sel, part) => t.run(([s, p]) => { const g = [...document.querySelectorAll('body > [popover]')].find((x) => x.matches(':popover-open'))?.getBoundingClientRect(); return [...document.querySelector(s).shadowRoot.querySelectorAll(`${p} > b`)].filter((b) => b.checkVisibility()).map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.grip, [r.x + r.width / 2, r.y + r.height / 2]]; }).filter(([, [x, y]]) => !g || x < g.left || x > g.right || y < g.top || y > g.bottom); }, [sel, part]).then(async (all) => { const c = await t.colours(all.map(([, p]) => p), 3, 3); return { white: all.filter((_, i) => c[i].every((v) => v > 195)).map(([k]) => k).sort().join(' '), filled: all.filter((_, i) => alike(c[i], accent)).map(([k]) => k).join(' ') }; });
  const out = { 'let go of': () => t.page.mouse.up(), Escape: () => t.key('Escape'), 'another window': () => t.run(() => dispatchEvent(new Event('blur'))) };
  const TWO = `${A}<pro-box id="b" x="60" y="60" w="20" h="20" selected></pro-box>`, ARROW = '<pro-box id="a" mark="arrow" from="70,70" to="30,30" selected></pro-box>', SIDES = 'e n ne nw', REST = 's se sw turn w';
  for (const [boxes, sel, part, all, grips] of [[A, '#a', '.grips', `${SIDES} ${REST}`, ['nw', 'turn']], [A.replace('selected', 'radius="10" selected'), '#a', '.grips', `${SIDES} radius ${REST}`, ['radius']], [TWO, 'pro-stage', '.many', 'ne nw se sw turn', ['nw', 'turn']], [ARROW, '#a', '.grips', 'from to', ['from', 'to']]]) for (const grip of grips) for (const [how, go] of Object.entries(out)) {
    await t.put(STAGE(boxes, 'snap="false"')); await t.wait(30); const rest = { white: all, filled: '' }; assert.deepEqual(await drawn(sel, part), rest, `${sel} at rest`);
    await t.dragBy(await t.at(sel, `${part} > .${grip}`), 14, 9, { hold: true }); await t.wait(30); assert.deepEqual(await drawn(sel, part), { white: '', filled: grip }, `${sel} ${grip} is held`);
    await go(); await t.wait(30); assert.deepEqual(await drawn(sel, part), rest, `${sel} ${grip}, ${how}`); await t.page.mouse.up();
  }
  noErrors();
});
test('inside a box the corner or side in the hand is filled too, and white again once it is let go of', async () => {
  await t.put(STAGE(`<pro-box id="a" x="20" y="20" w="50" h="50" selected crop><img src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='90'><rect width='160' height='90' fill='gray'/></svg>"></pro-box>`, 'snap="false"')); await t.wait(60);
  // Of a corner it is the angle itself that is drawn, three points thick, and of a side a line of that.
  const accent = await t.colour('accent'), corner = async (k) => { const p = await t.at('#a', `.${k}`), [dx, dy] = [/w/.test(k) ? 1.5 : /e/.test(k) ? -1.5 : 0, /n/.test(k) ? 1.5 : /s/.test(k) ? -1.5 : 0]; return (await t.colours([[p.x + dx, p.y + dy]], 2, 2))[0]; };
  for (const k of ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w']) for (const [how, go] of [['let go of', () => t.page.mouse.up()], ['Escape', () => t.key('Escape')]]) {
    assert.ok((await corner(k)).every((v) => v > 225), `${k} at rest`); await t.dragBy(await t.at('#a', `.${k}`), /w/.test(k) ? 9 : -9, /s/.test(k) ? -7 : 7, { hold: true }); await t.wait(30); const held = await corner(k); assert.ok(alike(held, accent, 40), `${k} is held: ${held}, and the accent is ${accent}`);
    await go(); await t.wait(30); assert.ok((await corner(k)).every((v) => v > 225), `${k}, ${how}`); await t.page.mouse.up();
  }
  noErrors();
});
test('what turns a box is a disc with an arrow in it that is whole and taken all over, also of a box as high as the stage, of several, and under a finger', async () => {
  for (const touch of [true, false]) for (const [sel, part, boxes] of [['#a', '.grips', '<pro-box id="a" x="20" y="30" w="60" h="50" selected></pro-box>'], ['#a', '.grips', '<pro-box id="a" x="20" y="0" w="60" h="100" selected></pro-box>'], ['pro-stage', '.many', '<pro-box id="a" x="10" y="0" w="30" h="100" selected></pro-box><pro-box id="b" x="60" y="20" w="30" h="80" selected></pro-box>']]) {
    await t.open({ viewport: { width: 820, height: 760 }, deviceScaleFactor: 2, ...(touch && { hasTouch: true, isMobile: true }) }); await t.put(STAGE(boxes, 'snap="false"').replace('margin:20px', 'margin:0')); await t.wait(60);
    const p = await t.at(sel, `${part} > .turn`), r = touch ? 11 : 8, round = Array.from({ length: 8 }, (_, i) => [p.x + Math.sin(i * Math.PI / 4) * (r - 1.6), p.y - Math.cos(i * Math.PI / 4) * (r - 1.6)]), where = `${touch ? 'a finger' : 'a mouse'}, ${sel}, ${p.y.toFixed(1)} from the top`;
    assert.deepEqual((await t.colours(round, 1, 1)).filter((c) => c.some((v) => v < 150)), [], `${where}: its edge is white all round`);
    // Something dark is drawn on the white, on more places on the right, where the arrow has its head.
    const spots = []; for (let x = -r + 3; x < r - 2; x += 1) for (let y = -r + 3; y < r - 2; y += 1) spots.push([p.x + x, p.y + y]); const dark = (await t.colours(spots, 1, 1)).filter((c) => c.every((v) => v < 110)).length / spots.length; assert.ok(dark > 0.12 && dark < 0.6, `${where}: ${dark.toFixed(2)} of it is the arrow`);
    // Wherever on the disc it is taken, and around it as far as a hand needs, it turns, and nothing else does.
    const far = touch ? 21 : 11; if (p.y > 40) round.push([p.x - far, p.y], [p.x + far, p.y], [p.x, p.y - far]);
    const cdp = touch && await t.context.newCDPSession(t.page), send = async (type, x, y) => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: type === 'End' ? [] : [{ x, y }] }); else if (type === 'End') await t.page.mouse.up(); else { await t.page.mouse.move(x, y); if (type === 'Start') await t.page.mouse.down(); } };
    for (const [x, y] of round) {
      await t.put(STAGE(boxes, 'snap="false"').replace('margin:20px', 'margin:0')); await t.wait(30); const was = await box(); await send('Start', x, y); for (const d of [4, 12, 20]) await send('Move', x + d, y); await send('End');
      const now = await box(); assert.ok(Math.abs(now.turn - was.turn) > 1, `${where}: taken at ${(x - p.x).toFixed(0)}, ${(y - p.y).toFixed(0)} it is turned by ${now.turn - was.turn}`); near(now.w, was.w, 0.01); near(now.h, was.h, 0.01);
    }
  }
  noErrors();
});
test('where the upper edge of a box is above the stage, what turns it is whole at the edge of the stage and is taken there, of several too, zoomed in, under the ruler, a little turned, and under a finger', async () => {
  for (const touch of [false, true]) for (const [how, sel, part, boxes, zoom] of [['one', '#a', '.grips', '<pro-box id="a" x="20" y="-12" w="60" h="60" selected></pro-box>'], ['one a little turned', '#a', '.grips', '<pro-box id="a" x="20" y="-30" w="60" h="80" turn="20" selected></pro-box>'], ['several', 'pro-stage', '.many', '<pro-box id="a" x="10" y="-30" w="30" h="70" selected></pro-box><pro-box id="b" x="60" y="20" w="30" h="40" selected></pro-box>'], ['zoomed in', '#a', '.grips', '<pro-box id="a" x="20" y="10" w="60" h="80" selected></pro-box>', 60], ['zoomed in, with rulers', '#a', '.grips', '<pro-box id="a" x="20" y="10" w="60" h="80" selected></pro-box>', 60]]) {
    await t.open({ viewport: { width: 820, height: 760 }, ...(touch && { hasTouch: true, isMobile: true }) }); const put = async () => { await t.put(STAGE(boxes, `snap="false" ${how.includes('rulers') ? 'rulers' : ''}`).replace('margin:20px', 'margin:0')); if (zoom) await t.run((z) => document.querySelector('pro-stage').zoomTo(z), zoom); await t.wait(60); }; await put();
    const p = await t.at(sel, `${part} > .turn`), r = touch ? 11 : 8, round = [0, 1, 2, 3].map((i) => [p.x + Math.sin(i * Math.PI / 2) * (r - 2), p.y - Math.cos(i * Math.PI / 2) * (r - 2)]), where = `${touch ? 'a finger' : 'a mouse'}, ${how}, ${p.y.toFixed(1)} from the top`;
    assert.ok(await t.run((q) => document.querySelector(q).getBoundingClientRect().top < 12, '#a'), where); assert.ok(p.y - r >= 0, where); assert.deepEqual((await t.colours(round, 1, 1)).filter((c) => c.some((v) => v < 150)), [], `${where}: its edge is white all round`);
    const cdp = touch && await t.context.newCDPSession(t.page), send = async (type, x, y) => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: type === 'End' ? [] : [{ x, y }] }); else if (type === 'End') await t.page.mouse.up(); else { await t.page.mouse.move(x, y); if (type === 'Start') await t.page.mouse.down(); } };
    // In the hand it goes along with the hand, and does not jump to where it would lie at rest.
    for (const [x, y] of [round[0], round[2]]) {
      await put(); const was = await box(); await send('Start', x, y); for (const d of [4, 12, 20]) await send('Move', x + d, y); const held = await t.at(sel, `${part} > .turn`); await send('End'); const now = await box();
      assert.ok(Math.abs(now.turn - was.turn) > 1, `${where}: taken at ${(y - p.y).toFixed(0)} it is turned by ${now.turn - was.turn}`); near(now.w, was.w, 0.01); near(now.h, was.h, 0.01); assert.ok(Math.hypot(held.x - x - 20, held.y - y) < 20, `${where}: held at ${held.x.toFixed()}, ${held.y.toFixed()}`);
    }
  }
  noErrors();
});
test('of forty chosen boxes that an app moves together the frame round them goes along, and is not placed anew for each of them', async () => {
  await t.put(STAGE(Array.from({ length: 40 }, (_, i) => `<pro-box x="${i % 8 * 9 + 5}" y="${Math.floor(i / 8) * 9 + 20}" w="8" h="8" selected></pro-box>`).join(''))); const was = await t.at('pro-stage', '.many');
  const n = await t.run(async () => { const s = document.querySelector('pro-stage'), follow = s.follow; let n = 0; s.follow = function follows() { n += 1; follow.call(this); }; for (const b of document.querySelectorAll('pro-box')) b.y += 10; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return n; });
  assert.ok(n < 4, `${n} times`); const now = await t.at('pro-stage', '.many'), { h } = await t.at('pro-stage', '.frame'); near(now.y - was.y, h / 10, 1); near(now.h, was.h, 1); noErrors();
});
test('⌥ sizes about the middle, a side can keep a shape', async () => {
  await t.put(STAGE(A)); const m = (v) => [v.x + v.w / 2, v.y + v.h / 2], was = m(await box()); await t.dragBy(await t.at('#a', '.se'), 40, 24, { keys: ['Alt', 'Control'] }); const v = await box(); assert.ok(v.w > 35); near(m(v)[0], was[0], 0.1); near(m(v)[1], was[1], 0.1);
  await t.set('#a', { ratio: '16/9' }); await t.wait(30); await t.dragBy(await t.at('#a', '.e'), 40, 0, { keys: ['Control'] }); const n = await box(); near(n.w * 16 / (n.h * 9), 16 / 9, 0.02);
});
test('sizing takes the middle line of the picture', async () => {
  await t.put(STAGE('<pro-box id="a" x="20" y="20" w="25" h="30" ratio="free" selected></pro-box>')); const h = await t.at('#a', '.e'), px = (await rect()).w / 100; await t.drag(h, { x: h.x + 5 * px - 3, y: h.y }); near((await box()).w, 30, 0.05);
});
test('within, it cannot leave, also turned', async () => {
  await t.put(STAGE('<pro-box id="a" x="40" y="40" w="20" h="20" stays-within selected></pro-box>')); await t.dragBy(await on(50, 50), 600, 40, { keys: ['Control'] }); let v = await box(); near(v.x + v.w, 100, 0.15);
  await t.set('#a', { x: 40, y: 40, turn: 45 }); await t.wait(30); await t.dragBy(await on(50, 50), 600, -400, { keys: ['Control'] }); v = await box(); const r = await rect(), half = (v.w * r.w + v.h * r.h) / 200 * Math.SQRT1_2; near((v.x + v.w / 2) / 100 * r.w + half, r.w, 1); near((v.y + v.h / 2) / 100 * r.h - half, 0, 1);
});
test('least and most, one way only, and round corners by a dot', async () => {
  await t.put(STAGE('<pro-box id="a" x="20" y="20" w="30" h="30" min="20" max="40" axis="x" radius="10" selected></pro-box>')); await t.dragBy(await t.at('#a', '.se'), -300, -170, { keys: ['Control'] }); near((await box()).w, 20, 0.2); await t.dragBy(await t.at('#a', '.se'), 500, 300, { keys: ['Control'] }); near((await box()).w, 40, 0.2);
  const y = (await box()).y; await t.dragBy(await on(40, 40), 50, 50, { keys: ['Control'] }); near((await box()).y, y, 0.01); await t.dragBy(await t.at('#a', '.radius'), 20, 20); assert.ok((await box()).radius > 15); assert.ok((await t.said('change')).at(-1).to.radius > 15);
});
test('inside a box: its picture is moved, kept by Enter and put back by Escape', async () => {
  await t.put(STAGE('<pro-box id="a" x="20" y="20" w="40" h="40" inner="150" selected><canvas width="320" height="180"></canvas></pro-box>')); const p = await on(40, 40), pic = () => t.run(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round); }), was = await pic(), v = await box();
  await t.page.mouse.dblclick(p.x, p.y); await t.wait(40); assert.deepEqual(await pic(), was); await t.dragBy(p, 30, 10); await t.wait(30); const moved = await pic(); near(moved[0] - was[0], 30, 1.5); await wheel(p, -100); assert.ok((await pic())[2] > moved[2]);
  await t.key('Escape'); await t.wait(40); assert.deepEqual(await pic(), was); assert.deepEqual(await box(), v); assert.equal((await t.said('change')).length, 0);
  await t.wait(450); await t.page.mouse.dblclick(p.x, p.y); await t.dragBy(p, 30, 10); const kept = await pic(); await t.key('Enter'); await t.wait(40); assert.deepEqual(await pic(), kept); const c = await t.said('change'); assert.equal(c.length, 1); assert.notEqual(c[0].to.focusX, c[0].from.focusX);
});
test('a frame made smaller inside shows the same picture', async () => {
  await t.put(STAGE('<pro-box id="a" x="20" y="20" w="40" h="40" selected><canvas width="320" height="180"></canvas></pro-box>')); await t.run(() => { document.querySelector('#a').goIn(); }); await t.wait(30); const pic = () => t.run(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), was = await pic();
  await t.dragBy(await t.at('#a', '.se'), -60, -40); await t.wait(30); (await pic()).forEach((n, i) => near(n, was[i], 1.2)); assert.ok((await box()).w < 32); await t.key('Enter'); await t.wait(30); (await pic()).forEach((n, i) => near(n, was[i], 1.2));
});
test('a box of 20 pixels is moved and sized', async () => {
  await t.put(STAGE('<pro-box id="a" x="40" y="40" w="3.125" h="5.5" selected></pro-box>')); const p = await on(41.5, 42.7); await t.dragBy(p, 50, 0, { keys: ['Control'] }); near((await box()).x, 40 + 5000 / (await rect()).w, 0.1); await t.dragBy(await t.at('#a', '.se'), 40, 40, { keys: ['Control'] }); assert.ok((await box()).w > 7);
});
test('five arrows are one change, a pixel of the picture each', async () => {
  await t.put(STAGE(A)); await t.focus('#a'); await t.key('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'); await t.wait(550); const c = await t.said('change'); assert.equal(c.length, 1); near(c[0].to.x - c[0].from.x, 5 * 100 / 1920, 0.002);
  await t.key('Alt+ArrowRight'); near((await box()).turn, 1, 0.001); await t.key('Control+ArrowRight'); assert.ok((await box()).w > 30);
});
test('in a box of words a side changes the width and not the letters, a corner the letters', async () => {
  await t.put(STAGE('<pro-box id="a" is-text words="The whole track on one synthesizer" x="20" y="20" w="50" h="10" letters="8" selected></pro-box>')); await t.wait(50); const was = await box(); await t.dragBy(await t.at('#a', '.e'), -120, 0, { keys: ['Control'] }); await t.wait(30); const v = await box(); assert.equal(v.letters, was.letters); assert.ok(v.w < 33); assert.ok(v.h > was.h);
  await t.dragBy(await t.at('#a', '.se'), 60, 40, { keys: ['Control'] }); assert.ok((await box()).letters > 8.5); noErrors();
});
test('the point it turns about', async () => {
  await t.put(STAGE(A)); const p = await on(35, 35); await t.page.keyboard.down('Alt'); await t.page.mouse.move(p.x + 2, p.y); const q = await t.at('#a', '.pivot'), nw = await on(20, 20); await t.page.mouse.move(q.x, q.y); await t.page.mouse.down(); await t.page.keyboard.up('Alt'); await t.page.mouse.move(q.x - 5, q.y - 5); await t.page.mouse.move(nw.x - 3, nw.y - 3, { steps: 5 }); await t.page.mouse.up();
  let v = await box(); assert.deepEqual([v.pivotX, v.pivotY], [0, 0]); near(v.x, 20, 0.1); await t.focus('#a'); await t.key('Alt+ArrowRight'); v = await box(); near(v.x, 20, 0.01); near(v.y, 20, 0.01);
});

// A path and a curve ------------------------------------------------------
test('a key of a path is moved as one change, and the line takes another', async () => {
  await t.put(STAGE('<pro-box id="a" x="10" y="40" w="10" h="10"></pro-box><pro-path for="a" points="20,50,0 80,50,2"></pro-path>')); const k = await t.at('pro-path', 'button'); await t.dragBy(k, 0, -60, { keys: ['Control'] }); const c = await t.said('change'); assert.equal(c.length, 1); assert.equal(c[0].from, '20,50,0 80,50,2');
  const p = await t.run(() => document.querySelector('pro-path').at(1)), q = await on(p.x, p.y); await t.page.mouse.dblclick(q.x, q.y); assert.equal((await t.get('pro-path', 'points')).split(' ').length, 3); near(Number((await t.get('pro-path', 'points')).split(' ')[1].split(',')[2]), 1, 0.05); await t.set('pro-path', { time: 1 }); near((await t.at('pro-path', '.ghost')).x, q.x, 2); noErrors();
});
// Marks, notes and what a box says of itself --------------------------------
const MARK = (more = '') => `<pro-box id="m" mark="arrow" label="Look here" from="70,70" to="50,40" color="#ff0000" ${more}></pro-box>`;
const ends = () => t.run(() => document.querySelector('#m').ends.map((p) => p.map((v) => Math.round(v))));
test('an arrow is taken by its line, and by either end; one undo puts it back', async () => {
  await t.put(STAGE(`${MARK()}<pro-box id="a" x="5" y="5" w="10" h="10"></pro-box>`, 'snap="false"')); await t.run(() => { window.h = new ProUndoStack(); });
  // The box it spans is empty beside the line: a press there is on the stage.
  let p = await on(52, 68); await t.page.mouse.click(p.x, p.y); assert.deepEqual(await chosen(), []);
  p = await on(60, 55); await t.page.mouse.click(p.x, p.y); assert.deepEqual(await chosen(), ['m']); await t.wait(30); assert.equal(await t.style('#m', '.nw', 'display'), 'none');
  await t.drag(await t.at('#m', '.to'), await on(85, 80), { keys: ['Control'] }); assert.deepEqual((await ends())[0], [70, 70]); near((await ends())[1][0], 85.5, 1.1); near((await ends())[1][1], 81, 1.1);
  const c = await t.said('change'); assert.equal(c.length, 1); assert.equal(c[0].to.startCorner, 'nw'); assert.equal(c[0].from.startCorner, 'se');
  await t.run(() => window.h.undo()); assert.deepEqual(await ends(), [[70, 70], [50, 40]]); await t.wait(30);
  await t.drag(await t.at('#m', '.from'), await on(30, 20), { keys: ['Control'], hold: true }); assert.notDeepEqual((await ends())[0], [70, 70]); await t.key('Escape'); await t.page.mouse.up(); await t.page.keyboard.up('Control'); assert.deepEqual(await ends(), [[70, 70], [50, 40]]);
  const mid = await on(60, 55); await t.drag(mid, await on(70, 55), { keys: ['Control'] }); near((await ends())[0][0], 80.7, 1.1); near((await ends())[1][0], 60.7, 1.1); noErrors();
});
test('an arrow goes by keys, its tip with ⌘ and its other end with ⌥, and is coloured later', async () => {
  await t.put(STAGE(MARK())); await t.focus('#m'); await t.key('ArrowRight', 'ArrowDown'); near((await t.get('#m', 'ends'))[0][0], 70 + 100 / 1920, 0.01); near((await t.get('#m', 'ends'))[1][1], 40 + 100 / 1080, 0.01);
  const was = await t.get('#m', 'ends'); await t.key('Control+ArrowLeft'); let now = await t.get('#m', 'ends'); assert.deepEqual(now[0], was[0]); near(now[1][0], was[1][0] - 100 / 1920, 0.01);
  await t.key('Alt+ArrowUp'); now = await t.get('#m', 'ends'); near(now[0][1], was[0][1] - 100 / 1080, 0.01); assert.match(await t.run(() => document.querySelector('#m').getAttribute('aria-label')), /^Look here, from 1345, /);
  const inks = () => t.run(() => [...document.querySelector('#m').shadowRoot.querySelectorAll('.ink path:not(.hit)')].map((x) => [x.getAttribute('stroke'), Number(x.getAttribute('stroke-width'))])); let l = await inks(); assert.equal(l.length, 2); assert.ok(l[0][1] > l[1][1]); assert.equal(l[1][0], '#ff0000');
  await t.set('#m', { color: '#00ff00', edge: false }); await t.wait(30); l = await inks(); assert.deepEqual(l, [['#00ff00', 6]]);
});
test('what a pen drew says the mark it can become, and an edge lies under it', async () => {
  await t.put(STAGE('', 'tool="arrow"')); await t.run(() => { document.querySelector('pro-stage').pen = { color: '#ffcc00', width: 8, edge: true }; }); await hear('draw'); await t.drag(await on(20, 60), await on(60, 30)); const d = (await t.said('draw')).at(-1);
  assert.equal(d.mark.mark, 'arrow'); assert.equal((d.svg.match(/<path/g) ?? []).length, 2); await t.run((m) => { const s = document.querySelector('pro-stage'), b = document.createElement('pro-box'); s.tool = ''; b.id = 'm'; Object.assign(b, m); s.append(b); }, d.mark); await t.wait(60);
  near((await t.get('#m', 'ends'))[0][0], 20, 1); near((await t.get('#m', 'ends'))[1][1], 30, 1.5); assert.equal(await t.get('#m', 'color'), '#ffcc00');
});
test('a locked box that is pressed says why, and stays', async () => {
  await t.put(STAGE('<pro-box id="a" label="Lower third" x="20" y="40" w="30" h="30" locked why="Placed by the template"></pro-box>')); const p = await on(35, 55), was = await box(); await t.page.mouse.click(p.x, p.y);
  assert.deepEqual(await t.said('refused'), [{ type: 'refused', why: 'Placed by the template' }]); assert.equal(await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.tag').textContent), 'Placed by the template'); assert.equal(await t.style('#a', '.tag', 'display'), 'block');
  await t.key('ArrowRight'); assert.deepEqual(await box(), was); assert.equal((await t.said('refused')).length, 2);
});
test('dims shades all of the stage but the box, and takes no press', async () => {
  await t.put(STAGE('<pro-box id="b" x="70" y="60" w="20" h="20"></pro-box><pro-box id="a" dims x="20" y="20" w="30" h="30"></pro-box>')); assert.match(await t.run(() => getComputedStyle(document.querySelector('#a').shadowRoot.querySelector('.line'), '::before').boxShadow), /9999px/);
  const p = await on(80, 70); await t.page.mouse.click(p.x, p.y); assert.deepEqual(await chosen(), ['b']);
});
test('a number stands outside the first corner, and a note beside the box and in the picture', async () => {
  const sees = (sel) => t.at('#a', sel); await t.put(STAGE('<pro-box id="a" number="3" x="20" y="30" w="20" h="20"><span slot="note">Too close to the edge</span></pro-box>')); await t.wait(40);
  const c = await on(20, 30); let n = await sees('.number'); assert.ok(n.r <= c.x && n.b <= c.y); let b = await t.at('#a'), o = await sees('.note'); assert.ok(o.l >= b.r); near(o.t, b.t, 1);
  for (const [x, y] of [[78, 5], [0, 78], [78, 78], [0, 0]]) { await t.set('#a', { x, y }); await t.wait(40); const r = await rect(); o = await sees('.note'); n = await sees('.number'); assert.ok(o.l >= r.x && o.r <= r.x + r.w && o.t >= r.y && o.b <= r.y + r.h, `${x} ${y}`); assert.ok(n.l >= r.x - 1 && n.t >= r.y - 1, `${x} ${y}`); b = await t.at('#a'); assert.ok(o.l >= b.r || o.r <= b.l || o.t >= b.b || o.b <= b.t); }
});
test('a box that stands on its foot has two handles, and its foot stays', async () => {
  await t.put(STAGE('<pro-box id="a" handles="top" x="30" y="40" w="20" h="60" selected></pro-box>', 'snap="false"')); assert.deepEqual(await t.run(() => [...document.querySelector('#a').shadowRoot.querySelectorAll('.grips b')].filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.className)), ['ne', 'nw']);
  await t.dragBy(await t.at('#a', '.ne'), 40, 0); const v = await box(); near(v.y + v.h, 100, 0.2); near(v.x + v.w / 2, 40, 0.2); assert.ok(v.w > 25, v.w); near(v.w / v.h, 20 / 60, 0.01);
  await t.focus('#a'); await t.key('Control+ArrowRight'); const w = await box(); near(w.y + w.h, 100, 0.2); near(w.x + w.w / 2, 40, 0.2); assert.ok(w.w > v.w);
});
test('after a box that has the focus is gone the next one has it, then the one before, then the stage', async () => {
  await t.put(STAGE('<pro-box id="a" x="5" y="5" w="10" h="10"></pro-box><pro-box id="b" x="25" y="5" w="10" h="10"></pro-box><pro-box id="c" x="45" y="5" w="10" h="10"></pro-box>')); await t.run(() => document.addEventListener('edit', (e) => { if (e.detail.do === 'remove') for (const b of e.detail.boxes) b.remove(); }));
  await t.focus('#b'); await t.key('Delete'); await t.wait(40); assert.equal(await t.focused(), 'pro-box#c'); await t.key('Delete'); await t.wait(40); assert.equal(await t.focused(), 'pro-box#a'); await t.key('Delete'); await t.wait(40); assert.equal(await t.focused(), 'pro-stage'); noErrors();
});
test('what is pointed at in the list is lit on the stage, and the other way round', async () => {
  await t.put(`${STAGE('<pro-box id="a" label="Title" x="5" y="5" w="20" h="20"></pro-box><pro-box id="b" label="Logo" x="45" y="5" w="20" h="20"></pro-box>', 'for="l"')}<pro-list id="l" style="width:300px"><pro-line value="a" label="Title"></pro-line><pro-line value="b" label="Logo"></pro-line></pro-list>`); await hear('aim');
  const lit = () => t.run(() => [...document.querySelectorAll('[aimed]')].map((x) => `${x.localName} ${x.id || x.value}`)), move = async (p) => { await t.page.mouse.move(p.x, p.y); await t.wait(20); };
  await move(await t.at('[value=b]')); assert.deepEqual(await lit(), ['pro-box b']); await move(await t.at('[value=a]')); assert.deepEqual(await lit(), ['pro-box a']); await move({ x: 900, y: 740 }); assert.deepEqual(await lit(), []);
  const n = (await t.said('aim')).length; await move(await on(55, 15)); assert.deepEqual(await lit(), ['pro-line b']); assert.equal((await t.said('aim'))[n].value, 'b'); await move({ x: 900, y: 740 }); assert.deepEqual(await lit(), []);
  await t.focus('#a'); assert.deepEqual(await lit(), ['pro-line a']); await t.run(() => document.activeElement.blur()); assert.deepEqual(await lit(), []);
});
test('ghosts of a box lie along its path at equal times, and follow its size', async () => {
  await t.put(STAGE('<pro-box id="a" x="10" y="40" w="10" h="10"></pro-box><pro-path for="a" ghosts="3" points="20,50,0 40,50,1 80,50,2"></pro-path>')); await t.wait(40); const all = () => t.run(() => [...document.querySelector('pro-path').shadowRoot.querySelectorAll('.ghosts .ghost')].map((g) => [parseFloat(g.style.left), parseFloat(g.style.width)]));
  assert.deepEqual(await all(), [[20, 10], [40, 10], [80, 10]]); await t.set('#a', { w: 16 }); await t.wait(60); assert.equal((await all())[0][1], 16);
});

const CURVE = (more = '') => `<pro-curve label="Filter" points="0,0 1,1" style="width:300px;margin:20px" ${more}></pro-curve>`;
const curveAt = async (x, y) => { const a = await t.at('pro-curve', '.area'); return { x: a.l + 1 + (a.w - 2) * x, y: a.b - 1 - (a.h - 2) * y }; };
test('of two points on each other the last moved is taken, and a line says the curve in words', async () => {
  await t.put(CURVE('said="Slows down at the end"')); await t.set('pro-curve', { points: '0,0 0.4,0.5 0.6,0.5 1,1' }); await t.wait(30); await t.drag(await curveAt(0.4, 0.5), await curveAt(0.6, 0.5)); await t.set('pro-curve', { points: '0,0 0.6,0.5 0.6,0.5 1,1' }); await t.wait(30);
  await t.drag(await curveAt(0.6, 0.5), await curveAt(0.3, 0.5)); const l = await t.get('pro-curve', 'list'); near(l[1][0], 0.3, 0.04); near(l[2][0], 0.6, 0.001); assert.equal(await t.run(() => document.querySelector('pro-curve').shadowRoot.querySelector('.said').textContent), 'Slows down at the end');
});
test('the line of a curve is pressed and pulled: one point, one change', async () => {
  await t.put(CURVE()); await t.drag(await curveAt(0.5, 0.5), await curveAt(0.5, 0.8)); const l = await t.get('pro-curve', 'list'); assert.equal(l.length, 3); near(l[1][1], 0.8, 0.06); assert.equal((await t.said('change')).length, 1);
  await t.wait(450); const p = await t.at('pro-curve', '.p[data-i="1"]'); await t.page.mouse.dblclick(p.x, p.y); assert.equal((await t.get('pro-curve', 'list')).length, 2);
});
test('an ease is the ease of CSS, by its numbers', async () => {
  await t.put(CURVE('mode="ease" presets="Ease:.25,.1,.25,1 Linear:0,0,1,1"')); await t.set('pro-curve', { points: '.25,.1 .25,1' }); near(await t.run(() => document.querySelector('pro-curve').at(0.5)), 0.802, 0.002);
  await t.run(() => { window.h = new ProUndoStack(); }); await t.wait(30); const name = () => t.run(() => document.querySelector('pro-curve').shadowRoot.querySelector('.which').textContent); assert.equal(await name(), 'Ease'); await t.dragBy(await t.at('pro-curve', '.p'), 30, 10); await t.wait(30); assert.equal(await name(), 'Custom'); await t.run(() => window.h.undo()); await t.wait(30); assert.equal(await name(), 'Ease');
});
test('the two arms of an ease say which is which, and the points of a line their number', async () => {
  const names = () => t.run(() => [...document.querySelector('pro-curve').shadowRoot.querySelectorAll('.p')].map((p) => p.getAttribute('aria-label')));
  await t.put(CURVE('mode="ease"')); await t.set('pro-curve', { points: '.25,.1 .25,1' }); await t.wait(30); assert.deepEqual(await names(), ['How it leaves the start', 'How it arrives at the end']);
  await t.put(CURVE()); await t.wait(30); assert.equal((await names())[0], `Point 1 of ${(await names()).length}`);
});
test('a smooth line never goes past its points', async () => {
  await t.put(CURVE('smooth'));
  const worst = await t.run(() => { const c = document.querySelector('pro-curve'); let bad = 0; for (let n = 0; n < 100; n += 1) { const l = [...Array(3 + n % 6)].map(() => [Math.random(), Math.random()]).sort((a, b) => a[0] - b[0]); for (let i = 1; i < l.length; i += 1) for (let k = 0; k <= 20; k += 1) { const y = c.at(l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / 20, l); bad = Math.max(bad, y - Math.max(l[i - 1][1], l[i][1]), Math.min(l[i - 1][1], l[i][1]) - y); } } return bad; }); assert.ok(worst < 1e-9, `${worst}`);
});
test('of two points on one place the last moved is taken, and an arrow is one step', async () => {
  await t.put(CURVE()); await t.set('pro-curve', { points: '0,0 0.3,0.5 0.6,0.5 1,1' }); await t.wait(30); await t.drag(await curveAt(0.3, 0.5), await curveAt(0.6, 0.5)); await t.wait(30); let l = await t.get('pro-curve', 'list'); near(l[1][0], 0.6, 0.02);
  await t.wait(450); await t.drag(await curveAt(0.6, 0.5), await curveAt(0.4, 0.5)); l = await t.get('pro-curve', 'list'); near(l[1][0], 0.4, 0.03); near(l[2][0], 0.6, 0.001);
  await t.set('pro-curve', { points: '0,0 0.5,0.5 1,1', step: 0.01 }); await t.wait(30); await t.run(() => document.querySelector('pro-curve').shadowRoot.querySelector('.p[data-i="1"]').focus()); await t.key('ArrowUp'); near((await t.get('pro-curve', 'list'))[1][1], 0.51, 1e-6); await t.key('Shift+ArrowUp'); near((await t.get('pro-curve', 'list'))[1][1], 0.511, 1e-6);
});
test('what the clock moves is not drawn again', async () => {
  await t.put(`${CURVE()}<pro-wave id="w" length="60" time="0"></pro-wave><pro-scrub id="s" length="60"></pro-scrub><pro-words id="t" style="height:100px"></pro-words>`);
  const n = await t.run(async () => { const at = (id) => document.querySelector(id); at('#t').words = [...Array(60)].map((_, i) => ({ text: 'word', start: i, end: i + 0.9 })); await new Promise((r) => setTimeout(r, 60)); let drawn = 0; for (const el of ['pro-curve', '#w', '#s', '#t'].map(at)) { const was = el.draw; el.draw = function () { drawn += 1; was.call(this); }; } for (let i = 0; i < 60; i += 1) { at('pro-curve').now = i / 60; at('#w').time = at('#s').time = at('#t').time = i; await new Promise(requestAnimationFrame); } return drawn; });
  assert.equal(n, 0); noErrors();
});

// A sound -----------------------------------------------------------------
// Four seconds of a tone, as an audio element the page can play.
const SOUND = (long = 4) => t.run((s_) => { const n = 8000 * s_, b = new DataView(new ArrayBuffer(44 + n)), s = (at, x) => [...x].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0))); s(0, 'RIFF'); b.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); s(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i += 1) b.setUint8(44 + i, 128 + 60 * Math.sin(i / 3)); const a = document.querySelector('audio'); return new Promise((r) => { a.oncanplay = () => r(a.duration); a.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); }); }, long);
const WAVE = (more = '', style = '') => `<pro-wave label="Kick" length="4" style="width:400px;margin:20px;${style}" ${more}></pro-wave>`;
const waved = () => t.run(() => { const w = document.querySelector('pro-wave'); w.peaks = { min: [...Array(400)].map((_, i) => -((i % 40) / 80)), max: [...Array(400)].map((_, i) => (i % 40) / 40), rate: 100 }; return new Promise((r) => setTimeout(r, 60)); });
const inWave = async (s, y = 40) => { const r = await t.at('pro-wave'); return { x: r.l + s * 100, y: r.t + y }; };
// How high the drawing is in a column of the canvas, in pixels of the screen.
const inked = (x, y0 = 0, y1 = 1) => t.run(([px, a, b]) => { const c = document.querySelector('pro-wave').shadowRoot.querySelector('canvas'), h = c.height, d = c.getContext('2d').getImageData(Math.round(px), Math.round(h * a), 1, Math.round(h * (b - a))).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n += 1; return n; }, [x, y0, y1]);
test('the ends of a sound are dragged and moved by keys, and undone', async () => {
  await t.put(WAVE('start="0.5" end="3.5"')); await waved(); await t.run(() => { window.h = new ProUndoStack(); });
  await t.drag(await inWave(0.5), await inWave(1)); near(await t.get('pro-wave', 'start'), 1, 0.011); let c = await t.said('change'); assert.equal(c.length, 1); assert.equal(c[0].prop, 'start'); await t.run(() => window.h.undo()); assert.equal(await t.get('pro-wave', 'start'), 0.5);
  await t.run(() => document.querySelector('pro-wave').shadowRoot.querySelector('.edge.b').focus()); await t.key('ArrowLeft', 'ArrowLeft', 'Shift+ArrowLeft'); near(await t.get('pro-wave', 'end'), 3.479, 1e-6); await t.wait(550); c = await t.said('change'); assert.equal(c.length, 2); assert.equal(c[1].from.end, 3.5);
  await t.drag(await inWave(2), await inWave(2.2), { keys: ['Alt'] }); near(await t.get('pro-wave', 'start'), 0.7, 0.011); near(await t.get('pro-wave', 'end'), 3.679, 0.011);
  await t.drag(await inWave(0.7), await inWave(3), { hold: true }); await t.key('Escape'); await t.page.mouse.up(); near(await t.get('pro-wave', 'start'), 0.7, 0.011); noErrors();
});
test('the ends can be taken at nought and at the length', async () => {
  await t.put(WAVE('start="0" end="4"')); await waved(); const r = await t.at('pro-wave'); await t.drag({ x: r.l + 5, y: r.y }, { x: r.l + 55, y: r.y }, { keys: ['Control'] }); near(await t.get('pro-wave', 'start'), 0.5, 0.02); await t.drag({ x: r.r - 5, y: r.y }, { x: r.r - 105, y: r.y }, { keys: ['Control'] }); near(await t.get('pro-wave', 'end'), 3, 0.02);
});
test('an end snaps to a hit and to where the sound goes through nought, not with ⌘', async () => {
  await t.put(WAVE('start="0" end="4"')); await waved(); await t.run(() => { const w = document.querySelector('pro-wave'); w.hits = [1]; w.crossing = (s) => Math.round(s / 0.5) * 0.5; });
  const go = async (to, keys = []) => { const w = await inWave(await t.get('pro-wave', 'start')); w.x += 2; await t.drag(w, { x: w.x + (to - await t.get('pro-wave', 'start')) * 100, y: w.y }, { keys }); return t.get('pro-wave', 'start'); };
  near(await go(1.03), 1, 1e-6); near(await go(1.52), 1.5, 1e-6); near(await go(2.03, ['Control']), 2.03, 0.001);
});
test('fades and the level are dragged, typed by keys, and read as they are', async () => {
  await t.put(WAVE('start="0" end="4" fade-in="0.5" fade-out="0.5" gain="0"')); await waved(); const f = await t.at('pro-wave', '.fade.a'); await t.dragBy(f, 50, 0); near(await t.get('pro-wave', 'fadeIn'), 1, 0.01); await t.dragBy(await t.at('pro-wave', '.fade.b'), -50, 0); near(await t.get('pro-wave', 'fadeOut'), 1, 0.01);
  const g = await t.at('pro-wave', '.gain'); await t.dragBy({ x: g.x, y: g.y }, 0, 20); assert.ok(await t.get('pro-wave', 'gain') < -4); await t.wait(450); await t.page.mouse.dblclick(g.x, (await t.at('pro-wave', '.gain')).y); assert.equal(await t.get('pro-wave', 'gain'), 0);
  assert.equal(await t.run(() => document.querySelector('pro-wave').shadowRoot.querySelector('.fade.a').getAttribute('aria-valuetext')), '0:01.000');
});
test('one spike is seen at every zoom', async () => {
  await t.put(WAVE().replace('length="4"', 'length="600"')); await t.run(() => { const max = new Float32Array(60000), min = new Float32Array(60000); max[30000] = 1; min[30000] = -1; document.querySelector('pro-wave').peaks = { min, max, rate: 100 }; }); await t.wait(60);
  for (const zoom of [0, 5, 80, 2000]) { await t.run((z) => { const w = document.querySelector('pro-wave'); w.zoom = z; w.scrollFrom(300 - w.clientWidth / 2 / w.pps); }, zoom); await t.wait(40); let most = 0; for (let x = 196; x < 206; x += 1) most = Math.max(most, await inked(x)); assert.ok(most > 60, `${most} at ${zoom}`); }
});
test('an hour is drawn quickly, and two channels are two halves', async () => {
  await t.put(WAVE().replace('length="4"', 'length="3600"')); const ms = await t.run(async () => { const w = document.querySelector('pro-wave'), n = 3600 * 50, max = new Float32Array(n).map(Math.random), min = max.map((v) => -v); w.peaks = { min, max, rate: 50 }; await new Promise((r) => setTimeout(r, 100)); const c = document.createElement('canvas').getContext('2d'); c.canvas.width = 400; c.canvas.height = 72; const d = { w: 400, h: 72, colour: () => '#888' }; w.paint(c, d); const at = performance.now(); for (let i = 0; i < 10; i += 1) w.paint(c, d); return (performance.now() - at) / 10; }); assert.ok(ms < 8, `${ms} ms`);
  await t.put(WAVE('channels="2"')); await t.run(() => { document.querySelector('pro-wave').peaks = [Array(100).fill(0.9), Array(100).fill(0.1)]; }); await t.wait(60); assert.ok(await inked(200, 0, 0.5) > 25); assert.ok(await inked(200, 0.5, 1) < 8);
});
test('a recording grows without the rest being drawn', async () => {
  await t.put(WAVE('state="recording"')); await t.wait(50); const n = await t.run(async () => { const w = document.querySelector('pro-wave'); let drawn = 0; const was = w.draw; w.draw = function () { drawn += 1; was.call(this); }; for (let i = 0; i < 1000; i += 1) w.push(-0.4, 0.5); await new Promise((r) => setTimeout(r, 60)); return [drawn, w.length]; }); assert.deepEqual(n, [0, 20]); assert.ok(await inked(200) > 20);
});
test('a press goes there once and a drag scrubs; played from the hand it stops when that lets go', async () => {
  await t.put(WAVE()); await waved(); const p = await inWave(1); await t.page.mouse.click(p.x, p.y); let s = await t.said('seek'); assert.equal(s.length, 1); near(s[0].time, 1, 0.01); assert.equal(s[0].scrub, false);
  await t.wait(450); await t.drag(p, await inWave(3)); s = (await t.said('seek')).slice(1); assert.ok(s.slice(1, -1).every((e) => e.scrub)); assert.equal(s.at(-1).scrub, false); near(s.at(-1).time, 3, 0.06);
  await t.set('pro-wave', { press: 'play' }); await hear('play-from', 'lift'); await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); assert.equal((await t.said('play-from')).length, 1); await t.page.mouse.move(p.x + 60, p.y, { steps: 5 }); await t.wait(120); assert.ok((await t.said('play-from')).length >= 2); assert.equal((await t.said('lift')).length, 0); await t.run(() => window.dispatchEvent(new Event('blur'))); assert.equal((await t.said('lift')).length, 1); await t.page.mouse.up(); assert.equal((await t.said('lift')).length, 1); noErrors();
});
test('a range is dragged, and a double click takes what lies between two hits', async () => {
  await t.put(WAVE('press="range"')); await waved(); await t.set('pro-wave', { hits: [0.5, 1.5, 3] }); await t.drag(await inWave(1), await inWave(2)); const e = (await t.said('range'))[0]; near(e.start, 1, 0.01); near(e.end, 2, 0.05);
  await t.wait(450); const p = await inWave(2); await t.page.mouse.dblclick(p.x, p.y); const d = (await t.said('range')).at(-1); assert.deepEqual([d.start, d.end], [1.5, 3]);
});
test('slices are added, moved and taken away; a loop is moved by its brace', async () => {
  await t.put(WAVE('slices loop loop-start="1" loop-end="2"')); await waved(); const p = await inWave(3); await t.page.mouse.dblclick(p.x, p.y); near((await t.get('pro-wave', 'list'))[0], 3, 0.02); assert.equal((await t.said('change')).at(-1).prop, 'points'); await t.wait(550); await t.drag(p, await inWave(2.5)); near((await t.get('pro-wave', 'list'))[0], 2.5, 0.03); await t.key('Delete'); assert.deepEqual(await t.get('pro-wave', 'list'), []);
  await t.drag(await inWave(1.5, 3), await inWave(2, 3)); near(await t.get('pro-wave', 'loopStart'), 1.5, 0.02); near(await t.get('pro-wave', 'loopEnd'), 2.5, 0.02); await t.drag(await inWave(2.5, 3), await inWave(3, 3)); near(await t.get('pro-wave', 'loopEnd'), 3, 0.02);
});
test('an audio element is followed and sent somewhere', async () => {
  await t.put(`<audio id="sound"></audio>${WAVE('for="sound"').replace('length="4"', '')}<pro-scrub for="sound" style="width:400px;margin:20px"></pro-scrub>`); await SOUND(); await t.wait(80); assert.equal(await t.get('pro-wave', 'length'), 4); assert.equal(await t.get('pro-scrub', 'length'), 4);
  const p = await inWave(2); await t.page.mouse.click(p.x, p.y); await t.wait(120); near(await t.get('audio', 'currentTime'), 2, 0.05); near(await t.get('pro-scrub', 'time'), 2, 0.05); noErrors();
});
test('⌘ and the wheel zoom a sound about the pointer, the wheel goes along', async () => {
  await t.put(WAVE()); await waved(); const p = await inWave(3); await wheel(p, -200, true); assert.ok(await t.get('pro-wave', 'zoom') > 110); near(await t.run((x) => document.querySelector('pro-wave').at(x), p.x), 3, 0.02); const from = await t.get('pro-wave', 'from'); await wheel(p, -30); assert.ok(await t.get('pro-wave', 'from') < from); assert.ok((await t.said('zoom')).length > 1);
});
test('each state of a sound has a word', async () => {
  await t.put(WAVE('state="reading" progress="40"')); await waved(); const word = () => t.run(() => { const w = document.querySelector('pro-wave').shadowRoot.querySelector('.word'); return w.hidden ? '' : w.textContent; }); assert.equal(await word(), 'Reading 40%'); for (const [state, w] of [['missing', 'Missing'], ['silent', 'Silent'], ['empty', 'No sound'], ['', '']]) { await t.set('pro-wave', { state }); await t.wait(20); assert.equal(await word(), w); } await t.set('pro-wave', { words: 'Ask Mia for it', state: 'missing' }); await t.wait(20); assert.equal(await word(), 'Ask Mia for it');
});

// The line under a player -------------------------------------------------
const SCRUB = (more = '') => `<pro-scrub time="80" length="300" style="width:600px;margin:200px 100px" ${more}></pro-scrub>`;
const inScrub = async (s) => { const r = await t.at('pro-scrub'); return { x: r.l + s * 2, y: r.y }; };
test('a press on the line goes there once, a drag scrubs and ends once', async () => {
  await t.put(SCRUB()); assert.equal(await t.run(() => document.querySelector('pro-scrub').shadowRoot.querySelector('.line').getAttribute('aria-valuetext')), '1:20 of 5:00'); const p = await inScrub(150); await t.page.mouse.click(p.x, p.y); let s = await t.said('seek'); assert.equal(s.length, 1); near(s[0].time, 150, 0.3); assert.equal(s[0].scrub, false);
  await t.wait(450); await t.drag(p, await inScrub(200)); s = (await t.said('seek')).slice(2); assert.ok(s.length > 2); assert.ok(s.slice(0, -1).every((e) => e.scrub === true)); assert.equal(s.at(-1).scrub, false); near(s.at(-1).time, 200, 1);
});
test('further from the line it goes slower', async () => {
  await t.put(SCRUB()); const p = await inScrub(100); await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); await t.page.mouse.move(p.x + 4, p.y); await t.page.mouse.move(p.x + 4, p.y + 100); const was = await t.get('pro-scrub', 'time'); await t.page.mouse.move(p.x + 104, p.y + 100); near(await t.get('pro-scrub', 'time') - was, 25, 0.5); await t.page.mouse.up();
});
test('the picture over the line stays in the window, a mark takes the pointer', async () => {
  await t.put(SCRUB()); await t.run(() => { const s = document.querySelector('pro-scrub'); s.style.margin = '200px 0'; s.style.width = '1000px'; s.frames = () => 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"/>'; s.marks = [{ time: 150, label: 'Good take' }]; });
  for (const x of [1, 998]) { const r = await t.at('pro-scrub'); await t.page.mouse.move(x, r.y); await t.wait(40); const tip = await t.at('pro-scrub', '.tip'); assert.ok(tip.w >= 160); assert.ok(tip.l >= 0 && tip.r <= 1000 && tip.b < r.y); }
  const r = await t.at('pro-scrub'); await t.page.mouse.move(504, r.y); assert.match(await t.run(() => document.querySelector('pro-scrub').shadowRoot.querySelector('.tip').textContent), /Good take/); await t.page.mouse.click(504, r.y); assert.equal((await t.said('seek'))[0].time, 150);
});
test('in cannot pass out, by hand or by key', async () => {
  await t.put(SCRUB('in="50" out="100"')); await t.drag(await inScrub(50), await inScrub(200)); let v = await t.get('pro-scrub', 'value'); assert.ok(v.in < v.out && v.in > 99); assert.equal((await t.said('change')).length, 1); await t.focus('pro-scrub'); await t.set('pro-scrub', { time: 20 }); await t.key('o'); v = await t.get('pro-scrub', 'value'); assert.ok(v.out > v.in); await t.key('i'); assert.equal((await t.get('pro-scrub', 'value')).in, 20);
});
test('keys go by frames, by ten seconds and by tenths of the whole', async () => {
  await t.put(SCRUB('fps="25"')); await t.focus('pro-scrub'); const at = async (k) => { await t.key(k); return t.get('pro-scrub', 'time'); };
  near(await at('ArrowRight'), 80.4, 1e-6); near(await at('Shift+ArrowLeft'), 80.36, 1e-6); near(await at('PageDown'), 70.36, 1e-6); near(await at('5'), 150, 1e-6); near(await at('End'), 300, 1e-6); near(await at('Home'), 0, 1e-6);
});
test('a player that is not there or not loaded breaks nothing, and near hides it', async () => {
  await t.put(`<video id="v"></video>${SCRUB('for="v" near')}`); await t.wait(60); const p = await inScrub(100); await t.page.mouse.click(p.x, p.y); await t.wait(30); noErrors(); assert.equal(await t.run(() => document.querySelector('pro-scrub').hasAttribute('away')), false);
  await t.run(() => { const v = document.querySelector('video'); Object.defineProperty(v, 'paused', { value: false }); v.dispatchEvent(new Event('play')); document.activeElement.blur(); }); await t.page.mouse.move(500, 700); await t.wait(750); assert.equal(await t.run(() => document.querySelector('pro-scrub').hasAttribute('away')), true); await t.page.mouse.move(p.x, p.y + 40); await t.wait(40); assert.equal(await t.run(() => document.querySelector('pro-scrub').hasAttribute('away')), false);
});

// An app that shows another film takes the player out and puts a new one in, at once or when it has one.
const swap = (html, late) => t.run(async ([h, wait]) => { const at = document.querySelector('#at_'); if (wait) { at.replaceChildren(); await new Promise((r) => setTimeout(r, 60)); } at.innerHTML = h; }, [html, late]);
test('the line, the sound and the words of a player go with the one that an app puts in its place, also a longer one, and move it', async () => {
  const words = Array.from({ length: 8 }, (_, i) => ({ text: `word${i}`, start: i / 2, end: i / 2 + 0.4 }));
  await t.put(`<div id="at_"><audio id="sound"></audio></div>${WAVE('for="sound"').replace('length="4"', '')}<pro-scrub for="sound" style="width:400px;margin:20px"></pro-scrub><pro-words id="w" for="sound" style="width:400px;height:120px;margin:20px"></pro-words>`); await t.set('#w', { words }); await SOUND();
  const all = () => t.run(() => ['audio', 'pro-wave', 'pro-scrub', 'pro-words'].map((s) => (s === 'audio' ? document.querySelector(s).currentTime : document.querySelector(s).time)));
  // One press on each of them, and the player and the other two are there too.
  const goes = async (how, long = 4) => { for (const [on_, where, to] of [['the sound, at three quarters', () => inWave(3), long * 0.75], ['the line, at a quarter', async () => { const r = await t.at('pro-scrub'); return { x: r.l + 100, y: r.y }; }, long / 4], ['a word', () => t.at('#w', '.w[data-i="4"]'), 2]]) { const p = await where(); await t.page.mouse.click(p.x, p.y); let now = []; for (let i = 0; i < 80; i += 1) { now = await all(); if (now.every((v) => Math.abs(v - to) < 0.06)) break; await t.wait(25); } assert.ok(now.every((v) => Math.abs(v - to) < 0.06), `${how}, a press on ${on_}: ${now} and not ${to}`); } };
  await goes('the first'); for (const [how, late, long] of [['another at once', false, 4], ['another a while later', true, 4], ['a longer one', false, 8]]) { await swap('<audio id="sound"></audio>', late); await SOUND(long); await goes(how, long); } noErrors();
});
test('a player of an app that is defined later is followed from then on, and until then nothing is drawn again and again', async () => {
  await t.put('<x-late id="film"></x-late><pro-scrub for="film" style="width:400px;margin:20px"></pro-scrub>'); const at = () => t.run(() => { const s = document.querySelector('pro-scrub').shadowRoot, r = s.querySelector('.rail').getBoundingClientRect(); return Math.round((s.querySelector('.got').getBoundingClientRect().right - r.left) / r.width * 100) / 100; });
  assert.ok(await t.run(async () => { const s = document.querySelector('pro-scrub'), was = s.draw; let n = 0; s.draw = function draw() { n += 1; was.call(this); }; for (let i = 0; i < 20; i += 1) await new Promise(requestAnimationFrame); return n; }) < 3); assert.equal(await at(), 0);
  await t.run(() => customElements.define('x-late', class extends HTMLElement { currentTime = 3; duration = 12; paused = true; readyState = 4; buffered = { length: 0 }; })); await t.page.waitForFunction(() => document.querySelector('pro-scrub').time === 3); await t.wait(30); assert.equal(await at(), 0.25);
  const r = await t.at('pro-scrub'); await t.page.mouse.click(r.l + 300, r.y); assert.equal(await t.run(() => document.querySelector('x-late').currentTime), 9); assert.equal(await at(), 0.75); noErrors();
});

// The scopes --------------------------------------------------------------
const SCOPES = (kinds, fill) => t.put(`<canvas id="pic" width="320" height="180"></canvas>${kinds.map((k) => `<pro-scopes id="${k}" kind="${k}" for="pic" style="width:300px;height:140px"></pro-scopes>`).join('')}`).then(() => t.run(async (c) => { const x = document.querySelector('#pic').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 320, 180); for (const s of document.querySelectorAll('pro-scopes')) s.read(); await new Promise((r) => setTimeout(r, 200)); }, fill));
test('a grey picture is one line at 50, pure red falls on R, white is cut', async () => {
  await SCOPES(['waveform'], 'rgb(128 128 128)'); let s = await t.run(() => { const { low, high } = document.querySelector('pro-scopes').stats; return [low, high]; }); near(s[0], 50, 1); near(s[1], 50, 1); assert.match(await t.run(() => document.querySelector('pro-scopes').summary), /^Waveform, 50 to 50 percent$/);
  await SCOPES(['vectorscope'], 'red'); assert.equal(await t.run(() => { const { into } = document.querySelector('pro-scopes').stats, i = into.findIndex(Boolean), k = 0.6, u = ((i & 255) / 255 - 0.5) * 2 * k, v = (0.5 - (i >> 8) / 255) * 2 * k; return Math.hypot(u + 0.1146, v - 0.5) < 0.01; }), true);
  await SCOPES(['histogram', 'parade'], 'white'); assert.match(await t.run(() => document.querySelector('pro-scopes').summary), /100 percent cut white/); assert.equal(await t.run(() => document.querySelector('#parade').stats.white), 100);
});
test('the scopes measure the picture that an app puts in the place of another, and nothing while there is none', async () => {
  const PIC = '<canvas id="pic" width="320" height="180"></canvas>', fill = (c) => t.run((k) => { const x = document.querySelector('#pic').getContext('2d'); x.fillStyle = k; x.fillRect(0, 0, 320, 180); document.querySelector('pro-scopes').read(); }, c), word = () => t.run(() => { const w = document.querySelector('pro-scopes').shadowRoot.querySelector('.word'); return w.hidden ? '' : w.textContent; });
  // How light the trace is drawn near the top, where white lies, and near the foot, where black does.
  const seen = async () => { const r = await t.at('pro-scopes', '.view'), row = async (y) => (await t.colours([[r.x, y]], 120, 8))[0].reduce((a, b) => a + b); return [await row(r.t + 9), await row(r.b - 9)]; };
  const until = async (ok, how) => { let now; for (let i = 0; i < 80; i += 1) { now = await seen(); if (ok(now)) return; await t.wait(25); } assert.fail(`${how}: ${now}`); };
  await t.put(`<div id="at_">${PIC}</div><pro-scopes for="pic" style="width:300px;height:140px"></pro-scopes>`); await fill('white'); await until(([top, foot]) => top > foot + 60, 'white');
  for (const [c, late, ok] of [['black', false, ([top, foot]) => foot > top + 60], ['white', true, ([top, foot]) => top > foot + 60]]) { await swap(PIC, late); await fill(c); await until(ok, `${c}, ${late ? 'a while later' : 'at once'}`); }
  await swap('', false); await until(([top, foot]) => Math.abs(top - foot) < 20, 'none'); assert.equal(await word(), 'No picture'); noErrors();
});
test('nothing is read while the picture is still, out of view or hidden', async () => {
  await SCOPES(['waveform', 'histogram'], 'blue'); const reads = () => t.run(() => document.querySelector('pro-scopes').sample.reads), n = await reads(); await t.wait(1000); assert.equal(await reads(), n);
  await t.run(() => document.querySelectorAll('pro-scopes').forEach((s) => s.read())); await t.wait(150); assert.equal(await reads(), n + 1); // Both from one sample.
  await t.run(() => { for (const s of document.querySelectorAll('pro-scopes')) { s.live = true; s.style.position = 'absolute'; s.style.top = '3000px'; } }); await t.wait(150); const m = await reads(); await t.wait(500); assert.equal(await reads(), m); await t.run(() => { for (const s of document.querySelectorAll('pro-scopes')) s.style.top = '0'; }); await t.wait(1100); const k = await reads() - m; assert.ok(k > 5 && k <= 17, `${k}`);
});
test('a picture it may not read is said once, and is no error', async () => {
  await SCOPES(['waveform'], 'blue'); await t.run(() => { const s = document.querySelector('pro-scopes'); s.feed({}); }); await t.wait(30); assert.equal(await t.run(() => document.querySelector('pro-scopes').shadowRoot.querySelector('.word').textContent), 'This picture cannot be read'); noErrors();
});
test('fifteen readings a second take little, and the wheel brightens in focus', async () => {
  await SCOPES(['waveform', 'parade', 'histogram', 'vectorscope'], 'green'); const ms = await t.run(() => [...document.querySelectorAll('pro-scopes')].map((s) => { for (let i = 0; i < 5; i += 1) s.counts(); const at = performance.now(); for (let i = 0; i < 20; i += 1) s.counts(); return (performance.now() - at) / 20; })); assert.ok(ms.every((m) => m < 4), `${ms}`);
  const p = await t.at('#waveform'); await wheel(p, -100); assert.equal(await t.get('#waveform', 'gain'), 1); await t.focus('#waveform'); await wheel(p, -100); assert.ok(await t.get('#waveform', 'gain') > 1); await t.wait(550); assert.equal((await t.said('change')).length, 1); await t.page.mouse.move(p.x, p.t + 70); assert.match(await t.run(() => document.querySelector('[popover]:popover-open')?.textContent ?? ''), /^Level \d+%$/);
});
test('a part of the picture alone, and another kind by the list', async () => {
  await SCOPES(['waveform'], 'black'); await t.run(() => { const x = document.querySelector('#pic').getContext('2d'); x.fillStyle = 'white'; x.fillRect(160, 0, 160, 180); const s = document.querySelector('pro-scopes'); s.region = '60,10,30,50'; s.kinds = 'waveform histogram'; s.read(); }); await t.wait(150); assert.equal(Math.round((await t.run(() => document.querySelector('pro-scopes').stats.low))), 100);
  await t.run(() => document.querySelector('pro-scopes').shadowRoot.querySelector('pro-select').pick('histogram')); assert.equal(await t.get('pro-scopes', 'kind'), 'histogram'); assert.equal((await t.said('change')).length, 1);
});

// A transcript ------------------------------------------------------------
const WORDS = async (n = 200, more = '', height = 300) => { await t.put(`<pro-words id="w" style="width:500px;height:${height}px;margin:10px" ${more}></pro-words>`); await hear('bring-back', 'follow'); await t.run(async (many) => { const s = 'So the first thing we did was write the whole track on one synthesizer. It sounded thin, and nobody liked it.'.split(' '); document.querySelector('#w').words = [...Array(many)].map((_, i) => ({ id: `w${i}`, text: s[i % s.length], start: Math.round(i * 50) / 100, end: Math.round(i * 50 + 40) / 100, speaker: Math.floor(i / 60) % 2 ? 'Owen' : 'Mia' })); await new Promise((r) => setTimeout(r, 80)); }, n); };
const word = (i) => t.at('#w', `.w[data-i="${i}"]`);
test('a drag over twelve words and Delete tell their very start and end', async () => {
  await WORDS(); await t.drag(await word(3), await word(14)); await t.key('Delete'); const e = (await t.said('remove'))[0]; assert.equal(e.words.length, 12); assert.deepEqual([e.start, e.end], [1.5, 7.4]); assert.equal(e.words[0].id, 'w3');
  await t.run(() => { const w = document.querySelector('#w'); w.words = w.words.map((x, i) => (i >= 3 && i <= 14 ? { ...x, state: 'removed' } : x)); }); await t.wait(40); assert.deepEqual(await t.run(() => document.querySelector('#w').run.words.length), 12); await t.key('Delete'); assert.equal((await t.said('bring-back')).length, 1);
  assert.match(await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.w[data-i="3"]').textContent), /^removed: /); noErrors();
});
test('twenty thousand words open quickly, with only those near the view in the page', async () => {
  await WORDS(10); const { ms, spans } = await t.run(async () => { const w = document.querySelector('#w'), l = [...Array(20000)].map((_, i) => ({ id: i, text: i % 17 ? 'word' : 'end.', start: i / 2, end: i / 2 + 0.4, speaker: Math.floor(i / 700) % 2 ? 'Owen' : 'Mia' })), at = performance.now(); w.words = l; w.draw(); const took = performance.now() - at; return { ms: took, spans: w.shadowRoot.querySelectorAll('.w').length }; }); assert.ok(ms < 200, `${ms} ms`); assert.ok(spans > 20 && spans < 2000, `${spans}`);
  await t.set('#w', { time: 9000.1, follows: true }); await t.wait(60); assert.ok((await word(18000)).h > 0); assert.ok(await t.run(() => document.querySelector('#w').shadowRoot.querySelectorAll('.w').length) < 2000); noErrors();
});
test('a press goes there, ⇧ and the arrows go on over a paragraph, ⌥ takes a sentence', async () => {
  await WORDS(); const p = await word(58); await t.page.mouse.click(p.x, p.y); assert.equal((await t.said('seek'))[0].time, 29); await t.key('Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowRight'); let r = await t.get('#w', 'value'); assert.deepEqual([r.start, r.end], [29, 30.9]); await t.key('Escape'); assert.equal(await t.get('#w', 'value'), null);
  const q = await word(4); await t.page.keyboard.down('Alt'); await t.page.mouse.click(q.x, q.y); await t.page.keyboard.up('Alt'); r = await t.get('#w', 'value'); assert.deepEqual([r.start, r.end], [0, 6.9]); await t.key('ArrowDown'); const b = await t.run(() => document.querySelector('#w').run_.b); const [a, c] = [await word(13), await word(b)]; near(c.y - a.y, 20.8, 2); near(c.x, a.x, 40); await t.key('Control+a'); assert.equal((await t.get('#w', 'run')).words.length, 200);
});
test('a word is corrected where it stands, keeps its time, and is undone', async () => {
  await WORDS(); await t.run(() => { window.h = new ProUndoStack(); }); const p = await word(13); await t.page.mouse.dblclick(p.x, p.y); await t.page.keyboard.type('sampler'); await t.key('Enter'); const c = (await t.said('change'))[0]; assert.equal(c.prop, 'text'); assert.deepEqual([c.from.text, c.to.text], ['synthesizer.', 'sampler']); const w = await t.run(() => document.querySelector('#w').words[13]); assert.deepEqual([w.text, w.start], ['sampler', 6.5]); await t.run(() => window.h.undo()); assert.equal(await t.run(() => document.querySelector('#w').words[13].text), 'synthesizer.');
  await t.wait(500); await t.page.mouse.dblclick(p.x, p.y); await t.run(() => { const f = document.querySelector('#w').shadowRoot.querySelector('input'); f.value = '日本'; f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, composed: true })); }); assert.equal(await t.run(() => Boolean(document.querySelector('#w').shadowRoot.querySelector('input'))), true); await t.key('Enter'); assert.equal(await t.run(() => document.querySelector('#w').words[13].text), '日本'); noErrors();
});
test('it follows the time until the person scrolls, and goes on by the chip', async () => {
  await WORDS(1000, 'follows', 200); await t.set('#w', { time: 200 }); await t.wait(400); const seen = async (i) => { const w = await word(i), s = await t.at('#w'); return w.t > s.t && w.b < s.b; }; assert.ok(await seen(400)); const p = await t.at('#w'); await wheel(p, -900); assert.deepEqual((await t.said('follow')).map((e) => e.on), [false]); await t.set('#w', { time: 202 }); await t.wait(200);
  assert.equal(await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.back').hidden), false); await t.click('#w', '.back'); await t.wait(400); assert.ok(await seen(404)); assert.equal((await t.said('follow')).at(-1).on, true);
});
test('the run and the range of what it stands for are the same', async () => {
  await t.put(`${WAVE('press="range" length="100"').replace('length="4"', 'id="tl"')}<pro-words id="w" for="tl" style="width:500px;height:300px"></pro-words>`); await t.run(async () => { document.querySelector('#w').words = [...Array(200)].map((_, i) => ({ text: 'word', start: i / 2, end: i / 2 + 0.4 })); await new Promise((r) => setTimeout(r, 60)); });
  await t.drag(await word(4), await word(9)); assert.deepEqual([await t.get('#tl', 'rangeStart'), await t.get('#tl', 'rangeEnd')], [2, 4.9]); const r = await t.at('#tl'); await t.drag({ x: r.l + 40, y: r.y }, { x: r.l + 80, y: r.y }); const v = await t.get('#w', 'value'); near(v.start, 10, 1); near(v.end, 20, 1); noErrors();
});
test('words are found one after the other', async () => {
  await WORDS(); assert.deepEqual(await t.run(() => document.querySelector('#w').find('whole track')), { count: 10, at: 0 }); assert.equal((await t.get('#w', 'run')).words.length, 2); assert.equal((await t.run(() => document.querySelector('#w').next())).at, 1); assert.equal((await t.run(() => document.querySelector('#w').next(-1))).at, 0); assert.equal(await t.run(() => document.querySelector('#w').find('zebra').count), 0);
});
test('pauses are chips, what is out can be hidden, and a run is carried elsewhere', async () => {
  await WORDS(60, 'moves'); await t.run(() => { const w = document.querySelector('#w'); w.words = w.words.map((x, i) => (i > 9 ? { ...x, start: x.start + 2, end: x.end + 2 } : x)); }); await t.wait(40); assert.equal(await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.pause').textContent), '2.1 s');
  await t.click('#w', '.pause'); await t.key('Delete'); assert.equal((await t.said('remove'))[0].words[0]?.pause ?? 'none', true);
  await t.drag(await word(1), await word(3)); const from = await word(2), to = await word(30); await t.drag(from, { x: to.l + 2, y: to.y }); const e = (await t.said('place'))[0]; assert.equal(e.words.length, 3); assert.equal(e.before.id, 'w29');
  await t.run(() => { const w = document.querySelector('#w'); w.words = w.words.map((x, i) => (i > 20 && i < 26 ? { ...x, state: 'removed' } : x)); w.hideRemoved = true; }); await t.wait(40); assert.match(await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.gone').textContent), /^5/); await t.click('#w', '.gone'); await t.wait(30); assert.equal(await t.run(() => document.querySelector('#w').shadowRoot.querySelectorAll('.gone').length), 0);
});
test('words in the markup, and a transcript in a lane', async () => {
  await t.put('<pro-words id="w" style="height:200px"><pro-speaker label="Mia"></pro-speaker><pro-word start="0" end="0.4">Hello</pro-word><pro-word start="0.5" end="1">there</pro-word></pro-words><pro-timeline length="60" zoom="100" style="height:120px"><pro-lane label="Words"><pro-words on-lane id="l"></pro-words></pro-lane></pro-timeline>'); await t.wait(60); assert.match(await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.some').textContent), /Mia0:00Hello there/); await t.run(() => { document.querySelector('pro-word').textContent = 'Hey'; }); await t.wait(60); assert.match(await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.some').textContent), /Hey there/);
  await t.run(async () => { document.querySelector('#l').words = [{ text: 'Louder', start: 1, end: 2 }, { text: 'now', start: 3, end: 4 }]; await new Promise((r) => setTimeout(r, 60)); }); assert.equal(await t.run(() => document.querySelector('#l').shadowRoot.querySelectorAll('.strip span')[1].style.left), '300px'); noErrors();
});

// Two pictures ------------------------------------------------------------
const COMPARE = (more = '', style = '') => t.put(`<pro-compare label="Grade" style="width:400px;height:200px;margin:20px;${style}" ${more}><div slot="a" style="background:rgb(200,0,0)"></div><div slot="b" style="background:rgb(0,0,200)"></div></pro-compare>`);
const pixel = async (x, y = 0.2) => { const r = await t.at('pro-compare'), png = (await t.page.screenshot({ clip: { x: r.l + r.w * x, y: r.t + r.h * y, width: 1, height: 1 } })).toString('base64'); return t.run(async (b) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), c = new OffscreenCanvas(1, 1).getContext('2d'); c.drawImage(i, 0, 0); const d = c.getImageData(0, 0, 1, 1).data; return d[0] > d[2] ? 'a' : 'b'; }, png); };
test('at 30 the one is left of the line and the other right of it', async () => {
  await COMPARE('value="30"'); assert.equal(await pixel(0.29), 'a'); assert.equal(await pixel(0.31), 'b'); const p = await t.at('pro-compare', '.line'); await t.dragBy(p, 80, 0); near(await t.get('pro-compare', 'value'), 50, 0.5); assert.equal((await t.said('change')).length, 1); await COMPARE('value="30" down'); assert.equal(await pixel(0.5, 0.28), 'a'); assert.equal(await pixel(0.5, 0.33), 'b');
});
test('the line by keys and a double click', async () => {
  await COMPARE('value="30"'); await t.run(() => document.querySelector('pro-compare').shadowRoot.querySelector('.line').focus()); const at = async (k) => { await t.key(k); return t.get('pro-compare', 'value'); }; near(await at('ArrowRight'), 31, 1e-6); near(await at('Shift+ArrowRight'), 31.1, 1e-6); near(await at('PageUp'), 41.1, 0.2); assert.equal(await t.run(() => document.querySelector('pro-compare').shadowRoot.querySelector('.line').getAttribute('aria-valuetext')), 'Before and After, 41 percent'); await t.double('pro-compare', '.line'); assert.equal(await t.get('pro-compare', 'value'), 50);
});
test('flipped only while it is held', async () => {
  await COMPARE('way="flip"'); assert.equal(await pixel(0.5), 'a'); const p = await t.at('pro-compare'); await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); assert.equal(await pixel(0.5), 'b'); await t.page.mouse.up(); assert.equal(await pixel(0.5), 'a'); await t.page.mouse.down(); await t.run(() => window.dispatchEvent(new Event('blur'))); assert.equal(await pixel(0.5), 'a'); await t.page.mouse.up();
  await t.run(() => document.querySelector('pro-compare').shadowRoot.querySelector('.hold').focus()); await t.page.keyboard.down('Space'); assert.equal(await pixel(0.5), 'b'); await t.page.keyboard.up('Space'); assert.equal(await pixel(0.5), 'a');
});
test('next to each other while there is room, and mixed', async () => {
  await COMPARE('way="side"'); assert.equal(await pixel(0.45), 'a'); assert.equal(await pixel(0.55), 'b'); await t.run(() => { document.querySelector('pro-compare').style.width = '220px'; }); await t.wait(60); assert.equal(await t.run(() => document.querySelector('pro-compare').dataset.way), 'wipe'); await COMPARE('way="mix" value="20"'); assert.equal(await pixel(0.5), 'a'); await t.set('pro-compare', { value: 80 }); await t.wait(30); assert.equal(await pixel(0.5), 'b');
});
test('two stages keep to one view, anything else is zoomed for both', async () => {
  await t.put('<pro-compare style="width:400px;height:220px"><pro-stage slot="a" style="height:220px"></pro-stage><pro-stage slot="b" style="height:220px"></pro-stage></pro-compare>'); await t.run(() => document.querySelector('pro-stage').viewTo(200, 10, 5)); assert.deepEqual(await t.run(() => { const s = document.querySelectorAll('pro-stage')[1]; return [s.zoom, s.panX, s.panY]; }), [200, 10, 5]);
  await COMPARE(); await wheel({ x: 120, y: 120 }, -200, true); const z = await t.get('pro-compare', 'zoom'); assert.ok(z > 1.2); assert.equal((await t.said('zoom')).length > 0, true); noErrors();
});
test('two videos stand at the same frame after a jump and while they play', async () => {
  await t.put('<pro-compare syncs style="width:400px;height:220px"><video slot="a" muted></video><video slot="b"></video></pro-compare>');
  const got = await t.run(async () => { const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }), x = c.getContext('2d'), rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' }), parts = []; rec.ondataavailable = (e) => parts.push(e.data); rec.start(100); for (let i = 0; i < 60; i += 1) { x.fillStyle = `hsl(${i * 6} 80% 50%)`; x.fillRect(0, 0, 64, 36); await new Promise((r) => setTimeout(r, 33)); } await new Promise((r) => { rec.onstop = r; rec.stop(); });
    const url = URL.createObjectURL(new Blob(parts, { type: 'video/webm' })), [a, b] = document.querySelectorAll('video'), once = (el, type) => new Promise((r) => el.addEventListener(type, r, { once: true })); const both = Promise.all([once(a, 'loadeddata'), once(b, 'loadeddata')]); a.src = b.src = url; await both; const wait = (ms) => new Promise((r) => setTimeout(r, ms)); a.currentTime = 1; await once(a, 'seeked'); await wait(300); const jumped = Math.abs(a.currentTime - b.currentTime); a.currentTime = 0; await wait(200); await a.play(); await wait(900); const far = Math.abs(a.currentTime - b.currentTime); return { jumped, far, both: !b.paused, muted: b.muted }; });
  assert.ok(got.jumped < 0.034, `${got.jumped}`); assert.ok(got.both && got.muted); assert.ok(got.far < 0.05, `${got.far}`); noErrors();
});

// With a finger -----------------------------------------------------------
const touched = async () => {
  await t.open({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 } }); const cdp = await t.context.newCDPSession(t.page), send = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
  return { send, slide: async (from, to, { still = 0, stay = false } = {}) => { await send('Start', ...from); if (still) await t.wait(still); for (let i = 1; i <= 10; i += 1) { await send('Move', ...from.map(([x, y], k) => [x + (to[k][0] - x) * i / 10, y + (to[k][1] - y) * i / 10])); await t.wait(8); } if (!stay) await send('End'); } };
};
test('a finger 100 pixels from the line of a player goes half as fast', async () => {
  const f = await touched(); await t.put('<pro-scrub length="300" style="width:600px;margin:200px 40px"></pro-scrub>'); const p = await t.at('pro-scrub'); await f.slide([[p.l + 100, p.y]], [[p.l + 120, p.y]], { stay: true }); await f.send('Move', [p.l + 120, p.y + 100]); const was = await t.get('pro-scrub', 'time'); await f.send('Move', [p.l + 220, p.y + 100]); await t.wait(20); near(await t.get('pro-scrub', 'time') - was, 25, 0.5); await f.send('End'); noErrors();
});
test('an end of a sound is as wide as a finger, and a swipe down it scrolls the page', async () => {
  const f = await touched(); await t.put(`${WAVE('start="0.5" end="3.5"')}<div style="height:3000px"></div>`); await waved(); assert.equal((await t.at('pro-wave', '.edge.a')).w, 44); const w = await inWave(0.5); await f.slide([[w.x + 10, w.y]], [[w.x + 70, w.y]]); assert.ok(await t.get('pro-wave', 'start') > 0.9);
  const p = await inWave(2); await f.slide([[p.x, p.y]], [[p.x, p.y - 60]]); await t.wait(100); assert.ok(await t.run(() => scrollY) > 20); assert.equal((await t.said('seek')).length, 0);
});
test('two fingers zoom a sound, and beside a chosen box the picture; on the box they size it', async () => {
  const f = await touched(); await t.put(`${WAVE()}<pro-stage size="1920x1080" style="width:640px;height:360px"><pro-box id="a" x="10" y="10" w="30" h="30" selected></pro-box></pro-stage>`); await waved(); const w = await inWave(2); await f.slide([[w.x - 30, w.y], [w.x + 30, w.y]], [[w.x - 90, w.y], [w.x + 90, w.y]]); assert.ok(await t.get('pro-wave', 'zoom') > 200);
  const e = await on(75, 75); await f.slide([[e.x - 30, e.y], [e.x + 30, e.y]], [[e.x - 60, e.y], [e.x + 60, e.y]]); assert.ok(await t.get('pro-stage', 'zoom') > 40); assert.equal((await box()).w, 30); await t.run(() => document.querySelector('pro-stage').zoomTo('fit'));
  await t.wait(50); const b = await on(25, 25); await f.slide([[b.x - 30, b.y], [b.x + 30, b.y]], [[b.x - 45, b.y], [b.x + 45, b.y]]); near((await box()).w, 45, 1.5); assert.equal(await t.get('pro-stage', 'zoom'), 0); noErrors();
});
test('a finger that lies still marks words, one that swipes scrolls them', async () => {
  const f = await touched(); await WORDS(400); const a = await word(3), b = await word(7); await f.slide([[a.x, a.y]], [[b.x, b.y]], { still: 450 }); const r = await t.get('#w', 'run'); assert.equal(r.words.length, 5); await f.slide([[a.x, a.y + 120]], [[a.x, a.y + 20]]); await t.wait(200); assert.ok(await t.run(() => document.querySelector('#w').shadowRoot.querySelector('.scroll').scrollTop) > 30); assert.equal((await t.get('#w', 'run')).words.length, 5);
});

// Tiles --------------------------------------------------------------------
const GRID = (more = '') => `<div style="width:470px"><pro-tiles id="g" label="Media" size="100" ${more}><pro-list-head id="h1" label="Cameras" count="5"></pro-list-head>${['a', 'b', 'c', 'd', 'e'].map((v) => `<pro-tile value="${v}" label="Take ${v}"></pro-tile>`).join('')}<pro-list-head id="h2" label="Stills" count="2"></pro-list-head><pro-tile value="f" label="Logo"></pro-tile><pro-tile value="g" label="Card"></pro-tile></pro-tiles></div>`;
const sits = () => t.run(() => document.activeElement.value || document.activeElement.id);
test('tiles whose app chooses only ask', async () => {
  await t.put('<pro-tiles id="g" controlled value="a" size="100"><pro-tile value="a" label="A"></pro-tile><pro-tile value="b" label="B"></pro-tile></pro-tiles>'); await hear('beforechange', 'change', 'input');
  await t.page.keyboard.press('Tab'); await t.page.keyboard.press('ArrowRight'); await t.page.keyboard.press('Space'); await t.click('pro-tile[value=b]');
  assert.equal(await t.get('#g', 'value'), 'a'); assert.deepEqual((await t.run(() => window.said)).filter((x) => /change|input/.test(x.type)).map((x) => [x.type, x.full?.from, x.full?.to]), [['beforechange', 'a', 'b'], ['beforechange', 'a', 'b']]); noErrors();
  await t.run(() => { document.querySelector('#g').value = 'b'; }); await t.wait(30); assert.equal(await t.get('pro-tile[value=b]', 'selected'), true);
});
test('tiles that go together: each press adds one or takes it away', async () => {
  await t.put(`<pro-tiles id="g" many adds value="a" size="80" style="width:300px">${['a', 'b', 'c'].map((v) => `<pro-tile value="${v}" label="${v}"></pro-tile>`).join('')}</pro-tiles>`);
  await t.page.keyboard.press('Tab'); await t.page.keyboard.press('Space'); assert.equal(await t.get('#g', 'value'), ''); await t.page.keyboard.press('Space');
  await t.click('pro-tile[value=c]'); assert.equal(await t.get('#g', 'value'), 'a,c'); await t.click('pro-tile[value=a]'); assert.equal(await t.get('#g', 'value'), 'c'); noErrors();
});
test('a note stands beside the name of a tile, and leaves it the room where there is none for both', async () => {
  await t.put('<div style="width:112px"><pro-tiles id="g" size="100"><pro-tile value="a" label="Sea" note="changed"></pro-tile><pro-tile value="b" label="Night shift two" note="changed"></pro-tile><pro-tile value="c" label="A name too long for any tile of this size" note="changed"></pro-tile></pro-tiles></div>');
  const all = await t.run(() => [...document.querySelectorAll('pro-tile')].map((x) => { const [line, name, note] = ['.line', '.n', '.note'].map((s) => x.shadowRoot.querySelector(s)), at = line.getBoundingClientRect(), its = note.getBoundingClientRect(); return { seen: its.top < at.bottom - 2, whole: name.scrollWidth <= name.clientWidth && name.textContent === x.label, high: Math.round(at.height), says: x.getAttribute('aria-label') }; }));
  assert.deepEqual(all.map((x) => x.seen), [true, false, false]); assert.deepEqual(all.map((x) => x.whole), [true, true, false]); assert.equal(new Set(all.map((x) => x.high)).size, 1); assert.equal(all[1].says, 'Night shift two, changed'); noErrors();
});
test('the mark of the chosen tile stands where its page has room for it', async () => {
  const side = async () => t.run(() => { const at = document.querySelector('pro-tile').getBoundingClientRect(), mark = document.querySelector('pro-tile').shadowRoot.querySelector('.tick').getBoundingClientRect(); return mark.left + mark.width / 2 < at.left + at.width / 2 ? 'left' : 'right'; });
  await t.put('<pro-tiles id="g" value="a" size="100"><pro-tile value="a" label="A"></pro-tile></pro-tiles>'); assert.equal(await side(), 'left');
  await t.run(() => document.querySelector('#g').style.setProperty('--pro-tile-mark', 'start end')); assert.equal(await side(), 'right');
});
test('no more tiles stand beside each other than were asked for, and they take the room', async () => {
  const four = '<div id="r" style="width: 900px"><pro-tiles id="g" size="100" MOST>' + [...'abcd'].map((v) => `<pro-tile value="${v}" label="${v}"></pro-tile>`).join('') + '</pro-tiles></div>', wide = async () => (await t.at('[value=a]')).w;
  await t.put(four.replace('MOST', '')); assert.equal(await t.get('#g', 'columns'), 4);
  await t.put(four.replace('MOST', 'most="2"')); assert.equal(await t.get('#g', 'columns'), 2); assert.ok(await wide() > 400);
  // Where not even two of the least size fit, one stands by itself.
  await t.run(() => { document.querySelector('#r').style.width = '180px'; }); await t.wait(60); assert.equal(await t.get('#g', 'columns'), 1); noErrors();
});
test('tiles stand under headings that fold, by a press and by keys', async () => {
  await t.put(GRID()); const seen = () => t.run(() => document.querySelector('#g').shown.map((x) => x.value).join('')), head = await t.at('#h1'), grid = await t.at('#g'); assert.ok(head.w > grid.w - 8);
  await t.click('#h1'); assert.equal(await seen(), 'fg'); const f = await t.said('fold'); assert.equal(f.length, 1); assert.equal(f[0].open, false); assert.equal(await t.style('[value=a]', null, 'display'), 'none');
  await t.focus('#h1'); await t.key('Enter'); assert.equal(await seen(), 'abcdefg'); await t.page.keyboard.down('Alt'); await t.click('#h2'); await t.page.keyboard.up('Alt'); assert.equal(await seen(), ''); assert.equal(await t.style('#g', '.none', 'display'), 'none'); noErrors();
});
test('the arrows go over headings to the tile that stands there', async () => {
  await t.put(GRID()); assert.equal(await t.get('#g', 'columns'), 4); await t.focus('[value=b]'); await t.key('ArrowDown'); assert.equal(await sits(), 'e'); await t.key('ArrowDown'); assert.equal(await sits(), 'h2'); await t.key('ArrowDown'); assert.equal(await sits(), 'f'); await t.key('ArrowRight'); assert.equal(await sits(), 'g'); await t.key('ArrowUp', 'ArrowUp'); assert.equal(await sits(), 'e'); await t.key('ArrowUp', 'ArrowUp'); assert.equal(await sits(), 'h1'); await t.key('End', 'Space'); assert.equal(await t.get('#g', 'value'), 'g');
});
test('a heading goes with its tiles when a search finds none of them', async () => {
  await t.put(`<pro-search id="s" for="g"></pro-search>${GRID()}`); await t.focus('#s'); await t.page.keyboard.type('Logo'); await t.wait(60); assert.equal(await t.style('#h1', null, 'display'), 'none'); assert.notEqual(await t.style('#h2', null, 'display'), 'none'); assert.equal(await t.get('#s', 'count'), '1/7');
  await t.click('#h2'); assert.notEqual(await t.style('[value=f]', null, 'display'), 'none'); await t.key('Escape'); await t.run(() => { document.querySelector('#s').value = ''; }); noErrors();
});
test('a tile says a state in a word with an edge, and its name can stand on the picture', async () => {
  await t.put('<div style="width:160px"><pro-tiles><pro-tile id="a" value="mia" label="Mia" state-label="Speaking" edge-color="good" name-on length="1:04"></pro-tile></pro-tiles></div>'); const part = (s) => t.at('#a', s); await t.wait(40);
  assert.match(await t.run(() => document.querySelector('#a').getAttribute('aria-label')), /^Mia, Speaking, 1:04/); const shot = await part('.shot'), n = await part('.line'), s = await part('.status'), l = await part('.length'); assert.ok(n.b < shot.b && n.t > shot.t); assert.ok(s.b <= n.t); assert.ok(l.b <= n.t && s.r <= l.l);
  const edge = await t.style('#a', '.shot', 'boxShadow'); await t.set('#a', { edgeColor: '' }); await t.wait(30); assert.notEqual(await t.style('#a', '.shot', 'boxShadow'), edge); assert.match(edge, /2px/);
});
test('a tile says each state over its picture and in its name, by any word for it', async () => {
  const states = ['waiting', 'working', 'busy', 'failed', 'error', 'missing', 'good', '']; await t.put(`<pro-tiles>${states.map((s) => `<pro-tile value="x${s}" label="A" state="${s}"></pro-tile>`).join('')}</pro-tiles>`); await t.wait(40);
  assert.deepEqual(await t.run(() => [...document.querySelectorAll('pro-tile')].map((el) => [el.getAttribute('aria-label'), el.shadowRoot.querySelector('.off').textContent])), ['Waiting', 'Working', 'Working', 'Failed', 'Failed', 'Missing', '', ''].map((s) => [s ? `A, ${s}` : 'A', s]));
});

test('a tile that the app paints is told when to play and when to rest', async () => {
  await t.put('<pro-tiles style="width:300px"><pro-tile value="a" label="Rain"><canvas slot="live"></canvas></pro-tile><pro-tile value="b" label="Snow"><canvas slot="live"></canvas></pro-tile></pro-tiles>'); await hear('play', 'rest'); const heard = async () => (await t.said('play', 'rest')).map((e) => `${e.type} ${e.value}`);
  const a = await t.at('[value=a]'), b = await t.at('[value=b]'); await t.page.mouse.move(a.x, a.y); await t.wait(260); assert.deepEqual(await heard(), ['play a']); await t.page.mouse.move(b.x, b.y); await t.wait(260); assert.deepEqual(await heard(), ['play a', 'rest a', 'play b']); await t.page.mouse.move(900, 700); await t.wait(40); assert.equal((await heard()).at(-1), 'rest b');
  await t.focus('[value=a]'); await t.wait(260); assert.equal((await heard()).at(-1), 'play a'); await t.run(() => document.activeElement.blur()); assert.equal((await heard()).at(-1), 'rest a');
});
test('of chips that stand in no group the next has the focus after one is taken away, then what is beside them', async () => {
  await t.put('<div><pro-chip id="a" removable>Bass</pro-chip><pro-chip id="b" removable>Keys</pro-chip><pro-chip id="c" removable>Voice</pro-chip><pro-button id="add">Add</pro-button></div>'); await t.run(() => document.addEventListener('remove', (e) => e.target.remove()));
  await t.focus('#b'); await t.key('Delete'); assert.equal(await t.focused(), 'pro-chip#c'); await t.click('#c', '.x'); assert.equal(await t.focused(), 'pro-chip#a'); await t.key('Delete'); assert.equal(await t.focused(), 'pro-button#add');
});

// Questions ----------------------------------------------------------------
test('a question with a third way out answers with a word, and Escape is no', async () => {
  const ask = async (...keys) => { await t.run(() => { window.answer = null; window.ui.ProDialog.ask({ heading: 'Save the changes?', yes: 'Save', other: 'Discard' }).then((a) => { window.answer = a; }); }); await t.wait(200); await t.key(...keys); await t.wait(60); return t.run(() => window.answer); };
  await t.put(''); assert.equal(await ask('Enter'), 'yes'); assert.equal(await ask('Escape'), 'no'); assert.equal(await ask('Shift+Tab', 'Shift+Tab', 'Enter'), 'other');
  await t.run(() => { window.ui.ProDialog.ask({ heading: 'Save?', yes: 'Save', other: 'Discard' }); }); await t.wait(200); const [o, n, y] = await t.run(() => [...document.querySelectorAll('pro-dialog pro-button')].map((b) => b.getBoundingClientRect()).map((r) => [r.left, r.right])); assert.ok(n[0] - o[1] > 40 && y[0] - n[1] < 20); noErrors();
});
test('the head of a dialog holds the states of its parts and keeps its cross', async () => {
  await t.put('<pro-dialog id="d" size="small" heading="Export of the long version" note="Goodnight, take 3, with the choir"><pro-state slot="state" is="done" label="Picture"></pro-state><pro-state slot="state" is="busy" label="Sound"></pro-state>Two parts</pro-dialog>'); await t.run(() => document.querySelector('#d').show()); await t.wait(60);
  const box = await t.at('#d', 'dialog'), x = await t.at('#d', '.close'), s = await t.at('[label=Sound]'); assert.ok(x.r <= box.r && s.r <= x.l && s.t > box.t && s.b < box.t + 44);
});
test('a name is asked for in the place of the button, and a refusal stands under it', async () => {
  await t.put('<div style="display:flex;align-items:flex-start"><pro-ask id="k" field="Name of the version" value="Goodnight" yes="Save"><pro-button id="b">Save a version…</pro-button></pro-ask><pro-button id="n">Share</pro-button></div>'); await hear('answer'); await t.run(() => { document.querySelector('#k').check = (v) => (v === 'Goodnight' ? 'There is a version by that long name on this disk already' : undefined); window.keys = 0; window.addEventListener('keydown', () => { window.keys += 1; }); });
  const heard = async () => (await t.said('answer')).map(({ yes, value }) => [yes, value]), why = () => t.run(() => { const n = document.querySelector('#k').shadowRoot.querySelector('.not'); return n.hidden ? '' : n.textContent; });
  await t.click('#b'); await t.wait(30); const next = await t.at('#n'); await t.key('Enter'); assert.match(await why(), /already/); assert.deepEqual(await heard(), []); near((await t.at('#n')).l, next.l, 0.1); assert.ok((await t.at('#k', '.not')).t >= (await t.at('#k', 'input')).b);
  await t.page.keyboard.type('Night'); assert.equal(await why(), ''); await t.key('Enter'); assert.deepEqual(await heard(), [[true, 'Night']]); assert.equal(await t.focused(), 'pro-button#b'); assert.equal(await t.run(() => window.keys), 0);
  await t.key('Enter'); await t.key('Backspace', 'Enter'); assert.match(await why(), /Nothing/); await t.key('Escape'); assert.deepEqual((await heard())[1][0], false); assert.equal(await t.focused(), 'pro-button#b');
  await t.click('#b'); await t.page.keyboard.type('Two'); await t.click('#k', '.no'); assert.equal((await heard()).at(-1)[0], false); await t.click('#b'); await t.page.keyboard.type('Two'); await t.click('#k', '.yes'); assert.deepEqual((await heard()).at(-1), [true, 'Two']); noErrors();
});
test('a refusal may come later, and what is written meanwhile is not lost', async () => {
  await t.put('<pro-ask id="k" field="Name" yes="Save"><pro-button id="b">Save…</pro-button></pro-ask>'); await hear('answer'); await t.run(() => { document.querySelector('#k').check = (v) => new Promise((r) => { setTimeout(() => r(v === 'a' ? 'Taken' : ''), 60); }); });
  await t.click('#b'); await t.page.keyboard.type('a'); await t.key('Enter'); assert.equal((await t.said('answer')).length, 0); await t.wait(120); assert.equal(await t.run(() => document.querySelector('#k').shadowRoot.querySelector('.not').textContent), 'Taken'); await t.page.keyboard.type('b'); await t.key('Enter'); await t.wait(120); assert.equal((await t.said('answer'))[0].value, 'ab');
});

// What explains --------------------------------------------------------------
test('the help says the value of a thing, and not of a part of it', async () => {
  const says = (sel) => t.run((s) => { const el = document.querySelector(s), path = []; for (let n = el; n; n = n.parentNode ?? n.host) path.push(n); const a = window.ui.about(path); return [a.label, a.value]; }, sel);
  await t.put('<pro-timeline length="60" style="height:160px;width:600px"><pro-lane label="Voice"><pro-clip id="c" label="Vocals" start="0" end="20" fade-in="4" fade-out="2" selected></pro-clip></pro-lane></pro-timeline><pro-knob id="k" label="Cutoff" value="40" unit="%"></pro-knob><pro-scrub id="s" label="Episode" time="30" length="300"></pro-scrub><pro-wave id="w" label="Take" length="8" start="1" end="6"></pro-wave><pro-button id="b" toggle on>Loop</pro-button>'); await t.wait(80);
  assert.deepEqual(await says('#c'), ['Vocals', '']); assert.deepEqual(await says('#w'), ['Take', '']); assert.match((await says('#k'))[1], /^40/); assert.match((await says('#s'))[1], /0:30/); assert.deepEqual(await says('#b'), ['Loop', 'On']);
});
test('the help shows a picture before and after', async () => {
  const pic = (c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><path fill="${c}" d="M0 0h16v9H0z"/></svg>`)}`;
  await t.put(`<pro-info id="i" style="width:260px"></pro-info><pro-button id="b" data-pro-picture="${pic('#444')}" data-pro-after="${pic('#ca8')}" data-pro-info="Brings the picture up.">Exposure</pro-button>`); const p = await t.at('#b'); await t.page.mouse.move(p.x, p.y); await t.wait(330);
  const [a, b] = await t.run(() => [...document.querySelector('#i').shadowRoot.querySelectorAll('img')].map((x) => { const r = x.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, w: r.width }; })); assert.ok(b.l > a.r); near(a.t, b.t); near(a.w, b.w); assert.match(await t.run(() => document.querySelector('#i').shadowRoot.textContent), /Before.*After/s);
});

// Finished pictures ----------------------------------------------------------
const VIEWER = (n = 4) => `<pro-button id="b">Look</pro-button><pro-viewer id="v" heading="Finals" sizes="Home:360 Search:120">${['Dusk', 'Dawn', 'Noon', 'Night'].slice(0, n).map((name, i) => `<canvas width="640" height="360" aria-label="${name}" ${i === 2 ? 'data-note="In use"' : ''}></canvas>`).join('')}<pro-button slot="foot" data-pro-close="yes">Use this one</pro-button></pro-viewer>`;
const views = (at) => t.run((i) => new Promise((r) => { document.querySelectorAll('#v canvas').forEach((c, k) => { const x = c.getContext('2d'); x.fillStyle = ['#f00', '#0f0', '#00f', '#ff0'][k]; x.fillRect(0, 0, 640, 360); }); const b = document.querySelector('#b'); b.focus(); document.querySelector('#v').showAt(i, b); setTimeout(r, 60); }), at);
const captions = () => t.run(() => [...document.querySelector('#v').shadowRoot.querySelectorAll('figure:not([hidden]) figcaption')].map((c) => [...c.querySelectorAll('span')].map((s) => s.textContent).join(' ')));
test('a finished picture is looked at large, and the arrows go to the next one and round', async () => {
  await t.put(VIEWER()); await views(2); assert.deepEqual(await captions(), ['Noon In use 3 of 4']);
  const seen = () => t.run(() => [...document.querySelector('#v').shadowRoot.querySelector('.pic canvas').getContext('2d').getImageData(5, 5, 1, 1).data].slice(0, 3).join()); assert.equal(await seen(), '0,0,255'); assert.ok((await t.at('#v', '.pic canvas')).w > 800);
  await t.key('ArrowRight', 'ArrowRight'); assert.deepEqual(await captions(), ['Dusk 1 of 4']); assert.equal(await seen(), '255,0,0'); await t.key('ArrowLeft'); assert.deepEqual(await captions(), ['Night 4 of 4']); await t.click('#v', '[data-by="-1"]'); assert.deepEqual(await captions(), ['Noon In use 3 of 4']);
  assert.deepEqual((await t.said('choose')).map((e) => e.value), [3, 0, 3, 2]); assert.equal(await t.run(() => document.querySelector('#v').shadowRoot.querySelector('.body').getAttribute('aria-label')), 'Noon, 3 of 4');
  await t.key('Escape'); await t.wait(250); assert.equal(await t.focused(), 'pro-button#b'); assert.equal(await t.get('#v', 'at'), 2); noErrors();
});
test('two pictures stand beside each other, each with its own steps, and never the same one twice', async () => {
  await t.put(VIEWER()); await views(0); await t.run(() => { document.querySelector('#v').view = 'two'; }); await t.wait(30); assert.deepEqual(await captions(), ['Dusk 1 of 4', 'Dawn 2 of 4']);
  await t.key('ArrowRight'); assert.deepEqual(await captions(), ['Noon In use 3 of 4', 'Dawn 2 of 4']); await t.key('Shift+ArrowRight'); assert.deepEqual(await captions(), ['Noon In use 3 of 4', 'Night 4 of 4']); await t.click('#v', '.b [data-by="-1"]'); assert.deepEqual(await captions(), ['Noon In use 3 of 4', 'Dawn 2 of 4']);
  const a = await t.at('#v', '.a .pic canvas'), b = await t.at('#v', '.b .pic canvas'); near(a.w, b.w, 1); near(a.t, b.t, 1); assert.ok(a.r <= b.l); noErrors();
});
test('a picture is shown as small as it will be seen, and one picture has none beside it', async () => {
  await t.put(VIEWER()); await views(1); const at = await t.at('#v', 'pro-segment'); await t.page.mouse.click(at.r - 12, at.y); await t.wait(40); assert.equal(await t.get('#v', 'view'), 'small');
  assert.deepEqual(await t.run(() => [...document.querySelector('#v').shadowRoot.querySelectorAll('.small > span')].map((s) => [Math.round(s.firstChild.getBoundingClientRect().width), s.textContent])), [[360, 'Home, 360 px'], [120, 'Search, 120 px']]);
  await t.put(VIEWER(1)); await views(0); await t.run(() => { document.querySelector('#v').view = 'two'; }); await t.wait(30); assert.deepEqual(await captions(), ['Dusk 1 of 1']); assert.ok(await t.run(() => document.querySelector('#v').shadowRoot.querySelector('[value=two]').disabled)); await t.key('ArrowRight'); assert.deepEqual(await captions(), ['Dusk 1 of 1']); noErrors();
});
test('a finger pulls a finished picture aside for the next one', async () => {
  const f = await touched(); await t.put(VIEWER()); await views(0); const p = await t.at('#v', '.pic'), pull = async (dx) => { await f.slide([[p.x, p.y]], [[p.x + dx, p.y]]); await t.wait(40); };
  await pull(-120); assert.deepEqual(await captions(), ['Dawn 2 of 4']); await pull(120); assert.deepEqual(await captions(), ['Dusk 1 of 4']); await pull(-30); assert.deepEqual(await captions(), ['Dusk 1 of 4']); assert.equal(await t.style('#v', '.pic', 'translate'), 'none');
  const next = await t.at('#v', '[data-by="1"]'); assert.ok(next.w >= 44 && next.h >= 44); noErrors();
});

// What is told while it goes, and what a finger leaves to the page ----------
const heardOf = async (fn) => { await t.run(() => { window.said = []; }); await fn(); return t.said('grab', 'input', 'change', 'release'); };
const kinds = (l) => l.map((s) => s.type).filter((s, i, a) => s !== a[i - 1]);
test('a guide tells where it is as it goes, by the pointer and by keys, and all of them are one stop', async () => {
  await t.put(STAGE('', 'rulers guides="x:30 y:20 x:70"')); await t.run(() => { window.h = new ProUndoStack(); }); const g = await t.at('pro-stage', '.g'), at = { x: g.x, y: g.t + 400 };
  let l = await heardOf(() => t.dragBy(at, 40, 0, { keys: ['Control'] })); assert.deepEqual(kinds(l), ['grab', 'input', 'change', 'release']); const now = await t.get('pro-stage', 'guides'), last = l.filter((s) => s.type === 'input').at(-1); assert.deepEqual([last.prop, last.value], ['guides', now]);
  l = await heardOf(() => t.run(() => window.h.undo())); assert.deepEqual(l, [{ type: 'input', value: 'x:30 y:20 x:70', prop: 'guides' }]);
  l = await heardOf(async () => { await t.dragBy(at, 40, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); }); assert.deepEqual(kinds(l), ['grab', 'input', 'release']); assert.equal(l.at(-2).value, 'x:30 y:20 x:70');
  const here = () => t.run(() => document.querySelector('pro-stage').shadowRoot.activeElement?.dataset.i), stops = () => t.run(() => [...document.querySelector('pro-stage').shadowRoot.querySelectorAll('.g')].map((x) => x.tabIndex)); assert.deepEqual(await stops(), [0, -1, -1]);
  await t.run(() => document.querySelector('pro-stage').shadowRoot.querySelector('.g').focus()); await t.key('PageDown'); assert.equal(await here(), '1'); assert.deepEqual(await stops(), [-1, 0, -1]);
  l = await heardOf(async () => { await t.key('ArrowDown'); await t.wait(600); }); assert.deepEqual(kinds(l), ['grab', 'input', 'change', 'release']); l = await heardOf(() => t.key('Delete')); assert.deepEqual(kinds(l), ['input', 'change']); assert.equal(await here(), '1'); await t.key('PageUp'); assert.equal(await here(), '0');
  l = await heardOf(async () => { await t.run(() => document.querySelector('pro-stage').shadowRoot.querySelector('.rule').focus()); await t.key('Enter'); }); assert.deepEqual(kinds(l), ['input', 'change']); noErrors();
});
test('a path tells by keys what it tells by hand, and a curve tells that it is mixed again', async () => {
  await t.put(STAGE('<pro-box id="a" x="10" y="40" w="10" h="10"></pro-box><pro-path for="a" points="20,50,0 50,20,1 80,50,2"></pro-path>')); const key = (n) => t.run((i) => document.querySelector('pro-path').shadowRoot.querySelectorAll('button')[i].focus(), n); await key(1);
  let l = await heardOf(async () => { await t.key('ArrowRight', 'ArrowRight'); await t.wait(600); }); assert.deepEqual(kinds(l), ['grab', 'input', 'change', 'release']); assert.equal(l[2].value, '20,50,0 52,20,1 80,50,2'); l = await heardOf(() => t.key('Delete')); assert.deepEqual(kinds(l), ['input', 'change']); assert.equal(l[0].value, '20,50,0 80,50,2');
  const q = await on(50, 50); l = await heardOf(() => t.page.mouse.dblclick(q.x, q.y)); assert.deepEqual(kinds(l), ['input', 'change']);
  await t.put(CURVE('mixed')); await t.run(() => { window.h = new ProUndoStack(); }); await t.run(() => { const c = document.querySelector('pro-curve'); c.default = '0,0 .5,.2 1,1'; c.reset(); }); assert.equal(await t.get('pro-curve', 'mixed'), false); l = await heardOf(() => t.run(() => window.h.undo())); assert.deepEqual(l, [{ type: 'input', value: null, mixed: true }]); assert.equal(await t.get('pro-curve', 'mixed'), true); noErrors();
});
test('a finger swipes the page over a stage and a curve, but not by a handle, by what is chosen, or with a tool', async () => {
  const f = await touched(), up = () => t.run(() => { const y = scrollY; scrollTo(0, 0); return y; }), PAGE = (html) => t.put(`${html}<div style="height:3000px"></div>`);
  await PAGE(STAGE('<pro-box id="a" ratio="free" x="10" y="10" w="30" h="30" selected></pro-box><pro-box id="b" x="60" y="60" w="30" h="30"></pro-box><pro-path for="b" points="20,90,0 50,90,2"></pro-path>', 'rulers'));
  const swipe = async (p, how) => { const was = [await box('#a'), await box('#b')]; await f.slide([[p.x, p.y]], [[p.x, p.y - 60]], how); await t.wait(60); return [await up() > 20, JSON.stringify(was) !== JSON.stringify([await box('#a'), await box('#b')])]; };
  assert.deepEqual(await swipe(await on(50, 30)), [true, false]); assert.deepEqual(await swipe(await on(75, 75)), [true, false]); assert.deepEqual(await swipe(await on(35, 90)), [true, false]); assert.deepEqual(await chosen(), ['a']); assert.deepEqual(await t.said('change', 'choose'), []);
  assert.deepEqual(await swipe(await on(25, 25)), [false, true]); const se = await t.at('#a', '.se'); assert.deepEqual(await swipe({ x: se.x + 8, y: se.y + 8 }), [false, true]);
  const k = await t.at('pro-path', 'button'); assert.equal((await swipe(k))[0], false); assert.notEqual(await t.get('pro-path', 'points'), '20,90,0 50,90,2');
  // Held still first, it takes any box; a tap chooses.
  assert.deepEqual(await swipe(await on(75, 75), { still: 450 }), [false, true]); assert.deepEqual(await chosen(), ['b']); const v = await box(), a = await on(v.x + v.w / 2, v.y + v.h * 0.7); await f.send('Start', [a.x, a.y]); await f.send('End'); assert.deepEqual(await chosen(), ['a']);
  await t.set('pro-stage', { tool: 'pen' }); await t.wait(40); await hear('draw'); assert.deepEqual(await swipe(await on(50, 30)), [false, false]); assert.equal((await t.said('draw')).length, 1);
  await PAGE('<pro-curve points="0,0 .5,.5 1,1" style="width:500px;margin:20px"></pro-curve>'); const c = await t.at('pro-curve', '.area'); await f.slide([[c.l + 60, c.t + 30]], [[c.l + 60, c.t - 40]]); await t.wait(60); assert.ok(await up() > 20); await t.wait(300); await up(); await f.slide([[c.x, c.y]], [[c.x, c.y - 30]]); assert.equal(await up(), 0); assert.ok((await t.get('pro-curve', 'list'))[1][1] > 0.6); noErrors();
});
test('a curve as wide as the page makes it no wider, and its ends are still taken over 44', async () => {
  await t.open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } }); await t.put('<div style="padding:16px"><pro-curve points="0,0.5 1,0.5"></pro-curve></div>'); assert.equal(await t.run(() => document.documentElement.scrollWidth), 390);
  for (const i of [0, 1]) { const p = await t.at('pro-curve', `.p[data-i="${i}"]`), dot = await t.run((n) => { const b = document.querySelector('pro-curve').shadowRoot.querySelectorAll('.p')[n], r = b.getBoundingClientRect(); return r.x + parseFloat(getComputedStyle(b, '::after').left); }, i); assert.equal(p.w, 44); near(dot, (await t.at('pro-curve', '.area'))[i ? 'r' : 'l'], 1.5); assert.ok(p.l >= 0 && p.r <= 390); }
  await t.open(); await t.put('<div style="padding:16px"><pro-curve points="0,0.5 1,0.5"></pro-curve></div>'); const a = await t.at('pro-curve', '.area'); await t.dragBy({ x: a.r - 2, y: a.y }, 0, 30); assert.ok((await t.get('pro-curve', 'list'))[1][1] < 0.3); noErrors();
});
test('a ruler leaves out the number its edge would cut, and has the font of numbers', async () => {
  await t.run(() => { const p = CanvasRenderingContext2D.prototype, { fillText } = p; window.wrote = []; p.fillText = function write(text, x, y) { window.wrote.push([text, x + this.measureText(text).width, this.canvas.getBoundingClientRect(), this.font]); fillText.call(this, text, x, y); }; });
  for (const w of [396, 400, 404, 410, 640]) { await t.run(() => { window.wrote = []; }); await t.put(`<pro-stage size="1920x1080" rulers style="width:${w}px;height:${Math.round(w * 0.6)}px"></pro-stage>`); await t.wait(40); const all = await t.run(() => window.wrote.map(([s, end, r, font]) => [s, Math.max(r.width, r.height) - end, font.includes(getComputedStyle(document.documentElement).getPropertyValue('--pro-figures').split(',')[0].trim())])); assert.ok(all.length > 4); for (const [s, left, font] of all) { assert.ok(left >= 0, `${w}: ${s} by ${left}`); assert.ok(font, s); } }
});
test('the words of an empty stage lie in the picture, however small it is', async () => {
  await t.open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } });
  for (const [w, h] of [[207, 151], [358, 200]]) for (const more of ['empty="Drop a video here to begin"', 'busy="Reading A003_C012.mov"']) { await t.put(`<pro-stage ${more} style="width:${w}px;height:${h}px"></pro-stage>`); await t.wait(400); const s = await t.at('pro-stage', '.told span'), r = await rect(); assert.ok(s.w > 40 && s.l >= r.x && s.r <= r.x + r.w && s.t >= r.y - 1 && s.b <= r.y + r.h + 1, JSON.stringify([more, w, s, r])); }
  // In a picture that is smaller than a word it is as wide as the word, and breaks none.
  await t.put('<pro-stage empty="Drop a video or a picture here" style="width:150px;height:100px"></pro-stage>'); await t.wait(60); assert.ok((await rect()).w < 60); assert.ok(await t.run(() => { const s = document.querySelector('pro-stage').shadowRoot.querySelector('.told span'), r = document.createRange(), n = s.firstChild, i = n.data.indexOf('picture'); r.setStart(n, i); r.setEnd(n, i + 7); return r.getClientRects().length === 1; })); noErrors();
});
test('on a small picture the names of its areas go, and a tag wider than its box waits till that is chosen', async () => {
  await t.put(STAGE('<pro-box id="a" tag="Logo, from 0:42" x="40" y="40" w="6" h="10"></pro-box><pro-box id="b" tag="Title" x="60" y="60" w="30" h="20"></pro-box>', 'safe="title"')); const shown = (sel) => t.style(sel, '.tag', 'display'), name = () => t.style('pro-stage', '.shape span', 'display');
  assert.deepEqual([await shown('#a'), await shown('#b'), await name()], ['none', 'block', 'block']); await t.set('#a', { selected: true }); await t.wait(30); assert.equal(await shown('#a'), 'block'); assert.equal(await t.run(() => document.querySelector('pro-stage').shadowRoot.querySelector('.shape span').textContent), 'Title safe');
  await t.run(() => { document.querySelector('pro-stage').style.width = '320px'; }); await t.wait(40); assert.equal(await name(), 'none'); noErrors();
});
test('a guide on a picture has one light colour in every scheme', async () => {
  for (const scheme of ['graphite', 'paper']) { await t.put(`<div data-pro-scheme="${scheme}">${STAGE('', 'guides="x:30"')}</div>`); assert.equal(await t.run(() => getComputedStyle(document.querySelector('pro-stage').shadowRoot.querySelector('.g'), '::after').backgroundColor), 'rgb(255, 154, 213)'); }
});
test('the line of hints says what the tool of a stage does', async () => {
  await t.put(`${STAGE(A, 'tool="pen"')}<pro-hints></pro-hints>`); const says = () => t.run(() => document.querySelector('pro-hints').shadowRoot.querySelector('.in').textContent), p = await on(35, 35); await t.page.mouse.move(p.x, p.y); await t.page.mouse.move(p.x + 3, p.y); await t.wait(60); assert.equal(await says(), 'Drag Draws itEsc Puts the tool away');
  await t.set('pro-stage', { tool: 'pin' }); await t.page.mouse.move(p.x + 200, p.y + 60); await t.page.mouse.move(700, 500); await t.page.mouse.move(p.x, p.y); await t.wait(60); assert.match(await says(), /^Press Puts a pin/); await t.set('pro-stage', { tool: '' }); await t.page.mouse.move(700, 500); await t.page.mouse.move(p.x, p.y); await t.wait(60); assert.match(await says(), /Moves it/); noErrors();
});
test('under a finger a handle and a ruler are 44 across, and a handle with less room is not there', async () => {
  const f = await touched(); let sides = 0;
  for (const [w, h] of [[60, 60], [86, 140], [90, 60], [200, 60], [200, 100], [240, 200]]) {
    await t.put(`<pro-stage style="width:700px;height:420px"><pro-box id="a" label="A" ratio="free" x="30" y="30" w="${w / 6.44}" h="${h / 3.6225}" selected></pro-box></pro-stage>`);
    for (const k of ['n', 'e', 's', 'w']) {
      const p = await t.at('#a', `.${k}`); if (!p.w || !p.h) continue; sides += 1; const [dx, dy] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[k];
      // Taken at all four edges of its 44, it sizes the box.
      for (const [x, y] of [[-19, 0], [19, 0], [0, -19], [0, 19]]) { const was = await box(); await f.slide([[p.x + x, p.y + y]], [[p.x + x + dx * 30, p.y + y + dy * 30]]); const now = await box(); assert.ok(dx ? now.w > was.w : now.h > was.h, `${w} by ${h}, ${k} at ${x},${y}`); await t.set('#a', was); await t.wait(20); }
    }
  }
  assert.ok(sides >= 8, `${sides}`);
  await t.put(STAGE('', 'rulers')); const r = await t.at('pro-stage', '.rule.y'); for (const y of [2, 40]) { await f.slide([[r.x, r.t + y]], [[r.x, r.t + 160]]); assert.equal((await t.get('pro-stage', 'guides')).split(' ').length, 1); assert.match(await t.get('pro-stage', 'guides'), /^y:/); await t.set('pro-stage', { guides: '' }); await t.wait(20); } noErrors();
});
test('⌥ click puts the line between two pictures in the middle, and one that is off says why', async () => {
  await COMPARE('value="30"'); const p = await t.at('pro-compare', '.line'); await t.page.keyboard.down('Alt'); await t.page.mouse.click(p.x, p.y); await t.page.keyboard.up('Alt'); assert.equal(await t.get('pro-compare', 'value'), 50);
  await t.wait(500); await COMPARE('value="30" disabled why="Nothing to compare"'); const q = await t.at('pro-compare', '.line'); await t.dragBy(q, 60, 0); assert.equal(await t.get('pro-compare', 'value'), 30); assert.deepEqual(await t.said('refused'), [{ type: 'refused', why: 'Nothing to compare' }]); noErrors();
});
test('many tiles that come in view lay the page out a few times and not once each, and a long name is still cut in its middle', async () => {
  const look = await t.page.context().newCDPSession(t.page); await look.send('Performance.enable'); const laid = async () => (await look.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount').value;
  await t.put('<div id="w" style="width:900px"></div>'); await t.wait(80); const was = await laid();
  await t.run(() => { document.querySelector('#w').innerHTML = `<pro-tiles size="60">${Array.from({ length: 80 }, (_, i) => `<pro-tile value="${i}" label="${i % 20 ? `Take ${i}` : `Rooftop interview, camera ${i} left`}"></pro-tile>`).join('')}</pro-tiles>`; });
  await t.wait(200); const more = (await laid()) - was; assert.ok(more < 40, `laid out ${more} times`);
  const names = await t.run(() => [...document.querySelectorAll('pro-tile')].map((x) => x.shadowRoot.querySelector('.n').textContent)); assert.equal(names[1], 'Take 1'); assert.match(names[20], /….*left$/); noErrors(); await look.detach();
});
