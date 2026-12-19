// Effects and a mixer. The levels are made up; an app sets them from its meters.
export function sound(root, { ui }) {
  const $ = (s) => root.querySelector(s), mixer = $('#app-mixer'), comp = $('#app-comp'), eq = $('#app-eq'), spectrum = new Float32Array(512);
  // Finger sizes are taller, so the effects have more of the page.
  if (matchMedia('(pointer: coarse)').matches) $('pro-split').size = 430;
  const beat = (t, every, fall) => Math.exp(-((t % every) / fall));
  const levels = (now) => {
    const t = now / 1000, talk = Math.sin(t * 1.9) + Math.sin(t * 0.83) > 1.15 ? 0 : Math.abs(Math.sin(t * 5.1) * Math.sin(t * 2.3)), kick = beat(t, 0.5, 0.14);
    mixer.setLevels({ voice: -34 + 28 * talk, guest: -44 + 6 * Math.sin(t), screen: -40 + 8 * beat(t, 3, 0.4), music: { level: -26 + 8 * kick, right: -27 + 8 * kick }, effects: -48 + 20 * beat(t, 4, 0.7), room: -38 + 12 * talk, main: { level: -20 + 14 * Math.max(talk, kick * 0.6), right: -21 + 14 * Math.max(talk, kick * 0.6) } });
    comp.level = -36 + 30 * talk; comp.reduction = Math.max(0, (comp.level + 24) * 0.66);
    for (let i = 0; i < spectrum.length; i += 1) spectrum[i] = -46 - i / 12 + 22 * talk * Math.exp(-(((i - 14) / 26) ** 2)) + 2 * Math.sin(i / 7 + t * 3);
    eq.feed(spectrum, { rate: 48000 });
  };
  levels(2300);
  // What stands still does not draw: the pictures and tests ask for `?still`.
  if (!new URLSearchParams(location.search).has('still')) ui.onFrame(mixer, levels);
}
