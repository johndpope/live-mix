// The scale of time alone, for a wave, a grid of cells or a second pane. It has the
// ticks of pro-timeline, and with `for` it goes along with one.
import { ProElement, sheet, esc, setHtml, named } from '../core/element.js';
import { drag } from '../core/gesture.js';
import { clamp } from '../core/value.js';
import { softly } from '../core/press.js';
import { readout } from '../core/readout.js';
import { beside } from '../core/tree.js';
import { timeOf, ticks, puts, giveWay } from './timeline-time.js';
import { stride } from './timeline-keys.js';
import { wideNumber } from './clip.js';

export class ProRuler extends ProElement {
  static says = 'The scale of time, or of a picture, with a playhead on it.';
  static help = { mouse: [['Press or drag', 'Moves the playhead'], ['⇧', 'Finer'], ['← →', 'Ten frames, or a step of the grid']], finger: [['Drag', 'Moves the playhead']] };
  static props = { start: 0, zoom: 20, length: null, units: 'timecode', fps: 30, tempo: 120, meter: '4/4', offset: 0, grid: '', swing: 0, time: null, down: false, unit: '', step: 1, for: '', label: 'Playhead', seeks: true, keyStep: null };
  static css = sheet(`
    :host { display: block; position: relative; height: var(--pro-ruler); min-width: 0; overflow: clip; background: var(--pro-panel); border-bottom: 1px solid var(--pro-edge); } :host([down]) { width: var(--pro-ruler); height: 100%; border-bottom: 0; border-right: 1px solid var(--pro-edge); }
    .way { position: absolute; inset: 0; } .way[role] { cursor: ew-resize; touch-action: none; } :host([down]) .way[role] { cursor: ns-resize; } .way:focus-visible { outline: none; } .way:focus-visible + .lines::after { content: ""; position: absolute; z-index: 2; inset: 0; outline: 2px solid var(--pro-accent); outline-offset: -2px; pointer-events: none; } /* Over the numbers, whose ground would cut it. */
    .lines { isolation: isolate; } i { position: absolute; bottom: 0; height: 6u; border-left: 1px solid var(--pro-edge); } i.big { z-index: 1; height: 12u; } span { position: absolute; left: 1u; bottom: 0; padding: 0 3u 1px; background: var(--pro-panel); font: var(--pro-hint-size)/1.2 var(--pro-figures); font-style: normal; color: var(--pro-muted); white-space: nowrap; }
    :host([down]) i { bottom: auto; right: 0; height: 0; width: 6u; border-left: 0; border-top: 1px solid var(--pro-edge); } :host([down]) i.big { width: 12u; } :host([down]) span { left: auto; right: 0; bottom: auto; top: 1px; padding: 1px 2u; }
    .flag { position: absolute; z-index: 2; bottom: 0; left: 0; width: 13u; height: 14u; margin-left: -6.500u; background: var(--pro-playhead); clip-path: polygon(0 0, 100% 0, 100% 55%, 50% 100%, 0 55%); pointer-events: none; } :host([down]) .flag { bottom: auto; left: auto; right: 0; top: 0; width: 14u; height: 13u; margin: -6.500u 0 0; clip-path: polygon(0 0, 55% 0, 100% 50%, 55% 100%, 0 100%); }
    .over span { background: none; } .past { position: absolute; inset: 0; background: var(--pro-ground); opacity: .5; pointer-events: none; }
  `);

  build() {
    this.shadowRoot.innerHTML = '<div class="way"></div><div class="lines"><div class="ticks"></div><div class="past" hidden></div></div><div class="flag" hidden></div>';
    let t0 = 0, from = null;
    drag(this, {
      slop: 0,
      start: (g) => {
        if (!this.sought) return false;
        from = this.now; t0 = this.at(this.down ? g.y0 : g.x0); this.put(t0, g);
        return undefined;
      },
      move: (g) => this.put(t0 + (this.down ? g.dy : g.dx) / this.scale, g),
      end: () => this.done(from), click: () => { this.done(from); this.$('.way').focus(softly); },
      cancel: () => { readout.hide(); if (this.host) puts(this.host, from); else if (this.time !== from) { this.time = from; this.emit('input', { value: from }); } },
    });
    this.$('.way').addEventListener('keydown', (e) => this.byKey(e));
    new ResizeObserver(() => this.draw()).observe(this);
    this._follow = () => this.touch();
  }
  // The timeline it goes along with, and what it needs of it.
  get host() { return beside(this); }
  get now() { return this.host?.time ?? this.time; }
  // One that is not to be sought on only shows, and is no slider.
  get sought() { return this.now !== null && this.seeks; }
  // The app's own words for a time, as on pro-timeline: (seconds, step) => text.
  get format() { return this._format ?? null; }
  set format(v) { this._format = v; this._T = null; this._drawn = ''; this.touch(); }
  get scale() { return this.host?.zoom ?? this.zoom; }
  get T() {
    const of = this.host?.T; if (of && !this.format) return of;
    if (of) return { ...of, own: this.format, write: (t) => String(this.format(t)) };
    const key = [this.units, this.fps, this.tempo, this.meter, this.offset, this.unit].join('/');
    if (this._T?.key !== key) this._T = Object.assign(timeOf(this.unit === 'px' ? { units: 'seconds' } : this), { key });
    return this._T;
  }
  // The time at its own edge. Beside a timeline the same time stands under the same place.
  get edge() {
    const tl = this.host;
    if (!tl?.view) return this.start;
    const lanes = tl.left + tl.$('.scroll').scrollLeft, r = this.getBoundingClientRect(), pad = lanes - r.left;
    return tl.$('.scroll').scrollLeft / tl.zoom - (Math.abs(pad) < r.width ? pad / tl.zoom : 0);
  }
  at(x) { const r = this.getBoundingClientRect(); return this.edge + (x - (this.down ? r.top : r.left)) / this.scale; }
  get end() { return this.host?.last ?? this.length ?? Infinity; }
  frame(t) { return clamp(this.unit === 'px' ? Math.round(t / this.step) * this.step : this.T.frame(t), 0, this.end); }
  words(t) { return this.unit === 'px' ? `${Math.round(t)} px` : this.T.write(t); }

  put(t, g) {
    const tl = this.host;
    if (tl) tl.seek(t, g?.free); else { t = this.frame(t); if (t !== this.time) { this.time = t; this.emit('input', { value: t }); } }
    if (g?.touch) readout.at(g, this.words(this.now));
  }
  done(from) { readout.hide(); this.host?.line(null); if (!this.host && this.time !== from) this.emit('seek', { time: this.time }); }
  byKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || !this.sought) return;
    const px = this.unit === 'px', d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key], n = px ? this.step * (e.shiftKey ? 1 : 10) : stride({ T: this.T, zoom: this.scale, keyStep: this.keyStep ?? this.host?.keyStep, grid: this.host?.grid ?? this.grid, swing: this.swing, time: this.now }, e);
    const to = d ? this.now + d * n : { Home: 0, End: Number.isFinite(this.end) ? this.end : undefined }[e.key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation();
    const from = this.now;
    if (this.host) { this.host.seek(to, true); this.host.reveal(); } else { this.put(to); this.done(from); }
  }

  draw() {
    const tl = this.host;
    if (tl !== this._tl) { this._tl?.removeEventListener('view', this._follow); this._tl = tl; tl?.addEventListener('view', this._follow); }
    const T = this.T, zoom = this.scale, r = this.getBoundingClientRect(), size = this.down ? r.height : r.width, from = this.edge, way = this.$('.way'), now = this.now, down = this.down, end = this.length ?? tl?.length ?? Infinity;
    if (!size) return;
    const s = getComputedStyle(this), hint = `${s.getPropertyValue('--pro-hint-size')}`; this._font ??= null;
    if (this._hint !== hint) { this._hint = hint; this._font = null; }
    const key = [T.key, zoom, from.toFixed(4), size, end, down, hint].join('/');
    if (key !== this._drawn) {
      this._drawn = key;
      const px = this.unit === 'px', all = ticks({ T, zoom, from: Math.max(0, from), to: Math.min(from + size / zoom, end), wide: down ? 40 : T.units === 'timecode' ? 78 : 72, small: 8 }).filter(({ t }) => !px || Math.abs(t - Math.round(t)) < 1e-6);
      setHtml(this.$('.ticks'), all.map(({ t, big, text }) => `<i class="${big ? 'big' : ''}${t > end - 1e-6 ? ' over' : ''}" data-css="${down ? 'top' : 'left'}:${((t - from) * zoom).toFixed(2)}px">${text ? `<span>${px ? Math.round(t) : esc(text)}</span>` : ''}</i>`).join(''));
      // A number that the edge would cut is left out.
      const words = [...this.shadowRoot.querySelectorAll('span')]; this._font ??= words[0] ? (({ fontSize, fontFamily }) => `${fontSize} ${fontFamily}`)(getComputedStyle(words[0])) : null;
      for (const w of words.slice(-2)) if (parseFloat(w.parentNode.style[down ? 'top' : 'left']) + (down ? parseFloat(this._font) * 1.2 + 4 : wideNumber(w.textContent, this._font) + 5) > size) w.remove();
      const u = parseFloat(this._font) / 10, tall = parseFloat(this._font) * 1.2 + 4;
      this._nums = [...this.shadowRoot.querySelectorAll('span')].map((el) => { const at = parseFloat(el.parentNode.style[down ? 'top' : 'left']); return [el, at, at + (down ? tall : 7 * u + wideNumber(el.textContent, this._font))]; });
      const past = this.$('.past'), over = (end - from) * zoom; past.hidden = !(over < size); if (!past.hidden) past.style[down ? 'top' : 'left'] = `${Math.max(0, over)}px`;
    }
    const flag = this.$('.flag'), x = (now - from) * zoom; flag.hidden = now === null || x < -8 || x > size + 8;
    if (!this.sought) for (const a of [...way.attributes]) if (a.name !== 'class') way.removeAttribute(a.name);
    if (now === null) return;
    const half = (down ? flag.offsetHeight : flag.offsetWidth) / 2; giveWay(this._nums ?? [], [[x - half, x + half]]);
    flag.style.transform = down ? `translateY(${x.toFixed(2)}px)` : `translateX(${x.toFixed(2)}px)`;
    if (this.sought) for (const [k, v] of [['role', 'slider'], ['tabindex', 0], ['aria-label', named(this)], ['aria-valuemin', 0], ['aria-valuemax', Number.isFinite(this.end) ? this.end : Math.max(now, from + size / zoom)], ['aria-valuenow', now], ['aria-valuetext', this.words(now)], ['aria-orientation', down ? 'vertical' : 'horizontal']]) way.setAttribute(k, v);
  }
  disconnectedCallback() { super.disconnectedCallback(); this._tl?.removeEventListener('view', this._follow); this._tl = null; }
}
ProRuler.define('pro-ruler');
