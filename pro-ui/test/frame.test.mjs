// The frame around the work, its lists, and what tells: by a real pointer and real keys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, near, alike } from './tools.mjs';

const t = onPage();
// Says what else the page hears, beside what the blank page writes down.
const hear = (...types) => t.run((list) => { window.heard = []; for (const k of list) document.addEventListener(k, (e) => window.heard.push({ type: k, ...JSON.parse(JSON.stringify(e.detail ?? {})) }), true); }, types);
const heard = () => t.run(() => window.heard);
const quiet = () => t.run(() => { window.said = []; window.heard = []; });
const attr = (sel, name) => t.run(([s, n]) => document.querySelector(s).getAttribute(n), [sel, name]);
// What a part inside an element says of itself, and what it is drawn with.
const said = (sel, part, name) => t.run(([s, p, n]) => document.querySelector(s).shadowRoot.querySelector(p).getAttribute(n), [sel, part, name]);
const drawn = (sel, part, prop) => t.run(([s, p, k]) => getComputedStyle(p ? document.querySelector(s).shadowRoot.querySelector(p) : document.querySelector(s))[k], [sel, part, prop]);
const inside = (sel, part, prop = 'textContent') => t.run(([s, p, k]) => document.querySelector(s).shadowRoot.querySelector(p)[k], [sel, part, prop]);
const seen = (sel, part) => t.run(([s, p]) => { const el = document.querySelector(s), x = p ? el.shadowRoot.querySelector(p) : el; return Boolean(x?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) && x.getBoundingClientRect().width > 0; }, [sel, part]);
const clean = () => assert.deepEqual(t.errors, []);
const line = (v) => `pro-line[value="${v}"]`;
// How well words are read: their colour against the first ground behind them.
const contrast = (sel, part) => t.run(([s, p]) => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgba = (x) => { c.clearRect(0, 0, 1, 1); c.fillStyle = x; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const host = document.querySelector(s), el = p ? host.shadowRoot.querySelector(p) : host, over = (n) => n.assignedSlot ?? n.parentElement ?? n.getRootNode().host; let ground; for (let n = el; n && !ground; n = over(n)) { const g = getComputedStyle(n).backgroundColor; if (rgba(g)[3] > 250) ground = rgba(g); }
  const L = (x) => { const [r, g, b] = x.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, [a, b] = [L(rgba(getComputedStyle(el).color)), L(ground ?? rgba(getComputedStyle(document.body).getPropertyValue('--pro-ground')))].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05);
}, [sel, part]);
// A page under a finger: a tap and a swipe by Chromium's own touch input.
const fingers = async (width = 390, height = 700) => {
  await t.open({ viewport: { width, height }, hasTouch: true, isMobile: true }); const cdp = await t.context.newCDPSession(t.page), send = (type, ...at) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: at.map(([x, y]) => ({ x, y })) });
  return { tap: async (x, y) => { await send('Start', [x, y]); await send('End'); }, slide: async ([x, y], [X, Y], { still = 0, stay } = {}) => { await send('Start', [x, y]); if (still) await t.wait(still); for (let i = 1; i <= 12; i += 1) { await send('Move', [x + (X - x) * i / 12, y + (Y - y) * i / 12]); await t.wait(8); } if (!stay) await send('End'); } };
};
// How far a part is taken to both sides of its middle, or above and below it.
const reach = (sel, part, way) => t.run(([s, p, w]) => {
  const root = document.querySelector(s).shadowRoot, el = root.querySelector(p), r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, on = (d) => { const hit = root.elementFromPoint(...(w === 'x' ? [x + d, y] : [x, y + d])); return hit === el || el.contains(hit); };
  let a = 0, b = 0; while (on(a - 0.5) && a > -60) a -= 0.5; while (on(b + 0.5) && b < 60) b += 0.5; return b - a + 0.5;
}, [sel, part, way]);
const lines = (vs, more = '') => vs.split('').map((v) => `<pro-line value="${v}" label="Line ${v}" ${more}></pro-line>`).join('');

// Lists: choosing.
test('a list of 50 lines is one stop for Tab', async () => {
  await t.put(`<button id="a">a</button><pro-list label="Many">${Array.from({ length: 50 }, (_, i) => `<pro-line value="${i}" label="${i}"></pro-line>`).join('')}</pro-list><button id="b">b</button>`);
  await t.focus('#a'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-line'); await t.key('ArrowDown', 'ArrowDown'); assert.equal(await t.get('pro-list', 'value'), '2');
  await t.key('Tab'); assert.equal(await t.focused(), 'button#b'); await t.key('Shift+Tab'); assert.equal(await t.run(() => document.activeElement.value), '2'); clean();
});

test('⇧ and ⌘ take runs and single lines as the Finder does', async () => {
  await t.put(`<pro-list many>${lines('abcdefgh')}</pro-list>`);
  // Each step: what is done, and what is then picked.
  const steps = [
    ['a', '', 'a'], ['c', 'Shift', 'abc'], ['b', 'Shift', 'ab'], ['e', 'Control', 'abe'], ['g', 'Shift', 'efg'], ['e', 'Control', 'fg'], ['d', '', 'd'],
    ['b', 'Shift', 'bcd'], ['f', 'Shift', 'def'], ['key:ArrowDown', '', 'g'], ['key:Shift+ArrowDown', '', 'gh'], ['key:Shift+ArrowUp', '', 'g'], ['key:Shift+ArrowUp', '', 'fg'],
    ['key:Home', '', 'a'], ['key:Shift+End', '', 'abcdefgh'], ['key:Control+a', '', 'abcdefgh'], ['c', '', 'c'], ['c', 'Control', ''], ['f', 'Control', 'f'], ['h', 'Control+Shift', 'fgh'],
  ];
  for (const [i, [what, keys, want]] of steps.entries()) {
    if (what.startsWith('key:')) await t.key(what.slice(4)); else { for (const k of keys.split('+').filter(Boolean)) await t.page.keyboard.down(k); await t.click(line(what), '.name'); for (const k of keys.split('+').filter(Boolean)) await t.page.keyboard.up(k); }
    assert.equal((await t.get('pro-list', 'values')).join(''), want, `step ${i + 1}, ${what} ${keys}`);
  }
  const picks = await t.said('choose'); assert.deepEqual(picks[1], { type: 'choose', value: 'c', values: ['a', 'b', 'c'] }); clean();
});

test('Enter and a double click use a line, and manual arrows only walk', async () => {
  await t.put(`<pro-list manual value="a">${lines('abc')}</pro-list>`); await t.focus(line('a'));
  await t.key('ArrowDown'); assert.equal(await t.get('pro-list', 'value'), 'a'); await t.key('Enter'); assert.equal(await t.get('pro-list', 'value'), 'b');
  assert.deepEqual((await t.said('use')).map((u) => u.value), ['b']); await t.double(line('c'), '.name'); assert.deepEqual((await t.said('use')).map((u) => u.value), ['b', 'c']); clean();
});

test('ten thousand items: only what is in view is on the page', async () => {
  const nth = (n) => `pro-line[aria-posinset="${n}"]`;
  await t.put('<div style="height:400px"><pro-list label="Sounds" many order="false"></pro-list></div>');
  await t.run(() => { const l = document.querySelector('pro-list'); l.line = (d) => ({ value: d.value, label: d.label }); l.items = Array.from({ length: 10000 }, (_, i) => ({ value: `v${i}`, label: i === 7000 ? 'Zebra' : `Sound ${i}` })); });
  await t.wait(60); const n = () => t.run(() => document.querySelectorAll('pro-line').length); assert.ok(await n() < 80, String(await n()));
  await t.click(nth(3), '.name'); await t.key('End'); await t.wait(60);
  assert.equal(await t.get('pro-list', 'value'), 'v9999'); assert.equal(await t.run(() => document.activeElement.value), 'v9999'); assert.ok(await n() < 80);
  assert.equal(await attr(nth(10000), 'aria-posinset'), '10000'); assert.equal(await attr(nth(10000), 'aria-setsize'), '10000');
  await t.page.keyboard.type('z'); await t.wait(60); assert.equal(await t.run(() => document.activeElement.label), 'Zebra'); await t.key('ArrowDown', 'Shift+ArrowDown'); assert.deepEqual(await t.get('pro-list', 'values'), ['v7001', 'v7002']);
  const p = await t.at('pro-list'), z = await t.at(nth(7003)); assert.ok(z.t >= p.t && z.b <= p.b + 1); clean();
});

test('a list made anew keeps the focus and what is picked', async () => {
  await t.put(`<pro-list many>${lines('abcd')}</pro-list>`); await t.click(line('b'), '.name'); await t.key('Shift+ArrowDown');
  await t.run((h) => { document.querySelector('pro-list').innerHTML = h; }, lines('xabcd')); await t.wait(60);
  assert.deepEqual(await t.get('pro-list', 'values'), ['b', 'c']); assert.equal(await t.run(() => document.activeElement.value), 'c'); assert.equal(await t.get(line('b'), 'selected'), true); clean();
});

test('an empty list says one thing', async () => {
  const shown = () => t.run(() => ['empty', 'none', 'busy', 'failed'].filter((k) => !document.querySelector('pro-list').shadowRoot.querySelector(`.${k}`).hidden));
  await t.put('<pro-list><span slot="empty">Nothing yet</span><span slot="none">Not found</span><span slot="failed">No</span></pro-list>'); assert.deepEqual(await shown(), ['empty']);
  await t.set('pro-list', { searching: true }); await t.wait(30); assert.deepEqual(await shown(), ['none']);
  await t.set('pro-list', { failed: 'It is gone' }); await t.wait(30); assert.deepEqual(await shown(), ['failed']);
  await t.set('pro-list', { busy: true }); await t.wait(80); assert.deepEqual(await shown(), []); await t.wait(220); assert.deepEqual(await shown(), ['busy']);
  await t.set('pro-list', { busy: false, failed: '' }); await t.run((h) => document.querySelector('pro-list').insertAdjacentHTML('beforeend', h), lines('a')); await t.wait(40); assert.deepEqual(await shown(), []); clean();
});

test('the tools of a line do not move its name, and no grip leaves no gap', async () => {
  await t.put(`<div style="width:260px"><pro-list><pro-line value="a" label="A name that is quite long for it" note="0:04"><pro-button slot="tools" icon="lock" label="Lock"></pro-button></pro-line></pro-list></div>`);
  const was = await t.at(line('a'), '.name'); await t.page.mouse.move(500, 500); await t.wait(200); assert.equal(await seen(line('a'), '.tools'), false); await t.page.mouse.move(was.x, was.y); await t.wait(200); assert.equal(await seen(line('a'), '.tools'), true);
  const now = await t.at(line('a'), '.name'); assert.deepEqual([now.l, now.w], [was.l, was.w]);
  await t.set('pro-list', { order: false, eyes: false }); await t.wait(40); const l = await t.at(line('a')), n = await t.at(line('a'), '.name'); near(n.l - l.l, 8); assert.equal(await seen(line('a'), '.eye'), false); clean();
});

test('Delete takes a line out and goes to the next; asking first when it must', async () => {
  await t.put(`<pro-list many>${lines('abcd', 'removable')}</pro-list>`); await t.run(() => document.querySelector('pro-list').addEventListener('remove', (e) => { if (!window.keep) for (const v of e.detail.values) document.querySelector(`pro-line[value="${v}"]`).remove(); }));
  await t.click(line('b'), '.name'); await t.key('Delete'); await t.wait(60); assert.equal(await t.run(() => document.activeElement.value), 'c'); assert.equal(await t.get('pro-list', 'value'), 'c');
  await t.key('Shift+ArrowDown', 'Delete'); await t.wait(60); assert.equal(await t.run(() => document.activeElement.value), 'a');
  await t.set(line('a'), { confirm: 'Remove line A?' }); await quiet(); await t.key('Delete'); await t.wait(40); assert.deepEqual(await t.said('remove'), []); assert.ok(await t.run(() => document.querySelector('pro-line').shadowRoot.querySelector('pro-ask')));
  await t.key('Escape'); await t.wait(40); assert.equal(await t.run(() => document.querySelector('pro-line').shadowRoot.querySelector('pro-ask')), null); assert.equal(await t.focused(), 'pro-line'); clean();
});

test('heads fold their lines, ⌥ all of them', async () => {
  const at = (n) => `pro-list-head:nth-of-type(${n})`;
  await t.put(`<pro-list><pro-list-head label="One"></pro-list-head>${lines('ab')}<pro-list-head label="Two"></pro-list-head>${lines('cd')}</pro-list>`);
  await t.click(at(1)); await t.wait(30); assert.equal(await seen(line('a')), false); assert.equal(await seen(line('c')), true);
  await t.click(line('c'), '.name'); await t.key('ArrowUp', 'ArrowUp'); assert.equal(await t.run(() => document.activeElement.label), 'One'); await t.key('ArrowRight'); await t.wait(30); assert.equal(await seen(line('a')), true);
  await t.click(at(2), null, { modifiers: ['Alt'] }).catch(() => {}); await t.page.keyboard.down('Alt'); await t.click(at(2)); await t.page.keyboard.up('Alt'); await t.wait(30); assert.equal(await seen(line('a')), await seen(line('c'))); clean();
});

test('F2 names a line, and a star is kept', async () => {
  await t.put(`<pro-list show-names stars>${lines('ab')}</pro-list>`); await t.click(line('a'), '.name'); await t.key('F2'); await t.page.keyboard.type('Kick'); await t.key('Enter'); await t.wait(30);
  assert.equal(await t.get(line('a'), 'label'), 'Kick'); assert.deepEqual(await t.said('change'), [{ type: 'change', from: { label: 'Line a' }, to: { label: 'Kick' }, prop: 'label' }]);
  await t.click(line('a'), '.star'); assert.equal(await t.get(line('a'), 'star'), true); assert.equal((await t.said('change'))[1].prop, 'star'); clean();
});

test('a line that is off says why, and is not picked', async () => {
  await t.put('<pro-list><pro-line value="a" label="A"></pro-line><pro-line value="b" label="B" disabled why="Its file is offline"></pro-line></pro-list>'); await t.click(line('b'), '.name');
  assert.equal(await t.get('pro-list', 'value'), ''); assert.deepEqual(await t.said('refused'), [{ type: 'refused', why: 'Its file is offline' }]); assert.equal(await attr(line('b'), 'aria-description'), 'Its file is offline'); clean();
});

// Lists: order, tree and carrying.
const undoing = () => t.run(() => { window.past = new ui.ProUndoStack(document.querySelector('#at')); });
const values = (sel = 'pro-list') => t.run((s) => [...document.querySelectorAll(`${s} pro-line`)].map((l) => l.value).join(''), sel);
test('three picked lines move together in their order, as one change', async () => {
  await t.put(`<pro-list many>${lines('abcdefg')}</pro-list>`); await undoing(); await t.set('pro-list', { values: ['a', 'c', 'd'] }); await t.wait(30);
  const a = await t.at(line('c'), '.grip'), b = await t.at(line('f')); await t.drag(a, { x: a.x, y: b.b - 6 }, { hold: true }); assert.equal(await seen('pro-list', '.to'), true); await t.page.mouse.up(); await t.wait(60);
  assert.equal(await values(), 'befacdg'); const c = await t.said('change'); assert.equal(c.length, 1); assert.deepEqual(c[0], { type: 'change', from: { arrangement: [...'abcdefg'] }, to: { arrangement: [...'befacdg'] }, prop: 'arrangement' });
  await t.run(() => past.undo()); assert.equal(await values(), 'abcdefg'); await t.run(() => past.redo()); assert.equal(await values(), 'befacdg'); clean();
});

test('no mark is drawn where a line already is, and Escape puts it back', async () => {
  await t.put(`<pro-list>${lines('abcd')}</pro-list>`); const a = await t.at(line('b'), '.grip');
  await t.drag(a, { x: a.x, y: a.y + 14 }, { hold: true }); assert.equal(await seen('pro-list', '.to'), false); await t.page.mouse.move(a.x, a.y + 60); assert.equal(await seen('pro-list', '.to'), true);
  await t.key('Escape'); await t.page.mouse.up(); assert.equal(await values(), 'abcd'); assert.deepEqual(await t.said('change'), []); clean();
});

test('a line moves by keys and by buttons alone', async () => {
  await t.put(`<pro-list moves>${lines('abcd')}</pro-list>`); await t.click(line('a'), '.name'); await t.key('Alt+ArrowDown', 'Alt+ArrowDown'); assert.equal(await values(), 'bcad'); assert.equal(await t.run(() => document.activeElement.value), 'a');
  await t.wait(900); assert.equal((await t.said('change')).length, 1); await t.wait(80); assert.match(await t.run(() => document.querySelector('[aria-live]').textContent), /Line a, 3 of 4/);
  await t.click(line('a'), '.up'); assert.equal(await values(), 'bacd'); await t.click(line('a'), '.down'); assert.equal(await values(), 'bcad'); clean();
});

const TREE = '<pro-list many><pro-line value="d" label="Drums" parent><pro-line value="k" label="Kick"></pro-line><pro-line value="s" label="Snare"></pro-line></pro-line><pro-line value="v" label="Vocals" parent open="false"><pro-line value="l" label="Lead"></pro-line></pro-line><pro-line value="m" label="Master"></pro-line></pro-list>';
const FLAT = '<pro-list many><pro-line value="d" label="Drums" parent></pro-line><pro-line value="k" label="Kick" depth="1"></pro-line><pro-line value="s" label="Snare" depth="1"></pro-line><pro-line value="v" label="Vocals" parent open="false"></pro-line><pro-line value="l" label="Lead" depth="1"></pro-line><pro-line value="m" label="Master"></pro-line></pro-list>';
const where = (v) => t.run((x) => { const { parent, index } = document.querySelector('pro-list').arrangement.find((a) => a.value === x); return `${parent}/${index}`; }, v);
for (const [kind, html] of [['lines in lines', TREE], ['lines with a depth', FLAT]]) {
  test(`a tree of ${kind}: into, before and after, by pointer and keys`, async () => {
    await t.put(html); await undoing(); assert.equal(await attr('pro-list', 'role'), 'tree'); assert.equal(await attr(line('k'), 'aria-level'), '2'); assert.equal(await attr(line('v'), 'aria-expanded'), 'false'); assert.equal(await seen(line('l')), false);
    const drag = async (from, to, part, dx = 0) => { const a = await t.at(line(from), '.grip'), b = await t.at(line(to), '.row'); await t.drag(a, { x: a.x + dx, y: part === 'into' ? b.y : part === 'before' ? b.t + 3 : b.b - 3 }); await t.wait(50); };
    await drag('m', 'd', 'into'); assert.equal(await where('m'), 'd/2'); await t.run(() => past.undo()); assert.equal(await where('m'), 'null/2');
    await drag('m', 's', 'before'); assert.equal(await where('m'), 'd/1'); await t.run(() => past.undo());
    await drag('k', 'v', 'before', -30); assert.equal(await where('k'), 'null/1'); await t.run(() => past.undo()); assert.equal(await where('k'), 'd/0');
    await t.click(line('d'), '.name'); await t.key('ArrowLeft'); await t.wait(30); assert.equal(await seen(line('k')), false); await t.key('ArrowRight'); await t.wait(30); await t.key('ArrowRight'); assert.equal(await t.run(() => document.activeElement.value), 'k'); await t.key('ArrowLeft'); assert.equal(await t.run(() => document.activeElement.value), 'd');
    await t.key('*'); await t.wait(30); assert.equal(await seen(line('l')), true);
    await t.click(line('m'), '.name'); await quiet(); await t.key('Alt+ArrowRight'); await t.wait(40); assert.equal(await where('m'), 'v/1'); await t.key('Alt+ArrowLeft'); await t.wait(40); assert.equal(await where('m'), 'null/2'); clean();
  });
}

test('a closed branch opens under a held line', async () => {
  await t.put(TREE); const a = await t.at(line('m'), '.grip'), b = await t.at(line('v'), '.row'); await t.drag(a, { x: a.x, y: b.y }, { hold: true }); await t.wait(700); assert.equal(await t.get(line('v'), 'open'), true);
  await t.page.mouse.up(); await t.wait(40); assert.equal(await where('m'), 'v/1'); clean();
});

test('two lists give each other lines, in one step of undo', async () => {
  await t.put(`<div style="display:flex"><pro-list id="one" kind="shot" accepts="shot" style="width:200px">${lines('abc')}</pro-list><pro-list id="two" kind="shot" accepts="shot" style="width:200px">${lines('xy')}</pro-list></div>`); await undoing();
  const a = await t.at('#one [value=b]', '.grip'), b = await t.at('#two [value=y]', '.row'); await t.drag(a, { x: b.x, y: b.t + 2 }); await t.wait(60); assert.equal(await values('#one'), 'ac'); assert.equal(await values('#two'), 'xby');
  await t.run(() => past.undo()); assert.equal(await values('#one'), 'abc'); assert.equal(await values('#two'), 'xy'); await t.run(() => past.redo()); assert.equal(await values('#two'), 'xby'); clean();
});

test('a line of one list does not land on another that does not take it', async () => {
  await t.put(`<pro-list id="one">${lines('ab')}</pro-list><pro-list id="two">${lines('xy')}</pro-list>`); const a = await t.at('#one [value=a]', '.grip'), b = await t.at('#two [value=y]', '.row'); await t.drag(a, { x: b.x, y: b.y }); assert.equal(await values('#one'), 'ab'); assert.deepEqual(await t.said('place', 'change'), []); clean();
});

test('a drag down the eyes hides them as one change, and ⌥ leaves one', async () => {
  await t.put(`<pro-list>${lines('abcdef')}</pro-list>`); await undoing(); const a = await t.at(line('a'), '.eye'), e = await t.at(line('e'), '.eye'); await t.drag(a, { x: a.x, y: e.y }); await t.wait(40);
  const shown = () => t.run(() => [...document.querySelectorAll('pro-line')].map((l) => Number(l.shown)).join('')); assert.equal(await shown(), '000001'); let c = await t.said('change'); assert.equal(c.length, 1); assert.equal(c[0].prop, 'shown');
  await t.run(() => past.undo()); assert.equal(await shown(), '111111'); await quiet(); await t.page.keyboard.down('Alt'); await t.click(line('c'), '.eye'); await t.page.keyboard.up('Alt'); assert.equal(await shown(), '001000'); c = await t.said('change'); assert.equal(c.length, 1); assert.equal(c[0].alone, true);
  await quiet(); await t.click(line('a'), '.eye'); c = await t.said('change'); assert.deepEqual(c, [{ type: 'change', from: { shown: false }, to: { shown: true }, prop: 'shown' }]); clean();
});

test('a sorted list refuses an order by hand, and says why', async () => {
  await t.put(`<pro-list sort="name">${lines('abc')}</pro-list>`); assert.equal(await seen(line('a'), '.grip'), false); const a = await t.at(line('a'), '.name'); await t.drag(a, { x: a.x, y: a.y + 60 }); await t.wait(40); assert.equal(await values(), 'abc');
  await t.click(line('a'), '.name'); await t.key('Alt+ArrowDown'); assert.equal(await values(), 'abc'); assert.match((await t.said('refused')).at(-1).why, /Sorted by name/); clean();
});

test('a chosen line is filled with the accent, and all of it is read on that, also what is hidden, off or locked', async () => {
  const all = ['note="0:42" count="12"', 'detail="Second camera"', 'level="-12 dB" state="missing"', 'locked note="3 takes"', 'shown="false" count="3"', 'switch on="false" note="Take it out"', 'disabled note="1:10"'];
  for (const scheme of ['graphite', 'paper']) {
    await t.open({ deviceScaleFactor: 2 }); await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme);
    await t.put(`<div style="width:380px"><pro-list label="Takes" many stars>${all.map((more, i) => `<pro-line value="${i}" label="Take ${i}" icon="video" ${more}></pro-line>`).join('')}</pro-list></div>`);
    await t.set('pro-list', { values: all.map((_, i) => `${i}`) }); await t.page.mouse.move(700, 600); await t.wait(60); const accent = await t.colour('accent');
    for (const [i, more] of all.entries()) {
      const { x, t: top, b } = await t.at(line(i)); for (const c of await t.colours([[x, top + 5], [x, b - 5]])) assert.ok(alike(c, accent, 12), `${scheme}, ${more}: ${c} and not ${accent}`);
      for (const sign of ['.eye', '.star', ...(more.startsWith('locked') ? ['.grip'] : []), ...(i < 4 ? ['.kind'] : [])]) { const is = await contrast(line(i), sign); assert.ok(is >= 4.5, `${scheme}, ${more}, ${sign}: ${is}`); }
    }
    const read = await t.reads('pro-line'); assert.match(read.map((r) => r.text).join(), /0:4212.*Secondcamera.*-12dB.*3takes.*Hidden3.*OffTakeitout.*1:10/); for (const r of read) assert.ok(r.least >= 4.5, `${scheme}: ${JSON.stringify(r)}`);
  }
  clean();
});

for (const [how, widths] of [['a mouse', [170, 220, 260]], ['a finger', [220, 260, 320]]]) test(`a line that is hidden with ${how} says so beside its struck eye, and in a narrow list its long name is cut and not that word, or has all the room where that word has none`, async () => {
  const touch = how === 'a finger' ? await fingers(400) : null, press = async (v) => { const p = await t.at(line(v), '.eye'); if (touch) await touch.tap(p.x, p.y); else { await t.page.mouse.click(p.x, p.y); await t.page.mouse.move(390, 600); } await t.wait(60); };
  for (const w of widths) {
    await t.put(`<div style="width:${w}px"><pro-list label="Takes"><pro-line value="a" label="Interview with the drummer, second camera"></pro-line><pro-line value="b" label="Bass"></pro-line></pro-list></div>`); await t.wait(40);
    const words = async () => (await t.reads('pro-line')).map((r) => r.text); assert.ok((await words()).every((text) => !text.includes('Hidden')), `${w}, both shown`);
    for (const v of 'ab') await press(v); const [long, short] = await words();
    assert.match(long, /^Inter(?!.*camera).*Hidden$/, `${w} wide`); assert.equal(short, 'BassHidden', `${w} wide`);
    for (const v of 'ab') { const word = await t.at(line(v), '.no small'), eye = await t.at(line(v), '.eye'); assert.ok(word.r <= eye.l + 0.6 && eye.l - word.r < 12, `${w} wide, ${v}: the word ends at ${word.r}, the eye begins at ${eye.l}`); near(word.y, eye.y, 2); }
    await press('a'); assert.ok(!(await words())[0].includes('Hidden'), `${w} wide, shown again`);
  }
  // In narrower lists, and beside more: the word stands there whole, or the name is as long as when it is shown.
  const seen = []; for (const w of touch ? [140, 180, 200, 240] : [120, 140, 160, 200]) for (const more of ['', 'note="0:42"', 'icon="video" note="0:42" count="3"', 'state="missing"', 'detail="Second"']) {
    const put = async (shown) => { await t.put(`<div style="width:${w}px"><pro-list label="Takes"><pro-line value="a" label="Interview with the drummer, second camera" ${more} shown="${shown}"></pro-line></pro-list></div>`); await t.wait(30); return (await t.reads('pro-line'))[0].text; };
    const was = await put(true), now = await put(false), says = now.includes('Hidden'); seen.push(says); assert.ok(says ? /^Inter/.test(now) : now === was, `${w} wide, ${more}: ${was}, and hidden ${now}`);
  }
  assert.deepEqual([...new Set(seen)].sort(), [false, true]); clean();
});

test('a line carried onto a timeline tells its lane and time', async () => {
  await t.put(`<pro-list kind="sound">${lines('ab')}</pro-list><pro-timeline length="20" style="height:160px"><pro-lane label="V1"></pro-lane><pro-lane label="A1"></pro-lane></pro-timeline>`);
  const has = await t.run(() => typeof document.querySelector('pro-timeline').accepts === 'string'); if (!has) return; // The timeline takes things once its own package is in.
  await t.set('pro-timeline', { accepts: 'sound' }); await t.wait(40); const a = await t.at(line('a'), '.grip'), b = await t.at('pro-lane:nth-of-type(2)'); await t.drag(a, { x: b.x, y: b.y }); const p = (await t.said('place'))[0]; assert.ok(p.lane && typeof p.time === 'number'); clean();
});

// Tabs and splits.
const TABS = (more = '', at = 'mix') => `<pro-tabs value="${at}" style="height:200px" ${more}><section tab="mix" data-label="Mixer" data-closes>one</section><section tab="fx" data-label="Effects" data-closes>two</section><section tab="cap" data-label="Captions" data-closes data-rename>three</section><section tab="out" data-label="Export" disabled data-why="Nothing to export">four</section></pro-tabs>`;
const tab = (n) => `.tab:nth-child(${n})`;
test('tabs are walked by keys, and their pages are named by them', async () => {
  await t.put(TABS()); assert.deepEqual(await t.run(() => [...document.querySelectorAll('section')].map((s) => [s.getAttribute('role'), s.getAttribute('aria-label'), s.checkVisibility()])), [['tabpanel', 'Mixer', true], ['tabpanel', 'Effects', false], ['tabpanel', 'Captions', false], ['tabpanel', 'Export', false]]);
  await t.click('pro-tabs', tab(1)); await t.key('ArrowRight'); assert.equal(await t.get('pro-tabs', 'value'), 'fx'); await t.key('End'); assert.equal(await t.get('pro-tabs', 'value'), 'fx'); await t.key('Home'); assert.equal(await t.get('pro-tabs', 'value'), 'mix');
  await t.set('pro-tabs', { manual: true }); await t.key('ArrowRight'); assert.equal(await t.get('pro-tabs', 'value'), 'mix'); await t.key('Enter'); assert.equal(await t.get('pro-tabs', 'value'), 'fx'); clean();
});

test('a tab that is on again says no more why it was off, and a row whose hint is gone says none', async () => {
  await t.put(`${TABS()}<pro-row label="Speed" hint="It helps"><pro-button>Go</pro-button></pro-row>`); await t.wait(40);
  const says = () => t.run(() => [document.querySelector('pro-tabs').shadowRoot.querySelector('.tab:nth-child(4)'), document.querySelector('pro-row')].map((el) => [el.getAttribute('aria-disabled'), el.getAttribute('aria-description')]));
  assert.deepEqual(await says(), [['true', 'Nothing to export'], [null, 'It helps']]);
  await t.run(() => document.querySelector('[tab=out]').removeAttribute('disabled')); await t.set('pro-row', { hint: '' }); await t.wait(40); assert.deepEqual(await says(), [['false', null], [null, null]]); clean();
});

test('a press on the chosen tab closes its pane, where it may', async () => {
  await t.put(TABS('none')); await hear('choose'); await t.click('pro-tabs', tab(1)); assert.equal(await t.get('pro-tabs', 'value'), ''); await t.wait(30); assert.equal(await seen('section'), false); assert.equal(await seen('pro-tabs', tab(2)), true); await t.click('pro-tabs', tab(2)); assert.deepEqual((await heard()).map((h) => h.value), ['', 'fx']); clean();
});

test('a tab is closed by Delete and by its ×, and the next has the focus', async () => {
  await t.put(TABS('', 'fx')); await hear('close-tab'); await t.run(() => document.querySelector('pro-tabs').addEventListener('close-tab', (e) => document.querySelector(`[tab=${e.detail.value}]`).remove()));
  await t.click('pro-tabs', tab(2)); await t.key('Delete'); await t.wait(60); assert.equal(await t.get('pro-tabs', 'value'), 'cap'); assert.equal(await t.run(() => document.querySelector('pro-tabs').shadowRoot.activeElement.value), 'cap');
  await t.click('pro-tabs', `${tab(2)} .x`); await t.wait(60); assert.equal(await t.get('pro-tabs', 'value'), 'mix'); assert.deepEqual((await heard()).map((h) => h.value), ['fx', 'cap']); clean();
});

test('at any width a tab is shown whole or not at all, and the chosen one is shown', async () => {
  await t.put(TABS('', 'cap'));
  for (let w = 100; w <= 600; w += 50) {
    await t.run((x) => { document.querySelector('pro-tabs').style.width = `${x}px`; }, w); await t.wait(40);
    const cut = await t.run(() => { const s = document.querySelector('pro-tabs').shadowRoot, b = s.querySelector('.bar').getBoundingClientRect(); return [...s.querySelectorAll('.tab')].filter((x) => { const r = x.getBoundingClientRect(); return !x.classList.contains('cut') && (r.left < b.left - 1.5 || r.right > b.right + 1.5); }).map((x) => x.textContent); });
    assert.deepEqual(cut, [], `${w} px`); assert.equal(await t.run(() => document.querySelector('pro-tabs').shadowRoot.querySelector('[aria-selected=true]').classList.contains('cut')), false, `${w} px`);
  }
  clean();
});

test('tabs are put in order by dragging and ⌥ arrows, and renamed', async () => {
  await t.put(TABS('order')); await undoing(); const order = () => t.run(() => [...document.querySelectorAll('[tab]')].map((s) => s.getAttribute('tab')).join());
  const a = await t.at('pro-tabs', tab(1)), b = await t.at('pro-tabs', tab(2)); await t.drag(a, { x: b.r - 6, y: a.y }); await t.wait(40); assert.equal(await order(), 'fx,mix,cap,out'); let c = await t.said('change'); assert.equal(c.length, 1); assert.deepEqual(c[0].to, { values: ['fx', 'mix', 'cap', 'out'] });
  await t.run(() => past.undo()); assert.equal(await order(), 'mix,fx,cap,out'); await t.click('pro-tabs', tab(1)); await t.key('Alt+ArrowRight'); await t.wait(40); assert.equal(await order(), 'fx,mix,cap,out');
  await hear('rename'); await t.double('pro-tabs', `${tab(3)} .w`); await t.page.keyboard.type('Words'); await t.key('Enter'); await t.wait(30); c = await heard(); assert.equal(c.length, 1); assert.equal(await inside('pro-tabs', `${tab(3)} .w`), 'Words'); clean();
});

test('something held over a tab opens it', async () => {
  await t.put(`<pro-list kind="shot">${lines('ab')}</pro-list>${TABS()}`); const a = await t.at(line('a'), '.grip'), b = await t.at('pro-tabs', tab(2)); await t.drag(a, b, { hold: true }); await t.wait(200); assert.equal(await t.get('pro-tabs', 'value'), 'mix'); await t.wait(450); assert.equal(await t.get('pro-tabs', 'value'), 'fx'); await t.key('Escape'); await t.page.mouse.up(); clean();
});

const SPLIT = (more) => `<div id="w" style="width:600px;height:200px"><pro-split unit="px" size="240" min="100" ${more}><div slot="a">a</div><div slot="b">b</div></pro-split></div>`;
test('a pane is put away by a drag past its half, and comes back at its size', async () => {
  await t.put(SPLIT('folds="a"')); const a = await t.at('pro-split', '.line'); await t.drag(a, { x: 20, y: a.y }); await t.wait(30); assert.equal(await t.get('pro-split', 'folded'), 'a'); assert.deepEqual((await t.said('fold')).at(-1), { type: 'fold', open: false, value: 'a' });
  near((await t.at('pro-split', '.line')).l, 0, 2); await t.key('Enter'); await t.wait(200); assert.equal(await t.get('pro-split', 'folded'), ''); near((await t.at('pro-split', '.line')).l, 240, 2); await t.key('Enter'); assert.equal(await t.get('pro-split', 'folded'), 'a'); await t.double('pro-split', '.line'); assert.equal(await t.get('pro-split', 'folded'), ''); assert.equal(await t.get('pro-split', 'size'), 240); clean();
});

test('a small window does not forget the size that was asked for', async () => {
  await t.put(SPLIT('min-b="150"').replace('size="240"', 'size="400"')); near((await t.at('pro-split', '.line')).l, 400, 2);
  await t.run(() => { document.querySelector('#w').style.width = '300px'; }); await t.wait(60); near((await t.at('pro-split', '.line')).l, 150, 2); await t.run(() => { document.querySelector('#w').style.width = '600px'; }); await t.wait(60); near((await t.at('pro-split', '.line')).l, 400, 2); assert.deepEqual(await t.said('change', 'input'), []); clean();
});

test('the keys of a split are one change, and its line says its size', async () => {
  await t.put(SPLIT('max="400"')); await t.run(() => document.querySelector('pro-split').shadowRoot.querySelector('.line').focus()); await t.key('ArrowRight', 'ArrowRight', 'ArrowRight'); await t.wait(600); assert.equal((await t.said('change')).length, 1); assert.match(await t.run(() => document.querySelector('pro-split').shadowRoot.querySelector('.line').getAttribute('aria-valuetext')), /^\d+ px$/);
  await t.key('End'); assert.equal(await t.get('pro-split', 'size'), 400); await t.key('Home'); assert.equal(await t.get('pro-split', 'size'), 100); clean();
});

test('a line dragged near a snap takes it, and what was kept comes back', async () => {
  await t.put(SPLIT('snaps="320" keep="side"')); const a = await t.at('pro-split', '.line'); await t.drag(a, { x: 315, y: a.y }); assert.equal(await t.get('pro-split', 'size'), 320); await t.put(SPLIT('keep="side"')); near((await t.at('pro-split', '.line')).l, 320, 2); clean();
});

// Panels, rows and pages.
const panels = (...more) => more.map((m, i) => `<pro-panel id="p${i}" heading="Panel ${i}" ${m}><pro-row label="Row"><pro-slider value="4"></pro-slider></pro-row></pro-panel>`).join('');
test('⌥ click on a heading folds all the panels beside it', async () => {
  await t.put(`<div>${panels('', '', '', 'fixed')}</div>`); await t.page.keyboard.down('Alt'); await t.click('#p1', '.fold'); await t.page.keyboard.up('Alt');
  assert.deepEqual(await t.run(() => [...document.querySelectorAll('pro-panel')].map((p) => p.open)), [false, false, false, true]); await t.click('#p1', '.fold'); assert.equal(await t.get('#p1', 'open'), true); assert.equal(await t.get('#p0', 'open'), false); assert.equal(await inside('#p0', '.h', 'ariaLevel') ?? await t.run(() => document.querySelector('#p0').shadowRoot.querySelector('.h').getAttribute('aria-level')), '3'); clean();
});

test('a panel keeps whether it is folded, and does without where nothing can be kept', async () => {
  await t.put(panels('keep="colour"')); await t.click('#p0', '.fold'); await t.page.reload(); await t.page.waitForFunction(() => window.ready); await t.put(panels('keep="colour"')); assert.equal(await t.get('#p0', 'open'), false);
  await t.run(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('no'); } })); await t.put(panels('keep="other"')); await t.click('#p0', '.fold'); assert.equal(await t.get('#p0', 'open'), false); clean();
});

test('the tools and the lamp in a heading do not fold it', async () => {
  await t.put('<pro-panel heading="Colour" switch changed summary="2 on"><pro-button slot="tools" icon="plus" label="Add"></pro-button><p>x</p></pro-panel>'); await hear('reset'); await t.click('pro-button'); await t.click('pro-panel', '.dot'); await t.click('pro-panel', '.lamp');
  assert.equal(await t.get('pro-panel', 'open'), true); assert.deepEqual(await t.said('change'), [{ type: 'change', from: { on: true }, to: { on: false }, prop: 'on' }]); assert.equal((await heard()).length, 1); 
  // What is in it loses its colour and not its contrast.
  assert.ok(await contrast('p') > 4.5); assert.equal(await t.style('pro-panel', '.in', 'opacity'), '1');
  await t.click('pro-panel', '.fold'); await t.wait(30); assert.equal(await inside('pro-panel', '.note'), '2 on'); assert.deepEqual((await t.said('change')).length, 1); clean();
});

test('the headings of panels under each other begin on one line, also of one that does not fold, and stay so when one comes, goes or folds', async () => {
  const panel = (id, name, more = '') => `<pro-panel id="${id}" heading="${name}" ${more}><p>${name}</p></pro-panel>`, starts = () => t.run(() => [...document.querySelectorAll('pro-panel')].map((p) => { const r = document.createRange(); r.selectNodeContents(p.shadowRoot.querySelector('.words')); return Math.round(r.getBoundingClientRect().left * 2) / 2; }));
  const lined = async (n, when) => { await t.wait(40); const all = await starts(); assert.equal(all.length, n); assert.deepEqual(all, all.map(() => all[0]), when); return all[0]; };
  await t.put(`<div id="box" style="width:260px">${panel('a', 'Clip')}${panel('b', 'Words', 'fixed')}${panel('c', 'Colour', 'switch on')}</div>`); const x = await lined(3, 'at first');
  await t.click('#a', '.fold'); assert.equal(await t.get('#a', 'open'), false); near(await lined(3, 'one is folded'), x);
  await t.run(() => document.querySelector('#a').remove()); near(await lined(2, 'the first went'), x); await t.run(() => { document.querySelector('#box').prepend(Object.assign(document.createElement('pro-panel'), { heading: 'Place', fixed: true })); }); near(await lined(3, 'one that does not fold came'), x);
  // Of some that none folds, all begin at the edge, until one comes that does.
  await t.put(`<div id="box" style="width:260px">${panel('a', 'Clip', 'fixed')}${panel('b', 'Words', 'fixed')}</div>`); assert.ok(await lined(2, 'none folds') < x - 6); await t.run(() => { document.querySelector('#box').append(Object.assign(document.createElement('pro-panel'), { heading: 'Colour' })); }); near(await lined(3, 'one that folds came'), x); await t.run(() => document.querySelector('#box').lastElementChild.remove()); assert.ok(await lined(2, 'and went') < x - 6); clean();
});

test('what switches a panel off stands right after its name, and Tab comes to all in it in the order they are seen', async () => {
  for (const more of ['', 'open="false"', 'fixed']) {
    await t.put(`<button id="before">b</button><pro-panel id="p" heading="Colour" switch on changed ${more} style="width:300px"><pro-button slot="tools" id="one" icon="copy" label="Copy"></pro-button><pro-button slot="actions" id="two" icon="more" label="More"></pro-button><p>x</p></pro-panel><button id="after">a</button>`); await t.wait(40);
    const p = await t.at('#p'), lamp = await t.at('#p', '.lamp'), name = await t.at('#p', '.words'); assert.ok(lamp.l >= name.r && lamp.l - name.r < 12, `${more}: ${lamp.l - name.r} behind the name`); for (const id of ['#one', '#two']) assert.ok((await t.at(id)).l >= lamp.r + 60, `${more}, ${id} stands at the end`); const last = await t.at('#two'); assert.ok(p.r - last.r < 12, `${more}: ${p.r - last.r} from the right edge`);
    // All of the head folds what is under it, also between the two.
    if (more !== 'fixed') { const was = await t.get('#p', 'open'); await t.page.mouse.click(lamp.r + 30, lamp.y); assert.equal(await t.get('#p', 'open'), !was, more); await t.page.mouse.click(lamp.r + 30, lamp.y); }
    const at = [], who = [], held = () => t.run(() => { let el = document.activeElement; const { id } = el; while (el.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; const r = el.getBoundingClientRect(); return [id, r.x + r.width / 2, el.ariaLabel]; });
    await t.focus('#before'); await t.key('Tab'); for (let [id, x, name] = await held(); id !== 'after' && at.length < 9; [id, x, name] = await held()) { at.push(x); who.push(name); await t.key('Tab'); }
    assert.equal(at.length, more === 'fixed' ? 4 : 5, more); assert.deepEqual(at, at.toSorted((a, b) => a - b), `${more}: ${who}`); assert.equal(who[more === 'fixed' ? 0 : 1], 'Colour on', more);
  }
  clean();
});

test('a panel that grows narrow puts its labels above, also around a transport that was there before it', async () => {
  await t.put('<pro-transport></pro-transport>'); const narrow = (w) => t.run(async (px) => { const p = document.querySelector('pro-panel'); p.style.width = `${px}px`; for (let i = 0; i < 4; i += 1) await new Promise(requestAnimationFrame); return p.$('.in').classList.contains('narrow'); }, w);
  await t.run(() => { const p = document.createElement('pro-panel'); p.heading = 'Play'; document.querySelector('#at').append(p); p.append(document.querySelector('pro-transport')); });
  assert.equal(await narrow(600), false); assert.equal(await narrow(200), true); assert.equal(await narrow(600), false); clean();
});
test('a floating panel cannot be lost, snaps to an edge and docks at a side', async () => {
  await t.put('<pro-panel floating heading="Scopes" x="300" y="200" w="240" h="160"><p>x</p></pro-panel>'); await hear('dock'); const head = await t.at('pro-panel', '.fold');
  await t.drag(head, { x: head.x + 100, y: head.y - 193 }); await t.wait(30); assert.deepEqual(await t.run(() => { const p = document.querySelector('pro-panel'); return [p.x > 380, p.y]; }), [true, 0]); assert.equal((await t.said('change')).length, 1);
  await t.page.setViewportSize({ width: 460, height: 200 }); await t.wait(80); const r = await t.at('pro-panel'); assert.ok(r.l >= 0 && r.r <= 460 && r.b <= 200, JSON.stringify(r)); await t.page.setViewportSize({ width: 900, height: 700 }); await t.wait(60);
  const h = await t.at('pro-panel', '.fold'); await t.drag(h, { x: 10, y: 300 }); assert.deepEqual(await heard(), [{ type: 'dock', side: 'left' }]);
  await t.run(() => document.querySelector('pro-panel').shadowRoot.querySelector('.fold').focus()); const x = await t.get('pro-panel', 'x'); await t.key('ArrowRight', 'Shift+ArrowRight'); assert.equal(await t.get('pro-panel', 'x'), x + 11); await hear('closed'); await t.key('Escape'); await t.wait(30); assert.equal(await seen('pro-panel'), false); clean();
});

test('the rows of a narrow panel all stand under their labels', async () => {
  await t.put('<div id="w" style="width:220px"><pro-panel heading="A"><pro-row label="Speed"><pro-select value="a"><option value="a">A</option></pro-select></pro-row><pro-row label="A much longer label" hint="It helps"><pro-button>Go</pro-button></pro-row></pro-panel></div>'); await t.wait(60);
  const under = () => t.run(() => [...document.querySelectorAll('pro-row')].map((r) => r.shadowRoot.querySelector('.in').getBoundingClientRect().top >= r.shadowRoot.querySelector('.name').getBoundingClientRect().bottom)); assert.deepEqual(await under(), [true, true]);
  await t.run(() => { document.querySelector('#w').style.width = '320px'; }); await t.wait(60); assert.deepEqual(await under(), [false, false]); await t.click('pro-row', '.label'); assert.equal(await t.focused(), 'pro-select'); clean();
});

test('pages go in and back, with the scroll and the focus where they were', async () => {
  await t.put('<pro-pages style="height:200px"><section page="main" heading="Settings"><div style="height:500px"></div><button data-pro-page="keys" id="go">Keys</button><div style="height:300px"></div></section><section page="keys" heading="Keys"><button id="in">x</button></section></pro-pages>'); await hear('choose');
  const top = () => t.run(() => document.querySelector('pro-pages').shadowRoot.querySelector('.in').scrollTop); await t.run(() => { document.querySelector('pro-pages').shadowRoot.querySelector('.in').scrollTop = 400; }); await t.click('#go'); await t.wait(150);
  assert.equal(await seen('#in'), true); assert.equal(await top(), 0); assert.match(await inside('pro-pages', '.back'), /Settings/); await t.key('Escape'); await t.wait(150); assert.equal(await top(), 400); assert.equal(await t.focused(), 'button#go'); assert.equal(await seen('pro-pages', '.back'), false); assert.deepEqual((await t.said('choose')).map((p) => p.value), ['keys', 'main']); clean();
});

// Small things that tell.
const count = (sel, part) => t.run(([s, p]) => [...document.querySelector(s).shadowRoot.querySelectorAll(p)].filter((x) => x.checkVisibility()).length, [sel, part]);
const label = (sel, part) => t.run(([s, p]) => (p ? document.querySelector(s).shadowRoot.querySelector(p) : document.querySelector(s)).getAttribute('aria-label'), [sel, part]);

test('the ten states have ten shapes, also without a colour', async () => {
  const all = ['off', 'on', 'busy', 'waiting', 'done', 'failed', 'warning', 'unknown', 'live', 'paused'];
  await t.page.emulateMedia({ reducedMotion: 'reduce' }); await t.put(all.map((s) => `<pro-state is="${s}" look="dot" style="filter:grayscale(1);width:8px;overflow:hidden;margin:4px"></pro-state>`).join(''));
  await t.run(() => document.querySelectorAll('pro-state').forEach((s) => s.style.setProperty('--c', 'white')));
  const shots = []; for (let i = 1; i <= all.length; i += 1) shots.push((await t.page.locator(`pro-state:nth-of-type(${i})`).screenshot()).toString('base64')); assert.equal(new Set(shots).size, 10);
  assert.equal(await label('pro-state'), 'Off'); await t.set('pro-state', { is: 'failed', spoken: true }); assert.equal(await label('pro-state'), 'Failed'); clean();
});

test('a badge of nothing is not there, and one of many says how many', async () => {
  await t.put('<pro-badge label="{n} new"></pro-badge>'); assert.equal(await seen('pro-badge', '.n'), false); await t.set('pro-badge', { count: 120 });
  assert.equal(await inside('pro-badge', '.n'), '99+'); assert.equal(await label('pro-badge', '.n'), '120 new'); await t.set('pro-badge', { count: 0, zero: true }); assert.equal(await inside('pro-badge', '.n'), '0'); clean();
});

test('a key cap shows the keys of this machine, and lights while one is down', async () => {
  await t.put('<pro-keycap keys="mod+shift+d" lights apart></pro-keycap><pro-keycap keys="b" lights></pro-keycap>'); const mac = await t.run(() => /Mac/.test(navigator.platform));
  assert.equal(await label('pro-keycap', '.all'), mac ? 'Command Shift D' : 'Control Shift D'); assert.equal(await count('pro-keycap', 'kbd'), 3);
  const lit = () => t.run(() => document.querySelector('pro-keycap:last-child').shadowRoot.querySelectorAll('.lit').length); assert.equal(await lit(), 0); await t.page.keyboard.down('b'); assert.equal(await lit(), 1); await t.page.keyboard.up('b'); assert.equal(await lit(), 0); clean();
});

test('an empty place is one line where it is low, and a thing made by code looks the same', async () => {
  await t.put('<div style="height:100px;width:420px"><pro-empty kind="gone" heading="The file is not here">It was on the drive Tour.<pro-button slot="action">Find it…</pro-button></pro-empty></div>'); await t.wait(50);
  const tops = () => t.run(() => { const e = document.querySelector('pro-empty'), y = (x) => { const r = x.getBoundingClientRect(); return r.y + r.height / 2; }; return [y(e.shadowRoot.querySelector('.h')), y(e.shadowRoot.querySelector('.t')), y(e.querySelector('pro-button'))]; });
  await t.run(() => { document.querySelector('#at > div').style.height = '60px'; }); await t.wait(50); const [a, b, c] = await tops(); near(a, b, 2); near(a, c, 2);
  await t.run(() => { document.querySelector('#at > div').style.height = '200px'; }); await t.wait(50); const [d, e] = await tops(); assert.ok(e > d + 10);
  await t.put('<div style="height:40px;width:150px"><pro-empty icon="search" heading="No sounds yet">Drop a file here, or choose one.</pro-empty></div>'); await t.wait(50); assert.equal(await seen('pro-empty', '.t'), false); assert.equal(await t.run(() => { const h = document.querySelector('pro-empty').shadowRoot.querySelector('.h'); return h.scrollWidth <= h.clientWidth; }), true);
  await t.set('pro-empty', { kind: 'offer' }); assert.equal(await t.style('pro-empty', '', 'borderTopStyle'), 'dashed'); clean();
});

test('numbers of different length line up at their point', async () => {
  await t.put(`<div style="width:240px">${['0.5', '12.25', '3', '128.125'].map((v) => `<pro-value flat label="A" value="${v}" unit="ms"></pro-value>`).join('')}</div>`); await t.wait(30);
  const at = await t.run(() => [...document.querySelectorAll('pro-value')].map((v) => v.shadowRoot.querySelector('.w').getBoundingClientRect().right)); for (const x of at) near(x, at[0]); clean();
});

test('a press copies a number that can be copied', async () => {
  await t.context.grantPermissions(['clipboard-read', 'clipboard-write']); await t.put('<pro-value copy label="Tempo" value="96.2" unit="BPM"></pro-value><pro-value label="Read" value="1"></pro-value>'); await t.click('pro-value'); await t.wait(50);
  assert.equal(await t.run(() => navigator.clipboard.readText()), '96.2 BPM'); assert.equal(await t.run(() => document.querySelector('pro-value:last-child').shadowRoot.querySelector('button')), null); clean();
});

// Meters.
const peak = (sel = 'pro-meter') => t.run((s) => { const m = document.querySelector(s).shadowRoot, b = m.querySelector('.bar').getBoundingClientRect(), p = m.querySelector('.peak').getBoundingClientRect(); return b.bottom - p.bottom; }, sel);
test('the peak of a level that is set once holds two seconds and falls', async () => {
  await t.put('<pro-meter label="Voice" readout hold="400"></pro-meter>'); await t.run(() => document.querySelector('pro-meter').set({ level: -6 })); await t.wait(80); const up = await peak(); assert.ok(up > 60); await t.run(() => document.querySelector('pro-meter').set({ level: -Infinity }));
  await t.wait(200); near(await peak(), up, 1); await t.wait(900); assert.ok(await peak() < up - 10); assert.equal((await inside('pro-meter', '.read')).trim(), '−6.0'); clean();
});

test('0 dB lights the lamp once, and Enter clears it', async () => {
  await t.put('<pro-meter label="Voice"></pro-meter>'); await hear('over', 'clear'); const lit = () => t.run(() => document.querySelector('pro-meter').shadowRoot.querySelector('.over').matches('.lit'));
  await t.set('pro-meter', { level: -1 }); assert.equal(await lit(), false); await t.set('pro-meter', { level: 0 }); await t.set('pro-meter', { level: 1 }); await t.set('pro-meter', { level: -20 }); assert.equal(await lit(), true);
  await t.key('Tab'); assert.equal(await t.focused(), 'pro-meter'); await t.key('Enter'); assert.equal(await lit(), false); assert.deepEqual((await heard()).map((h) => h.type), ['over', 'clear']); clean();
});

test('a meter is told in words, twice a second at most', async () => {
  await t.put('<pro-meter label="Voice"></pro-meter>'); const says = () => t.run(() => document.querySelector('pro-meter').shadowRoot.querySelector('[role=meter]').getAttribute('aria-valuetext')); assert.equal(await says(), 'silent');
  const told = await t.run(() => new Promise((done) => { const m = document.querySelector('pro-meter'), seen = []; new MutationObserver(() => seen.push(1)).observe(m.shadowRoot.querySelector('[role=meter]'), { attributes: true, attributeFilter: ['aria-valuetext'] }); let n = 0; const f = () => { m.set({ level: -30 + (n % 20) }); n += 1; if (n < 60) requestAnimationFrame(f); else setTimeout(() => done(seen.length), 0); }; f(); })); assert.ok(told <= 3, String(told));
  await t.set('pro-meter', { level: -32 }); await t.wait(1200); assert.equal(await says(), 'quiet, −32 dB'); clean();
});

test('48 meters that are set each frame cost under 4 ms', async () => {
  await t.put(Array.from({ length: 48 }, () => '<pro-meter right="-60" rms="-60" right-rms="-60"></pro-meter>').join(''));
  const ms = await t.run(() => new Promise((done) => { const all = [...document.querySelectorAll('pro-meter')]; let n = 0, spent = 0; const f = () => { const a = performance.now(); for (const m of all) { m.set({ level: -40 + Math.random() * 38, rms: -45, right: -40 + Math.random() * 38, rightRms: -44 }); m.tick(performance.now(), 16); } spent += performance.now() - a; n += 1; if (n < 60) requestAnimationFrame(f); else done(spent / n); }; f(); })); assert.ok(ms < 4, `${ms} ms`); clean();
});

test('its colours come in steps, the reduction hangs, and it takes the scale of its fader', async () => {
  await t.put('<pro-meter id="a" level="6" size="10"></pro-meter><pro-meter id="r" from="top" reduction="-10"></pro-meter><pro-fader label="Voice" value="0"><pro-meter id="f" slot="meter" marks="0" level="0" hold="99999"></pro-meter></pro-fader>'); await t.wait(80);
  const b = await t.at('#a', '.bar'), shot = await t.page.screenshot(); const colours = await t.run(async ([src, x, top, h]) => { const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return new Set(Array.from({ length: Math.floor(h) - 8 }, (_, y) => c.getImageData(x, top + 4 + y, 1, 1).data.join())).size; }, [shot.toString('base64'), b.x, b.t, b.h]); assert.ok(colours <= 6, `${colours} colours`);
  const off = await t.run(() => document.querySelector('#r').shadowRoot.querySelector('.off').getBoundingClientRect().toJSON()), bar = await t.at('#r', '.bar'); assert.ok(off.top > bar.t + 20); near(off.bottom, bar.b, 1);
  const range = await t.run(() => { const f = document.querySelector('pro-fader'), m = document.querySelector('#f').range; return [m.min === f.min, m.max === f.max, m.taper === f.taper]; }); assert.deepEqual(range, [true, true, true]); clean();
});

// Jobs.
test('a job is told by its bar: no Cancel, no length, never back', async () => {
  await t.put('<pro-progress label="Export" stop="" value="40"></pro-progress>'); assert.equal(await seen('pro-progress', 'button'), false); const now = () => t.run(() => document.querySelector('pro-progress').shadowRoot.querySelector('[role=progressbar]').getAttribute('aria-valuenow'));
  await t.set('pro-progress', { value: 30 }); assert.equal(await now(), '40'); await t.set('pro-progress', { value: 99.7 }); assert.equal(await now(), '99'); await t.set('pro-progress', { value: null }); assert.equal(await now(), null); await t.set('pro-progress', { state: 'done' }); assert.equal(await now(), '100'); clean();
});

test('a job that failed says why, and can be tried again', async () => {
  await t.put('<pro-progress label="Export" value="40"><pro-button slot="action" id="again">Try again</pro-button></pro-progress>'); await t.set('pro-progress', { state: 'failed', why: 'The disk is full' }); assert.equal(await inside('pro-progress', '.note'), 'The disk is full'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-button#again'); clean();
});

test('a run is told three times', async () => {
  await t.put('<pro-progress label="Export" value="0" state="waiting"></pro-progress>'); await t.run(() => { window.told = []; const seen = new Set(); const look = () => { for (const n of document.querySelectorAll('[aria-live]')) if (n.textContent && !seen.has(n.textContent)) { seen.add(n.textContent); window.told.push(n.textContent); } }; setInterval(look, 10); });
  await t.set('pro-progress', { state: 'running' }); for (let v = 5; v <= 100; v += 5) { await t.set('pro-progress', { value: v }); await t.wait(15); } await t.wait(200); await t.set('pro-progress', { state: 'done' }); await t.wait(200); assert.deepEqual(await t.run(() => window.told), ['Export, started', 'Export, half way', 'Export, Done']); clean();
});

test('three jobs are one ring; the failed one is first, and what went well leaves', async () => {
  await t.put('<pro-jobs linger="600"><pro-progress label="A" value="50"></pro-progress><pro-progress label="B" value="100" state="done"></pro-progress><pro-progress label="C" value="10" state="failed" why="No room"></pro-progress></pro-jobs>'); await hear('stop', 'remove');
  assert.equal(await inside('pro-jobs', '.n'), '3'); assert.match(await label('pro-jobs', '.button'), /3, 75% done, 1 failed/); assert.equal(await seen('pro-jobs', '.bad'), true); await t.click('pro-jobs', '.button'); await t.wait(80);
  const order = () => t.run(() => [...document.querySelectorAll('pro-progress')].filter((p) => p.checkVisibility()).sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y).map((p) => p.label)); assert.deepEqual(await order(), ['C', 'A', 'B']);
  const b = await t.at('pro-progress[label=B]'); await t.page.mouse.move(b.x, b.y); await t.wait(1300); assert.deepEqual(await order(), ['C', 'A', 'B']); await t.page.mouse.move(5, 600); await t.wait(1300); assert.deepEqual(await order(), ['C', 'A']); await t.key('Escape'); await t.wait(50); assert.equal(await inside('pro-jobs', '.n'), '2'); clean();
});

// What the app has to say.
const say = (text, how) => t.run(([w, h]) => { document.querySelector('pro-toasts').say(w, h); }, [text, how]);
const toasts = () => t.run(() => [...document.querySelectorAll('pro-notice')].map((n) => n.firstChild.textContent + (n.count > 1 ? ` ×${n.count}` : '')));

test('a message goes after four seconds, not from under the pointer, and an error stays', async () => {
  await t.put('<pro-toasts></pro-toasts>'); await say('Saved'); await say('Broken', { kind: 'error' }); await t.wait(3400); assert.deepEqual(await toasts(), ['Saved', 'Broken']); const p = await t.at('pro-notice'); await t.page.mouse.move(p.x, p.y); await t.wait(1200); assert.deepEqual(await toasts(), ['Saved', 'Broken']);
  await t.page.mouse.move(5, 5); await t.wait(900); assert.deepEqual(await toasts(), ['Broken']); await t.page.mouse.move(p.x, p.y); await t.click('pro-notice', '.close'); assert.deepEqual(await toasts(), []); assert.equal(await seen('pro-toasts', '.stack'), false); clean();
});

test('the same words are one message, and five are folded', async () => {
  await t.put('<pro-toasts></pro-toasts>'); await say('Saved'); await say('Saved'); assert.deepEqual(await toasts(), ['Saved ×2']); await say('5%', { id: 'e' }); await say('10%', { id: 'e' }); assert.deepEqual(await toasts(), ['Saved ×2', '10% ×2']);
  for (const w of ['A', 'B', 'C']) await say(w); assert.equal(await inside('pro-toasts', '.more'), '5 messages. The last: C'); assert.equal(await seen('pro-notice'), false); await t.click('pro-toasts', '.more'); await t.wait(150); assert.equal(await seen('pro-notice'), true);
  const s = await t.at('pro-toasts', '.stack'); assert.ok(s.b <= 700 - 11 && s.t > 300, JSON.stringify(s)); clean();
});

test('Undo in a message undoes once, and it leaves when that step is undone elsewhere', async () => {
  await t.put('<pro-toasts></pro-toasts>'); await t.run(() => { const h = window.h = new window.ui.ProUndoStack(); window.v = 0; const add = () => { const from = window.v; window.v += 1; h.push({ label: 'Add', undo: () => { window.v = from; }, redo: () => { window.v = from + 1; } }); }; window.add = add; add(); add(); document.querySelector('pro-toasts').say('Added', { history: h }); });
  await t.click('pro-notice pro-button'); assert.equal(await t.run(() => window.v), 1); assert.deepEqual(await toasts(), []); await t.run(() => { window.add(); document.querySelector('pro-toasts').say('Added', { history: window.h }); }); assert.deepEqual(await toasts(), ['Added']); await t.run(() => window.h.undo()); assert.deepEqual(await toasts(), []); assert.equal(await t.run(() => window.v), 1); clean();
});

test('closing messages by key hands the focus on, and at the end back', async () => {
  await t.put('<button id="work">work</button><pro-toasts></pro-toasts>'); await t.focus('#work'); await say('A'); await say('B'); assert.equal(await t.focused(), 'button#work'); await t.key('F6'); assert.equal(await t.run(() => document.activeElement.textContent), 'B'); await t.key('Escape'); assert.equal(await t.run(() => document.activeElement.textContent), 'A'); await t.key('Escape'); assert.equal(await t.focused(), 'button#work'); clean();
});

test('a message is told once, and an error in its own place', async () => {
  await t.put('<pro-toasts></pro-toasts>'); await t.run(() => { window.told = []; document.querySelector('pro-toasts').shadowRoot.querySelectorAll('.live').forEach((n) => new MutationObserver(() => n.textContent && window.told.push([n.getAttribute('role'), n.textContent])).observe(n, { childList: true, characterData: true, subtree: true })); });
  await say('Saved'); await t.wait(80); await say('No room', { kind: 'error', heading: 'Not saved' }); await t.wait(80); assert.deepEqual(await t.run(() => window.told), [['status', 'Saved'], ['alert', 'Not saved No room']]); clean();
});

test('messages stand clear of the control that is worked on', async () => {
  await t.put('<button id="foot" style="position:fixed;left:400px;bottom:6px;width:100px;height:30px">x</button><pro-toasts></pro-toasts>'); await t.focus('#foot'); await say('Saved'); await t.wait(200); const [a, b] = [await t.at('pro-notice'), await t.at('#foot')]; assert.ok(a.b <= b.t, `${a.b} ${b.t}`); clean();
});

test('a notice is an alert only when it is an error that came later', async () => {
  await t.put('<pro-notice kind="warning">Two clips are missing</pro-notice><pro-notice id="e" kind="error" removable>It broke</pro-notice><pro-notice id="q" kind="error" quiet>Quiet</pro-notice>'); assert.deepEqual([await attr('pro-notice', 'role'), await attr('#e', 'role'), await attr('#q', 'role')], ['status', 'alert', null]);
  await t.click('#e', '.close'); assert.equal(await seen('#e'), false); await t.put('<button id="b">b</button><pro-notice anchor="#b">Nothing is chosen</pro-notice>'); assert.equal(await attr('#b', 'aria-describedby'), await attr('pro-notice', 'id')); const [n, b] = [await t.at('pro-notice'), await t.at('#b')]; near(n.t, b.b + 4, 1); clean();
});

// Dialogs.
const dialog = (more = '', inner = '<input id="i" value="x">') => `<button id="o">o</button><button id="p">p</button><pro-dialog heading="Export" ${more}>${inner}<pro-button slot="foot" id="no" data-pro-close="no">Cancel</pro-button><pro-button slot="foot" id="yes" kind="first" data-pro-close="yes">Export</pro-button></pro-dialog>`;
const show = (sel = 'pro-dialog') => t.run((s) => document.querySelector(s).show(), sel);
const open = (sel = 'pro-dialog') => t.get(sel, 'open');

test('a dialog closes by a press outside that also began there', async () => {
  await t.put(dialog()); await hear('beforeclose', 'closed'); await t.focus('#o'); await show(); await t.wait(200); assert.equal(await t.focused(), 'input#i'); const i = await t.at('#i');
  await t.drag(i, { x: 20, y: 600 }); assert.equal(await open(), true); await t.page.mouse.click(20, 600); assert.equal(await open(), false); assert.deepEqual((await heard()).map((h) => [h.type, h.how, h.value]), [['beforeclose', 'outside', null], ['closed', 'outside', null]]); assert.equal(await t.focused(), 'button#o'); clean();
});

test('what was changed is not lost by a press outside', async () => {
  await t.put(dialog()); await show(); await t.wait(200); await t.page.keyboard.type('abc'); await t.page.mouse.click(20, 600); assert.equal(await open(), true); assert.equal(await t.focused(), 'input#i'); assert.equal(await t.get('#i', 'value'), 'abc'); await t.click('#yes'); assert.equal(await open(), false); await show(); assert.equal(await t.get('#i', 'value'), 'abc'); clean();
});

test('Tab stays inside a dialog, and the focus comes back, also past an opener that is gone', async () => {
  await t.put(dialog()); await t.focus('#o'); await show(); await t.wait(200); const went = []; for (let i = 0; i < 8; i += 1) { await t.key('Tab'); went.push(await t.focused()); } assert.ok(went.every((w) => !/#o|#p/.test(w)), went.join()); assert.ok(went.includes('pro-button#yes'));
  await t.run(() => document.querySelector('#o').remove()); await t.key('Escape'); await t.wait(30); assert.equal(await open(), false); assert.equal(await t.focused(), 'button#p'); clean();
});

test('what opened a dialog and went gives the focus to what came after it, near before far, and at the end of the page to what came before it', async () => {
  const page = `<button id="a">a</button><section id="s"><ul><li><button id="b">b</button></li><li id="l"><pro-button id="c">c</pro-button></li><li id="m"><button id="d" disabled>d</button></li></ul></section><p><button id="e">e</button></p>`;
  for (const [gone, to] of [['#l', 'button#e'], ['#s', 'button#e'], ['#l, p', 'button#b'], ['#s, p', 'button#a']]) {
    await t.put(page + dialog().replace(/<button id="[op]"[^]*?<\/button>/g, '')); await t.focus('#c'); await show(); await t.wait(30);
    await t.run((sel) => document.querySelectorAll(sel).forEach((n) => n.remove()), gone); await t.key('Escape'); await t.wait(30); assert.deepEqual([await open(), await t.focused()], [false, to], gone);
  }
  await t.put(page + dialog()); await t.focus('#c'); await show(); await t.wait(30); await t.key('Escape'); await t.wait(30); assert.equal(await t.focused(), 'pro-button#c'); clean();
});
test('a dialog opens over a page of many things without asking each of them what takes a key', async () => {
  await t.put(`<div>${'<button>x</button>'.repeat(3000)}</div><button id="q">q</button>${dialog()}`); await t.focus('#q');
  await t.run(() => { window.asked = 0; const own = Element.prototype.checkVisibility; Element.prototype.checkVisibility = function (...how) { window.asked += 1; return own.apply(this, how); }; }); await show(); await t.wait(30); assert.equal(await open(), true);
  const asked = await t.run(() => { const n = window.asked; window.asked = 0; return n; }); assert.ok(asked < 300, `${asked} were asked`); await t.key('Escape'); await t.wait(30); assert.equal(await t.focused(), 'button#q'); assert.ok(await t.run(() => window.asked) < 300); clean();
});

test('a dialog that opened while nothing had the focus gives it to nothing, so that no second Enter presses a stranger', async () => {
  await t.put(dialog()); await t.run(() => document.activeElement?.blur()); await show(); await t.wait(60); assert.notEqual(await t.focused(), 'body'); await t.key('Escape'); await t.wait(60); assert.equal(await open(), false); assert.equal(await t.focused(), 'body'); clean();
});

test('a dialog opens with a name chosen, to be written over, and with words of several lines gone on with', async () => {
  const at = () => t.run(() => { const f = document.activeElement.shadowRoot.activeElement; return [f.selectionStart, f.selectionEnd]; });
  for (const [lines, chosen] of [[1, [0, 9]], [3, [9, 9]]]) { await t.put(`<pro-dialog id="d" heading="Title"><pro-text id="x" lines="${lines}" value="First cut"></pro-text></pro-dialog>`); await t.run(() => document.querySelector('#d').show()); await t.wait(20); assert.deepEqual(await at(), chosen); }
});
test('a dialog that grows as it is written in keeps its head where it was, and goes up only once its foot is at the end of the window', async () => {
  await t.put('<pro-dialog id="d" heading="Title"><pro-text id="x" lines="2" most="80" value="One"></pro-text><pro-button slot="foot">Done</pro-button></pro-dialog>'); await t.run(() => document.querySelector('#d').show()); await t.wait(20);
  const box = () => t.run(() => { const r = document.querySelector('#d').shadowRoot.querySelector('dialog').getBoundingClientRect(); return [r.top, innerHeight - r.bottom]; }), [top, under] = await box(); near(top, under, 1);
  for (let i = 0; i < 5; i += 1) await t.key('Enter'); await t.wait(20); near((await box())[0], top, .5); assert.ok((await box())[1] < under - 40);
  for (let i = 0; i < 60; i += 1) await t.key('Enter'); await t.wait(20); near((await box())[0], 16, .5); near((await box())[1], 16, .5);
  await t.run(() => { document.querySelector('#d').close(); document.querySelector('#x').value = 'One'; document.querySelector('#d').show(); }); await t.wait(20); near((await box())[0], top, .5); clean();
});
test('a dialog that shows more or less by a press in it keeps its head where it was, and what is pressed stays under the pointer', async () => {
  await t.put('<pro-dialog id="d" heading="Title"><button id="m">More</button><div id="x" hidden style="height:120px"></div></pro-dialog>'); await t.run(() => { document.querySelector('#m').onclick = () => { document.querySelector('#x').hidden = !document.querySelector('#x').hidden; }; document.querySelector('#d').show(); }); await t.wait(200);
  const at = () => t.run(() => [document.querySelector('#d').shadowRoot.querySelector('dialog').getBoundingClientRect(), document.querySelector('#m').getBoundingClientRect()].map((r) => [r.top, r.height])), was = await at();
  await t.click('#m'); await t.wait(20); const more = await at(); near(more[0][0], was[0][0], .5); near(more[1][0], was[1][0], .5); assert.ok(more[0][1] > was[0][1] + 100);
  await t.key('Enter'); await t.wait(20); near((await at())[0][0], was[0][0], .5); near((await at())[0][1], was[0][1], .5); clean();
});
test('Tab in a dialog comes round to a button that stands in a job at its top', async () => {
  await t.put('<pro-dialog id="d" heading="A copy" hides-close><pro-progress label="Copying" value="40" stop=""><pro-button slot="action" id="stop">Cancel</pro-button></pro-progress><button id="more">More</button><pro-button slot="foot" id="done">Done</pro-button></pro-dialog>');
  await t.set('#d', { open: true }); await t.wait(200); await t.focus('#done'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-button#stop'); await t.key('Shift+Tab'); assert.equal(await t.focused(), 'pro-button#done'); clean();
});
test('Tab shows the whole of what it leads to in a dialog, and a letter written at its end moves nothing in it', async () => {
  const tall = '<div style="height:400px"></div>'; await t.put(`<pro-dialog id="d" heading="Title"><pro-text id="a" value="One"></pro-text>${tall}<pro-text id="b" lines="12" value="Two"></pro-text><pro-text id="c" lines="4" most="12" value="${'Three\n'.repeat(12)}"></pro-text></pro-dialog>`); await t.run(() => document.querySelector('#d').show()); await t.wait(20);
  const whole = (id) => t.run((i) => { const r = document.querySelector(i).getBoundingClientRect(), b = document.querySelector('#d').shadowRoot.querySelector('.body').getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= b.bottom + 1; }, id), at = () => t.run(() => document.querySelector('#d').shadowRoot.querySelector('.body').scrollTop);
  assert.equal(await whole('#b'), false); await t.key('Tab'); assert.equal(await t.focused(), 'pro-text#b'); assert.equal(await whole('#b'), true); await t.key('Tab'); assert.equal(await whole('#c'), true);
  await t.run(() => { document.querySelector('#d').shadowRoot.querySelector('.body').scrollTop = 1e6; }); const was = await at(); await t.page.keyboard.type('a'); await t.wait(20); assert.ok(was > 0); assert.equal(await at(), was); await t.key('Shift+Tab', 'Shift+Tab'); assert.equal(await whole('#a'), true); clean();
});
test('Escape closes the list, then the typing, then the dialog, and only the top one', async () => {
  await t.put(dialog('id="d"', '<pro-select value="a"><option value="a">A</option><option value="b">B</option></pro-select>') + '<pro-dialog id="e" heading="Two"><input id="j"></pro-dialog>'); await show('#d'); await t.wait(200); await t.click('pro-select'); await t.wait(60); await t.key('Escape'); assert.equal(await open('#d'), true);
  await show('#e'); await t.wait(200); await t.page.keyboard.type('a'); await t.key('Escape'); assert.equal(await t.get('#j', 'value'), ''); assert.equal(await open('#e'), true); await t.key('Escape'); assert.equal(await open('#e'), false); assert.equal(await open('#d'), true); await t.key('Escape'); assert.equal(await open('#d'), false); clean();
});

test('ask() answers true or false, and Enter is the safe one where it destroys', async () => {
  await t.put(''); const ask = (how, keys) => t.run((h) => { window.answer = 'none'; window.ui.ProDialog.ask(h).then((a) => { window.answer = a; }); }, how).then(() => t.wait(200)).then(() => t.key(...keys)).then(() => t.wait(60)).then(() => t.run(() => window.answer));
  assert.equal(await ask({ heading: 'Delete?', yes: 'Delete', danger: true }, ['Enter']), false); assert.equal(await ask({ heading: 'Delete?', yes: 'Delete', danger: true }, ['Tab', 'Enter']), true); assert.equal(await ask({ heading: 'Go on?' }, ['Enter']), true); assert.equal(await ask({ heading: 'Go on?' }, ['Escape']), false); assert.equal(await t.run(() => document.querySelectorAll('pro-dialog').length), 0); clean();
});

test('a busy dialog does not close, and one that is refused stays', async () => {
  await t.put(dialog()); await show(); await t.wait(200); await t.set('pro-dialog', { busy: true }); await t.key('Escape'); await t.click('#yes'); assert.equal(await open(), true); await t.set('pro-dialog', { busy: false }); await t.run(() => document.querySelector('pro-dialog').addEventListener('beforeclose', (e) => { if (e.detail.value === 'yes') e.preventDefault(); })); await t.click('#yes'); assert.equal(await open(), true); await t.click('#no'); assert.equal(await open(), false); clean();
});

test('a side leaves the work beside it at hand', async () => {
  await t.put('<button id="o" style="position:absolute;left:10px;top:10px">o</button><pro-dialog kind="side" heading="Comments"><p>x</p></pro-dialog>'); await show(); await t.wait(250); await t.run(() => document.querySelector('#o').addEventListener('click', () => { window.pressed = true; })); await t.click('#o'); assert.equal(await t.run(() => window.pressed), true); assert.equal(await open(), true); clean();
});

const popover = '<button id="b">Quantise</button><pro-popover for="b" heading="Quantise"><input id="i" value="80"><input id="j"></pro-popover><button id="after">after</button>';
test('a popover opens by its control, and Tab goes through it and out', async () => {
  await t.put(popover); await hear('closed'); assert.equal(await attr('#b', 'aria-expanded'), 'false'); await t.focus('#b'); await t.key('Enter'); await t.wait(60); assert.equal(await t.focused(), 'input#i'); assert.equal(await attr('#b', 'aria-expanded'), 'true'); assert.equal(await t.run(() => getSelection().toString()), '80');
  await t.key('Tab'); assert.equal(await t.focused(), 'input#j'); await t.key('Tab'); assert.equal(await t.focused(), 'button#after'); assert.equal(await open('pro-popover'), false); assert.equal(await attr('#b', 'aria-expanded'), 'false'); await t.click('#b'); await t.key('Escape'); assert.equal(await t.focused(), 'button#b'); assert.equal((await heard()).length, 2); clean();
});

test('a popover goes with its control in a scroller', async () => {
  await t.put(`<div id="s" style="height:300px;overflow:auto"><div style="height:200px"></div>${popover}<div style="height:600px"></div></div>`); await t.click('#b'); await t.wait(80); const gap = () => t.run(() => document.querySelector('#i').getBoundingClientRect().top - document.querySelector('#b').getBoundingClientRect().bottom); const was = await gap(); await t.run(() => { document.querySelector('#s').scrollTop = 60; }); await t.wait(100); near(await gap(), was, 1); clean();
});

test('a pinned popover stays, and is dragged by its head', async () => {
  await t.put(popover.replace('heading', 'pin heading')); await t.click('#b'); await t.wait(80); await t.click('pro-popover', '.pin'); await t.page.mouse.click(700, 600); assert.equal(await open('pro-popover'), true); const a = await t.at('#i'), h = await t.at('pro-popover', '.head'); await t.drag({ x: h.l + 30, y: h.y }, { x: h.l + 130, y: h.y + 50 }); const b = await t.at('#i'); near(b.x - a.x, 100, 6); near(b.y - a.y, 50, 6); await t.click('#b'); assert.equal(await open('pro-popover'), false); clean();
});

test('a question in the place of the button does nothing by itself', async () => {
  await t.put('<pro-ask text="Delete 3 takes?" danger><button id="del">Delete…</button></pro-ask>'); await hear('answer'); await t.run(() => document.querySelector('#at').addEventListener('click', (e) => { if (e.target.id === 'del') window.gone = true; })); const h = await t.at('#del');
  await t.click('#del'); assert.equal(await t.run(() => window.gone), undefined); assert.equal(await inside('pro-ask', '.t'), 'Delete 3 takes?'); assert.ok((await t.at('pro-ask')).h <= h.h + 6); await t.key('Enter'); assert.deepEqual(await heard(), [{ type: 'answer', yes: false }]); assert.equal(await t.focused(), 'button#del');
  await t.key('Enter', 'ArrowRight', 'Enter'); assert.deepEqual((await heard()).at(-1), { type: 'answer', yes: true }); await t.click('#del'); await t.key('Escape'); assert.equal((await heard()).at(-1).yes, false); clean();
});

// Bars.
const bar = '<div id="w" style="width:900px"><pro-bar label="Tools"><pro-button slot="start" icon="undo">Undo</pro-button><pro-button slot="start" icon="redo">Redo</pro-button><pro-button id="snap" icon="magnet" toggle gives="2">Snap</pro-button><pro-button id="cut" icon="cut" gives="1">Split</pro-button><input id="f" style="width:60px" gives="never"><pro-button slot="end" gives="never">Export</pro-button></pro-bar></div>';
const width = (w) => t.run(async (n) => { document.querySelector('#w').style.width = `${n}px`; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, w);
test('at every width nothing in a bar is cut or lies over another', async () => {
  await t.page.setViewportSize({ width: 1240, height: 400 }); await t.put(bar);
  const look = () => t.run(() => { const b = document.querySelector('pro-bar'), box = b.getBoundingClientRect(), more = b.shadowRoot.querySelector('.more'), all = [...b.children, more].filter((c) => c.checkVisibility()).map((c) => c.getBoundingClientRect()).filter((r) => r.width).sort((x, y) => x.left - y.left); return { bad: all.some((r, i) => r.left < box.left - 0.5 || r.right > box.right + 0.5 || (i && r.left < all[i - 1].right - 0.5)), state: `${b.querySelectorAll('[data-pro-more]').length}${b.querySelectorAll('[data-pro-wordless]').length}` }; });
  const seenAt = []; for (let w = 200; w <= 1200; w += 10) { await width(w); const a = await look(); assert.equal(a.bad, false, `at ${w}`); await t.wait(5); assert.equal((await look()).state, a.state, `restless at ${w}`); seenAt.push(a.state); } assert.ok(new Set(seenAt).size >= 3, [...new Set(seenAt)].join()); clean();
});

// What a person sees of the tools, one after another: the word, then the key.
const tools = () => t.run(() => [...document.querySelectorAll('pro-bar pro-button[show-label]')].map((b) => (b.checkVisibility() ? b.shadowRoot.querySelector('button').innerText.replace(/\s+/g, ' ').trim() || 'sign' : 'away')).join(', '));
test('tools with their word beside the sign give up the key first, then the word, then their place, and take them back the other way', async () => {
  const tool = (label, keys, short = '') => `<pro-button toggle icon="cut" label="${label}" show-label="${short}" keys="${keys}"></pro-button>`;
  await t.page.setViewportSize({ width: 1000, height: 400 }); await t.put(`<div id="w"><pro-bar><pro-group slot="start" joined one label="Tool">${tool('Select', 'v')}${tool('Razor', 'c')}</pro-group>${tool('Split at the playhead', 's', 'Split')}<pro-button slot="end" gives="never">Export</pro-button></pro-bar></div>`);
  const steps = []; for (const w of [...Array(66).keys()].map((i) => 700 - i * 10)) { await width(w); const now = await tools(); if (now !== steps.at(-1)) steps.push(now); } assert.deepEqual(steps, ['Select V, Razor C, Split S', 'Select, Razor, Split', 'sign, sign, sign', 'away, away, away']);
  // What is away has its whole name in the menu, and its key.
  await t.click('pro-bar', '.more'); await t.wait(60); assert.deepEqual(await t.run(() => [...document.querySelector('pro-bar').pop.el.querySelectorAll('.item')].map((n) => n.innerText.replace(/\s+/g, ' ').trim())), ['Select V', 'Razor C', 'Split at the playhead S']); await t.key('Escape'); await t.wait(40);
  const back = []; for (let w = 50; w <= 700; w += 10) { await width(w); const now = await tools(); if (now !== back.at(-1)) back.push(now); assert.equal(await t.page.getByRole('button', { name: 'Split at the playhead', exact: true }).count(), now.startsWith('away') ? 0 : 1, `at ${w}`); } assert.deepEqual(back, steps.reverse()); clean();
});

test('a toggle that went into More has its tick there and is pressed once, and … says only what nobody may miss', async () => {
  await t.put(bar); await t.run(() => { window.clicks = 0; document.querySelector('#snap').addEventListener('click', () => { window.clicks += 1; }); }); await width(230); assert.equal(await seen('#snap'), false); const said = () => t.run(() => { const more = document.querySelector('pro-bar').shadowRoot.querySelector('.more'), sign = more.querySelector('.says'); return [more.getAttribute('aria-description') ?? '', sign.checkVisibility() && sign.getBoundingClientRect().width > 4]; }); assert.deepEqual(await said(), ['', false]);
  await t.click('pro-bar', '.more'); await t.wait(60); await t.page.getByRole('menuitemcheckbox', { name: 'Snap' }).click(); assert.equal(await t.run(() => window.clicks), 1); assert.equal(await t.get('#snap', 'on'), true); assert.deepEqual(await said(), ['', false]); await t.click('pro-bar', '.more'); await t.wait(60); assert.equal(await t.page.getByRole('menuitemcheckbox', { name: 'Snap' }).getAttribute('aria-checked'), 'true'); await t.key('Escape');
  await t.set('#snap', { tone: 'record' }); await t.wait(60); assert.deepEqual(await said(), ['Recording', true]); await t.set('#snap', { on: false }); await t.wait(60); assert.deepEqual(await said(), ['', false]); await t.set('#snap', { failed: 'No room on the disk' }); await t.wait(60); assert.deepEqual(await said(), ['Failed', true]); clean();
});

test('what is seldom used stands in More also where there is room, with its name, and is set there', async () => {
  await t.put(bar.replace('</pro-bar>', '<pro-segment slot="end" gives="always" bare id="look" label="Colours" value="a"><option value="a">Dark</option><option value="b">Light</option></pro-segment></pro-bar>')); await width(900); assert.equal(await seen('#look'), false); assert.equal(await seen('#cut'), true, 'and what has its place in the row stays there'); await hear('change');
  await t.click('pro-bar', '.more'); await t.wait(80); assert.equal(await seen('#look'), true); assert.equal(await t.page.getByText('Colours', { exact: true }).filter({ visible: true }).count(), 1, 'its name is written, though it is bare in a row'); await t.page.getByRole('radio', { name: 'Light' }).click(); assert.equal(await t.get('#look', 'value'), 'b');
  await t.key('Escape'); await t.wait(40); assert.equal(await seen('#look'), false); await width(300); assert.equal(await seen('#look'), false); clean();
});

test('a bar stands still while its More is open', async () => {
  await t.put(bar.replace('</pro-bar>', '<pro-switch slot="end" gives="3" label="Quiet"></pro-switch></pro-bar>')); const look = () => t.run(() => { const b = document.querySelector('pro-bar'), q = b.shadowRoot; return { bar: q.querySelector('.bar').className, all: [...b.children, q.querySelector('.more')].filter((c) => c.checkVisibility() && c.slot !== 'pro-more').map((c) => { const r = c.getBoundingClientRect(); return [r.left, r.width].map(Math.round).join(); }) }; });
  for (const w of [150, 230, 320, 480]) { await width(w); await t.wait(40); const was = await look(); await t.click('pro-bar', '.more'); await t.wait(80); assert.deepEqual(await look(), was, `at ${w}`); await t.key('Escape'); await t.wait(40); } clean();
});

test('a bar is one stop for Tab, its arrows go round, and a field keeps its own and is left by Tab', async () => {
  await t.put(`<button id="a">a</button>${bar}<button id="z">z</button>`); await t.focus('#a'); await t.key('Tab'); const text = () => t.run(() => document.activeElement.textContent || document.activeElement.id); assert.equal(await text(), 'Undo'); await t.key('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'); assert.equal(await text(), 'f'); await t.page.keyboard.type('ab'); await t.key('ArrowLeft'); assert.equal(await text(), 'f'); assert.equal(await t.run(() => document.activeElement.selectionStart), 1);
  await t.key('Tab'); assert.equal(await text(), 'Export', 'what stands after it is come to'); await t.key('Tab'); assert.equal(await text(), 'z'); await t.key('Shift+Tab'); assert.equal(await text(), 'Export'); await t.click('#cut'); await t.key('End'); assert.equal(await text(), 'Export'); await t.key('ArrowRight'); assert.equal(await text(), 'Undo'); clean();
});

test('the middle of a bar is in the middle while there is room', async () => {
  await t.put(bar); const [b, l, r] = [await t.at('pro-bar'), await t.at('#snap'), await t.at('#f')]; near((l.l + r.r) / 2, b.x, 1); clean();
});

// Names, explanations and hints.
const tip = () => t.run(() => { const c = document.querySelector('[role=tooltip][popover]:popover-open'); return c ? c.shadowRoot.firstElementChild.innerText.replace(/\s+/g, ' ').trim() : null; });
const over = async (sel, part) => { const p = await t.at(sel, part); await t.page.mouse.move(p.x - 1, p.y); await t.page.mouse.move(p.x, p.y); };

test('a tip comes at rest, and after a press not until the pointer has left', async () => {
  await t.put('<pro-button id="b" icon="cut" label="Split" data-pro-tip="Split|Cuts the clip at the playhead|s"></pro-button><p id="p">x</p>'); await t.run(() => window.ui.tips()); await over('#b'); await t.wait(200); assert.equal(await tip(), null); await t.wait(450); assert.match(await tip(), /^Split ?S Cuts the clip/);
  await t.click('#b'); assert.equal(await tip(), null); await over('#b'); await t.wait(700); assert.equal(await tip(), null); await over('#p'); await over('#b'); await t.wait(650); assert.notEqual(await tip(), null); await t.key('Escape'); assert.equal(await tip(), null);
  const says = () => t.run(() => document.querySelector('#b').shadowRoot.querySelector('button').getAttribute('aria-description')); await t.focus('#b'); assert.equal(await says(), 'Cuts the clip at the playhead'); await t.run(() => document.querySelector('#b').blur()); assert.equal(await says(), null); clean();
});

test('from part to part inside one element the tip follows', async () => {
  await t.put('<div style="width:300px"><pro-list eyes><pro-line value="a" label="Voice"></pro-line></pro-list></div>'); await t.run(() => window.ui.tips()); await over('pro-line', '.name'); await t.wait(100); await over('pro-line', '.eye'); await t.wait(650); assert.match(await tip() ?? '', /Hide|Shown|Show/); clean();
});

test('a name that is cut is shown in full, and a button without words says its own', async () => {
  await t.put('<div style="width:150px"><pro-list><pro-line value="a" label="Interview with the whole team, the second take, mostly laughing"></pro-line></pro-list></div><pro-button id="b" icon="cut" label="Split"></pro-button><pro-button id="w">Words</pro-button>'); await t.run(() => window.ui.tips()); await over('pro-line', '.name'); await t.wait(650); assert.equal(await tip(), 'Interview with the whole team, the second take, mostly laughing Hold Alt for more');
  await over('#b'); await t.wait(100); assert.equal(await tip(), 'Split Hold Alt for more'); await over('#w'); await t.wait(700); assert.equal(await tip(), null); clean();
});

test('why a thing is off is said once', async () => {
  await t.put('<pro-info><p>Point at something</p></pro-info><pro-undo></pro-undo>'); await over('pro-undo', '.redo'); await t.wait(330);
  assert.equal((await inside('pro-info', '.card')).split('Nothing to redo').length - 1, 1); clean();
});

test('the ring of Help mode is no larger than what is seen of a thing that is scrolled in its box', async () => {
  await t.put(`<pro-help></pro-help><div id="box" style="height:90px;width:200px;overflow:auto">${[1, 2, 3].map((n) => `<pro-state is="on" id="s${n}" label="Line ${n}" data-pro-info="One" style="display:flex;height:60px"></pro-state>`).join('')}</div>`);
  await t.set('pro-help', { on: true }); const b = await t.at('#box'), ring = async () => ((await t.run(() => Boolean(document.querySelector('.pro-ring')))) ? t.at('.pro-ring') : null); await t.page.mouse.move(b.l + 40, b.t + 75); await t.page.mouse.move(b.l + 40, b.t + 76); await t.wait(150); near((await ring()).t, b.t + 58, 1); near((await ring()).b, b.b + 2, 1);
  await t.run(() => { document.querySelector('#box').scrollTop = 30; }); await t.wait(150); near((await ring()).t, b.t + 28, 1); near((await ring()).b, b.b + 2, 1); await t.key('Escape'); assert.equal(await ring(), null); clean();
});

test('Help mode explains Delete to a finger and does not press it', async () => {
  await t.open({ hasTouch: true, isMobile: true }); const tap = async () => { const p = await t.at('#d'); await t.page.touchscreen.tap(p.x, p.y); };
  await t.put('<pro-help></pro-help><pro-button id="d" data-pro-info="Takes the clip away.">Delete</pro-button>'); await t.run(() => document.querySelector('#d').addEventListener('click', () => { window.gone = true; })); await t.set('pro-help', { on: true }); await tap(); await t.wait(60);
  assert.equal(await t.run(() => window.gone), undefined); assert.deepEqual(await t.order(), []); assert.match(await t.run(() => [...document.querySelectorAll('[role=group][popover]')].map((n) => n.shadowRoot.querySelector('.card')?.innerText ?? '').join('')), /Delete.*Takes the clip away/s); await t.set('pro-help', { on: false }); await t.wait(30); await tap(); assert.equal(await t.run(() => window.gone), true); clean();
});

test('an explanation follows the pointer, with the number a double click goes back to', async () => {
  await t.put('<pro-info><p>Point at something</p></pro-info><pro-panel heading="Voice" id="p" style="width:300px"><p>x</p></pro-panel>'); await over('#p', '.fold'); await t.wait(330); assert.match(await inside('pro-info', '.card'), /Voice/); assert.match(await inside('pro-info', '.card'), new RegExp((await t.run(() => window.ui.ProPanel.says)).slice(0, 20))); await t.page.mouse.move(800, 600); await t.wait(150); assert.equal(await seen('pro-info', '.card'), false); clean();
});

test('help.show() opens what a control is folded in and rings it until it is pressed', async () => {
  await t.put('<div style="height:900px"></div><pro-panel heading="Voice" id="p"><pro-button id="b">Gate</pro-button></pro-panel>'); await t.set('#p', { open: false }); await t.wait(30); assert.equal(await seen('#b'), false); await t.run(() => { window.ui.help.show(document.querySelector('#b'), 'Here'); }); await t.wait(80);
  assert.equal(await seen('#b'), true); const b = await t.at('#b'), ring = await t.at('.pro-ring'); assert.ok(b.b <= 700); near(ring.x, b.x, 1); near(ring.y, b.y, 1); await t.click('#b'); assert.equal(await t.run(() => document.querySelector('.pro-ring')), null); clean();
});

test('help.check() finds a button with no name, and every element of the frame explains itself', async () => {
  await t.put('<pro-button id="n" icon="cut"></pro-button><pro-button id="y" icon="cut" label="Split"></pro-button>'); const no = await t.run(() => window.ui.help.check(document.querySelector('#at')).filter((m) => m.lacks === 'label').map((m) => m.el.id)); assert.deepEqual(no, ['n']);
  // The other packages of the library bring their own lines; these are the frame's.
  const own = 'meter progress jobs notice toasts dialog popover ask bar trail panel row pages split tabs drawer line list list-head state badge keycap empty value info hints help palette undo history keys-sheet log entry drop file'.split(' ').map((n) => `pro-${n}`);
  assert.deepEqual(await t.run((all) => all.filter((n) => { const C = window.ui.names[n]; return !C?.says?.endsWith('.') || !C.help?.mouse?.length || !C.help.finger?.length; }), own), []); clean();
});

test('the hints are of what is under the pointer, and while it is dragged of the drag', async () => {
  await t.put('<pro-split label="Lists" style="height:200px;width:400px"><div>a</div><div>b</div></pro-split><p id="p" data-pro-hint="Drag: moves it|⇧ drag: no snapping">x</p><pro-hints rest="Space: plays"></pro-hints>'); await t.page.mouse.move(800, 600); const line = () => inside('pro-hints', '.in', 'innerText').then((s) => s.replace(/\s+/g, ' ').trim()); assert.equal(await line(), 'Space plays');
  await over('#p'); assert.match(await line(), /^Drag moves it (⇧|Shift) ?\+? ?drag no snapping$/); const s = await t.at('pro-split', '[role=separator]'); await t.drag(s, { x: s.x + 40, y: s.y }, { hold: true }); assert.match(await line(), /Esc Puts it back$/); await t.page.mouse.up(); await t.wait(50); assert.doesNotMatch(await line(), /Puts it back$/);
  await t.run(() => document.querySelector('pro-hints').news('Saved')); assert.equal(await line(), 'Saved'); clean();
});
test('a file that is missing and one that is not taken have the sign of that, and why a thing is off has that of off', async () => {
  const mark = (is) => t.run((is) => { const m = document.createElement('pro-state'); m.is = is; document.body.append(m); const one = m.shadowRoot.querySelector('svg').innerHTML; m.remove(); return one; }, is), why = (sel) => t.run((s) => document.querySelector(s).shadowRoot.querySelector('.why svg')?.innerHTML, sel);
  await t.put('<pro-file id="gone" label="Sound" kind="field" value="Rain.wav" missing></pro-file><pro-file id="no" label="Sound" kind="field" accepts="audio/*"></pro-file><pro-tiles style="width:300px"><pro-tile value="a" label="A" disabled why="Needs a plan"></pro-tile></pro-tiles><pro-button id="b" disabled why="Choose a clip first" data-pro-info="Cuts it in two.">Split</pro-button><pro-info></pro-info>'); await t.wait(80);
  await t.run(() => { const d = new DataTransfer(); d.items.add(new File(['x'], 'Notes.txt', { type: 'text/plain' })); document.querySelector('#no').dispatchEvent(new DragEvent('drop', { bubbles: true, composed: true, cancelable: true, dataTransfer: d })); }); await t.wait(50);
  assert.deepEqual([await why('#gone'), await inside('#gone', '.why'), await why('#no')], [await mark('missing'), 'Missing', await mark('failed')]); assert.match(await inside('#no', '.why'), /^Notes\.txt is not/);
  assert.equal(await t.run(() => document.querySelector('pro-tile').shadowRoot.querySelector('.off svg').innerHTML), await mark('off'));
  await over('#b'); await t.wait(330); assert.deepEqual([await why('pro-info'), await inside('pro-info', '.why')], [await mark('off'), 'Choose a clip first']); clean();
});

test('a label is as dim as what it names: off when all beside it is off, and bright when anything there works', async () => {
  const dim = (sel, part = '.label') => t.run(([s, p]) => { const el = document.querySelector(s).shadowRoot.querySelector(p), i = document.createElement('i'), is = (c) => { i.style.color = `var(--pro-${c})`; document.body.append(i); const out = getComputedStyle(i).color === getComputedStyle(el).color; i.remove(); return out; }; return is('off') ? 'off' : is('muted') ? 'bright' : getComputedStyle(el).color; }, [sel, part]);
  const PAGE = `<pro-row id="place" label="Position" note="in %"><pro-field id="x" label="X" bare></pro-field><pro-field id="y" label="Y" bare></pro-field></pro-row><pro-field id="turn" label="Turn"></pro-field>
    <pro-row id="align" label="Align" changed><pro-group label="Align"><pro-button id="l" disabled>Left</pro-button><pro-button id="r" disabled>Right</pro-button></pro-group></pro-row><pro-row id="plain" label="Name"><input id="i" disabled></pro-row>
    <pro-row id="reads" label="Size" value="1920 × 1080"><pro-button disabled>Change</pro-button></pro-row><pro-row id="says" label="Rate">24 fps</pro-row><pro-row id="menu" label="Kind"><pro-menu><button id="opens" slot="open" disabled>Film</button><pro-item>Film</pro-item></pro-menu></pro-row>
    <pro-group id="group" label="Tools" show-label><pro-button id="g" disabled>Cut</pro-button></pro-group><fieldset><pro-row id="held" label="Held"><pro-field label="A" bare></pro-field></pro-row></fieldset>`;
  for (const [scheme, size] of [['graphite', ''], ['paper', 'finger']]) {
    await t.run(([a, b]) => { const { dataset: d } = document.documentElement; d.proScheme = a; if (b) d.proSize = b; else delete d.proSize; }, [scheme, size]); await t.put(PAGE);
    assert.deepEqual([await dim('#place'), await dim('#align'), await dim('#plain'), await dim('#reads'), await dim('#says'), await dim('#menu'), await dim('#group', '.name'), await dim('#held')], ['bright', 'off', 'off', 'bright', 'bright', 'off', 'off', 'bright'], scheme);
    // Nothing is to be put back in what is off.
    assert.equal(await seen('#align', '.dot'), false);
    // As the inspector does it when nothing is chosen, and again when something is.
    for (const id of ['#x', '#y', '#turn']) await t.set(id, { disabled: true }); await t.wait(20); assert.deepEqual([await dim('#place'), await dim('#place', '.note'), await dim('#turn')], ['off', 'off', 'off'], scheme);
    await t.set('#y', { disabled: false }); await t.wait(20); assert.deepEqual([await dim('#place'), await dim('#place', '.note'), await dim('#turn')], ['bright', 'bright', 'off'], scheme);
    // What is not seen does not count.
    await t.run(() => { document.querySelector('#y').hidden = true; }); await t.wait(20); assert.equal(await dim('#place'), 'off');
    await t.set('#l', { disabled: false }); await t.set('#g', { disabled: false }); await t.run(() => { document.querySelector('#i').disabled = false; document.querySelector('#opens').disabled = false; document.querySelector('fieldset').disabled = true; }); await t.wait(20);
    assert.deepEqual([await dim('#align'), await seen('#align', '.dot'), await dim('#group', '.name'), await dim('#plain'), await dim('#menu'), await dim('#held')], ['bright', true, 'bright', 'bright', 'bright', 'off'], scheme);
    await t.run(() => { document.querySelector('fieldset').disabled = false; }); await t.wait(20); assert.equal(await dim('#held'), 'bright'); await t.run(() => document.querySelector('#held').replaceChildren()); await t.wait(20); assert.equal(await dim('#held'), 'bright');
  }
  // And so on everything that has a label of its own.
  const left = await t.run(async () => {
    const i = document.createElement('i'), out = []; i.style.color = 'var(--pro-off)'; document.body.append(i);
    for (const [name, { props }] of Object.entries(window.ui.names)) if ('disabled' in props && 'label' in props) {
      const el = Object.assign(document.createElement(name), { label: 'Zebra', disabled: true }); document.querySelector('#at').replaceChildren(el); await new Promise((r) => setTimeout(r, 20));
      for (const l of el.shadowRoot.querySelectorAll('.label')) if (/Zebra/.test(l.textContent) && l.checkVisibility() && getComputedStyle(l).color !== getComputedStyle(i).color) out.push(name);
    } i.remove(); return out;
  });
  assert.deepEqual(left, []); clean();
});

test('where the main pointer is a finger, or all is in its size, the words name a tap from the start', async () => {
  const line = () => inside('pro-hints', '.in', 'innerText').then((s) => s.replace(/\s+/g, ' ').trim()), PAGE = '<pro-segment id="s" label="View" value="a"><option value="a">One</option><option value="b">Two</option></pro-segment><p id="p" data-pro-hint="Click: goes there|⇧ click: one more|Double-click: opens it|Right-click: the menu|V: the tool">x</p><pro-info></pro-info><pro-help></pro-help><pro-hints rest="Point at a clip: says what it is|⌘K: every command"></pro-hints>';
  const card = () => t.run(() => document.querySelector('pro-info').shadowRoot.querySelector('.card').innerText.replace(/\s+/g, ' ')), point = () => t.run(() => document.querySelector('pro-help').shadowRoot.querySelector('.point').label), sheet = () => t.run(() => window.ui.pageKeys().entries.map((x) => x.label).filter((l) => l?.startsWith('Explain')));
  const all = async () => { const said = [await line(), await point(), ...await sheet()]; await over('#p'); said.push(await line()); await over('#s'); said.push(/\bTap\b/.test(await line()), /\bClick\b/.test(await line())); await t.wait(320); said.push(/\bTap\b/.test(await card()), /\bClick\b/.test(await card())); return said; };
  const TAP = ['Press a clip says what it is', 'Explain what I tap', 'Explain what is tapped', 'Tap goes there Double-tap opens it Hold the menu', true, false, true, false];
  await t.put(PAGE); await t.page.mouse.move(700, 560); const [rest, asks, key, own, ...taps] = await all();
  assert.match(rest, /^Point at a clip says what it is .*K every command$/); assert.match(own, /^Click goes there .+ one more Double-click opens it Right-click the menu V the tool$/); assert.deepEqual([asks, key, ...taps], ['Explain what I point at', 'Explain what is pointed at', false, true, false, true]);
  // A finger size on a page with a mouse, and a page of a telephone that nothing has touched.
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put(''); await t.page.mouse.move(700, 560); await t.put(PAGE); await t.wait(30); assert.deepEqual(await all(), TAP);
  await t.page.mouse.click(5, 5); await over('#p'); assert.match(await line(), /^Click goes there/); // Who presses with a mouse has one.
  const empty = () => t.run(() => document.querySelector('pro-drop').getAttribute('aria-label')); await t.put('<pro-drop></pro-drop>'); assert.equal(await empty(), 'Drop files here');
  clean(); await t.open({ hasTouch: true, isMobile: true }); await t.page.mouse.move(700, 560); await t.put('<pro-drop></pro-drop>'); assert.equal(await empty(), 'Files go here'); await t.put(PAGE); await t.wait(30); assert.deepEqual(await all(), TAP); clean();
});
test('over a tile, a choice or a keyframe the hints are those of what it stands in', async () => {
  await t.put('<pro-tiles style="width:300px;height:100px"><pro-tile value="a" label="A"></pro-tile></pro-tiles><pro-options><pro-option value="a" label="A"></pro-option></pro-options><pro-automation label="Volume" style="width:300px;height:80px" length="10"><pro-keyframe at="5" value="50"></pro-keyframe></pro-automation><pro-hints></pro-hints>'); await t.wait(150);
  for (const [of, whole] of [['pro-tile', 'pro-tiles'], ['pro-option', 'pro-options'], ['pro-keyframe', 'pro-automation']]) { await t.page.mouse.move(700, 390); const p = await t.at(of); await t.page.mouse.move(p.x, p.y); await t.wait(60); const said = await inside('pro-hints', '.in', 'textContent'), first = await t.run((n) => document.querySelector(n).constructor.help.mouse[0][0], whole); assert.ok(said.startsWith(first), `${of}: ${said}`); } clean();
});

// The palette.
const palette = '<button id="was">was</button><pro-palette keep="t"><pro-item value="split" keywords="cut razor">Split</pro-item><pro-item value="tempo" takes="number" unit="BPM" min="20" max="300">Tempo</pro-item><pro-item value="del" disabled why="Nothing is chosen">Delete</pro-item><pro-item value="dup">Duplicate</pro-item></pro-palette>';
const lit = () => t.run(() => document.querySelector('pro-palette').shadowRoot.querySelector('[aria-selected=true]')?.innerText.replace(/\s+/g, ' ').trim());
const call = async (words) => { await t.run(() => document.querySelector('pro-palette').show()); await t.page.keyboard.type(words); await t.wait(40); };

test('a number behind or before a command goes with it, and one too large says the most', async () => {
  await t.put(palette); const picks = () => t.said('pick').then((all) => all.map((p) => [p.value, p.argument])); await call('tempo 96'); await t.key('Enter'); await call('96 tempo'); await t.key('Enter'); assert.deepEqual(await picks(), [['tempo', 96], ['tempo', 96]]);
  await call('tempo 9999'); assert.match(await lit(), /At most 300 BPM/); await t.key('Enter'); assert.equal((await picks()).length, 2); await t.key('Escape'); await call('tempo'); await t.key('Enter'); await t.page.keyboard.type('120'); await t.key('Enter'); assert.deepEqual((await picks()).at(-1), ['tempo', 120]); clean();
});

test('what was used last is first, and what is off is there with its reason and does not run', async () => {
  await t.put(palette); await call('dup'); await t.key('Enter'); await call(''); assert.match(await lit(), /^Duplicate/); await t.key('Escape'); await call('delete'); assert.match(await lit(), /Delete.*Nothing is chosen/); await t.key('Enter'); assert.deepEqual((await t.said('pick')).map((p) => p.value), ['dup']); assert.deepEqual(await t.said('refused'), [{ type: 'refused', why: 'Nothing is chosen' }]); clean();
});

test('a source that comes late does not move the lit line, which is the one a screen reader has', async () => {
  await t.put(palette); await t.run(() => { document.querySelector('pro-palette').sources = [{ label: 'Sounds', find: () => new Promise((r) => { setTimeout(() => r([{ label: 'Splash', value: 's1' }, { label: 'Split tone', value: 's2' }]), 250); }) }]; }); await call('spl'); const was = await lit(); assert.match(was, /^Split/); await t.wait(400); assert.equal(await lit(), was);
  assert.equal(await t.run(() => [...document.querySelector('pro-palette').shadowRoot.querySelectorAll('.item')].length), 3); const active = () => t.run(() => { const r = document.querySelector('pro-palette').shadowRoot, id = r.querySelector('input').getAttribute('aria-activedescendant'); return r.getElementById(id)?.getAttribute('aria-selected'); }); assert.equal(await active(), 'true'); await t.key('ArrowDown'); assert.equal(await active(), 'true'); assert.match(await lit(), /Splash|Split tone/); clean();
});

test('the focus is back where it was before a command runs, and a composing Enter runs nothing', async () => {
  await t.put(palette); await t.focus('#was'); await t.run(() => document.querySelector('pro-item[value=split]').addEventListener('click', () => { window.at = document.activeElement.id; })); await call('split');
  await t.run(() => document.querySelector('pro-palette').shadowRoot.querySelector('input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, composed: true, cancelable: true }))); assert.deepEqual(await t.said('pick'), []); await t.key('Enter'); assert.equal(await t.run(() => window.at), 'was'); assert.equal(await t.focused(), 'button#was'); assert.equal((await t.said('pick')).length, 1); clean();
});

// What was done.
const worked = () => t.run(() => { const h = window.h = new window.ui.ProUndoStack(document.querySelector('#at')); window.v = 0; const add = window.add = (label, who = 'You', at = Date.now()) => { const from = window.v; window.v += 1; h.push({ label, who, at, undo: () => { window.v = from; }, redo: () => { window.v = from + 1; } }); }; add('Cut the clip'); add('Moved the title', 'Agent'); add('Renamed the lane'); });
const steps = () => t.run(() => [...document.querySelector('pro-history').shadowRoot.querySelectorAll('.step')].map((s) => `${s.querySelector('.t').textContent}${s.classList.contains('here') ? ' <' : ''}`));
const stepAt = async (n) => { const p = await t.run((i) => { const r = document.querySelector('pro-history').shadowRoot.querySelectorAll('.step')[i].getBoundingClientRect(); return [r.x + 60, r.y + r.height / 2]; }, n); await t.page.mouse.click(...p); await t.wait(40); };

test('a press on a step goes back to it, and on again, and a new one drops the later ones', async () => {
  await t.put('<pro-undo></pro-undo><pro-history style="height:300px;width:240px"></pro-history>'); await worked(); await t.wait(60); assert.deepEqual(await steps(), ['As it was opened', 'Cut the clip', 'Moved the title', 'Renamed the lane <']); await stepAt(1); assert.equal(await t.run(() => window.v), 1); assert.equal((await steps())[1], 'Cut the clip <'); await stepAt(3); assert.equal(await t.run(() => window.v), 3);
  await stepAt(1); await t.run(() => window.add('Faded out')); await t.wait(40); assert.deepEqual(await steps(), ['As it was opened', 'Cut the clip', 'Faded out <']); clean();
});

test('the two arrows say what they take back, and their list goes several steps', async () => {
  await t.put('<pro-undo></pro-undo>'); await worked(); await t.wait(40); const words = (k) => t.run((c) => { const b = document.querySelector('pro-undo').shadowRoot.querySelector(c); return [b.label, b.disabled]; }, k); assert.deepEqual([await words('.undo'), await words('.redo')], [['Undo Renamed the lane', false], ['Redo', true]]);
  await t.click('pro-undo', '.undo'); await t.wait(40); assert.deepEqual([await words('.undo'), await words('.redo')], [['Undo Moved the title', false], ['Redo Renamed the lane', false]]); await t.click('pro-undo', '.undo', { button: 'right' }); await t.wait(450); await t.page.getByRole('menuitem', { name: 'Cut the clip' }).click(); await t.wait(40); assert.equal(await t.run(() => window.v), 0); assert.deepEqual(await words('.undo'), ['Undo', true]); clean();
});

test('of the steps of two, those of one are shown', async () => {
  await t.put('<pro-history style="height:300px;width:240px"></pro-history>'); await worked(); await t.wait(60); await t.page.getByRole('radio', { name: 'Agent' }).click(); await t.wait(40); assert.deepEqual(await steps(), ['As it was opened', 'Moved the title']); clean();
});

const keysSheet = async (more = '') => { await t.put(`<pro-keys-sheet ${more}></pro-keys-sheet>`); await t.run(() => { const k = window.ui.pageKeys(); window.runs = 0; k.add({ group: 'Edit', label: 'Split', keys: 's', run: () => { window.runs += 1; } }); k.add({ group: 'Edit', label: 'Duplicate', keys: 'mod+d', run() {} }); k.add({ group: 'View', label: 'Zoom in', keys: 'mod+=', run() {} }); }); await t.page.keyboard.type('?'); await t.wait(250); };
const found = () => t.run(() => [...document.querySelector('pro-keys-sheet').shadowRoot.querySelectorAll('.line .t')].map((l) => l.textContent));

test('one key with one meaning stands on the sheet once, in the words of the app, and changes everywhere at once', async () => {
  const rows = (...keys) => t.run((all) => [...document.querySelector('pro-keys-sheet').shadowRoot.querySelectorAll('.line')].map((l) => [l.querySelector('.t').textContent, l.querySelector('pro-keycap')?.keys]).filter(([, k]) => all.includes(k)), keys), row = (name) => t.run((n) => { const r = document.querySelector('pro-keys-sheet').shadowRoot; return [...r.querySelectorAll('.line')].find((l) => l.querySelector('.t').textContent === n).dataset.i; }, name);
  await t.put(`<pro-timeline id="tl" length="20" style="width:600px;height:140px"><pro-lane label="A"><pro-clip id="c" label="A" start="2" end="9"></pro-clip></pro-lane></pro-timeline><pro-button id="b" label="Split at the playhead" keys="s"></pro-button><pro-menu><pro-item id="i" value="split" keys="s">Split at the playhead</pro-item><pro-item value="delete" keys="backspace">Delete</pro-item><pro-item value="twice" keys="duplicate">Make a copy</pro-item></pro-menu><pro-button label="Metronome" keys="m"></pro-button><pro-keys-sheet editable></pro-keys-sheet>`);
  await t.run(() => document.querySelector('pro-keys-sheet').show()); await t.wait(250);
  assert.deepEqual(await rows('s', 'backspace', 'backspace, delete', 'mod+d'), [['Make a copy', 'mod+d'], ['Delete', 'backspace, delete'], ['Split at the playhead', 's']]);
  // Another meaning at the same key is another row: which one it does depends on what has the focus.
  assert.deepEqual((await rows('m')).sort(), [['Metronome', 'm'], ['Mute', 'm']]);
  await hear('change'); await t.click('pro-keys-sheet', `.line[data-i="${await row('Split at the playhead')}"]`); await t.key('k'); await t.wait(60);
  assert.deepEqual([await rows('s'), await rows('k')], [[], [['Split at the playhead', 'k']]]); assert.deepEqual(await t.said('change'), [{ type: 'change', from: { split: 's' }, to: { split: 'k' }, prop: 'split', label: 'Split at the playhead' }]);
  assert.deepEqual([await t.get('#b', 'keys'), await t.get('#i', 'keys'), await t.run(() => window.ui.pageKeys().entries.filter((x) => x.keys === 's').length)], ['k', 'k', 0]);
  await t.click('pro-keys-sheet', '.usual'); await t.wait(60); assert.deepEqual([await rows('s'), await rows('k'), await t.get('#b', 'keys')], [[['Split at the playhead', 's']], [], 's']); clean();
});

test('the sheet has every key that was added, and finds one by its name and by its press', async () => {
  await keysSheet(); assert.deepEqual(await found(), ['Split', 'Duplicate', 'Zoom in', 'Keys']); await t.page.keyboard.type('zoom'); assert.deepEqual(await found(), ['Zoom in']); await t.click('pro-keys-sheet', '.by'); await t.key('Control+d'); assert.deepEqual(await found(), ['Duplicate']); await t.key('s'); assert.deepEqual(await found(), ['Split']); assert.equal(await t.run(() => window.runs), 0); clean();
});

test('a key that is taken asks first', async () => {
  await keysSheet('editable'); await hear('change'); const lineOf = (n) => t.run((i) => { const r = document.querySelector('pro-keys-sheet').shadowRoot.querySelectorAll('.line')[i].getBoundingClientRect(); return [r.x + 20, r.y + 12]; }, n); await t.page.mouse.click(...await lineOf(1)); await t.key('s'); await t.wait(30); assert.match(await t.run(() => document.querySelector('pro-keys-sheet').shadowRoot.querySelector('.ask').textContent), /Split/); assert.deepEqual(await heard(), []); await t.key('Enter');
  assert.deepEqual(await heard(), []); await t.page.mouse.click(...await lineOf(1)); await t.key('x'); await t.wait(30); assert.deepEqual(await heard(), [{ type: 'change', label: 'Duplicate', from: { Duplicate: 'mod+d' }, to: { Duplicate: 'x' }, prop: 'Duplicate' }]); clean();
});

// A log.
const talk = (n = 40) => `<pro-log label="Talk" id="l" style="height:200px;width:320px">${Array.from({ length: n }, (_, i) => `<pro-entry by="them" label="Grace">Line ${i} of what was said</pro-entry>`).join('')}</pro-log>`;
const scrolled = () => t.run(() => { const b = document.querySelector('pro-log').shadowRoot.querySelector('.in'); return b.scrollHeight - b.scrollTop - b.clientHeight; });

test('what is read in a log stays where it is while ten more come', async () => {
  await t.put(talk()); await t.wait(80); assert.ok(await scrolled() < 2); await over('pro-log'); await t.page.mouse.wheel(0, -500); await t.wait(150); const first = () => t.run(() => { const top = document.querySelector('pro-log').getBoundingClientRect().top, e = [...document.querySelectorAll('pro-entry')].find((x) => x.getBoundingClientRect().bottom > top); return [e.textContent, e.getBoundingClientRect().top]; }); const was = await first();
  await t.run(() => { for (let i = 0; i < 10; i += 1) { const e = document.createElement('pro-entry'); e.by = 'them'; e.label = 'Grace'; e.textContent = `New ${i}`; document.querySelector('pro-log').append(e); } }); await t.wait(80); assert.deepEqual(await first(), was); assert.equal((await inside('pro-log', '.new')).trim(), '10 new'); await t.click('pro-log', '.new'); await t.wait(80); assert.ok(await scrolled() < 2); assert.equal(await seen('pro-log', '.new'), false); clean();
});

test('at its foot a log follows what is typed into it, and says it by the sentence', async () => {
  await t.put(`${talk(20)}`); await t.run(() => { const e = window.e = document.createElement('pro-entry'); Object.assign(e, { by: 'them', label: 'Agent', state: 'streaming' }); document.querySelector('pro-log').append(e); window.told = []; setInterval(() => { for (const n of document.querySelectorAll('body > [aria-live]')) if (n.textContent && window.told.at(-1) !== n.textContent) window.told.push(n.textContent); }, 10); });
  const far = await t.run(async () => { let most = 0; const b = document.querySelector('pro-log').shadowRoot.querySelector('.in'); for (let i = 1; i <= 200; i += 1) { window.e.append(i % 50 ? 'word ' : 'end. '); if (i % 4 === 0) { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); most = Math.max(most, b.scrollHeight - b.scrollTop - b.clientHeight); } } return most; }); assert.ok(far < 2, String(far)); await t.set('pro-entry:last-child', { state: 'sent' }); await t.wait(1300);
  const told = await t.run(() => window.told); assert.ok(told.length >= 1 && told.length <= 5 && told.every((s) => /end\.$/.test(s.trim())), JSON.stringify(told)); assert.equal(told.join(' ').match(/end\./g).length, 4); clean();
});

test('of 5001 lines the last 5000 are kept, and their numbers go on', async () => {
  await t.put('<pro-log as-lines label="Job" style="height:200px"></pro-log>'); await t.run(() => { const l = document.querySelector('pro-log'); l.print(Array.from({ length: 4000 }, (_, i) => `line ${i + 1}`).join('\n')); for (let i = 4001; i <= 5001; i += 1) l.print(`line ${i}`); }); await t.wait(60);
  assert.deepEqual(await t.run(() => { const r = document.querySelector('pro-log').shadowRoot.querySelector('.rows'); return [r.childElementCount, r.firstChild.textContent, r.lastChild.textContent, r.style.getPropertyValue('--gone')]; }), [5000, 'line 2', 'line 5001', '1']); assert.ok(await scrolled() < 2); clean();
});

test('what was not sent says so, with its button, and ↑ in the empty field brings it back', async () => {
  await t.put('<pro-log id="l" style="height:200px"><pro-entry by="me">Hello</pro-entry></pro-log><textarea for="l" id="f"></textarea>'); await hear('again'); assert.equal(await t.run(() => document.querySelector('pro-entry').shadowRoot.querySelector('.bad').checkVisibility()), false); await t.run(() => { const e = document.querySelector('pro-entry'), b = document.createElement('pro-button'); b.slot = 'action'; b.textContent = 'Try again'; e.append(b); e.state = 'failed'; }); await t.wait(40); assert.equal(await seen('pro-entry', '.bad'), true); assert.equal(await seen('pro-button'), true);
  await t.focus('#f'); await t.key('ArrowUp'); assert.equal((await heard())[0].text, 'Hello'); await t.page.keyboard.type('a'); await t.key('ArrowUp'); assert.equal((await heard()).length, 1); clean();
});

// Files.
const give = (sel, type, files) => t.run(([s, k, list]) => { const el = document.querySelector(s), data = new DataTransfer(); for (const [name, mime, n = 4] of list) data.items.add(new File([new Uint8Array(n)], name, { type: mime })); const r = el.getBoundingClientRect(), all = k === 'paste' ? [new ClipboardEvent('paste', { clipboardData: data, bubbles: true, composed: true, cancelable: true })] : ['dragenter', 'dragover', 'drop'].map((d) => new DragEvent(d, { dataTransfer: data, bubbles: true, composed: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); return all.map((e) => !el.dispatchEvent(e)).at(-1); }, [sel, type, files]);

test('of three files the wrong one is left out with its reason', async () => {
  await t.put('<pro-drop accepts="audio/* .wav" many label="Drop sounds here" style="width:300px;height:120px"></pro-drop><p id="p">beside</p>'); await t.run(() => document.addEventListener('place', (e) => { window.got = [e.detail.files.map((f) => f.name), e.detail.refused]; })); await give('pro-drop', 'drop', [['a.wav', 'audio/wav'], ['notes.txt', 'text/plain'], ['b.mp3', 'audio/mpeg']]); await t.wait(40);
  assert.deepEqual(await t.run(() => window.got), [['a.wav', 'b.mp3'], [{ name: 'notes.txt', why: 'notes.txt is not a sound' }]]); assert.equal((await t.said('place')).length, 1); assert.equal(await give('#p', 'drop', [['a.wav', 'audio/wav']]), true); assert.equal((await t.said('place')).length, 1); clean();
});

test('a picture that is pasted is taken where the focus is', async () => {
  await t.put('<pro-drop accepts="image/*" label="A cover" style="width:300px;height:120px"></pro-drop><pro-drop id="two" accepts="image/*" style="width:300px;height:120px"></pro-drop>'); await t.run(() => document.addEventListener('place', (e) => { window.got = [e.target.id, e.detail.files.map((f) => f.name), e.detail.pasted]; })); await t.key('Tab', 'Tab'); await t.run(() => 0);
  await t.run(() => { const data = new DataTransfer(); data.items.add(new File([new Uint8Array(4)], 'image.png', { type: 'image/png' })); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, composed: true, cancelable: true })); }); await t.wait(40); assert.deepEqual(await t.run(() => window.got), ['two', ['image.png'], true]); clean();
});

test('a file goes with its form, can be cleared and chosen again, and is chosen by keys alone', async () => {
  await t.put('<form><pro-file name="cover" label="Cover" accepts="image/*"></pro-file></form>'); const pick = { name: 'Cover.png', mimeType: 'image/png', buffer: Buffer.from('abcd') }, choose = async (key) => { const [c] = await Promise.all([t.page.waitForEvent('filechooser'), key()]); await c.setFiles(pick); await t.wait(40); };
  // The browser is told to hand the chooser over before a key is pressed, not at the same time: a key can overtake it.
  t.page.on('filechooser', () => {}); await t.run(() => 0);
  await t.key('Tab'); await choose(() => t.key('Enter')); const sent = () => t.run(() => new FormData(document.querySelector('form')).getAll('cover').map((f) => [f.name, f.size])); assert.deepEqual(await sent(), [['Cover.png', 4]]); await t.click('pro-file', '.x'); assert.deepEqual(await sent(), []); await choose(() => t.key('Enter')); assert.deepEqual(await sent(), [['Cover.png', 4]]);
  assert.deepEqual((await t.said('change')).map((c) => [c.from, c.to]), [['', 'Cover.png'], ['Cover.png', ''], ['', 'Cover.png']]); await t.run(() => document.querySelector('form').reset()); assert.equal(await t.get('pro-file', 'value'), ''); clean();
});

test('what is made by code looks as what is made by markup', async () => {
  await t.put('<div id="a"><pro-line value="x" selected label="A"></pro-line><pro-notice kind="error" removable>x</pro-notice><pro-state is="on" look="pill"></pro-state><pro-empty kind="offer" heading="x"></pro-empty></div><div id="b"></div>');
  const same = await t.run(async () => { const make = (n, p) => { const e = Object.assign(document.createElement(n), p); document.querySelector('#b').append(e); return e; }; make('pro-line', { value: 'x', selected: true, label: 'A' }); make('pro-notice', { kind: 'error', removable: true }).append('x'); make('pro-state', { is: 'on', look: 'pill' }); make('pro-empty', { kind: 'offer', heading: 'x' }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const look = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return [e.localName, r.width, r.height, s.backgroundColor, s.boxShadow, s.border, s.padding, getComputedStyle(e.shadowRoot.querySelector('.row, .i, .m') ?? e).backgroundColor].join('|'); }; return ['#a', '#b'].map((s) => [...document.querySelector(s).children].map(look)); });
  assert.deepEqual(same[1], same[0]); clean();
});

// Lists that are searched, their heads, and what a line says and switches.
const showing = (sel = 'pro-list') => t.run((s) => [...document.querySelector(s).querySelectorAll('pro-line, pro-list-head')].filter((l) => l.getClientRects().length).map((l) => l.label), sel);
const FOLDERS = `<pro-search for="l"></pro-search><pro-list id="l" label="Files"><pro-list-head label="Rushes" open="false"></pro-list-head><pro-line value="i" label="Interview" parent open="false"><pro-line value="a" label="Camera A" parent open="false"><pro-line value="w" label="Wide"></pro-line><pro-line value="c" label="Close"></pro-line></pro-line><pro-line value="b" label="Camera B"></pro-line></pro-line><pro-list-head label="Music"></pro-list-head><pro-line value="t" label="Theme" parent open="false"><pro-line value="s" label="Stem"></pro-line></pro-line></pro-list>`;

test('a search finds what is folded away in a list, and leaves the folds as they were', async () => {
  await t.put(FOLDERS); await hear('fold'); assert.deepEqual(await showing(), ['Rushes', 'Music', 'Theme']);
  await t.focus('pro-search'); await t.page.keyboard.type('wide'); await t.wait(40); assert.deepEqual(await showing(), ['Rushes', 'Interview', 'Camera A', 'Wide']); assert.equal(await t.get('pro-search', 'count'), '1/7'); assert.equal(await attr(line('i'), 'aria-expanded'), 'true');
  // The first that was found, not the folder it is in.
  await t.key('ArrowDown'); assert.equal(await t.run(() => document.activeElement.label), 'Wide'); await t.key('ArrowUp'); assert.equal(await t.run(() => document.activeElement.label), 'Camera A');
  await t.focus('pro-search'); await t.key('Escape'); await t.wait(40); assert.deepEqual(await showing(), ['Rushes', 'Music', 'Theme']); assert.deepEqual([await t.get(line('i'), 'open'), await t.get('pro-list-head', 'open'), (await heard()).length], [false, false, 0]); clean();
});

test('a search takes the name of the folder too, a fold still folds while it lasts, and nothing found says so', async () => {
  await t.put(FOLDERS); await t.focus('pro-search'); await t.page.keyboard.type('camera a clo'); await t.wait(40); assert.deepEqual(await showing(), ['Rushes', 'Interview', 'Camera A', 'Close']);
  await t.click(line('a'), '.fold'); await t.wait(40); assert.deepEqual(await showing(), ['Rushes', 'Interview', 'Camera A']); await t.click(line('a'), '.fold'); await t.wait(40); assert.deepEqual(await showing(), ['Rushes', 'Interview', 'Camera A', 'Close']);
  await t.click('pro-list-head'); await t.wait(40); assert.deepEqual(await showing(), ['Rushes']);
  await t.focus('pro-search'); await t.key('Escape'); await t.page.keyboard.type('music'); await t.wait(40); assert.deepEqual(await showing(), ['Music', 'Theme', 'Stem']);
  await t.page.keyboard.type('x'); await t.wait(40); assert.deepEqual(await showing(), []); assert.equal(await seen('pro-list', '.none'), true); await t.key('Escape'); await t.wait(40); assert.equal(await seen('pro-list', '.none'), false); clean();
});

test('lines written with a depth are searched as those that stand in each other', async () => {
  await t.put('<pro-search for="l"></pro-search><pro-list id="l"><pro-line value="1" label="Drums" parent open="false"></pro-line><pro-line value="2" label="Kick" depth="1"></pro-line><pro-line value="3" label="Snare" depth="1"></pro-line><pro-line value="4" label="Bass"></pro-line></pro-list>');
  assert.deepEqual(await showing(), ['Drums', 'Bass']); await t.focus('pro-search'); await t.page.keyboard.type('snare'); await t.wait(40); assert.deepEqual(await showing(), ['Drums', 'Snare']); await t.key('Escape'); await t.wait(40); assert.deepEqual(await showing(), ['Drums', 'Bass']); clean();
});

test('a head of a list has an icon and tools of its own, and a press on a tool folds nothing', async () => {
  await t.put(`<pro-list label="Tracks"><pro-list-head label="Drums" icon="folder" count="2/3"><button slot="tools" id="add">+</button></pro-list-head>${lines('ab')}</pro-list>`); await hear('fold', 'click');
  assert.equal(await seen('pro-list-head', '.k svg'), true); assert.equal(await attr('pro-list-head', 'aria-label'), 'Drums, 2/3'); assert.equal((await inside('pro-list-head', '.count')), '2/3');
  await t.click('#add'); assert.deepEqual((await heard()).map((h) => h.type), ['click']); await t.click('pro-list-head', '.t'); assert.equal((await heard()).find((h) => h.type === 'fold').open, false); clean();
});

test('outside of a list a head is the heading of what comes after it: it folds nothing and stays where it stands', async () => {
  await t.put(`<div id="s" style="height:80px;overflow:auto"><pro-list-head id="h">Voice <b>and</b> music<button slot="tools" id="add">+</button></pro-list-head><p style="height:300px">x</p></div><pro-list label="Tracks"><pro-list-head id="in">Drums</pro-list-head>${lines('ab')}</pro-list><pro-hints rest="Space: plays"></pro-hints>`); await t.wait(40); await hear('fold', 'click');
  const is = (id) => t.run((id) => { const h = document.querySelector(id); return [h.getAttribute('role'), h.getAttribute('aria-level'), h.getAttribute('aria-label'), h.getAttribute('aria-expanded'), Boolean(h.shadowRoot.querySelector('.i').getClientRects().length)]; }, id);
  assert.deepEqual(await is('#h'), ['heading', '3', 'Voice and music', null, false]); assert.deepEqual(await is('#in'), ['button', null, 'Drums', 'true', true]);
  const says = async (id) => { const { x, y } = await t.at(id); await t.page.mouse.move(x, y); await t.wait(60); return (await inside('pro-hints', '.in', 'innerText')).replace(/\s+/g, ' '); }; assert.match(await says('#in'), /Folds its lines/); assert.doesNotMatch(await says('#h'), /Folds/);
  await t.click('#h', '.w'); await t.click('#add'); assert.deepEqual((await heard()).map((h) => h.type), ['click', 'click']);
  assert.ok(await t.run(() => { const s = document.querySelector('#s'), h = document.querySelector('#h'); s.scrollTop = 60; return h.getBoundingClientRect().bottom < s.getBoundingClientRect().top; }));
  await t.run(() => document.querySelector('#h').firstChild.replaceWith('Words ')); await t.wait(20); assert.equal((await is('#h'))[2], 'Words and music');
  // Taken into a list it folds, and taken out again it does not.
  await t.run(() => document.querySelector('pro-list').prepend(document.querySelector('#h'))); await t.wait(40); assert.deepEqual((await is('#h')).slice(0, 2), ['button', null]); clean();
});

test('a label of the app stands in the column of labels, names its control and leads to it, and the row is no group', async () => {
  await t.put(`<style>pro-row { width: 300px }</style><pro-row id="a"><label slot="label" for="f">Speed of it</label><pro-field id="f" value="4"></pro-field><span>s</span></pro-row><pro-row id="b"><span slot="label">Shape</span><pro-segment id="g" label="Shape" value="1"><option value="1">One</option><option value="2">Two</option></pro-segment></pro-row><pro-row id="c" label="Plain"><pro-button>Go</pro-button></pro-row><pro-row id="d"><span slot="label">Where the recording was kept</span><pro-button id="off" disabled>Go</pro-button></pro-row>`); await t.wait(60);
  const row = (id) => t.run((id) => { const r = document.querySelector(id), l = r.querySelector('[slot=label]') ?? r.shadowRoot.querySelector('.label'), b = l.getBoundingClientRect(), s = getComputedStyle(l); return [r.getAttribute('role'), r.getAttribute('aria-label'), Math.round(b.x - r.getBoundingClientRect().x), s.fontSize, s.color, Math.round(r.shadowRoot.querySelector('.in').getBoundingClientRect().x - r.getBoundingClientRect().x)]; }, id);
  const [, , x, size, colour, at] = await row('#c'); assert.deepEqual(await row('#c'), ['group', 'Plain', x, size, colour, at]);
  for (const id of ['#a', '#b']) assert.deepEqual(await row(id), [null, null, x, size, colour, at], id);
  await t.click('[for=f]'); assert.equal(await t.focused(), 'pro-field#f'); await t.click('#b span'); assert.equal(await t.focused(), 'pro-segment#g');
  assert.equal(await t.page.getByRole('spinbutton', { name: 'Speed of it' }).count(), 1);
  // Of several it leads to its own, and by way of no other: what is left tells the app that it is done with.
  await t.run(() => { document.querySelector('#d').insertAdjacentHTML('afterend', '<pro-row id="e"><label slot="label" for="k">Until</label><div><input id="j"><input id="k"></div></pro-row>'); window.came = []; document.querySelector('#e').addEventListener('focusin', (ev) => window.came.push(ev.target.id)); });
  await t.click('[for=k]'); assert.deepEqual(await t.run(() => window.came), ['k']);
  // A long one ends in dots and is whole in its tip, and one beside what is off is off.
  assert.equal(await t.run(() => document.querySelector('#d span').dataset.proTip), 'Where the recording was kept'); assert.notEqual((await row('#d'))[4], colour); await t.set('#off', { disabled: false }); await t.wait(20); assert.equal((await row('#d'))[4], colour);
  // A sentence under them is said with the name, so there the row has one.
  await t.set('#a', { hint: 'As long as it is held' }); await t.wait(20); assert.deepEqual((await row('#a')).slice(0, 2), ['group', 'Speed of it']); clean();
});

test('names of panels, heads and values are cut in their middle, and have the whole as their tip', async () => {
  const long = 'Interview with the director, camera A, take 12.mov';
  await t.put(`<div id="w" style="width:240px"><pro-panel heading="${long}"><pro-row label="Where the recording was kept" value="${long}"></pro-row></pro-panel><pro-list><pro-list-head label="${long}"></pro-list-head></pro-list></div>`); await t.wait(60);
  const all = [['pro-panel', '.words'], ['pro-row', '.value'], ['pro-list-head', '.t']];
  for (const [sel, part] of all) { const text = await inside(sel, part); assert.match(text, /^Int.*….*12\.mov$/, sel); assert.equal(await t.run(([s, p]) => document.querySelector(s).shadowRoot.querySelector(p).dataset.proTip, [sel, part]), long); }
  // The label is words of the app: it begins as written.
  assert.equal(await inside('pro-row', '.label'), 'Where the recording was kept'); assert.equal(await attr('pro-panel', 'heading'), long);
  await t.run(() => { document.querySelector('#w').style.width = '800px'; }); await t.wait(80); for (const [sel, part] of all) { assert.equal(await inside(sel, part), long); assert.equal(await t.run(([s, p]) => document.querySelector(s).shadowRoot.querySelector(p).dataset.proTip ?? '', [sel, part]), ''); }
  await t.set('pro-panel', { heading: 'Short' }); await t.wait(20); assert.equal(await inside('pro-panel', '.words'), 'Short'); clean();
});

test('a line with a switch is on or off by a press and by a key, and undo puts it back', async () => {
  await t.put(`<pro-list eyes="false" label="Effects"><pro-line value="a" label="Reverb" switch></pro-line><pro-line value="b" label="Delay" switch on="false"></pro-line></pro-list>`); await undoing();
  await t.click(line('a'), '.lamp'); assert.deepEqual((await t.said('change')).map((c) => [c.to, c.prop]), [[{ on: false }, 'on']]); assert.equal(await t.get('pro-list', 'value'), ''); assert.match(await attr(line('a'), 'aria-label'), /off$/);
  await t.run(() => window.past.undo()); assert.equal(await t.get(line('a'), 'on'), true);
  await t.click(line('b'), '.name'); await t.key('Tab', 'Space'); assert.equal(await t.get(line('b'), 'on'), true); assert.deepEqual(await t.get('pro-list', 'values'), ['b']); clean();
});

test('a heading that stays in sight stands at the very top of what scrolls, so no line shows above it', async () => {
  const LIST = `<pro-list id="l"><pro-list-head label="Weather"></pro-list-head>${lines('abcdefghij')}</pro-list>`, TILES = `<pro-tiles id="l"><pro-list-head label="Weather"></pro-list-head>${Array.from({ length: 40 }, (_, i) => `<pro-tile value="${i}" label="Tile ${i}"></pro-tile>`).join('')}</pro-tiles>`;
  for (const [list, box] of [[LIST, 'padding:8px'], [LIST, 'padding:16px 8px'], [LIST, ''], [TILES, 'padding:8px']]) {
    await t.put(`<div id="s" style="width:240px;height:160px;overflow:auto;${box}">${list}<div style="height:600px"></div></div>`); await t.wait(60);
    const rest = await t.run(() => { const h = document.querySelector('pro-list-head'), y = h.getBoundingClientRect().top; h.style.setProperty('position', 'static', 'important'); const own = h.getBoundingClientRect().top; h.style.removeProperty('position'); return y - own; }); near(rest, 0, 0.6);
    await t.run(() => { document.querySelector('#s').scrollTop = 60; }); await t.wait(60);
    const [top, over] = await t.run(() => { const s = document.querySelector('#s').getBoundingClientRect(), h = document.querySelector('pro-list-head').getBoundingClientRect(), seen = new Set(); for (let y = s.top + 0.5; y < h.top; y += 1) for (let x = s.left + 20; x < s.right - 20; x += 20) { const hit = document.elementFromPoint(x, y)?.closest('pro-line, pro-tile'); if (hit) seen.add(hit.label); } return [h.top - s.top, [...seen]]; });
    near(top, 0, 0.6); assert.deepEqual(over, [], box);
  }
  // The ring of a tile lies outside it, and is not seen beside the heading either.
  await t.put(`<div id="s" style="width:240px;height:160px;overflow:auto;padding:8px;background:var(--pro-panel)">${TILES.replace('<pro-tiles ', '<pro-tiles many value="0 1 2 3" ').replaceAll('<pro-tile ', '<pro-tile state="live" ')}</div>`); await t.wait(60); await t.run(() => { document.querySelector('#s').scrollTop = 60; }); await t.wait(80);
  const h = await t.at('pro-list-head'), beside = async (x) => { const png = (await t.page.screenshot({ clip: { x, y: Math.ceil(h.t) + 1, width: 2, height: Math.floor(h.h) - 2 } })).toString('base64'); return t.run(async (p) => { const i = new Image(); i.src = `data:image/png;base64,${p}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; return new Set(Array.from({ length: d.length / 4 }, (_, n) => d.slice(n * 4, n * 4 + 3).join())).size; }, png); };
  assert.deepEqual([await beside(Math.round(h.l) - 2), await beside(Math.round(h.r))], [1, 1]);
  // What scrolls may take less room for its edge later, as a page does on a phone; the page itself has none.
  await t.put(`<style>#s{padding:16px}@media (width < 600px){#s{padding:8px}}</style><div id="s" style="height:160px;overflow:auto">${LIST}</div>`); await t.wait(60); const stands = () => t.run(() => { const s = document.querySelector('#s'); s.scrollTop = 60; return document.querySelector('pro-list-head').getBoundingClientRect().top - s.getBoundingClientRect().top; });
  near(await stands(), 0, 0.6); await t.page.setViewportSize({ width: 420, height: 700 }); await t.wait(120); near(await stands(), 0, 0.6);
  await t.put(`${LIST}<div style="height:3000px"></div>`); await t.wait(60); near(await t.run(() => { scrollTo(0, 90); return document.querySelector('pro-list-head').getBoundingClientRect().top; }), 0, 0.6);
  // A list that scrolls by itself.
  await t.put(`${LIST.replace('<pro-list ', '<pro-list style="width:240px;height:160px;overflow:auto;padding:8px" ')}`); await t.wait(60); near(await t.run(() => { const l = document.querySelector('#l'); l.scrollTop = 60; return document.querySelector('pro-list-head').getBoundingClientRect().top - l.getBoundingClientRect().top; }), 0, 0.6); clean();
});

test('a level that is no number is a word, and a count may be a part of them', async () => {
  await t.put(`<pro-list><pro-line value="a" label="A" level="0.4" count="2/3"></pro-line><pro-line value="b" label="B" level=""></pro-line><pro-line value="c" label="C" level="Not allowed" count="4"></pro-line></pro-list><pro-badge count="2/3"></pro-badge><pro-panel heading="Effects" count="2/3"></pro-panel>`);
  assert.deepEqual([await seen(line('a'), '.level'), await seen(line('a'), '.word'), await inside(line('a'), '.count')], [true, false, '2/3']); assert.deepEqual([await seen(line('b'), '.level'), await inside(line('b'), '.word')], [false, '–']);
  assert.equal(await inside(line('c'), '.word'), 'Not allowed'); assert.match(await attr(line('c'), 'aria-label'), /Not allowed/); assert.equal(await t.get(line('c'), 'count'), 4); assert.deepEqual([await inside('pro-badge', '.n'), await inside('pro-panel', '.count')], ['2/3', '2/3']);
  await t.set(line('c'), { level: 0.7 }); await t.wait(20); assert.equal(await seen(line('c'), '.level'), true); await t.set(line('c'), { level: null, count: null }); await t.wait(20); assert.equal(await seen(line('c'), '.tail'), false); clean();
});

test('a value that is being worked out says so, with and without an earlier number', async () => {
  await t.put('<pro-value label="Loudness" value="-14.2" unit="LUFS" busy></pro-value><pro-value id="n" label="Peak" busy></pro-value>');
  assert.deepEqual([await seen('pro-value', 'pro-state'), await inside('pro-value', '.w'), await attr('pro-value', 'aria-busy')], [true, '−14', 'true']); assert.equal(await t.run(() => document.querySelector('#n').shadowRoot.querySelector('pro-state').getAttribute('aria-label')), 'Working');
  await t.set('#n', { value: '-1.0', busy: false }); await t.wait(20); assert.deepEqual([await seen('#n', 'pro-state'), await attr('#n', 'aria-busy')], [false, 'false']); clean();
});

// Jobs in one line, the time left worked out, and all messages gone at once.
test('jobs closed as a bar say the first by name, how far it is, and how many more', async () => {
  await t.put('<div id="w" style="width:200px"><pro-jobs as-bar><pro-progress label="Export of the interview, take 12.mov" value="42"></pro-progress><pro-progress label="Proxies" value="10"></pro-progress><pro-progress label="Transcript" state="waiting"></pro-progress></pro-jobs></div>'); await t.wait(40);
  assert.match(await inside('pro-jobs', '.name'), /^Export.*….*12\.mov$/); assert.deepEqual([await inside('pro-jobs', '.left'), await inside('pro-jobs', '.n')], ['42%', '+2']); assert.match(await label('pro-jobs', '.button'), /^Export of the interview, take 12\.mov, 42%\. Jobs: 3,/); assert.equal(await seen('pro-jobs', '.ring'), false);
  const w = await t.at('#w'), b = await t.at('pro-jobs', '.button'); assert.ok(b.r <= w.r + 0.5);
  await t.set('pro-progress[label=Proxies]', { state: 'failed', why: 'No room' }); await t.wait(40); assert.deepEqual([await inside('pro-jobs', '.name'), await inside('pro-jobs', '.left')], ['Proxies', 'Failed']);
  await t.click('pro-jobs', '.button'); await t.wait(80); assert.equal(await seen('pro-progress[label=Transcript]'), true); await t.key('Escape');
  await t.run(() => { for (const p of [...document.querySelectorAll('pro-progress')].slice(1)) p.remove(); }); await t.wait(40); assert.equal(await seen('pro-jobs', '.n'), false); await t.set('pro-jobs', { asBar: false }); await t.wait(40); assert.deepEqual([await seen('pro-jobs', '.ring'), await inside('pro-jobs', '.n')], [true, '1']); clean();
});

test('in a bar with little room the jobs keep their place, and only their name is shorter', async () => {
  await t.put('<div id="w" style="width:600px"><pro-bar kind="status"><pro-jobs slot="start" gives="never" as-bar><pro-progress label="Export of the interview" value="42"></pro-progress></pro-jobs><span slot="end" gives="never">24 fps</span></pro-bar></div>'); await width(600); assert.equal(await inside('pro-jobs', '.name'), 'Export of the interview');
  await width(220); const [b, j] = [await t.at('pro-bar'), await t.at('pro-jobs', '.button')]; assert.ok(j.w > 100 && j.r < b.r - 20, `${j.r} ${b.r}`); assert.match(await inside('pro-jobs', '.name'), /…/); assert.equal(await inside('pro-jobs', '.left'), '42%'); clean();
});

test('left="auto" works the time left out from how far it came, and never from nothing', async () => {
  await t.run(() => { const real = performance.now.bind(performance); window.ahead = 0; performance.now = () => real() + window.ahead; });
  await t.put('<pro-progress label="Export" value="0" left="auto"></pro-progress><pro-progress id="b" label="Reading" left="auto"></pro-progress><pro-progress id="c" label="Upload" value="50" left="auto"></pro-progress>');
  await t.run(() => { document.querySelector('#c').since = Date.now() - 600000; });
  const said = (sel) => inside(sel, '.t'), go = (ms, value) => t.run(async ([m, v]) => { window.ahead += m; const p = document.querySelector('pro-progress'); if (v === p.value) p.words(); else p.value = v; await 0; await 0; }, [ms, value]);
  await go(2000, 5); assert.equal(await said('pro-progress'), '5%'); await go(8000, 10); assert.match(await said('pro-progress'), /^10%, 2 min left$/); await go(10000, 50); assert.match(await said('pro-progress'), /^50%, 20 s left$/);
  // It stands still: what is left grows, and does not run out.
  await go(60000, 50); assert.match(await said('pro-progress'), /^50%, 1 min left$/); await t.run(() => document.querySelector('#c').words()); assert.match(await said('#c'), /^50%, 1\d:\d\d, 10 min left$|^50%, 10:\d\d, 10 min left$/); assert.equal(await said('#b'), '');
  await t.run(() => { delete performance.now; }); clean();
});

test('messages that are folded together go with one press, and the focus goes back to the work', async () => {
  await t.put('<button id="b">b</button><pro-toasts></pro-toasts>'); await t.focus('#b'); for (const w of ['A', 'B', 'C']) await say(w); assert.equal(await seen('pro-toasts', '.clear'), false); await say('D');
  assert.equal(await seen('pro-toasts', '.clear'), true); await t.key('F6', 'Tab', 'Enter'); await t.wait(60); assert.equal(await t.run(() => document.querySelectorAll('pro-notice').length), 0); assert.equal(await t.focused(), 'button#b');
  // Unfolded it stays at hand, and the app can do the same.
  for (const w of ['A', 'B', 'C', 'D of which there is a great deal more to be said than there is room for in one line']) await say(w); const [pile, stack] = [await t.at('pro-toasts', '.pile'), await t.at('pro-toasts', '.stack')]; assert.ok(pile.r <= stack.r + 0.5, `${pile.r} ${stack.r}`); await t.click('pro-toasts', '.more'); await t.wait(60); assert.equal(await seen('pro-toasts', '.clear'), true); await t.run(() => document.querySelector('pro-toasts').clear()); await t.wait(40); assert.equal(await t.run(() => document.querySelectorAll('pro-notice').length), 0); assert.equal(await seen('pro-toasts', '.stack'), false); clean();
});

// Panes: one alone, and a page that fills its tab.
test('one pane has the window alone, however deep it is, and the others come back as they were', async () => {
  await t.put('<pro-split id="o" size="30" style="width:600px;height:300px"><div slot="a">Bin</div><pro-split id="i" slot="b" down size="60" folds="b"><div slot="a" id="pic">Picture</div><div slot="b" id="time">Time</div></pro-split></pro-split>'); await hear('fold');
  const w = async (sel) => { const r = await t.at(sel); return [Math.round(r.w), Math.round(r.h)]; }, was = [await w('#pic'), await w('#time')];
  await t.run(() => document.querySelector('#o').alone(document.querySelector('#pic'))); await t.wait(40); assert.deepEqual(await w('#pic'), [599, 299]); assert.equal(await seen('#time'), false);
  await t.run(() => document.querySelector('#o').back()); await t.wait(40); assert.deepEqual([await w('#pic'), await w('#time')], was); assert.deepEqual((await heard()).map((h) => [h.value, h.open, h.alone]), [['b', false, true], ['a', false, true], ['b', true, false], ['a', true, false]]);
  // A pane that was away stays away, and `'a'` is the bin.
  await t.set('#i', { folded: 'b' }); await t.run(() => { const o = document.querySelector('#o'); o.alone('a'); }); await t.wait(40); assert.deepEqual(await w('#o > [slot=a]'), [599, 300]); await t.run(() => document.querySelector('#o').back()); await t.wait(40); assert.equal(await t.get('#i', 'folded'), 'b'); assert.equal(await t.get('#o', 'folded'), ''); clean();
});

test('a page of the tabs gives its height to what fills it, and one that is longer scrolls to its very end', async () => {
  await t.put('<pro-tabs value="a" style="width:300px;height:200px"><section tab="a" data-label="A"><pro-empty id="e" heading="Nothing"></pro-empty></section><section tab="b" data-label="B" style="padding:10px"><p id="p" style="height:400px;margin:0">long</p></section><section tab="c" data-label="C" style="display:grid"><i id="r1">1</i><i>2</i></section></pro-tabs>');
  const bar = 200 - await t.run(() => document.querySelector('pro-tabs').shadowRoot.querySelector('.top').offsetHeight), h = async (sel) => (await t.at(sel)).h; assert.equal(await h('#e'), bar); 
  await t.set('pro-tabs', { value: 'b' }); await t.wait(30); await over('pro-tabs'); await t.page.mouse.wheel(0, 900); await t.wait(200); const [p, tabs] = [await t.at('#p'), await t.at('pro-tabs')]; assert.ok(Math.abs(tabs.b - p.b - 10) < 1, `${tabs.b} ${p.b}`);
  // Each page keeps its place, and short rows are not spread out.
  await t.set('pro-tabs', { value: 'c' }); await t.wait(30); assert.ok(await h('#r1') < 30); await t.set('pro-tabs', { value: 'b' }); await t.wait(30); assert.equal((await t.at('#p')).b, p.b); clean();
});

test('a bar and the transport in it have one menu for what has no room', async () => {
  await t.put('<div id="w" style="width:700px"><pro-bar><pro-button slot="start" gives="never">Project</pro-button><pro-button id="snap" slot="start" icon="magnet" toggle label="Snap"></pro-button><pro-transport gives="never" parts="start play loop time length" length="64"></pro-transport><pro-button slot="end" gives="never">Adjust</pro-button></pro-bar></div>'); await hear('transport');
  const menus = async () => [await seen('pro-bar', '.more'), await t.run(() => !document.querySelector('pro-transport').shadowRoot.querySelector('pro-menu').hidden)]; await width(700); assert.deepEqual(await menus(), [false, false]);
  await width(270); assert.deepEqual(await menus(), [true, false]); assert.equal(await seen('pro-transport', '[data-part=loop]'), false);
  await t.click('pro-bar', '.more'); await t.wait(60); assert.equal(await t.page.getByRole('menuitemcheckbox', { name: 'Snap' }).count(), 1); await t.page.getByRole('menuitemcheckbox', { name: 'Loop' }).click(); assert.deepEqual((await heard()).map((x) => [x.do, x.to]), [['loop', true]]);
  await t.set('pro-transport', { loop: true }); await t.wait(40); await t.click('pro-bar', '.more'); await t.wait(60); assert.equal(await t.page.getByRole('menuitemcheckbox', { name: 'Loop' }).getAttribute('aria-checked'), 'true'); await t.key('Escape');
  await width(700); assert.deepEqual(await menus(), [false, false]); assert.equal(await seen('pro-transport', '[data-part=loop]'), true); clean();
});

test('in a bar a quiet button with a word looks like a button, and a sign alone is bare, also one whose word gave way', async () => {
  const bar = '<pro-bar style="width:420px"><pro-button slot="start" id="word" kind="quiet" label="Media" show-label gives="never"></pro-button><pro-button id="gives" kind="quiet" icon="copy" label="Duplicate" show-label></pro-button><pro-button slot="end" id="sign" kind="quiet" icon="undo" label="Undo"></pro-button></pro-bar>';
  // Whether a button has its word, and whether it has a plate and an edge that differ from what is around it.
  const looks = async () => {
    await t.page.mouse.move(890, 690); await t.wait(80); const out = [];
    for (const id of ['#word', '#gives', '#sign']) { const b = await t.at(id, 'button'), word = await t.run((q) => { const w = document.querySelector(q).shadowRoot.querySelector('.w'); return Boolean(w?.checkVisibility() && w.getBoundingClientRect().width > 1); }, id), [plate, edge, around] = await t.colours([[b.l + 4, b.y], [b.x, b.t + 0.5], [b.x, b.t - 2]], 1, 1), own = [!alike(plate, around, 3), !alike(edge, around, 12)]; out.push(`${word ? 'a word' : 'a sign'}, ${own.every(Boolean) ? 'as a button' : own.some(Boolean) ? 'by half' : 'bare'}`); } return out;
  };
  for (const scheme of ['graphite', 'paper']) {
    await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); await t.put(bar);
    for (const [w, gives] of [[420, 'a word, as a button'], [160, 'a sign, bare'], [420, 'a word, as a button']]) { await t.run((x) => { document.querySelector('pro-bar').style.width = `${x}px`; }, w); assert.deepEqual(await looks(), ['a word, as a button', gives, 'a sign, bare'], `${scheme}, ${w} wide`); }
  }
  clean();
});

// The way back out.
// Under each control of a bar, its middle and both ends, lies that control and nothing else.
const covered = () => t.run(() => { const bar = document.querySelector('pro-bar'), all = [...bar.children].flatMap((c) => [...(c.shadowRoot?.querySelectorAll('button') ?? [])].filter((b) => b.checkVisibility()).map((b) => [c, b])), more = bar.shadowRoot.querySelector('.more'); return [...all, [bar, more]].filter(([host, b]) => { const r = b.getBoundingClientRect(); return [0.1, 0.5, 0.9].some((k) => { const on = host.shadowRoot.elementFromPoint(r.x + r.width * k, r.y + r.height / 2); return !(on === b || b.contains(on)); }); }).map(([host, b]) => b.textContent.trim() || host.localName); });
test('where what is left has no room beside the … it closes up, or goes on to a second line', async () => {
  const { tap } = await fingers(320, 400);
  await t.put('<pro-bar><pro-segment slot="start" gives="never" bare label="View" value="a"><option value="a">Video</option><option value="b">Sound</option><option value="c">Ambient</option><option value="d">Controls</option></pro-segment><pro-button slot="end" icon="magnet" toggle on label="Snap"></pro-button><pro-button slot="end">Share the video</pro-button></pro-bar>'); await t.wait(80);
  assert.deepEqual(await covered(), []); const last = await t.at('pro-segment', '[value=d]'); await tap(last.r - 6, last.y); assert.equal(await t.get('pro-segment', 'value'), 'd');
  assert.ok(await reach('pro-bar', '.more', 'x') >= 44); assert.ok(await reach('pro-bar', '.more', 'y') >= 44);
  await t.put(`<pro-bar>${['Project', 'Record', 'Snap to grid', 'Export'].map((n) => `<pro-button gives="never">${n}</pro-button>`).join('')}<pro-button>Loop</pro-button></pro-bar>`); await t.wait(80); assert.deepEqual(await covered(), []);
  const [bar, first, end] = [await t.at('pro-bar'), await t.at('pro-button'), await t.at('pro-button:nth-of-type(4)')]; assert.ok(end.y > first.y + 30); assert.ok(end.b <= bar.b && (await t.at('pro-bar', '.more')).r <= bar.r); clean();
});
test('a row of choices that are signs goes on to another line in a bar without room, and is on one line again with it', async () => {
  const signs = ['select', 'cut', 'slip', 'hand', 'zoom', 'pen', 'text'], BAR = `<div id="w" style="width:700px"><pro-bar><pro-button gives="never">Cut</pro-button><pro-segment gives="never" bare label="Tool" value="select">${signs.map((v) => `<option value="${v}" data-icon="search">The ${v} tool</option>`).join('')}</pro-segment><pro-button slot="end" gives="never">Export</pro-button></pro-bar></div>`;
  // How many lines the choices stand on, and what of them is not whole inside the bar or lies under something.
  const look = () => t.run(() => {
    const bar = document.querySelector('pro-bar'), b = bar.getBoundingClientRect(), all = [...document.querySelector('pro-segment').shadowRoot.querySelectorAll('[role=radio]')], rects = all.map((x) => x.getBoundingClientRect());
    const out = all.filter((x, i) => { const r = rects[i], on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom || on?.localName !== 'pro-segment' || on.shadowRoot.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') !== x; });
    const ends = [...bar.querySelectorAll('pro-button')].filter((x) => { const r = x.getBoundingClientRect(); return r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom; });
    return { lines: new Set(rects.map((r) => Math.round(r.top))).size, out: [...out.map((x) => x.value), ...ends.map((x) => x.textContent)], high: Math.round(b.height) };
  });
  for (const touch of [false, true]) {
    if (touch) await fingers(720, 500); await t.put(BAR); await t.wait(80); const high = (await look()).high, went = {};
    for (const w of [700, 360, 300, 260, 230, 200, 230, 300, 700]) { await width(w); await t.wait(80); const { lines, out, high: now } = await look(), where = `${touch ? 'a finger' : 'a mouse'}, ${w} wide`; assert.deepEqual(out, [], `${where}: these stick out or are covered`); if (lines === 1) assert.equal(now, high, `${where}: the bar is as high as ever`); assert.equal(went[w] ??= lines, lines, `${where}: as it was on the way down`); }
    assert.equal(went[700], 1); assert.ok(went[200] > 1 && went[230] > 1);
  }
  clean();
});
test('a bar and the trail in it have one menu for what has no room', async () => {
  await t.put('<div id="w" style="width:700px"><pro-bar><pro-trail slot="start" gives="never" label="Where this is"><option value="1">Main cut</option><option value="2">Act one</option><option value="3">Interview</option></pro-trail><pro-button slot="end">Share</pro-button></pro-bar></div>'); await hear('pick'); await width(700); assert.equal(await seen('pro-bar', '.more'), false);
  const names = () => t.run(() => [...document.querySelector('pro-trail').shadowRoot.querySelectorAll('li:not([hidden]) :is(button, .now)')].map((b) => b.textContent)); await width(170); await t.wait(60); assert.deepEqual(await names(), ['Interview']);
  await t.click('pro-bar', '.more'); await t.wait(60); assert.deepEqual(await t.run(() => [...document.querySelector('pro-bar').pop.el.querySelectorAll('.item')].map((n) => n.textContent.trim())), ['Share', 'Main cut', 'Act one']); await t.page.getByRole('menuitem', { name: 'Main cut' }).click(); assert.deepEqual((await heard()).map((x) => x.value), ['1']);
  await width(700); await t.wait(60); assert.equal((await names()).length, 3); assert.equal(await seen('pro-bar', '.more'), false); clean();
});

const WAY = '<div id="w" style="width:700px"><pro-trail><option value="1">Main cut</option><option value="2">Act one</option><option value="3">Interview</option><option value="4">Titles, second version.mov</option></pro-trail></div>';
test('a trail goes back to the name that is pressed, by a click and by keys', async () => {
  await t.put(WAY); await hear('pick'); const names = () => t.run(() => [...document.querySelector('pro-trail').shadowRoot.querySelectorAll('li:not([hidden]) :is(button, .now)')].map((b) => b.textContent)); assert.deepEqual(await names(), ['Main cut', 'Act one', 'Interview', 'Titles, second version.mov']);
  assert.equal(await inside('pro-trail', '[aria-current=page]'), 'Titles, second version.mov'); await t.click('pro-trail', 'button[value="2"]'); await t.key('ArrowLeft', 'Enter'); assert.deepEqual((await heard()).map((h) => h.value), ['2', '1']);
  await t.run(() => { for (const o of [...document.querySelectorAll('option')].slice(1)) o.remove(); }); await t.wait(40); assert.deepEqual(await names(), ['Main cut']); clean();
});

test('a trail with little room keeps both ends, and has the names between in a menu', async () => {
  await t.put(WAY); await hear('pick'); const names = () => t.run(() => [...document.querySelector('pro-trail').shadowRoot.querySelectorAll('li:not([hidden]) :is(button, .now)')].map((b) => b.textContent)), wide = (n) => t.run(async (px) => { document.querySelector('#w').style.width = `${px}px`; await new Promise((r) => setTimeout(r, 60)); }, n);
  await wide(330); assert.deepEqual(await names(), ['Main cut', '…', 'Titles, second version.mov']); await t.click('pro-trail', 'pro-menu button'); await t.wait(80); await t.page.getByRole('menuitem', { name: 'Interview' }).click(); assert.deepEqual((await heard()).map((h) => h.value), ['3']);
  await wide(150); const [more, now] = await names(); assert.equal(more, '…'); assert.match(now, /^T.*….*\.mov$/); const box = await t.at('#w'), end = await t.at('pro-trail', '.now'); assert.ok(end.r <= box.r + 0.5); await wide(700); assert.equal((await names()).length, 4); clean();
});

// A log: what waits, what was thought of it, and the last line alone.
test('what waits to be read can be taken back, and reactions stand under it', async () => {
  await t.put('<pro-log label="Talk" style="height:240px"><pro-entry by="me" state="waiting">Cut the end<span slot="reactions" id="r">1</span></pro-entry></pro-log>'); await hear('take-back'); assert.equal(await seen('pro-entry', '.bad'), true); assert.match(await attr('pro-entry', 'aria-label'), /waits to be read/);
  const [r, x, b] = [await t.at('#r'), await t.at('pro-entry', '.text'), await t.at('pro-entry', '.bad')]; assert.ok(r.t >= x.b && b.t >= r.b); await t.click('pro-entry', '.back'); assert.deepEqual((await heard()).map((h) => h.text), ['Cut the end']);
  await t.set('pro-entry', { state: 'sent' }); await t.wait(30); assert.equal(await seen('pro-entry', '.back'), false); await t.set('pro-entry', { state: 'failed' }); await t.wait(30); assert.deepEqual([await seen('pro-entry', '.bad'), await seen('pro-entry', '.back'), await inside('pro-entry', '.bad span')], [true, false, 'Not sent']); clean();
});

test('a folded log is its last line, counts what came, and opens at its foot', async () => {
  await t.put(talk(30).replace('<pro-log ', '<pro-log open="false" noun="messages" ')); await t.wait(60); await hear('fold'); assert.ok((await t.at('pro-log')).h < 50); assert.equal(await inside('pro-log', '.last'), 'GraceLine 29 of what was said'); assert.equal(await inside('pro-log', '.many'), '');
  await t.run(() => { const e = Object.assign(document.createElement('pro-entry'), { by: 'them', label: 'Ada' }); e.textContent = 'Moved the title'; document.querySelector('pro-log').append(e); }); await t.wait(60); assert.deepEqual([await inside('pro-log', '.last'), await inside('pro-log', '.many')], ['AdaMoved the title', '1 new']);
  await t.focus('pro-log'); await t.click('pro-log', '.fold'); await t.wait(80); assert.equal(Math.round((await t.at('pro-log')).h), 200); assert.ok(await scrolled() < 2); assert.equal(await inside('pro-log', '.last'), 'Talk'); assert.equal(await inside('pro-log', '.many'), '');
  await t.key('Enter'); await t.wait(40); assert.ok((await t.at('pro-log')).h < 50); assert.deepEqual((await heard()).map((h) => h.open), [true, false]); clean();
});

// What is off, hidden or in the hand.
test('a line that is off keeps its star, its eye, its light, its name and its place, and says why', async () => {
  await t.put(`<pro-list stars moves show-names>${lines('a')}<pro-line value="x" label="Old take" disabled why="Its file is offline" removable switch></pro-line>${lines('b')}</pro-list>`); await hear('remove');
  for (const part of ['.star', '.eye', '.lamp', '.up', '.x']) { await quiet(); await t.click(line('x'), part); assert.deepEqual([part, await t.said()], [part, [{ type: 'refused', why: 'Its file is offline' }]]); }
  await t.run(() => document.querySelector('pro-line[value=x]').focus()); await quiet(); await t.key('Delete', 'F2', 'Alt+ArrowUp'); await t.wait(600); assert.deepEqual(await t.order(), ['refused', 'refused', 'refused']); assert.equal(await t.run(() => [...document.querySelectorAll('pro-line')].map((l) => l.value).join('')), 'axb');
  // A drag down the eyes goes past it, and so does ⌥ click.
  const [a, b] = [await t.at(line('a'), '.eye'), await t.at(line('b'), '.eye')]; await t.drag(a, b); assert.deepEqual(await t.run(() => [...document.querySelectorAll('pro-line')].map((l) => l.shown)), [false, true, false]);
  await t.page.keyboard.down('Alt'); await t.click(line('a'), '.eye'); await t.page.keyboard.up('Alt'); assert.equal(await t.get(line('x'), 'shown'), true); clean();
});

test('a line and a panel tell input as they change, then change, as a switch does', async () => {
  await t.put(`<pro-list stars>${lines('ab', 'switch')}</pro-list><pro-panel heading="Colour" switch></pro-panel>`);
  for (const [sel, part, prop] of [[line('a'), '.star', 'star'], [line('a'), '.eye', 'shown'], [line('a'), '.lamp', 'on'], ['pro-panel', '.lamp', 'on']]) { await quiet(); await t.click(sel, part); const now = await t.get(sel, prop); assert.deepEqual(await t.said(), [{ type: 'input', value: now, prop }, { type: 'change', from: { [prop]: !now }, to: { [prop]: now }, prop }]); }
  await quiet(); const [a, b] = [await t.at(line('a'), '.eye'), await t.at(line('b'), '.eye')]; await t.drag(a, b, { hold: true }); assert.deepEqual(await t.order(), ['input']); await t.key('Escape'); await t.page.mouse.up(); assert.deepEqual(await t.order(), ['input', 'input']); assert.deepEqual(await t.run(() => [...document.querySelectorAll('pro-line')].map((l) => l.shown)), [false, true]); clean();
});

test('a floating panel tells where it goes, is held no longer than the press, and undo tells it too', async () => {
  await t.put('<pro-panel floating heading="Scopes" x="300" y="200" w="240" h="160"><p>x</p></pro-panel>'); await undoing();
  for (const part of ['.fold', '.corner']) {
    await quiet(); await t.click('pro-panel', part); assert.deepEqual(await t.order().then((o) => o.filter((x) => x !== 'fold')), ['grab', 'release']); assert.equal(await t.get('pro-panel', 'held'), false); if (part === '.fold') await t.click('pro-panel', part);
    await quiet(); const p = await t.at('pro-panel', part), was = await t.get('pro-panel', 'place'); await t.dragBy(p, 30, 40); let said = await t.said(); assert.deepEqual([said[0].type, said[1].type, said.at(-2).type, said.at(-1).type], ['grab', 'input', 'change', 'release']); assert.equal(said.at(-1).changed, true); assert.equal(said[1].prop, 'place');
    const now = await t.get('pro-panel', 'place'); assert.notDeepEqual(now, was); await quiet(); await t.run(() => past.undo()); assert.deepEqual(await t.get('pro-panel', 'place'), was); assert.deepEqual(await t.said(), [{ type: 'input', value: was, prop: 'place' }]);
    await quiet(); const q = await t.at('pro-panel', part); await t.dragBy(q, 30, 40, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); said = await t.said(); assert.deepEqual([said.at(-2), said.at(-1).type, said.some((s) => s.type === 'change')], [{ type: 'input', value: was, prop: 'place' }, 'release', false]);
  }
  await quiet(); await t.run(() => document.querySelector('pro-panel').shadowRoot.querySelector('.fold').focus()); await t.key('ArrowRight', 'ArrowRight'); await t.wait(600); assert.deepEqual(await t.order(), ['grab', 'input', 'input', 'change', 'release']); clean();
});

test('the line of a split tells its change before it is let go, by the pointer and by keys', async () => {
  await t.put(SPLIT('')); const a = await t.at('pro-split', '.line'); await t.dragBy(a, 40, 0); let o = await t.said(); assert.deepEqual([o[0].type, o.at(-2).type, o.at(-1).type, o.at(-1).changed], ['grab', 'change', 'release', true]);
  await quiet(); await t.key('Tab'); await t.run(() => document.querySelector('pro-split').shadowRoot.querySelector('.line').focus()); await t.key('ArrowRight'); await t.wait(600); assert.deepEqual(await t.order(), ['grab', 'input', 'change', 'release']);
  // ⌥ click is a double click here as well.
  await quiet(); const b = await t.at('pro-split', '.line'); await t.page.keyboard.down('Alt'); await t.page.mouse.click(b.x, b.y); await t.page.keyboard.up('Alt'); assert.equal(await t.get('pro-split', 'size'), 240); clean();
});

test('the line between two panes leaves a button beside it all of its room', async () => {
  const two = '<div style="width:380px"><pro-split down size="50" style="height:240px"><div slot="a">a</div><div slot="b"><pro-tabs value="a"><section tab="a" data-label="One">1</section><section tab="b" data-label="Two">2</section></pro-tabs></div></pro-split></div>';
  await t.put(two); const tab = await t.at('pro-tabs', '[role=tab]:nth-of-type(2)'), l = await t.at('pro-split', '.line'), size = () => t.get('pro-split', 'size');
  await t.page.mouse.move(tab.x, tab.t + 20); await t.page.mouse.move(tab.x, tab.t + 6); assert.equal(await t.run(([x, y]) => document.elementFromPoint(x, y).localName, [tab.x, tab.t + 6]), 'pro-tabs'); await t.page.mouse.down(); await t.page.mouse.up(); assert.equal(await t.get('pro-tabs', 'value'), 'b');
  // Where there is nothing to press it is taken from as far as before, on both sides, and on itself.
  for (const [x, dy] of [[300, 9], [tab.x, -9], [tab.x, 0]]) { const y = (await t.at('pro-split', '.line')).y, was = await size(); await t.page.mouse.move(x, y + dy + 3); await t.dragBy({ x, y: y + dy }, 0, 24); assert.ok(Math.abs(await size() - was) > 5, `${x} ${dy}`); await t.set('pro-split', { size: 50 }); await t.wait(30); }
  // Under a finger too, which comes without a movement before it.
  const f = await fingers(); await t.put(two); const b = await t.at('pro-tabs', '[role=tab]:nth-of-type(2)'), m = await t.at('pro-split', '.line'); await f.tap(b.x, m.y + 12); await t.wait(60); assert.equal(await t.get('pro-tabs', 'value'), 'b');
  await quiet(); await f.slide([b.x, m.y - 18], [b.x, m.y - 58]); assert.ok(await size() < 40, String(await size())); assert.equal((await t.said('change')).length, 1); await f.slide([300, (await t.at('pro-split', '.line')).y + 18], [300, 150]); assert.equal((await t.said('change')).length, 2); void l; clean();
});

test('the name of a line that is hidden or off is read, in both schemes', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await t.put(`<div data-pro-scheme="${scheme}" style="background:var(--pro-ground)"><pro-list value="s"><pro-line value="s" label="A" shown="false"></pro-line><pro-line value="h" label="A" icon="eye" shown="false"></pro-line><pro-line value="d" label="A" detail="B" disabled></pro-line><pro-line value="o" label="A" switch on="false"></pro-line><pro-line value="z" label="A"></pro-line></pro-list></div>`);
    const plain = await contrast(line('z'), '.name'); for (const v of ['s', 'h', 'd', 'o']) { const c = await contrast(line(v), '.name'); assert.ok(c >= 4.5 && c < plain, `${scheme} ${v} ${c} of ${plain}`); } assert.ok(await contrast(line('h'), '.kind') < await contrast(line('h'), '.name'));
  }
  clean();
});

test('under a finger every tool of a line is seen, and what folds, puts back or switches is 44 across', async () => {
  const f = await fingers();
  await t.put('<pro-list label="A"><pro-line value="a" label="Voice"><pro-button slot="tools" icon="mute" toggle on label="Mute"></pro-button><pro-button id="lock" slot="tools" icon="lock" toggle label="Lock"></pro-button></pro-line><pro-line value="b" label="Effects" parent><pro-line value="c" label="Echo"></pro-line></pro-line></pro-list><pro-panel heading="Colour" switch changed><pro-button slot="tools" icon="copy" label="Copy"></pro-button><pro-row label="Exposure" changed><pro-slider value="1"></pro-slider></pro-row></pro-panel>');
  assert.equal(await seen('#lock'), true); assert.equal(await t.style('#lock', '', 'opacity'), '1');
  for (const [sel, part, w, h] of [[line('b'), '.fold', 44, 44], ['pro-panel', '.dot', 44, 40], ['pro-panel', '.lamp', 42, 40], ['pro-row', '.dot', 42, 40]]) { const [x, y] = [await reach(sel, part, 'x'), await reach(sel, part, 'y')]; assert.ok(x >= w && y >= h, `${sel} ${part} ${x} by ${y}`); }
  await t.open(); await t.put('<pro-panel heading="Colour" changed><pro-button slot="tools" icon="copy" label="Copy"></pro-button></pro-panel>'); assert.ok(await reach('pro-panel', '.dot', 'x') >= 24); void f; clean();
});

test('of a long list only the lines are drawn again that something changed of', async () => {
  await t.put(`<pro-list label="Many">${Array.from({ length: 600 }, (_, i) => `<pro-line value="${i}" label="${i}"></pro-line>`).join('')}</pro-list>`); await t.wait(30);
  await t.run(() => { const p = customElements.get('pro-line').prototype, { draw } = p; window.drawn = 0; p.draw = function again() { window.drawn += 1; return draw.call(this); }; });
  const drew = async (fn) => { await t.run(() => { window.drawn = 0; }); await t.run(fn); await t.wait(60); return t.run(() => window.drawn); };
  await t.set('pro-list', { value: '3' }); await t.wait(30); assert.ok(await drew(() => { document.querySelector('pro-list').value = '400'; }) <= 4); assert.equal(await attr(line('400'), 'aria-selected'), 'true'); assert.equal(await attr(line('3'), 'aria-selected'), 'false');
  assert.ok(await drew(() => { const l = document.createElement('pro-line'); Object.assign(l, { value: 'new', label: 'New' }); document.querySelector('pro-list').append(l); }) <= 4);
  // What is the list's own is still taken over by all of them.
  assert.ok(await drew(() => { document.querySelector('pro-list').eyes = false; }) >= 600); assert.equal(await seen(line('7'), '.eye'), false); await t.run(() => { document.querySelector('pro-line[value="7"]').setAttribute('depth', 1); }); await t.wait(40); assert.equal(await attr(line('8'), 'role'), 'treeitem'); clean();
});

test('a state has one sign and one word wherever it stands, and one nobody knows says itself', async () => {
  const sign = (sel, part = 'pro-state') => t.run(([s, p]) => { const el = document.querySelector(s), x = p ? el.shadowRoot.querySelector(p) : el; return [x.shadowRoot.querySelector('.m').innerHTML, getComputedStyle(x).getPropertyValue('--c')]; }, [sel, part]);
  for (const is of ['missing', 'failed', 'done', 'warning', 'waiting', 'paused']) {
    await t.put(`<pro-state is="${is}"></pro-state><pro-list>${lines('a', `state="${is}"`)}</pro-list><pro-progress label="A" value="4" state="${is}"></pro-progress><pro-notice kind="${is}">x</pro-notice><pro-entry foldable heading="A" state="${is}"></pro-entry>`); const one = await sign('pro-state', '');
    for (const [sel, part] of [['pro-line', '.tail pro-state'], ['pro-progress'], ['pro-entry', '.fold pro-state'], ...(/warning|failed|done/.test(is) ? [['pro-notice']] : [])]) assert.deepEqual([sel, await sign(sel, part)], [sel, one]);
  }
  // Two words for the same thing are the same thing.
  for (const [a, b] of [['working', 'busy'], ['good', 'done'], ['error', 'failed']]) { await t.put(`<pro-state id="a" is="${a}"></pro-state><pro-state id="b" is="${b}"></pro-state>`); assert.deepEqual([await label('#a'), await sign('#a', '')], [await label('#b'), await sign('#b', '')]); }
  await t.put('<pro-progress label="A" value="4" state="working"></pro-progress><pro-notice kind="error">x</pro-notice>'); assert.equal(await inside('pro-progress', '.t'), '4%'); assert.equal((await sign('pro-notice'))[1], await t.run(() => getComputedStyle(document.body).getPropertyValue('--pro-danger')));
  await t.put('<pro-state is="archived"></pro-state><pro-list><pro-line value="a" label="A" state="archived"></pro-line></pro-list>'); assert.deepEqual([await label('pro-state'), await inside('pro-state', '.word'), await seen('pro-state', '.word')], ['Archived', 'Archived', true]); clean();
});

test('what is missing has the same sign on a clip, a pad, a device, a picture, a chip and a tile as in a list', async () => {
  await t.put(`<pro-state is="missing"></pro-state><pro-timeline length="20" zoom="20" style="width:500px;height:160px"><pro-lane label="A"><pro-clip label="A" start="2" end="14" missing></pro-clip></pro-lane></pro-timeline><pro-pad-button label="A" state="missing"></pro-pad-button><pro-device label="A" missing="Not here"></pro-device>
    <pro-stage style="width:300px;height:200px"><pro-box label="A" x="10" y="10" w="80" h="80" missing></pro-box></pro-stage><pro-chip state="missing">A</pro-chip><pro-tiles style="width:300px"><pro-tile value="a" label="A" state="missing"></pro-tile></pro-tiles>`); await t.wait(80);
  const unlike = await t.run(() => { const d = (n) => n?.querySelector('svg')?.innerHTML, one = d(document.querySelector('pro-state').shadowRoot); return Object.entries({ 'pro-clip': '.signs, .name', 'pro-pad-button': '.is', 'pro-device': '.says', 'pro-box': '.away', 'pro-chip': '', 'pro-tile': '' }).filter(([s, p]) => { const r = document.querySelector(s).shadowRoot; return ![...(p ? r.querySelectorAll(p) : [r])].some((n) => [...n.querySelectorAll('svg')].some((x) => x.innerHTML === one)); }).map(([s]) => s); });
  assert.deepEqual(unlike, []); clean();
});

test('what failed has the cross, a warning the triangle and what waits its ring on everything that shows them', async () => {
  // Each is asked for the drawings it has, and one of them is that of the state beside a word.
  const has = (is, where) => t.run(([is, where]) => { const m = document.createElement('pro-state'); m.is = is; document.body.append(m); const one = m.shadowRoot.querySelector('svg').innerHTML; m.remove(); return where.filter(([s, p]) => { const el = document.querySelector(s); return ![...(el.shadowRoot ?? el).querySelectorAll(`${p} svg`)].some((x) => x.innerHTML === one); }).map(([s]) => s); }, [is, where]);
  await t.put(`<pro-button id="b" failed="It broke">Send</pro-button><pro-switch id="s" label="A" failed="It broke"></pro-switch><pro-switch id="z" label="A" state="failed"></pro-switch><pro-chip id="c" state="failed">A</pro-chip><pro-device label="A" failed="It broke"></pro-device><pro-text id="x" label="A" wrong="It is taken"></pro-text><pro-field id="f" label="A" wrong="Too much"></pro-field><pro-transport parts="record" record-state="refused"></pro-transport>
    <pro-jobs><pro-progress label="A" state="failed"></pro-progress><pro-progress label="B" value="4"></pro-progress></pro-jobs><pro-tiles style="width:300px"><pro-tile value="a" label="A" state="failed"></pro-tile></pro-tiles><pro-timeline length="20" zoom="20" style="width:500px;height:160px"><pro-lane label="A"><pro-clip label="A" start="2" end="14" failed="It broke"></pro-clip></pro-lane></pro-timeline>`); await t.wait(80);
  assert.deepEqual(await has('failed', [['#b', '.i'], ['#s', '.word'], ['#z', '.word'], ['#c', '.state_'], ['pro-device', '.says'], ['pro-transport', '[data-part=record]'], ['pro-tile', '.off'], ['pro-clip', '.signs']]), []);
  assert.deepEqual(await has('warning', [['#x', '.wrong-why'], ['#f', '.under']]), [], 'what is wrong with a value did not fail: nothing was done with it');
  assert.deepEqual(await t.run(() => { const b = document.querySelector('pro-jobs').shadowRoot.querySelector('.bad'); return [b.localName, b.is]; }), ['pro-state', 'failed']);
  // It is red wherever it stands alone, or it would be the cross that closes.
  assert.equal(await drawn('#b', '.i', 'color'), await t.run(() => { const p = document.createElement('p'); p.style.color = 'var(--pro-danger)'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; }));
  await t.put(`<pro-switch id="z" label="A" state="warning"></pro-switch><pro-chip id="c" state="warning">A</pro-chip><div id="i"></div>`); await t.run(() => { document.querySelector('#i').innerHTML = window.ui.icon('warning'); });
  assert.deepEqual(await has('warning', [['#z', '.word'], ['#c', '.state_'], ['#i', '']]), []);
  await t.put(`<pro-switch id="z" label="A" state="waiting"></pro-switch><pro-chip id="c" state="waiting">A</pro-chip><pro-pad-button label="A" state="waiting"></pro-pad-button><pro-tiles style="width:300px"><pro-tile value="a" label="A" state="waiting"></pro-tile></pro-tiles>`); await t.wait(80);
  assert.deepEqual(await has('waiting', [['#z', '.word'], ['#c', '.state_'], ['pro-pad-button', '.is'], ['pro-tile', '.off']]), []); clean();
});

test('a state has one word, whatever an app calls it, and works has one word on everything', async () => {
  const names = ['good', 'done', 'error', 'failed', 'working', 'missing', 'unknown', 'live', 'recording', 'locked'], word = (is) => t.run((is) => { const m = document.createElement('pro-state'); m.is = is; document.body.append(m); const w = m.getAttribute('aria-label'); m.remove(); return w; }, is);
  for (const is of names) {
    await t.put(`<pro-switch label="A" state="${is}"></pro-switch><pro-chip state="${is}">A</pro-chip>`); const one = await word(is);
    for (const [sel, part] of [['pro-switch', '.word .state'], ['pro-chip', '.state_ .state']]) assert.deepEqual([is, sel, await said(sel, part, 'aria-label'), await said(sel, part, 'title')], [is, sel, one, one]);
    assert.match(await said('pro-chip', '.main', 'aria-label'), new RegExp(`, ${one}$`, 'i'), is);
  }
  assert.equal(await word('good'), 'Done');
  await t.put('<pro-panel heading="A" busy></pro-panel><pro-device label="A" busy></pro-device><pro-stage busy style="width:200px;height:120px"></pro-stage><pro-transport parts="play" busy></pro-transport><pro-value label="A" busy></pro-value>'); await t.wait(700);
  assert.deepEqual([await inside('pro-panel', '.instead .t'), await inside('pro-device', '.sum'), await inside('pro-stage', '.told span'), await said('pro-transport', '[data-part=play]', 'aria-label'), await said('pro-value', 'pro-state', 'aria-label')], Array(5).fill('Working')); clean();
});

test('a box whose words all fit lets a finger scroll the page, and one that scrolls keeps it still', async () => {
  const f = await fingers();
  for (const [html, more] of [['<pro-pages style="height:200px"><section page="a" heading="A"><p>One</p></section></pro-pages>', 'section'], ['<pro-log label="A" style="height:200px"><pro-entry by="them">One</pro-entry></pro-log>', 'pro-log']]) {
    await t.put(`<div style="height:100px"></div>${html}<div style="height:2000px"></div>`); await t.wait(60); await t.run(() => scrollTo(0, 0)); await f.slide([200, 250], [200, 130]); await t.wait(80); assert.ok(await t.run(() => scrollY) > 60, html);
    await t.run((s) => { scrollTo(0, 0); const x = document.createElement(s === 'pro-log' ? 'pro-entry' : 'div'); x.style.height = '900px'; x.style.display = 'block'; document.querySelector(s).append(x); }, more); await t.wait(80); assert.equal(await t.run(() => getComputedStyle((document.querySelector('pro-pages') ?? document.querySelector('pro-log')).shadowRoot.querySelector('.in')).overscrollBehaviorY), 'contain');
  }
  await t.put('<pro-history style="height:300px"></pro-history>'); assert.equal(await t.style('pro-history', '.in', 'overscrollBehaviorY'), 'auto'); clean();
});

test('what is set later counts: where a drawer comes over, which pane folds, and where a card stands', async () => {
  await t.put('<pro-drawer id="d" label="Mixer" below="100"><p>x</p></pro-drawer>'); assert.equal(await attr('#d', 'over'), null); await t.set('#d', { below: 5000 }); await t.wait(30); assert.ok(await attr('#d', 'over')); await t.set('#d', { below: 100 }); await t.wait(30); assert.equal(await attr('#d', 'over'), null);
  await t.put(SPLIT('')); await t.set('pro-split', { foldUnder: 2000 }); await t.wait(30); assert.equal(await seen('pro-split', '.line'), false); await t.set('pro-split', { foldUnder: 0 }); await t.wait(30); assert.equal(await seen('pro-split', '.line'), true);
  await t.put('<div style="padding:200px 300px"><pro-popover heading="Grid"><p>x</p></pro-popover></div>'); await t.set('pro-popover', { side: 'right' }); await t.run(() => { const b = document.createElement('button'); b.slot = 'open'; b.textContent = 'Open'; document.querySelector('pro-popover').append(b); }); await t.wait(30);
  assert.deepEqual([await attr('pro-popover button', 'aria-haspopup'), await attr('pro-popover button', 'aria-expanded')], ['dialog', 'false']); await t.click('pro-popover button'); await t.wait(40); const [b, f] = [await t.at('pro-popover button'), await t.at('pro-popover', '.float')]; assert.ok(f.l >= b.r, `${f.l} ${b.r}`); clean();
});

test('the button of a drawer says what it opens at that moment, the drawer opens there with that name, and a page a person turned to stays until something else is chosen', async () => {
  await t.put(`<pro-bar><pro-button id="opens" kind="quiet" data-pro-opens="d" label="Project settings" show-label></pro-button></pro-bar>
    <pro-timeline id="tl" length="20" zoom="20" style="height:200px;width:520px"><pro-lane label="Camera"><pro-clip id="shot" label="Shot" start="1" end="6"></pro-clip></pro-lane><pro-lane label="Titles"><pro-clip id="name" label="Name" start="2" end="9"></pro-clip></pro-lane></pro-timeline>
    <pro-drawer id="d" below="5000" for="tl" label="Project settings" label-page="{page} settings"><pro-tabs id="pages" value="project">${['Project', 'Camera', 'Titles'].map((n) => `<section tab="${n.toLowerCase()}" data-label="${n}"><p>All of the ${n.toLowerCase()}</p></section>`).join('')}</pro-tabs></pro-drawer>`); await t.wait(80);
  const press = async (sel, part) => { await t.click(sel, part); await t.wait(80); }, button = async () => (await inside('#opens', 'button', 'innerText')).trim(), shows = () => t.run(() => { const d = document.querySelector('#d'); return d.matches(':popover-open') ? `${d.shadowRoot.querySelector('.label-text').innerText}: ${[...d.querySelectorAll('p')].filter((p) => p.checkVisibility()).map((p) => p.innerText)}` : 'nothing'; });
  assert.equal(await button(), 'Project settings'); await press('#shot', '.name'); assert.equal(await button(), 'Camera settings'); assert.equal(await shows(), 'nothing');
  await press('#opens'); assert.equal(await shows(), 'Camera settings: All of the camera');
  // Turned by hand it says so, and stays while that clip is worked on.
  await press('#pages', '.tab:nth-child(1)'); assert.equal(await shows(), 'Project settings: All of the project'); await t.dragBy(await t.at('#shot', '.name'), 30, 0); await press('#shot', '.name'); assert.equal(await shows(), 'Project settings: All of the project'); assert.equal(await button(), 'Camera settings');
  await press('#name', '.name'); assert.equal(await shows(), 'Titles settings: All of the titles'); assert.equal(await button(), 'Titles settings');
  // Closed and opened again it begins at what is chosen.
  await press('#pages', '.tab:nth-child(2)'); assert.equal(await shows(), 'Camera settings: All of the camera'); await press('#opens'); assert.equal(await button(), 'Titles settings'); await press('#opens'); assert.equal(await shows(), 'Titles settings: All of the titles'); clean();
});

// A phone that lays a page out says another width of its window than the page has, and nothing when that is over.
test('a pane folds by the width of the page, also while the window says another', async () => {
  await fingers(820, 1180); await t.run(() => Object.defineProperty(window, 'innerWidth', { get: () => 927, configurable: true }));
  await t.put(SPLIT('fold-under="900"')); await t.wait(40); assert.equal(await seen('pro-split', '.line'), false); assert.equal(await t.run(() => document.querySelector('[slot=b]').getBoundingClientRect().width), 600);
  await t.put(SPLIT('fold-under="800"')); await t.wait(40); assert.equal(await seen('pro-split', '.line'), true); clean();
});

test('an empty place takes its words, and what it accepts, later too', async () => {
  await t.put('<pro-empty style="height:200px" heading="Nothing"></pro-empty>'); await hear('place'); assert.equal(await seen('pro-empty', '.t'), false); await t.run(() => { const e = document.querySelector('pro-empty'); e.append('Drop a file here'); e.accepts = 'audio/*'; }); await t.wait(40); assert.equal(await seen('pro-empty', '.t'), true);
  const drop = (type) => t.run((k) => { const d = new DataTransfer(); d.items.add(new File(['x'], 'a', { type: k })); const e = document.querySelector('pro-empty'); for (const n of ['dragenter', 'dragover', 'drop']) e.dispatchEvent(new DragEvent(n, { dataTransfer: d, bubbles: true, cancelable: true })); }, type); await drop('video/mp4'); await drop('audio/wav'); assert.equal((await heard()).length, 1); clean();
});

test('whose steps are shown is chosen as any of a few, and the bar of a step is quiet till the focus is there', async () => {
  await t.put('<pro-history style="height:300px;width:240px"></pro-history>'); await worked(); await t.wait(60); await t.run(() => h.undo()); await t.wait(40); await quiet(); const bar = () => t.style('pro-history', '.here', 'boxShadow'), rest = await bar();
  await t.page.getByRole('radio', { name: 'Agent' }).click(); await t.wait(40); assert.equal(await t.get('pro-history', 'who'), 'Agent'); assert.deepEqual(await t.said('change', 'input'), []); assert.notEqual(await bar(), rest); clean();
});
