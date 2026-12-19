// The number that follows the pointer while something is moved that shows no
// number of its own. One for the page, in the top layer. `g` is a gesture, or any
// `{ x, y }` of the window. It covers nothing
// that is held: `over` is how high on the screen that reaches, and `left` where it begins.
// With a mouse it may have a place of its own: `stands(w, h)` gives the corner of a box of that
// size, or nothing where there is no room for one. A finger covers what is so near.
import { dress } from './dress.js';
import { seen } from './float.js';
import { deepest } from './tree.js';

let box = null;
const make = () => {
  box = document.createElement('div');
  box.popover = 'manual';
  box.style.cssText = 'forced-color-adjust:none;position:fixed;inset:auto;margin:0;border:0;padding:4px 8px;pointer-events:none;border-radius:var(--pro-radius);background:var(--pro-text);color:var(--pro-ground);box-shadow:0 0 0 1px var(--pro-ground);font:var(--pro-number-size)/var(--pro-leading) var(--pro-figures);font-variant-numeric:tabular-nums;white-space:pre;-webkit-user-select:none;user-select:none;';
  document.body.append(box);
};
export const readout = {
  at(g, text, over = Infinity, left = null, stands = null) {
    if (!box?.isConnected) make();
    // Where a finger has made the movement finer, it says so: nothing else shows it.
    box.textContent = g.touch && g.speed ? `${text}   ${g.speed}` : text;
    if (!box.matches(':popover-open')) { dress(box, g.path?.find((n) => n.isConnected) ?? deepest(g.x, g.y)); box.showPopover(); }
    const w = box.offsetWidth, h = box.offsetHeight, s = seen(box), y = Math.min(g.y - (g.touch ? 72 : 28), over - 3 - h), into = (x) => Math.max(s.left + 4, Math.min(s.right - w - 4, x));
    let at = [into(left === null ? g.x - w / 2 : left - w - 8), y < s.top + 4 ? g.y + (g.touch ? 44 : 20) : y];
    const to = g.touch ? null : stands?.(w, h);
    // Where only the edge of the window keeps it off the hand, it stands as it does without one.
    if (to) { const [a, b] = [into(to[0]), Math.max(s.top + 4, Math.min(s.bottom - h - 4, to[1]))]; if ((a === to[0] && b === to[1]) || g.x < a - 9 || g.x > a + w + 9 || g.y < b - 9 || g.y > b + h + 9) at = [a, b]; }
    box.style.left = `${at[0]}px`; box.style.top = `${at[1]}px`;
  },
  // Where it stands, while it does.
  get rect() { return box?.matches(':popover-open') ? box.getBoundingClientRect() : null; },
  hide() { if (box?.matches(':popover-open')) box.hidePopover(); },
};
