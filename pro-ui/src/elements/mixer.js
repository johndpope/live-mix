// A mixer: strips side by side, their faders on one line. What a strip's parts
// tell, the strip tells, with the name of what changed.
import { ProElement, sheet, esc, named, setHtml, describe } from '../core/element.js';
import { putIn } from '../core/children.js';
import { hold } from '../core/gesture.js';
import { carry, dropZone } from '../core/drop.js';
import { deepActive } from '../core/float.js';
import { icon } from '../core/icons.js';
import { rename } from '../core/rename.js';
import { reveal } from '../core/scroll.js';
import { sized } from '../core/sized.js';
import { middleCut, tell } from '../core/text.js';
import { clamp, say, toPosition } from '../core/value.js';
import { parts } from './display.js';
import { turn, shows, units } from './helpers.js';
import { down, tint } from '../core/tint.js';
import { softly } from '../core/press.js';
import './numbers.js';
import './meter.js';

const KEYS = { muted: ['M', 'Mute'], solo: ['S', 'Solo'], armed: [icon('record'), 'Record'] };
// Which of them a strip has, as the words for them: an output has no dot, and a strip may have any of the three.
const pressed = (el) => Object.keys(KEYS).filter((k) => shows(el, `.set [data-k=${k}]`)).join(' '), has = (...of) => (el) => of.includes(pressed(el)), solos = (el) => pressed(el).includes('solo');
const presses = (how) => [['M, S and the dot', 'Mute, solo, record', has('muted solo armed')], ['M and S', 'Mute, solo', has('muted solo')], [`${how} M`, 'Mute', has('muted', 'muted armed')], [`${how} S`, 'Solo', has('solo', 'solo armed')], [`${how} the dot`, 'Record', has('armed', 'muted armed', 'solo armed')]];
const LOW = -120;
// What the name of a strip is cut by, beside its room: itself, and its weight, which is less where it is not heard.
const cutBy = (s) => `${s.label || s.id} ${s.detail} ${(s.muted || s.silent) && !s.selected}`;
// Why nothing is heard of a strip that no hand has muted, in the place of its peak: in as many words as have room there.
// Where none have, or it lies, the ring of its M says it, as on the head of a lane.
function reason(s) {
  const el = s.$('.by'), by = s.mixer?._by, is = s.silent && !s.muted && !s.disabled && !s.flat && s.has('fader'), now = is && `${s.clientWidth} ${headless(s)} ${by}`;
  if (s._said === now) return el.textContent;
  s._said = now; el.hidden = !is;
  el.textContent = is ? [...(by ? [`Solo: ${by}`] : []), 'Solo elsewhere', 'By solo'].find((text) => { el.textContent = text; return el.scrollWidth <= el.clientWidth; }) ?? '' : '';
  el.hidden = !el.textContent;
  return el.textContent;
}
// What of its figures stays while the numbers in them go.
const shape = (s) => s.figures.map((f) => `${f.label} ${f.unit}`).join();
// It has no head: what stands there else, a sign, is beside its name, and it is carried by that.
const headless = (el) => el.hasAttribute('data-headless');
// The effects in what stands in a strip, each a line of it: those of a chain, or of a box of the page's own around them. In
// a box without one of ours each thing in it is one, as far as they stand under each other.
const linesIn = (el, alone) => {
  const all = el.localName === 'pro-chain' ? el.devices ?? [] : el.localName.includes('-') ? [] : [...el.querySelectorAll('pro-device')]; if (all.length || el.localName === 'pro-chain') return all;
  const { display, flexDirection: way } = getComputedStyle(el), down = /flex/.test(display) ? way.startsWith('column') : /^(block|flow-root|list-item|grid)$/.test(display);
  return alone && down && el.children.length > 1 && [...el.children].every((c) => !/^inline/.test(getComputedStyle(c).display)) ? [...el.children] : [el];
};
// How high the effects and the sends of a strip are together, with the space under them, however far apart they stand.
const stack = (s) => { const box = s.$('.upper'), low = box.classList.contains('low'), high = (...of) => parseFloat(getComputedStyle(...of).height) || 0; return Math.round([...box.children].reduce((n, x) => n + high(x) + (parseFloat(getComputedStyle(x).marginBottom) || 0) + (low ? 0 : x.scrollHeight - x.clientHeight), high(box, '::after')) + (parseFloat(getComputedStyle(box).paddingTop) || 0)); };

// Whether a list goes on over its first edge and under its last, where it fades. Of a low one a number says how many more there are.
const beyond = (x) => { const low = x.matches('.low > slot') && (x.name === 'sends' || x.getRootNode().host.mixer.tight > 1); return [!low && x.scrollTop > 1, !low && x.scrollTop + x.clientHeight < x.scrollHeight - 1]; };
const fades = (x, [over, under] = beyond(x)) => { x.classList.toggle('past', over); x.classList.toggle('more', under); };

export class ProStrip extends ProElement {
  static says = 'One channel of a mixer: its effects, its place, its level.';
  static help = { mouse: [...presses('Click'), ['⌥ click S', 'Only this one', solos], ['Drag the top', 'Puts it in another place', (el) => !headless(el)], ['Drag the name', 'Puts it in another place', headless], ['F2', 'Gives it a name', (el) => el.renames]], finger: [...presses('Tap'), ['Hold the top', 'Takes it to another place', (el) => !headless(el)], ['Hold the name', 'Takes it to another place', headless]] };
  // kind: track, group, return, master. The app knows it by its `id`.
  static props = { label: '', detail: '', number: '', icon: '', color: '8', kind: 'track', value: 0, pan: 0, min: -60, max: 6, least: null, muted: false, solo: false, armed: false, silent: false, soloSafe: false, selected: false, narrow: false, wide: false, flat: false, apart: false, parts: 'inserts sends pan fader buttons arm name', renames: true, byStep: false, wrong: '', group: '', disabled: false, why: '' };
  static css = sheet(`
    :host { position: relative; display: flex; flex-direction: column; flex: none; --w: 76u; width: var(--w); min-height: 0; background: var(--pro-panel); border: 1px solid var(--pro-line); border-radius: var(--pro-radius); --pro-knob: calc(28 * var(--pro-u)); --half: 35u; /* From its middle to the end of its meter. */ --ring: var(--pro-focus, var(--pro-accent)); } :host([data-alone]) { min-height: min-content; } :host([narrow]) { --w: 48u; --half: 21u; } :host([wide]) { --w: 120u; --pro-hint-size: var(--pro-number-size); /* It has room for what is read. */ } :host([data-kind=master]) { width: calc(var(--w) + 3px); border-left: 4px double var(--pro-edge); }
    :host([selected])::after { content: ""; position: absolute; inset: -1px; border: 2px solid var(--pro-accent); border-radius: inherit; pointer-events: none; z-index: 4; } :host(:focus-visible) { outline: 2px solid var(--pro-accent); outline-offset: 1px; z-index: 5; }
    .top { flex: none; padding-top: 3u; border-top: 3u solid var(--c); border-radius: 2px 2px 0 0; display: flex; align-items: center; gap: 4u; height: 22u; padding: 0 5u; color: var(--pro-muted); touch-action: pan-x pan-y; } :host([data-kind=return]) .top { border-top-style: dashed; } .top .icon { width: 14u; height: 14u; margin-left: auto; } :host([data-move]) .top { cursor: grab; }
    .upper { flex: 0 1 auto; height: var(--upper, auto); min-height: 0; padding: 0 3u; display: flex; flex-direction: column; overflow: hidden auto; scrollbar-width: none; } .upper::-webkit-scrollbar { display: none; } .upper:not(.bare)::after { content: ""; flex: none; height: 6u; } slot[name=sends], slot[name=inserts] { flex: none; display: flex; flex-direction: column; gap: 2u; } /* The sends stand at the foot, so that one send is on one line in all strips. */ slot[name=sends] { margin-top: auto; } slot[name=inserts]:not([hidden]) + slot[name=sends] { padding-top: 6u; } :host([data-tight]:not([data-one])) slot[name=sends], .upper slot[hidden] { display: none; }
    /* Where a mixer keeps both in view, many effects move behind their own end, and the sends stay under them. */
    .kept:not(.low) { overflow: hidden; } .kept:not(.low) slot { min-height: 0; overflow: hidden auto; scrollbar-width: none; } .kept:not(.low) slot::-webkit-scrollbar { display: none; } .kept:not(.low) slot[name=inserts] { flex: 0 1 auto; } .kept:not(.low) slot[name=sends] { max-height: 50%; } .kept ::slotted(*) { flex: none; } /* The ring round a send stands outside it, and what scrolls would cut it. */ .kept slot[name=sends][name] { padding-bottom: 3px; margin-bottom: -3px; scroll-padding-top: 3px; } :is(.upper, .kept slot).more { mask-image: linear-gradient(#000 calc(100% - 14u), transparent); } :is(.upper, .kept slot).past { mask-image: linear-gradient(transparent, #000 14u); } :is(.upper, .kept slot).past.more { mask-image: linear-gradient(transparent, #000 14u, #000 calc(100% - 14u), transparent); }
    /* Low, and of each still a line in view: what is behind it scrolls, line by line, and how many more effects there are stands in the head. Where there is no room for that they are there to be measured, and no more. */
    .upper.low { overflow: hidden; } .low slot { max-height: var(--line, 0); overflow: hidden auto; scrollbar-width: none; scroll-snap-type: y mandatory; --snap: start; } .low slot::-webkit-scrollbar { display: none; } .low ::slotted(*) { flex: none; } .low ::slotted(:not(pro-chain)) { scroll-snap-align: start; } .upper.low slot[name=sends][name] { max-height: calc(var(--line, 0px) + 3px); gap: max(2u, 3px); padding-top: 3px; border-top: calc(4u - 3px) solid transparent; } .upper.low slot.out[name] { max-height: 0; margin: 0; padding: 0; border: 0; visibility: hidden; } :host([data-one]) .upper { flex-shrink: 0; }
    .count.rest { padding: 0 3u; position: absolute; top: 3u; right: 2u; height: 19u; font-size: var(--pro-hint-size); --beyond: calc((19u - var(--pro-grip)) / 2) -3u; }
    /* A send is a name with a line under it. Its number is told as it moves. With its name and its number inside, it is a row like an effect. */
    ::slotted(pro-slider[slot=sends]:not([inside])) { --pro-row: 14u; grid-template-columns: minmax(0, 1fr) !important; width: calc(100% + 60u); clip-path: inset(-6u 60u -6u -2px); margin-right: -60u; } :host([wide]) ::slotted(pro-slider[slot=sends]:not([inside])) { width: auto; clip-path: none; margin: 0; }
    .count { --beyond: calc(var(--pro-small) - var(--pro-grip)) 0 0; z-index: 1; overflow: visible; flex: none; height: var(--pro-small); padding: 0 5u; text-align: left; border-radius: var(--pro-radius); } .count:has(span) { display: flex; align-items: center; gap: 4u; } .count span { flex: 1; display: flex; flex-wrap: wrap; gap: 2u; height: 10u; overflow: hidden; } .count i { width: 6u; height: 10u; border-radius: 1u; } @hover { .count:hover { background: var(--pro-raised); color: var(--pro-text); } } .count:active, .peak:active { ${down} }
    .pan { flex: none; height: calc(30u + var(--pro-small)); display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; } .pan pro-knob { margin-top: calc(-2u - var(--pro-leading)); clip-path: inset(calc(var(--pro-leading) + 2u - 4px) -8px -8px); } .pan.line { height: 16u; overflow-x: clip; } .pan pro-slider { --pro-row: 16u; width: calc(100% - 6u + 60u); justify-self: start; margin: 0 -60u 0 3u; clip-path: inset(-6u 60u -6u -2px); }
    .reading { flex: none; display: flex; justify-content: center; font: var(--pro-hint-size)/1.3 var(--pro-figures); color: var(--pro-muted); }
    .peak { flex: none; align-self: flex-end; min-width: 34u; height: 16u; margin-right: calc(50% - var(--half)); padding: 0 3u; text-align: right; font-size: var(--pro-hint-size); color: var(--pro-muted); border-radius: var(--pro-radius); --beyond: -3u -3u calc(19u - var(--pro-grip)) min(0px, 34u - var(--pro-grip)); z-index: 1; } .peak.over { background: var(--pro-danger); color: var(--pro-on-danger); font-weight: 600; } @hover { .peak:not(.over):hover { color: var(--pro-text); } .peak.over:hover { box-shadow: inset 0 0 0 1px var(--pro-text); } }
    .by { flex: none; height: 16u; margin: 0 calc(50% + 3u - var(--half)) 0 3u; text-align: right; white-space: nowrap; overflow: hidden; font-size: var(--pro-hint-size); line-height: 16u; color: var(--pro-muted); }
    .fade { position: relative; flex: 1 1 calc(140u + var(--pro-small) + var(--pro-gap)); min-height: 64u; container-type: size; --pro-fader: calc(100cqh - var(--pro-small) - var(--pro-gap)); overflow: visible; } :host([data-least]) .fade { min-height: 60u; } /* So near its fader a meter of two channels is inside the strip too. */ .fade { --pro-gap: 2u; } /* The fader gives way first, as far as it stays one to work with, so that inserts of which a line is missing do not become a list that scrolls. */ :host(:not([data-low])) .fade { flex-shrink: 100; min-height: 120u; } .fade > div { position: absolute; top: 0; left: 0; right: 0; display: flex; justify-content: center; }
    .set { flex: none; height: var(--set, auto); align-content: start; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 2u; padding: 3u; } .set .icon { width: 14u; height: 14u; margin: auto; } .set button { --beyond: calc((var(--pro-row) - 2u - var(--pro-grip)) / 2) -1u; height: calc(var(--pro-row) - 2u); border-radius: var(--pro-radius); font-weight: 600; font-size: var(--pro-label-size); color: var(--pro-muted); background: var(--pro-raised); box-shadow: inset 0 0 0 1px var(--pro-edge); } @hover { .set button:hover { color: var(--pro-text); box-shadow: inset 0 0 0 1px var(--pro-text); } } .set button:active { background: var(--pro-sunken); } .set [aria-pressed=true]:active:active { ${down} }
    :host([apart]) .set { column-gap: 6u; }
    /* In a strip with room for them the three stand beside each other, each number under its word. In others they are lines, under M and S: beside those is room for a word in a low strip that is wide. */
    .set button:not([hidden]) ~ .figures { grid-row: 2; } :host([wide][data-low]) .set button:not([hidden]) ~ .figures { grid-row: 1; grid-column: auto; }
    .figures { grid-column: 1 / span var(--n, 1); container-type: inline-size; display: flex; flex-wrap: wrap; gap: 1u 4u; margin: 0; padding: 0 1u; font-size: var(--pro-hint-size); line-height: 1.1; color: var(--pro-muted); } .figures div { flex: 1 0 100%; min-width: 0; display: flex; justify-content: space-between; gap: 4u; } .figures dt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-bottom: 2u; margin-bottom: -2u; /* The foot of a letter is lower than its line. */ } .figures dd { margin: 0; color: var(--pro-text); font-family: var(--pro-figures); white-space: nowrap; } .figures dd span { position: absolute; clip-path: inset(50%); } @container (min-width: 9.5em) { .figures div { flex: 1 1 0; display: block; } }
    /* Narrow it is as many rows as it needs, and a last one that is alone in its row fills it. */
    :host([narrow]) .set { padding: 3u 1u; grid-auto-flow: row; grid-template-columns: repeat(auto-fit, minmax(calc(var(--pro-grip) - 6u), 1fr)); } :host([narrow]:not([data-low])) .set > :is([data-k=armed], .figures) { grid-column: 1 / -1; }
    /* A low mixer has more room beside a strip than under it. */
    :host([data-low]:not([flat])) { min-width: calc(3 * (var(--pro-grip) - 4u) + 12u); } :host([data-low]:not([flat])) .set { grid-auto-flow: column; grid-template-columns: none; }
    /* The lowest one has no ground for nothing: no head, which would hold a sign at most. The sign stands beside the name, by which the strip is carried then, and the peak under its meter, beside the number. */
    .own { display: none; } :host([data-headless]) :is(.top > *, .upper:not(.kept)) { display: none; } :host([data-headless]) .top { height: 3u; padding: 0; } :host([data-headless]) .pan { margin-bottom: 3u; } :host([data-headless]) .peak { order: 1; height: var(--pro-small); margin: calc(-1 * var(--pro-small)) 3u 0 0; --beyond: calc(var(--pro-small) - var(--pro-grip)) 0 0; } :host([data-headless][disabled]) .peak { visibility: hidden; } :host([data-headless]) .by { order: 1; height: var(--pro-small); margin: calc(-1 * var(--pro-small)) 3u 0 calc(50% + 2.8 * var(--pro-number-size)); line-height: var(--pro-small); } :host([data-headless]) :is(.set, .name) { order: 2; }
    :host([data-headless]) .name { display: grid; grid-template-columns: 1fr auto minmax(0, auto) 1fr; touch-action: pan-x pan-y; } :host([data-headless]) .name span { grid-column: 3; } :host([data-headless]) .own:not(:empty) { display: block; grid-column: 2; margin-right: 5u; } :host([data-headless]) .detail { grid-column: 1 / -1; }
    /* What it keeps of its effects has the top to itself then, with how many more there are at the end of the first. */
    :host([data-headless]) .upper { padding-top: 2u; } :host([data-headless][data-more]) slot[name=inserts] { padding-right: 21u; } :host([data-headless]) .count.rest { top: 5u; height: var(--first, 22u); }
    /* A wide one has room for what is read and for what is pressed: letters as large as elsewhere, the level's number and its peak beside each other, and how many more effects there are clear of the first. */
    :host([wide]) .set button { font-size: var(--pro-text-size); } :host([wide]) .count.rest { width: 24u; padding: 0; text-align: center; font-family: var(--pro-figures); } :host([wide][data-headless][data-more]) slot[name=inserts] { padding-right: 27u; } :host([wide][data-headless]) .fade { --typed: 36u; } :host([wide][data-headless]) .peak { margin-right: 3u; text-align: center; /* Red, it ends where Solo ends, and its number has as much room at either side. */ } :host([wide]) .figures { justify-content: space-between; padding: 0; } @container (min-width: 9.5em) { :host([wide]) .figures div { flex: 0 1 auto; } }
    /* Where it lies in a wide strip there is room for the number of its place. */
    :host([wide]) .pan.line { height: 18u; } :host([wide]) .pan.line pro-slider { --pro-row: 18u; width: calc(100% - 8u); margin: 0 4u; clip-path: none; } .own .icon { display: block; width: 14u; height: 14u; } :host([data-headless][data-move]) .name { cursor: grab; }
    .set [aria-pressed=true] { box-shadow: none; } .set [data-k=muted][aria-pressed=true] { background: var(--pro-mute); color: var(--pro-on-mute); } .set [data-k=solo][aria-pressed=true] { background: var(--pro-solo-fill); color: var(--pro-on-solo-fill); } .set [data-k=solo]:where([aria-pressed=true]) { box-shadow: inset 0 0 0 1px var(--pro-solo); } .set [data-k=armed][aria-pressed=true] { background: var(--pro-record); color: var(--pro-on-record); }
    /* Filled is on, as M and S are: until it is armed the dot is an empty ring, wider and thinner than a letter O. */
    .set [data-k=armed]:not([aria-pressed=true]) circle { r: 5.5px; fill: none; stroke-width: 1.25; }
    /* Silent since another one is solo, with no room to say so: its M is not down, and has a ring. */
    .set .hushed { color: var(--pro-mute); box-shadow: inset 0 0 0 2px var(--pro-mute); }
    .name { position: relative; flex: none; height: var(--pro-row); display: grid; place-items: center; padding: 0 4u; border-top: 1px solid var(--pro-line); font-weight: 600; } .name span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .name.two { height: calc(var(--pro-row) + 10u); align-content: center; } .detail { max-width: 100%; min-height: 1.2em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 400 var(--pro-hint-size)/1.2 var(--pro-font); color: var(--pro-muted); } :host([selected]:not([disabled])) .detail { color: inherit; } :host([selected]:not([disabled])) .name { background: var(--pro-accent); color: var(--pro-on-accent); border-color: var(--pro-accent); }
    /* What is not heard lies in the shade: it has the ground in place of a plate, and so have the cards and the controls on it, by their edges alone. */
    :host(:is([muted], [silent])) { background: var(--pro-ground); } :host(:is([muted], [silent])) .upper { --pro-panel: var(--pro-ground); } :host(:is([muted], [silent])) :is(.pan, .fade, .set) { --pro-raised: var(--pro-ground); } :host(:is([muted], [silent]):not([selected])) .name { font-weight: 400; } :host(:where([muted], [silent])) .name { color: var(--pro-muted); }
    .away { visibility: hidden; } :host(:is([muted], [silent])) :is(.top, .upper, .count, .pan, .reading, .peak:not(.over), .fade) { --pro-focus: var(--ring); --pro-accent: var(--pro-edge); --pro-accent-soft: var(--pro-line); --pro-text: var(--pro-muted); color: var(--pro-muted); } :host(:is([muted], [silent])) :is(.top .i, pro-meter) { opacity: .55; } :host(:is([muted], [silent])) pro-meter { --pro-good: var(--pro-off); --pro-warm: var(--pro-off); }
    :host([disabled]) .set button { color: var(--pro-off); background: none; box-shadow: inset 0 0 0 1px var(--pro-line); } :host([disabled]) .name { color: var(--pro-off); } :host([disabled][selected]) .name { background: var(--pro-line); color: var(--pro-muted); }
    :host([flat]) { width: auto; height: calc(max(40u, var(--pro-row) + 14u)); display: grid; grid-template-columns: var(--band, 4u) minmax(48u, .4fr) calc(2 * max(22u, var(--pro-grip)) + 2u) minmax(0, 1fr) auto 38u; align-items: center; column-gap: 6u; padding-right: 6u; } /* Its line at the side is wider, and its name still stands under the others. */ :host([flat][data-kind=master]) { --band: calc(4u - 3px); } :host([flat]) .top { width: 4u; height: 100%; padding: 0; border: 0; background: var(--c); border-radius: 2px 0 0 2px; position: relative; } :host([flat]) .top::before { content: ""; position: absolute; inset: 0 -14u 0 0; } :host([flat]) .top > * { display: none; } :host([flat][data-kind=return]) .top { background: repeating-linear-gradient(var(--c) 0 5u, transparent 5u 8u); }
    :host([flat]) :is(.upper, .count, .peak, .figures) { display: none; } :host([flat]) :is(.top, .name, .set, .fade, .reading, .pan) { grid-row: 1; } :host([flat]) .name { grid-column: 2; border: 0; justify-items: start; border-radius: var(--pro-radius); } :host([flat]) .set { grid-column: 3; height: auto; grid-template-columns: 1fr 1fr; padding: 0; } :host([flat]) .fade { grid-column: 4; min-height: 0; height: calc(var(--pro-row) + 10u); container-type: normal; } :host([flat]) .fade > div { position: static; display: block; } :host([flat][data-short]) .fade { overflow-x: clip; --number: calc(5.3 * var(--pro-number-size) + 2u); } :host([flat][data-short]) .fade pro-fader { width: calc(100% + var(--number)); margin-right: calc(-1 * var(--number)); clip-path: inset(-6u var(--number) -6u -2px); } :host([flat]) .reading { grid-column: 5; } :host([flat]) .pan { grid-column: 6; width: 38u; height: 36u; clip-path: inset(-2px -2px -4px); } /* The knob, which has no name and no number there, stands on the line of the name. */ :host([flat]) .pan pro-knob { margin-top: calc(2u - var(--pro-leading)); clip-path: inset(calc(var(--pro-leading) - 2u) -8px var(--pro-small)); }
  `);
  static order = ['pan', 'reading', 'fader', 'buttons', 'name'];
  get mixer() { return this.closest('pro-mixer'); }
  get key() { return this.id || this.label; }
  has(part) { return ` ${this.parts} `.includes(` ${part} `); }

  build() {
    this.shadowRoot.innerHTML = `<div class="top"><span class="number"></span><span class="i"></span></div><slot name="input"></slot><div class="upper"><slot name="inserts"></slot><slot name="sends"></slot></div><button class="count label" data-part="effects" title="Effects" hidden></button><div class="pan" data-part="pan"></div><div class="reading"><slot name="reading"></slot></div><span class="by" hidden></span><button class="peak number" data-part="peak" title="Peak"></button><div class="fade"><div><pro-fader data-k="value" data-part="level" data-pro-map="value"><pro-meter slot="meter" tabindex="-1"></pro-meter></pro-fader></div></div><div class="set">${Object.entries(KEYS).map(([k, [t]]) => `<button data-k="${k}" data-part="${{ muted: 'mute', armed: 'record' }[k] ?? k}" data-pro-map="${k}">${t}</button>`).join('')}<dl class="figures" hidden></dl></div><div class="name"><i class="own"></i><span></span><small class="detail" hidden></small></div>`;
    this._stop = !this.hasAttribute('tabindex'); if (this._stop) this.tabIndex = 0; this._peak = LOW;
    const told = { input: (el) => { this[el.dataset.k] = el.value; this.emit('input', { prop: el.dataset.k, value: el.value }); }, change: (el, { from, to }) => { const prop = el.dataset.k; this[prop] = to; this.tells({ [prop]: from }); }, grab: (el) => { this._hand = el.dataset.k; this.take(); }, release: () => { this.leave(); this._hand = ''; } };
    for (const c of ['.pan', '.fade']) parts(this.$(c), told);
    this.$('.set').addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (!k || this.refuses()) return; if (k === 'solo' && this.mixer?.soloMode === 'mixer') this.mixer.only(this, e.altKey || e.metaKey || e.ctrlKey); else this.toggle(k); });
    this.$('.peak').addEventListener('click', (e) => { if (e.altKey && this.mixer) this.mixer.clearPeaks(); else this.clearPeak(); });
    this.$('.upper').addEventListener('scroll', ({ target: x }) => fades(x), { capture: true, passive: true });
    this.$('.count').addEventListener('click', () => this.emit('open', { strip: this.key, part: 'inserts' }));
    for (const c of ['.name', '.top']) this.$(c).addEventListener('click', (e) => { if (!this.mixer) this.choose(e); });
    this.$('.name').addEventListener('dblclick', () => this.renames && this.rename());
    this.addEventListener('keydown', (e) => { if (e.composedPath()[0] === this && e.key === 'F2' && this.renames) { e.preventDefault(); e.stopPropagation(); this.rename(); } });
    // What came may be the first of its list, which has no height to be measured by until it is asked for.
    this.shadowRoot.addEventListener('slotchange', () => { this.draw(); this.fit(); });
    for (const c of ['.top', '.name']) hold(this.$(c), (x, y) => this.emit('menu', { strip: this.key, x, y }));
  }
  connectedCallback() { super.connectedCallback(); this._size = sized(['.fade', '.name', '.name span', '[name=inserts]', '[name=sends]'].map((c) => this.$(c)), () => this.fit()); }
  disconnectedCallback() { super.disconnectedCallback(); this._size(); this._rows?.(); this._rows = this._lines = null; }
  // Out of sight, as in a panel that is put away, a strip and its mixer keep how they stood: they are measured when they show.
  fit() {
    if (!this.offsetHeight) return;
    const f = this.$('.fade'), h = f.clientHeight, u = units(this, 1), room = Math.round(h / u - 40), over = `${stack(this)} ${u} ${JSON.stringify(this.asks())}`;
    if (this._over !== over) { this._over = over; this.mixer?.touch(); }
    if (this._fx !== this.fx.length) this.touch(); if (this.disabled) this.$('pro-fader').touch(); this.toggleAttribute('data-short', this.flat && f.clientWidth < 130 * u); if (Math.abs(room - (this._room ?? 0)) > 2) { this._room = room; this.touch(); } if (this._why !== reason(this)) this.touch(); this.cut();
  }
  // What a low mixer asks that keeps a line of each of its lists in view: how high its first effects are and its first send,
  // and what room there is for them. The lines are watched, since a list of a given
  // height does not grow with what is in it, and so is a box of the page's around them, which one more makes higher.
  asks() {
    const { mixer, fx } = this, keep = Boolean(mixer?.keepsOne && mixer.tight), [inserts, sends] = this.$('.upper').children, own = inserts.assignedElements(), first = keep ? (fx.length ? fx.slice(0, 3) : own) : [], send = keep && sends.assignedElements()[0], all = [...new Set([...own, ...first, send])].filter(Boolean);
    if (all.length !== this._lines?.length || all.some((el, i) => el !== this._lines[i])) { this._lines = all; this._rows?.(); this._rows = all.length ? sized(all, () => this.fit()) : null; }
    if (!keep) return null;
    const u = units(this, 1), high = (box, el) => Math.ceil(el.getBoundingClientRect().bottom - box.getBoundingClientRect().top - box.clientTop + box.scrollTop);
    return { fx: first.map((el) => high(inserts, el)), line: Math.ceil(first[0]?.getBoundingClientRect().height ?? 0), send: send ? Math.ceil(send.getBoundingClientRect().height) + 4 * u : 0, room: this.room() };
  }
  // Without a head its peak is on the line of its number and takes nothing.
  // What the rest of it leaves beside a fader at its least for its lists, their count and the second line of its name.
  room() {
    const u = units(this, 1), rest = [...this.shadowRoot.children].flatMap((el) => (el.localName === 'slot' ? el.assignedElements() : el.matches(`.upper, .fade, .count, .rod${headless(this) ? ', .peak, .by' : ''}`) ? [] : el));
    return rest.reduce((n, el) => n - (el.offsetHeight ?? 0), this.clientHeight - (this.hasAttribute('data-least') ? 60 : this.mixer.tight > 1 ? 64 : 120) * u + (this.$('.name.two') ? 10 * u : 0));
  }
  get fx() { const all = [...this.querySelectorAll(':scope > [slot=inserts]')]; return all.flatMap((el) => linesIn(el, all.length === 1)); }
  toggle(k, to = !this[k]) { if (this[k] !== to) turn(this, k); }
  choose(e) { this.selected = true; this.focus(softly); this.emit('choose', { value: this.key, values: [this.key], add: Boolean(e?.shiftKey || e?.metaKey || e?.ctrlKey) }); }
  // It is typed where its letters stand.
  rename() { const field = !this.refuses() && rename(this, this.$('.name'), { value: this.label }); if (field && !this.flat) field.style.textAlign = 'center'; }

  // Its name is cut in its middle, and in a narrow strip with less of its end, where that
  // leaves a beginning. It is measured only when it, its weight or its room is another.
  cut() { middleCut(this.$('.detail'), this.detail); const t = this.$('.name span'), name = this.label || this.id; this._cut = cutBy(this); for (const last of [8, 4]) { middleCut(t, name, last); if (!t.dataset.proTip || /^..+…/.test(t.textContent)) return; } t.textContent = name; }

  // What is made of a level that was typed, as a field has it: a number, or in words why it is none.
  get read() { return this._read; } set read(fn) { this._read = fn; if (this._built) this.$('pro-fader').read = fn; }

  // Three figures under its meter, such as how loud the whole of a song is.
  get figures() { return this._figures ?? []; }
  set figures(list) { this._figures = [...list ?? []].slice(0, 3); if (this._built && this._shape === shape(this)) this.counted(); else this.touch(); }
  // They may come with every frame: then no more than a number is written.
  counted() { for (const [i, dd] of this.shadowRoot.querySelectorAll('dd').entries()) { const { value } = this._figures[i], text = typeof value === 'number' ? (value > LOW ? say(value, { step: 0.1, digits: 1 }) : '−∞') : value || '–'; if (dd.firstChild.data !== text) dd.firstChild.data = text; } }

  // Levels come with every frame. They go straight to the meter and draw nothing else.
  setLevels({ level, rms, right }) {
    const p = this._p, m = this.$?.('pro-meter');
    if (level !== undefined) p.level = level; if (rms !== undefined) p.rms = rms; if (right !== undefined) p.right = right;
    if (!m) return;
    // Two channels stand in the room of one.
    if (right !== undefined && m.size !== 4) m.size = 4;
    m.set({ level: p.level, rms: p.rms ?? null, right: p.right ?? null });
    const top = Math.max(p.level ?? LOW, p.right ?? LOW);
    if (top > this._peak) { this._peak = top; this.top(); }
  }
  get level() { return this._p.level ?? LOW; } set level(level) { this.setLevels({ level: Number(level) }); }
  get rms() { return this._p.rms; } set rms(rms) { this.setLevels({ rms: Number(rms) }); }
  get right() { return this._p.right; } set right(right) { this.setLevels({ right: Number(right) }); }
  get peak() { return this._peak; }
  clearPeak() { this._peak = LOW; this.$('pro-meter').clear(); this.top(); }
  // Where nothing was heard nothing is written. A screen reader hears how loud that is.
  top() { const b = this.$('.peak'), v = this._peak, text = v <= (this.$('pro-fader').heard?.min ?? this.min) ? '' : say(v, { step: 0.1, digits: 1 }); if (b.textContent !== text || !b.hasAttribute('aria-label')) { b.textContent = text; b.setAttribute('aria-label', `Peak ${text || '−∞'} dB, clear`); b.classList.toggle('over', v >= 0); b.tabIndex = text ? 0 : -1; } }

  // As many numbers beside the fader as stand clear of each other, and 0 always.
  marks() { const h = this._room || 140, at = (v) => toPosition(v, { min: this.min, max: this.max, taper: 'db' }) * h, kept = []; for (const v of [0, 6, 12, -12, -40, -6, -24]) if (v >= this.min && v <= this.max && kept.every((x) => Math.abs(at(x) - at(v)) >= 13)) kept.push(v); return kept.join(' '); }
  // The control for one number, which is another one where there is less room.
  hand(box, tag, prop, how) {
    let el = box.querySelector(`[data-k=${prop}]`);
    if (el?.localName !== tag) { el?.remove(); el = document.createElement(tag); el.dataset.k = el.dataset.proMap = prop; box.prepend(el); }
    Object.assign(el, how, { disabled: this.disabled, why: this.why });
    // What an app sets while a run of keys waits for its end is what stands, as after an undo.
    const to = this[prop]; if (!el.held || (el._burst && el.value !== to)) { el.value = to; this._p[prop] = to; }
    return el;
  }
  draw() {
    const { flat } = this, mixer = this.mixer, tight = mixer?.tight ?? 0, all = mixer?.union, on = (k) => this.has(k), name = this.label || this.id, was = headless(this), { fx } = this, n = fx.length, one = Boolean(mixer?.one), keep = Boolean(mixer?.keepsOne && tight > 0); this._fx = n;
    this.style.setProperty('--c', tint(this.color)); this.dataset.kind = this.kind; this.toggleAttribute('data-alone', !mixer); this.toggleAttribute('data-tight', tight > 0); this.toggleAttribute('data-low', tight > 1); this.toggleAttribute('data-one', one); this.toggleAttribute('data-least', keep && tight > 2); this.$('.upper').classList.toggle('low', keep); this.$('.upper').classList.toggle('kept', Boolean(mixer?.keepsOne)); this.toggleAttribute('data-headless', Boolean(mixer && headless(mixer))); this.toggleAttribute('data-move', Boolean(mixer) && !mixer.readonly && !/master|return/.test(this.kind));
    if (this._sign !== `${this.number} ${this.icon}`) { this._sign = `${this.number} ${this.icon}`; this.$('.top .number').textContent = this.number; this.$('.top .i').innerHTML = this.$('.own').innerHTML = icon(this.icon); }
    this.$('[name=inserts]').hidden = !on('inserts') || (tight > 1 && !keep); this.$('[name=sends]').hidden = !on('sends'); for (const el of this.querySelectorAll(':scope > pro-slider[slot=sends]')) el.toggleAttribute('data-slim', !this.wide);
    const count = this.$('.count'), words = this.narrow ? `${n} fx` : `${n} effect${n === 1 ? '' : 's'}`; count.hidden = !(tight > 1 && all?.has('inserts')) || (one && n < 2); count.classList.toggle('rest', one);
    // Where each has a colour of its own they are squares in those colours, as many as fit whole.
    const html = one ? `+${n - 1}` : n && fx.every((d) => d.accent || d.ground) ? `${n}<span>${fx.slice(0, 6).map((d) => `<i data-css="background:${esc(d.accent || d.ground)}"></i>`).join('')}</span>` : words;
    if (this._count !== html) { this._count = html; setHtml(count, html); count.setAttribute('aria-label', words); }
    count.classList.toggle('away', !n);
    this.toggleAttribute('data-more', one && n > 1 && tight > 1); const lies = !flat && (tight > 2 || headless(this)); this.$('.pan').classList.toggle('line', lies);
    // Where another strip has a part, its place is kept, so that all faders stand on one line.
    const put = (sel, is, kept) => { const el = this.$(sel); el.hidden = !is && !(kept && !flat); el.classList.toggle('away', !is && kept); };
    put('.pan', on('pan'), all?.has('pan')); put('.fade', on('fader'), all?.has('fader')); const why = this._why = reason(this); put('.peak', on('fader') && !why, all?.has('fader') && !why); const m = on('buttons') || on('mute'), s = on('buttons') || on('solo'), figures = this.figures.length > 0; put('.set', m || s || figures, all?.has('buttons')); put('.set [data-k=muted]', m, false); put('.set [data-k=solo]', s, false); put('.figures', figures, false); put('.set [data-k=armed]', on('arm') && this.kind === 'track' && !flat, false); put('.name', on('name'), all?.has('name')); const two = mixer ? mixer.two : this.detail !== ''; this.$('.name').classList.toggle('two', two); this.$('.detail').hidden = !two;
    put('.reading', tight < 3 && this.querySelector(':scope > [slot=reading]'), tight < 3 && all?.has('reading'));
    this.hand(this.$('.pan'), lies ? 'pro-slider' : 'pro-knob', 'pan', { label: 'Pan', unit: 'pan', min: -100, max: 100, default: 0, bare: true });
    const db = { label: 'Level', min: this.min, max: this.max, step: 0.1, default: 0, taper: 'db', floor: '−∞', signed: true, unit: (this.narrow && !flat) || headless(this) ? '' : 'dB' };
    const fader = this.hand(this.$('.fade > div'), 'pro-fader', 'value', { ...db, label: '', least: this.least, byStep: this.byStep, flat, narrow: this.narrow && !flat, marks: this.narrow || flat ? '' : this.marks() }); fader.read = this.read; fader.wrong = this.wrong; fader.setAttribute('aria-label', 'Level'); fader._wide = () => [this.clientWidth - 6]; fader._told = this.detail === this.why; // It says for the whole strip why that is off, in all of its width.
    Object.assign(this.$('pro-meter'), { min: fader.heard.min, max: fader.heard.max, flat, size: this.wide && !flat ? 11 : 8, label: `Level of ${name}` });
    for (const b of this.$('.set').querySelectorAll('button')) { const { k } = b.dataset; b.setAttribute('aria-pressed', this[k]); b.setAttribute('aria-label', `${KEYS[k][1]} ${name}`); const hushed = k === 'muted' && this.silent && !this.muted; b.classList.toggle('hushed', hushed && !why); b.title = `${hushed ? `Silent, another is solo${mixer?._by ? `: ${mixer._by}` : ''}. ` : ''}${KEYS[k][1]}`; this.standing(b); }
    if (this._shape !== shape(this)) { this._shape = shape(this); setHtml(this.$('.figures'), this.figures.map((f) => `<div><dt>${esc(f.label)}</dt><dd>–${f.unit ? `<span> ${esc(f.unit)}</span>` : ''}</dd></div>`).join('')); } this.counted(); this.$('.set').style.setProperty('--n', [...this.$('.set').querySelectorAll('button')].filter((b) => !b.hidden).length || 1);
    // What an app says of one part of it, for its own help or its tests, stands on a child that is not seen: `<i of="level" data-tip="…"></i>`.
    for (const el of this.querySelectorAll(':scope > [of]')) Object.assign(this.$(`[data-part="${el.getAttribute('of')}"]`)?.dataset ?? {}, el.dataset);
    if (this._cut !== cutBy(this) || was !== headless(this)) this.cut();
    this.setAttribute('role', 'group'); this.setAttribute('aria-label', [name, this.detail, `${this.kind}${this.number && ` ${this.number}`}`, this.muted && 'muted', this.solo && 'solo', this.armed && 'armed', this.silent && !this.muted && 'silent, another is solo'].filter(Boolean).join(', ')); this.setAttribute('aria-disabled', this.disabled); describe(this, this.disabled && this.why);
    if (this._stop && !mixer) this.tabIndex = this.disabled && !this.why ? -1 : 0;
    this.top();
    // The mixer measures all its strips, so it hears only of what another strip may stand differently by.
    const stands = JSON.stringify([name, this.number, this.icon, this.kind, this.group, this.parts, this.narrow, this.wide, flat, this.solo, this.soloSafe, this.selected, n, tight, one, two, this.detail !== '', this.apart, this._shape, [...all ?? []], Boolean(this.querySelector(':scope > [slot=reading]'))]);
    if (this._stands !== stands) { this._stands = stands; mixer?.touch(); }
  }
}

// Brings a strip in view. The view begins with a whole strip then, so that none is cut where a person begins to read.
function bring(mixer, s) {
  if (!mixer.clientWidth) { mixer._wide = undefined; return; } // As a tab that is not shown: it is once it has its room.
  if (!s || mixer.asRows || s.slot === 'held' || s.hasAttribute('data-folded')) return;
  const view = mixer.$(mixer.hasAttribute('data-loose') ? '.mix' : '.view'), was = view.scrollLeft; reveal(view, s); if (view.scrollLeft === was) return;
  const pad = parseFloat(getComputedStyle(view).paddingLeft), left = view.getBoundingClientRect().left + pad, first = mixer.seen.map((x) => x.getBoundingClientRect().left - left).find((x) => x > -pad - 1);
  if (first) view.scrollLeft += first;
}
// A clip or a lane of a timeline says with `data-pro-strip="bass"` which strip it sounds through, the clip before its lane.
// Where one is chosen there its strip is chosen here. What is chosen here leaves the timeline as it is.
function soundsBy(mixer, { value, clips, lanes } = {}) {
  if (!clips || !lanes) return;
  const last = [...lanes, ...clips].filter((x) => x.id === value).at(-1), key = last?.closest('[data-pro-strip]')?.dataset.proStrip, s = key && mixer.strips.find((x) => x.key === key);
  if (s) { for (const x of mixer.strips) x.selected = x === s; bring(mixer, s); }
}

export class ProMixer extends ProElement {
  static says = 'The channels of a song side by side, each with its level.';
  static help = { mouse: [['⌥ click S', 'Only this one'], ['⇧ click a name', 'Chooses several, which then move together'], ['← →', 'The same control of the next one'], ['Drag the top', 'Another place, or onto one to group them', (el) => !headless(el)], ['Drag a name', 'Another place, or onto one to group them', headless]], finger: [['Tap a name', 'Chooses it'], ['Hold the top', 'Takes it to another place', (el) => !headless(el)], ['Hold a name', 'Takes it to another place', headless]] };
  static props = { label: 'Mixer', asRows: false, soloMode: 'mixer', readonly: false, joins: true, keepsOne: false, masterAlone: false };
  static css = sheet(`
    :host { display: block; height: 420u; min-height: 200u; min-width: 0; } :host([as-rows]) { height: auto; min-height: 0; } :host([data-headless]) { min-height: 148u; } .mix { display: flex; height: 100%; gap: 4u; } .view { flex: 1 1 0; min-width: 0; overflow: auto hidden; overscroll-behavior-x: contain; padding: 2px; margin: -2px 0 0 -2px; scroll-padding: 0 2px; } .row { position: relative; display: flex; gap: 2u; height: 100%; width: max-content; padding-top: var(--heads, 0); }
    /* The room for the ring of a strip is taken from the strips: it would make what is around the mixer scroll by as much. */
    /* A scroll bar under those that scroll takes its height from what is held too, so that all faders are one height. */ .held { flex: none; display: flex; gap: 2u; padding: var(--heads, 0) 0 calc(2px + var(--bar, 0px)); } .held:not(.any) { display: none; } ::slotted([data-kind=master]) { order: 2; } ::slotted([data-folded]) { display: none; } :host([data-loose]) .view { flex: none; overflow: visible; }
    /* What is held stands in the row too, and all of it scrolls. The ring of the first strip and of the last one has its room in what scrolls. */
    :host([data-loose]) .mix { overflow: auto hidden; overscroll-behavior-x: contain; height: calc(100% + 2px); padding: 2px 2px 0; margin: -2px 0 0 -2px; } :host([data-loose]) .view { margin-right: -2px; }
    ::slotted([slot=offer]) { flex: none; width: 72u; font: var(--pro-text-size)/var(--pro-leading) var(--pro-font); color: var(--pro-muted); background: none; border: 1px dashed var(--pro-edge); border-radius: var(--pro-radius); display: grid; place-items: center; } @hover { ::slotted([slot=offer]:hover) { color: var(--pro-text); border-color: var(--pro-text); } } /* A button of ours has an edge of its own. */ :host ::slotted(pro-button[slot=offer]) { width: auto; height: auto; align-self: center; border: 0; }
    .groups { position: absolute; top: 0; left: 0; } .groups button { position: absolute; top: 0; height: 18u; padding: 0 4u; display: flex; align-items: center; font-size: var(--pro-label-size); color: var(--pro-muted); border: 1px solid var(--pro-edge); border-bottom: 0; border-radius: 3px 3px 0 0; } .groups button::before { content: ""; position: absolute; inset: calc((18u - var(--pro-grip)) / 2) 0; } .groups span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .groups .icon { flex: none; width: 12u; height: 12u; } .groups [aria-expanded=true] .icon { transform: rotate(90deg); } /* Its name stays in sight for as long as one of its strips is. */ .groups .in { position: sticky; left: 4u; min-width: 0; display: flex; align-items: center; gap: 2u; font: inherit; } @hover { .groups button:not(.set):hover { color: var(--pro-text); } } .groups button[aria-expanded]:active { ${down} }
    .to { position: absolute; z-index: 6; top: 0; bottom: 0; width: 2px; background: var(--pro-accent); pointer-events: none; } .join { position: absolute; z-index: 6; top: var(--heads, 0); bottom: 0; border: 2px dashed var(--pro-accent); border-radius: var(--pro-radius); pointer-events: none; }
    :host([as-rows]) .mix, :host([as-rows]) .row { display: block; width: auto; height: auto; } :host([as-rows]) :is(.view, .held) { display: block; overflow: visible; padding: 0; margin: 0; } :host([as-rows]) .held { margin-top: 6u; } :host([as-rows]) ::slotted(*) { margin-bottom: 2u; } :host([as-rows]) .groups { display: none; } :host([as-rows]) .to { left: 0; right: 0; bottom: auto; width: auto; height: 2px; } :host([as-rows]) ::slotted([slot=offer]) { width: 100%; height: 32u; }
  `);
  get strips() { return [...this.children].filter((c) => c instanceof ProStrip); }
  // Those that can change places.
  get movable() { return this.strips.filter((s) => !/master|return/.test(s.kind)); }
  get value() { return this.movable.map((s) => s.key); }

  build() {
    this.shadowRoot.innerHTML = '<div class="mix"><div class="view"><div class="row"><div class="groups"></div><slot></slot><slot name="offer"></slot><i class="to" hidden></i><i class="join" hidden></i></div></div><div class="held"><slot name="held"></slot></div></div>';
    this.setAttribute('role', 'group'); this.folded = new Set(); this.tight = 0; this.one = this.two = false; this.union = new Set(); this.base = null;
    this.shadowRoot.addEventListener('slotchange', () => { this.draw(); this.lost(); });
    const strip = (e) => this.strips.find((s) => s === e.target);
    // Several chosen faders keep their distance. Each is reckoned from where it was
    // at the start, so one that met an end comes back to its own place.
    this.addEventListener('grab', (e) => { const s = strip(e); if (s?._hand === 'value') { this.lead = s; this.base = new Map((s.selected ? this.strips.filter((x) => x.selected && !x.disabled) : [s]).map((x) => [x, x.value])); } });
    this.addEventListener('input', (e) => { const s = strip(e); if (this.base && s === this.lead && e.detail.prop === 'value') for (const [x, v] of this.base) if (x !== s) x.value = clamp(Math.round((v + s.value - this.base.get(s)) * 10) / 10, x.min, x.max); });
    this.addEventListener('change', (e) => { const s = strip(e); if (this.base && s === this.lead && e.detail.prop === 'value') { const { base } = this; this.base = null; for (const [x, v] of base) if (x !== s) x.tells({ value: v }); } });
    this.addEventListener('release', () => { this.base = null; });
    this.addEventListener('focusin', (e) => { const s = this.strips.find((x) => x === e.target || x.contains(e.target)); if (s) { this.current(s); this._had = [s, this.seen.indexOf(s)]; } });
    this.addEventListener('keydown', (e) => this.key(e), true);
    this.$('.groups').addEventListener('click', (e) => { const g = e.target.closest('button')?.dataset.g; if (g === undefined) return; const open = this.folded.delete(g); if (!open) this.folded.add(g); this.draw(); this.emit('fold', { open, value: g }); });

    carry(this, {
      for: this,
      data: (g) => {
        const s = this.strips.find((x) => g.path.includes(x)), top = s && g.path.includes(s.$('.top')), name = s && g.path.includes(s.$('.name'));
        if (top || name) this.choose(s, g.event);
        return (top || (name && headless(this))) && s.hasAttribute('data-move') ? { kind: 'strip', items: [s.key], text: s.label, from: s, icon: 'grip' } : null;
      },
    });
    this.hear(document, 'choose', (e) => soundsBy(this, e.detail));
    dropZone(this, { accepts: 'strip', over: (d) => this.aim(d), leave: () => { this.$('.to').hidden = this.$('.join').hidden = true; }, place: (d) => this.puts(d) });
    this.addEventListener('place', (e) => { if (e.target === this && e.detail.kind === 'strip') e.stopImmediatePropagation(); });
  }
  connectedCallback() { super.connectedCallback(); this._size = sized(this, () => this.fit()); }
  disconnectedCallback() { super.disconnectedCallback(); this._size(); }

  choose(s, e) {
    const more = e.shiftKey || e.metaKey || e.ctrlKey, was = s.selected;
    if (more) s.selected = !was; else for (const x of this.strips) x.selected = x === s;
    s.focus(softly); this.emit('choose', { value: s.key, values: this.strips.filter((x) => x.selected).map((x) => x.key) });
  }
  // S adds a strip to what is heard. With ⌥ it is the only one, and once more none is.
  only(s, alone) { const was = this.strips.filter((x) => x.solo); if (!alone) s.toggle('solo'); else { const none = was.length === 1 && was[0] === s; for (const x of this.strips) x.toggle('solo', !none && x === s); } this.silence(); }
  silence() {
    const on = this.strips.filter((s) => s.solo), by = on.length === 1 ? on[0].label || on[0].id : undefined;
    // Those that are silent say which one it is that is heard.
    if (this._by !== by) { this._by = by; for (const s of this.strips) if (s.silent) s.touch(); }
    if (this.soloMode !== 'mixer') return;
    const heard = (s) => !on.length || s.solo || s.kind === 'master' || s.soloSafe || on.some((x) => (s.kind === 'group' && x.group === s.key) || (x.kind === 'group' && s.group === x.key));
    for (const s of this.strips) s.silent = !heard(s);
  }
  clearPeaks() { for (const s of this.strips) s.clearPeak(); }
  // { bass: -12, drums: { level, rms, right } }
  setLevels(by) { for (const s of this.strips) { const v = by[s.key]; if (v !== undefined) s.setLevels(typeof v === 'number' ? { level: v } : v); } }

  // As they stand: what is held at the end comes last, and the master after it.
  get seen() { return this.strips.filter((x) => !x.hasAttribute('data-folded')).sort((a, b) => (a.slot === 'held') - (b.slot === 'held') || (a.kind === 'master') - (b.kind === 'master')); }
  // The strip that had the focus is gone, so the one that came in its place has it.
  lost() { const [s, i] = this._had ?? [], all = this.seen, now = deepActive(); if (!s || s.parentNode === this || !all.length || (now && now !== document.body)) return; const next = all[Math.min(i, all.length - 1)]; this.current(next); next.focus(softly); }
  current(s) { for (const x of this.strips) x.tabIndex = x === s ? 0 : -1; }
  key(e) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ...(this.asRows && { ArrowUp: -1, ArrowDown: 1 }) }[e.key], path = e.composedPath(), s = this.strips.find((x) => path.includes(x)), own = path[0];
    if (!by || !s || e.metaKey || e.ctrlKey || e.shiftKey || own.matches?.('input, textarea') || path.slice(0, path.indexOf(s)).some((n) => n.parentNode === s || /* A pan that lies along the strip is moved along it. */ n.classList?.contains('line')) || (this.asRows && own !== s)) return;
    e.preventDefault(); e.stopPropagation();
    if (e.altKey) { if (own === s) this.step(s, by); return; }
    const all = this.seen, to = all[all.indexOf(s) + by];
    if (!to) return;
    const k = path.find((n) => n.dataset?.k && n.getRootNode().host === s)?.dataset.k, same = own === s ? null : k ? to.$(`[data-k=${k}]`) : own.className && to.$(`.${own.className.split(' ')[0]}`);
    this.current(to); (same && !same.hidden && !same.closest('.away') ? same : to).focus(softly); reveal(this.$(this.hasAttribute('data-loose') ? '.mix' : '.view'), to);
  }
  step(s, by) {
    const all = this.movable, i = all.indexOf(s), other = all[i + by];
    if (i < 0 || !other || this.readonly) return;
    this.run(this.value, (from) => { if (from.join('\n') !== this.value.join('\n')) this.emit('change', { from, to: this.value }); });
    putIn(this, other, by > 0 ? s : s.nextSibling);
    tell(`${s.label}, ${i + by + 1} of ${all.length}`);
  }

  aim(d) {
    const all = this.movable.filter((s) => !s.hasAttribute('data-folded')), row = this.$('.row').getBoundingClientRect(), [at, size, p] = this.asRows ? ['top', 'height', d.y] : ['left', 'width', d.x], to = this.$('.to'), join = this.$('.join');
    let i = all.findIndex((s) => { const r = s.getBoundingClientRect(); return p < r[at] + r[size]; }); const on = all[i], r = on?.getBoundingClientRect(), far = r ? (p - r[at]) / r[size] : 1;
    d.onto = this.joins && on && on !== d.from && far > 0.3 && far < 0.7 ? on : null; if (i < 0) i = all.length; else if (far >= 0.5) i += 1;
    d.before = all[i] ?? null; const own = all.indexOf(d.from), stays = own >= 0 && (i === own || i === own + 1);
    to.hidden = stays || Boolean(d.onto); join.hidden = !d.onto;
    if (d.onto) { Object.assign(join.style, { left: `${r.left - row.left}px`, width: `${r.width}px`, ...(this.asRows && { top: `${r.top - row.top}px`, height: `${r.height}px`, bottom: 'auto' }) }); return { text: `Group with ${on.label}` }; }
    const edge = all[i] ? all[i].getBoundingClientRect()[at] : all.at(-1).getBoundingClientRect()[at] + all.at(-1).getBoundingClientRect()[size]; to.style[at] = `${edge - row[at] - 2}px`;
    return { text: d.text };
  }
  puts(d) {
    if (d.onto) { this.emit('join', { strip: d.from.key, onto: d.onto.key }); return; }
    const from = this.value; if (d.before === d.from) return;
    putIn(this, d.from, d.before ?? this.movable.at(-1).nextSibling); d.from.focus(softly); const to = this.value;
    if (from.join('\n') !== to.join('\n')) this.emit('change', { from, to });
  }
  // What is held at the end stays there.
  restore(order) { const all = this.movable, end = all.at(-1)?.nextSibling; for (const v of order) { const s = all.find((x) => x.key === v); if (s) putIn(this, s, end); } this.emit('input', { value: this.value }); }

  // A low mixer leaves out rows, the same ones for every strip.
  fit() {
    if (!this.offsetHeight) return;
    const u = parseFloat(getComputedStyle(this.$('.groups')).width) || this.unit(), h = this.clientHeight / u, tight = this.asRows ? 0 : h < 260 ? 3 : h < 340 ? 2 : h < 420 ? 1 : 0;
    // Where a head would hold no more than a sign, and a wide strip has room for that beside the name, the lowest mixer has
    // none. One that keeps a line of its lists has none at any height: the fader has that room, and nothing changes its
    // place while the mixer is made lower.
    const [one, two] = this.keeps(tight, u), bare = (this.keepsOne ? !this.asRows : tight > 2 && !this.union.has('inserts') && !this.union.has('detail')) && this.strips.every((s) => s.wide && !s.number);
    const other = tight !== this.tight || one !== this.one || two !== this.two || bare !== headless(this); if (other) { this.tight = tight; this.one = one; this.two = two; this.toggleAttribute('data-headless', bare); for (const s of this.strips) s.touch(); }
    this.toggleAttribute('data-loose', !this.asRows && this.crowds(u));
    this.level(); this.slims();
    // What is chosen is in view at first, and still when there is less room.
    const wide = this.clientWidth, less = other || !(wide >= this._wide); if (wide && this.strips.length) { this._wide = wide; if (less) bring(this, this.strips.find((s) => s.selected)); }
  }
  // Whether each strip has room for a line of its effects, and whether each has room for the second line of its name
  // after that. What is left then says how many effects it has room for, and whether their sends are there too.
  keeps(tight, u) {
    const keep = this.keepsOne && tight > 0, detail = this.union.has('detail'); if (!tight || !(keep || detail)) return [false, detail];
    const all = this.strips.filter((s) => s._built && !s.hasAttribute('data-folded')), most = (of) => Math.max(0, ...all.map(of)), space = Math.min(...all.map((s) => s.room()));
    const asks = all.map((s) => (keep && s.asks()) || { fx: [], line: 0, send: 0 }), send = Math.max(0, ...asks.map((a) => a.send)), whole = Math.max(0, ...asks.map((a) => a.fx[0] ?? 0)) + 6 * u;
    // Where it does not fit with the space around it, it stands there without.
    const bare = whole > space, first = bare ? Math.max(0, ...asks.map((a) => a.line)) : whole, one = keep && first <= space, two = detail && space - (one ? first : most((s) => s.$('.count').offsetHeight)) >= 10 * u, room = space - (6 + (two ? 10 : 0)) * u, both = !bare && first + send <= room + (headless(this) ? -30 : tight > 2 ? 2 : 6) * u; // A send takes nothing from the fader.
    if (keep) all.forEach((s, i) => { const { fx, line, send: own } = asks[i], h = bare ? line : fx.filter((h, n) => n === 0 || (tight < 2 && h + (both ? send : 0) <= room)).at(-1), upper = s.$('.upper'); upper.classList.toggle('bare', one && bare); s.style.setProperty('--first', `${line}px`); [...upper.children].forEach((box, n) => { const is = one && (n ? both && own : h); box.style.setProperty('--line', `${is || 0}px`); box.classList.toggle('out', !is); if (is && bare) box.scrollTop = Math.max(box.scrollTop, fx[0] - line); }); });
    return [one, two];
  }
  // What is held at the end takes the most of a narrow mixer, or leaves no room for two other strips that are
  // seen whole: then it is not held, and stands last in the row. A master that is held by itself needs room for one beside it.
  crowds(u) {
    const held = this.$('.held').scrollWidth, [a = 0, b = 0] = this.strips.filter((s) => s.slot !== 'held').map((s) => s.offsetWidth).filter(Boolean).sort((x, y) => y - x);
    return held > this.clientWidth * 0.6 || (held > 0 && a > 0 && this.clientWidth - held - 4 * u < a + (this.masterAlone ? 0 : b && 2 * u + b));
  }
  // Beside strips that are all seen whole, an offer with no room for its words is told so, and a page can leave them out.
  slims() {
    const offer = this.asRows || this.hasAttribute('data-loose') ? null : this.querySelector(':scope > [slot=offer]'), view = this.$('.view'); if (!offer) return;
    const whole = () => offer.getBoundingClientRect().right + view.scrollLeft <= view.getBoundingClientRect().left + view.clientWidth + 0.5;
    offer.removeAttribute('data-slim'); if (!whole()) { offer.setAttribute('data-slim', ''); if (!whole()) offer.removeAttribute('data-slim'); }
  }
  unit() { const i = this.$('.to'), was = i.style.cssText; i.hidden = false; i.style.cssText = 'width:calc(100*var(--pro-u))'; const w = i.getBoundingClientRect().width / 100; i.style.cssText = was; i.hidden = true; return w || 1; }
  // What stands over and under the faders is as high in every strip as in the fullest one.
  level() {
    if (this.asRows) return;
    const view = this.$('.view'); this.$('.held').style.setProperty('--bar', `${view.offsetHeight - view.clientHeight}px`);
    const all = this.strips.filter((s) => s._built && !s.hasAttribute('data-folded')), most = (of) => Math.max(0, ...all.map(of));
    // What is in them says how high they need to be, whatever they were given: all is read first, and written once.
    const upper = Math.min(most(stack), this.one ? Infinity : this.clientHeight * 0.4), set = most((s) => { const b = [...s.$('.set').children].filter((x) => x.offsetHeight), from = s.$('.set').offsetTop; return b.length ? Math.max(...b.map((x) => x.offsetTop + x.offsetHeight)) + b[0].offsetTop - 2 * from : 0; });
    for (const s of all) for (const [k, v] of [['--upper', `${upper}px`], ['--set', `${set}px`]]) if (s.style.getPropertyValue(k) !== v) s.style.setProperty(k, v);
    const boxes = all.flatMap((s) => { const u = s.$('.upper'); return [u, ...u.children]; }), are = boxes.map(beyond); boxes.forEach((x, i) => fades(x, are[i]));
    this.braces();
  }
  braces() {
    const box = this.$('.groups'), runs = [], left = this.$('.row').getBoundingClientRect().left;
    for (const s of this.movable) { const g = s.group || (s.kind === 'group' ? s.key : ''), last = runs.at(-1); if (g && last?.g === g) last.all.push(s); else if (g) runs.push({ g, all: [s] }); else runs.push({ g: '' }); }
    const own = runs.filter((r) => r.g && (r.all.length > 1 || this.folded.has(r.g)));
    setHtml(box, own.map(({ g, all }) => { const seen = all.filter((s) => !s.hasAttribute('data-folded')), a = seen[0].getBoundingClientRect(), b = seen.at(-1).getBoundingClientRect(), can = all.some((s) => s.kind === 'group'), name = all.find((s) => s.kind === 'group')?.label ?? g; return `<button data-g="${esc(g)}" ${can ? `aria-expanded="${!this.folded.has(g)}"` : 'class="set" disabled'} data-css="left:${a.left - left}px;width:${b.right - a.left}px" title="${esc(name)}"><b class="in">${can ? icon('chevron') : ''}<span>${esc(name)}</span></b></button>`; }).join(''));
  }

  draw() {
    const all = this.strips, any = (k) => all.some((s) => s.has?.(k));
    this.setAttribute('aria-label', named(this));
    this.union = new Set(['inserts', 'pan', 'fader', 'buttons', 'name'].filter(any)); if (any('mute') || any('solo') || all.some((s) => s.figures.length)) this.union.add('buttons'); if (all.some((s) => s.detail && s.has('name'))) this.union.add('detail'); if (all.some((s) => s.has?.('arm') && s.kind === 'track')) this.union.add('arm'); if (this.querySelector('pro-strip > [slot=reading]')) this.union.add('reading'); if (!this.querySelector('pro-strip > [slot=inserts]')) this.union.delete('inserts');
    for (const s of all) {
      const held = s.kind === 'master' || (s.kind === 'return' && !this.masterAlone) ? 'held' : ''; if (s.slot !== held) s.slot = held; if (s.flat !== this.asRows) s.flat = this.asRows;
      s.toggleAttribute('data-folded', !this.asRows && s.kind !== 'group' && this.folded.has(s.group) && all.some((x) => x.kind === 'group' && x.key === s.group));
    }
    const heads = all.some((s) => s.group) && !this.asRows; this.style.setProperty('--heads', heads ? 'calc(20 * var(--pro-u))' : '0px'); this.$('.held').classList.toggle('any', all.some((s) => s.slot === 'held'));
    if (all.length && !all.some((s) => s.tabIndex === 0 && s.matches(':focus-within'))) this.current(all.find((s) => s.selected) ?? all[0]);
    const now = [...this.union, this.readonly].join(); if (now !== this._now) { this._now = now; for (const s of all) s.touch(); }
    this.silence(); this.fit();
  }
}
ProStrip.define('pro-strip'); ProMixer.define('pro-mixer');
