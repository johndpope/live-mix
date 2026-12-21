// A colour to press, and a colour to choose.
import { ProElement, sheet, esc, named, setHtml, describe } from '../core/element.js';
import { contrast, hexOf, partsOf, readColour } from '../core/colour.js';
import { float } from '../core/float.js';
import { drag } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { roving } from '../core/roving.js';
import { pressed, pressedPicture } from '../core/tint.js';
import { clamp } from '../core/value.js';
import { rowCss, labelHtml, drawLabel, resets, keysCss, keysHtml, wireKeys, drawKeys, afterPress } from './numbers.js';
import { readout } from '../core/readout.js';
import { signCss, listCss, flip, unflip, setText, signOf } from './lines.js';
import './text.js';

const toHsl = (v) => {
  const [r, g, b, a] = partsOf(v).map((n, i) => (i < 3 ? n / 255 : n)), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0, l: l * 100, a };
};
const toHex = ({ h, s, l, a }) => { const f = (n) => { const k = (n + h / 30) % 12, m = s / 100 * Math.min(l, 100 - l); return (l - m * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 2.55; }; return hexOf([f(0), f(8), f(4), a]); };

const swatchCss = sheet(`
  .dot { flex: none; display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); --pro-ring-offset: 0px; }
  .ink { --e: var(--pro-edge); position: relative; display: block; width: var(--pro-small); height: var(--pro-small); overflow: hidden; border-radius: var(--pro-radius); background: repeating-conic-gradient(var(--pro-edge) 0 25%, var(--pro-over) 0 50%) 0 0 / 8u 8u; } .ink::before { content: ""; position: absolute; inset: 0; background: var(--c); border-radius: inherit; box-shadow: inset 0 0 0 1px var(--e); }
  .ink.no { background: var(--pro-sunken); } .ink.no::after { content: ""; position: absolute; left: -15%; right: -15%; top: calc(50% - 1px); height: 2px; background: var(--pro-danger); transform: rotate(-45deg); } .ink.some::after { left: 25%; right: 25%; background: var(--pro-muted); transform: none; }
  @hover { .dot:hover .ink { --e: var(--pro-text); } }
  .is .ink { box-shadow: 0 0 0 1px var(--pro-ground), 0 0 0 3px var(--pro-text); } .dot.is { --pro-ring-offset: 2px; }
  .dot:not(:disabled, [aria-disabled=true]):active .ink { filter: ${pressedPicture}; }
`);
const ink = (c, mixed) => `<i class="ink${mixed ? ' no some' : c ? '' : ' no'}" data-css="--c:${esc(c || 'transparent')}"></i>`;

// One colour of several, or a colour that is on or off.
export class ProSwatch extends ProElement {
  static focuses = true;
  static presses = 'button';
  static says = 'A colour to choose.';
  static help = { mouse: [['Click', 'Chooses it']], finger: [['Tap', 'Chooses it']] };
  static props = { value: '', label: '', on: false, disabled: false, why: '', controlled: false };
  static css = [swatchCss, sheet(':host { display: inline-block; vertical-align: top; } :host([disabled]) .ink { opacity: .4; }')];
  build() { this.shadowRoot.innerHTML = '<button type="button" class="dot"></button>'; this.$('button').addEventListener('click', () => { if (!this.refuses()) flip(this); }); }
  restore(v) { unflip(this, v); }
  draw() {
    const b = this.$('button'), name = named(this, this.value || 'No colour'), html = ink(this.value);
    if (this._html !== html) { this._html = html; setHtml(b, html); }
    b.classList.toggle('is', this.on); b.setAttribute('aria-pressed', this.on); b.setAttribute('aria-label', name); b.title = (this.disabled && this.why) || ''; this.standing(b);
  }
}

const NAMES = 'Teal, Violet, Ochre, Green, Plum, Blue, Rust, Slate'.split(', ');
let kept = [], as = 'HSL'; // For all of them in this page.

// A colour as words that may be typed, and as a square, a strip and three numbers
// that are moved. It keeps its hue while it is grey or black, so going through
// black and back gives the same colour.
export class ProColour extends ProElement {
  static formAssociated = true;
  static focuses = true;
  static says = 'A colour, typed, chosen or taken from the screen.';
  static help = { mouse: [['Click the colour', 'Opens the square'], ['Drag', 'Changes it'], ['⇧ drag', 'Finer'], ['Esc', 'Puts it back'], ['Double-click the name', 'Back to the default']], finger: [['Tap the colour', 'Opens the square'], ['Drag', 'Changes it']] };
  static props = { label: '', name: '', value: '#7fd0bd', called: '', alpha: false, names: '', kept: false, palette: false, none: false, against: '', default: '', inherited: '', own: false, keyframe: '', keyframeEnds: '', keyframeClear: false, disabled: false, why: '', bare: false, mixed: false };
  static css = [signCss, listCss, swatchCss, sheet(`${rowCss}${keysCss}
    :host { align-items: start; } .label { min-height: var(--pro-row); align-self: start; } .col { min-width: 0; } .line { display: flex; flex-wrap: wrap; gap: 2u; } .line pro-text { flex: 1; min-width: min(100%, 56u); } .line.lent pro-text { font-style: italic; --pro-text: var(--pro-muted); } .line:has(.keys:not([hidden])) pro-text { min-width: 76u; } .line .keys { margin-left: 2u; }
    .set { display: flex; flex-wrap: wrap; margin-left: -2u; } .apart { color: var(--pro-muted); } .apart.low { color: var(--pro-warn); } .apart .number { font-size: inherit; }
    :host([disabled]) { color: var(--pro-off); } :host([disabled]) .ink { opacity: .4; } .line .dot { margin-left: -2u; } .line .dot[aria-expanded=true] .ink { --e: var(--pro-text); }
    .float.pop { width: 232u; padding: 8u; } .float.pop:popover-open { display: grid; gap: 8u; overflow: auto; }
    .square { position: relative; height: 132u; border-radius: var(--pro-radius); cursor: crosshair; touch-action: none; background: linear-gradient(#fff, #fff0 50%, #0000 50%, #000), linear-gradient(90deg, hsl(0 0% 50%), hsl(var(--h) 100% 50%)); }
    .strip { position: relative; height: 16u; margin: calc((max(24u, var(--pro-grip)) - 16u) / 2 - 4u) 0; border-radius: var(--pro-radius); touch-action: none; cursor: ew-resize; } .strip::before { content: ""; position: absolute; inset: calc((16u - max(24u, var(--pro-grip))) / 2) 0; }
    .hue { background: linear-gradient(90deg, hsl(0 100% 50%), hsl(60 100% 50%), hsl(120 100% 50%), hsl(180 100% 50%), hsl(240 100% 50%), hsl(300 100% 50%), hsl(360 100% 50%)); } .alpha { background: linear-gradient(90deg, transparent, var(--full)), repeating-conic-gradient(var(--pro-edge) 0 25%, var(--pro-over) 0 50%) 0 0 / 8u 8u; }
    .puck, .bar { position: absolute; pointer-events: none; background: var(--c); border: 2px solid var(--pro-over); box-shadow: 0 0 0 1px var(--pro-over-edge), inset 0 0 0 1px var(--pro-over-edge); } .puck { width: 14u; height: 14u; margin: -7u; border-radius: 50%; } .bar { top: -2u; bottom: -2u; width: 8u; margin-left: -4u; border-radius: 3u; }
    .puck:focus-visible, .strip:focus-visible .bar { outline: 2px solid var(--pro-accent); outline-offset: 2px; } .strip:focus-visible { outline: none; } .puck.also { background: none; border: 0; box-shadow: none; }
    .nums { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto auto; gap: 4u; align-items: center; } .nums button { height: var(--pro-row); min-width: var(--pro-row); display: grid; place-items: center; border-radius: var(--pro-radius); font-size: var(--pro-label-size); color: var(--pro-muted); } @hover { .nums button:hover { background: var(--pro-sunken); color: var(--pro-text); } } .nums button:active { background: ${pressed()}; color: var(--pro-text); }
    .some .label { min-height: 0; padding: 0; } .pop .is .ink { box-shadow: 0 0 0 1px var(--pro-raised), 0 0 0 3px var(--pro-text); }
  `)];
  constructor() { super(); this.c = { h: 0, s: 0, l: 50, a: 1 }; }
  get value() { return this._p.value; }
  set value(v) {
    v = readColour(v ?? '') ?? String(v ?? '');
    if (v === this._p.value) return;
    // What the app sets while a hand is on it waits, and comes in if nothing was changed.
    if (this._from !== undefined && !this._live) { this._aside = v; return; }
    this._p.value = v; this.touch();
    if (this.field?.wrong) this.field.wrong = '';
  }
  // Not the arrow before it, which puts it back. A row of colours is reached where Tab reaches it.
  focus(how) { this.drawn(); if (this._built) this.$(this.palette ? '.set .dot[tabindex="0"]' : '.open')?.focus(how); }

  build() {
    this.shadowRoot.innerHTML = `${labelHtml}<div class="col"><div class="line"><button type="button" class="dot open" aria-haspopup="dialog" aria-expanded="false"></button><pro-text bare></pro-text>${keysHtml}</div><div class="set" role="radiogroup"></div><div class="wrong-why apart" hidden></div></div>`;
    const field = this.field = this.$('pro-text'), set = this.$('.set');
    this.$('.open').addEventListener('click', () => { if (!this.refuses()) this.opens(); });
    this.$('.open').addEventListener('keydown', (e) => { if (/^(Delete|Backspace)$/.test(e.key) && this.changed) { e.preventDefault(); this.reset(); } });
    for (const type of ['input', 'change', 'grab', 'release', 'refused']) field.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'input') field.wrong = '';
      if (type !== 'change') return;
      const said = e.detail.to.trim(), named = this.named.find((o) => o.name.toLowerCase() === said.toLowerCase()), v = named?.value ?? readColour(said);
      if (v) { this.begin(); this.puts(this.alpha ? v : v.slice(0, 7), named?.name); this.done(); }
      field.restore(this.shown);
      if (v) field.wrong = ''; else afterPress(() => { field.wrong = said ? `“${said}” is no colour` : 'A colour is needed'; });
    });
    // As in a field of a number: until the next colour, or a press elsewhere.
    this.hear(window, 'click', (e) => { if (field.wrong && !e.composedPath().includes(this)) field.wrong = ''; }, true);
    this.dots(set, () => this.inks); wireKeys(this); resets(this);
  }
  disconnectedCallback() { super.disconnectedCallback(); this.done(); this.pop?.close(); }

  // One change by a person, however it is made.
  // One that comes from elsewhere is none of its own until a person gives it one, as in a field.
  get lent() { return Boolean(this.inherited) && !this.own; }
  get told() { return this.mixed || this.lent ? null : this.value; }
  get rest() { return readColour(this.default) ?? this._lent ?? this.value; }
  get changed() { return this.inherited ? this.own : Boolean(this.default) && (this.mixed || this.value !== readColour(this.default)); }
  reset() {
    if (this.disabled || (this.inherited && !this.own)) return;
    this.begin(); this.puts(this.rest); if (this.inherited) this.own = false; this.done();
  }
  begin() { this._burst = clearTimeout(this._burst); if (this._from !== undefined) return; if (this.lent) this._lent = this.value; this._from = this.told; this._start = this.value; this._called = this.called; this._was = { ...this.c }; this.take(); }
  // `called`: the one of `names` it was given by, for an app that keeps the name. It stands in the field then.
  puts(v, called = '') { if (v === this.value && called === this.called && this.told !== null) { this.touch(); return; } if (this.inherited) this.own = true; this._live = true; this.mixed = false; this.value = v; this.called = called; this._live = false; this.emit('input', { value: v, called }); }
  moves(next) { Object.assign(this.c, next); this.puts(toHex(this.c)); this.renew(); }
  done(back) {
    this._burst = clearTimeout(this._burst);
    const from = this._from, aside = this._aside;
    if (from === undefined) return;
    this._from = this._aside = undefined;
    if (back) { this.c = this._was; if (from !== this.told) { this._live = true; if (from === null && this.inherited) this.own = false; else this.mixed = from === null; this.value = this._start; this.called = this._called; this._live = false; this.emit('input', { value: from, called: this.called }); } } else if (from !== this.told) { if (this.value[0] === '#') kept = [this.value, ...kept.filter((k) => k !== this.value)].slice(0, 8); this.emit('change', { from, to: this.told }); }
    if (aside !== undefined && (back || from === this.told)) this.value = aside;
    this.leave(); this.draw();
  }
  // Keys come in runs, and one run is one change.
  soon() { clearTimeout(this._burst); this._burst = setTimeout(() => this.done(), 500); }
  restore(v) { if (v === null && this.inherited) { this.value = this.rest; this.own = false; } else { this.mixed = v === null; if (this.inherited) this.own = true; } if (v !== null) this.value = v; this.emit('input', { value: v }); }

  // The eight a lane, a clip or a strip may have, by the names they go by.
  get inks() { return [...(this.none ? [{ value: '', name: 'As the lane', ink: '' }] : []), ...NAMES.map((name, i) => ({ value: String(i + 1), name, ink: `var(--pro-clip-${i + 1})` }))]; }
  // Colours in a row: one stop for Tab, and the arrows choose.
  dots(el, list) {
    const pick = (b) => { this.begin(); this.puts(b.dataset.v, b.dataset.called); };
    const walk = roving(el, { items: () => [...el.querySelectorAll('.dot')], across: true, down: true, type: false, go: (b) => { if (this.disabled) return; pick(b); this.soon(); } });
    el.addEventListener('click', (e) => { const b = e.target.closest('.dot'); if (b && !this.refuses()) { pick(b); this.done(); } });
    el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget)) this.done(); });
    const draw = () => {
      const all = list(), html = all.map((o) => `<button type="button" class="dot" role="radio" data-v="${esc(o.value)}"${o.called ? ` data-called="${esc(o.called)}"` : ''} aria-label="${esc(o.name)}" data-pro-tip="${esc(o.name)}">${ink(o.ink)}</button>`).join('');
      if (el._html !== html) { el._html = html; setHtml(el, html); }
      const bs = [...el.children], on = this.mixed ? -1 : all.findIndex((o) => o.value === this.value);
      bs.forEach((b, i) => { b.classList.toggle('is', i === on); b.setAttribute('aria-checked', i === on); b.setAttribute('aria-disabled', this.disabled); b.disabled = this.disabled && !this.why; if (this.disabled && this.why) b.dataset.proSays = this.why; else delete b.dataset.proSays; });
      describe(el, this.disabled && this.why);
      if (on >= 0 || !el.contains(this.shadowRoot.activeElement)) walk.at = Math.max(0, on);
    };
    (this._dots ??= []).push(draw);
  }

  opens() {
    if (!this.pop) this.makes();
    this._kept = kept; this.follow(); this.renew();
    this.pop.toggle(this.$('.open')); this.$('.open').setAttribute('aria-expanded', this.pop.open);
  }
  makes() {
    const f = this.pop = float(this, { focus: 'first', role: 'dialog', label: this.label || 'Colour', className: 'pop', onclose: () => { this.done(); this.$('.open').setAttribute('aria-expanded', false); } });
    f.el.innerHTML = `<div class="square"><i class="puck" role="slider" tabindex="0" data-k="s" aria-label="Saturation" aria-valuemin="0" aria-valuemax="100"></i><i class="puck also" role="slider" tabindex="-1" data-k="l" aria-label="Lightness" aria-valuemin="0" aria-valuemax="100"></i></div>
      <div class="strip hue" role="slider" tabindex="0" aria-label="Hue" aria-valuemin="0" aria-valuemax="360"><i class="bar"></i></div><div class="strip alpha" role="slider" tabindex="0" aria-label="How solid" aria-valuemin="0" aria-valuemax="100"><i class="bar"></i></div>
      <div class="nums"><pro-field bare min="0"></pro-field><pro-field bare min="0"></pro-field><pro-field bare min="0"></pro-field><button type="button" class="as"></button><button type="button" class="drop" aria-label="Take it from the screen" data-pro-tip="Take it from the screen">${icon('eyedropper')}</button></div>
      <div class="some names"><div class="label">Named</div><div class="set" role="radiogroup" aria-label="Named"></div></div><div class="some kept"><div class="label">Used before</div><div class="set" role="radiogroup" aria-label="Used before"></div></div>`;
    const $ = (s) => f.el.querySelector(s), square = $('.square'), [sat, light] = square.children;
    const follows = (el, set, text) => drag(el, {
      slop: 0,
      start: (g) => { this.begin(); const r = el.getBoundingClientRect(); this._at = { x: clamp((g.x0 - r.left) / r.width, 0, 1), y: clamp((g.y0 - r.top) / r.height, 0, 1), r }; set(this._at); },
      move: (g) => { const p = this._at; p.x = clamp(p.x + g.stepX / p.r.width, 0, 1); p.y = clamp(p.y + g.stepY / p.r.height, 0, 1); set(p); if (g.touch) readout.at(g, text()); },
      end: () => { readout.hide(); this.done(); }, click: () => this.done(), cancel: () => { readout.hide(); this.done(true); this.renew(); },
    });
    const key = (el, how) => el.addEventListener('keydown', (e) => { const n = how(e); if (!n || e.metaKey || e.ctrlKey) return; e.preventDefault(); e.stopPropagation(); this.begin(); this.moves(n); this.soon(); });
    const step = (e) => (e.shiftKey ? 0.1 : 1);
    follows(square, (p) => this.moves({ s: p.x * 100, l: 100 - p.y * 100 }), () => this.value);
    // Left and right are one slider and up and down the other, and the focus goes along so that each says its own number.
    for (const el of [sat, light]) key(el, (e) => {
      const d = { ArrowLeft: ['s', -1], ArrowRight: ['s', 1], ArrowUp: ['l', 1], ArrowDown: ['l', -1], PageUp: ['l', 10], PageDown: ['l', -10], Home: ['s', -100], End: ['s', 100] }[e.key];
      if (!d) return null;
      (d[0] === 's' ? sat : light).focus();
      return { [d[0]]: clamp(this.c[d[0]] + d[1] * (Math.abs(d[1]) === 1 ? step(e) : 1), 0, 100) };
    });
    const strip = (el, k, most) => {
      follows(el, (p) => this.moves({ [k]: p.x * most }), () => el.getAttribute('aria-valuetext'));
      key(el, (e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 10, PageDown: -10, Home: -1e3, End: 1e3 }[e.key]; return d && { [k]: clamp(this.c[k] + d * (Math.abs(d) === 1 ? step(e) : 1) * (most === 1 ? 0.01 : 1), 0, most) }; });
    };
    strip($('.hue'), 'h', 360); strip($('.alpha'), 'a', 1);
    [...f.el.querySelectorAll('pro-field')].forEach((n, i) => { for (const type of ['input', 'change', 'grab', 'release']) n.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'change') this.done();
      if (type !== 'input') return;
      this.begin();
      if (as === 'HSL') this.moves({ ['hsl'[i]]: n.value }); else { const all = partsOf(toHex({ ...this.c, a: 1 })); all[i] = n.value; all[3] = this.c.a; this.puts(hexOf(all)); this.follow(); this.renew(); }
    }); });
    $('.as').addEventListener('click', () => { as = as === 'HSL' ? 'RGB' : 'HSL'; this.renew(); });
    $('.drop').hidden = !globalThis.EyeDropper;
    $('.drop').addEventListener('click', async () => { try { const { sRGBHex } = await new globalThis.EyeDropper().open(); this.begin(); this.puts(readColour(sRGBHex)); this.done(); } catch { /* Escape there takes nothing. */ } });
    for (const [el, list] of [[$('.names .set'), () => [...(this.none ? [{ value: '', name: 'No colour', ink: '' }] : []), ...this.named]], [$('.kept .set'), () => (this._kept ?? []).map((v) => ({ value: v, name: v, ink: v }))]]) this.dots(el, list);
    f.el.addEventListener('focusout', (e) => { if (this._burst && !e.target.closest('.square, .strip, .set')?.contains(e.relatedTarget)) this.done(); });
  }
  get named() { return this.names.split(/,(?![^(]*\))/).filter((n) => n.trim()).map((n) => { const i = n.indexOf(':'), v = readColour(n.slice(i + 1)); const called = n.slice(0, i).trim(); return { value: v, name: called || v, called, ink: v }; }).filter((o) => o.value); }

  // The hue of the value, unless it has none of its own.
  follow() {
    const v = this.value;
    if (v[0] !== '#' || toHex(this.c) === v) return;
    const n = toHsl(v);
    if (n.l <= 0 || n.l >= 100) { n.s = this.c.s; n.h = this.c.h; } else if (!n.s) n.h = this.c.h;
    this.c = n;
  }
  get shown() { return this.palette || this.mixed ? '' : this.called || this.value; }
  renew() {
    const f = this.pop;
    if (!f) return;
    const { h, s, l, a } = this.c, $ = (q) => f.el.querySelector(q), full = toHex({ h, s, l, a: 1 }), [sat, light] = $('.square').children, n = (v) => Math.round(v * 10) / 10;
    f.el.style.setProperty('--h', h); f.el.style.setProperty('--full', full);
    for (const el of [sat, light]) { el.style.left = `${s}%`; el.style.top = `${100 - l}%`; } sat.style.setProperty('--c', full);
    sat.setAttribute('aria-valuenow', n(s)); light.setAttribute('aria-valuenow', n(l));
    const put = (el, p, c, now, text) => { const bar = el.firstElementChild; bar.style.left = `${p * 100}%`; bar.style.setProperty('--c', c); el.setAttribute('aria-valuenow', now); el.setAttribute('aria-valuetext', text); };
    put($('.hue'), h / 360, `hsl(${h} 100% 50%)`, n(h), `${n(h)}°`); put($('.alpha'), a, 'transparent', Math.round(a * 100), `${Math.round(a * 100)}%`); $('.alpha').hidden = !this.alpha;
    const hsl = as === 'HSL', all = hsl ? [h, s, l] : partsOf(full);
    [...f.el.querySelectorAll('pro-field')].forEach((el, i) => { el.short = as[i]; el.label = (hsl ? ['Hue', 'Saturation', 'Lightness'] : ['Red', 'Green', 'Blue'])[i]; el.max = hsl ? (i ? 100 : 360) : 255; const v = Math.round(all[i]); if (!el.held && !el.editing && el.value !== v) el.value = v; });
    const b = $('.as'); setText(b, as); b.setAttribute('aria-label', `${as}, show ${hsl ? 'RGB' : 'HSL'}`);
    for (const d of this._dots) d();
    $('.names').hidden = !this.none && !this.named.length; $('.kept').hidden = !this.kept || !this._kept?.length;
  }

  draw() {
    const { palette, value } = this, open = this.$('.open'), html = ink(this.mixed ? '' : value, this.mixed);
    drawLabel(this); drawKeys(this); this.$('.line').hidden = palette; this.$('.line').classList.toggle('lent', this.lent); this.$('.set').hidden = !palette;
    this.$('.set').setAttribute('aria-label', named(this, 'Colour'));
    if (this._html !== html) { this._html = html; setHtml(open, html); }
    open.setAttribute('aria-label', `${named(this, 'Colour')}, open the square`); this.standing(open); if (this.lent) open.setAttribute('aria-description', this.inherited);
    const f = this.field; Object.assign(f, { label: '', disabled: this.disabled, why: this.why, mixed: this.mixed, placeholder: value ? '' : 'No colour' }); f.setAttribute('aria-label', named(this, 'Colour')); if (!f.writes && !this.mixed) f.value = this.shown;
    if (!this.pop) for (const d of this._dots) d();
    const on = this.against && value[0] === '#' ? readColour(this.against) : null, apart = this.$('.apart'); apart.hidden = !on || palette;
    if (on) { const n = contrast(value, on), low = n < 4.5; apart.classList.toggle('low', low); apart.innerHTML = `${low ? signOf('warning') : ''}<span>${Math.floor(n * 10) / 10} to 1${low ? ', hard to read' : ''}</span>`; }
    this.follow(); this.renew();
  }
}
ProSwatch.define('pro-swatch'); ProColour.define('pro-colour');
