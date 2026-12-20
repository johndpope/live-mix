// Whose a key is: the page's or the control's, after a press and after Tab, in what is closed and in
// what is open, for a page that leaves its keys to this library and for one that hears them itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements } from '../api.mjs';
import { onPage } from './tools.mjs';
const t = onPage(), eq = assert.deepEqual, is = assert.equal, ok = assert.ok;
const clean = () => eq(t.errors, []);

const OPENS = {
  'pro-select': '<pro-select id="x" label="Rate" value="1"><option value="1">One</option><option value="2">Two</option></pro-select>',
  'pro-menu': '<pro-menu id="x"><pro-button slot="open">Clip</pro-button><pro-item value="copy" keys="mod+k">Copy</pro-item><pro-item value="cut">Cut</pro-item></pro-menu>',
  'pro-picker': '<pro-picker id="x" label="Sound"><pro-button slot="open">Sound</pro-button><pro-item value="kick">Kick</pro-item><pro-item value="snare">Snare</pro-item></pro-picker>',
  'pro-popover': '<pro-popover id="x" label="Speed"><pro-button slot="open">Speed</pro-button><button>Reset</button></pro-popover>',
};
const own = (tag) => (/select|tap/.test(tag) ? '#x' : '#x pro-button'), isOpen = () => t.run(() => { const x = document.querySelector('#x'); return Boolean(x.open || x.pop?.open); });
const put = (html, how = '') => t.put(`<button id="before">Before</button><div ${how}>${html}</div><button id="after">After</button>`);
// What a page of its own hears at the window, and whether anybody had used it by then. It plays with Space.
const listens = () => t.run(() => { window.heard = []; addEventListener('keydown', (e) => { if (/^(Control|Shift|Meta|Alt)$/.test(e.key)) return; window.heard.push(`${e.key}${e.defaultPrevented ? ' used' : ''}`); if (window.plays && e.key === ' ') e.preventDefault(); if (e.ctrlKey) e.preventDefault(); }); });
const heard = () => t.run(() => window.heard.splice(0));

test('Space after a press on what opens is the page’s, and after Tab it opens', async () => {
  await t.run(() => { window.played = 0; window.ui.pageKeys().add({ keys: 'space', label: 'Play', run: () => { window.played += 1; } }); });
  const played = () => t.run(() => { const n = window.played; window.played = 0; return n; });
  for (const tag of ['pro-select', 'pro-menu', 'pro-picker', 'pro-popover']) {
    await put(OPENS[tag]);
    // A press opens it and Escape closes it: the person is still where the press had brought them, as often as that is done.
    for (let n = 0; n < 2; n += 1) {
      await t.click(own(tag)); is(await isOpen(), true, tag); await t.key('Escape'); is(await isOpen(), false, tag);
      await t.key('Space'); eq([await played(), await isOpen()], [1, false], `${tag}: after a press`);
    }
    await t.key('Enter'); is(await isOpen(), true, `${tag}: Enter always opens`); await t.key('Escape'); await t.key('Space'); eq([await played(), await isOpen()], [1, false], `${tag}: opened by Enter after a press`);
    await t.focus('#before'); await t.key('Tab', 'Space'); eq([await played(), await isOpen()], [0, true], `${tag}: after Tab`); await t.key('Escape');
    await t.key('Space'); eq([await played(), await isOpen()], [0, true], `${tag}: after Tab, once more`); await t.key('Escape');
  }
  clean();
});
test('Space after a tap by the pointer is the page’s, and after Tab it taps', async () => {
  await t.run(() => { window.played = 0; window.ui.pageKeys().add({ keys: 'space', label: 'Play', run: () => { window.played += 1; } }); });
  const taps = () => t.run(() => document.querySelector('#x')._taps.length);
  await put('<pro-tap id="x" value="120"></pro-tap>'); await t.click('#x'); is(await taps(), 1); await t.key('Space'); eq([await taps(), await t.run(() => window.played)], [1, 1]);
  await put('<pro-tap id="x" value="120"></pro-tap>'); await t.focus('#before'); await t.key('Tab', 'Space', 'Space'); eq([await taps(), await t.run(() => window.played)], [2, 1]); clean();
});
// What sounds or shows for as long as Space is down keeps it after a press too, where the library hears the keys: nothing else holds it.
const HOLDS = ['pro-button momentary', 'pro-pad-button', 'pro-compare way="flip"', 'pro-keyboard'];
for (const how of ['', 'data-pro-keys="shown"']) test(`no element keeps Space from the page after a press of the pointer on anything in it, but where something is typed${how ? ', and where the page hears the keys itself what is held keeps it neither' : ' or held'}`, async () => {
  await t.run(() => {
    addEventListener('keydown', (e) => { if (e.key === ' ') { window.got = e.defaultPrevented ? 'used' : 'heard'; e.preventDefault(); } });
    const under = (root) => [...root.children].flatMap((el) => [...(el.tabIndex >= 0 && !el.shadowRoot?.delegatesFocus && el.checkVisibility() && el.getBoundingClientRect().width ? [el] : []), ...(el.shadowRoot ? under(el.shadowRoot) : []), ...under(el)]);
    window.stops = () => [...new Set(under(document.querySelector('#at')))];
    window.deep = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
    window.told = (el) => `${el.getRootNode().host?.localName ?? 'page'} ${el.localName}.${el.classList[0] ?? ''}`;
  });
  // The transport's own keys are the page's, and with them it plays.
  const all = Object.entries(elements).map(([tag, { example }]) => [tag, [example].flat()[0].replace(' hears-keys', '')]);
  all.push(['pro-button momentary', '<pro-button momentary>Talk</pro-button>'], ['pro-button instant', '<pro-button instant>Hit</pro-button>'], ['pro-compare way="flip"', '<pro-compare way="flip" style="height:200px"><div slot="a">Before</div><div slot="b">After</div></pro-compare>']);
  const keep = [];
  for (const [tag, example] of all) {
    const html = `<div ${how}>${example}</div>`;
    await t.put(html); const n = await t.run(() => window.stops().length), seen = new Set();
    for (let i = 0; i < Math.min(n, 14); i += 1) {
      if (i) await t.put(html); const at = await t.run((k) => { const el = window.stops()[k]; if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, name: window.told(el) }; }, i);
      if (!at || seen.has(at.name)) continue; seen.add(at.name); await t.page.mouse.click(at.x, at.y); await t.key('Escape');
      const typed = await t.run(() => { window.got = 'kept'; const d = window.deep(); return /^(input|textarea)$/.test(d.localName) && !/checkbox|radio|range/.test(d.type); }); await t.key('Space'); const got = await t.run(() => window.got);
      if (got !== 'heard' && !typed) keep.push(tag);
    }
  }
  eq([...new Set(keep)].sort(), how ? [] : [...HOLDS].sort());
});
test('what is held is held by Space after a press as well, and by nothing that a page which hears the keys itself has', async () => {
  const ways = [['<pro-button id="x" momentary>Talk</pro-button>', 'press', 'lift'], ['<pro-pad-button id="x" mode="gate" label="Kick"></pro-pad-button>', 'launch', 'launch'], ['<pro-keyboard id="x" low="60" high="72" style="width:400px"></pro-keyboard>', 'noteon', 'noteoff'], ['<pro-compare id="x" way="flip" style="width:300px;height:200px"><div slot="a">Before</div><div slot="b">After</div></pro-compare>', 'press', 'press']];
  await t.run(() => { for (const type of ['press', 'lift', 'launch', 'noteon', 'noteoff']) document.addEventListener(type, () => (window.held ??= []).push(type)); });
  const told = () => t.run(() => (window.held ?? []).splice(0));
  for (const [html, down, up] of ways) for (const how of ['', 'data-pro-keys="shown"']) {
    const what = `${html} ${how}`; await put(html, how); await t.click('#x'); await told();
    await t.page.keyboard.down('Space'); eq(await told(), how ? [] : [down], what); await t.page.keyboard.up('Space');
    if (how) continue; eq(await told(), [up], what);
    // Its other key that presses goes on doing so.
    await t.key('Enter'); ok((await told()).length > 0, what);
  }
  clean();
});
test('on a page that does nothing with Space the browser still presses with it what was clicked', async () => {
  for (const tag of ['pro-select', 'pro-menu', 'pro-picker']) { await put(OPENS[tag]); await t.click(own(tag)); await t.key('Escape', 'Space'); is(await isOpen(), true, tag); await t.key('Escape'); }
  // As by any key, the first line of a menu is lit then.
  await put(OPENS['pro-menu']); await t.click(own('pro-menu')); await t.key('Escape', 'Space', 'Enter'); eq((await t.said('pick')).map((s) => s.value), ['copy']);
  await put('<pro-tap id="x" value="120"></pro-tap>'); await t.click('#x'); await t.key('Space'); is(await t.run(() => document.querySelector('#x')._taps.length), 2); clean();
});

test('what is open keeps the keys of the page from it, and where the page hears them itself only those it uses', async () => {
  await listens(); await t.run(() => { window.plays = true; });
  const all = {
    'pro-popover': [OPENS['pro-popover'], [' ', 's', 'ArrowLeft', 'e', 'b']],
    'pro-menu': [OPENS['pro-menu'], [' ', 's', 'ArrowLeft', 'e', 'b'], ['ArrowDown', 'End', 'c']],
    'pro-select': [OPENS['pro-select'], [' ', 's', 'ArrowLeft', 'e', 'b'], ['ArrowDown', 'End', 't']],
    'pro-dialog': ['<pro-dialog id="x" label="Export"><button>Export</button></pro-dialog>', [' ', 's', 'ArrowLeft', 'e', 'b']],
  }, press = async (...first) => { await t.key(...first, 's', 'ArrowLeft', 'Control+e', 'Shift+b'); return (await heard()).map((k) => k.toLowerCase()); };
  for (const [tag, [html, passes, uses = []]] of Object.entries(all)) {
    const open = () => (tag === 'pro-dialog' ? t.run(() => { document.querySelector('#x').open = true; }).then(() => t.wait(40)) : t.click(own(tag)));
    await put(html); await open(); eq(await press(...(tag === 'pro-select' ? [] : ['Space'])), [], `${tag}: it keeps all of them`); // Space picks in a select.
    await t.key('Escape', 'Escape');
    await put(html, 'data-pro-keys="shown"'); await open(); is(await isOpen(), true, tag); await heard();
    eq(await press('Space'), passes.map((k) => k.toLowerCase()), `${tag}: as nobody had used them`); is(await isOpen(), true, `${tag} is still open`);
    if (uses.length) { await t.key(...uses); eq(await heard(), [], `${tag} uses these`); }
    eq(await t.said('pick', 'change'), [], `${tag}: nothing in it was pressed`);
    await t.key('Escape'); eq([await heard(), await isOpen()], [[], false], `${tag} closes by Escape, which is its own`);
  }
  clean();
});
test('where the page hears the keys itself, Space in what is open is its own after Tab', async () => {
  await listens(); const shown = 'data-pro-keys="shown"';
  await put(OPENS['pro-menu'], shown); await t.focus('#before'); await t.key('Tab', 'Enter', 'ArrowDown'); await heard(); await t.key('Space'); eq([await heard(), (await t.said('pick')).map((s) => s.value)], [[], ['cut']]);
  await put(OPENS['pro-select'], shown); await t.focus('#before'); await t.key('Tab', 'Space', 'ArrowDown'); await heard(); await t.key('Space'); eq([await heard(), await t.get('#x', 'value')], [[], '2']);
  // The arrows after a press are no Tab.
  await put(OPENS['pro-select'], shown); await t.click('#x'); await t.key('ArrowDown'); await heard(); await t.key('Space'); eq([await heard(), await isOpen(), await t.get('#x', 'value')], [[' '], true, '1']); await t.key('Escape');
  // A button in a popover is pressed by the browser, once the page has left it the key.
  await put('<pro-popover id="x" label="Speed"><pro-button slot="open">Speed</pro-button><pro-button value="one">One</pro-button><pro-button value="two">Two</pro-button></pro-popover>', shown); await t.click(own('pro-popover')); await t.key('Tab'); await heard(); await t.run(() => { window.said = []; }); await t.key('Space'); eq([await heard(), (await t.said('press')).map((s) => s.value)], [[' '], ['two']]); clean();
});
test('where the page hears the keys itself, the arrows after a press on one of a few choices are its own, and after Tab they choose', async () => {
  await listens(); const html = '<pro-segment id="x" label="Side" value="1"><option value="1">One</option><option value="2">Two</option><option value="3">Three</option></pro-segment>', now = () => t.get('#x', 'value');
  await put(html, 'data-pro-keys="shown"'); await t.click('#x', '.set button:nth-child(2)'); is(await now(), '2'); await t.key('ArrowRight', 'ArrowUp', 'Home'); eq([await heard(), await now()], [['ArrowRight', 'ArrowUp', 'Home'], '2']);
  await t.focus('#before'); await t.key('Tab'); await heard(); await t.key('ArrowRight', 'Home'); eq([await heard(), await now()], [[], '1']);
  // Without a table of keys of its own the page has no use for them, and an arrow chooses after a press too.
  await put(html); await t.click('#x', '.set button:nth-child(2)'); await t.key('ArrowRight'); eq([await heard(), await now()], [[], '3']); clean();
});
test('where the page hears the keys itself, a letter in an open list is its own as long as a name is typed', async () => {
  await listens(); const shown = 'data-pro-keys="shown"';
  for (const html of [OPENS['pro-menu'], '<pro-select id="x" value="copy"><option value="copy">Copy</option><option value="cut">Cut</option></pro-select>']) {
    const tag = html.match(/pro-\w+/)[0]; await put(html, shown); await t.click(own(tag)); await heard(); await t.key('c', 'u', 'x'); eq(await heard(), [], `${tag}: “cux” is a name that was begun`);
    await t.wait(750); await t.key('x'); eq(await heard(), ['x'], `${tag}: no line begins with x`); await t.key('Enter'); eq([await heard(), await isOpen()], [[], false], tag);
  }
  // The key that is written on a line is the page's to press.
  await put(OPENS['pro-menu'], shown); await t.click(own('pro-menu')); await heard(); await t.run(() => { window.said = []; }); await t.key('Control+k'); eq([await heard(), await t.said('pick'), await isOpen()], [['k'], [], true]); await t.key('Escape');
  await put(OPENS['pro-menu']); await t.click(own('pro-menu')); await t.run(() => { window.said = []; }); await t.key('Control+k'); eq([await heard(), (await t.said('pick')).map((s) => s.value)], [[], ['copy']]); clean();
});
test('a page that hears the keys itself has Escape before what is open, and may keep it', async () => {
  await t.run(() => { window.first = []; window.keeps = false; addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; window.first.push(document.querySelector('#x').open); if (window.keeps) e.stopPropagation(); }, true); });
  await put(OPENS['pro-menu'], 'data-pro-keys="shown"'); await t.click(own('pro-menu')); await t.run(() => { window.keeps = true; }); await t.key('Escape'); is(await isOpen(), true, 'it was the page’s');
  await t.run(() => { window.keeps = false; }); await t.key('Escape'); eq([await isOpen(), await t.run(() => window.first)], [false, [true, true]]); clean();
});
test('a drawer over the work keeps Escape and nothing else from a page that hears the keys itself', async () => {
  await t.page.setViewportSize({ width: 500, height: 700 }); await listens(); await t.run(() => { window.plays = true; });
  await put('<pro-drawer id="x" label="More"><button id="in">More</button></pro-drawer>', 'data-pro-keys="shown"'); await t.run(() => { document.querySelector('#x').open = true; }); await t.wait(60); await t.focus('#in');
  await t.key('Space', 's', 'ArrowLeft'); eq(await heard(), [' ', 's', 'ArrowLeft']); await t.key('Escape'); eq([await heard(), await isOpen()], [[], false]); clean();
});
test('a question where the thing was pressed keeps what it uses from such a page, and so does a picker', async () => {
  await listens();
  await put('<pro-ask id="x"><pro-button>Delete</pro-button></pro-ask>', 'data-pro-keys="shown"'); await t.click('#x pro-button'); await t.wait(40); await heard(); await t.key('ArrowLeft', 's', 'Escape'); eq(await heard(), ['s']);
  await put('<pro-ask id="x"><pro-button>Delete</pro-button></pro-ask>'); await t.click('#x pro-button'); await t.wait(40); await heard(); await t.key('ArrowLeft', 's', 'Escape'); eq(await heard(), []);
  // A letter that goes on in the search was typed there, whoever had the focus.
  await put(OPENS['pro-picker'], 'data-pro-keys="shown"'); await t.click(own('pro-picker')); await t.run(() => document.querySelector('#x').list.focus()); await heard(); await t.key('s'); eq([await heard(), await t.run(() => document.querySelector('#x').field.value)], [[], 's']); await t.key('Escape', 'Escape'); clean();
});

test('pro-help binds no key where they are only shown', async () => {
  await listens(); const mode = () => t.get('pro-help', 'on'), sheet = () => t.run(() => document.querySelector('pro-help').shadowRoot.querySelector('dialog').open), table = () => t.run(() => window.ui.pageKeys().entries.filter((x) => x.group === 'Help').length);
  const keys = async () => { const { keys: on, askKeys: ask } = await t.run(() => { const { keys, askKeys } = document.querySelector('pro-help'); return { keys, askKeys }; }); return [on, ask].map((k) => k.replace('mod', 'Control').replace('shift', 'Shift').replace('alt', 'Alt').replace(/\+(\w)$/, (_, c) => `+${c}`)); };
  await put('<pro-help></pro-help>'); await t.wait(60); is(await table(), 2); const all = await keys(); await t.key(all[0]); is(await mode(), true, all[0]); await t.key(all[0]); is(await mode(), false); await heard();
  await put('<pro-help></pro-help>', 'data-pro-keys="shown"'); await t.wait(60); is(await table(), 0); await t.key(...all); eq([await mode(), await sheet()], [false, false]); const now = await heard(); is(now.length, 2, String(now)); ok(now.every((k) => !k.endsWith('used')), String(now));
  // It still opens for an app that asks.
  await t.run(() => document.querySelector('pro-help').show()); is(await sheet(), true); await t.key('Escape'); clean();
});

test('Enter in a field that is off sends no form', async () => {
  await t.run(() => { window.sent = 0; document.addEventListener('submit', (e) => { e.preventDefault(); window.sent += 1; }); });
  const sent = async (field) => { await t.put(`<form>${field}<pro-button type="submit">Send</pro-button></form>`); await t.key('Tab', 'Enter'); await t.wait(20); return t.run(() => { const n = window.sent; window.sent = 0; return [n, document.activeElement.localName]; }); };
  for (const tag of ['pro-text', 'pro-search', 'pro-field']) {
    const field = (how) => `<${tag} name="a" value="1" label="Name" ${how}></${tag}>`; eq(await sent(field('')), [1, tag], tag);
    for (const how of ['disabled why="Choose a clip first"', 'aria-disabled="true"']) eq(await sent(field(how)), [0, tag], `${tag} ${how}`);
  }
  // Off while something is typed in it, it sends nothing either.
  await t.put('<form><pro-field name="a" value="1"></pro-field><pro-button type="submit">Send</pro-button></form>'); await t.key('Tab', '7'); await t.run(() => document.querySelector('pro-field').setAttribute('aria-disabled', 'true')); await t.key('Enter'); await t.wait(20); is(await t.run(() => window.sent), 0);
  // What an off search has found is not pressed by it.
  await t.put('<pro-search for="l" aria-disabled="true" label="Find"></pro-search><div id="l"><button onclick="window.sent += 1">Kick</button></div>'); await t.key('Tab', 'Enter'); await t.wait(20); is(await t.run(() => window.sent), 0); clean();
});
test('Enter that sends a form presses nothing of what has the focus after it', async () => {
  for (const tag of ['pro-text', 'pro-search', 'pro-field']) for (const button of ['button', 'pro-button']) {
    await t.put(`<${button} id="b">Open</${button}><form><${tag} name="a" value="1" label="Name"></${tag}><pro-button type="submit">Send</pro-button></form>`);
    await t.run(() => { window.pressed = 0; window.went = 0; const b = document.querySelector('#b'); b.addEventListener('click', () => { window.pressed += 1; }); document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); window.went += 1; b.focus(); }); });
    await t.focus(tag); await t.key('End', '2', 'Enter'); await t.wait(20); eq(await t.run(() => [window.went, window.pressed]), [1, 0], `${tag}, ${button}`);
  }
  clean();
});
