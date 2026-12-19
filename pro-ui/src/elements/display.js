// The live picture of a device, which can be dragged to turn its knobs, and a
// history that runs to the left. The app draws, or sends numbers; when to draw,
// how sharp and in which colours is done here.
import { ProElement, sheet, esc, named, watch, unwatch } from '../core/element.js';
import { drag, valueKeys, wheel } from '../core/gesture.js';
import { canvas, greyed, strengths } from '../core/canvas.js';
import { onFrame, calm } from '../core/clock.js';
import { clamp, say, snapTo } from '../core/value.js';
import { tell } from '../core/text.js';
import { isPress, softly } from '../core/press.js';
import { shows } from './helpers.js';
import { readout } from '../core/readout.js';

const NEAR = 24; // Pixels within which the nearest of several handles is taken.
// Draws with every frame while it is in sight, four times a second where less motion is asked for.
const running = (el, pic) => { let last = 0; return onFrame(el, (now) => { if (calm() && now - last < 250) return; last = now; pic.redraw(); }); };
export const pictureCss = `
  :host { display: block; min-width: 0; } .box { position: relative; background: var(--pro-sunken); border: 1px solid var(--pro-line); border-radius: var(--pro-radius); overflow: hidden; }
  .words { position: absolute; font: var(--pro-hint-size)/1.3 var(--pro-font); color: var(--pro-muted); pointer-events: none; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .h { position: absolute; width: var(--pro-grip); height: var(--pro-grip); translate: -50% -50%; border-radius: 50%; cursor: move; touch-action: none; --pro-ring-offset: calc(6u + 2px - var(--pro-grip) / 2); } /* Its ring is of what is seen of it, whatever a hand can take it by. */ .h::after { content: ""; position: absolute; inset: calc(50% - 6u); border-radius: 50%; border: 2px solid var(--pro-text); background: var(--pro-sunken); } @hover { .h:hover::after { background: var(--pro-text); } } .h.held::after, .h.at::after { background: var(--pro-text); }
  :host([disabled]) .h { touch-action: pan-x pan-y; cursor: default; }
  /* A number on a scale stands over its line, in the letters all numbers have. */
  .num { font-family: var(--pro-figures); }
`;

// Controls that are parts of another one keep their events to themselves: the
// whole tells one of its own, with all its numbers.
export const parts = (root, told) => { for (const type of ['input', 'change', 'grab', 'release']) root.addEventListener(type, (e) => { e.stopPropagation(); told[type]?.(e.composedPath()[0], e.detail); }); };

export class ProDisplay extends ProElement {
  static says = 'A picture of what a device does. Where it is bound to two knobs, dragging in it turns them.';
  static help = { mouse: [['Drag', 'Turns two knobs at once'], ['⇧', 'Fine'], ['Double-click', 'Puts both back']], finger: [['Drag its handle', 'Turns two knobs at once', (el) => shows(el, '.h')], ['Hold, then drag', 'Turns two knobs at once, from anywhere in it'], ['Double-tap', 'Puts both back']] };
  static props = { label: '', ratio: '', height: 96, live: false, x: '', y: '', wheel: '', handle: false, caption: '', rest: '', disabled: false, why: '' };
  static css = sheet(`${pictureCss}
    .box { height: calc(var(--h) * var(--pro-u)); --pro-ring-offset: -2px; } :host([ratio]) .box { height: auto; aspect-ratio: var(--ratio); } .pic { position: absolute; inset: 0; } /* What a finger does before it has taken hold is the page's, unless the picture was chosen before. */
    .box[data-way] { border-color: var(--pro-edge); cursor: crosshair; touch-action: pan-x pan-y; } .box[data-way=x] { touch-action: pan-y; } .box[data-way=y] { touch-action: pan-x; } .box[data-way]:is(:focus, :focus-within) { touch-action: none; } :host([disabled]) .box { cursor: default; touch-action: pan-x pan-y; } :host([disabled]) .h::after { border-color: var(--pro-off); }
    /* What stands at its foot shares one line, and the picture is not read through it. */
    .foot { position: absolute; inset: auto 3u 2u; display: flex; align-items: baseline; gap: 6u; pointer-events: none; } .caption { position: static; min-width: 0; } .caption, ::slotted([slot=over]) { padding: 0 3u; background: var(--pro-sunken); border-radius: 2u; } .caption:empty { display: none; }
    /* A handle at the end of its way is still seen whole. */
    .h { left: clamp(8u, var(--x), 100% - 8u); top: clamp(8u, var(--y), 100% - 8u); } .rest { left: 50%; top: 50%; translate: -50% -50%; padding: 1u 6u; font-size: var(--pro-label-size); color: var(--pro-text); background: var(--pro-sunken); border-radius: var(--pro-radius); } .rest:empty { display: none; } :host([rest]:not([rest=""])) .pic { opacity: .35; }
    ::slotted([slot=over]) { flex: none; margin-left: auto; font: var(--pro-hint-size)/1.3 var(--pro-figures); color: var(--pro-muted); }
  `);
  // The app's own function that draws it: `(ctx, { w, h, colour, now, values })`.
  get paint() { return this._paint ?? null; }
  set paint(fn) { this._paint = fn; this._broken = false; this.pic?.redraw(); }
  redraw() { this.pic?.redraw(); }
  // Several places to take hold of: [{ x, y, wheel, label }], each naming its controls.
  get handles() { return this._handles ?? (this.x || this.y ? [{ x: this.x, y: this.y, wheel: this.wheel, label: this.label }] : []); }
  set handles(list) { this._handles = list; this.touch(); }

  connectedCallback() {
    if (Object.hasOwn(this, 'paint')) { const fn = this.paint; delete this.paint; this.paint = fn; }
    super.connectedCallback();
  }
  disconnectedCallback() { super.disconnectedCallback(); this.stop?.(); this.stop = null; this.unbind(); }
  unbind() { for (const el of this._bound ?? []) unwatch(el, this._again); this._bound = null; }
  // The controls are looked for in the device it stands in, or on the page.
  find(name) { return name ? (this.closest('pro-device') ?? this.getRootNode()).querySelector(name) : null; }
  bind() {
    this.unbind();
    this._again ??= () => { this.places(); this.redraw(); };
    this.by = this.handles.map((h) => ({ label: h.label, x: this.find(h.x), y: this.find(h.y), wheel: this.find(h.wheel) }));
    this._bound = new Set(this.by.flatMap((h) => [h.x, h.y, h.wheel]).filter(Boolean));
    for (const el of this._bound) watch(el, this._again);
  }

  build() {
    this.shadowRoot.innerHTML = '<div class="box"><div class="pic"></div><div class="foot"><span class="words caption"></span><slot name="over"></slot></div><div class="hs"></div><span class="words rest"></span></div>';
    const box = this.$('.box');
    this.pic = canvas(this, { draw: (ctx, f) => {
      if (!this._paint || this._broken) return;
      const h = this.by?.[0], v = (el) => el?.value;
      try { this._paint(ctx, { ...f, colour: this.disabled ? greyed(f.colour) : f.colour, strengths, values: { x: v(h?.x), y: v(h?.y), wheel: v(h?.wheel), all: this.by?.map((b) => ({ x: v(b.x), y: v(b.y), wheel: v(b.wheel) })) } }); }
      catch (err) { this._broken = true; console.error(`pro-display "${this.label}"`, err); this.touch(); }
    } });
    this.$('.pic').append(this.pic.el);
    let h, px, py;
    const both = (fn) => { for (const el of new Set([h.x, h.y])) if (el) fn(el); }, hold = (is) => { this.$('.hs').children[this.by.indexOf(h)]?.classList.toggle('held', is); readout.hide(); };
    // Taken from beside it, its handle is not covered by its own number.
    const text = () => [h.x, h.y].filter(Boolean).map((el) => `${el.label} ${el.text}`).join('   '), tells = (g) => readout.at(g, text(), this.$('.hs').children[this.by.indexOf(h)]?.getBoundingClientRect().top);
    drag(box, {
      swipe: (g) => this.swipe(g), taken: tells,
      start: (g) => {
        h = this.nearest(g.x0, g.y0);
        if (!h || this.refuses() || [h.x, h.y].some((el) => el?.refuses())) return false;
        this.focusOn(h); px = h.x?.position; py = h.y?.position; both((el) => el.begin()); hold(true); this.top(this.by.indexOf(h));
      },
      move: (g) => {
        const r = box.getBoundingClientRect();
        if (h.x) { px = clamp(px + g.stepX / r.width, 0, 1); h.x.toPosition(px, g); }
        if (h.y) { py = clamp(py - g.stepY / r.height, 0, 1); h.y.toPosition(py, g); }
        tells(g);
      },
      end: () => { hold(false); both((el) => el.commit()); }, cancel: () => { hold(false); both((el) => el.cancel()); },
      click: () => { hold(false); both((el) => el.done()); },
      double: () => both((el) => el.reset()),
    });
    wheel(box, (n) => { if (!this.disabled) this.now()?.wheel?.by(n); });
    box.addEventListener('keydown', (e) => {
      const on = this.now(); if (!on || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = e.shiftKey ? 0.1 : 1, act = { ArrowLeft: [on.x, -n], ArrowRight: [on.x, n], ArrowDown: [on.y, -n], ArrowUp: [on.y, n], PageUp: [on.wheel ?? on.y, 10], PageDown: [on.wheel ?? on.y, -10] }[e.key];
      if (act?.[0] || /^(Delete|Backspace)$/.test(e.key)) { if (this.refuses()) { e.preventDefault(); e.stopPropagation(); return; } this.top(this.by.indexOf(on)); }
      if (act?.[0]) { if (!act[0].refuses()) act[0].by(act[1]); } else if (e.key === 'Delete' || e.key === 'Backspace') for (const el of [on.x, on.y]) el?.reset(); else return;
      e.preventDefault(); e.stopPropagation();
    });
  }
  // The handle the keys are on: the one with the focus, or the only one.
  top(i) { this._top = i; [...this.$('.hs').children].forEach((el, k) => { el.style.zIndex = k === i ? 1 : ''; }); }
  now() { const i = [...this.$('.hs').children].indexOf(this.shadowRoot.activeElement); return this.by[i] ?? (this.shadowRoot.activeElement ? this.by[0] : null); }
  focusOn(h) { (this.$('.hs').children[this.by.indexOf(h)] ?? this.$('.box')).focus(softly); }
  // Which way a finger that has not held still scrolls the page: the one that turns nothing.
  swipe({ path, x0, y0 }) {
    const { way } = this.$('.box').dataset; if (!way) return 'both';
    if (!this.disabled && (this.shadowRoot.activeElement || path.some((n) => n.className === 'h'))) return this.by.length > 1 && !this.nearest(x0, y0) ? 'both' : null;
    return { x: 'y', y: 'x' }[way] ?? 'both';
  }
  nearest(x, y) {
    if (this.by.length < 2) return this.by[0];
    const far = [...this.$('.hs').children].map((el) => { const r = el.getBoundingClientRect(); return Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2); }), least = Math.min(...far), i = far[this._top] <= least + 1.5 ? this._top : far.indexOf(least); // Of two on each other, the one that was moved last.
    return far[i] <= NEAR ? this.by[i] : null;
  }

  draw() {
    const box = this.$('.box'), hs = this.$('.hs');
    box.style.setProperty('--h', this.height); if (this.ratio) box.style.setProperty('--ratio', this.ratio);
    this.$('.caption').textContent = this._broken ? 'No picture' : this.caption; this.$('.rest').textContent = this.rest;
    this.bind();
    const drawn = this.handle || this._handles, n = drawn ? this.by.length : 0, bound = this.by.length > 0;
    while (hs.children.length > n) hs.lastChild.remove(); while (hs.children.length < n) hs.append(Object.assign(document.createElement('i'), { className: 'h' }));
    const way = ['x', 'y'].filter((k) => this.by.some((b) => b[k])).join(''); if (way) box.dataset.way = way; else delete box.dataset.way;
    box.setAttribute('role', bound && !n ? 'slider' : n ? 'group' : 'img'); box.setAttribute('aria-label', named(this, 'Picture'));
    if (bound && !n) this.standing(box); else for (const a of ['tabindex', 'aria-disabled', 'aria-description']) box.removeAttribute(a);
    for (const el of hs.children) { this.standing(el); el.setAttribute('role', 'slider'); }
    this.places(); this.pic.redraw();
    if (this.live !== Boolean(this.stop)) { this.stop?.(); this.stop = this.live ? running(this, this.pic) : null; }
  }
  // Where the handles stand and what they say follows from their controls.
  places() {
    const hs = this.$('.hs').children;
    this.by.forEach((h, i) => {
      const el = hs[i] ?? (this.by.length === 1 ? this.$('.box') : null), all = [h.x, h.y].filter(Boolean);
      if (!el || !all.length) return;
      if (hs[i]) { el.style.setProperty('--x', `${(h.x?.position ?? 0.5) * 100}%`); el.style.setProperty('--y', `${100 - (h.y?.position ?? 0.5) * 100}%`); }
      el.setAttribute('aria-roledescription', all.length > 1 ? 'two-way slider' : 'slider'); el.setAttribute('aria-label', h.label || all.map((c) => c.label).join(' and '));
      el.setAttribute('aria-valuenow', all[0].value); el.setAttribute('aria-valuetext', all.map((c) => `${c.label} ${c.text}`).join(', '));
    });
  }
}

const nameOf = (name) => `${name[0].toUpperCase()}${name.slice(1).replace(/[-_]/g, ' ')}`;
const SLOTS = 1024; // The history is kept in so many short stretches, however fast the numbers come.
const ring = (by) => ({ by, at: new Float64Array(SLOTS).fill(-1), lo: new Float32Array(SLOTS), hi: new Float32Array(SLOTS) });
const file = (r, slot, lo, hi) => { const k = slot % SLOTS, on = r.at[k] === slot; r.at[k] = slot; r.lo[k] = on ? Math.min(r.lo[k], lo) : lo; r.hi[k] = on ? Math.max(r.hi[k], hi) : hi; };
export class ProTrace extends ProElement {
  static says = 'A line that shows how a value went over the last seconds.';
  static help = { mouse: [['Click', 'Holds it still'], ['Point at it, ← →', 'Read the value there, while it is held'], ['Drag a dashed line, ↑ ↓', 'Sets it']], finger: [['Tap', 'Holds it still'], ['Slide', 'Reads the value there'], ['Drag a dashed line', 'Sets it']] };
  // `lines` are numbers, and one with a name can be moved: "-14:threshold -3".
  // look: line, fill, bars. `scope` stands still on a rising wave instead of running.
  static props = { label: '', seconds: 4, min: 0, max: 1, step: 0.1, unit: '', look: 'line', lines: '', scope: false, frozen: false, height: 64 };
  static css = sheet(`${pictureCss}
    .box { height: calc(var(--h) * var(--pro-u)); touch-action: pan-y; } .pic { position: absolute; inset: 0; } .line { left: 0; right: 0; height: 0; border-top: 1px solid var(--pro-line); overflow: visible; } /* They are read over what was too. Of a name with too little room the name is cut, and the number is whole. */ .line span { position: absolute; z-index: 1; left: 2u; bottom: 2px; display: flex; box-sizing: border-box; max-width: calc(100% - 4u); padding: 0 2u; font-family: var(--pro-figures); text-shadow: 0 0 2u var(--pro-sunken), 0 0 2u var(--pro-sunken), 0 0 3u var(--pro-sunken); } .line b { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: inherit; } .line.head span { bottom: auto; top: 2px; }
    .line.own { border-top: 1px dashed var(--pro-text); color: var(--pro-text); pointer-events: auto; cursor: ns-resize; touch-action: none; } .line.own::before { content: ""; position: absolute; inset: calc(var(--pro-grip) / -2) 0; } .line.own.held { border-top-style: solid; } @hover { .line.own:hover { border-top-style: solid; } } .line.own:focus-visible { outline: none; } .line.own:focus-visible span { visibility: visible !important; outline: 2px solid var(--pro-accent); border-radius: 2u; }
    .read, .kept { padding: 0 3u; background: var(--pro-sunken); border-radius: 2u; } .read { z-index: 1; right: 4u; top: 2u; box-sizing: border-box; max-width: calc(100% - 8u); font-family: var(--pro-figures); color: var(--pro-text); } .at { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--pro-text); pointer-events: none; } :host([frozen]) .box { border-color: var(--pro-edge); }
    .kept { right: 4u; bottom: 2u; } :host(:focus-visible) { outline-offset: 1px; }
  `);
  build() {
    this.shadowRoot.innerHTML = '<div class="box"><div class="pic"></div><div class="lines"></div><i class="at" hidden></i><span class="words read"></span><span class="words kept" hidden>Held</span></div>';
    this.rings = []; this.last = -Infinity; this.tabIndex = 0; this.setAttribute('role', 'button');
    this.pic = canvas(this, { draw: (ctx, f) => this.paint(ctx, f) }); this.$('.pic').append(this.pic.el);
    // Dragged with a line of its own, a named line moves by the height of the picture.
    const lines = this.$('.lines'), of = (path) => path.find((n) => n.dataset?.name)?.dataset.name; let name, v, from;
    drag(lines, {
      axis: 'y', start: (g) => { name = of(g.path); if (!name) return false; v = from = this.line(name); this._own = name; [...lines.children].find((x) => x.dataset.name === name).focus(softly); this.take(); },
      move: (g) => { v = clamp(v - g.stepY / lines.parentNode.clientHeight * (this.max - this.min), this.min, this.max); this.move(name, v); readout.at(g, this.words_(name)); },
      end: () => { readout.hide(); this.moved(name, from); }, cancel: () => { readout.hide(); this.move(name, from); this.leave(); }, double: () => { this.move(name, this.first.get(name)); this.moved(name, from); }, click: () => this.leave(),
    });
    lines.addEventListener('keydown', (e) => {
      const n = of(e.composedPath()), was = n && this.line(n), to = (x) => { this.move(n, x); this.run(was, (from_) => this.moved(n, from_)); }; if (!n) return;
      valueKeys(e, { by: (k) => to(this.line(n) + k * Math.max(this.step, (this.max - this.min) / 200)), to: (end) => to(this[end]), reset: () => to(this.first.get(n)) });
    });
    let was;
    const box = this.$('.box'), read = (x) => { const r = box.getBoundingClientRect(); this.read(clamp((x - r.x) / r.width, 0, 1)); };
    drag(box, { axis: 'x', swipe: 'y', start: () => { was = this.frozen; }, move: (g) => { if (!this.frozen) this.keep(true); read(g.x); }, cancel: () => { if (this.frozen !== was) this.keep(was); }, click: (g) => { this.keep(!this.frozen); if (this.frozen) read(g.x0); } });
    box.addEventListener('pointermove', (e) => this.frozen && e.pointerType === 'mouse' && read(e.clientX));
    this.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (isPress(e)) { if (!e.repeat) this.keep(!this.frozen); } else if (d && this.frozen) { this.read(clamp((this._read ?? 1) + d * (e.shiftKey ? 0.002 : 0.02), 0, 1)); tell(this.$('.read').textContent); } else return;
      e.preventDefault(); e.stopPropagation();
    });
  }
  disconnectedCallback() { super.disconnectedCallback(); this.stop?.(); this.stop = null; }
  // The lines as they are written, and one of them by its name.
  get marks() { return this.lines.split(/\s+/).filter(Boolean).map((t) => { const [v, name = ''] = t.split(':'); return { v: Number(v), name, step: 10 ** -(v.split('.')[1]?.length ?? 0) }; }); }
  line(name) { return this.marks.find((m) => m.name === name)?.v; }
  get handled() { return this.lines; }
  leave() { this._own = null; super.leave(); this.touch(); }
  words_(name) { return `${nameOf(name)} ${say(this.line(name), this)}`; }
  move(name, to) {
    const v = clamp(snapTo(to, this.step), this.min, this.max); if (v === this.line(name)) return;
    this.lines = this.marks.map((m) => (m.name === name ? `${v}:${name}` : m.name ? `${m.v}:${m.name}` : m.v)).join(' '); this.emit('input', { value: v, prop: name });
  }
  moved(name, from) { const to = this.line(name); if (to !== from) this.emit('change', { from: { [name]: from }, to: { [name]: to }, prop: name }); this.leave(); }
  restore(v) { for (const [name, to] of Object.entries(v)) this.move(name, to); }
  keep(on) { this.frozen = this._kept = on; this.held_ = performance.now(); this._read = null; this.emit('freeze', { on }); }
  get length() { return this.seconds * 1000 / SLOTS; }

  // At another number of seconds what was keeps its time, filed anew from the oldest on.
  ring(i) {
    const r = this.rings[i], by = this.length; if (!r || r.by === by) return r;
    const to = this.rings[i] = ring(by); for (const k of [...r.at.keys()].filter((x) => r.at[x] >= 0).sort((a, b) => r.at[a] - r.at[b])) file(to, Math.floor(r.at[k] * r.by / by), r.lo[k], r.hi[k]);
    return to;
  }

  // One value, or two for two lines, as often as they come.
  push(v) {
    if (this.frozen || !this._built) return;
    const now = performance.now(), slot = Math.floor(now / this.length), all = typeof v === 'number' ? [v] : v;
    all.forEach((x, i) => file(this.ring(i) ?? (this.rings[i] = ring(this.length)), slot, x, x));
    this.last = now; this.run();
  }
  // A stretch of sound, for `scope`: it begins where the wave rises through nought.
  feed(data) {
    if (this.frozen || !this._built) return;
    const n = data.length; let from = 0;
    for (let i = 1; i < n / 2; i += 1) if (data[i - 1] < 0 && data[i] >= 0) { from = i; break; }
    this.wave = data.slice(from, from + Math.floor(n / 2)); this.last = performance.now(); this.pic.redraw();
  }
  // It runs only as long as something moves.
  run() { if (!this.scope && !this.stop) { const off = running(this, { redraw: () => { this.pic.redraw(); if (performance.now() - this.last > this.seconds * 1000) { this.stop?.(); this.stop = null; } } }); this.stop = off; } }

  // The points of one line, from the left, as [x from 0 to 1, lowest, highest].
  points(i) {
    if (this.scope) return i || !this.wave ? [] : [...this.wave].map((v, k, all) => [k / (all.length - 1), v, v]);
    const r = this.ring(i), end = (this.frozen ? this.held_ : performance.now()) / this.length, out = [];
    if (!r) return out;
    for (let s = Math.floor(end) - SLOTS + 1; s <= end; s += 1) { const k = s % SLOTS; if (s > 0 && r.at[k] === s) out.push([1 - (end - s) / SLOTS, r.lo[k], r.hi[k]]); }
    return out;
  }
  paint(ctx, { w, h, colour }) {
    const y = (v) => h - 1 - clamp((v - this.min) / (this.max - this.min), 0, 1) * (h - 2), zero = y(this.min < 0 && this.max > 0 ? 0 : this.min);
    for (let i = this.scope ? 0 : this.rings.length - 1; i >= 0; i -= 1) {
      const p = this.points(i); if (!p.length) continue;
      ctx.strokeStyle = ctx.fillStyle = colour(i ? 'muted' : 'note'); ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
      if (this.look === 'bars' && !i) { const seen = new Map(); for (const [x, , b] of p) { const k = Math.floor(x * w / 3); seen.set(k, Math.max(seen.get(k) ?? -Infinity, b)); } for (const [k, v] of seen) ctx.fillRect(k * 3, Math.min(y(v), zero), 2, Math.max(1, Math.abs(zero - y(v)))); continue; }
      ctx.beginPath(); for (const [x, a, b] of p) { ctx.lineTo(x * w, y(a)); if (a !== b) ctx.lineTo(x * w, y(b)); }
      ctx.stroke();
      if (this.look === 'fill' && !i) { ctx.lineTo(p.at(-1)[0] * w, zero); ctx.lineTo(p[0][0] * w, zero); ctx.globalAlpha = strengths.fill; ctx.fill(); ctx.globalAlpha = 1; }
    }
  }
  read(x) {
    this._read = x;
    // Before the first and after the last of what came there is nothing to read.
    const at = this.$('.at'), box = this.$('.read'), all = [0, 1].map((i) => { const p = this.points(i); return p.length && x > p[0][0] - 0.01 && x < p.at(-1)[0] + 0.01 ? p.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)) : null; }).filter(Boolean);
    at.hidden = false; at.style.left = `${x * 100}%`;
    const ago = this.scope ? '' : `${((1 - x) * this.seconds).toFixed(1)} s ago`;
    box.textContent = `${all.map((p) => say(snapTo(p[2], this.step), this)).join('  ') || 'Nothing'}${ago && `   ${ago}`}`; this.yields();
  }
  // Where there is too little room for both, the word of a line gives way to what is read, and to the word that it is held.
  yields() { if (!this.frozen) return; const over = [this.$('.read'), this.$('.kept')].map((n) => n.getBoundingClientRect()); for (const s of this.$('.lines').querySelectorAll('span')) { const b = s.getBoundingClientRect(); s.style.visibility = over.some((o) => b.right > o.left && b.left < o.right && b.bottom > o.top && b.top < o.bottom) ? 'hidden' : ''; } }
  draw() {
    this.$('.box').style.setProperty('--h', this.height);
    // A number stands over its line, under it at the top, and is left out where two would touch. A line with a name keeps its own, which goes under it there.
    const { min, max } = this, box = this.$('.lines'), marks = this.marks, spots = []; this.first ??= new Map();
    while (box.children.length > marks.length) box.lastChild.remove(); while (box.children.length < marks.length) box.append(document.createElement('i'));
    const all = marks.map((m, i) => ({ ...m, el: box.children[i] })).sort((a, b) => (b.name !== '') - (a.name !== '') || b.v - a.v);
    for (const { v, name, step, el } of all) {
      const p = (max - v) / (max - min), y = p * this.height, free = (at) => spots.every((s) => Math.abs(s - at) >= 13), head = y < 14 || (name !== '' && !free(y - 14) && y + 14 < this.height), at = head ? y : y - 14, fits = name !== '' || free(at); if (fits) spots.push(at);
      el.className = `words line${head ? ' head' : ''}${name && ' own'}${name && name === this._own ? ' held' : ''}`; el.style.top = `${p * 100}%`; el.innerHTML = fits ? `<span>${name ? `<b>${esc(nameOf(name))}</b>&nbsp;${esc(say(v, this))}` : esc(say(v, { step }))}</span>` : '';
      if (name) { if (!this.first.has(name)) this.first.set(name, v); el.dataset.name = name; el.tabIndex = 0; for (const [k, x] of Object.entries({ role: 'slider', 'aria-orientation': 'vertical', 'aria-label': name.replace(/[-_]/g, ' '), 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': v, 'aria-valuetext': say(v, this) })) el.setAttribute(k, x); }
      else for (const k of [...el.attributes].map((x) => x.name)) if (!/class|style/.test(k)) el.removeAttribute(k);
    }
    if (this.frozen && !this._kept) this.held_ = performance.now(); this._kept = this.frozen;
    this.$('.kept').hidden = !this.frozen;
    if (!this.frozen) { this.$('.at').hidden = true; this.$('.read').textContent = ''; }
    const own = all.some((m) => m.name); this.setAttribute('role', own ? 'group' : 'button'); if (own) this.removeAttribute('aria-pressed'); else this.setAttribute('aria-pressed', this.frozen); this.setAttribute('aria-label', `${this.label || 'History'}, ${own && this.frozen ? 'held' : 'hold it still'}`);
    this.yields(); this.pic.redraw();
  }
}
ProDisplay.define('pro-display'); ProTrace.define('pro-trace');
