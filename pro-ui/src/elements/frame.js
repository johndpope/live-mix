// What holds the controls: panels, their rows, and pages inside a pane.
import { ProElement, sheet, named, wordsOf, describe } from '../core/element.js';
import { drag } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { clamp } from '../core/value.js';
import { deepActive } from '../core/float.js';
import { calm } from '../core/clock.js';
import { down } from '../core/tint.js';
import { byId, inside } from '../core/tree.js';
import { keepsScroll } from '../core/scroll.js';
import { sized } from '../core/sized.js';
import { refocus, softly } from '../core/press.js';
import { kept, units, stops, cuts, orText, turn, shows, lampHtml, lampCss, offCss, offHtml, quiet, countCss, idle, hearIdle, leads, goes } from './helpers.js';
import { stateWord } from './state.js';
export * from './drawer.js';
export * from './split.js';
export * from './tabs.js';
export * from './list.js';
export * from './progress.js';

const EDGE = 12, DOCK = 24;
// Where some of the panels under each other fold, one that does not keeps the room of their arrow:
// so all headings begin on one line.
const line = (box) => {
  const all = [...box.children].filter((c) => c.localName === 'pro-panel'), under = (c) => !c.floating && !c.sideways;
  for (const p of all) p.toggleAttribute('data-lined', p.fixed && under(p) && all.some((c) => !c.fixed && under(c) && c.slot === p.slot));
};

export class ProPanel extends ProElement {
  static says = 'A group of controls that belong together, folded away under its heading when it is not needed.';
  static help = { mouse: [['Click the heading', 'Folds it', (el) => !el.fixed], ['⌥ click', 'Folds all beside it', (el) => !el.fixed], ['Click the power sign', 'Off, and on again', (el) => el.switch], ['Drag the heading', 'Moves it', (el) => el.floating], ['← → ↑ ↓', 'Moves it', (el) => el.floating], ['Esc', 'Puts it away', (el) => el.floating]], finger: [['Tap the heading', 'Folds it', (el) => !el.fixed], ['Tap the power sign', 'Off, and on again', (el) => el.switch], ['Drag the heading', 'Moves it', (el) => el.floating]] };
  static props = {
    heading: '', open: true, fixed: false, note: '', summary: '', keep: '', icon: '', count: null, state: '', changed: false, light: false, headingLevel: 3, switch: false, on: true, sideways: false,
    busy: false, failed: '', empty: '', floating: false, x: 24, y: 24, w: 280, h: 320,
  };
  // The note has 56 to stand in, or it is not there: two letters of it say nothing.
  static css = sheet(`
    :host { display: block; background: var(--pro-panel); border-bottom: 1px solid var(--pro-line); }
    header { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 2u; height: var(--pro-head); padding: 0 8u 0 4u; background: inherit; border-radius: inherit; }
    .h { display: flex; flex: 1; min-width: 0; margin: 0; font: inherit; } .fold { flex: 1; min-width: 0; display: flex; align-items: center; gap: 2u; height: var(--pro-row); text-align: left; font-weight: 600; border-radius: var(--pro-radius); } .fold .icon { flex: none; } .turn .icon { transition: transform var(--pro-quick); } :host([data-open]) .turn .icon { transform: rotate(90deg); }
    .words { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .pic { display: block; width: auto; height: auto; color: var(--pro-muted); margin-inline-start: 4u; } ${countCss} .count { margin-left: 6u; } pro-state { margin-left: 6u; flex: none; }
    :host([fixed]:not([data-lined])) .turn { display: none; } :host([fixed]:not([data-lined])) .fold { padding-left: 6u; } :host([data-lined]) .turn { visibility: hidden; }
    .notes { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; height: 1.5em; line-height: 1.5; overflow: hidden; font-weight: 400; font-size: var(--pro-label-size); color: var(--pro-muted); } .notes::before { content: ""; height: 100%; } .note { flex: 1 1 56u; max-width: max-content; padding-left: 6u; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dot { flex: none; display: grid; place-items: center; width: var(--pro-grip); height: var(--pro-row); color: var(--pro-accent); border-radius: var(--pro-radius); } .dot .icon { width: 12u; height: 12u; } @hover { .dot:hover { background: var(--pro-raised); } } .dot:active { ${down} } ${lampCss}
    /* The power sign follows the name it is of, and is not across the panel from it. All of the head still folds. */ :host([switch]:not([sideways])) .h { flex: 0 1 auto; } :host([switch]:not([sideways], [floating])) .fold { position: static; } :host([switch]:not([sideways], [floating])) .fold::after { content: ""; position: absolute; inset: 0; } :host([switch]) :is(.dot, .lamp, slot[name]) { position: relative; } :host([switch]:not([sideways])) .lamp { margin-inline: 4u auto; }
    /* A row is never pressed together where there is less room than they all need: it scrolls. */ .in { display: grid; grid-auto-rows: minmax(max-content, auto); gap: var(--pro-gap); padding: 2u 10u 10u; } :host([data-off]) .in { ${quiet} } :host([data-off]) .fold { color: var(--pro-muted); } ${offCss} .fold .no { margin-inline-start: -2u; } :host([sideways]:not([data-open])) .no { flex: none; flex-wrap: nowrap; } .narrow { --pro-row-columns: minmax(0, 1fr); --pro-row-top: 0px; }
    .instead { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--pro-space); min-height: calc(var(--pro-row) * 2); padding: 4u 12u 10u; color: var(--pro-muted); text-align: center; } .instead.failed { color: var(--pro-text); }
    :host([light]) { border: 0; background: none; } :host([light]) header { height: var(--pro-row); padding: 0; position: relative; } :host([light]) .fold { font-weight: 400; font-size: var(--pro-label-size); color: var(--pro-muted); } :host([light]) .in { padding: 0 0 8u; } :host([light][fixed]) .fold { padding-left: 0; }
    :host([sideways]) { overflow: hidden; } :host([sideways]:not([data-open])) { width: var(--pro-head) !important; min-width: 0; height: 100%; border-right: 1px solid var(--pro-line); } :host([sideways]:not([data-open])) header { flex-direction: column; width: var(--pro-head); height: auto; padding: 4u 0; } :host([sideways]:not([data-open])) .h, :host([sideways]:not([data-open])) .fold { flex-direction: column; writing-mode: vertical-rl; height: auto; width: 100%; } :host([sideways]:not([data-open])) .fold { flex-direction: row; padding: 0 0 8u; } :host([sideways]:not([data-open])) :is(.notes, slot[name=tools], slot[name=actions], .dot) { display: none; } :host([sideways][data-open]) .turn .icon { transform: rotate(180deg); }
    :host([floating]) { position: fixed; inset: auto; margin: 0; padding: 0; border: 1px solid var(--pro-edge); border-radius: 5u; color: var(--pro-text); box-shadow: var(--pro-shadow); overflow: hidden; } :host([floating]:popover-open) { display: flex; flex-direction: column; } :host([floating]) header { flex: none; border-radius: 4u 4u 0 0; cursor: grab; touch-action: none; border-bottom: 1px solid var(--pro-line); } :host([floating]) .fold { cursor: inherit; } :host([floating][held]) header { cursor: grabbing; } :host([floating]) .in { flex: 1; min-height: 0; overflow: auto; padding-top: 8u; align-content: start; }
    .corner { display: none; position: absolute; right: 0; bottom: 0; width: 14u; height: 14u; cursor: nwse-resize; touch-action: none; } :host([floating][data-open]) .corner { display: block; } .corner::before { content: ""; position: absolute; right: 3u; bottom: 3u; width: 6u; height: 6u; border: solid var(--pro-edge); border-width: 0 1.5px 1.5px 0; } .corner::after { content: ""; position: absolute; inset: calc(14u - var(--pro-grip)) 0 0 calc(14u - var(--pro-grip)); }
  `);
  build() {
    this.shadowRoot.innerHTML = `<header role="none"><div class="h" role="heading"><button class="fold"><span class="turn">${icon('chevron')}</span><span class="words"></span><span class="pic"></span><span class="count"></span>${offHtml(stateWord('off'))}<pro-state></pro-state><span class="notes"><span class="note"></span></span></button></div>${lampHtml}<button class="dot" data-part="reset" hidden>${icon('reset')}</button><slot name="tools"></slot><slot name="actions"></slot></header><div class="in"><slot></slot></div><div class="instead" hidden><pro-state></pro-state><span class="t"></span><slot name="action"></slot></div><div class="corner"></div>`;
    const was = kept.get(this.keep && `panel:${this.keep}`); if (was !== null) this._p.open = was;
    this.$('.fold').addEventListener('click', (e) => this.press(e.altKey));
    this.$('.dot').addEventListener('click', () => this.emit('reset'));
    this.$('.lamp').addEventListener('click', () => turn(this, 'on'));
    // Under this width the label of every row stands over its control, alike in all of them.
    sized(this, () => { const body = this.$('.in'); if (body.clientWidth) body.classList.toggle('narrow', body.clientWidth < units(this, 240)); });
    this._cut = cuts(this, () => [[this.$('.words'), this.heading]]);
    this.floats();
    this.during(() => { const box = this.parentNode; return () => line(box); });
  }
  press(all) {
    if (this.fixed) return;
    const to = !this.open;
    for (const p of all && this.parentElement ? [...this.parentElement.children].filter((c) => c.localName === 'pro-panel' && !c.fixed) : [this]) if (p.open !== to) { p.open = to; kept.set(p.keep && `panel:${p.keep}`, to); p.emit('fold', { open: to, value: p.id }); }
  }

  // A small window over the work: it stays inside the large one, takes hold of its
  // edges, and says so when it is let go of at a side.
  get place() { const { x, y, w, h } = this; return { x, y, w, h }; }
  set place(v) { Object.assign(this, v); }
  get handled() { return this.place; }
  floats() {
    let from, pressed = false; const head = this.$('header'), sign = (n) => n === this.$('.dot') || n === this.$('.lamp');
    const moved = () => this.tells({ place: from }), moves = () => this.emit('input', { value: this.place, prop: 'place' }), back = (g) => { if (g.moved) this.restore({ place: from }); };
    const only = (g) => this.floating && !g.path.some((n) => sign(n) || n.localName?.startsWith('pro-') && n !== this && n.localName !== 'pro-state');
    // What is held by a drag is clicked itself, and not the heading that lies in it under the mouse.
    head.addEventListener('click', (e) => { if (pressed && e.composedPath()[0] === head) this.press(e.altKey); pressed = false; });
    drag(head, {
      for: this, cancel: back, click: (g) => { pressed = g.path.includes(this.$('.fold')); },
      start: (g) => { from = this.place; pressed = false; return only(g); },
      move: (g) => {
        let x = from.x + g.dx, y = from.y + g.dy; const right = innerWidth - this.offsetWidth, low = innerHeight - this.offsetHeight, near = (v, to) => !g.free && Math.abs(v - to) < EDGE;
        if (near(x, 0)) x = 0; else if (near(x, right)) x = right;
        if (near(y, 0)) y = 0; else if (near(y, low)) y = low;
        this.stand(x, y); moves();
      },
      end: (g) => { const side = g.x < DOCK ? 'left' : g.x > innerWidth - DOCK ? 'right' : g.y > innerHeight - DOCK ? 'bottom' : ''; moved(); if (side) this.emit('dock', { side }); },
    });
    drag(this.$('.corner'), {
      for: this, cancel: back, start: () => { from = this.place; }, end: moved,
      move: (g) => { this.w = clamp(from.w + g.dx, 160, innerWidth - this.x); this.h = clamp(from.h + g.dy, 80, innerHeight - this.y); moves(); },
    });
    this.hear(window, 'resize', () => this.floating && this.touch());
    // Put away by Escape it gives the focus back to where that came from.
    this.addEventListener('focusin', ({ relatedTarget: n }) => { if (n && !this.contains(n)) this._by = n; });
    this.addEventListener('keydown', (e) => {
      if (!this.floating || e.defaultPrevented || e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const by = this._by; this.hidden = true; if (by?.isConnected) refocus(by); this.emit('closed', { how: 'escape', value: null }, { bubbles: false }); return; }
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!by || e.composedPath()[0] !== this.$('.fold')) return;
      e.preventDefault(); e.stopPropagation(); const k = e.shiftKey ? 1 : 10;
      this.run(this.place, (first) => { from = first; moved(); }); this.stand(this.x + by[0] * k, this.y + by[1] * k); moves();
    });
  }
  stand(x, y) { this.x = Math.round(clamp(x, 0, Math.max(0, innerWidth - this.offsetWidth))); this.y = Math.round(clamp(y, 0, Math.max(0, innerHeight - this.offsetHeight))); }
  draw() {
    const $ = (s) => this.$(s), show = (s, is) => { $(s).hidden = !is; };
    this._cut(); $('.h').setAttribute('aria-level', this.headingLevel);
    const note = !this.open && this.summary ? this.summary : this.note; $('.note').textContent = note; show('.note', note);
    $('.pic').innerHTML = icon(this.icon); show('.pic', this.icon); $('.count').textContent = this.count ?? ''; show('.count', this.count !== null);
    if (this.state) $('header pro-state').is = this.state; show('header pro-state', this.state);
    goes($('.dot'), !this.changed, this); $('.dot').setAttribute('aria-label', `Put ${this.heading} back`);
    show('.lamp', this.switch); $('.lamp').setAttribute('aria-checked', this.on); $('.lamp').setAttribute('aria-label', `${this.heading} on`);
    this.toggleAttribute('data-open', this.open); if (this.parentNode) line(this.parentNode);
    const instead = this.busy ? ['busy', wordsOf(this.busy, stateWord('busy'))] : this.failed ? ['failed', this.failed] : this.empty ? ['', this.empty] : null;
    $('.in').hidden = !this.open || Boolean(instead); const off = this.switch && !this.on; this.toggleAttribute('data-off', off); show('.no', off);
    show('.instead', this.open && instead); if (instead) { $('.instead').className = `instead ${instead[0]}`; if (instead[0]) $('.instead pro-state').is = instead[0]; show('.instead pro-state', instead[0]); $('.t').textContent = instead[1]; }
    $('.fold').setAttribute('aria-expanded', this.open); if (this.fixed) $('.fold').removeAttribute('aria-expanded'); $('.fold').tabIndex = this.fixed && !this.floating ? -1 : 0;
    if (this.floating) {
      this.popover = 'manual'; if (this.isConnected && !this.hidden && !this.matches(':popover-open')) this.showPopover();
      Object.assign(this.style, { width: `${Math.min(this.w, innerWidth)}px`, height: this.open ? `${Math.min(this.h, innerHeight)}px` : 'auto' });
      this.style.left = `${clamp(this.x, 0, Math.max(0, innerWidth - this.offsetWidth))}px`; this.style.top = `${clamp(this.y, 0, Math.max(0, innerHeight - this.offsetHeight))}px`;
    } else if (this.popover) { this.removeAttribute('popover'); for (const k of ['width', 'height', 'left', 'top']) this.style[k] = ''; }
  }
}

// One label for several short controls on one line, or for a value to be read. `note` is
// a word or two beside them, `hint` a sentence under them that is read out with the label. An app's own
// `<label for>` in the slot `label` names its control to a screen reader, and the row is no group then.
export class ProRow extends ProElement {
  static says = 'A label and what it is about.';
  static help = { mouse: [['Click the label', 'Goes to its control'], ['Click the arrow', 'Puts it back', (el) => shows(el, '.dot')]], finger: [['Tap the arrow', 'Puts it back', (el) => shows(el, '.dot')]] };
  static props = { label: '', hint: '', note: '', for: '', top: false, changed: false, value: '', stack: false };
  static css = sheet(`
    :host { display: grid; grid-template-columns: var(--pro-row-columns, var(--pro-label) minmax(0, 1fr)); column-gap: var(--pro-space); align-items: center; min-height: var(--pro-row); /* A number in it is as wide as those of the other rows. */ --in-row: 72u; } :host([stack]) { grid-template-columns: minmax(0, 1fr); } :host([top]) { align-items: start; } /* Over its control a label is as high as its words. */ :host([top]:not([stack])) .name { min-height: var(--pro-row-top, var(--pro-row)); }
    .name { display: flex; align-items: center; gap: 2u; min-width: 0; } .in { display: flex; flex-wrap: wrap; align-items: center; gap: var(--pro-gap); min-width: 0; } ::slotted(*) { flex: 1; min-width: 0; } ::slotted(:is(pro-button, pro-badge, pro-state, pro-switch)) { flex: none; max-width: 100%; } ::slotted([slot=label]) { flex: 0 1 auto; font-size: var(--pro-label-size); line-height: var(--pro-leading); color: var(--pro-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .out::slotted([slot=label]) { color: var(--pro-off); }
    .value { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; -webkit-user-select: text; user-select: text; } .note { color: var(--pro-muted); font-size: var(--pro-label-size); } .note.off { color: var(--pro-off); } .hint { grid-column: -2 / -1; font-size: var(--pro-text-size); line-height: 1.4; color: var(--pro-muted); padding-bottom: 6u; }
    .dot { position: relative; flex: none; display: grid; place-items: center; width: 16u; height: 16u; margin-left: auto; color: var(--pro-accent); border-radius: var(--pro-radius); } .dot .icon { width: 12u; height: 12u; } .dot::after { inset: calc((16u - var(--pro-grip)) / 2); } @hover { .dot:hover { background: var(--pro-raised); } } .dot:active { ${down} }
  `);
  build() {
    this.shadowRoot.innerHTML = `<div class="name"><span class="label"></span><slot name="label"></slot><button class="dot" data-part="reset" hidden>${icon('reset')}</button></div><div class="in"><slot></slot><span class="value"></span><span class="note"></span></div><div class="hint" hidden></div>`;
    const own = this.$('slot[name=label]'), goes = () => { const [one, more] = this.$('.in slot').assignedElements(), to = this.own?.control ? null : this.for ? byId(this, this.for) : more ? null : one; if (to) (to.tabIndex >= 0 || to.shadowRoot?.delegatesFocus ? to : stops(to)[0])?.focus(); };
    this.$('.label').addEventListener('click', goes); own.addEventListener('click', goes); own.addEventListener('slotchange', () => this.touch());
    this.$('.dot').addEventListener('click', () => this.emit('reset'));
    this._cut = cuts(this, () => [this.own ? [this.own, this.own.textContent, true] : [this.$('.label'), this.label, true], [this.$('.value'), this.value]]); hearIdle(this, () => this._idle);
  }
  // Its control has the focus, and not the arrow that stands before it.
  focus(how) { this.drawn(); if (!leads(this, this.$('.in'), how)) super.focus(how); }
  // What the app wrote as the label itself.
  get own() { return this.$('slot[name=label]').assignedElements()[0]; }
  draw() {
    this._cut(); const own = this.own, said = own?.textContent.trim(), name = named(this) || (this.hint && said); this.$('.label').hidden = Boolean(own);
    if (name || !own) { this.setAttribute('role', 'group'); this.setAttribute('aria-label', name); } else for (const k of ['role', 'aria-label']) this.removeAttribute(k);
    for (const k of ['value', 'note', 'hint']) { if (k !== 'value') this.$(`.${k}`).textContent = this[k]; this.$(`.${k}`).hidden = !this[k]; }
    // What it is to be read by itself is as true when the rest is off.
    this._idle = idle(this); const off = this._idle && !this.value; for (const k of ['label', 'note']) this.$(`.${k}`).classList.toggle('off', off); this.$('slot[name=label]').classList.toggle('out', off);
    describe(this, this.hint); goes(this.$('.dot'), !this.changed || off, this); this.$('.dot').setAttribute('aria-label', `Reset ${this.label || said || ''}`);
  }
}

// Into a detail and back, in one pane: `<section page="main" heading="Settings">`.
export class ProPages extends ProElement {
  static says = 'Goes into a detail and back, in the same place.';
  static help = { mouse: [['←', 'Back'], ['Esc', 'Back']], finger: [['Swipe from the left edge', 'Back']] };
  static props = { value: '' };
  static css = sheet(`
    :host { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; background: var(--pro-panel); } /* A long heading is cut before the way back and the tools, and the name of the page before gives its room first. */ header { position: relative; flex: none; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(max-content, 1fr); align-items: center; gap: 4u; height: var(--pro-first); padding: 0 4u; border-bottom: 1px solid var(--pro-line); }
    :host([data-deep]) header { grid-template-columns: minmax(max(var(--pro-row), var(--pro-least)), 1fr) minmax(0, auto) minmax(max-content, 1fr); } .back { justify-self: start; min-width: max(var(--pro-row), var(--pro-least)); max-width: 100%; display: flex; flex-wrap: wrap; align-content: flex-start; column-gap: 2u; height: var(--pro-row); line-height: var(--pro-row); padding: 0 8u 0 2u; border-radius: var(--pro-radius); overflow: hidden; color: var(--pro-muted); } .back span { flex: 1 1 40u; max-width: max-content; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .back .icon { flex: none; height: var(--pro-row); } @hover { .back:hover { color: var(--pro-text); background: var(--pro-raised); } } .back:active { ${down} }
    .h { grid-column: 2; margin: 0; font: inherit; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .in { flex: 1; min-height: 0; overflow: auto; touch-action: pan-y; } .in ::slotted(:not([data-now])) { display: none !important; } slot[name=tools] { display: flex; justify-content: flex-end; gap: 2u; grid-column: 3; }
  `);
  get pages() { return [...this.children].filter((c) => c.hasAttribute('page')); }
  // What stands in the page has the focus, and not what stands in its head.
  focus(how) { this.drawn(); if (!leads(this, this.$('.in'), how)) super.focus(how); }
  build() {
    this.shadowRoot.innerHTML = `<header role="none"><button class="back">${icon('left')}<span></span></button><h3 class="h"></h3><slot name="tools"></slot></header><div class="in"><slot></slot></div>`;
    this.way = []; this.places = new Map(); keepsScroll(this.$('.in'));
    this.$('.back').addEventListener('click', () => this.back()); this.$('slot:not([name])').addEventListener('slotchange', () => this.touch());
    this.addEventListener('click', (e) => { const by = e.composedPath().find((n) => n.dataset?.proPage); if (by) this.go(by.dataset.proPage); });
    this.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && this.way.length) { e.preventDefault(); e.stopPropagation(); this.back(); } });
    const box = this.$('.in'); let far = 0;
    drag(box, { swipe: 'y', start: (g) => { far = 0; return g.touch && this.way.length > 0 && g.x0 - box.getBoundingClientRect().left < 28; }, move: (g) => { far = Math.max(0, g.dx); box.style.translate = `${far}px`; }, end: () => { box.style.translate = ''; if (far > box.offsetWidth / 4) this.back(); }, cancel: () => { box.style.translate = ''; } });
  }
  go(name) { if (name === this.now || !this.pages.some((p) => p.getAttribute('page') === name)) return; this.way.push(this.now); this.turn(name, 1); }
  back() { if (this.way.length) this.turn(this.way.pop(), -1); }
  // Each page keeps how far it was scrolled and what had the focus.
  turn(name, way) {
    const box = this.$('.in'), had = inside(deepActive(), this);
    this.places.set(this.now, { top: box.scrollTop, focus: had ? deepActive() : null });
    this.value = name; this.draw();
    const to = way < 0 ? this.places.get(name) : null; box.scrollTop = to?.top ?? 0;
    if (to?.focus?.isConnected) to.focus.focus(softly); else if (had) (way > 0 ? this.$('.back') : stops(box)[0])?.focus(softly);
    if (!calm()) box.animate([{ transform: `translateX(${way * 24}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 120);
    this.emit('choose', { value: name });
  }
  draw() {
    const { pages } = this, now = pages.find((p) => p.getAttribute('page') === this.value) ?? pages[0], named = (v) => pages.find((p) => p.getAttribute('page') === v)?.getAttribute('heading') ?? v;
    if (!now) return;
    // A page the app goes back to by itself is no step to go back from.
    this.now = now.getAttribute('page'); const back = this.way.indexOf(this.now); if (back >= 0) this.way.length = back; this.toggleAttribute('data-deep', this.way.length > 0); for (const p of pages) p.toggleAttribute('data-now', p === now);
    this.$('.h').textContent = named(this.now); this.$('.back').hidden = !this.way.length; if (this.way.length) { this.$('.back span').textContent = named(this.way.at(-1)); this.$('.back').setAttribute('aria-label', `Back to ${named(this.way.at(-1))}`); }
  }
}

orText('count', ProPanel);
ProPanel.define('pro-panel'); ProRow.define('pro-row'); ProPages.define('pro-pages');
