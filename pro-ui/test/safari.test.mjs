// What Safari does otherwise. On a Mac, an iPhone and an iPad a press gives the focus to no
// button, link or tick; no engine that runs here does so, so `asOnAMac` takes it from them as
// Safari does, and all that follows a click has to hold all the same. `MAC=1` runs every test so.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { asOnAMac, onPage } from './tools.mjs';
const t = onPage(), eq = assert.deepEqual, is = assert.equal;
if (!process.env.MAC) beforeEach(() => t.page.evaluate(asOnAMac));
// What has the focus, down to the part of a shadow root.
const deep = () => t.run(() => { let a = document.activeElement; while (a.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a.id || a.getRootNode().host?.id || a.localName; });

test('a press gives the focus to a button of ours, and the page is as Safari: an app\'s own gets none', async () => {
  await t.put(`<button id="own">Own</button><div tabindex="-1" id="around"><button id="in">In</button></div><pro-button id="b">Cut</pro-button><pro-check id="c" label="Loop"></pro-check>
    <pro-segment id="s" value="a"><option value="a">A</option><option value="b">B</option></pro-segment><pro-select id="l" value="a"><option value="a">A</option></pro-select><pro-panel heading="Grade"><button id="mine">Mine</button><label><input id="tick" type="checkbox">On</label></pro-panel><input id="i">`);
  await t.click('#own'); is(await deep(), 'body'); await t.click('#in'); is(await deep(), 'around');
  for (const id of ['b', 'c', 's', 'mine', 'tick', 'i']) { await t.click(`#${id}`); is(await deep(), id); }
  is(await t.run(() => document.querySelector('#tick').checked), true, 'and the press still does its work'); is(await t.get('#c', 'on'), true);
  await t.click('#own'); is(await deep(), 'body'); eq(t.errors, []);
});

test('no ring stands around what was clicked until a key goes down, also where the browser knows no focusVisible', async () => {
  const ring = (id) => t.run((i) => { const el = document.querySelector(`#${i}`).shadowRoot.activeElement; return el && getComputedStyle(el).outlineStyle; }, id);
  for (const old of [false, true]) {
    if (old) await t.run(() => { const { focus } = HTMLElement.prototype; HTMLElement.prototype.focus = function f(o) { focus.call(this, { preventScroll: o?.preventScroll }); }; });
    await t.put('<pro-button id="b">Cut</pro-button><pro-check id="c" label="Loop"></pro-check>');
    for (const id of ['b', 'c']) { await t.click(`#${id}`); is(await ring(id), 'none', id); }
    await t.key('Shift+Tab'); is(await ring('b'), 'solid'); is(await ring('c'), null);
  }
});

test('what a press opens or takes hold of has no ring either until a key goes down', async () => {
  const ring = () => t.run(() => { let a = document.activeElement; while (a.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return [a.getRootNode().host?.localName ?? a.localName, a.matches(':focus-visible') && !(a.localName === 'button' && getComputedStyle(a).outlineStyle === 'none')]; });
  await t.put(`<pro-button id="o">Export</pro-button><pro-button id="z">Delete</pro-button><pro-dialog id="d" heading="Export" modal><pro-slider id="s" label="Tail" value="40"></pro-slider><pro-button slot="foot" id="no" data-pro-close="no">Cancel</pro-button></pro-dialog>
    <pro-popover id="p" heading="Quantise"><pro-button slot="open" id="q">Quantise</pro-button><pro-slider label="Strength" value="80"></pro-slider></pro-popover>
    <pro-timeline id="tl" length="30" style="height:160px"><pro-lane label="A"><pro-clip id="k" label="One" start="0" end="20"></pro-clip></pro-lane></pro-timeline><pro-stage id="g" style="width:400px;height:220px"><pro-box id="x" label="Camera" x="20" y="20" w="40" h="40"></pro-box></pro-stage>`);
  await t.run(() => document.querySelector('#o').addEventListener('click', () => document.querySelector('#d').show()));
  await t.click('#o'); await t.wait(60); eq(await ring(), ['pro-slider', false], 'the field of a dialog'); await t.click('#no'); await t.wait(60); eq(await ring(), ['pro-button', false], 'and what opened it, on the way back');
  await t.click('#q'); await t.wait(60); eq(await ring(), ['pro-slider', false], 'the field of a popover'); await t.click('#q'); await t.wait(60);
  await t.run(() => document.querySelector('#z').addEventListener('click', () => window.ui.ProDialog.ask({ heading: 'Delete it?', yes: 'Delete', danger: true }))); await t.click('#z'); await t.wait(60); eq(await ring(), ['pro-button', false], 'the safe answer of a question, which the browser gives the focus itself'); await t.key('Escape'); await t.wait(60);
  for (const [sel, name] of [['#k', 'pro-clip'], ['#x', 'pro-box']]) { await t.click('#o'); await t.click('#no'); await t.click(sel); eq(await ring(), [name, false], sel); }
  await t.key('Tab'); await t.key('Shift+Tab'); is((await ring())[1], true, 'by the keys it has one'); await t.focus('#o'); await t.key('Enter'); await t.wait(60); eq(await ring(), ['pro-slider', true], 'also in what they open'); eq(t.errors, []);
});

test('after a click the keys go on from there', async () => {
  await t.put(`<pro-segment id="s" value="a"><option value="a">A</option><option value="b">B</option><option value="c">C</option></pro-segment><pro-tabs id="t" value="x" style="height:80px"><section tab="x" data-label="X">X</section><section tab="y" data-label="Y">Y</section><section tab="z" data-label="Z">Z</section></pro-tabs>
    <pro-panel id="p" heading="Grade"><p>In</p></pro-panel><pro-check id="c" label="Loop"></pro-check>`);
  await t.click('#s'); const at = await t.get('#s', 'value'); is(at, 'b'); await t.key('ArrowRight'); is(await t.get('#s', 'value'), 'c');
  await t.click('#t', '[role=tab]:nth-of-type(2)'); is(await t.get('#t', 'value'), 'y'); await t.key('ArrowRight'); is(await t.get('#t', 'value'), 'z');
  await t.click('#p', '.fold'); is(await t.get('#p', 'open'), false); await t.key('Enter'); is(await t.get('#p', 'open'), true);
  await t.click('#c'); is(await t.get('#c', 'on'), true); await t.key('Enter'); is(await t.get('#c', 'on'), false);
});

test('Space plays after a press on a button, a tick or a clip, as it does everywhere', async () => {
  await t.put('<pro-button id="b">Cut</pro-button><pro-check id="c" label="Loop"></pro-check><pro-timeline id="tl" length="30" style="height:160px"><pro-lane label="A"><pro-clip id="k" label="One" start="0" end="20"></pro-clip></pro-lane></pro-timeline>');
  await t.run(() => { window.ran = 0; ui.pageKeys().add({ keys: 'space', label: 'Play', run: () => { window.ran += 1; } }); });
  let n = 0; for (const id of ['b', 'c', 'k']) { await t.click(`#${id}`); await t.key('Space'); n += 1; is(await t.run(() => window.ran), n, id); }
});

test('the wheel turns what was clicked', async () => {
  await t.put('<pro-eq id="q" fields style="width:600px"><pro-band id="b" freq="1000" gain="0" q="1"></pro-band></pro-eq><pro-knob id="k" label="Gain" min="0" max="100" value="50"></pro-knob>');
  await t.click('#k'); await t.page.mouse.wheel(0, -100); await t.wait(60); assert.ok(await t.get('#k', 'value') > 50);
  await t.run(() => window.scrollTo(0, 0)); await t.click('#q', '.hs button'); const at = await t.at('#q', '.hs button'); await t.page.mouse.move(at.x, at.y); await t.page.mouse.wheel(0, -100); await t.wait(60); assert.notEqual(await t.get('#b', 'q'), 1);
});

test('what opens gives the focus back to what opened it, also to a button of the app that got none', async () => {
  await t.put(`<button id="own">Own</button><pro-button id="ours">Ours</pro-button><pro-dialog id="d" heading="Export" modal><pro-button id="in">Go</pro-button></pro-dialog><pro-palette id="p"></pro-palette>
    <pro-menu id="m"><pro-button slot="open" id="o">Edit</pro-button><pro-item>Cut</pro-item><pro-item>Copy</pro-item></pro-menu>`);
  await t.run(() => { for (const b of ['own', 'ours']) document.querySelector(`#${b}`).addEventListener('click', () => document.querySelector(window.opens).show()); });
  for (const what of ['#d', '#p']) for (const id of ['own', 'ours']) { await t.run((w) => { window.opens = w; }, what); await t.click(`#${id}`); await t.wait(40); assert.notEqual(await deep(), id); await t.key('Escape'); await t.wait(40); is(await deep(), id, `${what} from ${id}`); }
  await t.run(() => document.activeElement.blur()); await t.click('#o'); await t.wait(60); await t.key('ArrowDown'); await t.key('Escape'); await t.wait(40); is(await deep(), 'o'); eq(t.errors, []);
});

test('who says no to the press keeps the focus where it is', async () => {
  await t.put('<input id="i" value="words"><pro-button id="b">Bold</pro-button>'); await t.run(() => document.querySelector('#b').addEventListener('mousedown', (e) => e.preventDefault()));
  await t.click('#i'); await t.click('#b'); is(await deep(), 'i');
});

test('a press beside a button leaves what the browser does there, and what is dragged as a browser drags can go', async () => {
  await t.put('<pro-panel heading="Grade"><p id="t" style="user-select:text">Some words</p><button id="d" draggable="true">Drag</button></pro-panel><input id="i">');
  await t.run(() => { window.no = []; addEventListener('mousedown', (e) => window.no.push(e.defaultPrevented)); }); await t.click('#t'); is(await t.run(() => window.no.at(-1)), false);
});

test('a dialog, a question, a menu and a popover are only as high as what is in them', async () => {
  await t.put('<pro-dialog id="d" heading="Export" modal><p>One line.</p></pro-dialog><pro-menu id="m"><pro-button slot="open" id="o">Edit</pro-button><pro-item>Cut</pro-item><pro-item>Copy</pro-item></pro-menu>');
  const high = (sel, i) => t.run(([s, k]) => document.querySelector(s).shadowRoot.querySelector(k).getBoundingClientRect().height, [sel, i]);
  await t.run(() => document.querySelector('#d').show()); await t.wait(60); assert.ok(await high('#d', 'dialog') < 200, String(await high('#d', 'dialog'))); await t.key('Escape'); await t.wait(60);
  await t.click('#o'); await t.wait(60); const menu = await t.run(() => Math.max(...[...document.querySelector('#m').shadowRoot.querySelectorAll('[popover]')].map((p) => p.getBoundingClientRect().height))); assert.ok(menu > 20 && menu < 120, String(menu));
  // What stands beside a control too, and one with more than the window is high scrolls in itself, also once it is pinned.
  for (const [body, least, most] of [['<p>One line.</p>', 60, 130], ['<p>One line.</p>'.repeat(60), 400, 720]]) {
    await t.put(`<pro-popover id="p" heading="Grade" pin><pro-button slot="open">Open</pro-button><div>${body}</div></pro-popover>`); await t.run(() => document.querySelector('#p').show()); await t.wait(60); const tall = () => t.run(() => document.querySelector('#p').hold.getBoundingClientRect().height);
    const h = await tall(); assert.ok(h > least && h < most, String(h)); await t.run(() => document.querySelector('#p').hold.querySelector('.pin').click()); await t.wait(60); const after = await tall(); assert.ok(after > least && after < most, `pinned ${after}`);
  }
});

test('the Enter that ends a word being composed does nothing else, though Safari says it composes no more', async () => {
  await t.put('<pro-list id="l" label="Takes"><pro-line value="a" label="One"></pro-line></pro-list><input id="i">'); await t.run(() => { window.ran = 0; window.heard = []; ui.pageKeys().add({ keys: 'enter', label: 'Go', run: () => { window.ran += 1; } }); addEventListener('keydown', (e) => window.heard.push(e.isComposing)); });
  for (const code of [229, 13]) await t.run((keyCode) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode, bubbles: true, composed: true, cancelable: true })), code);
  eq(await t.run(() => window.heard), [true, false]); is(await t.run(() => window.ran), 1);
});

// Everywhere that a word can be composed: how it is opened, and what tells that nothing came of a key.
const COMPOSING = {
  'a dialog': ['<pro-dialog id="x" heading="Export"><input></pro-dialog>', () => document.querySelector('#x').show(), () => document.querySelector('#x').open],
  'the list of commands': ['<pro-palette id="x"></pro-palette>', () => document.querySelector('#x').show(), () => document.querySelector('#x').open],
  'the help': ['<pro-help id="x"></pro-help>', () => document.querySelector('#x').show(), () => document.querySelector('#x').shadowRoot.querySelector('dialog').open],
  'a question': ['<pro-ask id="x" text="Name?" field="Name" value="Take"><pro-button>Rename</pro-button></pro-ask>', () => document.querySelector('#x').ask(), () => document.querySelector('#x').$('.q').hidden],
  'a popover': ['<pro-popover id="x" heading="Grade" pin><pro-button slot="open">Open</pro-button><input></pro-popover>', () => document.querySelector('#x').show(), () => document.querySelector('#x').open],
  'one that is pinned': ['<pro-popover id="x" heading="Grade" pin><pro-button slot="open">Open</pro-button><input></pro-popover>', async () => { const x = document.querySelector('#x'); x.show(); await new Promise((r) => setTimeout(r, 40)); x.$('.pin').click(); }, () => document.querySelector('#x').open],
  'a drawer': ['<pro-drawer id="x" label="Media" below="9999" open><input></pro-drawer>', () => {}, () => document.querySelector('#x').open],
  'a panel': ['<pro-panel id="x" heading="Scopes" floating removable x="100" y="100" w="240" h="160"><input></pro-panel>', () => {}, () => `${document.querySelector('#x').getBoundingClientRect().x} ${window.said.length}`],
  'a page': ['<pro-pages id="x" value="a"><section page="a" heading="A">A</section><section page="b" heading="B"><input></section></pro-pages>', () => document.querySelector('#x').go('b'), () => document.querySelector('#x').value],
  'a number of a knob': ['<pro-knob id="x" label="Gain" value="5"></pro-knob>', () => { const k = document.querySelector('#x'); k.shadowRoot.querySelector('[role=slider]').focus(); k.shadowRoot.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true })); }, () => document.querySelector('#x').shadowRoot.activeElement?.localName],
  'a time': ['<pro-time id="x" time="5"></pro-time>', () => { const k = document.querySelector('#x'); k.shadowRoot.querySelector('.box').focus(); k.shadowRoot.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true })); }, () => document.querySelector('#x').shadowRoot.activeElement?.localName],
};
test('a key that belongs to a word being composed closes nothing and keeps nothing, wherever a field stands', async () => {
  const compose = (key) => t.run((k) => { let a = document.activeElement; while (a.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; const e = new KeyboardEvent('keydown', { key: k, keyCode: 229, bubbles: true, composed: true, cancelable: true }); a.dispatchEvent(e); return [a.localName, k !== 'Escape' && e.defaultPrevented]; }, key);
  for (const [name, [html, open, told]] of Object.entries(COMPOSING)) {
    await t.put(html); await t.run(open); await t.wait(80); await t.run(() => { const all = [...document.querySelectorAll('#at input')].filter((i) => i.checkVisibility()); if (all[0]) all[0].focus(); window.said = []; });
    const was = await t.run(told); for (const key of ['Enter', 'Escape', 'ArrowDown', 'ArrowLeft']) { eq(await compose(key), ['input', false], `${name}, ${key}`); await t.wait(20); is(await t.run(told), was, `${name}, ${key}`); }
    await t.key('Escape'); await t.wait(80); assert.notEqual(await t.run(told), was, `${name}: and Escape by itself does`);
  }
  eq(t.errors, []);
});

test('a list opens once at a press, also where a click does not say what made it', async () => {
  await t.put('<pro-menu id="m"><pro-button slot="open" id="o">Edit</pro-button><pro-item>Cut</pro-item></pro-menu>'); await t.run(() => addEventListener('click', (e) => Object.defineProperty(e, 'pointerType', { value: undefined }), true));
  await t.click('#o'); await t.wait(40); is(await t.get('#m', 'open'), true); await t.key('Escape'); await t.run(() => document.querySelector('#o').click()); await t.wait(40); is(await t.get('#m', 'open'), true, 'and by a click that no hand made');
});

test('two fingers on the trackpad zoom, as Safari tells it: by a gesture and not by a wheel', async () => {
  await t.put('<pro-timeline id="tl" length="60" zoom="20" style="height:160px"><pro-lane label="A"><pro-clip id="k" label="One" start="0" end="50"></pro-clip></pro-lane></pro-timeline>');
  const pinch = (sel, scales) => t.run(([s, all]) => { const el = document.querySelector(s), r = el.getBoundingClientRect(), no = []; for (const [type, scale] of [['gesturestart', 1], ...all.map((n) => ['gesturechange', n]), ['gestureend', all.at(-1)]]) no.push(!el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), { scale, rotation: 0, clientX: r.x + Math.min(r.width, 800) / 2, clientY: r.y + r.height / 2 }))); return no; }, [sel, scales]);
  eq(await pinch('#k', [1.5, 2]), [true, true, true, true], 'and the page itself does not zoom'); await t.wait(40); assert.ok(Math.abs(await t.get('#tl', 'zoom') - 40) < 0.5, String(await t.get('#tl', 'zoom')));
  await pinch('#k', [0.5]); await t.wait(40); assert.ok(Math.abs(await t.get('#tl', 'zoom') - 20) < 0.5);
});

test('disabled="false" is not off, read at once or later', async () => {
  await t.put('<pro-button id="a" disabled="false">A</pro-button><pro-knob id="k" disabled="false"></pro-knob><fieldset disabled><pro-knob id="f"></pro-knob></fieldset>'); await t.wait(30);
  eq(await t.run(() => ['a', 'k', 'f'].map((i) => document.querySelector(`#${i}`).matches('[aria-disabled=true], :disabled') || Boolean(document.querySelector(`#${i}`)._formOff))), [false, false, true]);
});

test('a frame that says nothing new of a clip costs WebKit nothing: a state is written once', async () => {
  await t.put('<pro-timeline id="tl" length="30" style="height:160px"><pro-lane label="A"><pro-clip id="k" label="One" start="0" end="20"></pro-clip></pro-lane></pro-timeline>');
  const n = await t.run(async () => { let n = 0; for (const k of ['add', 'delete']) { const f = CustomStateSet.prototype[k]; CustomStateSet.prototype[k] = function w(...a) { n += 1; return f.apply(this, a); }; } const tl = document.querySelector('#tl'); for (let i = 0; i < 20; i += 1) { tl.time = i / 10; await new Promise(requestAnimationFrame); } return n; });
  is(n, 0);
});

// WebKit throws the set of an element's states away when nobody holds it, and the next one it gives says that none is on.
test('a value that automation moved is as any other once a hand took over, also after the browser has cleared up what nobody holds', async () => {
  const all = ['knob', 'fader', 'slider', 'field', 'pad']; await t.put(all.map((n) => `<pro-${n} label="A" value="40"></pro-${n}>`).join('')); const say = (state) => t.run(([names, s]) => { for (const n of names) document.querySelector(`pro-${n}`).state = s; }, [all, state]).then(() => t.wait(60)), driven = () => t.run((names) => names.filter((n) => document.querySelector(`pro-${n}`).matches(':state(driven)')), all);
  eq(await driven(), []); await say('automated'); eq(await driven(), all);
  for (let i = 0; i < 4; i += 1) { await t.run(() => { for (let k = 0; k < 60; k += 1) window.junk = Array.from({ length: 50000 }, (_, n) => ({ n })); window.junk = null; }); await t.wait(60); }
  await say('automated overridden'); eq(await driven(), []); await say('automated'); eq(await driven(), all); await say(''); eq(await driven(), []);
});

test('what stands out of a clip is seen and pressed there, though WebKit cuts what it may leave undrawn at its own edge', async () => {
  await t.put(`<pro-timeline id="tl" length="600" zoom="20" style="height:160px"><pro-lane label="A"><pro-clip id="c" label="One" start="4" end="24"><pro-automation min="0" max="100"><pro-keyframe id="k" time="0" value="50"></pro-keyframe><pro-keyframe time="12" value="50"></pro-keyframe></pro-automation></pro-clip><pro-clip id="far" label="Far" start="500" end="520"></pro-clip></pro-lane>
    <pro-lane label="B"><pro-clip id="thin" label="Hit" start="8" end="8.01"></pro-clip></pro-lane></pro-timeline>`); await t.wait(60);
  const c = await t.run(() => document.querySelector('#c').getBoundingClientRect().toJSON()), k = await t.at('#k'), thin = await t.at('#thin'); assert.ok(Math.abs(k.x - c.x) < 1);
  await t.page.mouse.click(c.x - 4, k.y); is(await t.get('#k', 'selected'), true); await t.page.mouse.click(thin.x - 4, thin.y); is(await t.get('#thin', 'selected'), true);
  eq(await t.run(() => ['c', 'far'].map((i) => document.querySelector(`#${i}`).shadowRoot.querySelector('.bar').checkVisibility({ contentVisibilityAuto: true }))), [true, false], 'and what is out of sight is left undrawn');
});

// The colours of a small part of the page, one after the other.
const colours = async (x, y, width, height) => { const png = (await t.page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width, height } })).toString('base64'); return t.run(async ([b, w, h]) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), c = new OffscreenCanvas(w, h).getContext('2d'); c.drawImage(i, 0, 0); const d = c.getImageData(0, 0, w, h).data; return Array.from({ length: w * h }, (_, k) => [...d.slice(k * 4, k * 4 + 3)].join()); }, [png, width, height]); };

test('the dots of a path are dots, and the ring of a button at an edge is whole', async () => {
  await t.put('<pro-stage size="1920x1080" style="width:640px;height:360px"><pro-path points="20,50,0 80,50,2"></pro-path></pro-stage>'); await t.wait(60); const p = await t.at('pro-path'), line = await colours(p.x, p.y - 20, 1, 40);
  const other = line.filter((c) => c !== line[0]).length; assert.ok(other > 0 && other <= 8, `${other} of 40`);
  await t.put('<pro-words id="w" style="width:400px;height:160px"></pro-words>'); await t.run(() => { document.querySelector('#w').words = ['So', 'well', 'we', 'began'].map((text, i) => ({ text, start: i, end: i + 0.8, state: i === 1 ? 'proposed' : '' })); }); await t.wait(60);
  await t.click('#w', '.w[data-i="1"]'); await t.wait(40); await t.key('Tab'); is(await t.run(() => document.querySelector('#w').shadowRoot.activeElement.textContent), 'Take out'); const b = await t.at('#w', '.ask button'), at = await colours(b.x - b.w / 2 - 4, b.y - b.h / 2 + 3, 8, 1); is(at[2], at[6], at.join(' '));
});

test('what is around a mixer has nothing to scroll', async () => {
  await t.put('<div id="b" style="width:600px;height:400px;overflow:auto"><pro-mixer style="height:100%"><pro-strip id="a" label="Voice"></pro-strip><pro-strip label="Main" kind="master" wide></pro-strip></pro-mixer></div><div id="c" style="width:600px;height:400px;overflow:auto"><pro-mixer style="height:100%"><pro-strip label="Voice"></pro-strip></pro-mixer></div>'); await t.wait(60);
  for (const id of ['b', 'c']) eq(await t.run((i) => { const e = document.querySelector(`#${i}`); return [e.scrollWidth, e.scrollHeight]; }, id), [600, 400], id);
});

// A ResizeObserver whose work changes the size of what it hears tells the page of an error, in every
// engine: Safari's console is full of it, and an app that reports its errors reports that one too.
test('no element answers its own size so that the page hears of an error, alone or around another', async () => {
  await t.run(() => { window.loops = []; addEventListener('error', (e) => window.loops.push(e.message)); });
  const narrows = (html, sel, widths) => t.run(async ([h, s, all]) => {
    const next = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r))); document.querySelector('#at').innerHTML = h; await next(); await next(); window.loops.length = 0;
    const el = document.querySelector(s), at = []; for (const w of all) { const n = window.loops.length; if (typeof w === 'string') document.documentElement.dataset.proSize = w; else el.style.width = `${w}px`; await next(); if (window.loops.length > n) at.push(w); } return at;
  }, [html, sel, widths]);
  // Every part of the demo, in a column that is made narrower and wide again, and then in the sizes of a finger.
  const parts = readdirSync(new URL('../demo/parts/', import.meta.url)).filter((f) => f.endsWith('.html')).flatMap((f) => readFileSync(new URL(`../demo/parts/${f}`, import.meta.url), 'utf8').match(/<figure[\s\S]*?<\/figure>/g)); assert.ok(parts.length > 60, String(parts.length));
  for (const html of parts) eq(await narrows(`<div id="w" style="width:700px">${html}</div>`, '#w', [380, 240, 130, 260, 700, 'finger', 'mouse']), [], /<figcaption>(.*?)<\/figcaption>/.exec(html)?.[1]);
  // One that goes on to a second line makes what is around it higher, and that has work of its own.
  const inner = (slot = '') => `<div id="q" ${slot}><pro-segment value="a"><option value="a">First of all</option><option value="b">Second one</option><option value="c">Third one here</option></pro-segment></div>`;
  for (const html of [`<pro-panel heading="A">${inner()}</pro-panel>`, `<pro-group scrolls label="A">${inner()}</pro-group>`, `<pro-device kind="EQ">${inner()}</pro-device>`, `<pro-chain down><pro-device kind="EQ">${inner()}</pro-device></pro-chain>`, `<pro-list>${inner()}</pro-list>`, `<pro-strip label="A">${inner('slot="inserts"')}</pro-strip>`,
    `<pro-mixer style="height:400px"><pro-strip label="A" wide>${inner('slot="inserts"')}</pro-strip></pro-mixer>`, `<pro-log style="height:200px"><pro-entry by="me">${inner()}</pro-entry></pro-log>`, `<pro-compare>${inner('slot="a"')}</pro-compare>`, `<pro-bar>${inner()}</pro-bar>`, `<pro-pages value="a"><section page="a" heading="A">${inner()}</section></pro-pages>`]) eq(await narrows(`<div style="width:600px">${html}</div>`, '#q', [500, 240, 120, 500]), [], html.slice(0, 20));
  eq(t.errors.filter((e) => !/^ResizeObserver/.test(e)), []);
});

// What throws or costs in WebKit alone is found in what is written, not only where a test comes by.
test('nothing of the library is written in a way that WebKit does not take', () => {
  const src = new URL('../src/', import.meta.url), all = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(new URL(f, src), 'utf8')]), at = (re, but = []) => all.filter(([f, text]) => re.test(text) && !but.includes(f)).map(([f]) => f);
  eq(at(/\.outerHTML\s*=/), [], 'outerHTML of what stands right in a shadow root throws');
  eq(at(/[hv]0[`'"]/), [], 'a line of no length is no dot');
  eq(at(/:host\((?:[^()]|\([^()]*\))*:has\(/), [], 'a `:has()` on what the part itself is makes many of them slow to come');
  eq(all.filter(([, text]) => /scrollbar-width: none/.test(text) && !/::-webkit-scrollbar/.test(text)).map(([f]) => f), [], 'a bar that is hidden is so in a Safari before 18.2 too');
  eq(at(/\b(internals|this|el|clip|lane|tl)\??\.states\??\.(add|delete)\(/, ['core/element.js']), [], 'a state is written by inState');
  eq(at(/\binternals\??\.states\b|inState\([^,]*internals\b/i, ['core/element.js']), [], 'the element holds the set of its states itself');
});
