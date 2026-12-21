// What a close look at the frame around the work found, from the dialog to the messages, each held by what is drawn and done.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, clean = () => eq(t.errors, []);
const as = (scheme, scale = 1) => t.run(([s, n]) => { document.documentElement.dataset.proScheme = s; document.documentElement.style.setProperty('--pro-scale', n); }, [scheme, scale]);
const sharp = (scheme = 'graphite', more = {}) => t.open({ deviceScaleFactor: 2, ...more }).then(() => as(scheme));
// What has the focus, through every shadow root, as `pro-dialog button.close`.
const deep = () => t.run(() => { let a = document.activeElement, was = ''; while (a?.shadowRoot?.activeElement) { was = `${a.localName}${a.id && `#${a.id}`} `; a = a.shadowRoot.activeElement; } return `${was}${a.localName}${a.id && !was ? `#${a.id}` : ''}${a.classList[0] ? `.${a.classList[0]}` : ''}`; });
const part = (sel, inner, fn, arg) => t.run(([s, i, f, x]) => new Function('el', 'arg', `return (${f})(el, arg)`)(i ? document.querySelector(s).shadowRoot.querySelector(i) : document.querySelector(s), x), [sel, inner, String(fn), arg]);
const attr = (sel, inner, name) => part(sel, inner, (el, n) => el.getAttribute(n), name);
const cut = (sel, inner) => part(sel, inner, (el) => el.scrollWidth > el.clientWidth);

// Dialogs.
const FOOT = '<pro-button slot="foot" id="no" data-pro-close>Cancel</pro-button><pro-button slot="foot" id="go" kind="first" data-pro-close="yes">Export</pro-button>';
const show = async (more = '', inner = '<pro-text id="n" label="Name" value="First cut"></pro-text>') => { await t.put(`<button id="o">o</button><pro-dialog id="d" heading="Export" ${more}>${inner}${FOOT}</pro-dialog>`); await t.run(() => { document.querySelector('#o').focus(); document.querySelector('#d').show(); }); await t.wait(60); };
test('a question is read to its end, however long it is', async () => {
  await show('kind="question" size="small"', 'It is nowhere else.');
  await t.set('#d', { heading: 'Throw away the take that was recorded this morning with the second camera in the studio?' }); await t.wait(40); assert.equal(await cut('#d', 'h2'), false); assert.ok((await t.at('#d', 'h2')).h > 30, 'on two lines'); clean();
});
test('a dialog that works on something has one Cancel, a cross that is dim, and the focus, which it gives back', async () => {
  await sharp(); await show(); await t.focus('#go'); const bright = await part('#d', '.close', (el) => getComputedStyle(el).color); await t.set('#d', { busy: 'Writing the file' }); await t.wait(60);
  assert.equal(await part('#d', 'pro-progress', (el) => el.shadowRoot.querySelector('button').hidden), true, 'it has no second button to stop it'); assert.notEqual(await part('#d', '.close', (el) => getComputedStyle(el).color), bright);
  assert.match(await deep(), /^pro-dialog#d dialog/); await t.set('#d', { busy: false }); await t.wait(60); assert.equal(await deep(), 'pro-button#go button.first'); clean();
});
test('a dialog of words alone begins at its first button and not at its cross', async () => {
  await show('', 'Some words.'); assert.equal(await deep(), 'pro-button#no button.plain'); clean();
});
test('what Enter kept in a dialog is not taken back by the next Escape, which closes it', async () => {
  await show(); await t.page.keyboard.type('Second'); await t.key('Enter', 'Escape'); await t.wait(60); eq([await t.get('#n', 'value'), await t.get('#d', 'open')], ['Second', false]); clean();
});
test('Escape in a number of a dialog leaves what the app set while the focus was in it', async () => {
  await t.put('<pro-dialog id="d" heading="Style" width="400"><pro-field id="n" label="Duration" value="1" step="0.1" min="0.1"></pro-field></pro-dialog>'); await t.set('#d', { open: true }); await t.wait(60);
  await t.focus('#n'); await t.page.keyboard.type('1.4'); await t.key('Enter'); assert.equal(await t.get('#n', 'value'), 1.4); await t.set('#n', { value: 1 });
  await t.key('Escape'); await t.wait(60); eq([await t.get('#n', 'value'), await part('#n', 'input', (el) => el.value), await t.get('#d', 'open')], [1, '1.0', false]); clean();
});
test('the edge of a dialog at the side is taken from both sides, is seen, says its size and is sized by keys', async () => {
  await sharp(); await show('kind="side" size="small"'); const wide = async () => (await t.at('#d', 'dialog')).w, e = await t.at('#d', '.edge'), was = await wide();
  await t.dragBy({ x: e.x - 4, y: e.y }, -80, 0, { hold: true }); near(await wide(), was + 80, 4); assert.ok(alike((await t.colours([[(await t.at('#d', '.edge')).x, 60]], 1, 1))[0], await t.colour('accent')), 'it is lit while it is held'); await t.page.mouse.up();
  assert.equal(Number(await attr('#d', '.edge', 'aria-valuenow')), await wide()); assert.equal(await attr('#d', '.edge', 'aria-orientation'), 'vertical');
  await part('#d', '.edge', (el) => el.focus()); await t.key('Home'); assert.equal(await wide(), 200); await t.key('ArrowLeft'); assert.equal(await wide(), 216); await t.key('Delete'); assert.equal(await wide(), was); assert.equal(await attr('#d', '.edge', 'aria-valuetext'), `${was} px`); clean();
});

// Popovers.
const FIELDS = '<pro-slider id="s" label="Blur" value="12"></pro-slider><pro-check id="c">Only on faces</pro-check>', pop = (more = '', inner = FIELDS) => `<pro-popover id="p" heading="Shadow" ${more}><pro-button id="b" slot="open">Shadow</pro-button>${inner}</pro-popover>`;
const head = () => t.run(() => { const r = document.createRange(), s = document.querySelector('#p').shadowRoot.querySelector('.head span'); r.selectNodeContents(s); return [r.getBoundingClientRect().left, s.parentElement.getBoundingClientRect().left]; });
test('what opens from a cell that puts its words at the right or in capitals begins its own lines', async () => {
  await t.put(`<div style="text-align:right;white-space:nowrap;text-transform:uppercase">${pop('align="end"', '<p id="w" style="margin:0">Some words that are too long for the room a popover has in any window, so they have to go on to a second line, and then on to a third one as well, as words do when they are read.</p>')}</div>`); await t.click('#b'); await t.wait(60);
  const [words, box] = await head(); assert.ok(words - box < 24, 'its head begins at the left'); assert.ok((await t.at('#w')).h > 20, 'its words go on to a second line'); assert.equal(await part('#w', '', (el) => getComputedStyle(el).textTransform), 'none');
  await t.put(`<div style="text-align:center">${pop('align="middle"')}</div>`); await t.click('#b'); await t.wait(60); const [a, b] = await head(); assert.ok(a - b < 24); clean();
});
test('a popover with no room at either side of its button stands under it, and never out of the window', async () => {
  await t.page.setViewportSize({ width: 380, height: 600 }); for (const side of ['right', 'left']) { await t.put(`<div style="padding:60px 0 0 100px">${pop(`side="${side}" arrow`)}</div>`); await t.click('#b'); await t.wait(60); const r = await t.at('#p', '.float'), b = await t.at('#b'); assert.ok(r.l >= 0 && r.r <= 380, `${r.l} to ${r.r}`); assert.ok(r.t >= b.b, 'and covers no button'); const i = await t.at('#p', '.arrow'); near(i.x, b.x, 1); await t.key('Escape'); } clean();
});
test('a pin that was pressed is on also while the pointer is still over it, and unpinned the way back is to the button', async () => {
  await sharp(); await t.put(pop('pin')); await t.click('#b'); await t.click('#p', '.pin'); await t.wait(60); const p = await t.at('#p', '.pin'), [is] = await t.colours([[p.l + 3, p.y]], 1, 1); assert.ok(alike(is, await t.colour('accent')), `${is}`);
  await t.click('#p', '.pin'); await t.wait(40); assert.equal(await deep(), 'pro-popover#p button.pin'); await t.key('Escape'); assert.equal(await deep(), 'pro-button#b button.plain'); clean();
});
test('a pinned popover stays in the window when that grows smaller', async () => {
  await t.put(pop('pin')); await t.click('#b'); await t.click('#p', '.pin'); const h = await t.at('#p', '.head'); await t.drag({ x: h.l + 40, y: h.y }, { x: 860, y: 640 }); await t.page.setViewportSize({ width: 500, height: 400 }); await t.wait(60); const r = await t.at('#p', '.head'); assert.ok(r.r <= 500 && r.b <= 400, `${r.r}, ${r.b}`); clean();
});
test('focus() of a popover is that of what stands in it while it is open', async () => {
  await t.put(pop()); await t.run(() => document.querySelector('#p').show()); await t.wait(40); await t.focus('#p'); assert.equal(await deep(), 'pro-slider#s div.track'); await t.focus('#c'); await t.focus('#p'); assert.match(await deep(), /^pro-check#c/, 'what has it in there keeps it'); await t.key('Escape'); await t.focus('#p'); assert.equal(await deep(), 'pro-button#b button.plain'); clean();
});

// Questions in the place of a button.
const ask = (more = '') => `<pro-ask id="k" ${more}><pro-button id="b">Delete…</pro-button></pro-ask>`;
test('a question that is longer than its place goes on to another line, and one in a list stays as high as its line', async () => {
  await t.put(`<div style="display:flex;width:200px">${ask('text="Delete this take that was recorded this morning?" danger')}</div>`); await t.click('#b'); await t.wait(40); assert.equal(await cut('#k', '.t'), false); assert.ok((await t.at('#k', '.t')).h > 30); assert.ok((await t.at('#k')).w <= 200);
  await t.put('<pro-list style="width:240px"><pro-line id="l" value="a" label="A take" removable confirm="Take out this take that was recorded this morning?"></pro-line></pro-list>'); const was = (await t.at('#l')).h; await t.focus('#l'); await t.key('Delete'); await t.wait(40); assert.equal((await t.at('#l')).h, was); assert.ok((await t.at('#l', 'pro-ask')).h <= was); clean();
});
test('a second quick press on what asks falls on the question and leaves the focus on the safe word', async () => {
  await t.put(ask('text="Delete this take?" danger')); await t.double('#b'); await t.wait(40); assert.equal(await part('#k', '.no', (el) => el.matches(':focus-within')), true); await t.key('Escape'); assert.equal(await deep(), 'pro-button#b button.plain'); clean();
});
test('what is marked in the field of a question has the colour of the library, and its letters stand on the line of the button beside it', async () => {
  await sharp(); await t.put(ask('field="Name" value="HHH" yes="HHH"')); await t.run(() => document.querySelector('#k').ask()); await t.wait(60); const i = await t.at('#k', 'input'), row = Array.from({ length: 24 }, (_, n) => [i.l + 7 + n, i.y + 6]), accent = await t.colour('accent'); assert.ok((await t.colours(row, 1, 1)).some((c) => alike(c, accent)));
  await t.run(() => document.activeElement.blur()); await t.wait(40);
  const foot = async (sel) => { const r = await t.at('#k', sel), ys = Array.from({ length: 24 }, (_, n) => r.y + n / 2), xs = Array.from({ length: 30 }, (_, n) => r.l + 5 + n), all = await t.colours(ys.flatMap((y) => xs.map((x) => [x, y])), 0.5, 0.5); return Math.max(...ys.filter((y, n) => all.slice(n * 30, n * 30 + 30).some((c) => c[0] > 190))); };
  near(await foot('input'), await foot('.yes'), 0.5); clean();
});

// Drawers.
const drawer = async (label = 'Adjust', width = 390) => { await t.page.setViewportSize({ width, height: 600 }); await t.put(`<pro-button id="b" data-pro-opens="d">Adjust</pro-button><pro-drawer id="d"><pro-slider id="s" label="Blur" value="12"></pro-slider></pro-drawer>`); await t.set('#d', { label }); await t.wait(40); };
test('a drawer gives the focus back to its button, by Escape as by its cross, and takes it where its controls are', async () => {
  for (const width of [390, 800]) {
    await drawer('Adjust', width); await t.click('#b'); await t.focus('#d'); assert.equal(await deep(), 'pro-slider#s div.track', 'past its cross'); await t.key('Escape'); eq([await t.get('#d', 'open'), await deep()], [false, 'pro-button#b button.plain']);
    await t.click('#b'); await t.click('#d', '.close'); eq([await t.get('#d', 'open'), await deep()], [false, 'pro-button#b button.plain']);
    await t.click('#b'); await t.run(() => document.activeElement.blur()); await t.run(() => document.querySelector('#d').close()); assert.equal(await deep(), 'body', 'what never was in it is left alone');
  } clean();
});
test('controls that stand in a drawer by themselves have room at its sides and stand together at its top', async () => {
  const put = async (inner) => { await t.page.setViewportSize({ width: 390, height: 600 }); await t.put(`<pro-drawer id="d" label="Adjust" open>${inner}</pro-drawer>`); await t.wait(60); };
  for (const inner of ['<pro-slider label="Warmth"></pro-slider>', '<pro-slider label="Warmth"></pro-slider><pro-slider id="z" label="Tint"></pro-slider>']) {
    await put(inner); const s = await t.at('pro-slider'), top = await t.at('#d', '.top'); near(s.l, 10); near(s.r, 380); near(s.t - top.b, 8, 1); if (inner.includes('id="z"')) near((await t.at('#z')).t, s.b + 4, 1);
  }
  await put('<pro-panel heading="Voice">One</pro-panel><pro-panel id="z" heading="Room">Two</pro-panel>'); near((await t.at('pro-panel')).l, 0); near((await t.at('#z')).t, (await t.at('pro-panel')).b, 1);
  await put('<pro-tabs id="z"><div tab="a" data-label="Look">x</div></pro-tabs>'); near((await t.at('#z')).h, (await t.at('#d', '.in')).h, 1); clean();
});
test('a long name of a drawer stays on one line under its grip, and its cross is lit under the pointer', async () => {
  await sharp(); await drawer('A very long name of a drawer that does not fit in the width of a phone at all'); await t.click('#b'); await t.wait(40);
  assert.ok(await cut('#d', '.label-text')); assert.ok((await t.at('#d', '.label-text')).h < 24); const ink = () => part('#d', '.close', (el) => getComputedStyle(el).backgroundColor), was = await ink(); const c = await t.at('#d', '.close'); await t.page.mouse.move(c.x, c.y); await t.wait(150); assert.notEqual(await ink(), was); clean();
});

// What asks and what is set beside its control.
test('the two answers of a question stay beside each other where its words need all of the line', async () => {
  await t.put('<div style="width:200px"><pro-ask id="x" text="Delete the take that was recorded this morning?" danger></pro-ask></div>'); await t.wait(40); const [no, yes, words] = [await t.at('#x', '.no'), await t.at('#x', '.yes'), await t.at('#x', '.t')];
  near(no.t, yes.t); assert.ok(no.r < yes.l && no.t >= words.b, 'under the words, Keep first'); near(no.l, words.l); clean();
});
test('the line under the heading of a popover is seen on its ground, also when it is pinned', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<pro-popover id="x" heading="Look" pin><pro-button slot="open" id="b">Look</pro-button><p>Words</p></pro-popover>'); await t.click('#b'); await t.wait(80);
    for (const pinned of [false, true]) { if (pinned) { await t.click('#x', '.pin'); await t.wait(60); } const h = await t.at('#x', '.head'), [line, ground] = await t.colours([[h.x, h.b - .5], [h.x, h.b - 4]], 1, 1); assert.ok(!alike(line, ground, 20), `${scheme}: ${line} on ${ground}`); }
  } clean();
});

// Splits.
const split = (more) => t.put(`<pro-split id="x" ${more} style="width:600px;height:200px"><div slot="a">A</div><div slot="b">B</div></pro-split>`), line = async () => (await t.at('#x', '.line')).x, x0 = async () => (await t.at('#x')).l;
test('the line of a split that asks for more than there is moves with the hand and the key from the first pixel', async () => {
  for (const [more, way] of [['size="900" unit="px"', -1], ['size="900" unit="px" from-end', 1]]) {
    await split(more); let was = await line(); assert.equal(Number(await attr('#x', '.line', 'aria-valuenow')), 519); await t.dragBy(await t.at('#x', '.line'), way * 50, 0); near(await line(), was + way * 46, 5);
    await split(more); was = await line(); await t.focus('#x'); await t.key(way < 0 ? 'ArrowLeft' : 'ArrowRight'); near(await line(), was + way * 16, 1.5);
  } clean();
});
test('Delete puts the line of a split back, also where a double click puts a pane away, and it says the size it has in the room of now', async () => {
  await split('size="200" unit="px" folds="a"'); await t.focus('#x'); await t.key('End', 'Delete'); near(await line() - await x0(), 200, 1); await t.wait(600); eq((await t.said('change')).map((e) => [e.from, e.to]), [[200, 519], [519, 200]]);
  await split(''); await t.run(() => { document.querySelector('#x').style.width = '300px'; }); await t.focus('#x'); await t.wait(40); assert.equal(await attr('#x', '.line', 'aria-valuetext'), '150 px'); clean();
});

// Tabs.
const page = (v, words, more = '') => `<div tab="${v}" data-label="${words}" ${more}>${words}</div>`, MANY = [...'abcdefghijklmn'], tabs = (more, inner, style = 'width:420px;height:80px') => t.put(`<button id="o">o</button><pro-tabs id="x" label="Panes" style="${style}" ${more}>${inner}</pro-tabs>`).then(() => t.wait(60));
const tab = (v) => t.run((x) => { const r = [...document.querySelector('#x').shadowRoot.querySelectorAll('.tab')].find((b) => b.value === x).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.left, r: r.right }; }, v), along = () => part('#x', '.bar', (el) => el.scrollLeft);
test('a tab that is carried to the end of a long bar takes the bar along, and its mark stays on it', async () => {
  await tabs('value="b" order', MANY.map((v) => page(v, `Tab ${v}`)).join('')); const a = await tab('a'), bar = await t.at('#x', '.bar'); await t.drag(a, { x: bar.r + 60, y: a.y }, { hold: true }); await t.wait(200); assert.ok((await t.at('#x', '.to')).r <= bar.r + 2); await t.page.waitForFunction(() => { const b = document.querySelector('#x').shadowRoot.querySelector('.bar'); return b.scrollLeft + b.clientWidth > b.scrollWidth - 2; }); await t.page.mouse.up(); await t.wait(60);
  assert.equal(await part('#x', '', (el) => el.values.at(-1)), 'a'); assert.ok((await tab('a')).r <= bar.r + 1, 'where it was put down is in sight, though another is chosen'); clean();
});
test('a new count leaves a long bar where a hand put it, and another choice brings that in sight', async () => {
  await tabs('value="a"', MANY.map((v) => page(v, `Tab ${v}`)).join('')); const bar = await t.at('#x', '.bar'); await t.page.mouse.move(bar.x, bar.y); await t.page.mouse.wheel(0, 300); await t.page.waitForFunction(() => document.querySelector('#x').shadowRoot.querySelector('.bar').scrollLeft >= 300); const was = await along();
  await t.run(() => { document.querySelector('[tab=k]').dataset.count = 3; }); await t.wait(80); assert.equal(await along(), was); await t.set('#x', { value: 'n' }); await t.wait(80); assert.ok(await along() > was && (await tab('n')).r <= bar.r + 1); clean();
});
test('a finger that slides a bar of tabs chooses none, and a knob that is turned over one opens none', async () => {
  await t.open({ hasTouch: true, viewport: { width: 420, height: 400 } }); await tabs('value="a" order', MANY.map((v) => page(v, `Tab ${v}`)).join('')); const c = await tab('c'), hand = await t.context.newCDPSession(t.page), touch = (type, x) => hand.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: c.y }] });
  await touch('touchStart', c.x); for (let i = 1; i <= 8; i += 1) { await touch('touchMove', c.x - 15 * i); await t.wait(16); } await touch('touchEnd'); await t.wait(650); assert.ok(await along() > 40); eq(await t.said('choose'), []);
  await t.put(`<pro-tabs id="x" value="a" style="height:60px">${page('a', 'Mix') + page('b', 'Look')}</pro-tabs><pro-knob id="k" label="Gain" value="50"></pro-knob>`); await t.wait(60); await t.drag(await t.at('#k', '.dial'), await tab('b'), { hold: true }); await t.wait(650); await t.page.mouse.up(); assert.equal(await t.get('#x', 'value'), 'a'); assert.notEqual(await t.get('#k', 'value'), 50); clean();
});
test('Tab comes to the tab an app chose, also after the arrows went to one that is off', async () => {
  await tabs('value="a"', page('a', 'Mix') + page('b', 'Off', 'disabled') + page('c', 'Look')); await t.focus('#x'); await t.key('ArrowRight'); await t.focus('#o'); await t.set('#x', { value: 'c' }); await t.key('Tab'); assert.equal(await part('#x', '', (el) => el.shadowRoot.activeElement.value), 'c'); clean();
});
test('the name of a tab is typed in a field that has room for it and grows with it, and is as it was after Escape', async () => {
  await tabs('value="b"', page('a', 'Mix') + page('b', 'Look', 'data-rename')); const word = async () => (await t.at('#x', '[value=b] .w')).w, was = await word(); await t.focus('#x'); await t.key('F2'); assert.ok(await word() >= 80); await t.page.keyboard.type('Everything that is seen'); assert.equal(await cut('#x', '.rename'), false); await t.key('Escape'); near(await word(), was, .5); clean();
});
test('a tab at the end of a long bar stays in sight while its name is typed, and after it', async () => {
  await tabs('value="d"', ['Media', 'Transcript', 'Captions', 'Effects', 'Sound', 'Colour'].map((w, i) => page('abcdef'[i], w, 'data-rename')).join(''), 'width:300px;height:80px'); const bar = await t.at('#x', '.bar'), seen = async () => { const d = await tab('d'); assert.ok(d.r <= bar.r + 1, `${d.r} is past ${bar.r}`); assert.equal(await part('#x', '[value=d]', (el) => getComputedStyle(el).opacity), '1'); };
  await seen(); await t.focus('#x'); await t.key('F2'); await t.page.keyboard.type('Effects of the scene'); await seen(); await t.key('Enter'); await t.wait(200); await seen(); assert.equal(await part('#x', '[value=d]', (el) => el.getAttribute('aria-label')), 'Effects of the scene'); clean();
});
test('a chosen name wider than the bar is cut, and the arrows beside it say that there are others', async () => {
  await tabs('value="a"', page('a', 'Everything that is said in the interview') + page('b', 'Look') + page('c', 'Sound'), 'width:190px;height:80px'); const bar = await t.at('#x', '.bar');
  assert.ok((await tab('a')).r <= bar.r + 1); assert.match(await part('#x', '[value=a] .w', (el) => el.textContent), /…/); assert.equal(await part('#x', '.go.on', (el) => el.hidden), false); await t.click('#x', '.go.on'); await t.wait(200); assert.equal(await part('#x', '[value=b]', (el) => getComputedStyle(el).opacity), '1'); clean();
});
test('a bar of tabs at the side has a line beside it and none under it', async () => {
  await sharp(); await tabs('value="a" side="left"', page('a', 'Mix') + page('b', 'Look'), 'width:300px;height:200px'); const r = await t.at('#x', '.top'); const [low, higher] = await t.colours([[r.x, r.b - .5], [r.x, r.b - 6]], 1, 1); assert.ok(alike(low, higher, 3), `${low} and ${higher}`); clean();
});

// Lines, their heads and their list.
const ln = (v, words, more = '') => `<pro-line id="${v}" value="${v}" label="${words}" ${more}></pro-line>`, SHOTS = (n, more = '') => Array.from({ length: n }, (_, i) => ln(`n${i}`, `Shot ${i}`, more)).join('');
const list = (more, inner, style = 'width:300px') => t.put(`<button id="o">o</button><div id="box" style="overflow:auto;${style}"><pro-list id="x" label="Clips" ${more}>${inner}</pro-list></div>`).then(() => t.wait(60)), seen = (sel, inner) => part(sel, inner, (el) => el.checkVisibility({ visibilityProperty: true }));
test('what the tools of a line would cover in part goes whole while they stand there, and the name is cut before them', async () => {
  await list('moves', ln('a', 'Shots with a name that is long', 'shown="false" note="0:42"') + ln('b', 'B', 'note="0:42" removable') + ln('c', 'C', 'note="0:42" count="3"')); await t.page.mouse.move(600, 500);
  assert.ok(await seen('#a', '.no small')); const a = await t.at('#a'); await t.page.mouse.move(a.x, a.y); assert.equal(await seen('#a', '.no small'), false, 'and no half of the word is left'); assert.equal(await seen('#a', '.note'), false); assert.ok(await seen('#b', '.note'));
  await t.page.mouse.move(600, 500); assert.ok(await seen('#a', '.note')); await t.set('#x', { manual: true }); await t.focus('#c'); assert.equal(await seen('#c', '.note'), false, 'by key too');
  await list('moves', ln('a', 'Shots with a name', 'removable'), 'width:150px'); const n = await t.at('#a'); await t.page.mouse.move(n.x, n.y); const tools = (await t.at('#a', '.tools')).l; assert.ok((await t.at('#a', '.cut')).r <= tools, 'the name ends before them'); clean();
});
test('under a finger a line shows up and down together or not at all, the cross before them, and no piece of one', async () => {
  await t.open({ hasTouch: true, viewport: { width: 420, height: 600 } }); await t.run(() => { document.documentElement.dataset.proSize = 'finger'; });
  const tools = () => t.run(() => [...document.querySelectorAll('pro-line')].map((l) => { const box = l.shadowRoot.querySelector('.tools').getBoundingClientRect(); return [...l.shadowRoot.querySelectorAll('.tools button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.top < box.bottom && r.right > box.left; }).map((b) => (b.getBoundingClientRect().left >= box.left - 1 ? b.className : `half of ${b.className}`)).join(' '); }));
  const had = new Set(); for (const w of [240, 280, 300, 330, 360, 400]) { await list('moves stars', ln('a', 'Shot') + ln('b', 'Shot', 'removable'), `width:${w}px`); for (const s of await tools()) { had.add(s); assert.ok(['', 'x', 'up down', 'up down x'].includes(s), `${w}: ${s}`); } } assert.ok(had.has('x') && had.has('up down'), [...had].join(', ')); await t.open(); clean();
});
test('Home goes to the first head of a list, also when a later one stands over it', async () => {
  await list('', `<pro-list-head id="h1" label="One"></pro-list-head>${SHOTS(8)}<pro-list-head id="h2" label="Two"></pro-list-head>${SHOTS(12).replaceAll('n', 'm').replaceAll('<pro-lime', '<pro-line').replaceAll('pro-lime>', 'pro-line>')}`, 'width:300px;height:180px');
  await t.focus('#n0'); await t.key('End'); assert.ok(await t.get('#box', 'scrollTop') > 100); await t.key('Home'); const h = await t.at('#h1'); assert.equal(await t.run(([x, y]) => document.elementFromPoint(x, y).id, [h.x, h.y]), 'h1'); assert.equal(await t.get('#box', 'scrollTop'), 0); clean();
});
test('Tab comes to what is chosen in a list with heads, and not to its first head', async () => {
  await list('value="n1"', `<pro-list-head id="h1" label="One"></pro-list-head>${SHOTS(3)}`); await t.focus('#o'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-line#n1'); await list('', `<pro-list-head id="h1" label="One"></pro-list-head>${SHOTS(3)}`); await t.focus('#o'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-line#n0'); clean();
});
test('a locked line says why it stays, and a line with nothing under it is no group', async () => {
  await list('', ln('a', 'A') + ln('b', 'B', 'locked') + '<pro-line id="c" value="c" label="C" parent><pro-line id="d" value="d" label="D"></pro-line></pro-line>'); await t.focus('#b'); await t.key('Alt+ArrowUp'); eq((await t.said('refused')).map((e) => e.why), ['It is locked in its place']);
  assert.equal(await part('#a', '.kids', (el) => el.checkVisibility()), false); assert.equal(await part('#c', '.kids', (el) => el.checkVisibility()), true); clean();
});
test('the eye and the star of a line that is off are as dim as its name, and stay bright beside a line that is hidden', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await as(scheme); await list('stars', ln('a', 'A', 'shown') + ln('b', 'B', 'shown disabled') + ln('c', 'C', 'shown="false"')); await t.page.mouse.move(600, 500);
    const [a, b, c] = await Promise.all(['#a', '#b', '#c'].map((id) => part(id, '.eye', (el) => getComputedStyle(el).color)));
    assert.notEqual(a, b, scheme); assert.notEqual(c, b, scheme); assert.equal(await part('#b', '.star', (el) => getComputedStyle(el).color), b, scheme);
  }
});

// Panels.
const ROWS = '<pro-row label="Mode"><pro-button>Soft</pro-button></pro-row><pro-row label="Shape"><pro-button>Round</pro-button></pro-row>', window_ = (more = '', inner = ROWS) => t.put(`<button id="o">o</button><pro-panel id="x" heading="Scopes" floating x="60" y="60" w="260" h="160" ${more}>${inner}</pro-panel>`).then(() => t.wait(60));
test('the rows of a small window that is too low for them keep their height and scroll', async () => {
  await as('graphite', 1.3); await window_('', ROWS.repeat(4)); const all = await t.run(() => [...document.querySelectorAll('pro-row')].map((r) => { const b = r.getBoundingClientRect(), i = r.firstElementChild.getBoundingClientRect(); return [b.top, i.bottom]; })); all.slice(1).forEach(([top], i) => assert.ok(top >= all[i][1] - .5, `row ${i + 1} begins at ${top}, the control before it ends at ${all[i][1]}`));
  await t.put(`<pro-drawer id="d" label="Adjust" open below="9999" side="right" style="--pro-row-columns:minmax(0,1fr)">${ROWS.repeat(16)}</pro-drawer>`); await t.wait(60); const two = await t.run(() => [...document.querySelectorAll('pro-row')].slice(0, 2).map((r) => r.getBoundingClientRect()).map((r, i) => (i ? r.top : r.bottom))); assert.ok(two[1] >= two[0] - .5); assert.ok((await t.at('pro-row', '.in')).b <= two[1] + .5); await as('graphite'); clean();
});
test('a click on the heading of a small window folds it, its signs are pressed, and a drag of it does neither', async () => {
  await window_('switch changed'); await t.click('#x', '.words'); assert.equal(await t.get('#x', 'open'), false); await t.click('#x', '.words'); assert.equal(await t.get('#x', 'open'), true); await t.click('#x', '.lamp'); assert.equal(await t.get('#x', 'on'), false); await t.run(() => document.querySelector('#x').addEventListener('reset', () => { window.reset = 1; })); await t.click('#x', '.dot'); assert.equal(await t.run(() => window.reset), 1);
  await t.dragBy(await t.at('#x', '.words'), 40, 0); eq([await t.get('#x', 'open'), await t.get('#x', 'x') > 60], [true, true]); clean();
});
test('a small window that Escape puts away gives the focus back to where it came from', async () => {
  await window_(); await t.focus('#o'); await t.focus('#x'); await t.key('Escape'); eq([await t.get('#x', 'hidden'), await t.focused()], [true, 'button#o']); clean();
});
test('in a narrow panel the label of a row stands as near over its control with top as without', async () => {
  await t.put('<pro-panel id="x" heading="Look" style="width:180px"><pro-row id="a" label="One"><pro-button>a</pro-button></pro-row><pro-row id="b" label="Two" top><pro-button>b</pro-button></pro-row></pro-panel>'); await t.wait(60); const gap = async (id) => (await t.at(`${id} pro-button`)).t - (await t.at(id, '.label')).b; near(await gap('#b'), await gap('#a'), .5); clean();
});
test('focus() of a row that was changed goes to its control, and the arrow that is gone by its press leaves the focus there', async () => {
  await t.put('<pro-panel id="x" heading="Look" changed><pro-row id="a" label="Mode" changed><pro-button id="b">Soft</pro-button></pro-row></pro-panel>'); await t.run(() => document.querySelector('#x').addEventListener('reset', (e) => { e.target.changed = false; }));
  await t.focus('#a'); assert.equal(await deep(), 'pro-button#b button.plain'); await part('#a', '.dot', (el) => el.focus()); await t.key('Enter'); await t.wait(40); assert.equal(await deep(), 'pro-button#b button.plain'); await part('#x', '.dot', (el) => el.focus()); await t.key('Enter'); await t.wait(40); assert.equal(await deep(), 'pro-panel#x button.fold'); clean();
});
test('the head of a dialog, a panel or a page is no landmark of the whole window', async () => {
  const cdp = await t.page.context().newCDPSession(t.page), roles = async () => (await cdp.send('Accessibility.getFullAXTree')).nodes.filter((n) => !n.ignored).map((n) => n.role?.value).filter((r) => /banner|contentinfo/.test(r));
  await t.put(`<pro-panel heading="Look">${ROWS}</pro-panel><pro-pages><section page="a" heading="A">a</section></pro-pages>`); await t.wait(60); eq(await roles(), []); await show(); eq(await roles(), []); clean();
});

// Pages.
const pages = (long = 'Keys', style = 'width:280px;height:160px') => t.put(`<pro-pages id="x" style="${style}"><section page="main" heading="Settings"><div style="height:300px"></div><pro-button id="k" data-pro-page="keys">Keys</pro-button></section><section page="keys" heading="${long}"><pro-text id="n" label="Name" value="First"></pro-text></section><pro-button slot="tools" id="add" icon="plus" label="Add"></pro-button></pro-pages>`).then(() => t.wait(60));
test('a long heading of a page is cut before the way back and the tools, which stand at the end of its head', async () => {
  for (const w of [280, 160]) { await pages('What is done with the media of a project when it is saved', `width:${w}px;height:160px`); await t.run(() => document.querySelector('#x').go('keys')); await t.wait(200); const h = await t.at('#x', '.h'), b = await t.at('#x', '.back'), a = await t.at('#add'), x = await t.at('#x'); assert.ok(b.r <= h.l && b.w >= 24 && h.r <= a.l && a.w > 20 && x.r - a.r < 6, JSON.stringify({ b, h, a })); assert.ok(await cut('#x', '.h')); } clean();
});
test('a button of ours that goes to a page gives the focus to the way back, and has it again after it', async () => {
  await pages(); await t.focus('#x'); assert.equal(await deep(), 'pro-button#k button.plain', 'and focus() goes into the page'); await t.key('Enter'); await t.wait(160); assert.equal(await deep(), 'pro-pages#x button.back'); await t.focus('#n'); await t.page.keyboard.type('x'); await t.key('Escape'); eq([await t.get('#x', 'value'), await t.get('#n', 'value')], ['keys', 'First'], 'the first Escape is the field\'s'); await t.focus('#x'); await t.key('Escape'); await t.wait(160); eq([await t.get('#x', 'value'), await deep()], ['main', 'pro-button#k button.plain']); clean();
});
test('a page that the app goes back to by itself has no way back to itself', async () => {
  await pages(); await t.run(() => document.querySelector('#x').go('keys')); await t.set('#x', { value: 'main' }); await t.wait(40); assert.equal(await part('#x', '.back', (el) => el.hidden), true); clean();
});

// The palette.
const COMMANDS = '<pro-item value="split" keys="s" group="Edit">Split</pro-item><pro-item value="tempo" takes="number" min="20" max="300" unit="BPM" group="Edit">Tempo</pro-item><pro-item value="snap" type="check" group="View">Snap</pro-item><pro-item value="publish" group="File" disabled why="Export it first">Publish</pro-item>';
const palette = async (more = '', inner = COMMANDS) => { await t.put(`<button id="o">o</button><button id="u" style="position:fixed;left:0;bottom:0;width:80px;height:40px">u</button><pro-palette id="x" ${more}>${inner}</pro-palette>`); await t.focus('#o'); await t.run(() => document.querySelector('#x').show()); await t.wait(40); }, listed = () => part('#x', '.list', (el) => el.textContent), foot = (k) => part('#x', `.k.${k}`, (el) => el.checkVisibility());
test('what a source found for a word goes from the palette when it finds nothing for the next, and stays until then', async () => {
  await palette(); await t.run(() => { window.asked = 0; document.querySelector('#x').sources = [{ label: 'Scenes', find: async (q) => { window.asked += 1; await new Promise((r) => { setTimeout(r, 150); }); return ['Rain', 'Roof'].filter((w) => w.toLowerCase().includes(q)).map((label) => ({ label })); } }]; });
  await t.page.keyboard.type('r'); await t.page.waitForFunction(() => /Rain/.test(document.querySelector('#x').shadowRoot.querySelector('.list').textContent)); const n = await t.run(() => window.asked); await t.page.keyboard.type('o'); assert.match(await listed(), /Roof/, 'no jump at a letter'); await t.page.waitForFunction((x) => window.asked > x, n); await t.wait(220); assert.match(await listed(), /Roof/); assert.doesNotMatch(await listed(), /Rain/);
  await t.page.keyboard.type('z'); await t.wait(400); assert.doesNotMatch(await listed(), /Scenes|Roof/); clean();
});
test('a command that is run while the palette stays shows how it stands now, and a step stays one', async () => {
  await palette(); await t.run(() => { const s = document.querySelector('[value=snap]'); s.addEventListener('click', () => { s.on = !s.on; }); }); await t.key('ArrowDown', 'ArrowDown', 'Shift+Enter'); await t.wait(60); assert.equal(await part('#x', '', (el) => Boolean(el.lit.querySelector('.icon')) && /Snap/.test(el.lit.textContent)), true, 'it is ticked and lit');
  await t.key('ArrowUp', 'Enter'); await t.page.keyboard.type('96'); await t.key('Shift+Enter'); await t.wait(60); await t.page.keyboard.type('100'); await t.key('Enter'); eq((await t.said('pick')).map((e) => [e.value, e.argument]), [['snap', undefined], ['tempo', 96], ['tempo', 100]]); clean();
});
test('the palette says Run only where Enter runs something, and says once what is wrong', async () => {
  await palette(); eq([await foot('run'), await foot('go')], [true, false]); await t.key('ArrowDown'); eq([await foot('run'), await foot('go')], [false, true]); await t.key('Tab'); await t.page.keyboard.type('900'); await t.wait(30); eq([await foot('run'), await foot('go')], [false, false]); assert.equal(await part('#x', 'dialog', (el) => el.innerText.match(/At most 300 BPM/g).length), 1); assert.doesNotMatch(await listed(), /Edit/); clean();
});
test('a click beside the palette gives the focus back and presses nothing under it, and the key of a line runs it', async () => {
  await palette(); await t.run(() => document.querySelector('#u').addEventListener('click', () => { window.hit = 1; })); const u = await t.at('#u'); await t.page.mouse.click(u.x, u.y); await t.wait(40); eq([await t.get('#x', 'open'), await t.focused(), await t.run(() => window.hit ?? 0)], [false, 'button#o', 0]); await t.said();
  await t.key('s'); eq((await t.said('pick')).map((e) => e.value), ['split']); clean();
});
test('the first line of a group is seen with its head, and the lines of the palette are seen on its ground', async () => {
  await sharp(); await palette('', Array.from({ length: 30 }, (_, i) => `<pro-item value="c${i}" group="Group ${Math.floor(i / 10)}">Command ${i}</pro-item>`).join('')); await t.key('End'); for (let i = 0; i < 9; i += 1) await t.key('ArrowUp'); const l = await t.at('#x', '.list'), h = await t.run(() => document.querySelector('#x').lit.previousElementSibling.getBoundingClientRect().top); assert.ok(h >= l.t - .5, `${h} in ${l.t}`); await t.key('Home'); assert.equal(await part('#x', '.list', (el) => el.scrollTop), 0);
  const a = await t.at('#x', '.ask'), [line, ground] = await t.colours([[a.x, a.b - .5], [a.x, a.b - 6]], 1, 1); assert.equal(alike(line, ground, 14), false, `${line} and ${ground}`); clean();
});

// A bar of tools.
const TOOLS = '<pro-undo slot="start" id="un"></pro-undo><pro-button id="cut" icon="cut">Split</pro-button><pro-button id="snap" icon="magnet" toggle on>Snap</pro-button><pro-button id="loop" icon="loop" disabled why="There is no range">Loop</pro-button><pro-segment id="seg" label="Mode" value="a"><option value="a">Wide</option><option value="b">Tall</option></pro-segment><pro-button id="ex" slot="end" gives="never" kind="first">Export</pro-button>';
const bar = (w = 700, more = '', inner = TOOLS) => t.put(`<button id="o">o</button><div id="w" style="width:${w}px"><pro-bar id="x" label="Edit" ${more}>${inner}</pro-bar></div><button id="q">q</button>`).then(() => t.wait(120));
test('every tool of a bar is come to by keys: both buttons of Undo, and what stands after one that keeps its arrows', async () => {
  await bar(); await t.focus('#o'); await t.key('Tab'); const at = () => t.run(() => document.activeElement.id); assert.equal(await at(), 'un'); const inner = () => part('#un', '', (el) => el.shadowRoot.activeElement?.className); await t.key('ArrowRight'); assert.equal(await inner(), 'redo'); await t.key('ArrowRight'); assert.equal(await at(), 'cut'); await t.key('ArrowRight', 'ArrowRight', 'ArrowRight'); assert.equal(await at(), 'seg');
  await t.key('ArrowRight'); assert.equal(await t.get('#seg', 'value'), 'b', 'its arrows are its own'); await t.key('Tab'); assert.equal(await at(), 'ex'); await t.key('ArrowLeft'); assert.equal(await at(), 'seg'); await t.key('Shift+Tab'); assert.equal(await at(), 'loop'); await t.key('Tab'); assert.equal(await at(), 'q');
  await bar(700, '', '<pro-trail id="t" label="W"><option value="1">One</option><option value="2">Two</option><option value="3">Three</option></pro-trail><pro-transport id="p" parts="play stop"></pro-transport><pro-button id="b">B</pro-button>'); await t.focus('#x'); await t.key('ArrowRight', 'ArrowRight'); assert.equal(await at(), 'p'); await t.key('ArrowRight', 'ArrowRight'); assert.equal(await at(), 'b'); clean();
});
test('the menu of a bar opens by an arrow and gives the focus back, and a tool that goes into it hands it over', async () => {
  await bar(210); const at = () => part('#x', '', (el) => el.shadowRoot.activeElement?.className ?? document.activeElement.id); await t.focus('#o'); await t.key('Tab', 'End', 'ArrowDown'); await t.wait(60); assert.equal(await at(), 'item'); await t.key('Escape'); await t.wait(60); assert.equal(await at(), 'more'); await t.key('Enter'); await t.wait(60); await t.key('Enter'); await t.wait(60); assert.equal(await at(), 'more', 'after a line was pressed too');
  await bar(700); await t.focus('#snap'); const wide = (n) => t.run((w) => { document.querySelector('#w').style.width = `${w}px`; }, n).then(() => t.wait(160)); await wide(130); assert.equal(await at(), 'more'); await wide(700); assert.equal(await at(), 'snap'); clean();
});
test('in a low bar the first button is no higher than the bar, and in its menu a reason stands under its line', async () => {
  for (const kind of ['head', 'status']) { await bar(700, `kind="${kind}"`); const b = await t.at('#ex'), x = await t.at('#x'); assert.ok(b.t >= x.t && b.b <= x.b, `${kind}: ${b.t} to ${b.b} in ${x.t} to ${x.b}`); }
  await bar(130); await t.click('#x', '.more'); await t.wait(60); const [line, word, why] = await part('#x', '', (el) => { const i = [...el.pop.el.querySelectorAll('.item')].find((n) => n.querySelector('.why')), q = (n) => { const r = n.getBoundingClientRect(); return [r.top, r.bottom]; }; return [q(i), q(i.children[2]), q(i.querySelector('.why'))]; }); assert.ok(word[0] - line[0] >= 3, `${word[0] - line[0]} over the word`); assert.ok(why[0] - word[1] < 4, `${why[0] - word[1]} between`); clean();
});
test('the title of a window is cut in a narrow bar and does not go into its menu', async () => {
  await bar(260, 'kind="title"', '<pro-button slot="start" icon="panel" label="Side bar"></pro-button><b id="n">Goodnight, take 3, with the second camera</b><pro-button slot="end">Share</pro-button><pro-button slot="end">Export</pro-button>'); assert.ok((await t.at('#n')).w > 100); assert.equal(await part('#n', '', (el) => el.scrollWidth > el.clientWidth), true); assert.ok((await t.at('#n')).r <= (await t.at('#x', '.more')).l); clean();
});
const WAY = '<option value="cut">Main cut</option><option value="act">Act one</option><option value="int">Interview</option><option value="tit">Titles, second version</option>';
test('a trail in a bar that has too little room for all its names is not drawn past its end as it opens', async () => {
  for (const more of ['', 'gives="never"']) for (const w of [330, 400]) { await bar(w, '', `<pro-trail id="t" slot="start" ${more}>${WAY}</pro-trail><pro-button slot="end" id="g">Go</pro-button><pro-button slot="end">Share</pro-button>`); await t.wait(80); const x = await t.at('#x'), r = await t.at('#t'); assert.ok(r.r <= x.r, `${more} ${w}: ${r.r} past ${x.r}`); } clean();
});
test('a name of one letter in a trail is as wide to a pointer as it is high', async () => {
  await t.put('<pro-trail id="t"><option value="a">D</option><option value="b">E</option></pro-trail>'); const b = await t.at('#t', 'li button'); assert.ok(b.w >= b.h - .5, `${b.w} by ${b.h}`); clean();
});

test('an hr in a bar is a line between two tools, and goes with what stood on one side of it', async () => {
  const lines = () => t.run(() => [...document.querySelectorAll('hr')].map((h) => { const r = h.getBoundingClientRect(); return [r.width, r.height > 16]; }));
  await t.put('<pro-bar id="x" style="width:500px"><pro-button icon="cut" label="Split"></pro-button><hr><pro-button icon="undo" label="Undo" gives="2"></pro-button><hr><pro-group><pro-button icon="magnet" label="Snap"></pro-button></pro-group></pro-bar>'); await t.wait(80);
  eq(await lines(), [[1, true], [1, true]]); assert.equal(await part('#x pro-group', '', (el) => getComputedStyle(el).borderLeftWidth), '0px', 'the group draws no second line');
  await t.set('#x', { style: 'width:112px' }); await t.wait(120); eq(await lines(), [[1, true], [0, false]], 'one line where one tool of three went');
  await t.click('#x', '.more'); await t.wait(60); assert.equal(await part('#x', '', (el) => el.pop.el.querySelectorAll('.item').length), 1); assert.equal(await part('#x', '', (el) => el.pop.el.querySelector('.own')), null, 'a line is nothing of the menu'); clean();
});
test('the menu of a bar keeps room for a tick or a drawing only where a line of it has one', async () => {
  const from = async (inner) => { await t.put(`<pro-bar id="x" style="width:200px">${inner}</pro-bar>`); await t.wait(80); await t.click('#x', '.more'); await t.wait(60); return part('#x', '', (el) => { const i = el.pop.el.querySelector('.item'), words = [...i.querySelectorAll('span')].find((n) => n.textContent === 'Export'); return words.getBoundingClientRect().left - i.getBoundingClientRect().left; }); };
  near(await from('<pro-button gives="always">Export</pro-button>'), 8); near(await from('<pro-button gives="always" icon="send">Export</pro-button>'), 26); near(await from('<pro-button gives="always" icon="send" toggle on>Export</pro-button>'), 48); clean();
});
// Messages.
const LONG = 'The drive with the second camera is not here, and nothing that stands on it can be played until it is back in this computer.';
test('the sign and the cross of a message of more lines stand at its first line', async () => {
  await sharp(); await t.put(`<div style="width:300px;display:grid;gap:8px"><pro-notice id="a" kind="error" removable>${LONG}</pro-notice><pro-notice id="b" kind="warning" heading="Two lines" removable>And no more</pro-notice><pro-notice id="c" kind="done" removable>Saved</pro-notice></div>`); await t.wait(60);
  const mid = (r) => r.t + r.h / 2, line = (id) => part(id, '.say', (el) => el.getBoundingClientRect().top + parseFloat(getComputedStyle(el).lineHeight) / 2);
  for (const id of ['#a', '#b', '#c']) near(mid(await t.at(id, '.i')), await line(id), 1.5); near(mid(await t.at('#a', '.close')), await line('#a'), 2); near(mid(await t.at('#c', '.close')), mid(await t.at('#c')), 1); clean();
});
test('a message at a control has its words in its middle, and one of a single line that is cut has them all in its tip', async () => {
  await t.put(`<div style="padding:40px"><button id="o">o</button><pro-notice id="a" anchor="#o">Not a number</pro-notice><div style="width:160px"><pro-notice id="s" slim heading="Offline.">${LONG}</pro-notice><pro-notice id="f" slim>Short</pro-notice></div></div>`); await t.wait(80);
  const a = await t.at('#a'), s = await t.at('#a', '.say'); near(s.t - a.t, a.b - s.b, 1); assert.equal(await part('#s', '.say', (el) => el.dataset.proTip), `Offline. ${LONG}`); assert.equal(await part('#f', '.say', (el) => el.dataset.proTip ?? ''), ''); clean();
});
const toasts = async (more = '') => { await t.put(`<button id="o">o</button><pro-toasts id="x" ${more}></pro-toasts>`); await t.focus('#o'); }, tell = (text, how = {}) => t.run(([s, h]) => { const { label, ...more } = h; window.told = document.querySelector('#x').say(s, { ...more, ...(label ? { action: { label, run() {} } } : {}) }); }, [text, how]), told = () => t.run(() => document.querySelector('#x').notices.map((n) => n.firstChild.textContent));
test('of messages that are folded the worst is read beside its sign, and else the last', async () => {
  const line = () => part('#x', '.more .last', (el) => el.textContent); await toasts('most="2"'); await tell('Saved', { label: 'Undo' }); await tell('Copied'); await tell('Sent', { label: 'Undo' }); await t.wait(60); assert.equal(await line(), '3 messages. The last: Sent');
  await tell('The disk is full', { kind: 'error', heading: 'Not saved' }); await tell('Undone'); await t.wait(60); assert.equal(await line(), '5 messages. Not saved. The disk is full'); clean();
});
test('messages stand at the top or the bottom, and at the side that is asked for', async () => {
  for (const [place, x, y] of [['bottom', 450, 1], ['top', 450, 0], ['bottom-right', 888, 1], ['top-right', 888, 0], ['top-left', 12, 0]]) {
    await toasts(`place="${place}"`); await t.run(() => document.activeElement.blur()); await tell('Saved'); await t.wait(60); const r = await t.at('#x', '.stack'); near(x === 450 ? r.x : x === 12 ? r.l : r.r, x, 1); near(y ? 700 - r.b : r.t, 12, 1);
  } clean();
});
test('messages that grow stay in the window, and two that come together are both said', async () => {
  await t.page.setViewportSize({ width: 390, height: 500 }); await t.run(() => document.documentElement.setAttribute('data-pro-size', 'finger')); await toasts(); await tell('Saved'); await t.wait(100); await tell(LONG, { kind: 'error', heading: 'Not here', label: 'Try again' }); await t.wait(150); const r = await t.at('#x', '.stack'); assert.ok(r.b <= 500 - 11, `ends at ${r.b}`);
  await tell('One'); await tell('Two'); await t.wait(120); assert.match(await part('#x', '.live', (el) => el.textContent), /One.*Two/); await t.wait(2200); assert.equal(await part('#x', '.live', (el) => el.textContent), '', 'and are not found there later'); clean();
});
test('after a press on a message the focus is where the work is, and F6 goes there and back', async () => {
  await toasts(); await tell('One'); await tell('Two', { label: 'Undo' }); await t.wait(150); await t.click('#x pro-notice pro-button'); await t.wait(60); eq([await told(), await deep()], [['One'], 'button#o']); await t.click('#x pro-notice', '.close'); await t.wait(60); eq([await told(), await deep()], [[], 'button#o']);
  await tell('Three'); await t.wait(150); await t.key('F6'); assert.match(await deep(), /^pro-notice/); await t.key('F6'); assert.equal(await deep(), 'button#o'); clean();
});
test('an error among folded messages is seen, and one that turned into an error stays', async () => {
  await toasts('most="2"'); await tell('One'); await tell('Not saved', { kind: 'error' }); await tell('Three'); await t.wait(150); assert.equal(await part('#x', '.more pro-state', (el) => !el.hidden && el.is), 'failed'); await t.run(() => document.querySelector('#x').clear());
  await tell('Writing', { time: 700 }); await t.run(() => window.told.set('Not written', { kind: 'error' })); await tell('Short', { time: 700 }); await t.wait(1300); eq(await told(), ['Not written']); clean();
});
test('a long message stays longer than a short one', async () => {
  await toasts(); await tell('Saved'); await tell(LONG); const left = () => t.run(() => { const x = document.querySelector('#x'); return x.notices.map((n) => x.kept.get(n).left); }); const [a, b] = await left(); assert.ok(b > a + 3000, `${a} and ${b}`); clean();
});
