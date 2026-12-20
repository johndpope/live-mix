// A level that is only read. The app sets it as often as it likes; what moves is
// two transforms a bar, so a whole mixer of them costs next to nothing.
import { ProElement, sheet, named, setHtml, describe } from '../core/element.js';
import { icon } from '../core/icons.js';
import { onFrame } from '../core/clock.js';
import { tell } from '../core/text.js';
import { clamp, toPosition } from '../core/value.js';
import { mirror } from './helpers.js';
import { readout } from '../core/readout.js';

const LEVELS = ['level', 'rms', 'right', 'rightRms', 'reduction', 'loudness', 'integrated', 'truePeak'];
const REST = 300, HELD = 400; // Milliseconds before a pointer, or a finger, reads a bar.
const db = (v, places = 1) => (v === -Infinity ? '−∞' : v.toFixed(places).replace(/^-(?=0(\.0*)?$)/, '').replace('-', '−'));
const signed = (v) => `${Number(v.toFixed(1)) > 0 ? '+' : ''}${db(v)}`;

export class ProMeter extends ProElement {
  static says = 'How loud it is now, with the highest it was. The light at its end stays lit once it went over.';
  static tells = true;
  static help = { mouse: [['Rest on a bar', 'Its name and its value'], ['Click', 'Clears the peak and the over light'], ['⌥ click', 'Clears every meter']], finger: [['Hold a bar', 'Its name and its value'], ['Tap', 'Clears the peak and the over light']] };
  static props = {
    label: 'Level', level: -Infinity, rms: null, right: null, rightRms: null, min: -60, max: 6, warn: -12, hot: -3, taper: 'db', unit: 'dB', marks: '', look: 'smooth', hold: 2000, fall: 24,
    readout: false, from: 'bottom', reduction: null, target: -14, loudness: null, integrated: null, truePeak: null, thin: false, flat: false, size: 8, rest: '',
  };
  static css = sheet(`
    :host { display: inline-flex; vertical-align: top; height: var(--pro-fader); --good: var(--pro-good); --warn: var(--pro-warm, var(--pro-warn)); --hot: var(--pro-hot, var(--pro-danger)); } :host([data-pro-unit=LUFS]) { --good: var(--pro-loudness, var(--pro-good)); }
    .m { position: relative; display: grid; grid-template: minmax(0, 1fr) / auto auto; height: 100%; border-radius: var(--pro-radius); } .m[tabindex="0"] { cursor: default; }
    .m::before { content: ""; position: absolute; inset: 0 50%; margin: 0 calc(var(--pro-grip) / -2); } .thin.m::before { display: none; }
    .bars { position: relative; display: flex; justify-self: center; gap: 2u; padding: 8u 0; } .bar { position: relative; width: calc(var(--size) * var(--pro-u)); border-radius: 2px; overflow: hidden; background: var(--pro-sunken); }
    .bar::after { content: ""; position: absolute; inset: 0; border-radius: 2px; box-shadow: inset 0 0 0 1px var(--pro-line); }
    .fill, .off, .soft, .peak, .mean { position: absolute; inset: 0; } .mean { inset: 1px; background: var(--pro-average, transparent); transform-origin: bottom; } .off, .soft { left: -1px; right: -1px; transform-origin: top; background: var(--pro-sunken); } .soft { opacity: .55; }
    /* A little inside the bar, so that its colours do not show along an empty one's edge. */
    .fill { inset: 1px; background: linear-gradient(to top, var(--good) 0 var(--w), var(--warn) var(--w) var(--h), var(--hot) var(--h)); } .true { width: calc(max(3, var(--size) / 2) * var(--pro-u)); --good: var(--pro-true-peak, var(--pro-note)); --warn: var(--good); --h: var(--t); }
    /* It broke up a moment ago: striped, whatever its level is. */
    .broke .bar::after { background: repeating-linear-gradient(-45deg, var(--pro-danger) 0 3px, var(--pro-sunken) 3px 5px); box-shadow: inset 0 0 0 1px var(--pro-danger); }
    .segments .fill::after { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(to top, transparent 0 2px, var(--pro-sunken) 2px 3px); }
    .peak::before { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--pro-text); }
    .over { position: absolute; top: 0; left: 0; right: 0; height: 6u; border-radius: 2px; background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-edge); } .over.lit { background: var(--hot); box-shadow: none; }
    .marks { position: relative; margin: 8u 0 8u 6u; width: 24u; } .marks span { position: absolute; left: 4u; bottom: var(--p); transform: translateY(50%); font: var(--pro-hint-size)/1 var(--pro-figures); color: var(--pro-muted); } .marks span::before { content: ""; position: absolute; right: calc(100% + 4u); top: 50%; width: 4u; border-top: 1px solid var(--pro-edge); } .marks .zero { color: var(--pro-text); }
    .line { position: absolute; left: -3u; right: -3u; bottom: var(--p); border-top: 1px solid var(--pro-text); } .line.whole { border-top: 2px solid var(--pro-accent); }
    /* It stands under the middle of the bars, with room for the longest number that it can say, as −60.0, and for a small line as TP −60.0. Where a scale is beside the bars it takes only what it needs at its other side, so that the meter starts where its number does. */
    .m { --read: calc(3 * var(--pro-number-size)); } :host([data-pro-unit=LUFS]) .m { --read: max(3 * var(--pro-number-size), 4.6 * var(--pro-hint-size)); }
    .read { grid-column: 1; display: grid; justify-items: center; justify-content: center; min-width: var(--read); height: var(--pro-small); align-content: center; }
    .m:not(.flat):has(.marks:not([hidden]) ~ .read:not([hidden])) { padding-left: max(0px, (var(--read) - var(--bars) * var(--pro-u)) / 2); } .m:not(.flat) .marks:not([hidden]) ~ .read { min-width: 0; width: 0; justify-self: center; }
    .read small { font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); } .read .warn { color: var(--warn); } .read .hot { color: var(--hot); font-weight: 600; }
    :host(:is([readout], [data-pro-unit=LUFS])) { height: calc(var(--pro-fader) + var(--pro-small)); } :host(:is([readout], [data-pro-unit=LUFS])) .m { grid-template-rows: minmax(0, 1fr) auto; } :host([data-pro-unit=LUFS]) { height: calc(var(--pro-fader) + var(--pro-small) + 12u); } :host([data-pro-unit=LUFS]) .read { height: calc(var(--pro-small) + 12u); }
    .top .off { transform-origin: bottom; } .top.m .fill { background: var(--pro-accent); } .top .peak::before { bottom: auto; top: 0; } .top .marks span { bottom: auto; top: var(--p); transform: translateY(-50%); }
    .thin .bars { padding: 0; } .thin .bar { width: 3u; border-radius: 0; overflow: visible; clip-path: inset(0 round 2px); mask: linear-gradient(#000 0 0); } .thin .fill { inset: 0; } .thin :is(.off, .soft) { inset: -1px -2px 0; } .thin .bar::after { box-shadow: none; }
    .none { display: flex; align-items: center; gap: var(--pro-gap); color: var(--pro-muted); font-size: var(--pro-label-size); white-space: nowrap; } .m:not(.flat) .none { writing-mode: vertical-rl; height: 100%; justify-content: center; }
    :host([flat]) { display: flex; height: auto; min-height: 8u; } .m.flat { flex: 1; grid-template: auto / minmax(0, 1fr) auto; align-items: center; column-gap: var(--pro-space); height: auto; } .m.flat::before { inset: 50% 0; margin: calc(var(--pro-grip) / -2) 0; }
    .flat .bars { flex-direction: column; justify-self: stretch; padding: 0; } .flat.lamp .bars { padding-right: 10u; } .flat .bar { width: auto; height: calc(var(--size) * var(--pro-u)); } .thin.flat .bar { height: 3u; } .thin.flat :is(.off, .soft) { inset: -2px -1px -2px 0; } .flat .over { left: auto; top: 0; bottom: 0; width: 8u; height: auto; }
    .flat .fill { background: linear-gradient(to right, var(--good) 0 var(--w), var(--warn) var(--w) var(--h), var(--hot) var(--h)); } .flat .true { height: calc(max(3, var(--size) / 2) * var(--pro-u)); } .flat .off, .flat .soft { inset: -1px 0; transform-origin: right; } .flat .mean { transform-origin: left; } .flat .peak::before { left: 0; right: auto; top: 0; bottom: 0; width: 2px; height: auto; } .segments.flat .fill::after { background: repeating-linear-gradient(to right, transparent 0 2px, var(--pro-sunken) 2px 3px); }
    .flat .read { grid-column: 2; grid-row: 1; min-width: 40u; height: auto; justify-content: end; justify-items: end; } .flat .marks { grid-row: 2; grid-column: 1; margin: 2u 0 0; width: auto; height: 12u; } .flat.lamp .marks { margin-right: 10u; } .flat .marks:has(~ .read:not([hidden])) { margin-top: calc(2u - max(0px, (var(--pro-leading) - var(--bars) * var(--pro-u)) / 2)); } :host([data-pro-unit=LUFS]) .flat:has(.marks:not([hidden])) .read { grid-row: 1 / 3; } :host([data-pro-unit=LUFS]) .flat .marks { margin-top: 4u; } .flat .marks span { left: var(--p); bottom: auto; top: 0; transform: translateX(-50%); } .flat .marks span:is(.first, .last) { transform: none; } .flat .marks .last { left: auto; right: 0; } .flat .marks span::before { display: none; } .flat .line { left: var(--p); right: auto; top: -3u; bottom: -3u; border-top: 0; border-left: 1px solid var(--pro-text); } .flat .line.whole { border-left: 2px solid var(--pro-accent); }
  `);

  build() {
    const bar = '<div class="bar"><div class="fill"></div><div class="mean"></div><div class="soft"></div><div class="off"></div><div class="peak"></div></div>';
    this.shadowRoot.innerHTML = `<div class="m" role="meter"><div class="bars">${bar}${bar}${bar.replace('bar', 'bar true')}<i class="line target" hidden></i><i class="line whole" hidden></i><div class="over"></div></div><div class="marks" hidden></div><div class="read number" hidden></div><div class="none" hidden></div></div>`;
    const m = this.$('.m'), press = (all) => { if (all) for (const x of (this.closest('pro-mixer') ?? this.getRootNode()).querySelectorAll('pro-meter')) x.clear(); else this.clear(); };
    this.bars = [...this.shadowRoot.querySelectorAll('.bar')].map((el) => ({ el, off: el.querySelector('.off').style, soft: el.querySelector('.soft').style, mean: el.querySelector('.mean').style, peak: el.querySelector('.peak').style, now: -Infinity, top: -Infinity, topAt: 0, was: '' }));
    for (const b of this.bars) b.peak.visibility = 'hidden'; // Until something was heard.
    m.addEventListener('click', (e) => { if (this._held) this._held = false; else if (!this.thin) press(e.altKey); });
    this.points(m);
    m.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.repeat || m.tabIndex < 0) return; e.preventDefault(); e.stopPropagation(); press(e.altKey); });
    this.highest = -Infinity;
    new ResizeObserver(() => this.marks && this.scale()).observe(this);
  }
  connectedCallback() { super.connectedCallback(); this.wake(); }
  disconnectedCallback() { super.disconnectedCallback(); this._off?.(); this._off = null; }
  // A new level moves the bar and draws nothing else anew.
  keepsAside(prop, v) { if (!LEVELS.includes(prop)) return false; this.set({ [prop]: v }); return true; }
  set(levels) {
    for (const [k, v] of Object.entries(levels)) if (LEVELS.includes(k)) { if ((v === null) !== (this._p[k] === null)) this.touch(); this._p[k] = v; }
    this.heard();
  }
  // Something broke up for a moment, too short to be seen: striped for long enough, and said once.
  fault(ms = 3000, what = 'broke up') {
    if (!this._fault) tell(`${this.label} ${what}`);
    clearTimeout(this._fault); this._fault = setTimeout(() => { this._fault = 0; this.touch(); }, ms); this.touch();
  }
  // The bar that a pointer rests on, or that a finger is held on, says its name and its value.
  points(m) {
    let timer = 0;
    const hide = () => { clearTimeout(timer); if (this._at) readout.hide(); this._at = null; }, show = (e) => { this._at = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }; this.says(); };
    m.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; if (e.buttons) { hide(); return; } if (this._at) { show(e); return; } clearTimeout(timer); timer = setTimeout(() => show(e), REST); });
    m.addEventListener('pointerdown', (e) => { hide(); this._held = false; if (e.pointerType === 'touch') timer = setTimeout(() => { this._held = true; show(e); }, HELD); });
    for (const t of ['pointerleave', 'pointerup', 'pointercancel']) m.addEventListener(t, hide);
  }
  says() {
    const { flat, unit } = this, at = this._at, far = ({ el }) => { const r = el.getBoundingClientRect(); return Math.abs(flat ? r.y + r.height / 2 - at.y : r.x + r.width / 2 - at.x); };
    if (!at) return;
    const near = this.heights.map(([, mean, i = 0]) => ({ mean, i, d: far(this.bars[i]) })).sort((a, b) => a.d - b.d)[0], { now } = this.bars[near.i], side = this.right === null || near.i > 1 ? '' : near.i ? 'Right, ' : 'Left, ';
    const text = this.from === 'top' ? `Reduction ${db(-now)} dB` : unit === '%' ? this.percent(now) : near.i > 1 ? `True peak ${db(now)} dB` : unit === 'LUFS' ? `Loudness ${db(now)} LUFS` : `${side}${side ? 'peak' : 'Peak'} ${db(now)}${near.mean === null ? '' : `, RMS ${db(near.mean)}`} dB`;
    // Beside one that stands, since over the pointer it would hide the top of the bar it reads.
    const m = this.$('.m').getBoundingClientRect(); readout.at(at, text, Infinity, null, flat ? null : (w, h) => [m.right + 8 + w < innerWidth ? m.right + 8 : m.left - 8 - w, at.y - h / 2]);
  }
  clear() {
    const was = this.lit || this.highest > -Infinity;
    this.lit = false; this.highest = -Infinity;
    for (const b of this.bars ?? []) b.top = -Infinity;
    if (!this._built) return;
    this.marking(); this.wake();
    if (was) this.emit('clear');
  }

  // A gauge in percent, a scale in LUFS and gain that is taken away each have a
  // range of their own, where the app gives none. Beside a fader it is the fader's.
  get range() {
    const f = this.slot === 'meter' ? this.closest('pro-fader')?.heard : null, { props } = ProMeter, own = (k, v) => (this[k] === props[k] ? v : this[k]);
    if (this.from === 'top') return { min: 0, max: -own('min', -20), taper: 'linear' };
    if (this.unit === '%') return { min: own('min', 0), max: own('max', 100), warn: own('warn', 75), hot: own('hot', 90), taper: 'linear' };
    if (this.unit === 'LUFS') return { min: own('min', -36), max: own('max', 0), warn: this.target + 1, hot: this.target + 5, taper: 'linear' };
    return { min: f?.min ?? this.min, max: f?.max ?? this.max, warn: this.warn, hot: this.hot, taper: f?.taper ?? this.taper };
  }
  at(v) { return toPosition(v, this._range); }
  // Without a level a gauge is at its least.
  percent(v) { return `${Math.round(Math.max(v, this._range.min))}%`; }
  // What each bar shows: a peak, and an average where there is one.
  get heights() {
    if (this.from === 'top') return [[Math.abs(this.reduction ?? 0), null]];
    const real = this.truePeak === null || this.unit === '%' ? [] : [[this.truePeak, null, 2]];
    if (this.unit === 'LUFS') return [[this.loudness ?? -Infinity, null, 0], ...real];
    return [[this.level, this.rms, 0], ...(this.right === null ? [] : [[this.right, this.rightRms, 1]]), ...real];
  }
  // What it says in words: of two channels the louder.
  get loudest() { return this.unit === 'dB' && this.from !== 'top' ? Math.max(this.level, this.right ?? -Infinity) : this.heights[0][0]; }
  heard() {
    if (!this._built) return;
    const top = this.unit === 'LUFS' && this.truePeak !== null ? this.truePeak : Math.max(this.level, this.right ?? -Infinity);
    if (this.from !== 'top' && this.unit !== '%') {
      if (top > this.highest) this.highest = top;
      if (top >= 0 && !this.lit) { this.lit = true; this.emit('over', { value: top }); this.marking(); }
    }
    this.wake();
  }
  wake() { if (!this._off && this.isConnected && this._built) { this._off = onFrame(this, (now, dt) => this.tick(now, dt)); } }
  // Up at once, down at an even pace. The peak waits, and is timed here, since a
  // level that does not change tells nothing. When all is still, so is this.
  tick(now, dt) {
    const { min, max } = this._range, falls = this.unit === '%' ? Infinity : this.fall * dt / 1000;
    let busy = false;
    this.heights.forEach(([peak, mean, i = 0]) => {
      const b = this.bars[i], to = clamp(peak, min, max);
      b.now = Math.max(to, b.now - falls);
      if (b.now >= b.top) { b.top = b.now; b.topAt = now; } else if (now - b.topAt > this.hold) b.top = Math.max(b.now, b.top - falls);
      const at = this.at(b.now), solid = mean === null ? at : Math.min(this.at(clamp(mean, min, max)), at), top = this.at(b.top), key = `${at.toFixed(3)} ${solid.toFixed(3)} ${top.toFixed(3)}`;
      if (key !== b.was) {
        const s = this.flat ? 'scaleX' : 'scaleY', way = this.from === 'top' || this.flat ? 1 : -1;
        b.was = key; b.off.transform = `${s}(${1 - at})`; b.soft.transform = `${s}(${1 - solid})`; b.mean.transform = `${s}(${mean === null ? 0 : solid})`;
        b.peak.transform = `translate${this.flat ? 'X' : 'Y'}(calc(${way * top * 100}% - ${way * top * 2}px))`; b.peak.visibility = top > 0.002 ? '' : 'hidden';
      }
      if (b.now > to || b.top > b.now) busy = true;
    });
    if (now - (this._toldAt ?? -1e3) > 500) { this._toldAt = now; this.telling(); } else if (this._told !== this.loudest) busy = true;
    if (!busy) { this._off?.(); this._off = null; }
  }
  // Told twice a second at the most, in words: nobody hears a number that fast.
  telling() {
    const m = this.$('.m'), v = this._told = this.loudest, { min, max, warn, hot } = this._range;
    m.setAttribute('aria-valuenow', Math.round(clamp(v, min, max)));
    m.setAttribute('aria-valuetext', this.from === 'top' ? `turned down by ${db(v)} dB` : this.unit === '%' ? `${v >= hot ? 'nearly full, ' : v >= warn ? 'high, ' : ''}${this.percent(v)}`
      : v <= min ? 'silent' : this.unit === 'LUFS' ? `${db(v)} LUFS${v > this.target + 1 ? ', louder than asked' : ''}`
        : `${v >= 0 ? 'over' : v >= hot ? 'loud' : v >= warn ? 'high' : v >= -30 ? 'good' : 'quiet'}, ${db(v, 0)} dB`);
    const none = Boolean(this.rest) && v <= min, marks = this.$('.marks'), was = marks.hidden;
    this.$('.none').hidden = !none; this.$('.bars').hidden = none; marks.hidden = none || !this.marks; if (was && !marks.hidden) this.scale();
    this.reading(); this.says();
  }
  reading() {
    const read = this.$('.read');
    if (this.thin || !(this.readout || this.unit === 'LUFS')) { read.hidden = true; return; }
    const [v] = this.heights[0], of = this.from === 'top' ? -v : this.unit === '%' ? v : this.highest;
    const html = this.unit === 'LUFS' ? `<span>${this.integrated === null ? '−∞' : db(this.integrated)}</span><small class="${this.highest >= -1 ? 'hot' : ''}">TP ${signed(this.highest)}</small>`
      : this.unit === '%' ? `<span>${this.percent(v)}</span>` : `<span class="${this.from === 'top' ? '' : of >= 0 ? 'hot' : of >= this._range.warn ? 'warn' : ''}">${signed(of)}</span>`;
    if (html !== this._read) { read.innerHTML = html; this._read = html; }
    read.hidden = false;
  }
  marking() {
    this.$('.over').classList.toggle('lit', Boolean(this.lit));
    const m = this.$('.m'), clears = this.lit || (this.readout && this.highest > -Infinity);
    // One stop for Tab, and only while there is something to clear.
    if (clears || !m.matches(':focus')) m.tabIndex = clears && !this.thin ? 0 : -1;
    describe(m, clears && 'Enter clears the peak');
    this.reading();
  }
  // As many numbers of the scale as have room, the 0 before any other, and then the ends. Those at the ends of one that lies stay within it.
  scale() {
    const box = this.$('.marks'), all = this.marks.split(/\s+/).filter(Boolean).map(Number).map((v) => ({ v, p: this.at(this.from === 'top' ? -v : v) })), whole = this.flat ? box.clientWidth : box.clientHeight, first = ({ v, p }) => (v === 0 ? 2 : p <= 0 || p >= 1 ? 1 : 0), kept = [];
    setHtml(box, all.map(({ v, p }) => `<span class="${v === 0 ? 'zero ' : ''}${p <= 0 ? 'first' : p >= 1 ? 'last' : ''}" data-css="--p:${(p * 100).toFixed(2)}%">${v > 0 && this.unit === 'dB' ? '+' : ''}${String(v).replace('-', '−')}</span>`).join(''));
    all.forEach((m, i) => { m.el = box.children[i]; const n = this.flat ? m.el.offsetWidth : m.el.offsetHeight, from = !this.flat || (m.p > 0 && m.p < 1) ? m.p * whole - n / 2 : m.p * (whole - n); m.from = from; m.to = from + n; });
    const apart = this.flat ? 6 : 3;
    for (const m of [...all].sort((a, b) => first(b) - first(a))) if (kept.every((k) => m.from >= k.to + apart || m.to + apart <= k.from)) kept.push(m); else m.el.remove();
  }
  draw() {
    mirror(this, 'unit');
    const m = this.$('.m'), r = this._range = this.range, percent = (v) => `${(this.at(v) * 100).toFixed(2)}%`;
    m.className = `m ${this.look}${this.flat ? ' flat' : ''}${this.thin ? ' thin' : ''}${this.from === 'top' ? ' top' : ''}${this._fault ? ' broke' : ''}`;
    for (const [k, v] of [['--size', this.size], ['--w', r.warn === undefined ? 0 : percent(r.warn)], ['--h', r.hot === undefined ? 0 : percent(r.hot)], ['--t', percent(-1)]]) m.style.setProperty(k, v);
    this.bars[1].el.hidden = this.right === null || this.unit === 'LUFS' || this.from === 'top'; this.bars[2].el.hidden = this.heights.at(-1)[2] !== 2;
    m.style.setProperty('--bars', this.bars.reduce((w, b, i) => (b.el.hidden ? w : w + (i ? 2 : 0) + (i > 1 ? Math.max(3, this.size / 2) : this.size)), 0));
    this.shadowRoot.querySelectorAll('.soft').forEach((x) => { x.hidden = this.rms === null && this.rightRms === null; });
    this.shadowRoot.querySelectorAll('.peak').forEach((x) => { x.hidden = this.unit !== 'dB' || this.thin; });
    m.classList.toggle('lamp', !(this.$('.over').hidden = this.thin || this.unit === '%' || this.from === 'top'));
    const goal = this.$('.target'), whole = this.$('.whole');
    goal.hidden = this.unit !== 'LUFS'; whole.hidden = this.unit !== 'LUFS' || this.integrated === null;
    const place = (p) => (this.flat ? `calc((100% - 10 * var(--pro-u)) * ${p})` : `calc(8 * var(--pro-u) + (100% - 16 * var(--pro-u)) * ${p})`);
    if (this.unit === 'LUFS') { goal.style.setProperty('--p', place(this.at(this.target))); if (this.integrated !== null) whole.style.setProperty('--p', place(this.at(this.integrated))); }
    this.$('.none').innerHTML = this.rest ? `${icon('info')}<span></span>` : ''; if (this.rest) this.$('.none span').textContent = this.rest;
    m.setAttribute('aria-label', named(this)); m.setAttribute('aria-valuemin', r.min); m.setAttribute('aria-valuemax', r.max);
    for (const b of this.bars) b.was = '';
    this.$('.marks').hidden = !this.marks; if (this.marks) this.scale();
    this.heard(); this.telling(); this.marking();
  }
}
ProMeter.define('pro-meter');
