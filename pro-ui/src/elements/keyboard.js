// Piano keys, played by many fingers at once, by a mouse and by the computer's
// own keys. Whatever happens, every note that was put on is let go of.
import { ProElement, sheet, named, setHtml, describe } from '../core/element.js';
import { drag } from '../core/gesture.js';
import { typing } from '../core/keys.js';
import { waits } from '../core/sized.js';
import { clamp } from '../core/value.js';
import { deepActive } from '../core/float.js';
import { roving } from '../core/roving.js';
import { icon } from '../core/icons.js';
import { tint } from '../core/tint.js';
import { isPress, softly, takesSpace } from '../core/press.js';
import { readout } from '../core/readout.js';

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const SCALES = { major: '0,2,4,5,7,9,11', minor: '0,2,3,5,7,8,10', dorian: '0,2,3,5,7,9,10', phrygian: '0,1,3,5,7,8,10', lydian: '0,2,4,6,7,9,11', mixolydian: '0,2,4,5,7,9,10', locrian: '0,1,3,5,6,8,10', harmonic: '0,2,3,5,7,8,11', pentatonic: '0,2,4,7,9', 'minor-pentatonic': '0,3,5,7,10' };
const LETTERS = 'AWSEDFTGYHUJKOLP';
export const isBlack = (n) => NAMES[((n % 12) + 12) % 12].length > 1;
export const noteName = (n) => `${NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
export const inScale = (n, scale, root = 0) => !scale || (SCALES[scale] ?? scale).split(',').map(Number).includes((((n - root) % 12) + 12) % 12);
const numbers = (text) => new Set(text.split(/[\s,]+/).filter(Boolean).map(Number));

export class ProKeyboard extends ProElement {
  static plays = true;
  static says = 'Piano keys that are played, or on which notes are chosen.';
  static help = { mouse: [['Press', 'Plays, louder at the foot of a key'], ['Slide', 'Goes from key to key'], ['Space', 'Plays the key in focus'], ['Enter', 'Holds it on'], ['Esc', 'Lets all go'], ['← → on a range', 'The next of its ends'], ['↑ ↓ on a range', 'Moves that end']], finger: [['Press', 'Plays, each finger its own'], ['Slide', 'Goes from key to key']] };
  static props = { label: 'Keys', low: 48, high: 72, octave: 4, velocity: 0.8, scale: '', root: 0, lock: false, latch: false, typing: false, pick: false, names: 'c', down: false, readonly: false, small: false, litNotes: '', chosen: '', suggested: '', disabled: false, why: '' };
  // A piano is white and black in every scheme.
  static css = sheet(`
    :host { display: block; --white: color-mix(in srgb, var(--pro-over) 94%, var(--pro-stage)); --black: color-mix(in srgb, var(--pro-stage) 90%, var(--pro-over)); }
    .row { position: relative; display: flex; height: 96u; border-radius: var(--pro-radius); overflow: hidden; background: var(--pro-edge); } :host([small]) .row { height: 40u; } .probe { position: absolute; width: var(--pro-grip); height: 0; visibility: hidden; }
    .go { flex: none; width: var(--pro-row); display: grid; place-items: center; background: var(--pro-panel); color: var(--pro-muted); box-shadow: inset 0 0 0 1px var(--pro-edge); } .go:disabled { color: var(--pro-off); } @hover { .go:enabled:hover { color: var(--pro-text); background: var(--pro-raised); } }
    .keys { position: relative; flex: 1; min-width: 0; display: flex; gap: 1px; touch-action: none; }
    .key { position: relative; flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 1u; padding-bottom: 4u; background: var(--white); color: var(--pro-stage); border-radius: 0 0 var(--pro-radius) var(--pro-radius); font: var(--pro-hint-size)/1.2 var(--pro-font); touch-action: none; }
    /* Notes are chosen along the keys, so across them a finger scrolls. What is not touched at all leaves both. */
    :host([pick]) :is(.keys, .key) { touch-action: pan-y; } :host([pick][down]) :is(.keys, .key) { touch-action: pan-x; } :host(:is([readonly], [disabled])) :is(.keys, .key) { touch-action: pan-x pan-y; }
    .key.black { position: absolute; z-index: 1; top: 0; height: 62%; width: calc(62% / var(--n)); left: calc(100% * var(--i) / var(--n)); translate: -50%; background: var(--black); color: var(--pro-over); box-shadow: 0 0 0 1px var(--pro-stage); }
    .key b { font: 600 var(--pro-hint-size)/1.2 var(--pro-figures); } .key.black .n { display: none; }
    .key.out { background: color-mix(in srgb, var(--white) 60%, var(--pro-stage)); } .key.black.out { background: color-mix(in srgb, var(--black) 60%, var(--white)); }
    .key::before { content: ""; position: absolute; inset: 64% 2px 2px; border-radius: inherit; pointer-events: none; } .key.black::before { inset: 2px; }
    .key.suggested::before { border: 2px dashed var(--pro-stage); } .key.black.suggested::before { border-color: var(--pro-over); }
    .key.chosen::before { border: 3px solid var(--pro-clip-1); } .key.black.chosen::before { border-color: var(--pro-accent); } :host([small]) .key.chosen::before { border-width: 2px; } :host([small]) .key:not(.black)::before { inset: 60% 1px 1px; }
    /* The ring stands around the foot, where no black key covers it, outside the sign that it is chosen. */
    .key:focus-visible { outline: none; } .key:focus-visible::before { outline: 2px solid var(--pro-stage); } .key.black:focus-visible::before { outline-color: var(--pro-over); } .key.on:focus-visible::before { outline-color: var(--pro-ground); } :host([small]) .key:not(.black):focus-visible::before { outline-offset: -1px; }
    /* Lit from outside it fills as far as it is loud, and pressed it is full. A bar at the foot says it without the colour. */
    .key::after { content: ""; position: absolute; z-index: -1; inset: auto 0 0; height: calc(100% * var(--s, 0)); background: var(--pro-note); border-radius: inherit; } .key { isolation: isolate; } .key.lit { color: var(--pro-ground); }
    .key.on { background: var(--pro-note); color: var(--pro-ground); } .key.on::before { border: 0; background: linear-gradient(var(--pro-ground) 0 0) bottom / 100% 3u no-repeat; }
    .bands { position: relative; height: calc(var(--pro-hint-size) * 1.3 + 6u); margin-bottom: 2u; } .bands:empty { display: none; }
    .band { position: absolute; bottom: 0; height: 100%; padding: 0 6u; border-bottom: 4u solid var(--c); font: var(--pro-hint-size)/1.3 var(--pro-font); color: var(--pro-text); text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .end { position: absolute; bottom: -2u; z-index: 2; width: 6u; height: 10u; margin-left: -3u; border-radius: 1u; background: var(--c); box-shadow: 0 0 0 1px var(--pro-ground); cursor: ew-resize; touch-action: pan-y; } .end::before { content: ""; position: absolute; inset: calc((10u - var(--pro-grip)) / 2) calc((6u - var(--pro-grip)) / 2); }
    :host([down]) .row { display: block; width: var(--pro-keys-width, 56u); height: auto; } :host([down]) .keys { display: block; height: calc(var(--n) * var(--pro-cell-row, 20u)); }
    :host([down]) .key { position: absolute; left: 0; right: 0; top: calc((var(--i) - var(--up)) * var(--pro-cell-row, 20u)); height: calc((1 + var(--up) + var(--dn)) * var(--pro-cell-row, 20u) - 1px); width: auto; translate: none; flex-direction: row; align-items: center; justify-content: flex-end; padding: 0 4u 0 0; border-radius: 0 var(--pro-radius) var(--pro-radius) 0; } :host([down]) .key.black { right: 38%; } :host([down]) .key b { margin-right: 6u; } :host([down]) .key.black b { margin: 0; }
    :host([down]) .key::after { inset: 0 auto 0 0; height: auto; width: calc(100% * var(--s, 0)); } :host([down]) .key::before { inset: 2px 1px 2px 63%; } :host([down]) .key.black::before { inset: 2px; } :host([down]) .key.chosen::before { border-width: 2px; } :host([down]) .key.on::before { background-position: right; background-size: 3u 100%; }
    :host([disabled]) .keys, :host([readonly]) .keys { cursor: default; }
    /* Off, the keys fade and the names on them stay to be read. */
    :host([disabled]) .key { background: color-mix(in srgb, var(--white) 55%, var(--pro-ground)); color: color-mix(in srgb, var(--pro-stage) 80%, var(--pro-ground)); } :host([disabled]) .key.black { background: color-mix(in srgb, var(--black) 55%, var(--pro-ground)); color: var(--pro-over); } :host([disabled]) .key::before { opacity: .55; }
  `);

  build() {
    this.shadowRoot.innerHTML = `<i class="probe"></i><div class="bands"></div><div class="row"><button class="go" data-by="-12" tabindex="-1" aria-label="An octave down">${icon('left')}</button><div class="keys"></div><button class="go" data-by="12" tabindex="-1" aria-label="An octave up">${icon('right')}</button></div>`;
    const keys = this.$('.keys');
    this._on = new Map(); this._hands = new Map(); this._lit ??= new Map(); this._lowest = null;
    this.setAttribute('role', 'group');
    // Not `drag`: that follows one pointer, and here every finger plays its own key.
    keys.addEventListener('pointerdown', (e) => this.touchDown(e));
    this.hear(window, 'pointermove', (e) => { const h = this._hands.get(e.pointerId); if (h) this.slide(h, e); });
    for (const type of ['pointerup', 'pointercancel']) this.hear(window, type, (e) => this.lift(e.pointerId, type));
    this.hear(window, 'blur', () => this.letGo());
    this.hear(document, 'visibilitychange', () => document.hidden && this.letGo());
    this.hear(window, 'keydown', (e) => this.typed(e), true);
    this.hear(window, 'keyup', (e) => { this.up(e.code || e.key); this.up('space', e.key === ' '); }, true);
    keys.addEventListener('keydown', (e) => this.walk(e));
    this.rove = roving(keys, { items: () => (this.readonly ? [] : [...keys.children]), down: false, type: false, list: keys });
    keys.addEventListener('keydown', (e) => this.keyed(e));
    for (const b of this.shadowRoot.querySelectorAll('.go')) b.addEventListener('click', () => this.shift(Number(b.dataset.by)));
    this.watchSize = new ResizeObserver(() => this.draw());
    this.watchSize.observe(this);
    this.bandsBy();
  }
  connectedCallback() { super.connectedCallback(); this.watchSize.observe(this); }
  disconnectedCallback() { super.disconnectedCallback(); this.watchSize.disconnect(); this.letGo(true); }

  // What sounds, whoever plays it: two fingers on one key are one note.
  put(note, by, velocity) {
    if (this.lock && !inScale(note, this.scale, this.root)) return;
    const who = this._on.get(note);
    if (who) { who.add(by); return; }
    this._on.set(note, new Set([by])); this.mark(note);
    this.emit('noteon', { note, velocity: Math.round(clamp(velocity, 0.01, 1) * 100) / 100 });
  }
  off(note, by) {
    const who = this._on.get(note);
    if (!who?.delete(by) || who.size) return;
    this._on.delete(note); this.mark(note);
    this.emit('noteoff', { note });
  }
  get sounding() { return [...this._on?.keys() ?? []]; }
  // Lets go of what is held. What the latch holds stays, unless all has to stop.
  letGo(all) {
    if (!this._on) return;
    for (const id of [...this._hands.keys()]) this.lift(id);
    for (const [note, who] of [...this._on]) for (const by of [...who]) if (all || by !== 'latch') this.off(note, by);
  }
  latched(note, velocity = this.velocity) { if (this._on.get(note)?.has('latch')) this.off(note, 'latch'); else this.put(note, 'latch', velocity); }

  touchDown(e) {
    if (e.button || this.readonly) return;
    const el = e.target.closest('.key');
    if (!el || this.refuses()) return;
    // From here on what is in sight stays, whatever is chosen.
    this._lowest ??= this._shown[0];
    const note = Number(el.dataset.n), h = { id: e.pointerId, note: null, late: this.pick && e.pointerType !== 'mouse' ? e : null, on: this.pick ? !numbers(this.chosen).has(note) : !this._on.get(note)?.has('latch') };
    this._hands.set(e.pointerId, h); this.slide(h, e);
  }
  slide(h, e) {
    // A finger may still mean to scroll, so it chooses from when it goes along the keys, or comes up.
    if (h.late) { const { late } = h; if (Math.abs(this.down ? e.clientY - late.clientY : e.clientX - late.clientX) < 6 && e.type !== 'pointerup') return; h.late = null; this.slide(h, late); }
    const el = this.shadowRoot.elementFromPoint(e.clientX, e.clientY)?.closest?.('.key'), note = el ? Number(el.dataset.n) : null;
    if (note === h.note) return;
    if (h.note !== null) this.off(h.note, h.id);
    h.note = note;
    if (note === null) return;
    if (this.pick) { if (this._was === undefined) { this._was = this.chosen; this.take(); } const all = numbers(this.chosen); if (h.on) all.add(note); else all.delete(note); this.chosen = [...all].sort((a, b) => a - b).join(','); this.emit('input', { value: this.chosen }); return; }
    const r = el.getBoundingClientRect(), at = this.down ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height, hard = e.pointerType === 'pen' && e.pressure ? e.pressure : 0.4 + 0.6 * clamp(at, 0, 1);
    if (!this.latch) this.put(note, h.id, hard); else if (h.on !== Boolean(this._on.get(note)?.has('latch'))) this.latched(note, hard);
  }
  lift(id, how) {
    const h = this._hands.get(id);
    if (!h) return;
    if (h.late && how === 'pointerup') this.slide(h, { clientX: h.late.clientX, clientY: h.late.clientY, type: how });
    this._hands.delete(id);
    if (h.note !== null) this.off(h.note, id);
    if (this._was !== undefined && !this._hands.size) this.picked(how === 'pointercancel');
  }
  // All hands are off, so the choice is made, or as it was before the first of them came.
  picked(back) {
    const from = this._was; this._hands.clear(); this._was = undefined;
    if (from !== this.chosen) if (back) this.restore(from); else this.emit('change', { from, to: this.chosen });
    this.leave();
  }

  // A key of the computer goes by its place, so the shape is a piano's on any layout.
  typed(e) {
    // A choice that a hand is still making is put back.
    if (e.key === 'Escape' && this._was !== undefined) { this.picked(true); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.key === 'Escape' && this._on.size) { this.letGo(true); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!this.typing || this.disabled || this.pick || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing || typing(deepActive()) || !this.seen()) return;
    const letter = (e.code?.match(/^Key(.)$/)?.[1] ?? e.key).toUpperCase(), i = LETTERS.indexOf(letter);
    if (letter.length > 1 || (i < 0 && !'ZXCV'.includes(letter))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (i >= 0) { const note = this.base + i; (this._typed ??= new Map()).set(e.code || e.key, note); if (this.latch) this.latched(note); else this.put(note, e.code || e.key, this.velocity); }
    else if ('ZX'.includes(letter)) this.octave = clamp(this.octave + (letter === 'X' ? 1 : -1), 0, 8);
    else this.velocity = Math.round(clamp(this.velocity + (letter === 'V' ? 0.1 : -0.1), 0.1, 1) * 10) / 10;
    if ('ZX'.includes(letter)) this.reveal(this.base);
  }
  // Folded away or in a tab that is not shown, it leaves the letters to the page.
  seen() { return this.checkVisibility?.({ visibilityProperty: true }) ?? this.getClientRects().length > 0; }
  up(code, is = true) { const note = is ? this._typed?.get(code) : undefined; if (note !== undefined) { this._typed.delete(code); this.off(note, code); } }
  get base() { return (this.octave + 1) * 12; }
  // Up and to the right is higher, and the Page keys go an octave, on to keys that are out of sight too.
  walk(e) {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 12, PageDown: -12, Home: -128, End: 128 }[e.key], from = Number(e.target.dataset.n), all = this.whites;
    if (!d || this.readonly || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const note = this.down ? clamp(from + d, this.low, this.high) : clamp(from + d, all[0], all.at(-1)), s = this._shown;
    if (!this.down) { if (note > s.at(-1)) { this._lowest = all[all.findIndex((n) => n >= note) - s.length + 1]; this.draw(); } else this.reveal(note); }
    this.rove.to([...this.$('.keys').children].findIndex((el) => Number(el.dataset.n) === note));
  }
  keyed(e) {
    const note = Number(e.target.dataset.n);
    if (!(isPress(e) || (!this.pick && !this.latch && takesSpace(e))) || e.metaKey || e.ctrlKey || this.readonly) return;
    e.preventDefault(); e.stopPropagation();
    if (e.repeat || this.refuses()) return;
    this._lowest ??= this._shown[0];
    if (this.pick) { const from = this.chosen, all = numbers(from); if (!all.delete(note)) all.add(note); this.chosen = [...all].sort((a, b) => a - b).join(','); this.emit('input', { value: this.chosen }); this.emit('change', { from, to: this.chosen }); }
    else if (e.key === 'Enter' || this.latch) this.latched(note);
    else { (this._typed ??= new Map()).set('space', note); this.put(note, 'space', this.velocity); }
  }

  // The keys that fit: a key is never narrower than what a hand can hit.
  get whites() { const a = isBlack(this.low) ? this.low - 1 : this.low, b = isBlack(this.high) ? this.high + 1 : this.high, all = []; for (let n = a; n <= b; n += 1) if (!isBlack(n)) all.push(n); return all; }
  shift(by) { this._lowest = (this._shown?.[0] ?? this.low) + by; this.draw(); }
  // Brings a note in sight, where not all of them fit.
  reveal(note) { const s = this._shown; if (s && (note < s[0] || note > s.at(-1))) { this._lowest = isBlack(note) ? note - 1 : note; this.draw(); } }
  // Where not all fit it opens at what is chosen, or where the letters of the computer play.
  opens(all, fit) {
    const first = [this.chosen, this.suggested].map((s) => Math.min(...[...numbers(s)].filter((n) => n >= all[0] && n <= all.at(-1)))).find(Number.isFinite) ?? (this.typing ? this.base : all[0]), white = isBlack(first) ? first - 1 : first;
    return all.indexOf(white) < fit ? all[0] : white;
  }

  draw() {
    const { down } = this, least = this.$('.probe').offsetWidth || 24, wide = this._wide = this.clientWidth, all = this.whites, room = this.$('.go');
    let shown = all;
    if (!down && wide && all.length * least > wide) {
      const fit = Math.max(1, Math.floor((wide - 2 * (room.hidden ? least : room.offsetWidth || least)) / least)), at = clamp(all.findIndex((n) => n >= (this._lowest ?? this.opens(all, fit))), -1, all.length - fit);
      shown = all.slice(at < 0 ? all.length - fit : at).slice(0, fit);
    }
    this._shown = shown;
    const cut = shown.length < all.length;
    this.shadowRoot.querySelectorAll('.go').forEach((b, i) => { b.hidden = !cut; b.disabled = i ? shown.at(-1) === all.at(-1) : shown[0] === all[0]; });
    const letters = this.typing ? this.base : null, key = [shown[0], shown.at(-1), down, this.names, letters, this.readonly].join();
    if (key !== this._key) { this._key = key; this.lay(shown, letters); }
    this.setAttribute('aria-label', named(this));
    this._chosen = numbers(this.chosen); this._hints = numbers(this.suggested);
    if (this.disabled) this.letGo(true);
    for (const el of this.$('.keys').children) this.mark(Number(el.dataset.n), el);
    if (this._bands) this.drawBands();
    this.rove.sync(); this.passed(this.$('.keys').children);
  }
  // Off without a reason to tell, Tab goes past it.
  passed(all) { if (this.disabled && !this.why) for (const el of all) el.tabIndex = -1; }
  lay(shown, letters) {
    const { down } = this, box = this.$('.keys'), a = down ? this.low : shown[0], b = down ? this.high : shown.at(-1), list = [];
    let i = 0;
    for (let n = a; n <= b; n += 1) {
      const black = isBlack(n), letter = letters === null ? '' : LETTERS[n - letters] ?? '', name = this.names === 'all' || (this.names === 'c' && n % 12 === 0) ? noteName(n) : '';
      // Upright, a white key reaches half under the black ones beside it.
      const at = down ? `--i:${b - n};--up:${!black && n < b && isBlack(n + 1) ? 0.5 : 0};--dn:${!black && n > a && isBlack(n - 1) ? 0.5 : 0}` : `--i:${i}`;
      list.push(`<div class="key${black ? ' black' : ''}" ${this.readonly ? '' : 'role="button" '}data-n="${n}" data-css="${at}" aria-label="${noteName(n)}">${letter ? `<b>${letter}</b>` : ''}<span class="n">${name}</span></div>`);
      if (!black) i += 1;
    }
    box.style.setProperty('--n', down ? b - a + 1 : shown.length);
    setHtml(box, (down ? list.reverse() : list).join(''));
  }
  mark(note, el = this.$(`[data-n="${note}"]`)) {
    if (!el) return;
    const on = this._on.has(note), chosen = this._chosen?.has(note) ?? false, lit = this._lit.get(note) ?? 0;
    el.classList.toggle('on', on); el.classList.toggle('chosen', chosen); el.classList.toggle('suggested', this._hints?.has(note) ?? false); el.classList.toggle('out', !inScale(note, this.scale, this.root));
    this.glow(el, on ? 0 : lit);
    el.setAttribute('aria-pressed', this.pick ? chosen : on);
    if (this.disabled) el.setAttribute('aria-disabled', true); else el.removeAttribute('aria-disabled');
    describe(el, this.disabled && this.why);
  }
  // What sounds from outside comes as often as the screen draws, so it touches only the keys that change.
  get litNotes() { return this._p.litNotes; }
  set litNotes(text) {
    this._p.litNotes = text = String(text ?? '');
    const was = this._lit ?? new Map(), now = new Map(text.split(/[\s,]+/).filter(Boolean).map((s) => { const [n, v = 1] = s.split(':').map(Number); return [n, clamp(v, 0, 1)]; }));
    this._lit = now;
    if (!this._built) return;
    for (const n of new Set([...was.keys(), ...now.keys()])) if (was.get(n) !== now.get(n)) this.glow(this.$(`[data-n="${n}"]`), this._on.has(n) ? 0 : now.get(n) ?? 0);
  }
  glow(el, v) { el?.style.setProperty('--s', v); el?.classList.toggle('lit', v > 0.15); }

  // Splits and ranges over the keys: [{ low, high, label, color }].
  get bands() { return this._bands ?? []; }
  set bands(list) { this._bands = list.map((b) => ({ ...b })); this.touch(); }
  // Where a key begins and ends, in parts of the whole width.
  edge(note, right) { const s = this._shown, n = s.length, i = isBlack(note) ? s.indexOf(note - 1) + (right ? 1.31 : 0.69) : s.indexOf(note) + (right ? 1 : 0); return clamp((note > s.at(-1) && !(isBlack(note) && note === s.at(-1) + 1) ? n : note < s[0] ? 0 : i) / n, 0, 1) * 100; }
  drawBands() {
    const box = this.$('.bands');
    if (box.dataset.n !== String(this.bands.length)) { box.dataset.n = this.bands.length; box.innerHTML = this.bands.map((b, i) => `<div class="band"></div>${this.readonly ? '' : ['low', 'high'].map((k) => `<div class="end" role="slider" aria-orientation="vertical" data-i="${i}" data-k="${k}"></div>`).join('')}`).join(''); }
    const keys = this.$('.keys'); box.style.marginInline = `${keys.offsetLeft}px`;
    const each = this.readonly ? 1 : 3, s = this._shown, off = (n) => { const near = clamp(n, this.low, this.high); return near < s[0] || near > s.at(-1); };
    this.bands.forEach((b, i) => {
      const [bar, ...ends] = [...box.children].slice(i * each, i * each + each), l = this.edge(b.low), r = this.edge(b.high, true), name = b.label || `Range ${i + 1}`;
      bar.textContent = b.label ?? ''; bar.title = `${name}, ${noteName(b.low)} to ${noteName(b.high)}`; bar.style.cssText = `left:${l}%;width:${r - l}%`;
      // Out of sight it has no place here, and half a name says nothing.
      bar.hidden = r <= l; if (bar.scrollWidth > bar.clientWidth) bar.textContent = '';
      for (const el of [bar, ...ends]) el.style.setProperty('--c', tint(b.color || 1));
      for (const el of ends) { const k = el.dataset.k, [least, most] = this.reach(b, k); el.hidden = bar.hidden || off(b[k]); this.standing(el); el.style.left = `${k === 'low' ? l : r}%`; for (const [a, v] of [['label', `${name}, ${k === 'low' ? 'lowest' : 'highest'} key`], ['valuenow', b[k]], ['valuetext', noteName(b[k])], ['valuemin', Math.min(least, b[k])], ['valuemax', Math.max(most, b[k])]]) el.setAttribute(`aria-${a}`, v); }
    });
    this.ends.sync(); this.passed(box.querySelectorAll('.end'));
  }
  // The keys an end may be on: those of the keyboard, up to the other end.
  reach(b, k) { return k === 'low' ? [this.low, Math.max(this.low, Math.min(b.high, this.high))] : [Math.min(this.high, Math.max(b.low, this.low)), this.high]; }
  get handled() { return [this.bands, this.chosen]; }
  bandsBy() {
    const box = this.$('.bands'), copy = () => this.bands.map((b) => ({ ...b }));
    let from, at;
    const set = (i, k, n) => { const b = this.bands[i], to = clamp(n, ...this.reach(b, k)); if (b[k] === to) return; b[k] = to; this.drawBands(); this.emit('input', { value: copy(), prop: 'bands' }); };
    const told = () => { if (JSON.stringify(from) !== JSON.stringify(this.bands)) this.emit('change', { from: { bands: from }, to: { bands: copy() }, prop: 'bands' }); };
    drag(box, {
      for: this, axis: 'x', swipe: 'y',
      start: (g) => { const el = g.path.find((n) => n.dataset?.k); if (!el || this.refuses()) return false; el.focus(softly); from = copy(); at = el.dataset; },
      move: (g) => { const r = this.$('.keys').getBoundingClientRect(), el = this.shadowRoot.elementFromPoint(clamp(g.x, r.left + 1, r.right - 1), r.bottom - 6)?.closest('.key'); if (el) set(Number(at.i), at.k, Number(el.dataset.n)); const b = this.bands[at.i]; readout.at(g, [b.label, `${noteName(b.low)} to ${noteName(b.high)}`].filter(Boolean).join('   '), box.getBoundingClientRect().top); },
      end: () => { readout.hide(); told(); }, cancel: () => { readout.hide(); this.restore({ bands: from }); },
    });
    // All ends are one stop for Tab: → and ← walk them, and up and down move the one they are at.
    box.addEventListener('keydown', (e) => {
      const d = { ArrowDown: -1, ArrowUp: 1, PageUp: 12, PageDown: -12, Home: -128, End: 128 }[e.key], { i, k } = e.target.dataset;
      if (!d || !k || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (this.refuses()) return;
      const b = this.bands[i], to = clamp(b[k] + d, ...this.reach(b, k));
      // One that stands past the keyboard comes back by the way that leads there, and by no other.
      if ((to - b[k]) * d > 0) { this.run(copy(), (was) => { from = was; told(); }); set(Number(i), k, to); }
    });
    this.ends = roving(box, { items: () => [...box.querySelectorAll('.end:not([hidden])')], across: true, down: false, type: false });
  }
  restore(v) { if (v?.bands) super.restore({ bands: v.bands.map((b) => ({ ...b })) }); else { this.chosen = v; this.emit('input', { value: v }); } }
}
// Which keys fit is reckoned as it is drawn, so one that has only just got a size is drawn first.
waits(ProKeyboard, (k) => { if (!k._built || !k.clientWidth) return false; if (k._wide !== k.clientWidth) k.draw(); return true; }, { last: ['reveal'], each: ['shift'] });
ProKeyboard.define('pro-keyboard');
