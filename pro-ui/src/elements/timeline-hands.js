// What a hand does on the lanes and the ruler. A press picks one act, by the tool
// and by what is under it; the act hears how the hand moves and says at its end what
// changed. Whatever it touched is remembered as it was, so Escape gives it all back.
import { inState } from '../core/element.js';
import { drag, letGo, mod } from '../core/gesture.js';
import { putIn, heirOf } from '../core/children.js';
import { clamp, fromPosition, toPosition, say, snapTo } from '../core/value.js';
import { edgeScroll } from '../core/scroll.js';
import { rename } from '../core/rename.js';
import { readout } from '../core/readout.js';
import { gridOf } from './timeline-time.js';
import { closeGap, hears } from './timeline-keys.js';
import { tint } from '../core/tint.js';
import { softly } from '../core/press.js';
import { deepActive } from '../core/tree.js';
import { CURVES, DB } from './clip.js';
import { joining as joiningCut, seamAt } from './timeline-seams.js';

const EPS = 1e-6;
const KEEPS = { 'pro-clip': ['start', 'end', 'offset', 'rate', 'row', 'fadeIn', 'fadeOut', 'curveIn', 'curveOut', 'gain'], 'pro-mark': ['time', 'end'], 'pro-transition': ['start', 'end'] };
const NAMES = { 'pro-clip': 'clip', 'pro-mark': 'mark', 'pro-transition': 'transition' };
const FREE = { mouse: [['⇧', 'Finer'], ['⌘', 'No snapping'], ['Esc', 'Puts it back']] };
export const TOOLS = {
  select: { mouse: [['Drag', 'Moves a clip, or draws a box'], ['Drag an end', 'Trims it'], ['⌥ drag', 'Copies it'], ['⌘ wheel', 'Zooms'], ...FREE.mouse], finger: [['Drag', 'Scrolls'], ['Tap, then drag', 'Moves a clip'], ['Hold, then drag', 'Moves it, or draws a box'], ['Two fingers', 'Zoom']] },
  paint: { mouse: [['Press', 'Lays one'], ['Drag', 'Draws it as long as you like'], ['⌥ click a clip', 'Paints with that one'], ...FREE.mouse], finger: [['Drag sideways', 'Draws'], ['Two fingers', 'Scroll']] },
  erase: { mouse: [['Press a clip', 'Takes it off'], ['Drag', 'Takes off all it crosses']], finger: [['Tap a clip', 'Takes it off']] },
  razor: { mouse: [['Press', 'Splits the clip there'], ['⌥ press', 'Splits every lane'], ...FREE.mouse], finger: [['Tap', 'Splits the clip there']] },
  slip: { mouse: [['Drag a clip', 'Moves what is in it, not its ends'], ...FREE.mouse], finger: [['Tap, then drag', 'Moves what is in it']] },
  automate: { mouse: [['Press the line and pull', 'Adds a key'], ['Double-click', 'Adds or takes off a key'], ...FREE.mouse], finger: [['Drag the line', 'Adds a key']] },
};
// The same for each part, for a mouse with nothing else in hand. What a held key does
// begins with its sign, and is all that is said while the key is down.
const DRAGS = [['⇧ drag', 'Finer'], ['⌘ drag', 'No snapping']];
const PARTS = {
  clip: [['Drag', 'Moves it'], ['Double-click', 'Opens it'], ['⌥ drag', 'Copies it'], ['⌥ click', 'Only this one'], ['⇧ click', 'All from the last one'], ...DRAGS, ['⌘ click', 'One more']],
  end: [['Drag', 'Trims it'], ['⌥ drag', 'Trims only this clip'], ...DRAGS],
  fade: [['Drag', 'Sets the fade'], ['Drag up and down', 'Bends it'], ['Double-click', 'No fade'], ...DRAGS], level: [['Drag', 'Louder and softer'], ['Double-click', 'Back to 0 dB'], ['⇧ drag', 'Finer'], ['⌘ drag', 'Does not hold at 0']],
  cross: [['Drag', 'Moves the crossfade'], ['Drag an end', 'Makes it longer or shorter'], ...DRAGS], transition: [['Drag an end', 'Both ends move alike'], ['Double-click', 'Opens it'], ...DRAGS],
  line: [['Drag', 'Moves the playhead'], ...DRAGS], ruler: [['Press or drag', 'Moves the playhead'], ...DRAGS], span: [['Drag', 'Draws a range'], ['⇧ click', 'Brings the nearer end here'], ...DRAGS],
  loop: [['Drag', 'Moves the loop'], ['Drag an end', 'Makes it longer or shorter'], ['Double-click', 'As long as what is chosen'], ...DRAGS], mark: [['Press', 'Goes there'], ['Drag', 'Moves it'], ['Double-click', 'Names it'], ...DRAGS],
  gap: [['Press', 'Closes the gap']], cut: [['Press', 'Puts a transition here'], ['Drag', 'As long as you like']],
  empty: [['Drag', 'Draws a box'], ['Double-click', 'Puts one here'], ['⇧ drag', 'Adds to what is chosen'], ['⌘ wheel', 'Zooms']],
  look: [['Click', 'Chooses it'], ['Double-click', 'Opens it'], ['⌘ click', 'One more'], ['⇧ click', 'All from the last one']],
};
// What chooses is not said where nothing is chosen.
const CHOICE = /\bchoos|\bchosen\b|^(Only this one|All from the last one|One more|Draws a box)$/i;
export function hintsOf(tl, path, finger) {
  const all = hintsAt(tl, path, finger); if (tl.chooses) return all;
  const own = all ?? path.find((n) => /^pro-(automation|lane)$/.test(n.localName))?.constructor.help?.[finger ? 'finger' : 'mouse'];
  return own ? own.map(([how, what]) => [how, what.replace(/, or draws a box$/, '')]).filter((line) => !line.some((s) => CHOICE.test(s))) : all;
}
function hintsAt(tl, path, finger) {
  const is = (name) => path.find((n) => n.localName === name), has = (name) => path.some((n) => n.classList?.contains(name)), trim = path.find((n) => n.dataset?.trim)?.dataset.trim, seam = seamAt(tl, path);
  if (is('pro-automation') || has('lane-head') || path.some((n) => n.slot && n.slot !== 'marks' && n.parentElement === tl)) return null;
  if (finger) return (TOOLS[tl.tool] ?? TOOLS.select).finger;
  if (path.includes(tl.$('.top'))) return PARTS[is('pro-mark') ? 'mark' : has('brace') ? 'loop' : has('chosen') || tl.$('.ruler').classList.contains('over') ? 'span' : 'ruler'];
  if (tl.tool !== 'select' && !tl.readonly) return TOOLS[tl.tool]?.mouse ?? null;
  if (tl.$('.scroll').classList.contains('line')) return PARTS.line;
  if (tl.readonly) return is('pro-clip') ? PARTS.look : is('pro-mark') ? PARTS.mark.slice(0, 1) : [];
  const part = seam ? (seam.gap ? 'gap' : 'cut') : is('pro-clip') ? (/^fade/.test(trim) ? 'fade' : trim === 'level' ? trim : trim ? 'end' : 'clip') : is('pro-mark') ? 'mark' : is('pro-transition') ? 'transition' : has('cross') ? 'cross' : 'empty';
  return PARTS[part].filter(([how]) => part !== 'empty' || how !== 'Double-click' || hears(tl, 'add'));
}

// How a clip, a mark or a transition stands, and the way back.
export const elOf = (s) => s.clip ?? s.mark ?? s.transition;
export function stateOf(of) {
  const el = of.localName ? of : elOf(of);
  return { [NAMES[el.localName]]: el, lane: el.parentElement, ...Object.fromEntries(KEEPS[el.localName].map((k) => [k, el[k]])) };
}
export function setState(s) {
  const el = heirOf(elOf(s)), lane = heirOf(s.lane);
  for (const k of KEEPS[el.localName]) if (k in s && el[k] !== s[k]) el[k] = s[k];
  if (lane && el.parentElement !== lane) putIn(lane, el);
}
// Everything one act has touched, as it was before. What it no longer touches goes back,
// and when all of it does, whoever was told how it moved is told that too.
export class Draft {
  constructor(tl) { this.tl = tl; this.was = new Map(); }
  says(els) { this.said = true; this.tl.emit('input', { value: [...els], prop: 'pieces' }); }
  of(el) { if (!this.was.has(el)) this.was.set(el, stateOf(el)); return this.was.get(el); }
  put(next = new Map(), held = []) {
    for (const el of next.keys()) this.of(el);
    for (const [el, s] of this.was) setState({ ...s, ...next.get(el) });
    for (const el of held) el.toggleAttribute('held', true);
    this.says(next.keys());
  }
  back() { for (const s of this.was.values()) setState(s); if (this.said) this.says(this.was.keys()); }
  get changed() { return [...this.was.values()].filter((s) => { const now = stateOf(elOf(s)); return Object.keys(s).some((k) => s[k] !== now[k]); }); }
  tell(how) { const from = this.changed; if (from.length) this.tl.told(from, how); return from.length > 0; }
}

// What of these is in the hand, an end, a fade or the level, so that only that is drawn. `tidy` lets go of it.
const holds = (part, els) => { for (const el of els) el.dataset.hand = part; };
// The number stands beside an end that is held, and over what it belongs to where that is not high, or where it would lie on its name.
const topOf = (el, g) => { const r = el.getBoundingClientRect(); return r.height > 80 && g.y - (g.touch ? 72 : 28) > r.top + (el._bar ?? 0) ? undefined : r.top; };
// Beside an end that is held the number stands in the clip and under its name, where as much of what is drawn there stays in sight.
const inClip = (tl, c, edge) => (w, h) => {
  const { u, head, wide } = tl.view, r = c.getBoundingClientRect(), x = tl.$('.scroll').getBoundingClientRect().left + head, a = Math.max(tl.x(c.start), x), b = Math.min(tl.x(c.end), x + wide), top = r.top + (c._bar || 16 * u); // How long it is on the screen is only drawn after this.
  return b - a < w + 16 * u || r.bottom - top < 2 * h ? null : [edge === 'end' ? b - 8 * u - w : a + 8 * u, top + 4 * u];
};
const free = (tl, g) => g.free || !tl.snap;
const clipsOn = (lane) => lane.clips.filter((c) => c.parentElement === lane).sort((a, b) => a.start - b.start);
export const stuck = (c) => c.locked || c.parentElement?.locked || c.closest('pro-timeline')?.readonly;
const linked = (tl, set) => { const names = new Set(set.map((c) => c.link).filter(Boolean)); return names.size ? tl.clips.filter((c) => set.includes(c) || names.has(c.link)) : set; };
const row = (c) => c._row ?? c.row;
// Whether a clip stands on any of these rows of its lane, and the highest and lowest place on it.
const meets = (c, from, many = 1) => row(c) < from + many && from < row(c) + c.rowSpan;
const kept = (lane, at, many = 1) => clamp(at, 0, Math.max(0, (lane.many ?? 1) - many));
const open = (lane) => lane.many > 1 && lane.rows !== 'auto'; // A lane where a clip has the row it was put on.
// The lane at a height of the screen, or the nearest.
export const laneAt = (tl, y) => { let best = null, far = Infinity; for (const l of tl.rows) { const r = l.box, d = y < r.top ? r.top - y : y >= r.bottom ? y - r.bottom + 0.1 : 0; if (d < far) { far = d; best = l; } } return far < 40 ? best : null; };
// An amount is written as a clip writes its length, and what became of it is said: '2.50 s longer'.
const changed = (tl, d, at, more, less) => (Math.abs(d) < 0.005 ? '' : `${tl.T.long(Math.abs(d), Math.min(at, at + d))} ${d < 0 ? less : more}`);
const says = (...all) => all.filter(Boolean).join('   ');

// Clips laid end to end from where the first one began, with a gap for what is carried.
function packed(clips, from, gap = null) {
  const next = new Map(); let t = from, at = null;
  clips.forEach((c, i) => { if (gap && gap.i === i) { at = t; t += gap.long; } next.set(c, { start: t, end: t + c.end - c.start }); t = next.get(c).end; });
  return { next, at: gap && at === null ? t : at };
}

function moving(tl, g, clip) {
  const alone = g.copy, e = g.event, set = linked(tl, tl.chosen), all = (alone ? [clip] : set.includes(clip) ? set : [clip]).filter((c) => !stuck(c)), draft = new Draft(tl);
  if (stuck(clip)) return null;
  const from = all.map((c) => draft.of(c)), first = draft.of(clip), least = -Math.min(...from.map((s) => s.start)), least0 = Math.min(0, least), lanes = tl.rows, index = (l) => lanes.indexOf(l);
  const others = new Map(lanes.map((l) => [l, clipsOn(l)])), row0 = laneAt(tl, g.y0) ?? first.lane;
  let last = 0, copy = false, land = null, under = [], result = null, up = 0;
  const fits = (lane, s) => lane && !lane.locked && !lane.tiles && lane.kind === s.lane.kind;
  const rest = (lane) => others.get(lane).filter((c) => copy || !all.includes(c));
  const rowOf = (s, lane) => (lane.rows === 'auto' ? s.row : kept(lane, s.row + (lane === s.lane ? up : 0), s.clip.rowSpan));
  const clash = (by, to) => from.some((s) => rest(to(s)).some((c) => meets(c, rowOf(s, to(s)), s.clip.rowSpan) && s.start + by < c.end - EPS && s.end + by > c.start + EPS));
  // The place nearest to where the hand is that nothing stands on.
  const nearest = (by, to) => {
    const all_ = from.flatMap((s) => rest(to(s)).flatMap((c) => [c.end - s.start, c.start - s.end])).filter((b) => b >= least0 - EPS && !clash(b, to)).sort((a, b) => Math.abs(a - by) - Math.abs(b - by));
    return all_[0] ?? last;
  };
  return {
    g, clip, how: 'move',
    move(g_, by) {
      copy = g_.copy; by = Math.max(by, least0);
      const over = laneAt(tl, g_.y), shift = over ? index(over) - index(row0) : 0;
      let d = 0; if (shift && from.every((s) => fits(lanes[index(s.lane) + shift], s))) d = shift;
      const to = (s) => lanes[index(s.lane) + d], next = new Map(), dest = to(first);
      land = null; under = []; let took = null; // What it takes hold of.
      if (dest.magnetic && !copy) {
        // It hangs under the hand, and the others make room where it will go.
        const mid = first.start + by + (first.end - first.start) / 2, stay = rest(dest), home = clipsOn(dest).concat(from).reduce((n, c) => Math.min(n, draft.was.get(c)?.start ?? c.start), others.get(dest)[0] ? Infinity : 0), long = from.reduce((n, s) => n + s.end - s.start, 0);
        for (const c of stay) draft.of(c);
        const was = stay.map((c) => draft.of(c)), dense = packed(was, home), i = was.findIndex((s) => { const p = dense.next.get(s); return mid < (p.start + p.end) / 2; }), p = packed(was, home, { i: i < 0 ? was.length : i, long });
        for (const s of was) next.set(s.clip, p.next.get(s));
        land = new Map(); let t = p.at; for (const s of from) { land.set(s.clip, { lane: dest, start: t, end: t + s.end - s.start }); t += s.end - s.start; }
        for (const s of from) next.set(s.clip, { lane: dest, start: Math.max(0, s.start + by), end: Math.max(0, s.start + by) + s.end - s.start });
        tl.ghosts([...land].map(([c, l]) => ({ ...l, colour: 'transparent', row: row(c), rowSpan: c.rowSpan })));
      } else {
        const tries = free(tl, g_) ? [] : tl.snaps(from.flatMap((s) => [s.start + by, s.end + by]), { without: copy ? [] : all });
        let hit = null, at = null;
        up = open(first.lane) ? Math.round((g_.y - g_.y0) / (first.lane.$('.body').offsetHeight / first.lane.many)) : 0;
        for (const s of [...tries, null]) { const b = tl.frame(first.start + by + (s?.by ?? 0)) - first.start; if (b < least0 - EPS || (tl.overlap === 'refuse' && clash(b, to))) continue; hit = s; at = b; break; }
        by = at ?? nearest(by, to);
        for (const s of from) { const start = tl.frame(s.start + by); next.set(s.clip, { lane: to(s), start, end: start + s.end - s.start, row: rowOf(s, to(s)) }); }
        if (tl.overlap === 'replace') under = cutUnder(draft, next, [...next].map(([c, n]) => [n, rest(n.lane), c.rowSpan]));
        took = hit;
        last = by;
      }
      // A lane that holds its clips together closes up behind what leaves it.
      for (const l of new Set(from.map((s) => s.lane))) if (l.magnetic && l !== dest && !copy) { const was = others.get(l).filter((c) => !all.includes(c)).map((c) => draft.of(c)); for (const [s, p] of packed(was, Math.min(...others.get(l).map((c) => draft.was.get(c)?.start ?? c.start))).next) next.set(s.clip, p); }
      result = next;
      if (copy) { draft.put(); tl.ghosts([...next].filter(([c]) => all.includes(c)).map(([c, n]) => ({ ...n, row: n.row ?? row(c), rowSpan: c.rowSpan, label: c.label, colour: getComputedStyle(c).getPropertyValue('--c') }))); } else { if (!land) tl.ghosts([]); draft.put(next, all); }
      tl.line(took); // Where its words go is measured beside the names, which stand where they are put just now.
      const start = next.get(clip).start;
      readout.at(g_, says(copy && 'Copy', tl.T.write(start), changed(tl, start - first.start, first.start, 'later', 'earlier')), copy ? undefined : topOf(clip, g_));
    },
    end() {
      if (copy) {
        draft.back();
        const go = all.map((c) => result.get(c));
        tl.ask('duplicate', { clips: all, lanes: go.map((n) => n.lane), times: go.map((n) => n.start), rows: go.map((n) => n.row ?? 0), start: Math.min(...go.map((n) => n.start)), end: Math.max(...go.map((n) => n.end)), copyOf: all });
        return;
      }
      if (land) draft.put(new Map([...result, ...land]));
      draft.tell('move');
      if (under.length) tl.ask('crop', { clips: under.map((u) => u.clip), lanes: [...new Set(under.map((u) => u.clip.parentElement))], start: Math.min(...under.map((u) => u.start)), end: Math.max(...under.map((u) => u.end)) });
      if (document.activeElement !== clip) clip.focus(softly);
    },
    cancel() { draft.back(); },
    click() { if (g.was) tl.pick(clip, { add: mod(e), run: e.shiftKey && !mod(e), alone }); },
    double() { tl.emit('open', { clip }); },
  };
}
// What lies under a clip that takes its place is cut there and then. What is covered
// whole or cut in two only the app can do, so those come back.
function cutUnder(draft, next, pairs) {
  const left = [];
  for (const [n, others, many] of pairs) for (const c of others) {
    const s = draft.was.get(c) ?? stateOf(c);
    if (!meets(c, n.row ?? 0, many) || n.start >= s.end - EPS || n.end <= s.start + EPS) continue;
    draft.of(c);
    if (n.start <= s.start + EPS && n.end >= s.end - EPS) left.push({ clip: c, start: s.start, end: s.end });
    else if (n.start > s.start + EPS && n.end < s.end - EPS) left.push({ clip: c, start: n.start, end: n.end });
    else if (n.start <= s.start + EPS) next.set(c, { start: n.end, offset: c.media ? s.offset + (n.end - s.start) * s.rate : s.offset });
    else next.set(c, { end: n.start });
  }
  return left;
}

// Edges that move together: the end of a clip, a cut between two, a crossfade.
export function edging(tl, items, { how, ripple = false, stretch = false, draft = new Draft(tl) }) {
  const list = items.map(({ clip, edge }) => ({ s: draft.of(clip), edge, clip })), [{ s: s0, edge: e0 }] = list, was = s0[e0], one = tl.T.least, held = list.map((i) => i.clip);
  let lo = -Infinity, hi = Infinity, first = '', last = '';
  const low = (v, why = '') => { if (v > lo) { lo = v; first = why; } }, high = (v, why = '') => { if (v < hi) { hi = v; last = why; } };
  for (const { s, edge, clip } of list) {
    const long = s.end - s.start, partner = list.find((i) => i.clip === clip && i.edge !== edge);
    if (edge === 'start') { if (!ripple) low(-s.start); low(-clip.roomBefore, 'Start of the file'); if (!partner) high(long - one); } else { low(one - long); if (!stretch) high(clip.roomAfter, 'End of the file'); }
    if (tl.overlap === 'refuse' && !ripple) for (const c of clipsOn(clip.parentElement)) if (!held.includes(c) && meets(c, row(clip), clip.rowSpan)) { if (edge === 'start' && c.end <= s.start + EPS) low(c.end - s.start); if (edge === 'end' && c.start >= s.end - EPS) high(c.start - s.end); }
  }
  const after = ripple ? (tl.ripple === 'all' ? tl.rows : [...new Set(held.map((c) => c.parentElement))]).filter((l) => !l.locked).flatMap(clipsOn).filter((c) => !held.includes(c) && c.start >= s0.end - EPS) : [];
  const set = (by) => {
    const next = new Map(), add = (c, more) => next.set(c, { ...next.get(c), ...more });
    for (const { s, edge, clip } of list) {
      const long = s.end - s.start, to = long + (edge === 'end' ? by : -by);
      if (edge === 'end') add(clip, stretch ? { end: s.end + by, rate: Number((s.rate * long / to).toFixed(6)) } : { end: s.end + by });
      // What is seen stays where it was in time, so the clip goes further into its source.
      else add(clip, { ...(ripple ? { end: s.end - by } : { start: s.start + by }), ...(clip.media && { offset: Math.max(0, s.offset + by * s.rate) }) });
      if (s.fadeIn + s.fadeOut > to) { const out = Math.min(s.fadeOut, to); add(clip, { fadeOut: out, fadeIn: Math.min(s.fadeIn, to - out) }); }
    }
    const d = e0 === 'end' ? by : -by;
    for (const c of after) { const s = draft.of(c); next.set(c, { start: Math.max(0, s.start + d), end: Math.max(0, s.start + d) + s.end - s.start }); }
    draft.put(next, held);
  };
  return {
    draft, set, lo, hi, was,
    move(g, by) {
      const over = topOf(held[0], g), tries = free(tl, g) ? [] : tl.snaps([was + by], { without: [...held, ...after] });
      let hit = null, at = clamp(tl.frame(was + by) - was, lo, hi);
      for (const s of tries) { const b = tl.frame(s.time) - was; if (b >= lo - EPS && b <= hi + EPS) { hit = s; at = b; break; } }
      set(at); tl.line(hit); if (how !== 'move') for (const { clip, edge } of list) holds(edge, [clip]);
      const c = list[0].clip, stop = by < lo - EPS ? first : by > hi + EPS ? last : '', long = c.end - c.start;
      const text = stop || (how === 'move' ? says(tl.T.write(c.start), changed(tl, at, was, 'later', 'earlier')) : how === 'cross' ? `${tl.T.long(list[1].clip.end - c.start, c.start)} long` : says(stretch && `×${Number(c.rate.toFixed(2))}`, `${tl.T.long(long, c.start)} long`, changed(tl, long - s0.end + s0.start, was, 'longer', 'shorter')));
      readout.at(g, text, over, how === 'move' ? null : tl.x(c[e0]), how === 'cross' || how === 'move' ? null : inClip(tl, c, e0));
    },
    end() { draft.tell(how); },
    cancel() { draft.back(); },
  };
}
// Which edges go along with this one.
export function edgesOf(tl, clip, edge, alone) {
  const lane = clip.parentElement, near = (a, b) => Math.abs(a - b) < tl.T.least / 2 + EPS;
  if (lane.tiles) { const other = clipsOn(lane).find((c) => c !== clip && near(edge === 'start' ? c.end : c.start, clip[edge])); return [{ clip, edge }, ...(other ? [{ clip: other, edge: edge === 'start' ? 'end' : 'start' }] : [])]; }
  const set = alone ? [clip] : linked(tl, tl.chosen.includes(clip) ? tl.chosen : [clip]);
  return [{ clip, edge }, ...set.filter((c) => c !== clip && !stuck(c) && near(c[edge], clip[edge])).map((c) => ({ clip: c, edge }))];
}
const trimming = (tl, g, clip, edge) => (stuck(clip) ? null : edging(tl, edgesOf(tl, clip, edge, g.copy), { how: edge, ripple: tl.rippling || clip.parentElement.magnetic, stretch: clip.stretch && edge === 'end' }));

// On a lane of states a clip goes along between its two neighbours, and they give way.
function sliding(tl, g, clip) {
  if (stuck(clip)) return null;
  const [a, b] = ['start', 'end'].map((edge) => edgesOf(tl, clip, edge)), it = edging(tl, [...a, ...b], { how: 'move' });
  // The clip itself keeps its length: only the neighbours have a least.
  return { ...it, click() { if (g.was) tl.pick(clip, { add: mod(g.event) }); }, double() { tl.emit('open', { clip }); } };
}

function crossing(tl, g, el, part) {
  const items = { start: [{ clip: el.b, edge: 'start' }], end: [{ clip: el.a, edge: 'end' }], cross: [{ clip: el.b, edge: 'start' }, { clip: el.a, edge: 'end' }] }[part];
  return items.some((i) => stuck(i.clip)) ? null : edging(tl, items, { how: part === 'cross' ? 'cross' : part });
}

// The most a slip can go each way, and what it does.
export function slip(tl, clips, draft = new Draft(tl)) {
  const from = clips.filter((c) => c.media && !stuck(c)).map((c) => draft.of(c));
  return { draft, from, by(d) {
    const next = new Map();
    for (const s of from) { const top = s.clip.source === null || s.clip.loops ? Infinity : s.clip.source - (s.end - s.start) * s.rate; next.set(s.clip, { offset: tl.frame(clamp(s.offset + d * s.rate, 0, Math.max(0, top))) }); }
    draft.put(next, clips);
  } };
}
function slipping(tl, g, clip) {
  const it = slip(tl, tl.chosen.includes(clip) ? tl.chosen : [clip]);
  if (!it.from.length) return null;
  return {
    move(g_, by) {
      it.by(-by);
      const c = clip, a = c.offset / c.rate, b = Number.isFinite(c.roomAfter) ? c.roomAfter : 0;
      tl.ghosts([a && { lane: c.lane, start: c.start - a, end: c.start, kind: 'slip', row: row(c), rowSpan: c.rowSpan }, b && { lane: c.lane, start: c.end, end: c.end + b, kind: 'slip', row: row(c), rowSpan: c.rowSpan }].filter(Boolean));
      readout.at(g_, says(changed(tl, c.offset - it.draft.of(c).offset, 0, 'later', 'earlier'), `from ${tl.T.by(c.offset, 0)} in the file`));
    },
    end() { it.draft.tell('slip'); }, cancel() { it.draft.back(); }, click() { if (g.was) tl.pick(clip, { add: mod(g.event) }); }, double() { tl.emit('open', { clip }); },
  };
}

function fading(tl, g, clip, side) {
  if (stuck(clip)) return null;
  const [key, bend, other] = side === 'fade-in' ? ['fadeIn', 'curveIn', 'fadeOut'] : ['fadeOut', 'curveOut', 'fadeIn'], draft = new Draft(tl), s = { ...draft.of(clip), ...clip.fades }, way = key === 'fadeIn' ? 1 : -1, at = (v) => (way > 0 ? s.start + v : s.end - v);
  const put = (v, how = s[bend]) => draft.put(new Map([[clip, { [other]: s[other], [key]: v, [bend]: how }]]), [clip]);
  return {
    move(g_, by) {
      const over = topOf(clip, g_), most = s.end - s.start - s[other], to = free(tl, g_) ? null : tl.nearest([at(s[key]) + by], { without: [clip] }), v = clamp(way * ((to ? to.time : tl.frame(at(s[key]) + by)) - at(0)), 0, most);
      put(v, CURVES[clamp(CURVES.indexOf(s[bend]) - Math.round(g_.dy / 24), 0, 3)]); holds(side, [clip]);
      tl.line(v > 0 && v < most ? to : null);
      readout.at(g_, `${side === 'fade-in' ? 'Fade in' : 'Fade out'} ${tl.T.bars ? tl.T.long(v, s.start) : `${v.toFixed(2)} s`}   ${{ slow: 'slow', line: 'straight', equal: 'even', fast: 'fast' }[clip[bend]]}`, over, tl.x(at(v)));
    },
    end() { draft.tell('fade'); }, cancel() { draft.back(); },
    option: true, double() { put(0); draft.tell('fade'); tl.tidy(); },
  };
}

function levelling(tl, g, clip) {
  if (stuck(clip)) return null;
  const all = (tl.chosen.includes(clip) ? tl.chosen : [clip]).filter((c) => !stuck(c)), draft = new Draft(tl), from = all.map((c) => draft.of(c)), s = draft.of(clip), high = clip.offsetHeight - (clip._view?.top ?? 0);
  let p = toPosition(s.gain, DB);
  const put = (v) => { const by = v - s.gain; draft.put(new Map(from.map((x) => [x.clip, { gain: clamp(Number((x.gain + by).toFixed(2)), DB.min, DB.max) }])), all); };
  return {
    move(g_) {
      p = clamp(p - g_.stepY / high, 0, 1);
      let v = snapTo(fromPosition(p, DB), g_.fine ? 0.01 : 0.1);
      if (!g_.free && Math.abs(v) <= 0.25) v = 0;
      put(v); holds('level', all); readout.at(g_, say(clip.gain, { step: 0.1, unit: 'dB', signed: true }));
    },
    end() { draft.tell('gain'); }, cancel() { draft.back(); }, option: true, double() { put(0); draft.tell('gain'); tl.tidy(); },
  };
}

// The two clips a transition joins, and how far each still goes past the cut.
const joined = (t) => { const on = clipsOn(t.parentElement), cut = t.cut, a = on.findLast((c) => c.start < cut - EPS && Math.abs(c.end - cut) < Math.max(0.05, t.end - cut + EPS)), b = on.find((c) => c.end > cut + EPS && Math.abs(c.start - cut) < Math.max(0.05, cut - t.start + EPS)); return { a, b, cut }; };
export function transition(tl, t, draft = new Draft(tl)) {
  const s = draft.of(t), { a, b, cut } = joined(t), least = tl.T.least;
  let most = Infinity, why = '';
  const high = (v, text) => { if (v < most) { most = v; why = text; } };
  if (t.side !== 'after' && b) high(b.roomBefore, `Start of ${b.label || 'the file'}`); if (t.side !== 'before' && a) high(a.roomAfter, `End of ${a.label || 'the file'}`);
  if (a) high(cut - a.start, ''); if (b) high(b.end - cut, '');
  // `half` is how long it is on each side that it has.
  return { draft, s, cut, set(half) { half = clamp(half, least, most); draft.put(new Map([[t, { start: t.side === 'after' ? cut : cut - half, end: t.side === 'before' ? cut : cut + half }]]), [t]); return half; }, get half() { return Math.max(s.end - cut, cut - s.start); }, most, get why() { return why; } };
}
// Along the line of a level a hand means the clip, and so does a finger that lay still first.
function onLevel(tl, g, clip, body) {
  const level = levelling(tl, g, clip);
  return level && { ...level, clip, turns: (g_) => (g_.held || Math.abs(g_.x - g_.x0) > Math.abs(g_.y - g_.y0) ? body() : level), click() { tl.pick(clip, { add: mod(g.event) }); } };
}
export function pickOver(tl, t) { for (const c of tl.chosen) c.selected = false; for (const x of tl.querySelectorAll('pro-transition')) x.selected = x === t; t.focus(softly); tl.chose(); }
function joining(tl, g, t, edge) {
  // One that stays as it is can be chosen and opened too.
  const picks = { click() { if (tl.chooses) pickOver(tl, t); else empty(tl, g); }, double() { tl.emit('open', { transition: t }); } };
  if (stuck(t)) return picks;
  const it = transition(tl, t), half = it.half;
  return {
    move(g_, by) {
      if (edge === 'move') return;
      const over = topOf(t, g_), want = tl.frame(half + (edge === 'end' ? by : -by)), to = it.set(want); holds(edge, [t]);
      readout.at(g_, want > to + EPS && it.why ? it.why : tl.T.long(t.end - t.start, t.start), over, tl.x(t[edge]));
    },
    end() { it.draft.tell('transition'); }, cancel() { it.draft.back(); },
    ...picks,
  };
}

export function marked(tl, mark, by, { snap = false, part = '', draft = new Draft(tl), without = [mark] } = {}) {
  const s = draft.of(mark), long = s.end === null ? 0 : s.end - s.time, least = tl.T.least, times = part === 'end' ? [s.end + by] : part === 'start' || s.end === null ? [s.time + by] : [s.time + by, s.end + by];
  const to = snap ? tl.nearest(times, { without }) : null, d = by + (to?.by ?? 0);
  const next = part === 'end' ? { end: Math.max(s.time + least, tl.frame(s.end + d)) } : part === 'start' ? { time: clamp(tl.frame(s.time + d), 0, s.end - least) } : (() => { const time = Math.max(0, tl.frame(s.time + d)); return { time, ...(s.end !== null && { end: time + long }) }; })();
  draft.put(new Map([[mark, next]]), [mark]);
  return { to, draft };
}
function marking(tl, g, mark) {
  const part = g.path.find((n) => n.dataset?.trim)?.dataset.trim ?? '', draft = new Draft(tl);
  return {
    move(g_, by) { if (mark.locked || tl.readonly) return; const { to } = marked(tl, mark, by, { snap: !free(tl, g_), part, draft }); tl.line(to); readout.at(g_, `${mark.title_}   ${tl.T.write(part === 'end' ? mark.end : mark.time)}`); },
    end() { draft.tell('mark'); }, cancel() { draft.back(); },
    click() { if (mark.crowd && !g.held) mark.lists((m) => goMark(tl, m)); else goMark(tl, mark); },
    double() { if (!mark.crowd && !stuck(mark)) nameMark(tl, mark); },
  };
}
export function goMark(tl, mark) { if (tl.chooses) for (const m of tl.marks) m.selected = m === mark; if (mark.changedBy) { mark.changedBy = ''; mark.emit('seen', { mark }); } tl.stopAt(mark); mark.focus(softly); tl.goOn(); tl.seek(mark.time, true); tl.reveal(); tl.emit('mark', { mark }); }
// A mark is too small to write in, so its name is written in a field over it.
export function nameMark(tl, mark) {
  const box = Object.assign(document.createElement('div'), {}), r = mark.getBoundingClientRect(), on = tl.getBoundingClientRect();
  box.style.cssText = `position:absolute;z-index:9;left:${Math.min(r.left - on.left, on.width - 168)}px;top:${Math.max(0, r.top - on.top - 3)}px;width:160px;height:max(24px,var(--pro-small))`;
  tl.shadowRoot.append(box);
  const field = rename(mark, box, { value: mark.label || ' ', keep: (label) => { const from = mark.label; mark.label = label; mark.tells({ label: from }); } });
  if (!mark.label) field.value = '';
  const gone = new MutationObserver(() => { if (!field.isConnected) { gone.disconnect(); box.remove(); } }); gone.observe(box, { childList: true });
}

function looping(tl, g, el) {
  const part = g.path.find((n) => n.dataset?.trim)?.dataset.trim ?? 'move', from = tl.looped, { loopStart: a, loopEnd: b } = from, least = tl.T.least;
  return {
    move(g_, by) {
      const times = part === 'move' ? [a + by, b + by] : [(part === 'start' ? a : b) + by], to = free(tl, g_) ? null : tl.nearest(times, { without: ['loopStart', 'loopEnd'] }), d = by + (to?.by ?? 0);
      const start = part === 'move' ? Math.max(0, tl.frame(a + d)) : part === 'start' ? clamp(tl.frame(a + d), 0, b - least) : a;
      tl.loops({ loopStart: start, loopEnd: part === 'move' ? start + b - a : part === 'end' ? Math.max(a + least, tl.frame(b + d)) : b });
      tl.line(to); readout.at(g_, `${tl.T.write(part === 'end' ? tl.loopEnd : tl.loopStart)}   ${tl.T.long(tl.loopEnd - tl.loopStart, tl.loopStart)}`);
    },
    end() { tl.tells(from); }, cancel() { tl.loops(from); },
    click() { (part === 'move' ? el : g.path.find((n) => n.dataset?.trim)).focus(softly); },
    double() { const all = tl.chosen, to = all.length ? { loopStart: Math.min(...all.map((c) => c.start)), loopEnd: Math.max(...all.map((c) => c.end)) } : { loopStart: 0, loopEnd: tl.length }; tl.setLoop({ loop: true, ...to }); },
  };
}

// A stretch of time, on the ruler or over the lanes it crosses.
function ranging(tl, g, how) {
  const was = [tl.rangeStart, tl.rangeEnd, tl.rangeLanes], part = how === 'new' ? 'new' : g.path.find((n) => n.dataset?.trim)?.dataset.trim ?? 'move', t0 = tl.at(g.x0), a0 = laneAt(tl, g.y0), over = how === 'new' && !g.path.includes(tl.$('.top'));
  return {
    move(g_, by) {
      const snap = (t) => { const s = tl.snapped(t, free(tl, g_)), to = free(tl, g_) ? null : tl.nearest([t], { without: ['rangeStart', 'rangeEnd'] }); tl.line(to); return clamp(tl.frame(to ? to.time : t), 0, s.time > tl.last ? tl.last : Infinity); };
      let [a, b] = was, lanes = was[2];
      if (part === 'new') { a = snap(t0); b = snap(t0 + by); if (over) { const rows = tl.rows, i = rows.indexOf(a0), k = rows.indexOf(laneAt(tl, g_.y)); lanes = i < 0 ? null : rows.slice(Math.min(i, k < 0 ? i : k), Math.max(i, k) + 1); } else lanes = null; }
      else if (part === 'move') { const start = Math.max(0, snap(a + by)); b = start + b - a; a = start; } else if (part === 'start') a = snap(a + by); else b = snap(b + by);
      tl.setRange(a, b, { lanes, done: false }); readout.at(g_, `${tl.T.write(tl.rangeStart)}   ${tl.T.long(tl.rangeEnd - tl.rangeStart, tl.rangeStart)}`);
    },
    end() { tl.setRange(tl.rangeStart, tl.rangeEnd); }, cancel() { tl.setRange(was[0], was[1], { lanes: was[2] }); },
    click() { if (how === 'new') empty(tl, g); else if (g.fine) tl.nearerEnd(tl.snapped(t0, g.free)); else (g.path.find((n) => n.dataset?.trim))?.focus(softly); },
    double(g_) { if (how === 'new' && over) adding(tl, g_); },
  };
}

// The end of the whole piece, and the width of the heads. `restore` sets one and tells it.
function ending(tl) {
  const from = { length: tl.length };
  return { edge: false, move(g, by) { const s = tl.snapped(from.length + by, g.free); tl.restore({ length: Math.max(tl.T.least, tl.frame(s.to ? s.to.time : from.length + by)) }); tl.line(s.to); readout.at(g, tl.T.write(tl.length)); }, end() { tl.tells(from); }, cancel() { tl.restore(from); } };
}
function heading(tl, g) {
  const from = { head: tl.head }, wide = tl.view.head, one = wide / (tl.head ?? 136);
  let to = wide;
  return { edge: false, move(g_) { to = (wide + g_.dx) / one; tl.restore({ head: Math.round(to < 72 ? 48 : clamp(to, 72, 320)) }); }, end() { tl.tells(from); }, cancel() { tl.restore(from); }, option: true, double() { tl.restore({ head: null }); tl.tells(from); } };
}

// Its line is taken once the hand goes: a press that stays is for the clip under it.
function seeking(tl, g, clip) { const t0 = tl.time; return { move(g_, by) { tl.goOn(); tl.seek(t0 + by, g_.free); }, cancel() { tl.goes(t0); }, click() { if (!clip) return; if (tl.chooses) tl.pick(clip); else empty(tl, g); clip.focus(softly); }, double() { if (clip) tl.emit('open', { clip }); } }; }
// Twice on an empty place asks for something there, such as a note.
function adding(tl, g) {
  const lane = g.path.find((n) => n.localName === 'pro-lane') ?? (g.path.includes(tl.$('.gap')) ? tl.$('.gap').at.lane : null);
  if (!lane || lane.locked || tl.readonly || !hears(tl, 'add')) return;
  const { time } = tl.snapped(tl.at(g.x0), free(tl, g)); tl.ask('add', { lane, lanes: [lane], time, start: time, end: time });
}
function empty(tl, g) {
  const seek = tl.emptyPress !== 'clear';
  if (tl.emptyPress !== 'seek') { if (tl.chooses) for (const m of [...tl.marks, ...tl.querySelectorAll('pro-transition')]) m.selected = false; if (tl.chooses) tl.choose(null); if (tl.rangeStart !== null) tl.setRange(null, null); }
  if (seek) { tl.goOn(); tl.seek(tl.at(g.x0), g.free); }
}
function boxing(tl, g) {
  if (!tl.chooses) return { edge: false, click() { empty(tl, g); }, double(g_) { adding(tl, g_); } };
  const add = g.event.shiftKey || mod(g.event), had = add ? tl.chosen : [], wide = tl.$('.wide'), x0 = tl.at(g.x0), y0 = g.y0 - wide.getBoundingClientRect().top;
  return {
    move(g_) {
      const box = tl.$('.box'), w = wide.getBoundingClientRect(), ax = tl.x(x0), ay = y0 + w.top, [x1, x2] = [ax, g_.x].sort((a, b) => a - b), [y1, y2] = [ay, g_.y].sort((a, b) => a - b);
      if (!tl.gap) tl.gapped(null);
      box.hidden = false; Object.assign(box.style, { left: `${x1 - w.left}px`, top: `${y1 - w.top}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px` });
      const [a, b] = [tl.at(x1), tl.at(x2)];
      for (const l of tl.rows) { const r = l.box, in_ = r.top < y2 && r.bottom > y1; for (const c of l.clips) c.selected = had.includes(c) || (in_ && c.start < b && c.end > a && (l.many < 2 || (() => { const k = c.getBoundingClientRect(); return k.top < y2 && k.bottom > y1; })())); }
    },
    end() { tl.chose(); }, cancel() { for (const c of tl.clips) c.selected = had.includes(c); tl.chose(); }, click() { empty(tl, g); }, double(g_) { adding(tl, g_); },
  };
}
const gapAt = (tl, lane, t) => { if (!lane?.clips) return null; const on = clipsOn(lane), a = on.filter((c) => c.end <= t + EPS).reduce((n, c) => Math.max(n, c.end), -1), b = on.find((c) => c.start >= t - EPS)?.start; return on.some((c) => c.start < t && c.end > t) || a < 0 || b === undefined || b - a < tl.T.least ? null : { lane, start: a, end: b }; };

// The row of an open lane under a height of the screen, or the first with room at a time.
export function rowAt(tl, lane, { y, t }) {
  if (!open(lane)) return undefined;
  const many = tl.brush?.rowSpan ?? 1, r = lane.$('.body').getBoundingClientRect(), last = lane.many - many;
  if (y !== undefined) return kept(lane, Math.floor((y - r.top) / r.height * lane.many), many);
  for (let i = 0; i <= last; i += 1) if (!lane.clips.some((c) => meets(c, i, many) && c.start <= t + EPS && c.end > t + EPS)) return i;
  return 0;
}
// The brush lays its own length at the grid, or what is drawn, in whole steps of it.
export function stroke(tl, lane, t, { to = null, exact = false, row: at } = {}) {
  const grid = exact ? null : gridOf(tl.T, tl), brush = tl.brush ?? {}, cell = (x) => (grid ? grid.cell(x) : [tl.frame(x), tl.frame(x) + tl.T.least]), [a, b] = cell(t);
  let start = a, end = brush.length ? a + brush.length : grid ? b : a + 1;
  if (to !== null) { const [c, d] = cell(to); start = Math.min(a, c); end = grid ? Math.max(b, d) : Math.max(a, c, start + tl.T.least); }
  if (!tl.paintsOver) {
    const on = clipsOn(lane).filter((c) => at === undefined || meets(c, at, brush.rowSpan)), under = on.find((c) => c.start <= t + EPS && c.end > t + EPS), before = on.filter((c) => c.end <= t + EPS).reduce((n, c) => Math.max(n, c.end), 0);
    if (under) { const by = under.end - start; start = under.end; end = to === null ? end + by : Math.max(end, start); } else start = Math.max(start, before);
    const next = on.find((c) => c.start >= Math.max(start, t) - EPS && c !== under); if (next) end = Math.min(end, next.start);
  }
  return end - start < tl.T.least - EPS ? null : { start: tl.frame(start), end: tl.frame(end) };
}
function painting(tl, g, clip, lane) {
  if (g.copy) { if (!clip) return null; return { click() { tl.brush = brushOf(clip); tl.emit('brush', { clip, brush: tl.brush }); } }; }
  if (!lane || lane.locked || lane.tiles && false) return null;
  const t = tl.at(g.x0), rows = tl.rows, row = rowAt(tl, lane, { y: g.y0 }), on = row === undefined ? {} : { row }; let now = null, lanes = [lane];
  const show = (g_, to) => {
    if (tl.brush?.across) { const a = rows.indexOf(lane), b = rows.indexOf(laneAt(tl, g_.y)); lanes = rows.slice(Math.min(a, b < 0 ? a : b), Math.max(a, b) + 1).filter((l) => !l.locked); }
    now = stroke(tl, lane, t, { to, exact: free(tl, g_), row });
    const b = tl.brush ?? {};
    tl.ghosts(now ? lanes.map((l) => ({ lane: l, ...now, ...on, rowSpan: b.rowSpan, label: b.label, colour: tint(b.color) || 'var(--pro-raised)' })) : []);
    if (now) readout.at(g_, `${tl.T.long(now.end - now.start, now.start)} long`);
  };
  const lay = () => { if (now) tl.ask('add', { lanes, ...now, ...on, brush: tl.brush, over: tl.paintsOver ? lanes.flatMap((l) => l.clips.filter((c) => (row === undefined || meets(c, row, tl.brush?.rowSpan)) && c.start < now.end - EPS && c.end > now.start + EPS)) : [] }); };
  show(g, null);
  return { fingers: true, move(g_, by) { show(g_, t + by); }, end: lay, click: lay, cancel() {}, double() { if (clip && tl.double === 'erase') tl.ask('erase', { clips: [clip], lanes: [lane], start: clip.start, end: clip.end }); } };
}

function erasing(tl, g, clip, lane) {
  const grid = gridOf(tl.T, tl), hit = new Set(clip && !stuck(clip) ? [clip] : []), t0 = tl.at(g.x0), lanes = new Set(lane ? [lane] : []); let last = t0, a = t0, b = t0;
  const wash = () => { for (const c of tl.clips) inState(c, 'wiped', hit.has(c)); };
  const clear = () => { hit.clear(); wash(); };
  wash();
  return {
    move(g_, by) {
      const t = t0 + by, over = laneAt(tl, g_.y); if (over) lanes.add(over);
      a = Math.min(a, t); b = Math.max(b, t);
      for (const c of over?.clips ?? []) if (!stuck(c) && c.start < Math.max(last, t) && c.end > Math.min(last, t)) hit.add(c);
      last = t; wash();
      if (grid) tl.ghosts([...lanes].map((l) => ({ lane: l, start: grid.cell(a)[0], end: grid.cell(b)[1], kind: 'wipe' })));
    },
    end() { const all = [...hit]; clear(); if (grid) { [a, b] = [grid.cell(a)[0], grid.cell(b)[1]]; } else if (all.length) { a = Math.min(...all.map((c) => c.start)); b = Math.max(...all.map((c) => c.end)); } if (all.length) tl.ask('erase', { clips: all, lanes: [...lanes], start: a, end: b, ...(grid && { steps: true }) }); },
    click() { const [c] = hit; clear(); if (c) tl.ask('erase', { clips: [c], lanes: [c.parentElement], start: c.start, end: c.end }); }, cancel: clear,
  };
}

function cutting(tl, g) {
  let t = tl.snapped(tl.at(g.x0), free(tl, g)).time, every = g.copy, lane = laneAt(tl, g.y0);
  const t0 = tl.at(g.x0), cut = () => { const clips = (every ? tl.rows : [lane]).filter(Boolean).flatMap(clipsOn).filter((c) => !stuck(c) && c.start < t - EPS && c.end > t + EPS); if (clips.length) tl.ask('split', { clips, lanes: [...new Set(clips.map((c) => c.parentElement))], time: t, start: t, end: t }); };
  return { move(g_, by) { every = g_.copy; lane = laneAt(tl, g_.y); const s = tl.snapped(t0 + by, free(tl, g_)); t = s.time; blade(tl, t, every ? null : lane, s.to); }, end: cut, click: cut, cancel() {} };
}
// Where the razor will cut: over one lane, or with ⌥ over all.
function blade(tl, t, lane, to) {
  const el = tl.$('.razor'), r = lane?.box;
  el.hidden = false; el.classList.toggle('one', Boolean(lane)); el.style.left = tl.pc(t); el.style.top = lane ? `${r.top - tl.$('.above').getBoundingClientRect().top}px` : '0'; el.style.height = lane ? `${r.height}px` : '';
  el.style.background = to ? 'var(--pro-guide)' : ''; el.firstChild.textContent = tl.T.write(t);
}

// The act that belongs to a press.
function pick(tl, g) {
  const { path, event: e } = g, by = (name) => path.find((n) => n.localName === name), grip = path.find((n) => n.dataset?.grip), clip = by('pro-clip'), lane = by('pro-lane');
  // Chrome moves a finger's press to a small thing near it. Which part of a clip it was is asked by the place.
  const trim = clip ? clip.shadowRoot.elementFromPoint(g.x0, g.y0)?.closest('[data-trim]') : path.find((n) => n.dataset?.trim);
  if (path.some((n) => n.dataset?.press !== undefined || n.slot === 'tools' || n.slot === 'corner' || n.slot === 'range' || n.slot === 'add' || (n.localName === 'pro-automation' && !tl.readonly))) return null;
  const seam = seamAt(tl, path); if (seam) return seam.cut ? joiningCut(tl, seam.cut) : { click() { closeGap(tl, seam.gap); } };
  switch (grip?.dataset.grip) { case 'brace': return tl.readonly ? null : looping(tl, g, grip); case 'chosen': return ranging(tl, g, 'old'); case 'last': return tl.readonly ? null : ending(tl); case 'head': return heading(tl, g); default: }
  const mark = by('pro-mark'); if (mark) return marking(tl, g, mark);
  if (path.includes(tl.$('.top'))) return tl.upper(g) ? ranging(tl, g, 'new') : null;
  if (path.some((n) => n.classList?.contains('lane-head'))) return null;
  const pen = e.pointerType === 'pen', tip = pen && (e.button === 5 || e.buttons & 32) ? 'erase' : pen && tl.brush ? 'paint' : tl.tool, tool = tl.readonly ? 'select' : tip, hit = path.find((n) => n.classList?.contains('cross'));
  if (tool === 'paint') return painting(tl, g, clip, lane);
  if (tool === 'erase') return erasing(tl, g, clip, lane);
  if (tool === 'razor') return cutting(tl, g);
  if (tool === 'select' && clip && takesLine(tl, g.x0, e, clip, trim)) return seeking(tl, g, clip);
  // Where nothing is chosen, what stays as it is is no more than the place under it, but for that it opens.
  const over = by('pro-transition'), at = over ?? clip, still = at && !tl.chooses && stuck(at) && { double() { tl.emit('open', over ? { transition: over } : { clip }); } };
  if (clip && tool !== 'automate' && !still) {
    g.was = tl.chooses && clip.selected;
    if (tl.chooses && !clip.selected && !['fade-in', 'fade-out', 'level'].includes(trim?.dataset.trim)) tl.pick(clip, { add: mod(e), run: e.shiftKey && !mod(e), alone: g.copy });
    if (!stuck(clip) || tl.readonly) clip.focus(softly);
    const part = tool === 'slip' ? 'slip' : trim?.dataset.trim ?? 'move';
    const body = () => (lane?.tiles ? sliding(tl, g, clip) : moving(tl, g, clip));
    const act = part === 'slip' ? slipping(tl, g, clip) : part === 'fade-in' || part === 'fade-out' ? fading(tl, g, clip, part) : part === 'level' ? onLevel(tl, g, clip, body) : part !== 'move' ? trimming(tl, g, clip, part) : body();
    if (!act) return { click() { if (!tl.chooses) empty(tl, g); else if (g.was || !clip.selected) tl.pick(clip, { add: mod(e) }); }, double() { tl.emit('open', { clip }); } };
    return tl.chooses ? act : { ...act, click() { empty(tl, g); } };
  }
  if (over && !still) return joining(tl, g, over, trim?.dataset.trim ?? 'move');
  if (hit && !still) return crossing(tl, g, hit, trim?.dataset.trim ?? 'cross');
  if (!lane && !path.includes(tl.$('.all'))) return null;
  if (byLine(tl, g.x0)) return { ...seeking(tl, g), ...still };
  // A gap is chosen by a press, and is an empty place like any other to a hand that goes on to drag.
  const gap = tl.gaps && tl.chooses && !e.shiftKey && !tl.readonly && (path.includes(tl.$('.gap')) ? tl.$('.gap').at : gapAt(tl, lane, tl.at(g.x0)));
  return { ...(tl.emptyDrag === 'range' ? ranging(tl, g, 'new') : boxing(tl, g)), ...still, ...(gap && { click() { tl.choose(null); tl.gapped(gap, true); } }) };
}
// Over the body of a clip the line of the playhead goes before it, and the clip's ends
// before the line. With a key held it is the clip that is meant.
const takesLine = (tl, x, e, clip, trim) => byLine(tl, x) && !trim && e.pointerType !== 'touch' && !e.shiftKey && !e.altKey && !mod(e) && clip.offsetWidth > 24;
const byLine = (tl, x) => Math.abs(x - tl.x(tl.time)) <= (tl.view.u > 1.2 ? 12 : 4);

export function hands(tl) {
  const scroll = tl.$('.scroll'), inset = {};
  let act = null, done = null, last = null, x0 = 0, sole = false;
  const go = (g) => { last = g; act.move?.(g, (g.dx + scroll.scrollLeft - x0) / tl.zoom); };
  const edge = edgeScroll(scroll, { inset, moved: () => act && last && go(last) });
  // A press beside all that takes the focus leaves it with nothing, and the keys would be the page's: they stay with what is chosen, or with the playhead.
  const keeps = () => { if ((deepActive() ?? document.body) !== document.body) return; const [c] = tl.chosen; if (c) tl.stopAt(c); (c ?? tl.$('.way')).focus(softly); };
  const over = () => { const a = act; scroll.classList.remove('moves'); if (sole) inState(tl, 'sole', sole = false); edge.stop(); act = null; last = null; tl.tidy(); return a; };
  // A finger scrolls. It moves what is chosen already, or what it has held still on,
  // and held still on an empty place it draws a box.
  const direct = (g) => { const c = g.path.find((n) => n.localName === 'pro-clip'); return (c?.selected && !stuck(c)) || g.path.some((n) => n.dataset?.grip || n.dataset?.trim === 'cross' || (n.localName === 'pro-transition' && n.selected) || (n.localName === 'pro-mark' && !tl.readonly)) || !!seamAt(tl, g.path)?.cut; };
  const how = {
    swipe: (g) => (direct(g) ? null : tl.tool === 'paint' && !g.path.some((n) => n.classList?.contains('lane-head')) ? 'y' : 'both'),
    start: (g) => { act = pick(tl, g); if (!act) return false; x0 = scroll.scrollLeft; return undefined; },
    taken: () => { if (act?.clip) for (const c of tl.chosen) if (!stuck(c)) c.toggleAttribute('held', true); },
    move: (g) => { if (!act) return; const first = !scroll.classList.contains('moves'); act = act.turns?.(g) ?? act; tl.take(); scroll.classList.add('moves'); Object.assign(inset, { left: tl.view.head, top: tl.$('.top').offsetHeight }); if (act.edge !== false) edge.move(g.x, g.y); go(g); if (first && (act.clip?.selected || tl.querySelector('pro-clip[held]'))) inState(tl, 'sole', sole = true); }, // What it does to a clip is seen on that one alone: the others step back.
    end: (g) => { const a = over(); if (a?.dropped) a.cancel?.(g); else a?.end?.(g); tl.tidy(); tl.leave(); keeps(); },
    cancel: (g) => { const a = over(); a?.cancel?.(g); tl.tidy(); tl.leave(); keeps(); },
    click: (g) => { done = over(); done?.click?.(g); keeps(); },
    double: (g) => done?.double?.(g), option: () => Boolean(done?.option), // Of what is moved it makes a copy.
  };
  drag(scroll, how);
  drag(scroll, { ...how, button: 5 }); // The other end of a pen.
  // A second finger takes back a stroke that the first one began, and scrolls.
  let two = null;
  tl.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' || e.isPrimary || !act?.fingers) return; act.dropped = true; letGo(tl); two = { id: e.pointerId, x: e.clientX, y: e.clientY }; }, true);
  tl.addEventListener('pointermove', (e) => { if (two?.id !== e.pointerId) return; scroll.scrollLeft -= e.clientX - two.x; scroll.scrollTop -= e.clientY - two.y; two.x = e.clientX; two.y = e.clientY; }, true);
  for (const t of ['pointerup', 'pointercancel']) tl.addEventListener(t, (e) => { if (two?.id === e.pointerId) two = null; }, true);
  scroll.addEventListener('touchmove', (e) => { if (two && e.cancelable) e.preventDefault(); }, { passive: false });
}

// What is said under a pointer that only hovers: where the razor will cut, that the
// playhead can be taken, and that a stretch between two clips is empty.
export function hover(tl) {
  const scroll = tl.$('.scroll');
  scroll.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || e.buttons || tl.held) return;
    const path = e.composedPath(), on = !path.includes(tl.$('.top')) && !path.some((n) => n.classList?.contains('lane-head')), under = path.find((n) => /^pro-(clip|mark|transition|automation)$/.test(n.localName ?? '')), clip = Boolean(under), lane = path.find((n) => n.localName === 'pro-lane');
    const taken = path.some((n) => n.dataset?.trim || n.dataset?.press !== undefined || n.localName === 'button');
    scroll.classList.toggle('line', on && (tl.tool === 'select' || tl.readonly) && (!clip ? byLine(tl, e.clientX) && !taken : under.localName === 'pro-clip' && takesLine(tl, e.clientX, e, under, taken)));
    if (tl.ranges) tl.$('.ruler').classList.toggle('over', tl.upper({ y0: e.clientY }));
    if (tl.tool === 'razor') { if (on) { const s = tl.snapped(tl.at(e.clientX), !tl.snap || mod(e)); blade(tl, s.time, e.altKey ? null : laneAt(tl, e.clientY), s.to); } else tl.$('.razor').hidden = true; }
    if (tl.gaps && tl.chooses && !tl.gap && !tl.readonly && !tl.$('.seams.gaps')) tl.gapped(on && !clip && tl.tool === 'select' ? gapAt(tl, lane ?? (path.includes(tl.$('.gap')) ? tl.$('.gap').at?.lane : null), tl.at(e.clientX)) : null);
  });
  scroll.addEventListener('pointerleave', () => { scroll.classList.remove('line'); tl.$('.razor').hidden = true; if (!tl.gap) tl.gapped(null); });
}

const brushOf = (c) => ({ label: c.label, color: c.color, length: c.end - c.start, kind: c.lane?.kind ?? '', look: c.look, rowSpan: c.rowSpan });

// What comes from outside: a ghost where it will stand, a line between two lanes, or the
// clip that waits for it. A ghost has what is carried drawn in it: its `peaks`,
// and while those are read, how far that is.
export function landing(tl) {
  let at = null, beat = 0;
  const waits = (c) => c?.isPlaceholder && !stuck(c), fills = (clip) => ({ lane: clip.lane, time: clip.start, before: null, clip });
  const find = (d) => {
    if (d.x === undefined) { const on = document.activeElement?.closest?.('pro-timeline pro-clip'), c = document.activeElement?.closest?.('pro-timeline pro-lane') ?? tl.rows.find((l) => l.selected) ?? tl.rows[0]; return waits(on) ? fills(on) : { lane: c, time: tl.time, before: null }; }
    const under = laneAt(tl, d.y)?.clips.find((c) => waits(c) && c.start <= tl.at(d.x) && c.end > tl.at(d.x)), r = under?.getBoundingClientRect(); if (r && d.y >= r.top && d.y < r.bottom) return fills(under);
    const time = tl.at(d.x), to = tl.snap && !d.free ? tl.nearest(d.length ? [time, time + d.length] : [time], {}) : null, lanes = tl.lanes.filter((l) => !l.states.has('folded')), near = lanes.find((l) => Math.abs(l.box.top - d.y) <= 5), last = lanes.at(-1)?.box.bottom;
    return { lane: near || (last !== undefined && d.y > last) ? null : laneAt(tl, d.y), time: Math.max(0, tl.frame(time + (to?.by ?? 0))), before: near ?? null, to };
  };
  const clear = () => { cancelAnimationFrame(beat); tl.tidy(); at = null; };
  const ghost = (d) => {
    if (at.clip) return { lane: at.lane, start: at.clip.start, end: at.clip.end, row: row(at.clip), kind: 'fill' };
    if (!d.length) return { lane: at.lane, start: at.time, end: at.time, kind: 'place' };
    const { peaks = null } = d, reading = typeof d.reading === 'number' && d.reading < 1 ? d.reading : null, it = { lane: at.lane, start: at.time, end: at.time + d.length, label: d.text, colour: 'var(--pro-raised)' };
    return peaks || reading !== null ? { ...it, clip: { peaks, reading, color: d.color || at.lane.color } } : it;
  };
  const it = {
    over(d) {
      at = find(d);
      if (at.lane?.locked) { tl.tidy(); return { refused: `${at.lane.label || 'This lane'} is locked` }; }
      tl.line(at.to ?? null);
      const line = tl.$('.between'); line.hidden = Boolean(at.lane);
      if (!at.lane) { const last = tl.lanes.at(-1), r = (at.before ?? last)?.box; if (r) line.style.top = `${(at.before ? r.top : r.bottom) - tl.$('.above').getBoundingClientRect().top}px`; tl.ghosts([]); } else tl.ghosts([ghost(d)]);
      // What is still read moves on though the hand does not.
      cancelAnimationFrame(beat); if (typeof d.reading === 'number' && d.reading < 1) beat = requestAnimationFrame(() => at && it.over(d));
      return { text: at.clip ? `Into ${at.clip.label || 'this place'}` : at.lane ? `${at.lane.label}, ${tl.T.write(at.time)}` : `A new lane, ${tl.T.write(at.time)}` };
    },
    leave: clear,
    place(d) { const { lane, time, before, clip } = find(d); clear(); return { lane, time, before, ...(clip && { clip }) }; },
  };
  return it;
}
