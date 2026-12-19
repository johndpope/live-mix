// A panel that is at the side of the work, or over it.
import { ProElement, downCss, sheet, named } from '../core/element.js';
import { drag } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { onlyShown, opener, refocus } from '../core/press.js';
import { byId, deepActive, inside } from '../core/tree.js';
import { firstStop, leads, mirror } from './helpers.js';

// Whether the window is narrower than this. Asked as the sheet asks: while a phone lays a page
// out, its window has other sizes than the page, and says nothing when that is over.
export const narrower = (px) => matchMedia(`(max-width: ${px - 0.02}px)`).matches;

// What may stand in it without a pane around it.
const ALONE = 'p, label, pro-row, pro-group, pro-button, pro-switch, pro-check, pro-options, pro-segment, pro-select, pro-slider, pro-fader, pro-field, pro-knob, pro-text, pro-search, pro-chip, pro-colour, pro-value, pro-progress';

// Its head is only there over the work: at the foot it has several heights, at a side it only goes.
const low = (el) => el.getAttribute('over') === 'bottom', aside = (el) => el.hasAttribute('over') && !low(el);

// What is chosen in what `for` names, by its own name and by that of its lane. Where there is more than one to choose in, the one where something was chosen last is asked first.
const chosenFor = (el) => {
  const of = el.for.split(/\s+/).map((id) => byId(el, id)).filter(Boolean), was = el._of;
  if (of.length !== was.length || of.some((x, i) => x !== was[i])) { el._of = of; el._eye.disconnect(); for (const x of of) el._eye.observe(x, { subtree: true, childList: true, attributes: true, attributeFilter: ['selected'] }); }
  const at = [of.find((x) => x === el._last), ...of].map((x) => x?.querySelector('[selected]')).find(Boolean);
  return at ? [at.label, at.closest('pro-lane')?.label] : [];
};

// What its head says, and what a button that opens it says. It turns to the page it opens at, and to another when
// something else is chosen: in between it stays where a person left it.
const called = (el) => {
  if (!el.labelPage) return [el.label];
  const tabs = el.querySelector(':scope > pro-tabs'), pages = tabs?.pages ?? [], over = el.hasAttribute('over'), says = (p) => (p ? el.labelPage.replace('{page}', () => p.dataset.label ?? p.getAttribute('tab')) : el.label);
  const chosen = chosenFor(el), its = pages.find((p) => chosen.includes(p.dataset.label)) ?? pages.find((p) => says(p) === el.label);
  if (over && el.open && its && (!el._was || its !== el._its)) tabs.value = its.getAttribute('tab');
  el._its = its;
  return [says(over && !el.open ? its : pages.find((p) => p.getAttribute('tab') === tabs.value)), says(its)];
};

// What stands beside the work in a wide window, and comes over it in a narrow
// one: from below where the window stands upright, in a corner of it on an iPad,
// so the picture above stays whole, and from the side where it lies. The work
// stays in use behind it. Its head is dragged: taller, lower, or away.
// A button with `data-pro-opens="its-id"` opens and closes it.
// With `label-page="{page} settings"` it is called by the page of its tabs that is shown, and the
// button by the page it opens at over the work: the one with the name of what is chosen in what `for`
// names, and where none has that, the one by which it is called what `label` says.
export class ProDrawer extends ProElement {
  static says = 'A panel beside the work. In a narrow window it comes over it.';
  static help = { mouse: [['Drag its head', 'Taller, lower or away', low], ['Drag its head', 'Puts it away', aside], ['Esc', 'Puts it away', (el) => el.hasAttribute('over')]], finger: [['Drag its head', 'Taller, lower or away', low], ['Tap its head', 'The next height', low], ['Drag its head', 'Puts it away', aside]] };
  static props = { label: '', labelPage: '', for: '', open: false, below: 900, side: 'right', stops: '46 90' };
  static css = [downCss, sheet(`
    :host { display: block; min-width: 0; min-height: 0; overflow: auto; }
    .top { display: none; } .in { display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; align-content: start; } /* One child has the whole height, and scrolls in itself. */ .in.one { height: 100%; grid-auto-rows: minmax(0, 1fr); } /* A pane has its own room at its sides, and controls that stand here by themselves have it from here. */ .in.loose { height: auto; grid-auto-rows: max-content; gap: var(--pro-gap); padding: 8u 10u; }
    :host([over]) { position: fixed; inset: auto; margin: 0; border: 0; padding: 0; display: none !important; flex-direction: column; overflow: hidden; background: var(--pro-panel); box-shadow: var(--pro-shadow); }
    :host([over]:popover-open) { display: flex !important; }
    :host([over]) .top { position: relative; flex: none; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; height: 40u; padding: 0 4u 0 10u; font-weight: 600; border-bottom: 1px solid var(--pro-line); cursor: grab; touch-action: none; }
    .label-text { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .close { width: var(--pro-row); height: var(--pro-row); display: grid; place-items: center; border-radius: var(--pro-radius); color: var(--pro-muted); } @hover { .close:hover { color: var(--pro-text); background: var(--pro-raised); } }
    :host([over]) .in { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
    :host([over=bottom]) { left: 0; right: 0; bottom: 0; width: auto; height: calc(var(--tall) * 1dvh + var(--pro-safe-bottom) - env(safe-area-inset-bottom, 0px)); max-width: none; max-height: calc(100dvh - var(--pro-safe-top) - 8px); border-radius: 10u 10u 0 0; padding-bottom: var(--pro-safe-bottom); }
    @media (min-width: 600px) { :host([over=bottom]) { width: min(300u, 88vw); } :host([over=bottom][data-pro-side=left]) { right: auto; } :host([over=bottom]:not([data-pro-side=left])) { left: auto; } }
    :host([over=bottom]) .top::before { content: ""; position: absolute; left: calc(50% - 18px); top: 5px; width: 36px; height: 4px; border-radius: 2px; background: var(--pro-edge); }
    :host(:is([over=left], [over=right])) { top: 0; bottom: 0; height: auto; max-height: none; width: min(300u, 88vw); padding: var(--pro-safe-top) 0 var(--pro-safe-bottom); } :host([over=left]) { left: 0; padding-left: var(--pro-safe-left); } :host([over=right]) { right: 0; padding-right: var(--pro-safe-right); }
  `)];
  build() {
    this.shadowRoot.innerHTML = `<div class="top"><span class="label-text"></span><button class="close" aria-label="Close">${icon('close')}</button></div><div class="in"><slot></slot></div>`;
    this.$('slot').addEventListener('slotchange', () => { const all = [...this.children], { classList } = this.$('.in'); classList.toggle('one', all.length === 1); classList.toggle('loose', all.length > 0 && all.every((c) => c.matches(ALONE))); this.touch(); });
    this.addEventListener('choose', (e) => { if (e.target.parentElement === this) this.touch(); }); // Another of its pages is shown.
    this._of = []; this._eye = new MutationObserver((all) => { const at = all.findLast((m) => m.target.selected)?.target; if (at) this._last = this._of.find((x) => x.contains(at)); this.touch(); });
    this.during(() => () => { this._eye.disconnect(); this._of = []; this._last = null; });
    const stops = () => this.stops.split(' ').map(Number);
    this.tall = stops()[0];
    this.hear(window, 'resize', () => this.touch());
    let from, at, time, speed, way;
    drag(this.$('.top'), {
      start: (g) => {
        if (g.path.includes(this.$('.close'))) return false;
        way = this.getAttribute('over'); from = way === 'bottom' ? this.offsetHeight : 0; at = from; time = g.event.timeStamp; speed = 0;
        return undefined;
      },
      move: (g) => {
        const step = way === 'bottom' ? -g.stepY : g.stepX * (way === 'left' ? 1 : -1), now = g.event.timeStamp;
        speed = step / Math.max(1, now - time); time = now; at += step;
        if (way === 'bottom') this.style.height = `${at}px`; else this.style.translate = `${Math.min(0, at) * (way === 'left' ? 1 : -1)}px`;
      },
      // Where it would come to rest decides, so a flick is enough.
      end: () => {
        this.style.height = this.style.translate = '';
        const to = at + speed * 200;
        if (way !== 'bottom') { if (to < -this.offsetWidth / 3) this.close(null, 'outside'); return; }
        const h = to / innerHeight * 100, all = [0, ...stops()], stop = all.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a));
        if (stop) this.tall = stop; else this.close(null, 'outside');
        this.draw();
      },
      cancel: () => { this.style.height = this.style.translate = ''; },
      click: () => { if (way === 'bottom') { const all = stops(); this.tall = all[(all.indexOf(this.tall) + 1) % all.length]; this.draw(); } },
    });
    this.$('.close').addEventListener('click', () => this.close());
    this.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && this.hasAttribute('over')) { if (onlyShown(this)) { e.preventDefault(); e.stopPropagation(); } this.close(null, 'escape'); } });
  }
  show() { this.open = true; this.draw(); }
  // Over the work the first thing in it has the focus, and not the cross in its head.
  focus(how) { if (!this.hasAttribute('over') || !leads(this, this.$('.in'), how, firstStop(this.$('.in')))) super.focus(how); }
  close(value = null, how = 'button') { if (!this.open) return; this._ended = { how, value }; this.open = false; this.draw(); }
  place() {
    const over = !narrower(this.below) ? null : matchMedia('(max-width: 599.98px), (orientation: portrait)').matches ? 'bottom' : this.side;
    if (over === this.getAttribute('over')) return;
    if (over) { this.setAttribute('over', over); this.popover = 'manual'; } else { this.removeAttribute('over'); this.removeAttribute('popover'); }
  }
  draw() {
    this.place(); mirror(this, 'side');
    const [name, opens] = called(this); this.$('.label-text').textContent = name; this.setAttribute('role', 'region'); this.setAttribute('aria-label', opens ? name : named(this));
    this.style.setProperty('--tall', this.tall);
    if (this.hasAttribute('over') && this.open !== this.matches(':popover-open')) {
      if (this.open) for (const d of this.getRootNode().querySelectorAll('pro-drawer[open]')) if (d !== this && d.getAttribute('over') === this.getAttribute('over')) d.close(null, 'outside');
      // Whoever was in it goes back to what opened it.
      const had = !this.open && inside(deepActive(), this), by = this._by; this._by = this.open ? opener() : null;
      this[this.open ? 'showPopover' : 'hidePopover']();
      if (had && by?.isConnected) refocus(by);
    }
    for (const r of new Set([this.getRootNode(), document])) for (const b of r.querySelectorAll?.(`[data-pro-opens="${this.id}"]`) ?? []) if (byId(b, this.id) === this) { b.setAttribute('aria-expanded', this.open); if ('on' in b) b.on = this.open; if (opens && 'showLabel' in b && !b.textContent.trim()) b.label = opens; }
    if (this._was && !this.open) this.emit('closed', this._ended ?? { how: 'button', value: null }, { bubbles: false });
    this._was = this.open; this._ended = null;
  }
}
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const b = e.composedPath().find((n) => n.dataset?.proOpens), d = b && byId(b, b.dataset.proOpens);
  if (d) d.open = !d.open;
});

ProDrawer.define('pro-drawer');
