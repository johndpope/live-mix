// Small playheads: one for each note that sounds, for each grain, or for a sound that
// goes round at its own length. An app sets them on every frame, so each is moved by a
// transform, and neither the page is laid out nor the sound drawn again.
import { sheet } from './element.js';
import { clamp } from './value.js';
import { tint } from './tint.js';

export const headsCss = sheet(`
  .heads { position: absolute; z-index: 2; inset: 0; overflow: clip; pointer-events: none; } .heads i { position: absolute; left: 0; bottom: 0; width: 100%; color: var(--pro-playhead); }
  .heads i::before, .heads i::after { content: ""; position: absolute; top: 0; left: 0; background: currentColor; box-shadow: 0 0 0 1px color-mix(in srgb, var(--pro-ground) 60%, transparent); } .heads i::before { bottom: 0; width: 1px; } .heads i::after { left: -2u; width: calc(4u + 1px); height: 2u; box-shadow: none; }
`);
// One of the eight colours is made light or dark enough to be seen on all of them.
const ink = (c) => (tint(c) === (c ?? '') ? tint(c) : `color-mix(in srgb, ${tint(c)} 45%, var(--pro-text))`);
// `list` is [{ time, level, color }], and `x(time)` how far along the box that is, as CSS.
export function placeHeads(box, list, x) {
  while (box.children.length > list.length) box.lastChild.remove();
  while (box.children.length < list.length) box.append(document.createElement('i'));
  list.forEach(({ time, level = 1, color }, i) => {
    const s = box.children[i].style, far = `translateX(${x(time)})`, tall = `${clamp(level, 0, 1) * 100}%`, c = ink(color);
    if (s.transform !== far) s.transform = far; if (s.height !== tall) s.height = tall;
    if (box.children[i]._c !== c) { box.children[i]._c = c; s.color = c; }
  });
}
