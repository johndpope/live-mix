// What is pressed, chosen and written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, near, alike } from './tools.mjs';
const t = onPage();
const eq = assert.deepEqual, is = assert.equal;

// Every event of these kinds from here on, with where it came from.
const hear = (...types) => t.run((all) => { window.told = []; for (const type of all) document.addEventListener(type, (e) => { const d = e.detail ?? {}; const plain = Object.fromEntries(Object.entries(d).filter(([, v]) => v === null || typeof v !== 'object' || Array.isArray(v)).map(([k, v]) => [k, v])); window.told.push({ type, on: e.composedPath()[0].id || e.composedPath()[0].localName, ...plain }); }, type === 'closed'); }, types);
const told = (type) => t.run((k) => window.told.filter((x) => !k || x.type === k), type);
const part = (sel, inside, fn = (el) => el.textContent) => t.run(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return (${fn})(el.shadowRoot.querySelector(${JSON.stringify(inside)}), el); })()`);
const attr = (sel, inside, name) => t.run(([s, i, n]) => document.querySelector(s).shadowRoot.querySelector(i).getAttribute(n), [sel, inside, name]);
const undo = () => t.run(() => { window.h = new ui.ProUndoStack(); });
const down = (p) => t.page.mouse.move(p.x, p.y).then(() => t.page.mouse.down());
const changes = async () => (await t.said('change')).map(({ from, to }) => [from, to]);

// Chromium alone: where a press gives no button the focus, as in Safari, the library gives it, and the browser draws a ring.
test('after a press on one of ours, what the page gives the focus to has a ring only where it had one after a button of its own', async () => {
  if (await t.run(() => navigator.vendor) !== 'Google Inc.') return;
  const ring = () => t.run(() => { document.querySelector('#w').focus(); return document.activeElement.id === 'w' && document.activeElement.matches(':focus-visible'); });
  for (const id of ['b', 'c', 's', 'own']) { await t.open(); await t.put('<pro-button id="b">Cut</pro-button><pro-check id="c" label="Loop"></pro-check><pro-segment id="s" value="a"><option value="a">A</option><option value="b">B</option></pro-segment><button id="own">Own</button><div id="w" tabindex="0">A word</div>'); await t.click(`#${id}`); is(await ring(), false, id); await t.click('#own'); await t.key('Tab'); is(await ring(), true, `${id}, by the keys`); }
});
test('a button that asks first needs a second press, in time and not at once', async () => {
  await t.put('<pro-button id="b" confirm="Delete all?">Delete</pro-button>'); await hear('press', 'click'); const w = (await t.at('#b')).w;
  await t.click('#b'); eq(await told(), []); is(await part('#b', '.c'), 'Delete all?'); is(await attr('#b', 'button', 'aria-label'), 'Delete all?'); assert.ok((await t.at('#b')).w >= w);
  await t.click('#b'); eq(await told('press'), []); await t.wait(320); await t.click('#b'); is((await told('press')).length, 1); is(await part('#b', '.c'), '');
  await t.click('#b'); await t.wait(3100); is(await part('#b', '.c'), ''); await t.click('#b'); is((await told('press')).length, 1);
  await t.key('Escape'); is(await part('#b', '.c'), '');
});
test('Enter held down asks and does not answer', async () => {
  await t.put('<pro-button id="b" confirm="Sure?">Delete</pro-button>'); await hear('press'); await t.focus('#b'); for (let i = 0; i < 12; i += 1) { await t.page.keyboard.down('Enter'); await t.wait(40); } await t.page.keyboard.up('Enter'); eq(await told(), []); await t.key('Enter'); is((await told()).length, 1);
});
test('a held button tells press and lift as a pair, however it ends', async () => {
  const HOLD = '<pro-button id="b" momentary>Talk</pro-button>'; await hear('press', 'lift');
  const pairs = async (n) => { eq((await told()).map((x) => x.type), Array(n).fill(['press', 'lift']).flat()); is(await t.get('#b', 'on'), false); };
  await t.put(HOLD); const p = await t.at('#b'); await down(p); is(await t.get('#b', 'on'), true); await t.page.mouse.move(p.x + 200, p.y + 200); await t.page.mouse.up(); await pairs(1);
  await down(p); await t.run(() => window.dispatchEvent(new Event('blur'))); await pairs(2); await t.page.mouse.up(); await pairs(2);
  await t.focus('#b'); await t.page.keyboard.down(' '); await t.page.keyboard.down(' '); await t.page.keyboard.up(' '); await pairs(3);
  await down(p); await t.key('Escape'); await t.page.mouse.up(); await pairs(4);
  await down(p); await t.set('#b', { disabled: true }); await t.page.mouse.up(); await pairs(5); await t.set('#b', { disabled: false }); await t.wait(20);
  await down(p); is(await t.run(() => { const b = document.querySelector('#b'); let n = 0; b.addEventListener('lift', () => { n += 1; }); b.remove(); return n; }), 1); await t.page.mouse.up();
});
test('a tap latches a held button, the next one lets go', async () => {
  await t.put('<pro-button id="b" momentary latch>Talk</pro-button>'); await hear('press', 'lift'); await t.click('#b'); is(await t.get('#b', 'on'), true); eq((await told()).map((x) => x.type), ['press']); await t.click('#b'); is(await t.get('#b', 'on'), false); eq((await told()).map((x) => x.type), ['press', 'lift']);
  const p = await t.at('#b'); await down(p); await t.wait(260); await t.page.mouse.up(); is(await t.get('#b', 'on'), false);
});
test('a toggle is one change, undo puts it back, and the app may say no or do it itself', async () => {
  await t.put('<pro-button id="b" toggle>Snap</pro-button>'); await undo(); await t.click('#b'); eq(await changes(), [[false, true]]); is(await attr('#b', 'button', 'aria-pressed'), 'true'); await t.run(() => window.h.undo()); is(await t.get('#b', 'on'), false);
  await t.run(() => { window.said = []; document.querySelector('#b').addEventListener('beforechange', (e) => e.preventDefault(), { once: true }); }); await t.click('#b'); is(await t.get('#b', 'on'), false); eq(await changes(), []);
  await t.put('<pro-button id="b" toggle controlled>Snap</pro-button>'); await hear('beforechange', 'press'); await t.click('#b'); is(await t.get('#b', 'on'), false); eq((await told()).map((x) => [x.type, x.from, x.to]), [['press', undefined, undefined], ['beforechange', false, true]]);
});
test('words for on and off, and busy, keep the button as wide as it was', async () => {
  await t.put('<pro-button id="b" toggle label-on="Recording" icon="mic" icon-on="record">Record</pro-button><pro-button id="c" icon="download">Bounce</pro-button><pro-button id="d">Bounce the mix</pro-button>'); const w = (await t.at('#b')).w; await t.click('#b'); near((await t.at('#b')).w, w, 0.01); is(await part('#b', '.b', (el) => getComputedStyle(el).visibility), 'visible'); is(await attr('#b', 'button', 'aria-label'), 'Record');
  await hear('press', 'click'); for (const b of ['#c', '#d']) { const was = (await t.at(b)).w; await t.set(b, { busy: true }); await t.wait(20); near((await t.at(b)).w, was, 0.01); await t.click(b); } eq(await told(), []); is(await attr('#c', 'button', 'aria-busy'), 'true');
});
test('what is on stays lit under the pointer', async () => {
  await t.put('<pro-button id="b" kind="quiet" toggle on>Loop</pro-button>'); await t.page.mouse.move(500, 500); const was = await t.style('#b', 'button', 'backgroundColor'); const p = await t.at('#b'); await t.page.mouse.move(p.x, p.y); is(await t.style('#b', 'button', 'backgroundColor'), was);
});
test('a level at every frame draws nothing else anew', async () => {
  await t.put('<pro-button id="b" level="0">Voice</pro-button>'); is(await t.run(async () => { const b = document.querySelector('#b'); let n = 0; const was = b.draw; b.draw = () => { n += 1; was.call(b); }; for (let i = 0; i < 60; i += 1) b.level = i / 60; await new Promise((r) => setTimeout(r, 30)); return n; }), 0); is(await part('#b', '.lvl', (el) => el.style.transform), 'scaleX(0.983)');
  await t.set('#b', { levelKind: 'reduction', level: -6 }); is(await part('#b', '.lvl', (el) => el.style.transform), 'scaleX(0.5)');
});
test('a word that it is done goes by itself, and a failure is said', async () => {
  await t.put('<pro-button id="b" icon="copy">Copy</pro-button><pro-button id="c" failed="The drive is full">Save</pro-button>'); await t.set('#b', { done: 'Copied' }); await t.wait(40); is(await part('#b', '.c'), 'Copied'); await t.wait(1600); is(await part('#b', '.c'), ''); is(await t.get('#b', 'done'), ''); is(await attr('#c', 'button', 'aria-description'), 'The drive is full');
});
test('off with a reason a button is reached and says why, without one it is passed', async () => {
  await t.put('<pro-button disabled>A</pro-button><pro-button id="b" disabled why="Choose a clip first">B</pro-button>'); await hear('press', 'click'); await t.key('Tab'); is(await t.focused(), 'pro-button#b'); await t.key('Enter'); eq((await t.said('refused')).map((r) => r.why), ['Choose a clip first']); eq(await told(), []);
});
test('in a narrow place an app brings the edges of a button nearer to its words', async () => {
  await t.put('<pro-button id="a">Cut</pro-button><div style="--pro-press-side: 4px"><pro-button id="b">Cut</pro-button><pro-button id="c" icon="play" label="Play"></pro-button></div>');
  near((await t.at('#b')).w, (await t.at('#a')).w - 8); near((await t.at('#c')).w, 24);
  await t.put('<pro-button id="a" kind="first">Send</pro-button><div style="--pro-press-side: 4px; --pro-first-side: 10px"><pro-button id="b" kind="first">Send</pro-button></div>'); near((await t.at('#b')).w, (await t.at('#a')).w - 12);
});
test('a button that is on has an edge under the pointer, and none where an app that fills it with no colour says so', async () => {
  await t.put('<pro-button id="a" kind="quiet" toggle on>Wide</pro-button><div style="--on: transparent; --pro-on-edge: transparent"><pro-button id="b" kind="quiet" toggle on>Wide</pro-button></div>');
  const edge = async (sel) => { const p = await t.at(sel); await t.page.mouse.move(p.x, p.y); return part(sel, 'button', (el) => getComputedStyle(el).getPropertyValue('--e').trim()); };
  assert.notEqual(await edge('#a'), 'transparent'); is(await edge('#b'), 'transparent');
});
test('its key presses a button, and is no part of its name', async () => {
  await t.put('<pro-button id="b" keys="mod+d">Duplicate</pro-button>'); await hear('press', 'click'); await t.key('Control+d'); eq((await told()).map((x) => x.type), ['press', 'click']); is(await part('#b', 'kbd'), 'Ctrl+D'); is(await attr('#b', 'button', 'aria-label'), 'Duplicate');
});
test('held a little longer, a button opens what is behind it, and what is picked becomes its sign', async () => {
  await t.put('<pro-button id="b" more icon="pen">Draw<pro-menu slot="more"><pro-item icon="line" value="line">Line</pro-item><pro-item icon="oval" value="oval">Oval</pro-item></pro-menu></pro-button>'); await hear('press', 'more');
  await t.click('#b'); eq((await told()).map((x) => x.type), ['press']); await down(await t.at('#b')); await t.wait(330); is(await t.get('pro-menu', 'open'), true); const o = await t.at('pro-item[value=oval]'); await t.page.mouse.move(o.x, o.y, { steps: 5 }); await t.page.mouse.up(); is(await t.get('pro-menu', 'open'), false); is(await t.get('#b', 'icon'), 'oval'); eq((await told()).map((x) => x.type), ['press', 'more']);
  await t.focus('#b'); await t.key('ArrowDown'); is(await t.get('pro-menu', 'open'), true);
});

const GROUP = '<pro-group id="g" joined one label="Fit"><pro-button toggle value="a" on>Fit</pro-button><pro-button id="m" toggle value="b">Fill</pro-button><pro-button toggle value="c">Stretch</pro-button></pro-group>';
test('a joined group is round only at its ends, and shows the focus whole', async () => {
  await t.put(GROUP); const r = (n) => t.run((i) => { const s = getComputedStyle(document.querySelectorAll('pro-group > *')[i].shadowRoot.querySelector('button')); return [s.borderTopLeftRadius, s.borderTopRightRadius]; }, n); eq([await r(0), await r(1), await r(2)], [['3px', '0px'], ['0px', '0px'], ['0px', '3px']]);
  await t.key('Tab', 'ArrowRight'); is(await t.focused(), 'pro-button#m'); is(await t.style('#m', 'button', 'outlineOffset'), '-2px'); const a = await t.at('pro-group > :first-child'), b = await t.at('#m'); near(b.l, a.r - 1, 0.1);
});
test('of a group of one, pressing B leaves A, and it is one change', async () => {
  await t.put(GROUP); await undo(); await t.click('#m'); eq(await changes(), [['a', 'b']]); is(await t.get('#g', 'value'), 'b'); await t.run(() => window.h.undo()); is(await t.get('#g', 'value'), 'a'); is(await t.run(() => window.h.here), 0);
  await t.run(() => window.h.redo()); await t.click('#m'); is(await t.get('#g', 'value'), ''); await t.set('#g', { needsOne: true }); await t.click('#m'); await t.click('#m'); is(await t.get('#g', 'value'), 'b');
});
test('a group of one is one stop for Tab', async () => { await t.put(`${GROUP}<input id="after">`); await t.key('Tab', 'Tab'); is(await t.focused(), 'input#after'); });

test('a switch is turned by its label, by a drag and by the app, and mixed becomes on', async () => {
  await t.put('<pro-switch id="s" label="Mirror" style="width:260px"></pro-switch>'); await undo(); await t.click('#s', '.name'); eq(await changes(), [[false, true]]); await t.dragBy(await t.at('#s', '.way'), -12, 0); eq(await changes(), [[false, true], [true, false]]); await t.dragBy(await t.at('#s', '.way'), -12, 0); is((await changes()).length, 2);
  await t.dragBy(await t.at('#s', '.way'), 14, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); is(await t.get('#s', 'on'), false); is((await changes()).length, 2);
  await t.set('#s', { mixed: true }); await t.wait(20); await t.click('#s', '[role=switch]'); eq((await changes()).at(-1), [null, true]); await t.run(() => window.h.undo()); is(await t.get('#s', 'mixed'), true);
});
test('a lamp is a row high and as wide, and busy says what it is doing', async () => {
  await t.put('<pro-switch id="s" bare label="Delay" look="lamp"></pro-switch>'); const p = await t.at('#s', '.lamp'); eq([p.w, p.h], [24, 24]); await t.set('#s', { busy: true }); await t.wait(20); is((await part('#s', '.word')).trim(), 'Turning on'); await t.click('#s', '[role=switch]'); is(await t.get('#s', 'on'), false);
});

const SEG = (more = '', opts = 'a:Fit b:Fill c:Stretch') => `<pro-segment id="s" label="Fit" ${more} style="width:320px">${opts.split(' ').map((o) => { const [v, w, x = ''] = o.split(':'); return `<option value="${v}" ${x}>${w}</option>`; }).join('')}</pro-segment>`;
test('a segment with nothing chosen is reached by keys', async () => { await t.put(SEG('value=""')); await t.key('Tab'); is(await t.focused(), 'pro-segment#s'); await t.key('ArrowRight'); is(await t.get('#s', 'value'), 'b'); await t.wait(560); eq(await changes(), [['', 'b']]); });
test('a slide over a segment tells each and changes once, and Escape puts it back', async () => {
  await t.put(SEG('value="a"')); const a = await t.at('#s', '.set button:nth-child(1)'), c = await t.at('#s', '.set button:nth-child(3)'); await t.drag(a, c, { hold: true, steps: 20 }); eq((await t.said('input')).map((x) => x.value), ['b', 'c']); await t.key('Escape'); await t.page.mouse.up(); is(await t.get('#s', 'value'), 'a'); eq(await changes(), []); await t.drag(a, c, { steps: 20 }); eq(await changes(), [['a', 'c']]);
});
test('many of a segment stand on at once, and a form sends each', async () => {
  await t.put(`<form>${SEG('value="c" many name="snap"')}</form>`); await t.click('#s', '.set button:nth-child(1)'); is(await t.get('#s', 'value'), 'a,c'); eq(await t.run(() => new FormData(document.querySelector('form')).getAll('snap')), ['a', 'c']); is(await attr('#s', '.set', 'role'), 'group'); is(await attr('#s', '.set button', 'aria-pressed'), 'true'); await t.focus('#s'); await t.key('Enter'); is(await t.get('#s', 'value'), 'c');
});
test('a choice that is off with a reason says it, and is never chosen', async () => {
  await t.put('<pro-segment id="s" label="Camera" value="a" style="width:320px"><option value="a">Wide</option><option value="b" disabled data-why="It is unplugged">Close</option><option value="c" disabled>No</option></pro-segment>'); await t.click('#s', '.set button:nth-child(2)'); is(await t.get('#s', 'value'), 'a'); eq((await t.said('refused')).map((x) => x.why), ['It is unplugged']); await t.focus('#s'); await t.key('ArrowRight'); is(await t.run(() => document.querySelector('#s').shadowRoot.activeElement.value), 'b'); is(await t.get('#s', 'value'), 'a'); is(await attr('#s', '.set button:nth-child(2)', 'aria-description'), 'It is unplugged');
});
test('the words of a segment give way all at once, and never half', async () => {
  await t.put('<pro-segment id="s" bare label="Wave" value="a" style="display:grid;width:300px"><option value="a" data-icon="sine">Sine</option><option value="b" data-icon="square">Square</option><option value="c" data-icon="triangle">Triangle</option></pro-segment>');
  const shown = () => t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('.w')].filter((w) => w.getClientRects().length).length); is(await shown(), 3); for (const w of [230, 200, 170, 120, 90]) { await t.run((px) => { document.querySelector('#s').style.width = `${px}px`; }, w); await t.wait(40); assert.ok([0, 3].includes(await shown())); assert.ok(await t.run(() => { const s = document.querySelector('#s').shadowRoot.querySelector('.set'); return s.scrollWidth <= s.clientWidth + 1; }), `${w} px`); } is(await shown(), 0);
  await t.put(SEG('value="a" bare', 'a:Everything b:Only_what_is_chosen')); await t.run(() => { document.querySelector('#s').style.width = '150px'; }); await t.wait(40); assert.ok(await t.run(() => { const s = document.querySelector('#s').shadowRoot.querySelector('.set'); return s.scrollWidth <= s.clientWidth + 1 && s.offsetHeight > 40; }));
});
test('with none allowed, a press on the chosen one leaves none', async () => { await t.put(SEG('value="b" none')); await t.click('#s', '.set button:nth-child(2)'); is(await t.get('#s', 'value'), ''); eq(await changes(), [['b', '']]); await t.click('#s', '.set button:nth-child(2)'); is(await t.get('#s', 'value'), 'b'); });

const FEW = '<pro-select id="s" label="Preset" value="b" steps show-count style="width:320px"><option value="a">Warm</option><option value="b">Even</option><option value="c">Glue</option></pro-select>';
const MANY = (n, more = '') => `<pro-select id="s" label="Font" value="v0" ${more} style="width:260px">${['Low cut', 'Lift', 'Air', ...Array.from({ length: n - 3 }, (_, i) => `Name ${i}`)].map((w, i) => `<option value="v${i}">${w}</option>`).join('')}</pro-select>`;
const lit = (sel) => t.run((s) => document.querySelector(s).shadowRoot.querySelector('.item.at .n')?.textContent ?? null, sel);
test('a value that no option has is shown as not available', async () => { await t.put(FEW.replace('value="b"', 'value="Ezra"')); is(await part('#s', '.shown'), 'Ezra, not available'); is(await t.style('#s', '.box', 'borderTopStyle'), 'dashed'); });
test('the arrows of a select go round, one change each', async () => {
  await t.put(FEW); await undo(); for (let i = 0; i < 5; i += 1) await t.click('#s', '.next'); eq((await changes()).map((c) => c[1]), ['c', 'a', 'b', 'c', 'a']); is(await part('#s', '.of'), '1 of 3'); await t.click('#s', '.prev'); is(await t.get('#s', 'value'), 'c'); await t.wait(30); await t.click('#s', '.next'); await t.wait(30); await t.run(() => window.h.undo()); is(await t.get('#s', 'value'), 'c'); await t.set('#s', { value: 'a' });
  await t.focus('#s'); await t.key('Alt+ArrowDown'); is(await t.get('#s', 'value'), 'b'); is(await t.run(() => document.querySelector('#s').hasAttribute('open')), false);
  const p = await t.at('#s', '.next'); await t.run(() => { window.said = []; }); await down(p); await t.wait(800); await t.page.mouse.up(); assert.ok((await changes()).length >= 3);
});
test('each line that is lit is told, and leaving without a choice too', async () => {
  await t.put(FEW); await hear('aim'); await t.focus('#s'); await t.key('ArrowDown'); is(await attr('#s', '.open', 'aria-expanded'), 'true'); await t.key('ArrowDown', 'ArrowDown', 'Escape'); eq((await told()).map((x) => x.value), ['c', 'a', null]); is(await t.get('#s', 'value'), 'b'); is(await attr('#s', '.open', 'aria-expanded'), 'false'); is(await t.focused(), 'pro-select#s');
});
test('a long list has a search, which finds words in any order', async () => {
  await t.put(MANY(14)); await t.click('#s', '.open'); await t.page.keyboard.type('cu lo'); is(await lit('#s'), 'Low cut'); await t.key('Enter'); is(await t.get('#s', 'value'), 'v0'); await t.click('#s', '.open'); await t.page.keyboard.type('zzz'); is(await part('#s', '.none'), 'Nothing by that name'); await t.key('Escape'); eq((await t.said('input')), []);
});
test('the head of a group stays while its lines go by', async () => {
  await t.put(`<pro-select id="s" label="P" value="g0" search="off" style="width:260px"><optgroup label="Voice" data-count="40">${Array.from({ length: 40 }, (_, i) => `<option value="g${i}">Voice ${i}</option>`).join('')}</optgroup></pro-select>`); await t.click('#s', '.open'); await t.run(() => { document.querySelector('#s').shadowRoot.querySelector('.list').scrollTop = 300; }); await t.wait(30); const l = await t.at('#s', '.list'), g = await t.at('#s', '.group'); near(g.t, l.t, 1);
  await t.key('End', 'Home'); const i = await t.at('#s', '.item.at'), h = await t.at('#s', '.group'); assert.ok(i.t >= h.b - 1, 'the lit line is not under the head'); is(await attr('#s', '.item', 'aria-setsize'), '40');
});
test('letters step a closed select, and an off line with a reason stays off', async () => {
  await t.put('<pro-select id="s" label="V" value="a"><option value="a">Anna</option><option value="b">Bram</option><option value="c" disabled data-why="Not paid for">Carla</option></pro-select>'); await t.focus('#s'); await t.key('b'); is(await t.get('#s', 'value'), 'b'); await t.key('ArrowDown', 'ArrowDown', 'Enter'); eq((await t.said('refused')).map((x) => x.why), ['Not paid for']); is(await t.get('#s', 'value'), 'b'); is(await t.run(() => document.querySelector('#s').hasAttribute('open')), true);
});
test('options that change while the list is open are drawn, with the same line lit', async () => {
  await t.put(FEW); await t.focus('#s'); await t.key('ArrowDown', 'ArrowDown'); is(await lit('#s'), 'Glue'); await t.run(() => document.querySelector('#s').insertAdjacentHTML('afterbegin', '<option value="z">New</option>')); await t.wait(30); is(await lit('#s'), 'Glue'); is(await t.run(() => document.querySelector('#s').shadowRoot.querySelectorAll('.item').length), 4);
});
test('a list of things to do keeps its words, and an edited preset is put back', async () => {
  await t.put('<pro-select id="s" label="Add" actions placeholder="Add an effect"><option value="d">Delay</option></pro-select><pro-select id="p" label="Preset" value="a" changed><option value="a">Warm</option></pro-select>'); await hear('pick', 'reset'); await t.focus('#s'); await t.key('Enter', 'ArrowDown', 'Enter'); eq((await told()).map((x) => [x.type, x.value]), [['pick', 'd']]); is(await part('#s', '.shown'), 'Add an effect'); eq(await changes(), []); await t.click('#p', '.dot2'); eq((await told('reset')).map((x) => x.value), ['a']); is(await attr('#p', '.open', 'aria-description'), 'Edited');
});

const MENU = `<div id="lane" style="position:absolute;left:300px;top:200px;width:200px;height:60px"></div><pro-menu id="m" opens-on=".clip"><pro-item value="split" keys="s">Split</pro-item><hr><hr><pro-item value="link" type="check" stays>Linked</pro-item><pro-item value="n" type="radio" on>Normal</pro-item><pro-item value="h" type="radio">Half</pro-item><hr><pro-item id="to" value="to">Move to<pro-item value="up">Titles</pro-item><pro-item value="cam">Camera</pro-item></pro-item><pro-item value="no" disabled why="It is locked">Replace</pro-item><pro-item value="gone" disabled>Gone</pro-item><pro-item value="del" confirm="For good?">Delete</pro-item></pro-menu>`;
const later = () => t.run(() => { document.querySelector('#lane').innerHTML = '<div id="c" class="clip" tabindex="0" style="width:120px;height:40px">Clip</div>'; });
const at = () => t.run(() => document.activeElement.getAttribute('value'));
test('what comes after the menu has it too, by a right click and by its key', async () => {
  await t.put(MENU); await later(); await hear('open', 'pick'); await t.run(() => document.addEventListener('pick', (e) => { window.opener_ = [e.detail.opener.id, e.detail.x, e.detail.y]; })); await t.page.mouse.click(320, 220, { button: 'right' }); is(await t.get('#m', 'open'), true); await t.wait(260); await t.click('pro-item[value=split]'); eq((await told('pick')).map((x) => x.value), ['split']); eq(await t.run(() => window.opener_), ['c', 320, 220]); is(await t.get('#m', 'open'), false);
  await t.focus('#c'); await t.key('Shift+F10'); is(await t.get('#m', 'open'), true); is(await at(), 'split'); await t.key('Escape'); is(await t.focused(), 'div#c'); is((await told('open')).length, 2);
});
test('the app may fill a menu before it opens, or say no', async () => {
  await t.put(MENU); await later(); await t.run(() => document.querySelector('#m').addEventListener('open', (e) => { if (window.no) e.preventDefault(); else e.detail.menu.insertAdjacentHTML('beforeend', `<pro-item value="new">Of ${e.detail.opener.id}</pro-item>`); })); await t.page.mouse.click(320, 220, { button: 'right' }); await t.key('End'); is(await at(), 'new'); await t.key('Escape'); await t.run(() => { window.no = true; }); await t.page.mouse.click(320, 220, { button: 'right' }); is(await t.get('#m', 'open'), false);
});
test('a line that is ticked or one of several says so, and may leave the menu open', async () => {
  await t.put(MENU); await later(); await hear('pick'); await t.focus('#c'); await t.key('Shift+F10', 'ArrowDown'); is(await at(), 'link'); await t.key(' '); is(await t.get('#m', 'open'), true); is(await t.run(() => document.querySelector('[value=link]').getAttribute('aria-checked')), 'true'); is(await t.run(() => document.querySelector('[value=link]').getAttribute('role')), 'menuitemcheckbox');
  is(await t.run(() => document.querySelector('[value=n]').getAttribute('role')), 'menuitemradio'); await t.key('ArrowDown', 'ArrowDown', 'Enter'); eq(await t.run(() => ['n', 'h'].map((v) => document.querySelector(`[value=${v}]`).on)), [false, true]); eq(await t.run(() => [...document.querySelectorAll('hr')].map((h) => h.hasAttribute('data-none'))), [false, true, false]);
});
test('a line that opens to more, by keys', async () => {
  await t.put(MENU); await later(); await hear('pick', 'click'); await t.focus('#c'); await t.key('Shift+F10', 'm'); is(await at(), 'to'); await t.key('ArrowRight'); is(await at(), 'up'); is(await t.run(() => document.querySelector('#to').getAttribute('aria-expanded')), 'true'); await t.key('ArrowLeft'); is(await at(), 'to'); await t.key('Enter', 'ArrowDown'); is(await at(), 'cam'); await t.key('Enter'); eq((await told('pick')).map((x) => x.value), ['cam']); is((await told('click')).length, 1); is(await t.get('#m', 'open'), false); is(await t.focused(), 'div#c');
});
test('the pointer may go aslant over other lines to what stands open', async () => {
  await t.put(MENU); await later(); await hear('pick'); await t.page.mouse.click(320, 220, { button: 'right' }); const to = await t.at('#to'); await t.page.mouse.move(to.l + 20, to.y - 2); await t.page.mouse.move(to.l + 24, to.y); await t.wait(260); is(await t.run(() => document.querySelector('#to').hasAttribute('open')), true);
  const cam = await t.at('[value=cam]'); await t.page.mouse.move(to.l + 60, to.b + 10, { steps: 3 }); await t.page.mouse.move(cam.l + 10, cam.y, { steps: 6 }); is(await t.run(() => document.querySelector('#to').hasAttribute('open')), true); await t.page.mouse.click(cam.l + 12, cam.y); eq((await told('pick')).map((x) => x.value), ['cam']);
  await t.page.mouse.click(320, 220, { button: 'right' }); await t.page.mouse.move(to.l + 20, to.y - 2); await t.page.mouse.move(to.l + 24, to.y); await t.wait(260); const n = await t.at('[value=n]'); await t.page.mouse.move(n.l + 40, n.y, { steps: 4 }); await t.wait(340); is(await t.run(() => document.querySelector('#to').hasAttribute('open')), false); is(await at(), 'n');
});
test('a line that is off says why under its name, and does nothing', async () => {
  await t.put(MENU); await later(); await hear('pick', 'click'); await t.focus('#c'); await t.key('Shift+F10', 'r'); is(await at(), 'no'); is(await part('[value=no]', '.detail'), 'It is locked'); await t.key('Enter'); eq((await t.said('refused')).map((x) => x.why), ['It is locked']); eq(await told(), []); is(await t.get('#m', 'open'), true); await t.key('ArrowDown'); is(await at(), 'del');
});
test('a line that asks first changes its words, and the second time does it', async () => {
  await t.put(MENU); await later(); await hear('pick'); await t.focus('#c'); await t.key('Shift+F10', 'End', 'Enter'); eq(await told(), []); is(await part('[value=del]', '.ask'), 'For good?'); await t.key('Home', 'End'); await t.wait(320); await t.key('Enter'); eq(await told(), []); await t.wait(320); await t.key('Enter'); eq((await told()).map((x) => x.value), ['del']);
});
test('the key of a line works without opening, on what has the focus', async () => {
  await t.put(MENU); await later(); await hear('pick', 'click'); await t.key('s'); eq(await told(), []); await t.focus('#c'); await t.key('s'); eq((await told()).map((x) => [x.type, x.value]), [['click', undefined], ['pick', 'split']]); is(await part('[value=split]', '.hint'), 'S');
});
test('a control in a row of a menu is reached and worked, and leaves it open', async () => {
  await t.put('<pro-menu id="m"><pro-button slot="open">More</pro-button><pro-item value="a">One</pro-item><div row><pro-slider bare label="Level" value="40" style="width:160px"></pro-slider></div><pro-item value="b">Two</pro-item></pro-menu>'); await t.focus('pro-button'); await t.key('ArrowDown', 'ArrowDown'); is(await t.focused(), 'pro-slider'); await t.key('ArrowRight'); is(await t.get('pro-slider', 'value'), 41); is(await t.get('#m', 'open'), true); await t.key('ArrowDown'); is(await at(), 'b');
});
test('a press on what opened a menu closes it', async () => { await t.put('<pro-menu id="m"><pro-button slot="open">More</pro-button><pro-item>One</pro-item></pro-menu>'); await t.click('pro-button'); is(await t.get('#m', 'open'), true); is(await attr('pro-button', 'button', 'aria-expanded'), 'true'); await t.wait(30); await t.click('pro-button'); is(await t.get('#m', 'open'), false); is(await attr('pro-button', 'button', 'aria-expanded'), 'false'); });

test('a tempo is tapped in, one change for the lot', async () => {
  await t.put('<pro-tap id="p" value="90"></pro-tap>'); await undo(); await t.run(() => { let now = 1000; performance.now = () => now; window.pass = (ms) => { now += ms; }; const p = document.querySelector('#p'); for (let i = 0; i < 6; i += 1) { p.tap(); window.pass(i === 2 ? 620 : 500); } }); near(await t.get('#p', 'value'), 120, 1); eq(await changes(), []); is(await t.run(() => document.querySelector('#p').shadowRoot.querySelectorAll('.pips .is').length), 6);
  await t.run(() => { window.pass(2500); const p = document.querySelector('#p'); p.tap(); window.pass(1000); p.tap(); }); is(await t.get('#p', 'value'), 60); eq(await changes(), [[90, 120]]); await t.wait(2100); eq(await changes(), [[90, 120], [120, 60]]);
});
test('a tap counts as it goes down, by hand and by key, and leaving ends it', async () => {
  await t.put('<pro-tap id="p" value="90" keys="t"></pro-tap><input id="i">'); const p = await t.at('#p'); await down(p); await t.wait(500); await t.page.mouse.up(); await down(p); await t.page.mouse.up(); near(await t.get('#p', 'value'), 116, 8); await t.focus('#i'); is((await changes()).length, 1); await t.run(() => document.activeElement.blur()); await t.key('t'); is(await t.run(() => document.querySelector('#p').shadowRoot.querySelectorAll('.pips .is').length), 1);
});
test('a jog springs back however it is let go, and is no change', async () => {
  await t.put('<pro-jog id="j" label="Shuttle"></pro-jog>'); const p = await t.at('#j', '.way'), rest = async (n) => { const o = await t.said('input', 'release', 'change'); is(o.at(-1).type, 'release'); is(o.at(-2).value, 0); is(o.filter((x) => x.type === 'release').length, n); is(o.filter((x) => x.type === 'change').length, 0); is(await t.get('#j', 'value'), 0); };
  await t.dragBy(p, 40, 0, { hold: true }); near(await t.get('#j', 'value'), 0.25, 0.01); await t.page.mouse.up(); await rest(1); await t.dragBy(p, -90, 0, { hold: true }); is(await t.get('#j', 'value'), -1); await t.key('Escape'); await t.page.mouse.up(); await rest(2);
  await t.dragBy(p, 40, 0, { hold: true }); await t.run(() => window.dispatchEvent(new Event('blur'))); await t.page.mouse.up(); await rest(3); await t.focus('#j'); await t.page.keyboard.down('ArrowRight'); is(await t.get('#j', 'value'), 0.25); is(await attr('#j', '.way', 'aria-valuetext'), 'Forward 0.25'); await t.page.keyboard.down('ArrowRight'); is(await t.get('#j', 'value'), 0.5); await t.page.keyboard.up('ArrowRight'); await rest(4);
});
test('a jog wheel tells each notch', async () => { await t.put('<pro-jog id="j" label="Nudge" look="wheel"></pro-jog>'); await hear('by'); await t.dragBy(await t.at('#j', '.way'), 48, 0, { steps: 12 }); is((await told()).reduce((n, x) => n + x.steps, 0), 4); assert.ok((await told())[1].speed > 0); await t.focus('#j'); await t.key('ArrowLeft'); is((await told()).at(-1).steps, -1); });

const typeIn = async (sel, text) => { await t.focus(sel); await t.page.keyboard.type(text); };
test('what is written is one change, by Enter or by leaving, and Escape drops it', async () => {
  await t.put('<pro-text id="x" label="Title" value="Take"></pro-text><input id="i">'); await undo(); await t.click('#x', '.in'); await t.key('End'); await t.page.keyboard.type(' 12'); is(await t.get('#x', 'value'), 'Take 12'); is((await t.said('input')).length, 3); await t.key('Enter'); await t.focus('#i'); eq(await changes(), [['Take', 'Take 12']]);
  await typeIn('#x', 'z'); await t.key('Escape'); is(await t.get('#x', 'value'), 'Take 12'); is(await part('#x', '.in', (el) => el.value), 'Take 12'); is((await changes()).length, 1); await typeIn('#x', '!'); await t.focus('#i'); is((await changes()).length, 2); eq((await t.said('grab', 'release')).map((x) => x.type), ['grab', 'release', 'grab', 'release', 'grab', 'release']);
  await t.run(() => window.h.undo()); is(await t.get('#x', 'value'), 'Take 12'); is((await changes()).length, 2);
});
test('a value from outside waits while someone writes', async () => {
  await t.put('<pro-text id="x" label="Title" value=""></pro-text><input id="i">'); await typeIn('#x', 'b'); await t.set('#x', { value: 'else' }); await t.wait(20); is(await part('#x', '.in', (el) => el.value), 'b'); await t.focus('#i'); is(await t.get('#x', 'value'), 'b'); await t.focus('#x'); await t.set('#x', { value: 'else' }); await t.wait(20); is(await part('#x', '.in', (el) => el.value), 'b'); await t.focus('#i'); is(await t.get('#x', 'value'), 'else'); is(await part('#x', '.in', (el) => el.value), 'else');
});
test('the Enter of what is being composed keeps nothing', async () => {
  await t.put('<pro-text id="x" label="Title" value=""></pro-text>'); await typeIn('#x', 'ka'); await part('#x', '.in', (el) => { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, composed: true, cancelable: true })); return 1; }); eq(await changes(), []); await t.key('Enter'); eq(await changes(), [['', 'ka']]);
});
test('many lines grow to the most and then scroll, and Enter is a new line', async () => {
  await t.put('<pro-text id="x" label="Notes" lines="2" most="4" value="One" style="width:300px"></pro-text>'); const h = async () => (await t.at('#x', '.in')).h, two = await h(); await t.click('#x', '.in'); await t.key('End', 'Enter'); await t.page.keyboard.type('b'); is(await h(), two); await t.key('Enter', 'c'); near(await h(), two + 16, 1); for (let i = 0; i < 6; i += 1) await t.key('Enter'); near(await h(), two + 32, 1); is(await part('#x', '.in', (el) => getComputedStyle(el).overflowY), 'auto'); eq(await changes(), []); await t.key('Control+Enter'); is((await changes()).length, 1);
});
test('a word after a sign opens a list, and Escape closes that before it drops the words', async () => {
  await t.put('<pro-text id="x" label="Note" lines="2" signs="@ /" value=""></pro-text>'); await t.run(() => { document.querySelector('#x').suggest = async (word, sign) => (sign === '@' ? ['@anna', '@andrew', '@bo'].filter((n) => n.startsWith(`@${word}`)) : []); }); await typeIn('#x', 'Ask @'); await t.wait(20); const open = () => attr('#x', '.in', 'aria-expanded'); is(await open(), 'true'); is(await attr('#x', '.in', 'role'), 'combobox'); assert.ok(await attr('#x', '.in', 'aria-activedescendant'));
  const l = await t.at('#x', '.pop'), f = await t.at('#x', '.in'); assert.ok(l.l > f.l + 20 && l.t >= f.t); await t.page.keyboard.type('an'); await t.wait(20); is(await part('#x', '.list', (el) => el.children.length), 2); await t.key('ArrowDown', 'Enter'); is(await t.get('#x', 'value'), 'Ask @andrew '); is(await open(), 'false'); eq(await changes(), []);
  await t.page.keyboard.type('and @b'); await t.wait(20); is(await open(), 'true'); await t.key('Escape'); is(await open(), 'false'); is(await t.get('#x', 'value'), 'Ask @andrew and @b'); await t.key('Escape'); is(await t.get('#x', 'value'), ''); eq(await changes(), []);
});
test('a form sends what is written, and holds back what is wrong', async () => {
  await t.put('<form id="f"><pro-text id="x" name="title" label="Title" needed></pro-text></form>'); is(await t.run(() => document.querySelector('#f').checkValidity()), false); is(await t.focused(), 'pro-text#x'); is(await part('#x', '.wrong-why'), 'Needed'); is(await attr('#x', '.in', 'aria-invalid'), 'true'); await t.page.keyboard.type('Take'); await t.wait(20); is(await t.run(() => document.querySelector('#f').checkValidity()), true); is(await t.run(() => new FormData(document.querySelector('#f')).get('title')), 'Take'); is(await part('#x', '.wrong-why', (el) => el.hidden), true); await t.run(() => document.querySelector('#f').reset()); is(await t.get('#x', 'value'), '');
});
test('one that is needed is not wrong where it was only passed by, or once its page has emptied it', async () => {
  const said = () => part('#x', '.wrong-why', (el) => !el.hidden && el.textContent);
  await t.put('<form id="f" onsubmit="return false"><pro-text id="x" label="Address" needed></pro-text></form><input id="i">');
  await t.focus('#x'); await t.focus('#i'); await t.wait(20); is(await said(), false);
  await typeIn('#x', 'a'); await t.key('Backspace'); await t.focus('#i'); await t.wait(20); is(await said(), 'Needed');
  await typeIn('#x', 'ada'); await t.focus('#i'); await t.wait(20); is(await said(), false);
  await t.set('#x', { value: '' }); await t.wait(20); is(await said(), false);
  // Sent by Enter, the caret is still in it, and an app that keeps the value empties it there.
  await typeIn('#x', 'ada'); await t.set('#x', { controlled: true }); await t.key('Enter'); await t.set('#x', { value: '' }); await t.wait(20); is(await part('#x', '.in', (el) => el.value), ''); is(await said(), false);
  is(await t.run(() => document.querySelector('#f').checkValidity()), false); is(await said(), 'Needed');
});
test('what is wrong is said once it was left, and too many letters are counted', async () => {
  await t.put('<pro-text id="x" label="Name" max="10"></pro-text><input id="i">'); await t.run(() => { document.querySelector('#x').check = (v) => (v.includes('/') ? 'No slashes in a name' : ''); }); await typeIn('#x', 'a/b'); await t.wait(20); is(await part('#x', '.wrong-why', (el) => el.hidden), true); await t.focus('#i'); await t.wait(20); is(await part('#x', '.wrong-why'), 'No slashes in a name'); is(await attr('#x', '.in', 'aria-describedby'), 'why'); await t.click('#x', '.in'); await t.key('End', 'Backspace', 'Backspace'); await t.wait(20); is(await part('#x', '.wrong-why', (el) => el.hidden), true); is(await part('#x', '.count', (el) => el.hidden), true); await t.page.keyboard.type('bcdefghijk'); await t.wait(20); is(await part('#x', '.count'), '11/10'); is(await part('#x', '.wrong-why'), '1 too many');
});
test('its figures are of one width where its page writes them so, and why it is wrong is read at the size of what is written, on as many lines as it takes', async () => {
  await t.put('<pro-text id="x" lines="2" value="0:00" style="width:200px;font-variant-numeric:tabular-nums"></pro-text>'); is(await part('#x', '.in', (el) => getComputedStyle(el).fontVariantNumeric), 'tabular-nums');
  await t.set('#x', { wrong: 'Line 2 is not a time and a title, so the chapters are as they were.' }); await t.wait(20);
  eq(await part('#x', '.wrong-why', (el, host) => [getComputedStyle(el).fontSize === getComputedStyle(host).fontSize, el.scrollWidth <= el.clientWidth, el.offsetHeight > 30]), [true, true, true]);
});
test('code is written in letters of one width with a space as wide, and why it is wrong in those of the page', async () => {
  const wide = () => part('#x', '.in', (el) => { const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(el).font; return ['iiii', 'wwww'].map((words) => Math.round(c.measureText(words).width)); });
  await t.put('<pro-text id="x" lines="3" value="a { b: c }" style="word-spacing:3px"></pro-text>'); const [i, w] = await wide(); is(i < w, true);
  await t.set('#x', { code: true, wrong: 'A bracket is missing.' }); await t.wait(20); const [one, other] = await wide(); is(one, other);
  is(await part('#x', '.in', (el) => getComputedStyle(el).wordSpacing), '0px');
  is(await part('#x', '.wrong-why', (el, host) => getComputedStyle(el).fontFamily === getComputedStyle(host).fontFamily), true);
});
test('Enter sends a question, and the button stops the answer', async () => {
  await t.put('<pro-text id="x" label="Ask" bare enter="send"></pro-text>'); await hear('send', 'stop', 'change', 'click'); await typeIn('#x', 'Make'); await t.key('Shift+Enter'); await t.page.keyboard.type('it'); await t.key('Enter'); eq(await told(), [{ type: 'send', on: 'x', value: 'Make\nit' }]); is(await t.get('#x', 'value'), ''); await t.key('Enter'); is((await told()).length, 1); is(await attr('#x', '.go', 'aria-label'), 'Send');
  await t.set('#x', { busy: true }); await t.wait(20); is(await attr('#x', '.go', 'aria-label'), 'Stop'); await t.click('#x', '.go'); is((await told('stop')).length, 1); await t.set('#x', { busy: false }); await t.run(() => document.querySelector('#x').addEventListener('send', (e) => e.preventDefault())); await t.focus('#x'); await t.page.keyboard.type('Keep me'); await t.click('#x', '.go'); is(await t.get('#x', 'value'), 'Keep me'); is((await told('change')).length, 0);
});
test('a secret is shown on request, and a link is copied', async () => {
  await t.open({ permissions: ['clipboard-read', 'clipboard-write'] }); await t.put('<pro-text id="x" label="Key" secret value="abc"></pro-text><pro-text id="y" label="Link" readonly copy value="https://a.b"></pro-text>'); is(await attr('#x', '.in', 'type'), 'password'); await t.click('#x', '.eye'); is(await attr('#x', '.in', 'type'), 'text'); is(await attr('#x', '.eye', 'aria-pressed'), 'true');
  await t.click('#y', '.copy'); await t.wait(30); is(await part('#y', '.copy'), 'Copied'); is(await t.run(() => navigator.clipboard.readText()), 'https://a.b'); await t.wait(1550); is(await part('#y', '.copy'), ''); await t.click('#y', '.in'); is(await part('#y', '.in', (el) => el.selectionEnd - el.selectionStart), 11); await t.page.keyboard.type('z'); is(await t.get('#y', 'value'), 'https://a.b');
});
const FIND = '<pro-search id="s" for="l" keys="mod+f"></pro-search><div id="l"><button>Low cut</button><button>High cut</button><button data-keywords="rumble">Cut the lows</button><button hidden>Cut hidden</button><pro-group label="More"><pro-button>Reverb</pro-button></pro-group></div>';
const shownIn = () => t.run(() => [...document.querySelectorAll('#l button, #l pro-button')].filter((b) => !b.hidden).map((b) => b.textContent));
test('a search hides what does not match, in any order, and counts the rest', async () => {
  await t.put(FIND); await hear('search', 'change'); await t.key('Control+f'); is(await t.focused(), 'pro-search#s'); await t.page.keyboard.type('cut lo'); await t.wait(20); eq(await shownIn(), ['Low cut', 'Cut the lows']); is(await part('#s', '.count'), '2/4'); is(await t.run(() => document.querySelector('#l').hasAttribute('searching') && document.querySelector('pro-group').hidden), true); is((await told('search')).at(-1).words, 'cut lo');
  await t.run(() => document.querySelector('#l').insertAdjacentHTML('beforeend', '<button>Lower cut</button><button>Echo</button>')); await t.wait(20); eq(await shownIn(), ['Low cut', 'Cut the lows', 'Lower cut']); await t.key('Escape'); is((await shownIn()).length, 6); is(await t.focused(), 'pro-search#s'); is(await t.run(() => document.querySelector('#l').hasAttribute('searching')), false); await t.key('Escape'); is(await t.focused(), 'body'); eq(await told('change'), []);
});
test('a search goes into what it found, and its × is a full target', async () => {
  await t.put(FIND); await t.run(() => { window.hit = []; for (const b of document.querySelectorAll('#l button')) b.onclick = () => window.hit.push(b.textContent); }); await typeIn('#s', 'rumble'); await t.key('Enter'); eq(await t.run(() => window.hit), ['Cut the lows']); await t.key('ArrowDown'); is(await t.run(() => document.activeElement.textContent), 'Cut the lows'); const x = await t.at('#s', '.clear'); near(x.w, 24); near(x.h, 24); await t.click('#s', '.clear'); is(await t.get('#s', 'value'), ''); is((await shownIn()).length, 4); is(await t.focused(), 'pro-search#s'); is(await attr('#s', '.in', 'role'), 'searchbox');
});

test('a tick for several that differ becomes on, and undo makes them differ again', async () => {
  await t.put('<form id="f"><pro-check id="k" name="all" value="yes" mixed note="Two minutes">All of these</pro-check></form>'); await undo(); is(await attr('#k', 'button', 'aria-checked'), 'mixed'); is(await attr('#k', 'button', 'aria-description'), 'Two minutes'); const form = () => t.run(() => new FormData(document.querySelector('#f')).get('all')); is(await form(), null);
  const p = await t.at('#k'); await t.page.mouse.click(p.r - 6, p.t + 8); is(await attr('#k', 'button', 'aria-checked'), 'true'); is(await form(), 'yes'); eq(await changes(), [[null, true]]); await t.run(() => window.h.undo()); is(await t.get('#k', 'mixed'), true); await t.focus('#k'); await t.key(' ', ' '); is(await t.get('#k', 'on'), false); is((await changes()).length, 3);
  await t.set('#k', { disabled: true, why: 'It is locked' }); await t.wait(20); await t.click('#k'); is(await t.get('#k', 'on'), false); eq((await t.said('refused')).map((x) => x.why), ['It is locked']); is(await part('#k', '.note'), 'It is locked');
});
const OPTIONS = '<input id="i"><form id="f"><pro-options id="o" label="Where" name="where" value="a"><pro-option value="a" note="Slow">Here</pro-option><pro-option value="b">Cloud</pro-option><pro-option value="c" disabled why="No team">Team</pro-option><pro-option value="d" disabled>Gone</pro-option></pro-options></form>';
const opt = () => t.run(() => document.activeElement.value ?? '');
test('the arrows go among options and choose nothing, Space does', async () => {
  await t.put(OPTIONS); await undo(); await t.focus('#i'); await t.key('Tab'); is(await opt(), 'a'); await t.key('ArrowDown'); is(await opt(), 'b'); is(await t.get('#o', 'value'), 'a'); eq(await changes(), []); await t.key(' '); is(await t.get('#o', 'value'), 'b'); await t.key(' '); eq(await changes(), [['a', 'b']]); is(await t.run(() => new FormData(document.querySelector('#f')).get('where')), 'b');
  await t.key('ArrowDown', 'ArrowDown'); is(await opt(), 'c'); await t.key('Enter'); is(await t.get('#o', 'value'), 'b'); eq((await t.said('refused')).map((x) => x.why), ['No team']); await t.key('h'); is(await opt(), 'a'); await t.key('Shift+Tab', 'Tab'); is(await opt(), 'a'); await t.run(() => window.h.undo()); is(await t.get('#o', 'value'), 'a'); await t.click('pro-option[value=b]'); is((await changes()).length, 2);
  eq(await t.run(() => [...document.querySelectorAll('pro-option')].map((o) => [o.getAttribute('role'), o.getAttribute('aria-checked')])), [['radio', 'false'], ['radio', 'true'], ['radio', 'false'], ['radio', 'false']]);
});
test('with follow the arrows choose, one change for a run of them', async () => {
  await t.put(OPTIONS.replace('value="a">', 'value="a" arrows-choose>').replace(' disabled why="No team"', '')); await t.focus('pro-option'); await t.key('ArrowDown', 'ArrowDown'); is(await t.get('#o', 'value'), 'c'); eq(await changes(), []); await t.wait(550); eq(await changes(), [['a', 'c']]); await t.run(() => document.querySelector('#o').addEventListener('beforechange', (e) => e.preventDefault())); await t.click('pro-option'); is(await t.get('#o', 'value'), 'c');
});
const CHIPS = '<pro-group id="g" wrap label="Filters"><pro-chip id="c1" toggle removable value="one" count="12">Used</pro-chip><pro-chip id="c2" toggle removable>Missing</pro-chip><pro-chip id="c3">A very long name of an interview that is cut take 12.mov</pro-chip></pro-group>';
test('a chip turns on by its name, and its × only asks to take it away', async () => {
  await t.put(CHIPS); await hear('remove', 'change', 'click'); await t.click('#c1', '.main'); is(await attr('#c1', '.main', 'aria-pressed'), 'true'); eq((await told()).map((x) => x.type), ['change', 'click']); const x = await t.at('#c1', '.x'); assert.ok(x.w + 4 >= 24 && x.h >= 24); await t.click('#c1', '.x'); eq((await told()).slice(2), [{ type: 'remove', on: 'c1', value: 'one' }]); is(await t.get('#c1', 'on'), true); is(await attr('#c1', '.main', 'aria-label'), 'Used, 12'); is(await attr('#c1', '.x', 'aria-label'), 'Remove Used');
  assert.ok((await t.at('#c3')).w <= 200); assert.match(await part('#c3', '.n'), /^A very.*…12\.mov$|^A very.*….*12\.mov$/); is(await attr('#c3', '.n', 'data-pro-tip'), 'A very long name of an interview that is cut take 12.mov'); await t.click('#c3'); is((await told('click')).length, 2);
});
test('chips are one stop, and what follows one that goes has the focus', async () => {
  await t.put(`<input id="i">${CHIPS}<input id="e">`); await t.run(() => document.addEventListener('remove', (e) => e.target.remove())); await t.focus('#i'); await t.key('Tab'); is(await t.focused(), 'pro-chip#c1'); await t.key('Tab'); is(await t.focused(), 'input#e'); await t.key('Shift+Tab'); is(await t.focused(), 'pro-chip#c1'); await t.key('ArrowRight'); is(await t.focused(), 'pro-chip#c2'); await t.key('Delete'); await t.wait(30); is(await t.focused(), 'pro-chip#c3'); await t.key('Delete'); is(await t.run(() => document.querySelectorAll('pro-chip').length), 2);
});
test('what is proposed is kept by Enter and dropped by Delete', async () => {
  await t.put('<pro-chip id="p" proposed value="cut">Cut the pause</pro-chip>'); await hear('keep', 'drop-it', 'change'); await t.focus('#p'); await t.key('Enter', 'Delete'); eq((await told()).map((x) => [x.type, x.value]), [['keep', 'cut'], ['drop-it', 'cut']]); await t.click('#p', '.keep'); await t.click('#p', '.x'); is((await told()).length, 4); await t.click('#p', '.main'); is((await told()).length, 4);
});
test('a chip that was cut has its whole name again when what it stands in grows', async () => {
  const says = () => t.run(() => document.querySelector('#p').shadowRoot.querySelector('.n').textContent);
  await t.put('<div id="r" style="display:flex;width:400px"><pro-chip id="p" inline>Interview.screenstudio</pro-chip></div>'); is(await says(), 'Interview.screenstudio');
  await t.run(() => { document.querySelector('#r').style.width = '100px'; }); await t.wait(60); assert.match(await says(), /…/);
  await t.run(() => { document.querySelector('#r').style.width = '400px'; }); await t.wait(60); is(await says(), 'Interview.screenstudio');
});
test('a chip in a line of text makes the line no taller, and one can be carried', async () => {
  await t.put('<p style="font:14px/21px sans-serif;width:400px;margin:0">Take out <pro-chip id="p" inline icon="camera" data-pro-drag="clip" value="7">Take 2</pro-chip> now</p><div id="z" style="width:200px;height:80px"></div>'); near(await t.run(() => document.querySelector('p').offsetHeight), 21); await t.run(() => ui.dropZone(document.querySelector('#z'), { accepts: 'clip' })); await hear('place', 'click'); await t.drag(await t.at('#p'), await t.at('#z')); const o = await told(); eq(o.map((x) => [x.type, x.kind, x.items]), [['place', 'clip', ['7']]]);
});

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const tiles = (n, more = '', each = '') => `<pro-tiles id="t" label="Looks" size="100" ${more}>${Array.from({ length: n }, (_, i) => `<pro-tile value="v${i}" label="Look ${i}" picture="${PIXEL}" ${each}></pro-tile>`).join('')}</pro-tiles>`;
const tile = () => t.run(() => document.activeElement.value ?? '');
test('the arrows go by row among tiles, however many stand beside each other', async () => {
  for (const [wide, row] of [[340, 3], [560, 5]]) {
    await t.put(`<input id="i"><div style="width:${wide}px">${tiles(11)}</div>`); is(await t.get('#t', 'columns'), row); await t.focus('#i'); await t.key('Tab', 'ArrowDown'); is(await tile(), `v${row}`); await t.key('ArrowRight', 'ArrowDown'); is(await tile(), `v${2 * row + 1 > 10 ? 10 : 2 * row + 1}`); await t.key('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp'); assert.ok(Number((await tile()).slice(1)) < row); await t.key('Home', 'ArrowUp'); is(await tile(), 'v0'); await t.key('End', 'ArrowDown'); is(await tile(), 'v10'); eq(await changes(), []);
  }
  await t.key('Tab'); assert.notEqual(await t.focused(), 'pro-tile');
});
test('a press or Space chooses a tile, twice or Enter uses it, once', async () => {
  await t.put(tiles(5, 'value="v0"')); await undo(); await hear('use'); await t.click('pro-tile[value=v1]'); is(await t.get('#t', 'value'), 'v1'); is(await t.run(() => document.querySelector('pro-tile[value=v1]').getAttribute('aria-selected')), 'true'); eq(await told(), []); await t.double('pro-tile[value=v2]'); eq((await told()).map((x) => x.value), ['v2']); eq(await changes(), [['v0', 'v1'], ['v1', 'v2']]);
  await t.wait(20); await t.key('ArrowRight'); is(await t.get('#t', 'value'), 'v2'); await t.key(' '); is(await t.get('#t', 'value'), 'v3'); await t.key('Enter'); eq((await told()).map((x) => x.value), ['v2', 'v3']); await t.run(() => window.h.undo()); is(await t.get('#t', 'value'), 'v2');
});
test('several tiles are chosen with ⌘, ⇧ and ⌘A, and a tile that is off says why', async () => {
  await t.put(tiles(6, 'many value="v0"').replace('value="v4"', 'value="v4" disabled why="Needs a team"')); const click = async (v, ...keys) => { for (const k of keys) await t.page.keyboard.down(k); await t.click(`pro-tile[value=${v}]`); for (const k of keys) await t.page.keyboard.up(k); };
  await click('v2', 'Control'); is(await t.get('#t', 'value'), 'v0,v2'); await click('v0', 'Control'); is(await t.get('#t', 'value'), 'v2'); await click('v5', 'Shift'); is(await t.get('#t', 'value'), 'v2,v3,v5'); await click('v1'); is(await t.get('#t', 'value'), 'v1'); await t.key('Control+a'); eq(await t.get('#t', 'chosen'), ['v0', 'v1', 'v2', 'v3', 'v5']); await click('v4'); eq((await t.said('refused')).map((x) => x.why), ['Needs a team']); is(await part('pro-tile[value=v4]', '.off'), 'Needs a team');
});
test('one tile plays at a time, a while after the pointer came', async () => {
  await t.put(tiles(3, '', 'video="none.webm"')); const plays = () => t.run(() => [...document.querySelectorAll('[playing]')].map((x) => x.value)); const a = await t.at('pro-tile[value=v0]'), b = await t.at('pro-tile[value=v1]'); await t.page.mouse.move(a.x, a.y); await t.wait(60); eq(await plays(), []); await t.wait(220); eq(await plays(), ['v0']); is(await part('pro-tile[value=v0]', 'video', (el) => el.muted), true); await t.focus('pro-tile[value=v2]'); await t.wait(260); eq(await plays(), ['v2']); await t.page.mouse.move(b.x, b.y); await t.wait(260); eq(await plays(), ['v1']); await t.page.mouse.move(2, 690); eq(await plays(), []); is(await t.run(() => document.querySelector('pro-tile[value=v1]').shadowRoot.querySelector('video')), null);
  await t.page.emulateMedia({ reducedMotion: 'reduce' }); await t.page.mouse.move(a.x, a.y); await t.wait(260); eq(await plays(), []); await t.page.mouse.down(); await t.page.mouse.up(); eq(await plays(), ['v0']);
});
test('of many tiles only the pictures near the view are asked for', async () => {
  await t.put(`<div style="height:300px;overflow:auto">${tiles(500)}</div>`); await t.wait(200); const n = await t.run(() => [...document.querySelectorAll('pro-tile')].filter((x) => x.shadowRoot.querySelector('.shot > img')).length); assert.ok(n > 10 && n < 120, `${n}`); await t.focus('pro-tile'); await t.key('End'); await t.wait(200); is(await part('pro-tile[value=v499]', 'img', (el) => Boolean(el)), true); is(await tile(), 'v499');
});
test('tiles that are coming are as large as those that are there', async () => {
  await t.put(tiles(1, 'busy')); const [a, b] = await t.run(() => { const el = document.querySelector('#t'); return [document.querySelector('pro-tile'), el.shadowRoot.querySelector('.bone')].map((x) => { const r = x.getBoundingClientRect(); return [r.width, r.height]; }); }); near(a[0], b[0]); near(a[1], b[1]); await t.put('<pro-tiles id="t"></pro-tiles>'); is(await part('#t', '.empty', (el) => el.hidden), false);
});
test('a search goes over tiles too, and says when there is nothing', async () => {
  await t.put(`<pro-search id="s" for="t"></pro-search>${tiles(12)}`); await typeIn('#s', '11'); await t.wait(30); eq(await t.run(() => document.querySelector('#t').shown.map((x) => x.value)), ['v11']); await t.key('ArrowDown'); is(await tile(), 'v11'); await typeIn('#s', 'zz'); await t.wait(30); is(await part('#t', '.none', (el) => el.hidden), false); is(await part('#s', '.count'), '0/12');
});
test('a tile is carried with its picture, a star is no press, and the size is set', async () => {
  await t.put(`<div style="width:500px">${tiles(4, 'stars show-size value="v0"', 'data-pro-drag="look"')}</div><div id="z" style="width:300px;height:60px"></div>`); await t.run(() => ui.dropZone(document.querySelector('#z'), { accepts: 'look' })); await hear('place', 'star', 'change', 'size', 'input'); const a = await t.at('pro-tile[value=v0]'), z = await t.at('#z'); await t.drag(a, z, { hold: true }); is(await t.run(() => Boolean([...document.querySelectorAll('div[popover] img')].length)), true); await t.page.mouse.up(); eq((await told()).map((x) => [x.type, x.items]), [['place', ['v0']]]);
  await t.click('pro-tile[value=v0]', '.star'); eq((await told('star')).map((x) => [x.value, x.on]), [['v0', true]]); is(await t.get('pro-tile[value=v0]', 'value'), 'v0'); eq((await changes()).map((x) => JSON.stringify(x)), ['[{"star":false},{"star":true}]']); await t.run(() => { window.told = []; }); const w = await t.at('#t', 'pro-slider'); await t.run(() => document.querySelector('#t').shadowRoot.querySelector('pro-slider').focus()); await t.key('End'); is(await t.get('#t', 'size'), 240); is(await t.get('#t', 'columns'), 2); eq((await told('size')).map((x) => x.value), [240]); is((await told('input')).length + (await told('change')).length, 0); assert.ok(w.w > 0);
});

const typeColour = async (text) => { await t.focus('#c pro-text, #c'); await t.run(() => { const f = document.querySelector('#c').field; f.field.focus(); f.field.select(); }); await t.page.keyboard.type(text); await t.key('Enter'); await t.wait(20); };
test('a colour is read however it is written, and what is none says so', async () => {
  await t.put('<form id="f"><pro-colour id="c" label="Ink" name="ink" value="#112233"></pro-colour></form>'); await undo(); const v = () => t.get('#c', 'value');
  for (const [said, is_] of [['#abc', '#aabbcc'], ['teal', '#008080'], ['aabb01', '#aabb01'], ['rgb(1, 2, 3)', '#010203'], ['hsl(120 100% 50%)', '#00ff00'], ['Red', '#ff0000']]) { await typeColour(said); is(await v(), is_); }
  is((await changes()).length, 6); await typeColour('zzz'); is(await v(), '#ff0000'); is(await part('#c', 'pro-text', (el) => el.shadowRoot.querySelector('.wrong-why').textContent), '“zzz” is no colour'); is((await changes()).length, 6); is(await t.run(() => new FormData(document.querySelector('#f')).get('ink')), '#ff0000'); is((await t.said('input')).length, 6); await t.run(() => window.h.undo()); is(await v(), '#00ff00');
});
const openColour = async () => { await t.click('#c', '.open'); await t.wait(30); };
test('going over the square is one change, and Escape puts back exactly what was', async () => {
  await t.put('<pro-colour id="c" label="Ink" value="#3366cc"></pro-colour>'); await openColour(); is(await attr('#c', '.open', 'aria-expanded'), 'true'); const s = await t.at('#c', '.square'); await t.drag({ x: s.l + 20, y: s.t + 20 }, { x: s.x, y: s.y }, { hold: true }); assert.ok((await t.said('input')).length > 4); await t.key('Escape'); await t.page.mouse.up(); is(await t.get('#c', 'value'), '#3366cc'); eq(await changes(), []); is(await t.get('#c', 'open') ?? true, true); is(await attr('#c', '.open', 'aria-expanded'), 'true');
  await t.drag({ x: s.l + 20, y: s.t + 20 }, { x: s.r + 40, y: s.y }); is((await changes()).length, 1); is((await changes())[0][0], '#3366cc'); is(await t.run(() => Math.round(document.querySelector('#c').c.s)), 100); await t.key('Escape'); is(await attr('#c', '.open', 'aria-expanded'), 'false'); is((await changes()).length, 1);
});
test('the hue is kept through black and grey', async () => {
  await t.put('<pro-colour id="c" label="Ink" value="#3366cc"></pro-colour>'); const h = () => t.run(() => Math.round(document.querySelector('#c').c.h)); is(await h(), 220); await openColour(); const s = await t.at('#c', '.square'); await t.drag({ x: s.x, y: s.y }, { x: s.x, y: s.b + 30 }); is(await t.get('#c', 'value'), '#000000'); await t.drag({ x: s.r - 20, y: s.b - 1 }, { x: s.r - 20, y: s.y }); is(await h(), 220); await t.set('#c', { value: '#808080' }); await t.wait(20); is(await h(), 220); is(await part('#c', '.hue', (el) => el.getAttribute('aria-valuenow')), '220');
});
test('the square and its strips go by keys, a run is one change', async () => {
  await t.put('<pro-colour id="c" label="Ink" value="#406080" alpha></pro-colour>'); await openColour(); const n = (k) => part('#c', `[data-k=${k}]`, (el) => Number(el.getAttribute('aria-valuenow'))), was = await n('s'); await t.key('ArrowRight', 'ArrowRight'); near(await n('s'), was + 2, 0.11); await t.key('Shift+ArrowRight'); near(await n('s'), was + 2.1, 0.11); const l = await n('l'); await t.key('PageUp'); near(await n('l'), l + 10, 0.11); is(await t.run(() => document.querySelector('#c').shadowRoot.activeElement.getAttribute('aria-label')), 'Lightness'); eq(await changes(), []); await t.wait(550); is((await changes()).length, 1);
  await part('#c', '.strip.alpha', (el) => { el.focus(); return 1; }); await t.key('PageDown', 'PageDown'); is(await attr('#c', '.strip.alpha', 'aria-valuetext'), '80%'); assert.match(await t.get('#c', 'value'), /^#[\da-f]{6}cc$/); await t.key('Escape'); is((await changes()).length, 2);
});
test('three numbers change a colour, as HSL or RGB', async () => {
  await t.put('<pro-colour id="c" label="Ink" value="#ff0000"></pro-colour>'); await openColour(); if (await part('#c', '.as') === 'HSL') await t.click('#c', '.as'); is(await part('#c', '.nums', (el) => [...el.querySelectorAll('pro-field')].map((f) => f.value).join()), '255,0,0'); await part('#c', '.nums pro-field:nth-child(2)', (el) => { el.change(128); return 1; }); is(await t.get('#c', 'value'), '#ff8000'); eq(await changes(), [['#ff0000', '#ff8000']]); await t.click('#c', '.as'); await t.wait(20); is(await part('#c', '.nums', (el) => [...el.querySelectorAll('pro-field')].map((f) => f.value).join()), '30,100,50');
});
test('the eight colours of a lane go by the arrows and say their name', async () => {
  await t.put('<input id="i"><pro-colour id="c" label="Colour" palette none value="1"></pro-colour><input id="e">'); await undo(); const on = () => part('#c', '.set', (el) => el.querySelector('[aria-checked=true]').getAttribute('aria-label')); is(await on(), 'Teal'); await t.focus('#i'); await t.key('Tab', 'ArrowRight', 'ArrowRight'); is(await t.get('#c', 'value'), '3'); is(await on(), 'Ochre'); eq(await changes(), []); await t.key('Tab'); is(await t.focused(), 'input#e'); eq(await changes(), [['1', '3']]); await t.run(() => window.h.undo()); is(await on(), 'Teal'); await t.click('#c', '[aria-label="As the lane"]'); is(await t.get('#c', 'value'), '');
});
test('white reads on every colour of a clip, in both schemes', async () => {
  for (const scheme of ['graphite', 'paper']) { const all = await t.run((s) => { document.documentElement.dataset.proScheme = s; const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim(), light = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).reduce((n, x, i) => n + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), 0), far = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05); return Array.from({ length: 8 }, (_, i) => far(v(`--pro-clip-${i + 1}`), v('--pro-on-clip'))); }, scheme); assert.ok(Math.min(...all) >= 4.5, `${scheme} ${all}`); }
});
test('a colour says how it reads on another, offers named ones and keeps the last eight', async () => {
  await t.put('<pro-colour id="c" label="Words" value="#8a9a92" against="#fff" kept names="Ink:#101820, Sky:rgb(90, 160, 220)"></pro-colour>'); is(await part('#c', '.apart'), '2.9 to 1, hard to read'); await t.set('#c', { value: '#1a3a32' }); await t.wait(20); is(await part('#c', '.apart'), '12.3 to 1'); await openColour(); await t.click('#c', '[aria-label=Sky]'); is(await t.get('#c', 'value'), '#5aa0dc'); eq(await changes(), [['#1a3a32', '#5aa0dc']]); for (let i = 1; i < 10; i += 1) await typeColour(`#00000${i}`); await openColour(); eq(await part('#c', '.kept .set', (el) => [...el.children].map((b) => b.dataset.v)), [9, 8, 7, 6, 5, 4, 3, 2].map((i) => `#00000${i}`));
});
test('a colour of the app is typed by its name too, and says by which name it was given', async () => {
  await t.put('<pro-colour id="c" label="Words" value="#8a9a92" names="Ink:#101820, Sky:#5aa0dc"></pro-colour>'); const told = () => t.run(() => window.given), field = () => part('#c', 'pro-text', (el) => el.value);
  await t.run(() => { window.given = []; document.querySelector('#c').addEventListener('input', (e) => window.given.push([e.detail.value, e.detail.called])); });
  await typeColour('sky'); eq(await told(), [['#5aa0dc', 'Sky']]); is(await field(), 'Sky'); await typeColour('#5aa0dc'); eq(await told(), [['#5aa0dc', 'Sky'], ['#5aa0dc', '']]); is(await field(), '#5aa0dc');
  await openColour(); await t.click('#c', '[aria-label=Ink]'); eq((await told()).at(-1), ['#101820', 'Ink']); is(await field(), 'Ink'); await t.key('Escape'); await openColour(); await t.click('#c', '.hue'); eq((await told()).at(-1)[1], '');
});
test('of the swatches in a group one is on, and they are one stop', async () => {
  await t.put('<pro-group id="g" one needs-one label="Ink"><pro-swatch id="s1" value="#f00" label="Red" on></pro-swatch><pro-swatch id="s2" value="#0f0" label="Green"></pro-swatch></pro-group><input id="e">'); await t.click('#s2'); eq(await changes(), [['#f00', '#0f0']]); is(await t.get('#s1', 'on'), false); await t.click('#s2'); is(await t.get('#s2', 'on'), true); await t.key('ArrowLeft'); is(await t.focused(), 'pro-swatch#s1'); await t.key('Tab'); is(await t.focused(), 'input#e'); is(await attr('#s2', 'button', 'aria-label'), 'Green');
});

// `n` lines in three groups; every tenth name comes again with a number.
const picker = async (n, more = '') => { await t.put(`<pro-picker id="k" label="Preset" ${more}><pro-button id="o" slot="open">Presets</pro-button></pro-picker><div id="z" style="position:absolute;left:600px;top:20px;width:200px;height:90px"></div>`); await t.run((all) => { const N = ['Warm bass', 'Low cut', 'Reverb', 'Reverse swell', 'Glass', 'Tape stop', 'Dust', 'Night pad', 'Choir', 'Vinyl']; document.querySelector('#k').items = Array.from({ length: all }, (_, i) => ({ value: `v${i}`, label: `${N[i % 10]}${i > 9 ? ` ${i}` : ''}`, group: ['Mine', 'Factory', 'Team'][Math.floor(i / all * 3)], note: 'Bass', disabled: i === 5, why: i === 5 ? 'Needs Tape' : '' })); }, n); await t.wait(20); await hear('pick', 'aim', 'closed', 'star', 'refused', 'place'); };
const litIn = () => t.run(() => { const k = document.querySelector('#k'), o = k.flat[k.walk.at]; return o && (o.head ? `[${o.name}]` : o.value); });
const lines = () => part('#k', '.list', (el) => el.querySelectorAll('.item').length);
test('a picker opens on what is on, in view, and Enter picks and closes', async () => {
  await picker(60, 'value="v44"'); await t.focus('#o'); await t.key('Enter'); is(await t.get('#k', 'open'), true); is(await attr('#o', 'button', 'aria-expanded'), 'true'); is(await litIn(), 'v44'); const [a, b] = [await t.at('#k', '#i44'), await t.at('#k', '.list')]; assert.ok(a.t >= b.t && a.b <= b.b); is(await part('#k', '#i44', (el) => el.getAttribute('aria-selected')), 'true'); is(await part('#k', 'input', (el, h) => h.shadowRoot.activeElement === el && el.getAttribute('aria-activedescendant')), 'i44');
  await t.key('ArrowDown', 'Enter'); eq((await told('pick')).map((x) => [x.value, x.stay]), [['v45', false]]); eq((await told('closed')).map((x) => [x.how, x.value]), [['picked', 'v45']]); is(await t.get('#k', 'open'), false); is(await t.focused(), 'pro-button#o');
});
test('a search lights the best, ⇧Enter stays, and Escape clears before it closes', async () => {
  await picker(60, 'value="v44" verb="Load"'); await t.click('#o'); await t.page.keyboard.type('rev'); is(await litIn(), 'v2'); is(await part('#k', '.go'), 'Load ReverbEnter'); is(await part('#k', '.foot .many'), '12 of 60'); await t.key('Shift+Enter'); is(await t.get('#k', 'open'), true); await t.key('ArrowDown', 'Enter'); eq((await told('pick')).map((x) => [x.value, x.stay]), [['v2', true], ['v12', false]]);
  await t.click('#o'); await t.page.keyboard.type('xyzzy'); is(await part('#k', '.none', (el) => el.hidden), false); await t.key('Enter'); is((await told('pick')).length, 2); await t.key('Escape'); is(await t.get('#k', 'open'), true); is(await litIn(), 'v12'); await t.key('Escape'); is(await t.get('#k', 'open'), false); eq((await told('closed')).map((x) => [x.how, x.value]), [['picked', 'v12'], ['escape', null]]);
});
test('of five thousand lines a few are in the page, and End reaches the last', async () => {
  await picker(5000); await t.click('#o'); assert.ok(await lines() < 60); await t.key('End'); is(await litIn(), 'v4999'); const a = await t.at('#k', '#i4999'), b = await t.at('#k', '.list'); assert.ok(a.b <= b.b + 1 && a.t >= b.t); assert.ok(await lines() < 60); await t.key('PageUp', 'Home'); is(await litIn(), 'v0'); is(await part('#k', '#i0', (el) => el.getAttribute('aria-setsize')), '5000'); await part('#k', '.list', (el) => { el.scrollTop = 40000; return 1; }); await t.wait(40); assert.ok(await lines() > 8 && await lines() < 60);
});
test('a group folds by a key or a press, stays so, and a hit in it opens it', async () => {
  await picker(30); await t.click('#o'); await t.key('Home', 'ArrowLeft'); is(await litIn(), '[Mine]'); is(await lines(), 20); await t.key('ArrowDown'); is(await litIn(), 'v10'); await t.key('Escape'); await t.click('#o'); is(await lines(), 20); await t.page.keyboard.type('glass'); is(await litIn(), 'v4'); await t.key('Escape', 'Home'); is(await litIn(), '[Mine]'); await t.key('ArrowRight'); is(await litIn(), 'v0'); is(await lines(), 30); await t.click('#k', '.head'); is(await lines(), 20); await t.click('#k', '.head'); is(await lines(), 30); eq(await told('pick'), []);
  await part('#k', '[data-g="2"] .head', (el) => { el.click(); return 1; }); await t.key('Escape'); await t.set('#k', { value: 'v25' }); await t.click('#o'); is(await litIn(), 'v25'); await t.key('ArrowLeft', 'ArrowRight');
});
test('what is rested on is told once, however many were passed', async () => {
  await picker(30); await t.click('#o'); await t.key(...Array(10).fill('ArrowDown')); eq(await told('aim'), []); await t.wait(180); eq((await told('aim')).map((x) => x.value), ['v9']); await t.wait(150); is((await told('aim')).length, 1);
});
test('a line is starred and listened to without picking it, and one that is off says why', async () => {
  await picker(20, 'stars listens'); await t.click('#o'); await t.key('Home', ' '); eq((await told('aim')).map((x) => [x.value, x.listen]), [['v0', true]]); const s = await t.at('#k', '#i0 .star'); await t.page.mouse.click(s.l + 3, s.y); eq((await told('star')).map((x) => [x.value, x.on]), [['v0', true]]); is(await attr('#k', '#i0 .star', 'aria-pressed'), 'true'); eq(await told('pick'), []); is(await t.get('#k', 'open'), true); await t.click('#k', '#i5'); eq((await told('refused')).map((x) => x.why), ['Needs Tape']); is(await part('#k', '.go .w'), 'Needs Tape'); await t.key('Escape'); await t.click('#o'); is(await part('#k', '.gn'), 'Starred'); is(await part('#k', '#i0 .n'), 'Warm bass'); await t.click('#k', '#i2'); is((await told('pick')).length, 1);
});
test('a line is carried out of a picker, which steps aside and closes when it lands', async () => {
  await picker(20, 'drag="preset"'); await t.run(() => ui.dropZone(document.querySelector('#z'), { accepts: 'preset' })); await t.click('#o'); const z = await t.at('#z'); await t.drag(await t.at('#k', '#i2'), z, { hold: true }); is(await part('#k', '.pop', (el) => el.style.opacity), '0.2'); await t.key('Escape'); await t.page.mouse.up(); is(await part('#k', '.pop', (el) => el.style.opacity), ''); is(await t.get('#k', 'open'), true); await t.drag(await t.at('#k', '#i2'), z); eq((await told('place')).map((x) => [x.kind, x.items]), [['preset', ['v2']]]); is(await t.get('#k', 'open'), false); eq(await told('pick'), []); eq((await told('closed')).map((x) => [x.how, x.value]), [['picked', 'v2']]);
});
test('a picker takes the lines of a menu, and lives in a pane', async () => {
  await t.put('<pro-picker id="k" label="Person" inline keep-all style="width:260px;height:300px"><pro-item value="a" note="Host" keywords="boss">Anna</pro-item><pro-item value="b">Bo</pro-item><pro-item value="c">Cas</pro-item></pro-picker>'); await hear('pick', 'closed', 'click'); is(await lines(), 3); await t.focus('#k'); await t.page.keyboard.type('boss'); is(await litIn(), 'a'); is(await lines(), 3); is(await part('#k', '.list', (el) => el.querySelectorAll('.dim').length), 2); await t.key('Enter'); eq((await told('pick')).map((x) => x.value), ['a']); await t.run(() => document.querySelector('#k').insertAdjacentHTML('beforeend', '<pro-item value="d">Dora</pro-item>')); await t.wait(30); is(await lines(), 4); await t.key('Escape'); is(await part('#k', 'input', (el) => el.value), ''); is(await part('#k', '.go'), 'Use AnnaEnter');
});
test('a picker opens beside what it is for, wide with its groups at the left', async () => {
  await t.put('<pro-button id="o">Sounds</pro-button><pro-picker id="k" for="o" wide label="Sound"></pro-picker>'); await t.run(() => { document.querySelector('#k').items = Array.from({ length: 60 }, (_, i) => ({ value: `v${i}`, label: `Sound ${i}`, group: `Group ${Math.floor(i / 20)}` })); }); await t.click('#o'); is(await t.get('#k', 'open'), true); near((await t.at('#k', '.pop')).w, 560); await t.click('#k', '.groups [data-g="2"]'); is(await litIn(), 'v40'); is(await part('#k', '.groups .now'), 'Group 220'); await t.click('#o'); is(await t.get('#k', 'open'), false);
});

test('who presses a filter of a picker goes on typing', async () => {
  await t.put('<pro-picker id="k" label="Preset"><pro-button id="o" slot="open">Presets</pro-button><pro-group slot="filters" label="Kinds"><pro-chip id="f" toggle>Bass</pro-chip><pro-chip toggle>Keys</pro-chip></pro-group></pro-picker>');
  await t.run(() => { document.querySelector('#k').items = ['Warm', 'Low', 'Reverb'].map((label) => ({ value: label, label })); });
  await t.click('#o'); await t.click('#f'); is(await t.get('#f', 'on'), true); await t.page.keyboard.type('rev'); is(await t.run(() => document.querySelector('#k').field.value), 'rev'); is(await t.get('#k', 'open'), true);
  // By keys the focus stays on the filter until a letter is typed.
  await t.run(() => { document.querySelector('#k').field.value = ''; }); await t.focus('#f'); await t.key('Space'); is(await t.get('#f', 'on'), false); is(await t.run(() => document.activeElement.id), 'f'); await t.page.keyboard.type('lo'); is(await t.run(() => document.querySelector('#k').field.value), 'lo'); await t.key('Enter'); is(await t.get('#k', 'value'), 'Low');
});

// Fingers on this page, by the browser's own touch input.
const touchPage = async () => { await t.open({ hasTouch: true, isMobile: true }); const cdp = await t.context.newCDPSession(t.page); return (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id: p.id ?? id })) }); };
const say = (sel, inside = 'button') => attr(sel, inside, 'aria-description');

test('a lamp is lit by one thing and pressed by another, and each is seen', async () => {
  await t.put('<pro-button id="b" look="lamp" toggle tone="mute" label="Mute the voice">1</pro-button><pro-button id="c" look="lamp">2</pro-button>'); const look = () => t.run(() => { const s = getComputedStyle(document.querySelector('#b').shadowRoot.querySelector('button')); return [s.backgroundColor, s.boxShadow]; });
  const rest = await look(); await t.set('#b', { lit: true }); await t.wait(20); const heard = await look(); assert.notEqual(heard[0], rest[0]); is(await attr('#b', 'button', 'aria-pressed'), 'false'); is(await part('#b', '.lit', (el) => el.hidden), true);
  await t.set('#b', { lit: false }); await t.click('#b'); await t.page.mouse.move(500, 500); const muted = await look(); is(muted[0], rest[0]); assert.match(muted[1], /2px inset/); is(await attr('#b', 'button', 'aria-pressed'), 'true'); await t.set('#b', { lit: true }); await t.wait(20); assert.match((await look())[1], /3px inset/); eq(await changes(), [[false, true]]);
});
test('a tool that is there but off has a rule under it, and struck words say off too', async () => {
  await t.put('<pro-button id="k" kept toggle>Comp</pro-button><pro-button id="s" struck>Grid 1/16</pro-button><pro-button id="n">Grid 1/16</pro-button>'); is(await say('#k'), 'Off'); is(await t.run(() => getComputedStyle(document.querySelector('#k').shadowRoot.querySelector('button'), '::before').height), '2px'); near((await t.at('#s')).w, (await t.at('#n')).w, 0.01);
  await t.click('#k'); await t.wait(20); is(await say('#k'), null); is(await part('#k', 'button', (el) => el.className.includes('kept')), false); is(await say('#s'), 'Off'); is(await say('#n'), null); assert.match(await t.style('#s', '.a', 'textDecorationLine'), /line-through/); await t.set('#s', { struck: false }); await t.wait(20); is(await say('#s'), null);
});
test('the squares of what stands behind a button are six at most, and never half', async () => {
  const six = '#e06c75 rgb(97, 175, 239) #98c379 #c678dd #d19a66 #56b6c2 #ffffff'; await t.put(`<pro-button id="b" dots="${six}">Voice</pro-button>`); const seen = () => t.run(() => { const d = document.querySelector('#b').shadowRoot.querySelector('.dots'), r = d.getBoundingClientRect(); return [...d.children].map((i) => i.getBoundingClientRect()).filter((x) => x.top < r.bottom - 0.5).map((x) => [x.width, x.height, x.right <= r.right + 0.1]); });
  eq(await seen(), Array(6).fill([6, 10, true])); eq(await part('#b', '.dots', (el) => getComputedStyle(el.children[1]).backgroundColor), 'rgb(97, 175, 239)');
  for (const w of [88, 80, 71, 66]) { await t.run((x) => { document.querySelector('#b').style.width = `${x}px`; }, w); const all = await seen(); assert.ok(all.length > 0 && all.length < 6 && all.every((x) => x[2]), `${w}: ${JSON.stringify(all)}`); is(await part('#b', '.a', (el) => el.scrollWidth <= el.clientWidth), true, `the name at ${w}`); }
  await t.set('#b', { dots: ['#e06c75', '#61afef'] }); await t.wait(20); is((await seen()).length, 2);
});
test('with confirm-for="touch" only a finger is asked', async () => {
  const send = await touchPage(); await t.put('<div style="padding:60px"><pro-button id="b" confirm="Delete it?" confirm-for="touch">Delete</pro-button><pro-list id="l" label="Takes"><pro-line value="a" removable confirm="Delete take 1?" confirm-for="touch">Take 1</pro-line><pro-line value="b" removable>Take 2</pro-line></pro-list><pro-menu id="m"><pro-button slot="open" id="o">More</pro-button><pro-item value="del" confirm="For good?" confirm-for="touch">Delete</pro-item></pro-menu></div>'); await hear('press', 'pick', 'remove');
  await t.click('#b'); is((await told('press')).length, 1); const b = await t.at('#b'); await t.page.touchscreen.tap(b.x, b.y); await t.wait(30); is((await told('press')).length, 1); is(await part('#b', '.c'), 'Delete it?'); await t.wait(320); await t.page.touchscreen.tap(b.x, b.y); await t.wait(30); is((await told('press')).length, 2);
  await t.click('#o'); await t.click('[value=del]'); eq((await told('pick')).map((x) => x.value), ['del']); const o = await t.at('#o'); await t.page.touchscreen.tap(o.x, o.y); await t.wait(300); const d = await t.at('[value=del]'); await t.page.touchscreen.tap(d.x, d.y); await t.wait(30); is((await told('pick')).length, 1); is(await part('[value=del]', '.ask'), 'For good?'); await t.key('Escape');
  const x = await t.at('pro-line[value=a]', '.x'); await t.page.touchscreen.tap(x.x, x.y); await t.wait(30); is((await told('remove')).length, 0); is(await part('pro-line[value=a]', 'pro-ask', (el) => Boolean(el)), true); await t.put('<pro-list id="l" label="Takes"><pro-line value="a" removable confirm="Delete take 1?" confirm-for="touch">Take 1</pro-line></pro-list>'); await t.click('pro-line', '.name'); await t.key('Delete'); is((await told('remove')).length, 1);
  void send;
});

const SIZES = '<pro-menu id="m" label="Size"><pro-button slot="open">Size</pro-button><pro-item type="radio" value="s">Small</pro-item><pro-item type="radio" value="n">Normal</pro-item><pro-item type="radio" value="l" on>Large</pro-item></pro-menu>';
test('by keys a menu of choices opens on the one that is chosen, any other on its first line', async () => {
  await t.put(SIZES); await t.focus('pro-button'); await t.key('Enter'); is(await at(), 'l'); await t.key('ArrowUp', 'Enter'); await t.key('ArrowDown'); is(await at(), 'n'); await t.key('Escape');
  await t.put('<pro-menu><pro-button slot="open">Clip</pro-button><pro-item value="cut">Cut</pro-item><hr><pro-item type="check" on value="link">Linked</pro-item><pro-item value="more">Speed<pro-item type="radio" value="h">Half</pro-item><pro-item type="radio" on value="n">Normal</pro-item></pro-item></pro-menu>'); await t.focus('pro-button'); await t.key('ArrowDown'); is(await at(), 'cut'); await t.key('End', 'ArrowRight'); is(await at(), 'n');
  await t.put(`<pro-menu id="m"><pro-button slot="open">Font</pro-button>${Array.from({ length: 80 }, (_, i) => `<pro-item type="radio" value="f${i}"${i === 60 ? ' on' : ''}>Font ${i}</pro-item>`).join('')}</pro-menu>`); await t.click('pro-button'); const i = await t.at('[value=f60]'), l = await t.at('#m', '.list'); assert.ok(i.t >= l.t && i.b <= l.b, 'the chosen one is in sight after a press too'); is(await at(), null);
});
const KEYED = '<pro-menu id="m" label="Clip"><pro-button slot="open" id="o">Clip</pro-button><pro-item value="split" keys="s">Split</pro-item><pro-item value="snap" type="check" stays keys="n">Snap</pro-item><pro-item value="sound" keys="mod+u">Sound only</pro-item><pro-item value="early" keys="⌥↑">Earlier</pro-item><pro-item value="no" keys="x" disabled why="It is locked">Swap</pro-item><pro-item value="to">Move to<pro-item value="up" keys="u">Titles</pro-item></pro-item><pro-item value="del" keys="backspace" confirm="For good?">Delete</pro-item></pro-menu>';
test('an open menu answers the keys that stand beside its lines', async () => {
  await t.put(KEYED); await hear('pick'); const values = async () => (await told('pick')).map((x) => x.value), open = async () => { await t.focus('#o'); await t.key('Enter'); };
  await open(); await t.key('s'); eq(await values(), ['split']); is(await t.get('#m', 'open'), false); is(await t.focused(), 'pro-button#o');
  await open(); await t.key('n'); is(await t.get('[value=snap]', 'on'), true); is(await t.get('#m', 'open'), true); is(await at(), 'snap'); await t.key('Control+u'); eq((await values()).slice(1), ['snap', 'sound']);
  await open(); await t.key('Alt+ArrowUp'); eq((await values()).slice(3), ['early']); await open(); await t.key('x'); eq((await t.said('refused')).map((x) => x.why), ['It is locked']); is(await t.get('#m', 'open'), true);
  await t.key('Backspace'); is((await values()).length, 4); is(await at(), 'del'); is(await part('[value=del]', '.ask'), 'For good?'); await t.wait(320); await t.key('Backspace'); eq((await values()).slice(4), ['del']);
  // A line in a list that is not open is not there, and a name that is being typed goes on.
  await open(); await t.key('u'); is((await values()).length, 5); await t.key('Escape'); await open(); await t.key('m'); is(await at(), 'to'); await t.key('s'); is((await values()).length, 5); await t.wait(720); await t.key('ArrowRight', 's'); eq((await values()).slice(5), ['split']);
});
test('a menu is opened at a part of it by its name', async () => {
  const many = (name) => `<pro-group label="${name}">${Array.from({ length: 14 }, (_, i) => `<pro-item value="${name}${i}">${name} ${i}</pro-item>`).join('')}</pro-group>`; await t.put(`<pro-menu id="m">${many('Edit')}${many('Speed')}${many('Level')}${many('Look')}</pro-menu><button id="b" style="position:absolute;left:300px;top:10px">Level</button>`);
  await t.run(() => document.querySelector('#m').show({ x: 300, y: 40 }, { opener: document.querySelector('#b'), section: 'Level' })); is(await at(), 'Level0'); const g = await t.at('pro-group[label=Level]'), l = await t.at('#m', '.list'); near(g.t, l.t, 5); await t.key('ArrowDown'); is(await at(), 'Level1'); await t.key('Escape');
  await t.run(() => document.querySelector('#m').show({ x: 300, y: 40 })); is(await part('#m', '.list', (el) => el.scrollTop), 0); is(await at(), null);
});

const OWN = (more = '') => `<pro-select id="s" label="Preset" value="b" ${more} style="width:320px"><optgroup label="Yours"><option value="a" data-removable>Warm bass</option><option value="b" data-removable data-tools='[{"value":"rename","icon":"pen","label":"Rename","keys":"f2"}]'>Night pad</option></optgroup><optgroup label="Factory"><option value="c">Choir</option></optgroup></pro-select>`;
test('one\'s own row of a select has a cross that takes it out and does not choose it', async () => {
  await t.put(OWN()); await hear('remove', 'tool', 'pick'); const x = (i) => `[data-i="${i}"] .tool[data-tool=remove]`, seen = (i) => t.style('#s', x(i), 'visibility'); await t.click('#s', '.open'); is(await seen(1), 'visible'); is(await seen(0), 'hidden'); is(await part('#s', '[data-i="2"]', (el) => el.querySelectorAll('.tool').length), 0);
  const a = await t.at('#s', '[data-i="0"]'); await t.page.mouse.move(a.l + 40, a.y - 2); await t.page.mouse.move(a.l + 42, a.y); is(await seen(0), 'visible'); await t.wait(260); await t.run(() => document.querySelector('#s').addEventListener('remove', (e) => document.querySelector(`option[value=${e.detail.value}]`).remove())); await t.click('#s', x(0)); await t.wait(30); eq((await told()).map((e) => [e.type, e.value]), [['remove', 'a']]); is(await t.get('#s', 'value'), 'b'); is(await t.run(() => document.querySelector('#s').hasAttribute('open')), true); is(await lit('#s'), 'Night pad');
  is(await attr('#s', '[data-i="0"]', 'aria-description'), 'Rename: f2. Remove: delete'); await t.key('F2', 'Delete'); await t.wait(30); eq((await told()).slice(1).map((e) => [e.type, e.value, e.tool]), [['tool', 'b', 'rename'], ['remove', 'b', undefined]]); is(await lit('#s'), 'Choir'); await t.key('Delete'); is((await told()).length, 3); eq(await changes(), []);
});
test('in a search Delete takes a row out only where it takes no letter', async () => {
  await t.put(OWN('search="on"')); await hear('remove'); await t.click('#s', '.open'); await t.page.keyboard.type('night'); await t.key('ArrowLeft', 'Delete'); eq(await told(), []); is(await part('#s', 'input', (el) => el.value), 'nigh'); await t.key('Backspace', 'Backspace', 'Backspace', 'Backspace', 'Backspace'); eq(await told(), []); await t.key('ArrowDown', 'Delete'); is((await told()).length, 1); await t.key('Control+Backspace'); is((await told()).length, 2);
});
test('a picker has the same cross and tools, beside its star', async () => {
  await t.put('<pro-picker id="k" label="Preset" stars><pro-button id="o" slot="open">Presets</pro-button><pro-item value="a" group="Yours" removable>Warm bass</pro-item><pro-item value="b" group="Yours" removable>Night pad</pro-item><pro-item value="c" group="Factory">Choir</pro-item></pro-picker>'); await hear('remove', 'tool', 'pick', 'star'); await t.run(() => { document.querySelector('[value=b]').tools = [{ value: 'share', icon: 'upload', label: 'Share', keys: 'mod+e' }]; document.querySelector('#k')._all = null; document.querySelector('#k').touch(); document.querySelector('#k').addEventListener('remove', (e) => document.querySelector(`pro-item[value=${e.detail.value}]`).remove()); });
  await t.click('#o'); await t.key('ArrowDown'); is(await litIn(), 'a'); await t.key('Delete'); await t.wait(40); eq((await told()).map((e) => [e.type, e.value]), [['remove', 'a']]); is(await litIn(), 'b'); await t.key('Control+e'); eq((await told('tool')).map((e) => [e.value, e.tool]), [['b', 'share']]); await t.click('#k', '#i0 [data-tool=share]'); is((await told('tool')).length, 2); await t.click('#k', '#i0 [data-tool=remove]'); await t.wait(40); eq((await told('remove')).map((e) => e.value), ['a', 'b']); is(await t.get('#k', 'open'), true); is(await litIn(), 'c'); eq(await told('pick'), []); await t.key('Delete'); is((await told('remove')).length, 2);
});
test('under a finger the cross is always there and 44 points wide', async () => {
  await touchPage(); await t.put(OWN()); const o = await t.at('#s', '.open'); await t.page.touchscreen.tap(o.x, o.y); await t.wait(300); const x = await t.at('#s', '[data-i="0"] .tool'); is(await t.style('#s', '[data-i="0"] .tool', 'visibility'), 'visible'); assert.ok(x.w >= 44 && x.h >= 44, `${x.w} by ${x.h}`); await hear('remove'); await t.page.touchscreen.tap(x.x, x.y); await t.wait(30); eq((await told()).map((e) => e.value), ['a']); is(await t.get('#s', 'value'), 'b');
});

const TOOLS = '<pro-segment id="s" bare label="Tool" value="select" lends style="width:300px"><option value="select" data-keys="v">Select</option><option value="razor" data-keys="c">Razor</option><option value="pen" data-keys="p" disabled>Pen</option></pro-segment>';
test('a tool whose key is held is lent, and a tap of the key chooses it', async () => {
  await t.put(TOOLS); await undo(); const input = async () => (await t.said('input')).map((x) => x.value); await t.page.keyboard.down('c'); is(await t.get('#s', 'value'), 'razor'); await t.wait(300); await t.page.keyboard.down('c'); await t.page.keyboard.up('c'); is(await t.get('#s', 'value'), 'select'); eq(await input(), ['razor', 'select']); eq(await changes(), []); eq((await t.said('grab', 'release')).map((x) => x.type), ['grab', 'release']); is(await t.run(() => window.h.here), 0);
  await t.key('c'); is(await t.get('#s', 'value'), 'razor'); eq(await changes(), [['select', 'razor']]); await t.key('p'); is(await t.get('#s', 'value'), 'razor');
  await t.page.keyboard.down('v'); await t.wait(40); await t.run(() => window.dispatchEvent(new Event('blur'))); is(await t.get('#s', 'value'), 'razor'); await t.page.keyboard.up('v'); is((await changes()).length, 1); await t.set('#s', { lends: false }); await t.page.keyboard.down('v'); await t.wait(300); await t.page.keyboard.up('v'); is(await t.get('#s', 'value'), 'select');
});
test('a finger held on a tool lends it to the other hand', async () => {
  const send = await touchPage(); await t.put(`${TOOLS}<div style="height:40px"></div><pro-slider id="v" label="Level" value="50" style="width:300px"></pro-slider>`); const c = { ...await t.at('#s', '.set button:nth-child(2)'), id: 0 }, v = { ...await t.at('#v', '.body, .track, [role=slider]'), id: 1 };
  await send('Start', c); await t.wait(460); is(await t.get('#s', 'value'), 'razor'); await send('Start', c, v); for (let i = 1; i <= 10; i += 1) await send('Move', c, { ...v, x: v.x + i * 6 }); assert.ok(await t.get('#v', 'value') > 55, `the other finger moves it: ${await t.get('#v', 'value')}`); is(await t.get('#s', 'value'), 'razor'); await send('End', c); await t.wait(20); await send('End'); is(await t.get('#s', 'value'), 'select'); eq((await t.said('change')).map((x) => x.from), [50]);
  await send('Start', c); await send('End'); await t.wait(20); is(await t.get('#s', 'value'), 'razor');
});
test('a quiet select has no box until it is pointed at or open, and its list has the ground of any list', async () => {
  await t.put(`<div style="display:flex;gap:20px">${['quiet ', ''].map((q, i) => `<pro-select id="${i ? 'b' : 'q'}" ${q}bare label="Rate" value="48" style="width:120px"><option value="44">44.1 kHz</option><option value="48">48 kHz</option></pro-select>`).join('')}</div>`); await t.page.mouse.move(600, 500); await t.wait(30);
  const look = (id, sel) => part(id, sel, (el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.borderTopColor]; }), none = 'rgba(0, 0, 0, 0)'; eq(await look('#q', '.box'), [none, none]); assert.notEqual((await look('#b', '.box'))[0], none); is((await t.at('#q')).h, (await t.at('#b')).h);
  const p = await t.at('#q'); await t.page.mouse.move(p.x, p.y); await t.wait(30); assert.notEqual((await look('#q', '.box'))[1], none, 'its edge shows under the pointer');
  const grounds = []; for (const id of ['#q', '#b']) { await t.click(id, '.open'); await t.wait(60); grounds.push(await look(id, '.float')); assert.notEqual((await look(id, '.box'))[0], none, `${id} is seen to be open`); await t.key('Escape'); await t.wait(60); } eq(grounds[0], grounds[1]); assert.notEqual(grounds[0][0], none);
});
test('a long name is cut in its middle, on a select, a segment and a tab', async () => {
  const long = 'Interview with Anna in the kitchen, the second day, camera'; await t.put(`<div style="width:300px"><pro-select id="s" bare label="File" value="b" steps show-count><option value="a">${long} 1</option><option value="b">${long} 2</option></pro-select><pro-segment id="g" bare label="File" value="b"><option value="a">${long} 1</option><option value="b">${long} 2</option></pro-segment></div><pro-tabs id="p" value="b" style="width:700px"><div tab="a" data-label="${long} 1"></div><div tab="b" data-label="${long} 2"></div></pro-tabs>`); await t.wait(40);
  for (const [sel, inside] of [['#s', '.shown'], ['#g', '.set button:nth-child(2) .w > span'], ['#p', '.tab:nth-child(2) .w']]) { const text = await part(sel, inside); assert.match(text, /^Interview.*….*camera 2$/, `${sel}: ${text}`); is(await part(sel, inside, (el) => el.dataset.proTip), `${long} 2`); is(await part(sel, inside, (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width <= el.getBoundingClientRect().width + 1; }), true, `${sel} is not cut again`); }
  is(await attr('#s', '.shown', 'aria-label'), `${long} 2`); await t.run(() => { document.querySelector('#s').parentElement.style.width = '700px'; }); await t.wait(60); is(await part('#s', '.shown'), `${long} 2`); is(await attr('#s', '.shown', 'aria-label'), null); is(await part('#g', '.set button:nth-child(2) .w > span'), `${long} 2`);
});

test('a select as wide as its name has the name whole again when the room comes back', async () => {
  await t.put('<div id="row" style="display:flex;width:400px"><pro-select id="s" bare label="May" value="a" style="flex:0 1 auto;min-width:60px"><option value="a">Members may read it</option></pro-select></div>'); await t.wait(60); const whole = await t.at('#s'), room = async (w) => { await t.run((x) => { document.querySelector('#row').style.width = x; }, w); await t.wait(60); };
  await room('90px'); assert.match(await part('#s', '.shown'), /….*it$/); is((await t.at('#s')).w, 90); await room('400px'); is(await part('#s', '.shown'), 'Members may read it'); is((await t.at('#s')).w, whole.w);
});

const LONG = (more = '') => `<div style="width:300px"><pro-group id="g" scrolls one needs-one label="Tags" ${more}>${['All', 'Voices', 'Field recordings', 'Percussion', 'Drones', 'Textures', 'Mine'].map((w, i) => `<pro-chip toggle value="${i}"${i === 0 ? ' on' : ''}>${w}</pro-chip>`).join('')}</pro-group></div>`;
const sight = (n) => t.run((i) => { const g = document.querySelector('#g'), b = g.shadowRoot.querySelector('.in').getBoundingClientRect(), r = g.children[i].getBoundingClientRect(); return r.left >= b.left - 1 && r.right <= b.right + 1; }, n);
test('a group that scrolls stays one line, and its arrows go to the first one that is cut', async () => {
  await t.put(LONG()); await t.wait(40); const w = await t.at('#g'); is(w.h, 24); is(await part('#g', '.back', (el) => el.disabled), true); is(await sight(0), true); is(await sight(4), false); let n = 0; while (!(await part('#g', '.on', (el) => el.disabled)) && n < 9) { await t.click('#g', '.on'); await t.wait(30); n += 1; } assert.ok(n > 1 && n < 7, `${n} presses`); is(await sight(6), true); is(await sight(0), false);
  await t.click('#g', '.back'); await t.wait(30); is(await sight(6), false); const p = await t.at('#g', '.in'); await t.page.mouse.move(p.x, p.y); await t.page.mouse.wheel(0, 900); await t.wait(60); is(await sight(6), true); await t.page.mouse.wheel(0, -2000); await t.wait(60); is(await sight(0), true);
  await t.focus('#g > :first-child'); await t.key('ArrowRight', 'ArrowRight', 'ArrowRight'); is(await sight(3), true); await t.key('End'); is(await sight(6), true); await t.key('Enter'); eq(await changes(), [['0', '6']]); await t.run(() => { document.querySelector('#g').parentElement.style.width = '900px'; }); await t.wait(60); is(await part('#g', '.on', (el) => el.hidden), true); is(await part('#g', '.back', (el) => el.hidden), true);
});
test('what is on comes in view when it changes, and a list at the end has them all', async () => {
  await t.put(LONG('list').replace(' on>', '>').replace('value="5"', 'value="5" on')); await t.wait(40); is(await sight(5), true); await t.run(() => document.querySelector('#g').restore('0')); await t.wait(30); is(await sight(0), true); await hear('open', 'pick'); await t.click('#g', '.all .go'); await t.wait(30); eq(await part('#g', '.all', (el) => [...el.querySelectorAll('pro-item')].map((i) => [i.words, i.on]).filter((x) => x[1])), [['All', true]]); await t.wait(240);
  const it = await t.run(() => { const r = [...document.querySelector('#g').shadowRoot.querySelectorAll('pro-item')][6].getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2 }; }); await t.page.mouse.click(it.x, it.y); await t.wait(30); is(await t.get('#g', 'value'), '6'); is(await sight(6), true); eq(await told(), []);
});
test('tiles in a row are one line with the same ends', async () => {
  await t.put(`<pro-tiles id="t" label="Looks" view="row" size="96" value="v7" style="width:420px">${Array.from({ length: 10 }, (_, i) => `<pro-tile value="v${i}" label="Look ${i}"></pro-tile>`).join('')}</pro-tiles>`); await t.wait(60); const inView = (i) => t.run((n) => { const h = document.querySelector('#t'), b = h.shadowRoot.querySelector('.in').getBoundingClientRect(), r = h.children[n].getBoundingClientRect(); return r.left >= b.left - 1 && r.right <= b.right + 1; }, i);
  is(await t.run(() => new Set([...document.querySelectorAll('pro-tile')].map((x) => x.offsetTop)).size), 1); is(await inView(7), true); is((await t.at('pro-tile')).w, 96); await t.focus('pro-tile[value=v7]'); await t.key('ArrowRight', 'ArrowRight'); is(await t.run(() => document.activeElement.value), 'v9'); is(await inView(9), true); await t.key('Home'); is(await inView(0), true); await t.wait(40); is(await part('#t', '.back', (el) => el.disabled), true); await t.click('#t', '.on'); await t.wait(30); is(await inView(0), false); await t.set('#t', { view: 'grid' }); await t.wait(40); is(await part('#t', '.on', (el) => el.hidden), true); assert.ok(await t.run(() => new Set([...document.querySelectorAll('pro-tile')].map((x) => x.offsetTop)).size) > 1);
});

test('a colour follows the style until it is given one of its own, and finds its way back', async () => {
  await t.put('<pro-colour id="c" label="Ink" value="#c9a6ff" inherited="From the style" keyframe="here" keyframe-ends="last"></pro-colour><pro-colour id="d" label="Sky" value="#112233" default="#112233"></pro-colour>'); await undo(); const word = (v) => t.run(async (x) => { const c = document.querySelector('#c'), f = c.shadowRoot.querySelector('pro-text'), i = f.shadowRoot.querySelector('.in'); i.focus(); i.select(); if (x) document.execCommand('insertText', false, x); }, v), lent = () => t.run(() => getComputedStyle(document.querySelector('#c').shadowRoot.querySelector('pro-text').shadowRoot.querySelector('.in')).fontStyle), dot = (s) => t.style(s, '.label .dot', 'visibility'), told = async () => (await t.said('change')).map((e) => [e.from, e.to]);
  eq([await t.get('#c', 'own'), await lent(), await dot('#c'), await attr('#c', '.open', 'aria-description')], [false, 'italic', 'hidden', 'From the style']); await word('#ff0000'); await t.key('Enter'); await t.wait(30); eq([await t.get('#c', 'own'), await lent(), await dot('#c')], [true, 'normal', 'visible']); eq(await told(), [[null, '#ff0000']]);
  await t.click('#c', '.label .dot'); await t.wait(30); eq([await t.get('#c', 'own'), await t.get('#c', 'value')], [false, '#c9a6ff']); eq((await told()).at(-1), ['#ff0000', null]); await t.run(() => window.h.undo()); await t.wait(30); eq([await t.get('#c', 'own'), await t.get('#c', 'value')], [true, '#ff0000']); await t.run(() => window.h.undo()); await t.wait(30); is(await t.get('#c', 'own'), false);
  await t.click('#c', '.open'); await t.wait(60); const q = await t.at('#c', '.square'); await t.drag({ x: q.x, y: q.y }, { x: q.x + 40, y: q.y - 20 }, { hold: true }); is(await t.get('#c', 'own'), true); await t.key('Escape'); await t.page.mouse.up(); await t.wait(30); eq([await t.get('#c', 'own'), await t.get('#c', 'value')], [false, '#c9a6ff']); await t.key('Escape');
  is(await dot('#d'), 'hidden'); await t.set('#d', { value: '#445566' }); await t.wait(30); is(await dot('#d'), 'visible'); await t.run(() => document.querySelector('#d').shadowRoot.querySelector('.open').focus()); await t.key('Delete'); is(await t.get('#d', 'value'), '#112233'); eq((await told()).at(-1), ['#445566', '#112233']);
  await t.click('#c', '.diamond'); await t.click('#c', '.keys [data-do=next]'); eq((await t.said('keyframe')).map((e) => e.do), ['remove']); is((await t.said('refused')).at(-1).why, 'There is none after this');
});
test('the last line of a picker offers what was left out, by a press and by keys, and stays open', async () => {
  await picker(3); await t.set('#k', { more: { count: 12, label: 'more not in this piece' } }); await hear('more', 'pick', 'aim'); await t.click('#o'); await t.wait(60); const lines = () => t.run(() => [...document.querySelector('#k').pop.el.querySelectorAll('.item .n')].map((n) => n.textContent)), foot = () => t.run(() => document.querySelector('#k').pop.el.querySelector('.go .w').textContent);
  eq((await lines()).slice(3), ['12 more not in this piece']); await t.key('ArrowUp'); is(await foot(), 'Show 12 more not in this piece'); await t.wait(160); eq(await told(), []); await t.key('Enter'); eq((await told()).map((e) => [e.type, e.count]), [['more', 12]]); is(await t.get('#k', 'open'), true);
  await t.run(() => { const k = document.querySelector('#k'); k.items = [...k.items, { value: 'x', label: 'Extra' }, { value: 'y', label: 'Extra two' }]; k.more = null; }); await t.wait(40); is((await lines()).length, 5); is(await foot(), 'Use Extra', 'the first that came is lit');
  await t.set('#k', { more: { count: 2 } }); await t.page.keyboard.type('zzz'); await t.wait(40); eq(await lines(), ['2 more']); is(await t.run(() => document.querySelector('#k').pop.el.querySelector('.say.none').hidden), false); await t.key('ArrowDown', 'Enter'); is((await told('more')).length, 2); eq(await told('pick'), []);
});
const ASIDE = (more = '') => `<pro-picker id="k" label="Preset" value="a" ${more}><pro-button id="o" slot="open">Presets</pro-button><pro-item value="a">Warm bass</pro-item><pro-item value="b">Night pad</pro-item><pro-item value="c">Choir</pro-item><div slot="detail"><p id="p" style="margin:0">About</p><pro-button id="hear">Listen</pro-button></div></pro-picker>`;
test('a picker shows more of the lit one beside its list or under it, and the arrows go in and out', async () => {
  const box = (s) => t.run((q) => { const r = document.querySelector('#k').pop.el.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }, s); await t.put(ASIDE('wide')); await hear('aim', 'pick'); await t.click('#o'); await t.wait(200); eq((await told('aim')).map((e) => e.value), ['a']); let [list, more] = [await box('.list'), await box('.beside')]; assert.ok(more.l >= list.r - 1 && more.t <= list.t + 1);
  await t.key('ArrowDown', 'ArrowRight'); is(await t.focused(), 'pro-button#hear'); await t.key('ArrowLeft', 'ArrowDown'); await t.wait(160); eq((await told('aim')).map((e) => e.value), ['a', 'c']); await t.key('Enter'); eq((await told('pick')).map((e) => e.value), ['c']);
  await t.put(ASIDE()); await t.click('#o'); await t.wait(60); [list, more] = [await box('.list'), await box('.beside')]; assert.ok(more.t >= list.b - 1 && more.r <= list.r + 1);
});
test('under a finger the first tap shows more of a line and the second chooses it', async () => {
  await touchPage(); await t.put(ASIDE()); await hear('aim', 'pick'); const o = await t.at('#o'); await t.page.touchscreen.tap(o.x, o.y); await t.wait(300); const p = await t.run(() => { const r = document.querySelector('#k').pop.el.querySelector('[data-i="1"]').getBoundingClientRect(); return { x: r.x + 40, y: r.y + r.height / 2 }; });
  await t.page.touchscreen.tap(p.x, p.y); await t.wait(200); eq([(await told('aim')).at(-1).value, (await told('pick')).length], ['b', 0]); await t.page.touchscreen.tap(p.x, p.y); await t.wait(60); eq((await told('pick')).map((e) => e.value), ['b']);
});
test('a tick and a chip go round three: in, out and left as it is', async () => {
  await t.put('<pro-check id="c" three mixed>Loops</pro-check><pro-chip id="d" three mixed>Bass</pro-chip><pro-check id="e" mixed>All</pro-check>'); await undo(); const aria = () => attr('#c', 'button', 'aria-checked');
  const seen = []; for (let i = 0; i < 3; i += 1) { await t.click('#c', 'button'); await t.wait(20); seen.push(await aria()); } eq(seen, ['true', 'false', 'mixed']); eq(await changes(), [[null, true], [true, false], [false, null]]); await t.run(() => window.h.undo()); await t.wait(20); is(await aria(), 'false');
  await t.focus('#d'); await t.key('Space', 'Enter'); await t.wait(20); is(await attr('#d', '.main', 'aria-pressed'), 'false'); is(await t.style('#d', '.n', 'textDecorationLine'), 'line-through'); await t.key('Space'); await t.wait(20); is(await attr('#d', '.main', 'aria-pressed'), 'mixed'); eq((await changes()).slice(-3), [[null, true], [true, false], [false, null]]);
  await t.click('#e', 'button'); await t.click('#e', 'button'); eq((await changes()).slice(-2), [[null, true], [true, false]]);
});
test('a tick takes a small picture before its words, and a press on it counts', async () => {
  await t.put('<pro-check id="c" note="02:14"><canvas slot="picture" id="p"></canvas>The wide camera</pro-check>'); const p = await t.at('#p'), w = await t.at('#c', '.words'), n = await t.at('#c', '.note'), b = await t.at('#c', '.box'); assert.ok(b.r <= p.l && p.r <= w.l); near(n.l, w.l); near(p.w, 32); await t.page.mouse.click(p.x, p.y); is(await t.get('#c', 'on'), true);
});
test('a low strip shows its effects as squares in their colours, and still says how many', async () => {
  const FX = (n, how) => `<pro-chain slot="inserts">${Array.from({ length: n }, () => `<pro-device kind="Comp" ${how}></pro-device>`).join('')}</pro-chain>`; await t.put(`<pro-mixer style="height:260px"><pro-strip id="a" label="Drums">${FX(8, 'accent="#e0a050"')}</pro-strip><pro-strip id="b" label="Bass">${FX(2, '')}</pro-strip></pro-mixer>`); await t.wait(90);
  is(await attr('#a', '.count', 'aria-label'), '8 effects'); is(await part('#b', '.count'), '2 effects'); const [n, whole] = await part('#a', '.count', (el) => { const box = el.lastElementChild.getBoundingClientRect(), all = [...el.querySelectorAll('i')].map((i) => i.getBoundingClientRect()).filter((r) => r.top < box.bottom); return [all.length, all.every((r) => r.right <= box.right + 0.5 && r.bottom <= box.bottom + 0.5)]; }); assert.ok(n > 2 && n <= 6, String(n)); is(whole, true);
});
const ORDER = (more = '') => `<pro-tabs id="t" order value="a" ${more} style="width:500px;height:120px"><div tab="a" data-label="One">1</div><div tab="b" data-label="Two">2</div><div tab="c" data-label="Three">3</div><pro-button id="e" slot="end">End</pro-button></pro-tabs>`;
const kids = () => t.run(() => [...document.querySelector('#t').children].map((c) => c.getAttribute('tab') ?? c.id).join());
const tabAt = (v) => t.at('#t', `.tab[value=${v}]`);
test('a run of ⌥ arrows moves a tab in one change, tells input at each step, and at the end the key is still used', async () => {
  await t.put(ORDER()); await undo(); await t.run(() => { window.kept = []; addEventListener('keydown', (e) => window.kept.push(e.defaultPrevented)); }); await t.click('#t', '.tab[value=a]'); await t.key('Alt+ArrowRight', 'Alt+ArrowRight', 'Alt+ArrowRight', 'Alt+ArrowLeft');
  is(await kids(), 'b,a,c,e'); eq((await t.said('input')).map((x) => x.value.join('')), ['bac', 'bca', 'bac']); is((await t.said('change')).length, 0); await t.wait(560);
  eq(await changes(), [[{ values: ['a', 'b', 'c'] }, { values: ['b', 'a', 'c'] }]]); eq(await t.run(() => window.kept), [false, false, false, false]); // `Alt` alone is not used, and no arrow comes this far.
  await t.run(() => { window.said = []; window.h.undo(); }); is(await kids(), 'a,b,c,e'); eq((await t.order()).filter((k) => /input|change/.test(k)), ['input']);
});
test('a tab dropped on its own place, or last, stays before what follows the tabs', async () => {
  await t.put(ORDER()); const c = await tabAt('c'); for (const x of [c.x + 14, c.r + 60]) { await t.drag(await tabAt('c'), { x, y: c.y }); await t.wait(30); is(await kids(), 'a,b,c,e'); } eq(await changes(), []);
  await t.drag(await tabAt('a'), { x: c.r + 40, y: c.y }); await t.wait(30); is(await kids(), 'b,c,a,e'); is((await changes()).length, 1);
});
test('what is put back is told by input and never by change, also where no one value was set', async () => {
  const MINE = {
    '<pro-button toggle>A</pro-button>': [true], '<pro-switch label="A"></pro-switch>': [true, null], '<pro-check>A</pro-check>': [true, null], '<pro-chip toggle>A</pro-chip>': [true], '<pro-segment value="a"><option value="a">A</option><option value="b">B</option></pro-segment>': ['b', null], '<pro-select value="a"><option value="a">A</option><option value="b">B</option></pro-select>': ['b', null],
    '<pro-options value="a"><pro-option value="a">A</pro-option><pro-option value="b">B</pro-option></pro-options>': ['b', null], '<pro-knob value="20"></pro-knob>': [40, null], '<pro-fader value="-20"></pro-fader>': [-4, null], '<pro-slider value="20"></pro-slider>': [40, null], '<pro-field value="20"></pro-field>': [40, null], '<pro-field value="20" inherited="A" default="3"></pro-field>': [40, null], '<pro-pad x="1" y="1"></pro-pad>': [{ x: 4, y: 5 }, null],
    '<pro-text value="A"></pro-text>': ['b', null], '<pro-colour value="#ff0000"></pro-colour>': ['#00ff00', null], '<pro-colour palette value="1"></pro-colour>': ['2', null], '<pro-tabs value="a"><div tab="a"></div><div tab="b"></div></pro-tabs>': [{ values: ['b', 'a'] }], '<pro-tiles value="a"><pro-tile value="a"></pro-tile><pro-tile value="b"></pro-tile></pro-tiles>': ['b'], '<pro-tile value="a" star></pro-tile>': [{ star: false }],
  };
  for (const [html, list] of Object.entries(MINE)) for (const v of list) { await t.put(html); await t.run((x) => { const el = document.querySelector('#at').firstElementChild; el.restore(x); }, v); await t.wait(20); const said = (await t.order()).filter((k) => /^(input|change)$/.test(k)); eq(said, ['input'], `${html} ${JSON.stringify(v)}`); if (v === null) is((await t.said('input'))[0].value === null || /inherited/.test(html), true, html); }
});
// How far around its middle a part is taken, across and up and down, down through every shadow root.
const taken = (sel, part) => t.run(([s, i]) => {
  const root = document.querySelector(s).shadowRoot, el = i ? root.querySelector(i) : root.host, r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const deep = (px, py) => { let n = document.elementFromPoint(px, py); while (n?.shadowRoot) { const m = n.shadowRoot.elementFromPoint(px, py); if (!m || m === n) break; n = m; } return n; };
  const on = (px, py) => { for (let n = deep(px, py); n; n = n.assignedSlot ?? n.parentNode ?? n.host) if (n === el) return true; return false; };
  const far = (dx, dy) => { let n = 0; while (n < 300 && on(x + dx * (n + 0.5), y + dy * (n + 0.5))) n += 0.5; return n; };
  return [far(1, 0) + far(-1, 0) + 0.5, far(0, 1) + far(0, -1) + 0.5];
}, [sel, part]);
const SMALL = [['#pick', '.prev'], ['#pick', '.dot2'], ['#pick', '.next'], ['#pick', '.open'], ['#chip', '.main', 'y'], ['#one', '.main'], ['#tint', '.label .dot'], ['#chip', '.end:not(.keep)'], ['#wish', '.keep'], ['#wish', '.keep + .end'], ['#tabs', '.tab', 'y'], ['#tool', 'button'], ['#under', '.tab', 'y']];
for (const [size, least] of [['mouse', 24], ['finger', 44]]) test(`what is drawn small is taken over ${least} points with a ${size}, also at the edge of a split`, async () => {
  await t.run((s) => { document.documentElement.dataset.proSize = s; }, size);
  await t.put(`<div style="display:grid;gap:14px;padding:20px;width:420px"><pro-select id="pick" label="Preset" value="a" steps changed><option value="a">Warm</option><option value="b">Hall</option></pro-select><pro-colour id="tint" label="Tint" value="#ff8800" default="#ffffff"></pro-colour><div style="display:flex;gap:14px"><pro-chip id="one" toggle>S</pro-chip><pro-chip id="chip" removable small>Keys</pro-chip><pro-chip id="wish" proposed removable>Pads</pro-chip></div></div>
    <pro-split down size="50" style="height:240px"><div slot="a" style="display:grid;grid-template-rows:1fr auto;height:100%"><pro-tabs id="tabs" value="a" style="height:100%" under><div tab="a" data-label="Mix"></div><div tab="b" data-label="Chain"></div></pro-tabs><pro-bar><pro-button id="tool" slot="start" kind="quiet" icon="play" label="Play"></pro-button></pro-bar></div><pro-tabs id="under" slot="b" value="a"><div tab="a" data-label="Mix"></div><div tab="b" data-label="Chain"></div></pro-tabs></pro-split>`);
  await t.wait(60); const short = []; for (const [sel, part, only] of SMALL) { const [w, h] = await taken(sel, part); if ((only !== 'y' && w < least - 0.6) || h < least - 0.6) short.push(`${sel} ${part} ${w}x${h}`); } eq(short, []);
});
test('a run of arrows over a segment or a select is one change, with input at each step', async () => {
  await t.put(SEG('value="a"')); await undo(); await t.focus('#s'); await t.key('ArrowRight', 'ArrowDown'); eq((await t.said('input')).map((x) => x.value), ['b', 'c']); eq(await changes(), []); await t.wait(560); eq(await changes(), [['a', 'c']]);
  await t.run(() => window.h.undo()); is(await t.get('#s', 'value'), 'a'); await t.key('ArrowRight', 'Tab'); eq((await changes()).at(-1), ['a', 'b']); eq((await t.order()).filter((k) => /grab|release/.test(k)), ['grab', 'release', 'grab', 'release']);
  await t.put('<pro-select id="s" label="Voice" value="a"><option value="a">A</option><option value="b">B</option><option value="c">C</option></pro-select>'); await t.focus('#s'); await t.key('Alt+ArrowDown', 'Alt+ArrowDown'); eq((await t.said('input')).map((x) => x.value), ['b', 'c']); await t.wait(560); eq(await changes(), [['a', 'c']]);
});
test('Escape on a segment that was mixed gives back what it held, and one that is off leaves it mixed', async () => {
  await t.put(SEG('value="a" mixed', 'a:Fit b:Fill c:Stretch:disabled')); const b = await t.at('#s', '[value=b]'), c = await t.at('#s', '[value=c]'); await t.drag(await t.at('#s', '[value=a]'), b, { hold: true }); is(await t.get('#s', 'value'), 'b'); await t.key('Escape'); await t.page.mouse.up();
  eq(await t.run(() => { const s = document.querySelector('#s'); return [s.value, s.mixed]; }), ['a', true]); is((await t.said('input')).at(-1).value, null); await t.page.mouse.click(c.x, c.y); is(await t.get('#s', 'mixed'), true); eq(await changes(), []);
});
test('after Escape in a drag of a switch, Enter, Space and a click on its label turn it as before', async () => {
  await t.put('<pro-switch id="s" label="Mirror"></pro-switch>'); const a = await t.at('#s', '.way'); await t.dragBy(a, 20, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); is(await t.get('#s', 'on'), false); const is_ = []; for (const k of ['Enter', ' ']) { await t.key(k); is_.push(await t.get('#s', 'on')); } await t.click('#s', '.label'); is_.push(await t.get('#s', 'on')); eq(is_, [true, false, true]);
});
test('a chosen one that is off is read, in every scheme and in the colours of the system', async () => {
  const far = () => t.run(() => { const b = document.querySelector('#s').shadowRoot.querySelector('.is-on'), s = getComputedStyle(b), c = Object.assign(document.createElement('canvas'), { width: 2, height: 1 }).getContext('2d'); [s.color, s.backgroundColor].forEach((v, i) => { c.fillStyle = v; c.fillRect(i, 0, 1, 1); }); const L = [0, 1].map((i) => { const [r, g, b_] = [...c.getImageData(i, 0, 1, 1).data].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b_; }).sort((x, y) => y - x); return (L[0] + 0.05) / (L[1] + 0.05); });
  for (const how of [{}, { colorScheme: 'light', forcedColors: 'active' }, { colorScheme: 'dark', forcedColors: 'active' }]) { await t.open(how); await t.put(SEG('value="a" live-value="a"', 'a:Fit:disabled b:Fill')); assert.ok(await far() >= 3, `${JSON.stringify(how)} ${await far()}`); await t.put(SEG('value="a" live-value="a"')); assert.notEqual(await t.run(() => getComputedStyle(document.querySelector('#s').shadowRoot.querySelector('.live'), '::before').boxShadow), 'none'); }
});
test('choices and lanes that are off say why where they are reached and pressed, and without a why Tab goes by', async () => {
  const HTML = (why) => `<pro-button id="a">A</pro-button><pro-options id="o" label="Where" value="x" disabled ${why}><pro-option value="x">Here</pro-option><pro-option value="y">There</pro-option></pro-options><pro-colour id="c" palette label="Lane" value="2" disabled ${why}></pro-colour><pro-button id="z">Z</pro-button>`;
  await t.put(HTML('why="Not in this take"')); await t.focus('#a'); const seen = []; for (let i = 0; i < 3; i += 1) { await t.key('Tab'); seen.push(await t.focused()); } eq(seen, ['pro-option', 'pro-colour#c', 'pro-button#z']);
  is(await t.run(() => document.querySelector('#o').getAttribute('aria-description')), 'Not in this take'); is(await attr('#c', '.set', 'aria-description'), 'Not in this take'); await hear('refused', 'change', 'input'); await t.click('pro-option[value=y]'); await t.click('#c', '.set .dot'); eq((await told()).map((x) => [x.type, x.on, x.why]), [['refused', 'o', 'Not in this take'], ['refused', 'c', 'Not in this take']]);
  await t.focus('pro-option[value=x]'); await t.key('ArrowDown'); is(await t.run(() => document.activeElement.value), 'y'); is(await t.get('#o', 'value'), 'x');
  await t.put(HTML('')); await t.focus('#a'); await t.key('Tab'); is(await t.focused(), 'pro-button#z');
});
test('a finger that starts on a tab scrolls the page, and along the bar the tabs', async () => {
  const send = await touchPage(); await t.put(`<div style="height:1600px;padding-top:300px"><pro-tabs id="t" order value="a" style="height:120px;width:240px">${'abcdefgh'.split('').map((k) => `<div tab="${k}" data-label="Tab ${k}"></div>`).join('')}</pro-tabs></div>`); await t.wait(60);
  const swipe = async (dx, dy) => { const p = await t.at('#t', '.tab[value=b]'); await send('Start', p); for (let i = 1; i <= 8; i += 1) { await send('Move', { x: p.x + dx * i / 8, y: p.y + dy * i / 8 }); await t.wait(16); } await send('End'); await t.wait(200); };
  await swipe(0, -120); assert.ok(await t.run(() => scrollY) > 60); const x = () => part('#t', '.tab[value=b]', (el) => el.getBoundingClientRect().x), from = await x(); await swipe(-60, 0); assert.ok(await x() < from - 20); eq(await changes(), []);
});
test('a finger that holds a button with more of its own sees no tip over it', async () => {
  const send = await touchPage(); const tip = () => t.run(() => Boolean(document.querySelector('[role=tooltip]:popover-open')));
  await t.put('<div style="padding:120px"><pro-button id="b" icon="play" label="Pen" more></pro-button></div>'); await hear('more'); await send('Start', await t.at('#b')); await t.wait(900); is(await tip(), false); is((await told('more')).length, 1); await send('End');
  await t.put('<div style="padding:120px"><pro-button id="b" icon="play" label="Pen"></pro-button></div>'); await send('Start', await t.at('#b')); await t.wait(900); is(await tip(), true); await send('End');
});
test('the search of a picker that stands in the page shows its focus', async () => {
  await t.put('<pro-picker id="k" inline label="Preset" style="width:300px"><pro-item value="a">Warm</pro-item><pro-item value="b">Low</pro-item></pro-picker>'); const ring = () => t.run(() => getComputedStyle(document.querySelector('#k').shadowRoot.querySelector('.find')).boxShadow); is(await ring(), 'none'); await t.click('#k', '.find input'); assert.match(await ring(), /inset/);
  is(await t.run(() => document.querySelector('#k').shadowRoot.querySelector('.foot').textContent.includes('2 choices')), true);
});
test('counts are written one way, and an arrow that is off is the colour of all that is off', async () => {
  await t.put(`<pro-tabs id="t" value="a" style="width:160px;height:80px">${'abcdef'.split('').map((k) => `<div tab="${k}" data-label="Tab ${k}" data-count="3"></div>`).join('')}</pro-tabs><pro-chip id="c" count="3">A</pro-chip>`); await t.wait(60);
  const look = (sel, inside) => t.run(([s, i]) => { const c = getComputedStyle(document.querySelector(s).shadowRoot.querySelector(i)); return [c.fontSize, c.fontFamily, c.color, c.backgroundColor]; }, [sel, inside]); eq(await look('#t', '.count'), await look('#c', '.many'));
  is(await t.run(() => { const b = document.querySelector('#t').shadowRoot.querySelector('.go:disabled'), probe = Object.assign(document.createElement('i'), { style: 'color: var(--pro-off)' }); b.append(probe); const same = getComputedStyle(b).color === getComputedStyle(probe).color; probe.remove(); return same; }), true);
});
test('a file has its label beside it, with a file in it and without', async () => {
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put('<div style="width:280px"><pro-file id="f" kind="field" label="Music" value="gone.wav" missing></pro-file></div>'); is(await part('#f', '.file'), 'gone.wav'); assert.ok(await part('#f', '.file', (el) => el.offsetWidth) > 50); assert.ok((await t.at('#f', '.name')).b <= (await t.at('#f', '.all')).t + 0.6);
  await t.run(() => { document.documentElement.dataset.proSize = 'mouse'; }); for (const more of ['value="mix.wav"', '']) { await t.put(`<div style="width:360px"><pro-file id="f" kind="field" label="Sound" ${more}></pro-file><pro-select id="s" label="Voice" value="a"><option value="a">A</option></pro-select></div>`); is(await part('#f', '.name'), 'Sound'); const f = await t.at('#f', '.name'), s = await t.at('#s', '.name'), box = await t.at('#f', '.all'); near(f.l, s.l); near(box.l, (await t.at('#s', '.box')).l); assert.match(await part('#f', '.all'), more ? /mix\.wav/ : /No file/); }
});
test('a place to drop in stays within its own box', async () => {
  for (const size of ['mouse', 'finger']) { await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put('<div style="width:340px"><pro-drop id="d" label="Drop sounds here" style="height:130px"></pro-drop></div>'); const d = await t.at('#d'); assert.ok(await t.run(() => { const h = document.querySelector('#d'), r = h.getBoundingClientRect(); return [...h.shadowRoot.querySelectorAll('.all, .all *')].every((el) => { const q = el.getBoundingClientRect(); return !q.height || (q.top >= r.top - 0.6 && q.bottom <= r.bottom + 0.6); }); }), `${size} ${d.h}`); }
});
test('a label over a block has one place and one size', async () => {
  await t.put('<div style="width:360px"><pro-options id="a" label="Where" value="x"><pro-option value="x">Here</pro-option></pro-options><pro-tiles id="b" label="Looks" value="x" size="80"><pro-tile value="x" label="One"></pro-tile></pro-tiles><pro-group id="c" down label="Size"><pro-chip>S</pro-chip></pro-group></div>'); const all = await t.run(() => [['#a', '.label'], ['#b', '.label'], ['#c', '.name']].map(([s, i]) => { const el = document.querySelector(s).shadowRoot.querySelector(i), c = getComputedStyle(el), r = document.createRange(); r.selectNodeContents(el); return [c.fontSize, c.color, Math.round(r.getBoundingClientRect().x - document.querySelector(s).getBoundingClientRect().x)]; })); eq(all[1], all[0]); eq(all[2], all[0]);
});
test('the number of a meter stands under its bars, and one in percent starts at its least', async () => {
  await t.put('<div style="display:flex;gap:30px;height:160px"><pro-meter id="a" level="-9" readout></pro-meter><pro-meter id="b" level="-9" readout marks="0 -12 -24"></pro-meter><pro-meter id="c" unit="%" min="0" max="100" taper="linear" readout></pro-meter></div>'); for (const id of ['#a', '#b']) { const bar = await t.at(id, '.bars'), n = await t.run((s) => { const el = document.querySelector(s).shadowRoot.querySelector('.read'), r = document.createRange(); r.selectNodeContents(el); const q = r.getBoundingClientRect(); return q.x + q.width / 2; }, id); near(bar.x, n, 1.5); }
  is((await part('#c', '.read')).trim(), '0%');
});
test('a meter begins where its number does, with one bar, with two and in LUFS', async () => {
  for (const size of ['mouse', 'finger']) {
    await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put('<div style="display:flex;gap:30px"><pro-meter id="a" level="-12.3" readout marks="0 -12 -24"></pro-meter><pro-meter id="b" level="-12.3" right="-14" readout marks="0 -12 -24"></pro-meter><pro-meter id="c" unit="LUFS" loudness="-12.5" integrated="-15.2" true-peak="-12.4" marks="0 -12 -24"></pro-meter><pro-meter id="d" level="-12.3" readout></pro-meter></div>'); await t.wait(60);
    for (const id of ['#a', '#b', '#c', '#d']) {
      // It is as wide as its letters are, which is read at twenty times the size: WebKit on Linux puts each on a whole pixel, and eight of them are two narrower then.
      const [by, bars] = await part(id, '.read', (el, host) => {
        const r = document.createRange(); r.selectNodeContents(el); const q = r.getBoundingClientRect(), m = host.getBoundingClientRect(), b = host.shadowRoot.querySelector('.bars').getBoundingClientRect(), mid = q.x + q.width / 2;
        const wide = Math.max(...[...el.children].map((n) => { const c = n.cloneNode(true); c.style.cssText = `position:absolute;white-space:nowrap;font-size:${parseFloat(getComputedStyle(n).fontSize) * 20}px`; el.append(c); const { width } = c.getBoundingClientRect(); c.remove(); return width / 20; }));
        return [Math.min(mid - wide / 2, b.left) - m.left, b.x + b.width / 2 - mid];
      });
      near(by, 0, 1.5); near(bars, 0, 1.5);
    }
  }
});
test('a star on a tile is a change, and is undone', async () => {
  await t.put(`<div style="width:500px">${tiles(2, 'stars value="v0"')}</div>`); await undo(); await t.page.mouse.move((await t.at('pro-tile[value=v0]')).x, (await t.at('pro-tile[value=v0]')).y); await t.click('pro-tile[value=v0]', '.star'); is(await t.get('pro-tile[value=v0]', 'star'), true); await t.run(() => window.h.undo()); is(await t.get('pro-tile[value=v0]', 'star'), false);
});
test('nothing went wrong on the way', async () => { await t.put(`${GROUP}${FEW}${MENU}`); eq(t.errors, []); });

test('a quiet button that is on and holds something open is as readable as one that is only on', async () => {
  await t.put('<pro-button id="a" kind="quiet" on>Sounds</pro-button><pro-button id="b" kind="quiet" on aria-expanded="true">Sounds</pro-button>');
  const drawn = (sel) => t.run((q) => { const c = getComputedStyle(document.querySelector(q).shadowRoot.querySelector('button')); return [c.backgroundColor, c.color]; }, sel); eq(await drawn('#b'), await drawn('#a'));
});

// ——— What is live and what failed says so in words

// Sharp enough to measure a letter: where the screen has one point to a pixel, all of it is drawn larger.
// Dark with a mouse and light under a finger, where a segment and a switch have less room for their words.
const HANDS = [['graphite', ''], ['paper', 'finger']];
const sharp = async (scheme, size) => { await t.open({ deviceScaleFactor: 3 }); if (await t.run(([s, z]) => { Object.assign(document.documentElement.dataset, { proScheme: s, ...(z && { proSize: z }) }); if (devicePixelRatio !== 1) return false; document.documentElement.style.setProperty('--pro-scale', 2.4); return true; }, [scheme, size])) await t.page.setViewportSize({ width: 900, height: 1800 }); };
const wide = (w, html) => `<div style="width:calc(${w}px * var(--pro-scale))">${html}</div>`;
// What a screen reader hears of all that have this role and this name and no other word in it: what is said beside the name.
const heard = (role, name) => t.page.getByRole(role, { name, exact: true }).evaluateAll((all) => all.map((el) => el.getAttribute('aria-description') ?? el.title));
// The first line of the tip that comes where a pointer rests, or nothing where none does.
const tip = async (sel, inside) => { const there = (on) => t.page.waitForFunction((want) => Boolean(document.querySelector('[role=tooltip]:popover-open')) === want, on, { timeout: 2500 }), p = await t.at(sel, inside); await t.page.mouse.move(3, await t.run(() => innerHeight - 10)); await there(false); await t.page.mouse.move(p.x - 2, p.y); await t.page.mouse.move(p.x, p.y); await there(true).catch(() => {}); return t.run(() => document.querySelector('[role=tooltip]:popover-open')?.shadowRoot.firstElementChild.innerText.split('\n')[0].trim() ?? ''); };
test('the part that is live says Live after its name, or by a sign in its corner where that has no room, cuts no name for it, and is heard once', async () => {
  for (const [scheme, size] of HANDS) for (const chosen of ['Screen', 'Camera']) {
    await sharp(scheme, size); const red = await t.colour('record');
    // In a row, in a row with no room for the word, on lines of their own, and there with no room for it either.
    for (const [w, word] of size ? [[300, 'Live'], [190, ''], [130, 'Live'], [90, '']] : [[300, 'Live'], [150, ''], [110, 'Live'], [78, '']]) {
      const where = `${scheme}, ${chosen} is chosen, ${w} wide`; await t.put(wide(w, `<pro-segment id="s" bare label="Show" value="${chosen}" live-value="Screen">${['Camera', 'Screen', 'Both'].map((o) => `<option>${o}</option>`).join('')}</pro-segment>`)); await t.wait(60);
      const [r] = await t.reads('#s'); is(r.text, `CameraScreen${word}Both`, where); assert.ok(r.least >= 4.5, `${where}: ${JSON.stringify(r)}`);
      const sign = await t.at('#s', '.live svg'), own = await t.at('#s', '.set button:nth-child(2)'), [dot] = await t.colours([[sign.x, sign.y]], 1, 1); assert.ok(alike(dot, red), `${where}: the sign is ${dot}`); if (!word) assert.ok(sign.x > own.r - own.w / 4 && sign.y < own.t + own.h / 3, `${where}: the sign is not in the corner`);
      eq([await heard('radio', 'Camera'), await heard('radio', 'Screen'), await heard('radio', 'Both')], [[''], ['Live'], ['']], where);
    }
  }
  // Where only the sign is there the tip says the word, of the one that is live now and no longer of the one that was.
  await t.run(() => { document.querySelector('#s').parentElement.style.width = 'calc(190px * var(--pro-scale))'; }); await t.wait(60); is(await tip('#s', '.set button:nth-child(2)'), 'Live'); await t.set('#s', { liveValue: 'Both' }); await t.wait(40); eq([await tip('#s', '.set button:nth-child(3)'), await tip('#s', '.set button:nth-child(2)')], ['Live', '']);
});
test('what failed says why: a switch in the place of Off, a button under its word, and in their tips where there is no room, and it is heard once', async () => {
  const WHY = 'The drive is full', LONG = 'The drive that this take is written to is full, and no other one is there', red = `failed="${WHY}"`, long = `failed="${LONG}"`, plain = (text) => text.replaceAll(' ', '');
  // The colour in the middle of the cross.
  const cross = async (id, part) => { const { x, y } = await t.at(`#${id}`, `${part} svg`); return (await t.colours([[x, y]], 1, 1))[0]; };
  for (const [scheme, size] of HANDS) {
    await sharp(scheme, size); await t.put(`${wide(360, `<pro-switch id="a" label="Record" ${red}></pro-switch><pro-switch id="l" label="Record" ${long}></pro-switch>`)}${wide(140, `<pro-switch id="n" label="Record" ${red}></pro-switch>`)}<br><br><br>
      <pro-button id="b" ${red}>Save</pro-button> <pro-button id="first" kind="first" ${red}>Save</pro-button> <pro-button id="on" on ${red}>Save</pro-button> <pro-button id="lit" look="lamp" lit ${red}>Save</pro-button> <pro-button id="large" size="large" ${red}>Save</pro-button>
      <pro-button id="small" size="small" ${red}>Save</pro-button> <pro-group label="Two"><pro-button id="two" ${red}>Save</pro-button><pro-button>Send</pro-button></pro-group><pro-bar><pro-button id="bar" ${red}>Save</pro-button></pro-bar>
      ${wide(260, `<pro-row label="Sound"><pro-switch id="rs" bare label="Sound" ${long}></pro-switch></pro-row><pro-row label="Send"><pro-button id="rb" ${long}>Send it</pro-button></pro-row>`)}`); await t.wait(100);
    // Its word is the app's own and stands on the page, so of a button only what the library says is read here.
    const all = Object.fromEntries((await t.reads('pro-switch, pro-button[id]')).map((r) => [r.el, r])); for (const r of Object.values(all)) assert.ok(r.least >= 4.5, `${scheme}: ${JSON.stringify(r)}`);
    is(all.a.text, `Record${plain(WHY)}`); is(all.n.text, 'Record', 'with no room for the reason none of it is there'); assert.ok((await t.at('#n', '.bad svg')).r <= (await t.at('#n', '.bad')).r + 0.6, 'with no room for a word the cross is cut');
    // What is too long for its place is cut, and stays inside of it, also in a row of a panel.
    for (const [id, part, from] of [['l', '.bad', 'RecordThedrivethat'], ['rs', '.bad', 'Thedrive'], ['rb', '.note', 'Thedrive']]) { assert.ok(all[id].text.startsWith(from) && all[id].text.length < plain(LONG).length, `${scheme}: ${all[id].text}`); const own = id === 'l' ? '#l' : `pro-row:has(#${id})`; assert.ok((await t.at(`#${id}`, part)).r <= (await t.at(own)).r + 0.6, `${scheme}, ${id}: it stands outside its place`); }
    // The cross is red, and on what is filled it has the ink of the fill.
    for (const [ids, part, colour] of [[['a', 'l', 'n', 'rs'], '.bad', 'danger'], [['b', 'large', 'small', 'two', 'bar', 'rb'], '.i', 'danger'], [['first', 'on', 'lit'], '.i', 'on-accent']]) for (const id of ids) { const seen = await cross(id, part); assert.ok(alike(seen, await t.colour(colour)), `${scheme}, ${id}: the cross is ${seen}`); }
    for (const id of ['b', 'first', 'on', 'lit', 'large']) { is(all[id].text, plain(WHY), `${scheme}, ${id}`); const [word, why, box] = [await t.at(`#${id}`, '.a'), await t.at(`#${id}`, '.note'), await t.at(`#${id}`)]; assert.ok(why.t >= word.b - 1 && why.b <= box.b + 0.6, `${scheme}, ${id}: it does not stand under its word`); }
    for (const id of ['small', 'two', 'bar']) is(all[id].text, '', `${scheme}, ${id}`);
    eq([await heard('switch', 'Record'), await heard('button', 'Save')], [[WHY, LONG, WHY], Array(8).fill(WHY)]);
  }
  const at = [['#l', '.way', LONG], ['#small', 'button', WHY], ['#two', 'button', WHY], ['#bar', 'button', WHY], ['#rb', 'button', LONG]]; for (const [sel, inside, why] of at) is(await tip(sel, inside), why, sel);
  // Once it is right again nothing says otherwise.
  await t.run(() => { for (const el of document.querySelectorAll('[failed]')) el.failed = ''; }); await t.wait(60); for (const [sel, inside] of at) is(await tip(sel, inside), '', sel);
  eq((await t.reads('#l, #b')).map((r) => r.text), ['RecordOff', '']); eq([await heard('switch', 'Record'), await heard('button', 'Save')], [['', '', ''], Array(8).fill('')]);
});
test('the second line, the key and the level on a lit lamp are in the ink of what is lit', async () => {
  for (const [scheme, size] of HANDS) {
    await sharp(scheme, size); await t.put('<pro-button id="a" look="lamp" lit note="4 bars" keys="m" level="1">Kick</pro-button>'); const [r] = await t.reads('#a'), bar = await t.at('#a', '.lvl'), [seen] = await t.colours([[bar.x, bar.y]], 1, 1);
    assert.ok(r.text.startsWith('4bars') && r.least >= 4.5, `${scheme}: ${JSON.stringify(r)}`); if (!size) is(r.text, '4barsM'); assert.ok(alike(seen, await t.colour('on-accent')), `${scheme}: the level is ${seen}`);
  }
});
