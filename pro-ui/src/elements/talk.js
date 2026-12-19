// A list that grows at its foot: a conversation, what happened, the lines of a job.
import { ProElement, downCss, sheet, named } from '../core/element.js';
import { icon } from '../core/icons.js';
import { tell } from '../core/text.js';
import { keepsScroll } from '../core/scroll.js';
import { sized } from '../core/sized.js';
import { byId, deepActive } from '../core/tree.js';
import { softly } from '../core/press.js';
import { hour as clock, lasted, mirror, shows } from './helpers.js';
import { stateName } from './state.js';

const FOOT = 24, APART = 5 * 60000;
const dayOf = (d) => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export class ProLog extends ProElement {
  static says = 'What was said and what happened, the newest at the foot. It stays where you read when you scroll up.';
  static help = { mouse: [['Scroll up', 'It stays there'], ['Click “new”', 'Goes to the foot', (el) => shows(el, '.new')], ['↑ in an empty field', 'Brings back what you said last']], finger: [['Swipe', 'Scrolls'], ['Tap “new”', 'Goes to the foot', (el) => shows(el, '.new')]] };
  static props = { label: '', noun: '', follows: true, asLines: false, most: 5000, for: '', open: true };
  static css = [downCss, sheet(`
    :host { position: relative; display: block; min-height: 0; height: 100%; overflow: hidden; } .in { height: 100%; overflow: auto; touch-action: pan-y; --pro-ring-offset: -2px; } .all { display: flow-root; padding: 8u 0; -webkit-user-select: text; user-select: text; }
    .new { position: absolute; left: 50%; bottom: 8u; transform: translateX(-50%); display: flex; align-items: center; gap: 4u; height: var(--pro-row); padding: 0 10u 0 6u; border-radius: calc(var(--pro-row) / 2); background: var(--pro-accent); color: var(--pro-on-accent); font-size: var(--pro-label-size); font-weight: 600; white-space: nowrap; box-shadow: var(--pro-shadow); } @hover { .new:hover { outline: 1px solid var(--pro-text); } }
    .rows { font: var(--pro-number-size)/1.5 var(--pro-code); counter-reset: l var(--gone, 0); } .rows div { position: relative; padding: 0 8u 0 44u; white-space: pre-wrap; overflow-wrap: anywhere; counter-increment: l; content-visibility: auto; contain-intrinsic-size: auto 17u; } .rows div::before { content: counter(l); position: absolute; left: 0; width: 32u; text-align: right; color: var(--pro-muted); } .rows [data-level=error] { color: var(--pro-danger); } .rows :is([data-level=warn], [data-level=warning]) { color: var(--pro-warn); } .rows [data-level=good] { color: var(--pro-good); } .rows [data-level=quiet] { color: var(--pro-muted); }
    :host([as-lines]) .in { background: var(--pro-sunken); } :host([as-lines]) .all { padding: 4u 0; }
    /* Closed it is its last line, and the line that opened it stays, to close it again. */
    :host([data-folds]) { display: flex; flex-direction: column; } :host([data-folds]) .in { flex: 1; min-height: 0; } :host([data-shut]) { height: auto !important; } :host([data-shut]) .in { display: none; }
    .fold { flex: none; display: flex; align-items: center; gap: 6u; width: 100%; height: max(var(--pro-first), var(--pro-least)); padding: 0 12u 0 8u; text-align: left; --pro-ring-offset: -2px; } .fold .icon { flex: none; color: var(--pro-muted); transition: transform var(--pro-quick); } .fold.is .icon { transform: rotate(90deg); } .fold.is { border-bottom: 1px solid var(--pro-line); } @hover { .fold:hover { background: var(--pro-raised); } } .last { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .fold.is .last, .fold b { font-weight: 600; } .fold b { margin-right: 6u; } .many { flex: none; font-size: var(--pro-label-size); color: var(--pro-accent); }
  `)];
  build() {
    this.shadowRoot.innerHTML = `<button class="fold" hidden>${icon('chevron')}<span class="last"></span><span class="many"></span></button><div class="in" tabindex="0"><div class="all"><slot></slot><div class="rows"></div></div></div><button class="new" hidden>${icon('down')}<span></span></button>`;
    const box = this.box = this.$('.in'), all = this.$('.all'); this.foot = true; this.fresh = 0; this.gone = 0; let last = 0;
    // It is at its foot until the person scrolls up, and again once they are back there.
    box.addEventListener('scroll', () => { const at = box.scrollTop, low = box.scrollHeight - at - box.clientHeight < FOOT; if (low) this.at(true); else if (at < last - 1) this.at(false); last = at; this.keep(); }, { passive: true });
    sized([all, box], () => this.settle()); keepsScroll(box);
    this.$('slot').addEventListener('slotchange', () => { const n = this.entries.length, more = n - (this._n ?? 0); this._n = n; if (more > 0) this.came(more); this.touch(); });
    this.$('.fold').addEventListener('click', () => { this.open = !this.open; this.fresh = 0; this.count(); this.emit('fold', { open: this.open, value: this.id }); });
    this.$('.new').addEventListener('click', () => { this.toFoot(); box.focus(softly); });
    for (const early of [true, false]) this.hear(document, 'keydown', (e) => this.again(e, early), early);
  }
  get entries() { return [...this.children].filter((c) => !c.slot); }
  at(foot) { if (foot === this.foot) return; this.foot = foot; if (foot) this.fresh = 0; this.count(); }
  came(n) { if (!this.open) this.touch(); if (!this.open || !this.foot) { this.fresh += n; this.count(); } }
  count() { const text = this.fresh ? `${this.fresh} new${this.noun && this.fresh > 1 ? ` ${this.noun}` : ''}` : ''; this.$('.new').hidden = !this.open || this.foot || !text; this.$('.new span').textContent = text; this.$('.many').textContent = this.open ? '' : text; }
  toFoot() { this.at(true); this.box.scrollTop = this.box.scrollHeight; }
  // What is read does not move when something over it grows, also where the browser does not see to it.
  keep() { const top = this.box.getBoundingClientRect().top, rows = this.$('.rows'), all = rows.childElementCount ? [] : this.entries, el = all.find((x) => x.getBoundingClientRect().bottom > top); this._read = el ? { el, y: el.getBoundingClientRect().top - top } : null; }
  settle() { if (this.foot && this.follows) { this.box.scrollTop = this.box.scrollHeight; return; } const r = this._read; if (!r?.el.isConnected) return; const by = r.el.getBoundingClientRect().top - this.box.getBoundingClientRect().top - r.y; if (Math.abs(by) > 0.5) this.box.scrollTop += by; }

  // Lines of a job. The oldest go when there are more than `most`; the numbers go on. How high it
  // is now is asked once a frame and not at every line: for that WebKit lays out all of them.
  print(text, level = '') {
    const rows = this.$('.rows'), made = document.createDocumentFragment(), list = String(text).replace(/\n$/, '').split('\n').slice(-this.most);
    for (const t of list) { const d = document.createElement('div'); d.textContent = t || ' '; if (level) d.dataset.level = level; made.append(d); }
    rows.append(made); this.came(list.length); this._soon ??= requestAnimationFrame(() => this.trim());
    if (rows.childElementCount > this.most + 1000) this.trim(); // A page that is not seen has no frames.
  }
  trim() {
    cancelAnimationFrame(this._soon); this._soon = null; const rows = this.$('.rows'), over = rows.childElementCount - this.most, down = this.foot && this.follows, y = (el) => el.getBoundingClientRect().bottom - this.box.getBoundingClientRect().top, all = rows.children;
    // The line that is read keeps its place, by its own place before and after: some browsers see to it themselves.
    let read = null, was = 0; if (over > 0 && !down) { let a = over, b = all.length - 1; while (a < b) { const m = (a + b) >> 1; if (y(all[m]) > 0) b = m; else a = m + 1; } read = all[a]; was = y(read); }
    for (let i = 0; i < over; i += 1) rows.firstElementChild.remove();
    if (over > 0) { this.gone += over; rows.style.setProperty('--gone', this.gone); } const by = read ? y(read) - was : 0; if (Math.abs(by) > 0.5) this.box.scrollTop += by;
    if (down) this.box.scrollTop = this.box.scrollHeight;
  }
  clear() { cancelAnimationFrame(this._soon); this._soon = null; this.$('.rows').replaceChildren(); this.gone = 0; this.$('.rows').style.removeProperty('--gone'); }

  // ↑ in the empty field it belongs to brings back what was said last, to be changed. A field of
  // ours keeps its keys to itself, so there it is heard before the field has it.
  again(e, early) {
    if (e.key !== 'ArrowUp' || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const field = e.composedPath().find((n) => n.nodeType === 1 && (n === byId(this, this.for) || (this.id && n.getAttribute('for') === this.id && byId(n, this.id) === this))); if (!field || field.contains(this) || Boolean(field._p) !== early) return;
    const typed = deepActive(), entry = this.entries.filter((x) => x.by === 'me').at(-1); if ((field.value ?? typed.value ?? typed.textContent) || !entry || typed.ariaExpanded === 'true') return;
    e.preventDefault(); this.emit('again', { entry, text: entry.words });
    // It is written on from its end, once the app has put it there.
    requestAnimationFrame(() => { const n = typed.value?.length; if (n && deepActive() === typed && typed.selectionEnd === 0) typed.setSelectionRange?.(n, n); });
  }
  // The last that was said or printed. It is told as it comes, since nobody sees the log.
  line() {
    const b = this.$('.fold'), row = this.$('.rows').lastElementChild, x = row ? null : this.entries.at(-1), text = row?.textContent ?? (x?.heading || (x?.words ?? x?.textContent ?? '').trim());
    b.classList.toggle('is', this.open); b.setAttribute('aria-expanded', this.open); const last = this.$('.last'), who = document.createElement('b'); who.textContent = this.open ? '' : x?.label ?? ''; last.replaceChildren(...(who.textContent ? [who] : []), this.open ? named(this, 'Messages') : text || 'Nothing yet');
    if (!this.open && text !== this._line && this._line !== undefined && x?.state !== 'streaming') tell(`${x?.label ?? ''} ${text}`.trim()); this._line = this.open ? undefined : text;
  }
  // A name and a time stand only where they change, and a line between two days.
  draw() {
    this.box.setAttribute('role', 'log'); this.box.setAttribute('aria-live', this.asLines ? 'off' : 'polite'); this.box.setAttribute('aria-label', named(this, 'Messages')); this._n ??= this.entries.length;
    this.toggleAttribute('data-shut', !this.open); if (!this.open) this.toggleAttribute('data-folds', true); this.$('.fold').hidden = !this.hasAttribute('data-folds'); this.line();
    let prev = null, said = null; // A step has no name on it, so the words after it are told apart from the words before it.
    for (const x of this.entries) {
      if (!(x instanceof ProEntry)) continue;
      const d = x.date, was = prev?.date, day = d && was && d.toDateString() !== was.toDateString() ? dayOf(d) : '', first = !said || Boolean(day) || said.by !== x.by || said.label !== x.label || Boolean(d && was && d - was > APART);
      if (x._first !== first || x._day !== day) { x._first = first; x._day = day; x.touch(); } prev = x; if (!x.foldable) said = x;
    }
    if (this.foot && this.follows) this.box.scrollTop = this.box.scrollHeight; this.keep();
  }
}

export class ProEntry extends ProElement {
  static says = 'One thing that was said or that happened.';
  static help = { mouse: [['Drag over the words', 'To copy them'], ['Rest on it', 'Its tools']], finger: [['Tap', 'Its tools']] };
  static props = { by: 'them', label: '', time: '', state: '', heading: '', foldable: false, open: false, took: null };
  static css = [downCss, sheet(`
    :host { display: block; padding: 2u 12u; line-height: 1.5; } :host([data-first]) { padding-top: 10u; } .day { display: flex; align-items: center; gap: 10u; padding: 6u 0 10u; font-size: var(--pro-hint-size); color: var(--pro-muted); -webkit-user-select: none; user-select: none; } .day::before, .day::after { content: ""; flex: 1; height: 1px; background: var(--pro-line); }
    .who { display: flex; align-items: baseline; gap: 8u; padding-bottom: 2u; } .name { font-weight: 600; } .time { font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); } .one { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); justify-items: start; } .text { min-width: 0; max-width: 100%; overflow-wrap: anywhere; cursor: text; } .text, ::slotted([slot=card]) { -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; } :host([data-told]) .text { white-space: pre-wrap; }
    :host([data-pro-by=me]) .one, :host([data-pro-by=me]) .who { justify-items: end; justify-content: flex-end; } :host([data-pro-by=me]) .text { max-width: 85%; padding: 6u 10u; border-radius: 8u; background: var(--pro-raised); } :host([data-pro-state=sending]) .text { opacity: .6; }
    :host([data-pro-by=app]) { text-align: center; color: var(--pro-muted); font-size: var(--pro-label-size); } :host([data-pro-by=app]) .one { justify-items: center; } :host([data-pro-by=app]) .who { justify-content: center; }
    .caret { display: inline-block; width: 6u; height: 1em; margin-left: 2u; vertical-align: -.12em; background: var(--pro-accent); animation: caret 1s steps(2, jump-none) infinite; } @keyframes caret { to { opacity: 0; } } @media (prefers-reduced-motion: reduce) { .caret { animation: none; } }
    .bad { display: flex; align-items: center; gap: 6u; padding-top: 2u; font-size: var(--pro-label-size); color: var(--pro-danger); } .bad.waits { color: var(--pro-muted); } .back { height: max(var(--pro-row), var(--pro-least)); margin-right: -6u; padding: 0 6u; border-radius: var(--pro-radius); color: var(--pro-text); } ::slotted(pro-button[slot=action][size=small]) { margin-right: calc((var(--pro-small) - var(--pro-row)) / 2); } @hover { .back:hover { background: var(--pro-raised); } } ::slotted([slot=reactions]) { margin-top: 4u; } ::slotted([slot=card]) { display: block; margin-top: 6u; text-align: left; }
    .tools { position: absolute; right: 0; top: -4u; display: flex; opacity: 0; background: var(--pro-panel); border-radius: var(--pro-radius); } :host([data-pro-by=me]) .tools { top: 2u; right: auto; left: 0; } @hover { :host(:hover) .tools { opacity: 1; } } :host(:focus-within) .tools { opacity: 1; } @media (hover: none) { .tools { position: static; margin: 0 calc((var(--pro-icon) - var(--pro-row)) / 2); opacity: 1; } }
    .fold { display: flex; align-items: center; gap: 6u; max-width: 100%; height: var(--pro-row); padding-right: 6u; border-radius: var(--pro-radius); text-align: left; } .fold .icon, .fold pro-state { flex: none; } .fold .icon { color: var(--pro-muted); transition: transform var(--pro-quick); } .fold.is .icon { transform: rotate(90deg); } .fold .h { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .fold .took { color: var(--pro-muted); font: var(--pro-hint-size)/1.2 var(--pro-figures); white-space: nowrap; } @hover { .fold:hover { background: var(--pro-raised); } } :host([foldable]) .text { padding-left: 22u; color: var(--pro-muted); }
  `)];
  build() {
    this.shadowRoot.innerHTML = `<div class="day" role="separator" hidden></div><div class="who"><span class="name"></span><span class="time"></span></div><div class="one"><button class="fold" hidden>${icon('chevron')}<pro-state></pro-state><span class="h"></span><span class="took"></span></button><div class="text"><slot></slot><i class="caret" hidden></i></div><slot name="card"></slot><slot name="reactions"></slot><div class="bad" hidden><pro-state></pro-state><span></span><slot name="action"></slot><button class="back">Take back</button></div><div class="tools"><slot name="tools"></slot></div></div>`;
    this.$('.fold').addEventListener('click', () => { this.open = !this.open; this.emit('fold', { open: this.open, value: this.id }); });
    this.$('.back').addEventListener('click', () => this.emit('take-back', { text: this.words }));
    this._said = ''; this._rest = '';
  }
  connectedCallback() { super.connectedCallback(); const log = this.closest('pro-log'); if (log?._built) log.touch(); }
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._pause); }
  get date() { const d = this.time && new Date(/^\d+$/.test(this.time) ? Number(this.time) : this.time); return d && !Number.isNaN(d.getTime()) ? d : null; }
  get words() { return [...this.childNodes].filter((n) => !n.slot).map((n) => n.textContent).join('').trim(); }
  // Words as they come, added to what is there without drawing the rest again. A
  // screen reader hears them a sentence at a time, at most once a second.
  append(...parts) {
    if (parts.some((p) => typeof p !== 'string')) { super.append(...parts); return; }
    const text = parts.join(''); if (!this._t?.isConnected) { if (!this.words) { this.toggleAttribute('data-told', true); this.textContent = ''; } this._t = document.createTextNode(''); super.append(this._t); }
    this._t.appendData(text); this._rest += text; if (this.parentElement?.open === false) this.parentElement.touch();
    const end = /^[\s\S]*[.!?…:]["'”’)\]]*(?=\s)/.exec(this._rest); if (end) { this._rest = this._rest.slice(end[0].length); this.speak(end[0]); }
  }
  speak(text) {
    this._said += text; if (this._pause || !this._said.trim()) return;
    tell(this._said.replace(/\s+/g, ' ').trim()); this._said = ''; this._pause = setTimeout(() => { this._pause = 0; this.speak(''); }, 1000);
  }
  draw() {
    mirror(this, 'by', 'state');
    const $ = (s) => this.$(s), show = (s, is) => { $(s).hidden = !is; }, stream = this.state === 'streaming', bad = stateName(this.state) === 'failed', d = this.date, first = this._first ?? true, folds = this.foldable;
    // Told in sentences while it comes, it is not told once more by the log around it.
    if (stream) { this.setAttribute('aria-live', 'off'); this.setAttribute('aria-busy', true); } else if (this._stream) { this.speak(this._rest); this._rest = ''; this.removeAttribute('aria-busy'); }
    this._stream = stream; this.toggleAttribute('data-first', first && !folds); show('.day', this._day); $('.day').textContent = this._day ?? '';
    show('.who', first && (this.label || d) && this.by !== 'app' && !folds); $('.name').textContent = this.label; show('.name', this.label); $('.time').textContent = d ? clock(d) : this.time; if (d) $('.time').dataset.proTip = d.toLocaleString();
    show('.caret', stream); const waits = this.state === 'waiting'; show('.bad', (waits || bad) && !folds); show('.back', waits); $('.bad').classList.toggle('waits', waits); $('.bad pro-state').is = waits ? 'waiting' : 'failed'; $('.bad span').textContent = waits ? 'Waits to be read' : 'Not sent';
    show('.fold', folds); show('.text', !folds || this.open); if (folds) { $('.fold').classList.toggle('is', this.open); $('.fold').setAttribute('aria-expanded', this.open); $('.h').textContent = this.heading; $('.fold pro-state').is = { streaming: 'busy', sending: 'waiting', failed: 'failed', sent: 'done' }[this.state] ?? (this.state || 'done'); $('.took').textContent = this.took === null ? '' : lasted(this.took * 1000); }
    this.setAttribute('role', 'article'); this.setAttribute('aria-label', [this.label || { me: 'You', app: '' }[this.by] || '', d ? clock(d) : '', bad ? 'not sent' : waits ? 'waits to be read' : ''].filter(Boolean).join(', ') || 'Entry');
  }
}
ProEntry.define('pro-entry'); ProLog.define('pro-log');
