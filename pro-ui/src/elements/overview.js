// The whole piece in one low row, with a window on what is seen. What is in it is
// drawn on one canvas, and only when that changed: the window and the playhead are
// boxes over it that only move.
import { ProElement, sheet, named } from '../core/element.js';
import { drag, zoom, FINE } from '../core/gesture.js';
import { clamp, minutes } from '../core/value.js';
import { canvas } from '../core/canvas.js';
import { peaks as asPeaks, drawPeaks } from '../core/peaks.js';
import { tint } from '../core/tint.js';
import { commandOf } from '../core/keys.js';
import { softly } from '../core/press.js';
import { beside } from '../core/tree.js';
import { puts } from './timeline-time.js';

// A length of time as a person says it: 1:05, or 1:02:05.
const spoken = (t) => minutes(Math.round(t));

export class ProOverview extends ProElement {
  static says = 'The whole piece in one row, with a window on the part that is in view.';
  static help = { mouse: [['Drag the window', 'Scrolls'], ['Drag its end', 'Zooms'], ['Press beside it', 'Goes there'], ['Double-click', 'Shows all, and back'], ['⌘ wheel', 'Zooms']], finger: [['Drag the window', 'Scrolls'], ['Drag its end', 'Zooms'], ['Double-tap', 'Shows all, and back']] };
  static props = { for: '', label: 'Whole piece', tall: false, seeks: false, peaks: '' };
  static css = sheet(`
    :host { display: block; position: relative; height: max(32u, var(--pro-least)); background: var(--pro-sunken); overflow: clip; touch-action: pan-y; cursor: default; } :host([tall]) { height: 48u; } .pic { position: absolute; inset: 0; } /* The ring is over what is in the row, which would hide a part of it. */ :host(:focus-visible) { outline: none; } :host(:focus-visible)::after { content: ""; position: absolute; inset: 0; border: 2px solid var(--pro-accent); pointer-events: none; }
    .over { position: absolute; inset: 0; } .over > * { position: absolute; top: 0; bottom: 0; } .dim { background: var(--pro-sunken); opacity: .5; pointer-events: none; } .dim.a { left: 0; width: var(--x); } .dim.b { right: 0; left: calc(var(--x) + var(--w)); }
    /* An end stands at the edge of the window and is taken from there outward, and a little inside it where there is room; at the edge of the row further inside, and there what is between them keeps a grip, or an end has a third at the most. */
    .over { --g: var(--pro-grip); --in: clamp(0px, (var(--w) - var(--g)) / 2, 8px); --most: max(var(--w) / 3, var(--w) - var(--g) - var(--in)); --a: max(var(--in), min(var(--g) - var(--x), var(--most))); --b: max(var(--in), min(var(--g) - var(--all) + var(--x) + var(--w), var(--most))); --from: calc(var(--x) + var(--a)); --to: calc(var(--x) + var(--w) - var(--b)); }
    /* A window that is thinner than two ends has none that are seen. It is taken over a grip, and the ends beside that. */
    .small { --from: clamp(0px, var(--x) + (var(--w) - var(--g)) / 2, var(--all) - var(--g)); --to: calc(var(--from) + var(--g)); }
    .win { left: var(--from); width: calc(var(--to) - var(--from)); cursor: grab; } .box { left: var(--x); width: var(--w); border: solid var(--pro-text); border-width: 1px 2px; background: color-mix(in srgb, var(--pro-text) 7%, transparent); pointer-events: none; } :host([held]) .win { cursor: grabbing; }
    .end { cursor: ew-resize; } .end.a { right: calc(100% - var(--from)); width: min(var(--g), var(--from)); } .end.b { left: var(--to); width: min(var(--g), 100% - var(--to)); } .end::after { content: ""; position: absolute; top: 25%; bottom: 25%; width: 4u; background: var(--pro-text); } .end.a::after { right: min(var(--a) - 2px, 100% - 4u); border-radius: 2px 0 0 2px; } .end.b::after { left: min(var(--b) - 2px, 100% - 4u); border-radius: 0 2px 2px 0; } .small .end::after { display: none; }
    .head { position: absolute; top: 0; bottom: 0; left: 0; width: 1px; background: var(--pro-playhead); pointer-events: none; } :host([seeks]) .win { cursor: default; } :host([seeks]) .end { display: none; }
    :host([held]:not([seeks])) .box { background: color-mix(in srgb, var(--pro-text) 14%, transparent); } @hover { .win:hover ~ .box { background: color-mix(in srgb, var(--pro-text) 14%, transparent); } .end:hover::after { top: 12.5%; bottom: 12.5%; } } :host([seeks]) .box { background: color-mix(in srgb, var(--pro-text) 7%, transparent); }
  `);

  build() {
    this.shadowRoot.innerHTML = '<div class="pic"></div><div class="over"><div class="dim a"></div><div class="dim b"></div><div class="win"></div><div class="box"></div><i class="end a" data-trim="start"></i><i class="end b" data-trim="end"></i></div><div class="head"></div>';
    this.tabIndex = 0; this.setAttribute('role', 'scrollbar'); this.setAttribute('aria-orientation', 'horizontal');
    this.sketch = canvas(this, { draw: (ctx, on) => this.picture(ctx, on) }); this.$('.pic').append(this.sketch.el);
    new ResizeObserver(() => this.window_()).observe(this);
    this._follow = ({ detail }) => { if (detail === 'time') this.head_(); else if (detail === 'view') this.window_(); else { this.sketch.redraw(); this.window_(); } };
    let part, a, b, was, back = null, zoomed = null;
    drag(this, {
      slop: 1, swipe: 'y',
      start: (g) => {
        const tl = this.host; if (!tl) return false;
        this.focus(softly);
        part = g.path.find((n) => n.dataset?.trim)?.dataset.trim ?? (g.path.includes(this.$('.win')) ? 'move' : 'beside'); back = { zoom: tl.zoom, left: tl.$('.scroll').scrollLeft, time: tl.time }; was = this.handled;
        const t = this.at(g.x0);
        if (this.seeks) { part = 'seek'; tl.seek(t, true); tl.reveal(t, 'middle'); a = t; return undefined; }
        if (part === 'beside') { const w = this.to - this.from; this.scrollFrom(t - w / 2); part = 'move'; }
        ({ from: a, to: b } = this);
        return undefined;
      },
      move: (g) => {
        // The press by itself moved it already where it was beside the window, and that counts as the hand's.
        this.take(was);
        const by = g.dx / this.scale, tl = this.host, least = tl.view.wide / tl.most;
        if (part === 'seek') { tl.seek(a + by, g.free); tl.reveal(tl.time, 'middle'); } else if (part === 'move') this.scrollFrom(a + by); else if (part === 'start') this.span(Math.min(a + by, b - least), b, 'to'); else this.span(a, Math.max(b + by, a + least), 'from');
      },
      end: () => this.leave(), cancel: () => { const tl = this.host; if (part === 'seek' && tl) puts(tl, back.time); tl?.zoomTo(back.zoom, back.left); this.leave(); },
      // All of it, and once more what it was before.
      double: () => {
        const tl = this.host, was = zoomed; if (this.seeks) return;
        if (was && Math.abs(tl.zoom - was.all) < was.all * 0.01) { zoomed = null; tl.zoomTo(was.zoom, was.left); } else { const now = first ?? back; tl.fit(); zoomed = { ...now, all: tl.zoom }; }
      },
      click: () => { first = performance.now() - since < 600 && first ? first : back; since = performance.now(); },
    });
    let first = null, since = 0;
    zoom(this, (by, x, y, dx) => { const tl = this.host; if (!tl) return; const t = this.at(x); tl.zoomBy(by, tl.x(t >= this.from && t <= this.to ? t : (this.from + this.to) / 2)); if (dx) this.scrollFrom(this.from + dx / this.scale); });
    this.addEventListener('wheel', (e) => { const d = e.deltaX || (e.shiftKey ? e.deltaY : 0); if (e.ctrlKey || e.metaKey || !d || !this.host) return; e.preventDefault(); this.host.$('.scroll').scrollLeft += d; }, { passive: false });
    this.addEventListener('keydown', (e) => this.byKey(e));
  }
  // Whatever it is of has to have what pro-timeline has: length, zoom, view, time, scrollFrom and `view` events.
  get host() { return beside(this); }
  get wide() { return this.clientWidth || 1; }
  get scale() { return this.wide / (this.host?.length || 1); }
  get from() { const tl = this.host; return tl?.view ? clamp(tl.$('.scroll').scrollLeft / tl.zoom, 0, tl.length) : 0; }
  get to() { const tl = this.host; return tl?.view ? Math.min(tl.length, (tl.$('.scroll').scrollLeft + tl.view.wide) / tl.zoom) : 0; }
  // What a hand changed is where the view stands, how wide it is, or the playhead.
  get handled() { const tl = this.host; return tl?.view ? [this.seeks ? tl.time : 0, tl.zoom, tl.$('.scroll').scrollLeft] : null; }
  at(x) { return clamp((x - this.getBoundingClientRect().left) / this.scale, 0, this.host.length); }
  scrollFrom(from) { const tl = this.host; tl.scrollFrom(Math.max(0, Math.min(from, tl.length - (this.to - this.from)))); }
  // From one time to another, as wide as the lanes. `still` is the end that has to stay. What
  // is asked before the timeline is there is kept for it.
  span(...asked) { const tl = this.isConnected ? this.host : null; this._span = tl ? null : asked; tl?.shows(...asked); }

  // The wave of the whole, instead of its lanes.
  get peaks() { return this._peaks ?? null; }
  set peaks(v) { this._peaks = v || null; this._data = asPeaks(this._peaks); this.touch(); }

  byKey(e) {
    const tl = this.host, w = this.to - this.from, d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], what = tl && commandOf(e, tl), zooms = { 'zoom-in': () => tl.zoomBy(1.4), 'zoom-out': () => tl.zoomBy(1 / 1.4), 'zoom-all': () => tl.fit() }[what];
    if (zooms) { zooms(); e.preventDefault(); e.stopPropagation(); return; }
    if (!tl || e.altKey || e.metaKey || e.ctrlKey) return;
    if (d) this.scrollFrom(this.from + d * w * 0.1 * (e.shiftKey ? FINE : 1));
    else if (e.key === 'PageDown' || e.key === 'PageUp') this.scrollFrom(this.from + (e.key === 'PageDown' ? w : -w));
    else if (e.key === 'Home') this.scrollFrom(0); else if (e.key === 'End') this.scrollFrom(tl.length);
    else return;
    e.preventDefault(); e.stopPropagation();
  }

  draw() {
    const tl = this.host;
    if (tl !== this._tl) { this._tl?.removeEventListener('view', this._follow); this._tl = tl; tl?.addEventListener('view', this._follow); }
    this.setAttribute('aria-label', named(this)); this.setAttribute('aria-controls', this.for);
    if (tl && this._span) this.span(...this._span);
    this.sketch.redraw(); this.window_();
  }
  disconnectedCallback() { super.disconnectedCallback(); this._tl?.removeEventListener('view', this._follow); this._tl = null; }

  // The box is as wide as what it shows. Where a hand takes it is in the CSS.
  window_() {
    const tl = this.host, over = this.$('.over'); over.hidden = !tl?.view;
    this.tabIndex = over.hidden ? -1 : 0; if (over.hidden) this.setAttribute('aria-disabled', 'true'); else this.removeAttribute('aria-disabled');
    if (over.hidden) { this.$('.head').hidden = true; this._win = ''; this.setAttribute('aria-valuenow', 0); this.removeAttribute('aria-valuetext'); return; } // With its timeline goes what stood where that was.
    const { from, to, scale } = this, w = Math.max(3, (to - from) * scale), at = `--x:${(from * scale).toFixed(2)}px;--w:${w.toFixed(2)}px;--all:${this.wide}px`;
    if (at !== this._win) { this._win = at; over.style.cssText = at; over.classList.toggle('small', w < 24); }
    const T = tl.T;
    this.setAttribute('aria-valuemin', 0); this.setAttribute('aria-valuemax', Math.round(tl.length * 100) / 100); this.setAttribute('aria-valuenow', Math.round(from * 100) / 100);
    this.setAttribute('aria-valuetext', T.bars ? `bar ${T.brief(from)} to ${T.brief(to)} of ${T.long(tl.length)}` : `${spoken(from)} to ${spoken(to)} of ${spoken(tl.length)}`);
    this.head_();
  }
  head_() { const tl = this.host, h = this.$('.head'); h.hidden = !tl; if (tl) { const dots = devicePixelRatio || 1; h.style.transform = `translateX(${Math.round(Math.min(this.wide - 1, tl.time * this.scale) * dots) / dots}px)`; } }

  picture(ctx, { w, h, colour }) {
    const tl = this.host, x = (t) => t * this.scale;
    if (!tl) return;
    const rows = tl.rows, foot = rows.some((l) => l.faults?.length) ? 4 : 1, top = tl.marks.length || tl.loop ? 7 : 3, tall = h - top - foot;
    if (this._data) { ctx.fillStyle = colour('muted'); drawPeaks(ctx, this._data, { y: top, w, h: tall }); }
    else {
      const each = tall / Math.max(1, rows.length), line = clamp(each - 1, 1, 4), dy = Math.min(each, 9), y0 = top + (tall - dy * rows.length) / 2;
      rows.forEach((l, i) => {
        const y = y0 + i * dy + (dy - line) / 2, off = l.muted || l.silent || !l.shown;
        for (const c of l.clips) { ctx.fillStyle = colour(tint(c.color || l.color || 1)); ctx.globalAlpha = off || c.muted ? 0.45 : 1; const a = x(c.start); ctx.fillRect(a, y, Math.max(1, x(c.end) - a - 0.75), line); }
      });
      ctx.globalAlpha = 1;
    }
    if (tl.loop && tl.loopStart !== null && tl.loopEnd !== null) { ctx.fillStyle = colour('accent'); ctx.fillRect(x(tl.loopStart), 0, Math.max(2, x(tl.loopEnd) - x(tl.loopStart)), 2); }
    for (const m of tl.marks) { ctx.fillStyle = colour(m.color ? tint(m.color) : 'warn'); ctx.fillRect(Math.round(x(m.time)), 2, 1, 5); }
    ctx.fillStyle = colour('danger'); for (const l of rows) for (const f of l.faults ?? []) ctx.fillRect(x(f.start), h - 3, Math.max(2, x(f.end) - x(f.start)), 3);
  }
}
ProOverview.define('pro-overview');
