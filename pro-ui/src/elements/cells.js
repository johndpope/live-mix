// A field that is painted: the steps of a drum machine, or the notes of a piano
// roll. One canvas shows what is in view, so that a long piece costs no more than a
// short one. The numbers are the element's, or those of its `pro-note` children.
import { ProElement, sheet, esc, named } from '../core/element.js';
import { putIn, takeOut, heirOf, childrenFor } from '../core/children.js';
import { drag, zoom } from '../core/gesture.js';
import { canvas, strengths } from '../core/canvas.js';
import { inkOn } from '../core/colour.js';
import { edgeScroll, keepsScroll } from '../core/scroll.js';
import { sized, waits } from '../core/sized.js';
import { clamp, snapTo } from '../core/value.js';
import { isPress, softly } from '../core/press.js';
import { isBlack, noteName, inScale } from './keyboard.js';
import { beatsOf } from './modulation.js';
import { readout } from '../core/readout.js';

const two = (v) => Math.round(v * 100) / 100, four = (v) => Math.round(v * 1e4) / 1e4, percent = (v) => `${Math.round(v * 100)}%`;
const PARTS = ['start', 'length', 'pitch', 'velocity'];
let clip = [];

export class ProNote extends ProElement {
  static says = 'One note.';
  static props = { start: 0, length: 1, pitch: 60, velocity: 0.8, selected: false, muted: false };
  static css = sheet(':host { display: none; }');
  draw() { this.closest('pro-cells')?.redraw?.(); }
}

export class ProCells extends ProElement {
  static says = 'A field of steps or notes, drawn by hand.';
  static help = { mouse: [['Press and drag', 'Puts on, or takes off'], ['Drag a lit step up or down', 'How loud'], ['Drag a note', 'Moves it; its end makes it longer'], ['⌥', 'Leaves a copy'], ['⌘', 'Off the grid'], ['Double-click a note', 'Takes it out']], finger: [['Tap', 'Puts on, or takes off'], ['Hold, then drag', 'Paints'], ['Two fingers', 'Zoom']] };
  static props = { label: '', mode: 'steps', columns: 16, rows: null, names: '', values: '', beat: null, bar: null, now: null, low: 36, high: 84, length: 16, grid: '1/16', zoomX: null, zoomY: null, tool: 'draw', scale: '', root: 0, showVelocity: false, draws: false, disabled: false, why: '' };
  static css = sheet(`
    /* The columns fill the width there is, so the width may not come from the columns. */
    :host { display: flex; flex-direction: column; min-width: min(100%, 160u); min-height: 0; } :host([data-mode=notes]) { height: 280u; } .head { flex: none; height: var(--pro-small); } .head:empty { display: none; }
    .scroll { position: relative; flex: 0 1 auto; min-height: 0; contain: inline-size; overflow: auto; background: var(--pro-panel); border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); } .in { display: grid; grid-template-columns: auto auto; width: max-content; }
    .corner, .top, .side, .low, .strip { background: var(--pro-panel); } .corner, .top { position: sticky; top: 0; z-index: 3; height: calc(var(--pro-hint-size) + 8u); border-bottom: 1px solid var(--pro-line); } .corner { left: 0; z-index: 4; } .top.own { height: auto; }
    .side { position: sticky; left: 0; z-index: 2; border-right: 1px solid var(--pro-line); min-width: 32u; } .side button { display: block; width: 100%; height: var(--pro-cell-row); padding: 0 8u; text-align: left; font: var(--pro-label-size)/1 var(--pro-font); color: var(--pro-text); max-width: 88u; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } @hover { .side button:hover { background: var(--pro-raised); } } .side button.at { font-weight: 600; } :host([data-mode=notes]) .side button { text-align: right; padding: 0 4u; font: var(--pro-hint-size)/1 var(--pro-figures); color: var(--pro-muted); }
    .field { position: relative; cursor: crosshair; touch-action: pan-x pan-y; } .field:focus-visible { outline: none; } .scroll:has(.field:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: 1px; } :host([draws]) .field, .strip { touch-action: none; } .pic { position: sticky; left: var(--side, 0); top: var(--head, 0); pointer-events: none; } .top .pic, .strip .pic { height: 100%; top: 0; }
    .now { position: absolute; left: 0; top: 0; bottom: 0; width: var(--cw); background: color-mix(in srgb, var(--pro-text) 16%, transparent); border-top: 2px solid var(--pro-text); pointer-events: none; } :host([data-mode=notes]) .now { width: 1px; border: 0; background: var(--pro-playhead); } .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .low, .strip { position: sticky; bottom: 0; z-index: 3; height: 48u; border-top: 1px solid var(--pro-edge); } .low { left: 0; z-index: 4; padding: 4u 8u; max-width: 88u; border-right: 1px solid var(--pro-line); } :host([data-mode=notes]) .low { max-width: none; padding: 4u; } .strip { cursor: ns-resize; } .probe { position: absolute; visibility: hidden; width: 1u; height: var(--pro-row); }
    :host([disabled]) .field, :host([disabled]) .strip { cursor: default; } :host([disabled]) .side button { color: var(--pro-off); }
  `);
  get isNotes() { return this.mode === 'notes'; }
  get lines() { return this.isNotes ? this.high - this.low + 1 : this.rows ?? Math.max(1, this.rowNames.length); }
  get wide() { return this.isNotes ? this.length : this.columns; }
  get rowNames() { return this.names.split(',').map((n) => n.trim()).filter(Boolean); }
  get unit() { return this.isNotes ? beatsOf(this.grid) : 1; }
  get perBeat() { return this.beat ?? (this.isNotes ? 1 : 4); }
  get perBar() { return this.bar ?? (this.isNotes ? 4 : 16); }
  // How many columns a row has, for rows that go round sooner than the rest.
  get lengths() { return this._lengths ?? []; } set lengths(v) { this._lengths = v; this.redraw(); }
  ends(r) { return this.lengths[r] ?? this.columns; }

  // The steps: how loud each lit one is, by "row:column".
  get cells() { if (this._text !== this.values) { this._text = this.values; this._map = new Map(this.values.split(/[\s,]+/).filter(Boolean).map((s) => { const [r, c, v = 0.8] = s.split(':').map(Number); return [`${r}:${c}`, v]; })); } return this._map; }
  put(r, c, v) { const k = `${r}:${c}`, m = this.cells; if (r < 0 || r >= this.lines || c < 0 || c >= this.ends(r) || (v ? m.get(k) === v : !m.has(k))) return false; if (v) m.set(k, v); else m.delete(k); return true; }
  write() {
    const by = (a, b) => a[0] - b[0] || a[1] - b[1], text = [...this.cells].map(([k, v]) => [...k.split(':').map(Number), two(v)]).sort(by).map((x) => x.join(':')).join(' ');
    if (text === this.values) return; this._p.values = this._text = text; this.redraw(); this.says_(); this.emit('input', { value: text });
  }
  // The notes, in the order of their beginning. What is set makes the children.
  get items() { return (this._items ??= [...this.children].filter((el) => el instanceof ProNote)); }
  get notes() { return this.items.map((el) => Object.defineProperty(Object.fromEntries(PARTS.map((k) => [k, el[k]])), 'el', { value: el })).sort((a, b) => a.start - b.start || a.pitch - b.pitch); }
  set notes(list) {
    const keep = childrenFor(list, this.items, PARTS, () => document.createElement('pro-note'));
    list.forEach((n, i) => { for (const k of PARTS) if (n[k] !== undefined) keep[i][k] = n[k]; });
    for (const el of this.items) if (!keep.includes(el)) takeOut(el); for (const el of keep) if (el.parentNode !== this) putIn(this, el); this._items = keep; if (this._shown) this.redraw(); else this.touch();
  }
  get chosen() { return this.items.filter((n) => n.selected); }
  get value() { return this.isNotes ? this.notes : this.values; }
  restore(v) { if (typeof v === 'string') { this._p.values = v; this.redraw(); this.says_(); } else this.notes = v; this.emit('input', { value: this.value }); }
  told(from) { const to = this.value; if (JSON.stringify(from) !== JSON.stringify(to)) { this.emit('change', { from, to }); this._items = null; } this.says_(); }
  hears(r, velocity = this._loud) { this.emit('hear', this.isNotes ? { pitch: r, velocity } : { row: r, velocity }); }

  build() {
    this.shadowRoot.innerHTML = '<div class="head label"></div><div class="scroll"><div class="in"><div class="corner"></div><div class="top"><slot name="ruler"></slot><div class="pic"></div></div><div class="side"><slot name="keys"></slot><div class="names"></div></div><div class="field" role="grid" aria-activedescendant="cell"><div class="pic"></div><i class="now" hidden></i><div class="sr" role="row"><span id="cell" role="gridcell"></span></div></div><div class="low label"></div><div class="strip"><div class="pic"></div></div></div></div><slot></slot><i class="probe"></i>';
    this._loud = 0.8; this.at = { r: 0, c: 0 }; const field = this.$('.field'), scroll = this.scroll = this.$('.scroll');
    this.pics = [['.field .pic', 'paint'], ['.top .pic', 'numbers'], ['.strip .pic', 'stems']].map(([s, fn]) => { const c = canvas(this, { draw: (ctx, how) => this[fn](ctx, how) }); this.$(s).append(c.el); return c; });
    scroll.addEventListener('scroll', () => this.redraw()); const looks = keepsScroll(scroll);
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => { this._items = null; this.touch(); });
    // Whether it scrolls is asked once the columns fit: before that they are as wide as they were.
    sized([scroll, this.$('.side')], () => { this.draw(); looks(); });
    this.$('.names').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (b && !this.disabled) this.hears(Number(b.value)); });
    zoom(scroll, (by, x, y, dx, dy) => { this.zoomBy(by, x, dx); scroll.scrollTop -= dy; });
    let act, g0; const edge = edgeScroll(scroll, { moved: (dx, dy) => { if (act?.at) { act.at.x += dx; act.at.y += dy; } g0.stepX = g0.stepY = 0; act?.move?.(g0); } });
    const done = (g) => { edge.stop(); readout.hide(); this.box = null; act = null; this.leave(); this.redraw(); };
    drag(field, {
      swipe: () => (this.draws ? null : 'both'),
      start: (g) => { if (this.refuses()) return false; edge.stop(); this._keys = false; field.focus(softly); const from = this.value; act = this.isNotes ? this.noteStroke(g) : this.stepStroke(g); if (!act) return false; act.from = from; g0 = g; this.take(); this.says_(); },
      move: (g) => { g0 = g; act.move?.(g); edge.move(g.x, g.y); },
      end: (g) => { act.end?.(g); this.told(act.from); done(); }, click: (g) => { act.click?.(g); this.told(act.from); done(); }, cancel: () => { this.restore(act.from); done(); },
      option: () => false,
      double: (g) => { const n = this.isNotes && this.hit(g).note; if (this.isNotes && heirOf(this._made) !== n) { const from = this.value; if (n) this.drop([n]); else if (this.tool === 'select') this.make(g); this.told(from); } },
    });
    field.addEventListener('pointermove', (e) => { if (act || e.pointerType !== 'mouse') return; const o = this.isNotes ? null : this.place(e), h = this.isNotes ? this.hit(e) : null; if (h) field.style.cursor = this.disabled ? '' : h.end ? 'ew-resize' : h.note ? 'move' : this.tool === 'select' ? 'default' : ''; if (o && (o.r !== this.over?.r || o.c !== this.over?.c)) { this.over = o; this.redraw(); } });
    field.addEventListener('pointerleave', () => { this.over = null; this.redraw(); }); for (const t of ['focus', 'blur']) field.addEventListener(t, () => { this._keys = false; this.redraw(); });
    field.addEventListener('keydown', (e) => { if (!this.disabled && !e.isComposing && (this.isNotes ? this.noteKey(e) : this.stepKey(e))) { this._keys = true; e.preventDefault(); e.stopPropagation(); this.redraw(); this.says_(); } });
    // The strengths under it are painted across, as bars are.
    let from, last; const level = (g) => { const r = this.$('.strip').getBoundingClientRect(); return { x: g.x - r.left, v: clamp(1 - (g.y - r.top - 4) / (r.height - 8), 0.01, 1) }; };
    const paint = (g) => { const to = level(g), a = Math.min(last.x, to.x), b = Math.max(last.x, to.x), v = (x) => two(b - a < 1 ? to.v : last.v + (to.v - last.v) * clamp((x - last.x) / (to.x - last.x), 0, 1)); this.louder(a, b, v); this._loud = to.v; last = to; readout.at(g, percent(to.v)); };
    drag(this.$('.strip'), { slop: 0, start: (g) => { if (this.refuses()) return false; from = this.value; last = level(g); this.take(); paint(g); }, move: paint, end: () => { this.told(from); done(); }, click: () => { this.told(from); done(); }, cancel: () => { this.restore(from); done(); } });
  }
  // Sets how loud all is that begins between two places.
  louder(a, b, v) {
    const { cw } = this.size;
    if (!this.isNotes) { for (let c = Math.floor(a / cw); c <= Math.floor(b / cw); c += 1) if (this.cells.has(`${this.at.r}:${c}`)) this.put(this.at.r, c, v((c + 0.5) * cw)); this.write(); return; }
    const near = this.items.filter((n) => n.start * cw >= a - 5 && n.start * cw <= b + 9), some = near.filter((n) => n.selected); for (const n of some.length ? some : near) n.velocity = v(n.start * cw); this.emit('input', { value: this.value });
  }

  // Where the pointer is: in pixels of the whole field, and in rows and columns.
  spot(g) { const r = this.$('.field').getBoundingClientRect(); return { x: g.x - r.left, y: g.y - r.top }; }
  // How high on the screen a line begins, for the number that may not cover it.
  topOf(r) { return this.$('.field').getBoundingClientRect().top + r * this.size.rh; }
  place(g) { const { x, y } = this.spot({ x: g.x ?? g.clientX, y: g.y ?? g.clientY }), { cw, rh } = this.size; return { x, y, r: clamp(Math.floor(y / rh), 0, this.lines - 1), c: this.isNotes ? clamp(x / cw, 0, this.length) : clamp(Math.floor(x / cw), 0, this.columns - 1) }; }

  // The first step says whether the stroke puts on or takes off. A lit one that is
  // pulled up or down gets louder or softer instead.
  stepStroke(g) {
    let last = this.place(g), way = this.cells.has(`${last.r}:${last.c}`) ? null : this._loud, v = this.cells.get(`${last.r}:${last.c}`);
    const first = last, all = (to) => { const { cw, rh } = this.size, n = Math.max(1, Math.ceil(Math.max(Math.abs(to.x - last.x) / cw, Math.abs(to.y - last.y) / rh) * 3)); for (let i = 0; i <= n; i += 1) { const r = clamp(Math.floor((last.y + (to.y - last.y) * i / n) / rh), 0, this.lines - 1), c = Math.floor((last.x + (to.x - last.x) * i / n) / cw); if (this.put(r, c, way) && way && r !== this.at.r) this.hears(r); this.at = { r, c: clamp(c, 0, this.columns - 1) }; } last = to; this.write(); };
    this.at = { r: first.r, c: first.c }; if (way) { if (this.put(first.r, first.c, way)) this.hears(first.r); this.write(); }
    return {
      move: (m) => {
        if (way === null) { const x = Math.abs(m.x - m.x0), y = Math.abs(m.y - m.y0); if (Math.hypot(x, y) < 6) return; way = y > x ? 'loud' : 0; }
        if (way !== 'loud') { all(this.place(m)); return; }
        v = clamp(v - m.stepY / 100, 0.01, 1); this._loud = two(v); this.put(first.r, first.c, this._loud); this.write(); readout.at(m, `${this.rowName(first.r)}   ${percent(v)}`, this.topOf(first.r));
      },
      click: () => { if (way === null) { this.put(first.r, first.c, 0); this.write(); } },
    };
  }

  // The note under the pointer, the last one drawn first, and whether it is its end.
  hit(g) {
    const { x, r } = this.place(g), { cw } = this.size, pitch = this.high - r, end = (g.touch ? 20 : 8); let found = {};
    for (const n of this.items) { if (n.pitch !== pitch) continue; const a = n.start * cw, b = (n.start + n.length) * cw; if (x >= a && x < b + end * 0.75) { const e = x > b - Math.min(end, (b - a) / 3); if (x < b || !found.note) found = { note: n, end: e }; } }
    return found;
  }
  // The nearest pitch the scale has, further the way it goes.
  fit(p, way = 1) { for (let i = 0; i < 12; i += 1) for (const q of [p + i * way, p - i * way]) if (inScale(q, this.scale, this.root) && q >= this.low && q <= this.high) return q; return p; }
  add(n) { this._shown = true; const el = Object.assign(document.createElement('pro-note'), n); putIn(this, el); this._items = [...this.items, el]; return el; }
  drop(list) { for (const n of list) takeOut(n); this._items = this.items.filter((n) => !list.includes(n)); this.redraw(); this.emit('input', { value: this.value }); }
  pick(list, more) { const was = this.chosen.length; for (const n of this.items) n.selected = list.includes(n) || Boolean(more && n.selected); if (list.length) this.lead = list.at(-1); if (list.length || was) { const values = this.notes.filter((n) => n.el.selected); this.emit('choose', { value: values.find((n) => n.el === this.lead) ?? values.at(-1) ?? null, values }); } }
  make(g) { const p = this.place(g), u = this.unit, length = this._len ?? u, start = clamp(g.free ? p.c : Math.floor(p.c / u + 1e-6) * u, 0, this.length - u), n = this.add({ start: four(start), length: Math.min(length, this.length - start), pitch: this.fit(this.high - p.r), velocity: this._loud }); this.pick([n]); this.hears(n.pitch); this.emit('input', { value: this.value }); return n; }
  noteStroke(g) {
    const { note, end } = this.hit(g), { tool } = this, at = { x: 0, y: 0 }; let last = this.spot(g); this._made = null;
    if (tool === 'erase') { const rub = (m) => { const to = this.spot(m), n = Math.max(1, Math.ceil(Math.hypot(to.x - last.x, to.y - last.y) / 6)), r = this.$('.field').getBoundingClientRect(), gone = new Set(); for (let i = 0; i <= n; i += 1) { const f = this.hit({ x: r.left + last.x + (to.x - last.x) * i / n, y: r.top + last.y + (to.y - last.y) * i / n }).note; if (f) gone.add(f); } last = to; if (gone.size) this.drop([...gone]); }; rub(g); return { move: rub }; }
    if (!note && tool === 'select') { const more = g.fine, had = this.chosen; if (!more) this.pick([]); return { move: (m) => { const to = this.spot(m), { cw, rh } = this.size, b = this.box = { x: Math.min(to.x, last.x), y: Math.min(to.y, last.y), w: Math.abs(to.x - last.x), h: Math.abs(to.y - last.y) }; const inside = this.items.filter((n) => n.start * cw < b.x + b.w && (n.start + n.length) * cw > b.x && (this.high - n.pitch) * rh < b.y + b.h && (this.high - n.pitch + 1) * rh > b.y); for (const n of this.items) n.selected = inside.includes(n) || (more && had.includes(n)); this.redraw(); }, end: () => this.pick(this.chosen) }; }
    // What is drawn goes on as its own end.
    const had = note?.selected; let lead = note; if (!lead) { lead = this._made = this.make(g); } else if (!lead.selected) this.pick([lead], g.fine || g.free); else this.lead = lead;
    if (note) this.hears(note.pitch, note.velocity);
    const was = had && (g.fine || g.free) && this.chosen.length > 1, group = this.chosen.map((el) => ({ el, start: el.start, length: el.length, pitch: el.pitch })), own = group.find((n) => n.el === lead), size = end || !note, u = () => (g.fine ? this.unit / 4 : this.unit), snap = (t, m) => (m.free ? t : snapTo(t, m.fine ? this.unit / 4 : this.unit));
    let copies = null, heard = lead.pitch; const least = (f) => Math.min(...group.map(f)), most = (f) => Math.max(...group.map(f));
    const act = {
      at, move: (m) => {
        const { cw, rh } = this.size; at.x += m.stepX; at.y += m.stepY; const by = at.x / cw, near = Math.abs(by) < u() / 2 && !m.free;
        if (size) { const d = near ? 0 : snap(own.start + own.length + by, m) - own.start - own.length; for (const n of group) n.el.length = four(clamp(n.length + d, m.free ? 0.02 : this.unit / 4, this.length - n.start)); this._len = lead.length; readout.at(m, `Length ${two(lead.length)}`, this.topOf(this.high - lead.pitch)); } else {
          // With ⌥ the ones that were there stay, and new ones go along.
          if (m.copy && !copies) copies = group.map((n) => this.add({ start: n.start, length: n.length, pitch: n.pitch, velocity: n.el.velocity })); else if (!m.copy && copies) { this.drop(copies); copies = null; }
          const d = clamp(near ? 0 : snap(own.start + by, m) - own.start, -least((n) => n.start), this.length - most((n) => n.start + n.length)), up = clamp(-Math.round(at.y / rh), this.low - least((n) => n.pitch), this.high - most((n) => n.pitch));
          group.forEach((n, i) => { const go = copies?.[i] ?? n.el; if (copies) Object.assign(n.el, { start: n.start, pitch: n.pitch }); go.start = four(n.start + d); go.pitch = up ? this.fit(n.pitch + up, Math.sign(up)) : n.pitch; });
          const to = copies?.[group.indexOf(own)] ?? lead; if (to.pitch !== heard) { heard = to.pitch; this.hears(heard, to.velocity); } readout.at(m, `${noteName(to.pitch)}   ${this.barAt(to.start)}`, this.topOf(this.high - to.pitch));
        }
        this.emit('input', { value: this.value });
      },
      click: () => { if (was) { lead.selected = false; this.pick(this.chosen); } else if (note && !g.fine && !g.free) this.pick([lead]); },
      end: () => { if (copies) this.pick(copies); },
    };
    return act;
  }

  stepKey(e) {
    const { at } = this, key = `${at.r}:${at.c}`, way = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0], Home: [0, -1e4], End: [0, 1e4] }[e.key]; if (e.metaKey || e.ctrlKey) return false;
    if (e.altKey && way?.[0]) { if (this.cells.has(key)) { this.run(this.values, (was) => this.told(was)); this._loud = two(clamp(this.cells.get(key) - way[0] * (e.shiftKey ? 0.01 : 0.1), 0.01, 1)); this.put(at.r, at.c, this._loud); this.write(); } return true; }
    if (e.altKey) return false;
    if (way) { this.at = { r: clamp(at.r + way[0], 0, this.lines - 1), c: clamp(at.c + way[1], 0, this.columns - 1) }; this.reveal(this.at.c, this.at.r); return true; }
    const off = e.key === 'Delete' || e.key === 'Backspace'; if (!off && !isPress(e)) return false; if (e.repeat) return true;
    const from = this.values, on = !off && !this.cells.has(key); if (this.put(at.r, at.c, on ? this._loud : 0) && on) this.hears(at.r); this.write(); this.told(from); return true;
  }
  noteKey(e) {
    const all = this.notes.map((n) => n.el), some = this.chosen, mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), u = this.unit, way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[k], from = this.value;
    const paste = (list, start) => { if (!list.length) return; const off = Math.min(start, this.length - Math.max(...list.map((n) => n.start + n.length))); if (off < 0) return;
      // Where there is no more room, copies would lie unseen on what is there.
      if (list.every((n) => this.items.some((m) => m.pitch === n.pitch && Math.abs(m.start - n.start - off) < 1e-3))) return; this.pick(list.map((n) => this.add({ ...n, start: four(n.start + off) }))); this.emit('input', { value: this.value }); this.told(from); this.reveal(this.lead.start, this.high - this.lead.pitch); };
    const loose = () => { const t0 = Math.min(...some.map((n) => n.start)); return some.map((n) => ({ start: four(n.start - t0), length: n.length, pitch: n.pitch, velocity: n.velocity })); }, after = () => Math.max(0, ...some.map((n) => n.start + n.length));
    if (mod) {
      if (k === 'a') this.pick(all); else if ((k === 'c' || k === 'x') && some.length) { clip = loose(); if (k === 'x') { this.drop(some); this.told(from); } } else if (k === 'v') paste(clip, some.length ? after() : this.now ?? 0); else if (k === 'd' && some.length) paste(loose(), after()); else return false;
      return true;
    }
    if (k === 'escape') { if (!some.length) return false; this.pick([]); return true; }
    if (k === 'delete' || k === 'backspace') { if (some.length) { const next = all[all.indexOf(some.at(-1)) + 1]; this.drop(some); if (next) this.pick([next]); this.told(from); } return true; }
    if (k === 'enter') { const l = some.at(-1), start = l ? l.start + l.length : this.now ?? 0; if (start < this.length && !e.repeat) { const n = this.add({ start: four(start), length: Math.min(this._len ?? u, this.length - start), pitch: l?.pitch ?? this.fit(Math.round((this.low + this.high) / 2)), velocity: this._loud }); this.pick([n]); this.hears(n.pitch); this.emit('input', { value: this.value }); this.told(from); this.reveal(n.start, this.high - n.pitch); } return true; }
    if (!way) return false;
    if (e.altKey) {
      if (!some.length) return true; this.run(from, (was) => this.told(was));
      if (e.shiftKey && way[0]) for (const n of some) n.length = this._len = four(clamp(n.length + way[0] * u, u, this.length - n.start));
      else if (e.shiftKey) for (const n of some) n.velocity = this._loud = two(clamp(n.velocity + way[1] * 0.1, 0.01, 1));
      else if (way[0] && some.every((n) => n.start + way[0] * u >= 0 && n.start + n.length + way[0] * u <= this.length + 1e-6)) for (const n of some) n.start = four(n.start + way[0] * u);
      else if (way[1] && some.every((n) => n.pitch + way[1] >= this.low && n.pitch + way[1] <= this.high)) { for (const n of some) n.pitch = this.fit(n.pitch + way[1], way[1]); this.hears(some[0].pitch, some[0].velocity); }
      this.emit('input', { value: this.value }); this.reveal(some[0].start, this.high - some[0].pitch); return true;
    }
    const lead = this.lead?.isConnected && this.lead.selected ? this.lead : some.at(-1), i = all.indexOf(lead);
    const next = i < 0 ? all[0] : way[0] ? all[clamp(i + way[0], 0, all.length - 1)] : all.filter((n) => Math.sign(n.pitch - lead.pitch) === way[1]).sort((a, b) => Math.abs(a.pitch - lead.pitch) + Math.abs(a.start - lead.start) * 4 - Math.abs(b.pitch - lead.pitch) - Math.abs(b.start - lead.start) * 4)[0];
    if (next) { this.pick([next], e.shiftKey); this.hears(next.pitch, next.velocity); this.reveal(next.start, this.high - next.pitch); } return true;
  }
  // Scrolls as little as brings a place in sight.
  reveal(c, r) { const { cw, rh } = this.size, s = this.scroll, w = s.clientWidth - this.sideW, h = s.clientHeight - this.topH - this.lowH; const x = c * cw, y = r * rh; if (x < s.scrollLeft) s.scrollLeft = x; else if (x + cw * this.unit > s.scrollLeft + w) s.scrollLeft = x + cw * this.unit - w; if (y < s.scrollTop) s.scrollTop = y; else if (y + rh > s.scrollTop + h) s.scrollTop = y + rh - h; }
  zoomBy(by, x, dx = 0) { const s = this.scroll, left = s.getBoundingClientRect().left + this.sideW, was = this.size.cw, at = (s.scrollLeft + x - left) / was, fits = (s.clientWidth - this.sideW) / this.wide; this.zoomX = clamp(was * by, Math.min(fits, was), 400); this.draw(); s.scrollLeft = at * this.size.cw - (x - left) - dx; this.emit('zoom', { zoom: this.zoomX }); }

  rowName(r) { return this.isNotes ? noteName(this.high - r) : this.rowNames[r] ?? `Row ${r + 1}`; }
  // The third number is the quarter of the beat, where a place is not at its beginning.
  barAt(t) { const b = this.perBar, n = Math.floor(t / b + 1e-6), beats = (t - n * b) / this.perBeat, beat = Math.floor(beats + 1e-6), q = Math.floor((beats - beat) * 4 + 1e-6); return `${n + 1}.${beat + 1}${q > 0 ? `.${q + 1}` : ''}`; }
  // What a screen reader hears of the one step or note the keys are on.
  says_() {
    const cell = this.$('#cell'), lead = this.lead?.isConnected && this.lead.selected ? this.lead : null, v = this.cells.get(`${this.at.r}:${this.at.c}`);
    cell.textContent = !this.isNotes ? `${this.rowName(this.at.r)}, step ${this.at.c + 1}, ${v ? `on, ${Math.round(v * 100)} percent` : 'off'}` : lead ? `${noteName(lead.pitch)}, at ${this.barAt(lead.start)}, ${two(lead.length)} beat${two(lead.length) === 1 ? '' : 's'}, ${Math.round(lead.velocity * 100)} percent${lead.muted ? ', muted' : ''}` : `${this.items.length} note${this.items.length === 1 ? '' : 's'}`;
    for (const b of this.$('.names').children) b.classList.toggle('at', !this.isNotes && this.showVelocity && Number(b.value) === this.at.r); if (!this.isNotes) this.$('.low').textContent = this.rowName(this.at.r);
  }

  get now() { return this._p.now; }
  set now(v) { this._p.now = v = v === null ? null : Number(v); if (!this._built) return; const n = this.$('.now'); n.hidden = v === null; n.style.transform = `translateX(${(this.isNotes ? v : Math.floor(v)) * (this.size?.cw ?? 0)}px)`; }
  redraw() { for (const p of this.pics ?? []) p.redraw(); }
  draw() {
    const { isNotes, lines, scroll } = this, probe = this.$('.probe').getBoundingClientRect(), side = this.$('.side'), field = this.$('.field'), keys = this.querySelector(':scope > [slot=keys]'), names = this.$('.names');
    this.dataset.mode = this.mode; this.$('.head').textContent = this.label; field.setAttribute('aria-label', named(this, isNotes ? 'Notes' : 'Steps')); field.setAttribute('aria-rowcount', lines); this.standing(field);
    const u = this.u = probe.width, rh = this.zoomY ?? (isNotes ? 16 * u : probe.height); this.style.setProperty('--pro-cell-row', `${rh}px`);
    if (keys) Object.assign(keys, { low: this.low, high: this.high, down: true }); names.hidden = Boolean(keys);
    const key = [isNotes, lines, this.names, this.high, rh > 13 * u].join(); if (!keys && key !== this._names) { this._names = key; names.innerHTML = Array.from({ length: lines }, (_, r) => { const n = this.rowName(r), show = !isNotes || n.startsWith('C') && !isBlack(this.high - r) || (rh > 22 * u && !isBlack(this.high - r)); return `<button value="${isNotes ? this.high - r : r}" tabindex="-1" title="${esc(n)}" aria-label="Hear ${esc(n)}">${show ? esc(n) : ''}</button>`; }).join(''); }
    const ruler = this.querySelector(':scope > [slot=ruler]'), top = this.$('.top'); top.classList.toggle('own', Boolean(ruler)); this.$('.top .pic').hidden = Boolean(ruler); for (const s of ['.low', '.strip']) this.$(s).hidden = !this.showVelocity;
    this.sideW = side.offsetWidth; this.topH = top.offsetHeight; this.lowH = this.showVelocity ? this.$('.strip').offsetHeight : 0; const room = scroll.clientWidth - this.sideW, cw = this.zoomX ?? Math.max((isNotes ? 32 : 14) * u, room / this.wide); this.size = { cw, rh };
    const w = cw * this.wide, h = rh * lines; this.style.setProperty('--cw', `${cw}px`); field.style.width = this.$('.strip').style.width = `${w}px`; field.style.height = `${h}px`; scroll.style.setProperty('--side', `${this.sideW}px`); scroll.style.setProperty('--head', `${this.topH}px`);
    for (const p of this.shadowRoot.querySelectorAll('.pic')) p.style.width = `${Math.min(w, room)}px`; this.$('.field .pic').style.height = `${Math.min(h, scroll.clientHeight - this.topH - this.lowH)}px`;
    if (this.showVelocity) this.$('.low').textContent = 'Loud';
    // It opens where the notes are, also where they come after it, until the person has moved it or drawn one.
    if (this._opens !== undefined && scroll.scrollTop !== this._opens) this._shown = true;
    if (isNotes && !this._shown && scroll.clientHeight && h > scroll.clientHeight) { this._shown = this.items.length > 0; const p = this.items.map((n) => n.pitch), mid = p.length ? (Math.min(...p) + Math.max(...p)) / 2 : 60; scroll.scrollTop = (this.high - mid + 0.5) * rh - (scroll.clientHeight - this.topH - this.lowH) / 2; this._opens = scroll.scrollTop; }
    this.now = this._p.now; this.says_(); this.redraw();
  }

  // Lines between columns: a bar stronger than a beat, a beat stronger than a step.
  rules(ctx, w, h, colour, y = 0) {
    const { cw } = this.size, sx = this.scroll.scrollLeft, u = this.unit * cw < 8 * this.u ? this.perBeat : this.unit, whole = (t, of) => Math.abs(t / of - Math.round(t / of)) < 1e-6; ctx.fillStyle = colour('text');
    for (let k = Math.max(1, Math.floor(sx / cw / u)); k * u * cw < sx + w; k += 1) { const t = k * u; ctx.globalAlpha = whole(t, this.perBar) ? 0.6 : whole(t, this.perBeat) ? strengths.rule : strengths.grid * 0.75; ctx.fillRect(Math.round(t * cw - sx), y, 1, h); } ctx.globalAlpha = 1;
  }
  // What is past the end of a row is crossed out.
  hatch(ctx, x, y, w, h, colour) { if (w <= 0) return; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = colour('sunken'); ctx.fillRect(x, y, w, h); ctx.strokeStyle = colour('line'); ctx.lineWidth = 1; ctx.beginPath(); for (let i = x - h; i < x + w; i += 6) { ctx.moveTo(i, y + h); ctx.lineTo(i + h, y); } ctx.stroke(); ctx.restore(); }
  paint(ctx, { w, h, colour }) {
    const { cw, rh } = this.size, { lines, isNotes } = this, sx = this.scroll.scrollLeft, sy = this.scroll.scrollTop, r0 = Math.max(0, Math.floor(sy / rh)), r1 = Math.min(lines, Math.ceil((sy + h) / rh)), note = colour(this.disabled ? 'off' : 'note'), focus = this._keys || this.$('.field').matches(':focus-visible');
    ctx.fillStyle = colour('sunken'); ctx.fillRect(0, 0, w, h);
    for (let r = r0; r < r1; r += 1) {
      const y = Math.round(r * rh - sy), p = this.high - r; if (isNotes && (this.scale ? inScale(p, this.scale, this.root) : !isBlack(p))) { ctx.fillStyle = colour('raised'); ctx.globalAlpha = 0.6; ctx.fillRect(0, y, w, Math.ceil(rh)); }
      ctx.globalAlpha = isNotes && p % 12 !== 11 ? strengths.ground * 0.8 : strengths.rule * 0.8; ctx.fillStyle = colour('text'); if (r) ctx.fillRect(0, y, w, 1); ctx.globalAlpha = 1;
    }
    this.rules(ctx, w, h, colour); const ink = (c) => { ctx.fillStyle = c; return ctx.fillStyle; };
    if (isNotes) {
      const full = ink(note), grey = ink(colour('off')), back = ink(colour('panel')), mix = (full, a) => `#${[1, 3, 5].map((i) => Math.round(parseInt(full.slice(i, i + 2), 16) * a + parseInt(back.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('')}`; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(10 * this.u)}px ${getComputedStyle(this).getPropertyValue('--pro-figures')}`;
      for (const n of this.items) {
        const x = n.start * cw - sx, y = (this.high - n.pitch) * rh - sy, nw = Math.max(3, n.length * cw - 1); if (x > w || x + nw < 0 || y > h || y + rh < 0) continue;
        const still = n.muted || this.disabled, tone = still ? grey : full, c = mix(tone, n.muted ? 0.15 : 0.35 + 0.65 * n.velocity); ctx.fillStyle = c; ctx.fillRect(x, y + 1, nw, rh - 1); const s = n.selected; ctx.lineWidth = s ? 2 : 1; ctx.strokeStyle = s && !this.disabled ? colour('text') : tone; ctx.strokeRect(x + ctx.lineWidth / 2, y + 1 + ctx.lineWidth / 2, Math.max(1, nw - ctx.lineWidth), rh - 1 - ctx.lineWidth);
        if (focus && n === this.lead && s) { ctx.strokeStyle = colour('accent'); ctx.strokeRect(x - 2, y - 1, nw + 4, rh + 3); }
        if (nw > 26 * this.u && rh >= 12 * this.u) { ctx.fillStyle = still ? colour('muted') : inkOn(c); ctx.fillText(noteName(n.pitch), x + 4 * this.u, y + rh / 2 + 1); }
      }
      const b = this.box; if (b) { ctx.fillStyle = colour('accent'); ctx.globalAlpha = strengths.fill; ctx.fillRect(b.x - sx, b.y - sy, b.w, b.h); ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.strokeStyle = colour('accent'); ctx.strokeRect(b.x - sx + 0.5, b.y - sy + 0.5, b.w, b.h); }
      return;
    }
    for (let r = r0; r < r1; r += 1) if (this.ends(r) < this.columns) { const x = this.ends(r) * cw - sx, y = r * rh - sy; this.hatch(ctx, x, y + 1, w - x, rh - 1, colour); ctx.fillStyle = colour('edge'); ctx.fillRect(x, y + 1, 2, rh - 1); }
    for (const [k, v] of this.cells) { const [r, c] = k.split(':').map(Number); if (r < r0 || r >= r1) continue; const x = c * cw - sx + 2, y = r * rh - sy + 2, cwide = cw - 3, tall = rh - 3; if (x > w || x + cwide < 0) continue; ctx.fillStyle = note; ctx.globalAlpha = c < this.ends(r) ? 0.3 : 0.12; ctx.fillRect(x, y, cwide, tall); ctx.globalAlpha = c < this.ends(r) ? 1 : 0.3; const up = Math.max(2, tall * v); ctx.fillRect(x, y + tall - up, cwide, up); ctx.globalAlpha = 1; }
    const around = (o, name, wide) => { if (!o) return; ctx.strokeStyle = colour(name); ctx.lineWidth = wide; ctx.strokeRect(Math.round(o.c * cw - sx) + 1.5, Math.round(o.r * rh - sy) + 1.5, cw - 2, rh - 2); };
    if (!this.disabled) around(this.over, 'edge', 1); if (focus) around(this.at, 'accent', 2);
  }
  numbers(ctx, { w, h, colour }) {
    const { cw } = this.size, sx = this.scroll.scrollLeft, { isNotes } = this, every = [this.perBeat, this.perBar, this.perBar * 4, this.perBar * 16].find((b) => b * cw > 34 * this.u) ?? this.perBar * 16;
    ctx.fillStyle = colour(this.disabled ? 'off' : 'muted'); ctx.font = `${Math.round(10 * this.u)}px ${getComputedStyle(this).getPropertyValue('--pro-figures')}`; ctx.textBaseline = 'middle';
    for (let k = Math.floor(sx / cw / every); k * every < this.wide && k * every * cw < sx + w; k += 1) { const t = k * every, text = !isNotes ? t + 1 : t % this.perBar ? this.barAt(t) : t / this.perBar + 1; ctx.fillText(String(text), t * cw - sx + 4 * this.u, h / 2 + 0.5); if (t) { ctx.globalAlpha = strengths.rule; ctx.fillRect(Math.round(t * cw - sx), h * 0.4, 1, h * 0.6); ctx.globalAlpha = 1; } }
  }
  stems(ctx, { w, h, colour }) {
    const { cw } = this.size, sx = this.scroll.scrollLeft, tall = h - 8; this.rules(ctx, w, h, colour);
    const one = (x, wide, v, n) => { ctx.fillStyle = colour(this.disabled || n?.muted ? 'off' : n?.selected ? 'text' : 'note'); ctx.fillRect(x, h - 4 - tall * v, wide, tall * v); };
    if (!this.isNotes) { for (let c = 0; c < this.columns; c += 1) { const v = this.cells.get(`${this.at.r}:${c}`); if (v) one(c * cw - sx + 2, cw - 3, v); } return; }
    for (const n of this.items) { const x = n.start * cw - sx; if (x > -8 && x < w) one(x, Math.max(3, 4 * this.u), n.velocity, n); }
  }
}
// One that has only just got a size has not been drawn at it.
waits(ProCells, (c) => { if (!c._built || !c.scroll.clientWidth) return false; if (!c.u) c.draw(); return true; }, { last: ['reveal'], each: ['zoomBy'] });
ProNote.define('pro-note'); ProCells.define('pro-cells');
