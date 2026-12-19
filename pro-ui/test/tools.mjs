// What the test files share: a page with the library on it, and a pointer and
// keys that do what a hand does. `LIB=tmp/mine/pro-ui.js` tries another build.
import { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

// Safari on a Mac gives no button the focus of a press, and takes it from what had it: the
// nearest thing around the button that is no button and has a `tabindex` gets it, or nothing
// does. No engine here does so, so this does what Safari does, after all that hears a press.
// `MAC=1` runs every test with it.
export const asOnAMac = () => {
  const bare = 'button, summary, a[href], input:is([type=button], [type=checkbox], [type=radio], [type=range])', other = 'input, select, textarea, [contenteditable], [tabindex]';
  const above = (n) => n.assignedSlot ?? n.parentElement ?? n.getRootNode().host ?? null, takes = (n) => n.matches(other) && !n.matches(bare) && !n.matches(':disabled');
  Object.defineProperty(navigator, 'vendor', { value: 'Apple Computer, Inc.' });
  addEventListener('mousedown', (e) => {
    if (e.defaultPrevented) return;
    for (let n = e.composedPath()[0], no = false; n; n = above(n)) {
      if (n.nodeType !== 1) continue;
      const first = n.shadowRoot?.delegatesFocus && [...n.shadowRoot.querySelectorAll(`${bare}, ${other}`)].find((x) => !x.matches(':disabled') && x.checkVisibility());
      if (!no && (takes(n) || (first && !first.matches(bare)))) return; // The browser does it as Safari does.
      if (n.matches(bare) || first) { no = true; e.preventDefault(); } else if (no && takes(n)) { n.focus({ preventScroll: true, focusVisible: false }); return; }
      if (no && !above(n)) { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; a?.blur(); }
    }
  });
};

// Where the build that is tried lies, from a page of the tests.
export const dist = `../${process.env.LIB?.replace(/[^/]+$/, '') ?? 'dist/'}`;
export const near = (a, b, by = 0.6) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);
// Two colours that the eye takes for one.
export const alike = (a, b, by = 30) => a.every((v, i) => Math.abs(v - b[i]) <= by);
export function onPage({ width = 900, height = 700 } = {}) {
  const t = { page: null, errors: [] };
  let site, browser;
  after(async () => { await browser?.close(); site?.close(); });
  t.open = async (options = {}) => {
    // Not before the first test, since a file of which none is asked for would never end.
    site ??= await serve(new URL('..', import.meta.url).pathname); browser ??= await chromium.launch();
    await t.context?.close();
    t.context = await browser.newContext({ viewport: { width, height }, ...options });
    t.page = await t.context.newPage();
    t.errors = []; t.page.on('pageerror', (e) => t.errors.push(e.message));
    await t.page.goto(`${site.url}/test/blank.html${process.env.LIB ? `?lib=${process.env.LIB}` : ''}`);
    await t.page.waitForFunction(() => window.ready);
    if (process.env.MAC) await t.page.evaluate(asOnAMac);
  };
  beforeEach(() => t.open());
  t.wait = (ms) => t.page.waitForTimeout(ms);
  // Puts markup on the page, and forgets what was said until then.
  t.put = (html) => t.page.evaluate(async (h) => { document.querySelector('#at').innerHTML = h; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); window.said = []; }, html);
  t.run = (fn, arg) => t.page.evaluate(fn, arg);
  // What the elements said: every event, or those of some kinds, with their whole detail.
  t.said = (...types) => t.page.evaluate((k) => window.said.filter((s) => !k.length || k.includes(s.type)).map((s) => ({ type: s.type, ...s.full })), types);
  t.order = () => t.page.evaluate(() => window.said.map((s) => s.type));
  t.get = (sel, prop) => t.page.evaluate(([s, p]) => document.querySelector(s)[p], [sel, prop]);
  t.set = (sel, props) => t.page.evaluate(([s, p]) => Object.assign(document.querySelector(s), p), [sel, props]);
  // The middle of an element, or of a part inside its shadow root.
  t.at = (sel, part) => t.page.evaluate(([s, i]) => { const el = document.querySelector(s), r = (i ? el.shadowRoot.querySelector(i) : el).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, l: r.x, t: r.y, r: r.right, b: r.bottom }; }, [sel, part]);
  t.click = async (sel, part, how) => { const p = await t.at(sel, part); await t.page.mouse.click(p.x, p.y, how); };
  t.double = async (sel, part) => { const p = await t.at(sel, part); await t.page.mouse.dblclick(p.x, p.y); };
  // From one place to another, past the slop first. `hold` leaves the button down.
  t.drag = async (a, b, { hold, keys = [], steps = 8 } = {}) => {
    for (const k of keys) await t.page.keyboard.down(k);
    await t.page.mouse.move(a.x, a.y); await t.page.mouse.down();
    const sx = Math.sign(b.x - a.x) * 4, sy = Math.sign(b.y - a.y) * 4;
    await t.page.mouse.move(a.x + sx, a.y + sy); await t.page.mouse.move(b.x + sx, b.y + sy, { steps });
    if (!hold) { await t.page.mouse.up(); for (const k of keys) await t.page.keyboard.up(k); }
  };
  t.dragBy = (a, dx, dy, how) => t.drag(a, { x: a.x + dx, y: a.y + dy }, how);
  t.key = async (...keys) => { for (const k of keys) await t.page.keyboard.press(k); };
  t.focus = (sel) => t.page.evaluate((s) => document.querySelector(s).focus(), sel);
  // The name of what has the focus, through shadow roots.
  t.focused = () => t.page.evaluate(() => { const a = document.activeElement; return `${a.localName}${a.id ? `#${a.id}` : ''}`; });
  // How well every letter in the shadow of these elements reads, from 1 up, in what is drawn: its
  // ink against the worst of what stands behind it. The page is pictured with its words and
  // without them, so all that lies over or under them counts. `least` is of the worst letter.
  t.reads = async (sel) => {
    const words = (off) => t.page.evaluate((none) => {
      const all = (root) => [...root.querySelectorAll('*')].filter((el) => el.shadowRoot).flatMap((el) => [el.shadowRoot, ...all(el.shadowRoot)]), clear = window._clear ??= new CSSStyleSheet(); clear.replaceSync('* { -webkit-text-fill-color: transparent !important; }');
      for (const root of all(document)) { const rest = [...root.adoptedStyleSheets].filter((s) => s !== clear); root.adoptedStyleSheets = none ? [...rest, clear] : rest; }
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, off), shot = async () => (await t.page.screenshot()).toString('base64');
    const a = await shot(); await words(true); const b = await shot(); await words(false);
    return t.page.evaluate(async ([with_, without, q]) => {
      const read = async (png) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height); };
      const A = await read(with_), B = await read(without), k = A.width / innerWidth, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, light = (d, i) => 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]), far = (p) => [0, 1, 2].reduce((n, i) => n + Math.abs(A.data[p + i] - B.data[p + i]), 0);
      const texts = (n) => (n.nodeType === 3 ? [n] : /^(style|svg)$/.test(n.localName) ? [] : [...n.childNodes].flatMap(texts));
      return [...document.querySelectorAll(q)].map((el) => {
        let least = Infinity, at = '', text = '';
        for (const node of texts(el.shadowRoot)) for (let i = 0; i < node.data.length; i += 1) {
          if (!node.data[i].trim()) continue;
          const range = document.createRange(); range.setStart(node, i); range.setEnd(node, i + 1);
          const r = range.getBoundingClientRect(), [x0, x1, y0, y1] = [Math.max(0, Math.round(r.left * k)), Math.min(A.width, Math.round(r.right * k)), Math.max(0, Math.round(r.top * k)), Math.min(A.height, Math.round(r.bottom * k))];
          let core = -1, most = 24, top = Infinity, foot = -1;
          for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const p = (y * A.width + x) * 4, d = far(p); if (d <= 24) continue; top = Math.min(top, y); foot = y; if (d > most) { most = d; core = p; } }
          if (core < 0) continue; // Cut away, or hidden.
          const ink = light(A.data, core); let worst = Infinity;
          for (let y = top; y <= foot; y += 1) for (let x = x0; x < x1; x += 1) { const g = light(B.data, (y * A.width + x) * 4); worst = Math.min(worst, (Math.max(ink, g) + 0.05) / (Math.min(ink, g) + 0.05)); }
          text += node.data[i]; if (worst < least) { least = worst; at = node.data[i]; }
        }
        return { el: el.id || el.localName, text, least: Number(least.toFixed(2)), at };
      });
    }, [a, b, sel]);
  };
  // The colour that is drawn at each of these places on the page, `[x, y]`, as the mean of a few points around it: `[r, g, b]`, 0 to 255.
  t.colours = async (places, w = 2, h = 2) => {
    const [xs, ys] = [0, 1].map((n) => places.map((p) => p[n])), x = Math.max(0, Math.floor(Math.min(...xs) - w)), y = Math.max(0, Math.floor(Math.min(...ys) - h)), clip = { x, y, width: Math.ceil(Math.max(...xs) + w) - x, height: Math.ceil(Math.max(...ys) + h) - y };
    return t.page.evaluate(async ([b, all, c, W, H]) => {
      const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), g = new OffscreenCanvas(i.width, i.height).getContext('2d', { willReadFrequently: true }), k = i.width / c.width; g.drawImage(i, 0, 0);
      return all.map(([a, o]) => { const d = g.getImageData(Math.round((a - c.x - W / 2) * k), Math.round((o - c.y - H / 2) * k), Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k))).data; return [0, 1, 2].map((n) => { let sum = 0; for (let j = n; j < d.length; j += 4) sum += d[j]; return Math.round(sum / (d.length / 4)); }); });
    }, [(await t.page.screenshot({ clip })).toString('base64'), places, clip, w, h]);
  };
  // What a colour of the library is on this page, in the same numbers.
  t.colour = (name) => t.page.evaluate((n) => { const i = document.createElement('i'), c = new OffscreenCanvas(1, 1).getContext('2d'); i.style.color = `var(--pro-${n})`; document.body.append(i); c.fillStyle = getComputedStyle(i).color; i.remove(); c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }, name);
  t.style = (sel, part, prop) => t.page.evaluate(([s, i, p]) => { const el = document.querySelector(s); return getComputedStyle(i ? el.shadowRoot.querySelector(i) : el)[p]; }, [sel, part, prop]);
  return t;
}
