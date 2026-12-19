// A view after Ambient Live: a library of sounds, a room they are laid in, and their mix.
import { sounds, wave, edits, clock } from './made.js';

const kinds = [['Drone', 342, 'drone', 1], ['Pad', 741, 'pad', 2], ['Texture', 338, 'rain', 5], ['Hit', 545, 'bell', 7], ['Melodic', 634, 'notes', 3]];
const names = { Drone: ['Low', 'Organ', 'Harmonium', 'Cello', 'Choir', 'Horn', 'Flute', 'Violin', 'Hollow', 'Glass', 'Air', 'Sub'], Pad: ['Closed lid', 'Felt', 'Warm tape', 'Slow strings', 'Breath', 'Morning'], Texture: ['Practice room rain', 'Harbour', 'Needle', 'Leaves', 'Station'], Hit: ['Next town bell', 'Soft mallet', 'Wood block', 'Kalimba'], Melodic: ['Four slow notes', 'Lid closed round', 'Answer', 'Lullaby'] };
const keys = ['A', 'C', 'D', 'E', 'F', 'G'];
const library = kinds.flatMap(([kind, count, look, color]) => Array.from({ length: count }, (_, i) => { const own = names[kind], n = own[i % own.length], more = Math.floor(i / (own.length * keys.length)); return { value: `${kind}-${i}`, kind, look, color, name: `${n}${kind === 'Drone' || kind === 'Pad' ? ` ${kind.toLowerCase()}` : ''} ${keys[Math.floor(i / own.length) % keys.length]}${more ? ` ${more + 1}` : ''}`, long: [16, 8, 8, 16, 32][i % 5], star: i % 17 === 4 }; }));

export function ambient(root, { ui, history, query }) {
  const $ = (s) => root.querySelector(s), room = $('#app-room'), list = $('#app-sounds'), find = $('#app-find'), chips = $('#app-kinds'), mixer = $('#app-room-mixer');
  sounds(root); requestAnimationFrame(() => room.fit());
  if (innerWidth < 600) $('#app-floor').size = 340;

  // The library: 2600 sounds, of which only the lines in view are on the page.
  chips.innerHTML = kinds.map(([kind, count]) => `<pro-chip toggle small value="${kind}" count="${count}">${kind}</pro-chip>`).join('');
  list.line = (s) => ({ value: s.value, label: s.name, icon: s.look === 'rain' ? 'noise' : s.look === 'notes' ? 'music' : 'sine', note: `0:${String(s.long).padStart(2, '0')}`, star: s.star });
  const fill = () => { const on = [...chips.children].filter((c) => c.on).map((c) => c.value), words = find.value.toLowerCase().split(/\s+/).filter(Boolean); const some = library.filter((s) => (!on.length || on.includes(s.kind)) && words.every((w) => s.name.toLowerCase().includes(w))); list.items = some; find.count = words.length || on.length ? `${some.length}` : ''; };
  chips.addEventListener('change', (e) => { e.stopPropagation(); fill(); }); find.addEventListener('search', fill); fill(); list.value = 'Drone-0';
  // The chosen sound is what the brush paints with.
  const brush = () => { const s = library.find((x) => x.value === list.value); if (s) room.brush = { label: s.name, color: s.color, peaks: wave(s.look, s.long, s.name.length), source: s.long, loops: true }; };
  list.addEventListener('choose', brush); brush();

  const does = edits(room, history), run = clock(room, $('#app-room-play'), ui);
  $('#app-brushes').addEventListener('change', (e) => { e.stopPropagation(); room.tool = e.detail.to; });
  $('#app-length').addEventListener('input', (e) => { room.length = e.detail.value; room.loopEnd = e.detail.value; });
  // Its letters play notes only while the keys are in view: before that they are the tools'.
  const foot = $('#app-foot'), plays = () => { $('#app-keys').typing = foot.value === 'play'; };
  foot.addEventListener('choose', plays); plays();
  $('#app-seed').querySelector('pro-button').onclick = () => $('#app-seed').change(1 + Math.floor(Math.random() * 9998));

  const quiet = -60, at = (clip, t) => (clip && t >= clip.start && t < clip.end ? 1 : 0), clips = room.clips, named = (label) => clips.find((c) => c.label.startsWith(label));
  const of = { drone: named('Hall'), pad: named('Closed'), rain: named('Practice'), lid: named('Lid closed'), bell: named('Next'), four: named('Four') };
  const levels = (now) => {
    const t = room.time, on = room.playing ? 1 : 0, set = {};
    for (const [k, c] of Object.entries(of)) set[k] = on && at(c, t) ? -22 + 8 * Math.sin(now / 900 + k.length) + (k === 'bell' ? 10 * Math.exp(-(t - c.start)) : 0) : quiet;
    set.keys = quiet; const most = Math.max(...Object.values(set)); set.master = { level: most > quiet ? most + 5 : quiet, right: most > quiet ? most + 4 : quiet };
    mixer.setLevels(set); const lfo = $('#app-shore pro-lfo'); if (lfo) lfo.now = ((now / 1000) * lfo.hz) % 1;
  };
  levels(0); if (!query.has('still')) ui.onFrame(mixer, levels);
  return { ...does, time: room, shown: (is) => { if (!is && room.playing) run.go(false); } };
}
