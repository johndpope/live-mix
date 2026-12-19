// What opens beside a thing: a menu, a list, a panel with a few fields, a card.
// It stays inside the window, turns to the other side where there is no room,
// goes along when what it hangs on scrolls, and closes when that goes. Escape
// takes the topmost away. The focus goes back to where it was, unless the person
// has put it elsewhere.
import { sheet } from './element.js';
import { dragging } from './gesture.js';
import { reveal } from './scroll.js';
import { cameBy, keeps, onlyShown, opener, refocus, softly } from './press.js';
import { shared } from './shared.js';
import { sized } from './sized.js';
import { unfilled } from './tint.js';
import { deepActive, inside, up } from './tree.js';
import { isOver, lifted } from './over.js';

export { deepActive };

const EDGE = 8;
const stack = shared('stack', () => []);
let press = 0, hand = '';
export const byFinger = () => hand === 'touch';
// Whether words name a tap and not a click. The last press says so. Before one the main pointer
// does, or a page that is as large as a finger needs it, and there a mouse that only passes by changes
// nothing. `over` is what is over it now, where that is known.
export const forFinger = (el = document.documentElement, over = hand) => over === 'touch' || (hand !== 'mouse' && (matchMedia('(pointer: coarse)').matches || [...up(el)].find((n) => n.dataset?.proSize)?.dataset.proSize === 'finger'));
// What stands over all of it, such as a card of the help that is kept, is asked first.
export const onTop = { escape: () => false };

// The box a person sees of the window: without the notch, the home bar and the keyboard of a phone,
// and without what an app keeps at an edge, as it says around `from`. The page alone knows of the keyboard.
export function seen(from = document.documentElement) {
  const all = [from, ...(raised ? [document.documentElement] : [])].map((el) => getComputedStyle(el)), safe = (side) => Math.max(...all.map((css) => parseFloat(css.getPropertyValue(`--pro-safe-${side}`)) || 0));
  return { left: safe('left'), top: safe('top'), right: innerWidth - safe('right'), bottom: innerHeight - safe('bottom') };
}
// Only `visualViewport` tells of a keyboard. What it covers counts as the home bar does, so
// all that keeps clear of the one keeps clear of the other, in the sheets as well.
let raised = false;
function keyboard() {
  const v = visualViewport, s = document.documentElement.style, under = innerHeight - v.offsetTop - v.height, up = v.scale === 1 && (under > 60 || v.offsetTop > 0);
  if (raised) for (const side of ['top', 'bottom']) s.removeProperty(`--pro-safe-${side}`);
  raised = up; if (!up) return;
  const { top, bottom } = seen(); s.setProperty('--pro-safe-top', `${top + v.offsetTop}px`); s.setProperty('--pro-safe-bottom', `${Math.max(under, innerHeight - bottom)}px`);
}

// What opens begins its own lines: a cell that puts its words at the right or in capitals says so of nothing that opens from it.
export const afresh = 'text-align: start; white-space: normal; text-transform: none; letter-spacing: normal;';
// A line on a raised ground, where the line of a panel is not seen.
export const ruleCss = '--rule: color-mix(in srgb, var(--pro-edge) 45%, transparent);';
export const floatCss = sheet(`
  .float { ${ruleCss} --pro-quiet: 0%; --pro-quiet-over: var(--pro-sunken); position: fixed; inset: auto; margin: 0; border: 0; padding: var(--pro-gap); max-width: calc(100vw - 16px); overflow: auto; overscroll-behavior: contain; background: var(--pro-raised); color: var(--pro-text); border-radius: calc(var(--pro-radius) + 1px); box-shadow: var(--pro-shadow); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); ${afresh} }
  .float:focus { outline: none; } .float[data-over] { ${unfilled} }
`);


// The presses that closed a list or a menu. Such a one closes that alone, and not the dialog it was opened from.
const left = new WeakSet();
export const leaves = (e) => left.has(e);

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => {
    press += 1; hand = e.pointerType;
    const path = e.composedPath();
    // Everything above the one that was pressed closes. The press does its own work too. The help and the messages are beside nothing.
    while (stack.length && !path.includes(stack.at(-1).el) && !path.includes(stack.at(-1).leaves) && !isOver(path, stack.at(-1).host)) { left.add(e); stack.at(-1).close('outside', true); }
  }, true);
  for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, keyboard);
  // An app that hears its keys itself has a use for Escape that comes before this one, like the way out of
  // its help. It hears it on the window, so there this waits for the document.
  for (const at of [window, document]) at.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || dragging() || e.isComposing || onlyShown(stack.at(-1)?.host ?? document.documentElement) !== (at === document)) return;
    const done = onTop.escape(); if (!done && !stack.length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!done && !stack.at(-1).escape?.()) stack.at(-1).close('escape');
  }, true);
}

// side: below, above, right, left. align: start, middle, end. focus: 'self' for a
// list that the keys walk, 'first' for fields, 'none' for what is only read.
// `escape` does what Escape does first, such as clearing a search, and answers
// true when that was something. `onclose` hears how it closed, in the words an app hears
// in `closed`: `escape`, `outside` for all that took it away, `button` or `picked`.
export function float(host, { side = 'below', align = 'start', gap = 4, role, label, focus = 'self', className = '', onclose, escape } = {}) {
  const el = document.createElement('div');
  el.className = `float ${className}`; el.popover = 'manual'; el.tabIndex = -1;
  if (role) el.setAttribute('role', role);
  if (label) el.setAttribute('aria-label', label);
  const root = host.shadowRoot ?? host, sheets = host.shadowRoot ?? document;
  if (!sheets.adoptedStyleSheets.includes(floatCss)) sheets.adoptedStyleSheets = [...sheets.adoptedStyleSheets, floatCss];
  root.append(el);
  let at = null, back = null, came = null, watch = 0, grows = null, opened = 0, from = null, travelled = false, closedAt = -1;
  const rect = () => at.getBoundingClientRect?.() ?? new DOMRect(at.x ?? at.left, at.y ?? at.top, at.width, at.height);
  // Out of sight means out of what scrolls around it, too.
  const lost = () => at.isConnected === false || (at.getBoundingClientRect && (() => { const r = rect(); return (!r.width && !r.height) || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth; })());
  const f = {
    el, host, side, align, gap, escape, lift: 0, // How much higher it begins beside a thing, so that its first line stands level with it.
    get open() { return el.matches(':popover-open'); },
    get at() { return at; },
    // The release of the press that opened it chooses nothing.
    settled(e) { return performance.now() - opened > 250 || travelled || (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4); },
    // A press on `leaves` is the app's to answer, whose button both opens and closes it.
    show(where, { over, leaves = null } = {}) {
      at = where; f.over = over; f.leaves = leaves;
      if (f.open) return f.place();
      back = host.getRootNode().activeElement === host ? host.shadowRoot?.activeElement ?? host : opener(); came = cameBy();
      while (stack.length && !inside(host, stack.at(-1).el)) stack.at(-1).close('outside');
      stack.push(f);
      el.style.maxHeight = ''; el.toggleAttribute('data-over', getComputedStyle(host).getPropertyValue('--filled') !== ''); el.showPopover();
      opened = performance.now(); from = null; travelled = false;
      f.place();
      if (focus === 'self') el.focus(softly);
      if (focus === 'first') refocus(el.querySelector('[autofocus]') ?? [...el.querySelectorAll('input, textarea, select, button, [tabindex="0"], [data-first]')].find((x) => !x.disabled) ?? el);
      host.toggleAttribute('open', true);
      addEventListener('scroll', follow, true); for (const on of [window, visualViewport]) on.addEventListener('resize', follow);
      watch = setInterval(() => lost() && f.close('outside'), 250); grows = sized(el, () => f.open && f.place(true));
      lifted(host);
    },
    // Opens, or closes if this very press has just closed it.
    toggle(where, how) { if (closedAt === press) { closedAt = -1; return; } if (f.open) f.close(); else f.show(where, how); },
    // What grows or shrinks while it is open stays on the side it is on, where that still has the room.
    place(stays = false) {
      const { side, align, gap } = f, was = stays ? el.dataset.side : '', list = el.querySelector('.list'), top = list?.scrollTop, r = rect(), tall = byFinger() && !f.over && side === 'below' ? 'above' : side;
      el.style.maxHeight = ''; el.style.left = '0'; el.style.top = '0';
      const { offsetWidth: w, offsetHeight: h } = el, box = seen(host), L = box.left + EDGE, T = box.top + EDGE, W = box.right - EDGE, H = box.bottom - EDGE;
      const under = Math.max(T, r.bottom + gap), over = Math.min(H, r.top - gap), room = { below: H - under, above: over - T, right: W - r.right - gap, left: r.left - gap - L };
      const other = { below: 'above', above: 'below', right: 'left', left: 'right' }[tall], need = /below|above/.test(tall) ? h : w;
      // With no room at either side it stands under it or over it, and not out of the window.
      const beside = /right|left/.test(tall), full = beside && !f.over && Math.max(room[tall], room[other]) < need, way = room[was] >= need ? was : full ? (room.below >= h || room.below >= room.above ? 'below' : 'above') : room[tall] >= need ? tall : room[other] >= need || room[other] > room[tall] ? other : tall;
      const along = (a, size, mine, least, most) => Math.max(least, Math.min(most - mine, align === 'start' ? a : align === 'end' ? a + size - mine : a + size / 2 - mine / 2));
      let x, y;
      if (f.over) { const o = f.over(el, r); x = Math.max(L, Math.min(W - w, o.x)); y = Math.max(T, Math.min(H - h, o.y)); el.style.maxHeight = `${H - T}px`; }
      else if (way === 'below' || way === 'above') { const m = Math.min(h, room[way]); el.style.maxHeight = `${Math.max(80, room[way])}px`; x = along(r.left, r.width, w, L, W); y = way === 'below' ? under : over - m; }
      else { x = Math.min(W - w, way === 'right' ? r.right + gap : r.left - gap - w); y = along(r.top - f.lift, r.height, h, T, H); el.style.maxHeight = `${H - T}px`; }
      el.style.left = `${Math.max(L, x)}px`; el.style.top = `${Math.max(T, y)}px`;
      el.dataset.side = way; if (top) list.scrollTop = top;
    },
    close(how = 'button', pressed = false) {
      // One that was taken off the page is shut by the browser already, and still stands in the pile.
      if (!stack.includes(f)) return;
      while (stack.at(-1) !== f && stack.includes(f)) stack.at(-1).close(how);
      stack.splice(stack.indexOf(f), 1);
      if (pressed) closedAt = press;
      clearInterval(watch); grows?.(); grows = null; removeEventListener('scroll', follow, true); for (const on of [window, visualViewport]) on.removeEventListener('resize', follow);
      const now = deepActive(), mine = !now || now === document.body || inside(now, el);
      el.hidePopover();
      host.toggleAttribute('open', false);
      if (mine && focus !== 'none') { back?.focus?.(softly); came(); }
      onclose?.(how);
    },
  };
  const follow = (e) => { if (e.type === 'scroll' && inside(e.target, el)) return; if (lost()) f.close('outside'); else f.place(); };
  el.addEventListener('pointermove', (e) => { from ??= { x: e.clientX, y: e.clientY }; if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) travelled = true; });
  // A list is left by Tab, which goes on from where it was opened. Out of fields it
  // goes round inside, and leaves at the end.
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && focus === 'self') { f.close('outside'); return; }
    keeps(e, host);
  });
  if (focus === 'first') el.addEventListener('focusout', (e) => { if (e.relatedTarget && !inside(e.relatedTarget, el) && !(f.leaves && inside(e.relatedTarget, f.leaves)) && !isOver([...up(e.relatedTarget)], host) && !stack.slice(stack.indexOf(f) + 1).some((x) => inside(e.relatedTarget, x.el))) f.close('outside'); });
  return f;
}

// The line the keys are on. It has not the focus, so a screen reader is told.
let ids = 0;
export function aim(list, item, tellOn = list) {
  if (item?.getAttribute('aria-disabled') === 'true' && !item.hasAttribute('aria-description')) item = null;
  for (const el of list.querySelectorAll('.at')) if (el !== item) el.classList.remove('at');
  if (!item) { tellOn.removeAttribute('aria-activedescendant'); return; }
  item.classList.add('at'); item.id ||= `pro-${ids += 1}`;
  tellOn.setAttribute('aria-activedescendant', item.id);
  reveal(list, item);
}
