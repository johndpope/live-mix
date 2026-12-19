// What an app would have and a page that is one file has not: pictures, sounds, and
// somebody who does what a timeline asks for.
const chance = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Pictures, painted. `paint(root)` fills every <canvas data-scene>.
const fill = (x, w, h, ...stops) => { const g = x.createLinearGradient(0, 0, 0, h); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, w, h); };
const round = (x, cx, cy, rx, ry, c) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fill(); };
export const scenes = {
  face(x, w, h) { fill(x, w, h, '#4b7a82', '#24424b'); x.fillStyle = '#ffffff14'; x.fillRect(w * 0.66, h * 0.08, w * 0.24, h * 0.4); round(x, w / 2, h * 1.05, w * 0.34, h * 0.4, '#8a4b3d'); round(x, w / 2, h * 0.36, h * 0.2, h * 0.22, '#2c211d'); x.fillStyle = '#d9a888'; x.fillRect(w / 2 - h * 0.06, h * 0.55, h * 0.12, h * 0.14); round(x, w / 2, h * 0.44, h * 0.165, h * 0.21, '#d9a888'); },
  page(x, w, h) { x.fillStyle = '#e4ebe8'; x.fillRect(0, 0, w, h); x.fillStyle = '#b9c5c0'; x.fillRect(0, 0, w, h * 0.09); x.fillStyle = '#51625b'; x.fillRect(w * 0.05, h * 0.18, w * 0.38, h * 0.055); x.fillStyle = '#93a29b'; for (const [y, l] of [[0.29, 0.56], [0.345, 0.5], [0.4, 0.54]]) x.fillRect(w * 0.05, h * y, w * l, h * 0.026); x.fillStyle = '#7fb9ad'; x.fillRect(w * 0.05, h * 0.5, w * 0.27, h * 0.36); x.fillStyle = '#c9b27c'; x.fillRect(w * 0.35, h * 0.5, w * 0.27, h * 0.36); x.fillStyle = '#a9b9d6'; x.fillRect(w * 0.65, h * 0.5, w * 0.27, h * 0.36); },
  logo(x, w, h) { round(x, w / 2, h / 2, w / 2, h / 2, '#e8573f'); x.fillStyle = '#fff'; [0.24, 0.48, 0.32, 0.6, 0.2].forEach((k, i) => x.fillRect(w * (0.24 + i * 0.12), h * (0.5 - k / 2), w * 0.05, h * k)); },
  dusk(x, w, h) { fill(x, w, h, '#22335c', '#c4695a', '#ffcf8a'); round(x, w * 0.7, h * 0.42, h * 0.07, h * 0.07, '#fff3d6'); ['#5a3e5e', '#38304e', '#17182b'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let k = 0; k <= w; k += 4) x.lineTo(k, h * (0.55 + i * 0.13) + Math.sin((k / w) * (7 - i) + i * 2) * h * 0.06); x.lineTo(w, h); x.fill(); }); },
};
export const paint = (root) => { for (const c of root.querySelectorAll('canvas[data-scene]')) scenes[c.dataset.scene](c.getContext('2d'), c.width, c.height); };
const small = new Map();
export const still = (name) => { if (!small.has(name)) { const c = Object.assign(document.createElement('canvas'), { width: 160, height: 90 }); scenes[name](c.getContext('2d'), 160, 90); small.set(name, c.toDataURL('image/jpeg', 0.7)); } return small.get(name); };

// Sounds, as peaks. The same on every load.
const shape = {
  voice: (t, r) => (Math.sin(t * 1.9) + Math.sin(t * 0.83) > 1.15 ? 0.02 : (0.25 + 0.6 * Math.abs(Math.sin(t * 5.1) * Math.sin(t * 2.3))) * (0.5 + 0.5 * r)),
  music: (t, r) => (0.32 + 0.3 * Math.exp(-(t % 0.5) * 7) + 0.12 * Math.sin(t / 3)) * (0.75 + 0.25 * r),
  drone: (t, r) => (0.45 + 0.12 * Math.sin(t * 0.9) + 0.06 * Math.sin(t * 7)) * (0.86 + 0.14 * r),
  pad: (t, r) => Math.min(1, t / 2.4) * (0.55 + 0.1 * Math.sin(t * 1.3)) * (0.85 + 0.15 * r),
  bell: (t, r) => 0.95 * Math.exp(-t * 0.42) * (0.75 + 0.25 * r),
  notes: (t, r) => [0, 1.9, 3.7, 6.4].reduce((n, at) => (t >= at ? Math.max(n, Math.exp(-(t - at) * 0.9)) : n), 0) * (0.7 + 0.3 * r),
  rain: (t, r) => 0.14 + 0.3 * r * r,
};
export const wave = (kind, seconds, seed = 1, rate = 60) => { const r = chance(seed * 7919 + 13), n = Math.ceil(seconds * rate), max = new Float32Array(n), min = new Float32Array(n); for (let i = 0; i < n; i += 1) { max[i] = Math.min(1, shape[kind](i / rate, r())); min[i] = -max[i] * (0.75 + 0.25 * r()); } return { max, min, rate }; };
export const sounds = (root) => { let i = 0; for (const c of root.querySelectorAll('pro-clip[data-wave]')) { i += 1; const [kind, seed = i] = c.dataset.wave.split(' '); c.peaks = wave(kind, c.source ?? (c.end - c.start), Number(seed)); } };
export const films = (root) => { for (const c of root.querySelectorAll('pro-clip[data-film]')) { const src = still(c.dataset.film); c.frames = () => src; } };

// Does what a timeline asks an app to do, and keeps it for undo: what was on which
// lane is written down before and after.
const kept = ['start', 'end', 'offset', 'fadeIn', 'fadeOut', 'muted', 'proposed', 'label', 'color'];
const written = (tl) => [...tl.querySelectorAll('pro-clip, pro-mark, pro-transition')].map((el) => ({ el, on: el.parentElement, props: Object.fromEntries(kept.filter((k) => k in el).map((k) => [k, el[k]])) }));
const put = (tl, list) => { const stay = new Set(list.map((x) => x.el)); for (const el of tl.querySelectorAll('pro-clip, pro-mark, pro-transition')) if (!stay.has(el)) el.remove(); for (const { el, on, props } of list) { if (el.parentElement !== on) on.append(el); Object.assign(el, props); } };
export function edits(tl, history) {
  const does = (label, run) => { const before = written(tl); run(); const after = written(tl); history.push({ label, undo: () => put(tl, before), redo: () => put(tl, after) }); };
  const another = (c, more) => { const n = c.cloneNode(); n.removeAttribute('id'); n.peaks = c.peaks; n.frames = c.frames; n.notes = c.notes; return Object.assign(n, { selected: false }, more); };
  const can = {
    split: (d) => { for (const c of d.clips) { const n = another(c, { start: d.time, end: c.end, offset: c.offset + (d.time - c.start) * c.rate, fadeIn: 0 }); c.parentElement.insertBefore(n, c.nextSibling); c.end = d.time; c.fadeOut = 0; } },
    duplicate: (d) => { const news = d.clips.map((c, i) => { const start = d.times?.[i] ?? c.end, n = another(c, { start, end: start + c.end - c.start }); (d.lanes?.[i] ?? c.parentElement).append(n); return n; }); for (const c of tl.chosen) c.selected = false; for (const n of news) n.selected = true; },
    add: (d) => { for (const lane of d.lanes) lane.append(Object.assign(document.createElement('pro-clip'), { label: 'New', ...d.brush, start: d.start, end: d.end })); },
    erase: (d) => { for (const c of d.clips) c.remove(); },
    crop: (d) => { for (const c of d.clips) c.remove(); },
    mute: (d) => { const to = !d.clips.every((c) => c.muted); for (const c of d.clips) c.muted = to; },
    mark: (d) => { tl.append(Object.assign(document.createElement('pro-mark'), { slot: 'marks', time: d.time, label: 'Mark' })); },
  };
  const names = { split: 'Split', duplicate: 'Duplicate', add: 'Paint a clip', erase: 'Erase', crop: 'Lay over', mute: 'Mute', mark: 'Add a mark' };
  tl.addEventListener('edit', (e) => { const d = e.detail; if (can[d.do]) does(names[d.do], () => can[d.do](d)); });
  tl.addEventListener('remove', (e) => { const d = e.detail; does('Delete', () => { for (const el of [...(d.clips ?? []), ...(d.marks ?? []), ...(d.transitions ?? [])]) el.remove(); for (const { clip, ...to } of d.moves ?? []) Object.assign(clip, to); }); });
  tl.addEventListener('keep', (e) => does('Keep it', () => { e.detail.clip.proposed = false; })); tl.addEventListener('drop-it', (e) => does('Drop it', () => e.detail.clip.remove()));
  return {
    split: () => { const under = (tl.chosen.length ? tl.chosen : tl.clips).filter((c) => c.start < tl.time && c.end > tl.time && !c.locked); if (under.length) does('Split', () => can.split({ clips: under, time: tl.time })); },
    duplicate: () => { if (tl.chosen.length) does('Duplicate', () => can.duplicate({ clips: tl.chosen })); },
    remove: () => { if (tl.chosen.length) does('Delete', () => can.erase({ clips: tl.chosen })); },
  };
}

// Moves the playhead while the transport says it plays. An app with sound sets
// `timeline.time` from its own clock instead.
export function clock(tl, bar, ui, each = () => {}) {
  let off = null;
  const go = (on) => {
    tl.playing = on; off?.(); off = null; each(on, 0);
    if (on) off = ui.onFrame(tl, (_, dt) => { const end = tl.loop && tl.loopEnd !== null && tl.time < tl.loopEnd ? tl.loopEnd : tl.length, t = tl.time + (dt / 1000) * bar.speed; if (t < end) tl.time = t; else if (tl.loop) tl.time = tl.loopStart ?? 0; else { tl.time = end; go(false); } });
  };
  // Stop ends a recording too. While nothing plays it asks for the start.
  bar.addEventListener('transport', (e) => { const d = e.detail; if (/^(play|pause|stop)$/.test(d.do)) go(d.do === 'play'); if (d.do === 'record') { bar.recordState = d.to ? 'on' : 'idle'; bar.recorded = 0; } if (/^st(op|art)$/.test(d.do)) bar.recordState = 'idle'; if (['metronome', 'speed'].includes(d.do)) bar[d.do] = d.to; });
  return { go, toggle: () => go(!tl.playing) };
}
