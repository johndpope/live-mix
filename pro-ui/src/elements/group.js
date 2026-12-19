// Controls that belong together: a row of them, one frame around them, or one of
// them on at a time. In a menu it is a heading with its lines.
import { ProElement, sheet } from '../core/element.js';
import { roving } from '../core/roving.js';
import { icon } from '../core/icons.js';
import { sideways, sideCss } from '../core/scroll.js';
import { sized } from '../core/sized.js';
import { idle, hearIdle } from './helpers.js';
import { setText } from './lines.js';
import './press.js';

// Whether a child can be turned on and off at all.
const turns = (el) => el.toggle || el.localName === 'pro-swatch' || el.localName === 'pro-switch';
const SMALL = 'pro-chip, pro-swatch'; // Many small ones are one stop for Tab.

export class ProGroup extends ProElement {
  static says = 'Controls that belong together.';
  // `scrolls` keeps it one line whatever its room, and `list` ends that with a menu of all.
  static props = { label: '', showLabel: false, joined: false, one: false, needsOne: false, fill: false, wrap: false, down: false, scrolls: false, list: false };
  static css = [sideCss, sheet(`
    :host { display: inline-flex; flex-direction: row; align-items: center; gap: var(--pro-space); min-width: 0; max-width: 100%; vertical-align: top; }
    :host([down]) { flex-direction: column; align-items: stretch; gap: var(--pro-gap); } :host(:is([fill], [wrap])) { display: flex; }
    .name { flex: none; } :host([wrap]) { align-items: start; } :host([wrap]) .name { min-height: var(--pro-row); align-content: center; }
    .in { flex: 1 1 auto; display: flex; align-items: center; gap: var(--pro-gap); min-width: 0; } :host([down]) .in { flex-direction: column; align-items: stretch; } :host([wrap]) .in { flex-wrap: wrap; }
    :host([fill]) .in { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); } :host([fill][down]) .in { grid-auto-flow: row; }
    :host([joined]) { --r: var(--pro-radius); } :host([joined]) .in { gap: 0; align-items: stretch; }
    :host([joined]) ::slotted(*) { position: relative; --pro-corners: 0; --pro-ring-offset: -2px; --pro-ring-on: var(--pro-on-accent); }
    /* On a filled one the ring stands inside of the fill, where nothing beside it has its colour. */ :host([joined]) ::slotted(:is([on], [kind=first])) { --pro-ring-offset: -4px; }
    :host([joined]:not([down])) ::slotted(:not(:first-child)) { --pro-joint: 0 50% / 1px calc(100% - 2px); } :host([joined][down]) ::slotted(:not(:first-child)) { --pro-joint: 50% 0 / calc(100% - 2px) 1px; }
    :host([joined]) ::slotted(:is(:hover, :focus-within, [on])) { z-index: 1; } :host([joined]) ::slotted(:focus-within) { z-index: 2; }
    :host([joined]:not([down])) ::slotted(:not(:first-child)) { margin-left: -1px; } :host([joined][down]) ::slotted(:not(:first-child)) { margin-top: -1px; }
    :host([joined]:not([down])) ::slotted(:first-child) { --pro-corners: var(--r) 0 0 var(--r); } :host([joined]:not([down])) ::slotted(:last-child) { --pro-corners: 0 var(--r) var(--r) 0; }
    :host([joined][down]) ::slotted(:first-child) { --pro-corners: var(--r) var(--r) 0 0; } :host([joined][down]) ::slotted(:last-child) { --pro-corners: 0 0 var(--r) var(--r); }
    :host([joined]) ::slotted(:only-child) { --pro-corners: var(--r) !important; }
    .head { display: none; } :host([lines]) { display: block; } :host([lines]) .name { display: none; } :host([lines]) .in { display: block; }
    :host([lines]) .head { position: sticky; top: calc(var(--pro-gap) * -1); z-index: 1; display: flex; align-items: center; gap: var(--pro-gap); min-height: var(--pro-small); padding: 4u 8u 2u var(--words, 8u); font-size: var(--pro-label-size); color: var(--pro-muted); background: var(--pro-raised); } .head span { flex: 1; }
    :host([lines]) ::slotted(hr) { border: 0; border-top: 1px solid var(--rule, var(--pro-line)); margin: var(--pro-gap); } :host([lines]) ::slotted(hr[data-none]) { display: none; }
    :host([lines]) ::slotted([row]) { display: flex; align-items: center; gap: var(--pro-gap); min-height: max(var(--pro-row), var(--pro-least)); padding: 2u 8u; }
    :host([scrolls]) { display: flex; gap: 2u; } :host([scrolls]) .in { flex: 0 1 auto; } :host([scrolls]) ::slotted(*) { flex: none; } :host([scrolls]) .name { margin-right: 6u; } .all { flex: none; }
  `)];
  get parts() { return [...this.children].filter((c) => !c.hidden && !c.slot); }
  // Where the arrows and Tab stop: what is off is among them where it says why.
  get stops() { return this.parts.filter((c) => !c.disabled || c.why || c.hasAttribute('aria-describedby')); }
  get value() { return this.chosen?.value ?? ''; }
  get chosen() { return this.one ? this.parts.find((c) => turns(c) && c.on) : undefined; }
  build() {
    this.shadowRoot.innerHTML = '<div class="head"><span></span><slot name="aside"></slot></div><span class="name label"></span><div class="in"><slot></slot></div>';
    this.walk = roving(this, { items: () => (this.walks ? this.stops : []), across: true, type: false, list: this.$('.in'), go: (el) => this.ends?.seen(el) });
    this.$('.in slot').addEventListener('slotchange', () => this.draw()); hearIdle(this, () => this._idle);
    this.during(() => { const eye = new MutationObserver(() => this.touch()); eye.observe(this, { subtree: true, attributes: true, attributeFilter: ['disabled', 'why'] }); return () => eye.disconnect(); });
    // Of these one is on at the most. The group turns them, and tells it once.
    this.addEventListener('beforechange', (e) => {
      const el = this.one && this.parts.find((c) => c === e.target);
      if (!el || !turns(el)) return;
      e.preventDefault(); e.stopPropagation();
      if (!e.detail.to && this.needsOne) return;
      this.pick(e.detail.to ? el : null);
    });
  }
  pick(el) {
    const from = this.value;
    this.turn(el);
    this.emit('input', { value: this.value }); this.emit('change', { from, to: this.value });
  }
  turn(el) { for (const c of this.parts) if (turns(c)) c.on = c === el; this.draw(); }
  restore(v) { this.turn(this.parts.find((c) => turns(c) && c.value === v && v !== '')); this.emit('input', { value: this.value }); }
  // One line that scrolls. What is on comes in view when it changes, and a button at the end lists all.
  along() {
    const bar = this.$('.in');
    if (!this.ends) {
      bar.classList.add('side'); this.ends = sideways(bar, () => this.parts);
      const menu = this.menu = document.createElement('pro-menu'); menu.className = 'all'; menu.innerHTML = `<button slot="open" class="go">${icon('down')}</button>`; this.ends.on.after(menu);
      menu.addEventListener('open', (e) => { e.stopPropagation(); this.lists(); });
      menu.addEventListener('pick', (e) => { e.stopPropagation(); const el = this.parts[e.detail.value]; this.ends.seen(el); (el.shadowRoot?.querySelector('button') ?? el).click(); });
    }
    this._wide?.(); this._wide = sized([this, ...this.parts], () => { this.fit(); this.ends.seen(this.chosen); });
    this.menu.label = this.label; this.menu.firstElementChild.setAttribute('aria-label', `All of ${this.label}`);
    this.fit(); this.ends.seen(this.chosen);
  }
  fit() { this.menu.hidden = true; this.menu.hidden = !this.ends.fit() || !this.list; this.ends.edges(); }
  lists() {
    for (const el of this.menu.querySelectorAll('pro-item')) el.remove();
    this.parts.forEach((el, i) => { const is = turns(el), it = Object.assign(document.createElement('pro-item'), { value: String(i), textContent: el.label || el.words || el.textContent.trim(), icon: el.icon ?? '', disabled: Boolean(el.disabled), why: el.why ?? '', on: Boolean(is && el.on), type: is ? (this.one ? 'radio' : 'check') : '' }); this.menu.append(it); });
  }
  get walks() { const { parts } = this; return !this.hasAttribute('lines') && parts.length > 0 && (this.one ? parts.every(turns) : parts.every((c) => c.matches(SMALL))); }
  draw() {
    this.toggleAttribute('lines', Boolean(this.closest('pro-menu')) && !this.closest('[row], [slot=head]'));
    const name = this.$('.name'); setText(name, this.label); name.hidden = !this.showLabel || !this.label; name.classList.toggle('off', this._idle = idle(this)); setText(this.$('.head span'), this.label);
    this.setAttribute('role', 'group'); if (this.label) this.setAttribute('aria-label', this.label);
    if (this.scrolls) this.along();
    if (!this.walks) return;
    const { stops } = this, at = stops.indexOf(this.chosen); for (const c of this.parts) if (!stops.includes(c)) c.tabIndex = -1;
    if (at >= 0 && !this.matches(':focus-within')) this.walk.at = at; else this.walk.sync();
  }
}
ProGroup.define('pro-group');
