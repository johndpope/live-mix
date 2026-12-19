// The timeline and what stands beside it: what a hand, a finger and the keys do on
// clips, lanes, marks and automation, what is told of it, and what undo puts back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, near, alike } from './tools.mjs';
const t = onPage();
const eq = assert.deepEqual, F = 1 / 30;

// Everything that is told, with the names of the elements in it. The markup first.
const TYPES = 'seek zoom choose remove change input edit range loop follow order gap mark brush take seen keep drop-it open fold place transport units refused grab release pick';
const put = async (html) => {
  await t.put(html);
  await t.run((types) => {
    const name = (v) => (v instanceof Element ? v.label || v.id || v.localName : Array.isArray(v) ? v.map(name) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, name(x)])) : v);
    if (!window.told) for (const type of types.split(' ')) document.addEventListener(type, (e) => { window.told.push({ type, on: e.target.localName, ...name(e.detail) }); (window.raw ??= {})[type] = e.detail; });
    window.told = [];
  }, TYPES);
};
const told = (type) => t.run((k) => window.told.filter((e) => e.type === k), type);
const clear = () => t.run(() => { window.told = []; });
const clip = (label, ...keys) => t.run(([l, k]) => { const c = [...document.querySelectorAll('pro-clip, pro-mark, pro-transition')].find((x) => x.label === l); return Object.fromEntries((k.length ? k : ['start', 'end']).map((p) => [p, c[p]])); }, [label, keys]);
const laneOf = (label) => t.run((l) => [...document.querySelectorAll('pro-clip')].find((x) => x.label === l).parentElement.label, label);
const line = (more = '', lanes = '', style = '') => `<pro-timeline id="tl" ${more} style="height:320px;width:860px;${style}" length="60" zoom="20" time="30">${lanes || '<pro-lane label="A" kind="v"><pro-clip id="one" label="One" start="2" end="8"></pro-clip><pro-clip id="two" label="Two" start="12" end="18"></pro-clip></pro-lane><pro-lane label="B" kind="v"></pro-lane><pro-lane label="C" kind="s"></pro-lane>'}</pro-timeline>`;
// Where a time stands on a lane, on the page.
const at = (time, lane = 'A', part = 0.5) => t.run(([s, l, p]) => { const tl = document.querySelector('pro-timeline'), r = [...tl.lanes].find((x) => x.label === l).$('.row').getBoundingClientRect(); return { x: tl.x(s), y: r.y + r.height * p }; }, [time, lane, part]);
const ruler = (time, part = 0.8) => t.run(([s, p]) => { const tl = document.querySelector('pro-timeline'), r = tl.$('.ruler').getBoundingClientRect(); return { x: tl.x(s), y: r.y + r.height * p }; }, [time, part]);
// The last change goes back, as an app's history does it, and may come again.
const undo = () => t.run(() => { const c = window.raw.change; document.querySelector('pro-timeline').restore(c.from); });
const redo = () => t.run(() => { const c = window.raw.change; document.querySelector('pro-timeline').restore(c.to); });
const chose = (...labels) => t.run((l) => { for (const c of document.querySelectorAll('pro-clip')) c.selected = l.includes(c.label); }, labels);
const frames = (n = 2) => t.run((k) => new Promise((r) => { const go = (i) => (i ? requestAnimationFrame(() => go(i - 1)) : r()); go(k); }), n);
const finger = async () => { await t.open({ viewport: { width: 860, height: 700 }, hasTouch: true, isMobile: true }); const cdp = await t.context.newCDPSession(t.page); return (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: p.map((q, id) => ({ x: q.x, y: q.y, id })) }); };

// ——— Time, grid and snapping

test('bar 3 stands at 4 s at 120, and every unit has its own words', async () => {
  await put(line('units="bars" tempo="120"'));
  const r = await t.run(() => { const { ticks, timeOf } = window.ui; const all = ticks({ zoom: 60, from: 0, to: 20, units: 'bars', tempo: 120, meter: '4/4' }); return { three: all.find((k) => k.text === '3' || k.text === '3.1').t, now: document.querySelector('pro-timeline').$('.t').textContent, clock: timeOf({ units: 'clock' }).write(72.5), seconds: timeOf({ units: 'seconds' }).write(2), waltz: timeOf({ units: 'bars', tempo: 60, meter: '3/4' }).write(3) }; });
  near(r.three, 4, 1e-6); assert.equal(r.now, '16.1.1'); assert.equal(r.clock, '1:12.50'); assert.equal(r.seconds, '2.00 s'); assert.equal(r.waltz, '2.1.1');
});
test('a change of tempo moves every bar after it', async () => {
  await put(line('units="bars"')); eq(await t.run(() => { const tl = document.querySelector('pro-timeline'); tl.tempos = [{ time: 4, tempo: 60 }]; return [tl.T.write(4), tl.T.write(8), tl.T.write(2)]; }), ['3.1.1', '4.1.1', '2.1.1']);
});
test('no two numbers of the ruler touch, at any zoom, in any unit', async () => {
  await put(line());
  const bad = await t.run(async () => {
    const tl = document.querySelector('pro-timeline'), out = [];
    for (const units of ['timecode', 'clock', 'seconds', 'bars']) for (const zoom of [0.5, 1, 3, 7, 20, 55, 130, 300, 480, 720]) {
      tl.units = units; tl.zoomTo(zoom, 0); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const all = [...tl.shadowRoot.querySelectorAll('.tick span')].map((s) => s.getBoundingClientRect()); if (all.length < 1) out.push([units, zoom, 'none']);
      for (let i = 1; i < all.length; i += 1) if (all[i].left < all[i - 1].right) out.push([units, zoom]);
    } return out;
  }); eq(bad, []);
});
test('a clip takes an edge before the grid, though the grid is nearer, and with ⌘ neither', async () => {
  // The start would be .25 s from the grid line of 5 s and .3 s from the end of Two at 5.55.
  const lanes = '<pro-lane label="A" kind="v"><pro-clip label="One" start="2" end="3"></pro-clip></pro-lane><pro-lane label="B" kind="v"><pro-clip label="Two" start="4.2" end="5.55"></pro-clip></pro-lane>', to = { x: (5.25 - 2) * 20, y: 0 };
  await put(line('grid="0.5s"', lanes)); await t.dragBy(await at(2.5), to.x, 0, { hold: true }); near((await clip('One')).start, 5.55, 0.02); assert.equal(await t.run(() => document.querySelector('pro-timeline').$('.snap').hidden), false); await t.page.mouse.up();
  await put(line('grid="0.5s"', lanes)); await t.dragBy(await at(2.5), to.x, 0, { keys: ['Control'] }); near((await clip('One')).start, 5.25, 0.04);
});
test('the line it holds to says what it is, and the places of the app are the softest', async () => {
  await put(line('', '<pro-mark slot="marks" time="20" label="Turn"></pro-mark><pro-lane label="A" kind="v"><pro-clip label="One" start="2" end="8"></pro-clip></pro-lane>'));
  await t.dragBy(await at(5), 17.8 * 20, 0, { hold: true }); assert.equal(await t.run(() => document.querySelector('pro-timeline').$('.snap span').textContent), 'Turn'); near((await clip('One')).start, 20, 0.02); await t.key('Escape'); await t.page.mouse.up();
  eq(await t.run(() => { const tl = document.querySelector('pro-timeline'); tl.places = [{ time: 40, label: 'Beat' }, { time: 20.1, label: 'Beat' }]; return [tl.nearest([40.1]).label, tl.nearest([20.08]).label]; }), ['Beat', 'Turn']);
});
// The number at the hand, while it is there.
const tag = () => t.run(() => [...document.querySelectorAll('body > [popover]')].find((p) => p.matches(':popover-open') && !p.shadowRoot)?.textContent ?? null);
test('the tag of a trim says how long the clip is and how much longer or shorter it got, as the clip itself writes a length', async () => {
  for (const [units, now] of [['timecode', [['.b', 40, '12.0 s', '2.00 s longer'], ['.b', -50, '7.50 s', '2.50 s shorter'], ['.a', 40, '8.00 s', '2.00 s shorter'], ['.a', -20, '11.0 s', '1.00 s longer']]], ['bars', [['.b', 40, '6 bars', '1 bar longer'], ['.a', 50, '3 bars 3 beats', '1 bar 1 beat shorter']]]]) {
    await put(line(`units="${units}" snap="false"`, '<pro-lane label="A" height="60"><pro-clip id="one" label="One" start="12" end="22"></pro-clip></pro-lane>')); await frames(3); const own = () => t.run(() => document.querySelector('#one').$('.long').textContent), whole = await own();
    for (const [end, dx, long, by] of now) {
      const p = await t.at('#one', `.end${end}`); await t.dragBy(p, dx, 0, { hold: true }); await frames(3); assert.equal(await tag(), `${long} long   ${by}`); assert.equal(await own(), long);
      await t.page.mouse.move(p.x + Math.sign(dx) * 4, p.y); await frames(3); assert.equal(await tag(), `${whole} long`, 'back where it was nothing changed'); await t.key('Escape'); await t.page.mouse.up(); assert.equal(await tag(), null);
    }
  }
});
test('the tag of a move says where the clip begins and how much later or earlier that is, of a copy that it is one, and of a slip how far and from where in the file', async () => {
  for (const [keys, tool, dx, words] of [[[], '', 60, '00:09:00   3.00 s later'], [[], '', -50, '00:03:15   2.50 s earlier'], [['Alt'], '', 60, 'Copy   00:09:00   3.00 s later'], [[], 'slip', -40, '2.00 s later   from 00:06:00 in the file'], [[], 'slip', 30, '1.50 s earlier   from 00:02:15 in the file']]) {
    await put(line(`snap="false" ${tool && `tool="${tool}"`}`, '<pro-lane label="A" height="60"><pro-clip id="one" label="One" start="6" end="20" source="40" offset="4"></pro-clip></pro-lane>')); await frames(3);
    await t.dragBy(await t.at('#one', '.name'), dx, 0, { keys, hold: true }); await frames(2); assert.equal(await tag(), words); await t.page.mouse.up(); for (const k of keys) await t.page.keyboard.up(k); assert.equal(await tag(), null);
  }
});
test('the tag at the hand lies neither over the name of the clip nor over the part that is held, however high the lane is', async () => {
  for (const tall of [28, 44, 70, 130]) for (const [part, dx, dy] of [['.end.a', -30, 0], ['.end.b', 30, 0], ['.end.b', -60, 0], ['.fade-in', 30, 0], ['.fade-out', -30, 0], ['.level', 0, 12], ['.name', 40, 0]]) {
    await put(`<div style="padding-top:60px">${line('snap="false"', `<pro-lane label="A" height="${tall}"><pro-clip id="one" label="One" start="6" end="20" fade-in="3" fade-out="3" level-line selected></pro-clip></pro-lane>`)}</div>`); await frames(4);
    if (tall < 44 && /fade|level/.test(part)) continue; // There is none on so low a lane.
    await t.dragBy(await t.at('#one', part), dx, dy, { hold: true }); await frames(3);
    const over = await t.run((p) => {
      const c = document.querySelector('#one'), g = [...document.querySelectorAll('body > [popover]')].find((x) => x.matches(':popover-open')).getBoundingClientRect(), r = c.getBoundingClientRect(), of = (q) => c.$(q).getBoundingClientRect();
      // An end is as wide as it is filled, and of what takes a fade only the dot is drawn. The level is a line across the whole clip, so it is seen at both sides of a tag.
      const a = getComputedStyle(c.$(p), '::after'), held = p === '.end.a' ? [r.left, r.top, 4, r.height] : p === '.end.b' ? [r.right - 4, r.top, 4, r.height] : p === '.name' ? [r.left, r.top, r.width, r.height] : p === '.level' ? [] : [of(p).x + of(p).width / 2 - 6, of(p).y + parseFloat(a.top), 12, parseFloat(a.height)];
      return Object.entries({ name: of('.bar'), held: new DOMRect(...held) }).filter(([, b]) => g.left < b.right - 0.5 && g.right > b.left + 0.5 && g.top < b.bottom - 0.5 && g.bottom > b.top + 0.5).map(([k]) => k);
    }, part); eq(over, [], `${tall} high, ${part} ${dx}`); await t.page.mouse.up();
  }
});
test('the line of what a clip takes hold of names it, lies over no name of a clip or of a copy and not over the tag, and goes with the hand', async () => {
  const LANES = '<pro-mark slot="marks" time="24" label="Turn"></pro-mark><pro-lane label="A" height="40"><pro-clip label="A long name of a wide shot" start="9" end="34"></pro-clip></pro-lane><pro-lane label="B" height="40"><pro-clip id="one" label="One" start="2" end="7"></pro-clip></pro-lane><pro-lane label="C" height="40"><pro-clip label="Two" start="12" end="18"></pro-clip></pro-lane>';
  const seen = () => t.run(() => {
    const tl = document.querySelector('#tl'), l = tl.$('.snap'), s = l.querySelector('span'), a = s.getBoundingClientRect(), v = tl.$('.scroll').getBoundingClientRect(); if (!l.checkVisibility()) return null;
    const copies = [...tl.$('.ghosts').children].map((g) => { const r = document.createRange(); r.selectNodeContents(g); return [`the copy of ${g.textContent}`, r.getBoundingClientRect()]; });
    const rest = [...copies, ...[...tl.querySelectorAll('pro-clip')].map((c) => [c.label, c.$('.bar').getBoundingClientRect()]), ['the tag', [...document.querySelectorAll('body > [popover]')].find((p) => p.matches(':popover-open')).getBoundingClientRect()]];
    return { words: s.textContent, copies: copies.map(([n]) => n).join(), over: rest.filter(([, b]) => b.width && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5).map(([n]) => n), whole: a.left >= v.left && a.right <= v.right && a.top >= v.top && a.bottom <= v.bottom };
  });
  for (const [part, by, words, key] of [['.name', -2, 'Start'], ['.name', 10, 'Two, start'], ['.name', 16, 'Two, end'], ['.name', 22, 'Turn'], ['.name', 28, 'Playhead'], ['.name', 34, 'Loop'], ['.end.b', 5, 'Two, start'], ['.end.a', -2, 'Start'], ['.name', 22, 'Turn', 'Alt'], ['.name', 28, 'Playhead', 'Alt']]) for (const go of ['Escape', 'up']) {
    await put(line('loop loop-start="36" loop-end="42"', LANES).replace('zoom="20"', 'zoom="12"')); await frames(3); await t.dragBy(await t.at('#one', part), by * 12, 0, { keys: key && [key], hold: true }); await frames(3); eq(await seen(), { words, copies: key ? 'the copy of One' : '', over: [], whole: true }, `${part} ${by} ${key ?? ''}`);
    if (go === 'Escape') await t.key(go); await t.page.mouse.up(); if (key) await t.page.keyboard.up(key); await frames(2); assert.equal(await seen(), null, `${words}, ${go}`);
  }
});
test('what an edge took hold of is said as Snapped to and its name, level with the number at the hand, and by its name alone where neither side has the room, clear of that number and of the names of clips', async () => {
  const says = () => t.run(() => {
    const s = document.querySelector('#tl').$('.snap span'), a = s.getBoundingClientRect(), tag = [...document.querySelectorAll('body > [popover]')].find((p) => p.matches(':popover-open')).getBoundingClientRect(), v = document.querySelector('#tl').getBoundingClientRect(), before = getComputedStyle(s, '::before').content;
    const over = [...[...document.querySelectorAll('pro-clip')].map((c) => [c.label, c.$('.bar').getBoundingClientRect()]), ['the number', tag]].filter(([, b]) => b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top).map(([n]) => n);
    return { words: `${before === 'none' ? '' : JSON.parse(before)}${s.textContent}`, level: Math.abs(a.top + a.height / 2 - tag.top - tag.height / 2) < 2, over, whole: a.left >= v.left && a.right <= v.right };
  });
  for (const [wide, zoom, part, [one, two], by, words] of [[860, 20, '.end.b', [[1, 5], [8, 14]], 3, 'Snapped to Two, start'], [860, 20, '.end.a', [[12, 16], [2, 8]], -4, 'Snapped to Two, end'], [360, 16, '.end.b', [[1, 5], [8, 14]], 3, 'Snapped to Two, start'], [260, 10, '.end.b', [[1, 5], [8, 14]], 3, 'Two, start']]) {
    const lane = (name, clip = '') => `<pro-lane label="${name}" height="44">${clip}</pro-lane>`; await put(line('head="100"', lane('A') + lane('B', `<pro-clip id="one" label="One" start="${one[0]}" end="${one[1]}"></pro-clip>`) + lane('C', `<pro-clip label="Two" start="${two[0]}" end="${two[1]}"></pro-clip>`), `width:${wide}px`).replace('zoom="20"', `zoom="${zoom}"`)); await frames(3);
    await t.dragBy(await t.at('#one', part), by * zoom, 0, { hold: true }); await frames(3); eq(await says(), { words, level: true, over: [], whole: true }, `${wide} wide, ${part}`); await t.page.mouse.up();
  }
});
test('the time moves the playhead and draws no clip', async () => {
  await put(line('', `<pro-lane label="A">${'<pro-clip start="1" end="2"></pro-clip>'.repeat(20)}</pro-lane>`)); await frames(3);
  const n = await t.run(async () => { let drawn = 0; const C = customElements.get('pro-clip').prototype, was = C.draw, paint = C.sketch; C.draw = function draw() { drawn += 1; was.call(this); }; C.sketch = function s(...a) { drawn += 1; paint.apply(this, a); }; const tl = document.querySelector('pro-timeline'); for (let i = 0; i < 60; i += 1) { tl.time = i / 60; if (i % 10 === 0) await new Promise(requestAnimationFrame); } C.draw = was; C.sketch = paint; return drawn; });
  assert.equal(n, 0); assert.match(await t.run(() => document.querySelector('pro-timeline').$('.head').style.transform), /translateX\(19\.67px\)/);
});
test('two thousand clips: a zoom is under 16 ms of script', async () => {
  await put(line('', Array.from({ length: 20 }, (_, l) => `<pro-lane label="L${l}">${Array.from({ length: 100 }, (__, i) => `<pro-clip label="Clip ${i}" start="${i * 6}" end="${i * 6 + 5}"></pro-clip>`).join('')}</pro-lane>`).join(''))); await t.wait(300);
  const ms = await t.run(async () => { const tl = document.querySelector('pro-timeline'), all = []; tl.length = 600; for (let i = 0; i < 12; i += 1) { await new Promise(requestAnimationFrame); const a = performance.now(); tl.zoomBy(i % 2 ? 0.8 : 1.25); tl.seeAll(); all.push(performance.now() - a); } return all.sort((a, b) => a - b)[2]; }); // Other tests run beside this one, so the quicker ones say what it costs.
  // WebKit takes three times as long as Chromium to lay out as many: 45 ms on the machine this was written on.
  assert.ok(ms < (await t.run(() => /Apple/.test(navigator.vendor)) ? 90 : 16), `${ms} ms`);
});
test('at 29.97 a field and the readout show whole frames', async () => {
  await put('<pro-field label="At" unit="time" fps="29.97" value="10.01"></pro-field><pro-timeline fps="29.97" time="10.01"><pro-lane></pro-lane></pro-timeline>');
  assert.match(await t.run(() => document.querySelector('pro-field').text), /^00:10:00$/); assert.match(await t.run(() => document.querySelector('pro-timeline').$('.t').textContent), /^\d\d:\d\d:\d\d$/);
});
test('without a length it is as long as what is on it, and its end can be set', async () => {
  await put(line().replace('length="60"', 'length="auto"')); await frames(3); assert.equal(await t.get('#tl', 'length'), 18); await t.run(() => { document.querySelector('#two').end = 25; }); await frames(3); assert.equal(await t.get('#tl', 'length'), 25);
  await put(line('end-handle', '', 'width:1400px')); await t.set('#tl', { zoom: 10 }); await frames(); const h = await t.at('#tl', '.last'); await t.dragBy(h, -100, 0); near(await t.get('#tl', 'length'), 50, 0.5); eq((await told('change')).map((c) => [c.prop, c.from.length]), [['length', 60]]); await undo(); assert.equal(await t.get('#tl', 'length'), 60);
  await t.run(() => document.querySelector('#tl').$('.last').focus()); await t.key('ArrowLeft'); assert.equal(await t.get('#tl', 'length'), 59); await t.key('Shift+ArrowLeft'); near(await t.get('#tl', 'length'), 58.9, 0.02);
});
test('arrows move a clip by the grid when it counts in bars', async () => {
  await put(line('units="bars" grid="1/4"')); await t.focus('#one'); await t.key('ArrowRight'); near((await clip('One')).start, 2.5, 1e-6); await t.key('Shift+ArrowRight'); near((await clip('One')).start, 2.55, 1e-6);
  await put(line()); await t.focus('#one'); await t.key('ArrowRight'); near((await clip('One')).start, 2 + 10 * F, 1e-6); await t.key('Shift+ArrowLeft'); near((await clip('One')).start, 2 + 9 * F, 1e-6);
});
test('a grid with swing sets every second line later', async () => {
  await put(line()); eq(await t.run(() => { const T = window.ui.timeOf({ units: 'bars', tempo: 120 }); return window.ui.gridOf(T, { grid: '1/8', zoom: 100, swing: 50 }).lines(0, 1).map((l) => Number(l.t.toFixed(4))); }), [0, 0.3125, 0.5, 0.8125, 1]);
});

// All of it in view is all of it: nothing is left to go to sideways, whatever a browser rounds.
for (const [how, options] of [['with a mouse', {}], ['on a screen of 1.25', { deviceScaleFactor: 1.25 }], ['with a finger', { deviceScaleFactor: 3, hasTouch: true, isMobile: true }]]) test(`a timeline that is fitted does not scroll sideways, ${how}`, async () => {
  await t.open({ viewport: { width: 1000, height: 700 }, ...options });
  const bad = [];
  for (const [more, wide] of [['length="60"', 860], ['length="60"', 861.4], ['length="60"', 700.6], ['length="60" head="97"', 860], ['length="60" head="96.5"', 733.3], ['length="7200"', 860], ['length="4"', 860], ['length="60"', 240], ['length="auto"', 860], ['length="auto"', 702.7], ['length="60" data-pro-density="compact"', 811.7], ['length="60" loop loop-start="4" loop-end="60" end-handle ranges', 860]]) {
    await put(`<pro-timeline id="tl" ${more} style="height:240px;width:${wide}px"><pro-mark slot="marks" time="58" label="The very end of it"></pro-mark><pro-lane label="A" kind="v"><pro-clip label="One" start="0" end="18"></pro-clip></pro-lane></pro-timeline>`); await frames(3);
    const got = await t.run(async () => {
      const tl = document.querySelector('#tl'), s = tl.shadowRoot.querySelector('.scroll'); tl.zoomTo(400, 900); await new Promise((r) => { setTimeout(r, 40); }); tl.fit(); await new Promise((r) => { setTimeout(r, 40); });
      s.scrollLeft = 1e6; const end = tl.x(tl.length), r = s.getBoundingClientRect(); return { left: s.scrollLeft, over: s.scrollWidth - s.clientWidth, seen: end < r.right && end > r.right - 60, whole: Math.abs(tl.zoom - tl.whole) < 1e-9 };
    });
    if (got.left || got.over || !got.seen || !got.whole) bad.push([more, wide, got]);
  }
  eq(bad, []);
});
test('a timeline as long as what is on it has room to go on once it is zoomed in, and as the playhead leaves the view', async () => {
  await put('<pro-timeline id="tl" length="auto" style="height:240px;width:860px"><pro-lane label="A" kind="v"><pro-clip label="One" start="0" end="18"></pro-clip></pro-lane></pro-timeline>'); await frames(3);
  const over = () => t.run(() => { const s = document.querySelector('#tl').shadowRoot.querySelector('.scroll'); return s.scrollWidth - s.clientWidth; });
  await t.run(() => document.querySelector('#tl').fit()); assert.equal(await over(), 0); await t.run(() => document.querySelector('#tl').zoomBy(1.2)); assert.ok(await over() > 700, String(await over()));
  await t.run(() => { const tl = document.querySelector('#tl'); tl.fit(); tl.playing = true; tl.time = tl.last - 0.1; }); await frames(3); eq(await t.run(() => { const tl = document.querySelector('#tl'), r = tl.shadowRoot.querySelector('.scroll').getBoundingClientRect(); return [tl.x(tl.time) > r.left + tl.view.head - 1, tl.x(tl.time) < r.right]; }), [true, true]);
});
// An app fills it and shows all of it in one go, and puts in another film while the playhead still stands far along.
test('a timeline as long as what is on it is fitted to what was put on it, changed or taken off a moment before', async () => {
  await put('<pro-timeline id="tl" length="auto" style="height:240px;width:860px"><pro-lane label="A" kind="v"></pro-lane></pro-timeline>'); await frames(3); const bad = [];
  const now = `(() => { const tl = document.querySelector('#tl'), s = tl.shadowRoot.querySelector('.scroll'); s.scrollLeft = 1e6; const r = s.getBoundingClientRect(), end = tl.x(tl.length); return [tl.length, s.scrollLeft, s.scrollWidth - s.clientWidth, end < r.right && end > r.right - 60, Math.abs(tl.zoom - tl.whole) < 1e-9].join(); })()`;
  for (const [name, turn, length, time] of [
    ['put on by script', (tl, clip) => tl.lanes[0].append(...Array.from({ length: 16 }, (_, i) => clip(i * 10, i * 10 + 10))), 160], ['a long film', (tl) => { tl.lanes[0].innerHTML = '<pro-clip start="0" end="1600"></pro-clip>'; }, 1600, 1500], ['a short one after it', (tl) => { tl.lanes[0].innerHTML = '<pro-clip start="0" end="16"></pro-clip>'; }, 16],
    ['made longer', (tl) => { tl.clips[0].end = 90; }, 90, 21], ['shorter, by its attribute', (tl) => tl.clips[0].setAttribute('end', 20), 20], ['with one more lane', (tl, clip) => { const l = document.createElement('pro-lane'); l.append(clip(0, 40)); tl.append(l); }, 40, 39], ['with a lane less', (tl) => tl.lanes[1].remove(), 20], ['with nothing on it', (tl) => { tl.lanes[0].textContent = ''; }, 1],
  ]) {
    const got = await t.page.evaluate(async ([f, at, look]) => { const tl = document.querySelector('#tl'), out = []; (0, eval)(`(${f})`)(tl, (start, end) => Object.assign(document.createElement('pro-clip'), { start, end })); tl.fit(); out.push((0, eval)(look)); await new Promise((r) => { setTimeout(r, 60); }); out.push((0, eval)(look)); if (at) { tl.time = at; await new Promise((r) => { setTimeout(r, 60); }); } return out; }, [String(turn), time ?? null, now]);
    for (const g of got) if (g !== `${length},0,0,true,true`) bad.push(`${name}: ${g}`);
  }
  eq(bad, []);
  // Where the end of what was only just made longer is gone to, there is room to go to it.
  near(await t.run(() => { const tl = document.querySelector('#tl'); tl.lanes[0].innerHTML = '<pro-clip start="0" end="16"></pro-clip>'; tl.fit(); tl.clips[0].end = 100; tl.reveal(90); return new Promise((r) => { setTimeout(() => { const b = tl.$('.scroll').getBoundingClientRect(); r(tl.x(90) > b.left + tl.view.head && tl.x(90) < b.right ? 1 : 0); }, 60); }); }), 1, 0); eq(t.errors, []);
});

// ——— Playhead, loop and range

test('the loop is moved, sized, switched and set, and undone', async () => {
  await put(line('loop loop-start="4" loop-end="10"')); const b = await t.at('#tl', '.brace');
  await t.dragBy(b, 40, 0); eq(await t.run(() => document.querySelector('#tl').looped), { loop: true, loopStart: 6, loopEnd: 12 }); eq((await told('change')).map(({ from, to, prop }) => ({ from, to, prop })), [{ from: { loopStart: 4, loopEnd: 10 }, to: { loopStart: 6, loopEnd: 12 }, prop: 'loopStart' }]); await undo(); eq(await t.run(() => document.querySelector('#tl').looped), { loop: true, loopStart: 4, loopEnd: 10 });
  await t.dragBy(await t.at('#tl', '.brace .end.b'), 60, 0); near(await t.get('#tl', 'loopEnd'), 13, 0.1); assert.equal(await t.get('#tl', 'loopStart'), 4);
  await clear(); await t.run(() => document.querySelector('#tl').$('.brace').focus()); await t.key('ArrowRight', 'ArrowRight'); await t.wait(560); near(await t.get('#tl', 'loopStart'), 4 + 20 * F, 1e-6); assert.equal((await told('change')).length, 1);
  await t.key('Enter'); assert.equal(await t.get('#tl', 'loop'), false);
  await chose('Two'); await t.double('#tl', '.brace'); eq(await t.run(() => document.querySelector('#tl').looped), { loop: true, loopStart: 12, loopEnd: 18 });
});
test('a loop says Loop, whole or not at all, and is pulled by the two ends that are drawn', async () => {
  // From where not even its sign has room to where the word has. None of these letters is in a time.
  const long = Array.from({ length: 12 }, (_, i) => 0.4 + i * 0.35);
  for (const how of ['loop', '']) {
    await put(`<div style="width:300px">${long.map((s) => `<pro-timeline ${how} length="60" zoom="20" head="60" loop-start="1" loop-end="${1 + s}" style="height:50px"></pro-timeline>`).join('')}</div>`); await frames(4);
    const says = (await t.reads('pro-timeline')).map((r) => r.text.replace(/[^Lop]/g, '')), first = says.indexOf('Loop'); assert.ok(first > 0, String(says)); eq(says, long.map((_, i) => (i < first ? '' : 'Loop')), `${how || 'switched off'}`);
  }
  const accent = await t.colour('accent'), pull = async (side, dx) => { const b = await t.at('#tl', '.brace'), x = side === 'a' ? b.l + 5 : b.r - 5; assert.ok(alike((await t.colours([[x, b.y]], 1, 1))[0], accent), 'the end is drawn there'); await t.dragBy({ x, y: b.y }, dx, 0); };
  await put(line('loop loop-start="4" loop-end="14" snap="false"')); await frames(4); await pull('a', -40); near(await t.get('#tl', 'loopStart'), 2, 0.1); assert.equal(await t.get('#tl', 'loopEnd'), 14);
  await frames(2); await pull('b', 40); near(await t.get('#tl', 'loopEnd'), 16, 0.1); near(await t.get('#tl', 'loopStart'), 2, 0.1);
});
test('a range is drawn in the upper half of the ruler, and by I and O', async () => {
  await put(line('ranges')); await t.drag(await ruler(5, 0.2), await ruler(11, 0.2), { hold: true }); assert.ok((await told('range')).every((r) => !r.done)); await t.page.mouse.up(); near(await t.get('#tl', 'rangeStart'), 5, 0.1); near(await t.get('#tl', 'rangeEnd'), 11, 0.1); assert.equal((await told('range')).filter((r) => r.done).length, 1); eq(await told('seek'), []); eq(await told('change'), []);
  await t.focus('#one'); await t.set('#tl', { time: 7 }); await t.key('i'); assert.equal(await t.get('#tl', 'rangeStart'), 7); await t.set('#tl', { time: 9 }); await t.key('o'); eq(await t.run(() => { const x = document.querySelector('#tl'); return [x.rangeStart, x.rangeEnd]; }), [7, 9]);
  await t.key('Alt+x'); assert.equal(await t.get('#tl', 'rangeStart'), null);
  await t.dragBy(await ruler(20, 0.8), 40, 0); assert.ok((await told('seek')).length > 0); assert.equal(await t.get('#tl', 'rangeStart'), null);
});
test('⇧ and a click takes the nearer end of the range; ⇧ and a drag moves the playhead finer', async () => {
  await put(line('range-start="5" range-end="15"')); const a = await ruler(13); await t.page.keyboard.down('Shift'); await t.page.mouse.click(a.x, a.y); await t.page.keyboard.up('Shift'); near(await t.get('#tl', 'rangeEnd'), 13, 0.05); assert.equal(await t.get('#tl', 'rangeStart'), 5);
  await put(line('snap="false"')); const b = await ruler(20); await t.page.mouse.move(b.x, b.y); await t.page.keyboard.down('Shift'); await t.page.mouse.down(); await t.page.mouse.move(b.x + 100, b.y, { steps: 5 }); await t.page.mouse.up(); await t.page.keyboard.up('Shift'); near(await t.get('#tl', 'time'), 20.45, 0.1);
});
test('Escape takes a range away, and a drag over empty lanes makes one across them', async () => {
  await put(line('empty-drag="range"')); await t.drag(await at(9), await at(11, 'B')); near(await t.get('#tl', 'rangeStart'), 9, 0.3); assert.equal(await t.run(() => document.querySelector('#tl').rangeLanes.map((l) => l.label).join('')), 'AB');
  await t.focus('#one'); await clear(); await t.key('Escape'); assert.equal(await t.get('#tl', 'rangeStart'), null); eq(await told('change'), []);
});
test('while it plays the view follows, waits when the person scrolls, and goes on from the ruler', async () => {
  await put(line('playing')); await t.set('#tl', { time: 40 }); const left = () => t.run(() => document.querySelector('#tl').$('.scroll').scrollLeft); await frames(); assert.ok(await left() > 0);
  await clear(); await t.set('#tl', { time: 41 }); await t.run(() => { document.querySelector('#tl').$('.scroll').scrollLeft = 10; }); await frames(3); assert.equal(await t.get('#tl', 'followWaits'), true); await t.set('#tl', { time: 58 }); await frames(); near(await left(), 10, 1); eq((await told('follow')).map((f) => f.on), [false]);
  const r = await ruler(10); await t.page.mouse.click(r.x, r.y); assert.equal(await t.get('#tl', 'followWaits'), false); eq((await told('follow')).map((f) => f.on), [false, true]);
});
test('the line of the playhead is taken over an empty lane, and gives way to a clip', async () => {
  await put(line()); await t.set('#tl', { time: 10 }); await t.dragBy(await at(10, 'B'), 60, 0); near(await t.get('#tl', 'time'), 13, 0.1);
  await t.set('#tl', { time: 8 }); await clear(); const e = await at(7.9); await t.dragBy(e, -40, 0); near((await clip('One')).end, 6, 0.1); assert.equal(await t.get('#tl', 'time'), 8);
});
test('an empty press clears, seeks, or both', async () => {
  for (const [how, chosen, time] of [['clear', 0, 30], ['seek', 1, 10], ['both', 0, 10]]) { await put(line(`empty-press="${how}"`)); await chose('One'); const p = await at(10, 'B'); await t.page.mouse.click(p.x, p.y); assert.equal((await t.run(() => document.querySelector('#tl').chosen.length)), chosen, how); near(await t.get('#tl', 'time'), time, 0.1); }
});
test('+ − and 0 zoom about the playhead, and no event is more than double', async () => {
  await put(line('time="10"').replace('time="30" ', '')); await t.focus('#one'); const x = () => t.run(() => document.querySelector('#tl').x(10)), was = await x(); await t.key('+'); near(await t.get('#tl', 'zoom'), 28, 0.01); near(await x(), was, 1.1); await t.key('-'); near(await t.get('#tl', 'zoom'), 20, 0.01); await t.key('0'); near(await t.get('#tl', 'zoom'), (860 - 136 - 40) / 60, 0.3); await t.run(() => document.querySelector('#tl').zoomBy(9)); near(await t.get('#tl', 'zoom'), (860 - 136 - 40) / 30, 0.6);
});

// ——— Tools

test('a press with the brush lays its length on the grid, and a drag as long as it goes', async () => {
  await put(line('tool="paint" grid="0.5s"')); await t.set('#tl', { brush: { label: 'Kick', color: 3, length: 2 } });
  const p = await at(22.2); await t.page.mouse.click(p.x, p.y); let e = await told('edit'); assert.equal(e.length, 1); eq([e[0].do, e[0].start, e[0].end, e[0].lanes, e[0].brush.label], ['add', 22, 24, ['A'], 'Kick']);
  await clear(); await t.drag(await at(30.2), await at(33.3), { hold: true }); eq(await t.run(() => [...document.querySelector('#tl').shadowRoot.querySelectorAll('.ghost')].map((g) => g.textContent)), ['Kick']); await t.page.mouse.up(); e = await told('edit'); assert.equal(e.length, 1); eq([e[0].start, e[0].end], [30, 33.5]); assert.equal(await t.run(() => document.querySelector('#tl').shadowRoot.querySelectorAll('.ghost').length), 0);
});
test('what is painted over a clip starts after it, or takes its place', async () => {
  for (const [over, start, many] of [['', 8, 0], ['paints-over', 7, 1]]) { await put(line(`tool="paint" grid="1s" ${over}`)); await t.drag(await at(7.2), await at(9.5)); const [e] = await told('edit'); eq([e.start, e.end, e.over.length], [start, 10, many]); }
});
test('⌥ picks up a clip as the brush, and Escape drops what is being drawn', async () => {
  await put(line('tool="paint" grid="1s"')); const p = await at(4); await t.page.keyboard.down('Alt'); await t.page.mouse.click(p.x, p.y); await t.page.keyboard.up('Alt'); eq(await t.run(() => document.querySelector('#tl').brush.length), 6); assert.equal((await told('brush'))[0].clip, 'One');
  await clear(); await t.drag(await at(22), await at(26), { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await told('edit'), []); assert.equal(await t.run(() => document.querySelector('#tl').shadowRoot.querySelectorAll('.ghost').length), 0);
});
test('a brush that goes across lays one on every lane', async () => {
  await put(line('tool="paint" grid="1s"')); await t.set('#tl', { brush: { length: 1, across: true } }); await t.drag(await at(22), await at(24, 'C')); eq((await told('edit'))[0].lanes, ['A', 'B', 'C']);
});
test('two fingers after a started draw: nothing is laid, and it scrolls', async () => {
  const send = await finger(); await put(line('tool="paint" grid="1s"')); const a = await at(12), b = { x: a.x + 80, y: a.y + 30 };
  await send('Start', a); for (let i = 1; i <= 5; i += 1) await send('Move', { x: a.x - i * 8, y: a.y }); const a2 = { x: a.x - 40, y: a.y }; await send('Start', a2, b); for (let i = 1; i <= 8; i += 1) await send('Move', { x: a2.x - i * 10, y: a.y }, { x: b.x - i * 10, y: b.y }); await send('End'); await t.wait(60);
  eq(await told('edit'), []); assert.ok(await t.run(() => document.querySelector('#tl').$('.scroll').scrollLeft) > 40);
});
test('a finger that takes a clip up, or moves it at once, has no name over it', async () => {
  const send = await finger(); await put(line()); await chose('One'); const a = await at(5), open = () => t.run(() => [...document.querySelectorAll('[role=tooltip]')].filter((x) => x.matches(':popover-open')).length), go = async () => { for (let i = 1; i <= 5; i += 1) await send('Move', { x: a.x + i * 12, y: a.y }); };
  await send('Start', a); await t.wait(700); assert.equal(await open(), 0); await go(); await t.wait(40); assert.equal(await open(), 0); await send('End'); assert.ok((await clip('One')).start > 2);
  await send('Start', { x: a.x + 60, y: a.y }); for (let i = 1; i <= 5; i += 1) await send('Move', { x: a.x + 60 - i * 12, y: a.y }); await t.wait(700); assert.equal(await open(), 0); await send('End');
});
test('a finger paints sideways, and only with the brush', async () => {
  const send = await finger(); const go = async () => { const a = await at(20); await send('Start', a); for (let i = 1; i <= 8; i += 1) await send('Move', { x: a.x + i * 10, y: a.y }); await send('End'); await t.wait(40); };
  await put(line('tool="paint" grid="1s"')); await go(); assert.equal((await told('edit')).length, 1); await put(line()); await go(); eq(await told('edit'), []);
});
test('the eraser names all it crossed, once', async () => {
  await put(line('tool="erase"', '<pro-lane label="A"><pro-clip label="1" start="2" end="5"></pro-clip><pro-clip label="2" start="6" end="9"></pro-clip><pro-clip label="3" start="10" end="12"></pro-clip><pro-clip label="4" start="20" end="22"></pro-clip></pro-lane>'));
  await t.drag(await at(3), await at(11), { hold: true }); assert.equal(await t.run(() => [...document.querySelectorAll('pro-clip')].filter((c) => c.matches(':state(wiped)')).length), 3); await t.page.mouse.up(); const e = await told('edit'); assert.equal(e.length, 1); eq([e[0].do, e[0].clips], ['erase', ['1', '2', '3']]);
  const p = await at(21); await clear(); await t.page.mouse.click(p.x, p.y); eq((await told('edit'))[0].clips, ['4']);
});
test('the razor cuts the clip under it, with ⌥ every lane, and nothing where nothing is', async () => {
  await put(line('tool="razor"', '<pro-lane label="A"><pro-clip label="1" start="2" end="9"></pro-clip></pro-lane><pro-lane label="B"><pro-clip label="2" start="4" end="12"></pro-clip></pro-lane>')); const p = await at(6);
  await t.page.mouse.move(p.x, p.y); assert.equal(await t.run(() => document.querySelector('#tl').$('.razor').hidden), false); await t.page.mouse.click(p.x, p.y); let [e] = await told('edit'); eq([e.do, e.clips], ['split', ['1']]); near(e.time, 6, 0.05);
  await clear(); await t.page.keyboard.down('Alt'); await t.page.mouse.click(p.x, p.y); await t.page.keyboard.up('Alt'); [e] = await told('edit'); eq(e.clips, ['1', '2']); await clear(); const q = await at(20); await t.page.mouse.click(q.x, q.y); eq(await told('edit'), []);
});
test('without a pointer: Enter lays the brush, Delete takes a range off, S splits', async () => {
  await put(line('tool="paint" grid="1s"')); await t.set('#tl', { brush: { length: 2 } }); await t.run(() => document.querySelectorAll('pro-lane')[1].$('.words').focus()); await t.key('Enter'); eq((await told('edit')).map((e) => [e.do, e.start, e.end, e.lanes]), [['add', 30, 32, ['B']]]);
  await put(line('range-start="4" range-end="14"')); await t.focus('#one'); await t.key('s'); await t.run(() => document.querySelectorAll('pro-lane')[1].$('.words').focus()); await t.key('Delete'); const e = await told('edit'); eq(e.map((x) => [x.do, x.clips, x.start, x.end]), [['split', ['One', 'Two'], 4, 14], ['erase', ['One', 'Two'], 4, 14]]); eq(await told('remove'), []);
});
test('each tool has its own help, and its name is on the element', async () => {
  await put(line()); eq(await t.run(() => ['select', 'paint', 'razor'].map((x) => { const tl = document.querySelector('#tl'); tl.tool = x; return tl.help.mouse[0][1]; })), ['Moves a clip, or draws a box', 'Lays one', 'Splits the clip there']); await frames(); assert.equal(await t.run(() => document.querySelector('#tl').getAttribute('tool')), 'razor');
});

// ——— Moving, copying and closing up

const TWO = '<pro-lane label="A" kind="v"><pro-clip label="1" start="2" end="6"></pro-clip></pro-lane><pro-lane label="B" kind="v"><pro-clip label="2" start="8" end="12"></pro-clip></pro-lane><pro-lane label="C" kind="v"></pro-lane><pro-lane label="D" kind="s"></pro-lane>';
test('clips on two lanes go down together, or not at all', async () => {
  await put(line('', TWO)); await chose('1', '2'); const a = await at(4), d = (await at(4, 'B')).y - a.y; await t.dragBy(a, 100, d); eq([await laneOf('1'), await laneOf('2')], ['B', 'C']); near((await clip('1')).start, 7, 0.02); near((await clip('2')).start, 13, 0.02); assert.equal((await told('change')).length, 1); await undo(); eq([await laneOf('1'), await laneOf('2'), (await clip('1')).start], ['A', 'B', 2]); await redo(); eq([await laneOf('1'), await laneOf('2')], ['B', 'C']);
  await put(line('', TWO)); await chose('1', '2'); await t.dragBy(await at(4), 100, d * 2); eq([await laneOf('1'), await laneOf('2')], ['A', 'B']);
});
test('⌥ at the release copies, and let go of before that it moves', async () => {
  await put(line()); await t.dragBy(await at(5), 200, 0, { keys: ['Alt'] }); const [e] = await told('edit'); eq([e.do, e.clips, e.copyOf, e.lanes], ['duplicate', ['One'], ['One'], ['A']]); near(e.times[0], 12, 0.3); assert.equal((await clip('One')).start, 2); eq(await told('change'), []);
  await put(line()); await t.page.keyboard.down('Alt'); await t.dragBy(await at(5), 160, 0, { hold: true }); await t.page.keyboard.up('Alt'); const p = await at(5); await t.page.mouse.move(p.x + 166, p.y); await t.page.mouse.up(); eq(await told('edit'), []); assert.ok((await clip('One')).start > 9); assert.equal((await told('change')).length, 1);
});
test('Escape puts a moved clip back exactly, and tells no change', async () => {
  await put(line()); await t.dragBy(await at(5), 100, 60, { hold: true }); assert.ok((await clip('One')).start > 5); await t.key('Escape'); await t.page.mouse.up(); eq([await clip('One'), await laneOf('One')], [{ start: 2, end: 8 }, 'A']); eq(await told('change'), []); const r = await told('release'); assert.equal(r.at(-1).changed ?? false, false);
});
test('where clips may not lie over each other, one slides to the nearest free place', async () => {
  await put(line('overlap="refuse"')); await t.dragBy(await at(5), 160, 0); const { start } = await clip('One'); assert.ok(Math.abs(start - 6) < 0.05 || Math.abs(start - 18) < 0.05, String(start)); await t.dragBy(await at(start + 5.8), 80, 0); assert.ok((await clip('One')).end <= 60);
});
test('one that takes the place of others trims them, and tells which are covered', async () => {
  await put(line('overlap="replace"')); await t.dragBy(await at(5), 100, 0, { keys: ['Control'] }); near((await clip('One')).start, 7, 0.05); near((await clip('Two')).start, 13, 0.05); assert.equal((await told('change'))[0].from.pieces.length, 2); await undo(); assert.equal((await clip('Two')).start, 12);
  await put(line('overlap="replace"', '<pro-lane label="A"><pro-clip label="Big" start="2" end="12"></pro-clip><pro-clip label="Small" start="20" end="22"></pro-clip></pro-lane>')); await t.dragBy(await at(5), 15 * 20, 0); eq((await told('edit')).map((e) => [e.do, e.clips]), [['crop', ['Small']]]);
});
test('a ripple trim moves the three that follow, and one undo puts all back', async () => {
  await put(line('ripple="on"', `<pro-lane label="A">${[2, 8, 12, 16].map((s, i) => `<pro-clip label="${i}" start="${s}" end="${s + 3}"></pro-clip>`).join('')}</pro-lane>`)); await chose('0'); await t.dragBy(await at(4.8), 40, 0, { keys: ['Control'] }); near((await clip('0')).end, 7, 0.05); eq(await Promise.all([1, 2, 3].map(async (i) => Math.round((await clip(String(i))).start))), [10, 14, 18]); const c = await told('change'); assert.equal(c.length, 1); assert.equal(c[0].from.pieces.length, 4); await undo(); eq(await Promise.all([0, 1, 2, 3].map(async (i) => (await clip(String(i))).start)), [2, 8, 12, 16]); assert.equal((await clip('0')).end, 5);
});
test('taking off with ripple closes up in the same step', async () => {
  await put(line('ripple="on"')); await t.run(() => document.addEventListener('remove', (e) => e.detail.clips.forEach((c) => c.remove()), { once: true })); await t.focus('#one'); await t.key('Delete'); assert.equal((await clip('Two')).start, 6); eq((await told('remove'))[0].moves, [{ clip: 'Two', start: 6, end: 12 }]); assert.equal((await told('change'))[0].how, 'ripple');
});
test('a lane that holds its clips together makes room, and closes up', async () => {
  await put(line('', '<pro-lane label="A" magnetic><pro-clip label="1" start="0" end="4"></pro-clip><pro-clip label="2" start="4" end="6"></pro-clip><pro-clip label="3" start="6" end="12"></pro-clip></pro-lane>')); await t.dragBy(await at(2), 9.5 * 20, 0); eq([await clip('2'), await clip('3'), await clip('1')], [{ start: 0, end: 2 }, { start: 2, end: 8 }, { start: 8, end: 12 }]); assert.equal((await told('change')).length, 1); await undo(); eq(await clip('1'), { start: 0, end: 4 });
});
test('linked clips go together, and ⌥ takes one alone', async () => {
  const L = '<pro-lane label="A"><pro-clip label="Picture" start="2" end="8" link="x"></pro-clip></pro-lane><pro-lane label="B" kind="s"><pro-clip label="Sound" start="2" end="8" link="x"></pro-clip></pro-lane>';
  await put(line('', L)); await t.dragBy(await at(5), 100, 0); near((await clip('Sound')).start, 7, 0.05); await t.dragBy(await at(12.8), -40, 0); near((await clip('Sound')).end, 11, 0.05); near((await clip('Picture')).end, 11, 0.05);
  await put(line('', L)); const p = await at(5); await t.page.keyboard.down('Alt'); await t.page.mouse.click(p.x, p.y); await t.page.keyboard.up('Alt'); eq(await t.run(() => document.querySelector('#tl').chosen.map((c) => c.label)), ['Picture']);
});
test('chosen clips that end at the same time are trimmed alike', async () => {
  await put(line('', '<pro-lane label="A"><pro-clip label="1" start="2" end="8"></pro-clip></pro-lane><pro-lane label="B"><pro-clip label="2" start="4" end="8"></pro-clip></pro-lane><pro-lane label="C"><pro-clip label="3" start="4" end="9"></pro-clip></pro-lane>')); await chose('1', '2', '3'); await t.dragBy(await at(7.8), 60, 0); near((await clip('1')).end, 11, 0.02); near((await clip('2')).end, 11, 0.02); assert.equal((await clip('3')).end, 9);
});
test('five arrows are one change, and held at the edge it keeps scrolling', async () => {
  await put(line()); await t.focus('#one'); await t.key(...Array(5).fill('ArrowRight')); await t.wait(560); assert.equal((await told('change')).length, 1); near((await clip('One')).start, 2 + 50 * F, 1e-6); await undo(); assert.equal((await clip('One')).start, 2);
  const a = await at(5), e = await t.at('#tl', '.scroll'); await t.drag(a, { x: e.r - 6, y: a.y }, { hold: true }); const s1 = (await clip('One')).start; await t.wait(400); const s2 = (await clip('One')).start; await t.wait(300); const s3 = (await clip('One')).start; await t.page.mouse.up(); assert.ok(s2 > s1 + 0.5 && s3 > s2 + 0.5, `${s1} ${s2} ${s3}`);
});
test('an empty stretch is pointed at, chosen and closed', async () => {
  await put(line('gaps')); const p = await at(10); await t.page.mouse.move(p.x, p.y); await t.page.mouse.click(p.x, p.y); const [g] = await told('gap'); eq([g.lane, g.start, g.end], ['A', 8, 12]); await t.focus('#one'); await t.run(() => document.querySelector('#tl').gapped({ lane: document.querySelector('pro-lane'), start: 8, end: 12 }, true)); await t.key('Delete'); eq((await told('edit')).map((e) => [e.do, e.start, e.end]), [['close', 8, 12]]); eq(await told('remove'), []);
});
test('the commands say what they are about: the range, what is chosen, or what is under the playhead', async () => {
  await put(line()); await t.set('#tl', { time: 14 }); await t.focus('#one'); await chose('Two'); await t.key('Control+c', 'Control+x', 'Control+v', 'Control+d', 'm', 'Control+j', 's'); eq((await told('edit')).map((e) => [e.do, e.clips.join()]), [['copy', 'Two'], ['cut', 'Two'], ['paste', ''], ['duplicate', 'Two'], ['mute', 'Two'], ['join', 'Two'], ['split', 'Two']]);
  await put(line('edits="copy"')); await t.focus('#one'); await t.key('Control+c', 'Control+d', 's'); eq((await told('edit')).map((e) => e.do), ['copy']); await t.key('Control+a'); assert.equal(await t.run(() => document.querySelector('#tl').chosen.length), 2); await t.key('Control+Shift+a'); assert.equal(await t.run(() => document.querySelector('#tl').chosen.length), 0);
});
test('⇧ takes a run, ⌘ one more', async () => {
  await put(line('', `<pro-lane label="A">${[2, 6, 10, 14].map((s, i) => `<pro-clip label="${i}" start="${s}" end="${s + 3}"></pro-clip>`).join('')}</pro-lane>`)); const c = async (i, key) => { const p = await at([2, 6, 10, 14][i] + 1.5); if (key) await t.page.keyboard.down(key); await t.page.mouse.click(p.x, p.y); if (key) await t.page.keyboard.up(key); }, all = () => t.run(() => document.querySelector('#tl').chosen.map((x) => x.label).join('')); await c(0); await c(2, 'Shift'); assert.equal(await all(), '012'); await c(1, 'Control'); assert.equal(await all(), '02'); await c(3, 'Control'); assert.equal(await all(), '023');
});
test('one stop for Tab, the arrows and Page keys go on, and ⌥ moves the clip', async () => {
  await put(`<button id="a">a</button>${line('', TWO)}<button id="b">b</button>`); await frames(); assert.equal(await t.run(() => [...document.querySelectorAll('pro-clip')].filter((c) => c.tabIndex === 0).length), 1); const name = () => t.run(() => document.activeElement.label);
  await t.run(() => document.querySelector('pro-clip').focus()); await t.key('ArrowDown'); assert.equal(await name(), '2'); await t.key('Alt+ArrowDown'); assert.equal(await laneOf('2'), 'C'); await t.key('Alt+ArrowDown'); assert.equal(await laneOf('2'), 'C'); await t.key('Tab'); assert.notEqual(await t.focused(), 'pro-clip'); await t.wait(20); assert.equal((await told('change')).length, 1);
  await put(line()); await t.focus('#one'); await t.key('PageDown'); assert.equal(await name(), 'Two'); await t.key('PageUp'); assert.equal(await name(), 'One');
});
test('what is carried in shows where it will stand, and is told with its lane and time', async () => {
  await put(`<div id="chip" style="width:80px;height:24px">Chip</div>${line('accepts="sound"')}`); await t.run(() => window.ui.carry(document.querySelector('#chip'), { data: () => ({ kind: 'sound', items: [{ id: 7 }], text: 'Chip', length: 3 }) }));
  const to = await at(18.2, 'B'); await t.drag(await t.at('#chip'), to, { hold: true }); eq(await t.run(() => [...document.querySelector('#tl').shadowRoot.querySelectorAll('.ghost')].map((g) => [g.textContent, Math.round(g.getBoundingClientRect().width)])), [['Chip', 60]]); await t.page.mouse.up(); const [p] = await told('place'); assert.equal(p.lane, 'B'); near(p.time, 18, 0.3); assert.equal(p.kind, 'sound');
});
test('the foot says what is chosen', async () => { await put(line('', '', '').replace('</pro-timeline>', '<span slot="foot"></span></pro-timeline>')); await t.run(() => document.querySelector('#tl').choose(document.querySelector('#one'))); await t.run(() => document.querySelector('#tl').choose(document.querySelector('#two'), true)); assert.equal(await t.get('#tl', 'chosenText'), '2 clips, 16.0 s, from 00:02:00'); });

// ——— Lanes

const HEAD = '<pro-lane id="a" label="A" controls="mute solo eye lock"><pro-clip label="1" start="2" end="6"></pro-clip></pro-lane><pro-lane id="b" label="B"></pro-lane><pro-lane id="c" label="C"></pro-lane>';
const key = (k, lane = 'a') => t.run(([l, x]) => { const r = document.querySelector(`#${l}`).$(x.startsWith('.') ? x : `[data-k=${x}]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, w: r.width, t: r.y, b: r.bottom }; }, [lane, k]);
test('a button of the head is one change with its prop, comes back, and ⌥ says alone', async () => {
  await put(line('', HEAD)); let p = await key('mute'); await t.page.mouse.click(p.x, p.y); eq(await t.get('#a', 'muted'), true); let c = await told('change'); eq(c.map(({ on, prop, from, to, alone }) => [on, prop, from, to, alone ?? null]), [['pro-lane', 'muted', { muted: false }, { muted: true }, null]]); await t.run(() => document.querySelector('#a').restore(window.raw.change.from)); assert.equal(await t.get('#a', 'muted'), false);
  await clear(); p = await key('solo'); await t.page.keyboard.down('Alt'); await t.page.mouse.click(p.x, p.y); await t.page.keyboard.up('Alt'); [c] = await told('change'); eq([c.prop, c.alone], ['solo', true]); eq(await told('choose'), []);
});
test('a lane that is not heard is quieter, and its buttons are not', async () => {
  await put(line('', HEAD)); await t.run(() => { document.querySelector('#a').silent = true; }); await frames(3); eq(await t.run(() => { const a = document.querySelector('#a'), c = (x) => getComputedStyle(a.$(x)).color; return [getComputedStyle(a.$('.keys')).opacity === '1', c('.words') !== getComputedStyle(a).color, document.querySelector('pro-clip').matches(':state(dull)'), /silent/.test(a.$('.words').getAttribute('aria-label'))]; }), [true, true, true, true]);
});
test('the height goes by its edge, by keys, and back with a double click', async () => {
  await put(line('', HEAD)); let p = await key('.size'); await t.dragBy({ x: p.x, y: p.y }, 0, 40); assert.equal(await t.get('#a', 'height'), 88); near((await key('.row')).h, 88, 1); eq((await told('change')).map((c) => [c.prop, c.from, c.to]), [['height', { height: null }, { height: 88 }]]); eq(await told('choose'), []);
  p = await key('.size'); await t.dragBy(p, 0, -300); assert.equal(await t.get('#a', 'height'), 24); await clear(); p = await key('.size'); await t.page.mouse.dblclick(p.x, p.y); assert.equal(await t.get('#a', 'height'), null); assert.equal((await told('change')).length, 1);
  await clear(); await t.run(() => document.querySelector('#a').$('.size').focus()); await t.key('ArrowDown', 'ArrowDown', 'Shift+ArrowDown'); assert.equal(await t.get('#a', 'height'), 57); await t.wait(560); assert.equal((await told('change')).length, 1);
});
test('a lane goes to another place by its head and by ⌥↓, told alike', async () => {
  await put(line('', HEAD)); const names = () => t.run(() => document.querySelector('#tl').lanes.map((l) => l.label).join('')); const a = await key('.words'), c = await key('.words', 'c'); await t.drag({ x: a.x, y: a.y }, { x: a.x, y: c.y - 16 }); const one = await told('order'); assert.equal(await names(), 'BAC'); assert.equal((await told('change'))[0].prop, 'lanes'); await undo(); assert.equal(await names(), 'ABC');
  await clear(); await t.run(() => document.querySelector('#a').focus()); await t.key('Alt+ArrowDown'); assert.equal(await names(), 'BAC'); eq((await told('order')).map(({ lane, before }) => [lane, before]), one.map(({ lane, before }) => [lane, before])); assert.equal(await t.run(() => document.activeElement.label), 'A');
});
test('a press on the head chooses a lane, ⇧ a run, and F2 names it', async () => {
  await put(line('', HEAD)); const a = await key('.words'), c = await key('.words', 'c'), all = () => t.run(() => document.querySelector('#tl').lanes.filter((l) => l.selected).map((l) => l.label).join('')); await t.page.mouse.click(a.x, a.y); assert.equal(await all(), 'A'); await t.page.keyboard.down('Shift'); await t.page.mouse.click(c.x, c.y); await t.page.keyboard.up('Shift'); assert.equal(await all(), 'ABC'); assert.equal((await told('choose')).length, 2);
  await t.run(() => document.querySelector('#b').focus()); await t.key('F2'); await t.page.keyboard.type('Bass'); await t.key('Enter'); assert.equal(await t.get('#b', 'label'), 'Bass'); eq((await told('change')).at(-1).to, { label: 'Bass' });
});
test('on a lane of states an edge is of two clips, in one change', async () => {
  const T = '<pro-lane label="A" tiles><pro-clip label="1" start="0" end="10"></pro-clip><pro-clip label="2" start="10" end="20"></pro-clip><pro-clip label="3" start="20" end="30"></pro-clip></pro-lane>'; await put(line('', T)); await t.dragBy(await at(10.2), 60, 0); near((await clip('1')).end, 13, 0.02); near((await clip('2')).start, 13, 0.02); let c = await told('change'); assert.equal(c.length, 1); assert.equal(c[0].from.pieces.length, 2); await undo(); eq([(await clip('1')).end, (await clip('2')).start], [10, 10]);
  await put(line('', T)); await t.dragBy(await at(15), 60, 0); const [x, y, z] = await Promise.all(['1', '2', '3'].map((l) => clip(l))); near(x.end, y.start, 1e-6); near(y.end, z.start, 1e-6); near(y.start, 13, 0.05); near(y.end - y.start, 10, 1e-6);
  await put(line('', T)); await t.run(() => document.addEventListener('remove', (e) => e.detail.clips.forEach((k) => k.remove()), { once: true })); await t.run(() => document.querySelectorAll('pro-clip')[1].focus()); await t.key('Delete'); assert.equal((await clip('1')).end, 20);
});
const inked = (sel, part) => t.run(([s, p]) => { const el = document.querySelector(s), c = (p ? el.shadowRoot.querySelector(p) : el.shadowRoot).querySelector('canvas'); if (!c?.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n += 1; return n; }, [sel, part]);
test('a folded group shows what is in it as bars, and its lanes are away', async () => {
  await put(line('', '<pro-lane id="g" label="Drums" kind="group"><pro-lane label="Kick"><pro-clip label="k" start="2" end="8"></pro-clip></pro-lane><pro-lane label="Snare"><pro-clip label="s" start="10" end="14"></pro-clip></pro-lane></pro-lane>')); const seen = () => t.run(() => document.querySelector('pro-lane pro-lane').getBoundingClientRect().height); assert.ok(await seen() > 20);
  const f = await key('.fold', 'g'); await t.page.mouse.click(f.x, f.y); await frames(3); assert.equal(await t.get('#g', 'open'), false); eq((await told('fold')).map((e) => [e.lane, e.value, e.open]), [['Drums', 'g', false]]); assert.equal(await seen(), 0); assert.ok(await inked('#g', '.back') > 200); await t.page.mouse.click(f.x, f.y); await frames(3); assert.ok(await seen() > 20);
});
test('rows that sort themselves out never lie over each other', async () => {
  await put(line('', '<pro-lane label="A" rows="auto" height="90"><pro-clip label="1" start="2" end="8"></pro-clip><pro-clip label="2" start="4" end="10"></pro-clip><pro-clip label="3" start="6" end="7"></pro-clip><pro-clip label="4" start="9" end="12"></pro-clip></pro-lane>')); await frames(3); const r = await t.run(() => [...document.querySelectorAll('pro-clip')].map((c) => { const b = c.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; })); for (let i = 0; i < 4; i += 1) for (let j = i + 1; j < 4; j += 1) assert.ok(r[i][1] <= r[j][0] + 1 || r[j][1] <= r[i][0] + 1 || r[i][3] <= r[j][2] || r[j][3] <= r[i][2], `${i} ${j}`);
});
test('what a lane says over time is drawn, and its faults can be read', async () => {
  await put(line('', '<pro-lane id="a" label="A" empty="Drop a clip here"></pro-lane>')); assert.equal(await t.run(() => document.querySelector('#a').$('.none').hidden), false); await t.run(() => { const a = document.querySelector('#a'); a.bands = [{ start: 0, end: 5, value: 0.8 }, { start: 5, end: 9, value: 0.4, sure: false }, { start: 9, end: 14, sure: null }]; a.faults = [{ start: 3, end: 4, text: 'Clips', kind: 'danger' }]; }); await frames(3); assert.ok(await inked('#a', '.back') > 500); assert.equal(await t.run(() => document.querySelector('#a').$('.said').textContent), 'Clips, 00:03:00 to 00:04:00'); assert.equal(await t.run(() => document.querySelector('#a').shadowRoot.querySelectorAll('.fault').length), 1);
});

// ——— What a clip shows

const WAVE = `(() => { const n = 2000; return { rate: 100, max: Array.from({ length: n }, (_, i) => Math.abs(Math.sin(i * .05)) * .9 + .05), min: Array.from({ length: n }, (_, i) => -Math.abs(Math.sin(i * .05)) * .9 - .05) }; })()`;
const wave = (sel) => t.page.evaluate(([s, w]) => { document.querySelector(s).peaks = eval(w); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, [sel, WAVE]);
// The columns of ink between two times, as numbers.
const slice = (sel, from, to) => t.run(([s, a, b]) => { const tl = document.querySelector('#tl'), el = document.querySelector(s), c = el.shadowRoot.querySelector('.pic canvas'), r = c.getBoundingClientRect(), k = c.width / r.width, x0 = Math.round((tl.x(a) - r.left) * k), w = Math.round((b - a) * tl.zoom * k), d = c.getContext('2d').getImageData(x0, 0, w, c.height).data, out = []; for (let x = 0; x < w; x += 1) { let n = 0; for (let y = 0; y < c.height; y += 1) n += d[(y * w + x) * 4 + 3] > 40 ? 1 : 0; out.push(n); } return out; }, [sel, from, to]);
test('a trimmed start goes on in the source, and what is seen stays where it was', async () => {
  await put(line('zoom="40" time="0" snap="false"', '<pro-lane label="A" height="80"><pro-clip id="one" label="One" start="2" end="10" source="20"></pro-clip></pro-lane>')); await wave('#one'); const was = await slice('#one', 6, 8); assert.ok(Math.max(...was) - Math.min(...was) > 10, String(was)); await chose('One'); await frames(3);
  await t.dragBy(await at(2.05), 80, 0, { keys: ['Control'] }); await frames(3); const c = await clip('One', 'start', 'end', 'offset'); near(c.start, 4, 0.02); near(c.offset, 2, 0.02); assert.equal(c.end, 10); const now = await slice('#one', 6, 8); const off = was.filter((n, i) => Math.abs(n - now[i]) > 3).length; assert.ok(off < was.length * 0.06, `${off} of ${was.length} columns moved`); await undo(); eq(await clip('One', 'start', 'offset'), { start: 2, offset: 0 });
});
test('a trim stops where the source ends, and says so', async () => {
  await put(line('', '<pro-lane label="A"><pro-clip label="One" start="5" end="10" offset="1" source="8"></pro-clip></pro-lane>')); await t.dragBy(await at(9.8), 200, 0, { hold: true }); assert.match(await t.run(() => document.querySelector('body > [popover]').textContent), /End of the file/); await t.page.mouse.up(); assert.equal((await clip('One')).end, 12); await t.dragBy(await at(5.2), -100, 0); eq(await clip('One', 'start', 'offset'), { start: 4, offset: 0 });
});
test('a slip moves the source under the clip, by the tool and by keys', async () => {
  await put(line('tool="slip"', '<pro-lane label="A"><pro-clip id="one" label="One" start="5" end="10" offset="2" source="12"></pro-clip></pro-lane>')); await t.dragBy(await at(7), 40, 0, { hold: true }); assert.equal(await t.run(() => document.querySelector('#tl').shadowRoot.querySelectorAll('.ghost.slip').length), 1); await t.page.mouse.up(); let c = await clip('One', 'start', 'end', 'offset'); eq([c.start, c.end], [5, 10]); near(c.offset, 0, 0.3); const [e] = await told('change'); assert.equal(e.how, 'slip'); assert.equal(e.from.pieces[0].offset, 2); await undo(); assert.equal((await clip('One', 'offset')).offset, 2);
  await t.focus('#one'); await t.key('Alt+Shift+ArrowRight'); c = await clip('One', 'start', 'end', 'offset'); eq([c.start, c.end], [5, 10]); assert.notEqual(c.offset, 2);
});
test('an end that stretches changes the speed, and what it is made of stays', async () => {
  await put(line('', '<pro-lane label="A"><pro-clip label="One" start="5" end="10" source="5" stretch></pro-clip></pro-lane>')); await t.dragBy(await at(9.8), 100, 0, { keys: ['Control'] }); const c = await clip('One', 'end', 'rate'); near(c.end, 15, 0.02); near(c.rate, 0.5, 0.002);
});
test('a clip that repeats has a seam at each turn', async () => {
  await put(line('time="0"', '<pro-lane label="A" height="80"><pro-clip id="one" label="One" start="0" end="20" source="5" loops></pro-clip></pro-lane>')); await frames(3); const s = await slice('#one', 1, 19), high = Math.max(...s), at_ = s.map((n, i) => (n === high ? i : -1)).filter((i) => i >= 0); eq([...new Set(at_.map((i) => Math.round(i / 20) + 1))], [5, 10, 15]); assert.match(await t.run(() => document.querySelector('#one').$('.speed').textContent), /×4/);
});
test('a picture is only as wide as what is seen, and little clips have no words', async () => {
  await put(line('', '<pro-lane label="A"><pro-clip id="one" label="One" start="0" end="60" source="60"></pro-clip><pro-clip id="s" label="Little" start="60" end="60.4"></pro-clip></pro-lane>')); await wave('#one');
  for (const zoom of [1, 14, 200]) { await t.run((z) => document.querySelector('#tl').zoomTo(z, 0), zoom); await frames(3); const [w, view] = await t.run(() => [document.querySelector('#one').shadowRoot.querySelector('.pic').offsetWidth, document.querySelector('#tl').$('.scroll').clientWidth]); assert.ok(w > 0 && w <= view * 2 + 2, `${zoom}: ${w} of ${view}`); }
  await t.run(() => { const tl = document.querySelector('#tl'); tl.zoomTo(25, 0); tl.scrollFrom(2); }); await frames(3); assert.equal(await t.run(() => document.querySelector('#s').innerText || (document.querySelector('#s').$('.bar').hidden ? '' : 'words')), ''); assert.ok(await t.run(() => document.querySelector('#s').getBoundingClientRect().width) >= 2);
});
test('the words on a clip are never cut in half, and give way in their order', async () => {
  await put(line('', '<pro-lane label="A"><pro-clip id="one" label="Kick" start="2" end="12" takes="8" chosen-take="3" rate="1.25" icon="agent"></pro-clip></pro-lane>')); const gone = await t.run(async () => { const c = document.querySelector('#one'), out = []; for (let w = 10; w > 1; w -= 0.25) { c.end = c.start + w; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const seen = ['name', 'long', 'takes', 'speed'].filter((k) => !c.$(`.${k}`).hidden); for (const k of seen.slice(1)) { const e = c.$(`.${k}`), r = document.createRange(); r.selectNodeContents(e); if (r.getBoundingClientRect().width > e.getBoundingClientRect().width + 1) out.push(`cut ${k} at ${w}`); } const order = ['name', 'long', 'takes', 'speed']; if (seen.some((k, i) => k !== order[i])) out.push(`${seen} at ${w}`); } return out; }); eq(gone, []);
});
test('a clip is named in the words of its timeline', async () => {
  await put(line('units="bars" tempo="120"')); assert.equal(await t.run(() => document.querySelector('#one').getAttribute('aria-label')), 'One, bar 2 to 5'); await put(line()); assert.equal(await t.run(() => document.querySelector('#one').getAttribute('aria-label')), 'One, 00:02:00 to 00:08:00');
});
test('double click and Enter open a clip, F2 names it', async () => {
  await put(line()); const p = await at(5); await t.page.mouse.dblclick(p.x, p.y); await t.key('Enter'); eq((await told('open')).map((e) => e.clip), ['One', 'One']); await t.key('F2'); await t.page.keyboard.type('Kick'); await t.key('Enter'); assert.equal(await t.get('#one', 'label'), 'Kick');
});

// ——— Fades, the level and what is over a join

const dot = async (side) => { await t.page.mouse.move((await at(5)).x, (await at(5)).y); await frames(3); return t.at('#one', `.${side}`); };
test('a fade by hand and by keys is the same number, and comes back', async () => {
  await put(line('snap="false"')); await chose('One'); let p = await dot('fade-in'); await t.dragBy(p, 40, 0); const byHand = (await clip('One', 'fadeIn')).fadeIn; near(byHand, 2, 0.06); eq((await told('change')).map((c) => c.how), ['fade']); await undo(); assert.equal((await clip('One', 'fadeIn')).fadeIn, 0);
  await t.run(() => document.querySelector('#one').$('.fade-in').focus()); await t.key(...Array(6).fill('ArrowRight')); near((await clip('One', 'fadeIn')).fadeIn, 2, 1e-6); await t.key('Shift+ArrowLeft'); near((await clip('One', 'fadeIn')).fadeIn, 2 - F, 1e-6); await t.key('Delete'); assert.equal((await clip('One', 'fadeIn')).fadeIn, 0); eq(await told('remove'), []);
  p = await dot('fade-out'); await t.dragBy(p, -60, 50); eq((await clip('One', 'curveOut')).curveOut !== 'equal', true); const { fadeOut } = await clip('One', 'fadeOut'); near(fadeOut, 3, 0.1); p = await dot('fade-in'); await t.dragBy(p, 400, 0); near((await clip('One', 'fadeIn')).fadeIn + fadeOut, 6, 1e-6);
});
test('a clip too small for it has no fade to take, and the end stays free', async () => {
  await put(line('snap="false"', '<pro-lane label="A"><pro-clip id="one" label="One" start="2" end="3.9"></pro-clip><pro-clip label="Two" start="12" end="18"></pro-clip></pro-lane>')); await chose('One', 'Two'); await frames(3); assert.equal(await t.run(() => Boolean(document.querySelector('#one').$('.dot'))), false); await chose('Two'); await t.dragBy(await at(12.2), 40, 0); near((await clip('Two')).start, 14, 0.05); assert.equal((await clip('Two', 'fadeIn')).fadeIn, 0);
});
test('the level rests at nothing, passes it with ⌘, and takes all that is chosen along', async () => {
  const L = '<pro-lane label="A" height="120"><pro-clip id="one" label="One" start="2" end="8" gain="3" level-line></pro-clip><pro-clip id="two" label="Two" start="12" end="18" gain="0" level-line></pro-clip></pro-lane>';
  for (const [keys, end] of [[[], (v) => assert.equal(v, 0)], [['Control'], (v) => assert.ok(v !== 0 && Math.abs(v) <= 0.45, String(v))]]) {
    await put(line('', L)); const top = async (gain) => { await t.set('#one', { gain }); await frames(3); return (await t.at('#one', '.level')).y; }, y = Math.round(await top(0.2) - await top(3)), p = await t.at('#one', '.level'); await t.dragBy({ x: p.x + 20, y: p.y }, 0, y, { keys }); end((await clip('One', 'gain')).gain);
  }
  await put(line('', L.replace('gain="3"', 'gain="-3"'))); await chose('One', 'Two'); await t.run(() => document.querySelector('#two').$('.level').focus()); await t.key('ArrowUp', 'ArrowUp'); eq([(await clip('One', 'gain')).gain, (await clip('Two', 'gain')).gain], [-1, 2]); await t.wait(560); const c = await told('change'); assert.equal(c.length, 1); assert.equal(c[0].how, 'gain'); await undo(); eq([(await clip('One', 'gain')).gain, (await clip('Two', 'gain')).gain], [-3, 0]);
  const p = await t.at('#two', '.level'); await t.page.mouse.dblclick(p.x + 20, p.y); eq([(await clip('One', 'gain')).gain, (await clip('Two', 'gain')).gain], [-3, 0]);
});
test('while an end, a fade or the level of a clip is in the hand only that is drawn, and filled, and however it is let go of all is drawn again', async () => {
  // Each time anew, for in Safari a clip has a ring once a key has gone down.
  await t.open({ deviceScaleFactor: 3 }); const begin = async () => { await put(line('snap="false"', '<pro-lane label="A" height="120"><pro-clip id="one" label="One" start="2" end="30" fade-in="10" fade-out="10" level-line selected></pro-clip></pro-lane>')); await frames(4); }, accent = await t.colour('accent');
  // Which of them are white, as they rest, and which are filled. The line of the level says how loud it is, and stays.
  const drawn = async () => {
    const at = await t.run(() => { const c = document.querySelector('#one'), r = c.getBoundingClientRect(), dot = (side) => { const el = c.$(side), b = el.getBoundingClientRect(), a = getComputedStyle(el, '::after'); return [b.x + b.width / 2, b.y + parseFloat(a.top) + parseFloat(a.height) / 2]; }, l = c.$('.level'), a = getComputedStyle(l, '::after'); return { start: [r.left + 3.5, r.top + r.height * 0.7], end: [r.right - 3.5, r.top + r.height * 0.7], 'fade in': dot('.fade-in'), 'fade out': dot('.fade-out'), level: [r.left + 110, l.getBoundingClientRect().y + parseFloat(a.top) + parseFloat(a.marginTop) + parseFloat(a.height) / 2] }; });
    const all = Object.entries(at), c = await t.colours(all.map(([, p]) => p), 1, 1); return { white: all.filter(([k], i) => k !== 'level' && c[i].every((v) => v > 195)).map(([k]) => k).sort().join(', '), filled: all.filter((_, i) => alike(c[i], accent, 12)).map(([k]) => k).join(', ') };
  };
  const rest = { white: 'end, fade in, fade out, start', filled: '' }; await begin(); eq(await drawn(), rest);
  const out = { 'let go of': () => t.page.mouse.up(), Escape: () => t.key('Escape'), 'another window': () => t.run(() => dispatchEvent(new Event('blur'))) };
  for (const [what, part, dx, dy] of [['start', '.end.a', -30, 0], ['end', '.end.b', 30, 0], ['fade in', '.fade-in', 30, 0], ['fade out', '.fade-out', -30, 0], ['level', '.level', 0, 12]]) for (const [how, go] of Object.entries(out)) {
    await begin(); await t.dragBy(await t.at('#one', part), dx, dy, { hold: true }); await frames(3); eq(await drawn(), { white: '', filled: what }, `${what} is held`);
    await go(); await frames(3); eq(await drawn(), rest, `${what}, ${how}`); await t.page.mouse.up();
  }
});
test('while an end of a transition is in the hand only that one is drawn, and filled, and however it is let go of both are drawn again', async () => {
  await t.open({ deviceScaleFactor: 3 }); await put(line('snap="false"', '<pro-lane label="A" height="70"><pro-clip label="One" start="2" end="14"></pro-clip><pro-clip label="Two" start="14" end="26"></pro-clip><pro-transition id="x" start="9" end="19" selected></pro-transition></pro-lane>')); await frames(4); const accent = await t.colour('accent');
  // Its edge has the same colour. At rest a light stroke stands inside that, and the one that is held is one with it, and wider.
  const drawn = async () => { const r = await t.at('#x'), c = await t.colours([[r.l + 4, r.y], [r.r - 4, r.y], [r.l + 3, r.y], [r.r - 3, r.y]], 0.6, 2), sides = (is) => [is(c[0], c[2]) && 'start', is(c[1], c[3]) && 'end'].filter(Boolean).join(' '); return { light: sides((a) => a.every((v) => v > 170)), filled: sides((_, b) => alike(b, accent, 12)) }; };
  const rest = { light: 'start end', filled: '' }; eq(await drawn(), rest);
  for (const [what, part, dx] of [['start', '.a', -20], ['end', '.b', 20]]) for (const [how, go] of [['let go of', () => t.page.mouse.up()], ['Escape', () => t.key('Escape')]]) { await t.dragBy(await t.at('#x', part), dx, 0, { hold: true }); await frames(3); eq(await drawn(), { light: '', filled: what }, `${what} is held`); await go(); await frames(3); eq(await drawn(), rest, `${what}, ${how}`); await t.page.mouse.up(); }
});
test('both ends of a transition move alike, and stop where a source has no more', async () => {
  await put(line('zoom="40"', '<pro-lane label="A" height="70"><pro-clip label="One" start="2" end="10" source="9"></pro-clip><pro-clip label="Two" start="10" end="16" offset="4" source="20"></pro-clip><pro-transition id="x" label="Dissolve" start="9.75" end="10.25"></pro-transition></pro-lane>')); const r = await t.at('#x'); await t.page.mouse.click(r.x, r.y); assert.equal(await t.get('#x', 'selected'), true); await t.dragBy({ x: r.r - 2, y: r.y }, 20, 0, { keys: ['Control'] }); let c = await clip('Dissolve'); near(c.end - 10, 0.75, 0.05); near(10 - c.start, c.end - 10, 1e-6); const q = await t.at('#x'); await t.dragBy({ x: q.r - 2, y: q.y }, 100, 0, { hold: true }); assert.match(await t.run(() => document.querySelector('body > [popover]').textContent), /End of One/); await t.page.mouse.up(); c = await clip('Dissolve'); eq(c, { start: 9, end: 11 }); await undo(); near((await clip('Dissolve')).end, 10.75, 0.05); await t.focus('#x'); await t.key('Delete'); assert.equal((await told('remove')).length, 1);
});
test('where two clips lie over each other they cross, and the cross can be taken', async () => {
  await put(line('snap="false"', '<pro-lane label="A" height="70"><pro-clip label="One" start="2" end="10"></pro-clip><pro-clip label="Two" start="8" end="16"></pro-clip></pro-lane>')); await frames(3); const p = await t.run(() => { const r = document.querySelector('pro-lane').$('.cross .grip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await t.dragBy(p, 40, 0); eq([Math.round((await clip('One')).end), Math.round((await clip('Two')).start)], [12, 10]); const c = await told('change'); assert.equal(c.length, 1); assert.equal(c[0].from.pieces.length, 2); await undo(); eq([(await clip('One')).end, (await clip('Two')).start], [10, 8]);
});

// ——— What state a clip is in

// A piece of the page as brightnesses, 0 to 255, at three pixels to one.
const sharp = () => t.open({ deviceScaleFactor: 3 });
const grey = async (box) => {
  const png = (await t.page.screenshot({ clip: { x: box.l, y: box.t, width: box.w, height: box.h } })).toString('base64');
  return t.run(async (b) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); const d = c.getImageData(0, 0, i.width, i.height).data, out = []; for (let k = 0; k < d.length; k += 4) out.push([d[k], d[k + 1], d[k + 2]]); return out; }, png);
};
const luma = ([r, g, b]) => { const f = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const STATES = { muted: ['muted', 'muted'], missing: ['missing', 'missing'], placeholder: ['is-placeholder', 'still to come'], generated: ['generated="Veo"', 'made by Veo'], proposed: ['proposed', 'proposed'], changed: ['changed-by="Ada"', 'changed by Ada'], sounding: ['sounding', 'sounding'], upcoming: ['upcoming', 'next'], recording: ['recording', 'recording'], reading: ['reading="0.5"', 'reading, 50%'], failed: ['failed="No room"', 'failed, No room'], away: ['link="x" away="0.0667"', 'out of step by +2 f'], takes: ['takes="3" chosen-take="2"', 'take 2 of 3'], found: ['found', 'found'], locked: ['locked', 'locked'], selected: ['selected', ''] };
const one = (attrs) => line('', `<pro-lane label="A" height="64"><pro-clip id="one" label="Kick" start="2" end="14" source="20" ${attrs}></pro-clip></pro-lane>`);
test('each state changes the shape and not only the colour, and has its word', async () => {
  await sharp(); const look = async (attrs) => { await put(one(attrs)); await wave('#one'); await t.page.mouse.move(5, 600); await frames(3); const r = await t.at('#one'); return (await grey({ l: r.l - 6, t: r.t - 6, w: r.w + 12, h: r.h + 12 })).map((p) => 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]); };
  const plain = await look(''), least = 120 * (await t.run(() => devicePixelRatio) / 3) ** 2;
  for (const [name, [attrs, word]] of Object.entries(STATES)) { const now = await look(attrs), off = now.filter((v, i) => Math.abs(v - plain[i]) > 20).length; assert.ok(off > least, `${name}: ${off} points differ`); const said = await t.run(() => document.querySelector('#one').getAttribute('aria-label')); assert.ok(said.endsWith(word), `${name}: ${said}`); }
});
test('the name can be read in every state, on dark and on paper', async () => {
  await sharp(); const bad = [];
  for (const scheme of ['graphite', 'paper']) {
    await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme);
    for (const [name, [attrs]] of [['plain', ['']], ...Object.entries(STATES), ['ghost', ['look="ghost"']], ['span', ['look="span"']], ['colour 5', ['color="5"']]]) for (const more of ['', 'selected']) {
      await put(one(`${attrs} ${more}`)); await t.page.mouse.move(5, 600); await frames(3); const all = (await grey(await t.at('#one', '.name'))).map(luma), many = new Map(); for (const v of all) many.set(v.toFixed(3), (many.get(v.toFixed(3)) ?? 0) + 1);
      const back = Number([...many].sort((a, b) => b[1] - a[1])[0][0]), ink = all.reduce((n, v) => (Math.abs(v - back) > Math.abs(n - back) ? v : n), back), c = (Math.max(back, ink) + 0.05) / (Math.min(back, ink) + 0.05); if (c < 4.5) bad.push(`${scheme} ${name} ${more}: ${c.toFixed(1)}`);
    }
  } eq(bad, []);
});
// What dims a part of a clip lies under its words: each letter of each of the eight colours, and of
// an app's own, is measured as it is drawn, with all that lies over it and behind it.
const HUES = [1, 2, 3, 4, 5, 6, 7, 8, '#ffe14d', '#3a7bff', '#808080'], SOUND_ = Array.from({ length: 400 }, (_, i) => Math.round(Math.abs(Math.sin(i / 3)) * 100)).join(' '), WHITE = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='9'><rect width='16' height='9' fill='white'/></svg>";
const legible = async (cases, tall, open = {}) => {
  await t.open({ viewport: { width: 520, height: 760 }, deviceScaleFactor: 2, ...open }); const bad = [], big = await t.run(() => devicePixelRatio === 1); if (big) await t.page.setViewportSize({ width: 520, height: 1820 });
  for (const scheme of ['graphite', 'paper']) for (const [name, { lane = '', clip: attrs = '', two, more = '', set = {}, film = null, words = 'Nam', pick: which = 'pro-clip' }] of Object.entries(cases)) {
    const lanes = HUES.map((c, i) => `<pro-lane label="L" height="${tall}" ${lane}>${two ? `<pro-clip label="Name one" color="${c}" start="1" end="6"></pro-clip><pro-clip label="Name two" color="${HUES.at(-1 - i)}" start="3" end="19"></pro-clip>` : `<pro-clip label="Name" note="note" color="${c}" start="1" end="19" peaks="${SOUND_}" ${attrs}>${more}</pro-clip>`}</pro-lane>`).join('');
    await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); if (big) await t.run(() => document.documentElement.style.setProperty('--pro-scale', 2.4)); await put(`<div><pro-timeline id="tl" length="20" zoom="20" head="60" style="height:${big ? 1810 : 750}px">${lanes}</pro-timeline></div>`);
    await t.run(([to, url]) => { Object.assign(document.querySelector('#tl'), { time: 19.8, ...to }); if (url) for (const c of document.querySelectorAll('pro-clip')) c.frames = () => url; }, [set, film]); await t.page.mouse.move(5, 5); await frames(6);
    // Of a name that is cut after two letters the third is the sign … in Chromium, and nothing in WebKit.
    const seen = (await t.reads(which)).filter((r) => r.text); if (!seen.length || !seen.every((r) => r.text.startsWith(words) || (two && r.text === 'Na'))) bad.push(`${scheme}, ${name}: no words, ${JSON.stringify(seen[0])}`);
    const low = seen.filter((r) => r.least < 4.5); if (low.length) bad.push(`${scheme}, ${name}: ${low.length} of ${seen.length}, ${Math.min(...low.map((r) => r.least))}`);
  }
  eq(bad, []);
};
const PARTLY = { set: { veils: [{ start: 0, end: 1.95 }, { start: 8, end: 20 }] } }, WHOLLY = { set: { veils: [{ start: 0, end: 20 }] } }, LINE = '<pro-automation label="Pan" min="0" max="1"><pro-keyframe time="0" value=".2"></pro-keyframe></pro-automation>';
const DIMMED = {
  'a part is out of play': PARTLY, 'all of it is': WHOLLY, muted: { clip: 'muted', ...PARTLY }, 'its lane is muted': { lane: 'muted' }, 'another lane is solo': { lane: 'silent', ...WHOLLY }, 'it fades': { clip: 'fade-in="8" fade-out="8"' }, 'it fades, and is out of play': { clip: 'fade-in="8" fade-out="8"', ...PARTLY },
  'it goes over into another': { two: true }, 'both are out of play': { two: true, ...WHOLLY }, proposed: { clip: 'proposed', ...PARTLY }, 'still to come': { clip: 'is-placeholder', ...PARTLY }, missing: { clip: 'missing', ...WHOLLY, words: 'MissingName' }, 'a stretch of time is chosen': { set: { rangeStart: 0.2, rangeEnd: 19 } }, 'lines are drawn over it': { set: { tool: 'automate' } }, 'it is carried': { clip: 'held', ...PARTLY },
};
const dimmed = (...names) => Object.fromEntries(names.map((k) => [k, DIMMED[k]]));
test('a name reads as well under a veil, a fade, a crossfade and a mute as without, in every colour', () => legible(DIMMED, 48));
test('and so where the lane is low, and a fade, a sound or a picture goes behind the name', () => legible({ ...dimmed('a part is out of play', 'all of it is', 'it fades', 'it fades, and is out of play', 'it goes over into another', 'both are out of play', 'it is carried'), 'over a picture': { film: WHITE }, 'over a picture out of play': { film: WHITE, ...WHOLLY } }, 28));
test('and so for a finger', () => legible(dimmed('a part is out of play', 'all of it is', 'it goes over into another'), 36, { hasTouch: true, isMobile: true }));
test('the name of a chosen clip stands on a plate in the other colours and reads there, also on a low lane, under a veil and while it is trimmed, until the clip is let go of', async () => {
  await t.open({ viewport: { width: 520, height: 760 }, deviceScaleFactor: 2 }); const big = await t.run(() => devicePixelRatio === 1), bad = []; if (big) { await t.page.setViewportSize({ width: 520, height: 1820 }); await t.run(() => document.documentElement.style.setProperty('--pro-scale', 2.4)); }
  const u = big ? 2.4 : 1, grounds = async () => t.colours(await t.run((k) => [...document.querySelectorAll('pro-clip')].map((c) => { const r = c.$('.bar').getBoundingClientRect(); return [r.right - 4 * k, r.y + r.height / 2]; }), u)), apart = (a, b) => (Math.max(luma(a), luma(b)) + 0.05) / (Math.min(luma(a), luma(b)) + 0.05);
  let own = null;
  for (const scheme of ['graphite', 'paper']) for (const [tall, how, set] of [[48, 'in play', {}], [48, 'partly out of play', PARTLY.set], [28, 'in play', {}], [28, 'out of play', WHOLLY.set]]) {
    const where = `${scheme}, ${tall} high, ${how}`, check = async (when) => { const all = await t.reads('pro-clip'); assert.equal(all.length, HUES.length); for (const r of all) if (!r.text.startsWith('Name') || !(r.least >= 4.5)) bad.push(`${where}, ${when}: ${r.text} ${r.least}`); };
    await t.run((x) => { document.documentElement.dataset.proScheme = x; }, scheme); await put(`<div><pro-timeline id="tl" snap="false" length="20" zoom="20" head="60" style="height:${big ? 1810 : 750}px">${HUES.map((c, i) => `<pro-lane label="L" height="${tall}"><pro-clip id="c${i}" label="Name" color="${c}" start="1" end="17"></pro-clip></pro-lane>`).join('')}</pro-timeline></div>`);
    await t.set('#tl', { time: 19.8, ...set }); await t.page.mouse.move(5, 5); await frames(5); const plain = await grounds(); if (how === 'in play') own = plain; // A veil dims what lies under it, and no plate.
    await chose('Name'); await frames(5); const plate = await grounds(); plate.forEach((c, i) => { if (apart(c, own[i]) < 4.5) bad.push(`${where}: no plate on ${HUES[i]}, ${apart(c, own[i]).toFixed(1)}`); }); await check('chosen');
    // Those that end alike are trimmed as one.
    await t.dragBy(await t.at('#c0', '.end.b'), -60, 0, { hold: true }); await frames(4); near(await t.get(`#c${HUES.length - 1}`, 'end'), 14, 0.3); await check('trimmed'); (await grounds()).forEach((c, i) => { if (!alike(c, plate[i])) bad.push(`${where}: another plate on ${HUES[i]} while it is trimmed`); }); await t.key('Escape'); await t.page.mouse.up();
    const p = await t.run(() => { const tl = document.querySelector('#tl'), r = tl.lanes[1].getBoundingClientRect(); return { x: tl.x(18.4), y: r.y + r.height / 2 }; }); await t.page.mouse.click(p.x, p.y); await t.page.mouse.move(5, 5); await frames(5); assert.equal(await t.get('#c0', 'selected'), false); (await grounds()).forEach((c, i) => { if (!alike(c, plain[i], 8)) bad.push(`${where}: the plate on ${HUES[i]} is still there`); });
  }
  eq(bad, []);
});
test('of two alike that have no fill or are missing the chosen one has its name on a plate too, which reads, and no longer once it is let go of', async () => {
  await t.open({ deviceScaleFactor: 2 }); const apart = (a, b) => (Math.max(luma(a), luma(b)) + 0.05) / (Math.min(luma(a), luma(b)) + 0.05), bad = [];
  for (const scheme of ['graphite', 'paper']) for (const [name, attrs] of [['a span', 'look="span"'], ['missing', 'missing'], ['missing and muted', 'missing muted']]) for (const tall of [48, 28]) {
    await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); await put(line('', `<pro-lane label="A" height="${tall}"><pro-clip label="One" color="3" start="2" end="14" ${attrs}></pro-clip><pro-clip label="Two" color="3" start="16" end="28" ${attrs}></pro-clip></pro-lane>`)); const where = `${scheme}, ${name}, ${tall} high`;
    const grounds = async () => { await t.page.mouse.move(5, 600); await frames(4); return t.colours(await t.run(() => [...document.querySelectorAll('pro-clip')].map((c) => { const r = c.$('.name').getBoundingClientRect(); return [r.right + 3, r.y + r.height / 2]; })), 1, 4); };
    await chose('One'); let [one_, two_] = await grounds(); if (apart(one_, two_) < 4.5) bad.push(`${where}: ${apart(one_, two_).toFixed(1)} between the two`);
    // The plate is one with the edge: from there on to the beginning of the name nothing else shows, in no corner.
    const spots = await t.run(() => { const r = document.querySelector('pro-clip').getBoundingClientRect(), all = []; for (let x = 1.5; x < 5; x += 0.5) for (let y = 1.5; y < 5; y += 0.5) all.push([r.left + x, r.top + y]); return all; }), off = (await t.colours(spots, 0.5, 0.5)).filter((c) => !alike(c, one_, 24)); if (off.length) bad.push(`${where}: ${off.length} spots in the corner of the plate, ${off[0]}`); for (const r of await t.reads('pro-clip')) if (!/One|Two/.test(r.text) || !(r.least >= 4.5)) bad.push(`${where}: ${JSON.stringify(r)}`);
    await chose(); [one_, two_] = await grounds(); if (apart(one_, two_) > 1.5) bad.push(`${where}: one is still on its plate`);
  }
  eq(bad, []);
});
// How far each clip stands off the ground of the lanes: at its head, under any ring, and in what is drawn on it lower down.
const depths = async () => { const at = await t.run(() => [...document.querySelectorAll('pro-clip')].flatMap((c) => { const r = c.getBoundingClientRect(); return [[c.label, r.right - 40, r.top + 6], [c.label, r.right - 40, r.bottom - r.height / 8]]; })), c = await t.colours(at.map(([, x, y]) => [x, y])), ground = await t.colour('ground'), all = {}; at.forEach(([k], i) => (all[k] ??= []).push(c[i].reduce((n, v, j) => n + Math.abs(v - ground[j]), 0))); return all; };
// Which clips stand as far off it as they did at rest. One that steps back does so whole: its sound and its pictures with it.
const lit = async (rest) => { const now = await depths(); return Object.keys(now).flatMap((k) => { const on = now[k].filter((v, i) => v > rest[k][i] * 0.75).length; return on === 2 ? [k] : on ? [`${k}, in part`] : []; }); };
const filmed = async (sel) => { await t.run(([s, url]) => { document.querySelector(s).frames = () => url; }, [sel, WHITE]); await t.page.waitForFunction((s) => { const all = [...document.querySelector(s).shadowRoot.querySelectorAll('.film img')]; return all.length && all.every((i) => i.complete && i.naturalWidth); }, sel); };
test('while a hand moves, trims, fades, levels or slips a clip every other one steps back, and once it is let go of all are as they were', async () => {
  const LANES = '<pro-lane label="A" height="80"><pro-clip id="one" label="One" start="2" end="10" offset="6" source="30" level-line peaks="100 100"></pro-clip><pro-clip id="two" label="Two" start="14" end="22" fade-in="2" level-line peaks="100 100"></pro-clip></pro-lane><pro-lane label="B" height="80"><pro-clip id="three" label="Three" start="2" end="10" color="5"></pro-clip></pro-lane>', ALL_ = ['One', 'Two', 'Three'];
  const look = async () => JSON.stringify(await grey(await t.at('#two'))), away = async () => { await t.page.mouse.move(5, 600); await frames(3); }, begin = async (more = '', chosen = []) => { await put(line(`snap="false" ${more}`, LANES)); await chose(...chosen); await filmed('#three'); await away(); const rest = await depths(); eq(await lit(rest), ALL_); return { rest, was: await look() }; };
  const body = () => at(5, 'A', 0.8), HANDS = { moved: ['', body, 30, 0], trimmed: ['', () => t.at('#one', '.end.b'), 20, 0], faded: ['', () => dot('fade-in'), 20, 0], levelled: ['', async () => { const p = await t.at('#one', '.level'); return { x: p.x - 30, y: p.y }; }, 0, -12], slipped: ['tool="slip"', body, 30, 0] };
  for (const [what, [more, from, dx, dy]] of Object.entries(HANDS)) for (const [how, go] of [['let go of', () => t.page.mouse.up()], ['Escape', () => t.key('Escape')]]) {
    const { rest, was } = await begin(more); await t.dragBy(await from(), dx, dy, { hold: true }); await frames(3); eq(await lit(rest), ['One'], `it is ${what}`);
    await go(); await away(); eq(await lit(rest), ALL_, `${what}, ${how}`); assert.ok(await look() === was, `${what}, ${how}: Two is not drawn as it was`); await t.page.mouse.up(); assert.equal((await told('change')).length, how === 'Escape' ? 0 : 1, `${what}, ${how}`);
  }
  // All that are chosen go together, and stay lit together.
  { const { rest } = await begin('', ['One', 'Three']); await t.dragBy(await body(), 30, 0, { hold: true }); await frames(3); eq(await lit(rest), ['One', 'Three']); await t.key('Escape'); await t.page.mouse.up(); }
  // What does nothing to a clip dims none, though one is chosen.
  for (const [what, more, from, dx, dy] of [['a box', '', () => at(24, 'A', 0.9), -80, 60], ['the playhead', '', () => ruler(30), -200, 0], ['the playhead over a clip', 'time="5"', body, 30, 0], ['the loop', 'loop loop-start="4" loop-end="12"', () => t.at('#tl', '.brace'), 40, 0], ['the razor', 'tool="razor"', body, 30, 0]]) {
    const { rest } = await begin(more, ['One']), time = await t.get('#tl', 'time'); await t.dragBy(await from(), dx, dy, { hold: true }); await frames(3); eq([await lit(rest), await clip('One'), await t.get('#tl', 'time') !== time], [ALL_, { start: 2, end: 10 }, what.startsWith('the playhead')], what); await t.key('Escape'); await t.page.mouse.up();
  }
});
test('while the menu of a clip is open every other one steps back, with a name that still reads in every colour, until it closes or its clip is gone', async () => {
  await t.open({ viewport: { width: 520, height: 760 }, deviceScaleFactor: 2 }); if (await t.run(() => devicePixelRatio === 1)) { await t.page.setViewportSize({ width: 520, height: 1820 }); await t.run(() => document.documentElement.style.setProperty('--pro-scale', 2.4)); }
  const names = HUES.map((_, i) => `Name ${i}`), all = [...names, 'One'], open = () => t.get('#m', 'open'), away = async () => { await t.page.mouse.move(5, 5); await frames(4); };
  const begin = async (more = '') => { await put(`<pro-timeline id="tl" length="20" zoom="20" head="60" time="19.8" ${more} style="height:calc(700px * var(--pro-scale))">${HUES.map((c, i) => `<pro-lane label="L" height="48"><pro-clip label="Name ${i}" color="${c}" start="1" end="10"></pro-clip>${i === HUES.length - 1 ? '<pro-clip id="one" label="One" start="12" end="19"></pro-clip>' : ''}</pro-lane>`).join('')}</pro-timeline><pro-menu id="m" opens-on="pro-clip"><pro-item value="split">Split</pro-item></pro-menu>`); await away(); return depths(); };
  const right = async () => { const p = await t.at('#one'); await t.page.mouse.click(p.l + 20, p.b - 2, { button: 'right' }); await away(); assert.equal(await open(), true); }; // At its foot, so that the menu lies under it.
  for (const scheme of ['graphite', 'paper']) {
    await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); const rest = await begin(); await right(); eq(await lit(rest), ['One'], scheme);
    const seen = (await t.reads('pro-clip')).filter((r) => r.text.startsWith('Name')); assert.equal(seen.length, HUES.length); eq(seen.filter((r) => r.least < 4.5), [], scheme);
  }
  for (const [how, go, left = all] of [['Escape', () => t.key('Escape')], ['a press beside it', () => t.page.mouse.click(400, 5)], ['a line of it', () => t.click('pro-item')], ['its clip is gone', () => t.run(() => document.querySelector('#one').remove()), names]]) { const rest = await begin(); await right(); await go(); await away(); eq(await lit(rest), left, how); await t.key('Escape'); }
  const rest = await begin('chooses="false"'); await right(); eq(await lit(rest), all, 'where nothing can be chosen');
});
test('the name of a line over a clip, of a transition and the numbers of the ruler read under a veil too', async () => {
  const over = '</pro-clip><pro-transition start="8" end="15" label="Cross"></pro-transition>'; await legible({ 'a line': { more: LINE, pick: 'pro-automation', words: 'Pan', ...WHOLLY }, 'a line where it begins': { more: LINE, pick: 'pro-automation', words: 'Pan', set: { veils: [{ start: 0, end: 17 }] } } }, 80);
  for (const scheme of ['graphite', 'paper']) for (const lane of ['', 'muted']) { await t.run((s) => { document.documentElement.dataset.proScheme = s; }, scheme); await put(`<pro-timeline id="tl" length="20" zoom="20" head="60" loop loop-start="4" loop-end="9" style="height:calc(200px * var(--pro-scale))"><pro-lane label="L" ${lane}><pro-clip label="Name" start="1" end="19">${over}</pro-lane></pro-timeline><pro-ruler for="tl"></pro-ruler>`); await t.set('#tl', { time: 19.8, veils: [{ start: 0, end: 20 }] }); await frames(6); const seen = await t.reads('pro-transition, pro-timeline, pro-ruler'); assert.equal(seen.length, 3); for (const r of seen) assert.ok(r.text && r.least >= 4.5, `${scheme} ${lane} ${JSON.stringify(r)}`); }
});
test('a veil and a range are drawn once over a clip, and go with it', async () => {
  await put(line()); const on = () => t.run(() => [...document.querySelectorAll('#tl pro-clip')].map((c) => [...(c.$('.veil')?.children ?? [])].map((i) => { const r = i.getBoundingClientRect(), tl = document.querySelector('#tl'); return [i.className, Math.round(tl.at(r.left)), Math.round(tl.at(r.right))]; })));
  await t.run(() => { const tl = document.querySelector('#tl'); tl.veils = [{ start: 0, end: 4 }, { start: 13, end: 30, lane: tl.lanes[0] }]; }); await frames(4); const was = await on(); eq(was[0], [['', 0, 4]]); assert.ok(was.flat().length < was.length * 2);
  await t.set('#one', { start: 5, end: 11 }); await frames(4); eq((await on())[0], []); await t.run(() => document.querySelector('#tl').setRange(6, 8)); await frames(4); eq((await on())[0], [['range', 6, 8]]);
  await t.run(() => { const tl = document.querySelector('#tl'); tl.setRange(null, null); tl.veils = []; }); await frames(4); eq((await on()).flat(), []);
});
// How much of a clip that is under a veil looks other than without it, and what stands on it with nothing in it.
test('a veil is seen on a low lane as on a high one, also where a sound, a fade or its rounds go behind the words', async () => {
  const bad = [];
  for (const open of [() => t.page.setViewportSize({ width: 700, height: 700 }), async () => { await finger(); await t.page.setViewportSize({ width: 700, height: 700 }); }]) { await open(); for (const tall of [28, 36, 40, 48]) {
    const seen = {};
    for (const [name, more] of [['nothing', ''], ['a sound', `peaks="${SOUND_}"`], ['fades', 'fade-in="8" fade-out="8"'], ['rounds', 'loops loop-length="4" source="4"']]) {
      await put(`<pro-timeline id="tl" length="20" zoom="20" head="60" style="height:200px;width:600px"><pro-lane label="L" height="${tall}"><pro-clip id="one" label="A name of some length here" note="note" color="2" start="0" end="8" ${more}></pro-clip></pro-lane></pro-timeline>`); await t.set('#tl', { time: 19.8 }); await frames(6); const r = await t.at('#one'), box = { l: r.l + 2, t: r.t + 1, w: r.w - 4, h: r.h - 2 }, was = await grey(box);
      await t.set('#tl', { veils: [{ start: 0, end: 7 }] }); await frames(6); const is = await grey(box); seen[name] = was.filter((c, i) => c.some((v, k) => Math.abs(v - is[i][k]) > 4)).length / was.length; if (seen[name] < 0.2 || seen[name] < seen.nothing - 0.05) bad.push(`${tall} ${name}: ${seen[name].toFixed(2)} of it, and ${seen.nothing.toFixed(2)} with nothing`);
    }
  } }
  eq(bad, []);
});
test('a clip that is too narrow for its name has no plate for it either, under a veil, a fade or a range', async () => {
  for (const tall of [28, 36, 48, 64]) { await put(line('', `<pro-lane label="A" height="${tall}">${Array.from({ length: 22 }, (_, i) => `<pro-clip label="Name" color="${i % 8 + 1}" start="${i * 2.4}" end="${i * 2.4 + (12 + i * 2) / 20}" ${i % 2 ? 'fade-in=".3"' : ''}></pro-clip>`).join('')}</pro-lane>`).replace('width:860px', 'width:1300px')); await t.page.setViewportSize({ width: 1320, height: 700 });
    for (const set of [{ veils: Array.from({ length: 22 }, (_, i) => ({ start: i * 2.4 + 0.3, end: i * 2.4 + 2 })) }, { veils: [], rangeStart: 0, rangeEnd: 60 }]) { await t.set('#tl', set); await frames(4); const all = await t.run(() => [...document.querySelectorAll('pro-clip')].map((c) => { const b = c.$('.bar'), r = b.getBoundingClientRect(); return [Math.round(c.getBoundingClientRect().width), r.width * r.height > 0 && getComputedStyle(b).visibility === 'visible', [...b.querySelectorAll('*')].some((e) => !e.children.length && e.checkVisibility() && e.getBoundingClientRect().width > 1 && (e.textContent || e.localName !== 'span'))]; })); eq(all.filter(([, plate, words]) => plate && !words).map(([w]) => w), [], `${tall}`); assert.ok(all.some(([, , words]) => words) && all.some(([, , words]) => !words)); }
  }
});
test('a proposal is kept or dropped by its buttons and by keys', async () => {
  await put(one('proposed')); for (const n of [1, 2]) { const p = await t.at('#one', `.ask button:nth-child(${n})`); near(p.w, 24, 0.5); await t.page.mouse.click(p.x, p.y); } await t.focus('#one'); await t.key('Enter', 'Delete'); eq((await t.run(() => window.told)).filter((e) => /keep|drop-it|remove|open|edit/.test(e.type)).map((e) => [e.type, e.clip]), [['keep', 'One'], ['drop-it', 'One'], ['keep', 'One'], ['drop-it', 'One']].map(([a]) => [a, 'Kick']));
});
test('a thousand pushes draw the clip not once, and it grows', async () => {
  await put(one('recording')); await frames(3); const n = await t.run(async () => { const c = document.querySelector('#one'), P = customElements.get('pro-clip').prototype, was = P.draw; let n_ = 0; P.draw = function draw() { n_ += 1; was.call(this); }; for (let i = 0; i < 1000; i += 1) { c.push(-Math.random(), Math.random()); if (i % 100 === 0) await new Promise(requestAnimationFrame); } await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); P.draw = was; return n_; }); assert.equal(n, 0); assert.ok(await inked('#one', '.pic') > 2000);
});
test('a change goes when its clip is chosen, and a take turns by press and key', async () => {
  await put(one('changed-by="Ada"')); const p = await at(9); await t.page.mouse.click(p.x, p.y); eq([(await told('seen')).length, await t.get('#one', 'changedBy')], [1, '']); await put(one('takes="3" chosen-take="1"')); await t.click('#one', '.takes'); await t.focus('#one'); await t.key('Alt+BracketRight', 'Alt+BracketRight', 'Alt+BracketLeft'); eq((await told('take')).map((e) => [e.from, e.to]), [[1, 2], [2, 3], [3, 1], [1, 3]]); eq(await told('choose'), []);
});

// ——— Marks

const MARKS = '<pro-mark id="m1" slot="marks" time="5" label="Verse"></pro-mark><pro-mark id="m2" slot="marks" time="12" end="16" label="Chorus" color="3"></pro-mark><pro-mark id="m3" slot="marks" time="24" look="pin" number="4" text="Too loud"></pro-mark>';
const marked = (more = '') => put(line(more, `${MARKS}<pro-lane label="A"></pro-lane>`));
test('a mark is one stop for Tab, and is moved by keys as one change', async () => {
  await marked(); await frames(3); assert.equal(await t.run(() => [...document.querySelectorAll('pro-mark')].filter((m) => m.tabIndex === 0).length), 1); await t.focus('#m1'); await t.key('ArrowRight'); assert.equal(await t.focused(), 'pro-mark#m2'); await t.key('ArrowLeft', 'Alt+ArrowRight', 'Alt+ArrowRight'); near((await clip('Verse', 'time')).time, 5 + 20 * F, 1e-6); await t.wait(560); const c = await told('change'); assert.equal(c.length, 1); assert.equal(c[0].how, 'mark'); await undo(); assert.equal((await clip('Verse', 'time')).time, 5);
});
test('a mark is dragged with snapping, a span keeps its length, and its end is its own', async () => {
  await marked(); let p = await t.at('#m1'); await t.dragBy({ x: p.l + 4, y: p.y }, 7 * 20 - 3, 0); assert.equal((await clip('Verse', 'time')).time, 12); assert.equal((await told('change'))[0].how, 'mark'); await undo(); assert.equal((await clip('Verse', 'time')).time, 5);
  p = await t.at('#m2'); await t.dragBy(p, 50, 0, { keys: ['Control'] }); let c = await clip('Chorus', 'time', 'end'); near(c.time, 14.5, 0.04); near(c.end - c.time, 4, 1e-6); p = await t.at('#m2'); await t.dragBy({ x: p.r - 2, y: p.y }, 40, 0, { keys: ['Control'] }); const d = await clip('Chorus', 'time', 'end'); assert.equal(d.time, c.time); near(d.end, c.end + 2, 0.04);
});
test('a press goes to a mark, Delete tells it, and a pin is read out', async () => {
  await marked(); const p = await t.at('#m3'); await t.page.mouse.click(p.x, p.y); assert.equal(await t.get('#tl', 'time'), 24); assert.equal((await told('mark')).length, 1); await t.key('Delete'); eq((await told('remove')).map((e) => e.marks), [['4']].map(() => ['m3'])); assert.match(await t.run(() => document.querySelector('#m3').getAttribute('aria-label')), /^Mark, 4, 00:24:00, Too loud$/); const b = await t.at('#m3'); assert.ok(b.w >= 14);
});
test('twenty marks in a hundred pixels: no words lie over others, and they are counted', async () => {
  await put(line('', `${Array.from({ length: 20 }, (_, i) => `<pro-mark slot="marks" time="${10 + i * 0.2}" label="Mark ${i}"></pro-mark>`).join('')}<pro-lane label="A"></pro-lane>`)); await frames(4); const { boxes, count } = await t.run(() => { const all = [...document.querySelectorAll('pro-mark')].filter((m) => getComputedStyle(m).visibility !== 'hidden'); return { boxes: all.map((m) => { const r = m.shadowRoot.querySelector('.body').getBoundingClientRect(); return [r.left, r.right]; }), count: all.reduce((n, m) => n + (m.crowd?.length ?? 1), 0) }; }); assert.equal(count, 20); assert.ok(boxes.length > 1); for (let i = 1; i < boxes.length; i += 1) assert.ok(boxes[i][0] >= boxes[i - 1][1] - 0.5, `${i}`);
  const p = await t.run(() => { const m = [...document.querySelectorAll('pro-mark')].find((x) => x.crowd), r = m.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await t.page.mouse.click(p.x, p.y); await t.key('ArrowDown', 'Enter'); assert.equal(await t.get('#tl', 'time'), 10.2);
});
// What is wrong with the words of the marks on the page: a sign, a number or a name that is cut,
// a name of a letter or two, and words that lie over another mark, or over the words of one.
const cutMarks = () => t.run(() => {
  const all = [...document.querySelectorAll('pro-mark')].filter((m) => getComputedStyle(m).visibility !== 'hidden').map((m) => ({ m, body: m.$('.body').getBoundingClientRect(), parts: ['.i', '.n', '.t'].filter((s) => m.$(s).checkVisibility() && (m.$(s).textContent || m.$(s).firstChild)).map((s) => {
    const el = m.$(s), g = document.createRange(); g.selectNodeContents(s === '.i' ? el.firstChild.parentNode : el); const r = s === '.i' ? el.querySelector('svg').getBoundingClientRect() : g.getBoundingClientRect(); let { left, right } = r;
    for (let n = el; n && n !== m; n = n.parentElement) if (getComputedStyle(n).overflowX !== 'visible') { const b = n.getBoundingClientRect(); left = Math.max(left, b.left); right = Math.min(right, b.right); }
    return { s, left, right, seen: right - left, whole: Math.max(r.width, s === '.i' ? 10 : 0) };
  }) })), bad = [];
  for (const { m, parts } of all) {
    for (const { s, seen, whole } of parts) if (whole - seen > 0.6 && (s !== '.t' || seen < 14)) bad.push(`${m.id || m.label} ${s} ${seen.toFixed(1)} of ${whole.toFixed(1)}`);
    for (const o of all) if (o.m !== m && o.m.parentNode === m.parentNode) { const inside = o.m.end !== null && m.time >= o.m.time && m.time < o.m.end; for (const p of parts) for (const q of inside ? o.parts : [o.body, ...o.parts]) if (p.left < q.right - 0.6 && p.right > q.left + 0.6) bad.push(`${m.id || m.label} ${p.s} over ${o.m.id || o.m.label}`); }
  }
  return bad;
});
const spans = (more, apart, name = 'Chorus here') => [2, 6, 10, 14, 17, 20, 24, 28, 34, 40, 50, 64, 90].reduce(([h, x], w, i) => [`${h}<pro-mark id="w${w}" time="${x / 10}" end="${(x + w) / 10}" label="${name}" ${more}></pro-mark>`, x + w + apart[i % apart.length]], ['', 2])[0];
for (const [how, open] of [['with a mouse', () => t.page.setViewportSize({ width: 1100, height: 700 })], ['with a finger', async () => { await finger(); await t.page.setViewportSize({ width: 1100, height: 700 }); }]]) test(`a mark that lasts shows its sign, number and name whole, beside it where it is short, or leaves them out, ${how}`, async () => {
  await open(); const bad = [];
  for (const more of ['', 'by="agent"', 'number="3"', 'number="12" by="outside"', 'look="bracket"', 'look="pin" number="4"', 'look="pin" number="12" state="sent"', 'state="proposed" changed-by="Ada"', 'state="done" selected color="3"']) for (const apart of [[200], [4], [40], [18, 70, 0]]) {
    await put(`<pro-timeline id="tl" length="${apart[0] === 200 ? 320 : 106}" zoom="10" units="seconds" style="height:200px;width:1096px">${spans(more, apart).replaceAll('<pro-mark', '<pro-mark slot="marks"')}<pro-lane kind="marks" label="Marks" height="28">${spans(more, apart).replaceAll(' id="', ' id="l')}</pro-lane></pro-timeline>`); await frames(4);
    for (const zoom of apart[0] === 4 ? [10, 4, 27] : [10]) { await t.set('#tl', { zoom }); await frames(3); bad.push(...(await cutMarks()).map((b) => `${more} / ${apart} / ${zoom}: ${b}`)); }
    if (apart[0] === 200) { await t.set('#tl', { zoom: 10 }); await frames(3); eq(await t.run(() => [...document.querySelectorAll('pro-mark')].filter((m) => !['.i', '.n', '.t'].some((s) => m.$(s).checkVisibility() && m.$(s).getBoundingClientRect().width > 4)).map((m) => m.id)), [], `${more}: has room and says nothing`); }
  }
  eq(bad, []);
});
test('the words of a mark read on the ruler, on a lane and over a clip, however it is drawn and in every colour', async () => {
  const HOW = ['', 'by="agent" color="2"', 'state="done" color="1"', 'state="proposed" color="4"', 'state="proposed" color="5" selected', 'state="sent" color="6"', 'look="bracket" color="3"', 'look="bracket" color="7"', 'selected color="8"', 'look="pin" number="4" color="2"'], bad = []; let seen = 0;
  await t.open({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 2 }); await t.run(() => { if (devicePixelRatio === 1) document.documentElement.style.setProperty('--pro-scale', 2); });
  for (const scheme of ['graphite', 'paper']) for (const how of HOW) {
    const marks = [[2, 'Long g'], [10, 'Beside', 10.4], [20, 'Long one', 27]].map(([a, l, b]) => `<pro-mark time="${a}" label="${l}" ${b ? `end="${b}"` : ''} ${how}></pro-mark>`).join('');
    await put(`<div data-pro-scheme="${scheme}"><pro-timeline id="tl" ranges range-start="0" range-end="30" length="30" zoom="30" style="height:300px;width:1090px">${marks.replaceAll('<pro-mark', '<pro-mark slot="marks"')}<pro-lane label="M" kind="marks">${marks}</pro-lane><pro-lane label="C"><pro-clip start="0" end="30" color="3" label=" "></pro-clip>${marks}</pro-lane></pro-timeline></div>`); await frames(4);
    for (const r of await t.reads('pro-mark')) { seen += 1; if (r.least < 4.5) bad.push(`${scheme} ${how}: ${r.text} ${r.least.toFixed(2)}`); }
  }
  eq([...new Set(bad)], []); assert.ok(seen >= 170, String(seen));
});
test('the words of a mark that lasts lie over no other one, also where one is inside another or they begin and end together', async () => {
  await put(line('', `<pro-lane kind="marks" label="A" height="28">${[[2, 20, 'A long stretch of time'], [4, null, 'Flag'], [9, null, '', 'look="pin" number="1"'], [19.8, null, 'Over the end'], [26, 27, 'First'], [27, 28, 'Second'], [28.5, 29, 'Third'], [33, 40, 'One'], [35, 35.5, 'In it'], [39.5, 40, 'Ends with it'], [44, 50, 'Both'], [44, 44.6, 'Begin'], [52, 54, 'Same'], [52, 54, 'Twice'], [59, 59.5, 'At the very end of it']].map(([a, b, l, more = '']) => `<pro-mark time="${a}" ${b ? `end="${b}"` : ''} label="${l}" ${more}></pro-mark>`).join('')}</pro-lane>`).replace('width:860px', 'width:1400px')); await t.page.setViewportSize({ width: 1420, height: 700 });
  for (const zoom of [20, 6, 11, 45, 120]) { await t.set('#tl', { zoom }); await frames(3); eq(await cutMarks(), [], String(zoom)); }
  // At the end of the piece there is no room beside it, and its whole name is in its tip and is read out.
  await t.run(() => document.querySelector('#tl').fit()); await frames(3); const last = await t.run(() => { const m = [...document.querySelectorAll('pro-mark')].at(-1), r = document.querySelector('#tl').$('.scroll').getBoundingClientRect(), n = m.$('.t'); return [n.checkVisibility() && n.getBoundingClientRect().right > r.right, m.dataset.proTip.split('|')[0], m.getAttribute('aria-label').includes('At the very end of it')]; }); eq(last, [false, 'At the very end of it', true]);
});
// A long mark that begins as a very short one before it ends: each says what it has room for in its own place.
for (const [how, open] of [['with a mouse', () => t.page.setViewportSize({ width: 1100, height: 700 })], ['with a finger', async () => { await finger(); await t.page.setViewportSize({ width: 1100, height: 700 }); }]]) test(`the words beside a very short mark never lie on the one that begins after it, and that one keeps its own in it, ${how}`, async () => {
  await open(); const bad = [], STEP = 24;
  for (const more of ['', 'number="3"', 'by="agent"', 'look="bracket"', 'state="proposed"']) {
    // The first lasts `a`, the next one begins `gap` after its end, or before it, and is 64 px wide.
    const pairs = [[0.2, 0.05], [0.2, 0.1], [0.2, 0.2], [0.2, 0.3], [0.2, 0.4], [0.2, 0.8], [0.2, 1.6], [0.05, 0], [0.05, 0.15], [0.05, 0.4], [0.6, 0], [0.6, 0.2], [0.6, 2.4]].map(([a, gap], i) => { const x = 2 + i * STEP; return [`<pro-mark id="a${i}" time="${x}" end="${x + a}" label="Titles" ${more}></pro-mark>`, `<pro-mark id="b${i}" time="${x + a + gap}" end="${x + a + gap + 8}" label="Scene" ${more}></pro-mark>`]; });
    for (const turned of [false, true]) {
      const marks = pairs.map((two) => (turned ? two.toReversed() : two).join('')).join('');
      await put(`<pro-timeline id="tl" length="320" zoom="8" units="seconds" style="height:200px;width:1096px">${marks.replaceAll('<pro-mark', '<pro-mark slot="marks"')}<pro-lane kind="marks" label="Marks" height="28">${marks.replaceAll(' id="', ' id="l')}</pro-lane></pro-timeline>`); await frames(4);
      for (const zoom of [8, 5, 12]) {
        await t.set('#tl', { zoom }); await frames(3); bad.push(...(await cutMarks()).map((b) => `${more} ${zoom}: ${b}`)); if (zoom === 5) continue;
        bad.push(...(await t.run(() => [...document.querySelectorAll('pro-mark[label=Scene]')].flatMap((m) => { const n = m.$('.t'), b = m.$('.body').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); return n.checkVisibility() && r.left >= b.left && r.right <= b.right && n.scrollWidth <= n.clientWidth ? [] : [`${m.id} has not its whole name in it`]; }))).map((b) => `${more} ${zoom}: ${b}`));
      }
    }
  }
  eq(bad, []);
});
test('a mark that is only proposed is drawn with its whole name, be it one letter', async () => {
  await t.page.setViewportSize({ width: 900, height: 700 }); const NAMES = ['A', 'W', 'i', 'OK', 'Verse'], bad = []; await put(line('', `${NAMES.map((l, i) => ['state="sent"', 'state="proposed"'].map((how, k) => `<pro-mark slot="marks" time="${2 + i * 10 + k * 5}" label="${l}" ${how}></pro-mark>`).join('')).join('')}<pro-lane label="A"></pro-lane>`)); await frames(4);
  const all = await t.run(() => [...document.querySelectorAll('pro-mark')].map((m) => { const b = m.$('.body').getBoundingClientRect(), n = m.$('.t'), g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(), c = n.getBoundingClientRect(); return [`${m.label} ${m.state}`, r.right - c.right, r.left - b.left, b.width]; }));
  all.forEach(([name, over, , wide], i) => { if (over > 0.1) bad.push(`${name} is cut by ${over}`); if (i % 2 && Math.abs(wide - all[i - 1][3]) > 0.6) bad.push(`${name} is ${wide} wide, and ${all[i - 1][3]} else`); }); eq(bad, []);
});
test('a pin that lasts stands where it begins, and the words beside a short mark are a part of it', async () => {
  const SHORT_ = '<pro-mark id="p" slot="marks" time="6" end="12" look="pin" number="4"></pro-mark><pro-mark id="s" slot="marks" time="20" end="20.6" label="Chorus"></pro-mark><pro-lane label="A"></pro-lane>';
  for (const open of [null, finger]) {
    const send = await open?.(); await put(line('snap="false"', SHORT_)); await frames(4); near((await t.at('#p')).l, await t.run(() => document.querySelector('#tl').x(6)), 1);
    const w = await t.at('#s', '.t'), p = { x: w.r - 4, y: w.y }; assert.ok(w.l > (await t.at('#s')).r); if (send) { await send('Start', p); await send('End'); } else await t.page.mouse.click(p.x, p.y);
    await frames(3); assert.equal(await t.get('#s', 'selected'), true); near(await t.get('#tl', 'time'), 20, 1e-6);
    if (!send) { const r = await t.at('#s'); await t.dragBy({ x: r.r + 1, y: r.y }, 60, 0); near(await t.get('#s', 'end'), 23.6, 0.1); assert.equal(await t.get('#s', 'time'), 20); await frames(2); assert.ok((await t.at('#s', '.t')).r < (await t.at('#s')).r); }
  }
});
test('what is said about a lane over time has its name with the letters that have room, and never squeezed', async () => {
  await put(line('', '<pro-lane id="a" label="A" kind="signal" height="40"></pro-lane>')); const drawn = await t.run(async () => {
    const said = [], was = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, x, y, most) { said.push([s, x, this.measureText(s).width, most ?? null]); return was.call(this, s, x, y, most); };
    let at = 0; document.querySelector('#a').bands = [0.4, 1, 1.6, 2, 3, 4, 6, 9].flatMap((w, i) => { const b = { start: at, end: at + w, color: 2, label: i % 2 ? 'The second speaker' : 'Ada' }; at += w + 0.2; return [b]; });
    await new Promise((r) => { setTimeout(r, 120); }); CanvasRenderingContext2D.prototype.fillText = was; return { said, ends: document.querySelector('#a').bands.map((b) => [b.start * 20, b.end * 20, b.label]) };
  });
  assert.ok(drawn.said.length >= 5); for (const [s, x, w, most] of drawn.said) { const [, end, name] = drawn.ends.find(([a, b]) => x >= a && x < b); assert.ok(most === null || w <= most, `${s} is squeezed from ${w} to ${most}`); assert.ok(x + w <= end, `${s} goes over its end`); assert.ok(s === name || (s.includes('…') && s.length >= 4), s); }
});
test('F2 names a mark, ⇧M asks for one, and ⌥→ on the ruler goes to the next', async () => {
  await marked(); await t.focus('#m1'); await t.key('F2'); await t.page.keyboard.type('Intro'); await t.key('Enter'); assert.equal(await t.get('#m1', 'label'), 'Intro'); await t.key('Shift+M'); eq((await told('edit')).map((e) => [e.do, e.time]), [['mark', 30]]); await t.set('#tl', { time: 6 }); await t.run(() => document.querySelector('#tl').$('.way').focus()); await t.key('Alt+ArrowRight'); assert.equal(await t.get('#tl', 'time'), 12); await t.key('Alt+ArrowLeft'); assert.equal(await t.get('#tl', 'time'), 5);
});

// ——— The ruler and the overview beside a timeline

const over = (more = '', how = '') => `${line(more)}<pro-overview id="ov" for="tl" ${how} style="width:600px"></pro-overview>`;
const view = () => t.run(() => { const o = document.querySelector('#ov'); return { from: o.from, to: o.to }; });
const winAt = (part = '.win') => t.at('#ov', part);
test('no two numbers of a ruler touch at ten zooms, upright too', async () => {
  await put('<pro-ruler id="r" length="4000" style="width:700px"></pro-ruler><pro-ruler id="d" down unit="px" step="10" length="1080" style="height:400px"></pro-ruler>'); eq(await t.run(async () => { const bad = []; for (const [id, a, b] of [['r', 'left', 'right'], ['d', 'top', 'bottom']]) for (const zoom of [0.2, 0.5, 1, 3, 9, 20, 47, 110, 300, 720]) { const r = document.querySelector(`#${id}`); r.zoom = zoom; await new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(k))); const all = [...r.shadowRoot.querySelectorAll('.ticks span')].map((s) => s.getBoundingClientRect()), edge = r.getBoundingClientRect(); if (!all.length) bad.push(`${id} ${zoom} none`); for (let i = 0; i < all.length; i += 1) if ((i && all[i][a] < all[i - 1][b]) || all[i][b] > edge[b] + 0.5) bad.push(`${id} ${zoom}`); } return bad; }), []);
});
test('a ruler beside a timeline goes along within a frame, and moves its playhead', async () => {
  await put(`${line()}<pro-ruler id="r" for="tl" style="width:860px"></pro-ruler>`); await frames(2); const same = () => t.run(() => { const find = (el, s) => new Map([...el.shadowRoot.querySelectorAll(s)].filter((x) => x.textContent).map((x) => [x.textContent, x.parentElement.getBoundingClientRect().left])); const a = find(document.querySelector('#tl'), '.tick span'), b = find(document.querySelector('#r'), 'i span'), both = [...b].filter(([k]) => a.has(k)); return [both.length > 2, both.every(([k, x]) => Math.abs(x - a.get(k)) < 1.1)]; }); eq(await same(), [true, true]);
  await t.run(() => { const tl = document.querySelector('#tl'); tl.zoomTo(47, 300); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }); eq(await same(), [true, true]); const r = await t.at('#r'), x = await t.run(() => document.querySelector('#tl').x(12)); await clear(); await t.page.mouse.click(x, r.y); near(await t.get('#tl', 'time'), 12, 0.05); await t.key('Shift+ArrowRight'); near(await t.get('#tl', 'time'), 12 + F, 0.05);
});
test('a ruler alone tells input while it goes and seek once', async () => {
  await put('<pro-ruler id="r" time="2" length="30" style="width:600px"></pro-ruler>'); const r = await t.at('#r'); await t.drag({ x: r.l + 100, y: r.y }, { x: r.l + 196, y: r.y }); const n = (await told('seek')); assert.equal(n.length, 1); near(n[0].time, 10, 0.05); assert.ok((await told('input')).length > 3); await clear(); await t.key('ArrowLeft'); eq((await told('seek')).map((e) => Math.round(e.time * 30)), [Math.round((n[0].time) * 30) - 10]);
});
test('the window scrolls as far as it is dragged, and an end zooms while the other stays', async () => {
  await put(over('zoom="40"')); await t.run(() => document.querySelector('#tl').scrollFrom(10)); await frames(3); const was = await view(), scale = 10; await t.dragBy(await winAt(), (was.to - was.from) / 2 * scale - 2, 0); let now = await view(); near(now.from, was.from + (was.to - was.from) / 2, 0.15); near(now.to - now.from, was.to - was.from, 1e-6);
  const e = await winAt('.end.b'); await t.dragBy(e, 58, 0); let then = await view(); near((then.from - now.from) * (await t.get('#tl', 'zoom')), 0, 1); near(then.to - now.to, 6, 0.3); now = then; const s = await winAt('.end.a'); await t.dragBy(s, 50, 0); then = await view(); near((then.to - now.to) * (await t.get('#tl', 'zoom')), 0, 1.5); assert.ok(then.from > now.from + 4);
});
test('the overview by keys, beside its window, and all of it with a double click', async () => {
  await put(over('zoom="40"')); await t.focus('#ov'); const w = (await view()).to; await t.key('ArrowRight'); near((await view()).from, w / 10, 0.05); await t.key('Shift+ArrowRight'); near((await view()).from, w * 0.11, 0.05); await t.key('PageDown'); near((await view()).from, w * 1.11, 0.05); await t.key('End'); near((await view()).to, 60, 0.05); await t.key('Home'); near((await view()).from, 0, 0.05); const z = await t.get('#tl', 'zoom'); await t.key('+'); assert.ok(await t.get('#tl', 'zoom') > z); await t.key('-');
  const o = await t.at('#ov'); await t.page.mouse.click(o.l + 400, o.y); const v = await view(); near((v.from + v.to) / 2, 40, 0.1); await t.wait(400); await t.page.mouse.dblclick(o.l + 100, o.y); near((await view()).to - (await view()).from, 60, 0.1); assert.match(await t.run(() => document.querySelector('#ov').getAttribute('aria-valuetext')), /^0:00 to 1:00 of 1:00$/);
});
test('with three hours the window can still be taken', async () => {
  await put(over('length="10800" zoom="60"')); await frames(3); const w = await winAt(); assert.ok(w.w >= 24); await t.dragBy(w, 120, 0); near((await view()).from, 120 * 18, 60);
});
test('the overview draws once when a clip moved, and not at all at rest', async () => {
  await put(over()); await frames(6); const count = (go) => t.page.evaluate(async (f) => { const o = document.querySelector('#ov'), was = o.picture; let n = 0; o.picture = function p(...a) { n += 1; was.apply(this, a); }; await eval(`(${f})`)(); await new Promise((r) => setTimeout(r, 120)); o.picture = was; delete o.picture; return n; }, String(go));
  assert.equal(await count(() => { document.querySelector('#one').start = 4; }), 1); assert.equal(await count(() => new Promise((r) => setTimeout(r, 1000))), 0); assert.equal(await count(() => { document.querySelector('#tl').time = 9; document.querySelector('#tl').scrollFrom(4); }), 0);
});

// ——— Automation

const auto = (attrs = '', keys = '') => line('', `<pro-lane label="A"><pro-clip label="1" start="2" end="6"></pro-clip><pro-automation id="au" slot="under" label="Volume" min="0" max="100" default="50" height="80" ${attrs}>${keys}</pro-automation></pro-lane>`);
const keyed = (...all) => all.map(([time, value, ease = 'line'], i) => `<pro-keyframe id="k${i}" time="${time}" value="${value}" ease="${ease}"></pro-keyframe>`).join('');
const spot = (time, value) => t.run(([s, v]) => { const a = document.querySelector('#au'), r = a.$('.area').getBoundingClientRect(); return { x: r.left + s * a._view.zoom, y: r.top + (1 - a.place(v)) * r.height }; }, [time, value]);
const list = () => t.get('#au', 'list');
const back = (how = 'from') => t.run((h) => document.querySelector('#au').restore(window.raw.change[h]), how);
test('a press on the line that pulls is one key more, one change and one undo', async () => {
  await put(auto('', keyed([5, 20], [25, 60]))); await frames(3); await t.drag(await spot(15, 40), await spot(17, 80)); const l = await list(); assert.equal(l.length, 3); near(l[1].time, 17, 0.1); near(l[1].value, 80, 2); assert.equal((await told('change')).length, 1); await back(); assert.equal((await list()).length, 2); await back('to'); assert.equal((await list()).length, 3); await t.page.mouse.move(0, 0);
});
test('a key never passes its neighbour, and Escape puts it back', async () => {
  await put(auto('', keyed([5, 20], [15, 60], [25, 60]))); await frames(3); await t.drag(await spot(15, 60), await spot(29, 60), { hold: true }); near((await list())[1].time, 25 - F, 1e-3); eq((await list()).map((k) => k.value), [20, 60, 60]); await t.key('Escape'); await t.page.mouse.up(); assert.equal((await list())[1].time, 15); eq(await told('change'), []);
});
test('the value between two keys is right to a thousandth for every ease', async () => {
  await put(auto()); eq(await t.run(() => {
    const a = document.querySelector('#au'), bad = [], bez = ([x1, y1, x2, y2], x) => { let s = 0.5; for (let i = 0, lo = 0, hi = 1; i < 60; i += 1) { s = (lo + hi) / 2; if (3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s * s * x2 + s ** 3 < x) lo = s; else hi = s; } return 3 * (1 - s) ** 2 * s * y1 + 3 * (1 - s) * s * s * y2 + s ** 3; };
    const eases = { line: [0, 0, 1, 1], smooth: [0.42, 0, 0.58, 1], in: [0.42, 0, 1, 1], out: [0, 0, 0.58, 1], '0.1,0.8,0.3,1': [0.1, 0.8, 0.3, 1], hold: null };
    for (const [ease, b] of Object.entries(eases)) { a.list = [{ time: 10, value: 20, ease }, { time: 20, value: 80, ease: 'line' }]; for (const x of [0, 0.1, 0.25, 0.5, 0.77, 0.99]) { const want = 20 + 60 * (b ? bez(b, x) : 0), is = a.valueAt(10 + x * 10); if (Math.abs(want - is) > 0.001) bad.push([ease, x, want, is]); } } return [bad, a.valueAt(3), a.valueAt(40)];
  }), [[], 20, 80]);
});
test('double click adds a key and takes it off, ⌥ copies one, and ⌥ on the line lifts two', async () => {
  await put(auto('', keyed([5, 20], [25, 20]))); await frames(3); let p = await spot(15, 70); await t.page.mouse.dblclick(p.x, p.y); let l = await list(); assert.equal(l.length, 3); near(l[1].value, 70, 2); await t.wait(700); p = await spot(l[1].time, l[1].value); await t.page.mouse.dblclick(p.x, p.y); assert.equal((await list()).length, 2); assert.equal((await told('change')).length, 2);
  await t.wait(700); await t.drag(await spot(5, 20), await spot(12, 20), { keys: ['Alt'] }); l = await list(); eq(l.map((k) => Math.round(k.time)), [5, 12, 25]); await back(); await t.drag(await spot(15, 20), await spot(15, 60), { keys: ['Alt'] }); l = await list(); eq([l.length, Math.abs(l[0].value - 60) < 2, l[0].value === l[1].value], [2, true, true]);
});
test('several keys go as one, and the frame round them takes their time apart', async () => {
  await put(auto('', keyed([5, 20], [10, 60], [15, 20], [35, 90]))); await frames(3); const a = await spot(3, 95), b = await spot(17, 5); await t.drag(a, b); assert.equal(await t.run(() => document.querySelector('#au').chosen.length), 3); await clear(); await t.drag(await spot(10, 60), await spot(12, 60)); eq((await list()).map((k) => Math.round(k.time)), [7, 12, 17, 35]); assert.equal((await told('change')).length, 1); await frames(3); const e = await t.at('#au', '.frame .b'); await t.dragBy({ x: e.l + 4, y: e.y }, 200, 0); const l = (await list()).map((k) => k.time); near(l[0], 7, 0.1); near(l[1] - l[0], (l[2] - l[0]) / 2, 0.05); near(l[2], 27, 0.3);
});
test('a line is drawn freely and kept in few keys', async () => {
  await put(auto('', keyed([1, 50]))); await t.set('#tl', { tool: 'paint' }); await frames(3); const a = await spot(8, 20); await t.page.mouse.move(a.x, a.y); await t.page.mouse.down(); for (let i = 1; i <= 40; i += 1) { const p = await spot(8 + i * 0.4, i <= 20 ? 20 + i * 3 : 80); await t.page.mouse.move(p.x, p.y); } await t.page.mouse.up(); const l = await list(); assert.ok(l.length >= 4 && l.length <= 9, String(l.length)); near(await t.run(() => document.querySelector('#au').valueAt(12)), 50, 4); near(await t.run(() => document.querySelector('#au').valueAt(20)), 80, 3); assert.equal((await told('change')).length, 1);
});
test('all of it by the keyboard: add, go, move, type and take off', async () => {
  await put(auto()); await t.set('#tl', { time: 10 }); await t.run(() => document.querySelector('#au').$('.area').focus()); await t.key('Enter'); eq(await list(), [{ time: 10, value: 50, ease: 'line' }]); await t.set('#tl', { time: 20 }); await t.run(() => document.querySelector('#au').$('.add').click()); await frames(2); await t.run(() => document.querySelector('pro-keyframe').focus()); await clear();
  await t.key('ArrowRight', 'ArrowUp', 'ArrowUp', 'Shift+ArrowUp', 'Alt+ArrowRight', 'Alt+Shift+ArrowLeft'); let l = await list(); near(l[1].value, 52.1, 1e-6); near(l[1].time, 20 + 9 * F, 1e-4); await t.wait(560); assert.equal((await told('change')).length, 1);
  await t.key('Enter'); await t.page.keyboard.type('75'); await t.key('Tab'); await t.page.keyboard.press('Control+a'); await t.page.keyboard.type('00:15:00'); await t.key('Enter'); l = await list(); eq([l[1].value, l[1].time], [75, 15]); await t.key('Delete'); assert.equal((await list()).length, 1); assert.match(await t.run(() => document.activeElement.getAttribute('aria-label')), /^Keyframe, 00:10:00, 50$/);
});
test('keys are copied and laid at the playhead', async () => {
  await put(auto('', keyed([5, 20], [8, 60]))); await t.set('#tl', { time: 20 }); await t.focus('#k0'); await t.key('Control+a', 'Control+c', 'Control+v'); eq((await list()).map((k) => [k.time, k.value]), [[5, 20], [8, 60], [20, 20], [23, 60]]);
});
test('in decibels the middle of the row is no middle number, and it is read as its knob is', async () => {
  await put(auto().replace('min="0" max="100" default="50"', 'min="-60" max="12" unit="dB" taper="db"')); eq(await t.run(() => { const a = document.querySelector('#au'); return [Math.abs(a.place(-24) - 0.5) > 0.1, a.say(-6)]; }), [true, '−6 dB']);
});
const TOUCH = (write, keys) => `<pro-knob id="k" label="Volume" min="0" max="100" value="50"></pro-knob>${auto(`target="#k" write="${write}"`, keys)}`;
// Plays by hand from one time to another, turning the knob on the way.
const plays = (from, to, turn) => t.page.evaluate(async ([a, b, f]) => { const tl = document.querySelector('#tl'), go = eval(`(${f})`); tl.playing = true; for (let s = a; s <= b + 1e-6; s += 0.1) { tl.time = s; go(s); await new Promise(requestAnimationFrame); } tl.playing = false; }, [from, to, String(turn)]);
test('a knob writes only while it is held, and the line has it before and after', async () => {
  await put(TOUCH('touch', keyed([0, 20], [30, 20]))); await frames(3); const p = await t.at('#k'); await t.set('#tl', { time: 4 }); await frames(2); assert.equal(await t.get('#k', 'value'), 20); assert.equal(await t.run(() => document.querySelector('#k').hasAttribute('automated')), true);
  await plays(5, 6, () => {}); await t.page.evaluate(() => { document.querySelector('#tl').playing = true; }); await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); for (let i = 1; i <= 20; i += 1) { await t.set('#tl', { time: 6 + i * 0.1 }); await t.page.mouse.move(p.x, p.y - i * 3); await frames(1); } await t.page.mouse.up(); await t.run(() => { document.querySelector('#tl').playing = false; }); await frames(2);
  const l = await list(); assert.ok(l.length >= 4 && l.length < 14, JSON.stringify(l)); eq([l[0].time, l[0].value, l.at(-1).time, l.at(-1).value], [0, 20, 30, 20]); for (const k of l.slice(1, -1)) assert.ok(k.time > 5.8 && k.time < 8.4, JSON.stringify(k)); assert.ok(Math.max(...l.map((k) => k.value)) > 40); near(await t.run(() => document.querySelector('#au').valueAt(9)), 20, 0.2); assert.equal((await told('change')).filter((c) => c.on === 'pro-automation').length, 1);
});
test('a hand on what is automated has it, until it is given back', async () => {
  await put(TOUCH('read', keyed([0, 20], [30, 20]))); await frames(3); const p = await t.at('#k'), is = () => t.run(() => [document.querySelector('#k').hasAttribute('overridden'), document.querySelector('#k').value === 20]); eq(await is(), [false, true]); await t.dragBy(p, 0, -40); eq(await is(), [true, false]); await t.set('#tl', { time: 12 }); await frames(2); eq(await is(), [true, false]); await t.run(() => document.querySelector('#au').resume()); eq(await is(), [false, true]); assert.equal((await list()).length, 2);
});
test('over a clip its keys count from the start of the clip, and trimming tells nothing of them', async () => {
  await put(line('', '<pro-lane label="A" height="90"><pro-clip id="one" label="One" start="4" end="24"><pro-automation id="au" label="Level" min="0" max="100"><pro-keyframe id="k0" time="2" value="50"></pro-keyframe><pro-keyframe time="10" value="50"></pro-keyframe></pro-automation></pro-clip></pro-lane>')); await frames(3); const p = await t.at('#k0'), x = await t.run(() => document.querySelector('#tl').x(6)); near(p.x, x, 1); await t.dragBy(p, 40, 0); near((await list())[0].time, 4, 0.05); eq([(await clip('One')).start, (await told('change')).length], [4, 1]); assert.match(await t.run(() => document.querySelector('#k0').getAttribute('aria-label')), /00:08:00/);
});

// ——— The time, and the transport

const wide = (sel) => t.run((s) => document.querySelector(s).getBoundingClientRect().width, sel);
test('the time is as wide at nothing as at an hour, and says less when it is asked for', async () => {
  await put('<pro-time id="t" value="0" of="300"></pro-time><br><pro-time id="b" units="bars" value="0"></pro-time>'); const a = await wide('#t'), b = await wide('#b'); await t.set('#t', { value: 3600 - F }); await t.set('#b', { value: 900 }); await frames(2); assert.equal(await t.run(() => document.querySelector('#t').text), '59:59:29'); assert.equal(await wide('#t'), a); assert.equal(await wide('#b'), b); assert.match(await t.run(() => document.querySelector('#t').shadowRoot.textContent), / \/ 05:00:00/);
});
test('a time is typed: a place, so much on, so many frames back, a bar', async () => {
  await put('<pro-time id="t" value="10"></pro-time><pro-time id="b" units="bars" tempo="120" value="0"></pro-time>'); const type = async (sel, text) => { await clear(); await t.click(sel, '.box'); await t.page.keyboard.type(text); await t.key('Enter'); assert.equal((await told('change')).length, 1, text); return t.get(sel, 'value'); };
  assert.equal(await type('#t', '+2'), 12); near(await type('#t', '−10f'), 12 - 10 * F, 1e-6); assert.equal(await type('#t', '1:30'), 90); near(await type('#b', '5.3'), 9, 1e-6); await clear(); await t.click('#t', '.box'); await t.page.keyboard.type('nonsense'); await t.key('Enter'); eq([await t.get('#t', 'value'), (await told('change')).length], [90, 0]);
});
test('it is dragged two pixels a frame, and ↑ turns the part the caret is in', async () => {
  await put('<pro-time id="t" value="10"></pro-time>'); await t.dragBy(await t.at('#t', '.box'), 60, 0); near(await t.get('#t', 'value'), 11, 2 * F + 1e-6); assert.equal((await told('change')).length, 1); await t.set('#t', { value: 10 }); await t.click('#t', '.box'); await t.run(() => document.querySelector('#t').$('input').setSelectionRange(1, 1)); await t.key('ArrowUp', 'Enter'); assert.equal(await t.get('#t', 'value'), 70);
});
test('beside a timeline it goes along with no other width, and typing seeks once', async () => {
  await put(`${line()}<pro-time id="t" for="tl" choices="timecode bars"></pro-time>`); await frames(2); const w = await wide('#t'); assert.equal(await t.get('#t', 'text'), '00:30:00'); await t.run(() => { document.querySelector('#tl').time = 41; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }); assert.equal(await t.get('#t', 'text'), '00:41:00'); assert.equal(await wide('#t'), w); await clear(); await t.click('#t', '.box'); await t.page.keyboard.type('0:12'); await t.key('Enter'); eq((await told('seek')).map((e) => e.time), [12]); assert.equal(await t.get('#tl', 'time'), 12); await t.click('#t', '.next'); eq((await told('units')).map((e) => e.value), ['bars']); assert.equal(await t.get('#t', 'text'), '7.1.1');
});
// An app opens a short film in the window where a long one was. A place at the longest first, so that nothing moves as it gets there.
test('the time is as wide as its length asks for, wider and narrower again, and no place on the way changes that', async () => {
  const film = (duration, currentTime) => t.run(([d, at]) => { const v = document.querySelector('#v'); for (const [k, value] of [['duration', d], ['currentTime', at]]) Object.defineProperty(v, k, { value, configurable: true, writable: true }); v.dispatchEvent(new Event('durationchange')); v.dispatchEvent(new Event('timeupdate')); }, [duration, currentTime]);
  const ways = {
    'a timeline': ['<pro-timeline id="tl" style="height:200px"></pro-timeline><pro-time id="t" for="tl"></pro-time>', (length, time) => t.set('#tl', { length, time })],
    'what is on a timeline': ['<pro-timeline id="tl" length="auto" style="height:200px"><pro-lane label="A"><pro-clip id="c" start="0" end="9"></pro-clip></pro-lane></pro-timeline><pro-time id="t" for="tl"></pro-time>', async (end, time) => { await t.set('#c', { end }); await frames(3); await t.set('#tl', { time }); }],
    'a film': ['<video id="v"></video><pro-time id="t" for="v"></pro-time>', film], 'a film, what is left': ['<video id="v"></video><pro-time id="t" for="v" remaining></pro-time>', film],
    'a length of its own': ['<pro-time id="t" of="60"></pro-time>', (of, value) => t.set('#t', { of, value })], 'the most it can be': ['<pro-time id="t"></pro-time>', (max, value) => t.set('#t', { max, value })],
    'words of the app': ['<pro-time id="t"></pro-time>', async (of, value) => { await t.run(() => { document.querySelector('#t').format ??= null; const el = document.querySelector('#t'); if (!el._own) { el._own = true; el.format = (v) => `Reel ${Math.floor(v / 60) + 1}, ${Math.floor(v % 60)} s`; } }); await t.set('#t', { of, value }); }],
  };
  for (const [name, [html, to]] of Object.entries(ways)) {
    const at = async (length, time) => { await to(length, time); await frames(4); return t.run(() => { const el = document.querySelector('#t'), r = el.shadowRoot.querySelector('.t'); return { wide: Math.round(el.getBoundingClientRect().width), fits: r.scrollWidth <= r.clientWidth + 1 }; }); };
    await put(html); const short = await at(60, 0), long = await at(40000, 0); assert.ok(long.wide > short.wide, `${name}: ${long.wide} is wider than ${short.wide}`);
    for (const time of [59, 700, 5000, 36100, 39999]) eq([time, await at(40000, time)], [time, long], name);
    // The film goes and its time is for a moment still where the last one stood.
    await at(60, 5000); eq(await at(60, 0), short, `${name}, a shorter one`); eq(await at(60, 58), short, name); eq(await at(40000, 0), long, `${name}, a longer one`);
  }
});
test('a transport has room again for what stood under … once the film is a shorter one', async () => {
  await put(`<div id="w" style="width:330px"><pro-transport id="p" parts="start play stop end loop time length" length="60" time="0"></pro-transport></div>`); await frames(6);
  const gone = () => t.run(() => [...document.querySelector('#p').$('.set').children].filter((b) => b.hidden).length + ['pro-time', '.length'].filter((s) => document.querySelector('#p').shadowRoot.querySelector(s).hidden).length), least = async () => { for (let w = 330; w > 120; w -= 6) { await t.run((x) => { document.querySelector('#w').style.width = `${x}px`; }, w); await frames(3); if (await gone()) return w + 6; } return 0; };
  const w = await least(); await t.run((x) => { document.querySelector('#w').style.width = `${x}px`; }, w); await frames(4); assert.equal(await gone(), 0);
  await t.set('#p', { length: 40000 }); await frames(6); assert.ok(await gone() > 0); await t.set('#p', { length: 60 }); await frames(6); assert.equal(await gone(), 0);
  // And what stands there is as wide at the beginning as at the end.
  await t.run(() => { document.querySelector('#w').style.width = '500px'; }); const time = async (length, at_) => { await t.set('#p', { length, time: at_ }); await frames(4); return t.run(() => document.querySelector('#p').$('pro-time').offsetWidth); }; const long = await time(40000, 0); assert.equal(await time(40000, 39999), long); assert.ok(await time(60, 0) < long);
});
const PARTS = 'start previous play stop next end record loop follow metronome tap speed time length';
test('Space plays, but not from a field, and a button that Tab reached is pressed', async () => {
  await put('<input id="f"><button id="b" onclick="window.pressed=(window.pressed??0)+1">b</button><pro-transport id="p" hears-keys></pro-transport>'); const n = async () => (await told('transport')).map((e) => e.do); await t.key('Space'); eq(await n(), ['play']); await t.click('#b'); await t.key('Space'); eq(await n(), ['play', 'play']); assert.equal(await t.run(() => window.pressed), 1); await t.click('#f'); await t.key('Space'); assert.equal((await n()).length, 2); await t.key('Tab'); assert.equal(await t.focused(), 'button#b'); await t.key('Space'); eq([(await n()).length, await t.run(() => window.pressed)], [2, 2]);
  await t.run(() => document.activeElement.blur()); await t.page.keyboard.down('Space'); await t.page.keyboard.down('Space'); await t.page.keyboard.up('Space'); assert.equal((await n()).length, 3);
  await put(`${line()}<pro-transport hears-keys></pro-transport>`); await t.page.mouse.click((await at(5)).x, (await at(5)).y); await clear(); await t.key('Space'); eq([await n(), await told('choose')], [['play'], []]); await t.key('PageDown', 'Space'); eq([(await n()).length, (await told('choose')).length], [1, 1]);
});
test('L three times is twice as fast, J goes back, K stops, and K with L is one frame', async () => {
  await put('<pro-transport id="p" hears-keys></pro-transport>'); await t.run(() => document.addEventListener('transport', ({ detail: d }) => { const p = document.querySelector('#p'); if (d.do === 'play') p.playing = true; if (d.do === 'stop') p.playing = false; if (d.do === 'speed') p.speed = d.to; })); await t.key('l', 'l', 'l'); eq([await t.get('#p', 'speed'), await t.get('#p', 'playing')], [2, true]); await t.key('j'); assert.equal(await t.get('#p', 'speed'), -1); await t.key('k'); assert.equal(await t.get('#p', 'playing'), false); await clear(); await t.page.keyboard.down('k'); await t.key('l', 'j'); await t.page.keyboard.up('k'); eq((await told('transport')).filter((e) => e.do === 'step').map((e) => e.to), [1, -1]);
});
test('no width changes between any two states', async () => {
  await t.page.setViewportSize({ width: 1400, height: 700 }); await put(`<pro-transport id="p" parts="${PARTS}" time="0" length="300" loop-length="4 bars" pass="0"></pro-transport>`); await frames(4); const w = () => t.run(() => [...document.querySelector('#p').$('.set').children].map((b) => Math.round(b.getBoundingClientRect().width * 10) / 10).join()); const was = await w(); for (const props of [{ playing: true }, { recordState: 'arming' }, { recordState: 'waiting' }, { recordState: 'on', recorded: 61.5 }, { recordState: 'finishing' }, { recordState: 'refused', why: 'No microphone' }, { recordState: 'idle', loop: true, pass: 3 }, { follow: 'on' }, { follow: 'waiting' }, { metronome: true }, { speed: 0.5 }, { speed: 1.25 }, { busy: 'Loading', playing: false }]) { await t.set('#p', props); await frames(3); assert.equal(await w(), was, JSON.stringify(props)); }
});
test('the button of the loop says Loop and how long it is, as its tip and a screen reader do, and it is as wide on as off', async () => {
  await put(`<div style="padding-top:60px"><pro-transport id="p" for="tl" parts="play loop time"></pro-transport></div>${line('loop-start="2" loop-end="6"')}`); await t.run(() => { window.ui.tips(); }); await frames(6);
  const look = async () => { const p = await t.at('#p', '[data-part=loop]'); await t.page.mouse.move(5, 5); await t.page.mouse.move(p.x - 1, p.y); await t.page.mouse.move(p.x, p.y); await t.page.locator('[role=tooltip]:popover-open').waitFor(); return { ...await t.run(() => { const b = document.querySelector('#p').$('[data-part=loop]'), words = (el) => el.innerText.split('\n')[0].trim(); return { drawn: b.innerText.replace(/\s+/g, ' ').trim(), read: b.getAttribute('aria-label'), tip: words(document.querySelector('[role=tooltip]:popover-open').shadowRoot.firstElementChild), on: b.getAttribute('aria-pressed') }; }), wide: p.w }; };
  const off = await look(), { wide } = off; eq(off, { drawn: 'Loop 4.00 s', read: 'Loop, 4.00 s', tip: 'Loop, 4.00 s', on: 'false', wide });
  await t.click('#p', '[data-part=loop]'); await frames(4); eq(await look(), { ...off, on: 'true' }); await t.set('#tl', { loopEnd: 22.5 }); await frames(4); eq(await look(), { drawn: 'Loop 20.5 s', read: 'Loop, 20.5 s', tip: 'Loop, 20.5 s', on: 'true', wide });
});
test('beside a timeline it goes to its start, its end and its marks, and has its loop and follow', async () => {
  await put(`<pro-transport id="p" for="tl" parts="${PARTS}" style="width:860px"></pro-transport>${line('loop-start="2" loop-end="6" follow="off"', `${MARKS}<pro-lane label="A"></pro-lane>`)}`); await frames(3); const go = async (part) => { await t.run((x) => document.querySelector('#p').act(x), part); await frames(2); return t.get('#tl', 'time'); }; eq([await go('previous'), await go('previous'), await go('next'), await go('end'), await go('start')], [24, 12, 24, 60, 0]); await go('loop'); assert.equal(await t.get('#tl', 'loop'), true); await go('follow'); assert.equal(await t.get('#tl', 'follow'), 'page'); eq((await told('change')).map((c) => c.prop), ['loop']);
});
test('with a sound it follows its play, its pause and its own end', async () => {
  await put('<audio id="a"></audio><pro-transport id="p" for="a" parts="start play stop"></pro-transport><pro-time id="t" for="a"></pro-time>');
  await t.run(async () => { const n = 8000 * 0.6, b = new DataView(new ArrayBuffer(44 + n)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i += 1) b.setUint8(44 + i, 128); const a = document.querySelector('#a'); a.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); await new Promise((r) => { a.onloadedmetadata = r; }); });
  const on = () => t.run(() => document.querySelector('#p').$('[data-part=play]').getAttribute('aria-label')), press = (part) => t.click('#p', `[data-part=${part}]`); assert.equal(await on(), 'Play'); await press('play'); await t.wait(80); eq([await on(), await t.get('#a', 'paused')], ['Pause', false]); await press('play'); await t.wait(60); eq([await on(), await t.get('#a', 'paused')], ['Play', true]); await press('play'); await t.wait(900); eq([await on(), await t.get('#a', 'ended')], ['Play', true]); near(await t.get('#t', 'value'), 0.6, 0.05); await press('stop'); await t.wait(80); assert.equal(await t.get('#a', 'currentTime'), 0);
});
test('Stop ends a recording where nothing plays beside it, and goes to the start only when neither runs', async () => {
  await put('<pro-transport id="p" parts="play stop record" hears-keys record-state="on"></pro-transport>'); await frames(2); const stop = () => t.run(() => document.querySelector('#p').$('[data-part=stop]').getAttribute('aria-label')), asked = async () => (await told('transport')).map((e) => e.do);
  assert.equal(await stop(), 'Stop'); await clear(); await t.click('#p', '[data-part=stop]'); eq(await asked(), ['stop']); await clear(); await t.key('k'); eq(await asked(), ['stop']);
  await t.set('#p', { recordState: 'idle' }); await frames(2); assert.equal(await stop(), 'To the start'); await clear(); await t.click('#p', '[data-part=stop]'); eq(await asked(), ['start']);
});
test('what cannot record says why, and what loads plays when it can', async () => {
  await put('<pro-transport id="p" parts="play stop record" record-state="refused" why="No microphone"></pro-transport>'); assert.equal(await t.run(() => document.querySelector('#p').$('[data-part=record]').title), 'No microphone'); await t.click('#p', '[data-part=record]'); eq([(await told('refused')).map((e) => e.why), await told('transport')], [['No microphone'], []]);
  await t.set('#p', { recordState: 'idle', busy: 'Loading' }); await frames(2); await clear(); await t.click('#p', '[data-part=play]'); eq(await told('transport'), []); await t.set('#p', { busy: false }); await frames(2); eq((await told('transport')).map((e) => e.do), ['play']);
});
test('at two hundred pixels play and stop are there, and the rest is in the menu', async () => {
  await put(`<div style="width:200px"><pro-transport id="p" parts="${PARTS}" time="0" length="300"></pro-transport></div>`); await frames(4); const s = await t.run(() => { const p = document.querySelector('#p'), r = p.getBoundingClientRect(), seen = [...p.$('.set').children].filter((b) => !b.hidden); return { seen: seen.map((b) => b.dataset.part), in: seen.every((b) => b.getBoundingClientRect().right <= r.right + 0.5), menu: [...p.$('pro-menu').querySelectorAll('pro-item')].map((i) => i.getAttribute('value')) }; }); assert.ok(s.seen.includes('play') && s.seen.includes('stop') && s.in, JSON.stringify(s)); eq([...s.seen, ...s.menu].sort(), PARTS.split(' ').sort());
});
test('a transport that is given fewer parts has room again for what stood under …', async () => {
  const seen = () => t.run(() => [...document.querySelector('#p').shadowRoot.querySelectorAll('.set > *, pro-time, .length, pro-menu')].filter((b) => b.checkVisibility()).map((b) => b.dataset.part ?? b.localName).join(' '));
  await put('<div style="width:150px"><pro-transport id="p" parts="start play stop time length loop" length="120"></pro-transport></div>'); await frames(4); assert.match(await seen(), /pro-menu/);
  await t.set('#p', { parts: 'start play stop loop' }); await frames(4); assert.equal(await seen(), 'start play stop loop');
});

test('what a transport has put in its menu for want of room stays there when it plays, and comes back with the room', async () => {
  await put('<div id="w" style="width:230px"><pro-transport id="p" parts="previous play next loop time length" time="0" length="150"></pro-transport></div>'); await frames(4);
  const is = () => t.run(() => { const p = document.querySelector('#p'), end = p.getBoundingClientRect().right + 0.5; return [p.$('.length').hidden, [...p.$('.bar').children].every((c) => c.getBoundingClientRect().right <= end)]; });
  eq(await is(), [true, true]); await t.set('#p', { playing: true, time: 4 }); await frames(4); eq(await is(), [true, true]); await t.set('#p', { length: 9000 }); await frames(4); eq(await is(), [true, true]);
  await t.run(() => { document.querySelector('#w').style.width = '700px'; }); await frames(4); eq(await is(), [false, true]);
});
test('a time stands once: a timeline writes it in its corner only while no transport shows it', async () => {
  const both = line().replace('height:320px', 'height:150px'); await put(`<div id="w"><pro-bar><pro-transport id="p" for="tl" parts="play stop loop time"></pro-transport><pro-button>Export the film</pro-button></pro-bar></div>${both}${both.replace('id="tl"', 'id="other"').replaceAll(/ id="(one|two)"/g, '')}`);
  const written = async () => { await frames(4); return t.run(() => ['#tl', '#other'].filter((s) => document.querySelector(s).$('.now .t').checkVisibility()).join(' ')); }, wide = (px) => t.run((w) => { document.querySelector('#w').style.width = w; }, px), here = '#other', both_ = '#tl #other';
  assert.equal(await written(), here); assert.match(await t.run(() => document.querySelector('#p').$('pro-time').text), /^00:30:00/); await t.set('#tl', { time: 12 }); assert.equal(await written(), here);
  await t.set('#w', { hidden: true }); assert.equal(await written(), both_, 'hidden'); await t.set('#w', { hidden: false }); assert.equal(await written(), here);
  await wide('60px'); assert.equal(await written(), both_, 'no room for it'); await wide(''); assert.equal(await written(), here);
  await t.set('#p', { parts: 'play stop loop' }); assert.equal(await written(), both_, 'without a time'); await t.set('#p', { parts: 'play stop loop time' }); assert.equal(await written(), here);
  await t.set('#p', { for: 'other' }); assert.equal(await written(), '#tl', 'beside the other one'); await t.set('#p', { for: 'tl' }); assert.equal(await written(), here);
  // Of two that show it one may go.
  await t.run(() => document.querySelector('#w').insertAdjacentHTML('afterend', '<pro-transport id="q" for="tl" parts="play time"></pro-transport>')); assert.equal(await written(), here); await t.run(() => document.querySelector('#p').remove()); assert.equal(await written(), here, 'one of two is gone'); await t.run(() => document.querySelector('#q').remove()); assert.equal(await written(), both_, 'both are');
});
test('a timeline that an app puts in the place of another is the one that Play, the time, the zoom, the ruler and the overview go with, at once or a while later', async () => {
  await put(`<pro-transport id="p" for="tl" parts="play time"></pro-transport><pro-zoom id="z" for="tl"></pro-zoom><pro-ruler id="r" for="tl" style="width:860px"></pro-ruler><pro-overview id="o" for="tl" style="width:600px"></pro-overview><div id="w">${line()}</div>`); await frames(4);
  await t.run(() => document.addEventListener('transport', ({ detail: d }) => { document.querySelector('#tl').playing = d.do === 'play'; })); // As an app does it.
  // The last two are where the playhead stands in the overview, which is 600 wide, and what the ruler reads. Play is asked for its name and not for its title, which its tip takes away once a pointer rests on it.
  const is = () => t.run(() => { const [tl, p, r, o] = ['tl', 'p', 'r', 'o'].map((id) => document.getElementById(id)), head = o.$('.head'); return [p.$('pro-time').text.slice(0, 8), p.$('[data-part=play]').getAttribute('aria-label'), tl?.$('.now .t').checkVisibility() ?? null, head.checkVisibility() ? Math.round(head.getBoundingClientRect().left - o.getBoundingClientRect().left) : null, r.$('.way').getAttribute('aria-valuetext')?.slice(0, 8) ?? null]; });
  eq(await is(), ['00:30:00', 'Play', false, 300, '00:30:00']);
  for (const [how, time, late] of [['at once', '12', false], ['a while later', '7', true]]) {
    const next = line().replace('time="30"', `time="${time}"`), into = (html) => t.run((h) => { document.querySelector('#w').innerHTML = h; }, html); await into(late ? '' : next); await frames(4);
    if (late) { const [,, , head, read] = await is(); eq([head, read], [null, null], 'there is none now, so nothing stands where it was'); await into(next); await frames(4); }
    eq(await is(), [`00:${time.padStart(2, 0)}:00`, 'Play', false, time * 10, `00:${time.padStart(2, 0)}:00`], how); await t.click('#p', '[data-part=play]'); await frames(3); eq([(await is())[1], await t.get('#tl', 'playing')], ['Pause', true], how);
    const was = await t.get('#tl', 'zoom'); await t.click('#z', '.more'); await frames(2); assert.ok(await t.get('#tl', 'zoom') > was, `${how}, the zoom`);
  }
  // Of two, the one that gets the name is the one from then on.
  await t.run((html) => { const w = document.querySelector('#w'); w.insertAdjacentHTML('beforeend', html); document.querySelector('#tl').id = 'other'; w.lastElementChild.id = 'tl'; }, line().replace('id="tl"', '').replace('time="30"', 'time="45"')); await frames(4); eq(await is(), ['00:45:00', 'Play', false, 450, '00:45:00'], 'with its name');
});
test('where a bar gets tight the time beside Play gets small before a button goes', async () => {
  const BAR = '<pro-transport id="p" parts="start previous play stop next end loop time" time="30" length="60"></pro-transport>';
  for (const [where, html] of [['by itself', BAR], ['in a bar', `<pro-bar>${BAR}<pro-button slot="end">Export</pro-button></pro-bar>`]]) {
    await put(`<div id="w">${html}</div>`); const all = [];
    for (let w = 600; w >= 180; w -= 12) { await t.run((x) => { document.querySelector('#w').style.width = `${x}px`; }, w); await frames(3); all.push(await t.run(() => { const s = document.querySelector('#p').shadowRoot, n = s.querySelector('pro-time'); return { buttons: [...s.querySelectorAll('.set > *')].filter((b) => b.checkVisibility()).length, high: n.checkVisibility() ? parseFloat(getComputedStyle(n.$('.box')).fontSize) : 0 }; })); }
    const large = all[0].high; assert.equal(all[0].buttons, 7); assert.ok(all.some((x) => x.buttons === 7 && x.high && x.high < large), `${where}: it is small with every button there`); assert.ok(all.at(-1).buttons < 7); eq(all.filter((x) => x.buttons < 7 && x.high === large), [], `${where}: no button is gone while it is large`);
  }
});
test('one stop for Tab, and the arrows go along its buttons', async () => {
  await put('<button id="a">a</button><pro-transport id="p"></pro-transport><button id="b">b</button>'); await t.focus('#a'); await t.key('Tab'); assert.equal(await t.focused(), 'pro-transport#p'); await t.key('ArrowRight', 'Enter'); eq((await told('transport')).map((e) => e.do), ['play']); await t.key('Tab'); assert.equal(await t.focused(), 'button#b');
});

// ——— Details: what hands on the keyboard, one table of keys, seams, looks and places

const goes = () => t.run(() => document.addEventListener('remove', ({ target, detail: d }) => { const all = [...(d.clips ?? []), ...(d.marks ?? []), ...(d.boxes ?? [])]; for (const el of all.length ? all : [target]) el.remove(); }));
const on = () => t.run(() => { const a = document.activeElement; return a.label || a.id || a.localName; });
const held = async (key, n = 4) => { for (let i = 0; i < n; i += 1) await t.page.keyboard.down(key); await t.page.keyboard.up(key); };

test('when a clip or a mark goes, the nearest in time has the keyboard, and the lane in the end', async () => {
  await put(line('', `${MARKS}<pro-lane label="A"><pro-clip label="One" start="2" end="8"></pro-clip><pro-clip label="Two" start="12" end="18"></pro-clip><pro-clip label="Six" start="50" end="55"></pro-clip></pro-lane>`)); await goes();
  await t.run(() => [...document.querySelectorAll('pro-clip')][1].focus()); await t.key('Delete'); await frames(); assert.equal(await on(), 'One'); await t.key('Delete'); await frames(); assert.equal(await on(), 'Six'); await t.key('Delete'); await frames(); assert.equal(await on(), 'A');
  await t.run(() => document.querySelectorAll('pro-mark')[1].focus()); const n = await t.run(() => document.querySelectorAll('pro-mark').length); await t.key('Delete'); await frames(); eq(await t.run(() => [document.activeElement.localName, document.querySelectorAll('pro-mark').length]), ['pro-mark', n - 1]);
});
test('when a chip or a box on the picture goes, its neighbour has the keyboard', async () => {
  await put('<pro-chip id="c1" removable>One</pro-chip><pro-chip id="c2" removable>Two</pro-chip>'); await goes(); await t.focus('#c1'); await t.key('Delete'); await frames(); assert.equal(await on(), 'c2');
  await put('<pro-stage id="s" size="1920x1080" style="width:640px;height:360px"><pro-box id="a" x="20" y="20" w="20" h="20"></pro-box><pro-box id="b" x="60" y="60" w="20" h="20"></pro-box></pro-stage>'); await t.run(() => document.querySelector('#s').addEventListener('edit', (e) => { if (e.detail.do === 'remove') for (const b of e.detail.boxes) b.remove(); })); await t.focus('#a'); await t.key('Delete'); await frames(3); assert.equal(await on(), 'b'); await t.key('Delete'); await frames(3); eq(await t.run(() => [document.activeElement.id, document.querySelectorAll('pro-box').length]), ['s', 0]);
});
test('the line of the playhead is taken over a clip, but its ends win, and a still press picks the clip', async () => {
  await put(line('zoom="20"').replace('time="30"', 'time="5"')); await t.dragBy(await at(5), 60, 0); near(await t.get('#tl', 'time'), 8, 0.1); eq(await clip('One'), { start: 2, end: 8 });
  await t.set('#tl', { time: 4 }); await frames(); const p = await at(4); await t.page.mouse.click(p.x, p.y); eq([await t.get('#tl', 'time'), (await clip('One', 'selected')).selected], [4, true]);
  await t.set('#tl', { time: 8, snap: false }); await frames(); await t.dragBy(await at(7.9), 40, 0); near((await clip('One')).end, 10, 0.1); assert.equal(await t.get('#tl', 'time'), 8);
  await t.set('#tl', { time: 5 }); await frames(); await t.dragBy(await at(5), 40, 0, { keys: ['Shift'] }); assert.equal(await t.get('#tl', 'time'), 5);
  await t.set('#tl', { aside: true }); await frames(); assert.notEqual(await t.style('#tl', '.head', 'backgroundImage'), 'none');
});
test('a held key does a command once, and steps go on', async () => {
  await put(line()); await t.focus('#one'); await t.page.keyboard.down('Control'); await held('d'); await t.page.keyboard.up('Control'); eq((await told('edit')).map((e) => e.do), ['duplicate']); await clear(); await held('m'); await t.page.keyboard.down('Shift'); await held('M'); await t.page.keyboard.up('Shift'); eq((await told('edit')).map((e) => e.do), ['mute', 'mark']); await clear(); await held('Delete'); assert.equal((await told('remove')).length, 1);
  const zoom = await t.get('#tl', 'zoom'); await held('+', 3); near(await t.get('#tl', 'zoom'), zoom * 1.4 ** 3, 0.1);
});
test('one call gives the commands other keys, and the elements, the caps and the sheet follow', async () => {
  await put(`<pro-transport id="p" for="tl" hears-keys></pro-transport>${line()}<pro-keycap id="k" keys="split"></pro-keycap><pro-keys-sheet id="s" editable></pro-keys-sheet>`); const cap = () => t.run(() => document.querySelector('#k').shadowRoot.textContent.replace(/\s/g, '')); assert.equal(await cap(), 'S');
  await t.run(() => window.ui.setKeys({ split: 'mod+k', play: 'p' })); await frames(); assert.equal(await cap(), 'Ctrl+K'); await t.set('#tl', { time: 5 }); await t.focus('#one'); await clear(); await t.key('s'); eq(await told('edit'), []); await t.key('Control+k'); eq((await told('edit')).map((e) => e.do), ['split']); await t.key('p'); eq((await told('transport')).map((e) => e.do), ['play']);
  await t.run(() => document.querySelector('#s').show()); await frames(4); const said = await t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('.line')].map((l) => `${l.querySelector('.t').textContent}: ${l.querySelector('pro-keycap')?.keys}`)); assert.ok(said.includes('Split at the playhead: mod+k') && said.includes('Play or pause: p') && said.includes('Remove and close up: shift+backspace, shift+delete'), said.join('\n'));
  await t.run(() => { document.querySelector('#s').shadowRoot.querySelector('pro-dialog').close?.(); window.ui.setKeys({}, { split: 'x' }); }); await frames(); assert.equal(await cap(), 'X'); await t.run(() => window.ui.setKeys()); await frames(); assert.equal(await cap(), 'S');
});
test('gaps="always" has a Close in every gap, for a hand and by keys', async () => {
  await put(line('gaps="always"')); await frames(); const b = await t.run(() => { const r = document.querySelector('#tl').$('.seams button').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, n: document.querySelector('#tl').$('.seams').children.length, text: document.querySelector('#tl').$('.seams button').textContent }; }); eq([b.n, b.text], [1, 'Close']); await t.page.mouse.click(b.x, b.y); eq((await told('edit')).map((e) => [e.do, e.lanes, e.start, e.end]), [['close', ['A'], 8, 12]]);
  await clear(); await t.set('#tl', { time: 9 }); await t.run(() => document.querySelector('pro-lane').focus()); await t.key('Shift+Delete'); eq((await told('edit')).map((e) => [e.do, e.start, e.end]), [['close', 8, 12]]); assert.equal((await told('choose')).filter((e) => e.clips.length).length, 0);
  await t.run(() => document.querySelector('#tl').zoomTo(6, 0)); await frames(3); assert.equal(await t.run(() => getComputedStyle(document.querySelector('#tl').$('.seams button span')).display), 'none'); await t.set('#tl', { readonly: true }); await frames(3); assert.equal(await t.run(() => document.querySelector('#tl').$('.seams').children.length), 0);
});
const CUT = '<pro-lane label="A"><pro-clip id="one" label="One" start="2" end="8" source="20" offset="4"></pro-clip><pro-clip id="two" label="Two" start="8" end="14" source="8.2" offset="0.6"></pro-clip></pro-lane>';
test('a cut has a mark that asks for a transition: a press for the usual length, a drag for its own, and no longer than the files go on', async () => {
  await put(line('cuts', CUT)); await frames(); const p = await t.run(() => { const r = document.querySelector('#tl').$('.join').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }), edits_ = async () => (await told('edit')).map((e) => [e.do, e.clips, Number(e.start.toFixed(2)), Number(e.end.toFixed(2))]);
  await t.page.mouse.click(p.x, p.y); eq(await edits_(), [['transition', ['One', 'Two'], 7.5, 8.5]]); await clear(); await t.dragBy(p, 100, 0); eq(await edits_(), [['transition', ['One', 'Two'], 7.4, 8.6]]); await clear(); await t.set('#tl', { time: 7 }); await t.focus('#one'); await t.key('Shift+T'); eq(await edits_(), [['transition', ['One', 'Two'], 7.5, 8.5]]);
  // The length that is pulled is drawn on the lane itself, over both clips.
  await clear(); await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); await t.page.mouse.move(p.x + 60, p.y, { steps: 3 }); const [ghost, body] = await t.run(() => [document.querySelector('#tl').$('.ghost'), document.querySelector('pro-lane').$('.body')].map((el) => { const r = el.getBoundingClientRect(); return [r.top, r.bottom]; })); assert.ok(ghost[0] >= body[0] && ghost[1] <= body[1] && ghost[1] - ghost[0] > 20, `${ghost} in ${body}`); await t.key('Escape'); await t.page.mouse.up(); eq(await told('edit'), []);
  await t.set('#two', { offset: 0 }); await frames(3); assert.equal(await t.run(() => document.querySelector('#tl').$('.join').getAttribute('aria-disabled')), 'true'); await clear(); await t.page.mouse.click(p.x, p.y); eq(await told('edit'), []);
});
test('a right click chooses the clip and says which, where and when, a menu of choices opens on the one that is on, and an open one hears the keys of its lines', async () => {
  await put(`${line()}<pro-menu id="m" opens-on="pro-clip"><pro-item value="a" keys="mod+e">First</pro-item><pro-item value="s" keys="split">Split</pro-item><pro-item type="radio" value="half">Half</pro-item><pro-item type="radio" value="one" on>Normal</pro-item></pro-menu>`);
  const p = await at(14); await t.page.mouse.click(p.x, p.y, { button: 'right' }); await frames(); assert.equal((await clip('Two', 'selected')).selected, true); const [o] = await told('open'); eq([o.clip, o.lane, o.time], ['Two', 'A', 14]); await t.key('Control+e'); let [k] = await told('pick'); eq([k.value, k.clip, k.time], ['a', 'Two', 14]); assert.equal(await t.get('#m', 'open'), false);
  await clear(); await t.focus('#one'); await t.key('Shift+F10'); await frames(); assert.equal(await t.run(() => document.activeElement.value), 'a'); await t.key('s'); [k] = await told('pick'); eq([k.value, k.clip, k.time], ['s', 'One', 30]);
  await t.put('<pro-menu id="n"><pro-button slot="open">Speed</pro-button><pro-item type="radio" value="half">Half</pro-item><pro-item type="radio" value="one" on>Normal</pro-item><pro-item type="radio" value="two">Twice</pro-item></pro-menu>'); await t.focus('#n pro-button'); await t.key('Enter'); await frames(); assert.equal(await t.run(() => document.activeElement.value), 'one'); await t.key('ArrowDown'); assert.equal(await t.run(() => document.activeElement.value), 'two');
});
test('all lanes grow and shrink together, and a lane folds by a double click beside its name, by its button and by a key', async () => {
  await put(line('', '<pro-lane label="A" icon="mic" controls="fold"><pro-clip id="one" label="One" start="2" end="8"></pro-clip></pro-lane><pro-lane label="B" height="96"></pro-lane>')); const high = () => t.run(() => [...document.querySelectorAll('pro-lane')].map((l) => Math.round(l.$('.row').offsetHeight))); eq(await high(), [48, 96]);
  await t.focus('#one'); await t.key('Alt++'); await frames(); eq([await high(), await t.get('#tl', 'laneScale')], [[72, 144], 1.5]); await t.key('Alt+-', 'Alt+-', 'Alt+-', 'Alt+-'); await frames(); eq([await high(), await t.get('#tl', 'laneScale')], [[24, 48], 0.5]); await t.run(() => document.querySelector('#tl').taller(2)); await frames(); eq(await high(), [48, 96]);
  const k = await t.run(() => { const r = document.querySelector('pro-lane').$('.kind').getBoundingClientRect(); return { x: r.x + 4, y: r.y + 4 }; }); await t.page.mouse.dblclick(k.x, k.y); await frames(3); eq([await high(), (await told('fold')).map((e) => [e.lane, e.open])], [[20, 96], [['A', false]]]); await t.click('pro-lane', '.fold'); await frames(3); eq(await high(), [48, 96]); await t.focus('#one'); await t.key('Shift+F'); await frames(3); eq(await high(), [20, 96]); await t.key('Shift+F'); await frames(3);
  const n = await t.run(() => { const r = document.querySelector('pro-lane').$('.name').getBoundingClientRect(); return { x: r.x + 3, y: r.y + 8 }; }); await t.wait(600); await t.page.mouse.dblclick(n.x, n.y); await frames(); eq([await high(), await t.run(() => document.activeElement.shadowRoot?.activeElement?.localName ?? document.activeElement.localName)], [[48, 96], 'input']);
});
test('with wheel="time" a wheel goes along, with ⇧ from lane to lane, and ⌥ zooms about the pointer', async () => {
  await put(line('wheel="time"', Array.from('ABCDEFGHIJ', (c) => `<pro-lane label="${c}"></pro-lane>`).join('')).replace('time="30"', 'time="2"')); const is = () => t.run(() => { const s = document.querySelector('#tl').$('.scroll'); return [s.scrollLeft, s.scrollTop]; }), p = await at(10); await t.page.mouse.move(p.x, p.y); await t.page.mouse.wheel(0, 120); await t.wait(80); eq(await is(), [120, 0]);
  await t.page.keyboard.down('Shift'); await t.page.mouse.wheel(0, 90); await t.wait(80); await t.page.keyboard.up('Shift'); eq(await is(), [120, 90]); const was = await t.run((x) => { const tl = document.querySelector('#tl'); return [tl.zoom, tl.at(x)]; }, p.x); await t.page.keyboard.down('Alt'); await t.page.mouse.wheel(0, -60); await t.wait(80); await t.page.keyboard.up('Alt'); const now = await t.run((x) => { const tl = document.querySelector('#tl'); return [tl.zoom, tl.at(x)]; }, p.x); assert.ok(now[0] > was[0] * 1.3); near(now[1], was[1], 0.06);
});
test('the zoom control says how far, goes on about the playhead, and is off at both ends with why', async () => {
  await put(`<pro-zoom id="z" for="tl"></pro-zoom>${line('', '<pro-lane label="A"></pro-lane>').replace('time="30"', 'time="55"')}`); await frames(3); const says = (sel) => t.run((s) => { const b = document.querySelector('#z').$(s); return [b.textContent, b.getAttribute('aria-disabled'), b.getAttribute('aria-description')]; }, sel), W = (await t.at('#z')).w;
  await t.click('#z', '.now'); await frames(3); eq(await says('.now'), ['1×', 'true', 'All of it is in view']); await t.click('#z', '.more'); await frames(3); eq(await says('.now'), ['1.4×', 'false', null]); near(await t.run(() => { const tl = document.querySelector('#tl'), r = tl.$('.scroll').getBoundingClientRect(); return (tl.x(55) - r.left - tl.view.head) / tl.view.wide; }), 0.9, 0.12);
  await t.run(() => document.querySelector('#tl').zoomTo(1e6, 0)); await frames(3); eq((await says('.more')).slice(1), ['true', 'It goes no further in']); await t.click('#z', '.more'); eq((await told('refused')).map((e) => e.why), ['It goes no further in']); assert.equal((await t.at('#z')).w, W);
  await t.run(() => document.querySelector('#z').shadowRoot.querySelector('.now').focus()); await t.key('ArrowLeft', 'Enter'); await frames(3); assert.ok((await t.get('#tl', 'zoom')) < 720); await t.key('ArrowRight', 'Enter'); await frames(3); assert.equal((await says('.now'))[0], '1×');
  // What a page or the help says about a button that is on is a description, and no reason to refuse.
  await t.click('#z', '.more'); await frames(3); await t.run(() => document.querySelector('#z').$('.now').setAttribute('aria-description', 'Shows all of it')); const before = (await told('refused')).length; await t.click('#z', '.now'); await frames(3); assert.equal((await says('.now'))[0], '1×'); assert.equal((await told('refused')).length, before);
});
test('a zoom by keys brings a playhead that is out of view to the middle', async () => {
  await put(line('', '<pro-lane label="A"><pro-clip id="one" label="One" start="2" end="8"></pro-clip></pro-lane>').replace('time="30"', 'time="55"')); await t.focus('#one'); await t.key('+'); await frames(3); const part = await t.run(() => { const tl = document.querySelector('#tl'), r = tl.$('.scroll').getBoundingClientRect(); return (tl.x(55) - r.left - tl.view.head) / tl.view.wide; }); assert.ok(part > 0.3 && part < 1, `${part}`);
});
// Eight lanes of 40, with the chosen clip far along on the seventh. Whether it is whole is asked at its four corners: each lies in
// the view and nothing lies over it but the bar for scrolling, which WebKit on Linux lays over the edge of the view.
const FAR = (style, tail = '') => put(`<pro-timeline id="tl" length="60" zoom="20" time="0" style="${style}">${[...'ABCDEFGH'].map((n) => `<pro-lane label="${n}" height="40"><pro-clip label="${n}1" start="1" end="5"></pro-clip>${n === 'G' ? '<pro-clip id="far" label="Far" start="30" end="36" selected></pro-clip>' : ''}</pro-lane>`).join('')}</pro-timeline>${tail}`);
const whole = (sel) => t.run((s) => { const c = document.querySelector(s), r = c.getBoundingClientRect(), root = document.querySelector('#tl').shadowRoot, box = root.querySelector('.scroll'), b = box.getBoundingClientRect(); return [[r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3]].every(([x, y]) => x > b.left && x < b.left + box.clientWidth && y > b.top && y < b.top + box.clientHeight && (c.contains(document.elementFromPoint(x, y)) || root.elementFromPoint(x, y) === box)); }, sel);
const place = () => t.run(() => { const { scrollLeft, scrollTop } = document.querySelector('#tl').$('.scroll'); return [scrollLeft, scrollTop].map(Math.round); });
const room = async (width, height) => { await t.run(([w, h]) => { Object.assign(document.querySelector('#tl').style, { width: `${w}px`, height: `${h}px` }); }, [width, height]); await frames(5); };
test('what is chosen is in view when a timeline is first seen and when it gets less room, and the view goes back with the room', async () => {
  await t.page.setViewportSize({ width: 1280, height: 720 }); await FAR('width:500px;height:200px'); await frames(5); assert.equal(await whole('#far'), true, 'when it is first seen');
  await FAR('width:1200px;height:440px'); await frames(5); eq([await whole('#far'), await place()], [true, [0, 0]], 'nothing moves where it is in view');
  for (const [w, h] of [[1200, 200], [500, 440], [420, 160]]) { await room(w, h); assert.equal(await whole('#far'), true, `${w} by ${h}`); await room(1200, 440); eq(await place(), [0, 0], `back from ${w} by ${h}`); }
});
test('nothing scrolls by itself while the timeline is in the hand, nor once a person has scrolled away', async () => {
  await t.page.setViewportSize({ width: 1280, height: 720 });
  for (const [what, from] of [['the playhead', () => ruler(8)], ['the head of a lane', () => t.at('pro-lane[label=B]', '.name')]]) {
    await FAR('width:1200px;height:440px'); await frames(5); await t.dragBy(await from(), 40, 0, { hold: true }); await room(500, 200); eq(await place(), [0, 0], `while ${what} is dragged`); await t.page.mouse.up(); await frames(3); eq(await place(), [0, 0], `and as ${what} is let go`);
  }
  // Away from it on purpose, it stays away, until another one is chosen.
  await FAR('width:500px;height:300px'); await frames(5); const p = await at(33, 'G'); await t.page.mouse.move(p.x, p.y); await t.page.mouse.wheel(-900, 0); await t.page.waitForFunction(() => !document.querySelector('#tl').$('.scroll').scrollLeft); await frames(3); const was = await place(); assert.equal(await whole('#far'), false);
  await room(420, 220); eq(await place(), was, 'with less room'); await room(480, 280); eq(await place(), was, 'with more'); await chose('H1'); await frames(3); eq(await place(), was, 'as another one is chosen'); await t.run(() => { document.querySelector('pro-lane[label=H] pro-clip').id = 'other'; }); await room(420, 220); assert.equal(await whole('#other'), true);
});
test('a veil lies over what is out of play, and presses go through it', async () => {
  await put(line()); await t.run(() => { const tl = document.querySelector('#tl'); tl.veils = [{ start: 0, end: 10 }, { start: 12, end: 20, lane: tl.lanes[0] }]; }); await frames(); const r = await t.run(() => { const tl = document.querySelector('#tl'); return [...tl.$('.veils').children].map((v) => { const b = v.getBoundingClientRect(); return [Math.round(b.x - tl.x(0)), Math.round(b.width), Math.round(b.height)]; }); }); eq(r.map((x) => x.slice(0, 2)), [[0, 200], [240, 160]]); assert.ok(r[0][2] > 200 && r[1][2] <= 48); await t.dragBy(await at(4), 40, 0); near((await clip('One')).start, 4, 0.1);
});
test('keys chosen in several rows go together, by hand and by keys, in one step', async () => {
  const row = (n, a, b) => `<pro-automation slot="under" id="${n}" label="${n}"><pro-keyframe time="${a}" value="50" selected></pro-keyframe><pro-keyframe time="${b}" value="20"></pro-keyframe></pro-automation>`; await put(line('snap="false"', `<pro-lane label="A">${row('r1', 5, 20)}${row('r2', 8, 24)}</pro-lane>`)); await frames(3); const all = () => t.run(() => ['r1', 'r2'].map((n) => document.querySelector(`#${n}`).points.map((k) => [Number(k.time.toFixed(2)), Math.round(k.value)]))), key = await t.at('#r1 pro-keyframe');
  await t.dragBy(key, 40, 0); eq(await all(), [[[7, 50], [20, 20]], [[10, 50], [24, 20]]]); const changes = await told('change'); eq(changes.map((c) => [c.on, c.prop]), [['pro-timeline', 'keys']]); await undo(); eq(await all(), [[[5, 50], [20, 20]], [[8, 50], [24, 20]]]); await redo(); eq((await all())[1][0], [10, 50]);
  await t.run(() => { for (const n of ['r1', 'r2']) document.querySelector(`#${n}`).points[0].selected = true; document.querySelector('#r1').points[0].focus(); }); await clear(); await t.key('Alt+ArrowLeft', 'Alt+ArrowLeft', 'ArrowUp'); await t.wait(600); const now = await all(); near(now[0][0][0], 7 - 20 * F, 0.02); near(now[1][0][0], 10 - 20 * F, 0.02); eq([now[0][0][1], now[1][0][1]], [51, 51]); eq((await told('change')).map((c) => c.prop), ['keys']);
  await t.key('Control+c'); await t.set('#tl', { time: 40 }); await t.key('Control+v'); await frames(); eq((await all()).map((r) => r.map(([s]) => s)), [[6.33, 20, 40], [9.33, 24, 43]]); const box = await t.at('#r1', '.area'), low = await t.at('#r2', '.area'); await t.drag({ x: box.l + 4 * 20, y: box.t + 1 }, { x: box.l + 12 * 20, y: low.t + low.h - 2 }); eq(await t.run(() => ['r1', 'r2'].map((n) => document.querySelector(`#${n}`).chosen.length)), [1, 1]); await t.page.mouse.click(box.l + 15 * 20, low.t + 1); eq(await t.run(() => ['r1', 'r2'].map((n) => document.querySelector(`#${n}`).chosen.length)), [0, 0]);
  await t.run(() => { for (const n of ['r1', 'r2']) document.querySelector(`#${n}`).points[0].selected = true; }); const was = await all(), k2 = await t.at('#r2 pro-keyframe'); await t.dragBy(k2, 60, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await all(), was);
});
const DROP = '<div id="from" style="height:24px"><button data-pro-drag="sound" id="s">Door</button></div>';
const carrying = (more = '') => t.run((m) => window.ui.carry(document.querySelector('#from'), { data: () => ({ kind: 'sound', text: 'Door', length: 4, ...new Function(`return {${m}}`)() }) }), more);
test('what is let go of over a placeholder fills it, and pasted onto it too', async () => {
  await put(`${DROP}${line('accepts="sound"', '<pro-lane label="A"><pro-clip id="one" label="To come" start="2" end="8" is-placeholder></pro-clip></pro-lane>')}`); await carrying(); await t.drag(await t.at('#s'), await at(5), { hold: true }); const g = await t.run(() => { const el = document.querySelector('#tl').$('.ghost'), r = el.getBoundingClientRect(); return [el.className, Math.round(r.width)]; }); assert.ok(g[0].includes('fill')); near(g[1], 120, 2); await t.page.mouse.up(); let [p] = await told('place'); eq([p.clip, p.lane, p.time], ['To come', 'A', 2]);
  assert.equal(await t.run(() => [...document.querySelectorAll('body > [popover]')].filter((n) => n.checkVisibility()).length), 0); await t.focus('#s'); await t.key('Control+c'); await clear(); await t.focus('#one'); await t.key('Control+v'); [p] = await told('place'); assert.equal(p.clip, 'To come'); await clear(); await t.drag(await t.at('#s'), await at(20)); [p] = await told('place'); assert.equal(p.clip, undefined); near(p.time, 20, 0.3);
});
test('what is carried shows its wave, and how far that is read', async () => {
  await put(`${DROP}${line('accepts="sound"', '<pro-lane label="A" color="2"></pro-lane>')}`); await carrying('peaks: { rate: 10, max: Array(40).fill(0.8) }, reading: 0.4'); await t.drag(await t.at('#s'), await at(20), { hold: true }); await t.wait(120); const g = await t.run(() => { const el = document.querySelector('#tl').$('.ghost'), c = el.querySelector('pro-clip'); return [el.classList.contains('real'), c?.reading, Boolean(c?.peaks), Math.round(c?.getBoundingClientRect().width)]; }); eq(g, [true, 0.4, true, 80]); await t.page.mouse.up(); assert.equal(await t.run(() => document.querySelector('#tl').$('.ghosts').children.length), 0);
});
test('a double click on an empty place asks for one there, and on a clip it opens', async () => {
  await put(line()); const p = await at(25, 'B'); await t.page.mouse.dblclick(p.x, p.y); const [e] = await told('edit'); eq([e.do, e.lane, e.time], ['add', 'B', 25]); await clear(); const q = await at(4); await t.page.mouse.dblclick(q.x, q.y); eq(await told('edit'), []); assert.equal((await told('open')).length, 1);
});
test('⇧I and ⇧O go to the ends of the range, and ⇧Delete closes up this once', async () => {
  await put(line('ranges range-start="10" range-end="20"')); await t.focus('#one'); await t.key('Shift+I'); assert.equal(await t.get('#tl', 'time'), 10); await t.key('Shift+O'); eq([await t.get('#tl', 'time'), await t.get('#tl', 'rangeStart'), await t.get('#tl', 'rangeEnd')], [20, 10, 20]); await t.run(() => document.querySelector('#tl').setRange(null, null)); await t.key('Shift+Delete'); let [r] = await told('remove'); eq([r.clips, r.close], [['One'], true]); await clear(); await t.key('Delete'); [r] = await told('remove'); assert.ok(!r.close);
});
test('a timeline that is only read lets a person look, choose and seek, and nothing else', async () => {
  await put(line('readonly end-handle', `${MARKS}<pro-lane label="A" controls="mute"><pro-clip id="one" label="One" start="2" end="8" level-line></pro-clip><pro-clip id="two" label="Two" start="12" end="18"></pro-clip><pro-automation slot="under" id="v" label="Volume"><pro-keyframe time="4" value="50"></pro-keyframe></pro-automation></pro-lane><pro-lane label="B"></pro-lane>`)); const all = () => t.run(() => [...document.querySelectorAll('pro-clip, pro-mark, pro-keyframe')].map((c) => [c.start ?? c.time, c.end ?? c.value])), was = await all();
  await t.dragBy(await at(5), 60, 0); await t.dragBy(await at(2.05), 40, 0); await t.dragBy(await at(5), 0, 60); await t.dragBy(await t.at('#v pro-keyframe'), 40, 0); const h = await t.run(() => { const r = document.querySelector('pro-lane').$('.words').getBoundingClientRect(); return { x: r.x + 6, y: r.y + 8 }; }); await t.dragBy(h, 0, 70); await t.page.mouse.dblclick(h.x, h.y); eq(await all(), was); await t.focus('#one'); await t.key('Delete', 's', 'Alt+ArrowRight', 'Control+d', 'Control+x', 'Shift+M', ']', 'F2'); eq([await all(), await told('edit'), await told('remove'), await told('change'), await told('order')], [was, [], [], [], []]);
  const p = await at(14); await t.page.mouse.click(p.x, p.y); assert.equal((await clip('Two', 'selected')).selected, true); await t.drag(await ruler(20), await ruler(24)); near(await t.get('#tl', 'time'), 24, 0.1); await t.focus('#two'); await t.key('Control+c'); eq((await told('edit')).map((e) => e.do), ['copy']); eq(await t.run(() => ['.end', '.dot', '.level'].map((s) => getComputedStyle(document.querySelector('#one').$(s)).display)), ['none', 'none', 'none']);
});
// All that can be chosen, each at a place where a press meets it alone.
const THINGS = `<pro-mark id="m" slot="marks" time="5" label="Verse"></pro-mark><pro-lane id="l" label="Picture" kind="v" height="80"><pro-clip id="one" label="One" start="2" end="8"></pro-clip><pro-clip id="two" label="Two" start="8" end="18"></pro-clip><pro-transition id="x" label="Dissolve" start="7" end="9"></pro-transition><pro-automation slot="under" id="v" label="Volume"><pro-keyframe id="k" time="14" value="50"></pro-keyframe></pro-automation></pro-lane><pro-lane id="o" label="Sound" kind="s"></pro-lane>`;
const wholeOf = () => t.run(() => [...document.querySelectorAll('pro-clip, pro-mark, pro-keyframe, pro-transition, pro-lane')].map((c) => [c.id, c.start ?? c.time, c.end, c.value, c.label, c.parentElement.id]));
const chosenNow = () => t.run(() => [...document.querySelectorAll('pro-timeline [selected]')].map((e) => e.id)), pressed_ = () => t.run(() => [...document.querySelectorAll('pro-clip, pro-mark, pro-keyframe, pro-transition, pro-lane')].filter((e) => (e.localName === 'pro-lane' ? e.$('.words') : e).hasAttribute('aria-pressed')).length);
const placesOf = async () => ({ one: await at(4, 'Picture', 0.7), m: await t.at('#m'), x: await t.at('#x'), k: await t.at('#k'), l: await t.run(() => { const r = document.querySelector('#l').$('.words').getBoundingClientRect(); return { x: r.x + 8, y: r.y + 8 }; }) });
for (const how of ['a mouse', 'a finger']) test(`what is only read is chosen as anything is, a clip, a mark, a transition, a key and a lane, and stays as it was, with ${how}`, async () => {
  const send = how === 'a finger' && await finger(), tap = async (p) => { if (send) { await send('Start', p); await send('End'); await t.wait(340); } else { await t.page.mouse.click(p.x, p.y); await t.wait(20); } };
  await put(line('readonly', THINGS)); await frames(4); const was = await wholeOf(), at_ = await placesOf();
  for (const [id, p] of Object.entries(at_)) { await t.run(() => { for (const e of document.querySelectorAll('pro-timeline [selected]')) e.selected = false; }); await tap(p); eq(await chosenNow(), [id], `${id} by a press`); if (!send) { await t.dragBy(p, 50, 0); await frames(2); } }
  if (!send) { await t.run(() => { for (const e of document.querySelectorAll('pro-timeline [selected]')) e.selected = false; }); for (const id of ['one', 'm', 'k', 'l']) { await t.focus(`#${id}`); await t.key(id === 'k' ? 'Space' : 'Enter'); assert.ok((await chosenNow()).includes(id), `${id} by a key`); } await t.focus('#k'); await t.key('Delete', 'ArrowUp', 'Alt+ArrowRight', 'Enter'); await t.page.mouse.dblclick(at_.k.x, at_.k.y); }
  eq(await wholeOf(), was); eq([await told('change'), await told('edit'), await told('remove'), await told('order')], [[], [], [], []]); eq(t.errors, []);
});
for (const how of ['a mouse', 'a finger']) test(`a timeline with chooses="false" has nothing that is chosen: a press seeks where the clip is, with ${how}`, async () => {
  const send = how === 'a finger' && await finger(), tap = async (p) => { if (send) { await send('Start', p); await send('End'); await t.wait(340); } else await t.page.mouse.click(p.x, p.y); await frames(2); };
  for (const more of ['readonly', '']) {
    await t.wait(520); await put(line(`${more} chooses="false" empty-press="seek" snap="false" gaps`, THINGS)); await frames(4); const was = await wholeOf(), at_ = await placesOf(); await clear(); assert.equal(await pressed_(), 0);
    for (const [id, p] of Object.entries(at_)) { await t.set('#tl', { time: 25 }); await tap(p); eq(await chosenNow(), [], `${more} ${id}`); const now = await t.get('#tl', 'time'); if (id === 'l' || (id === 'k' && !more)) assert.equal(now, 25); else near(now, id === 'm' ? 5 : await t.run((x) => document.querySelector('#tl').at(x), p.x), 0.05); }
    assert.equal((await told('mark')).length, 1);
    if (!send) {
      // A box, the menu, and the keys that choose.
      await t.drag({ x: at_.one.x + 380, y: at_.one.y + 70 }, { x: at_.one.x - 20, y: at_.one.y }); eq(await chosenNow(), []); await t.page.mouse.click(at_.one.x, at_.one.y, { button: 'right' });
      for (const id of ['one', 'm', 'k', 'l']) { await t.focus(`#${id}`); await t.key('Space', 'Control+a', ...(id === 'k' && !more ? [] : ['Enter'])); eq(await chosenNow(), [], `${more} ${id} by keys`); } await t.key('i'); assert.equal(await t.get('#tl', 'rangeStart'), null);
      // It is opened, and where it is not only read it is still moved and trimmed.
      await clear(); await t.page.mouse.dblclick(at_.one.x, at_.one.y); assert.equal((await told('open')).length, 1);
      if (!more) { await t.set('#tl', { time: 25 }); await t.wait(520); await t.dragBy(at_.one, 45, 0); near((await clip('One', 'start')).start, 2 + 45 / 20, 0.05); await t.dragBy(await t.at('#m'), 40, 0); near(await t.get('#m', 'time'), 5 + 40 / 20, 0.05); eq(await chosenNow(), []); }
    }
    if (more) eq(await wholeOf(), was); eq(await told('choose'), []); eq(await t.run(() => { const q = (s) => document.querySelector(s), tl = q('#tl'); return [[q('#one'), q('#l')], [q('#m')], [q('#l')], [q('#l').$('.lane-head'), q('#l')], [q('#k'), q('#v'), q('#l')]].flatMap((path) => [false, true].flatMap((finger) => (tl.hintsFor([...path, tl], finger) ?? []).filter((s) => /choos|chosen|one more|only this one|box/i.test(s.join(' '))).map((s) => s.join(': ')))); }), []);
  }
  // An app can still say itself what is chosen, and turn it on again.
  await t.run(() => document.querySelector('#tl').choose(document.querySelector('#two'))); eq(await chosenNow(), ['two']); await t.set('#tl', { chooses: true }); await frames(3); assert.equal(await pressed_(), 7); await tap(await at(5, 'Picture', 0.7)); eq(await chosenNow(), ['one']); eq(t.errors, []);
});
for (const how of ['a mouse', 'a finger']) test(`with chooses="false" a press on the line of a level chooses nothing either, and one that pulls it sets the level, with ${how}`, async () => {
  const send = how === 'a finger' && await finger(), tap = async (p) => { if (send) { await send('Start', p); await send('End'); await t.wait(340); } else await t.page.mouse.click(p.x, p.y); await frames(2); };
  for (const more of ['', 'its lane is locked', 'readonly']) for (const chooses of [false, true]) {
    await t.wait(520); await put(line(`chooses="${chooses}" empty-press="seek" snap="false"`, `<pro-lane label="A" height="80" ${more ? 'locked' : ''}><pro-clip id="one" label="One" start="2" end="20" level-line gain="0"></pro-clip></pro-lane>`)); await frames(4);
    const l = await t.at('#one', '.level'), p = { x: (await at(12)).x, y: l.y }; assert.ok(l.h > 4); if (more === 'readonly') { await t.run(() => { document.querySelector('#tl').readonly = true; document.querySelector('pro-lane').locked = false; }); await frames(3); }
    await tap(p); eq([await chosenNow(), (await told('choose')).length, await told('change')], chooses ? [['one'], 1, []] : [[], 0, []], `${more} ${chooses}`); near(await t.get('#tl', 'time'), chooses ? 30 : 12, 0.05); if (send) continue;
    // The dot of a fade, which is there under a mouse, is no other place. Where a fade can be pulled and clips can be chosen, a press on it alone does nothing.
    await t.wait(520); await t.run(() => { document.querySelector('#one').selected = false; document.querySelector('#tl').time = 30; }); await clear(); const d = more === 'readonly' ? { ...(await at(2.8)), y: (await at(3, 'A', 0)).y + 12 } : await dot('fade-in'); await t.page.mouse.click(d.x, d.y); await frames(2); eq([await chosenNow(), await told('change')], [chooses && more ? ['one'] : [], []], `${more} ${chooses} a fade`); near(await t.get('#tl', 'time'), chooses ? 30 : await t.run((x) => document.querySelector('#tl').at(x), d.x), 0.05);
    if (chooses) continue; await t.wait(520); await clear(); await t.dragBy(p, 0, 20); eq([await chosenNow(), (await told('choose')).length, (await t.get('#one', 'gain')) < -1], [[], 0, !more], more);
  }
  eq(t.errors, []);
});
test('what is chosen is let go of as chooses is switched off, which is told once, and what an app chooses after that stays', async () => {
  const put_ = async () => { await put(line('', THINGS)); await frames(4); await t.run(() => { for (const id of ['one', 'm', 'x', 'k', 'l']) document.getElementById(id).selected = true; }); await frames(3); await clear(); eq((await chosenNow()).sort(), ['k', 'l', 'm', 'one', 'x']); };
  for (const off of [(tl) => { tl.chooses = false; }, (tl) => tl.setAttribute('chooses', 'false')]) {
    await put_(); eq(await t.page.evaluate((f) => { (0, eval)(`(${f})`)(document.querySelector('#tl')); return [...document.querySelectorAll('pro-timeline [selected]')].length; }, String(off)), 0); await frames(3); assert.equal(await pressed_(), 0);
    const all = await told('choose'); eq(all.filter((e) => e.on === 'pro-timeline').map((e) => [e.value, e.values, e.clips, e.lanes]), [[null, [], [], []]]); eq(all.filter((e) => e.on === 'pro-automation').map((e) => e.values), [[]]); assert.equal(await t.get('#tl', 'chooses'), false);
    // Said again it lets go of nothing, and once on, a press chooses as before.
    await clear(); await t.run(() => { const tl = document.querySelector('#tl'); tl.choose(document.querySelector('#two')); tl.chooses = false; tl.readonly = true; }); await frames(3); eq(await chosenNow(), ['two']); await t.run(() => { document.querySelector('#m').selected = true; }); await frames(3); eq((await chosenNow()).sort(), ['m', 'two']);
    await t.run(() => { document.querySelector('#m').selected = false; }); await t.set('#tl', { chooses: true, readonly: false }); await frames(3); const p = await at(6, 'Picture', 0.7); await t.page.mouse.click(p.x, p.y); eq(await chosenNow(), ['one']);
  }
  // In the markup an app says both, and nothing is let go of.
  await put(line('chooses="false"', THINGS.replace('id="two"', 'id="two" selected'))); await frames(4); eq([await chosenNow(), await told('choose')], [['two'], []]);
  // With nothing chosen there is nothing to tell.
  await put(line('', THINGS)); await frames(4); await t.set('#tl', { chooses: false }); await frames(3); eq(await told('choose'), []); eq(t.errors, []);
});
test('in a timeline that is only read a lane is still muted, heard alone and hidden, and not locked or set to record, nor is a take turned', async () => {
  const KEYS_ = ['mute', 'solo', 'eye', 'record', 'lock'], HEARD = '<pro-lane id="l" label="Voice" height="60" controls="mute solo eye record lock"><pro-clip id="one" label="One" start="2" end="14" takes="3" chosen-take="1"></pro-clip></pro-lane>', state_ = () => t.run(() => { const l = document.querySelector('#l'); return [l.muted, l.solo, !l.shown, l.armed, l.locked, document.querySelector('#one').chosenTake]; }), press = async (part, host = '#l') => { const p = await t.at(host, part); await t.page.mouse.click(p.x, p.y); await frames(2); };
  await t.page.setViewportSize({ width: 900, height: 700 });
  for (const more of ['readonly', '']) {
    await put(line(more && 'readonly head="240"' || 'head="240"', HEARD)); await frames(4); eq(await t.run((all) => all.map((k) => document.querySelector('#l').$(`[data-k=${k}]`).disabled), KEYS_), [false, false, false, Boolean(more), Boolean(more)]);
    for (const k of KEYS_) await press(`[data-k=${k}]`); eq((await state_()).slice(0, 5), more ? [true, true, true, false, false] : [true, true, true, true, true]); eq((await told('change')).map((e) => Object.keys(e.to)[0]), more ? ['muted', 'solo', 'shown'] : ['muted', 'solo', 'shown', 'armed', 'locked']);
    // By keys the arrows go past what is off, and a take turns by neither.
    if (more) { await t.focus('#l'); await t.key(...Array(8).fill('ArrowRight')); assert.equal(await t.run(() => document.querySelector('#l').shadowRoot.activeElement?.dataset.k ?? document.querySelector('#l').shadowRoot.activeElement?.className), 'eye'); }
    await clear(); if (!more) await press('[data-k=lock]'); await clear(); await press('.takes', '#one'); await t.focus('#one'); await t.key('Alt+BracketRight'); eq([(await state_())[5], (await told('take')).length], more ? [1, 0] : [3, 2]); assert.equal((await t.run(() => document.querySelector('#one').$('.takes').getAttribute('aria-label'))).endsWith(', next'), !more);
  }
  // What has no room in the head is in its menu, and off there too.
  await put(line('readonly head="110"', HEARD.replace(' height="60"', ' height="32"'))); await frames(4); await press('.more'); const lines_ = await t.run(() => [...document.querySelector('#l').shadowRoot.querySelectorAll('[role=menu] button')].map((b) => [b.textContent, b.ariaDisabled === 'true'])); eq(lines_.filter(([k]) => /Record|Lock/.test(k)).map(([, off]) => off), [true, true]); assert.ok(lines_.some(([, off]) => !off)); await clear(); await press(`[role=menu] button:nth-of-type(${lines_.findIndex(([k]) => /Lock/.test(k)) + 1})`); eq([(await state_())[4], await told('change')], [false, []]);
  // A line of automation is used or left out as it was, by its button and in its menu, and one can still go from key to key.
  for (const tall of [80, 32]) {
    await put(line('readonly', `<pro-lane id="l" label="Voice"><pro-automation id="v" slot="under" label="Pan" height="${tall}" min="0" max="1"><pro-keyframe time="2" value=".5"></pro-keyframe></pro-automation></pro-lane>`)); await frames(4); await press(tall > 40 ? '.eye' : '.more', '#v'); if (tall < 40) { eq(await t.run(() => [...document.querySelector('#v').shadowRoot.querySelectorAll('[role=menu] button')].map((b) => [b.textContent, b.ariaDisabled === 'true'])), [['Previous key', false], ['Next key', true], ['Use it', true]]); await press('[role=menu] button:nth-of-type(3)', '#v'); }
    eq([await t.get('#v', 'on'), await told('change')], [true, []]);
  }
  // Switched while it is on the page, they go off and on with it.
  await put(line('readonly', HEARD)); await frames(4);
  const off_ = () => t.run(() => document.querySelector('#l').$('[data-k=lock]').disabled); await t.set('#tl', { readonly: false }); await frames(3); assert.equal(await off_(), false); await t.set('#tl', { readonly: true }); await frames(3); assert.equal(await off_(), true); eq(t.errors, []);
});
test('key-step sets how far an arrow goes, and a ruler that is not sought on is no slider', async () => {
  await put(`${line('key-step="2"')}<pro-ruler id="r" time="4" length="20" seeks="false"></pro-ruler>`); await t.run(() => document.querySelector('#tl').$('.ruler [role=slider], [role=slider].ruler, .flag')?.focus?.()); await t.set('#tl', { time: 10 }); await t.run(() => { const tl = document.querySelector('#tl'); [...tl.shadowRoot.querySelectorAll('[role=slider]')].find((s) => /playhead/i.test(s.getAttribute('aria-label')))?.focus(); }); await t.key('ArrowRight'); near(await t.get('#tl', 'time'), 12, 1e-6); await t.key('Shift+ArrowRight'); near(await t.get('#tl', 'time'), 12.2, 0.02);
  const is = await t.run(() => { const w = document.querySelector('#r').$('.way'); return [w.getAttribute('role'), w.getAttribute('tabindex'), document.querySelector('#r').$('.flag').hidden]; }); eq(is, [null, null, false]); await t.click('#r'); eq([(await told('seek')).filter((e) => e.on === 'pro-ruler'), await t.get('#r', 'time')], [[], 4]);
});
test('the app says a time in its own words, on the ruler, in the corner and beside the hand', async () => {
  await put(`${line()}<pro-ruler id="r" zoom="20" length="40"></pro-ruler><pro-time id="p" for="tl"></pro-time><pro-time id="q" value="3"></pro-time>`); await t.run(() => { const feet = (s) => `${Math.round(s * 1.5)} <ft>`; feet.steps = [2, 4, 10, 20]; for (const id of ['tl', 'r', 'q']) document.querySelector(`#${id}`).format = feet; }); await frames(4);
  const s = await t.run(() => { const $ = (i) => document.querySelector(i), words = (el, sel) => [...el.shadowRoot.querySelectorAll(sel)].map((x) => x.textContent); return { corner: $('#tl').$('.t').textContent, line: words($('#tl'), '.tick span'), ruler: words($('#r'), '.ticks span'), time: $('#p').$('.t').textContent, own: $('#q').$('.t').textContent, said: $('#r').$('.way').getAttribute('aria-valuetext') }; }); assert.equal(s.corner, '45 <ft>'); assert.equal(s.time.trim(), '45 <ft>'); assert.equal(s.own.trim(), '5 <ft>'); assert.ok(s.line.length > 2 && s.line.every((x) => /^\d+ <ft>$/.test(x)), s.line.join()); assert.ok(s.ruler.every((x) => /^\d+ <ft>$/.test(x)) && s.ruler.length > 2, s.ruler.join());
});
test('a timeline with nothing on it says what to do, and the pointer goes through all but its buttons', async () => {
  await put(line('', '<pro-lane label="A"></pro-lane><span slot="empty">Drop a film here</span><button slot="empty" id="b">Record</button>')); const seen = () => t.run(() => document.querySelector('#b').checkVisibility() && document.querySelector('#b').getBoundingClientRect().height > 0); await frames(3); assert.equal(await seen(), true); await t.run(() => document.querySelector('#b').addEventListener('click', () => document.querySelector('pro-lane').append(Object.assign(document.createElement('pro-clip'), { label: 'New', start: 1, end: 9 })))); const s = await t.at('span[slot=empty]'); await t.page.mouse.dblclick(s.x, s.y); assert.equal(await t.run(([x, y]) => document.elementFromPoint(x, y).slot, [s.x, s.y]), ''); await t.click('#b'); await frames(3); assert.equal(await seen(), false);
  await t.set('#tl', { start: 5, time: 5 }); await frames(3); const begin = () => t.run(() => { const b = document.querySelector('#tl').$('.begin'); return b.hidden ? null : Math.round(b.getBoundingClientRect().x - document.querySelector('#tl').x(5)); }); assert.equal(await begin(), null); await t.set('#tl', { time: 7 }); await frames(3); near(await begin(), 0, 1);
});
test('the hint line says what a press does on the part under the pointer, and what a held key changes', async () => {
  await put(`${line('gaps')}<pro-hints id="h"></pro-hints>`); const says = () => t.run(() => document.querySelector('#h').$('.in').textContent), over = async (p) => { await t.page.mouse.move(p.x, p.y); await frames(3); return says(); }; assert.match(await over(await at(5)), /^Drag Moves it/); assert.match(await over(await at(7.9)), /^Drag Trims it/); assert.match(await over(await at(20, 'B')), /Draws a box/); assert.match(await over(await ruler(20)), /playhead/); await over(await at(7.9)); await t.page.keyboard.down('Alt'); await frames(); assert.equal(await says(), 'Alt drag Trims only this clip'); await t.page.keyboard.up('Alt'); await frames(); assert.match(await says(), /^Drag Trims it/);
});
test('play held and pushed goes as fast as it is pushed, springs back, and says no while it records', async () => {
  await put('<div style="padding-left:120px"><pro-transport id="p" parts="play stop record speed" push></pro-transport></div>'); await t.run(() => document.addEventListener('transport', ({ detail: d }) => { const p = document.querySelector('#p'); if (d.do === 'play') p.playing = true; if (/pause|stop/.test(d.do)) p.playing = false; if (d.do === 'speed') p.speed = d.to; })); const b = await t.at('#p', '[data-part=play]'), is = async () => [await t.get('#p', 'playing'), await t.get('#p', 'speed')];
  await t.page.mouse.click(b.x, b.y); eq(await is(), [true, 1]); await t.dragBy(b, 80, 0, { hold: true }); eq(await is(), [true, 3]); assert.ok(await t.run(() => { const s = getComputedStyle(document.querySelector('#p').$('[data-part=play]'), '::after'); return s.content !== 'none' && parseFloat(s.width) > 8; })); await t.page.mouse.move(b.x - 80, b.y); await frames(); assert.ok((await t.get('#p', 'speed')) < -2); await t.page.mouse.up(); eq(await is(), [true, 1]); await t.dragBy(b, 60, 0, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await is(), [true, 1]);
  await t.page.mouse.move(b.x, b.y); await t.page.mouse.down(); await t.wait(260); assert.ok(await t.run(() => document.querySelector('#p').$('[data-part=play]').hasAttribute('data-push'))); await t.page.mouse.up(); await frames(); eq(await is(), [false, 1]); await t.dragBy(b, 40, 0); eq(await is(), [false, 1]); await t.run(() => document.querySelector('#p').$('[data-part=play]').focus()); await t.page.keyboard.down('Alt'); await held('ArrowRight', 2); await t.page.keyboard.up('Alt'); eq([await is(), (await told('transport')).filter((e) => e.do === 'speed').slice(-3).map((e) => e.to)], [[false, 1], [1.1, 1.5, 1]]);
  await t.set('#p', { recordState: 'on', recorded: 2, playing: true }); await clear(); await t.dragBy(b, 60, 0); eq([await told('transport'), (await told('refused')).length], [[], 1]);
});
test('a finger pulls a transition from a cut, closes a gap, asks for one at two taps, and pushes play', async () => {
  const send = await finger(), drawn = (sel, i) => t.run(([s, k]) => { const r = document.querySelector(s).$(k).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, [sel, i]), tap = async (p) => { await send('Start', p); await t.wait(20); await send('End'); await t.wait(60); }, slide = async (p, dx) => { await send('Start', p); for (let i = 1; i <= 6; i += 1) await send('Move', { x: p.x + (i * dx) / 6, y: p.y }); await t.wait(30); };
  await put(line('cuts gaps="always"', CUT.replace('</pro-lane>', '<pro-clip label="Three" start="22" end="30"></pro-clip></pro-lane><pro-lane label="B"></pro-lane>'))); await frames(4);
  await slide(await drawn('#tl', '.join'), 100); await send('End'); await t.wait(40); await tap(await drawn('#tl', '.hole button')); const p = await at(20, 'B'); await tap(p); await tap(p);
  eq((await told('edit')).map((e) => [e.do, Number(e.start.toFixed(1)), Number(e.end.toFixed(1))]), [['transition', 7.4, 8.6], ['close', 14, 22], ['add', 20, 20]]);
  await put('<pro-transport id="p" parts="play speed" push></pro-transport>'); await clear(); await slide(await drawn('#p', '[data-part=play]'), 110); const far = (await told('transport')).filter((e) => e.do === 'speed').at(-1); await send('End'); await t.wait(40); eq([far.to, (await told('transport')).slice(-2).map((e) => [e.do, e.to ?? ''])], [3, [['speed', 1], ['pause', '']]]);
});

// ——— What is told while a hand goes, and what Escape puts back

const AUTO = '<pro-automation slot="under" id="auto" label="Level" min="0" max="100"><pro-keyframe time="5" value="20" ease="smooth"></pro-keyframe><pro-keyframe time="15" value="80"></pro-keyframe><pro-keyframe time="25" value="40"></pro-keyframe></pro-automation>';
const ALL = `<pro-timeline id="tl" style="height:420px;width:860px" length="34" zoom="20" time="30" end-handle loop loop-start="22" loop-end="28" snap="false"><pro-mark id="m" slot="marks" time="10" label="M"></pro-mark><pro-lane id="a" label="A" kind="v" controls="mute eye" height="96"><pro-clip id="one" label="One" start="2" end="12" fade-in="2" level-line gain="0" selected></pro-clip>${AUTO}</pro-lane><pro-lane label="B" kind="v"></pro-lane></pro-timeline>`;
const order = () => t.run(() => window.told.map((e) => e.type).filter((k) => !/choose|seek|zoom|follow/.test(k)));
const inPart = (sel, part) => t.run(([s, p]) => { const r = document.querySelector(s).$(p).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, [sel, part]);
const state = () => t.run(() => { const l = document.querySelector('#tl'), c = document.querySelector('#one'); return JSON.stringify([c.start, c.end, c.fadeIn, c.gain, document.querySelector('#m').time, l.looped, l.length, l.head, document.querySelector('#a').height, document.querySelector('#auto').list]); });
const point = (time, value) => t.run(([s, v]) => { const a = document.querySelector('#auto'), r = a.$('.area').getBoundingClientRect(); return { x: document.querySelector('#tl').x(s), y: r.y + (1 - v / 100) * r.height }; }, [time, value]);
test('everything a hand moves says each step of it, and Escape says that it is back as it was', async () => {
  const parts = { clip: () => at(7, 'A', 0.7), end: () => at(11.8, 'A', 0.7), fade: () => inPart('#one', '.dot.fade-in'), level: () => inPart('#one', '.level'), mark: () => t.at('#m'), loop: () => inPart('#tl', '.brace'), 'loop end': () => inPart('#tl', '.brace .end.b'), 'end of the piece': () => inPart('#tl', '.last'), 'width of the heads': () => inPart('#tl', '.edge'), 'height of a lane': () => inPart('#a', '.size'), curve: () => point(10, 50), key: () => point(15, 80) };
  for (const [name, where] of Object.entries(parts)) {
    await put(ALL); await frames(3); const was = await state(), p = await where(); await clear();
    await t.dragBy(p, 24, 24, { hold: true }); assert.notEqual(await state(), was, `${name} went`); const said = (await order()).filter((k) => k === 'input').length; assert.ok(said > 2, `${name} is told as it goes: ${said}`);
    await clear(); await t.key('Escape'); assert.equal(await state(), was, `${name} is back`); eq(await order(), ['input', 'release'], name); await t.page.mouse.up(); eq(await told('change'), [], name);
  }
});
test('what is painted, the arms of a curve and the frame round several keys say it too when they are put back', async () => {
  for (const [name, ready, where] of [['painting', { tool: 'paint' }, () => point(8, 50)], ['an arm', {}, () => inPart('#auto', '.arm')], ['the frame', {}, () => inPart('#auto', '.frame .b')]]) {
    await put(ALL); await t.set('#tl', ready); await t.run((n) => { const k = document.querySelector('#auto').points; k[0].selected = n !== 'painting'; k[1].selected = n === 'the frame'; document.querySelector('#auto').stir(); }, name); await frames(3); const was = await state(), p = await where(); await clear();
    await t.dragBy(p, 30, 12, { hold: true }); assert.notEqual(await state(), was, `${name} went`); assert.equal((await order())[0], 'grab', `${name} is taken before anything of it is told`); await clear(); await t.key('Escape'); assert.equal(await state(), was, name); eq(await order(), ['input', 'release'], name); await t.page.mouse.up();
  }
});
test('Escape puts the playhead back where it was, to the last part of a frame, and says so', async () => {
  await put(line()); await t.set('#tl', { time: 2.345678 }); const back = async (a, b) => { await clear(); await t.drag(a, b, { hold: true }); assert.ok(Math.abs(await t.get('#tl', 'time') - 2.345678) > 3); await t.key('Escape'); await t.page.mouse.up(); assert.equal(await t.get('#tl', 'time'), 2.345678); eq((await told('seek')).at(-1).time, 2.345678); };
  await back(await ruler(10), await ruler(20)); await back(await at(2.345678, 'B'), await at(12, 'B'));
});
test('a press and a key say what they did before the change, as a hand does, and a run of keys is one', async () => {
  const how = async (name, act, want = ['input', 'change']) => { await put(ALL); await frames(3); await clear(); await act(); await t.wait(560); eq((await order()).filter((k) => /input|change/.test(k)), want, name); };
  const press = (sel, part) => async () => { const p = await inPart(sel, part); await t.page.mouse.click(p.x, p.y); }, on = (sel, part, ...keys) => async () => { await t.run(([s, p]) => document.querySelector(s).$(p).focus(), [sel, part]); await t.key(...keys); };
  await how('mute', press('#a', '[data-k=mute]')); await how('eye', press('#a', '[data-k=eye]')); await how('the eye of a line', press('#auto', '.eye')); await how('a key more', press('#auto', '.add'));
  await how('the loop, on or off', on('#tl', '.brace', 'Enter')); await how('the end of the loop', on('#tl', '.brace .end.b', 'ArrowRight', 'ArrowRight'), ['input', 'input', 'change']); await how('the end of the piece', on('#tl', '.last', 'ArrowRight', 'ArrowRight'), ['input', 'input', 'change']); await how('the heads', on('#tl', '.edge', 'ArrowRight', 'ArrowRight'), ['input', 'input', 'change']);
  await how('the height', on('#a', '.size', 'ArrowDown', 'ArrowDown'), ['input', 'input', 'change']); await how('all heights', async () => { await t.focus('#one'); await t.key('Alt++', 'Alt++'); }, ['input', 'input', 'change']); await how('the number of a line', on('#auto', '.now', 'ArrowUp', 'ArrowUp', 'ArrowUp'), ['input', 'input', 'input', 'change']);
});
test('what a run of keys did to the number of a line, or to the height of all lanes, goes back in one step', async () => {
  await put(ALL); await frames(3); await t.set('#tl', { time: 5 }); await t.run(() => document.querySelector('#auto').$('.now').focus()); await clear(); await t.key('ArrowUp', 'ArrowUp', 'ArrowUp'); await t.wait(560); near(await t.run(() => document.querySelector('#auto').list[0].value), 23, 1e-6); await t.run(() => document.querySelector('#auto').restore(window.raw.change.from)); near(await t.run(() => document.querySelector('#auto').list[0].value), 20, 1e-6);
  await t.focus('#one'); await t.key('Alt++'); await t.wait(560); assert.equal(await t.get('#tl', 'laneScale'), 1.5); await undo(); assert.equal(await t.get('#tl', 'laneScale'), 1);
});

// ——— What a finger takes hold of, and what it leaves to the page

// How wide and high a part is to a hand: from this place on, as far as a press goes to it.
const reach = (id, part, dx = 0, dy = 0) => t.run(([s, p, x0, y0]) => {
  const el = document.querySelector(s), of = p ? el.shadowRoot.querySelector(p) : el, r = of.getBoundingClientRect(), x = r.x + r.width / 2 + x0, y = r.y + r.height / 2 + y0;
  const on = (a, b) => { let n = document.elementFromPoint(a, b); while (n?.shadowRoot && n !== of) { const next = n.shadowRoot.elementFromPoint(a, b); if (!next || next === n) break; n = next; } return n === of || of.contains(n); };
  const far = (dx_, dy_) => { let k = 0; while (k < 200 && on(x + dx_ * k, y + dy_ * k)) k += 1; return k; };
  return on(x, y) ? { w: far(1, 0) + far(-1, 0) - 1, h: far(0, 1) + far(0, -1) - 1 } : { w: 0, h: 0 };
}, [id, part, dx, dy]);
const pull = async (send, a, dx, dy, still = 0) => { await send('Start', a); await t.wait(still); for (let i = 1; i <= 10; i += 1) { await send('Move', { x: a.x + dx * i / 10, y: a.y + dy * i / 10 }); await t.wait(12); } await send('End'); await t.wait(120); };
test('a swipe that begins on the overview scrolls the page, and one along it the timeline', async () => {
  const send = await finger(); await put(`${over('zoom="40"')}<div style="height:2000px"></div>`); await frames(4); const o = await t.at('#ov'), was = await view(); await pull(send, { x: o.l + 450, y: o.y }, 0, -120); assert.ok(await t.run(() => scrollY) > 60); eq(await view(), was);
  await t.run(() => scrollTo(0, 0)); await pull(send, await winAt(), 60, 0); assert.ok((await view()).from > was.from + 3); const z = await t.get('#tl', 'zoom'); await pull(send, await winAt('.end.b'), 80, 0); assert.ok(await t.get('#tl', 'zoom') < z);
});
test('an end of the overview’s window can be taken where the row ends too, and the middle always moves it', async () => {
  const G = 44; await finger(); await put(over('zoom="40"')); await frames(4);
  for (const from of [0, 20, 60]) { await t.run((f) => document.querySelector('#tl').scrollFrom(f), from); await frames(4); const all = [await reach('#ov', '.end.a'), await reach('#ov', '.win'), await reach('#ov', '.end.b')].map((r) => r.w); assert.ok(all.every((w) => w >= G - 1), `${from}: ${all}`); }
  await t.set('#tl', { length: 10800 }); await t.run(() => document.querySelector('#tl').scrollFrom(5000)); await frames(4); assert.ok((await reach('#ov', '.win')).w >= G - 1); assert.ok((await reach('#ov', '.end.b')).w >= G - 1);
});
test('the ends of the overview’s window stand at its edges and touch it, however thin it is, and are taken where they stand', async () => {
  for (const open of [() => t.page.setViewportSize({ width: 900, height: 700 }), finger]) {
    await open(); await put(over('length="600" zoom="40"')); await frames(4);
    for (const wide of [30, 38, 60, 200]) for (const from of [0, 200, 600]) {
      await t.run(([w, f]) => { const tl = document.querySelector('#tl'); tl.zoomTo(tl.view.wide / w, f * tl.view.wide / w); }, [wide, from]); await frames(4);
      const { box, a, b, on } = await t.run(() => {
        const o = document.querySelector('#ov'), at = (s) => o.$(s).getBoundingClientRect(), bar = (s) => { const r = at(s), c = getComputedStyle(o.$(s), '::after'); return { l: r.left + parseFloat(c.left), r: r.left + parseFloat(c.left) + parseFloat(c.width), y: r.y + r.height / 2 }; };
        const a_ = bar('.end.a'), b_ = bar('.end.b'), x = at('.box'), of = (p) => o.shadowRoot.elementFromPoint((p.l + p.r) / 2, p.y)?.className; return { box: { l: x.left, r: x.right }, a: a_, b: b_, on: [of(a_), of(b_)] };
      });
      const said_ = `${wide} at ${from}: ${JSON.stringify([box, a, b])}`; assert.ok(a.l <= box.l + 1 && a.r >= box.l - 0.5, said_); assert.ok(b.r >= box.r - 1 && b.l <= box.r + 0.5, said_); assert.ok(a.r <= b.l + 0.5, said_); eq(on, ['end a', 'end b'], said_);
    }
  }
});
test('Escape on an overview that seeks, and on a ruler beside a timeline, puts the playhead back to where it was', async () => {
  await put(`${over('zoom="40"', 'seeks')}<pro-ruler id="r" for="tl" style="width:860px"></pro-ruler>`); await frames(3);
  for (const id of ['#ov', '#r']) { await t.set('#tl', { time: 2.345678 }); await clear(); const o = await t.at(id); await t.drag({ x: o.l + 200, y: o.y }, { x: o.l + 300, y: o.y }, { hold: true }); assert.notEqual(await t.get('#tl', 'time'), 2.345678); await t.key('Escape'); await t.page.mouse.up(); assert.equal(await t.get('#tl', 'time'), 2.345678, id); eq((await told('seek')).at(-1).time, 2.345678); }
});
const TOP = (more = '') => put(line(`loop loop-start="4" loop-end="12" end-handle ${more}`, '<pro-mark id="m" slot="marks" time="15" label="M"></pro-mark><pro-mark id="s" slot="marks" time="20" end="25" label="Span"></pro-mark><pro-mark id="pin" slot="marks" time="19" look="pin" number="1"></pro-mark><pro-lane label="A"></pro-lane>').replace('length="60"', 'length="30"').replace('time="30"', 'time="28"'));
for (const [name, G, open] of [['a mouse', 24, async () => { await t.page.setViewportSize({ width: 900, height: 700 }); }], ['a finger', 44, finger]]) test(`what stands in the ruler is ${G} high and wide for ${name}`, async () => {
  if (G === 44) await open(); const small = [], see = async (id, part, { w = G, h = G, dx = 0, dy = 0 } = {}) => { const r = await reach(id, part, dx, dy); if (r.w < w - 0.5 || r.h < h - 0.5) small.push([part ?? id, r.w, r.h]); };
  for (const more of ['', 'ranges range-start="14" range-end="24"', 'range-start="14" range-end="24"']) {
    await TOP(more); await frames(4); await see('#tl', '.brace'); await see('#tl', '.brace .end.a'); await see('#tl', '.brace .end.b'); await see('#tl', '.last', { h: 24 }); await see('#tl', '.edge', { w: G - 1 });
    if (more) { await t.run(() => { for (const m of document.querySelectorAll('pro-mark')) m.remove(); }); await frames(3); for (const p of ['.chosen .end.a', '.chosen .end.b']) await see('#tl', p); } else { await see('#m'); await see('#s', '.end.b'); await see('#pin', null, { w: G - 6 }); }
  }
  eq(small, []);
  // From the very beginning on, and as short as one second, the middle still moves it.
  await TOP(); await t.set('#tl', { loopStart: 0, loopEnd: 6 }); await frames(4); await see('#tl', '.brace .end.a', { dx: G / 4, w: G * 0.7 }); await t.set('#tl', { loopStart: 4, loopEnd: 5 }); await frames(3); const p = await t.at('#tl', '.brace'); await t.dragBy({ x: p.x, y: p.y }, 60, 0); near(await t.get('#tl', 'loopStart'), 7, 0.2); near(await t.get('#tl', 'loopEnd'), 8, 0.2); eq(small, []);
});
for (const [name, G, open] of [['a mouse', 24, () => t.page.setViewportSize({ width: 900, height: 700 })], ['a finger', 44, finger]]) test(`what stands at the very beginning and at the very end of the ruler is ${G} high and wide for ${name}, all at once`, async () => {
  // The flag of the end stands in the lower corner of the end of a range.
  await open(); const all = async (parts) => { const small = []; for (const p of parts) { const r = await reach('#tl', p, 0, p === '.chosen .end.b' ? -G / 5 : 0); if (r.w < G - 0.5 || r.h < G - 0.5) small.push([p, r.w, r.h]); } return small; };
  const PIECE = (more) => put(line(`end-handle ${more}`, '<pro-lane label="A"></pro-lane>').replace('length="60"', 'length="30"'));
  for (const more of ['loop loop-start="0" loop-end="30"', 'range-start="0" range-end="30"', 'ranges loop loop-start="0" loop-end="30" range-start="0" range-end="30"']) {
    await PIECE(more); await frames(4); eq(await all(['.brace', '.chosen'].filter((p) => more.includes(p === '.brace' ? 'loop' : 'range')).flatMap((p) => [`${p} .end.a`, `${p} .end.b`]).concat('.last', '.edge')), [], more);
    await t.run(() => document.querySelector('#tl').fit()); await frames(3); eq(await all(['.last']), [], `${more}, all of it in view`);
  }
  // The flag of the end is what it moves by, and the end of the loop beside it moves the loop.
  await PIECE('loop loop-start="0" loop-end="30"'); await frames(4); const e = await t.at('#tl', '.last'); await t.dragBy({ x: e.x - 3, y: e.b - 4 }, -100, 0); near(await t.get('#tl', 'length'), 25, 0.2); await t.set('#tl', { length: 30 }); await frames(3);
  await t.dragBy(await t.at('#tl', '.brace .end.b'), -100, 0); near(await t.get('#tl', 'loopEnd'), 25, 0.2); assert.equal(await t.get('#tl', 'length'), 30);
  // A short loop in the middle is moved over a grip, or over all of it, and its ends stand beside that.
  for (const long of [4, 2, 1]) { await put(line(`loop loop-start="10" loop-end="${10 + long}"`)); await frames(4); eq(await all(['.brace .end.a', '.brace .end.b']), [], `${long} s`); const m = await reach('#tl', '.brace'); assert.ok(m.h >= G - 0.5); }
});
for (const [name, G, open] of [['a mouse', 24, () => t.page.setViewportSize({ width: 900, height: 700 })], ['a finger', 44, finger]]) test(`words in the corner leave the handle of the heads ${G} wide for ${name}, and a button there is whole`, async () => {
  await open(); const width = async (corner) => { await put(line('', `${corner}<pro-lane label="A"></pro-lane>`)); await t.run(() => { document.querySelector('[slot=corner]').style.marginRight = '-4px'; }); await frames(4); const c = await t.at('[slot=corner]'), e = await t.at('#tl', '.edge'); return (await reach('#tl', '.edge', 0, c.y - e.y)).w; };
  assert.ok(await width('<span slot="corner">Depth</span>') >= G - 1); assert.ok(await width('<b slot="corner"><i>Depth</i></b>') >= G - 1);
  for (const what of ['<button slot="corner">Go</button>', '<span slot="corner"><pro-button>Go</pro-button></span>', '<label slot="corner"><input type="checkbox" style="width:40px"></label>']) { await width(what); const b = await t.at('[slot=corner]'); assert.ok(await t.run(([x, y]) => document.elementFromPoint(x, y).closest('[slot=corner]'), [b.r - 3, b.y]), what); }
});
for (const [name, G, open] of [['a mouse', 24, () => t.page.setViewportSize({ width: 900, height: 700 })], ['a finger', 44, finger]]) test(`the ends of a transition, the dots of the takes and what closes a gap are ${G} by ${G} for ${name}`, async () => {
  await open(); const small = async (id, part, dx = 0, dy = 0) => { const r = await reach(id, part, dx, dy); return r.w < G - 0.5 || r.h < G - 0.5 ? [id, part, r.w, r.h] : null; };
  await put(line('', '<pro-lane label="A" height="80"><pro-clip label="One" start="2" end="10"></pro-clip><pro-clip label="Two" start="10" end="18"></pro-clip><pro-transition id="t" start="9.5" end="10.5" label="Dissolve"></pro-transition></pro-lane><pro-lane label="B" height="80"><pro-clip id="k" label="Kick" start="2" end="18" takes="3" level-line></pro-clip></pro-lane>')); await frames(4);
  eq([await small('#t', '.end.a'), await small('#t', '.end.b'), await small('#k', '.takes')].filter(Boolean), []);
  await put(line('gaps="always"', '<pro-lane label="A" height="80"><pro-clip label="One" start="0" end="6"></pro-clip><pro-clip label="Two" start="14" end="18"></pro-clip></pro-lane>')); await frames(4); assert.equal(await small('#tl', '.hole button'), null);
  await put(line('', '<pro-lane label="B" height="80"><pro-clip id="k" label="Kick" start="2" end="18" takes="3" level-line></pro-clip></pro-lane>')); await frames(4);
  // The whole of it turns to the next take, and beside it the clip is chosen.
  const p = await t.at('#k', '.takes'); await t.page.mouse.click(p.x, p.t + G - 3); assert.equal(await t.get('#k', 'chosenTake'), 2); await t.page.mouse.click(p.x + 60, p.t + G - 3); assert.equal(await t.get('#k', 'chosenTake'), 2);
});
for (const [name, open] of [['a mouse', () => t.page.setViewportSize({ width: 900, height: 700 })], ['a finger', finger]]) test(`the band of a loop has two solid ends, and between them only its name, for ${name}`, async () => {
  await open();
  for (const [a, b] of [[4, 12], [0, 6], [2, 30]]) {
    await put(line(`loop loop-start="${a}" loop-end="${b}"`)); await frames(4); const r = await t.at('#tl', '.brace'), shot = (await t.page.screenshot({ clip: { x: Math.round(r.l) + 1, y: Math.floor(r.y), width: Math.round(r.w) - 2, height: 1 } })).toString('base64');
    // Every place in the middle of the band that has not its colour: an end with a stroke in it, at each side, and between them nothing but its name.
    const { at, ends } = await t.run(async (png) => { const i = new Image(); i.src = `data:image/png;base64,${png}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = 1; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, 1).data, of = (n) => [...d.subarray(n * 4, n * 4 + 3)].join(), most = of(Math.round(c.width * 0.75)); return { at: [...Array(c.width).keys()].filter((n) => of(n) !== most), ends: [2, c.width - 3].map((n) => of(n)) }; }, shot);
    const [end, name] = await t.run(() => { const r = document.querySelector('#tl').$('.brace').getBoundingClientRect(), n = document.querySelector('#tl').$('.brace .name span').getBoundingClientRect(); return [parseFloat(getComputedStyle(document.querySelector('#tl').$('.brace'), '::after').backgroundSize.split(',').at(-1)), n.width ? n.right - r.left : 0]; });
    assert.ok([1, end - 3, r.w - end + 1, r.w - 4].every((x) => at.includes(Math.round(x))), `${a} to ${b}: ${at}`); assert.equal(ends[0], ends[1]); eq(at.filter((x) => x > Math.max(end, name) && x < r.w - end - 2), [], `${a} to ${b}`);
  }
  await t.set('#tl', { readonly: true }); await frames(2); assert.equal(await t.run(() => getComputedStyle(document.querySelector('#tl').shadowRoot.querySelector('.brace'), '::after').display), 'none', 'where nobody moves it there are none');
});
test('a mark that is scrolled away goes under the corner, and is not taken there', async () => {
  await t.page.setViewportSize({ width: 900, height: 700 }); await put(line('', '<pro-mark id="m" slot="marks" time="10" label="Second chorus"></pro-mark><pro-lane label="A"></pro-lane>')); await frames(4);
  await t.run(() => { const tl = document.querySelector('#tl'), m = document.querySelector('#m').getBoundingClientRect(), c = tl.shadowRoot.querySelector('.now').getBoundingClientRect(); tl.shadowRoot.querySelector('.scroll').scrollLeft += m.left - c.right + 30; }); await frames(4);
  eq(await t.run(() => { const m = document.querySelector('#m').getBoundingClientRect(), c = document.querySelector('#tl').shadowRoot.querySelector('.now').getBoundingClientRect(), y = m.top + m.height / 2, on = (x) => document.elementFromPoint(x, y).id; return [Math.round(m.left - c.right), on(m.left + 15), on(c.right + 10)]; }), [-30, 'tl', 'm']);
});
test('the box of the value beside a line of automation has the corners of every other box, for a finger too', async () => {
  const corner = () => t.run(() => { const root = document.querySelector('pro-automation').shadowRoot, i = root.appendChild(Object.assign(document.createElement('i'), { style: 'border-radius: var(--pro-radius)' })), s = getComputedStyle(root.querySelector('input.now')), [across, down = across] = s.borderTopLeftRadius.split(' ').map(parseFloat); return [across - parseFloat(s.borderLeftWidth), down - parseFloat(s.borderTopWidth), parseFloat(getComputedStyle(i).borderTopLeftRadius)]; });
  for (const open of [() => t.page.setViewportSize({ width: 900, height: 700 }), finger]) { await open(); await put(line('', '<pro-lane label="A"><pro-automation slot="under" label="Volume" default="0"><pro-keyframe time="1" value="4"></pro-keyframe></pro-automation></pro-lane>')); await frames(4); const [across, down, is_] = await corner(); eq([across, down], [is_, is_]); }
});
test('what an empty timeline says is read from its first line, also where it has little room', async () => {
  await finger(); await t.put('<pro-timeline id="tl" style="width:320px;height:150px" length="40"><pro-lane label="A"></pro-lane><span id="w" slot="empty">Drop a film here, or start with one of these.</span><pro-button slot="empty">Record</pro-button><pro-button slot="empty">Choose a file</pro-button></pro-timeline>'); await frames(4);
  assert.ok(await t.run(() => document.querySelector('#w').getBoundingClientRect().top >= document.querySelector('#tl').shadowRoot.querySelector('.top').getBoundingClientRect().bottom));
});
test('the buttons of an empty timeline are whole in any height, and its words where they have room', async () => {
  const EMPTY = (w, h, more = '') => `<pro-timeline id="tl" style="width:${w}px;height:${h}px" length="40"><pro-lane label="A"></pro-lane><span id="w" slot="empty">Drop a film here, or start with one of these.</span><pro-button id="a" slot="empty" icon="record">Record</pro-button><pro-button id="b" slot="empty">Choose a file</pro-button>${more}</pro-timeline>`;
  const is_ = () => t.run(() => {
    const tl = document.querySelector('#tl'), r = tl.getBoundingClientRect(), foot = tl.shadowRoot.querySelector('.foot'), box = { left: r.left + tl.shadowRoot.querySelector('.now').offsetWidth, right: r.right, top: tl.shadowRoot.querySelector('.top').getBoundingClientRect().bottom, bottom: r.bottom - foot.offsetHeight }, within = (id) => { const q = document.querySelector(id).getBoundingClientRect(); return q.left >= box.left - 1 && q.right <= box.right + 1 && q.top >= box.top - 1 && q.bottom <= box.bottom + 1; };
    const [w, a, b] = ['#w', '#a', '#b'].map((id) => document.querySelector(id).getBoundingClientRect()), over = (p, q) => p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1; return { a: within('#a'), b: within('#b'), words: w.width > 2 && within('#w'), over: over(w, a) || over(w, b) || over(a, b), row: Math.abs(w.top + w.height / 2 - a.top - a.height / 2) < 2, tall: a.height };
  });
  for (const [size, w, heights] of [['finger', 351, [230, 190, 170, 150, 130, 110, 90]], ['finger', 700, [190, 130, 110, 90]], ['mouse', 351, [230, 150, 110, 90, 70]], ['mouse', 900, [150, 90, 70]]]) {
    if (size === 'finger') await finger(); else await t.open(); await t.page.setViewportSize({ width: Math.max(w, 390), height: 700 });
    for (const h of heights) { await t.put(EMPTY(w, h)); await t.wait(60); const now = await is_(), at = `${size} ${w} by ${h}: ${JSON.stringify(now)}`; assert.ok(now.a && now.b, at); assert.ok(!now.over || !now.words, at); assert.ok(now.tall >= (size === 'finger' ? 40 : 24), at); assert.equal(now.words, size === 'finger' ? w > 400 || h > 120 : w > 400 || h > 80, at); if (w > 400 && h <= 90) assert.ok(now.row || h > 80, at); }
  }
  // It is looked at again as the room changes, and above a line at its foot.
  await t.put(EMPTY(351, 90)); await t.wait(60); assert.equal((await is_()).words, true); await t.run(() => { document.querySelector('#tl').style.height = '66px'; }); await t.wait(80); assert.equal((await is_()).words, false); await t.run(() => { document.querySelector('#tl').style.height = '200px'; }); await t.wait(80); assert.equal((await is_()).words, true);
  await t.put(EMPTY(351, 110, '<span slot="foot">Saved</span>')); await t.wait(80); const low = await is_(); assert.ok(low.a && low.b, JSON.stringify(low));
  // Where not even the buttons fit they begin at the first one, and are swept.
  await finger(); await t.put(EMPTY(300, 110)); await t.wait(80); assert.equal((await is_()).a, true); await t.run(() => document.querySelector('#b').scrollIntoView({ inline: 'nearest' })); await t.wait(40); assert.equal((await is_()).b, true); assert.equal(await t.run(() => document.querySelector('#w').checkVisibility()), true);
});
test('no flag stands on a number of the ruler, and no mark', async () => {
  await t.page.setViewportSize({ width: 900, height: 700 }); await put(`${line('start="0" end-handle', '<pro-mark slot="marks" time="10" label="Chorus"></pro-mark><pro-lane label="A"></pro-lane>').replace('time="30"', 'time="11"').replace('length="60"', 'length="31"')}<pro-ruler id="r" time="11" zoom="20" length="40" style="width:700px"></pro-ruler><pro-ruler id="d" down time="11" zoom="20" length="40" style="height:200px"></pro-ruler>`); await frames(4);
  const bad = () => t.run(() => ['#tl', '#r', '#d'].flatMap((id) => { const el = document.querySelector(id), all = [...el.shadowRoot.querySelectorAll('.flag, .from, .last')].filter((f) => !f.hidden).map((f) => { const r = f.getBoundingClientRect(); return f.matches('.last') ? { left: r.left + r.width / 2 - 10, right: r.left + r.width / 2, top: r.bottom - 14, bottom: r.bottom } : r; }).concat([...el.querySelectorAll('pro-mark')].map((m) => m.getBoundingClientRect())); return [...el.shadowRoot.querySelectorAll('.ticks span')].filter((n) => getComputedStyle(n).visibility !== 'hidden').filter((n) => { const r = n.getBoundingClientRect(); return all.some((f) => f.left < r.right - 3 && f.right > r.left + 3 && f.top < r.bottom - 2 && f.bottom > r.top + 2); }).map((n) => `${id} ${n.textContent}`); }));
  const seen = () => t.run(() => [...document.querySelector('#tl').shadowRoot.querySelectorAll('.tick span')].filter((n) => getComputedStyle(n).visibility !== 'hidden').map((n) => n.textContent)); eq(await bad(), []); assert.ok(!(await seen()).includes('00:10')); assert.ok(!(await seen()).includes('00:00'));
  for (const time of [4.8, 5, 15.2, 20, 30.5]) { await t.run((s) => { for (const el of document.querySelectorAll('#tl, #r, #d')) el.time = s; }, time); await frames(2); eq(await bad(), [], String(time)); } assert.ok((await seen()).includes('00:10'));
});
const SHORT = (px, more = '') => put(line('snap="false"', `<pro-lane label="A"><pro-clip id="c" label="C" start="4" end="${4 + px / 20}" selected ${more}></pro-clip></pro-lane><pro-lane label="B"></pro-lane>`));
test('a chosen clip of any width is moved by a finger in its middle, and what stands on it has a finger’s room or is not there', async () => {
  const send = await finger();
  for (const px of [40, 60, 100, 180, 260]) {
    await SHORT(px); await frames(4); const p = await t.at('#c'); await pull(send, { x: p.x, y: p.y }, 60, 0); const c = await t.run(() => { const e = document.querySelector('#c'); return [e.start, e.end - e.start, e.fadeIn, e.fadeOut]; }); near(c[0], 4 + (60 - 8) / 20, 0.45); eq(c.slice(1).map((v) => Math.round(v * 100) / 100), [px / 20, 0, 0], `${px}`);
    await SHORT(px); await frames(4); const dots = await t.run(() => document.querySelector('#c').shadowRoot.querySelectorAll('.dot').length); assert.equal(dots, px > 176 ? 2 : 0); if (dots) for (const side of ['.fade-in', '.fade-out']) { const r = await reach('#c', side); assert.ok(r.w >= 43 && r.h >= 43, `${px} ${side} ${r.w} ${r.h}`); }
  }
});
test('on the line of a level a finger goes up and down with it, along with the clip, and anywhere once it lay still', async () => {
  const send = await finger(), is = () => t.run(() => { const c = document.querySelector('#c'); return [c.start, c.gain, c.lane.label]; }), S2 = () => SHORT(260, 'level-line gain="0"'); await S2(); await frames(4); const p = await t.at('#c', '.level'), h = (await reach('#c', '.level')).h; assert.ok(h >= 34, `${h}`);
  await pull(send, p, 0, 24); let now = await is(); assert.ok(now[1] < -4, String(now)); eq([now[0], now[2]], [4, 'A']); await S2(); await frames(4); await pull(send, p, 60, 0); now = await is(); assert.ok(now[0] > 6); eq(now.slice(1), [0, 'A']);
  await S2(); await frames(4); await pull(send, p, 0, 70, 480); now = await is(); eq(now.slice(1), [0, 'B']);
});
test('Tab stops at one clip and at its handles, however many are chosen', async () => {
  await t.page.setViewportSize({ width: 900, height: 700 }); await put(line('', '<pro-lane label="A"><pro-clip id="a" label="1" start="2" end="8" level-line selected></pro-clip><pro-clip id="b" label="2" start="9" end="15" level-line selected></pro-clip></pro-lane>')); await frames(4);
  const stops = () => t.run(() => [...document.querySelectorAll('pro-clip')].map((c) => [c.tabIndex, ...[...c.shadowRoot.querySelectorAll('.dot, .level')].map((e) => e.tabIndex)])); await t.focus('#a'); eq(await stops(), [[0, 0, 0, 0], [-1, -1, -1, -1]]); await t.focus('#b'); eq(await stops(), [[-1, -1, -1, -1], [0, 0, 0, 0]]);
});
test('the ring of a clip lies inside it', async () => {
  await put(line()); await frames(3); await t.focus('#one'); await t.key('ArrowRight', 'ArrowLeft'); const ring = await t.run(() => ['', '::after'].map((p) => { const s = getComputedStyle(document.querySelector('#one'), p || null); return s.outlineStyle === 'none' ? null : parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth); })); eq(ring, [null, 0]);
});
test('a short transition can be taken by its ends, and the ends of a crossfade are as wide as those of a clip', async () => {
  await finger(); await put(line('zoom="40"', '<pro-lane label="A" height="70"><pro-clip label="One" start="2" end="6"></pro-clip><pro-clip label="Two" start="6" end="10"></pro-clip><pro-transition id="x" label="Dissolve" start="5.9" end="6.1" selected></pro-transition><pro-clip label="Three" start="9.4" end="14"></pro-clip></pro-lane>')); await frames(4);
  for (const part of ['.a', '.b']) { const r = await reach('#x', part); assert.ok(r.w >= 28 && r.h >= 43, `${part} ${r.w} ${r.h}`); } const w = await t.run(() => [...document.querySelector('pro-lane').shadowRoot.querySelectorAll('.cross .end')].map((e) => parseFloat(getComputedStyle(e, '::before').width))); assert.ok(w.every((x) => x >= 22), String(w));
});
const HEADS = '<pro-timeline id="tl" style="height:560px;width:420px" length="60" zoom="20" time="26"><pro-lane id="a" label="Camera" controls="mute solo eye" selected></pro-lane><pro-lane id="b" label="Voice over, take two" icon="mic" controls="mute solo record eye lock"></pro-lane><pro-lane id="c" label="Bass" controls="mute solo"></pro-lane><pro-lane id="d" label="Low" height="28" controls="mute solo eye"></pro-lane><pro-lane id="e" label="Group" kind="group" controls="mute solo"><pro-lane id="f" label="Inside" controls="mute"></pro-lane></pro-lane></pro-timeline>';
for (const [name, G, open] of [['a mouse', 24, () => t.page.setViewportSize({ width: 900, height: 700 })], ['a finger', 44, finger]]) test(`the buttons in the head of a lane are ${G} wide and high for ${name}, and what has no room is in a menu`, async () => {
  await open(); await put(HEADS); await frames(4); const small = [];
  for (const id of 'abcdef') for (const [i, seen] of (await t.run((s) => [...document.querySelector(s).shadowRoot.querySelectorAll('.keys button')].map((b) => b.offsetWidth > 0), `#${id}`)).entries()) if (seen) { const r = await reach(`#${id}`, `.keys button:nth-of-type(${i + 1})`); if (r.w < G - 1 || r.h < Math.min(G, id === 'd' ? 38 : id === 'e' ? 40 : 99) - 1) small.push([id, i, r.w, r.h]); }
  eq(small, []); const cut = await t.run(() => [...document.querySelectorAll('pro-lane')].filter((l) => { const n = l.shadowRoot.querySelector('.name'); return l.id !== 'b' && n.scrollWidth > n.clientWidth; }).map((l) => l.id)); eq(cut, []);
});
test('on a phone, where the heads of the lanes are narrow, each lane still says its name, low or high and with a sign or without', async () => {
  await t.open({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); const LANES = [['Camera', 'icon="video"'], ['Voice', 'icon="mic" height="28"'], ['Music', ''], ['Titles', 'icon="text" height="90"'], ['Sound of the hall', 'icon="mic"']];
  for (const head of [80, 88]) {
    await put(`<pro-timeline id="tl" head="${head}" style="height:420px" length="60" zoom="10">${LANES.map(([name, more]) => `<pro-lane label="${name}" controls="mute solo eye" ${more}></pro-lane>`).join('')}</pro-timeline>`); await frames(4);
    const all = await t.reads('pro-lane'); eq(all.slice(0, 4).map((r) => r.text), LANES.slice(0, 4).map(([name]) => name), `${head} wide`); assert.match(all[4].text, /^S.*…/, `${head} wide`); assert.ok(all.every((r) => r.least >= 4.5), JSON.stringify(all));
  }
});
test('what the head of a lane has no room for is a press further, by a finger and by keys, and says when it is on', async () => {
  await finger(); await put(HEADS); await frames(4); const tap = async (part) => { const p = await t.at('#b', part); await t.page.touchscreen.tap(p.x, p.y); await frames(2); }, more = () => t.run(() => { const b = document.querySelector('#b').shadowRoot.querySelector('.more'); return [b.getAttribute('aria-label'), b.matches('.is')]; });
  eq(await more(), ['More of Voice over, take two', false]); await tap('.more'); const lines = () => t.run(() => [...document.querySelector('#b').shadowRoot.querySelectorAll('.float button')].map((b) => [b.textContent, b.ariaChecked, b.offsetHeight >= 44])); eq(await lines(), [['Record here', 'false', true], ['Hide', 'false', true], ['Lock', 'false', true]]);
  await clear(); await tap('.float button:nth-child(3)'); assert.equal(await t.get('#b', 'locked'), true); eq((await told('change')).map((e) => [e.on, e.to.locked]), [['pro-lane', true]]); await frames(3); eq(await more(), ['More of Voice over, take two, Lock is on', true]); eq(await told('choose'), []);
  // By keys: along the buttons to the last one, in, and down to a line.
  await t.focus('#b'); await t.key('ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter', 'ArrowDown', 'Enter'); await frames(3); assert.equal(await t.get('#b', 'shown'), false); assert.equal(await t.run(() => document.querySelector('#b').shadowRoot.activeElement?.className), 'more is');
});
test('the edge under a lane is taken by a finger on the lane that is chosen, and by no other', async () => {
  const send = await finger(); await put(HEADS); await frames(4); const r = await reach('#a', '.size'); assert.ok(r.w >= 43 && r.h >= 43, JSON.stringify(r)); assert.equal((await reach('#c', '.size')).h, 0);
  await clear(); await pull(send, await t.at('#a', '.size'), 0, 67); near(await t.get('#a', 'height'), 92, 6); assert.equal((await told('change')).length, 1);
  const c = await t.at('#c', '.row'); await pull(send, { x: 20, y: c.t + c.h - 3 }, 0, -80); assert.equal(await t.get('#c', 'height'), null);
});
const UNDER = '<pro-timeline id="tl" style="height:560px;width:420px" length="60" zoom="20" time="6"><pro-lane id="l" label="Voice"><pro-automation id="a" slot="under" label="Volume" min="-60" max="6"><pro-keyframe time="2" value="-12"></pro-keyframe><pro-keyframe time="6" value="-20"></pro-keyframe></pro-automation><pro-automation id="b" slot="under" label="Pan" modes="off read touch latch" write="read"></pro-automation><pro-automation id="c" slot="under" label="Low" height="32"></pro-automation></pro-lane></pro-timeline><pro-automation id="d" show-head label="Alone" length="10"></pro-automation>';
for (const [name, G, open] of [['a mouse', 24, () => t.page.setViewportSize({ width: 900, height: 700 })], ['a finger', 44, finger]]) test(`what stands in the head of a line of automation is ${G} wide and high for ${name}`, async () => {
  await open(); await put(UNDER); await frames(4); const small = [];
  for (const id of 'abcd') for (const [i, seen] of (await t.run((s) => [...document.querySelector(s).shadowRoot.querySelectorAll('.lane-head :is(button, input, select)')].map((b, n) => { b.dataset.n = n; return b.offsetWidth > 0; }), `#${id}`)).entries()) if (seen) { const r = await reach(`#${id}`, `[data-n="${i}"]`); if (r.w < G - 1 || r.h < G - 2) small.push([id, i, r.w, r.h]); }
  eq(small, []);
  // What is typed in has 16 px under a finger, or Safari would zoom the page into it.
  const type = await t.run(async () => { const out = []; for (const [id, s] of [['a', '.now'], ['b', '.mode']]) { const el = document.getElementById(id).shadowRoot.querySelector(s); el.focus(); out.push(parseFloat(getComputedStyle(el).fontSize)); } return out; }); assert.ok(type.every((x) => x >= (G > 30 ? 16 : 11)), String(type));
});
test('what the head of a line of automation has no room for is in a menu: the keys beside, whether it is used, and its mode', async () => {
  await finger(); await put(UNDER); await frames(4); const tap = async (id, part) => { const p = await t.at(id, part); await t.page.touchscreen.tap(p.x, p.y); await frames(3); }, lines = (id) => t.run((s) => [...document.querySelector(s).shadowRoot.querySelectorAll('[role=menu] button')].map((b) => `${b.textContent}${b.ariaChecked === 'true' ? ' is on' : ''}${b.ariaDisabled === 'true' ? ' is off' : ''}`), id);
  await tap('#a', '.more'); eq(await lines('#a'), ['Previous key', 'Next key is off']); await tap('#a', '[role=menu] button'); assert.equal(await t.get('#tl', 'time'), 2);
  await t.set('#b', { height: 32 }); await frames(4); await clear(); await tap('#b', '.more'); eq(await lines('#b'), ['Previous key is off', 'Next key is off', 'Off', 'Read is on', 'Touch', 'Latch']); await tap('#b', '[role=menu] button:nth-child(5)'); assert.equal(await t.get('#b', 'write'), 'touch'); eq((await told('change')).map((e) => [e.from, e.to]), [[{ write: 'read' }, { write: 'touch' }]]);
  await tap('#c', '.more'); eq(await lines('#c'), ['Previous key is off', 'Next key is off', 'Use it is on']); await tap('#c', '[role=menu] button:nth-child(3)'); assert.equal(await t.get('#c', 'on'), false);
});
test('a transport in a bar under a divider keeps all of its height for a finger, and the divider is still moved beside it', async () => {
  const send = await finger(); await put('<div><pro-split id="s" style="height:400px" down size="200" unit="px"><div slot="a"></div><div slot="b"><pro-bar><pro-transport slot="start" id="tr" parts="start play stop time" time="3"></pro-transport></pro-bar></div></pro-split></div>'); await frames(4);
  const small = []; for (const p of ['[data-part=start]', '[data-part=play]', '[data-part=stop]', 'pro-time']) { const r = await reach('#tr', p); if (r.w < 43 || r.h < (p === 'pro-time' ? 39 : 43)) small.push([p, r.w, r.h]); } eq(small, []);
  const l = await t.at('#s', '.line'), was = await t.get('#s', 'size'); await pull(send, { x: 500, y: l.y + 8 }, 0, 60); assert.ok(await t.get('#s', 'size') > was + 40);
  // The field for a time has 16 px too, small as the time itself is.
  await t.run(() => { const time = document.querySelector('#tr').shadowRoot.querySelector('pro-time'); time.shadowRoot.querySelector('.box').focus(); }); await t.key('Enter'); await frames(2); assert.ok(await t.run(() => parseFloat(getComputedStyle(document.querySelector('#tr').shadowRoot.querySelector('pro-time').shadowRoot.querySelector('input')).fontSize)) >= 16);
});
test('a swipe up on a timeline or on cells whose rows all fit is the page’s, and where they do not fit it stays inside', async () => {
  const send = await finger(), lanes = (n) => Array.from({ length: n }, (_, i) => `<pro-lane label="${i}"></pro-lane>`).join(''), cells = (n) => `<pro-cells id="c" names="${Array.from({ length: n }, (_, i) => `R${i}`).join()}" style="width:400px;height:300px"></pro-cells>`, row = async (part) => { const p = await t.at('#x > *', part); return { x: p.l + 300, y: p.t + 60 }; };
  for (const [html, part, page] of [[line('', lanes(2)), '.scroll', true], [line('', lanes(12)), '.scroll', false], [cells(4), '.scroll', true], [cells(20), '.scroll', false]]) {
    await put(`<div id="x">${html}</div><div style="height:2000px"></div>`); await frames(4); await t.run((s) => { scrollTo(0, 0); const b = document.querySelector('#x > *').shadowRoot.querySelector(s); b.scrollTop = 1e6; }, part); await frames(3);
    await pull(send, await row(part), 0, -50); await t.wait(200); const y = await t.run(() => scrollY); assert.ok(page ? y > 25 : y < 2, `${html.slice(0, 20)} ${page} ${y}`);
  }
});
test('a note that is put on by Enter or pasted is told as it comes, before the change', async () => {
  await t.page.setViewportSize({ width: 900, height: 700 }); await put('<pro-cells id="c" mode="notes" length="8" low="55" high="72" style="width:600px;height:320px"></pro-cells>'); await t.run(() => document.querySelector('#c').shadowRoot.querySelector('.field').focus()); const kinds = () => t.run(() => window.told.filter((e) => /input|change/.test(e.type)).map((e) => e.type));
  await clear(); await t.key('Enter'); eq(await kinds(), ['input', 'change']); await t.key('Control+c'); await clear(); await t.key('Control+v'); eq(await kinds(), ['input', 'change']); await clear(); await t.key('Control+d'); eq(await kinds(), ['input', 'change']); assert.equal((await t.get('#c', 'notes')).length, 3);
});
test('a swipe that begins on a line of automation is the page’s, and held still first it pulls a key out of it', async () => {
  const send = await finger(); await put(`${UNDER}<div style="height:2000px"></div>`); await frames(4); const keys = () => t.run(() => document.querySelector('#d').list.length), p = await t.at('#d', '.area'); await t.set('#d', { list: [{ time: 1, value: 50 }, { time: 9, value: 50 }] }); await frames(3);
  await pull(send, { x: p.x, y: p.y }, 0, -120); assert.equal(await keys(), 2); const y = await t.run(() => scrollY); assert.ok(y > 60, `${y}`);
  await pull(send, { x: p.x, y: p.y - y }, 0, -20, 480); assert.equal(await keys(), 3); assert.equal(await t.run(() => scrollY), y);
});
test('a press in what opens over a line of automation is no press on the line', async () => {
  await t.page.setViewportSize({ width: 900, height: 700 }); await put(UNDER); await frames(4); const keys = () => t.run(() => ['a', 'b', 'c'].map((id) => document.getElementById(id).list.length));
  await t.click('#c', '.more'); await frames(2); await clear(); const p = await t.at('#c', '[role=menu] button:nth-child(2)'); await t.page.mouse.dblclick(p.x, p.y); await t.drag({ x: p.x, y: p.y }, { x: p.x + 40, y: p.y + 20 }); await frames(2); eq(await keys(), [2, 0, 0]);
  await t.click('#c', '[role=menu] button:nth-child(3)'); assert.equal(await t.get('#c', 'on'), false); eq((await told('change')).length, 1);
  await t.run(() => { const k = document.querySelector('#a pro-keyframe'); k.tabIndex = 0; k.focus(); }); await t.key('Enter'); await frames(2); await t.double('#a', '.float .v'); await frames(2); eq(await keys(), [2, 0, 0]);
});
test('where the kind of the lanes changes the line is stronger, also past the end of the lane', async () => {
  await t.put('<pro-timeline end="4" style="height:200px"><pro-lane label="V" kind="video"></pro-lane><pro-lane label="A" kind="audio"></pro-lane></pro-timeline>');
  eq(await t.run(() => [...document.querySelectorAll('pro-lane')].map((l) => ['', '::after'].map((part) => getComputedStyle(l.shadowRoot.querySelector('.row'), part).boxShadow !== 'none'))), [[false, false], [true, true]]);
});
