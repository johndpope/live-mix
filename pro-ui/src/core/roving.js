// Many things, one stop for Tab: the arrows walk them. Home, End and the Page
// keys jump, and letters find one by its name. When the one with the focus goes,
// the focus goes to its neighbour and never to the page.
import { reveal } from './scroll.js';
import { deepActive } from './float.js';
import { softly } from './press.js';

// Where a key goes from the i-th of n things (-1: from none), and undefined for a key that goes nowhere.
// `row` is how many stand beside each other, and `page: 0` leaves the Page keys to the page.
export function nextOf(key, i, n, { down = true, across = false, wrap = false, row = 1, page = 10 * row } = {}) {
  if (!n) return undefined;
  const near = (k) => Math.max(0, Math.min(n - 1, k)), round = (k) => (wrap ? ((i < 0 && k < 0 ? -1 : k) + n) % n : near(k));
  // Up from the first row and down from the last there is nothing, so it stays.
  const rows = (k) => (row > 1 && (k < 0 || (k >= n && Math.floor(i / row) === Math.floor((n - 1) / row))) ? i : round(k));
  return {
    ...(down && { ArrowDown: rows(i + row), ArrowUp: rows(i - row) }), ...((across || row > 1) && { ArrowRight: round(i + 1), ArrowLeft: round(i - 1) }),
    Home: 0, End: n - 1, ...(page && { PageDown: near(i + page), PageUp: near(i - page) }),
  }[key];
}

// With `ends` an arrow that has nowhere to go here is left to what holds it, such as a bar.
export function roving(host, { items, down = true, across = false, columns = () => 1, wrap = false, type = true, ends = false, go, text = (el) => el.textContent, list = host }) {
  let at = 0, sought = '', since = 0, had = false;
  const mark = () => { const all = items(); at = Math.min(at, all.length - 1); all.forEach((el, i) => { el.tabIndex = i === Math.max(0, at) ? 0 : -1; }); return all; };
  const to = (i, e) => {
    const all = items();
    if (!all.length) return;
    i = wrap ? (i + all.length) % all.length : Math.max(0, Math.min(all.length - 1, i));
    at = i; mark(); all[i].focus(softly); reveal(list, all[i]); go?.(all[i], e);
  };
  host.addEventListener('focusin', (e) => { const i = items().findIndex((el) => el === e.target || el.contains(e.target)); had = i >= 0; if (i >= 0 && i !== at) { at = i; mark(); } });
  host.addEventListener('focusout', (e) => { if (e.relatedTarget) had = false; });
  host.addEventListener('keydown', (e) => {
    const all = items(), i = all.findIndex((el) => el === e.target || el === e.composedPath()[0]);
    if (i < 0 || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const next = nextOf(e.key, i, all.length, { down, across, wrap, row: columns() });
    if (ends && next === i && /^Arrow/.test(e.key)) return;
    if (next !== undefined) { e.preventDefault(); e.stopPropagation(); to(next, e); return; }
    if (!type || e.key.length !== 1 || e.key === ' ') return;
    const now = performance.now();
    sought = now - since < 700 ? sought + e.key.toLowerCase() : e.key.toLowerCase(); since = now;
    const from = sought.length > 1 ? i : i + 1, hit = [...all.slice(from), ...all.slice(0, from)].find((el) => text(el).trim().toLowerCase().startsWith(sought));
    if (hit) { e.preventDefault(); e.stopPropagation(); to(all.indexOf(hit), e); }
  });
  return {
    // Call it after the items changed.
    sync() { const all = mark(); if (had && all.length && !all.some((el) => el.matches(':focus, :focus-within'))) to(at); },
    to, get at() { return at; }, set at(i) { at = i; mark(); },
  };
}

// The same for things that are no list, such as clips on a lane. `after(el)` is asked as
// one gets the focus: it first, and then who has it when that goes. What it gives back
// is called after things went.
export function heirs(host, after) {
  let all = [];
  host.addEventListener('focusin', (e) => { all = after(e.target) ?? []; });
  // As a thing goes, some browsers say too that the focus left it, so this looks a moment later.
  host.addEventListener('focusout', () => queueMicrotask(() => { if (all[0]?.isConnected && !all[0].matches(':focus-within')) all = []; }));
  return () => { if (!all.length || all[0].isConnected || deepActive() !== document.body) return; const to = all.find((el) => el.isConnected); all = []; to?.focus(softly); };
}
