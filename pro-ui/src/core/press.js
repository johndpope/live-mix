// A press gives the focus to the button it is on, in every browser. Safari on a Mac, an
// iPhone and an iPad gives it to no button, link or tick, and takes it from what had it: a key
// after a click, a wheel and the way back out of a menu would all miss. So it is given here,
// to ours and to what an app puts in one of ours, and last, after all that hears the press:
// who says `preventDefault` to `mousedown` leaves the focus where it is. Chromium does the same
// by itself, and only then draws no ring around what the app gives the focus to after the press.
import { deepActive, inside, up } from './tree.js';

const BUTTON = 'button, a[href], summary, input:is([type=button], [type=submit], [type=reset], [type=checkbox], [type=radio])', TAKES = `${BUTTON}, input, select, textarea, [tabindex], [contenteditable]`;
const FIELD = `:is(input, textarea, select, [contenteditable]):not(${BUTTON})`, takes = (el) => el.matches(TAKES) && !el.matches(':disabled') && el.checkVisibility();
let last = null, hand = false, pressed = null, tabbed = false;

// An app with a table of keys of its own says `data-pro-keys="shown"` on a control, or on what it
// stands in, up to the whole page. A key is then drawn there and presses nothing.
export const onlyShown = (host) => { for (const n of up(host)) if (n.dataset?.proKeys === 'shown') return true; return false; };

// Space is a button's when the keyboard brought the person there, and the page's
// when a press did: after a click on Mute or on a clip, Space still plays. A browser says
// :focus-visible of what was pressed as soon as any key goes down, so the pressed one is remembered.
// An app that hears its keys itself counts from the last Tab to the next press, so there it is that.
export const isPressed = (el) => el === pressed;
// Whether the last press was a hand's, and no key went down since.
export const byHand = () => hand;
export const byTab = (el) => (onlyShown(el) ? tabbed : !isPressed(el) && el.matches(':focus-visible'));
// The keys that press a thing which is no button of the browser's own.
export const isPress = (e) => e.key === 'Enter' || (e.key === ' ' && byTab(e.composedPath()[0]));
// Whether a key that acts at once is of what has the focus after a press too. An app that hears
// its keys itself has it before, until Tab led there: an arrow after a press on one of a few
// choices goes on through what plays, and chooses no other.
export const takesKeys = (el) => !onlyShown(el) || byTab(el);
// So it is with Space, for what is open, which it picks in, and for what sounds or shows for as
// long as it is held down, which no other key does.
export const takesSpace = (e, el = e.composedPath()[0]) => e.key === ' ' && takesKeys(el);
// What opens asks this as it opens, and calls what it gets once it has given the focus back: who
// came by a press, and used no Tab since, is where that press had brought them.
export const cameBy = () => { const press = hand || isPressed(deepActive()); return () => { if (press && !tabbed) pressed = deepActive(); }; };
// What is open keeps the keys of the page from it, all but undo. An app that hears its keys itself
// judges them by itself, and there only what was used goes no further.
export const isUndo = (e) => (e.metaKey || e.ctrlKey) && /^[zy]$/i.test(e.key);
export const keeps = (e, host) => { if (onlyShown(host) ? e.defaultPrevented : !isUndo(e)) e.stopPropagation(); };

// What the focus goes back to from what opens now: what has it, or the button of an app that
// was pressed and has not got it.
export const opener = () => { const now = deepActive(); return last?.isConnected && inside(last, now) ? last : now; };

// How a script gives the focus, as in `el.focus(softly)`: it scrolls nothing, and draws no ring
// where a hand was the last to press, in what opens by that press either.
export const softly = { preventScroll: true, get focusVisible() { return hand ? false : undefined; } };

// By a hand, so no ring is drawn around it until a key goes down. Safari before 18.4 does not
// know `focusVisible`, and would draw one at every click.
function focus(el) {
  el.focus({ preventScroll: true, focusVisible: false }); const now = deepActive(); if (!now.matches(':focus-visible') || now.matches(FIELD)) return;
  const off = new AbortController(), was = now.style.outline, back = () => { off.abort(); now.style.outline = was; };
  now.style.setProperty('outline', 'none', 'important'); now.addEventListener('blur', back, off); window.addEventListener('keydown', back, { capture: true, signal: off.signal });
}

// The same as a dialog opens and closes: by then the browser has given the focus itself, with a ring.
// A field of the page's own says where the typing goes, so it keeps the ring a click on it draws too.
export const refocus = (el) => (el.matches(FIELD) && el.getRootNode() === document ? el.focus({ preventScroll: true }) : hand ? focus(el) : el.focus(softly));

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => { last = [...up(e.composedPath()[0])].find((el) => el.matches?.(BUTTON)) ?? null; hand = true; tabbed = false; }, true);
  for (const type of ['pointerup', 'click']) window.addEventListener(type, (e) => { if (type !== 'click' || e.detail) pressed = deepActive(); }, true);
  window.addEventListener('keydown', (e) => {
    last = null; if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) hand = false;
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) tabbed = true;
    if (!isPressed(deepActive())) pressed = null;
    // The Enter that ends a word of Japanese or Chinese comes in Safari when nothing is composed
    // any more, and would press, pick or close. Its code still says so; here every element hears it.
    if (e.keyCode === 229 && !e.isComposing) Object.defineProperty(e, 'isComposing', { value: true });
  }, true);
  window.addEventListener('mousedown', (e) => {
    if (e.defaultPrevented || navigator.vendor === 'Google Inc.') return;
    const path = [...up(e.composedPath()[0])].filter((n) => n.nodeType === 1);
    // What is dragged as the browser drags needs its press.
    const give = (el) => { if (el.closest('[draggable=true]')) return; e.preventDefault(); if (!el.matches(':focus-within')) focus(el); };
    for (const el of path) {
      if (takes(el)) { if (el.matches(BUTTON) && path.some((n) => n._p)) give(el); return; }
      // Beside the button of an element that hands its focus on, it is that button's.
      const first = el._p && el.shadowRoot.delegatesFocus && [...el.shadowRoot.querySelectorAll(TAKES)].find(takes);
      if (first) { if (first.matches(BUTTON)) give(el); return; }
    }
  });
}
