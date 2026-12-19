// Who changes the children. A container moves, adds and takes out what stands in it by
// hand itself, as plain HTML and a page of a server want it. An app that keeps the list,
// as React does, says `data-pro-controlled` on the container or on anything around it.
// Then what a hand moved is back where it was before the container tells `change`, `add`,
// `remove`, `move` or `order`, and the app makes the change.
import { shared } from './shared.js';
import { deepActive, up } from './tree.js';
import { softly } from './press.js';

export const controlled = (el) => { for (const n of up(el)) if ((n.dataset?.proControlled ?? 'false') !== 'false') return true; return false; };

// Whoever a hand is on, or a run of keys that is still open. What is moved stays noted
// until the last of them lets go, and otherwise to the end of this turn.
export const taken = shared('taken', () => new Set());
let moved = [];
export const settle = () => { if (!taken.size) moved = []; };
function note(el, now) {
  if (!controlled(now ?? el) && !(el.parentNode && controlled(el))) return;
  if (moved.at(-1)?.el === el) moved.at(-1).now = now;
  else moved.push({ el, from: el.parentNode, next: el.nextSibling, now, slot: el.getAttribute('slot'), depth: el.depth });
  queueMicrotask(settle);
}
// The children for a list of values. Each keeps its own, by `el`. Else it is one that says
// all this already, then any that is left, then a new one.
export function childrenFor(list, have, keys, make) {
  const free = new Set(have), by = new Map(), key = (x) => keys.map((k) => x[k]).join(), own = list.map((p) => p.el && heirOf(p.el));
  for (const el of own) free.delete(el);
  for (const el of free) by.set(key(el), [...by.get(key(el)) ?? [], el]);
  const as = list.map((p, i) => { const el = own[i] ?? by.get(key(p))?.shift(); free.delete(el); return el; });
  return as.map((el) => { const at = el ?? free.values().next().value ?? make(); free.delete(at); return at; });
}
// Every container uses these two for its children, and nothing else.
export function putIn(parent, el, before = null) { note(el, parent); parent.insertBefore(el, before); }
export function takeOut(el) { note(el, null); el.remove(); }

export function putBack(by) {
  if (!moved.some((m) => by.contains(m.now) || by.contains(m.from))) return;
  const all = moved.reverse(), had = deepActive(); moved = [];
  const ones = [...new Set(all.map((m) => m.el))].map((el) => ({ el, chosen: el.selected, focus: el.matches(':focus-within') }));
  for (const { el, from, next, now, slot, depth } of all) {
    if (el.parentNode !== now) continue; // The app was here first.
    if (from) from.insertBefore(el, next?.parentNode === from ? next : null); else el.remove();
    if (slot === null) el.removeAttribute('slot'); else el.slot = slot;
    if (depth !== undefined) el.depth = depth;
  }
  if (deepActive() !== had) had?.focus(softly);
  follow(by.getRootNode(), ones, had);
}
// What the app then makes in the place of one that was chosen, or had the focus, is
// chosen and has it. It is known by its id, else by what was set of it. And what only
// loses the focus because the app moves it has it again.
const heirs = new WeakMap();
export const heirOf = (el) => { while (heirs.has(el)) el = heirs.get(el); return el; };
function like(a, { el }) {
  if (a === el || a.localName !== el.localName) return a === el;
  return el.id ? a.id === el.id : Object.entries(el.constructor.props ?? {}).every(([k, v]) => k === 'selected' || a._p[k] === el._p[k] || (typeof v === 'string' && el._p[k] === v));
}
function follow(root, ones, had) {
  const watch = new MutationObserver((list) => {
    for (const el of list.flatMap((m) => [...m.addedNodes])) {
      const i = ones.findIndex((o) => like(el, o)), one = ones[i]; if (!one) continue;
      heirs.set(one.el, el); if (one.chosen) el.selected = true;
      if (el === one.el) continue; ones.splice(i, 1);
      if (one.focus) { if (one.el.hasAttribute('tabindex')) el.tabIndex = 0; had = el; el.focus(softly); }
    }
    if (had?.isConnected && document.activeElement === document.body) had.focus(softly);
  });
  watch.observe(root, { childList: true, subtree: true }); setTimeout(() => watch.disconnect(), 1000);
}
