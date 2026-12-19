// What the music part shows by itself: made-up levels and waves, so that every
// meter and picture has something to say without a sound being played.
export function start(root, ui) {
  const $ = (s) => root.querySelector(s), keys = $('#keys'), roll = $('#roll'), steps = $('#steps');
  keys.bands = [{ low: 36, high: 52, label: 'Bass', color: 2 }, { low: 53, high: 84, label: 'Rhodes', color: 3 }];

  // The hardware answers by itself after a second, so the map can be tried without any.
  const map = $('#map'), learn = $('#learn'); let next = 21, asked = 0;
  map.bindings = [{ name: 'cutoff', source: 'CC 74', min: 80, max: 8000 }, { name: 'freeze', source: 'Note C1' }];
  learn.addEventListener('change', () => { map.on = learn.on; });
  map.addEventListener('mapping', (e) => { learn.on = e.detail.on; });
  map.addEventListener('learn', () => { clearTimeout(asked); asked = setTimeout(() => map.waiting && map.bind(map.waiting, `CC ${next++}`), 1200); });

  // The picture of the filter follows its knobs.
  const [cutoff, peak] = ['cutoff', 'peak'].map((n) => $(`#filter [name=${n}]`));
  $('#shape').paint = (ctx, { w, h, colour }) => {
    const x = cutoff.position, y = peak.position; ctx.strokeStyle = colour('accent'); ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= w; i += 2) { const d = (i / w - x) * 9, v = 1 / Math.sqrt(1 + Math.exp(d * 2.4)) + y * 0.55 * Math.exp(-d * d * 1.6); ctx[i ? 'lineTo' : 'moveTo'](i, h - 6 - v * (h - 12) * 0.68); }
    ctx.stroke();
  };
  const grains = Array.from({ length: 24 }, (_, i) => ({ at: i / 24, y: (i * 0.618) % 1, long: 0.05 + (i % 5) * 0.03 }));
  $('#cloud').paint = (ctx, { w, h, colour, now }) => {
    ctx.fillStyle = colour('note');
    for (const g of grains) { const t = (now / 4000 + g.at) % 1; ctx.globalAlpha = Math.sin(t * Math.PI) * 0.8; ctx.fillRect(((g.at + now / 30000) % 1) * w, 10 + g.y * (h - 24), g.long * w, 3); }
    ctx.globalAlpha = 1;
  };

  // A pad comes and goes on the next bar, and says so. Dealt anew, the kept ones stay.
  const hand = $('#hand'), more = [['Slow bells', '6 2:faint'], ['Tape hiss', '7:faint'], ['Answered chords', '3 5'], ['Rain on tin', '4 1:hollow'], ['Foghorn', '8'], ['Sixths', '5 5:hollow']]; let dealt = 0;
  hand.addEventListener('launch', (e) => { const pad = e.target, { on } = e.detail; Object.assign(pad, on ? { state: 'waiting', stateLabel: 'Coming' } : { state: 'stopping', stateLabel: 'Going' }); setTimeout(() => Object.assign(pad, on ? { state: 'playing', stateLabel: 'In' } : { state: 'stopped', stateLabel: 'Out' }), 1200); });
  $('#deal').addEventListener('click', () => { for (const pad of hand.pads) if (!pad.kept) { const [label, dots] = more[(dealt += 1) % more.length]; Object.assign(pad, { label, dots, color: dots[0], state: 'stopped', stateLabel: 'Out' }); } });

  $('#drift').links = [{ target: 'tone', depth: 30 }];
  const eq = $('#eq'), comp = $('#comp'), loud = $('#loud'), mixer = $('#mixer'), spectrum = new Float32Array(512), launch = [...root.querySelectorAll('#launch pro-pad-button[state=playing]')];
  const beat = (t, every, fall) => Math.exp(-((t % every) / fall));
  return ui.onFrame(root, (now) => {
    const t = now / 1000, kick = beat(t, 1.3, 0.18), hat = beat(t, 0.65, 0.08), pad = 0.5 + 0.3 * Math.sin(t / 3);
    mixer.setLevels({ drums: -30 + 26 * Math.max(kick, hat * 0.6), bass: -24 + 12 * beat(t, 1.3, 0.6), rhodes: -26 + 12 * pad, harbour: -38 + 6 * Math.sin(t * 1.7), room: -34 + 8 * pad, master: { level: -16 + 13 * kick, right: -17 + 13 * kick } });
    for (let i = 0; i < spectrum.length; i += 1) spectrum[i] = -40 - i / 14 + 16 * kick * Math.exp(-i / 9) + 2 * Math.sin(i / 11 + t * 3);
    eq.feed(spectrum, { rate: 48000 });
    const level = -34 + 28 * kick; comp.level = level; comp.reduction = Math.max(0, (level + 22) * 0.66);
    loud.push(-30 + 18 * kick + 4 * Math.sin(t * 9)); $('#drift').now = 0.5 + 0.5 * Math.sin(t * 0.75);
    steps.now = Math.floor(t / 0.163) % 16; $('#bars').now = steps.now; roll.now = (t * 92 / 60) % 16;
    for (const p of launch) p.progress = (t / 10.4) % 1;
  });
}
