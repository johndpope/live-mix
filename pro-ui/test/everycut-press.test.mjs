// What a page that was written for the browser's own buttons and fields asks of these: that they
// take its drawings, its ARIA and its forms, that it hears first, and that it keeps the value.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { onPage, near } from './tools.mjs';
const t = onPage(), eq = assert.deepEqual, is = assert.equal, ok = assert.ok;

const part = (sel, inside, fn = (el) => el.textContent) => t.run(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return (${fn})(el.shadowRoot.querySelector(${JSON.stringify(inside)}), el); })()`);
const attr = (sel, inside, name) => t.run(([s, i, n]) => document.querySelector(s).shadowRoot.querySelector(i).getAttribute(n), [sel, inside, name]);
const changes = async (type = 'change') => (await t.said(type)).map(({ from, to }) => [from, to]);
// What an app is asked before a choice changes, which the page of the tests does not keep by itself.
const asks = () => t.run(() => document.addEventListener('beforechange', (e) => window.said.push({ type: 'beforechange', full: { from: e.detail.from, to: e.detail.to } })));
const DRAWING = '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 2h12v12H2z"/></svg>';
// What a screen reader is told of a part: its name, what is said of it, and what it has to do with.
const heard = async (sel, inside) => {
  const cdp = await t.context.newCDPSession(t.page), { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(sel)}).shadowRoot.querySelector(${JSON.stringify(inside)})` });
  await cdp.send('Accessibility.enable'); const { nodes: [n] } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false }); await cdp.detach();
  const props = Object.fromEntries((n.properties ?? []).map((p) => [p.name, p.value.relatedNodes ? p.value.relatedNodes.map((r) => r.idref ?? r.text) : p.value.value]));
  return { name: n.name?.value ?? '', value: n.value?.value, description: n.description?.value ?? '', role: n.role?.value, ...props };
};

// ---- What a list is read as
test('a select is read as a list of the browser is: its label is its name, and what is chosen its value', async () => {
  const long = 'Interview with Anna in the kitchen, the second day, camera 2', LIST = `<option value="a">Ay</option><option value="b" label="${long}"></option>`;
  await t.put(`<select id="own" aria-label="Camera">${LIST}</select><pro-select id="a" label="Camera" show-count>${LIST}</pro-select><pro-select id="b" bare label="Camera" value="b" style="width:160px">${LIST}</pro-select><pro-select id="c" aria-label="Camera" placeholder="Choose one" value="">${LIST}</pro-select>`);
  await t.set('#a', { value: 'a' }); await t.wait(40);
  for (const [id, value] of [['a', 'Ay'], ['b', long], ['c', 'Choose one']]) { const { role, name, value: now, hasPopup, expanded } = await heard(`#${id}`, '.open'); eq({ role, name, now, hasPopup, expanded }, { role: 'combobox', name: 'Camera', now: value, hasPopup: 'listbox', expanded: false }, id); }
  await t.click('#a', '.open'); await t.wait(40); is((await heard('#a', '.open')).expanded, true);
});

// ---- A drawing of the page's own
test('a button draws a drawing of the page that stands in it without words', async () => {
  await t.put(`<pro-button id="a" label="Snap">${DRAWING}</pro-button><pro-button id="b" aria-label="Lock"><span>${DRAWING}</span></pro-button><pro-button id="c" label="Cut">Cut</pro-button><pro-button id="d" kind="quiet">${DRAWING.replace('<path', '<title>Guides</title><path')}</pro-button>`);
  for (const id of ['a', 'b', 'd']) {
    const b = await t.at(`#${id}`, 'button'), s = await t.at(`#${id} svg`); is(s.w, 16, id); near(s.x, b.x); near(s.y, b.y, 0.6); near(b.w, b.h); is(await part(`#${id}`, '.w', (el) => el.hidden), false);
  }
  is((await heard('#a', 'button')).name, 'Snap'); is((await heard('#b', 'button')).name, 'Lock'); is((await heard('#c', 'button')).name, 'Cut'); is((await heard('#d', 'button')).name, 'Guides');
  // In a bar without room its words give way, and it does not.
  await t.run(() => document.querySelector('#a').setAttribute('data-pro-wordless', '')); await t.run(() => document.querySelector('#a').touch()); await t.wait(20); is((await t.at('#a svg')).w, 16);
  await t.set('#a', { busy: true }); await t.wait(20); ok((await t.at('#a', '.turn')).w > 0); is((await t.at('#a svg')).w, 0); near((await t.at('#a', '.turn')).x, (await t.at('#a', 'button')).x);
});
test('a drawing in the slot of its icon stands before the words, and gives way to a sign', async () => {
  await t.put(`<pro-button id="a">${DRAWING.replace('<svg', '<svg slot="icon"')}Split</pro-button><pro-button id="b" label="Split">${DRAWING.replace('<svg width="16" height="16"', '<svg slot="icon"')}</pro-button>`);
  const s = await t.at('#a svg'), w = await t.at('#a', '.w'), b = await t.at('#b svg'); is(s.w, 16); ok(s.r <= w.l && w.l - s.r < 8); near(s.y, w.y, 1); is(b.w, 16); near(b.x, (await t.at('#b', 'button')).x);
  is((await heard('#a', 'button')).name, 'Split'); is((await heard('#b', 'button')).name, 'Split');
  await t.set('#a', { failed: 'The disk is full' }); await t.wait(20); is((await t.at('#a svg')).w, 0); ok((await t.at('#a', '.i svg')).w > 0);
  await t.set('#a', { failed: '' }); await t.wait(20); is((await t.at('#a svg')).w, 16);
});
test('a drawing written with the words stands on one line with them, before them, after them and on both sides', async () => {
  const small = DRAWING.replace('width="16" height="16"', 'width="10" height="10"'), WAYS = [`${DRAWING}Export`, `<span>${DRAWING}Export</span>`, `<span>${DRAWING}</span> Export`, `<span>${DRAWING}<span>Export</span></span>`, `Export${small}`, `<span>Export ${small}</span>`, `${DRAWING}Export${small}`, `${DRAWING.replace(' width="16" height="16"', '')}Export`];
  const sizes = ['', 'size="small"', 'size="large"', 'kind="first"', 'kind="quiet"', 'on', 'data-finger'];
  for (const scheme of ['graphite', 'paper']) for (const size of sizes) {
    await t.put(`<div data-pro-scheme="${scheme}" ${size === 'data-finger' ? 'data-pro-size="finger"' : ''} style="font:20px/3 serif"><i id="gap" style="display:block;width:var(--pro-gap)"></i><pro-button id="own" ${size}>Export</pro-button>${WAYS.map((w, i) => `<pro-button id="b${i}" ${size}>${w}</pro-button>`).join('')}</div>`);
    const { high, gap, all } = await t.run((n) => {
      const mid = (r) => (r.top + r.bottom) / 2, one = (b, signs) => { const text = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let node; while (text.nextNode()) if (text.currentNode.data.trim()) node = text.currentNode; const r = document.createRange(), at = node.data.indexOf('Export'); r.setStart(node, at); r.setEnd(node, at + 6);
        const w = r.getBoundingClientRect(), box = b.shadowRoot.querySelector('button').getBoundingClientRect(), all = signs.map((s) => s.getBoundingClientRect()), left = Math.min(w.left, ...all.map((s) => s.left)), right = Math.max(w.right, ...all.map((s) => s.right));
        return { h: box.height, word: mid(w) - mid(box), signs: all.map((s) => mid(s) - mid(box)), gaps: all.map((s) => (s.left < w.left ? w.left - s.right : s.left - w.right)), sides: left - box.left - (box.right - right) }; };
      return { high: document.querySelector('#own').offsetHeight, gap: document.querySelector('#gap').getBoundingClientRect().width, all: Array.from({ length: n }, (_, i) => { const b = document.querySelector(`#b${i}`); return one(b, [...b.querySelectorAll('svg')]); }) };
    }, WAYS.length);
    all.forEach((b, i) => { const what = `${scheme} ${size}: ${WAYS[i].replace(/<svg.*?<\/svg>/g, '[sign]')} ${JSON.stringify(b)}`; const by = (a, to, room) => ok(Math.abs(a - to) <= room, `${a}, ${to}: ${what}`); by(b.h, high, 0.1); by(b.word, 0, 1); for (const y of b.signs) by(y, 0, 1); for (const g of b.gaps) by(g, gap, 0.6); by(b.sides, 0, 1); });
  }
  eq(t.errors, []);
});
test('a dot that only a stylesheet draws, and a state, stand on one line with the words as a drawing does', async () => {
  const dot = '<span class="dot"></span>', state = '<pro-state is="ready"></pro-state>';
  await t.put(`<style>.dot { width: 8px; height: 8px; background: red; }</style><i id="gap" style="display:block;width:var(--pro-gap)"></i>${[`${dot}Record`, `${state}Record`, `<span>${dot}<b>Record</b></span>`].map((w, i) => `<pro-button id="b${i}">${w}</pro-button>`).join('')}`);
  const { gap, all } = await t.run(() => ({ gap: document.querySelector('#gap').offsetWidth, all: ['b0', 'b1', 'b2'].map((id) => { const b = document.querySelector(`#${id}`), sign = b.querySelector('.dot, pro-state').getBoundingClientRect(), r = document.createRange(), text = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); r.selectNodeContents(text.nextNode()); const w = r.getBoundingClientRect(), box = b.getBoundingClientRect(); return { w: sign.width, gap: w.left - sign.right, mid: (sign.top + sign.bottom - box.top - box.bottom) / 2, h: box.height }; }) }));
  for (const b of all) { ok(b.w >= 8, JSON.stringify(b)); ok(Math.abs(b.gap - gap) < 0.6, JSON.stringify(b)); ok(Math.abs(b.mid) <= 1, JSON.stringify(b)); is(b.h, 24); }
  eq(t.errors, []);
});
test('a button of two lines is as high while it is pressed', async () => {
  await t.put('<pro-button id="a" kind="first" note="2 tracks">Start recording</pro-button>'); const high = () => t.run(() => document.querySelector('#a').shadowRoot.querySelector('button').offsetHeight), p = await t.at('#a');
  is(await high(), 36); await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); is(await high(), 36); await t.page.mouse.up();
});
test('beside something higher a button stands at the middle, and one in lines takes the height', async () => {
  await t.put('<div style="display:flex;height:40px"><pro-button id="a">Cut</pro-button><pro-button id="b" kind="first">Export</pro-button><pro-button id="c" kind="cell">Cell</pro-button></div>');
  const [a, b, c] = await t.run(() => ['a', 'b', 'c'].map((id) => { const el = document.querySelector(`#${id}`), host = el.getBoundingClientRect(), box = el.shadowRoot.querySelector('button').getBoundingClientRect(); return [box.top - host.top, host.bottom - box.bottom, box.height]; }));
  eq(a, [8, 8, 24]); eq(b, [4, 4, 32]); eq(c, [0, 0, 40]);
});
test('the words of a state stand at the middle of a button, however high the drawing is whose place they take', async () => {
  const high = DRAWING.replace('width="16" height="16"', 'width="24" height="24"');
  for (const inner of ['Export', DRAWING, high, `${high}Export`, `<span>${high}Export</span>`]) for (const how of ['done="Saved"', 'busy="Exporting"', 'on label-on="Stop"']) {
    await t.put(`<div style="font:20px/3 serif"><pro-button id="a" label="Export" ${how}>${inner}</pro-button></div>`);
    const off = await t.run(() => { const b = document.querySelector('#a').shadowRoot, words = [...b.querySelectorAll('.b, .c')].find((x) => x.textContent && !x.matches('.out')); if (!words) return null; const r = document.createRange(); r.selectNodeContents(words); const w = r.getBoundingClientRect(), box = b.querySelector('button').getBoundingClientRect(); return (w.top + w.bottom - box.top - box.bottom) / 2; });
    if (off === null) ok(/label-on/.test(how) && !inner.includes('Export'), `${how}: ${inner}`); else ok(Math.abs(off) <= 1, `${off}: ${how} ${inner}`);
  }
});
test('what changes deep in a button is drawn too, and its name follows', async () => {
  await t.put(`<pro-button id="a" aria-label="Record"><span>${DRAWING}</span></pro-button><pro-button id="b" keys="mod+k" data-pro-keys="shown">Start</pro-button>`); const box = () => t.at('#a', 'button');
  await t.run(() => { document.querySelector('#a span').textContent = 'Stop it'; document.querySelector('#b').firstChild.data = 'Stop'; }); await t.wait(20);
  const word = await t.at('#a span'), b = await box(); ok(word.l - b.l > 6 && b.r - word.r > 6, JSON.stringify([word, b])); is((await heard('#b', 'button')).name, 'Stop');
  await t.run((d) => { document.querySelector('#a span').innerHTML = d; }, DRAWING); await t.wait(20); near((await box()).w, (await box()).h); near((await t.at('#a svg')).x, (await box()).x);
  await t.run((d) => { const b = document.querySelector('#b'); b.innerHTML = `${d}Stop`; }, DRAWING); await t.wait(20); await t.run(() => { document.querySelector('#b svg').slot = 'icon'; }); await t.wait(20); is(await part('#b', '.has', (el) => el.hidden), false);
});
// What stands beside the pointer once it has rested there.
const restsOn = async (sel, inside) => { const p = await t.at(sel, inside); await t.page.mouse.move(p.x, p.y); await t.wait(1100); const said = await t.run(() => [...document.querySelectorAll('body > [popover]')].filter((el) => el.matches(':popover-open')).map((el) => (el.shadowRoot ?? el).textContent).join()); await t.page.mouse.move(890, 690); await t.wait(400); return said; };
test('a button with a drawing of the page says its name where the pointer rests', async () => {
  await t.put(`<pro-button id="a" label="Snap">${DRAWING}</pro-button><pro-button id="b" aria-label="Lock">${DRAWING.replace('<svg', '<svg slot="icon"')}</pro-button><pro-button id="c" label="Cut">Cut</pro-button>`);
  for (const [id, name] of [['a', 'Snap'], ['b', 'Lock']]) ok((await restsOn(`#${id}`)).startsWith(name), id); is(await restsOn('#c'), '');
});

// ---- What the page says of it
const FIVE = [['pro-button', 'button', 'label="Go"'], ['pro-switch', '[role=switch]', 'label="Snap"'], ['pro-select', '.open', 'label="Rate" value="a"', '<option value="a">A</option>'], ['pro-segment', '.set', 'label="Fit" value="a"', '<option value="a">A</option>'], ['pro-text', '.in', 'label="Title"'], ['pro-field', 'input', 'label="Gain" value="1"']];
test('what describes a control outside of it is read inside of it', async () => {
  await t.put(`<p id="more">It stays on this machine.</p><p id="last">Until you quit.</p>${FIVE.map(([tag, , attrs, inner = '']) => `<${tag} ${attrs} aria-describedby="more">${inner}</${tag}>`).join('')}`);
  for (const [tag, inside] of FIVE) { is((await heard(tag, inside)).description, 'It stays on this machine.', tag); is(await attr(tag, inside, 'aria-description'), 'It stays on this machine.', tag); }
  // It follows: other words, another thing beside it, and what the element says itself.
  await t.run(() => { document.querySelector('#more').textContent = 'It is sent.'; document.querySelector('pro-button').setAttribute('aria-describedby', 'more last'); Object.assign(document.querySelector('pro-switch'), { disabled: true, why: 'No clip' }); document.querySelector('pro-text').wrong = 'No slashes'; document.querySelector('pro-select').removeAttribute('aria-describedby'); }); await t.wait(20);
  is((await heard('pro-button', 'button')).description, 'It is sent. Until you quit.'); is((await heard('pro-switch', '[role=switch]')).description, 'No clip It is sent.'); is((await heard('pro-text', '.in')).description, 'No slashes It is sent.'); is((await heard('pro-select', '.open')).description, '');
  // What comes on the page later is found as the focus comes.
  await t.run(() => { document.querySelector('pro-select').setAttribute('aria-describedby', 'late'); }); await t.wait(20); await t.run(() => document.querySelector('#at').insertAdjacentHTML('beforeend', '<p id="late">Came later.</p>')); await t.focus('pro-select'); await t.wait(20); is((await heard('pro-select', '.open')).description, 'Came later.');
});
test('where the browser cannot point out of a shadow root, the words themselves are read', async () => {
  await t.run(() => { delete Element.prototype.ariaDescribedByElements; delete Element.prototype.ariaControlsElements; });
  await t.put('<p id="more">It stays on this machine.</p><pro-button label="Go" why="No clip" disabled aria-describedby="more" aria-description="Costs nothing." aria-controls="more"></pro-button>');
  is((await heard('pro-button', 'button')).description, 'No clip. Costs nothing. It stays on this machine.'); is(await attr('pro-button', 'button', 'aria-controls'), 'more');
});
test('what a page says of a control by ARIA is said of the control inside, and follows', async () => {
  await t.put(`<div id="menu"></div>${FIVE.map(([tag, , attrs, inner = '']) => `<${tag} ${attrs} aria-description="Costs nothing" aria-current="page" aria-keyshortcuts="Control+S" title="All of it" aria-controls="menu">${inner}</${tag}>`).join('')}`);
  for (const [tag, inside] of FIVE) { eq(await part(tag, inside, (el) => [el.getAttribute('aria-description'), el.getAttribute('aria-current'), el.getAttribute('aria-keyshortcuts'), el.title, el.ariaControlsElements.map((x) => x.id)]), ['Costs nothing', 'page', 'Control+S', 'All of it', ['menu']], tag); }
  await t.run((all) => { for (const [tag] of all) { const el = document.querySelector(tag); el.setAttribute('aria-current', 'step'); for (const a of ['aria-description', 'aria-keyshortcuts', 'title', 'aria-controls']) el.removeAttribute(a); } }, FIVE); await t.wait(20);
  for (const [tag, inside] of FIVE) eq(await part(tag, inside, (el) => [el.hasAttribute('aria-description'), el.getAttribute('aria-current'), el.hasAttribute('aria-keyshortcuts'), el.title, el.hasAttribute('aria-controls')]), [false, 'step', false, '', false], tag);
  // Why it is off is said before what the page has as its tip.
  await t.set('pro-button', { disabled: true, why: 'No clip' }); await t.run(() => { document.querySelector('pro-button').title = 'All of it'; }); await t.wait(20); is(await part('pro-button', 'button', (el) => el.title), 'No clip');
});
test('a list of the page stands by a field, and the line that is chosen in it is read from the field', async () => {
  await t.put('<ul id="all" role="listbox"><li id="one" role="option">One</li><li id="two" role="option">Two</li></ul><pro-text id="f" label="Ask" enter="line" aria-autocomplete="list" aria-controls="all" aria-activedescendant="one"></pro-text>');
  const reads = () => part('#f', '.in', (el) => [el.getAttribute('aria-autocomplete'), el.ariaControlsElements?.map((x) => x.id) ?? null, el.ariaActiveDescendantElement?.id ?? null]); eq(await reads(), ['list', ['all'], 'one']);
  await t.run(() => document.querySelector('#f').setAttribute('aria-activedescendant', 'two')); await t.wait(20); eq(await reads(), ['list', ['all'], 'two']);
  await t.run(() => { const el = document.querySelector('#f'); el.removeAttribute('aria-activedescendant'); el.removeAttribute('aria-controls'); }); await t.wait(20); eq(await reads(), ['list', null, null]);
});
test('a page that draws a frame round a field and what goes with it takes the field its own', async () => {
  await t.put('<style>#f::part(frame) { border-color: transparent; background: none; box-shadow: none; }</style><pro-text id="f" label="Ask" enter="line"></pro-text>'); await t.focus('#f'); await t.wait(20);
  eq(await part('#f', '.frame', (el) => { const s = getComputedStyle(el); return [s.borderTopColor, s.backgroundColor, s.boxShadow]; }), ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', 'none']);
});
test('a title that the page takes away is said no more', async () => {
  await t.put('<div style="padding:60px"><pro-text id="x" label="Title" title="All of it"></pro-text><pro-check id="c" label="Captions" title="All of it"></pro-check><pro-segment id="s" label="Fit" value="a" title="All of it"><option value="a">A</option></pro-segment></div>');
  for (const [id, inside] of [['x', '.in'], ['c', 'button'], ['s', '.set button']]) { ok((await restsOn(`#${id}`, inside)).startsWith('All of it'), id); await t.run((i) => document.querySelector(`#${i}`).removeAttribute('title'), id); await t.wait(20); is(await restsOn(`#${id}`, inside), '', id); }
});
test('a button that has no menu any more says so', async () => {
  await t.put('<pro-button id="a" label="Add" more></pro-button><pro-button id="b" label="Add" more aria-haspopup="dialog"></pro-button>'); const pop = (id) => attr(`#${id}`, 'button', 'aria-haspopup'); eq([await pop('a'), await pop('b')], ['menu', 'dialog']);
  await t.set('#a', { more: false }); await t.run(() => document.querySelector('#b').removeAttribute('aria-haspopup')); await t.wait(20); eq([await pop('a'), await pop('b')], [null, 'menu']);
});
test('an attribute of ARIA that is empty is what React makes of true', async () => {
  await t.put('<pro-button label="More" aria-expanded aria-haspopup aria-current aria-describedby aria-keyshortcuts></pro-button><pro-button id="b" label="More" aria-expanded="false" aria-haspopup="dialog"></pro-button><pro-select label="Rate" aria-expanded aria-haspopup="menu"><option value="a">A</option></pro-select>');
  eq(await part('pro-button', 'button', (el) => ['expanded', 'haspopup', 'current', 'describedby', 'keyshortcuts'].map((n) => el.getAttribute(`aria-${n}`))), ['true', 'true', 'true', null, null]);
  eq(await part('#b', 'button', (el) => [el.getAttribute('aria-expanded'), el.getAttribute('aria-haspopup')]), ['false', 'dialog']);
  // A select opens its own list, and says so itself.
  eq(await part('pro-select', '.open', (el) => [el.getAttribute('aria-expanded'), el.getAttribute('aria-haspopup')]), ['false', 'listbox']);
});

// ---- Off, and reached
test('a button that the page says is off keeps the focus, tells that it refused, and does nothing', async () => {
  await t.put('<form id="f"><pro-button id="b" type="submit" label="Send" aria-disabled="true"></pro-button></form><pro-button id="c" label="Go" aria-disabled="false"></pro-button><pro-button id="d" label="Go" aria-disabled></pro-button>');
  await t.run(() => { window.told = []; for (const type of ['press', 'click', 'refused', 'submit']) document.addEventListener(type, (e) => { e.preventDefault(); window.told.push(type); }); });
  await t.focus('#b'); await t.key('Enter', 'Space'); await t.click('#b'); is(await t.focused(), 'pro-button#b'); await t.run(() => document.querySelector('#b').click()); eq(await t.run(() => window.told), ['refused', 'refused', 'refused', 'refused']);
  eq(await part('#b', 'button', (b, el) => [b.disabled, b.getAttribute('aria-disabled'), b.tabIndex, el.disabled, getComputedStyle(b).color === getComputedStyle(el.ownerDocument.querySelector('#d').shadowRoot.querySelector('button')).color]), [false, 'true', 0, true, true]);
  await t.run(() => { window.told = []; document.querySelector('#b').setAttribute('aria-disabled', 'false'); }); await t.click('#b'); eq(await t.run(() => window.told), ['press', 'click']); eq(await part('#c', 'button', (b, el) => [b.getAttribute('aria-disabled'), el.disabled]), ['false', false]);
});
test('the first button that is off does not light under the pointer', async () => {
  await t.put('<pro-button id="a" kind="first">Move</pro-button><pro-button id="b" kind="first" aria-disabled="true">Move</pro-button>'); const edge = (id) => t.style(`#${id}`, 'button', 'boxShadow');
  const lit = async (id) => { await t.page.mouse.move(400, 400); const p = await t.at(`#${id}`), was = await edge(id); await t.page.mouse.move(p.x, p.y); await t.wait(200); return (await edge(id)) !== was; };
  eq([await lit('a'), await lit('b')], [true, false]);
});
test('what else the page says is off is drawn so, reached and refused', async () => {
  await t.put('<pro-switch id="s" label="Snap" aria-disabled="true"></pro-switch><pro-switch id="o" label="Snap" disabled why="No clip"></pro-switch><pro-select id="l" label="Rate" value="a" aria-disabled="true"><option value="a">A</option><option value="b">B</option></pro-select>');
  await t.click('#s', '[role=switch]'); is(await t.get('#s', 'on'), false); is(await t.focused(), 'pro-switch#s'); await t.focus('#l'); await t.key('Enter'); is(await t.run(() => document.querySelector('#l').hasAttribute('open')), false); is((await t.said('refused')).length, 2);
  is(await t.style('#s', '.word', 'color'), await t.style('#o', '.word', 'color'));
});
test('a text that the page says is off is read and not written', async () => {
  await t.put('<pro-text id="x" label="Title" value="Take" aria-disabled="true"></pro-text><pro-search id="s" value="low" aria-disabled="true"></pro-search>'); for (const id of ['x', 's']) { const was = await t.get(`#${id}`, 'value'); await t.focus(`#${id}`); await t.key('End', 'a', 'Backspace', 'Backspace'); is(await t.get(`#${id}`, 'value'), was); is(await part(`#${id}`, '.in', (el) => el.value), was); is(await t.run(() => document.activeElement.id), id); await t.key('Escape'); is(await t.get(`#${id}`, 'value'), was); await t.focus(`#${id}`); await t.set(`#${id}`, { value: 'New' }); is(await part(`#${id}`, '.in', (el) => el.value), 'New'); }
});
test('what does not hear that it is off is not drawn so', async () => {
  await t.put('<pro-knob id="a" label="Drive" value="5"></pro-knob><pro-knob id="b" label="Drive" value="5" aria-disabled="true"></pro-knob><pro-knob id="c" label="Drive" value="5" disabled></pro-knob>'); const colour = (id) => t.style(`#${id}`, '.label', 'color');
  is(await t.get('#b', 'disabled'), false); is(await colour('b'), await colour('a')); assert.notEqual(await colour('c'), await colour('a'));
});

// ---- At once
test('a control that is put on and given the focus in the same breath has it', async () => {
  await t.put('<pro-button id="b" label="Go" disabled></pro-button><pro-text id="x" label="Title" disabled></pro-text><pro-select id="l" label="Rate" disabled><option value="a">A</option></pro-select><pro-segment id="s" label="Fit" disabled><option value="a">A</option></pro-segment><pro-switch id="w" label="Snap" disabled></pro-switch><pro-slider id="i" label="Gain" disabled></pro-slider><pro-colour id="c" label="Ink" value="#ff0000" disabled></pro-colour>');
  eq(await t.run(() => ['b', 'x', 'l', 's', 'w', 'i', 'c'].map((id) => { const el = document.querySelector(`#${id}`); el.disabled = false; el.focus(); return document.activeElement?.id; })), ['b', 'x', 'l', 's', 'w', 'i', 'c']);
  // Also what only comes in as it is drawn: a field of more lines is another one.
  eq(await t.run(async () => { const el = document.querySelector('#x'); document.activeElement.blur(); el.lines = 3; el.focus(); await Promise.resolve(); await Promise.resolve(); return [document.activeElement.id, el.shadowRoot.activeElement?.localName]; }), ['x', 'textarea']);
});
test('who asks in the same task reads what it is now', async () => {
  await t.put('<pro-button id="b" label="Loop" toggle></pro-button><pro-switch id="w" label="Snap"></pro-switch><pro-check id="c" label="Captions"></pro-check>');
  eq(await t.run(() => { const [b, w, c] = ['b', 'w', 'c'].map((id) => document.querySelector(`#${id}`)), own = (el) => el.shadowRoot.querySelector('button:not(.dot)'), of = (el, name) => own(el).getAttribute(name); b.on = true; w.on = true; c.on = true; const on = [of(b, 'aria-pressed'), of(w, 'aria-checked'), of(c, 'aria-checked')]; b.disabled = true; w.disabled = true; w.why = 'No clip'; return [on, own(b).disabled, of(b, 'aria-disabled'), own(w).disabled, of(w, 'aria-disabled')]; }), [['true', 'true', 'true'], true, 'true', false, 'true']);
});

// ---- A key that is only shown
test('a key that the page has itself is shown and not bound, on one button and on the whole page', async () => {
  await t.put('<pro-button id="a" keys="mod+d" data-pro-keys="shown">Duplicate</pro-button><pro-button id="b" keys="mod+e">Export</pro-button><div id="in"></div>');
  // Also from a part of the page that has a shadow root of its own.
  await t.run(() => { const root = document.querySelector('#in').attachShadow({ mode: 'open' }); root.innerHTML = '<pro-button keys="mod+b">Blade</pro-button><pro-segment label="Tool" value="a"><option value="a" data-keys="v">A</option><option value="b" data-keys="n">B</option></pro-segment>'; document.querySelector('#in').dataset.proKeys = 'shown'; for (const el of root.children) { el.touch(); el.addEventListener('change', () => window.said.push({ type: 'inner' })); el.addEventListener('press', () => window.said.push({ type: 'inner' })); } }); await t.wait(20);
  is(await part('#a', 'kbd'), 'Ctrl+D'); is(await part('#a', 'kbd', (el) => el.hidden), false); await t.key('Control+d', 'Control+b', 'n'); eq(await t.order(), []); await t.key('Control+e'); eq(await t.order(), ['press']);
  await t.run(() => { document.documentElement.dataset.proKeys = 'shown'; document.querySelector('#at').innerHTML = '<pro-button id="c" keys="mod+e">Export</pro-button>'; window.said = []; }); await t.wait(40); await t.key('Control+e'); eq(await t.order(), []); is(await part('#c', 'kbd'), 'Ctrl+E'); await t.run(() => delete document.documentElement.dataset.proKeys);
});

// ---- Forms
const form = (html, on = '') => t.put(`<div id="root"><form>${html}</form></div>`).then(() => t.run((h) => { window.went = []; document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); window.went.push([...new FormData(e.target)].map((p) => p.join('=')).join('&')); }); if (h) document.querySelector('#root').addEventListener('click', (e) => { window.went.push('click'); if (h === 'no') e.preventDefault(); }); }, on)), went = () => t.run(() => window.went.splice(0));
test('Enter in one of two fields sends the form by its first button that sends', async () => {
  await form('<input name="a" value="1"><input name="b" value="2"><pro-button label="Back"></pro-button><pro-button type="submit" name="by" value="x">Go</pro-button><pro-button type="submit" name="by" value="y">Or</pro-button>', 'heard');
  await t.focus('input'); await t.key('Enter'); eq(await went(), ['click', 'a=1&b=2&by=x']); eq((await t.said('press')).map((p) => p.value), ['x']);
  await t.run(() => document.querySelector('[name=by]').before(Object.assign(document.createElement('button'), { textContent: 'Own' }))); await t.focus('input'); await t.key('Enter'); eq(await went(), ['click', 'a=1&b=2']);
  // What the page keeps from the browser is kept from this too.
  await t.run(() => { document.querySelector('form > button').remove(); document.querySelector('input').addEventListener('keydown', (e) => e.preventDefault()); }); await t.focus('input'); await t.key('Enter'); eq(await went(), []);
  await t.put('<form><input type="checkbox"><textarea></textarea><pro-button type="submit">Go</pro-button></form>'); await t.run(() => { window.went = []; document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); window.went.push('sent'); }); }); await t.focus('textarea'); await t.key('Enter'); eq(await went(), []);
});
test('a form whose button is off is not sent by Enter', async () => {
  for (const off of ['disabled', 'disabled why="Choose a name"', 'aria-disabled="true"']) for (const field of ['<input name="a" value="1">', '<input name="a" value="1"><input name="b">', '<pro-text name="a" value="1"></pro-text>']) { await form(`${field}<pro-button type="submit" ${off}>Go</pro-button>`); await t.focus('form > *'); await t.key('Enter'); eq(await went(), [], `${off} ${field}`); }
});
test('a number is sent by Enter too, where a button sends its form', async () => {
  await form('<pro-field name="a" label="Width" value="1"></pro-field><pro-button type="submit">Go</pro-button>'); await t.focus('pro-field'); await t.page.keyboard.type('12'); await t.key('Enter'); eq(await went(), ['a=12']);
  await t.page.keyboard.type('wide'); await t.key('Enter'); eq(await went(), []); // What is no number is not sent.
  await form('<pro-field name="a" label="Width" value="1"></pro-field>'); await t.focus('pro-field'); await t.key('Enter'); eq(await went(), []);
});
test('a form is sent once the page has heard the click, and not where it said no', async () => {
  await form('<pro-text name="a" value="1"></pro-text><pro-button id="b" type="submit" name="by" value="x">Go</pro-button><pro-button id="r" type="reset">Reset</pro-button>', 'heard');
  await t.click('#b'); eq(await went(), ['click', 'a=1&by=x']); await t.focus('#b'); await t.key('Enter'); eq(await went(), ['click', 'a=1&by=x']); await t.key('Space'); eq(await went(), ['click', 'a=1&by=x']);
  await t.run(() => document.querySelector('#b').click()); eq(await went(), ['click', 'a=1&by=x']); is(await t.run(() => document.querySelector('#b').press()), true); eq(await went(), ['a=1&by=x']);
  await t.set('pro-text', { value: '2' }); await t.click('#r'); is(await t.get('pro-text', 'value'), '1'); await went();
  // Heard anywhere up to the root, also where nothing past it hears it any more.
  await t.run(() => document.querySelector('#root').addEventListener('click', (e) => e.stopPropagation())); await t.click('#b'); eq(await went(), ['click', 'a=1&by=x']);
  await form('<pro-text name="a" value="1"></pro-text><pro-button id="b" type="submit">Go</pro-button><pro-button id="r" type="reset">Reset</pro-button>', 'no'); await t.set('pro-text', { value: '2' }); await t.click('#b'); await t.click('#r'); eq(await went(), ['click', 'click']); is(await t.get('pro-text', 'value'), '2');
  await t.focus('pro-text'); await t.key('Enter'); eq(await went(), ['click']);
});
test('a form that lacks something is not sent, and a button in it that sends nothing is just pressed', async () => {
  await form('<pro-text name="a" needed></pro-text><pro-button id="b" type="submit">Go</pro-button><pro-button id="c">Just</pro-button>'); await t.click('#b'); eq(await went(), []); is(await t.focused(), 'pro-text'); await t.click('#c'); eq(await went(), []); is((await t.said('press')).length, 2);
});

// ---- Writing
const typeIn = async (sel, text) => { await t.focus(sel); await t.key('End'); await t.page.keyboard.type(text); };
test('the page hears Enter and Escape before a field does what it does, and may keep them', async () => {
  await t.put('<pro-text id="x" label="Title" value="Take"></pro-text><div id="l"><button>Low cut</button></div><pro-search id="s" for="l"></pro-search>');
  await t.run(() => { window.told = []; for (const el of document.querySelectorAll('#x, #s')) el.addEventListener('key', (e) => { window.told.push([e.detail.key, e.detail.event.type, el.value]); if (window.no === 'event') e.preventDefault(); if (window.no === 'native') e.detail.event.preventDefault(); }); for (const type of ['change', 'click']) document.addEventListener(type, () => window.told.push(type)); });
  const now = () => t.run(() => window.told.splice(0));
  await typeIn('#x', '!'); await t.key('Enter'); eq(await now(), [['Enter', 'keydown', 'Take!'], 'change']); await t.page.keyboard.type('?'); await t.key('Escape'); eq(await now(), [['Escape', 'keydown', 'Take!?']]); is(await t.get('#x', 'value'), 'Take!');
  for (const no of ['event', 'native']) {
    await t.run((n) => { window.no = n; }, no); await typeIn('#x', '1'); await t.key('Enter', 'Escape'); const v = await t.get('#x', 'value'); eq(await now(), [['Enter', 'keydown', v], ['Escape', 'keydown', v]]); ok(v.endsWith('1')); is(await t.focused(), 'pro-text#x');
    await typeIn('#s', 'low'); await now(); await t.key('Enter', 'Escape'); eq(await now(), [['Enter', 'keydown', 'low'], ['Escape', 'keydown', 'low']]); is(await t.focused(), 'pro-search#s'); await t.run(() => { window.no = ''; }); await t.key('Enter'); eq(await now(), [['Enter', 'keydown', 'low'], 'click']); await t.key('Escape'); is(await t.get('#s', 'value'), ''); await now();
  }
  // What was stopped on its way down is kept from it as well.
  await t.run(() => document.addEventListener('keydown', (e) => e.preventDefault(), true)); await t.focus('#x'); const was = await t.get('#x', 'value'); await t.key('Escape', 'Enter'); is(await t.get('#x', 'value'), was); ok(!(await now()).includes('change'));
});
test('a new line and a question are the page\'s to keep too', async () => {
  await t.put('<pro-text id="x" label="Note" lines="2"></pro-text><pro-text id="q" label="Ask" enter="send"></pro-text>'); await t.run(() => { for (const el of document.querySelectorAll('pro-text')) el.addEventListener('key', (e) => { if (!e.detail.event.shiftKey) e.preventDefault(); }); });
  await typeIn('#x', 'a'); await t.key('Enter'); is(await t.get('#x', 'value'), 'a'); await t.key('Shift+Enter'); is(await t.get('#x', 'value'), 'a\n'); await typeIn('#q', 'a'); await t.key('Enter'); is(await t.get('#q', 'value'), 'a'); eq(await t.said('send'), []);
});
test('a field of lines is as high as its words once the letters of the page have come', async () => {
  await t.put('<div style="width:220px"><pro-text id="x" label="Notes" lines="2" most="9" value="What is said here fills two lines of the field."></pro-text></div>'); await t.wait(60);
  const high = () => t.run(() => document.querySelector('#x').shadowRoot.querySelector('textarea').offsetHeight), before = await high();
  // Wider letters in place of the first: a page's own have come, or a person chose others.
  await t.run(() => document.querySelector('#x').style.setProperty('--pro-font', 'monospace')); await t.wait(80); assert.ok(await high() > before + 10, `${await high()} after ${before}`);
  await t.run(() => document.querySelector('#x').style.removeProperty('--pro-font')); await t.wait(80); assert.equal(await high(), before);
});
test('a field that keeps by Enter grows by a line with Shift and Enter', async () => {
  await t.put('<form id="f"><pro-text id="x" label="Note" enter="keep"></pro-text><button>Go</button></form>'); await t.run(() => { window.sent = 0; document.querySelector('#f').addEventListener('submit', (e) => { e.preventDefault(); window.sent += 1; }); });
  const high = () => part('#x', '.in', (el) => el.clientHeight), one = await high(); is(await part('#x', '.go', (el) => el.hidden), true); is(await part('#x', '.in', (el) => el.enterKeyHint), 'done');
  await typeIn('#x', 'a'); await t.key('Shift+Enter'); await t.page.keyboard.type('b'); eq([await t.get('#x', 'value'), await t.run(() => window.sent)], ['a\nb', 0]); ok(await high() > one + 10);
  await t.key('Enter'); eq([await t.get('#x', 'value'), await t.run(() => window.sent)], ['a\nb', 1]); eq((await t.said('change')).map((e) => e.to), ['a\nb']);
});
test('a field that is one line high at first begins a new line by Enter where the page says so', async () => {
  await t.put('<form id="f"><pro-text id="x" label="Say" enter="line"></pro-text><button>Go</button></form>'); await t.run(() => { window.sent = 0; document.querySelector('#f').addEventListener('submit', (e) => { e.preventDefault(); window.sent += 1; }); });
  const high = () => part('#x', '.in', (el) => el.clientHeight), one = await high(); is(await part('#x', '.go', (el) => el.hidden), true); is(await part('#x', '.in', (el) => el.enterKeyHint), 'enter');
  await typeIn('#x', 'a'); await t.key('Enter'); await t.page.keyboard.type('b'); eq([await t.get('#x', 'value'), await t.run(() => window.sent)], ['a\nb', 0]); ok(await high() > one + 10);
});
test('a script chooses the letters of a field as in the browser\'s own', async () => {
  await t.put('<pro-text id="x" label="Title" value="First cut"></pro-text>'); const chosen = () => part('#x', '.in', (el, host) => [el.selectionStart, el.selectionEnd, host.selectionStart, host.selectionEnd]);
  await t.run(() => { const x = document.querySelector('#x'); x.focus(); x.select(); }); eq(await chosen(), [0, 9, 0, 9]); await t.run(() => document.querySelector('#x').setSelectionRange(2, 4)); eq(await chosen(), [2, 4, 2, 4]);
  // What was set a moment ago is there already.
  eq(await t.run(() => { const x = document.querySelector('#x'); document.activeElement.blur(); x.value = 'Another cut'; x.select(); return [x.selectionStart, x.selectionEnd]; }), [0, 11]);
});
test('a field passes on what the browser asks of it', async () => {
  await t.put('<pro-text id="x" label="Mail" type="email" autocomplete="username" inputmode="numeric" enterkeyhint="next" maxlength="5" minlength="2" pattern="[a-z]+" required readonly></pro-text><pro-text id="y" label="Note"></pro-text>');
  eq(await part('#x', '.in', (el) => [el.type, el.autocomplete, el.inputMode, el.enterKeyHint, el.maxLength, el.required || el.getAttribute('aria-required'), el.readOnly]), ['email', 'username', 'numeric', 'next', 5, 'true', true]);
  eq(await part('#y', '.in', (el) => [el.type, el.autocomplete, el.inputMode, el.enterKeyHint, el.maxLength]), ['text', 'off', 'text', 'done', -1]);
  for (const [type, own] of [['url', 'url'], ['tel', 'tel'], ['password', 'password'], ['number', 'text'], ['text', 'text']]) { await t.set('#y', { type }); await t.wait(10); is(await part('#y', '.in', (el) => el.type), own); }
});
test('what an empty field asks for is as grey as the field when it is off', async () => {
  await t.put('<pro-text id="x" label="Title" placeholder="Name" disabled></pro-text><pro-text id="y" label="Title" value="Take" disabled></pro-text><pro-text id="z" label="Title" placeholder="Name"></pro-text>');
  const ink = (id, of) => part(id, '.in', `(el) => getComputedStyle(el, ${JSON.stringify(of)}).color`); is(await ink('#x', '::placeholder'), await ink('#y', '')); ok(await ink('#z', '::placeholder') !== await ink('#x', '::placeholder'));
});
test('no more letters go in than may, and what is wrong with the rest holds the form', async () => {
  await t.put('<form><pro-text id="x" name="x" label="Name" maxlength="4"></pro-text></form><input id="i">'); await typeIn('#x', 'abcdef'); is(await t.get('#x', 'value'), 'abcd');
  const wrong = (props) => t.run((p) => { const x = document.querySelector('#x'); document.activeElement.blur(); Object.assign(x, { value: '', maxlength: null, minlength: null, pattern: '', type: 'text', required: false }, p); return [document.querySelector('form').checkValidity(), x.validationMessage]; }, props);
  await t.focus('#i'); eq(await wrong({ value: 'a' }), [true, '']); eq(await wrong({ required: true }), [false, 'Needed']); eq(await wrong({ value: 'a', minlength: 3 }), [false, '2 too few']); eq(await wrong({ minlength: 3 }), [true, '']);
  eq(await wrong({ value: 'A1', pattern: '[a-z]+' }), [false, 'Not written as asked']); eq(await wrong({ value: 'ab', pattern: '[a-z]+' }), [true, '']); eq(await wrong({ value: 'someone', type: 'email' }), [false, 'Not an email address']); eq(await wrong({ value: 'some@one.test', type: 'email' }), [true, '']); eq(await wrong({ value: 'one.test', type: 'url' }), [false, 'Not a web address']); eq(await wrong({ value: 'https://one.test', type: 'url' }), [true, '']);
});
test('a field with autofocus has the focus when it comes, and takes it from nothing that was given it since', async () => {
  await t.put('<button id="b">Open</button><div id="in"></div>'); await t.focus('#b'); await t.run(() => { document.querySelector('#in').innerHTML = '<pro-text id="x" label="Title" autofocus></pro-text>'; }); await t.wait(20); is(await t.focused(), 'pro-text#x');
  await t.run(() => { document.querySelector('#in').innerHTML = '<pro-text id="y" label="Title" autofocus></pro-text><input id="i">'; document.querySelector('#i').focus(); }); await t.wait(20); is(await t.focused(), 'input#i');
});
test('a field that the page controls has what the page sets, also under the hand, with the caret where it was', async () => {
  await t.put('<pro-text id="x" label="Title" value="" controlled></pro-text><pro-text id="y" label="Title" value="keep" controlled></pro-text>'); await t.run(() => { const x = document.querySelector('#x'); x.addEventListener('input', (e) => { x.value = x.value.toUpperCase(); }); });
  await typeIn('#x', 'ac'); is(await part('#x', '.in', (el) => el.value), 'AC'); await t.key('ArrowLeft'); await t.page.keyboard.type('b'); await t.wait(20); eq(await part('#x', '.in', (el) => [el.value, el.selectionStart]), ['ABC', 2]); await t.key('Enter'); eq(await changes(), [['', 'ABC']]);
  // From elsewhere, while someone writes.
  await t.set('#x', { value: 'ABCD' }); await t.wait(20); eq(await part('#x', '.in', (el) => [el.value, el.selectionStart]), ['ABCD', 2]);
  // What the page does not take is not there.
  await t.run(() => { window.said = []; window.saw = []; document.querySelector('#y').addEventListener('input', (e) => window.saw.push(e.target.value)); }); await typeIn('#y', 'z'); await t.wait(20); eq(await t.run(() => window.saw), ['keepz']); is(await part('#y', '.in', (el) => el.value), 'keep'); is(await t.get('#y', 'value'), 'keep'); await t.key('Enter'); eq(await changes(), []);
});
test('a page that takes what is written a moment later, or as it is, keeps the caret too', async () => {
  await t.put('<pro-text id="x" label="Title" value="" controlled></pro-text>'); await t.run(() => { const x = document.querySelector('#x'); x.addEventListener('input', () => { const { value } = x; if (window.same) x.value = value; else queueMicrotask(() => { x.value = value; }); }); });
  for (const same of [false, true]) { await t.run((s) => { window.same = s; document.querySelector('#x').value = ''; }, same); await t.wait(20); await typeIn('#x', 'ac'); await t.key('ArrowLeft'); await t.page.keyboard.type('b'); await t.wait(20); eq(await part('#x', '.in', (el, host) => [el.value, el.selectionStart, host.value]), ['abc', 2, 'abc']); await t.key('End'); }
});
test('a longer text that the page writes under the hand leaves a caret at the end at its end, and one in the middle where it was', async () => {
  await t.put('<pro-text id="x" label="Title" lines="2" value="Take" controlled></pro-text>'); await t.focus('#x'); const caret = () => part('#x', '.in', (el) => [el.selectionStart, el.selectionEnd]);
  await t.key('End'); await t.set('#x', { value: 'The second take' }); await t.wait(20); eq(await caret(), [15, 15]); await t.key('Home', 'ArrowRight'); await t.set('#x', { value: 'The second take of two' }); await t.wait(20); eq(await caret(), [1, 1]);
});
test('letters come in the order they were written where the page takes them a moment after they were shown', async () => {
  await t.put('<pro-text id="x" label="Title" value="" controlled></pro-text>'); await t.run(() => { const x = document.querySelector('#x'); x.addEventListener('input', () => { const { value } = x; setTimeout(() => { x.value = value; }, 5); }); }); await t.focus('#x');
  const slowly = async (text) => { for (const c of text) { await t.page.keyboard.type(c); await t.wait(30); } }; await slowly('ab'); is(await t.get('#x', 'value'), 'ab'); await t.key('ArrowLeft'); await slowly('cd'); eq(await part('#x', '.in', (el) => [el.value, el.selectionStart]), ['acdb', 3]);
});
test('Escape is the page\'s where nothing is left to drop, and what is dropped is drawn before the field is left', async () => {
  await t.put('<div id="d"><pro-text id="x" label="Title" value="Take"></pro-text><pro-text id="y" label="Title" value="Take" controlled></pro-text></div>');
  await t.run(() => { const y = document.querySelector('#y'); window.up = 0; window.left = []; document.querySelector('#d').addEventListener('keydown', (e) => { if (e.key === 'Escape') window.up += 1; }); y.addEventListener('input', () => { const { value } = y; queueMicrotask(() => { y.value = value; y.title = value; }); }); y.addEventListener('focusout', () => window.left.push(y.title)); });
  const up = () => t.run(() => { const n = window.up; window.up = 0; return n; });
  await typeIn('#x', '!'); await t.key('Escape'); is(await up(), 0); is(await t.focused(), 'body'); is(await t.get('#x', 'value'), 'Take');
  await typeIn('#x', '!'); await t.key('Backspace', 'Escape'); is(await up(), 1); is(await t.focused(), 'pro-text#x');
  await typeIn('#y', '!'); await t.key('Escape'); await t.wait(20); is(await up(), 0); eq(await t.run(() => window.left), ['Take']);
  // The page has put it back itself, on the way down.
  await t.run(() => document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelector('#y').value = 'Take'; }, true)); await typeIn('#y', '?'); await t.key('Escape'); is(await up(), 1); is(await t.focused(), 'pro-text#y');
});
test('what the page says is wrong is drawn so, in no words but its own', async () => {
  await t.put('<p id="why">That name is taken.</p><pro-text id="x" label="Name" value="Take" aria-invalid="true" aria-describedby="why"></pro-text><pro-text id="y" label="Name" value="Take" aria-invalid="false"></pro-text>');
  const bad = (id) => part(id, '.frame', (el, host) => [el.classList.contains('bad'), host.shadowRoot.querySelector('.in').getAttribute('aria-invalid'), host.shadowRoot.querySelector('.wrong-why').hidden]);
  eq(await bad('#x'), [true, 'true', true]); eq(await bad('#y'), [false, 'false', true]); is((await heard('#x', '.in')).description, 'That name is taken.');
  await t.run(() => { document.querySelector('#x').removeAttribute('aria-invalid'); document.querySelector('#y').setAttribute('aria-invalid', 'true'); }); await t.wait(20); eq(await bad('#x'), [false, 'false', true]); eq(await bad('#y'), [true, 'true', true]);
  await t.put('<pro-field id="f" label="From" value="3" aria-invalid="true"></pro-field>'); const field = () => part('#f', '.box', (el, host) => [el.classList.contains('wrong'), el.querySelector('input').getAttribute('aria-invalid'), host.shadowRoot.querySelector('.under').textContent]); eq(await field(), [true, 'true', '']);
  await t.run(() => document.querySelector('#f').setAttribute('aria-invalid', 'false')); await t.wait(20); eq(await field(), [false, 'false', '']);
});
test('several texts that differ and stay so are told as no change', async () => {
  await t.put('<pro-text id="x" label="Title" value="keep" mixed controlled></pro-text>'); await typeIn('#x', 'z'); await t.wait(20); await t.key('Enter'); is(await t.get('#x', 'mixed'), true); eq(await changes(), []);
});

// ---- What the app refuses never shows
const PICKS = '<option value="a" data-keys="1">A</option><option value="b" data-keys="2">B</option><option value="c">C</option>';
test('a choice of a segment that the app controls is asked for and shows once it is set', async () => {
  await asks(); await t.put(`<pro-segment id="s" label="Fit" value="a" controlled>${PICKS}</pro-segment>`); const on = () => part('#s', '.is-on', (el) => el.value), b = (n) => t.at('#s', `.set button:nth-child(${n})`);
  await t.run(() => { window.seen = []; const s = document.querySelector('#s'), set = s.shadowRoot.querySelector('.set'); new MutationObserver(() => window.seen.push(set.querySelector('.is-on')?.value)).observe(set, { subtree: true, attributes: true, attributeFilter: ['class', 'aria-checked'] }); });
  const p = await b(2); await t.page.mouse.click(p.x, p.y); await t.wait(20); is(await on(), 'a'); is(await t.get('#s', 'value'), 'a'); eq(await changes('beforechange'), [['a', 'b']]); eq((await t.order()).filter((x) => /^(input|change)$/.test(x)), []); ok(!(await t.run(() => window.seen)).includes('b'));
  // A press that slides on asks for where it ends, a key for the one beside it, and the key of one for that.
  await t.drag(p, await b(3)); await t.focus('#s'); await t.key('ArrowRight', '2'); eq((await changes('beforechange')).slice(1), [['a', 'c'], ['a', 'b'], ['a', 'b']]); is(await t.run(() => document.querySelector('#s').pick('c')), false); is(await on(), 'a');
  await t.set('#s', { value: 'b' }); await t.wait(20); is(await on(), 'b');
  await t.put(`<pro-segment id="m" label="Fit" value="a" many controlled>${PICKS}</pro-segment>`); await t.drag(await t.at('#m', '.set button:nth-child(2)'), await t.at('#m', '.set button:nth-child(3)')); eq(await changes('beforechange'), [['a', 'a,b,c']]); is(await t.get('#m', 'value'), 'a');
});
test('a choice of a select that the app controls is asked for and shows once it is set', async () => {
  await asks(); await t.put(`<pro-select id="s" label="Fit" value="a" steps controlled>${PICKS}</pro-select>`); const text = () => part('#s', '.shown');
  await t.focus('#s'); await t.key('Enter', 'ArrowDown', 'Enter'); await t.wait(20); is(await text(), 'A'); await t.key('Alt+ArrowDown', 'c'); await t.click('#s', '.next'); eq(await changes('beforechange'), [['a', 'b'], ['a', 'b'], ['a', 'c'], ['a', 'b']]); is(await text(), 'A'); eq(await changes(), []); eq(await t.said('input'), []);
  await t.set('#s', { value: 'b' }); await t.wait(20); is(await text(), 'B');
});
test('a choice may be refused where the app does not set it itself', async () => {
  await t.put(`<pro-select id="s" label="Fit" value="a">${PICKS}</pro-select><pro-segment id="g" label="Fit" value="a">${PICKS}</pro-segment>`); await t.run(() => document.addEventListener('beforechange', (e) => { if (e.detail.to === 'b') e.preventDefault(); }));
  for (const id of ['s', 'g']) { eq(await t.run((i) => { const el = document.querySelector(`#${i}`); return [el.pick('b'), el.value, el.pick('c'), el.value]; }, id), [false, 'a', true, 'c']); }
  await t.set('#g', { value: 'a' }); await t.wait(20); await t.click('#g', '.set button:nth-child(2)'); is(await t.get('#g', 'value'), 'a'); await t.click('#g', '.set button:nth-child(3)'); is(await t.get('#g', 'value'), 'c');
});
test('a switch and a tick that the app controls show what it sets', async () => {
  await asks();
  await t.put('<pro-switch id="w" label="Snap" controlled></pro-switch><pro-check id="c" label="Captions" controlled></pro-check>');
  for (const [id, own] of [['w', '[role=switch]'], ['c', 'button']]) { const say = () => attr(`#${id}`, own, 'aria-checked'); await t.click(`#${id}`, own); await t.wait(20); is(await say(), 'false'); eq((await changes('beforechange')).at(-1), [false, true]); await t.set(`#${id}`, { on: true }); is(await say(), 'true'); }
  const s = await t.at('#w', '[role=switch]'); await t.drag({ x: s.l + 24, y: s.y }, { x: s.l + 4, y: s.y }); await t.wait(20); is(await attr('#w', '[role=switch]', 'aria-checked'), 'true'); eq(await changes(), []);
});
test('a control that the app sets in its answer tells no change beside that', async () => {
  await t.put(`<pro-segment id="s" label="Fit" value="a" controlled>${PICKS}</pro-segment><pro-select id="l" label="Fit" value="a" controlled>${PICKS}</pro-select>`); await t.run(() => document.addEventListener('beforechange', (e) => { e.target.value = e.detail.to; }));
  await t.click('#s', '.set button:nth-child(2)'); await t.focus('#l'); await t.key('b'); eq([await t.get('#s', 'value'), await t.get('#l', 'value')], ['b', 'b']); eq(await changes(), []);
});
test('the focus of a segment goes to what the app chose after a press, so Space does not put back the one before', async () => {
  await t.put(`<pro-segment id="s" label="Fit" value="a" controlled>${PICKS}</pro-segment>`); await t.run(() => document.querySelector('#s').addEventListener('beforechange', (e) => { const { to } = e.detail, s = e.target; setTimeout(() => { s.value = to; }, 30); }));
  await t.click('#s', '.set button:nth-child(3)'); await t.wait(80); eq([await t.get('#s', 'value'), await t.run(() => document.querySelector('#s').shadowRoot.activeElement.value)], ['c', 'c']);
  await t.key('Space'); await t.wait(60); is(await t.get('#s', 'value'), 'c'); await t.key('ArrowLeft'); await t.wait(60); eq([await t.get('#s', 'value'), await t.run(() => document.querySelector('#s').shadowRoot.activeElement.value)], ['b', 'b']);
});
test('a switch that the app controls stays as it is while a hand slides it', async () => {
  await asks(); await t.put('<pro-switch id="w" label="Snap" controlled></pro-switch><pro-switch id="f" label="Snap"></pro-switch>'); const on = (id) => part(`#${id}`, '[role=switch]', (el) => el.classList.contains('on'));
  for (const [id, shows] of [['w', false], ['f', true]]) { const s = await t.at(`#${id}`, '.way'); await t.drag({ x: s.l + 4, y: s.y }, { x: s.l + 22, y: s.y }, { hold: true }); is(await on(id), shows, id); await t.page.mouse.up(); await t.wait(20); is(await on(id), shows, id); } eq(await changes('beforechange'), [[false, true], [false, true]]);
});
test('what a control inside of another asks is not asked of the page', async () => {
  await asks(); await t.put('<pro-lfo label="Wobble" on></pro-lfo><pro-colour label="Ink" value="#ff0000"></pro-colour>'); await t.run(() => { const at = (tag, inside) => document.querySelector(tag).shadowRoot.querySelector(inside), s = at('pro-lfo', 'pro-segment'); document.addEventListener('key', () => window.said.push({ type: 'key' })); window.picked = s.pick(s.options.find((o) => o.value !== s.value).value); at('pro-colour', 'pro-text').focus(); }); await t.key('Enter');
  is(await t.run(() => window.picked), true); eq((await t.order()).filter((x) => /beforechange|key/.test(x)), []);
});
test('a number that the app controls is told as it is asked for, and shows what the app sets', async () => {
  await t.put('<pro-field id="f" label="Width" value="10" min="0" max="100" steps controlled></pro-field>'); const shown = () => part('#f', 'input', (el) => el.value), told = async (k) => (await t.said(k)).map((x) => x.value ?? [x.from, x.to]);
  await t.run(() => { window.saw = []; document.querySelector('#f').addEventListener('input', (e) => window.saw.push(e.target.value)); });
  await t.focus('#f'); await t.page.keyboard.type('20'); await t.key('Tab'); await t.wait(20); is(await shown(), '10'); is(await t.get('#f', 'value'), 10); eq(await told('input'), [20]); eq(await told('change'), [[10, 20]]); eq(await t.run(() => window.saw), [20]);
  await t.run(() => { window.said = []; }); await t.click('#f', '.more'); await t.wait(20); is(await shown(), '10'); eq(await told('input'), [11]); eq(await told('change'), [[10, 11]]); eq((await t.order()).filter((x) => /grab|release/.test(x)), ['grab', 'release']);
  // What the app takes is shown as the hand goes, and what it takes a part of too.
  await t.run(() => { window.said = []; const f = document.querySelector('#f'); f.addEventListener('input', (e) => { f.value = Math.min(30, e.detail.value); }); }); const p = await t.at('#f', 'input'); await t.drag({ x: p.x, y: p.y }, { x: p.x + 160, y: p.y }, { hold: true }); is(await shown(), '30'); await t.page.mouse.up(); await t.wait(20); is(await shown(), '30'); is((await told('change')).length, 1); is((await told('change'))[0][0], 10);
});

// ---- A drawing of an option
const FONTS = '<option value="inter" label="Inter"></option><option value="mono" label="Mono"></option><option value="plain">Plain</option><span slot="inter" id="i1" style="font-family:serif">Inter</span><b slot="mono" id="i2" aria-label="M">Mono</b><i slot="plain" id="i3" style="display:block;width:12px;height:12px;background:red"></i>';
test('an option of a select has a drawing of the page, in the list and where it is chosen', async () => {
  await t.put(`<pro-select id="s" label="Font" value="inter">${FONTS}</pro-select>`); const over = async (id, inside) => { const a = await t.at(`#${id}`), b = await t.at('#s', inside); return a.w > 0 && a.l >= b.l - 1 && a.r <= b.r + 1 && a.t >= b.t - 1 && a.b <= b.b + 1; };
  ok(await over('i1', '.open'), 'chosen'); is((await t.at('#i2')).w, 0); { const { name, value } = await heard('#s', '.open'); eq([name, value], ['Font', 'Inter']); }
  await t.click('#s', '.open'); await t.wait(30); for (const [id, n] of [['i1', 0], ['i2', 1], ['i3', 2]]) ok(await over(id, `[data-i="${n}"]`), id); is(await part('#s', '[data-i="2"] .n'), 'Plain'); is(await part('#s', '.shown', (el) => el.innerText), 'Inter');
  eq(await Promise.all([0, 1, 2].map(async (n) => (await heard('#s', `[data-i="${n}"]`)).name)), ['Inter', 'Mono', 'Plain']);
  await t.key('ArrowDown', 'Enter'); await t.wait(30); ok(await over('i2', '.open'), 'the next'); is((await t.at('#i1')).w, 0); is(await t.get('#s', 'value'), 'mono'); is((await heard('#s', '.open')).value, 'Mono');
  // What only has a sign beside its words keeps both.
  await t.set('#s', { value: 'plain' }); await t.wait(20); ok(await over('i3', '.open')); is(await part('#s', '.shown'), 'Plain'); ok((await t.at('#i3')).r <= (await t.at('#s', '.shown')).l);
});
test('a segment that has to stay on one line cuts what has no room, the longest first', async () => {
  const cut = (id, name) => `<span slot="${id}" id="${id}" style="display:flex;min-width:0"><span style="overflow:hidden;text-overflow:ellipsis">${name}</span><kbd style="flex:none">1</kbd></span>`;
  for (const fill of ['', 'fill="false"']) {
    await t.put(`<div style="width:300px"><pro-segment id="s" bare label="Camera" value="a" cuts ${fill}><option value="a" label="A"></option><option value="b" label="B"></option><option value="c" label="C"></option>${cut('a', 'Desk')}${cut('b', 'Camera of the guest at the window')}${cut('c', 'Camera of the host at the other window')}</pro-segment><pro-segment id="w" bare label="Which" value="a" cuts ${fill}><option value="a">All of it</option><option value="b">The camera of the guest at the window 2</option><option value="c">Nothing at all</option></pro-segment></div>`); await t.wait(60);
    for (const id of ['s', 'w']) { const s = await t.at(`#${id}`, '.set'); is(s.h, 24); ok(s.w <= 300.5, `${s.w}`); const all = await part(`#${id}`, '.set', (el) => [...el.children].map((b) => { const r = b.getBoundingClientRect(); return [r.top - el.getBoundingClientRect().top, r.right - el.getBoundingClientRect().right]; })); ok(all.every(([top, right]) => top < 2 && right <= 0.5), JSON.stringify(all)); }
    // What is short is whole, and each drawing ends inside its choice with what it keeps to its end.
    for (const [id, n] of [['a', 1], ['b', 2], ['c', 3]]) { const a = await t.at(`#${id} kbd`), b = await t.at('#s', `.set button:nth-child(${n})`); ok(a.w > 0 && a.r <= b.r + 0.5 && a.l >= b.l, `${id}: ${JSON.stringify([a, b])}`); }
    is(await t.run(() => { const el = document.querySelector('#a > span'); return el.scrollWidth <= el.clientWidth; }), true); const w = await part('#w', '.set', (el) => [...el.querySelectorAll('.w > span')].map((x) => x.textContent)); is(w[0], 'All of it'); ok(/^The.*….*2$/.test(w[1]), w[1]);
  }
  // The ring lies inside a choice that is cut, so on the chosen one it is in the colour of the words there.
  await t.key('Tab'); const [ring, words, ground] = await part('#s', '.is-on', (el) => { const s = getComputedStyle(el); return [el.matches(':focus-visible') && s.outlineColor, s.color, s.backgroundColor]; }); is(ring, words); ok(ring !== ground);
  // Where there is no room at all it still has no second line.
  const wide = (width) => t.run((w) => { document.querySelector('#s').parentElement.style.width = w; }, width); await wide('24px'); await t.wait(60); is((await t.at('#w', '.set')).h, 24);
  // With room for them all it is as any other.
  await wide('800px'); await t.wait(60); is(await part('#w', '.set', (el) => el.classList.contains('cut')), false);
});
test('an option of a segment has a drawing of the page, and is called by its label', async () => {
  await t.put(`<pro-segment id="s" label="Font" value="inter">${FONTS}</pro-segment>`);
  for (const [id, n] of [['i1', 1], ['i2', 2], ['i3', 3]]) { const a = await t.at(`#${id}`), b = await t.at('#s', `.set button:nth-child(${n})`); ok(a.w > 0 && a.l >= b.l && a.r <= b.r, id); near(a.y, b.y, 2); }
  eq(await Promise.all([1, 2, 3].map(async (n) => (await heard('#s', `.set button:nth-child(${n})`)).name)), ['Inter', 'Mono', 'Plain']); is(await part('#s', '.set button:nth-child(3) .w'), 'Plain'); is(await part('#s', '.set button:nth-child(1)', (el) => el.title), 'Inter');
  await t.click('#s', '.set button:nth-child(2)'); is(await t.get('#s', 'value'), 'mono');
  // Without room for them all they go on to a second line, and none lies over another.
  await t.run(() => { document.querySelector('#s').style.width = '160px'; document.querySelector('#s').bare = true; document.querySelector('#i2').textContent = 'Mono, which has a very long name'; }); await t.wait(60); for (const [id, n] of [['i1', 1], ['i2', 2], ['i3', 3]]) { const a = await t.at(`#${id}`), b = await t.at('#s', `.set button:nth-child(${n})`); ok(a.w > 0 && a.l >= b.l && a.r <= b.r, `${id} in ${JSON.stringify(b)}`); }
  // A drawing that goes leaves the words, and one that changes by itself draws nothing anew.
  await t.run(() => document.querySelector('#i1').remove()); await t.wait(20); ok((await part('#s', '.set button:nth-child(1)', (el) => el.innerText)).includes('Inter'));
  is(await t.run(async () => { const s = document.querySelector('#s'), draw = s.draw; let n = 0; s.draw = function drawn() { n += 1; draw.call(this); }; document.querySelector('#i2').textContent = 'Mono!'; await new Promise((r) => setTimeout(r, 20)); return n; }), 0);
});

// ---- React
const MODULES = process.env.MODULES ?? fileURLToPath(new URL('../../node_modules', import.meta.url)), react = existsSync(`${MODULES}/react-dom`) && existsSync(`${MODULES}/rolldown`);
let bundled = null; const files = []; after(() => files.splice(0));
const reacts = async (view) => {
  const { rolldown } = await import(`${MODULES}/rolldown/dist/index.mjs`), dir = mkdtempSync(`${tmpdir()}/pro-ui-press-`);
  writeFileSync(`${dir}/main.jsx`, `import * as React from 'react'; import { createRoot } from 'react-dom/client'; const { useState } = React; window.told = []; const told = (name) => (e) => { const d = (e.nativeEvent ?? e).detail; window.told.push([name, d?.to ?? d?.value ?? d?.key ?? null]); }; window.renders = 0;\nfunction App() { const [n, again] = useState(0); window.again = () => again((x) => x + 1); window.renders += 1; ${view} }\ncreateRoot(document.querySelector('#at')).render(<App />);`);
  bundled = await rolldown({ input: `${dir}/main.jsx`, platform: 'browser', logLevel: 'silent', resolve: { alias: { react: `${MODULES}/react`, 'react-dom': `${MODULES}/react-dom` } }, transform: { define: { 'process.env.NODE_ENV': '"development"' }, jsx: { runtime: 'automatic', development: false } } });
  await bundled.write({ file: `${dir}/out.js`, format: 'iife', codeSplitting: false }); const code = readFileSync(`${dir}/out.js`, 'utf8');
  await t.run(() => { window.warned = []; console.error = (...all) => window.warned.push(all.join(' ')); }); await t.page.addScriptTag({ content: code }); await t.page.waitForFunction(() => document.querySelector('#at').firstElementChild); await t.wait(60);
};
const toldNow = () => t.run(() => window.told.splice(0));
test('React: what a page writes on a tag reaches the control inside', { skip: !react && 'There is no React here' }, async () => {
  await reacts(`return <form onSubmit={(e) => { e.preventDefault(); told('submit')(e); }}><p id="more">Costs nothing</p>
    <pro-button id="b" aria-label="Guides" aria-describedby="more" aria-expanded={true} aria-haspopup="dialog" aria-controls="more" aria-current={false} aria-keyshortcuts="Control+G" title="Shows them" data-pro-keys="shown" keys="mod+g" onClick={told('click')}><svg width="16" height="16"><path d="M0 0h16v16H0z" /></svg></pro-button>
    <pro-button id="o" aria-disabled={true} onClick={told('off')}>Off</pro-button><pro-button id="u" aria-disabled={false} disabled={false}>On</pro-button>
    <pro-text id="x" label="Name" name="x" type="email" autoComplete="username" inputMode="email" enterKeyHint="next" maxLength={12} minLength={2} pattern=".+" required readOnly={false} autoFocus onkey={told('key')} />
    <pro-button id="s" type="submit" onClick={(e) => { if (window.no) e.preventDefault(); }}>Send</pro-button></form>;`);
  eq(await part('#b', 'button', (el) => [el.getAttribute('aria-label'), el.ariaDescribedByElements.map((x) => x.id), el.getAttribute('aria-expanded'), el.getAttribute('aria-haspopup'), el.ariaControlsElements.map((x) => x.id), el.getAttribute('aria-current'), el.getAttribute('aria-keyshortcuts'), el.title]), ['Guides', ['more'], 'true', 'dialog', ['more'], 'false', 'Control+G', 'Shows them']); is((await t.at('#b svg')).w, 16);
  await t.key('Control+g'); await t.click('#o'); await t.click('#b'); eq(await toldNow(), [['click', null]]); eq([await t.get('#o', 'disabled'), await t.get('#u', 'disabled')], [true, false]);
  eq(await part('#x', '.in', (el) => [el.type, el.autocomplete, el.inputMode, el.enterKeyHint, el.maxLength, el.readOnly]), ['email', 'username', 'email', 'next', 12, false]);
  await t.run(() => { window.no = true; }); await typeIn('#x', 'a@b.test'); await t.click('#s'); eq(await toldNow(), []); await t.run(() => { window.no = false; }); await t.click('#s'); await t.focus('#x'); await t.key('Enter'); eq(await toldNow(), [['submit', null], ['key', 'Enter'], ['submit', null]]); eq(await t.run(() => window.warned), []); eq(t.errors, []);
});
test('React: a field with autoFocus has the focus, and one that is controlled shows what the page keeps', { skip: !react && 'There is no React here' }, async () => {
  await reacts(`const [v, set] = useState(''); window.set = set; return <><input id="i" /><pro-text id="x" label="Name" autoFocus controlled value={v} onInput={(e) => { told('input')(e); set(e.target.value.toUpperCase().replace('X', '')); }} onChange={told('change')} /></>;`);
  is(await t.focused(), 'pro-text#x'); await t.page.keyboard.type('acx'); await t.key('ArrowLeft'); await t.page.keyboard.type('b'); await t.wait(40); eq(await part('#x', '.in', (el, host) => [el.value, el.selectionStart, host.value]), ['ABC', 2, 'ABC']); await t.key('Enter'); eq((await toldNow()).map(([k]) => k), ['input', 'input', 'input', 'input', 'change']);
  await t.run(() => window.set('FROM AFAR')); await t.wait(40); eq(await part('#x', '.in', (el) => [el.value, el.selectionStart]), ['FROM AFAR', 2]);
});
test('React: a choice is told once, and is what the page keeps', { skip: !react && 'There is no React here' }, async () => {
  await reacts(`const [v, set] = useState('a'), [w, turn] = useState(false), [f, size] = useState(10), free = { onInput: told('input'), onChange: told('change') }, may = (e) => { told('before')(e); if (e.detail.to !== 'c') set(e.detail.to); };
    const all = ['a', 'b', 'c'].map((o) => <option key={o} value={o} label={o.toUpperCase()} />), drawn = ['a', 'b', 'c'].map((o) => <b key={'d' + o} slot={o} className={'d-' + o}>{o}</b>);
    return <><pro-select id="s" label="Font" controlled value={v} onbeforechange={may}>{all}{drawn}</pro-select><pro-segment id="g" label="Font" controlled value={v} onbeforechange={may}>{all}{drawn}</pro-segment>
      <pro-switch id="w" label="Snap" controlled on={w} onbeforechange={(e) => { told('before')(e); turn(e.detail.to); }} /><pro-check id="c" label="Snap" controlled on={w} onbeforechange={told('before')} /><pro-field id="f" label="Width" controlled value={f} onInput={(e) => { told('input')(e); size(Math.min(e.target.value, 15)); }} onChange={told('change')} />
      <pro-segment id="u" label="Free" value="a" {...free}>{all}</pro-segment><pro-switch id="t" label="Free" {...free} /></>;`);
  const shown = () => t.run(() => ['s', 'g'].map((id) => document.querySelector(`#${id}`).value));
  await t.click('#g', '.set button:nth-child(2)'); await t.wait(40); eq(await shown(), ['b', 'b']); await t.click('#g', '.set button:nth-child(3)'); await t.wait(40); eq(await shown(), ['b', 'b']); is(await part('#g', '.is-on', (el) => el.value), 'b'); eq(await toldNow(), [['before', 'b'], ['before', 'c']]);
  await t.click('#w', '[role=switch]'); await t.wait(40); eq([await t.get('#w', 'on'), await t.get('#c', 'on')], [true, true]); await t.click('#c', 'button'); await t.wait(40); is(await t.get('#c', 'on'), true); eq(await toldNow(), [['before', true], ['before', false]]);
  await t.focus('#f'); await t.page.keyboard.type('20'); await t.key('Tab'); await t.wait(40); is(await part('#f', 'input', (el) => el.value), '15'); eq(await toldNow(), [['input', 20], ['change', 20]]);
  await t.click('#u', '.set button:nth-child(2)'); await t.click('#t', '[role=switch]'); eq(await toldNow(), [['input', 'b'], ['change', 'b'], ['input', true], ['change', true]]);
  // Drawn again with the same props, neither the focus nor an open list moves.
  await t.focus('#s'); await t.key('Enter', 'ArrowUp'); const now = () => part('#s', '.list', (el, host) => [host.hasAttribute('open'), el.querySelector('.at')?.dataset.i, document.activeElement.id]), was = await now(), n = await t.run(() => window.renders); eq(was, [true, '0', 's']); await t.run(() => window.again()); await t.wait(40); ok(await t.run(() => window.renders) > n); eq(await now(), was); await t.key('Escape'); eq(await t.run(() => window.warned), []); eq(t.errors, []);
});

// ---- A menu that the app opens, ticks and closes
const LIST = `<pro-button id="b" style="position:absolute;left:40px;top:40px">More</pro-button><pro-menu id="m" label="Tools" controlled hides-why>
  <pro-item value="a" type="radio" on>Speech</pro-item><pro-item value="b" type="radio">Music</pro-item><hr><pro-item value="c" type="check" label="Snap to the beat">Snap</pro-item><pro-item value="d" disabled why="Nothing is selected">Split</pro-item></pro-menu>`;
const listed = async (html = LIST) => {
  await t.put(html); await t.run(() => { window.menu = []; const m = document.querySelector('#m'), b = document.querySelector('#b'); for (const type of ['pick', 'closed', 'refused']) m.addEventListener(type, (e) => window.menu.push([type, e.detail.how ?? e.detail.why ?? e.detail.value])); b.addEventListener('click', () => { window.menu.push(['button', m.open]); if (m.open) m.close(); else m.show(b); }); });
};
const heardOf = () => t.run(() => window.menu.splice(0));
const litNow = () => t.run(() => { const a = document.activeElement; return a.localName === 'pro-item' ? a.value : a.localName; });
test('a menu that the app keeps ticks nothing and closes at no line, and its button closes it', async () => {
  await listed(); await t.click('#b'); eq(await heardOf(), [['button', false]]); is(await litNow(), 'pro-menu', 'after a press no line is lit');
  await t.wait(300); for (const id of ['b', 'c']) await t.click(`[value=${id}]`); eq(await heardOf(), [['pick', 'b'], ['pick', 'c']]); eq(await t.run(() => [...document.querySelectorAll('pro-item')].filter((x) => x.on).map((x) => x.value)), ['a']); is(await t.get('#m', 'open'), true);
  await t.click('#b'); eq(await heardOf(), [['button', true], ['closed', 'button']]); is(await t.get('#m', 'open'), false); is(await t.run(() => document.activeElement.id), 'b');
  await t.click('#b'); await t.page.mouse.click(700, 500); eq(await heardOf(), [['button', false], ['closed', 'outside']]);
  await t.key('Tab'); await t.focus('#b'); await t.key('Enter'); is(await litNow(), 'a', 'after a key the line that is on is lit'); await t.key('Escape'); eq(await heardOf(), [['button', false], ['closed', 'escape']]); eq(t.errors, []);
});
test('why a line is off is told and not drawn where the app says it, and a line may have a longer name', async () => {
  await listed(); const tall = async () => (await t.at('[value=d]')).h; await t.focus('#b'); await t.key('Enter'); is(await tall(), (await t.at('[value=a]')).h);
  const line = (v) => t.run((x) => { const el = document.querySelector(`[value=${x}]`); return [el.getAttribute('aria-label'), el.getAttribute('aria-description'), el.shadowRoot.querySelector('.detail').hidden]; }, v);
  eq(await line('d'), ['Split', 'Nothing is selected', true]); eq(await line('c'), ['Snap to the beat', null, true]);
  await t.key('End'); is(await litNow(), 'd'); await t.key('Enter'); eq((await heardOf()).at(-1), ['refused', 'Nothing is selected']);
  await t.set('#m', { hidesWhy: false }); await t.wait(20); is((await line('d'))[2], false); ok(await tall() > (await t.at('[value=a]')).h);
});
test('a line that the page hides is not in the list, and its rule goes with it; one that says elsewhere why it is off is reached', async () => {
  await listed('<style>.zen { display: none; }</style><pro-button id="b">More</pro-button><pro-menu id="m" controlled><pro-item value="a">One</pro-item><hr id="r"><pro-item class="zen" value="b">Two</pro-item><hr><pro-item value="c" disabled aria-describedby="w">Three</pro-item><pro-item value="d" disabled>Four</pro-item></pro-menu><p id="w" hidden>It is on already</p>');
  await t.focus('#b'); await t.key('Enter', 'ArrowDown'); is(await litNow(), 'c'); await t.key('ArrowDown'); is(await litNow(), 'a'); is(await t.run(() => [...document.querySelectorAll('hr')].filter((x) => x.getBoundingClientRect().height > 0).length), 1);
  await t.key('ArrowDown', 'Enter'); eq((await heardOf()).at(-1), ['refused', '']);
});
test('in the rows of a menu a field keeps its arrows, and Tab goes from one to the next and out, and back to the line over them', async () => {
  await listed('<pro-button id="b">More</pro-button><pro-menu id="m" controlled><pro-item value="a">One</pro-item><div row><pro-field id="n" label="Pace" value="4" min="1" max="10"></pro-field></div><div row><input id="i" value="2"></div><pro-item value="b">Two</pro-item></pro-menu>');
  await t.focus('#b'); await t.key('Enter'); is(await litNow(), 'a'); await t.key('Tab', 'ArrowUp'); is(await t.get('#n', 'value'), 5); await t.key('Tab'); is(await t.run(() => document.activeElement.id), 'i'); await t.key('ArrowUp'); is(await t.run(() => document.activeElement.id), 'i');
  await t.key('Shift+Tab'); is(await t.run(() => document.activeElement.id), 'n'); await t.key('Shift+Tab'); is(await litNow(), 'a'); await t.key('Tab', 'Tab', 'Tab'); is(await t.get('#m', 'open'), false); eq((await heardOf()).at(-1), ['closed', 'outside']);
});
test('a menu that grows while it is open stays in the window, on the side where it opened', async () => {
  await listed('<pro-button id="b" style="position:absolute;right:8px;bottom:8px">More</pro-button><pro-menu id="m" controlled><pro-item>One</pro-item><pro-item>Two</pro-item></pro-menu>');
  await t.click('#b'); const box = () => t.at('#m', '.float'), was = await box(), b = await t.at('#b'); ok(was.b <= b.t); near(was.r, 892);
  await t.run(() => document.querySelector('#m').insertAdjacentHTML('beforeend', '<pro-item>Three</pro-item><pro-item>A line that is a good deal longer than the others are</pro-item>')); await t.wait(80);
  const now = await box(); ok(now.h > was.h && now.w > was.w); near(now.b, was.b); near(now.r, was.r); eq(t.errors, []);
  // One that shrinks does not jump to the other side.
  await listed(`<pro-button id="b" style="position:absolute;left:40px;top:600px">More</pro-button><pro-menu id="m" controlled>${'<pro-item>One</pro-item>'.repeat(9)}</pro-menu>`); await t.click('#b'); const high = await box(); ok(high.b <= (await t.at('#b')).t);
  await t.run(() => [...document.querySelectorAll('pro-item')].slice(1).forEach((x) => x.remove())); await t.wait(80); near((await box()).b, high.b);
});
test('a menu opens above what it is of where it is asked to, at a thing and over a place that is measured', async () => {
  await listed('<pro-button id="b" style="position:absolute;left:40px;top:300px">More</pro-button><pro-menu id="m" controlled side="above"><pro-item>One</pro-item></pro-menu>'); const box = () => t.at('#m', '.float');
  await t.click('#b'); ok((await box()).b <= (await t.at('#b')).t); await t.key('Escape');
  await t.run(() => document.querySelector('#m').show(new DOMRect(200, 400, 0, 60))); await t.wait(20); const r = await box(); near(r.b, 398); near(r.l, 200);
  await t.run(() => document.querySelector('#m').show(new DOMRect(200, 10, 0, 60))); await t.wait(20); near((await box()).t, 72);
});
test('a drawing of the page before the words of a line stands at their middle', async () => {
  await listed(`<pro-button id="b">More</pro-button><pro-menu id="m"><pro-item value="a">${DRAWING}Split</pro-item><pro-item value="b">Join</pro-item></pro-menu>`); await t.click('#b');
  const s = await t.at('[value=a] svg'), line = await t.at('[value=a]'); near(s.y, line.y, 1.6); is(line.h, (await t.at('[value=b]')).h);
});
test('a menu opens at a point, or under or over a part of the window that was measured', async () => {
  await listed(); const box = () => t.at('#m', '.float'), at = (where, side) => t.run(([a, b]) => { const m = document.querySelector('#m'); m.side = b; m.show(a); }, [where, side]);
  await at({ x: 200, y: 100 }, 'below'); near((await box()).l, 200); near((await box()).t, 102);
  await at({ x: 300, y: 400, width: 100, height: 40 }, 'below'); near((await box()).l, 300); near((await box()).t, 442);
  await at({ x: 300, y: 400, width: 100, height: 40 }, 'above'); near((await box()).b, 398); eq(t.errors, []);
});
test('a line of a menu and a chip whose words the page changes are called and drawn as they are now', async () => {
  await listed('<pro-button id="b">More</pro-button><pro-menu id="m" controlled><pro-item id="i">Remove track</pro-item></pro-menu><pro-chip id="c">0:12</pro-chip>'); await t.click('#b');
  await t.run(() => { for (const [id, words] of [['i', 'Remove with 3 items'], ['c', '0:14']]) document.querySelector(`#${id}`).firstChild.data = words; }); await t.wait(20);
  is(await t.run(() => document.querySelector('#i').getAttribute('aria-label')), 'Remove with 3 items'); is(await part('#c', '.n'), '0:14'); is(await attr('#c', '.main', 'aria-label'), '0:14');
});
test('a menu shows as many lines as the window has room for, and scrolls past that', async () => {
  const many = (n) => listed(`<pro-button id="b" style="position:absolute;left:8px;top:8px">More</pro-button><pro-menu id="m" controlled>${'<pro-item>One</pro-item>'.repeat(n)}</pro-menu>`), hidden = () => part('#m', '.list', (el) => el.scrollHeight - el.clientHeight);
  await many(25); await t.click('#b'); is(await hidden(), 0); ok((await t.at('#m', '.float')).b <= 692);
  await many(40); await t.click('#b'); ok(await hidden() > 0); near((await t.at('#m', '.float')).b, 692);
});
test('the sign that a menu goes on is gone once its last line is in sight', async () => {
  await listed(`<pro-button id="b" style="position:absolute;left:8px;top:8px">More</pro-button><pro-menu id="m" controlled>${'<pro-item>One</pro-item>'.repeat(40)}</pro-menu>`);
  await t.click('#b'); const sign = () => part('#m', '.cut', (el) => !el.hidden); is(await sign(), true);
  await t.key('End'); await t.wait(40); is(await sign(), false); await t.key('Home'); await t.wait(40); is(await sign(), true);
});
test('what a page says of one choice in words of its own is on the part that is pressed, and keeps up', async () => {
  await t.put('<pro-segment id="s" label="Capture" value="a" controlled><option value="a">Screen</option><option value="b" data-help="area" data-action="capture" data-note="New" data-pro-says="x" disabled data-why="Not here">An area</option></pro-segment>');
  const its = (v) => t.run((x) => ({ ...document.querySelector('#s').shadowRoot.querySelector(`[value=${x}]`).dataset }), v); eq(await its('a'), {}); eq(await its('b'), { help: 'area', action: 'capture' });
  await t.run(() => { const [a, b] = document.querySelectorAll('#s option'); a.dataset.help = 'screen'; delete b.dataset.action; b.dataset.says = 'Not here'; }); await t.wait(40); eq(await its('a'), { help: 'screen' }); eq(await its('b'), { help: 'area', says: 'Not here' });
});

// ---- What it costs to come on a page
test('lists and choices that come on a page together are measured once they lie there, and a name that is cut is read whole', async () => {
  await t.put('<div id="in" style="width:150px;--pro-label:40px"></div>');
  const asked = await t.run(() => {
    const own = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth'); let many = 0;
    Object.defineProperty(Element.prototype, 'scrollWidth', { configurable: true, get() { many += 1; return own.get.call(this); } });
    document.querySelector('#in').innerHTML = '<pro-select id="l" label="Input transform" value="a"><option value="a">Interview with Anna in the kitchen</option></pro-select><pro-segment id="s" label="Side" value="a"><option value="a">Upper left corner</option><option value="b">Lower right corner</option></pro-segment>'.repeat(3);
    Object.defineProperty(Element.prototype, 'scrollWidth', own); return many;
  });
  is(asked, 0); await t.wait(60);
  ok((await part('#l', '.shown', (el) => el.dataset.proTip)).startsWith('Interview with Anna')); ok(await part('#s', '.set', (el) => el.matches('.near, .wrap')));
  const n = await t.at('#l', '.name'); await t.page.mouse.move(n.x, n.y); await t.wait(20); is(await attr('#l', '.name', 'title'), 'Input transform');
});
