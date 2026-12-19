// The keys of the timeline: on a clip, a mark, the ruler and its handles, and the
// commands that act on what is chosen. Whatever a drag does can be done here too.
import { dragging, mod, FINE } from '../core/gesture.js';
import { clamp } from '../core/value.js';
import { byTab, commandOf } from '../core/keys.js';
import { tell } from '../core/text.js';
import { gridOf } from './timeline-time.js';
import { Draft, edging, edgesOf, slip, stroke, rowAt, marked, goMark, nameMark, transition, stuck, pickOver } from './timeline-hands.js';
import { CURVES, DB } from './clip.js';
import { gapsOn, cutsOn, joinAt } from './timeline-seams.js';
import { rename } from '../core/rename.js';
import { isPress, softly } from '../core/press.js';

const used = (e) => { e.preventDefault(); e.stopPropagation(); };
// How far one arrow goes: `key-step` in seconds or beats, else ten frames, or a step of the grid.
export function stride(tl, e, at = tl.time) {
  const T = tl.T, beat = T.bars && T.parts[0].beat * T.parts[0].sec;
  if (tl.keyStep) return Math.max(T.least, tl.keyStep * (beat || 1) * (e.shiftKey ? FINE : 1));
  if (!beat) return (e.shiftKey ? 1 : 10) / T.fps;
  return (gridOf(T, tl)?.size(at) ?? beat) * (e.shiftKey ? FINE : 1);
}
// A run of keys is one change: the first of them remembers how it all was.
function run(tl, how, act) { tl._draft ??= new Draft(tl); const draft = tl._draft; act(draft); tl.tidy(); tl.run(draft, (d) => { tl._draft = null; d.tell(how); }); }

export function rulerKeys(tl, e) {
  if (mod(e)) return;
  const n = stride(tl, e), marks = tl.marks.map((m) => m.time).sort((a, b) => a - b), edges = [...new Set(tl.clips.flatMap((c) => [c.start, c.end]))].sort((a, b) => a - b);
  const next = (all) => all.find((t) => t > tl.time + 1e-4), before = (all) => all.findLast((t) => t < tl.time - 1e-4);
  const to = e.altKey ? { ArrowLeft: before(marks), ArrowRight: next(marks) }[e.key] : { ArrowLeft: tl.time - n, ArrowRight: tl.time + n, PageDown: next(edges) ?? tl.length, PageUp: before(edges) ?? 0, Home: 0, End: tl.length }[e.key];
  if (to === undefined) return;
  used(e); tl.seek(to, true); tl.reveal();
}

// The handles of the ruler: the loop, the range, the end of the piece, the edge of the heads.
export function handleKeys(tl, e) {
  const el = e.currentTarget, part = el.dataset.trim, name = el.closest('[data-grip]').dataset.grip, d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
  if (mod(e) || e.altKey || (tl.readonly && (name === 'brace' || name === 'last'))) return;
  if (name === 'brace' && isPress(e) && !part) { used(e); tl.setLoop({ loop: !tl.loop }); return; }
  if (!d) return;
  used(e);
  const by = d * stride(tl, e), least = tl.T.least, pull = (a, b) => (part === 'start' ? [clamp(tl.frame(a + by), 0, b - least), b] : part === 'end' ? [a, Math.max(a + least, tl.frame(b + by))] : (() => { const k = Math.max(-a, by); return [tl.frame(a + k), tl.frame(b + k)]; })());
  if (name === 'chosen') { const [a, b] = pull(tl.rangeStart, tl.rangeEnd); tl.setRange(a, b); }
  if (name === 'brace') { const from = tl.looped, [a, b] = pull(tl.loopStart, tl.loopEnd); tl.loops({ loopStart: a, loopEnd: b }); tl.run(from, (f) => tl.tells(f)); }
  if (name === 'last') { const from = tl.length, T = tl.T, one = (T.bars ? T.parts[0].len * T.parts[0].sec : 1) * (e.shiftKey ? FINE : 1); tl.restore({ length: Math.max(T.least, tl.frame(from + d * one)) }); tl.run({ length: from }, (f) => tl.tells(f)); }
  if (name === 'head') { const from = { head: tl.head }, was = tl.head ?? 136; tl.restore({ head: d < 0 && was <= 72 ? 48 : clamp(was + d * 8, 72, 320) }); tl.run(from, (f) => tl.tells(f)); }
}

// What a command is about: the range, else what is chosen, else what is under the playhead.
export function subject(tl, here) {
  const { rangeStart: a, rangeEnd: b, time: t } = tl;
  if (a !== null && b !== null) { const lanes = tl.rangeLanes ?? tl.rows; return { clips: lanes.flatMap((l) => l.clips.filter((c) => c.start < b && c.end > a)), lanes, start: a, end: b, range: true }; }
  const all = tl.chosen, clips = all.length ? all : here ? [here] : tl.clips.filter((c) => c.start <= t && c.end > t);
  return { clips, lanes: [...new Set(clips.map((c) => c.parentElement))], start: Math.min(...clips.map((c) => c.start)), end: Math.max(...clips.map((c) => c.end)) };
}
export const hears = (tl, name) => tl.edits === 'all' || tl.edits.split(/\s+/).includes(name);
// Asks the app for what only it can do: to make a clip, or to take one off.
export function ask(tl, what, more) { tl.emit('edit', { do: what, time: more.time ?? more.start ?? tl.time, ...more }); }
const ASKS = ['copy', 'cut', 'paste', 'duplicate', 'join', 'split', 'mute', 'mark', 'transition'];
// What a timeline that is only looked at does not do.
const EDITS = [...ASKS.slice(1), 'remove', 'close', 'trim-in', 'trim-out', 'take-before', 'take-after'];

function command(tl, what, clip, lane) {
  if (!ASKS.includes(what) || !hears(tl, what)) return false;
  if (what === 'mark' || what === 'paste') { ask(tl, what, { time: tl.time, start: tl.time, end: tl.time, clips: [], lanes: [lane ?? (what === 'paste' && tl.rows[0])].filter(Boolean) }); return true; }
  if (what === 'transition') {
    // The cut nearest to the playhead, of the clip or the lane that the keys are on.
    const [cut] = (lane ? [lane] : tl.rows).flatMap(cutsOn).filter((c) => !clip || c.a === clip || c.b === clip).sort((a, b) => Math.abs(a.time - tl.time) - Math.abs(b.time - tl.time));
    if (cut) joinAt(tl, cut); return Boolean(cut);
  }
  const { range, ...it } = subject(tl, what === 'split' ? null : clip);
  if (what === 'split' && !range) { it.clips = it.clips.filter((c) => c.start < tl.time - 1e-6 && c.end > tl.time + 1e-6 && !c.locked); it.lanes = [...new Set(it.clips.map((c) => c.parentElement))]; }
  if (!it.clips.length) return false;
  ask(tl, what, { ...it, time: what === 'split' && !range ? tl.time : it.start, ...(what === 'split' && !range && { start: tl.time, end: tl.time }) });
  if (what === 'copy') tell(tl.chosen.length ? `${tl.chosenText} copied` : 'Copied');
  return true;
}

// Taking off: the app does it. What comes after closes up, in the same step, where the
// timeline does that or `close` asks for it this one time.
export function remove(tl, clips, close = false) {
  const lanes = new Set(clips.map((c) => c.parentElement)), moves = new Map(), draft = new Draft(tl), closes = [...tl.rows].filter((l) => !l.locked && (((close || tl.rippling) && (tl.ripple === 'all' || lanes.has(l))) || (l.magnetic && lanes.has(l))));
  for (const l of closes) for (const c of l.clips) {
    if (clips.includes(c)) continue;
    // By all that goes before it, counted once where two of them lie over each other.
    let by = 0, end = -1; for (const r of clips.filter((x) => (tl.ripple === 'all' || x.parentElement === l) && x.start < c.start + 1e-6).sort((a, b) => a.start - b.start)) { by += Math.max(0, Math.min(r.end, c.start) - Math.max(r.start, end)); end = Math.max(end, r.end); }
    if (by > 0) moves.set(c, { start: tl.frame(c.start - by), end: tl.frame(c.start - by) + c.end - c.start });
  }
  for (const l of lanes) if (l.tiles) for (const c of clips.filter((x) => x.parentElement === l)) { const before = l.clips.find((x) => !clips.includes(x) && Math.abs(x.end - c.start) < 1e-3), at = moves.get(before)?.end ?? before?.end; if (before) moves.set(before, { end: Math.max(at, c.end) }); }
  tl.emit('remove', { clips, ...(close && { close }), ...(moves.size && { moves: [...moves].map(([clip, to]) => ({ clip, ...to })) }) });
  // An app that takes them off later moves the rest itself, by `moves`.
  if (moves.size && clips.every((c) => !c.isConnected)) { for (const c of moves.keys()) draft.of(c); draft.put(moves); draft.tell('ripple'); }
}

function clipKeys(tl, e, clip, what) {
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], down = { ArrowUp: -1, ArrowDown: 1 }[e.key], part = e.composedPath()[0].dataset?.trim, set = (tl.chosen.includes(clip) ? tl.chosen : [clip]).filter((c) => !stuck(c)), fixed = !set.includes(clip), n = d && d * stride(tl, e, clip.start), gone = what === 'remove' || what === 'close';
  if (mod(e) && !what) return false;
  // A dot of a fade or the line of the level has the focus.
  if (/^fade/.test(part)) {
    const now = clip.fades;
    const [key, bend, other] = part === 'fade-in' ? ['fadeIn', 'curveIn', 'fadeOut'] : ['fadeOut', 'curveOut', 'fadeIn'], zero = gone;
    if (!d && !zero && !down) return false;
    run(tl, 'fade', (draft) => { draft.of(clip); draft.put(new Map([[clip, down ? { [key]: clip[key], [bend]: CURVES[clamp(CURVES.indexOf(clip[bend]) - down, 0, 3)] } : { [other]: now[other], [key]: zero ? 0 : clamp(tl.frame(now[key] + n), 0, clip.length - now[other]), [bend]: clip[bend] }]])); });
    return true;
  }
  if (part === 'level') {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key], zero = gone;
    if (!by && !zero) return false;
    run(tl, 'gain', (draft) => draft.put(new Map(set.map((c) => { draft.of(c); return [c, { gain: zero ? 0 : clamp(Number((c.gain + by * (e.shiftKey ? 0.1 : 1)).toFixed(2)), DB.min, DB.max) }]; }))));
    return true;
  }
  const to = (c) => { if (!c) return true; tl.stopAt(c); c.focus(softly); tl.reveal(c.start); tl.showLane(c.lane); return true; }, lane = clip.lane, on = [...lane.clips].sort((a, b) => a.start - b.start);
  if (e.key === 'Enter' && clip.proposed && !tl.readonly) { clip.answer(true); return true; }
  if (gone && clip.proposed) { clip.answer(false); return true; }
  if (gone && tl.gap) return false;
  if (gone) { if (set.length) remove(tl, set, what === 'close'); return true; }
  if (e.key === 'F2') { if (!clip.locked && !tl.readonly) nameClip(tl, clip); return true; }
  if (e.key === 'Enter' && (clip.selected || !tl.chooses) && !e.shiftKey) { tl.emit('open', { clip }); return true; }
  if (tl.chooses && (e.key === 'Enter' || (e.key === ' ' && byTab(clip)))) { tl.pick(clip, { add: e.shiftKey }); return true; }
  if (e.key === 'PageDown' || e.key === 'PageUp') {
    const i = on.indexOf(clip), next = on[i + (e.key === 'PageDown' ? 1 : -1)], [a, b] = e.key === 'PageDown' ? [clip, next] : [next, clip];
    if (tl.gaps && tl.chooses && next && b.start - a.end >= tl.T.least && !tl.gap) { tl.gapped({ lane, start: a.end, end: b.start }, true); return true; }
    tl.gapped(null); return to(next);
  }
  if (what === 'take-before' || what === 'take-after') { clip.turnTake(what === 'take-after' ? 1 : -1); return true; }
  if (down && !e.altKey) {
    const rows = tl.rows; for (let i = rows.indexOf(lane) + down; rows[i]; i += down) if (rows[i].clips.length) return to([...rows[i].clips].sort((a, b) => Math.max(0, a.start - clip.start, clip.start - a.end) - Math.max(0, b.start - clip.start, clip.start - b.end))[0]);
    return true;
  }
  if (fixed) return false;
  if (down) {
    const rows = tl.rows, dest = (c) => { for (let i = rows.indexOf(c.parentElement) + down; rows[i]; i += down) if (rows[i].kind === c.parentElement.kind && !rows[i].locked && !rows[i].tiles) return rows[i]; return null; };
    // On a lane with several rows it goes along those first.
    const next = (c) => c.row + down, along = (c) => c.parentElement.many > 1 && c.parentElement.rows !== 'auto' && next(c) >= 0 && next(c) + c.rowSpan <= c.parentElement.many;
    if (set.every(along)) run(tl, 'keys', (draft) => { for (const c of set) draft.of(c); draft.put(new Map(set.map((c) => [c, { ...only(c), row: next(c) }]))); });
    else if (set.every(dest)) run(tl, 'keys', (draft) => { for (const c of set) draft.of(c); draft.put(new Map(set.map((c) => [c, { ...only(c), lane: dest(c), row: down > 0 ? 0 : Math.max(0, (dest(c).many ?? 1) - c.rowSpan) }]))); clip.focus(softly); });
    return true;
  }
  // [ and ] bring an end to the playhead.
  const edge = what === 'trim-in' ? 'start' : what === 'trim-out' ? 'end' : d && e.altKey && !e.shiftKey ? 'end' : null;
  if (edge) {
    run(tl, 'keys', (draft) => {
      // Each step starts from where the last one ended, and the run from where it all began.
      const now = new Draft(tl), it = edging(tl, edgesOf(tl, clip, edge), { how: edge, ripple: tl.rippling || lane.magnetic, stretch: clip.stretch && edge === 'end', draft: now });
      for (const [c, s] of now.was) if (!draft.was.has(c)) draft.was.set(c, s);
      it.set(clamp(tl.frame(d ? clip.end + n : tl.time) - clip[edge], it.lo, it.hi));
      for (const [c, s] of now.was) if (!draft.was.has(c)) draft.was.set(c, s);
    });
    return true;
  }
  if (d && e.altKey) { run(tl, 'slip', (draft) => { const now = slip(tl, set); for (const s of now.from) if (!draft.was.has(s.clip)) draft.was.set(s.clip, s); now.by(-d / tl.T.fps); }); return true; }
  if (d) {
    if (lane.tiles) return false;
    run(tl, 'keys', (draft) => { for (const c of set) draft.of(c); const by = Math.max(n, -Math.min(...set.map((c) => c.start))); draft.put(new Map(set.map((c) => { const start = tl.frame(c.start + by); return [c, { ...only(c), start, end: start + c.end - c.start }]; }))); });
    tl.reveal(d < 0 ? clip.start : clip.end);
    return true;
  }
  return false;
}
// What an earlier key of the run did stays, since a draft puts back what is not named.
const only = (c) => ({ lane: c.parentElement, start: c.start, end: c.end, offset: c.offset, rate: c.rate, row: c.row, fadeIn: c.fadeIn, fadeOut: c.fadeOut, curveIn: c.curveIn, curveOut: c.curveOut, gain: c.gain });
function nameClip(tl, clip) {
  clip.restore ??= (v) => Object.assign(clip, v);
  rename(clip, clip.$('.in'), { value: clip.label });
  tl.reveal(clip.start); // The words begin where the clip does, and a browser brings the middle of a long field into view.
}

function markKeys(tl, e, mark, what) {
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], all = tl.marks.filter((m) => !m.states.has('hid')).sort((a, b) => a.time - b.time);
  if (mod(e)) return false;
  if (d && e.altKey) { if (!mark.locked && !tl.readonly) run(tl, 'mark', (draft) => { const now = new Draft(tl); if (!draft.was.has(mark)) draft.was.set(mark, now.of(mark)); marked(tl, mark, d * stride(tl, e, mark.time), { draft: now }); }); return true; }
  if (d || e.key === 'Home' || e.key === 'End') { const to = d ? all[all.indexOf(mark) + d] : e.key === 'Home' ? all[0] : all.at(-1); if (to) { tl.stopAt(to); to.focus(softly); tl.reveal(to.time); } return true; }
  if (isPress(e)) { if (mark.crowd) mark.lists((m) => goMark(tl, m)); else goMark(tl, mark); return true; }
  if (e.key === 'F2') { if (!stuck(mark)) nameMark(tl, mark); return true; }
  if (what === 'remove' || what === 'close') { if (!mark.locked) tl.emit('remove', { clips: [], marks: [mark] }); return true; }
  return false;
}
function transitionKeys(tl, e, t, what) {
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (mod(e)) return false;
  if (d && !stuck(t)) { run(tl, 'transition', (draft) => { const now = new Draft(tl), it = transition(tl, t, now); if (!draft.was.has(t)) draft.was.set(t, now.of(t)); it.set(it.half + d * (e.shiftKey ? 1 : 10) / tl.T.fps / 2); }); return true; }
  if (what === 'remove' || what === 'close') { if (!stuck(t)) tl.emit('remove', { clips: [], transitions: [t] }); return true; }
  if (e.key === 'Enter') { tl.emit('open', { transition: t }); return true; }
  if (tl.chooses && e.key === ' ' && byTab(t)) { pickOver(tl, t); return true; }
  return false;
}

// What is chosen besides a clip is taken off: a gap, a stretch of time, or clips that have not the focus.
function off(tl, close, lane) {
  if (tl.gap) { closeGap(tl, tl.gap); return true; }
  if (tl.rangeStart !== null && tl.rangeEnd !== null) { const { range, ...it } = subject(tl); ask(tl, 'erase', { ...it, ...(close && { close }) }); return true; }
  // With nothing chosen and the keys on a lane, closing up is about the gap there under the playhead.
  const gap = close && lane && !tl.chosen.length && gapsOn(lane).find((x) => x.start <= tl.time + 1e-6 && x.end > tl.time); if (gap) closeGap(tl, gap);
  if (!tl.chosen.length) return Boolean(gap);
  remove(tl, tl.chosen.filter((c) => !c.locked), close); return true;
}
export function closeGap(tl, { lane, start, end }) { tl.gapped(null); ask(tl, 'close', { clips: [], lanes: [lane], start, end }); }

export function keys(tl, e) {
  if (e.defaultPrevented || e.isComposing || e.composedPath()[0].matches?.('input, textarea, [contenteditable]')) return;
  if (mod(e)) tl._run?.end(); // An undo that comes now has the run before it.
  const on = (name) => (name !== 'pro-lane' && e.target.closest?.('pro-automation') ? null : e.target.closest?.(name)), clip = on('pro-clip'), lane = on('pro-lane'), mark = on('pro-mark'), over = on('pro-transition');
  const { rangeStart: a, rangeEnd: b, time: t } = tl, what = commandOf(e, tl), go = (to) => { if (to === null) return false; tl.goOn(); tl.seek(to, true); tl.reveal(); return true; };
  // What is in the hand is not cut, copied or left behind by a key as well.
  if (what === 'held' || (dragging(tl) && (EDITS.includes(what) || /^choose-/.test(what)))) { used(e); return; }
  if (tl.readonly && EDITS.includes(what)) return;
  if ((clip && clipKeys(tl, e, clip, what)) || (mark && markKeys(tl, e, mark, what)) || (over && transitionKeys(tl, e, over, what)) || command(tl, what, clip, lane)) { used(e); return; }
  // Where nothing is chosen a range is there only when the app asks for one.
  const ranged = tl.chooses || tl.ranges || tl.emptyDrag === 'range', all = (on) => { if (!tl.chooses) return false; for (const c of tl.clips) c.selected = on; tl.chose(); return true; };
  const act = {
    'choose-all': () => all(true), 'choose-none': () => all(false),
    'range-in': () => ranged && tl.setRange(t, b !== null && b > t ? b : Math.max(t, tl.length)), 'range-out': () => ranged && tl.setRange(a !== null && a < t ? a : 0, t), 'range-clear': () => tl.setRange(null, null),
    'to-range-in': () => go(a), 'to-range-out': () => go(b),
    'zoom-in': () => tl.zoomStep(1), 'zoom-out': () => tl.zoomStep(-1), 'zoom-all': () => tl.fit(),
    'lanes-taller': () => tl.taller(1), 'lanes-lower': () => tl.taller(-1), 'lane-fold': () => { const l = lane ?? tl.lanes.find((x) => x.selected); l?.toFold(); return Boolean(l); },
    remove: () => off(tl), close: () => off(tl, true, lane),
  }[what];
  if (act) { if (act() !== false) used(e); return; }
  if (e.key === 'Escape') {
    if (a !== null) { used(e); tl.setRange(null, null); } else if (tl.gap) { used(e); tl.gapped(null); } else if (tl.chooses && tl.chosen.length) { used(e); tl.choose(null); }
    return;
  }
  if (e.key === 'Enter' && !mod(e) && !e.altKey && tl.tool === 'paint' && lane && !lane.locked && !tl.readonly) { used(e); const row = rowAt(tl, lane, { t: tl.time }), now = stroke(tl, lane, tl.time, { row }); if (now) ask(tl, 'add', { lanes: [lane], clips: [], brush: tl.brush, ...now, ...(row !== undefined && { row }), over: [] }); }
}
