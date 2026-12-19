// One vocabulary: the same word means the same thing on every element.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';
const t = onPage();
const eq = assert.deepEqual;

// ---- color
const EIGHT = ['<pro-clip id="x" label="A" start="0" end="4"></pro-clip>', '<pro-lane id="x" label="A"></pro-lane>', '<pro-mark id="x" time="1" label="A"></pro-mark>', '<pro-automation id="x" label="A"></pro-automation>',
  '<pro-strip id="x" label="A"></pro-strip>', '<pro-pad-button id="x" label="A" state="playing"></pro-pad-button>', '<pro-chip id="x">A</pro-chip>', '<pro-button id="x">A</pro-button>', '<pro-line id="x" label="A"></pro-line>'];
test('a colour is one of the eight by its number or one of the app, on every element that has one', async () => {
  await t.put('<i id="is"></i>');
  const seen = await t.run(async (all) => {
    const is = (c) => { const i = document.querySelector('#is'); i.style.color = c; return getComputedStyle(i).color; }, out = {};
    for (const html of all) {
      document.querySelector('#at').insertAdjacentHTML('beforeend', html); const x = document.querySelector('#x'), found = [];
      for (const [value, css] of [['3', 'var(--pro-clip-3)'], [9, 'var(--pro-clip-1)'], ['#ff8800', '#ff8800'], ['var(--pro-good)', 'var(--pro-good)']]) {
        x.color = value; await new Promise((r) => setTimeout(r));
        const parts = [x, ...x.shadowRoot.querySelectorAll('*')].flatMap((el) => [el.style.background, ...['--c', '--m', '--lane-colour', '--line-colour'].map((k) => el.style.getPropertyValue(k))]).filter(Boolean);
        found.push(parts.some((p) => is(p) === is(css)));
      }
      out[x.localName] = found; x.remove();
    }
    return out;
  }, EIGHT);
  eq(Object.entries(seen).filter(([, ok]) => !ok.every(Boolean)), []);
});
test('the words on a clip are black or white, whichever is read on the colour of the app', async () => {
  await t.put('<pro-clip id="a" label="A" start="0" end="4" color="#ffee88"></pro-clip><pro-clip id="b" label="B" start="0" end="4" color="#102040"></pro-clip>');
  const on = (id) => t.run((i) => { const el = document.querySelector(i), s = document.createElement('i'); s.style.color = 'var(--on)'; el.shadowRoot.append(s); const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(s).color; c.fillRect(0, 0, 1, 1); s.remove(); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }, id);
  eq(await on('#a'), [0, 0, 0]); eq(await on('#b'), [255, 255, 255]);
});
test('a canvas draws in a colour of the app too', async () => {
  await t.put('<div id="c" style="width:20px;height:20px;--mine:#0000ff"></div>');
  eq(await t.run(async () => {
    const { canvas, tint, inkFor } = window.ui, host = document.querySelector('#c'), out = [], c = canvas(host, { draw: (ctx, { colour }) => { for (const k of [tint(2), tint('#ff0000'), 'var(--mine)', 'red', inkFor('#ffff00')]) { ctx.fillStyle = '#123456'; ctx.fillStyle = colour(k); out.push(ctx.fillStyle); } } });
    host.append(c.el); await new Promise((r) => setTimeout(r, 80)); const two = getComputedStyle(host).getPropertyValue('--pro-clip-2').trim(); return [out[0] === two, ...out.slice(1, 4), out[4] !== '#123456'];
  }), [true, '#ff0000', '#0000ff', '#ff0000', true]);
});

// ---- What an app can refuse
test('an app can keep a tab that is closed', async () => {
  await t.put('<pro-tabs value="a"><div tab="a" data-closes>A</div><div tab="b" data-closes>B</div></pro-tabs>');
  eq(await t.run(() => { const tabs = document.querySelector('pro-tabs'), no = (e) => e.preventDefault(); tabs.addEventListener('close-tab', no); tabs.close('a'); const kept = tabs.value; tabs.removeEventListener('close-tab', no); tabs.close('a'); return [kept, tabs.value]; }), ['a', 'b']);
});

// ---- open, close() and closed
const OPENS = {
  'pro-dialog': '<pro-dialog id="x" heading="A"><p>x</p></pro-dialog>', 'pro-popover': '<pro-popover id="x" heading="A"><pro-button slot="open">Open</pro-button><p>x</p></pro-popover>',
  'pro-picker': '<pro-picker id="x" label="A"><pro-button slot="open">Open</pro-button><pro-item value="a">One</pro-item></pro-picker>', 'pro-menu': '<pro-menu id="x"><pro-button slot="open">Open</pro-button><pro-item value="a">One</pro-item></pro-menu>',
  'pro-palette': '<pro-palette id="x"><pro-item value="a">One</pro-item></pro-palette>', 'pro-keys-sheet': '<pro-keys-sheet id="x"></pro-keys-sheet>', 'pro-drawer': '<pro-drawer id="x" below="5000" open label="A"><p>x</p></pro-drawer>', 'pro-notice': '<pro-notice id="x" removable>Hello</pro-notice>',
};
test('what opens is open or not by one property, and says once and only itself that it closed, and how', async () => {
  for (const [name, html] of Object.entries(OPENS)) {
    await t.put(`<div id="around">${html}</div>`);
    const seen = await t.run(async () => {
      const x = document.querySelector('#x'), soon = () => new Promise((r) => setTimeout(r, 60)), heard = [], around = [];
      x.addEventListener('closed', (e) => heard.push(e.detail)); document.querySelector('#around').addEventListener('closed', () => around.push(1));
      const out = {}, shown = () => x.open;
      x.open = false; await soon(); heard.length = 0; out.off = shown();
      x.open = true; await soon(); out.set = shown(); x.open = false; await soon(); out.unset = shown();
      x.show(); await soon(); out.show = shown(); x.close(); await soon(); out.close = shown();
      return { ...out, heard: heard.map((d) => [d.how, d.value]), around: around.length };
    });
    eq(seen, { off: false, set: true, unset: false, show: true, close: false, heard: [['button', null], ['button', null]], around: 0 }, name);
  }
});
test('how it closed is escape, outside, button or picked', async () => {
  const how = async (name, act) => {
    await t.put(OPENS[name]); await t.run(() => { const x = document.querySelector('#x'); window.ended = []; x.addEventListener('closed', (e) => window.ended.push([e.detail.how, e.detail.value])); x.show(); }); await t.wait(300);
    await act(); await t.wait(60); return t.run(() => window.ended);
  };
  for (const name of ['pro-dialog', 'pro-popover', 'pro-picker', 'pro-menu', 'pro-palette', 'pro-keys-sheet']) eq(await how(name, () => t.key('Escape')), [['escape', null]], name);
  for (const name of ['pro-dialog', 'pro-popover', 'pro-picker', 'pro-menu', 'pro-palette', 'pro-keys-sheet']) eq(await how(name, () => t.page.mouse.click(5, 690)), [['outside', null]], name);
  for (const name of ['pro-picker', 'pro-menu', 'pro-palette']) eq(await how(name, () => t.key('ArrowDown', 'Enter')), [['picked', 'a']], name);
  eq(await how('pro-notice', () => t.click('#x', '.close')), [['button', null]]);
});
test('a message tells that it closed, and the place it stood in with its name', async () => {
  await t.put('<pro-toasts></pro-toasts>');
  eq(await t.run(async () => {
    const p = document.querySelector('pro-toasts'), heard = []; p.addEventListener('closed', (e) => heard.push([e.detail.how, e.detail.value, e.detail.notice.localName]));
    p.say('One', { id: 'a' }).close(); p.say('Two', { id: 'b' }); await new Promise((r) => setTimeout(r, 30)); p.notices[0].close(); p.close(); return [heard, p.notices.length];
  }), [[['button', 'a', 'pro-notice'], ['button', 'b', 'pro-notice']], 0]);
});
test('folding is open or not everywhere, and told with what it is', async () => {
  await t.put('<div style="width:600px"><pro-timeline length="60"><pro-lane id="lane" label="A" controls="fold"></pro-lane></pro-timeline><pro-device id="device" value="eq" kind="EQ"></pro-device><pro-panel id="panel" heading="P" open><p>x</p></pro-panel></div>');
  for (const id of ['lane', 'device', 'panel']) {
    assert.equal(await t.get(`#${id}`, 'open'), true, id); await t.click(`#${id}`, '.fold'); await t.wait(40); assert.equal(await t.get(`#${id}`, 'open'), false, id);
    const { open, value } = (await t.said('fold')).at(-1); eq({ open, value }, { open: false, value: id === 'device' ? 'eq' : id });
  }
});

// ---- What an event holds
const CHANGES = [
  ['pro-line', '<pro-list stars><pro-line id="x" value="a">A</pro-line></pro-list>', '.star', 'star'], ['pro-line', '<pro-list><pro-line id="x" value="a">A</pro-line></pro-list>', '.eye', 'shown'],
  ['pro-panel', '<pro-panel id="x" heading="P" switch><p>x</p></pro-panel>', '.lamp', 'on'], ['pro-device', '<pro-device id="x" value="eq" kind="EQ"></pro-device>', '.power', 'on'],
  ['pro-lane', '<pro-timeline><pro-lane id="x" label="A" controls="mute"></pro-lane></pro-timeline>', '[data-do=mute], .mute', 'muted'], ['pro-strip', '<pro-strip id="x" label="A"></pro-strip>', '[data-k=muted]', 'muted'],
  ['pro-lfo', '<pro-lfo id="x"></pro-lfo>', '.power', 'on'], ['pro-automation', '<pro-timeline><pro-lane label="A"></pro-lane><pro-automation id="x" label="Volume" show-head></pro-automation></pro-timeline>', '.eye', 'on'],
];
test('with the name of a property a change has what was and what is under that name, and restore takes either', async () => {
  for (const [name, html, press, prop] of CHANGES) {
    await t.put(`<div style="width:700px">${html}</div>`); const was = await t.get('#x', prop); await t.run(() => { if (!window.raw) for (const type of ['change', 'input']) document.addEventListener(type, (e) => window.raw.push([type, e.detail])); window.raw = []; });
    await t.run((s) => document.querySelector('#x').shadowRoot.querySelector(s).click(), press); await t.wait(30);
    const raw = await t.run(() => window.raw), [type, d] = raw.at(-1) ?? []; eq([type, d.from, d.to, d.prop], ['change', { [prop]: was }, { [prop]: !was }, prop], name); assert.equal(raw.filter(([x]) => x === 'change').length, 1, name);
    const [again, now] = await t.run((from) => { window.raw = []; document.querySelector('#x').restore(from); return window.raw[0]; }, d.from); eq([again, now.prop, now.value], ['input', prop, was], name); assert.equal(await t.get('#x', prop), was, name);
  }
});
test('what is chosen is told with the last one and with all, by its id', async () => {
  await t.put('<div style="width:700px"><pro-timeline><pro-lane id="l" label="A"><pro-clip id="a" label="A" start="0" end="5"></pro-clip><pro-clip id="b" label="B" start="6" end="9"></pro-clip></pro-lane></pro-timeline><pro-stage id="s" style="height:200px"><pro-box id="p"></pro-box><pro-box id="q"></pro-box></pro-stage></div>');
  eq(await t.run(() => {
    const out = [], tl = document.querySelector('pro-timeline'), s = document.querySelector('#s'), id = (x) => x?.id; document.addEventListener('choose', ({ detail: d }) => out.push([d.value, d.values, d.clips?.map(id) ?? d.boxes.map(id), d.lanes?.map(id) ?? id(d.box)]));
    tl.pick(document.querySelector('#b')); tl.pick(document.querySelector('#a'), { add: true }); tl.pickLane(document.querySelector('#l')); tl.choose(null); s.choose(document.querySelector('#q')); s.choose(document.querySelector('#p'), true); return out;
  }), [['b', ['b'], ['b'], []], ['a', ['a', 'b'], ['a', 'b'], []], ['l', ['l'], ['a', 'b'], ['l']], [null, [], [], ['l']], ['q', ['q'], ['q'], 'q'], ['p', ['p', 'q'], ['p', 'q'], 'p']]);
});

// ---- One name, one thing
test('no element hides what every element of the page has', async () => {
  // What does the same and more: the focus goes on to what is in it, words come at the end of what is
  // said, and `closest` leaves out what is not alive yet.
  // And WebKit gives every element a `cue`, which it reads only in the words over a film.
  const same = ['focus', 'append', 'closest', 'constructor', 'cue'];
  eq(await t.run((but) => Object.entries(window.ui.names).flatMap(([name, C]) => {
    const out = []; for (let p = C.prototype; p !== HTMLElement.prototype; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) if (k in HTMLElement.prototype && !but.includes(k)) out.push(`${name}.${k}`);
    return out;
  }), same), []);
});
test('no attribute has the name of a method, and an element that tries is told', async () => {
  eq(await t.run(() => Object.entries(window.ui.names).flatMap(([name, C]) => Object.keys(C.props).filter((k) => { for (let p = C.prototype; p; p = Object.getPrototypeOf(p)) if (typeof Object.getOwnPropertyDescriptor(p, k)?.value === 'function') return true; return false; }).map((k) => `${name}.${k}`))), []);
  assert.match(await t.run(() => { class Two extends window.ui.ProElement { static props = { tilt: 0 }; tilt() {} } try { Two.define('pro-two'); return ''; } catch (err) { return err.message; } }), /`tilt` of pro-two/);
});
test('what is yes or no on one element is no word and no number on another', async () => {
  const kinds = await t.run(() => { const all = {}; for (const [name, C] of Object.entries(window.ui.names)) for (const [k, v] of Object.entries(C.props)) ((all[k] ??= {})[typeof v === 'boolean' ? 'yes' : 'other'] ??= []).push(name); return all; });
  // These two take a yes and words on every element that has them.
  eq(Object.entries(kinds).filter(([k, x]) => x.yes && x.other && !['busy', 'missing'].includes(k)), []);
});
test('no element writes a private field of the core', async () => {
  // Every field that the two classes of the core write, looked for in the code of what is made from them.
  eq(await t.run(() => {
    const { ProElement, ValueElement, names } = window.ui, wrote = (C) => new Set([...String(C).matchAll(/this\.(_\w+)\s*(?:\?\?|\|\|)?=(?![=>])/g)].map((m) => m[1])), all = wrote(ProElement), more = wrote(ValueElement);
    return [all.size > 3 && more.size > 3, ...new Set(Object.values(names).flatMap((C) => { const out = []; for (let K = C; K !== ProElement && K !== ValueElement; K = Object.getPrototypeOf(K)) for (const k of wrote(K)) if (all.has(k) || (more.has(k) && C.prototype instanceof ValueElement)) out.push(`${C.name}.${k}`); return out; }))];
  }), [true]);
});
test('what the page does with any element it can do with these', async () => {
  await t.put('<pro-list id="l"><pro-line value="a">A</pro-line></pro-list><pro-timeline length="60"><pro-lane label="A"><pro-clip id="c" label="A" start="0" end="4"></pro-clip></pro-lane></pro-timeline>');
  eq(await t.run(() => { const l = document.querySelector('#l'), c = document.querySelector('#c'), n = () => document.createElement('i'); l.remove(); c.before(n()); c.after(n(), n()); return [l.isConnected, [...c.parentElement.children].map((x) => x.localName)]; }), [false, ['i', 'pro-clip', 'i', 'i']]);
});
test('a sound with a look of its own is scrolled as any other', async () => {
  await t.put('<pro-wave id="w" look="bars" zoom="40" length="100" style="width:600px"></pro-wave>'); const p = await t.at('#w'); await t.page.mouse.move(p.x, p.y);
  await t.page.mouse.wheel(0, 200); await t.wait(60); near(await t.get('#w', 'from'), 5, 0.5);
  await t.run(() => document.querySelector('#w').reveal(50)); assert.ok(await t.get('#w', 'from') > 40); await t.run(() => document.querySelector('#w').scrollFrom(10)); near(await t.get('#w', 'from'), 10, 0.01); eq(t.errors, []);
});
test('a display is drawn by the paint that the app gave it, which is what it gives back', async () => {
  await t.put('<pro-display id="d" label="D"></pro-display>');
  eq(await t.run(async () => { const d = document.querySelector('#d'); let n = 0; const f = () => { n += 1; }; d.paint = f; d.label = 'E'; await new Promise((r) => setTimeout(r, 80)); return [d.paint === f, n > 0, d.$('.box').getAttribute('aria-label') ?? d.getAttribute('aria-label')]; }), [true, true, 'E']);
});

// ---- busy, missing, and what else takes words
const WORK = ['pro-button', 'pro-switch', 'pro-select', 'pro-text', 'pro-list', 'pro-tiles', 'pro-picker', 'pro-panel', 'pro-file', 'pro-stage', 'pro-device', 'pro-transport', 'pro-dialog'];
test('what is at work is so with yes and with words, by the attribute and by the property', async () => {
  for (const name of WORK) {
    eq(await t.run(async (n) => {
      const host = document.querySelector('#at'), wait = () => new Promise((r) => setTimeout(r)), out = []; host.innerHTML = `<${n} id="x" busy label="A" heading="A"></${n}>`; const x = document.querySelector('#x'); await wait();
      out.push(x.busy); x.setAttribute('busy', 'Reading the file'); out.push(x.busy); x.setAttribute('busy', 'false'); await wait(); out.push(x.busy, x.hasAttribute('busy')); x.busy = 'Still reading'; await wait(); out.push(x.getAttribute('busy')); x.busy = true; out.push(x.getAttribute('busy')); x.busy = false; out.push(x.hasAttribute('busy')); return out;
    }, name), [true, 'Reading the file', false, false, 'Still reading', '', false], name);
  }
});
test('the words of what is at work are seen or said', async () => {
  const heard = (n, more = '') => t.run(async ([name, m]) => {
    document.querySelector('#at').innerHTML = `<${name} id="x" label="A" heading="A" open ${m} busy="Reading the file" style="width:300px"></${name}>`; await new Promise((r) => setTimeout(r, 420));
    const x = document.querySelector('#x'), all = [x], out = []; while (all.length) { const el = all.pop(); if (el.hidden) continue; out.push(el.getAttribute?.('aria-label') ?? '', ...[...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.data)); all.push(...el.children, ...(el.shadowRoot?.children ?? [])); } return out.some((s) => s.includes('Reading the file'));
  }, [n, more]);
  for (const [name, more] of [['pro-button'], ['pro-switch'], ['pro-text'], ['pro-list'], ['pro-tiles'], ['pro-panel'], ['pro-file'], ['pro-device'], ['pro-transport'], ['pro-dialog'], ['pro-picker', 'inline']]) assert.equal(await heard(name, more), true, name);
  // A button that says nothing of it keeps its width, and one with words shows them.
  await t.put('<pro-button id="a" busy>Save</pro-button><pro-button id="b" busy="Saving">Save</pro-button><pro-device id="d" label="Warm" busy="Loading" style="width:260px"></pro-device>');
  eq([await t.style('#a', '.w', 'visibility'), await t.style('#b', '.w', 'visibility'), await t.style('#d', '.sum', 'visibility'), (await t.at('#d', '.sum')).w > 40], ['hidden', 'visible', 'visible', true]);
});
test('notes made in one place stand in another', async () => {
  await t.put('<pro-timeline length="8" zoom="60"><pro-lane label="A" height="96"><pro-clip id="c" label="A" start="0" end="8"></pro-clip></pro-lane></pro-timeline><pro-cells id="n" mode="notes" length="8" label="N"><pro-note start="1" length="2" pitch="60"></pro-note></pro-cells>');
  const inked = () => t.run(async () => { await new Promise((r) => setTimeout(r, 80)); const c = document.querySelector('#c').shadowRoot.querySelector('canvas'); if (!c?.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 40; return n; });
  assert.equal(await inked(), 0); eq(await t.run(() => { const n = document.querySelector('#n').notes; document.querySelector('#c').notes = n; return n.map(({ start, length, pitch }) => [start, length, pitch]); }), [[1, 2, 60]]); assert.ok(await inked() > 50);
});
test('a time that is changed can be undone and explained, with its own way of writing', async () => {
  await t.put('<pro-time id="t" label="In" value="5" units="timecode" fps="25"></pro-time><pro-knob id="k" label="Cutoff" value="5"></pro-knob><pro-info></pro-info>');
  eq(await t.run(() => { const h = new window.ui.ProUndoStack(), el = document.querySelector('#t'); el.change(20); return [h.done.map((s) => s.label), el.format(20), el.units]; }), [['In 00:05:00 to 00:20:00'], '00:20:00', 'timecode']);
  const p = await t.at('#t'); await t.page.mouse.move(p.x, p.y); await t.wait(400); assert.match(await t.run(() => document.querySelector('pro-info').shadowRoot.querySelector('.about').textContent), /In/); eq(t.errors, []);
  eq(await t.run(() => { const k = document.querySelector('#k'), el = document.querySelector('#t'); k.format = (v) => `${v} bananas`; el.format = (v) => `${v} s`; return [k.text, el.format(3)]; }), ['5 bananas', '3 s']);
});
test('`label` is read and can be written over, `value` or `id` is which one it is, and a device has a kind', async () => {
  await t.put('<pro-device id="d" value="eq1" kind="Equaliser" label="Warm"></pro-device><pro-mixer id="m"><pro-strip id="voice" label="Voice"></pro-strip></pro-mixer>');
  for (const [sel, part, was] of [['#d', '.head', 'Warm'], ['#voice', '.name', 'Voice']]) {
    await t.focus(sel); await t.run(([s]) => document.querySelector(s).rename(), [sel]); await t.wait(30); await t.page.keyboard.type('Mine'); await t.key('Enter'); await t.wait(30);
    const c = (await t.said('change')).at(-1); eq([c.from, c.to, c.prop], [{ label: was }, { label: 'Mine' }, 'label'], sel); assert.ok(part);
  }
  eq(await t.run(() => [document.querySelector('#d').kind, document.querySelector('#d').value, document.querySelector('#voice').key]), ['Equaliser', 'eq1', 'voice']);
  await t.run(() => document.querySelector('#m').setLevels({ voice: 0.5 }));
});
test('a lane that is folded has no joins drawn over it', async () => {
  await t.put('<pro-timeline id="tl" length="20" zoom="40" cuts style="width:700px"><pro-lane id="a" label="A"><pro-clip label="1" start="0" end="4" offset="1" source="9"></pro-clip><pro-clip label="2" start="4" end="8" offset="1" source="9"></pro-clip></pro-lane></pro-timeline>'); await t.wait(80);
  const joins = () => t.run(() => document.querySelector('#tl').shadowRoot.querySelectorAll('.join, .seam, .cut').length), open = await joins(); assert.ok(open > 0);
  await t.set('#a', { open: false }); await t.wait(80); assert.equal(await joins(), 0);
});

// ---- Keys of the page
test('the keys of undo stand in the sheet of keys and in the help, as every other key', async () => {
  await t.put('<pro-keys-sheet id="s"></pro-keys-sheet><pro-help></pro-help>'); await t.run(() => { window.h = new window.ui.ProUndoStack(); document.querySelector('#s').show(); }); await t.wait(60);
  const lines = await t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('.line')].map((l) => `${l.querySelector('.t').textContent} ${l.querySelector('pro-keycap').keys}`)); for (const l of ['Undo mod+z', 'Redo mod+shift+z, ctrl+y']) assert.ok(lines.includes(l), `${l} in ${lines}`);
  assert.deepEqual(await t.run(() => window.ui.pageKeys().entries.filter((e) => !e.label).map((e) => e.keys)), []); await t.run(() => window.h.end());
});
test('the keys of a palette, the help and the sheet of keys are written as every other key, and stand in the sheet and the help', async () => {
  await t.put('<pro-palette id="p" keys="mod+j"><pro-item value="fit">Fit</pro-item></pro-palette><pro-help id="i" keys="f1" ask-keys="mod+shift+h"></pro-help><pro-keys-sheet id="s" keys="mod+shift+k"></pro-keys-sheet><pro-text id="x" label="T"></pro-text>');
  const open = (id) => t.get(id, 'open'); await t.key('Control+k'); assert.equal(await open('#p'), false); await t.key('Control+j'); assert.equal(await open('#p'), true); await t.key('Control+j'); assert.equal(await open('#p'), false);
  await t.focus('#x'); await t.key('Control+j'); assert.equal(await open('#p'), true); await t.key('Escape'); await t.key('?'); assert.equal(await open('#s'), false); await t.run(() => document.activeElement.blur());
  await t.key('F1'); assert.equal(await t.get('#i', 'on'), true); await t.key('F1'); assert.equal(await t.get('#i', 'on'), false); await t.key('Control+Shift+H'); assert.equal(await open('#i'), true); await t.key('Escape'); assert.equal(await open('#i'), false);
  await t.key('Control+Shift+K'); assert.equal(await open('#s'), true); await t.wait(60);
  const lines = await t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('.line')].map((l) => `${l.querySelector('.t').textContent} ${l.querySelector('pro-keycap').keys}`)); for (const l of ['Commands mod+j', 'Explain what is pointed at f1', 'How do I…? mod+shift+h', 'Keys mod+shift+k']) assert.ok(lines.includes(l), `${l} in ${lines}`);
  await t.key('Escape'); await t.set('#p', { keys: '' }); await t.wait(30); await t.key('Control+j'); assert.equal(await open('#p'), false);
});

// ---- A form
test('a switch and a check that are off post nothing, or what the page asks for', async () => {
  await t.put('<form><pro-switch name="a"></pro-switch><pro-switch name="b" on></pro-switch><pro-check name="c"></pro-check><pro-check name="d" on></pro-check><pro-switch name="e" off-value="0"></pro-switch><pro-check name="f" off-value="0"></pro-check><pro-switch name="g" on value="yes" off-value="no"></pro-switch><pro-check name="h" mixed off-value="0"></pro-check></form>');
  const sent = () => t.run(() => Object.fromEntries(new FormData(document.querySelector('form')))); eq(await sent(), { b: '1', d: '1', e: '0', f: '0', g: 'yes' });
  await t.set('[name=g]', { on: false }); await t.set('[name=c]', { on: true }); await t.wait(20); eq(await sent(), { b: '1', c: '1', d: '1', e: '0', f: '0', g: 'no' });
});

// ---- Nothing is left of a name from before
test('no element reads something of itself that nobody has', async () => {
  // What an app may set, or what is only there while it is needed.
  const MAY = ['pro-field format', 'pro-button _asks', 'pro-item _asks', 'pro-pad-button _at', 'pro-strip u', 'pro-stage end', 'pro-scrub waits', 'pro-ask check', 'pro-tabs _dragged', 'pro-palette table', 'pro-entry _first', 'pro-entry _day'];
  const lost = await t.run(async () => {
    const out = new Set(), at = document.querySelector('#at');
    for (const [name, C] of Object.entries(window.ui.names)) {
      const el = document.createElement(name); at.append(el); await new Promise((r) => requestAnimationFrame(r));
      let all = ''; for (let K = C; K !== HTMLElement; K = Object.getPrototypeOf(K)) all += K;
      const set = new Set([...all.matchAll(/this\.([\w$]+)\s*(?:(?:\?\?|\|\||[-+*\/])?=(?!=)|\+\+|--)/g)].map((m) => m[1]));
      for (const [, k] of String(C).matchAll(/\bthis\.([\w$]+)/g)) if (!(k in el) && !set.has(k)) out.add(`${name} ${k}`);
      el.remove();
    }
    return [...out];
  });
  eq(lost.filter((x) => !MAY.includes(x)), []);
});
test('the CSS of an element asks for no attribute that it does not have', async () => {
  // A sheet that several share may name what only one of them has. The code sets some that are no property,
  // and what a line or a tile stands in sets `aimed` and `list` on it.
  eq(await t.run(() => {
    const OF_ALL = /^(data-.*|aria-.*|held|hidden|role|slot|open|disabled|aimed|list)$/, by = new Map(), rules = (list) => [...list].flatMap((r) => (r.cssRules?.length ? [...(r.selectorText ? [r.selectorText] : []), ...rules(r.cssRules)] : [r.selectorText ?? '']));
    for (const C of Object.values(window.ui.names)) for (const s of [C.css ?? []].flat(3)) by.set(s, [...by.get(s) ?? [], C]);
    const code = (C) => { let all = ''; for (let K = C; K !== HTMLElement; K = Object.getPrototypeOf(K)) all += K; return all; }, has = (C, k) => k.replace(/-(.)/g, (_, c) => c.toUpperCase()) in C.props || new RegExp(`['"]${k}['"]`).test(code(C)), out = new Set(); let asked = 0;
    for (const [s, all] of by) for (const text of rules(s.cssRules)) for (const [, inner] of text.matchAll(/:host\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)) for (const [, k] of inner.matchAll(/\[([\w-]+)/g)) { asked += 1; if (!OF_ALL.test(k) && !all.some((C) => has(C, k))) out.add(`${all.map((C) => C.name)} [${k}]`); }
    return [asked > 300, ...out];
  }), [true]);
});
test('the demo writes no attribute that its element does not know', async () => {
  const lost = new Set();
  for (const view of ['scene=editor', 'scene=sound', 'scene=ambient', ...['numbers', 'press', 'timeline', 'music', 'picture', 'frame'].map((p) => `scene=controls&part=${p}`)]) {
    await t.page.goto(new URL(`/demo/index.html?${view}`, t.page.url()).href); await t.page.waitForFunction(() => window.pro); await t.wait(400);
    for (const x of await t.run(() => {
      const EVERY = /^(id|class|style|slot|title|hidden|role|tabindex|dir|autofocus|name|for|tab|page|gives|command|takes|keywords|automated|aria-.*|data-.*)$/, NUMBER = ['min', 'max', 'unit'];
      return [...document.querySelectorAll('*')].filter((el) => window.pro.ui.names[el.localName]).flatMap((el) => {
        const { props } = el.constructor; let own = ''; for (let K = el.constructor; K !== HTMLElement; K = Object.getPrototypeOf(K)) own += K;
        return [...el.attributes].map((a) => a.name).filter((k) => !EVERY.test(k) && !(k.replace(/-(.)/g, (_, c) => c.toUpperCase()) in props) && !own.includes(`Attribute("${k}"`) && !(el.hasAttribute('takes') && NUMBER.includes(k))).map((k) => `${el.localName} ${k}`);
      });
    })) lost.add(x);
  }
  eq([...lost], []); eq(t.errors, []);
});
test('what a control of the demo does to another is undone with it', async () => {
  const go = async (part) => { await t.page.goto(new URL(`/demo/index.html?scene=controls&part=${part}`, t.page.url()).href); await t.page.waitForFunction(() => window.pro?.history); await t.wait(400); }, past = (way) => t.run((w) => window.pro.history[w](), way);
  await go('timeline'); const tool = () => t.run(() => { const at = document.querySelector('#tl-tool'); return [at.value, at.closest('main').querySelector('pro-timeline#tl-film').tool]; });
  await t.click('#tl-tool', 'button:nth-of-type(4)'); eq(await tool(), ['razor', 'razor']); await past('undo'); eq(await tool(), ['select', 'select']); await past('redo'); eq(await tool(), ['razor', 'razor']);
  await go('frame'); const panes = () => t.run(() => [document.querySelector('#alone').on, ...['', ' pro-split'].map((x) => document.querySelector(`#panes${x}`).folded)]), was = await panes();
  await t.run(() => document.querySelector('#alone').scrollIntoView({ block: 'center' })); await t.click('#alone'); const alone = await panes(); eq([alone[0], alone[1] !== was[1]], [true, true]); await past('undo'); eq(await panes(), was); await past('redo'); eq(await panes(), alone); eq(t.errors, []);
});
test('a mark that is moved says its name, and what is on a lane that is not shown is drawn as off', async () => {
  await t.put('<pro-timeline length="60" style="width:700px"><pro-mark id="m" slot="marks" time="20" label="Chorus"></pro-mark><pro-lane id="a" label="A" shown="false"><pro-clip label="One" start="2" end="9"></pro-clip></pro-lane></pro-timeline>');
  const off = () => t.run(() => document.querySelector('pro-clip').matches(':state(dull)')); assert.equal(await off(), true); await t.set('#a', { shown: true }); await t.wait(60); assert.equal(await off(), false);
  const p = await t.at('#m'); await t.dragBy({ x: p.l + 4, y: p.y }, 60, 0, { hold: true }); assert.match(await t.run(() => document.querySelector('body > [popover]:popover-open').textContent), /^Chorus /); await t.page.mouse.up();
});

// ---- The help
test('each gesture and each key is written in one way in the help', async () => {
  // What a line of the help begins with. A key that has another name on this machine is drawn from a sign.
  const HOW = ['Click', 'Double-click', 'Right-click', 'Tap', 'Double-tap', 'Press', 'Hold', 'Drag', 'Pull', 'Slide', 'Swipe', 'Scroll', 'Wheel', 'Point', 'Rest', 'Drop', 'Let', 'Type', 'Read', 'Second', 'Two', 'Three',
    '⌘', '⇧', '⌥', '←', '→', '↑', '↓', '*', 'Enter', 'Esc', 'Delete', 'Space', 'Ctrl', 'F2', 'F6', 'Page', '0', 'H', 'I', 'M'];
  const lines = await t.run(() => Object.entries(window.ui.names).flatMap(([name, C]) => ['mouse', 'finger'].flatMap((k) => (C.help?.[k] ?? []).map(([how]) => [name, how]))));
  assert.ok(lines.length > 300, lines.length);
  eq(lines.filter(([, how]) => !how.startsWith('{') && !HOW.includes(/^[⌘⇧⌥]/.test(how) ? how[0] : how.split(/[\s,]/)[0])), []);
  // The same all through a line, and no key by another sign or name.
  eq(lines.filter(([, how]) => /double (click|tap)|right click|[⌫⌦↩↵⎋]|\b(Backspace|Return|Escape|Del|Option|Command)\b| {2}/i.test(how)), []);
  // A finger has no mouse, and no key with a sign.
  eq(await t.run(() => Object.entries(window.ui.names).flatMap(([name, C]) => (C.help?.finger ?? []).filter(([how]) => /click|wheel|[⌘⇧⌥]/i.test(how)).map(([how]) => [name, how]))), []);
});
test('the help names what is drawn: a sign, a button, a handle or a dot only where it is there', async () => {
  await t.put(`<pro-device id="device" label="Delay"></pro-device>
    <pro-panel id="panel" heading="Look"><i>x</i></pro-panel><pro-panel id="still" heading="Look" fixed switch><i>x</i></pro-panel>
    <pro-row id="row" label="Turn"><pro-field label="Turn" bare></pro-field></pro-row><pro-row id="changed" label="Turn" changed><pro-field label="Turn" bare></pro-field></pro-row>
    <pro-bar id="wide" style="width:600px"><pro-button label="One"></pro-button></pro-bar><pro-bar id="tight" style="width:80px"><pro-button>One of them</pro-button><pro-button>Another one</pro-button><pro-button>And a third</pro-button></pro-bar>
    <pro-trail id="trail" style="width:600px"><option>Main cut</option><option>Opening</option></pro-trail><pro-trail id="cut" style="width:150px"><option>The main cut</option><option>The opening</option><option>The titles</option><option>The last of them</option></pro-trail>
    <pro-chain id="chain"><pro-device label="Delay"></pro-device></pro-chain><pro-chain id="fixed" readonly><pro-device label="Delay"></pro-device></pro-chain><pro-chain id="moves" moves><pro-device label="Delay"></pro-device></pro-chain>
    <pro-file id="empty" label="Sound"></pro-file><pro-file id="full" label="Sound" value="Rain.wav"></pro-file><pro-drop id="drop"></pro-drop><pro-drop id="held"><p>Rain.wav</p></pro-drop>
    <pro-progress id="runs" label="Export" value="0.4" stop="Stop"></pro-progress><pro-progress id="done" label="Export" state="done"></pro-progress>
    <pro-notice id="notice">Saved</pro-notice><pro-notice id="goes" removable>Saved</pro-notice><pro-popover id="pop"><button slot="open">More</button>x</pro-popover><pro-popover id="pin" pin><button slot="open">More</button>x</pro-popover>
    <pro-strip id="voice" label="Voice"></pro-strip><pro-strip id="output" kind="master" label="Output"></pro-strip><pro-strip id="bare" label="Voice" parts="fader name"></pro-strip><pro-drawer id="drawer" label="Adjust">x</pro-drawer>
    <pro-stage id="stage" style="width:300px;height:200px"><pro-box id="box" label="Title"></pro-box><pro-box id="arrow" mark="arrow" label="Arrow"></pro-box></pro-stage><pro-stage id="ruled" rulers style="width:300px;height:200px"></pro-stage>
    <pro-picker id="picker" inline></pro-picker><pro-picker id="more" inline stars listens drag="sound"></pro-picker>`); await t.wait(120);
  const lines = await t.run(() => Object.fromEntries([...document.querySelectorAll('#at [id]')].map((el) => [el.id, ['mouse', 'finger'].map((k) => (window.ui.names[el.localName].help[k] ?? []).filter(([, , is]) => !is || is(el)).map(([how]) => how))])));
  const has = (id, ...hows) => hows.forEach((how) => assert.ok(lines[id].flat().includes(how), `${id}: ${how} is missing in ${lines[id].flat().join('; ')}`)), not = (id, ...hows) => hows.forEach((how) => assert.ok(!lines[id].flat().includes(how), `${id}: ${how}`));
  has('device', 'Click the power sign', 'Tap the power sign'); has('panel', 'Click the heading'); not('panel', 'Click the power sign', 'Drag the heading'); has('still', 'Click the power sign'); not('still', 'Click the heading', '⌥ click', 'Tap the heading');
  not('row', 'Click the arrow', 'Tap the arrow'); has('changed', 'Click the arrow', 'Tap the arrow'); not('wide', 'Click …', 'Tap …'); has('tight', 'Click …', 'Tap …'); not('trail', 'Click …', 'Tap …'); has('cut', 'Click …', 'Tap …');
  has('chain', 'Click + between two'); not('chain', 'Click its arrows'); not('fixed', 'Click + between two'); has('moves', 'Click its arrows'); not('empty', 'Click ×', 'Tap ×'); has('full', 'Click ×', 'Tap ×'); has('drop', 'Click the button'); not('held', 'Click the button', 'Tap the button');
  // The button that stops a job is called what the app calls it.
  has('runs', 'Click the button', 'Tap the button'); not('runs', 'Click Cancel', 'Tap Cancel'); eq(lines.done, [[], []]); not('notice', 'Click ×', 'Tap ×'); has('goes', 'Click ×', 'Tap ×'); not('pop', 'Click the pin'); has('pin', 'Click the pin');
  has('voice', 'M, S and the dot'); not('voice', 'M and S'); has('output', 'M and S', '⌥ click S'); not('output', 'M, S and the dot'); not('bare', 'M and S', 'M, S and the dot', '⌥ click S'); eq(lines.drawer, [[], []]);
  not('stage', 'Drag out of a ruler'); has('ruled', 'Drag out of a ruler'); has('box', 'Drag the round handle', 'Drag a corner'); not('box', 'Drag an end'); has('arrow', 'Drag an end'); not('arrow', 'Drag the round handle', 'Drag a corner'); not('picker', '*', 'Space', 'Drag a line'); has('more', '*', 'Space', 'Drag a line');
  // What turns a thing on is a power sign wherever it is drawn, and no line calls it a light.
  eq(await t.run(() => Object.entries(window.ui.names).flatMap(([name, C]) => Object.values(C.help ?? {}).flat().filter(([how]) => /\b(light|lamp)\b/i.test(how)).map(([how]) => `${name}: ${how}`))), []);
});
test('what was changed has an arrow beside it, the same on every element, and a press on the arrow sets it back', async () => {
  await t.open({ deviceScaleFactor: 3 }); await t.run(() => document.addEventListener('reset', (e) => { e.target.changed = false; }));
  await t.put(`<div style="display:grid;gap:14px;padding:20px;width:340px"><pro-panel id="panel" heading="Look" changed><i>x</i></pro-panel><pro-row id="row" label="Turn" changed><pro-field label="Turn" bare></pro-field></pro-row><pro-select id="select" label="Preset" value="a" changed><option value="a">Warm</option></pro-select>
    <pro-slider id="slider" label="Mix" value="30" default="50"></pro-slider><pro-field id="field" label="Gain" value="3" default="0"></pro-field><pro-colour id="colour" label="Ink" value="#ff0000" default="#00ff00"></pro-colour><pro-curve id="curve" label="Curve" points="0,0 0.5,0.8 1,1" default="0,0 1,1"></pro-curve></div>`); await t.wait(60);
  const back = (id) => t.run((i) => { const r = [...document.querySelector(i).shadowRoot.querySelectorAll('[data-part=reset], .dot2')].find((b) => b.checkVisibility({ visibilityProperty: true }))?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, `#${id}`), accent = await t.colour('accent');
  for (const [id, prop, first] of [['panel', 'changed', false], ['row', 'changed', false], ['select', 'changed', false], ['slider', 'value', 50], ['field', 'value', 0], ['colour', 'value', '#00ff00'], ['curve', 'points', '0,0 1,1']]) {
    // It goes round, open at one side: most of a ring of eight pixels is drawn, and nothing in the middle, where a dot is full. Its head is at the left, as that of what goes back, and none is at the right.
    const p = await back(id), head = [[4.1, -3.75], [1.9, -1.65]], round = Array.from({ length: 12 }, (_, i) => [4.1 * Math.cos(i * Math.PI / 6), 4.1 * Math.sin(i * Math.PI / 6)]);
    const [middle, a, b, c, d, ...ring] = (await t.colours([[0, 0], ...head.map(([x, y]) => [-x, y]), ...head, ...round].map(([x, y]) => [p.x + x, p.y + y]), 1, 1)).map((x) => alike(x, accent, 60)), n = ring.filter(Boolean).length;
    assert.ok(!middle && n >= 7 && n < 12, `${id}: ${n} of the ring, ${middle ? 'a full' : 'an empty'} middle`); assert.deepEqual([a, b, c, d], [true, true, false, false], `${id}: its head is at the left`);
    await t.page.mouse.click(p.x, p.y); await t.wait(60); assert.equal(await t.get(`#${id}`, prop), first, id); assert.equal(await back(id), null, `${id}: nothing is left to set back`);
  }
});
