// One clip of a lane: what of its source it shows, how it looks, and what state it
// is in. A hand on it is the timeline's business (timeline-hands.js). It stands by
// its share of the timeline's length, so a zoom touches no clip at all.
import { ProElement, sheet, esc, setHtml, wordsOf, inState } from '../core/element.js';
import { clamp, say, toPosition } from '../core/value.js';
import { canvas } from '../core/canvas.js';
import { peaks as asPeaks, drawPeaks } from '../core/peaks.js';
import { icon } from '../core/icons.js';
import { between, cutName } from '../core/text.js';
import { down, inkFor, tint } from '../core/tint.js';
import { signOf } from './lines.js';
import { stateWord } from './state.js';
import { byHand, saysChosen, timeAt } from './timeline-time.js';
import { veilCss, veiled, veilsOver } from './timeline-veil.js';

export const DB = { min: -60, max: 12, taper: 'db' };
export const CURVES = ['slow', 'line', 'equal', 'fast'];
const curve = { slow: (p) => p * p, line: (p) => p, equal: (p) => Math.sin(p * Math.PI / 2), fast: (p) => 1 - (1 - p) ** 3 };
const bend = (how, p) => (curve[how] ?? curve.equal)(p);

// How wide words are, asked once for each.
const widths = new Map();
let pen = null, space = 0;
// The timeline says how much the page adds between two words.
export const spaced = (px) => { if (space !== px) { space = px; widths.clear(); } };
export function wide(text, font) {
  const key = `${font}|${text}`;
  if (!widths.has(key)) { if (widths.size > 4000) widths.clear(); pen ??= document.createElement('canvas').getContext('2d'); pen.font = font; widths.set(key, pen.measureText(text).width + between(text, space)); }
  return widths.get(key);
}
// In figures every one has the same width, which the pen does not know: it measures each as a 0.
export const wideNumber = (text, font) => wide(text.replace(/\d/g, '0'), font);
// A name that is too long loses its middle, as `middleCut` does it. The pen alone
// measures here, since a zoom fits hundreds of clips in one frame and reads no page.
const cut = (text, room, font) => cutName(text, room, (s) => wide(s, font));

// A zoom fits every clip in sight, so what is there already is not written again.
const put = (el, key, to) => { if (el[`_${key}`] !== to) { el[`_${key}`] = to; if (key === 'innerHTML') setHtml(el, to); else el[key] = to; } };

// Where what is written on a clip has the colour of the page's text and not the ink of its own.
const PALE = ':state(dull), [muted], [is-placeholder], [missing], [look=ghost], [look=span], [look=slopes], [proposed]';

// Where the edge alone says that it is chosen, and says it well. Any other has its name on a plate then.
const EDGED = '[look=slopes], [proposed], :is(:state(dull), [muted], [is-placeholder], [look=ghost]):not([missing])';

// Something that stands on a lane from one time to another.
export const onLaneCss = sheet(`
  :host { position: absolute; left: calc(var(--start) / var(--span, 60) * 100%); touch-action: pan-x pan-y; }
  .end { position: absolute; z-index: 3; top: 0; bottom: 0; width: min(var(--pro-end), 30%); cursor: var(--pro-cursor, ew-resize); display: var(--pro-hands, block); border-radius: inherit; } .a { left: 0; border-start-end-radius: 0; border-end-end-radius: 0; } .b { right: 0; border-start-start-radius: 0; border-end-start-radius: 0; }
  .end::after { content: ""; position: absolute; top: 25%; bottom: 25%; width: 2u; border-radius: 1u; background: currentColor; opacity: 0; } .a::after { left: 3u; } .b::after { right: 3u; }
  @hover { :host(:hover) .end::after { opacity: .8; } :host(:hover:not([data-hand])) .end:hover::after { opacity: 1; width: 3u; } } :host([selected]) .end::after { opacity: .8; } :host([locked]) .end { display: none; }
  /* While an end is in the hand only that one is drawn, as high as the thing itself, and filled. */
  :host([data-hand]) { --by: light-dark(var(--pro-over), var(--pro-over-edge)); } :host([data-hand]) .end::after { opacity: 0; } :host([data-hand=start]) .a::after, :host([data-hand=end]) .b::after { opacity: 1; top: 0; bottom: 0; width: 4u; border-radius: inherit; background: var(--pro-accent); } :host([data-hand=start]) .a::after { left: 0; box-shadow: 1px 0 var(--by); } :host([data-hand=end]) .b::after { right: 0; box-shadow: -1px 0 var(--by); }
`);

export class ProClip extends ProElement {
  static says = 'A piece of sound, picture or anything else that lasts, on a lane.';
  static help = {
    mouse: [['Drag', 'Moves it'], ['Drag an end', 'Makes it shorter or longer'], ['⌥ drag', 'Makes a copy'], ['⌘', 'No snapping'], ['Double-click', 'Opens it']],
    finger: [['Tap', 'Chooses it'], ['Drag when chosen', 'Moves it'], ['Hold, then drag', 'Moves it at once'], ['Hold', 'Its menu']],
  };
  static props = {
    label: '', start: 0, end: 1, color: '', selected: false, locked: false, peaks: '', offset: 0, source: null, rate: 1, reversed: false, stretch: false, loops: false, row: 0, rowSpan: 1, note: '', tags: '',
    look: 'media', fromLevel: 0, toLevel: 1, picture: '', icon: '', fadeIn: 0, fadeOut: 0, curveIn: 'equal', curveOut: 'equal', gain: 0, levelLine: false,
    muted: false, missing: false, isPlaceholder: false, generated: '', proposed: false, changedBy: '', sounding: false, upcoming: false, recording: false, reading: null,
    failed: '', link: '', away: 0, takes: 0, chosenTake: 1, found: false,
  };
  static css = [onLaneCss, veilCss, sheet(`
    :host { --on: var(--lane-ink, var(--pro-on-clip-1)); --show: var(--pro-back, 100%); --drawn: var(--pro-back, 1); --rest: 1; --ink: var(--pro-back-ink, var(--on)); --back: color-mix(in srgb, var(--c) var(--show), var(--pro-ground)); --edge: 1px solid color-mix(in srgb, var(--pro-over-edge) 35%, transparent); content-visibility: auto; top: calc(2px + var(--row, 0) * (100% - 2px) / var(--rows, 1)); height: calc(var(--row-span, 1) * (100% - 2px) / var(--rows, 1) - 2px); width: max(2px, calc((var(--end) - var(--start)) / var(--span, 60) * 100%)); border-radius: var(--pro-clip-round, var(--pro-radius)); background: var(--back); color: var(--ink); cursor: var(--pro-cursor, grab); }
    /* While a hand or a menu is on other clips, this one steps back. The timeline says how far: its ground further than what is drawn on it, since its name reads on the ground in every colour. */
    :host(:not([selected], [held])) { --show: var(--pro-rest, var(--pro-back, 100%)); --drawn: var(--pro-rest-in, var(--pro-back, 1)); --rest: var(--pro-rest-in, 1); --ink: var(--pro-rest-ink, var(--pro-back-ink, var(--on))); }
    :host::before { content: ""; position: absolute; inset: 0 min(0px, calc((100% - 12px) / 2)); } :host::after { content: ""; position: absolute; z-index: 1; inset: 0; border: var(--edge); border-radius: inherit; pointer-events: none; }
    @hover { :host(:hover)::after { background: var(--pro-wash, none); } } :host(:state(wiped))::after { background: var(--pro-wash); }
    @hover { :host(:hover) { --edge: 1px solid color-mix(in srgb, var(--ink) 65%, transparent); } }
    :host([selected]) { --edge: 2px solid var(--ink); box-shadow: 0 0 0 1px var(--pro-accent); touch-action: var(--pro-pan, none); } :host([held]) { z-index: 3; cursor: var(--pro-cursor, grabbing); }
    :host([locked]) { --edge: 1px dotted var(--ink); cursor: default; touch-action: pan-x pan-y; } :host([locked])::before, :host([look=plate]) { border-radius: 0; }
    :host { overflow-clip-margin: 6px; } :host([proposed]) { overflow-clip-margin: calc(var(--pro-row) * 2 + 8px); } :host(:state(tight)[proposed]) { z-index: 2; }
    /* A clip out of sight is not drawn, and for that it is cut at its own edge. A key at its beginning and the room a thin one is taken by need the margin above, which WebKit does not know: there the few clips that have those are always drawn. */
    @supports not (overflow-clip-margin: 1px) { :host(:is(:state(slim), :state(holds), [proposed])) { content-visibility: visible; } }
    :host(:is([is-placeholder], [look=ghost], [look=span])) { --ink: var(--pro-text); --unlike: var(--pro-ground); --back: var(--pro-ground); background: none; --edge: 1px dashed var(--pro-edge); } :host([look=span]) { --edge: 0; border: solid var(--c); border-width: 2px 2px 0; border-radius: 0; background: none; } :host([look=span][selected]) { border-color: var(--ink); }
    :host([generated]:not([generated=""])) { --edge: 1px dotted color-mix(in srgb, var(--ink) 80%, transparent); } :host([selected]:is([is-placeholder], [look=ghost])) { --edge: 2px dashed var(--ink); }
    :host([proposed]) { --edge: 2px dashed var(--pro-accent); --back: color-mix(in srgb, var(--c) 36%, var(--pro-sunken)); background: var(--back); --ink: var(--pro-text); --unlike: var(--pro-ground); } :host([recording]) { --edge: 2px solid var(--pro-record); } :host([found]) { box-shadow: 0 0 0 2px var(--pro-warn); } :host([found][selected]) { box-shadow: 0 0 0 1px var(--pro-accent), 0 0 0 3px var(--pro-warn); }
    :host([look=slopes]) { --ink: var(--pro-text); --unlike: var(--pro-ground); --back: var(--pro-ground); --edge: 0; padding: 0 calc(var(--fall, 0) / var(--span, 60) * 60%) 0 calc(var(--rise, 0) / var(--span, 60) * 60%); background: none; border-radius: 0; text-align: center; } :host([look=slopes]) .bar { height: 100%; padding: 5u 4u 0; }
    /* The ring lies inside, where no neighbour and no head covers it, with a line of the clip's own ink beside it. */
    :host(:focus-visible) { outline: none; --edge: 3px solid var(--ink); } :host([selected]:focus-visible) { --edge: 4px solid var(--ink); } :host(:focus-visible)::after { outline: 2px solid var(--pro-accent); outline-offset: -2px; }
    .in { position: absolute; inset: 0; overflow: clip; border-radius: inherit; opacity: var(--drawn); } .pic { position: absolute; top: 0; bottom: 0; } .film { position: absolute; inset: 0; } .film img { position: absolute; bottom: 0; object-fit: cover; background: color-mix(in srgb, var(--pro-over-edge) 40%, transparent); } .film img:not([src]) { visibility: hidden; }
    :host([muted]), :host(:state(dull)) { --back: color-mix(in srgb, var(--c) 32%, var(--pro-sunken)); background: var(--back); --ink: var(--pro-text); --unlike: var(--pro-ground); } :host(:is([muted], [missing])) .in, :host(:state(dull)) .in { opacity: .5; } :host([muted]) .in, :host(:state(dull)) .film { filter: grayscale(1); }
    :host([missing]) { --back: var(--pro-sunken); background: repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, var(--pro-text) 22%, transparent) 5px 6px) var(--pro-sunken); --ink: var(--pro-text); --unlike: var(--pro-ground); --edge: 1px solid var(--pro-edge); } :host([missing][selected]) { --edge: 2px solid var(--ink); }
    .bar { position: sticky; z-index: 2; left: var(--pro-lane-head); display: inline-flex; align-items: center; gap: 4u; margin: 0 calc(var(--tail, 0) * 100%) 0 calc(var(--lead, 0) * 100%); height: max(16u, var(--pro-leading)); padding: 0 8u; font-size: var(--pro-label-size); white-space: nowrap; overflow: clip visible; overflow-clip-margin: calc(var(--pro-grip) / 2); vertical-align: top; pointer-events: none; }
    .bar svg { width: 12u; height: 12u; } .bar > * { flex: none; } .bar .name { flex: 0 1 auto; line-height: max(16u, var(--pro-leading)); } /* What is smaller than the name stands on the same line as it, and there too where there is no name. */ .bar::before { content: "\\200b"; width: 0; margin-right: -4u; line-height: max(16u, var(--pro-leading)); } .bar::before, .bar > :is(.name, .facts, .long, .speed, .told) { align-self: baseline; } .signs, .signs span { display: flex; align-items: center; gap: 3u; } .signs .danger { padding: 1u; border-radius: 2px; } .name { overflow: hidden; text-overflow: ellipsis; } .facts { display: flex; align-items: center; gap: 4u; } .long, .speed, .away, .facts { font: var(--pro-hint-size)/1 var(--pro-figures); } .long { margin-left: 4u; } .away { color: var(--pro-on-warn); background: var(--pro-warn); border-radius: 2px; padding: 0 3u; }
    .tag { display: flex; align-items: center; gap: 2u; padding: 2u 3u; border-radius: 2px; box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 45%, transparent); } .tag svg { width: 10u; height: 10u; margin: -1u 0; } .tag[data-pro-tip] { pointer-events: auto; } .warn { color: var(--pro-on-warn); background: var(--pro-warn); } .danger { color: var(--pro-on-danger); background: var(--pro-danger); } .good { color: var(--pro-on-accent); background: var(--pro-good); } .tag:is(.warn, .danger, .good) { box-shadow: none; }
    /* Its words stand on a plate of its own colour where something lies over it or goes behind them: a veil, a range, a fade or its sound where there is no room below, or what it is held over. The plate is as dim as the rest where all of it is under a veil. It leaves the edge free. */
    :host(:is(:state(veiled), :state(over), :state(bright), [held])) .bar { --cut: 1px; --out: calc(var(--pro-grip) * -1); --round: var(--pro-clip-round, var(--pro-radius)); background: var(--back); clip-path: inset(var(--cut) var(--out) var(--out) var(--cut) round var(--round) 0 0 0); } :host(:is([selected], [proposed], [recording], :focus-visible):is(:state(veiled), :state(over), :state(bright), [held])) .bar { --cut: 2px; }
    :host([look=slopes]:is(:state(veiled), [held])) .bar { background: none; } :host([look=slopes]:state(veiled)) .bar > * { background: var(--back); }
    :host(:state(covered):not(:is(:state(film), :state(bright), [missing], [proposed], [is-placeholder], [look=ghost], [look=span], [look=slopes]))) .bar { --ink: var(--pro-text); --unlike: var(--pro-ground); --back: color-mix(in srgb, var(--c) 32%, var(--pro-sunken)); color: var(--ink); }
    :host([held]:not(:is([data-hand], [missing], [is-placeholder], [look=ghost], [look=span], [look=slopes]))) { background: color-mix(in srgb, var(--back) 88%, transparent); } :host([held]:not(:is([data-hand], [muted], [missing], :state(dull)))) .in { opacity: .88; }
    :host(:state(film)) .bar { background: color-mix(in srgb, var(--pro-over-edge) 60%, transparent); color: var(--pro-over); }
    /* A chosen clip has its words on a plate of its ink, in the colour of the clip, and the plate is one shape with the edge. What takes an end stands under it, or in its colour where there is no room below. */
    :host(:state(bright)) .bar { background: var(--ink); color: var(--back); font-weight: 600; border-start-end-radius: 2px; } :host(:state(bright)) .bar:not(.full) { border-end-end-radius: var(--round); } :host(:state(bright):not(:is([locked], [generated], [recording], :focus-visible))) .bar { --cut: 1px; } :host([look=span]:state(bright)) .bar { --cut: -1px; box-shadow: -1px -1px 0 var(--ink); }
    :host(:state(bright):not([data-hand])) .end::after { top: calc(max(16u, var(--pro-leading)) + 4u); bottom: 6u; } :host(:state(bright):state(low):not([data-hand])) .end::after { top: 25%; bottom: 25%; } :host(:state(bright):state(low):not([data-hand])) :is(.a, .full ~ .b)::after { background: var(--back); }
    .takes { position: relative; display: flex; align-items: center; gap: 2u; height: 100%; font: var(--pro-hint-size)/1 var(--pro-figures); pointer-events: auto; cursor: default; } .takes:disabled { pointer-events: none; } .takes:active { border-radius: 2u; ${down} } .takes::before { content: ""; position: absolute; left: 50%; top: 0; width: max(100% + 4u, var(--pro-grip)); height: var(--pro-grip); translate: -50%; } .takes i { width: 5u; height: 5u; border-radius: 50%; box-shadow: inset 0 0 0 1px currentColor; } .takes i.is { background: currentColor; }
    .dot { display: var(--pro-hands, block); position: absolute; z-index: 1; width: var(--pro-grip); height: var(--pro-grip); margin-left: calc(var(--pro-grip) / -2); cursor: ew-resize; touch-action: none; opacity: 0; pointer-events: none; } .dot::after { content: ""; position: absolute; top: calc(var(--in) + 1u); left: calc(50% - 4u); width: 8u; height: 8u; border-radius: 50%; background: var(--on); box-shadow: 0 0 0 1px var(--pro-over-edge); }
    @hover { :host(:hover) .dot { opacity: 1; pointer-events: auto; } :host(:not([data-hand])) .dot:hover::after { top: var(--in); left: calc(50% - 5u); width: 10u; height: 10u; } } :host(:is([selected], :focus)) .dot, .dot:focus-visible { opacity: 1; pointer-events: auto; } .dot:focus-visible { outline: none; } .dot:focus-visible::after { outline: 2px solid var(--pro-accent); outline-offset: 2px; } .dot.set { opacity: var(--rest); } .dot.fade-out { margin: 0 calc(var(--pro-grip) / -2) 0 0; }
    :host([data-hand]) .dot { opacity: 0; } :host([data-hand=fade-in]) .fade-in, :host([data-hand=fade-out]) .fade-out { opacity: 1; } :host([data-hand]) .dot::after { top: calc(var(--in) - 1u); left: calc(50% - 6u); width: 12u; height: 12u; background: var(--pro-accent); box-shadow: 0 0 0 1px var(--by); }
    /* A finger has more of the line where the clip is chosen, but not under the name. */
    .level { --far: var(--pro-reach); --top: max(var(--bar), var(--y) - var(--far)); display: var(--pro-hands, block); position: absolute; z-index: 0; left: 0; right: 0; top: var(--top); height: calc(var(--y) + var(--far) - var(--top)); max-height: calc(100% - var(--top)); cursor: ns-resize; touch-action: pan-x pan-y; } :host([selected]) .level { --far: max(var(--pro-reach), var(--pro-least) / 2); touch-action: none; } .level:focus-visible { outline: none; } .level:focus-visible::after { outline: 2px solid var(--pro-accent); outline-offset: 1px; } .level::after { content: ""; position: absolute; left: 0; right: 0; top: calc(var(--y) - var(--top) - .5px); height: 1px; background: var(--ink); opacity: var(--rest); } @hover { .level:hover::after { opacity: 1; margin-top: -.5px; height: 2px; } } :host([data-hand=level]) .level::after { margin-top: -1u; height: 2u; background: var(--pro-accent); box-shadow: 0 0 0 1px var(--by); }
    .ask { position: absolute; z-index: 3; top: 0; right: 0; height: 100%; display: var(--pro-hands, flex); align-items: start; } .ask button { display: grid; place-items: center; width: var(--pro-row); height: min(var(--pro-row), 100%); background: var(--pro-raised); color: var(--pro-text); box-shadow: inset 0 0 0 1px var(--pro-edge); } .ask button:first-child { background: var(--pro-accent); color: var(--pro-on-accent); box-shadow: none; } .ask button:active { ${down} } :host(:state(tight)) { content-visibility: visible; z-index: 2; } :host(:state(tight)) .ask { left: 100%; right: auto; }
    /* What is drawn on the clip in a colour of the scheme has a line beside it that stands off from every clip, dark in the dark schemes and light in the light ones. */
    .top, .corner { --by: light-dark(var(--pro-over), var(--pro-over-edge)); } .top { position: absolute; z-index: 2; left: 0; right: 0; top: 0; border-top: 2u solid var(--pro-accent); box-shadow: 0 1px var(--by); } .top.dashed { border-top-style: dashed; background: var(--by); } .corner { position: absolute; z-index: 2; top: 0; right: 0; width: 9u; height: 9u; background: linear-gradient(to top right, transparent calc(50% - .5px), var(--by) 50% calc(50% + 1px), var(--pro-warn) calc(50% + 1.5px)); } .read { position: absolute; z-index: 1; left: 0; bottom: 0; height: 2u; background: var(--ink); }
  `)];

  build() {
    this.states = this.attachInternals().states ?? new Set();
    this.shadowRoot.innerHTML = `<div class="in"></div><slot></slot><div class="bar"><span class="signs"></span><span class="name"></span><span class="facts"></span><span class="long"></span><button class="takes" data-press tabindex="-1" hidden></button><span class="speed"></span></div><i class="end a" data-trim="start"></i><i class="end b" data-trim="end"></i>`;
    this.setAttribute('role', 'button');
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    this.$('.takes').addEventListener('click', () => { if (!this._tl?.readonly) this.turnTake(1); });
    this.$('slot').addEventListener('slotchange', () => { inState(this, 'holds', this.childElementCount > 0); this.touch(); }); // Not `:has()`: with it WebKit takes five times as long to make many clips.
  }
  // A timeline may be as long as what is on it, and asks for that anew once one of them changed. Once another
  // one is chosen, nobody has scrolled away from it.
  touch() { const tl = this.closest('pro-timeline'); if (tl) { tl._ends = null; if (this.selected !== (this._chose ?? false)) { this._chose = this.selected; tl._stood = null; } } super.touch(); }
  get lane() { return this.closest('pro-lane'); }
  get length() { return this.end - this.start; }
  get hue() { return this.color || this._hue || 1; }
  get T() { return timeAt(this); }

  // What it is drawn from. All of these belong to the whole source, not to the clip.
  get peaks() { return this._peaks ?? null; }
  set peaks(v) { this._peaks = v || null; this._data = asPeaks(this._peaks); this.touch(); }
  // A second wave, as an outline behind it: its next pass, or the take that is not chosen.
  get behind() { return this._behind ?? null; }
  set behind(v) { this._behind = asPeaks(v); this.touch(); }
  get notes() { return this._notes ?? []; }
  set notes(v) { this._notes = v; this.touch(); }
  get hits() { return this._hits ?? []; }
  set hits(v) { this._hits = v; this.touch(); }
  get frames() { return this._frames ?? null; }
  set frames(v) { this._frames = v; this._urls = new Map(); this.$('.film')?.replaceChildren(); this.touch(); }
  // The length of the source: as it says, as its wave says, or the clip's own when it came.
  get whole() { return this.source ?? (this._data?.rate ? this._data.max.length / this._data.rate : this.recording || !this._data ? this.length * this.rate : this._own ?? this.length * this.rate); }
  get media() { return Boolean(this._data || this._frames || this.source !== null); }
  // How far each end can still go outward, in seconds here. An unknown end is no end.
  get roomBefore() { return this.media && !this.loops ? this.offset / this.rate : Infinity; }
  get roomAfter() { return this.source !== null && !this.loops ? (this.source - this.offset) / this.rate - this.length : Infinity; }

  // How far the fades go. Two that would cross share the length.
  get fades() { const { fadeIn, fadeOut } = this, part = Math.min(1, this.length / (fadeIn + fadeOut || 1)); return { fadeIn: fadeIn * part, fadeOut: fadeOut * part }; }
  // What the app says of it after its name: its `note`, and its `tags`.
  get facts() { return [{ text: this.note, plain: true }, ...(typeof this.tags === 'string' ? this.tags.split('|').map((text) => ({ text: text.trim() })) : this.tags ?? [])].filter((f) => f.text || f.icon); }

  // Sound that comes in while it is recorded: one more column, and nothing else is drawn.
  push(min, max) { if (!this._live) { this._live = true; this._data = { min: [], max: [], rate: null }; } this._data.min.push(min); this._data.max.push(max); this._seen = ''; this._tl?.stir(); }

  turnTake(by) { if (this.takes < 2) return; const to = (this.chosenTake - 1 + by + this.takes) % this.takes + 1; this.emit('take', { clip: this, from: this.chosenTake, to }); this.chosenTake = to; }

  // What its lane says of it: that it is not heard now, the lane's colour, and how much of its
  // start and of its end goes over into another clip, where no name stands.
  told(dull, hue, lead = 0, tail = 0) {
    if (dull === this.states.has('dull') && lead === (this._lead ?? 0) && tail === (this._tail ?? 0) && hue === (this._hue ?? null)) return;
    this._lead = lead; this._tail = tail;
    for (const [k, v] of [['--lead', lead], ['--tail', tail]]) if (v) this.style.setProperty(k, v); else this.style.removeProperty(k);
    inState(this, 'dull', dull); this._hue = hue; this._seen = '';
  }

  // The words of its state, for a person who does not see it.
  get words() {
    return [this.locked && 'locked', this.muted && 'muted', this.missing && wordsOf(this.missing, stateWord('missing').toLowerCase()), this.isPlaceholder && 'still to come', this.generated && `made by ${this.generated}`, this.proposed && 'proposed', this.changedBy && `changed by ${this.changedBy}`,
      this.recording && 'recording', this.reading !== null && this.reading < 1 && `reading, ${Math.round(this.reading * 100)}%`, this.failed && `failed, ${this.failed}`, this.link && 'linked', this.away && `out of step by ${this.drift}`, this.takes > 1 && `take ${this.chosenTake} of ${this.takes}`,
      this.rate !== 1 && `${Number(this.rate.toFixed(2))} times speed`, this.reversed && 'backwards', this.loops && 'repeats', this.found && 'found', this.sounding && 'sounding', this.upcoming && 'next'].filter(Boolean);
  }
  get drift() { const f = Math.round(this.away * this.T.fps); return `${f < 0 ? '−' : '+'}${Math.abs(f)} f`; }

  draw() {
    const s = this.style, T = this.T, facts = this.facts.map((f) => [f.text, f.tip].filter(Boolean).join(': ')).filter(Boolean);
    this._tl ??= this.closest('pro-timeline');
    s.setProperty('--start', this.start); s.setProperty('--end', this.end); s.setProperty('--row', this.row);
    // What few clips have is only written on those: every property costs all of them in a zoom.
    if (this.rowSpan > 1) s.setProperty('--row-span', this.rowSpan); else s.removeProperty('--row-span');
    s.setProperty('--c', tint(this.color) || 'var(--lane-colour, var(--pro-clip-1))'); if (this.color) s.setProperty('--on', inkFor(this.color)); else s.removeProperty('--on');
    if (this.look === 'slopes') { s.setProperty('--rise', this.fades.fadeIn); s.setProperty('--fall', this.fades.fadeOut); }
    // Peaks written as text are of the clip as long as it is now. What an app sets may come again after a trim.
    if (this._own === undefined || (typeof this._peaks === 'string' && this._peaks !== this._text)) { this._text = this._peaks; this._own = this.length * this.rate; }
    if (this.recording && !this._data) this._live = false;
    saysChosen(this);
    this.setAttribute('aria-label', [`${this.label || 'Clip'}, ${T.spoken(this.start, this.end)}`, ...facts, ...this.words].join(', '));
    if (!this.dataset.proTip || this.dataset.proTip === this._tip) this.dataset.proTip = this._tip = `${this.label || 'Clip'}|${T.write(this.start)} to ${T.write(this.end)}, ${T.long(this.length, this.start)}${facts.length ? `. ${facts.join(', ').replaceAll('|', '/')}` : ''}${this.failed ? `. ${this.failed}` : ''}`;
    this.bit('.ask', this.proposed, () => { const b = document.createElement('div'); b.className = 'ask'; b.innerHTML = `<button data-press tabindex="-1" aria-label="Keep" title="Keep">${icon('check')}</button><button data-press tabindex="-1" aria-label="Drop" title="Drop">${icon('close')}</button>`; b.addEventListener('click', (e) => this.answer(e.target.closest('button') === b.firstChild)); return b; });
    this.bit('.top', this.sounding || this.upcoming, () => Object.assign(document.createElement('i'), { className: 'top' }))?.classList.toggle('dashed', !this.sounding);
    this.bit('.corner', this.changedBy, () => Object.assign(document.createElement('i'), { className: 'corner' }));
    const read = this.bit('.read', this.reading !== null && this.reading < 1, () => Object.assign(document.createElement('i'), { className: 'read' }));
    if (read) read.style.width = `${clamp(this.reading, 0, 1) * 100}%`;
    this._seen = '';
    this._tl?.stir();
  }
  // A part that only some clips have is made when it is first needed.
  bit(name, is, make) { let el = this.$(name); if (is && !el) { el = make(); this.shadowRoot.append(el); } else if (!is && el) { el.remove(); el = null; } return el; }
  answer(keep) { this.emit(keep ? 'keep' : 'drop-it', { clip: this }); }

  // Called by the timeline for every clip in or near the view: `v` is { zoom, from, to,
  // wide, h, u, font, small, T, veils }, in seconds and pixels. It reads nothing from the page.
  paint(v) {
    const w = this.length * v.zoom, h = (v.h + 2) * Math.max(1, this.rowSpan) - 2, key = `${w.toFixed(2)}/${h}/${v.font}`;
    if (key !== this._size) { this._size = key; this._seen = ''; }
    const on = veilsOver(v.veils, this.parentElement, this.start, this.end);
    if (veiled(this, on, this.$('.bar'))) { inState(this, 'veiled', on); inState(this, 'covered', on?.some(([from, to, range]) => !range && from <= 1e-6 && to >= 1 - 1e-6)); }
    const step = v.wide / 2, a = Math.floor(v.from * v.zoom / step) * step, x0 = Math.max(0, a - this.start * v.zoom), x1 = Math.min(w, a + 3 * step - this.start * v.zoom), at = `${x0.toFixed(1)}/${x1.toFixed(1)}`;
    if (this._seen === at) return;
    if (this._seen === '') { this.fit(w, h, v); this.handles(w, h, v); }
    this._seen = at;
    this._view = { ...v, w, h, x0, x1: Math.max(x0 + 1, x1), top: this._top };
    this.film();
    const needs = this._data || this._behind || this._notes || this._hits || this.fadeIn || this.fadeOut || ['ramp', 'slopes'].includes(this.look) || this.loops || (this.reading !== null && this.reading < 1);
    const box = this.$('.pic');
    if (!needs) { box?.remove(); this.pic = null; return; }
    if (!this.pic) { const p = Object.assign(document.createElement('div'), { className: 'pic' }); this.pic = canvas(this, { draw: (ctx, on) => this.sketch(ctx, on) }); p.append(this.pic.el); this.$('.in').append(p); }
    const p = this.pic.el.parentElement;
    p.style.left = `${x0}px`; p.style.width = `${this._view.x1 - x0}px`;
    this.pic.drawn(this._view.x1 - x0, h);
  }

  // What its head has room for. What does not fit is left out whole, in this order: speed,
  // take, length, the tags from the last, the note, icon, the signs of its state, and last the name.
  fit(w, h, { u, font, small, T }) {
    const bar = this.$('.bar'), none = w < 24 || h < 20 * u, gap = 4 * u, asks = this.proposed ? (this._tl?.view.row ?? 24 * u) * 2 : 0;
    this._bar = none ? 0 : Math.max(16 * u, this._tl?.leading ?? 16);
    const slopes = this.look === 'slopes', sound = this._data || this._behind || this._notes?.length || this._hits?.length;
    this._top = h >= (byHand(this._tl?.view) ? 27 : 36) * u && !slopes ? this._bar : 0; // Where there is no room under the name, what is drawn goes behind it. A finger makes the parts larger, not what a wave needs.
    inState(this, 'over', !this._top && !slopes && (sound || this.fadeIn || this.fadeOut || this.loops || this.look === 'ramp' || (this.reading !== null && this.reading < 1)));
    inState(this, 'slim', w < 12); inState(this, 'tight', asks && w < asks + 36 * u); inState(this, 'film', this._frames && h < 36 * u);
    const bright = !none && this.selected && !this.matches(EDGED); if (bright) font = `600 ${font}`;
    bar.hidden = none;
    if (none) { inState(this, 'bright', false); return; }
    const alone = this.link && this.selected && this._tl?.clips.some((c) => c !== this && c.link === this.link && !c.selected);
    const signs = [this.recording && [signOf('recording')], this.missing && [signOf('missing'), wordsOf(this.missing, stateWord('missing'))], this.failed && [signOf('failed'), '', 'danger'], this.muted && [icon('mute')], this.locked && [signOf('locked')], this.generated && [icon('agent')], alone && [signOf('linked')], this.reversed && [icon('reverse')]].filter(Boolean);
    const passes = this.loops ? Math.ceil((this.length * this.rate + this.offset) / this.whole - 1e-6) : 0;
    const speed = [this.rate !== 1 && `×${Number(this.rate.toFixed(2))}`, passes > 1 && `×${passes}`].filter(Boolean).join(' '), long = this.isPlaceholder || this.look === 'span' ? '' : T.long(this.length, this.start);
    const text = this.takes > 1 ? this.takes <= 5 ? '' : `${this.chosenTake}/${this.takes}` : null, facts = this.facts, factWide = (f) => (f.icon ? 10 * u : 0) + (f.icon && f.text ? 2 * u : 0) + wideNumber(f.text ?? '', small) + (f.plain ? 0 : 6 * u);
    const signWide = signs.reduce((n, [, words, tone]) => n + (tone ? 17 : 15) * u + (words ? wide(words, font) + 3 * u : 0), 0) + (this.away ? wideNumber(this.drift, small) + 9 * u : 0);
    const off = (asks && w >= asks + 36 * u ? asks : 0) + ((this._lead ?? 0) + (this._tail ?? 0)) * w, gone = off + (slopes ? (this.fades.fadeIn + this.fades.fadeOut) / this.length * w * 0.6 - 8 * u : 0) + (bright ? 2 : 0); bar.style.maxWidth = `calc(100% - ${off + (bright ? 1 : 0)}px)`;
    // Between two slopes the amount says more than half a name does.
    const label = slopes && this.note && w - 20 * u - gone < wide(this.label, font) + factWide(facts[0]) ? '' : this.label, name = wide(label, font), least = label ? Math.min(name + 1, 30 * u) : 0;
    // The signs come first, then the whole name, and only then the rest.
    let room = w - 16 * u - least - gone, left = w - 16 * u - gone;
    const take = (wants) => { const ok = wants > 0 && room >= wants + gap; if (ok) { room -= wants + gap; left -= wants + gap; } return ok; }, has = { signs: take(signWide) };
    if (room >= name - least) room -= Math.max(0, name - least); else room = 0; left -= name;
    for (const [k, wants] of [['icon', this.icon || this.picture ? 12 * u : 0], ...facts.map((f, i) => [i, factWide(f)]), ['long', long ? wideNumber(long, small) + 4 * u : 0], ['takes', text === null ? 0 : text ? wideNumber(text, small) : this.takes * 7 * u], ['speed', speed ? wideNumber(speed, small) : 0]]) { has[k] = take(wants); if (wants && !has[k]) room = 0; }
    const s = this.$('.signs');
    s.hidden = !has.signs && !has.icon;
    put(s, 'innerHTML', `${has.icon ? (this.picture ? `<img src="${esc(this.picture)}" alt="" data-css="height:${12 * u}px">` : icon(this.icon)) : ''}${has.signs ? `${this.away ? `<span class="away">${esc(this.drift)}</span>` : ''}${signs.map(([i, words, tone]) => `<span${tone ? ` class="${tone}"` : ''}>${i}${words ? esc(words) : ''}</span>`).join('')}` : ''}`);
    const n = this.$('.name'); put(n, 'textContent', cut(label, w - 16 * u - gone - (has.signs ? signWide + gap : 0), font)); n.hidden = !label || w - 16 * u - gone < Math.min(least, 16 * u);
    const said = this.$('.facts'); said.hidden = !has[0];
    put(said, 'innerHTML', facts.filter((_, i) => has[i]).map((f) => `<span class="${f.plain ? 'note' : `tag ${esc(f.tone ?? '')}`}"${f.tip ? ` data-pro-tip="${esc(f.tip)}"` : ''}>${f.icon ? icon(f.icon) : ''}${esc(f.text ?? '')}</span>`).join(''));
    const l = this.$('.long'), sp = this.$('.speed'); put(l, 'textContent', has.long ? long : ''); l.hidden = !has.long;
    put(sp, 'textContent', has.speed ? speed : ''); sp.hidden = !has.speed;
    bar.hidden = n.hidden && !has.signs && !has.icon && !has[0] && !has.long && !has.takes && !has.speed; // With nothing in it, it would be an empty plate.
    if (bar.hidden) this._bar = this._top = 0; // Without a name what is drawn has all of the clip.
    inState(this, 'bright', bright && !bar.hidden); inState(this, 'low', bright && !this._top);
    const full = (bright || this.states.has('film') || this.states.has('over')) && left < 8 * u; if (full || this._full) { bar.classList.toggle('full', full); bar.style.minWidth = full ? bar.style.maxWidth : ''; } this._full = full; // No sliver of the clip is left beside its plate.
    const t = this.$('.takes'); t.hidden = !has.takes; t.disabled = Boolean(this._tl?.readonly);
    if (has.takes) { t.classList.toggle('told', Boolean(text)); t.innerHTML = text || Array.from({ length: this.takes }, (_, i) => `<i class="${i + 1 === this.chosenTake ? 'is' : ''}"></i>`).join(''); t.setAttribute('aria-label', `Take ${this.chosenTake} of ${this.takes}${t.disabled ? '' : ', next'}`); }
  }

  // The dots of the fades and the line of the level, where there is room for a hand.
  handles(w, h, { u, T, end = 10, grip = 24 }) {
    const top = this._top, slopes = this.look === 'slopes', rest = end + grip / 2, y = Math.max(0, Math.min(top + 5 * u - grip / 2, h - grip)); // Beside the end of the clip, which has its own hold.
    if (this.childElementCount) this.style.setProperty('--bar', `${top}px`); // A line of automation over it begins under its name.
    // Between the two there is still as much that moves the clip.
    const fades = !this.locked && w >= 2 * end + 3 * grip && h >= (slopes ? 20 : 32) * u && (slopes || top > 0) && ['media', 'plate', 'notes', 'slopes'].includes(this.look) && !this.isPlaceholder && !this.recording, dot = (side) => {
      const el = Object.assign(document.createElement('i'), { className: `dot ${side}` }); el.dataset.trim = side; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', side === 'fade-in' ? 'Fade in' : 'Fade out'); return el;
    };
    for (const [side, key] of [['fade-in', 'fadeIn'], ['fade-out', 'fadeOut']]) {
      const el = this.bit(`.${side}`, fades, () => dot(side)), v = this.fades[key];
      if (!el) continue;
      el.style[key === 'fadeIn' ? 'left' : 'right'] = `${clamp(v / this.length * w, rest, w)}px`; el.style.top = `${y}px`; el.style.setProperty('--in', `${top - y}px`); el.classList.toggle('set', v > 0);
      el.hidden = !v && ((key === 'fadeIn' ? this._lead : this._tail) ?? 0) * w > rest - 5 * u; // A crossfade is over it, and says how that end goes.
      for (const [k, x] of [['valuemin', 0], ['valuemax', this.length], ['valuenow', v], ['valuetext', v ? T.long(v, this.start) : 'None']]) el.setAttribute(`aria-${k}`, x);
    }
    const line = this.bit('.level', this.levelLine && !this.locked && h >= 32 * u, () => { const el = Object.assign(document.createElement('i'), { className: 'level' }); el.dataset.trim = el.dataset.part = 'level'; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', 'Level'); return el; });
    this.stops();
    if (!line) return;
    line.style.setProperty('--bar', `${top}px`); line.style.setProperty('--y', `${top + (1 - toPosition(this.gain, DB)) * (h - top)}px`);
    for (const [k, x] of [['valuemin', DB.min], ['valuemax', DB.max], ['valuenow', this.gain], ['valuetext', say(this.gain, { step: 0.1, unit: 'dB', signed: true })]]) line.setAttribute(`aria-${k}`, x);
  }

  // Tab comes to the handles of one clip, the one it stops at, however many are chosen.
  stops() { for (const el of this.shadowRoot.querySelectorAll('.dot, .level')) el.tabIndex = this.selected && this.tabIndex === 0 ? 0 : -1; }

  // How loud it is at a place along it, by its fades and its level.
  loud(x) {
    const { w, zoom } = this._view, { fadeIn, fadeOut } = this.fades, a = fadeIn * zoom, b = fadeOut * zoom;
    return 10 ** (this.gain / 20) * (x < a ? bend(this.curveIn, clamp(x / a, 0, 1)) : 1) * (x > w - b ? bend(this.curveOut, clamp((w - x) / b, 0, 1)) : 1);
  }

  // The passes of its source between two places: where each begins, and where a time of
  // the source stands in it. Without `loops` there is only the first, and one that runs
  // backwards is turned round as a whole.
  passes(a, b) {
    const { zoom } = this._view, r = this.rate, long = this.whole / r * zoom, first = -this.offset / r * zoom, all = [];
    for (let k = this.loops ? Math.max(0, Math.floor((a - first) / long)) : 0; long > 0 && first + k * long < b && (this.loops || !k); k += 1) { const x = first + k * long; all.push({ k, x, long, at: (t) => (this.reversed ? x + long - t / r * zoom : x + t / r * zoom) }); }
    return all;
  }
  // When its hits are heard on the timeline, in every pass.
  get struck() {
    const { start, end, rate, offset, whole, loops, reversed } = this, out = [];
    for (let k = 0; whole > 0 && (loops || !k) && start + (k * whole - offset) / rate < end; k += 1) for (const t of this.hits) { const time = start + (k * whole + (reversed ? whole - t : t) - offset) / rate; if (time > start && time < end) out.push(time); }
    return out;
  }

  sketch(ctx, { w: cw, h: ch, colour }) {
    const { w, x0, x1, top, u, zoom } = this._view, ink = colour(this.matches(PALE) ? 'text' : inkFor(this.hue)), tall = ch - top - 2;
    ctx.translate(-x0, 0); ctx.fillStyle = ctx.strokeStyle = ink; ctx.lineWidth = 1;
    if (this.look === 'slopes') { this.slopes(ctx, w, ch, colour); return; }
    const until = this.reading === null ? w : w * clamp(this.reading, 0, 1), passes = this.passes(x0, x1);
    const wave = (data, { x, long }, how) => {
      // The columns belong to the source, so a trim does not make the wave shimmer.
      const from = Math.max(x, x0, 0), a = from - ((from - x) % 2), b = Math.min(x + long, x1, until, w), own = data.rate && data !== this._data ? this.whole * data.rate / data.max.length : 1, p = (px) => (px - x) / long * own;
      if (b <= a) return;
      if (!this.reversed) drawPeaks(ctx, data, { from: p(a), to: p(b), x: a, y: top, w: b - a, h: tall, gain: (f) => this.loud(a + f * (b - a)), ...how });
      else { ctx.save(); ctx.translate(b, 0); ctx.scale(-1, 1); drawPeaks(ctx, data, { from: own - p(b), to: own - p(a), y: top, w: b - a, h: tall, gain: (f) => this.loud(b - f * (b - a)), ...how }); ctx.restore(); }
    };
    if (tall > 4) for (const pass of passes) {
      if (this._behind && ch >= 30 * u) { ctx.globalAlpha = 0.5; wave(this._behind, pass, { look: 'line' }); }
      if (this._data) { ctx.globalAlpha = pass.k ? 0.42 : 0.6; wave(this._data, pass); }
    }
    if (this.reading !== null) { ctx.globalAlpha = 0.7; for (let x = Math.ceil(Math.max(x0, until) / 6) * 6 + 2; x < x1; x += 6) ctx.fillRect(x, top + tall / 2, 2, 1.5); }
    // Where a pass begins, under the name and not through it.
    if (this.loops) for (const { k, x } of passes) if (k && x > x0) { ctx.globalAlpha = 0.8; ctx.fillRect(Math.round(x), top, 1, ch - top); ctx.beginPath(); ctx.moveTo(x - 4 * u, top); ctx.lineTo(x + 4 * u, top); ctx.lineTo(x, top + 5 * u); ctx.fill(); }
    if (this._notes?.length) {
      const all = this._notes.map((n) => n.pitch), lo = Math.min(...all), row = tall / Math.max(6, Math.max(...all) - lo + 1); // Few notes are not made taller than they mean.
      ctx.globalAlpha = 0.85;
      for (const { x, long, at } of passes) for (const n of this._notes) {
        const [a, b] = [at(n.start), at(n.start + n.length)].sort((p, q) => p - q), from = this.loops ? Math.max(a, x) : a, to = this.loops ? Math.min(b, x + long) : b;
        if (to > x0 && from < x1 && to > from) ctx.fillRect(from, top + tall - (n.pitch - lo + 1) * row, Math.max(2, to - from - 1), Math.max(1.5, row - 1));
      }
    }
    if (this.look === 'ramp') {
      const y = (v) => top + (1 - clamp(v, 0, 1)) * tall + 1;
      ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(0, top + tall + 2); ctx.lineTo(0, y(this.fromLevel)); ctx.lineTo(w, y(this.toLevel)); ctx.lineTo(w, top + tall + 2); ctx.fill();
      ctx.globalAlpha = 1; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, y(this.fromLevel)); ctx.lineTo(w, y(this.toLevel)); ctx.stroke();
    }
    // A hit is a line with a dot on it. Those that would run into one another are left out.
    let was = -9;
    if (this._hits) for (const { at } of passes) for (const t of this._hits) {
      const x = Math.round(at(t));
      if (x < Math.max(0, x0) || x > Math.min(w, x1) || Math.abs(x - was) < 3) continue;
      was = x; ctx.globalAlpha = 0.5; ctx.fillRect(x, top, 1, tall); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x + 0.5, top + 2 * u, 1.5 * u, 0, 7); ctx.fill();
    }
    const { fadeIn, fadeOut } = this.fades, foot = top || Math.max(2, ch - 6 * u);
    for (const [long, how, from, way] of [[fadeIn * zoom, this.curveIn, 0, 1], [fadeOut * zoom, this.curveOut, w, -1]]) {
      if (!long) continue;
      // On a span it is how long the change takes: fine lines, as wide as that.
      if (this.look === 'span') { ctx.globalAlpha = 0.6; for (let x = 3; x < long; x += 3) ctx.fillRect(Math.round(from + way * x), foot, 1, ch - foot); continue; }
      // What a fade takes away is dark, above its curve.
      const at = (p) => [from + way * p * long, top + (1 - bend(how, p)) * (ch - top)], n = Math.min(40, Math.ceil(long / 3));
      ctx.beginPath(); ctx.moveTo(...at(0)); for (let i = 1; i <= n; i += 1) ctx.lineTo(...at(i / n));
      ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.stroke(); ctx.lineTo(from, top); ctx.fillStyle = colour('over-edge'); ctx.globalAlpha = 0.45; ctx.fill(); ctx.fillStyle = ink;
    }
  }
  // A rise, a hold and a fall: one line, with little under it.
  slopes(ctx, w, h, colour) {
    const { zoom, u } = this._view, { fadeIn, fadeOut } = this.fades, y = (v) => h - 1 - v * (h - 1 - 5 * u), n = 24;
    ctx.beginPath(); ctx.moveTo(1, y(0));
    for (let i = 1; i <= n; i += 1) ctx.lineTo(Math.max(1, i / n * fadeIn * zoom), y(bend(this.curveIn, i / n)));
    for (let i = n; i >= 0; i -= 1) ctx.lineTo(Math.min(w - 1, w - i / n * fadeOut * zoom), y(bend(this.curveOut, i / n)));
    ctx.fillStyle = colour(tint(this.hue)); ctx.strokeStyle = colour(this.selected ? 'text' : tint(this.hue));
    ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.stroke();
  }

  // A strip of pictures: always the first and the last, and as many between as fit whole.
  film() {
    let box = this.$('.film');
    if (!this._frames) { box?.remove(); return; }
    if (!box) { box = Object.assign(document.createElement('div'), { className: 'film' }); this.$('.in').prepend(box); }
    const { w, h, x0, x1, zoom, top } = this._view, tall = h - top, pw = Math.max(24, tall * 16 / 9), n = Math.floor(w / pw), want = new Map();
    const url = (t) => (typeof this._frames === 'function' ? this._frames(t) : (this._frames.findLast((f) => f.time <= t + 1e-6) ?? this._frames[0])?.url);
    // The last ends with the clip, and the one before it has what is left between its neighbours and shows its middle there. Where that is no more than a sliver the last one takes it along.
    const rest = w - n * pw, thin = rest < pw / 5, more = w > pw;
    for (let k = Math.max(0, Math.floor(x0 / pw)); k < Math.max(1, n - (more && thin)) && k * pw < x1; k += 1) want.set(k, [k * pw, more && k === n - 1 ? rest : Math.min(pw, w)]);
    if (more && w <= x1 + pw) want.set('last', thin ? [w - pw - rest, pw + rest] : [w - pw, pw]);
    for (const img of [...box.children]) if (!want.has(img.k)) img.remove();
    for (const [k, [x, wide_]] of want) {
      const t = Number(((x / zoom) * this.rate + this.offset).toFixed(2)), img = [...box.children].find((i) => i.k === k) ?? box.appendChild(Object.assign(new Image(), { k, alt: '', draggable: false }));
      if (!this._urls.has(t)) this._urls.set(t, url(t));
      const to = this._urls.get(t); if (to && img.getAttribute('src') !== to) img.src = to;
      img.style.cssText = `left:${x}px;width:${wide_}px;height:${tall}px`;
    }
  }
}

// What stands over the join of two clips while one turns into the other.
export class ProTransition extends ProElement {
  static says = 'How one clip turns into the next.';
  static help = { mouse: [['Drag an end', 'Both ends move alike'], ['Double-click', 'Opens it'], ['Delete', 'Takes it off']], finger: [['Drag an end', 'Both ends move alike'], ['Hold', 'Its menu']] };
  static props = { label: '', start: 0, end: 1, kind: '', side: 'both', selected: false, locked: false };
  static css = [onLaneCss, sheet(`
    /* However short it is, it stands about the cut, or on the side of it that it has. */ :host { --long: max(12u, calc((var(--end) - var(--start)) / var(--span, 60) * 100%)); z-index: 2; left: calc((var(--start) + (var(--end) - var(--start)) * var(--lean, .5)) / var(--span, 60) * 100% - var(--long) * var(--lean, .5)); bottom: 4px; height: min(20u, 100% - 8px); width: var(--long); display: flex; align-items: center; background: var(--pro-raised); color: var(--pro-text); border-radius: 2px; box-shadow: inset 0 0 0 1px var(--pro-edge), 0 0 0 1px var(--pro-ground); cursor: default; }
    @hover { :host(:hover) { box-shadow: inset 0 0 0 1px var(--pro-text), 0 0 0 1px var(--pro-ground); } } :host(:focus-visible) { --by: 4px; /* The ring lies on the clip, so the ground goes round it. */ outline: 2px solid var(--pro-accent); outline-offset: 1px; box-shadow: 0 0 0 var(--by) var(--pro-ground); } :host([selected]) { box-shadow: inset 0 0 0 2px var(--pro-accent), 0 0 0 var(--by, 1px) var(--pro-ground); touch-action: none; }
    :host::before { content: ""; position: absolute; left: 50%; bottom: -4px; width: max(100%, var(--pro-grip)); height: var(--pro-grip); translate: -50%; } .end::before { content: ""; position: absolute; bottom: -4px; width: max(100%, var(--pro-grip)); height: var(--pro-grip); } .a::before { right: 0; } .b::before { left: 0; }
    /* Its line has the room that its words leave, so that nothing of it is read as a dash between them. */ .turn { flex: 1 1 0; min-width: 0; height: 100%; stroke: var(--pro-edge); } .turn[hidden] { display: none; } @hover { :host(:hover) .turn.tight { visibility: hidden; } } :host([selected]) .turn.tight { visibility: hidden; }
    .w { display: flex; align-items: baseline; gap: 5u; min-width: 0; margin: 0 8u 0 10u; font-size: var(--pro-label-size); white-space: nowrap; } .w:has(.name[hidden]) { margin: 0 auto; gap: 0; } .i { flex: none; align-self: center; margin-right: -2u; } .name[hidden] ~ .long, .w:has(.name[hidden]) .i { margin: 0; } .i svg { display: block; width: 12u; height: 12u; } .name { overflow: hidden; text-overflow: ellipsis; } .long { flex: none; font: var(--pro-hint-size)/1 var(--pro-figures); }
  `)];
  build() { this.shadowRoot.innerHTML = '<span class="w"><span class="i"></span><span class="name"></span><span class="long"></span></span><svg class="turn" preserveAspectRatio="none" viewBox="0 0 10 10"><path d="M0 10L10 0" vector-effect="non-scaling-stroke"/></svg><i class="end a" data-trim="start"></i><i class="end b" data-trim="end"></i>'; this.setAttribute('role', 'button'); this.tabIndex = -1; }
  get lane() { return this.closest('pro-lane'); }
  // Where the two clips meet.
  get cut() { return this.side === 'before' ? this.end : this.side === 'after' ? this.start : (this.start + this.end) / 2; }
  get title_() { return this.label || this.kind || 'Transition'; }
  draw() {
    const T = timeAt(this), long = T.long(this.end - this.start, this.start), says = `${long}, at ${T.spoken(this.cut)}${this.locked ? ', locked' : ''}`;
    this.style.setProperty('--start', this.start); this.style.setProperty('--end', this.end); this.style.setProperty('--lean', { before: 1, after: 0 }[this.side] ?? 0.5);
    this.$('.name').textContent = this.title_; this.$('.long').textContent = long; this.$('.i').innerHTML = this.locked ? signOf('locked') : '';
    saysChosen(this); this.setAttribute('aria-label', `${this.title_}, ${says}`); this._says = `${this.title_}|${says}`;
    this._size = ''; this.closest('pro-timeline')?.stir();
  }
  paint({ zoom, u, font, small }) {
    const w = (this.end - this.start) * zoom, key = `${w.toFixed(1)}/${font}`;
    if (key === this._size) return;
    this._size = key;
    const n = this.$('.name'), l = this.$('.long'), lock = this.locked ? 15 * u : 0, name = wide(n.textContent, font), a = name + lock + 20 * u, b = wideNumber(l.textContent, small) + 10 * u, turn = this.$('.turn');
    this.$('.i').hidden = !lock || w < 34 * u; n.hidden = w < Math.min(a, lock + 50 * u); l.hidden = w < a + b;
    const none = this.$('.i').hidden && n.hidden; this.$('.w').hidden = none; turn.toggleAttribute('hidden', !none && w < a + (l.hidden ? 0 : b) + 14 * u); turn.classList.toggle('tight', w < 28 * u);
    // What it is called is in its tip where it has no room on it.
    const tip = w < a ? this._says : ''; if (!this.dataset.proTip || this.dataset.proTip === this._tip) this.dataset.proTip = this._tip = tip;
  }
}

ProClip.define('pro-clip'); ProTransition.define('pro-transition');
