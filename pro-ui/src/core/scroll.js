import { sheet } from './element.js';
import { icon } from './icons.js';
import { sized } from './sized.js';
import { above, up } from './tree.js';

// Scrolls what is under a drag while the pointer lies near an edge of it, by the
// clock, so holding still goes on. An edge counts only once the pointer has been
// clear of it: what is picked up at an edge does not run off.
const NEAR = 36;
export function edgeScroll(scroller, { axis = 'both', inset = {}, moved } = {}) {
  let near = null, asked = 0, last = 0;
  const clear = { left: false, right: false, top: false, bottom: false };
  const speed = (far) => (2 + 14 * Math.min(1, far / NEAR)) * 60 / 1000;
  const by = (a, b) => (clear[a] && near[a] > 0 ? -speed(near[a]) : clear[b] && near[b] > 0 ? speed(near[b]) : 0);
  const across = () => (axis === 'y' ? 0 : by('left', 'right')), down = () => (axis === 'x' ? 0 : by('top', 'bottom'));
  const tick = (now) => {
    asked = 0;
    if (!near || !scroller.isConnected || !(across() || down())) return;
    const dt = Math.min(50, now - (last || now)), was = [scroller.scrollLeft, scroller.scrollTop];
    last = now;
    scroller.scrollLeft += across() * dt; scroller.scrollTop += down() * dt;
    const dx = scroller.scrollLeft - was[0], dy = scroller.scrollTop - was[1];
    if (dx || dy) moved?.(dx, dy);
    asked = requestAnimationFrame(tick);
  };
  return {
    // The place is read as it is told, before the drag draws anything: read in a frame, it would make the page
    // lay itself out once more in each. Away from an edge no frame is asked for.
    move(x, y) {
      const r = scroller.getBoundingClientRect(); near = { left: r.left + (inset.left ?? 0) + NEAR - x, right: x - (r.right - NEAR), top: r.top + (inset.top ?? 0) + NEAR - y, bottom: y - (r.bottom - NEAR) };
      for (const k of Object.keys(near)) if (near[k] <= 0) clear[k] = true;
      if (!asked && (across() || down())) { last = 0; asked = requestAnimationFrame(tick); }
    },
    stop() { near = null; cancelAnimationFrame(asked); asked = 0; for (const k of Object.keys(clear)) clear[k] = false; },
  };
}
// A swipe or a wheel that comes to the end of a box stays in it, each way for itself, but
// only where the box has something to scroll: one whose content fits leaves it to the page,
// or a finger on it could not scroll that. Gives back what looks again.
export function keepsScroll(box) {
  const see = () => { for (const [way, long] of [['X', box.scrollWidth > box.clientWidth + 1], ['Y', box.scrollHeight > box.clientHeight + 1]]) { const k = `overscrollBehavior${way}`, v = long ? 'contain' : ''; if (box.style[k] !== v) box.style[k] = v; } };
  let end; const all = () => { end?.(); end = sized([box, ...box.children].flatMap((n) => n.assignedElements?.() ?? [n]), see); };
  box.addEventListener('slotchange', all); all(); return see;
}
// The nearest thing around this that scrolls, through shadow roots.
export function scrollerOf(el) {
  for (const n of up(el)) {
    if (n.nodeType !== 1) continue;
    const s = getComputedStyle(n);
    if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (n.scrollHeight > n.clientHeight || n.scrollWidth > n.clientWidth)) return n;
  }
  return null;
}
// How far above its place a heading stands that stays in sight, so that nothing is seen to pass over
// it: a browser stops it under the `padding` of what scrolls, and the lines go on through that.
// What scrolls may hold less than its room now, and the page itself has no padding.
export function overPadding(el) {
  const scrolls = (n) => !/^(visible|clip)/.test(getComputedStyle(n).overflowY), page = document.documentElement;
  for (const n of up(above(el))) {
    if (n === page || (n === document.body && !scrolls(page))) return 0;
    if (n.nodeType === 1 && scrolls(n)) return parseFloat(getComputedStyle(n).paddingTop) || 0;
  }
  return 0;
}
// Scrolls a list, and nothing around it, as little as brings the item in sight.
export function reveal(list, item, head = 0) {
  const a = list.getBoundingClientRect(), b = item.getBoundingClientRect();
  if (b.top < a.top + head) list.scrollTop -= a.top + head - b.top; else if (b.bottom > a.bottom) list.scrollTop += b.bottom - a.bottom;
  if (b.left < a.left) list.scrollLeft -= a.left - b.left; else if (b.right > a.right) list.scrollLeft += b.right - a.right;
}
// A row that stays one line and is longer than its room: an arrow at each end goes to the
// first one that is cut there, a wheel goes sideways, and `seen` brings one in view. `items()`
// are what stands in it. What fades at its ends is its own `scroll-padding`, and is kept clear.
export function sideways(bar, items, drawn) {
  const [back, on] = ['left', 'right'].map((name, i) => { const b = Object.assign(document.createElement('button'), { className: `go ${i ? 'on' : 'back'}`, type: 'button', tabIndex: -1, hidden: true, innerHTML: icon(name) }); b.setAttribute('aria-hidden', true); b.addEventListener('click', () => s.more(i ? 1 : -1)); return b; });
  const start = () => bar.scrollLeft < 2, end = () => bar.scrollLeft + bar.clientWidth > bar.scrollWidth - 2, pad = () => parseFloat(getComputedStyle(bar).scrollPaddingLeft) || 0;
  const at = (el) => el.getBoundingClientRect().left - bar.getBoundingClientRect().left;
  const s = {
    on, get long() { return bar.scrollWidth > bar.clientWidth + 1; },
    whole(el) { const l = at(el); return l >= (start() ? 0 : pad()) - 1 && l + el.offsetWidth <= bar.clientWidth - (end() ? 0 : pad()) + 1; },
    seen(el) { if (!el || s.whole(el)) return; const l = at(el), w = el.offsetWidth, p = pad(); bar.scrollLeft += l < p || w > bar.clientWidth - 2 * p ? l - p : l + w - bar.clientWidth + p; },
    // From the last to the first where only the one arrow has room.
    more(d) {
      const all = items(), p = pad(), a = d > 0 ? all.findLastIndex(s.whole) : all.findIndex(s.whole), i = a >= 0 ? a : all.findLastIndex((el) => at(el) < p + 2), el = all[i + d] ?? all[0];
      if (el) bar.scrollLeft += d > 0 ? at(el) - p : at(el) + el.offsetWidth - bar.clientWidth + p;
    },
    // Whether it is too long is asked without the arrows, and leaves it where it is.
    fit() { const x = bar.scrollLeft; s.show(); const { long } = s; s.show(long); bar.scrollLeft = x; s.edges(); return long; },
    show(a = false, b = a) { back.hidden = !a; on.hidden = !b; },
    edges() { back.disabled = start(); on.disabled = !back.hidden && end(); bar.classList.toggle('before', !start()); bar.classList.toggle('after', !end()); drawn?.(); },
  };
  bar.before(back); bar.after(on);
  bar.addEventListener('scroll', s.edges, { passive: true });
  // At its end the wheel is the page's again.
  bar.addEventListener('wheel', (e) => { if (e.deltaY && !e.deltaX && !e.ctrlKey && s.long && !(e.deltaY > 0 ? end() : start())) { e.preventDefault(); bar.scrollLeft += e.deltaY; } }, { passive: false });
  return s;
}
// Such a row that fades where it goes on. There is room in it for a ring and a badge.
export const sideCss = sheet(`
  .side::-webkit-scrollbar { display: none; } /* Safari knows scrollbar-width from 18.2 on. */
  .side { overflow: auto hidden; scrollbar-width: none; scroll-padding: 0 20u; padding: 7u 3px; margin: -7u -3px; --a: #000; --b: #000; mask: linear-gradient(90deg, var(--a), #000 20u calc(100% - 20u), var(--b)); } .side.before { --a: transparent; } .side.after { --b: transparent; }
  .go { position: relative; flex: none; display: grid; place-items: center; width: var(--pro-row); height: var(--pro-row); border-radius: var(--pro-radius); color: var(--pro-muted); } .go::before { content: ""; position: absolute; inset: calc((var(--pro-row) - var(--pro-grip)) / 2); } .go:disabled { color: var(--pro-off); } @hover { .go:not(:disabled):hover { color: var(--pro-text); background: var(--pro-raised); } }
`);
