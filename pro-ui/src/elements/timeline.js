// Clips on lanes against a ruler. Everything stands by its share of the whole
// length, so a zoom changes one width, and the playhead moves by itself: neither
// draws a clip. The hands are in timeline-hands.js, the keys in timeline-keys.js.
import { ProElement, sheet, esc, named, setHtml, inState } from '../core/element.js';
import { putIn } from '../core/children.js';
import { drag, dragging, zoom } from '../core/gesture.js';
import { clamp } from '../core/value.js';
import { canvas } from '../core/canvas.js';
import { icon } from '../core/icons.js';
import { dropZone } from '../core/drop.js';
import { heirs } from '../core/roving.js';
import { keepsScroll } from '../core/scroll.js';
import { sized, waits } from '../core/sized.js';
import { softly } from '../core/press.js';
import { cutName } from '../core/text.js';
import { readout } from '../core/readout.js';
import { timeOf, ticks, gridOf, giveWay, withFrames } from './timeline-time.js';
import { crowded } from './mark.js';
import { strip, stripCss } from './lane.js';
import { ProClip as Clip, spaced, wideNumber } from './clip.js';
import { hands, hover, hintsOf, stateOf, setState, elOf, landing, TOOLS } from './timeline-hands.js';
import { seams } from './timeline-seams.js';
import { keys, rulerKeys, handleKeys, ask } from './timeline-keys.js';
import { veilCss, veilsOf } from './timeline-veil.js';

export { ProLane } from './lane.js';
export { ProClip, ProTransition } from './clip.js';
export { ProMark } from './mark.js';
export { timeOf, ticks, gridOf } from './timeline-time.js';
export { esc };

const NEAR = 8; // Pixels within which an edge is taken by another one.
const END = 40; // The room after the end, which a view of all of it has as well.
const TALL = [0.5, 0.75, 1, 1.5, 2, 3]; // How many times its usual height a lane has, step by step.

export class ProTimeline extends ProElement {
  static says = 'Clips on lanes against a ruler, with a playhead, a loop and a range.';
  static help = TOOLS.select;
  static props = {
    length: 60, fps: 30, zoom: 20, snap: true, label: 'Timeline', units: 'timecode', tempo: 120, meter: '4/4', offset: 0, grid: '', swing: 0, endHandle: false,
    playing: false, follow: 'page', followWaits: false, start: null, cue: null, emptyPress: 'clear', emptyDrag: 'box',
    loop: false, loopStart: null, loopEnd: null, ranges: false, rangeStart: null, rangeEnd: null,
    tool: 'select', paintsOver: false, double: '', overlap: 'allow', ripple: 'off', gaps: false, edits: 'all', accepts: '', head: null, time: 0,
    readonly: false, chooses: true, keyStep: null, aside: false, cuts: false, laneScale: 1, wheel: '',
  };
  static css = [veilCss, sheet(`
    /* The ruler and what lies in it with it, and the line under them, which takes nothing of a hand's room. */
    :host { --high: calc(var(--pro-ruler) + var(--brace, 0px) + var(--strip, 0px) + 1px); --lane-usual: var(--pro-lane); display: flex; flex-direction: column; position: relative; isolation: isolate; min-height: 0; background: var(--pro-ground); }
    .scroll { flex: 1 1 auto; min-height: 0; overflow: auto; touch-action: pan-x pan-y; } .scroll[data-tool=paint] { touch-action: pan-y; --pro-cursor: crosshair; cursor: crosshair; } .scroll[data-tool=erase] { --pro-cursor: cell; cursor: cell; --pro-wash: repeating-linear-gradient(135deg, var(--pro-danger) 0 2px, transparent 2px 7px), color-mix(in srgb, var(--pro-danger) 20%, transparent); }
    /* What cuts, lays or takes off holds nothing by its ends. */ .scroll:is([data-tool=razor], [data-tool=paint], [data-tool=erase]) { --pro-hold: none; }
    .scroll[data-tool=razor] { --pro-cursor: crosshair; cursor: crosshair; } .scroll[data-tool=slip] { --pro-cursor: ew-resize; } .scroll[data-tool=automate] { --pro-back: 34%; --pro-back-ink: var(--pro-text); --pro-cursor: default; } :host(:state(sole)) .scroll:not([data-tool=automate]) { --pro-rest: 34%; --pro-rest-in: .6; --pro-rest-ink: var(--pro-text); } .scroll.line { --pro-cursor: ew-resize; cursor: ew-resize; }
    .all { --pro-lane: calc(var(--lane-usual) * var(--lane-tall, 1)); position: relative; min-height: 100%; min-width: 100%; display: flex; flex-direction: column; overflow: clip; } .wide { position: relative; flex: 1 0 auto; } .probe { position: absolute; visibility: hidden; width: 100u; height: var(--pro-leading); font-size: var(--pro-label-size); } .probe i { display: block; width: var(--pro-end); height: var(--pro-row); margin-left: var(--pro-grip); font: var(--pro-hint-size) var(--pro-figures); }
    .top { position: sticky; top: 0; z-index: 7; display: grid; grid-template-columns: var(--pro-lane-head) minmax(0, 1fr); height: var(--high); background: var(--pro-panel); border-bottom: 1px solid var(--pro-edge); }
    .now { position: sticky; left: 0; z-index: 3; display: flex; align-items: center; gap: var(--pro-gap); padding: 0 8u; background: var(--pro-panel); border-right: 1px solid var(--pro-edge); font-size: var(--pro-text-size); font-weight: 600; min-width: 0; contain: layout style; } .now .t { flex: 1; overflow: hidden; } .now .z { color: var(--pro-muted); } .now.slim .t { visibility: hidden; }
    /* A transport beside it shows the time: then it stands there alone, and words here are a heading over the names of the lanes. */
    :host([data-timed]) .now { padding-left: 10u; } :host([data-timed]) .now .t { display: none; } :host([data-timed]) .now .words::slotted(*) { font-size: var(--pro-label-size); font-weight: 400; color: var(--pro-muted); }
    .now ::slotted(*) { z-index: 2; } .now .words::slotted(*) { z-index: auto; } .edge { position: absolute; z-index: 1; right: calc(var(--pro-reach) / -2); top: 0; bottom: 0; width: var(--pro-grip); cursor: col-resize; touch-action: none; } .edge::after { content: ""; position: absolute; right: calc(var(--pro-reach) / 2 - 1px); top: 0; bottom: 0; width: 2px; } .edge:focus-visible { outline: none; } .edge:focus-visible::after { background: var(--pro-accent); } @hover { .edge:hover::after { background: var(--pro-text); } }
    .ruler { position: relative; cursor: ew-resize; touch-action: none; overflow: hidden; } .way { position: absolute; inset: 0; } .way:focus-visible { outline: none; } .ruler:has(.way:focus-visible)::after { content: ""; position: absolute; z-index: 1; inset: 0; outline: 2px solid var(--pro-accent); outline-offset: -2px; pointer-events: none; } .scale { position: absolute; left: 0; top: 0; bottom: 0; }
    /* What is outside the loop is dimmed, but no number is. */
    .lines { isolation: isolate; } .tick { position: absolute; bottom: 0; height: 6u; border-left: 1px solid var(--pro-edge); } .tick.big { z-index: 1; height: 12u; } .tick span { position: absolute; left: 1u; bottom: 0; padding: 0 3u 1px; background: var(--pro-panel); font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); white-space: nowrap; }
    .dim { position: absolute; top: 0; bottom: 0; background: var(--pro-panel); opacity: .6; pointer-events: none; } .part { position: absolute; left: calc(var(--a) / var(--span) * 100%); width: calc((var(--b) - var(--a)) / var(--span) * 100%); touch-action: none; } 
    /* An end reaches as far inside as out, and where it has no room outside, all of it inside: at the very beginning, where the edge of the heads lies over it too, and beside the handle of the very end. The middle keeps a grip of its own where there is one left, or else an end has a third at the most. */
    .part { --g: var(--pro-grip); --one: 100% / (var(--b) - var(--a)); --first: clamp(0px, var(--g) + var(--pro-reach) / 2 - var(--a) * var(--one), var(--g) + var(--pro-reach) / 2); --final: 0px; --most: max(100% / 3, 100% - var(--g)); --half: min(var(--g) / 2, (100% - var(--g)) / 2); } .ends .part { --final: clamp(0px, var(--g) - (var(--span) - var(--b)) * var(--one), var(--g)); }
    .part .end { position: absolute; z-index: 1; width: var(--g); height: var(--g); cursor: ew-resize; } .part .end.a { right: calc(100% - min(var(--most), max(var(--first), min(var(--half), 100% - var(--g) - var(--final))))); } .part .end.b { left: calc(100% - min(var(--most), max(var(--final), min(var(--half), 100% - var(--g) - var(--first))))); } .part::before { content: ""; position: absolute; left: 0; right: 0; }
    :host([readonly]) { --pro-hands: none; --pro-hold: none; --pro-pan: pan-x pan-y; --pro-cursor: default; } :host([readonly]) :is(.brace .end, .last), :host([readonly]) .brace::after { display: none; } :host([readonly]) .brace { pointer-events: none; }
    /* The loop: a light band between two solid ends with a grip line each, and its name where there is room. Switched off it is its outline alone. */
    .brace { --top: min(-2u, (var(--brace) - 14u) / -2); --edge: var(--pro-off); --mark: var(--pro-off); --end: transparent; top: calc(var(--top) * -1); height: 14u; min-width: 4px; box-shadow: inset 0 0 0 1px var(--edge); border-radius: 2px; color: var(--pro-muted); cursor: grab; } .brace.on { --edge: var(--pro-accent); --mark: var(--pro-on-accent); --end: var(--pro-accent); background: var(--pro-accent-soft); color: var(--pro-text); } .brace::before { top: var(--top); height: var(--pro-grip); } .brace .end { top: var(--top); }
    .brace::after { --mid: linear-gradient(var(--mark) 0 0); --all: linear-gradient(var(--end) 0 0); content: ""; position: absolute; inset: 0; border-radius: inherit; background: var(--mid) min(3u, 20%) 50% / 1px 6u, var(--mid) calc(100% - min(3u, 20%)) 50% / 1px 6u, var(--all) 0 0 / 7u, var(--all) 100% 0 / 7u; background-repeat: no-repeat; pointer-events: none; }
    .brace .name { position: absolute; inset: 0 7u; container-type: inline-size; font: var(--pro-hint-size)/14u var(--pro-font); white-space: nowrap; pointer-events: none; } :host([readonly]) .brace .name { inset: 0; } .name span { display: flex; align-items: center; gap: 3u; height: 100%; padding: 0 4u; } .name b { font-weight: inherit; } .name svg { flex: none; width: 10u; height: 10u; } @container (max-width: 5em) { .name b { display: none; } .name span { justify-content: center; padding: 0; } } @container (max-width: 1.8em) { .name span { display: none; } }
    /* What is seen of an end is less than what a hand takes, and answers in its place. */ .cap { position: absolute; z-index: 1; top: 0; bottom: 0; width: min(7u, 50%); border-radius: 1px; pointer-events: none; } .cap.a { left: 0; } .cap.b { right: 0; } .chosen .cap { width: min(4u, 50%); } .part .end:active + .cap { background: var(--pro-text); } .part .end:focus-visible { outline: none; } .end:focus-visible + .cap { outline: 2px solid var(--pro-accent); outline-offset: 1px; }
    @hover { .part .end:hover + .cap { background: var(--pro-text); } }
    .chosen { bottom: 0; height: 12u; background: var(--pro-accent-soft); box-shadow: inset 2px 0 var(--pro-accent), inset -2px 0 var(--pro-accent), inset 0 2px var(--pro-accent); cursor: ew-resize; } .chosen::before { bottom: 0; height: calc(var(--pro-ruler) / 2); } .chosen .end { bottom: 0; } .up .chosen { bottom: auto; top: var(--brace, 0px); } .up .chosen :is(.end, i) { bottom: auto; top: 0; } .up .chosen::before { bottom: auto; top: 0; }
    .from { position: absolute; bottom: 0; width: 9u; height: 10u; margin-left: -.5px; border: 1px solid var(--pro-text); background: var(--pro-panel); clip-path: polygon(0 0, 100% 50%, 0 100%); pointer-events: none; } .from::after { content: ""; position: absolute; inset: -1px; background: var(--pro-text); clip-path: polygon(0 0, 100% 50%, 0 100%, 0 calc(100% - 3px), calc(100% - 4px) 50%, 1px 3px, 1px 100%, 0 100%); }
    /* The end of the piece is taken beside its line, where nothing of the piece stands, and by its flag inside it. */
    .last { position: absolute; z-index: 1; bottom: 0; width: calc(var(--pro-grip) * 2); height: 100%; margin-left: calc(var(--pro-grip) * -1); clip-path: polygon(50% 0, 100% 0, 100% 100%, calc(50% - 10u) 100%, 50% calc(100% - 14u)); cursor: ew-resize; touch-action: none; } .last::after { content: ""; position: absolute; left: calc(50% - 10u); bottom: 0; width: 10u; height: 14u; background: var(--pro-text); clip-path: polygon(100% 0, 100% 100%, 0 100%); } .last:focus-visible { outline: none; } .last:focus-visible { clip-path: polygon(50% 0, 100% 0, 100% 100%, calc(50% - 14u) 100%, calc(50% - 14u) calc(100% - 21u), 50% calc(100% - 21u)); } .last:focus-visible::before { content: ""; position: absolute; bottom: 0; left: calc(50% - 14u); width: 17u; height: 21u; outline: 2px solid var(--pro-accent); outline-offset: -2px; border-radius: var(--pro-radius); } .last:active::after { background: var(--pro-accent); } @hover { .last:hover::after { background: var(--pro-accent); } }
    .flag { position: absolute; z-index: 2; bottom: 0; left: 0; width: 13u; height: 14u; margin-left: -6.500u; background: var(--pro-playhead); clip-path: polygon(0 0, 100% 0, 100% 55%, 50% 100%, 0 55%); pointer-events: none; } .marks { position: absolute; z-index: 2; inset: var(--brace, 0px) 0 0; pointer-events: none; } ::slotted(pro-mark) { pointer-events: auto; }
    .grid { position: sticky; left: var(--pro-lane-head); top: var(--high); width: 0; height: 0; pointer-events: none; } .grid div { position: absolute; }
    .head { position: absolute; z-index: 4; top: 0; bottom: 0; left: var(--pro-lane-head); width: 1px; margin-left: -.5px; background: var(--pro-playhead); pointer-events: none; } :host([aside]) .head { background: repeating-linear-gradient(var(--pro-playhead) 0 5px, transparent 5px 9px); }
    .above { position: absolute; z-index: 4; top: 0; bottom: 0; left: var(--pro-lane-head); right: 0; pointer-events: none; } .above > * { position: absolute; } .snap, .razor, .cue, .begin, .thru { top: 0; bottom: 0; width: 1px; margin-left: -.5px; background: var(--pro-guide); } .snap { width: 2px; margin-left: -1px; } .snap span, .razor span { position: absolute; top: 2px; left: 4px; padding: 0 4px; border-radius: 2px; background: var(--pro-guide); color: var(--pro-ground); font: var(--pro-hint-size)/1.4 var(--pro-font); white-space: nowrap; } .snap span:not(:empty, .short)::before { content: "Snapped to "; } .snap span:empty { display: none; }
    .razor { background: var(--pro-text); } .razor.one { bottom: auto; } .cue, .begin, .thru { background: repeating-linear-gradient(var(--pro-text) 0 4px, transparent 4px 8px); } .begin { opacity: .55; background: repeating-linear-gradient(var(--pro-text) 0 2px, transparent 2px 6px); } .thru { background: repeating-linear-gradient(var(--m, var(--pro-warn)) 0 3px, transparent 3px 7px); }
    .box { position: absolute; z-index: 4; border: 1px solid var(--pro-accent); background: var(--pro-accent-soft); pointer-events: none; } .spans i { position: absolute; box-shadow: inset 1px 0 var(--pro-accent), inset -1px 0 var(--pro-accent); } .spans, .ghosts, .thrus, .seams { inset: 0; } .veils { position: absolute; inset: 0 0 0 var(--pro-lane-head); pointer-events: none; }
    .ghost { position: absolute; display: flex; padding: 2px 8u; border: 1px dashed var(--pro-text); border-radius: var(--pro-radius); background: color-mix(in srgb, var(--c, var(--pro-raised)) 36%, transparent); font-size: var(--pro-label-size); white-space: nowrap; overflow: hidden; min-width: 2px; } .ghost.slip { border-color: var(--pro-edge); background: none; } .ghost.wipe { border-color: var(--pro-danger); background: color-mix(in srgb, var(--pro-danger) 16%, transparent); } .ghost.place { border: 0; background: var(--pro-accent); width: 2px; padding: 0; } .ghost.fill { border: 2px solid var(--pro-accent); background: var(--pro-accent-soft); } .ghost.join { border-style: solid; border-width: 0 1px; border-radius: 0; background: color-mix(in srgb, var(--pro-text) 22%, transparent); }
    .ghost.real { left: 0; right: 0; padding: 0; border: 0; background: none; overflow: visible; } .ghost pro-clip { --edge: 1px dashed var(--ink); }
    :is(.moves, :host([data-pro-drop])) .seams { visibility: hidden; } .hole { position: absolute; display: grid; place-items: center; container-type: inline-size; border-radius: var(--pro-radius); background: repeating-linear-gradient(135deg, var(--pro-line) 0 1px, transparent 1px 7px); }
    .hole button { position: relative; pointer-events: auto; display: flex; align-items: center; gap: 4u; height: min(var(--pro-small), 100%); max-width: 100%; padding: 0 5u; border-radius: var(--pro-radius); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); font-size: var(--pro-label-size); } .hole span { min-width: 0; overflow: hidden; } .hole button::before { content: ""; position: absolute; inset: calc((var(--pro-small) - var(--pro-grip)) / 2) 0; } .hole svg { flex: none; width: 12u; height: 12u; } @container (max-width: 68px) { .hole span { display: none; } .hole button { padding: 0 clamp(0px, (100cqw - 12u) / 2, 2u); } } @hover { .hole button:hover { box-shadow: inset 0 0 0 1px var(--pro-text); } } .hole button:active { background: var(--pro-sunken); }
    .seams .join { position: absolute; pointer-events: auto; width: var(--pro-grip); height: min(var(--pro-grip), var(--tall) / 2); translate: -50% -100%; cursor: ew-resize; touch-action: none; } .seams .join::after { content: ""; position: absolute; inset: auto auto 3u calc(50% - 4u); width: 8u; height: 8u; rotate: 45deg; background: var(--pro-raised); box-shadow: 0 0 0 1px var(--pro-text), 0 0 0 2px var(--pro-ground); } @hover { .seams .join:hover::after { background: var(--pro-text); } } .seams .join[aria-disabled=true] { cursor: default; } .seams .join[aria-disabled=true]::after { background: var(--pro-ground); box-shadow: 0 0 0 1px var(--pro-off); }
    /* What an empty timeline says and offers. In little room it stands in one of the ways that offers() tries. */
    .bare { position: absolute; z-index: 3; inset: var(--high) 0 0 var(--pro-lane-head); display: flex; flex-wrap: wrap; place-content: safe center; gap: var(--pro-space); text-align: center; color: var(--pro-muted); pointer-events: none; } .bare:has(~ .foot:not([hidden])) { bottom: 24u; } :host(:is([data-pro-drop], [held])) .bare { display: none; }
    .bare ::slotted(*) { flex: none; pointer-events: auto; } .bare ::slotted(:not(:is(button, a, pro-button, pro-menu))) { flex: 1 0 100%; box-sizing: border-box; padding: 0 4u; pointer-events: none; }
    .bare.beside { flex-wrap: nowrap; align-items: safe center; } .beside ::slotted(:not(:is(button, a, pro-button, pro-menu))) { flex: 0 1 auto; min-width: 96u; text-align: left; }
    .bare.close { --near: calc(.75 * var(--pro-u)); gap: 4u; font-size: var(--pro-label-size); } .close ::slotted(*) { --pro-text-size: var(--pro-label-size); --pro-u: var(--near); } .line ::slotted(:not(:is(button, a, pro-button, pro-menu))) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .alone ::slotted(:not(:is(button, a, pro-button, pro-menu))) { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); } .bare.slides { flex-wrap: nowrap; align-items: safe center; overflow: auto hidden; }
    .between { left: calc(var(--pro-lane-head) * -1); width: 100vw; height: 2px; margin-top: -1px; background: var(--pro-accent); }
    .gap { pointer-events: auto; padding: 0; display: grid; place-items: center; overflow: hidden; border-radius: var(--pro-radius); font-size: var(--pro-label-size); color: var(--pro-muted); background: repeating-linear-gradient(135deg, var(--pro-edge) 0 1px, transparent 1px 7px); } .gap span { padding: 0 6u; background: var(--pro-ground); border-radius: 2px; } .gap.is { box-shadow: inset 0 0 0 2px var(--pro-accent); color: var(--pro-text); }
    .by { position: absolute; z-index: 5; pointer-events: auto; } .foot { flex: none; display: flex; align-items: center; gap: var(--pro-space); height: 24u; padding: 0 8u; background: var(--pro-panel); border-top: 1px solid var(--pro-line); font-size: var(--pro-label-size); color: var(--pro-muted); overflow: hidden; white-space: nowrap; } .foot .chosen-text { flex: 0 10 auto; overflow: hidden; text-overflow: ellipsis; } .chosen-text:empty { display: none; } ::slotted([slot=foot]) { flex: 0 100 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  `), stripCss];

  get lanes() { return [...this.querySelectorAll('pro-lane')]; }
  get clips() { return [...this.querySelectorAll('pro-clip')]; }
  get marks() { return [...this.querySelectorAll('pro-mark')]; }
  get chosen() { return this.clips.filter((c) => c.selected); }
  // The lanes that are seen and hold clips, from the top down.
  get rows() { return this.lanes.filter((l) => !l.isGroup && !l.states?.has('folded')); }

  // How time is written and counted here. Every part asks this one.
  get T() {
    const key = [this.units, this.fps, this.tempo, this.meter, this.offset, this._own ?? 0].join('/');
    if (this._T?.key !== key) this._T = Object.assign(timeOf(this), { key });
    return this._T;
  }
  get tempos() { return this._tempos ?? []; }
  set tempos(v) { this._tempos = v; this._T = null; this.retime(); this.touch(); }
  // The app's own words for a time: (seconds, step) => text, for the ruler, where `step` is
  // the time between two of them, the corner and what is said while something moves.
  // `format.steps` are the seconds that may stand between two labels.
  get format() { return this._format ?? null; }
  set format(v) { this._format = v; this._own = (this._own ?? 0) + 1; this.touch(); }
  // Stretches that are not in play, dimmed: [{ start, end, lane }]. Without a lane it is over all
  // of them. What lies under one can be pressed as ever, and read: see timeline-veil.js.
  get veils() { return this._veils ?? []; }
  set veils(v) { this._veils = v; this.touch(); }
  // Softer places to snap to: [{ time, label, weight }].
  get places() { return this._places ?? []; }
  set places(v) { this._places = v; }
  get brush() { return this._brush ?? null; }
  set brush(v) { this._brush = v; }
  get rangeLanes() { return this._rangeLanes ?? null; }
  set rangeLanes(v) { this._rangeLanes = v?.length ? [...v] : null; this.touch(); }
  get help() { return TOOLS[this.tool] ?? TOOLS.select; }
  // What a press does on the part of a path that `pro-hints` stands on.
  hintsFor(path, finger) { return hintsOf(this, path, finger); }
  get rippling() { return this.ripple !== 'off'; }

  // `length` is a number, or 'auto' for as long as what is on it.
  set length(v) { v = v === null || v === '' || v === 'auto' ? null : Number(v); if (Number.isNaN(v) || v === this._p.length) return; this._p.length = v; this.touch(); }
  get length() { return this._p.length ?? Math.max(1, this.ends_); }
  // Where the last clip ends. An app fills it and fits it in one go, so what changed since it was
  // counted is asked for here, and not waited for: a clip says so itself, and what came or went stands in the records.
  get ends_() {
    if (this._watch?.takeRecords().length) { this._ends = null; this.stir(); }
    if (this._ends === null || !this.isConnected) this._ends = this.clips.reduce((n, c) => Math.max(n, c.end), 0);
    return this._ends;
  }
  // Switched off, what was chosen is let go of at once, and that is told, once. What an app says
  // is chosen after that stays so.
  get chooses() { return this._p.chooses; }
  set chooses(v) {
    if (Boolean(v) === this._p.chooses) return;
    this._p.chooses = Boolean(v); if (this.isConnected && !this._reading) this.toggleAttribute('chooses', this._p.chooses);
    if (!v && this._built) { this._left = [...this.querySelectorAll('pro-clip, pro-mark, pro-transition, pro-keyframe, pro-lane')].filter((el) => el.selected); for (const el of this._left) el.selected = false; this._anchor = null; }
    this.touch();
  }
  // How far the playhead can go.
  get last() { return this._p.length ?? this.length + (this.view?.wide ?? 0) / this.zoom; }

  // The playhead moves without a draw(), so that an app can set it on every frame.
  get time() { return this._p.time; }
  set time(v) {
    v = Number(v);
    if (Number.isNaN(v) || v === this._p.time) return;
    this._p.time = v; this._went = true;
    if (!this._built) { if (this.playing) this.keepUp(); return; }
    if (this._p.length === null && this.room !== this._room) this.size_();
    this.head_();
    if (this.playing) this.keepUp();
    this.viewed('time');
  }

  build() {
    const part = (name, label) => `<div class="part ${name}" data-grip="${name}" hidden><i class="end a" data-trim="start" role="slider" tabindex="0" aria-label="${label} start"></i><u class="cap a"></u><i class="end b" data-trim="end" role="slider" tabindex="0" aria-label="${label} end"></i><u class="cap b"></u></div>`;
    this.shadowRoot.innerHTML = `<div class="scroll" part="scroll"><div class="all"><span class="probe" aria-hidden="true"><i></i></span>
      <div class="top"><div class="now number"><span class="t"><span></span><span class="z"></span></span><slot name="corner"></slot><i class="edge" data-grip="head" role="separator" tabindex="-1" aria-label="Width of the heads"></i></div><div class="ruler"><div class="way" role="slider" tabindex="0" aria-label="Playhead"></div><div class="scale"><div class="lines"><div class="ticks"></div><div class="dim a" hidden></div><div class="dim b" hidden></div></div>${part('chosen', 'Range')}<i class="from" hidden></i>${part('brace', 'Loop')}<div class="marks"><slot name="marks"></slot></div><i class="last" data-grip="last" role="slider" tabindex="0" aria-label="End of the piece" hidden></i><div class="flag"></div></div></div></div>
      <div class="wide"><div class="grid"><div></div></div><div class="veils"></div><slot></slot><slot name="add"></slot>
        <div class="above"><div class="spans"></div><div class="thrus"></div><div class="ghosts"></div><button class="gap" tabindex="-1" hidden><span></span></button><div class="seams"></div><i class="begin" hidden></i><i class="cue" hidden></i><div class="snap" hidden><span></span></div><div class="razor" hidden><span></span></div><div class="between" hidden></div><div class="by"><slot name="range"></slot></div></div>
        <div class="head"></div><div class="box" hidden></div></div></div></div><div class="bare" hidden><slot name="empty"></slot></div><div class="foot" hidden><span class="chosen-text"></span><slot name="foot"></slot></div>`;
    const scroll = this.$('.scroll'), ruler = this.$('.ruler'), brace = this.$('.brace');
    for (const type of ['change', 'edit']) this.addEventListener(type, (e) => { if (e.target === this) this._acts = (this._acts ?? 0) + 1; });
    brace.setAttribute('role', 'slider'); brace.setAttribute('aria-label', 'Loop'); brace.tabIndex = 0;
    brace.insertAdjacentHTML('afterbegin', `<div class="name" aria-hidden="true"><span>${icon('loop')}<b>Loop</b></span></div>`);
    this.setAttribute('role', 'group'); this.states = this.attachInternals().states ?? new Set();
    let t0, was, held; this._stood = null; this._seen = [0, 0];
    const place = (g) => { this.seek(t0 + g.dx / this.zoom, g.free); reads(g); }, reads = (g) => { if (g.touch) readout.at(g, this.T.write(this.time)); }; // A finger lies over the numbers.
    drag(ruler, {
      slop: 0,
      // ⇧ beside a range is for its nearer end, unless the hand goes on to drag.
      start: (g) => {
        if (g.path.some((n) => n.dataset?.grip || n.localName === 'pro-mark') || this.upper(g)) return false;
        this.goOn(); was = this.time; t0 = this.at(g.x0); held = g.fine && this.rangeStart !== null;
        if (!held) { this.seek(t0, g.free); reads(g); }
        return undefined;
      },
      move: (g) => { if (held && Math.hypot(g.x - g.x0, g.y - g.y0) < 3) return; if (held) { held = false; this.seek(t0, g.free); } place(g); },
      end: () => { readout.hide(); this.line(null); }, cancel: () => { readout.hide(); this.line(null); this.goes(was); },
      click: (g) => { readout.hide(); this.line(null); if (held) this.nearerEnd(this.snapped(t0, g.free)); this.$('.way').focus(softly); },
    });
    this.$('.way').addEventListener('keydown', (e) => rulerKeys(this, e));
    for (const el of this.shadowRoot.querySelectorAll('.part .end, .brace, .last, .edge')) el.addEventListener('keydown', (e) => handleKeys(this, e));
    dropZone(this, { accepts: { split: () => (this.readonly ? [] : this.accepts.split(/\s+/).filter(Boolean)) }, ...landing(this) });
    this.addEventListener('keydown', (e) => keys(this, e));
    hands(this);
    hover(this);
    zoom(scroll, (by, x, y, dx, dy) => { this.zoomBy(by, x, dx); scroll.scrollTop -= dy; });
    scroll.addEventListener('wheel', (e) => this.wheels(e), { passive: false });
    this.addEventListener('contextmenu', (e) => this.pointed(e.target, e.clientX, e.clientY));
    // Of what goes, the nearest in time has the focus next, on the same lane where there is one.
    this.pass = heirs(this, (el) => {
      const on = el.closest('pro-clip, pro-mark, pro-transition'), lane = el.closest('pro-lane'), at = (c) => c.start ?? c.time, far = (c) => Math.abs(at(c) - at(on)) + (c.parentElement === on.parentElement ? 0 : 1e6);
      return !on ? null : [on, ...[...this.querySelectorAll(on.localName)].filter((c) => c !== on).sort((a, b) => far(a) - far(b)), ...(lane ? [lane] : []), this.$('.way')];
    });
    scroll.addEventListener('scroll', () => this.scrolled()); keepsScroll(scroll);
    this.sketch = canvas(this, { draw: (ctx, on) => this.lines(ctx, on) }); this.$('.grid div').append(this.sketch.el);
    this.$('slot[name=foot]').addEventListener('slotchange', (e) => { this.$('.foot').hidden = !e.target.assignedNodes().length; });
    // What is pressed in the corner lies over the handle of the width of the heads, and words lie under it.
    this.$('slot[name=corner]').addEventListener('slotchange', ({ target: s }) => s.classList.toggle('words', !s.assignedElements().some((e) => [e, ...e.querySelectorAll('*')].some((n) => n.localName.includes('-') || n.matches('a, button, input, select, textarea, [tabindex]')))));
    const empty = this.$('slot[name=empty]'); let seen; const see = () => { seen?.(); seen = sized([this.$('.bare'), ...empty.assignedElements()], () => this.offers()); };
    empty.addEventListener('slotchange', see); this.during(() => { see(); return () => seen(); });
    this.addEventListener('focusin', (e) => { const c = e.target.closest?.('pro-clip, pro-mark'); if (c) this.stopAt(c); });
  }
  connectedCallback() {
    super.connectedCallback();
    this._size ??= new ResizeObserver(() => this.measure()); this._size.observe(this.$('.scroll')); this._size.observe(this.$('.probe'));
    this._ends = null; this._watch ??= new MutationObserver(() => { this._ends = null; this.stir(); }); this._watch.observe(this, { childList: true, subtree: true });
    this.measure(); this.stir();
  }
  disconnectedCallback() { super.disconnectedCallback(); this._size.disconnect(); this._watch.disconnect(); }

  // The time under a point of the screen, and the other way round.
  get left() { return this.$('.ruler')?.getBoundingClientRect().left ?? 0; }
  at(x) { return (x - this.left) / this.zoom; }
  x(t) { return this.left + t * this.zoom; }
  frame(t) { return this.T.frame(t); }
  // Whether a press is on the upper half of the ruler, where a range is drawn.
  upper(g) { const r = this.$('.marks').getBoundingClientRect(); return this.ranges && g.y0 < r.bottom - r.height / 2 && g.y0 > r.top; }

  snapped(t, free) { const to = free || !this.snap ? null : this.nearest([t], { playhead: false }); return { time: clamp(this.frame(to ? to.time : t), 0, this.last), to }; }
  seek(t, free) {
    const { time, to } = this.snapped(t, free);
    this.line(to); this.goes(time);
  }
  // What a hand did is told as a change or asked for as an edit, or it moved the range or the playhead.
  get handled() { return [this._acts, this.rangeStart, this.rangeEnd, this.playing ? null : this.time]; }
  goes(time) { if (time !== this.time) { this.time = time; this.emit('seek', { time }); } }

  // What is under x stays there, or goes along by dx. A browser rounds a scroll to
  // whole pixels, so the rest is kept, or many small steps would drift.
  zoomBy(by, x = null, dx = 0) {
    const scroll = this.$('.scroll'), was = this.zoom, head = this.view.head, box = scroll.getBoundingClientRect(), rest = this.rest?.at === scroll.scrollLeft ? this.rest.px : 0;
    x ??= box.left + head + (scroll.clientWidth - head) / 2;
    const from = scroll.scrollLeft + rest, t = (x - dx - box.left - head + from) / was;
    this.zoomTo(was * clamp(by, 0.5, 2), from + t * (clamp(was * clamp(by, 0.5, 2), this.least, this.most) - was) - dx);
  }
  // One step nearer or further, about the playhead. It is brought into view first.
  zoomStep(way) { this.zoomBy(way > 0 ? 1.4 : 1 / 1.4, this.near_()); }
  // What a plain wheel does is `wheel`: with "time" it goes along, and with ⇧ from lane to
  // lane. ⌥ zooms, as ⌘ does.
  wheels(e) {
    const scroll = this.$('.scroll'), by = (e.deltaY || e.deltaX) * (e.deltaMode ? 16 : 1);
    if (e.ctrlKey || e.metaKey || (!e.altKey && (this.wheel !== 'time' || (!e.shiftKey && Math.abs(e.deltaX) > Math.abs(e.deltaY))))) return;
    e.preventDefault();
    if (e.altKey) this.zoomBy(Math.exp(-clamp(by, -60, 60) * 0.01), e.clientX); else if (e.shiftKey) scroll.scrollTop += by; else scroll.scrollLeft += by;
  }
  get most() { return Math.max(720, this.fps * 24); }
  // The room after the end. Beside the end there is room for the handle that moves it.
  get spare() { return this.endHandle ? Math.max(END, this.view?.grip ?? 0) : END; }
  // How wide all of it may be, to be in view with that room.
  get fits() { return Math.max(1, (this.view?.wide ?? 0) - this.spare); }
  get least() { return Math.min(0.5, this.fits / this.length); }
  zoomTo(zoom, left) {
    const scroll = this.$('.scroll'); this._stood = false;
    this._p.zoom = clamp(zoom, this.least, this.most);
    this.size_(); this.head_();
    scroll.scrollLeft = left;
    const at = scroll.scrollLeft;
    this.rest = { at, px: Math.abs(left - at) < 1 ? left - at : 0 };
    this._put = at;
    this.look();
    this.emit('zoom', { zoom: this.zoom });
  }
  // The zoom at which all of it is in view, and while it has no size the one it has.
  get whole() { return this.view ? clamp(this.fits / Math.max(this.length, 1e-3), this.least, this.most) : this.zoom; }
  // The whole, or a part of it, as wide as there is room for. A part has room on both sides.
  fit(from = 0, to = this.length) {
    const z = this.fits / Math.max(to - from, 1e-3), stood = this._stood; this._went = false; this.zoomTo(z, from * clamp(z, this.least, this.most) - (from > 0 ? END / 2 : 0));
    if (from <= 0 && to >= this.length) { this._stood = stood && { ...stood, time: 0 }; this._seen = [this.$('.scroll').scrollLeft, this._seen[1]]; } // All of it is no place that somebody looked for.
  }
  // From one time to another over all of the view. `still` is the end that has to stay.
  shows(from, to, still) {
    const { wide } = this.view, z = clamp(wide / (Math.max(0, to) - Math.max(0, from)), this.least, this.most);
    this.zoomTo(z, still === 'to' ? to * z - wide : from * z);
  }
  reveal(time = this.time, how = 'nearest') {
    const { wide } = this.view, x = time * this.zoom, left = this.$('.scroll').scrollLeft, go = (to) => this.scrollFrom(to / this.zoom);
    this.goOn();
    if (how === 'middle') go(x - wide / 2); else if (x < left) go(x - 24); else if (x > left + wide - 24) go(x - wide + 24);
  }
  // Moves the view, so that it begins at this time.
  scrollFrom(from) { const s = this.$('.scroll'); this._stood = false; s.scrollLeft = from * this.zoom; this._put = s.scrollLeft; }

  // Following the playhead stops when the person looks elsewhere, and goes on when asked.
  keepUp() {
    if (!this.playing || this.followWaits || this.follow === 'off') return;
    const { wide } = this.view, x = this.time * this.zoom, left = this.$('.scroll').scrollLeft;
    if (this.follow === 'smooth') this.scrollFrom((x - wide * 0.4) / this.zoom); else if (x < left || x > left + wide - 2) this.scrollFrom(x / this.zoom);
  }
  goOn() { if (this.followWaits) { this.followWaits = false; this.emit('follow', { on: true }); } }
  scrolled() {
    const at = this.$('.scroll').scrollLeft;
    if (this.playing && this.follow !== 'off' && !this.followWaits && Math.abs(at - (this._put ?? at)) > 1) { this.followWaits = true; this.emit('follow', { on: false }); }
    this._put = at; looked(this);
    this.look();
  }

  // Everything any of `times` can take hold of, the best first: edges, marks, the
  // playhead, the loop and the range before the grid, and the app's own places last.
  snaps(times, { without = [], playhead = true } = {}) {
    const no = new Set(without), hard = [{ time: 0, label: 'Start' }], soft = [];
    for (const c of this.clips) if (!no.has(c)) { hard.push({ time: c.start, clip: c, side: 'start' }, { time: c.end, clip: c, side: 'end' }); if (c._hits) for (const time of c.struck) soft.push({ time }); }
    for (const m of this.marks) if (!no.has(m)) { hard.push({ time: m.time, label: m.title_ }); if (m.end !== null) hard.push({ time: m.end, label: m.title_ }); }
    if (playhead) hard.push({ time: this.time, label: 'Playhead' });
    for (const [k, label] of [['loopStart', 'Loop'], ['loopEnd', 'Loop'], ['rangeStart', 'Range'], ['rangeEnd', 'Range'], ['start', 'Start'], ['cue', 'Cue']]) if (this[k] !== null && !no.has(k)) hard.push({ time: this[k], label });
    const grid = gridOf(this.T, this), list = (from) => from.flatMap((p) => times.map((t, i) => ({ ...p, by: p.time - t, far: Math.abs(p.time - t) * this.zoom, i }))).filter((p) => p.far <= NEAR * (p.weight ?? 1)).sort((a, b) => a.far - b.far);
    return [...list(hard), ...(grid ? times.map((t, i) => { const time = grid.near(t); return { time, by: time - t, far: Math.abs(time - t) * this.zoom, i }; }).filter((p) => p.far <= NEAR).sort((a, b) => a.far - b.far) : []), ...list([...this.places, ...soft])];
  }
  nearest(times, how) { return this.snaps(times, how)[0] ?? null; }
  // It says what it took hold of. Its words have their place once the number at the hand has its own.
  line(to) {
    const l = this.$('.snap'); if (!l) return;
    l.hidden = !to; if (!to) return;
    l.style.left = this.pc(to.time); l.firstChild.textContent = to.label ?? (to.clip ? `${cutName(to.clip.label || 'Clip', 24, (s) => s.length)}, ${to.side}` : '');
    if (!this._says) { this._says = true; queueMicrotask(() => { this._says = false; if (!l.hidden && l.firstChild.textContent && this.view) besideLine(this, l); }); }
  }
  pc(t) { return `calc(${t} / var(--span) * 100%)`; }
  tidy() { this.line(null); readout.hide(); this.$('.box').hidden = true; this.ghosts([]); this.$('.between').hidden = true; if (this.tool !== 'razor') this.$('.razor').hidden = true; for (const c of this.querySelectorAll('[held]')) if (c.localName !== 'pro-lane') { c.removeAttribute('held'); delete c.dataset.hand; c._tl?.stir(); } }

  // What a hand holds that is not there yet: a copy, a clip being drawn, what slips.
  ghosts(list) {
    const box = this.$('.ghosts'), top = list.length && this.$('.above').getBoundingClientRect().top;
    while (box.children.length > list.length) box.lastChild.remove();
    list.forEach((g, i) => {
      const el = box.children[i] ?? box.appendChild(document.createElement('div')), r = g.lane.$('.body').getBoundingClientRect(), rows = g.lane.many ?? 1, h = (r.height - 2) / rows;
      el.className = `ghost ${g.clip ? 'real' : g.kind ?? ''}`;
      // What has a wave is drawn by a clip of its own, which no lane knows of.
      if (g.clip) {
        const c = el.querySelector('pro-clip') ?? (el.textContent = '', el.appendChild(new Clip())); c._tl = this; c.toggleAttribute('held', true);
        if (c.peaks !== g.clip.peaks) c.peaks = g.clip.peaks; Object.assign(c, { label: g.label ?? '', start: g.start, end: g.end, color: g.clip.color, reading: g.clip.reading });
        el.style.cssText = `top:${r.top - top + (g.row ?? 0) * h}px;height:${h * (g.rowSpan ?? 1) + 2}px`; this.look(); return;
      }
      el.textContent = g.label ?? '';
      el.style.cssText = `left:${this.pc(g.start)};top:${r.top - top + 2 + (g.row ?? 0) * h}px;height:${h * (g.rowSpan ?? 1) - 2}px;${g.kind === 'place' ? '' : `width:calc(${g.end - g.start} / var(--span) * 100%);`}${g.colour ? `--c:${g.colour}` : ''}`;
    });
  }

  choose(clip, more = false) {
    if (!more) for (const c of this.chosen) if (c !== clip) c.selected = false;
    if (clip) clip.selected = more ? !clip.selected : true;
    this.chose(clip);
  }
  // As a press does: with its partners, one more with ⌘, a run on the lane with ⇧, alone with ⌥.
  pick(clip, { add = false, run = false, alone = false } = {}) {
    const from = run && this._anchor?.isConnected && this._anchor.lane === clip.lane ? this._anchor : null, all = this.clips;
    const [a, b] = from ? [Math.min(from.start, clip.start), Math.max(from.start, clip.start)] : [];
    const want = new Set(from ? from.lane.clips.filter((c) => c.start >= a - 1e-6 && c.start <= b + 1e-6) : [clip]);
    if (!alone) for (const c of all) if (c.link && [...want].some((w) => w.link === c.link)) want.add(c);
    const on = !add || !clip.selected;
    for (const c of all) { if (want.has(c)) c.selected = on; else if (!add && !run) c.selected = false; }
    if (!run) this._anchor = clip;
    this.chose(clip);
  }
  chose(last) { for (const c of this.chosen) if (c.changedBy) { c.changedBy = ''; c.emit('seen', { clip: c }); } this.gapped(null); this.saidChosen(); this.tellChosen(last, this.chosen); }
  // The last one and all of them by their ids, with the clips and the lanes that are chosen now.
  tellChosen(last, all) { const at = last?.selected ? last : all.at(-1); this.emit('choose', { value: at?.id ?? null, values: all.map((x) => x.id), clips: this.chosen, lanes: this.lanes.filter((l) => l.selected) }); }
  get chosenText() {
    const all = this.chosen, T = this.T;
    if (!all.length) return '';
    const a = Math.min(...all.map((c) => c.start)), b = Math.max(...all.map((c) => c.end)), from = `from ${T.bars ? `bar ${T.brief(a)}` : T.write(a)}`;
    return [all.length === 1 ? all[0].label || '1 clip' : `${all.length} clips`, T.long(b - a, a), from].join(', ');
  }
  saidChosen() { if (this._built) this.$('.chosen-text').textContent = this.chosenText; }

  // One `change` holds what was and what is of every clip, mark and transition that it
  // touched, and `how` says what was done. `restore` takes either.
  told(from, how) {
    const to = from.map(stateOf);
    if (from.some((s, i) => Object.keys(s).some((k) => s[k] !== to[i][k]))) this.emit('change', { from: { pieces: from }, to: { pieces: to }, prop: 'pieces', how });
  }
  restore(v) {
    if (v.pieces) { v.pieces.forEach(setState); this.emit('input', { value: v.pieces.map(elOf), prop: 'pieces' }); } else if (v.lanes) { this.reorder(v.lanes); this.emit('input', { value: this.lanes, prop: 'lanes' }); } else if (v.keys) for (const { row, list } of v.keys) row.restore(list);
    else super.restore(v);
  }

  // Asks the app for what only it can do: `edit` { do, clips, lanes, start, end, time }.
  ask(what, more) { ask(this, what, { clips: [], lanes: [], ...more }); }
  // Where a zoom by keys stands still: on the playhead, brought into view where it is not.
  near_() { const { left, right } = this.$('.scroll').getBoundingClientRect(), x = this.x(this.time); if (x <= left + this.view.head || x >= right) this.reveal(this.time, 'middle'); return this.x(this.time); }
  // What a menu that opens here is about, told with its events. A clip that is not among
  // the chosen is chosen first. By keys the time is the playhead's.
  pointed(el, x, y) {
    const on = x === undefined ? el : this.getRootNode().elementFromPoint(x, y) ?? el, clip = on.closest('pro-clip') ?? el.closest('pro-clip'), lane = on.closest('pro-lane') ?? el.closest('pro-lane');
    if (clip && !clip.selected && this.chooses) this.pick(clip);
    return { clip, lane, time: x === undefined ? this.time : clamp(this.frame(this.at(x)), 0, this.last) };
  }

  // The loop and the range. A range is a selection, so it is no step to undo.
  get looped() { const { loop, loopStart, loopEnd } = this; return { loop, loopStart, loopEnd }; }
  loops(to) { Object.assign(this, to); this.emit('input', { value: this.looped, prop: 'loop' }); }
  setLoop(to) { const from = this.looped; this.loops(to); this.tells(from); }
  setRange(start, end, { lanes = this.rangeLanes, done = true } = {}) {
    if (start !== null && end !== null && end < start) [start, end] = [end, start];
    this.rangeStart = start; this.rangeEnd = end; this.rangeLanes = start === null ? null : lanes;
    this.emit('range', { start, end, lanes: this.rangeLanes, ...(done && { done }) });
  }
  nearerEnd({ time }) { const { rangeStart: a, rangeEnd: b } = this; if (Math.abs(time - a) < Math.abs(time - b)) this.setRange(time, b); else this.setRange(a, time); }

  // Lanes: choosing one, going from one to the next, and their order.
  pickLane(lane, e = {}) {
    const all = this.lanes, more = e.metaKey || e.ctrlKey, from = e.shiftKey ? all.indexOf(this._lane) : -1, at = all.indexOf(lane);
    if (!this.chooses) this._lane = lane; else if (from >= 0) all.forEach((l, i) => { l.selected = i >= Math.min(from, at) && i <= Math.max(from, at); });
    else { for (const l of all) if (l !== lane && !more) l.selected = false; lane.selected = more ? !lane.selected : true; this._lane = lane; }
    for (const l of all) l.$('.words').tabIndex = l === lane ? 0 : -1;
    lane.focus(); if (!this.chooses) return;
    this.tellChosen(lane, all.filter((l) => l.selected));
  }
  nextLane(lane, d) { const all = this.lanes.filter((l) => !l.states.has('folded')), to = all[all.indexOf(lane) + d]; if (to) { for (const l of all) l.$('.words').tabIndex = l === to ? 0 : -1; this.showLane(to); } return to; }
  showLane(l) { const s = this.$('.scroll'), a = s.getBoundingClientRect(), r = l.box, top = a.top + this.$('.top').offsetHeight; if (r.top < top) s.scrollTop -= top - r.top; else if (r.bottom > a.top + s.clientHeight) s.scrollTop += r.bottom - a.top - s.clientHeight; }
  // The line where a lane that is dragged will go: before the lane it gives back, or at the end.
  between(y, lane) {
    const line = this.$('.between');
    if (y === null) { line.hidden = true; return undefined; }
    const all = [...lane.parentElement.children].filter((l) => l.localName === 'pro-lane'), rect = (l) => l.getBoundingClientRect(), to = all.find((l) => { const r = rect(l); return y < r.top + r.height / 2; }) ?? null;
    line.hidden = false; line.style.top = `${(to ? rect(to).top : rect(all.at(-1)).bottom) - this.$('.above').getBoundingClientRect().top}px`;
    return to === lane || to === all[all.indexOf(lane) + 1] ? undefined : to;
  }
  order(lane, before) {
    const from = { lanes: this.lanes.map((l) => ({ lane: l, up: l.parentElement })) };
    putIn(lane.parentElement, lane, before ?? [...lane.parentElement.children].filter((l) => l.localName === 'pro-lane').at(-1).nextSibling);
    lane.focus(); const to = { lanes: this.lanes.map((l) => ({ lane: l, up: l.parentElement })) };
    this.emit('order', { lane, before });
    this.emit('change', { from, to, prop: 'lanes' });
  }
  reorder(list) { for (const { lane, up } of list) putIn(up, lane); }
  shiftLane(lane, d) { const all = [...lane.parentElement.children].filter((l) => l.localName === 'pro-lane'), i = all.indexOf(lane), to = i + d; if (all[to]) this.order(lane, d < 0 ? all[to] : all[to + 1] ?? null); }

  // All lanes taller or lower by one step, over the height that each has.
  taller(by) {
    const i = TALL.findIndex((n) => n >= this.laneScale - 1e-6), to = TALL[clamp((i < 0 ? TALL.length : i) + by, 0, TALL.length - 1)], from = { laneScale: this.laneScale };
    if (to === this.laneScale) return;
    this.restore({ laneScale: to }); this.run(from, (f) => this.tells(f));
  }

  // An empty stretch between two clips that is pointed at, or chosen.
  gapped(gap, is = false) {
    const el = this.$('.gap');
    if (!el || (!is && this.gap && gap === undefined)) return;
    this.gap = is ? gap : null; el.hidden = !gap; el.classList.toggle('is', is);
    if (!gap) return;
    const r = gap.lane.$('.body').getBoundingClientRect(), wide = (gap.end - gap.start) * this.zoom, d = gap.end - gap.start;
    el.style.cssText = `left:${this.pc(gap.start)};width:calc(${d} / var(--span) * 100%);top:${r.top - this.$('.above').getBoundingClientRect().top + 2}px;height:${r.height - 4}px`;
    el.firstChild.textContent = `Empty ${this.T.bars ? this.T.long(d, gap.start) : `${Number(d.toFixed(2))} s`}`; el.firstChild.hidden = wide < 132 || this.getAttribute('gaps') === 'always'; el.setAttribute('aria-label', el.firstChild.textContent); el.at = gap;
    if (is) this.emit('gap', gap);
  }

  // One stop for Tab among all clips, and one among all marks.
  // By Tab the ways a clip turns into its neighbours come after it.
  stopAt(el) { const all = el.localName === 'pro-clip' ? this.clips : this.marks; for (const c of all) { const i = c === el ? 0 : -1; if (c.tabIndex !== i) { c.tabIndex = i; c.stops?.(); } } if (el.localName !== 'pro-clip') { this._stopMark = el; return; } this._stop = el; const on = [...el.parentElement.children].filter((t) => t.localName === 'pro-transition' && t.start < el.end + 1e-6 && t.end > el.start - 1e-6); for (const t of this._overs ?? []) if (!on.includes(t)) t.tabIndex = -1; for (const t of on) if (t.tabIndex) t.tabIndex = 0; this._overs = on; }

  // Which way the pictures of the parts are asked for: once a frame, however much changed.
  stir() { if (this._stirred || !this._built) return; this._stirred = true; requestAnimationFrame(() => { this._stirred = false; if (this.isConnected) this.settle(); }); }
  settle() {
    this._tall = null;
    const clips = this.clips, marks = this.marks;
    if (this.length !== this._span) { this.size_(); this.head_(); }
    for (const l of this.lanes) l.settle?.(); strip(this);
    if (!this._stop?.isConnected || this._stop.closest('pro-timeline') !== this) { const at = this._stop?.start ?? 0; this._stop = [...clips].sort((a, b) => Math.abs(a.start - at) - Math.abs(b.start - at))[0]; }
    if (this._stop) this.stopAt(this._stop); this.pass();
    if (marks.length && !marks.includes(this._stopMark)) this._stopMark = marks[0]; if (this._stopMark) this.stopAt(this._stopMark);
    const heads = this.lanes; if (heads.length && !heads.some((l) => l.$('.words')?.tabIndex === 0)) { const w = heads[0].$('.words'); if (w) w.tabIndex = 0; }
    this.$('.thrus').replaceChildren(...marks.filter((m) => m.line).map((m) => { const i = Object.assign(document.createElement('i'), { className: 'thru' }); i.style.cssText = `position:absolute;left:${this.pc(m.time)};${m.color ? `--m:${m.style.getPropertyValue('--m')}` : ''}`; return i; }));
    this.saidChosen(); this.$('.bare').hidden = clips.length > 0 || !this.querySelector(':scope > [slot=empty]');
    if (clips.length) this._due ??= true; if (this._due && this.view) keepsChosen(this);
    if (this.view) this.seeAll(); this.viewed('clips');
  }

  measure() {
    if (!this._built) return;
    const s = this.$('.scroll'), p = this.$('.probe'), small = getComputedStyle(p.firstChild), font = getComputedStyle(p), head = this.$('.now').offsetWidth;
    if (!s.clientWidth) return;
    const was = this.view; this._tall = null; spaced(parseFloat(font.wordSpacing) || 0);
    this.leading = p.offsetHeight;
    this.view = { head, wide: Math.max(1, s.clientWidth - head), tall: s.clientHeight - this.$('.top').offsetHeight, u: p.offsetWidth / 100, end: p.firstChild.offsetWidth, grip: parseFloat(small.marginLeft), row: p.firstChild.offsetHeight, lines: p.offsetHeight + 1.3 * parseFloat(small.fontSize), font: `${font.fontSize} ${font.fontFamily}`, small: `${small.fontSize} ${small.fontFamily}` };
    this.$('.grid div').style.cssText = `width:${this.view.wide}px;height:${this.view.tall}px`; this.$('.now').classList.toggle('slim', head < 72 * this.view.u);
    this._ticks = ''; for (const c of this.clips) c._seen = '';
    this.size_(); this.head_(); if (this._due !== undefined) keepsChosen(this, was && (this.view.wide < was.wide || this.view.tall < was.tall)); this.look();
  }
  // The words of an empty timeline stand over its buttons, where all of it is seen whole. In less room they stand
  // beside them, then nearer to them, then in one line that is cut, and then the buttons are there alone, in a row
  // that is swept at the very last.
  offers() {
    const b = this.$('.bare'); if (!b.clientWidth) return;
    for (const how of ['', 'beside', 'close', 'close line', 'close alone', 'close alone slides']) { b.className = `bare ${how}`; if (b.scrollHeight <= b.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1) break; }
  }
  // The room that is swept to after the end. As long as what is on it, it has another view of it to put things
  // in, but not while all of it is in view anyway, unless the playhead goes on into that room. One
  // that only stood there as all of it was fitted does not count. Nought is all of it in view,
  // whatever a browser rounds: then nothing goes sideways.
  get room() {
    const wide = this.view?.wide ?? 0, x = this.length * this.zoom + this.spare, auto = this._p.length === null, head = this.time * this.zoom;
    return x <= wide + 1 && !(auto && this._went && head > wide && this.time <= this.last) ? 0 : auto && wide ? wide : this.spare;
  }
  // What the zoom changes: one width, and where the playhead stands.
  size_() {
    const all = this.$('.all'), s = this.length, px = s * this.zoom, end = this._room = this.room; this._zoomed = this.zoom;
    if (s !== this._span) { this._span = s; all.style.setProperty('--span', s); }
    all.style.width = end ? `calc(var(--pro-lane-head) + ${px + end}px)` : ''; this.$('.wide').style.width = `calc(var(--pro-lane-head) + ${px}px)`; this.$('.scale').style.width = `${px}px`;
  }
  head_() {
    const x = `translateX(${(this.time * this.zoom).toFixed(2)}px)`, way = this.$('.way'), text = this.T.write(this.time), now = this.$('.t');
    this.$('.head').style.transform = x; this.$('.flag').style.transform = x;
    if (now.textContent !== text) withFrames(this.T, text).forEach((s, i) => { now.children[i].textContent = s; });
    // The start mark goes down the field while the playhead is somewhere else.
    const begin = this.$('.begin'), on = this.start === null || Math.abs(this.time - this.start) <= 1.01 / this.fps; if (begin.hidden !== on) begin.hidden = on;
    way.setAttribute('aria-valuenow', this.time); way.setAttribute('aria-valuetext', text); if (this.view) this.flags();
  }
  // For the ruler, the overview and the transport beside it.
  viewed(what) { this.dispatchEvent(new CustomEvent('view', { detail: what })); }

  // Everything that depends on what is in view, once before the next frame.
  look() { if (this._looks || !this._built) return; this._looks = true; requestAnimationFrame(() => { if (this._looks && this.isConnected && this.view) this.seeAll(); this._looks = false; }); }
  seeAll() {
    this._looks = false;
    const scroll = this.$('.scroll'), left = scroll.scrollLeft, { wide } = this.view, v = { ...this.view, T: this.T, zoom: this.zoom, span: this.length, from: left / this.zoom, to: (left + wide) / this.zoom, veils: veilsOf(this) };
    v.edge = Math.max(wide, v.span * v.zoom + this.room); this.seen = v;
    // Where the lanes stand, and how high the ruler is, is asked once, since a zoom does
    // not change it and an answer lays all of it out again. Those far
    // above or below are not laid out at all: with thousands of clips that is most of a zoom.
    const y = scroll.scrollTop, foot = y + scroll.clientHeight, from = scroll.getBoundingClientRect().top - y, lanes = this._tall ??= Object.assign(this.lanes.filter((l) => l.$).map((l) => { const r = l.box; return { l, h: Math.round(r.height), top: r.top - from, plain: l.plain }; }), { ruler: this.$('.top').offsetHeight }), by = new Map(), near = wide / this.zoom;
    this.ticks();
    for (const { l, h, top, plain } of lanes) {
      const away = plain && (top + h < y - 80 || top > foot + 80);
      inState(l, 'away', away);
      by.set(l, away ? null : ((h - 3) / (l.many ?? 1)) - 2); if (!away) l.paint?.(v, h);
    }
    crowded(this.marks.filter((m) => m.slot === 'marks'), v);
    for (const c of this.querySelectorAll('pro-clip, pro-transition, pro-automation')) {
      const h = by.get(c.parentElement);
      if (h !== null && (c.localName === 'pro-automation' || (c.end > v.from - near && c.start < v.to + near))) c.paint?.({ ...v, h: h ?? 44 });
    }
    for (const c of this.$('.ghosts').querySelectorAll('pro-clip')) c.paint?.({ ...v, veils: null, h: c.parentElement.offsetHeight - 4 });
    seams(this, lanes, v);
    if (this.rangeEnd !== null) { const by_ = this.$('.by'), w = by_.offsetWidth; by_.style.left = `${clamp(this.rangeEnd * this.zoom + 6, left + 4, Math.max(left + 4, left + wide - w - 4))}px`; by_.style.top = `${y + 6}px`; }
    this.sketch.drawn(this.view.wide, this.view.tall);
    this.viewed('view');
  }

  draw() {
    const scroll = this.$('.scroll'), way = this.$('.way'), { T } = this, key = T.key;
    if (this.head === null) this.style.removeProperty('--pro-lane-head'); else this.style.setProperty('--pro-lane-head', `calc(${this.head}px * var(--pro-scale))`);
    this.$('.all').style.setProperty('--lane-tall', this.laneScale);
    if (this._head !== this.head || this._high !== this.laneScale) { this._head = this.head; this._high = this.laneScale; if (this.view) this.measure(); }
    scroll.dataset.tool = this.tool; if (this.tool !== 'select' || this.hasAttribute('tool')) this.setAttribute('tool', this.tool);
    this.$('.razor').hidden = true; this.gapped(null);
    // Where the upper half of the ruler draws a range, the loop has a row as high as a grip. Elsewhere a hand takes it a little below it too.
    this.style.setProperty('--brace', this.loopStart === null ? '0px' : this.ranges ? 'var(--pro-grip)' : 'calc(var(--pro-grip) * 2 / 3)');
    this.$('.ruler').classList.toggle('up', this.ranges); this.$('.ruler').classList.toggle('ends', this.endHandle && !this.readonly);
    way.setAttribute('aria-valuemin', 0); way.setAttribute('aria-valuemax', this.last);
    this.setAttribute('aria-label', named(this));
    const at = (el, a, b, on = true) => { el = this.$(el); el.hidden = a === null || b === null || !on; if (!el.hidden) { el.style.setProperty('--a', a); el.style.setProperty('--b', b); const [s, e] = el.querySelectorAll('.end'); s.setAttribute('aria-valuenow', a); s.setAttribute('aria-valuetext', T.spoken(a)); e.setAttribute('aria-valuenow', b); e.setAttribute('aria-valuetext', T.spoken(b)); } return el; };
    const { loopStart: a, loopEnd: b } = this, brace = at('.brace', a, b), looped = this.loop && a !== null && b !== null;
    brace.classList.toggle('on', this.loop); brace.setAttribute('aria-valuenow', a ?? 0); if (a !== null && b !== null) brace.setAttribute('aria-valuetext', `${T.spoken(a, b)}, ${this.loop ? 'on' : 'off'}`);
    const [d1, d2] = this.shadowRoot.querySelectorAll('.dim'); d1.hidden = d2.hidden = !looped;
    if (looped) { d1.style.cssText = `left:0;width:${this.pc(a)}`; d2.style.cssText = `left:${this.pc(b)};right:-200vw`; }
    at('.chosen', this.rangeStart, this.rangeEnd);
    const over = ({ lane, start: from, end: to, range }) => { const i = Object.assign(document.createElement('i'), { className: range ? 'range' : '' }), r = lane?.box; i.style.cssText = `left:${this.pc(from)};width:calc(${to - from} / var(--span) * 100%);${r ? `top:${r.top - this.$('.above').getBoundingClientRect().top}px;height:${r.height}px` : 'top:0;bottom:0'}`; return i; };
    const veils = veilsOf(this) ?? []; this.$('.veils').replaceChildren(...veils.map(over)); this.$('.spans').replaceChildren(...veils.filter((v) => v.range).map(over));
    this.$('.by').hidden = this.rangeEnd === null || !this.querySelector('[slot=range]');
    for (const [name, t] of [['.from', this.start], ['.begin', this.start], ['.cue', this.cue], ['.last', this.endHandle ? this.length : null]]) { const el = this.$(name); el.hidden = t === null; if (t !== null) { el.style.left = this.pc(t); if (name === '.last') { el.setAttribute('aria-valuenow', t); el.setAttribute('aria-valuetext', T.write(t)); } } }
    this.size_(); this.head_();
    const how = `${this.tool}/${this.readonly}`; if (this._tool !== how) { this._tool = how; for (const a of this.querySelectorAll('pro-automation')) a.touch?.(); }
    const can = `${this.chooses}/${this.readonly}`; if (this._can !== can) { this._can = can; for (const el of this.querySelectorAll('pro-clip, pro-mark, pro-transition, pro-keyframe, pro-lane')) el.touch?.(); }
    if (this._left?.length) { const rows = new Set(this._left.map((el) => el.closest('pro-automation'))); this._left = null; this.saidChosen(); this.tellChosen(null, []); for (const row of rows) row?.emit('choose', { value: null, values: [] }); }
    if (this._timed !== key) { this._timed = key; this.retime(); }
    this._ticks = ''; this.look(); this.viewed('draw');
  }
  // Everything that says a time says it anew.
  retime() { for (const el of this.querySelectorAll('pro-clip, pro-mark, pro-transition, pro-automation, pro-lane')) el.touch?.(); }
  ticks() {
    const { zoom, T } = this, { from, to, small, u } = this.seen, wide = Math.max(72, parseFloat(small) * (T.units === 'timecode' ? 7 : 6)), key = `${zoom}/${from}/${to}/${wide}`;
    if (key === this._ticks) return;
    this._ticks = key;
    const all = ticks({ T, zoom, from: Math.max(0, from - wide / zoom), to: Math.min(this.last, to), wide, small: 8 });
    setHtml(this.$('.ticks'), all.slice(0, 1200).map(({ t, big, text }) => `<i class="tick${big ? ' big' : ''}" data-css="left:${(t * zoom).toFixed(2)}px">${text ? `<span>${esc(text)}</span>` : ''}</i>`).join(''));
    this.$('.ticks').style.fontSize = `${u}px`;
    this._nums = [...this.shadowRoot.querySelectorAll('.tick span')].map((el) => { const x = parseFloat(el.parentNode.style.left); return [el, x, x + 7 * u + wideNumber(el.textContent, small)]; });
    this.flags();
  }
  // No flag stands on a number: the number is away as long as one would.
  flags() {
    const { u } = this.view, x = (t) => t * this.zoom, [a, b, c] = [this.time, this.start ?? NaN, this.endHandle ? this.length : NaN].map(x);
    giveWay(this._nums ?? [], [[a - 6.5 * u, a + 6.5 * u], [b, b + 9 * u], [c - 10 * u, c]]);
  }
  // The grid behind the clips, on one canvas for all lanes.
  lines(ctx, { w, h, colour }) {
    const { from, to } = this.seen ?? {}, grid = this.seen && gridOf(this.T, this);
    if (!grid || !w || !h) return;
    // Lines that would stand too close are left out, and those of the bars stay.
    const close = grid.wide < 5, bars = this.T.bars && this.T.parts[0].len * this.T.parts[0].sec * this.zoom >= 5;
    const strong = colour('grid', 'edge') === colour('edge') ? 0.5 : 1; // A colour that an app gives them is drawn as it is.
    ctx.lineWidth = 1;
    for (const l of grid.lines(from, Math.min(to, this.length))) {
      if (close && !(bars && l.bar)) continue;
      const x = Math.round((l.t - from) * this.zoom) + 0.5;
      ctx.globalAlpha = l.bar ? strong : 0.75; ctx.strokeStyle = l.bar ? colour('grid', 'edge') : colour('line'); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
  }
}

// What is chosen is in view when a timeline is first seen, and stays so when there is less room for it: a mixer
// opens under it, a drawer beside it, or the window turns. The view goes no further than that takes, and is back
// where a person left it once the room is. Whoever scrolls has looked for another place, and is left there until
// something else is chosen. Nothing moves in the hand or while it plays, and it is there at once, without a movement.
// `_stood` is where the view was before it went, `null` while it is where the choice was made, and `false` once
// it was put elsewhere, by a hand or by the app. `_seen` is where it was last, and `_due` that nobody saw it yet.
function keepsChosen(tl, less = false) {
  const due = tl._due, was = tl._stood; tl._due = false;
  if (was === false || !(due || less || was) || tl.playing || tl.held || dragging(tl) || tl.querySelector('[held]')) return;
  const s = tl.$('.scroll'), { zoom } = tl, high = tl.$('.top').offsetHeight, tall = s.clientHeight - high, from = s.getBoundingClientRect().top + high - s.scrollTop;
  const left = was ? was.time * zoom : s.scrollLeft, top = was ? was.top : s.scrollTop, lanes = new Map(tl.rows.filter((l) => l._built).map((l) => { const r = l.box; return [l, [r.top - from, r.height]]; })), tops = [...lanes.values()].map(([y]) => y);
  // Of several, the one that is nearest is enough.
  let to = null, best = Infinity;
  for (const c of tl.chosen) {
    const at = lanes.get(c.lane); if (!at) continue;
    const row = (at[1] - 2) / (c.lane.many ?? 1), x = along(c, tl, left), y = down(at[0] + (c._row ?? c.row) * row, row * c.rowSpan + 2, tops, top, tall), far = Math.abs(x - left) + Math.abs(y - top);
    if (far < best) { best = far; to = [x, y]; }
  }
  if (!to || (!was && !best)) return;
  [s.scrollLeft, s.scrollTop] = to; tl._stood = { time: left / zoom, top }; tl._seen = [s.scrollLeft, s.scrollTop]; tl._put = s.scrollLeft;
}
// Along, a clip that is wider than the view is seen from its beginning, or fills it: its name goes along with the view.
// Beside it is as much of the next one as that keeps free of its own name, so that no letter is cut.
function along({ start, end }, { zoom, view: { wide, u } }, left) {
  const a = start * zoom, b = end * zoom, long = b - a > wide, free = long ? 8 * u : Math.min(8 * u, (wide - b + a) / 2);
  if (long ? a <= left && b >= left + wide : a >= left - 1 && b <= left + wide + 1) return left;
  return Math.max(0, long || a < left ? a - free : b - wide + free);
}
// Down, the view begins with a lane, so that none is cut under the ruler: with that of the clip itself, or with one before it.
function down(y, h, tops, top, tall) {
  if (y >= top - 1 && y + h <= top + tall + 1) return top;
  return y < top || h > tall ? y : Math.min(y, ...tops.filter((t) => t >= y + h - tall - 1));
}
// At every scroll. A view that only had to give way, since there is less to scroll now, is where it was.
function looked(tl) {
  const s = tl.$('.scroll'), { scrollLeft: x, scrollTop: y } = s, [x0, y0] = tl._seen;
  if (tl._stood !== false && (Math.abs(x - Math.min(x0, s.scrollWidth - s.clientWidth)) > 1 || Math.abs(y - Math.min(y0, s.scrollHeight - s.clientHeight)) > 1)) tl._stood = false;
  tl._seen = [x, y];
}

// The words of the line stand level with the number at the hand, or at the top of what is in view where there is none: right of
// the line, or left of it where they would leave the view or lie over a name, also that of a copy in the hand, or that number.
// Where both sides are taken they stand as near to it as there is room. Where neither is wide enough only the name is said.
function besideLine(tl, line) {
  const words = line.firstChild, { head, wide, u } = tl.view, on = line.getBoundingClientRect(), all = tl.$('.scroll').getBoundingClientRect(), from = all.left + head, top = all.top + tl.$('.top').offsetHeight, h = words.offsetHeight, x = on.left + 1, gap = 5 * u, at = tl.at(x);
  let w, sides; for (const how of ['', 'short']) { words.className = how; w = words.offsetWidth; sides = [x + gap, x - gap - w].filter((a) => a >= from && a + w <= from + wide); if (sides.length) break; }
  const reach = (w + gap) / tl.zoom, tag = readout.rect, mid = tag ? tag.top + (tag.height - h) / 2 - 2 : top;
  const written = (copy) => { const c = copy.querySelector('pro-clip'), r = document.createRange(); r.selectNodeContents(copy); return c ? c.$('.bar') : r; }; // A copy in the hand is a clip too, or its name in a box.
  const names = [...tl.clips.filter((c) => c._bar && c.end > at - reach && c.start < at + reach).map((c) => c.$('.bar')), ...[...tl.$('.ghosts').children].map(written)];
  const taken = [tag, ...names.map((n) => n.getBoundingClientRect())].filter((r) => r?.width);
  const free = (a, y) => taken.every((r) => a >= r.right || a + w <= r.left || y >= r.bottom || y + h <= r.top);
  const places = [mid, top, ...taken.map((r) => r.bottom)].filter((y) => y >= top && y + h + 4 < all.top + all.height).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)).flatMap((y) => sides.map((a) => [a, y + 2]));
  const [a, y] = places.find((p) => free(...p)) ?? places[0] ?? [x + gap, top + 2];
  words.style.left = `${a - on.left}px`; words.style.top = `${y - on.top}px`;
}

// Whether it has a size. One that nobody has told it of yet is measured first, and so is the
// width of the heads, the length or the zoom that an app has only just set.
const has = (tl) => {
  const wide = tl._built && tl.$('.scroll').clientWidth; if (!wide) return false;
  if (tl._head !== tl.head) tl.draw();
  if (!tl.view || tl.view.wide !== Math.max(1, wide - tl.$('.now').offsetWidth)) tl.measure();
  if (tl.length !== tl._span || tl.zoom !== tl._zoomed) tl.size_();
  return true;
};
waits(ProTimeline, has, { all: ['fit', 'zoomTo', 'shows'], last: ['reveal', 'scrollFrom', 'keepUp'], each: ['zoomBy', 'zoomStep'] });
ProTimeline.define('pro-timeline');
