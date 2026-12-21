// What a close look at the knobs, faders, sliders, fields, pads and icons found, each held by what is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, ok = assert.ok, clean = () => eq(t.errors, []);
const as = (scheme, scale = 1) => t.run(([s, n]) => { document.documentElement.dataset.proScheme = s; document.documentElement.style.setProperty('--pro-scale', n); }, [scheme, scale]);
const sharp = (scheme = 'graphite', more = {}) => t.open({ deviceScaleFactor: 2, ...more }).then(() => as(scheme));
const finger = (on) => t.run((is) => { if (is) document.documentElement.dataset.proSize = 'finger'; else delete document.documentElement.dataset.proSize; }, on);
const said = (sel, part, name) => t.run(([s, p, n]) => document.querySelector(s).shadowRoot.querySelector(p).getAttribute(n), [sel, part, name]);
const edge = async (sel, part) => (await t.style(sel, part, 'boxShadow')).match(/[\d.]+/g).slice(0, 3).map(Number);
// How much of a part a finger finds, down its middle or across it.
const reach = (sel, part, way) => t.run(([s, p, w]) => { const root = document.querySelector(s).shadowRoot, el = root.querySelector(p), r = el.getBoundingClientRect(); let n = 0; for (let d = -30; d < (w === 'down' ? r.height : r.width) + 30; d += 0.5) if (el.contains(root.elementFromPoint(...(w === 'down' ? [r.left + 12, r.top + d] : [r.left + d, r.top + 12])))) n += 0.5; return n; }, [sel, part, way]);
const PAD = 'style="padding:60px;width:320px"', ALL = `<pro-knob id="knob" label="Drive" value="40"></pro-knob><pro-fader id="fader" label="Anna" value="-12" style="height:160px"></pro-fader><pro-slider id="slider" label="Opacity" value="40"></pro-slider>`;

test('the letters that are chosen in a number have the accent under them, as in a field', async () => {
  await sharp(); await t.put(`<div ${PAD}>${ALL}</div>`); const accent = await t.colour('accent');
  for (const id of ['knob', 'fader', 'slider']) { await t.click(`#${id}`, '.typed'); await t.wait(60); const [chosen] = await t.run((s) => { const el = document.querySelector(s).shadowRoot.querySelector('.typed input'), is = getComputedStyle(el, '::selection'); return [is.backgroundColor]; }, `#${id}`); eq(chosen.match(/[\d.]+/g).slice(0, 3).map(Number), accent, id); await t.key('Escape'); }
  clean();
});
test('the ring of a knob is whole while the pointer is on its number, and a number with no name is typed into one that says Value', async () => {
  await sharp(); await t.put(`<div ${PAD}><pro-knob id="a" label="Drive" value="40"></pro-knob><pro-knob id="b" value="40"></pro-knob></div>`); await t.focus('#a'); await t.key('ArrowUp'); const dial = await t.at('#a', '.dial'), n = await t.at('#a', '.typed'); await t.page.mouse.move(n.x, n.y); await t.wait(150);
  const [ring] = await t.colours([[dial.x, dial.b + 2]]); ok(alike(ring, await t.colour('accent'), 30), String(ring)); await t.click('#b', '.typed'); eq(await said('#b', '.typed input', 'aria-label'), 'Value, type a value'); clean();
});
test('the ring of a knob that is off does not answer the pointer', async () => {
  await t.put(`<div ${PAD}><pro-knob id="a" label="Drive" value="40" disabled></pro-knob></div>`); const stroke = () => Promise.all(['.track', '.cap'].map((part) => t.style('#a', part, 'stroke'))), rest = await stroke(), at = await t.at('#a', '.dial');
  await t.page.mouse.move(at.x, at.t + 2); await t.page.mouse.move(at.x + 1, at.t + 2); await t.wait(60); eq(await stroke(), rest); clean();
});
test('a fader that is a bar answers the pointer and the hand, and is quiet in all of it when it is off or several', async () => {
  await t.put(`<div ${PAD}><pro-fader id="a" look="bar" label="A" value="-12" style="height:160px"></pro-fader><pro-fader id="b" look="bar" disabled label="B" value="-12" style="height:160px"></pro-fader><pro-fader id="c" look="bar" mixed label="C" value="-12" style="height:160px"></pro-fader></div>`);
  const p = await t.at('#a', '.body'); await t.page.mouse.move(p.x, p.y); await t.wait(150); eq(await edge('#a', '.slot'), await t.colour('text')); await t.page.mouse.down(); await t.page.mouse.move(p.x, p.y - 12, { steps: 3 }); eq(await edge('#a', '.slot'), await t.colour('accent')); await t.page.mouse.up();
  const off = await t.colour('off'); eq((await t.style('#b', '.cap', 'backgroundColor')).match(/\d+/g).slice(0, 3).map(Number), off); eq(await t.style('#c', '.cap', 'display'), 'none'); clean();
});
test('only a level has silence at its end: the least of a share is written as a number', async () => {
  await t.put('<pro-fader id="a" flat label="Mix" min="0" max="100" unit="%" taper="linear" value="0"></pro-fader><pro-fader id="b" flat ends="A,B" min="-100" max="100" step="1" unit="" taper="linear" value="-100"></pro-fader><pro-fader id="c" label="Anna" value="-60"></pro-fader><pro-fader id="d" label="Anna" value="-60" floor="Off"></pro-fader>');
  eq(await t.run(() => ['a', 'b', 'c', 'd'].map((id) => document.getElementById(id).text)), ['0.0%', '−100', '−∞ dB', 'Off dB']); clean();
});
test('what holds a fader down is told to who cannot see it', async () => {
  await t.put('<pro-fader id="a" label="Anna" value="-12" limit="-6" limit-why="A child sleeps"></pro-fader>'); eq(await said('#a', '.body', 'aria-description'), '−6.0 dB is the most. A child sleeps'); await t.run(() => { document.querySelector('#a').limit = null; }); await t.wait(30); ok(!(await said('#a', '.body', 'aria-description'))); clean();
});
test('a finger has 44 points of a narrow fader, one that lies and a slider', async () => {
  await finger(true); await t.put(`<div ${PAD}><pro-fader id="a" narrow label="A" value="-12" style="height:160px"></pro-fader><div style="height:40px"></div><pro-fader id="b" flat label="B" value="-12"></pro-fader><div style="height:40px"></div><pro-slider id="c" label="C" value="40"></pro-slider></div>`); await t.wait(60);
  const all = [await reach('#a', '.body', 'across'), await reach('#b', '.body', 'down'), await reach('#c', '.track', 'down')]; await finger(false); ok(Math.min(...all) >= 43.5, String(all)); clean();
});
test('the line of a slider answers the pointer and the hand, and one that is off does not', async () => {
  await t.put(`<div ${PAD}><pro-slider id="a" label="Opacity" value="40"></pro-slider><pro-slider id="b" label="Opacity" value="40" disabled></pro-slider></div>`);
  const p = await t.at('#a', '.track'); await t.page.mouse.move(p.x, p.y); await t.wait(150); eq(await edge('#a', '.rail'), await t.colour('text')); await t.page.mouse.down(); await t.wait(150); await t.page.mouse.move(p.x + 9, p.y, { steps: 3 }); eq(await edge('#a', '.rail'), await t.colour('accent')); await t.page.mouse.up();
  const q = await t.at('#b', '.track'); await t.page.mouse.move(q.x, q.y); await t.wait(150); eq(await edge('#b', '.rail'), await t.colour('line')); clean();
});
test('the words at the ends of a short slider stand past its line and are whole, and with the name in it they end where the line does', async () => {
  await t.put('<div style="padding:20px;width:190px"><pro-slider id="a" label="Warmth" value="40" ends="Cooler,Warmer"></pro-slider></div><div style="padding:20px;width:260px"><pro-slider id="b" inside label="Warmth" value="40" ends="Cooler,Warmer"></pro-slider></div>'); await t.wait(60);
  ok(await t.run(() => [...document.querySelector('#a').shadowRoot.querySelectorAll('.ends span')].every((s) => s.scrollWidth <= s.clientWidth))); const host = await t.at('#a'), ends = await t.at('#a', '.ends'); ok(ends.l >= host.l && ends.r <= host.r, `${ends.l} to ${ends.r}`); near((await t.at('#b', '.ends')).r, (await t.at('#b', '.track')).r); clean();
});
test('the ring of a slider passes the words at its ends', async () => {
  await t.put('<div style="padding:20px;width:260px"><pro-slider id="a" label="Warmth" value="40" ends="Cooler,Warmer"></pro-slider></div>'); await t.focus('#a'); await t.key('ArrowUp');
  const ring = parseFloat(await t.style('#a', '.track', 'outlineWidth')) + parseFloat(await t.style('#a', '.track', 'outlineOffset')); ok(ring > 0 && (await t.at('#a', '.ends')).t >= (await t.at('#a', '.track')).b + ring); clean();
});
test('of the two ends of a range the one in the hand looks held, and both do when what lies between them is', async () => {
  await t.put('<div style="padding:20px;width:320px"><pro-slider id="a" label="Band" low="20" high="70"></pro-slider></div>'); const held = async () => [await t.style('#a', '.first', 'boxShadow'), await t.style('#a', '.last', 'boxShadow')].map((s) => s !== 'none');
  for (const [part, want] of [['.first', [true, false]], ['.fill', [true, true]], ['.last', [false, true]]]) { const at = await t.at('#a', part); await t.page.mouse.move(at.x, at.y); await t.page.mouse.down(); await t.page.mouse.move(at.x + 12, at.y, { steps: 3 }); await t.wait(60); eq(await held(), want, part); await t.page.mouse.up(); }
  await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.first').focus()); await t.key('ArrowRight'); eq(await held(), [true, false]); clean();
});
test('of the name of a slider that has no room no sliver is left', async () => {
  await t.put('<div style="padding:20px"><pro-slider id="a" label="Opacity" value="40" style="width:118px"></pro-slider><pro-slider id="b" label="X" value="40" style="width:240px"></pro-slider></div>'); await t.wait(60); const n = await t.at('#a', '.name'); ok(n.w < 16, String(n.w)); eq([await t.style('#a', '.name', 'visibility'), await t.style('#b', '.name', 'visibility')], ['hidden', 'visible']);
  await t.run(() => { document.querySelector('#a').style.width = '240px'; }); await t.wait(60); eq(await t.style('#a', '.name', 'visibility'), 'visible'); clean();
});
const NUMBER = (more = '', id = 'a') => `<div style="padding:120px 20px;width:320px"><pro-slider id="${id}" label="Opacity" value="40" default="100" unit="%" ${more}></pro-slider></div>`;
test('the number beside a line is dragged up and down, is finer with Shift, is one change, and goes back on Escape', async () => {
  await t.put(NUMBER()); const at = await t.at('#a', '.typed'), value = () => t.get('#a', 'value'), told = async () => (await t.said('change')).map((c) => [c.from, c.to]);
  eq(await t.style('#a', '.typed', 'cursor'), 'ns-resize');
  await t.dragBy(at, 0, -20); eq(await value(), 50, 'two pixels for each step'); eq(await told(), [[40, 50]]); eq(await t.run(() => document.querySelector('#a').shadowRoot.querySelector('.typed input')), null, 'a drag types nothing');
  await t.dragBy(at, -20, 0); eq(await value(), 40, 'to the left is less');
  await t.dragBy(at, 0, -40, { keys: ['Shift'] }); eq(await value(), 42);
  await t.dragBy(at, 0, -40, { hold: true }); ok(await value() > 50); await t.key('Escape'); eq(await value(), 42); await t.page.mouse.up(); await t.wait(40); eq((await told()).length, 3, 'what was put back tells nothing');
  await t.dragBy(at, 0, 200, { hold: true }); eq(await value(), 0); await t.page.mouse.move(at.x, at.y + 194); eq(await value(), 5, 'the way back from an end answers at once'); await t.page.mouse.up(); clean();
});
test('a click on the number beside a line types, and one with the name in it, of a range or that is off is not dragged', async () => {
  await t.put(NUMBER() + NUMBER('inside', 'b') + '<div style="width:320px"><pro-slider id="c" label="Band" low="20" high="70"></pro-slider></div>' + NUMBER('disabled', 'd'));
  await t.click('#a', '.typed'); await t.key('7', '5', 'Enter'); eq(await t.get('#a', 'value'), 75); eq((await t.said('change')).length, 1);
  await t.click('#a', '.typed'); const n = await t.at('#a', '.typed'); await t.dragBy(n, 0, -40); eq(await t.get('#a', 'value'), 75, 'what is typed in is marked and not dragged'); await t.key('Escape');
  for (const [id, part] of [['b', 'value'], ['c', 'high'], ['d', 'value']]) { const was = await t.get(`#${id}`, part); await t.dragBy(await t.at(`#${id}`, '.typed'), 0, -40); eq(await t.get(`#${id}`, part), was, id); } clean();
});
// A panel is read down: its names on one line, what they name on a second close to it.
const PANEL = '<div style="width:420px"><pro-field id="a" label="Width" value="40" unit="px" note="of the picture"></pro-field><pro-slider id="b" label="Opacity" value="100" unit="%"></pro-slider><pro-row label="Speed"><pro-field id="c" bare value="2" unit="×"></pro-field></pro-row><pro-row label="Corners"><pro-slider id="d" bare label="Corners" value="12" unit="px"></pro-slider></pro-row><pro-row label="Shape"><pro-select id="e" value="Wide" options="Wide,Tall"></pro-select></pro-row></div>';
test('every number of a panel begins where its controls begin, close to its name, with what it is a number of right behind it', async () => {
  await t.put(PANEL); await t.wait(80);
  const figures = ([sel, part]) => t.run(([s, p]) => { const q = document.querySelector(s).shadowRoot, at = q.querySelector(p), i = at.querySelector?.('input'), r = document.createRange(); if (i) { const b = i.getBoundingClientRect(), pad = parseFloat(getComputedStyle(i).paddingLeft); return { l: b.left + pad, r: b.right - parseFloat(getComputedStyle(i).paddingRight) }; } r.selectNodeContents(at); const b = r.getBoundingClientRect(); return { l: b.left, r: b.right }; }, [sel, part]);
  const [a, b, c, d] = await Promise.all([['#a', '.num'], ['#b', '.typed'], ['#c', '.num'], ['#d', '.typed']].map(figures)), edge = (await t.at('#e')).l;
  for (const [id, one] of Object.entries({ a, b, c, d })) { near(one.l, a.l, 1.5); ok(one.l - edge > 0 && one.l - edge < 12, `${id} begins ${one.l - edge} behind the controls`); }
  for (const id of ['#a', '#c']) { const unit = await t.at(id, '.unit'), num = await t.at(id, '.num'); ok(unit.l - num.r <= 1, `${id}: its unit is ${unit.l - num.r} behind it`); } const box = await t.at('#a', '.box'), note = await t.at('#a', '.note'); near(box.w, 72); ok(note.l - box.r < 10, `the words after it are ${note.l - box.r} behind it`); clean();
});
test('beside its name a slider has its number first and then its line, and every line over another begins where the boxes end', async () => {
  await t.put(`<div style="width:300px;--pro-field-room:90px">${FIELD()}<pro-slider id="b" label="Exposure" min="-4" max="4" step="0.01" unit="EV"></pro-slider><pro-slider id="c" label="Tint" min="-100"></pro-slider></div><div style="width:300px"><pro-slider id="d" bare label="Tint" min="-100"></pro-slider></div>`);
  const box = await t.at('#a', '.box'), begins = await Promise.all(['b', 'c'].map(async (id) => (await t.at(`#${id}`, '.track')).l)); for (const l of begins) { near(l, begins[0]); ok(l - box.r >= 0 && l - box.r < 8, String(l - box.r)); }
  const alone = [await t.at('#d', '.track'), await t.at('#d', '.typed')]; ok(alone[1].l >= alone[0].r, 'without a name its number is behind its line'); clean();
});
test('why a slider is off is said where its number stood, and the line gives way to it', async () => {
  await t.put('<div style="width:300px"><pro-slider id="a" label="Start" value="40" unit="%" disabled why="Turn it on first"></pro-slider></div>'); await t.wait(80); const why = await t.at('#a', '.typed .why'), track = await t.at('#a', '.track'), at = await t.at('#a', '.typed');
  ok(why.l - at.l < 12, String(why.l - at.l)); ok(track.l >= why.r, `${track.l} and ${why.r}`); clean();
});
test('a press beside the figures of a field that is typed in leaves the cursor in it', async () => {
  await t.put(`<div ${PAD}>${FIELD()}</div>`); await t.focus('#a'); await t.key('5'); const box = await t.at('#a', '.box'); await t.page.mouse.click(box.r - 4, box.y); eq(await t.get('#a', 'editing'), true); await t.key('0', 'Enter'); eq(await t.get('#a', 'value'), 50); clean();
});
test('both ends of a range have the name the page gives it', async () => {
  await t.put('<pro-slider id="a" aria-label="Loop" low="20" high="70"></pro-slider>'); eq([await said('#a', '.first', 'aria-label'), await said('#a', '.last', 'aria-label')], ['Loop, from', 'Loop, to']); clean();
});

// A field.
const FIELD = (how = '', id = 'a') => `<pro-field id="${id}" label="Width" value="40" default="40" min="0" max="200" unit="px" ${how}></pro-field>`, numbers = (text) => text.match(/[\d.]+/g).slice(0, 3).map(Number);
test('a field in the hand has the accent round it, as a knob has', async () => {
  await t.put(`<div ${PAD}>${FIELD()}</div>`); await t.drag(await t.at('#a', 'input'), { x: 200, y: 50 }, { hold: true }); eq(numbers(await t.style('#a', '.box', 'borderTopColor')), await t.colour('accent')); await t.page.mouse.up(); clean();
});
test('a field that is off or only read has the ring of any other when it is reached', async () => {
  await t.put(`<div ${PAD}>${FIELD()}${FIELD('readonly', 'b')}${FIELD('disabled why="Locked by Anna"', 'c')}</div>`); const seen = [];
  for (const id of ['a', 'b', 'c']) { await t.focus(`#${id}`); await t.key('Shift'); seen.push([await t.style(`#${id}`, '.box', 'borderTopColor'), await t.style(`#${id}`, '.box', 'boxShadow')]); } eq(seen[1], seen[0]); eq(seen[2], seen[0]); clean();
});
test('a number has the room its page gives numbers, where the controls of its row begin, and what is wrong with it has the whole column', async () => {
  await t.put(`<div style="width:300px;--pro-field-room:90px">${FIELD()}${FIELD('', 'b')}</div><div style="width:300px">${FIELD('', 'c')}${FIELD('bare', 'd')}</div>`); const [a, c, d] = await Promise.all(['a', 'c', 'd'].map((id) => t.at(`#${id}`, '.box'))); near(a.w, 90); near(c.w, 72); near(a.l, c.l); near(d.w, 300, 2);
  await t.run(() => { document.querySelector('#b').read = () => 'A width is from 0 to 200 of the picture'; }); await t.focus('#b'); await t.key('7', 'Enter'); const said = await t.at('#b', '.under'); ok(said.w > 150, String(said.w)); clean();
});
test('a slider of an app whose own help says why it is off keeps its number, and is told why all the same', async () => {
  const one = (id, how) => `<div style="width:300px"><pro-slider id="${id}" label="Start" value="40" unit="%" disabled why="Turn it on first" ${how}></pro-slider></div>`; await t.put(one('a', '') + one('b', 'hides-why')); await t.wait(60);
  const words = (sel) => t.run((s) => document.querySelector(s).shadowRoot.querySelector('.typed .why')?.textContent ?? null, sel); eq([await words('#a'), await words('#b')], ['Turn it on first', null]); eq(await t.page.getByRole('slider', { name: 'Start' }).last().getAttribute('aria-description'), 'Turn it on first'); clean();
});
test('a field whose number is written another way keeps its unit behind it, and one that is written with it has it once', async () => {
  await t.put(FIELD() + FIELD('', 'b')); await t.run(() => { document.querySelector('#a').format = (v) => v.toFixed(1); document.querySelector('#b').format = (v) => `${v} px`; }); await t.wait(40);
  const seen = (sel) => t.run((s) => { const q = document.querySelector(s).shadowRoot; return [q.querySelector('input').value, q.querySelector('.unit').textContent, document.querySelector(s).text]; }, sel); eq([await seen('#a'), await seen('#b')], [['40.0', 'px', '40.0 px'], ['40 px', '', '40 px']]);
  await t.focus('#a'); await t.key('7', '5', 'Enter'); eq(await t.get('#a', 'value'), 75); clean();
});
test('the box in front of a field that is off is as quiet as the field', async () => {
  await t.put(FIELD('leaves disabled') + FIELD('leaves own disabled', 'b')); const line = await t.colour('line'); eq(await edge('#a', '.sets i'), line); eq(numbers(await t.style('#b', '.sets i', 'backgroundColor')), line); clean();
});
test('a hand that is down on a plus or a keyframe button of a field is seen', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put(`<div ${PAD}>${FIELD('steps keyframe="here"')}</div>`);
    for (const part of ['.more', '.diamond']) { const p = await t.at('#a', part), at = [[p.l + 5, p.t + 5]]; await t.page.mouse.move(p.x, p.y); await t.wait(150); const [over] = await t.colours(at); await t.page.mouse.down(); await t.wait(150); const [down] = await t.colours(at); await t.page.mouse.up(); ok(!alike(over, down, 8), `${scheme} ${part}: ${over} and ${down}`); }
  }
  clean();
});
test('what stands for no number stays in an empty field until one is typed', async () => {
  await t.put(`<div ${PAD}>${FIELD('placeholder="Auto"')}</div>`); await t.focus('#a'); await t.key('Delete'); const shown = () => t.run(() => { const i = document.querySelector('#a').shadowRoot.querySelector('input'); return [i.matches(':placeholder-shown') && i.placeholder, getComputedStyle(i.parentElement.nextElementSibling).display]; }); eq(await shown(), ['Auto', 'none']); await t.key('5'); eq((await shown())[0], false); ok((await shown())[1] !== 'none');
  await t.key('Delete', 'Backspace', 'Enter'); eq(await t.get('#a', 'mixed'), true); eq((await t.said('release')).at(-1).changed, true); clean();
});
test('a finger has 44 points of a field, and what a hand reads of its use is so there', async () => {
  await finger(true); await t.put(`<div ${PAD}>${FIELD()}</div>`); await t.wait(60); const tall = await reach('#a', '.box', 'down'); await finger(false); ok(tall >= 43.5, String(tall));
  const lines = (el) => t.run(([s]) => ui.ProField.help.mouse.filter(([, what, is]) => what === 'Back to the default' && (!is || is(document.querySelector(s)))).map(([how]) => how), [el]);
  await t.put(FIELD() + FIELD('bare', 'b')); eq([await lines('#a'), await lines('#b')], [['Double-click the name'], ['⌥ click']]);
  await t.set('#a', { value: 60 }); await t.double('#a', '.name'); eq(await t.get('#a', 'value'), 40); await t.set('#b', { value: 60 }); await t.page.keyboard.down('Alt'); await t.click('#b', 'input'); await t.page.keyboard.up('Alt'); eq(await t.get('#b', 'value'), 40); clean();
});

// A pad.
const PADS = (how = '', more = '') => `<pro-pad id="a" label="Tone" label-x="Drive" label-y="Air" x="20" y="-30" default-x="0" default-y="0" ${how} style="${more}"></pro-pad>`;
test('the name of a pad and that of its first number are never read as one, at any width', async () => {
  for (const size of ['mouse', 'finger']) {
    await finger(size === 'finger');
    for (let w = 150; w <= 260; w += 10) {
      await t.put(PADS('', `width:${w}px`)); await t.wait(20);
      const { level, far, own } = await t.run(() => { const root = document.querySelector('#a').shadowRoot, box = (s) => { const g = document.createRange(); g.selectNodeContents(root.querySelector(s)); return g.getBoundingClientRect(); }, [name, x, n] = [box('.label'), box('.one.x .axis'), box('.one.x .n')]; return { level: Math.abs(name.top - x.top) < 8, far: x.left - name.right, own: n.left - x.right }; });
      ok(!level || far >= 2 * own, `${size}, ${w}: ${far} from the name and ${own} from its number`);
    }
  }
  await finger(false); clean();
});
test('each number of a pad is called by the pad and by its own name', async () => {
  await t.put(`<div ${PAD}>${PADS()}<pro-pad id="b" aria-label="Light" round angle="40" distance="0.6"></pro-pad></div>`); eq([await said('#a', '.one.x .typed', 'aria-label'), await said('#a', '.one.y .typed', 'aria-label')], ['Tone, Drive 20', 'Tone, Air −30']); eq(await said('#b', '.hand.x', 'aria-label'), 'Light, Angle');
  await t.click('#a', '.one.y .typed'); eq(await said('#a', '.typed input', 'aria-label'), 'Tone, Air, type a value'); clean();
});
test('a pad answers the pointer and the hand, and one that is off does not', async () => {
  await t.put(`<div ${PAD}>${PADS()}</div>`); const p = await t.at('#a', '.pad'), line = async () => numbers(await t.style('#a', '.pad', 'borderTopColor')); await t.page.mouse.move(p.x, p.y); await t.wait(150); eq(await line(), await t.colour('text')); await t.page.mouse.down(); await t.wait(150); eq(await line(), await t.colour('accent')); await t.page.mouse.up(); await t.set('#a', { disabled: true }); await t.wait(150); eq(await line(), await t.colour('line')); clean();
});
test('a run of keys on a pad is taken hold of before it moves, is one change, and says that it changed', async () => {
  await t.put(PADS()); await t.focus('#a'); await t.key('ArrowRight', 'ArrowRight', 'ArrowUp'); await t.wait(700); eq(await t.order(), ['grab', 'input', 'input', 'input', 'change', 'release']); eq((await t.said('grab'))[0].value, { x: 20, y: -30 }); eq((await t.said('release'))[0].changed, true);
  await t.set('#a', { x: 100 }); await t.run(() => { window.said = []; }); await t.key('ArrowRight'); await t.wait(700); eq(await t.order(), ['grab', 'release']); clean();
});

test('why a number was not taken goes when another one comes from elsewhere, and not from under what is being typed', async () => {
  await t.put('<pro-field id="a" label="Start" value="4" min="0" max="9" controlled></pro-field>'); const under = () => said_('#a'), said_ = (sel) => t.run((s) => { const r = document.querySelector(s).shadowRoot; return [r.querySelector('.under').textContent, r.querySelector('input').getAttribute('aria-invalid'), r.querySelector('input').value]; }, sel);
  await t.focus('#a'); await t.page.keyboard.type('later'); await t.key('Enter'); ok((await under())[0].includes('is not a number')); await t.set('#a', { value: 4 }); await t.wait(30); ok((await under())[0] !== '', 'the same number is no other');
  await t.set('#a', { value: 6 }); await t.wait(30); eq(await under(), ['', 'false', '6']);
  await t.page.keyboard.type('later'); await t.set('#a', { value: 7 }); await t.wait(30); eq([(await under())[1], (await under())[2]], ['true', 'later']); await t.key('Tab'); ok((await under())[0].includes('is not a number')); clean();
});

// An icon.
test('the i of info and the mark of help have their dots', async () => {
  await sharp(); await t.put(`<div ${PAD}><pro-icon id="a" name="info"></pro-icon><pro-icon id="b" name="help"></pro-icon></div>`); const at = async (id, y) => { const p = await t.at(id); return [p.l + p.w / 2, p.t + p.h * y / 16]; }, ink = await t.colour('text'), ground = await t.colour('ground');
  const [i, between, mark] = await t.colours([await at('#a', 4.8), await at('#a', 6.4), await at('#b', 11.4)], 0.5, 0.5); ok(alike(i, ink, 40), String(i)); ok(alike(mark, ink, 40), String(mark)); ok(!alike(between, ink, 60), `${between}, on ${ground}`); clean();
});
test('an icon is named by its label or by the page, and loses only the name that it wrote itself', async () => {
  await t.put('<pro-icon id="a" name="mic" aria-label="Microphone"></pro-icon><pro-icon id="b" name="mic" label="Voice"></pro-icon>'); const of = () => t.run(() => ['a', 'b'].map((id) => ['role', 'aria-label', 'aria-hidden'].map((n) => document.getElementById(id).getAttribute(n))));
  eq(await of(), [['img', 'Microphone', null], ['img', 'Voice', null]]); await t.set('#a', { name: 'speaker' }); await t.set('#b', { label: '' }); await t.wait(30); eq(await of(), [['img', 'Microphone', null], [null, null, 'true']]); await t.set('#b', { label: 'Voice' }); await t.wait(30); eq((await of())[1], ['img', 'Voice', null]); clean();
});
test('a number that is set larger for a page is as large while it is typed', async () => {
  await t.put('<div style="--pro-number-size:13px;padding:20px"><pro-field id="a" label="Pause" value="0.3"></pro-field></div>'); const size = () => t.style('#a', 'input', 'fontSize'), rest = await size();
  await t.run(() => document.querySelector('#a').focus()); await t.key('Enter'); ok(await t.run(() => document.querySelector('#a').hasAttribute('editing'))); eq([rest, await size()], ['13px', '13px']); clean();
});
test('the room beside a number as wide as its figures is the page’s: a press there is not the number’s, and what is said under it still has the width', async () => {
  await t.put('<div style="padding:20px;width:400px"><pro-field id="a" bare chars="5" label="Pause" min="0" max="3" step="0.1" value="0.3"></pro-field><pro-field id="b" bare label="Pause" value="0.3"></pro-field></div>'); await t.wait(40);
  const host = await t.at('#a'), box = await t.at('#a', '.box'), under = (x, y) => t.run(([x, y]) => document.elementFromPoint(x, y).id, [x, y]); ok(box.r < host.r - 200, `${box.r} of ${host.r}`);
  eq([await under(box.r - 4, box.y), await under(box.r + 40, box.y), await under(host.r - 4, box.y)], ['a', '', '']); await t.page.mouse.click(box.r + 40, box.y); await t.wait(40); eq(await t.run(() => document.activeElement.localName), 'body');
  await t.click('#a', '.box'); eq(await t.run(() => document.activeElement.id), 'a'); await t.key('ControlOrMeta+a'); await t.page.keyboard.type('nine'); await t.key('Enter'); await t.wait(60); near((await t.at('#a', '.under')).r, host.r); eq(await under(host.r - 4, (await t.at('#a', '.under')).y), 'a');
  const wide = await t.at('#b', '.box'); eq(await under(wide.r - 4, wide.y), 'b'); clean();
});
test('a number that changes leaves the unit behind it alone, so the box is not measured anew at every step of a drag', async () => {
  await t.put('<pro-field id="a" label="Width" min="0" max="2000" value="40" unit="%"></pro-field><pro-field id="b" label="Cut" min="20" max="20000" value="900" unit="Hz"></pro-field>');
  const same = (id, v) => t.run(async ([id, v]) => { const el = document.getElementById(id), unit = el.shadowRoot.querySelector('.unit'), node = unit.firstChild; el.value = v; await new Promise(requestAnimationFrame); return [unit.firstChild === node, unit.textContent]; }, [id, v]);
  eq(await same('a', 60), [true, '%']); eq(await same('b', 1500), [false, 'kHz']); clean();
});

test('the arrow that puts a number back stands beside several that differ, and gives them all the usual one', async () => {
  await t.put('<pro-field id="a" label="Width" value="50" default="50" mixed></pro-field><pro-slider id="b" label="Opacity" value="30" default="100" mixed></pro-slider><pro-field id="c" label="Left" value="50" mixed></pro-field>');
  const dot = (id) => t.run((s) => getComputedStyle(document.querySelector(s).shadowRoot.querySelector('.dot')).visibility, id);
  eq([await dot('#a'), await dot('#b'), await dot('#c')], ['visible', 'visible', 'hidden']);
  for (const id of ['#a', '#b']) await t.run((s) => document.querySelector(s).shadowRoot.querySelector('.dot').click(), id);
  eq([await t.get('#a', 'mixed'), await t.get('#a', 'value'), await t.get('#b', 'mixed'), await t.get('#b', 'value')], [false, 50, false, 100]);
  eq((await t.said('change')).map(({ from, to }) => ({ from, to })), [{ from: null, to: 50 }, { from: null, to: 100 }]); clean();
});

test('several that differ are one once the app says so, also at the number that was shown, and stay several until it does', async () => {
  await t.put('<pro-field id="a" label="Width" value="50" mixed controlled></pro-field><pro-field id="b" label="Width" value="50" mixed controlled></pro-field>');
  await t.run(() => { document.querySelector('#a').addEventListener('change', (e) => { e.currentTarget.mixed = false; }); document.querySelector('#b').addEventListener('change', (e) => { e.currentTarget.value = e.detail.to; }); });
  const type = async (id, text) => { await t.focus(id); await t.page.keyboard.type(text); await t.key('Enter'); await t.wait(30); return t.run((s) => { const { value, mixed } = document.querySelector(s); return [value, mixed]; }, id); };
  eq(await type('#a', '50'), [50, false]); eq(await type('#b', '70'), [70, true]); clean();
});
