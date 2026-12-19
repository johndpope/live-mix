// Small things that only tell: a state, a count, a key, an empty place, a number.
import { ProElement, sheet, esc, wordsOf } from '../core/element.js';
import { icon } from '../core/icons.js';
import { spell, parseKeys } from '../core/keys.js';
import { MAC } from '../core/gesture.js';
import { dropZone } from '../core/drop.js';
import { tell } from '../core/text.js';
import { broad } from '../core/value.js';
import { sized } from '../core/sized.js';
import { mirror, orText, writes } from './helpers.js';

// The one table of states: its word, its colour and its sign. Every element that is in a
// state draws and names it from here, so that missing or failed looks the same wherever it
// stands. Every state has a shape of its own, so it is read without its colour. Drawn on
// 8 by 8, where two pixels of a sharp screen make one, or by the name of an icon.
const marks = {
  off: ['Off', 'edge', '<circle cx="4" cy="4" r="3.250"/>'],
  on: ['On', 'accent', '<circle fill="currentColor" stroke="none" cx="4" cy="4" r="4"/>'],
  busy: ['Working', 'accent', '<path class="turns" d="M4 .75A3.250 3.250 0 1 1 .75 4"/><path class="still" fill="currentColor" stroke="none" d="M0 3h2v2H0zM3 3h2v2H3zM6 3h2v2H6z"/>'],
  waiting: ['Waiting', 'muted', '<circle cx="4" cy="4" r="3.250" stroke-dasharray="1.7 1.703"/>'],
  done: ['Done', 'good', '<path d="M.8 4.300l2.300 2.300L7.300 1.500"/>'],
  failed: ['Failed', 'danger', '<path d="M1 1l6 6M7 1L1 7"/>'],
  warning: ['Warning', 'warn', 'warning'],
  missing: ['Missing', 'danger', 'unlink'],
  unknown: ['Not known', 'muted', '<path d="M1.900 2.600A2.100 2.100 0 1 1 4 4.600v.7M4 6.600v1.200"/>'],
  live: ['Live', 'record', '<circle cx="4" cy="4" r="3.400" stroke-width="1.100"/><circle fill="currentColor" stroke="none" cx="4" cy="4" r="1.900"/>'],
  recording: ['Recording', 'record', '<circle fill="currentColor" stroke="none" cx="4" cy="4" r="2.200"/><path d="M.5 2V.5H2M6 .5h1.500V2M7.500 6v1.500H6M2 7.500H.5V6" stroke-width="1"/>'],
  playing: ['Playing', 'accent', '<path fill="currentColor" stroke="none" d="M1.300.3v7.400L7.700 4z"/>'],
  stopped: ['Stopped', 'muted', '<path fill="currentColor" stroke="none" d="M1 1h6v6H1z"/>'],
  paused: ['Paused', 'muted', '<path d="M2 .5v7M6 .5v7" stroke-width="2"/>'],
  changed: ['Changed', 'accent', '<circle cx="4" cy="4" r="3.250"/><path fill="currentColor" stroke="none" d="M4 .75a3.250 3.250 0 0 1 0 6.500z"/>'],
  new: ['New', 'accent', '<path fill="currentColor" stroke="none" d="M4 0l1.200 2.800L8 4 5.200 5.200 4 8 2.800 5.200 0 4l2.800-1.200z"/>'],
  proposed: ['Proposed', 'accent', '<path d="M.75.75h6.500v6.500H.75z" stroke-dasharray="2.200 1.050"/>'],
  hidden: ['Hidden', 'muted', 'hidden'], locked: ['Locked', 'muted', 'lock'], linked: ['Linked', 'muted', 'link'], automated: ['Automated', 'automation', '<path d="M.8 6L3 2.500 5 5.500 7.200 2"/>'],
};
// Other words that apps say for the same.
const also = { working: 'busy', running: 'busy', good: 'done', error: 'failed' };
export const stateName = (is) => also[is] ?? is;
// A word that is not in the table says itself.
const stateOf = (is) => marks[stateName(is)] ?? [is ? is[0].toUpperCase() + is.slice(1) : 'Not known', ...marks.unknown.slice(1)];
export const stateWord = (is) => stateOf(is)[0];
export const stateColour = (is) => stateOf(is)[1];
// Its sign: small beside a word, or `large`, as large as the drawings it stands among. Then its strokes grow with it, and are theirs.
export const stateMark = (is, large) => {
  const [, , shape] = stateOf(is);
  return shape[0] !== '<' ? icon(shape) : large ? `<svg class="icon whole" width="16" height="16" viewBox="-1.5 -1.5 11 11" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true">${shape}</svg>` : `<svg viewBox="0 0 8 8" aria-hidden="true">${shape}</svg>`;
};
const BY = { person: ['person', 'by a person'], agent: ['agent', 'by an agent'], outside: ['link', 'from outside'] };

export class ProState extends ProElement {
  static says = 'What state a thing is in, by a shape, a colour and a word.';
  static help = { mouse: [['Read it', 'A shape for each state']], finger: [['Read it', 'A shape for each state']] };
  static props = { is: 'off', label: '', look: 'dot', by: '', spoken: false };
  static css = sheet(`
    :host { display: inline-flex; align-items: center; gap: 6u; min-width: 0; vertical-align: middle; font-size: var(--pro-label-size); line-height: var(--pro-leading); }
    svg { flex: none; width: var(--mark, 8u); height: var(--mark, 8u); overflow: visible; fill: none; stroke: var(--c); stroke-width: 1.500; } .m { flex: none; display: grid; place-items: center; color: var(--c); } /* A drawing takes the room of a shape, so that the words of states under each other begin on one line. */ .m .icon { width: 12u; height: 12u; margin: -2u; }
    .turns { transform-origin: 4px 4px; animation: turn 1.2s linear infinite; } .still { display: none; } @keyframes turn { to { transform: rotate(1turn); } }
    .word { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .by { color: var(--pro-muted); } .by .icon { width: 12u; height: 12u; stroke: currentColor; }
    :host([data-pro-look=pill]) { height: 20u; padding: 0 8u; border-radius: 10u; background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-line); }
    :host([data-pro-look=word]) .word { color: var(--ink); font-weight: 600; } :host([data-pro-look=word]) .m { display: none; }
    /* In a line of a list the word goes whole where it has no room, and the mark stays. */
    :host([data-fit]) { flex-wrap: wrap; justify-content: flex-end; height: var(--pro-leading); overflow: hidden; } :host([data-fit]) .m { width: 12u; height: 100%; } :host([data-fit]) .m .icon { margin: 0; }
    @media (prefers-reduced-motion: reduce) { .turns { display: none; } .still { display: block; } }
  `);
  build() { this.shadowRoot.innerHTML = '<span class="m"></span><span class="word"></span><span class="by"></span>'; this.setAttribute('role', 'img'); }
  draw() {
    mirror(this, 'look');
    const [word, colour] = stateOf(this.is), says = this.label || word, by = BY[this.by];
    if (this._is !== this.is) this.$('.m').innerHTML = stateMark(this.is);
    this.style.setProperty('--c', `var(--pro-${colour})`); this.style.setProperty('--ink', `var(--pro-${colour === 'edge' ? 'muted' : colour})`);
    const shown = this.label || this.look !== 'dot' || this.is === 'live' || Boolean(this.is && !marks[stateName(this.is)]);
    this.$('.word').textContent = says; this.$('.word').hidden = !shown;
    this.$('.by').innerHTML = by ? icon(by[0]) : ''; this.$('.by').hidden = !by;
    writes(this, 'aria-label', by ? `${says}, ${by[1]}` : says);
    if (this.spoken && this._is !== undefined && this._is !== this.is) tell(says);
    this._is = this.is;
  }
}

// `<pro-badge count="3">`, or around what it counts: `<pro-badge count="3" at="corner">…`.
export class ProBadge extends ProElement {
  static says = 'How many there are of something, or that there is something new.';
  static help = { mouse: [['Read it', 'How many']], finger: [['Read it', 'How many']] };
  static props = { count: 0, most: 99, tone: '', dot: false, label: '', zero: false, at: '' };
  static css = sheet(`
    :host { display: inline-flex; vertical-align: middle; position: relative; } :host([data-none]) { display: none; }
    .n { display: grid; place-items: center; min-width: 16u; height: 16u; padding: 0 4u; border-radius: 8u; background: var(--pro-accent); color: var(--pro-on-accent); font: 600 var(--pro-number-size)/1 var(--pro-figures); font-variant-numeric: tabular-nums; }
    .neutral { background: var(--pro-raised); color: var(--pro-text); box-shadow: inset 0 0 0 1px var(--pro-edge); } .alert { background: var(--pro-danger); color: var(--pro-on-danger); }
    .dot { min-width: 8u; width: 8u; height: 8u; padding: 0; }
    /* Its middle stands over the corner however wide it is, so that a high count hides little of what it hangs at. */
    :host([data-pro-at=corner]) .n { position: absolute; z-index: 1; top: -6u; right: 2u; transform: translateX(50%); pointer-events: none; box-shadow: 0 0 0 2px var(--pro-panel); } :host([data-pro-at=corner]) .neutral { box-shadow: inset 0 0 0 1px var(--pro-edge), 0 0 0 2px var(--pro-panel); } :host([data-pro-at=corner]) .dot { top: -2u; }
  `);
  build() { this.shadowRoot.innerHTML = '<slot></slot><span class="n" role="img"></span>'; this.$('slot').addEventListener('slotchange', () => this.touch()); }
  draw() {
    mirror(this, 'at');
    const n = this.$('.n'), some = typeof this.count === 'string' ? this.count !== '' : this.count > 0;
    n.className = `n ${this.tone}${this.dot ? ' dot' : ''}`; n.hidden = !some && !this.zero;
    n.textContent = this.dot ? '' : this.count > this.most ? `${this.most}+` : this.count;
    const says = this.label ? this.label.replace('{n}', this.count) : this.dot ? 'New' : '';
    n.setAttribute('aria-label', says || `${this.count}`); if (says) n.dataset.proTip = says; else delete n.dataset.proTip;
    // One that says nothing and holds nothing takes no gap of the row it stands in either.
    this.toggleAttribute('data-none', n.hidden && !this.children.length && !this.textContent.trim());
  }
}

const spoken = { '⌘': 'Command', '⇧': 'Shift', '⌥': 'Option', '⌃': 'Control', Ctrl: 'Control', '⌫': 'Backspace', '⌦': 'Delete', '↩': 'Return', '⇥': 'Tab', Esc: 'Escape', '←': 'Left', '→': 'Right', '↑': 'Up', '↓': 'Down', '⇞': 'Page Up', '⇟': 'Page Down', '↖': 'Home', '↘': 'End' };
// The caps of one key: ⇧⌘D is three of them, and so is Ctrl+Shift+D.
const caps = (one) => (MAC ? one.match(/[⌃⌥⇧⌘](?=.)|.+/gu) ?? [] : one.split(/\+(?=.)/));

export class ProKeycap extends ProElement {
  static says = 'A key or keys, as they are on the keyboard.';
  static help = { mouse: [['Press the keys', 'They do what it stands beside']], finger: [['Press the keys', 'They do what it stands beside']] };
  static props = { keys: '', lights: false, apart: false, always: false };
  static css = sheet(`
    :host { display: var(--pro-keys); } :host([always]) { display: inline; } .all { display: inline-flex; align-items: baseline; gap: 2u; }
    kbd { display: inline-grid; place-items: center; min-width: 18u; height: 18u; padding: 0 4u; border: 1px solid var(--pro-edge); border-bottom-width: 2px; border-radius: var(--pro-radius); background: var(--pro-raised); color: var(--pro-text); font: var(--pro-label-size)/calc(18u - 3px) var(--pro-font); white-space: nowrap; }
    kbd.lit { background: var(--pro-accent); border-color: var(--pro-accent); color: var(--pro-on-accent); } .or { color: var(--pro-muted); padding: 0 2u; }
  `);
  build() {
    this.shadowRoot.innerHTML = '<span class="all" role="img"></span>';
    const down = new Map(), light = () => { const now = new Set(down.values()); if (this.lights) for (const k of this.shadowRoot.querySelectorAll('kbd')) k.classList.toggle('lit', k.dataset.k.split(' ').every((x) => now.has(x))); };
    const hear = (e) => {
      // By its place, since the letter may be another one once Shift is let go. A Mac never says that a key was let go while ⌘ was down.
      const key = e.key === ' ' ? 'space' : e.key.toLowerCase(), place = e.code || key;
      if (e.type === 'keydown') down.set(place, key); else if (e.key === 'Meta') down.clear(); else down.delete(place);
      for (const [name, is] of [['mod', MAC ? e.metaKey : e.ctrlKey], ['ctrl', e.ctrlKey], ['alt', e.altKey], ['shift', e.shiftKey]]) if (is) down.set(name, name); else down.delete(name);
      light();
    };
    this.hear(window, 'keydown', hear, true); this.hear(window, 'keyup', hear, true); this.hear(window, 'blur', () => { down.clear(); light(); });
  }
  draw() {
    const all = parseKeys(this.keys), text = spell(this.keys).split(', ');
    this.$('.all').innerHTML = all.map((k, i) => {
      const names = caps(text[i]), parts = [...(MAC ? ['ctrl', 'alt', 'shift', 'mod'] : ['mod', 'ctrl', 'alt', 'shift']).filter((m) => k[m]), k.key];
      return this.apart ? names.map((n, j) => `<kbd data-k="${esc(parts[j])}">${esc(n)}</kbd>`).join('') : `<kbd data-k="${esc(parts.join(' '))}">${esc(text[i])}</kbd>`;
    }).join('<span class="or">or</span>');
    this.$('.all').setAttribute('aria-label', text.map((t) => caps(t).map((c) => spoken[c] ?? c).join(' ')).join(' or '));
  }
}

export class ProEmpty extends ProElement {
  static says = 'Nothing is here yet, and what to do about it.';
  static help = { mouse: [['Click the button', 'Puts the first one here'], ['Drop', 'Where the edge is dashed']], finger: [['Tap the button', 'Puts the first one here']] };
  static props = { heading: '', icon: '', kind: 'nothing', accepts: '' };
  static css = sheet(`
    :host { display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: center; height: 100%; min-width: 0; overflow: hidden; padding: 0 clamp(4u, 6%, 16u); text-align: center; }
    /* Its room above and below is the margin of what stands in it, so that a low place has it in its middle. */
    .in { display: grid; justify-items: center; gap: var(--pro-gap); max-width: 100%; margin: 16u 0; } .i { color: var(--pro-muted); } .i .icon { width: 24u; height: 24u; stroke-width: 1; }
    .h { font-weight: 600; } .t { max-width: 40ch; color: var(--pro-muted); text-wrap: balance; } ::slotted([slot=action]) { margin-top: var(--pro-gap); max-width: 100%; }
    :host([data-pro-kind=offer]) { border: 1px dashed var(--offer, var(--pro-edge)); border-radius: var(--pro-radius); }
    /* With less height the drawing goes first, then the sentence. */ .few .i, .fewer :is(.i, .t) { display: none; }
    :host([data-flat]) { padding: 0 8u; } :host([data-flat]) .in { display: flex; margin: 0; width: 100%; justify-content: center; align-items: center; gap: var(--pro-space); } :host([data-flat]) .i .icon { width: var(--pro-icon); height: var(--pro-icon); }
    :host([data-flat]) :is(.h, .t) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } :host([data-flat]) .h { flex: none; max-width: 60%; } :is(.h, .t).cut { display: none; } :host([data-flat]) .h:has(+ :is(.cut, [hidden])) { flex: 0 1 auto; max-width: none; } :host([data-flat]) ::slotted([slot=action]) { margin: 0; flex: none; }
  `);
  build() {
    this.shadowRoot.innerHTML = '<div class="in"><span class="i"></span><span class="h"></span><span class="t"><slot></slot></span><slot name="action"></slot></div>';
    // Where it is given too little height for all of it, it has less in it: first no drawing. Then it is one line, where all of it
    // has room beside each other or there is no height for three lines, and has no sentence otherwise. The line has no room for a letter or two of
    // what is said, and loses its drawing before a part of its heading.
    sized(this, () => {
      const box = this.$('.in'), h = this.$('.h'), t = this.$('.t'), cut = (el) => el.scrollWidth > el.clientWidth, low = this.clientHeight < 3 * parseFloat(getComputedStyle(this).lineHeight) + 8;
      this.removeAttribute('data-flat'); for (const el of [h, t]) el.classList.remove('cut');
      const fits = (less) => { box.className = `in ${less}`; return this.clientHeight >= box.offsetHeight + 8; };
      if (fits('') || fits('few')) return;
      box.className = 'in'; this.setAttribute('data-flat', '');
      if (cut(box) || cut(h) || (!low && cut(t))) { this.removeAttribute('data-flat'); if (fits('fewer')) return; box.className = 'in'; this.setAttribute('data-flat', ''); }
      t.classList.toggle('cut', cut(t) && t.clientWidth < 60); box.classList.toggle('few', cut(h)); h.classList.toggle('cut', cut(h) && h.clientWidth < 30);
    });
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => this.touch());
  }
  draw() {
    mirror(this, 'kind');
    // It takes what it accepts now, which may be said later.
    if (this.accepts && !this._zone) this._zone = dropZone(this, { accepts: { split: (by) => this.accepts.split(by).filter(Boolean).map((a) => (/^[^:]+\//.test(a) ? `file:${a}` : a)) }, over: () => ({ text: this.heading }) });
    const sign = this.icon || { offer: 'plus', gone: 'unlink' }[this.kind];
    this.$('.i').innerHTML = icon(sign); this.$('.i').hidden = !sign;
    this.$('.h').textContent = this.heading; this.$('.h').hidden = !this.heading; this.$('.t').hidden = ![...this.childNodes].some((n) => !n.slot && n.textContent.trim());
  }
}

// A number to read. `flat` ones under each other line up by their point.
export class ProValue extends ProElement {
  static says = 'A number to read. It is measured, not set.';
  static help = { mouse: [['Press', 'Copies it, where it can be copied']], finger: [['Tap', 'Copies it, where it can be copied']] };
  static focuses = true;
  static props = { label: '', value: '', unit: '', of: '', note: '', tone: '', trend: '', flat: false, copy: false, level: null, busy: false };
  static css = sheet(`
    :host { display: inline-block; min-width: 0; } :host(:not([flat])) { min-width: min-content; } button { display: block; width: 100%; text-align: left; border-radius: var(--pro-radius); } :host(:not([flat])) button:focus-visible { outline-offset: 4u; } @hover { button:hover { background: var(--pro-raised); box-shadow: 0 0 0 4u var(--pro-raised); } :host([flat]) button:hover { box-shadow: none; } button:hover .label { color: var(--pro-text); } }
    .in { display: grid; } .n { display: flex; align-items: baseline; gap: 4u; font: var(--pro-time-size)/1.3 var(--pro-figures); min-height: 1.3em; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .after { display: flex; gap: 4u; } .after:has(.near) { margin-left: -3u; } .after, .trend { font-size: var(--pro-number-size); color: var(--pro-muted); } .trend .icon { width: 12u; height: 12u; } .note { font-size: var(--pro-label-size); color: var(--pro-muted); }
    .good .v { color: var(--pro-good); } .warn .v { color: var(--pro-warn); } .danger .v { color: var(--pro-danger); } :is(.busy, .none) .v { color: var(--pro-muted); } pro-state { align-self: center; }
    .bar { height: 3u; margin-top: 2u; border-radius: 2u; background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-line); overflow: hidden; } .bar i { display: block; height: 100%; background: var(--pro-accent); transform-origin: left; } .good .bar i { background: var(--pro-good); } .warn .bar i { background: var(--pro-warn); } .danger .bar i { background: var(--pro-danger); }
    :host([flat]) { display: block; } :host([flat]) .in { grid-template-columns: minmax(0, 1fr) auto auto; grid-template-rows: minmax(var(--pro-row), auto); align-items: center; padding: 0 4u; } :host([flat]) .note { margin-left: var(--pro-space); } :host([flat]) .n { margin-left: var(--pro-space); min-height: 0; font-size: var(--pro-number-size); line-height: var(--pro-leading); }
    :host([flat]) .v { display: flex; } :host([flat]) .bar { grid-column: 1 / -1; margin: 0 0 4u; }
  `);
  build() {
    const tag = this.copy ? 'button' : 'div'; this._copies = this.copy;
    this.shadowRoot.innerHTML = `<${tag} class="in"><span class="label"></span><span class="n"><pro-state is="busy" hidden></pro-state><span class="v"><span class="w"></span><span class="d"></span></span><span class="after"><span class="of"></span><span class="unit"></span></span><span class="trend" role="img"></span></span><span class="note"></span><span class="bar" hidden><i></i></span></${tag}>`;
    if (!this.copy) return;
    const box = this.$('.in'); box.dataset.tipPart = 'Copy';
    box.addEventListener('click', async () => {
      if (this.value === '') return;
      let says = 'Copied'; try { await navigator.clipboard.writeText([this.value, this.unit].filter(Boolean).join(' ')); } catch { says = 'Not copied'; }
      // It says so in the place of its label, and keeps its width, so that nothing beside it moves.
      const at = this.$(this.label ? '.label' : '.note'); tell(says); box.style.width = `${box.getBoundingClientRect().width}px`; at.textContent = says; at.hidden = false; clearTimeout(this._told); this._told = setTimeout(() => { box.style.width = ''; this.draw(); }, 1500);
    });
  }
  // As often as it likes, without drawing the rest anew.
  set(v) { this._p.value = String(v); if (this._built) this.number(); }
  number() {
    const none = this.value === '' && !this.busy, [, whole, tail] = none ? ['', '–', ''] : /^([^.]*)(.*)$/s.exec(String(this.value).replace(/^-/, '−')), v = this.$('.v');
    this.$('.w').textContent = whole; this.$('.d').textContent = tail; v.hidden = Boolean(this.busy) && this.value === ''; this.$('.in').classList.toggle('none', none);
    if (none) { v.setAttribute('role', 'img'); v.setAttribute('aria-label', 'Not known'); } else { v.removeAttribute('role'); v.removeAttribute('aria-label'); }
    if (this.copy) this.$('.in').setAttribute('aria-label', none ? `${this.label}, not known` : `${this.label} ${this.value} ${this.unit}, copy`);
    if (!this.flat) return;
    const room = [tail, [this.of && `/ ${this.of}`, this.unit].filter(Boolean).join(' '), this.trend && '00', this.note].map(broad), words = /^\p{L}/u.test(this.value) || Boolean(this.busy && !this.value); if (`${room}` !== `${this._room}` || words !== this._words) { this._room = room; this._words = words; this.line(); }
  }
  // The widest of each part among its neighbours gives all of them room, so that their points stand under each other. What begins with a word has no point, and ends at the edge.
  line() {
    const all = [...(this.parentElement?.children ?? [])].filter((c) => c.localName === 'pro-value' && c.flat && c._room), most = [0, 1, 2, 3].map((i) => Math.max(0, ...all.map((c) => c._room[i])));
    for (const c of all) ['.d', '.after', '.trend', '.note'].forEach((k, i) => { const el = c.$(k), to = c._words ? c._room[i] : most[i]; el.hidden = !to; el.style.minWidth = `${to}ch`; });
  }
  draw() {
    if (this._copies !== this.copy) this.build();
    this.$('.in').className = `in ${this.busy ? 'busy' : this.tone}`; this.setAttribute('aria-busy', Boolean(this.busy)); this.$('pro-state').hidden = !this.busy; this.$('pro-state').label = wordsOf(this.busy, this.value === '' ? stateWord('busy') : '');
    this.$('.label').textContent = this.label; this.$('.label').hidden = !this.label;
    for (const [k, text] of [['of', this.of && `/ ${this.of}`], ['unit', this.unit], ['note', this.note]]) { this.$(`.${k}`).textContent = text; this.$(`.${k}`).hidden = !text; }
    for (const k of ['.d', '.after', '.note']) this.$(k).style.minWidth = ''; this.$('.after').hidden = !this.of && !this.unit;
    this.$('.unit').classList.toggle('near', !this.flat && /^[%°×]$/.test(this.unit));
    const way = this.$('.trend'); way.innerHTML = this.trend ? icon(this.trend) : ''; way.hidden = !this.trend; way.style.minWidth = ''; way.dataset.proTip = this.trend === 'up' ? 'Going up' : 'Going down'; way.setAttribute('aria-label', way.dataset.proTip);
    this._room = null; this.number();
    this.$('.bar').hidden = this.level === null; if (this.level !== null) this.$('.bar i').style.transform = `scaleX(${Math.min(1, Math.max(0, this.level))})`;
  }
}

orText('count', ProBadge);
ProState.define('pro-state'); ProBadge.define('pro-badge'); ProKeycap.define('pro-keycap'); ProEmpty.define('pro-empty'); ProValue.define('pro-value');
