// The pictures of the help: what a control does, drawn as before and after, 294 by 40,
// and a small sign for each gesture. A drawing is a few shapes in the tokens' colours, so
// it follows every scheme and needs no stylesheet. What changes is the only thing in the
// accent, or in the warning colour where it goes away or is cut.
import { esc } from './element.js';

// One side of a drawing is 120 wide and 40 high, and is written in those numbers.
const paint = (fill, stroke, more = '') => `fill="${fill && `var(--pro-${fill})`}" stroke="${stroke && `var(--pro-${stroke})`}"${more}`.replaceAll('""', '"none"');
const DASH = ' stroke-dasharray="3 3"', looks = { is: paint('raised', 'edge'), new: paint('accent-soft', 'accent', ' stroke-width="1.5"'), goes: paint('', 'warn', ' stroke-width="1.5"'), none: paint('', 'edge', DASH) };
const box = (x, w, look = 'is', y = 10, h = 20, rx = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ${looks[look]}/>`;
const disc = (x, y, r, look = 'is') => box(x - r, r * 2, look, y - r, r * 2, r);
const line = (d, colour = 'muted', width = 1.5, more = '') => `<path d="${d}" ${paint('', colour, ` stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}`)}/>`;
const full = (d, colour) => `<path d="${d}" ${paint(colour, '')}/>`;
// A sound in a clip. It is one long sound, so a piece of it looks the same wherever it lies.
const LOUD = [3, 6, 10, 14, 11, 7, 12, 8, 4, 2, 5, 9, 13, 10, 5, 3, 7, 11, 8, 4];
const wave = (x, w, colour = 'muted', from = 0, by = () => 1, y = 20) => { let d = ''; for (let i = 0; i * 4 + 6 <= w; i += 1) { const h = Math.max(1, LOUD[(i + from) % LOUD.length] * by(i * 4 / w)); d += `M${x + 4 + i * 4} ${y - h / 2}v${h}`; } return line(d, colour, 2); };
const clip = (x, w, look, from) => box(x, w, look) + wave(x, w, look === 'new' ? 'accent' : 'muted', from);
// The playhead, a pointer with its tip at a place, and which way the hand goes.
const head = (x, colour = 'warn') => full(`M${x - 4} 3h8v3l-4 4-4-4z`, colour) + line(`M${x} 6v31`, colour);
const hand = (x, y) => `<path d="M${x} ${y}v11l2.6-2.3 1.9 4.2 2.2-1-1.9-4.1h3.5z" fill="var(--pro-text)" stroke="var(--pro-sunken)"/>`;
const way = (x, y, dx, dy = 0, colour = 'text') => { const s = Math.sign(dx + dy) * 3; return line(`M${x} ${y}l${dx} ${dy}${dx ? `m${-s} -3l${s} 3 ${-s} 3` : `m-3 ${-s}l3 ${s} 3 ${-s}`}`, colour); };
const ticks = (step, y = 4, from = 0) => { let d = ''; for (let x = from; x <= 120; x += step) d += `M${x} ${y}v${(x - from) % (step * 4) ? 3 : 6}`; return line(d, 'edge', 1); };
const diamond = (x, y, look = 'is') => `<path d="M${x} ${y - 4}l4 4-4 4-4-4z" ${looks[look]}/>`;
const rows = (...looked) => looked.map((look, i) => box(20, 80, look, 4 + i * 12, 8)).join('');
const meters = (levels, ...looked) => levels.map((h, i) => box(18 + i * 35, 14, looked[i], 4, 32) + (h ? full(`M${21 + i * 35} ${33 - h}h8v${h}h-8z`, looked[i] === 'new' ? 'accent' : 'muted') : '')).join('');
const hills = (colour = 'muted') => full('M28 35l14-14 10 9 12-15 28 20z', colour);
const film = (at, lit) => ['M0-5a5 5 0 1 0 .01 0z', 'M0-5l5.5 10h-11z', 'M-5-5h10v10h-10z', 'M0-6l6 6-6 6-6-6z'].map((d, i) => `<path transform="translate(${at + 12 + i * 24} 20)" d="${d}" fill="var(--pro-${lit?.includes(i) ? 'accent' : 'muted'})"/>`).join('');
const words = (...all) => all.map(([x, w, colour = 'muted']) => line(`M${x} 8h${w}`, colour, 4)).join('');

const GRID = line('M0 5h120M0 15h120M0 25h120M0 35h120M24 5v30M48 5v30M72 5v30M96 5v30', 'edge', 0.5), picked = box(26, 72, 'is', 5, 13) + full('M30 16l7-7 6 5 4-3 8 5z', 'muted'), POWER = 'M48 9v5M44.6 10.9a4.7 4.7 0 1 0 6.8 0', LINK = 'M8 18v-6a4 4 0 0 1 8 0v6a4 4 0 0 1-4 4M16 22v6a4 4 0 0 1-8 0v-6a4 4 0 0 1 4-4';

// By its word: what it says to a screen reader, before and then after, and the two sides.
// The words are about the drawing; what the control does is said by its entry.
const table = {
  split: () => ['One clip under the playhead, then two clips', clip(0, 120) + head(58), clip(0, 56, 'is') + clip(64, 56, 'is', 14) + line('M56 9v22M64 9v22', 'accent', 2)],
  trim: () => ['A clip pulled in by its end, then the shorter clip', clip(0, 112) + line('M112 9v22', 'text', 3) + hand(111, 21) + way(106, 5, -26), clip(0, 76) + box(76, 36, 'none') + line('M76 9v22', 'accent', 3)],
  ripple: () => ['Three clips with the middle one crossed, then the last one closed up to the first', clip(0, 38) + box(42, 32, 'goes') + line('M53 15l10 10M63 15l-10 10', 'warn', 2) + clip(78, 42, 'is', 9), clip(0, 38) + clip(39, 42, 'new', 9) + box(83, 36, 'none') + way(110, 20, -20, 0, 'accent')],
  move: () => ['A clip dragged towards another, then the two against each other', clip(0, 44) + clip(72, 44, 'is', 9) + hand(86, 21) + way(70, 5, -20), clip(0, 44) + clip(45, 44, 'new', 9) + box(91, 26, 'none') + line('M44.5 2v36', 'accent', 1.5)],
  slip: () => ['A clip with a circle and a triangle in it, then the same clip in the same place with a triangle and a square in it', box(24, 96, 'none', 12, 16) + box(24, 48, 'is', 7, 26) + film(24) + way(116, 5, -24), box(0, 96, 'none', 12, 16) + box(24, 48, 'is', 7, 26) + film(0, [1, 2])],
  fade: () => ['A clip that begins at once, then the clip coming up slowly', clip(6, 108), box(6, 108) + wave(6, 108, 'muted', 0, (t) => Math.min(1, t * 2)) + line('M6 30Q34 30 60 10', 'accent', 2) + disc(60, 10, 3, 'new')],
  crossfade: () => ['Two clips that meet, then the one going while the other comes', clip(0, 60) + clip(60, 60, 'is', 9), box(0, 120) + wave(0, 44) + wave(76, 44, 'muted', 9) + box(44, 32, 'new') + line('M44 10Q68 12 76 30M44 30Q52 12 76 10', 'accent')],
  copy: () => ['A clip dragged away with a plus at the pointer, then the clip and its copy', clip(0, 46) + hand(38, 20) + line('M53 31h8M57 27v8', 'text', 2) + way(54, 17, 40), clip(0, 46) + clip(66, 46, 'new')],
  loop: () => ['Playing that goes past the end of a clip, then playing that comes back to its start', clip(24, 72) + way(4, 5, 110), clip(24, 72) + line('M100 20h8v-15h-96v15h8m-3-3l3 3-3 3', 'accent')],
  range: () => ['A ruler over a clip, then a part of it between two marks', ticks(5) + clip(0, 120, 'is'), ticks(5) + clip(0, 120, 'is') + box(38, 42, 'new', 3, 34, 0) + line('M44 3h-6v34h6M74 3h6v34h-6', 'accent', 2)],
  zoom: () => ['Short clips under a close scale, then the same clips long under a wide one', ticks(4) + box(0, 22, 'is', 16, 16) + box(24, 14, 'new', 16, 16) + box(40, 30, 'is', 16, 16) + box(72, 18, 'is', 16, 16) + box(92, 28, 'is', 16, 16), ticks(12) + box(0, 34, 'is', 16, 16) + box(37, 42, 'new', 16, 16) + box(82, 38, 'is', 16, 16)],
  mark: () => ['The playhead on a ruler, then a flag at that place', ticks(5, 16) + box(0, 120, 'is', 26, 10) + line('M60 4v32', 'text') + full('M56 2h8v3l-4 4-4-4z', 'text'), ticks(5, 16) + box(0, 120, 'is', 26, 10) + line('M60 4v32', 'accent') + full('M60 3h22l-5 4 5 4H60z', 'accent')],
  key: () => ['A flat line pulled up at one place, then the line rising to a key there', box(0, 120, 'none', 3, 34) + line('M0 28h120', 'text') + hand(60, 23) + way(60, 19, 0, -11), box(0, 120, 'none', 3, 34) + line('M0 28h24L60 11l36 17h24', 'accent') + diamond(60, 11, 'new')],
  bend: () => ['A straight line between two keys, then the line bent', line('M10 32L110 8', 'text') + diamond(10, 32) + diamond(110, 8) + hand(60, 21) + way(54, 13, 0, -9), line('M10 32L110 8', 'edge', 1, DASH) + line('M10 32Q22 10 110 8', 'accent', 2) + diamond(10, 32) + diamond(110, 8)],
  mute: () => ['Three channels that sound, then the middle one silent', meters([20, 26, 15], 'is', 'is', 'is'), meters([20, 0, 15], 'is', 'goes', 'is') + line('M53 36L67 4', 'warn')],
  solo: () => ['Three channels that sound, then only the middle one', meters([20, 26, 15], 'is', 'is', 'is'), meters([0, 26, 0], 'none', 'new', 'none')],
  group: () => ['Three things apart, then the three in one frame', [16, 50, 84].map((x) => box(x, 20)).join(''), box(12, 88, 'new', 3, 34, 4) + [18, 46, 74].map((x) => box(x, 20)).join('')],
  reorder: () => ['Three lines with the last one pulled up, then that line on top', rows('is', 'is', 'is') + line('M26 8h30M26 20h44M26 32h16', 'muted', 2) + hand(84, 28) + way(110, 34, 0, -24), rows('new', 'is', 'is') + line('M26 20h30M26 32h44', 'muted', 2) + line('M26 8h16', 'accent', 2)],
  unlink: () => ['A picture and its sound tied together, then the sound moved by itself', picked + box(26, 72, 'is', 22, 13) + wave(26, 72, 'muted', 6, () => 0.6, 28.5) + line(LINK, 'text', 2), picked + box(44, 72, 'new', 22, 13) + wave(44, 72, 'accent', 6, () => 0.6, 28.5) + line('M8 16v-4a4 4 0 0 1 8 0v2M16 26v3a4 4 0 0 1-8 0v-2', 'edge', 2)],
  box: () => ['A small box on a picture, then the box larger and turned', box(28, 64, 'is', 3, 34) + box(50, 16, 'is', 16, 11, 0) + [50, 66].map((x) => box(x - 1.5, 3, 'is', 14.5, 3, 0) + box(x - 1.5, 3, 'is', 25.5, 3, 0)).join('') + hand(66, 26), box(28, 64, 'is', 3, 34) + `<g transform="rotate(-14 60 20)">${box(44, 32, 'new', 10, 20, 0)}${[44, 76].map((x) => box(x - 2, 4, 'new', 8, 4, 0) + box(x - 2, 4, 'new', 28, 4, 0)).join('')}</g>`],
  crop: () => ['A picture with a smaller frame drawn in it, then only that part', box(28, 64, 'is', 4, 32) + hills() + disc(82, 12, 3) + line('M42 14v-5h6M68 9h6v5M74 26v5h-6M48 31h-6v-5', 'warn', 2), box(28, 64, 'none', 4, 32) + `<svg x="42" y="9" width="32" height="22" viewBox="42 9 32 22">${box(28, 64, 'is', 4, 32)}${hills('accent')}</svg>` + box(42, 32, 'new', 9, 22, 0)],
  compare: () => ['Two pictures side by side, then one over the other with a line between them', box(2, 52, 'is', 5, 30) + full('M6 33l14-13 9 8 6-5 15 10z', 'muted') + box(66, 52, 'is', 5, 30) + disc(92, 20, 8), box(34, 52, 'is', 5, 30) + full('M38 33l14-13 8 7v6z', 'muted') + disc(66, 20, 8) + box(34, 26, 'is', 5, 30) + full('M38 33l14-13 8 7v6z', 'muted') + line('M60 2v36', 'accent', 2) + disc(60, 20, 4, 'new')],
  record: () => ['An empty lane, then a clip that grows behind the playhead', box(0, 120, 'none') + line('M20 4v32', 'text') + disc(10, 20, 4), box(0, 120, 'none') + clip(20, 62, 'new') + line('M82 4v32', 'text') + full('M10 16a4 4 0 1 0 .01 0z', 'accent')],
  take: () => ['Three takes with the first one in use, then the second one in use', rows('is', 'none', 'none') + line('M26 8h50', 'text', 3) + hand(84, 19), rows('none', 'new', 'none') + line('M26 20h50', 'accent', 3)],
  power: () => ['A sound that is changed on its way through a device, then the device off and the sound as it came', line('M2 20q4-8 8 0t8 0t8 0', 'text') + box(38, 44, 'is', 5, 30, 4) + line(POWER, 'accent', 1.5) + line('M90 20l4-11 5 20 5-20 5 20 4-9', 'text'), line('M2 20q4-8 8 0t8 0t8 0', 'text') + box(38, 44, 'none', 5, 30, 4) + line(POWER, 'edge', 1.5) + line('M90 20q4-8 8 0t8 0t8 0', 'accent')],
  cable: () => ['A wave and a knob apart, then a cable from the wave to the knob, which moves', box(4, 32, 'is', 8, 24, 3) + line('M10 20q5-14 10 0t10 0', 'text') + disc(98, 19, 11) + line('M98 19V10', 'text', 2), box(4, 32, 'is', 8, 24, 3) + line('M10 20q5-14 10 0t10 0', 'text') + disc(98, 19, 11) + line('M98 19l6-7', 'text', 2) + line('M87 9a15 15 0 0 1 22 0', 'accent', 2.5) + line('M36 20C50 44 72 40 87 22', 'accent', 2) + full('M36 17a3 3 0 1 0 .01 0zM87 19a3 3 0 1 0 .01 0z', 'accent')],
  launch: () => ['A pad that waits while the playhead is between two bars, then the pad playing from the next bar', box(4, 26, 'none', 7, 26, 4) + line('M13 14v12l9-6z', 'muted') + line('M50 8v24M78 8v24M106 8v24', 'edge') + head(60, 'text') + way(63, 20, 12), box(4, 26, 'new', 7, 26, 4) + full('M13 13v14l10-7z', 'accent') + line('M50 8v24M106 8v24', 'edge') + head(78, 'accent')],
  notes: () => ['An empty grid with a pointer on it, then a note drawn there and pulled longer', GRID + hand(26, 19), GRID + `<rect x="24" y="15" width="48" height="10" rx="1" fill="var(--pro-accent)"/>` + hand(71, 19) + way(80, 10, 20)],
  velocity: () => ['Four notes equally loud, then the third one louder', [14, 44, 74, 104].map((x) => line(`M${x} 36V22`, 'text', 3) + disc(x, 20, 3.5)).join('') + way(84, 17, 0, -12), [14, 44, 104].map((x) => line(`M${x} 36V22`, 'text', 3) + disc(x, 20, 3.5)).join('') + line('M74 36V8', 'accent', 3) + disc(74, 7, 3.5, 'new')],
  level: () => ['A soft clip with its line low, then the line pulled up and the clip louder', box(4, 112) + wave(4, 112, 'muted', 0, () => 0.4) + line('M4 25h112', 'text') + hand(60, 25) + way(76, 21, 0, -9), box(4, 112) + wave(4, 112, 'muted', 0, () => 1.2) + line('M4 14h112', 'accent', 2)],
  paint: () => ['An empty lane with a pointer at its start, then a clip where the pointer went', box(0, 120, 'none') + hand(18, 18) + way(32, 20, 50), box(0, 120, 'none') + clip(18, 70, 'new') + hand(88, 18)],
  erase: () => ['Three clips with a pointer going over two of them, then only the first', clip(0, 36) + clip(40, 36, 'goes', 9) + clip(80, 36, 'goes', 3) + line('M48 20h54', 'warn', 2) + hand(102, 18), clip(0, 36) + box(40, 36, 'none') + box(80, 36, 'none')],
  words: () => ['A word crossed out over a clip, then the words and the clip closed up', words([4, 20], [32, 14], [90, 26]) + box(54, 28, 'goes', 4, 8) + line('M54 12L82 4', 'warn') + box(0, 120, 'is', 18, 16) + box(54, 28, 'goes', 18, 16, 0) + line('M54 34L82 18', 'warn'), words([4, 20], [32, 14], [58, 26]) + box(0, 54, 'is', 18, 16) + box(54, 36, 'is', 18, 16) + line('M54 16v20', 'accent', 2) + box(92, 27, 'none', 18, 16)],
};
const whole = (before, after) => `<svg width="294" height="40" viewBox="0 0 294 40"><rect x=".5" y=".5" width="293" height="39" rx="3" ${paint('sunken', 'line')}/><g transform="translate(8)">${before}</g>${line('M139 20h15m-5-5l5 5-5 5')}<g transform="translate(166)">${after}</g></svg>`;

// Each is only drawn when it is asked for: the page loads all of them and shows few.
export const pictures = Object.fromEntries(Object.entries(table).map(([word, sides]) => [word, { get says() { return sides()[0]; }, draw: () => whole(...sides().slice(1)) }]));
// The drawing of a word, as a picture with its words, or nothing where nobody drew it.
export const picture = (word) => { const it = Object.hasOwn(pictures, word) && pictures[word]; return it ? it.draw().replace('<svg', () => `<svg role="img" aria-label="${esc(it.says)}"`) : ''; };

// A sign for each gesture, 16 by 16, in the colour of the words beside it. A dot is a
// finger or a button that is down; an arrow is where it goes.
const dot = (x = 8, y = 8, r = 2.3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const ring = (r, of = '') => `<circle cx="8" cy="8" r="${r}"${of}/>`;
const path = (d) => `<path d="${d}"/>`;
const signs = {
  press: dot() + ring(5.2),
  double: dot(8, 8, 1.7) + ring(4) + ring(6.9),
  hold: ring(6.2) + '<path d="M8 8V3.5a4.5 4.5 0 1 1-4.5 4.5z" fill="currentColor" stroke="none"/>',
  point: '<path d="M4 2l8.5 6.3-4 .7L6.3 13z" stroke-linejoin="round"/>',
  drag: dot() + path('M6 3.3l2-2 2 2M6 12.7l2 2 2-2M3.3 6l-2 2 2 2M12.7 6l2 2-2 2'),
  updown: dot() + path('M8 4V1.3M8 12v2.7M5.3 3.8L8 1.2l2.7 2.6M5.3 12.2L8 14.8l2.7-2.6'),
  along: dot() + path('M4 8H1.3M12 8h2.7M3.8 5.3L1.2 8l2.6 2.7M12.2 5.3L14.8 8l-2.6 2.7'),
  round: dot(8, 8.5) + path('M3.6 12.7a6 6 0 1 1 8.8 0M12 9.2v3.7h3.5'),
  wheel: '<rect x="1.8" y="1.8" width="7.4" height="12.4" rx="3.7"/>' + path('M5.5 4.6v3M11.2 5.6L13 3.7l1.8 1.9M11.2 10.4l1.8 1.9 1.8-1.9'),
  right: '<rect x="4" y="1.8" width="8" height="12.4" rx="4"/><path d="M8 1.8a4 4 0 0 1 4 4V7.5H8z" fill="currentColor"/>',
  pinch: dot(5.7, 10.3) + dot(10.3, 5.7) + path('M1.8 10.5v3.7h3.7M14.2 5.5V1.8h-3.7'),
  twist: dot(5, 8) + dot(11, 8) + path('M3.5 3.6a6.3 6.3 0 0 1 9 0M12.8.9v3h-3M12.5 12.4a6.3 6.3 0 0 1-9 0M3.2 15.1v-3h3'),
  two: dot(4.5) + dot(11.5), three: dot(3, 8, 2) + dot(8, 8, 2) + dot(13, 8, 2),
  key: '<rect x="1.8" y="2.8" width="12.4" height="10.4" rx="2"/>' + path('M5 10h6'),
  type: path('M8 3v10M5.5 2.3c1.5 0 2.5.3 2.5 1.2 0-.9 1-1.2 2.5-1.2M5.5 13.7c1.5 0 2.5-.3 2.5-1.2 0 .9 1 1.2 2.5 1.2'),
  drop: path('M8 1.5v7M5 5.8l3 3 3-3M2 9.5v4.5h12V9.5'),
};
// A picture is one of these by its word, or is one of the app at an address.
export const address = (text) => /[/:.]/.test(text);
// Which one, by the first words of a line of help. The first that fits is it, so what is
// held or dragged comes before what is only pressed, and a key comes last.
const HOW = [
  [/finger tapped|fingers tapped|second finger/, 'two'], [/^three/, 'three'], [/^two fingers on|^two.*turn/, 'twist'], [/^two fingers/, 'pinch'], [/^hold/, 'hold'], [/^right/, 'right'],
  [/wheel|scroll/, 'wheel'], [/^ring|the ring|round/, 'round'], [/double|twice/, 'double'], [/keys|keyboard/, 'key'],
  [/up (and|or)|drag up|lower edge/, 'updown'], [/sideways|along|across|(an|its) end$|slide|swipe|^push/, 'along'], [/drag|pull|select|corner/, 'drag'],
  [/^(rest|point)/, 'point'], [/^(type|letters)/, 'type'], [/^drop/, 'drop'], [/click|tap|press|touch|pin|more|^[×+−]|^m, s/, 'press'],
  [/^[⌘⌥⇧⌃⌫⌦↩↵⇥←→↑↓{?*]|^(esc|enter|space|delete|backspace|home|end|page|tab|ctrl|alt|shift|arrows|its arrows|f?\d|\w( |$))/, 'key'],
];
// `what` it does is only asked for two fingers, which turn a thing or draw it apart.
export function gesture(how, what = '') {
  const text = (/^two/i.test(how) ? `${how} ${what}` : how).trim().toLowerCase(), sign = HOW.find(([is]) => is.test(text))?.[1];
  return sign ? `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true" data-sign="${sign}">${signs[sign]}</svg>` : '';
}
