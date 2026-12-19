// Time as the trade writes it: frames for a picture, bars for music, and the
// ticks and the grid that go with each. No element draws or reads time itself.
import { timecode, read, minus, minutes } from '../core/value.js';

const near = (a, b, by = 1e-6) => Math.abs(a - b) < by;
const LONG = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 18000, 36000, 86400];
const NONE = {};

// `tempos` are changes on the way: [{ time, tempo, meter }]. A tempo counts
// quarter notes a minute, and `offset` is where bar 1 begins.
// `units` is timecode, bars, clock or seconds, and `format` the app's own words instead.
export function timeOf({ units = 'timecode', fps = 30, tempo = 120, meter = '4/4', offset = 0, tempos, format: own = null } = NONE) {
  const base = Math.max(1, Math.round(fps)), bars = units === 'bars', parts = [];
  // From each part on, one tempo and one meter hold. `q` counts quarter notes from bar 1.
  const add = (time, bpm, sign) => {
    const last = parts.at(-1), [n, d] = String(sign).split('/').map(Number), beat = 4 / (d || 4), len = (n || 4) * beat;
    const q = last ? last.q + (time - last.time) / last.sec : 0, same = last && near(last.len, len) && near(last.beat, beat);
    parts.push({ time, q, sec: 60 / bpm, beat, len, bar: same ? last.bar : last ? last.bar + Math.ceil((q - last.from) / last.len - 1e-6) : 1, from: same ? last.from : q });
  };
  const changes = [...(tempos ?? [])].sort((a, b) => a.time - b.time), first = changes.filter((c) => c.time <= offset + 1e-6).at(-1);
  add(offset, first?.tempo ?? tempo, first?.meter ?? meter);
  let sign = first?.meter ?? meter, bpm = first?.tempo ?? tempo;
  for (const c of changes) if (c.time > offset + 1e-6) add(c.time, bpm = c.tempo ?? bpm, sign = c.meter ?? sign);
  const part = (v, key) => parts.findLast((p) => p[key] <= v + 1e-9) ?? parts[0];
  const quarters = (t) => { const p = part(t, 'time'); return p.q + (t - p.time) / p.sec; };
  const seconds = (q) => { const p = part(q, 'q'); return p.time + (q - p.q) * p.sec; };
  // The bar around a place, and where it begins.
  const barAt = (q) => { const p = part(q, 'q'), i = Math.floor((q - p.from) / p.len + 1e-6); return { ...p, bar: p.bar + i, from: p.from + i * p.len }; };
  const barStart = (bar) => { const p = parts.findLast((x) => x.bar <= bar) ?? parts[0]; return p.from + (bar - p.bar) * p.len; };
  const place = (t) => {
    const q = Math.round(quarters(t) * 960) / 960, b = barAt(q), in_ = q - b.from + 1e-6, beat = Math.floor(in_ / b.beat);
    return [b.bar, beat + 1, Math.floor((in_ - beat * b.beat) / 0.25) + 1];
  };
  const amount = (n, one) => `${minus(Number(n.toFixed(2)))} ${one}${near(n, 1, 0.005) ? '' : 's'}`;

  const T = {
    units, fps, bars, base, parts, own, quarters, seconds, barAt, barStart,
    // The least there is between two places, and a time on one of them.
    least: bars ? parts[0].sec / 16 : units === 'timecode' ? 1 / fps : 0.01,
    frame: (t) => (units === 'timecode' ? Math.round(t * fps) / fps : Number(t.toFixed(6))),
    write: (t) => (own ? String(own(t)) : bars ? minus(place(t).join('.')) : units === 'clock' ? minutes(t, 2) : units === 'seconds' ? `${minus(t.toFixed(2))} s` : timecode(t, fps)),
    // Without what nobody asks for: '3' and not '3.1.1'.
    brief: (t) => { if (!bars || own) return T.write(t); const p = place(t); while (p.length > 1 && p.at(-1) === 1) p.pop(); return minus(p.join('.')); },
    // How long: '12.4 s', '2 bars', '1 bar 2 beats'.
    long(d, at = offset) {
      if (!bars) return Math.abs(d) >= 60 ? minutes(Number(d.toFixed(1)), 1) : `${minus(d.toFixed(Math.abs(d) < 9.95 ? 2 : 1))} s`;
      const p = part(at, 'time'), q = Math.round((quarters(at + d) - quarters(at)) / p.beat * 100) / 100 * p.beat + 1e-6, n = Math.floor(q / p.len), beats = (q - n * p.len) / p.beat;
      return [n && amount(n, 'bar'), (beats > 0.01 || !n) && amount(beats, 'beat')].filter(Boolean).join(' ');
    },
    // The same while it is dragged: whole frames for a picture.
    by: (d, at) => (units === 'timecode' ? timecode(d, fps) : T.long(d, at)),
    spoken: (a, b) => (own ? [a, b].filter((t) => t !== undefined).map(T.write).join(' to ') : b === undefined ? (bars ? `bar ${T.brief(a)}` : T.write(a)) : bars ? `bar ${T.brief(a)} to ${T.brief(b)}` : `${T.write(a)} to ${T.write(b)}`),
    // '1:30', '+2', '−10f', and in bars '5.3'. A sign goes on from `now`.
    read(text, now = 0) {
      const s = text.trim().replaceAll('−', '-').replace(',', '.'), sign = /^[+-]/.exec(s)?.[0], rest = s.replace(/^[+-]\s*/, '');
      const one = /^([\d.]+)\s*(f|fr|frames?|s|sec|m|min|h|bars?|beats?)?$/i.exec(rest);
      if (bars && !sign && /^\d+(\.\d+){0,2}$/.test(rest)) {
        const [bar, beat = 1, sixteenth = 1] = rest.split('.').map(Number), b = barAt(barStart(bar));
        return seconds(barStart(bar) + (beat - 1) * b.beat + (sixteenth - 1) / 4);
      }
      let d = NaN;
      if (one) {
        const n = Number(one[1]), u = (one[2] ?? (bars ? 'bar' : 's')).toLowerCase(), p = part(now, 'time');
        d = u.startsWith('f') ? n / fps : u.startsWith('ba') ? seconds(quarters(now) + n * p.len * (sign === '-' ? -1 : 1)) - now : u.startsWith('be') ? n * p.beat * p.sec : n * (u === 'h' ? 3600 : u.startsWith('m') ? 60 : 1);
        if (u.startsWith('ba')) d = Math.abs(d);
      } else if (rest.includes(':')) d = read(rest, { unit: 'time', fps });
      return sign ? now + (sign === '-' ? -d : d) : d;
    },
  };
  return T;
}
export const PLAIN = timeOf();
// A time as it is drawn: the minutes and seconds to be read, and apart what is less than a
// second, the frames, which stand quiet after them. Bars, and the app's own words, are one.
export const withFrames = (T, text) => { const i = T.bars || T.own ? -1 : text.search(/[:;.]\d+( s)?$/); return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i)]; };
// How time is written where this element stands.
export const timeAt = (el) => el.closest?.('pro-timeline')?.T ?? PLAIN;

// Puts the playhead of what this goes with exactly here, on no frame and no place that pulls.
export const puts = (tl, time) => { tl.line?.(null); (tl.goes ?? tl.seek).call(tl, time, true); };

// What a flag stands on gives way. `nums` are [element, from, to] and `flags` [from, to], in pixels.
export function giveWay(nums, flags) {
  for (const n of nums) { const is = flags.some(([a, b]) => a < n[2] && b > n[1]) ? 'hidden' : ''; if (n.is !== is) n[0].style.visibility = n.is = is; }
}

// A step is so many seconds, or so many quarter notes from each bar on, or so many bars.
const px = (T, s, zoom) => (s.sec ?? (s.bars ? s.bars * Math.min(...T.parts.map((p) => p.len * p.sec)) : s.q * Math.min(...T.parts.map((p) => p.sec)))) * zoom;
function ladder(T) {
  if (T.own?.steps) { const all = [...T.own.steps]; for (let i = 0; i < 16; i += 1) all.push(all.at(-1) * 2); return all.map((sec) => ({ sec, n: sec })); }
  if (T.bars) {
    const { beat, len } = T.parts[0], all = [1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2].filter((q) => q < beat - 1e-6 && near(beat / q % 1, 0)).map((q) => ({ q }));
    return [...all, ...(beat < len ? [{ q: beat }] : []), ...Array.from({ length: 14 }, (_, i) => ({ bars: 2 ** i }))];
  }
  if (T.units === 'timecode') return [...Array.from({ length: T.base - 1 }, (_, i) => i + 1).filter((n) => T.base % n === 0), ...LONG.map((s) => s * T.base)].map((n) => ({ sec: n / T.fps, n }));
  return [...[1, 2, 5, 10, 20, 50, 100, 200, 500].map((n) => ({ sec: n / 1000, n })), ...(T.units === 'clock' ? LONG : [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]).map((s) => ({ sec: s, n: s * 1000 }))];
}
const parts = (big, s) => (big.sec ? near(big.n / s.n, Math.round(big.n / s.n)) : big.bars ? !s.bars || big.bars % s.bars === 0 : !s.bars && near(big.q / s.q % 1, 0));

// The steps of the ruler at this zoom: numbers at least `big` pixels apart, ticks at least `small`.
export function stepsOf(T, zoom, big = 72, small = 8) {
  const all = ladder(T), b = all.find((s) => px(T, s, zoom) >= big && !(s.q < 0.25)) ?? all.at(-1);
  return { big: b, small: all.find((s) => px(T, s, zoom) >= small && parts(b, s)) ?? b };
}
// Every place of a step between two times. `bar` is the first of a bar.
export function lines(T, s, from, to, swing = 0) {
  const out = [];
  if (s.sec) { for (let k = Math.max(0, Math.ceil(from / s.sec - 1e-6)); k * s.sec <= to + 1e-6; k += 1) out.push({ t: k * s.sec, k, bar: false }); return out; }
  for (let bar = T.barAt(T.quarters(from)).bar, end = T.quarters(to) + 1e-6; ; bar += 1) {
    const b = T.barAt(T.barStart(bar) + 1e-7), q0 = T.barStart(bar), last = T.barStart(bar + 1);
    if (q0 > end) return out;
    if (s.bars && (bar - 1) % s.bars) continue;
    for (let k = 0, q = q0; q < last - 1e-6 && q <= end; k += 1, q = q0 + k * s.q + (k % 2 ? swing / 200 * s.q : 0)) {
      const t = T.seconds(q);
      if (t >= from - 1e-6 && t >= 0) out.push({ t, k, bar: k === 0, at: [bar, Math.floor((q - q0 + 1e-6) / b.beat) + 1, q - q0] });
      if (s.bars) break;
    }
  }
}

// Every tick of a ruler: { t, big, text }.
export function ticks({ zoom, from = 0, to, T, wide = 72, small = 8, ...how }) {
  T ??= timeOf(how);
  // The app's own words may be longer than any of ours, so there is as much room as they take.
  if (T.own) wide = Math.max(wide, (Math.max(...[from, to].map((t) => String(T.own(t, 1)).length)) + 1) * Math.max(7, wide / 11));
  const s = stepsOf(T, zoom, wide, small), sec = s.big.sec, places = T.units === 'timecode' || sec >= 1 ? 0 : sec >= 0.1 ? 1 : sec >= 0.01 ? 2 : 3;
  const name = (l) => {
    if (T.own) return String(T.own(l.t, sec ?? px(T, s.big, 1)));
    if (T.bars) { const [bar, beat, q] = l.at, in_ = q - (beat - 1) * T.barAt(T.barStart(bar) + 1e-7).beat; return minus(s.big.bars ? `${bar}` : s.big.q < T.parts[0].beat - 1e-6 ? `${bar}.${beat}.${Math.round(in_ * 4) + 1}` : `${bar}.${beat}`); }
    if (T.units === 'timecode') return s.big.n < T.base ? timecode(l.t, T.fps) : timecode(l.t, T.fps).slice(0, -3);
    if (T.units === 'seconds') return `${minus(l.t.toFixed(places))} s`;
    return minutes(l.t, places);
  };
  const big = new Map(lines(T, s.big, from, to).map((l) => [l.t.toFixed(5), l]));
  return lines(T, s.small, from, to).map((l) => { const b = big.get(l.t.toFixed(5)); return { t: l.t, big: Boolean(b), text: b ? name(b) : '', bar: l.bar }; });
}

// The grid that things are laid on. `grid` is 'off', 'auto', '1/16', '1/8T' or '0.5s'.
export function gridOf(T, { grid = '', zoom, swing = 0 }) {
  const how = grid || (T.bars ? 'auto' : 'off'), note = /^1(?:\/(\d+))?(T?)$/i.exec(how), sec = /^([\d.]+)\s*s$/i.exec(how);
  const s = how === 'auto' ? stepsOf(T, zoom, 72, 12).small : sec ? { sec: Number(sec[1]) } : note ? (note[1] || note[2] ? { q: 4 / Number(note[1] ?? 1) * (note[2] ? 2 / 3 : 1) } : { bars: 1 }) : null;
  if (!s || s.sec === 0) return null;
  // One step on from a place, in seconds.
  const size = (t = 0) => s.sec ?? (() => { const q = T.quarters(t); return T.seconds(q + (s.q ?? s.bars * T.barAt(q).len)) - t; })();
  const between = (a, b) => lines(T, s, a, b, swing);
  return { step: s, size, lines: between, wide: px(T, s, zoom),
    near(t) { let best = null; for (const l of between(t - size(t), t + size(t))) if (best === null || Math.abs(l.t - t) < Math.abs(best - t)) best = l.t; return best; },
    // The stretch of the grid that a place is in.
    cell(t) { const all = between(t - size(t) * 1.5, t + size(t) * 1.5), i = all.findLastIndex((l) => l.t <= t + 1e-6); return [all[i]?.t ?? 0, all[i + 1]?.t ?? t + size(t)]; } };
}
// Whether it is chosen, for a person who does not see it. Where nothing can be, it says nothing.
export function saysChosen(el, on = el.selected, at = el) { if (el.closest('pro-timeline')?.chooses === false) at.removeAttribute('aria-pressed'); else at.setAttribute('aria-pressed', on); }
// Whether a view has the sizes of a finger, at whatever scale: they grow a grip more than the small parts.
export const byHand = (view) => Boolean(view) && view.grip > 28 * view.u;
