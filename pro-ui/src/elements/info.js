// What explains by itself: a place that tells about what is under the pointer all the
// time, and the line of hints at the foot. What is asked for (a card, Help mode, How do
// I…?, Show me) is in `tips.js` and `help.js`.
import { ProElement, sheet, named, esc } from '../core/element.js';
import { forFinger } from '../core/float.js';
import { dragging, MAC } from '../core/gesture.js';
import { keyed } from '../core/keys.js';
import { tell } from '../core/text.js';
import { up } from '../core/tree.js';
import { about, aboutCss, cardOf, helpOf, pathOf, tapped, worth } from './about.js';
import { focuses, overs } from './tips.js';
export { about };

const FIRST = 260, NEXT = 90;

export class ProInfo extends ProElement {
  static says = 'Explains what is under the pointer: what it is, how it is worked, and why it is off.';
  static help = { mouse: [['Rest on a control', 'Explains it']], finger: [['Press a control', 'Explains it']] };
  static props = { for: '', label: 'Help' };
  static css = [aboutCss, sheet(':host { display: block; min-width: 0; color: var(--pro-text); } .about { padding: 8u 10u; }')];
  build() {
    this.shadowRoot.innerHTML = '<div class="card" aria-live="off" hidden></div><div class="rest"><slot></slot></div>';
    const met = (path) => this.meet(path); this.during(() => overs(met)); this.during(() => focuses((path) => path[0].matches(':focus-visible') && met(path)));
  }
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this.wait); }
  // Where it listens: the part of the page that `for` names, or all of it.
  covers(path) { return !this.for || [...up(path[0])].some((n) => n.nodeType === 1 && (n.id === this.for || (/[^\w-]/.test(this.for) && n.matches?.(this.for)))); }
  // It changes once the pointer lies still: at first after a while, then sooner.
  meet(path) {
    if (path.includes(this) || dragging()) return;
    clearTimeout(this.wait); this.wait = setTimeout(() => this.explain(path[0].isConnected && this.covers(path) ? about(path) : null), this.now ? NEXT : FIRST);
  }
  explain(it) { this.now = it; const box = this.$('.card'); box.hidden = !it; this.$('.rest').hidden = Boolean(it); box.innerHTML = it ? cardOf(it) : ''; }
  draw() { this.setAttribute('role', 'region'); this.setAttribute('aria-label', named(this)); }
}

// The line at the foot: what can be done with what is under the pointer, and while
// something is dragged, what can be done then.
export class ProHints extends ProElement {
  static says = 'Says how the thing under the pointer is worked.';
  static help = { mouse: [['Point at a control', 'Says how it is worked']], finger: [['Press a control', 'Says how it is worked']] };
  static props = { rest: '', finger: '' }; // What it says while nothing is under the pointer, with a mouse and with a finger.
  static css = sheet(`
    :host { display: flex; align-items: center; gap: 12u; height: var(--pro-row); padding: 0 12u; font-size: var(--pro-label-size); color: var(--pro-muted); white-space: nowrap; overflow: hidden; } slot { display: flex; align-items: center; gap: 12u; flex: none; } slot[hidden] { display: none; }
    .in { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; column-gap: 16u; height: 100%; overflow: hidden; line-height: var(--pro-row); } .in::before { content: ""; margin-right: -16u; height: 100%; } /* One that is longer than all the room is cut, and not left out. */ .in > span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; } b { font-weight: 600; color: var(--pro-text); } .news { color: var(--pro-text); }
  `);
  build() {
    this.shadowRoot.innerHTML = '<slot name="start"></slot><div class="in"></div><slot name="end"></slot>';
    // One with nothing in it takes no gap of the line either.
    for (const s of this.shadowRoot.querySelectorAll('slot')) { const seen = () => { s.hidden = !s.assignedNodes().length; }; s.addEventListener('slotchange', seen); seen(); }
    // While ⇧, ⌘ or ⌥ is down, only what that key changes.
    const down = (e) => { const is = e.type === 'blur' ? '' : ['⇧', '⌘', '⌥'].filter((_, i) => [e.shiftKey, MAC ? e.metaKey : e.ctrlKey, e.altKey][i]).join(''); if (is !== this.mods) { this.mods = is; this.draw(); } };
    for (const type of ['keydown', 'keyup', 'blur']) this.hear(window, type, down, true);
    const eye = new MutationObserver(() => this.draw()); this.during(() => { eye.observe(document.documentElement, { attributes: true, attributeFilter: ['data-pro-dragging', 'data-pro-size'] }); return () => eye.disconnect(); });
    const met = (path, e) => { if (dragging()) return; if (e.pointerType) this.over = e.pointerType; this.find(path); this.follow(); };
    this.during(() => overs(met)); this.during(() => focuses(met)); this.during(() => () => { this.parts = null; this.follow(); });
  }
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this.told); }
  get touched() { return forFinger(this, this.over); }
  // A thing that says other words for each part of it (`hintsFor`) is asked at every move, and only while the pointer is on it.
  follow() {
    if (this.parts === this.asked) return; this.asked?.removeEventListener('pointermove', this.moved_);
    this.moved_ ??= (e) => { if (!dragging()) this.find(pathOf(e.composedPath()[0])); }; this.asked = this.parts; this.asked?.addEventListener('pointermove', this.moved_);
  }
  // The nearest that says something: words of the app, those of the tool a stage or a
  // timeline has in hand (`hints`), or what the element says of itself. A tile, a line of a menu or a key
  // of a lane says nothing, and what it stands in speaks for it. What has an entry in
  // the book begins with its name and what it does.
  find(path) {
    const list = (text) => this.lines(text);
    const el = path.find((n) => n.nodeType === 1 && n !== this && (n.dataset?.proHint || n.hints || helpOf(n, this.touched)?.length)), whole = el && !el.dataset.proHint && path.find((n) => n.hintsFor); let now = null; this.parts = whole || null;
    if (whole) now = whole.hintsFor(path, this.touched);
    if (el && !now) now = el.dataset.proHint ? list(el.dataset.proHint) : typeof el.hints === 'string' ? list(el.hints) : el.hints ?? helpOf(el, this.touched);
    // How it is worked is not so while it is off: then it says why.
    const it = about(path), off = it?.why && it.why !== 'Off' && it.why; if (off) now = [[it.label, off]]; else if (it?.id || it?.from || it?.of) now = [[it.label, `${it.from && `${it.from}: `}${it.what.split(/(?<=[.!?])\s/)[0]}`], ...((it.part || it.of) && !it.gestures(false).length ? [] : worth(now ?? [], true))];
    this.now = now; this.draw();
  }
  // What an app wrote, a line for each part. A finger reads it as a finger does it.
  lines(text) { const all = text.split('|').filter(Boolean).map((t) => { const [a, ...b] = t.split(': '); return [a, b.join(': ')]; }); return this.touched ? tapped(all) : all; }
  // A line for four seconds, said to a screen reader too.
  news(text) { clearTimeout(this.told); this.line = text; tell(text); this.told = setTimeout(() => { this.line = ''; this.draw(); }, 4000); this.draw(); }
  draw() {
    const plain = this.lines((this.touched && this.finger) || this.rest);
    // While it is dragged, the keys that change the drag, and how to put it back.
    const now = document.documentElement.hasAttribute('data-pro-dragging') ? [...(this.now ?? []).filter(([how]) => /^([⇧⌘⌥]|Second finger|Pull away|While)/.test(how)), ...(this.touched ? [] : [['Esc', 'Puts it back']])] : this.now ?? plain, held = this.mods ? now.filter(([how]) => how.startsWith(this.mods)) : [];
    const html = this.line ? `<span class="news">${esc(this.line)}</span>` : (held.length ? held : now).map(([how, what]) => `<span>${what ? `<b>${esc(keyed(how))}</b> ${esc(keyed(what))}` : esc(keyed(how))}</span>`).join('');
    if (html !== this._html) this.$('.in').innerHTML = this._html = html;
  }
}
ProInfo.define('pro-info'); ProHints.define('pro-hints');
