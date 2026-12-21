// What a page says of an element by ARIA lies on the element, and a screen reader reads the
// control inside it. So it is said of that control too, for as long as it is so.
import { byId } from './tree.js';

const POINTS = { 'aria-describedby': 'ariaDescribedByElements', 'aria-controls': 'ariaControlsElements' }, WORDS = ['aria-autocomplete', 'aria-current', 'aria-expanded', 'aria-haspopup', 'aria-keyshortcuts'];
// The line that is chosen in a list of the page's own, while the focus stays in the control: one, where the others are several.
const LINE = 'aria-activedescendant';
export const SAID = [...Object.keys(POINTS), LINE, ...WORDS, 'aria-description', 'aria-disabled', 'aria-invalid', 'title'];
// React writes a plain yes as an empty text.
const said = (host, name) => { const v = host.getAttribute(name); return v === '' && !/keyshortcuts|descri|controls/.test(name) ? 'true' : v || null; };
export const isSaid = (host, name) => /^(?!false$)./.test(said(host, name) ?? '');

const write = (el, name, text) => { if (!text) el.removeAttribute(name); else if (el.getAttribute(name) !== text) el.setAttribute(name, text); };
// Several texts read as one, with one full stop between them.
const inOne = (all) => all.filter(Boolean).reduce((a, b) => (a ? `${a}${/[.!?…]$/.test(a) ? '' : '.'} ${b}` : b), '');
const those = (host, name) => (host.getAttribute(name) ?? '').split(/\s+/).map((id) => byId(host, id)).filter(Boolean);
// An id says nothing from inside a shadow root, and the browser can be handed the thing itself.
// One that cannot gets the id, and what describes it as words.
const point = (el, name, all, ids) => { if (POINTS[name] in el) el[POINTS[name]] = all.length ? all : null; else write(el, name, ids); };
const pointAt = (el, [line = null], id) => { if ('ariaActiveDescendantElement' in el) el.ariaActiveDescendantElement = line; else write(el, LINE, id); };

// `own` is what the element says of itself, `by` the part of it that says what is wrong, and
// `keeps` is what the element says better than its page.
export function passOn(host, el, own = '', { by, keeps = '' } = {}) {
  if (!host._spoken) { write(el, 'aria-description', own); if (by !== undefined) write(el, 'aria-describedby', by?.id); return; }
  const to = those(host, 'aria-describedby'), mine = inOne([own, host.getAttribute('aria-description')]), can = 'ariaDescribedByElements' in el;
  write(el, 'aria-description', inOne([to.length && !can && by?.textContent, mine, ...to.map((x) => x.textContent.trim())]));
  if (!to.length || !can) write(el, 'aria-describedby', to.length ? '' : by?.id); else {
    if (mine) { host._mine ??= host.shadowRoot.appendChild(Object.assign(document.createElement('span'), { hidden: true })); host._mine.textContent = mine; }
    point(el, 'aria-describedby', [by, mine && host._mine, ...to].filter(Boolean));
  }
  if (!keeps.includes('aria-controls')) point(el, 'aria-controls', those(host, 'aria-controls'), host.getAttribute('aria-controls'));
  // A list of the element's own points at its lines by the same word: it is written only where the page has one.
  const line = host.getAttribute(LINE); if (line || host._line) { host._line = Boolean(line); pointAt(el, those(host, LINE), line); }
  for (const name of WORDS) if (!keeps.includes(name)) write(el, name, said(host, name));
  el.title = host.title; // Also where it has none now: the tips have taken the one before, and hear of it by this.
}
