// A number with a range: how it is rounded, where it stands on a dial, how it
// is written and how what a person types is read. No element knows any of this.

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const decimals = (step) => {
  const s = String(step);
  if (s.includes('e-')) return Number(s.split('e-')[1]);
  return s.includes('.') ? s.split('.')[1].length : 0;
};

export const snapTo = (v, step, from = 0) => {
  if (!step) return v;
  return Number((from + Math.round((v - from) / step) * step).toFixed(decimals(step) + 2)) || 0;
};
// A part of a step, and where the steps of a range begin, without a tail like 0.010000000000000002.
export const part = (step, of) => Number((step * of).toPrecision(12));
export const offset = (min, step) => { const o = step && Number.isFinite(min) ? min - Math.round(min / step) * step : 0; return Math.abs(o) < step * 1e-6 ? 0 : o; };

// Where a value stands between 0 and 1, and back.
const gain = (db) => 10 ** (db / 60);
const tapers = {
  linear: { to: (v, a, b) => (v - a) / (b - a), from: (p, a, b) => a + p * (b - a) },
  // Equal turns for equal ratios: frequency, zoom, time constants.
  log: { to: (v, a, b) => Math.log(v / a) / Math.log(b / a), from: (p, a, b) => a * (b / a) ** p },
  // Most of a fader's travel for the levels people work at.
  db: {
    to: (v, a, b) => (gain(v) - gain(a)) / (gain(b) - gain(a)),
    from: (p, a, b) => 60 * Math.log10(gain(a) + p * (gain(b) - gain(a))),
  },
  // Under 1 it gives more of the travel to the low end, over 1 to the high one.
  skew: { to: (v, a, b, k) => ((v - a) / (b - a)) ** k, from: (p, a, b, k) => a + p ** (1 / k) * (b - a) },
};
let warned = false;
function taperOf({ min, max, taper = 'linear' }) {
  if (taper !== 'log' || min * max > 0) return tapers[taper] ?? tapers.linear;
  if (!warned) { warned = true; console.warn(`pro-ui: a log range cannot begin at or go through 0 (${min} to ${max}), so it is linear`); }
  return tapers.linear;
}

export const toPosition = (v, spec) => {
  const { min, max, skew = 1 } = spec;
  return max === min ? 0 : clamp(taperOf(spec).to(clamp(v, min, max), min, max, skew > 0 ? skew : 1), 0, 1);
};
export const fromPosition = (p, spec) => taperOf(spec).from(clamp(p, 0, 1), spec.min, spec.max, spec.skew > 0 ? spec.skew : 1);

export const minus = (v) => String(v).replace('-', '−');
const TIGHT = new Set(['%', '°', '×']);
export const pad = (n, to = 2) => String(n).padStart(to, '0');
// A time is cut and never rounded up, so it does not run ahead of what is seen.
// What is a hair short of the next one, by the arithmetic of a computer, is the next.
const cut = (n, hair = 1e-6) => Math.floor(n + hair);
// `1:30` is 90 seconds and `1:02:03` an hour more, as people write them.
const sixties = (parts) => parts.reduce((s, n) => s * 60 + Number(n || NaN), 0);

// 29.97 stands for 30000 frames in 1001 seconds, and so do its brothers.
const rate = (fps) => { const n = Math.round(fps); return Math.abs(fps - n / 1.001) < 0.004 ? n / 1.001 : fps; };
// Drop frame leaves out the first numbers of every minute but the tenth, so that
// the count keeps up with the clock. Only rates near 30 and 60 have it.
const dropped = (fps, drop) => (drop && Math.round(fps) % 30 === 0 && rate(fps) % 1 ? Math.round(fps) / 15 : 0);

// 1:20, 1:02:05, and with `places` 1:20.04.
export function minutes(t, places = 0) {
  const k = 10 ** places, all = cut(Math.abs(t) * k), s = Math.floor(all / k), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${t < 0 && all ? '−' : ''}${h ? `${h}:${pad(m)}` : m}:${pad(s % 60)}${places ? `.${pad(all % k, places)}` : ''}`;
}

// How far a bent line, from nought to one by the two points [x, y, x, y], is up at `x`.
export function bent([ax, ay, bx, by], x) {
  const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3; let lo = 0, hi = 1;
  for (let i = 0; i < 40; i += 1) { const t = (lo + hi) / 2; if (at(ax, bx, t) < x) lo = t; else hi = t; }
  return at(ay, by, (lo + hi) / 2);
}

export function timecode(seconds, fps = 30, drop = false) {
  const n = Math.round(fps), d = dropped(fps, drop), all = cut(Math.abs(seconds) * rate(fps), 0.01);
  const ten = n * 600 - 9 * d, over = all % ten;
  const count = all + (d ? 9 * d * Math.floor(all / ten) + d * Math.max(0, Math.floor((over - d) / (n * 60 - d))) : 0);
  const s = Math.floor(count / n), m = Math.floor(s / 60);
  return `${seconds < 0 && all ? '−' : ''}${s >= 3600 ? `${Math.floor(m / 60)}:${pad(m % 60)}` : pad(m)}:${pad(s % 60)}${d ? ';' : ':'}${pad(count % n)}`;
}
const bar = ({ tempo = 120, meter = '4/4' }) => { const [beats, of] = String(meter).split('/').map(Number); return { beats: beats || 4, parts: 16 / (of || 4), long: 15 / tempo }; };

// What is written in a way of its own, and how each is read back. `read` answers
// nothing for what is written as a plain number.
const ways = {
  time: {
    write: (v, { fps = 30, drop }) => timecode(v, fps, drop),
    read(t, { fps = 30, drop }) {
      const parts = t.split(/[:;]/);
      if (parts.length < 3) return undefined;
      const frame = Number(parts.pop() || NaN), s = sixties(parts), m = Math.floor(s / 60), d = dropped(fps, drop || t.includes(';'));
      return (s * Math.round(fps) + frame - d * (m - Math.floor(m / 10))) / rate(fps);
    },
  },
  clock: {
    write(v, { digits }) {
      const places = digits ?? 1, per = 10 ** places, all = cut(Math.abs(v) * per), s = Math.floor(all / per), m = Math.floor(s / 60);
      return `${v < 0 && all ? '−' : ''}${m >= 60 ? `${Math.floor(m / 60)}:${pad(m % 60)}` : m}:${pad(s % 60)}${places ? `.${pad(all % per, places)}` : ''}`;
    },
  },
  // Bar, beat and sixteenth. The first is 1.1.1, and what comes before it is bar 0.
  bars: {
    write(v, spec) { const { beats, parts, long } = bar(spec), n = cut(v / long), b = Math.floor(n / parts); return [Math.floor(b / beats) + 1, b - Math.floor(b / beats) * beats + 1, n - b * parts + 1].join('.').replace('-', '−'); },
    // The sign is the bar's alone: −1.4.1 is the last beat of that bar.
    read(t, spec, sign) {
      if (!/^\d+(\.\d+){0,2}$/.test(t)) return undefined;
      const { beats, parts, long } = bar(spec), [b, beat = 1, part = 1] = t.split('.').map(Number);
      return sign * (((sign * b - 1) * beats + beat - 1) * parts + part - 1) * long;
    },
  },
  pan: {
    write: (v, { panRange = 100 }) => { const n = Math.round(v / panRange * 100); return n === 0 ? 'C' : `${n < 0 ? 'L' : 'R'} ${Math.abs(n)}`; },
    read(t, { panRange = 100 }) {
      if (/^c/i.test(t)) return 0;
      const side = t.match(/[lr]/i)?.[0], n = Number(t.replace(/[lr%]/gi, ''));
      return (side && n ? Math.abs(n) * (/l/i.test(side) ? -1 : 1) : n) * panRange / 100;
    },
  },
};

// Returns [number, unit], so the two can be drawn apart.
export function write(v, spec = {}) {
  const { step = 1, unit = '', signed = false, floor = '', min, digits = null, whole = false } = spec;
  if (floor && v <= min) return [floor, unit];
  if (ways[unit]) return [ways[unit].write(v, spec), ''];
  // The number that is printed chooses the unit: 999.6 Hz is 1.00 kHz, and 0.05 s is 50 ms.
  const large = Math.abs(v), larger = { Hz: 'kHz', ms: 's' }[unit];
  if (larger && large >= 999.5) return [minus((v / 1000).toFixed(Math.max(digits ?? 0, large >= 9995 ? 1 : 2))), larger];
  const small = unit === 's' && digits === null && large > 0 && large < 0.0995, n = small ? v * 1000 : v, is = small ? 'ms' : unit === 'deg' ? '°' : unit, size = Math.abs(n);
  let places = digits ?? Math.max(0, decimals(step) - (small ? 3 : 0));
  if (digits === null) {
    if (is === 'ms' && size < 9.95 && size > 0 && !whole) places = Math.max(places, 1);
    if (is === 'Hz' && size < 0.995 && size > 0) places = Math.max(places, 2);
    // A number between two steps shows what it needs, two places more at the most.
    for (const most = places + 2, near = step * (small ? 1000 : 1) / 100 || 1e-9; places < most && Math.abs(n - Number(n.toFixed(places))) > near;) places += 1;
  }
  // Nought has no sign.
  const text = Number(n.toFixed(places)) === 0 ? (0).toFixed(places) : minus(n.toFixed(places));
  return [signed && /[1-9]/.test(text) && n > 0 ? `+${text}` : text, is];
}

export const say = (v, spec) => {
  const [n, unit] = write(v, spec);
  return unit ? `${n}${TIGHT.has(unit) ? '' : ' '}${unit}` : n;
};

// How wide a text is where numbers stand, in `ch`: a figure is one, a point or a space half of
// one, a % or an M one and a half. It is a little over what the usual faces have, so what is kept holds it.
export const broad = (text) => [...text].reduce((n, c) => n + (/\d/.test(c) ? 1.03 : /[\s.,:;'|ijl]/.test(c) ? 0.52 : /[mMW%∞\u2e80-\uffff]/.test(c) ? 1.56 : /[A-Zw]/.test(c) ? 1.3 : 1.1), 0);

// How many letters the longest number of a range takes, or with `wide` how many `ch`, so that a
// place can be kept for it and nothing beside it moves. 0 for a range without ends.
const longest = new Map(), written = new WeakMap();
export function fixed(spec, wide = false) {
  const { min, max, step = 1, format } = spec;
  if (!Number.isFinite(max - min)) return 0;
  const key = ['min', 'max', 'step', 'unit', 'signed', 'floor', 'digits', 'whole', 'fps', 'drop', 'panRange', 'tempo', 'meter'].map((k) => spec[k]).join() + wide;
  if (format && !written.has(format)) written.set(format, new Map());
  const known = format ? written.get(format) : longest;
  if (!known.has(key)) {
    const some = [min, max, 0];
    for (let k = -3; k < 7; k += 1) for (const n of [10 ** k, 8.8 * 10 ** k, 10 ** k - step]) some.push(n, -n);
    known.set(key, Math.max(...some.map((v) => (format ?? say)(clamp(snapTo(v, step, offset(min, step)), min, max), spec)).map(wide ? broad : (text) => text.length)));
  }
  return known.get(key);
}

// What a person may type: 12, 12.5, 12,5, −3, 1.2k, 50%, 1:30, 00:12:10, 1920/2, L 20.
// Letters between two numbers, as in 1920x1080, leave two, and that is none.
export function read(text, spec = {}) {
  const { unit = '', floor = '', min } = spec;
  let t = text.trim().replaceAll('−', '-').replace(/\s+/g, ' ');
  if (!t) return NaN;
  if (floor && (t === floor.replace('−', '-') || /^-?(inf|∞)/i.test(t))) return min;
  const sign = t.startsWith('-') ? -1 : 1, bare = t.replace(/^[-+]\s*/, '');
  const own = ways[unit]?.read?.(bare, spec, sign);
  if (own !== undefined) return sign * own;
  if (bare.includes(':')) return sign * sixties(bare.split(':')) * (unit === 'ms' ? 1000 : 1);
  // 1.2 s in a field of ms, 250 ms in a field of s.
  if (unit === 'ms' && /[\d.]\s*s(ec)?$/i.test(t)) t = `(${t.replace(/\s*s(ec)?$/i, '')})*1000`;
  if (unit !== 'ms' && /ms$/i.test(t)) t = `(${t.slice(0, -2)})/1000`;
  t = t.replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*k(hz)?\b/gi, '$1*1000').replace(/[a-z%°×]+/gi, ' ');
  return sum(t);
}

// A sum with + - * / and brackets, read without `eval`.
function sum(text) {
  const t = text.match(/\d*\.?\d+|[-+*/()]/g) ?? [];
  if (t.join('') !== text.replace(/\s/g, '')) return NaN;
  let i = 0;
  const atom = () => {
    const x = t[i++];
    if (x === '-') return -atom();
    if (x === '+') return atom();
    if (x === '(') { const v = add(); return t[i++] === ')' ? v : NaN; }
    return x === undefined ? NaN : Number(x);
  };
  const times = () => { let v = atom(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * atom() : v / atom(); return v; };
  const add = () => { let v = times(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + times() : v - times(); return v; };
  const v = add();
  return i === t.length && Number.isFinite(v) ? v : NaN;
}
