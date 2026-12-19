// A list: choosing in it, its order, a tree, and what is carried to and from it.
import { ProElement, sheet, named, setHtml, esc, wordsOf } from '../core/element.js';
import { putIn } from '../core/children.js';
import { MAC } from '../core/gesture.js';
import { dropZone } from '../core/drop.js';
import { byFinger, deepActive } from '../core/float.js';
import { nextOf } from '../core/roving.js';
import { reveal, scrollerOf } from '../core/scroll.js';
import { sized } from '../core/sized.js';
import { tell } from '../core/text.js';
import { units } from './helpers.js';
import { byTab } from '../core/keys.js';
import { softly } from '../core/press.js';
export * from './line.js';

const AROUND = 10; // Lines kept beside those in view, when there are thousands.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let ids = 0;

export class ProList extends ProElement {
  static says = 'Things in an order. What is chosen is filled.';
  static help = { mouse: [['Click', 'Chooses'], ['⇧ or ⌘', 'Takes more', (el) => el.many], ['Drag', 'Moves a line', (el) => !el.why()], ['Type', 'Find one']], finger: [['Tap', 'Chooses'], ['Drag the dots, or hold', 'Moves a line', (el) => !el.why()]] };
  static props = {
    label: '', value: '', empty: '', many: false, manual: false, order: true, eyes: true, stars: false, moves: false, showNames: false, middle: false, choosing: false,
    kind: '', accepts: '', sort: '', searching: false, busy: false, failed: '', rowHeight: null,
  };
  static css = sheet(`
    :host { display: block; position: relative; } :host([data-own]) { outline: none !important; } :host([data-many]) { overflow: auto; height: 100%; }
    .in { display: grid; grid-template-columns: minmax(0, 1fr); } ::slotted(*) { position: relative; } ::slotted([data-folded]) { display: none !important; }
    .to { position: absolute; left: 0; right: 0; height: 2px; margin-top: -1px; background: var(--pro-accent); pointer-events: none; z-index: 3; } .to::before { content: ""; position: absolute; left: 0; top: calc(1px - 4u); width: 8u; height: 8u; border-radius: 50%; background: var(--pro-accent); }
    .say { padding: 4u 8u; color: var(--pro-muted); } .say:empty { display: none; } .bone { height: var(--pro-head); padding: 0 8u; display: flex; align-items: center; } .bone i { height: 8u; border-radius: 4u; background: var(--pro-line); }
  `);
  build() {
    this.shadowRoot.innerHTML = '<div class="in"><slot></slot></div><div class="to" hidden></div><div class="empty say"><slot name="empty"></slot></div><div class="none say"><slot name="none">Nothing found</slot></div><div class="busy"><slot name="busy"></slot></div><div class="failed say"><slot name="failed"></slot></div>';
    this._own = `line-${ids += 1}`; this._picked = new Set(this.value ? [this.value] : []); this._known = new Map(); this.opened ??= null;
    this.$('slot:not([name])').addEventListener('slotchange', () => this.touch());
    this.addEventListener('keydown', (e) => this.key(e));
    this.addEventListener('focusin', (e) => { const el = this.rows.find((r) => r.el === e.target)?.el; this._had = true; if (el) { this._at = el.value || el; this.stop(); } });
    // A line that is moved keeps the focus, so its going is not told: it would end a run.
    this.addEventListener('focusout', (e) => { if (this._moving) e.stopImmediatePropagation(); }, true);
    this.addEventListener('focusout', (e) => { if (e.relatedTarget && !this.contains(e.relatedTarget)) this._had = false; });
    // A stage for the same things lights what is pointed at here.
    for (const type of ['pointerover', 'pointerleave', 'focusin', 'focusout']) this.addEventListener(type, (e) => { const value = (/over|in$/.test(type) && e.pointerType !== 'touch' && e.target.closest?.('pro-line')?.value) || ''; if (value !== (this._aim ?? '')) this.emit('aim', { value: this._aim = value }); });
    // What it takes is asked anew each time, so it may change.
    dropZone(this, { accepts: { split: () => [this.kind || this._own, ...this.accepts.split(/\s+/)].filter(Boolean) }, over: (d) => this.over(d), leave: () => this.unmark(), place: (d) => this.land(d) });
    new MutationObserver((l) => { if (!this._filling) for (const m of l) if (m.attributeName === 'on') m.target.closest('pro-line')?.touch(); else this.touch(); }).observe(this, { subtree: true, childList: true, attributes: true, attributeFilter: ['on', 'depth', 'parent'] });
    this.addEventListener('scroll', () => this._data && this.fill(), { passive: true });
    sized(this, () => { if (this._data) this.fill(); else for (const l of this.querySelectorAll(this.middle ? 'pro-line, pro-list-head' : 'pro-list-head')) l.touch(); });
  }

  // The lines on the page; or, for thousands, what they are made from: only those in
  // view are on the page then. `line(item)` gives the properties of one, or a pro-line.
  get lines() { return [...this.querySelectorAll('pro-line')].filter((l) => l.list === this); }
  get items() { return this._data ?? this.lines; }
  set items(data) { this._data = data; this.toggleAttribute('data-many', Boolean(data)); this.touch(); }
  line(item) { return item; }
  // Marks the line of what is pointed at elsewhere.
  aim(v) { for (const l of this.lines) l.toggleAttribute('aimed', Boolean(v) && l.value === v); }
  // Everything the arrows walk, in order: what is folded away is not among it.
  get rows() {
    if (this._data) return this._data.map((d) => ({ v: d.value, text: d.label ?? d.value, off: d.disabled, el: this._live?.get(d.value) }));
    return [...this.querySelectorAll('pro-line, pro-list-head')].filter((el) => el.closest('pro-list') === this && !el.hidden && !el.hasAttribute('data-folded') && !this.under(el)).map((el) => ({ v: el.value, text: el.text ?? el.label, off: el.disabled, el, head: el.localName === 'pro-list-head' }));
  }
  under(el) { for (let p = el.parentElement?.closest('pro-line'); p; p = p.parentElement?.closest('pro-line')) if (!this.isOpen(p)) return true; return false; }
  deep(el) { let n = 0; for (let p = el.parentElement?.closest('pro-line'); p; p = p.parentElement?.closest('pro-line')) n += 1; return n; }

  // Choosing. ⇧ takes a run from where the last press was, ⌘ one more or one less.
  get values() { const all = this._data ?? this.lines; return all.filter((x) => this._picked.has(x.value)).map((x) => x.value); }
  set values(list) { this._picked = new Set(list); this._p.value = list.at(-1) ?? ''; this.touch(); }
  choose(v, { more, run } = {}) {
    if (run && this.many && this._from !== undefined) {
      const all = this.rows.filter((r) => !r.head), [a, b] = [this._from, v].map((x) => all.findIndex((r) => r.v === x)).sort((x, y) => x - y);
      if (a < 0) { this.choose(v); return; }
      const part = all.slice(a, b + 1).filter((r) => !r.off).map((r) => r.v); this.taken(new Set(more ? [...this._picked, ...part] : part), v); return;
    }
    this._from = v;
    if (more && this.many) { const next = new Set(this._picked); if (!next.delete(v)) next.add(v); this.taken(next, next.has(v) ? v : [...next].at(-1) ?? ''); return; }
    this.taken(new Set([v]), v);
  }
  taken(next, v) {
    const was = this._picked; this._picked = next; this._p.value = v; this._quiet = true;
    if (was.size !== next.size || [...next].some((x) => !was.has(x))) this.emit('choose', { value: v, values: this.values });
    this.draw();
  }
  pick(it) { this.choose(it.value); }
  press(el, { more, run }) {
    if (el.disabled) { this.emit('refused', { why: el.why }); return; }
    el.focus(softly); this.choose(el.value, { more: more || this.choosing, run });
  }
  use(el) { if (!el.disabled) this.emit('use', { value: el.value }); }

  // What each line stands in: its head, and the branches from the outermost in. A search reads it, and says in `opened`
  // which of them hold what it found: those stand open for as long as it lasts, and how they were folded is not touched.
  get ways() {
    const to = new Map(), way = []; let head;
    for (const el of this.querySelectorAll('pro-line, pro-list-head')) { if (el.localName === 'pro-list-head') { head = el; way.length = 0; continue; } const n = this.level(el); way.length = Math.min(way.length, n); to.set(el, [head, ...way].filter(Boolean)); way[n] = el; }
    return to;
  }
  isOpen(el) { return el.open || Boolean(this.opened?.has(el)); }

  // Folding, of a branch or of what stands under a head.
  fold(el, open, all) {
    const beside = all ? [...el.parentElement.children].filter((c) => c.localName === el.localName && (c.localName === 'pro-list-head' || c.parent || c.lines.length)) : [el];
    for (const x of beside) if (this.isOpen(x) !== open) { x.open = open; this.opened?.delete(x); x.emit('fold', { open, value: x.value }); }
    this.draw();
  }
  // Lines written with a depth, and not inside each other, are folded here.
  folds() {
    let head, open = true, shut = Infinity;
    for (const el of this.children) {
      if (el.localName === 'pro-list-head') { head = el; open = this.isOpen(el); shut = Infinity; el.toggleAttribute('data-folded', Boolean(this.opened)); el.touch?.(); continue; }
      if (el.localName !== 'pro-line') continue;
      if (!el.hidden) head?.removeAttribute('data-folded'); // A head with nothing found under it goes.
      if (el.depth <= shut) shut = Infinity;
      el.toggleAttribute('data-folded', !open || shut < Infinity);
      if (el.parent && !this.isOpen(el)) shut = Math.min(shut, el.depth);
    }
  }

  key(e) {
    if (e.defaultPrevented || e.isComposing) return;
    const all = this.rows, i = all.findIndex((r) => r.el && r.el === e.target); if (i < 0) return;
    const { el, v, head } = all[i], mod = MAC ? e.metaKey : e.ctrlKey, used = () => { e.preventDefault(); e.stopPropagation(); };
    const to = (k, how) => { used(); const r = all[Math.min(all.length - 1, k)]; this.go(r.v ?? r.el, r.el); if (!r.head && !r.off && !this.manual && !this.choosing) this.choose(r.v, how); };
    if (mod && e.key.toLowerCase() === 'a' && this.many) { used(); this.taken(new Set(all.filter((r) => !r.head && !r.off).map((r) => r.v)), v); return; }
    if (mod) return;
    if (e.altKey) {
      const d = { ArrowUp: -1, ArrowDown: 1 }[e.key], side = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d && !head) { used(); this.shift(el, d); } else if (side && this.isTree && !head) { used(); this.deeper(el, side); }
      return;
    }
    const go = nextOf(e.key, i, all.length);
    if (go !== undefined) { to(go, { run: e.shiftKey }); return; }
    const kids = head || el?.parent || el?.lines?.length > 0;
    if (e.key === 'ArrowRight' && kids) { if (!this.isOpen(el)) { used(); this.fold(el, true); } else if (!head) to(i + 1); else used(); return; }
    if (e.key === 'ArrowLeft' && (this.isTree || head)) { if (kids && this.isOpen(el)) { used(); this.fold(el, false); } else { const up = all.slice(0, i).findLastIndex((r) => !r.head && this.level(r.el) < this.level(el)); if (up >= 0) to(up); else used(); } return; }
    if (e.key === '*' && this.isTree) { used(); this.fold(el, true, true); return; }
    if (e.key === 'Enter' || e.key === ' ') {
      // After a press with the mouse, Space is the page's: it plays.
      if (e.composedPath()[0] !== el || (e.key === ' ' && !byTab(el))) return;
      used(); if (e.repeat) return;
      if (head) { this.fold(el, !this.isOpen(el)); return; }
      if (el.disabled) { this.emit('refused', { why: el.why }); return; }
      if (e.key === ' ' ? this.many || this.choosing : !this._picked.has(v)) this.choose(v, { more: e.key === ' ' }); else if (e.key === ' ') this.choose(v);
      if (e.key === 'Enter') this.use(el);
      return;
    }
    if (head) return;
    if (e.key === 'F2' && this.showNames) { used(); if (!el.refuses()) el.rename(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && el.removable) { used(); if (!e.repeat) this.takeOut(el); return; }
    if (e.key.length !== 1 || e.shiftKey && !/\p{L}/u.test(e.key)) return;
    const now = performance.now(); this._sought = now - (this._since ?? -1e4) < 700 ? this._sought + e.key.toLowerCase() : e.key.toLowerCase(); this._since = now;
    const from = this._sought.length > 1 ? i : i + 1, hit = [...all.slice(from), ...all.slice(0, from)].find((r) => !r.head && r.text.toLowerCase().startsWith(this._sought));
    if (hit) to(all.indexOf(hit));
  }
  // One stop for Tab, and the focus is found again by its value when lines are renewed.
  go(v, el) {
    this._at = v; this._quiet = true;
    if (this._data) { this.sight(v); this.fill(); el = this._live.get(v); }
    this.stop(); el?.focus(softly); if (el && !this._data) { const s = scrollerOf(this) ?? (this.scrollHeight > this.clientHeight ? this : null); if (s) { el.toggleAttribute('data-placed', el.localName !== 'pro-line'); reveal(s, el.row ?? el, this.querySelector('pro-list-head') && el.localName === 'pro-line' ? el.row.offsetHeight : 0); el.removeAttribute('data-placed'); } }
  }
  stop() {
    const all = this.rows.filter((r) => r.el), at = (this._at === undefined ? null : all.find((r) => r.v === this._at || r.el === this._at)) ?? all.find((r) => r.v === this.value && !r.head) ?? all.find((r) => !r.head) ?? all[0];
    for (const el of this.querySelectorAll('pro-line, pro-list-head')) { const n = el === at?.el ? 0 : -1; if (el.tabIndex !== n || !el.hasAttribute('tabindex')) el.tabIndex = n; }
    return at?.el;
  }

  takeOut(el) {
    if (el.refuses()) return;
    const all = this.rows.filter((r) => !r.head), values = this._picked.has(el.value) ? this.values : [el.value];
    const gone = () => { const i = all.findIndex((r) => r.v === el.value), next = all.slice(i).find((r) => !values.includes(r.v)) ?? all.slice(0, i).findLast((r) => !values.includes(r.v)); this._had = true; if (next) { this.go(next.v, next.el); this._picked = new Set([next.v]); this._p.value = next.v; this._from = next.v; } this.emit('remove', { values }); this.touch(); };
    if (el.confirm && (el.confirmFor !== 'touch' || byFinger())) el.asks(gone); else gone();
  }

  // Order. A place is a parent, or none, and the line that comes after it.
  get isTree() { return this._tree ?? false; }
  get nested() { return Boolean(this.querySelector('pro-line > pro-line')) || !this.lines.some((l) => l.depth); }
  level(el) { return el ? this.deep(el) + (el.depth ?? 0) : 0; }
  up(el) { const p = el.parentElement.closest('pro-line'); if (p) return p; const all = this.lines; for (let i = all.indexOf(el) - 1; i >= 0; i -= 1) if (all[i].depth < el.depth) return all[i]; return null; }
  branch(el) { if (el.lines.length) return [el, ...el.querySelectorAll('pro-line')]; const all = this.lines, i = all.indexOf(el); let n = i + 1; while (!el.lines.length && all[n] && !el.contains(all[n]) && all[n].depth > el.depth) n += 1; return all.slice(i, n); }
  // What an app keeps, and gets back: the values in order, and in a tree where each stands.
  get handled() { return this.arrangement; }
  get arrangement() {
    if (this._data) return this._data.map((d) => d.value);
    const all = this.lines; if (!this.isTree) return all.map((l) => l.value);
    const seen = new Map(); return all.map((l) => { const parent = this.up(l)?.value ?? null, index = seen.get(parent) ?? 0; seen.set(parent, index + 1); return { value: l.value, parent, index }; });
  }
  set arrangement(order) {
    if (this._data) { const by = new Map(this._data.map((d) => [d.value, d])); this._data = order.map((v) => by.get(v)).filter(Boolean); this.draw(); return; }
    const by = (v) => this.lines.find((l) => l.value === v) ?? this._known.get(v), deep = new Map(), nested = this.nested, now = deepActive();
    for (const o of order) {
      const { value, parent = null } = typeof o === 'object' ? o : { value: o }, el = by(value); if (!el) continue;
      if (nested && parent !== null) putIn(by(parent), el); else { if (typeof o === 'object') { deep.set(value, parent === null ? 0 : deep.get(parent) + 1); if (!nested) el.depth = deep.get(value); } putIn(this, el); el.removeAttribute('slot'); }
    }
    if (now?.localName === 'pro-line' && now.isConnected) now.focus(softly);
    this.draw();
  }
  restore(v) {
    if (!v.shown) { super.restore(v); return; }
    for (const [value, shown] of Object.entries(v.shown)) { const l = this.lines.find((x) => x.value === value); if (l) l.shown = shown; }
    this.emit('input', { value: v.shown, prop: 'shown' });
  }
  move(els, { parent = null, before = null }) {
    if (this._data) { const vs = els.map((x) => x.value ?? x), rest = this._data.filter((d) => !vs.includes(d.value)), i = before === null ? rest.length : rest.findIndex((d) => d.value === (before.value ?? before)); this._data = [...rest.slice(0, i), ...this._data.filter((d) => vs.includes(d.value)), ...rest.slice(i)]; this.draw(); return; }
    const nested = this.nested, now = deepActive(); this._moving = true;
    for (const el of els) {
      const all = this.contains(el) ? this.branch(el) : [el];
      if (nested) { putIn(parent ?? this, el, before); if (parent) { el.slot = 'kids'; el.depth = 0; } else el.removeAttribute('slot'); continue; }
      const by = (parent ? parent.depth + 1 : 0) - el.depth, block = parent && !before ? this.branch(parent).at(-1).nextElementSibling : before; for (const x of all) { putIn(this, x, block); x.depth += by; }
    }
    if (parent) parent.open = true;
    if (now?.localName === 'pro-line') now.focus(softly);
    this._moving = false; this.draw();
  }
  // Places it and tells it once, unless it is where it was.
  put(els, where, how) { const { arrangement } = this; this.move(els, where); this.tells({ arrangement }, how); }
  place(it, before) { this.put([it], { parent: before ? this.up(before) : null, before }); }
  why() { return this.sort ? `Sorted by ${this.sort}: no order by hand` : this.order ? '' : 'This list has no order of its own'; }
  // The lines that go along: all that are picked, when this one is among them, and
  // never one that is inside another.
  along(el) { const vs = this._picked.has(el.value) ? this._picked : new Set([el.value]), all = this.lines.filter((l) => vs.has(l.value) && !l.locked); return all.filter((l) => { for (let p = this.up(l); p; p = this.up(p)) if (all.includes(p)) return false; return true; }); }
  keyed(fn) { const { arrangement } = this; fn(); if (same(arrangement, this.arrangement)) return false; this.run({ arrangement }, (was) => this.tells(was)); return true; }
  shift(el, d) {
    if (el.refuses()) return;
    const why = this.why() || (el.locked ? 'It is locked in its place' : ''); if (why) { this.emit('refused', { why }); tell(why); return; }
    this.keyed(() => {
      if (this._data) { const vs = [el.value], i = this._data.findIndex((x) => x.value === el.value), to = this._data[d < 0 ? i - 1 : i + 2]; if (d < 0 ? i > 0 : i < this._data.length - 1) this.move(vs, { before: to ?? null }); this.go(el.value); return; }
      const els = this.along(el), up = this.up(els[0]), row = this.lines.filter((l) => this.up(l) === up), i = row.indexOf(d < 0 ? els[0] : els.at(-1)), other = row[i + d];
      if (other) this.move(els, { parent: up, before: d < 0 ? other : row[i + 2] ?? null });
      this.go(el.value, el);
    });
    const all = this._data ?? this.lines; tell(`${el.text}, ${all.findIndex((x) => x.value === el.value) + 1} of ${all.length}`);
  }
  // ⌥→ puts it into the branch before it, ⌥← takes it out of the one it is in.
  deeper(el, d) {
    const up = this.up(el), row = this.lines.filter((l) => this.up(l) === up), into = row[row.indexOf(el) - 1];
    if (el.refuses() || this.why() || (d > 0 ? !(into?.parent || into?.lines.length) : !up)) return;
    this.keyed(() => { if (d > 0) this.move([el], { parent: into }); else { const out = this.up(up), beside = this.lines.filter((l) => this.up(l) === out); this.move([el], { parent: out, before: beside[beside.indexOf(up) + 1] ?? null }); } this.go(el.value, el); });
    tell(d > 0 ? `${el.text}, in ${into.text}` : `${el.text}, out of ${up.text}`);
  }

  // Carrying. The list says what is taken; the same road leads to its own places, to
  // another list, and out to a timeline.
  lift(el) {
    if (el.locked || (!this.order && !this.kind)) return null;
    const els = this._data ? [el] : this.along(el); if (!els.length) return null;
    return { kind: this.kind || this._own, items: els.map((l) => l.value), text: els.length > 1 ? `${els.length} lines` : el.text, icon: el.icon, from: el, lines: els, source: this };
  }
  lifted(d, is) { this.toggleAttribute('data-own', is && !this.kind); for (const l of d.lines ?? []) l.toggleAttribute('data-carried', is); if (!is) this.unmark(); }
  unmark() { this.$('.to').hidden = true; this._into?.row.classList.remove('into'); this._into = null; clearTimeout(this._rest); this._rested = null; }
  over(d) {
    const own = d.source === this, why = this.why(); this._still = false; if (own && why) return { refused: why };
    if (d.x === undefined) { this._last = { parent: null, before: null }; return {}; } // It is pasted.
    const moved = own ? new Set(d.lines.flatMap((l) => (this._data ? [l] : this.branch(l)))) : new Set(), rows = this.rows.filter((r) => r.el && !r.head && !moved.has(r.el)), u = units(this, 1);
    const boxes = rows.map((r) => ({ ...r, box: r.el.row.getBoundingClientRect() })), hit = boxes.find((r) => d.y >= r.box.top && d.y < r.box.bottom), branch = hit && (hit.el.parent || hit.el.lines.length > 0);
    const rests = hit && branch && !this.isOpen(hit.el) ? hit.el : null; if (rests !== this._rested) { clearTimeout(this._rest); this._rested = rests; if (rests) this._rest = setTimeout(() => this.fold(rests, true), 600); }
    this._into?.row.classList.remove('into'); this._into = null;
    if (branch && d.y > hit.box.top + hit.box.height / 4 && d.y < hit.box.bottom - hit.box.height / 4) { this._into = hit.el; hit.el.row.classList.add('into'); this.$('.to').hidden = true; this._last = { parent: hit.el, before: null }; return { text: `Into ${hit.el.text}` }; }
    const at = boxes.findIndex((r) => d.y < r.box.top + r.box.height / 2), next = at < 0 ? null : boxes[at], prev = boxes[at < 0 ? boxes.length - 1 : at - 1];
    // How far along the pointer is chooses how deep, where more than one is possible.
    const least = next ? this.level(next.el) : 0, most = prev ? this.level(prev.el) + ((prev.el.parent || prev.el.lines.length) && this.isOpen(prev.el) ? 1 : 0) : 0, left = this.getBoundingClientRect().left, deep = this.isTree ? Math.max(least, Math.min(Math.max(least, most), Math.round((d.x - left) / (16 * u)) - 2)) : 0;
    let parent = null; if (prev && deep > 0) { parent = prev.el; while (parent && this.level(parent) >= deep) parent = this.up(parent); }
    const before = next && this.level(next.el) === deep ? next.el : null; this._last = { parent, before };
    const row = (l) => (this._data ? this._data.map((x) => x.value) : this.lines.filter((x) => this.up(x) === this.up(l)).map((x) => x.value)), first = own && !this._data && d.lines[0], idx = first ? row(first) : null;
    const still = own && (this._data ? (() => { const i = this._data.findIndex((x) => x.value === d.items[0]); return (before?.value ?? null) === (this._data[i + 1]?.value ?? null) || before?.value === d.items[0]; })() : !d.copy && this.up(first) === parent && d.lines.every((l, k) => !k || idx.indexOf(l.value) === idx.indexOf(d.lines[k - 1].value) + 1) && (before?.value ?? null) === (idx[idx.indexOf(d.lines.at(-1).value) + 1] ?? null));
    this._still = still; const mark = this.$('.to'), box = this.getBoundingClientRect(), y = next ? next.box.top : prev ? prev.box.bottom : box.top; mark.hidden = still; mark.style.top = `${y - box.top + this.scrollTop}px`; mark.style.left = `${deep * 16 * u}px`;
    return parent && !own ? { text: `Into ${parent.text}` } : {};
  }
  // What lands. Lines of another list are taken over here and told by both, which is
  // one step of undo; a copy, a file and anything else is the app's to make.
  land(d) {
    const to = this._last ?? { parent: null, before: null }, more = { before: to.before?.value ?? null, into: to.parent?.value ?? null, copy: Boolean(d.copy) };
    const { source } = d; if (!source || d.copy || this._data || source._data) { if (source === this && !d.copy && !this._still) this.put(d.lines, to); return more; }
    if (source === this) { if (!this._still) this.put(d.lines, to); return more; }
    const [a, b] = [source.arrangement, this.arrangement]; for (const l of d.lines) { source._known.set(l.value, l); this._known.set(l.value, l); }
    this.move(d.lines, to); source.draw(); const [left, now] = [source.arrangement, this.arrangement], tell = (el, from, to) => el.emit('change', { from: { arrangement: from }, to: { arrangement: to }, prop: 'arrangement' }); tell(source, a, left); tell(this, b, now);
    return more;
  }

  // Several eyes at once are one change of the list.
  showed(map) { if (map.size === 1) { const [[l, shown]] = map; l.tells({ shown }); return; } this.shows(map); }
  shows(map, how) { const from = {}, to = {}; for (const [l, was] of map) if (l.shown !== was) { from[l.value] = was; to[l.value] = l.shown; } if (Object.keys(to).length) this.emit('change', { from: { shown: from }, to: { shown: to }, prop: 'shown', ...how }); }
  alone(el) { const all = this.lines.filter((l) => !l.disabled), only = el.shown && all.every((l) => l === el || !l.shown), map = new Map(all.map((l) => [l, l.shown])); for (const l of all) l.shown = only || l === el; this.shows(map, { alone: !only }); }

  // Thousands: only what is in view, and a few around it, is on the page.
  get tall() { return this.rowHeight ? units(this, this.rowHeight) : (this._tall ??= units(this, 0) || this.probe()); }
  probe() { const l = document.createElement('pro-line'); l.style.visibility = 'hidden'; this.append(l); const h = l.offsetHeight; l.remove(); return h || 28; }
  sight(v) { const i = this._data.findIndex((d) => d.value === v), h = this.tall, y = i * h; if (y < this.scrollTop) this.scrollTop = y; else if (y + h > this.scrollTop + this.clientHeight) this.scrollTop = y + h - this.clientHeight; }
  fill() {
    const data = this._data, h = this.tall, first = Math.max(0, Math.floor(this.scrollTop / h) - AROUND), last = Math.min(data.length, Math.ceil((this.scrollTop + this.clientHeight) / h) + AROUND), live = this._live ??= new Map(), want = data.slice(first, last), keep = new Set(want.map((d) => d.value)), now = deepActive();
    this._filling = true;
    for (const [v, el] of live) if (!keep.has(v) && el !== now) { el.remove(); live.delete(v); }
    want.forEach((d, k) => {
      let el = live.get(d.value); const made = this.line(d);
      if (made instanceof HTMLElement) { if (el && el !== made) el.remove(); el = made; } else { el ??= document.createElement('pro-line'); if (el._item !== d) { Object.assign(el, made); el._item = d; } }
      live.set(d.value, el); el.setAttribute('aria-setsize', data.length); el.setAttribute('aria-posinset', first + k + 1); el.selected = this._picked.has(d.value); el.style.order = first + k;
      if (el.parentNode !== this) this.append(el);
    });
    // Reading order is the order on the page, so what came late is put in its place.
    let prev = null; for (const d of want) { const el = live.get(d.value); if ((prev ? prev.nextElementSibling : this.firstElementChild) !== el && el !== now) { if (prev) prev.after(el); else this.prepend(el); } prev = el; }
    const box = this.$('.in').style; box.paddingTop = `${first * h}px`; box.paddingBottom = `${(data.length - last) * h}px`;
    queueMicrotask(() => { this._filling = false; }); this.stop();
  }

  draw() {
    this.setAttribute('aria-label', named(this));
    if (this.value !== [...this._picked].at(-1) && !this._picked.has(this.value)) this._picked = new Set(this.value ? [this.value] : []);
    const lines = this._data ? [] : this.lines, n = this._data?.length ?? (this.opened ? lines.filter((l) => !l.hidden) : lines).length; this._tree = lines.some((l) => l.parent || l.depth || l.lines.length > 0);
    this.setAttribute('role', this._tree ? 'tree' : 'listbox'); if (this.many) this.setAttribute('aria-multiselectable', true); else this.removeAttribute('aria-multiselectable');
    if (this._data) this.fill(); else { this.folds();
      // A line is drawn again only when something it is drawn by has changed: of thousands that is one or two.
      const all = JSON.stringify([this._own, this._tree, this.order, this.sort, this.choosing, this.eyes, this.stars, this.moves, this.middle]);
      for (const l of lines) { l.selected = this._picked.has(l.value); const by = `${all} ${this.deep(l)} ${this.isOpen(l)} ${l.childElementCount}`; if (l._by !== by) { l._by = by; l.touch(); } }
    }
    // Of the four things it can say instead, it says one.
    if (this.busy && !this._load) { this._load = setTimeout(() => { this._loads = true; this.draw(); }, 200); } if (!this.busy) { clearTimeout(this._load); this._load = 0; this._loads = false; }
    const what = this.busy ? (this._loads ? 'busy' : '') : this.failed ? 'failed' : n ? '' : this.searching ? 'none' : this.empty || this.querySelector('[slot=empty]') ? 'empty' : '';
    for (const k of ['empty', 'none', 'busy', 'failed']) this.$(`.${k}`).hidden = k !== what;
    this.$('.in').hidden = this.busy ? this._loads : what === 'failed'; for (const k of ['empty', 'failed']) if (!this.querySelector(`[slot=${k}]`)) this.$(`.${k} slot`).textContent = this[k];
    if (what === 'busy' && !this.querySelector('[slot=busy]')) setHtml(this.$('.busy slot'), `<div class="say">${esc(wordsOf(this.busy))}</div>${[62, 44, 71, 38, 55].map((w) => `<div class="bone"><i data-css="width:${w}%"></i></div>`).join('')}`);
    this.setAttribute('aria-busy', Boolean(this.busy));
    const at = this._data ? null : this.stop(), now = deepActive();
    if (this._had && at && (now === document.body || !now)) at.focus(softly);
    // Picked from outside, it comes in sight, unless the person points at the list.
    if (this.value !== this._shownAt) { const quiet = this._quiet || this.matches(':hover'); this._shownAt = this.value; if (!quiet && this.value) { if (this._data) { this.sight(this.value); this.fill(); } else { const el = lines.find((l) => l.value === this.value), s = el && scrollerOf(this); if (s && s.contains(this)) reveal(s, el.row ?? el); } } }
    this._quiet = false;
  }
}
ProList.define('pro-list');
