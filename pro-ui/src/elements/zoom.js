// How far a timeline is zoomed, in three cells: out, how far, in. The number is the way
// back to all of it. It holds nothing itself, so nothing it does is a step to undo.
import { ProElement, sheet, named } from '../core/element.js';
import { icon } from '../core/icons.js';
import { roving } from '../core/roving.js';
import { tell } from '../core/text.js';
import { beside } from '../core/tree.js';

export class ProZoom extends ProElement {
  static says = 'How far the timeline is zoomed, and the way back to all of it.';
  static help = { mouse: [['Click − or +', 'Zooms about the playhead'], ['Click the number', 'Shows all of it']], finger: [['Tap − or +', 'Zooms about the playhead'], ['Tap the number', 'Shows all of it']] };
  static props = { for: '', label: 'Zoom' };
  static css = sheet(`
    :host { display: inline-flex; flex: none; vertical-align: top; } .box { display: flex; height: var(--pro-row); border-radius: var(--pro-radius); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); }
    button { --beyond: calc((var(--pro-row) - var(--pro-grip)) / 2 - 1px) 0; display: grid; place-items: center; min-width: max(var(--pro-row), var(--pro-least)); border-radius: var(--pro-radius); touch-action: manipulation; } .now { min-width: calc(6ch + 8u); border-radius: 0; border: solid var(--pro-edge); border-width: 0 1px; font: var(--pro-number-size)/1 var(--pro-figures); }
    svg { width: 12u; height: 12u; } button:not([aria-disabled=true]):active { background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-edge); } @hover { button:not([aria-disabled=true]):hover { box-shadow: inset 0 0 0 1px var(--pro-text); } }
    :is(.less, .more)[aria-disabled=true] { color: var(--pro-off); } .now[aria-disabled=true] { color: var(--pro-muted); }
  `);
  build() {
    this.shadowRoot.innerHTML = `<div class="box" role="group"><button class="less" data-pro-tip="Zoom out||zoom-out">${icon('minus')}</button><button class="now" data-pro-tip="Show all of it||zoom-all"></button><button class="more" data-pro-tip="Zoom in||zoom-in">${icon('plus')}</button></div>`;
    const [less, now, more] = this.shadowRoot.querySelectorAll('button');
    for (const [b, does] of [[less, (tl) => tl.zoomStep(-1)], [now, (tl) => tl.fit()], [more, (tl) => tl.zoomStep(1)]]) {
      b.addEventListener('click', () => { const why = b._why; if (why) { tell(why); this.emit('refused', { why }); } else if (this._tl) does(this._tl); });
    }
    this.walk = roving(this.$('.box'), { items: () => [less, now, more], down: false, across: true, type: false });
    this._follow = (e) => { if (e.detail !== 'time') this.touch(); };
  }
  disconnectedCallback() { super.disconnectedCallback(); this._tl?.removeEventListener('view', this._follow); this._tl = null; }
  draw() {
    const tl = this.isConnected ? beside(this) : null;
    if (tl !== this._tl) { this._tl?.removeEventListener('view', this._follow); this._tl = tl; tl?.addEventListener('view', this._follow); }
    // Once is all of it, as wide as the timeline is now.
    const by = tl?.view ? tl.zoom / tl.whole : 0, near = (a) => Math.abs(tl.zoom - a) < a * 0.001, none = !tl?.view && 'There is no timeline', text = none ? '–' : `${by < 9.95 ? Number(by.toFixed(by < 0.1 ? 2 : 1)) : Math.round(by)}×`;
    const set = (part, name, why) => { const b = this.$(part); b.setAttribute('aria-label', name); b.setAttribute('aria-disabled', Boolean(why)); if (why) b.setAttribute('aria-description', why); else if (b._why) b.removeAttribute('aria-description'); b._why = why; b.dataset.proTip = [b.dataset.proTip.split('|')[0], why || '', b.dataset.proTip.split('|')[2]].join('|'); };
    set('.less', 'Zoom out', none || (near(tl.least) && 'It goes no further out')); set('.more', 'Zoom in', none || (near(tl.most) && 'It goes no further in')); set('.now', none ? 'Show all of it' : `${text.replace('×', ' times')}, show all of it`, none || (near(tl.whole) && 'All of it is in view'));
    this.$('.now').textContent = text; this.$('.box').setAttribute('aria-label', named(this)); this.walk.sync();
  }
}
ProZoom.define('pro-zoom');
