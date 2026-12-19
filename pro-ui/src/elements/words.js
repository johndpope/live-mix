// What was said, as the edit: every word knows its time, so taking words out
// takes that time out.
import { ProElement, sheet, esc, named, setHtml } from '../core/element.js';
import { drag, MAC } from '../core/gesture.js';
import { rename } from '../core/rename.js';
import { tell } from '../core/text.js';
import { icon } from '../core/icons.js';
import { edgeScroll } from '../core/scroll.js';
import { calm } from '../core/clock.js';
import { beside } from '../core/tree.js';
import { tint } from '../core/tint.js';
import { clamp, minutes } from '../core/value.js';
import { softly } from '../core/press.js';
import { readout } from '../core/readout.js';
import { followMedia } from './scrub.js';

const LONG = 90, MOST = 160; // Words of a paragraph: it ends with a sentence after the first, and in any case at the second.
const SAID = { removed: 'removed', filler: 'filler', proposed: 'proposed to go', doubtful: 'doubtful', corrected: 'corrected', quiet: 'quiet', marked: 'marked' };
const ends = (text) => /[.!?…]["'”’)]*$/.test(text);
// The last of a sorted list that begins at or before `t`.
const lastAt = (list, t, of = (x) => x) => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (of(list[m]) <= t) a = m + 1; else b = m; } return a - 1; };

// A word and who says it, in the markup. The transcript they stand in reads them.
export class ProWord extends ProElement {
  static props = { start: 0, end: 0, speaker: '', state: '', note: '', color: '' };
  draw() { this.closest('pro-words')?.reads(); }
}
export class ProSpeaker extends ProElement {
  static props = { label: '', color: '' };
  draw() { this.closest('pro-words')?.reads(); }
}

export class ProWords extends ProElement {
  static focuses = true;
  static props = { label: 'Transcript', time: null, for: '', follows: false, pause: 1, hideRemoved: false, moves: false, readonly: false, onLane: false, empty: 'No words yet', disabled: false, why: '' };
  static says = 'A transcript that is the edit: what is taken out of it goes out of the picture too.';
  static help = {
    mouse: [['Click a word', 'Goes there'], ['Drag', 'Marks a run of words'], ['⇧ click, ⇧ ← →', 'Makes the run longer'], ['⌥ click', 'Marks the sentence'], ['Delete', 'Takes the words out, or brings them back'], ['Double-click, Enter', 'Corrects a word'], ['Click a speaker, F2', 'Tells the app, to name them'], ['Click what is proposed', 'Takes it out, or leaves it'], ['⌘F', 'Finds']],
    finger: [['Tap a word', 'Goes there'], ['Hold, then drag', 'Marks a run of words'], ['Double-tap', 'Corrects a word'], ['Tap what is proposed', 'Takes it out, or leaves it']],
  };
  static css = sheet(`
    :host { display: block; position: relative; min-width: 0; min-height: 0; font: var(--pro-read-size)/1.6 var(--pro-font); --on: color-mix(in srgb, var(--pro-accent) 32%, var(--pro-panel)); background: var(--pro-panel); }
    .scroll { position: relative; height: 100%; overflow: auto; overflow-anchor: none; padding: 0 var(--pro-space); cursor: text; touch-action: pan-y; } .scroll:focus-visible { outline-offset: -2px; } .page { position: relative; max-width: 68ch; }
    .p { padding: 2u 0; } .p.first { padding-top: 12u; } .who { position: relative; display: flex; align-items: center; gap: 6u; max-width: 100%; font: var(--pro-label-size)/var(--pro-leading) var(--pro-font); text-align: left; } .who::before { content: ""; position: absolute; left: 0; right: 0; bottom: -2u; height: max(100% + 2u, var(--pro-grip)); min-width: var(--pro-grip); } @hover { .who:hover b { text-decoration: underline; } } .who i { flex: none; width: 8u; height: 8u; border-radius: 50%; background: var(--c, var(--pro-muted)); } .who b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .who .number { color: var(--pro-muted); } .text { overflow-wrap: anywhere; }
    .w { position: relative; border-radius: 2px; text-decoration-thickness: 1px; text-underline-offset: 3px; } .w.on { background: var(--on); border-radius: 0; } .w.on.more { padding-right: .32em; margin-right: -.32em; } .now { background: var(--pro-accent-soft); box-shadow: 0 2px var(--pro-accent); }
    .filler { text-decoration: underline dotted 2px var(--pro-muted); } .doubtful { text-decoration: underline wavy 1px var(--pro-warn); } .proposed { text-decoration: line-through dashed 1px var(--pro-danger); } .removed { text-decoration: line-through 1px; color: var(--pro-removed, color-mix(in srgb, var(--pro-text) 64%, var(--pro-panel))); } .quiet { color: color-mix(in srgb, var(--pro-text) 72%, var(--pro-panel)); } .asked { background: color-mix(in srgb, var(--pro-danger) 18%, var(--pro-panel)); }
    .corrected::after { content: ""; position: absolute; z-index: 1; right: -2.500u; top: 1u; width: 3u; height: 3u; border-radius: 50%; background: var(--pro-accent); } .on.more.corrected::after { right: calc(.32em - 2.500u); } .marked { border-bottom: 2px solid var(--c, var(--pro-warn)); } .found { background: color-mix(in srgb, var(--pro-warn) 30%, var(--pro-panel)); } .found.this { background: color-mix(in srgb, var(--pro-warn) 42%, var(--pro-panel)); outline: 1px solid var(--pro-warn); } .w:is(.on, .found, .asked) { color: inherit; }
    .scroll:focus-visible .at, :host([keys]) .at { outline: 1px solid var(--pro-accent); outline-offset: 1px; } .pause { white-space: nowrap; padding: 1px 5u; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--pro-line); color: var(--pro-muted); font: var(--pro-hint-size)/1.4 var(--pro-figures); vertical-align: 1px; cursor: pointer; } .pause.on { background: var(--on); box-shadow: inset 0 0 0 1px var(--pro-edge); } .pause.now { box-shadow: inset 0 0 0 1px var(--pro-accent); }
    .gone { position: relative; display: inline-flex; align-items: center; padding: 1px 0 1px 3u; margin: 0 1u; vertical-align: baseline; border-left: 2px solid var(--pro-danger); color: var(--pro-muted); font: var(--pro-hint-size)/1 var(--pro-figures); cursor: pointer; } .gone::after { content: ""; position: absolute; inset: -6u -4u; } @hover { .gone:hover { color: var(--pro-text); } } :host([moves]:not([readonly])) .w.on { cursor: grab; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } .put { position: absolute; width: 2px; background: var(--pro-accent); pointer-events: none; }
    .bar { position: absolute; z-index: 2; display: flex; flex-wrap: wrap; gap: 3u; width: max-content; max-width: 100%; } .ask { display: flex; border-radius: var(--pro-radius); box-shadow: 0 0 0 1px var(--pro-edge); } .ask button { height: max(var(--pro-row), var(--pro-grip)); padding: 0 8u; background: var(--pro-raised); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); } .ask button:first-child { border-radius: var(--pro-radius) 0 0 var(--pro-radius); background: var(--pro-accent); color: var(--pro-on-accent); } .ask button:last-child { border-radius: 0 var(--pro-radius) var(--pro-radius) 0; } .back { position: absolute; z-index: 3; left: 50%; bottom: var(--pro-space); translate: -50% 0; display: flex; align-items: center; gap: var(--pro-gap); height: var(--pro-row); padding: 0 var(--pro-space); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); background: var(--pro-raised); border-radius: var(--pro-radius); box-shadow: 0 0 0 1px var(--pro-edge); }
    .none { padding: var(--pro-space) 0; color: var(--pro-muted); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); } :host([disabled]) .page { opacity: .5; }
    :host([on-lane]) { position: absolute; inset: 0; background: none; font: var(--pro-label-size)/var(--pro-leading) var(--pro-font); pointer-events: none; } :host([on-lane]) .scroll { display: none; } .strip span { position: absolute; top: 50%; translate: 0 -50%; padding: 0 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: auto; cursor: pointer; } .strip .phrase { border-left: 1px solid var(--pro-edge); }
  `);
  // The clock moves it, so only the word that is said gets another look.
  get time() { return this._p.time; }
  set time(v) { v = v === null || v === '' ? null : Number(v); if (Number.isNaN(v)) return; this._p.time = v; if (this._built) this.goesTo(); }
  // [{ id, text, start, end, speaker, state, note, color }], in the order they are said.
  set words(v) { this._words = v; this.stale = true; this.touch(); } get words() { return this._words ?? this.read_ ?? []; }
  // [{ name, color }], and the stretches of time that are out: [{ start, end }].
  set speakers(v) { this._speakers = v; this.stale = true; this.touch(); } get speakers() { return this._speakers ?? this.who_ ?? []; }
  set cuts(v) { this._cuts = v; this.stale = true; this.touch(); } get cuts() { return this._cuts ?? []; }
  // Words in the markup came, went or changed.
  reads() { if (this.asked) return; this.asked = true; queueMicrotask(() => { this.asked = false; this.gather(); this.stale = true; this.touch(); }); }
  gather() {
    this.who_ = [...this.querySelectorAll('pro-speaker')].map((s) => ({ label: s.label, color: s.color }));
    let who = '';
    this.read_ = [...this.querySelectorAll('pro-speaker, pro-word')].flatMap((el, i) => { if (el.localName === 'pro-speaker') { who = el.label; return []; } return [{ id: el.id || i, el, text: el.textContent.trim(), start: el.start, end: el.end, speaker: el.speaker || who, state: el.state, note: el.note, color: el.color }]; });
  }

  // Words and the pauses between them, and the paragraphs they stand in ------
  lays() {
    this.stale = false;
    const keep = this.run_ && { a: this.items[this.run_.a]?.key, b: this.items[this.run_.b]?.key }, words = this.words, items = this.items = [], cuts = this.cuts;
    const out = (s, e) => cuts.some((c) => c.start <= s + 1e-6 && c.end >= e - 1e-6);
    words.forEach((w, i) => {
      const p = words[i - 1], states = new Set((w.state ?? '').split(/\s+/).filter(Boolean)); if (out(w.start, w.end)) states.add('removed');
      if (p && this.pause > 0 && w.start - p.end > this.pause) items.push({ key: `pause ${p.id ?? i - 1}`, pause: true, start: p.end, end: w.start, text: `${(w.start - p.end).toFixed(1)} s`, states: new Set(out(p.end, w.start) ? ['removed'] : []), after: p, speaker: p.speaker });
      items.push({ key: w.id ?? i, word: w, start: w.start, end: w.end, text: w.text, states, speaker: w.speaker ?? '' });
    });
    this.paras = []; let p = null;
    items.forEach((it, i) => {
      const first = !p || it.speaker !== p.speaker, n = p ? i - p.a : 0;
      if (first || n >= MOST || (n >= LONG && ends(items[i - 1].text))) { p = { a: i, b: i, speaker: it.speaker, first, long: 0 }; this.paras.push(p); }
      p.b = i + 1; p.long += it.text.length + 1;
    });
    this.phrases = null; this.high = new Map(); this.opened ??= new Set();
    this.run_ = null;
    if (keep) { const at = new Map(items.map((it, i) => [it.key, i])), a = at.get(keep.a), b = at.get(keep.b); if (a !== undefined && b !== undefined) this.run_ = { a, b }; }
    if (this.sought) this.find(this.sought, true);
  }
  // The run, from its first item to its last one.
  get run() { const r = this.run_; if (!r || r.none) return null; const a = Math.min(r.a, r.b), b = Math.max(r.a, r.b), its = this.items.slice(a, b + 1); return { from: a, to: b, words: its.map((it) => it.word ?? { pause: true, start: it.start, end: it.end, after: it.after.id }), start: its[0].start, end: its.at(-1).end }; }
  get value() { const r = this.run; return r && { start: r.start, end: r.end }; }
  select(a, b = a) { this.run_ = this.items.length ? { a: clamp(a, 0, this.items.length - 1), b: clamp(b, 0, this.items.length - 1) } : null; this.shows(); this.toldRun(); }
  clear() { if (this.run_) { this.run_ = { a: this.run_.b, b: this.run_.b, none: true }; this.shows(); this.toldRun(); } }
  // The run is the range of what it stands for, and the other way round.
  toldRun() {
    const r = this.run, tl = this.other, key = r && r.from !== r.to ? `${r.start} ${r.end}` : ''; if (key === this.ranged) return; this.ranged = key;
    const v = key ? { start: r.start, end: r.end } : { start: null, end: null };
    if (tl) { this.mine = true; if ('rangeStart' in tl) { tl.rangeStart = v.start; tl.rangeEnd = v.end; } else if ('range' in tl) tl.range = key ? v : null; this.mine = false; }
    this.emit('range', v);
  }

  build() {
    this.shadowRoot.innerHTML = `<div class="scroll" role="document" tabindex="0"><div class="page"><div class="above"></div><div class="some"></div><div class="below"></div><div class="none" hidden></div><div class="put" hidden></div><div class="bar" hidden><div class="ask" role="group" hidden><button>Take out</button><button>Leave</button></div><slot name="range"></slot></div></div></div><button class="back" hidden>${icon('down')}<span>Back to now</span></button><div class="strip"></div>`;
    const scroll = this.$('.scroll'), bar = this.$('.bar');
    this.shown = new Map();
    this.media = followMedia(this, (m) => m && (this.time = m.currentTime));
    scroll.addEventListener('scroll', () => { this.fills(); });
    // The person's own scrolling, and not ours, stops it from going along.
    for (const t of ['wheel', 'touchmove']) scroll.addEventListener(t, () => this.loosens(), { passive: true });
    scroll.addEventListener('pointerdown', (e) => { if (e.target === scroll && e.offsetX > scroll.clientWidth) this.loosens(); });
    this.$('.back').addEventListener('click', () => { this.loose = false; scroll.focus(softly); this.$('.back').hidden = true; this.emit('follow', { on: true }); this.keepsUp(true); });
    for (const t of ['pointerdown', 'click', 'dblclick', 'keydown']) bar.addEventListener(t, (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    this.hands(scroll);
    // One proposal, answered by itself. The hand is then on the words again, where it was.
    bar.firstChild.addEventListener('click', (e) => { const b = e.target.closest('button'), a = this.asked_; if (!b || !a) return; scroll.focus(softly); this.emit(b === bar.firstChild.firstChild ? 'accept' : 'leave', a.told); });
    scroll.addEventListener('click', (e) => { const who = e.target.closest('.who'); if (who && !this.refuses()) { scroll.focus(softly); this.speaks(Number(who.dataset.who)); } });
    // The timeline takes a pointer that is down on its lanes, so that no click of it comes here.
    this.$('.strip').addEventListener('pointerdown', (e) => {
      const { i } = e.target.dataset; if (!i || e.button) return;
      const once = new AbortController(), how = { signal: once.signal, capture: true };
      window.addEventListener('pointerup', (u) => { once.abort(); if (u.pointerId === e.pointerId && Math.hypot(u.clientX - e.clientX, u.clientY - e.clientY) < 5) this.seeks(Number(i)); }, how); window.addEventListener('pointercancel', () => once.abort(), how);
    });
    scroll.addEventListener('keydown', (e) => this.byKey(e));
    for (const t of ['copy', 'cut']) this.addEventListener(t, (e) => { const r = this.run; if (!r) return; e.preventDefault(); e.clipboardData.setData('text/plain', r.words.filter((w) => !w.pause).map((w) => w.text).join(' ')); if (t === 'cut') this.removes(); });
    // A field that searches it: what is typed there is found here. It writes a count of its own before
    // it tells `search`, and takes Enter and the arrow for a list, so those are heard before it does.
    const field = (e) => e.composedPath().find((n) => n.localName === 'pro-search' && n.getAttribute('for') === this.id && this.id);
    this.hear(document, 'search', (e) => { const f = field(e); if (f) this.counts(f, this.find(e.detail?.words ?? f.value ?? '')); });
    this.hear(document, 'keydown', (e) => { const f = field(e); if (!f || e.isComposing || !/^(Enter|ArrowDown)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Enter') this.counts(f, this.next(e.shiftKey ? -1 : 1)); else this.focus(); }, true);
    this.hear(document, 'zoom', (e) => this.onLane && e.composedPath()[0].contains?.(this) && this.strips());
    this.hear(document, 'scroll', () => this.onLane && this.strips(), { capture: true, passive: true });
    this.sizes = new ResizeObserver(() => { const w = this.clientWidth; if (w !== this.wide) { this.wide = w; this.high?.clear(); } this.touch(); }); this.sizes.observe(this);
    this.changes = new MutationObserver(() => !this._words && this.reads());
    this.gather();
  }
  connectedCallback() { super.connectedCallback(); this.changes.observe(this, { childList: true, subtree: true, characterData: true }); this.draw(); }
  disconnectedCallback() { super.disconnectedCallback(); this.media.stop(); this.changes.disconnect(); this.listens(null); readout.hide(); }
  counts(field, n) { if ('count' in field) field.count = n.count ? `${n.at + 1} of ${n.count}` : this.sought ? 'None' : ''; }
  // What `for` names: a player, or something with a time and a range of its own.
  listens(el) {
    if (el === (this.other ?? null)) return;
    for (const [type, fn] of this.ears ?? []) this.other.removeEventListener(type, fn);
    this.other = el; this.ears = null; if (!el) return;
    this.ears = [['range', (e) => { if (this.mine || !this.items.length) return; const { start, end } = e.detail; this.ranged = start === null || end === null ? '' : `${start} ${end}`; this.selectTime(start, end); }], ['seek', (e) => { this.time = e.detail.time; }]];
    for (const [type, fn] of this.ears) el.addEventListener(type, fn);
  }
  // The words that are said between two times.
  selectTime(start, end) {
    if (start === null || end === null) { this.run_ = null; this.shows(); return; }
    const a = this.items.findIndex((it) => it.end > start + 1e-3), b = lastAt(this.items, end - 1e-3, (it) => it.start); this.run_ = a < 0 || b < a ? null : { a, b }; if (this.run_) this.ranged = `${this.items[a].start} ${this.items[b].end}`; this.shows();
  }

  // Only the paragraphs near the view are in the page -----------------------
  // As high as it was measured, or as its letters make it likely.
  height(i) { const p = this.paras[i]; return this.high.get(i) ?? Math.ceil(p.long / this.letters) * this.line + (p.first ? this.head : 0) + 4; }
  measures() {
    const page = this.$('.page'), s = getComputedStyle(page), size = parseFloat(s.fontSize);
    this.line = size * 1.6; this.head = size * 2.2; this.letters = Math.max(8, page.clientWidth / (size * 0.5)); this.tall = this.$('.scroll').clientHeight;
  }
  fills() {
    if (this.onLane || !this.items) return;
    const scroll = this.$('.scroll'), top = scroll.scrollTop, some = this.$('.some'), room = this.tall || scroll.clientHeight; let y = 0, a = -1, b = 0, above = 0, all = 0, first = -1;
    for (let i = 0; i < this.paras.length; i += 1) {
      const h = this.height(i);
      if (y + h > top - room / 2 && y < top + room * 1.5) { if (a < 0) { a = i; above = y; } b = i + 1; }
      if (first < 0 && y + h > top) first = i; y += h;
    }
    all = y; if (a < 0) { a = 0; b = Math.min(1, this.paras.length); above = 0; }
    for (const [i, el] of this.shown) if (i < a || i >= b) { el.remove(); this.shown.delete(i); }
    let next = some.firstChild;
    for (let i = a; i < b; i += 1) {
      let el = this.shown.get(i);
      if (!el) { el = document.createElement('div'); el.className = this.paras[i].first ? 'p first' : 'p'; this.shown.set(i, el); some.insertBefore(el, next); }
      const html = this.html(i); if (el.html !== html) { el.html = html; setHtml(el, html); this.high.delete(i); }
      next = el.nextSibling;
    }
    // What was guessed above the view is put right without moving what is read.
    let off = 0; for (let i = a; i < b; i += 1) { const was = this.height(i), h = this.high.get(i) ?? this.shown.get(i).offsetHeight; this.high.set(i, h); if (i < first) off += h - was; all += h - was; }
    this.$('.above').style.height = `${above}px`; let sum = 0; for (let i = a; i < b; i += 1) sum += this.high.get(i); this.$('.below').style.height = `${Math.max(0, all - above - sum)}px`;
    if (off) scroll.scrollTop = top + off;
    this.marks();
  }
  html(i) {
    const p = this.paras[i], who = p.first && this.speakers.find((s) => s.label === p.speaker), out = []; let was = '';
    for (let k = p.a; k < p.b; k += 1) {
      const it = this.items[k], says = [...it.states].map((s) => SAID[s]).filter(Boolean).join(', ');
      if (this.hid(k)) { const a = k; while (k + 1 < p.b && this.hid(k + 1)) k += 1; const n = k - a + 1; out.push(`<span class="gone" data-gone="${a}" role="button" title="${n} removed">${n}<i class="sr"> removed, show</i></span>`); was = 'removed'; continue; }
      const mark = it.word?.note || it.word?.color, cls = ['w', it.pause && 'pause', ...it.states].filter(Boolean).map(esc).join(' ');
      out.push(`<span class="${cls}" data-i="${k}"${it.word?.note ? ` title="${esc(it.word.note)}"` : ''}${mark && it.word.color ? ` data-css="--c:${esc(tint(it.word.color))}"` : ''}>${says && says !== was ? `<i class="sr">${says}: </i>` : ''}${esc(it.text)}</span>`); was = says;
    }
    const head = p.first && p.speaker ? `<button class="who" tabindex="-1" data-who="${p.a}"${who?.color ? ` data-css="--c:${esc(tint(who.color))}"` : ''}><i></i><b title="${esc(p.speaker)}">${esc(p.speaker)}</b><span class="number">${minutes(this.items[p.a].start)}</span></button>` : '';
    return `${head}<div class="text" role="paragraph">${out.join(' ')}</div>`;
  }
  hid(i) { const it = this.items[i]; return this.hideRemoved && it.states.has('removed') && !this.opened.has(it.key); }
  span(i) { return this.$(`.w[data-i="${i}"]`); }
  paraOf(i) { return lastAt(this.paras, i, (p) => p.a); }
  // Brings an item in view: into it when it is out, or into the middle third.
  brings(i, middle, smooth) {
    if (!this.paras.length) return;
    const scroll = this.$('.scroll'), n = this.paraOf(i);
    if (!this.shown.has(n)) { let y = 0; for (let k = 0; k < n; k += 1) y += this.height(k); scroll.scrollTop = y - this.tall / 3; this.fills(); smooth = false; }
    const el = this.span(i) ?? this.shown.get(n), r = el.getBoundingClientRect(), s = scroll.getBoundingClientRect(), y = r.top - s.top, third = this.tall / 3;
    const to = middle ? (y < third || r.bottom - s.top > third * 2 ? y - third : 0) : y < 8 ? y - 8 : r.bottom > s.bottom - 8 ? r.bottom - s.bottom + 8 : 0;
    if (Math.abs(to) > 1) { scroll.scrollBy({ top: to, behavior: smooth && !calm() ? 'smooth' : 'instant' }); if (!smooth) this.fills(); }
  }

  // What changes often is only a class on what is there --------------------
  marks() {
    const r = this.run, caret = this.run_?.b, found = this.hits, ask = this.asked_ = this.asks();
    for (const el of this.shadowRoot.querySelectorAll('.w')) {
      const i = Number(el.dataset.i), on = Boolean(r && r.from !== r.to && i >= r.from && i <= r.to);
      el.classList.toggle('on', on); el.classList.toggle('more', on && i < r.to); el.classList.toggle('at', i === caret); el.classList.toggle('asked', Boolean(ask && i >= ask.from && i <= ask.to));
      if (found || this.wasFound) { const k = found ? lastAt(found, i, (f) => f[0]) : -1, is = k >= 0 && i <= found[k][1]; el.classList.toggle('found', is); el.classList.toggle('this', is && k === this.foundAt); }
    }
    this.wasFound = Boolean(found); this.said = null; this.goesTo(true); this.bars();
  }
  shows() { if (this._built && this.items) { this.marks(); } }
  goesTo(still) {
    const t = this.time, items = this.items; if (!items) return;
    const i = t === null ? -1 : lastAt(items, t, (it) => it.start), k = i >= 0 && t < items[i].end ? i : -1;
    if (k !== this.said) { this.$('.now')?.classList.remove('now'); this.said = k; if (k >= 0) this.span(k)?.classList.add('now'); }
    if (i >= 0) this.near = i;
    if (!still) this.keepsUp();
  }
  keepsUp(now) { if (this.follows && !this.loose && this.near !== undefined && (now || this.near !== this.kept) && !this.held) { this.kept = this.near; this.brings(this.near, true, true); } }
  loosens() { if (!this.follows || this.loose) return; this.loose = true; this.$('.back').hidden = false; this.emit('follow', { on: false }); }
  // What is proposed where the caret stands: the words beside it with the same note are one proposal.
  asks() {
    const r = this.run, i = r?.from, its = this.items, is = (k) => its[k]?.word && its[k].states.has('proposed') && !its[k].states.has('removed') && (its[k].word.note ?? '') === (its[i].word.note ?? '');
    if (this.hushed !== its?.[i]?.key) this.hushed = undefined; // It was sent away, and the caret has left it since.
    if (this.readonly || !r || r.to !== i || !its[i].word || !is(i) || this.hushed !== undefined) return null;
    let from = i, to = i; while (is(from - 1)) from -= 1; while (is(to + 1)) to += 1;
    return { from, to, told: { words: its.slice(from, to + 1).map((it) => it.word), start: its[from].start, end: its[to].end } };
  }
  // The buttons for that, or the app's own, at the end of the run, inside the view.
  bars() {
    const bar = this.$('.bar'), ask = this.asked_, run = this.run, slot = this.$('slot[name=range]'), any = slot.assignedElements().length > 0, r = ask ?? (any && run && run.from !== run.to ? run : null), el = r && !this.held ? this.span(r.to) : null;
    slot.hidden = Boolean(ask); bar.firstChild.hidden = !ask; if (ask) bar.firstChild.setAttribute('aria-label', `Proposed to go: ${ask.told.words.map((w) => w.text).join(' ')}`);
    bar.hidden = !el; if (!el) return;
    const page = this.$('.page').getBoundingClientRect(), v = this.$('.scroll').getBoundingClientRect(), end = [...el.getClientRects()].at(-1), first = this.span(r.from)?.getBoundingClientRect(), h = bar.offsetHeight + 6;
    // Under the run, else above it, else at the foot of a run that is longer than the view.
    const y = end.bottom > v.top && end.bottom + h < v.bottom ? end.bottom + 6 : first && first.top - h > v.top && first.top < v.bottom ? first.top - h : end.bottom > v.bottom && (!first || first.top < v.bottom - h) ? v.bottom - h : null;
    bar.hidden = y === null; bar.style.left = `${clamp(end.right - page.left - bar.offsetWidth, 0, Math.max(0, page.width - bar.offsetWidth))}px`; bar.style.top = `${y - page.top}px`;
  }

  // Hands ------------------------------------------------------------------
  // The item under a point, or the nearest one on its line.
  itemAt(x, y) {
    const hit = this.shadowRoot.elementFromPoint(x, y)?.closest?.('.w'); if (hit) return Number(hit.dataset.i);
    let best = null;
    for (const [, p] of this.shown) { const r = p.getBoundingClientRect(); if (y < r.top - 40 || y > r.bottom + 40) continue; for (const el of p.querySelectorAll('.w')) for (const q of el.getClientRects()) { const far = Math.max(q.top - y, y - q.bottom, 0) * 1000 + Math.max(q.left - x, x - q.right, 0); if (!best || far < best.far) best = { far, i: Number(el.dataset.i) }; } }
    return best?.i ?? -1;
  }
  hands(scroll) {
    let act = null, edge = null;
    drag(scroll, {
      swipe: 'y',
      start: (g) => {
        if (this.refuses() || !this.items?.length || g.path[0].closest?.('.who, .bar')) return false;
        if (g.path[0] === scroll && g.x0 > scroll.getBoundingClientRect().left + scroll.clientWidth) return false; // Its scroll bar.
        const gone = g.path.find((n) => n.dataset?.gone); if (gone) { act = { gone: Number(gone.dataset.gone) }; return undefined; }
        const i = this.itemAt(g.x0, g.y0), r = this.run; if (i < 0) return false;
        act = { i, was: this.run_, moves: this.moves && !this.readonly && r && r.from !== r.to && i >= r.from && i <= r.to && !g.event.shiftKey ? r : null };
        this.toggleAttribute('keys', false);
        if (act.moves) return undefined;
        if (g.event.shiftKey && this.run_) this.run_ = { a: this.run_.a, b: i }; else if (g.event.altKey) this.run_ = this.sentence(i); else this.run_ = { a: i, b: i };
        act.single = !g.event.shiftKey && !g.event.altKey; this.marks(); return undefined;
      },
      move: (g) => {
        if (act.gone !== undefined) return;
        if (!this.held) { this.take(); this.bars(); edge = edgeScroll(scroll, { axis: 'y', moved: () => act?.to?.() }); }
        act.to = () => { const i = this.itemAt(g.x, clamp(g.y, scroll.getBoundingClientRect().top + 2, scroll.getBoundingClientRect().bottom - 2)); if (i < 0) return; if (act.moves) this.puts(act, i, g); else if (this.run_.b !== i) { this.run_ = { a: this.run_.a, b: i }; this.marks(); this.emit('input', { value: this.value }); } };
        act.to(); edge.move(g.x, g.y);
      },
      click: (g) => {
        if (act.gone !== undefined) { this.opens(act.gone); return; }
        if (act.moves) { this.run_ = { a: act.i, b: act.i }; act.single = true; }
        this.shows(); this.toldRun(); if (act.single) this.seeks(act.i); if (g.touch) this.bars();
      },
      double: () => act.gone === undefined && this.writes(act.i), option: () => false, // It takes the sentence.
      end: () => { edge?.stop(); this.$('.put').hidden = true; readout.hide(); this.leave(); if (act.gone !== undefined) return; if (act.moves && act.before !== undefined) this.emit('place', { words: act.moves.words, start: act.moves.start, end: act.moves.end, before: this.items[act.before]?.word ?? null }); this.shows(); this.toldRun(); },
      cancel: () => { edge?.stop(); this.$('.put').hidden = true; readout.hide(); this.leave(); if (act.gone === undefined) this.run_ = act.was ?? null; this.shows(); },
    });
  }
  // Where the run would stand: before the word that is pointed at, or after it.
  puts(act, i, g) {
    const el = this.span(i); if (!el) return;
    const q = [...el.getClientRects()].find((r) => g.y >= r.top - 4 && g.y <= r.bottom + 4) ?? el.getBoundingClientRect(), after = g.x > q.left + q.width / 2, page = this.$('.page').getBoundingClientRect(), line = this.$('.put'), at = after ? i + 1 : i, stays = at >= act.moves.from && at <= act.moves.to + 1;
    act.before = stays ? undefined : at; line.hidden = stays; readout.at(g, stays ? 'Stays here' : `${act.moves.words.length} words`);
    Object.assign(line.style, { left: `${(after ? q.right : q.left) - page.left + (after ? 1 : -3)}px`, top: `${q.top - page.top}px`, height: `${q.height}px` });
  }
  opens(a) { for (let k = a; this.items[k]?.states.has('removed'); k += 1) this.opened.add(this.items[k].key); this.fills(); }
  // A speaker is pressed: it goes to where they begin, and the app may ask for a name.
  speaks(i) { const n = this.paraOf(i); let b = n; while (this.paras[b + 1] && !this.paras[b + 1].first) b += 1; const a = this.paras[n].a, end = this.items[this.paras[b].b - 1].end; this.run_ = { a, b: a }; this.shows(); this.toldRun(); this.seeks(a); this.emit('speaker', { speaker: this.paras[n].speaker, start: this.items[a].start, end }); }
  seeks(i) { const t = this.items[i].start; this.media.seek(t); this._p.time = t; this.goesTo(true); this.emit('seek', { time: t }); }
  sentence(i) { let a = i, b = i; const it = this.items; while (a > 0 && !ends(it[a - 1].text) && it[a - 1].speaker === it[i].speaker) a -= 1; while (b < it.length - 1 && !ends(it[b].text) && it[b + 1].speaker === it[i].speaker) b += 1; return { a, b }; }

  // What is done to them ---------------------------------------------------
  removes() {
    const r = this.run ?? (this.run_ && this.items[this.run_.b] && { words: [this.items[this.run_.b].word].filter(Boolean), from: this.run_.b, to: this.run_.b, start: this.items[this.run_.b].start, end: this.items[this.run_.b].end }); if (!r || this.readonly || !r.words.length) return;
    const all = this.items.slice(r.from, r.to + 1).every((it) => it.states.has('removed'));
    this.emit(all ? 'bring-back' : 'remove', { words: r.words, start: r.start, end: r.end });
  }
  // A word written over where it stands. Its time stays.
  writes(i) {
    const it = this.items[i], el = this.span(i); if (this.readonly || !it?.word || !el) return;
    const room = () => { el.style.marginRight = ''; };
    const f = rename({ focus: () => { room(); this.focus(softly); } }, el, { value: it.text, max: 200, keep: (to) => { const from = { word: it.word.id ?? i, text: it.word.text }; this.puts_(from.word, to); this.emit('change', { from, to: { word: from.word, text: to }, prop: 'text', word: it.word }); } });
    if (!f) return;
    // The letters stay where they stood, and the words after it make room, as far as the line has some.
    const fits = () => {
      room(); const w = el.getBoundingClientRect(), page = this.$('.page').getBoundingClientRect(), v = this.$('.scroll').getBoundingClientRect(); f.style.width = '0';
      const need = Math.min(v.width - 8, Math.max(w.width + 4, f.scrollWidth + 8)), past = w.left - 4 + need - (v.left + this.$('.scroll').clientWidth - 4);
      Object.assign(f.style, { width: `${need}px`, left: `${-4 - Math.max(0, past)}px` }); f.scrollLeft = 0; el.style.marginRight = `${clamp(page.right - w.right - 1, 0, Math.max(0, need - w.width - 4))}px`;
    };
    Object.assign(f.style, { right: 'auto', fontSize: 'max(1em, var(--pro-type-size))' }); f.setAttribute('aria-label', `Correct ${it.text}`); f.addEventListener('input', fits); f.addEventListener('blur', room); fits();
  }
  puts_(id, text) { const i = this.words.findIndex((w, k) => (w.id ?? k) === id), w = this.words[i]; if (!w) return; w.text = text; if (w.el) w.el.textContent = text; this.stale = true; this.draw(); }
  restore(v) { if (!v) return; this.puts_(v.word, v.text); this.emit('input', { value: v }); }

  // Finds words that follow each other, whatever their capitals and signs.
  find(text, still) {
    this.sought = text = text.trim(); const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s'’]/gu, '');
    if (!text || !this.items) { this.hits = null; this.foundAt = -1; if (!still) this.shows(); return { count: 0, at: -1 }; }
    const at = []; let all = ''; this.items.forEach((it, i) => { if (it.pause) return; at.push([all.length, i]); all += `${plain(it.text)} `; });
    const want = plain(text).trim(); this.hits = []; for (let k = want ? all.indexOf(want) : -1; k >= 0; k = all.indexOf(want, k + want.length)) this.hits.push([at[lastAt(at, k, (x) => x[0])][1], at[lastAt(at, k + want.length - 1, (x) => x[0])][1]]);
    if (still) { this.foundAt = Math.min(this.foundAt, this.hits.length - 1); return null; }
    const from = this.run?.from ?? this.run_?.b ?? 0; this.foundAt = this.hits.length ? Math.max(0, this.hits.findIndex((h) => h[0] >= from)) : -1; return this.next(0);
  }
  next(by = 1) { const n = this.hits?.length ?? 0; if (n) { this.foundAt = (this.foundAt + by + n) % n; const [a, b] = this.hits[this.foundAt]; this.run_ = { a, b }; this.loosens(); this.brings(a, true); this.toldRun(); } this.shows(); return { count: n, at: this.foundAt }; }

  byKey(e) {
    if (this.disabled || !this.items?.length || e.isComposing) return;
    const mod = MAC ? e.metaKey : e.ctrlKey, now = this.run_?.b ?? Math.max(0, this.near ?? 0), last = this.items.length - 1, on = !this.run_;
    if (mod && e.key.toLowerCase() === 'f') { const f = this.id && this.getRootNode().querySelector(`pro-search[for="${CSS.escape(this.id)}"]`); if (!f) return; f.focus(); } else if (mod && e.key.toLowerCase() === 'a') this.select(0, last);
    else if (e.key === 'F2') { let n = this.paraOf(now); while (n > 0 && !this.paras[n].first) n -= 1; if (this.paras[n].speaker) this.speaks(this.paras[n].a); }
    else if (e.key === 'Escape' && this.asked_) { this.hushed = this.items[this.run_.b].key; this.$('.scroll').focus(softly); this.shows(); } else if (e.key === 'Escape') { const r = this.run; if (!r || r.from === r.to) return; this.clear(); } else if (/^(Delete|Backspace)$/.test(e.key) && !mod) this.removes();
    else if (e.key === 'Enter' && !mod) this.writes(now);
    else {
      const way = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key], line = /Up|Down/.test(e.key);
      let to = { Home: 0, End: last }[e.key] ?? (e.key === 'PageDown' ? this.lines(now, 10) : e.key === 'PageUp' ? this.lines(now, -10) : undefined);
      if (way && (mod || !e.altKey)) to = on && !mod ? now : mod && !line ? this.bySentence(now, way) : mod ? (way < 0 ? 0 : last) : line ? this.lines(now, way) : now + way;
      if (to === undefined || (e.altKey && !mod)) return;
      to = clamp(to, 0, last); while (this.hid(to) && this.items[to + (way || 1)]) to += way || 1; this.toggleAttribute('keys', true); this.run_ = { a: e.shiftKey && this.run_ ? this.run_.a : to, b: to }; this.loosens(); this.brings(to); this.shows(); this.toldRun();
      const it = this.items[to], says = [...[...it.states].map((s) => SAID[s]), it.word?.note].filter(Boolean); if (this.asked_) says.push('Tab to take it out or leave it'); tell([it.pause ? `Pause, ${it.text}` : it.text, ...says].join(', '));
      if (!e.shiftKey) this.seeks(to);
    }
    e.preventDefault(); e.stopPropagation();
  }
  bySentence(i, way) { const it = this.items, start = (k) => { while (k > 0 && !ends(it[k - 1].text)) k -= 1; return k; }; if (way < 0) { const s = start(i); return s < i ? s : start(Math.max(0, i - 1)); } let k = i; while (k < it.length - 1 && !ends(it[k].text)) k += 1; return Math.min(it.length - 1, k + 1); }
  // The word above or below: on another line, the nearest to where this one stands.
  lines(i, by) {
    const page = this.$('.page'), box = (k) => { const r = (this.span(k) ?? (this.shown.has(this.paraOf(k)) ? null : (this.brings(k), this.span(k))))?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 - page.getBoundingClientRect().top }; };
    this.brings(i); const from = box(i), way = Math.sign(by); if (!from) return i;
    let left = Math.abs(by), y = from.y, best = i, far = -1;
    for (let k = i + way; k >= 0 && k < this.items.length; k += way) {
      const r = box(k); if (!r) continue;
      if (Math.abs(r.y - y) > this.line / 2) { if (!left) break; left -= 1; y = r.y; far = Infinity; }
      if (Math.abs(r.x - from.x) < far) { far = Math.abs(r.x - from.x); best = k; }
    }
    return best;
  }

  // In a lane: each word at its time. Where they have no room, what is said between
  // two rests is one line of text, cut where it ends -----------------------
  strips() {
    const strip = this.$('.strip'), tl = this.closest('pro-timeline'), all = this.items; if (!this.onLane || !tl || !all) return;
    if (!this.phrases) { this.phrases = []; let p = null; all.forEach((it, i) => { if (it.pause) { p = null; return; } if (!p || it.speaker !== all[p.a].speaker || it.start - all[i - 1].end > 0.5 || ends(all[i - 1].text)) this.phrases.push(p = { a: i }); p.b = i; }); }
    const pps = tl.zoom, r = this.getBoundingClientRect(), from = (-r.left - 200) / pps, to = (innerWidth - r.left + 200) / pps, ctx = this.ruler ??= document.createElement('canvas').getContext('2d'), out = [];
    ctx.font = getComputedStyle(this).font;
    // Over each there is a card with the whole of it, when it is said and what is noted of it.
    const put = (i, text, wide, cls, last = i) => { const it = all[i], more = esc([`${minutes(it.start, 1)} to ${minutes(all[last].end, 1)}`, last === i && [...it.states].map((s) => SAID[s]).filter(Boolean).join(', '), last === i && it.word.note].filter(Boolean).join('. ').replaceAll('|', '/')); out.push(`<span class="${cls}" data-i="${i}" data-pro-tip="${esc(text).replaceAll('|', '/')}|${more}" data-pro-info="${more}" data-css="left:${(all[i].start * pps).toFixed(1)}px;max-width:${wide.toFixed(1)}px">${esc(text)}</span>`); };
    for (let k = Math.max(0, lastAt(this.phrases, from, (p) => all[p.a].start)); k < this.phrases.length && all[this.phrases[k].a].start < to; k += 1) {
      const { a, b } = this.phrases[k], said = all.slice(a, b + 1), room = (n) => ((said[n + 1]?.start ?? all[b].end) - said[n].start) * pps;
      if (said.every((it, n) => (it.wide ??= ctx.measureText(it.text).width + 6) <= room(n) || n === b - a)) said.forEach((it, n) => put(a + n, it.text, Math.max(room(n), it.wide + 1), [...it.states].map(esc).join(' ')));
      else if ((all[b].end - all[a].start) * pps > 24) put(a, said.filter((it) => !it.states.has('removed')).map((it) => it.text).join(' '), (all[b].end - all[a].start) * pps, 'phrase', b);
    }
    const html = out.join(''); if (strip.html !== html) { strip.html = html; setHtml(strip, html); }
  }
  draw() {
    const el = beside(this), plays = el && 'currentTime' in el; this.media.find(plays ? el : null); this.listens(plays ? null : el);
    if (!this.hideRemoved) this.opened?.clear();
    if (this.stale || !this.items) { for (const [, p] of this.shown) p.remove(); this.shown.clear(); this.lays(); }
    const scroll = this.$('.scroll'), none = this.$('.none'); none.hidden = this.items.length > 0; none.textContent = this.empty; scroll.setAttribute('aria-label', named(this)); this.standing(scroll);
    if (!this.follows) this.loose = false; this.$('.back').hidden = !this.loose;
    if (this.onLane) this.strips(); else { this.measures(); this.fills(); this.keepsUp(); }
  }
}
ProWord.define('pro-word'); ProSpeaker.define('pro-speaker');
ProWords.define('pro-words');
