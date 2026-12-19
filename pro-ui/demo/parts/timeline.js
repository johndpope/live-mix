// What the timeline's elements need of an app: waves and notes to draw, a clock while
// it plays, and what only an app can do, such as taking a clip away or making one.
const wave = (seconds, rate = 50) => ({ rate, max: Array.from({ length: seconds * rate }, (_, i) => Math.abs(Math.sin(i / 21) * Math.sin(i / 190) * (0.7 + 0.3 * Math.sin(i * 7.7))) * 0.9 + 0.04) });
const make = (tag, props) => Object.assign(document.createElement(tag), props);

// Does what a timeline asks for with `edit` and `remove`.
function edits(tl) {
  tl.addEventListener('remove', ({ detail }) => { for (const el of [...(detail.clips ?? []), ...(detail.marks ?? []), ...(detail.transitions ?? [])]) el.remove(); });
  tl.addEventListener('keep', ({ detail }) => { detail.clip.proposed = false; });
  tl.addEventListener('drop-it', ({ detail }) => detail.clip.remove());
  tl.addEventListener('edit', ({ detail: d }) => {
    // A double click on an empty place asks for one too, and says no length.
    if (d.do === 'add') for (const lane of d.lanes) lane.append(make('pro-clip', { label: d.brush?.label ?? 'New', color: d.brush?.color ?? '', start: d.start, end: d.end > d.start ? d.end : d.start + 3, row: d.row ?? 0, rowSpan: d.brush?.rowSpan ?? 1 }));
    if (d.do === 'close') for (const c of d.lanes[0].clips) if (c.start >= d.end - 1e-6) { const by = d.end - d.start; c.start -= by; c.end -= by; }
    if (d.do === 'transition') d.lanes[0].append(make('pro-transition', { start: d.start, end: d.end, label: 'Dissolve' }));
    if (d.do === 'erase') for (const c of d.clips) c.remove();
    if (d.do === 'mute') for (const c of d.clips) c.muted = !c.muted;
    if (d.do === 'mark') tl.append(make('pro-mark', { slot: 'marks', time: d.time, label: 'Mark' }));
    if (d.do === 'duplicate') d.clips.forEach((c, i) => { const n = c.cloneNode(), long = c.end - c.start, start = d.times?.[i] ?? c.end; n.peaks = c.peaks; n.removeAttribute('id'); (d.lanes[i] ?? c.lane).append(n); Object.assign(n, { start, end: start + long, row: d.rows?.[i] ?? c.row, selected: false }); });
    if (d.do === 'split') for (const c of d.clips) { const n = c.cloneNode(); n.peaks = c.peaks; n.removeAttribute('id'); c.after(n); Object.assign(n, { start: d.time, offset: c.offset + (d.time - c.start) * c.rate, fadeIn: 0, selected: false }); c.end = d.time; c.fadeOut = 0; }
  });
}

// Where cuts are made: what is carried in, a menu that knows its clip, and two sets of keys.
function cutting(room, $, ui) {
  let read = 0;
  ui.carry($('tl-carry'), { data: (g) => { const b = g.path.find((n) => n.dataset?.take); if (!b) return null; const length = Number(b.dataset.take); read = performance.now(); return { kind: 'sound', text: b.textContent.split(',')[0], length, peaks: wave(length), color: 2, get reading() { return length > 5 ? Math.min(1, (performance.now() - read) / 4000) : 1; } }; } });
  room.addEventListener('place', ({ detail: d }) => {
    if (d.clip) { Object.assign(d.clip, { isPlaceholder: false, label: d.text, source: d.length }); d.clip.peaks = d.peaks; } else (d.lane ?? room.rows[1]).append(make('pro-clip', { label: d.text, start: d.time, end: d.time + d.length, source: d.length, peaks: d.peaks }));
  });
  $('tl-menu').addEventListener('pick', ({ detail: d }) => { if (!d.clip) return; if (Number(d.value)) d.clip.rate = Number(d.value); else room.ask(d.value, { clips: [d.clip], lanes: [d.lane], time: d.value === 'split' ? d.time : d.clip.start }); });
  $('tl-keys').addEventListener('change', ({ target }) => ui.setKeys(target.value === 'other' ? { split: 'mod+k', 'range-clear': 'mod+shift+x', 'trim-in': 'q', 'trim-out': 'w', 'zoom-all': 'shift+z' } : {}));
  $('tl-sheet').addEventListener('press', () => document.querySelector('pro-keys-sheet')?.show());
}

// A film that somebody only looks at, in words of their own: which chapter, and how far in.
function looking(review, $) {
  const chapters = [[0, 'Opening'], [14, 'Interview'], [38, 'End']];
  review.format = (t) => { const [from, name] = chapters.findLast(([a]) => a <= t + 1e-6) ?? chapters[0]; return `${name} ${Math.floor((t - from) / 60)}:${String(Math.floor(t - from)).padStart(2, '0')}`; };
  review.veils = [{ start: 0, end: 14 }, { start: 38, end: 60 }];
  $('tl-review-a').peaks = wave(60);
  const feet = (t) => `${Math.round(t * 1.5)} ft`; feet.steps = [2 / 3, 4 / 3, 10 / 3, 20 / 3, 40 / 3]; $('tl-feet').format = feet;
  for (const b of $('tl-new').querySelectorAll('[data-start]')) b.addEventListener('press', () => $('tl-new').rows[0].append(make('pro-clip', { label: b.dataset.start, start: 0, end: 12 })));
}

export function start(root, ui) {
  const $ = (id) => root.querySelector(`#${id}`), film = $('tl-film'), song = $('tl-song'), deck = $('tl-deck');
  for (const [id, seconds] of [['tl-voice-a', 60], ['tl-voice-b', 40], ['tl-loop', 6]]) $(id).peaks = wave(seconds);
  for (let i = 0; i < 160; i += 1) { const v = Math.abs(Math.sin(i / 7) * Math.sin(i / 31)) * 0.8 + 0.05; $('tl-rec').push(-v, v); }
  const step = 60 / 124;
  $('tl-kick').notes = Array.from({ length: 32 }, (_, i) => ({ start: i * step, length: step / 3, pitch: 36 }));
  $('tl-bass').notes = Array.from({ length: 32 }, (_, i) => ({ start: i * step, length: step * (i % 3 ? 0.5 : 0.9), pitch: 33 + [0, 0, 12, 7, 0, 3, 5, 10][i % 8] }));
  $('tl-face').bands = [{ start: 0, end: 6, value: 0.8 }, { start: 6, end: 11, value: 0.35, sure: false }, { start: 11, end: 18, value: 0.9 }, { start: 18, end: 31, sure: null }];
  $('tl-cams').faults = [{ start: 12, end: 14, text: 'Nobody is in the picture', kind: 'danger' }, { start: 26, end: 29, text: 'Out of focus' }];
  const room = $('tl-cut-room'), review = $('tl-review');
  for (const tl of [film, song, room, $('tl-new')]) edits(tl);
  cutting(room, $, ui);
  looking(review, $);
  $('tl-tool').addEventListener('input', ({ target }) => { film.tool = target.value; });

  details($, (s) => root.querySelectorAll(s), ui);
  const clocks = new Map(), run = (tl, on, speed) => {
    clocks.get(tl)?.(); tl.playing = on;
    clocks.set(tl, on ? ui.onFrame(tl, (_, dt) => { const t = tl.time + dt / 1000 * speed(); tl.time = Math.max(0, Math.min(tl.length, t)); if (t >= tl.length) run(tl, false); }) : null);
  };

  // The clock of the film: the transport asks, and this moves the playhead.
  let off = null;
  const play = (on) => {
    film.playing = on; off?.(); off = null;
    if (on) off = ui.onFrame(film, (_, dt) => { const t = film.time + dt / 1000, end = film.loop && film.loopEnd !== null && film.time < film.loopEnd ? film.loopEnd : film.length; if (t < end) film.time = t; else if (film.loop) film.time = film.loopStart; else play(false); });
  };
  root.addEventListener('transport', ({ target, detail: d }) => {
    if (target === deck) {
      if (d.do === 'play' || d.do === 'pause' || d.do === 'stop') deck.playing = d.do === 'play';
      if (d.do === 'record') { deck.recordState = d.to ? 'on' : 'idle'; deck.recorded = 0; } if (/^st(op|art)$/.test(d.do)) deck.recordState = 'idle';
      if (['loop', 'metronome', 'speed'].includes(d.do)) deck[d.do] = d.to;
    } else if (target.getAttribute('for') === 'tl-review') { if (d.do === 'speed') target.speed = d.to; if (/^(play|pause|stop)$/.test(d.do)) run(review, d.do === 'play', () => target.speed); } else if (target.getAttribute('for') === 'tl-film' && /^(play|pause|stop)$/.test(d.do)) play(d.do === 'play');
  });
}

// What clips, lanes and marks show: facts, hits, second waves, levels, faults and heads.
function details($, all, ui) {
  const seeded = (seed, seconds, rate = 50) => { let r = seed * 7919; const chance = () => { r = r * 16807 % 2147483647; return r / 2147483647; }, max = [], mean = []; let loud = 0.5; for (let i = 0; i < seconds * rate; i += 1) { if (i % 17 === 0) loud = 0.2 + chance() * 0.75; const v = loud * (0.55 + 0.45 * Math.abs(Math.sin(i / (3 + seed)))); max.push(Math.min(1, v * (0.75 + 0.25 * chance()))); mean.push(v * 0.45); } return { rate, max, mean }; };
  const beat = (hits, seconds, rate = 50) => ({ rate, max: Array.from({ length: seconds * rate }, (_, i) => Math.max(0.03, ...hits.map((h) => (i / rate >= h ? Math.exp(-(i / rate - h) * 9) * 0.95 : 0)))) });
  for (const c of all('pro-clip[data-seed]')) c.peaks = seeded(Number(c.dataset.seed), Math.ceil(c.source ?? c.length)).max;
  $('cl-break').peaks = beat([0, 0.6, 1.25, 1.9, 2.5, 3.1, 3.75, 4.4], 5);
  $('cl-rec').tags = [{ text: 'rec', icon: 'record', tone: 'danger', tip: 'Its own recording, not the mix' }, { text: '48 kHz' }]; $('cl-off').tags = [{ text: 'unlinked', icon: 'unlink', tone: 'warn', tip: 'It no longer moves with its picture' }];
  const hits = [0, 0.75, 1, 2, 2.75, 3.5]; for (const id of ['cl-hits', 'cl-turned']) Object.assign($(id), { peaks: beat(hits, 4), hits });
  const tune = [[0, 60, 0.4], [0.5, 63, 0.4], [1, 67, 0.9], [2, 65, 0.4], [2.5, 63, 0.4], [3, 58, 0.8]].map(([start, pitch, length]) => ({ start, pitch, length })); for (const id of ['cl-phrase', 'cl-phrase-b']) $(id).notes = tune;
  $('cl-mean').peaks = seeded(5, 15); Object.assign($('cl-behind'), { peaks: seeded(2, 15).max, behind: seeded(9, 15).max });

  const field = $('cl-field'); edits(field); field.brush = { label: 'Pad', color: 1, length: 4.8, rowSpan: 2 }; $('cl-pen').addEventListener('change', ({ target }) => { field.tool = target.value; });

  $('cl-a-clip').peaks = seeded(6, 56); const seen = [['Ada', 0, 9, 1], ['Ada and Ben', 9, 21, 4], ['Ben', 21, 33, 6]].map(([text, start, end, color]) => ({ start, end, color, label: text, text: `${text}, seen by camera A` }));
  $('cl-seen').bands = [...seen, { start: 33, end: 45, off: true, label: 'Camera off', text: 'Camera A was off' }, { start: 45, end: 56, value: 0.4, label: 'Ada', text: 'Ada, half out of the picture' }];
  // A level under the name of a lane, in its slot `meter`.
  for (const [id, label] of [['cl-a', 'Camera A'], ['cl-b', 'Recorder']]) $(id).prepend(Object.assign(document.createElement('pro-meter'), { slot: 'meter', flat: true, thin: true, from: 'left', label, level: -14 }));
  $('cl-a').faults = [{ start: 14, end: 24, text: 'Sound runs late', amount: '+0.4 s' }, { start: 41, end: 43, text: 'Loud', amount: '+3 dB', kind: 'danger' }]; $('cl-b').faults = [{ start: 30, end: 34, text: 'Hum', amount: '50 Hz' }];
  $('cl-lanes').addEventListener('fault', ({ detail: d }) => { $('cl-told').textContent = `${d.fault.text}, ${d.fault.amount}, on ${d.lane.label}`; });

  $('cl-sample').peaks = { rate: 100, max: Array.from({ length: 600 }, (_, i) => Math.min(1, i / 6) * Math.exp(-i / 260) * (0.8 + 0.2 * Math.sin(i / 2))), mean: Array.from({ length: 600 }, (_, i) => Math.min(1, i / 6) * Math.exp(-i / 260) * 0.5) };
  // Three notes on one sample, a loop of its own length on a lane, and two levels.
  const show = (t) => { $('cl-sample').heads = [[0, 1, 1], [1.7, 0.7, 5], [2.6, 0.45, 6]].map(([from, rate, color]) => { const time = (t * rate + from) % 6; return { time, level: Math.exp(-time / 2.6), color }; }); $('cl-bed').heads = [{ time: 8 + (t * 1.7) % 36, color: 2 }]; $('cl-a').querySelector('pro-meter').level = -14 + Math.sin(t * 5) * 6; $('cl-b').querySelector('pro-meter').level = -22 + Math.sin(t * 3) * 9; };
  show(2.2); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { let t = 2.2; ui.onFrame($('cl-sample'), (_, dt) => { t += dt / 1000; show(t); }); }

  const talk = $('cl-talk'); let time = 0; const lines = [['Ada', 'So um the first thing we did was we we moved the microphones.'], ['Ben', 'And you could hear it at once.']];
  let words = lines.flatMap(([speaker, line]) => line.split(' ').map((text) => { const start = time; time += 0.12 + text.length * 0.05; return { text, speaker, start, end: time - 0.03 }; })).map((w, id) => ({ id, ...w, ...(id === 1 && { state: 'filler proposed', note: 'A filler' }), ...((id === 7 || id === 8) && { state: 'proposed', note: 'Said twice' }) }));
  const say = () => { talk.words = words; }, sets = (list, state) => { const ids = new Set(list.map((w) => w.id)); words = words.map((w) => (ids.has(w.id) ? { ...w, state } : w)); say(); };
  talk.speakers = [{ label: 'Ada', color: 1 }, { label: 'Ben', color: 7 }]; say();
  talk.addEventListener('accept', ({ detail }) => sets(detail.words, 'removed')); talk.addEventListener('leave', ({ detail }) => sets(detail.words, '')); talk.addEventListener('remove', ({ detail }) => sets(detail.words, 'removed')); talk.addEventListener('bring-back', ({ detail }) => sets(detail.words, ''));
}
