// What opens for one thing and stands at the end of the page, over all of it: a question, the
// number beside the hand, what is carried, a tip. It is drawn as that thing is, in the scheme, the
// sizes and the colours that an app set on a part of the page, which reach nothing outside of it.
import tokens from '../tokens.css';
import { names } from './element.js';
import { above, deepest, up } from './tree.js';

const NAMES = [...new Set(tokens.match(/--pro-[a-z0-9-]+/g))], SET = '[data-pro-scheme], [data-pro-size], [data-pro-dense]';
// An element of ours sets some of these for what stands in it. What the app set is read outside of them all.
function around(from) {
  let at = from;
  for (const n of up(from)) { if (n.matches?.(SET)) break; if (names[n.localName]) at = above(n); }
  return at?.nodeType === 1 ? at : document.documentElement;
}
// `box` is on the page by now. Without a thing it is for, it goes by what is in the middle of the window.
export function dress(box, from) {
  if (!from?.isConnected || from === document.body) from = deepest(innerWidth / 2, innerHeight / 2) ?? document.body;
  const size = [...up(from)].find((n) => n.dataset?.proSize)?.dataset.proSize, there = getComputedStyle(around(from)), here = getComputedStyle(box);
  if (size) box.dataset.proSize = size; else delete box.dataset.proSize;
  for (const n of NAMES) box.style.removeProperty(n);
  const other = NAMES.map((n) => [n, there.getPropertyValue(n)]).filter(([n, v]) => v && v !== here.getPropertyValue(n));
  for (const [n, v] of other) box.style.setProperty(n, v);
  box.style.colorScheme = there.colorScheme;
}
