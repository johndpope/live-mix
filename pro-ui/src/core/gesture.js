// The one place a pointer is followed. Every control drags through `drag`, so
// they all obey the same few rules:
//
//   with a mouse or a trackpad           with a finger or a pencil
//   Shift            fine, 10× slower    a second finger, or the finger pulled away from the line
//   ⌘ or Ctrl        free, no snapping   the app's own Snap switch
//   Escape           puts everything back
//   a small movement is still a click    a tap
//   a double click, or an option click   a double tap
//   a right click                        held still, then let go
//   one drag is one `change`, and so one undo

import { up } from './tree.js';

export const FINE = 0.1;
const SLOP = 3, FINGER = 8; // A finger never lies as still as a mouse.
const HOLD = 400; // Milliseconds after which a finger that lies still has taken hold.
const TWICE = 400; // Milliseconds between the two clicks of a double click.
// Pulled this far away from a line, a finger moves what is on it so much slower.
const AWAY = [[180, FINE, 'fine'], [120, 0.25, 'quarter speed'], [60, 0.5, 'half speed']];
const browser = typeof window !== 'undefined';
export const MAC = browser && /Mac|iPhone|iPad/.test(navigator.platform);
export const mod = (e) => (MAC ? e.metaKey : e.ctrlKey);
// These work on what has the focus, which is what is in the hand. The hand alone has it until it lets go.
const WORKS = /^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Home|End|Delete|Backspace|Enter|Tab)$/;
let current = null, doubled = null, aside = null;

// With an element: whether it is that one, or something in it, that is in the hand.
export const dragging = (host) => current !== null && (!host || host.contains(current.el) || Boolean(host.shadowRoot?.contains(current.el)));
// The click a browser sends after a drag presses nothing. After one that was put back
// the button is still down, so it comes when that is let go of.
export const noClick = (down, window = globalThis.window) => {
  const once = { capture: true, once: true }, off = () => window.removeEventListener('click', no, true);
  const no = (e) => { if (!e.detail) return; off(); e.preventDefault(); e.stopImmediatePropagation(); };
  window.addEventListener('click', no, true);
  if (!down) { setTimeout(off); return; }
  window.addEventListener('pointerup', () => setTimeout(off), once); window.addEventListener('pointerdown', off, once);
};
// What a tap did may have put another button under the finger, and the click a browser
// sends after it is not meant for that one.
const strange = (path, window) => {
  const own = new Set(path), off = () => window.removeEventListener('click', no, true);
  const no = (e) => { off(); if (!e.composedPath().some((n) => n.matches?.('button, a, input, [role=button]') && !own.has(n))) return; e.preventDefault(); e.stopImmediatePropagation(); };
  window.addEventListener('click', no, true); window.addEventListener('pointerdown', off, { capture: true, once: true }); setTimeout(off, TWICE);
};
// Nor does the right button that put a drag back open a menu.
const noMenu = (window) => {
  const no = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  window.addEventListener('contextmenu', no, true);
  window.addEventListener('pointerup', () => setTimeout(() => window.removeEventListener('contextmenu', no, true)), { capture: true, once: true });
};
// Ends a drag inside this element, where it is.
export const letGo = (host) => { if (dragging(host)) current.letGo(); };

// `axis`   'x' or 'y': the only way it moves, so the other way makes it finer.
// `swipe`  what a finger that has not held still leaves to the page to scroll:
//          'x', 'y', 'both' or null, or a function that says so. The element's
//          `touch-action` has to say the same.
// `taken`  is called when a finger that lies still has taken hold.
// `for`    whose hand it is: that element says `grab` as it begins and `release` as it ends.
// `option` whether an option click is a double click here, which it is unless this says no.
// `g.copy` is ⌥ held: what is moved stays, and a copy goes along.
// `g.aside()` says that this finger only holds something down, and leaves the next one free.
// What comes back takes it off the element again. What is in the hand then goes on to its end.
const marked = (n) => n.nodeType === 1 && (n.dataset?.grip !== undefined || n.dataset?.trim || n.localName.includes('-'));
const ITS_OWN = '[draggable=true], input, textarea, select, [contenteditable]'; // What the browser drags or selects in by right.
// The last click on each element, and what lies still on it, are kept by the element: an app may take a
// gesture off and put it on anew between two clicks, as React does with what a `ref` gives back.
const clicks = new WeakMap(), lying = new WeakMap();
export function drag(el, { start, move, end, cancel, click, double, option, taken, slop = SLOP, button = 0, axis, swipe, for: who }) {
  const on = new AbortController();
  // What a press is on: a part that is marked, or the nearest element of ours. On a plain
  // element of the page that is looked for in it alone, and where there is none it is that one.
  const partOf = (e) => { const path = e.composedPath(); return (el.getRootNode() === document ? path.slice(0, path.indexOf(el) + 1) : path).find(marked) ?? el; };
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== button || !(e.isPrimary || aside) || current || pair) return;
    if (MAC && e.ctrlKey && button === 0 && e.pointerType === 'mouse') return; // The right button of a Mac with one.
    const part = partOf(e);
    // What a double click took away has left another thing under the pointer.
    if (doubled && e.timeStamp - doubled.t < 500 && Math.hypot(e.clientX - doubled.x, e.clientY - doubled.y) < 4 && part !== doubled.part) return;
    // An app may draw a part of itself into another window, a floating one, and that one hears the hand that is in it.
    const window = el.ownerDocument.defaultView, { document } = window;
    const g = {
      event: e, path: e.composedPath(), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY,
      dx: 0, dy: 0, stepX: 0, stepY: 0, moved: false, fine: e.shiftKey, free: e.metaKey || e.ctrlKey, copy: e.altKey,
      touch: e.pointerType === 'touch', held: false, speed: '', aside() { current = null; aside = e; g.held = false; },
    };
    const page = e.pointerType === 'mouse' ? null : typeof swipe === 'function' ? swipe(g) : swipe;
    const near = g.touch && slop ? FINGER : slop;
    let waiting = Boolean(page), timer = 0;

    // What `start` took off the page can hold nothing.
    const keep = () => { if (e.isTrusted && el.isConnected) el.setPointerCapture(e.pointerId); };
    const begin = () => {
      waiting = false;
      if (start?.(g) === false) { off(); return false; }
      who?.take();
      keep();
      return true;
    };
    const go = () => {
      clearTimeout(timer);
      g.moved = true;
      // The slop is not part of the movement, so nothing jumps by it. Of a quick first
      // movement no more than that is lost, or what is held would lag behind the hand.
      const lost = (d) => slop && Math.sign(d) * Math.min(Math.abs(d), near + 1);
      g.x = g.x0 + lost(g.event.clientX - g.x0); g.y = g.y0 + lost(g.event.clientY - g.y0);
      document.documentElement.toggleAttribute('data-pro-dragging', true);
    };
    const onMove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      // A mouse tells its second button as a movement. It puts everything back.
      if (ev.pointerType === 'mouse' && ev.button > 0 && ev.isTrusted) { noMenu(window); lost(); return; }
      g.event = ev;
      g.free = ev.metaKey || ev.ctrlKey; g.copy = ev.altKey;
      if (!g.moved) {
        const x = Math.abs(ev.clientX - g.x0), y = Math.abs(ev.clientY - g.y0);
        if (Math.hypot(x, y) < near) return;
        // The movement tells whose it is: the page's, or this control's.
        if (waiting && (page === 'both' || (page === 'x') === (x > y))) return off();
        if (waiting && !begin()) return;
        go();
      }
      let rate = 1;
      g.speed = '';
      if (g.touch && axis) {
        const far = axis === 'x' ? Math.abs(ev.clientY - g.y0) : Math.abs(ev.clientX - g.x0), slow = AWAY.find(([d]) => far > d);
        if (slow) [, rate, g.speed] = slow;
      }
      g.fine = ev.shiftKey || second;
      if (g.fine) { rate = FINE; g.speed = 'fine'; }
      g.stepX = (ev.clientX - g.x) * rate;
      g.stepY = (ev.clientY - g.y) * rate;
      g.dx += g.stepX; g.dy += g.stepY;
      g.x = ev.clientX; g.y = ev.clientY;
      move?.(g);
    };
    const stop = (how) => (ev) => {
      if (ev?.pointerId !== undefined && ev.pointerId !== e.pointerId) return;
      if (how === 'up' && waiting && !begin()) return;
      const was = waiting;
      off();
      if (was) return;
      if (how === 'up' && !g.moved && el.isConnected) {
        if (g.touch && ev?.isTrusted) strange(g.path, window);
        click?.(g); who?.leave();
        if (g.held) return menuAt(g);
        const last = clicks.get(el), two = (g.event.altKey && double && (option?.(g) ?? true)) || last?.part === part && last.button === button && e.timeStamp - last.t < TWICE && Math.hypot(g.x0 - last.x, g.y0 - last.y) < near * 3 + 3;
        clicks.set(el, two ? null : { t: e.timeStamp, x: g.x0, y: g.y0, part, button });
        if (two) { doubled = { ...g, t: e.timeStamp, x: g.x0, y: g.y0, part }; double?.(g); }
      } else if (how === 'up' && g.moved) { if (ev?.isTrusted) noClick(false, window); end?.(g); who?.leave(); }
      // What its own `start` took away was neither clicked nor moved.
      else { if (!ev) noClick(true, window); (cancel ?? end)?.(g); who?.leave(); }
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); stop('cancel')(); }
      if (g.moved && WORKS.test(ev.key)) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
      // Shift and ⌘ take effect as they are pressed, not at the next movement.
      const was = g.free, copied = g.copy;
      if (ev.key === 'Meta' || ev.key === 'Control') g.free = ev.type === 'keydown';
      if (ev.key === 'Alt') g.copy = ev.type === 'keydown';
      if (g.moved && (was !== g.free || copied !== g.copy)) { g.stepX = g.stepY = 0; move?.(g); }
    };
    // A long press is ours: the browser's own right click would open a menu twice.
    const onMenu = (ev) => { if (g.touch && ev.isTrusted) { ev.preventDefault(); ev.stopImmediatePropagation(); } };
    // Nor may it carry the picture or the link that is under the hand, or mark the words, in a plain element.
    const onOwn = (ev) => { if (!waiting && !ev.composedPath().some((n) => n.matches?.(ITS_OWN))) ev.preventDefault(); };
    const up = stop('up'), lost = stop('cancel');
    // A move that began always ends. What is taken off the page or switched off
    // under the hand is let go of there, and nothing else on the page is held up.
    const letGoOf = () => stop(g.moved ? 'up' : 'cancel')();
    // What was only put in another place of the page has lost its hold of the pointer, and takes it again.
    const gone = (ev) => { if (!el.isConnected) { ev.stopImmediatePropagation(); letGoOf(); return true; } if (ev.type === 'lostpointercapture') keep(); return false; };
    const off = () => {
      if (current?.press === e) current = null;
      if (aside === e) aside = null;
      second = false; clearTimeout(timer);
      document.documentElement.toggleAttribute('data-pro-dragging', false);
      window.removeEventListener('pointermove', moved, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', lost, true);
      window.removeEventListener('lostpointercapture', gone, true);
      window.removeEventListener('blur', letGoOf);
      window.removeEventListener('contextmenu', onMenu, true);
      for (const t of ['dragstart', 'selectstart']) window.removeEventListener(t, onOwn, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const moved = (ev) => gone(ev) || onMove(ev);
    if (!waiting && !begin()) return;
    current = { g, el, press: e, stop: lost, letGo: letGoOf, holds: () => !waiting };
    if (e.pointerType !== 'mouse') timer = setTimeout(() => { if (waiting && !begin()) return; g.held = true; taken?.(g); }, HOLD);
    window.addEventListener('pointermove', moved, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', lost, true);
    window.addEventListener('lostpointercapture', gone, true);
    window.addEventListener('blur', letGoOf);
    window.addEventListener('contextmenu', onMenu, true);
    for (const t of ['dragstart', 'selectstart']) window.addEventListener(t, onOwn, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
  }, on);
  // What is held stays under the finger: from then on the page may not scroll.
  if (swipe) el.addEventListener('touchmove', (e) => { if (e.cancelable && (pair || current?.holds())) e.preventDefault(); }, { passive: false, signal: on.signal });
  return () => on.abort();
}

// A finger that held still and let go is a right click, so a menu, the app's own
// too, needs to know of one event only. What was drawn anew under the finger hears nothing any more.
const menuAt = (g) => g.path.find((n) => n.isConnected)?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, clientX: g.x0, clientY: g.y0 }));

// A finger that opened something by lying still has pressed nothing: the click of its letting go is no press on what it lay on.
const pressedNothing = () => {
  const no = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  window.addEventListener('click', no, { capture: true, once: true }); window.addEventListener('pointerdown', () => window.removeEventListener('click', no, true), { capture: true, once: true });
};

// The same for what is not dragged. What comes back takes it off again, here and of all that follow.
export function hold(el, open) {
  const on = new AbortController();
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); lying.get(el)?.(); open(e.clientX, e.clientY); }, on);
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    const off = () => { clearTimeout(timer); for (const t of ['pointermove', 'pointerup', 'pointercancel']) window.removeEventListener(t, moved, true); }; lying.set(el, off);
    const moved = (ev) => { if (ev.type !== 'pointermove' || Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > FINGER) off(); };
    const timer = setTimeout(() => { off(); if (current || el.isConnected === false) return; pressedNothing(); open(e.clientX, e.clientY); }, HOLD + 100);
    for (const t of ['pointermove', 'pointerup', 'pointercancel']) window.addEventListener(t, moved, true);
  }, on);
  return () => on.abort();
}

// A wheel turns a control only when it has the focus, so a page that scrolls
// under the pointer never changes a value. `data-pro-wheel="hover"` around it
// turns what is under the pointer, `"off"` nothing. A swipe sideways is the
// scroller's. `turn` hears how many steps, about three for a notch, on a trackpad parts of one.
//
// A control that comes under the pointer because the page scrolls is not meant, until the
// pointer moves. What cannot be prevented scrolls the page already.
let scrolls = false;
if (typeof window !== 'undefined') {
  window.addEventListener('wheel', (e) => { if (!e.defaultPrevented) scrolls = true; }, { passive: true });
  window.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) scrolls = false; }, { passive: true, capture: true });
}
export function wheel(el, turn) {
  const on = new AbortController(); el.addEventListener('wheel', (e) => {
    const how = [...up(el)].find((n) => n.dataset?.proWheel)?.dataset.proWheel;
    if (e.ctrlKey || e.metaKey || !e.cancelable || how === 'off' || ((how !== 'hover' || scrolls) && !el.matches(':focus-within'))) return;
    // Shift makes some browsers tell a wheel as sideways.
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.shiftKey) return;
    e.preventDefault();
    if (!current) turn(-(e.deltaY || e.deltaX) * [1, 16, 400][e.deltaMode] / 30, e.shiftKey);
  }, { passive: false, signal: on.signal });
  return () => on.abort();
}
// Whole steps out of parts of a notch. What is left is dropped when it turns back.
export function whole() {
  let rest = 0;
  return (n) => { if (rest * n < 0) rest = 0; rest += n; const out = Math.trunc(rest + Math.sign(n) * 1e-6); rest -= out; return out; };
}

// Two fingers on one thing. `s.scale` is how much further apart they are than at
// the start, `s.turn` how many degrees they went round, `s.dx` and `s.dy` how far
// they went together, and every `step…` the same since the last movement.
//
// A second finger that lands before the first one has moved makes a pair of the
// two. After that it is no pair any more, but the hand that makes a drag fine.
const fingers = new Map(), pairs = new WeakMap();
let pair = null, second = false;

export function pinch(el, { start, move, end, cancel, reach = 0 }) {
  const on = { el, start, move, end, cancel: cancel ?? end, reach }, all = new AbortController(), { signal } = all, freely = { passive: false, signal };
  pairs.set(el, on);
  el.addEventListener('touchmove', (e) => { if (e.cancelable && (pair || e.touches.length > 1)) e.preventDefault(); }, freely);
  // A trackpad: Safari tells the fingers' movement itself, the others tell a
  // wheel with Ctrl. ⌘ with a mouse's wheel is the same.
  let wheeling = 0;
  const stop = () => { clearTimeout(wheeling); wheeling = 0; finish('end'); };
  el.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (!wheeling && !open(on, e.clientX, e.clientY)) return;
    pair.ends = stop;
    clearTimeout(wheeling); wheeling = setTimeout(stop, 250);
    step(pair.scale * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.004)), pair.turn, e.clientX, e.clientY, true);
  }, freely);
  const own = (e) => { e.preventDefault(); return fingers.size === 0; };
  el.addEventListener('gesturestart', (e) => { if (own(e)) open(on, e.clientX, e.clientY); }, freely);
  el.addEventListener('gesturechange', (e) => { if (own(e) && pair?.on === on) step(e.scale, e.rotation, e.clientX, e.clientY); }, freely);
  el.addEventListener('gestureend', (e) => { if (own(e) && pair?.on === on) finish('end'); }, freely);
  // What a wheel does ends here: the next turn of it begins another. Two fingers go on to their end.
  return () => { all.abort(); if (wheeling) stop(); if (pairs.get(el) === on) pairs.delete(el); };
}

function open(on, x, y, path = []) {
  if (pair || current) return false;
  const s = { on, scale: 1, turn: 0, dx: 0, dy: 0, x, y, x0: x, y0: y, path };
  if (on.start?.(s) === false) return false;
  pair = s;
  return true;
}
function step(scale, turn, x, y, still) {
  const s = pair;
  Object.assign(s, { stepScale: scale / s.scale, stepTurn: turn - s.turn, stepX: still ? 0 : x - s.x, stepY: still ? 0 : y - s.y, scale, turn, x, y });
  s.dx += s.stepX; s.dy += s.stepY;
  s.on.move?.(s);
}
function finish(how) { const s = pair; pair = null; s?.on[how]?.(s); }

const both = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI }; };
let was = null;
if (browser) {
  window.addEventListener('pointerdown', (e) => {
    // Who zoomed with the wheel and presses at once has done with it, and the press counts.
    if (e.pointerType !== 'touch') { pair?.ends?.(); return; }
    if (e.isPrimary) fingers.clear();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, path: e.composedPath() });
    if (fingers.size !== 2) { if (pair) finish('end'); return; }
    if (current?.g.moved) { second = true; return; }
    const [a, b] = [...fingers.values()];
    const by = ({ el, reach }) => { const r = el.getBoundingClientRect(); return b.x > r.left - reach && b.x < r.right + reach && b.y > r.top - reach && b.y < r.bottom + reach; };
    // The innermost thing that both fingers are on.
    const on = a.path.map((n) => pairs.get(n)).find((p) => p && by(p));
    if (!on) { second = Boolean(current); return; }
    current?.stop();
    was = both();
    open(on, was.x, was.y, a.path);
  }, true);
  window.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX; f.y = e.clientY;
    if (!pair || fingers.size !== 2) return;
    const now = both();
    step(pair.scale * now.apart / was.apart, pair.turn + ((now.angle - was.angle + 540) % 360) - 180, now.x, now.y);
    was = now;
  }, true);
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => {
    if (!fingers.delete(e.pointerId)) return;
    second = false;
    if (pair) finish(type === 'pointerup' ? 'end' : 'cancel');
  }, true);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pair) { e.preventDefault(); e.stopImmediatePropagation(); finish('cancel'); } }, true);
}

// Zoom about a point, and go along with the two fingers.
export const zoom = (el, change) => pinch(el, { move: (s) => change(s.stepScale, s.x, s.y, s.stepX, s.stepY) });

// The keys of every value control. `by` counts steps.
export function valueKeys(e, { by, to, reset, type }) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return false;
  const one = e.shiftKey ? FINE : 1;
  const act = {
    ArrowUp: () => by(one), ArrowRight: () => by(one), ArrowDown: () => by(-one), ArrowLeft: () => by(-one),
    PageUp: () => by(10), PageDown: () => by(-10), Home: () => to('min'), End: () => to('max'),
    Delete: reset, Backspace: reset, Enter: () => type?.(''),
  }[e.key] ?? (/^[\d.,\-−]$/.test(e.key) && type ? () => type(e.key) : null);
  if (!act) return false;
  // What it uses goes no further: Delete resets a knob and does not delete a clip too.
  e.preventDefault(); e.stopPropagation();
  act();
  return true;
}
