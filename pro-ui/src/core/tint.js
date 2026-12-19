// A colour as an app writes it, in `color` everywhere: 1 to 8 are the eight of the scheme and
// go round, so the ninth is the first again, and anything else is passed on as CSS.
const eighth = (c) => (/^-?\d+$/.test(c) ? ((c - 1) % 8 + 8) % 8 + 1 : 0);
export const tint = (c) => (eighth(c) ? `var(--pro-clip-${eighth(c)})` : c ?? '');
// What is written on it: the scheme has a colour for each of its own, and on any other it is
// black or white, whichever is read better.
export const inkFor = (c) => (eighth(c) ? `var(--pro-on-clip-${eighth(c)})` : `oklch(from ${c} clamp(0, (.57 - l) * 999, 1) 0 0)`);

// The ground of what a hand is down on: its own with so much of the ink on it. More of it would take words on a fill
// under what can be read, and what has no ground at rest needs more to be seen. A picture has no ink, so it goes darker.
export const pressed = (ground, ink = 'currentColor') => `color-mix(in srgb, ${ground ?? 'transparent'}, ${ink} ${ground ? 14 : 20}%)`;
export const pressedPicture = 'brightness(.8)';
// The same over whatever ground is there, for a small button that stands now on one and now on another.
export const down = `background-image: linear-gradient(${pressed()} 0 0);`;

// What is chosen is filled with the accent, and all that stands on that fill is in its ink, as in a button that is
// down: words, signs, the edges of controls, and a state, which has a shape or a word of its own. So much of the ink
// is in each of them, of a hundred. `filled` goes on the part that is filled, `kept` on the element round it, and
// `unfilled` gives what opens there, or is written in, the colours of the page again.
const INK = { text: 100, focus: 100, muted: 85, edge: 75, off: 65, line: 30, 'accent-soft': 20, 'note-soft': 20, raised: 12, sunken: 12, field: 12, panel: 0, ground: 0, 'on-off': 0, good: 100, note: 100 };
for (const c of ['accent', 'warn', 'danger', 'record', 'automation', 'mute', 'solo', 'solo-fill']) { INK[c] = 100; INK[`on-${c}`] = 0; }
const each = (say) => Object.entries(INK).map(([name, ink]) => say(name, ink)).join(' ');
export const kept = each((name) => `--kept-${name}: var(--pro-${name});`), unfilled = each((name) => `--pro-${name}: var(--kept-${name});`);
export const filled = `--filled: 1; ${each((name, ink) => `--pro-${name}: ${ink === 100 ? 'var(--kept-on-accent)' : ink ? `color-mix(in srgb, var(--kept-on-accent) ${ink}%, var(--kept-accent))` : 'var(--kept-accent)'};`)} background: var(--kept-accent); color: var(--pro-text);`;
