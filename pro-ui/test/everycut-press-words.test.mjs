// What a close look at what is written in, searched and chosen from found, each held by what is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, ok = assert.ok, clean = () => eq(t.errors, []);
const as = (scheme, scale = 1) => t.run(([s, n]) => { document.documentElement.dataset.proScheme = s; document.documentElement.style.setProperty('--pro-scale', n); }, [scheme, scale]);
const sharp = (scheme = 'graphite', more = {}) => t.open({ deviceScaleFactor: 2, ...more }).then(() => as(scheme));
const down = async (sel, part) => { const p = await t.at(sel, part); await t.page.mouse.move(p.x, p.y); await t.wait(120); await t.page.mouse.down(); await t.wait(120); return p; };
const inside = (sel, fn, arg) => t.run(([s, f, a]) => (0, eval)(`(${f})`)(document.querySelector(s).shadowRoot, a), [sel, String(fn), arg]);
const rgb = (text) => text.match(/[\d.]+/g).slice(0, 3).map(Number);
const finger = (on) => t.run((is) => { if (is) document.documentElement.dataset.proSize = 'finger'; else delete document.documentElement.dataset.proSize; }, on);

// Something written.
test('a text that is busy turns its ring, and the words for it stay in its frame', async () => {
  await t.put('<div style="width:240px"><pro-text id="a" bare label="Title" value="First cut" busy></pro-text><pro-text id="b" bare label="Title" value="First cut" busy="Checking the name of the whole film"></pro-text></div>');
  for (const id of ['a', 'b']) { const ring = await t.at(`#${id}`, '.turn'), frame = await t.at(`#${id}`, '.frame'); ok(ring.w > 0 && ring.r < frame.r, id); }
  const words = await t.at('#b', '.doing'), ring = await t.at('#b', '.turn'), frame = await t.at('#b', '.frame'); ok(ring.r <= words.l && words.r <= frame.r, `${words.l} to ${words.r}`); eq(await t.style('#b', '.doing', 'textOverflow'), 'ellipsis'); clean();
});
test('a text that is off and reached has the ring of any other, and does not look as if it could be written in', async () => {
  await sharp(); await t.put('<div style="padding:20px;width:240px"><pro-text id="a" bare label="Title" value="First cut" disabled why="Locked by Anna"></pro-text><pro-text id="b" bare label="Title" value="First cut"></pro-text></div>');
  await t.key('Tab'); const at = await t.at('#a', '.in'); eq(await t.style('#a', '.in', 'cursor'), 'default'); const [chosen] = await t.colours([[at.l + 7, at.t + 5]]); ok(!alike(chosen, await t.colour('accent'), 60), String(chosen));
  const ring = await t.style('#a', '.frame', 'boxShadow'), edge = await t.style('#a', '.frame', 'borderTopColor'); eq(rgb(edge), await t.colour('accent')); await t.focus('#b'); eq(await t.style('#b', '.frame', 'boxShadow'), ring); clean();
});
test('the ring of a text is round the field while that has the focus, and round its button alone when that has it', async () => {
  await t.put('<pro-text id="a" label="Key" secret value="sk-1"></pro-text>'); await t.key('Tab'); ok(await t.style('#a', '.frame', 'boxShadow') !== 'none');
  await t.key('Tab'); eq(await t.style('#a', '.frame', 'boxShadow'), 'none'); eq(await t.style('#a', '.eye', 'outlineStyle'), 'solid'); clean();
});
test('a hand that is down on a button in a text is seen', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<div style="padding:20px;width:240px;display:grid;gap:8px"><pro-text id="a" label="Key" secret value="sk-1"></pro-text><pro-text id="b" label="Key" copy value="sk-1"></pro-text><pro-text id="c" label="Ask" enter="send" value="Cut"></pro-text><pro-search id="d" value="anna"></pro-search></div>');
    for (const [id, part] of [['a', '.eye'], ['b', '.copy'], ['c', '.go'], ['d', '.clear']]) { const p = await t.at(`#${id}`, part), corner = [[p.l + 5, p.t + 5]]; await t.page.mouse.move(p.x, p.y); await t.wait(120); const [over] = await t.colours(corner); await t.page.mouse.down(); await t.wait(120); const [held] = await t.colours(corner); ok(!alike(over, held, 8), `${scheme} ${part}: ${over} and ${held}`); await t.page.mouse.move(5, 300); await t.page.mouse.up(); }
  }
  clean();
});
test('how many letters are left stands under several lines, which keep their width as it comes', async () => {
  await t.put('<div style="width:240px"><pro-text id="a" bare label="Notes" lines="2" max="20" value="Anna walks into"></pro-text></div>'); const before = await t.at('#a', '.in'); await t.focus('#a'); await t.key('End', 'x', 'y'); await t.wait(30);
  const after = await t.at('#a', '.in'), count = await t.at('#a', '.count'), frame = await t.at('#a', '.frame'); ok(count.w > 0); near(after.w, before.w); ok(count.t >= after.b - 1 && count.b <= frame.b, `${count.t} under ${after.b}`); near(frame.r - count.r, count.l < frame.l ? 0 : 1); clean();
});
test('what is said beside a text is left out where the text has no room, and its sign stays', async () => {
  await t.put('<pro-text id="a" bare label="Id" copy value="8f2c-11aa" style="width:90px"></pro-text><pro-text id="b" bare label="Title" busy="Saving it" value="First cut" style="width:80px"></pro-text>'); await t.click('#a', '.copy'); await t.wait(60);
  for (const [id, part] of [['a', '.copy .icon'], ['b', '.turn']]) { const sign = await t.at(`#${id}`, part), frame = await t.at(`#${id}`, '.frame'); ok(sign.w > 0 && sign.r < frame.r, `${id}: ${sign.r} in ${frame.r}`); eq((await t.at(`#${id}`, '.doing')).w, 0); ok((await t.at(`#${id}`, '.in')).w > 40, id); }
  clean();
});
test('a text with nothing said beside it is drawn without the page being laid out for it', async () => {
  const asked = (html) => t.run((h) => {
    const real = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth'); let n = 0;
    Object.defineProperty(Element.prototype, 'clientWidth', { ...real, get() { n += 1; return real.get.call(this); } });
    document.body.innerHTML = h; document.querySelector('#a').draw?.(); Object.defineProperty(Element.prototype, 'clientWidth', real); return n;
  }, html);
  eq(await asked('<pro-text id="a" bare label="Title" value="First cut"></pro-text>'), 0); ok(await asked('<pro-text id="a" bare label="Title" value="First cut" busy="Saving it"></pro-text>') > 0); clean();
});
test('a field of several lines is drawn without the page being laid out for it, and is as high as its words from its fewest lines to its most', async () => {
  const LINE = 'One line. '.repeat(3);
  eq(await t.run((h) => {
    const real = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight'); let n = 0;
    Object.defineProperty(Element.prototype, 'scrollHeight', { ...real, get() { n += 1; return real.get.call(this); } });
    document.body.innerHTML = h; document.querySelector('#a').draw?.(); Object.defineProperty(Element.prototype, 'scrollHeight', real); return n;
  }, `<pro-text id="a" bare lines="1" enter="line" most="4" label="Words" value="${LINE}" style="width:400px"></pro-text>`), 0);
  const high = async () => (await t.at('#a', '.in')).h, one = await high(), leading = parseFloat(await t.style('#a', '.in', 'lineHeight'));
  const more = []; for (const lines of [2, 4, 9]) { await t.set('#a', { value: Array(lines).fill('A').join('\n') }); await t.wait(30); more.push(Math.round((await high() - one) / leading)); }
  eq(more, [1, 3, 3]); ok(await inside('#a', (root) => root.querySelector('.in').scrollHeight > root.querySelector('.in').clientHeight));
  await t.set('#a', { value: '', lines: 3 }); await t.wait(30); eq(Math.round((await high() - one) / leading), 2); clean();
});
test('a finger has 44 points of a field and of each button in it', async () => {
  await finger(true); await t.put('<div style="padding:60px;width:260px;display:grid;gap:60px"><pro-text id="a" label="Title"></pro-text><pro-text id="b" label="Key" copy value="sk-1"></pro-text><pro-search id="c" value="anna"></pro-search></div>'); await t.wait(60);
  const tall = await t.run(() => [['a', '.frame'], ['b', '.copy'], ['c', '.clear']].map(([id, part]) => { const el = document.getElementById(id), p = el.shadowRoot.querySelector(part), r = p.getBoundingClientRect(); let n = 0; for (let y = r.top - 10; y < r.bottom + 10; y += 0.5) if (p.contains(el.shadowRoot.elementFromPoint(r.left + r.width / 2, y))) n += 0.5; return n; }));
  await finger(false); ok(Math.min(...tall) >= 43.5, String(tall)); clean();
});
test('the space that a page gives between its words is in what is pressed, chosen and written in as it is in its text', async () => {
  const parts = { b: 'button', g: 'button', s: 'button', c: 'button', t: '.in', n: '.in', q: '.in' };
  await t.put(`<div style="word-spacing:3px;width:300px"><p id="p">Cut to it</p><pro-button id="b">Cut to it</pro-button><pro-segment id="g" label="View"><pro-item value="a">Cut to it</pro-item><pro-item value="b">Both</pro-item></pro-segment>
    <pro-select id="s" label="Track" value="a"><pro-item value="a">The first one</pro-item></pro-select><pro-check id="c">Keep the sound</pro-check><pro-text id="t" bare label="Title" value="The first cut"></pro-text><pro-text id="n" bare label="Notes" lines="2" value="The first cut"></pro-text><pro-search id="q" value="anna walks"></pro-search></div>`);
  for (const [id, part] of Object.entries(parts)) { const said = await t.run(([i, s]) => { const at = document.getElementById(i), el = at.shadowRoot.querySelector(s) ?? at; return getComputedStyle(el).wordSpacing; }, [id, part]); eq(said, '3px', id); }
  clean();
});
test('a name that is cut in its middle has room for the space that the page gives between its words', async () => {
  await t.put('<div style="word-spacing:6px"><pro-chip id="a" style="width:150px" label="An interview in the old town with Anna B.mov"></pro-chip></div>'); await t.wait(60);
  const [text, over] = await t.run(() => { const all = [...document.querySelector('#a').shadowRoot.querySelectorAll('*')], el = all.find((x) => !x.children.length && x.textContent.includes('…')); return [el?.textContent, el ? el.scrollWidth - el.clientWidth : null]; });
  ok(text?.endsWith('.mov'), String(text)); ok(over <= 0, `${text}: ${over} too wide`); clean();
});

// Something searched.
const MEDIA = `<pro-list id="l" label="Media">${['Interview with Anna', 'Kitchen', 'Anna alone', 'Street'].map((x, i) => `<pro-line value="v${i}" label="${x}"></pro-line>`).join('')}</pro-list>`, left = () => t.run(() => [...document.querySelectorAll('pro-line')].filter((x) => !x.hidden).length);
test('a search that has no room leaves out how many were found, then its drawing, and keeps its cross inside', async () => {
  for (const [w, count, glass] of [[200, true, true], [120, false, true], [80, false, false]]) {
    await t.put(`<pro-search id="a" value="anna" count="3/40" style="width:${w}px"></pro-search>`); const at = await t.at('#a', '.clear'), frame = await t.at('#a', '.frame'); ok(at.r <= frame.r + 1, `${w}: ${at.r} in ${frame.r}`);
    eq([(await t.at('#a', '.count')).w > 0, (await t.at('#a', '.glass')).w > 0], [count, glass], String(w)); ok((await t.at('#a', '.in')).w > 24, String(w));
  }
  clean();
});
test('what the app sets a search to is found in its list as what is typed is', async () => {
  // With nothing after it to go to, Tab comes back to the search in WebKit.
  await t.put(`<pro-search id="a" for="l"></pro-search>${MEDIA}<button>Next</button>`); await t.set('#a', { value: 'anna' }); await t.wait(30); eq([await left(), await t.get('#a', 'count')], [2, '2/4']);
  await t.focus('#a'); await t.key('End', 'z'); await t.wait(30); eq(await left(), 0); await t.key('Tab'); await t.set('#a', { value: '' }); await t.wait(30); eq([await left(), await t.get('#a', 'count')], [4, '']); clean();
});
test('how many were found is told once the hand rests', async () => {
  await t.put(`<pro-search id="a" for="l"></pro-search>${MEDIA}`); await t.focus('#a'); await t.page.keyboard.type('anna', { delay: 30 }); const told = () => t.run(() => document.querySelector('[aria-live]')?.textContent ?? ''); eq(await told(), ''); await t.wait(800); eq(await told(), '2 found'); clean();
});

// One of a few that need a sentence.
const KEEP = (how = '', second = '') => `<pro-options id="a" label="Keep" value="all" ${how}><pro-option id="o1" value="all" note="Every take, also the ones you did not use.">Everything</pro-option><pro-option id="o2" value="used" note="Only what is on the timeline." ${second}>What is used</pro-option></pro-options>`;
test('an option that is off is quiet in all of it but for why, and the chosen one is still told apart', async () => {
  await t.put(KEEP('', 'disabled')); const off = await t.colour('off'); eq(rgb(await t.style('#o2', '.note', 'color')), off); eq(rgb(await t.style('#o1', '.note', 'color')), await t.colour('muted'));
  await t.put(KEEP('', 'disabled why="Nothing there yet"')); eq(rgb(await t.style('#o2', '.note', 'color')), await t.colour('muted'));
  await t.put(KEEP('disabled')); eq(rgb(await t.style('#o1', '.note', 'color')), off); eq(rgb(await t.style('#o1', '.ring', 'backgroundColor')), await t.colour('line')); eq(await t.style('#o1', null, 'backgroundColor'), 'rgba(0, 0, 0, 0)'); clean();
});
test('why all the options are off stands under their name, and goes with it', async () => {
  await t.put(KEEP('disabled why="Locked by Anna"')); const shown = () => t.run(() => { const w = document.querySelector('#a').shadowRoot.querySelector('.why'); return w.checkVisibility() ? w.textContent : ''; }); eq(await shown(), 'Locked by Anna'); await t.set('#a', { disabled: false }); await t.wait(20); eq(await shown(), ''); clean();
});
test('an option has the ring of the library, and a hand that is down on it is seen', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put(`<div style="padding:20px;width:260px">${KEEP()}</div>`); await t.key('Tab'); eq([await t.style('#o1', null, 'outlineStyle'), rgb(await t.style('#o1', null, 'outlineColor'))], ['solid', await t.colour('accent')]);
    for (const id of ['o2', 'o1']) { const p = await t.at(`#${id}`, '.ring'), side = [[p.l + 3.5, p.y]]; await t.page.mouse.move(p.x, p.y); await t.wait(120); const [over] = await t.colours(side); await t.page.mouse.down(); await t.wait(120); const [held] = await t.colours(side); ok(!alike(over, held, 8), `${scheme} ${id}: ${over} and ${held}`); await t.page.mouse.move(5, 500); await t.page.mouse.up(); }
  }
  clean();
});
test('a long word in an option stays in its column', async () => {
  await t.put('<div style="width:200px"><pro-options id="a" label="Keep"><pro-option id="o1" value="a" note="Averyverylongwordthatgoesonandonwithoutanyspace">Anotherverylongwordthatgoesonandonwithoutaspace</pro-option></pro-options></div>');
  const box = await t.at('#a'); for (const part of ['.n', '.note']) { const p = await t.at('#o1', part); ok(p.r <= box.r, `${part}: ${p.r} in ${box.r}`); } ok((await t.at('#o1')).r <= box.r + 0.5); clean();
});

// A small thing with a name.
test('the ring of a chip goes round all of it, with its cross and its tick', async () => {
  await t.put('<div style="padding:20px"><pro-chip id="a" label="Interview" removable></pro-chip> <pro-chip id="b" label="Interview" proposed></pro-chip></div>');
  for (const id of ['a', 'b']) { await t.key('Tab'); eq([await t.style(`#${id}`, '.chip', 'outlineStyle'), await t.style(`#${id}`, '.main', 'outlineStyle')], ['solid', 'none'], id); } clean();
});
test('a hand that is down on a chip, on its cross or on its tick is seen, and not on one that is off', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<div style="padding:20px;display:flex;gap:12px"><pro-chip id="a" label="Interview" removable></pro-chip><pro-chip id="b" label="Interview" toggle on></pro-chip><pro-chip id="c" label="Interview" proposed></pro-chip><pro-chip id="d" label="Interview" removable disabled></pro-chip></div>');
    for (const [id, part, seen] of [['a', '.main', true], ['a', '.x', true], ['b', '.main', true], ['c', '.keep', true], ['d', '.main', false], ['d', '.x', false]]) {
      const p = await t.at(`#${id}`, part), side = part === '.main' ? [[p.l + 6, p.y]] : [[p.x, p.y - 5.5]]; await t.page.mouse.move(p.x, p.y); await t.wait(120); const [over] = await t.colours(side, 1, 1); await t.page.mouse.down(); await t.wait(120); const [held] = await t.colours(side, 1, 1); eq(!alike(over, held, 8), seen, `${scheme} ${id} ${part}: ${over} and ${held}`); await t.page.mouse.move(5, 300); await t.page.mouse.up();
    }
  }
  clean();
});
test('a chip that is off is quiet in its sign too, and offers no key that does nothing', async () => {
  await t.put('<pro-chip id="a" label="Take 3" state="failed" removable disabled why="Locked"></pro-chip>'); ok(Number(await t.style('#a', '.state', 'opacity')) < 1); eq(await inside('#a', (r) => r.querySelector('.main').getAttribute('aria-description')), 'Locked'); clean();
});
test('a chip that stands for some that are on and some that are off is not the one that is off', async () => {
  await t.put('<pro-chip id="a" label="Interview" toggle mixed></pro-chip><pro-chip id="b" label="Interview" toggle></pro-chip><pro-chip id="c" label="Interview" three mixed></pro-chip>'); const signed = (id) => inside(`#${id}`, (r) => Boolean(r.querySelector('.lead svg'))); eq([await signed('a'), await signed('b'), await signed('c')], [true, false, false]); clean();
});
test('a name in a chip that is too narrow for its two ends stops in an ellipsis', async () => {
  await t.put('<pro-chip id="a" label="Interview with Anna in the kitchen" removable style="max-width:90px"></pro-chip>'); const cut = await inside('#a', (r) => { const n = r.querySelector('.n'); return [n.scrollWidth > n.clientWidth || n.textContent.includes('…'), getComputedStyle(n).textOverflow]; }); eq(cut, [true, 'ellipsis']); clean();
});

// Pictures to choose from.
const TILES = (more = '', each = {}) => `<div style="padding:20px;width:330px"><pro-tiles id="g" label="Look" value="b" size="80" ${more}>${['a', 'b', 'c'].map((v) => `<pro-tile id="${v}" value="${v}" label="${v.toUpperCase()}" picture="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9'%3E%3Crect width='16' height='9' fill='white'/%3E%3C/svg%3E" ${each[v] ?? ''}></pro-tile>`).join('')}</pro-tiles></div>`;
test('tiles that are off stay there, quiet, and say why once over them all', async () => {
  await sharp(); await t.put(TILES('disabled')); await t.wait(100); eq(await inside('#g', (r) => [r.querySelector('.in').hidden, r.querySelector('.none').hidden]), [false, true]);
  const at = await t.at('#a', '.shot'), of = await t.at('#b', '.shot'); const [picture, edge] = await t.colours([[at.x, at.y], [of.x, of.t - 0.75]]); ok(picture[0] < 160, String(picture)); ok(!alike(edge, await t.colour('accent'), 40), String(edge));
  await t.put(TILES('disabled why="Locked by Anna"')); eq(await inside('#g', (r) => r.querySelector('.why').textContent), 'Locked by Anna'); await t.key('Tab'); eq(await t.focused(), 'pro-tile#b'); const p = await t.at('#a'); await t.run(() => { window.no = []; document.addEventListener('refused', (e) => window.no.push(e.detail.why)); }); await t.page.mouse.click(p.x, p.y); eq(await t.run(() => window.no), ['Locked by Anna']); eq(await t.get('#g', 'value'), 'b'); clean();
});
test('a tile that is off and says why keeps its picture in sight, and tiles that are all off have a full ring', async () => {
  const picture = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#2060ff"/></svg>')}`;
  await sharp('paper'); await t.put(`<div style="padding:20px;width:400px"><pro-tiles id="t" label="Looks" size="100"><pro-tile id="a" value="a" label="One" picture="${picture}" disabled why="Not in this plan"></pro-tile><pro-tile id="b" value="b" label="Two" disabled why="Not in this plan"></pro-tile></pro-tiles></div>`); await t.wait(200);
  const at = await t.at('#a', '.shot'), [seen] = await t.colours([[at.l + 6, at.t + 6]]); ok(seen[2] - seen[0] > 40, String(seen)); eq([await t.style('#a', '.off .icon', 'display'), await t.style('#b', '.off .icon', 'display')], ['none', 'block']);
  await t.put(`<pro-tiles id="t" label="Looks" size="100" disabled why="Pick a clip first"><pro-tile id="a" value="a" label="One" picture="${picture}"></pro-tile></pro-tiles>`); await t.wait(100); await t.key('Tab'); eq((await t.style('#a', '.shot', 'outlineColor')).match(/\d+/g).map(Number), await t.colour('text')); clean();
});
test('the picture of a tile has the ring of the focus, and a page that draws one round all that has it draws no second round the tile', async () => {
  await sharp(); await t.put(`<style>#page :focus-visible { outline: 1px solid red; }</style><div id="page">${TILES()}</div>`); await t.wait(100); await t.key('Tab'); eq(await t.focused(), 'pro-tile#b');
  eq([await t.style('#b', null, 'outlineStyle'), await t.style('#b', '.shot', 'outlineStyle')], ['none', 'solid']); clean();
});
test('a hand that is down on a tile is seen, and not on one that is off', async () => {
  await sharp(); await t.put(TILES('', { c: 'disabled' })); await t.wait(100);
  for (const [id, seen] of [['a', true], ['b', true], ['c', false]]) { const p = await t.at(`#${id}`, '.shot'); await t.page.mouse.move(p.x, p.y); await t.wait(120); const [over] = await t.colours([[p.x, p.y]]); await t.page.mouse.down(); await t.wait(120); const [held] = await t.colours([[p.x, p.y]]); eq(!alike(over, held, 8), seen, id); await t.page.mouse.move(5, 300); await t.page.mouse.up(); } clean();
});
test('one run of the arrows among tiles is told as one change, with what was there before it', async () => {
  await t.put(TILES('arrows-choose')); await t.run(() => { window.told = []; for (const k of ['grab', 'change', 'release']) document.addEventListener(k, (e) => window.told.push([k, e.detail.from ?? e.detail.value, e.detail.changed ?? null])); }); await t.key('Tab', 'ArrowRight'); await t.wait(600);
  eq(await t.run(() => window.told), [['grab', 'b', null], ['change', 'b', null], ['release', 'c', true]]); clean();
});
test('what stands on a small tile keeps to one line, and its star covers no word of a reason', async () => {
  await sharp(); await as('graphite', 1.3); await t.put(TILES('stars', { a: 'used="3 times" length="0:42"', b: 'used="12 times"', c: 'disabled why="Needs a camera" star' }).replace('330px', '360px')); await t.wait(100);
  ok((await t.at('#b', '.used')).h < 24); const star = await t.at('#c', '.star'), why = await t.at('#c', '.off b'); ok(why.r <= star.l || why.t >= star.b, `${why.r} and ${star.l}`); await as('graphite'); clean();
});
test('in a list of tiles what is at the end lines up, and one that is off says why there', async () => {
  await t.put(TILES('view="list"', { a: 'length="0:42"', b: 'used="3 times"', c: 'disabled why="Needs a camera"' })); await t.wait(100); const ends = [await t.at('#a', '.length'), await t.at('#b', '.used'), await t.at('#c', '.note')]; ok(ends.every((e) => e.w > 0)); near(ends[0].r, ends[1].r); near(ends[1].r, ends[2].r); clean();
});

// A colour to press, and a colour to choose.
test('that something is no colour is said until another colour comes, or something else is pressed', async () => {
  await t.put('<div style="width:260px"><pro-colour id="a" label="Title" value="#d96f4a"></pro-colour><button id="b">Beside</button></div>'); const says = () => t.run(() => document.querySelector('#a').field.wrong), write = async (text) => { await t.click('#a', 'pro-text'); await t.key('Control+a'); await t.page.keyboard.type(text); };
  await write('bluish'); await t.key('Enter'); eq(await says(), '“bluish” is no colour'); await t.set('#a', { value: '#336699' }); eq(await says(), '');
  // Left by a press it is said once that press is over, and the next one takes it away.
  await write('bluish'); await t.click('#b'); await t.wait(30); eq(await says(), '“bluish” is no colour'); await t.click('#b'); eq(await says(), ''); eq(await t.get('#a', 'value'), '#336699'); clean();
});
const CALM = (more = '', value = '#d96f4a') => `<div style="padding:20px;width:260px"><pro-colour id="a" label="Title" value="${value}" ${more}></pro-colour></div>`;
const tipOver = async (sel, part) => { await t.page.mouse.move(780, 560); await t.wait(400); const p = await t.at(sel, part); await t.page.mouse.move(p.x, p.y, { steps: 3 }); await t.wait(1000); return t.run(() => [...document.querySelectorAll('body > *')].filter((e) => e.popover && e.matches(':popover-open')).map((e) => (e.shadowRoot ?? e).textContent).join()); };
test('a hand that is down on a swatch is seen, and the ring of one that is chosen and reached stands clear of its own', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<div style="padding:20px"><pro-swatch id="a" value="#d96f4a" label="Rust"></pro-swatch> <pro-swatch id="b" value="#d96f4a" label="Rust" on></pro-swatch></div>'); const p = await t.at('#a'); await t.page.mouse.move(p.x, p.y); await t.wait(120); const [over] = await t.colours([[p.x, p.y]]); await t.page.mouse.down(); await t.wait(120); const [held] = await t.colours([[p.x, p.y]]); await t.page.mouse.up(); ok(!alike(over, held, 8), `${scheme}: ${over} and ${held}`);
    await t.page.mouse.move(5, 300); await t.key('Tab'); await t.wait(150); const at = await t.at('#b', '.ink'), gap = await t.colours([[at.l - 3.5, at.y]], 1, 1), ring = await t.colours([[at.l - 5, at.y]], 1, 1); ok(alike(gap[0], await t.colour('ground'), 30) || alike(gap[0], await t.colour('panel'), 30), `${scheme} between: ${gap}`); ok(alike(ring[0], await t.colour('accent'), 40), `${scheme} ring: ${ring}`);
  }
  clean();
});
test('a swatch and a colour that are off say why under a pointer, and a name is not read twice', async () => {
  await t.put(`<div style="padding:40px"><pro-swatch id="s" value="#d96f4a" label="Rust" disabled why="Locked by Anna"></pro-swatch></div>${CALM('palette disabled why="Locked by Mia"', '2')}`); ok(/Locked by Anna/.test(await tipOver('#s')), 'swatch'); ok(/Ochre.*Locked by Mia/.test(await tipOver('#a', '.set .dot:nth-child(3)')), 'colour');
  await t.put(`<pro-swatch id="s" value="#d96f4a" label="Rust"></pro-swatch>${CALM('palette', '2')}`); eq(await t.run(() => [document.querySelector('#s'), document.querySelector('#a')].flatMap((el) => [...el.shadowRoot.querySelectorAll('.dot')]).filter((b) => b.title === b.getAttribute('aria-label')).length), 0); clean();
});
test('focus() from a script reaches the colour that is chosen in a row of them, and one that is off with a reason', async () => {
  for (const more of ['palette', 'palette disabled why="Locked"', 'palette mixed']) { await t.put(CALM(more, '2')); await t.run(() => document.querySelector('#a').focus()); eq(await inside('#a', (r) => r.activeElement?.getAttribute('aria-label')), more.includes('mixed') ? 'Teal' : 'Violet', more); }
  await t.put(CALM()); await t.run(() => document.querySelector('#a').focus()); eq(await inside('#a', (r) => r.activeElement?.className), 'dot open'); clean();
});
test('several colours that differ do not look like no colour', async () => {
  await sharp(); await t.put(`${CALM('mixed')}<pro-colour id="b" label="Title" none value=""></pro-colour>`); const drawn = (id) => inside(`#${id}`, (r) => getComputedStyle(r.querySelector('.open .ink'), '::after').transform); ok(await drawn('a') !== await drawn('b')); clean();
});
test('the words of a colour stand under it where there is no room beside', async () => {
  await t.put('<div style="width:155px"><pro-colour id="a" label="Title" value="#d96f4a"></pro-colour></div>'); const field = await t.at('#a', 'pro-text'), dot = await t.at('#a', '.open'); ok(field.w > 35, String(field.w)); ok(field.t >= dot.b - 1); clean();
});

// One of many, found by a search.
const PICK = (more = '', items = '') => `<div style="padding:20px"><pro-picker id="p" label="Device" ${more}><pro-button id="o" slot="open">Add</pro-button>${items || '<pro-item value="eq" group="Tone" note="Stock" star>Equalizer</pro-item><pro-item value="rev" group="Space" disabled why="Needs a team">Reverb</pro-item><pro-item value="echo" group="Space">Echo</pro-item>'}</pro-picker></div>`;
const inBox = (fn, arg) => t.run(([f, a]) => (0, eval)(`(${f})`)(document.querySelector('#p').box, a), [String(fn), arg]);
const placeIn = (sel) => inBox((r, s) => { const b = r.querySelector(s).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, l: b.x, r: b.right, t: b.y, b: b.bottom }; }, sel);
test('a press chooses a line of a picker whose lines may be carried out too, once', async () => {
  for (const [how, touch] of [['drag="device"', false], ['drag="device"', true], ['', false]]) {
    await t.open(touch ? { hasTouch: true } : {}); await t.put(PICK(how)); await t.run(() => { window.took = []; document.addEventListener('pick', (e) => window.took.push([e.detail.value, e.detail.stay])); }); const tap = async (p) => (touch ? t.page.touchscreen.tap(p.x, p.y) : t.page.mouse.click(p.x, p.y));
    await tap(await t.at('#o')); await t.wait(300); if (!touch) { await t.page.keyboard.down('Shift'); await tap(await placeIn('#i0')); await t.page.keyboard.up('Shift'); } await tap(await placeIn('#i2')); await t.wait(100); eq(await t.run(() => window.took), touch ? [['echo', false]] : [['eq', true], ['echo', false]], `${how} ${touch}`); eq(await t.run(() => document.querySelector('#p').pop.open), false);
  }
  await t.open(); clean();
});
test('a line of a picker that is off and says why is lit, told to a screen reader, and offers no key', async () => {
  await t.put(PICK()); await t.click('#o'); await t.key('ArrowDown', 'ArrowDown'); await t.wait(60); eq(await inBox((r) => { const l = r.querySelector('.item.at'), g = r.querySelector('.go'); return [l?.dataset.i, l?.getAttribute('aria-description'), r.querySelector('input').getAttribute('aria-activedescendant'), g.querySelector('.w').textContent, getComputedStyle(g.querySelector('kbd')).display]; }), ['1', 'Needs a team', 'i1', 'Needs a team', 'none']); clean();
});
test('the name of a line in a picker is its own, without its small buttons', async () => {
  await t.put(PICK('stars listens')); await t.click('#o'); eq(await inBox((r) => [...r.querySelectorAll('.item')].map((l) => l.getAttribute('aria-label'))), ['Equalizer, Stock, starred', 'Reverb', 'Echo']); clean();
});
test('where a picker is narrow the name of a line goes before its note', async () => {
  await t.put(`<div style="width:150px;height:240px;display:flex">${PICK('inline stars style="flex:1"').replace(/<pro-button.*?<\/pro-button>/, '').replace('<div style="padding:20px">', '').replace('</div>', '')}</div>`); await t.wait(80); ok((await placeIn('#i0 .t')).w > 60); eq((await placeIn('#i0 .side')).w, 0); clean();
});
test('what a picker says of a line takes two lines at its foot and no more, and the foot stands still from one line to the next', async () => {
  const long = 'Turns down what is loud and leaves what is quiet alone, so a voice keeps one distance from the listener whatever it says. '.repeat(3);
  await t.put(PICK('', `<pro-item value="a" data-detail="Short.">Gate</pro-item><pro-item value="b" data-detail="${long}">Compressor</pro-item>`)); await t.click('#o'); await t.wait(200);
  const about = async () => { const p = await placeIn('.about'), q = await placeIn('.about span'); return [p.t, p.b, q.b]; }; const one = await about(); await t.key('ArrowDown'); await t.wait(60); const two = await about();
  eq(one.slice(0, 2), two.slice(0, 2)); ok(two[2] <= two[1], `${two}`); ok(two[2] - one[2] > 8, `${one} and ${two}`); clean();
});
test('a hand that is down on a small button of a picker, or on what its foot offers, is seen', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put(PICK('stars')); await t.click('#o'); await t.wait(200); await t.page.keyboard.type('e'); await t.wait(80);
    for (const sel of ['.find .x', '.item.at .star', '.go']) { const p = await placeIn(sel), corner = [[p.l + 3, p.y]]; await t.page.mouse.move(p.x, p.y); await t.wait(120); const [over] = await t.colours(corner, 1, 1); await t.page.mouse.down(); await t.wait(120); const [held] = await t.colours(corner, 1, 1); ok(!alike(over, held, 8), `${scheme} ${sel}: ${over} and ${held}`); await t.page.mouse.move(5, 500); await t.page.mouse.up(); if (!await t.run(() => document.querySelector('#p').pop.open)) { await t.click('#o'); await t.wait(200); await t.page.keyboard.type('e'); await t.wait(80); } }
  }
  clean();
});
test('Escape clears what is searched in a picker and closes it next, and closes it at once where spaces alone were typed', async () => {
  const at = () => t.run(() => { const p = document.querySelector('#p'); return [p.pop.open, p.field.value]; });
  await t.put(PICK()); await t.click('#o'); await t.wait(120); await t.page.keyboard.type('ec'); await t.key('Escape'); eq(await at(), [true, '']); await t.key('Escape'); eq((await at())[0], false);
  await t.click('#o'); await t.wait(120); await t.key('Space'); eq(await at(), [true, ' ']); await t.key('Escape'); eq((await at())[0], false); clean();
});
test('a picker with `first` opens with its first line lit where none is chosen, and Enter takes it', async () => {
  const lit = () => t.run(() => { const p = document.querySelector('#p'), o = p.flat[p.walk.at]; return o ? o.value : null; });
  await t.put(PICK()); await t.click('#o'); await t.wait(80); eq(await lit(), null);
  await t.put(PICK('first')); await t.run(() => { window.took = []; document.addEventListener('pick', (e) => window.took.push(e.detail.value)); }); await t.click('#o'); await t.wait(80); eq(await lit(), 'eq'); await t.key('Enter'); eq(await t.run(() => window.took), ['eq']);
  await t.put(PICK('first value="echo"')); await t.click('#o'); await t.wait(80); eq(await lit(), 'echo'); clean();
});
test('a picker of few lines opens as high as they are, and stands still while it is searched', async () => {
  const high = () => t.run(() => { const p = document.querySelector('#p'), { list } = p; return [p.pop.el.offsetHeight, list.scrollHeight - list.clientHeight, list.clientHeight - [...list.children].reduce((n, s) => n + s.offsetHeight, 0)]; });
  await t.put(PICK()); await t.click('#o'); await t.wait(80); const [whole, over, spare] = await high(); ok(whole < 300, `${whole}`); eq(over, 0); ok(Math.abs(spare) <= 1, `${spare}`);
  await t.page.keyboard.type('ec'); await t.wait(80); eq((await high())[0], whole); await t.key('Escape'); await t.run(() => document.querySelector('#p').insertAdjacentHTML('beforeend', '<pro-item value="x" group="Space">Delay</pro-item>')); await t.wait(80); ok((await high())[0] > whole);
  await t.put(PICK('', Array.from({ length: 40 }, (_, i) => `<pro-item value="v${i}">Line ${i}</pro-item>`).join(''))); await t.click('#o'); await t.wait(80); near((await high())[0], 340, 1); clean();
});
