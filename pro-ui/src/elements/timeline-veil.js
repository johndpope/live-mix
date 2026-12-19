// What is not in play is dimmed under its words and never over them, or nobody could read
// them, and the colour of a range lies there too. So nothing lies over the lanes: a clip, the
// bands of a lane and a line of automation each draw on themselves, below what they say, what
// is over them there, and the timeline draws what is beside them.
import { sheet } from '../core/element.js';

// How much of the ground lies over it, for a stylesheet and for a canvas.
export const VEIL = 0.62;
export const veilCss = sheet(`
  .veil { position: absolute; z-index: 0; inset: 0; overflow: clip; border-radius: inherit; pointer-events: none; }
  :is(.veil, .veils) i { position: absolute; top: 0; bottom: 0; background: color-mix(in srgb, var(--pro-ground) ${VEIL * 100}%, transparent); box-shadow: inset 1px 0 var(--pro-edge), inset -1px 0 var(--pro-edge); } :is(.veil, .veils) .range { background: var(--pro-accent-soft); box-shadow: none; }
`);
// All of it on a timeline, as { start, end, lane, range }, or null. Without a lane it is on all.
export function veilsOf(tl) {
  const { rangeStart: start, rangeEnd: end } = tl, all = [...tl.veils, ...(start === null || end === null ? [] : (tl.rangeLanes ?? [null]).map((lane) => ({ start, end, lane, range: true })))];
  return all.length ? all : null;
}
// Of these the ones over what stands on a lane from one time to another, as [from, to, range] in
// parts of that. Without any it is null.
export function veilsOver(all, lane, start, end) {
  const on = all?.filter((v) => (!v.lane || v.lane === lane) && v.start < end - 1e-6 && v.end > start + 1e-6).map((v) => [(v.start - start) / (end - start), (v.end - start) / (end - start), Boolean(v.range)]);
  return on?.length ? on : null;
}
// Puts them on it, under `before`. `on` is what `veilsOver` gives. True when something changed.
export function veiled(el, on, before) {
  const key = on ? on.join('/') : ''; if (key === (el._veil ?? '')) return false;
  el._veil = key; let box = el.$('.veil');
  if (!on) { box?.remove(); return true; }
  if (!box) { box = Object.assign(document.createElement('div'), { className: 'veil' }); before.before(box); }
  box.replaceChildren(...on.map(([a, b, range]) => { const i = Object.assign(document.createElement('i'), { className: range ? 'range' : '' }); i.style.cssText = `left:${a * 100}%;width:${(b - a) * 100}%`; return i; }));
  return true;
}
