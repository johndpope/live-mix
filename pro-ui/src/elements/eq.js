// The two pictures a sound engineer works in: how loud every frequency is made,
// and how a compressor answers to what comes in.
import { ProElement, sheet, named, setHtml } from '../core/element.js';
import { drag, pinch, wheel, FINE } from '../core/gesture.js';
import { canvas, greyed, strengths } from '../core/canvas.js';
import { onFrame } from '../core/clock.js';
import { clamp, say, snapTo, write } from '../core/value.js';
import { readout } from '../core/readout.js';
import { pictureCss, parts } from './display.js';
import { units } from './helpers.js';
import { inkFor, tint } from '../core/tint.js';
import { sized } from '../core/sized.js';
import { softly } from '../core/press.js';
import './press.js';
import './numbers.js';

const TYPES = { bell: 'Bell', 'low-shelf': 'Low shelf', 'high-shelf': 'High shelf', 'low-cut': 'Low cut', 'high-cut': 'High cut', notch: 'Notch', band: 'Band pass' };
const LEVELS = /^(bell|low-shelf|high-shelf)$/; // Those that have a gain. The others go up and down in width.
const hz = (f) => say(f, { unit: 'Hz', step: f < 100 ? 0.1 : 1 }), three = (v) => Number(v.toPrecision(3));

// The usual biquad of a band: [b0, b1, b2, a1, a2], divided by a0.
function biquad({ type = 'bell', freq, gain = 0, q = 1 }, rate) {
  const w = 2 * Math.PI * Math.min(freq, rate * 0.499) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40), s = 2 * Math.sqrt(A) * al, p = A + 1, m = A - 1;
  const [b0, b1, b2, a0, a1, a2] = {
    bell: [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A],
    'low-shelf': [A * (p - m * c + s), 2 * A * (m - p * c), A * (p - m * c - s), p + m * c + s, -2 * (m + p * c), p + m * c - s],
    'high-shelf': [A * (p + m * c + s), -2 * A * (m + p * c), A * (p + m * c - s), p - m * c + s, 2 * (m - p * c), p - m * c - s],
    'low-cut': [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al], 'high-cut': [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al],
    notch: [1, -2 * c, 1, 1 + al, -2 * c, 1 - al], band: [al, 0, -al, 1 + al, -2 * c, 1 - al],
  }[type];
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
// What all bands together do to each frequency, in dB.
export function response(bands, freqs, rate = 48000) {
  const all = bands.filter((b) => b.on !== false).map((b) => biquad(b, rate));
  return [...freqs].map((f) => {
    const w = 2 * Math.PI * f / rate, c = Math.cos(w), d = Math.cos(2 * w), s = Math.sin(w), t = Math.sin(2 * w);
    let power = 1;
    for (const [b0, b1, b2, a1, a2] of all) power *= ((b0 + b1 * c + b2 * d) ** 2 + (b1 * s + b2 * t) ** 2) / ((1 + a1 * c + a2 * d) ** 2 + (a1 * s + a2 * t) ** 2);
    return 10 * Math.log10(Math.max(power, 1e-12));
  });
}

export class ProBand extends ProElement {
  static props = { type: 'bell', freq: 1000, gain: 0, q: 1, on: true, color: '', label: '', selected: false };
  static css = sheet(':host { display: none; }');
  get value() { const { type, freq, gain, q, on } = this; return { type, freq, gain, q, on }; }
  set value(v) { Object.assign(this, v); }
  restore(v) { this.value = v; this.emit('input', { value: this.value }); }
  told(from) { const to = this.value; if (Object.keys(to).some((k) => from[k] !== to[k])) this.emit('change', { from, to }); }
  put(v) { const was = this.value; this.value = v; if (Object.keys(was).some((k) => was[k] !== this[k])) this.emit('input', { value: this.value }); }
  draw() { this.closest('pro-eq')?.touch(); }
}

export class ProEq extends ProElement {
  static says = 'What an equalizer does to every frequency, drawn from its bands.';
  static help = { mouse: [['Drag a number', 'Its frequency and gain'], ['Wheel, or ⌥ drag', 'How wide'], ['Double-click', 'Adds one, or makes one flat'], ['⇧', 'Fine']], finger: [['Drag a number', 'Its frequency and gain'], ['Two fingers', 'How wide'], ['Double-tap', 'Adds one, or makes one flat']] };
  static props = { label: 'EQ', min: 20, max: 20000, range: 18, rate: 48000, fields: false, disabled: false, why: '' };
  static css = sheet(`${pictureCss}
    :host { display: flex; flex-direction: column; min-width: 240u; min-height: 120u; } .box { flex: 1; min-height: var(--pro-eq-height, 140u); border-color: var(--pro-edge); touch-action: pan-x pan-y; } .pic { position: absolute; inset: 0; }
    .hz { bottom: 2u; padding-left: 3u; } .db { right: 4u; translate: 0 -100%; } /* They are read over the lines of a sound too. */ .marks .words { text-shadow: 0 0 2u var(--pro-sunken), 0 0 2u var(--pro-sunken), 0 0 3u var(--pro-sunken); }
    .hs button { position: absolute; z-index: 1; width: var(--pro-grip); height: var(--pro-grip); translate: -50% -50%; border-radius: 50%; display: grid; place-items: center; cursor: move; touch-action: none; --pro-ring-offset: -3px; } .hs span { width: 15u; height: 15u; border-radius: 50%; display: grid; place-items: center; background: var(--pro-tint, var(--c)); color: var(--pro-on-tint, var(--on)); font: 600 var(--pro-hint-size)/1 var(--pro-font); box-shadow: 0 0 0 1px var(--pro-sunken), 0 0 0 2px var(--pro-edge); }
    .hs .off span { background: var(--pro-sunken); color: var(--pro-muted); box-shadow: inset 0 0 0 1px var(--pro-edge); } .hs .at { z-index: 2; } .hs .at span { box-shadow: 0 0 0 1px var(--pro-sunken), 0 0 0 3px var(--pro-text); } /* What the pointer is over has a thinner ring than what is chosen. */ @hover { .hs button:not(.at):hover span { box-shadow: 0 0 0 1px var(--pro-sunken), 0 0 0 2px var(--pro-text); } }
    .foot { display: flex; flex-wrap: wrap; gap: var(--pro-gap); margin-top: var(--pro-gap); } .foot[hidden] + slot { display: none; } .foot > * { flex: 1 1 72u; min-width: 0; } .foot pro-button { flex: none; } .foot pro-select { flex-basis: 92u; }
    :host([disabled]) .hs span { background: var(--pro-raised); color: var(--pro-muted); --pro-text: var(--pro-off); } :host([disabled]) .hs button { touch-action: pan-x pan-y; cursor: default; }
  `);
  get bands() { return [...this.children].filter((c) => c instanceof ProBand); }
  get handled() { return this.bands.map((b) => b.value); }
  get chosen() { return this.bands.find((b) => b.selected) ?? null; }
  x(f) { return Math.log(f / this.min) / Math.log(this.max / this.min); }
  f(x) { return this.min * (this.max / this.min) ** clamp(x, 0, 1); }

  build() {
    this.shadowRoot.innerHTML = `<div class="box"><div class="pic"></div><div class="marks"></div><div class="hs"></div></div><div class="foot" hidden><pro-button toggle></pro-button><pro-select bare label="Shape">${Object.entries(TYPES).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</pro-select><pro-field bare name="freq" label="Frequency" taper="log" step="1" unit="Hz"></pro-field><pro-field bare name="gain" label="Gain" step=".1" unit="dB" signed default="0"></pro-field><pro-field bare name="q" label="Width" short="Q" min=".1" max="18" step=".01" taper="log" default="1"></pro-field></div><slot></slot>`;
    this.setAttribute('role', 'group');
    this.$('slot').addEventListener('slotchange', () => this.met());
    const box = this.$('.box'); this.pic = canvas(this, { draw: (ctx, f) => this.paint(ctx, f) }); this.$('.pic').append(this.pic.el);
    new ResizeObserver(() => this.marks()).observe(box);
    let b, from, at, q, hears = false;
    const listen = (on) => { if (hears !== on) { hears = on; this.emit('listen', { band: this.bands.indexOf(b), on }); } };
    const still = () => { listen(false); readout.hide(); }, tells = (g) => readout.at(g, this.say(b), this.$('.hs').children[this.bands.indexOf(b)]?.firstChild.getBoundingClientRect().top);
    drag(box, {
      // Beside the numbers there is nothing to take, so a finger scrolls there.
      swipe: (g) => (!this.disabled && g.path.some((n) => n.dataset?.i) ? null : 'both'),
      start: (g) => {
        b = g.path.map((n) => n.dataset?.i).filter(Boolean).map((i) => this.bands[i])[0] ?? null;
        if (this.refuses()) return false;
        if (!b) return undefined;
        this.choose(b); from = b.value; at = { x: this.x(b.freq), gain: b.gain, q: b.q }; q = null; this.take(); listen(g.copy);
      },
      move: (g) => {
        if (!b) return;
        const r = box.getBoundingClientRect(); listen(g.copy);
        if (g.copy) { at.q = clamp(at.q * 1.02 ** -g.stepY, 0.1, 18); b.put({ q: Math.round(at.q * 100) / 100 }); }
        else {
          at.x = clamp(at.x + g.stepX / r.width, 0, 1); const up = -g.stepY / r.height * this.range * 2, v = { freq: three(this.f(at.x)) };
          if (LEVELS.test(b.type)) { at.gain = clamp(at.gain + up, -this.range, this.range); v.gain = !g.free && !g.fine && Math.abs(at.gain) < 0.3 ? 0 : snapTo(at.gain, 0.1); }
          else { at.q = clamp(at.q * 1.02 ** -g.stepY, 0.1, 18); v.q = Math.round(at.q * 100) / 100; }
          b.put(v);
        }
        tells(g);
      },
      end: () => { if (!b) return; still(); b.told(from); this.leave(); }, cancel: () => { if (!b) return; b.restore(from); still(); this.leave(); },
      click: () => { if (b) { still(); this.leave(); } }, option: () => Boolean(b),
      double: (g) => {
        if (b) { from = b.value; b.put(LEVELS.test(b.type) ? { gain: 0 } : { q: 0.71 }); b.told(from); return; }
        const r = box.getBoundingClientRect(); this._asked = true; this.emit('add', { type: 'bell', freq: three(this.f((g.x0 - r.x) / r.width)), gain: snapTo((0.5 - (g.y0 - r.y) / r.height) * 2 * this.range, 0.1), q: 1 });
      },
    });
    const wider = (by) => { const c = this.chosen; if (!c || this.disabled) return; this.run(c.value, (was) => c.told(was)); c.put({ q: Math.round(clamp(c.q * by, 0.1, 18) * 100) / 100 }); };
    wheel(box, (n) => wider(1.2 ** (n / 3)));
    pinch(box, { start: () => { if (!this.chosen || this.refuses()) return false; b = this.chosen; from = b.value; q = b.q; this.take(); }, move: (s) => { b.put({ q: Math.round(clamp(q / s.scale, 0.1, 18) * 100) / 100 }); readout.at({ x: s.x, y: s.y, touch: true }, this.say(b)); }, end: () => { readout.hide(); b.told(from); this.leave(); }, cancel: () => { readout.hide(); b.restore(from); this.leave(); } });
    this.$('.hs').addEventListener('focusin', (e) => { const on = this.bands[e.target.dataset.i]; if (on && !on.selected) this.choose(on, true); });
    box.addEventListener('keydown', (e) => {
      const on = this.bands[e.target.dataset?.i], n = e.shiftKey ? FINE : 1; if (!on || e.metaKey || e.ctrlKey || e.altKey) return;
      const x = { ArrowLeft: -n, ArrowRight: n }[e.key], y = { ArrowUp: n, ArrowDown: -n, PageUp: 10, PageDown: -10 }[e.key], w = { '[': 1 / 1.2, ']': 1.2 }[e.key], gone = e.key === 'Delete' || e.key === 'Backspace';
      if (!x && !y && !w && !gone) return;
      e.preventDefault(); e.stopPropagation(); if (this.refuses()) return;
      if (w || (y && !LEVELS.test(on.type))) wider(w ?? 1.2 ** y);
      else if (x || y) { this.run(on.value, (was) => on.told(was)); on.put(x ? { freq: clamp(three(on.freq * 2 ** (x / 12)), this.min, this.max) } : { gain: clamp(snapTo(on.gain + y / 2, 0.05), -this.range, this.range) }); }
      else on.emit('remove', { band: this.bands.indexOf(on), value: on.value });
    });
    const foot = this.$('.foot'); let was;
    foot.addEventListener('pointerdown', () => { was = this.chosen?.value; }, true);
    parts(foot, { grab: () => { was = this.chosen.value; }, input: (el) => el.name && this.chosen.put({ [el.name]: el.value }), change: (el, d) => { const c = this.chosen; if (!el.name) { was = c.value; c.put(el.localName === 'pro-select' ? { type: d.to } : { on: d.to }); } c.told(was); } });
  }
  // A band that was asked for here is the chosen one, and where the one with the focus went the next has it.
  met() {
    const all = this.bands, was = this._all ?? all, hs = [...this.$('.hs').children], at = hs.indexOf(this.shadowRoot.activeElement), fresh = this._asked && all.find((b) => !was.includes(b)), gone = at >= 0 && !all.includes(was[at]);
    this._all = all; this.draw(); if (fresh) this._asked = false;
    if (fresh || (gone && all.length)) this.choose(fresh || all[Math.min(at, all.length - 1)]);
  }
  choose(b, quiet) { for (const x of this.bands) x.selected = x === b; this.draw(); if (!quiet) this.$(`[data-i="${this.bands.indexOf(b)}"]`)?.focus(softly); const i = this.bands.indexOf(b); this.emit('choose', { value: i, values: [i] }); }
  say(b) { return [hz(b.freq), LEVELS.test(b.type) && say(b.gain, { step: 0.1, unit: 'dB', signed: true }), `Q ${b.q.toFixed(b.q < 10 ? 2 : 1)}`].filter(Boolean).join('   '); }

  // The sound itself, in dB for each slice up to half of its rate. `before` is the
  // same ahead of the equalizer.
  feed(data, { rate = this.rate, before = null } = {}) { this.sound = { data, rate, before }; this.off ??= onFrame(this, () => this.pic.redraw()); this.heard = performance.now(); }
  disconnectedCallback() { super.disconnectedCallback(); this.off?.(); this.off = null; }

  paint(ctx, { w, h, colour: plain, now }) {
    const colour = this.disabled ? greyed(plain) : plain, y = (db) => h / 2 - db / this.range / 2 * h, key = `${w} ${h}`;
    if (this._way?.key !== key) {
      const xs = Array.from({ length: Math.ceil(w / 2) + 1 }, (_, i) => i * 2), fs = xs.map((x) => this.f(x / w)), bands = this.bands, path = (list) => { const p = new Path2D(); response(list, fs, this.rate).forEach((db, i) => p.lineTo(xs[i], clamp(y(db), -4, h + 4))); return p; };
      const all = path(bands), fill = new Path2D(all), one = this.chosen && this.chosen.on ? path([this.chosen]) : null; fill.lineTo(w + 2, h / 2); fill.lineTo(0, h / 2);
      this._way = { key, all, fill, one };
    }
    ctx.lineWidth = 1; ctx.strokeStyle = colour('line'); ctx.beginPath();
    for (const f of RULES) if (f > this.min && f < this.max) { const x = Math.round(this.x(f) * w) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let db = -this.steps(1).top; db < this.range; db += this.steps(1).by) if (db) { ctx.moveTo(0, Math.round(y(db)) + 0.5); ctx.lineTo(w, Math.round(y(db)) + 0.5); }
    ctx.stroke();
    ctx.strokeStyle = colour('edge'); ctx.beginPath(); ctx.moveTo(0, Math.round(h / 2) + 0.5); ctx.lineTo(w, Math.round(h / 2) + 0.5); ctx.stroke();
    if (this.sound) this.spectrum(ctx, w, h, colour, now);
    const { all, fill, one } = this._way; ctx.lineJoin = 'round';
    ctx.fillStyle = ctx.strokeStyle = colour('accent'); ctx.globalAlpha = strengths.fill; ctx.fill(fill); ctx.globalAlpha = 1;
    if (one) { ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.stroke(one); ctx.globalAlpha = 1; }
    ctx.lineWidth = 2; ctx.stroke(all);
  }
  // It rises at once and falls 24 dB a second, so that a peak can be read.
  spectrum(ctx, w, h, colour, now) {
    const { data, rate, before } = this.sound, n = Math.ceil(w / 2), dt = Math.min(0.1, (now - (this._then ?? now)) / 1000), y = (db) => h - clamp((db + 90) / 90, 0, 1) * h; this._then = now;
    if (this._bins?.key !== `${n} ${data.length} ${rate}`) this._bins = { key: `${n} ${data.length} ${rate}`, at: Array.from({ length: n + 1 }, (_, i) => this.f(i / n) / (rate / 2) * (data.length - 1)), levels: new Float32Array(n + 1).fill(-120) };
    const { at, levels } = this._bins, fresh = now - this.heard < 200;
    const read = (d, i) => { const a = at[i], b = at[i + 1] ?? a; if (b - a < 1) { const k = Math.floor(a); return d[k] + ((d[k + 1] ?? d[k]) - d[k]) * (a - k); } let hi = -120; for (let k = Math.floor(a); k < b; k += 1) hi = Math.max(hi, d[k]); return hi; };
    ctx.beginPath(); ctx.moveTo(0, h); let loud = false;
    for (let i = 0; i <= n; i += 1) { levels[i] = Math.max(fresh ? read(data, i) : -120, levels[i] - 24 * dt); if (levels[i] > -90) loud = true; ctx.lineTo(i * 2, y(levels[i])); }
    ctx.lineTo(w, h); ctx.fillStyle = colour('note'); ctx.globalAlpha = strengths.fill + 0.06; ctx.fill();
    if (before) { ctx.beginPath(); for (let i = 0; i <= n; i += 1) ctx.lineTo(i * 2, y(read(before, i))); ctx.strokeStyle = colour('note'); ctx.lineWidth = 1; ctx.globalAlpha = 0.5; ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (!loud && !fresh) { this.off?.(); this.off = null; this.sound = null; }
  }
  // How many dB lie between two of its lines, and the highest of them: fewer where little is made louder.
  steps(times) { const by = (this.range < 4 ? 1 : this.range < 12 ? 3 : 6) * times; return { by, top: Math.floor((this.range - 0.1) / by) * by }; }
  // Numbers along the edges, as many as stand clear of each other. The first of each says its unit.
  marks() {
    const w = this.$('.box').clientWidth, h = this.$('.box').clientHeight, size = 26, out = []; let last = -1e3;
    if (!w) return;
    for (const f of RULES) { const x = this.x(f) * w; if (f <= this.min || f >= this.max || x - last < size || x > w - size - 24) continue; const first = !out.length, k = f < 1000 ? '' : 'k'; last = first ? x + 10 : x; out.push(`<span class="words num hz" data-css="left:${x}px">${k ? f / 1000 : f}${first ? ` ${k}Hz` : k}</span>`); }
    const { by, top } = this.steps(h / this.range / 2 * this.steps(1).by < units(this, 14) ? 2 : 1); for (let db = -top; db <= top; db += by) if (db * -1 < this.range - 12 * this.range / h * 2) out.push(`<span class="words num db" data-css="top:${50 - db / this.range * 50}%">${say(db, { step: 1, signed: true, unit: db === top ? 'dB' : '' })}</span>`);
    setHtml(this.$('.marks'), out.join(''));
  }

  draw() {
    const { bands } = this, hs = this.$('.hs'), c = this.chosen, foot = this.$('.foot');
    this.setAttribute('aria-label', named(this)); this._way = null;
    while (hs.children.length > bands.length) hs.lastChild.remove(); while (hs.children.length < bands.length) { const b = document.createElement('button'); b.setAttribute('role', 'slider'); b.setAttribute('aria-roledescription', 'two-way slider'); b.innerHTML = '<span></span>'; hs.append(b); }
    bands.forEach((b, i) => {
      const el = hs.children[i]; el.dataset.i = i; el.firstChild.textContent = i + 1; el.className = `${b === c ? 'at' : ''}${b.on ? '' : ' off'}`; const hue = b.color || i + 1; el.style.setProperty('--c', tint(hue)); el.style.setProperty('--on', inkFor(hue));
      // A cut stands on the line where it bends, the others at their own gain.
      const db = LEVELS.test(b.type) ? b.gain : clamp(response([{ ...b.value, on: true }], [b.freq], this.rate)[0], -this.range, this.range);
      for (const [side, at] of [['left', this.x(b.freq) * 100], ['top', 50 - db / this.range * 50]]) el.style[side] = `clamp(10 * var(--pro-u), ${at}%, 100% - 10 * var(--pro-u))`;
      for (const [a, v] of [['label', b.label || `Band ${i + 1}, ${TYPES[b.type]}`], ['valuenow', b.freq], ['valuemin', this.min], ['valuemax', this.max], ['valuetext', `${this.say(b).replace(/ {3}/g, ', ')}${b.on ? '' : ', off'}`]]) el.setAttribute(`aria-${a}`, v);
      this.standing(el);
    });
    foot.hidden = !this.fields || !bands.length;
    if (!foot.hidden) {
      const b = c ?? bands[0], [power, type, freq, gain, q] = foot.children, no = bands.indexOf(b) + 1; if (!c) b.selected = true;
      power.textContent = no; power.label = `Band ${no} on`; power.on = b.on; type.value = b.type; Object.assign(freq, { min: this.min, max: this.max }); Object.assign(gain, { min: -this.range, max: this.range, disabled: this.disabled || !LEVELS.test(b.type) });
      for (const f of [freq, gain, q]) if (!f.held) f.value = b[f.name]; for (const f of [power, type, freq, gain, q]) { if (f !== gain) f.disabled = this.disabled; f.why = this.disabled ? this.why : ''; }
    }
    this.marks(); this.pic.redraw();
  }
}
const RULES = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

// How loud it comes out for how loud it goes in.
export function transfer(x, { threshold, ratio, knee = 0, makeup = 0, kind = 'compress' }) {
  const over = x - threshold, k = kind === 'gate' ? 0 : knee / 2, // A gate is open or shut.
    s = kind === 'compress' ? 1 / ratio - 1 : kind === 'gate' ? 99 : ratio - 1, up = kind === 'compress' ? over : -over;
  const bend = up <= -k ? 0 : up < k ? (up + k) ** 2 / (4 * k) : up;
  return x + (kind === 'compress' ? s : -s) * bend + makeup;
}
const FLOOR = -60, NAMES = { threshold: 'Threshold', ratio: 'Ratio', less: 'Reduction' };
// Each number of it, and its unit.
const numberOf = ({ threshold, ratio, reduction }, k) => (k === 'ratio' ? [`${ratio >= 100 ? '∞' : ratio}:1`, ''] : k === 'less' ? write(-reduction, { digits: 1, unit: 'dB' }) : write(threshold, { step: threshold % 1 ? 0.1 : 1, unit: 'dB' }));
// What is taken off comes with every frame, so of a number and its unit only what is another one is written.
const writeIn = (el, k) => { const [n, unit] = el.$(`.${k}`).children, [now, of] = numberOf(el, k); for (const [part, text] of [[n, now], [unit, of && ` ${of}`]]) if (part.textContent !== text) part.textContent = text; };
export class ProDynamics extends ProElement {
  static says = 'How a compressor, a gate or an expander answers to the level that comes in.';
  static help = { mouse: [['Drag the bend along', 'Threshold'], ['Pull the end', 'Ratio'], ['⇧', 'Fine'], ['Double-click', 'Puts it back']], finger: [['Drag the bend along', 'Threshold'], ['Pull the end', 'Ratio'], ['Double-tap', 'Puts it back']] };
  static props = { label: 'Compressor', threshold: -18, ratio: 4, knee: 6, makeup: 0, kind: 'compress', level: null, reduction: 0, showHistory: false, disabled: false, why: '' };
  static css = sheet(`${pictureCss}
    :host { display: inline-grid; align-content: start; justify-content: start; grid-template-columns: var(--pro-dynamics-size, 120u) auto; gap: 2u 6u; vertical-align: top; }
    /* Its handles reach over what stands beside it. */
    .box { z-index: 1; aspect-ratio: 1; border-color: var(--pro-edge); overflow: visible; touch-action: pan-x pan-y; } .box:focus-within { touch-action: none; } :host([disabled]) .box { touch-action: pan-x pan-y; }
    svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; } path { fill: none; vector-effect: non-scaling-stroke; } .grid { stroke: var(--pro-line); } .even { stroke: var(--pro-edge); stroke-dasharray: 3 3; } .way { stroke: var(--pro-accent); stroke-width: 2; }
    .dot { position: absolute; width: 8u; height: 8u; margin: -4u; border-radius: 50%; background: var(--pro-text); box-shadow: 0 0 0 1px var(--pro-sunken); pointer-events: none; }
    .down { position: relative; width: 8u; background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-line); border-radius: 2px; overflow: hidden; } .down i { position: absolute; inset: 0; background: var(--pro-accent); transform-origin: 0 0; scale: 1 0; }
    /* A handle at the foot of the picture is clear of the words under it. */ .says { grid-column: 1 / -1; container-type: inline-size; margin-top: 5u; } .says.beside { grid-area: 1 / 3; width: 112u; margin: 0 0 0 6u; } .says p { display: flex; align-items: baseline; justify-content: space-between; gap: 6u; margin: 0; } :host([disabled]) .says, :host([disabled]) .unit { color: var(--pro-off); }
    /* Under a small picture there is room for the numbers alone. In a wide place all of it stands beside the picture. */
    @container (width < 10em) { .says > div { display: flex; flex-wrap: wrap; column-gap: 6u; } .says .label { display: none; } .says p:last-child { margin-left: auto; } }
    pro-trace { grid-column: 1 / -1; } :host([disabled]) .way { stroke: var(--pro-off); } :host([disabled]) .h::after { border-color: var(--pro-off); } :host([disabled]) .down i { background: var(--pro-off); } :host([disabled]) .dot { background: var(--pro-off); }
  `);
  get value() { const { threshold, ratio, knee, makeup } = this; return { threshold, ratio, knee, makeup }; }
  set value(v) { Object.assign(this, v); }
  restore(v) { this.value = v; this.emit('input', { value: this.value }); }
  // The far end of the line, which the ratio pulls: above the bend, or below it.
  get end() { return this.kind === 'compress' ? 0 : this.kind === 'expand' ? Math.max(FLOOR, this.threshold - Math.min(20, (60 + this.threshold) / this.ratio)) : null; }
  build() {
    this.shadowRoot.innerHTML = `<div class="box"><svg viewBox="-60 0 60 60" preserveAspectRatio="none"><path class="grid" d="${[12, 24, 36, 48].map((v) => `M-60 ${v}H0M${-v} 0V60`).join('')}"/><path class="even" d="M-60 60L0 0"/><path class="way"/></svg><i class="h" data-k="threshold" role="slider"></i><i class="h" data-k="ratio" role="slider"></i><i class="dot" hidden></i></div><div class="down"><i></i></div><div class="says number"><div>${Object.entries(NAMES).map(([k, name]) => `<p><span class="label">${name}</span><span class="${k}"><span class="n"></span><span class="unit"></span></span></p>`).join('')}</div></div>`;
    this._rest ??= this.value; this.setAttribute('role', 'group');
    const box = this.$('.box'); let from, k, at, along, lean;
    // Below the bend the line turns about it, and its end goes with the hand to the side as well as up and down.
    const slope = () => (this.threshold - at) / Math.max(0.3, this.threshold - along);
    this.during(() => sized(this, () => this.$('.says').classList.toggle('beside', this.clientWidth >= box.offsetWidth + units(this, 138))));
    const still = () => { readout.hide(); this.$('.h.held')?.classList.remove('held'); }, tells = (g) => readout.at(g, this.say(k), this.$(`[data-k=${k}]`).getBoundingClientRect().top);
    drag(box, {
      // From anywhere the nearest handle is taken, by a finger only where it is on one or one was chosen before.
      swipe: (g) => (!this.disabled && (this.shadowRoot.activeElement || g.path.some((n) => n.dataset?.k)) ? null : 'both'), taken: tells,
      start: (g) => {
        if (this.refuses()) return false;
        const far = (el) => { const r = el.getBoundingClientRect(); return Math.hypot(g.x0 - r.x - r.width / 2, g.y0 - r.y - r.height / 2); }, el = [...this.shadowRoot.querySelectorAll('.h:not([hidden])')].sort((a, b) => far(a) - far(b))[0];
        k = el.dataset.k; el.classList.add('held'); el.focus(softly); from = this.value; at = k === 'ratio' ? this.out(this.end, 0) : this.threshold; along = this.end; lean = k === 'ratio' && this.kind === 'expand' ? this.ratio / slope() : 1; this.take();
      },
      move: (g) => {
        const r = box.getBoundingClientRect(), up = -g.stepY / r.height * 60;
        if (k === 'threshold') { at = clamp(at + g.stepX / r.width * 60, FLOOR, 0); this.put('threshold', snapTo(at, g.fine ? 0.1 : 0.5)); }
        else if (this.kind === 'compress') { at = clamp(at + up, this.threshold, 0); this.put('ratio', clamp(-this.threshold / Math.max(0.01, at - this.threshold), 1, 100)); }
        else { at = clamp(at + up, FLOOR, this.threshold); along = clamp(along + g.stepX / r.width * 60, FLOOR, this.threshold); this.put('ratio', clamp(slope() * lean, 1, 100)); }
        tells(g);
      },
      end: () => { still(); this.told(from); this.leave(); }, cancel: () => { this.restore(from); still(); this.leave(); }, click: () => { still(); this.leave(); }, double: () => this.reset(k),
    });
    box.addEventListener('keydown', (e) => {
      const part = e.target.dataset.k, n = e.shiftKey ? FINE : 1, d = { ArrowLeft: -n, ArrowDown: -n, ArrowRight: n, ArrowUp: n, PageUp: 10, PageDown: -10 }[e.key];
      if (!part || e.metaKey || e.ctrlKey || e.altKey || !(d || e.key === 'Delete' || e.key === 'Backspace')) return;
      e.preventDefault(); e.stopPropagation(); if (this.refuses()) return;
      if (d) { this.run(this.value, (was) => this.told(was)); this.put(part, part === 'ratio' ? clamp(this.ratio + Math.sign(d) * Math.max(0.1, Math.abs(d) * (this.ratio < 4 ? 0.1 : 0.5)), 1, 100) : clamp(this.threshold + d, FLOOR, 0)); } else this.reset(part);
    });
  }
  out(x, makeup = this.makeup) { return transfer(x, { ...this.value, kind: this.kind, makeup, knee: Math.max(0.001, this.knee) }); }
  put(k, v) { v = Math.round(v * 10) / 10; if (v === this[k]) return; this[k] = v; this.emit('input', { value: this.value }); }
  told(from) { const to = this.value; if (Object.keys(to).some((k) => from[k] !== to[k])) this.emit('change', { from, to }); }
  reset(k) { const from = this.value; this.put(k, this._rest[k]); this.told(from); }
  say(k) { return `${NAMES[k]} ${numberOf(this, k).join(' ').trim()}`; }

  // The level and what is taken off it come with every frame.
  get level() { return this._p.level; }
  set level(v) { this._p.level = v = v === null || v === '' ? null : Number(v); if (!this._built) return; const d = this.$('.dot'); d.hidden = v === null || v < FLOOR; if (!d.hidden) { d.style.left = `${(clamp(v, FLOOR, 0) + 60) / 0.6}%`; d.style.top = `${clamp(-this.out(v), 0, 60) / 0.6}%`; } }
  get reduction() { return this._p.reduction; }
  set reduction(v) { this._p.reduction = v = Math.abs(Number(v) || 0); if (!this._built) return; this.$('.down i').style.scale = `1 ${clamp(v / 20, 0, 1)}`; writeIn(this, 'less'); this.$('pro-trace')?.push(-v); }
  draw() {
    const gate = this.kind === 'gate', xs = Array.from({ length: 121 }, (_, i) => FLOOR + i / 2), put = (el, x) => { el.style.left = `${(x + 60) / 0.6}%`; el.style.top = `${clamp(-this.out(x), 0, 60) / 0.6}%`; };
    this.setAttribute('aria-label', named(this));
    this.$('.way').setAttribute('d', xs.map((x, i) => `${i ? 'L' : 'M'}${x} ${clamp(-this.out(x), -5, 65).toFixed(2)}`).join(''));
    const [t, r] = this.shadowRoot.querySelectorAll('.h'); put(t, this.threshold); t.style.top = `${clamp(-this.threshold - this.makeup, 0, 60) / 0.6}%`; r.hidden = gate; if (!gate) put(r, this.end);
    for (const el of [t, r]) { const { k } = el.dataset; this.standing(el); for (const [a, v] of [['label', NAMES[k]], ['valuenow', this[k]], ['valuemin', k === 'ratio' ? 1 : FLOOR], ['valuemax', k === 'ratio' ? 100 : 0], ['valuetext', this.say(k)]]) el.setAttribute(`aria-${a}`, v); }
    writeIn(this, 'threshold'); writeIn(this, 'ratio'); this.$('.ratio').parentNode.hidden = gate;
    this.level = this.level; this.reduction = this.reduction;
    if (this.showHistory !== Boolean(this.$('pro-trace'))) if (this.showHistory) { const el = document.createElement('pro-trace'); Object.assign(el, { label: 'Reduction', min: -20, max: 0, step: 0.1, unit: 'dB', seconds: 4, height: 40, lines: '-6 -12' }); this.shadowRoot.append(el); } else this.$('pro-trace').remove();
  }
}
ProBand.define('pro-band'); ProEq.define('pro-eq'); ProDynamics.define('pro-dynamics');
