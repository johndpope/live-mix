// A grid of things that are started and stopped: clips by tracks, a drum pad, cues.
// A pad only says what was pressed. What plays, and when, the app knows, and tells
// each pad by its `state`.
import { ProElement, sheet, esc, named, setHtml, describe } from '../core/element.js';
import { icon } from '../core/icons.js';
import { keyOf, spell } from '../core/keys.js';
import { carry, dropZone } from '../core/drop.js';
import { hold } from '../core/gesture.js';
import { roving } from '../core/roving.js';
import { tell } from '../core/text.js';
import { inkFor, tint } from '../core/tint.js';
import { isPress, softly, takesSpace } from '../core/press.js';
import { sized } from '../core/sized.js';
import { turn, units } from './helpers.js';
import { signOf } from './lines.js';

const SHOWN = /^(waiting|playing|recording|missing)$/; // The states that have their sign on it.
const GOING = /^(waiting|playing|recording|held)$/;

// A name that is too long gets smaller first. It is measured with a ruler, and its room is told
// by one observer, so a hundred pads lay the page out no second time. A smaller name is lower
// too, so the observer looks away from it until the next frame (sized.js says why).
const SIZES = [1, 0.92, 0.84];
const rooms = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((all) => {
  const news = all.filter(({ target, contentRect }) => target.getRootNode().host._room !== contentRect.width);
  for (const { target, contentRect } of news) { const pad = target.getRootNode().host; rooms.unobserve(target); pad._room = contentRect.width; pad.fit(); }
  if (news.length) requestAnimationFrame(() => { for (const { target } of news) rooms.observe(target); });
});
let ruler = null;

export class ProPadButton extends ProElement {
  static plays = true;
  static says = 'A pad that starts and stops one thing.';
  static help = { mouse: [['Press', 'Starts it, or stops it'], ['⌥ click', 'Chooses it without starting'], ['Right-click, ⌥ Enter', 'Keeps it, where pads are kept']], finger: [['Tap', 'Starts it, or stops it'], ['Hold', 'Plays it as long, where it is a gate, or keeps it']] };
  // `dots` are the sounds in it: "1 3:hollow 5:faint". `stateLabel` is the app's own word for its state.
  static props = { value: '', label: '', note: '', stateLabel: '', dots: '', kept: false, icon: '', keys: '', color: '1', state: 'stopped', mode: '', selected: false, row: null, column: null, progress: 0, disabled: false, why: '' };
  static css = sheet(`
    /* In a pad too low for both, the foot wraps to where it is cut away whole, and the name keeps its lines. */
    :host { position: relative; display: flex; flex-flow: column wrap; align-content: flex-start; column-gap: 16u; min-width: 48u; min-height: 40u; padding: 5u 5u 4u 10u; border-radius: var(--pro-radius); --edge: color-mix(in srgb, var(--c) 45%, var(--pro-text)); background: var(--pro-raised); color: var(--pro-text); touch-action: none; overflow: clip; overflow-clip-margin: 4px; cursor: default; }
    /* A pad that is played has the finger from the first moment. One that waits for the finger to come up leaves a swipe to the page. */
    :host([data-late]) { touch-action: pan-x pan-y; }
    :host::before { content: ""; position: absolute; inset: 0; border: 1px solid var(--edge); border-radius: inherit; pointer-events: none; }
    /* A name that got smaller stands on the line of the others: a sign without width holds that line. */
    .top, .foot { box-sizing: border-box; width: 100%; } .top { display: flex; align-items: flex-start; gap: 4u; min-width: 0; } .name { flex: 1; min-width: 0; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-height: 1.25; text-overflow: ellipsis; } .name::before { content: "\\2060"; font-size: var(--pro-text-size); } :is(.is, .lock) .icon { width: 12u; height: 12u; margin-top: 1u; }
    /* The signs of its state stand under the name, so a pad that starts or is kept moves its name in no way. */
    .foot { display: flex; align-items: flex-end; gap: 4u; min-height: 13u; margin-top: auto; font: var(--pro-hint-size)/1.3 var(--pro-font); color: var(--pro-muted); min-width: 0; } .note { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .note { flex: 1 9 0; min-width: 0; } .is, .lock { color: var(--pro-text); } .status { flex: none; color: var(--pro-text); }
    .dots { display: flex; align-self: center; gap: 2u; min-width: 0; } .dots i { width: 6u; width: round(6u, 1px); min-width: 2u; height: 6u; height: round(6u, 1px); border-radius: 3u; background: var(--d); box-shadow: inset 0 0 0 1px var(--d); --d: color-mix(in srgb, var(--of) 72%, var(--pro-text)); } .dots .hollow { background: none; } .dots .faint { opacity: .4; }
    kbd { display: var(--pro-keys); flex: none; font: var(--pro-hint-size)/1.3 var(--pro-figures); padding: 0 3u; border-radius: 2u; box-shadow: inset 0 0 0 1px currentColor; }
    .far { position: absolute; left: 0; right: 0; bottom: 0; height: 2u; background: currentColor; transform-origin: 0 0; scale: 0 1; }
    :host([data-is=stopped]:not([slot], [disabled])) { box-shadow: inset 5u 0 0 var(--c); }
    @hover { :host(:hover)::before { border-color: var(--pro-text); } }
    :host([data-is=empty]) { background: none; } :host([data-is=empty])::before { border: 1px dashed var(--pro-edge); } :host([data-is=empty]) .add { opacity: 0; } @hover { :host([data-is=empty]:hover) .add { opacity: 1; } } .add { position: absolute; inset: 0; display: grid; place-items: center; color: var(--pro-muted); } :host([data-is=empty]:focus-visible) .add { opacity: 1; } :host(:not([data-is=empty], [data-is=add])) .add { display: none; } :host([data-is=add]) { background: none; }
    :host(:is([data-is=playing], [data-is=stopping], [data-is=held], [data-down])) { background: var(--c); color: var(--on); } :host(:is([data-is=playing], [data-is=stopping], [data-is=held], [data-is=recording], [data-down])) :is(.foot, .status, .is, .lock) { color: inherit; } :host(:is([data-is=playing], [data-is=stopping], [data-is=held], [data-is=recording], [data-down])) .dots i { --d: currentColor; }
    :host([data-is=playing])::before { border-color: transparent; border-top: 3u solid var(--on); }
    :host([data-is=recording]) { background: var(--pro-record); color: var(--pro-on-record); } :host([data-is=recording])::before { border-color: var(--pro-record); }
    :host(:is([data-is=waiting], [data-is=stopping]))::before { border: 2px dashed var(--pro-text); animation: wait 1s steps(1) infinite; } :host([data-is=stopping])::before { border-color: var(--on); } @keyframes wait { 50% { opacity: .25; } }
    :host([data-is=missing]) { background: repeating-linear-gradient(135deg, var(--pro-raised) 0 6px, var(--pro-line) 6px 7px); color: var(--pro-muted); } :host([data-is=missing]) .is { color: var(--pro-danger); }
    :host([selected]) { outline: 1px solid var(--pro-accent); outline-offset: 2px; } :host(:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: 2px; }
    :host([disabled]) { background: none; color: var(--pro-off); box-shadow: none; } :host([disabled]) :is(.foot, .status, .is, .lock) { color: inherit; } :host([disabled])::before { border-color: var(--pro-line); }
    /* Its edge lies over the outline that marks where a thing may be put, and an empty pad of the grid's own is out of that outline's reach. */
    :host([data-pro-drop])::before { border: 1px dashed var(--pro-accent); animation: none; } :host([data-pro-drop=over])::before { border: 2px solid var(--pro-accent); }
    /* What is off, or stays where it is while another pad is carried out, takes nothing. */
    :host([data-pro-drop]:is([disabled], [data-stays])) { outline: none !important; } :host([data-pro-drop]:is([disabled], [data-stays]))::before { border: 1px solid var(--edge); } :host([data-pro-drop][disabled])::before { border-color: var(--pro-line); }
    :host([data-flash]) .top, :host([data-flash]) .foot { visibility: visible; } :host([data-flash])::after { content: ""; position: absolute; inset: 0; background: var(--pro-text); opacity: .6; border-radius: inherit; }
    :host([slot]) { flex-flow: row nowrap; gap: 4u; align-items: center; justify-content: center; min-height: var(--pro-row); padding: 0 4u 0 6u; } :host([slot]) :is(.top, .foot) { width: auto; } :host([slot]) .top { flex: 1; } :host([slot]) .name { -webkit-line-clamp: 1; } :host([slot]) .foot { margin: 0; min-height: 0; } :host([slot]) :is(.top:has(.name:empty), .dots, .note, .status, kbd, .lock) { display: none; } :host([slot=column]) { gap: 2u; background: var(--pro-panel); }
    /* The name of a column starts where the names of its pads do. */
    :host([slot=column]) .top { padding-left: 4u; }
    /* The name of a row is read whole, as far as there is reason, and stays in view where the columns scroll. */
    :host([slot=row]) { position: sticky; left: 0; z-index: 1; max-width: 128u; } :host([slot=row][disabled]) { background: var(--pro-panel); } :host([slot=row]) .name { white-space: nowrap; }
  `);
  get launch() { return this.closest('pro-launch') ?? this.getRootNode().host?.closest?.('pro-launch') ?? null; }
  get how() { return this.mode || this.launch?.mode || 'toggle'; }
  get place() { const { row, column } = (this.launch && this._at) || this; return { value: this.value, ...(row !== null && { row }), ...(column !== null && { column }) }; }

  // In a grid of clips a finger may scroll, hold or carry, so it starts one as it lets go, and so does a hand that may
  // carry it out. What is played, by `gate` or `now`, sounds as it is hit.
  get late() { return Boolean(this.launch) && this.how === 'toggle'; }
  waits(e) { return (this.late && e.pointerType !== 'mouse') || (Boolean(this.launch?.drag) && !this.slot && this.how !== 'gate'); }

  build() {
    this.shadowRoot.innerHTML = `<div class="top"><span class="name"></span></div><div class="foot"><span class="dots"></span><span class="note"></span><span class="status"></span><kbd></kbd><span class="lock">${icon('lock')}</span><span class="is"></span></div><span class="add">${icon('plus')}</span><i class="far"></i>`;
    rooms.observe(this.$('.name')); this.setAttribute('role', 'button'); this._stops = !this.hasAttribute('tabindex'); if (this._stops) this.tabIndex = 0;
    this.keysOn = keyOf(this, (e) => this.press(e, 'key'));
    // Not `drag`: a pad acts as it is hit, and every finger has a pad of its own.
    this.addEventListener('pointerdown', (e) => {
      if (e.button || (this.launch?.editing && !this.slot)) return;
      if (e.altKey) { if (!this.slot) this.launch?.choose(this); return; }
      if (this.waits(e)) this.launch._late = [this, e]; else this.press(e, e.pointerId);
    });
    // A finger that rests on a gate plays it, and opens no menu.
    this.addEventListener('contextmenu', (e) => { if (this._by !== undefined && this._by !== 'key') e.preventDefault(); });
    for (const type of ['pointerup', 'pointercancel']) this.hear(window, type, (e) => this.off(e.pointerId));
    this.hear(window, 'blur', () => this.off(this._by));
    this.hear(window, 'keyup', () => this.off('key'), true);
    this.addEventListener('keydown', (e) => {
      if (e.altKey && e.key === 'Enter' && this.launch?.keeps) { e.preventDefault(); e.stopPropagation(); this.keep(); }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isPress(e) || (this.how === 'gate' && takesSpace(e))) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.press(e, 'key'); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !this.slot && this.state !== 'empty') { e.preventDefault(); e.stopPropagation(); this.emit('clear', this.place); }
    });
    if (!this.slot && this.launch) dropZone(this, {
      accepts: this.launch.accepts,
      over: (d) => (this.disabled ? { refused: this.why || 'This pad is off' } : d.pad && !this.launch.editing ? { refused: 'Pads stay in their places' } : { text: d.pad ? `${d.copy ? 'Copy' : 'Move'} to row ${this.place.row}, column ${this.place.column}` : this.state === 'empty' || !this.label ? `${d.text}, here` : `${d.text}, instead of ${this.label}` }),
      place: (d) => { if (d.pad && !d.copy) this.launch.swap(d.pad, this); return this.place; },
    });
  }
  connectedCallback() { super.connectedCallback(); this.keysOn(); }
  disconnectedCallback() { super.disconnectedCallback(); this.off(this._by); this.keysOn(); }

  press(e, by) {
    if (this.refuses()) return;
    if (this.state === 'add') { this.emit('add', this.place); return; }
    if (this.slot === 'column') { this.emit('stop', { column: this.place.column }); return; }
    const velocity = e.pointerType === 'pen' && e.pressure ? Math.round(e.pressure * 100) / 100 : 0.8, how = this.how;
    if (how === 'gate') { if (this._by !== undefined) return; this._by = by; this.toggleAttribute('data-down', true); this.named(); }
    // One that is only hit has no state for the app to set, so it answers by itself.
    if (how === 'now') this.flash();
    this.emit('launch', { ...this.place, on: how === 'toggle' ? !GOING.test(this.state) : true, velocity });
  }
  off(by) {
    if (by === undefined || this._by !== by) return;
    this._by = undefined; this.toggleAttribute('data-down', false); this.named();
    this.emit('launch', { ...this.place, on: false, velocity: 0 });
  }
  // What the grid calls a pad that says no name of its own, as the one that stops a column.
  _says = '';
  // Kept, it stays when others are dealt.
  holds() { if (this._holds || this.slot) return; this._holds = true; hold(this, () => { if (this._by === undefined) this.keep(); }); }
  keep() {
    if (!this.launch?.keeps || /empty|add/.test(this.state) || this.refuses()) return;
    this.launch._late = null; turn(this, 'kept'); tell(`${this.label}, ${this.kept ? 'kept' : 'no longer kept'}`);
  }
  // A cue has just hit it.
  flash() { this.toggleAttribute('data-flash', true); clearTimeout(this._flash); this._flash = setTimeout(() => this.toggleAttribute('data-flash', false), 90); }

  // How far it is comes with every frame, so it moves one line and draws nothing.
  get progress() { return this._p.progress; }
  set progress(v) { this._p.progress = v = Number(v) || 0; if (this._built) this.$('.far').style.scale = `${Math.min(1, Math.max(0, v))} 1`; }

  // The largest size at which no word is cut and its lines are enough. What does not fit then is cut with dots.
  fit() {
    if (!this._room || !this.label) return;
    const { font, wordSpacing } = getComputedStyle(this); ruler ??= document.createElement('canvas').getContext('2d'); if (ruler.font !== font) ruler.font = font;
    const wide = this.label.split(/\s+/).map((w) => ruler.measureText(w).width), gap = ruler.measureText(' ').width + (parseFloat(wordSpacing) || 0), lines = this.slot ? 1 : 2;
    const fits = (k) => { const room = this._room / k + 0.5; let n = 1, x = 0; for (const w of wide) { if (w > room) return false; if (x && x + gap + w > room) { n += 1; x = w; } else x += (x && gap) + w; } return n <= lines; };
    this.$('.name').style.fontSize = `calc(var(--pro-text-size) * ${SIZES.find(fits) ?? SIZES.at(-1)})`;
  }

  draw() {
    const { state, slot } = this, sign = this.icon ? icon(this.icon) : this.stateLabel ? '' : slot === 'column' || state === 'stopping' ? icon('stop') : slot === 'row' && state === 'stopped' ? icon('play') : SHOWN.test(state) ? signOf(state) : '';
    this.dataset.is = state; this.style.setProperty('--c', tint(this.color)); this.style.setProperty('--on', inkFor(this.color));
    this.$('.name').textContent = this.label; this.$('.name').title = this.label; this.$('.note').textContent = this.note; this.fit();
    this.$('.status').textContent = this.stateLabel; this.$('.status').hidden = !this.stateLabel; setHtml(this.$('.dots'), this.dots.split(/\s+/).filter(Boolean).map((d) => { const [c, how = ''] = d.split(':'); return `<i class="${esc(how)}" data-css="--of:${esc(tint(c))}"></i>`; }).join('')); this.$('.dots').hidden = !this.dots;
    const kbd = this.$('kbd'); kbd.textContent = this.keys && spell(this.keys); kbd.hidden = !this.keys;
    this.$('.is').innerHTML = sign; this.$('.is').hidden = !sign; this.$('.lock').hidden = !this.kept;
    this.keysOn(); this.progress = this.progress; this.toggleAttribute('data-late', this.late); this.named();
    // Its grid lays it out by these, and calls the pad that stops a column by the name of its head.
    const told = [slot, this.row, this.column, slot === 'column' && this.label].join(); if (this._told !== told) { this._told = told; this.launch?.touch(); }
    this.setAttribute('aria-disabled', this.disabled); describe(this, this.disabled && this.why);
    // Off without a reason to tell, Tab goes past it. In a grid the arrows walk over all.
    if (this._stops && !this.launch) this.tabIndex = this.disabled && !this.why ? -1 : 0;
  }
  named() {
    const { state, slot, stateLabel: status } = this, on = this._by !== undefined, name = this._says || this.label || (state === 'add' ? 'Add' : 'Pad');
    this.setAttribute('aria-label', slot === 'column' ? `Stop ${name}` : slot === 'row' ? `Start row ${this.place.row}, ${name}` : `${name}${(state === 'stopped' && !status) || state === 'add' ? '' : `, ${on ? 'held' : status || state}`}${this.kept ? ', kept' : ''}`);
    if (slot === 'column' || state === 'add' || state === 'empty') this.removeAttribute('aria-pressed'); else this.setAttribute('aria-pressed', on || GOING.test(state));
  }
}

export class ProLaunch extends ProElement {
  static says = 'A grid of pads that start and stop clips, scenes or sounds.';
  static help = { mouse: [['Press', 'Starts or stops a pad'], ['⌥ click', 'Chooses it'], ['Right-click', 'Keeps it'], ['Drag', 'Carries it out'], ['← → ↑ ↓', 'Go over the grid'], ['Delete', 'Empties it']], finger: [['Tap', 'Starts or stops a pad'], ['Swipe', 'Scrolls, where a pad starts as you let go'], ['Hold', 'Keeps it'], ['Hold, then drag', 'Carries it out']] };
  // mode: toggle, gate, now. A toggle leaves a finger's swipe to the page and acts as it comes up, and the
  // other two, which are played, act as they are hit. `editing` chooses and carries pads and starts none. `keeps` lets a pad be kept
  // as others are dealt, and `drag` names the kind a pad is carried out as.
  static props = { label: '', columns: 4, rows: null, mode: 'toggle', editing: false, showStops: false, adds: false, accepts: '*', keeps: false, drag: '' };
  static css = sheet(`
    :host { display: block; } .grid { display: grid; gap: 6u; grid-template-columns: repeat(var(--columns), minmax(48u, 1fr)); }
    /* Clips have names to read, so where there is too little room their columns scroll sideways. Its edge leaves room for the ring, and never makes the page wider. */
    :host([data-heads]) .grid { grid-template-columns: min-content repeat(var(--columns), minmax(64u, 1fr)); overflow: auto hidden; padding: 5px; margin: -5px 0 0 -5px; }
    :host([data-tight]) .grid { overflow: auto hidden; padding: 5px; margin: -5px 0 0 -5px; }
    :host([data-top]) .grid { grid-template-rows: var(--pro-row); } slot { display: contents; } .stops [slot] { min-height: var(--pro-row); } .stops { display: contents; }
    :host([editing]) ::slotted(pro-pad-button:not([slot])) { cursor: grab; }
  `);
  build() {
    this.shadowRoot.innerHTML = '<div class="grid"><slot name="column"></slot><slot name="row"></slot><slot></slot><div class="stops"></div></div>';
    this.setAttribute('role', 'group'); sized(this, () => this.tight());
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => this.draw());
    this.rove = roving(this, { items: () => [...this.map.values()], down: false, text: (el) => el.label, go: (el) => this.sight(el) });
    this.addEventListener('keydown', (e) => this.walk(e));
    // What waits for the hand to let go is pressed here: a grid that may be carried from has the pointer by then.
    this.addEventListener('pointerdown', () => { this._late = null; }, true); this.addEventListener('click', (e) => { const [pad, press] = this._late ?? []; this._late = null; pad?.press(press, press.pointerId); });
    const stays = (on) => { for (const p of this.pads) p.toggleAttribute('data-stays', on); };
    carry(this, { for: this, start: () => stays(!this.editing), end: () => stays(false), data: (g) => {
      const pad = g.path.find((n) => n.localName === 'pro-pad-button'), { editing, drag } = this; if (!pad || pad.slot || !(editing || drag)) return null;
      const none = /empty|add/.test(pad.state) || (pad.disabled && !editing); if (editing) this.choose(pad);
      return none ? null : { kind: drag || 'pad', items: [pad.value], text: pad.label, pad, from: pad };
    } });
    // Moving inside the grid is a `change`, and no news from outside.
    this.addEventListener('place', (e) => { if (e.detail.pad && !e.detail.copy && e.target !== this) e.stopPropagation(); });
  }
  get pads() { return [...this.children].filter((c) => c.localName === 'pro-pad-button' && !c.slot).concat([...this.shadowRoot.querySelectorAll('.stops > [data-fill]')]); }
  get value() { return this.pads.find((p) => p.selected)?.value ?? ''; }
  get handled() { return this.pads.map((p) => [p.row, p.column]); }

  // Pads that do not fit at their least width scroll in the grid, and lie over nothing beside it.
  tight() { this.toggleAttribute('data-tight', this.clientWidth > 0 && !this.hasAttribute('data-heads') && units(this, this.columns * 54 - 6) > this.clientWidth + 1); }

  // A pad the keys go to comes in sight with its ring whole, clear of the heads of the rows, which stay in place.
  sight(el) { const head = el.slot !== 'row' && this.querySelector(':scope > [slot=row]'); el.style.scrollMargin = `5px 5px 5px ${head ? head.offsetWidth + 10 : 5}px`; el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }

  draw() {
    if (this.keeps) for (const p of this.pads) p.holds?.();
    const heads = [...this.querySelectorAll(':scope > [slot=row]')], tops = [...this.querySelectorAll(':scope > [slot=column]')], { columns } = this, extra = this.$('.stops');
    this.style.setProperty('--columns', columns); this.toggleAttribute('data-heads', heads.length > 0); this.toggleAttribute('data-top', tops.length > 0); this.tight();
    this.setAttribute('aria-label', named(this));
    // Places that no pad was given are empty pads of its own.
    const own = this.pads.filter((p) => !p.dataset.fill).length, want = Math.max(0, (this.rows ?? heads.length) * columns - own - (this.rows === null && this.adds ? 1 : 0)), fill = extra.querySelectorAll('[data-fill]'), add = (n, how) => { const p = document.createElement('pro-pad-button'); Object.assign(p, how); Object.assign(p.dataset, n); extra.append(p); return p; };
    for (let i = fill.length; i < want; i += 1) add({ fill: 1 }, { state: 'empty' }); for (let i = want; i < fill.length; i += 1) fill[i].remove();
    if (this.adds !== Boolean(extra.querySelector('[data-plus]'))) if (this.adds) add({ plus: 1 }, { state: 'add', label: '' }); else extra.querySelector('[data-plus]').remove();
    const stops = this.showStops ? columns : 0; while (extra.querySelectorAll('[slot]').length > stops) [...extra.querySelectorAll('[slot]')].at(-1).remove(); while (extra.querySelectorAll('[slot]').length < stops) add({}, { slot: 'column', column: extra.querySelectorAll('[slot]').length + 1 });
    // A pad stands where it says, and the others in the places that are left.
    const taken = new Set(), pads = [...this.pads, ...extra.querySelectorAll('[data-plus]')], map = this.map = new Map(); let next = 0;
    for (const p of pads) if (p.row !== null && p.column !== null) taken.add((p.row - 1) * columns + p.column - 1);
    const put = (el, r, c) => { el.style.gridArea = `${r + (tops.length ? 1 : 0)} / ${c + (heads.length ? 1 : 0)}`; map.set(`${r},${c}`, el); };
    // A head has the place it says, or else the one it stands at now.
    tops.forEach((el, i) => { el._at = { row: null, column: el.column ?? i + 1 }; put(el, 0, el._at.column); });
    let last = 0;
    for (const p of pads) { let i; if (p.row !== null && p.column !== null) i = (p.row - 1) * columns + p.column - 1; else { while (taken.has(next)) next += 1; i = next; next += 1; } const row = Math.floor(i / columns) + 1, column = (i % columns) + 1; p._at = { row, column }; last = Math.max(last, row); put(p, row, column); }
    heads.forEach((el, i) => { el._at = { row: el.row ?? i + 1, column: null }; put(el, el._at.row, 0); });
    extra.querySelectorAll('[slot]').forEach((el, i) => { el._says = tops.find((x) => x._at.column === i + 1)?.label || `column ${i + 1}`; put(el, last + 1, i + 1); });
    for (const el of map.values()) { el.toggleAttribute('data-late', Boolean(el.late)); el.named?.(); }
    this.map = new Map([...map].sort(([a], [b]) => { const [r, c] = a.split(',').map(Number), [s, d] = b.split(',').map(Number); return r - s || c - d; }));
    this.rove.sync();
  }
  walk(e) {
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], pad = e.composedPath().find((n) => n.localName === 'pro-pad-button'), at = pad && [...this.map].find(([, el]) => el === pad)?.[0];
    if (!d || !at || e.metaKey || e.ctrlKey) return;
    const [r, c] = at.split(',').map(Number), to = this.map.get(`${r + d[0]},${c + d[1]}`);
    e.preventDefault(); e.stopPropagation();
    if (!to) return;
    if (e.altKey) { if (!pad.slot && !to.slot && this.editing) { this.swap(pad, to); pad.focus(); tell(`${pad.label}, row ${pad.place.row}, column ${pad.place.column}`); } return; }
    this.rove.to([...this.map.values()].indexOf(to), e);
  }
  choose(pad) { for (const p of this.pads) p.selected = p === pad; pad.focus(softly); this.emit('choose', { ...pad.place, values: [pad.value] }); }
  swap(a, b) {
    if (a === b) return;
    const say = () => ({ pads: [a.place, b.place] }), from = say();
    this.trade(a, b); const to = say();
    this.emit('input', { value: to, prop: 'pads' }); this.emit('change', { from, to, prop: 'pads' });
  }
  trade(a, b) { const [p, q] = [a.place, b.place]; Object.assign(a, { row: q.row, column: q.column }); Object.assign(b, { row: p.row, column: p.column }); this.draw(); }
  // Two pads changed places, so putting one back is changing them again.
  restore(value) { const [p, q] = value.pads, [a, b] = [p, q].map((x) => this.map.get(`${x.row},${x.column}`)); if (a && b && a.value !== p.value) this.trade(a, b); this.emit('input', { value, prop: 'pads' }); }
}
ProPadButton.define('pro-pad-button'); ProLaunch.define('pro-launch');
