// What is made is adjusted on the picture itself: a stage, the boxes on it, the
// way a box goes over it, and a curve. Places are percent of the picture, so a
// preview of any size and at any zoom shows the same thing.
import { deepActive } from '../core/float.js';
import { ProElement, sheet, esc, named, setHtml, wordsOf, watch, unwatch, describe } from '../core/element.js';
import { drag, dragging, pinch, MAC } from '../core/gesture.js';
import { canvas } from '../core/canvas.js';
import { waits } from '../core/sized.js';
import { onFrame, calm } from '../core/clock.js';
import { dropZone } from '../core/drop.js';
import { icon } from '../core/icons.js';
import { byTab, commandOf, typing } from '../core/keys.js';
import { heirs } from '../core/roving.js';
import { tell, cutName } from '../core/text.js';
import { byId } from '../core/tree.js';
import { tint } from '../core/tint.js';
import { clamp, bent, minus } from '../core/value.js';
import { softly } from '../core/press.js';
import { readout } from '../core/readout.js';
import './press.js';
import { signOf } from './lines.js';
import { units } from './helpers.js';
import { stateWord } from './state.js';

const NEAR = 6; // Pixels within which a line takes what is moved.
const LEAST = 10, MOST = 800; // Percent of zoom.
const HALF = 9; // Pixels a handle that is held reaches up from the hand.
const TWICE = 400; // Milliseconds between the two presses of a double click.
const SIDES = { x: ['x', 'w'], y: ['y', 'h'] };
const say = (deg) => `${minus(deg)}°`;
const places = (v, n = 1) => Number(v.toFixed(n)) || 0;
const angle = (deg) => ((deg + 180) % 360 + 360) % 360 - 180;
const turned = (x, y, deg) => { const a = deg * Math.PI / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
// Where a box of some size stands that is `far` from a place, with its middle on the line that comes there from another one.
const beyond = ([x, y], from, far) => (w, h) => {
  const dx = x - from[0], dy = y - from[1], long = Math.hypot(dx, dy), [ux, uy] = long ? [dx / long, dy / long] : [0, -1], [a, b] = [Math.abs(ux), Math.abs(uy)], [p, q] = [w / 2, h / 2], up = (far + q) / b, side = (far + p) / a, k = a * p + b * q;
  const t = a * up <= p ? up : b * side <= q ? side : k + Math.sqrt(k * k - p * p - q * q + far * far);
  return [x + ux * t - p, y + uy * t - q];
};
const isTyping = (e) => typing(e.composedPath()[0]);

// A box in pixels of the picture as it is shown. It turns about its pivot. `u` and
// `v` are a point of it, from 0 to 1 across and down.
const spot = (b, W, H) => ({ x: b.x / 100 * W, y: b.y / 100 * H, w: b.w / 100 * W, h: b.h / 100 * H, turn: b.turn, px: b.pivotX / 100, py: b.pivotY / 100 });
const pointOf = (b, u, v) => { const [x, y] = turned((u - b.px) * b.w, (v - b.py) * b.h, b.turn); return [b.x + b.px * b.w + x, b.y + b.py * b.h + y]; };
// The same box, put so that this point of it stands there.
const putAt = (b, u, v, [x, y]) => { const [dx, dy] = turned((u - b.px) * b.w, (v - b.py) * b.h, b.turn); return { ...b, x: x - dx - b.px * b.w, y: y - dy - b.py * b.h }; };
const within = (b, x, y) => { const [cx, cy] = pointOf(b, 0.5, 0.5), [dx, dy] = turned(x - cx, y - cy, -b.turn); return Math.abs(dx) <= b.w / 2 && Math.abs(dy) <= b.h / 2; };
// How far a place is from the stretch between two others.
const beside = ([ax, ay], [bx, by], x, y) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(ax + dx * t - x, ay + dy * t - y); };
const round = (b) => { const all = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => pointOf(b, u, v)), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
const union = (all) => { const x = Math.min(...all.map((r) => r.x)), y = Math.min(...all.map((r) => r.y)); return { x, y, w: Math.max(...all.map((r) => r.x + r.w)) - x, h: Math.max(...all.map((r) => r.y + r.h)) - y }; };

// Eight handles, the one that turns, and where each of them is.
const GRIPS = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 };
const CURSORS = ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'];
const cursorOf = (grip, turn = 0) => CURSORS[((Math.round((GRIPS[grip] + turn) / 45) % 4) + 4) % 4];
const gripCss = `
  b { position: absolute; width: var(--pro-grip); height: var(--pro-grip); translate: -50% -50%; pointer-events: auto; } b::after { content: ""; position: absolute; inset: calc(50% - 5u); background: var(--pro-over); border: 1px solid var(--pro-over-edge); box-shadow: 0 0 0 1px var(--pro-accent); }
  .nw { left: 0; top: 0; } .se { left: 100%; top: 100%; } .ne { left: 100%; top: 0; } .sw { left: 0; top: 100%; }
  /* What turns it is a disc with a turning arrow. Where the box is at the top of the picture it is lower, or the edge of the stage would cut it, and the handle of that side gives way to it. --over, which the stage says, is how far the box is from the top, less than nothing where its edge is out of sight. It is first in the markup, so its stem runs under that handle. */
  .turn, .n { --down: max(0px, var(--pro-grip) - 19u - var(--over, 0px)); } .n { clip-path: inset(max(0px, 9u + var(--down) - var(--pro-grip) / 2) 0 0); }
  .turn { left: 50%; top: calc(var(--down, 0px) - var(--pro-grip)); cursor: grab; } .turn::after { inset: calc(50% - 8u); border-radius: 50%; } .turn::before { content: ""; position: absolute; pointer-events: none; left: calc(50% - .5px); top: calc(50% + 8u); height: calc(var(--pro-grip) - 8u - var(--down, 0px)); border-left: 1px solid var(--pro-accent); }
  .turn .icon { position: absolute; z-index: 1; left: calc(50% - 6u); top: calc(50% - 6u); width: 12u; height: 12u; color: var(--pro-over-edge); }
  /* While something is held only what is in the hand is drawn, and filled. The pivot is where it turns, and stays. */
  [data-hand] > b:not(.held, .pivot) { visibility: hidden; } b.held { width: var(--pro-grip); height: var(--pro-grip); overflow: visible; z-index: 1; } b.held:not(.pivot)::after { inset: calc(50% - 7u); --by: light-dark(var(--pro-over), var(--pro-over-edge)); background: var(--pro-accent); border-color: var(--by); box-shadow: 0 0 0 1px var(--by); } b.turn.held::after { inset: calc(50% - 9u); } .turn.held .icon { color: var(--pro-on-accent); }
`;
const gripsHtml = (...all) => all.map((k) => `<b class="${k}" data-grip="${k}">${k === 'turn' ? icon('turn') : ''}</b>`).join('');
const nameOf = (box) => box.label || (box.mark ? box.mark[0].toUpperCase() + box.mark.slice(1) : 'Box');
// What is in the hand: the grip of that name on a box, or on the frame round several. `move` is all of it, and has none.
function holds(stage, who, how) { if (stage._hand) return; const on = stage._hand = who.$(who === stage ? '.many' : '.grips'); on.dataset.hand = how; on.querySelector(`:scope > .${how}`)?.classList.add('held'); }
function lets(stage) { readout.hide(); const on = stage._hand; if (!on) return; stage._hand = null; delete on.dataset.hand; on.querySelector('.held')?.classList.remove('held'); }
// Words that stand on a picture.
const onPicture = 'padding: 0 4u; font-size: var(--pro-hint-size); line-height: 1.5; color: var(--pro-over); background: color-mix(in srgb, var(--pro-over-edge) 67%, transparent); border-radius: 2px; white-space: nowrap; pointer-events: none;';

export class ProStage extends ProElement {
  static props = { aspect: '16/9', size: '', snap: true, label: 'Preview', zoom: 0, panX: 0, panY: 0, zooms: false, rulers: false, guides: '', lockGuides: false, safe: '', thirds: false, centre: false, grid: 0, ground: 'scheme', empty: '', busy: false, rest: 0, accepts: '', for: '', tool: '', once: false };
  static says = 'The picture, with everything on it that can be moved.';
  static help = {
    mouse: [['Click', 'Chooses. Again in the same place, the one below'], ['⇧ click', 'Chooses one more'], ['Drag', 'Moves it. In an empty place, a box round several'], ['⌥ drag', 'Moves a copy'], ['⌘ wheel', 'Zooms about the pointer'], ['Space and drag', 'Goes about'], ['Double-click an empty place', 'Fits, and back'], ['Drag out of a ruler', 'Lays a guide', (el) => el.rulers]],
    finger: [['Tap', 'Chooses'], ['Drag what is chosen', 'Moves it'], ['Hold, then drag', 'Moves any, or draws a box round several'], ['Two fingers on a box', 'Move, size and turn it'], ['Two fingers beside it', 'Zoom, and go along']],
  };
  static css = sheet(`
    :host { display: block; position: relative; padding: var(--pro-stage-space, 28u); min-height: 0; min-width: 0; overflow: hidden; background: var(--pro-ground); container-type: size; touch-action: pan-x pan-y; --rule: 0px; }
    :host([rulers]) { --rule: 16u; padding-left: calc(var(--pro-stage-space, 28u) + var(--rule)); padding-top: calc(var(--pro-stage-space, 28u) + var(--rule)); }
    :host([ground=black]) { background: var(--pro-stage); } :host([ground=grey]) { background: color-mix(in srgb, var(--pro-over) 46%, var(--pro-over-edge)); }
    .view { position: absolute; inset: 0; overflow: hidden; } .view.draws, .g, .rule, .many b { touch-action: none; } .view:focus-visible { outline-offset: -2px; }
    .frame { position: absolute; left: calc(50% + var(--rule) / 2); top: calc(50% + var(--rule) / 2); translate: calc(-50% - var(--pan-x) * 1%) calc(-50% - var(--pan-y) * 1%); aspect-ratio: var(--ratio); width: min(100cqw, 100cqh * var(--ratio)); background: var(--pro-over-edge); box-shadow: 0 0 0 1px var(--pro-line); container-type: size; }
    .frame.busy > slot { opacity: .7; } .frame.busy ::slotted(*) { opacity: .7; }
    .over { position: absolute; inset: 0; pointer-events: none; } .over:empty { display: none; } .help { z-index: 2; overflow: hidden; } .guides { z-index: 3; } .top { z-index: 9; }
    .help i { position: absolute; background: var(--pro-over); box-shadow: 1px 1px 0 var(--pro-over-edge); opacity: .6; } .help .v { top: 0; bottom: 0; width: 1px; } .help .h { left: 0; right: 0; height: 1px; }
    .help .grid i { opacity: .3; } .help div.shape { position: absolute; outline: 1px solid var(--pro-over); outline-offset: -1px; box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--pro-over-edge) 60%, transparent); } .help .shape.dims { box-shadow: 0 0 0 9999px var(--pro-scrim); } /* Its name is a part of the line and no label of a box, so it has no ground. Where the picture is small there is no room for it. */ .shape span { position: absolute; right: calc(4u + var(--in-x, 0%)); top: calc(2u + var(--in-y, 0%)); font-size: var(--pro-hint-size); line-height: 1.5; color: var(--pro-over); text-shadow: 0 0 1px var(--pro-over-edge), 0 0 2px var(--pro-over-edge), 0 0 3px var(--pro-over-edge); } .shape:nth-child(even) span { top: auto; bottom: calc(2u + var(--in-y, 0%)); } @container (max-width: 320px) { .shape span { display: none; } }
    .g { position: absolute; pointer-events: auto; } .g::after, .snap { content: ""; position: absolute; background: var(--pro-over-guide); outline: 1px solid color-mix(in srgb, var(--pro-over-edge) 45%, transparent); }
    .g.x { top: -100cqh; bottom: -100cqh; width: calc(2 * var(--pro-reach)); margin-left: calc(-1 * var(--pro-reach)); cursor: ew-resize; } .g.x::after { left: calc(50% - .5px); top: 0; bottom: 0; width: 1px; } .g.y { left: -100cqw; right: -100cqw; height: calc(2 * var(--pro-reach)); margin-top: calc(-1 * var(--pro-reach)); cursor: ns-resize; } .g.y::after { top: calc(50% - .5px); left: 0; right: 0; height: 1px; }
    .g:focus-visible { outline: none; } .g:focus-visible.x::after { width: 3px; } .g:focus-visible.y::after { height: 3px; } :host([lock-guides]) .g { pointer-events: none; }
    .snap.x { top: 0; bottom: 0; width: 1px; } .snap.y { left: 0; right: 0; height: 1px; }
    .gap { position: absolute; border: 0 solid var(--pro-over-guide); } .gap.x { height: 7px; margin-top: -3px; border-width: 0 1px; background: linear-gradient(var(--pro-over-guide), var(--pro-over-guide)) 0 3px / 100% 1px no-repeat; } .gap.y { width: 7px; margin-left: -3px; border-width: 1px 0; background: linear-gradient(var(--pro-over-guide), var(--pro-over-guide)) 3px 0 / 1px 100% no-repeat; }
    .gap span { position: absolute; left: 50%; top: 50%; ${onPicture} } .gap.x span { translate: -50% 5px; } .gap.y span { translate: 6px -50%; }
    .many { position: absolute; outline: 1px solid var(--pro-accent); box-shadow: 0 0 0 2px light-dark(var(--pro-over), var(--pro-over-edge)); } ${gripCss} b:is(.nw, .ne, .sw, .se) { cursor: nwse-resize; } b:is(.ne, .sw) { cursor: nesw-resize; }
    .copy { position: absolute; outline: 1px dashed var(--pro-over); box-shadow: 0 0 0 2px color-mix(in srgb, var(--pro-over-edge) 50%, transparent); background: color-mix(in srgb, var(--pro-over) 25%, transparent); }
    .ink { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; } .cut { position: absolute; outline: 1px solid var(--pro-over); box-shadow: 0 0 0 9999px color-mix(in srgb, var(--pro-over-edge) 60%, transparent); }
    .words { position: absolute; min-width: 2px; padding: 0 2px; outline: 1px dashed var(--pro-over); box-shadow: 0 0 0 2px color-mix(in srgb, var(--pro-over-edge) 50%, transparent); color: var(--pro-over); font-size: 5cqh; line-height: 1.2; white-space: pre; pointer-events: auto; cursor: text; -webkit-user-select: text; user-select: text; z-index: 10; }
    .sweep { position: absolute; border: 1px solid var(--pro-accent); background: var(--pro-accent-soft); pointer-events: none; z-index: 10; }
    .badges { position: absolute; pointer-events: none; z-index: 8; } .badges slot { position: absolute; display: flex; gap: 4u; align-items: center; max-width: calc(100% - 16u); } .badges ::slotted(*) { pointer-events: auto; } [name=tl], [name=tr] { top: 8u; } [name=bl], [name=br] { bottom: 8u; } [name=tl], [name=bl] { left: 8u; } [name=tr], [name=br] { right: 8u; }
    .resting .badges { display: none; } .told { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; padding: 16u; color: var(--pro-over); pointer-events: none; z-index: 7; } /* As wide as the picture is when it fits, so the words are in it, and in a very small one as wide as a word. */ .told span { max-width: max(min(100cqw, 100cqh * var(--ratio)) - 4u, min(72u, 100cqw + 40u)); overflow-wrap: anywhere; padding: 4u 6u; background: color-mix(in srgb, var(--pro-over-edge) 67%, transparent); border-radius: var(--pro-radius); }
    .rule { position: absolute; z-index: 11; background: var(--pro-panel); } .rule.y { top: 0; left: var(--rule); right: 0; height: var(--rule); border-bottom: 1px solid var(--pro-edge); cursor: ns-resize; } .rule.x { left: 0; top: var(--rule); bottom: 0; width: var(--rule); border-right: 1px solid var(--pro-edge); cursor: ew-resize; } .corner { position: absolute; z-index: 11; left: 0; top: 0; width: var(--rule); height: var(--rule); background: var(--pro-panel); border: 0 solid var(--pro-edge); border-width: 0 1px 1px 0; font-size: var(--pro-hint-size); } .rule:focus-visible { outline-offset: -2px; } /* A finger has more of it, over the edge of the stage. */ .rule::after { content: ""; position: absolute; inset: 0; } .rule.y::after { bottom: min(0px, var(--rule) - var(--pro-least)); } .rule.x::after { right: min(0px, var(--rule) - var(--pro-least)); }
    .zooms { position: absolute; right: 4u; bottom: 4u; z-index: 12; } .zooms pro-select { width: 88u; }
  `);

  // What a pen draws with: { color, width, opacity, edge }. The width is pixels of the picture. With
  // `edge` a dark line lies under each, so that it is read on any colour.
  get pen() { return { color: 'var(--pro-record)', width: 6, opacity: 1, ...this._pen }; } set pen(v) { this._pen = v; }
  // What a press does with a tool in hand, for the line of hints.
  get hints() { return this.tool && [[/text|pin/.test(this.tool) ? 'Press' : 'Drag', { text: 'Writes words there', pin: 'Puts a pin there', eraser: 'Takes away what it goes over', crop: 'Says which part stays' }[this.tool] ?? 'Draws it'], ['Esc', 'Puts the tool away']]; }
  get boxes() { return [...this.children].filter((c) => c.localName === 'pro-box' && c._built); }
  get handled() { return [this.guides, this.boxes.map((b) => b.value)]; }
  get chosenAll() { return this.boxes.filter((b) => b.selected); }
  get chosen() { return this.chosenAll[0] ?? null; }
  get cropped() { return this.boxes.find((b) => b.crop) ?? null; }

  build() {
    this.shadowRoot.innerHTML = `<div class="view" tabindex="-1"><div class="frame"><slot></slot>
      <div class="over help"></div><div class="over guides"></div><div class="over top marks"></div><div class="over top lay"></div><div class="over top"><i class="snap x" hidden></i><i class="snap y" hidden></i><div class="many" hidden>${gripsHtml('turn', 'nw', 'ne', 'sw', 'se')}</div></div></div>
      <div class="badges">${['tl', 'tr', 'bl', 'br'].map((k) => `<slot name="${k}"></slot>`).join('')}</div><div class="told" hidden><span></span></div><div class="sweep" hidden></div></div>
      <div class="corner" hidden></div>${['y', 'x'].map((a) => `<div class="rule ${a}" hidden tabindex="0" role="button" data-ruler="${a}" aria-label="Ruler ${a === 'y' ? 'along the top. Enter lays a guide across' : 'down the side. Enter lays a guide down'}"></div>`).join('')}
      <div class="zooms"><slot name="zoom"></slot></div>`;
    const top = this.shadowRoot; this._hand = null;
    let act = null;
    // The pointer is held by the stage, so the stage's cursor is the one that is seen.
    const hand = (on) => { this.style.cursor = (on && act?.cursor) || ''; if (!on) act = null; };
    drag(this, {
      // A finger's swipe is the page's, but on a handle, on what is chosen and with a tool in hand.
      swipe: (g) => (this.tool || g.path.some((n) => n.dataset?.grip || n.dataset?.ruler || (n.localName === 'pro-box' && n.selected && !n.locked)) ? null : 'both'),
      start: (g) => { act = this.act(g); if (act === false) return false; hand(true); return undefined; },
      move: (g) => { act?.move?.(g); hand(true); },
      end: (g) => { act?.end?.(g); hand(false); },
      cancel: (g) => { (act?.cancel ?? act?.end)?.call(act, g); hand(false); },
      click: (g) => { act?.click?.(g); this.lastAct = act; hand(false); },
      double: (g) => this.lastAct?.double?.(g), option: () => false, // It makes a copy.
    });
    // The middle button goes about, whatever is under it.
    drag(this, { button: 1, start: () => { act = this.going(); hand(true); }, move: (g) => act.move(g), end: () => { act.end(); hand(false); }, click: () => { act.end(); hand(false); } });
    this.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault());
    pinch(this, {
      start: (s) => { act = this.pinching(s); return Boolean(act); },
      move: (s) => act.move(s), end: () => { act.end?.(); act = null; }, cancel: () => { (act.cancel ?? act.end)?.call(act); act = null; },
    });
    this.addEventListener('wheel', (e) => this.wheels(e), { passive: false });
    this.addEventListener('pointermove', (e) => this.points(e)); this.addEventListener('pointerleave', () => this.points(null));
    this.addEventListener('keydown', (e) => { this.wakes(); this.byKey(e); });
    this.$('.guides').addEventListener('focusin', (e) => { this._guide = Number(e.target.dataset.i); this.drawGuides(); });
    // Space lends the hand while it is down. It stays the app's key all the same.
    for (const type of ['keydown', 'keyup']) this.hear(window, type, (e) => { if (e.key === ' ' && !isTyping(e)) this.lent = type === 'keydown'; if (e.key === 'Alt' || e.key === ' ') this.pivots(e.altKey); }, true);
    this.hear(window, 'blur', () => { this.lent = false; });
    // A right click chooses what it is on, before any menu asks what is chosen.
    this.addEventListener('contextmenu', (e) => { const all = e.composedPath().some((n) => n.localName === 'pro-box') ? this.at(e.clientX, e.clientY) : []; if (all.length && !all.some((b) => b.selected)) this.choose(all[0]); });
    // After the app's own menu had its turn: the names of what lies under the press.
    this.hear(window, 'contextmenu', (e) => { if (e.composedPath().includes(this)) this.under(e); });
    this.hear(document, 'choose', (e) => { if (this.for && e.composedPath()[0] === byId(this, this.for)) this.choose(this.boxes.find((b) => b.id === e.detail.value) ?? null); });
    // What is pointed at in the list is lit here, and the other way round. A finger chooses, which does the same.
    this.hear(document, 'aim', (e) => { if (this.for && e.composedPath()[0] === byId(this, this.for)) for (const b of this.boxes) b.aimed = b.id === e.detail.value; });
    for (const type of ['pointerover', 'pointerleave', 'focusin', 'focusout']) this.addEventListener(type, (e) => { const b = (/over|in$/.test(type) && e.target.closest?.('pro-box')) || null; if (e.pointerType !== 'touch' && !act) this.aims(b); });
    // A box that is taken off gives the focus to the next one, or to the one before it.
    const pass = heirs(this, (el) => { const all = this.boxes, i = all.indexOf(el.closest('pro-box')); return i < 0 ? null : [...all.slice(i), ...all.slice(0, i).reverse(), this.$('.view')]; });
    top.querySelector('.frame > slot').addEventListener('slotchange', () => { this.touch(); pass(); });
    top.querySelector('[name=zoom]').addEventListener('slotchange', () => this.touch());
    for (const r of top.querySelectorAll('.rule')) {
      const c = canvas(this, { draw: (ctx, d) => this.drawRule(ctx, d, r.dataset.ruler) });
      r.append(c.el); (this.rules ??= []).push(c);
      r.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); e.stopPropagation(); const { guides } = this; this.guided([...this.guideList, { axis: r.dataset.ruler, at: 50 }]); this.tells({ guides }); top.querySelector('.g:last-child').focus(); });
    }
    new ResizeObserver(() => this.isConnected && this.draw()).observe(this);
  }
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this.sleeps); clearTimeout(this.saysBusy); }
  // The list and the app are told what is pointed at here.
  aims(box) {
    if (box === (this.aim ?? null)) return;
    this.aim = box; byId(this, this.for)?.aim?.(box?.id ?? '');
    this.emit('aim', { box, value: box?.id ?? '' });
  }

  // Sizes ------------------------------------------------------------------
  get rect() { return this.$('.frame').getBoundingClientRect(); }
  get ratio() { const [a, b] = (this.size ? this.size.split(/x/i) : this.aspect.split('/')).map(Number); return a / (b || 1) || 16 / 9; }
  // The picture's own pixels. Where the app does not say them, those it has when it fits.
  get pixels() {
    if (this.size) { const [w, h] = this.size.split(/x/i).map(Number); return { w, h }; }
    const s = getComputedStyle(this), n = (k) => parseFloat(s[k]) || 0, w = Math.max(1, Math.min(this.clientWidth - n('paddingLeft') - n('paddingRight'), (this.clientHeight - n('paddingTop') - n('paddingBottom')) * this.ratio));
    return { w, h: w / this.ratio };
  }
  // Percents have as many decimals as this zoom can show.
  get digits() { return 1 + Math.max(0, Math.ceil(Math.log10(this.rect.width / 1000))); }
  percents(b, W, H, n = this.digits) { return { x: places(b.x / W * 100, n), y: places(b.y / H * 100, n), w: places(b.w / W * 100, n), h: places(b.h / H * 100, n), turn: places(angle(b.turn)), pivotX: places(b.px * 100), pivotY: places(b.py * 100) }; }
  // A length as a person reads it: pixels where the picture's are known, else percent.
  length(v, axis) { return minus(this.size ? Math.round(v / 100 * this.pixels[axis === 'x' ? 'w' : 'h']) : places(v)); }

  // Zoom and going about ---------------------------------------------------
  get percent() { return this.rect.width / this.pixels.w * 100; }
  // What is under (x, y) stays there, or goes along by dx and dy.
  zoomBy(by, x, y, dx = 0, dy = 0) {
    const r = this.rect, c = this.middle, W = this.pixels.w * clamp(this.percent * by, LEAST, MOST) / 100, H = W / this.ratio;
    x ??= c.x; y ??= c.y;
    const left = x - (x - dx - r.x) / r.width * W, top = y - (y - dy - r.y) / r.height * H;
    this.viewTo(W / this.pixels.w * 100, (c.x - left) / W * 100 - 50, (c.y - top) / H * 100 - 50);
  }
  get middle() { const r = this.getBoundingClientRect(), rule = this.rulers ? this.$('.corner').offsetWidth / 2 : 0; return { x: r.x + r.width / 2 + rule, y: r.y + r.height / 2 + rule }; }
  // Some of the picture always stays in sight.
  viewTo(zoom, panX, panY) {
    const { w, h } = this.pixels, r = this.getBoundingClientRect(), far = (all, mine) => (50 + Math.max(0, all / 2 - 24) / mine * 100);
    const X = far(r.width, w * zoom / 100), Y = far(r.height, h * zoom / 100);
    this.zoom = places(zoom, 3); this.panX = places(clamp(panX, -X, X), 4); this.panY = places(clamp(panY, -Y, Y), 4);
    this.draw();
    this.emit('zoom', { zoom: this.zoom, panX: this.panX, panY: this.panY });
  }
  // 'fit', 'chosen', or percent of the picture's own pixels.
  zoomTo(how) {
    if (how === 'fit' || how === 0) { this.was = this.zoom ? [this.zoom, this.panX, this.panY] : this.was; this.viewTo(0, 0, 0); return; }
    if (how !== 'chosen') { this.zoomBy(how / this.percent); return; }
    const { width: W, height: H } = this.rect, all = this.chosenAll;
    if (!all.length) return;
    const b = union(all.map((x) => round(spot(x.value, W, H)))), room = 0.8 * Math.min(this.clientWidth / b.w, this.clientHeight / b.h);
    this.viewTo(clamp(this.percent * room, LEAST, MOST), (b.x + b.w / 2) / W * 100 - 50, (b.y + b.h / 2) / H * 100 - 50);
  }
  going() {
    this.$('.view').classList.add('going');
    return { cursor: 'grabbing', move: (g) => { if (!this.zoom) this.zoom = this.percent; const r = this.rect; this.viewTo(this.zoom, this.panX - g.stepX / r.width * 100, this.panY - g.stepY / r.height * 100); }, end: () => this.$('.view').classList.remove('going'), click() { this.end(); } };
  }
  wheels(e) {
    if (e.ctrlKey || e.metaKey) return; // That is a pinch.
    const n = [1, 16, 400][e.deltaMode], in_ = this.cropped;
    if (in_ && e.composedPath().includes(in_)) { e.preventDefault(); in_.zoomInside(Math.exp(-e.deltaY * n * 0.002), e.clientX, e.clientY); return; }
    if (!this.zoom) return;
    e.preventDefault();
    const r = this.rect, [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY];
    this.viewTo(this.zoom, this.panX + dx * n / r.width * 100, this.panY + dy * n / r.height * 100);
  }
  // Two fingers move, size and turn the box they are on. Beside it, and on a
  // trackpad, they zoom.
  pinching(s) {
    const on = s.path.length ? s.path.find((n) => n.localName === 'pro-box') ?? this.at(s.x, s.y)[0] ?? (this.chosen && this.at(s.x, s.y, 60).find((b) => b === this.chosen)) : null;
    const in_ = this.cropped;
    if (in_) { const box = in_, from = box.value; return { move: (p) => { box.zoomInside(p.stepScale, p.x, p.y, p.stepX, p.stepY); }, cancel: () => box.restore(from) }; }
    if (!on || on.locked || this.tool) return { move: (p) => this.zoomBy(p.stepScale, p.x, p.y, p.stepX, p.stepY) };
    if (!on.selected) this.choose(on);
    const r = this.rect, from = on.value, b = spot(from, r.width, r.height), [cx, cy] = pointOf(b, 0.5, 0.5);
    on.take(); holds(this, on, 'move');
    return {
      move: (p) => {
        const by = Math.max(p.scale, 8 / Math.min(b.w, b.h)), turn = this.pulled(b.turn + p.turn, !this.snap), [ox, oy] = turned(r.x + cx - p.x0, r.y + cy - p.y0, turn - b.turn);
        on.set(this.percents(putAt({ ...b, w: b.w * by, h: b.h * by, turn }, 0.5, 0.5, [p.x0 + p.dx - r.x + ox * by, p.y0 + p.dy - r.y + oy * by]), r.width, r.height), from.letters * by);
        readout.at({ x: p.x, y: p.y, touch: true }, `${this.length(on.w, 'x')} × ${this.length(on.h, 'y')}   ${say(on.turn)}`);
      },
      end: () => { lets(this); on.told(from); on.leave(); }, cancel: () => { lets(this); on.restore(from); on.leave(); },
    };
  }

  // What a press does ------------------------------------------------------
  // Everything under a point, from front to back.
  at(x, y, reach = 0) {
    const r = this.rect;
    return this.boxes.filter((b) => !b.hidden && (b.line ? beside(...b.ends.map(([u, v]) => [u / 100 * r.width, v / 100 * r.height]), x - r.x, y - r.y) <= 8 + reach : within({ ...grown(spot(b.value, r.width, r.height), reach) }, x - r.x, y - r.y))).reverse();
  }
  act(g) {
    const { path } = g, part = path.find((n) => n.dataset?.grip), grip = part?.dataset.grip, ruler = path.find((n) => n.dataset?.ruler)?.dataset.ruler;
    this.wakes();
    if (path.some((n) => n.isContentEditable || n.classList?.contains('zooms') || (n.localName === 'slot' && n.closest('.badges')))) return false;
    for (const b of [this, ...this.chosenAll]) b._run?.end();
    if (g.event.pointerType === 'pen') this.pencil = true;
    if (this.lent || (g.touch && this.tool && this.pencil)) return this.going();
    if (ruler || grip === 'guide') return this.pullsGuide(ruler, part);
    if (this.tool) return this.draws(g);
    const in_ = this.cropped;
    if (in_) {
      if (path.includes(in_)) return this.goesInside(in_, grip);
      in_.goOut(true);
    }
    if (part?.parentElement.classList.contains('many')) return this.shapes(this.chosenAll, grip, g);
    const under = this.at(g.x0, g.y0), hit = path.find((n) => n.localName === 'pro-box') ?? null;
    let box = grip ? hit : under.find((b) => b.selected) ?? hit, how = grip ?? 'move';
    // The handles of a small box reach over all of it. There a press inside it moves it.
    if (box && (GRIPS[how] !== undefined || box.line) && part) {
      const least = box.line ? Math.hypot(box.offsetWidth, box.offsetHeight) : Math.min(box.offsetWidth, box.offsetHeight), r = part.getBoundingClientRect();
      if (least < r.width * 2 && under.includes(box) && (g.touch || Math.hypot(g.x0 - r.x - r.width / 2, g.y0 - r.y - r.height / 2) > r.width / 3)) how = 'move';
    }
    const more = !grip && (g.event.shiftKey || g.event.metaKey || g.event.ctrlKey), was = Boolean(box?.selected);
    if (!box) { this.$('.view').focus(softly); return this.sweeps(g, more); }
    if (!was) this.choose(box, more);
    if (box.locked && !more) box.emit('refused', { why: box.why });
    box.focus(softly);
    const one = how === 'move' ? this.chosenAll.filter((b) => !b.locked) : [box];
    const act = box.locked ? this.sweeps(g, more, true) : this.shapes(one, how, g);
    const last = this.lastPress, same = last && Math.hypot(last.x - g.x0, last.y - g.y0) < 4, soon = same && g.event.timeStamp - last.t < TWICE;
    return {
      ...act, get cursor() { return act.cursor; },
      click: (e) => {
        act.click?.(e);
        this.lastPress = { x: g.x0, y: g.y0, t: g.event.timeStamp };
        if (!was || grip || soon) return;
        if (more) this.choose(box, true);
        else if (same) this.goesBelow(under, box);
        else if (under[0] && (under[0] !== box || this.chosenAll.length > 1)) this.choose(under[0]);
      },
      double: () => { if (!grip && !box.goIn()) this.goesBelow(under, box); },
    };
  }
  // A second press in the same place takes the next one below, and after the last the first.
  goesBelow(under, box) { const next = under[(under.indexOf(box) + 1) % under.length]; if (next && next !== box) { this.choose(next); next.focus(softly); } }
  choose(box, more = false) {
    if (more && box) box.selected = !box.selected; else for (const b of this.boxes) b.selected = b === box;
    const list = byId(this, this.for);
    if (list) list.value = this.chosen?.id ?? '';
    this.follow();
    this.chose(box);
  }
  // What is chosen: the last one and all of them, by their ids and as they are.
  chose(last) { const boxes = this.chosenAll, box = last?.selected ? last : this.chosen; this.emit('choose', { value: box?.id ?? null, values: boxes.map((b) => b.id), box, boxes }); }
  sweeps(g, more, locked) {
    const box = this.$('.sweep'), had = more ? this.chosenAll : [], v = this.getBoundingClientRect(), r = this.rect;
    const tidy = () => { box.hidden = true; this.sweeping = false; this.follow(); };
    return {
      move: (e) => {
        const [x1, x2] = [g.x0, e.x].sort((a, b) => a - b), [y1, y2] = [g.y0, e.y].sort((a, b) => a - b);
        box.hidden = false; this.sweeping = true; Object.assign(box.style, { left: `${x1 - v.x}px`, top: `${y1 - v.y}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px` });
        for (const b of this.boxes) { const o = round(spot(b.value, r.width, r.height)); b.selected = had.includes(b) || (!b.locked && !b.hidden && r.x + o.x < x2 && r.x + o.x + o.w > x1 && r.y + o.y < y2 && r.y + o.y + o.h > y1); }
        this.follow();
      },
      end: () => { tidy(); this.chose(); this.chosen?.focus(softly); },
      cancel: () => { tidy(); for (const b of this.boxes) b.selected = had.includes(b); this.follow(); },
      click: () => { if (!locked && !more) this.choose(null); },
      double: () => { if (this.zoom) this.zoomTo('fit'); else if (this.was) this.viewTo(...this.was); },
    };
  }
  under(e) {
    const all = this.at(e.clientX, e.clientY);
    if (e.defaultPrevented || !all.length || !e.composedPath().some((n) => n.localName === 'pro-box')) return;
    e.preventDefault();
    this.emit('under', { boxes: all, x: e.clientX, y: e.clientY });
    if (all.length < 2) return;
    const menu = this.$('pro-menu') ?? this.shadowRoot.appendChild(document.createElement('pro-menu'));
    menu.innerHTML = all.map((b, i) => `<pro-item value="${i}"${b.selected ? ' on' : ''}>${esc(b.label || 'No name')}</pro-item>`).join('');
    menu.addEventListener('pick', (p) => { p.stopPropagation(); this.choose(all[p.detail.value]); }, { once: true });
    menu.show({ x: e.clientX, y: e.clientY });
  }

  // Lines things can stand on ----------------------------------------------
  helps(axis) {
    const all = [];
    if (this.thirds) all.push(100 / 3, 200 / 3);
    if (this.grid > 0) for (let i = this.grid; i < 99.99; i += this.grid) all.push(places(i, 4));
    for (const s of this.shapesOf) all.push(s[axis], s[axis] + s[SIDES[axis][1]]);
    return all;
  }
  // Where a title and an action are safe, and pictures of another shape.
  get shapesOf() {
    return this.safe.split(/\s+/).filter(Boolean).map((name) => {
      const [a, b] = name.split(':').map(Number), by = { title: 90, action: 95 }[name];
      if (!by && !(a / b)) return null;
      const w = by ?? Math.min(100, a / b / this.ratio * 100), h = by ?? Math.min(100, this.ratio / (a / b) * 100);
      return { name: by ? `${name[0].toUpperCase()}${name.slice(1)} safe` : name, dims: !by, x: (100 - w) / 2, y: (100 - h) / 2, w, h };
    }).filter(Boolean);
  }
  get guideList() { return this.guides.split(/\s+/).filter(Boolean).map((g) => ({ axis: g[0], at: Number(g.slice(2)) })).filter((g) => SIDES[g.axis] && !Number.isNaN(g.at)); }
  set guideList(all) { this.guides = all.map((g) => `${g.axis}:${places(g.at, 3)}`).join(' '); }
  lines(axis, skip = [], guides = true) {
    const [p, s] = SIDES[axis], r = this.rect, all = [50, 0, 100, ...this.helps(axis)];
    if (guides) for (const g of this.guideList) if (g.axis === axis) all.push(g.at);
    for (const b of this.boxes) {
      if (skip.includes(b) || b.hidden || b.hiddenNow) continue;
      if (!b.turn) all.push(b[p], b[p] + b[s] / 2, b[p] + b[s]);
      else all.push(pointOf(spot(b.value, r.width, r.height), 0.5, 0.5)[axis === 'x' ? 0 : 1] / (axis === 'x' ? r.width : r.height) * 100);
    }
    return all;
  }
  // The nearest of these lines to any of these places, in percent.
  nearest(axis, at, lines) {
    const px = (axis === 'x' ? this.rect.width : this.rect.height) / 100;
    let best = null;
    for (const a of at) for (const l of lines) { const far = Math.abs(l - a) * px; if (far <= NEAR && (!best || far < best.far - 0.01)) best = { by: l - a, far, l }; }
    return best;
  }
  shows(axis, l) { const line = this.$(`.snap.${axis}`); line.hidden = l === undefined || l === null; if (!line.hidden) line.style[axis === 'x' ? 'left' : 'top'] = `calc(${l}% - .5px)`; }
  // Places where the gap to one neighbour is the gap between two others, or where
  // it stands in the middle between two.
  evenly(axis, b, others) {
    const [p, s] = SIDES[axis], [q, t] = SIDES[axis === 'x' ? 'y' : 'x'], out = [];
    const row = others.filter((o) => !o.turn && o[q] < b[q] + b[t] && o[q] + o[t] > b[q]).sort((m, n) => m[p] - n[p]);
    for (let i = 1; i < row.length; i += 1) {
      const end = row[i - 1][p] + row[i - 1][s], start = row[i][p], after = start + row[i][s], gap = start - end;
      if (gap <= 0.1) continue;
      out.push({ at: after + gap, gaps: [[end, start], [after, after + gap]] }, { at: row[i - 1][p] - gap - b[s], gaps: [[row[i - 1][p] - gap, row[i - 1][p]], [end, start]] });
      const left = (gap - b[s]) / 2;
      if (left > 0.1) out.push({ at: end + left, gaps: [[end, end + left], [start - left, start]] });
    }
    return out;
  }
  // `gaps`: { axis, from, to, at, of }, in percent.
  showsGaps(gaps) {
    setHtml(this.$('.marks'), gaps.map((g) => `<div class="gap ${g.axis}" data-css="${g.axis === 'x' ? 'left' : 'top'}:${g.from}%;${g.axis === 'x' ? 'width' : 'height'}:${g.to - g.from}%;${g.axis === 'x' ? 'top' : 'left'}:${g.at}%"><span>${this.length(g.to - g.from, g.axis)}</span></div>`).join(''));
  }
  pulled(to, free) { const whole = Math.round(to / 15) * 15; return places(angle(!free && Math.abs(whole - to) < 3 ? whole : to)); }

  // Moving, sizing and turning, of one box or of several as one -------------
  shapes(boxes, how, g) {
    if (how === 'radius' || how === 'pivot') return this.shapesPart(boxes[0], how);
    if (how === 'from' || how === 'to') return this.pullsEnd(boxes[0], how);
    const r = this.rect, W = r.width, H = r.height, many = boxes.length > 1, one = boxes[0], from = boxes.map((b) => b.value), was = from.map((v) => spot(v, W, H)), all = many ? { ...union(was.map(round)), turn: 0, px: 0.5, py: 0.5 } : was[0];
    const it = { boxes, one, many, from, was, all, W, H, how, r, copies: null, cursor: how === 'move' ? 'grabbing' : how === 'turn' ? 'grabbing' : cursorOf(how, one.turn) };
    const way = how === 'turn' ? 'turns' : how === 'move' ? 'moves' : 'sizes', who = many ? this : one;
    let begun = false;
    return Object.assign(it, {
      move: (e) => { if (!begun) { begun = true; who.take(); holds(this, who, how); } this[way](it, e); if (!it.copies) who.emit('input', many ? { value: it.boxes, prop: 'boxes' } : { value: one.value }); },
      end: () => {
        this.tidy();
        if (it.copies) { this.emit('edit', { do: 'duplicate', boxes, places: it.copies }); for (const [i, b] of boxes.entries()) b.set(from[i]); } else if (many) this.told(from.map((v, i) => ({ box: boxes[i], ...v }))); else one.told(from[0]);
        who.leave();
      },
      cancel: () => { this.tidy(); if (begun) { if (many) this.restore({ boxes: from.map((v, i) => ({ box: boxes[i], ...v })) }); else one.restore(from[0]); } who.leave(); },
    });
  }
  tidy() { lets(this); this.turning = null; this.shows('x'); this.shows('y'); this.$('.marks').innerHTML = this.$('.lay').innerHTML = ''; this.follow(); this.pivots(false); }
  // Puts each box where it goes to, in pixels. With ⌥ held a copy goes and it stays.
  puts(it, to, copy, letters = 1) {
    const next = to.map((b, i) => ({ ...it.from[i], ...this.percents(b, it.W, it.H) }));
    it.copies = copy ? next : null;
    it.boxes.forEach((b, i) => b.set(copy ? it.from[i] : next[i], copy ? it.from[i].letters : it.from[i].letters * letters));
    setHtml(this.$('.lay'), copy ? next.map((v) => `<div class="copy" data-css="left:${v.x}%;top:${v.y}%;width:${v.w}%;height:${v.h}%;rotate:${v.turn}deg;transform-origin:${v.pivotX}% ${v.pivotY}%"></div>`).join('') : '');
  }
  // Keeps it on the picture, where it is told to stay there.
  stays(b, W, H) { const o = round(b), by = (at, size, most) => (size > most ? (most - size) / 2 - at : clamp(at, 0, most - size) - at); return { ...b, x: b.x + by(o.x, o.w, W), y: b.y + by(o.y, o.h, H) }; }

  moves(it, g) {
    const { all, W, H, one, boxes } = it, free = g.free || !this.snap, skip = g.copy ? [] : boxes;
    let b = { ...all, x: all.x + (one.axis === 'y' ? 0 : g.dx), y: all.y + (one.axis === 'x' ? 0 : g.dy) };
    const gaps = [];
    for (const [axis, px] of [['x', W], ['y', H]]) {
      const [p, s] = SIDES[axis], at = b[p] / px * 100, size = b[s] / px * 100, mid = pointOf(b, 0.5, 0.5)[axis === 'x' ? 0 : 1] / px * 100;
      let hit = free || (one.axis && one.axis !== axis) ? null : this.nearest(axis, b.turn ? [mid] : [mid, at, at + size], this.lines(axis, skip)), l = hit?.l;
      if (!free && !b.turn) for (const e of this.evenly(axis, { x: b.x / W * 100, y: b.y / H * 100, w: b.w / W * 100, h: b.h / H * 100 }, this.boxes.filter((o) => !skip.includes(o) && !o.hidden))) {
        const far = Math.abs(e.at - at) * px / 100;
        if (far <= NEAR && (!hit || far < hit.far - 0.01)) { hit = { by: e.at - at, far, gaps: e.gaps }; l = null; }
      }
      if (hit) b[p] += hit.by * px / 100;
      this.shows(axis, l);
      if (hit?.gaps) gaps.push(...hit.gaps.map(([from, to]) => ({ axis, from, to })));
    }
    if (one.staysWithin) b = this.stays(b, W, H);
    for (const m of gaps) m.at = m.axis === 'x' ? (b.y + b.h / 2) / H * 100 : (b.x + b.w / 2) / W * 100;
    this.showsGaps(gaps);
    const dx = b.x - all.x, dy = b.y - all.y;
    this.puts(it, it.was.map((w) => ({ ...w, x: w.x + dx, y: w.y + dy })), g.copy && !one.crop);
    it.cursor = g.copy ? 'copy' : 'grabbing';
    readout.at(g, `X ${this.length(b.x / W * 100, 'x')}  Y ${this.length(b.y / H * 100, 'y')}`);
  }

  // The corner or side across from the one held stays where it is, at any angle;
  // with ⌥ the middle does. Of what stands on its foot the middle of the foot does.
  sizes(it, g) {
    const { all, W, H, r, one, how, many } = it, [lx, ly] = turned(g.dx, g.dy, -all.turn), foot = !many && one.handles === 'top', k = g.copy ? 2 : 1, kx = foot ? 2 : k, ky = foot ? 1 : k;
    const sx = how.includes('e') ? 1 : how.includes('w') ? -1 : 0, sy = how.includes('s') ? 1 : how.includes('n') ? -1 : 0;
    const keep = many ? all.w / all.h : one.isText && !sy ? null : fraction(one.ratio) ?? (sx && sy && one.ratio !== 'free' && !one.mark ? all.w / all.h : null);
    const u = foot || g.copy ? 0.5 : (1 - sx) / 2, v = foot ? 1 : g.copy ? 0.5 : (1 - sy) / 2, still = pointOf(all, u, v);
    const least = Math.max(8, many ? 8 : one.min / 100 * W), most = many ? Infinity : one.max / 100 * W, leastH = Math.max(8, many ? 8 : one.min / 100 * H), mostH = many ? Infinity : one.max / 100 * H;
    let w = all.w + lx * sx * kx, h = all.h + ly * sy * ky, stopped = false;
    const shape = () => {
      if (keep) { if (sx && sy) w = Math.max(w, h * keep); else if (sy) w = h * keep; h = w / keep; }
      const w0 = w, h0 = h;
      if (keep) { w = clamp(w, Math.max(least, leastH * keep), Math.min(most, mostH * keep)); h = w / keep; } else { if (sx) w = clamp(w, least, most); if (sy) h = clamp(h, leastH, mostH); }
      stopped = Math.abs(w - w0) > 0.01 || Math.abs(h - h0) > 0.01;
      return putAt({ ...all, w, h }, u, v, still);
    };
    let b = shape();
    const hits = {}, gaps = [];
    if (!g.free && this.snap && !all.turn) {
      for (const [axis, way, px] of [['x', sx, W], ['y', sy, H]]) {
        if (!way) continue;
        const [p, s] = SIDES[axis], edge = (b[p] + (way > 0 ? b[s] : 0)) / px * 100, hit = this.nearest(axis, [edge], this.lines(axis, it.boxes));
        if (hit) hits[axis] = { by: hit.by * px / 100 * way * (axis === 'x' ? kx : ky), far: hit.far, l: hit.l };
        // As wide or as high as another one.
        for (const o of many ? [] : this.boxes) {
          const by = o[s] / 100 * px - b[s];
          if (o === one || o.hidden || o.turn || Math.abs(by) > NEAR || (hits[axis] && hits[axis].far <= Math.abs(by) + 0.01)) continue;
          hits[axis] = { by, far: Math.abs(by), like: o };
        }
      }
      if (keep && hits.x && hits.y) delete hits[hits.x.far <= hits.y.far ? 'y' : 'x'];
      if (hits.x) { w = b.w + hits.x.by; if (keep) h = w / keep; }
      if (hits.y) { h = b.h + hits.y.by; if (keep) w = h * keep; }
      if (hits.x || hits.y) b = shape();
    }
    if (one.staysWithin && !many) b = this.fits(all, b, u, v, still, W, H);
    for (const axis of ['x', 'y']) {
      const like = hits[axis]?.like, [p, s] = SIDES[axis], px = axis === 'x' ? W : H, across = (o) => (axis === 'x' ? o.y + o.h / 2 : o.x + o.w / 2);
      this.shows(axis, hits[axis]?.l);
      if (like) gaps.push({ axis, from: like[p], to: like[p] + like[s], at: across(like) }, { axis, from: b[p] / px * 100, to: (b[p] + b[s]) / px * 100, at: across({ x: b.x / W * 100, y: b.y / H * 100, w: b.w / W * 100, h: b.h / H * 100 }) });
    }
    this.showsGaps(gaps);
    it.cursor = stopped ? 'not-allowed' : cursorOf(how, all.turn);
    if (many) {
      const by = b.w / all.w;
      this.puts(it, it.was.map((o) => { const [cx, cy] = pointOf(o, 0.5, 0.5); return putAt({ ...o, w: o.w * by, h: o.h * by }, 0.5, 0.5, [b.x + (cx - all.x) * by, b.y + (cy - all.y) * by]); }), false, by);
    } else this.puts(it, [b], false, sx && sy ? b.w / all.w : 1);
    readout.at(g, `${this.length(b.w / W * 100, 'x')} × ${this.length(b.h / H * 100, 'y')}${this.size ? '' : ' %'}`, Math.min(g.y, r.y + pointOf(b, (1 + sx) / 2, (1 + sy) / 2)[1]) - HALF);
  }
  // The largest between the size it had and this one that stays on the picture.
  fits(a, b, u, v, still, W, H) {
    const is = (o) => { const r = round(o); return r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= W + 0.01 && r.y + r.h <= H + 0.01; };
    if (is(b) || !is(a)) return b;
    let lo = 0, hi = 1;
    const at = (t) => putAt({ ...a, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t }, u, v, still);
    for (let i = 0; i < 20; i += 1) { const m = (lo + hi) / 2; if (is(at(m))) lo = m; else hi = m; }
    return at(lo);
  }
  turns(it, g) {
    const { all, W, H, r, one, many, boxes } = it, cx = all.x + all.px * all.w, cy = all.y + all.py * all.h, now = Math.atan2(g.x - r.x - cx, r.y + cy - g.y) * 180 / Math.PI;
    if (it.last === undefined) { it.last = now; it.to = all.turn; }
    it.to += angle(now - it.last) * (g.fine ? 0.1 : 1); it.last = now;
    const turn = this.pulled(it.to, g.free || !this.snap);
    this.pivots(true);
    if (!many) { const b = { ...all, turn }; this.puts(it, [one.staysWithin ? this.stays(b, W, H) : b], false); } else {
      this.puts(it, it.was.map((o) => { const [x, y] = pointOf(o, 0.5, 0.5), [dx, dy] = turned(x - cx, y - cy, turn); return putAt({ ...o, turn: o.turn + turn }, 0.5, 0.5, [cx + dx, cy + dy]); }), false);
      this.turning = { ...all, turn }; this.follow();
    }
    // The tag says what is turned, and stands beyond the handle, on the line from what it turns about.
    const [ux, uy] = turned(0, -1, turn), end = pointOf({ ...(many ? all : spot(one.value, W, H)), turn }, 0.5, 0), grip = units(this, 24), x = end[0] + ux * grip, y = end[1] + uy * grip;
    readout.at(g, `${many ? `${boxes.length} layers` : cutName(nameOf(one), 24, (s) => s.length)}   ${say(turn)}`, Math.min(g.y, r.y + y) - HALF, null, beyond([r.x + x, r.y + y], [r.x + cx, r.y + cy], grip * 5 / 6));
  }
  // The dot that rounds the corners, and the point it turns about.
  shapesPart(box, how) {
    const r = this.rect, from = box.value, b = spot(from, r.width, r.height);
    return {
      cursor: how === 'radius' ? 'nwse-resize' : 'move',
      move: (g) => {
        box.take(); holds(this, box, how);
        const [x, y] = turned(g.dx, g.dy, -b.turn);
        if (how === 'radius') { const way = Math.max(1, Math.min(b.w, b.h) / 2 - units(this, 14)); box.radius = places(clamp(from.radius + (x + y) / 2 / way * 50, 0, 50), g.fine ? 1 : 0); readout.at(g, `Round ${box.radius}%`, Math.min(g.y, g.y0) - HALF); } else {
          const pull = (v, px) => { const l = [0, 0.5, 1].find((n) => Math.abs(n - v) * px <= NEAR); return l === undefined || g.free ? v : l; };
          const px = pull(b.px + x / b.w, b.w), py = pull(b.py + y / b.h, b.h);
          box.set(this.percents(putAt({ ...b, px, py }, 0.5, 0.5, pointOf(b, 0.5, 0.5)), r.width, r.height));
          this.pivots(true); readout.at(g, `${box.pivotX}  ${box.pivotY} %`, g.y - HALF);
        }
        box.emit('input', { value: box.value });
      },
      end: () => { this.tidy(); box.told(from); box.leave(); }, cancel: () => { this.tidy(); box.restore(from); box.leave(); },
    };
  }
  // One end of an arrow or a line, which may go past the other.
  pullsEnd(box, end) {
    const { width: W, height: H, y: top } = this.rect, from = box.value, [x0, y0] = box.ends[end === 'to' ? 1 : 0];
    return {
      cursor: 'move',
      move: (g) => {
        box.take(); holds(this, box, end); let x = x0 + g.dx / W * 100, y = y0 + g.dy / H * 100;
        for (const axis of ['x', 'y']) { const hit = g.free || !this.snap ? null : this.nearest(axis, [axis === 'x' ? x : y], this.lines(axis, [box])); this.shows(axis, hit?.l); if (axis === 'x') x += hit?.by ?? 0; else y += hit?.by ?? 0; }
        x = clamp(x, 0, 100); y = clamp(y, 0, 100); box[end] = [x, y].map((v) => places(v, this.digits)).join(); box.draw(); readout.at(g, `X ${this.length(x, 'x')}  Y ${this.length(y, 'y')}`, Math.min(g.y, top + y / 100 * H) - HALF); box.emit('input', { value: box.value });
      },
      end: () => { this.tidy(); box.told(from); box.leave(); }, cancel: () => { this.tidy(); box.restore(from); box.leave(); },
    };
  }
  // The picture in a box is moved, or the box round it is made smaller.
  goesInside(box, grip) {
    const r = this.rect, from = box.value, b = spot(from, r.width, r.height), p = box.insideOf(b.w, b.h);
    return {
      cursor: grip ? cursorOf(grip, b.turn) : 'grabbing',
      move: (g) => {
        holds(this, box, grip ?? 'move'); const [x, y] = turned(g.dx, g.dy, -b.turn);
        if (!grip) { box.setInside(b.w, b.h, { ...p, x: p.x + x, y: p.y + y }); return; }
        const L = grip.includes('w') ? clamp(x, p.x, b.w - 8) : 0, T = grip.includes('n') ? clamp(y, p.y, b.h - 8) : 0, R = grip.includes('e') ? clamp(b.w + x, 8, p.x + p.w) : b.w, B = grip.includes('s') ? clamp(b.h + y, 8, p.y + p.h) : b.h;
        const next = putAt({ ...b, w: R - L, h: B - T }, 0.5, 0.5, pointOf(b, (L + R) / 2 / b.w, (T + B) / 2 / b.h));
        box.set(this.percents(next, r.width, r.height, 3)); box.setInside(next.w, next.h, { ...p, x: p.x - L, y: p.y - T });
        const on = (a, z) => (grip.includes(a) ? 0 : grip.includes(z) ? 1 : 0.5);
        readout.at(g, `${this.length(box.w, 'x')} × ${this.length(box.h, 'y')}`, Math.min(g.y, r.y + pointOf(next, on('w', 'e'), on('n', 's'))[1]) - HALF);
      },
      end: () => lets(this), cancel: () => { lets(this); box.restore(from); },
      double: () => box.goOut(true),
    };
  }
  // Several, told as one: what each was and is.
  told(from) {
    const to = from.map(({ box }) => ({ box, ...box.value }));
    if (from.some((f, i) => Object.keys(f).some((k) => f[k] !== to[i][k]))) this.emit('change', { from: { boxes: from }, to: { boxes: to }, prop: 'boxes' });
  }
  restore(v) {
    if (!v.boxes) { super.restore(v); return; }
    for (const { box, ...value } of v.boxes) box.set(value, value.letters);
    this.emit('input', { value: v.boxes.map((s) => s.box), prop: 'boxes' });
  }
  // left, centre, right, top, middle, bottom, spread-across, spread-down. One alone
  // is lined up on the picture.
  align(how) {
    const boxes = this.chosenAll.filter((b) => !b.locked), { width: W, height: H } = this.rect, from = boxes.map((b) => ({ box: b, ...b.value })), was = boxes.map((b) => round(spot(b.value, W, H)));
    if (!boxes.length) return;
    const all = boxes.length > 1 ? union(was) : { x: 0, y: 0, w: W, h: H }, spread = how.replace(' ', '-').match(/^spread-(across|down)$/)?.[1];
    const axis = spread ? (spread === 'across' ? 'x' : 'y') : /left|centre|right/.test(how) ? 'x' : 'y', [p, s] = SIDES[axis], part = { left: 0, top: 0, centre: 0.5, middle: 0.5, right: 1, bottom: 1 }[how];
    const put = (i, at) => { const b = spot(boxes[i].value, W, H); boxes[i].set(this.percents({ ...b, [p]: b[p] + at - was[i][p] }, W, H)); };
    if (!spread) was.forEach((o, i) => put(i, all[p] + (all[s] - o[s]) * part));
    else if (boxes.length > 2) {
      const order = was.map((o, i) => i).sort((a, b) => was[a][p] - was[b][p]), gap = (all[s] - was.reduce((sum, o) => sum + o[s], 0)) / (boxes.length - 1);
      let at = all[p]; for (const i of order) { put(i, at); at += was[i][s] + gap; }
    }
    this.emit('input', { value: boxes, prop: 'boxes' });
    if (boxes.length > 1) this.told(from); else { const { box, ...v } = from[0]; box.told(v); }
    this.follow();
  }

  // Guides -----------------------------------------------------------------
  // Told as they go, by the hand and by keys.
  guided(all) { const { guides } = this; this.guideList = all; this.draw(); if (guides !== this.guides) this.emit('input', { value: this.guides, prop: 'guides' }); }
  pullsGuide(ruler, part) {
    const r = this.rect, from = this.guides, all = this.guideList, i = ruler ? all.length : Number(part.dataset.i), axis = ruler ?? all[i].axis, px = axis === 'x' ? r.width : r.height, start = ruler ? null : all[i].at;
    if (this.lockGuides) return {};
    let gone = false;
    return {
      cursor: axis === 'x' ? 'ew-resize' : 'ns-resize',
      move: (g) => {
        this.take();
        let at = ((axis === 'x' ? g.x - r.x : g.y - r.y) / px) * 100;
        if (start !== null) at = start + (axis === 'x' ? g.dx : g.dy) / px * 100;
        const hit = g.free || !this.snap ? null : this.nearest(axis, [at], this.lines(axis, [], false));
        at += hit?.by ?? 0;
        const edge = this.$(`.rule.${axis}`).getBoundingClientRect();
        gone = at < -0.01 || at > 100.01 || (this.rulers && (axis === 'x' ? g.x < edge.right : g.y < edge.bottom));
        const whole = this.pixels[axis === 'x' ? 'w' : 'h'];
        all[i] = { axis, at: hit ? at : this.size ? Math.round(at / 100 * whole) / whole * 100 : places(at, this.digits) };
        this.guided(gone ? all.filter((_, k) => k !== i) : all);
        readout.at(g, gone ? 'Take it off' : `${axis.toUpperCase()} ${this.length(all[i].at, axis)}`);
      },
      end: () => { readout.hide(); this.tells({ guides: from }); this.leave(); },
      cancel: () => { readout.hide(); if (this.guides !== from) this.restore({ guides: from }); this.leave(); },
      double: () => { if (!ruler) this.dropGuide(i); },
    };
  }
  dropGuide(i) { const { guides } = this; this.guided(this.guideList.filter((_, k) => k !== i)); this.tells({ guides }); }
  guideKeys(e, i) {
    const all = this.guideList, g = all[i], n = (e.shiftKey ? 0.1 : 1) * (this.size ? 100 / this.pixels[g.axis === 'x' ? 'w' : 'h'] : 1), by = { ArrowLeft: -n, ArrowUp: -n, ArrowRight: n, ArrowDown: n }[e.key], from = this.guides;
    if (e.key === 'Delete' || e.key === 'Backspace') { this.dropGuide(i); this.$('.guides').children[Math.min(i, all.length - 2)]?.focus(); return true; }
    if (!by) return pages(e, this.$('.guides').children, i);
    g.at = clamp(g.at + by, 0, 100); this.run(from, (guides) => this.tells({ guides })); this.guided(all);
    return true;
  }

  // Drawing on it ----------------------------------------------------------
  draws(g) {
    const { tool } = this, r = this.rect, { w: PW, h: PH } = this.pixels, pen = this.pen, lay = this.$('.lay'), line = tool === 'arrow' || tool === 'line', free_ = /pen|highlighter|eraser/.test(tool);
    const p = (x, y) => [clamp((x - r.x) / r.width, 0, 1) * 100, clamp((y - r.y) / r.height, 0, 1) * 100], start = p(g.x0, g.y0), pts = [[...start, g.event.pressure || 0.5]];
    let at = null, box = null;
    const hits = (axis, v, free) => { const hit = free || !this.snap ? null : this.nearest(axis, [v], this.lines(axis)); this.shows(axis, hit?.l); return v + (hit?.by ?? 0); };
    const show = () => { setHtml(lay, tool === 'crop' ? `<div class="cut" data-css="left:${box.x}%;top:${box.y}%;width:${box.w}%;height:${box.h}%"></div>` : `<svg class="ink" viewBox="0 0 ${PW} ${PH}">${inkOf(tool, free_ ? pts : [start, pts.at(-1)], pen, PW, PH, g.event.pointerType === 'pen')}</svg>`); };
    const tellIt = (more) => {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), n = (v) => places(v, 3), b = box ?? { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      this.tidy();
      this.emit('draw', { tool, points: pts.map((q) => q.slice(0, g.event.pointerType === 'pen' ? 3 : 2).map(n)), x: n(b.x), y: n(b.y), w: n(b.w), h: n(b.h), color: pen.color, width: pen.width, opacity: pen.opacity, svg: inkOf(tool, pts, pen, PW, PH, g.event.pointerType === 'pen'), viewBox: `0 0 ${PW} ${PH}`, ...(/arrow|line|box|oval/.test(tool) && { mark: { mark: tool, ...(line ? { from: pts[0].slice(0, 2).map(n).join(), to: pts.at(-1).slice(0, 2).map(n).join() } : { x: n(b.x), y: n(b.y), w: n(b.w), h: n(b.h) }), color: pen.color, width: pen.width, edge: Boolean(pen.edge) } }), ...more });
      this.drew();
    };
    return {
      cursor: tool === 'text' ? 'text' : 'crosshair',
      move: (e) => {
        if (tool === 'text' || tool === 'pin') return;
        // The first pixels, which decide click or drag, belong to a stroke too.
        at = at && e.fine ? [at[0] + e.stepX, at[1] + e.stepY] : at?.[2] ? [at[0] + e.stepX, at[1] + e.stepY, true] : [e.event.clientX, e.event.clientY];
        if (e.fine) at[2] = true;
        if (free_) {
          const all = e.fine ? [] : e.event.getCoalescedEvents?.() ?? [], dx = at[0] - e.event.clientX, dy = at[1] - e.event.clientY;
          for (const c of all.length ? all : [e.event]) { const q = p(c.clientX + dx, c.clientY + dy), last = pts.at(-1); if (Math.hypot((q[0] - last[0]) * PW, (q[1] - last[1]) * PH) > 100) pts.push([...q, c.pressure || 0.5]); }
        } else {
          let [x, y] = p(at[0], at[1]);
          x = hits('x', x, e.free); y = hits('y', y, e.free);
          if (line) pts.splice(1, 1, [x, y, 0.5]); else { box = { x: Math.min(start[0], x), y: Math.min(start[1], y), w: Math.abs(x - start[0]), h: Math.abs(y - start[1]) }; pts.splice(1, 1, [x, y, 0.5]); readout.at(e, `${this.length(box.w, 'x')} × ${this.length(box.h, 'y')}`); }
        }
        show();
      },
      end: () => tellIt(tool === 'eraser' && { boxes: this.boxes.filter((b) => pts.some(([x, y]) => within(spot(b.value, r.width, r.height), x / 100 * r.width, y / 100 * r.height))) }),
      cancel: () => this.tidy(),
      click: () => { if (tool === 'text') this.writes(start); else if (tool === 'pin' || tool === 'pen' || tool === 'highlighter') tellIt(); else if (tool === 'eraser') tellIt({ boxes: this.at(g.x0, g.y0) }); },
    };
  }
  // One is drawn: with `once` the hand is back at choosing.
  drew() { if (this.once) { this.tool = ''; this.emit('tool', { tool: '' }); } }
  // A caret where it was pressed. Enter and leaving keep the words, Escape does not.
  writes([x, y]) {
    const box = Object.assign(document.createElement('div'), { className: 'words' });
    box.style.cssText = `left:${x}%;top:${y}%;translate:0 -50%${this.pen.color ? `;color:${tint(this.pen.color)}` : ''}`;
    this.$('.frame').append(box);
    editable(box, { label: 'Words on the picture', close: (words) => { box.remove(); if (deepActive() === document.body) this.$('.view').focus(softly); if (words) { this.emit('draw', { tool: 'text', points: [[places(x, 3), places(y, 3)]], x: places(x, 3), y: places(y, 3), w: 0, h: 0, color: this.pen.color, width: 0, text: words }); this.drew(); } } });
  }

  // Keys -------------------------------------------------------------------
  byKey(e) {
    if (e.defaultPrevented || e.isComposing || isTyping(e)) return;
    const inner = e.composedPath()[0], guide = inner.classList?.contains('g') && inner;
    if (inner.closest?.('.zooms')) return;
    if (guide ? this.guideKeys(e, Number(guide.dataset.i)) : this.key(e, e.target.closest('pro-box'))) { e.preventDefault(); e.stopPropagation(); }
  }
  key(e, box) {
    const mod = MAC ? e.metaKey : e.ctrlKey, in_ = this.cropped, boxes = box && !box.selected ? [box] : this.chosenAll, edit = (what) => { if (!boxes.length) return false; this.emit('edit', { do: what, boxes }); if (box?.isConnected && deepActive() === document.body) box.focus(softly); return true; };
    if (in_ && (e.key === 'Enter' || e.key === 'Escape')) { in_.goOut(e.key === 'Enter'); return true; }
    if (e.key === 'Escape') { if (this.chosen) this.choose(null); else if (this.tool) { this.tool = ''; this.emit('tool', { tool: '' }); } else return false; return true; }
    // Space is the box's only when the keys brought the person there.
    if (box && (e.key === 'Enter' || (e.key === ' ' && byTab(box)))) { if (!box.selected || e.shiftKey) this.choose(box, e.shiftKey); else if (e.key === 'Enter') box.goIn(); return true; }
    const what = commandOf(e, this);
    if (what === 'held' || (what && dragging(this) && !/^(zoom|picture)-/.test(what))) return true;
    if (what === 'paste') { this.emit('edit', { do: what, boxes }); return true; }
    if (['duplicate', 'copy', 'cut'].includes(what) && !String(getSelection())) return edit(what);
    if (e.key.startsWith('Arrow') && box?.locked && box.why) { box.emit('refused', { why: box.why }); tell(box.why); return true; }
    if (e.key.startsWith('Arrow')) return this.arrow(e, boxes.filter((b) => !b.locked), mod);
    if (['remove', 'to-front', 'forward', 'to-back', 'backward'].includes(what)) return edit(what);
    const zoom = { 'picture-fit': () => this.zoomTo('fit'), 'picture-chosen': () => this.zoomTo('chosen'), 'picture-full': () => this.zoomTo(100), 'zoom-in': () => this.zoomBy(1.25), 'zoom-out': () => this.zoomBy(0.8) }[what];
    zoom?.(); return Boolean(zoom);
  }
  // One pixel of the picture where its size is known, else one percent. ⇧ a tenth,
  // ⌘ sizes, ⌥ turns, or rounds the corners.
  arrow(e, boxes, mod) {
    const [ax, ay] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], n = e.shiftKey ? 0.1 : 1, { w, h } = this.pixels, [X, Y] = this.size ? [100 / w, 100 / h] : [1, 1], { width: W, height: H } = this.rect;
    if (!boxes.length) return false;
    const from = boxes.map((b) => ({ box: b, ...b.value })), who = boxes.length > 1 ? this : boxes[0];
    for (const b of boxes) {
      // Of an arrow ⌘ moves the tip and ⌥ the other end.
      if (b.line && (mod || e.altKey)) { const end = mod ? 'to' : 'from', [x, y] = b.ends[mod ? 1 : 0]; b[end] = [clamp(x + ax * n * X, 0, 100), clamp(y + ay * n * Y, 0, 100)].map((v) => places(v, 3)).join(); continue; }
      if (e.altKey) { if (ay && b.radius !== null) b.radius = places(clamp(b.radius - ay * n, 0, 50)); else b.turn = places(angle(b.turn + (ax || -ay) * n)); continue; }
      const dx = b.axis === 'y' ? 0 : ax * n * X, dy = b.axis === 'x' ? 0 : ay * n * Y, s = spot(b.value, W, H), move = !mod, still = b.handles === 'top' ? [0.5, 1] : [0, 0];
      let to = move ? { ...s, x: s.x + dx / 100 * W, y: s.y + dy / 100 * H } : putAt({ ...s, w: Math.max(4, s.w + dx / 100 * W), h: Math.max(4, s.h + dy / 100 * H) }, ...still, pointOf(s, ...still));
      if (b.staysWithin) to = this.stays(to, W, H);
      const v = this.percents(to, W, H, 3); b.set(move ? { x: v.x, y: v.y } : v);
    }
    who.run(from, (was) => { if (boxes.length > 1) this.told(was); else { const { box, ...v } = was[0]; box.told(v); } });
    who.emit('input', boxes.length > 1 ? { value: boxes, prop: 'boxes' } : { value: boxes[0].value });
    this.follow();
    return true;
  }

  // What it shows ----------------------------------------------------------
  // The pivot is seen while ⌥ is held over a box, and while one turns.
  pivots(on) { this.$('.frame').style.setProperty('--pro-pivot', on ? 'block' : 'none'); }
  points(e) {
    this.wakes();
    this.pointer = e && { x: e.clientX, y: e.clientY };
    if (e && !this.held) this.pivots(e.altKey);
    if (this.rulers) for (const c of this.rules) c.redraw();
  }
  // With nothing moved for so long, what is not the picture goes.
  wakes() {
    this.$('.view').classList.remove('resting'); this.grips();
    clearTimeout(this.sleeps);
    if (this.rest > 0) this.sleeps = setTimeout(() => { if (this.matches(':focus-within')) { this.wakes(); return; } this.$('.view').classList.add('resting'); this.grips(); }, this.rest * 1000);
  }
  grips() { const f = this.$('.frame').style, off = this.tool || this.sweeping || this.chosenAll.length > 1 || this.$('.resting'); f.setProperty('--pro-grips', off ? 'none' : 'block'); f.setProperty('--pro-hit', this.tool ? 'none' : 'auto'); }
  // One frame round all that are chosen, and what the rulers mark.
  follow() {
    const many = this.$('.many'), all = this.chosenAll, { y: Y, width: W, height: H } = this.rect;
    this.grips();
    many.hidden = all.length < 2 || Boolean(this.tool) || Boolean(this.sweeping); // While a box is drawn round them nothing there can be taken.
    if (!many.hidden) { const b = this.turning ?? union(all.map((x) => round(spot(x.value, W, H)))); Object.assign(many.style, { left: `${b.x / W * 100}%`, top: `${b.y / H * 100}%`, width: `${b.w / W * 100}%`, height: `${b.h / H * 100}%`, rotate: `${b.turn ?? 0}deg` }); }
    // What turns a box comes down as far as its edge is out of sight, along a side that is not too slanted. Out of sight is also under the ruler, and under what a finger has of it. In the hand it stays where it was taken.
    if (all.length && !this._hand) {
      const rule = this.$('.rule.y'), at = Y - this.getBoundingClientRect().y - (this.rulers ? Math.max(rule.offsetHeight, parseFloat(getComputedStyle(rule, '::after').height)) : 0), room = units(this, 19), up = Math.max(0, units(this, 28) - at), whole = union(all.map((x) => round(spot(x.value, W, H))));
      for (const [el, b] of [[many, { ...whole, turn: 0, px: 0.5, py: 0.5 }], ...all.map((x) => [x, spot(x.value, W, H)])]) {
        const o = round(b), c = Math.cos(b.turn * Math.PI / 180), y = pointOf(b, 0.5, 0)[1];
        el.style.setProperty('--over', `${Math.min(Math.max(0, b.y), c > 0.5 && at + o.y + o.h > 0 ? (y - up + room) / c - room : Infinity)}px`);
      }
    }
    if (this.rulers) for (const c of this.rules) c.redraw();
  }
  drawRule(ctx, { w, h, colour }, ruler) {
    // The ruler along the top measures across, the one down the side measures down.
    const across = ruler === 'y', r = this.rect, own = this.$(`.rule.${ruler}`).getBoundingClientRect(), long = across ? w : h, thick = across ? h : w, size = this.pixels[across ? 'w' : 'h'], start = across ? r.x - own.x : r.y - own.y, px = (across ? r.width : r.height) / size;
    if (!across) { ctx.translate(w, 0); ctx.rotate(Math.PI / 2); }
    const bar = (at, len, top) => ctx.fillRect(Math.round(at), top, Math.max(1, Math.round(len)), thick - top);
    const text = parseFloat(getComputedStyle(this.$('.corner')).fontSize), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => s * px >= text * 4) ?? 10000;
    ctx.globalAlpha = 1; ctx.fillStyle = colour('accent-soft');
    for (const b of this.chosenAll) { const o = round(spot(b.value, r.width, r.height)); bar(start + (across ? o.x : o.y), across ? o.w : o.h, 0); }
    ctx.font = `${text}px ${getComputedStyle(this).getPropertyValue('--pro-figures')}`; ctx.textBaseline = across ? 'top' : 'bottom';
    for (let v = Math.ceil(-start / px / step) * step; v * px + start < long; v += step / 5) {
      const big = Math.abs(v / step - Math.round(v / step)) < 1e-6, x = Math.round(v * px + start), t = minus(Math.round(v));
      ctx.fillStyle = colour(big ? 'edge' : 'line'); ctx.fillRect(x, big || !across ? 0 : thick - 5, 1, big ? thick : 5);
      ctx.fillStyle = colour('muted'); if (big && x + 3 + ctx.measureText(t).width <= long) ctx.fillText(t, x + 3, across ? 2 : thick - 2); // One that the edge would cut is left out.
    }
    if (this.pointer) { ctx.fillStyle = colour('accent'); ctx.fillRect(Math.round(across ? this.pointer.x - own.x : this.pointer.y - own.y), 0, 1, thick); }
  }
  draw() {
    const view = this.$('.view'), frame = this.$('.frame'), html = (el, text) => { if (el.kept !== text) { el.kept = text; setHtml(el, text); } }, shapes = this.shapesOf;
    this.style.setProperty('--ratio', this.ratio);
    frame.style.setProperty('--pan-x', this.zoom ? this.panX : 0); frame.style.setProperty('--pan-y', this.zoom ? this.panY : 0);
    frame.style.width = this.zoom ? `${this.pixels.w * this.zoom / 100}px` : '';
    frame.style.imageRendering = this.zoom >= 400 ? 'pixelated' : '';
    view.classList.toggle('draws', Boolean(this.tool));
    const lines = (at) => ['x', 'y'].map((a) => at.map((l) => `<i class="${a === 'x' ? 'v' : 'h'}" data-css="${a === 'x' ? 'left' : 'top'}:calc(${l}% - .5px)"></i>`).join('')).join(''), grid = [];
    if (this.grid > 0) for (let i = this.grid; i < 99.99; i += this.grid) grid.push(places(i, 4));
    // Where the next frame lies closer inside than a name is high, the name stands inside that one too, or its lines would go through it.
    const { width: W, height: H } = this.rect, high = units(this, 18), next = (s) => shapes.find((o) => o.y > s.y && o.x > s.x && (o.y - s.y) / 100 * H < high && (o.x - s.x) / 100 * W < high * 4), inside = (s) => { const o = next(s); return o ? `;--in-x:${places((o.x - s.x) / s.w * 100, 3)}%;--in-y:${places((o.y - s.y) / s.h * 100, 3)}%` : ''; };
    html(this.$('.help'), `${shapes.map((s) => `<div class="shape${s.dims ? ' dims' : ''}" data-css="left:${s.x}%;top:${s.y}%;width:${s.w}%;height:${s.h}%${inside(s)}"><span>${esc(s.name)}</span></div>`).join('')}${grid.length ? `<div class="grid">${lines(grid)}</div>` : ''}${lines([...(this.thirds ? [100 / 3, 200 / 3] : []), ...(this.centre ? [50] : [])])}`);
    this.drawGuides();
    for (const el of this.shadowRoot.querySelectorAll('.rule, .corner')) el.hidden = !this.rulers;
    // The badges keep to the part of the picture that is in sight.
    const r = this.rect, v = this.getBoundingClientRect(), rule = this.rulers ? this.$('.corner').offsetWidth : 0, L = Math.max(rule, r.x - v.x), T = Math.max(rule, r.y - v.y);
    Object.assign(this.$('.badges').style, { left: `${L}px`, top: `${T}px`, width: `${Math.min(v.width, r.right - v.x) - L}px`, height: `${Math.min(v.height, r.bottom - v.y) - T}px` });
    this.drawZooms(); this.drawTold(frame);
    if (this.accepts && !this.takes) this.takes = dropZone(this, { accepts: this.accepts, over: () => ({}), place: (d) => { const o = this.rect; return { x: places(clamp((d.x - o.x) / o.width, 0, 1) * 100), y: places(clamp((d.y - o.y) / o.height, 0, 1) * 100) }; } });
    const key = `${r.width} ${r.height}`; if (key !== this.laid) { this.laid = key; for (const b of this.boxes) b.touch(); }
    this.follow();
    this.setAttribute('role', 'group'); this.setAttribute('aria-label', named(this));
  }
  drawGuides() {
    const box = this.$('.guides'), all = this.guideList; this._guide = clamp(this._guide ?? 0, 0, Math.max(0, all.length - 1));
    while (box.children.length > all.length) box.lastChild.remove();
    while (box.children.length < all.length) { const i = document.createElement('i'); i.dataset.grip = 'guide'; i.setAttribute('role', 'slider'); box.append(i); }
    all.forEach((g, i) => {
      const el = box.children[i], down = g.axis === 'x';
      el.className = `g ${g.axis}`; el.dataset.i = i; el.style.cssText = `${down ? 'left' : 'top'}:${g.at}%`; el.tabIndex = !this.lockGuides && i === this._guide ? 0 : -1;
      for (const [k, t] of Object.entries({ label: `Guide ${down ? 'down' : 'across'}`, orientation: down ? 'horizontal' : 'vertical', valuemin: 0, valuemax: 100, valuenow: g.at, valuetext: this.length(g.at, g.axis) })) el.setAttribute(`aria-${k}`, t);
    });
  }
  drawZooms() {
    const box = this.$('.zooms'), now = Math.round(this.percent), all = [25, 50, 100, 200, 400];
    let list = box.querySelector('pro-select');
    if (!this.zooms) { list?.remove(); return; }
    if (!list) {
      list = document.createElement('pro-select'); list.setAttribute('bare', ''); list.label = 'Zoom';
      // It is a view and no edit, so nothing of it is told as a change.
      for (const t of ['input', 'change', 'grab', 'release']) list.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'input') this.zoomTo(list.value === '0' ? 'fit' : Number(list.value)); });
      box.append(list);
    }
    const value = this.zoom ? String(Math.round(this.zoom)) : '0', html = `<option value="0">Fit${this.zoom ? '' : `, ${now}%`}</option>${[...new Set([...all, ...(this.zoom ? [Math.round(this.zoom)] : [])])].sort((a, b) => a - b).map((n) => `<option value="${n}">${n}%</option>`).join('')}`;
    if (list.kept !== html) { list.kept = html; list.innerHTML = html; }
    list.value = value;
  }
  drawTold(frame) {
    const told = this.$('.told'), none = this.empty && !this.$('.frame > slot').assignedElements().length;
    frame.classList.toggle('busy', Boolean(this.busy)); this.setAttribute('aria-busy', Boolean(this.busy));
    if (this.busy !== (this.wasBusy ?? false)) { this.wasBusy = this.busy; this.late = false; clearTimeout(this.saysBusy); if (this.busy) this.saysBusy = setTimeout(() => { this.late = true; this.touch(); tell(wordsOf(this.busy, stateWord('busy'))); }, 300); }
    told.hidden = !((this.busy && this.late) || none);
    this.$('.told span').textContent = this.busy && this.late ? wordsOf(this.busy, stateWord('busy')) : this.empty;
  }
}
const grown = (b, by) => ({ ...putAt({ ...b, w: b.w + by * 2, h: b.h + by * 2 }, 0.5, 0.5, pointOf(b, 0.5, 0.5)) });
const fraction = (text) => { const [a, b] = String(text).split('/').map(Number); return a / (b ?? 1) || null; };

// What a pen drew, as the inside of an SVG in pixels of the picture. A pen that is
// pressed harder draws wider, and its line is then a shape of its own.
export function inkOf(tool, points, { color, width, opacity = 1, edge }, W, H, pressed) {
  const at = points.map(([x, y, p = 0.5]) => [x / 100 * W, y / 100 * H, p]), n = (v) => Number(v.toFixed(1)), ink = esc(tint(color) || 'currentColor'), wide = tool === 'highlighter' ? width * 3 : width;
  const [a, b] = [at[0], at.at(-1)], x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
  const own = (c, more, of) => `fill="none" stroke="${c}" stroke-width="${wide + more}" stroke-linecap="round" stroke-linejoin="round" opacity="${of}"`, all = tool === 'highlighter' ? opacity * 0.4 : tool === 'eraser' ? 0.4 : opacity;
  // With an edge it is drawn twice, first a little wider in the dark.
  const dark = `var(--pro-over-edge, #000)`, under = Math.max(4, wide * 0.6), twice = (shape) => (edge && !/highlighter|eraser/.test(tool) ? `<g opacity="${all}">${shape(own(dark, under, 1))}${shape(own(ink, 0, 1))}</g>` : shape(own(ink, 0, all)));
  if (tool === 'box') return twice((how) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" ${how}/>`);
  if (tool === 'oval') return twice((how) => `<ellipse cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" rx="${n(w / 2)}" ry="${n(h / 2)}" ${how}/>`);
  if (tool === 'line' || tool === 'arrow') {
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]), long = wide * 4, tip = (by) => `${n(b[0] - long * Math.cos(t + by))} ${n(b[1] - long * Math.sin(t + by))}`;
    return twice((how) => `<path d="M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}${tool === 'arrow' ? `M${tip(0.5)}L${n(b[0])} ${n(b[1])}L${tip(-0.5)}` : ''}" ${how}/>`);
  }
  if (!/pen|highlighter|eraser/.test(tool)) return '';
  if (at.length < 3) return twice((how) => `<path d="M${n(a[0])} ${n(a[1])}L${n(b[0]) + 0.01} ${n(b[1])}" ${how}/>`);
  // Through the middles of its steps, so no corner of the hand's shaking is left.
  const curve = (q) => `${n(q[0][0])} ${n(q[0][1])}${q.slice(1, -1).map((c, i) => `Q${n(c[0])} ${n(c[1])} ${n((c[0] + q[i + 2][0]) / 2)} ${n((c[1] + q[i + 2][1]) / 2)}`).join('')}L${n(q.at(-1)[0])} ${n(q.at(-1)[1])}`;
  if (!pressed || tool !== 'pen') return twice((how) => `<path d="M${curve(at)}" ${how}/>`);
  const side = (s) => at.map((q, i) => { const m = at[Math.max(0, i - 1)], o = at[Math.min(at.length - 1, i + 1)], t = Math.atan2(o[1] - m[1], o[0] - m[0]), r = Math.max(0.5, wide * q[2]) * s; return [q[0] - r * Math.sin(t), q[1] + r * Math.cos(t)]; });
  return `<path d="M${curve(side(1))}L${curve(side(-1).reverse())}Z" fill="${ink}"${edge ? ` stroke="${dark}" stroke-width="${under}" paint-order="stroke" stroke-linejoin="round"` : ''} opacity="${opacity}"/>`;
}

// Words typed where they stand. ⇧ Enter begins a new line.
function editable(el, { label, close }) {
  el.contentEditable = 'plaintext-only'; el.setAttribute('role', 'textbox'); el.setAttribute('aria-label', label); el.spellcheck = false;
  let done = false;
  const end = (keep) => { if (done) return; done = true; el.contentEditable = 'false'; el.removeAttribute('contenteditable'); off.abort(); close(keep ? el.innerText.replace(/\n$/, '').trimEnd() : null); };
  const off = new AbortController(), on = (type, fn) => el.addEventListener(type, fn, { signal: off.signal });
  on('keydown', (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); end(true); } if (e.key === 'Escape') { e.preventDefault(); end(false); } });
  on('blur', () => end(true)); on('input', (e) => e.stopPropagation());
  el.focus();
  const all = getSelection(); all.selectAllChildren(el);
}

export class ProBox extends ProElement {
  static props = { x: 25, y: 25, w: 50, h: 50, turn: 0, selected: false, locked: false, label: '', ratio: 'keep', handles: 'all', axis: '', staysWithin: false, min: 0, max: 1000, radius: null, focusX: 50, focusY: 50, inner: 100, crop: false, pivotX: 50, pivotY: 50, isText: false, words: '', letters: 5, hiddenNow: false, tag: '', changed: false, proposed: false, missing: false, aimed: false, why: '', dims: false, number: '', mark: '', from: '', to: '', startCorner: 'nw', color: '', width: 6, edge: true };
  static says = 'Something on the picture. It is moved, sized and turned where it stands.';
  static help = {
    mouse: [['Drag', 'Moves it'], ['Drag a corner', 'Sizes it', (el) => !el.line], ['⌥ and a corner', 'Sizes it about its middle', (el) => !el.line], ['Drag the round handle', 'Turns it', (el) => !el.line], ['⌘', 'Nothing snaps'], ['Double-click', 'Goes to the picture or the words inside'], ['← → ↑ ↓', 'Move it, with ⌘ size it, with ⌥ turn it'], ['Drag an end', 'Moves that end, by keys with ⌘ or ⌥', (el) => el.line]],
    finger: [['Drag when chosen', 'Moves it'], ['Hold, then drag', 'Moves it at once'], ['Two fingers', 'Move, size and turn it'], ['Double-tap', 'Goes to the picture or the words inside']],
  };
  // The box itself takes no layer of its own, so its handles stand above every
  // other box while its picture stays below what covers it.
  static css = sheet(`
    :host { position: absolute; left: calc(var(--x) * 1%); top: calc(var(--y) * 1%); width: calc(var(--w) * 1%); height: calc(var(--h) * 1%); pointer-events: none; cursor: move; touch-action: pan-x pan-y; } :host([selected]:not([locked])) { touch-action: none; } :host([locked]) { cursor: default; } :host(:focus-visible) { outline: none; }
    .in, .line, .grips { position: absolute; inset: 0; transform: rotate(calc(var(--turn) * 1deg)); transform-origin: var(--px) var(--py); } .in { pointer-events: var(--pro-hit, auto); overflow: hidden; border-radius: var(--round); }
    ::slotted(*) { position: relative; left: var(--cl, 0); top: var(--ct, 0); width: var(--cw, 100%); height: var(--ch, 100%); max-width: none; display: block; object-fit: cover; object-position: var(--fx) var(--fy); }
    :host([hidden-now]) .in { opacity: .15; } :host([proposed]) .in { opacity: .6; }
    /* What it dims is all of the stage outside it. */
    :host([dims]) .line::before { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: 0 0 0 9999px color-mix(in srgb, var(--pro-over-edge) 60%, transparent); } :host([dims][selected]) .line::before { inset: -2px; }
    .line { z-index: 5; pointer-events: none; border-radius: var(--round); } .line::after { content: ""; position: absolute; inset: 0; border-radius: inherit; }
    :host(:is([hidden-now], [proposed])) .line { outline: 1px solid color-mix(in srgb, var(--pro-over-edge) 60%, transparent); } :host([hidden-now]) .line::after { outline: 1px dashed var(--pro-over); } :host([proposed]) .line { outline-color: light-dark(var(--pro-over), var(--pro-over-edge)); } :host([proposed]) .line::after { outline: 1px dashed var(--pro-accent); }
    @hover { :host(:hover) .line { outline: 1px solid var(--pro-over-edge); } :host(:hover) .line::after { outline: 1px dashed var(--pro-over); } } :host([aimed]) .line { outline: 1px solid var(--pro-over-edge); } :host([aimed]) .line::after { outline: 2px solid var(--pro-over); }
    :host([selected]) .line { outline: 1px solid var(--pro-accent); box-shadow: 0 0 0 2px light-dark(var(--pro-over), var(--pro-over-edge)); } :host([selected]) .line::after { outline: none; } :host(:focus-visible) .line { outline: 2px solid var(--pro-accent); box-shadow: 0 0 0 3px light-dark(var(--pro-over), var(--pro-over-edge)); } :host([selected][hidden-now]) .line::after { outline: 1px dashed var(--pro-over); }
    .grips { display: none; container-type: size; z-index: 6; pointer-events: none; } :host([selected]:not([locked])) .grips { display: var(--pro-grips, block); } ${gripCss}
    /* The handle of a side goes when there is no room for it between the corners, and under a finger
       in a box so flat that most of the handle lies where a press moves the box. */
    .n, .s { left: 50%; width: clamp(0px, min(100cqw - 1.9 * var(--pro-grip), 100cqh - 2 * var(--pro-least)) * 99, var(--pro-grip)); overflow: hidden; } .n { top: 0; } .s { top: 100%; } .e, .w { top: 50%; height: clamp(0px, min(100cqh - 1.9 * var(--pro-grip), 100cqw - 2 * var(--pro-least)) * 99, var(--pro-grip)); overflow: hidden; } .e { left: 100%; } .w { left: 0; } .n::after, .s::after { inset: calc(50% - 3u) calc(50% - 7u); } .e::after, .w::after { inset: calc(50% - 7u) calc(50% - 3u); }
    /* A box smaller than a handle has only one, outside it. */
    .nw, .ne, .sw { width: clamp(0px, (100cqmin - var(--pro-grip)) * 99, var(--pro-grip)); overflow: hidden; } .se { --out: clamp(0px, (var(--pro-grip) - 100cqmin) * 99, var(--pro-grip) / 2 - 2px); left: calc(100% + var(--out)); top: calc(100% + var(--out)); }
    :host(:is([handles=corners], [handles=none], [is-text])) :is(.n, .s), :host(:is([handles=corners], [handles=none])) :is(.e, .w), :host(:is([handles=sides], [handles=none], [handles=x])) :is(.nw, .ne, .sw, .se), :host([handles=x]) :is(.n, .s, .turn), :host([handles=none]) :is(.turn, .radius), :host([crop]) :is(.turn, .radius), :host([handles=top]) b:not(.nw, .ne) { display: none; } :host([handles=top]) :is(.nw, .ne) { width: var(--pro-grip); }
    /* A mark is drawn on the whole picture, so an arrow that lies flat is seen too. */
    .ink { display: none; position: absolute; left: calc(var(--x) * -1cqw); top: calc(var(--y) * -1cqh); width: 100cqw; height: 100cqh; overflow: visible; } :host([mark]:not([mark=""])) .ink { display: block; } :host([mark]:not([mark=""])) .in { overflow: visible; } .ink .hit { fill: none; stroke: transparent; stroke-width: 16; vector-effect: non-scaling-stroke; pointer-events: var(--pro-hit, stroke); }
    .from, .to { display: none; } .from::after, .to::after { border-radius: 50%; } :host([data-line]) .in { pointer-events: none; } :host([data-line]) .grips { container-type: normal; } :host([data-line]) b { display: none; } :host([data-line]) :is(.from, .to) { display: block; } :host([data-line]:not(:focus-visible)) .line { display: none; } :host([data-line]) .tag { translate: 0 calc(-100% - 8px); } :host([data-line]:is([aimed], [selected])) .hit { stroke: color-mix(in srgb, var(--pro-accent) 40%, transparent); } @hover { :host([data-line]:hover) .hit { stroke: color-mix(in srgb, var(--pro-accent) 40%, transparent); } }
    /* The dot is as far in as the corner is round, so it goes along with the hand. */ .radius { left: calc(14u + (50cqmin - 14u) * var(--rounds, 0) / 50); top: calc(14u + (50cqmin - 14u) * var(--rounds, 0) / 50); width: clamp(0px, (100cqmin - 56px) * 99, var(--pro-grip)); overflow: hidden; cursor: nwse-resize; } .radius::after { inset: calc(50% - 4.500u); border-radius: 50%; }
    .pivot { display: var(--pro-pivot, none); left: var(--px); top: var(--py); width: 12u; height: 12u; cursor: move; } .pivot.own { display: block; } .pivot::after, .pivot::before { content: ""; position: absolute; inset: calc(50% - 5u) calc(50% - 1.500px); background: var(--pro-over); border: 1px solid var(--pro-over-edge); box-shadow: none; } .pivot::after { inset: calc(50% - 1.500px) calc(50% - 5u); border-width: 1px 0; }
    /* Inside: all of its picture is seen, what is cut off is dimmed, and its handles are corners. */
    :host([crop]) .in { overflow: visible; z-index: 4; border-radius: 0; } .veil { display: none; position: absolute; left: var(--cl, 0); top: var(--ct, 0); width: var(--cw, 100%); height: var(--ch, 100%); background: var(--pro-over-edge); opacity: .6; } :host([crop]) .veil { display: block; } :host([crop]) { cursor: grab; } :host([crop]) .veil, :host([crop]) .in { pointer-events: auto; }
    :host([crop]) b::after { background: none; border: 0 solid var(--pro-over); inset: auto; width: 14u; height: 14u; filter: drop-shadow(0 0 0.500px var(--pro-over-edge)) drop-shadow(0 0 0.500px var(--pro-over-edge)); box-shadow: none; }
    :host([crop]) .nw::after { left: 50%; top: 50%; border-width: 3px 0 0 3px; } :host([crop]) .ne::after { right: 50%; top: 50%; border-width: 3px 3px 0 0; } :host([crop]) .sw::after { left: 50%; bottom: 50%; border-width: 0 0 3px 3px; } :host([crop]) .se::after { right: 50%; bottom: 50%; border-width: 0 3px 3px 0; } :host([crop]) b.held::after { border-color: var(--pro-accent); filter: drop-shadow(0 0 0.500px var(--by)) drop-shadow(0 0 0.500px var(--by)); }
    :host([crop]) .n::after { left: calc(50% - 7u); top: 50%; height: 0; border-width: 3px 0 0; } :host([crop]) .s::after { left: calc(50% - 7u); bottom: 50%; height: 0; border-width: 0 0 3px; } :host([crop]) .w::after { top: calc(50% - 7u); left: 50%; width: 0; border-width: 0 0 0 3px; } :host([crop]) .e::after { top: calc(50% - 7u); right: 50%; width: 0; border-width: 0 3px 0 0; }
    .tag { display: none; position: absolute; z-index: 7; left: var(--tx, 0); top: var(--ty, 0); translate: 0 calc(-100% - 2px); max-width: 160u; overflow: hidden; text-overflow: ellipsis; ${onPicture} } .tag.low { translate: 2px 2px; } .tag.on:not(.wide), :host([selected]) .tag.on { display: block; } /* That one was changed is never hidden: its name is as long as the box is wide. */ :host(:not([selected], [aimed], :hover)) .tag.changed.wide { display: block; max-width: var(--wide); } @hover { :host(:hover:not([selected])) .tag { display: block; max-width: 160u; } }
    .tag .icon { display: inline-block; width: 10u; height: 10u; margin: 0 3u -1.500u 0; } :host([aimed]) .tag:not(:empty) { display: block; }
    .number { position: absolute; z-index: 7; left: var(--nx, 0); top: var(--ny, 0); translate: calc(-100% - 4u) calc(-100% - 4u); min-width: 16u; height: 16u; padding: 0 4u; border-radius: 8u; display: grid; place-items: center; font: 600 var(--pro-hint-size)/1 var(--pro-font); color: var(--pro-over-edge); background: var(--pro-over); box-shadow: 0 0 0 1px var(--pro-over-edge); pointer-events: none; } .number:empty { display: none; } .number.in_ { translate: 8u 8u; } :host([data-line]) .number { translate: -50% -50%; }
    .note { position: absolute; z-index: 7; width: max-content; max-width: min(180u, 60cqw); padding: 4u 8u; border-radius: var(--pro-radius); font-size: var(--pro-label-size); line-height: 1.35; color: var(--pro-over); background: color-mix(in srgb, var(--pro-over-edge) 80%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--pro-over) 30%, transparent); pointer-events: var(--pro-hit, auto); } .note ::slotted(*) { left: 0; top: 0; width: auto; height: auto; }
    .tag.changed::before { content: ""; display: inline-block; width: 6u; height: 6u; margin-right: 4u; border-radius: 50%; background: var(--pro-over); }
    .words { width: 100%; color: var(--pro-over); font-size: calc(var(--letters) * 1cqh); line-height: 1.2; white-space: pre-wrap; overflow-wrap: anywhere; } .words[contenteditable] { cursor: text; outline: none; -webkit-user-select: text; user-select: text; } .words:empty::before { content: "Words"; opacity: .6; }
    .away { position: absolute; inset: 0; container-type: size; display: flex; flex-wrap: wrap; align-items: center; align-content: center; justify-content: center; gap: 0 4u; overflow: hidden; color: var(--pro-over); background: repeating-linear-gradient(135deg, var(--pro-stage) 0 6u, color-mix(in srgb, var(--pro-over) 14%, var(--pro-stage)) 6u 7u); } .away span { min-width: 0; padding: 0 4u; background: var(--pro-stage); font-size: var(--pro-hint-size); text-align: center; text-wrap: balance; } .away .icon { flex: none; background: var(--pro-stage); } /* A low box has room for one of the two. */ @container (max-width: 160px) and (max-height: 52px) { .away .icon { display: none; } } @container (max-width: 72px) and (max-height: 52px) { .away .icon { display: block; } .away span { display: none; } }
  `);
  // `mark` draws it as an arrow, a line, a box or an oval in its colour. An arrow and a line are
  // `from` one place `to` another: the box is what they span, and `start` the corner they begin in.
  get line() { return this.mark === 'arrow' || this.mark === 'line'; }
  get ends() { const e = this.startCorner.includes('e'), s = this.startCorner.includes('s'), { x, y, w, h } = this; return [[e ? x + w : x, s ? y + h : y], [e ? x : x + w, s ? y : y + h]].map((p) => p.map((v) => places(v, 3))); }
  spans([a, b], [c, d]) { this.startCorner = `${b <= d ? 'n' : 's'}${a <= c ? 'w' : 'e'}`; Object.assign(this, { x: places(Math.min(a, c), 3), y: places(Math.min(b, d), 3), w: places(Math.abs(a - c), 3), h: places(Math.abs(b - d), 3) }); }
  get from() { return this.ends[0].join(); } set from(v) { if (v) this.spans(v.split(',').map(Number), this.ends[1]); }
  get to() { return this.ends[1].join(); } set to(v) { if (v) this.spans(this.ends[0], v.split(',').map(Number)); }
  static keep = ['x', 'y', 'w', 'h', 'turn', 'radius', 'focusX', 'focusY', 'inner', 'pivotX', 'pivotY', 'letters'];
  get value() { return Object.fromEntries([...ProBox.keep, ...(this.line ? ['startCorner'] : [])].map((k) => [k, this[k]])); }
  get stage() { return this.closest('pro-stage'); }
  // Several of its numbers at once. Its letters go along where it holds words.
  set(v, letters) {
    // A turned arrow is one between two other places.
    if (this.line && v.turn) { const { width: W, height: H } = this.stage.rect, b = spot({ ...this.value, ...v }, W, H), [u, w] = [Number(this.startCorner.includes('e')), Number(this.startCorner.includes('s'))], at = (m, n) => { const [x, y] = pointOf(b, m, n); return [x / W * 100, y / H * 100]; }; this.spans(at(u, w), at(1 - u, 1 - w)); return; }
    Object.assign(this, v); if (letters !== undefined && this.isText) this.letters = places(letters, 2); if (this.isText) this.draw();
  }
  restore(v) { Object.assign(this, v); this.emit('input', { value: this.value }); }
  told(from) { const to = this.value; if (Object.keys(to).some((k) => to[k] !== from[k])) this.emit('change', { from, to }); }

  build() {
    this.shadowRoot.innerHTML = `<div class="in"><slot></slot><div class="words" hidden></div><div class="away" hidden>${signOf('missing')}<span></span></div><div class="veil"></div><svg class="ink" aria-hidden="true"></svg></div><div class="line"></div><div class="grips">${gripsHtml('turn', ...Object.keys(GRIPS), 'radius', 'pivot', 'from', 'to')}</div><span class="tag"></span><span class="number"></span><div class="note" hidden><slot name="note"></slot></div>`;
    this.tabIndex = 0; this.setAttribute('role', 'button');
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => this.draw());
    // Its picture says its own size only once it is there.
    for (const t of ['load', 'loadedmetadata']) this.addEventListener(t, () => this.draw(), true);
  }

  // Inside it --------------------------------------------------------------
  get picture() { return this.querySelector('img, video, canvas, svg'); }
  get natural() { const p = this.picture, v = p?.viewBox?.baseVal, w = p?.naturalWidth || p?.videoWidth || v?.width || (p?.localName === 'canvas' && p.width), h = p?.naturalHeight || p?.videoHeight || v?.height || (p?.localName === 'canvas' && p.height); return w && h ? w / h : null; }
  // Its picture's place and size in a box of w by h, and the numbers for such a place.
  insideOf(w, h) { const r = this.natural ?? w / h, W = Math.max(w, h * r) * this.inner / 100, H = W / r; return { x: -(W - w) * this.focusX / 100, y: -(H - h) * this.focusY / 100, w: W, h: H }; }
  setInside(w, h, p) {
    const least = Math.max(w, h * p.w / p.h), W = Math.max(p.w, least), H = W * p.h / p.w, at = (x, over) => (over < 0.01 ? 50 : places(clamp(-x / over * 100, 0, 100), 2));
    this.inner = places(clamp(W / least * 100, 100, 5000), 2); this.focusX = at(p.x, W - w); this.focusY = at(p.y, H - h);
    this.emit('input', { value: this.value });
  }
  zoomInside(by, x, y, dx = 0, dy = 0) {
    const r = this.stage.rect, b = spot(this.value, r.width, r.height), p = this.insideOf(b.w, b.h), [cx, cy] = pointOf(b, 0.5, 0.5), [lx, ly] = turned(x - r.x - cx, y - r.y - cy, -b.turn), [mx, my] = turned(dx, dy, -b.turn), least = Math.max(b.w, b.h * p.w / p.h), k = Math.max(by, least / p.w), u = lx + b.w / 2, v = ly + b.h / 2;
    this.setInside(b.w, b.h, { x: u - (u - mx - p.x) * k, y: v - (v - my - p.y) * k, w: p.w * k, h: p.h * k });
  }
  // To its words, or to its picture. False when it has neither.
  goIn() {
    if (this.locked) return false;
    if (this.isText) { this.write(); return true; }
    if (!this.picture) return false;
    this.before = this.value; this.crop = true; this.focus(softly);
    tell('The picture inside. Enter keeps it, Escape puts it back');
    return true;
  }
  goOut(keep) { const from = this.before; this.crop = false; this.before = null; if (!from) return; if (keep) this.told(from); else this.restore(from); }
  write() {
    const el = this.$('.words'), from = this.words;
    if (el.hasAttribute('contenteditable')) return;
    this.$('.grips').hidden = true; // Nothing but the words is in the hand.
    editable(el, { label: `${this.label || 'Box'}, words`, close: (to) => { this.$('.grips').hidden = false; const back = to === null || to === from; if (!back) this.words = to; el.textContent = this.words; this.draw(); this.focus(softly); this.tells({ words: from }); } });
  }

  draw() {
    const stage = this.stage, ratio = stage?.ratio ?? 16 / 9, w = this.w * ratio, h = this.h, s = this.style, in_ = this.$('.in').style;
    if (this.crop && !this.before) this.before = this.value; else if (!this.crop) this.before = null;
    for (const k of ['x', 'y', 'w', 'h', 'turn', 'letters']) s.setProperty(`--${k}`, this[k]);
    s.setProperty('--px', `${this.pivotX}%`); s.setProperty('--py', `${this.pivotY}%`);
    // Percent of its shorter side, said as an ellipse, so it needs no pixels.
    const r = (this.radius ?? 0) * Math.min(w, h);
    s.setProperty('--round', r ? `${r / w}% / ${r / h}%` : '0'); s.setProperty('--rounds', this.radius ?? 0);
    in_.setProperty('--fx', `${this.focusX}%`); in_.setProperty('--fy', `${this.focusY}%`);
    const plain = !this.crop && this.inner === 100 && this.focusX === 50 && this.focusY === 50, p = this.insideOf(w, h), part = { '--cl': p.x / w, '--ct': p.y / h, '--cw': p.w / w, '--ch': p.h / h };
    for (const [k, v] of Object.entries(part)) if (plain) in_.removeProperty(k); else in_.setProperty(k, `${v * 100}%`);
    if (this.crop) { const [l, t, R, B] = [-p.x / p.w, -p.y / p.h, (w - p.x) / p.w, (h - p.y) / p.h].map((v) => `${v * 100}%`); this.$('.veil').style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l} ${t}, ${R} ${t}, ${R} ${B}, ${l} ${B}, ${l} ${t})`; }
    for (const k of Object.keys(GRIPS)) this.$(`.${k}`).style.cursor = cursorOf(k, this.turn);
    this.$('.radius').hidden = this.radius === null || this.isText; this.$('.pivot').classList.toggle('own', this.pivotX !== 50 || this.pivotY !== 50);
    const away = this.$('.away'); away.hidden = !this.missing; away.lastChild.textContent = wordsOf(this.missing, stateWord('missing')); this.$('slot').hidden = this.isText || Boolean(this.missing);
    this.drawWords(); this.drawTag(w, h, ratio);
    this.drawMark(stage); this.drawNote(w, h, ratio);
    // As its numbers are read on the stage: in pixels where the picture's are known.
    const read = (a, b, between = ', ') => `${stage?._built ? stage.length(a, 'x') : a}${between}${stage?._built ? stage.length(b, 'y') : b}`;
    const said = [nameOf(this), this.number && `number ${this.number}`, this.line ? `from ${read(...this.ends[0])} to ${read(...this.ends[1])}` : `x ${read(this.x, this.y, ', y ')}, ${read(this.w, this.h, ' by ')}`, this.turn && `turned ${say(this.turn)}`, this.locked && (this.why ? `locked, ${this.why}` : 'locked'), this.hiddenNow && 'not on the picture now', wordsOf(this.missing, stateWord('missing').toLowerCase()), this.proposed && 'proposed', this.changed && 'changed'].filter(Boolean).join(', ');
    this.setAttribute('aria-label', said); this.setAttribute('aria-pressed', this.selected);
    if (stage?._built && this.selected && !stage._due) { stage._due = true; queueMicrotask(() => { stage._due = false; stage.follow(); }); } // Once for all that change together.
  }
  drawMark(stage) {
    this.toggleAttribute('data-line', this.line); if (!this.mark) return;
    const { w: W, h: H } = stage?.pixels ?? { w: 1920, h: 1080 }, ink = this.$('.ink'), pts = this.line ? this.ends : [[this.x, this.y], [this.x + this.w, this.y + this.h]], [[a, b], [c, d]] = pts;
    ink.setAttribute('viewBox', `0 0 ${W} ${H}`); ink.innerHTML = `${this.line ? `<path class="hit" d="M${a / 100 * W} ${b / 100 * H}L${c / 100 * W} ${d / 100 * H}"/>` : ''}${inkOf(this.mark, pts, { color: this.color || 'var(--pro-record)', width: this.width, edge: this.edge }, W, H)}`;
    if (this.line) pts.forEach(([x, y], i) => Object.assign(this.$(i ? '.to' : '.from').style, { left: `${x > this.x ? 100 : 0}%`, top: `${y > this.y ? 100 : 0}%` }));
  }
  // Its number stands outside its first corner, or where an arrow begins. What is written about it stands
  // beside it where it covers least of the others, and never leaves the picture.
  drawNote(w, h, ratio) {
    const n = this.$('.number'), note = this.$('.note'), r = this.stage?.rect, s = this.style, o = round({ x: 0, y: 0, w, h, turn: this.turn, px: this.pivotX / 100, py: this.pivotY / 100 }), k = (r?.height ?? 400) / 100; n.textContent = this.number;
    if (this.number) { const [x, y] = this.line ? [this.startCorner.includes('e') ? 100 : 0, this.startCorner.includes('s') ? 100 : 0] : [o.x / w * 100, o.y / h * 100]; s.setProperty('--nx', `${x}%`); s.setProperty('--ny', `${y}%`); n.classList.toggle('in_', (this.x * ratio + o.x) * k < 24 || (this.y + o.y) * k < 24); }
    note.hidden = !this.querySelector(':scope > [slot=note]'); this._note = null; if (note.hidden || !r) return;
    const [W, H] = [r.width, r.height], b = { x: this.x * ratio * k + o.x * k, y: this.y * k + o.y * k, w: o.w * k, h: o.h * k }, { offsetWidth: nw, offsetHeight: nh } = note, gap = 8, x_ = clamp(b.x, 4, Math.max(4, W - nw - 4)), y_ = clamp(b.y, 4, Math.max(4, H - nh - 4));
    const fits = [[b.x + b.w + gap, y_], [b.x - nw - gap, y_], [x_, b.y + b.h + gap], [x_, b.y - nh - gap], ...(this.number ? [[x_, b.y - nh - 24]] : [])].filter(([l, t]) => l >= 4 && t >= 4 && l + nw <= W - 4 && t + nh <= H - 4), all = this.stage.boxes.filter((x) => x !== this && !x.hidden && !x.locked).flatMap((x) => [[x.x * W / 100 - 12, x.y * H / 100 - 12, x.w * W / 100 + 24, x.h * H / 100 + 24], x._note]).concat([this.number && [b.x - 28, b.y - 28, 28, 28]]).filter(Boolean);
    const lost = ([l, t]) => all.reduce((n, [x, y, w_, h_]) => n + Math.max(0, Math.min(l + nw, x + w_) - Math.max(l, x)) * Math.max(0, Math.min(t + nh, y + h_) - Math.max(t, y)), 0);
    const [x, y] = this._note = [...(fits.map((at) => ({ at, by: lost(at) })).sort((p, q) => p.by - q.by)[0]?.at ?? [x_, clamp(b.y + b.h - nh - gap, 4, Math.max(4, H - nh - 4))]), nw, nh];
    note.style.left = `${x - this.x * ratio * k}px`; note.style.top = `${y - this.y * k}px`;
  }
  // A box of words is as high as its words.
  drawWords() {
    const el = this.$('.words'), all = this.stage?.rect.height;
    el.hidden = !this.isText;
    if (!this.isText) return;
    if (!el.hasAttribute('contenteditable') && el.textContent !== this.words) el.textContent = this.words;
    const h = all ? places(el.offsetHeight / all * 100, 2) : 0;
    if (h && Math.abs(h - this.h) > 0.05) { this.h = h; this.style.setProperty('--h', h); }
  }
  // The name stands over the top edge, also of a turned box, and is itself never turned.
  drawTag(w, h, ratio) {
    const el = this.$('.tag'), o = round({ x: 0, y: 0, w, h, turn: this.turn, px: this.pivotX / 100, py: this.pivotY / 100 }), top = this.y + o.y, H = this.stage?.rect.height ?? 400;
    // A locked one that is pressed says why it stays.
    const says = this.locked && this.selected && this.why; el.innerHTML = says ? `${icon('lock')}${esc(this.why)}` : esc(this.tag || this.label || (this.locked ? this.why : '')); el.classList.toggle('on', Boolean(this.tag || says) || this.changed); el.classList.toggle('changed', this.changed); if (!el.textContent) el.classList.remove('on');
    // One that is wider than its box would lie over the others, so it waits until the box is chosen or pointed at.
    el.classList.remove('wide'); const wide = this.w / 100 * (this.stage?.rect.width ?? 1e4); el.classList.toggle('wide', !this.line && el.offsetWidth > wide); el.style.setProperty('--wide', `${wide}px`);
    el.classList.toggle('low', top / 100 * H < 18);
    el.style.setProperty('--tx', `${Math.max(o.x, -this.x * ratio) / w * 100}%`); el.style.setProperty('--ty', `${Math.max(o.y, -this.y) / h * 100}%`);
  }
}

// Points that the arrows move: one stop for Tab, and the Page keys go from one to
// the next.
const pages = (e, all, i) => { const by = { PageDown: 1, PageUp: -1 }[e.key]; if (!by) return false; all[(i + by + all.length) % all.length].focus(); return true; };

// The way a box goes over the picture, laid by its middle: `x,y,seconds` for each
// place it passes.
export class ProPath extends ProElement {
  static props = { points: '20,50,0 80,50,2', eases: false, for: '', time: null, ghosts: 0, label: 'Path', disabled: false };
  static says = 'The way something goes over the picture, and when it is where.';
  static help = { mouse: [['Drag a key', 'Moves that place'], ['Double-click the line', 'Adds a key'], ['← → ↑ ↓', 'Move it, with ⌥ earlier and later'], ['Delete', 'Takes the key out'], ['Page Down', 'Goes to the next key']], finger: [['Drag a key', 'Moves that place'], ['Double-tap the line', 'Adds a key']] };
  static css = sheet(`
    :host { position: absolute; inset: 0; z-index: 4; pointer-events: none; } svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; } path { fill: none; vector-effect: non-scaling-stroke; stroke-linecap: round; }
    .edge { stroke: var(--pro-over-edge); stroke-width: 3; opacity: .6; } .line { stroke: var(--pro-over); stroke-width: 1; } .dots { stroke: var(--pro-over); stroke-width: 4; } .dark { stroke: var(--pro-over-edge); stroke-width: 6; opacity: .6; } .hit { stroke: transparent; stroke-width: 16; pointer-events: var(--pro-hit, stroke); cursor: copy; }
    button { position: absolute; width: var(--pro-grip); height: var(--pro-grip); translate: -50% -50%; cursor: move; pointer-events: var(--pro-hit, auto); touch-action: none; } button::after { content: ""; position: absolute; inset: calc(50% - 4.500u); rotate: 45deg; background: var(--pro-over); border: 1px solid var(--pro-over-edge); } button:focus::after { background: var(--pro-accent); outline: 1px solid light-dark(var(--pro-over), var(--pro-over-edge)); } button:focus-visible { outline: none; } button:focus-visible::after { outline: 2px solid var(--pro-accent); outline-offset: 2px; box-shadow: 0 0 0 5px light-dark(var(--pro-over), var(--pro-over-edge)); }
    .ghost { position: absolute; translate: -50% -50%; outline: 1px dashed var(--pro-over); box-shadow: 0 0 0 1px color-mix(in srgb, var(--pro-over-edge) 60%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--pro-over-edge) 60%, transparent); } .ghosts .ghost { opacity: .5; } :host([disabled]) button { display: none; } :host([disabled]) .hit { pointer-events: none; }
  `);
  get list() { return this.points.trim().split(/\s+/).map((p) => p.split(',').map(Number)); }
  set list(v) { this.points = v.map((p) => p.map((n) => places(n, 3)).join(',')).join(' '); }
  // It moves with the clock, so it is placed and nothing is drawn again.
  get time() { return this._p.time; }
  set time(v) { this._p.time = v === null || v === '' ? null : Number(v); this.goesTo(); }
  get stage() { return this.closest('pro-stage'); }
  get box() { const s = this.stage; return (this.for && s?.boxes.find((b) => b.id === this.for)) || s?.chosen || s?.boxes[0] || null; }
  get handled() { return this.points; }
  // Where it is at a time.
  at(t) {
    const l = this.list, i = Math.max(0, l.findLastIndex((p) => p[2] <= t)), a = l[i], b = l[i + 1] ?? a;
    let u = b === a ? 0 : clamp((t - a[2]) / (b[2] - a[2]), 0, 1);
    if (this.eases) u = u * u * (3 - 2 * u);
    return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u };
  }
  build() {
    this.shadowRoot.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="edge"/><path class="line"/><path class="dark"/><path class="dots"/><path class="hit"/></svg><div class="ghosts"></div><div class="ghost now" hidden></div><div class="keys"></div>';
    let act = null; const key = (g) => g.path.find((n) => n.dataset?.i)?.dataset.i;
    drag(this, {
      swipe: (g) => (key(g) ? null : 'both'),
      start: (g) => { if (this.disabled) return false; const i = key(g); act = i === undefined ? null : { i: Number(i), from: this.points, list: this.list, r: this.stage.rect }; if (act) { this._run?.end(); this.now = act.i; this.draw(); this.keysOf[act.i].focus(softly); } return undefined; },
      move: (g) => {
        if (!act) return;
        this.take();
        const { i, r } = act, l = act.list.map((p) => [...p]);
        let [x, y] = [l[i][0] + g.dx / r.width * 100, l[i][1] + g.dy / r.height * 100];
        for (const [axis, v] of [['x', x], ['y', y]]) { const hit = g.free || !this.stage.snap ? null : this.stage.nearest(axis, [v], [...this.stage.lines(axis, [this.box]), ...l.filter((_, k) => k !== i).map((p) => p[axis === 'x' ? 0 : 1])]); this.stage.shows(axis, hit?.l); if (axis === 'x') x += hit?.by ?? 0; else y += hit?.by ?? 0; }
        l[i][0] = x; l[i][1] = y; this.list = l;
        readout.at(g, this.says(l[i]), Math.min(g.y, r.y + y / 100 * r.height) - HALF); this.emit('input', { value: this.points });
      },
      end: () => { if (!act) return; this.stage.tidy(); this.told(act.from); this.leave(); },
      cancel: () => { if (!act) return; this.stage.tidy(); this.restore(act.from); this.leave(); },
      double: (g) => { if (!act) this.adds(g.x0, g.y0); }, option: () => false,
    });
    this.addEventListener('keydown', (e) => {
      const i = Number(e.composedPath()[0].dataset?.i), l = this.list, from = this.points, n = e.shiftKey ? 0.1 : 1, d = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
      if (Number.isNaN(i) || this.disabled) return;
      // The stage would take them for what is chosen there.
      const out = /^(Delete|Backspace)$/.test(e.key);
      if (out && l.length < 3) tell('A path has at least two places');
      if ((out && l.length < 3) || (d && (e.metaKey || e.ctrlKey))) { e.preventDefault(); e.stopPropagation(); return; }
      if (e.metaKey || e.ctrlKey) return;
      if (d && e.altKey) l[i][2] = clamp(l[i][2] + d[0] / 10, l[i - 1]?.[2] ?? 0, l[i + 1]?.[2] ?? Infinity);
      else if (d) { l[i][0] += d[0]; l[i][1] += d[1]; } else if (out) l.splice(i, 1); else if (!pages(e, this.keysOf, i)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key.startsWith('Page')) return;
      this.list = l; this.now = Math.min(i, l.length - 1); this.draw(); this.keysOf[this.now].focus();
      if (d) this.run(from, (was) => this.told(was));
      if (from !== this.points) this.emit('input', { value: this.points }); if (!d) this.told(from);
    });
    this.addEventListener('focusin', (e) => { const i = Number(e.composedPath()[0].dataset?.i); if (!Number.isNaN(i) && i !== this.now) { this.now = i; this.draw(); } });
  }
  get keysOf() { return [...this.$('.keys').children]; }
  says([x, y, t]) { const s = this.stage; return `X ${s ? s.length(x, 'x') : places(x)}  Y ${s ? s.length(y, 'y') : places(y)}   ${t.toFixed(1)} s`; }
  adds(x, y) {
    const r = this.stage.rect, l = this.list, from = this.points, end = l.at(-1)[2];
    let best = { far: Infinity };
    for (let k = 0; k <= 400; k += 1) { const t = l[0][2] + (end - l[0][2]) * k / 400, p = this.at(t), far = Math.hypot(r.x + p.x / 100 * r.width - x, r.y + p.y / 100 * r.height - y); if (far < best.far) best = { far, t, p }; }
    if (best.far > 12) return;
    this.list = [...l, [best.p.x, best.p.y, best.t]].sort((a, b) => a[2] - b[2]);
    this.now = this.list.findIndex((p) => p[2] === places(best.t, 3)); this.draw(); this.keysOf[this.now].focus(softly); this.emit('input', { value: this.points }); this.told(from);
  }
  told(from) { if (from !== this.points) this.emit('change', { from, to: this.points }); }
  restore(v) { this.points = v; this.emit('input', { value: v }); }
  goesTo() {
    const el = this._built && this.$('.now'), b = this.box;
    if (!el) return;
    el.hidden = this.time === null || !b;
    if (el.hidden) return;
    this.lays(el, b, this.time);
  }
  lays(el, b, time) { const p = this.at(time); Object.assign(el.style, { left: `${p.x}%`, top: `${p.y}%`, width: `${b.w}%`, height: `${b.h}%`, rotate: `${b.turn}deg` }); }
  // As many of it at equal times: where they stand close it goes slowly.
  drawGhosts(l) {
    const box = this.$('.ghosts'), b = this.box, n = b ? this.ghosts : 0; box.innerHTML = '<div class="ghost"></div>'.repeat(n);
    [...box.children].forEach((el, i) => this.lays(el, b, l[0][2] + (l.at(-1)[2] - l[0][2]) * (n > 1 ? i / (n - 1) : 0.5)));
    // They are as large as the box is, so they follow it.
    if (this._of !== b) { unwatch(this._of, this._again); this._of = b; this._again ??= () => this.touch(); if (n) watch(b, this._again); }
  }
  draw() {
    const l = this.list, way = l.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(''), box = this.$('.keys'), dots = [];
    for (const c of ['edge', 'line', 'hit']) this.$(`.${c}`).setAttribute('d', way);
    // A dot for every tenth of a second: far apart is fast. It has a length, since WebKit draws one of none as large as the picture is stretched.
    const long = l.at(-1)[2] - l[0][2], each = Math.max(0.1, long / 400);
    for (let t = l[0][2]; t <= l.at(-1)[2] + 1e-6; t += each) { const p = this.at(t); dots.push(`M${places(p.x, 2)} ${places(p.y, 2)}h.01`); }
    for (const c of ['dots', 'dark']) this.$(`.${c}`).setAttribute('d', dots.join(''));
    while (box.children.length > l.length) box.lastChild.remove();
    while (box.children.length < l.length) { const b = document.createElement('button'); b.setAttribute('role', 'slider'); box.append(b); }
    this.now = clamp(this.now ?? 0, 0, l.length - 1);
    this.keysOf.forEach((b, i) => { b.dataset.i = i; b.style.left = `${l[i][0]}%`; b.style.top = `${l[i][1]}%`; b.tabIndex = i === this.now ? 0 : -1; b.setAttribute('aria-label', `Key ${i + 1} of ${l.length}`); b.setAttribute('aria-valuenow', l[i][0]); b.setAttribute('aria-valuetext', this.says(l[i])); });
    this.drawGhosts(l); this.goesTo(); this.setAttribute('role', 'group'); this.setAttribute('aria-label', named(this));
  }
}

const LOW = -0.6, HIGH = 1.6; // The room an ease has above and below.

// A level that changes over time, an envelope, a curve of colours, or an ease:
// points and the line through them.
// What the two arms of an ease are, for a screen reader.
const ARMS = ['How it leaves the start', 'How it arrives at the end'];
export class ProCurve extends ProElement {
  static props = { label: '', points: '0,0 1,1', min: 0, max: 1, length: 1, step: 0.01, unit: '', lines: 4, disabled: false, why: '', mode: 'line', smooth: false, snap: false, presets: '', channel: '', now: null, readonly: false, default: '', mixed: false, said: '' };
  static says = 'A line through points that are dragged.';
  static help = {
    mouse: [['Press the line and pull', 'Adds a point'], ['Double-click', 'Adds a point, or takes one away'], ['Drag a point', 'Moves it, with ⌘ free of the grid'], ['Drag beside the line', 'Chooses several'], ['⌥ click', 'Back to how it began'], ['Page Down', 'Goes to the next point'], ['Enter', 'Types its two numbers'], ['H', 'Holds until the next point']],
    finger: [['Drag a point', 'Moves it'], ['Double-tap', 'Adds a point, or takes one away']],
  };
  static css = sheet(`
    :host { display: block; } .head { display: flex; gap: 4u; height: var(--pro-small); align-items: center; } .head .label { flex: 1; min-width: 0; } .which { font-size: var(--pro-label-size); }
    .nums { position: relative; min-width: 24u; height: 100%; padding: 0 4u; border-radius: var(--pro-radius); cursor: text; color: var(--pro-muted); } .nums:empty { display: none; } .nums input { position: absolute; right: 0; top: 0; height: 100%; width: max(100%, 96u); border: 0; padding: 0 4u; text-align: right; background: var(--pro-field); box-shadow: inset 0 0 0 1px var(--pro-accent); border-radius: var(--pro-radius); color: var(--pro-text); font: var(--pro-type-size)/1 var(--pro-figures); outline: none; -webkit-user-select: text; user-select: text; } .nums input.wrong { color: var(--pro-danger); box-shadow: inset 0 0 0 1px var(--pro-danger); } @hover { .nums:hover { background: var(--pro-raised); } } :host([held]) .nums { color: var(--pro-text); }
    /* What takes a point in the corner reaches over the arrow, and a press on what is drawn of the arrow is the arrow's. */
    .dot { position: relative; isolation: auto; display: grid; place-items: center; width: 16u; height: 16u; margin-right: 4u; color: var(--pro-accent); } .dot .icon { position: relative; z-index: 2; width: 12u; height: 12u; } .dot::after { content: ""; position: absolute; z-index: 0; inset: calc((16u - var(--pro-grip)) / 2) -4u; }
    .area { position: relative; height: var(--pro-curve-height, 96u); background: var(--pro-sunken); border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); cursor: crosshair; touch-action: pan-x pan-y; container-type: inline-size; }
    svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; } path { vector-effect: non-scaling-stroke; } .grid { stroke: var(--pro-line); } .grid .ends { stroke: var(--pro-edge); } .way, .others path { fill: none; stroke: var(--c, var(--pro-accent)); stroke-width: 2; } .others path { opacity: .34; stroke-width: 1.5; } .under { fill: var(--pro-accent-soft); } .behind { fill: var(--pro-text); opacity: .18; } .arms { stroke: var(--pro-edge); fill: none; }
    /* What a point is taken by stays by the edge, or the page would be wider than its window for it. The dot is where the point is. */
    .p { --at: clamp(var(--pro-grip) / 2 - 8u, var(--x) * 1cqw, 100cqw + 8u - var(--pro-grip) / 2); position: absolute; left: var(--at); width: var(--pro-grip); height: var(--pro-grip); translate: -50% -50%; border-radius: 50%; cursor: move; touch-action: none; } .p::after, .ghost { content: ""; position: absolute; width: 10u; height: 10u; translate: -50% -50%; border-radius: 50%; background: var(--pro-panel); border: 2px solid var(--c, var(--pro-accent)); } .p::after { left: calc(50% + var(--x) * 1cqw - var(--at)); top: 50%; } .p.at { z-index: 1; } .p.on::after { background: var(--pro-text); } .p.hold::after { border-radius: 1px; } @hover { .p:hover::after { background: var(--pro-text); } } .p:focus-visible { outline: none; } .p:focus-visible::after { outline: 2px solid var(--pro-accent); outline-offset: 1px; }
    .ghost { opacity: .7; pointer-events: none; } .now { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--pro-text); pointer-events: none; } .now i { position: absolute; left: -3u; width: 7u; height: 7u; translate: 0 -50%; border-radius: 50%; background: var(--pro-text); } .now.runs { background: none; }
    .sweep { position: absolute; border: 1px solid var(--pro-accent); background: var(--pro-accent-soft); pointer-events: none; }
    .said { margin-top: 4u; font-size: var(--pro-label-size); color: var(--pro-muted); } .said:empty { display: none; }
    .presets { display: flex; flex-wrap: wrap; gap: 4u; margin-top: 4u; } .presets:empty { display: none; } .presets button { width: 40u; height: max(28u, var(--pro-least)); padding: 5u; border-radius: var(--pro-radius); box-shadow: inset 0 0 0 1px var(--pro-edge); } .presets svg { position: static; } .presets path { fill: none; stroke: var(--pro-muted); stroke-width: 1.5; } @hover { .presets button:hover { box-shadow: inset 0 0 0 1px var(--pro-text); } } .presets [aria-pressed=true] { background: var(--pro-accent-soft); box-shadow: inset 0 0 0 2px var(--pro-accent); } .presets [aria-pressed=true] path { stroke: var(--pro-text); }
    :host([disabled]) .presets button { background: none; box-shadow: inset 0 0 0 1px var(--pro-line); } :host([disabled]) .presets [aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--pro-off); } :host([disabled]) .presets path { stroke: var(--pro-off); }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) .area, :host([disabled]) .p { cursor: default; } :host([disabled]) .way { stroke: var(--pro-off); } :host([disabled]) .p::after { border-color: var(--pro-off); } :host([disabled]) .under { opacity: .3; } :host([mixed]) .way { stroke-dasharray: 3 4; } :host([mixed]) .under { opacity: 0; }
    :host([readonly]) { width: 48u; height: 24u; } :host([readonly]) :is(.head, .ps, .presets, .said, .grid, .arms, .now) { display: none; } :host([readonly]) .area { height: 100%; border: 0; background: none; cursor: inherit; pointer-events: none; } :host([readonly]) .way { stroke-width: 1.5; }
  `);
  get ease() { return this.mode === 'ease'; }
  get list() { return this.points.trim().split(/\s+/).map((p) => p.split(',').map((n) => (n === 'hold' ? 1 : Number(n)))); }
  set list(v) { this.points = v.map(([x, y, hold]) => `${places(x, 4)},${places(y, 4)}${hold ? ',1' : ''}`).join(' '); }
  // What an app draws beside it: numbers from 0 to 1, and several lines of which
  // one is worked on: [{ value, color, points }], with `channel` the value of that one.
  set behind(v) { this._behind = v; this.touch(); } get behind() { return this._behind ?? null; }
  set channels(v) { this._channels = v; this.touch(); } get channels() { return this._channels ?? null; }
  get one() { return this.channels?.find((c) => c.value === this.channel) ?? this.channels?.[0] ?? null; }
  // The place of the playhead. It moves with the clock, so nothing is drawn again.
  get now() { return this._p.now; }
  set now(v) { this._p.now = v === null || v === '' ? null : Number(v); if (this._built) this.goesTo(this._p.now); }
  get value() { return this.points; }
  get span() { return this.ease ? [LOW, HIGH, 1] : [this.min, this.max, this.length]; }
  get all() { return this.ease ? [[0, 0], ...this.list, [1, 1]] : this.list; }

  // The line's height at x, in every mode, so that an app draws and plays the same.
  at(x, l = this.all) {
    if (this.ease) {
      return x <= 0 || x >= 1 ? clamp(x, 0, 1) : bent([l[1][0], l[1][1], l[2][0], l[2][1]], x);
    }
    const i = clamp(l.findLastIndex((p) => p[0] <= x), 0, l.length - 1), a = l[i], b = l[i + 1];
    if (!b || a[2] || x <= a[0]) return a[1];
    const h = b[0] - a[0], t = (x - a[0]) / h;
    if (!this.smooth) return a[1] + (b[1] - a[1]) * t;
    const m = slopes(l);
    return (2 * t ** 3 - 3 * t * t + 1) * a[1] + (t ** 3 - 2 * t * t + t) * h * m[i] + (3 * t * t - 2 * t ** 3) * b[1] + (t ** 3 - t * t) * h * m[i + 1];
  }
  xy([x, y]) { const [lo, hi, long] = this.span; return [x / long * 100, 100 - (y - lo) / (hi - lo) * 100]; }
  way(l) {
    const q = l.map((p) => this.xy(p)), n = (v) => v.toFixed(2);
    if (this.ease) return `M${q[0].map(n)}C${q[1].map(n)} ${q[2].map(n)} ${q[3].map(n)}`;
    const m = this.smooth ? slopes(l) : null, [lo, hi, long] = this.span, k = -100 / (hi - lo);
    return q.map(([x, y], i) => {
      if (!i) return `M${n(x)} ${n(y)}`;
      const [px, py] = q[i - 1], h = (l[i][0] - l[i - 1][0]) / 3;
      if (l[i - 1][2]) return `H${n(x)}V${n(y)}`;
      return m ? `C${n(px + h / long * 100)} ${n(py + m[i - 1] * h * k)} ${n(x - h / long * 100)} ${n(y - m[i] * h * k)} ${n(x)} ${n(y)}` : `L${n(x)} ${n(y)}`;
    }).join('');
  }

  build() {
    this.shadowRoot.innerHTML = `<div class="head"><span class="label"></span><span class="which"></span><button class="nums number" tabindex="-1"></button><button class="dot" data-part="reset" tabindex="-1" title="Reset">${icon('reset')}</button></div>
      <div class="area"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="behind"/><g class="grid"></g><g class="others"></g><path class="under"/><path class="arms"/><path class="way"/></svg><i class="now" hidden><i></i></i><i class="ghost" hidden></i><div class="ps"></div><div class="sweep" hidden></div></div><div class="said"></div><div class="presets"></div>`;
    const area = this.$('.area'), ghost = this.$('.ghost'), sweep = this.$('.sweep');
    this.picked = new Set();
    let act = null, last = null;
    const place = (x, y) => { const r = area.getBoundingClientRect(), [lo, hi, long] = this.span; return [clamp((x - r.x - 1) / area.clientWidth, 0, 1) * long, hi - clamp((y - r.y - 1) / area.clientHeight, 0, 1) * (hi - lo)]; };
    // The point of the line that is under the pointer, within six pixels of it.
    const online = (x, y) => {
      if (this.ease || this.mixed) return null;
      const [t] = place(x, y), r = area.getBoundingClientRect(), W = area.clientWidth, H = area.clientHeight, long = this.span[2], l = this.all, px = (k) => { const [a, b] = this.xy([k, this.at(k, l)]); return [r.x + 1 + a / 100 * W, r.y + 1 + b / 100 * H]; };
      let far = Infinity;
      for (let k = -8; k <= 8; k += 1) { const a = px(clamp(t + k / W * long, 0, long)); far = Math.min(far, Math.hypot(a[0] - x, a[1] - y)); }
      return far <= 6 ? [t, this.at(t, l)] : null;
    };
    area.addEventListener('pointermove', (e) => { const at = e.pointerType === 'mouse' && !e.buttons && !this.disabled && e.composedPath()[0].dataset?.i === undefined && online(e.clientX, e.clientY); ghost.hidden = !at; if (at) { const [x, y] = this.xy(at); ghost.style.left = `${x}%`; ghost.style.top = `${y}%`; } });
    area.addEventListener('pointerleave', () => { ghost.hidden = true; });
    const add = (at) => { const l = [...this.list, at].sort((a, b) => a[0] - b[0]); this.list = l; const i = l.indexOf(at); this.at_ = i; this.picked = new Set([i]); return i; };
    const begin = (i, from, more) => {
      if (more) { if (this.picked.has(i)) this.picked.delete(i); else this.picked.add(i); } else if (!this.picked.has(i)) this.picked = new Set([i]);
      this.at_ = i; this.draw(); this.points_[i].focus(softly);
      return { i, from, list: this.list, mixed: this.mixed };
    };
    // The point that a press on the line made keeps the focus: the press itself would give it to nobody.
    area.addEventListener('mousedown', (e) => { if (act && !act.sweep) e.preventDefault(); });
    drag(area, {
      swipe: (g) => (g.path[0].dataset?.i ? null : 'both'),
      start: (g) => {
        if (this.refuses()) return false;
        this._run?.end(); ghost.hidden = true; last = act;
        const hit = g.path.some((n) => n.dataset?.i), i = hit ? this.closest_(g.x0, g.y0) : undefined, from = this.told_, line = !hit && !g.event.shiftKey && !g.event.altKey ? online(g.x0, g.y0) : null;
        if (hit) act = begin(i, from, g.event.shiftKey);
        else if (line) { this.take(); act = { ...begin(add(line), from), made: true }; this.says_(g, act.i); this.emit('input', { value: this.points }); } else act = { sweep: true, had: g.event.shiftKey ? new Set(this.picked) : new Set() };
        return undefined;
      },
      move: (g) => {
        if (act.sweep) return this.sweeps(act, g, sweep, area);
        this.take(); this.mixed = false;
        const [lo, hi, long] = this.span;
        this.moveBy(act, g.dx / area.clientWidth * long, -g.dy / area.clientHeight * (hi - lo), g);
        this.says_(g, act.i); this.emit('input', { value: this.points });
      },
      end: () => {
        readout.hide(); sweep.hidden = true;
        if (!act.sweep) { this.told(act.from); this.leave(); } else if (this.picked.size) { this.at_ = Math.min(...this.picked); this.draw(); this.points_[this.at_].focus(softly); } // So that keys move and take away what was chosen.
      },
      cancel: () => { readout.hide(); sweep.hidden = true; if (act.sweep) { this.picked = act.had; this.draw(); return; } this.restore(act.from); this.leave(); },
      click: (g) => {
        readout.hide();
        if (g.event.altKey && this.default) { if (act.from) this.points = act.from; this.leave(); this.reset(); return; }
        if (act.sweep) { this.picked = new Set(); this.draw(); return; }
        if (act.made) { this.told(act.from); this.leave(); } else if (!g.event.shiftKey) { this.picked = new Set([act.i]); this.draw(); }
      },
      option: () => false, // All of the line is set back by it, not one point.
      double: (g) => {
        // The first of the two presses may just have made this point.
        if (this.ease || last?.made) return;
        const from = this.told_;
        if (act.sweep) { const at = place(g.x0, g.y0); act = { ...begin(add(at), from) }; this.moveBy(act, 0, 0, g); this.emit('input', { value: this.points }); } else this.takeOut([act.i]);
        this.told(from);
      },
    });
    area.addEventListener('keydown', (e) => {
      const i = Number(e.target.dataset?.i), n = e.shiftKey ? 0.1 : 1, from = this.told_, [lo, hi, long] = this.span, s = this.ease ? 0.05 : this.step;
      if (Number.isNaN(i) || this.disabled || e.metaKey || e.ctrlKey || e.altKey) return;
      const d = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, n], ArrowDown: [0, -n] }[e.key];
      if (d) {
        if (!this.picked.has(i)) this.picked = new Set([i]);
        this.mixed = false; this.moveBy({ i, list: this.list }, d[0] * s * long, d[1] * s * (this.ease ? 1 : hi - lo), { free: true });
        this.run(from, (was) => this.told(was)); this.emit('input', { value: this.points });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !this.ease) { this.takeOut(this.picked.has(i) ? [...this.picked] : [i]); this.told(from); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.types(); return; } else if (e.key === 'h' && !this.ease) { const l = this.list; l[i][2] = l[i][2] ? 0 : 1; this.list = l; this.told(from); } else if (!pages(e, this.points_, i)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key.startsWith('Page')) return;
      this.draw(); this.says_(null, this.at_); this.points_[this.at_].focus();
    });
    area.addEventListener('focusin', (e) => { const i = Number(e.target.dataset?.i); if (!Number.isNaN(i) && i !== this.at_) { this.at_ = i; if (!this.picked.has(i)) this.picked = new Set([i]); this.draw(); } });
    this.$('.dot').addEventListener('click', () => { this.reset(); this.draw(); this.points_[this.at_]?.focus(softly); });
    this.$('.nums').addEventListener('click', () => this.types());
    this.$('.presets').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || this.refuses()) return; const from = this.told_; this.points = b.value; this.mixed = false; this.emit('input', { value: this.points }); this.told(from); });
  }
  get points_() { return [...this.$('.ps').children]; }
  // Where each of them is seen.
  get dots() { const a = this.$('.area'), r = a.getBoundingClientRect(); return this.list.map((p) => { const [x, y] = this.xy(p); return [r.x + 1 + x / 100 * a.clientWidth, r.y + 1 + y / 100 * a.clientHeight]; }); }
  // Of points on each other the one that was moved last, so it can be taken away again.
  closest_(x, y) { const far = this.dots.map(([a, b]) => Math.hypot(a - x, b - y)), least = Math.min(...far); return far[this.at_] <= least + 1.5 ? this.at_ : far.indexOf(least); }
  // What is told: the points, and of which line where there are several.
  get told_() { return this.mixed ? null : this.one ? { channel: this.one.value, points: this.points } : this.points; }

  // The points that are chosen, by so much. Each stays between its neighbours, and
  // the first and the last keep their ends.
  moveBy({ i, list }, dx, dy, { free }) {
    const l = list.map((p) => [...p]), [lo, hi, long] = this.span, all = this.picked.has(i) ? [...this.picked].sort((a, b) => a - b) : [i], r = this.$('.area');
    if (this.snap && !free) for (const [k, px, max] of [[0, r.clientWidth / long, long], [1, r.clientHeight / (hi - lo), hi - lo]]) {
      const base = k ? lo : 0, v = l[i][k] + (k ? dy : dx), near = base + Math.round((v - base) / max * this.lines) / this.lines * max;
      if (Math.abs(near - v) * px <= NEAR) { if (k) dy += near - v; else dx += near - v; }
    }
    if (!this.ease) for (const j of all) {
      const ends = j === 0 || j === l.length - 1, before = l[j - 1] && !this.picked.has(j - 1) ? l[j - 1][0] : -Infinity, after = l[j + 1] && !this.picked.has(j + 1) ? l[j + 1][0] : Infinity;
      dx = ends ? (all.length > 1 ? 0 : 0) : clamp(dx, before - l[j][0], after - l[j][0]);
    }
    for (const j of all) { l[j][0] = clamp(l[j][0] + dx, 0, long); l[j][1] = clamp(l[j][1] + dy, lo, hi); }
    this.at_ = i; this.list = l;
  }
  takeOut(which) { const l = this.list, out = which.filter((i) => i > 0 && i < l.length - 1); if (!out.length) { tell('The first and the last point stay'); return; } this.list = l.filter((_, i) => !out.includes(i)); this.at_ = Math.min(this.at_, this.list.length - 1); this.picked = new Set([this.at_]); this.emit('input', { value: this.points }); }
  sweeps(act, g, box, area) {
    const r = area.getBoundingClientRect(), [x1, x2] = [g.x0, g.x].sort((a, b) => a - b), [y1, y2] = [g.y0, g.y].sort((a, b) => a - b);
    box.hidden = false; Object.assign(box.style, { left: `${x1 - r.x}px`, top: `${y1 - r.y}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px` });
    this.picked = new Set(this.dots.map(([x, y], i) => (act.had.has(i) || (x >= x1 && x <= x2 && y >= y1 && y <= y2) ? i : -1)).filter((i) => i >= 0)); this.draw();
  }
  says_(g, i) { const t = this.say(...this.list[i]); this.$('.nums').textContent = t; if (g) { const [, y] = this.dots[i]; readout.at(g, t, y - units(this, 5)); } }
  // The numbers of the point that was last taken are typed here: `0.5, 0.8`.
  types() {
    const box = this.$('.nums'), i = this.at_ ?? 0;
    if (this.disabled || box.querySelector('input')) return;
    const f = document.createElement('input'), [x, y] = this.list[i];
    f.value = `${places(x, 3)}, ${places(y, 3)}`; f.setAttribute('aria-label', `Point ${i + 1}, type two numbers`); box.append(f); f.focus(); f.select();
    let done = false;
    // `0.5, 0.8`, `.5,.8` and `0,5 0,8` are all two numbers.
    const two = () => { const all = f.value.trim().replaceAll('−', '-'), l = all.split(/[,;]\s+|[;\s]+/), n = (l.length > 1 ? l : all.split(',')).map((x) => (x ? Number(x.replace(',', '.')) : NaN)); return n.length === 2 ? n : [NaN, NaN]; };
    const right = () => { const is = f.value.trim() === '' || !Number.isNaN(two()[0] + two()[1]); f.classList.toggle('wrong', !is); f.setAttribute('aria-invalid', !is); return is; };
    const close = (keep) => { if (done) return; done = true; const [a, b] = two(), from = this.told_, back = f.matches(':focus'); f.remove(); if (keep && !Number.isNaN(a + b)) { this.picked = new Set([i]); this.mixed = false; this.moveBy({ i, list: this.list }, a - x, b - y, { free: true }); this.emit('input', { value: this.points }); this.told(from); } if (back) this.points_[i]?.focus(); };
    f.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter' && right()) close(true); if (e.key === 'Escape') { e.preventDefault(); close(false); } }); f.addEventListener('blur', () => close(true)); f.addEventListener('input', right);
    for (const t of ['click', 'input', 'change']) f.addEventListener(t, (e) => e.stopPropagation());
  }
  say(x, y) { const f = (v) => minus(Math.round(v * 100) / 100); return `${f(x)}  ${f(y)}${this.unit && ` ${this.unit}`}`; }
  told(from) { const to = this.told_; if (JSON.stringify(from) !== JSON.stringify(to)) this.emit('change', { from, to }); }
  restore(v) { if (v === null) { this.mixed = true; this.emit('input', { value: null, mixed: true }); return; } if (v.points === undefined) this.points = v; else { this.channel = v.channel; this.channels.find((c) => c.value === v.channel).points = this.points = v.points; } this.mixed = false; this.emit('input', { value: this.points }); }
  reset() { if (this.disabled || !this.default) return; const from = this.told_; this.points = this.default; this.mixed = false; this.emit('input', { value: this.points }); this.told(from); }
  // A dot runs along it, once.
  play(seconds = 1) {
    if (calm()) return;
    let gone = 0; this.stops?.(); this.$('.now').classList.add('runs');
    this.stops = onFrame(this, (_, dt) => { gone += dt / 1000; const p = Math.min(1, gone / seconds); this.goesTo(p * this.span[2]); if (p === 1) { this.stops(); this.stops = null; setTimeout(() => { this.$('.now').classList.remove('runs'); this.goesTo(this.now); }, 200); } });
  }
  disconnectedCallback() { super.disconnectedCallback(); this.stops?.(); this.stops = null; }
  goesTo(x) { const el = this.$('.now'); el.hidden = x === null; if (x === null) return; const [l, t] = this.xy([x, this.at(x)]); el.style.left = `${l}%`; el.firstChild.style.top = `${clamp(t, 0, 100)}%`; }

  draw() {
    // The line that is worked on is the one the points are of.
    const one = this.one;
    if (one && this._one !== one) { this._one = one; this.points = one.points; } else if (one) one.points = this.points;
    const l = this.list, all = this.all, way = this.way(all), base = this.xy([0, this.ease ? 0 : Math.max(this.min, Math.min(this.max, this.min))])[1];
    this.style.setProperty('--c', tint(one?.color));
    this.$('.said').textContent = this.said; describe(this, this.said);
    this.$('.label').textContent = this.label; this.$('.way').setAttribute('d', way); this.$('.under').setAttribute('d', this.ease || one ? '' : `${way}L100 ${base}L0 ${base}Z`);
    setHtml(this.$('.others'), (this.channels ?? []).filter((c) => c !== one).map((c) => `<path data-css="--c:${esc(tint(c.color))}" d="${this.way(c.points.trim().split(/\s+/).map((p) => p.split(',').map(Number)))}"/>`).join(''));
    const b = this.behind; this.$('.behind').setAttribute('d', b?.length ? `M0 100${Array.from(b, (v, i) => `L${(i / b.length * 100).toFixed(2)} ${(100 - v * 100).toFixed(1)}H${((i + 1) / b.length * 100).toFixed(2)}`).join('')}V100Z` : '');
    const ys = this.ease ? [this.xy([0, 0])[1], this.xy([0, 1])[1]] : [];
    this.$('.grid').innerHTML = Array.from({ length: this.lines - 1 }, (_, i) => { const p = (i + 1) / this.lines * 100; return `<path d="${this.ease ? '' : `M0 ${p}H100`}M${p} 0V100"/>`; }).join('') + ys.map((y) => `<path class="ends" d="M0 ${y}H100"/>`).join('');
    const q = all.map((p) => this.xy(p)); this.$('.arms').setAttribute('d', this.ease ? `M${q[0]}L${q[1]}M${q[3]}L${q[2]}` : '');
    this.drawPoints(l); this.drawPresets(); this.goesTo(this.now);
    this.$('.dot').hidden = !this.default || this.default === this.points || this.disabled;
    // An `aria-label` of the page says more than the name that is drawn, so only what was written here gives way to it.
    const given = this.getAttribute('aria-label'); if (given !== this._named) this._given = given;
    this._named = this._given || named(this);
    this.setAttribute('role', 'group'); this.setAttribute('aria-label', this._named); this.setAttribute('aria-disabled', this.disabled);
  }
  drawPoints(l) {
    const ps = this.$('.ps'), nums = this.$('.nums'); this.at_ = clamp(this.at_ ?? 0, 0, l.length - 1);
    while (ps.children.length > l.length) ps.lastChild.remove();
    while (ps.children.length < l.length) { const b = document.createElement('button'); b.setAttribute('role', 'slider'); ps.append(b); }
    [...ps.children].forEach((b, i) => {
      const [x, y] = this.xy(l[i]);
      b.dataset.i = i; b.style.setProperty('--x', x); b.style.top = `${y}%`; b.className = `p${i === this.at_ ? ' at' : ''}${this.picked?.has(i) ? ' on' : ''}${l[i][2] ? ' hold' : ''}`; b.hidden = this.mixed;
      this.standing(b); if (i !== this.at_) b.tabIndex = -1;
      for (const [k, v] of Object.entries({ label: this.ease ? ARMS[i] : `Point ${i + 1} of ${l.length}`, valuenow: l[i][1], valuemin: this.span[0], valuemax: this.span[1], valuetext: `${this.say(...l[i])}${l[i][2] ? ', holds' : ''}` })) b.setAttribute(`aria-${k}`, v);
    });
    if (!nums.querySelector('input') && !this.held) nums.textContent = this.mixed ? 'Mixed' : this.picked?.size === 1 ? this.say(...l[this.at_]) : this.picked?.size ? `${this.picked.size} points` : '';
  }
  // `Ease:.25,.1,.25,1 Slow end:0,0,.2,1`
  get kinds() { return [...this.presets.matchAll(/\s*([^:]+):([-\d.,]+)/g)].map(([, name, n]) => { const v = n.split(',').map(Number); return { name, points: `${v[0]},${v[1]} ${v[2]},${v[3]}` }; }); }
  drawPresets() {
    const all = this.kinds, box = this.$('.presets'), here = this.list.map((p) => p.join(',')).join(' '), now = all.find((k) => k.points === here), html = all.map((k) => `<button value="${k.points}" title="${esc(k.name)}" aria-label="${esc(k.name)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100C${k.points.split(' ').map((p) => { const [x, y] = p.split(',').map(Number); return `${x * 100} ${100 - y * 100}`; }).join(' ')} 100 0"/></svg></button>`).join('');
    if (box.kept !== html) { box.kept = html; box.innerHTML = html; }
    for (const b of box.children) { b.setAttribute('aria-pressed', b.value === now?.points); b.disabled = this.disabled; }
    this.$('.which').textContent = all.length ? now?.name ?? 'Custom' : '';
  }
}
// Slopes at the points of a curve that never goes past them (Fritsch and Carlson).
function slopes(l) {
  const n = l.length, d = l.slice(1).map((p, i) => (p[0] - l[i][0] > 1e-9 ? (p[1] - l[i][1]) / (p[0] - l[i][0]) : 0));
  const m = l.map((_, i) => (i === 0 ? d[0] ?? 0 : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  d.forEach((v, i) => { if (!v) { m[i] = m[i + 1] = 0; return; } const a = m[i] / v, b = m[i + 1] / v, s = a * a + b * b; if (s > 9) { m[i] = 3 / Math.sqrt(s) * a * v; m[i + 1] = 3 / Math.sqrt(s) * b * v; } });
  return m;
}

waits(ProStage, (s) => s._built && s.clientWidth > 0 && s.clientHeight > 0, { all: ['zoomTo', 'viewTo'], each: ['zoomBy'] });
ProStage.define('pro-stage'); ProBox.define('pro-box'); ProPath.define('pro-path'); ProCurve.define('pro-curve');
