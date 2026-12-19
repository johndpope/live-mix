// The way in, and back out again: a sequence opened inside another, a folder in a folder.
import { ProElement, downCss, sheet, esc, named, setHtml } from '../core/element.js';
import { icon } from '../core/icons.js';
import { roving } from '../core/roving.js';
import { middleCut } from '../core/text.js';
import { shows } from './helpers.js';
import { choices, lead } from './lines.js';
import './press.js';

// `<option value="cut">Main cut</option>` for each, the outermost first. The last is
// where it is now. With less room the names between go into a menu, those farthest
// out first, then the outermost, and at last the name of where it is is cut. In a bar
// they go into the bar's own menu, so there is one '…', and the outermost goes first: no gap is
// left between two names.
export class ProTrail extends ProElement {
  static says = 'Where this is, and the way back out.';
  static help = { mouse: [['Click a name', 'Goes back to it'], ['Click …', 'The names there is no room for', (el) => shows(el, '.more')]], finger: [['Tap a name', 'Goes back to it'], ['Tap …', 'The names there is no room for', (el) => shows(el, '.more')]] };
  static props = { label: 'Where this is' };
  static css = [downCss, sheet(`
    :host { display: block; min-width: 0; } ol { display: flex; align-items: center; min-width: 0; margin: 0; padding: 0; list-style: none; } li { flex: none; display: flex; align-items: center; min-width: 0; white-space: nowrap; } li:last-child { flex: 0 1 auto; }
    li > .icon { flex: none; width: 12u; height: 12u; color: var(--pro-muted); } .first > .icon { display: none; } button, .now { display: flex; align-items: center; gap: 4u; height: var(--pro-row); min-width: 0; padding: 0 6u; border-radius: var(--pro-radius); } button { justify-content: center; min-width: var(--pro-row); color: var(--pro-muted); --pro-ring-offset: -2px; } @hover { button:hover { background: var(--pro-raised); color: var(--pro-text); } }
    .now { font-weight: 600; } .now span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  `)];
  build() {
    this.shadowRoot.innerHTML = '<ol></ol>'; this.setAttribute('role', 'navigation');
    // In the frame after it: what is left out changes how wide it is in a bar.
    let asked = 0; this._size = new ResizeObserver(() => { asked ||= requestAnimationFrame(() => { asked = 0; this.fit(); }); });
    new MutationObserver(() => this.touch()).observe(this, { childList: true, subtree: true, characterData: true, attributeFilter: ['value', 'data-icon'] });
    this.$('ol').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.slot !== 'open') this.emit('pick', { value: b.value }); });
    this.walk = roving(this.$('ol'), { items: () => [...this.shadowRoot.querySelectorAll('li:not([hidden]) button')], across: true, down: false, ends: true });
  }
  // As wide as its words, it cannot see by itself that there is more room again.
  connectedCallback() { super.connectedCallback(); for (const el of [this, this.parentElement]) if (el) this._size.observe(el); }
  disconnectedCallback() { super.disconnectedCallback(); this._size.disconnect(); }
  draw() {
    this.names = choices(this); this.setAttribute('aria-label', named(this));
    const last = this.names.length - 1, next = icon('chevron');
    setHtml(this.$('ol'), this.names.map((o, i) => `<li${i ? '' : ' class="first"'}>${next}${i < last ? `<button value="${esc(o.value)}">${lead(o)}${esc(o.label)}</button>` : `<span class="now" aria-current="page">${lead(o)}<span></span></span>`}</li>`).join(''));
    const li = document.createElement('li'); li.className = 'more'; li.hidden = true; li.innerHTML = `${next}<pro-menu label="The names between"><button slot="open" aria-label="The names between">…</button></pro-menu>`;
    this.$('ol').firstChild?.after(li);
    this.fit();
  }
  fit() {
    const ol = this.$('ol'), all = [...ol.children].filter((li) => !li.matches('.more')), more = this.$('.more'); if (!more || !this.clientWidth) return;
    const bar = this.closest('pro-bar'), taken = Boolean(bar?.gathers?.(this));
    for (const li of all) li.hidden = false; more.hidden = true; const now = this.$('.now span'), name = this.names.at(-1).label; now.textContent = name; all.at(-1).style.flex = 'none';
    const gone = [], outer = all.slice(taken ? 0 : 1, -1); if (!taken && all.length > 1) outer.push(all[0]);
    for (const li of outer) { if (ol.scrollWidth <= this.clientWidth) break; li.hidden = true; more.hidden = taken; gone.push(all.indexOf(li)); }
    gone.sort((a, b) => a - b); more.classList.toggle('first', gone.includes(0)); all.at(-1).style.flex = '';
    for (const i of this.shadowRoot.querySelectorAll('pro-item')) i.remove();
    if (taken) bar.gathers(this, gone.map((i) => { const { label, value, icon: sign } = this.names[i]; return { group: this.label, textContent: label, icon: sign, click: () => this.emit('pick', { value }) }; }));
    else more.lastChild.insertAdjacentHTML('beforeend', gone.map((i) => `<pro-item value="${esc(this.names[i].value)}" icon="${esc(this.names[i].icon)}">${esc(this.names[i].label)}</pro-item>`).join(''));
    middleCut(now, name); this.walk.sync();
  }
}
ProTrail.define('pro-trail');
