// Devices in the order the signal passes them. They are carried by their heads,
// from one chain to another too, and what comes in from elsewhere finds its place.
import { ProElement, sheet, named, describe } from '../core/element.js';
import { putIn, takeOut } from '../core/children.js';
import { carry, dropZone } from '../core/drop.js';
import { deepActive } from '../core/float.js';
import { icon } from '../core/icons.js';
import { reveal } from '../core/scroll.js';
import { sized } from '../core/sized.js';
import { tell } from '../core/text.js';
import { down } from '../core/tint.js';
import { softly } from '../core/press.js';

const id = (d) => d.value || d.title_;

export class ProChain extends ProElement {
  static says = 'The effects a sound passes, in their order.';
  static help = { mouse: [['Drag a name', 'Puts it in another place'], ['⌥ drag', 'Makes a copy'], ['Click + between two', 'Adds one there', (el) => !el.readonly], ['← →', 'The next one'], ['⌥ ← →', 'Moves the chosen one'], ['Click its arrows', 'Move it one place at a press', (el) => el.moves]], finger: [['Drag the dots', 'Puts it in another place'], ['Hold a name', 'Takes it, or opens its menu']] };
  // `moves` gives each device two arrows, which move it one place.
  static props = { label: '', down: false, accepts: 'device', readonly: false, moves: false, plus: 'Add', disabled: false, why: '' };
  static css = sheet(`
    :host { display: block; position: relative; min-width: 0; --gap: 12u; } .view { overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scrollbar-width: none; padding: 4px; touch-action: pan-x pan-y; } .view::-webkit-scrollbar { display: none; }
    :host([data-l]) .view { mask-image: linear-gradient(to right, transparent, #000 24u); } :host([data-r]) .view { mask-image: linear-gradient(to left, transparent, #000 24u); } :host([data-l][data-r]) .view { mask-image: linear-gradient(to right, transparent, #000 24u, #000 calc(100% - 24u), transparent); }
    .row { position: relative; display: flex; align-items: stretch; gap: var(--gap); width: max-content; } .wire { position: absolute; z-index: 0; top: calc(var(--pro-head) / 2); left: 0; right: 0; border-top: 1px solid var(--pro-edge); } /* What is carried is seen through, and the line behind it would strike out its name. */ :host([held]) .wire { visibility: hidden; } .plus:not(:disabled, [aria-disabled=true]):active, .gap:active i, .go:active { ${down} }
    ::slotted(*) { position: relative; flex: none; } ::slotted(pro-device:not([data-look=upright])) { min-width: 200u; } ::slotted(pro-device[data-shut]) { min-width: 0; } .end { display: contents; } .end ::slotted(*) { align-self: center; background: var(--pro-ground); }
    .plus { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 4u; min-width: var(--pro-row); height: var(--pro-row); margin-top: calc((var(--pro-head) - var(--pro-row)) / 2); padding: 0 8u 0 4u; border-radius: var(--pro-radius); background: var(--pro-ground); color: var(--pro-muted); border: 1px dashed var(--pro-edge); white-space: nowrap; } @hover { .plus:hover { color: var(--pro-text); border-color: var(--pro-text); } } .plus:is(:disabled, [aria-disabled=true]) { color: var(--pro-off); } .plus:has(span:empty) { padding: 0; } .plus span:empty { display: none; }
    .gap { position: absolute; z-index: 1; top: 0; bottom: 0; width: 18u; translate: -50% 0; display: grid; justify-items: center; } .gap i { width: 16u; height: 16u; margin-top: calc(var(--pro-head) / 2 - 8u); border-radius: 50%; display: grid; place-items: center; background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); opacity: 0; } .gap .icon { width: 12u; height: 12u; } .gaps { position: absolute; inset: 0; display: none; pointer-events: none; } .gap { pointer-events: auto; } @hover { .gaps { display: block; } .gap:hover i { opacity: 1; } } :host([data-carry]) :is(.gaps, .go) { display: none !important; }
    .to { position: absolute; z-index: 2; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--pro-accent); pointer-events: none; } .to::before { content: ""; position: absolute; top: -2px; left: -3px; width: 8px; height: 8px; border-radius: 50%; background: var(--pro-accent); }
    .go { position: absolute; z-index: 3; top: 4px; width: var(--pro-row); height: var(--pro-head); display: none; place-items: center; background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); border-radius: var(--pro-radius); } .go.l { left: 0; } .go.r { right: 0; } @hover { :host([data-l]:hover) .go.l, :host([data-r]:hover) .go.r { display: grid; } }
    :host([down]) { --gap: 6u; } :host([down]) .view { overflow: visible; padding: 3px; } :host([down]) .row { flex-direction: column; width: auto; } :host([down]) .wire { top: 0; bottom: calc(var(--pro-row) / 2); left: calc(var(--pro-row) / 2 + 3u); right: auto; border-top: 0; border-left: 1px solid var(--pro-edge); } :host([down]) ::slotted(*) { min-width: 0; width: 100%; } :host([down]) .plus { align-self: flex-start; margin: 0; } :host([down]) .end ::slotted(*) { align-self: stretch; }
    :host([down]) .gap { left: 24u; right: 0; top: auto; bottom: auto; width: auto; height: 18u; translate: 0 -50%; justify-items: end; align-items: center; } :host([down]) .gap i { margin: 0 4u 0 0; } :host([down]) .to { left: 0; right: 0; top: auto; bottom: auto; width: auto; height: 2px; margin: -1px 0 0; } :host([down]) .to::before { left: -2px; top: -3px; }
    :host([data-branch]) { border-left: 1px solid var(--pro-edge); } :host([data-branch]) .row { padding-left: var(--gap); } :host([data-branch]) .wire { left: -3px; } :host([data-branch]) :is(.plus, .end ::slotted(*)) { background: var(--pro-panel); }
    :host([data-slim]) .view { padding: 3px 0; } :host([data-slim]) .plus { padding: 0; width: 100%; } :host([data-slim]) .plus span { display: none; } :host([readonly]) :is(.plus, .gaps) { display: none; }
  `);
  get devices() { return [...this.children].filter((c) => c.localName === 'pro-device' && !c.slot); }
  get value() { return this.devices.map(id); }

  build() {
    this.shadowRoot.innerHTML = `<div class="view"><div class="row"><i class="wire"></i><div class="end"><slot name="start"></slot></div><slot></slot><button class="plus">${icon('plus')}<span></span></button><div class="end"><slot name="end"></slot></div><div class="gaps"></div><i class="to" hidden></i></div></div><button class="go l" tabindex="-1" aria-label="Show what is before">${icon('left')}</button><button class="go r" tabindex="-1" aria-label="Show what is after">${icon('right')}</button>`;
    this.setAttribute('role', 'list'); this.known = new Map();
    const view = this.view = this.$('.view'), edges = () => { const far = this.down ? 0 : view.scrollWidth - view.clientWidth; this.toggleAttribute('data-l', view.scrollLeft > 1); this.toggleAttribute('data-r', view.scrollLeft < far - 1); };
    view.addEventListener('scroll', () => { edges(); if (this._over) this.aim(this._over); });
    this.fit = () => { edges(); this.toggleAttribute('data-slim', this.down && this.clientWidth < this.least); for (const d of this.devices) d.toggleAttribute('data-slim', this.hasAttribute('data-slim')); this.gaps(); }; // Slim they are less high, so where the gaps are is measured after.
    this.shadowRoot.addEventListener('slotchange', () => this.met());
    for (const [c, by] of [['.go.l', -1], ['.go.r', 1]]) this.$(c).addEventListener('click', () => view.scrollBy({ left: by * view.clientWidth * 0.8, behavior: 'smooth' }));
    this.$('.plus').addEventListener('click', () => { this.asks(this.devices.length); });
    this.$('.gaps').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.asks(Number(b.dataset.i)); });
    // A notch over a head goes along the chain. Over a control it is the control's.
    view.addEventListener('wheel', (e) => {
      const d = this.holds(e.composedPath()), by = e.deltaY, room = by < 0 ? view.scrollLeft : view.scrollWidth - view.clientWidth - view.scrollLeft;
      if (this.down || e.ctrlKey || e.metaKey || Math.abs(e.deltaX) >= Math.abs(by) || room < 1 || (d && !d.bare(e.composedPath()))) return;
      e.preventDefault(); view.scrollLeft += by;
    }, { passive: false });
    this.addEventListener('choose', (e) => { const d = e.composedPath()[0]; if (this.devices.includes(d)) for (const x of this.devices) if (x !== d) x.selected = false; });
    this.addEventListener('focusin', (e) => { const i = this.devices.findIndex((d) => d.contains(e.target)); this._had = i; if (i >= 0) this.current(this.devices[i]); });
    this.addEventListener('dblclick', (e) => { if (e.composedPath()[0] === this && this._last?.isConnected) this._last.opens(); });
    this.addEventListener('keydown', (e) => this.key(e));

    // Pressed again with the pointer still, an arrow moves the same device, though its neighbour now lies there.
    for (const type of ['pointerdown', 'mousedown', 'click', 'dblclick']) this.addEventListener(type, (e) => {
      const s = this._still; if (!s) return;
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 2 || s.d.parentNode !== this) { this._still = null; return; }
      if (e.composedPath().includes(s.d)) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (type === 'click') this.step(s.d, s.by);
    }, true);
    carry(this, {
      for: this,
      swipe: (g) => (this.holds(g.path)?.$('.grip') && g.path.includes(this.holds(g.path).$('.grip')) ? null : 'both'),
      data: (g) => { const d = this.holds(g.path); this._last = null; if (!d || this.readonly || this.disabled || !d.bare(g.path)) return null; this._last = d; d.choose(); return { kind: 'device', items: [id(d)], text: d.title_, icon: 'grip', from: d }; },
    });
    dropZone(this, { accepts: this.accepts, over: (d) => this.aim(d), leave: () => { this._over = null; this.$('.to').hidden = true; this.toggleAttribute('data-carry', false); }, place: (d) => this.puts(d) });
    // Inside one chain it is a `change`, and no news from outside.
    this.addEventListener('place', (e) => { if (e.target === this && e.detail.own) e.stopImmediatePropagation(); });
  }
  connectedCallback() { super.connectedCallback(); this._size = sized([this, this.$('.row')], () => this.fit()); }
  disconnectedCallback() { super.disconnectedCallback(); this._size(); }
  holds(path) { return path.find((n) => n.localName === 'pro-device' && n.parentNode === this); }
  // The room that a whole head takes, which grows under a finger: a grip, three buttons and some of a name.
  get least() { return parseFloat(getComputedStyle(this.$('.row')).gap) / 6 * 72 + 3 * parseFloat(getComputedStyle(this.$('.plus')).height); }
  asks(index) { if (this.refuses()) return; this._asked = true; this.emit('add', { index }); }

  // One of them is the stop for Tab, with what stands in it, and the arrows go to the others.
  current(d) { this._at = d; for (const x of this.devices) x.tabIndex = x === d && (!this.disabled || this.why) ? 0 : -1; }

  // The place under the pointer, as how many devices are before it.
  spot(d) { const all = this.devices, i = all.findIndex((x) => { const r = x.getBoundingClientRect(); return this.down ? d.y < r.y + r.height / 2 : d.x < r.x + r.width / 2; }); return i < 0 ? all.length : i; }
  // The middle of each gap, on the row.
  places() { const all = this.devices, row = this.$('.row'), g = parseFloat(getComputedStyle(row).gap) / 2, [at, size] = this.down ? ['offsetTop', 'offsetHeight'] : ['offsetLeft', 'offsetWidth']; return (all.length ? [...all.map((d) => d[at] - g), all.at(-1)[at] + all.at(-1)[size] + g] : [this.$('.plus')[at] - g]).map((n) => n - row[at]); }
  aim(d) {
    if (this.readonly || this.disabled) return { refused: this.why || 'This chain is not to be changed' };
    if (d.from?.contains?.(this)) return { refused: 'Not into itself' };
    const all = this.devices, i = this.spot(d), own = all.indexOf(d.from), stays = own >= 0 && !d.copy && (i === own || i === own + 1), to = this.$('.to');
    this._over = d; d.index = i; this.toggleAttribute('data-carry', true);
    to.hidden = stays; to.style[this.down ? 'top' : 'left'] = `${Math.max(1, this.places()[i])}px`;
    const n = own >= 0 && !d.copy ? all.length : all.length + 1, at = own >= 0 && !d.copy && i > own ? i : i + 1;
    return { text: stays ? d.text : `${d.text}, ${at} of ${n}` };
  }
  puts(d) {
    const { from, copy } = d, own = this.devices.includes(from), index = d.pasted ? (this._had ?? this.devices.length - 1) + 1 : d.index ?? this.devices.length;
    this._asked = true;
    if (own && copy) { this.emit('edit', { do: 'duplicate', value: id(from), index }); return { own: true }; }
    if (own) { this.reorder(() => { putIn(this, from, this.devices[index] ?? this.devices.at(-1).nextSibling); from.focus(softly); }); return { own: true }; }
    const there = from?.parentNode;
    if (from && !copy && there?.localName === 'pro-chain') {
      const was = there.value; let left;
      this.reorder(() => { putIn(this, from, this.devices[index] ?? null); left = there.value; }); there.known.set(id(from), from);
      there.emit('remove', { value: id(from), moved: true }); there.emit('change', { from: was, to: left });
    }
    return { index };
  }
  reorder(fn) { const from = this.value; fn(); const to = this.value; if (from.join('\n') !== to.join('\n')) this.emit('change', { from, to }); }
  // The one that has the focus stands still, and its neighbour goes round it.
  step(d, by) {
    const all = this.devices, i = all.indexOf(d), other = all[i + by];
    if (!other || this.readonly || this.disabled) return;
    this.run(this.value, (from) => { if (from.join('\n') !== this.value.join('\n')) this.emit('change', { from, to: this.value }); });
    putIn(this, other, by > 0 ? d : d.nextSibling);
    this.gaps(); reveal(this.view, d); tell(`${d.title_}, ${i + by + 1} of ${all.length}`);
  }
  // An arrow of a device, by a press or by a key, which has no place.
  arrow(d, by, e) { by = Number(by); this._still = e.detail ? { d, by, x: e.clientX, y: e.clientY } : null; this.step(d, by); }
  // What went to another chain is known by its value, and comes back.
  restore(order) {
    for (const d of this.devices) if (!order.includes(id(d))) takeOut(d);
    for (const v of order) { const d = this.devices.find((x) => id(x) === v) ?? this.known.get(v); if (d) putIn(this, d); }
    this.emit('input', { value: this.value });
  }
  key(e) {
    const d = e.composedPath()[0], i = this.devices.indexOf(d), by = { ...(this.down ? { ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1 }) }[e.key];
    if (i < 0 || !by || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); e.stopPropagation();
    if (e.altKey) this.step(d, by); else { const to = this.devices[i + by]; if (to) { to.focus(softly); reveal(this.view, to); } }
  }

  // Devices came or went: a new one comes into view, and a lost focus goes to the next.
  met() {
    const all = this.devices, fresh = all.filter((d) => !this.known.has(id(d)) || !this.shown?.has(d)), lost = this.shown && [...this.shown].some((d) => d.parentNode !== this), active = deepActive();
    if (this.shown && fresh.length) { reveal(this.view, fresh.at(-1)); if (this._asked) fresh.at(-1).focus(softly); this._asked = false; }
    else if (lost && this._had >= 0 && (!active || active === document.body)) (all[Math.min(this._had, all.length - 1)] ?? this.$('.plus')).focus();
    for (const d of all) this.known.set(id(d), d); this.shown = new Set(all); this.draw();
  }
  gaps() {
    if (this.readonly) return;
    const box = this.$('.gaps'), at = this.places().slice(0, -1);
    while (box.children.length > at.length) box.lastChild.remove(); while (box.children.length < at.length) { const b = document.createElement('button'); b.className = 'gap'; b.tabIndex = -1; b.innerHTML = `<i>${icon('plus')}</i>`; box.append(b); }
    at.forEach((v, i) => { const b = box.children[i], d = this.devices[i]; b.dataset.i = i; b.style[this.down ? 'top' : 'left'] = `${v}px`; b.setAttribute('aria-label', d ? `Add before ${d.title_}` : 'Add'); });
  }
  draw() {
    this.setAttribute('aria-label', named(this)); this.toggleAttribute('data-branch', Boolean(this.closest('pro-device')));
    this.setAttribute('aria-disabled', this.disabled); describe(this, this.disabled && this.why);
    const how = this.readonly ? 'still' : this.down ? 'down' : 'across', off = this.disabled && `off ${this.why}`, other = this._off !== undefined && this._off !== off; this._off = off;
    for (const d of this.devices) { if (d.dataset.in !== how || other) { d.dataset.in = how; d.touch?.(); } d.toggleAttribute('data-slim', this.hasAttribute('data-slim')); }
    const plus = this.$('.plus'); this.$('.plus span').textContent = this.plus; plus.setAttribute('aria-label', this.label ? `${this.plus} to ${this.label}` : this.plus); this.standing(plus);
    this.gaps();
    const all = this.devices, on = this.moves && !this.readonly && !this.disabled; this.current(all.includes(this._at) ? this._at : all.find((d) => d.selected) ?? all[0]); all.forEach((d, i) => d.steps?.(i, on ? all.length : 0, this.down));
  }
}
ProChain.define('pro-chain');
