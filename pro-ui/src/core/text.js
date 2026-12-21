// Words that fit. A long name is cut in its middle, since names of files and
// takes differ at their ends, and whatever is cut has the whole as its tip.
import { front } from './tree.js';

const TAIL = 8, letter = /[\p{L}\p{N}]/u;
let ruler = null;
// The beginning has a third of the room at least, and what is left of the end begins with
// a word or is the ending of a file. Where neither has room to say something, the name comes
// back whole, and the sheet cuts its end. `wide` measures, and `last` is the most letters of the end.
export function cutName(text, room, wide, last = TAIL) {
  const all = wide(text), fits = (i) => wide(`…${text.slice(i)}`) <= room * 2 / 3, from = Math.max(1, text.length - last); if (all <= room) return text;
  let at = -1, words = 0; for (let i = from; i < text.length && at < 0; i += 1) if (letter.test(text[i]) ? !letter.test(text[i - 1]) : /^\.\w+$/.test(text.slice(i))) { words += 1; if (fits(i)) at = i; }
  // The end of one long word may begin anywhere.
  if (!words && room / all * text.length >= 12) for (at = from; !fits(at);) at += 1;
  if (at < 0) return text;
  let lo = 0, hi = at; while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (wide(`${text.slice(0, m).trimEnd()}…${text.slice(at)}`) <= room) lo = m; else hi = m - 1; }
  return lo > 1 ? `${text.slice(0, lo).trimEnd()}…${text.slice(at)}` : text;
}
// What a page adds between the words of a line (`word-spacing`), which no pen knows of.
export const between = (text, space) => (text.split(' ').length - 1) * space;
export function middleCut(el, text, last) {
  el.textContent = text; delete el.dataset.proTip;
  if (el.scrollWidth <= el.clientWidth || !el.clientWidth) return;
  el.dataset.proTip = text.replaceAll('|', '/');
  ruler ??= document.createElement('canvas').getContext('2d');
  const s = getComputedStyle(el); ruler.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; // With figures of one width `font` says nothing.
  const space = parseFloat(s.wordSpacing) || 0; el.textContent = cutName(text, el.clientWidth - 1, (s) => ruler.measureText(s).width + between(s, space), last);
}
// Says something to a screen reader, and shows nothing.
let live = null;
export function tell(text) {
  if (!live) {
    live = document.createElement('div');
    live.setAttribute('aria-live', 'polite');
    live.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  }
  const home = front() ?? document.body; if (live.parentNode !== home) home.append(live);
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 30);
}
