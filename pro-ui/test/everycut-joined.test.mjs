// What the two halves of the review, brought together, still left: each is held by what is drawn or told.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onPage } from './tools.mjs';

const t = onPage(), eq = assert.deepEqual, clean = () => eq(t.errors, []);
const told = async () => (await t.said('release')).at(-1)?.changed;

test('an equalizer and a path say as the hand leaves whether it moved something', async () => {
  await t.put('<pro-eq id="e" label="EQ" style="width:500px"><pro-band type="bell" freq="900" gain="9"></pro-band></pro-eq>'); await t.wait(80);
  const dot = await t.at('#e', '.hs button'); await t.dragBy(dot, 40, 30); eq(await told(), true);
  const now = await t.at('#e', '.hs button'); await t.put('<pro-eq id="e" label="EQ" style="width:500px"><pro-band type="bell" freq="900" gain="9"></pro-band></pro-eq>'); await t.wait(80); await t.drag(dot, now, { hold: true }); await t.key('Escape'); await t.page.mouse.up(); eq(await told(), false);
  await t.put('<pro-stage label="Show" style="width:600px;height:340px"><pro-box id="a" x="10" y="40" w="20" h="20"></pro-box><pro-path id="p" for="a" points="20,50,0 50,20,1 80,50,2"></pro-path></pro-stage>'); await t.wait(80);
  await t.dragBy(await t.at('#p', '.keys button:nth-child(2)'), 30, 20); eq(await told(), true); clean();
});
test('a small button that an element draws itself shows the hand that is down on it, on whatever ground it stands', async () => {
  const strip = '<pro-strip name="Voice" muted style="height:260px"></pro-strip>', bar = '<pro-transport playing style="width:500px"></pro-transport>';
  for (const [html, host, part] of [['<pro-panel label="Glow" power><pro-row label="Amount" resets changed><pro-number value="3"></pro-number></pro-row></pro-panel>', 'pro-row', '.dot'], [bar, 'pro-transport', '#play, [data-part=play]'], [strip, 'pro-strip', '[data-k=muted]'],
    ['<pro-dialog open label="Export"><p>Words</p></pro-dialog>', 'pro-dialog', '.close'], ['<pro-tabs label="Files" value="a" adds><section tab="a" data-label="One"></section><section tab="b" data-label="Two"></section></pro-tabs>', 'pro-tabs', '.add']]) {
    await t.put(html); await t.wait(120); const at = await t.at(host, part), look = () => t.run(([h, p]) => getComputedStyle(document.querySelector(h).shadowRoot.querySelector(p)).backgroundImage, [host, part]);
    await t.page.mouse.move(at.x, at.y); assert.equal(await look(), 'none', `${host} at rest`); await t.page.mouse.down(); assert.match(await look(), /gradient/, `${host} held`); await t.page.mouse.move(2, 2); await t.page.mouse.up();
  }
  clean();
});
test('no line goes through the name of a device that is carried out of a chain', async () => {
  await t.put('<pro-chain id="c" label="Effects" moves>' + ['Tape', 'Echo', 'Room'].map((n) => `<pro-device value="${n}" kind="${n}" look="upright" width="150"></pro-device>`).join('') + '</pro-chain>'); await t.wait(80);
  const line = () => t.run(() => document.querySelector('#c').shadowRoot.querySelector('.wire').checkVisibility({ visibilityProperty: true })); eq(await line(), true);
  const a = await t.at('pro-device'); await t.drag({ x: a.l + 60, y: a.t + 14 }, { x: a.l + 220, y: a.t + 30 }, { hold: true }); eq(await line(), false);
  await t.page.mouse.up(); eq(await line(), true); clean();
});
test('a list that a line of a menu opens to says that more follows as its menu does, and is as long as the window has room for', async () => {
  const many = Array.from({ length: 30 }, (_, i) => `<pro-item>Scene ${i + 1}</pro-item>`).join('');
  await t.put(`<pro-menu id="m" label="Clip"><pro-button slot="open">Clip</pro-button><pro-item id="i">Move to${many}</pro-item>${many}</pro-menu>`); await t.wait(80);
  await t.run(() => document.querySelector('#m').show()); await t.wait(80); await t.page.keyboard.press('ArrowDown'); await t.page.keyboard.press('ArrowRight'); await t.wait(120);
  const [menu, sub] = await t.run(() => ['#m', '#i'].map((q) => { const root = document.querySelector(q).shadowRoot, cut = root.querySelector('.cut'), box = cut.getBoundingClientRect(), sign = cut.querySelector('svg').getBoundingClientRect(), list = root.querySelector('.float').getBoundingClientRect();
    return { shown: box.height > 0, middle: Math.abs(sign.x + sign.width / 2 - box.x - box.width / 2) < 1, line: getComputedStyle(cut).borderTopWidth, below: Math.round(innerHeight - list.bottom) < 12 }; }));
  eq(sub, menu); eq(sub, { shown: true, middle: true, line: '1px', below: true }); clean();
});
