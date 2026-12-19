// Two panes and the line between them.
import { ProElement, sheet } from '../core/element.js';
import { drag, noClick } from '../core/gesture.js';
import { deepest, up } from '../core/tree.js';
import { forFinger } from '../core/float.js';
import { clamp } from '../core/value.js';
import { kept, units } from './helpers.js';
import { narrower } from './drawer.js';

// What is pressed for itself, and small enough to miss a few pixels.
const PRESSED = 'button, a[href], input, select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=slider], [role=spinbutton]';

// A double click puts the line back. `folds="a"` lets that pane be put away: the
// line dragged past half of its least, a double click or Enter. In a window
// narrower than `fold-under` the pane that has the size leaves the row, and what it holds
// stands in a `pro-drawer` over the other one.
export class ProSplit extends ProElement {
  static says = 'The line between two parts of the window.';
  static help = { mouse: [['Drag the line', 'Sizes both sides'], ['Double-click', 'Puts it back, or a pane away'], ['⌘', 'No snapping']], finger: [['Drag the line', 'Sizes both sides'], ['Double-tap', 'Puts it back']] };
  static explains = '.line';
  static props = { size: 50, fingerSize: null, min: 80, minA: null, minB: null, max: null, step: 0, down: false, unit: '%', fromEnd: false, label: 'Pane size', foldUnder: 0, folds: '', folded: '', snaps: '', keep: '' };
  static css = sheet(`
    :host { display: grid; min-width: 0; min-height: 0; overflow: hidden; }
    .a, .b { min-width: 0; min-height: 0; overflow: auto; display: grid; } :host([held]) :is(.a, .b) { pointer-events: none; }
    .line { position: relative; z-index: 3; background: var(--pro-line); touch-action: none; } .line::before { content: ""; position: absolute; pointer-events: none; } .line.near::before { pointer-events: auto; } .line::after { content: ""; position: absolute; border-radius: 2u; background: var(--pro-edge); }
    :host(:not([down])) .line { cursor: col-resize; width: 1px; } :host(:not([down])) .line::before { inset: 0 calc(var(--pro-grip) / -2); } :host(:not([down])) .line::after { left: -1px; width: 3px; height: 24u; top: calc(50% - 12u); }
    :host([down]) .line { cursor: row-resize; height: 1px; } :host([down]) .line::before { inset: calc(var(--pro-grip) / -2) 0; } :host([down]) .line::after { top: -1px; height: 3px; width: 24u; left: calc(50% - 12u); }
    .line:focus-visible, .line.held { background: var(--pro-accent); outline: none; box-shadow: 0 0 0 1px var(--pro-accent); } :is(.line:focus-visible, .line.held)::after { background: var(--pro-accent); }
    @hover { .line:hover { background: var(--pro-accent); box-shadow: 0 0 0 1px var(--pro-accent); } .line:hover::after { background: var(--pro-accent); } }
    :host([data-pane=a]) .a, :host([data-pane=b]) .b { visibility: hidden; overflow: hidden; } :host(:not([down])[data-pane=a]) .line::after { left: 2px; } :host(:not([down])[data-pane=b]) .line::after { left: -4px; } :host([down][data-pane=a]) .line::after { top: 2px; } :host([down][data-pane=b]) .line::after { top: -4px; }
    :host([data-narrow]) .line { display: none; } :host([data-narrow]:not([from-end])) .a, :host([data-narrow][from-end]) .b { position: absolute; width: 0; height: 0; overflow: hidden; }
  `);
  build() {
    this.shadowRoot.innerHTML = '<div class="a" id="a"><slot name="a"></slot></div><div class="line" role="separator" tabindex="0" aria-controls="a"></div><div class="b"><slot name="b"></slot></div>';
    const line = this.$('.line');
    // Under a finger all that stands in it is taller, so it may begin with another size there.
    if (this.fingerSize !== null && forFinger(this)) this._p.size = this.fingerSize;
    this._began = this.size;
    const was = kept.get(this.keep && `split:${this.keep}`);
    if (was) { this._p.size = was.size; this._p.folded = was.folded; }
    this.hear(window, 'resize', () => this.foldUnder && this.touch());
    // It is taken a little beside it too, but a button or a tab there keeps all of its own room but the last few pixels.
    const near = (e) => {
      // What lies over both panes, such as a drawer or an open menu, has all of its own room.
      const path = e.composedPath(), over = path.slice(0, path.indexOf(this)).some((n) => n.matches?.(':popover-open, :modal'));
      const r = line.getBoundingClientRect(), far = Math.abs(this.down ? e.clientY - r.y : e.clientX - r.x); line.classList.remove('near');
      const is = !over && (far <= units(this, 3) || far < parseFloat(getComputedStyle(line, '::before')[this.down ? 'height' : 'width']) / 2 && !this.pressed(e));
      line.classList.toggle('near', is); return is;
    };
    this.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' && !this.held) near(e); }, true);
    // A finger comes without a warning: what it lands on beside the line hands it over.
    this.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || !e.isPrimary || e.composedPath()[0] === line || !near(e)) return; line.classList.remove('near'); e.stopImmediatePropagation(); noClick(true); line.dispatchEvent(new PointerEvent('pointerdown', e)); }, true);
    this.addEventListener('touchmove', (e) => { if (this.held && e.cancelable) e.preventDefault(); }, { passive: false });
    let from, at, folded;
    const done = () => { line.classList.remove('held'); this.told(from, folded); };
    drag(line, {
      for: this,
      start: () => { from = this.size; folded = this.folded; at = folded ? (this.gone === 'size' ? 0 : this.whole) : this.fits; line.classList.add('held'); },
      move: (g) => this.go(at + (this.down ? g.dy : g.dx) * (this.fromEnd ? -1 : 1), g.free),
      end: done, click: done,
      cancel: () => { this._p.folded = folded; this.set(from); done(); },
      double: () => { from = this.size; folded = this.folded; if (this.folds) this.put(); else this.set(this._began); this.told(from, folded); },
    });
    line.addEventListener('focus', () => this.touch()); // Its numbers are those of the room it has now.
    line.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key], ends = this.ends, first = /^(Delete|Backspace)$/.test(e.key);
      if (e.key === 'Enter' && this.folds) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { const f = this.folded; this.put(); this.told(this.size, f); } return; }
      const to = first ? this.fits : d ? this.fits + d * (e.shiftKey ? 1 : this.step || 16) * (this.fromEnd ? -1 : 1) : { Home: ends[0], End: ends[1] }[e.key];
      if (to === undefined || this.folded) return;
      e.preventDefault(); e.stopPropagation();
      this.run(this.size, (from) => this.told(from, this.folded)); this.set(first ? this._began : this.of(clamp(to, ...ends)));
    });
  }
  pressed({ clientX: x, clientY: y }) { for (const n of up(deepest(x, y))) { if (n === this) break; if (n.matches?.(PRESSED)) return true; } return false; }
  get handled() { return [this.size, this.folded]; }
  get whole() { return (this.down ? this.clientHeight : this.clientWidth) - 1; }
  // How large the pane with the size is asked to be, within what, and how large it is in a room that is too small for that.
  get px() { return this.unit === 'px' ? this.size : this.size / 100 * this.whole; }
  get ends() { const a = this.minA ?? this.min, b = this.minB ?? this.min, [mine, other] = this.fromEnd ? [b, a] : [a, b], most = Math.max(mine, this.whole - other); return [mine, Math.min(this.max ?? most, most)]; }
  get fits() { return clamp(this.px, ...this.ends); }
  of(px) { return this.unit === 'px' ? Math.round(px) : Math.round(px / this.whole * 1000) / 10; }
  // Whether the pane that is away is the one that has the size, or the other one.
  get gone() { return (this.folded === 'a') !== this.fromEnd ? 'size' : 'rest'; }
  set(v) { if (v === this.size) { this.touch(); return; } this.size = v; this.emit('input', { value: v }); }
  // Dragged past half of its least, a pane that folds goes away with a jump, and
  // comes back when the line does.
  go(px, free) {
    const [least, most] = this.ends, [mine, other] = this.fromEnd ? ['b', 'a'] : ['a', 'b'];
    const away = this.folds === mine && px < least / 2 ? mine : this.folds === other && this.whole - px < (this.whole - most) / 2 ? other : '';
    if (away !== this.folded) this.folded = away;
    if (away) return;
    let to = clamp(px, least, most);
    if (this.step) to = clamp(Math.round(to / this.step) * this.step, least, most);
    if (!free) for (const s of this.snaps.split(/\s+/).filter(Boolean)) { const at = s.endsWith('%') ? parseFloat(s) / 100 * this.whole : parseFloat(s); if (Math.abs(at - to) <= 8 && at >= least && at <= most) to = at; }
    this.set(this.of(to));
  }
  put() { this.folded = this.folded ? '' : this.folds; }
  // One pane has the window: `'a'`, `'b'`, or anything that stands in one, however many splits it is inside. What is beside
  // it goes away in each of them, and `back()` puts every one as it was. What `keep` keeps is not touched. Each split
  // tells its own `fold`, with `alone` true, and false when it is back.
  alone(pane) {
    this.back(); let n = typeof pane === 'string' ? [...this.children].find((c) => c.slot === pane) : pane; const was = new Map(); if (!n || !this.contains(n)) return;
    while (n !== this) { const s = n.parentElement.closest('pro-split'), side = [...s.children].find((c) => c.contains(n)).slot; if (!s.hasAttribute('data-narrow')) { was.set(s, s.folded); s.folded = side === 'a' ? 'b' : 'a'; } n = s; }
    this._was = was; for (const [s, from] of was) s.tellsFold(from, { alone: true });
  }
  back() { if (!this._was) return; const was = [...this._was].map(([s, to]) => { const from = s.folded; s.folded = to; return [s, from]; }); this._was = null; for (const [s, from] of was) s.tellsFold(from, { alone: false }); }
  // Away or back is told as `fold`, a new size once as `change`.
  told(from, folded) {
    this.tellsFold(folded);
    if (this.folded) this._p.size = from; else if (from !== this.size) this.emit('change', { from, to: this.size });
    kept.set(this.keep && `split:${this.keep}`, { size: this.size, folded: this.folded });
    this.touch();
  }
  // The pane that came back and the one that went away, each by itself.
  tellsFold(from, more) { if (from !== this.folded) for (const value of [from, this.folded]) if (value) this.emit('fold', { open: value === from, value, ...more }); }
  restore(v) { this.set(v); }
  draw() {
    const line = this.$('.line'), way = this.down ? 'gridTemplateRows' : 'gridTemplateColumns';
    this.toggleAttribute('data-narrow', narrower(this.foldUnder));
    if (this.folded) this.dataset.pane = this.folded; else delete this.dataset.pane;
    this.style.gridTemplateRows = this.style.gridTemplateColumns = '';
    if (this.hasAttribute('data-narrow')) { this.style.gridTemplateRows = this.style.gridTemplateColumns = 'minmax(0,1fr)'; return; }
    // The size that was asked for is kept: only the stylesheet makes it less in a
    // window that is too small, so it comes back when the window grows.
    const a = this.minA ?? this.min, b = this.minB ?? this.min, [mine, other] = this.fromEnd ? [b, a] : [a, b], asked = this.unit === 'px' ? `${this.size}px` : `${this.size}%`;
    const s = this.folded ? (this.gone === 'size' ? '0px' : 'minmax(0,1fr)') : `max(${Math.min(mine, 40)}px,min(${asked},calc(100% - ${other + 1}px)))`, rest = this.folded && this.gone === 'rest' ? '0px' : 'minmax(0,1fr)';
    this.style[way] = this.fromEnd ? `${rest} 1px ${s}` : `${s} 1px ${rest}`;
    const [least, most] = this.ends, now = Math.round(this.folded ? 0 : this.fits);
    for (const [k, v] of Object.entries({ 'aria-label': this.label, 'aria-valuenow': now, 'aria-valuemin': Math.round(least), 'aria-valuemax': Math.round(most), 'aria-valuetext': this.folded ? 'Folded away' : `${now} px`, 'aria-orientation': this.down ? 'horizontal' : 'vertical' })) line.setAttribute(k, v);
  }
}
ProSplit.define('pro-split');
