// The rules that every element keeps, whatever it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onPage, near, dist } from './tools.mjs';
const t = onPage();
const KNOB = '<pro-knob id="k" label="Mix" value="50" default="20"></pro-knob>', TWO = `${KNOB}<pro-knob id="two" label="Tone" value="50"></pro-knob>`;
const eq = assert.deepEqual;

test('a drag ends when what is dragged leaves the page, and holds nothing else up', async () => {
  await t.put(TWO); await t.dragBy(await t.at('#k', '.dial'), 0, -30, { hold: true });
  await t.run(() => document.querySelector('#k').remove()); await t.page.mouse.move(300, 300); await t.page.mouse.up();
  assert.equal(await t.run(() => document.documentElement.hasAttribute('data-pro-dragging')), false);
  await t.dragBy(await t.at('#two', '.dial'), 0, -30); assert.ok(await t.get('#two', 'value') > 60);
});
test('switched off in the hand, it stops there and says so once', async () => {
  await t.put(KNOB); const at = await t.at('#k', '.dial'); await t.dragBy(at, 0, -30, { hold: true }); const v = await t.get('#k', 'value'); await t.set('#k', { disabled: true });
  await t.page.mouse.move(at.x, at.y - 90); await t.page.mouse.up(); assert.equal(await t.get('#k', 'value'), v); eq((await t.said('change')).map((c) => c.to), [v]); assert.equal(await t.get('#k', 'held'), false);
});
test('Escape gives back exactly what it was, also between two steps', async () => {
  await t.put(KNOB); await t.set('#k', { value: 50.4 }); await t.dragBy(await t.at('#k', '.dial'), 0, -40, { hold: true }); await t.key('Escape'); await t.page.mouse.up();
  assert.equal(await t.get('#k', 'value'), 50.4); eq(await t.said('change'), []); eq((await t.said('release')).map((r) => r.changed), [false]);
});
test('a second button in the middle of a drag puts it back', async () => {
  await t.put(KNOB); await t.dragBy(await t.at('#k', '.dial'), 0, -40, { hold: true }); await t.page.mouse.down({ button: 'right' }); await t.page.mouse.up({ button: 'right' }); await t.page.mouse.up(); assert.equal(await t.get('#k', 'value'), 50); eq(await t.said('change'), []);
});
test('a hand on it and off it are told as a pair, around the change', async () => {
  await t.put(KNOB); await t.dragBy(await t.at('#k', '.dial'), 0, -40); const o = await t.order(); assert.equal(o[0], 'grab'); eq(o.slice(-2), ['change', 'release']); assert.equal(o.filter((x) => x === 'grab').length, 1);
  await t.put(KNOB); await t.focus('#k'); await t.key('ArrowUp', 'ArrowUp', 'ArrowUp'); await t.wait(560); eq((await t.order()).filter((x) => x !== 'input'), ['grab', 'change', 'release']);
});
test('what the app sets under the hand waits until it lets go', async () => {
  await t.put(KNOB); const at = await t.at('#k', '.dial'); await t.page.mouse.move(at.x, at.y); await t.page.mouse.down(); await t.set('#k', { value: 90 }); assert.equal(await t.get('#k', 'value'), 50); await t.page.mouse.up(); assert.equal(await t.get('#k', 'value'), 90);
});
test('Shift lands on tenths of a step, by drag, keys and wheel, and never where there is nothing between', async () => {
  await t.put(KNOB); await t.focus('#k'); await t.key('Shift+ArrowUp'); near(await t.get('#k', 'value'), 50.1, 1e-9); for (let i = 0; i < 9; i += 1) await t.key('Shift+ArrowUp'); near(await t.get('#k', 'value'), 51, 1e-9);
  await t.put(KNOB.replace('id="k"', 'id="k" whole')); await t.focus('#k'); for (let i = 0; i < 9; i += 1) await t.key('Shift+ArrowUp'); assert.equal(await t.get('#k', 'value'), 50); await t.key('Shift+ArrowUp'); assert.equal(await t.get('#k', 'value'), 51);
});
test('a wheel turns what has the focus; sideways is the scroller\'s', async () => {
  await t.put(`<div id="s" style="width:300px;overflow:auto"><div style="width:900px">${KNOB}</div></div>`); const at = await t.at('#k', '.dial'); await t.page.mouse.move(at.x, at.y); await t.page.mouse.wheel(0, -120); assert.equal(await t.get('#k', 'value'), 50);
  await t.focus('#k'); await t.page.mouse.wheel(0, -120); await t.wait(40); assert.equal(await t.get('#k', 'value'), 54); await t.page.mouse.wheel(120, 0); await t.wait(120); assert.equal(await t.get('#k', 'value'), 54); assert.ok(await t.run(() => document.querySelector('#s').scrollLeft) > 50);
});
test('an arrow suits a long range', async () => { await t.put('<pro-knob id="k" min="0" max="10000" value="5000"></pro-knob>'); await t.focus('#k'); await t.key('ArrowUp'); assert.equal(await t.get('#k', 'value'), 5050); });
test('a key that a control uses goes no further, another one does', async () => {
  await t.put(KNOB); await t.run(() => { window.heard = []; addEventListener('keydown', (e) => window.heard.push(e.key)); }); await t.focus('#k'); await t.key('Delete', 'Home', 's'); eq(await t.run(() => window.heard), ['s']); assert.equal(await t.get('#k', 'value'), 0);
});
test('off with a reason it is reached, does nothing and says why', async () => {
  await t.put('<pro-knob id="k" label="Mix" value="50" disabled why="Bypass is on"></pro-knob>'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-knob#k'); await t.key('ArrowUp'); assert.equal(await t.get('#k', 'value'), 50);
  await t.click('#k', '.dial'); eq((await t.said('refused')).map((r) => r.why), ['Bypass is on']); assert.equal(await t.run(() => document.querySelector('#k').shadowRoot.querySelector('.dial').getAttribute('aria-description')), 'Bypass is on');
  await t.put('<pro-knob id="k" disabled></pro-knob>'); await t.key('Tab'); assert.notEqual(await t.focused(), 'pro-knob#k');
});
test('several things that differ are mixed until one value is set, and undo makes them so again', async () => {
  await t.put('<pro-knob id="k" label="Mix" value="50" mixed></pro-knob>'); await t.run(() => { window.h = new ui.ProUndoStack(); }); assert.equal(await t.get('#k', 'text'), 'Mixed'); await t.focus('#k'); await t.key('ArrowUp'); await t.wait(560);
  eq((await t.said('change')).map(({ from, to }) => ({ from, to })), [{ from: null, to: 51 }]); assert.equal(await t.get('#k', 'mixed'), false); await t.run(() => window.h.undo()); assert.equal(await t.get('#k', 'mixed'), true);
});

const lib = (fn, arg) => t.run(fn, arg);
test('numbers are written by what is printed, and read back', async () => {
  const out = await lib(() => { const { say } = ui; return [say(999.6, { step: 1, unit: 'Hz' }), say(-0.0001, { step: 0.01 }), say(0.0001, { step: 0.01, signed: true }), say(2.5, { step: 1 }), say(1200, { step: 1, unit: 'ms' }), say(440, { step: 1, unit: 'Hz' }), say(-3, { step: 0.1, unit: 'dB' })]; });
  eq(out, ['1.00 kHz', '0.00', '0.00', '2.5', '1.20 s', '440 Hz', '−3.0 dB']);
  eq(await lib(() => { const { read } = ui; return [read('1.2 s', { unit: 'ms' }), read('250 ms', { unit: 's' }), read('1.2k', { unit: 'Hz' }), read('1920/2', {}), read('2,5', {})]; }), [1200, 0.25, 1200, 960, 2.5]);
});
test('keys are spelled as the machine does, and act once', async () => {
  eq(await lib(() => [ui.spell('mod+shift+d', true), ui.spell('mod+shift+d', false), ui.spell('⌘D', false), ui.spell('delete, backspace', true), ui.spell('?', true)]), ['⇧⌘D', 'Ctrl+Shift+D', 'Ctrl+D', '⌦, ⌫', '?']);
  await t.put('<input id="i">'); await lib(() => { window.ran = []; const k = ui.pageKeys(); k.add({ keys: 'mod+d', run: () => window.ran.push('d') }); k.add({ keys: 's', run: () => window.ran.push('s') }); });
  await t.key('Control+d', 's', 'Shift+s'); await t.page.keyboard.down('s'); await t.page.keyboard.down('s'); await t.page.keyboard.up('s'); await t.focus('#i'); await t.key('s'); eq(await lib(() => window.ran), ['d', 's', 's']);
});
test('a tool is lent while its key is held, and stays after a tap', async () => {
  await lib(() => { window.on = []; ui.pageKeys().lend({ keys: 'h', on: () => window.on.push(1), off: () => window.on.push(0) }); }); await t.page.keyboard.down('h'); await t.wait(260); await t.page.keyboard.up('h'); eq(await lib(() => window.on), [1, 0]); await t.key('h'); eq(await lib(() => window.on), [1, 0, 1]); await t.key('h'); eq(await lib(() => window.on), [1, 0, 1, 0]);
});
test('a run of keys is told before anything else is done, and each is undone by itself', async () => {
  await t.put('<pro-bars id="b" label="Chance" values="0.5 0.5"></pro-bars>'); await t.run(() => { window.h = new ui.ProUndoStack(); });
  await t.run(() => { const el = document.querySelector('#b'); el.run([1], (from) => el.emit('change', { from, to: [2] })); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' })); window.open_ = Boolean(el._run); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' })); el.emit('change', { from: [2], to: [3] }); });
  assert.equal(await t.run(() => window.open_), true); eq((await t.said('change')).map((c) => c.from), [[1], [2]]);
  await t.run(() => { const el = document.querySelector('#b'), press = (key) => window.dispatchEvent(new KeyboardEvent('keydown', { key })); press('x'); el.emit('change', { from: [3], to: [4] }); press('y'); el.emit('change', { from: [4], to: [5] }); });
  assert.equal(await t.run(() => window.h.here), 3);
});
test('undo: what changes together is one step, and it goes to any step', async () => {
  await t.put(TWO); await lib(() => { window.h = new ui.ProUndoStack(); const [a, b] = document.querySelectorAll('pro-knob'); a.change(60); b.change(70); }); assert.equal(await lib(() => window.h.here), 1); await t.wait(20);
  await lib(() => document.querySelector('#k').change(30)); assert.equal(await lib(() => window.h.canUndo), 'Mix 60 to 30'); await lib(() => window.h.goTo(0)); eq(await lib(() => [...document.querySelectorAll('pro-knob')].map((k) => k.value)), [50, 50]); await lib(() => window.h.goTo(2)); eq(await lib(() => [...document.querySelectorAll('pro-knob')].map((k) => k.value)), [30, 70]);
  await lib(() => { document.querySelector('#k').remove(); }); assert.equal(await lib(() => window.h.undo()), true); assert.equal(await t.get('#two', 'value'), 50);
});

const open = (how = '{}') => lib(`(() => { const b = document.querySelector('#b'); window.f = ui.float(b, ${how}); window.f.el.innerHTML = '<div style="width:160px;height:120px"><input></div>'; window.f.show(b); })()`);
const BTN = (style) => `<div id="roll" style="position:fixed;inset:0;overflow:auto"><div style="height:2000px"><div id="b" tabindex="0" style="position:absolute;width:60px;height:24px;${style}"></div><input id="next" style="position:absolute;top:300px;left:300px"></div></div>`;
test('what opens stays inside the window, in every corner', async () => {
  for (const at of ['left:0;top:0', 'left:840px;top:0', 'left:0;top:670px', 'left:840px;top:670px']) { await t.put(BTN(at)); await open(); const r = await lib(() => { const x = window.f.el.getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom]; }); assert.ok(r[0] >= 8 && r[1] >= 8 && r[2] <= 892 && r[3] <= 692, `${at}: ${r}`); await lib(() => window.f.close()); }
});
test('it goes along when what it hangs on scrolls, and closes when that goes', async () => {
  await t.put(BTN('left:100px;top:200px')); await open(); const y = () => lib(() => window.f.el.getBoundingClientRect().top); const was = await y(); await lib(() => { document.querySelector('#roll').scrollTop = 50; }); await t.wait(60); near(await y(), was - 50, 1); await lib(() => document.querySelector('#roll').scrollTo(0, 900)); await t.wait(80); assert.equal(await lib(() => window.f.open), false);
});
test('Escape closes it and gives the focus back; Tab goes on; a press outside does its own work', async () => {
  await t.put(BTN('left:100px;top:200px')); await t.focus('#b'); await open(); await t.key('Escape'); assert.equal(await lib(() => window.f.open), false); assert.equal(await t.focused(), 'div#b');
  await lib(() => window.f.show(document.querySelector('#b'))); await t.key('Tab'); assert.equal(await t.focused(), 'input#next'); await lib(() => window.f.show(document.querySelector('#b'))); await t.click('#next'); assert.equal(await lib(() => window.f.open), false); assert.equal(await t.focused(), 'input#next');
});

const DROP = '<div id="a" tabindex="0" data-pro-drag="sound" data-pro-text="Kick" data-pro-value="kick.wav" style="position:absolute;left:20px;top:20px;width:80px;height:24px">Kick</div><div id="z" tabindex="0" style="position:absolute;left:300px;top:100px;width:200px;height:200px"></div><div id="no" style="position:absolute;left:600px;top:100px;width:100px;height:200px"></div>';
const zones = () => lib(() => { ui.carry(document.querySelector('#a')); ui.dropZone(document.querySelector('#z'), { accepts: 'sound file:audio/*', over: () => ({ text: 'Put here' }), place: (d) => ({ time: d.x }) }); ui.dropZone(document.querySelector('#no'), { accepts: 'sound', over: () => ({ refused: 'This one is locked' }) }); });
test('a thing is carried to a place that takes it, and what will happen is said first', async () => {
  await t.put(DROP); await zones(); await t.drag({ x: 60, y: 32 }, { x: 400, y: 200 }, { hold: true }); assert.equal(await lib(() => document.querySelector('#z').dataset.proDrop), 'over'); assert.equal(await lib(() => [...document.querySelectorAll('[popover]')].find((x) => x.matches(':popover-open')).innerText.trim()), 'Put here'); await t.page.mouse.up(); const [p] = await t.said('place'); eq([p.kind, p.items, p.time], ['sound', ['kick.wav'], 404]);
  await t.put(DROP); await zones(); await t.drag({ x: 60, y: 32 }, { x: 650, y: 200 }); eq(await t.said('place'), []); await t.drag({ x: 60, y: 32 }, { x: 400, y: 200 }, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await t.said('place'), []); assert.equal(await lib(() => document.querySelector('#a').style.opacity), '');
});
test('the same without dragging: copied here, pasted there', async () => { await t.put(DROP); await zones(); await t.focus('#a'); await t.key('Control+c'); await t.focus('#z'); await t.key('Control+v'); eq((await t.said('place')).map((p) => p.items), [['kick.wav']]); });
test('a file from the computer takes the same road', async () => {
  await t.put(DROP); await zones(); await lib(() => { const d = new DataTransfer(); d.items.add(new File(['x'], 'a.wav', { type: 'audio/wav' })); for (const type of ['dragenter', 'dragover', 'drop']) document.querySelector('#z').dispatchEvent(new DragEvent(type, { dataTransfer: d, bubbles: true, cancelable: true, clientX: 400, clientY: 200 })); }); eq((await t.said('place')).map((p) => p.kind), ['file:audio/wav']);
});

test('a frame is asked for only while it is seen', async () => {
  await t.put('<div id="x" style="width:20px;height:20px"></div>'); await lib(() => { window.n = 0; ui.onFrame(document.querySelector('#x'), () => { window.n += 1; }); }); await t.wait(150); assert.ok(await lib(() => window.n) > 3); await lib(() => { document.querySelector('#x').style.display = 'none'; }); await t.wait(80); const n = await lib(() => window.n); await t.wait(150); assert.ok(await lib(() => window.n) - n <= 1); await lib(() => { document.querySelector('#x').style.display = ''; }); await t.wait(150); assert.ok(await lib(() => window.n) - n > 3);
});
test('one loud moment is seen however far out a wave is drawn', async () => {
  assert.equal(await lib(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 40; const x = c.getContext('2d'), d = new Float32Array(48000); d[30000] = 1; ui.drawPeaks(x, ui.peaks(d), { w: 200, h: 40 }); const px = x.getImageData(121, 0, 7, 40).data; return [...Array(40).keys()].filter((y) => [...Array(7).keys()].some((i) => px[(y * 7 + i) * 4 + 3] > 60)).length > 34; }), true);
});
test('held at the edge, a drag goes on scrolling', async () => {
  await t.put('<div id="s" style="width:200px;height:200px;overflow:auto"><div style="height:2000px"></div></div>'); await lib(() => { window.e = ui.edgeScroll(document.querySelector('#s')); window.e.move(100, 100); }); await t.wait(60); await lib(() => window.e.move(100, 195)); await t.wait(400); assert.ok(await lib(() => document.querySelector('#s').scrollTop) > 60); await lib(() => window.e.stop());
});
test('a hand that is at the edge before the first frame scrolls too, and one that began there does not', async () => {
  await t.put('<div id="s" style="width:200px;height:200px;overflow:auto"><div style="height:2000px"></div></div>');
  const far = async (...ys) => { await lib((all) => { const s = document.querySelector('#s'); s.scrollTop = 0; window.e?.stop(); window.e = ui.edgeScroll(s, { axis: 'y' }); const { top } = s.getBoundingClientRect(); for (const y of all) window.e.move(100, top + y); }, ys); await t.wait(200); return lib(() => { window.e.stop(); return document.querySelector('#s').scrollTop; }); };
  assert.ok(await far(100, 230) > 20); assert.equal(await far(195, 198), 0);
});
test('away from an edge a drag asks for no frame', async () => {
  await t.put('<div id="s" style="width:200px;height:200px;overflow:auto"><div style="height:2000px"></div></div>');
  const asked = await lib(async () => {
    const was = window.requestAnimationFrame; let n = 0; window.requestAnimationFrame = (f) => { n += 1; return was(f); };
    const s = document.querySelector('#s'), { top } = s.getBoundingClientRect(), e = ui.edgeScroll(s, { axis: 'y' }), rest = () => new Promise((r) => setTimeout(r, 120));
    e.move(100, top + 100); await rest(); const clear = n; e.move(100, top + 195); await rest(); const near = n; e.move(100, top + 100); await rest(); const back = n; await rest(); e.stop(); window.requestAnimationFrame = was;
    return { clear, near: near > 2, still: n - back };
  });
  eq(asked, { clear: 0, near: true, still: 0 });
});
test('finds by words in any order', async () => { eq(await lib(() => ui.rank(['Cut low', 'Low cut', 'Compressor', 'Close'], 'lo cut').map((r) => r.item)), ['Low cut', 'Cut low']); eq(await lib(() => ui.rank(['Compressor'], 'cmp').map((r) => r.html)), ['<mark>C</mark>o<mark>mp</mark>ressor']); });
test('many things are one stop for Tab, and a neighbour takes the focus of what goes', async () => {
  await t.put('<div id="r"><button>One</button><button>Two</button><button>Three</button></div><button id="after">x</button>'); await lib(() => { const r = document.querySelector('#r'); window.r = ui.roving(r, { items: () => [...r.children] }); window.r.sync(); }); const now = () => lib(() => document.activeElement.textContent);
  await t.key('Tab', 'ArrowDown'); assert.equal(await now(), 'Two'); await t.key('t'); assert.equal(await now(), 'Three'); await t.key('Home', 'ArrowDown'); await lib(() => { document.activeElement.remove(); window.r.sync(); }); assert.equal(await now(), 'Three'); await t.key('Tab'); assert.equal(await now(), 'x');
});
test('every icon is drawn, and no two are the same', async () => {
  const all = await lib(() => ui.iconNames().map((n) => ui.icon(n))); assert.equal(new Set(all).size, all.length - 1); // `chevron` is `right`.
  await t.put(all.map((_, i) => `<i data-n="${i}" style="display:inline-block"></i>`).join(''));
  eq(await lib((svgs) => svgs.map((s, i) => { const el = document.querySelector(`[data-n="${i}"]`); el.innerHTML = s; const b = el.firstChild.getBBox(); return b.width + b.height > 2 && b.x >= -0.5 && b.y >= -0.5 && b.x + b.width <= 16.5 && b.y + b.height <= 16.5 ? null : ui.iconNames()[i]; }).filter(Boolean), all), []);
});

// Every ink on every ground it is used on, in both schemes.
test('every colour is read on every ground it stands on', () => {
  const css = readFileSync(new URL('../src/tokens.css', import.meta.url), 'utf8'), lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const part = (name) => { const a = css.indexOf(`[data-pro-scheme="${name}"] {`); return Object.fromEntries([...css.slice(a, css.indexOf('\n  }', a)).matchAll(/--pro-([\w-]+):\s*(#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]])); };
  const bad = [];
  for (const scheme of ['graphite', 'paper']) {
    const c = part(scheme), check = (ink, ground, least) => { const r = ratio(c[ink], c[ground]); if (r < least) bad.push(`${scheme} ${ink} on ${ground}: ${r.toFixed(2)}`); };
    for (const ground of ['ground', 'panel', 'raised', 'sunken']) { for (const ink of ['text', 'muted', 'accent', 'danger', 'warn', 'solo', 'mute', 'record', 'automation', 'note', 'guide']) check(ink, ground, 4.5); check('edge', ground, 3); }
    for (const of of ['accent', 'danger', 'warn', 'solo', 'mute', 'record', 'automation']) check(`on-${of}`, of, 4.5);
    for (let i = 1; i <= 8; i += 1) check('on-clip', `clip-${i}`, 4.5);
  }
  eq(bad, []);
});
test('an app that loads two parts has one of everything they share', async () => {
  await t.page.goto(t.page.url().replace('blank.html', 'bare.html'));
  assert.deepEqual(await t.page.evaluate(async ([at, dist]) => {
    const [n, k, c] = await Promise.all(['numbers', 'time', 'core'].map((p) => import(new URL(`${dist}parts/${p}.js`, at)))); document.querySelector('#at').innerHTML = '<pro-knob value="5"></pro-knob><pro-timeline></pro-timeline><pro-meter></pro-meter>'; const [knob, line, meter] = document.querySelector('#at').children;
    return [knob instanceof c.ValueElement, line instanceof k.ProTimeline, knob instanceof n.ProKnob, meter.shadowRoot === null, document.adoptedStyleSheets.length];
  }, [t.page.url(), dist]), [true, true, true, true, 1]);
});
test('nothing went wrong on the way', async () => { await t.put(TWO); eq(t.errors, []); });

// A hand is one thing for the whole library: what it lets go of, what it puts back, and how it is told.
const hands = {
  list: '<pro-list id="x" style="width:200px"><pro-line value="a">A</pro-line><pro-line value="b">B</pro-line><pro-line value="c">C</pro-line></pro-list>',
  tabs: '<pro-tabs id="x" value="a" order style="width:400px;height:90px"><div tab="a" data-label="One">1</div><div tab="b" data-label="Two">2</div><div tab="c" data-label="Three">3</div></pro-tabs>',
  chain: '<pro-chain id="x" moves label="C"><pro-device label="A" value="a"></pro-device><pro-device label="B" value="b"></pro-device><pro-device label="C" value="c"></pro-device></pro-chain>',
  mixer: '<pro-mixer id="x" style="height:400px"><pro-strip label="A" id="a"></pro-strip><pro-strip label="B" id="b"></pro-strip><pro-strip label="C" id="c"></pro-strip></pro-mixer>',
  bars: '<pro-bars id="x" values="1 .4 .7 .2" taken="3" style="width:300px"></pro-bars>',
  stage: '<pro-stage id="x" size="1920x1080" guides="y:50" style="height:300px;width:500px"></pro-stage>',
  line: '<pro-timeline id="x" length="20" zoom="20" head="136" style="height:200px"><pro-lane id="l" label="L" height="60"><pro-clip start="1" end="4"></pro-clip></pro-lane></pro-timeline>',
  keyboard: '<pro-keyboard id="x" low="36" high="60" style="width:600px"></pro-keyboard>',
  launch: '<pro-launch id="x" columns="3" editing style="width:400px"><pro-pad-button label="A" value="a"></pro-pad-button><pro-pad-button label="B" value="b"></pro-pad-button><pro-pad-button label="C" value="c"></pro-pad-button></pro-launch>',
  mod: '<pro-mod id="x" value="m" label="M"></pro-mod><pro-knob id="k" name="k" label="K" style="margin-left:200px"></pro-knob>',
  switch: '<pro-switch id="x" label="S"></pro-switch>',
};
const nth = (sel, part, n) => t.run(([s, p, i]) => { const el = document.querySelector(s), r = [...(p[0] === '>' ? el.querySelectorAll(p.slice(1)) : el.shadowRoot.querySelectorAll(p))].at(i).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, [sel, part, n]);

test('a tab under the pointer stays shut when a drag was put back', async () => {
  await t.put(hands.tabs); const [a, c] = [await nth('#x', '.tab', 0), await nth('#x', '.tab', 2)];
  await t.drag(a, c, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); await t.wait(30);
  assert.equal(await t.get('#x', 'value'), 'a');
  await t.click('#x', '.tab:nth-child(2)'); assert.equal(await t.get('#x', 'value'), 'b', 'the next press counts');
  await t.put('<pro-switch id="s" label="S"></pro-switch>'); const s = await t.at('#s', '[role=switch]');
  await t.drag(s, { x: s.x + 30, y: s.y }, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); assert.equal(await t.get('#s', 'on'), false);
  await t.focus('#s'); await t.key('Space'); assert.equal(await t.get('#s', 'on'), true);
});

test('every drag that changes something says grab before it and release after', async () => {
  const told = async (name, a, b) => { await t.run(() => { window.said = []; }); await t.drag(a, b, { hold: true }); await t.page.mouse.move(b.x, b.y, { steps: 3 }); await t.page.mouse.up(); await t.wait(30); const all = await t.order(), one = all.filter((k) => /^(grab|change|release)$/.test(k)); assert.deepEqual(one, ['grab', 'change', 'release'], `${name}: ${all}`); assert.equal((await t.said('release'))[0].changed, true, name); };
  const beside = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });
  await t.put(hands.list); await told('list', await nth('#x', '>pro-line', 0), beside(await nth('#x', '>pro-line', 2), 0, 8));
  await t.put(hands.tabs); await told('tabs', await nth('#x', '.tab', 0), beside(await nth('#x', '.tab', 2), 20, 0));
  await t.put(hands.chain); const grip = await t.run(() => { const r = document.querySelector('pro-device').shadowRoot.querySelector('.grip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await told('chain', grip, beside(await nth('#x', '>pro-device', 2), 30, 0));
  await t.put(hands.mixer); const top = await t.run(() => { const r = document.querySelector('pro-strip').shadowRoot.querySelector('.top').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await told('mixer', top, beside(await nth('#x', '>pro-strip', 2), 20, 0));
  await t.put(hands.bars); const end = await nth('#x', '.end', 0); await told('bars', end, beside(end, -90, 0));
  await t.put(hands.stage); const guide = await nth('#x', '.g', 0); await told('stage', guide, beside(guide, 0, 60));
  await t.put(hands.line); const size = await t.at('#l', '.size'); await told('lane', size, beside(size, 0, 30));
  await t.put(hands.keyboard); await t.run(() => { document.querySelector('#x').bands = [{ low: 40, high: 50 }]; }); await t.wait(40); const band = await nth('#x', '.end', 1); await told('keyboard', band, beside(band, 60, 0));
  await t.put(hands.launch); await told('launch', await nth('#x', '>pro-pad-button', 0), await nth('#x', '>pro-pad-button', 2));
  await t.put(hands.mod); await told('mod', await t.at('#x', '.plug'), await t.at('#k', '.dial'));
  await t.put(hands.switch); const s = await t.at('#x', '[role=switch]'); await told('switch', s, beside(s, 30, 0));
});

test('an option click puts back what a double click does', async () => {
  const both = async (name, html, at, get) => {
    const got = [];
    for (const how of ['double', 'option']) {
      await t.put(html); const p = await at(), was = await get();
      if (how === 'double') await t.page.mouse.dblclick(p.x, p.y); else { await t.page.keyboard.down('Alt'); await t.page.mouse.click(p.x, p.y); await t.page.keyboard.up('Alt'); }
      await t.wait(550); const now = await get(); assert.notDeepEqual(now, was, `${name}: ${how}`); got.push(now);
    }
    assert.deepEqual(got[1], got[0], name);
  };
  await both('compare', '<pro-compare id="x" value="20" default="50" style="width:400px;height:120px"></pro-compare>', () => t.at('#x', '.line'), () => t.get('#x', 'value'));
  await both('eq', '<pro-eq id="x" style="width:500px;height:200px"><pro-band freq="1000" gain="6" type="bell"></pro-band></pro-eq>', () => nth('#x', '[data-i]', 0), () => t.get('pro-band', 'gain'));
  for (const [grip, prop] of [['gain', 'gain'], ['fadeIn', 'fadeIn']]) await both(`wave ${grip}`, '<pro-wave id="x" length="8" start="0" end="7" fade-in="1" gain="-6" level-line style="width:500px;height:120px"></pro-wave>', () => nth('#x', `[data-grip=${grip}]`, 0), () => t.get('#x', prop));
  await both('lfo', '<pro-lfo id="x" label="L" rate="2" style="width:300px"></pro-lfo>', async () => { await t.set('#x', { phase: 90 }); await t.wait(40); const h = await t.at('#x', '.h'); await t.page.mouse.click(h.x, h.y); await t.wait(500); return h; }, () => t.get('#x', 'phase'));
  await both('lane', hands.line, () => t.at('#l', '.size'), () => t.get('#l', 'height'));
  await both('head', hands.line.replace('head="136"', 'head="200"'), async () => { const p = await nth('#x', '[data-grip=head]', 0); return p; }, () => t.get('#x', 'head'));
  await t.put('<pro-split id="x" size="50" style="width:600px;height:100px"><div slot="a"></div><div slot="b"></div></pro-split>'); await t.set('#x', { size: 30 }); await t.wait(40);
  await t.page.keyboard.down('Alt'); await t.click('#x', '.line'); await t.page.keyboard.up('Alt'); assert.equal(await t.get('#x', 'size'), 50);
});

// Undo, and the keys of the page.
const past = () => t.run(() => { window.h?.end(); window.h = new ui.ProUndoStack(); });

test('a change of a time is a step in its own words, and one whose name cannot be made is still a step', async () => {
  await t.put('<pro-time id="x" label="Position" value="10" max="100"></pro-time><pro-knob id="k" label="Mix" value="50"></pro-knob>'); await past();
  const box = await t.at('#x', '.box'); await t.dragBy(box, 60, 0); const now = await t.get('#x', 'value'); assert.ok(now > 10);
  assert.match(await t.run(() => h.canUndo), /^Position 00:10:00 to 00:1\d:\d\d$/);
  await t.run(() => h.undo()); assert.equal(await t.get('#x', 'value'), 10); await t.run(() => h.redo()); assert.equal(await t.get('#x', 'value'), now);
  await t.run(() => { const k = document.querySelector('#k'); let n = 0; k.format = (v) => { n += 1; if (window.bad) throw new Error('mine'); return String(v); }; }); await t.wait(30);
  await t.run(() => { window.bad = true; const k = document.querySelector('#k'); k.draw = () => {}; const was = Object.getOwnPropertyDescriptor(k, 'textContent'); k.change(60); window.bad = false; return was; });
  assert.equal(await t.run(() => h.canUndo), 'Mix'); assert.deepEqual(t.errors, []);
});

test('undo by its key takes back what the arrows did in a field, and what they did through a display', async () => {
  await t.put('<pro-field id="f" label="Count" value="3" max="50"></pro-field>'); await past();
  await t.focus('#f'); await t.key('ArrowUp', 'ArrowUp'); await t.wait(600); assert.equal(await t.get('#f', 'value'), 5);
  await t.key('Control+z'); assert.equal(await t.get('#f', 'value'), 3); await t.wait(30);
  assert.equal(await t.run(() => document.querySelector('#f').shadowRoot.querySelector('input').value), '3');
  await t.key('Control+Shift+z'); assert.equal(await t.get('#f', 'value'), 5);
  await t.key('ArrowUp', 'Control+z'); assert.equal(await t.get('#f', 'value'), 5, 'a run that is open is what is undone');
  await t.key('9'); await t.key('Control+z'); assert.equal(await t.get('#f', 'value'), 5, 'what is typed is the field\'s own');
  await t.focus('body'); await t.run(() => document.activeElement?.blur());
  await t.put('<pro-knob id="k" label="K" value="30"></pro-knob><pro-knob id="o" label="O" value="30"></pro-knob>'); await past();
  await t.run(() => { const k = document.querySelector('#k'); k.nudge(31); k.nudge(32); h.undo(); }); assert.equal(await t.get('#k', 'value'), 30, 'though the focus is elsewhere');
  await t.put('<pro-automation id="a" label="Level" points="0:-6 4:-12" min="-60" max="6" unit="dB" show-head style="width:400px"></pro-automation>'); await past(); await t.wait(60);
  if (await t.run(() => !document.querySelector('#a').shadowRoot.querySelector('.lane-head').hidden)) {
    const was = await t.get('#a', 'here'); await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.now').focus()); await t.key('ArrowUp'); await t.wait(30); assert.notEqual(await t.get('#a', 'here'), was); await t.key('Control+z'); assert.equal(await t.get('#a', 'here'), was);
  }
});

test('Enter on what it presses is not the page\'s as well', async () => {
  await t.put('<pro-check id="x" label="Loop"></pro-check><pro-knob id="k" label="K"></pro-knob><a id="a" href="#there">There</a>');
  await t.run(() => { window.ran = []; for (const keys of ['enter', 'space', 'mod+enter']) ui.pageKeys().add({ keys, label: keys, run: () => window.ran.push(keys) }); });
  await t.key('Tab'); await t.key('Enter'); assert.equal(await t.get('#x', 'on'), true); assert.deepEqual(await t.run(() => ran), []);
  await t.key('Space'); assert.equal(await t.get('#x', 'on'), false); assert.deepEqual(await t.run(() => ran), []);
  await t.key('Control+Enter'); assert.deepEqual(await t.run(() => ran), ['mod+enter']); assert.equal(await t.get('#x', 'on'), false);
  await t.focus('#a'); await t.key('Enter'); assert.deepEqual(await t.run(() => ran), ['mod+enter']);
  await t.focus('#k'); await t.key('Space'); assert.deepEqual(await t.run(() => ran), ['mod+enter', 'space']);
});

test('a history that is ended hears nothing, and its keys are free', async () => {
  await t.put('<pro-undo id="u"></pro-undo><pro-knob id="k" label="K" value="30"></pro-knob>'); const said = []; t.page.on('console', (m) => said.push(m.text()));
  await t.run(() => { window.a = new ui.ProUndoStack(); window.a.end(); window.b = new ui.ProUndoStack(); document.querySelector('#k').change(40); document.querySelector('#k').change(50); }); await t.wait(30);
  assert.deepEqual(await t.run(() => [a.done.length, b.done.length]), [0, 1]);
  await t.key('Control+z'); assert.equal(await t.get('#k', 'value'), 30); assert.deepEqual(said, []);
  await t.run(() => b.end()); assert.equal(await t.run(() => ui.ProUndoStack.last), null); await t.wait(30);
  assert.equal(await t.run(() => document.querySelector('#u').shadowRoot.querySelector('.redo').disabled), true, 'what shows it knows');
  await t.key('Control+Shift+z'); assert.equal(await t.get('#k', 'value'), 30);
});

test('the whole library and a part of it on one page share their keys and their undo, and say it once', async () => {
  const said = []; t.page.on('console', (m) => said.push(m.text())); const kept = t.page.url();
  const got = await t.page.evaluate(async ([at, dist]) => {
    const c = await import(new URL(`${dist}parts/core.js`, at)); await import(new URL(`${dist}parts/frame.js`, at));
    document.querySelector('#at').innerHTML = '<pro-knob value="5"></pro-knob><pro-undo></pro-undo>'; const h = new ui.ProUndoStack(); document.querySelector('pro-knob').change(9);
    return [c.ProUndoStack !== ui.ProUndoStack, c.ProUndoStack.last === h, c.pageKeys() === ui.pageKeys(), document.querySelector('pro-undo').history === h];
  }, [kept, dist]);
  assert.deepEqual(got, [true, true, true, true]); assert.equal(said.filter((m) => /twice/.test(m)).length, 1);
  await t.key('Control+z'); assert.equal(await t.get('pro-knob', 'value'), 5);
});

test('what was open on something that went closes once, and what opens next is all right', async () => {
  await t.put('<div id="box"><pro-select id="s" label="S"><option value="a">A</option><option value="b">B</option></pro-select></div><pro-menu id="m"><pro-button>More</pro-button><pro-item>One</pro-item></pro-menu><pro-select id="z" label="Z" value="a"><option value="a">A</option><option value="b">B</option></pro-select>');
  await t.click('#s', '.open'); await t.wait(30); assert.equal(await t.run(() => document.querySelector('#s').hasAttribute('open')), true);

  await t.run(() => document.querySelector('#box').remove()); await t.focus('#z'); await t.key('Enter'); await t.wait(30);
  assert.equal(await t.run(() => document.querySelector('#z').hasAttribute('open')), true); await t.key('ArrowDown', 'Enter'); await t.wait(30); assert.equal(await t.get('#z', 'value'), 'b');
  await t.page.mouse.click(700, 600); assert.deepEqual(t.errors, []);
});

// Whatever goes through a list by keys goes the same way.
test('the names of a knob, the marks in a heap, a menu and the palette are gone through by the same keys', async () => {
  const lit = (sel) => t.run((s) => { const r = document.querySelector(s).shadowRoot, el = r.activeElement?.matches('.line, [role=menuitem]') ? r.activeElement : r.querySelector('.at'); return el?.textContent.trim().split(/\s{2,}/)[0]; }, sel);
  const walk = async (say, first, last, letter) => {
    await t.key('End'); assert.match(await say(), last); await t.key('ArrowDown'); assert.match(await say(), first); await t.key('ArrowUp'); assert.match(await say(), last); await t.key('Home'); assert.match(await say(), first);
    await t.key('PageDown'); assert.match(await say(), last); await t.key('PageUp'); assert.match(await say(), first); if (letter) { await t.key(letter); assert.match(await say(), last); }
  };
  await t.put('<pro-knob id="k" label="Filter" choices="Low, Band, High" value="0"></pro-knob>'); await t.click('#k', '.typed'); await walk(() => lit('#k'), /^Low/, /^High/, 'h');
  await t.key('Enter'); eq([await t.get('#k', 'text'), await t.focused()], ['High', 'pro-knob#k']);
  await t.put(`<pro-timeline style="width:600px;height:200px" length="40">${['Chorus', 'Drop', 'Verse'].map((n, i) => `<pro-mark slot="marks" id="m${i}" time="${10 + i * 0.02}" label="${n}"></pro-mark>`).join('')}<pro-lane label="A"></pro-lane></pro-timeline>`); await t.wait(80);
  await t.run(() => { [...document.querySelectorAll('pro-mark')].find((m) => m.crowd).id = 'heap'; }); await t.click('#heap'); await walk(() => lit('#heap'), /^Chorus/, /^Verse/, 'v');
  await t.put('<pro-menu label="M" id="n"><pro-button slot="open" id="b">Open</pro-button><pro-item value="1">Cut</pro-item><pro-item>Copy</pro-item><pro-item>Paste</pro-item></pro-menu>'); await t.click('#b');
  await walk(() => t.run(() => document.activeElement.textContent), /^Cut/, /^Paste/, 'p');
  await t.put('<pro-palette id="p"><pro-item value="a">Add a lane</pro-item><pro-item value="b">Bounce</pro-item><pro-item value="z">Zoom in</pro-item></pro-palette>'); await t.run(() => document.querySelector('#p').show());
  await walk(() => t.run(() => document.querySelector('#p').shadowRoot.querySelector('.item[aria-selected=true]').textContent), /Add/, /Zoom/);
});

// A name cut in its middle says something at both ends.
test('a name that is cut keeps a beginning one can read, and its end begins with a word', async () => {
  const names = ['Camera, wide from the balcony', 'Rain on the roof, one way 02.wav', 'interview_kitchen_closeup_final', 'Donaudampfschifffahrt'];
  await t.put(`<div id="w">${names.map((n, i) => `<pro-line id="n${i}" value="${i}" middle>${n}</pro-line><pro-file id="f${i}" label="S" value="${n}"></pro-file>`).join('')}</div>`);
  let cut = 0;
  for (let w = 60; w < 260; w += 4) {
    const all = await t.run(async (n) => { document.querySelector('#w').style.width = `${n}px`; await new Promise((r) => setTimeout(r, 40)); return [...document.querySelectorAll('#w > *')].map(({ shadowRoot: r }) => r.querySelector('.n, .file')?.textContent); }, w);
    for (const [i, said] of all.entries()) {
      const name = names[Math.floor(i / 2)]; if (!said?.includes('…')) continue;
      const [head, tail] = said.split('…'), before = name.at(-tail.length - 1); cut += 1;
      assert.ok(name.startsWith(head) && name.endsWith(tail) && head.length > 1, `${w} ${said}`); if (/[ _,.]/.test(name.slice(-8))) assert.ok(/[\s_,.]/.test(before) || tail[0] === '.', `${w} ${said}`);
    }
  }
  assert.ok(cut > 8, String(cut));
});

// What an element names in `for` is looked for where it stands, and then further out.
test('what one element names of another is found in the page, in a component and from inside one', async () => {
  const html = `<pro-button id="b" data-pro-opens="d">Open</pro-button><pro-drawer id="d" label="Files">F</pro-drawer>
    <pro-button id="pk">Pick</pro-button><div style="position:absolute;left:500px;top:300px"><pro-picker id="p" for="pk" label="Sounds"><pro-item value="a">Kick</pro-item></pro-picker></div>
    <pro-row id="r" label="Name" for="t"><pro-text id="t" label="N"></pro-text></pro-row>
    <audio id="a"></audio><pro-scrub id="s" for="a" length="9"></pro-scrub><canvas id="cv" width="20" height="10"></canvas><pro-scopes id="sc" for="#cv"></pro-scopes>
    <div class="box"><pro-knob name="cut" label="Cut" value="5"></pro-knob></div><pro-map id="m" for=".box" kind="midi" on></pro-map>`;
  for (const where of ['page', 'component']) {
    await t.put('<div id="h"></div>');
    const got = await t.run(async ([h, w]) => {
      const root = w === 'page' ? document.querySelector('#h') : document.querySelector('#h').attachShadow({ mode: 'open' }), q = (s) => root.querySelector(s), frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      root.innerHTML = h; await frame(); const { b, out } = { b: q('#b'), out: {} };
      const inner = b.shadowRoot.querySelector('button'); inner.click(); await frame(); out.drawer = [q('#d').open, b.getAttribute('aria-expanded')]; inner.click(); await frame(); out.shut = q('#d').open;
      q('#p').show(); await frame(); const list = q('#p').shadowRoot.querySelector('.float'), r = q('#pk').getBoundingClientRect(), l = list.getBoundingClientRect(); out.picker = [list.matches(':popover-open'), l.left <= r.right && l.right >= r.left, Math.abs(l.top - r.bottom) < 8]; q('#p').close?.();
      q('#r').shadowRoot.querySelector('.label').click(); out.row = root.host ? root.activeElement?.id : document.activeElement.id;
      if (w === 'component') { q('#t').blur(); document.body.focus(); } out.map = q('#m').spots.map((x) => x.name); out.sources = [q('#s').media?.media === q('#a'), q('#sc').sample?.source === q('#cv')];
      return out;
    }, [html, where]);
    eq(got, { drawer: [true, 'true'], shut: false, picker: [true, true, true], row: 't', map: ['cut'], sources: [true, true] }, where);
  }
  // Of two alike, each is about its own.
  await t.put('<div class="h"></div><div class="h"></div>');
  eq(await t.run(async () => {
    const [a, b] = [...document.querySelectorAll('.h')].map((h) => { const r = h.attachShadow({ mode: 'open' }); r.innerHTML = '<pro-button id="pk">Pick</pro-button><pro-picker id="p" for="pk" label="S"><pro-item value="a">Kick</pro-item></pro-picker><pro-list id="l"><pro-line value="x">X</pro-line></pro-list><pro-stage id="s" for="l" style="width:200px;height:100px"><pro-box id="x" x="10" y="10" w="30" h="30"></pro-box></pro-stage>'; return (s) => r.querySelector(s); });
    await new Promise((r) => setTimeout(r, 60)); a('#pk').shadowRoot.querySelector('button').click(); b('#l').emit('choose', { value: 'x' }); await new Promise((r) => setTimeout(r, 60));
    const open = (q) => q('#p').shadowRoot.querySelector('.float').matches(':popover-open'); return [open(a), open(b), a('#x').selected, b('#x').selected];
  }), [true, false, false, true]);
  // A button deep in a component opens what stands in the page around it.
  await t.put('<div id="h"></div><pro-drawer id="d" label="Files">F</pro-drawer>');
  eq(await t.run(async () => { const r = document.querySelector('#h').attachShadow({ mode: 'open' }); r.innerHTML = '<pro-button data-pro-opens="d">Open</pro-button>'; await new Promise((x) => setTimeout(x, 40)); r.querySelector('pro-button').shadowRoot.querySelector('button').click(); return document.querySelector('#d').open; }), true);
});
test('what names another thing and leaves the page before it is drawn again throws nothing', async () => {
  await t.put('<pro-timeline id="cut" length="9"><pro-lane label="A"></pro-lane></pro-timeline><pro-ruler id="r" for="cut" length="9"></pro-ruler><pro-overview id="o" for="cut"></pro-overview><pro-zoom id="z" for="cut"></pro-zoom>');
  for (const id of ['r', 'o', 'z']) await t.run(async (i) => { const el = document.querySelector(`#${i}`); el.label = 'New'; el.touch(); el.remove(); await new Promise((r) => setTimeout(r, 60)); }, id);
  eq(t.errors, []);
});
test('an element whose stops are in it gives the focus to the first of them, and to none if one has it', async () => {
  await t.put('<pro-timeline id="tl" length="20" style="height:160px"><pro-lane label="A"><pro-clip id="c" label="One" start="1" end="5"></pro-clip></pro-lane></pro-timeline><pro-transport id="tr"></pro-transport><pro-keyboard id="k" label="Keys"></pro-keyboard><pro-split id="sp" style="height:80px"><div>a</div><div>b</div></pro-split><pro-group id="g" value="a"><pro-button value="a">A</pro-button><pro-button value="b">B</pro-button></pro-group><pro-keyboard id="off" label="Off" disabled></pro-keyboard>');
  const has = (id) => t.run((i) => { const el = document.getElementById(i); document.activeElement?.blur(); el.focus(); return el.matches(':focus-within'); }, id);
  for (const id of ['tl', 'tr', 'k', 'sp', 'g']) assert.ok(await has(id), `${id} has it`); assert.equal(await has('off'), false);
  await t.focus('#c'); await t.focus('#tl'); eq(await t.focused(), 'pro-clip#c'); eq(t.errors, []);
});
test('a key that works on what is in the hand waits until the hand lets go', async () => {
  await t.put('<div id="f" tabindex="0" style="width:60px;height:60px"></div>'); await t.run(() => { window.keys = []; document.querySelector('#f').addEventListener('keydown', (e) => window.keys.push(e.key)); window.ui.drag(document.querySelector('#f'), { start: () => {}, move: () => {}, end: () => {}, click: () => {} }); });
  const p = await t.at('#f'), keys = ['ArrowRight', 'Home', 'PageUp', 'Delete', 'Backspace', 'Enter', 'Tab']; await t.focus('#f'); await t.dragBy(p, 40, 0, { hold: true }); await t.key(...keys, 'a'); eq(await t.run(() => window.keys), ['a']); eq(await t.focused(), 'div#f');
  await t.page.mouse.up(); await t.run(() => { window.keys = []; }); await t.key(...keys); eq(await t.run(() => window.keys), keys); eq(t.errors, []);
});
