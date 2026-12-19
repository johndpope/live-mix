// Undo for anything here, without the app keeping count. Every element that a
// person changes says `change` once, with what it was, and can be put back.
import { pageKeys } from './keys.js';
import { taken, controlled } from './children.js';
import { shared } from './shared.js';

const name = (el) => el.label || el.heading || el.title_ || el.localName.replace('pro-', '');
const told = (el, from, to) => {
  if (typeof from !== 'number' || typeof to !== 'number' || !el.as) return name(el);
  // An app writes some of these words. Where that fails, the step has the name alone.
  try { return `${name(el)} ${el.as(from)} to ${el.as(to)}`.slice(0, 48); } catch { return name(el); }
};
// The page's own history is the one made last, in whichever copy of this library.
const pages = shared('history', () => ({ last: null })), own = (h) => { pages.last = h; globalThis.dispatchEvent?.(new Event('pro-history')); };

// Puts it back. An app that keeps the children itself hears of it as of any change.
const puts = (el, v, detail) => { el.restore(v); if (controlled(el)) el.emit?.('change', { ...detail, to: v }); };

export class ProUndoStack extends EventTarget {
  constructor(root = document, { limit = 200, keys = true, taps = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches } = {}) {
    super();
    own(this); // What shows a history finds the page's own so, also when it is made later.
    this.done = []; this.undone = []; this.limit = limit; this.saved = null; this.dropped = 0; // How many of the first are forgotten.
    const { signal } = this.ends = new AbortController();
    root.addEventListener('change', (e) => {
      const el = e.composedPath()[0];
      if (this.busy || !e.detail || !('from' in e.detail) || typeof el.restore !== 'function') return;
      const { from, to } = e.detail;
      const step = { label: told(el, from, to), who: e.detail.who ?? el.closest?.('[data-pro-who]')?.dataset.proWho ?? 'You', el, undo: () => puts(el, from, { ...e.detail, from: to }), redo: () => puts(el, to, e.detail) };
      // What changes together is undone together.
      if (this.together) { this.together.steps.push(step); return; }
      if (this.now) { this.now.steps.push(step); this.now.label = `${this.now.steps.length} changes`; this.told(); return; }
      this.now = this.batch(step.label, [step]);
      queueMicrotask(() => setTimeout(() => { this.now = null; }));
      this.push(this.now);
    }, { signal });
    // The next thing a person does is a step of its own, however soon it comes.
    for (const type of ['pointerdown', 'pointerup', 'keydown', 'wheel', 'drop']) globalThis.addEventListener?.(type, () => { this.now = null; }, { capture: true, passive: true, signal });
    if (keys) {
      const all = pageKeys(), typed = () => !document.activeElement?.closest?.('[data-pro-own-undo]');
      const both = [
        all.add({ keys: 'mod+z', label: 'Undo', group: 'Edit', once: false, inText: 'still', when: typed, run: () => this.undo() }),
        all.add({ keys: 'mod+shift+z, ctrl+y', label: 'Redo', group: 'Edit', once: false, inText: 'still', when: typed, run: () => this.redo() }),
      ];
      signal.addEventListener('abort', () => both.forEach((off) => off()));
    }
    if (taps) this.taps(root, signal);
  }
  static get last() { return pages.last; }
  // It hears nothing more, and its keys are free again. What it has done can still be undone.
  end() { this.ends.abort(); if (pages.last === this) own(null); }
  batch(label, steps) { return { label, steps, who: steps[0]?.who ?? 'You', at: Date.now(), undo: () => [...steps].reverse().forEach((s) => s.undo()), redo: () => steps.forEach((s) => s.redo()), get gone() { return steps.length > 0 && steps.every((s) => s.el && !s.el.isConnected); } }; }
  // Everything told while `fn` runs, or until what it promises is there, is one step.
  async group(label, fn) {
    const mine = this.together = { steps: [] };
    try { return await fn(); } finally { this.together = null; if (mine.steps.length) this.push(this.batch(label, mine.steps)); }
  }
  push(step) { step.at ??= Date.now(); step.who ??= 'You'; this.done.push(step); if (this.done.length > this.limit) { this.done.shift(); this.dropped += 1; } this.undone = []; this.told(); }
  // A run of keys that is still open is over by then, and is what is undone.
  undo() {
    for (const el of [...taken]) { if (el._burst) el.done(); el._run?.end(); }
    return this.go(this.done, this.undone, 'undo');
  }
  redo() { return this.go(this.undone, this.done, 'redo'); }
  go(from, to, way) {
    const step = from.pop();
    if (!step) return false;
    if (step.gone) return this.go(from, to, way); // What is no longer there has nothing to put back.
    this.now = null; this.busy = true;
    try { step[way](); } finally { this.busy = false; }
    to.push(step); this.told();
    return true;
  }
  // Every step from the first to the last one undone, and how many are done.
  get steps() { return [...this.done, ...[...this.undone].reverse()]; }
  get here() { return this.done.length; }
  goTo(step) { const at = typeof step === 'number' ? step : this.steps.indexOf(step) + 1; while (this.here > at && this.undo()); while (this.here < at && this.redo()); }
  // Whether anything changed since it was last saved.
  mark() { this.saved = this.done.at(-1) ?? null; this.told(); }
  get clean() { return (this.done.at(-1) ?? null) === this.saved; }
  get canUndo() { return this.done.at(-1)?.label ?? null; }
  get canRedo() { return this.undone.at(-1)?.label ?? null; }
  told() { this.dispatchEvent(new Event('step')); }
  // Two fingers tapped at once undo, three redo, as drawing apps on an iPad do. On what is
  // played they are a chord.
  taps(root, signal) {
    const how = { capture: true, signal };
    let down = new Map(), most = 0, since = 0, bad = false;
    root.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; if (!down.size) { most = 0; since = e.timeStamp; bad = false; } bad ||= e.composedPath().some((n) => n.constructor?.plays); down.set(e.pointerId, [e.clientX, e.clientY]); most = Math.max(most, down.size); }, how);
    root.addEventListener('pointermove', (e) => { const p = down.get(e.pointerId); if (p && Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 10) bad = true; }, how);
    const up = (e) => { if (!down.delete(e.pointerId) || down.size) return; if (e.type === 'pointerup' && !bad && e.timeStamp - since < 250) { if (most === 2) this.undo(); if (most === 3) this.redo(); } down = new Map(); };
    root.addEventListener('pointerup', up, how); root.addEventListener('pointercancel', (e) => { bad = true; up(e); }, how);
  }
}
if (Symbol.dispose) ProUndoStack.prototype[Symbol.dispose] = ProUndoStack.prototype.end;
