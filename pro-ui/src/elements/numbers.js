// The controls that hold a number: a knob, a fader, a slider, a field, a pad.
import { ProElement, ValueElement, sheet, typed, typedCss, typedHtml, drawTyped, signFor, pad as padFor, esc, named, setHtml, describe, inState } from '../core/element.js';
import { isSaid, passOn } from '../core/aria.js';
import { drag, pinch, valueKeys, FINE, MAC } from '../core/gesture.js';
import { clamp, snapTo, part, offset, toPosition, fromPosition, say, write, read, fixed, broad } from '../core/value.js';
import { float, aim } from '../core/float.js';
import { roving } from '../core/roving.js';
import { canvas } from '../core/canvas.js';
import { calm } from '../core/clock.js';
import { icon, registerIcons } from '../core/icons.js';
import { softly, takesSpace } from '../core/press.js';
import { readout } from '../core/readout.js';
import { down } from '../core/tint.js';
import { signOf, sends } from './lines.js';
import { stateMark, stateWord } from './state.js';

const TRAVEL = 200; // Pixels from one end of a knob to the other.
const TWICE = 400; // Milliseconds a click waits for a second one.
// Pixels for one step of a number that is dragged: a short range takes some 200 in all, a long one 2 a step.
const paceOf = (step, min, max) => clamp(TRAVEL * step / (max - min), 2, 8);
const NEAR = 6; // Pixels within which a stop takes hold.
const words = (text) => text.split(',').map((s) => s.trim());
const FREE = MAC ? '⌘' : 'Ctrl';
// What is the same in all of them, for `pro-hints`.
const byMouse = [['⇧', 'Ten times finer'], ['Double-click', 'Back to the default'], ['Click the number', 'Type one'], ['Esc', 'Puts it back']];
const byFinger = [['Second finger', 'Ten times finer'], ['Double-tap', 'Back to the default'], ['Tap the number', 'Type one']];

// What else moves a value. Each has a shape of its own, and says so in words. What is a state is drawn from the one table of them.
const movers = {
  automated: [stateWord('automated')],
  overridden: ['Moved by hand, automation waits', '<circle cx="4" cy="4" r="2.2"/>'],
  modulated: ['Modulated', '<path d="M.8 4c1-3.4 2.200-3.4 3.200 0s2.200 3.400 3.200 0"/>'],
  mapped: ['Mapped', '<path d="M4 1.300L6.700 4 4 6.700 1.300 4z"/>'],
};
const moving = (host) => { const all = host.state.split(/\s+/).filter((s) => movers[s]); return all.includes('overridden') ? all.filter((s) => s !== 'automated') : all; };
// What moves by itself has the colour of automation in its value, so that it does not look like one that a hand
// has set. Under a hand, and while the automation waits after it, it is as any other.
const isDriven = (host) => !host.disabled && !host.mixed && /\b(automated|modulated)\b/.test(host.state) && !/\boverridden\b/.test(host.state);
const drawState = (host) => { const html = moving(host).slice(0, 2).map((s) => (movers[s][1] ? `<svg viewBox="0 0 8 8">${movers[s][1]}</svg>` : stateMark(s))).join(''), box = host.$('.state'); if (host._state !== html) box.innerHTML = host._state = html; inState(host, 'driven', isDriven(host)); };
const stateCss = ':host { --mover: var(--pro-accent); } :host(:state(driven):not([held])) { --mover: var(--pro-automation); } :host(:state(driven):not([held])) .typed .n { color: var(--pro-automation); } .state { flex: none; display: inline-flex; align-items: center; gap: 1u; color: var(--pro-automation); } .state:empty { display: none; } .state svg { width: 8u; height: 8u; fill: none; stroke: currentColor; stroke-width: 1.3; } :host([disabled]) .state { color: var(--pro-off); }';
// Why it is off, what moves it and where its value comes from, for a screen reader and for its tip.
const notes = (host) => [host.disabled && host.why, ...moving(host).map((s) => movers[s][0]), host.lent && host.inherited].filter(Boolean).join('. ');
// The tip of a control says what its face cannot: the whole of a name that is cut or
// not drawn, and those notes. It is asked for as the pointer or the focus comes.
function tipped(host, name, ...parts) {
  const set = () => {
    const el = host.$(name), more = notes(host), cut = !el.clientWidth || el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight + 2 || el.textContent !== host.label;
    for (const p of [name, ...parts]) { const it = host.$(p); if (it && host.label && (more || cut)) it.dataset.proTip = `${host.label}|${more}`; else delete it?.dataset.proTip; }
  };
  for (const type of ['pointerover', 'pointerdown', 'focusin']) host.addEventListener(type, set);
}

// Why it is off stands where its number does, in two lines at most, and moves nothing. The number stays where what
// it stands in says it for all of them, where the one before it says the same, and where not half of it could be read.
const whyCss = '.typed.off :is(.n, .unit) { visibility: hidden; } .why { position: absolute; top: 50%; left: 50%; translate: -50% -50%; width: max-content; margin-top: .5px; font: var(--pro-hint-size)/1.1 var(--pro-font); color: var(--pro-muted); text-align: center; text-wrap: balance; white-space: normal; pointer-events: auto; cursor: default; } .why.last { left: auto; right: 4u; translate: 0 -50%; text-align: right; }';
const isOff = (el) => el?.disabled && el.why;
const saysWhy = (host) => {
  if (!isOff(host) || host.compact || host.hideValue || host.hidesWhy || host.hasAttribute('data-slim')) return false;
  const before = host.previousElementSibling; // A strip lets its fader say it, with all of its width.
  return Boolean(host._wide) || !(host.getRootNode().host?.localName.startsWith('pro-') || host.closest('pro-device')?.stopped || (isOff(before) && before.why === host.why));
};
// Its column, or with as much of the space at each side of it, where what is beside it says nothing of its own.
function column(host) {
  const box = (el) => el.getBoundingClientRect(), at = box(host), w = host.offsetWidth, { parentElement: all, previousElementSibling: a, nextElementSibling: b } = host;
  const space = (by, far) => { const r = by && box(by); return r && r.bottom > at.top && r.top < at.bottom ? !isOff(by) && far(r) : all ? far(box(all), true) - 8 : 0; };
  const free = Math.min(space(a, (r, whole) => at.left - (whole ? r.left : r.right)), space(b, (r, whole) => (whole ? r.right : r.left) - at.right));
  return [w, w + 2 * clamp(free, 0, w / 5)];
}
// `rooms` are the widths it may have, from the one it has at best. In the last of them it is cut after a whole word.
function because(host, last = host.flat, rooms = () => (last ? [host.$('.typed').clientWidth] : host._wide?.() ?? column(host))) {
  const box = host.$('.typed'), { why } = host; let el = host.$('.why');
  // Where a line beside it says the same, no more than the number goes.
  const told = Boolean(isOff(host) && host._told);
  if (told || !saysWhy(host)) { if (el || told !== box.classList.contains('off')) { el?.remove(); box.classList.toggle('off', told); } return null; }
  if (!el) { el = document.createElement('span'); box.append(el); }
  el.className = last ? 'why last' : 'why'; el.textContent = why;
  const high = 2.5 * parseFloat(getComputedStyle(el).lineHeight), fits = () => el.scrollWidth <= el.clientWidth + 1 && el.offsetHeight < high, words_ = why.split(/\s+/);
  for (const w of rooms(el)) { el.style.maxWidth = `${w}px`; if (fits()) break; }
  while (!fits() && words_.length > 1) { words_.pop(); el.textContent = `${words_.join(' ').replace(/[\s,;:.]+$/, '')}…`; }
  const { textContent: text } = el, is = fits() && 2 * text.length > why.length;
  if (text !== why && !host.label) el.title = why; else el.removeAttribute('title'); // With a name its tip has both.
  box.classList.toggle('off', is); if (is) return el;
  el.remove(); return null;
}

// What a knob, a fader and a slider share.
class Turned extends ValueElement {
  static focuses = true;
  connectedCallback() { super.connectedCallback(); (this._size ??= new ResizeObserver(() => this.fit?.())).observe(this); }
  disconnectedCallback() { this._size.disconnect(); super.disconnectedCallback(); }
  get zero() { return this.origin ?? (this.min < 0 && this.max > 0 ? 0 : this.min); }
  // Where a hand takes it, from 0 to 1. With `comes` it comes to the pointer first.
  // An app that sets it has not answered yet, so it goes on from what was asked for.
  takeAt(p, comes) { if (!comes) return this.position; this.toPosition(p); return toPosition(this._asked ?? this.value, this); }
  goFrom(p0, d, how) { this.toPosition(p0 + d, how); }
}

// What runs along a line follows the pointer one to one. With a mouse it may come to
// a press beside it; a finger takes it where it stands, and a tap calls it.
function along(host, el, { flat = true, is = () => true, length, spot, beside, jumps, words: onWords, type }) {
  let p0, came;
  drag(el, {
    axis: flat ? 'x' : 'y', swipe: () => (is() ? (flat ? 'y' : 'x') : null),
    start: (g) => {
      if (!is() || host.refuses()) return false;
      host.begin();
      came = !g.touch && jumps() && beside(g);
      p0 = host.takeAt(spot(g), came);
    },
    taken: (g) => readout.at(g, host.text),
    move: (g) => { host.goFrom(p0, (flat ? g.dx : -g.dy) / length(), g); if (g.touch) readout.at(g, host.text); },
    end: () => { readout.hide(); host.commit(); },
    cancel: () => { readout.hide(); host.cancel(); },
    click: (g) => {
      readout.hide();
      if (g.touch && !g.held && jumps() && beside(g)) { came = true; host.takeAt(spot(g), true); }
      // It moved now, or with the click before this one.
      if (came || host.told !== host._from) { host.linger(TWICE); return; }
      host.done();
      if (onWords?.(g)) type();
    },
    double: () => host.reset(),
  });
}

// The number beside a line goes up and down under a hand too, slower than the line, and a click still types in it.
function pulled(host, number) {
  let at = 0;
  const own = () => host.inside || host.ranged || Boolean(number.querySelector('input'));
  // The focus is given as the press begins, and the browser would take it away again.
  number.addEventListener('mousedown', (e) => { if (!own()) e.preventDefault(); });
  drag(number, {
    swipe: 'y',
    start: () => {
      if (own() || host.refuses()) return false;
      host.focus(softly); host.begin();
      at = host.taper === 'linear' ? host.value : host.position;
    },
    taken: (g) => readout.at(g, host.text),
    // Past an end nothing is counted, so the way back answers at once.
    move: (g) => {
      const far = g.stepX - g.stepY, { min, max, stride } = host;
      if (host.taper === 'linear') { at = clamp(at + far / paceOf(stride, min, max) * stride, min, max); host.live(at, g); }
      else { at = clamp(at + far / (TRAVEL * 2), 0, 1); host.toPosition(at, g); }
      if (g.touch) readout.at(g, host.text);
    },
    end: () => { readout.hide(); host.commit(); },
    cancel: () => { readout.hide(); host.cancel(); },
    click: () => { readout.hide(); host.done(); },
  });
}

const SWEEP = 280; // Degrees from one end to the other.
const PAST = 40 / SWEEP; // How far a hand may go past an end and still be under the pointer on its way back.
const OUTER = 21.5; // The ring outside the track, for what moves the value by itself.
const polar = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [20 + r * Math.cos(a), 20 + r * Math.sin(a)]; };
const arc = (r, from, to) => {
  if (Math.abs(to - from) < 0.5) return '';
  const [a, b] = from < to ? [from, to] : [to, from];
  const [x1, y1] = polar(r, a), [x2, y2] = polar(r, b);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};
// From where to where the hand of each cap goes. The one with no disc is a dot.
const HANDS = { disc: [5, 11], arc: [12, 12.01], pointer: [0, 15.5], skirt: [9, 13.5] };

// A knob is turned two ways. Its middle is dragged: up or right is more. Its ring
// goes round with the pointer, and the further out the pointer is, the finer.
// Two fingers turn it as they would a real one.
// `turn="line"` or `turn="round"` makes the whole knob do one of the two.
export class ProKnob extends Turned {
  static props = {
    ...ValueElement.props, origin: null, turn: 'both', choices: '', modBelow: 0, modAbove: 0, now: null, state: '',
    cap: 'disc', size: null, compact: false, short: '', lines: 1, hideLabel: false, hideValue: false, controlled: false,
  };
  static says = 'Holds one number, or one of a few names, and is turned.';
  static help = {
    mouse: [['Drag up or right', 'More'], ['Drag the ring', 'Turns it round'], ...byMouse],
    finger: [['Drag up', 'More'], ['Drag the ring, or two fingers', 'Turns it round'], ...byFinger],
  };
  static css = [typedCss, sheet(`${stateCss}${whyCss}
    :host { --k: var(--knob-size, var(--pro-knob)); position: relative; display: inline-flex; flex-direction: column; align-items: center; gap: 2u; width: max(var(--k), var(--pro-column, calc(var(--k) + 24u))); vertical-align: top; }
    .label { width: 100%; text-align: center; } .name { display: block; overflow: hidden; text-overflow: ellipsis; }
    .label.two { display: flex; align-items: flex-end; height: calc(2 * var(--pro-leading)); white-space: normal; } .two .name { flex: 1; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    .dial { position: relative; flex: none; width: var(--k); height: var(--k); border-radius: 50%; cursor: ns-resize; touch-action: none; } .dial:focus-visible { z-index: 1; }
    .dial::before { content: ""; position: absolute; inset: min(calc(var(--pro-reach) * -.5), calc((var(--k) - var(--pro-grip)) / 2)); border-radius: 50%; }
    .dial svg { position: relative; } .dial > svg { width: 100%; height: 100%; overflow: visible; pointer-events: none; }
    .cap, .rim { fill: var(--pro-raised); stroke: var(--pro-edge); stroke-width: 1; vector-effect: non-scaling-stroke; } .rim { display: none; }
    .arc .cap { display: none; } .arc .hand { stroke-width: calc(5px * var(--w)); } .pointer .cap { r: 5px; } .skirt .cap { r: 14px; } .skirt .rim { display: block; }
    .dial.ring { cursor: grab; } .dial.ring.held { cursor: grabbing; } .dial.ring.held .track { stroke: var(--pro-edge); } .dial.two { cursor: pointer; }
    @hover { .dial:hover .cap { stroke: var(--pro-text); } .dial.ring:hover .cap { stroke: var(--pro-edge); } .dial.ring:hover .track { stroke: var(--pro-edge); } }
    :host([held]) .dial .cap { stroke: var(--pro-accent); }
    .track { stroke: var(--pro-line); } .fill { stroke: var(--mover); }
    .track, .fill { fill: none; stroke-width: calc(3px * var(--w)); }
    .ticks circle { fill: var(--pro-edge); } .ticks .at { fill: var(--mover); }
    .swing, .now { fill: none; stroke: var(--pro-automation); stroke-width: calc(2px * var(--w)); } .swing { opacity: .45; }
    .hand { stroke: var(--pro-text); stroke-width: calc(2px * var(--w)); stroke-linecap: round; }
    .dial .state { position: absolute; bottom: -2u; left: 50%; translate: -50%; pointer-events: none; }
    :host([mixed]) :is(.fill, .hand, .swing, .now, .at) { display: none; }
    :host([hide-label]) .label { display: none; } :host([hide-value]) .typed:not(:has(input)) { display: none; } :host([hide-value]) .typed { position: absolute; bottom: 0; z-index: 2; }
    :host([compact]) .label { order: 1; } :host([compact]) .label:not(.two) { line-height: var(--pro-small); }
    :host([compact]) .typed { position: absolute; z-index: 2; bottom: 0; left: 50%; translate: -50%; min-width: 100%; background: var(--pro-raised); opacity: 0; pointer-events: none; }
    :host([compact]:is([held], :focus-within)) .typed { opacity: 1; pointer-events: auto; } @hover { :host([compact]:hover) .typed { opacity: 1; pointer-events: auto; } }
    :host([disabled]) .fill { stroke: var(--pro-off); } :host([disabled]) .hand { stroke: var(--pro-off); } :host([disabled]) .cap { stroke: var(--pro-line); } :host([disabled]) .ticks .at { fill: var(--pro-off); }
    :host([disabled]) :is(.swing, .now) { stroke: var(--pro-off); }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) .dial { cursor: default; }
    .names { min-width: 96u; } .line { display: grid; grid-template-columns: var(--pro-icon) 1fr; gap: var(--pro-gap); align-items: center; height: max(var(--pro-row), var(--pro-least)); padding: 0 8u 0 4u; border-radius: var(--pro-radius); white-space: nowrap; } .line.at { outline: none; background: var(--pro-accent); color: var(--pro-on-accent); }
  `)];

  // A knob with names stands at one of them, and its number is where in the row.
  get names() { return this.choices ? words(this.choices) : []; }
  get format() { return this._format ?? (this.choices ? (v) => this.names[Math.round(v)] ?? '' : undefined); }
  set format(f) { super.format = f; }
  touch() { if (this.choices) Object.assign(this._p, { min: 0, max: this.names.length - 1, step: 1, whole: true, taper: 'linear' }); super.touch(); }
  parse(text) {
    const want = text.trim().toLowerCase(), i = this.names.findIndex((n) => n.toLowerCase().startsWith(want));
    return i >= 0 && want ? i : super.parse(text);
  }

  // Set sixty times a second it writes one path, and draws nothing else.
  get now() { return this._p.now; }
  set now(v) { this._p.now = v === null || Number.isNaN(Number(v)) ? null : Number(v); if (this._built) this.drawNow(); }
  setMod({ below = this.modBelow, above = this.modAbove, now = this.now } = {}) { this.modBelow = below; this.modAbove = above; this.now = now; }
  angle(v) { return SWEEP * (toPosition(v, this) - 0.5); }
  drawNow() { this.$('.now').setAttribute('d', this.now === null ? '' : arc(OUTER, this.angle(this.value), this.angle(this.now))); }

  build() {
    this.shadowRoot.innerHTML = `<span class="label"><span class="name"></span></span>
      <div class="dial" role="slider"><svg viewBox="0 0 40 40"><path class="swing"/><path class="now"/><path class="track" d="${arc(18, -140, 140)}"/><path class="fill"/><g class="ticks"></g><circle class="cap" cx="20" cy="20" r="13"/><circle class="rim" cx="20" cy="20" r="8"/><line class="hand"/></svg><span class="state"></span></div>${typedHtml}`;
    const dial = this.$('.dial'), number = this.$('.typed'), two = () => this.names.length === 2;
    const flip = () => this.change(this.value ? 0 : 1);
    const list = chooser(this, number);
    // A press on a name goes to the other one, or opens all of them.
    number.addEventListener('click', (e) => { if (!this.choices || e.target.localName === 'input') return; e.stopImmediatePropagation(); if (!this.disabled) (two() ? flip : list)(); });
    const write_ = typed(this), type = (first) => (!this.choices ? write_(first) : two() ? !first && flip() : list());
    let p = 0, last = 0, fresh = true;
    const from = (x, y) => { const r = dial.getBoundingClientRect(), dx = x - r.x - r.width / 2, dy = r.y + r.height / 2 - y; return { far: Math.hypot(dx, dy) / r.width * 40, angle: Math.atan2(dx, dy) * 180 / Math.PI }; };
    // A small one has no room for a ring of its own.
    const onRing = (x, y) => this.turn === 'round' || (this.turn !== 'line' && (this.size ?? 40) >= 32 && from(x, y).far > 13.5);
    const free = () => { dial.classList.remove('held'); readout.hide(); };
    // Where no number is drawn, it stands beside the pointer.
    const show = (g) => { if (g.touch || this.hideValue) readout.at(g, this.text); };
    dial.addEventListener('pointermove', (e) => !dial.classList.contains('held') && dial.classList.toggle('ring', !this.disabled && onRing(e.clientX, e.clientY)));
    drag(dial, {
      start: (g) => { if (this.refuses()) return false; p = this.position; fresh = true; dial.classList.toggle('ring', onRing(g.x, g.y)); dial.classList.add('held'); this.begin(); },
      move: (g) => {
        if (dial.classList.contains('ring')) {
          const { far, angle } = from(g.x, g.y), d = ((angle - last + 540) % 360) - 180;
          last = angle;
          // At the very middle a hair's breadth is half a turn, so nothing is read there.
          if (!fresh && far > 5) p = clamp(p + d / SWEEP * (g.fine ? FINE : 1), -PAST, 1 + PAST);
          fresh = false;
        } else p = clamp(p + (g.stepX - g.stepY) / TRAVEL, 0, 1);
        this.toPosition(clamp(p, 0, 1), g);
        show(g);
      },
      end: () => { free(); this.commit(); },
      cancel: () => { free(); this.cancel(); },
      click: (g) => { free(); this.done(); if (two() && !g.event.altKey) flip(); },
      double: (g) => { if (g.event.altKey || !two()) this.reset(); },
    });
    pinch(dial, {
      reach: 40,
      start: () => { if (this.refuses()) return false; p = this.position; dial.classList.add('held', 'ring'); this.begin(); },
      move: (s) => { p = clamp(p + s.stepTurn / SWEEP, -PAST, 1 + PAST); this.toPosition(clamp(p, 0, 1)); readout.at({ x: s.x, y: s.y, touch: true }, this.text); },
      end: () => { free(); this.commit(); },
      cancel: () => { free(); this.cancel(); },
    });
    dial.addEventListener('keydown', (e) => this.byKey(e, type));
    this.turnsByWheel();
    tipped(this, '.name', '.dial', '.why');
  }
  // The short name stands where the whole one does not fit. Without one, the letters are
  // set closer and then narrower, if that is enough to show all of them.
  fit() {
    because(this);
    const n = this.$('.name'), { style } = n, long = () => n.scrollWidth > n.clientWidth;
    style.cssText = ''; n.textContent = this.label;
    if (this.short && long()) n.textContent = this.short;
    if (this.lines > 1 || !long()) return;
    style.letterSpacing = '-.03em';
    const by = long() ? n.clientWidth / (n.scrollWidth + 0.5) : 1;
    if (by < 0.85) style.cssText = ''; else if (by < 1) Object.assign(style, { width: `${100 / by}%`, transform: `scaleX(${by})`, transformOrigin: 'left' });
  }

  draw() {
    const { value, names } = this, a = this.angle(value), dial = this.$('.dial'), hand = this.$('.hand');
    if (this._words !== `${this.label}|${this.short}|${this.lines}`) { this._words = `${this.label}|${this.short}|${this.lines}`; this.$('.label').classList.toggle('two', this.lines > 1); this.fit(); }
    if (this.size) this.style.setProperty('--knob-size', `calc(${Math.max(28, this.size)} * var(--pro-u))`); else this.style.removeProperty('--knob-size');
    // The lines of a large one grow less than it does.
    dial.style.setProperty('--w', Math.sqrt(40 / Math.max(40, this.size ?? 40)).toFixed(3));
    for (const cap of Object.keys(HANDS)) dial.classList.toggle(cap, this.cap === cap);
    dial.classList.toggle('two', names.length === 2);
    // One name is not more than another, so there is no arc: a place for each, and the one it is at.
    this.$('.fill').setAttribute('d', names.length ? '' : arc(18, this.angle(this.zero), a));
    this.$('.ticks').innerHTML = names.map((_, i) => { const [x, y] = polar(18, this.angle(i)), at = i === value; return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${at ? 2.6 : 1.8}"${at ? ' class="at"' : ''}/>`; }).join('');
    this.$('.track').style.display = names.length ? 'none' : '';
    this.$('.swing').setAttribute('d', this.modBelow || this.modAbove ? arc(OUTER, this.angle(value - this.modBelow), this.angle(value + this.modAbove)) : '');
    this.drawNow();
    const [r1, r2] = HANDS[this.cap] ?? HANDS.disc, [x1, y1] = polar(r1, a), [x2, y2] = polar(r2, a);
    for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) hand.setAttribute(k, v.toFixed(2));
    drawTyped(this); drawState(this); because(this);
    this.aria(dial); describe(dial, notes(this));
  }
}

// The names of a knob, opened under it, so that one is chosen with a press.
function chooser(host, at) {
  const list = float(host, { align: 'middle', role: 'listbox', className: 'names' }), { el } = list;
  const lines = () => [...el.children], walk = roving(el, { items: lines, wrap: true, go: (l) => aim(el, l) });
  const take = (l) => { if (l) { list.close('picked'); host.change(Number(l.dataset.i)); } };
  el.addEventListener('click', (e) => take(e.target.closest('.line')));
  el.addEventListener('pointermove', (e) => { const i = lines().indexOf(e.target.closest('.line')); if (i >= 0 && i !== walk.at && e.pointerType !== 'touch') walk.to(i); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || takesSpace(e, el)) { e.preventDefault(); e.stopPropagation(); take(lines()[walk.at]); } });
  return () => {
    el.setAttribute('aria-label', host.label);
    el.innerHTML = host.names.map((n, i) => `<div class="line" role="option" data-i="${i}" aria-selected="${i === host.value}">${i === host.value ? icon('check') : '<span></span>'}<span>${esc(n)}</span></div>`).join('');
    list.toggle(at); if (list.open) walk.to(host.value);
  };
}

const sign = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
// A fader's cap stays under the pointer, and it is taken where it stands: a
// press beside it moves nothing.
export class ProFader extends Turned {
  static props = {
    ...ValueElement.props, min: -60, max: 6, step: 0.1, default: 0, unit: 'dB', taper: 'db', floor: '−∞', signed: true, marks: '6 0 -6 -12 -24 -40',
    look: 'cap', flat: false, narrow: false, press: 'take', origin: null, least: null, limit: null, limitWhy: '', ends: '', state: '', controlled: false, byStep: false, wrong: '',
  };
  static says = 'Holds a level. Its cap is moved along a line.';
  static help = { mouse: [['Drag', 'Moves the cap'], ...byMouse], finger: [['Drag', 'Moves the cap'], ['Pull away from it', 'Slower'], ...byFinger] };
  static css = [typedCss, sheet(`${stateCss}${whyCss}
    :host { display: inline-flex; flex-direction: column; align-items: center; gap: var(--pro-gap); vertical-align: top; min-height: 0; }
    .head { display: flex; align-items: center; justify-content: center; gap: 4u; max-width: 100%; flex: none; } .label { min-width: 0; } .typed { flex: none; cursor: ns-resize; touch-action: pan-x; }
    .main { display: flex; flex: 1 1 var(--pro-fader); min-height: 0; gap: var(--pro-gap); }
    .body { --c: 20u; --w: 24u; --h: 8u; position: relative; flex: none; width: 60u; min-height: 24u; cursor: ns-resize; touch-action: pan-x; border-radius: var(--pro-radius); } .body::before { content: ""; position: absolute; inset: 0 min(0px, calc((100% - var(--pro-grip)) / 2)); }
    .body.plain { width: 40u; } :host([narrow]) .body { --c: 16u; --w: 20u; width: 32u; }
    .slot { position: absolute; left: calc(var(--c) - 2u); top: 8u; bottom: 8u; width: 4u; background: var(--pro-sunken); border-radius: 2u; box-shadow: inset 0 0 0 1px var(--pro-edge); }
    .bar .slot { left: calc(var(--c) - 10u); width: 20u; } .fill { display: none; } .bar .fill { display: block; position: absolute; left: 1px; right: 1px; bottom: calc(100% * var(--a)); height: calc(100% * (var(--b) - var(--a))); background: var(--mover); opacity: .55; }
    .limit { position: absolute; left: calc(var(--c) - 6u); width: 12u; top: 8u; height: calc((100% - 16u) * var(--p)); border-bottom: 1px solid var(--pro-text); background: repeating-linear-gradient(135deg, var(--pro-edge) 0 1px, transparent 1px 4px); cursor: default; }
    .mark, .cap, .rest { position: absolute; top: calc(8u + (100% - 16u) * var(--p)); }
    .mark { left: 38u; transform: translateY(-50%); font: var(--pro-hint-size)/1 var(--pro-figures); color: var(--pro-muted); }
    /* A line right before a minus reads as another minus, so it begins where the one of the resting place does. */
    .mark::before { content: ""; position: absolute; left: -12u; top: 50%; width: 4u; border-top: 1px solid var(--pro-edge); }
    .mark.home { color: var(--pro-text); } .mark.home::before { content: none; } .rest { left: calc(var(--c) + 6u); width: 8u; margin-top: -.5px; border-top: 1px solid var(--pro-text); }
    .cap { left: calc(var(--c) - var(--w) / 2); width: var(--w); height: calc(2 * var(--h)); margin-top: calc(var(--h) * -1); background: var(--pro-raised); border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); }
    .cap::before, .cap::after { content: ""; position: absolute; left: 3u; right: 3u; } .cap::after { top: calc(50% - 1px); border-top: 2px solid var(--pro-text); }
    .cap::before { top: 3u; bottom: 3u; border-block: 1px solid var(--pro-text); opacity: .4; }
    :host(:state(driven):not([held])) .cap::after { border-color: var(--pro-automation); }
    .bar .cap { --h: 1px; left: calc(var(--c) - 12u); width: 24u; border: 0; border-radius: 0; background: var(--pro-text); } .bar .cap::before, .bar .cap::after { content: none; }
    @hover { .body:hover .cap { border-color: var(--pro-text); } .bar:hover .slot { box-shadow: inset 0 0 0 1px var(--pro-text); } } :host([held]) .cap { border-color: var(--pro-accent); } :host([held]) .bar .slot { box-shadow: inset 0 0 0 1px var(--pro-accent); }
    /* Its ring has the gap between the scale and the meter to itself. */ :host(:not([flat])) .body { --pro-ring-offset: 0px; } .body:focus-visible { z-index: 1; }
    :host([mixed]) .cap { background: var(--pro-ground); border-style: dashed; } :host([mixed]) .cap::before { content: none; } :host([mixed]) .cap::after { border-color: var(--pro-edge); } :host([mixed]) :is(.fill, .bar .cap) { display: none; }
    .meter { align-self: stretch; display: flex; gap: 2u; } .meter[hidden] { display: none; } ::slotted([slot=meter]) { height: 100%; } :host([flat]) .meter { flex-direction: column; } :host([flat]) ::slotted([slot=meter]) { height: auto; }
    .typed.wrong { box-shadow: inset 0 0 0 1px var(--pro-danger); }
    .end { font-size: var(--pro-label-size); color: var(--pro-muted); } .end:empty { display: none; }
    .body .state { position: absolute; bottom: 0; left: calc(var(--c) - var(--w) / 2 - 8u); flex-direction: column; pointer-events: none; }

    :host([flat]) { display: flex; flex-direction: row; min-width: 80u; min-height: var(--pro-row); } :host([flat]) .head { display: contents; } :host([flat]) .label { flex: none; max-width: var(--pro-label); margin-right: 4u; }
    :host([flat]) .main { flex: 1 1 0; flex-direction: column; min-width: 40u; gap: 0; } :host([flat]) .body { --c: 50%; width: 100%; height: var(--pro-row); min-height: 0; cursor: ew-resize; touch-action: pan-y; } :host([flat]) .body::before { inset: min(0px, calc((var(--pro-row) - var(--pro-grip)) / 2)) 0; }
    :host([flat]) .slot { left: 8u; right: 8u; top: calc(50% - 2u); bottom: auto; width: auto; height: 4u; } :host([flat]) .bar .slot { top: 2u; bottom: 2u; height: auto; }
    :host([flat]) .bar .fill { top: 1px; bottom: 1px; height: auto; right: auto; left: calc(100% * var(--a)); width: calc(100% * (var(--b) - var(--a))); }
    :host([flat]) .limit { top: calc(50% - 6u); height: 12u; left: auto; right: 8u; width: calc((100% - 16u) * var(--p)); border-bottom: 0; border-left: 1px solid var(--pro-text); }
    :host([flat]) :is(.mark, .cap, .rest) { left: calc(8u + (100% - 16u) * (1 - var(--p))); } :host([flat]) .mark { font-size: 0; top: calc(50% + 4u); height: 5u; border-left: 1px solid var(--pro-edge); transform: none; } :host([flat]) .mark::before { content: none; } :host([flat]) .mark.home { border: 0; }
    :host([flat]) .rest { top: calc(50% + 4u); margin: 0; width: 0; height: 8u; border-top: 0; border-left: 1px solid var(--pro-text); }
    :host([flat]) .cap { top: calc(50% - var(--w) / 2 + 2u); width: calc(2 * var(--h)); height: calc(var(--w) - 4u); margin: 0 0 0 calc(var(--h) * -1); } :host([flat]) .cap::after { left: calc(50% - 1px); right: auto; top: 3u; bottom: 3u; border-top: 0; border-left: 2px solid var(--pro-text); } :host([flat]) .cap::before { inset: 3u; border-block: 0; border-inline: 1px solid var(--pro-text); }
    :host([flat]) .bar .cap { top: 0; height: 100%; } :host([flat]) .typed { justify-content: flex-end; min-width: max(52u, calc(var(--n) * 1ch + 8u)); }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) .body { cursor: default; } :host([disabled]) .cap { border-color: var(--pro-line); } :host([disabled]) .cap::after, :host([disabled]) .cap::before { border-color: var(--pro-off); } :host([disabled]) :is(.fill, .bar .cap) { background: var(--pro-off); }
    :host([disabled]) :is(.mark, .end) { color: var(--pro-off); } :host([disabled]) :is(.rest, .mark), :host([disabled]) .mark::before { border-color: var(--pro-line); } :host([disabled]) .slot { box-shadow: inset 0 0 0 1px var(--pro-line); }
  `)];

  // A function, as of a field: what is made of the text that was typed, a number, or in words why it is none.
  get read() { return this._read; } set read(fn) { this._read = fn; }
  // Only a level has no end below: the least of anything else is its number.
  get floor() { const { floor, taper, unit } = this._p; return floor === '−∞' && taper !== 'db' && unit !== 'dB' ? '' : floor; }
  set floor(v) { if (this._p.floor !== v) { this._p.floor = v; this.touch(); } }
  // A level is filled from silence, anything else that goes both ways from its middle.
  get zero() { return this.origin ?? (this.taper === 'db' ? this.min : super.zero); }
  // Where a value stands from 0 to 1, for a meter or anything else beside it.
  scale = (v) => toPosition(v, this);
  // What the meter beside it goes along: the fader's own scale. One that turns a little up and down, as for
  // one clip, has no place for what is quiet, so its meter has the whole way of a level.
  get heard() { const few = this.taper === 'db' && this.min > -40; return { min: few ? -60 : this.min, max: few ? 6 : this.max, taper: this.taper }; }
  clean(v, how) { const to = Math.max(super.clean(v, how), this.least ?? this.min); return this.limit === null ? to : Math.min(to, Math.max(this.min, this.limit)); }

  build() {
    this.shadowRoot.innerHTML = `<span class="head"><span class="label"></span></span><span class="end a"></span><div class="main"><div class="body" role="slider"><div class="slot"><i class="fill"></i></div><i class="limit"></i><i class="rest"></i><div class="marks"></div><div class="cap"></div></div><div class="meter" hidden><slot name="meter"></slot></div></div><span class="end b"></span>${typedHtml}<span class="state"></span>`;
    const body = this.$('.body'), slot = this.$('.slot'), type = typed(this);
    const box = (sel) => this.$(sel).getBoundingClientRect(), mid = (r, flat) => (flat ? r.x + r.width / 2 : r.y + r.height / 2);
    for (const flat of [false, true]) {
      along(this, body, {
        flat, type, is: () => this.flat === flat, jumps: () => this.press === 'jump',
        length: () => (flat ? slot.offsetWidth : slot.offsetHeight),
        spot: (g) => { const r = box('.slot'); return flat ? (g.x0 - r.x) / r.width : 1 - (g.y0 - r.y) / r.height; },
        beside: (g) => { const r = box('.cap'); return Math.abs((flat ? g.x0 : g.y0) - mid(r, flat)) > (flat ? r.width : r.height) / 2 + 1; },
      });
    }
    // Its number is dragged up and down too, as the one in a field is.
    const number = this.$('.typed'); let from;
    drag(number, {
      axis: 'y', start: () => { if (this.refuses()) return false; this.begin(); from = this.position; },
      move: (g) => this.goFrom(from, -g.dy / TRAVEL, g), end: () => this.commit(), cancel: () => this.cancel(), click: () => this.done(),
    });
    body.addEventListener('keydown', (e) => this.byKey(e, type));
    this.$('slot').addEventListener('slotchange', () => this.level());
    this.turnsByWheel();
    tipped(this, '.label', '.body', '.why');
  }

  fit() {
    const b = this.$('.body'), s = this.$('.slot'), [all, long] = this.flat ? [b.offsetWidth, s.offsetWidth] : [b.offsetHeight, s.offsetHeight];
    this._room = { long, u: (all - long) / 16 || 1 };
    this.draw(); this.level();
  }
  // As many marks as there is room for, and never two on top of each other: the place
  // it rests at first, then the ends, then the others.
  shown() {
    const { long, u } = this._room ?? { long: 0, u: 1 }, all = this.marks.split(/\s+/).filter(Boolean).map(Number).filter((m) => m >= this.min && m <= this.max);
    const high = this.flat ? 999 : long / u + 16;
    if (this.narrow || !long || high < 40) return [];
    const at = Math.max(0, all.indexOf(this.default)), ends = [all[at], all[0], all.at(-1)], some = high < 80 ? [] : high < 120 ? all.filter((_, i) => (i - at) % 2 === 0) : all;
    const kept = [];
    for (const m of [...ends, ...some]) if (m !== undefined && kept.every((k) => Math.abs(this.scale(k) - this.scale(m)) * long >= (this.flat ? 5 : 12) * u)) kept.push(m);
    return kept;
  }
  // The meter beside it, or one for each channel, begins and ends where the slot does. It keeps a light over
  // its bar, so it is moved until its bar does.
  level() {
    const all = this.$('slot').assignedElements(), box = this.$('.meter');
    box.hidden = !all.length;
    if (!all.length) return;
    const { heard } = this, scale = (v) => toPosition(v, heard);
    for (const m of all) { for (const p of ['min', 'max', 'taper']) if (p in m && m[p] !== heard[p]) m[p] = heard[p]; m.scale = scale; }
    box.style.margin = '';
    for (const [k, v] of [['--at0', `${(scale(0) * 100).toFixed(2)}%`], ['--scale-top', 'calc(8 * var(--pro-u))'], ['--scale-bottom', 'calc(8 * var(--pro-u))']]) box.style.setProperty(k, v);
    const bar = all[0].shadowRoot?.querySelector('.bar')?.getBoundingClientRect(), slot = this.$('.slot').getBoundingClientRect();
    if (!bar?.width) return;
    box.style.margin = this.flat ? `0 ${bar.right - slot.right}px 0 ${slot.x - bar.x}px` : `${slot.y - bar.y}px 0 ${bar.bottom - slot.bottom}px`;
  }

  draw() {
    const at = (v) => (1 - this.scale(v)).toFixed(4), body = this.$('.body'), cap = this.$('.cap'), p = this.position, o = this.scale(this.zero), [a = '', b = ''] = words(this.ends);
    this.$('.label').textContent = this.label; this.$('.head').hidden = !this.label;
    this.$('.end.a').textContent = this.flat ? a : ''; this.$('.end.b').textContent = this.flat ? b : '';
    body.classList.toggle('bar', this.look === 'bar'); body.classList.toggle('plain', !this.marks.trim());
    const marks = this.shown().map((m) => `<span class="mark${m === this.default ? ' home' : ''}" data-css="--p:${at(m)}">${sign(m)}</span>`).join('');
    if (this._marks !== marks) setHtml(this.$('.marks'), this._marks = marks);
    const rest = this.$('.rest'), limit = this.$('.limit');
    rest.hidden = this.default === null || this.narrow; rest.style.setProperty('--p', at(this.rest));
    limit.hidden = this.limit === null || this.limit >= this.max;
    const most = !limit.hidden && [`${say(this.limit, this)} is the most`, this.limitWhy];
    if (most) { limit.style.setProperty('--p', at(this.limit)); limit.dataset.proTip = most.join('|'); }
    // Where its scale goes on below what a hand sets, its line ends there.
    const end = this.least === null ? 0 : (this.scale(this.least) * 100).toFixed(2); this.$('.slot').style.clipPath = +end ? `inset(0 0 ${this.flat ? `0 ${end}%` : `${end}% 0`} round calc(2 * var(--pro-u)))` : '';
    cap.style.setProperty('--p', this.mixed ? 0.5 : at(this.value));
    for (const [k, v] of [['--a', Math.min(p, o)], ['--b', Math.max(p, o)]]) this.$('.fill').style.setProperty(k, v.toFixed(4));
    this.$('.typed').style.setProperty('--n', this.flat ? fixed(this, true) : 0);
    // What moves it stands beside its name, so that in a row of faders it is seen whose it is, and without
    // a name beside the foot of the line. In both places it takes no room from the line.
    const state = this.$('.state'), place = this.flat ? this.shadowRoot : this.label ? this.$('.head') : body;
    if (state.parentNode !== place) place.append(state);
    drawTyped(this); drawState(this); because(this);
    // The meter beside it keeps to its scale, also when that changes later.
    const scale = [this.min, this.max, this.taper].join();
    if (this._scale !== scale) { this._scale = scale; this.level(); }
    body.setAttribute('aria-orientation', this.flat ? 'horizontal' : 'vertical');
    this.aria(body); if (this.wrong) body.setAttribute('aria-invalid', 'true'); else body.removeAttribute('aria-invalid'); this.$('.typed').classList.toggle('wrong', Boolean(this.wrong)); describe(body, [this.wrong, notes(this), ...(most || [])].filter(Boolean).join('. '));
    if (this.limit !== null) body.setAttribute('aria-valuemax', Math.min(this.limit, this.max)); if (this.least !== null) body.setAttribute('aria-valuemin', Math.max(this.least, this.min));
  }
}

const row = `
  :host { display: grid; grid-template-columns: var(--pro-label) minmax(0, 1fr); align-items: center; column-gap: var(--pro-space); min-height: var(--pro-row); }
  :host([bare]), :host(:not([label])) { grid-template-columns: minmax(0, 1fr); } :host([bare]) .label, :host(:not([label])) .label { display: none; }
  .label { display: flex; align-items: center; gap: var(--pro-gap); align-self: stretch; min-width: 0; overflow: visible; }
  .label .dot { flex: none; width: 16u; height: 16u; margin-left: auto; color: var(--pro-accent); display: grid; place-items: center; visibility: hidden; border-radius: var(--pro-radius); position: relative; z-index: 1; }
  .label .dot .icon { width: 12u; height: 12u; }
  .label .dot::after { content: ""; position: absolute; inset: calc((16u - var(--pro-grip)) / 2) calc(var(--pro-space) * -1) calc((16u - var(--pro-grip)) / 2) calc(16u + var(--pro-space) - var(--pro-grip)); }
  @hover { .label .dot:hover { background: var(--pro-raised); } } .label .dot:active { ${down} }
  .label.changed .dot { visibility: visible; }
  .name { overflow: hidden; text-overflow: ellipsis; } .label:not(.changed) .name { margin-right: calc(-16u - var(--pro-gap)); }
 
`;
const labelHtml = `<span class="label"><span class="name"></span><button class="dot" data-part="reset" tabindex="-1" title="Reset">${icon('reset')}</button></span>`;
const drawLabel = (host) => {
  // The columns are chosen by the attribute, and React sets the property only.
  if (host.label && !host.hasAttribute('label')) host.setAttribute('label', host.label);
  host.$('.name').textContent = host.label;
  host.$('.label').classList.toggle('changed', host.changed && !host.disabled);
  host.$('.dot').setAttribute('aria-label', `Reset ${host.label}`);
};
const resets = (host) => { host.$('.name').addEventListener('dblclick', () => host.reset()); host.$('.dot').addEventListener('click', () => host.reset()); };
export { row as rowCss, labelHtml, drawLabel, resets };

// The two ends of a range. As text it is what a form sends.
class Ends { constructor(low, high) { this.low = low; this.high = high; } toString() { return `${this.low},${this.high}`; } }
const same = (a, b) => a === b || (a instanceof Ends && b instanceof Ends && a.low === b.low && a.high === b.high);

// Why a slider is off is longer than its number. The line ends before it, and what stands on the line stays where it is.
// With the name in it the line is under them, and goes on.
function aside(host) {
  const track = host.$('.track'), box = host.$('.typed'), edge = (el, side = 'right') => el.getBoundingClientRect()[side]; let em = 0;
  if (track.classList.contains('cut')) { track.classList.remove('cut'); track.style.cssText = ''; }
  const el = because(host, true, (el) => {
    em = parseFloat(getComputedStyle(el).fontSize); const free = (to, n) => edge(box) - edge(host.$(to)) - n * em;
    if (host.front) return [Math.max(0, host.$('.line').clientWidth - 40 - 2 * em)];
    return [Math.max(0, host.inside ? free('.name', 1.5) : Math.max(box.clientWidth - em / 2, free('.last', 3)))];
  });
  if (!el || host.inside) return;
  const words = document.createRange(); words.selectNodeContents(el);
  // In front of the line they push it on, and it is drawn whole in what is left.
  if (host.front) { const over = edge(words) - edge(track, 'left') + em; if (over > 0) { track.classList.add('cut'); track.style.marginLeft = `${over}px`; } return; }
  const cut = edge(track) - edge(words, 'left') + em;
  if (cut > 0) { track.classList.add('cut'); track.style.marginRight = `${cut}px`; track.style.setProperty('--long', `calc(100% + ${cut}px)`); }
}

// A press on the track goes there; from there it is dragged. A finger takes it
// anywhere along the row, where it stands, and a tap goes there.
// With `low` and `high` it has two ends, and `value` is `{ low, high }`.
export class ProSlider extends Turned {
  static props = {
    ...ValueElement.props, origin: null, bare: false, press: 'jump', stops: '', ticks: 0, ends: '', inside: false, thin: false, icon: '',
    low: null, high: null, gap: 0, state: '', controlled: false, hidesWhy: false, hideValue: false,
  };
  static says = 'Holds one number, or the two ends of a range, along a line.';
  static help = {
    mouse: [['Click the line', 'Goes there'], ['Drag', 'Moves it'], ['Drag the number', 'Slower than the line', (el) => !el.inside && !el.ranged], ...byMouse, [FREE, 'Past the stops']],
    finger: [['Slide along the row', 'Moves it'], ['Tap the line', 'Goes there'], ['Pull away from it', 'Slower'], ...byFinger],
  };
  static css = [typedCss, sheet(`${row}${stateCss}${whyCss}
    :host { align-items: start; position: relative; } .label { align-self: start; height: var(--pro-row); } :host([label]:not([bare], [inside])) { grid-template-columns: minmax(0, var(--pro-label)) minmax(min-content, 1fr); }
    .sign_ { display: none; } .iconed .sign_ { display: grid; color: var(--pro-text); } :host([icon]:not([icon=""], [bare], [inside])) { grid-template-columns: auto minmax(0, 1fr); } .label.iconed .name { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
    .line { --t: 8u; display: grid; grid-template-columns: minmax(40px, 1fr) auto auto; align-items: center; min-width: 0; }
    .track { position: relative; height: var(--pro-row); cursor: ew-resize; touch-action: pan-y; border-radius: var(--pro-radius); } .track::before { content: ""; position: absolute; inset: min(0px, calc((var(--pro-row) - var(--pro-grip)) / 2)) 0; }
    .rail, .fill { position: absolute; top: calc(50% - 2u); height: 4u; border-radius: 2u; } .rail { left: 0; right: 0; background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-edge); }
    .fill { background: var(--mover); left: calc(var(--t) / 2 + (var(--long, 100%) - var(--t)) * var(--a)); width: calc((var(--long, 100%) - var(--t)) * (var(--b) - var(--a))); } .fill.whole { left: 0; width: calc(var(--t) / 2 + (var(--long, 100%) - var(--t)) * var(--b)); }
    .thumb { position: absolute; top: calc(50% - 8u); left: calc((var(--long, 100%) - var(--t)) * var(--p)); width: var(--t); height: 16u; background: var(--pro-text); border-radius: 2u; } .thumb.first { display: none; } .ranged .thumb.first { display: block; }
    .ranged .fill { cursor: grab; } .ranged .fill::before { content: ""; position: absolute; inset: calc((4u - var(--pro-row)) / 2) 0; } .ranged .thumb { z-index: 1; }
    @hover { .track:hover .rail { box-shadow: inset 0 0 0 1px var(--pro-text); } } :host([held]) .track .rail { box-shadow: inset 0 0 0 1px var(--pro-accent); } :host([held]) .thumb:not(.ranged .stays) { box-shadow: 0 0 0 1px var(--pro-accent); }
    .cut .ticks { position: absolute; inset: 0; overflow: clip visible; } .ticks i { position: absolute; top: calc(50% + 4u); left: calc(var(--t) / 2 + (var(--long, 100%) - var(--t)) * var(--p)); height: 6u; border-left: 1px solid var(--pro-edge); } .ticks .home { border-color: var(--pro-text); height: 8u; }
    .state { margin-left: var(--pro-gap); } .label .state { margin-left: auto; } .label:has(.state:not(:empty)) .name { margin-right: 0; } .state:not(:empty) ~ .dot { margin-left: 0; }
    .typed { width: max(var(--value-room, calc(var(--pro-field-room, calc(56u + var(--pro-gap))) - var(--pro-gap))), calc(var(--n) * 1ch + 8u)); min-width: 0; margin-left: var(--pro-gap); justify-content: flex-end; } .typed > input { text-align: right; padding-right: 4u; }
    :host([hide-value]) .typed:not(:has(input)) { display: none; }
    /* Beside its name the number comes first, where the numbers in boxes begin, and the line has what is left: a panel is read down its values, and not across to them. */
    .front { grid-template-columns: auto minmax(40px, 1fr) auto; } .front .track { grid-area: 1 / 2; } .front .state { grid-area: 1 / 3; } .front .ends { grid-column: 2; justify-self: end; } .front .typed { grid-area: 1 / 1; width: max(var(--value-room, var(--pro-field-room, 72u)), calc(var(--n) * 1ch + 11u)); margin: 0 var(--pro-gap) 0 0; padding-inline-start: calc(6u + 1px); justify-content: flex-start; } .front .typed > input { text-align: left; padding: 0 0 0 calc(6u + 1px); } .front .why.last { left: calc(6u + 1px); right: auto; text-align: left; }
    /* Words that are longer than the line stand past both of its ends, under the name and the number. */ .ends { grid-column: 1; justify-self: center; min-width: 100%; max-width: calc(100% + 40u); display: flex; justify-content: space-between; gap: var(--pro-gap); margin-top: 3px; font: var(--pro-hint-size)/1.3 var(--pro-font); color: var(--pro-muted); white-space: nowrap; overflow: hidden; } .ends:empty { display: none; } .ends span { min-width: 0; overflow: hidden; text-overflow: ellipsis; } :host(:is([bare], :not([label]))) .ends { justify-self: start; }
    :host(:not([inside])) .track:not(.ranged) ~ .typed { cursor: ns-resize; touch-action: pan-y; }
    :host([mixed]) .fill { display: none; } :host([mixed]) .thumb { background: var(--pro-ground); box-shadow: inset 0 0 0 1px var(--pro-edge); }

    :host([thin]) :is(.rail, .fill) { top: calc(50% - 3.5u); height: 7u; } :host([thin]) .ticks i { top: calc(50% + 5u); } :host([thin]:not([mixed], [held])) .thumb:not(:focus-visible) { opacity: 0; } :host([thin]) .track:focus-visible .thumb { opacity: 1; } @hover { :host([thin]:not([disabled]):hover) .thumb { opacity: 1 !important; } }

    /* With its name in it, the name and the number stand over a line at the foot of the row. The whole row is taken. */
    :host([inside]) { grid-template-columns: minmax(0, 1fr); } :host([inside]) .line { --t: 6u; grid-area: 1 / 1; } :host([inside]) .label { grid-area: 1 / 1; z-index: 2; height: calc(var(--pro-row) - 8u); max-width: 60%; justify-self: start; padding-left: 1u; pointer-events: none; color: var(--pro-text); } :host([inside]) .dot { pointer-events: auto; } :host([inside]) .label:not(.changed) .dot, :host([slot=sends]) .dot { display: none; } :host([inside]) .label .name { margin: 0; }
    :host([inside]) :is(.rail, .fill) { top: auto; bottom: 2u; height: 4u; } :host([inside]) .ranged .fill::before { inset: calc(6u - var(--pro-row)) 0 -2u; } :host([inside]) .thumb { top: auto; bottom: 0; height: 8u; } :host([inside]) .ticks i { top: auto; bottom: 0; height: 6u; }
    :host([inside]) .track { grid-area: 1 / 1 / 2 / 4; } :host([inside]) .ends { grid-column: 1 / 4; justify-self: stretch; max-width: none; } :host([inside]) :is(.line .state, .typed) { align-self: start; height: calc(var(--pro-row) - 8u); z-index: 1; } :host([inside]) .line .state { grid-area: 1 / 2; pointer-events: none; } :host([inside]) .typed { grid-area: 1 / 3; margin-right: -3u; width: auto; } :host([inside]) .typed:not(:has(input)) { pointer-events: none; } :host([inside]) .typed > input { inset: -1u 0; height: auto; } :host([inside]) .why { white-space: nowrap; }
    /* In a narrow strip of a mixer there is room for the name alone, or for what is typed. */ :host([inside][data-slim]) .label { max-width: 100%; } :host([inside][data-slim]) .line { grid-template-columns: minmax(0, 1fr) auto auto; } :host([inside][data-slim]) :is(.typed:not(:has(input)), .label:has(~ .line input)) { visibility: hidden; }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) .track { cursor: default; } :host([disabled]) :is(.fill, .thumb) { background: var(--pro-off); } :host([disabled]) .rail { box-shadow: inset 0 0 0 1px var(--pro-line); } :host([disabled]) .ends { color: var(--pro-off); } :host([inside][disabled]) .label { color: inherit; }
  `)];

  get ranged() { return this.low !== null && this.high !== null; }
  // Whether a name stands before it, its own or a row's.
  get front() { return !this.inside && !this.icon && ((this.label !== '' && !this.bare) || Boolean(this.closest('pro-row'))); }
  get value() { return this.ranged ? new Ends(this.low, this.high) : this._p.value; }
  set value(v) {
    if (this.ranged && typeof v === 'string') { const [low, high] = v.split(','); v = { low, high }; }
    if (v && typeof v === 'object') { this.low = v.low; this.high = v.high; return; }
    v = Number(v);
    if (Number.isNaN(v) || this.keepsAside('value', v) || Object.is(this._p.value, v)) return;
    this._p.value = v; this.touch();
  }
  get told() { const v = super.told; return same(v, this._from) ? this._from : v; }
  // An end that the app sets under the hand waits too.
  keepsAside(prop, v) {
    if (!this.ranged || !(prop in this.value)) return super.keepsAside(prop, v);
    return this.lays((was) => Object.assign(was ?? this.value, { [prop]: Number(v) }));
  }
  // `Slow:.5 Normal:1 2`: places that take hold, with a name or without.
  get places() { return this.stops ? [...this.stops.replace(/,/g, ' ').matchAll(/(?:([^\s:]*[^\s:\d.−-][^:]*?):\s*)?([-−]?\d*\.?\d+)(?:\s+|$)/g)].map((m) => ({ name: m[1]?.trim() ?? '', at: Number(m[2].replace('−', '-')) })) : []; }
  get format() { return this._format ?? (this.stops.includes(':') ? this._named ??= (v) => this.places.find((s) => s.name && Math.abs(s.at - v) < 1e-9)?.name ?? say(v, this) : undefined); }
  set format(f) { super.format = f; }
  get parts() {
    if (!this.ranged || this.mixed) return super.parts;
    const [a, b] = [this.low, this.high].map((v) => (this.format ? [this.format(v), ''] : write(v, this)));
    return [`${a[0]}${a[1] === b[1] || !a[1] ? '' : ` ${a[1]}`} – ${b[0]}`, b[1]];
  }
  get text() { return this.ranged && !this.mixed ? this.parts.filter(Boolean).join(' ') : super.text; }
  // The room its longest number takes, in `ch`. Of a range the unit is written once, where it is the same.
  letters() {
    const n = fixed(this, true), [a, b] = [this.min, this.max].map((v) => write(v, this)[1]);
    return this.ranged ? 2 * n + broad(' – ') - (a === b ? broad(say(this.max, this)) - broad(write(this.max, this)[0]) : 0) : n;
  }
  get rest() { return this.ranged ? this._first ?? this.value : super.rest; }
  get changed() { return !this.ranged && super.changed; }
  parse(text) {
    const named = this.places.find((s) => s.name && s.name.toLowerCase() === text.trim().toLowerCase());
    if (named) return named.at;
    if (!this.ranged) return super.parse(text);
    // 20 – 80, 20 to 80, 20-80.
    const two = text.split(/\s*[–;]\s*|\s+to\s+|\s+-\s+|(?<=\d)-(?=\d)/).map((t) => read(t, this)).sort((a, b) => a - b);
    return two.length === 2 && !two.some(Number.isNaN) ? new Ends(...two) : NaN;
  }

  clean(v, how) { return this.places.find((s) => Math.abs(s.at - v) < 1e-9)?.at ?? super.clean(v, how); }
  // A stop takes hold of what comes near it, and lets a careful hand go by.
  toPosition(p, how = {}) {
    const near = how.free || how.fine ? null : this.places.map((s) => ({ ...s, far: Math.abs(toPosition(s.at, this) - p) * this.inner() })).sort((a, b) => a.far - b.far)[0];
    this.live(near && near.far <= NEAR ? near.at : fromPosition(p, this), how);
  }
  byKey(e, type) {
    const all = this.places.map((s) => s.at).sort((a, b) => a - b), way = { PageUp: 1, PageDown: -1 }[e.key];
    if (!way || !all.length || this.disabled || e.metaKey || e.ctrlKey || e.altKey) return super.byKey(e, type);
    const v = this.value, to = way > 0 ? all.find((s) => s > v + 1e-9) : all.findLast((s) => s < v - 1e-9);
    if (to !== undefined) this.nudge(to);
    e.preventDefault(); e.stopPropagation();
    return true;
  }

  // From here to the drag: two ends. `end` is the one the keys and a number are for.
  inner() { return this.$('.track').clientWidth - this.$('.last').offsetWidth; }
  bounded(end, v) { return end === 'low' ? new Ends(Math.min(v, this.high - this.gap), this.high) : new Ends(this.low, Math.max(v, this.low + this.gap)); }
  live(v, how) {
    if (!this.ranged) { super.live(v, how); return; }
    const to = typeof v === 'object' ? v : this.bounded(this.end ?? 'high', this.clean(v, how));
    if (!same(to, this.value) || this.mixed) this.put(to);
  }
  put(v) {
    if (!this.ranged) { super.put(v); return; }
    this.sets(v); this.emit('input', { value: this.value });
  }
  change(v) { if (!this.ranged) { super.change(v); return; } if (this.disabled) return; this.begin(); this.live(v); this.commit(); }
  by(n) {
    if (!this.ranged) { super.by(n); return; }
    const v = this[this.end ?? 'high'];
    this.nudge(this.taper === 'linear' ? v + n * this.stride : fromPosition(toPosition(v, this) + n * 0.01, this), { fine: Math.abs(n) < 1 });
  }
  nudge(v, how) { this.inHand(this.end ?? 'high'); super.nudge(v, how); }
  takeAt(p, comes) {
    if (!this.ranged) return super.takeAt(p, comes);
    const [a, b] = [this.low, this.high].map((v) => toPosition(v, this)), t = this.$('.last').offsetWidth / this.inner();
    this.which = p > a + t && p < b - t ? 'both' : Math.abs(p - a) === Math.abs(p - b) ? (p < a ? 'low' : p > a ? 'high' : null) : Math.abs(p - a) < Math.abs(p - b) ? 'low' : 'high';
    this.inHand(this.which);
    if (this.which && this.which !== 'both') { this.point(this.which); if (comes) this.live(this.bounded(this.which, this.clean(fromPosition(p, this)))); }
    return [this.low, this.high];
  }
  goFrom(p0, d, how) {
    if (!this.ranged) { super.goFrom(p0, d, how); return; }
    // Two that lie on each other are parted by the way the hand goes.
    if (!this.which) { this.point(this.which = d < 0 ? 'low' : 'high'); this.inHand(this.which); }
    const [a, b] = p0.map((v) => toPosition(v, this)), at = (p) => this.clean(fromPosition(p, this), how);
    if (this.which !== 'both') { this.live(this.bounded(this.which, at((this.which === 'low' ? a : b) + d))); return; }
    d = clamp(d, -a, 1 - b);
    // What lies between them keeps its length, or on a curved range its ratio.
    const low = at(a + d);
    this.live(new Ends(low, this.taper === 'linear' ? clamp(Number((low + p0[1] - p0[0]).toPrecision(12)), this.min, this.max) : at(b + d)));
  }
  // The one that stays where it is does not look held.
  inHand(end) { this.$('.first').classList.toggle('stays', end === 'high'); this.$('.last').classList.toggle('stays', end === 'low'); }
  point(end) { this.end = end; this.$(end === 'low' ? '.first' : '.last').focus(softly); }

  // Not the arrow before it, which puts it back.
  focus(how) { this.drawn(); if (this._built) this.$('[tabindex="0"]')?.focus(how); }
  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<div class="line"><div class="track"><div class="rail"></div><div class="fill"></div><div class="ticks"></div><div class="thumb first"></div><div class="thumb last"></div></div><span class="state"></span>${typedHtml}<div class="ends"></div></div>`;
    this.$('.label').insertAdjacentHTML('afterbegin', '<span class="sign_"></span>');
    const track = this.$('.track'), number = this.$('.typed'), type = typed(this), [first, last] = this.shadowRoot.querySelectorAll('.thumb');
    const over = (g, el) => { const r = el.getBoundingClientRect(); return g.x0 >= r.x && g.x0 <= r.right; };
    // With `inside` the number stands over the line, which is dragged there too: only a click types.
    const onNumber = (g) => this.inside && over(g, number);
    along(this, track, {
      type, length: () => this.inner(), jumps: () => this.press !== 'take', words: onNumber,
      spot: (g) => (g.x0 - track.getBoundingClientRect().x - last.offsetWidth / 2) / this.inner(),
      beside: (g) => {
        if (onNumber(g)) return false;
        const far = (el) => { const r = el.getBoundingClientRect(); return (g.x0 - r.x - r.width / 2) / Math.max(8, r.width); };
        return this.ranged ? !(far(first) > 1 && far(last) < -1) && Math.min(Math.abs(far(first)), Math.abs(far(last))) > 1 : Math.abs(far(last)) > 1;
      },
    });
    first.addEventListener('focus', () => { this.end = 'low'; }); last.addEventListener('focus', () => { this.end = 'high'; });
    track.addEventListener('keydown', (e) => this.byKey(e, type));
    pulled(this, number);
    resets(this);
    this.turnsByWheel();
    tipped(this, '.name', '.track', '.why');
  }

  fit() {
    // Of a name that has no room for one letter and the dots, a sliver would stand there.
    const n = this.$('.name'); n.style.visibility = n.clientWidth < 16 && n.scrollWidth > n.clientWidth ? 'hidden' : '';
    aside(this);
  }

  draw() {
    const { ranged } = this, fill = this.$('.fill'), track = this.$('.track'), at = (v) => toPosition(v, this), [first, last] = this.shadowRoot.querySelectorAll('.thumb');
    const [a, b] = ranged ? [at(this.low), at(this.high)] : [this.position, at(this.zero)].sort((x, y) => x - y), p = this.mixed ? 0.5 : ranged ? b : this.position;
    track.classList.toggle('ranged', ranged);
    last.style.setProperty('--p', p.toFixed(4)); first.style.setProperty('--p', a.toFixed(4));
    fill.style.setProperty('--a', a.toFixed(4)); fill.style.setProperty('--b', b.toFixed(4));
    fill.classList.toggle('whole', !ranged && a === 0 && at(this.zero) === 0);
    const home = !ranged && this.default !== null && this.default > this.min && this.default < this.max ? [this.default] : [];
    const ticks = [...this.places.map((s) => s.at), ...Array.from({ length: this.ticks }, (_, i) => fromPosition(i / Math.max(1, this.ticks - 1), this))];
    const marks = [...ticks.map((v) => [v, '']), ...home.map((v) => [v, ' class="home"'])].map(([v, c]) => `<i${c} data-css="--p:${at(v).toFixed(4)}"></i>`).join('');
    if (this._marks !== marks) setHtml(this.$('.ticks'), this._marks = marks);
    this.$('.ends').innerHTML = this.ends ? words(this.ends).map((w) => `<span>${esc(w)}</span>`).join('') : '';
    if (this._icon !== this.icon) { this._icon = this.icon; this.$('.sign_').innerHTML = icon(this.icon); this.$('.label').classList.toggle('iconed', Boolean(this.icon)); if (this.icon) this.setAttribute('icon', this.icon); }
    this.$('.typed').style.setProperty('--n', this.letters()); this.$('.line').classList.toggle('front', this.front);
    // What moves it stands at its name, where it takes no room from the line.
    const state = this.$('.state'), [place, next] = this.bare || !this.label ? ['.line', '.typed'] : ['.label', '.dot'];
    if (state.parentNode !== this.$(place)) this.$(next).before(state);
    drawLabel(this); drawTyped(this); drawState(this); aside(this);
    // The line is the slider, or each of its two ends is one.
    if (ranged) {
      track.removeAttribute('role'); track.removeAttribute('tabindex');
      for (const [el, end, way, lo, hi] of [[first, 'low', 'from', this.min, this.high - this.gap], [last, 'high', 'to', this.low + this.gap, this.max]]) {
        el.setAttribute('role', 'slider'); this.aria(el); describe(el, notes(this));
        el.setAttribute('aria-label', `${named(this, this.name || 'Range')}, ${way}`);
        el.setAttribute('aria-valuemin', lo); el.setAttribute('aria-valuemax', hi); el.setAttribute('aria-valuenow', this[end]);
        el.setAttribute('aria-valuetext', this.mixed ? 'Mixed' : this.as(this[end]));
      }
    } else {
      for (const el of [first, last]) { el.removeAttribute('role'); el.removeAttribute('tabindex'); }
      track.setAttribute('role', 'slider'); this.aria(track); describe(track, notes(this));
    }
  }
}

// Whether a button of the pointer is down: what is said under a field waits until it
// is up, so that nothing moves from under a press.
let pressing = false;
if (typeof window !== 'undefined') for (const [type, is] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) window.addEventListener(type, () => { pressing = is; }, true);
export const afterPress = (fn) => { if (pressing) window.addEventListener('pointerup', () => setTimeout(fn), { once: true, capture: true }); else fn(); };
registerIcons({ 'keyframe-half': '<path d="M8 3l5 5-5 5-5-5z"/><path d="M8 3v10L3 8z" fill="currentColor"/>' });
// What stands in the diamond, what a press on it does, and what that is called.
const FRAMES = { none: ['keyframe', 'add', 'Add a keyframe'], between: ['keyframe-half', 'add', 'Add a keyframe'], here: ['keyframe-filled', 'remove', 'Remove the keyframe'] };

// A diamond with an arrow at each side, for what may move in time: a field has it, and a colour.
export const keysCss = `
    .step, .keys button { flex: none; display: grid; place-items: center; width: var(--pro-grip); height: 100%; color: var(--pro-muted); touch-action: manipulation; border-radius: calc(var(--pro-radius) - 1px); }
    @hover { :is(.step, .keys button):not([aria-disabled=true]):hover { background: var(--pro-raised); color: var(--pro-text); } } :is(.step, .keys button)[aria-disabled=true] { color: var(--pro-off); }
    :is(.step, .keys button):not([aria-disabled=true]):active { ${down} }
    .keys { flex: none; display: flex; height: var(--pro-row); } .keys .diamond { color: var(--pro-text); } .keys .diamond:is(.here, .between) { color: var(--pro-automation); } .keys .diamond[aria-disabled=true] { color: var(--pro-off); }`;
export const keysHtml = `<div class="keys" role="group" aria-label="Keyframes"><button data-do="previous" aria-label="Previous keyframe">${icon('left')}</button><button class="diamond"></button><button data-do="next" aria-label="Next keyframe">${icon('right')}</button></div>`;
export function wireKeys(host) {
  const keys = host.$('.keys');
  host._keys = roving(keys, { items: () => [...keys.children].filter((b) => !b.hidden), across: true, down: false, type: false });
  host._keys.at = 1;
  keys.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.getAttribute('aria-disabled') !== 'true') host.emit('keyframe', { do: b.dataset.do }); else if (!host.refuses()) host.emit('refused', { why: b.why }); });
}
export function drawKeys(host) {
  const keys = host.$('.keys'), { keyframe, disabled, keyframeEnds: ends, keyframeClear: clears } = host, [name, does, says] = FRAMES[keyframe] ?? FRAMES.none, is = [keyframe, disabled, ends, clears].join();
  keys.hidden = !keyframe;
  if (keys.hidden || host._frame === is) return;
  host._frame = is; if (clears && !keys.children[3]) keys.insertAdjacentHTML('beforeend', `<button data-do="clear" tabindex="-1" aria-label="Clear all keyframes">${icon('trash')}</button>`);
  const [before, diamond, after, clear] = keys.children; if (clear) clear.hidden = !clears;
  diamond.innerHTML = icon(name); diamond.className = `diamond${keyframe === 'none' ? '' : ` ${keyframe}`}`; diamond.dataset.do = does; diamond.setAttribute('aria-label', says);
  // At the first and the last one an arrow is off, and says why.
  const none = keyframe === 'none' && 'There are no keyframes yet', at = (end) => ends === end || ends === 'both';
  for (const [b, why] of [[before, none || (at('first') && 'There is none before this')], [diamond, ''], [after, none || (at('last') && 'There is none after this')], ...(clear ? [[clear, none]] : [])]) {
    b.why = why || ''; b.setAttribute('aria-disabled', disabled || Boolean(why)); b.dataset.proTip = `${b.getAttribute('aria-label')}|${b.why}`;
    describe(b, why);
  }
}

// A number that is dragged up, down, left or right, and typed into on a click.
export class ProField extends ValueElement {
  static focuses = true;
  static passes = true;
  static props = {
    ...ValueElement.props, min: -Infinity, max: Infinity, bare: false, short: '', note: '', speed: null, travel: null, axis: 'both',
    steps: false, whileTyping: false, controlled: false, allowed: '', chars: null, readonly: false, inherited: '', own: false, leaves: false, keyframe: '', keyframeEnds: '', keyframeClear: false, placeholder: '', wrong: '', state: '',
  };
  static says = 'Holds a number that is typed, or dragged like a knob.';
  static help = {
    mouse: [['Drag up or right', 'More'], ['Click', 'Type a number or a sum'], ['↑ ↓', 'A step'], byMouse[0], ['Double-click the name', byMouse[1][1], (el) => el.label && !el.bare], ['⌥ click', byMouse[1][1], (el) => !el.label || el.bare], byMouse[3]],
    finger: [['Slide sideways', 'More or less'], ['Hold, then drag', 'Up and down too'], ['Tap', 'Type'], ['Double-tap the name', byFinger[1][1], (el) => el.label && !el.bare]],
  };
  static css = sheet(`${row}${stateCss}${keysCss}
    :host { align-items: start; } .label { align-self: start; height: var(--pro-row); }
    :host([label]:not([bare])) { grid-template-columns: minmax(0, var(--pro-label)) minmax(min-content, 1fr); --in-row: 72u; } :host([label][steps]:not([bare])) { --in-row: 112u; }
    /* Beside a name its box begins where every control begins, and is as wide as the others and not as its row. Without that it fills what it stands in: a length is no number to grow by, so a box with a room does not. */ :host { --room: var(--pro-field-room, var(--in-row)); }
    .side { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--pro-gap); min-width: 0; }
    .box { position: relative; isolation: isolate; --beyond: calc((var(--pro-row) - var(--pro-grip)) / 2 - 1px) 0; flex: 1 1 auto; flex-grow: var(--room, 1); min-width: min(var(--room, 0px), 100%); max-width: 100%; display: flex; align-items: center; height: var(--pro-row); background: var(--pro-field); border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); touch-action: pan-y; cursor: ns-resize; } .box::before { content: ""; position: absolute; z-index: -1; inset: var(--beyond); } .box.x { cursor: ew-resize; } .box.y { touch-action: pan-x; }
    @hover { .box:hover { border-color: var(--pro-text); } } .box:has(input:focus) { border-color: var(--pro-accent); box-shadow: 0 0 0 1px var(--pro-accent); }
    .short { flex: none; padding-left: 6u; font-size: var(--pro-label-size); color: var(--pro-muted); } .short:empty { display: none; } .state { padding-left: 6u; }
    /* The figures begin at the front and what they are a number of follows them, so the field to type in is as wide as what stands in it: the same words, not seen, hold its room. */ .num { flex: 0 1 auto; display: grid; min-width: 0; height: 100%; align-items: center; font: var(--pro-number-size)/var(--pro-leading) var(--pro-figures); font-variant-numeric: tabular-nums; } .num > * { grid-area: 1 / 1; } .as { min-width: calc(1ch + 13u); padding: 0 7u 0 6u; overflow: hidden; white-space: pre; visibility: hidden; }
    input { width: 0; min-width: 100%; height: 100%; padding: 0 6u; border: 0; background: none; text-align: start; font: inherit; font-variant-numeric: inherit; letter-spacing: inherit; cursor: inherit; touch-action: inherit; outline: none; text-overflow: ellipsis; }
    .unit { flex: none; margin-left: -7u; padding: 0 6u 0 .35em; font: var(--pro-number-size)/var(--pro-leading) var(--pro-figures); } .unit.tight { padding-left: 0; } .unit:empty { display: none; } .unit:has(+ .action:not([hidden]), + .action + .step:not([hidden])) { padding-right: 2u; }
    /* The room beside a box that is as wide as its figures is the page's: a press and a pointer there are not the number's. */ :host(:state(fits)) { pointer-events: none; } :host(:state(fits)) :is(.label, .side > *) { pointer-events: auto; }
    .fits { flex: none; min-width: calc(var(--chars) * 1.05ch + 14u); font: var(--pro-number-size)/var(--pro-leading) var(--pro-figures); font-variant-numeric: tabular-nums; }
    :host([editing]) .box, .box.unset { cursor: text; } :host([editing]) input { -webkit-user-select: text; user-select: text; touch-action: auto; } :host([editing]) .num { font-size: max(var(--pro-number-size), var(--pro-type-size)); }
    :host(:not([editing])) .sign { display: none; } .sign { flex: none; border-right: 1px solid var(--pro-line); }
    input:focus-visible { outline: none; } input::selection { background: var(--pro-accent); color: var(--pro-on-accent); } input::placeholder { color: var(--pro-muted); opacity: 1; } .num:has(input:placeholder-shown:not([placeholder=""])) + .unit { display: none; }
    .less { border-right: 1px solid var(--pro-line); } .more { border-left: 1px solid var(--pro-line); } .less, .sign { border-start-end-radius: 0; border-end-end-radius: 0; } .more { border-start-start-radius: 0; border-end-start-radius: 0; }
    .sets { flex: none; display: grid; place-items: center; width: var(--pro-grip); height: 100%; } .sets:not([hidden]) ~ .short { padding-left: 0; } .sets i { display: grid; place-items: center; width: 14u; height: 14u; border-radius: 3u; box-shadow: inset 0 0 0 1px var(--pro-edge); color: var(--pro-on-accent); } .sets .icon { width: 10u; height: 10u; stroke-width: 2.5; } .sets[aria-checked=true] i { background: var(--pro-accent); box-shadow: none; } @hover { .sets[aria-checked=false]:hover i { box-shadow: inset 0 0 0 1px var(--pro-text); } }
    :host([steps]) :is(.num, .unit) { margin-inline: auto; } :host([steps]) .num:has(+ .unit:not(:empty)) { margin-inline-end: 0; } :host([steps]) .unit { margin-inline-start: -7u; padding-right: 6u; }
    .note { flex: 0 1 auto; min-width: 0; padding-inline-start: 3u; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--pro-label-size); color: var(--pro-muted); } .note:empty { display: none; }
    .action { flex: none; margin-inline-start: auto; display: flex; align-items: center; } .under { flex: 1 0 100%; display: grid; grid-template-columns: var(--pro-icon) minmax(0, 1fr); gap: var(--pro-gap); padding: 3u 0; font-size: var(--pro-label-size); line-height: var(--pro-leading); color: var(--pro-muted); } .under:empty { display: none; } .under.bad { color: var(--pro-danger); }
    :host(:state(driven):not([held], [editing], [mixed])) .box:not(.wrong) input { color: var(--pro-automation); }
    .lent .num { font-style: italic; } .lent input { color: var(--pro-muted); } :host([mixed]:not([editing])) input { color: var(--pro-muted); }
    .box.wrong, .box.wrong:has(input:focus) { border-color: var(--pro-danger); box-shadow: 0 0 0 1px var(--pro-danger); } .wrong input { color: var(--pro-danger); }
    .box.held, :host([held]:not([editing])) .box:not(.wrong) { border-color: var(--pro-accent); } :host([held]:not([editing])) input { font-weight: 600; }
    :host([readonly]) .box { background: none; border-color: transparent; cursor: text; } :host([readonly]) input { -webkit-user-select: text; user-select: text; }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) .box { border-color: var(--pro-line); background: none; cursor: default; } :host([disabled]) :is(.unit, .short, .note, input) { color: var(--pro-off); }
    :host([disabled]) .sets i { box-shadow: inset 0 0 0 1px var(--pro-line); } :host([disabled]) .sets[aria-checked=true] i { background: var(--pro-line); color: var(--pro-muted); }
    /* It is reached to be read, also where it cannot be set. */ :host(:is([readonly], [disabled])) .box:has(input:focus) { border-color: var(--pro-accent); }
  `);

  // The numbers it may be, and no others.
  get list() { return this.allowed.split(/[\s,]+/).filter(Boolean).map(Number).sort((a, b) => a - b); }
  touch() { const l = this.allowed && this.list; if (l) Object.assign(this._p, { min: l[0], max: l.at(-1), whole: true }); super.touch(); }
  clean(v, how) { return this.allowed ? this.list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) : super.clean(v, how); }

  // A value that comes from elsewhere, until one is set here. Put back, there is none here
  // again. With `leaves` a small box at its front says which of the two it is: ticked, this
  // sets the value, and else it leaves what is there as it is.
  get follows() { return this.leaves || Boolean(this.inherited); }
  get lent() { return this.follows && !this.own; }
  get told() { return this.lent ? null : super.told; }
  get changed() { return this.inherited ? this.own : !this.lent && super.changed; }
  get rest() { return this.inherited ? this.default ?? this._lent ?? this.value : super.rest; }
  begin() { if (this.lent) this._lent = this.value; super.begin(); }
  put(v) { if (this.follows && !this.controlled) this.own = true; super.put(v); }
  change(v, how) { if (this.lent && !this.disabled && this.clean(v) === this.value) { this.begin(); this.put(this.value); this.commit(); } else super.change(v, how); }
  // The page's own way to read what was typed, for what the element cannot know: a number, which
  // is then taken as it is, or in words why it is not taken. A function, so it is no attribute.
  get read() { return this._read; } set read(fn) { this._read = fn; this.touch(); }
  taken(text) { const v = this.parse(text); return this.read?.(text, v) ?? v; }
  // With a `placeholder` a field can be empty, which is `null`.
  get empties() { return this.placeholder !== ''; }
  // Where the app keeps the number, an empty one has none that a drag could go on from: a press there is for typing.
  get unset() { return this.controlled && this.mixed && this.empties; }
  empty() { this.begin(); if (this.controlled) super.put(null); else this.restore(null); }
  // `format` writes the number, and its unit stands behind it as it does without one.
  get behind() { return this.format && !/^(time|clock|bars|pan)$/.test(this.unit) ? this.unit : ''; }
  as(v) { const said = super.as(v), u = this.behind; return !u || said.endsWith(u) ? said : `${said}${/^[%°×]$/.test(u) ? '' : ' '}${u}`; }
  get parts() {
    if (this.mixed && this.empties) return [this.placeholder, ''];
    const [n, u] = super.parts; return [n, u || (this.mixed || n.endsWith(this.behind) ? '' : this.behind)];
  }
  get text() { return this.mixed && this.empties ? this.placeholder : super.text; }
  lend() { if (this.controlled) { super.put(null); return; } this.put(this.inherited ? this.rest : this.value); this.own = false; }
  focus(how) { this.drawn(); if (this._built) this.$('input').focus(how); } // Not the box before it.
  leave_() { this.begin(); this.lend(); this.commit(); }
  reset() { if (!this.inherited) { super.reset(); return; } if (!this.disabled && this.own) this.leave_(); }
  restore(v) { if (v === null && this.follows) this.lend(); else super.restore(v); }
  done(back) { const lent = this.follows && this._from === null; super.done(back); if (back && lent) { this.mixed = false; this.own = false; } }

  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<div class="side"><div class="box" part="box"><button class="sets" role="checkbox"><i>${icon('check')}</i></button><button class="step less" tabindex="-1" aria-label="Less">${icon('minus')}</button><span class="short"></span><span class="state"></span><span class="num"><span class="as" aria-hidden="true"></span><input type="text" enterkeyhint="done" autocomplete="off" spellcheck="false" role="spinbutton"></span><span class="unit"></span><span class="action" hidden><slot name="action"></slot></span><button class="step more" tabindex="-1" aria-label="More">${icon('plus')}</button></div><span class="note"></span>
      ${keysHtml}<div class="under" role="alert"></div></div>`;
    const input = this.$('input'), box = this.$('.box'), inBox = (g, sel) => g.path.some((n) => n.matches?.(sel));
    this.$('.num').before(signFor(input));
    const wrong = (is) => { box.classList.toggle('wrong', is); input.setAttribute('aria-invalid', is); };
    const shown = () => (this.mixed ? '' : this.parts[0].replace('−', '-'));
    const open = () => {
      if (this.disabled || this.readonly) return;
      this.editing = true; this.toggleAttribute('editing', true);
      input._was = input.value = shown(); this.room(); input.select();
    };
    const close = (keep) => {
      if (!this.editing) return false;
      const text = input.value.trim(), is = keep && text && text !== shown(), got = is ? this.taken(text) : NaN, v = typeof got === 'string' ? NaN : got, emptied = keep && !text && this.empties && !this.mixed;
      this.editing = false; this._typed = true;
      if (!keep) this.cancel(); else if (!Number.isNaN(v)) this.change(v, { fine: true, free: Boolean(this.read) }); else { if (emptied) this.empty(); this.commit(); }
      this._typed = false;
      if (!is) this.under(''); else if (typeof got === 'string') this.under(got, true); else if (Number.isNaN(v)) this.tellUnreadable(text); else this.tellIfElsewhere(v);
      this.draw(); return !is || !Number.isNaN(v);
    };
    this.mark = wrong;
    const free = () => { box.classList.remove('held'); readout.hide(); };
    let at = 0;
    // A finger moves it sideways at once. Held still for a moment it goes up and
    // down too, which until then scrolls the page.
    drag(box, {
      swipe: () => (this.axis === 'y' ? 'x' : 'y'),
      start: (g) => {
        if (inBox(g, 'button, .action') || this.editing || this.readonly || this.unset || this.refuses()) return false;
        at = this.allowed ? this.list.indexOf(this.clean(this.value)) : this.taper === 'linear' ? this.value : this.position; this.begin();
      },
      taken: (g) => { box.classList.add('held'); readout.at(g, this.text); },
      // Up and right are more. A curved range moves along its travel instead.
      // Past an end nothing is counted, so the way back answers at once.
      move: (g) => {
        const far = (this.axis === 'y' ? 0 : g.stepX) - (this.axis === 'x' ? 0 : g.stepY);
        if (this.allowed) { at = clamp(at + far / 16, 0, this.list.length - 1); this.live(this.list[Math.round(at)]); }
        else if (this.taper === 'linear') { at = clamp(at + far / this.pace * (this.step || 1), this.min, this.max); this.live(at, g); }
        else { at = clamp(at + far / (this.travel ?? TRAVEL * 2), 0, 1); this.toPosition(at, g); }
        if (g.touch) readout.at(g, this.text);
      },
      end: () => { free(); this.commit(); },
      cancel: () => { free(); this.cancel(); },
      // Safari looks at the size of the text as it goes in, so it is set first.
      click: (g) => { free(); this.done(); if (g.event.altKey) this.reset(); else if (!g.held) { this.toggleAttribute('editing', true); input.focus(); } },
    });
    for (const [sel, n] of [['.less', -1], ['.more', 1]]) this.presses(this.$(sel), n, input);
    // The press must not put the cursor in: only a click that was no drag does.
    // Beside the figures the box is still the field: a press there leaves the cursor in, at their end.
    box.addEventListener('mousedown', (e) => {
      if (!this.editing) { if (!this.readonly && !this.unset) e.preventDefault(); return; }
      if (e.target.matches('.box, .unit, .short')) { e.preventDefault(); const end = e.target.matches('.short') ? 0 : input.value.length; input.setSelectionRange(end, end); }
    });
    input.addEventListener('focus', open);
    input.addEventListener('blur', () => close(true));
    input.addEventListener('input', (e) => {
      e.stopPropagation(); this.room();
      // Out of its range it is marked and not told. Where one letter more may bring it in, as
      // in 1 of 120, that waits until the hand rests, and what is wrong with it does too.
      const v = this.parse(input.value), own = Number.isNaN(v) ? v : this.taken(input.value), why = typeof own === 'string' ? own : this.end(v), soon = why && (typeof own === 'string' || (v < 0 ? v > this.max : v < this.min));
      wrong(input.value.trim() !== '' && (why ? !soon : Number.isNaN(v)));
      if (this._says) this.under('');
      clearTimeout(this._under); if (why) this._under = setTimeout(() => { wrong(true); this.under(why, true); }, 600);
      if (this.whileTyping && !why && !Number.isNaN(v)) { this.begin(); this.live(v, { fine: true }); }
    });
    input.addEventListener('change', (e) => e.stopPropagation());
    input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (!this.editing || e.metaKey || e.ctrlKey || /^(Tab|F\d+)$/.test(e.key)) return;
      if (e.key === 'Escape' && this._from === undefined && input.value === shown()) return; // With nothing to drop it is the page's.
      e.stopPropagation(); // What is typed is not a key of the page.
      // Kept, it is sent as from any field, where a button of its form sends that.
      // The form may close and give the focus back, and the browser would press what has it then.
      if (e.key === 'Enter') { e.preventDefault(); const read = close(true); open(); if (read && !e.repeat && !this.disabled) sends(this.form); }
      else if (e.key === 'Escape') { e.preventDefault(); close(false); input.blur(); }
      else if (/^(Arrow(Up|Down)|Page(Up|Down))$/.test(e.key)) {
        const v = this.parse(input.value);
        if (!Number.isNaN(v) && input.value.trim() !== shown()) { this.begin(); this.live(v); }
        if (valueKeys(e, { by: (n) => this.by(n) })) { wrong(false); open(); }
      }
    });
    wireKeys(this);
    this.$('.sets').addEventListener('click', () => { if (this.refuses()) return; if (this.own) this.leave_(); else this.change(this.value); });
    this.$('slot').addEventListener('slotchange', () => { this.$('.action').hidden = !this.$('slot').assignedElements().length; });
    resets(this);
    this.turnsByWheel(() => this.editing && open());
    tipped(this, '.name', 'input');
    this.hear(window, 'click', (e) => { if (this._says && !e.composedPath().includes(this)) this.under(''); }, true);
  }

  // A button at an end: one step, and after a moment many, all of them one change.
  presses(button, n, input) {
    let timer = 0;
    const stop = (how) => () => { clearTimeout(timer); this[how](); };
    const off = () => button.getAttribute('aria-disabled') === 'true';
    drag(button, {
      swipe: 'both',
      start: () => {
        if (this.editing) input.blur();
        if (this.refuses() || off()) return false;
        const go = (wait) => { this.live(this.stepped(n)); timer = setTimeout(() => go(60), wait); };
        this.begin(); go(400);
      },
      end: stop('commit'), click: stop('commit'), cancel: stop('cancel'),
    });
  }
  stepped(n) { const l = this.allowed && this.list; return l ? l[clamp(l.indexOf(this.clean(this.value)) + n, 0, l.length - 1)] : this.value + n * this.stride; }
  by(n) {
    if (!this.allowed) { super.by(n); return; }
    const k = this.wholes(n);
    this.nudge(k ? this.stepped(k) : this.value);
  }

  // One line under the field on what became of what was typed: until the next number,
  // a press elsewhere or six seconds.
  under(text, bad = false) {
    clearTimeout(this._under);
    if (!text) { this._says = ''; this.draw(); return; }
    afterPress(() => {
      this._says = text; this._bad = bad; this._saidAt = this.value; this.draw();
      clearTimeout(this._under); if (!this.editing) this._under = setTimeout(() => this.under(''), 6000);
    });
  }
  tellUnreadable(text) {
    const what = /^(time|clock|bars)$/.test(this.unit) ? 'time' : 'number';
    this.under(`"${text.length > 16 ? `${text.slice(0, 15)}…` : text}" is not a ${what}, so nothing changed. Type one, like ${write(this.lent || this.mixed ? this.rest : this.value, this)[0]}.`, true);
  }
  end(v) { return v > this.max ? `${this.as(this.max)} is the most.` : v < this.min ? `${this.as(this.min)} is the least.` : ''; }
  tellIfElsewhere(v) { this.under(this.allowed && !this.list.includes(v) ? `${this.as(this.clean(v))} is the nearest it can be.` : this.end(v)); }
  disconnectedCallback() { clearTimeout(this._under); super.disconnectedCallback(); }

  // An arrow is one step here, however long the range.
  get stride() { return this.step || 1; }
  get pace() { const step = this.step || 1; return this.speed ?? (this.travel ? this.travel * step / (this.max - this.min) || 2 : paceOf(step, this.min, this.max)); }

  // The words that hold the room of what stands in the field.
  room() { const as = this.$('.as'), { value, placeholder } = this.$('input'), text = value || placeholder; if (as.textContent !== text) as.textContent = text; }
  draw() {
    const input = this.$('input'), box = this.$('.box'), [number, unit] = this.parts;
    // What was not taken is over once another number stands here, as after an undo.
    if (this._says && this._bad && this.value !== this._saidAt && (!this.editing || input._was === input.value)) { clearTimeout(this._under); this._says = ''; this.mark(false); }
    const says = this.wrong || this._says || '', bad = Boolean(this.wrong) || (Boolean(says) && this._bad);
    // Also under the caret, as long as nothing is typed: an undo there is seen, and not taken back as the field is left.
    if (!this.editing || input._was === input.value) {
      const text = !this.editing ? number : this.mixed ? '' : number.replace('−', '-'), other = input.value !== text;
      input._was = text; if (other) { input.value = text; if (this.editing) input.select(); }
    }
    this.toggleAttribute('editing', Boolean(this.editing));
    input.inputMode = padFor(this); input.placeholder = this.placeholder; this.room();
    const u = this.$('.unit'); if (u.textContent !== unit) u.textContent = unit; u.classList.toggle('tight', /^[%°×]$/.test(unit));
    this.$('.short').textContent = this.short; this.$('.note').textContent = this.note;
    this.$('.sign').hidden = this.min >= 0;
    box.classList.toggle('lent', this.lent); box.classList.toggle('unset', this.unset); box.classList.toggle('fits', this.chars !== null); inState(this, 'fits', this.chars !== null); box.classList.toggle('x', this.axis === 'x'); box.classList.toggle('y', this.axis === 'y');
    box.style.setProperty('--chars', (this.chars ?? 0) + unit.length);
    for (const [sel, end] of [['.less', this.min], ['.more', this.max]]) { const b = this.$(sel); b.hidden = !this.steps || this.readonly; b.setAttribute('aria-disabled', this.disabled || (!this.mixed && this.value === end)); }
    drawLabel(this); drawState(this); drawKeys(this);
    const sets = this.$('.sets'); sets.hidden = !this.leaves; sets.setAttribute('aria-checked', this.own); sets.firstElementChild.firstElementChild.style.visibility = this.own ? '' : 'hidden'; sets.setAttribute('aria-label', `Set ${this.label}`); this.standing(sets); sets.dataset.proTip = this.own ? `Set|This sets it. A press leaves it as it is.` : 'Left as it is|A press sets it.';
    const under = this.$('.under'), html = says ? `${bad ? signOf('warning') : icon('info')}<span>${esc(says)}</span>` : '';
    if (this._html !== html) under.innerHTML = this._html = html;
    under.classList.toggle('bad', bad);
    if (!this.editing || this.wrong) this.mark(bad || isSaid(this, 'aria-invalid'));
    input.readOnly = this.disabled || this.readonly;
    this.aria(input); passOn(this, input, notes(this));
    input.setAttribute('aria-readonly', this.readonly);
    if (!Number.isFinite(this.min)) input.removeAttribute('aria-valuemin');
    if (!Number.isFinite(this.max)) input.removeAttribute('aria-valuemax');
  }
}

const TRAIL = 500; // Milliseconds.
const turn = (deg) => { const a = ((deg + 180) % 360 + 360) % 360 - 180; return a === -180 ? 180 : a; };
const tidy = (n) => Number(n.toPrecision(12)) || 0;
// Two numbers under one pointer. A `round` one holds an angle, 0 at the top, and how
// far from the middle.
export class ProPad extends ProElement {
  static formAssociated = true;
  static focuses = true;
  static props = {
    label: '', name: '', x: 0, y: 0, minX: -100, maxX: 100, minY: -100, maxY: 100, step: 1, stepX: null, stepY: null, unit: '', unitX: '', unitY: '', digits: null,
    labelX: '', labelY: '', defaultX: null, defaultY: null, press: 'jump', ends: '', round: false, angle: 0, distance: 0, trail: false, state: '', mixed: false, disabled: false, why: '',
  };
  static says = 'Holds two numbers at once: a point that is moved over a plane.';
  static help = {
    mouse: [['Press', 'The point comes there'], ['Drag', 'Moves it'], ['← → ↑ ↓', 'A step'], ...byMouse, [FREE, 'No steps']],
    finger: [['Press', 'The point comes there'], ['Drag', 'Moves it'], ...byFinger],
  };
  static css = [typedCss, sheet(`${stateCss}
    :host { display: block; min-width: 0; }
    /* A number has room for its longest beside it, so what lies between the two may be little: the name wraps later. It stands
       further from the first of them than that does from its number, or the two names are read as one. */
    .head, .two { display: flex; flex-wrap: wrap; align-items: center; min-height: var(--pro-small); } .head { column-gap: 8u; margin-bottom: 2u; } .head .state { margin-left: -4u; } .head .label { flex: 0 1 auto; max-width: 100%; } .two { flex: none; max-width: 100%; gap: calc(var(--pro-grip) - var(--pro-small)) 2u; margin-left: auto; }
    .one { flex: none; display: flex; align-items: center; } .axis { font-size: var(--pro-label-size); color: var(--pro-muted); } .typed { z-index: 1; min-width: calc(var(--n) * 1ch + 8u); justify-content: flex-start; }
    .pad { position: relative; height: var(--pro-pad-height, 120u); background: var(--pro-sunken); border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); cursor: crosshair; touch-action: none; overflow: hidden; isolation: isolate; } @hover { .pad:hover { border-color: var(--pro-text); } } :host([held]) .pad { border-color: var(--pro-accent); }
    .pad.round { width: var(--pro-pad-height, 120u); margin: 0 auto; border-radius: 50%; } .pad:has(:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: 1px; }
    .area { position: absolute; inset: 9u; } .area > * { position: absolute; }
    .rest { background: var(--pro-line); } .rest.v { left: calc(100% * var(--rx)); top: -9u; bottom: -9u; width: 1px; } .rest.h { top: calc(100% * var(--ry)); left: -9u; right: -9u; height: 1px; }
    .now { background: var(--mover); opacity: .45; } .now.v { left: calc(100% * var(--px)); top: -9u; bottom: -9u; width: 1px; } .now.h { top: calc(100% * var(--py)); left: -9u; right: -9u; height: 1px; } .ray { display: none; }
    .round .now { display: none; } .round .ray { display: block; left: 50%; bottom: 50%; width: 1px; height: calc(50% * var(--far)); background: var(--mover); opacity: .45; transform-origin: bottom; transform: rotate(var(--turn)); }
    .dot { left: calc(100% * var(--px)); top: calc(100% * var(--py)); z-index: 1; width: 16u; height: 16u; margin: -8u; border-radius: 50%; background: var(--mover); border: 2px solid var(--pro-text); }
    :host([held]) .dot { border-color: var(--pro-accent); background: var(--pro-text); } .trail { inset: 0; }
    .end { font: var(--pro-hint-size)/1.2 var(--pro-font); color: var(--pro-muted); white-space: nowrap; pointer-events: none; } .end:empty { display: none; }
    .end { position: absolute; } .end.l { left: 5u; top: 50%; translate: 0 -50%; } .end.r { right: 5u; top: 50%; translate: 0 -50%; } .end.b { bottom: 3u; left: 50%; translate: -50%; } .end.t { top: 3u; left: 50%; translate: -50%; } .end { background: var(--pro-sunken); padding: 0 2u; }
    .hand { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    :host([mixed]) :is(.now, .ray) { display: none; } :host([mixed]) .dot { background: var(--pro-ground); border: 1px dashed var(--pro-edge); }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) :is(.axis, .end) { color: var(--pro-off); } :host([disabled]) .pad { cursor: default; border-color: var(--pro-line); } :host([disabled]) .dot { background: var(--pro-off); border-color: var(--pro-line); } :host([disabled]) :is(.now, .ray) { background: var(--pro-off); }
  `)];

  disconnectedCallback() { super.disconnectedCallback(); this.done(); }
  formResetCallback() { this.value = this.rest; }
  get formValue() { return `${this.x},${this.y}`; }
  get formState() { return this.mixed ? null : this.formValue; }
  formStateRestoreCallback(kept) { const [x, y] = kept.split(','); super.formStateRestoreCallback({ x, y }); }

  // What was set last counts, the place or the angle, and the other one follows from it.
  half(k) { return (this[`max${k}`] - this[`min${k}`]) / 2; }
  polar() {
    const p = this._p;
    if (this._turned) return p;
    const nx = (p.x - this.minX) / (this.half('X') || 1) - 1, ny = (p.y - this.minY) / (this.half('Y') || 1) - 1, far = Math.hypot(nx, ny);
    return { distance: tidy(Math.min(1, far)), angle: far > 1e-9 ? tidy(Math.atan2(nx, ny) * 180 / Math.PI) : p.angle };
  }
  flat() {
    const { x, y, angle, distance } = this._p, a = angle * Math.PI / 180;
    return this._turned ? { x: tidy(this.minX + this.half('X') * (1 + Math.sin(a) * distance)), y: tidy(this.minY + this.half('Y') * (1 + Math.cos(a) * distance)) } : { x, y };
  }
  aside(k, v, to) {
    v = Number(v);
    if (Number.isNaN(v) || this[k] === v) return;
    // What the app sets under the hand waits until it lets go.
    if (this._from !== undefined && !this._live) { if (!this._wait) { (this._aside ??= {})[k] = v; return; } this.done(); }
    Object.assign(this._p, to(), { [k]: v }); this._turned = to !== this._flat; this.touch();
  }
  _flat = () => this.flat();
  _polar = () => this.polar();
  get x() { return this.flat().x; } set x(v) { this.aside('x', v, this._flat); }
  get y() { return this.flat().y; } set y(v) { this.aside('y', v, this._flat); }
  get angle() { return this.polar().angle; } set angle(v) { this.aside('angle', turn(Number(v)), this._polar); }
  get distance() { return this.polar().distance; } set distance(v) { this.aside('distance', clamp(Number(v), 0, 1), this._polar); }
  get value() { return this.round ? { x: this.x, y: this.y, angle: this.angle, distance: this.distance } : { x: this.x, y: this.y }; }
  set value(v) { if (v && typeof v === 'object') for (const k of 'angle' in v ? ['angle', 'distance'] : ['x', 'y']) if (k in v) this[k] = v[k]; }
  get rest() { const f = this._first ?? this.value; return this.defaultX === null && this.defaultY === null ? f : { x: this.defaultX ?? f.x, y: this.defaultY ?? f.y }; }
  get told() { return this.mixed ? null : this.value; }
  get handled() { return this.told; }

  // The two it holds, each as one number with its range: what goes sideways, and what goes up.
  axis(i) {
    if (this.round) return [{ key: 'angle', says: this.labelX || 'Angle', min: -180, max: 180, step: 1, unit: 'deg', signed: true }, { key: 'distance', says: this.labelY || 'Distance', min: 0, max: 1, step: 0.01 }][i];
    const K = 'XY'[i];
    return { key: 'xy'[i], says: this[`label${K}`] || K, min: this[`min${K}`], max: this[`max${K}`], step: this[`step${K}`] ?? this.step, unit: this[`unit${K}`] || this.unit, digits: this.digits };
  }
  // What one of the two is called where the other is not beside it.
  called(i) { return [named(this), this.axis(i).says].filter(Boolean).join(', '); }
  get text() { return this.mixed ? 'Mixed' : [0, 1].map((i) => { const a = this.axis(i); return `${a.says} ${say(this[a.key], a)}`; }).join('  '); }
  clean(i, v, { fine, free } = {}) {
    const a = this.axis(i);
    if (a.key === 'angle') v = turn(v);
    return clamp(snapTo(v, part(a.step, free ? 0.001 : fine ? FINE : 1), offset(a.min, a.step)), a.min, a.max);
  }

  begin() { this._wait = clearTimeout(this._wait); this._run?.end(); if (this._from !== undefined) return; this._from = this.told; this._start = this.value; this.take(); }
  // Moves to where either or both of the two are given.
  live(to, how) {
    const next = Object.fromEntries([0, 1].map((i) => [this.axis(i).key, i]).filter(([k]) => k in to).map(([k, i]) => [k, this.clean(i, to[k], how)]));
    if (!this.mixed && Object.entries(next).every(([k, v]) => this[k] === v)) return;
    this.put(next);
  }
  sets(v) { this._live = true; this.mixed = false; this.value = v; this._live = false; this.leaves(); }
  put(v) { this.sets(v); this.emit('input', { value: this.value }); }
  done(back) {
    this._wait = clearTimeout(this._wait);
    const from = this._from;
    if (from === undefined) return;
    this._from = undefined;
    const to = this.told, moved = JSON.stringify(from) !== JSON.stringify(to), aside = this._aside;
    this._aside = undefined;
    if (moved && back) { this.sets(this._start); this.restore(from); } else if (moved) this.emit('change', { from, to });
    this.leave();
    if (aside && (back || !moved)) this.value = aside;
  }
  change(v) { if (this.disabled) return; this.begin(); this.live(v, { fine: true }); this.done(); }
  reset() { if (this.disabled) return; const r = this.rest; this.begin(); if (this.mixed || JSON.stringify(r) !== JSON.stringify(this.value)) this.put(r); this.done(); }
  restore(v) { if (v === null) { this.mixed = true; this.emit('input', { value: null }); } else this.put(v); }
  // One of the two by keys. A run of them is one change.
  nudge(i, by, how) { const k = this.axis(i).key; this.run(this.told, (was) => { const to = this.told; if (JSON.stringify(was) !== JSON.stringify(to)) this.emit('change', { from: was, to }); }); this.live({ [k]: this[k] + by }, how); }

  build() {
    const one = (k) => `<span class="one ${k}"><span class="axis"></span>${typedHtml}</span>`, hand = (k) => `<span class="hand ${k}" role="slider"></span>`;
    this.shadowRoot.innerHTML = `<div class="head"><span class="label"></span><span class="state"></span><span class="two">${one('x')}${one('y')}</span></div>
      <div class="pad" role="group" aria-roledescription="two-way pad"><div class="area"><i class="rest v"></i><i class="rest h"></i><i class="now v"></i><i class="now h"></i><i class="ray"></i><div class="trail" hidden></div><i class="dot"></i></div>${['l', 'r', 'b', 't'].map((k) => `<span class="end ${k}"></span>`).join('')}${hand('x')}${hand('y')}</div>`;
    const pad = this.$('.pad'), area = this.$('.area'), hands = [this.$('.hand.x'), this.$('.hand.y')];
    let p, came = false;
    // From 0 to 1, from the left and from the foot.
    const at = (x, y) => { const r = area.getBoundingClientRect(); return { x: (x - r.x) / r.width, y: 1 - (y - r.y) / r.height, w: r.width, h: r.height }; };
    const here = () => ({ x: toPosition(this.x, { min: this.minX, max: this.maxX }), y: toPosition(this.y, { min: this.minY, max: this.maxY }) });
    const go = (q, how) => {
      const { w, h } = at(0, 0);
      if (this.round) {
        const x = q.x * 2 - 1, y = q.y * 2 - 1, far = Math.min(1, Math.hypot(x, y));
        this.live(far * w / 2 < NEAR && !how?.free && !how?.fine ? { distance: 0 } : { angle: Math.atan2(x, y) * 180 / Math.PI, distance: far }, how);
        return;
      }
      // The lines it rests on take hold of it.
      const r = this.rest, to = {};
      for (const [k, K, long] of [['x', 'X', w], ['y', 'Y', h]]) {
        const range = { min: this[`min${K}`], max: this[`max${K}`] }, line = toPosition(r[k], range);
        to[k] = !how?.free && !how?.fine && Math.abs(line - q[k]) * long <= NEAR ? r[k] : fromPosition(q[k], range);
      }
      this.live(to, how);
    };
    drag(pad, {
      slop: 0,
      start: (g) => {
        if (this.refuses()) return false;
        came = this.press !== 'take';
        this.begin();
        if (came) go(at(g.x0, g.y0), g);
        p = here(); if (came) { const q = at(g.x0, g.y0); p = { x: q.x, y: q.y }; }
        this.point(0, false);
      },
      move: (g) => { const { w, h } = at(0, 0); go({ x: p.x + g.dx / w, y: p.y - g.dy / h }, g); if (g.touch) readout.at(g, this.text); },
      end: () => { readout.hide(); this.done(); },
      cancel: () => { readout.hide(); this.done(true); },
      click: () => {
        // It waits for a second click, as on a slider: both are one change.
        if (came) this._wait = setTimeout(() => this.done(), TWICE); else this.done();
      },
      double: () => this.reset(),
    });
    pad.addEventListener('keydown', (e) => {
      if (this.disabled) return;
      const i = hands.indexOf(e.target) === 1 ? 1 : 0, step = (k) => this.axis(k).step, one = e.shiftKey ? FINE : 1, how = { fine: e.shiftKey };
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        // A reader hears the number of the one that has the focus, so the focus goes along.
        const k = /Up|Down/.test(e.key) ? 1 : 0;
        this.point(k); this.nudge(k, step(k) * one * (/Up|Right/.test(e.key) ? 1 : -1), how);
        e.preventDefault(); e.stopPropagation(); return;
      }
      const ends = this.round ? 1 : 0;
      valueKeys(e, { by: (n) => { this.point(1); this.nudge(1, n * step(1)); }, to: (end) => { this.point(ends); this.nudge(ends, end === 'min' ? -Infinity : Infinity); }, reset: () => this.reset(), type: (first) => this.writes[i](first) });
    });
    // Each number in the head is typed as any other here is.
    this.writes = hands.map((el, i) => {
      const host = this, box = this.$(`.one.${'xy'[i]} .typed`);
      const write_ = typed({
        $: (sel) => (sel === '.typed' ? box : el), get disabled() { return host.disabled; }, get mixed() { return host.mixed; }, get label() { return host.called(i); }, get min() { return host.axis(i).min; }, get unit() { return host.axis(i).unit; },
        get parts() { return write(host[host.axis(i).key], host.axis(i)); }, parse: (t) => read(t, host.axis(i)), change: (v) => host.change({ [host.axis(i).key]: v }),
      });
      return write_;
    });
    this.$('.head').addEventListener('keydown', (e) => {
      const i = [0, 1].find((k) => this.$(`.one.${'xy'[k]}`).contains(e.target));
      if (e.key === 'Tab' && i !== undefined && i === (e.shiftKey ? 1 : 0)) { e.preventDefault(); e.stopPropagation(); this.writes[1 - i](); }
    }, true);
    tipped(this, '.label', '.pad');
  }
  // The two sliders are one stop for Tab: the one that was moved last.
  point(i, keys = true) { this._hand = i; const el = this.$(i ? '.hand.y' : '.hand.x'); el.tabIndex = 0; el.focus({ preventScroll: true, focusVisible: keys }); this.$(i ? '.hand.x' : '.hand.y').tabIndex = -1; }

  // Where it has been in the last half second, for as long as it moves.
  leaves() {
    if (!this.trail || calm()) return;
    const box = this.$('.trail');
    box.hidden = false; this._been ??= [];
    this._been.push([performance.now(), ...this.spot()]);
    this._trail ??= (() => { const c = canvas(box, { draw: (ctx, { w, h, colour, now }) => {
      const been = this._been = this._been.filter(([t]) => now - t < TRAIL);
      if (!been.length) { this._trail.live(false); box.hidden = true; }
      ctx.strokeStyle = colour('accent'); ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = 1; i < been.length; i += 1) { ctx.globalAlpha = Math.max(0, 1 - (now - been[i][0]) / TRAIL) * 0.8; ctx.beginPath(); ctx.moveTo(been[i - 1][1] * w, been[i - 1][2] * h); ctx.lineTo(been[i][1] * w, been[i][2] * h); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } }); box.append(c.el); return c; })();
    this._trail.live(true);
  }
  // Where it stands in its place, from the left and from the top.
  spot({ x, y } = this) { return [toPosition(x, { min: this.minX, max: this.maxX }), 1 - toPosition(y, { min: this.minY, max: this.maxY })]; }

  draw() {
    const area = this.$('.area'), rest = this.rest, [px, py] = this.mixed ? [0.5, 0.5] : this.spot(), [rx, ry] = this.round ? [0.5, 0.5] : this.spot(rest);
    this.$('.label').textContent = this.label; drawState(this);
    for (const [k, v] of Object.entries({ px, py, rx, ry, far: this.round ? this.distance : 0, turn: `${this.round ? this.angle : 0}deg` })) area.style.setProperty(`--${k}`, typeof v === 'number' ? v.toFixed(4) : v);
    this.$('.pad').classList.toggle('round', this.round);
    const ends = words(this.ends);
    ['l', 'r', 'b', 't'].forEach((k, i) => { this.$(`.end.${k}`).textContent = ends[i] ?? ''; });
    [0, 1].forEach((i) => {
      const a = this.axis(i), v = this[a.key], k = 'xy'[i], one = this.$(`.one.${k}`), hand = this.$(`.hand.${k}`), text = this.mixed ? 'Mixed' : say(v, a);
      one.querySelector('.axis').textContent = a.says;
      drawTyped({ parts: this.mixed ? ['Mixed', ''] : write(v, a), mixed: this.mixed, $: (sel) => one.querySelector(sel) });
      one.querySelector('.typed').style.setProperty('--n', fixed(a, true));
      hand.setAttribute('aria-label', this.called(i)); one.querySelector('.typed').setAttribute('aria-label', `${this.called(i)} ${text}`);
      for (const [name, is] of [['min', a.min], ['max', a.max], ['now', v], ['text', text]]) hand.setAttribute(`aria-value${name}`, is);
      this.standing(hand); describe(hand, notes(this));
      if (i !== (this._hand ?? 0)) hand.tabIndex = -1;
    });
    this.$('.pad').setAttribute('aria-label', named(this));
  }
}

ProKnob.define('pro-knob'); ProFader.define('pro-fader'); ProSlider.define('pro-slider'); ProField.define('pro-field'); ProPad.define('pro-pad');
