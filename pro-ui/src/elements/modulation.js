// What moves a knob by itself: a wave that goes round, and the plug that ties it
// to a control. Only what a person does is told here. The moving itself is the app's.
import { ProElement, downCss, sheet, esc, named, setHtml } from '../core/element.js';
import { dress } from '../core/dress.js';
import { drag } from '../core/gesture.js';
import { onFrame } from '../core/clock.js';
import { deepActive, float } from '../core/float.js';
import { bySelector } from '../core/tree.js';
import { icon } from '../core/icons.js';
import { tell } from '../core/text.js';
import { clamp, say, snapTo, toPosition, fromPosition } from '../core/value.js';
import { pictureCss, parts } from './display.js';
import { lampCss, offCss, offHtml, quiet, turn, units } from './helpers.js';
import { stateWord } from './state.js';
import { readout } from '../core/readout.js';
import { sized } from '../core/sized.js';
import { tint } from '../core/tint.js';
import { isPress, softly } from '../core/press.js';
import './press.js';
import './numbers.js';

const SHAPES = { sine: 'Sine', triangle: 'Triangle', square: 'Square', saw: 'Saw', ramp: 'Ramp', random: 'Random', custom: 'Drawn' };
const part1 = (v) => v - Math.floor(v), chance = (n) => part1(Math.sin(n * 127.1 + 11.7) * 43758.5453) * 2 - 1;
// The height of a wave, -1 to 1, after `t` turns of it.
export function wave(shape, t, points = '0,0 .5,1 1,0') {
  const x = part1(t);
  if (shape === 'custom') { const l = points.trim().split(/\s+/).map((p) => p.split(',').map(Number)), i = Math.max(1, l.findIndex(([px]) => px >= x)), [a, b] = [l[i - 1], l[i]]; return (b ? a[1] + (b[1] - a[1]) * ((x - a[0]) / (b[0] - a[0] || 1)) : l.at(-1)[1]) * 2 - 1; }
  return { sine: Math.sin(x * 2 * Math.PI), triangle: x < 0.25 ? x * 4 : x < 0.75 ? 2 - x * 4 : x * 4 - 4, square: x < 0.5 ? 1 : -1, saw: x < 0.5 ? x * 2 : x * 2 - 2, ramp: 1 - x * 2, random: chance(Math.floor(t * 4)) }[shape] ?? 0;
}
// How many beats a name such as 1/8T or 1/4D is.
export const beatsOf = (text) => { const [, n, d, how] = /^(\d+)\/(\d+)([TD.])?$/.exec(text) ?? [0, 1, 4]; return 4 * n / d * (how === 'T' ? 2 / 3 : how ? 1.5 : 1); };
const BEATS = ['4/1', '2/1', '1/1', '1/2D', '1/2', '1/4D', '1/2T', '1/4', '1/8D', '1/4T', '1/8', '1/16D', '1/8T', '1/16', '1/16T', '1/32'];
const RATE = { min: 0.01, max: 20, taper: 'log' };

export class ProLfo extends ProElement {
  static says = 'A wave that goes round and moves what it is tied to.';
  static help = { mouse: [['Drag along', 'Rate'], ['Drag up and down', 'Depth'], ['Drag the dot', 'Where it begins'], ['⇧', 'Fine'], ['Double-click', 'Puts back what was moved last']], finger: [['Hold, then drag along', 'Rate'], ['Hold, then up and down', 'Depth'], ['Drag the dot', 'Where it begins'], ['Double-tap', 'Puts it back']] };
  // `sync` is a length in beats, such as 1/4 or 1/8T, or empty for a rate of its own.
  static props = { label: 'LFO', shape: 'sine', rate: 1, rateUnit: 'Hz', depth: 100, phase: 0, sync: '', tempo: 120, points: '0,0 .5,1 1,0', on: true, runs: false, disabled: false, why: '' };
  static css = [downCss, sheet(`${pictureCss}${lampCss}
    :host { width: 212u; max-width: 100%; } .head { display: flex; align-items: center; justify-content: space-between; height: var(--pro-row); } .head .label { flex: 0 1 auto; } .head .no { font-size: var(--pro-label-size); } .box { height: 56u; border-color: var(--pro-edge); cursor: move; touch-action: pan-x pan-y; } .box:focus-within { touch-action: none; } :host([disabled]) .box { cursor: default; touch-action: pan-x pan-y; } .box svg { position: absolute; inset: 0; width: 100%; height: 100%; } path { fill: none; vector-effect: non-scaling-stroke; } .zero { stroke: var(--pro-line); } .way { stroke: var(--pro-accent); stroke-width: 2; }
    .dot { position: absolute; width: 8u; height: 8u; margin: -4u; border-radius: 50%; background: var(--pro-text); box-shadow: 0 0 0 1px var(--pro-sunken); pointer-events: none; } .box .h { left: 9u; top: clamp(7u, var(--y), 100% - 7u); cursor: ew-resize; } :host([disabled]) .h::after { border-color: var(--pro-off); } /* Its sign ends where the picture ends, and its ring is of the sign. */ .power { margin: 0 -4u 0 auto; border-radius: 50%; --pro-ring-offset: calc((16u - var(--pro-row)) / 2 + 2px); } ${offCss} :host([data-off]) :is(.box, .foot, pro-segment, pro-curve) { ${quiet} }
    /* Each knob has room for its number and Sync for its word, and where that is too much for one line Sync goes under them. */ .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 4u; margin-top: 6u; --pro-knob: calc(28 * var(--pro-u)); } .foot pro-knob { flex: 1 1 0; min-width: min(3.7 * var(--pro-number-size), 50% - 2u); } .foot pro-button { flex: 1 1 0; min-width: max-content; } pro-segment { margin-top: 6u; } pro-curve { margin-top: 6u; --pro-curve-height: calc(64 * var(--pro-u)); } :host([disabled]) .way { stroke: var(--pro-off); }
  `)];
  get value() { const { shape, rate, depth, phase, sync, points } = this; return { shape, rate, depth, phase, sync, points }; }
  set value(v) { Object.assign(this, v); }
  restore(v) { if ('on' in v) { super.restore(v); return; } Object.assign(this, v); this.emit('input', { value: this.value }); }
  // From 0, the slowest, to 1.
  get pace() { return this.sync ? BEATS.indexOf(this.sync) / (BEATS.length - 1) : toPosition(this.rateUnit === 'Hz' ? this.rate : 1 / this.rate, RATE); }
  get turns() { return 1 + 3 * clamp(this.pace, 0, 1); }
  get hz() { return this.sync ? this.tempo / 60 / beatsOf(this.sync) : this.rateUnit === 'Hz' ? this.rate : 1 / this.rate; }

  build() {
    this.shadowRoot.innerHTML = `<div class="head"><span class="label"></span>${offHtml(stateWord('off'))}<button class="power"><i>${icon('power')}</i></button></div><div class="box"><svg viewBox="0 -1.25 200 2.5" preserveAspectRatio="none"><path class="zero" d="M0 0H200"/><path class="way"/></svg><i class="h" role="slider" data-k="phase" aria-label="Phase" aria-valuemin="0" aria-valuemax="360"></i><i class="dot" hidden></i></div><pro-segment bare label="Shape" data-k="shape" data-part="shape">${Object.entries(SHAPES).map(([v, t]) => `<option value="${v}" data-icon="${v === 'custom' ? 'pen' : v}">${t}</option>`).join('')}</pro-segment><div class="foot"><pro-knob label="Rate" data-k="rate" data-part="rate" data-pro-map="rate"></pro-knob><pro-knob label="Depth" data-k="depth" data-part="depth" data-pro-map="depth" min="0" max="100" default="100" unit="%"></pro-knob><pro-button toggle data-k="sync" data-part="sync">Sync</pro-button></div>`;
    this._rest ??= this.value; this.setAttribute('role', 'group');
    const box = this.$('.box'), h = this.$('.h'); let k, at, from, last = 'rate';
    this.during(() => sized(this, () => this.sits())); const still = () => { h.classList.remove('held'); readout.hide(); };
    drag(box, {
      // The wave is drawn over both ways, so a finger first holds still on it, unless it was chosen before.
      swipe: (g) => (!this.disabled && (g.path.includes(h) || this.shadowRoot.activeElement === h) ? null : 'both'), taken: (g) => readout.at(g, (k ? [k] : ['rate', 'depth']).map((x) => this.says_(x)).join('   ')),
      start: (g) => { if (this.refuses()) return false; k = g.path.includes(h) ? 'phase' : ''; if (k) h.classList.add('held'); h.focus(softly); from = this.value; at = k ? this.phase : null; this.take(); },
      move: (g) => {
        // The first movement says which of the two it is.
        if (!k) k = Math.abs(g.x - g.x0) >= Math.abs(g.y - g.y0) ? 'rate' : 'depth';
        at ??= k === 'rate' ? this.pace : this.depth; last = k;
        if (k === 'rate') { at = clamp(at + g.stepX / 200, 0, 1); this.sets(this.sync ? { sync: BEATS[Math.round(at * (BEATS.length - 1))] } : { rate: this.rateOf(at) }); }
        else if (k === 'depth') { at = clamp(at - g.stepY, 0, 100); this.sets({ depth: Math.round(at * (g.fine ? 10 : 1)) / (g.fine ? 10 : 1) }); }
        else { at += g.stepX / box.clientWidth * this.turns * -360; this.sets({ phase: ((g.fine || g.free ? Math.round(at) : snapTo(at, 15)) % 360 + 360) % 360 }); }
        readout.at(g, this.says_(k));
      },
      end: () => { still(); this.tells(from); this.leave(); }, cancel: () => { this.restore(from); still(); this.leave(); }, click: () => { still(); this.leave(); if (k === 'phase') last = k; },
      double: () => { const was = this.value, keys = last === 'rate' ? ['rate', 'sync'] : [last]; this.sets(Object.fromEntries(keys.map((x) => [x, this._rest[x]]))); this.tells(was); },
    });
    h.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 6, PageDown: -6 }[e.key]; if (e.metaKey || e.ctrlKey || e.altKey || !(d || e.key === 'Delete' || e.key === 'Backspace')) return;
      e.preventDefault(); e.stopPropagation(); if (this.refuses()) return;
      if (d) { this.run(this.value, (was) => this.tells(was)); this.sets({ phase: (this.phase + d * (e.shiftKey ? 1 : 15) + 360) % 360 }); } else { const was = this.value; this.sets({ phase: this._rest.phase }); this.tells(was); }
    });
    this.$('.power').addEventListener('click', () => { if (!this.refuses()) turn(this, 'on'); });
    // The parts tell this element, and it tells one thing with the name of what changed.
    let was; const read = (el) => { const { k: key } = el.dataset; return key === 'rate' ? (this.sync ? { sync: BEATS[el.value] } : { rate: el.value }) : key === 'sync' ? { sync: el.on ? this._sync || '1/4' : '' } : key === 'points' ? { points: el.points } : { [key]: el.value }; };
    parts(this.shadowRoot, { grab: () => { was = this.value; this.take(); }, release: () => this.leave(), input: (el) => { was ??= this.value; this.sets(read(el)); }, change: (el) => { const v = read(el); was ??= this.value; if (this.sync) this._sync = this.sync; this.sets(v); this.tells(was); was = undefined; } });
  }
  connectedCallback() { super.connectedCallback(); this.going(); }
  disconnectedCallback() { super.disconnectedCallback(); this.off?.(); this.off = null; }
  going() { const is = this.runs && this.on && this.isConnected; if (is && !this.off) this.off = onFrame(this, (_, dt) => { this.now = part1((this._now ?? 0) + dt / 1000 * this.hz); }); else if (!is && this.off) { this.off(); this.off = null; } }

  rateOf(at) { const hz = fromPosition(at, RATE), v = this.rateUnit === 'Hz' ? hz : 1 / hz; return Number(v.toPrecision(3)); }
  sets(v) { const was = this.value; Object.assign(this, v); if (Object.keys(v).some((x) => was[x] !== this[x])) this.emit('input', { value: this.value }); }
  says_(k) { return k === 'phase' ? `Phase ${Math.round(this.phase)}°` : k === 'depth' ? `Depth ${say(this.depth, { step: this.depth % 1 ? 0.1 : 1, unit: '%' })}` : `Rate ${this.sync || say(this.rate, { step: 0.01, unit: this.rateUnit })}`; }
  height(x) { return -wave(this.shape, x * this.turns + this.phase / 360, this.points) * this.depth / 100; }

  // Where in its turn it is. It comes with every frame, and moves one dot.
  get now() { return this._now ?? null; }
  set now(v) {
    if (v !== null && this._now !== undefined && v < this._now - 0.5) this._turn = ((this._turn ?? 0) + 1) % Math.max(1, Math.floor(this.turns));
    this._now = v === null ? undefined : v; if (!this._built) return;
    const d = this.$('.dot'), x = ((this._turn ?? 0) + (v ?? 0)) / this.turns; d.hidden = v === null || x > 1; if (d.hidden) return;
    d.style.left = `${x * 100}%`; d.style.top = `${(this.height(x) + 1.25) / 0.025}%`;
  }
  // Its handle lies on the wave where it stands, which is a little after the beginning.
  sits() { const { clientWidth: w } = this.$('.box'); this.$('.h').style.setProperty('--y', `${(this.height(w ? units(this, 9) / w : 0) + 1.25) / 0.025}%`); }
  draw() {
    const n = 240, rate = this.$('[data-k=rate]'), h = this.$('.h'), curve = this.$('pro-curve'), off = this.disabled;
    this.setAttribute('aria-label', named(this)); this.$('.head .label').textContent = this.label;
    let d = '', y0 = null; for (let i = 0; i <= n; i += 1) { const y = this.height(i / n * 0.99999); if (y0 !== null && Math.abs(y - y0) > (/saw|ramp/.test(this.shape) ? 0.5 : 0.02) && /square|saw|ramp|random/.test(this.shape)) d += `V${y.toFixed(3)}`; d += `${i ? 'L' : 'M'}${(i / n * 200).toFixed(2)} ${y.toFixed(3)}`; y0 = y; }
    this.$('.way').setAttribute('d', d); this.toggleAttribute('data-off', !this.on); this.$('.no').hidden = this.on;
    this.sits(); h.setAttribute('aria-valuenow', this.phase); h.setAttribute('aria-valuetext', `${Math.round(this.phase)} degrees`); this.standing(h);
    const on = this.$('.power'); on.setAttribute('aria-pressed', this.on); on.setAttribute('aria-label', `${this.label} on`); this.standing(on); const sync = this.$('[data-k=sync]'); sync.on = Boolean(this.sync); sync.label = 'Sync to the beat';
    if (this.sync) Object.assign(rate, { min: 0, max: BEATS.length - 1, step: 1, taper: 'linear', unit: '', default: null, whole: true, format: (v) => BEATS[Math.round(v)] }); else Object.assign(rate, { ...(this.rateUnit === 'Hz' ? RATE : { min: 0.05, max: 100, taper: 'log' }), step: 0.01, unit: this.rateUnit, default: this._rest.rate, whole: false, format: undefined });
    if (!rate.held) rate.value = this.sync ? BEATS.indexOf(this.sync) : this.rate; const depth = this.$('[data-k=depth]'); if (!depth.held) depth.value = this.depth; this.$('pro-segment').value = this.shape;
    if ((this.shape === 'custom') !== Boolean(curve)) if (curve) curve.remove(); else { import('./stage.js'); const c = document.createElement('pro-curve'); /* Only a drawn wave needs the pictures. */ Object.assign(c, { label: 'One turn', points: this.points, lines: 4 }); c.dataset.k = 'points'; this.$('pro-segment').after(c); } else if (curve && !curve.held) curve.points = this.points;
    for (const el of this.shadowRoot.querySelectorAll('[data-k]:not(.h)')) Object.assign(el, { disabled: off, why: this.why });
    this.going(); if (this._now !== undefined) this.now = this._now;
  }
}

const TAKES = 'pro-knob, pro-fader, pro-slider, pro-field';
const nameOf = (el) => el.getAttribute('name') || el.id || el.label;
const START = 25;
// Over what a number is told, so that how far a dial is moved is seen while it is set.
const above = (el) => el?.shadowRoot.querySelector('.dial')?.getBoundingClientRect().top;
// The layer over the page in which depths are drawn, beside controls that know nothing of them.
let layer = null;
const polar = (deg) => { const a = (deg - 90) * Math.PI / 180; return `${(50 + 48 * Math.cos(a)).toFixed(2)} ${(50 + 48 * Math.sin(a)).toFixed(2)}`; };
function show(list) {
  if (!list.length) { if (layer?.matches(':popover-open')) layer.hidePopover(); return; }
  if (!layer?.isConnected) { layer = Object.assign(document.createElement('div'), { popover: 'manual' }); layer.style.cssText = 'forced-color-adjust:none;position:fixed;inset:0;width:auto;height:auto;margin:0;padding:0;border:0;background:none;pointer-events:none;overflow:hidden'; document.body.append(layer); }
  setHtml(layer, list.map(({ el, depth, color }) => {
    const r = (el.shadowRoot.querySelector('.dial, .slot, .track, .box') ?? el).getBoundingClientRect(), p = el.position ?? 0.5, q = clamp(p + depth / 100, 0, 1), box = (x, y, w, h, more = '') => `<i data-css="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${more}"></i>`, bar = `background:${color};border-radius:2px`;
    if (el.localName === 'pro-knob') { const [a, b] = [Math.min(p, q), Math.max(p, q)].map((v) => 280 * (v - 0.5)), s = r.width * 1.24; return b - a < 0.5 ? '' : `<svg viewBox="0 0 100 100" data-css="position:absolute;left:${r.x + r.width / 2 - s / 2}px;top:${r.y + r.height / 2 - s / 2}px;width:${s}px;height:${s}px"><path d="M${polar(a)}A48 48 0 ${b - a > 180 ? 1 : 0} 1 ${polar(b)}" fill="none" stroke="${color}" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`; }
    /* Beside the cap, which would hide it. */ if (el.localName === 'pro-fader') return box((el.shadowRoot.querySelector('.cap')?.getBoundingClientRect().x ?? r.x) - 5, r.y + r.height * (1 - Math.max(p, q)), 3, Math.max(2, r.height * Math.abs(q - p)), bar);
    return box(r.x + r.width * Math.min(p, q), r.bottom - 2, Math.max(2, r.width * Math.abs(q - p)), 3, bar);
  }).join(''));
  if (!layer.matches(':popover-open')) { dress(layer, list[0].el); layer.showPopover(); }
}
const mods = new Set();

export class ProMod extends ProElement {
  static says = 'Something that moves by itself. Pull its plug onto a control and it moves that.';
  static help = { mouse: [['Pull the plug onto a knob', 'Ties the two; up and down sets how far'], ['Click the plug, then a knob', 'The same without pulling'], ['Click its name', 'Shows what it moves']], finger: [['Pull the plug onto a knob', 'Ties the two'], ['Tap the plug, then a knob', 'The same without pulling'], ['Tap its name', 'Shows what it moves']] };
  // `within` is where its controls are looked for: a selector, or the whole page.
  static props = { value: '', label: '', color: '', within: '', disabled: false, why: '' };
  static css = [downCss, sheet(`
    :host { display: inline-flex; vertical-align: top; max-width: 100%; } .chip { display: inline-flex; min-width: 0; align-items: center; height: var(--pro-row); border-radius: calc(var(--pro-row) / 2); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); } @hover { .chip:hover { box-shadow: inset 0 0 0 1px var(--pro-text); } }
    .name { display: flex; align-items: center; gap: 4u; min-width: 0; height: 100%; padding: 0 2u 0 10u; border-radius: inherit; white-space: nowrap; } .name span:first-child { overflow: hidden; text-overflow: ellipsis; } .n { flex: none; font: var(--pro-hint-size)/1 var(--pro-figures); color: var(--pro-muted); } .n:empty { display: none; }
    .plug { position: relative; flex: none; width: var(--pro-row); height: 100%; display: grid; place-items: center; cursor: grab; touch-action: none; border-radius: 50%; } .plug::before { content: ""; position: absolute; inset: calc((var(--pro-row) - var(--pro-grip)) / 2); } .plug i { position: relative; width: 14u; height: 14u; border-radius: 50%; border: 2px solid var(--c); overflow: hidden; } .plug b { position: absolute; left: calc(50% - 2u); top: calc(50% - 2u); width: 4u; height: 4u; border-radius: 50%; background: var(--c); }
    :host([data-lit]) .chip, :host([data-waits]) .chip { box-shadow: inset 0 0 0 2px var(--c); } :host([data-waits]) .plug i { background: var(--c); } :host([data-waits]) .plug b { background: var(--pro-raised); }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) .chip { background: none; box-shadow: inset 0 0 0 1px var(--pro-line); } :host([disabled]) .plug { --c: var(--pro-off); cursor: default; }
    .links { width: 260u; } .links .t { padding: 2u 4u 4u; } .link { display: grid; grid-template-columns: minmax(0, 1fr) 132u var(--pro-row); align-items: center; gap: 4u; padding-left: 4u; } .link span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .link button { height: var(--pro-row); display: grid; place-items: center; color: var(--pro-muted); border-radius: var(--pro-radius); } @hover { .link button:hover { color: var(--pro-text); background: var(--pro-sunken); } }
  `)];
  // What it moves: [{ target, depth }], by the name of each control and in percent.
  get links() { return this._links ?? []; }
  set links(list) { this._links = list.map((l) => ({ ...l })); this.touch(); }
  get handled() { return this.links; }
  get ink() { return this.color ? `color-mix(in srgb, ${tint(this.color)} 60%, var(--pro-text))` : 'var(--pro-automation)'; }
  get scope() { return bySelector(this, this.within) ?? (this.getRootNode().host ? this.getRootNode() : document); }
  get controls() { return [...this.scope.querySelectorAll(TAKES)].filter((el) => !el.disabled && nameOf(el) && el.dataset.proMod !== 'none' && el.getClientRects().length); }
  find(name) { return [...this.scope.querySelectorAll(TAKES)].find((el) => nameOf(el) === name) ?? null; }

  build() {
    this.shadowRoot.innerHTML = '<div class="chip"><button class="name" aria-haspopup="dialog"><span></span><span class="n"></span></button><button class="plug"><i><b></b></i></button></div>';
    this.setAttribute('role', 'group'); const plug = this.$('.plug'); let on = null, y = null, rest, last, depth = START;
    const leave = () => { clearTimeout(rest); for (const el of this._can ?? []) delete el.dataset.proDrop; this._can = null; on = y = null; readout.hide(); show([]); };
    const under = (g) => document.elementsFromPoint(g.x, g.y).map((el) => el.closest?.(TAKES)).find((el) => el && this._can.includes(el)) ?? null;
    this.mark = () => { this._can = this.controls; for (const el of this._can) el.dataset.proDrop = 'can'; }; this.unmark = leave;
    drag(plug, {
      start: () => { if (this.refuses()) return false; this.wait(false); },
      move: (g) => {
        this.take(); if (!this._can) this.mark(); // A press alone only waits for the control.
        // Resting on a control takes hold of it: from there up and down is how far, until the
        // plug goes off to the side. On its way to another it only passes over.
        const r = on?.getBoundingClientRect(), held = y !== null && g.x > r.left - 12 && g.x < r.right + 12, next = held ? on : under(g);
        if (!held) { y = null; clearTimeout(rest); if (next) rest = setTimeout(() => { y = last; }, 150); }
        if (next !== on) { if (on) on.dataset.proDrop = 'can'; on = next; if (on) on.dataset.proDrop = 'over'; }
        last = g.y;
        if (on) { depth = y === null ? START : clamp(Math.round(START + (y - g.y) * (g.fine ? 0.1 : 1)), -100, 100); show([{ el: on, depth, color: this.live_() }]); readout.at(g, `${on.label || nameOf(on)}   ${say(depth, { unit: '%', signed: true })}`, above(on)); } else { show([]); readout.at(g, `${this.label} to…`); }
      },
      end: () => { const el = on, d = depth; leave(); if (el) this.connect(el, d); this.leave(); }, cancel: () => { leave(); this.leave(); }, click: () => { leave(); this.wait(!this.waits); },
    });
    plug.addEventListener('keydown', (e) => { if (isPress(e)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat && !this.refuses()) this.wait(!this.waits); } });
    this.$('.name').addEventListener('click', () => { if (!this.refuses()) this.list(); });
    this.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.lights(true); }); this.addEventListener('pointerleave', () => this.lights(false)); this.addEventListener('focusin', () => this.lights(this.matches(':focus-within') && deepActive()?.matches(':focus-visible'))); this.addEventListener('focusout', () => this.lights(false));
    // The other way round: a control lights what moves it.
    this.hear(document, 'pointerover', (e) => { if (this.waits) for (const el of this._can) el.dataset.proDrop = e.composedPath().includes(el) ? 'over' : 'can'; }); // While it waits, what a press would tie is marked.
    this.hear(document, 'pointerover', (e) => this.toggleAttribute('data-lit', !this._can && this.links.some((l) => { const el = this.find(l.target); return el && e.composedPath().includes(el); })));
    // The second press, on what it is to move, turns nothing there.
    this.hear(window, 'pointerdown', (e) => { if (!this.waits || e.composedPath().includes(this)) return; const el = e.composedPath().find((n) => this._can.includes(n)); this.wait(false); if (el) { e.preventDefault(); e.stopImmediatePropagation(); this.connect(el, START); } }, true);
    this.hear(window, 'keydown', (e) => { if (!this.waits || e.isComposing) return; if (e.key === 'Escape') { this.wait(false); plug.focus(); } else if (e.key === 'Enter') { const a = document.activeElement, el = this._can.find((c) => c === a || c.contains(a)); if (!el) return; this.wait(false); this.connect(el, START); } else return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
    // ⌘ on the ring of a control turns how far the last one moves it.
    const pull = document.createElement('i'); this.shadowRoot.append(pull); let link, from, at;
    drag(pull, {
      for: this,
      start: () => { from = this.links; link = pull.link; at = link.depth; }, move: (g) => { at = clamp(at - g.stepY + g.stepX, -100, 100); this.deep(link.target, Math.round(at)); show([{ el: this.find(link.target), depth: Math.round(at), color: this.live_() }]); readout.at(g, `${this.label}   ${say(Math.round(at), { unit: '%', signed: true })}`, above(this.find(link.target))); },
      end: () => { show([]); readout.hide(); this.told(from); }, cancel: () => { this.restore({ links: from }); show([]); readout.hide(); }, click: () => {},
    });
    this.hear(window, 'pointerdown', (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.button || this.disabled) return;
      const el = e.composedPath().find((n) => n.localName && n.matches?.(TAKES)), mine = el && this.links.find((l) => l.target === nameOf(el));
      if (!mine || [...mods].filter((m) => m.links.some((l) => l.target === mine.target)).sort((a, b) => (b._when ?? 0) - (a._when ?? 0))[0] !== this) return;
      const dial = el.shadowRoot.querySelector('.dial')?.getBoundingClientRect(); if (dial && Math.hypot(e.clientX - dial.x - dial.width / 2, e.clientY - dial.y - dial.height / 2) < dial.width / 40 * 13.5) return;
      e.preventDefault(); e.stopImmediatePropagation(); pull.link = mine; pull.dispatchEvent(new PointerEvent('pointerdown', { pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true, clientX: e.clientX, clientY: e.clientY, metaKey: e.metaKey, ctrlKey: false }));
    }, true);
  }
  connectedCallback() { super.connectedCallback(); mods.add(this); }
  disconnectedCallback() { super.disconnectedCallback(); mods.delete(this); this.wait(false); this.lights(false); }
  live_() { return getComputedStyle(this.$('.plug i')).borderTopColor; }

  wait(on) { if (Boolean(this.waits) === on) return; this.waits = on; this.toggleAttribute('data-waits', on); this.$('.plug').setAttribute('aria-pressed', on); if (on) { this.mark(); tell('Choose what it moves'); const r = this.$('.plug').getBoundingClientRect(); readout.at({ x: r.x + r.width / 2, y: r.y, touch: true }, 'Choose what it moves'); } else this.unmark(); }
  lights(on) { if (this.waits || this._can) return; show(on ? this.links.map((l) => ({ el: this.find(l.target), depth: l.depth, color: this.live_() })).filter((l) => l.el?.getClientRects().length) : []); }
  connect(el, depth) {
    const from = this.links, target = nameOf(el); this._when = performance.now();
    this.links = [...from.filter((l) => l.target !== target), { target, depth }]; this.emit('connect', { source: this.value, target, depth }); this.moving(from); this.told(from); tell(`${this.label} moves ${el.label || target}`);
  }
  deep(target, depth) { this.links = this.links.map((l) => (l.target === target ? { ...l, depth } : l)); this.emit('depth', { source: this.value, target, depth }); this.moving(); }
  // What it moves is another now, which is told while it changes as well as once at the end.
  moving(was) { if (!was || JSON.stringify(was) !== JSON.stringify(this.links)) this.emit('input', { value: this.links, prop: 'links' }); }
  told(links) { this.tells({ links }); }

  list() {
    this.pop ??= (() => { const f = float(this, { label: `What ${this.label} moves`, role: 'dialog', focus: 'first', className: 'links' }); let from; parts(f.el, { grab: () => { from = this.links; this.take(); }, input: (el) => this.deep(el.name, el.value), change: () => this.told(from), release: () => this.leave() }); f.el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const was = this.links; this.links = was.filter((l) => l.target !== b.value); this.emit('disconnect', { source: this.value, target: b.value }); this.moving(was); this.told(was); this.lines(); (f.el.querySelector('pro-slider') ?? f.el).focus(); }); return f; })();
    this.lines(); this.pop.toggle(this.$('.chip'));
  }
  lines() {
    this.pop.el.innerHTML = `<div class="label t">${this.links.length ? `${esc(this.label)} moves` : `Pull the plug of ${esc(this.label)} onto a control.`}</div>${this.links.map((l) => { const n = this.find(l.target)?.label || l.target; return `<div class="link"><span title="${esc(n)}">${esc(n)}</span><pro-slider bare name="${esc(l.target)}" label="How far it moves ${esc(n)}" min="-100" max="100" default="0" unit="%" signed value="${l.depth}" data-first></pro-slider><button value="${esc(l.target)}" aria-label="Untie ${esc(n)}">${icon('close')}</button></div>`; }).join('')}`;
  }
  // Its value as it is now, 0 to 1.
  get now() { return this._now ?? null; }
  set now(v) { this._now = v; if (this._built) this.$('.plug b').style.translate = v === null ? '' : `0 calc(${(0.5 - clamp(v, 0, 1)) * 8} * var(--pro-u))`; }
  draw() {
    const n = this.links.length; this.style.setProperty('--c', this.ink); this.$('.name span').textContent = this.label; this.$('.n').textContent = n || '';
    this.setAttribute('aria-label', named(this)); this.$('.name').setAttribute('aria-label', `${this.label}, moves ${n || 'nothing'}`); this.$('.plug').setAttribute('aria-label', `Tie ${this.label} to a control`); this.$('.plug').title = 'Pull it onto a control'; for (const el of [this.$('.plug'), this.$('.name')]) this.standing(el);
    // An open list follows, but not under the hand that is moving it.
    if (this.pop?.open) for (const l of this.links) { const el = [...this.pop.el.querySelectorAll('pro-slider')].find((s) => s.name === l.target); if (el && !el.held) el.value = l.depth; }
    if (this._now !== undefined) this.now = this._now;
  }
}
ProLfo.define('pro-lfo'); ProMod.define('pro-mod');
