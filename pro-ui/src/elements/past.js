// Undo and redo, and every step so far, to go back to.
import { ProElement, sheet, esc, named } from '../core/element.js';
import { ProUndoStack } from '../core/history.js';
import { hold } from '../core/gesture.js';
import { float } from '../core/float.js';
import { roving } from '../core/roving.js';
import { keepsScroll, reveal } from '../core/scroll.js';
import { icon } from '../core/icons.js';
import { ago, countCss, leads } from './helpers.js';
import { byTab } from '../core/keys.js';
import { softly, takesSpace } from '../core/press.js';
import './press.js';

const LAST = 12, SAME = 60000, FOOT = 24;

// Both follow a ProUndoStack: the one they are given, or the page's own.
class Follows extends ProElement {
  constructor() { super(); this.hear(window, 'pro-history', () => this._history || this.follow()); }
  get history() { return this._history ?? ProUndoStack.last ?? null; }
  set history(h) { this._history = h; this.follow(); }
  connectedCallback() { super.connectedCallback(); this.follow(); }
  disconnectedCallback() { super.disconnectedCallback(); this._off?.(); this._off = null; }
  follow() {
    const h = this.history; this._off?.(); this._off = null;
    if (!h) { this.touch(); return; }
    const on = () => this.touch(); h.addEventListener('step', on); this._off = () => h.removeEventListener('step', on); this.touch();
  }
}

export class ProUndo extends Follows {
  static says = 'Takes back what was done last, and does it again.';
  static help = { mouse: [['Click', 'One step'], ['Right-click', 'The last steps'], ['⌘Z', 'Undo'], ['⇧⌘Z', 'Redo']], finger: [['Tap', 'One step'], ['Hold', 'The last steps'], ['Two fingers tapped', 'Undo'], ['Three fingers tapped', 'Redo']] };
  static props = { label: '' };
  static css = sheet(`
    :host { display: inline-flex; gap: 1px; vertical-align: top; }
    .float { min-width: 180u; } .item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 16u; align-items: center; width: 100%; height: var(--pro-head); padding: 0 8u; border-radius: var(--pro-radius); text-align: left; } .item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .item small { font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); } .item:is(:hover, :focus) { background: var(--pro-accent); color: var(--pro-on-accent); outline: none; } .item:is(:hover, :focus) small { color: inherit; }
  `);
  build() {
    this.shadowRoot.innerHTML = '<pro-button class="undo" data-part="undo" icon="undo" kind="quiet" label="Undo" data-pro-menu></pro-button><pro-button class="redo" data-part="redo" icon="redo" kind="quiet" label="Redo" data-pro-menu></pro-button>';
    const list = this.f = float(this, { role: 'menu', label: 'Steps' }), walk = roving(list.el, { items: () => [...list.el.querySelectorAll('.item')], wrap: true });
    for (const way of ['undo', 'redo']) {
      const b = this.$(`.${way}`);
      b.addEventListener('click', () => this.history?.[way]());
      hold(b, () => { const h = this.history, steps = h && (way === 'undo' ? h.done : h.undone).slice(-LAST).reverse(); if (!steps?.length) return; list.el.innerHTML = steps.map((s, i) => `<button class="item" role="menuitem" tabindex="-1" data-i="${i}"><span>${esc(s.label)}</span><small>${esc(ago(s.at))}</small></button>`).join(''); this.way = way; list.show(b); walk.to(0); });
    }
    list.el.addEventListener('click', (e) => { const it = e.target.closest('.item'); if (!it || !list.settled(e)) return; const h = this.history, n = Number(it.dataset.i) + 1; list.close('picked'); h.goTo(h.here + (this.way === 'undo' ? -n : n)); });
    list.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || takesSpace(e, list.el)) { e.preventDefault(); e.target.closest('.item')?.click(); } });
  }
  draw() {
    this.setAttribute('role', 'group'); this.setAttribute('aria-label', named(this, 'Undo and redo'));
    for (const [way, word, keys] of [['undo', 'Undo', 'mod+z'], ['redo', 'Redo', 'mod+shift+z']]) {
      const b = this.$(`.${way}`), what = this.history?.[way === 'undo' ? 'canUndo' : 'canRedo'], why = `Nothing to ${way}`;
      b.disabled = what === null || what === undefined; b.why = b.disabled ? why : ''; b.label = what ? `${word} ${what}` : word; b.dataset.proTip = `${b.label.replaceAll('|', '/')}|${b.disabled ? why : ''}|${keys}`;
    }
  }
}

export class ProHistory extends Follows {
  static says = 'Every step so far, the newest at the foot. A press on one goes back or on to it.';
  static help = { mouse: [['Click a step', 'Goes there'], ['↑ ↓', 'Walk them'], ['Enter', 'Goes there']], finger: [['Tap a step', 'Goes there']] };
  static props = { label: 'History', me: 'You', who: '' };
  static css = sheet(`
    :host { display: flex; flex-direction: column; min-height: 0; min-width: 0; } :host(:focus-within) { --bar: var(--pro-accent); } .by { padding: 4u 8u; }
    .in { flex: 1; min-height: 0; overflow: auto; } .step { position: relative; display: flex; align-items: center; gap: 6u; width: 100%; height: var(--pro-head); padding: 0 8u; border-radius: var(--pro-radius); text-align: left; --pro-ring-offset: -2px; } .step.part { padding-left: 32u; color: var(--pro-muted); } @hover { .step:hover { background: var(--pro-raised); } } .t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .step > * { flex: none; } .step .t { flex: 1; }
    .w { font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); } ${countCss} .who { display: flex; color: var(--pro-muted); } .who .icon { width: 12u; height: 12u; } .step.later { color: var(--pro-muted); } .step.here { background: color-mix(in srgb, var(--pro-accent) 17%, var(--pro-panel)); box-shadow: inset 2px 0 0 var(--bar, var(--pro-edge)); } .here :is(.w, .count) { color: var(--pro-text); }
    .fold { position: relative; width: 16u; height: var(--pro-row); display: grid; place-items: center; margin-left: -4u; color: var(--pro-muted); } .fold .icon { transition: transform var(--pro-quick); } .fold.is .icon { transform: rotate(90deg); }
    .saved { display: flex; align-items: center; gap: 8u; height: var(--pro-row); padding: 0 8u; font-size: var(--pro-hint-size); color: var(--pro-muted); } .saved::before, .saved::after { content: ""; flex: 1; height: 1px; background: var(--pro-line); } .none { padding: 8u; color: var(--pro-muted); }
  `);
  build() {
    this.shadowRoot.innerHTML = '<div class="by" hidden><pro-segment bare label="By whom" fill="false"></pro-segment></div><div class="in" role="listbox"></div>';
    const list = this.list = this.$('.in'); this.open = new Set(); this.foot = true; this.looks = keepsScroll(list);
    this.walk = roving(list, { items: () => [...list.querySelectorAll('.step')], text: (el) => el.querySelector('.t').textContent });
    list.addEventListener('scroll', () => { this.foot = list.scrollHeight - list.scrollTop - list.clientHeight < FOOT; });
    list.addEventListener('click', (e) => { const s = e.target.closest('.step'); if (!s) return; if (e.target.closest('.fold')) this.unfold(s); else this.go(s); });
    list.addEventListener('keydown', (e) => { const s = e.target.closest('.step'), way = { ArrowRight: true, ArrowLeft: false }[e.key]; if (!s) return; if (e.key === 'Enter' || (e.key === ' ' && byTab(s))) { e.preventDefault(); e.stopPropagation(); this.go(s); } else if (way !== undefined && s.dataset.key) { e.preventDefault(); e.stopPropagation(); if (this.open.has(s.dataset.key) !== way) this.unfold(s); } });
    // The names of a few are chosen as any of a few, and that is nothing the app has to hear.
    for (const type of ['input', 'change']) this.$('.by').addEventListener(type, (e) => { e.stopPropagation(); this.who = e.target.value; });
  }
  connectedCallback() { super.connectedCallback(); clearInterval(this._clock); this._clock = setInterval(() => this.touch(), 30000); }
  disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._clock); }
  go(s) { const at = Number(s.dataset.at); this.history.goTo(at); this.emit('pick', { value: at }); }
  // The line that was pressed stays under the pointer, also at the foot of the list.
  unfold(s) { const { key } = s.dataset; if (!this.open.delete(key)) this.open.add(key); this.foot = false; this.draw(); }
  // To the steps, and not to whose they are.
  focus(how) { this.drawn(); if (!leads(this, this.list, how)) super.focus(how); }
  // Steps of one control that follow each other within a minute are one line.
  get lines() {
    const h = this.history; if (!h) return [];
    const out = []; let last = null;
    h.steps.forEach((s, i) => {
      const el = s.steps?.length === 1 ? s.steps[0].el : null, one = { step: s, at: i + 1, el };
      if (last && el && last.el === el && last.step.who === s.who && s.at - last.step.at < SAME && h.saved !== last.step) out.at(-1).all.push(one); else out.push({ all: [one] });
      last = one;
    });
    return out;
  }
  draw() {
    const h = this.history, list = this.list, here = h?.here ?? 0, all = this.lines, people = [...new Set(all.flatMap((l) => l.all.map((o) => o.step.who)))]; list.setAttribute('aria-label', named(this));
    const by = this.$('.by'), few = by.firstChild, names = ['', ...people].map((p) => `<option value="${esc(p)}">${esc(p || 'All')}</option>`).join(''); by.hidden = people.length < 2; if (this.who && !people.includes(this.who)) this._p.who = '';
    if (names !== this._names) few.innerHTML = this._names = names; few.value = this.who;
    const sign = (who) => (who === this.me ? '' : `<span class="who" data-pro-tip="${esc(who)}" role="img" aria-label="${esc(who)}">${icon(/agent|claude|bot|assistant/i.test(who) ? 'agent' : 'person')}</span>`), saved = '<div class="saved" role="presentation">Saved</div>';
    const line = (o, more = '', part = '', n = 1, key = '', at = o.at === here && !(key && this.open.has(key))) => `<button class="step ${part} ${at ? 'here' : o.at > here ? 'later' : ''}" role="option" tabindex="-1" data-at="${o.at}"${key ? ` data-key="${key}" aria-expanded="${this.open.has(key)}"` : ''} aria-selected="${at}">${more}<span class="t">${esc(o.step.label)}</span>${n > 1 ? `<span class="count">×${n}</span>` : ''}${part ? '' : sign(o.step.who)}<span class="w">${esc(ago(o.step.at))}</span></button>`;
    const had = list.contains(this.shadowRoot.activeElement) ? this.shadowRoot.activeElement.dataset.at : null, top = list.scrollTop;
    list.innerHTML = all.length ? `<button class="step ${here === 0 ? 'here' : ''}" role="option" tabindex="-1" data-at="0" aria-selected="${here === 0}"><span class="t">${h.dropped ? 'As far back as it goes' : 'As it was opened'}</span></button>${all.filter((l) => !this.who || l.all[0].step.who === this.who).map((l) => {
      const end = l.all.at(-1), key = l.all.length > 1 ? String(l.all[0].at) : '', open = this.open.has(key), inside = l.all.find((o) => o.at === here && o !== end);
      return `${line(end, key ? `<span class="fold${open ? ' is' : ''}">${icon('chevron')}</span>` : '', '', l.all.length, key)}${open || inside ? l.all.map((o) => line(o, '', 'part')).join('') : ''}${l.all.some((o) => o.step === h.saved) ? saved : ''}`;
    }).join('')}` : '<div class="none">Nothing is done yet</div>';
    this.walk.at = Math.max(0, [...list.querySelectorAll('.step')].findIndex((s) => (had !== null ? s.dataset.at === had : s.classList.contains('here'))));
    if (had !== null) list.querySelector(`[data-at="${had}"]`)?.focus(softly);
    list.scrollTop = this.foot ? list.scrollHeight : top;
    // Going back and on again keeps where it is in sight. A new step leaves who reads further up where they are.
    const made = h?.steps.at(-1), at = list.querySelector('.here'); if (at && this._here !== undefined && here !== this._here && (made === this._made || h.undone.length)) reveal(list, at); this._here = here; this._made = made; this.looks();
  }
}
ProUndo.define('pro-undo'); ProHistory.define('pro-history');
