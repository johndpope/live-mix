// What every element shares: attributes that are also properties, a shadow
// root so no app's CSS and no other kit's class names reach inside, and the
// two events a form field has anyway, `input` while it moves and `change` once.
import { clamp, snapTo, part, offset, toPosition, fromPosition, say, write, read, decimals } from './value.js';
import { valueKeys, wheel, whole, letGo, FINE } from './gesture.js';
import { shared } from './shared.js';
import './press.js';
import { taken, settle, putBack } from './children.js';
import { SAID, isSaid } from './aria.js';
import { down } from './tint.js';
import { deepActive, flat, inside } from './tree.js';

// A server that renders React imports this file too, and has no page: there the
// elements are only names, and the markup it sends comes alive in the browser.
const browser = typeof HTMLElement !== 'undefined';
// The short hands in every stylesheet here: `8u` is eight of the unit that grows
// under a finger, what stands in `@hover` is for a pointer that can hover, so that
// nothing stays lit where a finger has been, and the accent of what has the focus is
// `--pro-focus` where an app sets one. `[disabled]` is also what stands in a form that is off,
// and of an element itself what the page says is off by `aria-disabled`, where it hears that.
// What is written in `--pro-figures`, as a number is, has figures of one width, so that it stands
// still while it changes.
// The space and the edge of an element itself, and of what an app puts in it, are marked
// important: a page that resets every margin (`* { padding: 0 }`) is otherwise the stronger.
const ofPage = (names) => { let bare = names.replace(/\/\*[^]*?\*\//g, ''); while (/\([^()]*\)/.test(bare)) bare = bare.replace(/\([^()]*\)/g, ''); return bare.split(',').every((n) => /(:host|::slotted)(::(before|after))?\s*$/.test(n)); };
const keeps = (rule, names, body) => (ofPage(names) ? names + body.replace(/([{;]\s*(?:padding|margin|border)(?![-a-z]*radius)[-a-z]*:(?![^;}]*!important)[^;}]*?)(?=\s*[;}])/g, '$1 !important') : rule);
const focus = (rule) => rule.replaceAll('var(--pro-accent)', 'var(--pro-focus, var(--pro-accent))');
export const css = (text) => text.replace(/(font(?:-family)?:[^;{}]*)var\(--pro-figures\)([^;{}]*)/g, '$1var(--pro-figures)$2; font-variant-numeric: tabular-nums').replace(/([^{}]*)(\{[^{}]*\})/g, keeps).replace(/[^{}]*:focus[^{}]*\{[^}]*\}/g, focus).replace(/(-?\d*\.?\d+)u\b/g, 'calc($1*var(--pro-u))').replaceAll('@hover', '@media (any-hover: hover)')
  .replaceAll('[disabled]', ':is([disabled], :disabled)').replaceAll(':host(:is([disabled], :disabled)', ':host(:is([disabled], :disabled, :state(off))');
export const sheet = (text) => { if (!browser) return null; const s = new CSSStyleSheet(); s.replaceSync(css(text)); return s; };
// Markup with places and colours in it, as `data-css="left:4px"`: a page whose policy lets
// no `style=""` through (`style-src 'self'`) still lets a script set each. Gives back the box.
// What a screen reader says of it after its name, or nothing.
export const describe = (el, text) => { if (text) el.setAttribute('aria-description', text); else el.removeAttribute('aria-description'); };
export const setHtml = (box, html) => { box.innerHTML = html; for (const el of box.querySelectorAll('[data-css]')) el.style.cssText = el.dataset.css; return box; };
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
// These are a yes, or the words for it: `busy`, or `busy="Reading the disk"`. `wordsOf`
// gives those words, or the ones an element has for a plain yes.
const WORDED = new Set(['busy', 'missing', 'showLabel']);
export const wordsOf = (v, plain = '') => (v === true ? plain : v || '');
// What is on stands in the markup too, for the CSS to find.
const mark = (el, prop, v) => { if (v && WORDED.has(prop)) el.setAttribute(kebab(prop), v === true ? '' : v); else el.toggleAttribute(kebab(prop), Boolean(v)); };
// A state of an element for its CSS, as `:state(away)`. Only a change is written: WebKit works out
// all that stands in the element anew for a word that was there already, and a timeline says
// some of every lane and clip in every frame. The element itself holds the set: one that nobody
// holds WebKit throws away, and the next it gives says that nothing is on, though it is.
export const inState = ({ states }, name, on) => { if (states && states.has(name) !== Boolean(on)) states[on ? 'add' : 'delete'](name); };
// An attribute writes over what has its name, so none may have the name of a method: once it
// did, and a sound with a `look` could not be scrolled.
const method = (o, key) => Boolean(o) && (typeof Object.getOwnPropertyDescriptor(o, key)?.value === 'function' || method(Object.getPrototypeOf(o), key));
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const base = sheet(`
  :host { box-sizing: border-box; font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); color: var(--pro-text);
    -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
  :host([hidden]) { display: none !important; }
  *, *::before, *::after { box-sizing: border-box; }
  /* These are as high as what is in them, but WebKit makes a grid that stretches its rows as high as the window. */
  :where([popover], dialog), :host(:where([popover])) { align-content: start; }
  button, input { font: inherit; word-spacing: inherit; color: inherit; margin: 0; }
  button { border: 0; background: none; padding: 0; cursor: default; touch-action: manipulation; }
  /* Under a finger a button is taken a little beside what is drawn, so that one stands every 44 points. */
  :where(button, [role=button]) { position: relative; isolation: isolate; } :where(button, [role=button])::after { content: ""; position: absolute; z-index: -1; inset: var(--beyond, calc((var(--pro-row) - var(--pro-grip)) / 2)); }
  :focus { outline: none; }
  :focus-visible { outline: 2px solid var(--pro-accent); outline-offset: var(--pro-ring-offset, 1px); }
  .rename::selection { background: var(--pro-accent); color: var(--pro-on-accent); }
  * { scrollbar-width: thin; scrollbar-color: var(--pro-edge) transparent; }
  mark { background: none; color: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 2px; }
  .label { font-size: var(--pro-label-size); line-height: var(--pro-leading); color: var(--pro-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* A label is as dim as what it names. */
  :host([disabled]) .label, .label.off { color: var(--pro-off); }
  .number { font: var(--pro-number-size)/var(--pro-leading) var(--pro-figures); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .unit { color: var(--pro-muted); white-space: pre; }
  [hidden] { display: none !important; }
  svg { display: block; } .icon { width: var(--pro-icon); height: var(--pro-icon); } .icon:not(.whole) * { vector-effect: non-scaling-stroke; }
  .sign { display: var(--pro-sign); place-items: center; width: var(--pro-small); height: 100%; font: var(--pro-type-size)/1 var(--pro-font); color: var(--pro-accent); }
  /* In the colours of a person's own system the tokens are theirs, so nothing here is painted over. What an app puts in is. */
  @media (forced-colors: active) { :host { forced-color-adjust: none !important; } ::slotted(*) { forced-color-adjust: auto; } }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`);

// A hand that is down on a small button is seen in it. This is for an element whose buttons have no look of their own for that.
export const downCss = sheet(`button:active:active:active:not(:disabled, [aria-disabled=true], [role=tab], [role=option], [role^=menuitem]) { ${down} }`);

// Who else wants to know: a picture of a value is drawn after it. The element may not be alive yet.
export const watch = (el, fn) => { (el._after ??= new Set()).add(fn); };
export const unwatch = (el, fn) => { el?._after?.delete(fn); };
export const names = shared('names', () => ({}));

// A page often holds its markup before it holds this file, as every page of a server
// does. What is there already waits until all of a part is known, and then comes alive
// from the top of the page down, so that each finds what it stands in and what stands in
// it. `gather()` waits for more than one part, and `awake()` ends the wait.
let late = null, gathering = false;
export const gather = () => { gathering = true; };
export function awake(all = !gathering) {
  if (!late || !all) return;
  const came = [...late].filter((el) => el.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & 2 ? 1 : -1));
  late = null; gathering = false;
  for (const el of came) if (el.isConnected) el.connectedCallback();
  // What another part brought earlier did not know yet what it stands in.
  const new_ = new Set(came), old = new Set(came.flatMap((el) => [...el.querySelectorAll('*')].filter((x) => x._built && !new_.has(x))));
  for (const el of old) el.touch();
}

// What a control is called, also inside it: by its label, by the page's `aria-label`, or by
// the page's own <label for>. A label it was made with, as `Tap`, gives way to these.
export const named = (el, or = '') => (el.label !== el.constructor.props?.label && el.label) || el.getAttribute('aria-label')
  || [...el.labels ?? []].map((l) => l.textContent.replace(el.textContent, '').trim()).filter(Boolean).join(' ') || el.label || or;

// The same for a part of one of ours. What stands in something else runs until what comes back is called.
export const during = (el, start) => { const host = el.during ? el : el.getRootNode().host; return host?.during ? host.during(start) : start(); };

// Whether a control in one of ours can be pressed and reached. Who asks in the same task has to
// read that, so an element writes it and what it is at once, in `stands()`, and the rest as it is drawn.
export function reach(host, el) {
  const off = Boolean(host.disabled), gone = off && !host.why && !host._saidOff, to = gone ? -1 : 0;
  if (el.getAttribute('aria-disabled') !== String(off)) el.setAttribute('aria-disabled', off);
  if ('disabled' in el && el.disabled !== gone) el.disabled = gone;
  if (el.getAttribute('tabindex') !== String(to)) el.tabIndex = to;
}
// What a hand sets. With `controlled` it counts while it is told, and stays only where the app
// sets it too, then or later: until that it is what the app said last. The app draws first.
// That it stands for several that differ is said apart from its value, so it is over once the app says so.
export function offer(host, v, tell) {
  const { value, mixed } = host._p, waits = host._queued, { controlled } = host;
  if (controlled) host._queued = true;
  if (mixed) host.mixed = false;
  host.sets(v); host._set = false; host._mixes = mixed; tell();
  if (!controlled) return;
  host._queued = waits; if (!host._set) host._p.value = value; if (host._mixes) host.mixed = true;
  host.touch();
}

// What ends a run of keys, and the keys a run is made of.
const ENDS = ['focusout', 'pointerdown', 'keydown'], WALKS = /^(Arrow|Page|Home|End|Shift|Alt|Control|Meta|[-+=[\]])/;

export class ProElement extends (browser ? HTMLElement : class {}) {
  static props = {};
  static css = null;
  static focuses = false;
  // Whether several fingers play it at once.
  static plays = false;
  // What a person can do with it, for `pro-hints`: with a mouse, and with a finger.
  static help = null;
  // What it is, in a sentence, for `pro-info`.
  static says = '';

  // What a form sends of it, and what it goes back to.
  static formKey = 'value';
  // The part of it that a press on the page's own <label for>, or `el.click()`, presses.
  static presses = '';
  // Whether what its page says of it by ARIA and by `title` is said of the control in it, as
  // its `draw` does with `passOn`.
  static passes = false;

  static get observedAttributes() { return [...Object.keys(this.props).map(kebab), 'aria-label', ...(this.passes ? SAID : [])]; }

  static define(name) {
    for (const [prop, initial] of Object.entries(this.props)) {
      const kind = initial === null ? 'number' : typeof initial;
      if (method(this.prototype, prop)) throw new Error(`pro-ui: \`${prop}\` of ${name} is an attribute and a method`);
      if (Object.hasOwn(this.prototype, prop)) continue;
      Object.defineProperty(this.prototype, prop, {
        configurable: true,
        // A form that is off is off for what stands in it, and leaves what each says of itself. So is `aria-disabled` of the page.
        get: prop === 'disabled' ? function get() { return this._p.disabled || Boolean(this._formOff || this._saidOff); } : function get() { return this._p[prop]; },
        set(v) {
          if (kind === 'number' && v !== null) { v = Number(v); if (Number.isNaN(v)) return; }
          if (kind === 'boolean') v = WORDED.has(prop) && typeof v === 'string' && v ? v : Boolean(v);
          if (prop === 'value') this._set = true; else if (prop === 'mixed') this._mixes = v; // Also where it is that already.
          if (Object.is(this._p[prop], v) || this.keepsAside?.(prop, v)) return;
          if (prop === 'disabled' && v) letGo(this); // Switched off in the hand, it stops there.
          this._p[prop] = v;
          // A new element may have no attributes yet, but one that is off may always lose its own.
          if (kind === 'boolean' && (this.isConnected || !v) && !this._reading) mark(this, prop, v);
          if (prop === 'name' && this.isConnected && !this._reading) this.setAttribute('name', v); // A form counts by the attribute.
          this.touch();
        },
      });
    }
    if (browser && customElements.get(name)) return this;
    names[name] = this;
    if (!browser) return this;
    if (!late) { late = new Set(); queueMicrotask(() => awake(true)); }
    const { connectedCallback: comes, disconnectedCallback: goes } = this.prototype;
    this.prototype.connectedCallback = function connectedCallback() { if (late && !this._built) late.add(this); else comes.call(this); };
    this.prototype.disconnectedCallback = function disconnectedCallback() { if (this._built) goes.call(this); else late?.delete(this); };
    customElements.define(name, this);
    return this;
  }

  constructor() {
    super();
    this._p = { ...this.constructor.props };
    const root = this.attachShadow({ mode: 'open', delegatesFocus: this.constructor.focuses });
    root.adoptedStyleSheets = [base, ...[this.constructor.css ?? []].flat()];
    const { formAssociated, presses } = this.constructor;
    if (formAssociated) { this.internals = this.attachInternals(); this.states = this.internals.states; }
    if (presses) this.addEventListener('click', (e) => { if (e.composedPath()[0] !== this) return; e.stopImmediatePropagation(); this.$(presses).click(); }, true);
  }

  connectedCallback() {
    const { props, formKey } = this.constructor;
    // A property set before the element was defined is taken over.
    if (!this._built) for (const own of Object.keys(this)) if (own in Object.getPrototypeOf(this)) { const v = this[own]; delete this[own]; this[own] = v; }
    // What was set before it came on the page is an attribute from here on, for the CSS and the form to find.
    for (const prop of Object.keys(props)) if (this._p[prop] && props[prop] === false) mark(this, prop, this._p[prop]);
    if (this._p.name && !this.hasAttribute('name')) this.setAttribute('name', this._p.name);
    if (this.internals) this._first ??= this[formKey];
    for (const d of this._during ?? []) d.off ??= d.start();
    const comes = !this._built, { focuses } = this.constructor;
    if (comes) { this._built = true; this.build?.(); }
    this.draw?.(); this._alive = true; this.tellForm();
    // As the browser does for its own as a page loads, and React for its own at any time. What was given the focus since keeps it.
    if (comes && focuses && this.hasAttribute('autofocus')) { const was = deepActive(); queueMicrotask(() => { if (this.isConnected && deepActive() === was && (document.readyState === 'complete' || was === document.body)) this.focus(); }); }
    if (this._after) this.touch(); // Who watches it came before it, and has read nothing yet.
  }
  disconnectedCallback() {
    for (const d of this._during ?? []) { d.off?.(); d.off = null; }
    this._run?.end(); taken.delete(this);
  }
  // What runs for as long as it is on the page: `start` each time it comes, and what that
  // gives back each time it goes. Nothing outside holds it after that.
  during(start) { const d = { start, off: this.isConnected ? start() : null }; (this._during ??= []).push(d); return () => { d.off?.(); this._during = this._during.filter((x) => x !== d); }; }
  hear(target, ...rest) { this.during(() => { target.addEventListener(...rest); return () => target.removeEventListener(...rest); }); }

  attributeChangedCallback(attr, was, text) {
    if (attr === 'aria-label' || (this.constructor.passes && SAID.includes(attr))) {
      if (was === text) return;
      if (attr !== 'aria-label' && !this._spoken) { this._spoken = true; this.addEventListener('focusin', () => { if (this.matches('[aria-describedby], [aria-controls]')) this.touch(); }); } // What it names may have come later.
      if (attr === 'aria-disabled') { this._saidOff = isSaid(this, attr); inState(this, 'off', this._saidOff); if (this._saidOff) letGo(this); }
      this.touch(); return;
    }
    const prop = attr.replace(/-(.)/g, (_, c) => c.toUpperCase());
    const initial = this.constructor.props[prop];
    // `flat="false"`, as Rails writes it, is off, and leaves no attribute for the CSS to find.
    if (text === 'false' && initial === false) { this.removeAttribute(attr); return; }
    this._reading = true;
    this[prop] = typeof initial === 'boolean' ? text !== null && text !== 'false' && ((text !== 'true' && WORDED.has(prop) && text) || true)
      : text === null ? initial : text;
    this._reading = false;
  }

  touch() {
    this.tellForm();
    if (!this._built) return;
    if (this._alive) this.stands?.();
    if (this._queued) return;
    this._queued = true;
    queueMicrotask(() => this.drawn());
  }
  // Draws what waits to be drawn, now.
  drawn() { if (!this._queued) return; this._queued = false; if (this.isConnected) { this.draw?.(); this._after?.forEach((fn) => fn()); } }
  // What was put on or made a moment ago has the focus as one that always was. One whose stops
  // are in it gives the focus to the first that Tab comes to, unless one of them has it, also in what
  // is open over the page, where `:focus-within` ends. What was hidden a moment ago keeps it until the next picture.
  focus(how) {
    this.drawn(); super.focus(how);
    for (const n of flat(this)) { const now = deepActive(); if (inside(now, this) && now.checkVisibility()) return; if (n.tabIndex >= 0 && n.checkVisibility({ visibilityProperty: true })) n.focus(how); }
  }

  // What its form knows of it is said as soon as it changes, since a page reads its form
  // in its own `change`. The second is what the browser keeps for when a person comes back.
  get formValue() { return String(this.value ?? ''); }
  get formState() { return this.mixed ? null : String(this[this.constructor.formKey]); }
  tellForm() { this.internals?.setFormValue(this.formValue, this.formState); }
  formResetCallback() { this[this.constructor.formKey] = this._first; }
  formStateRestoreCallback(kept) { const { formKey: k } = this.constructor; this._first ??= this[k]; if (this.mixed) this.mixed = false; this[k] = typeof this[k] === 'boolean' ? kept === 'true' : kept; }
  // What it is told may be of a moment ago: WebKit tells what `disabled="false"` was before it was read last.
  formDisabledCallback() { this._formOff = this.matches(':disabled'); if (this._formOff) letGo(this); this.touch(); }
  get form() { return this.internals?.form ?? null; }
  get labels() { return this.internals?.labels ?? []; }
  get validity() { return this.internals?.validity; }
  get validationMessage() { return this.internals?.validationMessage ?? ''; }
  checkValidity() { return this.internals?.checkValidity() ?? true; }
  reportValidity() { return this.internals?.reportValidity() ?? true; }

  // A hand is on it, and has left. The two always come as a pair, so an app can
  // record what is touched and leave alone what is held.
  get held() { return this.hasAttribute('held'); }
  take(was = this.handled) { if (this.held) return; this.toggleAttribute('held', true); taken.add(this); this._grabbed = JSON.stringify(was ?? null); this.emit('grab', { value: this.value, ...(this._typed && { typed: true }) }); }
  leave() { taken.delete(this); settle(); if (!this.held) return; this.removeAttribute('held'); this.emit('release', { value: this.value, changed: JSON.stringify(this.handled ?? null) !== this._grabbed }); }
  // What a hand changes here, so that `release` can say whether it did.
  get handled() { return this.value; }

  // Keys come in runs, and one run is one change: `tell(from)` is called once,
  // half a second after the last key, as the focus leaves, or before anything else
  // is done here: a press, or a key that is not one of a run.
  run(from, tell) {
    const r = this._run ?? (this._run = {
      from,
      out: (e) => { if (e.type === 'focusout' ? !this.contains(e.relatedTarget) : e.type === 'pointerdown' || !WALKS.test(e.key)) r.end(); },
      end: () => { clearTimeout(r.timer); for (const type of ENDS) this.removeEventListener(type, r.out, true); this._run = null; r.tell(r.from); this.leave(); },
    });
    if (r.tell === undefined) { this.take(); for (const type of ENDS) this.addEventListener(type, r.out, true); }
    r.tell = tell; clearTimeout(r.timer); r.timer = setTimeout(r.end, 500);
  }

  // Off with a reason is still reached and answers why, as what the page says is off; off without one is left out.
  standing(el) { reach(this, el); describe(el, this.disabled ? this.why ?? '' : ''); }
  refuses() { if (this.disabled) this.emit('refused', { why: this.why ?? '' }); return Boolean(this.disabled); }

  // Tells what a person changed of it: `was` is { property: what it was }, one or several
  // that went together. What is as it was is left out, and the first gives the name.
  tells(was, more) {
    const keys = Object.keys(was).filter((k) => JSON.stringify(was[k]) !== JSON.stringify(this[k])), of = (all) => Object.fromEntries(keys.map((k) => [k, all[k]]));
    if (keys.length) this.emit('change', { from: of(was), to: of(this), prop: keys[0], ...more });
  }
  // Puts back what a `change` told: its `from`, or its `to` again.
  restore(v) { Object.assign(this, v); const [prop] = Object.keys(v); this.emit('input', { value: v[prop], prop }); }

  $(selector) { return this.shadowRoot.querySelector(selector); }
  // What it stands in, unless that is one of ours whose part is not loaded.
  closest(selector) { const el = super.closest(selector); return el?.localName.startsWith('pro-') && !el._p ? null : el; }
  // Tells the app. With `asks` it may say no by `preventDefault`, and the answer is false then.
  // With `within` a part of one of ours tells that one alone.
  emit(type, detail, { asks = false, bubbles = true, within = false } = {}) {
    if (/^(change|add|remove|move|order)$/.test(type)) putBack(this);
    return this.dispatchEvent(new CustomEvent(type, { bubbles, composed: bubbles && !(within && names[this.getRootNode().host?.localName]), cancelable: asks, detail }));
  }
}

// A control that holds one number.
export class ValueElement extends ProElement {
  static formAssociated = true;
  static props = {
    label: '', name: '', value: 0, min: 0, max: 100, step: 1, default: null, unit: '', taper: 'linear',
    signed: false, floor: '', fps: 30, digits: null, whole: false, mixed: false, disabled: false, why: '',
    skew: 1, panRange: 100, tempo: 120, meter: '4/4', drop: false,
  };

  constructor() { super(); this._from = undefined; }
  disconnectedCallback() { super.disconnectedCallback(); this.done(); }
  formResetCallback() { this.value = this.default ?? this._first; }
  // A function, so it is no attribute: how a value is written.
  get format() { return this._format; } set format(fn) { this._format = fn; this.touch(); }
  // What the app sets while a hand is on it waits, and is taken if the hand did nothing.
  keepsAside(prop, v) { if (prop !== 'value') return false; this._set = true; return !this.controlled && this.lays(() => v); }
  lays(next) {
    if (this._from === undefined || this._live) return false;
    if (this._burst) { this.done(); return false; } // A run of keys is over by then.
    this._aside = next(this._aside);
    return true;
  }

  get rest() { return this.default ?? this._first ?? this.min; }
  // Several that differ are not all the usual one, so the way back to it is there for them too.
  get changed() { return this.default !== null && (this.mixed || Math.abs(this.value - this.default) > this.step / 1000); }
  get position() { return toPosition(this.value, this); }
  // Any value of it, in its own words.
  as(v) { return this.format ? this.format(v) : say(v, this); }
  get text() { return this.mixed ? 'Mixed' : this.as(this.value); }
  get parts() { return this.mixed ? ['Mixed', ''] : this.format ? [this.format(this.value), ''] : write(this.value, this); }

  // Shift lands between two steps, on tenths of one, unless there is nothing
  // between them; ⌘ lands anywhere, and of whole numbers on any one of them.
  clean(v, { fine, free } = {}) {
    const step = this.whole ? (free && Math.min(1, this.step)) || this.step || 1 : part(this.step, free ? 0.001 : fine ? FINE : 1);
    return clamp(snapTo(v, step, offset(this.min, this.step)), this.min, this.max);
  }

  // One change by a person: `grab`, `input` as often as it moves, `change` once
  // or never, `release`.
  // What a `change` tells of it: nothing, where no one value is set.
  get told() { return this.mixed ? null : this.value; }
  get handled() { return this.told; }
  begin() { this._burst = clearTimeout(this._burst); if (this._from !== undefined) return; this._from = this.told; this._start = this.value; this._asked = undefined; this.take(); }
  sets(v) { this._live = true; this.mixed = false; this.value = v; this._live = false; }
  // Where the app sets it, what was asked for last is what a hand goes on from, and what `change` tells.
  put(v) { offer(this, v, () => this.emit('input', { value: this.value, by: v === null ? 0 : this.value - this._start })); if (this.controlled) this._asked = v; }
  live(v, how) { const next = this.clean(v, how); if (this._asked === undefined ? next !== this.value || (this.mixed && next !== this._start) : next !== this._asked) this.put(next); }
  // It ends once: what was reached stays, or with `back` it is again exactly what it was.
  done(back) {
    this._burst = clearTimeout(this._burst);
    const from = this._from;
    if (from === undefined) return;
    this._from = undefined;
    const asked = this._asked, to = asked === undefined ? this.told : asked, tell = () => this.emit('change', { from, to });
    if (back && from === null && to !== null) { this.sets(this._start); this.restore(null); } else if (back && from !== to) this.put(this._start);
    else if (from !== to) { if (asked === undefined) tell(); else offer(this, asked, tell); }
    this._asked = undefined;
    const aside = this._aside, idle = from === to || back;
    this._aside = undefined;
    this.leave();
    if (idle && aside !== undefined) this.value = aside;
  }
  commit() { this.done(); }
  cancel() { this.done(true); }
  change(v, how = { fine: true }) { if (this.disabled) return; this.begin(); this._start = this.value; if (this.mixed && this.clean(v, how) === this.value) this.put(this.value); else this.live(v, how); this.commit(); }
  // Keys and a wheel come in runs: one run is one change.
  nudge(v, how) { this.begin(); this.live(v, how); this.linger(500); }
  // The change ends by itself when nothing more comes.
  linger(ms) { clearTimeout(this._burst); this._burst = setTimeout(() => this.commit(), ms); }
  reset() { if (!this.disabled) this.change(this.rest); }
  restore(v) { if (v === null) { this.mixed = true; this.emit('input', { value: null, by: 0 }); return; } this._start = this.value; this.put(v); }

  // How far one arrow goes: a step, or a half percent of a long range.
  get stride() {
    const all = this.max - this.min;
    return Number.isFinite(all) && !this.whole ? Math.max(this.step, snapTo(all / 200, this.step)) || all / 100 : this.step || 1;
  }
  // Of the parts of a step that a wheel gives, the whole ones.
  wholes(n) { this._parts ??= whole(); return this._parts(n); }
  by(steps) {
    const how = { fine: Math.abs(steps) < 1 };
    if (this.whole) { steps = this.wholes(steps); if (!steps) return this.nudge(this.value); }
    // A curved range goes evenly along its travel, a straight one by its step.
    if (this.taper === 'linear') return this.nudge(this.value + steps * this.stride, how);
    const next = this.clean(fromPosition(this.position + steps * 0.01, this), how);
    this.nudge(next === this.value ? this.value + Math.sign(steps) * this.step * (how.fine ? FINE : 1) : next, how);
  }
  toPosition(p, how) { this.live(fromPosition(p, this), how); }

  byKey(e, type) {
    if (this.disabled) return false;
    return valueKeys(e, { by: (n) => (this.byStep ? this.nudge(this.value + n * this.step, { fine: Math.abs(n) < 1 }) : this.by(n)), to: (end) => Number.isFinite(this[end]) && this.change(this[end]), reset: () => this.reset(), type });
  }
  turnsByWheel(after) {
    const steps = whole();
    wheel(this, (n, fine) => { const k = steps(this.whole ? n * 0.3 : n); if (k && !this.disabled && !this.readonly) { this.by(k * (fine ? FINE : 1)); after?.(); } });
    this.addEventListener('focusout', () => this._burst && this.done());
  }

  aria(el) {
    el.setAttribute('aria-label', named(this, this.name || 'Value'));
    el.setAttribute('aria-valuemin', this.min);
    el.setAttribute('aria-valuemax', this.max);
    el.setAttribute('aria-valuenow', this.value);
    el.setAttribute('aria-valuetext', this.text);
    this.standing(el);
  }
  // What the app writes as so many times the value is typed as that: 40 is 0.4 where 1 is written as `100%` or as `100`.
  parse(text) {
    const v = read(text, this), end = Number.isFinite(this.max) && this.max ? this.max : this.min, by = Math.log10(parseFloat(this._format?.(end)) / end), ten = Math.round(by);
    return ten > 0 && Math.abs(by - ten) < 0.05 ? v / 10 ** ten : v;
  }
}

// The number under a dial, a fader or a slider: click it, or start typing, to
// type one. This is also the way in for a person who cannot drag.
export const typedCss = sheet(`
  .typed { --beyond: calc((var(--pro-small) - var(--pro-grip)) / 2) 0; display: inline-flex; justify-content: center; align-items: center; min-width: var(--typed, 52u); height: var(--pro-small); padding: 0 4u; border-radius: var(--pro-radius); cursor: text; }
  @hover { .typed:hover { background: var(--pro-sunken); } }
  .typed input { position: absolute; inset: 0; width: 100%; text-align: center; border: 0; border-radius: var(--pro-radius); padding: 0 2u; background: var(--pro-field); box-shadow: inset 0 0 0 1px var(--pro-accent); outline: none; font: var(--pro-type-size)/var(--pro-leading) var(--pro-figures); -webkit-user-select: text; user-select: text; } .typed input::selection { background: var(--pro-accent); color: var(--pro-on-accent); }
  .typed .sign { position: absolute; z-index: 9; right: 100%; top: 0; background: var(--pro-raised); border-radius: var(--pro-radius); box-shadow: 0 0 0 1px var(--pro-edge); }
  .typed.mixed { color: var(--pro-muted); } :host([held]) .typed .n { font-weight: 600; }
  :host([disabled]) .typed { pointer-events: none; } :host([disabled]) .typed .unit { color: inherit; }
`);
// The number keys of an iPhone have no colon and no letters.
export const pad = ({ unit }) => (/^(time|clock|pan)$/.test(unit) ? 'text' : 'decimal');
export const typedHtml = '<span class="typed number" role="button"><span class="n"></span><span class="unit"></span></span>';

// The keys an iPhone shows for a number have no minus, so it stands beside it.
export function signFor(field) {
  const b = Object.assign(document.createElement('button'), { className: 'sign', textContent: '±', type: 'button', tabIndex: -1 });
  b.setAttribute('aria-label', 'Plus or minus');
  for (const t of ['pointerdown', 'mousedown']) b.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); });
  b.addEventListener('click', (e) => { e.stopPropagation(); field.value = field.value.trim().startsWith('-') ? field.value.replace('-', '') : `-${field.value}`; field.dispatchEvent(new Event('input')); });
  return b;
}

export function typed(host) {
  const box = host.$('.typed');
  const open = (first = '') => {
    if (host.disabled || box.querySelector('input')) return;
    const field = document.createElement('input');
    field.inputMode = pad(host); field.enterKeyHint = 'done';
    field.setAttribute('aria-label', `${named(host, host.name || 'Value')}, type a value`);
    field.value = first || (host.mixed ? '' : host.parts[0].replace('−', '-'));
    box.append(field);
    if (host.min < 0) box.append(signFor(field));
    field.focus();
    if (!first) field.select();
    let done = false;
    const close = (keep) => {
      if (done) return;
      done = true;
      // An app that reads it itself says why it takes none, and is told that nothing was changed.
      const text = field.value, own = keep && text.trim() ? host.parse(text) : NaN, v = keep && text.trim() ? host.read?.(text, own) ?? own : NaN;
      const back = field.matches(':focus');
      field.remove(); box.querySelector('.sign')?.remove();
      if (typeof v === 'string') host.emit('refused', { why: v, text }); else if (!Number.isNaN(v)) host.change(v);
      if (back) host.$('[role=slider]')?.focus();
    };
    field.addEventListener('keydown', (e) => {
      e.stopPropagation(); if (e.isComposing) return;
      if (e.key === 'Enter') close(true);
      if (e.key === 'Escape') close(false);
    });
    field.addEventListener('blur', () => close(true));
    for (const t of ['pointerdown', 'click', 'input', 'change']) field.addEventListener(t, (e) => e.stopPropagation());
  };
  box.addEventListener('click', () => open());
  return open;
}
export function drawTyped(host) {
  const [n, unit] = host.parts;
  host.$('.typed .n').textContent = n;
  host.$('.typed').classList.toggle('mixed', host.mixed);
  host.$('.typed .unit').textContent = unit ? (/^[%°×]$/.test(unit) ? unit : ` ${unit}`) : '';
}
export { decimals };

// An iPhone and an iPad have a text size of their own, in their Settings. This
// makes every control follow it, now and each time the page comes back in view.
export function followTextSize(root = document.documentElement, least = 0.9, most = 1.6) {
  if (!CSS.supports('font', '-apple-system-body') || !matchMedia('(pointer: coarse)').matches) return;
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;font:-apple-system-body';
  const read = () => { root.append(probe); const px = parseFloat(getComputedStyle(probe).fontSize); probe.remove(); root.style.setProperty('--pro-scale', clamp(px / 17, least, most).toFixed(3)); };
  read();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && read());
}
