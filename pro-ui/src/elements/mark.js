// A place in time with a name: a chapter, a cue, a comment. On the ruler or on a
// lane of its own. It is pressed, moved, named and taken off as a clip is.
import { ProElement, sheet, inState } from '../core/element.js';
import { icon } from '../core/icons.js';
import { inkFor, tint } from '../core/tint.js';
import { wide } from './clip.js';
import { menuCss, menuOf } from './timeline-menu.js';
import { saysChosen, timeAt } from './timeline-time.js';

const LEAST = 14; // In less room than this a mark goes under the one before.
const NAME = 20; // A name that is cut to less than this is no name.
const signs = { sent: 'send', done: 'check', proposed: 'agent' }, makers = { agent: 'agent', outside: 'link' };
const made = { person: 'by a person', agent: 'by an agent', outside: 'from outside' };

export class ProMark extends ProElement {
  static says = 'A place in time with a name.';
  static help = { mouse: [['Click', 'Goes there'], ['Drag', 'Moves it'], ['Double-click', 'Names it'], ['Delete', 'Takes it off']], finger: [['Tap', 'Goes there'], ['Hold, then drag', 'Moves it'], ['Hold', 'Its menu']] };
  static props = { time: 0, label: '', end: null, color: '', number: '', icon: '', state: '', text: '', look: 'flag', by: '', changedBy: '', line: false, selected: false, locked: false };
  static css = [...menuCss, sheet(`
    :host { --m: var(--pro-warn); --on: var(--pro-on-warn); position: absolute; z-index: 1; top: 3px; left: calc(var(--at) / var(--span, 60) * 100%); height: 14u; font-size: var(--pro-hint-size); line-height: 14u; white-space: nowrap; touch-action: none; cursor: default; }
    /* What stands about the middle of its time has room at the very start too. */ :host(:is([look=pin]:not(:state(span)), :state(many))) { left: max(var(--half, 0px), calc(var(--at) / var(--span, 60) * 100%)); }
    :host::before { content: ""; position: absolute; left: 50%; top: -3px; width: max(100%, var(--pro-grip)); height: max(100%, var(--pro-grip)); translate: -50% 0; }
    .body { position: relative; display: flex; align-items: center; height: 100%; min-width: 3px; max-width: calc(var(--room, 100vw) + 8u); padding: 0 4u; background: var(--m); color: var(--on); border-radius: 0 2px 2px 0; }
    .w { display: flex; align-items: center; gap: 2u; min-width: 0; } .w svg { display: block; width: 10u; height: 10u; } .i, .n { flex: none; } .t { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    /* What a hand and the keys do to it is drawn over it, so that it shows on one with an edge of its own too. At the very start it lies on the mark, where the ruler cuts off what is before it. */
    .body::after { content: ""; position: absolute; z-index: 1; inset: 0; border-radius: inherit; pointer-events: none; } @hover { :host(:hover) .body::after { box-shadow: 0 0 0 1px var(--pro-text); } } :host([selected]) .body::after { box-shadow: inset 0 0 0 1px var(--pro-panel), 0 0 0 2px var(--pro-accent); } :host([selected]:is(:state(span), [look=bracket], [state=done], [by=agent]):not(:state(many), [state=proposed])) .body::after { box-shadow: 0 0 0 2px var(--pro-accent); }
    :host(:focus-visible) { outline: none; } :host(:focus-visible) .body::after { outline: 2px solid var(--pro-accent); outline-offset: 1px; } :host([selected]:state(first)) .body::after { left: 2px; } :host(:state(first):focus-visible) .body::after { left: 3px; }
    :host([held]) { z-index: 3; } :host([state=done]) .body { background: var(--pro-panel); color: var(--pro-text); box-shadow: inset 0 0 0 1px var(--m); } :host([state=proposed]) .body { background: var(--pro-panel); color: var(--pro-text); border: 1px dashed var(--pro-accent); padding: 0 calc(4u - 1px); } :host([state=proposed]:not(:state(many))) .body::after { inset: -1px; } .body:has(> .w[hidden]) { padding: 0; width: 5u; }
    :host([by=agent]) .body { background: var(--pro-panel); color: var(--pro-text); box-shadow: inset 0 0 0 1px var(--m); } /* The line beside it stands off from every mark. On a round one it is a dot. */ .new { --by: light-dark(var(--pro-over), var(--pro-over-edge)); position: absolute; top: 0; right: 0; width: 7u; height: 7u; border-top-right-radius: inherit; background: linear-gradient(to top right, transparent calc(50% - .5px), var(--by) 50% calc(50% + 1px), var(--pro-accent) calc(50% + 1.5px)); } :host([look=pin]:not(:state(span))) .new { z-index: 2; top: -1px; right: -1px; width: 5u; height: 5u; border-radius: 50%; background: var(--pro-accent); box-shadow: 0 0 0 1px var(--pro-panel); }
    :host(:is([look=pin], :state(many))) .body { min-width: 14u; justify-content: center; padding: 0 3u; border-radius: 7u; font-weight: 600; } :host(:is([look=pin]:not(:state(span)), :state(many))) { translate: -50% 0; } :host([look=pin]) .body.only { padding: 0 2u; }
    /* Several that stand together are a heap, and no pin with that number. */ :host(:state(many)) .body { background: var(--m); color: var(--on); border: 0; box-shadow: 1px 0 var(--pro-panel), 3px 0 var(--m); }
    :host([look=notch]) .body { width: 4u; padding: 0; } :host([look=seam]) .body { width: 1px; min-width: 1px; padding: 0; } :host([look=seam]) { top: 0; height: 100%; }
    :host(:state(span)) { width: calc((var(--to) - var(--at)) / var(--span, 60) * 100%); min-width: var(--least, 6u); } :host(:state(span)) .w { max-width: var(--room, none); } :host(:state(span)) .body { width: 100%; min-width: 0; max-width: none; border-radius: 2px; background: color-mix(in srgb, var(--m) 28%, var(--pro-panel)); color: var(--pro-text); box-shadow: inset 0 0 0 1px var(--m); }
    :host([state=proposed]:state(span)) .body { box-shadow: none; }
    :host([look=bracket]) .body { border-radius: 0; background: none; color: var(--pro-text); box-shadow: inset 2px 2px var(--m), inset -2px 0 var(--m); }
    /* Where a stretch is too short for its words they stand beside it. Over a clip words that have no ground have one of their own. */
    :host(:state(beside)) .body { padding: 0; } :host(:state(beside)) .w { position: absolute; left: calc(100% + 2u); top: 0; height: 100%; max-width: calc(var(--room, 100vw) + 2u); padding: 0 1u; color: var(--pro-text); } :host(:state(over):is(:state(beside), [look=bracket])) .w { background: var(--pro-ground); }
    /* An end reaches out of the mark, under any other one that stands there. */
    :host(:state(span):not([held])) { z-index: auto; } .end { position: absolute; top: 0; bottom: 0; width: min(8u, 30%); cursor: ew-resize; } .end::before { content: ""; position: absolute; z-index: 0; top: -3px; width: var(--pro-grip); height: var(--pro-grip); } .a { left: 0; } .b { right: 0; } .a::before { right: 0; } .b::before { left: 0; } :host(:state(hid)) { visibility: hidden; }
  `)];
  build() {
    this.states = this.attachInternals().states ?? new Set();
    this.shadowRoot.innerHTML = '<span class="body"><span class="w"><span class="i"></span><span class="n"></span><span class="t"></span></span><i class="new" hidden></i></span><i class="end a" data-trim="start" hidden></i><i class="end b" data-trim="end" hidden></i>';
    this.setAttribute('role', 'button');
    if (!this.hasAttribute('tabindex')) this.tabIndex = -1;
  }
  get start() { return this.time; }
  set start(v) { this.time = v; }
  get title_() { return this.label || this.number || 'Mark'; }
  // Filled is a person's, outlined with its sign an agent's.
  get sign() { return this.icon || signs[this.state] || makers[this.by] || (this.locked ? 'lock' : ''); }
  draw() {
    const T = timeAt(this), s = this.style, small = /notch|seam/.test(this.look);
    s.setProperty('--at', this.time); s.setProperty('--to', this.end ?? this.time);
    if (this.color) { s.setProperty('--m', tint(this.color)); s.setProperty('--on', inkFor(this.color)); } else { s.removeProperty('--m'); s.removeProperty('--on'); }
    inState(this, 'span', this.end !== null);
    for (const e of this.shadowRoot.querySelectorAll('.end')) e.hidden = this.end === null || this.locked;
    const { sign } = this, many = Boolean(this.crowd), n = many ? String(this.crowd.length) : this.number, has = many ? { n } : this._has ?? { i: sign, n, t: this.look !== 'pin' && this.label };
    this.$('.i').innerHTML = sign && !many ? icon(sign) : ''; this.$('.n').textContent = n; this.$('.t').textContent = this.label;
    for (const k of ['i', 'n', 't']) this.$(`.${k}`).hidden = small || !has[k];
    this.$('.body').classList.toggle('only', Boolean(has.i) && !has.n && !has.t); this.$('.w').hidden = small || !(has.i || has.n || has.t); this.$('.new').hidden = !this.changedBy || small || many;
    saysChosen(this);
    this.setAttribute('aria-label', this.crowd ? `${this.crowd.length} marks, from ${T.spoken(this.time)}` : ['Mark', this.number, this.label, T.spoken(this.time, this.end ?? undefined), signs[this.state] && this.state, made[this.by], this.changedBy && `changed by ${this.changedBy}`, this.locked && 'locked', this.text].filter(Boolean).join(', '));
    if (!this.dataset.proTip || this.dataset.proTip === this._tip) this.dataset.proTip = this._tip = this.crowd ? '' : `${this.title_}|${[T.spoken(this.time, this.end ?? undefined), made[this.by], this.changedBy && `changed by ${this.changedBy}`, this.locked && 'locked'].filter(Boolean).join(', ')}${this.text ? `. ${this.text}` : ''}`;
    this.closest('pro-timeline')?.stir();
  }
  // How wide a stretch is drawn at the least.
  least(px) { if (px !== this._least) { this._least = px; this.style.setProperty('--least', `${px}px`); } }
  // How wide its words are, each with the gap after it.
  words(u, font) { return { t: this.look !== 'pin' && this.label ? wide(this.label, font) + 1 : 0, n: this.number ? wide(this.number, font) + 2 * u : 0, i: this.sign ? 12 * u : 0 }; }
  // How wide it wants to be, so that its neighbours can be told.
  wants(u, font) { const { t, n, i } = this.words(u, font); return this.look === 'pin' ? Math.max(14 * u, 4 * u + n + i - (i && !n ? 2 * u : 0)) : /notch|seam/.test(this.look) ? 4 * u : 8 * u + t + n + i; }
  // What of its words has `room`: the name first, also with fewer letters, and then its
  // number and its sign, which are there whole or not at all.
  fits(room, u, font) {
    const w = this.words(u, font), has = {};
    for (const k of ['t', 'n', 'i']) { const least = k === 't' ? Math.min(w.t, NAME * u) : w[k] - (has.t ? 0 : 2 * u); has[k] = w[k] > 0 && least <= room; if (has[k]) room -= least; }
    return has;
  }
  // Its place among the others: with less room its name is cut or left out, in too little it
  // goes under the one before, which then says how many there are and opens a list of them.
  // A stretch may have its words `beside` it.
  give(room, crowd, has = null, beside = false) {
    inState(this, 'hid', crowd === 'under'); inState(this, 'many', Array.isArray(crowd)); inState(this, 'beside', beside);
    const to = Array.isArray(crowd) ? crowd : null, key = `${room}/${to?.length}/${has && [has.i, has.n, has.t]}`;
    if (key === this._room && to?.length === this.crowd?.length) return;
    this._room = key; this.crowd = to; this._has = has;
    if (room === null) this.style.removeProperty('--room'); else this.style.setProperty('--room', `${room}px`);
    this.touch();
  }
  // How far from the very start its middle stands at the least, in points.
  starts(px, half) { inState(this, 'first', !half && px < 3); const least = half ? half + 3 : 0; if (least !== this._half) { this._half = least; if (least) this.style.setProperty('--half', `${least}px`); else this.style.removeProperty('--half'); } }
  // The marks that stand here together, to go to one of them.
  lists(go) {
    const T = timeAt(this), all = this.crowd;
    (this._list ??= menuOf(this, 'Marks here'))(this, all.map((m) => ({ text: m.title_, note: T.write(m.time) })), (i) => go(all[i]));
  }
}

// Gives marks that stand near each other their room, at `zoom` pixels a second. None goes over `edge`, and
// `over` says that clips stand there too.
export function crowded(marks, { zoom, u, small, edge = Infinity, over = false }) {
  const all = marks.filter((m) => m.look !== 'seam').sort((a, b) => a.time - b.time), free = (m) => m.end !== null || m.look === 'notch' || m.held, groups = [], lines = [];
  for (const m of all) inState(m, 'over', over);
  // A stretch is drawn a few points wide at the least, but not over the next mark, where that begins.
  const px = (m) => m.time * zoom, next_ = new Map(), end = (m) => Math.max(m.end * zoom, Math.min(px(m) + 6 * u, next_.get(m)));
  all.reduceRight(([at, then], m) => { if (m.held) { next_.set(m, Infinity); return [at, then]; } const n = px(m) < at ? at : then; next_.set(m, n); return [px(m), n]; }, [Infinity, Infinity]);
  for (const m of all) if (m.end !== null) m.least(Math.min(6 * u, Math.max(3, next_.get(m) - px(m))));
  // What stands about the middle of its time, and where that is: at the very start it stands whole beside the edge.
  const half = (g) => (g.length > 1 ? 14 * u : g[0].look === 'pin' && g[0].end === null ? g[0].wants(u, small) : 0) / 2, mid = (g, h = half(g)) => (h ? Math.max(px(g[0]), h + 3) : px(g[0]));
  for (let i = 0; i < all.length;) {
    let j = i + 1;
    if (!free(all[i])) while (j < all.length && !free(all[j]) && mid([all[j]]) - mid([all[i]]) < (j === i + 1 ? LEAST : 24) * u) j += 1;
    groups.push(all.slice(i, j)); i = j;
  }
  groups.forEach(([m, ...under], i) => {
    const next = groups[i + 1], h = half([m, ...under]), x = mid([m], h) - h, room = Math.min(edge, next ? px(next[0]) - half(next) - (half(next) && 2 * u) : Infinity) - px(m) - 2, wants = m.wants(u, small);
    m.starts(px(m), h);
    if (!m.held) { if (m.end === null) lines.push({ x, m, to: x + (under.length ? 14 * u : Math.min(wants, Math.max(3, room))) }); else lines.push({ x, m, to: x }, { x: end(m), m, from: x }); }
    if (under.length) { m.give(null, [m, ...under]); for (const o of under) o.give(null, 'under'); return; }
    if (m.end !== null) return;
    if (free(m) || room >= wants) m.give(null); else { const r = Math.max(3, Math.floor(room)) - 8 * u; m.give(r, null, m.fits(r, u, small)); }
  });
  // The words of a stretch stand in it, or beside it where it is too short for them. They cross no
  // line, so that no two lie over each other: from one line to the next only one has its words.
  const taken = new Set(), PAD = 4 * u; lines.sort((a, b) => a.x - b.x);
  const first = (x) => { let i = 0, z = lines.length; while (i < z) { const k = (i + z) >> 1; if (lines[k].x < x) i = k + 1; else z = k; } return i; };
  // What began before `from` and is over before the first letter there is in no way of the words.
  const clear = (x, m, from = -Infinity) => {
    let i = first(x);
    // Only the last mark that begins before it can lie over it, or the count of several that stand together.
    for (let k = i - 1; k >= 0; k -= 1) if (lines[k].m !== m && lines[k].to !== undefined) { if (lines[k].to > Math.max(x, from + PAD)) return 0; if (lines[k].x < x - 14 * u) break; }
    while (lines[i] && (lines[i].m === m || (lines[i].from < from && lines[i].x <= from + PAD))) i += 1;
    return Math.min(edge, lines[i]?.x ?? Infinity) - x;
  };
  for (const m of all) {
    if (m.end === null || m.look === 'notch') continue;
    const a = px(m), b = end(m), w = m.wants(u, small) - (m.look === 'pin' ? 4 : 8) * u, hold = (x) => !m.held && taken.has(Math.round(x));
    // Just wide enough is wide enough, whatever is left over of the sums.
    const within = hold(a) ? 0 : (m.held ? b - a : Math.min(b - a, clear(a + 1e-6, m, a) - 1)) - 2 * PAD + 1e-6;
    // Nor do words stand on one that begins before this one is over, and goes on after it.
    const on = () => { for (let k = first(a); lines[k]?.x < b; k += 1) if (lines[k].x > a && lines[k].m !== m && lines[k].from === undefined && (lines[k].m.end === null ? lines[k].to : end(lines[k].m)) > b) return true; return false; };
    const out = hold(b) || (!m.held && on()) ? 0 : (m.held ? w + 9 * u : clear(b - 1, m)) - 6 * u;
    const beside = w > within && (w <= out || (!m.fits(within, u, small).t && out > within)), room = Math.floor(beside ? out : within), has = m.fits(room, u, small);
    if (has.i || has.n || has.t) taken.add(Math.round(beside ? b : a));
    m.give(w > room ? room : null, null, has, beside && Boolean(has.i || has.n || has.t));
  }
}

ProMark.define('pro-mark');
