// Pictures to choose from: presets, cameras, looks, media.
import { ProElement, sheet, esc, wordsOf, describe } from '../core/element.js';
import { carry } from '../core/drop.js';
import { byFinger } from '../core/float.js';
import { icon } from '../core/icons.js';
import { calm as still } from '../core/clock.js';
import { keyOf, spell } from '../core/keys.js';
import { isPress } from '../core/press.js';
import { roving } from '../core/roving.js';
import { reveal, scrollerOf, sideways, sideCss } from '../core/scroll.js';
import { middleCut } from '../core/text.js';
import { kept, filled, pressed, pressedPicture } from '../core/tint.js';
import { clamp } from '../core/value.js';
import { signCss, signOf, setText, overCss, overHtml, drawOver, may } from './lines.js';
import './numbers.js';
import { stateName, stateWord } from './state.js';

const NEAR = '400px'; // How far outside the view a picture is asked for.
const REST = 200; // Milliseconds the pointer rests on a tile before it plays.
let near = null, playing = null;
// One observer for all tiles, since there may be thousands.
const watch = () => (near ??= new IntersectionObserver((list) => { const all = list.filter((e) => e.isIntersecting).map((e) => e.target); for (const x of all) { near.unobserve(x); x.comes(); } fitAll(all); }, { rootMargin: NEAR, scrollMargin: NEAR }));
// All names are written first and read after, or the page is laid out anew for each tile.
const fitAll = (all) => { for (const x of all) setText(x.$('.n'), x.label); for (const x of all.filter((x) => x.long)) x.fit(); };

const SAYS = /^(waiting|busy|failed|missing)$/; // The states that stand over its picture.

export class ProTile extends ProElement {
  static says = 'A picture to choose, with its name.';
  // `stateLabel` is a word of the app's own, and `edge` a colour for it: "good", "warn", "note" or any
  // other. With `name-on` the name stands on the picture. `play` and `rest` tell an app that paints
  // what is in slot live when to.
  static props = { value: '', label: '', note: '', keys: '', picture: '', ratio: '', disabled: false, why: '', video: '', scrub: false, length: '', used: '', live: false, stateLabel: '', edgeColor: '', nameOn: false, progress: null, state: '', star: false, selected: false };
  static css = [signCss, sheet(`
    :host { display: block; min-width: 0; outline: none !important; cursor: default; touch-action: manipulation; }
    .tile { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3u 4u; }
    .shot { grid-area: 1 / 1 / 2 / 3; position: relative; width: 100%; aspect-ratio: var(--own, var(--ratio, 16 / 9)); overflow: hidden; border-radius: var(--pro-radius); background: var(--pro-sunken); box-shadow: 0 0 0 1px var(--pro-line); }
    .shot :is(img, video), ::slotted(:not([slot=tools])) { position: absolute; inset: 0; display: block; width: 100% !important; height: 100% !important; object-fit: cover; }
    @hover { :host(:hover) .shot { box-shadow: 0 0 0 1px var(--pro-edge); } } .shot.edged { box-shadow: 0 0 0 2px var(--e); } :host([selected]) .shot { box-shadow: 0 0 0 2px var(--pro-accent); }
    :host(:not([disabled], [off])) .tile:active:not(:has(.tools:active)) .shot { filter: ${pressedPicture}; }
    /* A chosen one has its own edge inside, over the picture. */
    :host([selected]) .edged::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 2px var(--e); }
    :host(:focus-visible) .shot { outline: 2px solid var(--ring, var(--pro-text)); outline-offset: 1px; } :host([selected]:focus-visible) .shot { outline-offset: 3px; }
    .live, .video { position: absolute; inset: 0; visibility: hidden; } :host([playing]) :is(.live, .video) { visibility: visible; }
    /* The name keeps its room: a note that has none beside it goes to a second line, which is not seen. */
    .line { grid-column: 1 / 3; display: flex; flex-wrap: wrap; column-gap: 6u; height: 1lh; overflow: hidden; align-items: baseline; min-width: 0; } .n { flex: 1 1 auto; min-width: 0; max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; } :host([list]) .line { flex-wrap: nowrap; height: auto; } :host([list]) .n { flex: 1; } .note { flex: none; max-width: 60%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--pro-label-size); color: var(--pro-muted); }
    .at { grid-area: 1 / 1 / 2 / 3; z-index: 1; display: flex; gap: 4u; align-items: center; margin: 4u; pointer-events: none; } .top { place-self: var(--pro-tile-mark, start); } .low { place-self: end start; } .end { place-self: end; }
    .at > * { display: flex; align-items: center; gap: 3u; height: 16u; white-space: nowrap; padding: 0 5u; border-radius: 2px; background: color-mix(in srgb, var(--pro-over-edge) 72%, transparent); color: var(--pro-over); font: var(--pro-hint-size)/1 var(--pro-font); } .at .number { font-family: var(--pro-figures); } .at .icon { width: 12u; height: 12u; }
    .at .tick { padding: 0; width: 16u; justify-content: center; background: var(--pro-accent); color: var(--pro-on-accent); } .now::before { content: ""; width: 6u; height: 6u; border-radius: 50%; background: var(--pro-record); }
    .key:not([hidden]) { display: var(--pro-keys); line-height: 16u; } :host([list][selected]) .key { display: none; }
    :host([name-on]:not([list])) .line { grid-area: 1 / 1 / 2 / 3; z-index: 1; place-self: end start; max-width: calc(100% - 8u); margin: 4u; padding: 0 5u; border-radius: 2px; pointer-events: none; color: var(--pro-over); background: color-mix(in srgb, var(--pro-over-edge) 72%, transparent); } :host([name-on]:not([list])) .note { color: inherit; } :host([name-on]:not([list])) :is(.low, .end) { margin-bottom: calc(var(--pro-leading) + 8u); }
    .low { max-width: calc(100% - 8u); } .tile:has(.length:not([hidden])) .low { max-width: calc(100% - 50u); } :host([list]) .low { max-width: none !important; } :host(:not([list])) .status:not([hidden]) ~ .used { display: none; } /* The state matters more than how often it is used. */ .status { min-width: 0; } .used:not([hidden]) { display: block; min-width: 0; } .status span, .used { overflow: hidden; text-overflow: ellipsis; line-height: 16u; }
    .off { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 4u; padding: 4u 8u; text-align: center; font-size: var(--pro-label-size); color: var(--pro-text); background: var(--pro-sunken) repeating-linear-gradient(-45deg, transparent 0 5px, var(--pro-line) 5px 6px); } .off b { font-weight: 400; background: var(--pro-sunken); padding: 0 4u; border-radius: 2px; } .plain.off { background: var(--pro-sunken); color: var(--pro-muted); } .off.over { background: none; } .over > .icon { display: none; }
    /* A small one has room for the reason alone, beside its star, and for its length alone. */
    .tile { container-type: inline-size; } @container (width < 8.5em) { .because > .icon { display: none; } .because.beside { padding: 4u calc(var(--pro-row) + 2u) 4u 2u; justify-items: start; text-align: left; } .because.beside b { padding: 0 2u; } } @container (width < 7em) { .low:has(~ .end .length:not([hidden])) .used:not([hidden]) { display: none; } }
    :host(:not([list])) .shot:has(.off:not([hidden], .plain)) ~ .at :is(.used, .length, .status) { display: none; } /* The words in the middle would run into them. */
    .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 4u; background: var(--pro-panel); } .bar i { display: block; height: 100%; background: var(--pro-accent); }
    .tools { grid-area: 1 / 1 / 2 / 3; z-index: 2; place-self: start end; display: flex; gap: 2u; margin: 2u; } .star { display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); color: var(--pro-text); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); } .star[aria-pressed=true] { color: var(--pro-accent); } .star[aria-pressed=true] .icon { fill: currentColor; }
    @hover { :host(:not(:hover, :focus-within, [selected])) :is(.star:not([aria-pressed=true]), slot[name=tools]) { visibility: hidden; } .star:hover { box-shadow: inset 0 0 0 1px var(--pro-text); } } .star:active { background: var(--pro-sunken); }
    :host(:is([disabled], [off])) .n { color: var(--pro-off); } :host(:is([disabled], [off])) .shot :is(img, .live, .video), :host(:is([disabled], [off])) ::slotted(:not([slot])) { opacity: .4; }
    :host([selected]:is([disabled], [off])) .shot { box-shadow: 0 0 0 2px var(--pro-edge); } :host(:is([disabled], [off])) .tick { background: var(--pro-line); color: var(--pro-muted); }
    :host([list]) .tile { grid-template-columns: max-content 56u minmax(0, 1fr) repeat(3, max-content); align-items: center; gap: 0; min-height: 36u; padding: 2u 6u; border-radius: var(--pro-radius); } :host([list][selected]) { ${kept} } :host([list][selected]) .tile { ${filled} } :host([list][selected]) .shot { box-shadow: 0 0 0 1px var(--pro-edge); } :host([list]) .shot { grid-area: 1 / 2; } :host([list]) .line { grid-area: 1 / 3; } :host([list]) .at { margin: 0; } :host([list]) :is(.shot, .line, .low > *, .end > *, .tools) { margin: 0 0 0 8u; } :host([list]) .shot { width: 48u; } :host([list]) .at > :not(.tick) { background: none; color: var(--pro-muted); padding: 0; }
    :host([list]) .top { grid-area: 1 / 1; place-self: center start; min-width: 16u; } :host([list]) .low { grid-area: 1 / 4; place-self: center end; } :host([list]) .end { grid-area: 1 / 5; place-self: center end; } :host([list]) .tools { grid-area: 1 / 6; place-self: center end; } :host([list]) .star { background: none; box-shadow: none; } :host([list]) .off { padding: 0; } :host([list]) .off b { display: none; } :host([list]:focus-visible) .shot { outline: none; } :host([list]:focus-visible) .tile { outline: 2px solid var(--pro-accent); outline-offset: -2px; } :host([list][selected]:focus-visible) .tile { outline-offset: -4px; } @hover { :host([list]:hover:not([selected])) .tile { background: var(--pro-raised); } } :host([list]:not([disabled], [off])) .tile:active:not(:has(.tools:active)) { background: ${pressed()}; } :host([list][selected]:not([disabled], [off])) .tile:active:not(:has(.tools:active)) { background: ${pressed('var(--kept-accent)')}; }
  `)];
  constructor() { super(); this._key = keyOf(this, () => { if (!this.tiles?.refuses() && !this.refuses()) this.tiles?.press(this); }); }
  get tiles() { return this.closest('pro-tiles'); }
  build() {
    this.shadowRoot.innerHTML = `<div class="tile"><div class="shot"><slot></slot><div class="live"><slot name="live"></slot></div><div class="off" hidden></div><div class="bar" hidden><i></i></div></div><div class="at top"><span class="tick">${icon('check')}</span><span class="key number"></span></div><div class="at low"><span class="now">Live</span><span class="status"><span></span></span><span class="used"></span></div><div class="at end"><span class="length number"></span></div><div class="tools"><slot name="tools"></slot><button type="button" class="star" aria-label="Star">${icon('star')}</button></div><div class="line"><span class="n"></span><span class="note"></span></div></div>`;
    this.setAttribute('role', 'option'); if (this.tabIndex < 0) this.tabIndex = -1;
    this.$('.star').addEventListener('click', (e) => { e.stopPropagation(); if (this.tiles?.refuses()) return; this.star = !this.star; this.emit('star', { value: this.value, on: this.star }); this.tells({ star: !this.star }); });
    let rest = 0;
    const soon = () => { clearTimeout(rest); if (!still()) rest = setTimeout(() => this.plays(), REST); }, stop = () => { clearTimeout(rest); this.stops(); };
    this.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') soon(); }); this.addEventListener('pointerleave', () => { if (!this.matches(':focus')) stop(); });
    this.addEventListener('focus', soon); this.addEventListener('blur', stop);
    // Going across it goes through what it shows.
    this.addEventListener('pointermove', (e) => { const { film } = this; if (!this.scrub || playing !== this || !film?.duration) return; const r = this.$('.shot').getBoundingClientRect(); film.pause(); film.currentTime = clamp((e.clientX - r.left) / r.width, 0, 1) * film.duration; });
  }
  connectedCallback() { super.connectedCallback(); this._key(); if (!this._near) watch().observe(this); }
  disconnectedCallback() { super.disconnectedCallback(); this._key(); near?.unobserve(this); this.stops(); }
  // It is nearly in view: now its picture is asked for.
  comes() { this._comes = this._near = true; this.draw(); this._comes = false; }
  get long() { const n = this.$('.n'); return n.scrollWidth > n.clientWidth; }
  fit() { if (this._near) middleCut(this.$('.n'), this.label); }

  get film() { return this.video ? this.$('.video') : [...this.children].find((c) => c.slot === 'live'); }
  get moves() { return Boolean(this.video || this.film) && !this.disabled && !this.state; }
  // Never two at once.
  plays() {
    if (!this.moves || playing === this || !this.isConnected) return;
    playing?.stops(); playing = this;
    if (this.video && !this.$('.video')) { const v = Object.assign(document.createElement('video'), { className: 'video', src: this.video, loop: true, playsInline: true }); this.$('.live').before(v); }
    const { film } = this; film.muted = true; film.play?.()?.catch?.(() => {});
    this.toggleAttribute('playing', true); this.emit('play', { value: this.value });
  }
  stops() { if (playing !== this) return; playing = null; this.film?.pause?.(); this.$('.video')?.remove(); this.removeAttribute('playing'); this.emit('rest', { value: this.value }); }

  draw() {
    const pic = this.$('.shot'), img = pic.querySelector('img'), list = this.hasAttribute('list'), why = this.disabled && this.why, state = SAYS.test(stateName(this.state)) && stateWord(this.state), off = this.$('.off');
    const edge = this.live ? 'record' : this.edgeColor; pic.classList.toggle('edged', Boolean(edge)); pic.style.setProperty('--e', /^\w+$/.test(edge) ? `var(--pro-${edge}, ${edge})` : edge);
    if (this.ratio) pic.style.setProperty('--own', this.ratio.replace(':', '/')); else pic.style.removeProperty('--own');
    if (this.picture && this._near) { if (!img || img.getAttribute('src') !== this.picture) { img?.remove(); pic.prepend(Object.assign(document.createElement('img'), { src: this.picture, alt: '', draggable: false, decoding: 'async', onerror: () => { this._bad = true; this.touch(); } })); this._bad = false; } } else if (!this.picture) img?.remove();
    const none = this._near && !this.picture && !this.video && !this.children.length, html = why ? `${signOf('off')}<b>${esc(why)}</b>` : state ? `${signOf(this.state)}<b>${state}</b>` : this._bad ? `${signOf('missing')}<b>No picture</b>` : none ? icon('picture') : '';
    off.hidden = !html; off.classList.toggle('plain', none && !why && !state); off.classList.toggle('because', Boolean(why)); off.classList.toggle('over', Boolean(why) && !this._bad && !none); off.classList.toggle('beside', Boolean(this.tiles?.stars)); if (this._off !== html) { this._off = html; off.innerHTML = html; }
    const show = (sel, text) => { const el = this.$(sel); setText(el, text); el.hidden = !text; };
    show('.note', (list && why) || this.note); show('.key', this.keys && spell(this.keys)); show('.used', this.used); show('.length', this.length);
    show('.status span', this.stateLabel); this.$('.status').hidden = !this.stateLabel; this.$('.tick').hidden = !this.selected; this.$('.now').hidden = !this.live;
    this.$('.bar').hidden = this.progress === null; this.$('.bar i').style.width = `${clamp(this.progress ?? 0, 0, 100)}%`;
    const star = this.$('.star'); star.hidden = !this.tiles?.stars; star.setAttribute('aria-pressed', this.star); star.tabIndex = this.tabIndex;
    this.setAttribute('aria-selected', this.selected); this.setAttribute('aria-disabled', this.disabled || this.hasAttribute('off'));
    this.setAttribute('aria-label', [this.label || this.value, this.live && 'live', this.stateLabel, this.used, this.length, this.note, this.star && 'starred', state].filter(Boolean).join(', '));
    describe(this, why);
    if (this._near && !this._comes) this.fit(); else setText(this.$('.n'), this.label);
    if (this.dataset.proDrag !== undefined && !this._carried) { this._carried = true; carry(this, { data: (g) => (this.dataset.proDrag === undefined || this.disabled || g.path.some((n) => n.localName?.endsWith('button')) ? null : { kind: this.dataset.proDrag, items: this.selected ? this.tiles?.chosen ?? [this.value] : [this.value], text: this.selected && this.tiles?.chosen.length > 1 ? `${this.tiles.chosen.length} things` : this.label, picture: this.picture, icon: 'picture', from: this }) }); }
    this._key();
  }
}

// The arrows go among the tiles and a press or Space chooses, so that going along
// costs nothing. With `arrows-choose` the arrows choose too, and with `controlled` a press only asks. With `many` and
// `adds` they go together, and each press adds one or takes it away. A pro-list-head among them folds the tiles after it.
export class ProTiles extends ProElement {
  static formAssociated = true;
  static says = 'Pictures to choose from.';
  static help = { mouse: [['Click', 'Chooses it'], ['Double-click', 'Uses it'], ['⇧ click', 'Up to there, where several may be'], ['⌘ click', 'One more or less'], ['Point', 'Plays it']], finger: [['Tap', 'Chooses it'], ['Double-tap', 'Uses it']] };
  static props = { label: '', name: '', value: '', size: 120, most: 0, many: false, adds: false, view: 'grid', showSize: false, ratio: '16/9', stars: false, busy: false, arrowsChoose: false, controlled: false, disabled: false, why: '' };
  static css = [signCss, sideCss, sheet(`
    /* The ring of one that is off is as full as any other. */ :host { display: block; min-width: 0; --ring: var(--pro-text); } ${overCss} .why { padding-bottom: 6u; } :host([disabled]) .in { --pro-text: var(--pro-off); --pro-muted: var(--pro-off); }
    .in { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, max(calc(var(--size) * var(--pro-u)), var(--share, 0px))), 1fr)); gap: var(--pro-space); padding: 2px; } .in.list { grid-template-columns: minmax(0, 1fr); gap: 2u; padding: 0; } ::slotted(pro-list-head) { grid-column: 1 / -1; } .in:not(.list) ::slotted(pro-list-head) { box-shadow: -2px 0 var(--pro-panel), 2px 0 var(--pro-panel); } ::slotted([data-folded]) { display: none !important; }
    :host([data-row]) { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0 2u; } :host([data-row]) > :not(.in, .go) { grid-column: 1 / -1; } :host([data-row]) .label { padding-bottom: 6u; } .side { grid-area: 2 / 2; grid-auto-flow: column; grid-template-columns: none; grid-auto-columns: calc(var(--size) * var(--pro-u)); } .back { grid-area: 2 / 1; } .on { grid-area: 2 / 3; }
    .foot { display: flex; justify-content: flex-end; padding-top: var(--pro-space); } .foot pro-slider { width: 160u; max-width: 100%; }
    .say { display: grid; justify-items: center; gap: 4u; padding: 16u 8u; color: var(--pro-muted); text-align: center; }
    .bone { display: grid; gap: 3u; } .bone::before { content: ""; width: 100%; aspect-ratio: var(--ratio, 16 / 9); border-radius: var(--pro-radius); background: var(--pro-sunken); box-shadow: 0 0 0 1px var(--pro-line); } .bone i { width: 60%; height: 8u; margin: calc((var(--pro-leading) - 8u) / 2) 0; border-radius: 2px; background: var(--pro-line); }
    .list .bone { grid-template-columns: 16u 48u 1fr; align-items: center; gap: 0 8u; height: 36u; padding: 2u 6u; } .list .bone::before { grid-column: 2; } .list .bone i { width: 40%; }
  `)];
  build() {
    this.shadowRoot.innerHTML = `${overHtml}<div class="in"><slot></slot><slot name="busy">${'<div class="bone" aria-hidden="true"><i></i></div>'.repeat(8)}</slot></div><div class="say wait"></div><div class="say none"><slot name="none">Nothing by that name</slot></div><div class="say empty"><slot name="empty">Nothing here yet</slot></div><div class="foot"><pro-slider bare label="Size" min="80" max="240" step="4" unit="px"></pro-slider></div>`;
    const grid = this.$('.in'), size = this.$('pro-slider'), on = (e) => e.composedPath().find((n) => n.localName === 'pro-tile');
    // Under headings the rows are not all as long, so up and down go to what stands there.
    this.addEventListener('keydown', (e) => {
      const way = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = way && this.heads.length ? this.stops : [], x = all.find((t) => t === e.composedPath()[0]); if (!x || e.metaKey || e.ctrlKey || e.altKey) return;
      const top = x.offsetTop, there = all.filter((t) => (t.offsetTop - top) * way > 4), row = Math[way > 0 ? 'min' : 'max'](...there.map((t) => t.offsetTop)), to = there.filter((t) => t.offsetTop === row).sort((a, b) => Math.abs(a.offsetLeft - x.offsetLeft) - Math.abs(b.offsetLeft - x.offsetLeft))[0];
      e.preventDefault(); e.stopImmediatePropagation(); if (to) this.walk.to(all.indexOf(to), e);
    });
    this.addEventListener('keydown', (e) => { const h = e.composedPath()[0]; if (this.heads.includes(h) && isPress(e)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.fold(h, !h.open); } });
    this.walk = roving(this, {
      items: () => this.stops, text: (x) => x.label, columns: () => this.columns,
      go: (x, e) => { const s = scrollerOf(this); if (s) reveal(s, x); if (x.localName !== 'pro-tile') return; if (this.view === 'row') this.ends.seen(x); if (this.many && e?.shiftKey && !this.disabled) this.reach(x); else if (this.arrowsChoose && !x.disabled && !this.disabled) this.runs([x.value]); },
    });
    // While it is off the browser tells of no click on it, but of the pointer it does.
    grid.addEventListener('pointerup', () => this.refuses());
    let last = null;
    this.addEventListener('click', (e) => {
      const x = on(e);
      if (!x || e.composedPath().some((n) => n.slot === 'tools')) return;
      if (this.disabled || x.refuses()) return;
      const two = last?.x === x && e.timeStamp - last.t < 400 && !e.shiftKey && !e.metaKey && !e.ctrlKey;
      last = two ? null : { x, t: e.timeStamp };
      if (two) { this.emit('use', { value: x.value }); return; }
      // A finger has no key to hold, so where several may be each tap adds one. With `adds` each press does.
      if (this.many && e.shiftKey) this.reach(x); else this.press(x, this.many && (this.adds || e.metaKey || e.ctrlKey || byFinger()));
      if (still()) x.plays();
    });
    this.addEventListener('mousedown', (e) => { if (e.shiftKey && on(e)) e.preventDefault(); });
    this.addEventListener('keydown', (e) => {
      const x = e.composedPath()[0], all = this.many && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a';
      if (x.localName !== 'pro-tile' || (!all && !isPress(e))) return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat || this.refuses()) return;
      if (all) this.pick(this.shown.filter((t) => !t.disabled).map((t) => t.value)); else if (!x.refuses()) { if (e.key === 'Enter') this.emit('use', { value: x.value }); else this.press(x, this.many); }
    });
    for (const type of ['input', 'change', 'grab', 'release']) size.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'input') this.size = size.value; if (type === 'change') this.emit('size', { value: size.value }); });
    this.$('slot').addEventListener('slotchange', () => this.draw());
    // What a search hides or an app takes away changes what is shown.
    this._watch = new MutationObserver(() => this.touch());
    let width = 0; this._wide = new ResizeObserver(([r]) => { if (Math.abs(r.contentRect.width - width) > 1) { width = r.contentRect.width; for (const x of this.shown) x.fit(); } });
    this._wide.observe(grid); this.look();
    let room = 0; new ResizeObserver(([r]) => { if (r.contentRect.width !== room) { room = r.contentRect.width; this.along(true); } }).observe(this);
  }
  look() { this._watch.observe(this, { subtree: true, attributes: true, attributeFilter: ['hidden', 'disabled'] }); }
  connectedCallback() { super.connectedCallback(); this.look(); }
  disconnectedCallback() { super.disconnectedCallback(); this._watch.disconnect(); }
  get all() { return [...this.querySelectorAll('pro-tile')]; }
  get shown() { return this.all.filter((x) => !x.hidden && !x.hasAttribute('data-folded')); }
  get heads() { return [...this.children].filter((c) => c.localName === 'pro-list-head'); }
  // Everything the arrows go to, in order.
  get stops() { return [...this.querySelectorAll('pro-tile, pro-list-head')].filter((x) => !x.hidden && !x.hasAttribute('data-folded') && (this.disabled ? this.why : !x.disabled || x.why)); }
  fold(head, open, all) { for (const h of all ? this.heads : [head]) if (h.open !== open) { h.open = open; h.emit('fold', { open, value: h.label }); } this.draw(); }
  // A heading with nothing left under it, as in a search, goes too.
  folds() { let head = null, n = 0, seen = 0; const ends = () => { const gone = n > 0 && !seen; if (head && gone !== Boolean(head._gone)) head.hidden = head._gone = gone; }; for (const c of this.children) if (c.localName === 'pro-list-head') { ends(); head = c; n = seen = 0; } else if (head) { n += 1; seen += !c.hidden; c.toggleAttribute('data-folded', !head.open && !this.hasAttribute('searching')); } ends(); }
  get chosen() { return this.many ? (this.value ? this.value.split(',') : []) : this.value ? [this.value] : []; }
  // How many stand beside each other now.
  get columns() { if (this.heads.length && this.view !== 'list') { const rows = {}; for (const x of this.shown) rows[x.offsetTop] = (rows[x.offsetTop] ?? 0) + 1; return Math.max(1, ...Object.values(rows)); } const all = this.shown, top = all[0]?.offsetTop, i = all.findIndex((x) => x.offsetTop !== top); return this.view === 'list' ? 1 : i < 0 ? Math.max(1, all.length) : i; }

  // With `view="row"` they stay one line that scrolls, and the chosen one comes in view.
  along(again) {
    const row = this.view === 'row', grid = this.$('.in'), at = this.chosen[0];
    if (row) this.ends ??= sideways(grid, () => this.shown);
    this.toggleAttribute('data-row', row); grid.classList.toggle('side', row);
    if (!row) { this.ends?.show(); return; }
    this.ends.fit();
    // Until it is chosen again, a person who scrolls away from it stays there.
    const x = (again || at !== this._was) && this.shown.find((t) => t.value === at); if (x) { this._was = at; this.ends.seen(x); }
  }

  sorted(list) { return this.all.map((x) => x.value).filter((v) => list.includes(v)).join(','); }
  pick(list, run) {
    const from = this.value, to = this.sorted(list); if (from === to || !may(this, from, to)) return;
    if (run) this.run(from, (was) => { if (was !== this.value) this.emit('change', { from: was, to: this.value }); });
    this.restore(to); if (!run) this.emit('change', { from, to });
  }
  runs(list) { this.pick(list, true); }
  press(x, more) { const now = this.chosen; this._anchor = more && now.includes(x.value) ? null : x; this.pick(more ? (now.includes(x.value) ? now.filter((v) => v !== x.value) : [...now, x.value]) : [x.value]); }
  // From where the last one was chosen to here.
  reach(x) { const all = this.shown, a = Math.max(0, all.indexOf(this._anchor ?? all.find((t) => t.selected))), b = all.indexOf(x); this.runs(all.slice(Math.min(a, b), Math.max(a, b) + 1).filter((t) => !t.disabled).map((t) => t.value)); }
  restore(v) { this.value = v; this.emit('input', { value: v }); }

  draw() {
    if (this.heads.length) this.folds();
    const { all, chosen } = this, stops = this.stops, list = this.view === 'list', grid = this.$('.in');
    this.setAttribute('role', 'listbox'); this.setAttribute('aria-disabled', this.disabled); this.setAttribute('aria-multiselectable', this.many); this.setAttribute('aria-busy', Boolean(this.busy)); if (this.label) this.setAttribute('aria-label', this.label);
    drawOver(this);
    grid.style.setProperty('--size', this.size); grid.style.setProperty('--share', this.most > 0 ? `calc((100% - ${this.most - 1} * var(--pro-space)) / ${this.most} - 1px)` : '0px'); this.style.setProperty('--ratio', this.ratio.replace(':', '/')); grid.classList.toggle('list', list);
    for (const x of all) { x.selected = chosen.includes(x.value); for (const [name, is] of [['list', list], ['off', this.disabled]]) if (x.hasAttribute(name) !== is) { x.toggleAttribute(name, is); x.touch?.(); } if (!stops.includes(x)) x.tabIndex = -1; }
    const some = all.some((x) => !x.hidden) || this.heads.some((h) => !h.hidden);
    const wait = this.$('.wait'); wait.textContent = wordsOf(this.busy); wait.hidden = !wait.textContent; this.$('slot[name=busy]').hidden = !this.busy; grid.hidden = !some && !this.busy;
    this.$('.empty').hidden = all.length > 0 || Boolean(this.busy); this.$('.none').hidden = !all.length || some || Boolean(this.busy);
    this.along();
    this.$('.foot').hidden = !this.showSize || list; const s = this.$('pro-slider'); if (s.value !== this.size) s.value = this.size; s.disabled = this.disabled;
    if (this.matches(':focus-within')) this.walk.sync(); else this.walk.at = Math.max(0, stops.findIndex((x) => x.selected));
  }
}
ProTile.define('pro-tile'); ProTiles.define('pro-tiles');
