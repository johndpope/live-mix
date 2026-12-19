// What the parts of the picture page need from an app: something to look at, a
// sound, and somebody who answers when words are taken out.
export function start(root) {
  const $ = (s) => root.querySelector(s), all = (s) => [...root.querySelectorAll(s)];

  // A few scenes, since a page that is one file has no photographs.
  const fill = (x, w, h, ...stops) => { const g = x.createLinearGradient(0, 0, 0, h); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  const hills = (x, w, h, colours) => colours.forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let k = 0; k <= w; k += 4) x.lineTo(k, h * (0.55 + i * 0.13) + Math.sin(k / w * (7 - i) + i * 2) * h * 0.06); x.lineTo(w, h); x.fill(); });
  const person = (x, w, h, skin, shirt) => { x.fillStyle = shirt; x.beginPath(); x.ellipse(w / 2, h * 1.02, w * 0.3, h * 0.36, 0, 0, 7); x.fill(); x.fillStyle = skin; x.beginPath(); x.ellipse(w / 2, h * 0.44, h * 0.19, h * 0.25, 0, 0, 7); x.fill(); };
  const scenes = {
    dusk: (x, w, h) => { fill(x, w, h, '#22335c', '#c4695a', '#ffcf8a'); x.fillStyle = '#fff3d6'; x.beginPath(); x.arc(w * 0.7, h * 0.42, h * 0.07, 0, 7); x.fill(); hills(x, w, h, ['#5a3e5e', '#38304e', '#17182b']); },
    flat: (x, w, h) => { fill(x, w, h, '#596377', '#9d8a86', '#c9bcaa'); x.fillStyle = '#ddd8cc'; x.beginPath(); x.arc(w * 0.7, h * 0.42, h * 0.07, 0, 7); x.fill(); hills(x, w, h, ['#6d6370', '#575468', '#434455']); },
    face: (x, w, h) => { fill(x, w, h, '#2f5a62', '#1d3a42'); person(x, w, h, '#c98d6c', '#d9b04c'); },
    stands: (x, w, h) => { x.fillStyle = '#c96a4a'; x.beginPath(); x.roundRect(w * 0.16, h * 0.34, w * 0.68, h, w * 0.26); x.fill(); x.fillStyle = '#c98d6c'; x.beginPath(); x.ellipse(w / 2, h * 0.17, w * 0.2, h * 0.17, 0, 0, 7); x.fill(); },
    logo: (x, w, h) => { x.fillStyle = '#e8573f'; x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.fill(); x.fillStyle = '#fff'; for (let i = 0; i < 5; i += 1) x.fillRect(w * (0.24 + i * 0.12), h * (0.5 - [0.12, 0.24, 0.16, 0.3, 0.1][i]), w * 0.05, h * [0.24, 0.48, 0.32, 0.6, 0.2][i]); },
    desk: (x, w, h) => { fill(x, w, h, '#232a28', '#181d1c'); x.fillStyle = '#333c39'; x.fillRect(0, 0, w, h * 0.07); for (let r = 0; r < 6; r += 1) { x.fillStyle = '#2b3330'; x.fillRect(w * 0.03, h * (0.13 + r * 0.12), w * 0.94, h * 0.1); x.fillStyle = ['#2b6d77', '#66548f', '#7a622a', '#3a6b48', '#8a4a6b', '#3f659c'][r]; for (let k = 0; k < 4; k += 1) x.fillRect(w * (0.05 + k * 0.23 + (r % 3) * 0.02), h * (0.14 + r * 0.12), w * (0.12 + ((r + k) % 3) * 0.03), h * 0.08); } },
  };
  for (const c of all('canvas[data-scene]')) scenes[c.dataset.scene](c.getContext('2d'), c.width, c.height);
  for (const s of all('pro-scopes')) s.read?.();

  // Sounds ----------------------------------------------------------------
  const sound = (seconds, hits, seed = 1) => { const rate = 200, n = Math.round(seconds * rate), max = new Float32Array(n), min = new Float32Array(n); let r = seed * 7919; const chance = () => { r = r * 16807 % 2147483647; return r / 2147483647; }; for (let i = 0; i < n; i += 1) { const t = i / rate; let v = 0; for (const h of hits) if (t >= h) v = Math.max(v, Math.exp(-(t - h) * 2.4)); v = Math.min(1, v * (0.6 + 0.4 * chance())); max[i] = v; min[i] = -v * (0.7 + 0.3 * chance()); } return { min, max, rate }; };
  const beats = [0.7, 1.4, 2.1, 2.8, 3.15, 3.5, 4.2, 4.9, 5.6, 6.3];
  $('#take').peaks = sound(8, beats, 3); $('#take').hits = beats; $('#take').points = '2.1 4.2';
  $('#loop').peaks = [sound(8, [0, 2, 4, 6], 5), sound(8, [0.5, 2.5, 4.5, 6.5], 8)];
  $('#bars').peaks = sound(2, [0, 0.5, 1, 1.5], 2); $('#slow').peaks = sound(1840, [...Array(400)].map((_, i) => i * 4.6), 4);
  let step = 0; const tape = $('#tape'), run = setInterval(() => { if (!tape.isConnected) { clearInterval(run); return; } step += 1; if (step > 1500) { tape.clear(); step = 0; } const v = Math.abs(Math.sin(step / 23) * Math.sin(step / 7)) * (0.5 + Math.random() * 0.5); tape.push(-v * 0.8, v); }, 20);

  // The line under a player ------------------------------------------------
  $('#line').bands = [{ start: 0, end: 96, kind: 'kept' }, { start: 96, end: 122, kind: 'cut' }, { start: 122, end: 300, kind: 'kept' }]; $('#line').marks = [{ time: 151, label: 'Good take' }];
  $('#chapters').bands = [['Intro', 0, 190], ['How the album began', 190, 1140], ['The drums in the big room', 1140, 2210], ['What we cut', 2210, 3010], ['Questions', 3010, 3420]].map(([label, start, end]) => ({ label, start, end, kind: 'chapter' }));
  const still = document.createElement('canvas'); still.width = 160; still.height = 90; $('#chapters').frames = (t) => { const x = still.getContext('2d'); scenes.dusk(x, 160, 90); x.fillStyle = `hsl(${t / 10} 60% 50% / .25)`; x.fillRect(0, 0, 160, 90); return still.toDataURL('image/jpeg', 0.6); };

  // Curves, the stage and the comparison ----------------------------------
  const grade = $('#grade'); grade.channels = [{ value: 'red', color: 'var(--pro-danger)', points: '0,0 0.5,0.56 1,1' }, { value: 'green', color: 'var(--pro-good)', points: '0,0 0.35,0.3 0.7,0.76 1,1' }, { value: 'blue', color: 'var(--pro-note)', points: '0,0.06 0.5,0.46 1,0.94' }]; grade.channel = 'green'; grade.behind = [...Array(64)].map((_, i) => Math.exp(-((i - 18) ** 2) / 90) * 0.8 + Math.exp(-((i - 44) ** 2) / 160) * 0.55);
  const stage = $('#show'), tools = $('#stage-tools');
  tools.addEventListener('change', (e) => { e.stopPropagation(); stage.tool = e.detail.to; }); tools.addEventListener('click', (e) => { const how = e.target.closest?.('[data-align]')?.dataset.align; if (how) stage.align(how); });
  // What is drawn becomes a box of its own, as an app would keep it. An arrow keeps its two ends.
  stage.pen = { color: '#ff6a5c', width: 8, edge: true };
  stage.addEventListener('draw', (e) => {
    const d = e.detail, box = document.createElement('pro-box'); box.label = d.text || d.tool;
    if (d.tool === 'text') Object.assign(box, { isText: true, words: d.text, letters: 6, x: d.x, y: d.y - 4, w: 30, h: 8 });
    else if (d.mark) Object.assign(box, d.mark);
    else { const [vx, vy, vw, vh] = d.viewBox?.split(' ').map(Number) ?? [0, 0, 1920, 1080]; Object.assign(box, { x: vx / 19.2, y: vy / 10.8, w: vw / 19.2, h: vh / 10.8, ratio: 'free' }); box.innerHTML = `<svg viewBox="${vx} ${vy} ${vw} ${vh}" preserveAspectRatio="none">${d.svg}</svg>`; }
    stage.append(box);
  });
  // A curve says in words what it does.
  const ease = $('#ease'); ease.addEventListener('input', () => { const [[ax, ay], [bx, by]] = ease.list; ease.said = `${ay < ax / 2 ? 'Starts slowly' : 'Starts at once'} and ${by > 1 ? 'goes past the end' : 1 - by < (1 - bx) / 2 ? 'slows down at the end' : 'stops at once'}`; });
  stage.addEventListener('edit', (e) => { if (e.detail.do === 'remove') for (const b of e.detail.boxes) b.remove(); if (e.detail.do === 'duplicate') e.detail.boxes.forEach((b, i) => { const c = b.cloneNode(true); c.id = ''; b.after(c); const from = b.querySelector('canvas'); if (from) c.querySelector('canvas').getContext('2d').drawImage(from, 0, 0); Object.assign(c, e.detail.places?.[i] ?? { x: b.x + 2, y: b.y + 2 }); stage.choose(c); }); });
  $('#way').addEventListener('change', (e) => { e.stopPropagation(); $('#versions').way = e.detail.to; });

  // The viewer opens at the picture that was asked for, and the one that is chosen says so.
  const finals = $('#finals'); for (const b of all('[data-look]')) b.addEventListener('click', () => finals.showAt(Number(b.dataset.look), b));
  finals.addEventListener('closed', (e) => { if (e.detail.value === 'yes') finals.pictures.forEach((c, i) => { c.dataset.note = i === finals.at ? 'In use' : ''; }); });

  // The transcript ---------------------------------------------------------
  const said = [['Owen', 'What was the first thing you did in the big room?'], ['Mia', 'We put two microphones up and played the whole song once. Um it was far too loud, and nobody liked it. So we turned the drums to the wall and played it again.'], ['Owen', 'And that was the take?'], ['Mia', 'That was the take. You can hear it from the second bar on: the snare has air, and the bass finally has a place to sit. We kept the piano from the demo, we kept the piano from the demo, and everything else is new.'], ['Owen', 'Would you do it the same way tomorrow?'], ['Mia', 'Tomorrow, yes. With one microphone less.']];
  let t = 0.4; let list = said.flatMap(([speaker, text], k) => { t += k ? (k === 3 ? 1.9 : 0.5) : 0; return text.split(' ').map((word) => { const start = Number(t.toFixed(2)), end = Number((t + 0.1 + word.length * 0.045).toFixed(2)); t = end + 0.05; return { text: word, speaker, start, end }; }); }).map((w, i) => ({ id: `word-${i}`, ...w }));
  const state = (from, count, name) => { for (let i = from; i < from + count; i += 1) list[i].state = [list[i].state, name].filter(Boolean).join(' '); }, at = (word, nth = 0) => list.map((w, i) => (w.text === word ? i : -1)).filter((i) => i >= 0)[nth];
  state(at('Um'), 1, 'filler removed'); state(at('demo,', 1) - 6, 7, 'proposed'); state(at('sit.'), 1, 'doubtful'); state(at('snare'), 1, 'corrected');
  const talk = $('#talk'), lane = $('#lane'), show = () => { talk.words = list; lane.words = list; };
  talk.speakers = [{ label: 'Mia', color: 1 }, { label: 'Owen', color: 7 }]; show();
  const sets = (words, change) => { const ids = new Set(words.map((w) => w.id)); list = list.map((w) => (ids.has(w.id) ? { ...w, ...change(w) } : w)); show(); }, without = (w, name) => (w.state ?? '').split(' ').filter((s) => s && s !== name).join(' ');
  talk.addEventListener('remove', (e) => sets(e.detail.words, (w) => ({ state: `${without(w, 'removed')} removed`.trim() }))); talk.addEventListener('bring-back', (e) => sets(e.detail.words, (w) => ({ state: without(w, 'removed') })));
  $('#run-tools').addEventListener('click', (e) => { const what = e.target.closest?.('[data-do]')?.dataset.do; if (what === 'remove') talk.removes(); if (what === 'mark') sets(talk.run.words, (w) => ({ state: `${without(w, 'marked')} marked`.trim(), note: 'For the trailer' })); });
}
