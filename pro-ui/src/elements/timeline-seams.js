// What stands between clips and can be pressed there: a gap, which closes, and a cut
// where two only touch, which takes a transition. Both are buttons that lie over the
// lanes, so no lane and no clip knows of them.
import { clamp } from '../core/value.js';
import { esc, setHtml } from '../core/element.js';
import { tell } from '../core/text.js';
import { readout } from '../core/readout.js';

const EPS = 1e-6, HALF = 0.5; // Seconds on each side of a cut that a transition usually has.
const sorted = (lane) => lane.clips.filter((c) => c.parentElement === lane).sort((a, b) => a.start - b.start);
const plain = (lane) => !lane.isGroup && !lane.locked && !lane.tiles;

export function gapsOn(lane) {
  const all = []; let end = null;
  for (const c of plain(lane) ? sorted(lane) : []) { if (end !== null && c.start - end >= (lane.T?.least ?? 0.01) - EPS) all.push({ lane, start: end, end: c.start }); end = Math.max(end ?? 0, c.end); }
  return all;
}
export function cutsOn(lane) {
  if (!plain(lane) || lane.rows === 'auto') return [];
  const on = sorted(lane), over = [...lane.children].filter((t) => t.localName === 'pro-transition');
  return on.flatMap((a) => { const b = on.find((c) => c !== a && c.row === a.row && Math.abs(c.start - a.end) < 1e-3); return b && !a.isPlaceholder && !b.isPlaceholder && !over.some((t) => t.start < a.end + 1e-3 && t.end > a.end - 1e-3) ? [{ lane, a, b, time: a.end }] : []; });
}
// How long it can be on each side: as far as both clips go on past the cut.
function roomOf({ a, b }) {
  let most = Math.min(a.length, b.length), why = '';
  for (const [n, text] of [[a.roomAfter, `End of ${a.label || 'the file'}`], [b.roomBefore, `Start of ${b.label || 'the file'}`]]) if (n < most - EPS) { most = n; why = text; }
  return { most, why };
}
// Asks the app for it, or says why there is none.
export function joinAt(tl, cut, half = HALF) {
  const { most, why } = roomOf(cut), { a, b, lane, time } = cut;
  if (most < tl.T.least) { tell(why); return; }
  half = clamp(tl.frame(half), tl.T.least, most);
  tl.ask('transition', { clips: [a, b], lanes: [lane], time, start: time - half, end: time + half });
}
// The mark on a cut: a press gives the usual length, and a drag to either side its own.
export function joining(tl, cut) {
  const { most, why } = roomOf(cut), { lane, time } = cut; let half = 0;
  return {
    move(g) {
      const want = tl.frame(Math.abs(tl.at(g.x) - time)); half = most < tl.T.least ? 0 : clamp(want, tl.T.least, most);
      tl.ghosts(half ? [{ lane, start: time - half, end: time + half, kind: 'join', row: cut.a.row }] : []);
      readout.at(g, why && want > most + EPS ? why : `${(half * 2).toFixed(2)} s`);
    },
    end() { if (half) joinAt(tl, cut, half); }, click() { joinAt(tl, cut); }, cancel() {},
  };
}

const CLOSE = '<svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1.500 8h5M4 5.500L6.500 8 4 10.500M14.500 8h-5M12 5.500L9.500 8l2.500 2.500"/></svg>';
// Drawn anew only when what is in view of them changed. They stand by their share of
// the whole, as the clips do, so a zoom moves none of them.
export function seams(tl, lanes, { from, to, zoom, u }) {
  const box = tl.$('.seams'), all = [], html = [], gaps = tl.getAttribute('gaps') === 'always', top = lanes.ruler;
  box.classList.toggle('gaps', gaps);
  if ((gaps || tl.cuts) && !tl.readonly) for (const { l, h, top: y } of lanes) {
    if (!l.clips || l.states.has('folded') || (!l.open && !l.isGroup)) continue;
    const at = (t) => `left:${tl.pc(t)}`;
    if (gaps) for (const g of gapsOn(l)) if (g.end > from && g.start < to && (g.end - g.start) * zoom >= 12 * u) {
      const long = tl.T.bars ? tl.T.long(g.end - g.start, g.start) : `${Number((g.end - g.start).toFixed(2))} s`;
      html.push(`<div class="hole" data-css="${at(g.start)};width:calc(${g.end - g.start} / var(--span) * 100%);top:${y - top + 2}px;height:${h - 5}px"><button tabindex="-1" title="Close, ${esc(long)}" aria-label="Close the gap, ${esc(long)}">${CLOSE}<span>Close</span></button></div>`); all.push({ gap: g });
    }
    if (tl.cuts) for (const c of cutsOn(l)) if (c.time > from && c.time < to && Math.min(c.a.length, c.b.length) * zoom >= 20 * u) {
      const { most, why } = roomOf(c), none = most < tl.T.least, name = none ? why : `Transition, ${c.a.label || 'clip'} to ${c.b.label || 'clip'}`, row = (h - 3) / (l.many ?? 1);
      html.push(`<button class="join" tabindex="-1" data-css="${at(c.time)};top:${y - top + 2 + (c.a.row + (c.a.rowSpan ?? 1)) * row - 2}px;--tall:${row}px" title="${esc(name)}" aria-label="${esc(name)}" aria-disabled="${none}"></button>`); all.push({ cut: c });
    }
  }
  const text = html.join('');
  if (box.kept !== text) { box.kept = text; setHtml(box, text); }
  tl._seams = all;
}
// Which of them a press is on.
export function seamAt(tl, path) { const box = tl.$('.seams'), el = path.find((n) => n.localName === 'button' && box.contains(n)); return el ? tl._seams[[...box.children].findIndex((n) => n.contains(el))] : null; }
