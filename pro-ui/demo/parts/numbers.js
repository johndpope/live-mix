// What moves by itself in the numbers part of the demo, and what its buttons do.
export function start(root, ui) {
  const cutoff = root.querySelector('#cutoff'), seed = root.querySelector('[label=Seed]'), meters = [...root.querySelectorAll('pro-fader pro-meter')];
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    ui.onFrame(cutoff, (now) => {
      const wave = Math.sin(now / 900);
      cutoff.now = cutoff.value + (wave > 0 ? cutoff.modAbove : cutoff.modBelow) * wave;
    });
    for (const [i, meter] of meters.entries()) {
      ui.onFrame(meter, (now) => { meter.level = meter.closest('pro-fader').value - 6 - 14 * Math.abs(Math.sin(now / (260 + 90 * i))); });
    }
  }
  seed.querySelector('pro-button').addEventListener('click', () => seed.change(Math.floor(Math.random() * 100000)));
  // The app knows where the keyframes are. This one only turns one on and off.
  root.addEventListener('keyframe', (e) => { if (/add|remove/.test(e.detail.do)) e.target.keyframe = e.detail.do === 'add' ? 'here' : 'between'; });
}
