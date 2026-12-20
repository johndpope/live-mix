// What a close look at every element of the picture part found, each held by what is drawn or told.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, clean = () => eq(t.errors, []);
const as = (scheme, scale = 1) => t.run(([s, n]) => { document.documentElement.dataset.proScheme = s; document.documentElement.style.setProperty('--pro-scale', n); }, [scheme, scale]);
const sharp = (scheme = 'graphite', more = {}) => t.open({ deviceScaleFactor: 2, ...more }).then(() => as(scheme));

// The stage.
const STAGE = (inner = '', how = '', style = 'width:640px;height:416px') => `<pro-stage id="s" size="1920x1080" ${how} style="${style}">${inner}</pro-stage>`;
const seen = (sel, part) => t.run(([s, p]) => { const el = document.querySelector(s).shadowRoot.querySelector(p); return Boolean(el) && el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0; }, [sel, part]);
test('no line of the frames that say where a title is safe goes through their names', async () => {
  await t.put(STAGE('', 'safe="title action"', 'width:420px;height:270px'));
  const [shapes, names] = await t.run(() => ['.shape', '.shape span'].map((q) => [...document.querySelector('#s').shadowRoot.querySelectorAll(q)].map((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })));
  for (const [l, top, r, b] of names) for (const [x1, y1, x2, y2] of shapes) assert.ok([x1, x2].every((x) => x <= l || x >= r) && [y1, y2].every((y) => y <= top || y >= b), `${[x1, y1, x2, y2]} is clear of ${[l, top, r, b]}`);
  clean();
});
test('while a box is drawn round several, what it takes has a line and no handles, and has them once it is let go of', async () => {
  await t.put(STAGE('<pro-box id="a" x="20" y="20" w="20" h="20"></pro-box><pro-box id="b" x="50" y="20" w="20" h="20"></pro-box>')); const s = await t.at('#s'), a = await t.at('#a'), b = await t.at('#b');
  await t.drag({ x: s.l + 40, y: s.t + 40 }, { x: a.x, y: a.y }, { hold: true }); assert.equal(await t.get('#a', 'selected'), true); assert.equal(await seen('#a', '.se'), false);
  await t.page.mouse.move(b.x, b.y); assert.equal(await t.get('#b', 'selected'), true); assert.equal(await seen('#s', '.many'), false);
  await t.page.mouse.up(); await t.wait(40); assert.equal(await seen('#s', '.many .se'), true); clean();
});
test('a press right after a turn of the wheel that zoomed counts', async () => {
  await t.put(STAGE('<pro-box id="a" x="40" y="40" w="20" h="20"></pro-box>')); const s = await t.at('#s'); await t.page.mouse.move(s.x, s.y); await t.page.keyboard.down('Control'); await t.page.mouse.wheel(0, -60); await t.page.keyboard.up('Control');
  const a = await t.at('#a'), x = await t.get('#a', 'x'); await t.dragBy(a, 60, 0); assert.ok(await t.get('#a', 'x') > x + 3, 'it was taken along'); assert.equal((await t.said('change')).length, 1); clean();
});

// A box.
test('a box that has the focus has its ring edged, so it is seen on a bright picture and on a dark one', async () => {
  for (const [scheme, ground, edge] of [['graphite', '#dfe8ee', 'over-edge'], ['paper', '#101214', 'over']]) {
    await sharp(scheme); await t.put(STAGE(`<div style="width:100%;height:100%;background:${ground}"></div><pro-box id="a" x="30" y="30" w="40" h="40"></pro-box>`)); await t.key('Tab'); assert.equal(await t.focused(), 'pro-box#a');
    const a = await t.at('#a'), [ring, line] = await t.colours([[a.l - 1, a.y], [a.l - 2.5, a.y]], 0.5, 4); assert.ok(alike(ring, await t.colour('accent')), `${scheme}: ${ring}`); assert.ok(alike(line, await t.colour(edge)), `${scheme}: ${line}`);
  }
  clean();
});
test('the dot that rounds a box stays under the hand, to the roundest and back', async () => {
  await t.put(STAGE('<pro-box id="a" x="30" y="30" w="40" h="50" radius="0" selected></pro-box>')); const d = await t.at('#a', '.radius'); await t.drag(d, { x: d.x + 50, y: d.y + 50 }, { hold: true });
  const now = await t.at('#a', '.radius'); near(now.x, d.x + 50, 1.5); near(now.y, d.y + 50, 1.5); assert.ok(await t.get('#a', 'radius') > 20);
  await t.page.mouse.move(d.x + 400, d.y + 400); assert.equal(await t.get('#a', 'radius'), 50); await t.key('Escape'); await t.page.mouse.up(); assert.equal(await t.get('#a', 'radius'), 0); clean();
});
test('that a box was changed is seen also where its name is wider than it is', async () => {
  await t.put(STAGE('<pro-box id="a" label="The name of the person at the left" changed x="30" y="30" w="10" h="20"></pro-box><pro-box id="b" label="The name of the person at the left" tag="The name of the person at the left" x="60" y="30" w="10" h="20"></pro-box>'));
  assert.equal(await seen('#a', '.tag'), true); assert.ok((await t.at('#a', '.tag')).w <= (await t.at('#a')).w + 0.5); assert.equal(await seen('#b', '.tag'), false); clean();
});
test('the line of a chosen box is whole where all round it is dimmed', async () => {
  await sharp('paper'); await t.put(STAGE('<div style="width:100%;height:100%;background:#8aa"></div><pro-box id="a" x="30" y="30" w="40" h="40" dims selected></pro-box>')); const a = await t.at('#a'), [edge] = await t.colours([[a.l - 1.5, a.t + a.h * 0.3]], 0.5, 4); assert.ok(alike(edge, await t.colour('over')), `${edge}`); clean();
});
test('a box says its place in the numbers that the stage shows, and that it is turned only when it is', async () => {
  const name = () => t.run(() => document.querySelector('#a').getAttribute('aria-label')); await t.put(STAGE('<pro-box id="a" label="Logo" x="25" y="50" w="10" h="10"></pro-box>')); assert.equal(await name(), 'Logo, x 480, y 540, 192 by 108');
  await t.set('#a', { turn: -12 }); await t.wait(30); assert.match(await name(), /, turned −12°$/); clean();
});
test('while the words of a box are written it has no handles', async () => {
  await t.put(STAGE('<pro-box id="a" is-text words="Hello" letters="10" x="20" y="20" w="50"></pro-box>')); await t.double('#a'); assert.equal(await seen('#a', '.se'), false); await t.page.keyboard.type('Bye'); await t.key('Enter'); await t.wait(30); assert.equal(await seen('#a', '.se'), true); assert.equal(await t.get('#a', 'words'), 'Bye'); clean();
});

// A path.
const PATH = (points = '20,50,0 50,20,1 80,50,2') => STAGE(`<pro-box id="a" x="10" y="40" w="20" h="20" selected></pro-box><pro-path id="p" for="a" points="${points}"></pro-path>`), key = (i) => t.run((n) => { const r = document.querySelector('#p').shadowRoot.querySelectorAll('.keys button')[n].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, i);
const focusOn = (sel, part) => t.run(([s, p]) => document.querySelector(s).shadowRoot.querySelector(p).focus(), [sel, part]);
test('a key that was just laid on a path has the focus, so Delete takes it out again', async () => {
  await t.put(PATH()); const s = await t.at('#s', '.frame'), p = await t.run(() => document.querySelector('#p').at(0.5)); await t.page.mouse.dblclick(s.l + p.x / 100 * s.w, s.t + p.y / 100 * s.h); assert.equal((await t.get('#p', 'points')).split(' ').length, 4);
  await t.key('Delete'); assert.equal(await t.get('#p', 'points'), '20,50,0 50,20,1 80,50,2'); clean();
});
test('Delete and ⌘ with an arrow on a key of a path do nothing to the box that is chosen', async () => {
  await t.put(PATH('20,50,0 80,50,2')); await t.run(() => { window.asked = []; document.addEventListener('edit', (e) => window.asked.push(e.detail.do)); }); await focusOn('#p', '.keys button'); await t.key('Delete', 'Control+ArrowRight');
  eq(await t.run(() => window.asked), []); assert.equal(await t.get('#a', 'w'), 20); assert.equal(await t.get('#p', 'points'), '20,50,0 80,50,2'); clean();
});
test('of the keys of a path only the one with the focus is filled, and it is filled each time', async () => {
  await sharp(); await t.put(PATH()); const accent = await t.colour('accent'), filled = async () => { const all = []; for (const i of [0, 1, 2]) { const k = await key(i); all.push(alike((await t.colours([[k.x, k.y]], 3, 3))[0], accent)); } return all; };
  eq(await filled(), [false, false, false]); await focusOn('#p', '.keys button'); eq(await filled(), [true, false, false]); await t.key('PageDown'); eq(await filled(), [false, true, false]); await t.run(() => document.querySelector('#p').shadowRoot.activeElement.blur()); eq(await filled(), [false, false, false]); clean();
});
test('the number of a key that is dragged lies clear of the key', async () => {
  await t.put(PATH()); const k = await key(1); await t.drag(k, { x: k.x + 60, y: k.y + 60 }, { hold: true }); const now = await key(1), r = await t.run(() => document.querySelector('body > [popover]').getBoundingClientRect().bottom); assert.ok(r <= now.y - 8, `${r} is above ${now.y}`); await t.page.mouse.up(); clean();
});
test('a path that is off is no place to lay a key', async () => {
  await t.put(PATH()); const cursor = () => t.run(() => { const p = document.querySelector('#p'), r = p.stage.rect, q = p.at(0.5), el = document.elementFromPoint(r.x + q.x / 100 * r.width, r.y + q.y / 100 * r.height); return el.id; }); assert.equal(await cursor(), 'p'); await t.set('#p', { disabled: true }); await t.wait(30); assert.notEqual(await cursor(), 'p'); clean();
});

// Finished pictures.
const FACE = (c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><path fill="${c}" d="M0 0h16v9H0z"/></svg>`)}`;
const VIEWER = (names) => `<pro-viewer id="v" heading="Covers">${names.map((n, i) => `<img alt="${n}" src="${FACE(`#4${i}8`)}">`).join('')}</pro-viewer>`;
test('the arrow under the pointer stays there while finished pictures are gone through', async () => {
  await t.put(VIEWER(['The cover with the long name, second round', 'C', 'Four'])); await t.run(() => document.querySelector('#v').show()); await t.wait(40);
  const next = await t.at('#v', '[data-by="1"]'), back = await t.at('#v', '[data-by="-1"]'), name = () => t.run(() => document.querySelector('#v').shadowRoot.querySelector('.name').textContent);
  for (const is of ['C', 'Four']) { await t.page.mouse.click(next.x, next.y); assert.equal(await name(), is); near((await t.at('#v', '[data-by="1"]')).x, next.x); near((await t.at('#v', '[data-by="-1"]')).x, back.x); }
  clean();
});
test('a viewer whose pictures are gone says so, and shows none of them', async () => {
  await t.put(VIEWER(['One', 'Two'])); await t.run(() => document.querySelector('#v').show()); await t.run(() => { for (const i of document.querySelectorAll('#v img')) i.remove(); }); await t.wait(40);
  assert.equal(await seen('#v', '.pic'), false); assert.equal(await seen('#v', '.none'), true); assert.equal(await seen('#v', 'pro-segment'), false);
  eq(await t.run(() => { const r = document.querySelector('#v').shadowRoot; return [r.querySelector('.none').textContent, r.querySelector('.body').getAttribute('aria-label')]; }), ['No pictures yet', 'No pictures yet']); clean();
});
test('a name that is cut under a finished picture is read whole as its tip', async () => {
  const long = 'A name that goes on and on until nobody can read it to its end '.repeat(4).trim(); await t.put(VIEWER([long, 'C'])); await t.run(() => document.querySelector('#v').show()); await t.wait(40);
  const tip = async () => { const n = await t.at('#v', '.name'); await t.page.mouse.move(n.x, n.y); await t.wait(30); return t.run(() => document.querySelector('#v').shadowRoot.querySelector('.name').title); };
  assert.equal(await tip(), long); await t.key('ArrowRight'); assert.equal(await tip(), ''); clean();
});

// Two pictures against each other.
const COMPARE = (how = '', ground = '#456') => `<pro-compare id="c" style="width:800px;height:300px" ${how}><div slot="a" style="background:${ground}"></div><div slot="b" style="background:${ground}"></div></pro-compare>`;
test('the line between two pictures stays under the hand, also after the hand was past the edge', async () => {
  await t.put(COMPARE()); const l = await t.at('#c', '.line'); await t.drag(l, { x: l.x + 12, y: l.y }, { hold: true }); const from = (await t.at('#c', '.line')).x - l.x - 16;
  for (const x of [19, 22, 700, 300, 20]) { await t.page.mouse.move(l.x + x, l.y, { steps: 5 }); if (x < 400) near((await t.at('#c', '.line')).x - l.x - x, from, 0.6); }
  await t.page.mouse.up(); assert.equal((await t.said('change')).length, 1); clean();
});
test('the line between two pictures that has the focus is seen on a bright picture', async () => {
  await sharp(); await t.put(COMPARE('', '#fff')); const i = await t.at('#c', '.line i'); await t.run(() => document.querySelector('#c').shadowRoot.querySelector('.line').focus()); await t.wait(40);
  const [ring, line] = await t.colours([[i.l - 3, i.y], [i.l - 4.75, i.y]], 0.25, 2); assert.ok(alike(ring, await t.colour('over')), ring); assert.ok(alike(line, await t.colour('over-edge')), line); clean();
});
test('a press beside the dot of a mix brings it there, and its number is read while it goes', async () => {
  await t.put(COMPARE('way="mix"')); const l = await t.at('#c', '.line'); await t.page.mouse.move(l.l + l.w / 4, l.y); await t.page.mouse.down(); near(await t.get('#c', 'value'), 25, 0.2);
  await t.page.mouse.move(l.l + l.w * 0.4, l.y, { steps: 4 }); const said = await t.run(() => document.querySelector('body > [popover]').textContent), v = await t.get('#c', 'value'); assert.equal(said, `${Math.round(v)}%`); near(v, 40, 0.8);
  await t.page.mouse.up(); assert.equal((await t.said('change')).length, 1); assert.equal(await t.run(() => document.querySelector('body > [popover]').matches(':popover-open')), false); clean();
});
test('how much a mix that is off lets through is still seen', async () => {
  await t.put(COMPARE('way="mix" value="70" disabled')); assert.equal(await seen('#c', '.line i'), true); clean();
});

// A curve.
const CURVE = (how = 'points="0,0 .3,.55 .7,.6 1,1"', style = '') => `<div style="padding:60px"><pro-curve id="k" label="Volume" style="width:400px;--pro-curve-height:200px;${style}" ${how}></pro-curve></div>`;
const spot = (x, y) => t.run(([a, b]) => { const r = document.querySelector('#k').shadowRoot.querySelector('.area').getBoundingClientRect(); return { x: r.x + 1 + a * (r.width - 2), y: r.y + 1 + (1 - b) * (r.height - 2) }; }, [x, y]);
const points = () => t.get('#k', 'points'), held = () => t.run(() => document.querySelector('#k').shadowRoot.activeElement?.dataset.i);
test('a point that a press on the line made has the focus, so a key takes it away again', async () => {
  await t.put(CURVE()); const p = await spot(0.5, 0.575); await t.page.mouse.click(p.x, p.y); assert.equal((await points()).split(' ').length, 5); assert.equal(await held(), '2');
  await t.key('Delete'); assert.equal(await points(), '0,0 0.3,0.55 0.7,0.6 1,1'); clean();
});
test('keys move and take away the points that a box was drawn round', async () => {
  await t.put(CURVE()); await t.drag(await spot(0.1, 0.9), await spot(0.85, 0.3)); await t.wait(40); assert.equal(await held(), '1'); await t.key('ArrowUp'); assert.equal(await points(), '0,0 0.3,0.56 0.7,0.61 1,1'); await t.key('Delete'); assert.equal(await points(), '0,0 1,1'); clean();
});
test('the first and the last point of a curve stay, and it says so and tells nothing', async () => {
  await t.put(CURVE('')); await t.run(() => document.querySelector('#k').shadowRoot.querySelector('.p').focus()); await t.run(() => { window.said = []; }); await t.key('Delete'); eq(await t.said('input', 'change'), []); await t.wait(150);
  assert.ok(await t.run(() => [...document.querySelectorAll('[aria-live]')].some((e) => e.textContent.includes('first and the last point stay')))); clean();
});
test('the number of a point that is dragged lies clear of it, and is never marked as text', async () => {
  await t.put(CURVE()); const p = await spot(0.3, 0.55); await t.drag(p, { x: p.x, y: p.y + 40 }, { hold: true }); const dot = await spot(...(await points()).split(' ')[1].split(',').map(Number));
  const [low, takes] = await t.run(() => { const b = document.querySelector('body > [popover]'); return [b.getBoundingClientRect().bottom, getComputedStyle(b).userSelect]; }); assert.ok(low <= dot.y - 6, `${low} is above ${dot.y}`); assert.equal(takes, 'none'); await t.page.mouse.up(); clean();
});
test('Enter types the two numbers of a point, and what is no two numbers is red and stays open', async () => {
  await t.put(CURVE()); const f = () => t.run(() => { const i = document.querySelector('#k').shadowRoot.querySelector('.nums input'); return i && [i.value, i.getAttribute('aria-invalid')]; });
  await t.run(() => document.querySelector('#k').shadowRoot.querySelectorAll('.p')[1].focus()); await t.key('Enter'); eq(await f(), ['0.3, 0.55', null]); await t.page.keyboard.type('.4'); eq(await f(), ['.4', 'true']); await t.key('Enter'); eq(await f(), ['.4', 'true']);
  await t.page.keyboard.type(',.9'); eq(await f(), ['.4,.9', 'false']); await t.key('Enter'); assert.equal(await f(), null); assert.equal(await points(), '0,0 0.4,0.9 0.7,0.6 1,1'); assert.equal(await held(), '1');
  await t.key('Enter'); await t.page.keyboard.type('0,5 0,8'); await t.key('Enter'); assert.equal(await points(), '0,0 0.5,0.8 0.7,0.6 1,1'); clean();
});
test('a curve that is off has no choice in the colour of what is on, and a small one that is only read has no arms', async () => {
  await t.put(CURVE('mode="ease" points=".25,.1 .25,1" presets="Linear:0,0,1,1 Ease:.25,.1,.25,1" disabled')); assert.ok(!(await t.style('#k', '.presets [aria-pressed=true]', 'boxShadow')).includes(await t.run(() => { const e = document.createElement('i'); e.style.color = 'var(--pro-accent)'; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; })));
  await t.put(CURVE('readonly mode="ease" points=".25,.1 .25,1"')); assert.equal(await t.style('#k', '.arms', 'display'), 'none'); clean();
});
test('a curve is called what the page says of it, and by the name it draws where the page says nothing', async () => {
  const called = () => t.run(() => document.querySelector('#k').getAttribute('aria-label')), give = (attr, v) => t.run(([a, b]) => document.querySelector('#k').setAttribute(a, b), [attr, v]);
  await t.put(CURVE()); assert.equal(await called(), 'Volume'); await give('label', 'Pan'); await t.wait(40); assert.equal(await called(), 'Pan');
  await give('aria-label', 'The curve into the key'); await give('label', 'Curve'); await t.wait(40); assert.equal(await called(), 'The curve into the key'); assert.equal(await t.run(() => document.querySelector('#k').shadowRoot.querySelector('.label').textContent), 'Curve'); clean();
});

// The scopes.
const HOT = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><path fill="#fff" d="M0 0h80v90H0z"/><path d="M80 0h80v90H80z"/><path fill="#a50" d="M50 30h60v30H50z"/></svg>')}`;
const SCOPES = async (how, style = 'width:300px;height:180px') => { await t.put(`<img id="pic" src="${HOT}"><pro-scopes id="o" for="pic" ${how} style="${style}"></pro-scopes>`); await t.wait(250); };
test('a scope stands still when its brightness is changed, and says how bright it is', async () => {
  for (const kind of ['waveform', 'vectorscope']) { await SCOPES(`kind="${kind}"`); const was = await t.at('#o', '.view'); await t.page.mouse.click(was.x, was.y); await t.key('ArrowUp'); await t.wait(60); eq(await t.at('#o', '.view'), was); assert.equal(await seen('#o', '.head .number'), true); assert.match(await t.run(() => document.querySelector('#o').shadowRoot.querySelector('.head .number').textContent), /1\.1/); }
  clean();
});
test('a scope that is off has a list that is off', async () => {
  await SCOPES('kinds="waveform parade" disabled'); assert.equal(await t.run(() => document.querySelector('#o').shadowRoot.querySelector('pro-select').disabled), true); await SCOPES('kinds="waveform parade"'); assert.equal(await t.run(() => document.querySelector('#o').shadowRoot.querySelector('pro-select').disabled), false); clean();
});
test('what is cut in a parade does not lie over the name of the third colour', async () => {
  await t.run(() => { const p = CanvasRenderingContext2D.prototype, { fillText } = p; window.wrote = []; p.fillText = function write(text, x, y) { const w = this.measureText(text).width, l = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; window.wrote.push([text, l, y, l + w]); fillText.call(this, text, x, y); }; });
  await SCOPES('kind="parade"'); const l = await t.run(() => window.wrote), b = l.findLast(([s]) => s === 'B'), cut = l.findLast(([s]) => s.startsWith('Cut:')); assert.ok(cut, 'it is said'); assert.ok(cut[1] > b[3] || Math.abs(cut[2] - b[2]) > 12, `${cut} beside ${b}`); await t.open(); clean();
});
test('who listens to the page hears what the first picture measures, and not for five seconds that there is none', async () => {
  await SCOPES(''); await t.wait(150); assert.match(await t.run(() => document.querySelector('#o').shadowRoot.querySelector('.view').getAttribute('aria-label')), /^Waveform, 0 to 100 percent/); clean();
});

// The line under a player.
const SCRUB = (how = '', more = '') => `<div style="padding:60px 20px;${more}"><pro-scrub id="u" style="width:600px" length="120" time="40" ${how}></pro-scrub></div>`;
test('how far a player is reads on a bright picture and on a dark one', async () => {
  const lum = (c) => { const [r, g, b] = c.split(',').map(Number).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const ground of ['#fff', '#c8d8e4', '#000']) { await t.put(SCRUB('over', `background:${ground}`)); await t.wait(40); const u = await t.at('#u'), [was, comes] = await t.colours([[u.l + 100, u.y], [u.l + 400, u.y]], 0.5, 2), [a, b] = [lum(String(was)), lum(String(comes))]; assert.ok((a + 0.05) / (b + 0.05) >= 3, `${ground}: ${was} against ${comes}`); }
  clean();
});
test('a double-click on an end takes it away, in one change', async () => {
  await t.put(SCRUB('in="30" out="90"')); const e = await t.at('#u', '.edge.out'); await t.page.mouse.dblclick(e.x, e.y); assert.equal(await t.get('#u', 'out'), null); assert.equal(await t.get('#u', 'in'), 30); assert.equal((await t.said('change')).length, 1); assert.equal(await t.get('#u', 'time'), 40); clean();
});
test('a line that is off has nothing that looks as if it could be taken', async () => {
  await t.put(SCRUB('disabled in="30" out="90" buffered="100"')); const u = await t.at('#u'), was = await t.at('#u', '.rail'); await t.page.mouse.move(u.l + 200, u.y); await t.wait(60); eq(await t.at('#u', '.rail'), was);
  assert.equal(await t.run(() => document.querySelector('#u').shadowRoot.querySelector('.tip').matches(':popover-open')), false); assert.equal(await seen('#u', '.loaded'), false);
  const ink = await t.run(() => getComputedStyle(document.querySelector('#u').shadowRoot.querySelector('.edge.in'), '::after').borderTopColor); await t.set('#u', { disabled: false }); await t.wait(40); assert.notEqual(await t.run(() => getComputedStyle(document.querySelector('#u').shadowRoot.querySelector('.edge.in'), '::after').borderTopColor), ink); clean();
});
test('the time that is gone to stands over the finger, and dims nothing under it', async () => {
  await t.open({ hasTouch: true, isMobile: true, viewport: { width: 700, height: 500 } }); await t.put(SCRUB('', 'padding-top:200px')); const u = await t.at('#u'), c = await t.page.context().newCDPSession(t.page), send = (type, ...p) => c.send('Input.dispatchTouchEvent', { type, touchPoints: p });
  await send('touchStart', { x: u.l + 200, y: u.y }); for (let i = 1; i < 8; i += 1) await send('touchMove', { x: u.l + 200 + i * 8, y: u.y }); await t.wait(40);
  const [low, shade] = await t.run(() => { const e = document.querySelector('#u').shadowRoot.querySelector('.tip'); return [e.getBoundingClientRect().bottom, getComputedStyle(e).boxShadow]; }); assert.ok(low <= u.y - 40, `${low} is well above ${u.y}`); assert.match(shade, /0px 0px 0px 1px$/); await send('touchEnd'); await t.open(); clean();
});

// A sound.
const WAVE = async (how = '', style = 'width:640px') => { await t.put(`<div style="padding:60px 40px"><pro-wave id="w" style="${style}" length="8" ${how}></pro-wave></div>`); await t.run(() => { document.querySelector('#w').peaks = Array.from({ length: 800 }, (_, i) => 0.2 + ((i % 100) / 100) * 0.6); }); await t.wait(40); return t.at('#w'); };
const number = () => t.run(() => { const el = [...document.querySelectorAll('[popover]')].find((n) => n.matches(':popover-open')); return el && { text: el.textContent, low: el.getBoundingClientRect().bottom }; });
const holds = () => t.run(() => document.querySelector('#w').shadowRoot.activeElement?.className ?? '');
test('the number of what is moved stands over the wave, and hides none of it', async () => {
  const w = await WAVE('start="1" end="6.5" fade-in="1" gain="0"'); for (const [part, dx, dy] of [['.edge.a', 40, 0], ['.fade.a', 40, 0], ['.gain', 0, 14]]) { const p = await t.at('#w', part), y = part === '.edge.a' ? w.b - 6 : p.y; await t.drag({ x: p.x + 9, y }, { x: p.x + 9 + dx, y: y + dy }, { hold: true }); assert.ok((await number()).low <= w.t, part); await t.key('Escape'); await t.page.mouse.up(); }
  await t.drag({ x: w.l + 300, y: w.t + 60 }, { x: w.l + 400, y: w.t + 60 }, { hold: true }); const n = await number(); assert.equal(n.text, '0:05.05'); assert.ok(n.low <= w.t); await t.page.mouse.up(); clean();
});
test('a view that is zoomed in goes along while the hand is still at its edge, and what is held stays under the hand', async () => {
  const w = await WAVE('start="1" zoom="200"'), e = await t.at('#w', '.edge.a'); await t.drag({ x: e.l + 12, y: w.b - 6 }, { x: w.r - 5, y: w.b - 6 }, { hold: true }); const from = await t.get('#w', 'from'); await t.wait(400); assert.ok(await t.get('#w', 'from') > from + 0.3, 'it went along'); near((await t.at('#w', '.edge.a')).l + 12, w.r - 5, 10); near(await t.run((x) => document.querySelector('#w').at(x), w.r - 5), await t.get('#w', 'start'), 0.05);
  await t.page.mouse.up(); const stood = await t.get('#w', 'from'); await t.wait(120); assert.equal(await t.get('#w', 'from'), stood); assert.equal((await t.said('change')).length, 1); clean();
});
test('Delete and a double-click put an end back where the sound ends, and it is still there', async () => {
  const w = await WAVE('start="1" end="6.5" loop loop-start="2" loop-end="5"'); const inner = (s) => t.run((q) => document.querySelector('#w').shadowRoot.querySelector(q).focus(), s);
  await inner('.edge.a'); await t.key('Delete'); assert.equal(await t.get('#w', 'start'), 0); assert.equal(await holds(), 'edge a'); await inner('.brace .b'); await t.key('Delete'); assert.equal(await t.get('#w', 'loopEnd'), 8); assert.equal(await holds(), 'b');
  const e = await t.at('#w', '.edge.b'); await t.page.mouse.dblclick(e.x, w.b - 6); assert.equal(await t.get('#w', 'end'), 8); assert.equal(await holds(), 'edge b'); assert.equal((await t.said('change')).length, 3); clean();
});
test('the playhead stays where Shift left it when Shift is let go of', async () => {
  const w = await WAVE(''); await t.drag({ x: w.l + 200, y: w.y }, { x: w.l + 300, y: w.y }, { hold: true }); near(await t.get('#w', 'time'), 3.8, 0.01); await t.page.keyboard.down('Shift'); await t.page.mouse.move(w.l + 384, w.y, { steps: 4 }); near(await t.get('#w', 'time'), 3.9, 0.02); await t.page.keyboard.up('Shift'); await t.page.mouse.move(w.l + 392, w.y); near(await t.get('#w', 'time'), 4, 0.02); await t.page.mouse.up(); clean();
});
test('the line of a fade ends in its dot, and an end that has the focus has its ring whole', async () => {
  await sharp(); const w = await WAVE('start="1" end="6.5" fade-in="2"'); await t.run(() => { document.querySelector('#w').peaks = Array(100).fill(0); }); await t.wait(40);
  const inked = (x, y) => t.run(([px, py]) => { const c = document.querySelector('#w').shadowRoot.querySelector('canvas:not(.got)'), d = c.getContext('2d').getImageData(Math.round(px * 2) - 4, Math.round(py * 2), 9, 1).data; return d.some((v, i) => i % 4 === 3 && v > 60); }, [x, y]);
  const x = 3 * 80, dot = (await t.at('#w', '.fade.a')).y - w.t; assert.equal(await inked(x, dot + 1), true, 'it comes to the dot'); assert.equal(await inked(x, dot - 6), false, 'and no further');
  await t.key('Tab', 'Tab'); while (await holds() !== 'edge a') await t.key('Tab'); const at = w.l + 80; for (const y of [w.t + 8, w.y, w.b - 14]) for (const dx of [-3, 3]) assert.ok(alike((await t.colours([[at + dx, y]], 0.5, 4))[0], await t.colour('accent')), `${dx} at ${y - w.t}`); await t.open(); clean();
});
test('what is said for a sound can be read whole where it is cut', async () => {
  const w = await WAVE('state="missing" words="This file was moved to another disk and cannot be found any more"', 'width:200px'); assert.match(await t.run(([x, y]) => document.elementFromPoint(x, y).shadowRoot.elementFromPoint(x, y).title, [w.x, w.y]), /any more$/); await t.page.mouse.click(w.x, w.y); clean();
});

// A transcript, its words and who says them.
const TALK = async (how = '', style = 'width:560px;height:260px', { more = '', around = (x) => x, times = 1 } = {}) => {
  let s = 0; const one = ([text, state = '', gap = 0]) => { s += gap; const at = s; s += 0.3; return `<pro-word start="${at.toFixed(2)}" end="${s.toFixed(2)}" state="${state}">${text}</pro-word>`; }, say = (l) => l.map(one).join('');
  const turn = () => `<pro-speaker label="Mia" color="3"></pro-speaker>${say('So the thing about making films by yourself is that you never quite know when to stop. You look at a cut for the ninth time and then the whole scene falls apart.'.split(' ').map((x) => [x]))}<pro-speaker label="Bo"></pro-speaker>${say([['What', '', 1.6], ['did'], ['you'], ['um', 'filler proposed'], ['see', 'corrected'], ['then?'], ['I', 'removed'], ['say', 'removed'], ['nothing.', 'quiet']])}`;
  await t.put(`<div style="padding:30px 20px">${around(`<pro-words id="u" style="${style}" ${how}>${Array.from({ length: times }, turn).join('')}${more}</pro-words>`)}</div>`); await t.wait(40);
};
const spot_ = (text, nth = 0) => t.run(([w, n]) => { const u = document.querySelector('#u'), i = u.items.map((it, k) => [it.text, k]).filter(([x]) => x === w)[n][1], r = u.span(i).getClientRects()[0]; return { i, x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.left, r: r.right }; }, [text, nth]);
test('a pause is whole on one line, however wide the transcript is', async () => {
  await TALK('', 'width:200px;height:400px'); const broken = await t.run(async () => { const u = document.querySelector('#u'), out = []; for (let w = 200; w < 420; w += 6) { u.style.width = `${w}px`; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); if (u.shadowRoot.querySelector('.pause').getClientRects().length > 1) out.push(w); } return out; }); eq(broken, []); clean();
});
test('the dot of a corrected word stands after it, where it is no part of a letter', async () => {
  await TALK(); const [left, wide] = await t.run(() => { const el = document.querySelector('#u').shadowRoot.querySelector('.corrected'), s = getComputedStyle(el, '::after'); return [parseFloat(s.left), el.offsetWidth]; }); assert.ok(left >= wide - 1, `${left} in ${wide}`); clean();
});
test('words that are out, and what is quiet, are read as well as the others while they are chosen or found', async () => {
  const lum = (c) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const scheme of ['graphite', 'paper']) { await t.open(); await as(scheme); await TALK(); const read = () => t.run(() => { const c = document.createElement('canvas').getContext('2d'), rgb = (s) => { c.clearRect(0, 0, 1, 1); c.fillStyle = s; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }; return [...document.querySelector('#u').shadowRoot.querySelectorAll('.w.on, .w.found')].map((el) => { const s = getComputedStyle(el); return [el.className, rgb(s.color), rgb(s.backgroundColor)]; }); });
    const all = async () => { for (const [name, ink, ground] of await read()) { const [a, b] = [lum(ink), lum(ground)].sort((x, y) => y - x); assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${scheme}, ${name}: ${((a + 0.05) / (b + 0.05)).toFixed(2)}`); } };
    await t.run(() => { const u = document.querySelector('#u'); u.select(33, u.items.length - 1); }); assert.ok((await read()).length > 6); await all(); await t.run(() => document.querySelector('#u').find('say nothing')); await all(); }
  await t.open(); clean();
});
test('a word is corrected where it stands: its letters stay, the words after it make room, and all of the field is seen', async () => {
  await TALK(); const field = () => t.run(() => { const f = document.querySelector('#u').shadowRoot.querySelector('.rename').getBoundingClientRect(); return { l: f.left, r: f.right, t: f.top }; }), a = await spot_('films'); await t.page.mouse.dblclick(a.x, a.y); near((await field()).l + 4, a.l, 0.6); await t.page.keyboard.type('documentaries'); await t.wait(30);
  let f = await field(); near(f.l + 4, a.l, 0.6); assert.ok((await spot_('by')).l >= f.r, 'the next word is beside it'); await t.key('Escape'); near((await spot_('by')).l, a.r, 6); await t.wait(450);
  const end = await t.run(() => { const u = document.querySelector('#u'), y = u.span(0).getBoundingClientRect().top; let i = 0; while (Math.abs(u.span(i + 1).getBoundingClientRect().top - y) < 4) i += 1; const r = u.span(i).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }), u = await t.at('#u');
  await t.page.mouse.dblclick(end.x, end.y); await t.page.keyboard.type('a good deal more than that'); await t.wait(30); f = await field(); assert.ok(f.r <= u.r, `${f.r} in ${u.r}`); near(f.t, end.y, 14); await t.key('Escape'); clean();
});
test('a field that searches a transcript stays at the place it found while more is typed, counts, and goes on by Enter', async () => {
  await TALK('', 'width:560px;height:260px', { around: (x) => `<pro-search id="f" for="u"></pro-search>${x}`, times: 5 }); await t.focus('#f'); await t.page.keyboard.type('the whole'); await t.wait(40);
  const at = () => t.run(() => document.querySelector('#u').run.from), first = (await spot_('whole')).i - 1; assert.equal(await at(), first); assert.equal(await t.get('#f', 'count'), '1 of 5'); await t.key('Enter'); assert.equal(await t.get('#f', 'count'), '2 of 5'); assert.ok(await at() > first); await t.key('Shift+Enter'); assert.equal(await at(), first);
  await t.key('ArrowDown'); assert.equal(await t.focused(), 'pro-words#u'); clean();
});
test('after a speaker is pressed, and after the way back to now, the keys still go to the words', async () => {
  await TALK('follows time="0"', 'width:560px;height:110px', { times: 6 }); const who = await t.at('#u', '.who'); await t.page.mouse.click(who.l + 20, who.y); await t.run(() => { document.querySelector('pro-speaker').label = 'Mia Marsh'; }); await t.wait(60); await t.key('ArrowRight'); assert.equal(await t.run(() => document.querySelector('#u').run.from), 1);
  await t.page.mouse.wheel(0, 200); await t.wait(60); const back = await t.at('#u', '.back'); await t.page.mouse.click(back.x, back.y); await t.wait(60); assert.equal(await t.focused(), 'pro-words#u'); clean();
});
test('what was hidden and is shown by a press is hidden again with the rest, and is taken beside its number too', async () => {
  await TALK('hide-removed'); const n = () => t.run(() => document.querySelector('#u').shadowRoot.querySelectorAll('.gone').length); assert.equal(await n(), 1); const g = await t.at('#u', '.gone'); await t.page.mouse.click(g.r + 2, g.b + 3); await t.wait(40); assert.equal(await n(), 0);
  await t.set('#u', { hideRemoved: false }); await t.wait(40); await t.set('#u', { hideRemoved: true }); await t.wait(40); assert.equal(await n(), 1); clean();
});
test('a press on what is said in a lane goes there', async () => {
  await TALK('on-lane', '', { around: (x) => `<pro-timeline length="24" style="width:600px;height:140px"><pro-lane label="Words" height="40">${x}</pro-lane></pro-timeline>` }); await t.wait(120); const s = await t.at('#u', '.strip span:nth-child(2)'); await t.page.mouse.click(s.x, s.y); near(await t.get('#u', 'time'), 5.1, 0.01); assert.equal((await t.said('seek')).length, 1); await t.drag(s, { x: s.x + 40, y: s.y }); assert.equal((await t.said('seek')).length, 1, 'a drag is none'); clean();
});
test('the word that is said has its line whatever else is known of it, and a chosen one keeps its dot', async () => {
  await t.open({ deviceScaleFactor: 2 }); await TALK('time="0"'); const accent = await t.colour('accent'), under = (i) => t.run((k) => { const r = document.querySelector('#u').span(k).getBoundingClientRect(); return [-3, -2, -1, 0, 1, 2, 3].map((y) => [r.x + 2, r.bottom + y]); }, i);
  const kinds = await t.run(() => document.querySelector('#u').items.map((it, i) => [it.states.size ? [...it.states].join(' ') : '', i, it.start]).filter(([s, i]) => s || !i)); assert.ok(kinds.length > 5);
  for (const [state, i, start] of kinds) { await t.set('#u', { time: start + 0.1 }); await t.wait(20); assert.ok((await t.colours(await under(i), 1, 0.5)).some((c) => alike(c, accent)), state || 'plain'); }
  const dot = await t.run(() => { const u = document.querySelector('#u'); u.select(0, u.items.length - 1); const el = u.shadowRoot.querySelector('.corrected'), s = getComputedStyle(el, '::after'), r = el.getClientRects()[0]; return [r.left + parseFloat(s.left) + parseFloat(s.width) / 2, r.top + parseFloat(s.top) + parseFloat(s.height) / 2]; }); await t.wait(40); assert.ok(alike((await t.colours([dot], 1, 1))[0], accent), 'the dot'); await t.open(); clean();
});
test('who goes to a proposed word by key hears why it is proposed', async () => {
  await TALK('', 'width:560px;height:260px', { more: '<pro-word start="20" end="20.4" state="proposed" note="Said twice">again</pro-word>' }); await t.focus('#u'); await t.key('End'); await t.wait(200); assert.match(await t.run(() => [...document.querySelectorAll('[aria-live]')].map((n) => n.textContent).join(' ')), /again, proposed to go, Said twice/); clean();
});

// Second look.
test('a key does nothing to a box that is in the hand', async () => {
  for (const k of ['ArrowRight', 'Delete', 'Control+d', 'Control+x', ']']) {
    await t.put(STAGE('<pro-box id="a" name="A" x="10" y="10" w="25" h="25"></pro-box><pro-box id="b" name="B" x="60" y="20" w="20" h="20"></pro-box>')); await t.click('#a'); await t.run(() => { window.said = []; }); await t.dragBy(await t.at('#a'), 90, 50, { hold: true }); await t.key(k); eq(await t.said('change', 'edit', 'choose'), [], k);
    await t.page.mouse.up(); const [one, ...more] = await t.said('change'); eq([one.from.x, more.length, (await t.said('edit')).length], [10, 0, 0], k);
  } clean();
});
test('a word is not taken out by a key while the hand marks others', async () => {
  await t.put('<pro-words id="w" style="width:420px;height:160px"></pro-words>'); await t.set('#w', { words: 'one two three four five six seven eight'.split(' ').map((text, i) => ({ id: `w${i}`, text, start: i, end: i + 0.8 })) }); await t.wait(80);
  const box = (i) => t.run((n) => { const r = [...document.querySelector('#w').shadowRoot.querySelectorAll('[data-i]')][n].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, i); await t.drag(await box(1), await box(4), { hold: true }); await t.key('Delete', 'Backspace'); eq(await t.said('remove'), []); await t.page.mouse.up(); await t.key('Delete'); const [gone, ...more] = await t.said('remove'); eq([gone.words.length, more.length], [4, 0]); clean();
});
test('after words were written on the picture the keys are those of the stage', async () => {
  await t.put(STAGE('<pro-box id="a" name="A" x="60" y="60" w="20" h="20"></pro-box>')); await t.set('#s', { tool: 'text' }); await t.run(() => { window.drawn = []; document.querySelector('#s').addEventListener('draw', (e) => window.drawn.push(e.detail.text)); });
  const p = await t.at('#s'); await t.page.mouse.click(p.x - 100, p.y - 60); await t.page.keyboard.type('Look here'); await t.key('Enter'); await t.wait(60); eq(await t.run(() => window.drawn), ['Look here']); assert.equal(await t.focused(), 'pro-stage#s'); clean();
});
test('the words of a picture that is missing are whole in a narrow box, and a low one has them or the sign', async () => {
  const gone = (id, how) => `<pro-box id="${id}" name="${id}" ${how} missing="Clip is not on this disk"></pro-box>`; await t.put(STAGE(gone('wide', 'x="2" y="4" w="60" h="20"') + gone('narrow', 'x="2" y="34" w="13" h="40"') + gone('low', 'x="30" y="34" w="18" h="11"') + gone('small', 'x="60" y="34" w="8" h="11"')));
  const parts = (id) => t.run((i) => { const s = document.getElementById(i).shadowRoot, r = (n) => { const b = n.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; const seen_ = [...s.querySelectorAll('.away > *')].filter((n) => n.checkVisibility()); return { box: r(s.querySelector('.away')), seen: seen_.map((n) => n.localName), rects: seen_.map(r) }; }, id);
  for (const [id, n] of [['wide', 2], ['narrow', 2], ['low', 1], ['small', 1]]) { const { box, seen: kinds, rects } = await parts(id); eq([kinds.length, kinds.includes('span')], [n, id !== 'small'], id); for (const r of rects) assert.ok(r[0] >= box[0] - 0.6 && r[1] >= box[1] - 0.6 && r[2] <= box[2] + 0.6 && r[3] <= box[3] + 0.6, `${id}: ${r} in ${box}`); } clean();
});
test('the note of a box with a number leaves the number free', async () => {
  await t.put(STAGE('<pro-box id="a" mark="box" number="1" label="Sun" x="60" y="28" w="22" h="28"><span slot="note">The title will stand on the sun</span></pro-box><pro-box mark="arrow" number="2" label="Haze" from="14,30" to="34,52"></pro-box><pro-box mark="oval" number="3" label="Dark" x="24" y="70" w="24" h="20"></pro-box><pro-box label="Proposed" proposed x="80" y="70" w="14" h="20"></pro-box>', '', 'width:592px;height:290px')); await t.wait(80);
  const [n, o] = await t.run(() => ['.number', '.note'].map((q) => { const r = document.querySelector('#a').shadowRoot.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })); assert.ok(o[2] <= n[0] || o[0] >= n[2] || o[3] <= n[1] || o[1] >= n[3], `${o} clear of ${n}`); clean();
});
test('the number beside the hand has an edge on a dark picture in every scheme', async () => {
  await sharp('paper'); await t.put('<div style="position:fixed;inset:0;background:#0b0d0c"></div>'); await t.run(() => window.ui.readout.at({ x: 200, y: 200 }, 'Level 48%')); await t.wait(60);
  const r = await t.run(() => { const n = [...document.querySelectorAll('[popover]')].find((x) => x.textContent === 'Level 48%').getBoundingClientRect(); return [n.left, n.y + n.height / 2]; }), [edge] = await t.colours([[r[0] - 0.5, r[1]]], 0.5, 3); assert.ok(alike(edge, await t.colour('ground')), `${edge}`); clean();
});
test('while a side or a corner of a picture is cropped, the size beside the hand leaves the handle in sight, also where the hand went lower', async () => {
  await t.put(STAGE(`<pro-box id="a" x="20" y="20" w="50" h="50" selected crop><img alt="" src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='90'><rect width='160' height='90' fill='gray'/></svg>"></pro-box>`, 'snap="false"')); await t.wait(60);
  for (const k of ['e', 'w', 'n', 's', 'ne', 'sw']) {
    await t.dragBy(await t.at('#a', `.${k}`), /w/.test(k) ? 9 : -9, k === 's' ? -7 : 7, { hold: true }); await t.wait(30);
    const grip = await t.at('#a', `.${k}`), low = await t.run(() => [...document.querySelectorAll('[popover]')].find((x) => x.matches(':popover-open')).getBoundingClientRect().bottom);
    await t.key('Escape'); await t.page.mouse.up(); assert.ok(low <= grip.y - 9, `${k}: the number ends at ${low}, the handle is at ${grip.y}`);
  }
  clean();
});
test('an end of an arrow that is pulled past the picture says the place it is kept at, and stays in sight', async () => {
  await t.put(STAGE('<pro-box id="a" mark="arrow" label="Look" from="30,30" to="70,60" selected></pro-box>', 'snap="false"')); await t.wait(60); const r = await t.run(() => { const { right, bottom, width, height } = document.querySelector('#s').rect; return { right, bottom, width, height }; });
  const at = { x: r.right - r.width * 0.3, y: r.bottom - r.height * 0.4 }; await t.drag(at, { x: r.right + 24, y: r.bottom + 24 }, { hold: true }); await t.wait(30);
  const n = await t.run(() => { const el = [...document.querySelectorAll('[popover]')].find((x) => x.matches(':popover-open')); return { words: el.textContent, low: el.getBoundingClientRect().bottom }; }); await t.page.mouse.up();
  assert.equal(await t.get('#a', 'to'), '100,100'); assert.equal(n.words, 'X 1920  Y 1080'); assert.ok(n.low <= r.bottom - 9, `the number ends at ${n.low}, the end is at ${r.bottom}`); clean();
});
