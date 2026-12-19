// Several panes in one place, and the bar that says which.
import { ProElement, downCss, sheet, esc, named, setHtml } from '../core/element.js';
import { putIn } from '../core/children.js';
import { carrying } from '../core/drop.js';
import { drag } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { nextOf } from '../core/roving.js';
import { edgeScroll, sideways } from '../core/scroll.js';
import { middleCut, tell } from '../core/text.js';
import { down } from '../core/tint.js';
import { rename } from '../core/rename.js';
import { clamp } from '../core/value.js';
import { mirror, units, writes } from './helpers.js';
import { may, ownWords } from './lines.js';
import './state.js';

// `<div tab="mix" data-label="Mix" data-icon="sound" data-count="3">`. A tab is
// known by its value, so its words may change. Beside `data-label` and `data-icon`
// there are data-count, data-dot, data-level (0 to 1), data-state, data-busy,
// data-why with `disabled`, data-closes and data-rename. A drawing of the page's own
// stands beside the pages, as `<svg slot="icon-mix">`. Any other `data-` word of a page
// is the app's own for its tab, and stands on that too.
const { their, give } = ownWords(['label', 'icon', 'count', 'dot', 'level', 'state', 'busy', 'why', 'closes', 'rename']);
export class ProTabs extends ProElement {
  static says = 'Several panes in one place. The chosen one is underlined.';
  static help = { mouse: [['Click', 'Opens it'], ['← →', 'The next one'], ['Drag', 'Moves it, where they have an order']], finger: [['Tap', 'Opens it'], ['Slide the bar', 'Shows the others']] };
  static props = { value: '', label: '', none: false, side: '', icons: false, named: '', adds: false, order: false, manual: false, alone: false, controlled: false };
  static css = [downCss, sheet(`
    :host { display: flex; flex-direction: column; min-height: 0; min-width: 0; background: var(--pro-panel); }
    .top { position: relative; flex: none; display: flex; align-items: center; height: var(--pro-first); background: linear-gradient(var(--pro-line), var(--pro-line)) bottom / 100% 1px no-repeat; min-width: 0; } .bar { --beyond: 0px; flex: 0 1 auto; min-width: 0; display: flex; gap: 2u; height: 100%; padding: 0 4u; overflow: auto hidden; scrollbar-width: none; } .bar::-webkit-scrollbar { display: none; }
    .tab { position: relative; flex: none; display: flex; align-items: center; gap: 6u; height: 100%; padding: 0 10u; color: var(--pro-muted); touch-action: pan-x pan-y; border-radius: var(--pro-radius); --pro-ring-offset: -2px; } @hover { .tab:hover { color: var(--pro-text); } }
    .tab[aria-selected=true] { color: var(--pro-text); } .tab[aria-selected=true]::before { content: ""; position: absolute; inset: auto 0 0; height: 2px; background: var(--pro-accent); } .w { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); max-width: 200u; overflow: hidden; white-space: nowrap; } .w::after { content: attr(data-w); visibility: hidden; height: 0; font-weight: 600; } .tab[aria-selected=true] .w { font-weight: 600; }
    /* A name that is typed has room for a new one from the start, and gets more as it grows. */ .w:has(.rename) { min-width: 80u; } .w:has(.rename)::after { content: attr(data-typed); padding: 0 6px; font: var(--pro-type-size)/1 var(--pro-font); }
    .tab[aria-disabled=true] { color: var(--pro-off); } .tab.over { background: var(--pro-raised); } .tab.moves { opacity: .45; } .count { font-size: var(--pro-hint-size); font-weight: 400; color: var(--pro-muted); } .dot { width: 6u; height: 6u; border-radius: 50%; background: var(--pro-accent); } .level { width: 3u; height: 14u; border-radius: 2u; background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-line); overflow: hidden; } .level i { display: block; height: 100%; background: var(--pro-good); transform-origin: bottom; }
    .x { display: grid; place-items: center; width: 20u; height: 20u; margin-right: -6u; border-radius: var(--pro-radius); visibility: hidden; color: var(--pro-muted); position: relative; } .x::after { content: ""; position: absolute; inset: -12u -4u -12u -6u; } .x .icon { width: 12u; height: 12u; } .tab[aria-selected=true] .x, .tab:focus-visible .x { visibility: visible; } @hover { .tab:hover .x { visibility: visible; } .x:hover { background: var(--pro-raised); color: var(--pro-text); } } .x:active { ${down} } @media (pointer: coarse) { .x { visibility: visible; } }
    .all.only .w { display: none; } ::slotted([slot^=icon-]) { flex: none; width: var(--pro-icon); height: var(--pro-icon); pointer-events: none; }
    /* Only the chosen one has its words, which stand clear of its drawing at any width. How near all of them stand is from 0 to 1, and as far apart as elsewhere at 1. */
    .one .bar { --far: var(--near, 1); gap: calc(2u * var(--far)); padding: 0 calc(2u + 2u * var(--far)); } .one .tab { justify-content: center; min-width: var(--pro-grip); gap: calc(2u + 4u * var(--far)); padding: 0 calc(2u + 8u * var(--far)); } .one:not(.only) .tab[aria-selected=true] { gap: calc(4u + 2u * var(--far)); } .one .w { display: block; text-overflow: ellipsis; } .one .w::after { content: none; } .one .drawn:not([aria-selected=true]) .w { display: none; }
    .face { position: absolute; visibility: hidden; font-style: normal; font-weight: 600; }
    .to { position: absolute; top: 4u; bottom: 4u; width: 2px; margin-left: -1px; background: var(--pro-accent); pointer-events: none; }
    .go, .add { flex: none; display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); color: var(--pro-muted); } @hover { :is(.go, .add):hover { color: var(--pro-text); background: var(--pro-raised); } } .go:disabled { color: var(--pro-off); background: none; } .end { margin-left: auto; display: flex; align-items: center; gap: 2u; padding: 0 4u; flex: none; }
    .tab.cut { opacity: 0; } .bar.scrolls .tab { transition: opacity var(--pro-quick); }
    /* A page has the whole height, for what fills it, and scrolls in itself, so each keeps its place. */ .in { min-height: 0; min-width: 0; overflow: auto; flex: 1; display: grid; grid-template: 100% / minmax(0, 1fr); } ::slotted(:is(div, section, article, form, ul, ol)[tab]) { overflow: auto; align-content: start; } ::slotted([hidden]) { display: none !important; } :is(.shut, .alone) .in { display: none; } .all { display: contents; }
    :host([data-pro-side=left]) { flex-direction: row; } :host([data-pro-side=right]) { flex-direction: row-reverse; } :host([data-pro-side]) .top { flex-direction: column; width: auto; height: auto; background: none; border: 0; border-right: 1px solid var(--pro-line); } :host([data-pro-side=right]) .top { border-right: 0 !important; border-left: 1px solid var(--pro-line) !important; } :host([data-pro-side]) .bar { flex-direction: column; height: auto; padding: 4u 0; overflow: hidden auto; }
    :host([data-pro-side]) .tab { flex-direction: column; justify-content: center; gap: 2u; min-width: 56u; height: auto; min-height: var(--pro-grip); padding: 6u; font-size: var(--pro-hint-size); line-height: 1.2; } :host([data-pro-side=left]) .tab[aria-selected=true]::before { inset: 0 auto 0 0; width: 2px; height: auto; } :host([data-pro-side=right]) .tab[aria-selected=true]::before { inset: 0 0 0 auto; width: 2px; height: auto; } :host([data-pro-side]) .only .tab { min-width: 0; width: 40u; height: 40u; } :host([data-pro-side]) .one .tab { width: 64u; min-height: 40u; } :host([data-pro-side]) .one .w { max-width: 100%; } :host([data-pro-side]) .tab :is(.count, .dot) { position: absolute; top: 4u; left: calc(50% + 8u); } :host([data-pro-side]) .end { margin: auto 0 0; flex-direction: column; padding: 4u; }
  `)];
  get pages() { return [...this.children].filter((c) => c.hasAttribute('tab')); }
  get values() { return this.pages.map((p) => p.getAttribute('tab')); }
  get handled() { return this.values; }
  build() {
    this.shadowRoot.innerHTML = `<div class="all"><div class="top"><div class="bar" role="tablist"></div><button class="add" aria-label="Add" hidden>${icon('plus')}</button><div class="to" hidden></div><div class="end"><slot name="end"></slot></div><i class="face" aria-hidden="true">m</i></div><div class="in"><slot></slot></div></div>`;
    // A press that may become a drag is held by the bar, so what lies under it is asked for.
    const bar = this.bar = this.$('.bar'), under = (e) => (e.target === bar ? this.shadowRoot.elementFromPoint(e.clientX, e.clientY) : e.target), of = (e) => under(e)?.closest('.tab');
    this.tabs = new Map(); bar.addEventListener('slotchange', () => this.touch());
    bar.addEventListener('click', (e) => { const b = of(e); if (!b) return; if (under(e).closest('.x')) this.close(b.value); else this.choose(b.value); });
    bar.addEventListener('auxclick', (e) => { const b = of(e); if (b && e.button === 1 && this.page(b.value).dataset.closes !== undefined) { e.preventDefault(); this.close(b.value); } });
    bar.addEventListener('dblclick', (e) => { const b = of(e); if (b) this.rename(b.value); });
    bar.addEventListener('keydown', (e) => this.key(e));
    this.$('.add').addEventListener('click', () => this.emit('add'));
    this.ends = sideways(bar, () => [...this.tabs.values()], () => { const all = [...this.tabs.values()], some = all.some((b) => this.whole(b)); for (const b of all) b.classList.toggle('cut', some && !this.whole(b)); });
    // What may stand at the end takes no room while nothing does.
    const end = this.$('[name=end]'), ends = () => { end.parentElement.hidden = !end.assignedElements().length; }; end.addEventListener('slotchange', ends); ends();
    // Room is made anew in another face too, whose letters are as wide as that of one that is not seen.
    const sizes = new ResizeObserver(() => this.fit()); sizes.observe(this.$('.top')); sizes.observe(this.$('.face'));
    this.$('slot:not([name])').addEventListener('slotchange', () => this.touch());
    new MutationObserver((l) => { if (l.some((m) => m.target.parentElement === this && m.attributeName !== 'hidden')) this.touch(); }).observe(this, { attributes: true, subtree: true, attributeFilter: ['tab', 'data-label', 'data-icon', 'data-count', 'data-dot', 'data-level', 'data-state', 'data-busy', 'data-why', 'data-closes', 'data-rename', 'disabled'] });
    this.marks = new MutationObserver((l) => { if (l.some((m) => their(m.attributeName))) this.touch(); });
    this.moves(); this.opens();
  }
  page(v) { return this.pages.find((p) => p.getAttribute('tab') === v); }
  off(v) { return this.page(v)?.hasAttribute('disabled'); }
  choose(v) {
    if (this.off(v)) { this.emit('refused', { why: this.page(v).dataset.why ?? '' }); return; }
    // A press on the chosen one puts the pane away, where that is allowed.
    const to = v === this.value && this.none ? '' : v;
    if (to === this.value) return;
    this._hold = undefined; if (!may(this, this.value, to)) { this.touch(); return; }
    this.value = to; this.emit('choose', { value: to });
  }
  close(v) {
    const all = this.values, i = all.indexOf(v), next = all.slice(i + 1).find((x) => !this.off(x)) ?? all.slice(0, i).findLast((x) => !this.off(x)) ?? '', had = this.shadowRoot.activeElement;
    if (!this.emit('close-tab', { value: v, next }, { asks: true })) return;
    if (this.value === v && next && may(this, v, next)) { this.value = next; this.emit('choose', { value: next }); }
    // The app takes the page away. The focus goes to its neighbour, then or now.
    if (had) { this.tabs.get(next)?.focus(); this._next = next; }
  }
  rename(v) {
    const page = this.page(v), b = this.tabs.get(v);
    if (page?.dataset.rename === undefined) return;
    const w = b.querySelector('.w'), grow = () => { w.dataset.typed = field.value; this.fit(v); };
    const field = rename(b, w, { gone: () => this.fit(v), value: page.dataset.label ?? v, keep: (to) => { const from = page.dataset.label ?? v; page.dataset.label = to; this.emit('rename', { value: v, from, to }); } }); if (field) { grow(); field.addEventListener('input', grow); }
  }
  key(e) {
    const all = this.values, b = e.target.closest?.('.tab'), i = all.indexOf(b?.value);
    if (i < 0 || e.metaKey || e.ctrlKey) return;
    const d = { ArrowRight: 1, ArrowLeft: -1, ...(this.side && { ArrowDown: 1, ArrowUp: -1 }) }[e.key];
    const use = () => { e.preventDefault(); e.stopPropagation(); };
    if (d && e.altKey) {
      if (!this.order) return;
      use(); if (!all[i + d]) return; // At the end the key means nothing, and not the browser's Back.
      this.run(all, (from) => this.tells({ values: from })); this.place(b.value, d < 0 ? all[i - 1] : all[i + 2] ?? null); this.emit('input', { value: this.values, prop: 'values' });
      this.tabs.get(b.value).focus(); tell(`${this.words(b.value)}, ${i + d + 1} of ${all.length}`); return;
    }
    const to = nextOf(e.key, i, all.length, { down: this.side, across: true, wrap: true, page: 0 });
    if (to !== undefined) { use(); this._hold = all[to]; this.stop(); this.tabs.get(all[to]).focus(); if (!this.manual && !this.off(all[to]) && all[to] !== this.value) this.choose(all[to]); return; }
    if (e.key === 'F2') { use(); this.rename(b.value); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.page(b.value).dataset.closes !== undefined) { use(); this.close(b.value); }
  }
  place(v, before) { putIn(this, this.page(v), before === null ? behind(this.pages) : this.page(before)); this._shows = v; this.draw(); this._shows = undefined; }
  restore({ values: order }) { const end = behind(this.pages); for (const v of order) { const p = this.page(v); if (p) putIn(this, p, end); } this.draw(); this.emit('input', { value: this.values, prop: 'values' }); }
  // Drags a tab to its place. A line shows where, and it is never where it stands. A bar that is longer than its room goes on
  // while the hand is at its end.
  moves() {
    const mark = this.$('.to'); let v, before, hand;
    const aim = () => {
      const down = Boolean(this.side), all = [...this.tabs.values()], at = down ? hand.y : hand.x, mid = (r) => (down ? r.y + r.height / 2 : r.x + r.width / 2), next = all.find((t) => at < mid(t.getBoundingClientRect())), r = (next ?? all.at(-1)).getBoundingClientRect(), box = this.$('.top').getBoundingClientRect(), bar = this.bar.getBoundingClientRect();
      before = next ? next.value : null; const i = all.findIndex((t) => t.value === v); if (before === v || before === (all[i + 1]?.value ?? null)) before = undefined;
      mark.hidden = before === undefined; if (down) Object.assign(mark.style, { top: `${clamp(next ? r.top : r.bottom, bar.top, bar.bottom) - box.top}px`, left: '4px', width: `${box.width - 8}px`, height: '2px', bottom: 'auto' }); else mark.style.left = `${clamp(next ? r.left : r.right, bar.left, bar.right) - box.left}px`;
    };
    const edge = edgeScroll(this.bar, { moved: aim }), done = () => { edge.stop(); mark.hidden = true; this.tabs.get(v)?.classList.remove('moves'); };
    drag(this.bar, {
      slop: 5, swipe: 'both',
      start: (g) => { v = g.path.find((n) => n.classList?.contains('tab'))?.value; before = undefined; return this.order && v !== undefined && !g.path.some((n) => n.classList?.contains('x')); },
      move: (g) => { this.take(); this.tabs.get(v).classList.add('moves'); hand = g; edge.move(g.x, g.y); aim(); },
      end: () => { done(); if (before !== undefined) { const from = this.values; this.place(v, before); this.tells({ values: from }); } this.leave(); }, cancel: () => { done(); this.leave(); },
    });
  }
  // Something carried that rests on a tab opens it, so it can be put down inside.
  opens() {
    let over = null, timer = 0;
    const at = (x, y) => { const b = this.shadowRoot.elementFromPoint(x, y)?.closest?.('.tab') ?? null; if (b === over) return; over?.classList.remove('over'); clearTimeout(timer); over = b; if (!b || b.value === this.value || this.off(b.value)) return; b.classList.add('over'); timer = setTimeout(() => { b.classList.remove('over'); this.choose(b.value); }, 500); };
    this.hear(window, 'pointermove', (e) => { if (carrying()) at(e.clientX, e.clientY); else if (over) at(-1, -1); }, true); this.hear(window, 'pointerup', () => at(-1, -1), true);
    this.bar.addEventListener('dragover', (e) => at(e.clientX, e.clientY)); this.bar.addEventListener('dragleave', () => at(-1, -1)); this.bar.addEventListener('drop', () => at(-1, -1));
  }
  words(v) { const p = this.page(v); return p?.dataset.label ?? v; }
  signs(v) { return Boolean(this.page(v)?.dataset.icon) || [...this.children].some((c) => c.slot === `icon-${v}`); }
  // Without room all of them show their icon alone, where all have one; else the bar
  // scrolls. A tab is shown whole or not at all: half a word is no name.
  fit(shows = this._shows) {
    const was = this.bar.scrollLeft, all = this.$('.all'), some = this.tabs.size > 0 && this.values.every((v) => this.signs(v)), { bar } = this, go = this.ends.show, one = this.named === 'chosen';
    all.classList.toggle('one', one); all.classList.toggle('only', this.icons && some && !one); bar.style.removeProperty('--near');
    for (const [v, b] of this.tabs) { const w = b.querySelector('.w'); w.style.maxWidth = ''; if (!w.querySelector('input')) middleCut(w, this.words(v)); }
    go(); bar.classList.remove('scrolls');
    if (one && !this.side) this.nearer();
    if (!this.side && some && bar.scrollWidth > bar.clientWidth + 1) all.classList.add('only');
    this.tips();
    const long = !this.side && bar.scrollWidth > bar.clientWidth + 1; go(long && this.clientWidth > units(this, 160), long); bar.classList.toggle('scrolls', long);
    // A name that is wider than the bar is cut, so the arrows beside it still say that there are others.
    if (long) for (const [v, b] of this.tabs) { const w = b.querySelector('.w'), over = b.offsetWidth + units(this, 8) - bar.clientWidth; if (over > 0) { w.style.maxWidth = `${Math.max(units(this, 24), w.offsetWidth - over)}px`; if (!w.querySelector('input')) middleCut(w, this.words(v)); } }
    // The chosen one is brought in sight when it is another, or the bar is. A new count or level leaves the bar where a hand put
    // it, and leaves in sight what was: the one with the focus, or else the chosen one.
    const now = `${this.value} ${bar.clientWidth} ${this.values}`, same = now === this._stood; this._stood = now;
    if (long) { const b = this.tabs.get(shows ?? ((same && this.shadowRoot.activeElement?.closest('.tab')?.value) || this.value)); bar.scrollLeft = was; if (!same || shows || !b?.classList.contains('cut')) this.ends.seen(b); }
    this.ends.edges();
  }
  // Without room they first stand nearer together, then the words of the chosen one are cut, and then
  // they go: they never push the drawing of another out.
  nearer() {
    const { bar } = this, all = [...this.tabs.values()], room = bar.clientWidth, w = this.tabs.get(this.value)?.querySelector('.w'); if (bar.scrollWidth <= room + 1) return;
    const wide = () => { const { paddingLeft: a, paddingRight: b } = getComputedStyle(bar); return all.at(-1).getBoundingClientRect().right - all[0].getBoundingClientRect().left + parseFloat(a) + parseFloat(b); }, near = (n) => bar.style.setProperty('--near', n), far = wide(); near(0);
    const least = wide(), left = room - least; if (left >= 0) { near(left / (far - least)); return; }
    // With room for less than a few letters the drawing says more.
    const has = w ? w.offsetWidth + left - 1 : 0; if (has < units(this, 24)) { this.$('.all').classList.add('only'); return; }
    w.style.maxWidth = `${Math.floor(has)}px`; if (!w.querySelector('input')) middleCut(w, this.words(this.value));
  }
  tips() { const only = this.named === 'chosen' || this.$('.all').classList.contains('only'); for (const [v, b] of this.tabs) { const why = this.page(v)?.dataset.why; if (only || why) b.dataset.proTip = `${this.words(v)}|${this.off(v) ? why ?? '' : ''}`; else delete b.dataset.proTip; } }
  whole(b) { return Boolean(this.side) || this.ends.whole(b); }
  // One stop for Tab: the chosen one, or where the arrows went.
  stop() { const all = this.values, at = [this._hold, this.value].find((v) => all.includes(v)) ?? all[0]; for (const [v, b] of this.tabs) b.tabIndex = v === at ? 0 : -1; }
  draw() {
    mirror(this, 'side');
    const { pages, bar } = this; if (!pages.length) { bar.replaceChildren(); this.tabs.clear(); return; }
    const values = this.values, had = this._next !== undefined && !this.tabs.has(this._next) ? null : this._next;
    if (!values.includes(this.value) && !this.controlled && !(this.none && this.value === '')) this._p.value = this._was && values.includes(this._was) ? this._was : values[0];
    if (this.value) this._was = this.value;
    for (const [v, b] of this.tabs) if (!values.includes(v)) { b.remove(); this.tabs.delete(v); }
    pages.forEach((p, i) => {
      const v = values[i], d = p.dataset, is = v === this.value, words = d.label ?? v;
      let b = this.tabs.get(v);
      if (!b) { b = Object.assign(document.createElement('button'), { className: 'tab', value: v }); b.setAttribute('role', 'tab'); this.tabs.set(v, b); this.marks.observe(p, { attributes: true }); }
      give(p, b);
      // The one with the focus stays, and the others go round it.
      while (b === this.shadowRoot.activeElement && bar.children[i] !== b) b.after(bar.children[i]);
      if (bar.children[i] !== b) bar.insertBefore(b, bar.children[i] ?? null);
      const html = `${d.busy !== undefined ? '<pro-state is="busy"></pro-state>' : d.state ? `<pro-state is="${esc(d.state)}"></pro-state>` : ''}${d.icon ? icon(d.icon) : `<slot name="icon-${esc(v)}"></slot>`}<span class="w" data-w="${esc(words)}">${esc(words)}</span>${d.level !== undefined ? `<span class="level"><i data-css="transform:scaleY(${Math.min(1, Math.max(0, Number(d.level) || 0))})"></i></span>` : ''}${Number(d.count) > 0 ? `<span class="count number">${esc(d.count)}</span>` : ''}${d.dot !== undefined ? '<span class="dot"></span>' : ''}${d.closes !== undefined ? `<span class="x">${icon('close')}</span>` : ''}`;
      if (b._html !== html && !b.querySelector('input')) { setHtml(b, html); b._html = html; }
      b.classList.toggle('drawn', this.signs(v)); b.setAttribute('aria-selected', is); b.setAttribute('aria-label', `${words}${Number(d.count) > 0 ? `, ${d.count}` : ''}${d.dot !== undefined ? ', new' : ''}`); b.setAttribute('aria-disabled', p.hasAttribute('disabled')); writes(b, 'aria-description', (p.hasAttribute('disabled') && d.why) || null);
      if (this.alone) return;
      p.hidden = !is; p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-label', words); p.id ||= `pro-tab-${ids += 1}`; b.setAttribute('aria-controls', p.id); if ('ariaControlsElements' in b) b.ariaControlsElements = [p];
    });
    bar.setAttribute('aria-label', named(this, 'Views')); bar.setAttribute('aria-orientation', this.side ? 'vertical' : 'horizontal');
    this.$('.all').classList.toggle('shut', this.value === ''); this.$('.all').classList.toggle('alone', this.alone); this.$('.add').hidden = !this.adds;
    // An app that chose another one takes the one stop for Tab along.
    if (this.value !== this._at) { this._at = this.value; if (this._hold !== undefined && !this.shadowRoot.activeElement) this._hold = undefined; }
    this.stop(); this.fit();
    if (had) { this._next = undefined; this.tabs.get(had)?.focus(); }
  }
}
let ids = 0;
// The last place of all: behind the last page, and before what else stands there.
const behind = (pages) => pages.at(-1)?.nextSibling ?? null;
ProTabs.define('pro-tabs');
