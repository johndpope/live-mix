// How an app meets the library: its forms, its labels, its styles, its tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage, dist } from './tools.mjs';

const t = onPage({ width: 1000, height: 800 });
const sent = () => t.run(() => [...new FormData(document.querySelector('form'))].map(([k, v]) => `${k}=${v}`).join('&'));
// Every element that a form counts, with something in it that can be pressed or typed.
const FIELDS = {
  'pro-knob': '', 'pro-fader': '', 'pro-slider': '', 'pro-field': '', 'pro-pad': '', 'pro-time': '', 'pro-tap': '', 'pro-compare': '', 'pro-switch': 'off-value="0"', 'pro-check': 'on', 'pro-text': 'value="a"', 'pro-search': 'value="a"', 'pro-colour': '',
  'pro-segment': ['value="a"', '<option value="a">A</option><option value="b">B</option>'], 'pro-select': ['value="a"', '<option value="a">A</option><option value="b">B</option>'],
  'pro-options': ['value="a"', '<pro-option value="a">A</pro-option><pro-option value="b">B</pro-option>'], 'pro-tiles': ['value="a" size="60"', '<pro-tile value="a" label="A"></pro-tile><pro-tile value="b" label="B"></pro-tile>'], 'pro-button': '', 'pro-file': '',
};
const one = (name, more = '') => { const [attrs, inside = ''] = [FIELDS[name]].flat(); return `<${name} label="${name}" ${attrs} ${more}>${inside}</${name}>`; };

test('what is off with its form comes on again with it, and "false" is off', async () => {
  for (const name of Object.keys(FIELDS)) {
    await t.put(`<form><fieldset>${one(name, 'id="x" name="x" disabled="false"')}</fieldset></form>`);
    const now = () => t.run(() => { const x = document.querySelector('#x'); return [x.disabled, x.hasAttribute('disabled')]; });
    assert.deepEqual(await now(), [false, false], `${name} with disabled="false"`);
    await t.run(() => { document.querySelector('fieldset').disabled = true; }); assert.deepEqual(await now(), [true, false], `${name} in a fieldset that is off`);
    await t.run(() => { document.querySelector('fieldset').disabled = false; }); assert.deepEqual(await now(), [false, false], `${name} in a fieldset that is on again`);
    await t.set('#x', { disabled: true }); await t.run(() => { const f = document.querySelector('fieldset'); f.disabled = true; f.disabled = false; });
    assert.deepEqual(await now(), [true, true], `${name} that was off itself stays off`);
    await t.set('#x', { disabled: false }); assert.deepEqual(await now(), [false, false], `${name} that the app put on`);
  }
});

test('a control in a fieldset that is off looks off and does nothing', async () => {
  await t.put(`<form><fieldset disabled>${one('pro-button', 'id="b" type="submit"')}${one('pro-tiles', 'id="t" name="t"')}<pro-check id="c" name="c" on label="C"></pro-check></fieldset></form>`);
  await t.run(() => { window.went = 0; document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); window.went += 1; }); });
  await t.click('#b'); await t.click('#t pro-tile:last-child'); await t.click('#c');
  assert.equal(await t.run(() => window.went), 0); assert.equal(await t.get('#t', 'value'), 'a'); assert.equal(await t.get('#c', 'on'), true);
  const off = await t.run(() => { const s = document.createElement('i'); s.style.color = 'var(--pro-off)'; document.body.append(s); return getComputedStyle(s).color; });
  assert.equal(await t.style('#c', 'button', 'color'), off);
  await t.run(() => { document.querySelector('fieldset').disabled = false; });
  await t.click('#b'); await t.click('#t pro-tile:last-child');
  assert.equal(await t.run(() => window.went), 1); assert.equal(await t.get('#t', 'value'), 'b');
});

test('a switch of two words that is "false" is off for the CSS too', async () => {
  await t.put('<pro-knob id="k" label="Gain" value="3" hide-label="false" hide-value="false"></pro-knob>');
  assert.equal(await t.run(() => document.querySelector('#k').outerHTML.includes('hide-')), false);
  assert.notEqual(await t.style('#k', '.label', 'display'), 'none');
});

test('a name given as a property counts in the form', async () => {
  for (const name of Object.keys(FIELDS)) {
    if (/button|file/.test(name)) continue;
    await t.put('<form></form>');
    await t.run(([n, h]) => { const box = document.createElement('div'); box.innerHTML = h; const el = box.firstElementChild; el.name = 'x'; document.querySelector('form').append(el); return n; }, [name, one(name)]);
    assert.match(await sent(), /^x=/, name);
    await t.set(`form ${name}`, { name: 'y' }); assert.match(await sent(), /^y=/, name);
  }
});

test('a form that is read in its own change has what was just done', async () => {
  await t.put(`<form>${['pro-switch', 'pro-options', 'pro-text', 'pro-tiles', 'pro-segment', 'pro-select'].map((n) => one(n, `name="${n}"`)).join('')}<pro-check name="pro-check" label="C"></pro-check></form>`);
  await t.run(() => { window.read = {}; document.querySelector('form').addEventListener('change', (e) => { const n = e.target.getAttribute('name'); window.read[n] = String(new FormData(e.currentTarget).get(n)); }); });
  await t.click('pro-switch', 'button'); await t.click('pro-check', 'button'); await t.click('pro-option:last-child'); await t.click('pro-tile:last-child'); await t.click('pro-segment', '.set button:last-child');
  await t.focus('pro-select'); await t.key('Alt+ArrowDown'); await t.click('pro-text', '.in'); await t.key('b', 'Tab');
  const read = await t.run(() => window.read);
  assert.deepEqual(read, { 'pro-switch': '1', 'pro-check': '1', 'pro-options': 'b', 'pro-tiles': 'b', 'pro-segment': 'b', 'pro-select': 'b', 'pro-text': 'ab' });
  // The same at once after a script, and after the form is put back.
  assert.equal(await t.run(() => { const f = document.querySelector('form'), x = document.querySelector('pro-text'); x.value = 'new'; const a = new FormData(f).get('pro-text'); f.reset(); return `${a} ${new FormData(f).get('pro-text')} ${new FormData(f).get('pro-switch')}`; }), 'new a 0');
});

test('a switch that began on is on again after its form is put back', async () => {
  await t.put('<form><pro-switch id="s" on name="s" label="S"></pro-switch></form>');
  await t.click('#s', 'button'); assert.equal(await t.get('#s', 'on'), false);
  await t.run(() => document.querySelector('form').reset()); assert.equal(await t.get('#s', 'on'), true);
});

test('of the buttons with a name only the one that sent the form is in it', async () => {
  await t.put('<form><pro-text name="x" value="a"></pro-text><pro-button id="keep" type="submit" name="act" value="keep">Keep</pro-button><pro-button id="drop" type="submit" name="act" value="drop">Remove</pro-button><pro-button id="lit" toggle on name="lit" value="1">Lit</pro-button></form>');
  await t.run(() => { window.went = []; document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); window.went.push([...new FormData(e.target)].map((p) => p.join('=')).join('&')); }); });
  assert.equal(await sent(), 'x=a'); await t.click('#drop'); await t.click('#keep'); assert.deepEqual(await t.run(() => window.went), ['x=a&act=drop', 'x=a&act=keep']); assert.equal(await sent(), 'x=a');
});

test('Enter in a line of text sends its form, as in any field', async () => {
  const went = async (html) => { await t.put(`<form>${html}</form>`); await t.run(() => { window.went = []; document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); window.went.push(`${[...new FormData(e.target)].map((x) => x.join('='))}`); }); }); await t.click('pro-text', '.in'); await t.key('End', 'b', 'Enter'); return t.run(() => window.went); };
  assert.deepEqual(await went('<pro-text name="x" value="a"></pro-text>'), ['x=ab']);
  assert.deepEqual(await went('<pro-text name="x" value="a"></pro-text><button>Go</button>'), ['x=ab']);
  assert.deepEqual(await went('<pro-text name="x" value="a"></pro-text><pro-button type="submit">Go</pro-button>'), ['x=ab']);
  assert.deepEqual(await went('<pro-text name="x" value="a"></pro-text><pro-button type="submit" disabled>Go</pro-button>'), []);
  assert.deepEqual(await went('<pro-text name="x" value="a" lines="3"></pro-text>'), []);
});

test('the parts of a form control that a script asks for are there', async () => {
  await t.put(`<label for="x">Words</label><form id="f">${one('pro-text', 'id="x" name="x" needed')}</form>`);
  assert.deepEqual(await t.run(() => { const x = document.querySelector('#x'); const was = [x.form.id, x.labels.length, x.validity.valid, x.checkValidity()]; x.value = ''; return [...was, x.validity.valid, x.checkValidity(), x.validationMessage]; }), ['f', 1, true, true, false, false, 'Needed']);
  for (const name of Object.keys(FIELDS)) { await t.put(`<form id="f">${one(name, 'id="x"')}</form>`); assert.equal(await t.run(() => document.querySelector('#x').form?.id), 'f', name); }
});

test('Back brings back what was filled in', async () => {
  const page = `<form>${['pro-knob', 'pro-switch', 'pro-text', 'pro-segment', 'pro-slider', 'pro-pad'].map((n) => one(n, `name="${n}"`)).join('')}<pro-check name="c" on label="C"></pro-check><pro-text name="secret" secret label="S"></pro-text></form>`;
  const { url } = await t.run(() => ({ url: location.href.replace('blank', 'bare') }));
  await t.page.route('**/filled.html', (r) => r.fulfill({ contentType: 'text/html', headers: { 'cache-control': 'no-store' }, body: `<!DOCTYPE html><link rel="stylesheet" href="${dist}pro-ui.css"><body>${page}<script type="module" src="${dist}pro-ui.js"></script>` }));
  await t.page.goto(url.replace(/bare\.html.*/, 'filled.html')); await t.wait(100);
  await t.run(() => { const q = (n) => document.querySelector(`[name=${n}]`); q('pro-knob').value = 42; q('pro-switch').on = true; q('pro-text').value = 'written'; q('pro-segment').value = 'b'; q('c').on = false; q('secret').value = 'x'; q('pro-pad').value = { x: 5, y: -7 }; });
  await t.page.goto(url); await t.page.goBack(); await t.page.waitForFunction(() => document.querySelector('pro-knob')?.shadowRoot); await t.wait(100);
  const got = await t.run(() => { const q = (n) => document.querySelector(`[name=${n}]`); return [q('pro-knob').value, q('pro-switch').on, q('pro-text').value, q('pro-segment').value, q('c').on, q('secret').value, q('pro-pad').x, q('pro-pad').y]; });
  assert.deepEqual(got, [42, true, 'written', 'b', false, '', 5, -7]);
  assert.deepEqual(await t.run(() => { document.querySelector('form').reset(); const q = (n) => document.querySelector(`[name=${n}]`); return [q('pro-knob').value, q('pro-switch').on, q('c').on]; }), [0, false, true]);
});

test('a <label for> of the page names a control and presses it', async () => {
  await t.put('<p><label for="s" id="ls">Snap</label><pro-switch id="s"></pro-switch></p><p><label for="c" id="lc">Loop</label><pro-check id="c"></pro-check></p><p><label for="b" id="lb">Send</label><pro-button id="b" icon="play"></pro-button></p><p><label id="lw">Around <pro-check id="w"></pro-check></label></p><p><label for="t" id="lt">Name</label><pro-text id="t"></pro-text></p>');
  await t.run(() => { window.hits = 0; document.querySelector('#b').addEventListener('click', () => { window.hits += 1; }); });
  for (const l of ['#ls', '#lc', '#lb', '#lw', '#lt']) await t.page.click(l, { position: { x: 3, y: 5 } });
  assert.deepEqual([await t.get('#s', 'on'), await t.get('#c', 'on'), await t.get('#w', 'on'), await t.run(() => window.hits), await t.focused()], [true, true, true, 1, 'pro-text#t']);
  const name = (id, part) => t.run(([i, p]) => document.querySelector(i).shadowRoot.querySelector(p).getAttribute('aria-label'), [id, part]);
  assert.deepEqual([await name('#s', '[role=switch]'), await name('#c', 'button'), await name('#b', 'button'), await name('#w', 'button'), await name('#t', '.in')], ['Snap', 'Loop', 'Send', 'Around', 'Name']);
  await t.click('#c', 'button'); await t.click('#w', 'button'); assert.deepEqual([await t.get('#c', 'on'), await t.get('#w', 'on')], [false, false]);
  await t.run(() => { for (const id of ['s', 'c']) document.querySelector(`#${id}`).click(); }); assert.deepEqual([await t.get('#s', 'on'), await t.get('#c', 'on')], [false, true]);
});

test('an aria-label counts from the start and when it changes', async () => {
  const parts = { 'pro-knob': '[role=slider]', 'pro-switch': '[role=switch]', 'pro-check': 'button', 'pro-text': '.in', 'pro-select': '.open', 'pro-segment': '.set', 'pro-tap': 'button', 'pro-colour': '.open', 'pro-meter': '[role=meter]', 'pro-progress': '[role=progressbar]', 'pro-fader': '[role=slider]', 'pro-field': '[role=spinbutton]', 'pro-swatch': 'button' };
  for (const [name, part] of Object.entries(parts)) {
    await t.put(`<${name} id="x" aria-label="First"></${name}>`);
    const now = () => t.run((p) => document.querySelector('#x').shadowRoot.querySelector(p)?.getAttribute('aria-label'), part);
    assert.match(await now() ?? '', /^First/, name);
    await t.run(() => document.querySelector('#x').setAttribute('aria-label', 'Second')); await t.wait(20); assert.match(await now(), /^Second/, name);
  }
});

test('a format that comes late is shown at once', async () => {
  for (const name of ['pro-knob', 'pro-fader', 'pro-slider', 'pro-field']) {
    await t.put(`<${name} id="x" label="X" value="3"></${name}>`); await t.run(() => { document.querySelector('#x').format = (v) => `F${v}`; }); await t.wait(20);
    assert.match(await t.run(() => { const r = document.querySelector('#x').shadowRoot; return `${r.textContent} ${r.querySelector('input')?.value}`; }), /F3/, name);
  }
});

test('an undo button made by a script before the history follows it', async () => {
  await t.put(''); await t.run(() => { document.querySelector('#at').append(document.createElement('pro-undo')); window.h = new ProUndoStack(); });
  await t.run(() => { const k = document.createElement('pro-knob'); document.querySelector('#at').append(k); k.change(5); }); await t.wait(60);
  assert.equal(await t.run(() => document.querySelector('pro-undo').shadowRoot.querySelector('button, pro-button').disabled), false);
});
