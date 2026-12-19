// What a close look at what only tells found, from the meter to the file, each held by what is drawn and done.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, clean = () => eq(t.errors, []);
const as = (scheme, scale = 1) => t.run(([s, n]) => { document.documentElement.dataset.proScheme = s; document.documentElement.style.setProperty('--pro-scale', n); }, [scheme, scale]);
const sharp = (scheme = 'graphite', more = {}) => t.open({ deviceScaleFactor: 2, ...more }).then(() => as(scheme));
// What has the focus, through every shadow root, as `pro-history#h button.row`.
const deep = () => t.run(() => { let a = document.activeElement, was = ''; while (a?.shadowRoot?.activeElement) { was = `${a.localName}${a.id && `#${a.id}`} `; a = a.shadowRoot.activeElement; } return `${was}${a.localName}${a.id && !was ? `#${a.id}` : ''}${a.classList[0] ? `.${a.classList[0]}` : ''}`; });
const part = (sel, inner, fn, arg) => t.run(([s, i, f, x]) => new Function('el', 'arg', `return (${f})(el, arg)`)(i ? document.querySelector(s).shadowRoot.querySelector(i) : document.querySelector(s), x), [sel, inner, String(fn), arg]);
const attr = (sel, inner, name) => part(sel, inner, (el, n) => el.getAttribute(n), name);
const words = (sel, inner) => part(sel, inner, (el) => el.textContent.trim());
const tip = () => t.run(() => { const at = document.querySelector('.pro-tip, [data-pro-tip-box]') ?? [...document.querySelectorAll('body > *')].find((x) => x.popover && x.matches(':popover-open')); return at ? (at.shadowRoot ?? at).textContent.trim() : ''; });

// The meter.
test('a level of nearly nothing has no minus before its 0, and a true peak over 0 has a plus', async () => {
  await t.put('<pro-meter id="a" readout level="-0.04"></pro-meter><pro-meter id="b" unit="LUFS" loudness="-14" integrated="-14.2" true-peak="0.3"></pro-meter>'); await t.wait(80);
  assert.equal(await words('#a', '.read'), '0.0'); assert.match(await words('#b', '.read'), /TP \+0\.3$/); clean();
});
test('gain that is taken away is told the same whichever sign the app gives it, and is never red', async () => {
  await sharp(); await t.put('<pro-meter id="a" from="top" readout reduction="6"></pro-meter><pro-meter id="b" from="top" readout reduction="-6"></pro-meter><div style="width:200px;margin-top:20px"><pro-meter id="c" flat from="top" reduction="-19"></pro-meter></div>'); await t.wait(120);
  for (const id of ['#a', '#b']) { assert.equal(await words(id, '.read'), '−6.0'); assert.equal(await attr(id, '.m', 'aria-valuetext'), 'turned down by 6.0 dB'); }
  const b = await t.at('#c', '.bar'), [is] = await t.colours([[b.l + b.w * 0.9, b.y]], 2, 2); assert.ok(alike(is, await t.colour('accent')), `${is}`); clean();
});
test('of two channels the louder is told', async () => {
  await t.put('<pro-meter id="a" level="-40" right="-5"></pro-meter>'); assert.match(await attr('#a', '.m', 'aria-valuetext'), /^high, −5 dB$/); await t.set('#a', { level: 20 }); await t.wait(700);
  assert.equal(await attr('#a', '.m', 'aria-valuenow'), '6', 'and no more than the most of its scale'); clean();
});
test('the numbers of a scale that lies stay within it and stand on no other, and an end is kept before what is between', async () => {
  for (const w of [70, 120, 220]) {
    await t.put(`<div style="width:${w}px;margin-left:40px"><pro-meter id="a" flat marks="-60 -40 -20 -12 -6 0 6" level="-20"></pro-meter></div>`); await t.wait(40);
    const [box, all] = await part('#a', '.marks', (el) => [el.getBoundingClientRect(), [...el.children].map((c) => { const r = c.getBoundingClientRect(); return [r.left, r.right, c.textContent]; }).sort((a, b) => a[0] - b[0])].map((x) => JSON.parse(JSON.stringify(x))));
    assert.ok(all[0][0] >= box.left - 0.5 && all.at(-1)[1] <= box.right + 0.5, `${w}: ${JSON.stringify([box.left, box.right, all])}`); assert.equal(all[0][2], '−60'); all.slice(1).forEach((m, i) => assert.ok(m[0] - all[i][1] > 4, `${w}: ${all[i][2]} and ${m[2]}`));
  } clean();
});
test('a scale that comes back after the words of a meter at rest has its numbers', async () => {
  await t.put('<pro-meter id="a" marks="0 -20 -60" rest="Nothing plays"></pro-meter>'); await t.wait(40); assert.equal(await part('#a', '.marks', (el) => el.hidden), true); await t.set('#a', { level: -10 }); await t.wait(700); assert.equal(await part('#a', '.marks', (el) => el.checkVisibility() && el.children.length), 3); clean();
});
test('what a pointer reads of a meter stands beside it and hides no bar', async () => {
  await t.put('<div style="padding:60px"><pro-meter id="a" level="-6"></pro-meter></div>'); const b = await t.at('#a', '.bar'); await t.page.mouse.move(b.x, b.y - 20); await t.wait(500);
  const r = await t.run(() => { return ui.readout.rect?.toJSON(); }); assert.ok(r, 'it is there'); assert.ok(r.left >= b.r || r.right <= b.l, `${r.left} beside ${b.r}`); clean();
});

// Signs.
test('the dot of an i and of a question mark is drawn', async () => {
  await sharp(); for (const [name, y] of [['info', 4.9], ['help', 11.5]]) { await t.put(`<span id="i" style="display:inline-block;color:#fff;font-size:0"></span>`); await t.run((n) => { document.querySelector('#i').innerHTML = `<svg width="64" height="64" viewBox="0 0 16 16" fill="none" stroke="currentColor">${ui.icon(n).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`; }, name); const p = await t.at('#i svg'), at = await t.colours(Array.from({ length: 9 }, (_, k) => [p.x, p.t + (y - 0.4 + k * 0.1) * 4]), 1, 1); assert.ok(at.some((c) => c[0] > 180), `${name}: ${at.map((c) => c[0])}`); } clean();
});
test('the words of states under each other begin on one line, whatever their sign', async () => {
  for (const scale of [1, 1.3]) { await as('graphite', scale); await t.put(`<div style="display:grid;justify-items:start">${['on', 'warning', 'missing', 'hidden', 'done'].map((s) => `<pro-state is="${s}" label="${s}"></pro-state>`).join('')}</div>`); const l = await t.run(() => [...document.querySelectorAll('pro-state')].map((s) => s.shadowRoot.querySelector('.word').getBoundingClientRect().left)); for (const x of l) near(x, l[0], 0.1); } clean();
});
test('a state that is only a sign says its word to a pointer that rests on it', async () => {
  await t.put('<div style="padding:40px"><pro-state id="a" is="done"></pro-state></div>'); await t.run(() => ui.tips?.()); const p = await t.at('#a'); await t.page.mouse.move(p.x, p.y); await t.wait(900); assert.match(await tip(), /^Done/); clean();
});

// Counts.
test('a count of none takes no room and no gap of the row it stands in, and one around something does', async () => {
  await t.put('<div style="display:flex;gap:10px"><b id="l">a</b><pro-badge id="n"></pro-badge><b id="r">b</b></div><pro-badge id="s" at="corner"><button>Notes</button></pro-badge>'); assert.equal((await t.at('#r')).l - (await t.at('#l')).r, 10); assert.ok((await t.at('#s')).w > 20);
  await t.set('#n', { count: 2 }); await t.wait(40); assert.ok((await t.at('#n')).w >= 16); await t.set('#n', { count: 0 }); await t.wait(40); assert.equal((await t.at('#n')).w, 0); clean();
});
test('a count at a corner stands over the corner however high it is, and a neutral one keeps its edge there', async () => {
  for (const count of [1, 1000]) { await t.put(`<pro-badge id="b" count="${count}" at="corner"><button style="width:60px;height:30px">Notes</button></pro-badge>`); const b = await t.at('#b button'), n = await t.at('#b', '.n'); near(n.x, b.r - 2, 1); }
  await t.put('<pro-badge id="b" count="3" tone="neutral" at="corner"><button>Notes</button></pro-badge>'); assert.match(await t.style('#b', '.n', 'boxShadow'), /inset/); clean();
});
test('what a count stands for is said with the number in it', async () => {
  await t.put('<pro-badge id="b" count="3" label="{n} new"></pro-badge>'); assert.equal(await attr('#b', '.n', 'data-pro-tip'), '3 new'); clean();
});

// Keys.
test('a cap goes dark when its key is let go in any order, and when a Mac does not tell that it was', async () => {
  await t.put('<pro-keycap id="k" keys="shift+d" lights always apart></pro-keycap>'); const lit = () => part('#k', '.all', (el) => [...el.querySelectorAll('kbd')].map((x) => x.classList.contains('lit'))), { keyboard: k } = t.page;
  await k.down('Shift'); await k.down('D'); eq(await lit(), [true, true]); await k.up('Shift'); await k.up('d'); eq(await lit(), [false, false]);
  await k.down('Meta'); await k.down('d'); assert.equal((await lit())[1], true); await k.up('Meta'); eq(await lit(), [false, false]); await k.up('d'); clean();
});
test('the letters of keys stand on the line of the sentence they are in', async () => {
  await t.put('<p id="p" style="margin:20px"><span id="w">Press</span> <pro-keycap id="k" keys="mod+k, d" always></pro-keycap></p>'); const base = await t.run(() => { const foot = (n) => { const i = document.createElement('i'); i.style.cssText = 'display:inline-block;width:1px;height:0'; n.append(i); const y = i.getBoundingClientRect().bottom; i.remove(); return y; }, s = document.querySelector('#k').shadowRoot; const kbd = s.querySelector('kbd'), r = document.createRange(); r.selectNodeContents(kbd); const inner = document.createElement('span'); inner.textContent = kbd.textContent; kbd.replaceChildren(inner); return [foot(document.querySelector('#w')), foot(inner), foot(s.querySelector('.or'))]; });
  near(base[1], base[0], 0.6); near(base[2], base[0], 0.6); clean();
});

// Nothing here.
test('an empty place with less height has less in it, each line whole, and at last one line', async () => {
  const seen = () => t.run(() => { const s = document.querySelector('#e').shadowRoot, box = document.querySelector('#e').getBoundingClientRect(); return ['.i', '.h', '.t'].map((k) => { const r = s.querySelector(k).getBoundingClientRect(); return r.height > 0 && r.top >= box.top && r.bottom <= box.bottom; }); });
  for (const [h, want] of [[160, [true, true, true]], [66, [false, true, true]], [30, [true, true, true]]]) { await t.put(`<div style="height:${h}px;width:420px"><pro-empty id="e" kind="offer" heading="Add a sound">Drop one here</pro-empty></div>`); await t.wait(80); eq(await seen(), want, `at ${h}`); }
  await t.put('<div style="height:30px;width:110px"><pro-empty id="e" kind="offer" heading="Add a sound">Drop one here</pro-empty></div>'); await t.wait(80); assert.equal(await part('#e', '.h', (el) => el.scrollWidth <= el.clientWidth), true, 'its heading is whole'); clean();
});

// A number to read.
test('a number that is not known is a line and says so, and copies nothing', async () => {
  await t.put('<pro-value id="v" label="Size" unit="MB" copy></pro-value>'); assert.equal(await words('#v', '.v'), '–'); assert.equal(await attr('#v', '.in', 'aria-label'), 'Size, not known'); await t.run(() => { window.kept = []; navigator.clipboard.writeText = async (s) => window.kept.push(s); }); await t.click('#v'); assert.equal(await t.run(() => window.kept.length), 0); clean();
});
test('a number that comes after a wait does not move what is under it', async () => {
  await t.put('<pro-value id="v" label="Loudness" busy unit="LUFS"></pro-value>'); const was = (await t.at('#v')).h; await t.set('#v', { busy: false, value: -14.2 }); await t.wait(40); near((await t.at('#v')).h, was, 0.1); clean();
});
test('numbers under each other keep their points under each other, also with a sum, a trend or a note', async () => {
  await t.put('<div style="width:260px"><pro-value flat label="a" value="-14.2" unit="LUFS"></pro-value><pro-value flat label="b" value="3" of="12"></pro-value><pro-value flat label="c" value="1204.55" unit="MB" trend="up"></pro-value><pro-value flat label="d" value="7" unit="LU" note="fine"></pro-value><pro-value id="w" flat label="e" value="ProRes 422"></pro-value></div>'); await t.wait(60);
  const [ends, last, room] = await t.run(() => { const all = [...document.querySelectorAll('pro-value')], right = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().right; }; return [all.slice(0, 4).map((v) => right(v.shadowRoot.querySelector('.w'))), right(document.querySelector('#w').shadowRoot.querySelector('.w')), document.querySelector('#w').getBoundingClientRect().right]; });
  for (const x of ends) near(x, ends[0], 0.6); near(last, room - 4, 1); clean();
});
test('a number says that it was copied in the place of its name, and nothing beside it moves', async () => {
  await t.put('<div style="display:flex;gap:10px"><pro-value id="v" label="Rate" value="48" unit="kHz" copy></pro-value><b id="n">next</b></div>'); await t.run(() => { navigator.clipboard.writeText = async (s) => { window.kept = s; }; }); const was = (await t.at('#n')).l;
  await t.click('#v'); await t.wait(40); assert.equal(await words('#v', '.label'), 'Copied'); assert.equal((await t.at('#n')).l, was); assert.equal(await t.run(() => window.kept), '48 kHz'); await t.wait(1600); assert.equal(await words('#v', '.label'), 'Rate'); clean();
});
test('a bar under a number has the colour of its number, and one whose copying is asked for later has a button', async () => {
  await sharp(); await t.put('<pro-value id="v" label="Disk" value="82" unit="%" level="0.8" tone="warn"></pro-value>'); const b = await t.at('#v', '.bar'), [is] = await t.colours([[b.l + 6, b.y]], 1, 1); assert.ok(alike(is, await t.colour('warn')), `${is}`);
  assert.equal(await part('#v', '.in', (el) => el.localName), 'div'); await t.set('#v', { copy: true }); await t.wait(40); assert.equal(await part('#v', '.in', (el) => el.localName), 'button'); clean();
});
test('an empty place that is low is one line where all of it has room beside each other, and drops its sentence where it has not', async () => {
  const at = async (w) => { await t.put(`<div style="height:62px;width:${w}px"><pro-empty id="e" kind="gone" heading="The file is not here">It was on the drive Tour.<pro-button slot="action">Find it…</pro-button></pro-empty></div>`); await t.wait(80); return [await part('#e', '', (el) => el.hasAttribute('data-flat')), await part('#e', '.t', (el) => el.checkVisibility()), await part('#e', '.h', (el) => el.scrollWidth <= el.clientWidth)]; };
  eq(await at(420), [true, true, true]); eq(await at(220), [false, false, true]); clean();
});

// Jobs.
const job = (more, inner = '') => `<pro-progress ${more}>${inner}</pro-progress>`;
test('why a job failed has the whole width where nothing stands beside it', async () => {
  await t.put(`<div style="width:300px">${job('id="p" label="Export" state="failed" value="62" why="The disk is full, and so is the other one. Free 4 GB."')}</div>`); assert.equal((await t.at('#p', '.note')).w, 300); clean();
});
test('a large job ends where its place does once it has no button, and the edge of what is done keeps its width', async () => {
  await sharp(); await t.put(`<div style="width:300px">${job('id="p" label="Export" value="3" big')}</div>`); const b = await t.at('#p', '.bar'), [is] = await t.colours([[b.l + b.w * 0.03 - 1, b.y]], 1, 4); assert.ok(alike(is, await t.colour('accent')), `${is}`);
  await t.set('#p', { state: 'done' }); await t.wait(40); near((await t.at('#p', '.bar')).r, (await t.at('#p')).r, 0.1); clean();
});
test('a small button beside a job ends where its bar does', async () => {
  for (const state of ['running', 'failed']) { await t.put(`<div style="width:300px">${job(`id="p" label="Copy" value="70" stop="" why="No" state="${state}"`, '<pro-button slot="action" size="small">Show</pro-button>')}</div>`); await t.wait(40); const box = await t.at('#p'), edge = await t.run(() => { const b = document.querySelector('#p pro-button').shadowRoot.querySelector('button'); return b.getBoundingClientRect().right - parseFloat(getComputedStyle(b).borderRightWidth); }); near(edge, box.r, 0.1); } clean();
});
test('the name of a job that is cut keeps its end, and its note that is cut is whole in its tip', async () => {
  await t.put(`<div style="width:240px">${job('id="p" label="Export of the interview with the second camera, take 12.mov" value="4" note="Reading the sound of the second camera and of the third"')}</div>`); await t.wait(60); assert.match(await words('#p', '.label'), /…|\.\.\./); assert.match(await words('#p', '.label'), /12\.mov$/); assert.equal(await attr('#p', '.note', 'data-pro-tip'), 'Reading the sound of the second camera and of the third'); clean();
});
test('a job that is stopped by its button keeps the focus, and Tab goes on to the next', async () => {
  await t.put(`<pro-jobs id="j">${['A', 'B', 'C'].map((l) => job(`id="${l}" label="${l}" value="4"`)).join('')}</pro-jobs>`); await t.run(() => { document.addEventListener('stop', (e) => { e.target.state = 'stopped'; }); }); await t.focus('#j'); await t.key('Enter'); await t.wait(60); await t.key('Tab', 'Enter'); await t.wait(60);
  assert.equal(await deep(), 'pro-progress#A div.bar'); await t.key('Tab'); assert.match(await deep(), /^pro-progress#B button/); await t.key('Shift+Tab', 'Shift+Tab'); await t.wait(20); await t.focus('#B'); await t.key('Escape'); assert.equal(await deep(), 'pro-jobs#j button.button');
  await t.run(() => { for (const p of document.querySelectorAll('pro-progress')) p.state = 'running'; }); await t.wait(40); await t.key('Enter'); await t.wait(60); await t.key('Enter'); await t.wait(60); assert.equal(await deep(), 'pro-jobs#j div.list', 'and after Stop all it is still in the list'); clean();
});
test('one job that failed hides nothing of how far the others are, and jobs of no known length are told without a number', async () => {
  await sharp(); await t.put(`<pro-jobs id="j">${job('label="A" value="12"')}${job('label="B" state="failed"')}</pro-jobs><pro-jobs id="k">${job('label="Reading"')}</pro-jobs><pro-jobs id="w" as-bar>${job('label="Reading"')}</pro-jobs><pro-jobs id="f">${job('label="A" state="done"')}</pro-jobs>`); await t.wait(60); const r = await t.at('#j', '.ring'), u = r.w / 16, [is] = await t.colours([[r.x + 6 * u * Math.sin(0.4), r.y - 6 * u * Math.cos(0.4)]], 1, 1); assert.ok(alike(is, await t.colour('accent')), `${is}`);
  assert.equal(await attr('#k', '.button', 'aria-label'), 'Jobs: 1'); assert.equal(await attr('#w', '.button', 'aria-label'), 'Reading, Working. Jobs: 1'); assert.equal(await attr('#f', '.is', 'stroke-dasharray'), 'none'); clean();
});

// What explains.
const over = async (sel, inner) => { const p = await t.at(sel, inner); await t.page.mouse.move(p.x - 1, p.y); await t.page.mouse.move(p.x, p.y); };
test('what comes of a gesture has room for its words in a narrow place, also beside a long one', async () => {
  await t.open({ hasTouch: true }); await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put('<pro-knob id="k" label="Gain" value="3" min="-60" max="12"></pro-knob><div style="width:250px"><pro-info id="i"></pro-info></div>'); const k = await t.at('#k'); await t.page.touchscreen.tap(k.x, k.y); await t.wait(400);
  const all = await part('#i', '.card', (el) => [...el.querySelectorAll('dd')].map((d) => [d.textContent, d.getBoundingClientRect().width])); assert.ok(all.length > 3); for (const [says, w] of all) assert.ok(w > 60, `${says} has ${w}`); clean();
});
test('the line of hints begins where its room does, says why a thing is off, and cuts what is longer than all of it', async () => {
  await t.put('<div id="w" style="width:420px"><pro-hints id="h" rest="Drag a clip onto the timeline and let it go"></pro-hints></div><pro-button id="b" disabled why="Choose a clip first">Trim</pro-button>'); const h = await t.at('#h'), first = () => part('#h', '.in > span', (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top }; });
  near((await first()).l, h.l + 12, 0.1); await over('#b'); await t.wait(60); assert.equal(await words('#h', '.in'), 'Trim Choose a clip first'); await t.page.mouse.move(600, 500);
  await t.run(() => { document.querySelector('#w').style.width = '120px'; document.querySelector('#h').news('Saved as Interview, take 12, on the disk Tour'); }); await t.wait(40); const r = await first(); assert.ok(r.t < h.b && r.r <= h.l + 120 - 11, JSON.stringify(r)); clean();
});
test('How do I…? is no landmark of the window, keeps each key beside its name, and says nothing of Enter where that does nothing', async () => {
  await t.put('<pro-help id="h" agent agent-why="It is at work"><script type="application/json">{"split":{"label":"Split","how":"Cuts the clip in two.","keys":"s"}}</script></pro-help>'); await t.run(() => document.querySelector('#h').show('split')); await t.wait(60);
  assert.equal(await part('#h', '', (el) => el.shadowRoot.querySelectorAll('footer, header:not([role]), main, nav').length), 0); const [name, key] = await part('#h', '.item', (el) => ['.name', 'pro-keycap'].map((s) => el.querySelector(s).getBoundingClientRect()).map((r) => [r.left, r.right])); near(key[0] - name[1], 8, 1);
  assert.equal(await words('#h', '.k'), '↩ Show me'); await t.run(() => document.querySelector('#h').show('zzzz')); await t.wait(40); assert.equal(await words('#h', '.k'), ''); clean();
});
test('a long word that nothing fits goes on to a second line in How do I…?', async () => {
  await t.page.setViewportSize({ width: 390, height: 600 }); await t.put('<pro-help id="h"></pro-help>'); await t.run(() => document.querySelector('#h').show('zq'.repeat(50))); await t.wait(40); assert.equal(await part('#h', '.list', (el) => el.scrollWidth - el.clientWidth), 0); clean();
});

// What was done.
const PAST = '<pro-history id="h" style="height:200px;width:240px"></pro-history>', done = (labels, more = '') => t.run(([all, m]) => { const h = window.h = new ProUndoStack(document, { keys: false, limit: m.limit ?? 200 }), el = document.createElement('i'); for (const [label, who = 'You', same] of all) h.push({ label, who, undo() {}, redo() {}, ...(same && { steps: [{ el }] }) }); }, [labels, more || {}]), many = (n) => Array.from({ length: n }, (_, i) => [`Step ${i + 1}`]);
const heres = () => part('#h', '.in', (el) => [...el.querySelectorAll('.here')].map((s) => s.querySelector('.t').textContent)), inSight = () => part('#h', '.in', (el) => { const a = el.getBoundingClientRect(), b = el.querySelector('.here').getBoundingClientRect(); return b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5; });
test('where it is in the history stays in sight while it goes back and on again, and focus() goes there', async () => {
  await t.put(PAST); await done([...many(40), ['By the agent', 'Agent']]); await t.wait(60); assert.equal(await inSight(), true); for (const at of [30, 12, 0, 25]) { await t.run((n) => window.h.goTo(n), at); await t.wait(40); assert.equal(await inSight(), true, `at ${at}`); }
  await t.focus('#h'); assert.equal(await deep(), 'pro-history#h button.step'); assert.equal(await part('#h', '.here', (el) => el.matches(':focus')), true); clean();
});
test('of steps that are folded into one line, one line alone is where it is, and the line that unfolds stays under the pointer', async () => {
  await t.put(PAST); await done([...many(8), ['Blur 12', 'You', true], ['Blur 14', 'You', true], ['Blur 15', 'You', true]]); await t.wait(60); eq(await heres(), ['Blur 15']); const f = await t.at('#h', '.fold'); await t.click('#h', '.fold'); await t.wait(60); eq(await heres(), ['Blur 15']); near((await t.at('#h', '.fold')).y, f.y, 1); clean();
});
test('a history that has forgotten its first steps does not say that it goes back to how it was opened', async () => {
  await t.put(PAST); await done(many(5), { limit: 5 }); await t.wait(40); assert.equal(await words('#h', '.step .t'), 'As it was opened'); await t.run(() => window.h.push({ label: 'One more', undo() {}, redo() {} })); await t.wait(40); assert.equal(await words('#h', '.step .t'), 'As far back as it goes'); assert.equal(await t.run(() => window.h.dropped), 1); clean();
});

// The keys of the page.
const sheetOf = async () => { await t.put('<pro-keys-sheet id="k" editable></pro-keys-sheet>'); await t.run(() => { const k = ui.pageKeys(); for (const [keys, label, group] of [['s', 'Split', 'Edit'], ['mod+d', 'Duplicate', 'Edit'], ['mod+=', 'Zoom in', 'View'], ['f', 'Full screen', 'View'], ...Array.from({ length: 9 }, (_, i) => [`alt+${i + 1}`, `More ${i}`, 'Play'])]) k.add({ keys, label, group, run() {} }); document.querySelector('#k').show(); }); await t.wait(250); };
const lineAt = () => t.run(() => document.querySelector('#k').shadowRoot.activeElement?.querySelector('.t')?.textContent ?? '');
test('a key sheet whose keys have no groups has no heading over them', async () => {
  await t.put('<pro-keys-sheet id="k"></pro-keys-sheet>'); const heads = () => part('#k', '.all', (el) => [...el.querySelectorAll('h3')].map((h) => h.textContent)), add = (more) => t.run((m) => ui.pageKeys().add({ keys: 's', label: 'Split', run() {}, ...m }), more).then(() => t.run(() => { document.querySelector('#k').close(); document.querySelector('#k').show(); })).then(() => t.wait(80));
  await add({}); eq(await heads(), []); await add({ keys: 'f', label: 'Full screen', group: 'View' }); eq(await heads(), ['View', 'Other']); clean();
});
test('the field of the key sheet stays where it is while it is typed in and while a key is changed', async () => {
  await t.open({ viewport: { width: 720, height: 520 } }); await sheetOf(); const at = async () => (await t.at('#k', '.find')).t, was = await at(); await t.page.keyboard.type('zoom'); await t.wait(40); assert.equal(await at(), was); await t.page.keyboard.type('xx'); await t.wait(40); assert.equal(await at(), was); await t.run(() => { const i = document.querySelector('#k').shadowRoot.querySelector('input'); i.value = ''; i.dispatchEvent(new Event('input')); }); await t.key('ArrowDown', 'Enter', 'x'); await t.wait(60); assert.equal(await at(), was); clean();
});
test('the lines of the key sheet are one stop that arrows walk, a line keeps the focus once it has its new key, and Delete gives the first one back', async () => {
  await sheetOf(); assert.equal(await part('#k', '.all', (el) => el.querySelectorAll('[tabindex="0"]').length), 1); await t.key('ArrowDown'); assert.equal(await lineAt(), 'Split'); await t.key('ArrowDown'); assert.equal(await lineAt(), 'Duplicate'); await t.key('Enter', 'x'); await t.wait(80); assert.equal(await lineAt(), 'Duplicate');
  const keys = () => t.run(() => ui.pageKeys().entries.find((x) => x.label === 'Duplicate').keys); assert.equal(await keys(), 'x'); assert.match(await part('#k', '.line:focus', (el) => el.getAttribute('aria-description')), /^Delete gives .*D back$/); await t.key('Delete'); await t.wait(60); assert.equal(await keys(), 'mod+d'); assert.equal(await lineAt(), 'Duplicate');
  await t.key('Enter', 's'); await t.wait(60); assert.match(await deep(), /^pro-button button|pro-button/); await t.key('Enter'); await t.wait(60); assert.equal(await lineAt(), 'Duplicate', 'also after it was left as it is'); clean();
});
test('the words of the key sheet begin on the line of its field and end on that of its button', async () => {
  await sheetOf(); const f = await t.at('#k', '.find'), [h, l] = await part('#k', '.all', (el) => ['h3', '.line .t'].map((s) => { const r = document.createRange(); r.selectNodeContents(el.querySelector(s)); return r.getBoundingClientRect().left; })); near(h, f.l, 0.6); near(l, f.l, 0.6); clean();
});

// What was said.
const CHAT = (more, attrs = 'label="Chat"') => `<div style="width:320px;height:240px"><pro-log id="l" ${attrs}>${more}</pro-log></div>`;
test('entries that say no time have one name over them, as those that do', async () => {
  await t.put(CHAT('<pro-entry label="Agent" time="2026-12-18T10:10">One</pro-entry><pro-entry label="Agent">Two</pro-entry><pro-entry label="Agent">Three</pro-entry><pro-entry label="Mia">Four</pro-entry>')); await t.wait(60);
  eq(await t.run(() => [...document.querySelectorAll('pro-entry')].map((e) => e.shadowRoot.querySelector('.who').checkVisibility())), [true, false, false, true]); clean();
});
test('words after a folded step say whose they are, where no words before the step did', async () => {
  await t.put(CHAT('<pro-entry by="me" label="You">Cut it</pro-entry><pro-entry label="Agent" foldable heading="Looked">x</pro-entry><pro-entry label="Agent">It is cut.</pro-entry><pro-entry label="Agent" foldable heading="Checked">x</pro-entry><pro-entry label="Agent">It reads well.</pro-entry>')); await t.wait(60);
  eq(await t.run(() => [...document.querySelectorAll('pro-entry')].map((e) => e.shadowRoot.querySelector('.who').checkVisibility())), [true, false, true, false, false]); clean();
});
test('the words of a talk are chosen by a drag over them, from one entry into the next', async () => {
  await t.open(); await t.put(CHAT('<pro-entry id="a" label="Agent">I took out nine pauses.</pro-entry><pro-entry id="b" label="Agent">And one breath.</pro-entry>')); await t.wait(60); const a = await t.at('#a', '.text'), b = await t.at('#b', '.text'); await t.page.mouse.move(a.l + 1, a.y); await t.page.mouse.down(); await t.page.mouse.move(b.l + 60, b.y, { steps: 5 }); await t.page.mouse.up();
  assert.match(await t.run(() => String(getSelection())), /^I took out nine pauses\.\s+And one/); clean();
});
test('a step with a long heading keeps its sign whole and its words on the line of the others', async () => {
  await t.put(CHAT('<pro-entry foldable state="sent" heading="Listened to the whole of it from its beginning to its end and on" took="12">a</pro-entry><pro-entry foldable state="failed" heading="Exported">b</pro-entry>')); await t.wait(60);
  const [a, b] = await t.run(() => [...document.querySelectorAll('pro-entry')].map((e) => e.shadowRoot.querySelector('.fold .h').getBoundingClientRect().left)); near(a, b); clean();
});
test('what can be done about your own words ends where they end, and with a finger their tools begin or end there', async () => {
  const talk = CHAT('<pro-entry by="me" id="a" state="failed">Send it<pro-button slot="action" size="small">Send again</pro-button></pro-entry><pro-entry by="me" id="b" state="waiting">And that</pro-entry><pro-entry id="c" label="Agent">Done<pro-button slot="tools" kind="quiet" icon="copy" label="Copy"></pro-button></pro-entry>');
  const right = (sel, inner) => part(sel, inner, (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().right; });
  await t.put(talk); await t.wait(60); const [a, b] = [await t.at('#a', '.text'), await t.at('#b', '.text')]; near(await part('#a pro-button', 'button', (el) => el.getBoundingClientRect().right - el.clientLeft), a.r); near(await right('#b', '.back'), b.r);
  await t.open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } }); await t.put(talk); await t.wait(60); const icon = await t.at('#c pro-button', 'svg'), text = await t.at('#c', '.text'); assert.ok(Math.abs(icon.l - text.l) < 2.5, `${icon.l} at ${text.l}`); clean();
});
test('↑ brings back what was said last in a field of ours as well, with the caret behind it, and not while its list is walked', async () => {
  await t.open(); await t.put(`${CHAT('<pro-entry by="me">Hello there</pro-entry>', 'label="Chat" for="f"')}<pro-text id="f" label="Say" enter="send"></pro-text>`);
  await t.run(() => { window.n = 0; const f = document.querySelector('#f'); document.querySelector('#l').addEventListener('again', (e) => { window.n += 1; f.restore(e.detail.text); }); f.focus(); });
  await t.key('Shift+ArrowUp'); assert.equal(await t.run(() => window.n), 0); await t.key('ArrowUp'); await t.wait(60); await t.page.keyboard.type('!'); eq(await t.run(() => [window.n, document.querySelector('#f').value]), [1, 'Hello there!']); await t.key('ArrowUp'); assert.equal(await t.run(() => window.n), 1); clean();
});
test('a line of a job that is read stays where it is while the oldest go', async () => {
  await t.put('<div style="width:320px;height:120px"><pro-log id="l" as-lines most="200" label="Export"></pro-log></div>'); await t.run(() => { for (let i = 0; i < 200; i += 1) document.querySelector('#l').print(`line ${i}`); }); await t.wait(80); await over('#l'); await t.page.mouse.wheel(0, -300); await t.wait(200);
  const read = () => part('#l', '.rows', (el) => { const top = el.getRootNode().host.getBoundingClientRect().top, r = [...el.children].find((x) => x.getBoundingClientRect().bottom > top); return [r.textContent, Math.round(r.getBoundingClientRect().top - top)]; }), was = await read();
  for (const n of [1, 50, 30]) { await t.run((k) => { for (let i = 0; i < k; i += 1) document.querySelector('#l').print(`new ${i}`); }, n); await t.wait(80); eq(await read(), was, `after ${n} more`); } clean();
});
test('one that is new is counted without the word for several, and a warning has its colour under both of its names', async () => {
  await t.put(CHAT('<pro-entry label="Mia">One</pro-entry>', 'label="Chat" noun="messages" open="false"')); await t.wait(40); const more = async () => { await t.run(() => { const e = document.createElement('pro-entry'); e.label = 'Mia'; e.textContent = 'More'; document.querySelector('#l').append(e); }); await t.wait(50); return words('#l', '.many'); };
  eq([await more(), await more()], ['1 new', '2 new messages']); await t.put('<pro-log id="j" as-lines label="Job"></pro-log>'); const [a, b, c] = await t.run(() => { const j = document.querySelector('#j'); for (const l of ['warn', 'warning', '']) j.print('x', l); return [...j.shadowRoot.querySelectorAll('.rows div')].map((x) => getComputedStyle(x).color); }); assert.equal(a, b); assert.notEqual(b, c); clean();
});

// Files. A drag of them as a browser tells it: until they are let go only their kinds are known.
const files = (sel, list, steps = ['dragenter', 'dragover', 'drop']) => t.run(([s, all, how]) => { const el = document.querySelector(s), r = el.getBoundingClientRect(), data = new DataTransfer(); for (const [name, type] of all) data.items.add(new File(['abcd'], name, { type })); for (const k of how) { const e = new DragEvent(k, { bubbles: true, composed: true, cancelable: true, dataTransfer: data, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }); if (k !== 'drop') Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], items: all.map(([, type]) => ({ kind: 'file', type })), files: [], dropEffect: 'none' } }); el.dispatchEvent(e); } }, [sel, list, steps]);
const WAV = ['Rain.wav', 'audio/wav'], TXT = ['notes.txt', 'text/plain'], PNG = ['Cover.png', 'image/png'], beside = () => t.run(() => [...document.querySelectorAll('[popover]')].filter((x) => x.matches(':popover-open')).map((x) => x.textContent.trim()).join());
const lit = () => t.run(() => [...document.querySelectorAll('pro-drop, pro-file')].filter((x) => x.hasAttribute('data-can')).map((x) => x.id).join(' '));
const PLACES = '<div style="width:300px;display:grid;gap:8px"><pro-drop id="a" accepts="audio/*" many label="Drop sounds here"></pro-drop><pro-drop id="p" accepts="image/*"></pro-drop><pro-drop id="off" disabled why="The disk is full"></pro-drop><pro-drop id="clip" accepts="clip"></pro-drop><pro-file id="f" kind="field" label="Sound" accepts="audio/*" many></pro-file><pro-file id="busy" kind="field" label="Sound" value="Old.wav" busy="Reading" progress="0.4"></pro-file><p id="under">under</p></div>';
test('files over the window light the places that would take them and no other', async () => {
  await t.open(); await as('graphite'); await t.put(PLACES); const edge = (id) => t.run((i) => getComputedStyle(document.querySelector(i).shadowRoot.querySelector('pro-empty')).borderTopColor.match(/\d+/g).map(Number), id);
  await files('#under', [WAV], ['dragenter']); assert.equal(await lit(), 'a f'); assert.ok(alike(await edge('#a'), await t.colour('accent')), 'its edge is lit'); assert.ok(!alike(await edge('#off'), await t.colour('accent')));
  await files('#under', [PNG], ['dragenter']); assert.equal(await lit(), 'p'); await files('#under', [PNG], ['dragleave']); assert.equal(await lit(), ''); clean();
});
test('a place under a file says once what comes of it, and is not lit where it takes no such file or none now', async () => {
  await t.open(); await t.put(PLACES); const over = async (sel, file) => { await files(sel, [file], ['dragenter', 'dragover']); const is = [await t.get(sel, 'over'), await beside(), await t.style(sel, null, 'outlineStyle')]; await files(sel, [file], ['dragleave']); return is; };
  eq(await over('#a', WAV), [true, '', 'none'], 'it says it in its middle'); eq(await over('#a', PNG), [false, 'It is not a sound', 'none']); eq(await over('#off', WAV), [false, 'The disk is full', 'none']); eq(await over('#f', WAV), [true, 'Sound', 'none']); eq(await over('#busy', WAV), [false, 'Not now', 'none']);
  await files('#busy', [WAV]); assert.equal(await t.get('#busy', 'value'), 'Old.wav', 'what is still read is not put in the place of'); clean();
});
test('nothing under a place or a field of files moves when a file is taken or refused, and what was left out is said beside what was taken', async () => {
  await t.open(); await t.put(PLACES); const at = async () => (await t.at('#under')).t, was = await at(); await files('#a', [WAV, TXT]); await t.wait(80); assert.equal(await words('#a', '.why'), 'notes.txt is not a sound'); near(await at(), was, 0.1);
  await files('#f', [WAV, TXT]); await t.wait(80); eq([await words('#f', '.file'), await words('#f', '.why')], ['Rain.wav', 'notes.txt is not a sound']); near(await at(), was, 0.1); await files('#f', [WAV]); await t.wait(80); eq([await words('#f', '.why'), await words('#f', '.size')], ['', '4 B']); near(await at(), was, 0.1);
  await t.put('<div style="width:300px"><pro-file id="f" kind="field" label="Cover"></pro-file></div>'); const h = (await t.at('#f')).h; await files('#f', [PNG]); await t.wait(80); near((await t.at('#f')).h, h, 0.1); clean();
});
test('in a narrow field the name of a file is read and what can be done stays inside, and a long reason leaves the name whole', async () => {
  for (const size of ['mouse', 'finger']) {
    await t.open(); await t.run((s) => { document.documentElement.dataset.proSize = s; }, size); await t.put('<div style="width:170px"><pro-file id="f" kind="field" label="Sound" value="Rain.wav"></pro-file></div><div style="width:290px"><pro-file id="m" value="Rain.wav" missing="On the drive Tour, which is not here"></pro-file></div>'); await t.wait(60);
    const all = await t.at('#f', '.all'), x = await t.at('#f', '.x'); assert.equal(await words('#f', '.file'), 'Rain.wav', size); assert.ok(x.r <= all.r && x.b <= all.b, size); assert.equal(await words('#m', '.file'), 'Rain.wav', size); assert.equal(await part('#m', '.file', (el) => el.scrollWidth <= el.clientWidth), true, size); assert.equal(await attr('#m', '.why span', 'data-pro-tip'), 'On the drive Tour, which is not here');
  } clean();
});
test('how far the reading of a file is stands within the corners of its field, crosses no button, and is told', async () => {
  await t.open(); await t.put('<div style="width:300px"><pro-file id="f" kind="field" label="Sound" value="Rain.wav" busy="Reading" progress="0.4"></pro-file><pro-file id="b" label="Sound" value="Rain.wav" busy="Reading" progress="0.4"></pro-file></div>'); await t.wait(60);
  eq(await part('#f', '.run', (el) => [el.getAttribute('role'), el.getAttribute('aria-label'), el.getAttribute('aria-valuenow'), getComputedStyle(el).borderTopLeftRadius !== '0px']), ['progressbar', 'Reading', '40', true]); assert.ok((await t.at('#b', '.run')).l >= (await t.at('#b', '.pick')).r); clean();
});
test('an empty place whose only words are those of its button has no line for a sentence, and in one line all of it is inside', async () => {
  await t.open(); await t.put('<div style="width:120px;height:50px"><pro-drop id="d" style="height:100%" label="Drop here"></pro-drop></div><pro-empty id="e" heading="No clips"><pro-button slot="action">Add</pro-button></pro-empty>'); await t.wait(80); assert.equal(await part('#e', '.t', (el) => el.hidden), true);
  const d = await t.at('#d'), b = await t.at('#d', 'pro-button'); assert.ok(b.r < d.r && b.l > d.l, `${b.l} ${b.r} in ${d.l} ${d.r}`); assert.equal(await part('#d', 'pro-empty', (el) => { const n = el.shadowRoot.querySelector('.in'); return n.scrollWidth <= n.clientWidth; }), true); clean();
});
