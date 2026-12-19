// A row of the timeline: its head, with a name and a few buttons, and what stands on it.
import { ProElement, sheet, named, inState } from '../core/element.js';
import { drag } from '../core/gesture.js';
import { clamp } from '../core/value.js';
import { canvas } from '../core/canvas.js';
import { icon } from '../core/icons.js';
import { rename } from '../core/rename.js';
import { commandOf } from '../core/keys.js';
import { cutName, middleCut } from '../core/text.js';
import { roving } from '../core/roving.js';
import { headsCss, placeHeads } from '../core/heads.js';
import { down, inkFor, tint } from '../core/tint.js';
import { isPress, softly } from '../core/press.js';
import { wide, wideNumber } from './clip.js';
import { mirror } from './helpers.js';
import { crowded } from './mark.js';
import { byHand, saysChosen } from './timeline-time.js';
import { VEIL, veilsOver } from './timeline-veil.js';
import { menuCss, menuOf } from './timeline-menu.js';

// Every ready button: its property, what is on it, its name, its colour when it is on.
const KEYS = { mute: ['muted', 'M', 'Mute', 'mute'], solo: ['solo', 'S', 'Solo', 'solo'], record: ['armed', 'record', 'Record here', 'record'], eye: ['shown', 'eye', 'Hide', ''], lock: ['locked', 'lock', 'Lock', ''] };

// A fault is a mark on the foot of its lane, and one more in a strip under the ruler, where
// it is seen however far the lanes are scrolled. Either goes to where it begins. A mouse
// takes hold of the strip alone, a finger needs its 44 points and has them there: half of
// them over the ruler, half over the first lane, so that either can still be taken.
const faultCss = `
  .fault { position: absolute; z-index: 1; bottom: 0; height: 4u; min-width: 3px; background: var(--pro-warn); } .fault::before { content: ""; position: absolute; left: 50%; bottom: 0; translate: -50% 0; width: max(100%, var(--hold)); height: var(--hold); } .fault.danger { background: repeating-linear-gradient(90deg, var(--pro-danger) 0 4px, transparent 4px 6px); }
  @hover { .fault:hover { box-shadow: 0 0 0 1px var(--pro-text); } }
`;
const said = (f, T) => [f.amount, T?.spoken(f.start, f.end)].filter(Boolean).join(', ');
function faultOf(lane, f) {
  const el = Object.assign(document.createElement('button'), { className: `fault ${f.kind ?? ''}`, tabIndex: -1, fault: f }), part = (t) => `calc(${t} / var(--span, 60) * 100%)`;
  el.dataset.press = ''; el.dataset.proTip = `${f.text}|${el.dataset.proInfo = said(f, lane.T)}`; el.setAttribute('aria-label', `${f.text}, ${said(f, lane.T)}`);
  el.style.cssText = `left:${part(f.start)};width:${part(f.end - f.start)}`;
  el.addEventListener('click', () => { const tl = lane.closest('pro-timeline'); tl?.goOn(); tl?.seek(f.start, true); tl?.reveal(f.start); lane.emit('fault', { lane, fault: f }); });
  return el;
}
// The strip belongs to the timeline, which asks for it whenever something on it changed.
export const stripCss = sheet(`${faultCss}
  .scale { bottom: var(--strip, 0px); }
  .faults { --hold: max(9u, var(--pro-least, 0px)); position: absolute; left: 0; right: 0; top: 100%; height: var(--strip); background: var(--pro-sunken); border-top: 1px solid var(--pro-line); } .faults .fault { bottom: 2u; height: 5u; } .faults .fault::before { top: 50%; translate: -50% -50%; }
`);
export function strip(tl) {
  const all = tl.lanes.flatMap((lane) => (lane.faults ?? []).map((f) => ({ lane, f }))).sort((a, b) => a.f.start - b.f.start), was = tl._faults ?? [], key = tl.T.key;
  if (all.length === was.length && was.key === key && all.every((x, i) => x.f === was[i].f && x.lane === was[i].lane)) return;
  tl._faults = Object.assign(all, { key });
  let box = tl.$('.faults');
  if (!box) {
    box = Object.assign(document.createElement('div'), { className: 'faults' }); box.dataset.grip = 'fault'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Faults'); tl.$('.scale').append(box);
    tl._stops = roving(box, { items: () => [...box.children], down: false, across: true, type: false, go: (el) => tl.reveal(el.fault.start) });
  }
  box.replaceChildren(...all.map(({ lane, f }) => { const el = faultOf(lane, f); el.setAttribute('aria-label', `${el.getAttribute('aria-label')}, ${lane.label}`); return el; }));
  tl._stops.sync();
  const on = all.length > 0; if (on !== Boolean(tl.style.getPropertyValue('--strip'))) { if (on) tl.style.setProperty('--strip', 'calc(9 * var(--pro-u))'); else tl.style.removeProperty('--strip'); tl.measure(); }
}

export class ProLane extends ProElement {
  static says = 'A row of the timeline: a track, a layer, or the marks.';
  static help = {
    mouse: [['Click the head', 'Chooses the lane'], ['Drag the head', 'Puts it in another place'], ['Drag its lower edge', 'Makes it taller'], ['Double-click the name', 'Names it'], ['Double-click beside it', 'Folds it to one thin row, and back'], ['⌥ click a button', 'Only this lane']],
    finger: [['Tap the head', 'Chooses the lane'], ['Hold the head, then drag', 'Puts it in another place'], ['Drag the grip beside it, once chosen', 'Makes it taller'], ['Double-tap beside the name', 'Folds it, and back']],
  };
  static props = {
    label: '', kind: '', note: '', icon: '', color: '', height: null, selected: false, controls: '', muted: false, solo: false, armed: false, shown: true, locked: false, silent: false,
    open: true, rows: '1', tiles: false, magnetic: false, thin: false, empty: '', link: '',
  };
  static css = [headsCss, ...menuCss, sheet(`${faultCss}
    :host { display: block; touch-action: pan-x pan-y; } :host(:state(folded)) { display: none; } :host(:state(away)) { content-visibility: auto; contain-intrinsic-height: var(--lane, var(--pro-lane)); } :host([thin]:state(away)) { contain-intrinsic-height: var(--lane, 20u); }
    .row { position: relative; display: grid; grid-template: minmax(0, 1fr) / var(--pro-lane-head) minmax(0, 1fr); height: var(--lane, var(--pro-lane)); border-bottom: 1px solid var(--pro-line); } .row::after { content: ""; position: absolute; left: 100%; top: 0; bottom: -1px; width: 200vw; border-bottom: 1px solid var(--pro-line); }
    :host([data-pro-kind=group]) .row { height: var(--lane, var(--pro-head)); } :host([thin]) .row { height: var(--lane, 20u); }
    .lane-head { grid-area: 1 / 1; position: sticky; left: 0; z-index: 5; display: flex; align-items: center; gap: var(--pro-gap); padding: 0 4u 0 10u; background: var(--pro-panel); border-right: 1px solid var(--pro-edge); min-width: 0; cursor: default; touch-action: pan-x pan-y; }
    :host([selected]) .lane-head { background: linear-gradient(var(--pro-accent-soft), var(--pro-accent-soft)) var(--pro-panel); } :host([selected]) .lane-head::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 2u; background: var(--pro-accent); } .band { position: absolute; left: 0; top: 2px; bottom: 2px; width: 3u; background: var(--lane-colour); } :host([selected]) .band { left: 3u; }
    :host(:state(in)) .lane-head { padding-left: 20u; } :host(:state(in)) .lane-head::after { content: ""; position: absolute; left: 11u; top: 0; bottom: -1px; border-left: 1px solid var(--pro-edge); } :host(:state(in)) .band { left: 14u; } :host(:state(carried)) :is(.lane-head, .body) { opacity: .5; }
    .tie { position: absolute; z-index: 5; inset: 0 0 -1px; pointer-events: none; } .tie i { position: sticky; left: 6u; display: block; width: 4u; height: 100%; border-left: 1px solid var(--pro-text); } :host(:state(tied)) { position: relative; } :host(:state(tied)) .lane-head { padding-left: 13u; } :host(:state(in)) .tie i { left: 19u; } :host(:state(in):state(tied)) .lane-head { padding-left: 26u; }
    :host(:state(first)) .tie { top: 6u; } :host(:state(first)) .tie i { border-top: 1px solid var(--pro-text); } :host(:state(final)) .tie { bottom: 6u; } :host(:state(final)) .tie i { border-bottom: 1px solid var(--pro-text); } :host(:state(turn)) .row, :host(:state(turn)) .row::after { box-shadow: 0 -1px var(--pro-edge); }
    .words { position: relative; flex: 1 1 0; min-width: 0; min-height: min(100%, 24u); display: grid; align-content: center; border-radius: var(--pro-radius); } /* Its ring leaves the first letter and the buttons under it free. */ .words:focus-visible { outline: none; } .words:focus-visible::after { content: ""; position: absolute; inset: -1px -2px -1px -5px; border-radius: inherit; outline: 2px solid var(--pro-accent); outline-offset: -2px; pointer-events: none; } .name, .note { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .name { justify-self: start; max-width: 100%; } .note { font-size: var(--pro-hint-size); line-height: 1.3; color: var(--pro-muted); } :host([data-pro-kind=group]) .name { font-weight: 600; } .initials { display: none; }
    :host(:is([muted], [silent], :state(unseen))) .words { color: var(--pro-muted); } :host(:is([muted], [silent], :state(unseen))) .kind { opacity: .55; } :host(:is([muted], [silent], :state(unseen))) ::slotted(pro-transition) { color: var(--pro-muted); } :host(:is([muted], [silent])) ::slotted([slot=meter]) { --pro-good: var(--pro-off); --pro-warm: var(--pro-off); }
    .kind { flex: none; color: var(--pro-muted); } .fold { flex: none; position: relative; width: var(--pro-icon); height: var(--pro-small); --high: calc((var(--pro-small) - var(--pro-grip)) / 2); --beyond: var(--high) calc(var(--pro-icon) + 4u - var(--pro-grip)) var(--high) -4u; display: grid; place-items: center; margin-left: -6u; color: var(--pro-muted); border-radius: var(--pro-radius); } .fold svg { rotate: 90deg; } :host(:state(shut)) .fold svg { rotate: 0deg; }
    /* In a thin row the buttons leave the lines above and below it free. */ .keys { --tall: var(--pro-small); display: flex; gap: 2u; flex: none; } :host(:is([thin], :state(shut):not([data-pro-kind=group]))) .keys { --tall: 16u; } .keys button { flex: none; width: calc(var(--pro-grip) - 2u); height: var(--tall); --beyond: calc((var(--tall) - var(--pro-grip)) / 2) -1u; display: grid; place-items: center; border-radius: var(--pro-radius); font-size: var(--pro-hint-size); font-weight: 600; color: var(--pro-muted); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); } .keys svg { width: 12u; height: 12u; } .keys button:disabled:not([aria-pressed=true]) { color: var(--pro-off); background: none; } .keys button:not(:disabled, [aria-pressed=true], .is):active { background: var(--pro-sunken); } .keys :is([aria-pressed=true], .is):active, .fold:active { ${down} } @hover { .keys button:not(:disabled, [aria-pressed=true], .is):hover, .fold:hover { color: var(--pro-text); box-shadow: inset 0 0 0 1px var(--pro-text); } /* One that is on keeps its own sign, and gets a frame. */ .keys :is([aria-pressed=true], .is):not(:disabled):hover { box-shadow: inset 0 0 0 1px var(--pro-text), inset 0 0 0 2px currentColor; } }
    .keys :is([aria-pressed=true], .is) { background: var(--pro-text); color: var(--pro-ground); box-shadow: none; } .keys .mute[aria-pressed=true] { background: var(--pro-mute); color: var(--pro-on-mute); } .keys .solo[aria-pressed=true] { background: var(--pro-solo-fill); color: var(--pro-on-solo-fill); } .keys .solo:where([aria-pressed=true]) { box-shadow: inset 0 0 0 1px var(--pro-solo); } .keys .hushed { color: var(--pro-mute); box-shadow: inset 0 0 0 2px var(--pro-mute); } .keys .record[aria-pressed=true] { background: var(--pro-record); color: var(--pro-on-record); } /* An empty ring until it is armed, as in the mixer. */ .keys .record:not([aria-pressed=true]) circle { r: 5.5px; fill: none; stroke-width: 1.25; }
    /* A name being typed has the room of the buttons beside it. */ .lane-head:not(.two, .metered):has(.rename) .keys { display: none; }
    .lane-head.two { flex-wrap: wrap; align-content: center; gap: 2u var(--pro-gap); } .lane-head.two .words { min-width: 40u; min-height: 0; } .lane-head.two .keys { order: 1; flex: 1 0 100%; min-width: 0; }
    .meter { display: none; } .lane-head.metered { flex-wrap: wrap; align-content: center; gap: 3u var(--pro-gap); } .metered .words { min-height: 0; } .metered .meter { display: block; order: 2; flex: 1 0 100%; pointer-events: none; }
    /* A narrow head has no buttons. Under a finger it still says its name. With a mouse, and where a name has no room either, its sign stands there alone. */
    .low .note, .slim :is(.note, .keys, slot), .slim:not(.scant) .kind { display: none; } .slim .name { font-size: var(--pro-label-size); }
    .lane-head.scant { justify-content: center; padding: 0 2u 0 4u; } .scant .name { display: none; } .scant .initials { display: block; text-align: center; font-size: var(--pro-label-size); } .scant .kind:not([hidden]) + .words { position: absolute; inset: 2px; opacity: 1; } .scant .kind:not([hidden]) + .words .initials { display: none; } .scant .fold { margin: 0; }
    /* The edge under the head, as high as the buttons over it and under it leave. Under a finger the lane that is chosen has a grip on it beside the head, where no button is. */
    .size { --tall: var(--pro-grip); position: sticky; z-index: 6; left: 0; grid-area: 1 / 1; align-self: end; height: clamp(4u, calc((100% - var(--tall)) / 2 + 2u), 10u); margin-bottom: -2u; cursor: ns-resize; touch-action: none; display: var(--pro-hands, block); } .size::after { content: ""; position: absolute; left: 0; right: 0; bottom: calc(2u - 1px); height: 2px; } .two + .size { --tall: 44u; } .size.held::after, .size:focus-visible::after { background: var(--pro-accent); }
    .finger .size { left: var(--pro-lane-head); width: var(--pro-grip); height: var(--pro-grip); margin-bottom: calc(var(--pro-grip) / -2); } .finger .size::after { left: 25%; right: 25%; top: calc(50% - 2u); height: 4u; border-radius: 2u; background: var(--pro-text); box-shadow: 0 0 0 1px var(--pro-ground); } :host(:not([selected])) .finger .size, :host(:state(shut):not([data-pro-kind=group])) .size { display: none; } @hover { .size:hover::after { background: var(--pro-edge); } } .size:focus-visible { outline: none; }
    .body { grid-area: 1 / 2; position: relative; min-width: 0; --pro-hands: var(--pro-hold); } .back { position: absolute; top: 0; bottom: 0; pointer-events: none; } :host([tiles]) ::slotted(pro-clip) { border-radius: 0; top: 0; height: 100%; }
    .none { position: sticky; left: calc(var(--pro-lane-head) + 8px); display: block; width: fit-content; align-content: center; height: 100%; color: var(--pro-muted); font-size: var(--pro-label-size); pointer-events: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .fault { --hold: calc(var(--pro-grip) / 2); } .fault b { position: absolute; left: 0; bottom: 100%; padding: 2u 3u; white-space: nowrap; font: var(--pro-hint-size)/1 var(--pro-figures); color: var(--pro-on-warn); background: var(--pro-warn); } .danger b { color: var(--pro-on-danger); background: var(--pro-danger); } .told i { position: absolute; top: 0; bottom: 0; } .said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .cross { position: absolute; z-index: 1; top: calc(2px + var(--row, 0) * (100% - 2px) / var(--rows, 1)); height: calc(var(--row-span, 1) * (100% - 2px) / var(--rows, 1) - 2px); min-width: 3px; background: color-mix(in srgb, var(--pro-ground) 45%, transparent); box-shadow: inset 1px 0 var(--pro-text), inset -1px 0 var(--pro-text); } .cross svg { position: absolute; inset: 0; width: 100%; height: 100%; stroke: var(--pro-over); fill: none; } .cross .end { position: absolute; top: 0; bottom: 0; width: min(var(--pro-end), 30%); cursor: var(--pro-cursor, ew-resize); } .cross .end::before { content: ""; position: absolute; top: 0; bottom: 0; width: var(--pro-end); } .cross .a::before { right: 0; } .cross .b::before { left: 0; } .cross .b { right: 0; }
    .cross .grip { position: absolute; left: 50%; top: 50%; width: var(--pro-grip); height: var(--pro-grip); translate: -50% -50%; cursor: ew-resize; touch-action: none; display: var(--pro-hands, block); } .cross .grip::after { content: ""; position: absolute; inset: calc(50% - 4u); rotate: 45deg; background: var(--pro-over); box-shadow: 0 0 0 1px var(--pro-over-edge); }
  `)];

  build() {
    this.states = this.attachInternals().states ?? new Set();
    this.shadowRoot.innerHTML = `<div class="row"><div class="lane-head"><i class="band" hidden></i><button class="fold" data-part="fold" data-press tabindex="-1" hidden>${icon('chevron')}</button><span class="kind" hidden></span><div class="words" role="button" tabindex="-1"><span class="initials" aria-hidden="true"></span><span class="name"></span><span class="note" hidden></span></div><div class="keys" hidden></div><slot name="tools"></slot><slot name="meter" class="meter"></slot></div><i class="size" data-part="height" data-grip="size" role="separator" aria-orientation="horizontal" aria-label="Height" tabindex="-1"></i><div class="body"><div class="back" hidden></div><div class="told"></div><slot></slot><span class="none" hidden></span><div class="over"></div><div class="heads" aria-hidden="true"></div><ul class="said" hidden></ul></div></div><slot name="under"></slot><div class="kids"></div>`;
    const head = this.$('.lane-head'), keys = this.$('.keys'), size = this.$('.size'), tl = () => this.closest('pro-timeline');
    keys.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b?.disabled) return; if (b?.dataset.k) this.flip(KEYS[b.dataset.k][0], e.altKey); else if (b) this.lists(b); });
    this.$('.fold').addEventListener('click', () => this.toFold());
    // The head: a press chooses the lane, a drag puts it in another place.
    let before;
    const free = () => { inState(this, 'carried', false); tl()?.between(null); before = undefined; };
    drag(head, {
      swipe: 'both',
      start: (g) => (g.path.some((n) => n.dataset?.press !== undefined || n.slot === 'tools' || n.parentElement === keys) ? false : undefined),
      taken: () => { if (!tl()?.readonly) inState(this, 'carried', true); },
      move: (g) => {
        if (tl()?.readonly) return;
        inState(this, 'carried', true); tl()?.take();
        before = tl()?.between(g.y, this);
      },
      end: () => { const to = before; free(); if (to !== undefined) tl()?.order(this, to); tl()?.leave(); },
      cancel: () => { free(); tl()?.leave(); },
      click: (g) => { free(); if (!g.held) tl()?.pickLane(this, g.event); },
      option: () => false,
      double: (g) => { if (g.free || g.fine) return; /* Taken in and out again, and no double-click. */ if (!g.path.includes(this.$('.name'))) this.toFold(); else if (!tl()?.readonly) this.rename(); },
    });
    // Its lower edge makes it taller or lower.
    let tall = 0, was = null;
    const loose = () => { size.classList.remove('held'); this.leave(); };
    drag(size, {
      start: () => { was = this.height; tall = this.high; size.classList.add('held'); },
      move: (g) => { const by = g.fine ? 1 : 4; this.take(); this.restore({ height: clamp(Math.round((tall + g.dy * 48 / this.unit) / by) * by, 24, 400) }); },
      end: () => { this.sized(was); loose(); }, cancel: () => { if (this.height !== was) this.restore({ height: was }); loose(); }, click: loose, double: () => this.sizes(null),
    });
    for (const el of [head, size]) el.addEventListener('keydown', (e) => this.byKey(e, tl()));
  }
  get T() { return this.closest('pro-timeline')?.T; }
  get clips() { return [...this.children].filter((c) => c.localName === 'pro-clip'); }
  get marks() { return [...this.children].filter((c) => c.localName === 'pro-mark'); }
  get kids() { return [...this.children].filter((c) => c.localName === 'pro-lane'); }
  // Its height where a lane is 48, and how many pixels such a lane has.
  // The row alone, without what hangs under it. Asked of the lane itself where that is
  // the same, since then a lane that is out of sight stays unlaid.
  get plain() { return !this.isGroup && !this.$('slot[name=under]').assignedElements().length; }
  get box() { return (this.plain ? this : this.$('.row')).getBoundingClientRect(); }
  get unit() { return this.$('.row').offsetHeight * 48 / this.high || 48; }
  // `kind="group"` holds lanes of its own. Folded, a lane is one thin row, and a group shows its lanes as lines on its own.
  get isGroup() { return this.kind === 'group'; }
  get slim() { return !this.open && !this.isGroup; }
  get high() { return this.slim ? 20 : this.height ?? (this.thin ? 20 : this.isGroup ? 28 : 48); }
  sized(height) { this.tells({ height }); }
  sizes(height) { const was = this.height; this.restore({ height }); this.sized(was); }
  toFold() { this.open = !this.open; this.emit('fold', { open: this.open, value: this.id, lane: this }); }
  flip(prop, alone = false) { this.restore({ [prop]: !this[prop] }); this.tells({ [prop]: !this[prop] }, alone && { alone }); }
  get handled() { return this.height; }
  rename() { rename(this, this.$('.words'), { value: this.label }); }
  focus() { this.$('.words').focus(softly); }

  // On the head: ↑ ↓ go to the next lane, ← → along its buttons, ⌥↑ ⌥↓ move the lane.
  byKey(e, tl) {
    const at = e.composedPath()[0], all = [this.$('.words'), this.$('.fold'), ...this.$('.keys').children, this.$('.size')].filter((b) => b.offsetWidth && !b.disabled), i = all.indexOf(at), down = { ArrowDown: 1, ArrowUp: -1 }[e.key], along = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (i < 0 || e.metaKey || e.ctrlKey) return;
    if (at === this.$('.size') && down) { const from = this.height; this.restore({ height: clamp(this.high + down * (e.shiftKey ? 1 : 4), 24, 400) }); this.run(from, (f) => this.sized(f)); } // Down makes it taller, as the edge goes.
    else if (at === this.$('.size') && /^(Delete|Backspace)$/.test(e.key)) this.sizes(null);
    else if (down && e.altKey) { if (!tl?.readonly) tl?.shiftLane(this, down); }
    else if (down) tl?.nextLane(this, down)?.focus();
    else if (along) all[clamp(i + along, 0, all.length - 1)].focus();
    else if (e.key === 'F2') { if (!tl?.readonly) this.rename(); }
    else if (this.controls.includes('mute') && commandOf(e, tl) === 'mute') this.flip('muted');
    else if (isPress(e) && at === this.$('.words') && tl?.tool !== 'paint') tl?.pickLane(this, e);
    else return;
    e.preventDefault(); e.stopPropagation();
  }

  // The colour of what is on it, and playheads of its own over its row alone.
  get hue() { return this.color || this.parentElement?.closest('pro-lane')?.hue || null; }
  get heads() { return this._heads ?? []; }
  set heads(v) { this._heads = v; if (this._built) placeHeads(this.$('.heads'), v ?? [], (t) => `calc(${t} / var(--span, 60) * 100%)`); }

  // What is said about it over time: `bands` is behind the clips, `faults` on the foot.
  get bands() { return this._bands ?? []; }
  set bands(v) { this._bands = v; this._look = ''; this.touch(); }
  get faults() { return this._faults ?? []; }
  set faults(v) { this._faults = v; this.touch(); }

  draw() {
    const words = this.controls.split(/\s+/).filter((k) => KEYS[k]), s = this.style, name = this.$('.words');
    mirror(this, 'kind'); inState(this, 'unseen', !this.shown);
    if (this.isGroup && !this.$('.kids slot')) this.$('.kids').append(this.$('.body slot:not([name])'));
    this.$('.name').textContent = this.label; this._head = ''; this.$('.note').textContent = this.note; this.$('.note').hidden = !this.note;
    this.$('.initials').textContent = this.label.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
    this.$('.kind').innerHTML = this.icon ? icon(this.icon) : ''; this.$('.kind').hidden = !this.icon;
    this.$('.band').hidden = !this.color;
    if (this.color) { s.setProperty('--lane-colour', tint(this.color)); s.setProperty('--lane-ink', inkFor(this.color)); } else { s.removeProperty('--lane-colour'); s.removeProperty('--lane-ink'); }
    if (this.slim) s.setProperty('--lane', 'var(--pro-small)'); else if (this.height) s.setProperty('--lane', `calc(${this.height} * var(--pro-lane) / 48)`); else s.removeProperty('--lane');
    const fold = this.$('.fold'); inState(this, 'shut', !this.open); fold.hidden = !this.isGroup && this.open && !/\bfold\b/.test(this.controls); fold.setAttribute('aria-expanded', this.open); fold.setAttribute('aria-label', this.open ? `Fold ${this.label}` : `Open ${this.label}`);
    const keys = this.$('.keys'); keys.hidden = !words.length;
    if (keys.dataset.of !== this.controls) { keys.dataset.of = this.controls; keys.innerHTML = !words.length ? '' : words.map((k) => `<button data-k="${k}" data-part="${k === 'eye' ? 'hide' : k}" class="${KEYS[k][3]}" tabindex="-1">${KEYS[k][1].length > 1 ? icon(KEYS[k][1]) : KEYS[k][1]}</button>`).join('') + `<button class="more" tabindex="-1" title="More" aria-haspopup="menu" hidden>${icon('more')}</button>`; }
    // How a person listens and looks is theirs in a timeline that is only read too. What records or locks a lane is not.
    for (const b of keys.querySelectorAll('[data-k]')) { const [prop, , label] = KEYS[b.dataset.k]; const eye = b.dataset.k === 'eye'; b.disabled = Boolean(this.closest('pro-timeline')?.readonly) && /^(record|lock)$/.test(b.dataset.k); b.setAttribute('aria-pressed', eye ? !this.shown : this[prop]); b.setAttribute('aria-label', `${label}, ${this.label}`); const hushed = prop === 'muted' && this.silent && !this.muted; b.classList.toggle('hushed', hushed); b.title = `${hushed ? 'Silent, another lane is solo. ' : ''}${label}`; if (eye) b.innerHTML = icon(this.shown ? 'eye' : 'hidden'); }
    this.setAttribute('role', 'group'); this.setAttribute('aria-label', named(this));
    saysChosen(this, this.selected, name); name.setAttribute('aria-label', [this.label, this.note, this.muted && 'muted', this.solo && 'solo', this.silent && 'silent, another lane is solo', this.armed && 'records', !this.shown && 'hidden', this.locked && 'locked', this.link && 'linked'].filter(Boolean).join(', '));
    this.$('.size').setAttribute('aria-valuenow', this.high);
    const up = this.parentElement?.closest('pro-lane');
    inState(this, 'in', up);
    for (const k of this.kids) inState(k, 'folded', !this.open);
    if (up && !up.open) inState(this, 'folded', true);
    this.foot(); this.heads = this._heads;
    this._look = '';
    this.closest('pro-timeline')?.stir();
  }
  foot() {
    const list = this.$('.said'), T = this.T, words = this.bands.filter((b) => b.text), part = (t) => `calc(${t} / var(--span, 60) * 100%)`;
    for (const f of this.shadowRoot.querySelectorAll('.fault')) f.remove();
    // A screen reader and the keys have them in the strip, and as a list here.
    this._marks = [...this.faults].sort((a, b) => a.start - b.start).map((f) => { const el = faultOf(this, f); el.setAttribute('aria-hidden', true); if (f.amount) el.append(Object.assign(document.createElement('b'), { textContent: f.amount, hidden: true })); this.$('.body').append(el); return el; });
    this._room = '';
    this.$('.told').replaceChildren(...words.map((b) => { const el = document.createElement('i'); el.dataset.proTip = `${b.text}|${el.dataset.proInfo = T?.spoken(b.start, b.end) ?? ''}`; el.style.cssText = `left:${part(b.start)};width:${part(b.end - b.start)}`; return el; }));
    const lines = [...this.faults.map((f) => `${f.text}, ${said(f, T)}`), ...words.map((b) => `${b.text}, ${T?.spoken(b.start, b.end) ?? ''}`)];
    list.hidden = !lines.length; list.replaceChildren(...lines.map((textContent) => Object.assign(document.createElement('li'), { textContent })));
  }
  // The amount of a fault stands at its start, whole, where the next one leaves it room.
  amounts({ zoom, small, u }, h) {
    const key = `${zoom}/${h}/${small}`; if (key === this._room) return; this._room = key;
    this._marks?.forEach((el, i) => { const f = el.fault, next = this._marks[i + 1]?.fault.start ?? Infinity; if (f.amount) el.firstChild.hidden = h < 32 * u || (next - f.start) * zoom < wideNumber(f.amount, small) + 8 * u; });
  }
  // Neighbours with the same `link` have one bracket over their heads, and between two
  // kinds of lane the line is a stronger one.
  tied() {
    const near = (way) => { let l = this[way]; while (l && l.localName !== 'pro-lane') l = l[way]; return l; }, up = near('previousElementSibling'), down = near('nextElementSibling'), on = (l) => Boolean(this.link && l && l.link === this.link), a = on(up), b = on(down);
    for (const [name, is] of [['tied', a || b], ['first', b && !a], ['final', a && !b], ['turn', up && up.kind && this.kind && up.kind !== this.kind && !up.isGroup && !this.isGroup]]) inState(this, name, is);
    const tie = this.$('.tie'); if ((a || b) && !tie) this.shadowRoot.append(Object.assign(document.createElement('div'), { className: 'tie', innerHTML: '<i></i>' })); else if (!a && !b) tie?.remove();
  }

  // Once after anything on it changed: rows, overlaps, and whether it is empty.
  settle() {
    const clips = this.clips, body = this.$('.body');
    let rows = Math.max(1, Number(this.rows) || 1);
    if (this.rows === 'auto') {
      const ends = [];
      // The first place with as many free rows above one another as the clip is high.
      for (const c of [...clips].sort((a, b) => a.start - b.start || b.end - a.end)) { let r = 0; const taken = () => { for (let k = r + c.rowSpan - 1; k >= r; k -= 1) if (ends[k] > c.start + 1e-6) return k + 1; return 0; }; for (let to = taken(); to; to = taken()) r = to; for (let k = 0; k < r + c.rowSpan; k += 1) ends[k] = k < r ? ends[k] ?? 0 : c.end; c._row = r; c.style.setProperty('--row', r); }
      rows = Math.max(1, ends.length);
    }
    this.many = rows; body.style.setProperty('--rows', rows);
    this.$('.none').hidden = !this.empty || clips.length > 0 || this.marks.length > 0; this.$('.none').textContent = this.empty;
    this.crossed(clips); this.tied();
    const meter = Boolean(this.querySelector(':scope > [slot=meter]')); if (meter !== this._meter) { this._meter = meter; this._head = ''; }
  }
  // Where two clips lie over each other on one row, one goes over into the other.
  crossed(clips) {
    const over = this.$('.over'), all = [], row = (c) => c._row ?? c.row, by = [...clips].sort((a, b) => a.start - b.start);
    if (!this.tiles && this.rows !== 'auto') for (let i = 1; i < by.length; i += 1) for (let j = i - 1; j >= Math.max(0, i - 3); j -= 1) if (row(by[i]) === row(by[j]) && by[i].rowSpan === by[j].rowSpan && by[j].end > by[i].start + 1e-6 && by[j].end < by[i].end - 1e-6 && by[j].start < by[i].start - 1e-6 && !by[i].held && !by[j].held) all.push([by[j], by[i]]);
    const [lead, tail] = [1, 0].map((i) => new Map(all.map((two) => [two[i], (two[0].end - two[1].start) / two[i].length]))), dull = this.muted || this.silent || !this.shown, { hue } = this;
    for (const c of clips) c.told?.(dull, hue, lead.get(c), tail.get(c));
    while (over.children.length > all.length) over.lastChild.remove();
    all.forEach(([a, b], i) => {
      let el = over.children[i];
      if (!el) { el = Object.assign(document.createElement('div'), { className: 'cross' }); el.dataset.trim = 'cross'; el.innerHTML = '<svg viewBox="0 0 20 20" preserveAspectRatio="none"><path d="M0 0C8 0 15 6 20 20M0 20C5 6 12 0 20 0" vector-effect="non-scaling-stroke"/></svg><i class="end a" data-trim="start"></i><i class="end b" data-trim="end"></i><i class="grip" role="slider" tabindex="-1" data-trim="cross" aria-label="Crossfade"></i>'; over.append(el); }
      el.a = a; el.b = b; el.style.cssText = `--row:${row(a)};--row-span:${a.rowSpan};left:calc(${b.start} / var(--span, 60) * 100%);width:calc(${a.end - b.start} / var(--span, 60) * 100%)`;
      const g = el.querySelector('.grip'), T = this.T; g.setAttribute('aria-valuenow', a.end - b.start); g.setAttribute('aria-valuetext', `${T?.long(a.end - b.start, b.start)}, ${a.label} to ${b.label}`);
    });
  }

  // The buttons go under the name where they would cut it, and a level under both where the
  // lane is high enough. A button is never narrower than a hand needs: those that have no
  // room are in a menu behind the last one. A name that is still too long is cut last.
  headed(v, h, head, n) {
    const key = [v.head, h, v.font, n, this.label, this.icon].join('/');
    if (key === this._head) return;
    this._head = key;
    const { u, grip } = v, words = this.$('.name'), box = this.$('.keys'), slim = v.head < 72 * u;
    this.$('.row').classList.toggle('finger', byHand(v));
    words.textContent = this.label; head.classList.toggle('slim', slim); head.classList.toggle('scant', slim && (!byHand(v) || v.head < 56 * u)); head.classList.remove('two', 'metered'); box.hidden = true;
    const room = words.parentNode.offsetWidth - 4 * u, wants = words.scrollWidth, two = Boolean(n && !slim && h >= 40 * u && n * grip + wants > room);
    box.hidden = !n; head.classList.toggle('two', two); head.classList.toggle('low', h < (two ? 60 * u : v.lines + 5 * u)); // A name and its note, and a little around them.
    if (n && !slim) {
      const fits = Math.max(1, Math.floor((two ? box.offsetWidth + 2 * u : room - Math.min(wants, 30 * u)) / grip)), all = [...box.children], more = all.pop(), seen = n > fits ? fits - 1 : n;
      all.forEach((b, i) => { b.hidden = i >= seen; }); more.hidden = seen === n;
      const on = all.slice(seen).filter((b) => b.ariaPressed === 'true').map((b) => b.title); more.classList.toggle('is', on.length > 0); more.setAttribute('aria-label', [`More of ${this.label}`, ...on.map((x) => `${x} is on`)].join(', '));
    }
    head.classList.toggle('metered', Boolean(this._meter) && v.head >= 72 * v.u && h >= (head.classList.contains('two') ? 60 : 44) * v.u);
    middleCut(words, this.label);
  }

  // The menu of what has no room. It stands in a box of its own, since `open` of a lane is that it is not folded.
  lists(at) {
    const all = [...this.$('.keys').querySelectorAll('[data-k][hidden]')];
    this._menu ??= menuOf(this.shadowRoot.appendChild(document.createElement('div')), 'More');
    this._menu(at, all.map((b) => ({ text: b.title, on: b.ariaPressed === 'true', off: b.disabled })), (i) => this.flip(KEYS[all[i].dataset.k][0]));
  }

  // Called by the timeline as the view changes; `h` is what it measured.
  paint(v, h) {
    this.headed(v, h, this.$('.lane-head'), this.$('.keys').querySelectorAll('[data-k]').length);
    if (this.kind === 'marks' || this.marks.length) crowded(this.marks, { ...v, over: this.kind !== 'marks' });
    if (this._marks?.length) this.amounts(v, h);
    if (this.empty) this.$('.none').style.maxWidth = `${v.wide - 16}px`; // Cut with a sign and not by the edge of the view.
    const back = this.$('.back'), bars = this.isGroup && !this.open;
    back.hidden = !bars && !this._bands?.length;
    if (back.hidden) return;
    const step = v.wide / 2, a = Math.floor(v.from * v.zoom / step) * step, veils = veilsOver(v.veils, this, 0, v.span)?.filter(([, , range]) => !range) ?? [], key = `${a}/${v.zoom}/${v.span}/${h}/${veils}`;
    if (key === this._look) return;
    this._look = key; this._at = { ...v, x: a, veils };
    this.pic ??= (() => { const p = canvas(this, { draw: (ctx, on) => this.sketch(ctx, on) }); back.append(p.el); return p; })();
    const w = Math.max(1, Math.min(3 * step, v.span * v.zoom - a)); back.style.left = `${a}px`; back.style.width = `${w}px`;
    this.pic.drawn(w, h - 1);
  }
  // A name with as many of its letters as have room, or none where that would be no name.
  short(name, room) {
    const long = (s) => wide(s, this._at.small); if (long(name) <= room) return name; if (room < 30 * this._at.u) return '';
    let s = cutName(name, room, long), n = name.length; while (long(s) > room && n > 1) s = `${name.slice(0, n -= 1).trimEnd()}…`; return s;
  }
  sketch(ctx, { w, h, colour }) {
    const { x: x0, zoom, span, veils } = this._at, x = (t) => t * zoom - x0, dims = () => { ctx.fillStyle = colour('ground'); ctx.globalAlpha = VEIL; for (const [from, to] of veils) ctx.fillRect(x(from * span), 0, (to - from) * span * zoom, h); ctx.globalAlpha = 1; };
    if (this.isGroup && !this.open) {
      const lanes = this.kids, row = Math.min(h / Math.max(1, lanes.length), 6 * this._at.u);
      lanes.forEach((l, i) => { for (const c of l.clips) { if (x(c.end) < 0 || x(c.start) > w) continue; ctx.fillStyle = colour(tint(c.color || l.color || this.color || 1)); ctx.globalAlpha = l.muted || l.silent || c.muted ? 0.45 : 1; ctx.fillRect(x(c.start), (h - row * lanes.length) / 2 + i * row + 1, Math.max(2, x(c.end) - x(c.start) - 1), Math.max(1, row - 2)); } });
      dims(); return;
    }
    // How sure a thing is has a shape: full, hatched, or, where nobody looked yet, dotted. What it
    // is called comes last, over a veil and over the next one.
    const labels = [];
    for (const b of this.bands) {
      const a = Math.max(-8, x(b.start)), z = Math.min(w + 8, x(b.end)), top = b.value === undefined ? 0 : (1 - clamp(b.value, 0, 1)) * h;
      if (z <= a) continue;
      ctx.save(); ctx.fillStyle = ctx.strokeStyle = colour(b.color ? tint(b.color) : b.off ? 'muted' : 'note'); ctx.globalAlpha = b.color ? 1 : 0.9; ctx.lineWidth = 1;
      if (b.sure === null) { for (let k = Math.ceil((a + x0) / 6) * 6 - x0; k < z; k += 6) ctx.fillRect(k, h / 2, 1.5, 1.5); ctx.restore(); continue; }
      // What is off is an outline and no more. The others begin with a line, so that two that follow each other are two.
      if (b.off) { ctx.setLineDash([4, 3]); ctx.strokeRect(Math.round(a) + 0.5, top + 0.5, Math.round(z - a) - 1, h - top - 1); } else { ctx.fillRect(a, top, z - a, 1); if (a > -8) ctx.fillRect(Math.round(a), top, 1, h - top); }
      if (!b.off && b.sure === false) { ctx.beginPath(); ctx.rect(a, top, z - a, h - top); ctx.clip(); ctx.globalAlpha = 0.5; ctx.beginPath(); for (let k = Math.floor((a + x0 - h) / 6) * 6 - x0; k < z; k += 6) { ctx.moveTo(k, h); ctx.lineTo(k + h, 0); } ctx.stroke(); } else if (!b.off) { ctx.globalAlpha = b.color ? 0.45 : 0.22; ctx.fillRect(a, top, z - a, h - top); }
      ctx.restore();
      const from = Math.max(4, a + 4), name = b.label && h > 24 && this.short(b.label, z - from - 4); if (name) labels.push([b, name, from, Math.min(h - 4, top + 12)]);
    }
    dims();
    for (const [b, ...name] of labels) { ctx.fillStyle = colour(b.off && !b.color ? 'muted' : 'text'); ctx.font = this._at.small; ctx.fillText(...name); }
  }
}

ProLane.define('pro-lane');
