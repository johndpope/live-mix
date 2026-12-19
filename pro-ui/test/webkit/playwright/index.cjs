// The few calls our tests make of Playwright, answered by the system's own
// WebKit (WebKitGTK, the engine of Safari on another platform) through its
// WebDriver. So every test runs in a second engine without a line of its own:
//   NODE_PATH=test/webkit node --test test/*.test.mjs
// Needs `webkit2gtk-driver`, `xvfb` and `openbox`. It is not Safari: the window, the
// trackpad, the fonts and the keys of a Mac are not in it.
//
// The driver has no right button that comes up again, no wheel with a key held and no key
// that repeats: the page is told of those by events made here. It cannot do at all: fingers,
// the media a page is shown in (print, colours forced, less motion), a clock that is set
// (page.clock), CDP, a window narrower than 447 pixels, a hand past the edge of the page. A test
// that needs one of these fails here and says so of the driver, not of the library. A screen is
// as dense as a whole number says, so 1.25 is 1, and each density has a browser of its own.
// At 1 every letter stands on a whole pixel and is thin, so what is read is measured at 2.
const { spawn } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const http = require('node:http');
const net = require('node:net');

const BROWSER = process.env.MINIBROWSER ?? '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
const agent = new http.Agent({ keepAlive: true });
const ask = (port, method, path, body) => new Promise((ok, no) => {
  const text = body === undefined ? (method === 'POST' ? '{}' : undefined) : JSON.stringify(body);
  const q = http.request({ host: '127.0.0.1', port, method, path, agent, headers: text ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } : {} }, (a) => {
    let s = ''; a.setEncoding('utf8'); a.on('data', (d) => { s += d; });
    a.on('end', () => { let v; try { v = JSON.parse(s).value; } catch { v = { error: 'no answer', message: s.slice(0, 200) }; } if (a.statusCode >= 400) no(new Error(`${method} ${path.split('/').slice(3).join('/')}: ${v?.error}: ${v?.message}`)); else ok(v); });
  });
  // A page that hangs is given up after 40 seconds; the next test gets a new browser.
  q.setTimeout(40000, () => q.destroy(new Error('webkit: the page hangs')));
  q.on('error', no); q.end(text);
});

// What a test puts between the page and its server, and what it runs before all of a page: a
// server of our own passes the site on, and changes it on the way.
const between = () => new Promise((ok) => {
  const it = { site: '', routes: [], before: [] };
  const glob = (g) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*')}$`);
  const s = http.createServer(async (q, a) => {
    const url = it.site + q.url, fetchIt = async () => { const r = await fetch(url), b = Buffer.from(await r.arrayBuffer()), h = Object.fromEntries(r.headers); return { status: () => r.status, headers: () => h, body: async () => b, text: async () => String(b) }; };
    const send = async ({ response, status = 200, headers, contentType, body } = {}) => {
      const h = { ...(headers ?? response?.headers() ?? {}) }; if (contentType) h['content-type'] = contentType; let b = body ?? (response ? await response.body() : '');
      if (it.before.length && /html/.test(h['content-type'])) b = String(b).replace(/<!doctype html>/i, (d) => `${d}<script>${it.before.join(';')}</script>`);
      for (const k of ['content-length', 'transfer-encoding', 'connection', 'content-encoding']) delete h[k]; a.writeHead(response?.status() ?? status, h); a.end(b);
    };
    try {
      const hit = it.routes.findLast(([g]) => glob(g).test(url)), pass = async () => send({ response: await fetchIt() });
      if (hit) await hit[1]({ fetch: fetchIt, fulfill: send, continue: pass, abort: async () => a.destroy(), request: () => ({ url: () => url }) }); else await pass();
    } catch { a.destroy(); }
  }).listen(0, '127.0.0.1', () => { s.unref(); ok(Object.assign(it, { url: `http://127.0.0.1:${s.address().port}` })); });
});

const NAMED = { Enter: '\uE007', Tab: '\uE004', Escape: '\uE00C', Backspace: '\uE003', Delete: '\uE017', Insert: '\uE016', Home: '\uE011', End: '\uE010', PageUp: '\uE00E', PageDown: '\uE00F', ArrowLeft: '\uE012', ArrowUp: '\uE013', ArrowRight: '\uE014', ArrowDown: '\uE015', Shift: '\uE008', Control: '\uE009', Alt: '\uE00A', Meta: '\uE03D', Space: ' ', BracketRight: ']', BracketLeft: '[', Minus: '-', Equal: '=', Slash: '/', Period: '.', Comma: ',', F1: '\uE031', F2: '\uE032', F3: '\uE033', F4: '\uE034', F5: '\uE035', F6: '\uE036', F7: '\uE037', F8: '\uE038', F9: '\uE039', F10: '\uE03A', F11: '\uE03B', F12: '\uE03C' };
const UPPER = { '[': '{', ']': '}', '-': '_', '=': '+', '/': '?', ',': '<', '.': '>', ';': ':', "'": '"', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%', '6': '^', '7': '&', '8': '*', '9': '(', '0': ')' };
const MODS = ['Shift', 'Control', 'Alt', 'Meta'];
const BUTTON = { left: 0, middle: 1, right: 2 };

// What a test gives a function, as it is written in the page: JSON has no word for `undefined`.
const lit = (v) => (Array.isArray(v) ? `[${v.map(lit)}]` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}:${lit(x)}`)}}` : typeof v === 'number' ? (Object.is(v, -0) ? '-0' : String(v)) : JSON.stringify(v) ?? 'undefined');
// What a function of a test gives back, with what JSON has no word for.
// It runs a moment later, as the driver calls it from outside of all script, and there WebKit
// would do what waits for the end of the script after every listener that an event has. In a task
// of its own, or it would run between two that hear of a size in one frame, and take the second away.
const SCRIPT = (fn, arg, isExpression) => `
const done = arguments[arguments.length - 1];
const enc = (v, seen = new Set()) => { if (v === undefined) return { $: 'undefined' }; if (typeof v === 'number' && (!Number.isFinite(v) || Object.is(v, -0))) return { $: Object.is(v, -0) ? '-0' : String(v) }; if (v === null || typeof v !== 'object' && typeof v !== 'function') return v; if (typeof v === 'function') return { $: 'undefined' }; if (v instanceof Node) return 'ref: <Node>'; if (v === window) return 'ref: <Window>'; if (seen.has(v)) return null; seen.add(v); if (Array.isArray(v) || v instanceof Set) return [...v].map((x) => enc(x, seen)); const o = {}; for (const k of Object.keys(v)) o[k] = enc(v[k], seen); return o; };
if (!window.__heard) { window.__heard = []; const seen = window.__seen = { down: 0, up: 0, wheel: 0, keydown: 0, keyup: 0, x: -1, y: -1 }, on = (t, f) => addEventListener(t, f, { capture: true, passive: true }); on('pointermove', (e) => { seen.x = e.clientX; seen.y = e.clientY; }); on('pointerdown', () => { seen.down += 1; }); on('pointerup', () => { seen.up += 1; }); on('mousedown', (e) => { if (e.buttons !== 2 ** [0, 2, 1][e.button]) seen.down += 1; }); on('mouseup', (e) => { if (e.buttons) seen.up += 1; }); on('wheel', () => { seen.wheel += 1; }); on('keydown', () => { seen.keydown += 1; }); on('keyup', () => { seen.keyup += 1; }); addEventListener('error', (e) => { if (e.message) window.__heard.push(e.message.replace(/^Uncaught /, '')); }); addEventListener('unhandledrejection', (e) => window.__heard.push(String(e.reason?.message ?? e.reason))); const w = console.warn; console.warn = (...a) => { (window.__warned ??= []).push(a.join(' ')); w.apply(console, a); }; }
(async () => { await new Promise(window.__later ??= setTimeout.bind(window)); const it = (${isExpression ? `(() => (${fn}))` : fn}); return enc(typeof it === 'function' ? await it(${lit(arg)}) : it); })().then((v) => done({ v, heard: window.__heard.splice(0), warned: window.__warned?.splice(0) }), (e) => done({ e: e?.message ?? String(e), heard: window.__heard.splice(0) }));`;
const dec = (v) => { if (v === null || typeof v !== 'object') return v; if (Array.isArray(v)) return v.map(dec); if (typeof v.$ === 'string' && Object.keys(v).length === 1) return { undefined, NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity, '-0': -0 }[v.$]; return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x)])); };

class Page {
  constructor(context) {
    this.c = context; this.hears = {}; this.held = new Set(); this.x = 0; this.y = 0;
    const page = this;
    // The driver never lets go of the right button, and no press after it is one. So the page is told of that button.
    const right = (down) => page.evaluate(([x, y, down, held]) => {
      let at = document.elementFromPoint(x, y) ?? document.body; for (let n = at; (n = at.shadowRoot?.elementFromPoint(x, y)) && n !== at;) at = n;
      const how = { clientX: x, clientY: y, button: 2, buttons: down ? 2 : 0, shiftKey: held.includes('Shift'), ctrlKey: held.includes('Control'), altKey: held.includes('Alt'), metaKey: held.includes('Meta'), bubbles: true, composed: true, cancelable: true }, pen = { ...how, pointerId: 1, pointerType: 'mouse', isPrimary: true };
      if (down) { window.__no = !at.dispatchEvent(new PointerEvent('pointerdown', pen)); if (!window.__no) at.dispatchEvent(new MouseEvent('mousedown', how)); at.dispatchEvent(new PointerEvent('contextmenu', pen)); }
      else { at.dispatchEvent(new PointerEvent('pointerup', pen)); if (!window.__no) at.dispatchEvent(new MouseEvent('mouseup', how)); at.dispatchEvent(new PointerEvent('auxclick', pen)); }
    }, [page.x, page.y, down, [...page.held]]);
    this.mouse = {
      async move(x, y, { steps = 1 } = {}) { const a = [], fx = page.x, fy = page.y; for (let i = 1; i <= steps; i += 1) a.push({ type: 'pointerMove', duration: 0, origin: 'viewport', x: fx + (x - fx) * i / steps, y: fy + (y - fy) * i / steps }); page.x = x; page.y = y; await page.act({ pointer: a }); },
      // Beside a button that is down the driver's own is a second one, as a hand's is.
      down: ({ button = 'left' } = {}) => { const by = button === 'right' && !page.pressed; if (button !== 'right') page.pressed = true; return by ? right(true) : page.act({ pointer: [{ type: 'pointerDown', button: BUTTON[button] }] }); },
      up: ({ button = 'left' } = {}) => { const by = button === 'right' && !page.pressed; if (button !== 'right') page.pressed = false; return by ? right(false) : page.act({ pointer: [{ type: 'pointerUp', button: BUTTON[button] }] }); },
      async click(x, y, { button = 'left', clickCount = 1, delay = 0 } = {}) { await page.mouse.move(x, y); if (button === 'right') { await right(true); await right(false); return; } const b = BUTTON[button], a = []; for (let i = 0; i < clickCount; i += 1) a.push({ type: 'pointerDown', button: b }, ...(delay ? [{ type: 'pause', duration: delay }] : []), { type: 'pointerUp', button: b }); await page.act({ pointer: a }); },
      dblclick: (x, y, how) => page.mouse.click(x, y, { ...how, clickCount: 2 }),
      // The driver forgets which keys are down as a wheel turns, so with one the page is told of the turn.
      wheel: (deltaX, deltaY) => (MODS.some((k) => page.held.has(k)) ? page.evaluate(([x, y, how]) => { let at = document.elementFromPoint(x, y) ?? document.body; for (let n = at; (n = at.shadowRoot?.elementFromPoint(x, y)) && n !== at;) at = n; at.dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, ...how, bubbles: true, composed: true, cancelable: true })); }, [page.x, page.y, { deltaX, deltaY, ...holds() }]) : page.act({ wheel: [{ type: 'scroll', duration: 0, origin: 'viewport', x: Math.round(page.x), y: Math.round(page.y), deltaX: Math.round(deltaX), deltaY: Math.round(deltaY) }] })),
    };
    const code = (k) => { const at = NAMED[k] ?? k.replace(/^(Digit|Key)(?=.$)/, ''); return page.held.has('Shift') && at.length === 1 && !MODS.includes(k) ? UPPER[at] ?? (/[a-z]/.test(at) ? at.toUpperCase() : at) : at; };
    // A key that is down and comes again is one that repeats. The driver sends no such key, so the page is told of it.
    const holds = () => ({ shiftKey: page.held.has('Shift'), ctrlKey: page.held.has('Control'), altKey: page.held.has('Alt'), metaKey: page.held.has('Meta') });
    const again = ([key, how]) => { let at = document.activeElement ?? document.body; while (at.shadowRoot?.activeElement) at = at.shadowRoot.activeElement; at.dispatchEvent(new KeyboardEvent('keydown', { key, ...how, repeat: true, bubbles: true, composed: true, cancelable: true })); };
    const stroke = async (k, down) => {
      if (down && !MODS.includes(k) && this.held.has(k)) { await this.evaluate(again, [k, holds()]); return; }
      const value = code(k); this.held[down ? 'add' : 'delete'](k); await this.act({ key: [{ type: down ? 'keyDown' : 'keyUp', value }] });
    };
    this.keyboard = {
      down: (k) => stroke(k, true), up: (k) => stroke(k, false),
      async press(all) { const keys = all === '+' ? ['+'] : all.split(/\+(?=.)/); for (const k of keys) await stroke(k, true); for (const k of keys.reverse()) await stroke(k, false); },
      async type(text) { for (const k of text) await page.act({ key: [{ type: 'keyDown', value: k }, { type: 'keyUp', value: k }] }); },
      insertText: (text) => page.evaluate((s) => document.execCommand('insertText', false, s), text),
    };
    this.touchscreen = { tap: async (x, y) => { await page.touch('Start', [{ x, y, id: 0 }]); await page.touch('End', []); } };
    this.fingers = new Map();
  }

  async act({ pointer, key, wheel }) {
    const actions = [], [w, h] = this.c.is;
    // WebDriver has no way past the edge of the page: the hand stops there.
    for (const a of [...pointer ?? [], ...wheel ?? []]) if ('x' in a) { a.x = Math.min(w - 1, Math.max(0, Math.floor(a.x + 1e-6))); a.y = Math.min(h - 1, Math.max(0, Math.floor(a.y + 1e-6))); } // It knows whole pixels.
    if (key) actions.push({ type: 'key', id: 'keys', actions: key });
    if (pointer) actions.push({ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: pointer });
    if (wheel) actions.push({ type: 'wheel', id: `wheel${this.turns = (this.turns ?? 0) + 1}`, actions: wheel }); // One wheel that turns twice the same is not told the second time.
    const want = { down: 0, up: 0, wheel: wheel?.length ?? 0, keydown: 0, keyup: 0 };
    for (const a of pointer ?? []) { if (a.type === 'pointerDown') want.down += 1; if (a.type === 'pointerUp') want.up += 1; if (a.type === 'pointerMove') want.at = [Math.floor(a.x), Math.floor(a.y)]; }
    for (const a of key ?? []) { if (a.type === 'keyDown') want.keydown += 1; else want.keyup += 1; }
    const was = await this.evaluate(() => ({ ...window.__seen })); await this.c.s('POST', '/actions', { actions });
    // The driver answers before the page has had it all: what the hand did is waited for, a while.
    await this.evaluate(async ([a, w]) => {
      const s = window.__seen, end = performance.now() + 150, all = () => ['down', 'up', 'wheel', 'keydown', 'keyup'].every((k) => s[k] - a[k] >= w[k]) && (!w.at || (Math.abs(s.x - w.at[0]) <= 1 && Math.abs(s.y - w.at[1]) <= 1));
      while (s && !all() && performance.now() < end) await new Promise((ok) => setTimeout(ok, 2)); await new Promise((ok) => setTimeout(ok, 0));
    }, [was, want]).catch(() => {});
  }

  async touch(type, points) {
    const now = new Set(points.map((p) => p.id)), actions = [];
    for (const p of points) { const move = { type: 'pointerMove', duration: 0, origin: 'viewport', x: Math.round(p.x), y: Math.round(p.y) }; actions.push({ type: 'pointer', id: `finger${p.id}`, parameters: { pointerType: 'touch' }, actions: this.fingers.has(p.id) ? [move] : [move, { type: 'pointerDown', button: 0 }] }); this.fingers.set(p.id, p); }
    for (const id of [...this.fingers.keys()]) if (!now.has(id)) { this.fingers.delete(id); actions.push({ type: 'pointer', id: `finger${id}`, parameters: { pointerType: 'touch' }, actions: [{ type: 'pointerUp', button: 0 }] }); }
    if (actions.length) await this.c.s('POST', '/actions', { actions });
  }

  async close() { await this.c.close(); }
  async #between() { return this.c.between ??= await between(); }
  async route(glob, fn) { (await this.#between()).routes.push([glob, fn]); }
  async unroute(glob) { const b = await this.#between(); b.routes = b.routes.filter(([g]) => g !== glob); }
  // Runs before all of the page, as it does in Playwright: it stands first in what is sent.
  async addInitScript(fn, arg) { (await this.#between()).before.push(typeof fn === 'string' ? fn : `(${fn})(${lit(arg)})`); }
  removeAllListeners(what) { delete this.hears[what]; }
  on(what, fn) { (this.hears[what] ??= []).push(fn); }
  context() { return this.c; }
  url() { return this.at; }
  async goto(url) {
    this.at = url; const { between: b } = this.c; if (b) { const u = new URL(url); if (u.origin !== b.url) b.site = u.origin; url = b.url + u.pathname + u.search + u.hash; }
    await this.c.s('POST', '/url', { url }); await this.#ready(); }
  // SHIFT=80 moves what is tested away from the edge, for a drag that would go past it.
  async #ready() {
    await this.evaluate(() => 0).catch(() => {});
    if (process.env.SHIFT) await this.evaluate((n) => { document.body.style.padding = `${n}px 0 0 ${n}px`; }, Number(process.env.SHIFT));
    if (this.c.o.hasTouch) await this.evaluate(() => { document.documentElement.dataset.proSize = 'finger'; });
    if (this.c.clip) await this.clip();
  }
  // What a page writes on the clipboard is written there, and read back from here: WebKit asks a person before it is read.
  clip() { return this.evaluate(() => { const c = navigator.clipboard, write = c.writeText.bind(c); let text = ''; Object.defineProperties(c, { writeText: { value: async (s) => { await write(s); text = s; } }, readText: { value: async () => text } }); }); }
  async reload() { if (this.c.between) return this.goto(this.at); await this.c.s('POST', '/refresh', {}); await this.#ready(); }
  async goBack() { await this.c.s('POST', '/back', {}); await this.#ready(); }
  async click(sel, { position: at } = {}) { const p = await this.evaluate(([s, a]) => { const r = document.querySelector(s).getBoundingClientRect(); return a ? [r.x + a.x, r.y + a.y] : [r.x + r.width / 2, r.y + r.height / 2]; }, [sel, at]); await this.mouse.click(...p); }
  async evaluate(fn, arg) {
    const a = await this.c.s('POST', '/execute/async', { script: SCRIPT(String(fn), arg, typeof fn === 'string'), args: [] });
    for (const m of a.heard ?? []) for (const f of this.hears.pageerror ?? []) f(new Error(m));
    for (const m of a.warned ?? []) for (const f of this.hears.console ?? []) f({ type: () => 'warning', text: () => m });
    if ('e' in a) throw new Error(a.e); return dec(a.v);
  }

  waitForTimeout(ms) { return rest(ms); }
  async waitForFunction(fn, arg, { timeout = 30000 } = {}) { const end = Date.now() + timeout; for (;;) { if (await this.evaluate(fn, arg)) return; if (Date.now() > end) throw new Error('waitForFunction: too long'); await rest(20); } }
  async waitForEvent(what) { throw new Error(`webkit: ${what} cannot be waited for here`); }
  setViewportSize({ width, height }) { return this.c.size(width, height); }
  async emulateMedia() { throw new Error('webkit: media cannot be set here'); }
  // The driver gives the whole page; a part of it is cut out in the page.
  async screenshot({ path, clip } = {}) {
    let b = await this.c.s('GET', '/screenshot');
    if (clip) b = await this.evaluate(async ([png, { x, y, width, height }]) => {
      const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0)), i = await createImageBitmap(new Blob([bytes], { type: 'image/png' })), k = i.width / innerWidth, c = Object.assign(document.createElement('canvas'), { width: Math.round(width * k), height: Math.round(height * k) });
      c.getContext('2d').drawImage(i, -Math.round(x * k), -Math.round(y * k)); return c.toDataURL('image/png').split(',')[1];
    }, [b, clip]);
    b = Buffer.from(b, 'base64'); if (path) writeFileSync(path, b); return b;
  }
  locator(sel) { return this.#one((s) => { const [, a, n] = s.match(/^(.*?)(?::nth-of-type\((\d+)\))?$/); void a; void n; return [...document.querySelectorAll(s)]; }, sel); }
  getByRole(role, { name, exact } = {}) {
    return this.#one(([r, n, whole]) => { const found = [], words = (e) => (e.nodeType === 3 ? e.data : e.nodeType !== 1 || e.matches('style, [hidden], [aria-hidden=true]') ? '' : [...(e.localName === 'slot' ? e.assignedNodes() : e.childNodes)].map(words).join('')), own = { button: 'button', textbox: 'input', link: 'a[href]' }[r]; const walk = (root) => { for (const e of root.querySelectorAll('*')) { const is = e.getAttribute('role') === r || e.computedRole === r || (own && !e.hasAttribute('role') && e.matches(own)); if (is && e.checkVisibility() && (n === undefined || ((said) => (whole ? said === n : said.toLowerCase().includes(n.toLowerCase())))((e.getAttribute('aria-label') ?? words(e)).trim()))) found.push(e); if (e.shadowRoot) walk(e.shadowRoot); } }; walk(document); return found; }, [role, name, exact]);
  }

  // What says just this, or with it more: the innermost of what is around those words.
  getByText(text, { exact } = {}) {
    return this.#one(([want, exact]) => {
      const said = (n) => (n.nodeType === 3 ? n.data : /^(script|style)$/.test(n.localName) ? '' : [...n.shadowRoot?.childNodes ?? [], ...n.childNodes].map(said).join('')), plain = (s) => s.replace(/\s+/g, ' ').trim();
      const is = (n) => { const s = plain(said(n)); return exact ? s === want : s.toLowerCase().includes(want.toLowerCase()); }, under = (n) => [...n.shadowRoot?.children ?? [], ...n.children];
      const walk = (n) => { const all = under(n), found = all.flatMap(walk); return is(n) && !all.some(is) ? [n, ...found] : found; };
      return walk(document.body);
    }, [text, exact]);
  }

  #one(find, arg) {
    const page = this, run = (then) => page.evaluate(`(async () => { const all = (${find})(${lit(arg)}); return (${then})(all); })()`), seen = '(e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility({ visibilityProperty: true }); }';
    const filter = ({ visible } = {}) => (visible === undefined ? page.#one(find, arg) : page.#one(`(a) => (${find})(a).filter((e) => (${seen})(e) === ${visible})`, arg));
    const waitFor = async ({ timeout = 30000 } = {}) => { const end = Date.now() + timeout; while (!await run(`(all) => all.some(${seen})`)) { if (Date.now() > end) throw new Error('waitFor: too long'); await rest(20); } };
    return { filter, waitFor, count: () => run((all) => all.length), evaluateAll: (then) => run(then), getAttribute: (n) => run(`(all) => all[0].getAttribute(${JSON.stringify(n)})`), textContent: () => run((all) => all[0].textContent), click: async () => { const p = await run((all) => { const r = all[0].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await page.mouse.click(...p); }, screenshot: async () => page.screenshot({ clip: await run((all) => { const r = all[0].getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) }) };
  }
}

class Context {
  constructor(browser, options) { this.b = browser; this.o = options; this.clip = options.permissions?.some((p) => /clipboard/.test(p)); this.s = (m, p, b) => browser.s(m, p, b); }
  async size(width, height) {
    this.is = [width, height];
    for (let i = 0; i < 4; i += 1) {
      const [w, h] = await this.s('POST', '/execute/sync', { script: 'return [innerWidth, innerHeight]', args: [] }); if (w === width && h === height) return;
      const r = await this.s('GET', '/window/rect'); await this.s('POST', '/window/rect', { x: 0, y: 0, width: r.width + width - w, height: r.height + height - h }); await rest(60);
    }
  }

  async newPage() { const v = this.o.viewport ?? { width: 1280, height: 720 }; const page = this.page = new Page(this); await this.size(v.width, v.height); await page.mouse.move(1, 1); return page; }
  async newCDPSession(page) { return { send: async (what, { type, touchPoints } = {}) => { if (what !== 'Input.dispatchTouchEvent') throw new Error(`webkit: no ${what}`); await page.touch(type.slice(5), touchPoints); } }; }
  async grantPermissions(all) { if (all.some((p) => /clipboard/.test(p))) { this.clip = true; if (this.page?.at) await this.page.clip(); } }
  async close() {}
}

// Files run beside each other, and one begins a browser for every density it goes to. So a screen and a
// port are looked for, and not counted from the process: with those of another it would draw on its
// screen and ask its driver. The ports lie under those that the system hands out by itself.
let next = 20000 + (process.pid * 7) % 12000;
const free = (p) => new Promise((ok) => { const s = net.createServer().once('error', () => ok(false)).listen(p, '127.0.0.1', () => s.close(() => ok(true))); });
const start = async (scale = 1) => {
  const kids = [], end = () => { process.off('exit', end); try { process.kill(-kids[2]?.pid, 'SIGKILL'); } catch { /* Gone already. */ } kids[1]?.kill(); kids[0].kill(); };
  // It says which screen it is as soon as it is there.
  kids.push(spawn('Xvfb', ['-displayfd', '3', '-screen', '0', `${2400 * scale}x${1800 * scale}x24`, '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] })); process.once('exit', end);
  const display = `:${await new Promise((ok, no) => { let s = ''; kids[0].once('error', no); kids[0].stdio[3].on('data', (d) => { s += d; }).on('end', () => (s.trim() ? ok(s.trim()) : no(new Error('webkit: no screen')))); })}`;
  // Without a window manager no window is ever the one in use, and WebKit gives `:focus` to nothing.
  kids.push(spawn('openbox', [], { stdio: 'ignore', env: { ...process.env, DISPLAY: display } })); await rest(300);
  do next += 1; while (!await free(next));
  const port = next;
  // Of its own group, so that the browser goes with its driver.
  kids.push(spawn('WebKitWebDriver', [`--port=${port}`], { stdio: 'ignore', detached: true, env: { ...process.env, DISPLAY: display, GDK_BACKEND: 'x11', GDK_SCALE: String(scale), WEBKIT_DISABLE_COMPOSITING_MODE: '1', LIBGL_ALWAYS_SOFTWARE: '1', NO_AT_BRIDGE: '1' } }));
  for (let i = 0; ; i += 1) { try { await ask(port, 'GET', '/status'); break; } catch (e) { if (i > 100) { end(); throw e; } await rest(100); } }
  // Every page has a browser of its own: what one test left behind is not in the next.
  let id, version;
  const fresh = async () => {
    if (id) await ask(port, 'DELETE', `/session/${id}`).catch(() => {});
    const { sessionId, capabilities } = await ask(port, 'POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: BROWSER, args: ['--automation', '--enable-page-cache=false'] } } } });
    id = sessionId; version = capabilities.browserVersion; await ask(port, 'POST', `/session/${id}/timeouts`, { script: 35000, pageLoad: 35000 });
  };
  return { end, fresh, version: () => version, s: (m, p, body) => ask(port, m, `/session/${id}${p}`, body) };
};
const webkit = {
  name: () => 'webkit',
  async launch() {
    let scale = 1, it = await start(), hung = false;
    const b = {
      version: () => it.version(),
      async s(...a) { try { return await it.s(...a); } catch (e) { if (/hangs|ECONN|hang up/.test(e.message)) hung = true; throw e; } },
      // The density of the screen is that of the whole browser, so another one has a browser of its own.
      async newContext(o = {}) { const want = Math.round(o.deviceScaleFactor ?? 1); if (hung || want !== scale) { if (!hung) await it.s('DELETE', '').catch(() => {}); it.end(); hung = false; scale = want; it = await start(scale); } await it.fresh(); return new Context(b, o); },
      async newPage(o) { return (await b.newContext(o)).newPage(); },
      async close() { if (!hung) await it.s('DELETE', '').catch(() => {}); it.end(); agent.destroy(); },
    };
    return b;
  },
};
module.exports = { webkit, chromium: webkit };
