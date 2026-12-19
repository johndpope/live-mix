// All keys of the page in one place, to be read, found, and changed.
import { ProElement, downCss, sheet, esc } from '../core/element.js';
import { keyOf, pageKeys, rekey, rowsOf, spell } from '../core/keys.js';
import { rank } from '../core/rank.js';
import { MAC } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { deepActive } from '../core/float.js';
import { roving } from '../core/roving.js';
import { softly } from '../core/press.js';
import './dialog.js';
import './press.js';
import './state.js';

const lone = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Dead', 'Fn'];
// One key may do one thing on the timeline and another on the picture.
const apart = (a, b) => a.on && b.on && !a.on.split(', ').some((n) => b.on.includes(n));
// The key that was pressed, as a table writes it: "mod+shift+d".
export function pressedKeys(e) {
  if (lone.includes(e.key)) return '';
  const letter = /^Key([A-Z])$/.exec(e.code)?.[1].toLowerCase() ?? /^Digit(\d)$/.exec(e.code)?.[1], key = e.key === ' ' ? 'space' : e.key === '+' ? 'plus' : e.key.length === 1 && letter && (e.altKey || !/^[a-z]$/i.test(e.key)) && !(e.shiftKey && /^\d$/.test(letter)) ? letter : e.key.toLowerCase();
  const sign = key.length === 1 && !/[a-z0-9]/.test(key); // ? needs Shift to be typed at all.
  return [...((MAC ? e.metaKey : e.ctrlKey) ? ['mod'] : []), ...(MAC && e.ctrlKey ? ['ctrl'] : []), ...(e.altKey ? ['alt'] : []), ...(e.shiftKey && !sign ? ['shift'] : []), key].join('+');
}

export class ProKeysSheet extends ProElement {
  static says = 'Every key of the page, in groups. Type a word, or press a key, to find one.';
  static words = ['keyboard shortcuts', 'shortcuts', 'hotkeys'];
  static help = { mouse: [['{keys}', 'Opens it'], ['Type', 'Finds by name'], ['Press the keys', 'Finds by key'], ['Click a line', 'Asks for its new key', (el) => el.editable], ['Delete', 'Gives a line its first key back', (el) => el.editable]], finger: [['Type', 'Finds by name'], ['Tap a line', 'Asks for its new key', (el) => el.editable]] };
  static props = { keys: '?', heading: 'Keys', open: false, editable: false };
  static css = [downCss, sheet(`
    :host { display: contents; } .find { display: flex; gap: var(--pro-space); align-items: center; } .find label { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6u; height: var(--pro-row); padding: 0 8u; border-radius: var(--pro-radius); background: var(--pro-field); box-shadow: inset 0 0 0 1px var(--pro-edge); } .find label:focus-within { box-shadow: inset 0 0 0 1px var(--pro-accent); } .find .icon { flex: none; color: var(--pro-muted); } input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; font: inherit; font-size: var(--pro-type-size); font-family: var(--pro-font); color: inherit; outline: none !important; -webkit-user-select: text; user-select: text; } input::placeholder { color: var(--pro-muted); opacity: 1; }
    .all { display: grid; grid-template-columns: repeat(auto-fill, minmax(210u, 1fr)); gap: 12u 24u; align-content: start; padding-top: 8u; min-height: 220u; } h3 { margin: 0; height: var(--pro-head); display: flex; align-items: center; font: inherit; font-size: var(--pro-label-size); color: var(--pro-muted); }
    /* Its words begin where the field and the head do, and its ground a little further out. */ .line { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 2u 8u; width: calc(100% + 8u); margin: 0 -4u; min-height: var(--pro-head); padding: 2u 4u; border-radius: var(--pro-radius); text-align: left; } .line .t { flex: 1 1 96u; min-width: 0; } .line pro-keycap { flex: none; margin-left: auto; } .off { color: var(--pro-off); } .why { flex-basis: 100%; font-size: var(--pro-hint-size); color: var(--pro-muted); } mark { background: none; color: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 2px; }
    @hover { button.line:hover { background: var(--pro-raised); } } .line.on { background: var(--pro-accent-soft); box-shadow: inset 0 0 0 1px var(--pro-accent); } .press { color: var(--pro-muted); flex: none; } .ask { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 6u; padding: 4u 0; } .ask span { flex-basis: 100%; } .usual { flex: none; width: var(--pro-small); height: var(--pro-small); display: grid; place-items: center; color: var(--pro-muted); border-radius: var(--pro-radius); } @hover { .usual:hover { color: var(--pro-text); background: var(--pro-sunken); } } .none { color: var(--pro-muted); padding: 8u 0; } .foot { display: flex; margin-top: 4u; } .foot.empty { visibility: hidden; }
  `)];
  build() {
    this.shadowRoot.innerHTML = `<pro-dialog size="large"><div class="find"><label>${icon('search')}<input type="text" placeholder="Find a key" aria-label="Find a key" autofocus autocomplete="off" spellcheck="false"></label><pro-button class="by" toggle>Press the keys</pro-button></div><div class="all"></div><div class="foot"><pro-button class="reset" kind="quiet" icon="undo">All back to the usual</pro-button></div></pro-dialog>`;
    const box = this.$('pro-dialog'), input = this.$('input'), by = this.$('.by');
    input.addEventListener('input', (e) => { e.stopPropagation(); this.sought = ''; this.draw(); }); input.addEventListener('change', (e) => e.stopPropagation());
    by.addEventListener('input', (e) => e.stopPropagation()); by.addEventListener('change', (e) => { e.stopPropagation(); this.sought = ''; input.value = ''; this.draw(); });
    box.addEventListener('beforeclose', (e) => e.stopPropagation());
    box.addEventListener('closed', (e) => { this.at = this.clash = null; by.on = false; this.sought = ''; input.value = ''; this.open = false; this.emit('closed', e.detail, { bubbles: false }); });
    this.hear(window, 'keydown', (e) => this.press(e), true);
    this.$('.all').addEventListener('click', (e) => { const l = e.target.closest('.line'), it = l && this.entries[Number(l.dataset.i)]; if (!it) return; if (e.target.closest('.usual')) { this.set(it, it.usual); return; } if (e.target.closest('.ask')) { if (e.target.closest('.yes')) { const { other, keys } = this.clash; this.set(other, ''); this.set(it, keys); } if (e.target.closest('pro-button')) { this.at = this.clash = null; this.draw(); this.line(it)?.focus(); } return; } this.at = this.at === it ? null : it; this.clash = null; this.draw(); this.line(it)?.focus(); });
    const lines = this.$('.all'); this.walk = roving(lines, { items: () => [...lines.querySelectorAll('button.line')], text: (el) => el.querySelector('.t').textContent });
    lines.addEventListener('keydown', (e) => { const it = /^(Delete|Backspace)$/.test(e.key) && e.target.matches('.line') && this.entries[Number(e.target.dataset.i)]; if (it && it.usual !== undefined) { e.preventDefault(); e.stopPropagation(); this.set(it, it.usual); } });
    input.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && this.editable && !e.isComposing) { e.preventDefault(); this.walk.to(0); } });
    this.$('.reset').addEventListener('click', () => { for (const it of this.entries) if (it.usual !== undefined && it.keys !== it.usual) this.set(it, it.usual); });
  }
  constructor() { super(); this._key = keyOf(this, () => this.show()); }
  connectedCallback() { super.connectedCallback(); this._key(); }
  disconnectedCallback() { super.disconnectedCallback(); this._key(); }
  // A key is a setting of the app, and no step to undo.
  get restore() { return null; }
  get table() { return this._table ?? pageKeys(); }
  set table(t) { this._table = t; this.touch(); }
  // One key with one meaning is one of them, whoever has it.
  get entries() { return rowsOf(this.table); }
  line(it) { return this.$(`.line[data-i="${this.entries.indexOf(it)}"]`); }
  show() { this.open = true; this.draw(); }
  close(value = null, how = 'button') { this.$('pro-dialog').close(value, how); }
  // While a key is asked for, a press is an answer and does nothing else.
  press(e) {
    if (!this.$('pro-dialog').open || !(this.at || this.$('.by').on) || this.clash || e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); const it = this.at; this.at = null; this.$('.by').on = false; this.sought = ''; this.draw(); if (it) this.line(it)?.focus(); return; }
    if (e.key === 'Tab' || (this.$('.by').on && !this.at && ['Enter', ' '].includes(e.key) && deepActive() === this.$('.by').shadowRoot?.querySelector('button'))) return;
    const keys = pressedKeys(e); if (!keys) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    if (!this.at) { this.sought = keys; this.draw(); return; }
    const it = this.at, same = spell(keys), other = this.entries.find((x) => x !== it && !apart(x, it) && spell(x.keys).split(', ').includes(same));
    if (other) { this.clash = { other, keys }; this.draw(); this.line(it)?.querySelector('.no')?.focus(); return; }
    this.at = null; this.set(it, keys); this.line(it)?.focus();
  }
  set(it, keys) {
    const from = it.keys; if (from === keys) return;
    const id = it.id ?? it.label; it.usual ??= from; rekey(it, keys); this.emit('change', { from: { [id]: from }, to: { [id]: keys }, prop: id, label: it.label }); this.draw();
  }
  draw() {
    this._key(); const all = this.entries, q = this.$('input').value.trim(), box = this.$('pro-dialog'); box.heading = this.heading; if (this.open !== box.open) { if (this.open) box.show(); else box.close(); } this.$('.foot').hidden = !this.editable; this.$('.foot').classList.toggle('empty', !all.some((x) => x.usual !== undefined && x.keys !== x.usual));
    const found = this.sought ? all.filter((x) => spell(x.keys).split(', ').includes(spell(this.sought))).map((item) => ({ item, html: esc(item.label) })) : rank(all, q, (x) => x.label, (x) => `${x.group} ${spell(x.keys)}`), groups = [...new Set(found.map((f) => f.item.group || 'Other'))].sort((a, b) => (a === 'Other') - (b === 'Other'));
    this.$('input').placeholder = this.$('.by').on ? (this.sought ? spell(this.sought) : 'Press the keys now') : 'Find a key';
    const tag = this.editable ? 'button' : 'div', line = ({ item: it, html }) => {
      const off = !(it.when?.() ?? true), on = this.at === it, ask = on && this.clash;
      return `<${tag === 'button' && !ask ? 'button' : 'div'} class="line${off ? ' off' : ''}${on ? ' on' : ''}" data-i="${all.indexOf(it)}"${ask ? ' tabindex="-1"' : ''}${tag === 'button' && it.usual !== undefined && it.keys !== it.usual ? ` aria-description="Delete gives ${esc(spell(it.usual))} back"` : ''}><span class="t">${html}</span>${on && !ask ? '<span class="press">Press the new keys</span>' : `<pro-keycap keys="${esc(ask ? this.clash.keys : it.keys)}" always></pro-keycap>`}${this.editable && it.usual !== undefined && it.keys !== it.usual && !on ? `<span class="usual" data-pro-tip="Back to ${esc(spell(it.usual) || 'no key')}||delete">${icon('undo')}</span>` : ''}${off && it.why ? `<span class="why">${esc(typeof it.why === 'function' ? it.why() : it.why)}</span>` : ''}${ask ? `<span class="ask"><span>${esc(spell(this.clash.keys))} is for ${esc(this.clash.other.label)}. Take it from there?</span><pro-button class="no">Leave it</pro-button><pro-button class="yes">Take it</pro-button></span>` : ''}</${tag === 'button' && !ask ? 'button' : 'div'}>`;
    };
    // It keeps its height while something is looked for, so that the field stays where it is typed in, and the line that has the focus keeps that.
    const lines = this.$('.all'), finds = q || this.sought; if (!finds) lines.style.minHeight = ''; else if (!lines.style.minHeight) lines.style.minHeight = `${lines.offsetHeight}px`;
    const had = this.shadowRoot.activeElement, whose = had?.closest('.all .line') && this._all?.[had.closest('.line').dataset.i]; this._all = all;
    lines.innerHTML = groups.map((g) => `<section>${g === 'Other' && groups.length === 1 ? '' : `<h3>${esc(g)}</h3>`}${found.filter((f) => (f.item.group || 'Other') === g).map(line).join('')}</section>`).join('') || `<div class="none">${this.sought ? `${esc(spell(this.sought))} does nothing yet` : 'No key by that name'}</div>`;
    const now = whose && this.line(whose); (now && ([...now.querySelectorAll('.no, .yes')].find((b) => b.className === had.className) ?? now))?.focus(softly);
    this.walk.at = now ? [...lines.querySelectorAll('button.line')].indexOf(now) : this.walk.at;
  }
}
ProKeysSheet.define('pro-keys-sheet');
