// A value over time: a line with keys on it. It stands under a lane, over a clip or
// alone, and reads and writes its numbers as the knob it belongs to does. Between two
// keys it goes as the knob turns, so that a straight line is straight to the eye.
import { ProElement, sheet, named, inState } from '../core/element.js';
import { putIn, takeOut, heirOf, childrenFor } from '../core/children.js';
import { drag, MAC, FINE } from '../core/gesture.js';
import { clamp, bent, say, read, snapTo, toPosition, fromPosition } from '../core/value.js';
import { icon } from '../core/icons.js';
import { float } from '../core/float.js';
import { readout } from '../core/readout.js';
import { saysChosen, timeOf } from './timeline-time.js';
import { stride } from './timeline-keys.js';
import { down, tint } from '../core/tint.js';
import { isPress, softly } from '../core/press.js';
import { wide } from './clip.js';
import { menuCss, menuOf } from './timeline-menu.js';
import { veilCss, veiled, veilsOver } from './timeline-veil.js';

const EASES = { smooth: [0.42, 0, 0.58, 1], in: [0.42, 0, 1, 1], out: [0, 0, 0.58, 1] };
const EPS = 1e-6;
// The four numbers of a curved ease, or null for a straight one.
export const bend = (ease) => EASES[ease] ?? (ease.includes(',') ? ease.split(',').map(Number) : null);
// How far along the value is when the time is `x` of the way.
export function eased(ease, x) {
  if (ease === 'hold') return x >= 1 ? 1 : 0;
  const b = bend(ease); return b ? bent(b, x) : x;
}
// The fewest of these points that keep to the line they make, each [x, y], to within `by`.
export function thin(points, by) {
  if (points.length < 3) return points;
  const [a, z] = [points[0], points.at(-1)]; let far = 0, at = 0;
  points.forEach(([x, y], i) => { const d = Math.abs(y - (a[1] + (z[1] - a[1]) * (z[0] === a[0] ? 0 : (x - a[0]) / (z[0] - a[0])))); if (d > far) { far = d; at = i; } });
  return far <= by ? [a, z] : [...thin(points.slice(0, at + 1), by).slice(0, -1), ...thin(points.slice(at), by)];
}

export class ProKeyframe extends ProElement {
  static says = 'A value at a time, on a line of automation.';
  static props = { time: 0, value: 0, ease: 'line', selected: false };
  static css = sheet(`
    :host { position: absolute; z-index: 2; left: calc(var(--t) / var(--of) * 100%); top: calc((1 - var(--p, 0)) * 100%); width: var(--pro-grip); height: var(--pro-grip); margin: calc(var(--pro-grip) / -2); display: grid; place-items: center; pointer-events: auto; cursor: var(--pro-cursor, grab); touch-action: var(--pro-pan, none); }
    /* On a clip a dark edge goes round it, as along its line, so that both are seen on a bright picture. */ i { width: 7u; height: 7u; rotate: 45deg; background: var(--key, var(--pro-ground)); box-shadow: 0 0 0 1.5px var(--line-colour), 0 0 0 2.5px var(--key-edge, transparent); opacity: var(--rest, 1); } :host([ease=hold]) i { rotate: 0deg; } :host(:state(round)) i { border-radius: 50%; }
    :host([selected]) i { background: var(--line-colour); box-shadow: 0 0 0 1.5px var(--line-colour), 0 0 0 3px var(--key, var(--pro-text)); } :host(:state(now)) i { outline: 1px solid var(--pro-playhead); outline-offset: 4px; } @hover { :host(:hover) i { box-shadow: 0 0 0 1.5px var(--line-colour), 0 0 0 3px var(--key-over, var(--pro-text)), 0 0 0 4px var(--key-edge, transparent); } } :host([held]) { cursor: grabbing; }
    :host(:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: -3px; border-radius: 50%; }
  `);
  build() { this.states = this.attachInternals().states ?? new Set(); this.shadowRoot.innerHTML = '<i></i>'; this.setAttribute('role', 'button'); if (!this.hasAttribute('tabindex')) this.tabIndex = -1; }
  draw() {
    const on = this.closest('pro-automation'); if (!on?._built) return;
    this.style.setProperty('--t', this.time); this.style.setProperty('--p', on.place(this.value).toFixed(5));
    saysChosen(this); this.setAttribute('aria-label', `Keyframe, ${on.T.write(on.start + this.time)}, ${on.say(this.value)}`);
    inState(this, 'round', on.look === 'points');
    on.stir();
  }
}

export class ProAutomation extends ProElement {
  static says = 'A value that changes over time, as a line with keys.';
  static help = {
    mouse: [['Press the line and pull', 'Adds a key'], ['Double-click', 'Adds a key, or takes it off'], ['⌥ drag a key', 'Copies it'], ['⌥ click a key', 'Takes it off'], ['⌥ drag the line', 'Moves it up or down'], ['Enter on a key', 'Types its value and time']],
    finger: [['Hold the line, then pull', 'Adds a key'], ['Double-tap', 'Adds a key, or takes it off'], ['Hold, then drag', 'Draws a box']],
  };
  static props = {
    label: 'Automation', min: null, max: null, unit: '', taper: '', step: null, default: null, color: '', value: null, length: null, look: '', height: null, showHead: false, silent: false, on: true,
    target: '', write: 'off', modes: '', time: null, playing: false, tool: '', fps: 30, units: 'timecode', tempo: 120, meter: '4/4',
  };
  static css = [...menuCss, veilCss, sheet(`
    :host { --line-colour: var(--pro-automation); --of: var(--span, 60); display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); height: var(--tall, max(48u, 2 * var(--pro-grip))); position: relative; background: var(--pro-ground); border-bottom: 1px solid var(--pro-line); touch-action: pan-x pan-y; } :host(:state(headed)) { min-height: calc(var(--pro-grip) + 1px); grid-template-columns: var(--pro-lane-head) minmax(0, 1fr); }
    :host(:state(clip)) { --of: calc(var(--end) - var(--start)); --line-colour: var(--ink, var(--pro-on-clip)); position: absolute; z-index: 1; inset: var(--bar, 0px) 0 0; height: auto; background: none; border: 0; pointer-events: none; --key: var(--unlike, var(--pro-over-edge)); --key-edge: color-mix(in srgb, var(--key) 45%, transparent); --key-over: var(--line-colour); --arm: var(--line-colour); } :host(:state(clip):state(all)) { pointer-events: auto; } :host(:state(alone)) { border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); overflow: clip; background: var(--pro-sunken); }
    .area { position: relative; min-width: 0; margin: 7u 0; } .area::before { content: ""; position: absolute; inset: -7u 0; } :host(:state(alone)) .area { margin: 7u; } :host(:state(clip)) .area { margin: 4u 0; } :host(:state(clip)) .area::before { display: none; } .area:focus-visible { outline-offset: 4u; } .lines { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; opacity: var(--rest, 1); }
    .lines path { fill: none; stroke: var(--line-colour); stroke-width: 1.5; vector-effect: non-scaling-stroke; } :host(:not(:state(clip))) .by { display: none; } .lines .by { stroke: var(--key-edge); stroke-width: 3; } .none .by { stroke-dasharray: 4 4; } .lines .fill { fill: var(--line-colour); fill-opacity: .13; stroke: none; } .lines .hit { stroke: transparent; stroke-width: max(12px, var(--pro-reach)); pointer-events: var(--pro-hands, stroke); cursor: crosshair; } .none .way { stroke-dasharray: 4 4; } :host(:is(:state(off), :state(out))) .way { stroke-dasharray: 2 4; opacity: .6; } :host(:is(:state(off), :state(out))) .fill { display: none; } :host([silent]) .lines { opacity: .45; } :host(:is(:state(off), :state(out), [silent])) ::slotted(pro-keyframe) { opacity: .6; }
    .area .veil { inset: -7u 0; } .rest { position: absolute; left: 0; right: 0; height: 0; border-top: 1px dashed var(--pro-line); } :host(:state(clip)) .rest { display: none; }
    .frame { left: calc(var(--from) / var(--of) * 100% - 11u); width: calc(var(--far) / var(--of) * 100% + 22u); }
    /* Two rows, each as high as a hand needs. What has no room stands in a menu behind the last button. */
    .lane-head { position: sticky; left: 0; z-index: 5; display: grid; align-content: center; padding: 0 0 0 14u; background: var(--pro-panel); border-right: 1px solid var(--pro-edge); min-width: 0; } .lane-head > div { display: flex; align-items: center; gap: 2u; min-width: 0; height: var(--pro-grip); } .lane-head > :first-child { flex: 1; padding: 0 4u 0 6u; } .lane-head::before { content: ""; position: absolute; left: 11u; top: 0; bottom: -1px; border-left: 1px solid var(--pro-edge); }
    .name { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--pro-label-size); } .now { flex: none; width: calc(7.5ch + 9u); border: 0; padding: 0 4u; text-align: right; border-radius: var(--pro-radius); background: var(--pro-field); box-shadow: inset 0 0 0 1px var(--pro-edge); font: var(--pro-hint-size)/1 var(--pro-figures); outline: none; } .now:focus { box-shadow: inset 0 0 0 2px var(--pro-accent); } .now.wrong:focus { box-shadow: inset 0 0 0 2px var(--pro-danger); color: var(--pro-danger); } @hover { .now:hover { box-shadow: inset 0 0 0 1px var(--pro-text); } }
    /* A field has no reach of its own, so its frame is drawn inside an edge that is not seen. Typed in, it is never under 16 px, or Safari zooms the page. */
    .now, .mode { height: var(--pro-grip); border: 0 solid transparent; border-width: calc((var(--pro-grip) - var(--pro-small)) / 2) 0; background-clip: padding-box; border-radius: var(--pro-radius) / calc(var(--pro-radius) + (var(--pro-grip) - var(--pro-small)) / 2); } :is(.now, .mode):focus { font-size: max(var(--pro-hint-size), var(--pro-type-size)); }
    .lane-head button { flex: none; width: calc(var(--pro-grip) - 2u); height: var(--pro-small); --beyond: calc((var(--pro-small) - var(--pro-grip)) / 2) -1u; } .lane-head button, .mode { position: relative; display: grid; place-items: center; border-radius: var(--pro-radius); color: var(--pro-muted); } .lane-head svg { width: 12u; height: 12u; } .lane-head button.is { color: var(--line-colour); } .lane-head button:disabled { color: var(--pro-off); opacity: .6; } @hover { .lane-head button:hover:not(:disabled), .mode:hover { color: var(--pro-text); background-color: var(--pro-raised); } } .lane-head button:active:not(:disabled) { ${down} } .mode { flex: 1; min-width: 0; padding: 0 4u 0 2u; background-color: transparent; font: var(--pro-hint-size) var(--pro-font); text-align-last: right; appearance: none; } .mode option { background: var(--pro-raised); color: var(--pro-text); } .mode.writes { color: var(--pro-record); font-weight: 600; }
    .few :is(.before, .after), .low :is(.now, .eye, .mode), .lane-head:not(.few) .more { display: none; } .low { display: flex; align-items: center; }
    .slim { padding: 0; justify-content: center; } .slim > :first-child, .slim :is(.eye, .mode, .before, .after, .more), .slim::before { display: none; }
    .frame { position: absolute; z-index: 1; top: -5u; bottom: -5u; border: 1px solid var(--pro-accent); background: var(--pro-accent-soft); pointer-events: none; } .frame i { position: absolute; top: 0; bottom: 0; width: var(--pro-grip); cursor: ew-resize; pointer-events: var(--pro-hands, auto); } .frame .a { right: 100%; } .frame .b { left: 100%; } .frame i::after { content: ""; position: absolute; top: 25%; bottom: 25%; width: 4u; background: var(--pro-accent); } .frame .a::after { right: 0; } .frame .b::after { left: 0; }
    .cue { position: absolute; z-index: 1; width: 7u; height: 7u; margin: -3.500u; rotate: 45deg; background: var(--key, var(--pro-ground)); box-shadow: 0 0 0 1.5px var(--line-colour), 0 0 0 2.5px var(--key-edge, transparent); opacity: .55; pointer-events: none; } .what { position: absolute; right: calc(max(16u, var(--pro-end) + 5u) + 7u); bottom: 0; font-size: var(--pro-hint-size); line-height: 1; color: var(--ink, var(--line-colour)); background: var(--back); white-space: nowrap; pointer-events: none; } .what.high { bottom: auto; top: 0; }
    :host(:state(boxes)) { z-index: 4; } :host(:state(picks)) .frame { display: none; } .box { position: absolute; z-index: 3; border: 1px solid var(--pro-accent); background: var(--pro-accent-soft); pointer-events: none; }
    .arm { position: absolute; z-index: 3; width: var(--pro-grip); height: var(--pro-grip); margin: calc(var(--pro-grip) / -2); cursor: grab; touch-action: none; display: var(--pro-hands, grid); place-items: center; pointer-events: auto; } .arm::after { content: ""; width: 7u; height: 7u; border-radius: 50%; background: var(--arm, var(--pro-text)); box-shadow: 0 0 0 1px var(--key, var(--pro-ground)); } @hover { .arm:hover::after { width: 10u; height: 10u; } .frame i:hover::after { top: 12.5%; bottom: 12.5%; } } .lines .stems { stroke: var(--arm, var(--pro-text)); stroke-width: 1; opacity: .7; }
    .float label { display: grid; grid-template-columns: 48px 112px; align-items: center; gap: 8px; padding: 2px 4px; font-size: var(--pro-label-size); color: var(--pro-muted); } .float label > :is(input, select) { height: max(24px, var(--pro-row)); min-width: 0; padding: 0 6px; border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); background: var(--pro-field); color: var(--pro-text); font: var(--pro-type-size) var(--pro-figures); } .float label > :focus-visible { outline: none; border-color: var(--pro-accent); box-shadow: 0 0 0 1px var(--pro-accent); } input::selection { background: var(--pro-accent); color: var(--pro-on-accent); }
  `)];

  build() {
    this.states = this.attachInternals().states ?? new Set();
    this.shadowRoot.innerHTML = `<div class="lane-head" hidden><div><span class="name"></span><input class="now" type="text" autocomplete="off" spellcheck="false" role="spinbutton"></div><div><button class="before">${icon('previous')}</button><button class="add"></button><button class="after">${icon('next')}</button><button class="eye"></button><select class="mode" aria-label="Mode"></select><button class="more" title="More" aria-label="More" aria-haspopup="menu">${icon('more')}</button></div></div>
      <div class="area" tabindex="-1"><div class="rest" hidden></div><svg class="lines" aria-hidden="true"><path class="fill"/><path class="by"/><path class="way"/><path class="stems"/><path class="hit"/></svg><div class="frame" hidden><i class="a" data-part="start"></i><i class="b" data-part="end"></i></div><slot></slot><i class="arm" data-part="0" hidden></i><i class="arm" data-part="1" hidden></i><div class="box" hidden></div><i class="cue" hidden></i><span class="what" aria-hidden="true" hidden></span></div>`;
    this.setAttribute('role', 'group');
    this.hands();
    this.addEventListener('keydown', (e) => this.byKey(e));
    this.addEventListener('focusin', (e) => { if (e.target.localName === 'pro-keyframe') this.stop(e.target); });
    this.$('.add').addEventListener('click', () => this.toggleHere());
    for (const [name, d] of [['.before', -1], ['.after', 1]]) this.$(name).addEventListener('click', () => this.go(d));
    this.$('.eye').addEventListener('click', () => this.sets('on', !this.on));
    this.$('.mode').addEventListener('change', (e) => { e.stopPropagation(); this.sets('write', e.target.value); });
    this.$('.mode').addEventListener('input', (e) => e.stopPropagation());
    this.$('.more').addEventListener('click', (e) => this.lists(e.currentTarget));
    const now = this.$('.now'), fill = this.fill = () => { now.classList.remove('wrong'); now._was = now.value = this.say(this.here); };
    now.addEventListener('keydown', (e) => { if (!((e.metaKey || e.ctrlKey) && /^[zy]$/i.test(e.key))) e.stopPropagation(); if (e.isComposing) return; const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); const from = this.list; this.setHere(this.here + d * this.range.step * (e.shiftKey ? FINE : 1)); fill(); this.run(from, (f) => this.told(f)); } if (e.key === 'Enter') { this.typeHere(now.value); now.select(); } if (e.key === 'Escape') { fill(); now.blur(); } });
    now.addEventListener('focus', () => now.select()); now.addEventListener('blur', () => { this.typeHere(now.value); fill(); });
    for (const t of ['input', 'change']) now.addEventListener(t, (e) => { e.stopPropagation(); now.classList.toggle('wrong', now.value.trim() !== '' && Number.isNaN(read(now.value, this.range))); });
    this._follow = (e) => { if (e.detail === 'time') this.passed(); };
    this._target = (e) => this.touched(e);
  }
  connectedCallback() {
    super.connectedCallback();
    this._size ??= new ResizeObserver(() => { this._key = ''; this.stir(); }); this._size.observe(this.$('.area'));
    this._watch ??= new MutationObserver(() => this.stir()); this._watch.observe(this, { childList: true });
    this._tl = this.closest('pro-timeline'); this._tl?.addEventListener('view', this._follow);
    this.draw();
  }
  disconnectedCallback() { super.disconnectedCallback(); this._size.disconnect(); this._watch.disconnect(); this._tl?.removeEventListener('view', this._follow); this.bind(null); }

  // Where it stands: under a lane, over a clip, or by itself.
  get clip() { return this.closest('pro-clip'); }
  get start() { return this.clip?.start ?? 0; }
  get long() { return this.clip ? this.clip.length : this._tl?.length ?? this.length ?? 10; }
  get T() {
    if (this._tl) return this._tl.T;
    const key = [this.units, this.fps, this.tempo, this.meter].join('/'); if (this._T?.key !== key) this._T = Object.assign(timeOf(this), { key });
    return this._T;
  }
  get now() { return this._tl ? this._tl.time - this.start : this.time ?? 0; }
  get plays() { return this._tl ? this._tl.playing : this.playing; }
  get points() { return [...this.children].filter((c) => c.localName === 'pro-keyframe').sort((a, b) => a.time - b.time); }
  get chosen() { return this.points.filter((k) => k.selected); }
  get control() { return this.target ? this.getRootNode().querySelector(this.target) : null; }
  // What it says itself, else what its control says.
  get range() { const c = this.control, is = (k, or) => (this[k] === '' ? null : this[k]) ?? c?.[k] ?? or; return { min: is('min', 0), max: is('max', 100), step: is('step', 1) || 0.01, unit: is('unit', ''), taper: is('taper', 'linear'), signed: c?.signed ?? false, floor: c?.floor ?? '' }; }
  get rest() { return this.value ?? this.default ?? this.control?.default ?? this.range.min; }
  say(v) { return say(snapTo(v, this.range.step * FINE), this.range); }
  place(v) { return toPosition(v, this.range); }

  get handled() { return this.list; }
  // The list an app keeps: what it is, and what `change` and `restore` hold.
  get list() { return this.points.map(({ time, value, ease }) => ({ time, value, ease })); }
  set list(v) { this.put(v); }
  // Each of the list is a key that is there, by `el`, or a new one. What is not in it goes.
  put(list) {
    list = [...list].sort((a, b) => a.time - b.time); const keep = childrenFor(list, this.points, ['time', 'value', 'ease'], () => document.createElement('pro-keyframe'));
    for (const [i, p] of list.entries()) {
      const el = keep[i];
      el.time = p.time; el.value = p.value; el.ease = p.ease ?? 'line'; if (p.selected !== undefined) el.selected = p.selected;
      if (el.parentNode !== this) putIn(this, el);
    }
    const is = new Set(keep); for (const k of this.points) if (!is.has(k)) takeOut(k);
    this.stir();
  }
  get full() { return this.points.map((el) => ({ el, time: el.time, value: el.value, ease: el.ease, selected: el.selected })); }
  // Keys that are chosen in several rows of one timeline go together.
  get kin() { return this._tl ? [...this._tl.querySelectorAll('pro-automation')].filter((r) => r._built) : [this]; }
  rows(key) { return key.selected ? [this, ...this.kin.filter((r) => r !== this && r.chosen.length)] : [this]; }
  // Only these stay chosen.
  only(...keep) { for (const r of this.kin) { const was = r.chosen.length; for (const k of r.points) k.selected = keep.includes(k); if (r !== this && was && !r.chosen.length) r.chose(); } }
  // The keys of one row that are on their way: how far they can go, since none goes past
  // one that stays, and how all of it was.
  going(keys) {
    const was = this.full, set = was.filter((p) => keys.includes(p.el)), stay = was.filter((p) => !keys.includes(p.el)), least = this.T.least, near = (p, d) => stay.filter((s) => (s.time - p.time) * d > 0).map((s) => s.time - d * least - p.time);
    return { row: this, list: this.list, was, set, stay, lo: Math.max(...set.map((p) => Math.max(-p.time, ...near(p, -1)))), hi: Math.min(...set.map((p) => Math.min(this.long - p.time, ...near(p, 1)))) };
  }
  // What several rows went through is one change, the timeline's own: `from.keys` is [{ row, list }].
  tellAll(all, once) {
    if (all.length < 2) { this.told(all[0].list, once); return; }
    const keys = (now) => all.map(({ row, list }) => ({ row, list: now ? row.list : list }));
    if (JSON.stringify(all.map((r) => r.list)) === JSON.stringify(all.map((r) => r.row.list))) return;
    if (once) for (const { row } of all) row.live(); this._tl.emit('change', { from: { keys: keys() }, to: { keys: keys(true) }, prop: 'keys' });
  }
  live() { this.emit('input', { value: this.list }); }
  // `once` for what is done in one go: nothing was told of it yet.
  told(from, once) { const to = this.list; if (JSON.stringify(from) === JSON.stringify(to)) return; if (once) this.live(); this.emit('change', { from, to }); }
  restore(v) { if (!Array.isArray(v)) { super.restore(v); return; } this.put(v.map((p) => ({ ...p, selected: false }))); this.live(); }

  valueAt(t, list = this.points) {
    if (!list.length) return this.rest;
    const i = list.findLastIndex((k) => k.time <= t + EPS);
    if (i < 0) return list[0].value;
    const a = list[i], b = list[i + 1];
    if (!b || a.ease === 'hold') return a.value;
    const pa = this.place(a.value), pb = this.place(b.value);
    return fromPosition(pa + (pb - pa) * eased(a.ease, clamp((t - a.time) / (b.time - a.time), 0, 1)), this.range);
  }

  // The keys and what is drawn under them, once a frame.
  stir() { if (this._stirred || !this._built) return; this._stirred = true; requestAnimationFrame(() => { this._stirred = false; if (!this.isConnected) return; this._key = ''; if (this._tl && !this._tl.seen) this._tl.look(); else this.paint(this._tl?.seen); this.passed(); }); }
  // By the timeline as the view changes, with the place of a clip taken off; alone it is all in view.
  paint(v) {
    const area = this.$('.area'), long = this.long; let zoom, from, to, u = 1;
    if (this._tl) { if (!v) return; ({ zoom, u } = v); const s = v.wide / zoom / 2; from = Math.max(0, (Math.floor(v.from / s) - 1) * s - this.start); to = Math.min(long, (Math.floor(v.from / s) + 4) * s - this.start); if (to <= from) return; } else { zoom = area.clientWidth / long; from = 0; to = long; }
    if (this._tl && !this.clip) veiled(this, veilsOver(v.veils, this.parentElement, 0, long), this.$('.frame')); // In a clip the clip does it.
    const h = area.clientHeight; if (h) this.headed(v); const key = `${zoom}/${from}/${to}/${h}/${long}`;
    if (key === this._key || !h) return;
    this._key = key; this._view = { zoom, from, to, h };
    const keys = this.points, x = (t) => (t * zoom).toFixed(1), y = (val) => ((1 - this.place(val)) * h).toFixed(1), on = keys.filter((k) => k.time >= from - EPS && k.time <= to + EPS), dots = [[from, this.valueAt(from)]];
    const near = [keys.findLast((k) => k.time < from), ...on].filter(Boolean);
    for (const k of near) {
      const next = keys[keys.indexOf(k) + 1]; if (k.time >= from) dots.push([k.time, k.value]);
      if (!next) continue;
      if (k.ease === 'hold') { if (next.time <= to) dots.push([next.time - EPS, k.value]); } else if (bend(k.ease)) { const a = Math.max(k.time, from), b = Math.min(next.time, to), n = clamp(Math.ceil((b - a) * zoom / 4), 2, 200); for (let i = 1; i < n; i += 1) dots.push([a + (b - a) * i / n, this.valueAt(a + (b - a) * i / n)]); }
    }
    dots.push([to, this.valueAt(to)]);
    const way = `M${dots.map(([t, val]) => `${x(t)} ${y(val)}`).join('L')}`;
    this.$('.way').setAttribute('d', way); this.$('.hit').setAttribute('d', way); this.$('.fill').setAttribute('d', `${way}L${x(to)} ${h + 7 * u}L${x(from)} ${h + 7 * u}Z`);
    if (v) this.names(v, long * zoom, h);
    area.classList.toggle('none', !keys.length); area.tabIndex = keys.length ? -1 : 0;
    this.stop(keys.find((k) => k.tabIndex === 0) ?? keys[0]);
    const chosen = keys.filter((k) => k.selected), frame = this.$('.frame'), pc = (t) => `calc(${t} / var(--of) * 100%)`; frame.hidden = chosen.length < 2;
    if (!frame.hidden) { const [a, b] = [chosen[0].time, chosen.at(-1).time]; frame.style.setProperty('--from', a); frame.style.setProperty('--far', b - a); }
    // The two arms of a curve, for the one key that is chosen.
    const k = chosen.length === 1 ? chosen[0] : null, next = k && keys[keys.indexOf(k) + 1], b = next && bend(k.ease), arms = this.shadowRoot.querySelectorAll('.arm'), stems = this.$('.stems');
    for (const a of arms) a.hidden = !b;
    if (b) {
      const at = [[b[0], b[1]], [b[2], b[3]]].map(([bx, by]) => [k.time + bx * (next.time - k.time), this.place(k.value) + by * (this.place(next.value) - this.place(k.value))]);
      at.forEach(([t, p], i) => { arms[i].style.left = pc(t); arms[i].style.top = `${(1 - p) * 100}%`; });
      const xy = ([t, p]) => `${x(t)} ${((1 - p) * h).toFixed(1)}`; stems.setAttribute('d', `M${x(k.time)} ${y(k.value)}L${xy(at[0])}M${x(next.time)} ${y(next.value)}L${xy(at[1])}`);
    } else stems.setAttribute('d', ''); if (this.clip) this.$('.by').setAttribute('d', way + (stems.getAttribute('d') ?? ''));
  }
  // One row where there is no height for two, and in either only the buttons that fit.
  headed(v) {
    const head = this.$('.lane-head'); if (head.hidden) return;
    const u = v?.u ?? 1, grip = v?.grip ?? head.lastElementChild.offsetHeight, w = v?.head ?? head.offsetWidth, low = this.offsetHeight < 2 * grip - 6 * u;
    for (const [k, is] of [['slim', w < 72 * u], ['low', low], ['few', low || w - 16 * u < (this.$('.mode').hidden ? 4 : 4.5) * grip]]) head.classList.toggle(k, is);
  }
  // The menu of what is not seen.
  lists(at) {
    const away = (s) => { const b = this.$(s); return !b.hidden && !b.offsetWidth; }, lines = [];
    for (const [s, d] of [['.before', -1], ['.after', 1]]) lines.push({ text: this.$(s).ariaLabel, off: this.$(s).disabled, act: () => this.go(d) });
    if (away('.eye')) lines.push({ text: 'Use it', on: this.on, off: this.$('.eye').disabled, act: () => this.sets('on', !this.on) });
    if (away('.mode')) for (const o of this.$('.mode').options) lines.push({ text: o.text, on: o.value === this.write, off: this.$('.mode').disabled, act: () => o.value !== this.write && this.sets('write', o.value) });
    (this._menu ??= menuOf(this.shadowRoot.appendChild(document.createElement('div')), 'More'))(at, lines, (i) => lines[i].act());
  }
  // One press: what it is now, told as a change.
  sets(prop, v) { const was = this[prop]; this.restore({ [prop]: v }); this.tells({ [prop]: was }); }
  // Over a clip it says what the line is, before the hold of its fade and away from the line:
  // whole, beside the name, or not at all.
  names(v, w, h) {
    const el = this.$('.what'), { clip, label } = this, low = clip && !clip._top; el.hidden = !clip || label === ProAutomation.props.label || h < 14 * v.u || w < wide(label, v.small) + 28 * v.u + Math.max(16 * v.u, v.end + 5 * v.u) + (low ? wide(clip.label, v.font) : 0);
    if (!el.hidden) { el.textContent = label; el.classList.toggle('high', this.place(this.valueAt(this.long)) * h < 14 * v.u); }
  }
  stop(el) { if (el) for (const k of this.points) { const i = k === el ? 0 : -1; if (k.tabIndex !== i) k.tabIndex = i; } }

  draw() {
    const { clip, range } = this, alone = !this._tl && !clip, headed = !clip && (Boolean(this._tl) || this.showHead), s = this.style, tool = this._tl?.tool ?? this.tool;
    for (const [k, is] of [['clip', clip], ['alone', alone], ['headed', headed], ['all', clip && /automate|paint/.test(tool)]]) inState(this, k, is);
    this.setAttribute('aria-label', named(this));
    if (alone) s.setProperty('--of', this.long); else s.removeProperty('--of');
    if (this.color) s.setProperty('--line-colour', tint(this.color)); else s.removeProperty('--line-colour');
    if (this.height) s.setProperty('--tall', `calc(${this.height}px * var(--pro-scale))`); else s.removeProperty('--tall');
    const rest = this.$('.rest'); rest.hidden = this.default === null || !this.points.length; if (!rest.hidden) rest.style.top = `${(1 - this.place(this.default)) * 100}%`;
    this.$('.lane-head').hidden = !headed; this.$('.name').textContent = this.label; this.$('.name').title = this.label;
    this.$('.eye').innerHTML = icon(this.on ? 'eye' : 'hidden'); this.$('.eye').setAttribute('aria-label', this.on ? 'Leave it out' : 'Use it'); this.$('.eye').classList.toggle('is', this.on);
    const mode = this.$('.mode'), modes = (this.modes || (this.target ? 'off read touch latch' : '')).split(/\s+/).filter(Boolean); inState(this, 'out', !this.on || (modes.includes('off') && this.write === 'off')); mode.hidden = !modes.length; this.$('.eye').hidden = modes.includes('off'); // Which says the same.
    if (mode.dataset.of !== modes.join()) { mode.dataset.of = modes.join(); mode.replaceChildren(...modes.map((m) => new Option(m[0].toUpperCase() + m.slice(1), m))); } mode.value = this.write; mode.classList.toggle('writes', /touch|latch/.test(this.write));
    for (const [n, text] of [['.before', 'Previous key'], ['.after', 'Next key']]) this.$(n).setAttribute('aria-label', text);
    // A control further down the page is not alive yet, and says its range when it is.
    const c = this.control; if (c?.localName.includes('-') && !c._built) requestAnimationFrame(() => this.touch());
    const said = JSON.stringify(range); if (said !== this._range) { this._range = said; for (const k of this.points) k.touch?.(); }
    this.bind(this.target && this.write !== 'off' ? this.control : null);
    this._key = ''; this.stir(); this.here_(); this.passed();
  }

  // The playhead: the number there, and whether a key stands on it.
  get here() { return this.valueAt(this.now); }
  keyAt(t) { return this.points.find((k) => Math.abs(k.time - t) <= this.T.least / 2 + EPS) ?? null; }
  here_() {
    if (this.$('.lane-head').hidden) return;
    const now = this.$('.now'), at = this.keyAt(this.now), add = this.$('.add'), keys = this.points, t = this.now, half = this.T.least / 2;
    if (this.shadowRoot.activeElement !== now || now._was === now.value) this.fill(); now.setAttribute('aria-label', named(this)); now.setAttribute('aria-valuenow', this.here); now.setAttribute('aria-valuetext', this.say(this.here));
    now.readOnly = add.hidden = this.$('.mode').disabled = this.$('.eye').disabled = Boolean(this._tl?.readonly);
    if (add._is !== Boolean(at)) { add._is = Boolean(at); add.innerHTML = icon(at ? 'keyframe-filled' : 'keyframe'); add.classList.toggle('is', add._is); add.setAttribute('aria-label', at ? 'Take the key off' : 'Add a key here'); }
    this.$('.before').disabled = !keys.some((k) => k.time < t - half); this.$('.after').disabled = !keys.some((k) => k.time > t + half);
    for (const k of keys) inState(k, 'now', k === at);
  }
  // One key more, or another value for the one that is there.
  setHere(v) { const { min, max } = this.range, t = this.T.frame(this.now), at = this.keyAt(t); v = clamp(v, min, max); this.put(at ? this.full.map((p) => (p.el === at ? { ...p, value: v } : p)) : [...this.full, { time: t, value: v, ease: this.easeAt(t) }]); this.live(); }
  setsHere(v) { const from = this.list; this.setHere(v); this.told(from); }
  easeAt(t) { return this.points.findLast((k) => k.time <= t)?.ease ?? 'line'; }
  typeHere(text) { const v = read(text, this.range); if (!Number.isNaN(v) && this.say(v) !== this.say(this.here)) this.setsHere(v); }
  toggleHere() { const at = this.keyAt(this.now); if (at) this.drop([at]); else this.setsHere(this.here); }
  go(d) { const t = this.now, half = this.T.least / 2 + EPS, to = d < 0 ? this.points.findLast((k) => k.time < t - half) : this.points.find((k) => k.time > t + half); if (!to) return; if (this._tl) { this._tl.seek(this.start + to.time, true); this._tl.reveal(); } else { this.time = to.time; this.emit('seek', { time: to.time }); } }
  drop(keys, all = [this]) {
    const from = all.map((row) => ({ row, list: row.list })), near = this.points[Math.max(0, this.points.indexOf(keys[0]) - 1)];
    for (const r of all) r.put(r.full.filter((p) => (r === this ? !keys.includes(p.el) : !p.selected)));
    this.tellAll(from, true); const to = near?.isConnected ? near : this.points[0]; if (document.activeElement === document.body && to) { this.stop(to); to.focus(softly); }
  }

  hands() {
    const area = this.$('.area'), box = this.$('.box'), rect = () => area.getBoundingClientRect(), at = (g) => (g.x0 - rect().left) / this._view.zoom;
    const tool = () => this._tl?.tool ?? this.tool, lines = (g, by) => { const free = g.free || (this._tl && !this._tl.snap); return free || !this._tl ? null : this._tl.nearest(by.map((t) => t + this.start), {}); };
    const frame = (t) => this.T.frame(t + this.start) - this.start;
    let act = null, added = null, hit = null;
    const show = (g, k) => readout.at(g, `${this.T.write(this.start + k.time)}   ${this.say(k.value)}`, g.touch ? Infinity : rect().top + (1 - this.place(k.value)) * this._view.h - 9 * (this._tl?.view.u ?? 1)), told = ({ row }) => row.live(), live = () => this.live(), back = (was) => { this.put(was); live(); };

    // Keys go along and up together, those of other rows too.
    const moving = (key, more = {}) => {
      const { range } = this, all = (more.both ? [this] : this.rows(key)).map((r) => r.going(r !== this ? r.chosen : more.both ?? (key.selected ? this.chosen : [key]))), [{ set, stay }] = all, k0 = set.find((p) => p.el === key), h = this._view.h, lo = Math.max(...all.map((r) => r.lo)), hi = Math.min(...all.map((r) => r.hi));
      if (more.from) all[0].list = more.from;
      const rests = [this.default, ...stay.map((s) => s.value)].filter((v) => v !== null);
      return {
        move: (g) => {
          // Near one of the two ways for the first six pixels, it keeps to that way.
          const x = more.both || (Math.abs(g.dx) < 6 && Math.abs(g.dy) > Math.abs(g.dx)) ? 0 : g.dx, y = !more.both && Math.abs(g.dy) < 6 && Math.abs(g.dx) >= Math.abs(g.dy) ? 0 : g.dy, zoom = this._view.zoom, copy = g.copy && !more.both;
          const by = clamp((() => { const d = x / zoom, to = x ? lines(g, [k0.time + d]) : null; this._tl?.line(to); return frame(k0.time + d + (to?.by ?? 0)) - k0.time; })(), copy ? -k0.time : lo, copy ? Infinity : hi);
          let p = this.place(k0.value) - y / h; const rest = g.free ? undefined : rests.map((v) => this.place(v)).sort((a, b) => Math.abs(a - p) - Math.abs(b - p))[0]; if (rest !== undefined && y && Math.abs(rest - p) * h < (g.fine ? 4 * FINE : 4)) p = rest;
          const to = y ? clamp(snapTo(fromPosition(p, range), range.step * (g.fine || g.free ? FINE : 1)), range.min, range.max) : k0.value, dp = this.place(to) - this.place(k0.value);
          for (const r of all) {
            const own = r.row.range, moved = r.set.map((s) => ({ ...s, time: Number((s.time + (x ? by : 0)).toFixed(6)), value: s === k0 ? to : dp ? clamp(snapTo(fromPosition(r.row.place(s.value) + dp, own), own.step * FINE), own.min, own.max) : s.value }));
            r.row.put(copy ? [...r.was.map((s) => ({ ...s, selected: false })), ...moved.map((m) => ({ ...m, el: undefined, selected: true }))] : [...r.stay, ...moved]);
            for (const m of copy ? [] : moved) m.el.toggleAttribute('held', true);
            if (r === all[0]) show(g, moved[set.indexOf(k0)]);
          }
          all.forEach(told);
        },
        end: () => this.tellAll(all), cancel: () => { for (const r of all) r.row.put((r === all[0] && more.was) || r.was); all.forEach(told); },
      };
    };
    const adding = (t, v = this.valueAt(t)) => { const was = this.full, from = this.list, el = document.createElement('pro-keyframe'), n = frame(clamp(t, 0, this.long)), there = this.keyAt(n); if (there) return moving(there); this.put([...was.map((p) => ({ ...p, selected: false })), { el, time: n, value: snapTo(v, this.range.step * FINE), ease: this.easeAt(n), selected: true }]); this.only(el); this.stop(el); el.focus(softly); added = el; return { ...moving(el, { from, was }), click: () => this.told(from, true) }; };
    // Both arms of a curve go up or down.
    const bending = (a, b) => { const from = this.list, was = this.full, e = bend(a.ease), high = (this.place(b.value) - this.place(a.value)) * this._view.h; return { move: (g) => { const d = high ? -g.dy / high : 0; a.ease = [e[0], clamp(e[1] + d, 0, 1), e[2], clamp(e[3] + d, 0, 1)].map((n) => Number(n.toFixed(3))).join(); live(); }, end: () => this.told(from), cancel: () => back(was) }; };
    const arming = (i) => { const from = this.list, was = this.full, k = this.chosen[0], next = this.points[this.points.indexOf(k) + 1], e = [...bend(k.ease)], w = (next.time - k.time) * this._view.zoom, high = (this.place(next.value) - this.place(k.value)) * this._view.h; return { move: (g) => { const n = [...e]; n[i * 2] = clamp(e[i * 2] + g.dx / w, 0, 1); n[i * 2 + 1] = high ? clamp(e[i * 2 + 1] - g.dy / high, 0, 1) : n[i * 2 + 1]; k.ease = n.map((x) => Number(x.toFixed(3))).join(); live(); }, end: () => this.told(from), cancel: () => back(was) }; };
    // The ends of the frame round several keys: the time between them grows or shrinks.
    const scaling = (part) => {
      const from = this.list, was = this.full, set = was.filter((p) => p.selected), stay = was.filter((p) => !p.selected), [a, b] = [set[0].time, set.at(-1).time], still = part === 'start' ? b : a, least = this.T.least, closest = Math.min(...set.slice(1).map((p, i) => p.time - set[i].time)), lo = Math.max(0, ...stay.filter((s) => s.time < a).map((s) => s.time + least)), hi = Math.min(this.long, ...stay.filter((s) => s.time > b).map((s) => s.time - least));
      return { move: (g) => { const t = clamp(frame((part === 'start' ? a : b) + g.dx / this._view.zoom), lo, hi), k = Math.max(least / closest, (t - still) / ((part === 'start' ? a : b) - still)); this.put([...stay, ...set.map((p) => ({ ...p, time: frame(still + (p.time - still) * k) }))]); readout.at(g, `${Math.round(k * 100)}%`); live(); }, end: () => this.told(from), cancel: () => back(was) };
    };
    // Drawn freely, and in the end as few keys as it takes.
    const painting = (g) => {
      const from = this.list, was = this.full, dots = [], h = this._view.h, by = Math.max(2 / h, Math.abs(this.place(this.range.min + this.range.step / 2) - this.place(this.range.min))), one = (ev) => { const r = rect(), t = clamp((ev.x - r.left) / this._view.zoom, 0, this.long), p = clamp(1 - (ev.y - r.top) / h, 0, 1), last = dots.at(-1); if (last) { const back = Math.sign(t - last[0]) !== Math.sign(last[0] - (dots.at(-2)?.[0] ?? last[0])); if (back) { const [a, b] = [Math.min(t, last[0]), Math.max(t, last[0])]; for (let i = dots.length - 2; i >= 0; i -= 1) if (dots[i][0] > a && dots[i][0] < b) dots.splice(i, 1); } } dots.push([t, p]); };
      const put = () => { const line = [...dots].sort((a, b) => a[0] - b[0]), [a, b] = [frame(line[0][0]), frame(line.at(-1)[0])]; this.put([...was.filter((p) => p.time < a - EPS || p.time > b + EPS), ...this.keysOf(line, by)]); live(); };
      one({ x: g.x0, y: g.y0 }); put();
      return { move: (ev) => { one(ev); put(); readout.at(ev, this.say(fromPosition(dots.at(-1)[1], this.range))); }, end: () => this.told(from), click: () => this.told(from), cancel: () => back(was) };
    };
    const boxing = (g) => {
      if (!this.chooses) return {};
      const kin = this.kin, had = g.event.shiftKey || (MAC ? g.event.metaKey : g.event.ctrlKey) ? kin.flatMap((r) => r.chosen) : [], r = rect(), x0 = g.x0 - r.left, y0 = g.y0 - r.top, back = () => this.only(...had);
      return {
        move: (ev) => {
          const n = rect(), [a, b] = [x0, ev.x - n.left].sort((p, q) => p - q), [c, d] = [y0, ev.y - n.top].sort((p, q) => p - q); box.hidden = false; box.style.cssText = `left:${a}px;top:${c}px;width:${b - a}px;height:${d - c}px`; inState(this, 'boxes', true);
          // The frame round what is chosen comes when the box has done its work.
          for (const row of kin) { inState(row, 'picks', true); const q = row.$('.area').getBoundingClientRect(), v = row._view; if (v) for (const k of row.points) { const x = q.left - n.left + k.time * v.zoom, y = q.top - n.top + (1 - row.place(k.value)) * v.h; k.selected = had.includes(k) || (x >= a - 4 && x <= b + 4 && y >= c - 4 && y <= d + 4); } }
        },
        end: () => { for (const row of kin) if (row === this || row.chosen.length) row.chose(); }, cancel: back, click: () => { back(); this.chose(); },
      };
    };
    const pressed = (key, e) => {
      const more = e.shiftKey || (MAC ? e.metaKey : e.ctrlKey), was = key.selected;
      if (more) key.selected = !was; else if (!was) this.only(key);
      this.stop(key); key.focus(softly); this.chose();
      if (this._tl?.readonly) return { click: () => { if (!more && was) { this.only(key); this.chose(); } } };
      return { ...moving(key), click: () => { if (e.altKey) this.drop([key]); else if (!more && was) { this.only(key); this.chose(); } } };
    };
    // In a timeline that is only read a key can be chosen, as a clip is, and the rest is the timeline's.
    const keyIn = (g) => g.path.find((n) => n.localName === 'pro-keyframe'), yields = (g) => this._tl?.readonly && !(keyIn(g) && this.chooses);
    drag(this, {
      swipe: (g) => (yields(g) || (!this._tl?.readonly && g.path.some((n) => n.localName === 'pro-keyframe' || n.dataset?.part) || tool() === 'paint') ? null : 'both'),
      start: (g) => {
        // What opens over it, a menu or the fields of a key, is no part of the picture.
        if (g.path.some((n) => n.popover || n.classList?.contains('lane-head')) || !this._view || yields(g)) return false;
        const key = keyIn(g); if (this._tl?.readonly) { hit = null; act = pressed(key, g.event); return undefined; }
        const part = g.path.find((n) => n.dataset?.part)?.dataset.part, t = at(g), y = g.y0 - rect().top, line = (1 - this.place(this.valueAt(t))) * this._view.h, near = g.path.includes(this.$('.hit')) || Math.abs(y - line) <= 6;
        hit = key ?? null; act = null;
        if (tool() === 'erase') { act = key ? { click: () => this.drop([key]) } : boxing(g); return undefined; }
        if (/^[01]$/.test(part)) act = arming(Number(part)); else if (part) act = scaling(part);
        else if (key) { if (key !== heirOf(added)) added = null; act = pressed(key, g.event); } else if (tool() === 'paint') { this.take(); act = painting(g); }
        else if (near) {
          const all = this.points, i = all.findLastIndex((k) => k.time <= t), a = all[i], b = all[i + 1], f = b ? (t - a.time) / (b.time - a.time) : 0;
          if (g.copy && a && b) act = moving(a, { both: [a, b] }); else if (g.copy && (a ?? b)) act = moving(a ?? b, { both: [a ?? b] });
          else if (b && bend(a.ease) && f > 1 / 3 && f < 2 / 3 && !g.touch) act = bending(a, b); else { this.take(); act = adding(t); }
        } else { added = null; act = boxing(g); }
        return undefined;
      },
      move: (g) => { this.take(); act.move?.(g); },
      end: (g) => { act.end?.(g); over(); }, cancel: (g) => { act.cancel?.(g); over(); }, click: (g) => { act.click?.(g); over(); },
      // Twice on a key takes it off, unless the first of the two has just made it.
      option: () => false, // It takes a key away.
      double: (g) => { if (this._tl?.readonly) return; if (hit && hit !== heirOf(added)) this.drop([hit]); else if (!hit && !added) adding(at(g), fromPosition(1 - (g.y0 - rect().top) / this._view.h, this.range)).click?.(); added = null; },
    });
    // Where a press would put a key, while a mouse only looks. In the middle of a curve it bends it.
    const cue = this.$('.cue'), looks = (e) => {
      const path = e.composedPath(), t = this._view ? (e.clientX - rect().left) / this._view.zoom : 0, all = this.points, a = all.findLast((k) => k.time <= t), b = all.find((k) => k.time > t), f = a && b ? (t - a.time) / (b.time - a.time) : 0;
      cue.hidden = !this._view || e.type === 'pointerleave' || e.pointerType === 'touch' || e.buttons > 0 || e.altKey || /erase|paint/.test(tool()) || !path.includes(this.$('.hit')) || Boolean(b && bend(a?.ease ?? '') && f > 1 / 3 && f < 2 / 3);
      if (!cue.hidden) { cue.style.left = `${t * this._view.zoom}px`; cue.style.top = `${(1 - this.place(this.valueAt(t))) * 100}%`; }
    };
    for (const type of ['pointermove', 'pointerdown', 'pointerleave']) this.addEventListener(type, looks);
    const over = () => { readout.hide(); box.hidden = true; this._tl?.line(null); inState(this, 'boxes', false); for (const r of this.kin) inState(r, 'picks', false); for (const r of this.kin) for (const k of r.querySelectorAll('[held]')) k.removeAttribute('held'); this.leave(); };
  }
  // In a timeline in which nothing is chosen, a key is only held.
  get chooses() { return this._tl?.chooses !== false; }
  chose() { if (!this.chooses) { for (const k of this.points) k.selected = false; return; } const values = this.chosen; this.emit('choose', { value: values.at(-1) ?? null, values }); }
  // Keys out of drawn or recorded places, [time, 0..1], in order.
  keysOf(line, by) {
    const { zoom, h } = this._view ?? { zoom: 20, h: 32 }, out = new Map();
    for (const [x, p] of thin(line.map(([t, p]) => [t * zoom, p]), Math.max(by, 2 / h))) { const t = this.T.frame(x / zoom + this.start) - this.start; out.set(t.toFixed(5), { time: Number(t.toFixed(6)), value: snapTo(fromPosition(p, this.range), this.range.step), ease: 'line', selected: false }); }
    return [...out.values()];
  }

  byKey(e) {
    const mod = MAC ? e.metaKey : e.ctrlKey, at = e.composedPath()[0], key = at.localName === 'pro-keyframe' ? at : null, d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], up = { ArrowUp: 1, ArrowDown: -1 }[e.key], all = this.points, set = key?.selected ? this.chosen : key ? [key] : [];
    if (e.isComposing || (!key && at !== this.$('.area'))) return;
    const go = (k) => { if (k) { this.stop(k); k.focus(softly); this._tl?.reveal(this.start + k.time); } };
    // A run of keys is one change, from what it was before the first.
    const rows = key ? this.rows(key) : [this], of = (r) => (r === this ? set : r.chosen), run = (how) => { const from = this._run?.from ?? rows.map((row) => ({ row, list: row.list })); how(); for (const r of rows) r.live(); this.run(from, (f) => this.tellAll(f)); };
    // In a timeline that is only looked at the keys walk, choose and copy, and that is all.
    if (this._tl?.readonly && (e.altKey || !(mod ? /^[ac]$/i.test(e.key) : key && (d || /^(Home|End|Escape| )$/.test(e.key))))) return;
    if (e.key === ' ' && !isPress(e)) return;
    if (!this.chooses && (e.key === ' ' || (mod && e.key.toLowerCase() === 'a'))) return;
    if (mod && e.key.toLowerCase() === 'a') { for (const k of all) k.selected = true; this.chose(); }
    else if (mod && e.key.toLowerCase() === 'c' && set.length) { const t0 = Math.min(...rows.map((r) => r.start + of(r)[0].time)); this.constructor.kept = rows.map((row) => ({ row, keys: of(row).map((k) => ({ time: row.start + k.time - t0, value: k.value, ease: k.ease })) })); }
    // One row's keys go onto the row with the keyboard, those of several each back onto its own.
    else if (mod && e.key.toLowerCase() === 'v' && this.constructor.kept) {
      const kept = this.constructor.kept.filter((k) => k.row.isConnected || k.row === this), put = kept.length > 1 ? kept : [{ row: this, keys: (kept[0] ?? this.constructor.kept[0]).keys }], from = put.map(({ row }) => ({ row, list: row.list }));
      for (const { row, keys } of put) { const more = keys.map((p) => ({ ...p, time: row.T.frame(row.now + p.time), selected: true })); row.put([...row.full.filter((p) => !more.some((m) => Math.abs(m.time - p.time) < row.T.least / 2)).map((p) => ({ ...p, selected: false })), ...more]); }
      this.tellAll(from, true); go(this.chosen[0]);
    }
    else if (mod) return;
    else if (!key) { if (e.key !== 'Enter' && e.key !== ' ') return; this.setsHere(this.here); go(this.keyAt(this.now)); }
    else if (d && e.altKey) run(() => { const all = rows.map((r) => r.going(of(r))), by = clamp(d * stride(this._tl ?? { T: this.T }, e, key.time), Math.max(...all.map((r) => r.lo)), Math.min(...all.map((r) => r.hi))); for (const { row, stay, set: gone } of all) row.put([...stay, ...gone.map((p) => ({ ...p, time: Number((p.time + by).toFixed(6)) }))]); });
    else if (d) go(all[all.indexOf(key) + d]); else if (e.key === 'Home') go(all[0]); else if (e.key === 'End') go(all.at(-1));
    else if (up) run(() => { for (const r of rows) { const { min, max, step } = r.range; for (const k of of(r)) k.value = clamp(snapTo(k.value + up * step * (e.shiftKey ? FINE : 1), step * FINE), min, max); } });
    else if (e.key === 'Delete' || e.key === 'Backspace') this.drop(set, rows);
    else if (e.key === ' ') { key.selected = !key.selected; this.chose(); } else if (e.key === 'Enter') this.type(key);
    else if (e.key === 'Escape' && this.chosen.length) { this.only(); this.chose(); }
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  // Its value and its time, typed, and how it goes on.
  type(key) {
    this._form ??= float(this, { role: 'dialog', label: 'Keyframe', focus: 'first' });
    const f = this._form, now = () => this.T.write(this.start + key.time);
    f.el.innerHTML = '<label>Value<input class="v"></label><label>Time<input class="t"></label><label>To next<select class="e"></select></label>';
    const [v, t, e] = f.el.querySelectorAll('input, select'); v.value = this.say(key.value); t.value = now();
    const eases = { line: 'Straight', hold: 'Holds', smooth: 'Smooth', in: 'Starts slow', out: 'Ends slow' }; e.append(...Object.entries(eases).map(([k, text]) => new Option(text, k)), ...(eases[key.ease] ? [] : [new Option('Own curve', key.ease)])); e.value = key.ease;
    const keep = () => {
      const from = this.list, value = read(v.value, this.range), at = this.T.read(t.value, this.start + key.time) - this.start, others = this.points.filter((k) => k !== key), least = this.T.least, before = others.findLast((k) => k.time < key.time), after = others.find((k) => k.time > key.time), { min, max } = this.range;
      if (!Number.isNaN(value)) key.value = clamp(value, min, max); if (!Number.isNaN(at) && t.value !== now()) key.time = clamp(this.T.frame(at), before ? before.time + least : 0, after ? after.time - least : this.long); key.ease = e.value;
      this.told(from, true);
    };
    f.el.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); keep(); f.close('picked'); key.focus(); } };
    f.el.onchange = f.el.oninput = (ev) => { ev.stopPropagation(); if (ev.type === 'change' && ev.target === e) keep(); };
    f.show(key); v.select();
  }

  // Its control: it moves with the line, and what a hand does on it is written down.
  bind(c) {
    if (c === this._bound) return;
    for (const t of ['grab', 'input', 'release']) { this._bound?.removeEventListener(t, this._target); c?.addEventListener(t, this._target); }
    for (const a of ['automated', 'overridden']) this._bound?.removeAttribute(a);
    this._bound = c; this.overridden = false; c?.toggleAttribute('automated', true); this.passed();
  }
  passed() {
    this.here_();
    const c = this._bound, writes = /touch|latch/.test(this.write);
    if (this._pass) { if (!this.plays) this.passOver(); else this.sample(); }
    if (c && !this.overridden && !this._hand && !this._pass && this.points.length && this.on) c.value = snapTo(this.here, this.range.step * FINE);
    if (writes && this.overridden && this.plays) this.resume();
  }
  touched(e) {
    if (e.type === 'grab') { this._hand = true; if (this.plays && /touch|latch/.test(this.write)) this._pass ??= { from: this.list, was: this.full, dots: [] }; else { this.overridden = true; this._bound.toggleAttribute('overridden', true); } }
    if (this._pass && e.type !== 'release') this.sample();
    if (e.type === 'release') { this._hand = false; if (this._pass && this.write === 'touch') this.passOver(); }
  }
  sample() { const p = this._pass, t = Math.max(this.now, 0), last = p.dots.at(-1); if (last && t < last[0]) { this.passOver(); return; } if (last && t === last[0]) p.dots.pop(); p.dots.push([t, this.place(this._bound.value)]); }
  // What was written takes the place of what was there, and joins it again in .2 s.
  passOver() {
    const { from, was, dots } = this._pass; this._pass = null;
    const { step, min } = this.range, a = dots[0][0], b = dots.at(-1)[0], old = (t) => this.valueAt(t, was), end = Math.min(this.long, b + 0.2), before = Math.max(0, a - this.T.least), key = (t, value) => ({ time: this.T.frame(t), value: snapTo(value, step * FINE), ease: 'line', selected: false });
    this.put([...was.filter((p) => p.time < before - EPS), ...(before < a ? [key(before, old(before))] : []), ...this.keysOf(dots, Math.abs(this.place(min + step / 2) - this.place(min))), ...(end > b ? [{ ...key(end, old(end)), ease: was.findLast((p) => p.time <= end)?.ease ?? 'line' }] : []), ...was.filter((p) => p.time > end + EPS)]);
    this.told(from, true);
  }
  // The line has it again.
  resume() { this.overridden = false; this._bound?.removeAttribute('overridden'); this.passed(); }
}
ProKeyframe.define('pro-keyframe'); ProAutomation.define('pro-automation');
