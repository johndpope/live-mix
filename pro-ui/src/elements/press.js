// What is pressed or chosen: buttons, switches, segments, selects, menus.
import { ProElement, sheet, esc, named, reach, setHtml, wordsOf, describe, inState } from '../core/element.js';
import { passOn } from '../core/aria.js';
import { drag, hold, noClick } from '../core/gesture.js';
import { float, deepActive } from '../core/float.js';
import { byTab, isKeys, keyOf, onlyShown, spell, typing } from '../core/keys.js';
import { up } from '../core/tree.js';
import { icon } from '../core/icons.js';
import { rank } from '../core/rank.js';
import { nextOf } from '../core/roving.js';
import { reveal } from '../core/scroll.js';
import { sized } from '../core/sized.js';
import { middleCut, tell } from '../core/text.js';
import { pressed } from '../core/tint.js';
import { clamp } from '../core/value.js';
import { byHand, isPress, softly, takesKeys, takesSpace } from '../core/press.js';
import { rowCss, labelHtml } from './numbers.js';
import { signCss, listCss, TURN, lead, dotsHtml, signOf, stateSign, lineHtml, nameHtml, hasLead, walker, flip, unflip, may, posts, sure, unsure, repeats, onPress, onTool, toolKey, useTool, choices, choiceKeys, ownWords, OPTION_WORDS, drawName, setText, senderOf, sends } from './lines.js';
import { stateColour, stateMark, stateWord } from './state.js';
import { looksIn, rules, stops } from './helpers.js';

const TAP = 200; // Milliseconds: shorter is a tap, longer was held.
const MORE = 280; // Held this long, a button with more behind it opens that.
const LENT = 250; // Held longer, a choice is only lent.

// A quiet button with a word is drawn as any other in a bar, which says so by `--pro-quiet: 100%`, and elsewhere it is bare.
// Under the pointer it has some of its own ink behind it, which is seen on any ground: `--pro-quiet-over`.
const QUIET_OVER = 'var(--pro-quiet-over)';
// In one frame with others it begins with a line where two that are filled stand beside each other. The group says where.
const JOINT = 'linear-gradient(var(--pro-raised) 0 0) var(--pro-joint, 0 0 / 0 0) no-repeat';
const inBar = (colour, or = 'transparent') => `color-mix(in srgb, var(--pro-${colour}) var(--pro-quiet, 0%), ${or})`;

// The words an app wrote in a button, without those of the menu that hangs behind it. The name of a drawing is none of them.
const SIGN = 'svg, img, picture, canvas, video, pro-icon', textOf = (n) => (n.nodeType === 8 || n.matches?.('svg, style, script') ? '' : n.querySelector?.('svg, style, script') ? [...n.childNodes].map(textOf).join('') : n.textContent);
// A dot or a swatch that only a stylesheet draws is an empty box to us, and a drawing like the others.
const DRAWN = `${SIGN}, pro-state, span:empty, i:empty`;
const wordsIn = (b) => [...b.childNodes].filter((n) => !n.slot).map(textOf).join('').trim();
// Whether it drew something in it. Beside an icon of ours only what is surely a drawing counts.
const drawsIn = (b, own) => [...b.children].some((n) => !n.slot && (n.matches(DRAWN) || n.querySelector(DRAWN) || (!own && !n.matches('style, script, template'))));
const boxesIn = (b) => [...b.children].some((n) => !n.slot && !n.matches(DRAWN) && n.querySelector(DRAWN));

// `press` is told once for every press that counts. `momentary` is down while a hand is
// on it, and tells `press` and `lift` as a pair whatever happens in between. `instant` presses as it goes down.
export class ProButton extends ProElement {
  static formAssociated = true;
  static focuses = true;
  static presses = 'button';
  static passes = true;
  static says = 'Does one thing, or stays down until it is pressed again.';
  static help = { mouse: [['Click', 'Does it'], ['Hold, or right-click', 'More', (el) => el.more]], finger: [['Tap', 'Does it'], ['Hold', 'More', (el) => el.more]] };
  // kind: plain, first, quiet, danger, cell. `toggle` makes it stay down. With `look="lamp"`
  // `lit` fills it and `on` is a ring in it. `kept` is there and off, `struck` is said and off.
  // `show-label` draws the label beside the icon, and `show-label="Split"` a shorter word for it.
  static props = {
    icon: '', kind: 'plain', toggle: false, on: false, disabled: false, why: '', label: '', keys: '', type: 'button', tone: '', value: '', size: '',
    busy: false, waiting: false, failed: '', done: '', lit: false, confirm: '', confirmFor: '', controlled: false, momentary: false, latch: false, instant: false, more: false,
    labelOn: '', iconOn: '', showLabel: false, note: '', count: null, dot: false, level: null, levelKind: 'meter', color: '', picture: '', look: '', kept: false, struck: false, dots: '',
  };
  static css = [signCss, sheet(`
    :host { display: inline-flex; align-items: center; position: relative; vertical-align: top; } :host([data-pro-stacked]) { align-items: stretch; }
    button { --e: var(--pro-edge); position: relative; display: inline-flex; align-items: center; justify-content: center; gap: var(--pro-gap); min-width: var(--pro-row); width: 100%; height: var(--pro-row); padding: 0 var(--pro-press-side, 8u); border-radius: var(--pro-corners, var(--pro-radius)); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--e); white-space: nowrap; }
    .only { padding: 0; width: var(--pro-row); } .drawn { width: 100%; } .drawn .a { display: grid; place-items: center; line-height: 0; } ::slotted([slot=icon]) { flex: none; display: block; } .drawn ::slotted(svg) { display: block; } ::slotted(svg:not([width])) { width: var(--pro-icon); height: var(--pro-icon); }
    /* A drawing that the page wrote among the words, by itself or with them in a box: on one line with them, as an icon of ours is. */
    .among .a { display: flex; align-items: center; justify-content: safe center; gap: var(--pro-gap); } .among .s { display: none; } .among ::slotted(:is(${DRAWN})) { flex: none; } .among ::slotted(:is(${SIGN})) { display: block; } .boxed ::slotted(:not(${DRAWN}, [slot])) { display: inline-flex; align-items: center; gap: var(--pro-gap); } .among :is(.i:not([hidden]), .has:not([hidden]) + .i) + .w .a { justify-content: start; }
    @hover { button:hover { --e: var(--pro-text); } .quiet:hover { background: ${QUIET_OVER}; --e: transparent; } .quiet:where(:not(.only)):hover { --e: ${inBar('text')}; } .first:not([aria-disabled=true]):hover { box-shadow: 0 0 0 1px var(--pro-text); } }
    .quiet { background: none; --e: transparent; } .quiet:where(:not(.only)) { background: ${inBar('raised')}; --e: ${inBar('edge')}; }
    button:active, [aria-expanded=true] { background: var(--pro-sunken); } .quiet:active { background: ${pressed()}; } .quiet:where(:not(.only)):active { background: ${inBar('sunken', pressed())}; } [aria-expanded=true]:not(.quiet) { --e: var(--pro-text); } .quiet[aria-expanded=true]:not(.on) { background: ${QUIET_OVER}; } .quiet:where(:not(.only, .on))[aria-expanded=true] { --e: ${inBar('text')}; }
    .first { --fill: var(--pro-accent); height: var(--pro-first); padding: 0 var(--pro-first-side, 16u); font-size: calc(var(--pro-text-size) + 1px); font-weight: 600; background: ${JOINT}, var(--fill); color: var(--pro-on-accent); --e: transparent; } .first.only { width: var(--pro-first); padding: 0; }
    .danger, .asks { color: var(--pro-danger); } .asks, .failed { --e: var(--pro-danger) !important; } /* Without its colour the cross would be the one that closes. */ .failed:not(.on, .first, .glow, [aria-disabled=true]) .i { color: var(--pro-danger); }
    .danger.did:not(.on) { color: var(--pro-text); } .first.asks { --fill: var(--pro-danger); color: var(--pro-on-danger); }
    .cell.only { width: 100%; } .cell { height: 100%; min-height: var(--pro-row); border-radius: 0; --e: transparent; } :host([kind=cell]) { display: flex; width: 100%; height: 100%; }
    .warn { --on: var(--pro-warn); --ink: var(--pro-on-warn); } .alert { --on: var(--pro-danger); --ink: var(--pro-on-danger); }
    .solo { --on: var(--pro-solo); --ink: var(--pro-on-solo-fill); } .mute { --on: var(--pro-mute); --ink: var(--pro-on-mute); } .record { --on: var(--pro-record); --ink: var(--pro-on-record); } .automation { --on: var(--pro-automation); --ink: var(--pro-on-automation); } .neutral { --on: var(--pro-text); --ink: var(--pro-ground); }
    .on, .on:hover { --fill: var(--on, var(--pro-accent)); background: ${JOINT}, var(--fill); color: var(--ink, var(--pro-on-accent)); --e: transparent; } .solo.on:not([aria-disabled=true]) { --fill: var(--pro-solo-fill); --e: var(--pro-solo); } :is(.on, .first):focus-visible { outline-color: var(--pro-ring-on, var(--pro-accent)); }
    [aria-disabled=true], [aria-disabled=true]:is(:hover, :active) { color: var(--pro-off); background: none; --e: var(--pro-line); } .quiet[aria-disabled=true] { --e: transparent; } .quiet:where(:not(.only))[aria-disabled=true] { --e: ${inBar('line')}; } .on[aria-disabled=true] { background: ${JOINT}, var(--pro-line); color: var(--pro-muted); }
    .waiting { animation: wait 1s linear infinite; } .hit { --e: var(--pro-accent) !important; box-shadow: inset 0 0 0 2px var(--e); } .hit:is(.on, .first) { --e: var(--pro-text) !important; }
    @media (prefers-reduced-motion: reduce) { .waiting { --e: transparent; } .waiting::before { content: ""; position: absolute; inset: 0; border: 1px dashed currentColor; border-radius: inherit; } }
    .w { display: grid; min-width: 0; text-align: center; } button:not(.large) :is(.i:not([hidden]), .has:not([hidden]) + .i) + .w { text-align: left; } .w > * { grid-area: 1 / 1; overflow: hidden; text-overflow: ellipsis; } /* Beside a drawing that is higher they stand at its middle. */ .w > :is(.b, .c) { align-content: center; } .w > .note { grid-row: 2; font: var(--pro-hint-size)/1.2 var(--pro-font); color: var(--pro-muted); } .failed:not(.on, .first, .glow, [aria-disabled=true]) .note { color: var(--pro-danger); }
    .noted, .noted:active { height: 36u; } .failed .note { max-width: 180u; } .out { visibility: hidden; } .i { flex: none; min-width: var(--pro-icon); display: grid; place-items: center; }
    .over .i { position: absolute; } .over :is(.w, kbd) { visibility: hidden; }
    kbd { display: var(--pro-keys); min-width: 0; overflow: hidden; font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); margin-left: 4u; } :is(.first, .on, .glow, [aria-disabled=true]) :is(kbd, .note) { color: inherit; }
    .small { --beyond: calc((var(--pro-small) - var(--pro-grip)) / 2); min-width: var(--pro-row); border: calc((var(--pro-row) - var(--pro-small)) / 2) solid transparent; background-clip: padding-box !important; padding: 0 6u; border-radius: calc(var(--pro-radius) + 2u); font-size: var(--pro-label-size); } .small.only { padding: 0; }
    .large { flex-direction: column; gap: 2u; height: calc(var(--pro-row) * 2); min-width: calc(var(--pro-row) * 2); padding: 0 6u; font-size: var(--pro-label-size); } .large kbd { display: none; }
    /* Two words in a bar without room, one under the other. */
    :host([data-pro-stacked]) button { height: auto; min-height: var(--pro-row); padding: 2u 7u; font-size: var(--pro-label-size); line-height: 1.2; white-space: normal; } :host([data-pro-stacked]) .w { grid-template-columns: min-content; }
    .lit, .lvl, .tri { position: absolute; pointer-events: none; background: currentColor; }
    .lit { left: 0; right: 0; top: 0; height: 3u; background: var(--pro-accent); border-radius: inherit; } .on .lit { background: currentColor; }
    .lvl { left: 1px; right: 1px; bottom: 1px; height: 2u; background: var(--pro-good); transform-origin: 0 0; } .lvl.back { background: var(--pro-warn); transform-origin: 100% 0; } :is(.on, .first, .glow) .lvl { background: currentColor; }
    .kept { background: none; } .kept::before { content: ""; position: absolute; left: 4u; right: 4u; bottom: 2u; height: 2px; background: var(--on, currentColor); } .struck .w > :not(.c, .note) { text-decoration: line-through; color: var(--pro-muted); }
    .glow, .glow:hover { --fill: var(--pro-accent); background: var(--fill); color: var(--pro-on-accent); --e: transparent; } .ring, .ring:hover { --e: var(--on, var(--pro-text)); box-shadow: inset 0 0 0 2px var(--e); } .glow.ring { --e: var(--pro-on-accent); box-shadow: inset 0 0 0 1px var(--pro-accent), inset 0 0 0 3px var(--e); }
    /* A hand on what is filled is seen too. */ :is(.first, .on:not(.ring), .glow):active:not([aria-disabled=true]) { background: ${pressed('var(--fill)')}; } @hover { :is(.on, .glow):hover:not(.ring, [aria-disabled=true]) { --e: var(--pro-on-edge, var(--pro-text)); } } :is(.first, .on:not(.ring), .glow) .dots i { box-shadow: inset 0 0 0 1px currentColor; }
    .tri { right: 2u; bottom: 2u; width: 5u; height: 5u; opacity: .8; clip-path: polygon(100% 0, 100% 100%, 0 100%); }
    .badge { position: absolute; z-index: 1; right: 0; top: 0; transform: translate(50%, -45%); pointer-events: none; box-shadow: 0 0 0 1px var(--pro-ground); } .badge.dot { transform: translate(35%, -35%); min-width: 0; width: 8u; height: 8u; padding: 0; } [aria-disabled=true] ~ .badge { background: var(--pro-line); color: var(--pro-muted); }
    ::slotted([slot=more]) { position: absolute; width: 0; height: 0; }
  `)];
  constructor() { super(); this._key = keyOf(this, (e) => this.byKey(e)); }

  build() {
    this.shadowRoot.innerHTML = '<button><slot name="icon" class="has"></slot><span class="i"></span><span class="w"><span class="a"><slot></slot><span class="s"></span></span><span class="b"></span><span class="c"></span><span class="note"></span></span><span class="dots" aria-hidden="true"></span><kbd aria-hidden="true"></kbd><i class="lit"></i><i class="lvl"></i><i class="tri"></i></button><span class="badge" aria-hidden="true"></span><slot name="more"></slot>';
    const b = this.$('button');
    looksIn(this);
    let timer = 0, opened = false;
    // What acts as it goes down has done so by the time the click comes.
    b.addEventListener('click', (e) => {
      const did = opened || (e.detail && (this.momentary || this.instant)); this._due = false; this._clicked = true;
      if (did || (this.momentary ? this.down() && (this.lift(), true) : this.press())) { if (opened) e.stopImmediatePropagation(); } else e.stopImmediatePropagation();
      opened = this._clicked = false;
    });
    drag(b, {
      slop: Infinity,
      start: () => { if (this.disabled || !(this.momentary || this.instant)) return false; if (this.momentary) this.down(); else this.press(); return undefined; },
      click: () => this.up(), end: () => this.up(), cancel: () => this.lift(),
    });
    b.addEventListener('pointerdown', (e) => { opened = false; clearTimeout(timer); if (this.more && !e.button && !this.disabled && !this.busy) timer = setTimeout(() => { opened = true; this.openMore(); }, MORE); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => clearTimeout(timer));
    b.addEventListener('contextmenu', (e) => { if (!this.more) return; e.preventDefault(); e.stopPropagation(); clearTimeout(timer); if (!opened) this.openMore(); });
    b.addEventListener('keydown', (e) => {
      const act = isPress(e) || (this.momentary && takesSpace(e));
      if (e.key === 'Escape' && this._asks) { e.preventDefault(); e.stopPropagation(); unsure(this); }
      if (e.key === 'ArrowDown' && this.more) { e.preventDefault(); e.stopPropagation(); this.openMore(true); }
      if (!act || e.metaKey || e.ctrlKey) return;
      // A key held down acts once.
      if (e.repeat) { e.preventDefault(); return; }
      if (!(this.momentary || this.instant) || this.disabled) return;
      e.preventDefault(); e.stopPropagation();
      if (this.momentary) this.down(); else this.press();
    });
    b.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') this.up(); });
    b.addEventListener('blur', () => { unsure(this); if (!this._latched) this.lift(); });
    // What was picked last is what the next press does.
    this.$('slot[name=more]').addEventListener('pick', (e) => { if (e.detail.item?.icon) this.icon = e.detail.item.icon; });
  }
  connectedCallback() { super.connectedCallback(); this._key(); }
  disconnectedCallback() { super.disconnectedCallback(); this._key(); this.lift(); unsure(this); clearTimeout(this._doneIn); }
  // As the browser's own: it is in what a form sends only when it is what sent it.
  get formValue() { return this._sends ? this.value : null; }
  // The words on it. Where nothing else is drawn that is its label, for an empty box says nothing.
  get words() { return wordsIn(this) || wordsOf(this.showLabel, this.label) || (this.iconOn || this.dots || lead(this) || drawsIn(this) || this.querySelector(':scope > [slot=icon]') ? '' : this.label); }
  // One press, by a hand, a key or a script. False when nothing came of it.
  press() {
    if (this.busy || this.refuses() || !sure(this)) return false;
    this.emit('press', { value: this.value });
    if (this._clicked) this._due = true; else this.acts();
    if (this.toggle) flip(this);
    return true;
  }
  // What it does in its form. After a click the browser asks for it, once the page has heard the
  // click and unless it said no: the button in here sends a form of its own, which comes to this.
  acts() {
    if (this.type === 'submit') { this._sends = true; this.tellForm(); this.form?.requestSubmit(); this._sends = false; this.tellForm(); }
    if (this.type === 'reset') this.form?.reset();
  }
  inForm(b) {
    const is = this.type === 'submit' || this.type === 'reset'; if (is) b.setAttribute('form', 'form'); else b.removeAttribute('form');
    if (!is || this.$('form')) return;
    const own = this.shadowRoot.appendChild(Object.assign(document.createElement('form'), { id: 'form', hidden: true }));
    own.addEventListener('submit', (e) => { e.preventDefault(); if (this._due) { this._due = false; this.acts(); } });
  }
  down() {
    if (this._latched) { this.lift(); return true; }
    if (this._since || this.busy || this.refuses()) return false;
    this._since = performance.now(); this.on = true;
    this.emit('press', { value: this.value });
    return true;
  }
  up() { if (!this._since) return; if (this.latch && !this._latched && performance.now() - this._since < TAP) this._latched = true; else this.lift(); }
  lift() { if (!this._since) return; this._since = 0; this._latched = false; this.on = false; this.emit('lift', { value: this.value }); }
  byKey(e) {
    this.flash();
    if (!this.momentary) { this.$('button').click(); return; }
    this.down();
    const up = (u) => { if (u.type === 'keyup' && u.code !== e.code) return; for (const t of ['keyup', 'blur']) removeEventListener(t, up, true); this.up(); };
    for (const t of ['keyup', 'blur']) addEventListener(t, up, true);
  }
  openMore(byKey) { if (this.refuses() || this.busy) return; this.emit('more', { value: this.value }); this.querySelector(':scope > pro-menu[slot=more]')?.show(this, { byKey }); }
  // Shows that a key or a cue has hit it.
  flash() { clearTimeout(this._hitting); this._hit = true; this._hitting = setTimeout(() => { this._hit = false; this.touch(); }, 360); this.touch(); }
  restore(v) { unflip(this, v); }

  // Set as often as the sound moves, so it goes past `draw()`.
  get level() { return this._p.level; }
  set level(v) { v = v === null || v === '' ? null : Number(v); if (Number.isNaN(v)) return; this._p.level = v; if (this._built) this.meter(); }
  meter() {
    const bar = this._bar ??= this.$('.lvl'), v = this.level, back = this.levelKind === 'reduction';
    if (bar.hidden !== (v === null)) bar.hidden = v === null;
    if (v !== null) bar.style.transform = `scaleX(${clamp(back ? v / -12 : v, 0, 1).toFixed(3)})`;
  }

  stands() { const b = this._b ??= this.$('button'); reach(this, b); if (this.toggle || this.latch) b.setAttribute('aria-pressed', this.on); else b.removeAttribute('aria-pressed'); }
  draw() {
    // Where a bar has too little room for the word of its label, it is like any that is an icon alone.
    const b = this.$('button'), bare = this.hasAttribute('data-pro-wordless'), inside = bare ? '' : wordsIn(this), words = bare ? '' : this.words, asks = Boolean(this._asks), now = asks ? this.confirm : wordsOf(this.busy) || this.done, { on } = this, has = this.$('.has'), given = has.assignedElements().length > 0, own = given ? '' : lead(this), lamp = this.look === 'lamp';
    // What went wrong stands under its word, where a button says a second thing. In a row of others, or small, it has no room for that and says it in its tip. It is its description, so it is no part of its name.
    const note = this.failed && !now && words && (this.note || !(this.size === 'small' || this.slot || this.kind === 'cell' || this.closest('pro-bar, pro-group'))) ? this.failed : this.note;
    const sign = this.busy ? TURN : this.done ? signOf('done') : this.failed ? signOf('failed') : on && this.iconOn ? icon(this.iconOn) : own;
    // A drawing of the page's own where no words are gives way to a sign too.
    const drawn = !words && !now && !(sign && sign !== own) && !wordsIn(this) && drawsIn(this, own || given);
    has.hidden = !given || Boolean(sign);
    b.className = [this.kind, this.tone, this.size, !words && !now && 'only', drawn && 'drawn', inside && drawsIn(this, true) && 'among', inside && boxesIn(this) && 'boxed', on && (lamp ? 'ring' : 'on'), lamp && this.lit && 'glow', this.kept && !on && 'kept', this.struck && 'struck', asks && 'asks', this.done && !asks && !this.busy && 'did', this.busy && !own && !given && words && !now && 'over', this.waiting && 'waiting', this.failed && 'failed', this._hit && 'hit', note && 'noted'].filter(Boolean).join(' ');
    if (this._sign !== sign) { this._sign = sign; setHtml(this.$('.i'), sign); }
    this.$('.i').hidden = !sign;
    const other = on && this.labelOn && words;
    setText(this.$('.s'), inside ? '' : words); setText(this.$('.b'), words ? this.labelOn : ''); setText(this.$('.c'), now); setText(this.$('.note'), note); this.$('.note').setAttribute('aria-hidden', Boolean(note) && note === this.failed); setText(this.$('kbd'), this.keys ? spell(this.keys) : '');
    this.$('.a').classList.toggle('out', Boolean(now || other)); this.$('.b').classList.toggle('out', Boolean(now || !other));
    this.$('.w').hidden = !words && !now && !note && !drawn; this.$('.note').hidden = !note; this.$('kbd').hidden = !this.keys || !words;
    const dots = dotsHtml(this.dots); if (this._dots !== dots) setHtml(this.$('.dots'), this._dots = dots); this.$('.dots').hidden = !dots;
    this.$('.lit').hidden = !this.lit || lamp; this.$('.tri').hidden = !this.more;
    this.$('.lvl').classList.toggle('back', this.levelKind === 'reduction'); this.meter();
    const badge = this.$('.badge'); badge.hidden = this.count === null && !this.dot; badge.classList.toggle('dot', this.count === null); setText(badge, this.count === null ? '' : String(this.count));

    this.stands(); this.inForm(b);
    if (this.disabled && this._since) this.lift();
    const what = [this.disabled && this.why, this.failed, (this.struck || (this.kept && !on)) && 'Off', this.waiting && stateWord('waiting'), this.count !== null && String(this.count)].filter(Boolean).join('. ');
    passOn(this, b, what); if (!this.hasAttribute('aria-haspopup')) { if (this.more) b.setAttribute('aria-haspopup', 'menu'); else b.removeAttribute('aria-haspopup'); }
    b.title = this.failed || (this.disabled && this.why) || this.title;
    b.setAttribute('aria-busy', Boolean(this.busy));
    // A name stays the same while it is on: that it is on is said beside it.
    const name = now || named(this, !inside || this.labelOn || this.keys ? this.words : '');
    if (name) b.setAttribute('aria-label', name); else b.removeAttribute('aria-label');

    if (this.done && !this._saidDone) { this._saidDone = true; tell(this.done); this._doneIn = setTimeout(() => { this._saidDone = false; this.done = ''; }, 1500); }
    this._key();
  }
}

// `look="lamp"` is the power sign at the head of a device.
export class ProSwitch extends ProElement {
  static formAssociated = true;
  static focuses = true;
  static formKey = 'on';
  static presses = '[role=switch]';
  static passes = true;
  static says = 'Turns one thing on or off.';
  static help = { mouse: [['Click', 'On or off'], ['Drag', 'To the side it should be']], finger: [['Tap', 'On or off'], ['Drag', 'To the side it should be']] };
  static props = { label: '', on: false, disabled: false, why: '', name: '', look: 'way', words: 'On,Off', bare: false, busy: false, waiting: false, failed: '', controlled: false, mixed: false, state: '', value: '1', offValue: '' };
  static css = [signCss, sheet(`${rowCss}
    :host { cursor: default; }
    button { justify-self: start; display: flex; align-items: center; gap: var(--pro-space); min-width: 0; max-width: 100%; height: var(--pro-row); border-radius: var(--pro-radius); padding: 0 4u 0 0; touch-action: pan-y; }
    .way, .lamp, .word > * { flex: none; } .way { --e: var(--pro-edge); --fill: var(--pro-sunken); width: 28u; height: 16u; border-radius: 8u; background: var(--fill); box-shadow: inset 0 0 0 1px var(--e); position: relative; transition: background var(--pro-quick); }
    .way::after { content: ""; position: absolute; left: 3u; top: 3u; width: 10u; height: 10u; border-radius: 50%; background: var(--pro-edge); transition: transform var(--pro-quick); }
    @hover { button:hover :is(.way, .lamp) { --e: var(--pro-text); } }
    .on .way { --fill: var(--pro-accent); --e: transparent; } .on .way::after { transform: translateX(12u); background: var(--pro-on-accent); } .mixed .way::after { transform: translateX(6u); height: 2px; top: calc(50% - 1px); border-radius: 0; background: var(--pro-text); }
    .lamp { --e: var(--pro-edge); width: var(--pro-row); height: var(--pro-row); display: grid; place-items: center; border-radius: 50%; color: var(--pro-muted); box-shadow: inset 0 0 0 1px var(--e); } .on .lamp { --fill: var(--pro-accent); background: var(--fill); color: var(--pro-on-accent); --e: transparent; }
    button:has(> .word[hidden]) { padding: 0; } .round { padding: 0; border-radius: 50%; } .round:has(.word:not([hidden])) { padding-right: 4u; border-radius: var(--pro-radius); }
    /* What the automation turns on and off has its colour, as a knob it moves has. */
    .driven.on :is(.way, .lamp) { --fill: var(--pro-automation); color: var(--pro-on-automation); } .driven.on .way::after { background: var(--pro-on-automation); } .driven .word { color: var(--pro-automation); }
    /* A hand that is down on it is seen before it lets go. */ button:active:not([aria-busy=true], [aria-disabled=true]) :is(.way, .lamp) { background: ${pressed('var(--fill, transparent)', 'var(--pro-text)')}; } .on:active:not([aria-busy=true], [aria-disabled=true]) :is(.way, .lamp) { background: ${pressed('var(--fill)', 'var(--pro-on-accent)')}; }
    .waiting :is(.way, .lamp) { animation: wait 1s linear infinite; } .failed :is(.way, .lamp) { --e: var(--pro-danger); }
    @media (prefers-reduced-motion: reduce) { .waiting :is(.way, .lamp) { --e: transparent; outline: 1px dashed var(--pro-text); outline-offset: -1px; } }
    .word { display: flex; align-items: center; white-space: nowrap; gap: var(--pro-gap); font-size: var(--pro-label-size); color: var(--pro-muted); min-width: 0; } .word > .own { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    /* What is wrong stands where On and Off do, and is cut before it pushes anything away. */ .word > .bad { flex: 0 1 auto; min-width: var(--pro-icon); max-width: var(--reason, none); display: flex; flex-wrap: wrap; column-gap: var(--pro-gap); height: var(--pro-leading); overflow: hidden; color: var(--pro-danger); } .bad > :first-child { flex: none; } .bad > .t { flex: 1 1 40u; min-width: 0; max-width: max-content; overflow: hidden; text-overflow: ellipsis; }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) .way { --e: var(--pro-line); background: none; } :host([disabled]) .on :is(.way, .lamp) { background: var(--pro-line); } :host([disabled]) :is(.word, .bad, .lamp) { color: var(--pro-off); --e: var(--pro-line); } :host([disabled]) .way::after { background: var(--pro-off); }
  `)];
  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<button role="switch"><span class="way"></span><span class="lamp">${icon('power')}</span><span class="word"></span></button>`;
    const b = this.$('[role=switch]');
    let to = null;
    b.addEventListener('click', () => { if (!this.busy && !this.refuses()) flip(this); });
    this.$('.label').addEventListener('click', () => { b.focus(); b.click(); });
    b.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
    drag(b, {
      axis: 'x', swipe: 'y',
      start: () => { to = null; return !this.disabled && !this.busy; },
      move: (g) => { if (Math.abs(g.dx) > 3) { this.take(); to = g.dx > 0; if (!this.controlled) { b.classList.toggle('on', to); b.classList.remove('mixed'); } } },
      end: () => { if (to !== null && (to !== this.on || this.mixed)) flip(this, to); this.leave(); this.draw(); },
      cancel: () => { this.leave(); this.draw(); }, click: () => {},
    });
  }
  get formValue() { return posts(this); }
  get handled() { return this.on; }
  restore(v) { unflip(this, v); }
  stands() { const b = this.$('[role=switch]'); reach(this, b); b.setAttribute('aria-checked', this.on && !this.mixed); }
  draw() {
    drawName(this);
    const b = this.$('[role=switch]'), is = this.on && !this.mixed, [yes = '', no = ''] = this.words.split(',').map((w) => w.trim());
    // Red never stands there without a word: the reason that the app gives, or the name of the state.
    const red = stateColour(this.state) === 'danger', bad = this.failed || (red ? stateWord(this.state) : '');
    b.className = [is && 'on', this.mixed && 'mixed', this.look === 'lamp' && 'round', this.waiting && 'waiting', this.failed && 'failed', !this.disabled && !this.mixed && !this.busy && !this.failed && this.state === 'automated' && 'driven'].filter(Boolean).join(' ');
    this.$('.way').hidden = this.look === 'lamp'; this.$('.lamp').hidden = this.look !== 'lamp';
    this.stands(); b.setAttribute('aria-busy', Boolean(this.busy)); b.setAttribute('aria-label', named(this, 'Switch'));
    const what = [this.disabled && this.why, bad, this.mixed && 'Mixed', this.waiting && stateWord('waiting'), wordsOf(this.busy, stateWord('busy'))].filter(Boolean).join('. ');
    passOn(this, b, what);
    b.title = this.failed || (this.disabled && this.why) || this.title;
    const word = this.busy ? wordsOf(this.busy, `Turning ${this.on ? 'off' : 'on'}`) : !this.words || (bad && this.words === 'On,Off') ? '' : this.mixed ? 'Mixed' : is ? yes : no;
    const own = this.busy || this.words !== 'On,Off', html = `${this.busy ? TURN : ''}${word && `<span class="said${own ? ' own' : ''}">${esc(word)}</span>`}${bad && !this.busy ? `<span class="bad">${this.failed ? signOf('failed') : stateSign(this.state)}${this.words && `<span class="t">${esc(bad)}</span>`}</span>` : ''}${red ? '' : stateSign(this.state)}`;
    if (this._word !== html) { this._word = html; setHtml(this.$('.word'), html); }
    this.$('.lamp').innerHTML = icon(this.mixed ? 'minus' : 'power');
    this.$('.word').hidden = !html || (this.look === 'lamp' && !this.busy && !this.failed && !this.state && this.words === 'On,Off');
    const said = this.$('.said'); if (!b.title && said && own && said.scrollWidth > said.clientWidth) b.title = word;
  }
}

class ChoiceElement extends ProElement {
  static formAssociated = true;
  static focuses = true;
  static passes = true;
  static props = { label: '', name: '', value: '', disabled: false, why: '', bare: false, mixed: false, controlled: false };
  connectedCallback() {
    super.connectedCallback();
    // What changes in a drawing of the page is the page's.
    const ours = ({ type, target: n, attributeName: a }) => (n === this ? type === 'childList' : a === 'slot' || (!(n.closest ? n : n.parentElement)?.closest('[slot]') && (type !== 'attributes' || /^(label|value|disabled|data-.*)$/.test(a))));
    this._watch ??= new MutationObserver((all) => { if (all.some(ours)) this.changed_?.(); });
    this._watch.observe(this, { childList: true, subtree: true, characterData: true, attributes: true });
  }
  disconnectedCallback() { super.disconnectedCallback(); this._watch?.disconnect(); choiceKeys(this, []); }
  changed_() { this.draw(); }
  // The browser would take the first part, not the one where Tab stops.
  focus(how) { this.drawn(); this.$('[tabindex="0"]')?.focus(how); }
  get options() { return choices(this); }
  // Sets it as a person does, once. False where it is so already, or where the app sets it.
  pick(v) {
    const from = this.mixed ? null : this.value;
    if (v === from || !may(this, from, v)) return false;
    this.mixed = false; this.value = v;
    this.emit('input', { value: v }); this.emit('change', { from, to: v });
    return true;
  }
  // Sets it as an arrow does: a run of them is one change.
  walks(v) {
    const now = () => (this.mixed ? null : this.value);
    if (v === now() || !may(this, now(), v)) return;
    this.run(now(), (from) => { if (from !== now()) this.emit('change', { from, to: now() }); });
    this.mixed = false; this.value = v; this.emit('input', { value: v });
  }
  restore(v) { this.mixed = v === null; if (v !== null) this.value = v; this.emit('input', { value: v }); }
}

// `live-value` names the part that is on the air.
const onAir = (el, b) => Boolean(el.liveValue) && el.liveValue === b.value;
const { give } = ownWords(OPTION_WORDS);

// A few choices that are all in view. A press may slide on to another one, and with
// `many` several stand on at once. With `lends`, for tools, one whose key or whose cell a
// finger holds down is on until it is let go: `input` tells of both, and nothing is changed.
export class ProSegment extends ChoiceElement {
  static says = 'One of a few choices that are all in view.';
  static help = { mouse: [['Click', 'Chooses it'], ['Drag', 'Goes over the choices'], ['← →', 'The next one']], finger: [['Tap', 'Chooses it'], ['Drag', 'Goes over the choices']] };
  static props = { ...ChoiceElement.props, none: false, wrap: false, fill: true, tall: false, many: false, liveValue: '', lends: false, cuts: false };
  static css = [signCss, sheet(`${rowCss}
    .fit { min-width: 0; } ::slotted(*) { flex: none; max-width: 100%; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
    .set { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(max-content, 1fr); height: var(--pro-row); background: var(--pro-field); border-radius: var(--pro-corners, var(--pro-radius)); box-shadow: inset 0 0 0 1px var(--pro-edge); touch-action: pan-y; }
    .set.short { width: max-content; max-width: 100%; grid-auto-columns: max-content; } .set.tall { height: 36u; } .set.wrap { display: flex; flex-wrap: wrap; height: auto; } .wrap button { flex: 1 0 auto; height: var(--pro-row); } .wrap.tall button { height: 36u; } .short.wrap button { flex-grow: 0; }
    button { --beyond: calc((var(--pro-row) - var(--pro-grip)) / 2 - 1px) 0; position: relative; min-width: 24u; display: inline-flex; align-items: center; justify-content: center; gap: var(--pro-gap); height: 100%; padding: 0 8u; border: 1px solid transparent; background-clip: padding-box; border-radius: var(--pro-corners, var(--pro-radius)); color: var(--pro-muted); white-space: nowrap; touch-action: pan-y; }
    .icons .w { display: none; } :is(.icons, .near) button { padding: 0 4u; }
    /* On one line each gives way, the longest most, and what is drawn in it is cut there. */ .set.cut { grid-auto-columns: minmax(0, auto); } .cut button { min-width: 0; overflow: hidden; } .cut button:focus-visible { outline-offset: -2px; }
    .wrap button { max-width: 100%; } .set.icons { grid-auto-columns: minmax(24u, 1fr); }
    /* On more lines it still asks for the room of them all in one, or a bar would make it a column. */ .set.icons.wrap { display: grid; grid-auto-flow: row; grid-template-columns: repeat(auto-fill, minmax(24u, 1fr)); width: calc(var(--all) * 24u); max-width: 100%; } .w { display: grid; grid-template-columns: minmax(0, auto); justify-content: center; min-width: 0; text-align: center; } .w > :first-child { overflow: hidden; text-overflow: ellipsis; } .note { font: var(--pro-hint-size)/1.2 var(--pro-font); } .many { font: var(--pro-hint-size)/1.2 var(--pro-figures); }
    .pips { display: flex; gap: 2u; justify-content: center; height: 5u; padding-top: 1u; } .pips i { width: 4u; height: 4u; border-radius: 50%; box-shadow: inset 0 0 0 1px currentColor; } .pips i.is { background: currentColor; }
    @hover { button:hover { color: var(--pro-text); } }
    .is-on, .is-on:hover { background: var(--pro-accent); color: var(--pro-on-accent); } .is-on:focus-visible { outline-color: var(--pro-ring-on, var(--pro-accent)); } .cut .is-on:focus-visible { outline-color: var(--pro-ring-on, var(--pro-on-accent)); } button:focus-visible { z-index: 1; }
    /* Two that are on beside each other are two. */ .is-on + .is-on { border-left-color: var(--pro-field); }
    /* One that is off is grey as far as its neighbours, and inside the ring of them all. */
    button[aria-disabled=true] { color: var(--pro-off); background-color: var(--pro-sunken); } .set:not(.wrap) > [aria-disabled=true]:not(.is-on, :first-child) { border-left-color: var(--pro-sunken); } .set:not(.wrap) > [aria-disabled=true]:not(.is-on, :last-child) { border-right-color: var(--pro-sunken); }
    :host([disabled]) button { color: var(--pro-off); background: none; } :host([disabled]) .is-on, .is-on[aria-disabled=true] { background: var(--pro-line) padding-box; color: var(--pro-muted); } :host([disabled]) .set { background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-line); }
    /* The part that is on the air: the sign and the word of that state. On the fill of a chosen one they lie on a plate that takes no room. */
    .live { --plate: 3u; position: relative; isolation: isolate; flex: none; display: flex; align-items: center; gap: 3u; margin-left: calc(var(--plate) - 1u); font-size: var(--pro-label-size); color: var(--pro-record); } .live svg { flex: none; width: 8u; height: 8u; overflow: visible; fill: none; stroke: currentColor; }
    .is-on .live::before { content: ""; position: absolute; z-index: -1; inset: var(--plate) 0; border-radius: 1px; background: var(--pro-field); box-shadow: 0 0 0 var(--plate) var(--pro-field); }
    /* Without room for the word the sign goes to the corner, where it takes none from the names. */ .brief .live { --plate: 1u; position: absolute; top: 0; right: 0; margin: 0; } .brief .live span { display: none; } .brief .live::before { inset: 0; } .brief .live svg { width: 6u; height: 6u; }
  `)];
  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<div class="fit"><div class="set"></div></div>`;
    const set = this.$('.set'), at = (g) => this.shadowRoot.elementFromPoint(g.x, g.y)?.closest('.set button');
    let from = null, was = '', paint = null, over = null, lent = false, want;
    const go = (b, first) => {
      if (!b || b === over) return;
      over = b; this._at = b.value;
      if (b.getAttribute('aria-disabled') === 'true') { if (first) this.off(b); return; }
      if (this.many) { const now = this.listOf(want ?? this.value), is = now.includes(b.value); paint ??= !is; if (is !== paint) tries(this.sorted(paint ? [...now, b.value] : now.filter((v) => v !== b.value))); } else tries(b.value);
    };
    // Where the app sets it, it is asked once, for what the hand was on as it let go.
    const tries = (v) => { const now = this.mixed ? null : this.value; if (this.controlled) want = v; else if (v !== now && may(this, now, v)) this.tries(v); };
    // Where no one choice was set there is none again, and what it held is held again.
    const back = () => { want = undefined; if (from !== null) this.tries(from); else if (!this.mixed) { this.value = was; this.restore(null); } from = null; lent = false; this._at = undefined; this.leave(); follows(); };
    // The arrows go on from the one that is on, wherever the press began.
    const follows = () => { if (!set.contains(this.shadowRoot.activeElement)) return; this.drawn(); this.$('[tabindex="0"]')?.focus(softly); };
    const end = (g) => {
      if (lent) { back(); return; }
      // Pressing the one that is chosen leaves none, where that may be.
      if (this.none && !this.many && !g.moved && over?.value === from) tries('');
      if (want !== undefined && want !== from) may(this, from, want);
      const start = from; from = null; want = undefined;
      if (!this.controlled && !this.mixed && start !== this.value) this.emit('change', { from: start, to: this.value });
      this.leave(); follows();
    };
    drag(set, {
      axis: 'x', swipe: 'y',
      start: (g) => { if (this.refuses()) return false; from = this.mixed ? null : this.value; was = this.value; paint = null; over = null; this.take(); if (!g.touch) go(at(g), true); return undefined; },
      move: (g) => lent || go(at(g)), end,
      taken: (g) => { const b = at(g); if (!this.lends || this.controlled || this.many || from === null || !b || b.value === from || b.getAttribute('aria-disabled') === 'true') return; lent = true; this.tries(b.value); g.aside(); },
      // A finger may be on its way to scroll, so what it is on is taken as it lets go.
      click: (g) => { if (g.touch && !g.held && !lent) go(at(g), true); end(g); },
      cancel: back,
    });
    // What a key or a screen reader presses.
    set.addEventListener('click', (e) => { const b = e.target.closest('button'); if (e.detail || !b) return; if (this.refuses()) return; if (b.getAttribute('aria-disabled') === 'true') this.off(b); else this.toggleOne(b.value); });
    set.addEventListener('keydown', (e) => {
      const all = [...set.children], i = all.indexOf(e.target.closest('button'));
      const to = nextOf(e.key, i, all.length, { across: true, wrap: true, page: 0 });
      if (e.repeat && e.key === 'Enter') e.preventDefault();
      if (to === undefined || this.disabled || !takesKeys(this)) return;
      e.preventDefault(); e.stopPropagation();
      // One that is off and says why is stopped at, the others are passed.
      const step = /^(ArrowLeft|ArrowUp|End)$/.test(e.key) ? -1 : 1;
      let k = to;
      for (let n = 0; n < all.length && all[k].disabled; n += 1) k = (k + step + all.length) % all.length;
      this._at = all[k].value;
      if (!this.many && all[k].getAttribute('aria-disabled') !== 'true') this.walks(all[k].value);
      this.draw(); all[k].focus();
    });
    sized(this.$('.fit'), () => { this._laid = true; this.fit(); });
  }
  off(b) { const { why } = this.options.find((o) => o.value === b.value) ?? {}; this.emit('refused', { why: why ?? '', value: b.value }); if (why) tell(why); }
  get set() { return this.listOf(this.value); }
  listOf(v) { return v ? v.split(',') : []; }
  get formValue() { if (!this.many || !this.name) return this.value; const d = new FormData(); for (const v of this.mixed ? [] : this.set) d.append(this.name, v); return d; }
  // Several are always named in the order they stand in.
  sorted(list) { return this.options.map((o) => o.value).filter((v) => list.includes(v)).join(','); }
  toggleOne(v) { if (this.many) { const now = this.set; this.pick(this.sorted(now.includes(v) ? now.filter((x) => x !== v) : [...now, v])); } else this.pick(this.none && v === this.value && !this.mixed ? '' : v); }
  byKey(v, e) {
    const from = this.value, since = performance.now();
    if (!this.lends || this.controlled || this.many || this.mixed || v === from) { this.toggleOne(v); return; }
    if (this._lent) return;
    this._lent = true; this.take(); this.tries(v);
    const up = (u) => {
      if (u.type === 'keyup' && u.code !== e.code) return;
      for (const t of ['keyup', 'blur']) removeEventListener(t, up, true);
      this._lent = false;
      if (u.type === 'blur' || performance.now() - since > LENT) this.tries(from); else this.emit('change', { from, to: v });
      this.leave();
    };
    for (const t of ['keyup', 'blur']) addEventListener(t, up, true);
  }
  tries(v) { if (v === this.value && !this.mixed) return; this.mixed = false; this.value = v; this.emit('input', { value: v }); }
  // When the words do not fit they stand closer. After that all of them give way to
  // their drawings, never one or two. Where they have none, or have no room for those either, they go on to a second line.
  fit() {
    const set = this.$('.set'), all = this._o ?? [], names = [...set.children].map((b) => b.querySelector('.w > span'));
    names.forEach((n, i) => { if (n && all[i]) setText(n, all[i].label); });
    set.classList.remove('icons', 'near', 'brief', 'cut'); set.classList.toggle('wrap', this.wrap);
    const full = () => !this.wrap && set.scrollWidth > this.$('.fit').clientWidth;
    if (full()) set.classList.add('near');
    if (this.liveValue && full()) { set.classList.replace('near', 'brief'); if (full()) set.classList.add('near'); }
    if (full()) set.classList.add(this.cuts ? 'cut' : all.every(hasLead) ? 'icons' : 'wrap');
    if (full() && !this.cuts) set.classList.add('wrap');
    // There the word has room again, unless it would cut the name beside it.
    if (set.classList.contains('wrap') && !set.classList.contains('icons')) { set.classList.remove('brief'); const name = names[[...set.children].findIndex((b) => onAir(this, b))]; set.classList.toggle('brief', Boolean(name) && name.scrollWidth > name.clientWidth); }
    // On a line of its own a name that is still too long is cut in its middle, and so is each where they all stay on one.
    if (set.matches('.wrap, .cut')) names.forEach((n, i) => n && all[i] && middleCut(n, all[i].label));
    const cut = set.classList.contains('icons');
    for (const [i, b] of [...set.children].entries()) { const tip = all[i] ? [cut || !b.querySelector('.w') ? all[i].label : '', set.classList.contains('brief') && onAir(this, b) && stateWord('live'), all[i].keys && spell(all[i].keys), all[i].disabled && all[i].why].filter(Boolean).join(' · ') : ''; if (tip || !this.title) b.title = tip; else b.removeAttribute('title'); }
  }
  draw() {
    const options = this._o = this.options, set = this.$('.set'), one = !this.many;
    drawName(this);
    set.setAttribute('role', one ? 'radiogroup' : 'group'); set.setAttribute('aria-label', named(this));
    passOn(this, set, this.disabled ? this.why : this.mixed && 'Mixed');
    set.className = ['set', !this.fill && 'short', this.wrap && 'wrap', this.tall && 'tall'].filter(Boolean).join(' ');
    const html = options.map((o) => `<button type="button" role="${one ? 'radio' : 'button'}" value="${esc(o.value)}">${o.drawing === 'alone' ? nameHtml(o) : lead(o)}${o.label && o.drawing !== 'alone' ? `<span class="w"><span>${esc(o.label)}</span>${o.note ? `<span class="note">${esc(o.note)}</span>` : ''}${o.pips === '' ? '' : `<span class="pips">${[1, 2, 3].map((n) => `<i class="${n <= o.pips ? 'is' : ''}"></i>`).join('')}</span>`}</span>` : ''}${o.count === '' ? '' : `<span class="many">${esc(o.count)}</span>`}</button>`).join('');
    if (this._html !== html) { setHtml(set, html); this._html = html; set.style.setProperty('--all', options.length); }
    this.stands();
    [...set.children].forEach((b, i) => {
      const o = options[i], live = onAir(this, b), mark = b.querySelector('.live');
      if (live && !mark) b.insertAdjacentHTML('beforeend', `<span class="live">${stateMark('live')}<span>${stateWord('live')}</span></span>`); else if (!live) mark?.remove();
      b.setAttribute('aria-label', o.label); give(o.option, b);
      // That it is live is said beside its name, as all states are: then its tip is not said as well.
      const what = [o.disabled && o.why, live && stateWord('live'), o.note, o.count].filter(Boolean).join('. ');
      describe(b, what);
    });
    if (this._laid) this.fit(); // Until then it is measured with all that is new on the page, in one go.
    choiceKeys(this, options, (v, e) => this.byKey(v, e));
    // What the app chose after a press has the focus, as it has where the press chose it: Space would else press the one before.
    const at = this.shadowRoot.activeElement; if (one && at?.tabIndex < 0 && set.contains(at)) this.$('[tabindex="0"]')?.focus(softly);
  }
  // Which of them are on, which can be pressed, and where Tab stops: with none chosen that is the first one.
  stands() {
    const options = this._o, all = [...this.$('.set').children], on = this.mixed ? [] : this.many ? this.set : [this.value], reached = this.disabled && Boolean(this.why || this._saidOff), open = (i) => !this.disabled && (!options[i].disabled || options[i].why);
    // An arrow stops at one that is off and says why, or at one of many, and else at what it chose.
    const went = this.many || options.some((o) => o.value === this._at && o.disabled);
    const stop = [...(went ? [this._at] : []), ...on].map((v) => all.findIndex((b) => b.value === v)).find((i) => i >= 0 && open(i)) ?? all.findIndex((_, i) => open(i));
    all.forEach((b, i) => {
      const o = options[i], is = on.includes(b.value); b.className = is ? 'is-on' : '';
      b.setAttribute(this.many ? 'aria-pressed' : 'aria-checked', is); b.tabIndex = i === stop || (reached && i === 0) ? 0 : -1;
      b.disabled = (this.disabled && !reached) || (o.disabled && !o.why); b.setAttribute('aria-disabled', Boolean(this.disabled || o.disabled));
    });
  }
}

// How wide its words are, to the part of a pixel that `scrollWidth` leaves out.
const spanOf = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
// One of many, in a list that opens over it. It is the preset cell of a device too:
// `steps` puts an arrow at each end, `changed` says the settings are no longer those
// of the preset.
export class ProSelect extends ChoiceElement {
  static says = 'One of a list.';
  static help = { mouse: [['Click', 'Opens the list'], ['Press, drag, let go', 'Chooses in one movement'], ['⌥ ↑ ↓', 'The next one, without opening']], finger: [['Tap', 'Opens the list']] };
  static props = { ...ChoiceElement.props, placeholder: 'Choose', quiet: false, steps: false, showCount: false, changed: false, search: 'auto', actions: false, native: false, busy: false };
  static css = [signCss, listCss, sheet(`${rowCss}
    .box { --v: calc((var(--pro-row) - var(--pro-grip)) / 2 - 1px); --beyond: var(--v) 0; position: relative; display: flex; align-items: stretch; min-width: 0; height: var(--pro-row); background: var(--pro-raised); border: 1px solid var(--pro-edge); border-radius: var(--pro-corners, var(--pro-radius)); }
    @hover { .box:hover { border-color: var(--pro-text); } .step:hover, .dot2:hover { color: var(--pro-text); } }
    .open { flex: 1; display: flex; align-items: center; gap: 6u; min-width: 0; padding: 0 3u 0 7u; text-align: left; } .open > .icon { margin-left: auto; flex: none; color: var(--pro-muted); } .open .turn { margin: 0 2u 0 auto; }
    .open:focus-visible { outline: none; } .box:has(.open:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: var(--pro-ring-offset, 1px); }
    :host([quiet]:not([open])) .box { background: none; } :host([quiet]:not([open])) :is(.box:not(:hover), .step) { border-color: transparent; }
    :host([open]) .box { background: var(--pro-sunken); border-color: var(--pro-text); }
    .open .lead:has(+ [hidden]) { flex: 0 1 auto; grid-template-columns: minmax(0, auto); min-width: 0; white-space: nowrap; } .open ::slotted(*) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; } .shown { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .shown.not { color: var(--pro-muted); } .of { flex: none; color: var(--pro-muted); font-size: var(--pro-hint-size); }
    /* Where its name is cut it is as wide as the whole of it would be: as wide as what is left, it would never hear that there is room again. */ .shown::after { content: attr(data-whole); display: block; height: 0; overflow: hidden; visibility: hidden; }
    .missing .box { border-style: dashed; }
    .step { flex: none; width: calc((var(--pro-row) + var(--pro-grip)) / 2 - 1px); display: grid; place-items: center; color: var(--pro-muted); } .step.prev { --beyond: var(--v) 0 var(--v) var(--v); border-right: 1px solid var(--pro-edge); } .step.next { --beyond: var(--v) var(--v) var(--v) 0; border-left: 1px solid var(--pro-edge); }
    .dot2 { flex: none; z-index: 1; width: var(--pro-grip); margin-right: -7u; display: grid; place-items: center; color: var(--pro-accent); } .dot2 .icon { width: 12u; height: 12u; }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) :is(.box, .step) { background: none; border-color: var(--pro-line); } :host([disabled]) :is(.icon, .shown, .of, .step, .dot2) { color: var(--pro-off); }
    select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; font-size: 16px; }
  `)];
  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<div class="box"><span class="step prev" role="button">${icon('left')}</span><span class="dot2" role="button" title="Edited. Back to how it was" aria-label="Back to the preset">${icon('reset')}</span><button class="open" role="combobox" aria-haspopup="listbox"><span class="lead"></span><span class="shown"></span><span class="of number" aria-hidden="true"></span>${icon('down')}</button><span class="step next" role="button">${icon('right')}</span></div>`;
    const button = this.$('.open');
    let picked = false;
    const f = this.pop = float(this, { className: 'pop', onclose: () => { button.setAttribute('aria-expanded', false); if (!picked) this.emit('aim', { value: null }); this.fresh(); this.touch(); } });
    f.el.innerHTML = `<label class="find">${icon('search')}<input type="text" role="combobox" aria-expanded="true" aria-controls="list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Search"></label><div class="list" id="list" role="listbox" tabindex="-1"></div>`;
    const list = f.el.querySelector('.list'), find = f.el.querySelector('.find'), field = f.el.querySelector('input'), show = f.show;
    this.fresh();
    this.walk = walker({
      list, size: () => this._rows.length, off: (i) => this._rows[i].disabled && !this._rows[i].why, text: (i) => this._rows[i].label, settled: (e) => f.settled(e), tellOn: () => (find.hidden ? list : field),
      head: () => list.querySelector('.group')?.offsetHeight ?? 0,
      aimed: (i) => i >= 0 && this.emit('aim', { value: this._rows[i].value }),
      take: (i) => {
        const o = this._rows[i];
        if (o.disabled) { this.emit('refused', { why: o.why, value: o.value }); tell(o.why); return; }
        picked = true; f.close('picked');
        if (this.actions) this.emit('pick', { value: o.value }); else this.pick(o.value);
      },
    });
    for (const t of ['input', 'change']) f.el.addEventListener(t, (e) => e.stopPropagation());
    field.addEventListener('input', () => { this.fill(field.value); this.walk.to(this._rows.length ? 0 : -1); });
    onTool(list, (i, name) => useTool(this, this._rows[i], name));
    f.el.addEventListener('keydown', (e) => toolKey(this, e, this._rows[this.walk.at], find.hidden ? null : field) || this.walk.key(e, !find.hidden));

    // A press on the button closes it, and does not open it again.
    f.show = () => {
      if (this.busy || this.refuses()) return;
      const many = this.options.length;
      find.hidden = this.search === 'off' || (this.search !== 'on' && many < 12);
      field.value = ''; field.setAttribute('aria-label', `Search ${this.label}`); list.setAttribute('aria-label', named(this, 'Choices'));
      this.fill(); this.walk.fresh(); picked = false; this.drawing(true);
      f.el.style.minWidth = `${this.$('.box').offsetWidth}px`;
      const at = this._rows.findIndex((o) => o.value === this.value);
      let first = true;
      // The chosen line lies over the button, so the eye stays where it is. With a
      // field on top the list opens beside it instead.
      const over = find.hidden && at >= 0 ? (el, r) => {
        const it = list.querySelector(`[data-i="${at}"]`);
        if (first) { first = false; list.scrollTop = it.offsetTop - list.clientHeight / 2; }
        const a = el.getBoundingClientRect(), b = it.getBoundingClientRect(), n = it.querySelector('.n').getBoundingClientRect();
        const x = this.$('.shown').getBoundingClientRect().left - (n.left - a.left); el.style.minWidth = `${r.right - x}px`; // It covers the button to its end.
        return { x, y: r.top + r.height / 2 - (b.top - a.top) - b.height / 2 };
      } : undefined;
      show(this.$('.box'), { over });
      (find.hidden ? list : field).focus(softly);
      button.setAttribute('aria-expanded', true);
      this.walk.to(at, true);
    };
    onPress(button, () => { button.focus(); f.toggle(); });
    button.addEventListener('keydown', (e) => {
      const n = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (e.metaKey || e.ctrlKey || e.isComposing || (e.key === ' ' && !byTab(button))) return;
      if (n && e.altKey) { if (!this.refuses()) this.step(n, 'walks'); } else if (n || e.key === 'Enter' || e.key === ' ') { if (!e.repeat) f.show(); } else {
        if (this.disabled || this.actions || e.key.length !== 1 || e.altKey) return;
        const i = this.walk.typed(e.key, this._rows.findIndex((o) => o.value === this.value));
        if (i < 0) return;
        this.pick(this._rows[i].value);
      }
      e.preventDefault(); e.stopPropagation();
    });
    for (const [b, n] of [['.prev', -1], ['.next', 1]]) repeats(this.$(b), () => (this.refuses() ? false : this.step(n)));
    new ResizeObserver(() => { this._laid = true; this.fit(); }).observe(this.$('.box'));
    this.$('.dot2').addEventListener('click', () => !this.refuses() && this.emit('reset', { value: this.value }));
  }
  fresh() { this._rows = this.options; }
  // One on or one back, going round, past what is off. By `walks` it is a step of a run.
  step(n, how = 'pick') {
    const all = this.options.filter((o) => !o.disabled), i = all.findIndex((o) => o.value === this.value);
    if (all.length) this[how](all[i < 0 ? (n > 0 ? 0 : all.length - 1) : (i + n + all.length) % all.length].value);
  }
  fill(words = '') {
    const all = this.options, leads = all.some(hasLead), found = words.trim() ? rank(all, words, (o) => o.label, (o) => `${o.note} ${o.detail} ${o.group}`) : null;
    this._rows = found ? found.map((r) => ({ ...r.item, html: r.html })) : all;
    let group = '', html = '';
    this._rows.forEach((o, i) => {
      if (!found && o.group !== group) { html += `${group ? '</div>' : ''}${o.group ? `<div role="group" aria-label="${esc(o.group)}"><div class="group"><span>${esc(o.group)}</span>${o.groupCount ? `<span class="many">${esc(o.groupCount)}</span>` : ''}</div>` : ''}`; group = o.group; }
      html += lineHtml(o, i, { tick: !this.mixed && !this.actions && o.value === this.value, leads, all: this._rows.length });
    });
    setHtml(this.pop.el.querySelector('.list'), html || `<div class="none">${words.trim() ? 'Nothing by that name' : 'Nothing to choose from'}</div>`);
  }
  // The options changed. An open list is drawn again with the same line lit.
  changed_() {
    // Where it is gone, the one that took its place is lit.
    if (this.pop?.open) { const { at } = this.walk, lit = this._rows[at]?.value; this.fill(this.pop.el.querySelector('input').value); const i = this._rows.findIndex((o) => o.value === lit); this.walk.to(i < 0 ? Math.min(at, this._rows.length - 1) : i, true); } else if (this.pop) this.fresh();
    this.draw();
  }
  draw() {
    const all = this.options, i = this.actions ? -1 : all.findIndex((o) => o.value === this.value), now = all[i], lost = !now && !this.actions && !this.mixed && this.value !== '';
    const text = wordsOf(this.busy) || (this.mixed ? 'Mixed' : now?.label ?? (lost ? `${this.value}, not available` : this.placeholder)), b = this.$('.open'), of = this.showCount && now && !this.mixed ? `${i + 1} of ${all.length}` : '';
    if (!this.pop.open) this._rows = all;
    drawName(this);
    this.toggleAttribute('missing', lost); this.$('.box').style.borderStyle = lost ? 'dashed' : '';
    const shown = this.$('.shown'); this._text = shown.dataset.whole = text; shown.classList.toggle('not', !now || this.mixed); this._named = Boolean(now) && !this.mixed;
    this._now = this.mixed ? null : now; this.drawing(this.pop.open);
    setText(this.$('.of'), of);
    for (const s of ['.prev', '.next']) { this.$(s).hidden = !this.steps; this.$(s).setAttribute('aria-disabled', this.disabled); this.$(s).setAttribute('aria-label', `${s === '.prev' ? 'Previous' : 'Next'} ${this.label}`.trim()); }
    this.$('.dot2').hidden = !this.changed || this.disabled;
    if (Boolean(this.busy) !== Boolean(this.$('.open > .turn'))) { b.lastElementChild.remove(); b.insertAdjacentHTML('beforeend', this.busy ? TURN : icon('down')); }
    if (this._laid) this.fit(); else { setText(shown, text); this.$('.of').hidden = !of; } // It is measured first with all that is new on the page, in one go.
    // Its name is its label alone, and what is chosen is its value, as a screen reader has it of a list of the browser's own.
    b.setAttribute('aria-label', named(this)); b.setAttribute('aria-expanded', this.pop.open); b.setAttribute('aria-busy', Boolean(this.busy));
    this.stands();
    passOn(this, b, [this.disabled && this.why, this.changed && 'Edited', of].filter(Boolean).join('. '), { keeps: 'aria-expanded aria-haspopup' });
    b.title = (this.disabled && this.why) || this.title;
    this.system(all);
    choiceKeys(this, all, (v) => this.pick(v));
  }
  stands() { reach(this, this.$('.open')); }
  // The drawing of the chosen one. One that the page made is in one place at a time, and in the list while that is open.
  drawing(listed) {
    const o = this._now, alone = o?.drawing === 'alone', sign = !o || (o.drawing && listed) || (alone && this.busy) ? '' : alone ? nameHtml(o) : lead(o), box = this.$('.open .lead');
    if (this._lead !== sign) { this._lead = sign; setHtml(box, sign); }
    box.hidden = !sign; this.$('.shown').hidden = alone && Boolean(sign);
  }
  // The name comes first: where the two do not fit, which of how many is left out.
  // Beside its two steps it can also do without its own mark.
  fit() { const of = this.$('.of'), shown = this.$('.shown'), down = this.$('.open').lastElementChild, cut = () => shown.scrollWidth > shown.clientWidth || spanOf(shown) > shown.getBoundingClientRect().width + 0.01; setText(shown, this._text ?? ''); of.hidden = !of.textContent; down.toggleAttribute('hidden', false); if (cut()) of.hidden = true; if (cut() && this.steps && !this.busy) down.toggleAttribute('hidden', true); if (this._named) middleCut(shown, this._text ?? ''); else shown.toggleAttribute('data-pro-tip', false); if (cut()) shown.dataset.proTip = this._text.replaceAll('|', '/'); this.whole(); }
  // Where the words are cut, or a drawing stands in their place, they are read whole.
  whole() { const shown = this.$('.shown'), box = this.$('.open .lead'), says = (el, is) => { for (const [name, text] of [['role', 'img'], ['aria-label', this._text]]) if (is) el.setAttribute(name, text); else el.removeAttribute(name); }; says(shown, shown.textContent !== (this._text ?? '')); says(box, shown.hidden); box.ariaHidden = String(!shown.hidden); }
  // With `native` a finger gets the list of its own system.
  system(all) {
    let own = this.$('select');
    const want = this.native && !this.disabled && matchMedia('(pointer: coarse)').matches;
    if (!want) { own?.remove(); return; }
    if (!own) {
      this.$('.open').insertAdjacentHTML('afterend', '<select></select>'); own = this.$('select');
      own.addEventListener('change', (e) => { e.stopPropagation(); this.pick(own.value); own.value = this.value; }); own.addEventListener('input', (e) => e.stopPropagation());
    }
    own.setAttribute('aria-label', named(this));
    own.innerHTML = all.map((o) => `<option value="${esc(o.value)}"${o.disabled ? ' disabled' : ''}>${esc(o.label)}</option>`).join(''); own.value = this.value;
  }
}

// What is open of a menu, its own list and the one that a line opens to.
const levelCss = sheet(`/* Every line of it is a thing to find, so it is as long as the window has room for. */ .list { max-height: none; }
  .cut { display: grid; place-items: center; height: 14u; border-top: 1px solid var(--rule); color: var(--pro-muted); } .cut .icon { width: 12u; height: 12u; }`);

// A line of a menu, a palette or a picker. In a menu it draws itself, and what
// stands inside it, other lines, opens beside it. Elsewhere it is only read.
export class ProItem extends ProElement {
  static props = { label: '', keys: '', icon: '', on: false, type: '', disabled: false, why: '', danger: false, value: '', group: '', stays: false, note: '', state: '', color: '', picture: '', confirm: '', keywords: '', star: false, confirmFor: '', removable: false, tools: '' };
  static css = [signCss, listCss, levelCss, sheet(`
    :host { display: block; outline: none; }
    .tick { display: var(--ticks, grid); } .lead { display: var(--leads, grid); } .item { padding-left: var(--from, 4u); }
    :host(:focus) .item { background: var(--pro-accent); color: var(--pro-on-accent); } :host(:focus) :is(.hint, .side, .detail, .into) { color: inherit; } :host([open]:not(:focus)) .item { background: var(--pro-accent-soft); }
    :host(:focus) .item[aria-disabled=true] { background: var(--pro-accent-soft); color: var(--pro-text); } :host(:focus) .item.asks { background: var(--pro-danger); color: var(--pro-on-danger); }
    .into { flex: none; margin-right: -4u; color: var(--pro-muted); }
    /* A drawing that the page wrote before the words. */ ::slotted(:is(${DRAWN})) { display: inline-block !important; vertical-align: middle; margin-inline-end: 6u; }
  `)];
  constructor() {
    super();
    // A key of a menu that opens on things is theirs while one of them has the focus.
    this._key = keyOf(this, () => (this.menu ?? this.closest('pro-palette'))?.byKey(this), () => !this.menu?.opensOn || Boolean(this.menu.focusedOn()));
  }
  get menu() { return this.closest('pro-menu'); }
  get words() { return wordsIn(this) || this.label; }
  get opens() { return [...this.children].some((c) => c.slot === 'in'); }
  connectedCallback() { super.connectedCallback(); this._key(); }
  disconnectedCallback() { super.disconnectedCallback(); this._key(); unsure(this); }
  make() {
    this.shadowRoot.innerHTML = '<div class="item"><span class="tick"></span><span class="lead"></span><span class="t"><span class="n"><slot></slot><span class="said"></span></span><span class="n ask"></span><span class="detail"></span></span><span class="side"></span><span class="hint"></span><span class="into"></span></div>';
    looksIn(this);
    const sort = () => { for (const c of this.children) if (!c.slot && c.matches('pro-item, hr, pro-group, [row]')) c.slot = 'in'; };
    this.$('slot').addEventListener('slotchange', () => { sort(); this.draw(); }); sort();
    this.tabIndex = -1;
  }
  draw() {
    if (!this.menu) return;
    if (!this.shadowRoot.firstElementChild) this.make();
    const line = this.$('.item'), asks = Boolean(this._asks), check = this.type === 'check' || this.type === 'radio' || this.on, why = this.disabled && this.why;
    line.className = `item${this.danger ? ' danger' : ''}${asks ? ' danger asks' : ''}`; line.setAttribute('aria-disabled', this.disabled);
    this.$('.tick').innerHTML = this.on ? icon('check') : ''; setHtml(this.$('.lead'), lead(this)); this.$('.into').innerHTML = this.opens ? icon('chevron') : '';
    this.$('.n').hidden = asks; setText(this.$('.said'), wordsIn(this) ? '' : this.label); this.$('.ask').hidden = !asks; setText(this.$('.ask'), this.confirm);
    const note = why || this.note, under = why && this.menu.hidesWhy ? '' : note; setText(this.$('.detail'), under); this.$('.detail').hidden = !under; this.$('.detail').classList.toggle('why', Boolean(why));
    setText(this.$('.side'), this.state); this.$('.side').hidden = !this.state; setText(this.$('.hint'), this.keys && !this.state ? spell(this.keys) : ''); this.$('.hint').hidden = !this.keys || Boolean(this.state);
    this.setAttribute('role', this.type === 'radio' ? 'menuitemradio' : check ? 'menuitemcheckbox' : 'menuitem'); this.setAttribute('aria-disabled', this.disabled);
    this.setAttribute('aria-label', asks ? this.confirm : this.label || this.words);
    if (check) this.setAttribute('aria-checked', this.on); else this.removeAttribute('aria-checked');
    describe(this, note);
    if (this.opens) { this.setAttribute('aria-haspopup', 'menu'); this.setAttribute('aria-expanded', this.hasAttribute('open')); } else this.removeAttribute('aria-haspopup');
    this._key();
  }
}

const menus = new Set();
// The innermost thing under a press that a menu opens on.
const menuFor = (path) => { for (const n of path) for (const m of menus) if (n.nodeType === 1 && m.opensOn && n.matches(m.opensOn)) return [m, n]; return null; };
if (typeof document !== 'undefined') {
  // The browser does not count one of ours among the buttons that send a form, so in a field of
  // its own Enter would send past it, or send nothing where there are two fields.
  window.addEventListener('keypress', (e) => {
    const at = e.composedPath()[0], b = e.key === 'Enter' && !e.defaultPrevented && at.matches?.('input:not([type=button], [type=submit], [type=reset], [type=image], [type=file], [type=color])') && senderOf(at.form);
    if (b && b.localName === 'pro-button') { e.preventDefault(); if (!e.repeat) sends(at.form); }
  });
  document.addEventListener('contextmenu', (e) => { const hit = !e.defaultPrevented && menuFor(e.composedPath()); if (hit) { e.preventDefault(); hit[0].show({ x: e.clientX, y: e.clientY }, { opener: hit[1] }); } });
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || !(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
    const hit = menuFor(e.composedPath());
    if (hit) { e.preventDefault(); hit[0].show(hit[1], { byKey: true }); }
  });
  // A finger held still on what drags nothing itself sends no right click.
  let hit = null;
  hold({ addEventListener: (type, fn) => type === 'pointerdown' && document.addEventListener(type, (e) => { hit = menuFor(e.composedPath()); if (hit) fn(e); }) }, (x, y) => {
    if (hit[1].isConnected) hit[0].show({ x, y }, { opener: hit[1] });
  });
}

const takesArrows = (el) => typing(el) || el.matches('[role=spinbutton]');
// What the arrows stop at in one open list: its lines, and the first control of a row.
const control = (row) => [row, ...row.querySelectorAll('*')].find((n) => n.getAttribute('tabindex') !== '-1' && (n.tabIndex >= 0 || n.shadowRoot?.delegatesFocus));
// What the page's own style takes out of the list is not there, and what is off is where something says why.
const gone = (c) => c.hidden || getComputedStyle(c).display === 'none', reached = (c) => !c.disabled || Boolean(c.why) || c.hasAttribute('aria-describedby');
const linesOf = (host) => [...host.children].flatMap((c) => (gone(c) || c.dataset.none !== undefined ? [] : c.localName === 'pro-item' ? (reached(c) ? [c] : []) : c.localName === 'pro-group' ? linesOf(c) : c.hasAttribute('row') || c.slot === 'head' ? [control(c)].filter(Boolean) : []));
// A list of choices starts on the one that is chosen, any other on its first line.
const startOf = (host) => { const all = linesOf(host), a = all[0]; return ((a?.type || a?.on) && all.find((x) => x.on)) || a; };
const walkAll = (host, fn) => { fn(host); for (const c of host.children) if (c.matches('pro-group')) walkAll(c, fn); };

// One open list of a menu: its own, or the one that a line opens to. The lines have
// the focus themselves, so a control in a row works as it does anywhere.
function level(menu, host) {
  const sub = host !== menu;
  const f = float(host, { side: sub ? 'right' : 'below', gap: 2, role: 'menu', className: 'pop', onclose: (how) => { clearTimeout(soon); clearTimeout(grace); child = null; if (lit) unsure(lit); lit = null; if (sub) host.draw(); else menu.closed(how); } });
  f.el.innerHTML = `<slot name="head"></slot><div class="list"><slot${sub ? ' name="in"' : ''}></slot><div class="none" hidden>Nothing here</div></div><div class="cut">${icon('down')}</div>`;
  const list = f.el.querySelector('.list'), cut = f.el.querySelector('.cut'), show = f.show;
  let lit = null, child = null, soon = 0, grace = 0, under = null, last = null, left = null;
  const mine = (e) => e.composedPath().find((n) => n.classList?.contains('float')) === f.el;
  const itemOf = (e) => e.composedPath().find((n) => n.localName === 'pro-item' && n.assignedSlot) ?? null;
  // The padding under the last line is nothing to scroll to.
  const more = () => { cut.hidden = list.scrollTop + list.clientHeight >= list.scrollHeight - parseFloat(getComputedStyle(list).paddingBottom) - 1; };
  const light = (el) => {
    clearTimeout(soon); clearTimeout(grace); grace = 0;
    if (child && child.host !== el) child.f.close('outside');
    if (lit && lit !== el) unsure(lit);
    lit = el; (el ?? f.el).focus(softly);
    if (el) reveal(list, el);
    const n = el?.localName === 'pro-item' && el.shadowRoot.querySelector('.n'); if (n) n.title = n.scrollWidth > n.clientWidth ? el.words : '';
  };
  const into = (item, byKey) => {
    child = item.level_ ??= level(menu, item);
    if (!child.f.open) { child.show(item); item.draw(); }
    if (byKey) child.light(startOf(item));
  };
  // The key beside a line does what the line does, in the innermost list first. One that asks is seen asking.
  const answer = (e) => Boolean(child?.answer(e)) || linesOf(host).some((x) => { if (!x.keys || onlyShown(x) || !isKeys(e, x.keys)) return false; light(x); menu.choose(x, (y) => into(y, true)); return true; });
  list.addEventListener('scroll', more);
  f.el.addEventListener('slotchange', () => f.open && tidy());
  // Two rules never meet, and none stands at an end. The places of a tick and of a
  // drawing are kept free on every line as soon as one line has one.
  const tidy = () => {
    const all = [];
    walkAll(host, (h) => { rules(h.children, (c) => !gone(c) && !['open', 'head', 'aside'].includes(c.slot)); all.push(...h.querySelectorAll(':scope > pro-item')); });
    const ticks = all.some((i) => i.on || i.type), leads = all.some((i) => i.icon || i.color || i.picture);
    f.el.querySelector('.none').hidden = [...host.children].some((c) => c.slot !== 'open' && !gone(c));
    f.el.style.cssText += `;--ticks:${ticks ? 'grid' : 'none'};--leads:${leads ? 'grid' : 'none'};--from:calc(${ticks || leads ? 4 : 8}*var(--pro-u));--words:calc(${ticks || leads ? 4 : 8}*var(--pro-u) + ${Number(ticks) + Number(leads)}*(var(--pro-icon) + 6*var(--pro-u)))`;
    more();
  };
  f.el.addEventListener('pointermove', (e) => {
    const was = last; last = { x: e.clientX, y: e.clientY };
    if (!mine(e)) { clearTimeout(grace); grace = 0; return; } // It has come to where it went.
    if (e.pointerType === 'touch' || !was || (was.x === last.x && was.y === last.y)) return;
    const item = itemOf(e); under = item;
    if (!item || item === lit || !reached(item)) { if (item === lit) { clearTimeout(grace); grace = 0; left = last; } return; }
    // On its way to what stands open beside it, the pointer may cross other lines: for as long as it goes
    // between the two near corners of that, and for a moment where it only goes that way.
    if (child) {
      const r = child.f.el.getBoundingClientRect(), right = r.left > was.x, { x, y } = left ?? was, part = (last.x - x) / ((right ? r.left : r.right) - x);
      if (right ? last.x > was.x : last.x < was.x) { if (last.y > y + (r.top - y) * part - 2 && last.y < y + (r.bottom - y) * part + 2) { clearTimeout(grace); grace = 0; } grace ||= setTimeout(() => { grace = 0; if (under && under !== child?.host) go(under); }, 300); return; }
    }
    go(item);
  });
  const go = (item) => { light(item); if (item.opens && !item.disabled) soon = setTimeout(() => into(item), 200); };
  f.el.addEventListener('pointerup', (e) => { const item = mine(e) && itemOf(e); if (!item || e.pointerType === 'touch' || e.button === 1 || !f.settled(e)) return; menu.choose(item, into); noClick(); });
  // What a finger taps, or a screen reader presses. The app hears of a line once.
  f.el.addEventListener('click', (e) => { const item = !menu.own_ && mine(e) && itemOf(e); if (item) { e.preventDefault(); e.stopImmediatePropagation(); menu.choose(item, into); } }, true);
  f.el.addEventListener('mousedown', (e) => { if (itemOf(e)) e.preventDefault(); });
  let sought = '', since = -1e4, found = false;
  f.el.addEventListener('keydown', (e) => {
    if (!mine(e) || e.isComposing) return;
    const all = linesOf(host), i = all.findIndex((x) => x === e.target || x.contains(e.target)), item = all[i]?.localName === 'pro-item' ? all[i] : null, mod = e.metaKey || e.ctrlKey || e.altKey;
    // What walks the list stays the list's, and so does a letter while a name is being typed.
    if (!e.repeat && (i < 0 || item) && (mod || !(/^(Arrow|Page|Home|End|Enter|Tab| )/.test(e.key) || performance.now() - since < 700)) && menu.top.answer(e)) { e.preventDefault(); e.stopPropagation(); return; }
    if (mod) return;
    const use = () => { e.preventDefault(); e.stopPropagation(); };
    // Tab goes through what is worked in the rows, and leaves the list past the last of it. Back from the first of it is the line over it.
    if (e.key === 'Tab') { const own = stops(list), on = own.indexOf(deepActive()), next = on < 0 ? !e.shiftKey && own[0] : own[on + (e.shiftKey ? -1 : 1)] ?? (e.shiftKey && all[i - 1]); if (next) { use(); light(next); } return; }
    // In a field and in a number ↑ and ↓ are its own.
    const to = i < 0 || item || (/^Arrow/.test(e.key) && !takesArrows(deepActive())) ? nextOf(e.key, i, all.length, { wrap: true }) : undefined;
    if (to !== undefined) { use(); light(all[to]); return; }
    if (i >= 0 && !item) return; // The rest is the control's own.
    if (e.key === 'ArrowLeft' && sub) { use(); f.close('escape'); } else if (e.key === 'ArrowRight' && item?.opens && !item.disabled) { use(); into(item, true); } else if (e.key === 'Enter' || takesSpace(e, f.el)) { use(); if (item && !e.repeat) menu.choose(item, (x) => into(x, true)); } else if (e.key.length === 1 && e.key !== ' ') {
      const now = performance.now(), on = found && now - since < 700; sought = now - since < 700 ? sought + e.key.toLowerCase() : e.key.toLowerCase(); since = now;
      const from = sought.length > 1 ? Math.max(0, i) : i + 1, hit = [...all.slice(from), ...all.slice(0, from)].find((x) => x.words?.toLowerCase().startsWith(sought));
      found = Boolean(hit) || on; if (found || !onlyShown(host)) use(); else sought = ''; // The app has that one.
      if (hit) light(hit);
    }
  }, true);
  return {
    f, host, light, tidy, answer, into,
    // At a part of it that is named, or with the choice in sight.
    show(at, section, leaves) {
      last = under = left = null; since = -1e4; tidy(); f.lift = sub ? parseFloat(getComputedStyle(list).paddingTop) : 0; show(at, { leaves }); list.scrollTop = 0; more(); // The sign that more follows takes its height from the list.
      const part = section && [...host.querySelectorAll('pro-group, pro-item')].find((n) => (n.label || n.words) === section), to = part?.localName === 'pro-group' ? linesOf(part)[0] : part ?? startOf(host);
      if (part) list.scrollTop += part.getBoundingClientRect().top - list.getBoundingClientRect().top; else if (to?.on) reveal(list, to);
      more();
      if (part && to) light(to);
      return to;
    },
  };
}

// <pro-menu><pro-button slot="open">…</pro-button><pro-item keys="mod+d">Duplicate</pro-item></pro-menu>
// `opens-on="selector"` makes it the menu of a right click there, and of a finger held still.
// With `controlled` the app ticks its lines and closes it, and `hides-why` leaves it to the app's help why one is off.
export class ProMenu extends ProElement {
  static props = { label: '', open: false, opensOn: '', side: 'below', controlled: false, hidesWhy: false };
  static says = 'What can be done here.';
  static help = { mouse: [['Click', 'Opens it'], ['Press, drag, let go', 'Picks in one movement']], finger: [['Tap', 'Opens it']] };
  static css = [listCss, levelCss, sheet(`:host { display: inline-flex; }
    ::slotted([slot=head]) { padding: 6u 12u; border-bottom: 1px solid var(--rule); }
  `)];
  build() {
    this.shadowRoot.innerHTML = '<slot name="open"></slot>';
    const slot = this.$('slot'), own = () => slot.assignedElements()[0];
    this.top = level(this, this);
    const { f } = this.top;
    f.show = (at, how) => this.show(at, how);
    // Space after a press that the page has no use for comes here as a click of the browser's own.
    onPress(slot, (e) => own() && !own().disabled && f.toggle(own(), { byKey: e.type === 'click' && !e.detail }));
    slot.addEventListener('keydown', (e) => { if ((isPress(e) || e.key === 'ArrowDown') && !e.metaKey && !e.ctrlKey && own() && !own().disabled) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.show(own(), { byKey: true }); } });
    slot.addEventListener('slotchange', () => own()?.setAttribute('aria-haspopup', 'menu'));
  }
  connectedCallback() { super.connectedCallback(); menus.add(this); }
  disconnectedCallback() { super.disconnectedCallback(); menus.delete(this); this.close(); }
  // The thing with the focus that this menu opens on.
  focusedOn() { return (this.opensOn && [...up(deepActive())].find((n) => n.matches?.(this.opensOn))) || null; }
  // What of it the menu is about, where the thing it opens on can tell: a timeline names the clip, the lane and the time.
  about(el, x, y) { this.about_ = [...up(el)].find((n) => n.pointed)?.pointed(el, x, y); }
  // Opens beside its button, beside another thing, or at a place `{ x, y }`, where `opener` is
  // what it is about. The app may fill it first, or say no. With `section`, the name of a
  // group, that one is at the top, and its first line is lit. So it is with `byKey`. An app that opens it
  // itself, and has `controlled`, may leave that to the last press: after a hand's no line is lit yet.
  show(at = this.querySelector(':scope > [slot=open]'), { opener = at instanceof Element ? at : null, byKey = this.controlled && !byHand(), section } = {}) {
    const is = this.top.f.open;
    if (!at || (is && opener === this.opener && at.x === undefined)) return;
    const r = at.getBoundingClientRect?.(), x = r ? r.left : at.x, y = r ? r.bottom : at.y;
    this.about(opener, r ? undefined : at.x, at.y);
    if (!this.emit('open', { opener, x, y, menu: this, ...this.about_ }, { asks: true })) return;
    this.opener = opener; this.x_ = x; this.y_ = y;
    this.top.f.el.setAttribute('aria-label', named(this, opener?.label || (opener?.localName === 'pro-button' && opener.words) || 'Menu'));
    if (is) this.close();
    this.top.f.side = this.side;
    const first = this.top.show(at, section, this.controlled && at instanceof Element ? at : null), { clip } = this.about_ ?? {};
    // The others step back, so that it is seen what the menu is about, for as long as that is on the page.
    if (clip?.selected) this.sole_ = clip.during(() => { const tl = clip.closest('pro-timeline'); if (tl) inState(tl, 'sole', true); return () => tl && inState(tl, 'sole', false); });
    if (!this.controlled && (opener?.slot === 'open' || opener?.localName === 'pro-button')) { this.said_ = opener; opener.setAttribute('aria-expanded', 'true'); }
    if (byKey) this.top.light(first);
  }
  close(value = null, how = 'button') { this.took_ = value; this.top?.f.close(how); }
  closed(how) { this.sole_?.(); this.sole_ = null; this.said_?.setAttribute('aria-expanded', 'false'); this.said_ = null; this.emit('closed', { how, value: this.took_ ?? null }, { bubbles: false }); this.took_ = null; }
  // The app has set or taken away \`open\`. Where nothing came of it, it is not open.
  draw() {
    const { f } = this.top; if (this._hides !== this.hidesWhy) { this._hides = this.hidesWhy; for (const x of this.querySelectorAll('pro-item')) x.touch?.(); }
    if (this.open && !f.open) this.show(); else if (!this.open) this.close(); this.open = f.open;
  }
  byKey(item) {
    if (!this.top.f.open) { this.opener = this.focusedOn(); this.about(this.opener); }
    // What asks first has to be seen asking.
    if (item.confirm && !item._asks && !this.top.f.open) { this.show(this.opener ?? this.querySelector(':scope > [slot=open]') ?? this); item.focus(); }
    this.choose(item);
  }
  choose(item, into) {
    if (item.refuses()) { if (item.why) tell(item.why); return; }
    if (item.opens) { into?.(item); return; }
    if (!sure(item)) return;
    if (!item.stays && !this.controlled) this.close(item.value || item.words, 'picked');
    if (item.type === 'check' && !this.controlled) item.on = !item.on;
    if (item.type === 'radio' && !this.controlled) {
      // One of those between two rules, or in one group.
      const all = [...item.parentElement.children], at = all.indexOf(item), edge = (n) => n.localName === 'hr' && n.dataset.none === undefined;
      const a = all.slice(0, at).findLastIndex(edge) + 1, b = all.findIndex((n, i) => i > at && edge(n));
      for (const o of all.slice(a, b < 0 ? undefined : b)) if (o.localName === 'pro-item' && o.type === 'radio') o.on = o === item;
    }
    this.own_ = true;
    item.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    this.own_ = false;
    this.emit('pick', { value: item.value || item.words, item, opener: this.opener ?? null, x: this.x_, y: this.y_, ...this.about_ });
  }
}

ProButton.define('pro-button'); ProSwitch.define('pro-switch'); ProSegment.define('pro-segment'); ProSelect.define('pro-select'); ProItem.define('pro-item'); ProMenu.define('pro-menu');
