// The video editor.
import { paint, films, sounds, still, edits, clock } from './made.js';

const said = [['Mia', 'This is the whole tool in one minute. Drag anything on the picture, and um it stays where you put it.'], ['Mia', 'The timeline works the same way. Pull an edge, and it takes hold of the next one.'], ['Mia', 'Hold shift for a finer hand. Press escape and it was never there.']];
const words = () => { let t = 0.6; return said.flatMap(([speaker, text], k) => { t += k ? 1.6 : 0; return text.split(' ').map((word) => { const start = t, end = t + 0.12 + word.length * 0.055; t = end + 0.08; return { text: word, speaker, start, end, state: word === 'um' ? 'filler removed' : '' }; }); }).map((w, i) => ({ id: `w${i}`, ...w })); };

export function film(root, { ui, history }) {
  const $ = (s) => root.querySelector(s), all = (s) => [...root.querySelectorAll(s)];
  const time = $('#time'), stage = $('#stage'), layers = $('#layers'), boxes = () => all('pro-box');
  paint(root); films(root); sounds(root);
  for (const l of all('[data-still]')) l.picture = still(l.dataset.still);
  $('#app-words').words = words();
  if (innerWidth < 600) root.querySelector('pro-split').size = 40;

  // The picture and its fields say the same numbers, whichever is moved.
  const fields = { x: $('#fx'), y: $('#fy'), w: $('#fw'), h: $('#fh'), turn: $('#ft') };
  const show = () => { const b = stage.chosen; for (const [k, f] of Object.entries(fields)) { f.disabled = !b; f.why = b ? '' : 'Choose something on the picture first'; if (b) f.value = b[k]; } };
  stage.addEventListener('input', show); stage.addEventListener('change', show);
  stage.addEventListener('choose', (e) => { layers.value = e.detail.box?.dataset.id ?? ''; show(); });
  layers.addEventListener('choose', (e) => stage.choose(boxes().find((b) => b.dataset.id === e.detail.value)));
  for (const [k, f] of Object.entries(fields)) f.addEventListener('input', () => { if (stage.chosen) stage.chosen[k] = f.value; });
  layers.addEventListener('change', (e) => { const l = e.target; if (e.detail.prop === 'shown') boxes().find((b) => b.dataset.id === l.value).hidden = !e.detail.to.shown; });
  layers.addEventListener('input', (e) => { const l = e.target; if (l.localName === 'pro-line') boxes().find((b) => b.dataset.id === l.value).hidden = l.shown === false; });

  const timing = $('[data-pro-help=timing]'), speed = $('[data-pro-help=speed]'), told = () => { timing.summary = `${Number(speed.value.toFixed(2))}×`; };
  speed.addEventListener('input', told); speed.addEventListener('change', told);

  // The timeline.
  const does = edits(time, history), run = clock(time, $('#app-play'), ui);
  $('#snap').addEventListener('click', () => { time.snap = $('#snap').on; });
  $('#app-tools').addEventListener('change', (e) => { e.stopPropagation(); time.tool = e.detail.to; });
  $('#in').onclick = () => time.zoomBy(1.5); $('#out').onclick = () => time.zoomBy(1 / 1.5); $('#fit').onclick = () => time.fit(); $('#cut').onclick = does.split;
  $('#app-words').addEventListener('seek', (e) => time.seek(e.detail.time, true));
  return { ...does, time, stage, shown: (on) => { if (!on && time.playing) run.go(false); } };
}
