// One of many, found by a search: a device, a sound, a preset, a person. Bigger
// than a select and smaller than a window.
import { ProElement, sheet, esc, named, setHtml, wordsOf } from '../core/element.js';
import { carry } from '../core/drop.js';
import { float, byFinger } from '../core/float.js';
import { noClick } from '../core/gesture.js';
import { byId } from '../core/tree.js';
import { icon } from '../core/icons.js';
import { onlyShown, spell } from '../core/keys.js';
import { isPress } from '../core/press.js';
import { rank } from '../core/rank.js';
import { tell } from '../core/text.js';
import { pressed } from '../core/tint.js';
import { clamp } from '../core/value.js';
import { signCss, listCss, TURN, lineHtml, walker, onPress, onTool, toolHtml, toolKey, useTool, setText } from './lines.js';
import { stateWord } from './state.js';

const FULL = 200; // Up to so many lines all are in the page.
const MORE = 6; // Lines kept above and below what is in view.
const STILL = 120; // Milliseconds on a line before it is told, so passing over ten tells one.
const STARRED = 'Starred';
const folded = new Set(); // For as long as the page lives.

export class ProPicker extends ProElement {
  static says = 'Finds one of many by its name.';
  static help = { mouse: [['Type', 'Finds'], ['Click', 'Chooses and closes'], ['⇧ click', 'Chooses and stays'], ['← →', 'Folds a group'], ['Space', 'Listens, before anything is typed', (el) => el.listens], ['*', 'Stars it, before anything is typed', (el) => el.stars], ['Drag a line', 'Carries it out', (el) => el.drag], ['→', 'Into what stands beside the list']], finger: [['Tap', 'Chooses it'], ['Hold, then drag', 'Carries it out', (el) => el.drag]] };
  static props = { label: '', placeholder: 'Search', value: '', open: false, for: '', verb: 'Use', drag: '', wide: false, inline: false, stars: false, listens: false, keepAll: false, first: false, busy: false };
  static css = [signCss, listCss, sheet(`
    :host { display: inline-flex; } :host([inline]) { display: flex; min-height: 0; min-width: 0; --rule: var(--pro-line); }
    .float.pop { width: 300u; height: 340u; } .float.pop.wide { width: 560u; }
    .box { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; } .mid { flex: 1; display: flex; min-height: 0; }
    :host([inline]) .find:focus-within { box-shadow: inset 0 0 0 2px var(--pro-accent); } .find .x { display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); margin-right: -4u; border-radius: var(--pro-radius); } .find.is > .icon { color: var(--pro-accent); } @hover { .find .x:hover { color: var(--pro-text); } } .find .x:active { background: ${pressed()}; }
    ::slotted([slot=filters]) { padding: 6u 8u; border-bottom: 1px solid var(--rule); }
    .list { position: relative; max-height: none; padding: 0; outline: none; }
    .sec { position: relative; } .lines { padding: 0 4u; }
    .head { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 4u; height: var(--pro-head); padding: 0 12u 0 6u; font-size: var(--pro-label-size); color: var(--pro-muted); background: var(--pro-raised); cursor: default; } .head .icon { width: 12u; height: 12u; transform: rotate(90deg); } .shut .icon { transform: none; } .head .gn { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .many { font: var(--pro-hint-size)/1.2 var(--pro-figures); } @hover { .head:hover { color: var(--pro-text); } }
    :host([inline]) .head { background: var(--pro-panel); } .head.at { background: var(--pro-accent); color: var(--pro-on-accent); }
    .item { height: var(--pro-head); min-height: 0 !important; padding: 0 4u 0 4u; } .item .pic { width: 20u; height: 20u; } .item .icon { width: 14u; height: 14u; } .item .lead .icon { width: var(--pro-icon); height: var(--pro-icon); } .dim:not(.at) { color: var(--pro-off); } .side { flex: 0 1 auto; min-width: 0; padding-left: 8u; padding-right: 4u; } .item .t { min-width: min(64u, 60%); } .list { container-type: inline-size; } @container (width < 13em) { .side { display: none; } } /* The name goes before the note. */
    .tool.is { color: var(--pro-accent); } .tool.is .icon { fill: currentColor; } .at .tool.is { color: inherit; }
    .groups { flex: none; width: 168u; overflow: auto; padding: 4u; border-right: 1px solid var(--rule); } .groups button { display: flex; align-items: center; gap: 6u; width: 100%; height: var(--pro-head); padding: 0 8u; border-radius: 2px; text-align: left; color: var(--pro-muted); --pro-ring-offset: -2px; } .groups .gn { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .groups .now { background: var(--pro-accent-soft); color: var(--pro-text); } @hover { .groups button:hover { color: var(--pro-text); } }
    .say { flex: 1; display: grid; place-content: center; justify-items: center; gap: 6u; padding: 12u; color: var(--pro-muted); text-align: center; } .say.wait { flex: none; display: flex; align-items: center; justify-content: center; padding: 8u; } .say.wait.all { flex: 1; }
    .about { flex: none; box-sizing: border-box; height: calc(2 * var(--pro-leading) + 10u); padding: 5u 12u; border-top: 1px solid var(--rule); font-size: var(--pro-label-size); line-height: var(--pro-leading); color: var(--pro-muted); } .about span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    .foot { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8u; height: max(var(--pro-head), var(--pro-least)); padding: 0 4u 0 12u; border-top: 1px solid var(--rule); color: var(--pro-muted); } .foot button { display: flex; align-items: center; gap: 6u; min-width: 0; height: var(--pro-row); padding: 0 8u; border-radius: var(--pro-radius); color: var(--pro-text); --pro-ring-offset: -2px; } .foot .w { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } kbd { display: var(--pro-keys); font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); } @hover { .foot button:not(:disabled):hover { background: var(--pro-sunken); } } .foot button:not(:disabled):active { background: ${pressed()}; } .foot button:disabled { color: var(--pro-muted); } .foot button:disabled kbd { display: none; }
    .foot .many { flex: none; font-family: var(--pro-font); } .mid.few { flex: none; } .extra { color: var(--pro-muted); }
    /* What the app shows of the lit one: under the list, or beside it where there is room. */
    .beside { flex: none; max-height: 45%; overflow: auto; padding: 8u 12u; border-top: 1px solid var(--rule); } .box:has(.two) { container-type: inline-size; } .two { flex-direction: column; } .two .groups { display: none; } .float.pop.wide:has(.two) { width: 700u; }
    @container (min-width: 34em) { .two { flex-direction: row; } .beside { width: 220u; max-width: 45%; max-height: none; border-top: 0; border-left: 1px solid var(--rule); } } @container (min-width: 54em) { .two .groups { display: block; } }
    .probe { position: absolute; visibility: hidden; height: var(--pro-head); }
  `)];
  // [{ value, label, group, note, detail, icon, picture, color, keywords, star, disabled, why, removable, tools }], or pro-items inside.
  get items() { return this._items ?? [...this.querySelectorAll('pro-item')].filter((c) => !c.hidden).map((c) => ({ value: c.value || c.words, label: c.words, group: c.group || c.closest('pro-group')?.label || '', note: c.note, detail: c.dataset.detail ?? '', icon: c.icon, picture: c.picture, color: c.color, keywords: c.keywords, star: c.star, disabled: c.disabled, why: c.why, removable: c.removable, tools: c.tools, item: c })); }
  set items(v) { this._items = v; this._all = null; this.touch(); }
  get all() { return (this._all ??= this.items); }
  // `{ count, label }`: what the app left out, offered in a last line that sends `more`.
  get more() { return this._more ?? null; }
  set more(v) { this._more = v; this.touch(); }
  get beside() { return this.querySelector(':scope > [slot=detail]'); }

  build() {
    this.shadowRoot.innerHTML = '<slot name="open"></slot>';
    const f = this.pop = float(this, { focus: 'first', role: 'dialog', className: 'pop', escape: () => this.clear(), onclose: (how) => this.closed(how) }), slot = this.$('slot');
    f.el.innerHTML = `<div class="box"><div class="find">${icon('search')}<input type="text" role="combobox" aria-expanded="true" aria-controls="list" aria-autocomplete="list" autocomplete="off" spellcheck="false"><button type="button" class="x" tabindex="-1" aria-label="Clear">${icon('close')}</button></div><slot name="filters"></slot>
      <div class="mid"><div class="groups" role="group" aria-label="Groups"></div><div class="list" id="list" role="listbox" tabindex="-1"></div><div class="beside" role="group" aria-label="Details"><slot name="detail"></slot></div></div><i class="probe"></i><div class="say none"><slot name="none">Nothing by that name</slot></div><div class="say empty"><slot name="empty">Nothing here yet</slot></div><div class="say wait">${TURN}<span></span></div>
      <div class="about"><span></span></div><div class="foot"><span class="many"></span><button type="button" class="go"><span class="w"></span><kbd>${esc(spell('enter'))}</kbd></button></div></div>`;
    this.show__ = f.show; f.show = (at) => this.show(at);
    const box = this.box = f.el.firstChild, list = this.list = box.querySelector('.list'), field = this.field = box.querySelector('input');
    const own = () => slot.assignedElements()[0];
    onPress(slot, () => own() && !own().disabled && f.toggle(own()));
    slot.addEventListener('keydown', (e) => { if ((isPress(e) || e.key === 'ArrowDown') && !e.metaKey && !e.ctrlKey && own()) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) f.show(own()); } });
    this.hear(document, 'click', (e) => { const o = byId(this, this.for); if (o && e.composedPath().includes(o)) f.toggle(o); });
    const take = (i, e) => {
      const o = this.flat[i];
      // A finger has no way to rest on a line, so where there is more to see of it the first tap only shows that.
      if (this.beside && byFinger() && i !== this.walk.at && !o.more) { this.walk.to(i); return; }
      if (o.head) this.fold(o.name, false); else this.pick(o, Boolean(e?.shiftKey));
    };
    this.walk = walker({
      list, size: () => this.flat.length, off: (i) => this.off(this.flat[i]), show: (i) => this.show_(i), settled: (e) => this.inline || f.settled(e), tellOn: () => field, take,
      aimed: (i) => { clearTimeout(this._aim); const o = this.flat[i]; if (o && !o.head && !o.more) this._aim = setTimeout(() => this.emit('aim', { value: o.value }), STILL); },
    });
    field.addEventListener('input', () => { this.arrange(); this.best(); }); for (const t of ['input', 'change']) field.addEventListener(t, (e) => e.stopPropagation());
    box.querySelector('.x').addEventListener('mousedown', (e) => e.preventDefault()); box.querySelector('.x').addEventListener('click', () => { this.clear(); field.focus(); });
    box.addEventListener('keydown', (e) => this.onKey(e));
    // Who presses a filter goes on typing. One that opens a list of its own keeps the focus.
    box.querySelector('[name=filters]').addEventListener('click', (e) => { if (e.detail && !byFinger() && e.target.closest('pro-chip, pro-segment, pro-button[toggle]')) field.focus(); });
    box.querySelector('[name=detail]').addEventListener('slotchange', () => this.touch());
    list.addEventListener('scroll', () => this.fill(), { passive: true });
    // A head folds and a small button on a line does its own work: neither chooses.
    for (const t of ['pointerup', 'click']) list.addEventListener(t, (e) => { const head = e.target.closest('.head'); if (!head) return; e.stopImmediatePropagation(); const s = this.secs[head.parentElement.dataset.g]; if (t === 'click') this.fold(s.name, !s.shut); }, true);
    onTool(list, (i, name) => { const o = this.flat[i]; if (name === 'star') this.star(o); else if (name === 'listen') this.hears(o); else useTool(this, o, name); });
    this.addEventListener('remove', () => { this._gone = true; });
    box.querySelector('.go').addEventListener('click', (e) => { const o = this.flat[this.walk.at]; if (o?.head) this.fold(o.name, false); else if (o) this.pick(o, e.shiftKey); });
    box.querySelector('.groups').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const s = this.secs[b.dataset.g]; if (s.shut) this.fold(s.name, false); else { list.scrollTop = s.y; this.walk.to(s.first); } });
    // The picker steps aside while a line of it is carried, and goes when it lands. What is only pressed is told to the list itself, and not to its line.
    carry(list, {
      click: (d, g) => { take(Number(d.from.dataset.i), g.event); noClick(); },
      data: (g) => { const el = g.path.find((n) => n.dataset?.i !== undefined), o = el && this.flat[el.dataset.i]; return this.drag && o && !o.head && !o.more && !o.disabled && !g.path.some((n) => n.classList?.contains('tool')) ? { kind: this.drag, items: [o.value], text: o.label, icon: o.icon, picture: o.picture, from: el } : null; },
      start: () => { if (!this.inline) f.el.style.cssText += ';opacity:.2;pointer-events:none'; }, end: (d, how) => { f.el.style.opacity = f.el.style.pointerEvents = ''; if (how === 'placed') { this._picked = d.items[0]; f.close('picked'); } },
    });
    new ResizeObserver(() => { if (this.showing) this.fill(); }).observe(list);
    this._watch = new MutationObserver((all) => { if (!this._items && all.some((m) => (m.target !== this || m.type === 'childList') && !this.beside?.contains(m.target))) { this._all = null; this.touch(); } });
    this.look();
  }
  look() { this._watch.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'group', 'note', 'icon', 'keywords', 'star', 'disabled', 'hidden', 'why', 'removable', 'tools'] }); }
  // The lines inside come alive just after it does.
  connectedCallback() { super.connectedCallback(); this.look(); queueMicrotask(() => { this._all = null; this.touch(); }); }
  disconnectedCallback() { super.disconnectedCallback(); this._watch.disconnect(); clearTimeout(this._aim); this.pop.close(); }
  focus() { if (this.inline) this.field.focus(); else this.querySelector('[slot=open]')?.focus(); }

  get showing() { return this.pop.open || this.inline; }
  // Opens beside a thing: the one given, the one in its slot, or the one `for` names.
  show(el = this.querySelector(':scope > [slot=open]') ?? byId(this, this.for) ?? this) {
    if (this.showing) return;
    this.opener = el; this._picked = null; this.field.value = ''; this._top = null;
    // Under a finger the keyboard would cover the list, so it waits for a tap.
    this.field.toggleAttribute('autofocus', !byFinger()); this.list.toggleAttribute('autofocus', byFinger());
    this.pop.el.setAttribute('aria-label', named(this, 'Choose')); this.pop.el.classList.toggle('wide', this.wide);
    this.pop.el.style.height = ''; this.show__(el); el.setAttribute('aria-expanded', 'true');
    this.arrange(); this.start(); this.shorten();
  }
  // A short list opens as high as its lines, also those that are folded, and stays so while it is searched.
  shorten() {
    const { el } = this.pop, { list, h } = this, spare = list.clientHeight - h * Math.max(3, this.secs.reduce((n, s) => n + s.items.length + (s.name ? 1 : 0), 0));
    this._many = this.all.length;
    if (spare <= 0 || !this.flat.length || this.busy || this.beside || this.wide) return;
    el.style.height = `${el.offsetHeight - spare}px`; this.pop.place();
  }
  close(value = null, how = 'button') { this._picked = value; this.pop.close(how); }
  closed(how) { clearTimeout(this._aim); this.opener?.setAttribute('aria-expanded', 'false'); this.emit('closed', { how, value: this._picked }, { bubbles: false }); }
  // True when a search was cleared. Spaces alone search nothing, so the Escape after them closes the list.
  clear() { const was = this.field.value; if (!was) return false; this.field.value = ''; this.arrange(); this.start(); return Boolean(was.trim()); }
  // On what is on now, in the middle of the list.
  start() {
    this.walk.fresh(); this.list.scrollTop = 0;
    let i = this.flat.findIndex((o) => !o.head && o.value === this.value && this.value !== '');
    const s = i < 0 && this.value !== '' && this.secs.find((x) => x.shut && x.items.some((o) => o.value === this.value));
    if (s) { this._seen = s.name; this.arrange(); i = this.flat.findIndex((o) => o.value === this.value); }
    if (i < 0 && this.first) i = this.flat.findIndex((o) => !o.head && !this.off(o));
    else if (i >= 0) { this.list.scrollTop = Math.round((this.placeOf(i) - (this.list.clientHeight - this.h) / 2) / this.h) * this.h; this.fill(); }
    this.walk.to(i, !this.beside);
  }
  best() { const o = this.field.value.trim() ? this.flat.find((x) => x === this._best) : null; if (o) { this.list.scrollTop = 0; this.walk.to(this.flat.indexOf(o)); } else if (this.field.value.trim()) this.walk.to(-1); else this.start(); }
  off(o) { return Boolean(!o || o.dim || (o.disabled && !o.why)); }
  key(name) { return `${this.label} ${name}`; }

  // What is shown, in groups: all of it, or what was found with the best first.
  arrange() {
    const words = this.field.value.trim(), { all } = this, found = words ? rank(all, words, (o) => o.label, (o) => [o.keywords, o.group, o.note].filter(Boolean).join(' ')) : null, hit = new Map(found?.map((r) => [r.item, r.html]));
    this._top ??= new Set(all.filter((o) => o.star).map((o) => o.value)); this._best = found?.[0]?.item;
    const groups = new Map(); if (!found && this.stars) groups.set(STARRED, []);
    for (const o of found && !this.keepAll ? found.map((r) => r.item) : all) { const g = this.stars && !found && this._top.has(o.value) ? STARRED : o.group ?? ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(o); o.html = hit.get(o); o.dim = Boolean(found) && !hit.has(o); }
    this.flat = []; this.leads = all.some((o) => o.icon || o.picture || o.color);
    this.secs = [...groups].filter(([, items]) => items.length).map(([name, items]) => {
      const s = { name, items, first: this.flat.length, shut: Boolean(name) && !found && name !== this._seen && folded.has(this.key(name)) };
      this.flat.push(...(s.shut ? [{ head: true, name }] : items));
      return s;
    });
    const none = !this.flat.length, { more } = this;
    if (more && !this.busy) { const o = { more: true, label: `${more.count ? `${more.count} ` : ''}${more.label ?? 'more'}` }; this.secs.push({ name: '', items: [o], first: this.flat.length }); this.flat.push(o); }
    this.list.innerHTML = this.secs.map((s, i) => `<div class="sec" role="group" data-g="${i}"${s.name ? ` aria-label="${esc(s.name)}"` : ''}>${s.name ? `<div class="head${s.shut ? ' shut' : ''}"${s.shut ? ` data-i="${s.first}" id="i${s.first}" role="option" aria-label="${esc(s.name)}, folded"` : ''}>${icon('chevron')}<span class="gn">${esc(s.name)}</span><span class="many">${s.items.length}</span></div>` : ''}<div class="lines" role="presentation"></div></div>`).join('');
    const side = this.box.querySelector('.groups'); side.hidden = !this.wide || !this.secs.some((s) => s.name); side.innerHTML = this.secs.filter((s) => !s.items[0].more).map((s, i) => `<button type="button" data-g="${i}" tabindex="-1"><span class="gn">${esc(s.name || 'Other')}</span><span class="many">${s.items.length}</span></button>`).join('');
    const say = (c, is) => { this.box.querySelector(c).hidden = !is; };
    say('.none', none && words && !this.busy); say('.empty', none && !words && !this.busy); say('.wait', this.busy); const wait = this.box.querySelector('.wait'); wait.lastChild.textContent = wordsOf(this.busy, stateWord('busy')); wait.classList.toggle('all', none); say('.mid', this.flat.length); this.box.querySelector('.mid').classList.toggle('few', none); this.box.querySelector('.mid').classList.toggle('two', !none && Boolean(this.beside)); say('.beside', !none && this.beside); say('.x', words); this.box.querySelector('.find').classList.toggle('is', Boolean(words));
    const n = found ? found.length : all.length; setText(this.box.querySelector('.foot .many'), found ? `${n} of ${all.length}` : !n ? '' : `${n} ${n === 1 ? 'choice' : 'choices'}`); if (words) { clearTimeout(this._tell); this._tell = setTimeout(() => tell(`${n} found`), 600); }
    say('.about', all.some((o) => o.detail));
    this.h = this.box.querySelector('.probe').offsetHeight || 28;
    this.fill();
  }
  // Every line is as high as the next, so where one stands is counted, not measured.
  placeOf(i) { const s = this.secs.findLast((x) => x.first <= i); return s.y + (s.shut ? 0 : (s.name ? this.h : 0) + (i - s.first) * this.h); }
  // Draws the lines that are in view, and with a short list all of them.
  fill() {
    const { h, list } = this, top = list.scrollTop, view = list.clientHeight || 10 * h, long = this.flat.length > FULL;
    let y = 0, now = 0;
    this.secs.forEach((s, k) => {
      const n = s.shut ? 0 : s.items.length, from = y + (s.name ? h : 0), a = long ? clamp(Math.floor((top - from) / h) - MORE, 0, n) : 0, b = long ? clamp(Math.ceil((top + view - from) / h) + MORE, 0, n) : n;
      if (y <= top + h) now = k;
      if (s.a !== a || s.b !== b) { s.a = a; s.b = b; const el = list.children[k].lastElementChild; el.style.cssText = `height:${n * h}px;padding-top:${a * h}px`; setHtml(el, s.items.slice(a, b).map((o, i) => this.line(o, s.first + a + i)).join('')); }
      s.y = y; y = from + n * h;
    });
    this.box.querySelectorAll('.groups button').forEach((b, k) => b.classList.toggle('now', k === now));
  }
  line(o, i) {
    const html = lineHtml(o, i, { tick: this.value !== '' && o.value === this.value, leads: this.leads, all: this.flat.length, foot: true });
    if (o.more) return html.replace('class="item', `id="i${i}" class="item extra${i === this.walk.at ? ' at' : ''}`);
    const said = [o.label, o.note, this.stars && o.star && 'starred'].filter(Boolean).join(', '); // Its small buttons are no part of its name.
    return `${html.replace('class="item', `id="i${i}" aria-label="${esc(said)}" class="item${i === this.walk.at ? ' at' : ''}${o.dim ? ' dim' : ''}`).slice(0, -6)}${!this.listens ? '' : o.disabled ? '<span class="tool"></span>' : toolHtml({ value: 'listen', icon: 'speaker', label: 'Listen to', keys: 'space' }, o, 'ear')}${this.stars ? toolHtml({ value: 'star', icon: 'star', label: 'Star', keys: '*' }, o, 'star', Boolean(o.star)) : ''}</div>`;
  }
  again() { for (const s of this.secs) s.a = -1; this.fill(); }
  // The line the keys or the pointer are on comes in view, and the foot says what Enter does.
  show_(i) {
    const o = this.flat[i], go = this.box.querySelector('.go');
    go.hidden = !o || (o.disabled && !o.why); go.disabled = Boolean(o?.disabled);
    if (o) setText(go.firstChild, o.head ? `Unfold ${o.name}` : o.more ? `Show ${o.label}` : o.disabled ? o.why : `${this.verb} ${o.label}`);
    setText(this.box.querySelector('.about span'), o?.detail || '');
    if (!o) return;
    const y = this.placeOf(i), { h, list } = this, over = o.head || !this.secs.some((s) => s.name) ? 0 : h;
    if (y - over < list.scrollTop) list.scrollTop = y - over; else if (y + h > list.scrollTop + list.clientHeight) list.scrollTop = y + h - list.clientHeight;
    this.fill();
  }

  fold(name, is) {
    const lit = this.flat[this.walk.at]; this._seen = null;
    if (is) folded.add(this.key(name)); else folded.delete(this.key(name));
    const top = this.list.scrollTop; this.arrange(); this.list.scrollTop = top;
    // What was lit is in its head now, and what was a head is its first line.
    const s = this.secs.find((x) => x.name === name), i = this.flat.indexOf(lit);
    this.walk.to(i >= 0 ? i : s.first, true);
  }
  star(o) { o.star = !o.star; if (o.item) o.item.star = o.star; this.again(); this.emit('star', { value: o.value, on: o.star }); }
  hears(o) { clearTimeout(this._aim); this.emit('aim', { value: o.value, listen: true }); }
  pick(o, stay = false) {
    if (o.more) { this._gone = true; this.emit('more', { count: this.more?.count ?? null }); return; }
    if (o.disabled) { this.emit('refused', { why: o.why ?? '', value: o.value }); if (o.why) tell(o.why); return; }
    clearTimeout(this._aim); this.value = o.value;
    this.emit('pick', { value: o.value, stay, item: o.item ?? o });
    if (stay || this.inline) { this.again(); return; }
    this.close(o.value, 'picked');
  }
  onKey(e) {
    if (e.key === 'ArrowLeft' && !e.defaultPrevented && !e.composedPath()[0].matches('input, textarea') && this.beside?.contains(e.target)) { e.preventDefault(); this.field.focus(); return; }
    const letter = e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey;
    if (letter && e.target.closest('pro-chip, pro-segment, pro-button')) { e.stopPropagation(); this.field.focus(); return; }
    if (e.isComposing || (e.target !== this.field && e.target !== this.list)) return;
    const o = this.flat[this.walk.at], use = (fn) => { e.preventDefault(); e.stopPropagation(); fn(); };
    if (e.key === 'Escape') { if (this.field.value.trim()) use(() => this.clear()); return; }
    if (o && !o.head && toolKey(this, e, o, this.field)) return;
    if (e.metaKey || e.ctrlKey) return;
    const free = !this.field.value && {
      Home: () => this.walk.near(0, 1), End: () => this.walk.near(this.flat.length - 1, -1),
      ...(o && !e.shiftKey && { ArrowLeft: () => { const s = this.secs.find((x) => x.items.includes(o)); if (s?.name) this.fold(s.name, true); }, ArrowRight: () => { if (o.head) this.fold(o.name, false); else [...this.beside?.querySelectorAll('*') ?? []].find((n) => { n.focus?.(); return n.matches(':focus-within'); }); } }),
      ...(o && !o.head && !o.more && { ...(this.listens && { ' ': () => this.hears(o) }), ...(this.stars && { '*': () => this.star(o) }) }),
    }[e.key];
    if (free) { use(free); return; }
    if (this.walk.key(e, true)) return;
    // A letter typed on the list goes on in the search.
    if (e.target === this.list && letter) { e.stopPropagation(); this.field.focus(); return; }
    if (this.inline && e.key !== 'Tab' && !onlyShown(this)) e.stopPropagation();
  }

  draw() {
    const home = this.inline ? this.shadowRoot : this.pop.el, { field } = this;
    if (this.box.parentNode !== home) home.append(this.box);
    field.placeholder = this.placeholder; field.setAttribute('aria-label', this.label ? `Search ${this.label}` : 'Search'); this.list.setAttribute('aria-label', named(this, 'Choices')); this.list.setAttribute('aria-busy', Boolean(this.busy));
    this.querySelector(':scope > [slot=open]')?.setAttribute('aria-haspopup', 'dialog');
    if (this.open && !this.showing) this.show(); else if (!this.open && this.pop.open) this.pop.close();
    if (!this.showing) return;
    const { at } = this.walk, lit = this.flat?.[at], top = this.list.scrollTop, first = !this.flat;
    const other = this.pop.open && !field.value && this.all.length !== this._many; if (other) this.pop.el.style.height = '';
    this.arrange(); if (other) this.shorten();
    if (first) { this.start(); return; }
    this.list.scrollTop = top; const i = this.flat.findIndex((o) => lit && !o.head === !lit.head && (lit.head ? o.name === lit.name : o.value === lit.value));
    // Where a line was removed, the one that took its place is lit.
    const gone = i < 0 && lit && this._gone; if (gone) this._gone = false;
    this.walk.to(gone ? Math.min(at, this.flat.length - 1) : i, true); if (i < 0 && !gone && field.value) this.best();
  }
}
ProPicker.define('pro-picker');
