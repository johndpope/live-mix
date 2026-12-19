// One instrument, effect or tool: its name, its power and its controls. It only
// holds them. What each control says, it says itself.
import { ProElement, downCss, sheet, wordsOf, describe } from '../core/element.js';
import { hold } from '../core/gesture.js';
import { contrast, hexOf, inkOn, mix, partsOf, readColour } from '../core/colour.js';
import { icon } from '../core/icons.js';
import { rename } from '../core/rename.js';
import { sized } from '../core/sized.js';
import { middleCut } from '../core/text.js';
import { softly } from '../core/press.js';
import { lampCss, offCss, offHtml, quiet, turn } from './helpers.js';
import './press.js';
import { signCss, signOf } from './lines.js';
import { stateWord } from './state.js';

const rgb = (c) => partsOf(readColour(c) ?? '#888888').slice(0, 3);
// Moves a colour to the ink until it is read on all of these grounds.
const push = (c, ink, grounds, least) => { for (let n = 0; ; n += 0.05) { const to = mix(c, ink, Math.min(1, n)); if (n >= 1 || grounds.every((g) => contrast(to, g) >= least)) return to; } };
const SIGNALS = ['accent', 'note', 'warn', 'danger', 'good', 'automation', 'solo', 'mute', 'record'];

// Every colour inside a device that has its own ground or accent, from those two.
export function plate(ground, accent, now) {
  const set = {}, put = (name, c) => { set[`--pro-${name}`] = hexOf(c); };
  let g, ink, all;
  if (ground) {
    g = rgb(ground); ink = rgb(inkOn(g)); const away = ink.map((v) => 255 - v), up = mix(g, ink, 0.1);
    // Halfway between black and white there is no room to come nearer to the ink.
    const raised = contrast(up, ink) > 4.8 ? up : mix(g, away, 0.1), sunken = mix(g, away, 0.14); all = [g, raised, sunken];
    for (const [k, c] of Object.entries({ ground: g, panel: g, raised, sunken, line: mix(g, ink, 0.18), text: push(mix(ink, g, 0.08), ink, all, 4.5), muted: push(mix(g, ink, 0.6), ink, all, 4.5), edge: push(mix(g, ink, 0.4), ink, all, 3), off: push(mix(g, ink, 0.4), ink, all, 3) })) put(k, c);
    put('field', sunken); put('on-off', rgb(inkOn(rgb(set['--pro-off']))));
  } else { all = ['panel', 'raised', 'sunken'].map((k) => rgb(now(k))); ink = rgb(now('text')); }
  for (const k of ground ? SIGNALS : ['accent']) { const c = push(rgb(k === 'accent' && accent ? accent : now(k)), ink, all, 4.5); put(k, c); if (!/note|good/.test(k)) put(`on-${k}`, rgb(inkOn(c))); if (/accent|note/.test(k)) set[`--pro-${k}-soft`] = `${hexOf(c)}2b`; }
  return set;
}
const schemes = new Set();
let watch = null;

export class ProDevice extends ProElement {
  static says = 'One instrument or effect: its name, its power and its controls.';
  static help = { mouse: [['Click the power sign', 'Off, and on again'], ['Double-click the name', 'Opens it large'], ['F2', 'Gives it a name'], ['Delete', 'Takes it out']], finger: [['Tap the power sign', 'Off, and on again'], ['Hold the name', 'Opens its menu']] };
  // look: flat, upright, spread, dense. `kind` is what it is, `label` what the person calls it.
  static props = { value: '', kind: '', label: '', on: true, look: 'flat', ground: '', accent: '', open: true, summary: '', rows: null, width: null, missing: false, busy: false, failed: '', selected: false, disabled: false, why: '' };
  static css = [downCss, signCss, sheet(`
    :host { display: block; min-width: 0; scroll-snap-align: var(--snap, none); border-radius: var(--pro-radius); } :host([selected]) { outline: 2px solid var(--pro-accent); outline-offset: 0; } :host(:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: 2px; }
    .plate { height: 100%; display: flex; flex-direction: column; background: var(--pro-panel); color: var(--pro-text); border: 1px solid var(--pro-line); border-radius: inherit; }
    .head { display: flex; align-items: center; gap: 2u; min-height: var(--pro-head); padding: 0 2u; touch-action: pan-x pan-y; }
    .b { flex: none; position: relative; width: var(--pro-row); height: var(--pro-row); display: grid; place-items: center; color: var(--pro-muted); border-radius: var(--pro-radius); } @hover { .b:hover { background: var(--pro-raised); color: var(--pro-text); } }
    ${lampCss} ${offCss} .title .no { margin-inline-start: -6u; }
    .title { position: relative; flex: 1 1 auto; min-width: 40u; display: flex; align-items: center; gap: 6u; align-self: stretch; padding: 0 4u; font-weight: 600; } .title b { font-weight: inherit; flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .sum { flex: 1 1 0; min-width: 0; font-weight: 400; display: flex; align-items: center; gap: 4u; overflow: visible; } .sum .w { min-width: 0; overflow: hidden; text-overflow: ellipsis; } .s { flex: none; display: grid; } .s:empty, .sum:has(.w:empty), .out:has(.s:empty), .out .w { display: none; } .sum.out { flex: none; } .sum.bad { color: var(--pro-danger); }
    .grip { flex: none; width: 14u; color: var(--pro-edge); cursor: grab; touch-action: none; position: relative; display: grid; place-items: center; } .grip::before { content: ""; position: absolute; inset: calc((var(--pro-icon) - var(--pro-grip)) / 2) -4u; } :host(:not([data-in])) .grip, :host([data-in=still]) .grip { display: none; } :host([data-in]:not([data-in=still])) .head { cursor: grab; } :host([data-in][aria-disabled=true]) :is(.head, .grip) { cursor: default; } :host([aria-disabled=true]) .grip { color: var(--pro-off); }
    .preset { flex: 0 1 auto; min-width: 80u; display: flex; } .preset ::slotted(*) { min-width: 80u; max-width: 100%; } .tools { flex: none; display: flex; align-items: center; } @hover { :host(:not(:hover, :focus-within)) .tools { opacity: 0; } } .reading { flex: none; display: flex; align-items: center; font: var(--pro-number-size)/1 var(--pro-figures); color: var(--pro-muted); }
    .steps { position: absolute; right: 0; display: flex; opacity: 0; pointer-events: none; background: var(--pro-panel); box-shadow: -4u 0 4u var(--pro-panel); border-radius: var(--pro-radius); } .steps [aria-disabled=true] { color: var(--pro-off); background: none; } :host(:focus-within) .steps { opacity: 1; pointer-events: auto; } @hover { .head:hover .steps { opacity: 1; pointer-events: auto; } }
    @media (hover: none) { .steps { position: static; margin-left: auto; opacity: 1; pointer-events: auto; background: none; box-shadow: none; } }
    .reading ::slotted(*) { margin: 0 4u; } .open .icon { transform: rotate(90deg); } .says { display: flex; align-items: center; gap: 6u; padding: 4u 8u; color: var(--pro-danger); } .says .icon { flex: none; } .says .t { flex: 1; min-width: 0; }
    .body { flex: 1; display: flex; flex-wrap: wrap; align-content: flex-start; gap: 8u; padding: 4u 8u 8u; min-width: 0; } .cells { flex: 999 1 200u; min-width: 0; display: flex; flex-wrap: wrap; gap: 8u 4u; align-items: flex-start; align-content: flex-start; }
    ::slotted([slot=display]) { flex: 1 1 160u; min-width: 120u; min-height: 72u; } .cells ::slotted(:is(pro-slider, pro-field, pro-select, pro-segment, pro-switch, pro-row, pro-curve, pro-eq, pro-envelope, pro-lfo, pro-bars, pro-keyboard, pro-chain)) { flex: 1 1 100%; min-width: 0; } .cells ::slotted([data-rest]) { display: none !important; }
    .rest { position: relative; width: 48u; height: calc(var(--pro-knob) + 16u); display: grid; place-items: center; color: var(--pro-muted); border: 1px solid var(--pro-line); border-radius: var(--pro-radius); } @hover { .rest:hover { color: var(--pro-text); border-color: var(--pro-edge); } } .rest.changed::after { content: ""; position: absolute; inset: 5u 5u auto auto; width: 6u; height: 6u; border-radius: 50%; background: var(--pro-accent); }
    :host([data-off]) :is(.preset, .reading, .body) { ${quiet} } :host([data-off]) .title b { color: var(--pro-muted); } :host([aria-disabled=true]) .title b { color: var(--pro-off); } :host([data-bad]:is([data-shut], [data-slim])) .title b { color: var(--pro-danger); } :host([data-gone]) .body { background: repeating-linear-gradient(135deg, transparent 0 7px, var(--pro-line) 7px 8px); }
    :host([data-look=upright]) { width: calc(var(--w, 200) * var(--pro-u)); } :host([data-look=upright]) .plate { --pro-label: calc(min(var(--w, 200) - 126, 88) * var(--pro-u)); } :is(:host([data-look=upright]) .head, .head.below) { flex-wrap: wrap; } :is(:host([data-look=upright]), .below) .title { flex-basis: 0; min-height: var(--pro-head); } :is(:host([data-look=upright]), .below) .preset { order: 9; flex: 1 0 100%; box-sizing: border-box; padding: 0 6u 4u; } :is(:host([data-look=upright]), .below) .preset ::slotted(*) { flex: 1; } :host([data-look=upright]) ::slotted([slot=display]) { flex: 0 0 100%; } :host([data-look=upright]) .cells { flex: 1 0 100%; justify-content: space-between; } :host([data-look=upright]) .cells ::slotted(pro-knob) { margin: 0; width: calc((100% - 8.1u) / 3); min-width: 52u; }
    :host([data-look=spread]) .body { display: grid; grid-template-columns: repeat(auto-fill, minmax(64u, 1fr)); justify-items: center; } :host([data-look=spread]) .cells { display: contents; } :host([data-look=spread]) ::slotted([slot=display]) { grid-area: 1 / 2 / span 2 / -2; min-height: 160u; justify-self: stretch; }
    :host([data-look=dense]) .body { --pro-knob: calc(28 * var(--pro-u)); padding: 0 4u 4u; gap: 4u; } :host([data-look=dense]) .cells { gap: 4u 0; }
    :host(:is([data-shut], [data-slim])) :is(.body, .says, .preset) { display: none; } :host([data-slim]) :is(.grip, .fold, .tools, .steps) { display: none; } :host([data-slim]) .title { min-width: 0; padding: 0; gap: 3u; font-weight: 400; font-size: var(--pro-hint-size); }
    /* Its power sign is drawn smaller than it is pressed, and is above the name beside it. */
    :host([data-slim]) .head { gap: 2u; padding: 0 0 0 2u; } :host([data-slim]) .power { --beyond: calc((var(--pro-row) - var(--pro-grip)) / 2) calc(22u - var(--pro-grip)) calc((var(--pro-row) - var(--pro-grip)) / 2) -6u; z-index: 1; width: 16u; }
    /* Where there is no room for its button the menu still opens, on a name that is held. */
    :is(:host(:is([data-slim], [data-shut][data-in=across])), .bare) .more { position: absolute; } :is(:host(:is([data-slim], [data-shut][data-in=across])), .bare) .more button { display: none; } .bare .title { min-width: 0; }
    /* Also where an app gave it a width of its own: folded it is as narrow as its head. */ :host([data-shut][data-in=across]) { width: calc(max(32 * var(--pro-u), var(--pro-row) + 4px)) !important; } :host([data-shut][data-in=across]) .head { flex-direction: column; height: 100%; padding: 2u 0; } :host([data-shut][data-in=across]) :is(.grip, .tools, .steps, .reading) { display: none; } :host([data-shut][data-in=across]) .title { min-width: 0; writing-mode: vertical-rl; padding: 4u 0; } :host([data-shut][data-in=across]) .title b { max-height: 100%; }
  `)];

  build() {
    this.shadowRoot.innerHTML = `<div class="plate"><div class="head"><span class="grip" data-part="order" title="Carry it to another place">${icon('grip')}</span><button class="b power" data-part="power"><i>${icon('power')}</i></button><span class="title"><b></b>${offHtml(stateWord('off'))}<span class="sum label"><i class="s"></i><span class="w"></span></span><span class="steps"></span></span><span class="preset"><slot name="preset"></slot></span><span class="reading"><slot name="reading"></slot></span><span class="tools"><slot name="tools"></slot></span><pro-menu class="more"><button slot="open" class="b" data-part="more">${icon('more')}</button></pro-menu><button class="b fold" data-part="fold">${icon('chevron')}</button></div><div class="says" role="status" hidden>${signOf('failed')}<span class="t"></span><slot name="action"></slot></div><div class="body"><slot name="display"></slot><div class="cells"><slot></slot><button class="rest" hidden></button></div></div></div>`;
    this._stop = !this.hasAttribute('tabindex'); if (this._stop) this.tabIndex = 0;
    const head = this.$('.head'), menu = this.$('.more'), mine = (n) => n.closest?.('button, pro-menu') || (n !== this && n.parentNode === this);
    // Its bare face, and not one of the controls on it.
    this.bare = (path) => path.includes(this) && !path.slice(0, path.indexOf(this)).some(mine);
    head.addEventListener('dblclick', (e) => { if (this.bare(e.composedPath())) this.opens(); });
    this.addEventListener('click', (e) => { if (this.bare(e.composedPath())) this.choose(); });
    this.$('.power').addEventListener('click', () => { if (this.refuses()) return; if (this.missing) this.emit('refused', { why: this.stopped.why }); else turn(this, 'on'); });
    this.$('.fold').addEventListener('click', () => { this.open = !this.open; this.emit('fold', { open: this.open, value: this.value }); });
    this.$('.rest').addEventListener('click', () => { this._all = !this._all; this.fit(true); });
    this.$('.steps').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.closest('pro-chain').arrow(this, b.dataset.by, e); });
    // Its lines are made as it opens: what is in it follows from where it stands.
    menu.addEventListener('open', (e) => { e.stopPropagation(); this.fill(); });
    menu.addEventListener('pick', (e) => { e.stopPropagation(); const { of, does } = e.detail.item; if (of) { of.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true })); this.emit('pick', { value: of.value || of.textContent.trim() }); } else does(); });
    hold(head, (x, y) => this.menu(x, y));
    this.addEventListener('keydown', (e) => this.key(e));
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => { this.hush(); if (!s.name) return this.fit(true); this._cut = null; this.cut(); });
    for (const type of ['input', 'change']) this.$('.cells').addEventListener(type, () => this.dot());
  }
  connectedCallback() {
    super.connectedCallback(); this._size = sized(['.cells', '.head', '.title'].map((c) => this.$(c)), () => { this.fit(); this.cut(); }); schemes.add(this);
    watch ??= new MutationObserver(() => schemes.forEach((d) => (d.ground || d.accent) && d.touch())); watch.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-pro-scheme'] });
  }
  disconnectedCallback() { super.disconnectedCallback(); this._size(); schemes.delete(this); }

  // Who is off: the device, or the chain it stands in, which says why for all of them.
  // What is missing can still be named, moved and taken out, and only has no power.
  get stopped() { const c = this.parentNode; return this.disabled ? this : c?.localName === 'pro-chain' && c.disabled ? c : this.missing ? { disabled: true, why: wordsOf(this.missing, stateWord('missing')), missing: true } : null; }
  get refusing() { const by = this.stopped; return by?.missing ? null : by; }
  refuses() { const by = this.refusing; if (by) this.emit('refused', { why: by.why }); return Boolean(by); }

  key(e) {
    if (e.composedPath()[0] !== this || e.metaKey || e.ctrlKey || e.altKey) return;
    const does = { F2: () => this.rename(), Delete: () => this.remove_(), Backspace: () => this.remove_(), Enter: () => this.opens(), ContextMenu: () => this.menu(), F10: e.shiftKey && (() => this.menu()) }[e.key];
    if (does) { e.preventDefault(); e.stopPropagation(); does(); }
  }
  opens() { this.emit('open', { value: this.value }); }
  choose() { this.selected = true; this.focus(softly); this.emit('choose', { value: this.value, values: [this.value] }); }
  rename() { if (!this.refuses()) rename(this, this.$('.title'), { value: this.title_, keep: (to) => { const { label } = this; this.label = to; this.tells({ label }); } }); }
  get title_() { return this.label || this.kind; }
  remove_() { if (this.dataset.in !== 'still' && !this.refuses()) this.emit('remove', { value: this.value }); }
  menu(x, y) { const r = this.$('.head').getBoundingClientRect(); this.$('.more').show({ x: x ?? r.x + 8, y: y ?? r.bottom }, { byKey: x === undefined }); }
  fill() {
    const menu = this.$('.more'), chain = this.dataset.in && this.dataset.in !== 'still' ? this.closest('pro-chain') : null, by = this.refusing, add = (text, how, does, says) => { const it = Object.assign(document.createElement('pro-item'), how, { does, textContent: text }); if (says) it.dataset.proInfo = says; menu.append(it); return it; }, mine = (text, how, does, says) => add(text, by ? { ...how, disabled: true, why: by.why } : how, does, says), line = () => menu.append(document.createElement('hr')), own = [...this.querySelectorAll(':scope > pro-item[slot=menu]')];
    for (const it of menu.querySelectorAll('pro-item, hr')) it.remove();
    if (chain) { const i = chain.devices.indexOf(this), down = chain.down; mine('Add before…', {}, () => chain.asks(i), 'Puts another one before it.'); mine('Move earlier', { keys: down ? '⌥↑' : '⌥←', disabled: i < 1 }, () => chain.step(this, -1), 'Takes it one place nearer to the beginning.'); mine('Move later', { keys: down ? '⌥↓' : '⌥→', disabled: i > chain.devices.length - 2 }, () => chain.step(this, 1), 'Takes it one place nearer to the end.'); line(); }
    mine('Rename', { keys: 'F2' }, () => this.rename(), 'Gives it another name.');
    for (const it of own) { const n = add(it.textContent.trim(), { keys: it.keys, icon: it.icon, on: it.on, disabled: it.disabled, danger: it.danger, of: it }); Object.assign(n.dataset, it.dataset); }
    if (this.dataset.in !== 'still') { line(); mine('Remove', { keys: '⌫', danger: true }, () => this.remove_(), 'Takes it away.'); }
  }

  // What is missing or off as a whole takes its controls along, and gives each back as it was.
  hush() {
    const by = this.stopped, off = by && (by.why || ' ');
    this._hushed ??= new Map();
    if (!off) { for (const [el, was] of this._hushed) Object.assign(el, was); this._hushed.clear(); return; }
    for (const el of this.querySelectorAll('*')) if ('disabled' in el && !el.closest('[slot=action], [slot=menu]') && el.localName !== 'option') { if (!this._hushed.has(el)) this._hushed.set(el, { disabled: el.disabled, ...('why' in el && { why: el.why }) }); el.disabled = true; if ('why' in el) el.why = off.trim(); }
  }
  // Only so many rows, and the rest behind one cell that says how many.
  fit(again) {
    const cells = this.$('.cells'), rest = this.$('.rest'), w = cells.clientWidth, all = this.$('.cells slot').assignedElements();
    if (!again && (this._wide === w || !w)) return;
    this._wide = w; for (const el of all) el.toggleAttribute('data-rest', false); rest.hidden = true;
    if (!this.rows || !this.open || !w) return;
    const tops = (els) => els.reduce((t, el) => { const y = el.offsetTop; if (!t.length || y - t.at(-1) > 8) t.push(y); return t; }, []), rows = tops(all);
    if (rows.length <= this.rows) return;
    rest.hidden = false;
    if (!this._all) { const kept = all.filter((el) => el.offsetTop < rows[this.rows] - 1); for (const el of all) el.toggleAttribute('data-rest', !kept.includes(el)); while (kept.length && rest.offsetTop > rows[this.rows - 1] + 8) kept.pop().toggleAttribute('data-rest', true); }
    const n = all.filter((el) => el.hasAttribute('data-rest')).length; this._rest = n || this._rest;
    rest.textContent = this._all ? 'Less' : `+${n}`; rest.setAttribute('aria-expanded', Boolean(this._all)); rest.setAttribute('aria-label', this._all ? 'Show fewer' : `Show ${n} more`); this.dot();
  }
  dot() { const is = !this._all && [...this.querySelectorAll('[data-rest]')].some((el) => el.changed || [...el.querySelectorAll('*')].some((x) => x.changed)), r = this.$('.rest'); r.classList.toggle('changed', is); if (!r.hidden && is) r.setAttribute('aria-label', `Show ${this._rest} more, some changed`); }

  // What an app put nothing in takes no gap. A head too narrow for all it holds puts its presets on a row of their own, and then leaves its menu to a held name.
  crowd() {
    const head = this.$('.head'), title = this.$('.title'), full = () => head.scrollWidth > head.clientWidth || this.$('.fold').offsetTop >= title.offsetTop + title.offsetHeight; head.classList.remove('below', 'bare');
    for (const c of ['preset', 'reading', 'tools']) this.$(`.${c}`).hidden = !this.querySelector(`:scope > [slot=${c}]`);
    if (this.hasAttribute('data-slim') || (!this.open && this.dataset.in === 'across') || !full()) return;
    if (!this.$('.preset').hidden) head.classList.add('below'); if (full()) head.classList.add('bare');
  }

  // A name that has no room is cut in its middle, and its tip says the whole, with what it is.
  cut() {
    const at = () => `${this.$('.head').clientWidth} ${this.$('.title').clientWidth} ${this.hasAttribute('data-slim')}`; if (this._cut === at()) return; this.crowd(); this._cut = at();
    const b = this.$('.title b'), w = this.$('.title').clientWidth; const steps = this.$('.steps'), sum = this.$('.sum');
    // Where the arrows would leave no name, its menu and a drag do the same. A few letters of the line beside it say nothing.
    steps.hidden = false; steps.hidden = w - steps.offsetWidth < 0.4 * w; sum.classList.remove('out'); sum.hidden = false;
    const again = () => { b.style.cssText = ''; if (!this.narrows(b)) middleCut(b, this.title_); if (/^.?…/.test(b.textContent)) b.textContent = this.title_;
      // Half a point too long is rounded away here, and would still be drawn with dots.
      if (b.scrollWidth <= b.clientWidth) b.style.textOverflow = 'clip';
    }; again(); if (this.label && this.kind) b.dataset.proTip = `${this.label}, ${this.kind}`;
    const words = this.$('.sum .w'), tight = this.hasAttribute('data-slim') || (!this.open && this.dataset.in === 'across');
    if (sum.textContent && (tight || words.clientWidth < 2.6 * parseFloat(getComputedStyle(words).fontSize))) {
      sum.classList.add('out'); again();
      // In a strip a name comes before the sign beside it, since its colour says the same.
      if (tight && b.scrollWidth > b.clientWidth) { sum.hidden = true; again(); }
    }
  }
  // In a strip of a mixer the letters of a name stand closer, and then narrower, before any is left out.
  narrows(b) {
    if (!this.hasAttribute('data-slim')) return false;
    b.textContent = this.title_; if (b.scrollWidth <= b.clientWidth) return true;
    b.style.letterSpacing = '-.03em'; const by = b.scrollWidth > b.clientWidth ? b.clientWidth / (b.scrollWidth + 0.5) : 1;
    if (by < 0.85) b.style.cssText = ''; else if (by < 1) Object.assign(b.style, { flex: 'none', width: `${100 / by}%`, transform: `scaleX(${by})`, transformOrigin: 'left' });
    return by >= 0.85;
  }
  // The two arrows its chain gives it, off at the ends. They keep the focus as it moves.
  // A chain may say so before its devices are built, so what it said is kept.
  steps(at, many, down) {
    this._steps = [at, many, down]; if (!this._built) return;
    const box = this.$('.steps'), name = this.title_, had = box.childElementCount > 0; if (had !== many > 0) this._cut = null; if (!many) { box.replaceChildren(); this.cut(); return; }
    if (!box.firstChild) box.innerHTML = '<button class="b" data-by="-1"></button><button class="b" data-by="1"></button>';
    [...box.children].forEach((b, i) => { b.innerHTML = icon(['left', 'right', 'up', 'down'][i + (down ? 2 : 0)]); b.setAttribute('aria-label', `Move ${name} ${i ? 'later' : 'earlier'}`); b.dataset.proTip = i ? 'Move later' : 'Move earlier'; b.setAttribute('aria-disabled', i ? at === many - 1 : at === 0); }); this.cut();
  }

  draw() {
    const name = this.title_, by = this.stopped, power = this.$('.power'), says = wordsOf(this.missing, stateWord('missing')) || this.failed, fold = this.$('.fold');
    // The line beside the name is written first: what is empty has no width, and would be put away.
    const busy = wordsOf(this.busy, stateWord('busy')), sum = this.$('.sum'), frozen = this.disabled && this.why, bad = !busy && !frozen && !this.open && says, now = busy ? 'busy' : bad ? this.missing ? 'missing' : 'failed' : '';
    this.$('.sum .w').textContent = busy || frozen || bad || (this.open ? '' : this.summary); if (this._now !== now) { this._now = now; this.$('.s').innerHTML = signOf(now); } sum.classList.toggle('bad', Boolean(bad)); this.toggleAttribute('data-bad', Boolean(says));
    this._cut = null; this.steps(...this._steps ?? [0, 0]);
    power.setAttribute('aria-pressed', this.on && !this.missing); power.setAttribute('aria-label', `${name} on`); power.title = by?.why || (this.on ? 'Turn off' : 'Turn on'); super.standing.call(by ?? this, power);
    this.$('.more button').setAttribute('aria-label', `More for ${name}`); this.toggleAttribute('data-shut', !this.open); fold.classList.toggle('open', this.open); fold.setAttribute('aria-expanded', this.open); fold.setAttribute('aria-label', this.open ? `Fold ${name}` : `Open ${name}`);
    this.$('.says').hidden = !says; this.$('.says .t').textContent = says; const sign = this.missing ? 'missing' : 'failed'; if (says && this._sign !== sign) { const was = this.$('.says .icon'); this._sign = sign; was.insertAdjacentHTML('afterend', signOf(sign)); was.remove(); }
    this.$('.no').hidden = this.on; for (const [k, v] of [['data-off', !this.on], ['data-gone', this.missing]]) this.toggleAttribute(k, Boolean(v));
    this.dataset.look = this.look; this.setAttribute('role', this.dataset.in ? 'listitem' : 'group'); this.setAttribute('aria-label', name); this.setAttribute('aria-disabled', Boolean(this.refusing));
    // Its chain says which of them is the stop for Tab. Alone it is one, unless it is off and says no reason.
    if (this._stop && !this.dataset.in) this.tabIndex = this.disabled && !this.why ? -1 : 0;
    if (this._called !== name) { this._called = name; if (this.dataset.in) this.closest('pro-chain')?.touch(); }
    const is = [!this.on && 'Off', says, wordsOf(this.busy, stateWord('busy')), !this.open && 'Folded', this.refusing?.why].filter(Boolean).join('. '); describe(this, is);
    if (this.width) this.style.setProperty('--w', this.look === 'upright' ? Math.min(240, Math.max(160, this.width)) : this.width); if (this.width && this.look !== 'upright') this.style.width = `calc(${this.width} * var(--pro-u))`;
    this.colour(); this.hush(); this.fit(true);
  }
  colour() {
    // A person's own system has the last word on colours.
    const own = !matchMedia('(forced-colors: active)').matches && (this.ground || this.accent), el = this.$('.plate'), css = own && getComputedStyle(this), key = own && [this.ground, this.accent, css.getPropertyValue('--pro-panel'), css.getPropertyValue('--pro-accent')].join();
    if (this._coloured === key) return;
    this._coloured = key; el.removeAttribute('style');
    if (own) for (const [k, v] of Object.entries(plate(this.ground, this.accent, (n) => css.getPropertyValue(`--pro-${n}`).trim()))) el.style.setProperty(k, v);
  }
}
ProDevice.define('pro-device');
