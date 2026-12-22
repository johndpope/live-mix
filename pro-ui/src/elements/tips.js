// The name of a thing, beside it, when the pointer rests there or the keys come to it, and
// the card it grows into while ⌥ is held. `data-pro-help="split"` says which entry of the
// book it is; without one `data-pro-tip="Split|Cuts the clip at the playhead|S"` is its name, what
// it does and its key. Help mode and Show me draw with the same card and the same ring.
import { sheet, base, esc, names } from '../core/element.js';
import { dress } from '../core/dress.js';
import { forFinger, onTop, seen } from '../core/float.js';
import { dragging } from '../core/gesture.js';
import { keyed, spell, typing, usesKey } from '../core/keys.js';
import { help, known, learn, pressedKey, told, untold } from '../core/help.js';
import { scrollerOf } from '../core/scroll.js';
import { tell } from '../core/text.js';
import { above, deepActive, deepest, front, inside } from '../core/tree.js';
import { stops } from './helpers.js';
import { about, aboutCss, bodyOf, cardOf, entryOn, inOne, isOff, isSeen, pathOf, seat, spoken, tipOf, untitled, wordsIn } from './about.js';
import { page } from '../page.js';
import './press.js';

const REST = 500, NEXT = 300, HELD = 400, LOOK = 100, EDGE = 8;
// What opens a menu when it is held has no tip then: `data-pro-menu`, a `pro-menu opens-on`, or a button with `more`.
const hasMenu = (path) => { const on = path.flatMap((n) => (n.nodeType === 1 || !n.querySelectorAll ? [] : [...n.querySelectorAll('pro-menu[opens-on]')])).map((m) => m.opensOn); return path.some((n) => n.more === true || n.dataset?.proMenu !== undefined || on.some((s) => n.matches?.(s))); };
const same = (a, b) => a && b && a.el === b.el && a.label === b.label;

// The `pro-help` of the page, where there is one: who has the agent, and who leaves the mode.
// `all` is what `tips` was told last: true, 'only' for the tips without the rest, or false.
export const desk = { host: null, mode: false, all: null };

// Who comes under the pointer, or to the focus. From one part to the next inside one shadow
// root nobody outside hears of it, so each root that it is in, and its own, is listened to
// while it is there, and no move of the pointer is heard. None of it is held here once it is gone.
function comes(type) {
  const who = new Set(), hear = (e) => {
    if (e === last?.deref()) return; last = new WeakRef(e); const el = e.composedPath()[0], now = [];
    for (let r = el.shadowRoot ?? el.getRootNode(); r instanceof ShadowRoot; r = r.host.getRootNode()) now.push(r);
    for (const r of roots.map((x) => x.deref())) if (r && !now.includes(r)) r.removeEventListener(type, hear);
    for (const r of now) r.addEventListener(type, hear);
    // What it is in is asked of the page: an event that stays in a root knows only that.
    roots = now.map((r) => new WeakRef(r)); const path = pathOf(el); for (const fn of who) fn(path, e);
  };
  let roots = [], last = null;
  return (fn) => {
    if (!who.size) document.addEventListener(type, hear); who.add(fn);
    return () => { who.delete(fn); if (who.size) return; document.removeEventListener(type, hear); for (const r of roots) r.deref()?.removeEventListener(type, hear); roots = []; };
  };
}
export const overs = comes('pointerover'), focuses = comes('focusin');

const css = sheet(`
  :host { pointer-events: none; } .tip, .card, .bar { overflow-wrap: break-word; border-radius: calc(var(--pro-radius) + 1px); box-shadow: var(--pro-shadow); font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); }
  .tip { max-width: min(240u, calc(100vw - 16px)); padding: 6u 8u; background: var(--pro-text); color: var(--pro-ground); } .tip b { font-weight: 600; } .tip kbd { font: var(--pro-label-size)/var(--pro-leading) var(--pro-figures); display: inline-block; margin-inline-start: 12u; } .tip kbd.lit { padding: 1px 4u; border-radius: var(--pro-radius); background: var(--pro-accent); color: var(--pro-on-accent); font-weight: 700; } .more { font-size: var(--pro-label-size); color: color-mix(in srgb, var(--pro-ground) 82%, var(--pro-text)); }
  .card { --pro-quiet-over: var(--pro-sunken); width: min(320u, calc(100vw - 16px)); max-height: calc(var(--pro-seen-height) - 16px); overflow: auto; padding: 12u; background: var(--pro-raised); color: var(--pro-text); box-shadow: var(--pro-shadow), 0 0 0 1px var(--pro-edge); } .card, .bar { animation: come .12s ease-out; } @keyframes come { from { opacity: 0; } }
  .stays, .bar { pointer-events: auto; } .foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8u; margin-top: 10u; } .foot p { flex: 1 0 100%; margin: 0; } .down { width: min(560px, calc(100vw - 16px)); } .down.side { width: min(320u, calc(50vw - 28px)); }
  .bar { display: flex; align-items: center; gap: 12u; padding: 6u 6u 6u 12u; background: var(--pro-text); color: var(--pro-ground); max-width: calc(100vw - 16px); } .bar button { flex: none; min-height: max(var(--pro-row), var(--pro-least)); padding: 0 10u; border-radius: var(--pro-radius); box-shadow: inset 0 0 0 1px currentColor; font-weight: 600; } .bar button:focus-visible { outline-color: var(--pro-ground); outline-offset: -3px; }
  @media (forced-colors: active) { .tip, .card, .bar { border: 1px solid CanvasText; } }
`);
// Over everything, with a root of its own, so that no reset and no rule of an app reaches it.
const pane = () => { const el = document.createElement('div'); el.popover = 'manual'; el.style.cssText = 'position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;width:auto;height:auto'; el.attachShadow({ mode: 'open' }).adoptedStyleSheets = [base, aboutCss, css]; return el; };
// What is in a dialog or a menu is explained inside it: outside, a dialog takes the presses
// away and a menu closes at one.
const homeOf = (el) => { const n = pathOf(el ?? deepActive()).find((x) => x.matches?.('dialog:modal, .float, [popover]:popover-open')); return n?.shadowRoot ?? n ?? front() ?? document.body; };
// The line of hints, where one is drawn.
const hintsOn = () => [...document.querySelectorAll('pro-hints')].find((el) => el.checkVisibility());
// What is seen of a thing: less what is scrolled out of the window, or of what it lies in.
const drawnOf = (thing) => { const el = bodyOf(thing), r = el.getBoundingClientRect(); return r.width || r.height ? el : stops(el)[0] ?? el; };
export function boxOf(thing) {
  const el = drawnOf(thing); let { left, top, right, bottom } = el.getBoundingClientRect();
  for (let s = scrollerOf(above(el)); s && s !== document.documentElement; s = scrollerOf(above(s))) { const r = s.getBoundingClientRect(); left = Math.max(left, r.left); top = Math.max(top, r.top); right = Math.min(right, r.right); bottom = Math.min(bottom, r.bottom); }
  left = Math.max(left, 0); top = Math.max(top, 0); right = Math.min(right, innerWidth); bottom = Math.min(bottom, innerHeight);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}
// The same with the list or the menu of it that is open under the pointer: its card stands beside that, and not over its lines.
const withList = (el, path = []) => {
  const all = [boxOf(el), ...path.slice(0, Math.max(0, path.indexOf(el))).filter((n) => n.matches?.(':popover-open')).map((n) => n.getBoundingClientRect())], [left, top] = ['left', 'top'].map((k) => Math.min(...all.map((r) => r[k]))), [right, bottom] = ['right', 'bottom'].map((k) => Math.max(...all.map((r) => r[k])));
  return { left, top, right, bottom, width: right - left, height: bottom - top, more: all.length > 1 };
};
const across = (x, y, w, h, r) => Math.max(0, Math.min(x + w, r.right) - Math.max(x, r.left)) * Math.max(0, Math.min(y + h, r.bottom) - Math.max(y, r.top));
// Tells when a thing changes its size or its place, or goes, and does nothing in between.
function stirs(el, fn) {
  let eye = null; const steps = Array.from({ length: 101 }, (_, i) => i / 100), look = () => {
    // The window is cut down to where it stands, so that each step of it is a step out of sight.
    eye?.disconnect(); let first = true; const r = el.getBoundingClientRect(), cut = [r.top, innerWidth - r.right, innerHeight - r.bottom, r.left].map((n) => `${-Math.floor(n)}px`).join(' ');
    eye = new IntersectionObserver(() => { if (first) { first = false; return; } fn(); look(); }, { root: document, rootMargin: cut, threshold: steps }); eye.observe(el);
  }, size = new ResizeObserver(() => { fn(); look(); }); size.observe(el); return () => { size.disconnect(); eye?.disconnect(); };
}
// Beside the thing: under it, over it, to a side, and where it fills the window in the
// corner that hides the least of it, away from the pointer. Never over it while it can be.
// Of a line of a menu to the side, since the next lines are under it.
function spot(box, w, h, r, x, up, gap, side) {
  const L = box.left + EDGE, T = box.top + EDGE, R = box.right - w - EDGE, B = box.bottom - h - EDGE, a = Math.max(L, Math.min(x - w / 2, R)), b = Math.max(T, Math.min(r.top + r.height / 2 - h / 2, B)), near_ = EDGE / 2;
  const ways = [[a, r.bottom + gap], [a, r.top - gap - h], [r.right + gap, b], [r.left - gap - w, b]]; if (up) ways.unshift(ways.splice(1, 1)[0]); if (side) ways.unshift(...ways.splice(2, 2));
  return ways.find(([l, t]) => l >= L - near_ && t >= T - near_ && l <= R + near_ && t <= B + near_)
    ?? [[L, T], [R, T], [L, B], [R, B]].map(([l, t]) => [Math.max(L, l), Math.max(T, t)]).sort((m, n) => across(...m, w, h, r) - across(...n, w, h, r) || Math.abs(n[0] + w / 2 - x) - Math.abs(m[0] + w / 2 - x))[0];
}

let near = null, shown = null, bar = null; // The tip or the card at the pointer, what Show me put up, and the bar of the mode.
let at = null, byKey = false, rest = 0, last = -NEXT, pressed = null, finger = false, from = null, alone = 0, alt = false, flip = false;
let lay = null, waits = null, brought = false, down = false, began = null, beganAt = 0; // Where the mouse was heard of last, who waits for it to move, whether the page was changed under it to show a thing, whether it is down, and what it went down on and when.
// The sheet of the help and the line of hints need no help over them, only what is in them.
const within = (path) => { const i = path.findIndex((n) => /^pro-(help|hints)$/.test(n.localName)); return i < 0 ? path : path.slice(0, i); };
export const ours = (path) => [near.el, shown.el, bar].some((x) => path.includes(x));

// One card with its ring. `up` is what it says: { it, path, by, x, full, kept, ring, down, foot }.
class Card {
  up = null; el = pane();
  ring = Object.assign(document.createElement('div'), { popover: 'manual', className: 'pro-ring' });
  constructor() {
    this.ring.style.cssText = 'forced-color-adjust:none;position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;pointer-events:none;overflow:visible;border-radius:calc(var(--pro-radius) + 2px);outline:2px solid var(--pro-accent);box-shadow:0 0 0 3px var(--pro-ground)';
    this.el.shadowRoot.addEventListener('click', press);
  }
  put(up) {
    const home = homeOf(up.it.el), stand = (n) => { if (n.parentNode !== home) home.append(n); dress(n, up.it.el); if (!n.matches(':popover-open')) n.showPopover(); };
    if (this.up) this.back(); this.unwatch?.(); this.unwatch = up.it.el && this.watch(up);
    this.up = up; this.html = this.at = ''; this.gone = 0;
    if (up.ring) stand(this.ring); else this.ring.remove();
    this.draw(); stand(this.el); this.place();
  }
  draw() {
    const { it, full, kept, down, foot = '', text = '', first } = this.up, root = this.el.shadowRoot;
    const html = full ? `<div class="card${kept ? ' stays' : ''}${down ? ' down' : ''}">${text ? `<p class="said">${esc(text)}</p>` : ''}${cardOf(it, { finger: down || undefined, first })}${kept ? `<div class="foot">${foot}</div>` : ''}</div>` : short(this.up);
    if (html === this.html || root.activeElement) return false;
    this.html = root.innerHTML = html;
    this.el.setAttribute('role', kept ? 'group' : 'tooltip'); if (kept) this.el.setAttribute('aria-label', it.label); else this.el.removeAttribute('aria-label');
    return true;
  }
  place() {
    const { it: { el }, path, down, x, ring } = this.up, { style } = this.el, box = seen(this.el), r = el && boxOf(el), all = el && withList(el, path), side = (is) => this.el.shadowRoot.firstElementChild.classList.toggle('side', is); if (down) side(false);
    const { offsetWidth: w, offsetHeight: h } = this.el;
    if (r) Object.assign(this.ring.style, { left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
    let left = Math.max(box.left + EDGE, (box.left + box.right - w) / 2), top = Math.max(box.top + EDGE, innerHeight * 0.12), foot = false;
    // For a thumb it stands at the foot of the screen, else right over the thing or at the top, where it covers less of it.
    if (down) { if (r) top = Math.max(box.top + EDGE, r.top - h - 12); foot = !r || across(0, box.bottom - h - 24, innerWidth, innerHeight, r) <= across(0, top, innerWidth, h, r);
      // Where it is over the thing at both, as on a phone on its side, it takes less than half of the width and stands beside it.
      const over = r && innerWidth > 560 ? across(left, foot ? box.bottom - h - EDGE : top, w, h, r) : 0; if (over) { side(true); const { offsetWidth: W, offsetHeight: H } = this.el, to = spot(box, W, H, r, r.left + r.width / 2, true, 12, true); if (across(...to, W, H, r) < over) { [left, top] = to; foot = false; } else side(false); }
    } else if (r) [left, top] = spot(box, w, h, all, r.width > w * 1.5 && x !== undefined ? x : r.left + r.width / 2, finger, ring ? 10 : 6, el.localName === 'pro-item' || all.more);
    style.left = `${left}px`; style.bottom = foot ? `calc(var(--pro-safe-bottom) + ${EDGE}px)` : 'auto'; style.top = foot ? 'auto' : `${top}px`; standBar();
  }
  // A card says what its thing says now, and looks for that. A tip has only to stand by it.
  watch({ full, it: { el } }) { const fn = () => this.follow(); if (!full) return stirs(drawnOf(el), fn); const n = setInterval(fn, 100); return () => clearInterval(n); }
  // It goes with the thing, frame by frame while that moves, says what the thing says now,
  // and leaves when it leaves.
  follow() {
    const { it: { el }, path, full } = this.up ?? { it: {} }; if (!el) return;
    const r = el.isConnected && boxOf(el), now = r && r.width > 0 && r.height > 0 ? [r.left, r.top, r.width, r.height].join() : '';
    this.gone = now ? 0 : this.gone + 1; if (!el.isConnected || this.gone > (full ? 2 : 0)) { this.hide(); return; }
    const it = full && path && about(path), anew = same(it, this.up.it) && this.draw(Object.assign(this.up.it, it));
    if (!now || (!anew && now === this.at)) return;
    if (now !== this.at) requestAnimationFrame(() => this.follow()); this.at = now; this.place();
  }
  // Whether it still stands: a page that was put in place of this one took a card alone with it.
  get stands() { if (this.up && !this.el.isConnected) this.hide(); return this.up; }
  // The focus goes from its buttons back to where it was, or to the thing, and is never kept in it.
  back() { if (!this.el.shadowRoot.activeElement) return; const { was, it } = this.up; (was?.isConnected && was !== document.body ? was : it.el)?.focus?.({ preventScroll: true }); if (this.el.shadowRoot.activeElement) deepActive().blur(); }
  hide() { const { up } = this; if (!up) return; this.back(); this.up = null; this.unwatch?.(); this.unwatch = null; this.el.remove(); this.ring.remove(); last = performance.now(); up.gone?.(); standBar(); }
  // Tab goes once into the buttons of a card that is kept, along them, and out to where it was.
  tab(e) {
    const all = stops(this.el), i = all.indexOf(deepActive()), to = all[i < 0 ? 0 : i + (e.shiftKey ? -1 : 1)];
    if (i < 0) { if (e.shiftKey || this.up.been || !to) return; this.up.was = deepActive(); }
    if (to) to.focus(); else { this.up.been = true; this.back(); }
    e.preventDefault(); e.stopImmediatePropagation();
  }
}
// The tip itself: the name, its key, and one line more until it is known. A key that the
// person has not found by themselves stands out in it, now and then.
const short = ({ it, more, lit }) => `<div class="tip"><b>${esc(it.label)}</b>${it.keys ? ` <kbd${lit ? ' class="lit"' : ''}>${esc(spell(it.keys))}</kbd>` : ''}${it.tip ? `<div>${esc(it.tip)}</div>` : ''}${lit ? '<div class="more">This key does it too</div>' : more ? `<div class="more">${keyed('Hold ⌥ for more')}</div>` : ''}</div>`;

// The pause before a tip begins again while the pointer moves, so that it comes where the
// pointer came to rest. A move is heard only in that pause, and one in each look of 100 ms.
let again = null;
const unrest = () => { clearTimeout(rest); if (again) window.removeEventListener('pointermove', again, true); again = null; };
function pause(here, ms) {
  unrest(); if (here.by === 'focus' || !ms) { rest = setTimeout(() => tipAt(here), ms); return; }
  rest = setTimeout(() => {
    again = (e) => { heard(e); here.x = e.clientX; if (at) at.x = e.clientX; pause(here, ms); }; window.addEventListener('pointermove', again, { capture: true, passive: true });
    rest = setTimeout(() => { unrest(); tipAt(here); }, ms - LOOK);
  }, LOOK);
}
const stopTip = () => { unrest(); clearTimeout(alone); near.hide(); };
// There is one card at a time: what is pointed at takes the place of what was shown. A card
// that stands alone stays, since a person may be doing what it says to do first, unless both
// would stand at the foot, for a thumb.
const stand = (up) => { if (shown.up && (shown.up.it.el || (shown.up.down && up.down))) shown.hide(); near.put(up); };
function tipAt({ path, by, x }) {
  const found = tipOf(path); if (!found?.el.isConnected || dragging()) return;
  // Only of what has more to say, and to who has a key to hold.
  const all = about(path, found), lit = !finger && !hintsOn() && all.id && untold(all.id); if (lit) told(all.id);
  stand({ it: { ...found, tip: found.says || found.what }, path, by, x, lit, more: desk.all === true && !finger && (by === 'focus' || !forFinger(found.el)) && !known() && (all.id || all.what !== found.what) });
}
// The buttons of a card that is kept, the one that is meant most at the end.
const closes = '<pro-button data-do="close">Close</pro-button>', ends = '<pro-button data-do="done">Done</pro-button>';
const footWith = (last) => `${desk.host?.agent && desk.host.agentWhy ? `<p class="quiet">${esc(desk.host.agentWhy)}</p>` : ''}${desk.host?.agent ? `<pro-button kind="quiet" data-do="agent"${desk.host.agentWhy ? ` disabled why="${esc(desk.host.agentWhy)}"` : ''}>Ask the agent</pro-button>` : ''}${last}`;
function cardAt({ path, by, x }, more = {}) {
  const it = about(path); if (!it?.el.isConnected || dragging() || (!desk.mode && !it.what && !it.why && !it.gestures(finger).length)) return false;
  const foot = desk.mode && finger; stand({ it, path, by, x, full: true, ring: desk.mode, down: foot, kept: foot, foot: footWith(foot ? ends : closes), ...more }); return true;
}
// What is asked about: what came last under the pointer, or to the focus by a key.
const asked = () => { const el = deepActive(), on = at?.on.deref(), focus = el && el !== document.body && { path: pathOf(el), by: 'focus' }, under = on?.isConnected && { path: within(pathOf(on)), by: at.by, x: at.x }; return (byKey ? [focus, under] : [under, focus]).filter((x) => x?.path?.length); };
const explain = (more) => asked().some((x) => cardAt(x, more));

// The pointer, or the focus, is on something else.
const under = (path, x) => { at = path.length ? { on: new WeakRef(path[0]), by: 'pointer', x } : null; };
function meet(here) {
  const path = here.path = within(here.path); byKey = here.by === 'focus'; if (!byKey) under(path, here.x);
  if (near.up?.kept) return;
  unrest(); if (shown.up && path.includes(shown.up.it.el)) { near.hide(); return; }
  if (pressed && !path.includes(pressed.deref())) pressed = null;
  if (pressed || dragging()) { near.hide(); return; }
  // It is the same thing while the pointer goes from part to part of it.
  if (near.up && same(desk.mode ? about(path) : tipOf(path), near.up.it)) { near.up.path = path; near.place(); return; }
  if (desk.mode) { finger = false; if (!cardAt(here)) near.hide(); return; }
  if (alt && near.up?.grown && cardAt(here, { grown: true })) return;
  near.hide(); if (!byKey) finger = false; pause(here, performance.now() - last < NEXT ? 0 : REST);
}
// What comes under a pointer that lies still, as a sheet closes or a list scrolls, is not
// pointed at until the pointer moves on it. That move is heard only while it is waited for.
// After a finger the browser tells of a mouse as well, that nobody may hold.
const heard = (e) => { if (e.pointerType !== 'touch') lay = { x: e.clientX, y: e.clientY }; }, still = (e) => lay?.x === e.clientX && lay.y === e.clientY;
const unwait = () => { if (waits) window.removeEventListener('pointermove', waits, true); waits = null; };
function waitMove() {
  unwait(); waits = (m) => { if (m.pointerType === 'touch' || still(m)) return; unwait(); heard(m); brought = false; const now = pathOf(m.composedPath()[0]); if (!ours(now)) meet({ path: now, by: 'pointer', x: m.clientX }); };
  window.addEventListener('pointermove', waits, { capture: true, passive: true });
}
function over(path, e) {
  if (e.pointerType === 'touch' || ours(path)) return;
  if (!e.buttons) down = false; const lies = waits ? still(e) : finger || brought || still(e); unwait(); heard(e);
  if (!lies) { brought = false; meet({ path, by: 'pointer', x: e.clientX }); return; }
  under(within(path), e.clientX); unrest(); if (near.up?.by === 'pointer' && !near.up.kept && !path.includes(near.up.it.el)) near.hide();
  waitMove();
}
// What has the focus says what it is to a screen reader, unless it has words of its own.
let unsay = null;
function describe(path) {
  unsay?.(); unsay = null; const el = path[0]; if (el.hasAttribute('aria-description') || el.hasAttribute('aria-describedby')) return;
  const it = about(within(path)), text = it && (it.el === el || stops(it.el).length < 2) ? spoken(it, el.getAttribute('aria-label') || el.labels?.[0]?.textContent || wordsIn(el) || wordsIn(it.el)) : ''; if (!text) return;
  el.setAttribute('aria-description', text); unsay = () => { if (el.getAttribute('aria-description') === text) el.removeAttribute('aria-description'); };
}

// Help mode. With a mouse a press still presses. A finger can not hover, so there a tap
// explains and works nothing: what it does is stopped before anyone hears of it. Only what
// turned the mode on is still pressed, and so turns it off.
let opener = null;
const justPressed = () => { const el = performance.now() - beganAt < 1000 && began?.deref(); return el ? new WeakRef(pathOf(el).find((n) => names[n.localName] || n.matches?.('button, [role=button], label')) ?? el) : null; };
const TOUCH = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick', 'contextmenu'];
function stop(e) {
  const path = pathOf(e.composedPath()[0]); if (e.type === 'pointerdown') { finger = e.pointerType === 'touch'; from = { x: e.clientX, y: e.clientY }; }
  if (!finger || ours(path) || path.includes(opener?.deref())) return;
  e.stopImmediatePropagation(); if (e.cancelable && !/^(pointer|touchstart)/.test(e.type)) e.preventDefault();
  if (e.type !== 'pointerup' || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10) return;
  near.hide(); if (cardAt({ path, by: 'pointer' })) { const { label, why, what } = near.up.it; tell(inOne(label, why, what)); }
}
export function setMode(on) {
  on &&= desk.all === true; if (desk.mode === on) return; desk.mode = on; opener = on ? justPressed() : null; stopTip(); pressed = null; flip = false; finger ||= forFinger();
  for (const t of TOUCH) window[on ? 'addEventListener' : 'removeEventListener'](t, stop, { capture: true, passive: false });
  bar?.remove(); if (!on) { bar = null; tell('Help mode is off.'); return; } if (shown.up && (shown.up.it.el || finger)) shown.hide();
  const words = finger ? 'Tap what you want explained.' : keyed('Point at what you want explained. ⌥ keeps its card.');
  bar = pane(); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Help'); bar.shadowRoot.innerHTML = `<div class="bar"><span>${words}</span><button data-do="done">Done</button></div>`; bar.shadowRoot.addEventListener('click', press);
  standBar(); tell(`${words} Escape ends it.`); if (!finger) explain();
}
// The bar gives way to a card at the foot, stands over the line of hints, and goes to the
// other end from what lies under it. It goes into a dialog that has the page to itself.
function standBar() {
  if (!desk.mode || !bar) return; const home = front() ?? document.body; if (bar.parentNode !== home) { home.append(bar); dress(bar, deepActive()); } if (!bar.matches(':popover-open')) bar.showPopover(); const cards = [near, shown].filter((c) => c.up), { style, offsetWidth: w, offsetHeight: h } = bar, box = seen(bar), x = (box.left + box.right - w) / 2;
  const line = document.querySelector('pro-hints')?.getBoundingClientRect(), over = line?.height && line.bottom > innerHeight - 20 && line.top < innerHeight ? innerHeight - line.top : 0, ends_ = [Math.min(innerHeight - over, box.bottom) - h - 12, box.top + 12];
  const full = cards.flatMap((c) => [c.el.getBoundingClientRect(), c.up.it.el && boxOf(c.up.it.el)]).filter(Boolean), top = (flip ? ends_.reverse() : ends_).find((y) => !full.some((r) => across(x, y - 6, w, h + 12, r))) === box.top + 12; style.visibility = near.up?.down ? 'hidden' : '';
  style.left = `${x}px`; style.top = top ? 'calc(var(--pro-safe-top) + 12px)' : 'auto'; style.bottom = top ? 'auto' : `calc(max(${over}px, var(--pro-safe-bottom)) + 12px)`;
}
// What lies under the card of a finger, or under the bar, is reached by a press on it: the
// card goes, and the bar stands at the other end.
function press(e) {
  const does = e.composedPath().find((n) => n.dataset?.do)?.dataset.do, el = e.currentTarget.host, card = el === shown.el ? shown : near;
  if (!does) { if (el === bar) { flip = !flip; if (!near.up?.kept) near.hide(); standBar(); } else if (card.up.down) card.hide(); return; }
  if (does === 'agent') { if (desk.host.agentWhy) return; const { it } = card.up; card.hide(); desk.host.askAgent(it); return; }
  card.hide(); if (does === 'done') desk.host.turn(false);
}
// Before a thing is shown, nothing of the help stands over it.
export const clear = () => { shown.hide(); stopTip(); brought = true; };
// Show me: the card beside the thing, with its ring, for eight seconds, until it is pressed
// or until Escape. With no thing there the card stands alone, and stays.
export function point(it, el, text, whole) {
  clear(); const end = el && setTimeout(() => shown.hide(), 8000), away = (e) => { if (e.composedPath().includes(el)) shown.hide(); };
  shown.put({ it: { ...it, el }, path: el && pathOf(el), full: true, ring: Boolean(el), text, first: !el || (whole && it.first), kept: !el, down: finger, foot: footWith(closes), gone: () => { clearTimeout(end); window.removeEventListener('pointerdown', away, true); } });
  if (el) window.addEventListener('pointerdown', away, true); tell(inOne(text || it.label, !el && it.first, it.where, text ? '' : it.what ?? it.how));
}

// A key counts for the entry that has it once somebody took the press, and only where its
// thing is there to be worked: of several with one key, for the one nearest to the focus.
// A press of the pointer may be heard before the time to ask who took it, and asks itself.
let owed = null;
const settle = () => { const fn = owed; owed = null; fn?.(); };
function byIts(e) {
  const el = deepActive(), ids = pressedKey(e); if (!ids.length || usesKey(e, el)) return;
  const all = ids.map((id) => ({ id, el: seat(id) })).filter((x) => x.el && isSeen(x.el) && !isOff(x.el) && !x.el.closest('[inert]')), around = pathOf(el), far = all.map((x) => around.findIndex((n) => inside(x.el, n))), mine = all.filter((x, i) => far[i] === Math.min(...far));
  settle(); owed = () => { if (e.defaultPrevented) for (const x of mine) learn(x.id, 'key'); }; if (mine.length) setTimeout(settle);
}

// Without the tips the browser would show, in its own way, the names that our parts have for them. It is given none, also
// where one is drawn anew under the pointer. A name of the app's own, in a shadow root of its own too, stays the browser's.
const unnamed = (n) => { const ours = Boolean(names[n.getRootNode().host?.localName]); if (ours) untitled(n); return ours; }, eye = page && new MutationObserver((all) => { for (const { target } of all) unnamed(target); });
const unname = (path) => { eye.disconnect(); for (const n of path) if (n.nodeType === 1 && unnamed(n)) eye.observe(n, { attributeFilter: ['title'] }); };
// Before anyone said how, all of it is there.
export const begin = () => { if (desk.all === null) tips(); };
let going = null, bare = null;
export function tips(how = true) {
  how = how === 'only' || how === false ? how : true; if (!page || how === desk.all) return; near ??= new Card(); shown ??= new Card(); clear();
  // Who is in Help mode leaves it, and what `pro-help` has for a key is the app's again.
  if (how !== true) desk.host?.turn(false); desk.all = how; desk.host?.close(null, 'outside'); desk.host?.draw();
  // Without any of it nothing is heard but what comes under the pointer.
  if (how) { bare?.(); bare = null; eye.disconnect(); if (!going) start(); } else { going?.abort(); going = null; unwait(); unsay?.(); unsay = at = null; bare = overs(unname); }
}
function start() {
  going = new AbortController(); const { signal } = going, first = { capture: true, signal }, here = (fn, sign) => signal.addEventListener('abort', fn(sign));
  const hear = (type, fn) => window.addEventListener(type, fn, { capture: true, passive: true, signal }), free = () => !desk.mode && !near.up?.kept;
  here(overs, (path, e) => { standBar(); over(path, e); });
  document.addEventListener('pointerout', (e) => { if (e.relatedTarget) return; at = null; unrest(); unwait(); if (near.up?.by === 'pointer' && !near.up.kept) near.hide(); }, { signal });
  // A finger explains what it taps, and not where the focus happens to be. A press that gives the focus asks nothing, nor does a page that puts it in a field, which has its ring however the focus came.
  let keysLast = false;
  here(focuses, (path) => { standBar(); if (ours(path)) return; describe(path); if (!down && path[0].matches(':focus-visible') && (keysLast || !typing(path[0])) && !(desk.mode && finger)) meet({ path, by: 'focus' }); });
  for (const t of ['close', 'closed']) hear(t, () => { if (desk.mode) setTimeout(standBar); });
  hear('focusout', () => { unsay?.(); unsay = null; if (free() || (near.up?.by === 'focus' && !near.up.kept)) stopTip(); });
  hear('wheel', () => { if (free()) stopTip(); });
  for (const t of ['scroll', 'resize']) hear(t, () => { for (const c of [near, shown]) if (c.up) c.place(); standBar(); });
  // A card that is kept goes with a press that is neither on it nor on its thing.
  hear('pointerdown', (e) => { const path = e.composedPath(); heard(e); down = true; keysLast = false; began = new WeakRef(path[0]); beganAt = performance.now(); if (ours(path)) return; clearTimeout(alone); alt = false; if (!near.up?.kept || !(near.up.down || path.includes(near.up.it.el))) stopTip(); });
  for (const t of ['pointerup', 'pointercancel']) hear(t, (e) => { heard(e); down = false; });

  // ⌥ by itself: any other key, or a press, is something else.
  const let_ = () => { clearTimeout(alone); const { up } = near; if (!up?.grown) return false; if (up.tip && up.it.el.isConnected) near.put({ ...up.tip, more: up.tip.more && !known() }); else near.hide(); return true; };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Alt') {
      if (e.repeat || desk.all !== true) return; alt = !e.metaKey && !e.ctrlKey && !e.shiftKey && !dragging() && !down; const { up } = near; if (!alt || desk.mode || up?.kept) return;
      if (!up) { unrest(); alone = setTimeout(() => { if (explain({ grown: true })) known(1); }, HELD); return; }
      e.preventDefault(); if (cardAt(up, { grown: true, tip: up })) known(1); return;
    }
    alt = false; began = null; keysLast = true; if (e.key === 'Tab') finger = false; clearTimeout(alone); const kept = [shown, near].find((c) => c.stands?.kept);
    if (kept && e.key === 'Tab') { kept.tab(e); return; }
    // One Tab after Show me goes to what it shows, and from there on as always.
    if (e.key === 'Tab' && !e.shiftKey && shown.up && !shown.up.been) { shown.up.been = true; const { el } = shown.up.it, was = deepActive(); if (!pathOf(was).includes(el)) (stops(el)[0] ?? el).focus(); if (deepActive() !== was) { e.preventDefault(); e.stopImmediatePropagation(); return; } }
    if (e.key === 'Escape' && desk.mode && !dragging() && !e.isComposing) { e.preventDefault(); e.stopImmediatePropagation(); desk.host.turn(false); return; }
    if (free()) stopTip();
    if (!e.repeat && !['Shift', 'Control', 'Meta'].includes(e.key) && (e.metaKey || e.ctrlKey || !typing(deepActive()))) byIts(e);
  }, first);
  window.addEventListener('keyup', (e) => {
    if (e.key !== 'Alt') return; const { up } = near; if (let_()) e.preventDefault();
    // In Help mode it keeps the card, which then has its buttons, and lets it go.
    else if (alt && desk.mode && up) { e.preventDefault(); if (!up.kept) { near.put({ ...up, kept: true }); tell('Card kept. Tab goes to its buttons.'); } else { near.hide(); if (!up.down) explain(); } } alt = false;
  }, first);
  // Who is in another window asks nothing here. What lies under the pointer is pointed at again when that moves.
  window.addEventListener('blur', () => { alt = false; if (!near.up?.kept) stopTip(); waitMove(); }, { signal });
  onTop.escape = () => { const c = [shown, near].find((x) => x.stands && (x.up.kept || x === shown)); c?.hide(); return Boolean(c); }; signal.addEventListener('abort', () => { onTop.escape = () => false; });

  // A finger that holds still on a thing with no menu reads its name, and then does not press it.
  document.addEventListener('pointerdown', (e) => {
    const path = pathOf(e.composedPath()[0]); if (ours(path)) return;
    finger = e.pointerType === 'touch'; const found = tipOf(path); pressed = new WeakRef(found?.el ?? path[0]); if (!finger || !found || !e.isPrimary || hasMenu(path)) return;
    // What ends the hold: the finger that goes, or a second one, which makes it another gesture.
    const ENDS = ['pointerup', 'pointercancel', 'pointerdown']; let timer = 0; const no = (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); }, all = [['contextmenu', no], ['click', no]];
    // A finger that moves does something, and wants no name over it.
    const moved = (ev) => { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8) stopTip(); }, up = () => {
      clearTimeout(timer); unrest(); near.hide(); window.removeEventListener('pointermove', moved, true); for (const t of ENDS) window.removeEventListener(t, up, true);
      setTimeout(() => { for (const x of all) window.removeEventListener(...x, true); }, 60);
    };
    window.addEventListener('pointermove', moved, true); for (const t of ENDS) window.addEventListener(t, up, true);
    // After the others have heard of the press, so that a menu of theirs is there first.
    timer = setTimeout(() => { timer = rest = setTimeout(() => { tipAt({ path, by: 'pointer' }); if (near.up) for (const x of all) window.addEventListener(...x, true); }, HELD); });
  }, { signal });

  // What was pressed or changed was tried, and with the pointer often enough its key is told, once.
  const did = (e) => {
    if (e.detail > 0) settle();
    // What holds the pointer tells of it for what the pointer went down on: a timeline for a clip.
    const path = pathOf(e.composedPath()[0]), first = began?.deref(), start = first?.isConnected ? pathOf(first) : [], met = new Set();
    for (const p of start.includes(path[0]) && start[0] !== path[0] ? [start, path] : [path]) {
      // A button in a panel that has an entry is a try of the panel, but its key is not the panel's.
      const on = entryOn(p), own = on && stops(on.el).length < 2, id = on?.entry.id ?? p.find((n) => n.dataset?.proHelp)?.dataset.proHelp; if (!id || met.has(id)) continue; met.add(id);
      if (p !== path && e.type === 'click' && !(on && inside(deepest(e.clientX, e.clientY), on.el))) continue;
      const click = own && e.type === 'click' && e.detail > 0 && !finger; learn(id, click ? 'pointer' : ''); const line = click && hintsOn(), it = line && untold(id);
      if (it) { told(id); line.news(`${it.label} has a key: ${spell(it.keys)}`); }
    }
  };
  hear('click', did); hear('change', did);
  window.addEventListener('click', (e) => { const el = !e.defaultPrevented && e.composedPath().find((n) => n.dataset?.proAsk !== undefined); if (el) help.ask(el.dataset.proAsk); }, { signal });
}
