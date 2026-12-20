// What an app needs that keeps a page of its own around the library: plain elements that are
// dragged as ours are, and what stands over the page drawn as the part it belongs to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, near } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, clean = () => eq(t.errors, []);
const seen = (sel, part) => t.run(([s, p]) => { const el = document.querySelector(s), x = p ? el.shadowRoot.querySelector(p) : el; return Boolean(x?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) && x.getBoundingClientRect().width > 0; }, [sel, part]);
const inner = (sel, part, prop = 'textContent') => t.run(([s, p, k]) => document.querySelector(s).shadowRoot.querySelector(p)[k], [sel, part, prop]);
const attr = (sel, part, name) => t.run(([s, p, n]) => (p ? document.querySelector(s).shadowRoot.querySelector(p) : document.querySelector(s)).getAttribute(n), [sel, part, name]);

// Two plain boxes, and a list of what `drag` said of them.
const CLIPS = '<div id="lane" style="position:relative;height:200px">' + ['a', 'b'].map((id, i) => `<div id="${id}" style="position:absolute;left:${40 + i * 300}px;top:40px;width:120px;height:60px;touch-action:none"><p style="margin:0">Some words</p><img width="20" height="20" alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"><a href="#x">link</a></div>`).join('') + '</div>';
const plain = async (how = '') => {
  await t.put(CLIPS); await t.run((more) => {
    window.log = []; const own = new Function(`return {${more}}`)();
    for (const el of document.querySelectorAll('#a, #b')) {
      const say = (k) => (g) => { const note = `${k} ${el.id}`; if (k !== 'move' || window.log.at(-1) !== note) window.log.push(note); window.g = { dx: g.dx, fine: g.fine, free: g.free, copy: g.copy, held: g.held }; own[k]?.(g, el); };
      el.off = window.ui.drag(el, { ...Object.fromEntries(['start', 'move', 'end', 'cancel', 'click', 'double', 'taken'].map((k) => [k, say(k)])), ...('swipe' in own && { swipe: own.swipe }) });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); window.log.push(`menu ${el.id}`); });
    }
  }, how);
};
const log = async () => { await t.wait(40); return t.run(() => window.log.splice(0)); }, g = () => t.run(() => window.g), selected = () => t.run(() => String(getSelection()));
const touch = async () => {
  await t.open({ hasTouch: true }); const cdp = await t.context.newCDPSession(t.page);
  return { send: (type, ...at) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: at.map(([x, y], id) => ({ x, y, id })) }), pen: (type, x, y, down = 1) => cdp.send('Input.dispatchMouseEvent', { type: `mouse${type}`, x, y, button: 'left', buttons: down, clickCount: 1, pointerType: 'pen' }) };
};

// A plain element that is dragged.
test('a plain element is clicked, clicked twice and dragged as one of ours is', async () => {
  await plain(); await t.click('#a'); eq(await log(), ['start a', 'click a']); await t.wait(450);
  await t.double('#a'); eq(await log(), ['start a', 'click a', 'start a', 'click a', 'double a']); assert.equal(await selected(), '', 'a double click marks no word');
  await t.dragBy(await t.at('#b'), 100, 0); eq(await log(), ['start b', 'move b', 'end b']); near((await g()).dx, 100, 1); assert.equal(await selected(), '', 'nor does a drag');
  // Two clicks on two things are not a double click, and after a drag comes no click.
  await t.click('#a'); await t.click('#b'); eq(await log(), ['start a', 'click a', 'start b', 'click b']); clean();
});
test('⇧ is finer and ⌘ is free on a plain element, and ⌥ makes a copy', async () => {
  for (const [key, is, far] of [['Shift', 'fine', 10], ['Meta', 'free', 100], ['Alt', 'copy', 100]]) { await plain(); await t.dragBy(await t.at('#a'), 100, 0, { keys: [key] }); const now = await g(); assert.equal(now[is], true, key); near(now.dx, far, 1); eq(await log(), ['start a', 'move a', 'end a']); } clean();
});
test('Escape and a second button put a plain element back, and a right click only opens its menu', async () => {
  await plain(); await t.dragBy(await t.at('#a'), 100, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.move(400, 80); await t.page.mouse.up(); eq(await log(), ['start a', 'move a', 'cancel a']);
  await t.dragBy(await t.at('#a'), 100, 0, { hold: true }); await t.page.mouse.down({ button: 'right' }); await t.page.mouse.up({ button: 'right' }); await t.page.mouse.move(400, 80); await t.page.mouse.up(); eq(await log(), ['start a', 'move a', 'cancel a']);
  await t.click('#a', '', { button: 'right' }); eq(await log(), ['menu a']); clean();
});
test('a picture and a link in a plain element are not carried away by the browser', async () => {
  await plain(); for (const what of ['#a img', '#a a']) { await t.dragBy(await t.at(what), 90, 0); eq(await log(), ['start a', 'move a', 'end a'], what); } clean();
});
test('a finger taps, holds and drags a plain element, and a scroll of the page takes it away', async () => {
  const { send } = await touch(), slide = async (x, y) => { await send('Start', [90, 60]); for (let i = 1; i <= 6; i += 1) await send('Move', [90 + x * i / 6, 60 + y * i / 6]); };
  await plain(); await send('Start', [90, 60]); await send('End'); await t.wait(60); await send('Start', [90, 60]); await send('End'); eq(await log(), ['start a', 'click a', 'start a', 'click a', 'double a']);
  await slide(80, 0); await send('End'); eq(await log(), ['start a', 'move a', 'end a']);
  await send('Start', [90, 60]); await t.wait(500); await send('End'); eq(await log(), ['start a', 'taken a', 'click a', 'menu a'], 'held and let go is a right click');
  await slide(60, 0); await send('Cancel'); eq(await log(), ['start a', 'move a', 'cancel a']);
  await plain('swipe: "y"'); await slide(0, 80); await send('End'); eq(await log(), [], 'what the page scrolls is not begun');
  await send('Start', [90, 60]); await t.wait(500); await send('Move', [90, 90]); await send('Move', [90, 120]); await send('End'); eq(await log(), ['start a', 'taken a', 'move a', 'end a'], 'once it lay still it is'); clean();
});
test('what a finger holds may be drawn anew under it, and its menu still opens', async () => {
  const { send } = await touch(); await plain(); await send('Start', [90, 50]); await t.wait(450); await t.run(() => document.querySelector('#a p').replaceWith(Object.assign(document.createElement('p'), { textContent: 'Others' }))); await send('End'); eq(await log(), ['start a', 'taken a', 'click a', 'menu a']); clean();
});
test('a pen clicks and drags a plain element', async () => {
  const { pen } = await touch(); await plain(); await pen('Moved', 90, 60, 0); await pen('Pressed', 90, 60); await pen('Released', 90, 60, 0); eq(await log(), ['start a', 'click a']);
  await pen('Pressed', 90, 60); for (let i = 1; i < 6; i += 1) await pen('Moved', 90 + i * 12, 60); await pen('Released', 150, 60, 0); eq(await log(), ['start a', 'move a', 'end a']); clean();
});
test('a plain element that leaves the page is let go of, and the next one can be taken', async () => {
  await plain('move: (g, el) => { if (g.dx > 40) el.remove(); }'); await t.dragBy(await t.at('#a'), 100, 0); eq(await log(), ['start a', 'move a', 'end a']); await t.click('#b'); eq(await log(), ['start b', 'click b'], 'taken away in the middle of a drag');
  await plain('start: (g, el) => el.remove()'); await t.page.mouse.move(90, 60); await t.page.mouse.down(); await t.page.mouse.up(); eq(await log(), ['start a', 'cancel a'], 'taken away by its own start');
  await plain(); await t.page.mouse.move(90, 60); await t.page.mouse.down(); await t.run(() => document.querySelector('#a').remove()); await t.page.mouse.move(92, 60); await t.page.mouse.up(); eq(await log(), ['start a', 'cancel a'], 'taken away between the press and a movement');
  assert.equal(await t.run(() => document.documentElement.hasAttribute('data-pro-dragging')), false); clean();
});
test('a plain element that is put in another place keeps the pointer, over a frame of another page too', async () => {
  await plain('move: (g, el) => { if (el === el.parentNode.firstElementChild) el.parentNode.append(el); }'); await t.run(() => document.querySelector('#lane').insertAdjacentHTML('beforeend', '<iframe style="position:absolute;left:200px;top:0;width:500px;height:200px" srcdoc="x"></iframe>')); await t.wait(100);
  await t.dragBy(await t.at('#a'), 300, 0); eq(await log(), ['start a', 'move a', 'end a']); near((await g()).dx, 300, 1); clean();
});
// React takes a gesture off and puts it on anew each time it draws, where a `ref` gives back what `drag` gave.
test('a gesture that is put on anew by what it does still knows two clicks, a turn of the wheel and a finger that lies still', async () => {
  await t.put('<div id="a" style="width:300px;height:200px"></div><div id="b" style="width:120px;height:60px"></div>');
  const anew = (make) => t.run((f) => { window.log = []; window.off?.(); const el = document.querySelector('#a'), put = () => { window.off?.(); window.off = make(el, (what) => { window.log.push(what); put(); }); }, make = new Function(`return ${f}`)(); window.put = put; put(); }, make);
  await anew('(el, say) => window.ui.drag(el, { click: () => say("click"), double: () => say("double") })'); await t.double('#a'); eq(await log(), ['click', 'click', 'double']);
  await t.wait(450); await t.click('#a'); await t.click('#a', '', { button: 'right' }); eq(await log(), ['click']);
  await anew('(el, say) => window.ui.zoom(el, () => say("step"))'); await t.run(() => window.ui.drag(document.querySelector('#b'), { click: () => window.log.push('b') })); const a = await t.at('#a'); await t.page.mouse.move(a.x, a.y); await t.page.keyboard.down('Control'); for (let i = 0; i < 6; i += 1) { await t.page.mouse.wheel(0, -20); await t.wait(20); } await t.page.keyboard.up('Control'); await t.click('#b'); eq(await log(), [...Array(6).fill('step'), 'b'], 'and the next press is heard');
  const { send } = await touch(); await t.put('<div id="a" style="width:300px;height:200px"></div>'); await anew('(el, say) => window.ui.hold(el, () => say("held"))'); await send('Start', [90, 60]); await t.wait(200); await t.run(() => window.put()); await t.wait(500); await send('End'); eq(await log(), ['held']); clean();
});
test('what drag, hold, wheel and pinch give back takes them off again', async () => {
  await plain(); await t.run(() => { document.querySelector('#a').off(); document.querySelector('#b').off(); }); await t.click('#a'); await t.dragBy(await t.at('#b'), 60, 0); eq(await log(), []);
  // A page in React's strict mode puts each on, takes it off and puts it on.
  await t.run(() => { const el = document.querySelector('#a'), { ui } = window; el.tabIndex = 0; for (const n of [1, 2]) { const offs = [ui.drag(el, { click: () => window.log.push('click') }), ui.hold(el, () => window.log.push('held')), ui.wheel(el, () => window.log.push('wheel')), ui.zoom(el, () => window.log.push('zoom'))]; if (n === 1) for (const off of offs) off(); } el.focus(); });
  await t.click('#a'); await t.wait(20); await t.click('#a', '', { button: 'right' }); await t.page.mouse.wheel(0, -40); await t.wait(40); eq((await log()).filter((x) => x !== 'menu a'), ['click', 'held', 'wheel']);
  await t.page.keyboard.down('Control'); await t.page.mouse.wheel(0, -40); await t.page.keyboard.up('Control'); await t.wait(300); eq(await log(), ['zoom']); clean();
});

// The number beside the hand.
const bubble = () => t.run(() => { const b = document.querySelector('body > [popover]:popover-open'), r = b?.getBoundingClientRect(); return b && { text: b.textContent, x: r.x + r.width / 2, y: r.y, b: r.bottom }; });
test('the number beside the hand is there for a plain element, and at any place of the window', async () => {
  await plain('move: (g) => window.ui.readout.at(g, `${Math.round(g.dx)} px`), end: () => window.ui.readout.hide()'); const a = await t.at('#a'); await t.dragBy(a, 100, 0, { hold: true }); const at = await bubble(); assert.equal(at.text, '100 px'); near(at.x, a.x + 104, 2); assert.ok(at.b < a.y, 'over the hand');
  await t.page.mouse.up(); assert.equal(await bubble(), null);
  await t.run(() => window.ui.readout.at({ x: 400, y: 300 }, '−3.0 dB')); const free = await bubble(); assert.equal(free.text, '−3.0 dB'); near(free.x, 400, 2); eq(await t.run(() => Math.round(window.ui.readout.rect.y)), Math.round(free.y));
  await t.run(() => { window.ui.readout.at({ x: 400, y: 300 }, '−3.0 dB', 250); }); assert.ok((await bubble()).b <= 247, 'and over what is in the hand'); await t.run(() => window.ui.readout.hide()); assert.equal(await t.run(() => window.ui.readout.rect), null); clean();
});

// A part of the page with a scheme, sizes and colours of its own.
const APP = (html, how = 'data-pro-scheme="paper" data-pro-size="finger" data-pro-dense style="--pro-scale:1.25;--pro-accent:rgb(200, 0, 100);--pro-focus:rgb(1, 2, 3)"') => `<div id="app" ${how}><div style="padding:120px">${html}</div></div>`;
const LOOK = ['--pro-text', '--pro-ground', '--pro-raised', '--pro-accent', '--pro-focus', '--pro-row', '--pro-gap', '--pro-text-size', '--pro-scale', '--pro-radius'];
// What an element, or what a function finds, is drawn with, beside what the part of the page is.
const sameAs = async (find, what) => { const [is, want] = await t.run(([f, all]) => { const read = (el) => { const s = getComputedStyle(el); return Object.fromEntries([...all.map((n) => [n, s.getPropertyValue(n)]), ['scheme', s.colorScheme]]); }; return [read(new Function(`return ${f}`)()), read(document.querySelector('#app'))]; }, [find, LOOK]); eq(is, want, what); };
const asked = (how) => t.run((h) => { window.ui.ProDialog.ask({ heading: 'Delete it?', ...h }); }, how ?? {}).then(() => t.wait(120));
test('what an element opens over the page is drawn as the part of the page it stands in', async () => {
  await t.put(APP('<pro-dialog id="d" heading="Settings">x</pro-dialog><pro-menu id="m"><pro-button slot="open">Menu</pro-button><pro-item value="a">A</pro-item></pro-menu><pro-popover id="p" heading="More" pin><pro-button slot="open">More</pro-button><pro-check label="A"></pro-check></pro-popover><pro-toasts id="t"></pro-toasts>'));
  await t.set('#d', { open: true }); await t.wait(60); await sameAs('document.querySelector("#d").shadowRoot.querySelector("dialog")', 'a dialog'); await t.key('Escape');
  await t.click('#m pro-button'); await t.wait(60); await sameAs('document.querySelector("#m").shadowRoot.querySelector(".float")', 'a menu'); await t.key('Escape');
  await t.click('#p pro-button'); await t.wait(60); await sameAs('document.querySelector("#p").shadowRoot.querySelector(".float")', 'a panel'); await t.click('#p', '.pin'); await sameAs('document.querySelector("#p").shadowRoot.querySelector(".pinned")', 'a panel that is kept'); await t.key('Escape');
  await t.run(() => document.querySelector('#t').say('Saved')); await t.wait(60); await sameAs('document.querySelector("#t").shadowRoot.querySelector("[popover]")', 'the messages'); clean();
});
test('a question is drawn as what asked it, and as before where the page has one look', async () => {
  await t.put(APP('<pro-strip label="Voice" muted><pro-button id="b" slot="inserts">Delete</pro-button></pro-strip>')); await t.click('#b'); await asked(); await sameAs('document.querySelector("body > pro-dialog")', 'from a button in a strip'); await t.key('Escape'); await t.wait(60);
  // Where nothing has the focus it goes by what fills the window.
  await t.put(APP('<p style="height:500px">x</p>')); await asked(); await sameAs('document.querySelector("body > pro-dialog")', 'from no button'); await t.key('Escape'); await t.wait(60);
  await t.put('<pro-button id="b">Delete</pro-button>'); await t.click('#b'); await asked(); eq(await t.run(() => [...document.querySelector('body > pro-dialog').style]), ['color-scheme'], 'nothing is written where nothing differs'); await t.key('Escape'); clean();
});
test('the number beside the hand, what is carried and a tip are drawn as what they belong to', async () => {
  await t.put(APP('<pro-knob id="k" label="Mix" value="50"></pro-knob><div id="c" data-pro-drag="sound" style="width:90px;height:24px">Kick</div><pro-button id="b" icon="cut" label="Split"></pro-button>')); await t.run(() => window.ui.carry(document.querySelector('#c')));
  await t.dragBy(await t.at('#c'), 60, 40, { hold: true }); await sameAs('document.querySelector("body [popover]:popover-open")', 'what is carried'); await t.page.mouse.up();
  await t.run(() => { const r = document.querySelector('#c').getBoundingClientRect(); window.ui.readout.at({ x: r.x + 20, y: r.y + 10 }, '1'); }); await sameAs('document.querySelector("body > [popover]:popover-open")', 'the number'); await t.run(() => window.ui.readout.hide());
  const b = await t.at('#b'); await t.page.mouse.move(b.x, b.y); await t.page.mouse.move(b.x + 2, b.y); await t.wait(750); await sameAs('[...document.querySelectorAll("body > [popover]:popover-open")].find((x) => x.shadowRoot?.querySelector(".tip"))', 'a tip'); clean();
});
test('they are drawn so in an app that is one element with a shadow root, and where what was pressed is drawn anew', async () => {
  await t.run(() => customElements.get('own-app') ?? customElements.define('own-app', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<div id="root" style="--pro-accent:rgb(200, 0, 100);--pro-row:30px"><pro-panel heading="Clips"><pro-button id="b">Delete</pro-button></pro-panel><p id="p" style="height:40px">words</p></div>'; } }));
  await t.put('<own-app></own-app>'); const own = (what) => t.run((s) => { const el = document.querySelector('own-app').shadowRoot.querySelector(s), r = el.getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; }, what), look = (find) => t.run((f) => { const s = getComputedStyle(new Function(`return ${f}`)()); return [s.getPropertyValue('--pro-accent'), s.getPropertyValue('--pro-row')]; }, find);
  const b = await own('#b'); await t.page.mouse.click(b.x, b.y); await asked(); eq(await look('document.querySelector("body > pro-dialog")'), ['rgb(200, 0, 100)', '30px'], 'a question'); await t.key('Escape'); await t.wait(60);
  await t.run((p) => { window.ui.readout.at(p, '1'); }, await own('#p')); eq(await look('document.querySelector("body > [popover]:popover-open")'), ['rgb(200, 0, 100)', '30px'], 'the number'); await t.run(() => window.ui.readout.hide());
  await t.put(`<div id="app" data-pro-scheme="paper" style="height:120px;--pro-accent:rgb(200, 0, 100)"><div id="d" style="width:200px;height:60px;touch-action:none"><p style="margin:0;height:60px">words</p></div></div><div style="height:600px"></div>`);
  await t.run(() => { const d = document.querySelector('#d'); window.ui.drag(d, { move: (g) => { d.innerHTML = '<p style="margin:0;height:60px">others</p>'; window.ui.readout.at(g, '1'); }, end: () => window.ui.readout.hide() }); }); await t.dragBy(await t.at('#d'), 40, 0, { hold: true }); await sameAs('document.querySelector("body > [popover]:popover-open")', 'the number of what is drawn anew'); await t.page.mouse.up(); clean();
});
test('--pro-scale on a part of the page makes all in it larger, on a screen for fingers too', async () => {
  await t.put(APP('<pro-button id="b">x</pro-button>', 'data-pro-size style="--pro-scale:1.5"')); near((await t.at('#b')).h, 36, 0.6); await t.open({ hasTouch: true, isMobile: true }); await t.put(APP('<pro-button id="b">x</pro-button>', 'data-pro-size style="--pro-scale:1.5"')); near((await t.at('#b')).h, 60, 0.6); clean();
});

// The library's own help, off and on.
const boxes = () => t.run(() => [...document.querySelectorAll('body > [popover]:popover-open')].map((x) => x.shadowRoot?.textContent.trim()).filter(Boolean));
const HELPED = '<pro-help id="h"></pro-help><button id="ask" data-pro-ask="cut">How?</button><pro-button id="b" icon="cut" label="Split" data-pro-tip="Split|Cuts the clip|S" data-pro-info="At the playhead, in every lane."></pro-button><pro-button id="off" disabled why="Pick a clip first">Trim</pro-button><pro-strip id="s" label="Voice" value="-6" parts="fader buttons"></pro-strip>';
const rest = async (sel, part) => { const p = await t.at(sel, part); await t.page.mouse.move(5, 5); await t.page.mouse.move(p.x, p.y); await t.page.mouse.move(p.x + 1, p.y); await t.wait(800); };
// Every kind of event that is listened to on the window and on the document.
const listens = async () => { const cdp = await t.context.newCDPSession(t.page), out = []; for (const on of ['window', 'document']) { const { result } = await cdp.send('Runtime.evaluate', { expression: on }), { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId }); out.push(...listeners.map((l) => `${on} ${l.type}`)); } await cdp.detach(); return out.sort(); };
test('the help of the library is switched off for a page, and on again', async () => {
  await t.put(HELPED); const before = await listens(); await rest('#b'); eq(await boxes(), ['Split SCuts the clipHold Alt for more']);
  await t.run(() => window.ui.tips(false)); eq(await boxes(), [], 'what stood there goes'); await rest('#b'); eq(await boxes(), []); await t.page.keyboard.down('Alt'); await t.wait(500); eq(await boxes(), [], 'no card'); await t.page.keyboard.up('Alt');
  await t.key('Control+/'); assert.equal(await t.get('#h', 'on'), false, 'no Help mode'); await t.key('Control+Shift+/'); await t.click('#ask'); await t.run(() => window.ui.help.ask('cut')); assert.equal(await t.get('#h', 'open'), false); assert.equal(await inner('#h', 'dialog', 'open'), false); assert.equal(await t.run(() => window.ui.help.show('b')), null);
  // The browser shows no name of ours in its own way either.
  for (const part of ['.peak', '[data-part=mute]']) { const p = await t.at('#s', part); await t.page.mouse.move(p.x, p.y); assert.equal(await attr('#s', part, 'title'), null, part); }
  await t.click('#s', '[data-part=mute]'); assert.equal(await attr('#s', '[data-part=mute]', 'title'), null, 'drawn anew by its own click'); assert.equal(await attr('#s', '[data-part=mute]', 'data-pro-tip'), 'Mute');
  // What is left is one thing: who comes under the pointer.
  const left = await listens(), gone = before.filter((x) => { const i = left.indexOf(x); if (i >= 0) left.splice(i, 1); return i < 0; }); eq(left, []); for (const k of ['window keyup', 'window click', 'window change', 'window blur', 'window wheel', 'document pointerout', 'document focusin']) assert.ok(gone.includes(k), `${k} is not heard`);
  await t.run(() => window.ui.tips()); const most = (all) => all.filter((x) => x !== 'window pointermove'); eq(most(await listens()), most(before), 'all as it was, but for a movement that is waited for now and then'); await rest('#b'); eq(await boxes(), ['Split SCuts the clipHold Alt for more']); await t.key('Control+/'); assert.equal(await t.get('#h', 'on'), true); clean();
});
test('with the help off the browser shows no name of ours when one is drawn anew under the pointer, and shows the app\'s own', async () => {
  await t.put(HELPED); await t.run(() => window.ui.tips(false)); const p = await t.at('#s', '[data-part=mute]'), name = () => attr('#s', '[data-part=mute]', 'title'); await t.page.mouse.move(p.x, p.y); assert.equal(await name(), null);
  await t.set('#s', { silent: true }); await t.wait(60); assert.equal(await name(), null, 'it is called something else now'); assert.match(await attr('#s', '[data-part=mute]', 'data-pro-tip'), /^Silent/); await t.set('#s', { silent: false }); await t.wait(60); assert.equal(await name(), null); await t.run(() => window.ui.tips());
  await t.run(() => customElements.get('own-name') ?? customElements.define('own-name', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<button title="Save the project" style="width:100px;height:40px">Save</button>'; } }));
  await t.put('<own-name></own-name>'); await t.run(() => window.ui.tips(false)); await t.page.mouse.move(400, 400); await t.page.mouse.move(40, 20); await t.wait(40); assert.equal(await t.run(() => document.querySelector('own-name').shadowRoot.querySelector('button').title), 'Save the project'); await t.run(() => window.ui.tips()); clean();
});
test('with the help off the name of a thing and why it is off are read aloud all the same', async () => {
  await t.put(HELPED); await t.run(() => window.ui.tips(false)); await t.focus('#off'); const cdp = await t.context.newCDPSession(t.page), { nodes } = await cdp.send('Accessibility.getFullAXTree'), of = (name) => nodes.find((n) => n.role?.value === 'button' && n.name?.value === name);
  assert.ok(of('Split')); assert.equal(of('Trim').description.value, 'Pick a clip first'); assert.ok(of('Mute') ?? nodes.find((n) => n.name?.value.startsWith('Mute'))); clean();
});
test('the tips stay where the rest of the help is switched off', async () => {
  await t.put(HELPED); await t.key('Control+/'); assert.equal(await t.get('#h', 'on'), true); await t.run(() => window.ui.tips('only')); assert.equal(await t.get('#h', 'on'), false, 'who is in Help mode leaves it');
  await rest('#b'); eq(await boxes(), ['Split SCuts the clip'], 'with nothing of a card'); await t.page.keyboard.down('Alt'); await t.wait(500); eq(await boxes(), ['Split SCuts the clip']); await t.page.keyboard.up('Alt');
  await t.page.mouse.move(5, 5); await t.page.keyboard.down('Alt'); await t.wait(500); eq(await boxes(), []); await t.page.keyboard.up('Alt'); await t.key('Control+/', 'Control+Shift+/'); await t.click('#ask'); assert.equal(await t.get('#h', 'on') || await t.get('#h', 'open'), false);
  await t.focus('#b'); assert.equal(await t.run(() => document.querySelector('#b').shadowRoot.querySelector('button').getAttribute('aria-description')), await t.run(() => { window.ui.tips(); document.activeElement.blur(); document.querySelector('#b').focus(); return document.querySelector('#b').shadowRoot.querySelector('button').getAttribute('aria-description'); }), 'and is read as before'); clean();
});

// Files from outside.
test('a file that no element takes is the page\'s where the page asks for it, and what one takes is its own', async () => {
  // What came of a file over a place, and of its drop: whether something prevented it by the time the page's own listener on the window heard of it.
  const drop = (sel, type = 'image/png') => t.run(([s, kind]) => { const data = new DataTransfer(), out = []; data.items.add(new File(['x'], 'a.png', { type: kind })); for (const k of ['dragenter', 'dragover', 'drop']) { const e = new DragEvent(k, { bubbles: true, composed: true, cancelable: true, dataTransfer: data }), own = (x) => { if (k !== 'dragenter') out.push(`${k} ${x.defaultPrevented ? 'taken' : 'free'}`); }; window.addEventListener(k, own, { once: true }); document.querySelector(s).dispatchEvent(e); } return out; }, [sel, type]);
  const page = (how) => t.put(`<div ${how}><p id="free">x</p><pro-drop id="d" accepts="image/*" style="height:80px"></pro-drop><pro-drop id="no" accepts="image/*" disabled why="Not now" style="height:80px"></pro-drop><pro-drop id="own" accepts="sound" style="height:80px"></pro-drop><section data-pro-files=""><p id="kept">x</p></section></div>`);
  await page(''); eq(await drop('#free'), ['dragover taken', 'drop taken'], 'without a word the page is not taken away');
  await page('data-pro-files="page"'); eq(await drop('#free'), ['dragover free', 'drop free']); eq(await drop('#own'), ['dragover free', 'drop free'], 'nor does one that takes no files keep it');
  await t.run(() => { window.said = []; }); eq(await drop('#d'), ['dragover taken', 'drop taken']); assert.equal((await t.said('place')).length, 1); eq(await drop('#no'), ['dragover taken', 'drop taken'], 'one that is off still says why'); eq(await drop('#kept'), ['dragover taken', 'drop taken'], 'a part inside may be kept'); assert.equal(await t.get('#d', 'over'), false); clean();
});

// Tabs with the name of the chosen one beside its drawing.
const NAMES = [['transcript', 'Transcript'], ['cameras', 'Cameras'], ['notes', 'Notes', 'data-count="3"'], ['graphics', 'Graphics', 'data-count="12"'], ['effects', 'Effects'], ['shorts', 'Shorts', 'data-count="2"'], ['versions', 'Versions', 'data-count="4"'], ['context', 'Context', 'data-dot']];
const DOCK = (width = 600, more = '') => `<pro-tabs named="chosen" value="transcript" label="Left dock" style="width:${width}px;height:120px" ${more}>${NAMES.map(([v, l, x = '']) => `<div tab="${v}" data-label="${l}" ${v === 'effects' ? '' : 'data-icon="film"'} ${x}>${l}</div>`).join('')}<svg slot="icon-effects" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg></pro-tabs>`;
// Of each tab: how wide it is, whether all of it and of its drawing is in view, and what of its words is seen.
const dock = () => t.run(() => { const el = document.querySelector('pro-tabs'), s = el.shadowRoot, bar = s.querySelector('.bar').getBoundingClientRect(); return Object.fromEntries([...s.querySelectorAll('.tab')].map((b) => { const r = b.getBoundingClientRect(), w = b.querySelector('.w'), svg = (b.querySelector('svg') ?? b.querySelector('slot').assignedElements()[0]).getBoundingClientRect(); return [b.value, { wide: r.width, whole: r.left >= bar.left - 0.5 && r.right <= bar.right + 0.5 && !b.classList.contains('cut'), sign: svg.width, text: w.checkVisibility() && w.offsetWidth ? w.textContent : '', cut: w.scrollWidth > w.clientWidth, clear: w.getBoundingClientRect().left - svg.right, name: b.getAttribute('aria-label'), tip: b.dataset.proTip }]; })); });
test('only the chosen tab has its name beside its drawing, and every one keeps its full name', async () => {
  await t.put(DOCK()); let all = await dock(); eq(Object.entries(all).filter(([, b]) => b.text).map(([v, b]) => [v, b.text]), [['transcript', 'Transcript']]); eq(Object.values(all).map((b) => b.name), ['Transcript', 'Cameras', 'Notes, 3', 'Graphics, 12', 'Effects', 'Shorts, 2', 'Versions, 4', 'Context, new']); eq(Object.values(all).map((b) => b.tip.split('|')[0]), NAMES.map(([, l]) => l));
  assert.ok(Object.values(all).every((b) => b.sign === 16 && b.whole), 'a drawing of the page is as large as ours'); assert.equal(await t.run(() => document.querySelector('pro-tabs').shadowRoot.querySelectorAll('.count, .dot').length), 5);
  await t.click('pro-tabs', '[value=effects]'); all = await dock(); eq(Object.entries(all).filter(([, b]) => b.text).map(([v]) => v), ['effects']); assert.equal(await t.get('pro-tabs', 'value'), 'effects'); await t.key('ArrowRight'); assert.equal((await dock()).shorts.text, 'Shorts');
  // One with no drawing has its name all the time, and one that is given later is seen.
  await t.run(() => document.querySelector('[slot=icon-effects]').remove()); await t.wait(40); assert.equal(await t.run(() => document.querySelector('pro-tabs').shadowRoot.querySelector('[value=effects] .w').offsetWidth > 20), true); clean();
});
test('without room the name of the chosen tab gives way before any drawing does', async () => {
  await t.put(DOCK()); const seen_ = [];
  for (const v of ['transcript', 'graphics', 'versions']) for (let w = 420; w >= 236; w -= 8) {
    await t.run(([x, y]) => { const el = document.querySelector('pro-tabs'); el.style.width = `${x}px`; el.value = y; }, [w, v]); await t.wait(40); const all = await dock(), at = `${v} at ${w} px`; seen_.push(all[v].text ? (all[v].cut || all[v].text.includes('…') ? 'cut' : 'whole') : 'none');
    if (all[v].text) assert.ok(all[v].clear >= 4, `its words touch its drawing, ${at}`);
    for (const [k, b] of Object.entries(all)) { assert.ok(b.whole, `${k} is out of view, ${at}`); assert.ok(b.sign === 16 && b.wide >= 24, `${k} is narrow, ${at}`); }
  }
  eq([...new Set(seen_)], ['whole', 'cut', 'none']); assert.equal(await t.run(() => document.querySelector('pro-tabs').shadowRoot.querySelector('.go:not([hidden])')), null, 'and nothing has to be scrolled');
  // Everycut's dock at its narrowest: 280 px, with a count at three of them.
  await t.put(DOCK(280).replace('data-count="12"', '').replace('data-dot', '')); assert.equal((await dock()).transcript.text, 'Transcript'); assert.equal((await dock()).transcript.cut, false); clean();
});
test('what may stand at the end of such tabs takes room only while it is there', async () => {
  const room = () => t.run(() => { const { clientWidth } = document.querySelector('pro-tabs').shadowRoot.querySelector('.bar'); return clientWidth; });
  await t.put(DOCK(250)); const all = await room(); await t.run(() => { document.querySelector('pro-tabs').insertAdjacentHTML('beforeend', '<pro-button slot="end" id="e" kind="quiet" icon="more" label="More"></pro-button>'); }); await t.wait(60); assert.ok(await room() < all - 28, `${await room()} of ${all}`);
  await t.run(() => document.querySelector('#e').remove()); await t.wait(60); assert.equal(await room(), all); assert.ok(all > (await t.at('pro-tabs', '.top')).w - 4, `${all}`); clean();
});
test('such tabs stand nearer together once the page has a wider face, and as before with the one it had', async () => {
  await t.put(DOCK(300).replace('data-count="12"', '').replace('data-dot', '')); const near = () => t.run(() => Number(document.querySelector('pro-tabs').shadowRoot.querySelector('.bar').style.getPropertyValue('--near') || 1)), was = await near();
  await t.run(() => document.querySelector('pro-tabs').style.setProperty('--pro-font', 'monospace')); await t.wait(60); assert.ok(await near() < was, `${await near()} is no nearer than ${was}`);
  const all = await dock(); assert.equal(all.transcript.cut, false); for (const [k, b] of Object.entries(all)) assert.ok(b.whole, k);
  await t.run(() => document.querySelector('pro-tabs').style.removeProperty('--pro-font')); await t.wait(60); assert.equal(await near(), was); clean();
});
test('such tabs are dragged to another place, stand at a side, and are large under a finger', async () => {
  await t.put(DOCK(600, 'order')); const a = await t.at('pro-tabs', '[value=effects]'), b = await t.at('pro-tabs', '[value=cameras]'); await t.drag(a, { x: b.l + 4, y: a.y }); await t.wait(40); eq((await t.get('pro-tabs', 'values')).slice(0, 3), ['transcript', 'effects', 'cameras']); assert.equal((await t.said('change')).length, 1); assert.equal(await t.get('pro-tabs', 'value'), 'transcript');
  await t.put(DOCK(300, 'side="left"').replace('height:120px', 'height:420px')); const wide = async () => (await t.at('pro-tabs', '.top')).w, was = await wide(), all = await dock(); assert.equal(all.transcript.text, 'Transcript'); assert.equal(all.cameras.text, ''); await t.set('pro-tabs', { value: 'cameras' }); await t.wait(40); assert.equal(await wide(), was, 'its bar keeps its width');
  await t.open({ hasTouch: true, isMobile: true }); await t.put(DOCK(380)); assert.ok(Object.values(await dock()).every((x) => x.wide >= 44)); clean();
});

// Dialogs of a width of their own, and beside the work.
const box = () => t.at('#d', 'dialog'), show = (html, more = '') => t.put(`<button id="work" style="position:absolute;left:10px;top:10px">Work</button><pro-dialog id="d" heading="Style" ${more}>${html}</pro-dialog>`).then(() => t.run(() => { document.querySelector('#work').addEventListener('click', () => { window.worked = (window.worked ?? 0) + 1; }); document.querySelector('#work').focus(); document.querySelector('#d').show(); })).then(() => t.wait(60));
test('a dialog is as wide as it is told, and never wider than the window', async () => {
  for (const [w, px] of [['', 560], ['700', 700], ['480px', 480], ['50vw', 450], ['5000', 868], ['nonsense', 560]]) { await show('x', `width="${w}"`); const b = await box(); near(b.w, px, 1); near(b.x, 450, 1); }
  await t.set('#d', { width: 640 }); await t.wait(30); near((await box()).w, 640, 1); await t.set('#d', { width: '' }); await t.wait(30); near((await box()).w, 560, 1);
  // A number grows with the sizes of the page, and a length is what it says.
  for (const [w, px] of [['400', 500], ['400px', 400]]) { await t.put(`<div data-pro-size style="--pro-scale:1.25"><pro-dialog id="d" heading="Style" width="${w}">x</pro-dialog></div>`); await t.set('#d', { open: true }); await t.wait(40); near((await box()).w, px, 1); }
  await t.page.setViewportSize({ width: 390, height: 700 }); near((await box()).w, 390, 1); clean();
});
test('what is in a dialog is as wide as the dialog has room for, and nothing of it is cut off', async () => {
  await show('<div id="long" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + 'a long line that has no break in it '.repeat(8) + '</div>', 'width="400"');
  const b = await box(), l = await t.at('#long'); near(b.w, 400, 1); assert.ok(l.x + l.w <= b.x + b.w, `${l.x + l.w} and ${b.x + b.w}`); clean();
});
test('a field of many lines keeps its height in a dialog and a popover that are longer than the window', async () => {
  const lines = '<textarea id="t" rows="6"></textarea>', long = '<div style="height:900px">x</div>', high = async () => (await t.at('#t')).h;
  await show(lines); const was = await high(); assert.ok(was > 80, `${was}`); await show(lines + long); near(await high(), was, 1);
  await t.put(`<pro-popover id="d" label="Lines"><pro-button slot="open">Lines</pro-button>${lines}${long}</pro-popover>`); await t.click('#d pro-button'); await t.wait(60); near(await high(), was, 1); clean();
});
test('the focus begins at the first thing that is typed or chosen, before a button and wherever a field comes later', async () => {
  for (const [first, on] of [['<pro-segment label="Format" value="HEVC"><option>H.264</option><option>HEVC</option></pro-segment>', 'pro-segment'], ['<pro-select label="Style"><option>Plain</option><option>Box</option></pro-select>', 'pro-select'], ['<pro-switch label="Sound"></pro-switch>', 'pro-switch'], ['<input type="checkbox">', 'input']]) {
    await show(`<pro-button>Choose…</pro-button>${first}<pro-text label="Name"></pro-text>`); await t.wait(40); assert.equal(await t.focused(), on); await t.key('Escape');
  } clean();
});
test('a dialog that stands beside the work leaves it to be used, and closes by Escape only from inside', async () => {
  await show('<pro-text label="Name" value="a"></pro-text>', 'kind="beside" width="500"'); assert.equal(await t.get('#d', 'isModal'), false); assert.equal(await t.focused(), 'pro-text'); assert.equal(await t.run(() => document.querySelector('#d').shadowRoot.querySelector('dialog').matches(':modal')), false); const was = await box(); near(was.x, 450, 1);
  await t.click('#work'); assert.equal(await t.run(() => window.worked), 1); assert.equal(await t.get('#d', 'open'), true, 'a press beside it leaves it'); assert.equal(await t.focused(), 'button#work'); await t.key('Escape'); assert.equal(await t.get('#d', 'open'), true, 'and Escape outside of it too');
  // The page changes under it, and it stays where it is.
  await t.run(() => { document.querySelector('#at').insertAdjacentHTML('afterbegin', '<div style="height:3000px">x</div>'); scrollTo(0, 900); }); await t.wait(60); eq(await box(), was);
  await t.click('#d', 'h2'); await t.run(() => document.querySelector('#d pro-text').focus()); await t.key('Escape'); await t.wait(40); assert.equal(await t.get('#d', 'open'), false); assert.equal(await t.focused(), 'button#work', 'the focus goes back from inside'); clean();
});
test('one that is closed while the person works beside it takes the focus from nothing', async () => {
  await show('<pro-text label="Name"></pro-text>', 'kind="beside"'); await t.run(() => { document.querySelector('#at').insertAdjacentHTML('beforeend', '<input id="i" style="position:absolute;left:10px;top:60px">'); document.querySelector('#i').focus(); document.querySelector('#d').close(); }); await t.wait(40); assert.equal(await t.focused(), 'input#i'); clean();
});
test('one that comes on the page open has the focus in it, also where the page gives it back to what had it', async () => {
  for (const kind of ['beside', 'side', 'sheet']) {
    await t.put('<button id="work">Work</button>'); await t.run((k) => { const work = document.querySelector('#work'); work.focus(); const d = Object.assign(document.createElement('pro-dialog'), { id: 'd', kind: k, heading: 'Style', open: true }); d.innerHTML = '<pro-text label="Name"></pro-text>'; document.querySelector('#at').append(d); work.focus(); }, kind);
    await t.wait(60); assert.equal(await t.focused(), 'pro-text', kind); await t.key('Escape'); await t.wait(60); assert.equal(await t.get('#d', 'open'), false, kind); assert.equal(await t.focused(), 'button#work', kind);
  } clean();
});
test('the first Escape takes back what was typed, and the next one closes one that stands beside the work', async () => {
  for (const kind of ['beside', 'side', 'sheet']) {
    await show('<pro-text label="Name" value="a"></pro-text>', `kind="${kind}"`); await t.page.keyboard.type('bc'); await t.key('Escape'); await t.wait(60); eq([await t.get('#d', 'open'), await t.get('#d pro-text', 'value')], [true, 'a'], kind); await t.key('Escape'); await t.wait(60); assert.equal(await t.get('#d', 'open'), false, kind);
  } clean();
});
test('a dialog stands in the middle of what a dock leaves, and with modal the work waits', async () => {
  await show('x', 'kind="beside" width="1200" style="--pro-safe-right:300px"'); let b = await box(); near(b.w, 600 - 32, 1); near(b.x, 300, 1); await t.set('#d', { width: 300 }); await t.wait(30); b = await box(); near(b.w, 300, 1); near(b.x, 300, 1);
  await t.set('#d', { open: false, modal: true }); await t.wait(30); await t.set('#d', { open: true }); await t.wait(30); assert.equal(await t.get('#d', 'isModal'), true);
  // What it says of a press outside holds only where the work waits.
  const says = () => t.run(() => window.ui.about([document.querySelector('#d')]).gestures(false).map(([how]) => how)); assert.ok((await says()).includes('Click outside')); await t.set('#d', { modal: false }); assert.ok(!(await says()).includes('Click outside')); clean();
});

// The strip of a mixer.
const part = (sel, inner, fn) => t.run(([s, i, f]) => new Function('el', `return (${f})(el)`)(document.querySelector(s).shadowRoot.querySelector(i)), [sel, inner, String(fn)]);
const FX = (n) => `<pro-chain slot="inserts" down>${['EQ', 'Compressor', 'Peak limiter'].slice(0, n).map((k) => `<pro-device kind="${k}" value="${k}"></pro-device>`).join('')}</pro-chain>`, SENDS = (n) => ['Hall', 'Slap'].slice(0, n).map((k) => `<pro-slider slot="sends" label="${k}" value="-12" min="-60" max="6" unit="dB"></pro-slider>`).join('');
const MIX = (high, more = '', one = '') => t.put(`<pro-mixer id="m" style="height:${high}px" ${more}><pro-strip id="a" label="Voice 1" ${one}>${FX(3)}${SENDS(2)}</pro-strip><pro-strip id="b" label="Guest">${FX(1)}${SENDS(1)}</pro-strip><pro-strip id="c" label="Music"></pro-strip><pro-strip id="out" kind="master" label="Master" parts="inserts fader name">${FX(1)}</pro-strip></pro-mixer>`).then(() => t.wait(120));
// Which of its effects and of its sends a person sees whole, and whether all of the strip is in it.
const inView = (id) => t.run((i) => { const s = document.querySelector(`#${i}`), up = s.shadowRoot.querySelector('.upper').getBoundingClientRect(), whole = (el) => { const r = el.getBoundingClientRect(), box = (el.closest('[slot=inserts]') ?? el).assignedSlot, b = box.getBoundingClientRect(); return el.checkVisibility({ visibilityProperty: true }) && r.height > 0 && r.top >= Math.max(b.top, up.top) - 1 && r.bottom <= Math.min(b.bottom, up.bottom) + 1; }; return { fx: [...s.querySelectorAll('pro-device')].filter(whole).map((d) => d.kind), sends: [...s.querySelectorAll('[slot=sends]')].filter(whole).map((d) => d.label), count: s.shadowRoot.querySelector('.count').checkVisibility({ visibilityProperty: true }) ? s.shadowRoot.querySelector('.count').textContent : '', in: s.shadowRoot.querySelector('.name').getBoundingClientRect().bottom <= s.getBoundingClientRect().bottom + 0.5 }; }, id);
test('M and S of a strip can stand apart, and one of them can stand alone', async () => {
  const gap = async () => { const a = await t.at('#s', '[data-k=muted]'), b = await t.at('#s', '[data-k=solo]'); return b.l - a.r; };
  await t.put('<pro-strip id="s" label="Voice 1" style="height:300px"></pro-strip>'); near(await gap(), 2, 0.6); await t.set('#s', { apart: true }); await t.wait(30); near(await gap(), 6, 0.6);
  // A live desk has M and no S. What the help says of them goes with that.
  const seen = () => t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('.set button')].filter((b) => b.checkVisibility()).map((b) => b.dataset.k).join()), says = () => t.run(() => window.ui.about([document.querySelector('#s')]).gestures(false).map(([how]) => how));
  assert.equal(await seen(), 'muted,solo,armed'); assert.ok((await says()).includes('M, S and the dot'));
  await t.set('#s', { parts: 'fader mute name' }); await t.wait(30); assert.equal(await seen(), 'muted'); const how = await says(); assert.ok(how.includes('Click M') && !how.some((x) => /\bS\b|dot/.test(x)), how.join()); await t.click('#s', '[data-k=muted]'); assert.equal(await t.get('#s', 'muted'), true);
  await t.set('#s', { parts: 'fader solo arm name' }); await t.wait(30); assert.equal(await seen(), 'solo,armed'); await t.set('#s', { parts: 'fader buttons name' }); await t.wait(30); assert.equal(await seen(), 'muted,solo'); clean();
});
test('a low mixer keeps one effect and one send in view where it is asked to, and counts them where it is not', async () => {
  await MIX(336); let a = await inView('a'); eq(a, { fx: [], sends: [], count: '3 effects', in: true });
  await MIX(336, 'keeps-one'); a = await inView('a'); eq(a, { fx: ['EQ'], sends: ['Hall'], count: '+2', in: true }); eq(await inView('b'), { fx: ['EQ'], sends: ['Hall'], count: '', in: true }); eq((await inView('c')).in, true);
  // One send is on one line in all of them, and so are the faders.
  const tops = (sel, inner) => t.run(([s, i]) => [...document.querySelectorAll(s)].map((x) => Math.round((i ? x.shadowRoot.querySelector(i) : x).getBoundingClientRect().top)), [sel, inner]); const sends = await tops('pro-strip > [slot=sends]:first-of-type'); assert.equal(new Set(sends).size, 1, String(sends)); const faders = await tops('pro-strip', '.fade'); assert.equal(new Set(faders).size, 1, String(faders));
  // The rest scrolls by behind it, a line at a time, and by the keys too.
  const p = await t.at('#a', '[name=inserts]'); await t.page.mouse.move(p.x, p.y); await t.page.mouse.wheel(0, 30); await t.wait(400); eq((await inView('a')).fx, ['Compressor']); await t.run(() => document.querySelector('#a pro-device[kind="Peak limiter"]').focus()); await t.wait(400); eq((await inView('a')).fx, ['Peak limiter']);
  // The number of the rest asks for them all.
  await t.run(() => { window.asks = []; document.addEventListener('open', (e) => window.asks.push(e.detail)); }); await t.click('#a', '.count'); eq(await t.run(() => window.asks), [{ strip: 'a', part: 'inserts' }]); clean();
});
test('with less room the send goes before the effect, and one effect stays in view down to the least height', async () => {
  // Where there is room for the sends, they are all seen, and the list of effects fades over its last.
  await MIX(460, 'keeps-one'); let a = await inView('a'); eq([a.fx, a.sends], [['EQ', 'Compressor'], ['Hall', 'Slap']]); assert.equal(await t.run(() => document.querySelector('#a').shadowRoot.querySelector('slot[name=inserts]').classList.contains('more')), true); const seen = {};
  for (const h of [400, 336, 300, 250, 210, 200, 336]) { await t.run((x) => { document.querySelector('#m').style.height = `${x}px`; }, h); await t.wait(150); a = await inView('a'); assert.equal(a.in, true, `${h}: the name is in it`); seen[h] = [a.fx.length, a.sends.length, a.count]; }
  assert.equal(seen[400][1], 1); assert.ok(seen[400][0] >= 1); eq(seen[336], [1, 1, '+2']); eq(seen[300], [1, 1, '+2']); eq(seen[250], [1, 0, '+2']); eq(seen[210], [1, 0, '+2']); eq(seen[200], [1, 0, '+2']); clean();
});
test('one effect stays in view at the least height however an app has put them in the strip', async () => {
  const pro = ['EQ', 'Compressor', 'Peak limiter'].map((k) => `<pro-device kind="${k}" value="${k}"></pro-device>`), own = ['EQ', 'Compressor', 'Peak limiter'].map((k) => `<div class="fx" style="height:24px">${k}</div>`);
  const ways = { 'a chain': `<pro-chain slot="inserts" down>${pro.join('')}</pro-chain>`, 'a box with a chain': `<div slot="inserts"><pro-chain down>${pro.join('')}</pro-chain></div>`, 'a box with rows of the app': `<div slot="inserts">${own.join('')}</div>`, 'a box with devices': `<div slot="inserts">${pro.join('')}</div>` };
  // Which are whole in what is seen of the strip.
  const whole = () => t.run(() => { const s = document.querySelector('#a'), up = s.shadowRoot.querySelector('.upper').getBoundingClientRect(); return [...s.querySelectorAll('.fx, pro-device')].filter((el) => { const r = el.getBoundingClientRect(); return el.checkVisibility({ visibilityProperty: true }) && r.height > 0 && r.top >= up.top - 1 && r.bottom <= up.bottom + 1; }).map((el) => el.kind ?? el.textContent); });
  for (const [how, html] of Object.entries(ways)) for (const h of how === 'a box with devices' ? [260, 212] : [260, 212, 200]) {
    await t.put(`<pro-mixer style="height:${h}px" keeps-one><pro-strip id="a" label="Voice 1">${html}${SENDS(1)}</pro-strip><pro-strip id="b" label="Guest"></pro-strip><pro-strip kind="master" label="Master"></pro-strip></pro-mixer>`); await t.wait(150);
    eq(await whole(), ['EQ'], `${how}, ${h}`); assert.equal(await inner('#a', '.count'), '+2', `${how}, ${h}`); const { in: all } = await inView('a'); assert.equal(all, true, `${how}, ${h}: the name is in the strip`); assert.ok((await t.at('#a', '.fade')).h >= 60, `${how}, ${h}: the fader can be moved`);
  }
  // Without it they are counted, at that height as before.
  await t.put(`<pro-mixer style="height:212px"><pro-strip id="a" label="Voice 1">${ways['a chain']}</pro-strip></pro-mixer>`); await t.wait(150); eq([await whole(), await inner('#a', '.count')], [[], '3 effects']); clean();
});
test('Show me finds an effect of a low strip that keeps one, and not the button that counts them', async () => {
  await MIX(336, 'keeps-one'); await t.run(() => { window.ui.help.add({ eq: { label: 'Peak limiter', how: 'Holds the loudest.' } }); document.querySelector('#a pro-device[kind="Peak limiter"]').dataset.proHelp = 'eq'; }); assert.equal(await t.run(() => window.ui.help.show('eq').then((r) => r.shown)), true); await t.wait(500); const ring = await t.at('.pro-ring'), d = await t.at('#a pro-device[kind="Peak limiter"]'); near(ring.x, d.x, 2); near(ring.y, d.y, 3); eq((await inView('a')).fx, ['Peak limiter']); await t.key('Escape'); clean();
});
test('a strip has a second small line under its name, and the others keep the room for it', async () => {
  await MIX(420); const name = () => t.run(() => [...document.querySelectorAll('pro-strip')].map((s) => Math.round(s.shadowRoot.querySelector('.name').getBoundingClientRect().height))), was = await name(); assert.equal(new Set(was).size, 1);
  await t.set('#a', { detail: 'Interview with the guest, take 4.mov' }); await t.wait(80); const now = await name(); assert.equal(new Set(now).size, 1, String(now)); assert.ok(now[0] > was[0] && now[0] <= was[0] + 12, String(now)); const line = await part('#a', '.detail', (el) => [el.textContent, el.dataset.proTip ?? '', getComputedStyle(el).fontSize]);
  // It is cut in its middle, and is whole in its tip and for a screen reader.
  assert.match(line[0], /^Int.*….*\.mov$/); assert.match(line[1], /Interview with the guest, take 4\.mov/); assert.match(await t.run(() => document.querySelector('#a').getAttribute('aria-label')), /^Voice 1, Interview with the guest, take 4\.mov, track/);
  const a = await t.at('#a', '.name span'), d = await t.at('#a', '.detail'); assert.ok(d.t >= a.b - 1, 'under the name'); await t.set('#a', { detail: '' }); await t.wait(80); eq(await name(), was); clean();
});
test('where a low mixer has no room for that line it goes from all of them, after the send and before the effect', async () => {
  const lines = () => t.run(() => [...document.querySelectorAll('pro-strip')].filter((s) => s.shadowRoot.querySelector('.detail').checkVisibility()).length);
  for (const more of ['', 'keeps-one']) {
    await MIX(420, more); await t.set('#a', { detail: 'take 4.mov' }); const seen = {};
    for (const h of [420, 336, 260, 240, 210, 200, 420]) { await t.run((x) => { document.querySelector('#m').style.height = `${x}px`; }, h); await t.wait(150); const all = await Promise.all(['a', 'b', 'c', 'out'].map(inView)); assert.ok(all.every((x) => x.in), `${h} ${more}: the names are in the strips`); seen[h] = [await lines(), all[0].fx.length, all[0].sends.length]; }
    eq([seen[420][0], seen[336][0], seen[200][0]], [4, 4, 0], more); if (more) { eq(seen[336], [4, 1, 1]); eq(seen[240], [4, 1, 0]); }
  }
  // A mixer that lies has it at any height, and so has a strip alone.
  await t.set('#m', { asRows: true }); await t.wait(100); assert.equal(await lines(), 4); await t.put('<pro-strip label="A" detail="b.mov" style="height:200px"></pro-strip>'); assert.equal(await lines(), 1); clean();
});
test('a master shows three figures under its meter, and a frame of them moves nothing', async () => {
  await MIX(420); const fade = () => t.run(() => [...document.querySelectorAll('pro-strip')].map((s) => Math.round(s.shadowRoot.querySelector('.fade').getBoundingClientRect().bottom)));
  await t.set('#out', { figures: [{ label: 'Now', value: -14.23, unit: 'LUFS' }, { label: 'Short', value: -15, unit: 'LUFS' }, { label: 'Whole', value: null, unit: 'LUFS' }, { label: 'More', value: 1 }] }); await t.wait(80);
  const told = () => part('#out', '.figures', (el) => [...el.children].map((x) => x.innerText.replace(/\s+/g, ' ').trim())), at = () => part('#out', '.figures', (el) => [...el.children].map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.right].map(Math.round); }));
  eq(await told(), ['Now −14.2 LUFS', 'Short −15.0 LUFS', 'Whole – LUFS']); const meter = await t.at('#out', '.fade'), f = await t.at('#out', '.figures'), name = await t.at('#out', '.name'); assert.ok(f.t >= meter.b - 1 && f.b <= name.t + 1); assert.equal(new Set(await fade()).size, 1, 'the faders stay on one line');
  // Narrow they are lines, and with room for it they stand beside each other.
  let r = await at(); assert.equal(new Set(r.map((x) => x[0])).size, 1); await t.set('#out', { wide: true }); await t.wait(80); r = await at(); assert.equal(new Set(r.map((x) => x[1])).size, 1); assert.ok(r[0][2] <= r[1][0] && r[1][2] <= r[2][0]);
  const drawn = await t.run(async () => { const s = document.querySelector('#out'), first = s.shadowRoot.querySelector('.figures').firstChild; let n = 0; const was = s.draw; s.draw = function () { n += 1; return was.call(this); }; for (let i = 0; i < 20; i += 1) { s.figures = [{ label: 'Now', value: -10 - i, unit: 'LUFS' }, { label: 'Short', value: -15, unit: 'LUFS' }, { label: 'Whole', value: -16, unit: 'LUFS' }]; await new Promise(requestAnimationFrame); } return [n, first === s.shadowRoot.querySelector('.figures').firstChild, first.innerText.replace(/\s+/g, ' ').trim()]; }); eq(drawn, [0, true, 'Now −29.0 LUFS']);
  // Before anything was heard, and where no strip has a button to stand beside them.
  await t.run(() => { for (const s of document.querySelectorAll('pro-strip:not(#out)')) s.parts = 'fader name'; document.querySelector('#out').figures = [{ label: 'Now', value: -Infinity }]; }); await t.wait(120); eq(await told(), ['Now −∞']); assert.equal(new Set(await fade()).size, 1, String(await fade()));
  await t.set('#out', { figures: [] }); await t.wait(60); assert.equal(await part('#out', '.figures', (el) => el.checkVisibility()), false); clean();
});

// What an app says at a root of its own.
test('every token that is made of another one follows what an app sets at a root of its own', async () => {
  // Each pair in the stylesheet itself, tried in every scheme and size that it has.
  const lost = await t.run(() => {
    const rules = (list) => [...list].flatMap((r) => [...(r.style ? [r.style] : []), ...rules(r.cssRules ?? [])]), all = [...document.styleSheets, ...document.adoptedStyleSheets].flatMap((s) => rules(s.cssRules)), pairs = new Set();
    for (const st of all) for (const name of st) if (/^--pro-/.test(name)) for (const [, from] of st.getPropertyValue(name).matchAll(/var\((--pro-[\w-]+)/g)) if (from !== name) pairs.add(`${name} ${from}`);
    const at = document.querySelector('#at'), sizes = ['mouse', 'finger'].map((z) => ` data-pro-size="${z}"`), roots = ['graphite', 'paper', 'own', 'own-light'].flatMap((s) => ['', ' data-pro-dense'].map((d) => `data-pro-scheme="${s}"${d}`)); window.pairs = pairs.size;
    const follows = (name, from, html) => sizes.some((z) => roots.some((r) => { at.innerHTML = html(z, r, `style="${from}:7.25px"`); return getComputedStyle(at.querySelector('[style]')).getPropertyValue(name).includes('7.25px'); }));
    // The scale is of what has sizes of its own.
    return [...pairs].filter((p) => { const [name, from] = p.split(' '); return !follows(name, from, (z, r, css) => `<div ${r}${z} ${css}></div>`) || (from !== '--pro-scale' && !follows(name, from, (z, r, css) => `<div${z}><div ${r} ${css}></div></div>`)); });
  });
  eq(lost, []); assert.ok(await t.run(() => window.pairs) > 40);
});
test('a font, a colour and a dock that an app sets at its root reach the figures, the playhead and the height that is seen', async () => {
  const of = (sel, name) => t.run(([s, n]) => getComputedStyle(document.querySelector(s)).getPropertyValue(n).trim(), [sel, name]);
  for (const root of ['data-pro-scheme="own"', 'data-pro-scheme="graphite"', 'data-pro-size="mouse"']) {
    await t.put(`<div id="app" ${root} style="--pro-font:Courier;--pro-mono:Georgia;--pro-danger:#010203;--pro-safe-bottom:calc(40px + 16px);--pro-number-size:15px"><pro-time id="n" value="1"></pro-time><div id="in" data-pro-scheme="paper"></div></div>`);
    eq([await of('#app', '--pro-figures'), await of('#app', '--pro-code'), await of('#app', '--pro-playhead')], ['Courier', 'Georgia', '#010203'], root); assert.match(await of('#app', '--pro-seen-height'), /56px/, root); assert.equal(await of('#app', '--pro-type-size'), '15px', root);
    assert.equal(await of('#in', '--pro-figures'), 'Courier', root);
  }
  // One of them that is set itself holds, also in a part with a scheme of its own, and what the page says holds everywhere.
  await t.put('<div id="app" data-pro-scheme="graphite" style="--pro-figures:Georgia;--pro-playhead:#0a0b0c;--pro-code:Courier"><div id="in" data-pro-scheme="paper"><div id="deep" data-pro-size="finger"></div></div></div>');
  for (const id of ['#app', '#in', '#deep']) eq([await of(id, '--pro-figures'), await of(id, '--pro-playhead'), await of(id, '--pro-code')], ['Georgia', '#0a0b0c', 'Courier'], id);
  await t.run(() => { const { style } = document.documentElement; style.setProperty('--pro-playhead', '#040506'); style.setProperty('--pro-seen-height', '321px'); }); await t.put('<div id="in" data-pro-scheme="paper"></div>'); eq([await of('#in', '--pro-playhead'), await of('#in', '--pro-seen-height')], ['#040506', '321px']); clean();
});
test('what opens keeps off a dock that an app declares at its root, and off none where the app has none', async () => {
  await t.page.setViewportSize({ width: 600, height: 500 }); const items = Array.from({ length: 6 }, (_, i) => `<pro-item value="${i}">Line ${i}</pro-item>`).join('');
  const app = (safe, more = '') => t.put(`<div id="app" data-pro-scheme="own" style="position:absolute;inset:0;${safe}"><div style="position:absolute;left:20px;top:300px;display:flex;gap:8px"><pro-menu id="m"><pro-button slot="open">Clip</pro-button>${items}</pro-menu><pro-select id="s" value="0">${items.replaceAll('pro-item', 'option')}</pro-select><pro-popover id="p" label="Speed"><pro-button slot="open">Speed</pro-button><div style="height:110px">Reset</div></pro-popover><pro-button id="b" label="Split" icon="mark" tip="Splits the clip"></pro-button></div>${more}</div>`);
  const low = (sel) => t.run((s) => Math.round(document.querySelector(s).shadowRoot.querySelector('[popover]:popover-open').getBoundingClientRect().bottom), sel), opens = [['#m', '#m pro-button'], ['#s', '#s'], ['#p', '#p pro-button']];
  const ends = async () => { const all = []; for (const [sel, press] of opens) { await t.click(press); await t.wait(40); all.push(await low(sel)); await t.key('Escape'); } return all; };
  await app(''); assert.ok((await ends()).every((y) => y > 400), 'they open below, over where the dock would be');
  for (const safe of ['--pro-safe-bottom:100px', '--pro-safe-bottom:calc(env(safe-area-inset-bottom, 0px) + 100px)']) { await app(safe); const all = await ends(); assert.ok(all.every((y) => y <= 400), `${safe}: ${all}`); }
  // So does a tip, beside something that stands just over the dock.
  await t.run(() => window.ui.tips()); const tip = async () => { await t.page.mouse.move(5, 5); await t.wait(400); const b = await t.at('#b'); await t.page.mouse.move(b.x, b.y); await t.page.mouse.move(b.x + 2, b.y); await t.wait(750); return t.run(() => Math.round([...document.querySelectorAll('body > [popover]:popover-open')].map((x) => x.shadowRoot?.querySelector('.tip')).find(Boolean)?.getBoundingClientRect().bottom ?? 0)); };
  await app(''); const free = await tip(); assert.ok(free > 326, `it stands under the button: ${free}`); await app(`--pro-safe-bottom:174px`); const kept = await tip(); assert.ok(kept > 0 && kept <= 326, `it is over the dock: ${kept}`); clean();
});
test('messages, and what is carried, keep off such a dock too', async () => {
  await t.page.setViewportSize({ width: 600, height: 500 }); const app = (dock) => t.put(`<div id="app" data-pro-scheme="own" style="position:absolute;inset:0;${dock}"><div id="c" data-pro-drag="sound" style="position:absolute;left:20px;top:200px;width:90px;height:24px">Kick</div><pro-toasts></pro-toasts></div>`);
  const said = async () => { await t.run(() => document.querySelector('pro-toasts').say('Saved')); await t.wait(300); return t.run(() => document.querySelector('pro-toasts').stack.getBoundingClientRect().bottom); };
  const carried = async () => { await t.run(() => window.ui.carry(document.querySelector('#c'))); await t.drag(await t.at('#c'), { x: 300, y: 490 }, { hold: true }); const y = await t.run(() => [...document.querySelectorAll('body > div > [popover]:popover-open')].find((x) => x.textContent === 'Kick').getBoundingClientRect().bottom); await t.key('Escape'); await t.page.mouse.up(); return y; };
  await app(''); assert.ok(await said() > 400); assert.ok(await carried() > 400); await app('--pro-safe-bottom:100px'); const [a, b] = [await said(), await carried()]; assert.ok(a <= 400 && b <= 400, `${a}, ${b}`); clean();
});

// ---- A dialog that an app opens and closes, and what it keeps over it
const ASKS = `<button id="b">Open</button><p id="behind">Behind</p>
  <pro-dialog id="d" heading="Export" hides-close><input id="i" value="one"><button id="in">Look</button><pro-button slot="foot" id="done">Done</pro-button></pro-dialog>`;
const asks = async (html = ASKS) => { await t.put(html); await t.run(() => { const d = document.querySelector('#d'); window.heard = []; for (const type of ['beforeclose', 'closed']) d.addEventListener(type, (e) => { window.heard.push([type, e.detail.how]); if (window.stays) e.preventDefault(); }); window.stays = true; document.querySelector('#b').focus(); d.show(); }); };
const heardOf = () => t.run(() => window.heard.splice(0)), focus = () => t.run(() => document.activeElement.id), topAt = (x, y) => t.run(([a, b]) => document.elementFromPoint(a, b)?.id, [x, y]);
test('a dialog may leave out its cross, and its parts can be laid out by the page', async () => {
  await asks(`<style>#d::part(body) { padding: 0; } #d::part(box) { height: 400px; }</style>${ASKS}`);
  assert.equal(await seen('#d', '.close'), false); near((await t.at('#d', 'dialog')).h, 400); near((await t.at('#i')).l, (await t.at('#d', 'dialog')).l); clean();
});
test('what stands in a dialog hears Escape first, at the root of an app as well, and the browser does not close it on its own', async () => {
  await asks(); await t.run(() => document.querySelector('#at').addEventListener('keydown', (e) => { if (window.takes && e.key === 'Escape') e.stopPropagation(); }));
  await t.run(() => { window.takes = true; }); await t.focus('#in'); for (let i = 0; i < 3; i += 1) { await t.key('Escape'); await t.wait(30); } eq(await heardOf(), []); assert.equal(await t.get('#d', 'open'), true);
  await t.run(() => { window.takes = false; }); await t.key('Escape'); eq(await heardOf(), [['beforeclose', 'escape']]); assert.equal(await t.get('#d', 'open'), true);
  await t.run(() => { window.stays = false; }); await t.key('Escape'); eq(await heardOf(), [['beforeclose', 'escape'], ['closed', 'escape']]); assert.equal(await focus(), 'b'); clean();
});
test('Escape takes back what was typed first, and an app that watches the value of the field hears it', async () => {
  await asks(); await t.run(() => { const i = document.querySelector('#i'), its = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'); window.knows = i.value; Object.defineProperty(i, 'value', { configurable: true, get() { return its.get.call(this); }, set(v) { window.knows = v; its.set.call(this, v); } }); i.addEventListener('input', () => { if (i.value !== window.knows) { window.knows = i.value; window.heard.push(i.value); } }); });
  await t.focus('#i'); await t.key('End'); await t.page.keyboard.type('s'); await t.key('Escape'); eq(await heardOf(), ['ones', 'one']); await t.key('Escape'); eq(await heardOf(), [['beforeclose', 'escape']]); clean();
});
test('a dialog closed and opened again at once stays open, and goes beside the work and back while it is', async () => {
  await asks(); await t.run(() => { const d = document.querySelector('#d'); d.close(); d.show(); window.heard = []; }); await t.wait(60); assert.equal(await t.get('#d', 'open'), true); eq(await heardOf(), []);
  await t.focus('#in'); await t.set('#d', { kind: 'beside' }); await t.wait(40); assert.equal(await focus(), 'in'); assert.equal(await t.run(() => document.querySelector('#d').shadowRoot.querySelector('dialog').matches(':modal')), false);
  await t.focus('#b'); assert.equal(await focus(), 'b'); await t.focus('#in'); await t.set('#d', { kind: 'sheet' }); await t.wait(40); assert.equal(await focus(), 'in'); await t.focus('#b'); assert.equal(await focus(), 'in', 'the work waits again'); eq(await heardOf(), []); clean();
});
test('what is chosen in a dialog that the app ticks is a change too, which a press beside it does not lose', async () => {
  await asks('<button id="b">Open</button><pro-dialog id="d" heading="Export"><pro-switch id="s" label="Sound" controlled></pro-switch><pro-button slot="foot">Done</pro-button></pro-dialog>');
  await t.page.mouse.click(20, 600); eq(await heardOf(), [['beforeclose', 'outside']]); await t.click('#s'); await t.page.mouse.click(20, 600); eq(await heardOf(), []); clean();
});
test('a dialog that goes takes what was opened from it along, and what opened the first has the focus again', async () => {
  await t.put('<pro-button id="b">Delete…</pro-button><pro-dialog id="d" heading="Voices"><pro-button id="c">Delete</pro-button><pro-dialog id="q" heading="Sure?" kind="question"><pro-button slot="foot">Yes</pro-button></pro-dialog></pro-dialog>');
  await t.run(() => { const q = (s) => document.querySelector(s); q('#b').onclick = () => q('#d').show(); q('#c').onclick = () => q('#q').show(); });
  await t.click('#b'); await t.click('#c'); await t.run(() => document.querySelector('#d').close()); await t.wait(40);
  eq(await t.run(() => [...document.querySelectorAll('pro-dialog')].map((d) => d.open)), [false, false]); assert.equal(await t.focused(), 'pro-button#b'); clean();
});
test('a dialog that is marked to have the focus has it itself, and Tab goes into it', async () => {
  await t.put('<button id="b">Style…</button><pro-dialog id="d" heading="Style" kind="beside" hides-close autofocus><input id="i" value="#27324a"><button slot="foot">Apply</button></pro-dialog>');
  await t.run(() => { document.querySelector('#b').onclick = () => document.querySelector('#d').show(); });
  await t.click('#b'); assert.equal(await t.focused(), 'pro-dialog#d'); await t.key('a'); assert.equal(await t.run(() => document.querySelector('#i').value), '#27324a');
  await t.key('Tab'); assert.equal(await t.focused(), 'input#i'); await t.key('Escape'); assert.equal(await t.get('#d', 'open'), false); assert.equal(await t.focused(), 'button#b'); clean();
});
test('a press beside a menu that was opened in a dialog closes the menu alone', async () => {
  await asks('<button id="b">Open</button><pro-dialog id="d" heading="Export"><pro-menu id="m"><pro-item>One</pro-item></pro-menu></pro-dialog>');
  await t.run(() => document.querySelector('#m').show({ x: 200, y: 200 })); await t.page.mouse.click(20, 600); assert.equal(await t.get('#m', 'open'), false); eq(await heardOf(), []); await t.page.mouse.click(20, 600); eq(await heardOf(), [['beforeclose', 'outside']]); clean();
});
const CARD = '<div id="card" style="position:fixed;margin:0;left:20px;top:20px;width:160px;height:40px;background:#fff"><button id="ask">Ask</button></div>';
test('of two that an app keeps over all the higher one is on top, and what opened from one lies over that one', async () => {
  await t.put(`<div id="low" style="${'position:fixed;margin:0;inset:0 auto auto 0;width:300px;height:300px;background:#fff'}"><button id="b">More</button><pro-menu id="m" controlled><pro-item id="o">One</pro-item></pro-menu></div><div id="high" style="${'position:fixed;margin:0;inset:0 auto auto 200px;width:300px;height:300px;background:#fff'}"></div>`);
  await t.run(() => { const at = (id) => document.querySelector(id); window.ui.keepOver(at('#high'), { order: 1 }); window.ui.keepOver(at('#low')); at('#m').show({ x: 10, y: 60 }); }); assert.equal(await topAt(250, 200), 'high'); assert.equal(await topAt(40, 80), 'o');
  await t.page.mouse.click(100, 250); assert.equal(await t.get('#m', 'open'), false, 'a press beside the menu is one there too'); clean();
});
test('what an app keeps over all stands over a dialog and over a menu that opened after it, and is pressed there', async () => {
  await asks(`${CARD}<div id="home"></div><pro-menu id="m" controlled><pro-item value="a">One</pro-item><pro-item value="b">Two</pro-item></pro-menu>${ASKS}`); await t.run(() => { window.heard = []; document.querySelector('#ask').addEventListener('click', () => window.heard.push('ask')); document.querySelector('#d').addEventListener('click', () => window.heard.push('dialog')); });
  assert.notEqual(await topAt(120, 40), 'card'); await t.run(() => { window.ends = window.ui.keepOver(document.querySelector('#card'), { home: () => document.querySelector('#home') }); }); assert.equal(await topAt(120, 40), 'card'); await t.click('#ask'); eq(await heardOf(), ['ask', 'dialog'], 'it is in the dialog, and a press on it is not beside that');
  await t.run(() => { const m = document.querySelector('#m'); document.querySelector('#d').append(m); m.show({ x: 30, y: 10 }); }); assert.equal(await topAt(120, 40), 'card'); await t.click('#ask'); eq(await heardOf(), ['ask', 'dialog']); assert.equal(await t.get('#m', 'open'), true, 'the menu stays');
  await t.key('Escape'); assert.equal(await t.get('#m', 'open'), false); await t.run(() => { window.stays = false; document.querySelector('#d').close(); }); assert.equal(await t.run(() => document.querySelector('#card').parentElement.id), 'home'); assert.equal(await topAt(120, 40), 'card');
  await t.run(() => document.querySelector('#d').show()); await t.focus('#ask'); await t.run(() => document.querySelector('#d').remove()); assert.equal(await t.run(() => document.querySelector('#card').parentElement.id), 'home', 'nor does it go with a dialog that is taken away');
  await t.run(() => window.ends()); assert.equal(await t.run(() => document.querySelector('#card')), null); clean();
});

test('a page has its own word for how a notice is read out', async () => {
  const roles = () => t.run(() => [...document.querySelectorAll('pro-notice')].map((n) => n.getAttribute('role')));
  await t.put('<pro-notice role="alert">a</pro-notice><pro-notice quiet role="status" kind="error">b</pro-notice><pro-notice kind="error">c</pro-notice><pro-notice quiet>d</pro-notice>'); eq(await roles(), ['alert', 'status', 'alert', null]);
  await t.run(() => { for (const n of document.querySelectorAll('pro-notice')) { n.kind = 'done'; n.heading = 'More'; } }); await t.wait(40); eq(await roles(), ['alert', 'status', 'status', null]);
  await t.set('pro-notice:last-child', { quiet: false }); await t.wait(40); eq(await roles(), ['alert', 'status', 'status', 'status']); clean();
});
test('what can be done about a notice stands under its words where they have too little room beside it', async () => {
  const two = '<span slot="action"><pro-button>Dismiss</pro-button><pro-button>Find them</pro-button></span>', under = async (id) => (await t.at(`#${id} [slot]`)).t >= (await t.at(`#${id}`, '.say')).b;
  await t.put(`<div id="w" style="width:280px"><pro-notice id="a" heading="Two files are missing">They were moved or renamed.${two}</pro-notice><pro-notice id="b">Saved<pro-button slot="action">Undo</pro-button></pro-notice><pro-notice id="c" slim heading="Two files are missing">They were moved or renamed.${two}</pro-notice></div>`);
  await t.wait(60); eq([await under('a'), await under('b'), await under('c')], [true, false, false]); near((await t.at('#a [slot]')).l, (await t.at('#a', '.say')).l);
  await t.run(() => { document.querySelector('#w').style.width = '600px'; }); await t.wait(80); assert.equal(await under('a'), false);
  await t.run(() => { document.querySelector('#w').style.width = '280px'; }); await t.wait(80); assert.equal(await under('a'), true);
  await t.run(() => { document.querySelector('#a [slot]').remove(); }); await t.wait(80); assert.ok((await t.at('#a', '.say')).w > 200); clean();
});
test('what an app does about a job stands where the button does while it runs, and beside its note once it has ended', async () => {
  await t.put('<pro-progress stop="" label="Export" value="40" note="Demo" style="width:300px"><pro-button slot="action">Cancel</pro-button></pro-progress>');
  const top = async () => [await t.at('pro-progress [slot]'), await t.at('pro-progress', '.label'), await t.at('pro-progress', '.left'), await t.at('pro-progress', '.note')];
  let [act, label, left, note] = await top(); near(act.y, label.y, 1.5); assert.ok(left.r <= act.l && note.t >= act.b, 'it is after the percent, and the note is under both');
  for (const state of ['done', 'failed', 'stopped']) { await t.set('pro-progress', { state, why: 'The disk is full' }); await t.wait(40); [act, label, left, note] = await top(); near(act.y, note.y, 3); near(left.r, act.r, 1); assert.ok(note.r <= act.l, state); }
  await t.set('pro-progress', { state: 'waiting' }); await t.wait(40); [act, label] = await top(); near(act.y, label.y, 1.5); clean();
});
test('in a narrow place the name of a job has the room beside its button, and how far it is ends the line under it', async () => {
  const job = (id, more) => `<pro-progress id="${id}" stop="" label="Transcribe the interview" value="40" note="Reading" ${more}><pro-button slot="action">Cancel</pro-button></pro-progress>`;
  await t.put(`<div style="width:256px">${job('a', '')}${job('b', 'under')}</div>`); await t.wait(60);
  const at = async (id) => { const [label, left, note, act] = [await t.at(id, '.label'), await t.at(id, '.left'), await t.at(id, '.note'), await t.at(`${id} [slot]`)]; return { label, left, note, act }; };
  const beside = await at('#a'), under = await at('#b'); near(beside.left.y, beside.label.y, 1.5); assert.ok(under.label.w > beside.label.w + 20); assert.equal(await inner('#b', '.label'), 'Transcribe the interview');
  near(under.act.y, under.label.y, 1.5); near(under.left.y, under.note.y, 1.5); near(under.left.r, under.act.r, 1); assert.ok(under.left.l >= under.note.r);
  for (const id of ['#a', '#b']) await t.set(id, { state: 'done' }); await t.wait(40); near((await at('#b')).left.t - (await t.at('#b')).t, (await at('#a')).left.t - (await t.at('#a')).t, 1); clean();
});
test('a state is called what its page calls it, and draws no word of that', async () => {
  await t.put('<pro-state id="a" is="on"></pro-state><pro-state id="b" is="on" aria-label="The picture is live"></pro-state>'); const names = () => t.run(() => ['a', 'b'].map((id) => document.querySelector(`#${id}`).getAttribute('aria-label')));
  eq(await names(), ['On', 'The picture is live']); assert.equal(await seen('#b', '.word'), false);
  await t.run(() => { for (const id of ['a', 'b']) document.querySelector(`#${id}`).is = 'failed'; }); await t.wait(40); eq(await names(), ['Failed', 'The picture is live']); clean();
});
test('a chip is called what its page calls it, and has a drawing of the page before its words', async () => {
  await t.put('<pro-chip id="a" aria-label="Go to 0:12"><svg slot="picture" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>0:12</pro-chip> <pro-chip id="b">0:12</pro-chip><p>At <pro-chip id="c" inline><svg slot="picture" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>0:12</pro-chip></p>');
  eq([await attr('#a', '.main', 'aria-label'), await attr('#b', '.main', 'aria-label'), await inner('#a', '.n')], ['Go to 0:12', '0:12', '0:12']);
  const [sign, words] = [await t.at('#a svg'), await t.at('#a', '.n')]; near(sign.w, 14); assert.ok(sign.r <= words.l && Math.abs(sign.y - words.y) < 1.5); assert.ok((await t.at('#c svg')).r <= (await t.at('#c', '.n')).l);
  await t.run(() => document.querySelector('#a').setAttribute('aria-label', 'Go to 0:14')); await t.wait(40); assert.equal(await attr('#a', '.main', 'aria-label'), 'Go to 0:14'); clean();
});
test('a job that is drawn while it runs is not said to have started', async () => {
  await t.put(''); await t.run(() => { window.told = []; new MutationObserver((all) => { for (const { addedNodes } of all) for (const n of addedNodes) if (n.nodeType === 3 && n.data.includes(', ')) window.told.push(n.data); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true }); });
  const said = async (html) => { await t.run((h) => { document.querySelector('#at').innerHTML = h; }, html); await t.wait(200); return t.run(() => window.told.splice(0)); };
  eq(await said('<pro-progress label="Export" value="30"></pro-progress>'), []); eq(await said('<pro-progress label="Export" value="0"></pro-progress>'), ['Export, started']); clean();
});
test('tabs alone are a bar, whose app says which is chosen, and none may be', async () => {
  await t.put('<pro-tabs alone controlled none value="a" label="Dock" style="width:300px"><i tab="a" data-label="A" data-help="first" data-action="show"></i><i tab="b" data-label="B" data-help="second"></i><i tab="c" data-label="C"></i><button slot="end" id="e">x</button></pro-tabs>');
  await t.run(() => { window.asked = []; document.querySelector('pro-tabs').addEventListener('beforechange', (e) => window.asked.push([e.detail.from, e.detail.to])); });
  const asked = () => t.run(() => window.asked.splice(0)), at = () => t.run(() => [...document.querySelector('pro-tabs').shadowRoot.querySelectorAll('.tab')].map((b) => `${b.value}${b.getAttribute('aria-selected') === 'true' ? '!' : ''}${b.tabIndex === 0 ? '.' : ''}`).join(' '));
  const h = (await t.at('pro-tabs')).h; assert.ok(h <= 33 && h === (await t.at('pro-tabs', '.top')).h, 'it has the height of its bar'); assert.equal(await at(), 'a!. b c'); assert.ok((await t.at('#e')).r <= (await t.at('pro-tabs')).r);
  await t.click('pro-tabs', '[value=b]'); eq(await asked(), [['a', 'b']]); assert.equal(await at(), 'a!. b c', 'it waits'); await t.set('pro-tabs', { value: 'b' }); await t.wait(40); assert.equal(await at(), 'a b!. c');
  await t.click('pro-tabs', '[value=b]'); eq(await asked(), [['b', '']]); await t.set('pro-tabs', { value: '' }); await t.wait(40); assert.equal(await at(), 'a. b c'); assert.equal((await t.at('pro-tabs')).h, h);
  await t.key('ArrowRight'); eq(await asked(), [['', 'c']], 'from the one that was pressed'); await t.set('pro-tabs', { value: 'gone' }); await t.wait(40); assert.equal(await at(), 'a. b c', 'one that is not there chooses none');
  const words = () => t.run(() => [...document.querySelector('pro-tabs').shadowRoot.querySelectorAll('.tab')].map((b) => [b.dataset.action, b.dataset.help])); eq(await words(), [['show', 'first'], [null, 'second'], [null, null]].map((l) => l.map((v) => v ?? undefined)));
  await t.run(() => { const [a, b, c] = document.querySelectorAll('i'); a.removeAttribute('data-action'); b.dataset.help = 'other'; c.dataset.says = 'why'; }); await t.wait(40); eq(await words(), [[undefined, 'first'], [undefined, 'other'], [undefined, undefined]]); assert.equal(await attr('pro-tabs', '[value=c]', 'data-says'), 'why'); clean();
});
test('a field of the page that has the focus as something opens has its ring, after a press on a button too', async () => {
  await t.put('<pro-button id="b">Add</pro-button><pro-popover id="p" label="Add a lane"><input id="i" value="one"></pro-popover><pro-button id="c">Save</pro-button><pro-dialog id="d" heading="Save" modal><input id="j" value="two"></pro-dialog>');
  await t.run(() => { const q = (s) => document.querySelector(s); q('#b').onclick = () => q('#p').show(q('#b')); q('#c').onclick = () => q('#d').show(); });
  for (const [button, field] of [['#b', 'i'], ['#c', 'j']]) { await t.click(button); await t.wait(80); eq(await t.run(() => [document.activeElement.id, document.activeElement.matches(':focus-visible')]), [field, true]); await t.key('Escape'); await t.wait(40); }
  eq(t.errors, []);
});

test('an app opens a popover at its own button, which both opens and closes it', async () => {
  await t.put('<button id="b" style="position:absolute;left:300px;top:20px">Jobs</button><button id="after" style="position:absolute;left:400px;top:20px">After</button><pro-popover controlled label="Jobs" align="end"><button id="i">One</button><button id="j">Two</button></pro-popover>');
  await t.run(() => { window.told = []; const p = document.querySelector('pro-popover'), b = document.querySelector('#b'); p.addEventListener('closed', (e) => window.told.push(e.detail.how)); b.addEventListener('click', () => (p.open ? p.close() : p.show(b))); });
  const is = () => t.run(() => document.querySelector('pro-popover').shadowRoot.querySelector('.pop').matches(':popover-open')), told = () => t.run(() => window.told.splice(0));
  await t.click('#b'); await t.wait(60); assert.equal(await is(), true); assert.equal(await attr('pro-popover', '.pop', 'aria-label'), 'Jobs'); assert.equal(await t.focused(), 'button#i'); const [b, box] = [await t.at('#b'), await t.at('pro-popover', '.pop')]; near(b.r, box.r, 1); assert.ok(box.y > b.y);
  await t.click('#b'); eq([await is(), await told()], [false, ['button']]); assert.equal(await t.focused(), 'button#b');
  await t.click('#b'); await t.wait(60); await t.key('Escape'); eq([await is(), await told(), await t.focused()], [false, ['escape'], 'button#b']);
  await t.key('Enter'); await t.wait(60); await t.key('Tab'); assert.equal(await t.focused(), 'button#j'); await t.key('Tab'); eq([await is(), await told(), await t.focused()], [false, ['outside'], 'button#after']);
  await t.click('#b'); await t.wait(60); await t.page.mouse.click(600, 500); eq([await is(), await told()], [false, ['outside']]); await t.run(() => document.querySelector('pro-popover').show(null)); assert.equal(await is(), false); clean();
});
test('a heading that stands by itself lies over nothing under it', async () => {
  // In a row of the page it would, and cover the ring of the field that has the focus.
  await t.put('<div style="display:flex;width:300px"><pro-list-head label="Title"></pro-list-head></div><pro-text id="x" aria-label="Title" style="width:300px"></pro-text>'); await t.focus('#x');
  assert.equal(await t.run(() => getComputedStyle(document.querySelector('pro-list-head')).zIndex), 'auto');
  await t.put('<pro-list><pro-list-head label="One"></pro-list-head><pro-line value="a" label="A"></pro-line></pro-list>'); assert.equal(await t.run(() => getComputedStyle(document.querySelector('pro-list-head')).zIndex), '2');
});
