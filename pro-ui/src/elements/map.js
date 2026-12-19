// A layer in which a control is tied to a hardware knob, a key or another source.
// The boxes are only drawn. The page under them is what is pressed, so that it
// still scrolls, and a press is taken before the control hears of it.
import { ProElement, downCss, sheet, esc, setHtml } from '../core/element.js';
import { onFrame } from '../core/clock.js';
import { above, bySelector, deepActive, inside as within } from '../core/tree.js';
import { dragging } from '../core/gesture.js';
import { opener, softly } from '../core/press.js';
import { icon } from '../core/icons.js';
import { spell } from '../core/keys.js';
import { tell } from '../core/text.js';
import { clamp, toPosition, fromPosition } from '../core/value.js';
import { parts } from './display.js';
import './numbers.js';

const CONTROLS = 'pro-knob, pro-fader, pro-slider, pro-field, pro-pad, pro-switch, pro-button, pro-segment, pro-select, button, input, select';
const WAITS = { midi: 'Turn a knob or press a key', key: 'Press a key', modulation: 'Choose what moves it' };
const NAMES = { midi: 'MIDI map', key: 'Key map', modulation: 'Modulation' };
const PRESSES = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend'];
const labelOf = (el) => el.label || el.getAttribute('aria-label') || el.textContent.trim();
const isNumber = (el) => typeof el?.clean === 'function' && 'position' in el;
// Everything around a control that cuts off what does not fit in it.
const cutters = (el) => { const out = []; for (let n = above(el); n && n !== document.body; n = above(n)) if (getComputedStyle(n).overflow !== 'visible') out.push(n); return out; };

export class ProMap extends ProElement {
  static says = 'Ties a control to a knob or a key of your own.';
  static help = { mouse: [['Click a control', 'Waits for what is to move it'], ['⇧ click', 'Works the control itself'], ['Delete', 'Takes it off'], ['Esc', 'Stops waiting, then leaves']], finger: [['Tap a control', 'Waits for what is to move it']] };
  // `list` shows what is tied, in the place where this element stands.
  static props = { for: '', kind: 'midi', on: false, list: false, label: '' };
  static css = [downCss, sheet(`
    :host { display: contents; } :host([list]) { display: block; min-width: 0; container-type: inline-size; }
    .layer { position: fixed; inset: 0; width: auto; height: auto; margin: 0; padding: 0; border: 0; background: none; overflow: hidden; pointer-events: none; color: var(--pro-text); --c: var(--pro-automation); }
    .box { position: absolute; left: 0; top: 0; border-radius: var(--pro-radius); box-shadow: inset 0 0 0 1px var(--c); background: color-mix(in srgb, var(--c) 12%, transparent); } .box[data-tied] { box-shadow: inset 0 0 0 2px var(--c); } .box.over { background: color-mix(in srgb, var(--c) 28%, transparent); } .box.at { box-shadow: inset 0 0 0 2px var(--pro-text); background: color-mix(in srgb, var(--c) 28%, transparent); }
    .tag { position: absolute; left: 50%; top: 0; translate: -50% -100%; max-width: max(100% + 16u, 60u); padding: 0 4u; border-radius: 2px; background: var(--c); color: var(--pro-on-automation); font: var(--pro-hint-size)/14u var(--pro-figures); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tag:empty { display: none; } .box.top .tag { top: 100%; translate: -50% 0; }
    .ask, .none { position: absolute; pointer-events: auto; max-width: 260u; padding: 6u 8u; border-radius: var(--pro-radius); background: var(--pro-raised); box-shadow: var(--pro-shadow); } .none { left: 50%; top: 24u; translate: -50%; } .ask div { display: flex; gap: 6u; margin-top: 6u; } .ask div:empty { display: none; }
    .b { height: var(--pro-row); padding: 0 8u; border-radius: var(--pro-radius); box-shadow: inset 0 0 0 1px var(--pro-edge); white-space: nowrap; } @hover { .b:hover { background: var(--pro-sunken); } .x:hover, .go:hover { background: var(--pro-raised); color: var(--pro-text); } }
    .ghost { position: absolute; width: 2px; background: var(--c); border-radius: 1px; }
    .list { max-width: 560u; outline: none; } .row { display: grid; grid-template-columns: minmax(0, 3fr) minmax(76u, 2fr) 76u 76u var(--pro-row); align-items: center; gap: 4u; min-height: var(--pro-head); border-bottom: 1px solid var(--pro-line); } .row > span, .go { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .go { height: var(--pro-row); padding: 0 6u; text-align: left; border-radius: var(--pro-radius); } .row.head { color: var(--pro-muted); font-size: var(--pro-label-size); padding-left: 6u; } .row.head span:nth-child(2) { padding-left: 6u; } .row.head span:nth-child(n+3) { text-align: right; padding-right: 6u; } .gone { color: var(--pro-muted); }
    .src { font: var(--pro-number-size)/var(--pro-leading) var(--pro-figures); color: var(--pro-automation); padding: 0 6u; } .end { display: flex; align-items: center; gap: 6u; } .end pro-field { flex: 1; min-width: 0; } .end span { display: none; flex: none; width: 5ch; color: var(--pro-muted); font-size: var(--pro-label-size); } .x { height: var(--pro-row); display: grid; place-items: center; color: var(--pro-muted); border-radius: var(--pro-radius); } .empty { padding: 6u; color: var(--pro-muted); margin: 0; }
    @container (max-width: 34em) { .row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) var(--pro-row); } .row.head, .no { display: none; } .row .x { grid-area: 1 / 3; } .row .end { grid-row: 2; margin-bottom: 4u; } .row .end:nth-child(3) { padding-left: 6u; } .end span { display: block; } }
  `)];
  // [{ name, source, min, max }], the last two in the control's own numbers.
  get bindings() { return this._list ?? []; }
  set bindings(list) { this._list = list.map((b) => ({ ...b })); this.touch(); }
  // The name of the control that waits for its source, or null.
  get waiting() { return this._waits ?? null; }
  get title_() { return this.label || NAMES[this.kind] || 'Map'; }
  says_(source) { return this.kind === 'key' ? spell(source) : source; }

  build() {
    this.shadowRoot.innerHTML = '<div class="list" tabindex="-1" hidden></div><div class="layer" popover="manual" role="group"><div class="boxes"></div><div class="none" hidden>Nothing here can be tied. A control needs a name.</div><div class="ask" hidden><span></span><div></div></div></div><div class="layer ghosts" popover="manual" aria-hidden="true"></div>';
    this.layer = this.$('.layer'); this.ask = this.$('.ask'); this.spots = []; this.hard = new Map();
    let down = null;
    const spotOf = (e) => {
      if (!this.on || e.shiftKey) return null;
      const path = e.composedPath(); if (path.includes(this.layer)) return null;
      const x = e.clientX, y = e.clientY;
      return this.spots.find((s) => path.includes(s.el)) ?? this.spots.find((s) => s.small && s.box && !s.box.hidden && Math.abs(x - s.x - s.w / 2) <= s.w / 2 && Math.abs(y - s.y - s.h / 2) <= s.h / 2) ?? null;
    };
    const taken = new Set();
    for (const type of PRESSES) this.hear(window, type, (e) => {
      const s = spotOf(e), id = e.pointerId ?? 'm';
      // A press that began before, or with ⇧, is the control's own to its end.
      if (/down$/.test(type)) { if (s) taken.add(id); else taken.delete(id); if (type === 'pointerdown') down = { x: e.clientX, y: e.clientY }; } else if (/up$/.test(type) && !taken.delete(id)) return;
      if (!s) return;
      e.stopPropagation(); if (!type.startsWith('touch')) e.preventDefault();
      if (type === 'click' && !(e.detail && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8)) this.pick(s.name);
    }, { capture: true, passive: false });
    this.hear(window, 'pointermove', (e) => { if (!this.on) return; const s = e.pointerType === 'mouse' ? spotOf(e) : null; if (s === this._over) return; this._over?.box?.classList.remove('over'); this._over = s; s?.box?.classList.add('over'); }, true);
    this.hear(window, 'keydown', (e) => this.keyed(e), true);
    this.layer.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('box')) this.pick(b.value); else this.answer(b.value); });
    const list = this.$('.list'); let was;
    list.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) if (b.className === 'x') this.unbind(b.value); else this.showMe(b.value); });
    parts(list, { grab: () => { was = this.bindings; this.take(); }, input: (el) => { was ??= this.bindings; this._list = this.bindings.map((b) => (b.name === el.name ? { ...b, [el.dataset.k]: el.value } : b)); this.moving(); }, change: () => { this.told(was ?? this.bindings); was = undefined; }, release: () => this.leave() });
  }
  disconnectedCallback() { super.disconnectedCallback(); this.stop?.(); this.stop = null; this._waits = null; this._asks = null; }

  keyed(e) {
    if (!this.on || dragging() || e.isComposing) return;
    const at = this.waiting ?? this.spots.find((s) => s.box === deepActive())?.name, used = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') { used(); if (this._asks) { this._asks = null; this.asks(); } else if (this.waiting !== null) this.wait(null); else this.turn(false); return; }
    if (this._asks || !at || e.key === 'Tab') return;
    if (e.key === 'Delete' || e.key === 'Backspace') { used(); this.wait(null); this.unbind(at); return; }
    if (this.waiting !== null && this.kind === 'key') {
      if (/^(Shift|Control|Alt|Meta|Dead)$/.test(e.key)) return;
      used(); const key = /^[a-z]$/i.test(e.key) || !/^Key[A-Z]$/.test(e.code) ? (e.key === ' ' ? 'space' : e.key.toLowerCase()) : e.code[3].toLowerCase();
      this.bind(at, [e.metaKey || e.ctrlKey ? 'mod' : '', e.altKey ? 'alt' : '', e.shiftKey && (key.length > 1 || /[a-z]/.test(key)) ? 'shift' : '', key].filter(Boolean).join('+')); return;
    }
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], from = this.spots.find((s) => s.name === at);
    if (!way || !from) return; used();
    // The nearest in that direction, where off to the side counts double.
    const far = (s) => { const dx = s.x + s.w / 2 - from.x - from.w / 2, dy = s.y + s.h / 2 - from.y - from.h / 2, on = dx * way[0] + dy * way[1]; return on > 2 ? on + 2 * Math.abs(way[0] ? dy : dx) : Infinity; };
    const next = this.spots.filter((s) => !s.box.hidden).sort((a, b) => far(a) - far(b))[0]; if (next && far(next) < Infinity) { this.wait(null); next.box.focus(); }
  }
  // Turned on or off by the person, which is told.
  turn(on = !this.on) { if (on === this.on) return; this.on = on; this.emit('mapping', { on }); }
  pick(name) { this._asks = null; this.wait(this.waiting === name ? null : name); }
  wait(name) {
    this.drawn(); // An app may turn it on and ask for a control in one breath.
    if (this.waiting === name) return; this._waits = name; const s = this.spots.find((x) => x.name === name);
    if (s) { s.box.focus(softly); this.emit('learn', { name }); tell(`${s.label}. ${WAITS[this.kind] ?? 'Choose a source'}`); }
    this.touch();
  }
  // The app's answer to `learn`. `also` says ahead what is done with a source that is
  // used already: true for both, false to move it here. Without it the person is asked.
  bind(name, source, { also } = {}) {
    const was = this.bindings, mine = was.find((b) => b.name === name), others = was.filter((b) => b.source === source && b.name !== name);
    if (mine?.source === source) { this.wait(null); return true; }
    if (others.length && also === undefined) { this._asks = { name, source, others }; this.asks(); return false; }
    this._asks = null; this._waits = null;
    this.bindings = [...was.filter((b) => b !== mine && (also !== false || !others.includes(b))), { ...mine, name, source }];
    this.emit('map', { name, source, was: mine?.source ?? null }); this.moving(); this.told(was); this.hard.delete(name); tell(`${this.labelFor(name)}: ${this.says_(source)}`); return true;
  }
  unbind(name) { const was = this.bindings, b = was.find((x) => x.name === name); if (!b) return; this.bindings = was.filter((x) => x !== b); this.emit('unmap', { name, source: b.source }); this.moving(); this.told(was); tell(`${this.labelFor(name)}: nothing`); }
  get handled() { return this.bindings; }
  moving() { this.emit('input', { value: this.bindings, prop: 'bindings' }); }
  told(was) { if (JSON.stringify(was) !== JSON.stringify(this.bindings)) this.emit('change', { from: { bindings: was }, to: { bindings: this.bindings }, prop: 'bindings' }); }
  asks() { const a = this._asks; this.touch(); if (a) queueMicrotask(() => this.ask.querySelector('button')?.focus()); else this.spots.find((s) => s.name === this.waiting)?.box.focus(); }
  answer(what) { const a = this._asks; if (what === 'off') { const { waiting } = this; this.wait(null); this.unbind(waiting); } else if (a) { this.bind(a.name, a.source, { also: what === 'also' }); this.spots.find((s) => s.name === a.name)?.box.focus(); } }

  // Every control with a name, and the parts a control of ours offers by `data-pro-map`.
  scan() {
    const root = bySelector(this, this.for) ?? (this.getRootNode().host ? this.getRootNode() : document.body), old = new Map(this.spots.map((s) => [s.el, s])), out = [];
    const add = (el, name, label) => { if (name && name !== 'none' && !out.some((s) => s.name === name)) out.push(Object.assign(old.get(el) ?? { el, cut: cutters(el) }, { name, label })); };
    for (const el of root.querySelectorAll('*')) {
      if (within(el, this)) continue;
      const own = el.getAttribute('data-pro-map'), name = own || (el.matches(CONTROLS) && el.getAttribute('name')); if (name) add(el, name, labelOf(el) || name);
      if (own !== 'none' && el.localName.startsWith('pro-') && el.shadowRoot) for (const p of el.shadowRoot.querySelectorAll('[data-pro-map]')) { const host = el.getAttribute('name') || el.id || el.label; if (host) { const whose = el.label || host, what = labelOf(p) || p.dataset.proMap; add(p, `${host}.${p.dataset.proMap}`, what.includes(whose) ? what : `${whose}, ${what}`); } }
    }
    for (const s of this.spots) if (!out.includes(s)) s.box?.remove();
    this.spots = out;
  }
  control(name) { let s = this.spots.find((x) => x.name === name); if (!s?.el.isConnected) { this.scan(); s = this.spots.find((x) => x.name === name); } return s?.el ?? null; }
  labelFor(name) { this.control(name); return this.spots.find((s) => s.name === name)?.label ?? name; }
  showMe(name) {
    const el = this.control(name); if (!el) return; el.scrollIntoView({ block: 'center', inline: 'center' });
    if (this.on) { this.place(); this.spots.find((s) => s.name === name)?.box?.focus(); return; }
    el.animate?.([{ outline: '2px solid var(--pro-automation)', outlineOffset: '2px' }, { outline: '2px solid var(--pro-automation)', outlineOffset: '2px' }], 900);
  }

  draw() {
    const { on, layer } = this, open = layer.matches(':popover-open');
    this.setAttribute('role', 'group'); this.setAttribute('aria-label', this.title_); layer.setAttribute('aria-label', this.title_);
    this.$('.list').hidden = !this.list; if (this.list) this.lines();
    if (!on) { this._waits = null; this._asks = null; if (open) { const had = layer.contains(this.shadowRoot.activeElement); this.stop?.(); this.stop = null; layer.hidePopover(); if (had && this._back?.isConnected) this._back.focus(); } return; }
    this.scan();
    if (!open) { this._back = opener(); layer.showPopover(); this.stop = onFrame(layer, (now) => { if (now - (this._seenAt ?? 0) > 250) { this._seenAt = now; this.look(); } this.place(); }); }
    this.marks(); this.look(); this.place();
    // Who came here by keys goes on by keys.
    if (!open && this._back?.matches?.(':focus-visible')) this.spots.find((s) => !s.box.hidden)?.box.focus();
  }
  // What each box says.
  marks() {
    const boxes = this.$('.boxes'), a = this._asks, w = this.waiting;
    for (const s of this.spots) {
      s.box ??= Object.assign(document.createElement('button'), { className: 'box', innerHTML: '<span class="tag"></span>', hidden: true }); if (!s.box.isConnected) s.key = '';
      const b = this.bindings.find((x) => x.name === s.name), at = w === s.name || Boolean(a?.others.some((o) => o.name === s.name));
      s.box.value = s.name; s.box.classList.toggle('at', at); s.box.toggleAttribute('data-tied', Boolean(b)); s.box.firstChild.textContent = w === s.name && !a ? '…' : a?.name === s.name ? this.says_(a.source) : b ? this.says_(b.source) : '';
      s.box.setAttribute('aria-label', `${s.label}, ${w === s.name ? 'waiting' : b ? this.says_(b.source) : 'nothing'}`);
    }
    // Moved only when the order changed, since moving takes the focus away.
    if (this.spots.some((s, i) => boxes.children[i] !== s.box)) { const f = this.shadowRoot.activeElement; boxes.replaceChildren(...this.spots.map((s) => s.box)); if (f && boxes.contains(f)) f.focus(softly); }
    this.$('.none').hidden = this.spots.length > 0;
    const tied = this.bindings.find((x) => x.name === w); this.ask.hidden = w === null; if (w === null) return;
    this.ask.firstChild.textContent = a ? `${this.says_(a.source)} already moves ${a.others.map((o) => this.labelFor(o.name)).join(' and ')}.` : WAITS[this.kind] ?? 'Choose a source';
    this.ask.lastChild.innerHTML = a ? '<button class="b" value="also">Use it for both</button><button class="b" value="move">Move it here</button>' : tied ? `<button class="b" value="off">Take off ${esc(this.says_(tied.source))}</button>` : '';
  }
  // Now and then: what came or went, and what lies under a sheet or a menu.
  look() {
    const n = this.spots.length, first = this.spots[0]?.el; this.scan(); if (this.spots.length !== n || this.spots[0]?.el !== first || this.spots.some((s) => !s.box)) this.marks();
    for (const s of this.spots) { const r = s.el.getBoundingClientRect(), top = r.width ? s.el.getRootNode().elementFromPoint(clamp(r.x + r.width / 2, 0, innerWidth - 1), clamp(r.y + r.height / 2, 0, innerHeight - 1)) : null; s.under = !s.el.checkVisibility({ visibilityProperty: true }) || Boolean(top) && top !== this && !within(top, s.el) && !within(s.el, top); }
  }
  // Every frame: reads all places first, then moves only the boxes that went.
  place() {
    const seen = new Map([[null, { left: 0, top: 0, right: innerWidth, bottom: innerHeight }]]), rect = (el) => { if (!seen.has(el)) seen.set(el, el.getBoundingClientRect()); return seen.get(el); };
    const least = 24, out = 4;
    const all = this.spots.map((s) => {
      const r = s.el.getBoundingClientRect(); if (!r.width || !r.height || s.under) return null;
      const w = Math.max(r.width + 2 * out, least), h = Math.max(r.height + 2 * out, least), b = { left: r.left - (w - r.width) / 2, top: r.top - (h - r.height) / 2, right: r.right + (w - r.width) / 2, bottom: r.bottom + (h - r.height) / 2 }, c = { ...b };
      for (const el of [null, ...s.cut]) { const k = rect(el); c.left = Math.max(c.left, k.left); c.top = Math.max(c.top, k.top); c.right = Math.min(c.right, k.right); c.bottom = Math.min(c.bottom, k.bottom); }
      s.small = r.width < least || r.height < least; return c.right - c.left < 6 || c.bottom - c.top < 6 ? null : { ...b, w, h, c };
    });
    this.spots.forEach((s, i) => {
      const p = all[i], key = p ? [p.left, p.top, p.w, p.h, p.c.left, p.c.top, p.c.right, p.c.bottom].map(Math.round).join() : 'none'; if (s.key === key) return; s.key = key; s.box.hidden = !p; if (!p) return;
      Object.assign(s, { x: p.left, y: p.top, w: p.w, h: p.h }); const cut = p.c.left > p.left || p.c.top > p.top || p.c.right < p.right || p.c.bottom < p.bottom;
      Object.assign(s.box.style, { translate: `${Math.round(p.left)}px ${Math.round(p.top)}px`, width: `${Math.round(p.w)}px`, height: `${Math.round(p.h)}px`, clipPath: cut ? `inset(${p.c.top > p.top ? `${p.c.top - p.top}px` : '-20px'} ${p.c.right < p.right ? `${p.right - p.c.right}px` : '-20px'} ${p.c.bottom < p.bottom ? `${p.bottom - p.c.bottom}px` : '-20px'} ${p.c.left > p.left ? `${p.c.left - p.left}px` : '-20px'})` : '' });
      s.box.classList.toggle('top', p.top < 12 || p.c.top > p.top);
    });
    const s = this.spots.find((x) => x.name === this.waiting); if (!s || this.ask.hidden) return;
    const { offsetWidth: w, offsetHeight: h } = this.ask, foot = s.y + s.h + 6 + (s.box.classList.contains('top') ? s.box.firstChild.offsetHeight : 0), below = foot + h < innerHeight; this.ask.style.left = `${clamp(s.x + s.w / 2 - w / 2, 4, Math.max(4, innerWidth - w - 4))}px`; this.ask.style.top = `${below ? foot : Math.max(4, s.y - h - 12)}px`;
  }

  lines() {
    const list = this.$('.list'); if (list.contains(this.shadowRoot.activeElement) && this.shadowRoot.querySelector('pro-field[held], pro-field[editing]')) return;
    if (!this.spots.length) this.scan();
    // What had the focus in the list has it in the new one, and where its line went, the same part of the next.
    const a = this.shadowRoot.activeElement, had = a !== list && list.contains(a), kind = had && (a.dataset.k ? `[data-k=${a.dataset.k}]` : `.${a.classList[0]}`), of = had && (a.dataset.k ? a.name : a.value), line = had && [...list.children].indexOf(a.closest('.row'));
    list.innerHTML = this.bindings.length ? `<div class="row head"><span>Control</span><span>Source</span><span>Least</span><span>Most</span></div>${this.bindings.map((b) => {
      const el = this.control(b.name), name = this.labelFor(b.name), field = (k, t) => (isNumber(el) ? `<div class="end"><span aria-hidden="true">${t}</span><pro-field bare name="${esc(b.name)}" data-k="${k}" label="${t} of ${esc(name)}" min="${el.min}" max="${el.max}" step="${el.step}" unit="${esc(el.unit)}" taper="${el.taper}" value="${b[k] ?? el[k]}"></pro-field></div>` : '<span class="no"></span>');
      return `<div class="row"><button class="go${el ? '' : ' gone'}" value="${esc(b.name)}" title="${el ? 'Shows it' : 'It is not on this page'}">${esc(name)}</button><span class="src" title="${esc(this.says_(b.source))}">${esc(this.says_(b.source))}</span>${field('min', 'Least')}${field('max', 'Most')}<button class="x" value="${esc(b.name)}" aria-label="Take ${esc(this.says_(b.source))} off ${esc(name)}">${icon('close')}</button></div>`;
    }).join('')}` : '<p class="empty">Nothing is tied yet.</p>';
    if (had) { const rows = [...list.querySelectorAll('.row:not(.head)')], row = rows.find((r) => r.querySelector('.x').value === of) ?? rows[Math.min(line - 1, rows.length - 1)]; (row?.querySelector(kind) ?? row?.querySelector('.go') ?? list).focus(); }
  }

  // From the hardware, 0 to 1, through the control's own curve and between its least
  // and most. The control tells `input` and no `change`, since a knob turned by hand
  // on a desk is not undone here. With `takeover` nothing moves until the hardware
  // has come by the present value; till then a mark shows where it stands.
  setByPosition(name, p, { takeover = false } = {}) {
    const el = this.control(name); if (!el || el.disabled) return false;
    const h = this.hard.get(name) ?? {}; this.hard.set(name, h);
    if (!isNumber(el)) { if (p >= 0.5 && !(h.q >= 0.5)) el.click(); h.q = p; return true; }
    const b = this.bindings.find((x) => x.name === name), lo = toPosition(b?.min ?? el.min, el), hi = toPosition(b?.max ?? el.max, el), q = lo + clamp(p, 0, 1) * (hi - lo), now = el.position;
    h.got = !el.held && (!takeover || (h.got && h.value === el.value) || Math.abs(q - now) < 0.01 || (h.q !== undefined && (h.q - now) * (q - now) <= 0)); h.q = q;
    if (h.got) { const v = el.clean(fromPosition(q, el)); if (v !== el.value) el.restore(v); h.value = el.value; }
    h.el = el; h.when = performance.now(); this.ghosts(); return h.got;
  }
  ghosts() {
    const g = this.$('.ghosts'), all = [...this.hard.values()].filter((h) => h.el && !h.got && performance.now() - h.when < 2000);
    if (!all.length) { this.haunts?.(); this.haunts = null; if (g.matches(':popover-open')) g.hidePopover(); return; }
    setHtml(g, all.map((h) => {
      const r = (h.el.shadowRoot.querySelector('.dial, .slot, .track, .box') ?? h.el).getBoundingClientRect(), css = (l, t, w, x, more = '') => `<i class="ghost" data-css="left:${l}px;top:${t}px;width:${w}px;height:${x}px;${more}"></i>`;
      if (h.el.localName === 'pro-knob') { const R = r.width / 2; return css(r.x + R - 1, r.y - 2, 2, 8, `transform-origin:1px ${R + 2}px;rotate:${280 * (h.q - 0.5)}deg`); }
      return h.el.localName === 'pro-fader' ? css(r.x + r.width / 2 - 14, r.y + r.height * (1 - h.q) - 1, 28, 2) : css(r.x + r.width * h.q - 1, r.y - 2, 2, r.height + 4);
    }).join(''));
    if (!g.matches(':popover-open')) g.showPopover(); this.haunts ??= onFrame(g, () => this.ghosts());
  }
}
ProMap.define('pro-map');
