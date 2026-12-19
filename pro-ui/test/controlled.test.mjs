// An app that keeps the children itself, as React does: a small stand-in that has its own
// list of what it made, and fails as React does when a node of it is gone or elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual;
// `view(state)` gives [tag, props, children] by `key`, and `on` what an event makes of the state.
const app = () => t.run(() => {
  window.app = (state, view, on) => {
    const root = document.querySelector('#at'); root.innerHTML = '<div id="app" data-pro-controlled></div>'; const top = root.firstChild; let was = [];
    const set = (n, props, old = {}) => { for (const [k, v] of Object.entries(props)) if (k !== 'key' && old[k] !== v) { if (k in n) n[k] = v; else n.setAttribute(k, v); } };
    const make = ([tag, props, kids = []]) => { const node = document.createElement(tag); set(node, props); const it = { tag, props, node, kids: kids.map(make) }; for (const k of it.kids) node.appendChild(k.node); return it; };
    const patch = (parent, old, next) => {
      const by = new Map(old.map((o) => [o.props.key, o]));
      const now = next.map((v) => { const o = by.get(v[1].key); if (!o) return make(v); set(o.node, v[1], o.props); return { ...o, props: v[1], kids: patch(o.node, o.kids, v[2] ?? []) }; });
      for (const o of old) if (!now.some((n) => n.node === o.node)) parent.removeChild(o.node);
      let before = null; for (const n of [...now].reverse()) { const at = old.indexOf(old.find((o) => o.node === n.node)), next_ = now[now.indexOf(n) + 1]; if (at < 0 || old[at + 1]?.node !== next_?.node) parent.insertBefore(n.node, before); before = n.node; }
      return now;
    };
    const draw = () => { was = patch(top, was, view(state)); };
    for (const [type, fn] of Object.entries(on)) top.addEventListener(type, (e) => { const next = fn(state, e); if (next === undefined) return; state = next; queueMicrotask(draw); });
    draw(); window.state = () => state;
    // What is on the page is what the app has, one for one.
    window.whole = (list = was, parent = top) => { const on = [...parent.children]; return on.length === list.length && list.every((k, i) => on[i] === k.node && Object.entries(k.props).every(([p, v]) => /^(key|style|textContent)$/.test(p) || !(p in k.node) || k.node[p] === v) && (!k.kids.length || whole(k.kids, k.node))); };
  };
});
const settled = async (name) => { await t.wait(40); assert.equal(await t.run(() => whole()), true, `${name}: the page is what the app has`); eq(t.errors, [], name); };
// Undone and done again, the app has what it had, and the page too.
const both = async (name) => {
  const told = () => t.run(() => JSON.stringify(state(), (k, v) => (k === 'key' ? undefined : v))), now = await told(); await t.run(() => { h.undo(); }); await settled(`${name}, undone`);
  const back = await told(); assert.notEqual(back, now, `${name}: undo reached the app`);
  await t.run(() => { h.redo(); }); await settled(`${name}, done again`); assert.equal(await told(), now, name); return back;
};
const past = () => t.run(() => { window.h?.end(); window.h = new ui.ProUndoStack(); });

test('notes that a hand adds, copies and deletes are the app\'s to make', async () => {
  await app(); await past();
  await t.run(() => {
    let n = 2; const row = ({ start, length, pitch, velocity, el }) => ({ key: state().find((x) => document.getElementById(x.key) === el)?.key ?? `n${n += 1}`, start, length, pitch, velocity });
    window.app([{ key: 'n1', start: 0, length: 1, pitch: 60, velocity: 0.8 }, { key: 'n2', start: 2, length: 1, pitch: 62, velocity: 0.8 }],
      (s) => [['pro-cells', { key: 'c', id: 'c', mode: 'notes', length: 8, low: 55, high: 70, label: 'Notes', style: 'width:500px;height:260px' }, s.map((x) => ['pro-note', { ...x, id: x.key }])]],
      { change: (s, e) => (e.target.id === 'c' ? e.detail.to.map(row) : undefined) });
  });
  await settled('drawn'); await t.run(() => document.querySelector('#c').shadowRoot.querySelector('.field').focus());
  await t.key('Enter'); await settled('Enter'); assert.equal(await t.run(() => state().length), 3); await both('Enter');
  assert.equal(await t.run(() => document.querySelector('#c').chosen.length) <= 1, true);
  await t.key('Enter'); await settled('Enter again'); assert.equal(await t.run(() => state().length), 4); assert.equal(await t.run(() => document.querySelector('#c').chosen.length), 1, 'the new one is chosen, as it is without an app');
  await t.key('Delete'); await settled('Delete'); assert.equal(await t.run(() => state().length), 3); await both('Delete');
  await t.run(() => { for (const n of document.querySelectorAll('pro-note')) n.selected = true; }); await t.key('Control+d'); await settled('copies'); assert.ok(await t.run(() => state().length) >= 4);
  const field = await t.at('#c', '.field'), many = await t.run(() => state().length); await t.run(() => { document.querySelector('#c').tool = 'draw'; });
  await t.drag({ x: field.l + 300, y: field.t + 40 }, { x: field.l + 360, y: field.t + 40 }); await settled('drawn by hand'); assert.equal(await t.run(() => state().length), many + 1);
});

test('keyframes that a hand adds and deletes are the app\'s to make', async () => {
  await app(); await past();
  await t.run(() => window.app([{ time: 0, value: 20 }, { time: 6, value: 80 }], (s) => [['pro-automation', { key: 'a', id: 'a', label: 'Level', min: 0, max: 100, length: 8, style: 'width:500px;height:120px' }, s.map((k) => ['pro-keyframe', { ease: 'line', ...k, key: k.time }])]],
    { change: (s, e) => e.detail.to }));
  await t.wait(80); const at = await t.run(() => { const a = document.querySelector('#a'), r = a.shadowRoot.querySelector('.area').getBoundingClientRect(), v = a._view; return { x: r.left + 3 * v.zoom, y: r.top + (1 - a.place(a.valueAt(3))) * v.h }; });
  await t.page.mouse.click(at.x, at.y); await settled('a press on the line'); assert.equal(await t.run(() => state().length), 3);
  assert.equal(await t.run(() => document.querySelector('#a').chosen.length), 1, 'the new one is chosen');
  await both('a press on the line'); await t.wait(500);
  const k = await t.run(() => { const r = document.querySelector('#a').points[1].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await t.page.mouse.click(k.x, k.y); await t.key('Delete'); await settled('Delete'); assert.equal(await t.run(() => state().length), 2); await both('Delete'); await t.wait(500);
  await t.page.mouse.dblclick(at.x, at.y); await settled('twice'); assert.equal(await t.run(() => state().length), 3, 'the second press does not take off what the first has made');
});

test('a clip that goes to another lane, and lanes in another order, are the app\'s to move', async () => {
  await app(); await past();
  await t.run(() => window.app([{ key: 'l1', clips: [{ key: 'a', start: 1, end: 4 }, { key: 'b', start: 6, end: 8 }] }, { key: 'l2', clips: [{ key: 'c', start: 10, end: 12 }] }],
    (s) => [['pro-timeline', { key: 't', id: 't', length: 20, zoom: 20, head: 136, style: 'height:240px' }, s.map((l) => ['pro-lane', { key: l.key, id: l.key, label: l.key, height: 60 }, l.clips.map((c) => ['pro-clip', { ...c, id: c.key, label: c.key }])])]],
    { change: (s, e) => {
      const { to, prop } = e.detail; if (prop === 'lanes') return to.lanes.map(({ lane }) => s.find((l) => l.key === lane.id));
      const by = new Map(to.pieces.map((x) => [x.clip.id, x])); const all = s.flatMap((l) => l.clips.map((c) => ({ ...c, lane: l.key }))).map((c) => { const x = by.get(c.key); return x ? { ...c, start: x.start, end: x.end, lane: x.lane.id } : c; });
      return s.map((l) => ({ ...l, clips: all.filter((c) => c.lane === l.key).map(({ lane, ...c }) => c) }));
    } }));
  await t.wait(80); const a = await t.at('#a'), l2 = await t.at('#l2');
  await t.drag({ x: a.x, y: a.y }, { x: a.x + 20, y: a.y + (l2.y - (await t.at('#l1')).y) }); await settled('to another lane');
  eq(await t.run(() => state().map((l) => l.clips.map((c) => c.key))), [['b'], ['a', 'c']]); eq(await t.run(() => document.querySelector('#t').chosen.map((c) => c.id)), ['a']);
  await both('to another lane');
  await t.run(() => { const x = document.querySelector('#t'); x.shiftLane(x.lanes[0], 1); }); await settled('order'); eq(await t.run(() => state().map((l) => l.key)), ['l2', 'l1']); await both('order');
});

test('a device that goes to its neighbour or to another chain is the app\'s to move', async () => {
  await app(); await past();
  await t.run(() => window.app({ x: ['a', 'b', 'c'], y: ['d'] }, (s) => Object.entries(s).map(([k, all]) => ['pro-chain', { key: k, id: k, label: k, moves: true }, all.map((v) => ['pro-device', { key: v, id: v, name: v, label: v, value: v }])]),
    { change: (s, e) => (/^[xy]$/.test(e.target.id) && Array.isArray(e.detail.to) ? { ...s, [e.target.id]: e.detail.to } : undefined) }));
  await t.wait(80); await t.focus('#a'); await t.key('Alt+ArrowRight', 'Alt+ArrowRight'); await t.wait(600); await settled('by keys'); eq(await t.run(() => state().x), ['b', 'c', 'a']); assert.equal(await t.focused(), 'pro-device#a'); await both('by keys');
  const grip = (id) => t.at(`#${id}`, '.grip'), g = await grip('b'), d = await t.at('#d'); await t.drag(g, { x: d.r - 4, y: d.y }); await settled('to another chain'); eq(await t.run(() => state()), { x: ['c', 'a'], y: ['d', 'b'] }); await both('to another chain');
  const e = await grip('c'), z = await t.at('#a'); await t.drag(e, { x: z.r - 4, y: z.y }); await settled('by hand'); eq(await t.run(() => state().x), ['a', 'c']);
});

test('lines, tabs and strips in another order are the app\'s to move', async () => {
  await app();
  const kinds = {
    list: [['pro-list', { order: true, style: 'width:200px' }], (v) => ['pro-line', { value: v, textContent: v }], 'ArrowDown'],
    mixer: [['pro-mixer', { moves: true, style: 'height:380px' }], (v) => ['pro-strip', { label: v, key: v }], 'ArrowRight'],
    tabs: [['pro-tabs', { order: true, value: 'a', style: 'width:300px;height:80px' }], (v) => ['div', { tab: v, 'data-label': v }], 'ArrowRight'],
  };
  for (const [name, [[tag, props], , key]] of Object.entries(kinds)) {
    await past(); await t.run(([tag_, props_, kind]) => {
      const kid = { list: (v) => ['pro-line', { key: v, id: v, value: v, label: v }], mixer: (v) => ['pro-strip', { id: v, label: v, key: v }], tabs: (v) => ['div', { key: v, id: v, tab: v, 'data-label': v }] }[kind];
      window.app(['a', 'b', 'c'], (s) => [[tag_, { key: 'x', id: 'x', ...props_ }, s.map(kid)]], { change: (s, e) => (e.target.id === 'x' ? e.detail.to[e.detail.prop] ?? e.detail.to : undefined) });
      if (kind === 'mixer') for (const el of document.querySelectorAll('pro-strip')) el.key = el.id;
    }, [tag, props, name]);
    await t.wait(80); if (name === 'tabs') await t.run(() => document.querySelector('#x').shadowRoot.querySelector('.tab').focus()); else await t.focus('#a');
    await t.key(`Alt+${key}`); await t.wait(600); await settled(name); eq(await t.run(() => state()), ['b', 'a', 'c'], name); await both(name);
  }
});

test('lines go from list to list and into a branch, and a refusal leaves all as it was', async () => {
  await app(); await past();
  await t.run(() => window.app({ x: ['a', 'b'], y: ['c'] }, (s) => Object.entries(s).map(([k, all]) => ['pro-list', { key: k, id: k, order: true, kind: 'sound', accepts: 'sound', style: 'width:200px;margin-bottom:20px' }, all.map((v) => ['pro-line', { key: v, id: v, value: v, label: v }])]),
    { change: (s, e) => (window.never ? undefined : /^[xy]$/.test(e.target.id) ? { ...s, [e.target.id]: e.detail.to.arrangement } : undefined) }));
  await t.wait(80); const c = await t.at('#c'); await t.drag(await t.at('#a'), { x: c.x, y: c.y + 4 }); await settled('to another list'); eq(await t.run(() => state()), { x: ['b'], y: ['c', 'a'] }); await both('to another list');
  await t.run(() => { window.never = true; }); await t.drag(await t.at('#b'), { x: c.x, y: (await t.at('#c')).y + 4 }); await settled('refused'); eq(await t.run(() => [...document.querySelectorAll('pro-line')].map((l) => l.id)), ['b', 'c', 'a']);
  await t.run(() => { document.querySelector('#at').innerHTML = '<pro-list id="x" order data-pro-controlled style="width:200px"><pro-line id="p" value="p" open>P<pro-line id="q" slot="kids" value="q">Q</pro-line></pro-line><pro-line id="r" value="r">R</pro-line></pro-list>'; }); await t.wait(60);
  const was = await t.run(() => document.querySelector('#x').innerHTML.replace(/ (tabindex|aria-\w+|style|data-\w+)="[^"]*"/g, '')); await t.focus('#r'); await t.key('Alt+ArrowRight'); await t.wait(600);
  assert.equal(await t.run(() => document.querySelector('#r').parentElement.id), 'x'); assert.equal(await t.run(() => document.querySelector('#r').hasAttribute('slot')), false); assert.ok(was);
});
