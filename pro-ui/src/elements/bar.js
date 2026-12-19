// A row of tools. When there is less room it gives way in steps, each of them
// whole: the names of groups, the keys, the words beside an icon, the gaps, and
// then the tools one after another into a menu at the end.
import { ProElement, downCss, sheet, esc, named, describe, watch, unwatch } from '../core/element.js';
import { icon } from '../core/icons.js';
import { spell, typing } from '../core/keys.js';
import { float, floatCss, deepActive } from '../core/float.js';
import { inside } from '../core/tree.js';
import { softly } from '../core/press.js';
import { roving, nextOf } from '../core/roving.js';
import { sized } from '../core/sized.js';
import { rules, stops } from './helpers.js';
import { stateWord, stateColour, stateMark } from './state.js';

const BACK = 20; // Pixels more than it needs before something comes back.
const plain = 'span, strong, b, em, h1, h2, h3, h4, small';
const soft = 'pro-transport, pro-trail, pro-jobs, pro-select, pro-segment'; // These give way by themselves, down to about two buttons, and a transport to one.
const settled = (u) => u.getAttribute('gives') === 'always'; // It stands in the menu at every width.
// The state of a control that nobody may miss, which is one that is drawn in red: it records, it is live, or something is wrong with it.
const state = (b) => (b.failed || b.wrong ? 'failed' : b.on && b.tone === 'record' ? 'recording' : b.localName === 'pro-state' ? b.is : b.state);
const grave = (all) => ['record', 'danger'].map((c) => all.map(state).find((is) => is && stateColour(is) === c)).find(Boolean);
// Its arrows change what it holds, so Tab goes on from it to the next tool.
const usesArrows = (el) => typing(el) || el.matches('select, [type=range], [type=radio], [role=slider], [role=spinbutton], [role=radio], [role=tab]');
const short = (el) => el.rest.length > 0 || Boolean(el.away?.some((u) => !settled(u))); // Something is there because it had no room.

export class ProBar extends ProElement {
  static says = 'A row of tools. What has no room stands under More, at its end.';
  static help = { mouse: [['← →', 'From tool to tool'], ['Click …', 'What has no room here', short]], finger: [['Tap …', 'What has no room here', short]] };
  static props = { label: '', kind: 'tools', down: false, showNames: false, wrap: false, movesWindow: false, inset: 0 };
  static css = [downCss, floatCss, sheet(`
    :host { display: block; min-width: 0; background: var(--pro-panel); border-bottom: 1px solid var(--pro-line); } :host([down]) { border-bottom: 0; border-top: 1px solid var(--pro-line); }
    .row { display: grid; grid-template-columns: minmax(max-content, 1fr) auto minmax(max-content, 1fr); align-items: center; --high: var(--pro-bar); height: var(--high); min-height: var(--high); padding: 0 8u 0 calc(8u + var(--inset, 0px)); --gap: 8u; } .status .row { --high: var(--pro-row); font-size: var(--pro-label-size); color: var(--pro-muted); --gap: 12u; } .head .row { --high: var(--pro-head); padding: 0 4u 0 8u; --gap: 4u; }
    .part { display: flex; align-items: center; gap: var(--gap); width: max-content; } .part.start { justify-self: start; } .part.mid { padding: 0 var(--gap); } .part.end { justify-self: end; }
    /* Here a word may also be a name or a number, so each that can be pressed has the look of a button. A line of states is as high as a button, and has no room for that. */
    ::slotted(*) { flex: none; --pro-label: auto; --value-room: 0px; --reason: 140u; --pro-quiet: 100%; } .status ::slotted(*) { --pro-quiet: 0%; } /* In a low bar the first button is as high as the others. */ :is(.status, .head) ::slotted(*) { --pro-first: var(--pro-row); } ::slotted(:is(${plain})) { white-space: nowrap; } ::slotted(pro-group) { display: inline-flex; align-items: center; gap: 2u; } .ruled ::slotted(pro-group:not([data-pro-lead])) { border-left: 1px solid var(--pro-line); padding-left: var(--gap); }
    ::slotted(pro-group)::before { content: attr(label); display: none; margin-right: 6u; font-size: var(--pro-label-size); color: var(--pro-muted); } .names ::slotted(pro-group)::before { display: block; }
    .nokeys { --pro-keys: none; } .nokeys ::slotted(pro-transport) { --loop-long: none; } .tight .row { --gap: 4u; } .tight ::slotted(pro-transport) { --pro-lead-size: var(--pro-number-size); } .last ::slotted(:is(${plain})) { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; } .last ::slotted(:is(${soft})) { flex: 0 99 auto; } .last ::slotted(:is(${soft}):not(pro-transport)) { min-width: calc(2 * var(--pro-row)); } .last ::slotted(pro-segment) { flex-shrink: 1; }
    .rule, ::slotted(hr) { align-self: stretch; width: 1px; height: auto; margin: 2u 0; border: 0; background: var(--pro-line); } ::slotted(hr[data-none]) { display: none; }
    :is(.last, .wrap) .row { display: flex; height: auto; gap: 4u var(--gap); } :is(.last, .wrap) .part { display: contents; } .last .more { margin-left: auto; } .wrap .row { flex-wrap: wrap; padding-top: 4u; padding-bottom: 4u; }
    :host([moves-window]) { app-region: drag; -webkit-app-region: drag; } :host([moves-window]) ::slotted(:not(:is(${plain}))), :host([moves-window]) .more { app-region: no-drag; -webkit-app-region: no-drag; }
    .more { position: relative; flex: none; display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); } @hover { .more:hover { background: var(--pro-raised); } } .more[aria-expanded=true] { background: var(--pro-raised); } .says { position: absolute; top: 2u; right: 2u; display: grid; } .says svg { width: 8u; height: 8u; overflow: visible; fill: none; stroke: currentColor; stroke-width: 1.500; }
    .menu { min-width: 180u; display: grid; } /* A tick and a drawing have a column only where one of the lines has one. */ .menu { --in: 8u; } .menu:is(.ticks, .leads) { --in: 4u; } .item { display: grid; grid-template-columns: 1fr auto; grid-template-rows: minmax(max(var(--pro-row), var(--pro-least)), auto); align-items: center; gap: 0 6u; width: 100%; padding: 0 8u 0 var(--in); border-radius: 2px; text-align: left; } :is(.ticks, .leads) .item { grid-template-columns: var(--pro-icon) 1fr auto; } .ticks.leads .item { grid-template-columns: var(--pro-icon) var(--pro-icon) 1fr auto; }
    .item:focus { outline: none; background: var(--pro-accent); color: var(--pro-on-accent); } @hover { .item:not(:focus, [aria-disabled=true]):hover { background: var(--pro-panel); } } .item[aria-disabled=true] { color: var(--pro-off); } .item[aria-disabled=true]:focus { background: var(--pro-panel); } .item.danger:not(:focus) { color: var(--pro-danger); } .hint { display: var(--pro-keys); font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); padding-left: 16u; } .item:focus .hint { color: inherit; } .item .why { grid-column: -3 / -1; margin-top: -4u; font-size: var(--pro-hint-size); padding-bottom: 6u; color: var(--pro-muted); }
    .group { padding: 6u 8u 2u 8u; font-size: var(--pro-label-size); color: var(--pro-muted); } .ticks .group { padding-left: calc(var(--in) + var(--pro-icon) + 6u); } .own { display: grid; gap: 4u; padding: 4u; } .own ::slotted(*) { width: auto !important; --pro-label: inherit; }
  `)];
  build() {
    this.shadowRoot.innerHTML = `<div class="bar"><div class="row"><div class="part start"><slot name="start"></slot><i class="rule" hidden></i><slot name="context"></slot></div><div class="part mid"><slot></slot></div><div class="part end"><slot name="end"></slot><button class="more" data-part="more" aria-haspopup="menu" aria-label="More" hidden>${icon('more')}<span class="says" hidden></span></button></div></div></div>`;
    this.bar = this.$('.bar'); this.row = this.$('.row'); this.need = []; this.level = 0; this.width = -1; this.lent = new Map();
    const more = this.$('.more');
    this.pop = float(this, { align: 'end', focus: 'first', role: 'menu', label: 'More', onclose: () => { more.setAttribute('aria-expanded', false); this.pop.el.replaceChildren(); for (const u of this.away ?? []) this.home(u); this.width = -1; this.fit(); } });
    more.addEventListener('click', () => { this.pop.toggle(more); if (this.pop.open) this.lists(); });
    more.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && !this.pop.open) { e.preventDefault(); more.click(); } });
    roving(this.pop.el, { items: () => [...this.pop.el.querySelectorAll('.item')] });
    for (const s of this.shadowRoot.querySelectorAll('slot')) s.addEventListener('slotchange', () => this.touch());
    this.addEventListener('keydown', (e) => this.key(e)); this.addEventListener('focusin', () => this.mark());
    this.addEventListener('change', () => queueMicrotask(() => this.lit()));
    const later = (fn) => { let asked = 0; return () => { if (!asked) asked = requestAnimationFrame(() => { asked = 0; if (this.isConnected) fn(); }); }; };
    const size = later(() => this.fit()), all = later(() => this.renew());
    sized(this, size); const parts = new Map();
    // What stands in it is heard as long as it does.
    this.hears = () => { for (const [u, end] of parts) if (u.parentElement !== this) { end(); parts.delete(u); } for (const u of this.units) if (!parts.has(u)) parts.set(u, sized(u, () => { if (this._own) this._missed = true; else if (!this.hides(u)) all(); })); };
    this._news = new MutationObserver((list) => { if (list.some((m) => m.type !== 'attributes' || !/^(data-(pro-|none)|tabindex|style|slot|aria-)/.test(m.attributeName))) all(); });
    this._news.observe(this, { childList: true, subtree: true, characterData: true, attributes: true });
  }
  // What the app itself leaves out, by `hidden` or by its CSS, is not one of them, and a line between them is none.
  get units() { return [...this.children].filter((c) => c.localName !== 'hr' && (c.dataset.proMore !== undefined || c.slot === 'pro-more' || getComputedStyle(c).display !== 'none')); }
  hides(el) { return this.units.some((u) => u.dataset.proMore !== undefined && u.contains(el)); }

  // Every control in it, down to the one that is pressed.
  controls(root = this) {
    return [...root.children].flatMap((c) => {
      const own = this.controls(c);
      if (own.length) return own;
      return (c.shadowRoot && c.localName.includes('-') ? stops(c).length || c.dataset.proBar : c.matches('button, input, select, textarea, a[href], [tabindex]') && c.checkVisibility() && !c.disabled) ? [c] : [];
    });
  }
  // One of them is the stop for Tab. A host that is out of the order takes all it
  // holds out of it, whatever it draws inside.
  mark() {
    const { more } = this, all = this.kind === 'status' ? [] : [...this.controls(), ...(more ? [this.$('.more')] : [])], now = deepActive(), held = all.find((c) => inside(now, c)), at = held ?? (all.includes(this._was) ? this._was : all[0]);
    // Where the person was is where Tab comes back to, and before that the first.
    this.at = at; if (held) this._was = held;
    for (const c of all) { if (c === at) { if (c.dataset.proBar) { c.removeAttribute('tabindex'); delete c.dataset.proBar; } } else if (!c.dataset.proBar && !c.hasAttribute('tabindex')) { c.dataset.proBar = '1'; c.tabIndex = -1; } }
    return all;
  }
  key(e) {
    const now = deepActive(), tab = e.key === 'Tab';
    if (this.kind === 'status' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || (e.shiftKey && !tab) || this.pop.open || !(tab ? usesArrows(now) : !typing(now))) return;
    // Two buttons in one of them, such as Undo and Redo, are a step each.
    const all = this.mark().flatMap((c) => (c.shadowRoot ? stops(c).map((el) => [el, c]) : [[c, c]])), i = all.findIndex(([el]) => el === now), to = tab ? i + (e.shiftKey ? -1 : 1) : nextOf(e.key, i, all.length, { down: false, across: true, wrap: true, page: 0 });
    if (to === undefined || i < 0 || !all[to]) return;
    e.preventDefault(); e.stopPropagation();
    const [el, next] = all[to];
    if (next.dataset.proBar) { next.removeAttribute('tabindex'); delete next.dataset.proBar; }
    el.focus(); this.mark();
  }

  // What was measured holds until something in it changes.
  renew() { this.need = []; this.width = -1; this.fit(); }
  // What goes first into the menu: the highest `gives`, then the last in the row. `never` stays, and `always` is there from the start.
  // The title of a window stays too, and is cut at last.
  get order() { return this.units.filter((u) => !/^(never|always)$/.test(u.getAttribute('gives')) && !(this.kind === 'title' && u.matches(plain) && !u.hasAttribute('gives'))).map((u, i) => ({ u, i, g: Number(u.getAttribute('gives')) || 0 })).sort((a, b) => b.g - a.g || b.i - a.i).map((x) => x.u); }
  fit() {
    if (!this.row.clientWidth) return;
    if (this.pop.open) { this.pop.place(); return; } // What is set in it, as the size of the page, may move the … it hangs from.
    const w = this.row.clientWidth;
    if (w === this.width) return;
    // A line stands before a group that has something before it, and no line there already.
    const led = new Set(); for (const u of this.units) { const at = u.getAttribute('slot') ?? ''; u.toggleAttribute('data-pro-lead', !led.has(at) || u.previousElementSibling?.localName === 'hr'); led.add(at); }
    this.width = w; this._own = true;
    // What has the focus keeps it. A tool that goes into the menu hands it to …, and … hands it back.
    const now = deepActive(), more = this.$('.more'); this._held = now === more;
    if (this.wrap) this.apply(0);
    else {
      const last = 4 + this.order.length, needs = (l) => { if (this.need[l] === undefined) { this.apply(l); this.need[l] = this.wants(); } return this.need[l]; };
      let l = 0;
      while (l < last && needs(l) > w - (l < this.level ? BACK : 0)) l += 1;
      this.apply(l); this.level = l;
      const over = l === last && needs(l) > w; this.bar.classList.toggle('last', over);
      // What may not go away and cannot give way goes on to a second line, never under what stands beside it.
      if (over) { const button = this.$('.more').offsetWidth, one = parseFloat(getComputedStyle(this.$('.more')).width), gap = parseFloat(getComputedStyle(this.row).columnGap); this.bar.classList.toggle('wrap', this.units.reduce((n, u) => n + gap + (u.matches(plain) ? 0 : Math.min(u.offsetWidth, u.matches(soft) ? one * (u.localName === 'pro-transport' ? 1 : 2) : Infinity)), this.pad + button) > w); }
    }
    this._held = false; more.hidden = !this.more; const all = this.mark();
    if (inside(now, this) && !now.checkVisibility()) { if (now !== more) this._gone = this._was; const to = now === more ? all.find((c) => c === this._gone) ?? all.at(-1) : more; to?.focus(softly); }
    requestAnimationFrame(() => {
      this._own = false; const missed = this._missed && !this._twice && !this.pop.open; this._missed = this._twice = false;
      // What gives way by itself may have grown while this was measured, such as a trail that has its names again. Once more is enough.
      if (missed && this.isConnected && !this.wrap && !this.bar.matches('.last, .wrap') && Math.abs(this.wants() - this.need[this.level]) > 1) { this._twice = true; this.renew(); }
    });
  }
  get pad() { const s = getComputedStyle(this.row); return parseFloat(s.paddingLeft) + parseFloat(s.paddingRight); }
  wants() { return Math.ceil(this.pad - (this._held && !this.more ? this.$('.more').offsetWidth + parseFloat(getComputedStyle(this.$('.part')).columnGap) : 0) + [...this.row.children].reduce((n, p) => n + p.getBoundingClientRect().width, 0)); }
  apply(l) {
    this.bar.classList.remove('last'); this.bar.classList.toggle('wrap', this.wrap);
    this.bar.classList.toggle('names', this.showNames && l < 1); this.bar.classList.toggle('nokeys', l >= 2); this.bar.classList.toggle('tight', l >= 4);
    for (const b of this.querySelectorAll('pro-button[icon]:not([icon=""])')) this.wordless(b, l >= 3 && Boolean(b.textContent.trim() || b.showLabel));
    // Two words that never give way stand one under the other there, so that what is beside them stays.
    for (const b of this.querySelectorAll(':scope > pro-button[gives=never]')) b.toggleAttribute('data-pro-stacked', l >= 4 && !b.icon && /^\S+ \S+$/.test(b.words));
    const away = new Set([...this.order.slice(0, Math.max(0, l - 4)), ...this.units.filter(settled)]);
    for (const u of this.units) { if (away.has(u)) { u.dataset.proMore = ''; u.style.setProperty('display', 'none', 'important'); } else if (u.dataset.proMore !== undefined) { delete u.dataset.proMore; u.style.removeProperty('display'); } }
    for (const at of ['', 'start', 'context', 'end']) rules([...this.children].filter((c) => c.slot === at), (c) => getComputedStyle(c).display !== 'none');
    this.away = [...away]; this.$('.more').hidden = !this.more && !this._held; this.lit();
  }
  // What gives way by itself, as a transport does, hands over what it leaves out while it stands in the row: `items` are
  // like buttons, those with a `group` under that name at the end. So a bar and all that is in it have one '…'. It says whether it takes them.
  gathers(u, items) { if (u.dataset.proMore !== undefined) return false; if (items) { this.lent.set(u, items); this.$('.more').hidden = !this.more; this.lit(); this.mark(); } return true; }
  get rest() { return [...this.lent].flatMap(([u, items]) => (this.contains(u) && u.dataset.proMore === undefined ? items : [])); }
  get more() { return this.away?.length > 0 || this.rest.length > 0; }
  // Its words go out of sight, and stay its name and its tip.
  wordless(b, is) {
    if (b.hasAttribute('data-pro-wordless') === is) return;
    b.toggleAttribute('data-pro-wordless', is);
    const words = b.shadowRoot?.querySelector('slot:not([name])');
    if (words) { words.hidden = is; b.draw(); } // It is measured at once.
  }
  // What is on in its menu has its tick there. Only what nobody may miss is said on … too.
  lit() {
    const away = (this.away ?? []).flatMap((u) => [u, ...u.querySelectorAll('*')]), is = grave([...this.rest, ...away]), more = this.$('.more'), says = this.$('.says');
    describe(more, is ? stateWord(is) : ''); says.hidden = !is;
    if (is && says.dataset.is !== is) { says.innerHTML = stateMark(is); says.style.color = `var(--pro-${stateColour(is)})`; } says.dataset.is = is ?? '';
    // The app may say so as well, with no change to hear.
    const of = new Set([...this.lent.keys(), ...away].filter((u) => u instanceof ProElement)); this._lit ??= () => this.lit();
    for (const u of this._told ?? []) if (!of.has(u)) unwatch(u, this._lit); for (const u of of) watch(u, this._lit); this._told = of;
  }
  buttons(u) { return u.matches('pro-button, button') ? [u] : [...u.querySelectorAll('pro-button, button')]; }
  // A button is a line of the menu, and pressing the line presses the button. What
  // is more than a button stands there itself, with its name, for which the row had no room.
  lists() {
    const rows = [], own = [], group = (name) => rows.push(`<div class="group">${esc(name)}</div>`), line = (b) => rows.push({ b });
    const drawn = (b) => {
      const off = Boolean(b.disabled), why = off ? b.getAttribute?.('why') ?? b.why ?? '' : '', words = b.textContent.trim().length > 1 ? b.textContent.trim() : b.label || b.getAttribute('aria-label') || b.words || b.textContent.trim();
      return `<button class="item${b.kind === 'danger' ? ' danger' : ''}" role="${b.toggle ? 'menuitemcheckbox' : 'menuitem'}" ${b.toggle ? `aria-checked="${b.on}"` : ''} aria-disabled="${off}">${ticks ? icon(b.on ? 'check' : '') || '<span></span>' : ''}${leads ? icon(b.icon) || '<span></span>' : ''}<span>${esc(words)}</span><span class="hint">${esc(b.keys ? spell(b.keys) : '')}</span>${why ? `<span class="why">${esc(why)}</span>` : ''}</button>`;
    };
    const names = this.rest.filter((b) => b.group); this.rest.filter((b) => !b.group).forEach(line);
    for (const u of this.units.filter((x) => this.away.includes(x))) {
      const simple = u.matches('pro-button, button') || (u.localName === 'pro-group' && [...u.children].every((c) => c.matches('pro-button, button')));
      if (!simple) { own.push(u); continue; }
      if (u.localName === 'pro-group' && u.getAttribute('label')) group(u.getAttribute('label'));
      this.buttons(u).forEach(line);
    }
    if (names.length) { group(names[0].group); names.forEach(line); }
    const box = this.pop.el, pressed = rows.filter((r) => r.b), ticks = pressed.some(({ b }) => b.on || b.toggle), leads = pressed.some(({ b }) => b.icon);
    box.innerHTML = `<div class="menu${ticks ? ' ticks' : ''}${leads ? ' leads' : ''}">${rows.map((r) => r.b ? drawn(r.b) : r).join('')}</div>${own.length ? '<div class="own"><slot name="pro-more"></slot></div>' : ''}`;
    for (const u of own) { u._slot = u.getAttribute('slot'); u._bare = u.hasAttribute('bare'); u.removeAttribute('bare'); u.slot = 'pro-more'; u.style.removeProperty('display'); }
    box.querySelectorAll('.item').forEach((el, i) => { el.of = pressed[i].b; el.tabIndex = i ? -1 : 0; el.addEventListener('click', () => { if (el.getAttribute('aria-disabled') === 'true') return; const { b } = pressed[i]; this.pop.close('picked'); (b.shadowRoot?.querySelector('button') ?? b).click(); this.lit(); }); });
    this.$('.more').setAttribute('aria-expanded', true); this.pop.place(); (box.querySelector('.item') ?? stops(box)[0])?.focus(softly);
  }
  home(u) { if (u.slot !== 'pro-more') return; if (u._slot) u.slot = u._slot; else u.removeAttribute('slot'); u.toggleAttribute('bare', u._bare); if (u.dataset.proMore !== undefined) u.style.setProperty('display', 'none', 'important'); }
  draw() {
    this.setAttribute('role', this.kind === 'status' ? 'group' : 'toolbar'); this.setAttribute('aria-label', named(this, 'Tools'));
    // While its menu is open it is not measured, and stays as narrow as it was made.
    const as = this.pop.open ? ['names', 'nokeys', 'tight', 'last', 'wrap'].filter((c) => this.bar.classList.contains(c)) : [];
    this.bar.className = [...new Set(['bar', this.kind, ...(this.wrap ? ['wrap'] : []), 'ruled', ...as])].join(' '); this.style.setProperty('--inset', `${this.inset}px`);
    if (this.kind === 'status') for (const c of this.controls()) if (c.dataset.proBar) { c.removeAttribute('tabindex'); delete c.dataset.proBar; }
    this.hears();
    this.$('.rule').hidden = !this.$('slot[name=context]').assignedElements().length;
    this.renew();
  }
}
ProBar.define('pro-bar');
