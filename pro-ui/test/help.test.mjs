// The help: the book, the tip that grows, Help mode, How do I…?, Show me, and what is learned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist, onPage, near } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, ok = assert.ok, is = assert.equal, clean = () => eq(t.errors, []);
const BOOK = {
  split: { label: 'Split', how: 'Cuts the clip at the playhead in two. Press {split}.', keys: '{split}', after: 'Drag one of the two.', where: 'The bar over the timeline', words: ['cut', 'razor'], picture: 'split', parts: { left: { label: 'Split and keep left', how: 'Keeps what is before the playhead.', keys: 'q' }, right: { label: 'Keep right' } } },
  gain: { label: 'Gain', how: 'Makes the voice louder or softer.', words: 'volume, loudness' },
  export: { label: 'Export', how: 'Writes the cut to a file.', keys: 'mod+e', first: 'Add a clip.' },
  fade: { label: 'Fade', how: 'Lets the sound come up slowly.', first: 'Choose a clip.' },
  tool: { label: 'Tools', how: 'Says what a press does.', parts: { razor: { label: 'Razor', how: 'Cuts a clip where it is pressed.' } } },
};
const book = () => t.run((b) => { window.off = window.ui.help.add(b); }, BOOK);
const PAGE = '<pro-button id="split" icon="cut" data-pro-help="split">Split</pro-button><pro-button id="mute" icon="mute" label="Mute"></pro-button><p id="p" style="margin:200px 0 0">x</p>';
// What stands over the page, wherever it was put: its role, its words, whether it is the card, and where it is.
const cards = () => t.run(() => {
  const all = [], walk = (root) => { for (const n of root.querySelectorAll('*')) { if (n.popover === 'manual' && n.shadowRoot && n.matches(':popover-open') && ['tooltip', 'group'].includes(n.getAttribute('role'))) { const r = n.getBoundingClientRect(), text = (x) => x.innerText.replace(/\s+/g, ' ').trim(), top = n.shadowRoot.firstElementChild, keys = top.querySelector('pro-keycap')?.keys; if (n.style.visibility !== 'hidden') all.push({ role: n.getAttribute('role'), label: n.getAttribute('aria-label'), kind: top.className.split(' ')[0], text: text(top), ...(keys && { keys }), buttons: [...n.shadowRoot.querySelectorAll('pro-button, button')].map((b) => b.textContent), l: r.left, t: r.top, r: r.right, b: r.bottom }); } if (n.shadowRoot) walk(n.shadowRoot); } };
  walk(document); return all;
});
const card = async () => (await cards()).find((c) => c.kind !== 'bar') ?? null, bar = async () => (await cards()).find((c) => c.kind === 'bar') ?? null;
const over = async (sel, part) => { const p = await t.at(sel, part); await t.page.mouse.move(p.x - 2, p.y); await t.page.mouse.move(p.x, p.y); };
const starts = (c, name) => ok(c?.text.startsWith(name), c?.text ?? 'there is no card');
const kbd = () => t.page.keyboard, rest = () => t.wait(620);
const apart = (c, r) => c.r <= r.l || c.l >= r.r || c.b <= r.t || c.t >= r.b, inWindow = (c, w = 900, h = 700) => c.l >= 0 && c.t >= 0 && c.r <= w && c.b <= h;
const help = (fn, ...a) => t.run(([f, x]) => window.ui.help[f](...x), [fn, a]), ids = async (...a) => (await help('find', ...a)).map((x) => x.id);
const rings = () => t.run(() => document.querySelectorAll('.pro-ring:popover-open').length);
// The ring, wherever it was put, is round this.
const rings2 = (sel) => t.run((s) => { let ring = null; const walk = (root) => { for (const n of root.querySelectorAll('*')) { if (n.className === 'pro-ring' && n.matches(':popover-open')) ring = n; if (n.shadowRoot) walk(n.shadowRoot); } }; walk(document); const a = ring?.getBoundingClientRect(), b = document.querySelector(s).getBoundingClientRect(); return Boolean(a && b.width) && Math.abs(a.left + 2 - b.left) < 2 && Math.abs(a.top + 2 - b.top) < 2; }, sel);
const touch = (o = {}) => t.open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 760 }, ...o });
const tap = async (sel, part) => { const p = await t.at(sel, part); await t.page.touchscreen.tap(p.x, p.y); };

// The book.
test('an entry is plain data, its parts have from the whole what they do not say, and a key is the one of now', async () => {
  await book(); const s = await help('get', 'split'); eq([s.label, s.keys, s.how, s.part, s.words], ['Split', 's', 'Cuts the clip at the playhead in two. Press S.', '', ['cut', 'razor']]);
  const l = await help('get', 'split.left'), r = await help('get', 'split.right'); eq([l.part, l.label, l.keys, l.where, l.after, l.picture], ['left', 'Split and keep left', 'q', 'The bar over the timeline', '', '']); eq([r.how, r.keys, r.after], [s.how, '', s.after]);
  is(await help('get', 'split.nothing'), null); is(await help('get', 'nothing'), null); eq((await help('all')).map((x) => x.id), ['split', 'split.left', 'split.right', 'gain', 'export', 'fade', 'tool', 'tool.razor']); eq((await help('get', 'gain')).words, ['volume', 'loudness']);
  await t.run(() => window.ui.setKeys({ split: 'mod+k' })); eq([(await help('get', 'split')).keys, (await help('get', 'split')).how], ['mod+k', 'Cuts the clip at the playhead in two. Press Ctrl+K.']);
  await t.run(() => { window.off(); window.ui.setKeys(); }); eq(await help('all'), []); clean();
});

test('the search knows endings, other words and whole names, and finds nothing where nothing fits', async () => {
  await book(); is((await ids('cutting a clip'))[0], 'split'); is((await ids('cut'))[0], 'split'); is((await ids('how do I make it louder'))[0], 'gain'); is((await ids('Loudness'))[0], 'gain'); is((await ids('fades'))[0], 'fade'); eq((await ids('razor')).slice(0, 2), ['tool.razor', 'split'], 'the label that was typed whole, and then what has it as another word'); is((await ids('keep left'))[0], 'split.left');
  is((await ids('spl'))[0], 'split', 'while it is typed'); is((await ids('exporting files'))[0], 'export'); eq(await ids('flux'), []); eq(await ids('how do I'), []); eq(await ids(''), []); is((await ids('clip', 2)).length, 2); clean();
});

test('a wish is a question too, and what was typed whole comes before what only has it somewhere', async () => {
  for (const ask of ['I want to export', 'I’d like to export', 'please export', 'Can you show me how to export?', 'help me to export']) is(await t.run((x) => window.ui.help.find(x)[0]?.id ?? null, ask), null, 'there is no book yet'); await book();
  await t.run(() => { window.ui.help.add({ age: { label: 'Age', how: 'Makes it sound old, as a tape does.', words: ['fade'] }, sounds: { label: 'Sounds', how: 'Says what sounds there are.', words: ['go', 'samples'] }, bed: { label: 'Fade a clip', how: 'Lets a clip come in softly.' }, blank: { how: 'Has no name.' } }); });
  for (const ask of ['I want to export', 'I’d like to export', 'please export', 'Can you show me how to export?', 'help me to export']) is((await ids(ask))[0], 'export', ask);
  eq((await ids('fade')).slice(0, 3), ['fade', 'bed', 'age'], 'the label, what has it in the label, and what has it as another word');
  await t.put('<pro-palette><pro-item value="go">Go to Sound</pro-item></pro-palette><pro-help></pro-help>'); const go = (await help('find', 'go to sound')).map((x) => x.label); is(go[0], 'Go to Sound', 'a command is not taken for the thing that it goes to');
  ok(!(await help('find', 'name')).some((x) => !x.label), 'what has no label is no line in the answers'); clean();
});

test('the search finds the commands of a palette, the keys of the page and its controls too', async () => {
  await book(); await t.put('<pro-palette label="Commands"><pro-item keywords="denoise" keys="n">Clean the voice</pro-item><pro-item>Split</pro-item></pro-palette><pro-panel heading="Echo"><pro-knob label="Feedback" id="k"></pro-knob></pro-panel>'); await t.run(() => window.ui.pageKeys().add({ keys: 'mod+j', label: 'Join the words', group: 'Words', run() {} }));
  const [c] = await help('find', 'denoise'); eq([c.label, c.keys, c.where], ['Clean the voice', 'n', 'Commands']); const [j] = await help('find', 'join'); eq([j.label, j.keys, j.where], ['Join the words', 'mod+j', 'Words']); const [k] = await help('find', 'feedback'); eq([k.label, k.where], ['Feedback', 'Echo']); ok(k.how.endsWith('.'));
  is((await help('find', 'split')).filter((x) => x.label === 'Split').length, 1, 'what the book names is found once'); eq(JSON.parse(JSON.stringify(k)), k); await help('show', 'Feedback'); is((await card()).text.startsWith('Feedback'), true); is(await rings(), 1); clean();
});

test('check() names what has no words, what the book lacks, and the words that break the rules', async () => {
  await t.run(() => window.ui.help.add({ a: { label: 'Cut the clip in two.', how: 'Just press Command Z. Then go. Then stop. Then wait.' }, b: { label: 'Good', how: 'Hold ⌥ and drag. Shift the clip with the option you want.' }, c: { label: 'No how', hwo: 'x', picture: 'nobody' } }));
  await t.put('<pro-button id="n" icon="cut"></pro-button><button id="q">Plain</button><pro-button id="y" data-pro-help="b">Good</pro-button><p data-pro-help="gone" id="g">x</p>');
  const all = await t.run(() => window.ui.help.check(document.querySelector('#at')).map((x) => ({ ...x, el: x.el?.id }))), of = (id) => all.filter((x) => x.id === id || x.el === id);
  eq(of('n').map((x) => x.lacks), ['label']); eq(of('q').map((x) => x.lacks), ['sentence']); eq(of('y'), []); eq(of('g').map((x) => [x.lacks, x.id]), [['entry', 'gone']]); eq(of('b'), []);
  eq(of('a').map((x) => x.breaks.split(' ').slice(0, 5).join(' ')), ['has a label of more', 'has a label with a', 'takes more than three sentences', 'says “simply” or “just”', 'writes a key out in']); is(of('c').length, 3); ok(of('c').some((x) => x.breaks.includes('hwo'))); clean();
});

test('what a server writes where words are meant is read as text, and one wrong entry spoils no other', async () => {
  const bad = { one: { label: 'View one', how: 'Shows it.', keys: 1 }, two: { label: true, how: 5 }, three: { label: 'Three', how: 'Shows it.', words: 5 }, four: { label: { a: 1 }, how: 'Shows it.', parts: 'no' }, five: null, six: { label: 'Six', how: 'Shows it.', open: 'adjust', first: 'Choose one.' }, cut: { label: 'Cut', how: 'Cuts it.' } };
  await t.run((b) => window.ui.help.add(b), bad); await t.put('<pro-help></pro-help>'); await t.key('Control+Shift+/'); is((await sheet()).open, true); await kbd().type('cut'); eq((await sheet()).names, ['Cut']); await t.key('Escape'); eq([(await help('get', 'one')).keys, (await help('get', 'two')).label, (await help('get', 'two')).how, (await help('get', 'four')).label], ['1', 'true', '5', '']); eq((await help('get', 'three')).words, ['5']);
  const said = (await t.run(() => window.ui.help.check().map((x) => [x.id, x.breaks]))), of = (id) => said.filter((x) => x[0] === id).map((x) => x[1]); eq(of('one'), []); eq(of('three'), []); eq(of('two'), ['has a label that is not text']); eq(of('four'), ['has a label that is not text']); eq(of('six'), ['has an open that is not a function']); eq(of('cut'), []);
  const s = await help('show', 'six'); is(s.shown, false); starts(await card(), 'Six Choose one.'); clean();
});

test('a picture is a word of the pictures or an address, and nothing else', async () => {
  const at = (picture) => t.run((x) => { const off = window.ui.help.add({ a: { label: 'A', how: 'Does a.', picture: x } }), said = window.ui.help.check().map((y) => y.breaks); off(); return said; }, picture); eq(await at('/img/a.png'), []); eq(await at('https://example.com/a.webp'), []); eq(await at('split'), []); eq(await at('nobody'), ['names a picture that nobody drew']); clean();
});

test('a command that the book has by another name is not found beside it, and one with no place says how it is run', async () => {
  await t.run(() => { window.ui.help.add({ undo: { label: 'Undo and redo', how: 'Takes back the last change.', keys: 'mod+z' }, all: { label: 'Choose all clips', how: 'Chooses them.', keys: 'mod+a, mod+shift+a' }, back: { label: 'Play backwards', how: 'Plays towards the start.', keys: '{back}' }, trim: { label: 'Begin here', how: 'Cuts off what comes before.', keys: '[' } }); window.ui.pageKeys().add({ keys: '[', label: 'Backward', group: 'Order', run() {} }); });
  await t.put('<button data-pro-help="undo" id="u">x</button><pro-palette label="Commands"><pro-item keys="mod+z">Undo</pro-item><pro-item keys="mod+a">Choose all</pro-item><pro-item>Use light colours</pro-item><pro-item keys="shift+f">Full window</pro-item></pro-palette><pro-help keep="t"></pro-help>'); await t.run(() => window.ui.pageKeys().add({ keys: 'back', label: 'Shuttle back', group: 'Play', run() {} }));
  eq(await ids('undo'), ['undo']); eq(await ids('choose all'), ['all']); ok((await ids('backward')).includes('Backward'), 'the key alone does not make it the same'); await t.run(() => window.ui.help.ask('undo')); await t.key('Enter'); await t.wait(150); is(await rings2('#u'), true); await t.key('Escape');
  const lone = async (q) => { await t.run((x) => window.ui.help.ask(x), q); await t.key('Enter'); await t.wait(120); const { text } = await card(); await t.key('Escape'); return text; }; ok((await lone('light colours')).startsWith('Use light colours Press Ctrl+K and choose it.')); ok((await lone('full window')).startsWith('Full window Press Shift+F.')); await t.run(() => window.ui.help.ask()); eq((await sheet()).names.slice(-3), ['Full window', 'Use light colours', 'Undo and redo'], 'and what was looked up is remembered'); clean();
});

test('what an app shows in its lanes, strips and boxes is no answer', async () => {
  await t.put('<pro-timeline label="Reel" length="20" style="height:120px;width:600px"><pro-lane label="Music"></pro-lane></pro-timeline><pro-strip label="Voice"></pro-strip><pro-stage style="width:200px;height:120px"><pro-box label="Logo"></pro-box></pro-stage><pro-knob label="Gain"></pro-knob>'); for (const q of ['music', 'voice', 'logo', 'reel']) eq(await ids(q), [], q); eq(await ids('gain'), ['Gain']); clean();
});

// The tip and the card.
test('the tip says the name and the key, grows into the card while ⌥ is held, and shrinks again', async () => {
  await book(); await t.put(PAGE); await over('#split'); await rest(); let c = await card(); is(c.role, 'tooltip'); is(c.kind, 'tip'); is(c.text, 'Split S Hold Alt for more'); eq(c.buttons, []);
  await kbd().down('Alt'); c = await card(); is(c.kind, 'card'); is(c.role, 'tooltip'); ok(/^Split Cuts the clip.*Next Drag one.*Where The bar/.test(c.text), c.text); is(c.keys, 's'); eq(c.buttons, []); ok(apart(c, await t.at('#split'))); ok(inWindow(c)); is(await t.run(() => [...document.querySelectorAll('[popover]')].some((n) => n.shadowRoot?.querySelector('svg[role=img][aria-label]'))), true);
  await kbd().up('Alt'); c = await card(); is(c.kind, 'tip'); is(c.text, 'Split S Hold Alt for more'); clean();
});

test('“Hold ⌥ for more” is said until it was done three times', async () => {
  await book(); await t.put(PAGE); await over('#split'); await rest(); for (let i = 0; i < 3; i += 1) { ok((await card()).text.includes('for more')); await kbd().down('Alt'); await kbd().up('Alt'); } is((await card()).text, 'Split S'); clean();
});

test('with no tip up ⌥ opens the card once it is held, of what is under the pointer, else of the focus', async () => {
  await book(); await t.put(PAGE); await over('#mute'); await kbd().down('Alt'); await t.wait(200); is(await card(), null); await t.wait(300); starts(await card(), 'Mute'); await kbd().up('Alt'); is(await card(), null);
  await t.page.mouse.move(880, 690); await t.focus('#split'); await t.wait(30); await t.key('Shift'); await t.page.mouse.move(870, 690); is(await card(), null); await kbd().down('Alt'); await t.wait(500); starts(await card(), 'Split'); await kbd().up('Alt'); clean();
});

test('another key, a press and a fast ⌥ are something else, and open no card', async () => {
  await book(); await t.put(PAGE); await over('#mute'); await kbd().down('Alt'); await t.wait(100); await kbd().press('x'); await t.wait(500); is(await card(), null); await kbd().up('Alt'); await over('#p'); await over('#mute');
  await kbd().down('Alt'); await t.wait(100); await t.page.mouse.down(); await t.wait(500); is(await card(), null); await t.page.mouse.up(); await kbd().up('Alt'); await kbd().down('Control'); await kbd().down('Alt'); await t.wait(500); is(await card(), null); await kbd().up('Alt'); await kbd().up('Control'); clean();
});

test('the card says why a thing is off and its value of now, and follows it', async () => {
  await book(); await t.put('<pro-knob id="k" label="Gain" value="-6" min="-60" max="12" unit="dB" default="0" data-pro-help="gain"></pro-knob><pro-button id="x" data-pro-help="export" disabled>Export</pro-button><pro-button id="w" data-pro-help="export" disabled why="It is exporting">Export</pro-button>');
  await over('#k'); await rest(); await kbd().down('Alt'); let c = await card(); ok(/^Gain −6 dB Makes the voice louder.*Back to 0 dB/.test(c.text), c.text); await t.set('#k', { value: -20 }); await t.wait(150); ok(/^Gain −20 dB/.test((await card()).text)); await kbd().up('Alt');
  await over('#x'); await rest(); await kbd().down('Alt'); ok((await card()).text.includes('Add a clip.'), 'what to do first'); await kbd().up('Alt'); await over('#w'); await rest(); is((await card()).text.includes('It is exporting'), true); await kbd().down('Alt'); c = await card(); ok(c.text.includes('It is exporting') && !c.text.includes('Add a clip.')); await kbd().up('Alt'); clean();
});

test('the value on a card is that of the thing, and not whether a part of it is chosen or pressed', async () => {
  await book(); await t.put(`<pro-timeline length="20" style="height:120px;width:600px"><pro-lane label="Far"><pro-clip label="Drone" start="0" end="20"><pro-automation id="a" label="Level" min="0" max="100" default="100" data-pro-help="gain"><pro-keyframe time="3" value="90"></pro-keyframe><pro-keyframe time="9" value="50"></pro-keyframe></pro-automation></pro-clip></pro-lane></pro-timeline>
    <pro-group id="g" label="Filter"><pro-button on>LP</pro-button><pro-button>HP</pro-button><span id="in">x</span></pro-group><pro-keyboard id="k" label="Keys" low="48" high="60" style="width:300px"></pro-keyboard><pro-switch id="s" label="Mirror" on></pro-switch><pro-row id="r" label="Ripple"><pro-switch on></pro-switch></pro-row>
    <pro-pad id="p" label="Space" x="-20" y="35" label-x="Wide" label-y="Deep" unit="%"></pro-pad><pro-info id="i"></pro-info>`);
  const says = (sel) => t.run((q) => new Promise((done) => { const ups = (n) => { const all = []; for (; n; n = n.assignedSlot ?? n.parentElement ?? n.getRootNode().host ?? null) all.push(n); return all; }, i = document.querySelector('#i'); i.meet(ups(document.querySelector(q))); setTimeout(() => done(i.shadowRoot.querySelector('.value').textContent.replace(/\s+/g, ' ')), 400); }), sel);
  for (const sel of ['#a', '#g', '#k']) is(await says(sel), '', sel); is(await says('#s'), 'On'); is(await says('#r'), 'On', 'the one switch in a row is the row'); is(await says('#p'), 'Wide −20% Deep 35%', 'both of its two'); clean();
});

test('a value that has no room beside the name on a card stands under it, and neither is broken', async () => {
  await book(); await t.put('<pro-timeline id="t" format="timecode" fps="25" length="60" style="height:160px"><pro-lane label="Camera"><pro-clip id="c" label="Camera take 1" start="0" end="18" data-pro-help="fade"></pro-clip></pro-lane></pro-timeline><pro-info id="i" style="width:240px"></pro-info><pro-knob id="k" label="Gain" value="-6" min="-60" max="12" unit="dB" data-pro-help="gain"></pro-knob>');
  const parts = (sel) => t.run((q) => new Promise((done) => { const i = document.querySelector('#i'); i.meet([document.querySelector(q)]); setTimeout(() => { const at = (s) => { const r = i.shadowRoot.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; }; done({ name: at('.name'), value: at('.value'), top: at('.top') }); }, 400); }), sel);
  let { name, value, top } = await parts('#c'); ok(name.h < 22 && value.h < 22, `each on one line: ${name.h} ${value.h}`); ok(value.t >= name.b - 1, 'under it'); near(value.l, name.l, 1);
  ({ name, value, top } = await parts('#k')); ok(value.t < name.b, 'with room it stands beside it'); near(value.r, top.r, 1); clean();
});

test('an entry wins over the words on the page, and a page with no book keeps them', async () => {
  await book(); await t.put('<button id="a" data-pro-help="split" data-pro-tip="Old|Old words|o" data-pro-info="Old">x</button><button id="b" data-pro-tip="Solo|Hears only this one|s">S</button>'); await over('#a'); await rest(); is((await card()).text, 'Split S Hold Alt for more');
  await over('#b'); await rest(); is((await card()).text, 'Solo S Hears only this one'); clean();
});

test('the only control in a thing with an entry is that thing, and one of several speaks for itself', async () => {
  await book(); await t.put('<div data-pro-help="gain" id="one"><pro-fader label="Level" id="f"></pro-fader></div><pro-panel heading="Voice" data-pro-help="gain"><pro-button id="m" icon="mute" label="Mute"></pro-button><pro-button id="s" icon="cut" label="Cut it"></pro-button><p id="q">words</p></pro-panel>');
  await over('#f'); await rest(); starts(await card(), 'Gain'); await over('#m'); await rest(); starts(await card(), 'Mute'); await over('#q'); await rest(); is(await card(), null, 'a panel has no tip at rest'); await kbd().down('Alt'); await t.wait(450); starts(await card(), 'Gain'); await kbd().up('Alt'); clean();
});

test('a choice of a segment has its own entry', async () => {
  await book(); await t.put('<pro-segment id="t" label="Tool" value="a" data-pro-help="tool"><option value="a">Select</option><option value="razor">Razor</option><option value="c" data-pro-help="fade">Fade</option></pro-segment>');
  await over('#t', '[value=razor]'); await rest(); starts(await card(), 'Razor'); await over('#t', '[value=c]'); await t.wait(100); starts(await card(), 'Fade'); await help('show', 'tool.razor'); await t.wait(50); const r = await t.at('.pro-ring'), b = await t.at('#t', '[value=razor]'); near(r.x, b.x, 1); near(r.y, b.y, 1); clean();
});

test('every element of the library can be explained, with an entry and without', async () => {
  await book(); const odd = await t.run(() => { const at = document.querySelector('#at'), odd = []; for (const name of Object.keys(window.ui.names)) for (const label of ['It', '']) for (const id of ['', 'gain']) { const el = document.createElement(name); if (id) el.dataset.proHelp = id; if (label) el.setAttribute('label', label); at.replaceChildren(el); const path = []; for (let n = el.shadowRoot?.querySelector('button') ?? el; n; n = n.parentNode ?? n.host) path.push(n); try { const it = window.ui.about(path), all = [it.label, it.what, ...[false, true].flatMap((finger) => it.gestures(finger).flat())]; if (all.some((x) => typeof x !== 'string') || (!it.what && window.ui.names[name].says)) odd.push([name, id]); } catch (e) { odd.push([name, id, e.message]); } } return odd; }); eq(odd, []); clean();
});

test('a button of an element is the part of its name, and what has no place of its own is shown on the whole', async () => {
  await t.run(() => window.ui.help.add({ lane: { label: 'Lane', how: 'Holds one kind of thing.', parts: { mute: { label: 'Mute a lane', how: 'Silences it.', keys: 'm' } } }, clip: { label: 'Clip', how: 'A piece of the voice.', parts: { trim: { label: 'Trim a clip', how: 'Makes it shorter.', first: 'Choose the clip.' } } }, undo: { label: 'Undo and redo', how: 'Takes back the last change.', parts: { redo: { label: 'Redo', how: 'Brings it back.' } } }, chain: { label: 'Effects', how: 'Change the voice.', parts: { power: { label: 'Effect on or off', how: 'Takes it out.' } } } }));
  await t.put('<pro-panel heading="Voice" id="pan"><pro-timeline length="20" style="height:120px;width:600px"><pro-lane label="Voice" controls="mute solo" data-pro-help="lane"><pro-clip id="c" label="One" start="0" end="8" data-pro-help="clip"></pro-clip></pro-lane></pro-timeline></pro-panel><pro-undo id="u" data-pro-help="undo"></pro-undo><pro-chain data-pro-help="chain"><pro-device id="d" label="EQ"></pro-device></pro-chain>'); await t.wait(100);
  await over('pro-lane', '[data-part=mute]'); await rest(); is((await card()).text, 'Mute a lane M Hold Alt for more'); await kbd().down('Alt'); eq([(await card()).text, (await card()).keys], ['Mute a lane Off Silences it.', 'm'], 'and none of the gestures of the lane'); await kbd().up('Alt'); await over('#d', '.power'); await t.wait(100); starts(await card(), 'Effect on or off'); await over('#u', '.redo'); await t.wait(100); ok(/^Redo Nothing to redo/.test((await card()).text));
  await t.run(() => { document.querySelector('#u').history = Object.assign(new window.ui.ProUndoStack(document.querySelector('#at')), {}); document.querySelector('#u').history.push({ label: 'Cut the pause', undo() {}, redo() {} }); document.querySelector('#u').history.undo(); }); await over('#d', '.power'); await t.wait(40); await over('#u', '.redo'); await t.wait(100); ok(/^Redo Cut the pause/.test((await card()).text), 'a name of now says more');
  await over('#u', '.undo'); await rest(); ok(/^Undo Ctrl\+Z/.test((await card()).text)); await kbd().down('Alt'); ok(/^Undo .*Takes back the last change\. Part of Undo and redo$/.test((await card()).text), 'with no part of its own in the book it says what such a button does, and what it is a part of'); await kbd().up('Alt');
  await t.set('#pan', { open: false }); await t.wait(40); await help('show', 'lane.mute'); await t.wait(150); const r = await t.at('.pro-ring'), m = await t.at('pro-lane', '[data-part=mute]'); near(r.x, m.x, 1); near(r.w, m.w + 4, 1); const s = await help('show', 'clip.trim'); is(s.shown, true); await t.wait(80); is(await rings2('#c'), true); ok(/^Trim a clip Choose the clip\. Makes it shorter\./.test((await card()).text)); clean();
});

test('two things of one name in two shadow roots are each explained where they are, and the one that is seen is shown', async () => {
  await book(); await t.run(() => { customElements.define('my-box', class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<button data-pro-help="split" style="width:60px;height:30px">x</button><button data-pro-help="gain" style="width:60px;height:30px">y</button>'; } }); });
  await t.put('<my-box id="a" style="display:none"></my-box><my-box id="b" style="display:block"></my-box><my-box id="c" style="display:block;margin-top:80px"></my-box>'); await over('#c', 'button'); await rest(); let c = await card(); starts(c, 'Split'); near((c.l + c.r) / 2, (await t.at('#c', 'button')).x, 60); ok(c.t > (await t.at('#c', 'button')).b);
  await over('#c', 'button + button'); await t.wait(100); starts(await card(), 'Gain'); await help('show', 'split'); await t.wait(50); const r = await t.at('.pro-ring'), b = await t.at('#b', 'button'); near(r.x, b.x, 1); near(r.y, b.y, 1); clean();
});

test('a card and its ring go when the thing leaves the page', async () => {
  await book(); await t.put(PAGE); await over('#split'); await rest(); await kbd().down('Alt'); ok(await card()); await t.run(() => document.querySelector('#split').remove()); await t.wait(260); is(await card(), null); await kbd().up('Alt'); await t.put(PAGE); await help('show', 'split'); is(await rings(), 1); await t.run(() => document.querySelector('#split').remove()); await t.wait(260); is(await rings(), 0); is(await card(), null); clean();
});

test('a card stands inside the window and not over its thing, in every corner and in a small window', async () => {
  await book(); await t.open({ viewport: { width: 320, height: 480 } }); await book();
  for (const at of ['left:4px;top:4px', 'right:4px;top:4px', 'left:4px;bottom:4px', 'right:4px;bottom:4px', 'left:130px;top:220px']) { await t.put(`<button id="b" data-pro-help="fade" style="position:fixed;width:50px;height:30px;${at}">x</button>`); await help('show', 'fade'); const c = await card(); ok(inWindow(c, 320, 480), at); ok(apart(c, await t.at('#b')), at); await t.key('Escape'); }
  await t.put('<div id="b" data-pro-help="fade" style="position:fixed;inset:0">x</div>'); await help('show', 'fade'); ok(inWindow(await card(), 320, 480), 'over a thing as large as the window it stands in a corner'); clean();
});

test('what is in a dialog or a menu is explained there, and a menu stays open', async () => {
  await book(); await t.put('<pro-dialog id="d" heading="Cut" modal><pro-button id="s" data-pro-help="split">Split</pro-button></pro-dialog><pro-menu id="m"><pro-button slot="open" id="o">Open</pro-button><pro-item id="i" data-pro-help="fade">Fade</pro-item><pro-item>Other</pro-item></pro-menu><pro-help></pro-help>');
  await t.run(() => document.querySelector('#d').show()); await t.wait(50); await over('#s'); await t.key('Control+/'); await t.wait(50); starts(await card(), 'Split'); await t.key('Alt'); await t.wait(50); const c = await card(); is(c.role, 'group'); await t.page.mouse.click(c.r - 40, c.b - 24); await t.wait(50); is((await card())?.role === 'group', false, 'its button is pressed inside the dialog'); is(await t.get('#d', 'open'), true); await t.key('Escape'); await t.wait(30); await t.run(() => document.querySelector('#d').close());
  await t.click('#o'); await t.wait(300); await over('#i'); await t.key('Control+/'); await t.wait(50); starts(await card(), 'Fade'); await t.key('Alt'); await t.wait(30); await t.key('Escape'); await t.wait(30); is(await t.get('#m', 'open'), true, 'Escape lets the card go first'); is(await card(), null); await t.key('Escape'); is(await t.get('#m', 'open'), false); clean();
});

test('a line of a list has its own tip or none, and the card says what the list is', async () => {
  await book(); await t.put('<pro-list label="Layers" data-pro-help="gain" style="width:140px"><pro-line id="a" value="a" label="Short"></pro-line><pro-line id="b" value="b" label="tiles: who is here, and media under headings" eye></pro-line></pro-list>');
  await over('#a'); await rest(); is(await card(), null); await kbd().down('Alt'); await t.wait(450); starts(await card(), 'Gain'); await kbd().up('Alt'); await over('#b', '.name'); await rest(); starts(await card(), 'tiles: who is here, and media under headings'); await t.page.mouse.move(880, 690); await over('#b', '[data-part=hide]'); await rest(); starts(await card(), 'Hide'); clean();
});

test('anything can say why it is off, or what its value is', async () => {
  await book(); await t.put('<button id="off" disabled data-pro-help="split" data-pro-says="Choose a clip first.">Split</button><button id="on" data-pro-help="gain" data-pro-says="−6 dB">Gain</button><div id="own" role="button" tabindex="0" aria-disabled="true" data-pro-tip="Send|Sends it" data-pro-says="Write something first.">x</div>');
  await over('#off'); await rest(); is((await card()).text, 'Split S Choose a clip first. Hold Alt for more'); await kbd().down('Alt'); ok(/^Split Choose a clip first\. Cuts the clip/.test((await card()).text)); await kbd().up('Alt'); await over('#on'); await rest(); is((await card()).text, 'Gain −6 dB Hold Alt for more'); await kbd().down('Alt'); ok(/^Gain −6 dB Makes the voice/.test((await card()).text)); await kbd().up('Alt');
  await over('#own'); await rest(); starts(await card(), 'Send Write something first.'); await kbd().down('Alt'); is((await card()).text, 'Send Write something first. Sends it'); await kbd().up('Alt'); await t.focus('#own'); is(await t.run(() => document.querySelector('#own').getAttribute('aria-description')), 'Write something first. Sends it'); clean();
});

test('a split is its line, and what lies empty beside it explains nothing', async () => {
  await book(); await t.put('<pro-split data-pro-help="gain" style="position:fixed;inset:0"><div slot="a" id="a"></div><div slot="b"></div></pro-split><pro-help on></pro-help>'); await t.page.mouse.move(200, 300); await t.page.mouse.move(204, 300); is(await card(), null); await over('pro-split', '.line'); starts(await card(), 'Gain'); let r = await t.at('.pro-ring'); ok(r.w < 12, `the ring is on the line: ${r.w}`);
  await t.key('Escape'); is((await help('show', 'gain')).shown, true); r = await t.at('.pro-ring'); ok(r.w < 12); clean();
});

test('from an element to a part inside it, by the pointer and by the keys, each part is explained', async () => {
  await t.run(() => window.ui.help.add({ strip: { label: 'Strip', how: 'One sound of the mix.', parts: { mute: { label: 'Mute a strip', how: 'Silences it.' } } } })); await t.put('<pro-strip id="s" label="Voice" controls="mute solo" data-pro-help="strip" tabindex="0" style="height:300px"></pro-strip><pro-help on></pro-help>'); await t.wait(60);
  const s = await t.at('#s'); await t.page.mouse.move(s.l + 3, s.b - 3); await t.page.mouse.move(s.l + 4, s.b - 3); starts(await card(), 'Strip'); await over('#s', '[data-part=mute]'); starts(await card(), 'Mute a strip'); await t.page.mouse.move(890, 690); await t.focus('#s'); await t.key('Shift'); await t.run(() => document.querySelector('#s').blur()); await t.focus('#s'); starts(await card(), 'Strip'); for (let i = 0; i < 8 && !(await card())?.text.startsWith('Mute'); i += 1) await t.key('Tab'); starts(await card(), 'Mute a strip'); clean();
});

test('⌥ says nothing while a button of the pointer is down, also in a drag of the app’s own', async () => {
  await book(); await t.put('<input type="range" id="r" data-pro-help="gain">'); await over('#r'); await t.page.mouse.down(); const p = await t.at('#r'); await t.page.mouse.move(p.x + 20, p.y); await kbd().down('Alt'); await t.wait(550); is(await card(), null); await kbd().up('Alt'); await t.page.mouse.up(); await kbd().down('Alt'); await t.wait(500); starts(await card(), 'Gain'); await kbd().up('Alt'); clean();
});

// A screen reader.
test('what has the focus is described by what it does, unless it has words of its own', async () => {
  await book(); await t.put('<button id="a" data-pro-help="split">Split</button><button id="b" data-pro-help="split" aria-label="Scissors">x</button><button id="c" data-pro-help="split" aria-description="Mine">x</button><pro-button id="d" data-pro-help="gain">Gain</pro-button><pro-button id="e">Plain</pro-button>');
  const said = (sel) => t.run((s) => { const el = document.querySelector(s); el.focus(); return (el.shadowRoot?.activeElement ?? el).getAttribute('aria-description'); }, sel);
  is(await said('#a'), 'Cuts the clip at the playhead in two. Press S.', 'the name is its own already'); is(await said('#b'), 'Split. Cuts the clip at the playhead in two. Press S.'); is(await t.run(() => document.querySelector('#a').getAttribute('aria-description')), null, 'and it is put back after'); is(await said('#c'), 'Mine'); is(await said('#d'), 'Makes the voice louder or softer.'); is(await said('#e'), null); clean();
});
test('a button of a zoom is read by its name and not by what the whole does, and works by the keys', async () => {
  const now = () => t.run(() => { const b = document.querySelector('pro-zoom').$('.now'); return [b.textContent, b.getAttribute('aria-description')]; }), zoom = '<pro-timeline id="tl" length="20" zoom="200" style="height:120px;width:600px"><pro-lane label="Music"></pro-lane></pro-timeline>', land = () => t.run(() => document.querySelector('pro-zoom').$('.now').focus());
  await t.put(`<pro-zoom for="tl"></pro-zoom>${zoom}`); await t.wait(60); await land(); let [far, said] = await now(); ok(far !== '1×', far); is(said, null);
  await t.run(() => window.ui.help.add({ zoom: { label: 'Zoom', how: 'Shows more or less of the time.' } })); await t.put(`<pro-zoom for="tl" data-pro-help="zoom"></pro-zoom>${zoom}`); await t.wait(60); await land(); [far, said] = await now(); ok(far !== '1×', far); is(said, null); await t.key('Enter'); await t.wait(60); eq(await now(), ['1×', 'All of it is in view']); clean();
});

// Help mode.
test('in Help mode the card is there at once with a ring, and a press still presses', async () => {
  await book(); await t.put(`${PAGE}<pro-help></pro-help>`); await t.run(() => { window.pressed = 0; document.querySelector('#split').addEventListener('click', () => { window.pressed += 1; }); }); await t.run(() => document.querySelector('pro-help').addEventListener('change', (e) => { window.turned = e.detail; })); await over('#split'); await t.key('Control+/'); is(await t.get('pro-help', 'on'), true); eq(await t.run(() => window.turned), { from: { on: false }, to: { on: true }, prop: 'on' });
  starts(await card(), 'Split'); is(await rings(), 1); const r = await t.at('.pro-ring'), b = await t.at('#split'); near(r.x, b.x, 1); near(r.w, b.w + 4, 1); eq((await bar()).buttons, ['Done']); const foot = await bar(); ok(foot.t > 600); await t.run(() => document.body.append(Object.assign(document.createElement('pro-hints'), { style: 'position:fixed;left:0;right:0;bottom:0' }))); await over('#p'); await over('#split'); ok((await bar()).b < (await t.at('pro-hints')).t, 'over the line of hints'); await t.run(() => document.querySelector('pro-hints').remove()); await t.page.mouse.click(foot.l + 30, foot.t + 12); ok((await bar()).b < 80, 'a press on the bar sends it to the other end'); await over('#split');
  await over('#mute'); starts(await card(), 'Mute'); await over('#split'); await t.click('#split'); is(await t.run(() => window.pressed), 1); await t.wait(150); is(await card(), null, 'and what was pressed is not covered'); await over('#p'); await over('#split'); ok(await card());
  await t.key('Control+/'); is(await t.get('pro-help', 'on'), false); is(await card(), null); is(await bar(), null); is(await rings(), 0); clean();
});

test('Help mode is no step of undo, and leaves the work as it was kept', async () => {
  await book(); await t.put(`<div id="app">${PAGE}<pro-help></pro-help></div>`); await t.run(() => { window.past = new window.ProUndoStack(document.querySelector('#app')); }); const now = () => t.run(() => ({ undo: window.past.canUndo, clean: window.past.clean }));
  await t.key('Control+/'); is(await t.get('pro-help', 'on'), true); await t.key('Control+/'); eq(await now(), { undo: null, clean: true }); await t.key('Control+z'); is(await t.get('pro-help', 'on'), false); clean();
});

test('in Help mode a list and a menu that a press opened are not covered by a card, and a line of them has its own', async () => {
  await book(); await t.run(() => { window.ui.help.add({ blend: { label: 'Blend', how: 'Mixes it.' }, eq: { label: 'EQ', how: 'Makes tones louder.' }, warm: { label: 'Warm it', how: 'Makes it warm.' }, name: { label: 'Name a clip', how: 'Gives the clip another name.', keys: 'f2', words: ['rename'] } }); });
  await t.put('<pro-select label="Blend" data-pro-help="blend" style="width:200px;margin:20px 300px"><option>Normal<option>Screen<option>Overlay</pro-select><pro-chain label="Effects" style="width:800px"><pro-device label="EQ" value="a" data-pro-help="eq"><pro-item slot="menu" data-pro-help="warm">Warm</pro-item></pro-device></pro-chain><p id="p">x</p><pro-help></pro-help>'); await t.key('Control+/');
  const list = () => t.run(() => { const p = document.querySelector('pro-select').shadowRoot.querySelector('.pop:popover-open')?.getBoundingClientRect(); return p && { l: p.left, t: p.top, r: p.right, b: p.bottom }; });
  await over('pro-select', '.open'); starts(await card(), 'Blend'); await t.click('pro-select', '.open'); await t.wait(150); const box = await list(); ok(box); is(await card(), null, 'the press that gives it the focus asks nothing');
  await over('#p'); await t.page.mouse.move(box.l + 28, box.b - 14); await t.page.mouse.move(box.l + 30, box.b - 12); await t.wait(50); const c = await card(); starts(c, 'Blend'); ok(apart(c, box), 'beside its list'); await t.key('Escape'); await t.key('Escape'); if (!(await t.get('pro-help', 'on'))) await t.key('Control+/');
  const at = (words) => t.run((w) => { const m = document.querySelector('pro-device').shadowRoot.querySelector('pro-menu'), el = w ? [...m.querySelectorAll('pro-item')].find((x) => x.textContent === w) : m.querySelector('hr'), a = el.getBoundingClientRect(), all = [...m.querySelectorAll('pro-item')].map((x) => x.getBoundingClientRect()); return { x: a.x + a.width / 2, y: a.y + a.height / 2, menu: { l: Math.min(...all.map((x) => x.left)), t: Math.min(...all.map((x) => x.top)), r: Math.max(...all.map((x) => x.right)), b: Math.max(...all.map((x) => x.bottom)) } }; }, words);
  await t.click('pro-device', '[data-part=more]'); await t.wait(150);
  for (const [words, says] of [['Rename', 'Rename Gives it another name.'], ['Remove', 'Remove Takes it away.'], ['Warm', 'Warm it Makes it warm.'], ['', 'More for EQ']]) { const a = await at(words); await t.page.mouse.move(a.x - 2, a.y); await t.page.mouse.move(a.x, a.y); await t.wait(50); const now = await card(); starts(now, says); ok(apart(now, a.menu), `${says} is beside the menu`); }
  clean();
});

test('⌥ keeps the card, Tab goes into its buttons once and out again, and each Escape ends one thing', async () => {
  await book(); await t.put(`<button id="was">was</button>${PAGE}<button id="z">z</button><pro-help agent></pro-help>`); await t.focus('#was'); await over('#split'); await t.key('Control+/', 'Alt'); let c = await card(); is(c.role, 'group'); is(c.label, 'Split'); eq(c.buttons, ['Ask the agent', 'Close']);
  await over('#mute'); starts(await card(), 'Split'); const text = () => t.run(() => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a?.getRootNode().host?.textContent.trim() || a?.id; });
  await t.key('Tab'); is(await text(), 'Ask the agent'); await t.key('Tab'); is(await text(), 'Close'); await t.key('Tab'); is(await text(), 'was'); await t.key('Tab'); is(await text(), 'Split', 'the next Tab goes on'); is((await card()).role, 'group');
  await t.key('Escape'); is(await card(), null); is(await t.get('pro-help', 'on'), true); await t.key('Escape'); is(await t.get('pro-help', 'on'), false); clean();
});

test('Ask the agent on a card says which, and is off with its reason', async () => {
  await book(); await t.put(`${PAGE}<pro-help agent></pro-help>`); await t.run(() => { window.asked = []; document.addEventListener('ask', (e) => window.asked.push(e.detail)); }); await over('#split'); await t.key('Control+/', 'Alt', 'Tab', 'Enter'); eq(await t.run(() => window.asked), [{ text: 'How do I use “Split”?', id: 'split' }]);
  await t.key('Escape'); await t.set('pro-help', { agentWhy: 'Sign in first' }); await over('#p'); await over('#split'); await t.key('Alt', 'Tab', 'Enter'); is(await t.run(() => window.asked.length), 1); clean();
});

test('with the keys alone Help mode explains what has the focus', async () => {
  await book(); await t.put(`<button id="was">was</button>${PAGE}<pro-help></pro-help>`); await t.focus('#was'); await t.key('Control+/', 'Tab'); starts(await card(), 'Split'); is(await rings(), 1); await t.key('Tab'); starts(await card(), 'Mute'); await t.key('Alt', 'Tab', 'Enter'); is(await card(), null); await t.key('Escape'); is(await t.get('pro-help', 'on'), false); clean();
});

test('a finger in Help mode has a tap explained and not done, with the card in reach of the thumb', async () => {
  await touch(); await book(); await t.put(`<pro-button id="top" data-pro-help="split">Split</pro-button><div style="height:560px"></div><pro-button id="low" data-pro-help="gain">Gain</pro-button><pro-knob id="k" label="Turn" value="10" style="display:block"></pro-knob><pro-help></pro-help>`);
  await t.run(() => { window.did = []; for (const type of ['pointerdown', 'mousedown', 'click', 'focusin']) document.querySelector('#at').addEventListener(type, (e) => window.did.push(type)); document.querySelector('pro-help').on = true; }); is((await bar()).text, 'Tap what you want explained. Done'); await t.run(() => { window.did = []; });
  await tap('#top'); let c = await card(); starts(c, 'Split'); eq(await t.run(() => window.did), []); eq(await t.order(), []); eq(c.buttons, ['Done']); is(await bar(), null, 'the card has the button'); ok(c.b > 740 && c.b <= 760 && c.l >= 0 && c.r <= 390); ok(await t.run(() => { const all = [...document.querySelectorAll('[role=group][popover]')].flatMap((n) => [...n.shadowRoot.querySelectorAll('pro-button')]); return all.every((b) => b.getBoundingClientRect().height >= 40); }));
  await t.page.touchscreen.tap(c.l + 30, c.t + 20); is(await card(), null, 'a tap on the card itself puts it away, so that what lies under it can be reached'); await tap('#low'); c = await card(); starts(c, 'Gain'); ok(apart(c, await t.at('#low')), 'it goes over what lies at the foot'); ok(c.t >= 0); await tap('#k'); is(await t.get('#k', 'value'), 10);
  c = await card(); await t.page.touchscreen.tap(c.r - 40, c.b - 30); await t.wait(50); is(await t.get('pro-help', 'on'), false); is(await card(), null); await tap('#top'); ok((await t.run(() => window.did)).includes('click'), 'and after it a tap works again'); clean();
});

test('on a phone on its side the card stands beside a thing that it would cover', async () => {
  await touch({ viewport: { width: 844, height: 390 } }); await book(); await t.put('<div id="box" data-pro-help="split" style="position:absolute;left:560px;top:40px;width:260px;height:300px">x</div><pro-help on></pro-help>'); await tap('#box'); await t.wait(80);
  const c = await card(), b = await t.at('#box'); starts(c, 'Split'); ok(apart(c, b), JSON.stringify([c, b])); ok(inWindow(c, 844, 390)); eq(c.buttons, ['Done']); clean();
});

test('with a finger one card takes the place of the other, and the bar covers none of its buttons', async () => {
  await touch(); await book(); await t.put(`${PAGE}<pro-help></pro-help>`); await t.run(() => window.ui.help.show('export')); await t.wait(80); const alone = await card(); ok(alone.buttons.includes('Close')); eq((await help('check')).map((x) => x.id), ['Mute'], 'the buttons of the help are no controls of the app');
  await t.set('pro-help', { on: true }); await t.wait(80); is(await card(), null, 'what stood alone goes'); await tap('#split'); await t.wait(80); is((await cards()).filter((x) => x.kind === 'card').length, 1); clean();
});

test('a finger that scrolls in Help mode scrolls, and has nothing explained', async () => {
  await touch(); await book(); await t.put('<pro-button id="top" data-pro-help="split">Split</pro-button><div style="height:3000px"></div><pro-help on></pro-help>'); const cdp = await t.context.newCDPSession(t.page), at = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
  await at('touchStart', 500); for (let y = 480; y > 200; y -= 20) await at('touchMove', y); await at('touchEnd'); await t.wait(100); ok(await t.run(() => scrollY > 100)); is(await card(), null); clean();
});

test('a finger that holds still reads the name with no word of a key', async () => {
  await touch(); await book(); await t.put(PAGE); const cdp = await t.context.newCDPSession(t.page), p = await t.at('#split'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] }); await t.wait(700); is((await card()).text, 'Split S'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await t.wait(30); is(await card(), null); clean();
});

test('a card that is kept goes with a press elsewhere, and stays at one on its thing', async () => {
  await book(); await t.put(`${PAGE}<pro-help></pro-help>`); await over('#split'); await t.key('Control+/', 'Alt'); is((await card()).role, 'group'); await t.click('#split'); is((await card())?.role, 'group'); await t.page.mouse.click(700, 500); is(await card(), null); is(await t.get('pro-help', 'on'), true); clean();
});

test('in a dialog that has the page to itself the bar is pressed there, and what is told is told there', async () => {
  await book(); await t.put(`<pro-dialog id="d" heading="Cut" modal><pro-button id="s" data-pro-help="split">Split</pro-button></pro-dialog><dialog id="n"><p style="width:300px;height:100px">own</p></dialog><pro-help></pro-help>`);
  const told = () => t.run(() => { let el = null; const walk = (root) => { for (const n of root.querySelectorAll('*')) { if (n.getAttribute('aria-live') === 'polite' && n.style.position === 'fixed') el = n; if (n.shadowRoot) walk(n.shadowRoot); } }; walk(document); return [el.textContent, Boolean(el.closest('dialog:modal'))]; });
  for (const [open, sel] of [[() => document.querySelector('#d').show(), '#d'], [() => document.querySelector('#n').showModal(), '#n']]) { await t.run(open); await t.wait(60); await t.key('Control+/'); await t.wait(60); const [words, within] = await told(); ok(words.startsWith('Point at') && within, `${words} ${within}`); const b = await bar(); await t.page.mouse.click(b.r - 20, (b.t + b.b) / 2); is(await t.get('pro-help', 'on'), false, `Done over ${sel}`); is(await bar(), null); is(await t.get(sel, 'open'), true); await t.wait(60); eq(await told(), ['Help mode is off.', true]); await t.run((x) => document.querySelector(x).close(), sel); await t.wait(40); }
  await t.key('Control+/'); await t.run(() => document.querySelector('#d').show()); await t.wait(80); await t.run(() => document.querySelector('#d').close()); await t.wait(80); ok(await bar(), 'and it comes back out of one that closes'); clean();
});

test('Help mode that a finger turned on waits for a tap', async () => {
  await touch(); await book(); await t.put('<pro-bar data-pro-help="tool"><pro-button>One</pro-button><button id="was" data-pro-help="gain">x</button></pro-bar><pro-help></pro-help>'); await t.focus('#was'); await t.run(() => window.ui.help.show('gain')); await t.run(() => window.ui.help.ask()); await t.wait(60); await tap('pro-help', '.point'); await t.wait(700); is(await t.get('pro-help', 'on'), true); is(await card(), null); is(await rings(), 0); await tap('#was'); starts(await card(), 'Gain'); clean();
});

// How do I…?
const sheet = () => t.run(() => { const r = document.querySelector('pro-help').shadowRoot; return { open: r.querySelector('dialog').open, heads: [...r.querySelectorAll('.head')].map((x) => x.textContent), names: [...r.querySelectorAll('.item .name')].map((x) => x.textContent), lit: r.querySelector('.at .name')?.textContent ?? r.querySelector('.at')?.textContent, none: r.querySelector('.none')?.innerText, agent: r.querySelector('.agent')?.innerText.trim(), buttons: [...r.querySelectorAll('.item')].slice(0, 1).flatMap((x) => [...x.querySelectorAll('pro-button')].map((b) => b.textContent)) }; });
test('How do I…? lists what fits as it is typed, and Enter shows it', async () => {
  await book(); await t.put(`<button id="was">was</button>${PAGE}<pro-help></pro-help>`); await t.focus('#was'); await t.key('Control+Shift+/'); is((await sheet()).open, true); is(await t.get('pro-help', 'open'), true); await kbd().type('cut'); let s = await sheet(); is(s.names[0], 'Split'); is(s.lit, 'Split'); eq(s.buttons, ['Show me']); is(s.agent, undefined);
  await t.key('ArrowDown'); is((await sheet()).lit, s.names[1]); await t.key('ArrowUp', 'ArrowUp'); is((await sheet()).lit, s.names.at(-1)); await t.key('ArrowDown'); is(await t.run(() => { const r = document.querySelector('pro-help').shadowRoot, i = r.querySelector('input'); return r.getElementById(i.getAttribute('aria-activedescendant')).getAttribute('aria-label'); }), 'Split. S. Cuts the clip at the playhead in two. Press S.');
  await t.run(() => { window.said = []; document.querySelector('pro-help').addEventListener('closed', (e) => window.said.push({ type: 'closed', full: e.detail })); document.addEventListener('closed', () => window.said.push({ type: 'closed', full: 'it came up' })); }); await t.key('Enter'); await t.wait(100); is((await sheet()).open, false); eq(await t.said('closed'), [{ type: 'closed', how: 'picked', value: 'split' }]); is(await rings(), 1); starts(await card(), 'Split'); is(await t.focused(), 'button#was'); clean();
});

test('How do I…? says that nothing fits with one thing to try, and Escape gives the focus back', async () => {
  await book(); await t.put('<button id="how" data-pro-ask>How do I…?</button><button id="two" data-pro-ask="louder">x</button><pro-help></pro-help>'); await t.click('#how'); is((await sheet()).open, true); await kbd().type('flux capacitor'); const s = await sheet(); eq(s.names, []); ok(/Nothing fits “flux capacitor”\.\s+Try one word .*“Split”/.test(s.none), s.none); await t.key('Enter', 'Escape'); is((await sheet()).open, false); is(await t.focused(), 'button#how');
  await t.click('#two'); eq((await sheet()).names, ['Gain']); await t.key('Escape'); await t.key('Control+Shift+/'); is((await sheet()).open, true); await t.key('Control+Shift+/'); is((await sheet()).open, false); clean();
});

test('the agent is asked in the words that were typed, and is off with its reason', async () => {
  await book(); await t.put('<pro-help agent></pro-help>'); await t.run(() => { window.asked = []; document.addEventListener('ask', (e) => window.asked.push(e.detail)); window.ui.help.ask('make a teaser'); }); let s = await sheet(); is(s.agent, 'Ask the agent how'); await t.key('End'); while ((await sheet()).lit !== 'Ask the agent how') await t.key('ArrowDown'); await t.key('Enter'); eq(await t.run(() => window.asked), [{ text: 'How do I make a teaser' }]); is((await sheet()).open, false);
  await t.run(() => window.ui.help.ask('cut')); eq((await sheet()).buttons, ['Ask the agent', 'Show me']); await t.key('Shift+Enter'); eq(await t.run(() => window.asked[1]), { text: 'How do I use “Split”?', id: 'split' });
  await t.set('pro-help', { agentWhy: 'Sign in first' }); await t.run(() => window.ui.help.ask('zzz')); s = await sheet(); ok(s.agent.includes('Sign in first')); await t.key('Enter'); is(await t.run(() => window.asked.length), 2); is((await sheet()).open, true);
  await t.set('pro-help', { agentWhy: '' }); for (const q of ['How do I zz', 'how can I  zz?', 'I want to zz', 'why is it zz']) { await t.run((x) => { window.ui.help.ask(x); const r = document.querySelector('pro-help').shadowRoot; r.querySelector('.agent').click(); }, q); } eq(await t.run(() => window.asked.slice(2).map((x) => x.text)), ['How do I zz', 'How do I zz?', 'How do I zz', 'why is it zz'], 'said once, and not before another question'); clean();
});

test('the sheet of the help has no tip over it, and its description is its own', async () => {
  await book(); await t.put('<pro-help></pro-help>'); await help('ask', 'cut'); await rest(); is(await card(), null); const said = () => t.run(() => document.querySelector('pro-help').shadowRoot.querySelector('input').getAttribute('aria-description')); is(await said(), 'Enter shows where it is.'); await over('pro-help', '.x'); await rest(); starts(await card(), 'Close'); clean();
});

test('help.ask() works on a page with no pro-help, and goes out of Help mode', async () => {
  await book(); await t.put(PAGE); await t.run(() => window.ui.help.ask('split')); is((await sheet()).open, true); is((await sheet()).lit, 'Split'); await t.key('Escape'); await t.key('Control+/'); is(await t.get('pro-help', 'on'), true); await t.key('Control+Shift+/'); is(await t.get('pro-help', 'on'), false); is((await sheet()).open, true); clean();
});

test('in How do I…? the key of Help mode does what its button does', async () => {
  await book(); await t.put(`${PAGE}<pro-help></pro-help>`); await t.key('Control+Shift+/', 'Control+/'); is((await sheet()).open, false); is(await t.get('pro-help', 'on'), true); ok(await bar()); clean();
});

test('the two lists of How do I…? have their names, and what came of the typing is told once it rests', async () => {
  await book(); await t.put('<pro-help></pro-help>'); await help('ask'); const groups = () => t.run(() => [...document.querySelector('pro-help').shadowRoot.querySelectorAll('[role=listbox] > [role=group]')].map((g) => [g.getAttribute('aria-label'), g.querySelectorAll('[role=option]').length])); eq(await groups(), [['Not tried yet', 5]]);
  await t.run(() => { window.told = []; new MutationObserver((all) => { for (const m of all) if (m.target.getAttribute?.('aria-live') && m.target.textContent) window.told.push(m.target.textContent); }).observe(document.querySelector('pro-help').shadowRoot, { childList: true, subtree: true }); });
  await kbd().type('flux', { delay: 30 }); await t.wait(1150); eq(await t.run(() => window.told), ['Nothing fits. Try one word for what you want to do.']); is(await t.run(() => document.querySelector('pro-help').shadowRoot.querySelector('input').getAttribute('aria-expanded')), 'false'); for (let i = 0; i < 4; i += 1) await t.key('Backspace'); await kbd().type('louder'); await t.wait(1150); eq((await t.run(() => window.told)).slice(1), ['1 answer']); clean();
});

test('of two pro-help the last that came is the one of the page, and one that was only lent leaves', async () => {
  await book(); await t.put(PAGE); await help('ask'); await t.key('Escape'); await t.run(() => document.querySelector('#at').insertAdjacentHTML('beforeend', '<pro-help id="own" agent></pro-help>')); is(await t.run(() => document.querySelectorAll('pro-help').length), 1); await over('#split'); await t.key('Control+/'); is(await t.get('#own', 'on'), true); starts(await card(), 'Split'); await t.key('Escape');
  await t.run(() => document.querySelector('#at').insertAdjacentHTML('beforeend', '<pro-help id="two"></pro-help>')); await t.key('Control+/'); eq([await t.get('#own', 'on'), await t.get('#two', 'on')], [false, true]); await t.key('Control+/'); const keys = () => t.run(() => window.ui.pageKeys().entries.filter((k) => k.group === 'Help').length); is(await keys(), 2); await t.run(() => document.querySelector('#two').remove()); is(await keys(), 2); await t.key('Control+/'); is(await t.get('#own', 'on'), true); ok(await bar()); clean();
});

// Show me.
const shown = async (id, sel, part) => { const s = await help('show', id); await t.wait(350); is(s.shown, true, id); const r = await t.at('.pro-ring'), b = await t.at(sel, part); near(r.x, b.x, 1.5); near(r.y, b.y, 1.5); ok(b.t >= 0 && b.b <= 700 && b.w > 0, `${id} is in view`); const c = await card(); ok(apart(c, b), id); await t.key('Escape'); is(await rings(), 0); };
test('Show me opens the tab, the folded panel, the page, the line and the drawer a thing is in, and presses nothing', async () => {
  await book(); await t.put(`<div style="height:900px"></div><pro-tabs value="a" style="height:300px"><section tab="a" data-label="A">a</section><section tab="b" data-label="B"><pro-panel heading="Voice" id="pan"><pro-button id="split" data-pro-help="split">Split</pro-button></pro-panel></section></pro-tabs><details><summary>More</summary><button id="g" data-pro-help="gain">Gain</button></details><pro-pages style="height:200px"><div page="one">one</div><div page="two"><button id="x" data-pro-help="export">Export</button></div></pro-pages><pro-list label="Tree"><pro-line value="1" label="One" parent id="l1"><pro-line value="2" label="Two" id="l2" data-pro-help="fade"></pro-line></pro-line></pro-list>`);
  await t.set('#pan', { open: false }); await t.set('#l1', { open: false }); await t.run(() => { window.pressed = 0; document.addEventListener('click', () => { window.pressed += 1; }); });
  await shown('split', '#split'); is(await t.get('pro-tabs', 'value'), 'b'); await shown('gain', '#g'); await shown('export', '#x'); await help('show', 'export'); eq((await card()).text, 'Export Writes the cut to a file.', 'and it has no gestures of the page it lies in'); await t.key('Escape'); await shown('fade', '#l2'); is(await t.run(() => window.pressed), 0); clean();
});

test('Show me opens a popover, a menu, a menu in a menu and a closed dialog', async () => {
  await book(); await t.put('<pro-popover id="pop"><pro-button slot="open" id="po">Open</pro-button><button id="g" data-pro-help="gain">Gain</button></pro-popover><pro-menu id="m"><pro-button slot="open" id="mo">Menu</pro-button><pro-item>First</pro-item><pro-item>More<pro-item id="i" data-pro-help="split">Split</pro-item></pro-item></pro-menu><pro-dialog id="d" heading="Send"><button id="x" data-pro-help="export">Export</button></pro-dialog><dialog id="n"><button id="f" data-pro-help="fade">Fade</button></dialog>');
  await help('show', 'gain'); await t.wait(80); is(await rings2('#g'), true); await t.key('Escape', 'Escape'); await help('show', 'split'); await t.wait(80); is(await rings2('#i'), true, 'in a menu in a menu'); await t.key('Escape', 'Escape', 'Escape'); await help('show', 'export'); await t.wait(80); is(await rings2('#x'), true); await t.key('Escape'); await t.run(() => document.querySelector('#d').close()); await help('show', 'fade'); await t.wait(80); is(await rings2('#f'), true); clean();
});


test('Show me of a tool that has no room in its bar is its line under More', async () => {
  await book(); await t.put(`<pro-bar id="b" style="width:150px">${['One', 'Two', 'Three'].map((n) => `<pro-button>${n}</pro-button>`).join('')}<pro-button id="s" data-pro-help="split">Split</pro-button><pro-button data-pro-help="export" disabled>Export</pro-button></pro-bar>`); await t.wait(100); await help('show', 'export'); await t.wait(80); ok((await cards()).some((x) => /^Export Add a clip\./.test(x.text)), 'and it says why it is off'); await t.key('Escape', 'Escape'); await help('show', 'split'); await t.wait(80); is(await rings2('#b'), false); const c = await cards(); ok(c.some((x) => x.text.startsWith('Split'))); is(await t.run(() => { const p = document.querySelector('#b').shadowRoot, ring = p.querySelector('.pro-ring').getBoundingClientRect(), row = [...p.querySelectorAll('.item')].find((x) => x.textContent.includes('Split')).getBoundingClientRect(); return Math.abs(ring.top + 2 - row.top) < 2; }), true); clean();
});

test('Show me of a thing that others leave no room says so, and rings nothing', async () => {
  await book(); await t.put(`<div style="height:100px;display:flex;flex-direction:column;overflow:hidden"><p style="flex:none;height:100px;margin:0">x</p><div style="flex:1;min-height:0;overflow:auto"><button data-pro-help="gain" style="display:block">Gain</button></div></div><pro-help></pro-help>`);
  const was = await help('show', 'gain'); is(was.shown, false); ok(/larger window/.test(was.first), was.first); is(await rings(), 0); ok((await card()).buttons.includes('Close')); clean();
});

test('Show me brings a thing on the page by the entry’s own way, and stands alone where there is none', async () => {
  await t.run(() => window.ui.help.add({ late: { label: 'Late', how: 'Comes later.', open: () => setTimeout(() => { document.querySelector('#at').innerHTML = '<button id="l" data-pro-help="late">Late</button>'; }, 120) }, fade: { label: 'Fade', how: 'Comes up slowly.', first: 'Choose a clip.' } }));
  is((await help('show', 'late')).shown, true); is(await rings2('#l'), true); await t.key('Escape'); const s = await help('show', 'fade'); eq([s.shown, s.first, s.label], [false, 'Choose a clip.', 'Fade']); let c = await card(); ok(/^Fade Choose a clip\. Comes up slowly\./.test(c.text), c.text); is(c.role, 'group'); eq(c.buttons, ['Close']); is(await rings(), 0); await t.page.mouse.click(5, 600); await t.wait(100); ok(await card(), 'it stays until it is put away'); await t.key('Tab', 'Enter'); is(await card(), null); is(await help('show', 'nothing of that name'), null); clean();
});

test('Show me rings for eight seconds, or until the thing is pressed, with the words it was given', async () => {
  await book(); await t.put(PAGE); await over('#p'); await t.page.clock.install(); await t.run(() => { window.ui.help.show(document.querySelector('#split'), 'Press this first'); }); await t.page.clock.runFor(200); is(await rings(), 1); starts(await card(), 'Press this first'); await t.page.clock.runFor(7000); is(await rings(), 1); await t.page.clock.runFor(1500); is(await rings(), 0); is(await card(), null);
  await t.run(() => { window.ui.help.show('split'); }); await t.page.clock.runFor(200); is(await rings(), 1); await t.click('#split'); is(await rings(), 0); clean();
});

test('Show me takes away what covers the thing, asks before it loses anything, and says so where that has to be done first', async () => {
  await book(); await t.put(`<pro-button id="split" data-pro-help="split" style="position:fixed;left:420px;top:330px">Split</pro-button><pro-dialog id="d" heading="Settings"><p style="width:300px;height:200px">Words</p></pro-dialog><dialog id="n" aria-label="Own"><p style="width:300px;height:200px">own</p></dialog><pro-help></pro-help>`);
  await t.run(() => document.querySelector('#d').show()); await t.wait(60); is((await help('show', 'split')).shown, true); is(await t.get('#d', 'open'), false); is(await rings2('#split'), true); await t.key('Escape');
  await t.run(() => { const d = document.querySelector('#d'); window.asks = 0; d.addEventListener('beforeclose', (e) => { window.asks += 1; e.preventDefault(); }); d.show(); }); await t.wait(60); let s = await help('show', 'split'); eq([s.shown, s.first, await t.run(() => window.asks)], [false, 'Close Settings first.', 1]); is(await rings(), 0); starts(await card(), 'Split Close Settings first.'); await t.key('Escape'); await t.run(() => document.querySelector('#d').close());
  await t.run(() => document.querySelector('#n').showModal()); s = await help('show', 'split'); eq([s.shown, s.first], [false, 'Close Own first.']); is(await t.get('#n', 'open'), true); await t.key('Escape'); await t.run(() => document.querySelector('#n').close()); await help('ask', 'x'); is((await help('show', 'split')).shown, true); is((await sheet()).open, false); is(await rings2('#split'), true); clean();
});

test('a part is shown on the one that has it, the selected one first, and what to do first is not said of that', async () => {
  await t.run(() => window.ui.help.add({ lane: { label: 'Lane', how: 'Holds things.', parts: { mute: { label: 'Mute a lane', how: 'Silences it.' } } }, clip: { label: 'Clip', how: 'A piece.', parts: { fade: { label: 'Fade a clip', how: 'Comes up slowly.', first: 'Choose the clip.' }, level: { label: 'Level of a clip', how: 'Louder or softer.' } } } }));
  await t.put('<pro-timeline length="20" style="height:200px;width:600px"><pro-lane id="one" label="Titles" data-pro-help="lane" style="--pro-lane:56px"><pro-clip id="a" label="A" start="0" end="8" data-pro-help="clip"></pro-clip></pro-lane><pro-lane id="two" label="Music" controls="mute" data-pro-help="lane"><pro-clip id="b" label="B" start="0" end="5" level-line data-pro-help="clip"></pro-clip><pro-clip id="c" label="C" start="6" end="12" data-pro-help="clip" selected></pro-clip></pro-lane></pro-timeline>'); await t.wait(80);
  const at = async (sel, part) => { const r = await t.at('.pro-ring'), b = await t.at(sel, part); near(r.x, b.x, 1.5); near(r.y, b.y, 1.5); }; await help('show', 'lane.mute'); await at('#two', '[data-part=mute]'); await help('show', 'clip.fade'); is(await rings2('#c'), true); is((await card()).text, 'Fade a clip Comes up slowly.'); await t.set('#c', { selected: false }); await help('show', 'clip.fade'); is(await rings2('#a'), true); starts(await card(), 'Fade a clip Choose the clip.'); if (await t.run(() => Boolean(document.querySelector('#b').shadowRoot.querySelector('.level')))) { await help('show', 'clip.level'); await at('#b', '.level'); } else ok(false, 'the clip has no line'); clean();
});

test('the parts of a drift are explained and shown where they stand', async () => {
  await t.run(() => window.ui.help.add({ drift: { label: 'Drift', how: 'Goes up and down.', parts: { rate: { label: 'Rate of the drift', how: 'How fast.' }, depth: { label: 'Depth of the drift', how: 'How far.' }, sync: { label: 'In time', how: 'With the beat.' }, shape: { label: 'Shape of the drift', how: 'Which way.' } } } })); await t.put('<pro-device data-pro-help="drift" kind="Drift" style="width:240px"><pro-lfo label="Drift"></pro-lfo></pro-device>'); await t.wait(60);
  for (const k of ['rate', 'depth', 'sync', 'shape']) { await help('show', `drift.${k}`); const r = await t.at('.pro-ring'), b = await t.at('pro-lfo', `[data-k=${k}]`); near(r.x, b.x, 1.5); near(r.y, b.y, 1.5); await t.key('Escape'); } await over('pro-lfo', '[data-k=rate]'); await rest(); starts(await card(), 'Rate of the drift'); clean();
});

test('after Show me nothing is said of what came under a still pointer, and then one card takes the place of the other', async () => {
  await book(); await t.put(`${PAGE}<button id="g" data-pro-help="gain" style="position:fixed;left:500px;top:300px;width:200px;height:200px">Gain</button><pro-help></pro-help>`); await help('ask', 'split'); const b = await t.at('pro-help', '[data-do=show]'); await t.run(([x, y]) => Object.assign(document.querySelector('#g').style, { left: `${x - 100}px`, top: `${y - 100}px` }), [b.x, b.y]); await t.page.mouse.click(b.x, b.y); await t.wait(900); is((await cards()).length, 1); starts(await card(), 'Split'); is(await rings(), 1);
  await t.page.mouse.move(b.x + 4, b.y); await rest(); eq((await cards()).map((c) => c.text), ['Gain Hold Alt for more']); is(await rings(), 0);
  await help('show', 'split'); await over('#mute'); await over('#split'); await rest(); is((await cards()).length, 1); await help('show', 'split'); await t.page.mouse.move(880, 680); await over('#mute'); await rest(); starts(await card(), 'Mute'); await help('show', 'split'); await over('#split'); is((await cards()).length, 1); await kbd().down('Alt'); await t.wait(450); eq((await cards()).map((c) => c.text.slice(0, 5)), ['Split']); await kbd().up('Alt'); clean();
});

test('a thing behind More is shown with no tip of the tool beside it', async () => {
  await book(); await t.put(`<button id="was">was</button><pro-bar id="b" style="width:150px">${['One', 'Two'].map((n) => `<pro-button>${n}</pro-button>`).join('')}<pro-segment label="Way"><option>A</option><option>B</option></pro-segment><pro-knob label="Vibe"></pro-knob><pro-button id="s" data-pro-help="split">Split</pro-button></pro-bar>`); await t.wait(100); await t.focus('#was'); await t.key('Shift'); await help('show', 'split'); await t.wait(900); eq((await cards()).map((c) => c.kind), ['card']); clean();
});

test('on an upright tablet a drawer has a size, though its window is laid out wider at first', async () => {
  await touch({ viewport: { width: 820, height: 1180 } }); await book(); await t.run(() => { window.wide = Object.getOwnPropertyDescriptor(window, 'innerWidth'); Object.defineProperty(window, 'innerWidth', { get: () => 927, configurable: true }); }); await t.put('<pro-drawer id="d" below="900" side="left" label="Project"><button id="g" data-pro-help="gain">Gain</button></pro-drawer>'); is(await t.run(() => document.querySelector('#d').getAttribute('over')), 'bottom'); await t.run(() => Object.defineProperty(window, 'innerWidth', window.wide)); is((await help('show', 'gain')).shown, true); clean();
});

test('a card that stands alone holds no timer, and is forgotten with the page that it stood on', async () => {
  await t.page.addInitScript(() => { window.ticks = new Set(); const every = window.setInterval, stop = window.clearInterval; window.setInterval = (...a) => { const i = every(...a); window.ticks.add(i); return i; }; window.clearInterval = (i) => { window.ticks.delete(i); stop(i); }; }); await t.page.reload(); await t.page.waitForFunction(() => window.ready); await book(); const idle = await t.run(() => window.ticks.size);
  await help('show', 'fade'); ok(await card()); is(await t.run(() => window.ticks.size), idle); await t.run(() => { document.body.replaceWith(document.createElement('body')); window.escapes = 0; window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.escapes += 1; }); }); await t.key('Escape'); is(await t.run(() => window.escapes), 1); clean();
});

test('on the page to try, undo and play are answered with what does them, and its book breaks no rule', async () => {
  await t.page.goto(new URL('/demo/index.html', t.page.url()).href); await t.page.waitForFunction(() => window.pro?.ui); await t.wait(400); eq(await t.run(() => window.pro.ui.help.check().map((x) => [x.id, x.lacks ?? x.breaks])), []);
  for (const [q, part] of [['undo', 'undo'], ['play', 'play']]) { await t.key('Control+Shift+/'); await kbd().type(q); await t.key('Enter'); await t.wait(250); const at = await t.run((x) => { const ring = document.querySelector('.pro-ring:popover-open')?.getBoundingClientRect(), all = [...document.querySelectorAll('pro-undo, pro-transport')].flatMap((el) => [...el.shadowRoot.querySelectorAll(`[data-part="${x}"]`)]).filter((el) => el.checkVisibility()); return Boolean(ring) && all.some((el) => { const r = el.getBoundingClientRect(); return Math.abs(r.left - ring.left - 2) < 1.5 && Math.abs(r.top - ring.top - 2) < 1.5; }); }, part); ok(at, q); starts(await card(), q === 'undo' ? 'Undo' : 'Play'); await t.key('Escape'); } clean();
});

test('on the page to try each entry is shown, or says what to do first, and what its book says there is so', async () => {
  await t.page.setViewportSize({ width: 1280, height: 800 }); await t.page.goto(new URL('/demo/index.html', t.page.url()).href); await t.page.waitForFunction(() => window.pro?.ui); await t.wait(400);
  eq(await t.run(async () => { const { help } = window.pro.ui, not = []; for (const { id, first } of help.all()) if (!(await help.show(id)).shown && !first) not.push(id); return not; }), []); await t.key('Escape');
  for (const [q, id] of [['go to the start', 'transport.start'], ['how do I start again', 'transport.start'], ['go back', 'undo.undo'], ['put it back', 'undo.undo'], ['slow down', 'speed'], ['too loud', 'clip.level'], ['too quiet', 'clip.level'], ['turn down the music', 'clip.level'], ['make the voice louder', 'clip.level'], ['hear only the voice', 'lane.solo'], ['see through', 'opacity'], ['record my voice', 'transport.record'], ['keyboard shortcuts', 'Keys']]) is((await t.run((x) => window.pro.ui.help.find(x).map((e) => e.id), q))[0], id, q);
  await t.run(() => { window.pro.scene('editor'); const f = document.querySelector('[data-pro-help=speed]'); f.value = 1.5; f.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: { value: 1.5 } })); }); is(await t.get('[data-pro-help=timing]', 'summary'), '1.5×');
  await t.run(() => { window.pro.scene('sound'); for (const d of document.querySelectorAll('#app-chain > pro-device')) d.open = false; }); await t.wait(100); ok((await t.run(() => [...document.querySelectorAll('#app-chain > pro-device')].map((d) => d.offsetWidth))).every((w) => w < 50), 'folded an effect is narrow');
  await t.key('Control+Shift+/'); await kbd().type('import'); await t.key('Enter'); await t.wait(200); ok((await t.run(() => document.querySelector('pro-toasts').textContent)).includes('import')); clean();
});

// What is learned.
const later = (h) => t.run((ms) => { const now = (window.realNow ??= Date.now); window.ahead = (window.ahead ?? 0) + ms; Date.now = () => now.call(Date) + window.ahead; }, h * 36e5), line = () => t.run(() => document.querySelector('pro-hints')?.shadowRoot.querySelector('.news')?.textContent ?? null);
const press = async (n = 1) => { for (let i = 0; i < n; i += 1) await t.click('#split'); };
test('a key is told in the hints after three presses, once a day and three times ever', async () => {
  await book(); await t.put(`${PAGE}<pro-hints></pro-hints><pro-help keep="t"></pro-help>`); await press(2); is(await line(), null); await press(); is(await line(), 'Split has a key: S'); await t.wait(4100); await press(2); is(await line(), null, 'not twice a day'); await later(25); await press(); is(await line(), 'Split has a key: S'); await t.wait(4100); await later(25); await press(); ok(await line()); await t.wait(4100); await later(25); await press(3); is(await line(), null, 'three times ever'); clean();
});

test('a key that was told while the clock was wrong is told again a day after it is right', async () => {
  await book(); await t.put(`${PAGE}<pro-hints></pro-hints><pro-help keep="t"></pro-help>`); await later(24 * 365); await press(3); ok(await line()); await t.wait(4100); await later(-24 * 365); await later(48); await press(); is(await line(), 'Split has a key: S'); clean();
});

test('who has used the key is not told it, and with no pro-hints the tip has it lit', async () => {
  const KEYED = PAGE.replace('icon="cut"', 'icon="cut" keys="s"'); await book(); await t.put(`${KEYED}<pro-hints></pro-hints><pro-help keep="t"></pro-help>`); await press(2); await t.key('s'); await press(3); is(await line(), null); await t.run(() => window.ui.help.forget()); await t.put(`${PAGE}<pro-help keep="t"></pro-help>`); await press(3); await over('#p'); await over('#split'); await rest(); let c = await card(); is(c.text, 'Split S This key does it too'); await over('#p'); await over('#split'); await rest(); is((await card()).text, 'Split S Hold Alt for more'); clean();
});

test('with a name what was tried is kept in this browser, and with none nothing is written', async () => {
  await book(); await t.put(`${PAGE}<pro-hints></pro-hints><pro-help></pro-help>`); await press(4); is(await line(), null); is(await t.run(() => localStorage.length), 0); eq((await help('unused')).map((x) => x.id), ['gain', 'export', 'fade', 'tool'], 'but it is known while the page is open');
  await t.put(`${PAGE}<pro-help keep="mine"></pro-help>`); await press(); await help('used', 'tool.razor'); ok(await t.run(() => localStorage.getItem('pro-ui:help:mine'))); eq((await help('unused', 2)).map((x) => x.id), ['gain', 'export']); await help('forget'); eq((await help('unused')).length, 5); clean();
});

test('a press on a button of an element is a try of its part, and one in a panel teaches no key of the panel', async () => {
  await t.run(() => window.ui.help.add({ lane: { label: 'Lane', how: 'Holds things.', parts: { mute: { label: 'Mute a lane', how: 'Silences it.', keys: 'm' } } }, pan: { label: 'Voice', how: 'Holds the voice.', keys: 'v' } })); await t.put('<pro-timeline length="20" style="height:120px;width:600px"><pro-lane label="Voice" controls="mute solo" data-pro-help="lane"></pro-lane></pro-timeline><pro-panel heading="Voice" data-pro-help="pan"><button id="in">a</button><button>b</button></pro-panel><pro-hints></pro-hints><pro-help keep="t"></pro-help>'); await t.wait(80);
  for (let i = 0; i < 3; i += 1) await t.click('#in'); is(await line(), null); eq((await help('unused')).map((x) => x.id), ['lane']); for (let i = 0; i < 3; i += 1) await t.click('pro-lane', '[data-part=mute]'); is(await line(), 'Mute a lane has a key: M'); eq(await help('unused'), []); clean();
});

test('a change of a control is a try, and How do I…? begins with what was not tried and what was looked up', async () => {
  await book(); await t.put(`${PAGE}<pro-knob id="k" label="Gain" data-pro-help="gain" value="10"></pro-knob><pro-help keep="t"></pro-help>`); await t.focus('#k'); await t.key('ArrowUp'); await t.wait(600); await press(); await t.run(() => window.ui.help.ask()); let s = await sheet(); eq(s.heads, ['Not tried yet']); eq(s.names, ['Export', 'Fade', 'Tools']);
  await kbd().type('fade'); await t.key('Enter'); await t.wait(100); await t.key('Escape'); await t.run(() => window.ui.help.ask()); s = await sheet(); eq(s.heads, ['Not tried yet', 'Looked up']); eq(s.names, ['Export', 'Tools', 'Fade']); clean();
});

test('a drag or a press of a clip is a try of the clip, though the timeline tells of it', async () => {
  await t.run(() => window.ui.help.add({ reel: { label: 'Timeline', how: 'Holds it all.' }, clip: { label: 'Clip', how: 'A piece.' }, mark: { label: 'Mark', how: 'A place.' } })); await t.put('<pro-timeline length="20" data-pro-help="reel" style="height:140px;width:600px"><pro-mark id="m" slot="marks" time="12" label="Here" data-pro-help="mark"></pro-mark><pro-lane label="Voice"><pro-clip id="c" label="One" start="0" end="8" data-pro-help="clip"></pro-clip></pro-lane></pro-timeline><pro-help></pro-help>'); await t.wait(80);
  const left = async () => (await help('unused')).map((x) => x.id); eq(await left(), ['reel', 'clip', 'mark']); await t.dragBy(await t.at('#c'), 40, 0); ok(!(await left()).includes('clip')); const m = await t.at('#m'); await t.page.mouse.click(m.x, m.y); eq(await left(), []); clean();
});

test('a key counts where somebody took it and its thing is there to be worked, and nowhere else', async () => {
  await t.run(() => window.ui.help.add({ split: { label: 'Split', how: 'Cuts it.', keys: 's' }, snap: { label: 'Snap', how: 'Holds to it.', keys: 'n' }, play: { label: 'Play', how: 'Plays.', keys: 'space' }, off: { label: 'Off', how: 'Is off.', keys: 'o' } })); await t.put('<button id="s" data-pro-help="split">Split</button><pro-button id="n" keys="n" data-pro-help="snap">Snap</pro-button><pro-button id="p" keys="space" data-pro-help="play">Play</pro-button><button disabled data-pro-help="off">Off</button><pro-help keep="t"></pro-help>'); const did = () => t.run(() => JSON.parse(localStorage.getItem('pro-ui:help:t') ?? '{"did":{}}').did);
  await t.run(() => window.ui.pageKeys().add({ keys: 'o', label: 'Something', run() {} })); await t.key('s', 'o'); await t.wait(30); eq(await did(), {}); await t.focus('#s'); await t.key('Tab', 'Space'); await t.wait(30); eq(Object.keys(await did()), ['snap'], 'Space on a button is the button’s'); is((await did()).snap.key, undefined); await t.key('n'); await t.wait(30); is((await did()).snap.key, 1); await t.run(() => document.querySelector('#s').remove()); await t.page.mouse.click(600, 600); await t.key('Space'); await t.wait(30); is((await did()).play.key, 1); clean();
});

test('where the browser refuses to keep it, what was tried is known until the page goes', async () => {
  await t.run(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; }); await book(); await t.put(`${PAGE}<pro-help keep="t"></pro-help>`); await press(); ok(!(await help('unused')).some((x) => x.id === 'split')); for (let i = 0; i < 3; i += 1) { await over('#p'); await over('#split'); await rest(); ok((await card()).text.includes('for more'), String(i)); await kbd().down('Alt'); await kbd().up('Alt'); } await over('#p'); await over('#split'); await rest(); is((await card()).text, 'Split S'); clean();
});

test('a key is not told into a line of hints that is not drawn, but in the tip', async () => {
  await book(); await t.put(`${PAGE}<pro-hints style="display:none"></pro-hints><pro-help keep="t"></pro-help>`); await press(3); is(await line(), null); await over('#p'); await over('#split'); await rest(); is((await card()).text, 'Split S This key does it too'); clean();
});

test('check() finds a key on a thing of several buttons, where nobody would be told it', async () => {
  const at = (b) => t.run((x) => { const off = window.ui.help.add(x), said = window.ui.help.check(document.querySelector('#at')).filter((y) => y.breaks).map((y) => [y.id, y.breaks]); off(); return said; }, b); await t.put('<pro-undo data-pro-help="undo"></pro-undo>'); eq(await at({ undo: { label: 'Undo and redo', how: 'Takes it back.', keys: 'mod+z' } }), [['undo', 'has keys, and several buttons: they belong to a part']]); eq(await at({ undo: { label: 'Undo and redo', how: 'Takes it back.', parts: { undo: { label: 'Undo', keys: 'mod+z' } } } }), []); clean();
});

// The words on a card, and where it stands.
const grown = async (sel, part) => { await over('body'); await t.wait(320); await over(sel, part); await rest(); const tip = await card(); await kbd().down('Alt'); await t.wait(tip ? 40 : 450); const c = await card(); await kbd().up('Alt'); return [tip?.text.replace(' Hold Alt for more', '') ?? null, c?.text ?? null]; };
const live = () => t.run(() => [...document.querySelectorAll('[aria-live=polite]')].map((n) => n.textContent).join('')), css = (sel, prop, value) => t.run(([s, p, v]) => { document.querySelector(s).style.setProperty(p, v); }, [sel, prop, value]);
test('a tip comes where the pointer comes to rest, and not while it moves', async () => {
  await book(); await t.put('<div id="wide" data-pro-help="gain" style="width:800px;height:40px;margin-top:80px">x</div>'); const y = (await t.at('#wide')).y; for (let x = 40; x < 700; x += 10) { await t.page.mouse.move(x, y); await t.wait(12); if (x === 600) is(await card(), null, 'it moves still'); } await rest(); const c = await card(); starts(c, 'Gain'); near((c.l + c.r) / 2, 690, 60); clean();
});

test('a tip goes with its thing and leaves with it, though nothing asks where it is', async () => {
  await book(); await t.put('<button id="b" data-pro-help="gain" style="position:fixed;left:200px;top:200px;width:90px;height:30px">x</button>'); await t.focus('#b'); await rest(); let c = await card(); near(c.t, 236, 2); await css('#b', 'top', '320px'); await t.wait(80); c = await card(); near(c.t, 356, 2); await css('#b', 'left', '204px'); await t.wait(80); near((await card()).l, c.l + 4, 1); await css('#b', 'width', '130px'); await t.wait(80); near((await card()).l, c.l + 24, 1.5); await css('#b', 'display', 'none'); await t.wait(80); is(await card(), null); clean();
});

test('who goes to another window leaves no tip behind, and none comes while they are away', async () => {
  await book(); await t.put(PAGE); await over('#split'); await rest(); ok(await card()); const gone = () => t.run(() => window.dispatchEvent(new Event('blur'))); await gone(); is(await card(), null); await over('#p'); await t.wait(320); await over('#split'); await t.wait(100); await gone(); await rest(); is(await card(), null); await t.page.mouse.move(12, 12); await rest(); starts(await card(), 'Split');
  await t.put(`${PAGE}<pro-help on></pro-help>`); await over('#p'); await over('#split'); await t.key('Alt'); await gone(); ok((await card()).buttons.includes('Close'), 'a card that is kept stays'); clean();
});

test('on a card that is kept the agent is asked once and the card goes, and why it can not be asked stands over the button', async () => {
  await book(); await t.put(`${PAGE}<pro-help on agent></pro-help>`); await t.run(() => { window.asks = []; document.querySelector('pro-help').addEventListener('ask', (e) => window.asks.push(e.detail.id)); }); const does = () => t.run(() => { const el = [...document.querySelectorAll('[popover=manual]')].find((n) => n.shadowRoot?.querySelector('[data-do=agent]')); el.shadowRoot.querySelector('[data-do=agent]').click(); });
  await over('#split'); await t.key('Alt'); await does(); is(await card(), null); eq(await t.run(() => window.asks), ['split']); await t.set('pro-help', { agentWhy: 'Add a model key in Settings first.' }); await over('#p'); await over('#split'); await t.key('Alt'); ok((await card()).text.includes('Add a model key in Settings first.')); await does(); ok(await card()); eq(await t.run(() => window.asks), ['split']); clean();
});

test('the card has the name of the tip it grew from, and says what the whole is where the part has no words', async () => {
  await t.run(() => window.ui.help.add({ main: { label: 'The whole mix', how: 'Takes in every strip.' }, look: { label: 'Look', how: 'Holds the light and the colours.' }, light: { label: 'Exposure', how: 'Makes it brighter.' }, place: { label: 'Position', how: 'Sets where it begins.' }, chain: { label: 'Effects', how: 'Change the voice.', parts: { fold: { label: 'Fold an effect', how: 'Makes it narrow.' } } }, eq: { label: 'EQ', how: 'Makes tones louder.' } }));
  await t.put('<pro-strip id="s" label="Main" data-pro-help="main" style="height:420px"></pro-strip><pro-panel id="l" heading="Look" switch data-pro-help="look"><pro-slider id="x" label="Exposure" value="3" default="0" data-pro-help="light"></pro-slider></pro-panel><pro-row label="Position" data-pro-help="place"><pro-field id="f" short="X" bare label="X" value="6"></pro-field><pro-field bare label="Y" value="6"></pro-field></pro-row><pro-chain data-pro-help="chain"><pro-device id="d" kind="EQ" data-pro-help="eq"><pro-knob id="k" label="Gain"></pro-knob><pro-knob label="Q"></pro-knob></pro-device></pro-chain>'); await t.wait(100);
  eq(await grown('#s', '[data-part=mute]'), ['Mute', 'Mute Off Silences it. Press it again to hear it. Part of The whole mix']); ok(/^Level .*Sets how loud it is\..*Part of The whole mix$/.test((await grown('#s', '[data-part=level]'))[1])); eq(await grown('#l', '[data-part=power]'), ['Look on', 'Look on On Turns it off, to see or to hear what it does, and on again. Part of Look']); eq(await grown('#x', '[data-part=reset]'), ['Reset', 'Reset Puts it back as it was before anything was changed. Part of Exposure']);
  ok(/^X 6 Position: Sets where it begins\./.test((await grown('#f'))[1])); eq((await grown('#d', '[data-part=fold]')).map((x) => x.slice(0, 14)), ['Fold an effect', 'Fold an effect'], 'a button of a device is a part of the chain it is in'); ok((await grown('#k'))[1].includes('EQ: Makes tones louder.')); await t.put('<pro-strip id="own" label="Voice" style="height:420px"></pro-strip>'); await t.wait(60); eq((await grown('#own', '[data-part=solo]'))[1], 'Solo Off Plays it alone. Press it again to hear the others too. Part of Voice', 'and with no book at all'); clean();
});

test('what the library draws with no words of its own says whose sentence it has, and Peak, Effects and Stop have their own', async () => {
  await book(); await t.run(() => { window.ui.help.add({ voice: { label: 'Voice strip', how: 'Sets how loud the voice is.' } }); });
  await t.put('<pro-strip id="s" label="Voice" data-pro-help="voice" fold style="height:420px"></pro-strip><pro-transport id="t" controls="stop play"></pro-transport>'); await t.wait(100);
  eq((await grown('#s', '.peak')).map((x) => x.replace(/ −?-?\S* ?dB/, '')), ['Peak', 'Peak Says how loud it was at its loudest. Press it to begin again. Part of Voice strip']); await t.put('<pro-list label="Layers"><pro-line value="a" label="Title"></pro-line></pro-list><pro-transport id="t" controls="stop play"></pro-transport>'); await t.wait(60); ok(/^Hide .*Takes it out of sight, or shows it again\. ⌥ click: only this one/.test((await grown('pro-line', '.eye'))[1].replace('Alt', '⌥')), 'what it does, and then the other way to press it'); const stop = (await grown('#t', '[data-part=stop]'))[1]; ok(/Stops it\. Once it has stopped, it goes back to the beginning\./.test(stop), stop); clean();
});

test('on a phone the list of an app that has no room is shown, and what is under More does not push the page', async () => {
  await touch(); await t.page.goto(new URL('/demo/index.html', t.page.url()).href); await t.page.waitForFunction(() => window.pro?.ui); await t.wait(400); const wide = () => t.run(() => document.documentElement.scrollWidth), was = await wide(); is(was, 390);
  is(await t.run(async () => (await window.pro.ui.help.show('sounds')).shown), true); await t.wait(300); const box = await t.at('[data-pro-help=sounds]'); ok(box.h > 150, `${box.h}`); await t.key('Escape'); await tap('#top', '.more'); await t.wait(300); is(await wide(), was); clean();
});

test('a line of a menu is explained by what its key does, at its side, and one with nothing to say has no card', async () => {
  await t.run(() => window.ui.help.add({ copy: { label: 'Copy a clip', how: 'Puts another one like it after it.', keys: '{duplicate}', words: ['duplicate'] } })); await t.put('<div id="z" style="width:300px;height:200px">x</div><pro-menu opens-on="#z"><pro-item id="a" keys="mod+d">Duplicate</pro-item><pro-item id="b">Other</pro-item><pro-item>Third</pro-item></pro-menu>'); await t.page.mouse.click(100, 100, { button: 'right' }); await t.wait(200);
  await over('#a'); await kbd().down('Alt'); await t.wait(500); let c = await card(); is(c.text, 'Duplicate Copy a clip: Puts another one like it after it.'); ok(c.l >= (await t.at('#a')).r); await kbd().up('Alt'); await over('#b'); await kbd().down('Alt'); await t.wait(500); is(await card(), null); await kbd().up('Alt'); clean();
});

test('a clip says at rest which one it is, and its card what a clip is', async () => {
  await t.run(() => window.ui.help.add({ clip: { label: 'Clip', how: 'Plays a piece of a recording.' } })); await t.put('<pro-timeline length="20" style="width:700px;height:120px"><pro-lane label="Voice"><pro-clip id="c" label="Take 2" start="2" end="9" data-pro-help="clip"></pro-clip></pro-lane></pro-timeline>'); await t.wait(100); const [tip, all] = await grown('#c'); ok(/^Take 2 .*7\.00 s$/.test(tip), tip); ok(/^Take 2 .*Clip: Plays a piece of a recording\./.test(all), all); clean();
});

test('a chip has its words for a name, and the line of hints is not explained', async () => {
  await t.put('<pro-group label="Kinds"><pro-chip id="c">Drone</pro-chip><pro-chip>Pad</pro-chip></pro-group><pro-hints id="h" rest="Point at a thing"></pro-hints><pro-help on></pro-help>'); await over('#c'); await t.wait(60); starts(await card(), 'Drone'); await over('#h'); await t.wait(60); is(await card(), null); clean();
});

test('the card of a line tells only the ways that its list has', async () => {
  const has = async (attrs) => { await t.put(`<pro-list label="L" value="a" ${attrs}><pro-line id="a" value="a" label="One"></pro-line><pro-line value="b" label="Two"></pro-line></pro-list>`); await t.wait(60); const text = (await grown('#a'))[1]; return ['Takes more', 'Moves it', 'Alt ↑ ↓', 'Carries it out'].map((x) => text.includes(x)); };
  eq(await has(''), [false, true, true, false]); eq(await has('many'), [true, true, true, false]); eq(await has('order="false"'), [false, false, false, false]); eq(await has('order="false" kind="sound"'), [false, false, false, true]); eq(await has('sort="name"'), [false, false, false, false]); clean();
});

test('a key that is heard in one place is told together with that place, until that has the focus', async () => {
  await t.run(() => window.ui.help.add({ time: { label: 'Timeline', how: 'Shows the time.', parts: { from: { label: 'Start a range', how: 'Starts it.', keys: '{range-in}' } } }, all: { label: 'Play', how: 'Plays.', keys: '{play}' } })); await t.put('<pro-timeline id="time" data-pro-help="time" label="Launch" length="20" style="width:600px;height:120px"><pro-lane label="V"><pro-clip label="A" start="0" end="4"></pro-clip></pro-lane></pro-timeline><button data-pro-help="all">p</button><pro-help></pro-help>'); await t.wait(80);
  await help('show', 'time.from'); ok((await card()).text.includes('Key Press “Timeline” first.')); await help('show', 'all'); ok(!(await card()).text.includes('Key')); const paste = await help('show', 'Paste'); eq([paste.shown, paste.first], [false, 'Press “Timeline”, then Ctrl+V.']); await t.key('Escape'); await t.key('Control+Shift+/'); await kbd().type('range'); ok((await t.run(() => document.querySelector('pro-help').shadowRoot.querySelector('.item').innerText)).includes('Press “Timeline” first.')); await t.key('Escape');
  await t.click('#time', '.ruler'); await help('show', 'time.from'); ok(!(await card()).text.includes('Key'), 'then the key works'); clean();
});

test('what the window has no room for is said to need a larger one, at once, and is not among what was not tried', async () => {
  await t.run(() => window.ui.help.add({ wide: { label: 'Wide thing', how: 'Is wide.', where: 'The top of the window', open: () => { window.opened = true; } }, narrow: { label: 'Narrow thing', how: 'Is narrow.', where: 'At the left', first: 'Make the window narrow first.' }, view: { label: 'Other view', how: 'Is there.', open: () => { document.querySelector('#v').hidden = false; } }, gone: { label: 'Nowhere', how: 'Is not here.', first: 'Do this first.' }, fx: { label: 'Effects of a strip', how: 'Lists them.' } }));
  await t.put('<style>.left-out { display: none; }</style><p class="left-out"><button data-pro-help="wide">w</button></p><button class="left-out" data-pro-help="narrow">n</button><div id="v" hidden><button data-pro-help="view">v</button></div><pro-mixer style="height:300px"><pro-strip id="s" label="A"><pro-chain slot="inserts" data-pro-help="fx" down><pro-device kind="EQ"></pro-device><pro-device kind="Tape"></pro-device></pro-chain></pro-strip></pro-mixer><pro-help></pro-help>'); await t.wait(150);
  await t.key('Control+Shift+/'); const said = await t.run(() => [...document.querySelector('pro-help').shadowRoot.querySelectorAll('.item .name')].map((n) => n.textContent)); eq(said, ['Other view', 'Nowhere', 'Effects of a strip']); await t.key('Escape');
  const r = await t.run(async () => { const from = performance.now(), it = await window.ui.help.show('wide'); return [it.shown, it.first, it.where, performance.now() - from < 500]; }); eq(r, [false, 'A larger window may have room for it.', '', true]); is((await card()).text, 'Wide thing A larger window may have room for it. Is wide. Close'); const n = await help('show', 'narrow'); eq([n.first, n.where], ['Make the window narrow first.', 'At the left']); is((await help('show', 'view')).shown, true);
  is((await help('show', 'fx')).shown, true, 'the effects of a low strip are behind the button that counts them'); const at = await t.at('.pro-ring'), b = await t.at('#s', '.count'); near(at.x, b.x, 1); near(at.y, b.y, 1); clean();
});

test('Show me tells where a thing is, with one full stop between two sentences, and one Tab goes there', async () => {
  await book(); await t.put(`<button id="q">q</button>${PAGE}<button id="z">z</button>`); await t.focus('#q'); await help('show', 'split'); await t.wait(80); is(await live(), 'Split. The bar over the timeline. Cuts the clip at the playhead in two. Press S.'); await t.key('Tab'); is(await t.run(() => document.activeElement.id), 'split'); ok(await card(), 'the card stays'); await t.key('Tab'); is(await t.run(() => document.activeElement.id), 'mute'); await help('show', 'fade'); await t.wait(80); is(await live(), 'Fade. Choose a clip. Lets the sound come up slowly.'); clean();
});

test('a later book wins field by field and part by part', async () => {
  await t.run(() => { window.ui.help.add({ cut: { label: 'cut', how: 'Cuts it.', where: 'The bar', parts: { right: { label: 'Keep right' }, left: { label: 'Keep left', how: 'Keeps the left.' } } } }); window.off = window.ui.help.add({ cut: { how: 'Makes two of one.', keys: 'c', parts: { left: { label: 'Left' } } } }); }); const all = async () => (await help('all')).map((x) => [x.id, x.label, x.how, x.where, x.keys]);
  eq(await all(), [['cut', 'cut', 'Makes two of one.', 'The bar', 'c'], ['cut.right', 'Keep right', 'Makes two of one.', 'The bar', ''], ['cut.left', 'Left', 'Keeps the left.', 'The bar', '']]); await t.run(() => window.off()); eq((await all())[0], ['cut', 'cut', 'Cuts it.', 'The bar', '']); clean();
});

test('check() names a control that says only what the library knows of all of its kind', async () => {
  await t.run(() => window.ui.help.add({ box: { label: 'Box', how: 'Holds them.' } })); await t.put('<pro-knob id="a" label="Drive"></pro-knob><pro-knob id="b" label="Tone" data-pro-info="Sets how bright it is."></pro-knob><pro-panel heading="P" data-pro-help="box"><pro-knob id="c" label="X"></pro-knob></pro-panel><pro-split style="height:60px"><div slot="a">1</div><div slot="b">2</div></pro-split>'); await t.wait(60); eq(await t.run(() => window.ui.help.check(document.querySelector('#at')).map((x) => [x.el.id, x.lacks])), [['a', 'words']]); clean();
});

test('with a finger the card covers as little as it can, and the switch that turned Help mode on turns it off', async () => {
  await touch({ viewport: { width: 390, height: 844 } }); await book(); await t.put('<div id="room" data-pro-help="gain" style="position:fixed;inset:112px 0 auto;height:560px;background:#333">x</div><pro-switch id="sw" label="Help mode"></pro-switch><pro-help></pro-help>'); await t.run(() => { const h = document.querySelector('pro-help'), s = document.querySelector('#sw'); s.addEventListener('input', (e) => { h.on = e.detail.value; }); h.addEventListener('change', () => { s.on = h.on; }); });
  await tap('#sw'); await t.wait(60); ok(await bar()); await t.page.touchscreen.tap(20, 200); await t.wait(80); const c = await card(); ok(c.b > 820, `at the foot: ${c.t} to ${c.b}`); await t.page.touchscreen.tap(200, 60); await t.wait(60); await tap('#sw'); await t.wait(60); is(await bar(), null); is(await t.get('#sw', 'on'), false); is(await card(), null); clean();
});

test('a page that is read from right to left has its cards so too, and large words on a phone cut no button of an answer', async () => {
  await t.run(() => { document.documentElement.dir = 'rtl'; }); await book(); await t.put(PAGE); await over('#split'); await rest(); const tip = await t.run(() => { const s = [...document.querySelectorAll('[popover=manual]')].find((n) => n.shadowRoot?.querySelector('.tip')).shadowRoot, a = s.querySelector('b').getBoundingClientRect(), b = s.querySelector('kbd').getBoundingClientRect(); return a.left - b.right; }); ok(tip >= 8, `${tip} between the name and its key`);
  await kbd().down('Alt'); const [edge, words] = await t.run(() => { const s = [...document.querySelectorAll('[popover=manual]')].find((n) => n.shadowRoot?.querySelector('.about')).shadowRoot, r = document.createRange(), p = s.querySelector('.what'); r.selectNodeContents(p); return [p.getBoundingClientRect().right, Math.max(...[...r.getClientRects()].map((x) => x.right))]; }); near(edge, words, 1); await kbd().up('Alt');
  await touch(); await t.run(() => document.documentElement.style.setProperty('--pro-scale', 1.5)); await book(); await t.put('<pro-help agent></pro-help>'); await help('ask', 'cut'); await t.wait(150); eq(await t.run(() => [...document.querySelector('pro-help').shadowRoot.querySelectorAll('.foot pro-button')].filter((b) => [b, ...b.shadowRoot.querySelectorAll('*')].some((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow === 'hidden')).map((b) => b.textContent)), []); clean();
});

test('a part of the library with no help in it says so once', async () => {
  const said = []; t.page.on('console', (m) => said.push(m.text())); await t.page.goto(new URL(`/test/blank.html?lib=${dist.slice(3)}parts/core.js`, t.page.url()).href); await t.page.waitForFunction(() => window.ready); eq(await t.run(async () => { const { help } = window.ui; help.add({ a: { label: 'A', how: 'Does a.' } }); help.ask('x'); help.ask('y'); return [await help.show('a'), help.check(), help.find('a').length]; }), [null, [], 1]); eq(said.filter((x) => x.includes('parts/frame.js')).length, 3); clean();
});

// Where it runs.
test('the book of a server stands in the page as JSON, and works under a strict policy and a reset', async () => {
  const site = new URL(t.page.url()).origin, csp = "default-src 'self'; script-src 'self' 'nonce-n'; style-src 'self' 'nonce-n'; object-src 'none'; base-uri 'none'", refused = [];
  await t.page.route('**/strict.html', (r) => r.fulfill({ headers: { 'content-type': 'text/html', 'content-security-policy': csp }, body: `<!DOCTYPE html><style nonce="n">*, ::before, ::after { all: unset; } div, p, body { display: block; } b, p, dl, dt, dd, button { font-size: 40px !important; }</style><body><pro-help keep="s"><script type="application/json">${JSON.stringify(BOOK)}</script></pro-help><pro-button id="split" data-pro-help="split" icon="cut">Split</pro-button><script type="module" nonce="n">import * as ui from '/dist/pro-ui.js'; window.ui = ui; window.ready = true;</script></body>` }));
  t.page.on('console', (m) => { if (/Content Security Policy|refused/i.test(m.text())) refused.push(m.text()); }); await t.page.goto(`${site}/strict.html`); await t.page.waitForFunction(() => window.ready); await t.wait(100); is((await help('get', 'split')).label, 'Split');
  await over('#split'); await rest(); is((await card()).text, 'Split S Hold Alt for more'); await kbd().down('Alt'); const c = await card(); ok(c.r - c.l <= 330 && c.b - c.t < 330, 'no reset makes it larger'); await kbd().up('Alt'); await t.key('Control+/'); ok(await bar()); is(await t.run(() => getComputedStyle(document.querySelector('.pro-ring')).position), 'fixed'); await t.key('Control+Shift+/'); await kbd().type('loud'); is((await sheet()).lit, 'Gain'); eq(refused, []); clean();
});

test('a book that is no JSON is said once, a new one takes its place, and it goes with its element', async () => {
  const said = []; t.page.on('console', (m) => said.push(m.text())); await t.put('<pro-help><script type="application/json">{ bad }</script></pro-help>'); is(said.filter((x) => x.includes('pro-help')).length, 1); await t.run(() => { document.querySelector('pro-help script').textContent = '{"a":{"label":"A","how":"Does a."}}'; }); await t.wait(30); eq((await help('all')).map((x) => x.id), ['a']); await t.put(''); eq(await help('all'), []); clean();
});

test('nothing hears the pointer move and no timer runs while nothing is asked', async () => {
  await t.page.addInitScript(() => { window.heard = {}; window.ticks = 0; for (const T of [EventTarget]) { const { addEventListener: add, removeEventListener: rem } = T.prototype; T.prototype.addEventListener = function a(type, ...r) { window.heard[type] = (window.heard[type] ?? 0) + 1; return add.call(this, type, ...r); }; T.prototype.removeEventListener = function b(type, ...r) { window.heard[type] = (window.heard[type] ?? 0) - 1; return rem.call(this, type, ...r); }; } const every = window.setInterval; window.setInterval = (...a) => { window.ticks += 1; return every(...a); }; const stop = window.clearInterval; window.clearInterval = (i) => { if (i) window.ticks -= 1; stop(i); }; });
  await t.page.reload(); await t.page.waitForFunction(() => window.ready); await book(); await t.put(`${PAGE}<pro-hints></pro-hints><pro-info></pro-info><pro-help keep="x"></pro-help>`); const moves = await t.run(() => window.heard.pointermove ?? 0), idle = await t.run(() => [window.ticks, window.heard.pointerdown, window.heard.touchstart ?? 0]); await over('#p');
  is(await t.run(() => [...document.querySelectorAll('pro-hints')].length), 1); is(await t.run(() => window.heard.pointermove ?? 0), moves); await over('#split'); await rest(); starts(await card(), 'Split'); is(await t.run(() => window.ticks), idle[0], 'and none while a tip is up'); is(await t.run(() => window.heard.pointermove ?? 0), moves, 'nor a move'); await over('#p'); await t.wait(100); eq(await t.run(() => [window.ticks, window.heard.pointerdown, window.heard.touchstart ?? 0]), idle); await t.key('Control+/', 'Control+/'); await t.wait(50); eq(await t.run(() => [window.ticks, window.heard.pointerdown, window.heard.touchstart ?? 0]), idle, 'Help mode leaves nothing behind'); clean();
});

test('an element that names a command in its own help shows the key of it, and its own key where it has one', async () => {
  await t.put('<pro-transport id="p" style="margin:200px"></pro-transport><pro-help></pro-help>'); await t.key('Control+/'); await over('#p'); await t.wait(80); let c = (await card()).text; for (const line of ['Space Plays and pauses', 'Shift+Space Plays from the start mark', 'R Records']) ok(c.includes(line), `${line}: ${c}`);
  await t.run(() => window.ui.setKeys({ play: 'p' })); await over('body'); await over('#p'); await t.wait(80); c = (await card()).text; ok(c.includes('P Plays and pauses'), c); clean();
});

test('what a key and an element both name is found once, with the key and the sentence', async () => {
  await t.put('<pro-palette keys-from="page"></pro-palette><pro-keys-sheet></pro-keys-sheet><pro-help></pro-help>'); const [x, ...more] = (await help('find', 'keys')).filter((f) => f.label === 'Keys'); eq(more, []); is(x.keys, '?'); ok(x.how.startsWith('Every key of the page')); clean();
});

test('a field that the page puts the focus in says nothing of itself, and one that a key goes to does', async () => {
  await t.put('<button id="b">Go</button><pro-text id="f" label="" aria-label="Message to the team" placeholder="Write…"></pro-text><pro-help></pro-help>'); await over('body');
  await t.click('#b'); await t.run(() => document.querySelector('#f').focus()); await t.wait(900); is(await card(), null, 'the page took it there');
  await t.run(() => document.activeElement.blur()); await t.click('#b'); await t.key('Tab'); await t.wait(900); ok((await card()).text.startsWith('Message to the team')); clean();
});

test('pro-info and pro-hints read the book', async () => {
  await book(); await t.put(`${PAGE}<pro-info><p>Point</p></pro-info><pro-hints></pro-hints>`); await over('#split'); await t.wait(320); const text = (sel, part) => t.run(([s, p]) => document.querySelector(s).shadowRoot.querySelector(p).innerText.replace(/\s+/g, ' ').trim(), [sel, part]); ok((await text('pro-info', '.card')).startsWith('Split Cuts the clip at the playhead in two. Press S.')); ok((await text('pro-hints', '.in')).startsWith('Split Cuts the clip at the playhead in two.')); clean();
});
