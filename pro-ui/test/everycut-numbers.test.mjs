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
  await t.put(`<div ${PAD}>${FIELD('placeholder="Auto"')}</div>`); await t.focus('#a'); await t.key('Delete'); const shown = () => t.run(() => { const i = document.querySelector('#a').shadowRoot.querySelector('input'); return [i.matches(':placeholder-shown') && i.placeholder, getComputedStyle(i.nextElementSibling).display]; }); eq(await shown(), ['Auto', 'none']); await t.key('5'); eq((await shown())[0], false); ok((await shown())[1] !== 'none');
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

// An icon.
test('the i of info and the mark of help have their dots', async () => {
  await sharp(); await t.put(`<div ${PAD}><pro-icon id="a" name="info"></pro-icon><pro-icon id="b" name="help"></pro-icon></div>`); const at = async (id, y) => { const p = await t.at(id); return [p.l + p.w / 2, p.t + p.h * y / 16]; }, ink = await t.colour('text'), ground = await t.colour('ground');
  const [i, between, mark] = await t.colours([await at('#a', 4.8), await at('#a', 6.4), await at('#b', 11.4)], 0.5, 0.5); ok(alike(i, ink, 40), String(i)); ok(alike(mark, ink, 40), String(mark)); ok(!alike(between, ink, 60), `${between}, on ${ground}`); clean();
});
test('an icon is named by its label or by the page, and loses only the name that it wrote itself', async () => {
  await t.put('<pro-icon id="a" name="mic" aria-label="Microphone"></pro-icon><pro-icon id="b" name="mic" label="Voice"></pro-icon>'); const of = () => t.run(() => ['a', 'b'].map((id) => ['role', 'aria-label', 'aria-hidden'].map((n) => document.getElementById(id).getAttribute(n))));
  eq(await of(), [['img', 'Microphone', null], ['img', 'Voice', null]]); await t.set('#a', { name: 'speaker' }); await t.set('#b', { label: '' }); await t.wait(30); eq(await of(), [['img', 'Microphone', null], [null, null, 'true']]); await t.set('#b', { label: 'Voice' }); await t.wait(30); eq((await of())[1], ['img', 'Voice', null]); clean();
});
