// What is asked, over the work or in its place: a dialog, a panel beside a
// control, and a question where the thing was pressed.
import { ProElement, downCss, sheet, esc, wordsOf } from '../core/element.js';
import { dress } from '../core/dress.js';
import { drag } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { afresh, float, deepActive, leaves, ruleCss } from '../core/float.js';
import { clamp } from '../core/value.js';
import { typing } from '../core/keys.js';
import { alone, openIn } from '../core/over.js';
import { cameBy, keeps, refocus, opener, softly } from '../core/press.js';
import { byId, inside, up } from '../core/tree.js';
import { stops, stopsAt, within, firstStop, focusIn, says } from './helpers.js';
import './progress.js';
import './press.js';
import { signOf } from './lines.js';
import { stateWord } from './state.js';

// Where the focus goes back to: what opened it, or what stood next to that when it
// is no longer there. Where nothing had it, nothing gets it: the next Enter would press that.
// What stands around it is remembered as it opens and looked through only when it closes on something that has gone: to
// ask a whole page what takes a key costs more than to open the dialog.
function wayBack(from = opener()) {
  if (!from || from === document.body) return () => {};
  const came = cameBy(), path = [...up(from)], around = path.slice(1).map((el, i) => { const all = within(el), at = all.indexOf(path[i]); return { el, after: all.slice(at + 1), before: all.slice(0, Math.max(0, at)).reverse() }; });
  const there = (n) => n.isConnected && n.checkVisibility(), one = (n) => (n.isConnected ? stopsAt(n) : []);
  // What comes after it, from near to far, and then what came before it, which what it stood in did too.
  const next = () => {
    for (const { after } of around) for (const n of after) { const to = one(n)[0]; if (to) return to; }
    for (const { el, before } of around) { for (const n of before) { const to = one(n).at(-1); if (to) return to; } if (one(el)[0] === el) return el; }
    return null;
  };
  return () => { const to = there(from) ? one(from)[0] ?? from : next(); if (to) { refocus(to); came(); } };
}

export class ProDialog extends ProElement {
  static says = 'A window over the work that asks for something, and gives the work back when it is closed.';
  static help = { mouse: [['Esc', 'Closes it'], ['Click outside', 'Closes it, when nothing was changed', (el) => el.isModal], ['Drag its edge', 'Sizes it, at a side']], finger: [['Tap outside', 'Closes it, when nothing was changed', (el) => el.isModal], ['Swipe its head', 'Puts it away, at a side']] };
  static props = { heading: '', note: '', open: false, size: 'medium', width: '', kind: 'sheet', modal: false, busy: false, changed: false, hidesClose: false };
  static css = [downCss, sheet(`
    :host { display: contents; }
    dialog { position: fixed; inset: var(--pro-safe-top) var(--pro-safe-right) var(--pro-safe-bottom) var(--pro-safe-left); margin: auto; padding: 0; border: 0; width: var(--given, calc(var(--w) * var(--pro-scale))); height: fit-content; max-width: calc(100vw - var(--pro-safe-left) - var(--pro-safe-right) - 32px); max-height: calc(var(--pro-seen-height) - 32px); overflow: hidden; background: var(--pro-panel); color: var(--pro-text); border-radius: 6u; box-shadow: var(--pro-shadow); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); ${afresh} --w: 560px; }
    /* A grid with a row of 1fr is as high as the window in WebKit, however little is in it. */ dialog:is([open], :popover-open) { display: flex; flex-direction: column; } header, footer { flex: none; } dialog:modal::backdrop { background: var(--pro-scrim); } dialog:focus { outline: none; }
    /* What is written or pressed in it makes it higher, and its head stays where it was as long as there is room under it. */ @media (min-width: 600px) { :is(.sheet, .beside)[data-held]:not(.full) { inset-block: var(--held) auto; margin-block: 0; translate: 0 min(0px, calc(var(--pro-seen-height) - var(--held) - 100% - 16px)); } }
    .small { --w: 360px; } .large { --w: 840px; } .full { width: auto; height: auto; }
    header { display: flex; align-items: center; gap: var(--pro-space); min-height: 40u; padding: 0 8u 0 16u; border-bottom: 1px solid var(--pro-line); } h2 { margin: 0; font: inherit; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .note { flex: 1; color: var(--pro-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--pro-label-size); } ::slotted([slot=state]) { flex: none; }
    .close { flex: none; display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); color: var(--pro-muted); } @hover { .close:hover { color: var(--pro-text); background: var(--pro-raised); } } .close[disabled] { color: var(--pro-off); background: none; }
    /* A row as high as what is in it: the browser takes what scrolls by itself, such as a field of many lines, for as low as can be once the window is full. */
    .body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; gap: var(--pro-gap); align-content: start; overflow: auto; overscroll-behavior: contain; padding: 12u 16u; -webkit-user-select: text; user-select: text; } footer { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: var(--pro-space); padding: 8u 16u; border-top: 1px solid var(--pro-line); } footer.none { display: none; } .busy :is(.body, slot[name=foot]) { opacity: .55; } slot[name=foot] { flex: 1 1 auto; display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: var(--pro-space); } .busy slot[name=foot] { flex: none; } pro-progress { flex: 1; }
    .question header { border: 0; padding: 16u 16u 8u; min-height: 0; } /* What is asked is read to its end. */ .question h2 { white-space: normal; overflow-wrap: anywhere; } .question .body { padding-top: 0; color: var(--pro-muted); } .question footer { border: 0; padding-bottom: 16u; }
    footer.look { animation: look 160ms 2 alternate; } @keyframes look { to { background: var(--pro-accent-soft); } } @media (prefers-reduced-motion: reduce) { footer.look { background: var(--pro-accent-soft); } }
    /* Nothing dims what is behind it, so a line says where it ends. */ .beside { box-shadow: var(--pro-shadow), 0 0 0 1px var(--pro-edge); }
    .side, .drawer { overflow: visible; } .side { inset: 0 0 0 auto; margin: 0; height: 100dvh; max-height: none; border-radius: 0; padding: var(--pro-safe-top) var(--pro-safe-right) var(--pro-safe-bottom) 0; } .drawer { inset: auto 0 0 0; margin: 0; width: 100vw; max-width: none; height: calc(var(--h, 280) * var(--pro-scale) * 1px); border-radius: 0; padding-bottom: var(--pro-safe-bottom); }
    :is(.side, .drawer) header { touch-action: none; } .edge { display: none; position: absolute; z-index: 2; touch-action: none; } .side .edge { display: block; left: 0; top: 0; bottom: 0; width: 1px; background: var(--pro-edge); cursor: col-resize; } .drawer .edge { display: block; left: 0; right: 0; top: 0; height: 1px; background: var(--pro-edge); cursor: row-resize; }
    .edge::before { content: ""; position: absolute; inset: calc(var(--pro-reach) * -1); } .edge::after { content: ""; position: absolute; border-radius: 2u; background: var(--pro-edge); } .side .edge::after { left: -1px; width: 3px; height: 24u; top: calc(50% - 12u); } .drawer .edge::after { top: -1px; height: 3px; width: 24u; left: calc(50% - 12u); }
    .edge:is(:focus-visible, .held) { outline: none; background: var(--pro-accent); box-shadow: 0 0 0 1px var(--pro-accent); } .edge:is(:focus-visible, .held)::after { background: var(--pro-accent); } @hover { .edge:hover { background: var(--pro-accent); box-shadow: 0 0 0 1px var(--pro-accent); } .edge:hover::after { background: var(--pro-accent); } }
    @media (max-width: 599px) { :is(.sheet, .beside):not(.full) { inset: auto 0 0 0; margin: 0; width: 100vw; max-width: none; max-height: calc(100dvh - max(40px, var(--pro-safe-top) + 8px)); border-radius: 10u 10u 0 0; padding-bottom: var(--pro-safe-bottom); } }
  `)];
  build() {
    this.shadowRoot.innerHTML = `<dialog part="box" tabindex="-1" aria-labelledby="h"><header role="none"><h2 id="h"></h2><span class="note"></span><slot name="state"></slot><button class="close" aria-label="Close">${icon('close')}</button></header><div class="body" part="body"><slot></slot></div><footer part="foot" role="none"><pro-progress bare label="Working" hidden></pro-progress><slot name="foot"></slot></footer><slot name="over"></slot><div class="edge" role="separator" tabindex="0" aria-label="Size"></div></dialog>`;
    const box = this.box = this.$('dialog'), foot = this.$('slot[name=foot]');
    this.$('.close').addEventListener('click', () => this.ask('button', null));
    foot.addEventListener('slotchange', () => this.touch());
    // `data-pro-close="saved"` on a button closes with that value.
    this.addEventListener('click', (e) => { const by = e.composedPath().find((n) => n.dataset?.proClose !== undefined); if (by && this.open && !e.defaultPrevented) this.ask('button', by.dataset.proClose); });
    // What is changed in a dialog that has something to save is not lost by a press beside it.
    for (const type of ['input', 'change', 'beforechange']) this.addEventListener(type, (e) => { if (foot.assignedElements().length) this.changed = true; if (e.type === 'change' && this._typed?.el === deepActive()) this._typed.was = this._typed.el.value; }); // What Enter kept is typed no more.
    let outside = false;
    const beyond = (e) => { const r = box.getBoundingClientRect(); return e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
    box.addEventListener('pointerdown', (e) => { outside = beyond(e) && !leaves(e); });
    // A press beside it takes the focus from nothing in it.
    box.addEventListener('mousedown', (e) => { if (beyond(e)) e.preventDefault(); });
    box.addEventListener('click', (e) => { if (outside && beyond(e)) this.ask('outside', null); });
    for (const type of ['pointerdown', 'keydown', 'beforeinput']) this.addEventListener(type, () => { if (box.dataset.held === undefined) { box.style.setProperty('--held', `${box.getBoundingClientRect().top}px`); box.dataset.held = ''; } }, true);
    // What Tab leads to is seen whole, and not only the line its caret is in.
    box.addEventListener('focusin', (e) => { if (this._tabs) e.target.scrollIntoView({ block: 'nearest' }); });
    // A field of this library takes back what was typed in it on its own, and knows what the app has set since.
    box.addEventListener('focusin', () => { const el = deepActive(); if (typing(el) && this._typed?.el !== el && !el.getRootNode().host?.localName.startsWith('pro-')) this._typed = { el, was: el.value }; });
    box.addEventListener('keydown', (e) => this.key(e));
    // A field gives the focus to nobody when Escape takes back what was typed. Then it is the dialog's, so that the next one closes it.
    // And while the key is told the browser does not close it on its own: `leave_` does, if nothing in it had a use for the key.
    box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; box.setAttribute('closedby', 'none'); this._told = true; setTimeout(() => { box.removeAttribute('closedby'); this._told = false; if (this.open && deepActive() === document.body) box.focus(softly); }); }, true);
    this.hear(document, 'keydown', (e) => { if (e.key === 'Escape' && this.open && e.composedPath().find((n) => n.localName === 'dialog') === box) this.leave_(e); });
    box.addEventListener('cancel', (e) => { e.preventDefault(); if (this.open && !this._told) this.ask('escape', null); });
    box.addEventListener('close', () => { if (this.open && !this.up_) this.close(null, 'escape'); });
    this.edges();
  }
  // Heard at the document, so that an app which hears its keys at its root has the first word for what it put in here.
  leave_(e) {
    if (e.defaultPrevented) return;
    e.preventDefault(); e.stopPropagation(); if (e.isComposing) return; // It is the word's, and left to itself Safari closes the dialog by it.
    // What is typed goes first, and the dialog after it. An app that watches the field's own `value` hears of it by the setter of its kind.
    const t = this._typed;
    if (t && t.el === deepActive() && t.el.value !== t.was) { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(t.el), 'value')?.set.call(t.el, t.was); t.el.dispatchEvent(new Event('input', { bubbles: true, composed: true })); return; }
    this.ask('escape', null);
  }
  key(e) {
    if (e.key === 'Tab') { this._tabs = true; setTimeout(() => { this._tabs = false; }); }
    if (!this.isModal || e.key === 'Escape') return;
    if (e.key === 'Tab') {
      const all = stops(this.box), now = deepActive(), to = e.shiftKey ? all[0] === now || now === this.box ? all.at(-1) : null : all.at(-1) === now ? all[0] : null;
      if (to) { e.preventDefault(); to.focus(); }
    }
    keeps(e, this);
  }
  // A side and a drawer are sized by their edge and swiped away by their head.
  edges() {
    const edge = this.$('.edge'), head = this.$('header'), side = () => this.kind === 'side';
    const most = () => (side() ? innerWidth : innerHeight) - 80, says = () => { const now = size(); for (const [k, v] of Object.entries({ orientation: side() ? 'vertical' : 'horizontal', valuenow: now, valuemin: 200, valuemax: most(), valuetext: `${now} px` })) edge.setAttribute(`aria-${k}`, v); };
    const size = () => (side() ? this.box.offsetWidth : this.box.offsetHeight), set = (px) => { px = clamp(px, 200, most()); this.box.style[side() ? 'width' : 'height'] = `${Math.round(px)}px`; says(); };
    let from = 0, far = 0;
    const back = () => { this.box.style.width = this.box.style.height = ''; says(); }, done = () => edge.classList.remove('held');
    drag(edge, { start: () => { from = size(); edge.classList.add('held'); }, move: (g) => set(from - (side() ? g.dx : g.dy)), end: done, click: done, cancel: () => { set(from); done(); }, double: back });
    edge.addEventListener('focus', says);
    edge.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key], to = d ? size() + d * (e.shiftKey ? 1 : 16) : { Home: 200, End: most() }[e.key], out = /^(Delete|Backspace)$/.test(e.key);
      if (to === undefined && !out) return; e.preventDefault(); e.stopPropagation(); if (out) back(); else set(to);
    });
    drag(head, {
      start: (g) => { far = 0; return g.touch && /^(side|drawer)$/.test(this.kind) && !g.path.includes(this.$('.close')); },
      move: (g) => { far = Math.max(0, side() ? g.dx : g.dy); this.box.style.translate = side() ? `${far}px` : `0 ${far}px`; },
      end: () => { this.box.style.translate = ''; if (far > size() / 3) this.ask('outside', null, true); }, cancel: () => { this.box.style.translate = ''; },
    });
  }
  // What stands beside the work leaves it to be used: a side, a drawer, and a sheet that is asked to.
  get isModal() { return this.modal || !/^(side|drawer|beside)$/.test(this.kind); }
  // A number is in points and grows with all the rest, as the named sizes do. A length is what it says.
  sized_() {
    const { style } = this.box, wide = String(this.width).trim(), points = wide !== '' && !Number.isNaN(Number(wide)), is = (name, to) => (to ? style.setProperty(name, to) : style.removeProperty(name));
    is('--w', points && `${Number(wide)}px`); is('--given', !points && CSS.supports('width', wide) && wide);
  }
  // Whether the browser shows it, and in the way its kind asks for.
  get up_() { return this.box.open || this.box.matches(':popover-open'); }
  raise_(on) {
    const { box } = this; if (box.open) box.close(); else if (box.matches(':popover-open')) box.hidePopover();
    if (on && this.isModal) { box.popover = null; box.showModal(); } else if (on) { box.popover = 'manual'; box.showPopover(); }
    alone(this, on && this.isModal);
  }
  focus(how) { this.box.focus(how); }
  show(opener) { this._opener = opener; this.open = true; this.draw(); }
  // Asks first: whoever hears `beforeclose` can say no.
  ask(how, value, sure) {
    if (this.busy) return;
    if (how === 'outside' && this.changed && !sure) { const f = this.$('footer'); f.classList.remove('look'); void f.offsetWidth; f.classList.add('look'); setTimeout(() => f.classList.remove('look'), 500); return; }
    if (this.emit('beforeclose', { how, value }, { asks: true })) this.close(value, how);
  }
  close(value = null, how = 'button') {
    if (!this.open || this.busy) return;
    // What was opened from it goes first, so that each gives the focus back to what is there still.
    for (const from of openIn(this)) from.close();
    this.open = false; this._ended = { how, value }; this.draw();
  }
  draw() {
    const { box } = this, busy = Boolean(this.busy), is = this.up_, foot = this.$('slot[name=foot]');
    this.sized_(); box.className = `${this.kind} ${this.width === '' ? this.size : ''}${busy ? ' busy' : ''}`; box.setAttribute('role', this.kind === 'question' ? 'alertdialog' : 'dialog'); box.setAttribute('aria-busy', busy);
    this.$('h2').textContent = this.heading; this.$('.note').textContent = this.note; this.$('.close').hidden = this.kind === 'question' || this.hidesClose;
    const at = deepActive(), had = busy && !foot.inert && is && inside(at, this) && at !== box ? at : null;
    this.$('.body').inert = foot.inert = busy; this.$('.close').disabled = busy; const work = this.$('pro-progress'); work.hidden = !busy; work.bare = this.busy === true; work.label = wordsOf(this.busy, stateWord('busy')); work.stop = ''; this.$('footer').classList.toggle('none', !busy && !foot.assignedElements().length);
    // What waits has no use for a key. The dialog keeps the focus from the page meanwhile, and gives it back.
    if (had) { this._had = had; box.focus(softly); } else if (!busy && this._had) { const to = this._had; this._had = null; if (is && to.isConnected && [box, document.body].includes(deepActive())) to.focus(softly); }
    if (this.open && !is) {
      this._back = wayBack(this._opener); this._opener = undefined; this._typed = null; this.changed = false; delete box.dataset.held;
      this.raise_(true);
      const first = () => focusIn(this.autofocus ? box : firstStop(this.$('.body')) ?? firstStop(foot) ?? firstStop(this) ?? box);
      // One that comes on the page open has its fields a moment later, and React gives the focus back then to what had it.
      if (this._comes) queueMicrotask(() => { if (this.open && !this.querySelector(':focus-within')) first(); }); else first();
    } else if (!this.open && is) {
      // Who has gone on with the work beside it stays there.
      const now = deepActive(), back = box.open || !now || now === document.body || box.matches(':focus-within');
      this.raise_(false);
      if (back) this._back?.(); this._back = null; this.emit('closed', this._ended ?? { how: 'button', value: null }, { bubbles: false }); this._ended = null;
    } else if (is && this.isModal !== box.matches(':modal')) {
      // It goes beside the work, or over it, while it is open.
      const now = deepActive(); this.raise_(true); if (inside(now, this)) now.focus(softly);
    }
  }
  connectedCallback() { this._comes = true; super.connectedCallback(); this._comes = false; }
  disconnectedCallback() { super.disconnectedCallback(); if (this.box?.open) this.box.close(); alone(this, false); }

  // `if (await ProDialog.ask({ heading: 'Delete 3 clips?', yes: 'Delete', danger: true })) …`
  // With a third way out, `other: 'Discard'`, the answer is a word: 'yes', 'other' or 'no'.
  static ask({ heading, text = '', yes = 'OK', no = 'Cancel', other = '', danger = false } = {}) {
    return new Promise((answer) => {
      const d = document.createElement('pro-dialog'), button = (words, value, how) => { const b = document.createElement('pro-button'); b.slot = 'foot'; b.dataset.proClose = value; Object.assign(b, how); b.append(words); return b; };
      Object.assign(d, { heading, kind: 'question', size: 'small' });
      // The safe one has the focus, so Enter does no harm.
      const keep = button(no, 'no', {}), go = button(yes, 'yes', { kind: danger ? 'danger' : 'first' });
      (danger ? keep : go).setAttribute('autofocus', '');
      d.append(text, keep, go);
      // It stands apart from the two at the right, so it is not pressed for one of them.
      if (other) { const o = button(other, 'other', {}); o.style.marginRight = 'auto'; keep.before(o); }
      d.addEventListener('closed', (e) => { const { value } = e.detail; d.remove(); answer(other ? value ?? 'no' : value === 'yes'); });
      const from = opener(); document.body.append(d); dress(d, from); d.show();
    });
  }
}

// Anything beside a control: a few fields, a card, an explanation. With `controlled` the app opens it by `show(at)`, and
// a press on what it stands beside is the app's.
export class ProPopover extends ProElement {
  static says = 'A few more settings, beside the control they belong to.';
  static help = { mouse: [['Click', 'Opens it'], ['Esc', 'Closes it'], ['Click the pin', 'Keeps it open, and then its head is dragged', (el) => el.pin]], finger: [['Tap', 'Opens it'], ['Tap outside', 'Closes it']] };
  static props = { for: '', side: 'below', align: 'start', heading: '', label: '', open: false, arrow: false, pin: false, controlled: false };
  static css = [downCss, sheet(`
    :host { display: inline-flex; } .float.pop, .pinned { --pro-quiet-over: var(--pro-sunken); padding: 0; overflow: visible; background: var(--pro-raised); }
    .pinned { ${ruleCss} position: fixed; inset: auto; max-height: calc(var(--pro-seen-height) - 16px); margin: 0; border: 0; color: var(--pro-text); border-radius: calc(var(--pro-radius) + 1px); box-shadow: var(--pro-shadow); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); ${afresh} }
    .hold { display: grid; grid-template-rows: auto minmax(0, 1fr); min-width: min(240u, 90vw); max-height: inherit; } .head { display: flex; align-items: center; min-height: var(--pro-head); padding: 0 4u 0 12u; font-weight: 600; border-bottom: 1px solid var(--rule); } .head span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-right: 8u; } .pinned .head { cursor: grab; touch-action: none; } .pinned .head:active { cursor: grabbing; }
    .head button { display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); color: var(--pro-muted); font-weight: 400; } @hover { .head button:hover { color: var(--pro-text); background: var(--pro-panel); } } .head button[aria-pressed=true] { background: var(--pro-accent); color: var(--pro-on-accent); }
    .in { display: grid; grid-auto-rows: max-content; gap: var(--pro-gap); padding: 8u 12u; overflow: auto; overscroll-behavior: contain; }
    .arrow { position: absolute; width: 10u; height: 10u; background: var(--pro-raised); rotate: 45deg; } [data-side=below] > .arrow { top: -4u; } [data-side=above] > .arrow { bottom: -4u; } [data-side=right] > .arrow { left: -4u; } [data-side=left] > .arrow { right: -4u; } .pinned > .arrow { display: none; }
  `)];
  get anchor() { return this.for ? byId(this, this.for) : this.querySelector('[slot=open]'); }
  build() {
    this.shadowRoot.innerHTML = `<slot name="open"></slot><div class="pinned" popover="manual" role="dialog"></div><div class="hold"><div class="head"><span></span><button class="pin" aria-pressed="false" aria-label="Keep it open">${icon('pin')}</button></div><div class="in" part="body"><slot></slot></div></div><i class="arrow"></i>`;
    this.hold = this.$('.hold'); this.tip = this.$('.arrow'); this.free = this.$('.pinned'); this.id ||= `pro-popover-${Math.round(performance.now() * 1000)}`;
    this.f = float(this, { role: 'dialog', label: this.heading, focus: 'first', className: 'pop', onclose: (how) => { this._how = how; if (how !== 'pinned') this.closed(how); } });
    this.f.el.append(this.hold, this.tip); this.$('slot[name=open]').addEventListener('slotchange', () => this.touch());
    this.hear(document, 'click', (e) => { const a = this.anchor; if (a && !this.controlled && e.composedPath().includes(a) && !e.defaultPrevented) this.toggle(); });
    this.$('.pin').addEventListener('click', () => (this.pinned ? this.unpin() : this.fix()));
    this.f.el.addEventListener('keydown', (e) => this.leave_(e), true);
    this.free.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) { e.preventDefault(); e.stopPropagation(); this.close(); } });
    this.hear(window, 'resize', () => { if (this.pinned) this.stand(this.free.offsetLeft, this.free.offsetTop); });
    const place = this.f.place; this.f.place = (stays) => { place(stays); this.points(); };
    let x = 0, y = 0;
    drag(this.$('.head'), { start: (g) => { x = this.free.offsetLeft; y = this.free.offsetTop; return Boolean(this.pinned) && !g.path.includes(this.$('.pin')); }, move: (g) => this.stand(x + g.dx, y + g.dy), cancel: () => this.stand(x, y) });
    this._ready = true;
  }
  stand(x, y) { Object.assign(this.free.style, { left: `${clamp(x, 0, Math.max(0, innerWidth - this.free.offsetWidth))}px`, top: `${clamp(y, 0, Math.max(0, innerHeight - this.$('.head').offsetHeight))}px` }); }
  get showing() { return this.pinned || this.f.open; }
  toggle() { if (this.pinned) this.close(); else { this.f.toggle(this.anchor); this.opened(); } }
  show(at = this.anchor) { if (at && !this.showing) { this.f.show(at, { leaves: this.controlled && at instanceof Element ? at : null }); this.opened(); } }
  close() { if (this.pinned) { this.free.hidePopover(); this.f.el.append(this.hold, this.tip); this.pinned = false; this.closed('button'); this.anchor?.focus(softly); } else this.f?.close('button'); }
  opened() {
    if (!this.f.open) return;
    this.open = true; this.draw(); this.points();
    focusIn(firstStop(this.$('.in')) ?? this.f.el);
  }
  // A small triangle at the middle of what it belongs to.
  points() {
    if (this.arrow && this.f.open) { const a = this.f.at.getBoundingClientRect?.(), r = this.f.el.getBoundingClientRect(), along = /below|above/.test(this.f.el.dataset.side); if (!a) return; Object.assign(this.tip.style, { left: '', top: '' }); this.tip.style[along ? 'left' : 'top'] = `${clamp((along ? a.x + a.width / 2 - r.x : a.y + a.height / 2 - r.y) - this.tip.offsetWidth / 2, 6, (along ? r.width : r.height) - 16)}px`; }
  }
  // While it is open its focus is that of what stands in it.
  focus(how) { if (!this.showing || inside(deepActive(), this.hold)) super.focus(how); else (firstStop(this.$('.in')) ?? this.hold.parentElement).focus(how); }
  closed(how) { this.open = false; this.draw(); this.emit('closed', { how, value: null }, { bubbles: false }); }
  fix() {
    const r = this.f.el.getBoundingClientRect(), now = deepActive();
    this.pinned = true; this.f.close('pinned'); this.free.append(this.hold, this.tip); this.free.style.width = `${r.width}px`; this.free.showPopover(); this.stand(r.x, r.y);
    this.open = true; this.draw(); now?.focus?.({ preventScroll: true });
  }
  unpin() { const now = deepActive(); this.anchor?.focus(softly); this.free.hidePopover(); this.f.el.append(this.hold, this.tip); this.pinned = false; this.show(); this.draw(); if (inside(now, this.hold)) now.focus(softly); }
  // Tab goes through it, and out of it to what comes after the control.
  leave_(e) {
    if (e.key !== 'Tab') return;
    const all = stops(this.f.el), now = deepActive(), end = e.shiftKey ? now === all[0] || now === this.f.el : now === all.at(-1);
    if (!end) return;
    e.preventDefault(); e.stopPropagation();
    const at = this.anchor ?? this.f.at; this.f.close('outside'); at.focus?.(softly);
    if (!e.shiftKey) { const page = stops(document.body), at = page.indexOf(deepActive()); page[at + 1]?.focus(); }
  }
  draw() {
    if (!this._ready) return;
    const where = `${this.side} ${this.align} ${this.arrow}`; if (where !== this._where) { this._where = where; Object.assign(this.f, { side: this.side, align: this.align, gap: this.arrow ? 8 : 4 }); if (this.f.open) this.f.place(); }
    this.hold.querySelector('.head span').textContent = this.heading; this.hold.querySelector('.head').hidden = !this.heading && !this.pin; this.hold.querySelector('.pin').hidden = !this.pin; this.hold.querySelector('.pin').setAttribute('aria-pressed', Boolean(this.pinned));
    this.tip.hidden = !this.arrow; for (const el of [this.f.el, this.free]) el.setAttribute('aria-label', this.heading || this.label || 'More');
    if (this.open && !this.showing && this.anchor) { this.show(); return; }
    if (!this.open && this.showing) this.close();
    if (this.anchor) says(this.anchor, { 'aria-expanded': this.showing, 'aria-controls': this.id, 'aria-haspopup': 'dialog' });
  }
}

// A question in the place of what was pressed. Around a button it takes the press,
// and asks first; alone it only asks. `answer` says what came of it. With `field` it asks
// for something written, such as a name, and `check` says why that will not do.
export class ProAsk extends ProElement {
  static says = 'Asks before it does what cannot be taken back.';
  static help = { mouse: [['Click the word', 'Does it'], ['Enter', 'Keeps what is written'], ['Esc', 'Leaves it']], finger: [['Tap the word', 'Does it']] };
  static props = { text: 'Are you sure?', yes: 'Delete', no: 'Keep', danger: false, field: '', value: '' };
  static css = sheet(`
    :host { display: inline-flex; min-width: 0; max-width: 100%; vertical-align: top; } /* A question without the room for all of its words has them on lines of their own, but for one in a list, whose lines are all as high. */ .q { display: flex; flex-wrap: var(--ask-lines, wrap); align-items: center; gap: var(--pro-gap); min-width: 0; min-height: var(--pro-row); } .t { flex: 1 1 auto; min-width: 0; margin-right: 4u; overflow: hidden; text-overflow: ellipsis; white-space: var(--ask-lines, normal); } .both { flex: none; display: flex; gap: var(--pro-gap); }
    :host([field]:not([field=""])) { flex-direction: column; } :host([field]:not([field=""])) .q { flex-wrap: nowrap; } input { flex: 1 1 140u; min-width: 64u; width: 140u; height: var(--pro-row); padding: 0 6u 1px; border: 1px solid var(--pro-edge); border-radius: var(--pro-radius); background: var(--pro-field); color: inherit; font: max(var(--pro-text-size), var(--pro-type-size))/var(--pro-leading) var(--pro-font); text-overflow: ellipsis; -webkit-user-select: text; user-select: text; } input::selection { background: var(--pro-accent); color: var(--pro-on-accent); } input:focus { outline: none; border-color: var(--pro-accent); box-shadow: 0 0 0 1px var(--pro-accent); } input::placeholder { color: var(--pro-muted); opacity: 1; text-overflow: ellipsis; } input[aria-invalid=true] { border-color: var(--pro-danger); box-shadow: 0 0 0 1px var(--pro-danger); }
    .not { display: flex; gap: 4u; width: 0; min-width: 100%; padding-top: 4u; line-height: 1.35; font-size: var(--pro-label-size); color: var(--pro-danger); } .not .icon { flex: none; width: 12u; height: 12u; margin-top: 1u; }
  `);
  // `check(text)` gives the refusal, at once or later, or nothing when it is well.
  get text_() { return this.$('input').value.trim(); }
  build() {
    this.shadowRoot.innerHTML = '<slot></slot><div class="q" role="alertdialog" hidden><span class="t"></span><input type="text" autocomplete="off" spellcheck="false" aria-describedby="not"><span class="both"><pro-button class="no"></pro-button><pro-button class="yes"></pro-button></span></div><div class="not" id="not" role="alert" hidden></div>';
    const q = this.$('.q'), slot = this.$('slot'), input = this.$('input');
    for (const type of ['input', 'change']) input.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'input') this.refuse(''); });
    slot.addEventListener('click', (e) => { if (e.target.disabled) return; e.preventDefault(); e.stopImmediatePropagation(); this.ask(); }, true);
    this.$('.yes').addEventListener('click', (e) => { e.stopPropagation(); this.answer(true); }); this.$('.no').addEventListener('click', (e) => { e.stopPropagation(); this.answer(false); });
    // The second of two quick presses on what asks lands on the question, and takes the focus from nothing.
    q.addEventListener('mousedown', (e) => { if (!e.composedPath().some((n) => n === input || n.localName === 'pro-button')) e.preventDefault(); });
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); this.answer(false); }
      if (e.target === input) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.answer(true); } if (e.key !== 'Tab') keeps(e, this); return; }
      const d = { ArrowLeft: '.no', ArrowRight: '.yes' }[e.key]; if (d) { e.preventDefault(); this.$(d).focus(); }
      if (e.key !== 'Tab') keeps(e, this);
    });
    // Forgotten, it takes itself back.
    q.addEventListener('focusout', () => { clearTimeout(this._idle); this._idle = setTimeout(() => this.asking && (!this.field || input.value === this.value) && this.answer(false), 8000); }); q.addEventListener('focusin', () => clearTimeout(this._idle));
  }
  connectedCallback() { super.connectedCallback(); if (!this.children.length) this.ask(); }
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._idle); }
  ask() { this.asking = true; this.$('input').value = this.value; this.refuse(''); this.draw(); if (this.field) this.$('input').select(); this.$(this.field ? 'input' : this.danger ? '.no' : '.yes').focus(softly); }
  refuse(why) { this.no_ = why; const el = this.$('.not'); el.hidden = !why; el.innerHTML = why ? `${signOf('warning')}<span>${esc(why)}</span>` : ''; this.$('input').setAttribute('aria-invalid', Boolean(why)); }
  async answer(yes) {
    if (!this.asking) return;
    const value = this.text_;
    if (yes && this.field) {
      let why = this.check?.(value) ?? (value ? '' : 'Nothing is written yet');
      if (why?.then) { this.$('.yes').busy = true; why = await why; this.$('.yes').busy = false; if (!this.asking || value !== this.text_) return; }
      if (why) { this.refuse(why); this.$('input').focus(); return; }
    }
    this.asking = false; this.draw(); clearTimeout(this._idle);
    if (this.children.length) (stops(this)[0] ?? this).focus(softly);
    this.emit('answer', this.field ? { yes, value } : { yes });
  }
  draw() {
    const { field } = this, input = this.$('input'), q = this.$('.q'); this.$('slot').hidden = Boolean(this.asking); q.hidden = !this.asking; if (!this.asking) this.$('.not').hidden = true;
    this.$('.t').textContent = this.text; this.$('.t').hidden = Boolean(field); input.hidden = !field; input.placeholder = field; input.setAttribute('aria-label', field); q.setAttribute('role', field ? 'group' : 'alertdialog'); q.setAttribute('aria-label', field || this.text);
    const yes = this.$('.yes'), no = this.$('.no'); for (const [b, words] of [[yes, this.yes], [no, field ? '' : this.no]]) if (b.textContent !== words) b.textContent = words; yes.kind = this.danger ? 'danger' : 'plain';
    // Beside a field a cross closes it, after the verb.
    no.icon = field ? 'close' : ''; no.label = field ? 'Cancel' : ''; if ((no.nextElementSibling === yes) === Boolean(field)) { if (field) yes.after(no); else yes.before(no); }
  }
}
ProDialog.define('pro-dialog'); ProPopover.define('pro-popover'); ProAsk.define('pro-ask');
