// Colours: read in any words CSS has for one, how far two stand apart, what is read on
// one, and what lies between two. One is text, '#rrggbb' or '#rrggbbaa', or its parts:
// red, green and blue from 0 to 255, and how much of it covers, from 0 to 1.
import { clamp } from './value.js';

const hex = (n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');
export const hexOf = ([r, g, b, a = 1]) => `#${hex(r)}${hex(g)}${hex(b)}${a < 1 ? hex(a * 255) : ''}`;
export const partsOf = (v) => (typeof v === 'string' ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(v.length > 7 ? parseInt(v.slice(7), 16) / 255 : 1) : v);
let pen = null;
// Null for what is none. The browser reads the ones with words and brackets.
export function readColour(text) {
  let t = String(text).trim().toLowerCase();
  if (/^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(t)) { t = t.replace('#', ''); if (t.length < 6) t = [...t].map((c) => c + c).join(''); return `#${t.replace(/^(.{6})ff$/, '$1')}`; }
  if (!t || /^(inherit|initial|unset|revert.*|currentcolor)$/.test(t) || !CSS.supports('color', t)) return null;
  pen ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  pen.clearRect(0, 0, 1, 1); pen.fillStyle = t; pen.fillRect(0, 0, 1, 1);
  const said = pen.fillStyle, all = said.match(/^rgba\((.+)\)$/)?.[1].split(',').map(Number);
  if (said[0] === '#') return said;
  if (all) return hexOf(all);
  const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data; return hexOf([r, g, b, a / 255]);
}
// How light it is, from 0 to 1, and how far two stand apart, from 1 to 21.
const lightOf = (c) => {
  const [r, g, b] = partsOf(typeof c === 'string' ? readColour(c) ?? '#888888' : c).map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [lightOf(a), lightOf(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// Black or white, whichever is read better on this colour.
export const inkOn = (c) => (lightOf(c) > 0.179 ? '#000000' : '#ffffff');
export const mix = (a, b, n) => a.map((v, i) => Math.round(v + (b[i] - v) * n));
