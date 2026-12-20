// What a close look at every element that is pressed or chosen found, each held by what is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, near, onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, ok = assert.ok, clean = () => eq(t.errors, []);
const as = (scheme, scale = 1) => t.run(([s, n]) => { document.documentElement.dataset.proScheme = s; document.documentElement.style.setProperty('--pro-scale', n); }, [scheme, scale]);
const sharp = (scheme = 'graphite', more = {}) => t.open({ deviceScaleFactor: 2, ...more }).then(() => as(scheme));
const down = async (sel, part) => { const p = await t.at(sel, part); await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); await t.wait(120); return p; };

// Buttons.
test('a hand that is down on a button is seen, whatever kind it is and whether it is on', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put(`<div style="display:flex;gap:12px;padding:20px">${['', 'kind="first"', 'kind="quiet"', 'kind="quiet" icon="cut" label="Cut"', 'kind="danger"', 'toggle on', 'toggle on tone="solo"', 'kind="first" confirm="Sure?"'].map((how, i) => `<pro-button id="b${i}" ${how}>${how.includes('icon') ? '' : 'Render'}</pro-button>`).join('')}</div>`);
    for (let i = 0; i < 8; i += 1) {
      const at = await t.at(`#b${i}`), corner = [[at.l + 5, at.t + 5]]; await t.page.mouse.move(at.x, at.y); await t.wait(120); const [over] = await t.colours(corner);
      await t.page.mouse.down(); await t.wait(120); const [held] = await t.colours(corner); ok(!alike(over, held, 8), `${scheme} ${i}: ${over} and ${held}`);
      if (i !== 3) { const [{ least }] = await t.reads(`#b${i}`); ok(least >= 4.5, `${scheme} ${i} reads at ${least}`); }
      await t.page.mouse.move(5, 300); await t.page.mouse.up();
    }
  }
  clean();
});
test('a hand that is down on a quiet button is told from the pointer over it and from nothing at all', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<div style="display:flex;gap:12px;padding:20px"><pro-button id="a" kind="quiet">Cancel</pro-button><pro-button id="b" kind="quiet" icon="cut" label="Cut"></pro-button></div>');
    for (const id of ['a', 'b']) {
      const at = await t.at(`#${id}`), corner = [[at.l + 5, at.t + 5]], look = async () => { await t.wait(120); return (await t.colours(corner))[0]; }; await t.page.mouse.move(5, 300); const rest = await look();
      await t.page.mouse.move(at.x, at.y); const over = await look(); await t.page.mouse.down(); const held = await look(); ok(!alike(rest, held, 24) && !alike(over, held, 12), `${scheme} ${id}: ${rest}, ${over} and ${held}`); await t.page.mouse.move(5, 300); await t.page.mouse.up();
    }
  }
  clean();
});
test('a quiet button answers the pointer on every ground, with its menu open too, and in a row that is filled', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put(`${['ground', 'panel', 'raised', 'sunken', 'accent'].map((ground) => `<div style="padding:12px;background:var(--pro-${ground});${ground === 'accent' ? '--pro-text:var(--pro-on-accent)' : ''}"><pro-button id="${ground}" kind="quiet" icon="cut" label="Cut"></pro-button></div>`).join('')}<div style="padding:12px;background:var(--pro-panel)"><pro-menu><pro-button id="opens" slot="open" kind="quiet">More</pro-button><button>Undo</button></pro-menu></div>`);
    const seen = async (id) => { const at = await t.at(`#${id}`); await t.wait(120); return (await t.colours([[at.l + 5, at.t + 5]]))[0]; };
    for (const id of ['ground', 'panel', 'raised', 'sunken', 'accent', 'opens']) { await t.page.mouse.move(5, 690); const rest = await seen(id), at = await t.at(`#${id}`); await t.page.mouse.move(at.x, at.y); const over = await seen(id); ok(!alike(rest, over, 14), `${scheme} ${id}: ${rest} and ${over}`); }
    const rest = await seen('panel'); await t.click('#opens'); await t.page.mouse.move(5, 690); const open = await seen('opens'); ok(!alike(rest, open, 14), `${scheme} open: ${rest} and ${open}`);
  }
  clean();
});
test('a quiet button answers the pointer in what opens and on a notice, which are raised themselves', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<pro-notice><span>Moved</span><pro-button id="n" slot="action" kind="quiet">Undo</pro-button></pro-notice><pro-menu><pro-button id="o" slot="open">More</pro-button><div row><pro-button id="a" kind="quiet">Reset</pro-button></div></pro-menu>'); await t.click('#o');
    for (const id of ['a', 'n']) { const at = await t.at(`#${id}`), corner = [[at.l + 5, at.t + 5]]; await t.page.mouse.move(5, 300); await t.wait(120); const [rest] = await t.colours(corner); await t.page.mouse.move(at.x, at.y); await t.wait(120); const [over] = await t.colours(corner); ok(!alike(rest, over, 16), `${scheme} ${id}: ${rest} and ${over}`); }
  }
  clean();
});
test('a quiet button answers the pointer in what the help says, on a card and in a list of answers', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<pro-help id="h" agent><script type="application/json">{"split":{"label":"Split","how":"Cuts the clip in two.","keys":"s"}}</script></pro-help><pro-button data-pro-help="split" id="s" icon="cut" label="Split"></pro-button>'); await t.run(() => { const h = document.querySelector('#h'); h.open = true; });
    await t.wait(100); await t.page.keyboard.type('split'); await t.wait(120);
    const seen = async (what, find) => { const at = await t.run(find); assert.ok(at, `${scheme} ${what}`); const corner = [[at.x + 5, at.y + 5]]; await t.page.mouse.move(5, 690); await t.wait(120); const [rest] = await t.colours(corner); await t.page.mouse.move(at.x + at.width / 2, at.y + at.height / 2); await t.wait(120); const [over] = await t.colours(corner); ok(!alike(rest, over, 16), `${scheme} ${what}: ${rest} and ${over}`); };
    await seen('in an answer', () => document.querySelector('#h').shadowRoot.querySelector('.item pro-button[kind=quiet]').getBoundingClientRect().toJSON());
    await t.key('Escape'); const at = await t.at('#s'); await t.page.mouse.move(at.x, at.y); await t.wait(80); await t.key('Control+/'); await t.wait(80); await t.key('Alt'); await t.wait(200);
    await seen('on a card', () => [...document.body.children].map((n) => n.shadowRoot?.querySelector('.card pro-button[kind=quiet]')).find(Boolean)?.getBoundingClientRect().toJSON());
  }
  clean();
});
test('a cell and a button that is on have the edge of any other under the pointer, and one that is off has not', async () => {
  await t.put('<div style="display:flex;gap:12px;padding:20px"><pro-button id="a" kind="cell">Reset</pro-button><pro-button id="b" toggle on>Snap</pro-button><pro-button id="c" toggle on tone="solo" label="Solo">S</pro-button><pro-button id="d" look="lamp" lit>Read</pro-button><pro-button id="e" toggle on disabled>Snap</pro-button></div>');
  const edge = async (id) => (await t.style(`#${id}`, 'button', 'boxShadow')).match(/[\d.]+/g).slice(0, 3).map(Number), text = await t.colour('text');
  for (const id of ['a', 'b', 'c', 'd', 'e']) { const at = await t.at(`#${id}`); await t.page.mouse.move(at.x, at.y); await t.wait(60); eq(alike(await edge(id), text, 2), id !== 'e', id); }
  clean();
});
test('a button of a label alone says it, and one with a drawing says it in its name', async () => {
  await t.put('<pro-button id="a" label="Duplicate" keys="mod+d"></pro-button><pro-button id="b" icon="cut" label="Split"></pro-button><pro-button id="c" label="Split"><svg></svg></pro-button><pro-button id="d" label="More" more><pro-menu slot="more"></pro-menu></pro-button>');
  const drawn = (id) => t.run((i) => document.getElementById(i).shadowRoot.querySelector('.s').checkVisibility() && document.getElementById(i).shadowRoot.querySelector('.s').textContent, id);
  eq([await drawn('a'), await drawn('b') || '', await drawn('c') || '', await drawn('d')], ['Duplicate', '', '', 'More']); eq(await t.get('#a', 'words'), 'Duplicate'); clean();
});
test('the number on a button that is off is as quiet as the button', async () => {
  await sharp(); await t.put('<div style="padding:20px"><pro-button id="a" count="3" disabled>Send</pro-button> <pro-button id="b" dot disabled>News</pro-button></div>');
  for (const id of ['a', 'b']) eq((await t.style(`#${id}`, '.badge', 'backgroundColor')).match(/\d+/g).map(Number), await t.colour('line')); ok((await t.reads('#a'))[0].least >= 3); clean();
});
test('the squares on a button that is on have an edge in its ink, and what a danger did is no longer red', async () => {
  await t.put('<pro-button id="a" dots="1 2" toggle on>Tags</pro-button><pro-button id="b" kind="danger" done="Deleted">Delete</pro-button>');
  ok((await t.style('#a', '.dots i', 'boxShadow')).startsWith(await t.style('#a', 'button', 'color'))); eq((await t.style('#b', 'button', 'color')).match(/\d+/g).map(Number), await t.colour('text')); clean();
});
test('the key and the second line of a button that is off are no brighter than its words', async () => {
  await t.put('<pro-button id="a" keys="x" disabled>Snap</pro-button><pro-button id="b" note="32 bars" disabled>Record</pro-button><pro-button id="c" note="32 bars" toggle on>Record</pro-button>');
  for (const [id, part] of [['a', 'kbd'], ['b', '.note'], ['c', '.note']]) eq(await t.style(`#${id}`, part, 'color'), await t.style(`#${id}`, 'button', 'color')); clean();
});

// Switches.
test('the word beside a switch is cut where it has no room, and is its tip then', async () => {
  await t.put('<div style="width:220px"><pro-switch id="a" label="Ripple" on words="Moves everything after it,Leaves a gap"></pro-switch><pro-switch id="b" label="Ripple" busy="Reading the whole of the disk"></pro-switch><pro-switch id="c" label="Ripple"></pro-switch></div>');
  for (const id of ['a', 'b']) { const box = await t.at(`#${id}`), word = await t.at(`#${id}`, '.said'); ok(word.r <= box.r + 0.5, `${word.r} in ${box.r}`); eq(await t.style(`#${id}`, '.said', 'textOverflow'), 'ellipsis'); }
  const tip = (id) => t.run((i) => document.getElementById(i).shadowRoot.querySelector('[role=switch]').title, id); eq([await tip('a'), await tip('b'), await tip('c')], ['Moves everything after it', 'Reading the whole of the disk', '']); clean();
});
test('a switch without a word has its ring as far from it on the right as on the left', async () => {
  await t.put('<pro-switch id="a" bare words="" label="Snap"></pro-switch>'); const all = await t.at('#a', '[role=switch]'), way = await t.at('#a', '.way'); near(way.l - all.l, all.r - way.r); clean();
});
test('a hand that is down on a switch is seen, but not on one that is off or busy, and On and Off are never cut', async () => {
  await sharp(); await t.put('<div style="padding:20px;display:grid;gap:12px;width:200px"><pro-switch id="a" label="Snap"></pro-switch><pro-switch id="b" label="Snap" on></pro-switch><pro-switch id="c" label="Snap" busy></pro-switch><pro-switch id="d" label="Snap" disabled on></pro-switch></div><div style="display:flex;width:60px"><pro-switch id="e" bare label="A"></pro-switch><pro-switch id="f" bare label="B"></pro-switch></div>');
  for (const id of ['a', 'b', 'c', 'd']) { const p = await t.at(`#${id}`, '.way'), mid = [[p.x, p.y]]; await t.page.mouse.move(p.x, p.y); await t.wait(200); const [over] = await t.colours(mid); await t.page.mouse.down(); await t.wait(200); const [held] = await t.colours(mid); eq(alike(over, held, 8), 'cd'.includes(id), `${id}: ${over} and ${held}`); await t.page.mouse.move(p.x, 400); await t.page.mouse.up(); }
  const { w } = await t.at('#e', '.said'); ok(w >= await t.run(() => { const s = document.querySelector('#e').shadowRoot.querySelector('.said'), r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect().width; }) - 0.1); clean();
});
test('a power sign that stands for several things is not the one that is off, and a mixed switch goes over with the hand', async () => {
  await t.put('<pro-switch id="a" bare look="lamp" label="EQ" mixed></pro-switch><pro-switch id="b" bare look="lamp" label="EQ"></pro-switch><pro-switch id="c" bare label="Snap" mixed></pro-switch>');
  const sign = (id) => t.run((i) => document.getElementById(i).shadowRoot.querySelector('.lamp').innerHTML, id); ok(await sign('a') !== await sign('b'));
  const at = await down('#c', '.way'); await t.page.mouse.move(at.x + 12, at.y, { steps: 4 }); eq(await t.run(() => document.querySelector('#c').shadowRoot.querySelector('[role=switch]').className), 'on'); await t.page.mouse.up(); eq((await t.said('change')).map(({ from, to }) => [from, to]), [[null, true]]); clean();
});

// Segments.
const SEG = (id, how, options) => `<pro-segment id="${id}" ${how}>${options.map((o) => `<option value="${o[0].toLowerCase()}">${o}</option>`).join('')}</pro-segment>`;
test('a name in a segment that is cut at its end ends in an ellipsis', async () => {
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put(`<div style="width:320px">${SEG('s', 'cuts label="Cuts" value="b"', ['A fit picture', 'By the frame', 'Off'])}</div>`); await t.wait(60);
  ok(await t.run(() => [...document.querySelector('#s').shadowRoot.querySelectorAll('.w > span')].some((n) => n.scrollWidth > n.clientWidth && !n.textContent.includes('…'))), 'one is cut by the sheet');
  eq(await t.style('#s', '.w > span', 'textOverflow'), 'ellipsis'); clean();
});
test('two choices of a segment that are on beside each other have a line between them', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put(`<div style="padding:20px">${SEG('s', 'bare fill="false" many label="Days" value="m,t"', ['Mo', 'Tu', 'We'])}</div>`);
    const b = await t.at('#s', '.set button:nth-child(2)'), [line, fill] = await t.colours([[b.l + 0.5, b.y], [b.l + 4, b.y]], 0.5, 6); ok(alike(line, await t.colour('field')), `${scheme} ${line}`); ok(alike(fill, await t.colour('accent')), `${scheme} ${fill}`);
  }
  clean();
});
test('the arrows go on from the choice that is on, wherever the press began that chose it or was put back', async () => {
  const S = '<pro-segment id="a" label="View" value="B"><option>A</option><option>B</option><option>C</option></pro-segment>', part = (n) => t.at('#a', `[role=radio]:nth-of-type(${n})`);
  await t.put(S); const c = await part(3), a = await part(1); await t.page.mouse.move(c.x, c.y); await t.page.mouse.down(); await t.page.mouse.move(a.x, a.y, { steps: 4 }); await t.key('Escape'); await t.page.mouse.up(); eq(await t.get('#a', 'value'), 'B'); await t.key('ArrowRight'); eq(await t.get('#a', 'value'), 'C');
  await t.put(S); await t.page.mouse.move(c.x, c.y); await t.page.mouse.down(); await t.page.mouse.move(a.x, a.y, { steps: 4 }); await t.page.mouse.up(); eq(await t.get('#a', 'value'), 'A'); await t.key('ArrowRight'); eq(await t.get('#a', 'value'), 'B');
  // Tab comes back to the one that is on, also where it was pressed after an arrow.
  await t.click('#a', '[role=radio]:nth-of-type(3)'); await t.wait(60); eq(await t.run(() => [...document.querySelector('#a').shadowRoot.querySelectorAll('[role=radio]')].map((b) => b.tabIndex)), [-1, -1, 0]); clean();
});
test('the ring of a choice is whole beside the one that is on', async () => {
  await sharp('paper'); await t.put(`<div style="padding:20px">${SEG('s', 'bare fill="false" many label="Days" value="t"', ['Mo', 'Tu', 'We'])}</div>`); await t.key('Tab', 'ArrowLeft');
  const b = await t.at('#s', '.set button'), hit = await t.run(([x, y]) => document.querySelector('#s').shadowRoot.elementsFromPoint(x, y)[0].closest('button').value, [b.r - 1, b.y]); eq(hit, 'm'); eq(await t.style('#s', '.set button', 'zIndex'), '1'); clean();
});

// Selects.
const RATES = [['44', '44.1 kHz'], ['48', '48 kHz'], ['96', '96 kHz']], options = (all) => all.map(([v, l]) => `<option value="${v}">${l}</option>`).join(''), RATE = (id, how, all = RATES) => `<pro-select id="${id}" bare label="Rate" value="48" ${how}>${options(all)}</pro-select>`;
test('the ring of a select that is busy turns where its arrow was', async () => {
  await t.put(RATE('a', 'style="width:130px"') + RATE('b', 'busy style="width:130px"')); const mid = async (id, part) => { const box = await t.at(`#${id}`, '.box'), p = await t.at(`#${id}`, part); return box.r - p.x; };
  near(await mid('a', '.open > .icon'), await mid('b', '.open .turn'), 1.5); clean();
});
test('words that are no name of an option are cut at their end, and are the tip then', async () => {
  await t.put(`${RATE('a', 'style="width:120px"').replace('value="48"', 'value="192"')}${RATE('b', 'placeholder="Choose what it sounds like" style="width:120px"').replace('value="48"', '')}`);
  const shown = (id) => t.run((i) => { const s = document.getElementById(i).shadowRoot.querySelector('.shown'); return [s.textContent, s.dataset.proTip]; }, id); eq([await shown('a'), await shown('b')], [['192, not available', '192, not available'], ['Choose what it sounds like', 'Choose what it sounds like']]); clean();
});
test('which of how many gives way as soon as the name has a part of a pixel too little', async () => {
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put(Array.from({ length: 60 }, (_, i) => RATE(`w${i}`, `show-count busy style="width:${120 + i / 4}px"`)).join('')); await t.wait(80);
  const cut = await t.run(() => [...document.querySelectorAll('pro-select')].filter((el) => { const s = el.shadowRoot.querySelector('.shown'), r = document.createRange(); r.selectNodeContents(s); return !el.shadowRoot.querySelector('.of').hidden && r.getBoundingClientRect().width > s.getBoundingClientRect().width + 0.02; }).map((el) => el.style.width));
  await t.run(() => { delete document.documentElement.dataset.proSize; }); eq(cut, []); clean();
});
test('the list of a select covers its button to the end, however short its names are', async () => {
  await t.put(`<div style="padding:120px 40px">${RATE('a', 'style="width:220px"')}</div>`); const box = await t.at('#a', '.box'); await t.click('#a', '.open'); await t.wait(40); const list = await t.at('#a', '.float');
  ok(list.l <= box.l && list.r >= box.r, `${list.l} to ${list.r} over ${box.l} to ${box.r}`); await t.key('Escape'); clean();
});
test('a list with nothing in it says so, and speaks of a name only once one was searched', async () => {
  await t.put(`<div style="padding:80px 40px">${RATE('a', '', [])}${RATE('b', 'search="on"')}</div>`); const none = (id) => t.run((i) => document.getElementById(i).shadowRoot.querySelector('.none')?.textContent, id);
  await t.click('#a', '.open'); eq(await none('a'), 'Nothing to choose from'); await t.key('Escape'); await t.click('#b', '.open'); await t.page.keyboard.type('zz'); await t.wait(30); eq(await none('b'), 'Nothing by that name'); await t.key('Escape'); clean();
});

// Lines and menus.
const MENU = (lines, how = '') => `<pro-menu id="m" ${how}><pro-button slot="open">Clip</pro-button>${lines}</pro-menu>`, show = async () => { await t.run(() => document.querySelector('#m').show()); await t.wait(80); }, over = (v) => t.at(`pro-item[value=${v}]`);
test('a line that is off is quiet in all of it, and one that removes something is not red then', async () => {
  await t.put(MENU('<pro-item id="a" disabled danger keys="delete">Remove</pro-item><pro-item id="b" disabled icon="cut" state="On">Cut</pro-item><pro-item id="c" disabled>More<pro-item>One</pro-item></pro-item><pro-item id="d" disabled color="3">Olive</pro-item><pro-item id="e" danger>Delete</pro-item>')); await show();
  const off = await t.colour('off'), ink = async (id, part) => (await t.style(`#${id}`, part, 'color')).match(/\d+/g).map(Number);
  for (const [id, part] of [['a', '.item'], ['a', '.hint'], ['b', '.lead'], ['b', '.side'], ['c', '.into']]) eq(await ink(id, part), off, `${id} ${part}`); ok(Number(await t.style('#d', '.sw', 'opacity')) < 1); eq(await ink('e', '.item'), await t.colour('danger')); clean();
});
const LEVELS = MENU('<pro-item value="dup">Duplicate the clip</pro-item><pro-item value="col">Colour<pro-item value="red">Red as a tomato</pro-item><pro-item value="blue">Blue</pro-item><pro-item value="green">Green</pro-item><pro-item value="deep">Deep</pro-item></pro-item><pro-item value="loop">Loop</pro-item><pro-item value="snap">Snap</pro-item><pro-item value="copy">Copy</pro-item>');
test('a slow hand that goes aslant to a line of the second list finds it open, and it stays', async () => {
  for (const [steps, gap] of [[8, 4], [30, 16]]) {
    await t.put(LEVELS); await show(); const from = await over('col'), x = from.l + 30; await t.page.mouse.move(x, from.y - 20); await t.page.mouse.move(x, from.y); await t.wait(300); const to = await over('deep');
    for (let i = 1; i <= steps; i += 1) { await t.page.mouse.move(x + (to.l + 12 - x) * i / steps, from.y + (to.y - from.y) * i / steps); await t.wait(gap); }
    await t.wait(400); eq(await t.run(() => [document.querySelector('[value=col]').hasAttribute('open'), document.activeElement.value]), [true, 'deep'], `in ${steps} steps`); await t.key('Escape', 'Escape');
  }
  clean();
});
test('a second list begins level with the line it is of, and stays in a window that has no room beside', async () => {
  await t.open({ viewport: { width: 300, height: 400 } }); await t.put(LEVELS); await show(); await t.key('ArrowDown', 'ArrowDown', 'ArrowRight'); await t.wait(40); const line = await over('col'), first = await over('red'); near(first.t, line.t, 0.6); ok(first.r < 300, `${first.r} in 300`); clean(); await t.open();
});
test('a line of a menu with a label alone says it, as a button does, and one with words keeps them', async () => {
  await t.put('<pro-menu id="m"><pro-button slot="open">Clip</pro-button><pro-item id="a" label="Split" keys="s"></pro-item><pro-item id="b" icon="cut" label="Cut">\n</pro-item><pro-item id="c" label="Longer, for a reader">Short</pro-item></pro-menu>'); await t.click('pro-button'); await t.wait(120);
  const drawn = (id) => t.run((i) => { const el = document.getElementById(i), n = el.shadowRoot.querySelector('.n'); return `${el.textContent.trim()}${n.textContent}`; }, id); eq([await drawn('a'), await drawn('b'), await drawn('c')], ['Split', 'Cut', 'Short']); ok((await t.at('#a', '.said')).w > 20);
  await t.key('c'); eq(await t.run(() => document.activeElement.id), 'b'); await t.key('Enter'); eq((await t.said('pick')).map((e) => e.value), ['Cut']); clean();
});
test('a line that asks is red under the hand, as a button that asks is', async () => {
  await t.put(MENU('<pro-item value="r" confirm="Reset all of it?">Reset</pro-item>')); await show(); await t.key('ArrowDown', 'Enter'); eq((await t.style('[value=r]', '.item', 'backgroundColor')).match(/\d+/g).map(Number), await t.colour('danger')); await t.key('Escape'); clean();
});
test('a menu with nothing in it says so, is named by the words of its button, and shows a name that is cut as a tip', async () => {
  await t.put(MENU('')); await show(); const none = () => t.run(() => document.querySelector('#m').shadowRoot.querySelector('.none').checkVisibility()); eq(await none(), true); eq(await t.run(() => document.querySelector('#m').shadowRoot.querySelector('[role=menu]').ariaLabel), 'Clip');
  const words = 'The microphone on the desk beside the window '.repeat(6).trim(); await t.run((w) => document.querySelector('#m').append(Object.assign(document.createElement('pro-item'), { value: 'l', textContent: w })), words); await t.wait(60); eq(await none(), false); await t.key('ArrowDown'); eq(await t.run(() => document.querySelector('#m pro-item').shadowRoot.querySelector('.n').title), words); await t.key('Escape'); clean();
});
test('a finger that lies on what a menu opens on opens it, and picks nothing as it lets go', async () => {
  await t.open({ hasTouch: true }); await t.put('<div id="z" style="width:120px;height:80px">Zone</div><pro-menu id="m" opens-on="#z"><pro-item value="a">A</pro-item></pro-menu>');
  const cdp = await t.page.context().newCDPSession(t.page), z = await t.at('#z'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: z.x, y: z.y }] }); await t.wait(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await t.wait(60);
  eq([await t.get('#m', 'open'), (await t.said('pick')).length], [true, 0]); await t.key('Escape'); clean(); await t.open();
});

// A tap and a jog.
test('where a tap is narrow its name is cut and its number is whole, inside its frame', async () => {
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put('<pro-tap id="a" style="width:104px"></pro-tap><pro-tap id="b" label=""></pro-tap>'); await t.wait(60); const box = await t.at('#a', 'button'), name = await t.at('#a', '.l'), n = await t.at('#a', '.number'); ok(name.l >= box.l + 8 && n.r <= box.r - 8, `${name.l} to ${n.r} in ${box.l} to ${box.r}`); eq(await t.style('#a', '.l', 'textOverflow'), 'ellipsis');
  const bare = await t.at('#b', 'button'), figures = await t.at('#b', '.number'); await t.run(() => { delete document.documentElement.dataset.proSize; }); near(figures.l - bare.l, bare.r - figures.r); clean();
});
test('a jog that is off is quiet in all of it, and is read with two figures behind the point', async () => {
  await t.put('<pro-jog id="a" label="Shuttle" value="0.5" disabled></pro-jog><pro-jog id="b" label="Shuttle"></pro-jog>'); eq((await t.style('#a', '.fill', 'backgroundColor')).match(/\d+/g).map(Number), await t.colour('line'));
  const said = []; for (const v of [0.1787, 0.5, -1]) { await t.set('#b', { value: v }); said.push(await t.get('#b', 'text')); } eq(said, ['Forward 0.18', 'Forward 0.50', 'Back 1.00']); clean();
});
test('a jog in the hand has the accent round it, as a slider has', async () => {
  for (const look of ['bar', 'wheel']) { await t.put(`<pro-jog id="a" label="Shuttle" look="${look}"></pro-jog>`); const at = await down('#a', '.way'); await t.page.mouse.move(at.x + 20, at.y, { steps: 3 }); eq((await t.style('#a', '.way', 'boxShadow')).match(/[\d.]+/g).slice(0, 3).map(Number), await t.colour('accent'), look); await t.page.mouse.up(); }
  clean();
});
test('a finger has 44 points of a tap and of a jog', async () => {
  await t.run(() => { document.documentElement.dataset.proSize = 'finger'; }); await t.put('<div style="padding:40px;display:grid;gap:20px"><pro-tap id="a"></pro-tap><pro-jog id="b" label="Shuttle"></pro-jog><pro-jog id="c" label="Turn" look="wheel"></pro-jog></div>'); await t.wait(60);
  const tall = await t.run(() => ['a', 'b', 'c'].map((id) => { const el = document.getElementById(id), r = (el.shadowRoot.querySelector('.way') ?? el.shadowRoot.querySelector('button')).getBoundingClientRect(); let n = 0; for (let y = r.top - 10; y < r.bottom + 10; y += 0.5) if (document.elementFromPoint(r.left + 40, y) === el) n += 0.5; return n; }));
  await t.run(() => { delete document.documentElement.dataset.proSize; }); ok(Math.min(...tall) >= 43.5, String(tall)); clean();
});

// Groups.
const TOOLS = (id, how, all) => `<pro-group id="${id}" label="Tool" ${how}>${all.map(([v, more = '']) => `<pro-button toggle value="${v}" ${more}>${v}</pro-button>`).join('')}</pro-group>`;
test('two that are on in one frame are two, and so are two first ones', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put(`<div style="display:grid;gap:20px;justify-items:start;padding:20px">${TOOLS('a', 'joined', [['Cut', 'on'], ['Slip', 'on']])}${TOOLS('b', 'joined down', [['Cut', 'on'], ['Slip', 'on']])}<pro-group id="c" joined><pro-button kind="first">Save</pro-button><pro-button kind="first" icon="down" label="More"></pro-button></pro-group></div>`);
    for (const id of ['a', 'b', 'c']) { const p = await t.at(`#${id} > :last-child`), [line, fill] = await t.colours(id === 'b' ? [[p.x, p.t + 0.3], [p.x, p.t + 3]] : [[p.l + 0.3, p.y], [p.l + 3, p.y]]); ok(!alike(line, fill, 40), `${scheme} ${id}: ${line} and ${fill}`); }
  }
  clean();
});
test('the ring of one that is on in a frame has the colour of the fill on both sides of it', async () => {
  await sharp('paper'); await t.put(`<div style="padding:20px">${TOOLS('a', 'joined one', [['Cut'], ['Slip', 'on'], ['Roll']])}<pro-group id="c" joined><pro-button kind="first">Save</pro-button><pro-button>More</pro-button></pro-group></div>`); await t.key('Tab');
  for (const sel of ['#a [value=Slip]', '#c > :first-child']) { const p = await t.at(sel), [edge, ring, fill] = await t.colours([[p.x, p.t + 0.8], [p.x, p.t + 3], [p.x, p.t + 5]]); ok(alike(edge, fill, 12) && !alike(ring, fill, 60), `${sel}: ${edge}, ${ring}, ${fill}`); await t.key('Tab'); }
  clean();
});
test('the arrows and Tab pass over what is off without a reason, also when it goes off later', async () => {
  await t.put(`${TOOLS('a', 'one joined', [['Cut', 'disabled'], ['Slip'], ['Off', 'disabled why="Locked"'], ['Dark', 'disabled'], ['Roll']])}<input id="i">`); const at = () => t.run(() => document.activeElement.value), walk = async (...keys) => { const was = []; for (const k of keys) { await t.key(k); was.push(await at()); } return was; };
  eq(await walk('Tab', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End'), ['Slip', 'Off', 'Roll', 'Off', 'Slip', 'Roll']); await t.focus('#i'); await t.set('#a [value=Slip]', { disabled: true }); await t.set('#a [value=Dark]', { disabled: false }); await t.wait(40); await t.focus('#a [value=Off]'); eq(await walk('ArrowRight', 'Home'), ['Dark', 'Off']); clean();
});
test('the name of a group that goes on to more lines stands beside the first of them', async () => {
  await t.put(`<div style="width:220px"><pro-group id="a" label="Tags" show-label wrap>${Array.from({ length: 9 }, (_, i) => `<pro-chip toggle>Tag ${i}</pro-chip>`).join('')}</pro-group></div>`); const name = await t.at('#a', '.name'), first = await t.at('#a > :first-child'); near(name.y, first.y, 1); clean();
});

// Checks.
test('a hand that is down on a check is seen in its box, whether it is on, mixed or neither', async () => {
  for (const scheme of ['graphite', 'paper']) {
    await sharp(scheme); await t.put('<div style="padding:20px;display:grid;gap:12px"><pro-check id="a" label="Captions"></pro-check><pro-check id="b" label="Captions" on></pro-check><pro-check id="c" label="Captions" mixed></pro-check></div>');
    for (const id of ['a', 'b', 'c']) { const p = await t.at(`#${id}`, '.box'), corner = [[p.l + 3, p.t + 3]]; await t.page.mouse.move(p.x, p.y); await t.wait(80); const [over] = await t.colours(corner); await t.page.mouse.down(); await t.wait(80); const [held] = await t.colours(corner); ok(!alike(over, held, 8), `${scheme} ${id}: ${over} and ${held}`); await t.page.mouse.move(5, 300); await t.page.mouse.up(); }
  }
  clean();
});
test('a check that is off is quiet in all of it, and only the reason is read as before', async () => {
  await t.put('<pro-check id="a" label="Captions" mixed disabled></pro-check><pro-check id="b" label="Captions" note="Burned in" disabled></pro-check><pro-check id="c" label="Captions" disabled why="No words"></pro-check><pro-check id="d" label="Captions" disabled><svg slot="picture" width="20" height="20"></svg></pro-check>');
  const off = await t.colour('off'), ink = async (id, part) => (await t.style(`#${id}`, part, 'color')).match(/\d+/g).map(Number), dash = await t.run(() => getComputedStyle(document.querySelector('#a').shadowRoot.querySelector('.box'), '::before').backgroundColor.match(/\d+/g).map(Number));
  eq([dash, await ink('b', '.note'), await ink('c', '.note')], [off, off, await t.colour('muted')]); ok(Number(await t.style('#d', '[name=picture]', 'opacity')) < 1); clean();
});
test('a word that is longer than a check is wide goes on to the next line, and one without words is its box', async () => {
  await t.put('<div style="width:140px"><pro-check id="a" label="recording_of_the_whole_afternoon_take_12.mov"></pro-check></div><pro-check id="b" aria-label="Captions"></pro-check><pro-check id="c">Its own</pro-check>');
  const width = await t.run(() => { const s = document.querySelector('#a').shadowRoot.querySelector('.name'), r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect().right - document.querySelector('#a').getBoundingClientRect().right; }); ok(width <= 0.5, `${width} past its end`);
  const box = await t.at('#b', '.box'), all = await t.at('#b', 'button'); near(all.w, box.w); ok((await t.at('#c', 'button')).w > 50); clean();
});
