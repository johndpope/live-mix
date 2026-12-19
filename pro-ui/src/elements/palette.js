// Every command by its name. Its rows are `pro-item`s, as in a menu; what they take
// is typed behind the label: "tempo 96".
import { ProElement, sheet, esc, named } from '../core/element.js';
import { icon } from '../core/icons.js';
import { rank } from '../core/rank.js';
import { keyOf, spell, pageKeys } from '../core/keys.js';
import { nextOf } from '../core/roving.js';
import { aim, ruleCss } from '../core/float.js';
import { reveal } from '../core/scroll.js';
import { refocus, opener } from '../core/press.js';
import { MAC } from '../core/gesture.js';
import { kept } from './helpers.js';

const RECENT = 5, NUMBER = /^[-+−]?\d+([.,]\d+)?$/;
const words = (el) => el.label || [...el.childNodes].filter((n) => n.nodeType === 3 || !n.matches?.('pro-item')).map((n) => n.textContent).join('').trim();

export class ProPalette extends ProElement {
  static says = 'Every command by its label: type a part of it and press Enter.';
  static help = { mouse: [['{keys}', 'Opens and closes it'], ['Type', 'Finds'], ['Enter', 'Runs the lit line'], ['⇧ Enter', 'Runs it and stays']], finger: [['Type', 'Finds'], ['Tap a line', 'Runs it']] };
  static props = { keys: 'mod+k', placeholder: 'Type a command', label: 'Commands', keep: '', free: '', keysFrom: '', open: false, modal: true, stays: false };
  static css = sheet(`
    :host { display: contents; } dialog { ${ruleCss} position: fixed; width: min(480u, calc(100vw - 16px)); margin: calc(var(--pro-safe-top) + 12vh) auto auto; padding: 0; border: 0; background: var(--pro-raised); color: var(--pro-text); border-radius: 6u; box-shadow: var(--pro-shadow); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); overflow: hidden; } dialog::backdrop { background: #0006; } dialog:not(:modal) { inset: 0 0 auto; z-index: 99; box-shadow: var(--pro-shadow), 0 0 0 1px var(--pro-edge); } @media (pointer: coarse) { dialog { margin-top: calc(var(--pro-safe-top) + 8px); } }
    .ask { display: flex; align-items: center; gap: var(--pro-space); height: max(40u, var(--pro-least)); padding: 0 12u; border-bottom: 1px solid var(--rule); } .ask > * { flex: none; } .ask input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; font: inherit; color: inherit; font-size: max(14u, var(--pro-type-size)); outline: none; -webkit-user-select: text; user-select: text; } .ask input:focus-visible { outline: none; } input::placeholder { color: var(--pro-muted); opacity: 1; }
    .chip { height: var(--pro-small); display: flex; align-items: center; padding: 0 8u; border-radius: var(--pro-radius); background: var(--pro-sunken); box-shadow: inset 0 0 0 1px var(--pro-edge); font-weight: 600; } .takes { color: var(--pro-muted); font: var(--pro-hint-size)/1.2 var(--pro-figures); } .takes.over { color: var(--pro-danger); font-family: var(--pro-font); }
    .list { max-height: min(calc(12 * var(--pro-head) + 2 * var(--pro-gap)), var(--pro-seen-height) * .6); overflow: auto; overscroll-behavior: contain; padding: var(--pro-gap); } .head { height: var(--pro-row); display: flex; align-items: flex-end; padding: 0 8u 4u; font-size: var(--pro-label-size); color: var(--pro-muted); }
    .item { display: grid; grid-template: minmax(var(--pro-head), auto) auto / var(--pro-icon) minmax(0, 1fr) auto; column-gap: var(--pro-space); align-items: center; width: 100%; padding: 0 8u; border-radius: var(--pro-radius); text-align: left; } .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .path { color: var(--pro-muted); margin-left: 8u; font-size: var(--pro-label-size); } .more { display: none; grid-column: 2 / 4; margin-top: -4u; padding-bottom: 6u; font-size: var(--pro-label-size); color: inherit; }
    .item.at { background: var(--pro-accent); color: var(--pro-on-accent); } .item.at .more { display: block; } .hint { font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); white-space: nowrap; } .item:not([data-says]) .hint { display: var(--pro-keys); } .item.at :is(.hint, .path) { color: inherit; } .item[aria-disabled=true] { color: var(--pro-off); } .item[aria-disabled=true].at { background: var(--pro-sunken); color: var(--pro-muted); } .item[aria-disabled=true] .more { display: block; color: var(--pro-muted); } mark { background: none; color: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 2px; }
    .none { padding: 8u 12u; color: var(--pro-muted); } footer { display: flex; align-items: center; gap: 16u; height: var(--pro-row); padding: 0 12u; border-top: 1px solid var(--rule); font-size: var(--pro-hint-size); color: var(--pro-muted); } footer .n { margin-right: auto; } footer .k { font-family: var(--pro-font); } kbd { font: var(--pro-hint-size)/1.2 var(--pro-figures); margin-left: 4u; } .turns { animation: turn 1.2s linear infinite; } @keyframes turn { to { transform: rotate(1turn); } } @media (prefers-reduced-motion: reduce) { .turns { animation: none; } } @media (pointer: coarse) { footer .k { display: none; } }
  `);
  build() {
    this.shadowRoot.innerHTML = `<dialog><div class="ask"><span class="glass">${icon('search')}</span><span class="chip" hidden></span><input type="text" role="combobox" aria-expanded="true" aria-controls="list" aria-autocomplete="list" autocomplete="off" spellcheck="false" enterkeyhint="go"><span class="takes"></span></div><div class="list" id="list" role="listbox"></div><footer role="none"><span class="n" role="status"></span><span class="k run">Run <kbd>${spell('enter')}</kbd></span><span class="k go">More <kbd>${spell('tab')}</kbd></span><slot name="foot"></slot></footer></dialog>`;
    const input = this.input = this.$('input'), list = this.list = this.$('.list'), box = this.box = this.$('dialog');
    this.sources ??= []; this.rows = [];
    input.addEventListener('input', (e) => { e.stopPropagation(); this.seek(); });
    input.addEventListener('change', (e) => e.stopPropagation());
    box.addEventListener('keydown', (e) => this.key(e));
    // The lit line follows the pointer once it moves, not where it happens to lie.
    list.addEventListener('pointermove', (e) => { const r = e.target.closest('.item'); if (r && (e.movementX || e.movementY) && r !== this.lit) this.light(r); });
    list.addEventListener('pointerdown', (e) => e.preventDefault());
    list.addEventListener('click', (e) => { const r = e.target.closest('.item'); if (r) { this.light(r); this.take(e.shiftKey); } });
    box.addEventListener('cancel', (e) => { e.preventDefault(); this.close(null, 'escape'); });
    // It goes when the press is over, so that the browser does not give the focus to what lies under it.
    let outside = false; box.addEventListener('pointerdown', (e) => { outside = e.target === box; }); box.addEventListener('click', (e) => { if (outside && e.target === box && box.matches(':modal')) this.close(null, 'outside'); });
    this.hear(window, 'pointerdown', (e) => { if (box.open && !this.modal && !e.composedPath().includes(box)) this.close(null, 'outside'); }, true);
  }
  constructor() { super(); this._key = keyOf(this, () => { if (this.box.open) this.close(); else this.show(); }, undefined, true); }
  connectedCallback() { super.connectedCallback(); this._key(); }
  disconnectedCallback() { super.disconnectedCallback(); this._key(); }
  get items() { return [...this.children].filter((c) => c.localName === 'pro-item'); }

  // Everything that can be found: its own lines, what on the page says `command`, and
  // the keys of a table. A thing that stands in two of them is found once.
  get commands() {
    const own = this.items.map((it) => ({ it, label: words(it), group: it.group, icon: it.icon, note: it.getAttribute('note') ?? '', keys: it.keys, more: `${it.getAttribute('keywords') ?? ''} ${it.group}`, off: it.disabled, why: it.getAttribute('why') ?? it.why ?? '', on: it.on, takes: it.getAttribute('takes') || (it.querySelector('pro-item') ? 'choice' : ''), value: it.value || words(it) }));
    const have = new Set(own.map((c) => c.label));
    const page = [...document.querySelectorAll('[command]')].filter((el) => el.localName.startsWith('pro-') && !this.contains(el)).map((it) => ({ it, label: it.getAttribute('command') || it.label || it.textContent.trim(), group: it.group ?? it.closest('pro-panel')?.heading ?? '', icon: it.icon ?? '', note: '', keys: it.keys ?? '', more: '', off: it.disabled, why: it.why ?? '', on: Boolean(it.toggle && it.on) })).filter((c) => !have.has(c.label) && have.add(c.label));
    const table = this.keysFrom && (this.table ?? pageKeys()), keys = table ? table.entries.filter((k) => k.label && k.host !== this && !have.has(k.label)).map((k) => ({ run: k.run, label: k.label, group: k.group, icon: '', note: '', keys: k.keys, more: '', off: !(k.when?.() ?? true), why: k.why ?? '' })) : [];
    return [...own, ...page, ...keys].map((c) => ({ value: c.label, ...c }));
  }

  show() {
    if (this.box.open) return;
    this.back = opener(); this.step = null; this.input.value = ''; this.late = [];
    if (this.modal) this.box.showModal(); else this.box.show();
    this.open = true; this.seek(); this.input.focus();
  }
  // The focus goes back before anything runs, so that it acts on what the person was at,
  // unless a press beside it has just put it somewhere.
  close(value = null, how = 'button') { if (!this.box.open) return; const stay = how === 'outside' && !this.box.matches(':modal'); this.box.close(); this.open = false; clearTimeout(this.wait); this.asked = null; if (!stay && this.back?.isConnected) refocus(this.back); this.emit('closed', { how, value }, { bubbles: false }); }

  seek() {
    // What was found elsewhere stays until its source has answered again, so that the list does not jump at each letter.
    const q = this.input.value.trim(), ask = this.asked = {}, alone = !this.sources.length || this.step; if (alone) this.late = []; this.find();
    clearTimeout(this.wait); this.waits(false); if (alone) return;
    this.waits(true); this.wait = setTimeout(async () => {
      await Promise.all(this.sources.map(async (s) => { let found = []; try { found = await s.find(q); } catch { /* A source that fails has nothing. */ } if (ask !== this.asked) return; const at = this.late.findIndex((l) => l.source === s), had = this.late; this.late = had.filter((l) => l.source !== s); if (at < 0 && !found?.length) return; this.late.splice(at < 0 ? had.length : at, 0, ...(found ?? []).map((f) => (f instanceof Element ? { it: f, label: words(f), icon: f.icon, value: f.value || words(f), keys: f.keys } : { value: f.label, ...f, item: f })).map((f) => ({ keys: '', more: '', ...f, group: s.label, source: s }))); this.fill(true); }));
      if (ask === this.asked) this.waits(false);
    }, q ? 120 : 0);
  }
  waits(is) { if (this._busy === is) return; this._busy = is; this.$('.glass').innerHTML = is ? '<svg class="icon turns" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.500"><path d="M8 2.500A5.500 5.500 0 1 1 2.500 8"/></svg>' : icon('search'); }

  // What stands in the list, in order. A number or a word typed behind the name of a
  // command that takes one is for that command, and may stand before it as well.
  find(was) {
    const all = this.step ? this.choices(this.step) : this.commands, q = this.input.value.trim(), text = (c) => c.label, more = (c) => c.more ?? '';
    this.rows = [];
    if (this.step && this.step.takes !== 'choice') { this.rows.push({ ...this.with(this.step, q), head: '' }); this.fill(was); return; }
    if (!q) {
      const recent = this.step ? [] : (kept.get(this.keep && `recent:${this.keep}`) ?? []).map((v) => all.find((c) => c.value === v)).filter((c) => c && !c.off), rest = all.filter((c) => !recent.includes(c)).sort((a, b) => Boolean(a.off) - Boolean(b.off));
      const groups = [...new Set(all.map((c) => c.group ?? ''))]; this.rows = [...recent.map((c) => ({ ...c, head: 'Recent', html: esc(c.label) })), ...groups.flatMap((g) => rest.filter((c) => (c.group ?? '') === g).map((c) => ({ ...c, head: g, html: esc(c.label) })))];
    } else {
      const bits = q.split(/\s+/), given = [];
      if (!this.step) for (const c of all.filter((x) => x.takes && !x.off)) {
        // The parts that are its name; what is left over is what it takes.
        const known = `${c.label} ${c.more}`.toLowerCase().split(/\s+/), unit = c.it.getAttribute('unit') ?? '';
        for (let n = bits.length - 1; n > 0; n -= 1) {
          const [name, a] = [true, false].map((front) => (front ? [bits.slice(0, n), bits.slice(n)] : [bits.slice(-n), bits.slice(0, -n)])).filter(([x], k) => (!k || c.takes !== 'text') && x.every((w) => known.some((y) => y.startsWith(w.toLowerCase())))).map(([x, y]) => [x, y.join(' ')]).find(([, y]) => c.takes !== 'number' || NUMBER.test(y.replace(unit, '').trim())) ?? [];
          if (!name) continue;
          if (c.takes === 'choice') for (const h of rank(this.choices(c), a, text, more)) given.push({ ...h.item, html: `${esc(c.label)} ${h.html}` }); else given.push(this.with(c, a));
          break;
        }
      }
      const hits = rank(all, q, text, more).map((h) => ({ ...h.item, html: h.html, path: h.item.group })), taken = new Set(given.map((g) => g.of ?? g));
      this.rows = [...given, ...hits.filter((h) => !h.off && ![...taken].some((g) => g.label === h.label)), ...hits.filter((h) => h.off)];
    }
    this.fill(was);
  }
  choices(c) { return [...c.it.querySelectorAll('pro-item')].map((x) => ({ of: c, it: c.it, choice: x, label: words(x), icon: x.icon, on: x.on, off: x.disabled, why: x.getAttribute('why') ?? '', argument: x.value || words(x), value: c.value, keys: '', more: x.getAttribute('keywords') ?? '' })); }
  // "Tempo 96", with what is wrong with it if it can not be.
  with(c, a) {
    const it = c.it, unit = it.getAttribute('unit') ?? '', least = parseFloat(it.getAttribute('min')), most = parseFloat(it.getAttribute('max')), n = c.takes === 'number' ? parseFloat(a.replace('−', '-').replace(',', '.')) : a;
    const range = c.takes === 'number' ? `${Number.isNaN(least) ? '' : `${least} to `}${Number.isNaN(most) ? '' : most}${unit ? ` ${unit}` : ''}`.trim() || 'A number' : 'A word or more';
    const bad = !a || Number.isNaN(n) ? range : n > most ? `At most ${most}${unit ? ` ${unit}` : ''}` : n < least ? `At least ${least}${unit ? ` ${unit}` : ''}` : '';
    return { ...c, of: c, argument: n, given: true, html: `${esc(c.label)} <b>${esc(a)}${a && unit ? ` ${esc(unit)}` : ''}</b>`, off: Boolean(bad), why: bad, wrong: Boolean(a && bad), range };
  }

  // What the lit line stands for.
  get now() { return this.lit ? this.rows[Number(this.lit.dataset.i)] : null; }
  // Draws the lines. What comes late goes to the end, and what is lit stays lit.
  fill(late) {
    const was = late === true ? this.now : late, top = this.list.scrollTop, q = this.input.value.trim(), list = this.rows.filter((r) => !r.late && !r.free);
    this.rows = [...list, ...this.late.map((l) => ({ ...l, late: true, head: l.group, html: rank([l], q, (x) => x.label)[0]?.html ?? esc(l.label) }))];
    if (this.free && q && !this.step) this.rows.push({ free: true, label: q, value: 'free', icon: 'agent', html: esc(this.free.replace('{words}', `“${q}”`)), keys: '' });
    if (was) { const i = this.rows.findIndex((r) => r === was || (was.free && r.free) || (Boolean(r.late) === Boolean(was.late) && r.label === was.label && ['item', 'it', 'choice', 'given', 'free'].every((k) => r[k] === was[k]))); this.keepAt = i; }
    let head = '';
    this.list.innerHTML = this.rows.map((r, i) => { const h = r.head && r.head !== head ? `<div class="head" role="presentation">${esc(r.head)}</div>` : ''; head = r.head ?? ''; const note = this.step && r.given ? '' : r.off ? r.why : r.note, side = r.takes && !r.given ? '…' : r.keys && !r.given ? spell(r.keys) : ''; return `${h}<button class="item" role="option" tabindex="-1" data-i="${i}" aria-selected="false" aria-disabled="${Boolean(r.off)}"${side === '…' ? ' data-says' : ''}${r.off && r.why ? ` aria-description="${esc(r.why)}"` : ''}>${r.on ? icon('check') : icon(r.icon ?? '') || '<span></span>'}<span class="t">${r.html}${r.path && !r.head ? `<span class="path">${esc(r.path)}</span>` : ''}</span><span class="hint">${esc(side)}</span>${note ? `<span class="more">${esc(note)}</span>` : ''}</button>`; }).join('') || (this._busy ? '' : '<div class="none">Nothing by that name</div>');
    const all = [...this.list.querySelectorAll('.item')], keep = was ? all[this.keepAt] : null; this.lit = null; if (keep) this.list.scrollTop = top; else this.list.scrollTop = 0;
    this.light(keep ?? all.find((el) => el.getAttribute('aria-disabled') === 'false') ?? all[0], Boolean(keep));
    const n = this.rows.filter((r) => !r.free).length, noun = this.step?.takes === 'choice' ? 'choice' : 'command', says = `${n} ${noun}${n === 1 ? '' : 's'}`; if (this.$('.n').textContent !== says) this.$('.n').textContent = says; this.draw();
  }
  light(row, quiet) {
    for (const el of this.list.querySelectorAll('[aria-selected=true]')) el.setAttribute('aria-selected', false);
    this.lit = row ?? null; aim(this.list, row ?? null, this.input); row?.setAttribute('aria-selected', true);
    // The first line of a group is seen with its head.
    const over = row?.previousElementSibling; if (row && !over?.previousElementSibling && !Number(row.dataset.i)) this.list.scrollTop = 0; else if (over?.matches('.head')) reveal(this.list, over);
    const r = this.now, goes = Boolean(r?.takes && !r.given && r.argument === undefined); this.$('.go').hidden = !goes; this.$('.run').hidden = !r || r.off || goes; if (!quiet) this.emit('aim', { item: r?.it ?? r?.item ?? null, value: r?.value ?? '' });
  }

  key(e) {
    if (e.isComposing) { e.stopPropagation(); if (e.key === 'Escape') e.preventDefault(); return; }
    const all = [...this.list.querySelectorAll('.item')], i = all.indexOf(this.lit), use = () => { e.preventDefault(); e.stopPropagation(); }, mod = MAC ? e.metaKey : e.ctrlKey;
    const end = mod && /^(Home|End)$/.test(e.key), to = end || e.altKey ? undefined : nextOf(e.key, i, all.length, { wrap: true });
    if (to !== undefined) { use(); this.light(all[to]); return; }
    if (end) { use(); const n = e.key === 'Home' ? 0 : this.input.value.length; this.input.setSelectionRange(n, n); return; }
    if (e.key === 'Enter') { use(); if (!e.repeat) this.take(e.shiftKey); return; }
    if (e.key === 'Tab') { use(); const r = this.rows[i]; if (r?.takes && !r.given && !r.off) this.into(r); return; }
    if (e.key === 'Escape') { use(); this.close(null, 'escape'); return; }
    if (e.key === 'Backspace' && !this.input.value && this.step) { use(); this.input.value = this.step.label; this.step = null; this.seek(); this.input.select(); return; }
    if (!mod) e.stopPropagation();
  }
  // Goes a step in, to what the command takes.
  into(r) { this.step = r.of ?? r; this.input.value = ''; this.seek(); this.input.focus(); }
  take(stay) {
    const r = this.now; if (!r) return;
    if (r.off) { this.emit('refused', { why: r.why ?? '' }); return; }
    if (r.takes && !r.given && r.argument === undefined) { this.into(r); return; }
    if (!(stay || this.stays)) this.close(r.value, 'picked'); else this.input.select();
    this.runs(r);
    // Where it stays, what is on now is seen, on the line that was run.
    if (this.box.open) requestAnimationFrame(() => { if (this.box.open && this.now === r) this.find(r); });
  }
  // The key of one of its lines runs that, open or closed.
  byKey(it) { const c = this.commands.find((x) => x.it === it); if (!c) return; if (c.takes) { this.show(); this.into(c); } else { this.close(c.value, 'picked'); this.runs(c); } }
  runs(r) {
    if (this.keep && !r.free && !r.late) kept.set(`recent:${this.keep}`, [r.value, ...(kept.get(`recent:${this.keep}`) ?? []).filter((v) => v !== r.value)].slice(0, RECENT));
    const target = r.choice ?? r.it; if (target && !target.isConnected) return;
    if (target) target.click(); else r.run?.();
    this.emit('pick', { value: r.value, item: r.it ?? r.item ?? null, ...(r.argument !== undefined && { argument: r.argument }), ...(r.free && { words: r.label }) });
  }
  draw() {
    this._key(); if (this.open !== this.box.open) { if (this.open) this.show(); else this.close(); }
    this.input.placeholder = this.step ? '' : this.placeholder; this.input.setAttribute('aria-label', this.step?.label ?? this.label); this.box.setAttribute('aria-label', named(this)); this.list.setAttribute('aria-label', named(this));
    this.$('.chip').hidden = !this.step; this.$('.chip').textContent = this.step?.label ?? '';
    const r = this.step && this.step.takes !== 'choice' ? this.rows[0] : null; this.$('.takes').hidden = !r; if (r) { this.$('.takes').textContent = r.wrong ? r.why : r.range; this.$('.takes').classList.toggle('over', r.wrong); }
  }
}
ProPalette.define('pro-palette');
