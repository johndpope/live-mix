// The shape a sound takes in time, and a bank of values side by side.
import { ProElement, sheet, signFor, named } from '../core/element.js';
import { drag, FINE } from '../core/gesture.js';
import { clamp, say, snapTo, read } from '../core/value.js';
import { roving } from '../core/roving.js';
import { softly } from '../core/press.js';
import { readout } from '../core/readout.js';
import { sized } from '../core/sized.js';
import { pictureCss, parts } from './display.js';
import './numbers.js';

const NAMES = { attack: 'Attack', hold: 'Hold', decay: 'Decay', sustain: 'Sustain', release: 'Release' };
const KEYS = [...Object.keys(NAMES), 'curveA', 'curveD', 'curveR'];
// The least that a time is told in, which is the least that a key moves it by.
const least = (s) => (s < 0.01 ? 0.0001 : 0.001), time = (s) => say(s * 1000, { unit: 'ms', step: least(s) * 1000 });
const share = (v) => say(v * 100, { unit: '%', step: Math.round(v * 1000) % 10 ? 0.1 : 1 });
// How far a bent slope has come: straight at 0, bowed up at 1, sagging at -1.
const bend = (t, c) => (Math.abs(c) < 0.01 ? t : (1 - Math.exp(-6 * c * t)) / (1 - Math.exp(-6 * c)));
const middle = (c) => 1 / (1 + Math.exp(-3 * c)), bent = (y) => clamp(Math.log(clamp(y, 0.01, 0.99) / (1 - clamp(y, 0.01, 0.99))) / 3, -1, 1);

export class ProEnvelope extends ProElement {
  static says = 'How a sound comes up, stays and dies away.';
  static help = { mouse: [['Drag a corner', 'Its time, and the level'], ['Drag a slope', 'Bends it'], ['⇧', 'Fine'], ['Double-click', 'Puts it back']], finger: [['Drag a corner', 'Its time, and the level'], ['Double-tap', 'Puts it back']] };
  // Times are seconds, sustain and the bends parts of one.
  static props = { label: '', attack: 0.01, hold: 0, decay: 0.2, sustain: 0.7, release: 0.5, max: 10, holds: false, curve: false, curveA: 0, curveD: 0, curveR: 0, fields: false, disabled: false, why: '' };
  static css = sheet(`${pictureCss}
    :host { min-width: 160u; } .head { display: flex; justify-content: space-between; height: var(--pro-small); align-items: center; } .head:not(:has(.label:not(:empty))) { display: none; }
    .box { height: var(--pro-envelope-height, 72u); border-color: var(--pro-edge); overflow: visible; touch-action: pan-x pan-y; } .in { position: absolute; inset: 7u; } svg { width: 100%; height: 100%; overflow: visible; } .way { fill: none; stroke: var(--pro-accent); stroke-width: 2; vector-effect: non-scaling-stroke; } .under { fill: var(--pro-accent-soft); }
    .h:not([data-k=decay], .bend) { cursor: ew-resize; } .bend { width: 20u; height: 20u; cursor: ns-resize; --pro-ring-offset: calc(3px - 7u); } .bend::after { inset: calc(50% - 3u); background: var(--pro-accent); border: 0; } .dot { position: absolute; width: 6u; height: 6u; margin: -3u; border-radius: 50%; background: var(--pro-text); pointer-events: none; }
    /* All of them in one row where each has the room for its number, and else in two that are alike. */
    .fields { --all: calc(var(--n) * (68u + var(--pro-gap)) - var(--pro-gap)); display: grid; grid-template-columns: repeat(auto-fit, minmax(max(min(68u, 100%), clamp(100% / var(--n) - var(--pro-gap), (var(--all) - 100%) * 999, var(--few))), 1fr)); gap: var(--pro-gap); margin-top: var(--pro-gap); } .fields:empty { display: none; }
    :host([disabled]) .way { stroke: var(--pro-off); } :host([disabled]) .under { fill: var(--pro-line); } :host([disabled]) .h::after { border-color: var(--pro-off); } :host([disabled]) .bend::after, :host([disabled]) .dot { background: var(--pro-off); }
  `);
  get value() { return Object.fromEntries(KEYS.map((k) => [k, this[k]])); }
  set value(v) { for (const k of KEYS) if (k in v) this[k] = v[k]; }
  restore(v) { this.value = v; this.emit('input', { value: this.value }); }
  get defaults() { return this._defaults; }
  set defaults(v) { this._defaults = { ...this.value, ...v }; }

  // Every time has a stretch of its own and the third root of it in there, so
  // that 5 ms and 5 s are both seen and a corner stays under the hand.
  get times() { return this.holds ? ['attack', 'hold', 'decay', 'release'] : ['attack', 'decay', 'release']; }
  wide(k) { return k === 'sustain' ? 0.2 : 0.8 / this.times.length * Math.cbrt(clamp(this[k] / this.max, 0, 1)); }
  // Where a part begins and ends, from 0 to 1 of the width.
  ends(k) { let x = 0; for (const p of Object.keys(NAMES)) { if (p === 'hold' && !this.holds) continue; const w = this.wide(p); if (p === k) return [x, x + w]; x += w; } return [x, x]; }
  // The place on the whole line of so much of a part, for `now`.
  place(k, t) { const [a, b] = this.ends(k); return (a + (b - a) * t) / this.ends('release')[1]; }
  level(x) {
    const at = (k) => { const [a, b] = this.ends(k); return x <= b && b > a ? (x - a) / (b - a) : null; };
    let t = at('attack'); if (t !== null) return bend(t, this.curveA);
    if (this.holds && at('hold') !== null) return 1;
    t = at('decay'); if (t !== null) return 1 - (1 - this.sustain) * bend(t, -this.curveD);
    if (at('sustain') !== null) return this.sustain;
    t = at('release'); return t === null ? 0 : this.sustain * (1 - bend(t, -this.curveR));
  }

  build() {
    this.shadowRoot.innerHTML = '<div class="head"><span class="label"></span></div><div class="box"><div class="in"><svg viewBox="0 0 1 1" preserveAspectRatio="none"><path class="under"/><path class="way"/></svg><div class="hs"></div><div class="dots"></div></div></div><div class="fields"></div>';
    this._defaults ??= this.value; this.setAttribute('role', 'group');
    const box = this.$('.box'), inside = () => this.$('.in').getBoundingClientRect();
    let from, k, p, level;
    const still = () => { readout.hide(); this.shadowRoot.querySelector('.h.held')?.classList.remove('held'); }, tells = (g) => readout.at(g, this.say(k), this.$(`[data-k=${k}]`).getBoundingClientRect().top);
    drag(box, {
      // Between the corners there is nothing to take, so a finger scrolls there.
      swipe: (g) => (!this.disabled && this.nearest(g.x0, g.y0) ? null : 'both'),
      start: (g) => {
        const el = this.nearest(g.x0, g.y0); if (!el || this.refuses()) return false;
        k = el.dataset.k; el.classList.add('held'); el.focus(softly);
        from = this.value; p = Math.cbrt(this[k] / this.max); level = k.startsWith('curve') ? middle(this[k]) : this.sustain; this.take();
      },
      move: (g) => {
        const r = inside(), h = r.height;
        if (k.startsWith('curve')) { const tall = k === 'curveA' ? 1 : k === 'curveD' ? 1 - this.sustain : this.sustain; level = clamp(level - g.stepY / h / Math.max(0.05, tall), 0, 1); this.put(k, bent(level)); }
        else {
          p = clamp(p + g.stepX / r.width / (0.8 / this.times.length), 0, 1); this.put(k, this.max * p ** 3);
          if (k === 'decay') { level = clamp(level - g.stepY / h, 0, 1); this.put('sustain', snapTo(level, g.fine ? 0.001 : 0.01)); }
        }
        tells(g);
      },
      end: () => { still(); this.told(from); this.leave(); }, cancel: () => { this.restore(from); still(); this.leave(); },
      click: () => { still(); this.leave(); }, double: () => this.reset(k),
    });
    box.addEventListener('keydown', (e) => {
      const at = e.target.dataset.k, n = e.shiftKey ? FINE : 1, x = { ArrowLeft: -n, ArrowRight: n, PageUp: 10, PageDown: -10 }[e.key], y = { ArrowUp: n, ArrowDown: -n }[e.key], bow = at?.startsWith('curve');
      const moves = x || y || e.key === 'Home' || e.key === 'End';
      if (!at || e.metaKey || e.ctrlKey || e.altKey || !(moves || e.key === 'Delete' || e.key === 'Backspace')) return;
      e.preventDefault(); e.stopPropagation(); if (this.refuses()) return;
      if (moves) {
        this.run(this.value, (was) => this.told(was));
        if (bow) this.put(at, clamp(this[at] + (x ?? y ?? 0) * 0.1, -1, 1));
        else if (at === 'decay' && y) this.put('sustain', clamp(this.sustain + y * 0.01, 0, 1));
        else {
          const was = this[at], by = x ?? y, to = this.max * clamp(Math.cbrt(was / this.max) + by * 0.01, 0, 1) ** 3;
          this.put(at, e.key === 'Home' ? 0 : e.key === 'End' ? this.max : clamp(Math.abs(to - was) < least(was) ? was + Math.sign(by) * least(was) : to, 0, this.max));
        }
      } else this.reset(at);
    });
    parts(this.$('.fields'), { grab: () => { from = this.value; this.take(); }, input: (el) => { this.put(el.name, el.name === 'sustain' ? el.value / 100 : el.value / 1000); }, change: () => this.told(from), release: () => this.leave() });
  }
  // The nearest corner of those that are under the hand: they may lie on each other.
  nearest(x, y) { const near = [...this.$('.hs').children].map((el) => { const r = el.getBoundingClientRect(); return { el, far: Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2), in: r.width / 2 + 2 }; }).filter((h) => h.far <= h.in).sort((a, b) => a.far - b.far); return near[0]?.el; }
  // Three figures are as fine as a hand and an ear are, and a tenth of a millisecond is as short as a time is told.
  put(k, v) { v = Number((NAMES[k] && k !== 'sustain' ? snapTo(v, 0.0001) : v).toPrecision(3)); if (v === this[k]) return; this[k] = v; this.emit('input', { value: this.value }); }
  told(from) { const to = this.value; if (KEYS.some((k) => from[k] !== to[k])) this.emit('change', { from, to }); }
  reset(k) { const from = this.value; for (const x of k === 'decay' ? ['decay', 'sustain'] : [k]) this.put(x, this._defaults[x]); this.told(from); }
  say(k) { return k.startsWith('curve') ? `Bend ${say(Math.round(this[k] * 100), { signed: true, unit: '%' })}` : `${NAMES[k]} ${time(this[k])}${k === 'decay' ? `   Sustain ${share(this.sustain)}` : ''}`; }

  // Each voice's place on the line, as often as the screen draws.
  get now() { return this._now ?? []; }
  set now(list) {
    this._now = [list ?? []].flat();
    if (!this._built) return;
    const dots = this.$('.dots'), all = this.ends('release')[1];
    while (dots.children.length < this._now.length) dots.append(Object.assign(document.createElement('i'), { className: 'dot' }));
    [...dots.children].forEach((d, i) => { const p = this._now[i]; d.hidden = p === undefined; if (p !== undefined) { const x = clamp(p, 0, 1) * all; d.style.left = `${x * 100}%`; d.style.top = `${(1 - this.level(x)) * 100}%`; } });
  }

  draw() {
    this.$('.label').textContent = this.label; this.setAttribute('aria-label', named(this, 'Envelope'));
    const all = [], add = (k, n) => { const [a, b] = this.ends(k); for (let i = 0; i <= n; i += 1) all.push([a + (b - a) * i / n, k === 'release' && b === a ? 0 : this.level(a + (b - a) * i / n)]); };
    add('attack', this.curveA ? 24 : 1); if (this.wide('attack') === 0) all.push([0, 1]); add('decay', this.curveD ? 24 : 1); add('sustain', 1); add('release', this.curveR ? 24 : 1);
    const way = all.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(4)} ${(1 - y).toFixed(4)}`).join('');
    this.$('.way').setAttribute('d', way); this.$('.under').setAttribute('d', `${way}L${all.at(-1)[0].toFixed(4)} 1L0 1Z`);
    const hs = this.$('.hs'), want = [...this.times, ...(this.curve ? ['curveA', 'curveD', 'curveR'] : [])], put = (el, x, y) => { el.style.left = `${x * 100}%`; el.style.top = `${(1 - y) * 100}%`; };
    if (hs.dataset.k !== want.join()) { hs.dataset.k = want.join(); hs.innerHTML = want.map((k) => `<i class="h${k.startsWith('curve') ? ' bend' : ''}" role="slider" data-k="${k}"></i>`).join(''); }
    for (const el of hs.children) {
      const { k } = el.dataset, on = { curveA: 'attack', curveD: 'decay', curveR: 'release' }[k];
      if (on) { const [a, b] = this.ends(on); put(el, (a + b) / 2, this.level((a + b) / 2)); el.hidden = b - a < 0.06; } else put(el, this.ends(k)[1], k === 'release' ? 0 : k === 'decay' ? this.sustain : 1);
      this.standing(el); if (k === 'decay') el.setAttribute('aria-roledescription', 'two-way slider');
      for (const [a, v] of [['label', on ? `${NAMES[on]} bend` : k === 'decay' ? 'Decay and sustain' : NAMES[k]], ['valuenow', this[k]], ['valuemin', on ? -1 : 0], ['valuemax', on ? 1 : this.max], ['valuetext', this.say(k).replace(/ {3}/, ', ')]]) el.setAttribute(`aria-${a}`, v);
    }
    const fields = this.$('.fields'), names = this.fields ? Object.keys(NAMES).filter((k) => k !== 'hold' || this.holds) : []; fields.style.setProperty('--n', names.length); fields.style.setProperty('--few', names.length > 4 ? '30%' : '45%');
    if (fields.children.length !== names.length) fields.innerHTML = names.map((k) => `<pro-field bare name="${k}" label="${NAMES[k]}" short="${NAMES[k][0]}" min="0" max="${k === 'sustain' ? 100 : this.max * 1000}" step="1" unit="${k === 'sustain' ? '%' : 'ms'}"></pro-field>`).join('');
    for (const f of fields.children) { const v = this[f.name] * (f.name === 'sustain' ? 100 : 1000); if (!f.held) f.value = v; f.default = this._defaults[f.name] * (f.name === 'sustain' ? 100 : 1000); if (f.name !== 'sustain') f.max = this.max * 1000; f.disabled = this.disabled; f.why = this.why; }
    if (this._now?.length) this.now = this._now;
  }
}

export class ProBars extends ProElement {
  static says = 'A row of values, painted in one stroke.';
  static help = { mouse: [['Drag across', 'Sets every bar it passes'], ['⇧', 'Only the first, fine'], ['⌥', 'All to the same'], ['Double-click', 'Puts one back']], finger: [['Tap', 'Sets a bar, and takes the bars in hand'], ['Drag across', 'Then sets every bar it passes'], ['Double-tap', 'Puts one back']] };
  static props = { label: '', values: '', count: null, min: 0, max: 1, step: 0.01, unit: '', names: '', bipolar: false, default: null, now: null, taken: null, height: 64, disabled: false, why: '' };
  static css = sheet(`
    :host { display: block; min-width: 0; } .head { position: relative; display: flex; justify-content: space-between; gap: 8u; height: var(--pro-small); align-items: center; } .n { position: relative; flex: none; min-width: 48u; height: 100%; display: flex; align-items: center; justify-content: flex-end; } :host([disabled]) .n { color: var(--pro-off); }
    :host(:not(:hover, :focus-within, [held])) .n { display: none; } .n { white-space: pre; }
    /* Without a name no room is kept for its number, so for a key it stands in the corner of the bars. */
    .head:not(:has(.label:not(:empty))) { height: 0; z-index: 3; } .label:empty { display: none; } .label:empty + .n { position: absolute; top: 3u; right: 3u; height: var(--pro-small); min-width: 52u; padding: 0 4u; background: var(--pro-raised); border-radius: var(--pro-radius); } .label:empty + .n.left { right: auto; left: 3u; } .head:not(:has(+ .box :focus-visible)) .label:empty + .n:not(:has(input)) { display: none; } .n input { position: absolute; inset: 0; width: 100%; border: 0; padding: 0 4u; text-align: right; background: var(--pro-field); box-shadow: inset 0 0 0 1px var(--pro-accent); border-radius: var(--pro-radius); font: var(--pro-type-size)/1 var(--pro-figures); outline: none; user-select: text; -webkit-user-select: text; } .n input::selection { background: var(--pro-accent); color: var(--pro-on-accent); }
    .box { position: relative; background: var(--pro-sunken); border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); } .in { position: relative; display: flex; height: calc(var(--h) * var(--pro-u)); cursor: crosshair; touch-action: pan-x pan-y; } .in:focus-within { touch-action: none; }
    .bar { position: relative; flex: 1 1 0; min-width: 0; border-right: 1px solid var(--pro-line); } .bar:nth-child(4n) { border-color: var(--pro-edge); } .bar:last-child { border: 0; } .thin .bar:not(:nth-child(4n)) { border: 0; } /* Where bars are thin, only every fourth has a line beside it. */ .bar.past { opacity: .35; background: repeating-linear-gradient(135deg, transparent 0 4px, var(--pro-line) 4px 5px); }
    .bar i { position: absolute; left: min(1px, 10%); right: min(1px, 10%); top: min(100% * (1 - var(--b)), 100% - 2px); height: calc(100% * (var(--b) - var(--a))); min-height: 2px; background: var(--pro-accent); } .bar.now::before { content: ""; position: absolute; inset: 0 0 auto; height: 3u; background: var(--pro-text); z-index: 1; } .bar u { position: absolute; left: calc(50% - 1u); width: 2u; bottom: 0; top: 0; background: var(--pro-text); transform-origin: 0 100%; scale: 1 var(--l, 0); }
    /* The ring stands over the bar and has an edge of the ground on it, so a full bar shows it too. */
    .bar:focus-visible { outline: none; } .bar:focus-visible::after { content: ""; position: absolute; inset: 0; z-index: 2; border: 2px solid var(--pro-text); box-shadow: inset 0 0 0 1px var(--pro-sunken); }
    .names { display: flex; } .names span { flex: 1 1 0; min-width: 0; overflow: hidden; text-align: center; font: var(--pro-hint-size)/1.5 var(--pro-font); color: var(--pro-muted); white-space: nowrap; }
    .end { position: absolute; top: -1px; bottom: -1px; width: 2px; margin-left: -1px; background: var(--pro-text); cursor: ew-resize; touch-action: pan-y; z-index: 2; } .end::before { content: ""; position: absolute; inset: 0 calc((2px - var(--pro-grip)) / 2); } .end::after { content: ""; position: absolute; top: calc(50% - 6u); left: -2u; width: calc(4u + 2px); height: 12u; border-radius: 2u; background: var(--pro-text); }
    :host([disabled]) .bar i, :host([disabled]) .end, :host([disabled]) .end::after { background: var(--pro-off); } :host([disabled]) .names span { color: var(--pro-off); } :host([disabled]) .end { cursor: default; } :host([disabled]) .in { cursor: default; touch-action: pan-x pan-y; }
  `);
  get list() { const v = this.values.trim().split(/[\s,]+/).filter(Boolean).map(Number), n = this.count ?? v.length; return Array.from({ length: n }, (_, i) => v[i] ?? this.rest); }
  set list(v) { this.values = v.join(' '); }
  get rest() { return this.default ?? (this.bipolar ? this.zero : this.min); }
  get zero() { return !this.bipolar ? this.min : this.min < 0 ? 0 : (this.min + this.max) / 2; }
  nameOf(i) { return this.names.split(',')[i]?.trim() || `Step ${i + 1}`; }

  build() {
    this.shadowRoot.innerHTML = '<div class="head"><span class="label"></span><span class="n number"></span></div><div class="box"><div class="in"></div></div><div class="names"></div>';
    this.setAttribute('role', 'group'); this.at = 0;
    const box = this.$('.in'); this.during(() => sized(this, () => this.thin()));
    this.rove = roving(box, { items: () => [...box.children], down: false, across: true, type: false, go: (el) => this.aim(Number(el.dataset.i)) });
    let from, last, only, v;
    const place = (g) => { const r = box.getBoundingClientRect(); return { i: clamp(Math.floor((g.x - r.x) / r.width * box.children.length), 0, box.children.length - 1), v: this.min + (1 - clamp((g.y - r.y) / r.height, 0, 1)) * (this.max - this.min) }; };
    const at = (g) => {
      const to = place(g), list = this.list;
      if (g.copy) list.fill(this.clean(to.v, g));
      // Two places of the pointer may lie bars apart: those between get what lies between.
      else for (let i = Math.min(last.i, to.i); i <= Math.max(last.i, to.i); i += 1) list[i] = this.clean(to.i === last.i ? to.v : last.v + (to.v - last.v) * (i - last.i) / (to.i - last.i), g);
      last = to; this.aim(to.i); this.put(list);
      readout.at(g, this.say(to.i));
    };
    const done = (back) => { readout.hide(); if (back) this.restore(from); else this.told(from); this.leave(); };
    drag(box, {
      // A finger that goes over the bars is the page's, until it holds still or one of them was chosen before.
      swipe: () => (!this.disabled && box.contains(this.shadowRoot.activeElement) ? null : 'both'),
      start: (g) => {
        if (this.refuses()) return false;
        from = this.values; last = place(g); only = g.fine ? last.i : null; v = this.list[last.i]; this.take(); box.children[last.i].focus(softly);
        if (only === null) at(g); else this.aim(only);
      },
      move: (g) => { if (only === null) return at(g); v = clamp(v - g.stepY / box.offsetHeight * (this.max - this.min), this.min, this.max); const list = this.list; list[only] = this.clean(v, { fine: true }); this.put(list); readout.at(g, this.say(only)); },
      end: () => done(), click: () => done(), cancel: () => done(true),
      double: (g) => { from = this.values; const list = this.list; list[place(g).i] = this.rest; this.put(list); this.told(from); },
    });
    box.addEventListener('pointermove', (e) => { if (!this.held) this.aim(Number(e.target.closest('.bar')?.dataset.i ?? this.at)); });
    box.addEventListener('keydown', (e) => {
      const i = Number(e.target.dataset.i), n = e.shiftKey ? FINE : 1, d = { ArrowUp: n, ArrowDown: -n, PageUp: 10, PageDown: -10 }[e.key], list = this.list;
      if (e.metaKey || e.ctrlKey || e.altKey || !(d || /^(Delete|Backspace|Enter|[\d.,−-])$/.test(e.key))) return;
      e.preventDefault(); e.stopPropagation(); if (this.refuses()) return;
      if (d) { this.run(this.values, (was) => this.told(was)); list[i] = this.clean(list[i] + d * this.step, { fine: n < 1 }); this.put(list); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { from = this.values; list[i] = this.rest; this.put(list); this.told(from); }
      else this.type(i, e.key === 'Enter' ? '' : e.key);
    }, true);
  }
  clean(v, { fine, free } = {}) { return clamp(snapTo(v, this.step * (free ? 0.001 : fine ? FINE : 1)), this.min, this.max); }
  put(list) { const text = list.join(' '); if (text === this.values) return; this.values = text; this.emit('input', { value: text }); }
  get handled() { return [this.values, this.taken]; }
  told(from) { if (from !== this.values) this.emit('change', { from, to: this.values }); }
  restore(v) { if (typeof v === 'object') super.restore(v); else this.put(v.split(' ')); }
  say(i) { return `${this.nameOf(i)}   ${say(this.list[i], this)}`; }
  aim(i) { this.at = i; if (this._ends) return this.tell(`${this.taken} in use`); this.$('.n').classList.toggle('left', i >= this.list.length / 2); this.tell(this.list.length ? this.say(i).replace(/ {3}/, '  ') : ''); }
  tell(text) { const n = this.$('.n'); if (!n.firstChild) n.append(''); n.firstChild.data = text; }
  thin() { const box = this.$('.in'); box.classList.toggle('thin', box.clientWidth / box.children.length < 6); }
  // The number of the bar that has the focus is typed where it is written.
  type(i, first) {
    const f = Object.assign(document.createElement('input'), { inputMode: 'decimal', value: first || String(this.list[i]) }), box = this.$('.n');
    f.setAttribute('aria-label', `${this.nameOf(i)}, type a value`); box.append(f); if (this.min < 0) box.append(signFor(f)); f.focus(); if (!first) f.select();
    let shut = false;
    const close = (keep) => { if (shut) return; shut = true; const v = keep ? read(f.value, this) : NaN, back = f.matches(':focus'); f.remove(); box.querySelector('.sign')?.remove(); if (!Number.isNaN(v)) { const from = this.values, list = this.list; list[i] = this.clean(v, { fine: true }); this.put(list); this.told(from); } if (back) this.$('.in').children[i].focus(); };
    f.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') close(true); if (e.key === 'Escape') { e.preventDefault(); close(false); } });
    f.addEventListener('blur', () => close(true)); for (const t of ['input', 'change']) f.addEventListener(t, (e) => e.stopPropagation());
  }

  // The step that plays and how loud each is come with every frame.
  get now() { return this._p.now; }
  set now(v) { const was = this._p.now; this._p.now = v = v === null ? null : Number(v); if (was === v || !this._built) return; const all = this.$('.in').children; all[was]?.classList.remove('now'); all[v]?.classList.add('now'); }
  get levels() { return this._levels ?? []; }
  set levels(list) { this._levels = list; if (this._built) [...this.$('.in').children].forEach((el, i) => el.style.setProperty('--l', clamp(list[i] ?? 0, 0, 1))); }

  draw() {
    const { list, taken } = this, box = this.$('.in'), names = this.$('.names'), part = (v) => (v - this.min) / (this.max - this.min), o = part(this.zero);
    this.$('.label').textContent = this.label; this.setAttribute('aria-label', named(this, 'Values')); this.$('.box').style.setProperty('--h', this.height);
    while (box.children.length > list.length) box.lastChild.remove();
    while (box.children.length < list.length) { const el = document.createElement('div'); el.className = 'bar'; el.dataset.i = box.children.length; el.setAttribute('role', 'slider'); el.setAttribute('aria-orientation', 'vertical'); el.innerHTML = '<i></i><u></u>'; box.append(el); }
    [...box.children].forEach((el, i) => {
      const p = part(list[i]);
      el.style.setProperty('--a', clamp(Math.min(p, o), 0, 1)); el.style.setProperty('--b', clamp(Math.max(p, o), 0, 1)); el.classList.toggle('past', taken !== null && i >= taken); el.classList.toggle('now', i === this.now);
      this.standing(el);
      for (const [a, v] of [['label', this.nameOf(i)], ['valuenow', list[i]], ['valuemin', this.min], ['valuemax', this.max], ['valuetext', say(list[i], this)]]) el.setAttribute(`aria-${a}`, v);
    });
    this.thin(); this.rove.sync(); if (this.disabled && !this.why) for (const el of box.children) el.tabIndex = -1; this.aim(Math.min(this.at, list.length - 1));
    if (this._names !== this.names + list.length) { this._names = this.names + list.length; names.innerHTML = ''; if (this.names) for (let i = 0; i < list.length; i += 1) names.append(Object.assign(document.createElement('span'), { textContent: this.names.split(',')[i]?.trim() ?? '' })); }
    // A name that does not fit is left out whole; it is still said.
    for (const s of names.children) s.style.visibility = s.scrollWidth > s.clientWidth + 1 ? 'hidden' : '';
    this.drawEnd();
  }
  drawEnd() {
    let end = this.$('.end'); const n = this.list.length;
    if (this.taken === null) { end?.remove(); this._ends = false; return; }
    if (!end) {
      end = Object.assign(document.createElement('div'), { className: 'end' }); end.setAttribute('role', 'slider'); this.$('.box').append(end);
      let from, at; const all = () => this.list.length, says = () => `${this.taken} in use`, set = (v) => { v = clamp(Math.round(v), 1, all()); if (v !== this.taken) { this.taken = v; this.emit('input', { value: v, prop: 'taken' }); } }, told = (taken) => { readout.hide(); this.tells({ taken }); };
      drag(end, { for: this, axis: 'x', swipe: 'y', start: () => { if (this.refuses()) return false; from = at = this.taken; this._ends = true; this.aim(this.at); }, move: (g) => { at = clamp(at + g.stepX / this.$('.in').offsetWidth * all(), 1, all()); set(at); readout.at(g, says()); }, end: () => told(from), cancel: () => { readout.hide(); set(from); } });
      // While a hand or the focus is on it, the number at the top is its own.
      for (const type of ['pointerenter', 'pointerleave', 'focus', 'blur', 'lostpointercapture']) end.addEventListener(type, () => { this._ends = this.shadowRoot.activeElement === end || end.matches(':hover'); this.aim(this.at); });
      end.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); if (this.refuses()) return; this.run(this.taken, told); set(this.taken + d); });
    }
    end.style.left = `${this.taken / n * 100}%`; this.standing(end);
    for (const [a, v] of [['label', 'How many are in use'], ['valuenow', this.taken], ['valuemin', 1], ['valuemax', n]]) end.setAttribute(`aria-${a}`, v);
  }
}
ProEnvelope.define('pro-envelope'); ProBars.define('pro-bars');
